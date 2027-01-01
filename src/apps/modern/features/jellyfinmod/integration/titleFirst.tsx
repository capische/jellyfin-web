import type { BaseItemDto } from '@jellyfin/sdk/lib/generated-client';
import { type Query, QueryClientProvider } from '@tanstack/react-query';
import type { ApiClient } from 'jellyfin-apiclient';
import React, { startTransition } from 'react';
import { flushSync } from 'react-dom';
import { createRoot, type Root } from 'react-dom/client';

import focusManager from 'components/focusManager';
import layoutManager from 'components/layoutManager';
import { appRouter } from 'components/router/appRouter';
import { ApiProvider } from 'hooks/useApi';
import { ServerConnections } from 'lib/jellyfin-apiclient';
import { history } from 'RootAppRouter';
import { getKeyName } from 'scripts/keyboardNavigation';
import { queryClient } from 'utils/query/queryClient';

import { redesignedPage } from '../design/Root';
import { hasEpisodeRow } from '../design/titleModel';
import { takeAfter } from '../hooks/useEntries';
import { rowSeriesId, seriesHeld } from '../design/SeriesEpisodes';
import { TitlePage } from '../design/TitlePage';
import { afterLayout } from '../utils/afterLayout';
import { betweenKeys } from '../utils/betweenKeys';
import { TITLE_VIEW_CLASS } from '../utils/titleViewClass';
import { knownWithoutFile } from './cardGetRelease';
import { FIRST_BUILT, FIRST_PICTURE, FIRST_TEXT, openingAhead, openingKept, openingMark, openingStep, PAGE_WHOLE, PRESS_DRAWS } from './openingLog';
import { libraryChanges } from './libraryChanges';
import { compactId, onTitlePressed } from './titleOpening';
import { giveTitleSlots } from './titleState';
import { endSelection, keepTitle, keptTitle, onTitleSelected, readAround, readPressed, sameAsKept, shareRead, titleArt } from './titlePreload';

/**
 * A redesigned title page (a movie's, a series', a season's or an episode's on the computer and the TV) is one React tree (ip.23), from
 * the press to Back. It is built out of sight while its card rests selected, shown at the press over the page left behind, painted, and
 * only then does the press go on to the route, whose view takes the same tree in (`titlePage.ts`). A press before it is built draws it
 * then, from what is known (ip.12). Everything else waits until its text has been painted (`firstFrame`). A phone keeps
 * its page.
 */
interface Tree {
    id: string;
    type: string;
    client: ApiClient;
    /** The address the page opens at: at the press it is not the window's yet. */
    path: string;
    item?: BaseItemDto;
    /**
     * Over the page left behind until the route comes, then the page's view itself (`titleView`): nothing of the page moves, or the TV draws
     * all of it again, 0.3 to 0.7 s with the remote dead (ip.31).
     */
    frame: HTMLElement;
    /** It is the route's view. */
    routed?: boolean;
    host: HTMLElement;
    root: Root;
    /** The same for the page's whole life, so a new draw of it never takes the focus again. */
    calls: { onControls: () => void; onRow: () => void; onMore: () => void; onDrawn: () => void };
    /** Built while its card was selected: when that began, and how long until its controls stood. */
    ahead?: { start: number; ms?: number };
    /** It has its episode row, which is built after its head. */
    rows?: boolean;
    /** The TV's: it has its rows below, which are built last. */
    foot?: boolean;
    /** The head's controls stand. */
    controls?: boolean;
}
interface First extends Tree {
    /** Where the focus was: it goes back there when nothing opened. */
    from: Element | null;
    /** Lets the press go on to the route, once the frame has been painted with what is known. */
    go?: () => void;
    /** Settled once the frame with the text has been painted. */
    words?: Promise<void>;
    /** Lets its other answers in, which wait for that frame. */
    letIn?: () => void;
    /** Settled once the frame with the text has been painted, and with the picture if that comes soon. */
    painted?: Promise<void>;
    /** Its view has taken it in; the keys wait until it is whole. */
    taken?: boolean;
    /** OK was pressed before there was a button to press. */
    pressed?: boolean;
    /** The arrow pressed last, which moved nothing yet (the page had no keys, or not the part it leads to): pressed again when that can be. */
    arrow?: KeyboardEvent;
    /** The page takes the keys itself (`hasKeys`), from then on. */
    keyed?: boolean;
    /** Back was pressed before the router had its address. */
    leaving?: boolean;
    /** More was pressed: it opens once the page is whole, with the page's own items (ip.17). */
    more?: boolean;
    /** On a computer: the card pressed, while the page left behind stays until this one's first screen is in (`firstScreenIn`, ip.61). */
    waits?: HTMLElement;
    timer: ReturnType<typeof setTimeout>;
}
let first: First | undefined;
let ahead: Tree | undefined;

