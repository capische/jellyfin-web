import React, { type FC, type KeyboardEvent, useEffect, useMemo } from 'react';

import { getKeyName } from 'scripts/keyboardNavigation';

import { useApi } from 'hooks/useApi';
import type { ItemDto } from 'types/base/models/item-dto';

import { useContinueWatching } from '../hooks/useContinueWatching';
import { airedLabel, missesEarlier, NEW_RELEASES_VIEWS, newReleasesPath, type NewReleaseCard, type NewReleasesView, ROW_CAP, sameId,
    seasonsLine, seriesIdsOf, useNewReleases } from '../hooks/useNewReleases';
import type { BrowseRow } from '../types/browse';
import { Icon } from '../design/Icon';
import '../design/newReleases.scss';

interface FeedOptions {
    includeResume: boolean;
    includeNextUp: boolean;
}

interface RowOptions extends FeedOptions {
    /** Whether Home shows the row at all (its Latest Media section): without it nothing is read and nothing is filtered. */
    enabled?: boolean;
}

/**
 * New Releases and Continue Watching show a show once between them (the user, 2026-11-28, narrowing D284): a Continue Watching
 * card that plays (a resume, or a Next Up episode with a file) keeps its show out of New Releases; the row's first 20 shows then
 * take the place of Continue Watching's placeholder next episode of the same show. Both rows read this, from the same caches.
 */
export const useNewReleasesRow = ({ includeResume, includeNextUp, enabled = true }: RowOptions) => {
    const releases = useNewReleases(enabled);
    const continuing = useContinueWatching({ includeResume, includeNextUp });
    // Decided from the answer once there is one: a failed background refetch keeps the last answer, so the two rows go on agreeing.
    const data = enabled ? releases.data : undefined;
    const cards = useMemo(() => {
        const playing = new Set(continuing.items.filter(item => !item.IsPlaceHolder && item.SeriesId).map(item => sameId(item.SeriesId)));
        return (data?.items ?? []).filter(card => !seriesIdsOf(card).some(id => playing.has(id))).slice(0, ROW_CAP);
    }, [data, continuing.items]);
    const shownSeries = useMemo(() => new Set(cards.flatMap(seriesIdsOf)), [cards]);
    return {
        cards, shownSeries, total: data?.total ?? 0, data, releases, continuing,
        // Settled: New Releases answered or failed (an older plugin, or none), or is not shown at all (a disabled query stays
        // pending). Until then Continue Watching holds back only its placeholder cards, so none shows and then moves.
        settled: !enabled || !releases.isPending
    };
};

/**
 * A card as `Cell` draws it: a season's caption is `Season 3` alone (the plan's line 2), every missed season when it names earlier
 * ones (`seasonsLine`), and its date is the corner's one mark (no
 * unwatched count beside it: every episode of a new season is unwatched).
 */
export const releaseRow = (card: NewReleaseCard): BrowseRow => ({
    kind: 'native',
    nativeItem: (card.kind === 'season' ? {
        ...card.item, ProductionYear: undefined, UserData: card.item.UserData && { ...card.item.UserData, UnplayedItemCount: undefined }
    } : card.item) as ItemDto,
    aired: airedLabel(card.airDate),
    openEpisodeId: card.openItemId,
    // Only a card that names earlier missed seasons: otherwise the caption stays the item's own, as before.
    caption: missesEarlier(card) ? seasonsLine(card) : undefined
});

/**
 * The three round view icons (the action pill's `.dbtn`, buttons-and-row-actions.md): on Home ways into the page, none pressed;
 * on the page its switcher, the current view pressed.
 */
export const NewReleasesIcons: FC<{ pressed?: NewReleasesView; onPick?: (view: NewReleasesView) => void }> = ({ pressed, onPick }) => (
    <span className='jfmod-nrIcons' role='group' aria-label='New Releases views'>
        {NEW_RELEASES_VIEWS.map(({ view, icon, label }) => (onPick ?
            <button key={view} type='button' className='dbtn focusable jfmod-nrIcon' aria-label={label} data-tip={label} aria-pressed={pressed === view}
                onClick={() => onPick(view)}><Icon name={icon} /></button> :
            <a key={view} className='dbtn focusable jfmod-nrIcon' href={newReleasesPath(view)} aria-label={label} data-tip={label}
                data-jfmod-view={view}><Icon name={icon} /></a>))}
    </span>
);

/**
 * Left and Right walk the header's title and three icons in order (the plan's D-pad: the title, then Calendar, Posters and List):
 * upstream's nearest-element guess can take the card under the title instead, depending on how wide the count is. Down and Up stay
 * upstream's.
 */
