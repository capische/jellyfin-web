import type { Api } from '@jellyfin/sdk/lib/api';
import type { CultureDto } from '@jellyfin/sdk/lib/generated-client/models/culture-dto';
import type { MediaSourceInfo } from '@jellyfin/sdk/lib/generated-client/models/media-source-info';
import type { QueryClient } from '@tanstack/react-query';
import type { AxiosRequestConfig } from 'axios';

import type { AcquisitionSummary, GrabMode, GrabOperation, QualityProfile, ReleaseIntent, ReleaseProgress, ReleaseScope, ReleaseSearch } from '../types/acquisition';
import type { Entry, EntryEpisode, HistoryRecord, RetentionSummary, RetentionWarning, TmdbCrewCredit, TmdbMetadata } from '../types/entry';
import type { BrowseRow } from '../types/browse';
import type { DiskSpaceFile, DiskSpaceTitles, LibraryDisk } from '../types/diskSpace';
import type { Rating } from '../types/ratings';
import type { ImportOperation, QueueList, QueueQuery, RemoveQueueRequest } from '../types/queue';
import type { UpgradeStateDto, VersionDto, VersionRemoveResult, VersionsDeleteResult } from '../types/versions';
import type { Filters } from 'types/library';

/**
 * Thin client for the plugin's own endpoints. Hand-written on purpose: these are ours, so they
 * are not in the generated SDK, and the fork must keep working when the plugin is absent.
 */

const BASE = '/JellyfinMod';

export interface EntryQuery {
    jellyfinItemId?: string;
    mediaType?: 'movie' | 'series';
    /** Server-side file-state filter; omit for everything. */
    state?: string[];
    query?: string;
    targetLibraryId?: string;
    startIndex?: number;
    limit?: number;
    sortBy?: 'SortName' | 'DateCreated' | 'ProductionYear';
    sortOrder?: 'Ascending' | 'Descending';
}

export interface EntriesResult {
    items: Entry[];
    totalRecordCount: number;
}

export const getEntries = async (
    api: Api,
    params: EntryQuery = {},
    options?: AxiosRequestConfig
): Promise<EntriesResult> => {
    const response = await api.axiosInstance.get<EntriesResult>(
        api.basePath + BASE + '/Entries',
        { ...options, headers: api.authorizationHeader ? { Authorization: api.authorizationHeader } : undefined, params, paramsSerializer: { indexes: null } }
    );
    return response.data;
};

/** Whether the item's English subtitles call its Recap segment "Previously on" (idb.r1); false from an older plugin. */
export const getRecapName = async (api: Api, itemId: string, options?: AxiosRequestConfig): Promise<boolean> => {
    const response = await api.axiosInstance.get<{ previouslyOn?: unknown }>(
        api.basePath + BASE + '/IntroDb/Items/' + encodeURIComponent(itemId) + '/Recap',
        { ...options, headers: api.authorizationHeader ? { Authorization: api.authorizationHeader } : undefined }
    );
    return response.data?.previouslyOn === true;
};

export const getPluginHealth = async (api: Api, options?: AxiosRequestConfig) => {
    const response = await api.axiosInstance.get(
        api.basePath + BASE + '/Health',
        { ...options, headers: api.authorizationHeader ? { Authorization: api.authorizationHeader } : undefined }
    );
    const data = response.data as { Name?: unknown; Version?: unknown; Ok?: unknown; Capabilities?: unknown; Trakt?: { Installed?: unknown } | null };
    if (typeof data.Name !== 'string' || typeof data.Version !== 'string' || typeof data.Ok !== 'boolean') {
        throw new Error('Unsupported JellyfinMod health response');
    }
    // An older plugin lists no capabilities; newer request fields are then not sent (P1.W14).
    const capabilities = Array.isArray(data.Capabilities) ?
        data.Capabilities.filter((value): value is string => typeof value === 'string') :
        [];
    // Whether the stock Trakt plugin is active (P7.Q16); absent from older plugins, which then never ask about Trakt.
    const traktInstalled = data.Trakt?.Installed === true;
    return { name: data.Name, version: data.Version, ok: data.Ok, capabilities, traktInstalled };
};