const ON = 'jfmod-titleFirstOn';
const FRAME = 'jfmod-titleFirst';
const AHEAD = 'jfmod-titleAhead';
/** Nothing in a page out of sight takes the remote (`focusManager.js`). */
const AWAY = 'jfmod-away';
const PRESSED = 'jfmod-pressed';
/** A press that opened nothing after all gives the page back. */
const OPENS_MS = 1500;
/** The longest the rest of the page waits for the picture, the route for the item, and on a computer the page left behind for its first screen, φ⁻³ s. */
const SOON_MS = 236;

/** The next frame has been painted. A hidden window paints none. */
const nextPaint = () => new Promise<void>(resolve => {
    if (document.hidden) setTimeout(resolve);
    else requestAnimationFrame(() => setTimeout(resolve));
});

/** The hero has its picture (`Head.tsx` `useLoaded`) and has been painted with it; false when the opening is over without it. */
const pictureShown = async (tree: First) => {
    const shown = () => !!tree.host.querySelector('.jfmod-heroIn');
    while (first === tree && !shown()) await nextPaint();
    if (!shown()) return false;
    await nextPaint();
    return true;
};

const opensHere = (id: string) => window.location.hash.startsWith('#/details') && compactId(new URLSearchParams(window.location.hash.split('?')[1]).get('id')) === id;

/** Where the views stand, so that a page's frame can become one. */
const amongViews = () => document.querySelector('.mainAnimatedPages') ?? document.body;

/** The page's own classes give it the page's own place under the bar (`_runtime.scss`). In its `view`, when that is there first. */
const plant = (id: string, type: string, client: ApiClient, path: string, view?: HTMLElement): Tree => {
    const frame = view ?? document.createElement('div');
    if (!view) frame.className = TITLE_VIEW_CLASS;
    frame.classList.add(FRAME, 'jfmod-dsTitle');
    const host = document.createElement('div');
    host.className = 'jfmod-dsTitleHost';
    frame.appendChild(host);
    const tree: Tree = { id: compactId(id), type, client, path, frame, host, routed: !!view, root: createRoot(host), calls: {
        onControls: () => {
            tree.controls = true;
            if (tree.ahead) tree.ahead.ms ??= performance.now() - tree.ahead.start;
            if (ahead === tree) buildMore(tree);
            if (first?.host === host) toControls();
        },
        onRow: () => {
            if (ahead === tree) buildMore(tree);
        },
        // Its menu holds items only the whole page adds (Play from Start, versions, ratings), so it opens then.
        onMore: () => {
            if (first?.host === host) first.more = true;
        },
        onDrawn: () => {
            if (first?.host === host) whole(first);
        }
    } };
    return tree;
};

/** Not while the page's React, which can be what ends it, is rendering. */
const fell = ({ frame, host, routed, root }: Tree) => {
    if (routed) {
        host.remove();
        // The view's own words show again: a title that is gone says so there.
        frame.classList.remove(FRAME, 'jfmod-dsTitle');
    } else {
        frame.remove();
    }
    setTimeout(() => root.unmount());
};

const page = (tree: Tree, view?: HTMLElement) => {
    const { id, type, client, path, item, host } = tree;
    const noFile = !!item?.IsPlaceHolder || knownWithoutFile(ServerConnections.getApi(client.serverId()), client.getCurrentUserId(), id);
    return <QueryClientProvider client={queryClient}><ApiProvider>
        <TitlePage view={view} host={host} type={type} path={path} item={item} art={item && titleArt(client, item)} noFile={noFile} rows={tree.rows} foot={tree.foot} {...tree.calls} />
    </ApiProvider></QueryClientProvider>;
};

