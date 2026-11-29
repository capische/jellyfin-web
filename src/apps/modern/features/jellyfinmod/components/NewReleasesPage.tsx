import { useQueryClient } from '@tanstack/react-query';
import React, { type FC, type KeyboardEvent, type MouseEvent, useContext, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';

import { setCardData } from 'components/cardbuilder/cardBuilder';
import { CardShape } from 'components/cardbuilder/utils/shape';
import Page from 'components/Page';
import globalize from 'lib/globalize';
import ItemsContainer from 'elements/emby-itemscontainer/ItemsContainer';
import { ItemAction } from 'constants/itemAction';
import { useApi } from 'hooks/useApi';
import { useTogglePlayedMutation } from 'apps/modern/features/libraries/hooks/api/useTogglePlayed';
import type { ItemDto } from 'types/base/models/item-dto';
import { getDataAttributes } from 'utils/items';

import { airedLabel, dayMonth, dayOf, daysAgo, type NewReleaseCard, type NewReleasesView, todayString, type UpcomingEpisode,
    useNewReleases, yearMark } from '../hooks/useNewReleases';
import { usePlayedAction } from '../hooks/usePlayedAction';
import { useCardHasNoFile, useCardRelease } from '../integration/cardGetRelease';
import { PLACEHOLDER_NOTE } from '../integration/placeholderNote';
import { seriesEpisodePath, seriesSeasonPath } from '../utils/entryLinks';
import { Cell } from '../design/Cell';
import { Cloud, Icon } from '../design/Icon';
import { DesignContext, Root } from '../design/Root';
import { NewReleasesIcons, releaseRow } from './NewReleasesRow';
import '../design/newReleases.scss';
import '../design/newReleasesPage.scss';

const locale = () => globalize.getCurrentDateTimeLocale();
/** A month's name in the user's locale (0 is January). */
const monthName = (month: number) => new Date(Date.UTC(2026, month, 1)).toLocaleDateString(locale(), { month: 'long', timeZone: 'UTC' });
/** The weekdays from Monday in the user's locale (1 Jan 2024 was a Monday). */
const weekdays = (style: 'short' | 'narrow') => [0, 1, 2, 3, 4, 5, 6].map(index =>
    new Date(Date.UTC(2024, 0, 1 + index)).toLocaleDateString(locale(), { weekday: style, timeZone: 'UTC' }));

const posterOptions = {
    shape: CardShape.Portrait, preferThumb: false, preferParentPoster: true, overlayText: false, showTitle: true, showParentTitle: true,
    showDetailsMenu: true, overlayPlayButton: true, context: 'home', centerText: true, allowBottomPadding: false, showYear: true, lines: 2
};

/**
 * Where a card opens: an episode its series page with its season's first episode not watched selected (else itself), a season its
 * series page on that season (as on Home).
 */
const cardPath = (card: NewReleaseCard, serverId?: string | null) => (card.kind === 'season' ?
    seriesSeasonPath({ SeriesId: card.item.SeriesId ?? card.seriesId, IndexNumber: card.seasonNumber }, serverId) :
    seriesEpisodePath({ SeriesId: card.item.SeriesId ?? card.seriesId, Id: card.openItemId ?? card.item.Id }, serverId));

/** An older plugin, which has no New Releases endpoint, answers 404. */
const unsupported = (error: unknown) => (error as { response?: { status?: number } } | null)?.response?.status === 404;

const upcomingPath = (episode: UpcomingEpisode, serverId?: string | null) =>
    seriesSeasonPath({ SeriesId: episode.seriesId, IndexNumber: episode.seasonNumber }, serverId);

const releaseCount = (count: number) => {
    if (!count) return 'nothing';
    return `${count} release${count === 1 ? '' : 's'}`;
};

const enter = (open: () => void) => (event: KeyboardEvent<HTMLElement>) => {
    if (event.target !== event.currentTarget || event.key !== 'Enter') return;
    event.preventDefault();
    open();
};

const stop = (event: MouseEvent<HTMLElement>) => {
    event.preventDefault();
    event.stopPropagation();
};

const secondLine = (card: NewReleaseCard) => {
    if (card.kind === 'season') return `Season ${card.seasonNumber}`;
    return `S${card.seasonNumber}:E${card.episodeNumber}${card.title ? ' · ' + card.title : ''}`;
};

const overviewOf = (item: ItemDto) => {
    const text = (item.Overview ?? '').replace(PLACEHOLDER_NOTE, '').trim();
    return text || undefined;
};

const seriesPoster = (basePath: string, seriesId: string, height = 240) =>
    `${basePath}/Items/${encodeURIComponent(seriesId)}/Images/Primary?fillHeight=${height}&quality=90`;

/** A List row's 16:9 still: an episode's own, else the series' backdrop. */
const stillOf = (basePath: string, card: NewReleaseCard) => {
    const item = card.item;
    if (card.kind === 'episode' && item.Id && item.ImageTags?.Primary) {
        return `${basePath}/Items/${item.Id}/Images/Primary?fillWidth=640&quality=90&tag=${encodeURIComponent(item.ImageTags.Primary)}`;
    }
    if (item.ParentBackdropItemId && item.ParentBackdropImageTags?.[0]) {
        return `${basePath}/Items/${item.ParentBackdropItemId}/Images/Backdrop?fillWidth=640&quality=90&tag=${encodeURIComponent(item.ParentBackdropImageTags[0])}`;
    }
    return `${basePath}/Items/${encodeURIComponent(card.seriesId)}/Images/Backdrop?fillWidth=640&quality=90`;
};

/** Mark Played on a card outside `Cell`: the same save, confirmation for a season, and refresh of the user's rows. */
const usePlayed = (item: ItemDto) => {
    const { api, user } = useApi();
    const queryClient = useQueryClient();
    const played = useTogglePlayedMutation();
    const run = usePlayedAction();
    return (event: MouseEvent<HTMLElement>) => {
        stop(event);
        if (!item.Id) return;
        const itemId = item.Id;
        void run({ ...item, UserData: { ...item.UserData, Played: false } }, async () => {
            await played.mutateAsync({ itemId, isPlayed: false });
            await Promise.all([['JellyfinMod', api?.basePath, user?.Id], ['User', user?.Id]].map(queryKey =>
                queryClient.invalidateQueries({ queryKey })));
        }).catch(error => console.error(error));
    };
};

/** A List row (the new date-grouped row component, design guide new-releases-list-row.md). */
const ListRow: FC<{ card: NewReleaseCard }> = ({ card }) => {
    const { api, serverId } = useApi();
    const item = card.item;
    // Download, the still's no-file state and its ring are the episode the row opens (its season's first not watched, the user
    // 2026-11-29); the row's text, Mark Played and More stay its own.
    const markId = card.openItemId ?? item.Id;
    const markEmpty = useCardHasNoFile(markId, true);
    const release = useCardRelease(markId, item.Type);
    const markPlayed = usePlayed(item);
    const [failed, setFailed] = useState(false);
    const data = getDataAttributes({ action: ItemAction.None, itemServerId: item.ServerId ?? serverId, itemId: item.Id, itemType: item.Type,
        itemMediaType: item.MediaType, itemIsFolder: item.IsFolder, context: 'home', itemUserData: item.UserData });
    const overview = overviewOf(item);
    const still = api ? stillOf(api.basePath, card) : undefined;
    // The title block is a real link and the buttons sit beside it, not inside it (review P3, 2026-11-28); the still is the same
    // link for the mouse, out of the tab order and hidden from screen readers. The title link's own layer paints the whole row's
    // hover and focus, so the row looks as it did when it was one focusable box.
    const path = cardPath(card, serverId);
    return <div className='jfmod-nrArow' {...data} onMouseEnter={release.prepare} onFocus={release.prepare}>
        <a className='cell w jfmod-nrStill' href={path} tabIndex={-1} aria-hidden='true' data-id={markId} data-type={item.Type}
            data-jfmod-nofile={markId === item.Id || markEmpty ? '' : undefined}>
            <div className='tile'><span className='post'>
                {still && !failed ? <img src={still} loading='lazy' alt='' onError={() => setFailed(true)} /> : <Icon name='tv' className='fallback' />}
                <span className='corner' />
            </span></div>
        </a>
        <div className='jfmod-nrTx'>
            <a className='jfmod-nrAlink focusable' href={path}>
                <h3>{card.seriesName}</h3>
                <div className='jfmod-nrL2'>{card.kind === 'season' ?
                    <>Season {card.seasonNumber} <span>· all {card.episodeCount} episodes · {airedLabel(card.airDate)}</span></> :
                    <>{secondLine(card)} <span>· {airedLabel(card.airDate)}</span></>}</div>
                {overview && <p>{overview}</p>}
            </a>
            <div className='jfmod-nrActs'>
                {release.open && <button type='button' className='jfmod-nrDl focusable' onClick={event => {
                    stop(event);
                    release.open?.(event.currentTarget);
                }}><Cloud />{release.label}</button>}
                <button type='button' className='rb focusable' aria-label='Mark Played' data-tip='Mark Played' onClick={markPlayed}><Icon name='check' /></button>
                <button type='button' className='rb focusable itemAction' data-action={ItemAction.Menu} aria-label='More' data-tip='More'><Icon name='more' /></button>
            </div>
        </div>
    </div>;
};

/** B, the List (the default): grouped by the day each release aired, newest first, a year heading where the year changes. */
const ListView: FC<{ cards: NewReleaseCard[] }> = ({ cards }) => {
    const groups = useMemo(() => {
        const sorted = [...cards].sort((a, b) => b.airDate.localeCompare(a.airDate) || a.seriesName.localeCompare(b.seriesName));
        const result: { date: string; cards: NewReleaseCard[] }[] = [];
        for (const card of sorted) {
            const last = result[result.length - 1];
            if (last?.date === card.airDate) last.cards.push(card);
            else result.push({ date: card.airDate, cards: [card] });
        }
        return result;
    }, [cards]);
    let year = new Date().getFullYear();
    return <ItemsContainer isPlain className='jfmod-nrList'>{groups.map(group => {
        const [groupYear] = group.date.split('-').map(Number);
        const heading = groupYear !== year ? <h2 className='jfmod-nrYear'>{groupYear}</h2> : null;
        year = groupYear;
        const ago = daysAgo(group.date);
        let relative = '';
        if (ago === 0) relative = 'Today';
        else if (ago === 1) relative = 'Yesterday';
        else if (ago > 1 && ago < 7) relative = `${ago} days ago`;
        const day = dayOf(group.date);
        return <React.Fragment key={group.date}>{heading}<div className='jfmod-nrGrp'>
            <div className='jfmod-nrDate'>
                <div className='wd'>{day.toLocaleDateString(locale(), { weekday: 'short', timeZone: 'UTC' })}</div>
                <div className='dd'>{day.getUTCDate()}</div>
                <div className='mm'>{day.toLocaleDateString(locale(), { month: 'short', timeZone: 'UTC' })}{yearMark(group.date)}</div>
                {relative && <div className='jfmod-nrRel'>{relative}</div>}
            </div>
            <div>{group.cards.map(card => <ListRow key={card.itemId} card={card} />)}</div>
        </div></React.Fragment>;
    })}</ItemsContainer>;
};

/** The Posters grid's columns, as its cells' widths in newReleasesPage.scss: two on a phone, four on a tablet, else six. */
const postersColumns = (device: string | false) => {
    if (device === 'phone') return 2;
    if (device === 'tablet') return 4;
    return 6;
};

/**
 * C, Posters: the row's own cards in one grid, newest first, with All / Full seasons / New episodes (the user, 2026-11-29). Every
 * cell keeps a label band above its poster, so the rows line up: a month's label sits over its first poster, wherever in the row it
 * falls, and spans that month's cells in the row (with its count when the month has two or more); a month that goes on to the next
 * row repeats its name, dimmer and without the count, over that row's first poster. Labels are text, never focus stops.
 */
const PostersView: FC<{ cards: NewReleaseCard[] }> = ({ cards }) => {
    const { api, user, serverId } = useApi();
    const columns = postersColumns(useContext(DesignContext));
    const [filter, setFilter] = useState<'all' | 'season' | 'episode'>('all');
    const options = { ...posterOptions, serverId, queryKey: ['JellyfinMod', api?.basePath, user?.Id] };
    // By the date each card shows, newest first, as the List; labelled by the month of that date.
    const shown = cards.filter(card => filter === 'all' || card.kind === filter)
        .sort((a, b) => b.airDate.localeCompare(a.airDate) || a.seriesName.localeCompare(b.seriesName));
    setCardData(shown.map(card => card.item), options);
    const monthOf = (card: NewReleaseCard) => card.airDate.slice(0, 7);
    const counts = new Map<string, number>();
    for (const card of shown) counts.set(monthOf(card), (counts.get(monthOf(card)) ?? 0) + 1);
    const label = (index: number) => {
        const card = shown[index];
        const first = index === 0 || monthOf(shown[index - 1]) !== monthOf(card);
        if (!first && index % columns !== 0) return null;
        let span = 1;
        while (index + span < shown.length && (index + span) % columns !== 0 && monthOf(shown[index + span]) === monthOf(card)) span++;
        const count = counts.get(monthOf(card)) ?? 0;
        return <span className={'jfmod-nrLab' + (first ? '' : ' cont')} style={{ '--jfmod-nr-span': span } as React.CSSProperties}>
            {monthName(Number(card.airDate.slice(5, 7)) - 1)}{yearMark(card.airDate)}{first && count > 1 && <span>{count}</span>}
        </span>;
    };
    const chips: [typeof filter, string, number][] = [['all', 'All', cards.length],
        ['season', 'Full seasons', cards.filter(card => card.kind === 'season').length],
        ['episode', 'New episodes', cards.filter(card => card.kind === 'episode').length]];
    return <>
        <div className='jfmod-nrChips' role='group' aria-label='Show'>{chips.map(([value, text, count]) =>
            <button key={value} type='button' className='jfmod-nrChip focusable' aria-pressed={filter === value}
                onClick={() => setFilter(value)}>{text} {count}</button>)}</div>
        <ItemsContainer isPlain className='jfmod-nrWall' queryKey={options.queryKey}><div className='jfmod-nrGrid'>{shown.map((card, index) =>
            <div key={card.itemId} className='jfmod-nrSlot'><div className='jfmod-nrBand'>{label(index)}</div>
                <Cell row={releaseRow(card)} options={options} /></div>)}</div></ItemsContainer>
    </>;
};

type CalendarEvent = { date: string; card?: NewReleaseCard; soon?: UpcomingEpisode };

const eventName = (event: CalendarEvent) => event.card?.seriesName ?? event.soon!.seriesName;
const eventSeries = (event: CalendarEvent) => event.card?.seriesId ?? event.soon!.seriesId;
const eventLine = (event: CalendarEvent) => {
    if (event.card) return event.card.kind === 'season' ? `Season ${event.card.seasonNumber} · ${event.card.episodeCount} episodes` : secondLine(event.card);
    const soon = event.soon!;
    return `S${soon.seasonNumber}:E${soon.episodeNumber}${soon.title ? ' · ' + soon.title : ''}`;
};

const CalendarEventView: FC<{ event: CalendarEvent }> = ({ event }) => {
    const { api, serverId } = useApi();
    const open = () => {
        window.location.hash = event.card ? cardPath(event.card, serverId) : upcomingPath(event.soon!, serverId);
    };
    let tag: string | null = null;
    if (event.soon) tag = airedLabel(event.soon.airDate, 'Airs');
    else if (event.card?.kind === 'season') tag = 'Full season';
    return <div className={'jfmod-nrEv focusable' + (event.soon ? ' soon' : '')} tabIndex={0} role='link'
        aria-label={`${eventName(event)}, ${eventLine(event)}`} onClick={open} onKeyDown={enter(open)}>
        <span className='th' style={api ? { backgroundImage: `url('${seriesPoster(api.basePath, eventSeries(event), 160)}')` } : undefined} />
        <span className='tx'><b>{eventName(event)}</b><span>{eventLine(event)}</span>{tag && <i className='tag'>{tag}</i>}</span>
    </div>;
};

const dateKey = (date: Date) => `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`;

/** A, the Calendar: one month from Monday, two releases a day then `+N more`, the coming episodes faded; ‹ › and Today by month. */
const CalendarView: FC<{ cards: NewReleaseCard[]; upcoming: UpcomingEpisode[] }> = ({ cards, upcoming }) => {
    const { api } = useApi();
    const phone = useContext(DesignContext) === 'phone';
    const today = todayString();
    const [month, setMonth] = useState(() => {
        const [year, value] = today.split('-').map(Number);
        return { year, month: value - 1 };
    });
    const [open, setOpen] = useState<Set<string>>(new Set());
    const [selected, setSelected] = useState(today);
    const byDay = useMemo(() => {
        const days = new Map<string, CalendarEvent[]>();
        const add = (event: CalendarEvent) => {
            const list = days.get(event.date) ?? [];
            list.push(event);
            days.set(event.date, list);
        };
        for (const card of cards) add({ date: card.airDate, card });
        for (const soon of upcoming) add({ date: soon.airDate, soon });
        return days;
    }, [cards, upcoming]);
    const first = Date.UTC(month.year, month.month, 1);
    const lead = (new Date(first).getUTCDay() + 6) % 7;
    const days: string[] = [];
    for (let index = 0; index < 42; index++) days.push(dateKey(new Date(first + (index - lead) * 864e5)));
    const inMonth = (date: string) => Number(date.split('-')[1]) === month.month + 1;
    // Only the weeks that hold a day of the month (a 28-day February from a Monday is four).
    while (days.slice(-7).every(date => !inMonth(date))) days.splice(-7);
    const monthStart = dateKey(new Date(first));
    const older = cards.filter(card => card.airDate < monthStart).length;
    const move = (by: number) => {
        const next = new Date(Date.UTC(month.year, month.month + by, 1));
        setMonth({ year: next.getUTCFullYear(), month: next.getUTCMonth() });
        // The phone's chosen day follows the month: today in this month, else the month's first day with a release, else its first.
        const prefix = dateKey(next).slice(0, 8);
        const firstWith = [...byDay.keys()].filter(date => date.startsWith(prefix)).sort((a, b) => a.localeCompare(b))[0];
        setSelected(today.startsWith(prefix) ? today : firstWith ?? dateKey(next));
    };
    const backToToday = () => {
        const [year, value] = today.split('-').map(Number);
        setMonth({ year, month: value - 1 });
        setSelected(today);
    };
    const previousName = monthName((month.month + 11) % 12);
    const nextName = monthName((month.month + 1) % 12);
    const nav = <div className='jfmod-nrMnav'>
        <button type='button' className='dbtn focusable' aria-label={previousName} data-tip={previousName} onClick={() => move(-1)}><Icon name='prev' /></button>
        <h2>{monthName(month.month)} {month.year}</h2>
        <button type='button' className='dbtn focusable' aria-label={nextName} data-tip={nextName}
            onClick={() => move(1)}><Icon name='nextp' /></button>
        <button type='button' className='jfmod-nrChip focusable' onClick={backToToday}>Today</button>
        {!phone && <span className='jfmod-nrLegend'><span><i />Aired, not watched</span><span><i className='soon' />Coming up</span></span>}
    </div>;
    const olderLine = older > 0 && <p className='jfmod-nrOlder'>{older} older release{older === 1 ? '' : 's'} in earlier months ·{' '}
        <button type='button' className='jfmod-nrLink focusable' onClick={() => move(-1)}>‹ {previousName}</button></p>;
    if (phone) {
        const list = byDay.get(selected) ?? [];
        return <div className='jfmod-nrCal phone'>{nav}
            <div className='jfmod-nrGridm'>{weekdays('narrow').map((day, index) => <div key={`wd${String(index)}`} className='wd'>{day}</div>)}{days.map(date => {
                const events = byDay.get(date) ?? [];
                return <button key={date} type='button' className={'day' + (inMonth(date) ? '' : ' out') + (date === today ? ' today' : '')
                    + (date === selected ? ' sel' : '') + (events.length && events.every(event => event.soon) ? ' soon' : '')}
                aria-label={`${dayMonth(date)}, ${events.length} release${events.length === 1 ? '' : 's'}`} onClick={() => setSelected(date)}>
                    <span className='dn'>{Number(date.split('-')[2])}</span>
                    {events.length > 0 && api && <span className='th' style={{ backgroundImage: `url('${seriesPoster(api.basePath, eventSeries(events[0]), 120)}')` }}>
                        {events.length > 1 && <em>{events.length}</em>}</span>}
                </button>;
            })}</div>
            <div className='jfmod-nrDlist'><h3>{dayOf(selected).toLocaleDateString(locale(), { weekday: 'short', timeZone: 'UTC' })} {dayMonth(selected)}
                {' · '}{releaseCount(list.length)}</h3>
            {list.map(event => <CalendarEventView key={event.card?.itemId ?? `${event.soon!.seriesId}-${event.soon!.seasonNumber}-${event.soon!.episodeNumber}`} event={event} />)}</div>
            {olderLine}
        </div>;
    }
    return <div className='jfmod-nrCal'>{nav}
        <div className='jfmod-nrGridm'>{weekdays('short').map(day => <div key={day} className='wd'>{day}</div>)}{days.map(date => {
            const events = byDay.get(date) ?? [];
            const expanded = open.has(date);
            const number = Number(date.split('-')[2]);
            return <div key={date} className={'day' + (inMonth(date) ? '' : ' out') + (date === today ? ' today' : '')}>
                <span className='dn'>{number}{number === 1 ? ' ' + dayOf(date).toLocaleDateString(locale(), { month: 'short', timeZone: 'UTC' }) : ''}</span>
                {(expanded ? events : events.slice(0, 2)).map(event =>
                    <CalendarEventView key={event.card?.itemId ?? `${event.soon!.seriesId}-${event.soon!.seasonNumber}-${event.soon!.episodeNumber}`} event={event} />)}
                {events.length > 2 && !expanded && <button type='button' className='jfmod-nrLink more focusable'
                    onClick={() => setOpen(value => new Set(value).add(date))}>+{events.length - 2} more</button>}
            </div>;
        })}</div>
        {olderLine}
    </div>;
};

/** Back to where the page was opened from; Home when it was opened directly (a bookmark, a new tab), with nothing to go back to. */
const goBack = () => {
    if (window.history.length > 1) window.history.back();
    else window.location.hash = '#/home';
};

/**
 * The New Releases page (nr.t4, `#/newreleases?view=a|b|c`): every card, in one of three views, List by default. The view comes
 * from the address every time; the switcher changes it in place, so Back returns to where the page was opened from.
 */
const NewReleasesPage: FC = () => {
    const [params, setParams] = useSearchParams();
    const requested = params.get('view');
    const view: NewReleasesView = requested === 'a' || requested === 'c' ? requested : 'b';
    const releases = useNewReleases();
    const pick = (next: NewReleasesView) => setParams(next === 'b' ? {} : { view: next }, { replace: true });
    const cards = releases.data?.items ?? [];
    const total = releases.data?.total ?? 0;
    let body: React.ReactNode;
    // A failed refetch keeps the releases already read (review P2, 2026-11-28); only a first answer says why there are none.
    const failure = unsupported(releases.error) ? 'New Releases need a newer JellyfinMod plugin on this server.' :
        'New Releases could not be read. Try again later.';
    if (releases.isPending) body = <p className='jfmod-nrStatus' role='status'>Loading…</p>;
    else if (!releases.data) body = <p className='jfmod-nrStatus' role='status'>{failure}</p>;
    else if (!cards.length && view !== 'a') body = <p className='jfmod-nrStatus' role='status'>Nothing new from the shows you watch.</p>;
    else if (view === 'a') body = <CalendarView cards={cards} upcoming={releases.data?.upcoming ?? []} />;
    else if (view === 'c') body = <PostersView cards={cards} />;
    else body = <ListView cards={cards} />;
    return <Page id='jfmodNewReleasesPage' title='New Releases' className='mainAnimatedPage libraryPage allLibraryPage noSecondaryNavPage'>
        <div className='plain jfmod-nrPage' data-jfmod-view={view}>
            <div className='jfmod-nrPhead'>
                <button type='button' className='dbtn focusable jfmod-nrBack' aria-label='Back' onClick={goBack}><Icon name='back' /></button>
                <h1>New Releases</h1>
                {releases.data && <span className='jfmod-nrSub'>
                    {total} show{total === 1 ? '' : 's'} you watch with something new · newest first</span>}
                <span className='jfmod-nrSp' />
                <NewReleasesIcons pressed={view} onPick={pick} />
            </div>
            {body}
        </div>
    </Page>;
};

const DesignNewReleasesPage: FC = () => <Root><NewReleasesPage /></Root>;
export default DesignNewReleasesPage;
