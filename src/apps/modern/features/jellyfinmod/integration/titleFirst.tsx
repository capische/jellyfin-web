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
import Events from 'utils/events';
import { queryClient } from 'utils/query/queryClient';

import { redesignedPage } from '../design/Root';
import { hasEpisodeRow } from '../design/titleModel';
import { takeAfter } from '../hooks/useEntries';
import { rowSeriesId, seriesHeld } from '../design/SeriesEpisodes';
import { giveTitleSlots, TitlePage } from '../design/TitlePage';
import { afterLayout } from '../utils/afterLayout';
import { betweenKeys } from '../utils/betweenKeys';
import { knownWithoutFile } from './cardGetRelease';
import { FIRST_BUILT, FIRST_PICTURE, FIRST_TEXT, openingAhead, openingKept, openingMark, openingStep, PAGE_WHOLE, PRESS_DRAWS } from './openingLog';
import { libraryChanges } from './libraryChanges';
import { holdStockRead } from './sharedItemRead';
import { compactId, onTitlePressed } from './titleOpening';
import { endSelection, keepTitle, keptTitle, onTitleRead, onTitleSelected, readAround, readPressed, sameAsKept, shareRead, titleArt } from './titlePreload';

/**
 * A redesigned title page (a movie's, a series', a season's or an episode's on the computer and the TV) is one React tree (ip.23), from
 * the press to Back. It is built out of sight while its card rests selected, shown at the press over the page left behind, painted, and
 * only then does the press go on to the route, whose view takes the same tree in (`titlePage.ts`). A press before it is built draws it
 * then, from what is known (ip.12). Everything else waits until its text has been painted (`firstFrame`, and upstream's controller
 * through `sharedItemRead.js`). A phone keeps its page.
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
    calls: { onControls: () => void; onMore: () => void; onDrawn: () => void };
    /** Built while its card was selected: when that began, and how long until its controls stood. */
    ahead?: { start: number; ms?: number };
    /** It has its episode row, which is built after its head. */
    rows?: boolean;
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
    timer: ReturnType<typeof setTimeout>;
}
let first: First | undefined;
let ahead: Tree | undefined;
/**
 * On the TV: one page of a movie's and one of a series' shape, built out of sight while the remote rests, which the next press fills with its
 * own title (ip.41; the user, 2026-12-27: "the pages as templates to be prebuilt? And only data pushed in them?"). Used once and never by a
 * viewer before, so nothing of an earlier visit is in it; the next one is built after.
 */
const spares = new Map<string, Tree>();
/** Still out of sight. */
const waits = (tree: Tree) => ahead === tree || spares.get(tree.type) === tree;

