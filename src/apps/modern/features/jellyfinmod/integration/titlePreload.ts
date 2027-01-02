import type { BaseItemDto } from '@jellyfin/sdk/lib/generated-client';
import type { ApiClient } from 'jellyfin-apiclient';
import layoutManager from 'components/layoutManager';
import { ServerConnections } from 'lib/jellyfin-apiclient';
import { getItemBackdropImageUrl } from 'lib/jellyfin-apiclient/utils/backdropImage';
import Events from 'utils/events';

import { OutboundWebSocketMessageType } from '@jellyfin/sdk/lib/websocket';
import { replaceEqualDeep } from '@tanstack/react-query';
import { queryClient } from 'utils/query/queryClient';

import { discoverTitleQuery } from '../api/modApi';
import { seasonsWithEpisodes } from '../design/BrowsePage';
import { prefetchNativeEntry } from '../hooks/useEntries';
import { sameItemId } from '../constants/versions';
import { redesignedPage } from '../design/Root';
import { episodeItemQuery, firstStills, firstTmdbStills, prefetchSeries, rowSeriesId } from '../design/SeriesEpisodes';
import { languageNamesQuery } from '../design/TitlePage';
import { backdropBlur } from '../design/imageReveal';
import { itemText } from '../design/titleModel';
import { getTmdbImage } from '../utils/entryLinks';
import { nextCards } from '../utils/moreCards';
import { backdropSize } from '../utils/preparedSizes';
import { libraryChanges, onLibraryChange } from './libraryChanges';
import { onUserDataWritten, withUserData, writeUserData } from './playedWrites';
import { aheadItemRead } from './sharedItemRead';
import { compactId, opensPath, opensTitle } from './titleOpening';
import { shownSource } from './titleState';

/**
 * A title page's item as its own read has it, kept for the 50 titles most recently selected or opened (ip.13; the user, 2026-12-20:
 * "preload when selected … keep let's say 50 recent ones"), with its backdrop and its head's text worked out. Its first frame draws
 * the whole head from it at the press: the text, Play or Resume with the time, the actions and the tracks (ip.17; the user,
 * 2026-12-21: "Can this info be prepared ahead?"). A series' card also reads its episodes and its entry ahead, which its main
 * button needs. In memory only, for one server and user at a time; the server's user data events are written into what is kept, so a
 * kept title is never one whose progress has moved since, and the page's own fresh read draws over it anyway.
 */
const LIMIT = 50;
/**
 * How long a card stays selected before its title is read: on the TV φ⁻² s, more than a step of a held arrow key; under a pointer φ⁻⁵ s,
 * more than it takes to pass over a card, and well before the click (ip.61).
 */
const SELECTED_MS = { tv: 382, pointer: 90 };

const kept = new Map<string, { item: BaseItemDto }>();
/**
 * The backdrops of the same number of titles, by address, compressed as they came (about 170 KB each): a page draws one of these in its
 * first frame, and one only in the browser's own cache had come up to a second later on the G2 (ip.39). The least recent goes first.
 */
const pictures = new Map<string, HTMLImageElement>();
const keepPicture = (image: HTMLImageElement) => {
    pictures.delete(image.src);
    pictures.set(image.src, image);
    if (pictures.size > LIMIT) pictures.delete(pictures.keys().next().value!);
};
let owner = '';

const ownerOf = (client: ApiClient) => client.serverId() + '|' + client.getCurrentUserId();
/** Another server or user starts empty. */
const own = (client: ApiClient) => {
    if (ownerOf(client) === owner) return;
    kept.clear();
    readyTitles.clear();
    pictures.clear();
    owner = ownerOf(client);
};

/** The page's own picture, only from a real Backdrop (`TitlePage.tsx`): the same address, so the page's request is answered from here. */
export const titleArt = (client: ApiClient, item: BaseItemDto) => (item.BackdropImageTags?.length || item.ParentBackdropImageTags?.length ?
    getItemBackdropImageUrl(client, item, backdropSize()) : undefined);

/**
 * `asked` is the library's change (`libraryChanges`) the item was read at: one read before the last change is not kept. `ready` holds its
 * picture too, for the title about to open only.
 */
