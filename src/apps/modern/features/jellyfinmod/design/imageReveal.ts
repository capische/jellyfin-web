import type { BaseItemDto } from '@jellyfin/sdk/lib/generated-client';
import { decode } from 'blurhash';
import { useLayoutEffect, useRef } from 'react';
import { enableBlurhash } from 'scripts/settings/userSettings';

/*
 * How pictures arrive (the user, 2026-12-23): each shows the moment the browser has it. One that takes longer than `BLUR_AFTER_MS` has
 * its BlurHash in its place until then, where the server has one ("useful if it takes longer than 100ms to show, otherwise I see no
 * sense in it"). Nothing fades and nothing waits for another picture.
 */

export const BLUR_AFTER_MS = 100;

/** The side of the blurred picture, in pixels: the browser smooths it over its box. */
const BLUR = 16;
/** Under 1 KB each; the oldest goes, and is made again if its picture is ever late again. */
const BLURS_KEPT = 500;
const blurs = new Map<string, string | undefined>();
/** One canvas for them all, kept by the processor: read back from the graphics chip, as a new one each time was, 4 ms a blur on the G2 (ip.76). */
let drawing: CanvasRenderingContext2D | undefined;
const blurCanvas = () => {
    if (!drawing) {
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = BLUR;
        drawing = canvas.getContext('2d', { willReadFrequently: true })!;
    }
    return drawing;
};
const blurUrl = (hash: string) => {
    if (blurs.has(hash)) return blurs.get(hash);
    let url: string | undefined;
    try {
        const context = blurCanvas();
        const pixels = context.createImageData(BLUR, BLUR);
        pixels.data.set(decode(hash, BLUR, BLUR));
        context.putImageData(pixels, 0, 0);
        url = context.canvas.toDataURL();
    } catch (error) {
        console.warn('[JellyfinMod] a picture has a BlurHash that cannot be read', error);
    }
    blurs.set(hash, url);
    if (blurs.size > BLURS_KEPT) blurs.delete(blurs.keys().next().value!);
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
        // Its card has its picture, or has gone.
        if (!waiting.size) continue;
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

/** Runs `then` once, as the picture comes on the screen: a lazy one under it is not late yet. Returns its stop. */
const comes = new WeakMap<Element, () => void>();
let onScreen: IntersectionObserver | undefined;
const asItComes = (image: Element, then: () => void) => {
    onScreen ??= new IntersectionObserver(entries => {
        for (const { isIntersecting, target } of entries) {
            if (!isIntersecting) continue;
            onScreen!.unobserve(target);
            comes.get(target)?.();
        }
    });
    comes.set(image, then);
    onScreen.observe(image);
    return () => {
        onScreen!.unobserve(image);
        comes.delete(image);
    };
};

/** For a card's `<img>` with the address `src`, and its BlurHash. */
export const useImageReveal = (src: string | undefined, hash?: string | null) => {
    const ref = useRef<HTMLImageElement>(null);
    useLayoutEffect(() => {
        const image = ref.current;
        if (!image || !src || !hash || image.complete) return;
        let clear: () => void = () => undefined;
        let timer: ReturnType<typeof setTimeout> | undefined;
        const stop = asItComes(image, () => {
            timer = setTimeout(() => {
                if (!image.complete) clear = standIn(image.parentElement, hash);
            }, BLUR_AFTER_MS);
        });
        const done = () => {
            stop();
            clearTimeout(timer);
            clear();
        };
        image.addEventListener('load', done);
        image.addEventListener('error', done);
        return () => {
            image.removeEventListener('load', done);
            image.removeEventListener('error', done);
            done();
        };
        // The hash only goes with its address: one read again without it keeps its blur.
    }, [src]);
    return ref;
};

/** The blurred copy of a title's backdrop from the server's BlurHash; none when the server has none for it. */
export const backdropBlur = (item: BaseItemDto | undefined) => {
    const tag = item?.BackdropImageTags?.[0] ?? item?.ParentBackdropImageTags?.[0];
    const hash = tag && item?.ImageBlurHashes?.Backdrop?.[tag];
    return hash ? blurUrl(hash) : undefined;
};
