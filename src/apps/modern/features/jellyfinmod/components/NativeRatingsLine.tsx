import type { Api } from '@jellyfin/sdk/lib/api';
import { useQuery } from '@tanstack/react-query';
import React, { type FC } from 'react';

import { queryClient } from 'utils/query/queryClient';

import { getItemRatings } from '../api/ratingsApi';
import { RATINGS_CAPABILITY, RATINGS_STALE_MS } from '../constants/ratings';
import { QUEUE_POLL_MS } from '../constants/queue';
import { usePluginHealthSummary } from '../hooks/useAcquisition';
import { entryDetailQuery, entryIdQuery, prefetchNativeEntry } from '../hooks/useEntries';
import { loadPluginCapabilities, loadRatingsPreferences, useRatingsPreferences } from '../hooks/useRatingsPreferences';
import RatingsGroup from './RatingsGroup';
import type { ItemRatings } from '../types/ratings';
import type { RatingTitle } from '../utils/ratingLinks';
import { DesignEnvironment } from '../design/Root';

interface NativeRatingsLineProps {
    api: Api;
    userId: string;
    itemId: string;
    /** Only a movie or series has ratings. */
    type?: string | null;
    /** Undefined until its links' ids are known. */
    title?: RatingTitle;
}

/** The query key of a native item's ratings, so a manual refresh can ask for it again. */
export const itemRatingsKey = (basePath: string, userId: string, itemId: string) => ['JellyfinMod', basePath, userId, 'Ratings', itemId];

/**
 * The first answer is the title's own (`JellyfinMod/Title`, which holds its ratings), when its page or its card has asked for that: one
 * request for the page. Later ones, and Home's hero, ask for the ratings alone.
 */
const readRatings = async (api: Api, userId: string, itemId: string, signal: AbortSignal): Promise<ItemRatings> => {
    if (!queryClient.getQueryData(itemRatingsKey(api.basePath, userId, itemId)) && queryClient.getQueryState(entryIdQuery(api, userId, itemId).queryKey)) {
        const held = await prefetchNativeEntry(api, userId, itemId);
        if (held?.ratings) return { entryId: held.entry.id, ratings: held.ratings, fetching: held.ratingsFetching };
    }
    return getItemRatings(api, itemId, { signal });
};

/** The ratings the title's own answer already holds (`readTitleEntry`): the page draws them in its first frame, with no wait of any kind. */
const heldRatings = (api: Api, userId: string, itemId: string) => {
    const entryId = queryClient.getQueryData(entryIdQuery(api, userId, itemId).queryKey);
    const held = entryId ? queryClient.getQueryState(entryDetailQuery(api, userId, entryId).queryKey) : undefined;
    const { entry, ratings, ratingsFetching } = held?.data ?? {};
    return entry && ratings ? { answer: { entryId: entry.id, ratings, fetching: ratingsFetching } as ItemRatings, at: held?.dataUpdatedAt } : undefined;
};

/**
 * Loads a native page's ratings and the user's choice into the cache before the page mounts its line. Both loads run side
 * by side under one 3 s deadline (web review 2026-10-07 round 2: they were two 3 s waits one after the other).
 */
export const prefetchItemRatings = async (api: Api, userId: string, itemId: string) => {
    const ratings = (async () => {
        const health = await loadPluginCapabilities(api);
        if (!health.capabilities.includes(RATINGS_CAPABILITY)) return;
        await queryClient.fetchQuery({ queryKey: itemRatingsKey(api.basePath, userId, itemId),
            queryFn: ({ signal }) => readRatings(api, userId, itemId, signal), staleTime: RATINGS_STALE_MS, retry: false });
    })().catch(() => undefined);
    await Promise.race([Promise.all([loadRatingsPreferences(api, userId), ratings]), new Promise(resolve => setTimeout(resolve, 3000))]);
};

/**
 * The ratings of a movie or series (P9.R6; user decisions 10 and 13, 2026-10-08): a title page's facts line and Home's hero. It reserves
 * its space at once, and gives it back when there are none (not a movie or series, an older plugin, ratings off).
 */
const NativeRatingsLine: FC<NativeRatingsLineProps> = ({ api, userId, itemId, type, title }) => {
    const health = usePluginHealthSummary(api);
    const supported = !!health.data?.capabilities.includes(RATINGS_CAPABILITY);
    const preferences = useRatingsPreferences(api);
    const ratings = useQuery({
        queryKey: itemRatingsKey(api.basePath, userId, itemId),
        queryFn: ({ signal }) => readRatings(api, userId, itemId, signal),
        initialData: () => heldRatings(api, userId, itemId)?.answer,
        initialDataUpdatedAt: () => heldRatings(api, userId, itemId)?.at,
        enabled: supported && preferences.enabled,
        retry: false,
        staleTime: RATINGS_STALE_MS,
        // New values (a refresh, the daily task) reach an open page within a minute; while the plugin is fetching the title's,
        // every 3 s, as the queue (ds.t16).
        refetchInterval: query => (query.state.data?.fetching ? QUEUE_POLL_MS : RATINGS_STALE_MS)
    });
    const typeKnown = type !== undefined;
    let wanted: boolean | undefined;
    // Only movies and series have the plugin's ratings: a season's, an episode's or a person's row keeps Jellyfin's own star and
    // settles as soon as its type is known (Codex Astra's performance review, A1).
    if ((typeKnown && !['Movie', 'Series'].includes(type ?? '')) || health.isError || (health.isSuccess && !supported)
        || (preferences.loaded && !preferences.enabled)) wanted = false;
    else if (typeKnown && supported && preferences.loaded) wanted = true;
    // A failed minute's read keeps the last answer (react-query keeps its data): only a first answer that failed is "none".
    const ready = wanted === true && (ratings.data !== undefined || ratings.isError);
    return <DesignEnvironment><RatingsGroup ratings={ratings.data?.ratings ?? (ratings.isError ? [] : undefined)} sources={preferences.sources} ready={ready}
        title={title} wanted={wanted} fetching={!!ratings.data?.fetching} /></DesignEnvironment>;
};

export default NativeRatingsLine;
