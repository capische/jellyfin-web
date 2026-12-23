import type { Api } from '@jellyfin/sdk/lib/api';

import { getDisplayPreferencesQuery } from 'hooks/api/useDisplayPreferences';
import { getUserViewsQuery } from 'hooks/api/useUserViews';
import type { ItemDto } from 'types/base/models/item-dto';
import { queryClient } from 'utils/query/queryClient';

import { itemRatingsKey } from '../components/NativeRatingsLine';
import { ratingsDefaultsKey } from '../hooks/useRatingsPreferences';
import { DISPLAY_PREFERENCES, type FirstScreen, firstScreen, nextUpCutoff } from './firstScreen';

/** The plugin's Continue Watching read (nr.t5): what the merged row and Home's hero are chosen from. */
export interface ContinueWatchingParams {
    resume: boolean;
    nextUp: boolean;
    nextUpDateCutoff: string;
    rewatching: boolean;
}

export const continueWatchingKey = (basePath: string | undefined, userId: string | undefined, params: ContinueWatchingParams) =>
    ['JellyfinMod', basePath, userId, 'ContinueWatching', 'Server', params];
export const startWatchingKey = (basePath: string | undefined, userId: string | undefined, libraryIds: string[]) =>
    ['JellyfinMod', basePath, userId, 'HomeRecent', 'Server', libraryIds];
/** Whether what the hero is chosen from is still being read (Continue Watching, or the newest title in its place). */
export const readingHero = (basePath: string, userId: string) =>
    ['ContinueWatching', 'HomeHero'].some(name => queryClient.isFetching({ queryKey: ['JellyfinMod', basePath, userId, name] }) > 0);
export const newReleasesKey = (basePath: string | undefined, userId: string | undefined) => ['JellyfinMod', basePath, userId, 'NewReleases'];

export const readContinueWatching = async (api: Api, params: ContinueWatchingParams, signal?: AbortSignal) =>
    (await api.axiosInstance.get<{ Items?: ItemDto[] }>(api.basePath + '/JellyfinMod/Home/ContinueWatching', {
        signal, params,
        headers: api.authorizationHeader ? { Authorization: api.authorizationHeader } : undefined
    })).data.Items ?? [];

/**
 * Puts the first screen's answer (`firstScreen.ts`) in the query cache under the keys its readers use, so each finds it fresh and does
 * not ask. The start-up's reads wait for the same answer, so it is here before Home mounts; the stored cache, restored about then,
 * never replaces what is newer. On the TV the hero chooses only from a fresh read (`HomeHero.tsx`): it draws the right one at once.
 */
export const fillHome = () => {
    if (!firstScreen) return;
    const { home, answers, askedAt } = firstScreen;
    const { basePath, userId } = home;
    const params = { resume: home.resume, nextUp: home.nextUp, nextUpDateCutoff: nextUpCutoff(home.maxDays), rewatching: home.rewatching };
    const fill = (parts?: FirstScreen) => {
        if (!parts) return;
        const entries: [readonly unknown[], unknown][] = [
            [getDisplayPreferencesQuery(undefined, { ...DISPLAY_PREFERENCES, userId }).queryKey, parts.displayPreferences],
            [getUserViewsQuery(undefined, { userId }).queryKey, parts.views],
            [continueWatchingKey(basePath, userId, params), parts.continueWatching?.Items],
            [startWatchingKey(basePath, userId, home.libraryIds), parts.startWatching?.Items],
            [newReleasesKey(basePath, userId), parts.newReleases],
            [ratingsDefaultsKey(basePath), parts.ratingsDefaults],
            [itemRatingsKey(basePath, userId, parts.ratings?.itemId ?? ''), parts.ratings?.answer]
        ];
        for (const [key, data] of entries) {
            // As old as its asking; an answer read since then stays.
            if (data && (queryClient.getQueryState(key)?.dataUpdatedAt ?? 0) < askedAt) queryClient.setQueryData(key, data, { updatedAt: askedAt });
        }
    };
    for (const answer of answers) void answer.then(fill);
};
