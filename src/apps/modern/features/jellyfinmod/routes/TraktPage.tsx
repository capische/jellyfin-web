import { useQuery } from '@tanstack/react-query';
import React, { type FC, useCallback } from 'react';

import Page from 'components/Page';
import { useApi } from 'hooks/useApi';

import { request } from '../settings/settingsApi';
import type { SettingsData, TraktMe } from '../settings/settingsSections';
import { traktMeKey, traktMePoll, TraktSection } from '../settings/TraktSection';

import '../settings/settings.scss';

/**
 * Trakt for every signed-in person who is not an administrator (Phase 14, D189): the user menu's Trakt item opens this page,
 * the same section the administrator sees in Settings › Trakt, in personal form (no stock-plugin row, no other people).
 */
const TraktPage: FC = () => {
    const { api } = useApi();
    const status = useQuery({
        queryKey: api ? traktMeKey(api) : ['JellyfinMod', 'TraktMe'],
        queryFn: () => request<TraktMe>(api!, 'GET', 'Trakt/Me'),
        enabled: !!api,
        retry: false,
        refetchInterval: traktMePoll
    });
    const { refetch } = status;
    const reload = useCallback(() => refetch(), [refetch]);
    const noop = useCallback(() => undefined, []);
    let content: React.ReactNode = <p className='jfmod-lead'>Loading…</p>;
    if (status.isError) {
        content = <p className='jfmod-lead'>Trakt is not available on this server.</p>;
    } else if (api && status.data) {
        content = <TraktSection api={api} data={{ traktMe: status.data } as unknown as SettingsData} reload={reload} onGo={noop} eyebrow='Your account' />;
    }
    return (
        <Page id='jfmodTraktPage' title='Trakt' className='mainAnimatedPage libraryPage noSecondaryNavPage'>
            <div className='padded-left padded-right padded-top padded-bottom-page jfmod-settings jfmod-traktPage'>
                {content}
            </div>
        </Page>
    );
};

export default TraktPage;
