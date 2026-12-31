import { ImageType } from '@jellyfin/sdk/lib/generated-client/models/image-type';
import { ItemFields } from '@jellyfin/sdk/lib/generated-client/models/item-fields';
import { useQueries, useQuery } from '@tanstack/react-query';
import React, { type FC, useMemo } from 'react';

import { getLatestMediaQuery } from 'apps/legacy/features/libraries/api/useLatestMedia';
import { setCardData } from 'components/cardbuilder/cardBuilder';
import { CardShape } from 'components/cardbuilder/utils/shape';
import { useApi } from 'hooks/useApi';
import type { ItemDto } from 'types/base/models/item-dto';

import { useContinueWatching } from '../hooks/useContinueWatching';
import { sameId } from '../hooks/useNewReleases';
import { NewReleasesRow, type RowShellProps, useNewReleasesRow, useRowMemory } from './NewReleasesRow';
import { useNoFileIds } from '../integration/cardGetRelease';
import type { BrowseRow } from '../types/browse';
import { Cell, CellSkeleton } from '../design/Cell';
import { Root } from '../design/Root';
import { Section } from '../design/Section';
import { startWatchingKey } from '../utils/homeReads';
import LibraryCast from './LibraryCast';

interface ContinueProps {
    mode: 'continue';
    includeResume: boolean;
    includeNextUp: boolean;
    /** Whether Home shows New Releases (its Latest Media section); without it Continue Watching keeps every placeholder (D284). */
    newReleases: boolean;
}

interface RecentProps {
    mode: 'recent';
    movieLibraryIds: string[];
    seriesLibraryIds: string[];
}

interface NewProps {
    mode: 'new';
    includeResume: boolean;
    includeNextUp: boolean;
}

type Props = ContinueProps | RecentProps | NewProps;

const rowOptions = {
    shape: CardShape.Backdrop,
    preferThumb: true,
    overlayText: false,
    showTitle: true,
    showParentTitle: true,
    showDetailsMenu: true,
    overlayPlayButton: true,
    context: 'home',
    centerText: true,
    allowBottomPadding: false,
    showYear: true,
    lines: 2
};

const portraitOptions = {
    ...rowOptions,
    shape: CardShape.Portrait,
    preferThumb: false,
    preferParentPoster: true,
    showParentTitle: true
};

const RowShell: FC<RowShellProps & { wide?: boolean }> = ({ name, title, rows, wide, loading: feedLoading, motionReady, tail }) => {
    const { api, user, serverId } = useApi();
    // Before the user and the API are known every feed is disabled, which a feed counts as answered and empty (the provider sets the
    // user a render before the API): the row is loading, not empty (Instant pages, ip.2: Continue Watching was hidden for that moment
    // and then pushed the rows under it down).
    const loading = feedLoading || !api || !user?.Id;
    const options = { ...(wide ? rowOptions : portraitOptions), serverId,
        queryKey: ['JellyfinMod', api?.basePath, user?.Id] };
    setCardData(rows.flatMap(row => row.kind === 'native' ? [row.nativeItem] : []), options);
    const remembered = useRowMemory(name, user?.Id, !loading && motionReady !== false, rows.length > 0);
    if (!rows.length && loading && remembered === false) return null;
    if (!rows.length && !loading && motionReady === undefined) return null;
    return <Root><Section title={title} queryKey={options.queryKey}
        motionIds={motionReady === undefined || loading ? undefined : rows.map(row => row.kind === 'native' ? row.nativeItem.Id! : row.entry.id)} motionReady={motionReady}
        pending={loading || motionReady === false}>
        <LibraryCast rows={rows}>
            {rows.map(row => <Cell key={row.kind === 'native' ? row.nativeItem.Id : row.entry.id} row={row} options={options} />)}
            {loading && !rows.length && Array.from({ length: 6 }, (_, index) => <CellSkeleton key={index} wide={wide} library />)}
            {!loading && tail}
        </LibraryCast>
    </Section></Root>;
};

const ContinueRow: FC<ContinueProps> = ({ includeResume, includeNextUp, newReleases }) => {
    const { items, answered, settled } = useContinueWatching({ includeResume, includeNextUp });
    // A show New Releases shows on Home leaves its placeholder next episode out of here (the user, 2026-11-28, narrowing D284).
    // What plays is drawn at once; only the placeholders wait for New Releases to answer or fail, so none shows and then leaves.
    const releases = useNewReleasesRow({ includeResume, includeNextUp, enabled: newReleases });
    const rows = useMemo<BrowseRow[]>(() => items
        .filter(item => !item.IsPlaceHolder || releases.settled && !releases.shownSeries.has(sameId(item.SeriesId)))
        .map(nativeItem => ({ kind: 'native', nativeItem })), [items, releases.settled, releases.shownSeries]);
    // Only placeholders so far, waiting for New Releases: the row keeps its loading cells (its room) instead of hiding and then
    // pushing every row under it down when they arrive (Instant pages, ip.2).
    const waiting = !releases.settled && items.some(item => item.IsPlaceHolder);
    return <RowShell name='continue' title='Continue Watching' rows={rows} wide loading={!answered || waiting && !rows.length}
        motionReady={settled && releases.settled} />;
};

