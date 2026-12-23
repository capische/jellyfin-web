import type { BaseItemDto } from '@jellyfin/sdk/lib/generated-client';
import { decode } from 'blurhash';
import { type RefObject, useLayoutEffect, useRef } from 'react';
import { enableBlurhash } from 'scripts/settings/userSettings';

/*
 * How pictures arrive (the user, 2026-12-22, mockup `reviews/image-reveal`): one that is late has its BlurHash in its place, where
 * the server has one, and fades in over it once it is decoded; the late ones on the screen show in the page's order, the backdrop, then
 * each row from the left. One already loaded, or here before `GRACE_MS`, shows at once, with neither (the user, 2026-12-23: "if it's
 * not loading - no need for the effect").
 */

/** A picture is late when it is not here after φ⁻³ s: one from the browser's own cache or a near server comes well before. */
export const GRACE_MS = 236;

/** The longest a decoded picture waits for one before it on the page, φ⁻³ s: a slow or missing picture holds nothing up. */
const TURN_MS = 236;

interface Turn { show: () => void; ready?: boolean; seen?: boolean; timer?: ReturnType<typeof setTimeout> }
/** The pictures still on their way. */
const turns = new Map<Element, Turn>();

const leave = (element: Element) => {
    clearTimeout(turns.get(element)?.timer);
    turns.delete(element);
    observer.unobserve(element);
};

/**
 * Shows every decoded picture with none on the screen before it still on its way; and, when `late` has waited its longest, it and
 * the decoded ones before it, so they still come in order.
 */
