import type { BaseItemDto, UserItemDataDto } from '@jellyfin/sdk/lib/generated-client';
import type { ApiClient } from 'jellyfin-apiclient';
import layoutManager from 'components/layoutManager';
import { ServerConnections } from 'lib/jellyfin-apiclient';
import { getItemBackdropImageUrl } from 'lib/jellyfin-apiclient/utils/backdropImage';
import Events from 'utils/events';

import { OutboundWebSocketMessageType } from '@jellyfin/sdk/lib/websocket';
import { replaceEqualDeep } from '@tanstack/react-query';
import { queryClient } from 'utils/query/queryClient';

import { prefetchNativeEntry } from '../hooks/useEntries';
import { sameItemId } from '../constants/versions';
import { redesignedPage } from '../design/Root';
import { episodeItemQuery, prefetchSeries, rowSeriesId } from '../design/SeriesEpisodes';
import { languageNamesQuery } from '../design/TitlePage';
import { backdropBlur } from '../design/imageReveal';
import { shownSource } from '../design/titleCommands';
import { itemText } from '../design/titleModel';
import { libraryChanges, onLibraryChange } from './libraryChanges';
import { compactId, opensPath, opensTitle } from './titleOpening';

/**
 * A title page's item as its own read has it, kept for the 50 titles most recently selected or opened (ip.13; the user, 2026-12-20:
 * "preload when selected … keep let's say 50 recent ones"), with its backdrop and its head's text worked out. Its first frame draws
 * the whole head from it at the press: the text, Play or Resume with the time, the actions and the tracks (ip.17; the user,
 * 2026-12-21: "Can this info be prepared ahead?"). A series' card also reads its episodes and its entry ahead, which its main
 * button needs. In memory only, for one server and user at a time; the server's user data events are written into what is kept, so a
 * kept title is never one whose progress has moved since, and the page's own fresh read draws over it anyway.
 */
const LIMIT = 50;
/** How long a card stays selected before its title is read: φ⁻² s, more than a step of a held arrow key. */
const SELECTED_MS = 382;
/** How long until its page is built from that: φ⁻¹ s, more than a steady step from card to card, which the building would hold up. */
const BUILD_MS = 618;

const kept = new Map<string, { item: BaseItemDto }>();
/** The backdrop of the title last selected or opened, ready to draw. The others' stay in the browser's own cache (ip.30). */
let picture: HTMLImageElement | undefined;
let owner = '';

const ownerOf = (client: ApiClient) => client.serverId() + '|' + client.getCurrentUserId();
/** Another server or user starts empty. */
const own = (client: ApiClient) => {
    if (ownerOf(client) === owner) return;
    kept.clear();
    picture = undefined;
    owner = ownerOf(client);
};

/** The page's own picture, only from a real Backdrop (`TitlePage.tsx`): the same address, so the page's request is answered from here. */
export const titleArt = (client: ApiClient, item: BaseItemDto) => (item.BackdropImageTags?.length || item.ParentBackdropImageTags?.length ?
    getItemBackdropImageUrl(client, item, { maxWidth: window.innerWidth }) : undefined);

/**
 * `asked` is the library's change (`libraryChanges`) the item was read at: one read before the last change is not kept. `ready` holds its
 * picture too, for the title about to open only.
 */
export const keepTitle = (client: ApiClient, item: BaseItemDto, asked = libraryChanges(), ready = true) => {
    if (asked !== libraryChanges()) return;
    own(client);
    const id = compactId(item.Id);
    const art = ready && titleArt(client, item);
    if (art && picture?.src !== art) {
        picture = new Image();
        picture.src = art;
    }
    // Last in the map is the most recent.
    kept.delete(id);
    kept.set(id, { item });
    if (kept.size > LIMIT) kept.delete(kept.keys().next().value!);
    // The head's words and the backdrop's blurred copy, so the press does neither work.
    itemText(item);
    backdropBlur(item);
    watchChanges(client);
};

/** An episode's item just read for its page is its row's too (the tracks, the cast): it is not read again (ds.t29). */
export const shareRead = (client: ApiClient, item: BaseItemDto, asked = libraryChanges()) => {
    if (asked !== libraryChanges() || item.Type !== 'Episode' || !item.Id || !redesignedPage(item.Type)) return;
    queryClient.setQueryData(episodeItemQuery(ServerConnections.getApi(client.serverId()), client.getCurrentUserId(), item.Id).queryKey, item);
};