/** The remote goes to the head's main button. An OK pressed before there was one is what it would have pressed now. */
const toControls = () => {
    const tree = first;
    if (!tree) return;
    // In the frame that draws them, after its own layout: the ring is painted with them.
    const stop = afterLayout(tree.host, () => {
        stop();
        if (first === tree) placeOnControls();
    });
};
const placeOnControls = () => {
    if (!first || first.taken || !layoutManager.tv || dialogOpen()) return;
    const main = first.host.querySelector<HTMLElement>('.actbar button.play') ?? first.host.querySelector<HTMLElement>('.actbar button');
    if (!main) return;
    openingStep('focus', () => focusManager.focus(main));
    if (first.pressed && main.matches('button.play:not(.mainb)')) {
        first.pressed = false;
        main.click();
    }
};

const draw = (item?: BaseItemDto) => {
    const tree = first;
    // Nothing is seen of a page that waits, so its shapes are not drawn before its time is up (`show`).
    if (!tree || tree.taken || !item && tree.waits) return;
    const { host, id, client } = tree;
    if (tree.item !== item || !host.firstChild) {
        tree.item = item;
        // Asked before the page is built, which takes longer than an answer.
        if (item && !tree.ahead && !tree.painted) void readAround(client, item, tree.path);
        if (item && !tree.painted) openingMark(PRESS_DRAWS, id);
        const api = ServerConnections.getApi(client.serverId());
        tree.rows ||= !!item && !!api && hasEpisodeRow(tree.type) && (!!tree.waits || seriesHeld(api, client.getCurrentUserId(), item));
        flushSync(() => tree.root.render(page(tree)));
    }
    if (!item || tree.painted) return;
    openingMark(FIRST_BUILT, id);
    // A frame that has gone painted nothing, and another title may be opening.
    const painted = (part: string) => {
        if (host.isConnected) openingMark(part, id);
    };
    const text = tree.words = nextPaint().then(() => painted(FIRST_TEXT));
    // Its episode row next, as soon as they are read: not with the route's own work, which is long on a TV (ip.29).
    void text.then(() => {
        if (first !== tree || tree.taken || tree.rows || !hasEpisodeRow(tree.type)) return;
        tree.rows = true;
        tree.root.render(page(tree));
    });
    if (!titleArt(client, item)) {
        tree.painted = text;
        return;
    }
    const picture = pictureShown(tree).then(shown => {
        if (shown) painted(FIRST_PICTURE);
    });
    // Building the page keeps the browser from drawing: a picture about to come is let in first.
    const enough = new Promise<void>(resolve => {
        setTimeout(resolve, SOON_MS);
    });
    tree.painted = text.then(() => Promise.race([picture, enough]));
};

const leave = () => {
    // A press still held has asked for no address yet: this change is an earlier Back's, but on a computer, whose page left behind still shows.
    if (first && (first.waits || !first.go) && !opensHere(first.id)) clearTitleFirst();
};

const hideAhead = ({ frame }: Tree) => {
    frame.classList.add(AHEAD, AWAY);
    // Not on the TV, which has no Tab key: with it all of the page was styled again at the press (ip.83).
    if (!layoutManager.tv) frame.setAttribute('inert', '');
};
/** The page is there from now on, with what it has. */
const show = (tree: First) => {
    tree.waits?.classList.remove(PRESSED);
    tree.waits = undefined;
    if (!tree.host.firstChild) draw(tree.item);
    document.body.classList.add(ON);
    tree.frame.classList.remove(AHEAD, AWAY);
    tree.frame.removeAttribute('inert');
};

/**
 * Whether a computer's page, laid out unseen, has all of its first screen: the head with its controls, ratings and picture, its episodes,
 * its rows down to the window's foot, and each picture in the window (loaded now, not when lazy loading gets to them).
 */