export interface CreateEntryRequest {
    mediaType: 'movie' | 'series';
    tmdbId: number;
    targetLibraryId: string;
}

export interface CreateEntryResult {
    entry: Entry;
    created: boolean;
}

export interface EntryDetail {
    entry: Entry;
    /** One rating per source in its own scale (Phase 9); absent from an older plugin, empty while ratings are off. */
    ratings?: Rating[];
    /** A fetch of the title's ratings waits or runs (ds.t16): the page reads again every 3 s. Absent from an older plugin. */
    ratingsFetching?: boolean;
    history: HistoryRecord[];
    episodes: EntryEpisode[];
    retention: RetentionSummary;
    /** Newest grab of a movie entry; absent from older plugins (P4.A6). */
    acquisition?: AcquisitionSummary | null;
    /** Playable versions of a movie with files; absent from plugins without `versions` (P6.M8). */
    versions?: VersionDto[];
    /** Administrators only: whether an upgrade is due and why not (P6.M5). */
    upgrade?: UpgradeStateDto | null;
    /** A movie's running retention window; absent from older plugins (PHASE10 Q8). */
    retentionWarning?: RetentionWarning | null;
    /**
     * Whether a series' TMDB season and episode list has been loaded (P1.FU). False for a series discovered in the library
     * that only holds the episodes of its files; an administrator's Refresh loads the rest. Absent from older plugins.
     */
    episodeListLoaded?: boolean;
}

export interface DiscoveryQuery {
    q: string;
    type: 'movie' | 'series';
    targetLibraryId?: string;
    page?: number;
}

export interface DiscoveryResult {
    items: TmdbMetadata[];
    nextPage: number | null;
}

const authorization = (api: Api) => api.authorizationHeader ? { Authorization: api.authorizationHeader } : undefined;

export interface BrowseRequest {
    mediaType: 'movie' | 'series';
    targetLibraryId?: string;
    query?: string;
    state?: string[];
    dueWithinDays?: number;
    sortBy?: string[];
    sortOrder?: string;
    randomSeed?: string;
    startIndex?: number;
    limit?: number;
    alphabet?: string | null;
    /** The one rating source a card may show; sent only to a plugin that lists `ratings.cards` (P9.R7). */
    ratingSource?: string;
    filters?: Partial<Record<Uncapitalize<Exclude<keyof Filters,
        'FileStates' | 'RetentionDueWithinDays' | 'EpisodeFilter' | 'EpisodesStatus'>>, unknown>>;
}

export interface BrowseResult {
    items: BrowseRow[];
    totalRecordCount: number;
    hasCatalogEntries: boolean;
}

export const browseEntries = async (api: Api, request: BrowseRequest, options?: AxiosRequestConfig): Promise<BrowseResult> => {
    const response = await api.axiosInstance.post<BrowseResult>(api.basePath + BASE + '/Browse', request,
        { ...options, headers: authorization(api) });
    return response.data;
};

/**
 * The grid's cast line (D260): the first two actors of each native title, by item id, as Jellyfin's People read would give them,
 * without building whole items. A title with no cast is an empty string; one the user cannot see is absent.
 */
export const getCast = async (api: Api, ids: string[], options?: AxiosRequestConfig): Promise<Record<string, string>> => {
    const response = await api.axiosInstance.post<Record<string, string>>(api.basePath + BASE + '/Browse/Cast', { ids },
        { ...options, headers: authorization(api) });
    return response.data;
};

export const createEntry = async (api: Api, request: CreateEntryRequest, options?: AxiosRequestConfig): Promise<CreateEntryResult> => {
    const response = await api.axiosInstance.post<CreateEntryResult>(api.basePath + BASE + '/Entries', request,
        { ...options, headers: authorization(api) });
    return response.data;
};

export const getEntry = async (api: Api, id: string, options?: AxiosRequestConfig): Promise<EntryDetail> => {
    const response = await api.axiosInstance.get<EntryDetail>(api.basePath + BASE + '/Entries/' + encodeURIComponent(id),
        { ...options, headers: authorization(api) });
    return response.data;
};

