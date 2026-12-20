import type { BaseItemDto } from '@jellyfin/sdk/lib/generated-client';
import type { ApiClient } from 'jellyfin-apiclient';
import React from 'react';
import { flushSync } from 'react-dom';
import { createRoot, type Root } from 'react-dom/client';

import layoutManager from 'components/layoutManager';
import { ServerConnections } from 'lib/jellyfin-apiclient';
import { getKeyName } from 'scripts/keyboardNavigation';

import { pageDevice } from '../design/Root';
import { TitleFirst } from '../design/TitleFirst';
import { hasTitleFirst } from '../design/TitlePlaceholder';
import { knownWithoutFile } from './cardGetRelease';
import { FIRST_PICTURE, FIRST_TEXT, openingMark } from './openingLog';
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
    item?: BaseItemDto;
    host: HTMLElement;
    root: Root;
    /** Settled once the frame with the text has been painted, and with the picture if that comes soon. */
    painted?: Promise<void>;
    /** OK was pressed before there was a button to press. */
    pressed?: boolean;
    timer: ReturnType<typeof setTimeout>;
}
let first: First | undefined;

const ON = 'jfmod-titleFirstOn';
/** A press that opened nothing after all gives the page back. */
const OPENS_MS = 1500;
/** The longest the rest of the page waits for the picture, φ⁻³ s. */
const PICTURE_MS = 236;

/** The next frame has been painted. A hidden window paints none. */
const nextPaint = () => new Promise<void>(resolve => {
    if (document.hidden) setTimeout(resolve);
    else requestAnimationFrame(() => setTimeout(resolve));
});

/** The hero has its picture (`Head.tsx` `useLoaded`) and has been painted with it. */
const pictureShown = async (host: HTMLElement) => {
    while (host.isConnected && !host.querySelector('.jfmod-heroIn')) await nextPaint();
    await nextPaint();
};

const opensHere = (id: string) => window.location.hash.startsWith('#/details') && compactId(new URLSearchParams(window.location.hash.split('?')[1]).get('id')) === id;

const draw = (item?: BaseItemDto) => {
    if (item && first!.item === item) return;
    first!.item = item;
    const { host, root, type, client, id } = first!;
    const art = item && titleArt(client, item);
    const noFile = item?.IsPlaceHolder || knownWithoutFile(ServerConnections.getApi(client.serverId()), client.getCurrentUserId(), id);
    flushSync(() => root.render(<TitleFirst type={type} item={item} art={art} tracks={!noFile} />));
    if (!item || first!.painted) return;
    const text = nextPaint().then(() => openingMark(FIRST_TEXT));
    if (!art) {
        first!.painted = text;
        return;
    }
    const picture = pictureShown(host).then(() => openingMark(FIRST_PICTURE));
    // Building the page keeps the browser from drawing: a picture about to come is let in first.
    const enough = new Promise<void>(resolve => {
        setTimeout(resolve, PICTURE_MS);
    });
    first!.painted = text.then(() => Promise.race([picture, enough]));
};

const leave = () => {
    if (first && !opensHere(first.id)) clearTitleFirst();
};

/** The remote while there is nothing to focus: an arrow would move on the page left behind, and OK open its card again. */
const key = (event: KeyboardEvent) => {
    const name = getKeyName(event);
    if (!first || !layoutManager.tv || !['Enter', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(name)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (name === 'Enter' && !event.repeat) first.pressed = true;
};

/** Takes the first frame away: that title's only, when one is named. */
export function clearTitleFirst(title?: string | null) {
    if (!first || title && compactId(title) !== first.id) return;
    const { id, host, root, timer, pressed } = first;
    first = undefined;
    clearTimeout(timer);
    window.removeEventListener('keydown', key, true);
    window.removeEventListener('popstate', leave);
    window.removeEventListener('hashchange', leave);
    document.removeEventListener('viewbeforeshow', leave);
    document.body.classList.remove(ON);
    host.remove();
    // Not while the page's React, which calls this as it commits, is rendering.
    setTimeout(() => root.unmount());
    // OK pressed early plays, as it would have on the button that takes the focus now; it never starts a download nobody has seen
    // offered.
    if (pressed && opensHere(id)) document.querySelector<HTMLElement>('.page:not(.hide) .jfmod-dsTitleHost .actbar button.play:not(.mainb):not(.off)')?.click();
}

const open = (id: string, type: string | null | undefined, client: ApiClient) => {
    endSelection();
    if (first?.id === compactId(id)) return;
    clearTitleFirst();
    if (!hasTitleFirst(type) || !['computer', 'tv'].includes(pageDevice())) return;
    const host = document.createElement('div');
    // The page's own classes give it the page's own place under the bar (`_runtime.scss`).
    host.className = 'jfmod-titleFirst jfmod-dsTitle';
    host.setAttribute('aria-hidden', 'true');
    const page = document.createElement('div');
    page.className = 'jfmod-dsTitleHost';
    host.appendChild(page);
    document.body.appendChild(host);
    document.body.classList.add(ON);
    first = { id: compactId(id), type: type!, client, host, root: createRoot(page), timer: setTimeout(leave, OPENS_MS) };
    window.addEventListener('keydown', key, true);
    window.addEventListener('popstate', leave);
    window.addEventListener('hashchange', leave);
    document.addEventListener('viewbeforeshow', leave);
    draw(keptTitle(client, id));
};
// At the press: the item's read is under way, and may answer before the page comes.
onTitlePressed((id, type, client, read) => {
    open(id, type, client);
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
