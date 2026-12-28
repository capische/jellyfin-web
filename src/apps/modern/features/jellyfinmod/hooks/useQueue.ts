import type { Api } from '@jellyfin/sdk';
import { OutboundWebSocketMessageType } from '@jellyfin/sdk/lib/websocket';
import { type Query, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

import { useApi } from 'hooks/useApi';

import { getQueue } from '../api/modApi';
import { type BatchEpisode, packProblem, QUEUE_CAPABILITY, QUEUE_POLL_MS, QUEUE_PUSH_CAPABILITY, reasonMessage } from '../constants/queue';
import type { QueueList, QueueRow, QueueState } from '../types/queue';
import { usePluginHealth } from './useEntries';

/** 403 `queue_admin_only`: the administrator keeps the queue private. Not an error to retry or spin on. */
export const isQueueAdminOnly = (error: unknown): boolean =>
    (error as { response?: { status?: number } } | null)?.response?.status === 403;

/**
 * Whether this server's plugin serves the queue. `known` is false until Health has answered; an absent or older
 * plugin, or a failed Health read, is known and unavailable, so callers render the UX §14 message, never a spinner.
 */
export const useQueueCapability = () => {
    const health = usePluginHealth();
    const available = health.data?.ok === true && health.data.capabilities.includes(QUEUE_CAPABILITY);
    return {
        available,
        known: health.isSuccess || health.isError,
        pluginMissing: health.isError || health.data?.ok === false
    };
};

const QUEUE_SLOW_POLL_MS = 60 * 1000;
/** Cards and rows that show a download refresh it every 5 s, as the picker's added row does (P4.FU1). */
const QUEUE_CARDS_POLL_MS = 5000;
const intervalOf = (poll: true | 'slow' | 'cards') => {
    if (poll === 'slow') return QUEUE_SLOW_POLL_MS;
    return poll === 'cards' ? QUEUE_CARDS_POLL_MS : QUEUE_POLL_MS;
};

interface UseQueueOptions {
    enabled: boolean;
    /**
     * `true` polls every 3 s while the consumer is mounted (UX §10); `'slow'` once a minute, for a held episode's page that
     * only watches for a pack starting on it (season packs, 2026-10-08); `'cards'` every 5 s, while a card or row on the page
     * shows a download (P4.FU1); react-query pauses each while the tab is hidden.
     */
    poll: boolean | 'slow' | 'cards';
}

/**
 * The queue keys whose last answer that was not another error was 403 (Codex re-reviews of the upgrade status): the rows read
 * before stay hidden until a read succeeds, even when a later read fails another way (a 500 replaces the 403 as the query's error
 * and would bring the cached rows back). Set on the 403 and cleared on the success itself, never by comparing times. Before any
 * denial, a failed read keeps showing the last rows as before.
 */
const denied = new Set<string>();

type PushSocket = { socketStatus?: number | string; onStatusChange?: (listener: (status: number | string) => void) => () => void };
/** The SDK socket `api.subscribe` uses; the SDK keeps it private, so it is read from there (as `useEntryFallbackPoll` does). */
const pushSocket = (api: Api | undefined) => (api as unknown as { webSocket?: PushSocket } | undefined)?.webSocket;
const socketOpen = (api: Api | undefined) => pushSocket(api)?.socketStatus === WebSocket.OPEN;

/** The value a plugin pushes for a user whose queue is private (`queue_admin_only`). */
const PRIVATE_QUEUE = 'private';
/** What a private push leaves as the query's error: the 403 a read would answer (`isQueueAdminOnly`). */
const PRIVATE_ANSWER = Object.assign(new Error('queue_admin_only'), { response: { status: 403 } });

/**
 * The queue keys whose rows are current while the socket is open (P5.FU12): a read that began with the socket open answered, or a
 * push came. Until then consumers keep polling, so a change made before the socket opened, or a first read that failed, is not
 * missed (Codex Astra review of the web, P2 6). Cleared whenever the socket opens or closes, a read fails or the queue turns private.
 */
const synced = new Set<string>();

/** The queue on screen is what the plugin last pushed or answered: there is nothing newer to ask for (ip.43). */
export const queueIsCurrent = (api: Api | undefined, userId: string | undefined) =>
    socketOpen(api) && synced.has(JSON.stringify(['JellyfinMod', api?.basePath, userId, 'Queue']));

/** The rows of a pushed queue, or null for a value that is not one (an invalidation, a newer plugin's word): that is read again. */
const pushedRows = (pushed: string): QueueList | null => {
    try {
        const list = JSON.parse(pushed) as QueueList | null;
        return Array.isArray(list?.items) ? list : null;
    } catch {
        return null;
    }
};

/**
 * Takes the queue the plugin pushes over Jellyfin's socket (P5.FU12; the user, 2026-12-20: "push queue updates over the websocket
 * instead of polling"): each `RefreshProgress` message that carries `JellyfinModQueue` holds this user's whole queue, the rows
 * `GET /JellyfinMod/Queue` would answer, and is sent only when they changed. A read still on its way when a push comes began
 * before it, so it is cancelled: its older answer would put back what the push changed (Codex Astra review of the web, P2 5).
 * While the socket is open and the queue is current no consumer polls (`useQueue`); every time the socket opens or closes the
 * queue is read again. Mounted once, by the mod's event handler.
 */
export const useQueuePush = () => {
    const queryClient = useQueryClient();
    const { api, user } = useApi();

    useEffect(() => {
        if (!api || !user?.Id) return;
        const queryKey = ['JellyfinMod', api.basePath, user.Id, 'Queue'];
        const key = JSON.stringify(queryKey);
        const unsubscribe = api.subscribe([OutboundWebSocketMessageType.RefreshProgress], ({ Data }) => {
            const pushed = Data?.JellyfinModQueue;
            if (!pushed) return;
            // Cancelling puts the query back as it was before that read (synchronously), so the push below lands on top.
            void queryClient.cancelQueries({ queryKey, exact: true });
            if (pushed === PRIVATE_QUEUE) {
                // A denial at once, as a 403 would be (Codex Astra review of the web, P1 3): every consumer draws again without the
                // rows, polling stops, and they come back only with rows pushed or read after this (`denied` keeps them hidden
                // through a later 500 or no answer). Nothing is read: the plugin pushes the rows if the queue is shared again.
                denied.add(key);
                synced.delete(key);
                queryClient.getQueryCache().find({ queryKey, exact: true })?.setState({
                    status: 'error', error: PRIVATE_ANSWER, errorUpdatedAt: Date.now(), fetchStatus: 'idle'
                });
                return;
            }
            const list = pushedRows(pushed);
            if (!list) {
                void queryClient.invalidateQueries({ queryKey, exact: true });
                return;
            }
            denied.delete(key);
            synced.add(key);
            queryClient.setQueryData<QueueList>(queryKey, list);
        });
        // Opened or closed, the queue is read again: a close turns polling back on, an open (the first too) catches up on what
        // happened before it, and polling stops once that read has answered.
        let open = socketOpen(api);
        const stopListening = pushSocket(api)?.onStatusChange?.(status => {
            const now = status === WebSocket.OPEN;
            if (now === open) return;
            open = now;
            synced.delete(key);
            void queryClient.invalidateQueries({ queryKey, exact: true });
        });
        return () => {
            unsubscribe();
            stopListening?.();
        };
    }, [api, queryClient, user?.Id]);
};

/**
 * The queue, shared by the route, the user menu probe and every in-flight mark through one query key, so any
 * number of consumers cost one request per tick. Previous rows stay while a poll is in flight, so the list is
 * never unmounted by a poll (UX §13).
 */
export const useQueue = ({ enabled, poll }: UseQueueOptions) => {
    const { api, user } = useApi();
    const queryKey = ['JellyfinMod', api?.basePath, user?.Id, 'Queue'];
    const key = JSON.stringify(queryKey);
    const health = usePluginHealth();
    // A plugin that pushes the queue sends every change while the socket is open; an older plugin, or a closed socket, is polled.
    const pushed = health.data?.ok === true && health.data.capabilities.includes(QUEUE_PUSH_CAPABILITY);
    const query = useQuery({
        queryKey,
        queryFn: ({ signal }) => {
            // Begun with the socket open: its answer is current, since a push or a reopening after it cancels or repeats it.
            const live = socketOpen(api);
            return getQueue(api!, {}, { signal }).then(list => {
                denied.delete(key);
                if (live && socketOpen(api)) synced.add(key);
                return list;
            }, (error: unknown) => {
                if (isQueueAdminOnly(error)) denied.add(key);
                // A failed read is tried again: polling goes on until one answers or a push comes.
                else synced.delete(key);
                throw error;
            });
        },
        enabled: enabled && !!api && !!user?.Id,
        placeholderData: previous => previous,
        retry: false,
        // A probe (menu item, View queue links) reuses whatever the last read said for a minute.
        staleTime: poll === true ? 0 : QUEUE_SLOW_POLL_MS,
        refetchOnWindowFocus: poll === true,
        // A private queue answers 403 until an administrator changes the setting; asking every 3 s changes nothing.
        refetchInterval: (current: Query<QueueList>) => (!poll || isQueueAdminOnly(current.state.error)
            || (pushed && socketOpen(api) && synced.has(key)) ? false : intervalOf(poll)),
        // A queue that answered 403 is not asked again on every page that mounts a probe; polling consumers still recover.
        retryOnMount: false
    });
    // A queue made private since the last read answers 403; what was read before is not shown any more, until a read succeeds
    // again (Codex review of the upgrade status, P2 4, and its re-review, P2 3).
    const adminOnly = isQueueAdminOnly(query.error) || denied.has(key);
    // Read through, never spread: a spread reads every field of the answer, so each caller was drawn again whenever the queue
    // was read, and every card on Home asks (`useQueueVisible`; the hidden Home redrew at a title's press, ip.14).
    return new Proxy(query, {
        get: (target, prop) => {
            if (prop === 'adminOnly') return adminOnly;
            if (prop === 'data') return adminOnly ? undefined : target.data;
            return Reflect.get(target, prop);
        }
    }) as typeof query & { adminOnly: boolean };
};

const IMPORT_FINISHED = new Set(['seeding']);
/** A pack episode's import that is over: it no longer stands for that episode's current work. */
const EPISODE_IMPORT_OVER = new Set(['completed', 'done', 'cancelled', 'failed', 'refused']);

const ownEpisode = (row: QueueRow, episodeId: string | null | undefined) => row.pack?.episodes.find(item => item.episodeId === episodeId);

/** The pack row still holds this episode: the torrent is not finished and the episode's own import is not over. */
export const packHolds = (row: QueueRow, episodeId: string | null | undefined) => {
    const own = ownEpisode(row, episodeId);
    return !!own && !IMPORT_FINISHED.has(row.state) && (own.importState === null || !EPISODE_IMPORT_OVER.has(own.importState));
};

/** A pack episode's import past `waiting`, as the queue words a row in that state. */
const EPISODE_IMPORTING: Record<string, QueueState> = { identifying: 'identifying', linking: 'linking', linked: 'linking', scanning: 'scanning' };

/**
 * One episode's view of a pack's row (P4.FU5): the row with the episode's own file instead of the whole torrent. Not started
 * reads as queued, a finished file not imported yet (or one being imported) as importing, a blocked, failed or skipped episode
 * as failed with its own reason, and its time left is its remaining bytes at the pack's current rate. An episode whose import is
 * over reads as seeding, which shows no download. A client that cannot be read keeps the pack's last value, and a plugin that
 * does not send each episode's progress keeps the pack's row.
 */
export const packEpisodeView = (row: QueueRow, episodeId: string | null | undefined): QueueRow => {
    const own = ownEpisode(row, episodeId);
    if (!own) return row;
    // An `add` or `replace` pack brings an episode that held a file a new version, one without a file its first (D12).
    const newVersion = !!own.held && !!row.pack && row.pack.mode !== 'fill';
    if (own.progress === undefined || row.state === 'unknown') return { ...row, newVersion };
    const sizeBytes = own.sizeBytes ?? null;
    const view = (state: QueueState, progress: number | null, etaSeconds: number | null = null): QueueRow => ({
        ...row, state, progress, etaSeconds, sizeBytes, newVersion,
        downloadedBytes: sizeBytes !== null && progress !== null ? Math.round(sizeBytes * progress) : null
    });
    if (packProblem(own.importState, own.reason)) {
        // A failure shows at its last value; a skipped episode has none of its own, so at the pack's.
        return { ...view(own.importState === 'blocked' ? 'blocked' : 'failed', own.progress ?? row.progress), reason: own.reason,
            message: reasonMessage(own.reason) };
    }
    if (own.importState && EPISODE_IMPORT_OVER.has(own.importState)) return view('seeding', 1);
    if (own.importState && EPISODE_IMPORTING[own.importState]) return view(EPISODE_IMPORTING[own.importState], 1);
    const progress = own.progress;
    if (progress === null || progress <= 0) return view('queued', progress);
    if (progress >= 1) return view('identifying', 1);
    if (row.state === 'stalled') return view('stalled', progress);
    const rate = row.downloadRateBytes ?? 0;
    return view('downloading', progress, sizeBytes !== null && rate > 0 ? Math.ceil(sizeBytes * (1 - progress) / rate) : null);
};

/** The pack row is moving this episode along: it holds it and the episode's import is not blocked. */
const packWorksOn = (row: QueueRow, episodeId: string | null | undefined) =>
    packHolds(row, episodeId) && ownEpisode(row, episodeId)?.importState !== 'blocked';

/** 2 = current work for the target, 1 = needs attention, 0 = history. */
const rank = (row: QueueRow, episodeId: string | null | undefined) => {
    if (row.pack) {
        if (packWorksOn(row, episodeId)) return 2;
        const own = ownEpisode(row, episodeId);
        return own?.importState === 'failed' || own?.importState === 'blocked' ? 1 : 0;
    }
    if (row.state === 'failed' || row.state === 'blocked') return 1;
    return IMPORT_FINISHED.has(row.state) ? 0 : 2;
};

/**
 * The current row for one movie entry (`episodeId` null) or one episode (or a pack that claimed the episode) among the queue's
 * rows. Current work wins over a row needing attention, which wins over history; the newest first within each, so an older
 * pack's failure never hides an episode's current download (season packs, 2026-10-08).
 */
export const currentRowFor = (items: QueueRow[], entryId: string, episodeId: string | null | undefined): QueueRow | undefined => {
    // A pack is one row with no episode of its own; it stands for every episode it claimed.
    const rows = items.filter(row => row.entry?.id === entryId
        && (episodeId ? row.episode?.id === episodeId || !!row.pack?.episodes.some(episode => episode.episodeId === episodeId) :
            !row.episode && !row.pack));
    return [...rows].sort((a, b) => rank(b, episodeId) - rank(a, episodeId) || Date.parse(b.updatedAt) - Date.parse(a.updatedAt))[0];
};

const IMPORT_DONE = new Set(['completed', 'done']);

/**
 * One movie's (`episodeId` null) or one episode's newest row when it says the file is in the library: a finished import, or a
 * pack whose own import of the episode is done (P4.FU10); undefined otherwise. A newer failure or download wins, as in
 * `currentRowFor`.
 */
export const finishedRow = (items: QueueRow[], entryId: string, episodeId: string | null): QueueRow | undefined => {
    const row = currentRowFor(items, entryId, episodeId);
    if (!row) return undefined;
    const done = row.pack ? IMPORT_DONE.has(ownEpisode(row, episodeId)?.importState ?? '') : row.state === 'seeding';
    return done ? row : undefined;
};

/**
 * The live row for one movie entry or one episode, for marks and detail lines that show `grabbed` or `downloading`. Reading
 * the queue keeps the detail line and the queue row on the same value within one poll (P5.I3). `poll` `'slow'` reads the
 * queue once a minute, for a page that only watches whether a pack starts on a held episode.
 */
export const useQueueRowFor = (entryId: string | undefined, episodeId: string | null | undefined, active: boolean,
    poll: boolean | 'slow' = true):
    QueueRow | undefined => {
    const capability = useQueueCapability();
    const queue = useQueue({ enabled: active && capability.available && !!entryId, poll });
    if (!active || !capability.available || !entryId) return undefined;
    return currentRowFor(queue.data?.items ?? [], entryId, episodeId);
};

/**
 * Whether to offer a way into the queue (the user menu item, **View queue** links): the plugin serves it and the
 * caller may read it. Administrators always may; an ordinary user only when a probe of the queue did not answer 403.
 */
export const useQueueVisible = (wanted = true) => {
    const { user } = useApi();
    const capability = useQueueCapability();
    const isAdmin = !!user?.Policy?.IsAdministrator;
    const probe = useQueue({ enabled: wanted && capability.available && !isAdmin, poll: false });
    if (!wanted || !capability.available) return false;
    if (isAdmin) return true;
    return !probe.adminOnly && (probe.isSuccess || probe.isError);
};

/**
 * Every episode of the season (or, `season` null, of the series) a queue row names (a pack's once each), as its season, its own
 * view and the row it comes from.
 */
export const batchEpisodes = (items: QueueRow[], entryId: string, season: number | null): BatchEpisode[] => {
    const places = new Map<string, { season: number; number: number }>();
    for (const row of items) {
        if (row.entry?.id !== entryId) continue;
        const named = [...(row.episode ? [{ id: row.episode.id, season: row.episode.seasonNumber, number: row.episode.episodeNumber }] : []),
            ...(row.pack?.episodes ?? []).map(episode => ({ id: episode.episodeId, season: episode.seasonNumber, number: episode.episodeNumber }))];
        for (const episode of named) {
            if (season === null || episode.season === season) places.set(episode.id, { season: episode.season, number: episode.number });
        }
    }
    return Array.from(places).flatMap(([id, place]) => {
        const row = currentRowFor(items, entryId, id);
        return row ? [{ ...place, row, view: row.pack ? packEpisodeView(row, id) : row }] : [];
    });
};
