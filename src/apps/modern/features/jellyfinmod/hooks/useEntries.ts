import { queryOptions, useQuery } from '@tanstack/react-query';
import type { Api } from '@jellyfin/sdk/lib/api';
import { ItemFields } from '@jellyfin/sdk/lib/generated-client/models/item-fields';
import type { UserDto } from '@jellyfin/sdk/lib/generated-client/models/user-dto';
import { getShowApi } from '@jellyfin/sdk/lib/utils/api/show-api';

import { useApi } from 'hooks/useApi';
import { getUserViewsQuery } from 'hooks/api/useUserViews';
import { ServerConnections } from 'lib/jellyfin-apiclient';
import { queryClient } from 'utils/query/queryClient';

import { type EntryDetail, type EntryQuery, getEntries, getEntry } from '../api/modApi';
import { QUEUE_POLL_MS } from '../constants/queue';
import { libraryChanges } from '../integration/libraryChanges';
import { pluginHealthQuery } from './useAcquisition';

/**
 * Entries for the current scope.
 *
 * `placeholderData` keeps the previous page on screen while a filter change refetches: a grid that
 * blanks throws D-pad focus to the top of the page, which is a bug on the TV, not a nicety.
 */
export const getEntriesQuery = (api?: Api, params: EntryQuery = {}, userId?: string) =>
    queryOptions({
        queryKey: ['JellyfinMod', api?.basePath, userId, 'Entries', params],
        queryFn: ({ signal }) => getEntries(api!, params, { signal }),
        placeholderData: (previous, previousQuery) => previousQuery?.queryKey[1] === api?.basePath
            && previousQuery?.queryKey[2] === userId ? previous : undefined,
        enabled: !!api && !!userId,
        // The fork must stay usable when the plugin is absent or older than the web bundle.
        retry: false
    });

export const useEntries = (params: EntryQuery = {}) => {
    const { api, user } = useApi();
    return useQuery(getEntriesQuery(api, params, user?.Id));
};

/**
 * Whether the plugin is installed and answering. Drives graceful degradation. It takes the capabilities' own read when that is under
 * way or has just answered, so the start asks Health once (ip.11).
 */
export const usePluginHealth = () => {
    const { api, user } = useApi();
    return useQuery({
        queryKey: ['JellyfinMod', api?.basePath, user?.Id, 'Health'],
        queryFn: () => queryClient.fetchQuery({ ...pluginHealthQuery(api), staleTime: 10_000 }),
        enabled: !!api && !!user?.Id,
        retry: false,
        staleTime: 5 * 60 * 1000
    });
};

/*
 * A native detail page's entry, read as soon as the page's route is known and kept by entry, so every page of one title (the
 * series, its seasons, the mod's own season and episode pages) draws at once from what any of them read before and refreshes
 * it in the background (P1.FU16). The shared query client keeps it across visits and, through its persister, across reloads.
 */

const normalId = (id: string) => id.replace(/-/g, '').toLowerCase();

/** The entry a Jellyfin item belongs to (a native episode finds its series), or null when the plugin has none. */
export const entryIdQuery = (api: Api, userId: string, jellyfinItemId: string) => queryOptions({
    queryKey: ['JellyfinMod', api.basePath, userId, 'EntryFor', normalId(jellyfinItemId)],
    queryFn: async ({ signal }): Promise<string | null> => (await getEntries(api, { jellyfinItemId, limit: 1 }, { signal })).items[0]?.id ?? null,
    retry: false
});

/** How long a show's whole lists (hundreds of KB) are held once no page shows them: an evening's shows stayed for a day (ip.30). */
export const LISTS_KEPT_MS = 5 * 60_000;

/** An entry's detail: its episodes, seasons, versions and history. */
export const entryDetailQuery = (api: Api, userId: string, entryId: string) => queryOptions({
    queryKey: ['JellyfinMod', api.basePath, userId, 'EntryDetail', entryId],
    queryFn: ({ signal }) => getEntry(api, entryId, { signal }),
    retry: false, gcTime: LISTS_KEPT_MS
});

/**
 * The entry a mod page drew from, kept current (P1.FU27): the catalog's refresh after a library change (the mod's query event
 * handler) reads it again, so a page open while Jellyfin adds the title's placeholder or file can move to Jellyfin's page.
 * Nothing is read on mount: the page's own read already is the value.
 */
export const useLiveEntryDetail = (api: Api, initial: EntryDetail) => {
    const { user } = useApi();
    const live = useQuery({ ...entryDetailQuery(api, user?.Id ?? '', initial.entry.id), enabled: !!user?.Id, staleTime: Infinity,
        initialData: initial,
        // While the plugin fetches the title's ratings, read again every 3 s, as the queue, so they arrive on the open page (ds.t16).
        refetchInterval: query => (query.state.data?.ratingsFetching ? QUEUE_POLL_MS : false) });
    return live.data ?? initial;
};

