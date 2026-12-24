import type { BaseItemDto } from '@jellyfin/sdk/lib/generated-client';

import { renameView } from 'components/viewContainer';
import { history } from 'RootAppRouter';
import { visitMoved } from './titleVisit';

/** An episode's page takes another episode in place (ds.t29): `nativeEntryDetails.js` and upstream's controller take the item over. */
export const TITLE_FOLLOW = 'ds-title-follow';

const idOf = (address: string) => new URLSearchParams(address.split('?')[1]).get('id');

let followed: string | undefined;

/** Whether the address just changed to is the one the shown page renamed itself to, so nothing is loaded for it (`DetailsPage.tsx`). */
export const takeFollowed = (url: string) => {
    const own = followed === url;
    followed = undefined;
    return own;
};

/**
 * The page of the episode the row rests on: its address, for a reload and for Back (the kept view answers to it), and its item for
 * the parts that hang on it. An episode Jellyfin has no item for changes the address only. False when the viewer has opened something
 * else, whose view may still be on its way: that address is not this page's to change.
 */
export const followEpisode = (view: HTMLElement, address: string, item?: BaseItemDto) => {
    if (view.classList.contains('hide')) return false;
    const url = address.replace(/^#/, '');
    if (window.location.hash !== address) {
        if (!renameView(view, window.location.hash.slice(1), url)) return false;
        followed = url;
        visitMoved(idOf(window.location.hash), idOf(address));
        history.replace(url);
    }
    if (item) view.dispatchEvent(new CustomEvent(TITLE_FOLLOW, { detail: item }));
    return true;
};
