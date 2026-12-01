import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import React, { type FC, useCallback, useState } from 'react';

import { flatButtonClass } from '../utils/flatButton';
import type { TraktMe, TraktMeActivity } from './settingsSections';
import { ScrollList } from './settingsWidgets';

/** `10:41 PM`: a row's time, in the viewer's clock. */
export const clock = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '');

/** `Today`, `Yesterday` or `Mon 27 Oct`: the day heading a row sits under (D125). */
const dayOf = (iso: string) => {
    const day = new Date(iso);
    day.setHours(0, 0, 0, 0);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const days = Math.round((today.getTime() - day.getTime()) / 86400000);
    if (days === 0) return 'Today';
    if (days === 1) return 'Yesterday';
    return day.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' }).replace(/,/g, '');
};

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

type MarkState = 'done' | 'pending' | 'failed';
const ARROW_UP = 'M12 16.6V7.6M8.1 11.4 12 7.5l3.9 3.9';
const ARROW_DOWN = 'M12 7.4v9M8.1 12.6 12 16.5l3.9-3.9';
const CROSS = 'M9.2 9.2l5.6 5.6M14.8 9.2l-5.6 5.6';

/** Why a title still waits for Trakt (D126): the last sync's answer and its next try, or the sync that is due. */
const waitingWords = (me: TraktMe) => {
    const account = me.account;
    if (account?.state === 'reconnect') return 'waiting: reconnect Trakt to send it';
    if (me.stockLoaded) return 'waiting: the Trakt plugin is on';
    if (account?.lastSyncError && account.nextSyncAt) return `waiting: ${account.lastSyncError}, next try ${clock(account.nextSyncAt)}`;
    if (account?.nextSyncAt) return `waiting: the sync runs at ${clock(account.nextSyncAt)}`;
    return 'waiting: the next sync sends it';
};

/**
 * A row's action and its state: done, pending (waiting or playing) or failed (D126, D134). The direction mark beside it says
 * "Trakt" and which way, so the words leave that out (D182).
 */
const actionOf = (row: TraktMeActivity, me: TraktMe): { state: MarkState; words: string } => {
    const count = row.detail ?? 0;
    switch (row.state) {
        case 'playing': return { state: 'pending', words: 'watching now' };
        case 'stopped': return { state: 'done', words: `stopped at ${count} %` };
        case 'scrobbled': return { state: 'done', words: 'marked watched (as it ended)' };
        case 'waiting': return { state: 'pending', words: waitingWords(me) };
        case 'sent': return { state: 'done', words: 'marked watched' };
        case 'removed': return { state: 'done', words: 'marked unwatched' };
        case 'failed': return { state: 'failed', words: `failed: Trakt does not know this ${row.kind === 'movie' ? 'movie' : 'episode'}` };
        case 'imported': return { state: 'done', words: 'marked watched here' };
        case 'unwatched': return { state: 'done', words: 'marked unwatched here' };
        case 'position': return { state: 'done', words: `playback position: ${count} min` };
        case 'collection': return { state: 'done', words: 'added to the collection' };
        case 'uncollected': return { state: 'done', words: 'removed from the collection' };
        case 'summary': return { state: 'done', words: row.direction === 'from' ? 'marked watched here' : 'marked watched (one sync)' };
        default: return { state: 'done', words: row.state };
    }
};

/**
 * The direction mark (D182, guide `trakt-direction-mark.md`): Trakt's disc with the check turned into the direction, up sent to
 * Trakt and down brought from it, in Trakt's brand violet; pending a dashed ring in the theme's violet; failed a white cross on
 * Trakt's red. Its words are its accessible name and tooltip.
 */
const DirectionMark: FC<{ direction: 'to' | 'from'; state: MarkState }> = ({ direction, state }) => {
    let words = direction === 'to' ? 'Sent to Trakt' : 'Brought from Trakt';
    if (state === 'pending') words += ', not yet done';
    if (state === 'failed') words = 'Not sent to Trakt';
    const arrow = direction === 'to' ? ARROW_UP : ARROW_DOWN;
    return (
        <span className={`jfmod-traktMark jfmod-traktMark-${state}`} role='img' aria-label={words} title={words}>
            <svg className='jfmod-traktGlyph' viewBox='0 0 24 24' aria-hidden='true' focusable='false'>
                {state === 'pending' ? (
                    <>
                        <circle cx='12' cy='12' r='10.6' fill='none' stroke='currentColor' strokeWidth='2.6' strokeDasharray='5.2 3.1' />
                        <path d={arrow} fill='none' stroke='currentColor' strokeWidth='2.6' strokeLinecap='round' strokeLinejoin='round' />
                    </>
                ) : (
                    <>
                        <circle className='jfmod-traktGlyph-disc' cx='12' cy='12' r='12' />
                        <circle cx='12' cy='12' r='8.2' fill='none' stroke='#fff' strokeWidth='1.7' />
                        <path d={state === 'failed' ? CROSS : arrow} fill='none' stroke='#fff' strokeWidth='2.4' strokeLinecap='round' strokeLinejoin='round' />
                    </>
                )}
            </svg>
        </span>
    );
};

