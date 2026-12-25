import type { Api } from '@jellyfin/sdk/lib/api';
import type { BaseItemDto, BaseItemPerson } from '@jellyfin/sdk/lib/generated-client';
import { ItemFields } from '@jellyfin/sdk/lib/generated-client/models/item-fields';
import { getShowApi } from '@jellyfin/sdk/lib/utils/api/show-api';
import { getLibraryApi } from '@jellyfin/sdk/lib/utils/api/library-api';
import { keepPreviousData, queryOptions, useQuery } from '@tanstack/react-query';
import { queryClient } from 'utils/query/queryClient';
import React, { type FC, type MutableRefObject, type ReactNode, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import ResizeObserver from 'resize-observer-polyfill';
import { playbackManager } from 'components/playback/playbackmanager';
import datetime from 'scripts/datetime';
import globalize from 'lib/globalize';
import { useApi } from 'hooks/useApi';
import { entryDetailQuery, entryIdQuery, getNow, openingNow } from '../hooks/useEntries';
import { RELEASES_CAPABILITY, usePluginCapabilities } from '../hooks/useAcquisition';
import { loadEpisodeList, openReleasePicker } from '../integration/releasePicker';
import { restoreFocusTo } from '../integration/stockHeaderButton';
import { titleVisit } from '../integration/titleVisit';
import { PLAYBACK_FAILED, reportPlaybackFailure, type PlaybackFailure } from '../integration/playbackStart';
import { resumingVersion, sameItemId } from '../constants/versions';
import { getEntryPath, getTmdbImage, selectedEpisodeParam, selectedSeasonParam, seriesSeasonPath } from '../utils/entryLinks';
import { type EntryEpisode, FileState } from '../types/entry';
import { BrowseCell } from './BrowsePage';
import { Icon, Cloud } from './Icon';
import { Menu } from './Menu';
import { episodeCode, partWay, PlayFill, PlaySmall, PlayTime, playPercent } from './playParts';
import { Poster } from './Poster';
import { DownloadMark } from './StateMark';
import { ProgressDisc, discState } from './ProgressDisc';
import { downloadProgress, type DownloadProgress, isUnderWay } from '../constants/queue';
import { currentRowFor, packEpisodeView, useQueue, useQueueCapability } from '../hooks/useQueue';
import { TitleRow } from './TitleRow';
import { DesignContext } from './Root';
import { hasEpisodeRow } from './titleModel';
import focusManager from 'components/focusManager';
import layoutManager from 'components/layoutManager';

/** One card of the series page's slider (ds.t14): Jellyfin's episode, the plugin's episode, or both. */
export interface SeriesEpisode {
    key: string;
    season: number;
    number: number | null;
    title: string;
    ticks?: number | null;
    rating?: number | null;
    image?: string;
    /** Its BlurHash, for Jellyfin's own pictures. */
    blur?: string;
    item?: BaseItemDto;
    /** A covered episode must play this combined source, rather than its owner's single-episode default. */
    sourceId?: string;
    /** This item is only the file's playback owner; its episode identity and credits belong to another row. */
    borrowedItem?: boolean;
    /** The borrowed row has resolved its own source watch state. */
    ownFileData?: boolean;
    /** Jellyfin's own item for this episode, whichever item plays it: what the Episode page shows and acts on (ds.t29). */
    native?: BaseItemDto;
    /** Raw per-file history; undefined falls back for older plugins, null means this source was never played. */
    lastPlayedDate?: string | null;
    entryEpisode?: EntryEpisode;
    played: boolean;
    progress?: number;
    hasFile: boolean;
    /** The air date words of an episode not aired yet ("14 Nov", with the year when it is not this one). */
    airs?: string;
    /** A TMDB title not in the library (ds.t26): the episode's TMDB page, which its title opens; it has no file state to mark. */
    tmdbPage?: string;
}

/** An episode's chosen file and stream indexes (Jellyfin's `MediaStream.Index`; -1 is subtitles off); unset is the file's default. */
export interface EpisodeTracks {
    key: string;
    source?: string;
    audio?: number;
    subtitle?: number;
}

/** Only an explicit Video choice on this native row starts a source read; covered rows already have a mandatory file. */
const pickedSourceFor = (episode: SeriesEpisode | undefined, tracks: EpisodeTracks | undefined) =>
    !episode?.sourceId && tracks?.key === episode?.key ? tracks?.source : undefined;

/** The file of an episode its page was opened by, when that is another version of it than the episode's own item. */
const versionOpened = (episode: SeriesEpisode | undefined, opened: string | undefined) => (episode?.sourceId || sameItemId(episode?.item?.Id, opened) ? undefined :
    (episode?.entryEpisode?.versions ?? []).find(version => sameItemId(version.mediaSourceId, opened))?.mediaSourceId);

/** What an episode starts with before a file is chosen: the version its page was opened by, else the one the viewer is part-way through. */
const startsWith = (episode: SeriesEpisode | undefined, opened: string | undefined): EpisodeTracks | undefined => {
    if (!episode || episode.sourceId) return undefined;
    const source = versionOpened(episode, opened) ?? resumingVersion(episode.entryEpisode?.versions ?? [])?.mediaSourceId;
    return source && !sameItemId(source, episode.item?.Id) ? { key: episode.key, source } : undefined;
};

const seasonCounts = (episodes: SeriesEpisode[]) => [...new Set(episodes.map(episode => episode.season))]
    .map(number => ({ number, count: episodes.filter(episode => episode.season === number).length }));

const seasonRank = (season: number) => (season > 0 ? season : 100000);
const order = (a: SeriesEpisode, b: SeriesEpisode) => seasonRank(a.season) - seasonRank(b.season) || (a.number ?? 0) - (b.number ?? 0);

const airsLabel = (date: string | null | undefined) => {
    if (!date) return undefined;
    const when = new Date(date);
    if (Number.isNaN(when.getTime()) || when.getTime() <= Date.now()) return undefined;
    const year = when.getFullYear() !== new Date().getFullYear();
    return when.toLocaleDateString(globalize.getCurrentDateTimeLocale(), { day: 'numeric', month: 'short', year: year ? 'numeric' : undefined });
};

/**
 * The width a still is asked for. The TV's largest still is the selected card's, --jfmod-s6 wide: 434 px at the TV's B of
 * 24.2 px, so 448 on a 1x screen, where 640 was decoded for it, twice the pixels (TVR31). The computer keeps 640 for its 2x screens.
 */
const stillWidth = () => (layoutManager.tv ? Math.min(640, 448 * Math.ceil(window.devicePixelRatio || 1)) : 640);

const nativeImage = (basePath: string, item: BaseItemDto) => (item.Id && item.ImageTags?.Primary ?
    `${basePath}/Items/${encodeURIComponent(item.Id)}/Images/Primary?fillWidth=${stillWidth()}&quality=90&tag=${encodeURIComponent(item.ImageTags.Primary)}` : undefined);

type Still = Pick<SeriesEpisode, 'image' | 'blur'>;
/** An episode's picture: Jellyfin's, else TMDB's, else the series' Backdrop. */
const stillOf = (basePath: string, item: BaseItemDto | undefined, stillPath: string | null | undefined, fallback: Still | undefined): Still => {
    const native = item && nativeImage(basePath, item);
    if (native) return { image: native, blur: item.ImageBlurHashes?.Primary?.[item.ImageTags!.Primary!] || undefined };
    const image = getTmdbImage(stillPath, 'w500');
    return image ? { image } : fallback ?? {};
};

const identityKey = (id: string) => 'id:' + id.replace(/-/g, '').toLowerCase();
const positionKey = (season: number | null | undefined, episode: number | null | undefined) => `position:${season}:${episode}`;

/** Use one file's duration and watch state together, while preserving its navigable playback owner. */
const withEpisodeFile = (episode: SeriesEpisode | undefined, file: BaseItemDto | undefined): SeriesEpisode | undefined => {
    if (!episode || !file || (episode.sourceId && !sameItemId(file.Id, episode.sourceId))) return episode;
    return { ...episode, ownFileData: true, ticks: file.RunTimeTicks ?? episode.ticks, played: !!file.UserData?.Played,
        progress: playPercent(file) || undefined, item: episode.item ? { ...episode.item, UserData: file.UserData } : undefined };
};

/** Jellyfin's episodes, joined to the plugin's list where the series has an entry: its file state, air dates and missing episodes. */
const mergeEpisodes = (basePath: string, items: BaseItemDto[], entryEpisodes: EntryEpisode[] | undefined, fallback?: Still): SeriesEpisode[] => {
    const left = new Set(entryEpisodes ?? []);
    const indexed = new Map<string, EntryEpisode[]>();
    const ranks = new Map((entryEpisodes ?? []).map((episode, index) => [episode, index]));
    const nativeById = new Map(items.filter(item => item.Id).map(item => [identityKey(item.Id!), item]));
    const reserved = new Set<EntryEpisode>();
    const versionsBySource = new Map((entryEpisodes ?? []).flatMap(episode => episode.versions ?? [])
        .map(version => [identityKey(version.mediaSourceId), version]));
    left.forEach(episode => {
        const keys = [positionKey(episode.seasonNumber, episode.episodeNumber),
            ...[episode.jellyfinItemId, episode.placeholderItemId, episode.playableItemId,
                ...(episode.versions ?? []).flatMap(version => [version.jellyfinItemId, version.mediaSourceId])]
                .filter((id): id is string => !!id).map(identityKey)];
        if (keys.some(key => nativeById.has(key))) reserved.add(episode);
        for (const key of new Set(keys)) {
            const group = indexed.get(key) ?? [];
            group.push(episode);
            indexed.set(key, group);
        }
    });
    const merged: SeriesEpisode[] = items.map(item => {
        const positionId = positionKey(item.ParentIndexNumber, item.IndexNumber);
        const exact = (item.Id ? indexed.get(identityKey(item.Id)) ?? [] : []).filter(candidate => left.has(candidate));
        const candidates = exact.length ? exact : (indexed.get(positionId) ?? []).filter(candidate => left.has(candidate) && !reserved.has(candidate));
        candidates.sort((a, b) =>
            Number(positionKey(b.seasonNumber, b.episodeNumber) === positionId) - Number(positionKey(a.seasonNumber, a.episodeNumber) === positionId)
            || ranks.get(a)! - ranks.get(b)!);
        const entryEpisode = candidates[0];
        if (entryEpisode) left.delete(entryEpisode);
        const nativeFile = item.LocationType !== 'Virtual' && !item.IsPlaceHolder;
        const hasFile = entryEpisode ? entryEpisode.availability === 'onDisk' : nativeFile;
        // A native missing-episode placeholder may still occupy this number after a combined file arrives. Keep its
        // card identity, but play the combined version through its visible owner and read the source's own watch state.
        const covered = !nativeFile && hasFile && entryEpisode?.jellyfinItemId ? versionsBySource.get(identityKey(entryEpisode.jellyfinItemId)) : undefined;
        const owner = covered ? nativeById.get(identityKey(covered.jellyfinItemId)) : undefined;
        const sourceId = owner ? covered?.mediaSourceId : undefined;
        return withEpisodeFile({ key: item.Id ?? String(item.IndexNumber), season: item.ParentIndexNumber ?? 0, number: item.IndexNumber ?? null,
            title: item.Name ?? '', ticks: sourceId ? undefined : item.RunTimeTicks, rating: item.CommunityRating,
            ...stillOf(basePath, item, entryEpisode?.stillPath, fallback),
            item: owner ?? item, native: item, sourceId, borrowedItem: !!owner, entryEpisode,
            lastPlayedDate: (covered ?? versionsBySource.get(identityKey(item.Id ?? '')))?.lastPlayedDate,
            played: false, hasFile, airs: hasFile ? undefined : airsLabel(entryEpisode?.airDate ?? item.PremiereDate) }, sourceId ? undefined : item)!;
    });
    // TMDB's specials Jellyfin does not have stay out, as on the stock page (Peep Show lists 45 of them).
    for (const episode of Array.from(left).filter(candidate => candidate.seasonNumber > 0)) {
        const direct = [episode.playableItemId, episode.jellyfinItemId, episode.placeholderItemId]
            .filter((id): id is string => !!id).map(id => nativeById.get(identityKey(id))).find(native => !!native);
        const version = episode.jellyfinItemId ? versionsBySource.get(identityKey(episode.jellyfinItemId)) : undefined;
        const owner = version ? nativeById.get(identityKey(version.jellyfinItemId)) : undefined;
        const item = owner ?? direct;
        const data = owner ? undefined : item?.UserData;
        const position = data?.PlaybackPositionTicks ?? 0;
        const hasFile = episode.availability === 'onDisk';
        merged.push({ key: 'entry:' + episode.id, season: episode.seasonNumber, number: episode.episodeNumber, title: episode.title,
            ticks: item?.RunTimeTicks ?? (episode.runtimeMinutes ? episode.runtimeMinutes * 600000000 : null), ...stillOf(basePath, undefined, episode.stillPath, fallback),
            item, sourceId: owner?.Id && version?.mediaSourceId, borrowedItem: !!item, entryEpisode: episode, played: !!data?.Played,
            progress: !data?.Played && position && item?.RunTimeTicks ? 100 * position / item.RunTimeTicks : undefined,
            hasFile, airs: hasFile ? undefined : airsLabel(episode.airDate) });
    }
    return merged.sort(order);
};

/**
 * The episode a series page opens on (the user, 2026-11-25: "the recent one should win, the one last opened; if no recent, the
 * first one"): the one played last (`UserData.LastPlayedDate`), or the next aired regular episode when that one is finished, so a
 * finished episode does not offer itself again; the first episode of a show never played, watched to its end, or up to date.
 */
const lastOpened = (episodes: SeriesEpisode[]) => {
    let index = -1;
    let latest = 0;
    episodes.forEach((episode, at) => {
        if (episode.borrowedItem && !episode.ownFileData && episode.lastPlayedDate === undefined) return;
        const date = episode.lastPlayedDate === undefined ? episode.item?.UserData?.LastPlayedDate : episode.lastPlayedDate;
        const played = Date.parse(date ?? '');
        if (played > latest || (index < 0 && played === latest)) {
            latest = played;
            index = at;
        }
    });
    if (index < 0) return 0;
    if (!episodes[index].played) return index;
    while (episodes[index + 1]?.borrowedItem && episodes[index + 1].played
        && sameItemId(episodes[index + 1].item?.Id, episodes[index].item?.Id)) index++;
    // The next regular episode that has aired. After the last one there is none to go on to (Specials and episodes not aired yet
    // do not count): a show watched to its end, or one the viewer is up to date on, opens on its first episode.
    const next = episodes.findIndex((episode, at) => at > index && episode.season !== 0 && !episode.airs);
    if (next >= 0) return next;
    return Math.max(0, episodes.findIndex(episode => episode.season !== 0));
};

/** A season opened from its card: its first episode not yet watched, else its first; -1 when the season has none. */
const firstToWatchIn = (episodes: SeriesEpisode[], season: number) => {
    const unwatched = episodes.findIndex(episode => episode.season === season && !episode.played);
    return unwatched >= 0 ? unwatched : episodes.findIndex(episode => episode.season === season);
};

/** The episode a native id names: its own item, or one of its files (another version's page). */
const holding = (episodes: SeriesEpisode[], id: string | undefined) => {
    const index = episodes.findIndex(episode => episode.key === id);
    if (index >= 0 || !id) return index;
    return episodes.findIndex(episode => (episode.entryEpisode?.versions ?? []).some(version => sameItemId(version.jellyfinItemId, id) || sameItemId(version.mediaSourceId, id)));
};

/** Where a page's row starts: on the episode it was opened on, else in the season it was opened on, else the last opened. */
const startIndex = (episodes: SeriesEpisode[], chosen: string | undefined, inSeason: number | undefined) => {
    let index = holding(episodes, chosen);
    if (index < 0 && inSeason !== undefined) index = firstToWatchIn(episodes, inSeason);
    return index < 0 ? lastOpened(episodes) : index;
};

/** The remote is at rest this long after a single press (φ⁻³ s; the user, 2026-12-12): the page's details follow then. */
const MOVE_REST_MS = 236;
/** After a held run is released: long enough to tell a release from the gap between two presses. */
const KEY_REST_MS = 150;
/** A key reported down that has moved nothing for this long is taken as released (a key-up that never came). */
const KEY_LOST_MS = 2000;

/**
 * The episode under the remote on the TV's row, ahead of the page's own selection (fix round 2, TVR17; review 2026-12-12,
 * performance 1 and 2).
 *
 * A Left or Right on the row used to set the page's selection, so the whole title page (head, tracks, About, Cast) was drawn
 * again on every press and the episode's details were read for every card a held key passed: about 35 item reads for 42
 * presses. The row now moves this key instead. Only what must agree with the ring at once reads it (`useLiveEpisode`): the row
 * itself and the head's main button with its time, so the episode's identity, its progress and what OK does are never behind.
 * The page's selection, and with it the tracks, About, the guest stars and the item read, follows when the remote rests:
 * `MOVE_REST_MS` (φ⁻³ s) after a single press, `KEY_REST_MS` after a held run is released, never while Left or Right is still down
 * (a remote whose repeat starts late must not have the page drawn under its first repeat), and at once when the focus leaves
 * the row or OK is pressed. A click, the computer's strip and the phone's slider select for good straight away (`set`).
 */
const createLiveSelection = () => {
    let key: string | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let down = false;
    let movedAt = 0;
    let settleTo: ((key: string) => void) | undefined;
    const listeners = new Set<() => void>();
    const show = (next: string | undefined) => {
        if (key === next) return;
        key = next;
        listeners.forEach(listener => {
            listener();
        });
    };
    const stop = () => {
        clearTimeout(timer);
        timer = undefined;
    };
    const live = {
        get: () => key,
        subscribe: (listener: () => void) => {
            listeners.add(listener);
            return () => {
                listeners.delete(listener);
            };
        },
        bind: (settle: (key: string) => void) => {
            settleTo = settle;
        },
        /** Selected for good (or, with no key, whatever the page selects). */
        set: (next: string | undefined) => {
            stop();
            show(next);
        },
        /** The remote moved onto it: shown at once, the page follows when the remote rests. */
        move: (next: string) => {
            show(next);
            movedAt = Date.now();
            stop();
            timer = setTimeout(live.rested, MOVE_REST_MS);
        },
        /** Left or Right went down on the row, or came up. */
        press: (isDown: boolean) => {
            down = isDown;
        },
        /** The page follows in `ms` instead, unless the remote moves again first. Nothing to do when it already has. */
        rest: (ms: number) => {
            if (timer === undefined) return;
            stop();
            timer = setTimeout(live.rested, ms);
        },
        /** The wait is over: the page follows, unless the key is still down, which waits for its release. */
        rested: () => {
            if (down && Date.now() - movedAt < KEY_LOST_MS) {
                timer = setTimeout(live.rested, MOVE_REST_MS);
                return;
            }
            live.settle();
        },
        /** The page follows now. */
        settle: () => {
            if (timer === undefined) return;
            stop();
            if (key !== undefined) settleTo?.(key);
        }
    };
    return live;
};
type LiveSelection = ReturnType<typeof createLiveSelection>;

/**
 * How long a series' episodes and an episode's files stay current with no event: the server's user data and library events mark
 * them stale at once (`queryClientEventHandler.tsx`), so a card selected a while before its page opens is not read twice (ip.17);
 * this bounds only a missed event.
 */
const EVENTED_MS = 60_000;

/** `MediaSourceCount` comes with an episode of several files only (`useRowEpisode` in `TitlePage.tsx`). */
const LIST_FIELDS = [ItemFields.PrimaryImageAspectRatio, ItemFields.MediaSourceCount];
const readEpisodes = async (api: Api, userId: string, seriesId: string, signal: AbortSignal) =>
    (await getShowApi(api).getEpisodes({ seriesId, userId, fields: LIST_FIELDS }, { signal })).data.Items ?? [];

/** A series' episodes as Jellyfin has them; a series' card selected reads them ahead (`titlePreload.ts`, ip.17). */
export const seriesEpisodesQuery = (api: Api | undefined, userId: string, seriesId: string) => queryOptions({
    queryKey: ['JellyfinMod', api?.basePath, userId, 'SeriesEpisodes', seriesId],
    queryFn: ({ signal }) => readEpisodes(api!, userId, seriesId, signal),
    staleTime: EVENTED_MS, retry: false
});

/** The hidden combined versions the page's own list plays, by its entry (read beside this, `prefetchNativeEntry`); most series have none. */
const prefetchCovered = async (api: Api, userId: string, seriesId: string, items: BaseItemDto[]) => {
    const entryId = await queryClient.query({ ...entryIdQuery(api, userId, seriesId), staleTime: EVENTED_MS });
    const detail = entryId ? await queryClient.query({ ...entryDetailQuery(api, userId, entryId), staleTime: EVENTED_MS }) : undefined;
    if (!detail?.episodes.some(episode => episode.versions?.some(version => !sameItemId(version.mediaSourceId, version.jellyfinItemId)))) return;
    const ids = coveredIds(mergeEpisodes(api.basePath, items, detail.episodes));
    if (ids.length) await queryClient.query(coveredEpisodeItemsQuery(api, userId, seriesId, ids));
};

/** The series whose episodes a page's row holds. */
export const rowSeriesId = (page: BaseItemDto | undefined) => (page?.Type === 'Series' ? page.Id : hasEpisodeRow(page?.Type) && page?.SeriesId) || '';
const inSeasonOf = (page: BaseItemDto) => (episode: SeriesEpisode) => (episode.native?.SeasonId ? sameItemId(episode.native.SeasonId, page.Id) : episode.season === page.IndexNumber);
/** What a page opens on: the address names it on a series' page; an episode's page is that episode's, a season's that season's. */
const openedOn = (page: BaseItemDto | undefined, path?: string) => ({ chosen: selectedEpisodeParam(path) ?? (page?.Type === 'Episode' ? page.Id ?? undefined : undefined),
    inSeason: selectedSeasonParam(path) ?? (page?.Type === 'Season' ? page.IndexNumber ?? undefined : undefined) });

const readEpisodeItem = (api: Api, userId: string, itemId: string, own?: Promise<unknown>) => {
    const usual = episodeItemQuery(api, userId, itemId);
    return queryClient.query({ ...usual, queryFn: ({ signal }) => getNow<BaseItemDto>(api, `/Items/${encodeURIComponent(itemId)}?userId=${encodeURIComponent(userId)}`, signal,
        async () => (await getLibraryApi(api).getItem({ itemId, userId }, { signal })).data, own) });
};

/**
 * A title's card selected (`titlePreload.ts`, ip.17): its row's episodes, and the files of the episode its page will start on (by the
 * page's own choice over Jellyfin's episodes, at the address `path` the card opens), so its first frame draws the main button and the track line at once.
 * A series with combined episodes reads their own watched state too, which that choice waits for.
 */
export const prefetchSeries = (api: Api, userId: string, page: BaseItemDto, path: string) => {
    const seriesId = rowSeriesId(page);
    const { chosen, inSeason } = openedOn(page, path);
    const episodes = seriesEpisodesQuery(api, userId, seriesId);
    // Read once: the user data events keep what is held current (`titlePreload.ts`), and the page reads it again as it opens.
    if (queryClient.getQueryData(episodes.queryKey)) return Promise.resolve();
    const own = openingNow();
    // At once, before the page they are for is built (`getNow`).
    const list = queryClient.query({ ...episodes, queryFn: ({ signal }) => getNow<{ Items?: BaseItemDto[] }>(api,
        `/Shows/${encodeURIComponent(seriesId)}/Episodes?userId=${encodeURIComponent(userId)}&fields=${LIST_FIELDS.join()}`, signal,
        async () => ({ Items: await readEpisodes(api, userId, seriesId, signal) })).then(answer => answer.Items ?? []) });
    return list.then(items => {
        const merged = mergeEpisodes(api.basePath, items, undefined);
        const episode = merged[startIndex(merged, chosen, inSeason)];
        return Promise.all([prefetchCovered(api, userId, seriesId, items),
            episode?.hasFile && episode.item?.Id ? readEpisodeItem(api, userId, episode.item.Id, own) : undefined]);
    }).catch(() => undefined);
};

/**
 * A TMDB title's season on its page before it is added (ds.t26): its episodes, every season for the pill's list, and the season
 * the list opens (a read of that season's episodes).
 */
export interface BrowseSeason {
    /** Undefined until the first season is read. */
    episodes?: SeriesEpisode[];
    seasons: { number: number; count: number }[];
    open: (season: number) => void;
    /** Another season is being read: the row still shows the one before it, which takes no focus and no press. */
    waiting: boolean;
}

/** The row of a season on its way out (`BrowseSeason.waiting`): not in TypeScript's or React's own attributes yet. */
const heldRow = (series: { browse?: Partial<BrowseSeason> }) => (series.browse?.waiting ? { inert: '' } : undefined);

/** TMDB's episodes of one season as the row's cards (ds.t26), with each one's TMDB page. */
export const tmdbSeasonEpisodes = (episodes: EntryEpisode[], ratings: Record<string, number> | null | undefined, page: (season: number, number: number) => string, fallback?: string): SeriesEpisode[] =>
    episodes.map(episode => ({ key: 'tmdb:' + episode.tmdbId, season: episode.seasonNumber, number: episode.episodeNumber, title: episode.title,
        ticks: episode.runtimeMinutes ? episode.runtimeMinutes * 600000000 : null, rating: ratings?.[episode.tmdbId],
        image: getTmdbImage(episode.stillPath, 'w500') ?? fallback, played: false, hasFile: false, airs: airsLabel(episode.airDate),
        tmdbPage: page(episode.seasonNumber, episode.episodeNumber) })).sort(order);

/** The page of a season chosen in a season page's list: its own, or the series' on that season when Jellyfin has none. */
const seasonPath = (page: BaseItemDto, episodes: SeriesEpisode[], season: number) => {
    const id = episodes.find(episode => episode.season === season && episode.native?.SeasonId)?.native?.SeasonId;
    return id ? nativePath(id, page.ServerId) : seriesSeasonPath({ SeriesId: page.SeriesId, IndexNumber: season }, page.ServerId);
};
const nativePath = (id: string, serverId?: string | null) => `#/details?id=${encodeURIComponent(id)}&serverId=${encodeURIComponent(serverId ?? '')}`;
/** An episode's own page: Jellyfin's (`id` when it is one of its versions'), or the plugin's for one Jellyfin has no item for. */
export const episodePath = (episode: SeriesEpisode, serverId?: string | null, id = episode.native?.Id) => {
    if (id) return nativePath(id, serverId);
    return '#' + getEntryPath(episode.entryEpisode?.entryId ?? '', serverId ?? undefined) + '&season=' + episode.season + '&episode=' + episode.number;
};

/**
 * Play pressed before the page knows its episode: whether the viewer is still here, and the episode they had moved to (none: the one
 * the page starts on). It is that episode's alone: never another one's, nor Jellyfin's Next Up.
 */
interface EarlyPlay { here: () => boolean; at?: string }

/** Jellyfin's episodes of the row; `failed` when they could not be read, `reading` also while they are asked for again after that. */
const useNatives = (api: Api | undefined, userId: string, seriesId: string, enabled: boolean) => {
    const { data, error, isError, isPending, isFetching, refetch } = useQuery({ ...seriesEpisodesQuery(api, userId, seriesId), enabled });
    const failed = isError && !data;
    return { data, failed, error: failed ? error : undefined, reading: isPending || (failed && isFetching), refetch };
};

/** Starts it once the episodes are known, unless the viewer has moved on since; `error` says they could not be read. */
const useEarlyPlay = (early: MutableRefObject<EarlyPlay | undefined>, pending: boolean, error: unknown,
    { episodes, live, play, openingKey }: { episodes: SeriesEpisode[]; live: LiveSelection; play: (episode: SeriesEpisode) => void; openingKey?: string }) => {
    useEffect(() => {
        const press = early.current;
        if (pending || !press) return;
        early.current = undefined;
        if (!press.here()) return;
        if (error) {
            reportPlaybackFailure(error);
            return;
        }
        const at = press.at ?? openingKey;
        const episode = episodes.find(candidate => candidate.key === at);
        if (episode?.hasFile && (live.get() ?? openingKey) === at) play(episode);
    }, [early, pending, error, openingKey, episodes, live, play]);
};

/**
 * A title page's episode row, the selected episode, and what its main button does (title-pages.md, ds.t14): a series' page's, and a
 * season's (that season's episodes) and an episode's (the page is the selected episode's, ds.t29). `browse` stands in for a
 * TMDB title's. `path` is the address the page opens at while the window's is still the one before (its first frame), and `open`
 * is false until it has come: a page only prepared asks the plugin for nothing to be done.
 */
export const useSeriesEpisodes = (page?: BaseItemDto, browse?: BrowseSeason, path?: string, open = true) => {
    const { api, user } = useApi();
    const userId = user?.Id ?? '';
    const seriesId = rowSeriesId(page);
    // The page as it was opened: an episode's page moves along with its row, and its row does not start again for it.
    const openedPage = useRef(page);
    if (rowSeriesId(openedPage.current) !== seriesId) openedPage.current = page;
    const opened = openedPage.current;
    const enabled = !!api && !!userId && !!seriesId;
    const natives = useNatives(api, userId, seriesId, enabled);
    // useApi has no api for a moment after sign-in: the queries wait (`enabled`), keyed on a stand-in until then.
    const keyApi = api ?? ({ basePath: '' } as Api);
    const entry = useQuery({ ...entryIdQuery(keyApi, userId, seriesId), enabled });
    const entryId = entry.data ?? '';
    const detail = useQuery({ ...entryDetailQuery(keyApi, userId, entryId), enabled: enabled && !!entryId });
    const capabilities = usePluginCapabilities(api, enabled);
    const canAcquire = !!user?.Policy?.IsAdministrator && capabilities.includes(RELEASES_CAPABILITY) && !!detail.data;
    // An episode with no still of its own (one not aired yet, a season TMDB has no pictures for) shows the series' Backdrop, not a
    // grey box (the user, 2026-11-26).
    const backdropTag = page?.Type === 'Series' ? page.BackdropImageTags?.[0] : page?.ParentBackdropImageTags?.[0];
    const backdropHash = backdropTag && page?.ImageBlurHashes?.Backdrop?.[backdropTag] || undefined;
    const fallback = useMemo(() => (api && seriesId && backdropTag ? { blur: backdropHash, image:
        `${api.basePath}/Items/${encodeURIComponent(seriesId)}/Images/Backdrop/0?fillWidth=${stillWidth()}&quality=90&tag=${encodeURIComponent(backdropTag)}` } : undefined), [api, seriesId, backdropTag, backdropHash]);
    const all = useMemo(() => (natives.data && api ? mergeEpisodes(api.basePath, natives.data, detail.data?.episodes, fallback) : []),
        [api, natives.data, detail.data?.episodes, fallback]);
    // A season's page holds its own episodes. An episode Jellyfin does not list (it hides some combined files) has no row: its page
    // stays its own, never another episode's.
    const merged = useMemo(() => {
        if (opened?.Type === 'Season') return all.filter(inSeasonOf(opened));
        return opened?.Type === 'Episode' && holding(all, opened.Id ?? undefined) < 0 ? [] : all;
    }, [all, opened]);
    // Hidden combined versions are omitted from episode lists. Their own watch state is needed before choosing the
    // recent episode; fetch each distinct covered source once for this visit, rather than on every focus move.
    const sourceIds = useMemo(() => coveredIds(merged), [merged]);
    const sourceItems = useQuery({ ...coveredEpisodeItemsQuery(api, userId, seriesId, sourceIds), placeholderData: keepPreviousData });
    const browseEpisodes = browse?.episodes;
    const episodes = useMemo(() => {
        if (browseEpisodes) return browseEpisodes;
        const files = new Map(sourceItems.data?.map(item => [item.Id, item]));
        return merged.map(episode => withEpisodeFile(episode, files.get(episode.sourceId))!);
    }, [browseEpisodes, merged, sourceItems.data]);
    // A series with no episode yet whose full list the plugin is still reading (`episodeListLoaded` false; the page's own load,
    // shared here): the row holds its place with loading cards instead of the page showing none (the user, 2026-11-26).
    const listEntry = episodes.length === 0 && detail.data?.episodeListLoaded === false ? entryId : '';
    const [listDone, setListDone] = useState('');
    const refetchDetail = detail.refetch;
    useEffect(() => {
        if (!api || !listEntry || !open) return;
        let live = true;
        const done = () => {
            if (live) setListDone(listEntry);
        };
        loadEpisodeList(api, listEntry).then(() => refetchDetail(), () => undefined).then(done, done);
        return () => {
            live = false;
        };
    }, [api, listEntry, open, refetchDetail]);
    // Opened from an episode or a season's card on Home, that one starts selected (`seriesEpisodePath`, `seriesSeasonPath`).
    const start = useMemo(() => openedOn(opened, path), [opened, path]);
    const [moved, setMoved] = useState<{ on: typeof start; key: string }>();
    const chosen = moved?.on === start ? moved.key : start.chosen;
    const setChosen = useCallback((key: string) => setMoved({ on: start, key }), [start]);
    const liveRef = useRef<LiveSelection>();
    liveRef.current ??= createLiveSelection();
    const live = liveRef.current;
    live.bind(setChosen);
    const select = useCallback((key: string) => {
        live.set(key);
        setChosen(key);
    }, [live, setChosen]);
    useEffect(() => {
        live.set(undefined);
        return () => live.set(undefined);
    }, [start, live]);
    const selectedIndex = startIndex(episodes, chosen, start.inSeason);
    // The covered episodes' own watched state can still move the episode the page starts on, unless the address or the viewer chose it.
    const given = holding(episodes, chosen) >= 0;
    const settling = sourceIds.length > 0 && sourceItems.isPending && !given;
    // The file, audio and subtitles chosen for an episode on the computer's controls (ds.t19); Play sends them as a title page does.
    const [picked, setTracks] = useState<EpisodeTracks>();
    const baseSelected = episodes[selectedIndex] as SeriesEpisode | undefined;
    const tracksOf = useCallback((episode: SeriesEpisode | undefined) => (picked && picked.key === episode?.key ? picked : startsWith(episode, start.chosen)), [picked, start]);
    const tracks = useMemo(() => tracksOf(baseSelected), [tracksOf, baseSelected]);
    const pickedSource = pickedSourceFor(baseSelected, tracks);
    const effectiveSource = baseSelected?.sourceId ?? pickedSource;
    const pickedItem = useQuery(episodeItemQuery(api, userId, pickedSource ?? ''));
    const file = sourceItems.data?.find(item => sameItemId(item.Id, effectiveSource)) ?? pickedItem.data;
    const selected = useMemo(() => withEpisodeFile(baseSelected, file), [baseSelected, file]);
    const serverId = page?.ServerId;
    // The page's own address, which its visit is told by.
    const pageId = page?.Id;
    // Whether the row, the main button (its episode included) and the cards' marks are still on their way: the page is drawn once they are known.
    const { failed, refetch: refetchNatives } = natives;
    const pending = !!seriesId && (!enabled || natives.reading || entry.isPending || (!!entryId && detail.isPending) || settling);
    const early = useRef<EarlyPlay>();
    const playWhenKnown = useCallback((opener?: HTMLElement) => {
        early.current?.here();
        early.current = { here: titleVisit(pageId, serverId, opener), at: live.get() };
        // The episodes could not be read: this press asks for them again.
        if (failed) refetchNatives().catch(() => undefined);
    }, [pageId, serverId, live, failed, refetchNatives]);
    // The episode the remote is on, ahead of the page, and the file chosen for it, as they are when asked.
    const now = useRef({ key: baseSelected?.key, tracksOf });
    now.current = { key: baseSelected?.key, tracksOf };
    /** What is pressed on an episode and waits for a read runs only if the viewer is then still here, on the same episode and file. */
    const pressedOn = useCallback((episode: SeriesEpisode) => {
        const here = titleVisit(pageId, serverId);
        const at = () => live.get() ?? now.current.key;
        const source = () => now.current.tracksOf(episode)?.source;
        const [key, from] = [at(), source()];
        return () => here() && at() === key && source() === from;
    }, [pageId, serverId, live]);
    const startKey = baseSelected?.key;
    const play = useCallback((episode: SeriesEpisode, fromStart = false) => {
        if (!episode.item?.Id) return;
        if (settling && episode.key === startKey) {
            playWhenKnown();
            return;
        }
        const itemId = episode.item.Id;
        const own = tracksOf(episode);
        const sourceId = episode.sourceId ?? own?.source;
        let source = Promise.resolve(episode.item);
        if (sourceId && api) {
            source = sameItemId(file?.Id, sourceId) ? Promise.resolve(file!) :
                queryClient.query(episodeItemQuery(api, userId, sourceId));
        }
        // The file's own read failing is a failed start too (the start itself reports its own, `withPlaybackStart`).
        const stands = pressedOn(episode);
        void source.then(playing => stands() && playbackManager.play({ ids: [itemId], serverId,
            startPositionTicks: !fromStart && partWay(playPercent(playing)) ? playing.UserData?.PlaybackPositionTicks ?? 0 : undefined,
            mediaSourceId: sourceId, audioStreamIndex: own?.audio, subtitleStreamIndex: own?.subtitle }), error => {
            if (stands()) reportPlaybackFailure(error);
            throw error;
        }).catch(console.error);
    }, [api, userId, serverId, tracksOf, file, settling, startKey, playWhenKnown, pressedOn]);
    useEarlyPlay(early, pending, natives.error, { episodes, live, play, openingKey: episodes[startIndex(episodes, start.chosen, start.inSeason)]?.key });
    const refetch = detail.refetch;
    const download = useCallback((episode: SeriesEpisode, opener: HTMLElement) => {
        const data = detail.data;
        if (!api || !data || !episode.entryEpisode) return;
        openReleasePicker({ api, entryId: data.entry.id, title: data.entry.title, mediaType: data.entry.mediaType, episodes: data.episodes,
            episodeId: episode.entryEpisode.id, episodePage: true, intent: episode.hasFile ? 'addVersion' : undefined, episodeListLoaded: data.episodeListLoaded,
            onChanged: () => { refetch().catch(() => undefined); } })
            .then(() => restoreFocusTo(opener), () => restoreFocusTo(opener));
    }, [api, detail.data, refetch]);
    // The series page's main button follows the selection; Get Another Quality only beside Play (the user, 2026-11-07).
    // The episodes are still on their way (the page is shown after a second at most): the row keeps its room with loading cards,
    // and the page is laid out as a series' (the user, 2026-11-26: Peaky Blinders showed no episodes for a couple of seconds).
    const loading = episodes.length === 0 && (pending || (!!listEntry && listDone !== listEntry));
    // A season's page lists every season of the show; choosing one opens its page.
    const seasonList = useMemo(() => (opened?.Type === 'Season' ? { seasons: seasonCounts(all), open: (season: number) => {
        window.location.hash = seasonPath(opened, all, season);
    } } : undefined), [opened, all]);
    return { episodes, selected, selectedIndex, select, live, play, download, canAcquire, active: episodes.length > 0, loading,
        showsPlay: !!selected?.hasFile, tracks, setTracks, pending, failed, playWhenKnown, pressedOn, browse: browse ?? seasonList,
        /** The selected episode's own item, which its page is: the version the page was opened by, where it was. */
        itemId: versionOpened(baseSelected, start.chosen) ?? baseSelected?.native?.Id ?? '',
        /** An episode's page is the selected episode's: its card's name is no link of its own. */
        follows: opened?.Type === 'Episode',
        /** On a season's page a card opens its episode with OK, as the season's list did (the series' and an episode's row plays it). */
        opens: opened?.Type === 'Season' ? (episode: SeriesEpisode) => {
            window.location.hash = episodePath(episode, serverId);
        } : undefined };
};
export type SeriesModel = ReturnType<typeof useSeriesEpisodes>;

/**
 * The episode under the remote: the page's selected one, or on the TV's row the card the remote has moved onto and the page
 * has not followed yet (`createLiveSelection`). That card is the list's own episode: its name, number, file and progress.
 */
export const useLiveEpisode = (series: SeriesModel) => {
    const key = useSyncExternalStore(series.live.subscribe, series.live.get);
    if (key === undefined || key === series.selected?.key) return series.selected;
    return series.episodes.find(episode => episode.key === key) ?? series.selected;
};

/** The episode's time beside the series page's main button (the one under the remote); none with no file or before it airs. */
export const SeriesPlayTime: FC<{ episode?: SeriesEpisode }> = ({ episode }) => {
    if (!episode?.hasFile || episode.airs) return null;
    return <PlayTime ticks={episode.ticks} position={partWay(episode.progress) ? episode.item?.UserData?.PlaybackPositionTicks ?? 0 : 0} />;
};

/** Whether the series page's main button draws: Play, the air date, or Download for an administrator who can get it. */
export const seriesHasMain = (series: SeriesModel, episode?: SeriesEpisode) => !!episode && (!!episode.airs || episode.hasFile || series.canAcquire);

/** The series page's main button, first in the pill, for the episode under the remote: Play, Download with no file, or the air date. */
export const SeriesMainButton: FC<{ series: SeriesModel; episode?: SeriesEpisode; inside?: boolean }> = ({ series, episode, inside }) => {
    const device = useContext(DesignContext);
    const computer = device === 'computer' || device === 'tv';
    if (!episode) return null;
    if (episode.airs) {
        return <button type='button' className='play off focusable' aria-disabled='true' aria-label={'Airs ' + episode.airs}><Icon name='clock' />Airs {episode.airs}</button>;
    }
    if (!episode.hasFile) {
        if (!series.canAcquire) return null;
        return <button type='button' className='play mainb epb focusable' aria-label={episodeLabel('Download', episode)}
            onClick={event => series.download(episode, event.currentTarget)}><Cloud /><EpisodeCopy word='Download' episode={episode} /></button>;
    }
    // Resume while the episode is part-way, exactly when the fill shows (the user, 2026-11-25; it replaced "never Resume").
    const word = partWay(episode.progress) ? 'Resume' : 'Play';
    if (computer || inside) {
        const small = inside && <PlaySmall ticks={episode.ticks} position={partWay(episode.progress) ? episode.item?.UserData?.PlaybackPositionTicks ?? 0 : 0} />;
        const label = <><Icon name='play' /><EpisodeCopy word={word} episode={episode} small={small} /></>;
        return <button type='button' className='play epb focusable' aria-label={episodeLabel(word, episode)} onClick={() => series.play(episode)}>
            {label}<PlayFill percent={episode.progress}>{label}</PlayFill></button>;
    }
    return <button type='button' className='play epb focusable' aria-label={episodeLabel(word, episode)} onClick={() => series.play(episode)}>
        <Icon name='play' /><EpisodeCopy word={word} episode={episode} /></button>;
};

const seasonName = (season: number) => (season > 0 ? 'Season ' + season : 'Specials');
/** An episode's own name; none when the show only numbers them ("Episode 3"). */
const ownTitle = (episode: SeriesEpisode) => (/^\s*(episode|ep\.?)\s*\d+\s*$/i.test(episode.title) ? '' : episode.title.trim());
export const episodeWords = (word: string, episode: Pick<SeriesEpisode, 'season' | 'number'>) => [word, episodeCode(episode.season, episode.number)].filter(Boolean).join(' ');
export const episodeLabel = (word: string, episode: SeriesEpisode) => [episodeWords(word, episode), ownTitle(episode)].filter(Boolean).join(', ');

/**
 * The main button's words, one line (the user, 2026-11-26: "The length in buttons - remove it"; the runtime and the time left
 * are on the episode's card and in a movie's details): the action and the episode's code. Its own name is the hover hint. A
 * hidden "… 88" sets the width, so the button holds still from episode to episode.
 */
const EpisodeCopy: FC<{ word: string; episode: SeriesEpisode; small?: ReactNode }> = ({ word, episode, small }) => <span className='epc' title={ownTitle(episode) || undefined}>
    <b>{episodeWords(word, episode)}</b>
    <span className='ghost' aria-hidden='true'>{episodeWords(word, { ...episode, number: 88 })}</span>
    {small}
</span>;

/** A file is on its way: the card's progress ring says so (the user, 2026-11-07, ds.t16); no Download meanwhile. */
export const inFlight = (episode: SeriesEpisode) => [FileState.Searching, FileState.Grabbed, FileState.Downloading].includes(episode.entryEpisode?.state ?? FileState.None);

/**
 * Each episode's download as the queue says (read every 3 s while one is on its way, the cards' own reads): its own file of a
 * pack, or its own row. A failed one too; one in the library (seeding) or not in the queue has none.
 */
const useEpisodeDownloads = (episodes: SeriesEpisode[]) => {
    const capability = useQueueCapability();
    const watching = episodes.some(inFlight);
    const queue = useQueue({ enabled: capability.available && watching, poll: 'cards' });
    const items = queue.data?.items;
    return useMemo(() => {
        const found = new Map<string, DownloadProgress>();
        if (!items || !watching) return found;
        for (const episode of episodes) {
            const own = episode.entryEpisode;
            if (!own || episode.hasFile || !inFlight(episode)) continue;
            const row = currentRowFor(items, own.entryId, own.id);
            const view = row && (row.pack ? packEpisodeView(row, own.id) : row);
            if (view && (isUnderWay(view) || view.state === 'failed' || view.state === 'blocked')) found.set(episode.key, downloadProgress(view));
        }
        return found;
    }, [items, episodes, watching]);
};

const EpisodeCard: FC<{ episode: SeriesEpisode; selected: boolean; boundary: boolean; onSelect: () => void; onDownload?: (opener: HTMLElement) => void; download?: DownloadProgress; follows?: boolean }> = ({ episode, selected, boundary, onSelect, onDownload, download, follows }) => {
    const runtime = episode.ticks ? datetime.getDisplayDuration(episode.ticks) : '';
    const moving = !!download && download.kind !== 'failed';
    const name = <>{episode.number != null && episode.number + '. '}{episode.title}</>;
    const device = useContext(DesignContext);
    const tv = device === 'tv';
    const link = !follows && device === 'computer' && !episode.borrowedItem && episode.item?.Id ?
        `#/details?id=${encodeURIComponent(episode.item.Id)}&serverId=${encodeURIComponent(episode.item.ServerId ?? '')}` : device === 'computer' && episode.tmdbPage || undefined;
    return <div role='button' tabIndex={0} aria-pressed={selected} data-season={episode.season} data-key={episode.key}
        aria-label={`S${episode.season}:E${episode.number ?? ''} ${episode.title}`}
        className={'cell w focusable ecard' + (onDownload ? ' act' : '') + (selected ? ' sel' : '') + (boundary ? ' sfirst' : '') + (download ? ' jfmod-pdOn' : '')}
        onClick={onSelect} onKeyDown={event => { if (event.key === 'Enter') onSelect(); }}>
        <div className='tile'><Poster src={episode.image} blur={episode.blur} icon='tv' decoding='async'>
            <span className='corner'>
                {episode.played && <span className='pill2 tick'><Icon name='check' /></span>}
                {episode.airs && <span className='cmark glassy air'>Airs {episode.airs}</span>}
                {moving && <span className='cmark glassy' data-ds-download=''><DownloadMark progress={download} size='card' /></span>}
                {!episode.airs && !episode.hasFile && !moving && !episode.tmdbPage && <span className='cmark glassy' data-ds-state-kind='not-downloaded' title='Not Downloaded'><DownloadMark kind='not-downloaded' size='card' /></span>}
            </span>
            <ProgressDisc state={download ? discState(download) : null} />
            {!!episode.progress && <span className='prog'><i style={{ width: episode.progress + '%' }} /></span>}
            {onDownload && <button type='button' className={'disc hov glassy' + (tv ? '' : ' focusable')} tabIndex={tv ? -1 : 0} data-ds-primary-action='get' aria-label={'Download ' + episode.title}
                onClick={event => {
                    event.stopPropagation();
                    onDownload(event.currentTarget);
                }}><Cloud /></button>}
        </Poster>
        <div className='capt'><div className='ln t'>{link ?
            // ds.t20: a click on a card selects it; its title opens the episode's own page.
            <a className='jfmod-epLink' href={link} onClick={event => event.stopPropagation()}>{name}</a> : name}</div>
        <div className='ln d'>{runtime && <span>{runtime}</span>}{runtime && !!episode.rating && <span className='bullet' aria-hidden='true'>•</span>}
            {!!episode.rating && <span className='star'><Icon name='star' />{episode.rating.toFixed(1)}</span>}</div></div>
        </div>
    </div>;
};

/** The season of the first card wholly in view at the strip's left edge. */
const seasonAtEdge = (strip: HTMLElement) => {
    const edge = strip.scrollLeft + parseFloat(getComputedStyle(strip).paddingLeft) - 1;
    const cards = Array.from(strip.children) as HTMLElement[];
    const card = cards.find(node => node.offsetLeft >= edge) ?? cards[cards.length - 1];
    return card ? Number(card.dataset.season) : undefined;
};

/**
 * One continuous slider of every episode, with a season pill that follows the scroll and jumps to a season (the user, 2026-11-07,
 * mockup reviews/title-golden/series.html). A season's first card has a wider gap before it; clicking a card selects it.
 */
export const EpisodeStrip: FC<{ series: SeriesModel }> = ({ series }) => {
    const device = useContext(DesignContext);
    const row = device === 'computer' || device === 'tv';
    if (!series.episodes.length) return series.loading ? <LoadingRow row={row} /> : null;
    if (!row) return <EpisodeSlider series={series} />;
    return device === 'tv' ? <EpisodeRow series={series} /> : <EpisodeStripRow series={series} />;
};

/** The row while the series' episodes are on their way: the season pill's and the cards' flat shapes, the row's own size. */
export const LoadingRow: FC<{ row: boolean }> = ({ row }) => <div className={'sect plain estrip' + (row ? ' jfmod-epRow' : '') + ' jfmod-epLoading'}
    data-ds-section='episodes' aria-busy='true'>
    <div className='etop'><span className='spill jfmod-ph jfmod-phSeason' aria-hidden='true'>&nbsp;</span></div>
    <div className='erail' aria-hidden='true'>{Array.from({ length: 8 }, (_, index) => <div key={index} className={'cell w ecard' + (row && !index ? ' sel' : '')}>
        <div className='tile'><span className='post sk' /><div className='capt jfmod-phCapt'><div className='ln t'>&nbsp;</div><div className='ln d'>&nbsp;</div></div></div></div>)}</div>
</div>;

const PHI = 1.6180339887;
/**
 * `count`: the cards that fit whole in the row, one of them the big selected one: k = 1 + floor((W − Bφ⁶) ÷ (Bφ⁵ + Bφ⁻¹)).
 * `pitch`: one card's step. `over`: how much of the first of k + 1 cards stands past the row's start when the last one's right
 * edge meets its end.
 */
interface RowFit { count: number; pitch: number; over: number }
const useRowFit = (row: React.RefObject<HTMLDivElement>, ready: boolean) => {
    const [fit, setFit] = useState<RowFit>({ count: 1, pitch: 1, over: 0 });
    useLayoutEffect(() => {
        const node = row.current;
        if (!node) return;
        const measure = () => {
            const base = parseFloat(getComputedStyle(node).fontSize);
            const pitch = base * PHI ** 5 + base / PHI;
            const room = node.clientWidth - base * PHI ** 6;
            const count = Math.max(1, 1 + Math.floor((room + 0.5) / pitch));
            const over = count * pitch - room;
            setFit(now => (now.count === count && now.pitch === pitch && now.over === over ? now : { count, pitch, over }));
        };
        measure();
        const observer = new ResizeObserver(measure);
        observer.observe(node);
        return () => observer.disconnect();
    }, [row, ready]);
    return fit;
};
/**
 * Where the row stands, in cards, with an episode chosen: that episode first, but never past the row's end, where the last card's
 * right edge meets the right line (part of a card further than whole cards go, so its whole part is always the first card drawn).
 */
const rowPlace = (index: number, total: number, { count, pitch, over }: RowFit) => {
    const last = Math.max(0, total - count - 1);
    return index <= last || total <= count ? Math.min(index, last) : last + Math.min(over / pitch, 0.999);
};

const cardOf = (root: HTMLElement | null | undefined, key?: string) => Array.from(root?.querySelectorAll<HTMLElement>('.cell[data-key]') ?? [])
    .find(card => card.dataset.key === key) ?? null;

/** cubic-bezier(0.236, 0, 0, 1), the mod's --ease, solved for x by bisection. */
const ease = (t: number) => {
    const curve = (a: number, b: number, u: number) => 3 * a * u * (1 - u) * (1 - u) + 3 * b * u * u * (1 - u) + u * u * u;
    let lo = 0;
    let hi = 1;
    for (let step = 0; step < 24; step++) {
        const mid = (lo + hi) / 2;
        if (curve(0.236, 0, mid) < t) lo = mid;
        else hi = mid;
    }
    return curve(0, 1, (lo + hi) / 2);
};

/**
 * Round 7d's first screen under the remote or the keyboard (the user, 2026-11-17; series7-bg.html): the hero and the row are both
 * in view, so the TV's scroll manager leaves them alone (`data-scroll-mode-*`) and focus coming back into them from Cast glides the
 * page to the top (on a computer only when the keyboard moved it),
 * 0.618 s (--d3, --d2 × φ) on --ease, instant with reduced motion. Focus entering the row from outside lands on the selected
 * episode; the rest of the D-pad's path is `useDpad` (TitlePage.tsx).
 */
const useTvScreen = (row: React.RefObject<HTMLDivElement>, on: boolean, selectedKey: string | undefined, tv: boolean, select: (key: string) => void,
    moving?: MutableRefObject<boolean>) => {
    const selected = useRef(selectedKey);
    selected.current = selectedKey;
    const choose = useRef(select);
    choose.current = select;
    useEffect(() => {
        const node = row.current;
        const screen = node?.closest<HTMLElement>('.jfmod-screen1');
        const head = screen?.querySelector<HTMLElement>('.jfmod-titleHead');
        if (!on || !node || !screen || !head) return;
        if (tv) {
            screen.setAttribute('data-scroll-mode-x', 'custom');
            screen.setAttribute('data-scroll-mode-y', 'custom');
        }
        // On a computer only the keyboard's focus moves the page; the mouse keeps its own scrolling.
        let keyboard = tv;
        const keyed = () => {
            keyboard = true;
        };
        const pointed = () => {
            keyboard = tv;
        };
        document.addEventListener('keydown', keyed, true);
        document.addEventListener('mousedown', pointed, true);
        let frame = 0;
        const glideTo = (y: number) => {
            cancelAnimationFrame(frame);
            const from = window.scrollY;
            if (Math.abs(y - from) < 1 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
                window.scrollTo(0, y);
                return;
            }
            const start = performance.now();
            const step = (now: number) => {
                const t = Math.min(1, (now - start) / 618);
                window.scrollTo(0, from + (y - from) * ease(t));
                if (t < 1) frame = requestAnimationFrame(step);
            };
            frame = requestAnimationFrame(step);
        };
        const toSelected = () => {
            const own = cardOf(node, selected.current);
            if (own) focusManager.focus(own);
            return !!own;
        };
        const focus = (event: FocusEvent) => {
            // Before the page's view has come, what scrolls is still the page it opened from.
            if (!keyboard || screen.closest('.jfmod-titleFirst')) return;
            const element = event.target as HTMLElement;
            // The row's own Left or Right (`useTvKeys`): the focus was on a card and is on the next one, so the page is where
            // it was and there is nothing to measure (review 2026-12-12, performance 3: a layout read on every held press).
            if (moving?.current && node.contains(element)) return;
            const from = event.relatedTarget as Node | null;
            if (node.contains(element) && (!from || !node.contains(from)) && cardOf(node, selected.current) !== element && element.matches('.cell')) {
                // A slice without the selected episode (a season jump): the card the focus enters is selected, so Play and the
                // ring describe the same episode (Codex review of 1cfb7e7fec, P2).
                if (!toSelected() && element.dataset.key) choose.current(element.dataset.key);
                return;
            }
            // Back to the top only when the focused control is still in view there (a card: the row's rail, whose height is fixed
            // while the cards resize); a short window reveals it where it is.
            const extent = (element.closest<HTMLElement>('.jfmod-epRow .erail') ?? element).getBoundingClientRect();
            if (extent.bottom + window.scrollY <= window.innerHeight) glideTo(0);
            else element.scrollIntoView({ block: 'nearest' });
        };
        screen.addEventListener('focusin', focus);
        return () => {
            cancelAnimationFrame(frame);
            screen.removeEventListener('focusin', focus);
            document.removeEventListener('keydown', keyed, true);
            document.removeEventListener('mousedown', pointed, true);
            screen.removeAttribute('data-scroll-mode-x');
            screen.removeAttribute('data-scroll-mode-y');
        };
    }, [row, on, tv, moving]);
};

/**
 * Round 7d's slide (the user, 2026-11-17): when the remote or the keyboard moves the selection, the row slides one card under the
 * fixed slot while the arriving card grows and the leaving one shrinks (on transforms, `glideCards`); a card leaving the row is
 * drawn once more where it was and fades out, one entering fades in. φ^-1.5 (0.486 s, between --d2 and --d3, the user 2026-11-25) on an even ease in and out, cubic-bezier(φ⁻², 0, φ⁻¹, 1), so it glides (the user,
 * 2026-11-24); the row moves by exactly how far a card it keeps moved, so nothing jumps. Nothing moves with reduced motion.
 */
/** The focus ring drawn on a card's still, or '' when it has none (the mouse draws none). */
const focusRing = (card?: HTMLElement) => {
    const shadow = card ? getComputedStyle(card.querySelector('.post') ?? card).boxShadow : 'none';
    return shadow === 'none' ? '' : shadow;
};

/**
 * A held key's slide (the user, 2026-12-12, on the approved TV mockup: "looks okay"): the row moves one card in φ⁻⁴ s on its
 * transform only, easing out, while the cards take their sizes, the ring its card and the captions their places on the same
 * frame (tvResponse.scss). A single press glides (`glideMs`).
 */
const HELD_SLIDE_MS = 146;
/** A single press's glide: φ⁻³ s on the TV (the user, 2026-12-24: "so it's faster", then "a little bit faster"), φ^-1.5 s on the computer. */
const TV_GLIDE_MS = 236;
export const glideMs = (tv: boolean) => (tv ? TV_GLIDE_MS : 486);
const HELD_EASE = [0.2, 0.6, 0.3, 1] as const;
/** How far along its way a cubic-bezier(x1, y1, x2, y2) movement is at `time` (0 to 1) of its length. */
const easedAt = ([x1, y1, x2, y2]: readonly number[], time: number) => {
    const curve = (a: number, b: number, t: number) => 3 * a * t * (1 - t) * (1 - t) + 3 * b * t * t * (1 - t) + t * t * t;
    let low = 0;
    let high = 1;
    for (let step = 0; step < 16; step++) {
        const middle = (low + high) / 2;
        if (curve(x1, x2, middle) < time) low = middle;
        else high = middle;
    }
    return curve(y1, y2, (low + high) / 2);
};
/** One card's step along the row: two small cards' distance, read once (the row needs three cards for it; fewer do not slide). */
const railPitch = (rail: HTMLElement) => {
    const card = rail.querySelector<HTMLElement>('.cell[data-key]:not(.sel) + .cell[data-key]:not(.sel)');
    return card ? card.offsetLeft - (card.previousElementSibling as HTMLElement).offsetLeft : 0;
};

/** The ring fade under way: ending it takes its overlay away and gives the card its own ring back. */
interface RingFade { cancel: () => void }
interface RowMotion { slide?: Animation; ring?: RingFade; arrivals: Animation[]; cards: Animation[]; held?: { from: number } }
type GlideTiming = { duration: number; easing: string };
/** Where and how large the row's cards were drawn before a move, by card key. */
interface RowBefore {
    start: number;
    ring: string;
    widths: Map<string, number>;
    heights: Map<string, number>;
    lefts: Map<string, number>;
    nodes: Map<string, HTMLElement>;
    ghosts: Array<[HTMLElement, number]>;
}

/**
 * The focus ring's fade on opacity (TVR30, the user 2026-12-13; before, the still's `box-shadow` was animated, painted on every
 * frame): a ring drawn once on an overlay over the still fades and, with a still that grows, scales with it; the card's own ring
 * is off meanwhile (`data-jfmod-ring`, tvResponse.scss) and back, the same pixels, when the fade ends.
 */
const RING = 'data-jfmod-ring';
const fadeRing = (card: HTMLElement, ring: string, opacity: [number, number], timing: GlideTiming, scale = 1): RingFade | undefined => {
    const tile = card.querySelector<HTMLElement>('.tile');
    const post = card.querySelector<HTMLElement>('.post');
    if (!tile || !post) return undefined;
    const overlay = document.createElement('i');
    overlay.className = 'jfmod-ering';
    overlay.setAttribute('aria-hidden', 'true');
    overlay.style.height = post.offsetHeight + 'px';
    overlay.style.boxShadow = ring;
    tile.appendChild(overlay);
    card.setAttribute(RING, '');
    const fade = overlay.animate([{ opacity: opacity[0], transform: `scale(${scale})` }, { opacity: opacity[1], transform: 'scale(1)' }],
        { ...timing, fill: 'forwards' });
    const end = () => {
        overlay.remove();
        card.removeAttribute(RING);
    };
    fade.onfinish = end;
    return { cancel: () => {
        fade.onfinish = null;
        fade.cancel();
        end();
    } };
};
/** The computer's ring fade, on the still's own `box-shadow` as before: there the cards keep their `width` transition too. */
const fadeShadow = (card: HTMLElement, ring: string, opacity: [number, number], timing: GlideTiming): RingFade | undefined => {
    const clear = ring.replace(/rgba?\([^)]*\)/, 'transparent');
    return card.querySelector<HTMLElement>('.post')?.animate(opacity.map(shown => ({ boxShadow: shown ? ring : clear })), timing);
};