export const keepTitle = (client: ApiClient, item: BaseItemDto, asked = libraryChanges(), ready = true) => {
    if (asked !== libraryChanges()) return;
    own(client);
    const id = compactId(item.Id);
    const art = ready && titleArt(client, item);
    if (art) {
        const image = pictures.get(art) ?? new Image();
        if (!image.src) image.src = art;
        keepPicture(image);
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
    await readAround(client, item, path);
    // Asked for now, not by its page: that is built after a longer rest, and a press before it waited for them (ip.84).
    if (selected === id && !readyTitles.has(id + path)) for (const src of rowStills(client, item, path)) void fetchPicture(src);
    // None when the library has changed meanwhile: the title is read again, and built from that.
    const now = keptTitle(client, id);
    if (selected === id && now) page?.build(client, now, path);
};

const preload = async (client: ApiClient, id: string, type: string | undefined, path: string) => {
    const known = keptTitle(client, id);
    // Kept already, current by the user data events. What it reads around it may not be: a card only passed over kept its item alone.
    if (known) {
        keepTitle(client, known);
        await buildAhead(client, id, path);
        return;
    }
    const asked = ownerOf(client);
    const changes = libraryChanges();
    const userId = client.getCurrentUserId();
    // A computer's page is built as soon as it can be: what it needs besides the item is asked for beside it.
    if (!layoutManager.tv) readPressed(client, id, type, path);
    const item: BaseItemDto | undefined = await (layoutManager.tv ? client.getItem(userId, id) : aheadItemRead(client, userId, id));
    if (!item || ownerOf(client) !== asked || libraryChanges() !== changes) return;
    shareRead(client, item);
    keepTitle(client, item);
    if (selected === id) await buildAhead(client, id, path);
};

/**
 * The titles on the screen and on the next one, to the right and below, each with the address its card opens: the screen's first, then by
 * how far they are from the focus.
 */
const titlesAround = (origin: HTMLElement) => {
    const from = origin.getBoundingClientRect();
    const { innerWidth: width, innerHeight: height } = window;
    const found = new Map<string, { path: string; far: number }>();
    for (const card of origin.closest('.page')?.querySelectorAll<HTMLElement>('[data-id][data-type]') ?? []) {
        const box = card.getBoundingClientRect();
        const near = box.width && box.right > 0 && box.left < 2 * width && box.bottom > 0 && box.top < 2 * height;
        const id = near && ['Movie', 'Series', 'Season', 'Episode'].includes(card.getAttribute('data-type')!) ? opensTitle(card, card) : null;
        const screens = box.left >= width || box.top >= height ? width + height : 0;
        const far = screens + Math.hypot(box.left - from.left, box.top - from.top);
        if (id && far < (found.get(id)?.far ?? Infinity)) found.set(id, { path: opensPath(card, card), far });
    }
    return [...found].sort(([, a], [, b]) => a.far - b.far);
};

const idle = () => new Promise<void>(resolve => {
    if (window.requestIdleCallback) window.requestIdleCallback(() => resolve());
    else setTimeout(resolve);
});

/** A picture into the browser's own cache, not decoded; given up when `signal` says the remote has moved. A backdrop is kept (`keepPicture`). */
const fetchPicture = (src: string, signal?: AbortSignal, backdrop = false) => new Promise<void>(resolve => {
    const image = new Image();
    const end = () => {
        image.onload = image.onerror = null;
        // A move after it has come does not empty a kept one.
        signal?.removeEventListener('abort', end);
        if (signal?.aborted) image.src = '';
        else if (backdrop && image.naturalWidth) keepPicture(image);
        resolve();
    };
    image.onload = image.onerror = end;
    signal?.addEventListener('abort', end, { once: true });
    image.src = src;
});

/** The pictures an episode row starts with; none for a movie. */
const rowStills = (client: ApiClient, item: BaseItemDto, path: string) => {
    const api = ServerConnections.getApi(client.serverId());
    return api && item.Type !== 'Movie' ? firstStills(api, client.getCurrentUserId(), item, path) : [];
};

/** What a kept title's page needs besides its item, its picture and its row's first stills. */
const readTitle = async (client: ApiClient, id: string, path: string, signal: AbortSignal) => {
    const item = keptTitle(client, id);
    if (!item) return;
    await readAround(client, item, path);
    await idle();
    const art = titleArt(client, item);
    for (const src of [art, ...rowStills(client, item, path)]) if (src && !signal.aborted && !pictures.has(src)) await fetchPicture(src, signal, src === art);
};

/** What was read around a title, by id and address, since the library last changed: not asked again. */
const readyTitles = new Set<string>();

/**
 * Reads the titles on the screen and the next one ahead (ip.37, the user 2026-12-27: "You know what will be show and you can load what's on
 * the screen, during scrolling you preload the next page always but TV should not jitter, cancel request if moving too fast"). One title
 * at a time, each step when the browser is idle, so a press is never behind them; the next move ends it, and the next rest goes on. Data
 * only: nothing is built or drawn. What is held is kept current by events (`watchChanges`).
 */
const readScreen = async (client: ApiClient, origin: HTMLElement, signal: AbortSignal) => {
    const api = ServerConnections.getApi(client.serverId());
    if (!api) return;
    const userId = client.getCurrentUserId();
    const asked = ownerOf(client);
    const changes = libraryChanges();
    const over = () => signal.aborted || document.activeElement !== origin || ownerOf(client) !== asked || libraryChanges() !== changes;
    const readTitles = async () => {
        for (const [id, { path }] of titlesAround(origin)) {
            // Its item may have gone since, as the oldest kept one.
            if (readyTitles.has(id + path) && keptTitle(client, id)) continue;
            await idle();
            if (over()) return;
            if (!keptTitle(client, id)) {
                const { data } = await api.axiosInstance.get<BaseItemDto>(`${api.basePath}/Users/${userId}/Items/${id}`, { signal, headers: { Authorization: api.authorizationHeader } });
                await idle();
                if (over()) return;
                shareRead(client, data);
                keepTitle(client, data, changes, false);
            }
            await readTitle(client, id, path, signal);
            if (over()) return;
            readyTitles.add(id + path);
        }
    };
    // A library's next rows are drawn after its first (`useDrawnCards`), also while these are read: those of the next screen are read as
    // they come (ip.78).
    const grid = origin.closest('.libposters');
    while (!over()) {
        const cards = grid?.childElementCount;
        await readTitles();
        if (!grid?.lastElementChild || over()) return;
        if (grid.childElementCount !== cards) continue;
        const drawn = grid.lastElementChild.getBoundingClientRect().top < 2 * window.innerHeight && nextCards();
        if (!drawn) return;
        await drawn;
    }
};

/**
 * A change to the user's watched state, progress or favourites (the server sends each item's whole user data) is written into the
 * kept titles, the series episodes and the episodes' files it names, so a kept title is never one whose progress has moved since it was read.
 */
let watching = '';
let unwatch: (() => void) | undefined;
onUserDataWritten(changed => {
    for (const [id, entry] of kept) if (changed.has(id)) entry.item = withUserData(entry.item, changed);
});
function watchChanges(client: ApiClient) {
    if (watching === owner) return;
    unwatch?.();
    watching = owner;
    const api = ServerConnections.getApi(client.serverId());
    unwatch = api?.subscribe([OutboundWebSocketMessageType.UserDataChanged], ({ Data }) => {
        if (compactId(Data?.UserId) !== compactId(client.getCurrentUserId())) return;
        writeUserData(api, client.getCurrentUserId(), new Map((Data?.UserDataList ?? []).map(userData => [compactId(userData.ItemId), () => userData])));
    });
}

/**
 * A title that is not in the library (TM2), read while its card rests selected (tm2.r2): what TMDB says of it, its picture, and a series'
 * first season with the stills its row starts with. Its page finds them all there.
 */
const prepareTmdbTitle = async (client: ApiClient, path: string, signal: AbortSignal) => {
    const api = ServerConnections.getApi(client.serverId());
    const asked = new URLSearchParams(path.slice(path.indexOf('?')));
    const type = asked.get('tmdbType') === 'series' ? 'series' : 'movie';
    const tmdbId = Number(asked.get('tmdbId'));
    if (!api || !tmdbId) return;
    const season = asked.has('season') ? Number(asked.get('season')) : undefined;
    const userId = client.getCurrentUserId();
    const title = await queryClient.query(discoverTitleQuery(api, userId, type, tmdbId, season));
    // A read already asked for is left to end, as the page being opened may be waiting for the same one; nothing more is asked for.
    if (!title || signal.aborted) return;
    const art = getTmdbImage(title.metadata.backdropPath, 'w1280') ?? getTmdbImage(title.metadata.posterPath, 'w500');
    const first = type === 'series' && season === undefined ? seasonsWithEpisodes(title.metadata)[0]?.number : undefined;
    const row = first === undefined ? undefined : queryClient.query(discoverTitleQuery(api, userId, type, tmdbId, first)).catch(() => undefined);
    if (art && !pictures.has(art)) await fetchPicture(art, signal, true);
    for (const still of firstTmdbStills((await row)?.episodes ?? [])) if (!signal.aborted) await fetchPicture(still, signal);
};

let selected: string | null = null;
/** Reads the selected title ahead, once its card has rested. */
let readSelected: (() => void) | undefined;
let timer: ReturnType<typeof setTimeout> | undefined;
let screen: AbortController | undefined;
/** Nothing is selected any more, or the press has come: the page reads for itself. */
export const endSelection = () => {
    clearTimeout(timer);
    screen?.abort();
    selected = null;
    readSelected = undefined;
    page?.drop();
};

/** Under the pointer or the focus: how long it rests there before anything is read. */
const restMs = () => (layoutManager.tv ? SELECTED_MS.tv : SELECTED_MS.pointer);

let resting: Element | undefined;
/** True for the card of a title that is not in the library: it is read once it has rested. */
const selectTmdb = (target: EventTarget | null) => {
    const card = target instanceof Element ? target.closest('a[href*="tmdbType="]') : null;
    const path = card?.getAttribute('href');
    if (!card || !path) return false;
    // A card drawn again in its place is read for itself.
    if (path === selected && resting?.isConnected) return true;
    endSelection();
    resting = card;
    const client = ServerConnections.currentApiClient();
    if (!client?.getCurrentUserId()) return true;
    selected = path;
    // eslint-disable-next-line compat/compat -- webOS 6 is Chromium 79 and every browser with a pointer has it.
    const { signal } = screen = new AbortController();
    timer = setTimeout(() => {
        // The results may have changed under it meanwhile.
        if (card.isConnected && card.getAttribute('href') === path) prepareTmdbTitle(client, path, signal).catch(() => undefined);
    }, restMs());
    return true;
};

const select = (target: EventTarget | null) => {
    if (selectTmdb(target)) return;
    const card = target instanceof Element ? target.closest<HTMLElement>('[data-id][data-type]') : null;
    // The title a press on this card would open; a person's page has no first frame.
    const id = card && card.getAttribute('data-type') !== 'Person' ? opensTitle(target as Element, card) ?? opensTitle(card, card) : null;
    if (id && id === selected) return;
    endSelection();
    const serverId = card?.getAttribute('data-serverid');
    const client = serverId ? ServerConnections.getApiClient(serverId) : ServerConnections.currentApiClient();
    // On the TV a rest anywhere on Home, its hero's buttons too, reads the screen ahead.
    const origin = layoutManager.tv && target instanceof HTMLElement && (id || target.closest('.homePage')) ? target : undefined;
    if (!(id || origin) || !client?.getCurrentUserId()) return;
    selected = id;
    const path = id ? opensPath(target as Element, card!) : '';
    // A Home episode's card opens its series.
    const type = id && compactId(card!.getAttribute('data-id')) === compactId(id) ? card!.getAttribute('data-type')! : 'Series';
    // eslint-disable-next-line compat/compat -- the TV only: webOS 6 is Chromium 79, which has it.
    const { signal } = screen = new AbortController();
    timer = setTimeout(() => {
        readSelected = () => {
            (id ? preload(client, id, type, path) : Promise.resolve()).then(() => (origin && !signal.aborted ? readScreen(client, origin, signal) : undefined)).catch(() => undefined);
        };
        readSelected();
    }, restMs());
};

// A title's files, words or picture may be others now, and an added version names only itself: what was read goes, and the card that rests
// selected is read again.
onLibraryChange(() => {
    kept.clear();
    readyTitles.clear();
    page?.drop();
    readSelected?.();
});

document.addEventListener('focusin', event => {
    if (layoutManager.tv) select(event.target);
});
// A card focused while the app was still loading this (ip.82).
if (layoutManager.tv) select(document.activeElement);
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
