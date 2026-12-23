import type { BaseItemDto } from '@jellyfin/sdk/lib/generated-client';
import type { ApiClient } from 'jellyfin-apiclient';
import React from 'react';
import { flushSync } from 'react-dom';
import { createRoot, type Root } from 'react-dom/client';

import focusManager from 'components/focusManager';
import layoutManager from 'components/layoutManager';
import { ServerConnections } from 'lib/jellyfin-apiclient';
import { getKeyName } from 'scripts/keyboardNavigation';

import { pageDevice } from '../design/Root';
import { TitleFirst } from '../design/TitleFirst';
import { hasTitleFirst } from '../design/TitlePlaceholder';
import { knownWithoutFile } from './cardGetRelease';
import { FIRST_BUILT, FIRST_PICTURE, FIRST_TEXT, openingKept, openingMark, PAGE_LAID_OUT } from './openingLog';
import { holdStockRead } from './sharedItemRead';
import { compactId, onTitlePressed } from './titleOpening';
import { endSelection, keptTitle, titleArt } from './titlePreload';

/**
 * The first frame of a movie's or a series' page (ip.12), over the page until that is drawn: at the press when the card says what
 * opens, else when the page comes. It is a page of its own in the body, so it stands before the route, the template and the page's
 * React are there, and everything else waits until its text has been painted (`firstFrame`, and upstream's controller through
 * `sharedItemRead.js`). The computer and the TV; a phone keeps its page.
 */
interface First {
    id: string;
    type: string;
    client: ApiClient;
    /** The address the page opens at: at the press it is not the window's yet. */
    path: string;
    item?: BaseItemDto;
    host: HTMLElement;
    root: Root;
    /** Settled once the frame with the text has been painted, and with the picture if that comes soon. */
    painted?: Promise<void>;
    /** OK was pressed before there was a button to press. */
    pressed?: boolean;
    /** The first frame's button the remote was last on, for the page's same button to take over (ip.17). */
    focused?: string;
    /** More was pressed: the page's own More opens as it takes over, with the page's own items (ip.17). */
    more?: boolean;
    timer: ReturnType<typeof setTimeout>;
}
let first: First | undefined;

const ON = 'jfmod-titleFirstOn';
const MAIN = 'main';
/** A press that opened nothing after all gives the page back. */
const OPENS_MS = 1500;
/** The longest the rest of the page waits for the picture, φ⁻³ s. */
const PICTURE_MS = 236;

/** The next frame has been painted. A hidden window paints none. */
const nextPaint = () => new Promise<void>(resolve => {
    if (document.hidden) setTimeout(resolve);
    else requestAnimationFrame(() => setTimeout(resolve));
});

/** The hero has its picture (`Head.tsx` `useLoaded`) and has been painted with it, or the frame has gone. */
const pictureShown = async (host: HTMLElement) => {
    while (host.isConnected && !host.querySelector('.jfmod-heroIn')) await nextPaint();
    await nextPaint();
};

const opensHere = (id: string) => window.location.hash.startsWith('#/details') && compactId(new URLSearchParams(window.location.hash.split('?')[1]).get('id')) === id;

const draw = (item?: BaseItemDto) => {
    if (item && first!.item === item) return;
    first!.item = item;
    const { host, root, type, client, id, path } = first!;
    const art = item && titleArt(client, item);
    const noFile = item?.IsPlaceHolder || knownWithoutFile(ServerConnections.getApi(client.serverId()), client.getCurrentUserId(), id);
    // The page behind takes its own layout first, so a stall says which of the two it is in (`openingLog.ts`, TV only).
    if (layoutManager.tv && item && !first!.painted) {
        host.getBoundingClientRect();
        openingMark(PAGE_LAID_OUT, id);
    }
    flushSync(() => root.render(<TitleFirst type={type} path={path} item={item} art={art} tracks={!noFile} host={host} takePress={takePress} pressMore={pressMore} />));
    if (!item || first!.painted) return;
    openingMark(FIRST_BUILT, id);
    // A frame that has gone painted nothing, and another title may be opening.
    const painted = (part: string) => {
        if (host.isConnected) openingMark(part, id);
    };
    const text = nextPaint().then(() => painted(FIRST_TEXT));
    if (!art) {
        first!.painted = text;
        return;
    }
    const picture = pictureShown(host).then(() => painted(FIRST_PICTURE));
    // Building the page keeps the browser from drawing: a picture about to come is let in first.
    const enough = new Promise<void>(resolve => {
        setTimeout(resolve, PICTURE_MS);
    });
    first!.painted = text.then(() => Promise.race([picture, enough]));
};

const leave = () => {
    if (first && !opensHere(first.id)) clearTitleFirst();
};

/** OK pressed early, once: the first frame's controls press it when they are drawn (`TitleFirst.tsx`). */
const takePress = () => {
    const pressed = !!first?.pressed;
    if (first) first.pressed = false;
    return pressed;
};

/** More pressed on the first frame: its menu holds items only the page adds (Play from Start, versions, ratings), so the page's opens. */
const pressMore = () => {
    if (first) first.more = true;
};