/**
 * Keyframes that undo, at every moment, a scale running from `from` to 1 on the same timing (a scale's inverse is not linear).
 * `inset` is how far the node stands from the scaled box's left edge, which is kept too.
 */
const UNSCALE_STEPS = 8;
const unscaled = (from: number, axis: 'scale' | 'scaleX', inset = 0) => Array.from({ length: UNSCALE_STEPS + 1 }, (_, step) => {
    const at = step / UNSCALE_STEPS;
    const undo = 1 / (from + (1 - from) * at);
    return { offset: at, transform: `translateX(${inset * (undo - 1)}px) ${axis}(${undo})` };
});

interface CardPlace { card: HTMLElement; key: string; left: number; post: HTMLElement | null; width: number; height: number }
/** The cards' places and sizes as the page lays them out (read with no motion on them). */
const placesOf = (cards: HTMLElement[]): CardPlace[] => cards.map(card => {
    const post = card.querySelector<HTMLElement>('.post');
    const still = (post ?? card).getBoundingClientRect();
    return { card, key: card.dataset.key ?? '', left: card.getBoundingClientRect().left, post, width: still.width, height: still.height };
});

/**
 * A single press's glide on transforms only (TVR29, the user 2026-12-13; before, each card's `width` was a transition, so the
 * row was laid out and painted on every frame of it). The cards take their sizes at once and each starts where, and as large
 * as, it was drawn: the card moves; its still scales from its top left corner, the corner marks scaled back to their own size;
 * the caption under a still that shrinks rides its foot; the band of the one that grows takes the still's width and foot, its
 * lines scaled back. Everything runs on the row's own timing, so the drawn places and sizes are the old transition's at every
 * moment. `shift` is how far the row itself starts from its place (its own slide). `GLIDE` on the row turns the cards' own
 * `width` transition off for the glide (tvResponse.scss); a click's selection, which moves no row, keeps that transition.
 */
