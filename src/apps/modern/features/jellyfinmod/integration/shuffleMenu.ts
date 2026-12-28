import type { BaseItemDto } from '@jellyfin/sdk/lib/generated-client';

import { playbackManager } from 'components/playback/playbackmanager';

import { registerMoreMenuItem } from './moreMenuItem';
import { setTitleState, titleState } from './titleState';
import { sameItemId } from '../constants/versions';

/**
 * Shuffle only where it makes sense (P1.FU12, user 2026-10-12): Shuffle stands in the head of a series or season page
 * whose show is one that is watched in any order — Jellyfin genres naming comedy (sitcoms), animation, reality, talk or game
 * shows, documentaries, kids or news, matched case-insensitively within the genre's name. Any other show (a drama, a
 * fantasy) has it in More. A season page reads its show's genres.
 */

const ANY_ORDER = ['comedy', 'sitcom', 'animation', 'reality', 'talk', 'game', 'documentary', 'kids', 'news'];

export const shufflesInHeader = (genres: string[]) =>
    genres.some(genre => ANY_ORDER.some(word => genre.toLowerCase().includes(word)));

interface Client {
    getItem: (userId: string, itemId: string) => Promise<BaseItemDto>;
    getCurrentUserId: () => string;
}

/** Whether a menu opens from this page's own More. */
export const isHeadMore = (view: HTMLElement, button?: Element | null) => !!button && view.contains(button)
    && !!button.getAttribute('data-ds-command')?.split(' ').includes('btnMoreCommands') && !!button.closest('.jfmod-dsTitleHost .actbar');

export const shuffle = (item: BaseItemDto) => {
    Promise.resolve(playbackManager.shuffle(item)).catch(() => undefined);
};

/** Applies the rule to a native detail page; the returned function undoes it (the page hides or shows another item). */
export const moveShuffle = (view: HTMLElement, item: BaseItemDto | undefined, client: Client): (() => void) => {
    const isSeason = item?.Type === 'Season';
    if (!item?.Id || (item.Type !== 'Series' && !isSeason) || (isSeason && !item.SeriesId)) return () => undefined;
    let done = false;
    let unregister: (() => void) | null = null;
    const genres = isSeason ? client.getItem(client.getCurrentUserId(), item.SeriesId ?? '').then(series => series.Genres ?? []) :
        Promise.resolve(item.Genres ?? []);
    genres.then(list => {
        if (done) return;
        if (shufflesInHeader(list)) {
            if (isSeason) setTitleState(view, { shuffles: true });
            return;
        }
        unregister = registerMoreMenuItem({
            id: 'jfmod-more-shuffle',
            name: 'Shuffle',
            icon: 'shuffle',
            // This page's own More, for its own item.
            matches: options => isHeadMore(view, options.positionTo) && sameItemId(options.item?.Id, item.Id) && playbackManager.canPlay(item),
            // The whole item: the one asked with may be a few facts of it.
            run: () => shuffle(titleState(view).item ?? item)
        });
    }).catch(() => undefined);
    return () => {
        done = true;
        unregister?.();
    };
};