export const keptTitle = (client: ApiClient, id: string) => {
    own(client);
    return kept.get(compactId(id))?.item;
};

/** The item as just read: the kept one itself where nothing in it has changed, so a page built from that is not drawn again (ip.23). */
export const sameAsKept = (client: ApiClient, item: BaseItemDto) => replaceEqualDeep(keptTitle(client, item.Id ?? ''), item) as BaseItemDto;

/**
 * What the main button of a page with an episode row and a title's track line read besides the item, read ahead once per title (their own
 * caches keep them), and by a title nothing read ahead as its item comes, before its page is built (ip.23).
 */
export const readAround = async (client: ApiClient, item: BaseItemDto, path: string) => {
    const api = ServerConnections.getApi(client.serverId());
    if (!api) return;
    const names = queryClient.query(languageNamesQuery(api)).catch(() => undefined);
    const seriesId = item.Type === 'Series' || redesignedPage(item.Type) ? rowSeriesId(item) : '';
    const titleId = seriesId || (item.Type === 'Movie' && item.Id);
    const userId = client.getCurrentUserId();
    // The file a movie's head starts on, when that is another version's item: its position and watched state are its own (`useVersion`).
    const file = item.Type === 'Movie' ? shownSource(item)?.Id : undefined;
    const version = file && !sameItemId(file, item.Id) && queryClient.query(episodeItemQuery(api, userId, file)).catch(() => undefined);
    await Promise.all([names, version, seriesId && prefetchSeries(api, userId, item, path), titleId && prefetchNativeEntry(api, userId, titleId, item.Type === 'Episode' ? item.Id : undefined)]);
};

/** A title pressed before it was read: what its page needs is asked for beside its item, not after it. */
export const readPressed = (client: ApiClient, id: string, type: string | undefined, path: string) => {
    const api = ServerConnections.getApi(client.serverId());
    if (!api || type !== 'Movie' && type !== 'Series') return;
    const userId = client.getCurrentUserId();
    void prefetchNativeEntry(api, userId, id);
    if (type === 'Series') void prefetchSeries(api, userId, { Id: id, Type: type }, path);
};

/** Builds the selected title's page from what has been read, and drops it (`titleFirst.tsx`, ip.23). */
let page: { build: (client: ApiClient, item: BaseItemDto, path: string) => void; drop: () => void } | undefined;
export const onTitleSelected = (build: NonNullable<typeof page>['build'], drop: () => void) => {
    page = { build, drop };
};
const buildAhead = async (client: ApiClient, id: string, path: string) => {
    const item = keptTitle(client, id);
    if (!item) return;
    const rested = new Promise(resolve => {
        setTimeout(resolve, selectedAt + BUILD_MS - performance.now());
    });
    await Promise.all([readAround(client, item, path), rested, titleArt(client, item) && picture?.decode().catch(() => undefined)]);
    // None when the library has changed meanwhile: the title is read again, and built from that.
    const now = keptTitle(client, id);
    if (selected === id && now) page?.build(client, now, path);
};

const preload = async (client: ApiClient, id: string, path: string) => {
    const known = keptTitle(client, id);
    // Kept already, current by the user data events. What it reads around it may not be: a card only passed over kept its item alone.
    if (known) {
        keepTitle(client, known);
        await buildAhead(client, id, path);
        return;
    }
    const asked = ownerOf(client);
    const changes = libraryChanges();
    const item = await client.getItem(client.getCurrentUserId(), id);
    if (ownerOf(client) !== asked || libraryChanges() !== changes) return;
    shareRead(client, item);
    keepTitle(client, item);
    if (selected === id) await buildAhead(client, id, path);
};

/** How many titles near the selected card are read after it: about a row of posters. */
const NEAR = 8;

/** The other titles on the screen, nearest first, each with the address its card opens. */
const nearTo = (card: HTMLElement) => {
    const from = card.getBoundingClientRect();
    const found = new Map<string, { path: string; far: number }>();
    for (const other of card.closest('.page')?.querySelectorAll<HTMLElement>('[data-id][data-type]') ?? []) {
        const box = other.getBoundingClientRect();
        const seen = box.width && box.right > 0 && box.left < window.innerWidth && box.bottom > 0 && box.top < window.innerHeight;
        const id = seen && ['Movie', 'Series', 'Season', 'Episode'].includes(other.getAttribute('data-type')!) ? opensTitle(other, other) : null;
        const far = Math.hypot(box.left - from.left, box.top - from.top);
        if (id && id !== selected && far < (found.get(id)?.far ?? Infinity)) found.set(id, { path: opensPath(other, other), far });
    }
    return [...found].sort(([, a], [, b]) => a.far - b.far).slice(0, NEAR);
};