const GLIDE = 'data-jfmod-glide';
type Run = (node: Element | null | undefined, frames: Keyframe[]) => void;
/** A card's still from the size it was drawn at (`scale` of its own) to its own, with what stands on and under it. */
const resizeCard = ({ card, post }: CardPlace, scale: number, drop: number, run: Run) => {
    run(post, [{ transform: `scale(${scale})` }, { transform: 'scale(1)' }]);
    run(card.querySelector('.corner'), unscaled(scale, 'scale'));
    const caption = card.querySelector('.capt');
    if (!card.classList.contains('sel')) {
        run(caption, [{ transform: `translateY(${drop}px)` }, { transform: 'translateY(0px)' }]);
        return;
    }
    run(caption, [{ transform: `translateY(${drop}px) scaleX(${scale})` }, { transform: 'translateY(0px) scaleX(1)' }]);
    for (const line of Array.from(caption?.querySelectorAll<HTMLElement>('.ln') ?? [])) run(line, unscaled(scale, 'scaleX', line.offsetLeft));
};
const glideCards = (places: CardPlace[], prev: RowBefore, shift: number, timing: GlideTiming) => {
    const motions: Animation[] = [];
    const run: Run = (node, frames) => {
        if (node) motions.push(node.animate(frames, timing));
    };
    // A card new to the row rides with the one before it.
    let carry = 0;
    for (const place of places) {
        const from = prev.lefts.get(place.key);
        let offset = carry;
        if (from !== undefined) {
            const drawn = prev.widths.get(place.key) ?? place.width;
            const scale = place.width ? drawn / place.width : 1;
            offset = from - place.left - shift;
            carry = offset + drawn - place.width;
            if (Math.abs(scale - 1) > 0.01) resizeCard(place, scale, (prev.heights.get(place.key) ?? place.height) - place.height, run);
        }
        if (Math.abs(offset) > 0.5) run(place.card, [{ transform: `translateX(${offset}px)` }, { transform: 'translateX(0px)' }]);
    }
    return motions;
};
/** Cards new to the row fade in as it slides. */
const fadeArrivals = (cards: HTMLElement[], prev: RowBefore, motion: RowMotion, timing: GlideTiming) => {
    for (const card of cards.filter(candidate => !prev.widths.has(candidate.dataset.key ?? ''))) {
        const arrival = card.animate([{ opacity: 0 }, { opacity: 1 }], timing);
        motion.arrivals.push(arrival);
        arrival.onfinish = () => {
            motion.arrivals = motion.arrivals.filter(animation => animation !== arrival);
        };
    }
};
/** The ring fades in on the card that slides into the slot, from the size it was drawn at on the TV. */
const fadeArriving = (tv: boolean, prev: RowBefore, arriving: CardPlace | undefined, timing: GlideTiming) => {
    if (!prev.ring || !arriving) return undefined;
    if (!tv) return fadeShadow(arriving.card, prev.ring, [0, 1], timing);
    const drawn = prev.widths.get(arriving.key);
    return fadeRing(arriving.card, prev.ring, [0, 1], timing, drawn && arriving.width ? drawn / arriving.width : 1);
};
const endCards = (motion: RowMotion) => {
    motion.cards.forEach(card => {
        card.cancel();
    });
    motion.cards = [];
};
/** A held key's move, before React draws it: the motion under way ends, and the held slide's own remaining distance is kept. */
const takeHeldMove = (rail: HTMLElement, moved: number, cards: number, motion: RowMotion) => {
    const last = motion.held;
    // Under way or about to start (an older engine calls the second "pending").
    const state = motion.slide?.playState;
    const sliding = !!last && !!state && state !== 'finished' && state !== 'idle';
    // At the row's end a repeat moves nothing: the slide under way finishes.
    if (!moved && sliding) return null;
    const rest = last && sliding ? last.from * (1 - easedAt(HELD_EASE, Math.min(1, Number(motion.slide?.currentTime ?? 0) / HELD_SLIDE_MS))) : 0;
    motion.held = undefined;
    motion.slide?.cancel();
    motion.ring?.cancel();
    motion.ring = undefined;
    endCards(motion);
    rail.removeAttribute(GLIDE);
    motion.arrivals.forEach(arrival => {
        arrival.cancel();
    });
    motion.arrivals = [];
    // The glide's leaving cards go; a held run's own stay until they have faded.
    if (!sliding) {
        rail.querySelectorAll('.jfmod-ghost').forEach(ghost => {
            ghost.remove();
        });
    }
    if (!moved) return null;
    const leaving = cards > 0 ? rail.querySelector<HTMLElement>('.cell[data-key]')?.cloneNode(true) as HTMLElement | undefined : undefined;
    return { moved, cards, rest, leaving };
};