export const refreshEntry = async (api: Api, id: string, options?: AxiosRequestConfig): Promise<EntryDetail> => {
    const response = await api.axiosInstance.post<EntryDetail>(api.basePath + BASE + '/Entries/' + encodeURIComponent(id) + '/Refresh', undefined,
        { ...options, headers: authorization(api) });
    return response.data;
};

/**
 * Loads a series' full TMDB season and episode list if it is not loaded yet, for anyone who may read the entry (P1.FU9), and
 * answers the entry detail. A loaded list or a movie is answered unchanged.
 */
export const loadEntryEpisodeList = async (api: Api, id: string, options?: AxiosRequestConfig): Promise<EntryDetail> => {
    const response = await api.axiosInstance.post<EntryDetail>(
        api.basePath + BASE + '/Entries/' + encodeURIComponent(id) + '/EpisodeList', undefined,
        { ...options, headers: authorization(api) });
    return response.data;
};

export const patchEntry = async (api: Api, id: string, monitored: boolean, options?: AxiosRequestConfig): Promise<Entry> => {
    const response = await api.axiosInstance.patch<Entry>(api.basePath + BASE + '/Entries/' + encodeURIComponent(id), { monitored },
        { ...options, headers: authorization(api) });
    return response.data;
};

export const keepEntry = async (api: Api, id: string, options?: AxiosRequestConfig): Promise<Entry> => {
    const response = await api.axiosInstance.post<Entry>(api.basePath + BASE + '/Entries/' + encodeURIComponent(id) + '/Keep', undefined,
        { ...options, headers: authorization(api) });
    return response.data;
};

/** Keeps one episode, every version of it, from automatic retention. Administrators only (P10.E2). */
export const keepEpisode = async (api: Api, entryId: string, episodeId: string, options?: AxiosRequestConfig): Promise<EntryEpisode> => {
    const response = await api.axiosInstance.post<EntryEpisode>(api.basePath + BASE + '/Entries/' + encodeURIComponent(entryId)
        + '/Episodes/' + encodeURIComponent(episodeId) + '/Keep', undefined, { ...options, headers: authorization(api) });
    return response.data;
};

/** Stops keeping one episode; its own or its series' window applies again (PHASE10 Q4). Administrators only. */
export const unkeepEpisode = async (api: Api, entryId: string, episodeId: string, options?: AxiosRequestConfig): Promise<EntryEpisode> => {
    const response = await api.axiosInstance.delete<EntryEpisode>(api.basePath + BASE + '/Entries/' + encodeURIComponent(entryId)
        + '/Episodes/' + encodeURIComponent(episodeId) + '/Keep', { ...options, headers: authorization(api) });
    return response.data;
};

/** Sets one episode's own retention: its series' window, its own days, or never (PHASE10 Q4). Administrators only. */
export const setEpisodeRetention = async (api: Api, entryId: string, episodeId: string,
    policy: 'inherit' | 'days' | 'never', reclaimAfterDays: number | null, options?: AxiosRequestConfig): Promise<EntryEpisode> => {
    const response = await api.axiosInstance.put<EntryEpisode>(api.basePath + BASE + '/Entries/' + encodeURIComponent(entryId)
        + '/Episodes/' + encodeURIComponent(episodeId) + '/Retention', { policy, reclaimAfterDays },
    { ...options, headers: authorization(api) });
    return response.data;
};

/** Keeps, or stops keeping, one file of a movie or an episode (PHASE10 Q3). Administrators only. */
export const setVersionKept = async (api: Api, entryId: string, bindingId: string, kept: boolean,
    options?: AxiosRequestConfig): Promise<{ bindingId: string; kept: boolean }> => {
    const url = api.basePath + BASE + '/Entries/' + encodeURIComponent(entryId) + '/Versions/' + encodeURIComponent(bindingId) + '/Keep';
    const config = { ...options, headers: authorization(api) };
    if (kept) return (await api.axiosInstance.post<{ bindingId: string; kept: boolean }>(url, undefined, config)).data;
    return (await api.axiosInstance.delete<{ bindingId: string; kept: boolean }>(url, config)).data;
};

