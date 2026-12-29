import type { BaseItemDto } from '@jellyfin/sdk/lib/generated-client';
import type { ApiClient } from 'jellyfin-apiclient';
import { ItemAction } from 'constants/itemAction';
import { ServerConnections } from 'lib/jellyfin-apiclient';
import { getItemQuery } from 'hooks/useItem';
import { queryClient } from 'utils/query/queryClient';

import { titlePressed } from './openingLog';
import { openItemRead } from './sharedItemRead';

/*
 * What a title page needs from the moment a card is pressed, so it is there from the app's start. The page's own drawing
 * (`titlePage.ts`, `TitlePage.tsx`) is loaded apart, once Home stands (ip.10).
 */

/**
 * A title page's template paints nothing until the item's type says who paints the page (the user, 2026-11-26: a grey bar flashed
 * on a reload, upstream's `.detailRibbon` showing for a frame or two before the mod's page took the view over). It is hidden by
 * the stylesheet from the moment the view is inserted (`_runtime.scss`); `TITLE_STOCK` gives it back to a type the mod does not
 * paint, a missing item, or a page nothing answers for in three seconds.
 */
export const TITLE_STOCK = 'jfmod-dsTitleStock';

/**
 * The type of the card the last title page was opened from, so the TV's page can stand as its placeholder before its item is read
 * (Instant pages, ip.5). Enter on the TV clicks the card too.
 */
let opened: { id: string; type: string; series: string } | null = null;
export const compactId = (id: string | null | undefined) => (id ?? '').replace(/-/g, '').toLowerCase();
/** A Home episode or season card opens its series' page (poster-card.md, What a Home card opens). */
const seriesOf = (card: HTMLElement) => card.getAttribute('data-jfmod-series-id');
/** The titles whose whole page is the mod's own, from the item: upstream's controller and template are not there at all (ip.45). */
const OWN_TYPES = ['Movie', 'Series', 'Season', 'Episode'];
export const isTitle = (type: string | null | undefined) => OWN_TYPES.includes(type ?? '');
export const TITLE_TYPES = [...OWN_TYPES, 'Person'];
/**
 * The title page a click on this card opens, or null when the click does something else (play, a menu, Watched): a link names it
 * (an episode's name on Home), and the card itself opens its own title, or on Home an episode's series.
 */
export const opensTitle = (target: Element, card: HTMLElement) => {
    const control = target.closest<HTMLElement>('[data-action], a, button, [role="button"]');
    const href = control?.getAttribute('href');
    if (href?.includes('/details?')) return new URLSearchParams(href.slice(href.indexOf('?'))).get('id');
    if (control !== card || !TITLE_TYPES.includes(card.getAttribute('data-type') ?? '')) return null;
    if (card.getAttribute('data-action') === ItemAction.Link) return card.getAttribute('data-id');
    return card.getAttribute('data-action') === ItemAction.None ? seriesOf(card) : null;
};
/** The address that click opens, when it says more than the title: a series' page on an episode or a season (`Cell.tsx`). */
export const opensPath = (target: Element, card: HTMLElement) =>
    target.closest('a')?.getAttribute('href') ?? card.getAttribute('data-jfmod-opens') ?? '';
/**
 * Draws the page's first frame at the press (`titleFirst.tsx`, loaded with the title page's code once Home stands). True when it holds the
 * press until that frame has been painted, and then calls `go`.
 */
let drawFirst: ((id: string, type: string | undefined, client: ApiClient, read: Promise<BaseItemDto>, path: string, go: () => void, card: HTMLElement) => boolean) | undefined;
export const onTitlePressed = (draw: typeof drawFirst) => {
    drawFirst = draw;
};
/** The page's item is asked for as the click opens it, not once its view is loaded (ip.7). True when the press waits for the first frame. */
const readOpened = (target: Element, card: HTMLElement, go: () => void) => {
    const id = opensTitle(target, card);
    if (id) titlePressed(id);
    const serverId = card.getAttribute('data-serverid');
    const client = serverId ? ServerConnections.getApiClient(serverId) : ServerConnections.currentApiClient();
    if (!id || !client) return false;
    const read: Promise<BaseItemDto> = openItemRead(client, client.getCurrentUserId(), id);
    const held = !!drawFirst?.(id, openedType(id), client, read, opensPath(target, card), go, card);
    // Upstream's theme music asks for the same item as the page shows (`themeMediaPlayer.js`): it takes this read (ip.15).
    queryClient.query({ ...getItemQuery(ServerConnections.getApi(client.serverId()), id, client.getCurrentUserId()), queryFn: () => read })
        .catch(() => undefined);
    return held;
};
/** What was pressed, while its press goes on to the page after the first frame (ip.23). */
let going: Element | undefined;
document.addEventListener('click', event => {
    if (going && event.target === going) return;
    const card = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-id][data-type]') : null;
    if (!card) return;
    opened = { id: compactId(card.getAttribute('data-id')), type: card.getAttribute('data-type') ?? '', series: compactId(seriesOf(card)) };
    // A click with a modifier opens another tab: this page stays.
    if (event.ctrlKey || event.metaKey || event.shiftKey) return;
    const target = event.target as Element;
    // What was pressed may have gone while the press was held (a poster's picture that failed gives way to its icon): its control stands in.
    const control = target.closest('[data-action], a, button, [role="button"]') ?? card;
    const held = readOpened(target, card, () => {
        going = [target, control, card].find(node => document.contains(node));
        going?.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window }));
        going = undefined;
    });
    if (!held) return;
    event.preventDefault();
    event.stopImmediatePropagation();
}, true);
export const openedType = (id: string) => {
    if (!opened) return undefined;
    if (opened.id === compactId(id)) return opened.type;
    return opened.series && opened.series === compactId(id) ? 'Series' : undefined;
};

export const holdTitleTemplate = (view: HTMLElement) => {
    view.classList.remove(TITLE_STOCK);
    setTimeout(() => {
        if (!view.classList.contains('jfmod-dsTitle')) view.classList.add(TITLE_STOCK);
    }, 3000);
};