/**
 * The leaving card keeps its look (selected band, and the focus ring it had) and slides out with the row from where it was
 * drawn, fading only once mostly gone; its own .cell + .cell margin must not shift it (the user, 2026-11-25).
 */
const sendOut = (rail: HTMLElement, ghost: HTMLElement, left: string, width: number) => {
    ghost.classList.add('jfmod-ghost');
    ghost.classList.remove('focusable');
    ghost.style.margin = '0';
    ghost.removeAttribute('data-key');
    ghost.removeAttribute('tabindex');
    ghost.setAttribute('aria-hidden', 'true');
    ghost.setAttribute('inert', '');
    ghost.style.left = left;
    ghost.style.width = width + 'px';
    rail.appendChild(ghost);
};

/** `moved`: how far the row goes, in cards (part of one onto its end); `cards`: how many leave or join its start. */
interface HeldMove { moved: number; cards: number; rest: number; leaving?: HTMLElement }
/** A held key's slide of one card (`step` wide), φ⁻⁴ s on the row's transform (TVR19). */
const slideHeld = (rail: HTMLElement, held: HeldMove, step: number, motion: RowMotion) => {
    // From where the row is: a repeat during a slide carries on from there instead of starting again. Never further than
    // two cards to the right of its place, nor one to the left, where the card with the ring comes in over the screen's
    // edge: about half of it shows on a step's first frame, however fast the keys come.
    const from = Math.max(-step, Math.min(2 * step, held.moved * step + held.rest));
    motion.held = { from };
    const timing = { duration: HELD_SLIDE_MS, easing: `cubic-bezier(${HELD_EASE.join(', ')})` };
    // It starts with the frame that first shows it, so that frame draws the row where it was.
    motion.slide = rail.animate([{ transform: `translateX(${from}px)` }, { transform: 'none' }], timing);
    // The cards that left earlier in this run move on with the row; the one leaving now goes out from the first slot, small.
    rail.querySelectorAll<HTMLElement>('.jfmod-ghost').forEach(ghost => {
        ghost.style.left = (parseFloat(ghost.style.left) - held.cards * step) + 'px';
    });
    const ghost = held.leaving;
    if (!ghost) return;
    ghost.classList.add('jfmod-ghost');
    ghost.classList.remove('focusable', 'sel', 'focus');
    ghost.removeAttribute('data-key');
    ghost.removeAttribute('tabindex');
    ghost.setAttribute('aria-hidden', 'true');
    ghost.style.left = -step + 'px';
    rail.appendChild(ghost);
    ghost.animate([{ opacity: 1 }, { opacity: 1, offset: 0.618 }, { opacity: 0 }], { ...timing, fill: 'forwards' }).onfinish = () => ghost.remove();
};