/** A dialog one of the first frame's controls opened (Watched's confirmation): the keys and the focus are its own. */
const dialogOpen = () => !!document.querySelector('.dialogContainer > .opened');

/**
 * The remote over the first frame: on its controls OK presses the focused one (once, not while held) and Left and Right move along
 * them (ip.17); anything else, or before there are controls, would move on the page left behind or open its card again.
 */
const key = (event: KeyboardEvent) => {
    const name = getKeyName(event);
    if (!first || !layoutManager.tv || dialogOpen() || !['Enter', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(name)) return;
    const onControls = !!document.activeElement && first.host.contains(document.activeElement) && !!document.activeElement.closest('.actbar');
    if (onControls && (name === 'ArrowLeft' || name === 'ArrowRight' || (name === 'Enter' && !event.repeat))) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (name === 'Enter' && !event.repeat && !first.host.querySelector('.actbar button')) first.pressed = true;
};

/** Takes the first frame away: that title's only, when one is named. */
export function clearTitleFirst(title?: string | null) {
    if (!first || title && compactId(title) !== first.id) return;
    const { id, host, root, timer, pressed, focused, more } = first;
    first = undefined;
    clearTimeout(timer);
    window.removeEventListener('keydown', key, true);
    window.removeEventListener('popstate', leave);
    window.removeEventListener('hashchange', leave);
    document.removeEventListener('viewbeforeshow', leave);
    document.body.classList.remove(ON);
    // The page's same button takes the focus the first frame's had, before the frame goes, so the ring never leaves the screen.
    const page = document.querySelector('.page:not(.hide) .jfmod-dsTitleHost .actbar');
    const same = focused && page ? Array.from(page.querySelectorAll<HTMLElement>('button')).find(button => button.dataset.dsCommand === focused || (focused === MAIN && button.matches('button.play'))) : undefined;
    if (same && opensHere(id) && !dialogOpen()) focusManager.focus(same);
    host.remove();
    // Not while the page's React, which calls this as it commits, is rendering.
    setTimeout(() => root.unmount());
    // OK pressed early plays, as it would have on the button that takes the focus now; it never starts a download nobody has seen
    // offered.
    if (pressed && opensHere(id)) document.querySelector<HTMLElement>('.page:not(.hide) .jfmod-dsTitleHost .actbar button.play:not(.mainb):not(.off)')?.click();
    if (more && opensHere(id)) page?.querySelector<HTMLElement>('button[data-ds-command="btnMoreCommands"]')?.click();
}

const open = (id: string, type: string | null | undefined, client: ApiClient, path = window.location.hash) => {
    endSelection();
    if (first?.id === compactId(id)) return;
    clearTitleFirst();
    if (!hasTitleFirst(type) || !['computer', 'tv'].includes(pageDevice())) return;
    const host = document.createElement('div');
    // The page's own classes give it the page's own place under the bar (`_runtime.scss`).
    host.className = 'jfmod-titleFirst jfmod-dsTitle';
    // Which of its buttons the remote is on (the main button has no command of its own on a series).
    host.addEventListener('focusin', event => {
        const button = event.target instanceof HTMLElement ? event.target.closest<HTMLElement>('.actbar button') : null;
        if (first?.host === host && button) first.focused = button.matches('button.play') ? MAIN : button.dataset.dsCommand;
    });
    const page = document.createElement('div');
    page.className = 'jfmod-dsTitleHost';
    host.appendChild(page);
    document.body.appendChild(host);
    document.body.classList.add(ON);
    first = { id: compactId(id), type: type!, client, path, host, root: createRoot(page), timer: setTimeout(leave, OPENS_MS) };
    window.addEventListener('keydown', key, true);
    window.addEventListener('popstate', leave);
    window.addEventListener('hashchange', leave);
    document.addEventListener('viewbeforeshow', leave);
    const kept = keptTitle(client, id);
    openingKept(!!kept);
    draw(kept);
};
// At the press: the item's read is under way, and may answer before the page comes.
onTitlePressed((id, type, client, read, path) => {
    open(id, type, client, path);
    read.then(item => {
        if (first?.id === compactId(id)) draw(item);
    }, () => undefined);
});

/** As the page comes: its first frame stands, unless the press has drawn it already. `type` when it is known before the item. */
export const titleFirst = (id: string, type: string | null | undefined, client: ApiClient) => {
    if (first?.id !== compactId(id)) clearTitleFirst();
    open(id, type, client);
};

/** The item as read now: the first frame shows it; settled when the rest of the page may be built. */
export const firstFrame = (client: ApiClient, item: BaseItemDto) => {
    if (!item.Id) return undefined;
    titleFirst(item.Id, item.Type, client);
    if (first) draw(item);
    return first?.painted;
};

holdStockRead((id: string) => (first?.id === compactId(id) ? first.painted : undefined));
export const hasFirstFrame = (type: string | null | undefined) => hasTitleFirst(type) && ['computer', 'tv'].includes(pageDevice());
