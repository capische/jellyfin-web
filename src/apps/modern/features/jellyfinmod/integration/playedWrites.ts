import type { BaseItemDto, UserItemDataDto } from '@jellyfin/sdk/lib/generated-client';
import type { Api } from '@jellyfin/sdk/lib/api';

import { queryClient } from 'utils/query/queryClient';

import { compactId } from './titleOpening';

/*
 * The user's watched state, progress and favourites, written into what the app holds. Apart from the title page's code
 * (`titlePreload.ts`), which the app's start would load with it (ip.43).
 */
export type Changed = Map<string, (own?: UserItemDataDto) => UserItemDataDto>;
export const withUserData = (item: BaseItemDto, changed: Changed) => {
    const change = changed.get(compactId(item.Id));
    return change ? { ...item, UserData: change(item.UserData) } : item;
};
/** The titles kept for their pages (`titlePreload.ts`), once that code is there. */
let held: ((changed: Changed) => void) | undefined;
export const onUserDataWritten = (write: typeof held) => {
    held = write;
};
/** Written into everything held of these titles: the kept ones, the series episodes and the episodes' files. This server's and this user's only. */
export const writeUserData = (api: Api, userId: string, changed: Changed) => {
    held?.(changed);
    const mine = ['JellyfinMod', api.basePath, userId];
    const lists = ['SeriesEpisodes', 'CoveredEpisodeFiles', 'TitleRow'].flatMap(surface => queryClient.getQueryCache().findAll({ queryKey: [...mine, surface] }));
    for (const query of lists) {
        const episodes = query.state.data as BaseItemDto[] | undefined;
        if (episodes?.some(episode => changed.has(compactId(episode.Id)))) queryClient.setQueryData(query.queryKey, episodes.map(episode => withUserData(episode, changed)));
    }
    for (const query of queryClient.getQueryCache().findAll({ queryKey: [...mine, 'EpisodeItem'],
        predicate: candidate => changed.has(compactId(String(candidate.queryKey[4]))) })) {
        const episode = query.state.data as BaseItemDto | undefined;
        if (episode) queryClient.setQueryData(query.queryKey, withUserData(episode, changed));
    }
};
/**
 * Where playback stopped, before the server has it: Back shows Home, and the title's page, with that position in the first frame (ip.37). The
 * server's own answer comes after it and is what stays. Returns whether there was a position to write.
 */
export const writePlayed = (api: Api, userId: string, item?: { Id?: string | null; RunTimeTicks?: number | null } | null, ticks?: number | null) => {
    if (!item?.Id || !item.RunTimeTicks || !ticks) return false;
    const id = compactId(item.Id);
    const changed: Changed = new Map([[id, before => ({ ...before, PlaybackPositionTicks: ticks, PlayedPercentage: 100 * ticks / item.RunTimeTicks!,
        LastPlayedDate: new Date().toISOString() } as UserItemDataDto)]]);
    writeUserData(api, userId, changed);
    // The row is newest first.
    for (const query of queryClient.getQueryCache().findAll({ queryKey: ['JellyfinMod', api.basePath, userId, 'ContinueWatching', 'Server'] })) {
        const row = query.state.data as BaseItemDto[] | undefined;
        const played = row?.find(entry => compactId(entry.Id) === id);
        if (row && played) queryClient.setQueryData(query.queryKey, [withUserData(played, changed), ...row.filter(entry => entry !== played)]);
    }
    return true;
};