/**
 * The media sources of a native item, each with its streams: Jellyfin's `VideoRangeType` of each copy (V1 decision 4: Dolby
 * Vision before HDR on the TV) and the audio and subtitle streams the track dropdowns draw (P7.FU6). The same read upstream's
 * detail page makes for its selects.
 */
export const getMediaSources = async (api: Api, userId: string, itemId: string,
    options?: AxiosRequestConfig): Promise<MediaSourceInfo[]> => {
    const response = await api.axiosInstance.get<{ MediaSources?: MediaSourceInfo[] | null }>(api.basePath + '/Items/'
        + encodeURIComponent(itemId) + '?userId=' + encodeURIComponent(userId), { ...options, headers: authorization(api) });
    return response.data.MediaSources ?? [];
};

/**
 * Language names by ISO 639 code (`ger` and `deu` both German), from the server's own culture list, so a stream's `Language`
 * reads as upstream's track names do. The list's long forms are cut at their first qualifier (`Spanish; Castilian` is Spanish).
 */
export const getLanguageNames = async (api: Api, options?: AxiosRequestConfig): Promise<Record<string, string>> => {
    const response = await api.axiosInstance.get<CultureDto[]>(api.basePath + '/Localization/Cultures',
        { ...options, headers: authorization(api) });
    const names: Record<string, string> = {};
    for (const culture of response.data ?? []) {
        const name = culture.DisplayName?.split(/[;,(]/)[0].trim();
        const codes = [...(culture.ThreeLetterISOLanguageNames ?? []), culture.ThreeLetterISOLanguageName, culture.TwoLetterISOLanguageName];
        for (const code of codes) if (name && code && !names[code.toLowerCase()]) names[code.toLowerCase()] = name;
    }
    return names;
};

/**
 * Removes exactly one version's file (V1 decision 3). Administrators only; the folder, sidecars and other versions stay,
 * and removing the last copy stops monitoring. A refusal is a 409 whose body names the `reason`. The plugin holds the file for a
 * week.
 */
export const removeVersion = async (api: Api, entryId: string, bindingId: string): Promise<VersionRemoveResult> => {
    const url = api.basePath + BASE + '/Entries/' + encodeURIComponent(entryId) + '/Versions/' + encodeURIComponent(bindingId) + '/Remove';
    return (await api.axiosInstance.post<VersionRemoveResult>(url, undefined, { headers: authorization(api) })).data;
};

/** Administrator-only. Deletes these files of one title for good, in order, up to the first that is refused (the Free Up Space page). With
 * `watchedOnly` the plugin holds each to being an episode this user has watched. */
export const deleteVersions = async (api: Api, entryId: string, files: DiskSpaceFile[], watchedOnly: boolean): Promise<VersionsDeleteResult> => {
    const url = api.basePath + BASE + '/Entries/' + encodeURIComponent(entryId) + '/Versions/Delete';
    const body = { files: files.map(({ bindingId, confirm, seeding }) => ({ bindingId, confirm, endsSeeding: seeding === 'ends', trims: seeding === 'trims' })), watchedOnly };
    // A 409 is an answer too: what was removed before it stopped, and why.
    return (await api.axiosInstance.post<VersionsDeleteResult>(url, body, {
        headers: authorization(api), validateStatus: status => (status >= 200 && status < 300) || status === 409
    })).data;
};

export const patchEpisode = async (api: Api, entryId: string, episodeId: string, monitored: boolean, options?: AxiosRequestConfig): Promise<EntryEpisode> => {
    const response = await api.axiosInstance.patch<EntryEpisode>(api.basePath + BASE + '/Entries/' + encodeURIComponent(entryId)
        + '/Episodes/' + encodeURIComponent(episodeId), { monitored }, { ...options, headers: authorization(api) });
    return response.data;
};

export const removeEntry = async (api: Api, id: string, options?: AxiosRequestConfig): Promise<void> => {
    await api.axiosInstance.delete(api.basePath + BASE + '/Entries/' + encodeURIComponent(id), { ...options, headers: authorization(api) });
};

/** A TMDB title for its page before it is added (TM2): the season's episodes only when one was asked for. */
export interface DiscoverTitle {
    metadata: TmdbMetadata;
    crew: TmdbCrewCredit[];
    creators: string[];
    episodes?: EntryEpisode[];
}

/** The plugin's capability for {@link getDiscoverTitle}; without it a TMDB result opens nothing (TM2). */
export const DISCOVER_TITLE_CAPABILITY = 'discover.title';

export const getDiscoverTitle = async (api: Api, params: { type: 'movie' | 'series'; tmdbId: number; season?: number },
    options?: AxiosRequestConfig): Promise<DiscoverTitle> => {
    const response = await api.axiosInstance.get<DiscoverTitle>(api.basePath + BASE + '/Discover/Title',
        { ...options, headers: authorization(api), params });
    return response.data;
};

/** How many TMDB titles and seasons the app keeps in memory (the user, 2027-01-02): about 9 KB each. */
const TITLES_KEPT = 300;

/** Room for one more: the longest ago read go. One on screen or being read stays. */
const dropOldTitles = (client: QueryClient) => {
    const cache = client.getQueryCache();
    const held = cache.findAll({ type: 'inactive', fetchStatus: 'idle', predicate: query => query.queryKey[3] === 'DiscoverTitle' });
    if (held.length < TITLES_KEPT) return;
    held.sort((a, b) => a.state.dataUpdatedAt - b.state.dataUpdatedAt);
    for (const query of held.slice(0, held.length - TITLES_KEPT + 1)) cache.remove(query);
};

/**
 * One read of a TMDB title for its card, resting selected, and for its page (`prepareTmdbTitle`, tm2.r2), for one user: what may be seen of
 * it is theirs. A refused sign-in leaves null here (`queryClient.ts`), which is never taken for an answer.
 */
export const discoverTitleQuery = (api: Api, userId: string, type: 'movie' | 'series', tmdbId: number, season?: number) => ({
    queryKey: ['JellyfinMod', api.basePath, userId, 'DiscoverTitle', type, tmdbId, season ?? null],
    queryFn: ({ client, signal }: { client: QueryClient; signal: AbortSignal }) => {
        dropOldTitles(client);
        return getDiscoverTitle(api, { type, tmdbId, season }, { signal });
    },
    staleTime: (query: { state: { data?: DiscoverTitle | null } }) => (query.state.data ? 5 * 60 * 1000 : 0), retry: false
});

export const searchDiscovery = async (api: Api, params: DiscoveryQuery, options?: AxiosRequestConfig): Promise<DiscoveryResult> => {
    const response = await api.axiosInstance.get<DiscoveryResult>(api.basePath + BASE + '/Discover/Search',
        { ...options, headers: authorization(api), params });
    return response.data;
};

export interface ReleaseQuery {
    entryId: string;
    /** Required for a series: one stable episode per search (P4.A1). */
    episodeId?: string;
    /** Rescores this search only; never changes the entry's saved profile. */
    profileId?: string;
    /** Omitted means `acquire`; `addVersion` needs the `versions` capability (P6.M6). */
    intent?: ReleaseIntent;
    /**
     * `season` or `series` searches packs and takes no `episodeId` and only the acquire intent; omitted is the episode (or
     * movie) search. Needs the `acquisition.packs` capability (season packs, 2026-10-08).
     */
    scope?: Exclude<ReleaseScope, 'episode'>;
    /** The season of a `season` search. */
    seasonNumber?: number;
    /** A fresh key per search; the page reads what each indexer is doing from `getReleaseProgress` while the search runs. */
    progressKey?: string;
    /** Asks only these of the enabled indexers (the picker's Sources, P4.FU25); omitted asks every one. */
    indexerIds?: string[];
}

/** Searches enabled indexers for one target. Never starts a download. Administrator-only. */
export const searchReleases = async (api: Api, query: ReleaseQuery, options?: AxiosRequestConfig): Promise<ReleaseSearch> => {
    // The plugin reads `indexerIds` repeated (`indexerIds=a&indexerIds=b`), which axios' own array form (`indexerIds[]=`) is not.
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(query)) {
        if (Array.isArray(value)) {
            for (const item of value) params.append(key, String(item));
        } else if (value !== undefined && value !== null) {
            params.append(key, String(value));
        }
    }
    const response = await api.axiosInstance.get<ReleaseSearch>(api.basePath + BASE + '/Releases',
        { ...options, headers: authorization(api), params });
    return response.data;
};