/** `tv`: the cards glide on transforms and the ring fades on an overlay (TVR29, TVR30); the computer keeps the cards' `width`
 * transition and the still's `box-shadow` fade, which its keyboard drives the same way. */
const useRowSlide = (row: React.RefObject<HTMLDivElement>, position: number, selected: number, tv: boolean) => {
    const before = useRef<RowBefore | null>(null);
    // The running slide, the cards' own motion and the ring fade, kept here: getAnimations() is newer than the TV's Chromium 79.
    const running = useRef<RowMotion>({ arrivals: [], cards: [] });
    // A held key's move, taken before React draws it: how many cards, how far the slide under way still had to go, and the card
    // that leaves the first slot.
    const heldMove = useRef<HeldMove | null>(null);
    const pitch = useRef(0);
    useLayoutEffect(() => {
        const prev = before.current;
        before.current = null;
        const rail = row.current;
        const held = heldMove.current;
        heldMove.current = null;
        if (held && rail) {
            pitch.current = pitch.current || railPitch(rail);
            if (pitch.current) slideHeld(rail, held, pitch.current, running.current);
            return;
        }
        if (!prev || !rail || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
            rail?.removeAttribute(GLIDE);
            return;
        }
        // The TV starts at speed (ease out only), so a press answers at once (the user, 2026-12-24). The computer keeps the even ease
        // in and out (φ⁻², φ⁻¹; 2026-11-24), and there too a press during a slide carries on at speed.
        const moving = running.current.slide?.playState === 'running';
        const timing = { duration: glideMs(tv), easing: tv || moving ? 'cubic-bezier(0, 0, 0.618, 1)' : 'cubic-bezier(0.382, 0, 0.618, 1)' };
        const cards = Array.from(rail.querySelectorAll<HTMLElement>('.cell[data-key]'));
        fadeArrivals(cards, prev, running.current, timing);
        const moved = Math.floor(position) - Math.floor(prev.start);
        const kept = cards.find(card => prev.lefts.has(card.dataset.key ?? ''));
        if (!kept) {
            rail.removeAttribute(GLIDE);
            return;
        }
        // Positions are taken as drawn, so a press during a slide carries on from where the row is instead of jumping (a held or
        // quickly repeated key): the running slide stops, and the row and every card leaving it go on from where they are.
        running.current.slide?.cancel();
        running.current.held = undefined;
        endCards(running.current);
        const origin = rail.getBoundingClientRect().left;
        const places = placesOf(cards);
        const shift = (prev.lefts.get(kept.dataset.key ?? '') ?? 0) - (places.find(place => place.card === kept)?.left ?? 0);
        running.current.slide = rail.animate([{ transform: `translateX(${shift}px)` }, { transform: 'none' }], timing);
        running.current.slide.onfinish = () => rail.removeAttribute(GLIDE);
        running.current.cards = tv ? glideCards(places, prev, shift, timing) : [];
        // Started on this frame, not held pending for the next ones, so a repeated press does not pause the row.
        if (moving) running.current.slide.startTime = document.timeline.currentTime;
        const placeOf = (left: number) => (left - origin - shift) + 'px';
        for (const [ghost, left] of prev.ghosts) ghost.style.left = placeOf(left);
        // The focus ring does not jump: the arriving card's fades in as it slides into the slot, and the leaving card carries its
        // ring out, fading (the user, 2026-11-25). Script animations, since the TV turns focus transitions off.
        running.current.ring = fadeArriving(tv, prev, places.find(place => place.card.classList.contains('sel')), timing);
        Array.from(prev.nodes.keys()).filter(key => !cards.some(card => card.dataset.key === key)).forEach(key => {
            const ghost = prev.nodes.get(key)!;
            sendOut(rail, ghost, placeOf(prev.lefts.get(key) ?? 0), prev.widths.get(key) ?? 0);
            if (prev.ring && ghost.classList.contains('sel')) (tv ? fadeRing : fadeShadow)(ghost, prev.ring, [1, 0], timing);
            ghost.animate(moved > 0 ? [{ opacity: 1 }, { opacity: 1, offset: 0.618 }, { opacity: 0 }] : [{ opacity: 1 }, { opacity: 0 }], timing)
                .onfinish = () => ghost.remove();
        });
    // At the row's end only the selection moves: its cards still glide.
    }, [row, position, selected, tv]);
    return useCallback((start: number, immediate = false) => {
        const rail = row.current;
        if (!rail) return;
        if (immediate) {
            // A held remote advances faster than the approved single-press glide: that motion ends here, including incoming
            // opacity, and the held slide (the layout effect above) carries the row on from where its own last slide had got to.
            before.current = null;
            const from = Number(rail.dataset.first ?? 0);
            heldMove.current = takeHeldMove(rail, start - from, Math.floor(start) - Math.floor(from), running.current);
            return;
        }
        const cards = Array.from(rail.querySelectorAll<HTMLElement>('.cell[data-key]'));
        const focused = cards.find(card => card.contains(document.activeElement));
        const previousStart = Number(rail.dataset.first ?? 0);
        const moved = Math.floor(start) - Math.floor(previousStart);
        const outgoing = moved > 0 ? cards.slice(0, moved) : cards.slice(cards.length + moved);
        // As drawn: a card part-way through a glide is read where its motion has it, and as large as its still is scaled.
        const drawn = placesOf(cards);
        // The ring as CSS draws it, not part-way through its fade-in.
        running.current.ring?.cancel();
        running.current.ring = undefined;
        before.current = { start: previousStart,
            widths: new Map(drawn.map(place => [place.key, place.width])),
            heights: new Map(drawn.map(place => [place.key, place.height])),
            lefts: new Map(drawn.map(place => [place.key, place.left])),
            nodes: new Map(outgoing.map(card => [card.dataset.key ?? '', card.cloneNode(true) as HTMLElement])),
            ghosts: Array.from(rail.querySelectorAll<HTMLElement>('.jfmod-ghost')).map(ghost => [ghost, ghost.getBoundingClientRect().left]),
            ring: focusRing(focused) };
        // Read first: a click's width transition still under way is taken where it was drawn, and ends here.
        if (tv) rail.setAttribute(GLIDE, '');
    }, [row, tv]);
};

