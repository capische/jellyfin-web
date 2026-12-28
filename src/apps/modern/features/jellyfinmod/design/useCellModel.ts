import type { Rating } from '../types/ratings';
import { useInFlightMenu } from '../components/EntryCard';
import { daysUntilReclaim, retentionDeadline } from '../constants/fileState';
import { type MouseEvent, useContext, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { getCardImageUrl } from 'components/cardbuilder/utils/url';
import { CardShape } from 'components/cardbuilder/utils/shape';
import { resolveAction } from 'components/cardbuilder/utils/builder';
import { ItemAction } from 'constants/itemAction';
import { useApi } from 'hooks/useApi';
import { useToggleFavoriteMutation } from 'apps/modern/features/libraries/hooks/api/useToggleFavorite';
import { useTogglePlayedMutation } from 'apps/modern/features/libraries/hooks/api/useTogglePlayed';
import { getDataAttributes } from 'utils/items';
import type { ItemDto } from 'types/base/models/item-dto';
import type { CardOptions } from 'types/cardOptions';
import type { BrowseRow } from '../types/browse';
import { FileState } from '../types/entry';
import { getEntryPath, getTmdbImage, seriesEpisodePath, seriesSeasonPath } from '../utils/entryLinks';
import { useCardHasNoFile, useCardQueue, useCardRelease } from '../integration/cardGetRelease';
import { useEntryDownload } from '../components/FileStateMark';
import { isKnownScale } from '../constants/ratings';
import actionsheet from 'components/actionSheet/actionSheet';
import { QUEUE_ROUTE } from '../constants/queue';
import { useShownUserData } from './useShownUserData';
import { usePlayedAction } from '../hooks/usePlayedAction';
import { RowRefreshContext } from './useRowMotion';
import { playbackManager } from 'components/playback/playbackmanager';
import { sameId } from '../hooks/useNewReleases';

const cellShape = (item: ItemDto | undefined, options: CardOptions) => {
    if (item?.Type === 'Person') return 'c';
    if ([CardShape.Backdrop, CardShape.BackdropOverflow, CardShape.Banner].includes(options.shape as CardShape)
        || options.preferThumb || options.preferBanner || options.preferLogo) return 'w';
    // An episode is its still, except in a row of posters that asks for the parent's: Home's Start Watching.
    return item?.Type === 'Episode' && !options.preferParentPoster ? 'w' : 'p';
};

/** A poster row's episode draws its series' poster: the still would be cropped, and a season's poster is not what the caption names. */
const posterItem = (item: ItemDto, shape: string) => item.Type === 'Episode' && shape === 'p' ?
    { ...item, ImageTags: undefined, ParentPrimaryImageTag: undefined, ParentPrimaryImageItemId: undefined } : item;

/** The caption's first two lines. A cell is never on its own series' page (the Seasons row there is the title page's), so a season says whose it is. */
const captionOf = (item: ItemDto | undefined, title: string, year: string | number) => {
    if (item?.Type === 'Episode') return { name: item.SeriesName || title, second: `S${item.ParentIndexNumber}:E${item.IndexNumber} · ${title}` };
    if (item?.Type === 'Season' && item.SeriesName) return { name: item.SeriesName, second: [title, year].filter(Boolean).join(' · ') };
    return { name: title, second: year };
};

const visibleRating = (rating: Rating | null | undefined) => rating && isKnownScale(rating.scale) ? rating : null;

const savedFlag = (saved: { item: ItemDto; value: boolean } | undefined, item: ItemDto | undefined, fallback: boolean) =>
    saved && saved.item === item ? saved.value : fallback;

/** A season's card on Home opens its series page on that season's episode to watch (the user, 2026-11-26; `seriesSeasonPath`). */
const isHomeSeason = (item: ItemDto | undefined) => item?.Type === 'Season' && !!item.SeriesId && typeof item.IndexNumber === 'number';

/**
 * An episode on Home, as Netflix does it (the user, 2026-11-10): in Continue Watching (the wide row) the card plays, resuming one
 * already started, and its name opens the series page with it selected; elsewhere, or with no file, the card opens that page.
 */
const homeEpisodeAction = (item: ItemDto | undefined, options: CardOptions, noFile: boolean) => {
    if (options.context === 'home' && isHomeSeason(item)) return ItemAction.None;
    if (options.context !== 'home' || item?.Type !== 'Episode' || !item.SeriesId) return undefined;
    if (noFile || options.shape !== CardShape.Backdrop) return ItemAction.None;
    return !item.UserData?.Played && (item.UserData?.PlaybackPositionTicks ?? 0) > 0 ? ItemAction.Resume : ItemAction.Play;
};

/** The name of a Home episode that plays opens its series page instead (`homeEpisodeAction`). */
const homeSeriesHref = (item: ItemDto | undefined, action: ItemAction | undefined, serverId?: string | null) =>
    (item && action && action !== ItemAction.None ? seriesEpisodePath(item, serverId) : undefined);

/** A New Releases card's other episode, the one it opens, when it is not the card's own (a season card's only when it names earlier seasons). */
const discEpisodeId = (row: BrowseRow, item: ItemDto | undefined) =>
    (row.kind === 'native' && row.openEpisodeId && sameId(row.openEpisodeId) !== sameId(item?.Id) ? row.openEpisodeId : undefined);

/** The disc's item and type: the other episode (an episode, also on a season card), else the card's own item. */
const discTarget = (openId: string | undefined, item: ItemDto | undefined) =>
    [openId ?? item?.Id, openId ? 'Episode' : item?.Type] as const;

/** The row's own lines (`BrowseRow.title`, `BrowseRow.caption`) in place of the item's, when it has them. */
const rowCaption = (row: BrowseRow, caption: { name: string; second: string | number }) => {
    if (row.kind !== 'native') return caption;
    if (row.title !== undefined) return { name: row.title, second: row.caption ?? '' };
    return row.caption ? { ...caption, second: row.caption } : caption;
};

/**
 * Where a Home card that does not play opens: its series page on the episode a New Releases card opens, else on its season (a
 * season card) or on itself. None for any other card.
 */
const homeOpenPath = (row: BrowseRow, item: ItemDto | undefined, action: ItemAction | undefined, serverId?: string | null) => {
    if (!item || action !== ItemAction.None) return undefined;
    if (row.kind === 'native' && row.openEpisodeId) return seriesEpisodePath({ ...item, Id: row.openEpisodeId }, serverId);
    return isHomeSeason(item) ? seriesSeasonPath(item, serverId) : seriesEpisodePath(item, serverId);
};

/** The disc's own state when it is that other episode: its id, whether it has no file, and its Play. */
const otherDisc = (id: string | undefined, noFile: boolean, item: ItemDto | undefined, options: CardOptions) => (id ? {
    id, noFile, play: (event: MouseEvent<HTMLElement>) => {
        event.preventDefault();
        event.stopPropagation();
        playbackManager.play({ ids: [id], serverId: item?.ServerId ?? options.serverId }).catch(console.error);
    }
} : undefined);

export const useCellModel = (row: BrowseRow, options: CardOptions, alwaysShowCountdown = false) => {
    const item: ItemDto | undefined = row.kind === 'native' ? row.nativeItem : undefined;
    const entry = row.entry;
    const { api, user } = useApi();
    const queryClient = useQueryClient();
    const refreshRow = useContext(RowRefreshContext);
    const played = useTogglePlayedMutation();
    const runPlayed = usePlayedAction();
    const favorite = useToggleFavoriteMutation();
    const [savedPlayed, setSavedPlayed] = useState<{ item: ItemDto; value: boolean }>();
    const [savedFavorite, setSavedFavorite] = useState<{ item: ItemDto; value: boolean }>();
    // A held outgoing card acknowledges the save; a new server DTO takes ownership again. Before the save answers, the click's
    // own state shows (useShownUserData), as on the title page.
    const shown = useShownUserData(item?.Id, savedFlag(savedPlayed, item, !!item?.UserData?.Played),
        savedFlag(savedFavorite, item, !!item?.UserData?.IsFavorite));
    const empty = useCardHasNoFile(item?.Id);
    // A New Releases episode card's disc is the episode the card opens (its season's first not watched, the user 2026-11-29):
    // its Download, its Play and its ring follow that episode; the card's label, menu and Watched stay its own.
    const openId = discEpisodeId(row, item);
    // Until the list of items with no file is read, the episode counts as missing: the card stands for releases not on disk.
    const openEmpty = useCardHasNoFile(openId, true);
    // The episode it opens is an episode, also on a season card that names earlier missed seasons.
    const release = useCardRelease(...discTarget(openId, item));
    const entryGet = useEntryDownload(entry ?? undefined, !!entry);
    const get = item ? release.open : entryGet?.open;
    const pending = entry?.id.startsWith('pending:');
    const placeholder = !!entry?.placeholderItemId && entry.placeholderItemId.replace(/-/g, '').toLowerCase() === item?.Id?.replace(/-/g, '').toLowerCase();
    const noFile = empty || !item || !!item.IsPlaceHolder || placeholder || !!entry && [FileState.None, FileState.Reclaimed].includes(entry.state);
    const inFlight = !!entry && [FileState.Grabbed, FileState.Downloading].includes(entry.state);
    const queue = useCardQueue(inFlight);
    const flightMenu = useInFlightMenu(item ? undefined : entry, !!pending);
    const days = daysUntilReclaim(retentionDeadline(row.retention));
    const countdown = days !== null && (alwaysShowCountdown || days <= 3) ? days : null;
    const searching = entry?.state === FileState.Searching;
    const shape = cellShape(item, options);
    let source = getTmdbImage(entry?.posterPath);
    if (shape === 'w') source = getTmdbImage(entry?.metadata?.backdropPath ?? entry?.posterPath);
    let blur: string | null | undefined;
    if (item) ({ imgUrl: source, blurhash: blur } = getCardImageUrl({ api, item: posterItem(item, shape), options, shape: shape === 'w' ? CardShape.Backdrop : CardShape.Portrait }));
    const [failedSource, setFailedSource] = useState<string>();
    const title = item?.Name ?? entry?.title ?? '';
    const { name, second } = rowCaption(row, captionOf(item, title, item?.ProductionYear ?? entry?.year ?? ''));
    const progress = noFile ? undefined : item?.UserData?.PlayedPercentage;
    const count = item?.UserData?.UnplayedItemCount;
    const homeAction = homeEpisodeAction(item, options, noFile);
    const seriesHref = homeSeriesHref(item, homeAction, options.serverId);
    const action = homeAction ?? resolveAction({ defaultAction: options.action ?? ItemAction.Link, isFolder: item?.IsFolder ?? false, isPhoto: item?.MediaType === 'Photo' });
    const data = item ? getDataAttributes({ action, itemServerId: item.ServerId ?? options.serverId,
        itemId: item.Id, itemType: item.Type, itemMediaType: item.MediaType, itemIsFolder: item.IsFolder,
        collectionId: options.collectionId, playlistId: options.playlistId, itemPlaylistItemId: item.PlaylistItemId,
        itemTimerId: item.TimerId, itemSeriesTimerId: item.SeriesTimerId, itemChannelId: item.ChannelId,
        itemCollectionType: item.CollectionType, itemPath: item.Path, itemStartDate: item.StartDate, itemEndDate: item.EndDate,
        context: options.context, parentId: options.parentId, itemUserData: item.UserData }) : {};
    const opens = homeOpenPath(row, item, homeAction, options.serverId);
    const open = () => {
        if (!item && entry && !pending) window.location.hash = '#' + getEntryPath(entry.id, options.serverId ?? undefined);
        if (opens) window.location.hash = opens;
    };
    const download = (event: MouseEvent<HTMLElement>) => {
        event.preventDefault();
        event.stopPropagation();
        get?.(event.currentTarget);
    };
    const toggle = async (event: MouseEvent<HTMLElement>, kind: 'played' | 'favorite') => {
        event.preventDefault();
        event.stopPropagation();
        if (!item?.Id) return;
        const itemId = item.Id;
        const isPlayed = shown.played;
        const isFavorite = shown.favorite;
        const reload = () => Promise.all([options.queryKey, ['User', user?.Id]].map(queryKey => queryClient.invalidateQueries({ queryKey, type: 'all', refetchType: 'active' }, { throwOnError: true })));
        const change = async () => {
            shown.show(kind, kind === 'played' ? !isPlayed : !isFavorite);
            if (kind === 'played') {
                await played.mutateAsync({ itemId, isPlayed });
                setSavedPlayed({ item, value: !isPlayed });
            } else {
                await favorite.mutateAsync({ itemId, isFavorite });
                setSavedFavorite({ item, value: !isFavorite });
            }
            // The caller's key and the user's own feeds the rows are drawn from (Resume, Next Up, Latest): a played episode's
            // card gives way to its series' next one, and the icons change, at once rather than when the server's push comes.
            await refreshRow(reload, kind === 'played' && !isPlayed ? itemId : undefined);
        };
        try {
            if (kind === 'played') await runPlayed({ ...item, UserData: { ...item.UserData, Played: isPlayed } }, change);
            else await change();
        } catch (error) {
            shown.reset();
            console.error(error);
        }
    };
    const menu = (event: MouseEvent<HTMLElement>) => {
        if (!item && entry && !pending) {
            event.preventDefault();
            event.stopPropagation();
            // Native item menus need an item id. Entries can open their own page (including its management actions),
            // and an in-flight entry can open the queue, without pretending Played/Favourite can be saved on it.
            // Download is here rather than in the pill, as a native card's menu carries it (the user, 2026-11-07).
            const opener = event.currentTarget;
            void actionsheet.show({ positionTo: opener, items: [
                ...(entryGet ? [{ id: 'get', name: 'Download', icon: 'cloud_download' }] : []),
                { id: 'info', name: 'More Info', icon: 'info' },
                ...(queue ? [{ id: 'queue', name: 'View Queue', icon: 'download' }] : [])
            ] }).then(id => {
                if (id === 'get') entryGet?.open(opener);
                if (id === 'info') open();
                if (id === 'queue') window.location.hash = '#' + QUEUE_ROUTE;
            }, () => undefined);
        }
    };
    const rating = visibleRating(row.rating);
    const aired = row.kind === 'native' ? row.aired : undefined;
    const disc = otherDisc(openId, openEmpty, item, options);
    return { disc, aired, action, opens, seriesHref, prepareRelease: release.prepare, countdown, searching, flightMenu, empty, item, entry, get, pending, noFile, queue, shape, source, blur, failedSource, setFailedSource, title, name, second, progress, count, data, open, download, toggle, menu, rating, isPlayed: shown.played, isFavorite: shown.favorite };
};