/** One indexer as the release picker's Sources list it (P4.FU25). */
export interface SourceIndexer {
    id: string;
    name: string;
    enabled: boolean;
    priority: number;
    /** An index into `INDEXER_COLOURS`; absent from older plugins. */
    colorIndex?: number;
    /** The how-to's address when it runs on Prowlarr's slow default 1337x definition, else null (P4.FU27); absent from older plugins. */
    slowSetupHowTo?: string | null;
}

/** The indexers, in the plugin's order (priority, then name). Administrator-only, as the picker is. */
export const getSourceIndexers = async (api: Api, options?: AxiosRequestConfig): Promise<SourceIndexer[]> => {
    const response = await api.axiosInstance.get<SourceIndexer[]>(api.basePath + BASE + '/Settings/Indexers',
        { ...options, headers: authorization(api) });
    return response.data;
};

/** What a running search has done so far; null while the key is unknown (not started yet, or a plugin without progress). */
export const getReleaseProgress = async (api: Api, key: string, options?: AxiosRequestConfig): Promise<ReleaseProgress | null> => {
    const response = await api.axiosInstance.get<ReleaseProgress>(api.basePath + BASE + '/Releases/Progress/' + encodeURIComponent(key),
        { ...options, headers: authorization(api), validateStatus: status => status === 200 || status === 404 });
    return response.status === 200 ? response.data : null;
};