const walkHeader = (event: KeyboardEvent<HTMLElement>) => {
    const key = getKeyName(event.nativeEvent);
    if (key !== 'ArrowRight' && key !== 'ArrowLeft') return;
    const stops = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('.jfmod-nrGo, .jfmod-nrIcon'));
    const index = stops.indexOf(document.activeElement as HTMLElement);
    const next = stops[index + (key === 'ArrowRight' ? 1 : -1)];
    if (index < 0 || !next) return;
    event.preventDefault();
    event.stopPropagation();
    next.focus();
};

const RowTitle: FC<{ total: number }> = ({ total }) => <span className='jfmod-nrHead' role='toolbar' aria-label='New Releases' onKeyDown={walkHeader}>
    <a className='jfmod-nrGo focusable' href={newReleasesPath()}>New Releases<Icon name='right' /></a>
    {total > 0 && <span className='jfmod-nrCount'>{total}</span>}
    <NewReleasesIcons />
</span>;

/** The row's last tile, `All 24`: the page in List, with the next three shows' posters fanned above the count. */
const AllTile: FC<{ total: number; shown: number; next: NewReleaseCard[] }> = ({ total, shown, next }) => {
    const { api } = useApi();
    return <a className='cell p jfmod-nrAll focusable' href={newReleasesPath()} aria-label={`All ${total} New Releases`}>
        <div className='tile'><span className='post'>
            <span className='jfmod-nrFan'>{next.slice(0, 3).map(card => <i key={card.seriesId}
                style={{ backgroundImage: `url('${api?.basePath ?? ''}/Items/${card.seriesId}/Images/Primary?fillHeight=320&quality=90')` }} />)}</span>
            <span className='jfmod-nrAllText'><b>All {total}</b>{total > shown && <span>{total - shown} more</span>}</span>
        </span><div className='capt' /></div>
    </a>;
};

/**
 * Which of Home's merged rows had cards when they last settled, per user (Instant pages, ip.2; the user's decision 4, 2026-12-16).
 * A row that was empty last time draws nothing while it loads, so it never holds a room it then gives back; a row that had cards
 * keeps its loading cells, and is removed at the end of loading only if it comes back empty.
 */
const ROW_MEMORY = 'jfmod-homeRows-';
const readRowMemory = (userId?: string | null): Record<string, boolean> => {
    try {
        return userId ? JSON.parse(localStorage.getItem(ROW_MEMORY + userId) ?? '{}') as Record<string, boolean> : {};
    } catch {
        return {};
    }
};
/** Note how a row settled: with cards or empty. */
export const useRowMemory = (name: string | undefined, userId: string | null | undefined, settled: boolean, hasCards: boolean) => {
    const remembered = name ? readRowMemory(userId)[name] : undefined;
    useEffect(() => {
        if (!name || !userId || !settled || remembered === hasCards) return;
        try {
            localStorage.setItem(ROW_MEMORY + userId, JSON.stringify({ ...readRowMemory(userId), [name]: hasCards }));
        } catch {
            // A full or refused store only costs the memory.
        }
    }, [name, userId, settled, hasCards, remembered]);
    return remembered;
};

export interface RowShellProps {
    /** The row's name in Home's row memory (`HomeMergedRow.tsx`). */
    name?: string;
    title: React.ReactNode;
    rows: BrowseRow[];
    loading?: boolean;
    motionReady?: boolean;
    tail?: React.ReactNode;
}

/**
 * New Releases on Home (nr.t3): under Start Watching, the aired seasons and episodes not on disk of the shows the user watches,
 * newest first, the first 20, each the Home poster card with its corner date. The title, the count, the three view icons and the
 * last tile lead into the page. No row while it is empty, or when the plugin cannot answer.
 */
export const NewReleasesRow: FC<FeedOptions & { Shell: FC<RowShellProps> }> = ({ Shell, ...feeds }) => {
    const { cards, total, data, releases, continuing, settled } = useNewReleasesRow(feeds);
    const { user } = useApi();
    // The cards wait for Continue Watching too, so a show it plays never shows here first and then leaves.
    const ready = !!data && continuing.answered;
    const rows = useMemo(() => (ready ? cards.map(releaseRow) : []), [ready, cards]);
    const all = data?.items ?? [];
    // No answer (an older plugin, a failure) or nothing to show: no row. The cards decide, not the total, so a row of shows that
    // Continue Watching all plays is not a title with only its All tile.
    const none = settled && !data || ready && !cards.length;
    useRowMemory('new', user?.Id, none, false);
    if (none) return null;
    const shownIds = new Set(cards.map(card => card.itemId));
    return <div className='jfmod-nrRow'>
        <Shell name='new' title={<RowTitle total={total} />} rows={rows} loading={!ready}
            motionReady={ready ? !releases.isFetching : undefined}
            tail={total > cards.length && <AllTile total={total} shown={cards.length} next={all.filter(card => !shownIds.has(card.itemId))} />} />
    </div>;
};