/** Opens Jellyfin's page for an item in place of the mod's page. */
export const openNativePage = (itemId: string, serverId: string) =>
    window.location.replace('#/details?id=' + encodeURIComponent(itemId) + '&serverId=' + encodeURIComponent(serverId));

/** What a native page needs to know of its item before it draws: its type, a season's series and number, a series' genres. */
export interface NativeItemFacts {
    Id?: string;
    Type?: string;
    SeriesId?: string;
    IndexNumber?: number;
    Genres?: string[];
    /** A Jellyfin placeholder (P1.FU24, P1.FU30): an item with no file to play. */
    IsPlaceHolder?: boolean;
}

type NativeItem = { Id?: string; Type?: string; SeriesId?: string | null; IndexNumber?: number | null; Genres?: string[] | null;
    IsPlaceHolder?: boolean | null };

/** The facts kept of a native item read from Jellyfin. */
export const nativeItemFacts = (item: NativeItem | null | undefined): NativeItemFacts => ({ Id: item?.Id, Type: item?.Type,
    SeriesId: item?.SeriesId ?? undefined, IndexNumber: item?.IndexNumber ?? undefined, Genres: item?.Genres ?? undefined,
    IsPlaceHolder: item?.IsPlaceHolder ?? undefined });

/** A native item's facts; they never change, so a page seen before (or a season listed on its series' page) needs no read. */
export const nativeItemKey = (api: Api, userId: string, itemId: string) => ['JellyfinMod', api.basePath, userId, 'NativeItem', normalId(itemId)];

const keepItemFacts = (api: Api, userId: string, items: NativeItem[]) => {
    for (const item of items) {
        if (item.Id) queryClient.setQueryData<NativeItemFacts>(nativeItemKey(api, userId, item.Id), nativeItemFacts(item));
    }
};

/**
 * A series' Jellyfin seasons; each is kept as a known item, so opening one from here needs no item read. Each carries its
 * `ChildCount`, the episodes Jellyfin has, for the season cards' "N episodes" line (P1.FU21).
 */
export const nativeSeasonsQuery = (api: Api, userId: string, seriesId: string) => queryOptions({
    queryKey: ['JellyfinMod', api.basePath, userId, 'NativeSeasons', seriesId],
    queryFn: async ({ signal }) => {
        // Upstream's controller draws its season cards from the same read (`sharedSeasons`): both fields' sets, one request (ip.15).
        const fields = [ItemFields.ChildCount, ItemFields.ItemCounts, ItemFields.PrimaryImageAspectRatio, ItemFields.CanDelete, ItemFields.MediaSourceCount];
        const items = (await getShowApi(api).getSeasons({ seriesId, userId, fields }, { signal })).data.Items ?? [];
        keepItemFacts(api, userId, items);
        return items;
    },
    // Read again whenever a page draws it (P4.FU12), unless just read (the route's prefetch): a copy kept across a reload is
    // never taken for fresh while Jellyfin has changed the series (a placeholder's row and the mod's missing row both showing).
    staleTime: 2000,
    retry: false
});

/**
 * A series' seasons for upstream's item detail controller (`renderChildren`), as its `apiClient.getSeasons` answered: the page's
 * own read when it is in flight or just answered, so one opening reads the seasons once (ip.15). None without the server's api.
 */
export const sharedSeasons = (serverId: string, userId: string, seriesId: string) => {
    const api = ServerConnections.getApi(serverId);
    return api && queryClient.query(nativeSeasonsQuery(api, userId, seriesId)).then(items => ({ Items: items, TotalRecordCount: items.length }));
};

/**
 * Whether this user can have Live TV programs. Not without the Live TV permission. Otherwise the server lists a Live TV view exactly
 * when Live TV is on for the user (Jellyfin's `LiveTvManager.IsEnabledForUser`: the permission, and a tuner or a second service), and
 * programs exist only then; but a view the user hid from My Media is left out of the list, so a user who hid any view, or views not
 * read yet, count as yes and a server with Live TV never loses a series' schedule (ip.15).
 */
export const mayHaveLivePrograms = async (client: { serverId: () => string; getCurrentUser: () => Promise<UserDto> }) => {
    const user = await client.getCurrentUser();
    if (user.Policy && !user.Policy.EnableLiveTvAccess) return false;
    if (!user.Id || user.Configuration?.MyMediaExcludes?.length) return true;
    const views = queryClient.getQueryData(getUserViewsQuery(ServerConnections.getApi(client.serverId()), { userId: user.Id }).queryKey);
    return !views?.Items || views.Items.some(view => view.CollectionType === 'livetv');
};

