import type { LibraryUpdateInfo } from '@jellyfin/sdk/lib/generated-client/models/library-update-info';
import type { TaskInfo } from '@jellyfin/sdk/lib/generated-client/models/task-info';
import type { UserDataChangeInfo } from '@jellyfin/sdk/lib/generated-client/models/user-data-change-info';
import { OutboundWebSocketMessageType } from '@jellyfin/sdk/lib/websocket';
import { hashKey, type Query, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, type FC } from 'react';

import { playbackManager } from 'components/playback/playbackmanager';
import { EventType } from 'constants/eventType';
import { useApi } from 'hooks/useApi';
import type { PlayerState } from 'types/playbackStopInfo';
import Events from 'utils/events';

import { invalidateCatalog } from './invalidateCatalog';
import { libraryChanged } from './libraryChanges';
import { writePlayed } from './playedWrites';
import { useEntryFallbackPoll } from '../hooks/useEntryFallbackPoll';
import { useQueuePush } from '../hooks/useQueue';
import type { QueueList } from '../types/queue';

/** Keeps JellyfinMod catalog surfaces current without changing upstream query ownership. */
const JellyfinModQueryClientEventHandler: FC = () => {
    const queryClient = useQueryClient();
    const { api, user } = useApi();
    const libraryRefreshTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const reconciliationTaskRunning = useRef(false);
    // The one fallback for a push that does not come (P4.FU12).
    useEntryFallbackPoll();
    // The queue as the plugin pushes it, in place of polling while the socket is open (P5.FU12).
    useQueuePush();

    const invalidateCatalogQueries = useCallback(() => {
        if (api) invalidateCatalog(api, user?.Id);
    }, [api, user?.Id]);

    // Set while a change arrived during playback: the kept pages (Home on the TV, a title page in the view cache) read again when it ends.
    const pendingAfterPlayback = useRef(false);

    // `written`: the position is in what is shown already, and a read now could come before the server has it. Its own word brings the rest.
    const invalidateUserDataQueries = useCallback((ended = false, written = false) => {
        if (!user?.Id) return;
        // While something plays, the queries are only marked stale: a kept page's observers must not compete with the stream's start
        // (Instant pages, ip.4). Playback's end reads them again. Continue Watching alone is read at once, also with no Home on
        // screen, so Back shows the title that played first in the row and in the hero, in its first frame (ip.7).
        const playing = !ended && playbackManager.isPlaying();
        if (playing) pendingAfterPlayback.current = true;
        const refetchType = playing || written ? 'none' : 'active';

        void queryClient.invalidateQueries({ queryKey: ['User', user.Id, 'Items'], refetchType });
        // Continue Watching is drawn from these: an episode finished on another device moves it on.
        void queryClient.invalidateQueries({ queryKey: ['User', user.Id, 'ResumeItems'], refetchType });
        void queryClient.invalidateQueries({ queryKey: ['User', user.Id, 'NextUp'], refetchType });
        if (api) {
            // ContinueWatching holds the show play dates Next Up is ordered by.
            // NewReleases: a play anywhere moves the user's furthest episode, so its cards and Continue Watching's agree again.
            // At playback's end Home changes only its progress (ip.7): its other rows wait for the server's word that the play is saved.
            // A series page's episodes and their files carry each episode's position and watched mark, which Resume and Play send
            // (Codex Astra review of the web, P1 2).
            const userDataSurfaces = new Set(['ContinueWatching', 'Browse', 'SearchBrowse', 'EntryDetail', 'SeriesEpisodes',
                'CoveredEpisodeFiles', 'EpisodeItem', ...(ended ? [] : ['HomeHero', 'HomeRecent', 'NewReleases'])]);
            const isOwn = (query: Query, surfaces: Set<string>) => query.queryKey[0] === 'JellyfinMod'
                && query.queryKey[1] === api.basePath
                && query.queryKey[2] === user.Id
                && surfaces.has(String(query.queryKey[3]));
            void queryClient.invalidateQueries({ predicate: query => isOwn(query, userDataSurfaces), refetchType });
            // A row restored from the stored cache and not drawn yet cannot be read: it has no reader.
            if (playing) void queryClient.refetchQueries({ predicate: query => !!query.options.queryFn && isOwn(query, new Set(['ContinueWatching'])) });
        }
    }, [api, queryClient, user?.Id]);

    useEffect(() => {
        const stopped = (_event: unknown, { state }: { state?: PlayerState } = {}) => {
            const written = !!api && !!user?.Id && writePlayed(api, user.Id, state?.NowPlayingItem, state?.PlayState?.PositionTicks);
            if (!pendingAfterPlayback.current) return;
            pendingAfterPlayback.current = false;
            invalidateUserDataQueries(true, written);
        };
        Events.on(playbackManager, 'playbackstop', stopped);
        return () => {
            Events.off(playbackManager, 'playbackstop', stopped);
        };
    }, [api, invalidateUserDataQueries, user?.Id]);

    const onUserDataChanged = useCallback(({ Data }: { Data?: UserDataChangeInfo }) => {
        const changedUserId = Data?.UserId?.replace(/-/g, '').toLowerCase();
        const currentUserId = user?.Id?.replace(/-/g, '').toLowerCase();
        if (!changedUserId || changedUserId === currentUserId) {
            invalidateUserDataQueries();
        }
    }, [invalidateUserDataQueries, user?.Id]);

    const onLibraryChanged = useCallback(({ Data }: { Data?: LibraryUpdateInfo }) => {
        if (!Data || !(Data.ItemsAdded?.length || Data.ItemsRemoved?.length || Data.ItemsUpdated?.length)) {
            return;
        }

        libraryChanged();
        if (libraryRefreshTimer.current) return;
        libraryRefreshTimer.current = setTimeout(() => {
            libraryRefreshTimer.current = null;
            invalidateCatalogQueries();
        }, 250);
    }, [invalidateCatalogQueries]);

    const onScheduledTasksChanged = useCallback(({ Data }: { Data?: TaskInfo[] | null }) => {
        const tasks = Data?.filter(task => task.Key === 'RefreshLibrary'
            || task.Key === 'JellyfinModCatalogReconciliation');
        if (!tasks?.length) return;

        const isRunning = tasks.some(task => task.State !== 'Idle');
        if (reconciliationTaskRunning.current && !isRunning) {
            if (libraryRefreshTimer.current) clearTimeout(libraryRefreshTimer.current);
            libraryRefreshTimer.current = null;
            invalidateCatalogQueries();
        }
        reconciliationTaskRunning.current = isRunning;
    }, [invalidateCatalogQueries]);

    // An import that finished (P4.FU11, P4.FU12): its queue row turned `seeding`, or a pack episode's import `completed`. The
    // plugin completes an import only once Jellyfin can play the file and tells the clients itself at once (an early
    // LibraryChanged), but a client that missed that (a lost socket, a reload) reads its items again from the shared queue read.
    useEffect(() => {
        if (!api || !user?.Id) return;
        const queueHash = hashKey(['JellyfinMod', api.basePath, user.Id, 'Queue']);
        const finished = new Map<string, boolean>();
        return queryClient.getQueryCache().subscribe(event => {
            if (event.type !== 'updated' || event.action.type !== 'success' || event.query.queryHash !== queueHash) return;
            let done = false;
            // A row already finished in the first answer after a reload or a lost socket (P4.FU12) counts too, when it finished
            // lately: the page read its items before the import ended, and nothing else tells it.
            const lately = (updatedAt: string) => Date.now() - Date.parse(updatedAt) < 5 * 60 * 1000;
            const note = (id: string, now: boolean, updatedAt: string) => {
                if (now && (finished.get(id) === false || (finished.get(id) === undefined && lately(updatedAt)))) done = true;
                finished.set(id, now);
            };
            for (const row of (event.query.state.data as QueueList | undefined)?.items ?? []) {
                note(row.id, row.state === 'seeding', row.updatedAt);
                for (const episode of row.pack?.episodes ?? []) {
                    note(row.id + ':' + episode.episodeId, episode.importState === 'completed', row.updatedAt);
                }
            }
            if (done) invalidateCatalogQueries();
        });
    }, [api, invalidateCatalogQueries, queryClient, user?.Id]);

    useEffect(() => {
        Events.on(document, EventType.REFRESH_NEEDED, invalidateCatalogQueries);

        const unsubscribe = api ? [
            api.subscribe([OutboundWebSocketMessageType.UserDataChanged], onUserDataChanged),
            api.subscribe([OutboundWebSocketMessageType.LibraryChanged], onLibraryChanged),
            api.subscribe([OutboundWebSocketMessageType.ScheduledTasksInfo], onScheduledTasksChanged)
        ] : [];

        return () => {
            Events.off(document, EventType.REFRESH_NEEDED, invalidateCatalogQueries);
            unsubscribe.forEach(handler => {
                handler();
            });
            if (libraryRefreshTimer.current) clearTimeout(libraryRefreshTimer.current);
        };
    }, [api, invalidateCatalogQueries, onLibraryChanged, onScheduledTasksChanged, onUserDataChanged]);

    return null;
};

export default JellyfinModQueryClientEventHandler;