/** What the row names: the title in bold and its episode, or for a count row the count (D126). */
const mediaOf = (row: TraktMeActivity) => {
    const count = row.detail ?? 0;
    if (row.state === 'collection' || row.state === 'uncollected') return <b>{plural(count, 'title')}</b>;
    if (row.state === 'summary') return <b>{plural(count, 'title')}</b>;
    return <><b>{row.title}</b>{row.code ? ` ${row.code}` : ''}</>;
};

/** One title of Activity: the time in its own column, the direction mark in the next, then "media · action" (D125, D162, D182). */
const ActivityRow: FC<{ row: TraktMeActivity; me: TraktMe }> = ({ row, me }) => {
    const action = actionOf(row, me);
    return (
        <div className='jfmod-brow jfmod-traktItem' data-jfmod-trakt-item={`${row.direction}:${row.state}:${row.title}${row.code ? ' ' + row.code : ''}`}>
            <div className='jfmod-brow-main'>
                <span className='jfmod-traktLine'>
                    <span className='jfmod-traktTime'>{clock(row.at)}</span>
                    <DirectionMark direction={row.direction} state={action.state} />
                    <span className='jfmod-traktWhat'>
                        <span className='jfmod-traktMedia'>{mediaOf(row)}</span>
                        <span className='jfmod-traktSep'> · </span>
                        <span className={`jfmod-traktAction jfmod-traktAction-${action.state}`}>{action.words}</span>
                    </span>
                </span>
            </div>
        </div>
    );
};

/** The rows in one group per day under its pinned day band (D159), newest first. */
const activityRows = (me: TraktMe) => {
    const rows = me.activity ?? [];
    if (!rows.length) {
        return [<div key='none' className='jfmod-brow'><div className='jfmod-brow-main'><span className='jfmod-sub'>Nothing was sent to Trakt or brought from it in the last 30 days.</span></div></div>];
    }
    const days: { day: string; rows: TraktMeActivity[] }[] = [];
    for (const row of rows) {
        const day = dayOf(row.at);
        if (days[days.length - 1]?.day === day) days[days.length - 1].rows.push(row);
        else days.push({ day, rows: [row] });
    }
    return days.map(({ day, rows: titles }) => (
        <div key={day} className='jfmod-traktDayGroup'>
            <div className='jfmod-traktDay' role='heading' aria-level={4}>{day}</div>
            {titles.map(row => <ActivityRow key={`${row.direction}-${row.state}-${row.at}-${row.title}-${row.code ?? ''}`} row={row} me={me} />)}
        </div>
    ));
};

/** Activity's list on its own, for the personal Trakt page's own disclosure (D297). */
export const TraktActivityList: FC<{ me: TraktMe }> = ({ me }) =>
    <ScrollList label='Trakt activity, the last 30 days, newest first'>{activityRows(me)}</ScrollList>;

/** Activity, closed by default (D153): the person's titles of the last 30 days, from Trakt's own answers. */
export const TraktActivityGroup: FC<{ me: TraktMe }> = ({ me }) => {
    const [open, setOpen] = useState(false);
    const toggle = useCallback(() => setOpen(value => !value), []);
    return (
        <div className={'jfmod-group jfmod-traktActivity' + (open ? ' is-open' : '')} data-jfmod-trakt='activity'>
            <button type='button' className={flatButtonClass() + ' jfmod-activityToggle'} aria-expanded={open} onClick={toggle}>
                <ChevronRightIcon className='jfmod-activityChevron' aria-hidden='true' />
                <span className='jfmod-activityTitle'>Activity</span>
                <span className='jfmod-activityCount'>{plural(me.activity?.length ?? 0, 'title')} in the last 30 days</span>
            </button>
            {open && <ScrollList label='Trakt activity, the last 30 days, newest first'>{activityRows(me)}</ScrollList>}
        </div>
    );
};
