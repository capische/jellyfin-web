import { useQuery } from '@tanstack/react-query';
import React, { type FC } from 'react';

import { useApi } from 'hooks/useApi';

import { usePluginHealth } from '../hooks/useEntries';
import { request } from '../settings/settingsApi';
import type { TraktMe } from '../settings/settingsSections';
import { traktMeKey } from '../settings/TraktSection';
import { useHomePart } from '../utils/homeHold';

const MINUTE = 60000;
const MINE = 'Your Trakt connection is lost. Reconnect to keep syncing your watches.';

/**
 * The Home notice while a Trakt sign-in needs reconnecting (Phase 14, D20 moved to the person): Trakt refused to renew the
 * person's sign-in, so nothing is sent or brought for that person until a reconnect. The person sees a notice with
 * Reconnect Trakt (to Settings › Trakt for an administrator, the user menu's Trakt page for everyone else). Only the person's
 * own account counts: nobody's Home shows anyone else's Trakt (D193). Nothing shows for a transient outage, which recovers by
 * itself. Drawn in the design system's Home notice (`noticex`).
 */
const TraktReconnectNotice: FC = () => {
    const { api, user } = useApi();
    const health = usePluginHealth();
    const enabled = !!api && !!user && health.data?.ok === true && health.data.capabilities.includes('trakt.native');
    // Read again every minute while Home is shown: a sign-in can fail while a TV sits on Home.
    const me = useQuery({
        queryKey: api ? traktMeKey(api) : ['JellyfinMod', 'TraktMe'],
        queryFn: () => request<TraktMe>(api!, 'GET', 'Trakt/Me'),
        enabled,
        retry: false,
        refetchInterval: MINUTE
    });
    // Home waits for its notices only for an administrator (ds.t22); anyone else gets the notice when it arrives.
    const admin = !!user?.Policy?.IsAdministrator;
    useHomePart('trakt', admin && (health.isPending || (enabled && me.isPending)));
    if (!enabled || me.data?.account?.state !== 'reconnect') return null;
    const page = admin ? '#/catalog/settings?section=trakt' : '#/catalog/trakt';
    return <div className='noticex' data-ds-notice='trakt' data-jfmod-trakt-notice='' role='status'>
        <span className='tx'>{MINE}</span>
        <a className='btn main focusable' href={page}>Reconnect Trakt</a>
    </div>;
};

export default TraktReconnectNotice;
