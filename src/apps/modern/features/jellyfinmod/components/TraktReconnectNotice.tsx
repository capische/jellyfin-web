import { useQuery } from '@tanstack/react-query';
import React, { type FC } from 'react';

import { useApi } from 'hooks/useApi';

import { usePluginHealth } from '../hooks/useEntries';
import { request } from '../settings/settingsApi';
import type { TraktExport } from '../settings/settingsSections';
import { TRAKT_PLUGIN_PAGE, TRAKT_POLL_MS, traktExportKey } from '../settings/TraktSection';
import { useHomePart } from '../utils/homeHold';
import type { TraktMe, TraktPerson } from '../settings/settingsSections';
import { traktMeKey } from '../settings/TraktSection';

// The notice is drawn with the settings vocabulary (notice, buttons), like the setup banner.
import '../settings/settings.scss';
import './traktNotice.scss';

const MINUTE = 60000;
const MINE = 'Trakt stopped receiving your watches: your Trakt sign-in expired and could not be renewed. Watches are kept and sent after you reconnect.';

/** Who else needs to reconnect, for an administrator's Home (copy about one person says "his/her"). */
const othersSentence = (others: string[]) => {
    if (!others.length) return '';
    const who = others.join(', ');
    if (others.length === 1) return `Trakt stopped receiving watches from ${who}: his/her sign-in expired. ${who} reconnects from Trakt in his/her own user menu.`;
    return `Trakt stopped receiving watches from ${who}: their sign-ins expired. Each reconnects from Trakt in his/her own user menu.`;
};

/**
 * The Home notice while a Trakt sign-in needs reconnecting (Phase 14, D20 moved to the person): Trakt refused to renew the
 * person's sign-in, so nothing is sent or brought for him/her until he/she connects again. The person sees his/her own with
 * Reconnect Trakt (to Settings › Trakt for an administrator, the user menu's Trakt page for everyone else); an administrator's
 * Home also names anyone else who needs it. Nothing shows for a transient outage, which recovers by itself.
 */
const TraktReconnectNotice: FC = () => {
    const { api, user } = useApi();
    const health = usePluginHealth();
    const enabled = !!api && !!user && health.data?.ok === true && health.data.capabilities.includes('trakt.native');
    const admin = !!user?.Policy?.IsAdministrator;
    // Read again every minute while Home is shown: a sign-in can fail while a TV sits on Home.
    const me = useQuery({
        queryKey: api ? traktMeKey(api) : ['JellyfinMod', 'TraktMe'],
        queryFn: () => request<TraktMe>(api!, 'GET', 'Trakt/Me'),
        enabled,
        retry: false,
        refetchInterval: MINUTE
    });
    // Anyone but an administrator never sees it: Home need not wait for it (Codex Astra's performance review, A3).
    const notAdmin = !!user && !user.Policy?.IsAdministrator;
    useHomePart('trakt', !notAdmin && (health.isPending || (enabled && status.isPending)));
    const names = status.data?.installed ? status.data.users.filter(entry => entry.state === 'reconnect').map(entry => entry.name) : [];
    if (!enabled || !names.length) return null;
    return <div className='noticex' data-ds-notice='trakt' role='status'>
        <span className='tx'>Trakt stopped receiving watches from {names.join(', ')}: its sign-in expired and could not be renewed. Watches are kept and sent after you reconnect.</span>
        <a className='btn main focusable' href={TRAKT_PLUGIN_PAGE}>Reconnect Trakt</a>
        <a className='btn focusable' href='#/catalog/settings?section=trakt'>Trakt Settings</a>
    </div>;
    const people = useQuery({
        queryKey: api ? [...traktMeKey(api), 'Accounts'] : ['JellyfinMod', 'TraktAccounts'],
        queryFn: () => request<TraktPerson[]>(api!, 'GET', 'Trakt/Accounts'),
        enabled: enabled && admin,
        retry: false,
        staleTime: 0,
        refetchOnMount: 'always',
        refetchInterval: MINUTE
    });
    if (!enabled || !me.data) return null;
    const mine = me.data.account?.state === 'reconnect';
    const others = (people.data ?? []).filter(person => person.state === 'reconnect' && person.name !== me.data.viewerName).map(person => person.name);
    if (!mine && !others.length) return null;
    const page = admin ? '#/catalog/settings?section=trakt' : '#/catalog/trakt';
    const text = [mine ? MINE : '', othersSentence(others)].filter(Boolean).join(' ');
    return (
        <div className='jfmod-settings padded-left padded-right jfmod-traktNotice'>
            <div className='jfmod-notice jfmod-notice-warn jfmod-setupBanner' role='status' data-jfmod-trakt-notice=''>
                <i aria-hidden='true' />
                <span className='jfmod-notice-text'>{text}</span>
                <span className='jfmod-notice-action'>
                    {mine && <Button variant='contained' href={page}>Reconnect Trakt</Button>}
                    {!mine && <Button variant='contained' color='inherit' href={page}>Details</Button>}
                </span>
            </div>
        </div>
    );
};

export default TraktReconnectNotice;