/**
 * Start Watching (the user, 2026-11-25; was Recently Added): what can be started, newest first. Only titles on disk (the user,
 * 2026-11-28): Jellyfin's Latest items alone, no catalog entries; Latest also lists seasons and series it knows from metadata with
 * no episode file (The Empress S3, East of Eden), which the cards' no-file list (`useNoFileIds`) leaves out.
 */
const RecentRow: FC<RecentProps> = ({ movieLibraryIds, seriesLibraryIds }) => {
    const { api, user } = useApi();
    const libraryIds = [...movieLibraryIds, ...seriesLibraryIds];
    // The plugin builds the row and keeps it per user (nr.t5), with the same reads, filters and order as below; any failure (an
    // older plugin's 404 included) builds it here, as before.
    const server = useQuery({
        queryKey: startWatchingKey(api?.basePath, user?.Id, libraryIds),
        queryFn: async ({ signal }) => (await api!.axiosInstance.get<{ Items?: ItemDto[] }>(api!.basePath + '/JellyfinMod/Home/StartWatching', {
            signal, params: { libraryIds: libraryIds.join(',') },
            headers: api!.authorizationHeader ? { Authorization: api!.authorizationHeader } : undefined
        })).data.Items ?? [],
        enabled: !!api && !!user?.Id,
        retry: false
    });
    const local = server.isError;
    const latest = useQueries({ queries: libraryIds.map(parentId => ({ ...getLatestMediaQuery(api, {
        userId: user?.Id, parentId, limit: 16, fields: [ItemFields.PrimaryImageAspectRatio, ItemFields.DateCreated, ItemFields.ProviderIds], imageTypeLimit: 1,
        enableImageTypes: [ImageType.Primary, ImageType.Backdrop, ImageType.Thumb]
    }), enabled: !!api && !!user?.Id && local })) });
    const { ids: noFile, failed } = useNoFileIds();
    const rows = useMemo<BrowseRow[]>(() => {
        if (!local) return (server.data ?? []).map(nativeItem => ({ kind: 'native', nativeItem }));
        if (!noFile && !failed) return [];
        // With the no-file list unread (its read failed), a series or season cannot be checked for a file: only the titles that
        // are files themselves show until it reads (review P2, 2026-11-28).
        const onDisk = (item: { Id?: string | null; Type?: string | null; IsPlaceHolder?: boolean | null }) => !!item.Id && !item.IsPlaceHolder
            && (noFile ? !noFile.has(item.Id.replace(/-/g, '').toLowerCase()) : item.Type !== 'Series' && item.Type !== 'Season');
        const nativeItems = latest.flatMap(result => result.data ?? [])
            .filter(onDisk)
            .sort((a, b) => String(b.DateCreated ?? '').localeCompare(String(a.DateCreated ?? '')) || String(a.Id).localeCompare(String(b.Id)));
        const seen = new Set<string>();
        return nativeItems.filter(item => {
            const keys = Object.entries(item.ProviderIds ?? {})
                .filter(([provider, id]) => id && ['tmdb', 'tvdb', 'imdb'].includes(provider.toLowerCase()))
                .map(([provider, id]) => `${item.Type}:${provider.toLowerCase()}:${id}`);
            if (!keys.length) keys.push(`native:${item.Id}`);
            // Latest lists new episodes and seasons, each drawn as its series' card: one card per series, the newest (the user,
            // 2026-11-25: East of Eden showed twice).
            const series = item.Type === 'Series' ? item.Id : item.SeriesId;
            if (series) keys.push(`series:${series}`);
            const duplicate = keys.some(key => seen.has(key));
            keys.forEach(key => {
                seen.add(key);
            });
            return !duplicate;
        }).slice(0, 24).map(nativeItem => ({ kind: 'native', nativeItem: nativeItem as ItemDto }));
    }, [local, server.data, latest, noFile, failed]);
    return <RowShell name='recent' title='Start Watching' rows={rows}
        loading={local ? (!noFile && !failed) || latest.some(result => result.isPending) : server.isPending} />;
};

const HomeMergedRow: FC<Props> = props => {
    if (props.mode === 'continue') return <ContinueRow {...props} />;
    if (props.mode === 'new') return <NewReleasesRow includeResume={props.includeResume} includeNextUp={props.includeNextUp} Shell={RowShell} />;
    return <RecentRow {...props} />;
};

export default HomeMergedRow;
