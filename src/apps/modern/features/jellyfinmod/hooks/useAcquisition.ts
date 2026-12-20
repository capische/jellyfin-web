import type { Api } from '@jellyfin/sdk/lib/api';
import { queryOptions, useQuery } from '@tanstack/react-query';

import { getPluginHealth } from '../api/modApi';
import { lastKnown } from '../utils/lastKnown';

/** The capability a plugin build advertises when it serves release search and held grabs (P4.A7). */
export const RELEASES_CAPABILITY = 'acquisition.releases';

/** Season and series pack search and grabs with fill, add and replace (season packs, 2026-10-08). */
export const PACKS_CAPABILITY = 'acquisition.packs';

const NO_CAPABILITIES: string[] = [];

/**
 * The capabilities this server's plugin advertises. An older plugin, a missing plugin or a failed health read
 * all answer an empty list, so every gated surface hides instead of breaking the page.
 */
export const usePluginCapabilities = (api: Api | undefined, enabled = true): string[] => {
    const health = usePluginHealthSummary(api, enabled);
    // A kept answer that this start's read could not confirm is not used (`dataUpdatedAt` is 0 until a read answers).
    const unconfirmed = health.isError && health.dataUpdatedAt === 0;
    return enabled && health.data && !unconfirmed ? health.data.capabilities : NO_CAPABILITIES;
};

type Health = Awaited<ReturnType<typeof getPluginHealth>>;

const keptHealth = (api: Api | undefined) => lastKnown<Health>('jfmod-health:' + (api?.basePath ?? ''));

export const pluginHealthQuery = (api: Api | undefined) => queryOptions({
    queryKey: ['JellyfinMod', api?.basePath, 'HealthCapabilities'],
    queryFn: async ({ signal }) => {
        try {
            const health = await getPluginHealth(api!, { signal });
            keptHealth(api).save(health);
            return health;
        } catch (error) {
            if (!signal.aborted) keptHealth(api).save(undefined);
            throw error;
        }
    },
    initialData: () => (api ? keptHealth(api).read() : undefined),
    initialDataUpdatedAt: 0,
    retry: false,
    staleTime: 5 * 60 * 1000
});

/**
 * The whole Health answer behind {@link usePluginCapabilities}, one shared read per server (P7.Q16 reads `traktInstalled`).
 * The last answer this browser had is drawn from at once and read again at the start (P1.FU23): every Download waits
 * on it, and without it a page drawn before the read answered had no cloud. A failed read forgets it.
 */
export const usePluginHealthSummary = (api: Api | undefined, enabled = true) => useQuery({ ...pluginHealthQuery(api), enabled: !!api && enabled });

/** Whether this server's plugin can search releases (administrators only). */
export const useAcquisitionAvailable = (api: Api | undefined, enabled: boolean) =>
    usePluginCapabilities(api, enabled).includes(RELEASES_CAPABILITY);