const firstScreenIn = ({ host, item, type, client, controls, rows }: Tree) => {
    if (!item || !controls || !host.querySelector('[data-jfmod-rating-sources]')) return false;
    if (hasEpisodeRow(type) && !(rows && host.querySelector('.jfmod-epRow .cell[data-key]'))) return false;
    if (titleArt(client, item) && !host.querySelector('.jfmod-heroIn')) return false;
    if (Array.from(host.querySelectorAll('.jfmod-ph, .sk')).some(shape => shape.getClientRects().length)) return false;
    const foot = host.querySelector('.titlefoot');
    if (!host.querySelector('[data-ds-section="about"]') && (foot?.getBoundingClientRect().bottom ?? 0) < window.innerHeight) return false;
    const seen = Array.from(host.querySelectorAll('img')).filter(image => {
        const { top, bottom, left, right } = image.getBoundingClientRect();
        return bottom > 0 && top < window.innerHeight && right > 0 && left < window.innerWidth;
    });
    for (const image of seen) if (image.loading === 'lazy') image.loading = 'eager';
    return seen.every(image => image.complete);
};
/** The page left behind stays until the new one's first screen is in, φ⁻³ s from the press at most; then the press goes on. */
const showWhenIn = async (tree: First) => {
    const until = performance.now() + SOON_MS;
    while (first === tree && tree.waits && !firstScreenIn(tree) && performance.now() < until) await nextPaint();
    if (first !== tree || !tree.waits) return;
    show(tree);
    await nextPaint();
    if (first === tree) letGo();
};
/** A pointer pressed anywhere lets a held press go on; while the page left behind still shows, one off the pressed card means something else. */
const pointed = (event: PointerEvent) => {
    if (!first?.waits) letGo();
    else if (!(event.target instanceof Node && first.waits.contains(event.target))) clearTitleFirst();
};

/** Nothing opened: the page left behind is back, with its focus. */
const giveBack = () => {
    const from = first?.from;
    if (first) first.go = undefined;
    leave();
    if (!first && layoutManager.tv && from instanceof HTMLElement && from.isConnected && document.activeElement === document.body) focusManager.focus(from);
};

/** The press goes on to its page: the frame has been painted, or the viewer has pressed again. */
const letGo = () => {
    const go = first?.go;
    if (!first || !go) return;
    // The router never takes in a page that is not shown.
    if (first.waits) show(first);
    first.go = undefined;
    first.timer = setTimeout(giveBack, OPENS_MS);
    const focused = document.activeElement;
    go();
    // Upstream's own click focuses the card it was on: the ring stays on the page's button.
    if (focused instanceof HTMLElement && first?.host.contains(focused)) focusManager.focus(focused);
};

/** The router has taken the title's address, which it does a moment after the window has. */
const routedHere = ({ id }: First) => compactId(new URLSearchParams(history.location.search).get('id')) === id;
/** Back, pressed as the press had just gone on: the page is left as it comes, complete or not, unless nothing opened. Once, for a second one too. */
const backOnceHere = async (tree: First) => {
    if (tree.leaving) return;
    tree.leaving = true;
    while (first === tree && !routedHere(tree)) await nextPaint();
    if (routedHere(tree)) await appRouter.back();
};

/** A dialog one of the head's controls opened (Watched's confirmation): the keys and the focus are its own. */
const dialogOpen = () => !!document.querySelector('.dialogContainer > .opened');

/**
 * The page has its view, its buttons and its row's cards if it gets one, and the focus: the keys are its own from then on, before its
 * last parts are in (ip.33). Asked of the page itself: what React was told to draw may not be there yet.
 */
const hasKeys = (tree: First) => {
    const { host } = tree;
    tree.keyed ||= !!tree.taken && !!host.querySelector('.actbar button') && host.contains(document.activeElement)
        && (!hasEpisodeRow(tree.type) || !!host.querySelector('.jfmod-epRow .cell[data-key]'));
    return tree.keyed;
};
/** A kept arrow is pressed again in the frame the page can take it. */
const pressWhenKeyed = (tree: First) => {
    if (first !== tree || !tree.arrow) return;
    if (hasKeys(tree)) pressAgain(tree);
    else requestAnimationFrame(() => pressWhenKeyed(tree));
};
const keepArrow = (tree: First, event: KeyboardEvent) => {
    if (event.repeat || getKeyName(event) === 'Enter') return;
    const waiting = !!tree.arrow;
    tree.arrow = event;
    if (!waiting) pressWhenKeyed(tree);
};
/** One the page takes itself is kept only when it has moved nothing. */
const watchArrow = (tree: First, event: KeyboardEvent) => {
    const at = document.activeElement;
    tree.arrow = undefined;
    setTimeout(() => {
        if (first === tree && document.activeElement === at && !event.repeat && getKeyName(event) !== 'Enter') tree.arrow = event;
    });
};
/** An arrow is pressed again on what has the focus. A page that has not placed its focus yet is given the time an opening gets, unless another key comes first. */
const pressAgain = (tree: First, until = performance.now() + OPENS_MS) => {
    const event = tree.arrow;
    const from = document.activeElement;
    if (!event || !from || !opensHere(tree.id)) return;
    if (!tree.host.contains(from)) {
        if (from === document.body && performance.now() < until) requestAnimationFrame(() => pressAgain(tree, until));
        return;
    }
    tree.arrow = undefined;
    // eslint-disable-next-line @typescript-eslint/no-deprecated -- upstream's key names are found by it on a TV.
    from.dispatchEvent(new KeyboardEvent('keydown', { key: event.key, code: event.code, keyCode: event.keyCode, bubbles: true, cancelable: true }));
};

