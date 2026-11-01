import { useApi } from 'hooks/useApi';

import { usePluginHealth } from './useEntries';

/**
 * Whether the JellyfinMod settings area belongs in the user menu: administrators of a plugin that offers it (P7.S8),
 * and only inside the mod entry. The user menu is upstream's `AppUserMenu`, shared by both entries, but
 * `/catalog/settings` is a mod route; in the stock entry the item would lead to upstream's not-found page
 * (REVIEW-2026-09-24 S8-R1). `window.__jfmodBundle` is set by the mod entry's first statement and never by the stock one.
 */
export const useSettingsVisible = () => {
    const { user } = useApi();
    const health = usePluginHealth();
    return window.__jfmodBundle === true && !!user?.Policy?.IsAdministrator && health.data?.ok === true
        && health.data.capabilities.includes('settings.overview');
};

/**
 * Whether Ratings display belongs in the user menu (Phase 9): every signed-in user of a plugin that offers ratings, and only
 * inside the mod entry, for the same reason as the settings item.
 */
export const useRatingsPreferencesVisible = () => {
    const { user } = useApi();
    const health = usePluginHealth();
    return window.__jfmodBundle === true && !!user && health.data?.ok === true && health.data.capabilities.includes('ratings');
};

/**
 * Whether Trakt belongs in the user menu (Phase 14, D189): every signed-in person who is not an administrator (administrators
 * have Settings › Trakt), on a plugin with JellyfinMod's own Trakt client, inside the mod entry.
 */
export const useTraktPageVisible = () => {
    const { user } = useApi();
    const health = usePluginHealth();
    return window.__jfmodBundle === true && !!user && !user.Policy?.IsAdministrator && health.data?.ok === true
        && health.data.capabilities.includes('trakt.native');
};
