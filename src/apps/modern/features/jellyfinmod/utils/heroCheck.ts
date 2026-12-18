import type { Api } from '@jellyfin/sdk/lib/api';
import { BaseItemKind } from '@jellyfin/sdk/lib/generated-client/models/base-item-kind';

import layoutManager from 'components/layoutManager';
import { ServerConnections } from 'lib/jellyfin-apiclient';
import type { ItemDto } from 'types/base/models/item-dto';
import { toIsoDateOnlyString } from 'utils/date';
import { queryClient } from 'utils/query/queryClient';

import { getItemRatings, getRatingsDefaults } from '../api/ratingsApi';
import { itemRatingsKey } from '../components/NativeRatingsLine';
import { RATINGS_STALE_MS } from '../constants/ratings';
import { ratingsDefaultsKey } from '../hooks/useRatingsPreferences';
import { lastKnown } from './lastKnown';

/** The plugin's Continue Watching read (nr.t5): what the merged row and Home's hero are chosen from. */
export interface ContinueWatchingParams {
    resume: boolean;
    nextUp: boolean;
    nextUpDateCutoff: string;
    rewatching: boolean;
}

export const continueWatchingKey = (basePath: string | undefined, userId: string | undefined, params: ContinueWatchingParams) =>
    ['JellyfinMod', basePath, userId, 'ContinueWatching', 'Server', params];

export const readContinueWatching = async (api: Api, params: ContinueWatchingParams, signal?: AbortSignal) =>
    (await api.axiosInstance.get<{ Items?: ItemDto[] }>(api.basePath + '/JellyfinMod/Home/ContinueWatching', {
        signal, params,
        headers: api.authorizationHeader ? { Authorization: api.authorizationHeader } : undefined
    })).data.Items ?? [];

/** The day before which a series no longer counts as in progress, from the user's "Max days in Next Up". */
export const nextUpCutoff = (maxDays: number) => {
    const oldest = new Date();
    oldest.setDate(oldest.getDate() - maxDays);
    return toIsoDateOnlyString(oldest);
};

interface HeroRead {
    basePath: string;
    userId: string;
    params: ContinueWatchingParams;
    maxDays: number;
}

const memory = lastKnown<HeroRead>('jfmod-heroRead');

/** How long the check waits for the app to sign its server in, and how often it looks. */
const SIGN_IN_WAIT_MS = 5000;
const SIGN_IN_POLL_MS = 50;

/** Remembers how the hero's first read was last asked, for the next cold start's check. */
export const rememberHeroRead = (read: HeroRead) => {
    const kept = memory.read();
    if (!kept || JSON.stringify(kept) !== JSON.stringify(read)) memory.save(read);
};

/**
 * Home's hero on the TV when the app starts (ip.6; the user, 2026-12-17: "remember last hero, but add a check if it's changed
 * ... it waits for the right one"). The query cache is dropped on every new build and after 24 h, and a kept one may be a day
 * old, so the hero used to wait for Home to mount before its first read began, or was drawn from an old row and then replaced.
 * What is remembered is how the hero was last read (the user, the server and Continue Watching's parameters), and the check is
 * that same read, asked once the app has restored its cache and signed its server in, before Home mounts, unless the cache
 * holds it fresh. The hero chooses only from a settled read (`HomeHero.tsx`), so Home draws at mount the last hero when nothing
 * changed and the new one when something was watched elsewhere, never one and then the other; when the check has not answered by
 * then, the hero waits for it. The ratings defaults are read beside it, so the hero knows at once whether it has a ratings line,
 * and a movie at the head of the row has its values read as soon as the row answers.
 */
export const checkHero = (waited = 0) => {
    try {
        const kept = memory.read();
        if (!kept || !layoutManager.tv) return;
        // The app signs its server in from the stored credentials a moment after the cache is restored: the check waits for it.
        const apiClient = ServerConnections.currentApiClient();
        const userId = apiClient?.getCurrentUserId();
        if (!apiClient || !userId) {
            if (waited < SIGN_IN_WAIT_MS) setTimeout(() => checkHero(waited + SIGN_IN_POLL_MS), SIGN_IN_POLL_MS);
            return;
        }
        if (userId !== kept.userId) return;
        const api: Api | undefined = ServerConnections.getApi(apiClient.serverId());
        if (!api || api.basePath !== kept.basePath) return;
        const params = { ...kept.params, nextUpDateCutoff: nextUpCutoff(kept.maxDays) };
        const key = continueWatchingKey(api.basePath, kept.userId, params);
        // Asked again unless what the cache holds is fresh (the client's minute): a stored row may be a day old.
        const read = queryClient.query({ queryKey: key, queryFn: ({ signal }) => readContinueWatching(api, params, signal), retry: false });
        const defaults = queryClient.query({ queryKey: ratingsDefaultsKey(api.basePath), queryFn: ({ signal }) => getRatingsDefaults(api, { signal }),
            staleTime: RATINGS_STALE_MS, retry: false });
        // A movie at the head of the row is the hero (an episode has no ratings line): its values are read too, so its pill is full at once.
        Promise.all([read, defaults]).then(([items, ratings]) => {
            const first = items.find(item => item.Type === BaseItemKind.Movie || item.Type === BaseItemKind.Episode);
            if (!ratings.enabled || first?.Type !== BaseItemKind.Movie || !first.Id) return;
            queryClient.query({ queryKey: itemRatingsKey(api.basePath, kept.userId, first.Id), queryFn: ({ signal }) => getItemRatings(api, first.Id!, { signal }),
                staleTime: RATINGS_STALE_MS, retry: false }).catch(() => undefined);
        }).catch(() => undefined);
    } catch (error) {
        console.warn('[JellyfinMod] The hero check could not start', error);
    }
};