/**
 * TV keys on a card (the user, 2026-11-17): Left and Right select the next episode, which takes the focus and grows; OK plays it
 * at once (resuming one started) or, with no file, does what the head's button does (Download); Up goes to the season pill
 * (round 7d), Down to Cast as the D-pad finds it.
 */
interface RowWindow {
    series: SeriesModel;
    position: number;
    /** Where the row stands with an episode selected (`rowPlace`). */
    positionOf: (index: number) => number;
    setStart: (start: number) => void;
    setFocusKey: (key: string) => void;
    snapshot: (start: number, immediate?: boolean) => void;
    /** Set while the row's own Left or Right moves the focus from one card to the next (`useTvScreen` then measures nothing). */
    moving: MutableRefObject<boolean>;
}
/**
 * On the row while Left or Right is held, and for `HELD_COOL_MS` after: the ring moves at once, so the cards take their sizes
 * and the captions their places with no glide (tvResponse.scss; review 2026-12-12, performance 3), and the row slides under them
 * in φ⁻⁴ s on its transform (`useRowSlide`). It stays one glide's length past the run, so no caption's fade is still under way
 * when the glide comes back; a press inside that moment moves the same way.
 */
const HELD = 'data-jfmod-held';
const FAILED = 'data-jfmod-failed';
const HELD_COOL_MS = TV_GLIDE_MS;
const useTvKeys = (row: React.RefObject<HTMLDivElement>, on: boolean, state: RowWindow) => {
    const latest = useRef(state);
    latest.current = state;
    useEffect(() => {
        const node = row.current;
        if (!on || !node) return;
        let repeating = false;
        let keyAt = 0;
        let releaseFrame = 0;
        let cooling: ReturnType<typeof setTimeout> | undefined;
        const endRepeat = () => {
            repeating = false;
            if (node.hasAttribute(HELD)) cooling = setTimeout(() => node.removeAttribute(HELD), HELD_COOL_MS);
        };
        // The run's keyup never came (the app was left with the key down): the next press is a new one.
        const forgetLostRun = (repeat: boolean) => {
            if (repeat || Date.now() - keyAt <= KEY_LOST_MS) return;
            repeating = false;
            node.removeAttribute(HELD);
        };
        const release = (event: KeyboardEvent) => {
            if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
            latest.current.series.live.press(false);
            latest.current.moving.current = false;
            // A held run has ended: the page follows the episode it stopped on (a single press waits for its glide).
            if (repeating) latest.current.series.live.rest(KEY_REST_MS);
            // Keep a reversal in the held run until one complete released frame has passed.
            releaseFrame = requestAnimationFrame(() => {
                releaseFrame = requestAnimationFrame(endRepeat);
            });
        };
        const move = (index: number, step: number, immediate: boolean) => {
            const { series, position, positionOf, setStart, setFocusKey, snapshot, moving } = latest.current;
            const { episodes } = series;
            const next = Math.max(0, Math.min(episodes.length - 1, index + step));
            // The selection rests in the first slot, under the title, the season pill and Play, and the row slides under it, until
            // the last card meets the right line: there the row stays and the selection moves on along it (the user, 2026-12-24).
            const start = positionOf(next);
            if ((immediate || next !== index || start !== position) && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) snapshot(start, immediate);
            moving.current = next !== index;
            setStart(next);
            // The row and the head's main button follow at once; the page's selection when the remote rests (`createLiveSelection`).
            series.live.move(episodes[next].key);
            setFocusKey(episodes[next].key);
        };
        // A play that failed on a card says so on the card's last line, until the ring leaves it or OK tries again (TVR23).
        const failed = (event: Event) => {
            const card = document.activeElement;
            if (card instanceof HTMLElement && node.contains(card) && card.matches('.cell[data-key]')) card.setAttribute(FAILED, (event as CustomEvent<PlaybackFailure>).detail.reason);
        };
        const press = (episode: SeriesEpisode, card: HTMLElement) => {
            const { series } = latest.current;
            card.removeAttribute(FAILED);
            if (series.opens) series.opens(episode);
            else if (episode.hasFile) series.play(episode);
            else if (!episode.airs && series.canAcquire && episode.entryEpisode) series.download(episode, card);
        };
        const key = (event: KeyboardEvent) => {
            const card = (event.target as HTMLElement).closest<HTMLElement>('.cell[data-key]');
            const { episodes } = latest.current.series;
            const index = card ? episodes.findIndex(episode => episode.key === card.dataset.key) : -1;
            if (!card || index < 0) return;
            if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
                cancelAnimationFrame(releaseFrame);
                clearTimeout(cooling);
                forgetLostRun(event.repeat);
                keyAt = Date.now();
                const immediate = event.repeat || repeating || node.hasAttribute(HELD);
                repeating = repeating || event.repeat;
                // Before React draws the move, so the cards it changes take their sizes with no transition to lay out.
                if (immediate) node.setAttribute(HELD, '');
                latest.current.series.live.press(true);
                move(index, event.key === 'ArrowRight' ? 1 : -1, immediate);
            } else if (event.key === 'Enter') {
                // Only the card itself plays; its title link and Download button keep their own Enter.
                if (event.target !== card) return;
                latest.current.series.live.settle();
                press(episodes[index], card);
            } else if (event.key === 'ArrowUp') {
                const pill = node.parentElement?.querySelector<HTMLElement>('.spill');
                if (pill) focusManager.focus(pill);
            } else {
                return;
            }
            event.preventDefault();
            event.stopPropagation();
        };
        // The focus has left the row for something else on the page (Up to the season, Down to Cast): the page follows at once.
        const left = (event: FocusEvent) => {
            if (event.target instanceof HTMLElement) event.target.removeAttribute(FAILED);
            if (event.relatedTarget instanceof Node && !node.contains(event.relatedTarget)) latest.current.series.live.settle();
        };
        node.addEventListener('keydown', key);
        node.addEventListener('focusout', left);
        document.addEventListener('keyup', release);
        document.addEventListener(PLAYBACK_FAILED, failed);
        return () => {
            cancelAnimationFrame(releaseFrame);
            clearTimeout(cooling);
            node.removeAttribute(HELD);
            node.removeEventListener('keydown', key);
            node.removeEventListener('focusout', left);
            document.removeEventListener('keyup', release);
            document.removeEventListener(PLAYBACK_FAILED, failed);
        };
    }, [row, on]);
};