/** Sent on `window` when a grab was accepted for holding. */
export const GRAB_EVENT = 'jfmod-grab';

/**
 * Grabs one eligible release; the server holds it before sending it to the client (user decision 2). `mode` (fill, add or
 * replace) is sent only to plugins with `acquisition.packs`.
 */
export const grabRelease = async (api: Api,
    request: { searchId: string; releaseId: string; idempotencyKey: string; mode?: GrabMode; acceptRejected?: boolean; replaceTargets?: string },
    options?: AxiosRequestConfig): Promise<GrabOperation> => {
    const response = await api.axiosInstance.post<GrabOperation>(api.basePath + BASE + '/Releases/Grab', request,
        { ...options, headers: authorization(api) });
    // The cards and rows of the page behind the picker start watching the queue (downloadMarks.tsx): the grab is held for a few
    // seconds before it is in the queue, and nothing else on the page would look again.
    window.dispatchEvent(new Event(GRAB_EVENT));
    return response.data;
};

export const getGrab = async (api: Api, id: string, options?: AxiosRequestConfig): Promise<GrabOperation> => {
    const response = await api.axiosInstance.get<GrabOperation>(api.basePath + BASE + '/Grabs/' + encodeURIComponent(id),
        { ...options, headers: authorization(api) });
    return response.data;
};

/** Cancels a held grab. Idempotent; the server answers 409 once submission has started. */
export const cancelGrab = async (api: Api, id: string, options?: AxiosRequestConfig): Promise<GrabOperation> => {
    const response = await api.axiosInstance.post<GrabOperation>(api.basePath + BASE + '/Grabs/' + encodeURIComponent(id) + '/Cancel',
        undefined, { ...options, headers: authorization(api) });
    return response.data;
};

export const getQualityProfiles = async (api: Api, options?: AxiosRequestConfig): Promise<QualityProfile[]> => {
    const response = await api.axiosInstance.get<QualityProfile[]>(api.basePath + BASE + '/Settings/QualityProfiles',
        { ...options, headers: authorization(api) });
    return response.data;
};

/**
 * The download queue (P5.I7). Answers 403 `queue_admin_only` to an ordinary user while the administrator keeps
 * the queue private, which is the default.
 */