const ON = 'jfmod-titleFirstOn';
const FRAME = 'jfmod-titleFirst';
const AHEAD = 'jfmod-titleAhead';
/** A press that opened nothing after all gives the page back. */
const OPENS_MS = 1500;
/** The longest the rest of the page waits for the picture, and the route for the item, φ⁻³ s. */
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
    frame.classList.add(FRAME, 'jfmod-dsTitle');
    const host = document.createElement('div');
    host.className = 'jfmod-dsTitleHost';
    frame.appendChild(host);
    const tree: Tree = { id: compactId(id), type, client, path, frame, host, routed: !!view, root: createRoot(host), calls: {
        onControls: () => {
            tree.controls = true;
            if (tree.ahead) tree.ahead.ms ??= performance.now() - tree.ahead.start;
            if (waits(tree)) buildRow(tree);
            if (first?.host === host) toControls();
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
        <TitlePage view={view} host={host} type={type} path={path} item={item} art={item && titleArt(client, item)} noFile={noFile} rows={tree.rows} {...tree.calls} />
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
    if (!tree || tree.taken) return;
    const { host, id, client } = tree;
    if (tree.item !== item || !host.firstChild) {
        tree.item = item;
        // Asked before the page is built, which takes longer than an answer.
        if (item && !tree.ahead && !tree.painted) void readAround(client, item, tree.path);
        if (item && !tree.painted) openingMark(PRESS_DRAWS, id);
        const api = ServerConnections.getApi(client.serverId());
        tree.rows ||= !!item && !!api && hasEpisodeRow(tree.type) && seriesHeld(api, client.getCurrentUserId(), item);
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
    // A press still held has asked for no address yet: this change is an earlier Back's.
    if (first && !first.go && !opensHere(first.id)) clearTitleFirst();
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
    clearTimeout(ended.timer);
    ended.letIn?.();
    takeAfter();
    window.removeEventListener('keydown', key, true);
    window.removeEventListener('pointerdown', letGo, true);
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
    if (first) replaceSpare(first);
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

const open = (id: string, type: string | null | undefined, client: ApiClient, path = window.location.hash, view?: HTMLElement) => {
    const ready = ahead?.id === compactId(id) && ahead.type === type && ahead.path === path && ahead.client === client ? ahead : undefined;
    if (ready) ahead = undefined;
    endSelection();
    if (first?.id === compactId(id)) return;
    clearTitleFirst();
    if (!redesignedPage(type)) {
        if (ready) fell(ready);
        return;
    }
    // One whose drawing is still under way is drawn at once instead, the head first.
    if (ready && !ready.host.firstChild) ready.ahead = undefined;
    const tree = ready ?? (view ? undefined : takeSpare(id, type, client, path)) ?? plant(id, type!, client, path, view);
    asked = undefined;
    first = Object.assign(tree, { from: document.activeElement, timer: setTimeout(giveBack, OPENS_MS) });
    window.addEventListener('keydown', key, true);
    window.addEventListener('pointerdown', letGo, true);
    window.addEventListener('popstate', leave);
    window.addEventListener('hashchange', leave);
    document.addEventListener('viewbeforeshow', leave);
    document.body.classList.add(ON);
    tree.frame.classList.remove(AHEAD);
    tree.frame.removeAttribute('inert');
    if (!tree.frame.isConnected) amongViews().appendChild(tree.frame);
    const kept = keptTitle(client, id);
    openingKept(!!kept);
    openingAhead(tree.ahead && (tree.ahead.ms ?? 0));
    draw(kept);
    if (!tree.ahead) return;
    if (tree.controls) toControls();
    void first.painted?.then(() => kept && readAgain(kept));
};
// At the press: the item's read is under way, and may answer before the page comes.
onTitlePressed((id, type, client, read, path, go) => {
    open(id, type, client, path);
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

// eslint-disable-next-line compat/compat -- capability detection: an engine without it takes the next task.
const whenIdle = (run: () => void) => (window.requestIdleCallback ? window.requestIdleCallback(run) : window.setTimeout(run));

const buildRow = (tree: Tree) => {
    if (tree.rows || !hasEpisodeRow(tree.type)) return;
    betweenKeys(() => {
        if (!waits(tree)) return;
        tree.rows = true;
        startTransition(() => tree.root.render(page(tree)));
    });
};

/** Builds a page out of sight, laid out in its place, between two keys. */
const buildUnseen = (tree: Tree) => {
    betweenKeys(() => {
        if (!waits(tree)) return;
        tree.ahead = { start: performance.now() };
        tree.frame.classList.add(AHEAD);
        tree.frame.setAttribute('inert', '');
        amongViews().appendChild(tree.frame);
        startTransition(() => tree.root.render(page(tree)));
    });
};

/**
 * The selected card's page, built out of sight in idle time and laid out in its place, so the press only shows it. One at a time, its
 * head and then its episode row; React draws each in slices a key press is served between. It is inert, so the remote's way from card to card
 * does not find its controls (`focusManager.js`).
 */
const build = (client: ApiClient, item: BaseItemDto, path: string) => {
    const id = compactId(item.Id);
    if (ahead?.id === id && ahead.path === path || !redesignedPage(item.Type)) return;
    drop();
    const tree = ahead = plant(id, item.Type!, client, path);
    tree.item = item;
    buildUnseen(tree);
};
/** The page of `item` as the next one of its shape, when there is none. */
const buildSpare = (client: ApiClient, item: BaseItemDto, path: string) => {
    const type = item.Type ?? '';
    if (!['Movie', 'Series'].includes(type) || spares.has(type) || !redesignedPage(type)) return;
    const tree = plant(item.Id!, type, client, path);
    tree.item = item;
    spares.set(type, tree);
    buildUnseen(tree);
};
/** The spare page filled with the title that opens: only where all its first frame shows is known, as it was for the one it was built from. */
const takeSpare = (id: string, type: string | null | undefined, client: ApiClient, path: string) => {
    const tree = spares.get(type ?? '');
    const item = keptTitle(client, id);
    const api = ServerConnections.getApi(client.serverId());
    if (!tree?.controls || tree.client !== client || !item || !api) return undefined;
    if (hasEpisodeRow(tree.type) && !(tree.rows && seriesHeld(api, client.getCurrentUserId(), item))) return undefined;
    spares.delete(tree.type);
    // Without its item, so that it is drawn with this one (`draw`).
    return Object.assign(tree, { id: compactId(id), path, item: undefined });
};
/** The next one is built on the page that took the last, once its own rows have had their turn: φ s. */
const SPARE_AFTER_MS = 1618;
const replaceSpare = ({ client, item, path }: Tree) => {
    if (layoutManager.tv && item) setTimeout(() => buildSpare(client, item, path), SPARE_AFTER_MS);
};
const dropSpares = () => {
    const trees = [...spares.values()];
    spares.clear();
    trees.forEach(fell);
};
Events.on(ServerConnections, 'localusersignedout', dropSpares);
onTitleRead(buildSpare);
/** Another card is selected, or none: at the next quiet moment, so the key press that moved is not held up. */
const drop = () => {
    const tree = ahead;
    ahead = undefined;
    if (tree?.host.firstChild) whenIdle(() => fell(tree));
    else if (tree) fell(tree);
};
onTitleSelected(build, drop);

holdStockRead((id: string) => (first?.id === compactId(id) ? first.painted : undefined));