/**
 * The titles around the card that rests (ip.31), one at a time, so an OK pressed the moment another is reached draws its page from what is
 * held, its ratings and episodes with it. Ends when the remote moves on: the next card that rests goes on from there. What is held already
 * is not read again, and events keep it current as they do the selected one's.
 */
const readNear = async (client: ApiClient, id: string, card: HTMLElement) => {
    for (const [near, { path }] of nearTo(card)) {
        const asked = ownerOf(client);
        const changes = libraryChanges();
        const known = keptTitle(client, near);
        const item = known ?? await client.getItem(client.getCurrentUserId(), near);
        if (selected !== id || ownerOf(client) !== asked || libraryChanges() !== changes) return;
        if (!known) {
            shareRead(client, item);
            keepTitle(client, item, changes, false);
        }
        await readAround(client, item, path);
        if (selected !== id) return;
    }
};

/**
 * A change to the user's watched state, progress or favourites (the server sends each item's whole user data) is written into the
 * kept titles, the series episodes and the episodes' files it names, so a kept title is never one whose progress has moved since it was read.
 */
let watching = '';
let unwatch: (() => void) | undefined;
type Changed = Map<string, UserItemDataDto>;
const withUserData = (item: BaseItemDto, changed: Changed) => {
    const userData = changed.get(compactId(item.Id));
    return userData ? { ...item, UserData: userData } : item;
};
function watchChanges(client: ApiClient) {
    if (watching === owner) return;
    unwatch?.();
    watching = owner;
    const api = ServerConnections.getApi(client.serverId());
    unwatch = api?.subscribe([OutboundWebSocketMessageType.UserDataChanged], ({ Data }) => {
        if (compactId(Data?.UserId) !== compactId(client.getCurrentUserId())) return;
        const changed: Changed = new Map((Data?.UserDataList ?? []).map(userData => [compactId(userData.ItemId), userData]));
        for (const [id, entry] of kept) if (changed.has(id)) entry.item = withUserData(entry.item, changed);
        // This server's and this user's only: another's answers stay their own.
        const mine = ['JellyfinMod', api.basePath, client.getCurrentUserId()];
        const lists = ['SeriesEpisodes', 'CoveredEpisodeFiles'].flatMap(surface => queryClient.getQueryCache().findAll({ queryKey: [...mine, surface] }));
        for (const query of lists) {
            const episodes = query.state.data as BaseItemDto[] | undefined;
            if (episodes?.some(episode => changed.has(compactId(episode.Id)))) queryClient.setQueryData(query.queryKey, episodes.map(episode => withUserData(episode, changed)));
        }
        for (const query of queryClient.getQueryCache().findAll({ queryKey: [...mine, 'EpisodeItem'],
            predicate: candidate => changed.has(compactId(String(candidate.queryKey[4]))) })) {
            const episode = query.state.data as BaseItemDto | undefined;
            if (episode) queryClient.setQueryData(query.queryKey, withUserData(episode, changed));
        }
    });
}

let selected: string | null = null;
/** Reads the selected title ahead, once its card has rested. */
let readSelected: (() => void) | undefined;
let selectedAt = 0;
let timer: ReturnType<typeof setTimeout> | undefined;
/** Nothing is selected any more, or the press has come: the page reads for itself. */
export const endSelection = () => {
    clearTimeout(timer);
    selected = null;
    readSelected = undefined;
    page?.drop();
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
    selectedAt = performance.now();
    const path = opensPath(target as Element, card!);
    timer = setTimeout(() => {
        readSelected = () => {
            preload(client, id, path).then(() => (layoutManager.tv && selected === id ? readNear(client, id, card!) : undefined)).catch(() => undefined);
        };
        readSelected();
    }, SELECTED_MS);
};

// A title's files, words or picture may be others now, and an added version names only itself: what was read goes, and the card that rests
// selected is read again.
onLibraryChange(() => {
    kept.clear();
    page?.drop();
    readSelected?.();
});

document.addEventListener('focusin', event => {
    if (layoutManager.tv) select(event.target);
});
document.addEventListener('pointerover', event => {
    if (!layoutManager.tv && event.pointerType === 'mouse') select(event.target);
});
Events.on(ServerConnections, 'localusersignedout', () => {
    endSelection();
    kept.clear();
    unwatch?.();
    unwatch = undefined;
    watching = '';
});