export const getQueue = async (api: Api, params: QueueQuery = {}, options?: AxiosRequestConfig): Promise<QueueList> => {
    const response = await api.axiosInstance.get<QueueList>(api.basePath + BASE + '/Queue',
        { ...options, headers: authorization(api), params, paramsSerializer: { indexes: null } });
    return response.data;
};

/** Administrator-only. The disks that hold movie and TV libraries. */
export const getLibraryDisks = async (api: Api, options?: AxiosRequestConfig): Promise<LibraryDisk[]> =>
    (await api.axiosInstance.get<LibraryDisk[]>(api.basePath + BASE + '/DiskSpace', { ...options, headers: authorization(api) })).data;

/** Administrator-only. What is on the disk downloads land on, watched longest ago first (the Free Up Space page). */
export const getDiskSpaceTitles = async (api: Api, options?: AxiosRequestConfig): Promise<DiskSpaceTitles> =>
    (await api.axiosInstance.get<DiskSpaceTitles>(api.basePath + BASE + '/DiskSpace/Titles', { ...options, headers: authorization(api) })).data;

/** Administrator-only. Cancels the import; never deletes a library file. */
export const removeQueueRow = async (api: Api, id: string, request: RemoveQueueRequest, options?: AxiosRequestConfig): Promise<ImportOperation> => {
    const response = await api.axiosInstance.delete<ImportOperation>(api.basePath + BASE + '/Queue/' + encodeURIComponent(id),
        { ...options, headers: authorization(api), data: request });
    return response.data;
};

/** Administrator-only. Starts a new import for the same grab from a blocked or failed one (202). */
export const retryImport = async (api: Api, id: string, options?: AxiosRequestConfig): Promise<ImportOperation> => {
    const response = await api.axiosInstance.post<ImportOperation>(api.basePath + BASE + '/Imports/' + encodeURIComponent(id) + '/Retry',
        undefined, { ...options, headers: authorization(api) });
    return response.data;
};

/** The selected download client's name and credential-free web link (administrators only; others get 403). */
export interface DownloadClientLink {
    name: string;
    openUrl: string;
}

/**
 * The link of the download client grabs go to, for the release picker's Open Transmission icon (2026-10-12): the selected
 * client from the acquisition settings, null when none is selected or it has no web link. Administrator-only reads, so an
 * ordinary user's request fails and the icon stays hidden.
 */
export const getDownloadClientLink = async (api: Api, options?: AxiosRequestConfig): Promise<DownloadClientLink | null> => {
    const config = { ...options, headers: authorization(api) };
    const settings = await api.axiosInstance.get<{ downloadClientId: string | null }>(api.basePath + BASE + '/Settings/Acquisition', config);
    const selected = settings.data.downloadClientId;
    if (!selected) return null;
    const clients = await api.axiosInstance.get<Array<{ id: string; name: string; baseUrl: string; openUrl: string | null }>>(
        api.basePath + BASE + '/Settings/DownloadClients', config);
    const client = clients.data.find(value => value.id === selected);
    const openUrl = client?.openUrl || (client ? derivedOpenUrl(client.baseUrl) : null);
    return client && openUrl ? { name: client.name, openUrl } : null;
};

/**
 * The client's web page, worked out from its RPC address when no Open URL is saved (user, 2026-10-12): the RPC path's `rpc`
 * becomes `web/`. A bare host name such as a container's (`transmission-acceptance`) is not reachable from a browser, so the
 * page's own host stands in for it with the same port; if the client's published port differs from its RPC port, the Open URL
 * setting says so and wins.
 */
export const derivedOpenUrl = (baseUrl: string): string | null => {
    try {
        const rpc = new URL(baseUrl);
        const internal = !rpc.hostname.includes('.') && !rpc.hostname.includes(':');
        const host = internal && rpc.hostname !== 'localhost' ? window.location.hostname : rpc.hostname;
        const port = rpc.port ? ':' + rpc.port : '';
        const path = rpc.pathname.replace(/rpc\/?$/, 'web/');
        return rpc.protocol + '//' + host + port + (path.startsWith('/') ? path : '/' + path);
    } catch {
        return null;
    }
};
