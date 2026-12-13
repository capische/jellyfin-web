import type { Api } from '@jellyfin/sdk/lib/api';
import { CollectionType } from '@jellyfin/sdk/lib/generated-client/models/collection-type';
import React, { type FC, type MouseEvent, useCallback, useEffect, useRef, useState } from 'react';
import actionsheet from 'components/actionSheet/actionSheet';
import focusManager from 'components/focusManager';
import layoutManager from 'components/layoutManager';
import loading from 'components/loading/loading';
import toast from 'components/toast/toast';
import { useUserViews } from 'hooks/api/useUserViews';
import { createEntry, getEntry, type DiscoverTitle } from '../api/modApi';
import { invalidateCatalog } from '../integration/invalidateCatalog';
import type { Entry, TmdbMetadata } from '../types/entry';
import { getEntryPath } from '../utils/entryLinks';
import type { FocusOwnership } from '../utils/focusOwnership';
import { rememberLibraryAddition } from './LibraryUndo';
import { BrowsePage } from '../design/BrowsePage';
import { Icon } from '../design/Icon';

export interface TmdbDetailsProps {
    api: Api;
    data: DiscoverTitle;
    view: HTMLElement;
    serverId: string;
    userId: string;
    isAdmin: boolean;
    season?: number;
    episode?: number;
    focusOwnership?: FocusOwnership;
}

/** The Jellyfin item that stands for an entry: its file's, or the placeholder Jellyfin holds while it has none (P1.FU26). */
const titleItemOf = (entry: Entry) => entry.jellyfinItemId || entry.placeholderItemId || undefined;
const ITEM_POLL_MS = 382;
const ITEM_WAIT_MS = 15000;

/**
 * After an Add the TMDB page stays, its button busy and the spinner up, until Jellyfin has the title's item, and then the item's
 * own page opens (TVR28, the user 2026-12-13; spinner.md). Before, the page was replaced at once, so the viewer saw the file-less
 * entry page, a blank and then the series page while the server built its placeholders (about 2.6 s on alpha, 4.9 s on the Pi).
 * The read is repeated every φ⁻² s while the address is still the one the Add was pressed on; after 15 s the entry page opens as
 * before. Undefined when the viewer has left or the wait ran out.
 */
const waitForTitleItem = async (api: Api, entry: Entry, openedAt: string) => {
    const until = Date.now() + ITEM_WAIT_MS;
    let item = titleItemOf(entry);
    while (!item && window.location.hash === openedAt && Date.now() < until) {
        await new Promise(resolve => setTimeout(resolve, ITEM_POLL_MS));
        if (window.location.hash !== openedAt) break;
        try {
            item = titleItemOf((await getEntry(api, entry.id)).entry);
        } catch {
            // A read that fails is tried again until the wait runs out.
        }
    }
    return item;
};

/**
 * The title's own library page from here on; Back returns to where the browse page was opened from. A viewer who has left stays
 * where they went, read from the address: it changes at once, and the page's unmount is deferred past its hide (tm2.r1). True when
 * the page was opened.
 */
const openAdded = async (api: Api, entry: Entry, serverId: string, openedAt: string) => {
    const item = await waitForTitleItem(api, entry, openedAt);
    if (window.location.hash !== openedAt) return false;
    window.location.replace(item ? `#/details?id=${encodeURIComponent(item)}&serverId=${encodeURIComponent(serverId)}` :
        '#' + getEntryPath(entry.id, serverId));
    return true;
};

const AddToLibraryButton: FC<{ api: Api; metadata: TmdbMetadata; serverId: string; userId: string; isAdmin: boolean }> = ({ api, metadata, serverId, userId, isAdmin }) => {
    const views = useUserViews({ userId });
    const [adding, setAdding] = useState(false);
    const mediaType = metadata.mediaType;
    const addToLibrary = useCallback(async (event: MouseEvent<HTMLButtonElement>) => {
        if (adding) return;
        const button = event.currentTarget;
        const openedAt = window.location.hash;
        const kind = mediaType === 'movie' ? CollectionType.Movies : CollectionType.Tvshows;
        const libraries = (views.data?.Items ?? []).filter(item => item.CollectionType === kind && item.Id);
        let targetLibraryId = libraries.length === 1 ? libraries[0].Id ?? undefined : undefined;
        if (!targetLibraryId && libraries.length > 1) {
            try {
                targetLibraryId = await actionsheet.show({ title: mediaType === 'movie' ? 'Movie Library' : 'TV Library',
                    items: libraries.map(item => ({ id: item.Id ?? '', name: item.Name ?? '' })), positionTo: button }) as string;
            } catch {
                return;
            }
        }
        if (!targetLibraryId) {
            toast('There is no library to add this title to.');
            return;
        }
        setAdding(true);
        loading.show();
        let left = false;
        try {
            const result = await createEntry(api, { mediaType, tmdbId: metadata.tmdbId, targetLibraryId });
            if (isAdmin && result.created && window.location.hash === openedAt) {
                rememberLibraryAddition({ basePath: api.basePath, userId, entryId: result.entry.id, returnHash: openedAt });
            }
            invalidateCatalog(api);
            left = await openAdded(api, result.entry, serverId, openedAt);
        } catch (error) {
            console.error('[JellyfinMod] add from the browse page failed', error);
            toast('Could not add this title');
        } finally {
            loading.hide();
            if (!left) setAdding(false);
        }
    }, [adding, api, isAdmin, mediaType, metadata.tmdbId, serverId, userId, views.data?.Items]);

    const onClick = useCallback((event: MouseEvent<HTMLButtonElement>) => {
        addToLibrary(event).catch(console.error);
    }, [addToLibrary]);
    return <button type='button' className='play mainb focusable' aria-busy={adding || undefined}
        aria-disabled={adding || undefined} onClick={onClick}
        onFocus={event => event.currentTarget.classList.add('focus')} onBlur={event => event.currentTarget.classList.remove('focus')}>
        <Icon name='plus' />Add to Library
    </button>;
};

/** The legacy view manager retains navigation/lifecycle; all visible browse HTML is mod-owned. */
const TmdbDetails: FC<TmdbDetailsProps> = props => {
    const ref = useRef<HTMLDivElement>(null);
    useEffect(() => {
        if (!layoutManager.tv || !props.focusOwnership) return;
        const first = ref.current?.querySelector<HTMLElement>('.actbar .play');
        if (first && props.focusOwnership.mayFocus(first)) {
            focusManager.focus(first);
            props.focusOwnership.placed(first);
        }
    });
    return <div ref={ref}><BrowsePage {...props} add={<AddToLibraryButton api={props.api} metadata={props.data.metadata}
        serverId={props.serverId} userId={props.userId} isAdmin={props.isAdmin} />} /></div>;
};

export default TmdbDetails;
