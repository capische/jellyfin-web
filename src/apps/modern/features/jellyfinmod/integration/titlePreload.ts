import type { BaseItemDto } from '@jellyfin/sdk/lib/generated-client';
import type { ApiClient } from 'jellyfin-apiclient';
import layoutManager from 'components/layoutManager';
import { ServerConnections } from 'lib/jellyfin-apiclient';
import { getItemBackdropImageUrl } from 'lib/jellyfin-apiclient/utils/backdropImage';
import Events from 'utils/events';

import { compactId, opensTitle } from './titleOpening';

/**
 * What a title page draws first, its text and its backdrop, kept for the 50 titles most recently selected or opened (ip.13; the
 * user, 2026-12-20: "preload when selected … keep let's say 50 recent ones"). In memory only, for one server and user at a time.
 * Never the watched state, the progress or the files: those come from the page's own fresh read.
 */
const LIMIT = 50;
/** How long a card stays selected before its title is read: φ⁻² s, more than a step of a held arrow key. */
const SELECTED_MS = 382;

const TEXT = ['Id', 'ServerId', 'Type', 'Name', 'OriginalTitle', 'Taglines', 'Overview', 'Genres', 'ProductionYear', 'RunTimeTicks', 'ChildCount',
    'OfficialRating', 'Status', 'People', 'BackdropImageTags', 'ParentBackdropItemId', 'ParentBackdropImageTags'] as const;

/** The image element holds the picture's compressed bytes in the browser's memory; it is decoded only where it is drawn. */
interface Kept { item: BaseItemDto; picture?: HTMLImageElement }
const kept = new Map<string, Kept>();
let owner = '';

const ownerOf = (client: ApiClient) => client.serverId() + '|' + client.getCurrentUserId();
/** Another server or user starts empty. */
const own = (client: ApiClient) => {
    if (ownerOf(client) === owner) return;
    kept.clear();
    owner = ownerOf(client);
};

/** The page's own picture, only from a real Backdrop (`TitlePage.tsx`): the same address, so the page's request is answered from here. */
export const titleArt = (client: ApiClient, item: BaseItemDto) => (item.BackdropImageTags?.length || item.ParentBackdropImageTags?.length ?
    getItemBackdropImageUrl(client, item, { maxWidth: window.innerWidth }) : undefined);

export const keepTitle = (client: ApiClient, item: BaseItemDto) => {
    own(client);
    const id = compactId(item.Id);
    const art = titleArt(client, item);
    let picture = kept.get(id)?.picture;
    if (art && picture?.src !== art) {
        picture = new Image();
        picture.src = art;
    }
    // Last in the map is the most recent.
    kept.delete(id);
    kept.set(id, { item: Object.fromEntries(TEXT.map(field => [field, item[field]])), picture: art ? picture : undefined });
    if (kept.size > LIMIT) kept.delete(kept.keys().next().value!);
};

export const keptTitle = (client: ApiClient, id: string) => {
    own(client);
    return kept.get(compactId(id))?.item;
};

const preload = async (client: ApiClient, id: string) => {
    const known = keptTitle(client, id);
    if (known) {
        keepTitle(client, known);
        return;
    }
    const asked = ownerOf(client);
    const item = await client.getItem(client.getCurrentUserId(), id);
    if (ownerOf(client) === asked) keepTitle(client, item);
};

let selected: string | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
/** Nothing is selected any more, or the press has come: the page reads for itself. */
export const endSelection = () => {
    clearTimeout(timer);
    selected = null;
};

const select = (target: EventTarget | null) => {
    const card = target instanceof Element ? target.closest<HTMLElement>('[data-id][data-type]') : null;
    // The title a press on this card would open; a person's page has no first frame.
    const id = card && card.getAttribute('data-type') !== 'Person' ? opensTitle(target as Element, card) ?? opensTitle(card, card) : null;
    if (id === selected) return;
    endSelection();
    const serverId = card?.getAttribute('data-serverid');
    const client = serverId ? ServerConnections.getApiClient(serverId) : ServerConnections.currentApiClient();
    if (!id || !client?.getCurrentUserId()) return;
    selected = id;
    timer = setTimeout(() => {
        preload(client, id).catch(() => undefined);
    }, SELECTED_MS);
};

document.addEventListener('focusin', event => {
    if (layoutManager.tv) select(event.target);
});
document.addEventListener('pointerover', event => {
    if (!layoutManager.tv && event.pointerType === 'mouse') select(event.target);
});
Events.on(ServerConnections, 'localusersignedout', () => {
    endSelection();
    kept.clear();
});