/**
 * The computer's episode row (ds.t20, the user 2026-11-16, REVIEW.md round 6): full width under the head, small stills Bφ⁵ with
 * their two lines under them and the selected episode, the one on Play, Bφ⁶ with its lines in a glass band. Whole cards only,
 * the rest of the row empty; it opens on the selected episode near its start, earlier episodes filling in behind it. A click
 * selects at once; the arrows page whole cards; the season pill names the first card's season and jumps to a season.
 */
const EpisodeRow: FC<{ series: SeriesModel }> = ({ series }) => {
    const tv = useContext(DesignContext) === 'tv';
    const section = useRef<HTMLDivElement>(null);
    const [focusKey, setFocusKey] = useState<string>();
    const row = useRef<HTMLDivElement>(null);
    const pill = useRef<HTMLButtonElement>(null);
    const [open, setOpen] = useState(false);
    const { episodes } = series;
    // The row draws the episode under the remote, which the page's selection follows when the remote rests (`createLiveSelection`).
    const selected = useLiveEpisode(series);
    const liveIndex = selected && selected !== series.selected ? episodes.findIndex(episode => episode.key === selected.key) : -1;
    const selectedIndex = liveIndex >= 0 ? liveIndex : series.selectedIndex;
    const moving = useRef(false);
    const downloads = useEpisodeDownloads(episodes);
    const total = episodes.length;
    const fit = useRowFit(row, total > 0);
    const { count } = fit;
    const [start, setStart] = useState<number>();
    const swipeFrom = useRef<number>();
    // Once per series the row opens on the episode selected then, again once the plugin's list has merged in (it can add cards; the
    // page is still hidden until then); selecting another later never moves the row.
    const seriesKey = (episodes[0]?.key ?? '') + (series.pending ? ':early' : '');
    const opened = useRef({ key: '', index: 0 });
    if (opened.current.key !== seriesKey) opened.current = { key: seriesKey, index: Math.max(0, selectedIndex) };
    useEffect(() => setStart(undefined), [seriesKey]);
    // It opens with the selected episode in the first slot, as the keys keep it (the user, 2026-11-23).
    const at = Math.max(0, Math.min(start ?? opened.current.index, total - 1));
    const positionOf = (index: number) => rowPlace(index, total, fit);
    const position = positionOf(at);
    const first = Math.floor(position);
    // Past the last start on whole cards, the row stands with its last card's right edge on the right line.
    const ended = position > first;
    const seasons = useMemo(() => series.browse?.seasons ?? seasonCounts(episodes), [series.browse?.seasons, episodes]);
    const close = useCallback(() => setOpen(false), []);
    // The season list opens on the current season, not the first (the user, 2026-11-21); after Menu's own autofocus.
    useLayoutEffect(() => {
        if (!open) return;
        const current = document.querySelector<HTMLElement>('[role="menu"][aria-label="Seasons"] .mi.sel');
        if (current) focusManager.focus(current);
    }, [open]);
    useTvScreen(row, total > 0, selected?.key, tv, series.select, moving);
    const snapshot = useRowSlide(row, position, selectedIndex, tv);
    // The keyboard is the remote on every layout (the user, 2026-11-17); the mouse keeps its clicks.
    useTvKeys(row, total > 0, { series, position, positionOf, setStart, setFocusKey, snapshot, moving });
    // Place focus before paint once the chosen card is rendered; held repeats must never paint an unfocused frame.
    useLayoutEffect(() => {
        const card = focusKey ? cardOf(row.current, focusKey) : null;
        if (card && document.activeElement !== card) focusManager.focus(card);
        moving.current = false;
    }, [focusKey, position]);
    if (!total) return null;
    // One card more than fit whole, cut off at the window's edge, so the row shows more follow (Group B, the user 2026-11-26).
    const shown = episodes.slice(first, first + count + 1);
    const season = episodes[at].season;
    const page = (step: number) => setStart(Math.max(0, Math.min(at + step * Math.max(1, count - 1), total - count)));
    // A touch screen pages the row with a swipe, as the arrows do (a tablet, the user 2026-11-19); a tap still selects.
    const swipe = (event: React.TouchEvent) => {
        const from = swipeFrom.current;
        swipeFrom.current = undefined;
        const dx = from === undefined ? 0 : event.changedTouches[0].clientX - from;
        if (Math.abs(dx) > 40) page(dx < 0 ? 1 : -1);
    };
    const next = episodes.find(episode => episode.airs);
    return <div ref={section} className='sect plain estrip jfmod-epRow' data-ds-section='episodes'>
        <div className='etop'>
            <button ref={pill} type='button' className='spill glassy focusable' aria-haspopup='menu' aria-expanded={open} onClick={() => setOpen(!open)}>
                {seasonName(season)}<Icon name='down' /></button>
            {next && <span className='jfmod-nextEp'><span className='jfmod-creditLabel'>Next episode</span>{next.airs}</span>}
            {/* Shown while there is anything to page to: with the selection first, a short season can hide earlier episodes (Codex P2). */}
            <div className={'actbar static glassy arrows' + (total <= count ? ' jfmod-hidden' : '')}>
                <button type='button' className={'dbtn focusable' + (position <= 0 ? ' off' : '')} disabled={position <= 0} aria-label='Previous' onClick={() => page(-1)}><Icon name='prev' /></button>
                <button type='button' className={'dbtn focusable' + (ended || total <= count ? ' off' : '')} disabled={ended || total <= count} aria-label='Next' onClick={() => page(1)}><Icon name='nextp' /></button>
            </div>
        </div>
        {open && pill.current && <Menu close={close} label='Seasons' anchor={pill.current} anchored>
            {seasons.map(item => <button type='button' key={item.number} className={'mi focusable' + (item.number === season ? ' sel' : '')} onClick={() => {
                close();
                if (series.browse) series.browse.open(item.number);
                else setStart(episodes.findIndex(episode => episode.season === item.number));
            }}>{seasonName(item.number)}<span className='sub'>{item.count} episodes</span></button>)}
        </Menu>}
        <div ref={row} className='erail' data-first={position} style={{ left: ended ? -fit.over : 0 }} {...heldRow(series)} onTouchStart={event => { swipeFrom.current = event.touches[0].clientX; }} onTouchEnd={swipe}>
            {shown.map((episode, offset) => {
                const index = first + offset;
                return <EpisodeCard key={episode.key} episode={index === selectedIndex ? selected ?? episode : episode} selected={index === selectedIndex} boundary={false}
                    onSelect={() => series.select(episode.key)}
                    onDownload={series.canAcquire && !episode.hasFile && !episode.airs && episode.entryEpisode && !inFlight(episode) ?
                        opener => series.download(episode, opener) : undefined} download={downloads.get(episode.key)} follows={series.follows} />;
            })}
        </div>
    </div>;
};

/** OK on a card plays it at once (resuming one started) or, with no file, does what the head's button does (Download). */
const pressEpisode = (model: SeriesModel, episode: SeriesEpisode, card: HTMLElement) => {
    if (episode.hasFile) model.play(episode);
    else if (!episode.airs && model.canAcquire && episode.entryEpisode) model.download(episode, card);
};

interface StripPage { left: (index: number) => number; width: (index: number) => number; shown: number; total: number; at: number }
/** Next: the last card partly in view starts the page, on the Season button's line (the one after it when it is whole). */
const nextPage = ({ left, width, shown, total, at }: StripPage) => {
    let index = 0;
    while (index < total - 1 && left(index + 1) < at + shown) index++;
    return left(index) + width(index) <= at + shown + 1 && index < total - 1 ? left(index + 1) : left(index);
};
/** Previous: the first card partly in view ends the page, on the pager's line (the one before it when it is whole). */
const previousPage = ({ left, width, total, shown, at }: StripPage) => {
    let index = total - 1;
    while (index > 0 && left(index - 1) + width(index - 1) > at) index--;
    if (left(index) >= at - 1 && index > 0) index--;
    return left(index) + width(index) - shown;
};

/** The strip's one motion (0.486 s on the even ease, cubic-bezier(φ⁻², 0, φ⁻¹, 1)) for the arrows, a click and the keys. */
const evenEase = (t: number) => {
    const curve = (a: number, b: number, u: number) => 3 * a * u * (1 - u) * (1 - u) + 3 * b * u * u * (1 - u) + u * u * u;
    let lo = 0;
    let hi = 1;
    for (let step = 0; step < 24; step++) {
        const mid = (lo + hi) / 2;
        if (curve(0.382, 0.618, mid) < t) lo = mid;
        else hi = mid;
    }
    return curve(0, 1, (lo + hi) / 2);
};

/**
 * The computer's episode row (ds.t20 Group B, "strip like Cast", the user 2026-11-26): every episode in one strip that runs to the
 * window's edges, scrolled natively, so a trackpad, a wheel and shift-wheel move it as smoothly as the page. Two lines hold it
 * (the user, 2026-11-26, "like Netflix"): the Season button's left edge and the pager's right edge. A card clicked or focused
 * while partly past the left line slides to it, one partly past the right line slides until its right edge meets the pager's,
 * the next card showing beyond it; a whole card does not move. The arrows page onto the same lines: Next starts the page on the
 * Season line, Previous ends it on the pager line. Every move is one glide of 0.486 s on the even ease; the keys keep the
 * focused-first slide (the selected card on the Season line). A series opens with its selected episode on the Season line, or at
 * the strip's end.
 */