/**
 * The remote until the page is whole: on its head's controls OK presses the focused one (once, not while held) and Left and Right move along
 * them (ip.17); anything else, or before there are controls, would move on the page left behind or open its card again.
 */
const key = (event: KeyboardEvent) => {
    const name = getKeyName(event);
    if (!first || !layoutManager.tv || dialogOpen()) return;
    if ((name === 'Escape' || name === 'Back') && !routedHere(first)) {
        // Back before the route has moved: there is nowhere to go back from, and Home would close the app.
        event.preventDefault();
        event.stopImmediatePropagation();
        if (first.go) giveBack();
        else void backOnceHere(first);
        return;
    }
    if (!['Enter', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(name)) return;
    if (hasKeys(first)) {
        watchArrow(first, event);
        return;
    }
    // A press on the page plays or opens from the page's own address.
    if (name === 'Enter') letGo();
    const onControls = !!document.activeElement && first.host.contains(document.activeElement) && !!document.activeElement.closest('.actbar');
    if (onControls && (name === 'ArrowLeft' || name === 'ArrowRight' || (name === 'Enter' && !event.repeat))) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (name === 'Enter' && !event.repeat && !first.host.querySelector('.actbar button')) first.pressed = true;
    keepArrow(first, event);
};

/** The title's opening under way, for whoever has to end that one and no later one of the same title. */
export const openingOf = (id?: string | null) => (first && first.id === compactId(id) ? first : undefined);
export const endOpening = (opening?: First) => {
    if (opening && first === opening) clearTitleFirst();
};

/** The opening is over: a page its view has not taken goes. */
export function clearTitleFirst() {
    if (!first) return;
    const ended = first;
    first = undefined;
    ended.waits?.classList.remove(PRESSED);
    clearTimeout(ended.timer);
    ended.letIn?.();
    takeAfter();
    window.removeEventListener('keydown', key, true);
    window.removeEventListener('pointerdown', pointed, true);
    window.removeEventListener('popstate', leave);
    window.removeEventListener('hashchange', leave);
    document.removeEventListener('viewbeforeshow', leave);
    document.body.classList.remove(ON);
    if (!ended.taken) {
        fell(ended);
    } else if (ended.arrow) {
        window.addEventListener('keydown', () => {
            ended.arrow = undefined;
        }, { capture: true, once: true });
        pressAgain(ended);
    }
}

/** The page whose More was pressed before it was whole. */
let asked: HTMLElement | undefined;
/** More opens once the page is whole and the plugin's own items are in it (`nativeEntryDetails.js` calls this then). */
export const openMore = () => {
    if (!asked?.querySelector('.jfmod-nativeEntryDetails')) return;
    const host = asked;
    asked = undefined;
    if (!host.closest('.hide')) host.querySelector<HTMLElement>('.actbar button[data-ds-command="btnMoreCommands"]')?.click();
};

/**
 * The page is whole. OK pressed early plays, as it would have on the button that has the focus now; it never starts a download nobody
 * has seen offered. More pressed early opens.
 */
const whole = ({ id, host, pressed, more }: First) => {
    openingMark(PAGE_WHOLE, id);
    clearTitleFirst();
    if (!opensHere(id)) return;
    if (pressed) host.querySelector<HTMLElement>('.actbar button.play:not(.mainb):not(.off)')?.click();
    if (more) asked = host;
    openMore();
};

/** The route's new view for the address `url`: the frame of the page opening there, with what the view was made of, where it stands. */
export const titleView = (view: HTMLElement, url: string) => {
    const tree = first;
    if (!tree || tree.routed || !tree.frame.isConnected || compactId(new URLSearchParams(url.split('?')[1]).get('id')) !== tree.id) return undefined;
    const { frame } = tree;
    tree.routed = true;
    for (const { name, value } of Array.from(view.attributes)) if (name !== 'class') frame.setAttribute(name, value);
    frame.classList.add(...Array.from(view.classList));
    frame.append(...Array.from(view.childNodes));
    return frame;
};

/** The route's view takes the opening title's page in, as it stands; its own element and how to end it. */
export const takeTitleFirst = (view: HTMLElement, type: string, item?: BaseItemDto) => {
    const tree = first;
    if (!tree || tree.taken || tree.frame !== view || !item || compactId(item.Id) !== tree.id) return undefined;
    tree.taken = true;
    tree.type = type;
    tree.item = item;
    const { host, root } = tree;
    giveTitleSlots(host, view);
    view.classList.remove(FRAME);
    // It stands already: React draws the rest of it in slices, and a key is served between them (ip.33).
    startTransition(() => root.render(page(tree, view)));
    return { host, unmount: () => setTimeout(() => root.unmount()) };
};

/**
 * What the plugin's and Jellyfin's events keep current while a page is ready, read again if an event may have been missed: this title's
 * own, not those of pages left open.
 */
const readAgain = (item: BaseItemDto) => {
    const seriesId = rowSeriesId(item);
    const files = [item.Id, ...(item.MediaSources ?? []).map(source => source.Id)].map(compactId);
    const own = ({ queryKey: [, , , surface, id], state }: Query) => {
        if (surface === 'SeriesEpisodes' || surface === 'CoveredEpisodeFiles') return !!seriesId && id === seriesId;
        if (surface !== 'EpisodeItem') return false;
        return files.includes(compactId(String(id))) || (!!seriesId && (state.data as BaseItemDto | undefined)?.SeriesId === seriesId);
    };
    return queryClient.refetchQueries({ type: 'active', stale: true, predicate: own }, { cancelRefetch: false });
};

/** The card answers the press first: its page, when it was not built ahead, is one long piece of work. */
const drawUnseen = (tree: First, item?: BaseItemDto) => {
    tree.waits?.classList.add(PRESSED);
    if (tree.host.firstChild) draw(item);
    // Its own read may have drawn it by then.
    else void nextPaint().then(() => (first === tree && tree.waits && !tree.item ? draw(item) : undefined));
};

/** The page built ahead for this title, when it is that one. */
const takeAhead = (id: string, type: string | null | undefined, client: ApiClient, path: string) => {
    if (ahead?.id !== compactId(id) || ahead.type !== type || ahead.path !== path || ahead.client !== client) return undefined;
    const ready = ahead;
    ahead = undefined;
    return ready;
};

const open = (id: string, type: string | null | undefined, client: ApiClient, path = window.location.hash, view?: HTMLElement, card?: HTMLElement) => {
    const ready = takeAhead(id, type, client, path);
    endSelection();
    if (first?.id === compactId(id)) return;
    clearTitleFirst();
    if (!redesignedPage(type)) {
        if (ready) fell(ready);
        return;
    }
    // One whose drawing is still under way is drawn at once instead, the head first.
    if (ready && !ready.host.firstChild) ready.ahead = undefined;
    const tree = ready ?? plant(id, type!, client, path, view);
    asked = undefined;
    first = Object.assign(tree, { from: document.activeElement, waits: card, timer: setTimeout(giveBack, OPENS_MS) });
    window.addEventListener('keydown', key, true);
    window.addEventListener('pointerdown', pointed, true);
    window.addEventListener('popstate', leave);
    window.addEventListener('hashchange', leave);
    document.addEventListener('viewbeforeshow', leave);
    if (card) hideAhead(tree);
    else show(first);
    if (!tree.frame.isConnected) amongViews().appendChild(tree.frame);
    const kept = keptTitle(client, id);
    openingKept(!!kept);
    openingAhead(tree.ahead && (tree.ahead.ms ?? 0));
    if (card) drawUnseen(first, kept);
    else draw(kept);
    if (!tree.ahead) return;
    if (tree.controls) toControls();
    void first.painted?.then(() => kept && readAgain(kept));
};
// At the press: the item's read is under way, and may answer before the page comes.
onTitlePressed((id, type, client, read, path, go, card) => {
    open(id, type, client, path, undefined, layoutManager.tv ? undefined : card);
    const opened = openingOf(id);
    if (!opened) return false;
    // Its own opening, and its own user, or the answer is nobody's: the client is the same one for whoever signs in next.
    const userId = client.getCurrentUserId();
    const changes = libraryChanges();
    read.then(item => {
        if (first !== opened || client.getCurrentUserId() !== userId) return;
        const now = sameAsKept(client, item);
        keepTitle(client, now, changes);
        shareRead(client, now, changes);
        draw(now);
    }, () => undefined);
    opened.go = go;
    // It is given the time to open from when it goes on: the frame before that can take longer than that on a TV.
    clearTimeout(opened.timer);
    if (opened.waits) {
        // Unseen, it takes every answer as it comes.
        if (!opened.item) readPressed(client, id, type, path);
        void showWhenIn(opened);
        return true;
    }
    if (!opened.item) {
        // Its words come first, and are waited for no longer than the press is given to open anything.
        takeAfter(new Promise<void>(resolve => {
            opened.letIn = resolve;
            setTimeout(resolve, OPENS_MS);
            read.then(() => opened.words).then(resolve, resolve);
        }));
        readPressed(client, id, type, path);
    }
    const on = () => {
        if (first === opened) letGo();
    };
    // The route's own work holds the page up: a title not read ahead has its words and its picture in first, if they come soon.
    if (opened.item) {
        void nextPaint().then(on);
    } else {
        const late = setTimeout(on, SOON_MS);
        read.then(() => {
            clearTimeout(late);
            return opened.painted;
        }).then(on, on);
    }
    return true;
});

/** As the page comes: its first frame stands, unless the press has drawn it already. `type` when it is known before the item. */
export const titleFirst = (id: string, type: string | null | undefined, client: ApiClient, view: HTMLElement) => {
    if (first?.id !== compactId(id)) clearTitleFirst();
    open(id, type, client, undefined, view);
};

/** The item as read now (`changes` as `asked` in `keepTitle`): the first frame shows it; settled when the rest of the page may be built. */
export const firstFrame = (client: ApiClient, item: BaseItemDto, changes: number, view: HTMLElement) => {
    if (!item.Id) return undefined;
    shareRead(client, item, changes);
    titleFirst(item.Id, item.Type, client, view);
    if (first) draw(item);
    return first?.painted;
};

/** The next part of the page, once the one before stands: its episode row, then on the TV its rows below. */
const buildMore = (tree: Tree) => {
    const row = !tree.rows && hasEpisodeRow(tree.type);
    if (!row && (tree.foot || !layoutManager.tv)) return;
    betweenKeys(() => {
        if (ahead !== tree) return;
        if (row) tree.rows = true;
        else tree.foot = true;
        startTransition(() => tree.root.render(page(tree)));
    });
};

/**
 * How long the remote rests on a card before its page is built. At the 0.4 s its data is read after, a walk over Home built one at every
 * short pause, and the TV decoded and drew it under the next presses: frames of 0.1 to 0.35 s on the G2 (ip.84).
 */
const BUILD_REST_MS = 1000;

/**
 * The selected card's page, built out of sight in idle time and laid out in its place, so the press only shows it. One at a time, its
 * head and then its episode row; React draws each in slices a key press is served between. On the TV its rows below too, each part in a
 * rest of the remote's own (ip.81), or a Down straight after the press waited for them. It is `jfmod-away`, so the remote's way from card to card
 * does not find its controls (`focusManager.js`).
 */
const build = (client: ApiClient, item: BaseItemDto, path: string) => {
    const id = compactId(item.Id);
    if (ahead?.id === id && ahead.path === path || !redesignedPage(item.Type)) return;
    drop();
    const tree = ahead = plant(id, item.Type!, client, path);
    tree.item = item;
    betweenKeys(() => {
        if (ahead !== tree) return;
        tree.ahead = { start: performance.now() };
        hideAhead(tree);
        amongViews().appendChild(tree.frame);
        startTransition(() => tree.root.render(page(tree)));
    }, BUILD_REST_MS);
};
/** Another card is selected, or none: at the next quiet moment, so the key press that moved is not held up. */
const drop = () => {
    const tree = ahead;
    ahead = undefined;
    if (tree?.host.firstChild) betweenKeys(() => fell(tree));
    else if (tree) fell(tree);
};
onTitleSelected(build, drop);