/** A season's Jellyfin episodes. */
export const nativeEpisodesQuery = (api: Api, userId: string, seriesId: string, seasonId: string) => queryOptions({
    queryKey: ['JellyfinMod', api.basePath, userId, 'NativeEpisodes', seasonId],
    queryFn: async ({ signal }) => (await getShowApi(api).getEpisodes({ seriesId, seasonId, userId, fields: [ItemFields.Overview] }, { signal })).data.Items ?? [],
    // As the seasons above (P4.FU12).
    staleTime: 2000,
    retry: false
});

/** What a title being opened draws first: its own other answers are taken in once it has been painted, or its opening is over (`titleFirst.tsx`, ip.23). */
const none = Promise.resolve();
let opening: Promise<unknown> = none;
export const takeAfter = (painted: Promise<unknown> = none) => {
    opening = painted;
};
/** The opening under way: a read that asks one thing after another takes it at its start, so no later title's holds it up. */
export const openingNow = () => opening;

/**
 * A GET that leaves at once. Axios sends its request a few promise turns after it is asked, and at an opening those turns queue
 * behind the page being built: the entry's read left 0.5 s after it was asked (CPU 20x), and a series' episodes row waits for it
 * (ip.15). Any failure goes the `usual` way, through axios. Its answer waits for `own`, the opening it was asked for.
 */
export const getNow = async <T>(api: Api, path: string, signal: AbortSignal, usual: () => Promise<T>, own = opening): Promise<T> => {
    try {
        const response = await fetch(api.basePath + path, { headers: api.authorizationHeader ? { Authorization: api.authorizationHeader } : {}, signal });
        if (response.ok) {
            await own;
            return await response.json() as T;
        }
    } catch {
        // The usual way says what is wrong.
    }
    return usual();
};

/**
 * The entry with its detail in one answer (ip.23), kept for the detail's readers unless the library has changed or they have had a newer
 * one since it was asked for; an older plugin is asked for one and then the other.
 */
const readTitleEntry = async (api: Api, userId: string, jellyfinItemId: string, signal: AbortSignal, own?: Promise<unknown>) => {
    const changes = libraryChanges();
    const asked = Date.now();
    const { entry } = await getNow<{ entry?: EntryDetail | null }>(api, '/JellyfinMod/Title/' + encodeURIComponent(jellyfinItemId), signal,
        () => Promise.resolve({}), own);
    if (entry === undefined) return (await getEntries(api, { jellyfinItemId, limit: 1 }, { signal })).items[0]?.id ?? null;
    if (!entry) return null;
    const detail = entryDetailQuery(api, userId, entry.entry.id);
    if (changes === libraryChanges() && (queryClient.getQueryState(detail.queryKey)?.dataUpdatedAt ?? 0) <= asked) {
        // Made with its own options first: data set for a new query alone would be held for a day.
        queryClient.getQueryCache().build(queryClient, queryClient.defaultQueryOptions(detail));
        queryClient.setQueryData(detail.queryKey, entry);
    }
    return entry.entry.id;
};

/**
 * Starts reading the entry of a native page's item (for a season, its series'), unless it is fresh already. An `episode` of a series
 * finds the same entry, and its page asks by it before the series is known: that answer is the series' too, not asked again.
 */
export const prefetchNativeEntry = (api: Api, userId: string, jellyfinItemId: string, episode?: string, own = opening): Promise<EntryDetail | undefined> =>
    queryClient.query({ ...entryIdQuery(api, userId, jellyfinItemId), queryFn: async ({ signal }) => {
        const held = episode ? (await prefetchNativeEntry(api, userId, episode, undefined, own))?.entry : undefined;
        // A series with no file yet is found by the item that holds its place.
        if (held && [held.jellyfinItemId, held.placeholderItemId].some(id => id && normalId(id) === normalId(jellyfinItemId))) return held.id;
        return readTitleEntry(api, userId, jellyfinItemId, signal, own);
    } }).then(entryId => (entryId ?
        queryClient.query({
            ...entryDetailQuery(api, userId, entryId),
            queryFn: ({ signal }) => getNow<EntryDetail>(api, '/JellyfinMod/Entries/' + encodeURIComponent(entryId), signal, () => getEntry(api, entryId, { signal }), own)
        }) : undefined)).catch(() => undefined);

/** Starts the reads a native series or season page draws its missing seasons or episodes from (P1.FU11). */
export const prefetchNativeChildren = (api: Api, userId: string, itemId: string, facts: NativeItemFacts) => {
    if (facts.Type === 'Series') queryClient.prefetchQuery(nativeSeasonsQuery(api, userId, itemId)).catch(() => undefined);
    if (facts.Type === 'Season' && facts.SeriesId) {
        queryClient.prefetchQuery(nativeEpisodesQuery(api, userId, facts.SeriesId, itemId)).catch(() => undefined);
    }
};