const EpisodeStripRow: FC<{ series: SeriesModel }> = ({ series }) => {
    const rail = useRef<HTMLDivElement>(null);
    const frame = useRef<HTMLDivElement>(null);
    const pill = useRef<HTMLButtonElement>(null);
    const [open, setOpen] = useState(false);
    const [view, setView] = useState({ season: undefined as number | undefined, start: true, end: true });
    const [motion, setMotion] = useState<'click' | 'key'>('click');
    const glide = useRef(0);
    const { episodes, selectedIndex } = series;
    const downloads = useEpisodeDownloads(episodes);
    const total = episodes.length;
    const seasons = useMemo(() => series.browse?.seasons ?? seasonCounts(episodes), [series.browse?.seasons, episodes]);
    // Where each card lands once the selection has grown (Bφ⁵ stills Bφ⁻¹ apart, the selected one Bφ⁶), from the design's values,
    // since the cards are still resizing when the strip has to know; `shown` is the room between the two lines.
    const geometry = (selected = selectedIndex) => {
        const node = rail.current;
        const style = node ? getComputedStyle(node) : null;
        const base = style ? parseFloat(style.fontSize) : 0;
        const small = base * PHI ** 5;
        const big = base * PHI ** 6;
        const gap = base / PHI;
        const left = (index: number) => index * (small + gap) + (selected >= 0 && selected < index ? big - small : 0);
        const width = (index: number) => (index === selected ? big : small);
        const pad = style ? parseFloat(style.paddingLeft) : 0;
        const shown = (frame.current?.clientWidth ?? 0) - 2 * pad;
        const end = Math.max(0, left(total - 1) + width(total - 1) - shown);
        return { left, width, shown, end };
    };
    const position = () => frame.current?.scrollLeft ?? 0;
    const stop = () => cancelAnimationFrame(glide.current);
    const slide = (to: number, selected = selectedIndex) => {
        const node = frame.current;
        if (!node) return;
        stop();
        const target = Math.max(0, Math.min(to, geometry(selected).end));
        const from = node.scrollLeft;
        if (Math.abs(target - from) < 1 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
            node.scrollLeft = target;
            return;
        }
        const begin = performance.now();
        const step = (now: number) => {
            const t = Math.min(1, (now - begin) / 486);
            node.scrollLeft = from + (target - from) * evenEase(t);
            if (t < 1) glide.current = requestAnimationFrame(step);
        };
        glide.current = requestAnimationFrame(step);
    };
    // The pill's season (the first card wholly in view) and the arrows' ends follow the strip.
    const sync = useCallback(() => {
        const node = frame.current;
        if (!node || !rail.current || !total) return;
        const at = node.scrollLeft;
        const { left } = geometry();
        let first = 0;
        while (first < total - 1 && left(first) < at - 1) first++;
        setView({ season: episodes[first]?.season, start: at <= 1, end: at >= node.scrollWidth - node.clientWidth - 1 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [episodes, total, selectedIndex]);
    useEffect(() => {
        const node = frame.current;
        if (!node) return;
        node.addEventListener('scroll', sync, { passive: true });
        window.addEventListener('resize', sync);
        // The user's own scrolling takes over from a glide.
        node.addEventListener('wheel', stop, { passive: true });
        node.addEventListener('touchstart', stop, { passive: true });
        return () => {
            node.removeEventListener('scroll', sync);
            window.removeEventListener('resize', sync);
            node.removeEventListener('wheel', stop);
            node.removeEventListener('touchstart', stop);
        };
    }, [sync]);
    // A selection re-renders the strip mid-glide: only leaving the page stops it.
    useEffect(() => () => cancelAnimationFrame(glide.current), []);
    // Once per series the strip opens on the episode selected then, on the Season line (or at the strip's end); again once the
    // plugin's list has merged in, which can add cards (the page is still hidden until then).
    const seriesKey = (episodes[0]?.key ?? '') + (series.pending ? ':early' : '');
    const placed = useRef('');
    useLayoutEffect(() => {
        const node = frame.current;
        if (!seriesKey || placed.current === seriesKey || !node) return;
        placed.current = seriesKey;
        const { left, end } = geometry();
        node.scrollLeft = Math.min(left(Math.max(0, selectedIndex)), end);
        sync();
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [seriesKey, selectedIndex, sync]);
    const close = useCallback(() => setOpen(false), []);
    useLayoutEffect(() => {
        if (!open) return;
        const current = document.querySelector<HTMLElement>('[role="menu"][aria-label="Seasons"] .mi.sel');
        if (current) focusManager.focus(current);
    }, [open]);
    useTvScreen(rail, total > 0, series.selected?.key, false, series.select);
    // A click selects in place; a card partly past a line slides to it (the Season line on the left, the pager's on the right).
    const choose = (index: number) => {
        setMotion('click');
        series.select(episodes[index].key);
        const { left, width, shown } = geometry(index);
        const at = position();
        if (left(index) < at - 1) slide(left(index), index);
        else if (left(index) + width(index) > at + shown + 1) slide(left(index) + width(index) - shown, index);
    };
    const page = (step: number) => {
        const { left, width, shown } = geometry();
        slide((step > 0 ? nextPage : previousPage)({ left, width, shown, total, at: position() }));
    };
    // The keys (and a remote) on a card: Left and Right select the next episode on the Season line; OK plays it; Up to the pill.
    // The handler is bound once: it reads the current list, its geometry and its glide through this ref.
    const latest = useRef({ series, total, geometry, slide });
    latest.current = { series, total, geometry, slide };
    useEffect(() => {
        const node = rail.current;
        if (!node) return;
        const key = (event: KeyboardEvent) => {
            const card = (event.target as HTMLElement).closest<HTMLElement>('.cell[data-key]');
            const { series: model, geometry: place, slide: glideTo } = latest.current;
            const index = card ? model.episodes.findIndex(episode => episode.key === card.dataset.key) : -1;
            if (!card || index < 0) return;
            if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
                const next = Math.max(0, Math.min(model.episodes.length - 1, index + (event.key === 'ArrowRight' ? 1 : -1)));
                setMotion('key');
                model.select(model.episodes[next].key);
                glideTo(place(next).left(next), next);
                // The glide places the card: the browser's own focus scrolling would fight it.
                cardOf(node, model.episodes[next].key)?.focus({ preventScroll: true });
            } else if (event.key === 'Enter') {
                if (event.target !== card) return;
                pressEpisode(model, model.episodes[index], card);
            } else if (event.key === 'ArrowUp') {
                if (pill.current) focusManager.focus(pill.current);
            } else {
                return;
            }
            event.preventDefault();
            event.stopPropagation();
        };
        // A click focuses its card without the browser scrolling it into view: the strip's own glide places it.
        const down = (event: MouseEvent) => {
            const target = event.target as HTMLElement;
            const card = target.closest<HTMLElement>('.cell[data-key]');
            if (!card || target.closest('a, button')) return;
            event.preventDefault();
            card.focus({ preventScroll: true });
        };
        node.addEventListener('keydown', key);
        node.addEventListener('mousedown', down);
        return () => {
            node.removeEventListener('keydown', key);
            node.removeEventListener('mousedown', down);
        };
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [total > 0]);
    if (!total) return null;
    const season = view.season ?? episodes[Math.max(0, selectedIndex)]?.season ?? episodes[0].season;
    const next = episodes.find(episode => episode.airs);
    return <div className='sect plain estrip jfmod-epRow jfmod-epStrip' data-ds-section='episodes' data-jfmod-motion={motion}>
        <div className='etop'>
            <button ref={pill} type='button' className='spill glassy focusable' aria-haspopup='menu' aria-expanded={open} onClick={() => setOpen(!open)}>
                {seasonName(season)}<Icon name='down' /></button>
            {next && <span className='jfmod-nextEp'><span className='jfmod-creditLabel'>Next episode</span>{next.airs}</span>}
            <div className={'actbar static glassy arrows' + (view.start && view.end ? ' jfmod-hidden' : '')}>
                <button type='button' className={'dbtn focusable' + (view.start ? ' off' : '')} disabled={view.start} aria-label='Previous' onClick={() => page(-1)}><Icon name='prev' /></button>
                <button type='button' className={'dbtn focusable' + (view.end ? ' off' : '')} disabled={view.end} aria-label='Next' onClick={() => page(1)}><Icon name='nextp' /></button>
            </div>
        </div>
        {open && pill.current && <Menu close={close} label='Seasons' anchor={pill.current} anchored>
            {seasons.map(item => <button type='button' key={item.number} className={'mi focusable' + (item.number === season ? ' sel' : '')} onClick={() => {
                close();
                if (series.browse) series.browse.open(item.number);
                else slide(geometry().left(episodes.findIndex(episode => episode.season === item.number)));
            }}>{seasonName(item.number)}<span className='sub'>{item.count} episodes</span></button>)}
        </Menu>}
        <div ref={frame} className='jfmod-epFrame'>
            <div ref={rail} className='erail focuscontainer-x' {...heldRow(series)}>
                {episodes.map((episode, index) => <EpisodeCard key={episode.key} episode={index === selectedIndex ? series.selected ?? episode : episode} selected={index === selectedIndex} boundary={false}
                    onSelect={() => choose(index)}
                    onDownload={series.canAcquire && !episode.hasFile && !episode.airs && episode.entryEpisode && !inFlight(episode) ?
                        opener => series.download(episode, opener) : undefined} download={downloads.get(episode.key)} follows={series.follows} />)}
            </div>
        </div>
    </div>;
};

/** Phone, tablet and TV: one continuous slider of every episode (ds.t14). */
const EpisodeSlider: FC<{ series: SeriesModel }> = ({ series }) => {
    const strip = useRef<HTMLDivElement>(null);
    const pill = useRef<HTMLButtonElement>(null);
    const [season, setSeason] = useState<number>();
    const [open, setOpen] = useState(false);
    const [ends, setEnds] = useState({ start: true, end: true });
    const { episodes, selectedIndex } = series;
    const downloads = useEpisodeDownloads(episodes);
    const derived = useMemo(() => seasonCounts(episodes), [episodes]);
    // A TMDB title not in the library (ds.t26) holds one season at a time: the pill lists TMDB's seasons and reads the one chosen.
    const seasons = series.browse?.seasons ?? derived;
    const sync = useCallback(() => {
        const node = strip.current;
        if (!node) return;
        setSeason(seasonAtEdge(node));
        setEnds({ start: node.scrollLeft <= 1, end: node.scrollLeft >= node.scrollWidth - node.clientWidth - 1 });
    }, []);
    // The selected card opens second, its previous episode at the left edge, or first when the two do not both fit in the part of
    // the strip the window shows (a phone; the computer's rule, the user 2026-11-23); once per series.
    const placed = useRef('');
    // Again once the plugin's list has merged in, which can move the selected card (the page is still hidden until then).
    const first = (episodes[0]?.key ?? '') + (series.pending ? ':early' : '');
    useLayoutEffect(() => {
        const node = strip.current;
        if (!node || !first || placed.current === first) return;
        placed.current = first;
        const pad = parseFloat(getComputedStyle(node).paddingLeft);
        const selected = node.children[Math.max(0, selectedIndex)] as HTMLElement | undefined;
        let card = node.children[Math.max(0, selectedIndex - 1)] as HTMLElement | undefined;
        if (card && selected && card !== selected) {
            const box = node.getBoundingClientRect();
            const shown = Math.min(box.right, document.documentElement.clientWidth) - box.left;
            if (selected.offsetLeft + selected.offsetWidth - (card.offsetLeft - pad) > shown - pad) card = selected;
        }
        node.scrollLeft = card ? card.offsetLeft - pad : 0;
        sync();
    }, [first, selectedIndex, sync]);
    useEffect(() => {
        window.addEventListener('resize', sync);
        return () => window.removeEventListener('resize', sync);
    }, [sync]);
    const page = (step: number) => {
        const node = strip.current;
        const cards = node?.children;
        if (!node || !cards || cards.length < 2) return;
        const pitch = (cards[1] as HTMLElement).offsetLeft - (cards[0] as HTMLElement).offsetLeft;
        const pad = parseFloat(getComputedStyle(node).paddingLeft);
        node.scrollBy({ left: step * Math.max(1, Math.floor((node.clientWidth - 2 * pad) / pitch)) * pitch, behavior: 'smooth' });
    };
    const jump = (number: number) => {
        const node = strip.current;
        const card = node?.querySelector<HTMLElement>(`[data-season="${number}"]`);
        if (!node || !card) return;
        node.scrollTo({ left: card.offsetLeft - parseFloat(getComputedStyle(node).paddingLeft), behavior: 'smooth' });
        setSeason(number);
    };
    // A card selected while partly off the strip slides to its left edge, whole (the user, 2026-11-10).
    const choose = (index: number) => {
        series.select(episodes[index].key);
        const node = strip.current;
        const card = node?.children[index] as HTMLElement | undefined;
        if (!node || !card) return;
        const pad = parseFloat(getComputedStyle(node).paddingLeft);
        const hidden = card.offsetLeft < node.scrollLeft + pad || card.offsetLeft + card.offsetWidth > node.scrollLeft + node.clientWidth - pad;
        if (hidden) node.scrollTo({ left: card.offsetLeft - pad, behavior: 'smooth' });
    };
    const close = useCallback(() => setOpen(false), []);
    if (!episodes.length) return null;
    const shown = series.browse ? episodes[0].season : season ?? episodes[0].season;
    return <div className='sect plain estrip' data-ds-section='episodes'>
        <div className='etop'>
            <button ref={pill} type='button' className='spill glassy focusable' aria-haspopup='menu' aria-expanded={open} onClick={() => setOpen(!open)}>
                {seasonName(shown)}<Icon name='down' /></button>
            <div className='actbar static glassy arrows'>
                <button type='button' className={'dbtn focusable' + (ends.start ? ' off' : '')} disabled={ends.start} aria-label='Previous' onClick={() => page(-1)}><Icon name='prev' /></button>
                <button type='button' className={'dbtn focusable' + (ends.end ? ' off' : '')} disabled={ends.end} aria-label='Next' onClick={() => page(1)}><Icon name='nextp' /></button>
            </div>
        </div>
        {open && pill.current && <Menu close={close} label='Seasons' anchor={pill.current} anchored>
            {seasons.map(item => <button type='button' key={item.number} className={'mi focusable' + (item.number === shown ? ' sel' : '')} onClick={() => {
                close();
                if (series.browse) series.browse.open(item.number);
                else jump(item.number);
            }}>{seasonName(item.number)}<span className='sub'>{item.count} episodes</span></button>)}
        </Menu>}
        <div ref={strip} className='erail' onScroll={sync} {...heldRow(series)}>
            {episodes.map((episode, index) => <EpisodeCard key={episode.key} episode={index === selectedIndex ? series.selected ?? episode : episode} selected={index === selectedIndex}
                boundary={index > 0 && episodes[index - 1].season !== episode.season} onSelect={() => choose(index)}
                onDownload={series.canAcquire && !episode.hasFile && !episode.airs && episode.entryEpisode && !inFlight(episode) ?
                    opener => series.download(episode, opener) : undefined} download={downloads.get(episode.key)} />)}
        </div>
    </div>;
};

const personImage = (basePath: string, person: BaseItemPerson) => (person.Id && person.PrimaryImageTag ?
    `${basePath}/Items/${encodeURIComponent(person.Id)}/Images/Primary?fillWidth=240&quality=90&tag=${encodeURIComponent(person.PrimaryImageTag)}` : undefined);

const coveredIds = (episodes: SeriesEpisode[]) => [...new Set(episodes.map(episode => episode.sourceId).filter((id): id is string => !!id))];

/** Watch state for the hidden combined files needed to choose this series' most recent episode. */
const coveredEpisodeItemsQuery = (api: Api | undefined, userId: string, seriesId: string, ids: string[]) => queryOptions({
    queryKey: ['JellyfinMod', api?.basePath, userId, 'CoveredEpisodeFiles', seriesId, ids],
    queryFn: ({ signal }) => Promise.all(ids.map(itemId => getLibraryApi(api!).getItem({ itemId, userId }, { signal })
        .then(response => response.data))),
    enabled: !!api && !!userId && !!seriesId && ids.length > 0, staleTime: 2000, retry: false
});

/** Sources and guest stars use the same episode response while the selection changes. */
export const episodeItemQuery = (api: Api | undefined, userId: string, itemId: string) => queryOptions({
    queryKey: ['JellyfinMod', api?.basePath, userId, 'EpisodeItem', itemId],
    queryFn: async ({ signal }) => (await getLibraryApi(api!).getItem({ itemId, userId }, { signal })).data,
    enabled: !!api && !!userId && !!itemId, staleTime: EVENTED_MS, retry: false
});

/** The selected episode's guest stars: Jellyfin's people when it has the episode, else the plugin's TMDB credits. */
export const GuestStars: FC<{ series: SeriesModel; serverId?: string | null }> = ({ series, serverId }) => {
    const { api, user } = useApi();
    const episode = series.selected;
    const itemId = episode?.borrowedItem ? '' : episode?.item?.Id ?? '';
    const people = useQuery({
        ...episodeItemQuery(api, user?.Id ?? '', itemId),
        select: item => item.People ?? []
    });
    if (!episode || !api) return null;
    const native = (people.data ?? []).filter(person => person.Type === 'GuestStar').map(person => ({ key: person.Id ?? person.Name ?? '',
        name: person.Name ?? '', role: person.Role ?? '', image: personImage(api.basePath, person), blur: person.ImageBlurHashes?.Primary?.[person.PrimaryImageTag ?? ''] || undefined,
        href: person.Id ? `#/details?id=${encodeURIComponent(person.Id)}&serverId=${encodeURIComponent(serverId ?? '')}` : undefined }));
    const guests = native.length || itemId ? native : (episode.entryEpisode?.credits?.guestStars ?? []).map(person => ({ key: String(person.id),
        name: person.name, role: person.character ?? '', image: getTmdbImage(person.profilePath, 'w185'), blur: undefined, href: undefined }));
    if (!guests.length) return null;
    const code = `S${episode.season}:E${episode.number ?? ''}`;
    return <TitleRow name='guests' title={<>Guest Stars<small className='rowsub'>{code} · {episode.title}</small></>}>
        {guests.map(person => <BrowseCell key={person.key} person image={person.image} blur={person.blur} title={person.name} second={person.role} href={person.href} />)}
    </TitleRow>;
};