const settle = (late?: Element) => {
    // One off the screen, or on a page kept hidden, is neither waited for nor kept waiting.
    for (const [element, turn] of turns) {
        if (turn.seen !== false || !turn.ready) continue;
        leave(element);
        turn.show();
    }
    const line = Array.from(turns).filter(([, turn]) => turn.seen !== false)
        .sort(([a], [b]) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
    const last = line.findIndex(([element]) => element === late);
    let clear = true;
    line.forEach(([element, turn], index) => {
        clear = clear && !!turn.ready;
        if (!turn.ready || (!clear && index > last)) return;
        leave(element);
        turn.show();
    });
};

const observer = new IntersectionObserver(entries => {
    for (const { target, isIntersecting } of entries) {
        const turn = turns.get(target);
        if (turn) turn.seen = isIntersecting;
    }
    settle();
});

const enter = (element: Element, show: () => void) => {
    turns.set(element, { show });
    observer.observe(element);
};

const ready = (element: Element) => {
    const turn = turns.get(element);
    if (!turn) return;
    turn.ready = true;
    turn.timer = setTimeout(() => settle(element), TURN_MS);
    settle();
};

/** The side of the blurred picture, in pixels: the browser smooths it over its box. */
const BLUR = 16;
const blurs = new Map<string, string | undefined>();
const blurUrl = (hash: string) => {
    if (blurs.has(hash)) return blurs.get(hash);
    let url: string | undefined;
    try {
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = BLUR;
        const context = canvas.getContext('2d')!;
        const pixels = context.createImageData(BLUR, BLUR);
        pixels.data.set(decode(hash, BLUR, BLUR));
        context.putImageData(pixels, 0, 0);
        url = canvas.toDataURL();
    } catch (error) {
        console.warn('[JellyfinMod] a picture has a BlurHash that cannot be read', error);
    }
    blurs.set(hash, url);
    return url;
};

/** The blurs asked for and not made yet, and who waits for each. */
const wanted = new Map<string, Set<(url: string | undefined) => void>>();
const whenIdle: (work: (deadline?: IdleDeadline) => void) => void = 'requestIdleCallback' in window ?
    // eslint-disable-next-line compat/compat -- Safari has none and takes the timer.
    work => window.requestIdleCallback(work) : work => setTimeout(work);
/** One decode is about 2 ms on a slow TV: they are made between frames, as many as each idle moment has room for. */
const makeWanted = (deadline?: IdleDeadline) => {
    for (const [hash, waiting] of wanted) {
        wanted.delete(hash);
        const url = blurUrl(hash);
        for (const show of waiting) show(url);
        if (!deadline || deadline.timeRemaining() <= 0) break;
    }
    if (wanted.size) whenIdle(makeWanted);
};
const want = (hash: string) => {
    if (!wanted.size) whenIdle(makeWanted);
    const waiting = wanted.get(hash) ?? new Set();
    wanted.set(hash, waiting);
    return waiting;
};

/** Makes the blurs of cards about to come into a row, in idle time. */
export const prepareBlurs = (hashes: (string | undefined)[]) => {
    for (const hash of hashes) if (hash && !blurs.has(hash)) want(hash);
};

/** Puts the blur of `hash` in the box of a card's picture, now if it is made, else once it is; answers how to take it away. */
const standIn = (box: HTMLElement | null, hash: string | undefined) => {
    if (!box || !hash || !enableBlurhash()) return () => undefined;
    const show = (url: string | undefined) => {
        if (url) box.style.background = `url("${url}") 0 0 / 100% 100%`;
    };
    const waiting = blurs.has(hash) ? undefined : want(hash);
    if (waiting) waiting.add(show);
    else show(blurs.get(hash));
    return () => {
        waiting?.delete(show);
        box.style.background = '';
    };
};

/** Pictures shown before: a lazy one the browser holds still says it is not loaded when its card is drawn again. */
const shownBefore = new Set<string>();

/** For a card's `<img>` with the address `src`, and its BlurHash. */
export const useImageReveal = (src: string | undefined, hash?: string | null) => {
    const ref = useRef<HTMLImageElement>(null);
    useLayoutEffect(() => {
        const image = ref.current;
        if (!image || !src) return;
        if (shownBefore.has(src) || (image.complete && image.naturalWidth > 0)) {
            shownBefore.add(src);
            return;
        }
        let clear: () => void = () => undefined;
        const decoded = () => ready(image);
        const load = () => {
            // In time: the browser has drawn it already.
            if (!image.classList.contains('jfmod-late')) {
                clearTimeout(grace);
                shownBefore.add(src);
                return;
            }
            image.decode().then(decoded, decoded);
        };
        const grace = setTimeout(() => {
            // Here with its event still to come, or failed.
            if (image.complete) return;
            clear = standIn(image.parentElement, hash ?? undefined);
            image.classList.add('jfmod-late');
            enter(image, () => {
                shownBefore.add(src);
                image.classList.add('jfmod-lateIn');
            });
        }, GRACE_MS);
        const gone = () => {
            clearTimeout(grace);
            clear();
            leave(image);
            settle();
        };
        const faded = () => clear();
        image.addEventListener('load', load);
        image.addEventListener('error', gone);
        image.addEventListener('transitionend', faded);
        return () => {
            image.removeEventListener('load', load);
            image.removeEventListener('error', gone);
            image.removeEventListener('transitionend', faded);
            image.classList.remove('jfmod-late', 'jfmod-lateIn');
            gone();
        };
        // The hash only goes with its address: one read again without it keeps its blur.
    }, [src]);
    return ref;
};

/** A backdrop on its way comes before the cards under it; it fades in by itself (`useLoaded` in `Head.tsx`). */
export const useBackdropTurn = (ref: RefObject<HTMLElement>, waiting: boolean) => {
    useLayoutEffect(() => {
        const element = ref.current;
        if (!element || !waiting) return;
        enter(element, () => undefined);
        return () => {
            leave(element);
            settle();
        };
    }, [ref, waiting]);
};

/** The blurred copy of a title's backdrop from the server's BlurHash; none when the server has none for it. */
export const backdropBlur = (item: BaseItemDto | undefined) => {
    const tag = item?.BackdropImageTags?.[0] ?? item?.ParentBackdropImageTags?.[0];
    const hash = tag && item?.ImageBlurHashes?.Backdrop?.[tag];
    return hash ? blurUrl(hash) : undefined;
};
