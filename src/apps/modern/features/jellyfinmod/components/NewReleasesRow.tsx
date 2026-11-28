import React, { type FC, type KeyboardEvent, useMemo } from 'react';

import { getKeyName } from 'scripts/keyboardNavigation';

import { useApi } from 'hooks/useApi';
import type { ItemDto } from 'types/base/models/item-dto';

import { useContinueWatching } from '../hooks/useContinueWatching';
import { airedLabel, NEW_RELEASES_VIEWS, newReleasesPath, type NewReleaseCard, type NewReleasesView, ROW_CAP, sameId,
    useNewReleases } from '../hooks/useNewReleases';
import type { BrowseRow } from '../types/browse';
import { Icon } from '../design/Icon';
import '../design/newReleases.scss';

interface FeedOptions {
    includeResume: boolean;
    includeNextUp: boolean;
}

/**
 * New Releases and Continue Watching show a show once between them (the user, 2026-11-28, narrowing D284): a Continue Watching
 * card that plays (a resume, or a Next Up episode with a file) keeps its show out of New Releases; the row's first 20 shows then
 * take the place of Continue Watching's placeholder next episode of the same show. Both rows read this, from the same caches.
 */
export const useNewReleasesRow = ({ includeResume, includeNextUp }: FeedOptions) => {
    const releases = useNewReleases();
    const continuing = useContinueWatching({ includeResume, includeNextUp });
    const cards = useMemo(() => {
        const playing = new Set(continuing.items.filter(item => !item.IsPlaceHolder && item.SeriesId).map(item => sameId(item.SeriesId)));
        return (releases.data?.items ?? []).filter(card => !playing.has(sameId(card.seriesId))).slice(0, ROW_CAP);
    }, [releases.data, continuing.items]);
    const shownSeries = useMemo(() => new Set(cards.map(card => sameId(card.seriesId))), [cards]);
    return {
        cards, shownSeries, total: releases.data?.total ?? 0, releases, continuing,
        // Settled: New Releases answered or failed (an older plugin, or none). Until then Continue Watching holds its placeholders,
        // so no card shows in one row and then moves to the other.
        settled: !releases.isPending
    };
};

/**
 * A card as `Cell` draws it: a season's caption is `Season 3` alone (the plan's line 2), and its date is the corner's one mark (no
 * unwatched count beside it: every episode of a new season is unwatched).
 */
export const releaseRow = (card: NewReleaseCard): BrowseRow => ({
    kind: 'native',
    nativeItem: (card.kind === 'season' ? {
        ...card.item, ProductionYear: undefined, UserData: card.item.UserData && { ...card.item.UserData, UnplayedItemCount: undefined }
    } : card.item) as ItemDto,
    aired: airedLabel(card.airDate)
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
 * Left and Right walk the header's title and three icons in order (the plan's D-pad: the title, then Calendar, List and Posters):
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

export interface RowShellProps {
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
    const { cards, total, releases, continuing, settled } = useNewReleasesRow(feeds);
    const rows = useMemo(() => cards.map(releaseRow), [cards]);
    const all = releases.data?.items ?? [];
    if (releases.isError || (settled && !all.length)) return null;
    const shownIds = new Set(cards.map(card => card.itemId));
    return <div className='jfmod-nrRow'>
        <Shell title={<RowTitle total={total} />} rows={rows} loading={!settled || !continuing.answered}
            motionReady={settled && continuing.answered ? !releases.isFetching : undefined}
            tail={total > cards.length && <AllTile total={total} shown={cards.length} next={all.filter(card => !shownIds.has(card.itemId))} />} />
    </div>;
};
