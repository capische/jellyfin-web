import type { BaseItemDto } from '@jellyfin/sdk/lib/generated-client';
import React, { type FC, type ReactNode, useEffect, useLayoutEffect, useState } from 'react';
import ResizeObserver from 'resize-observer-polyfill';
import datetime from 'scripts/datetime';

/*
 * The Play pill's parts, shared by Home's hero and the title pages. Apart from `SeriesEpisodes.tsx` so that the hero does not
 * bring the whole series page into the app's start (ip.10).
 */

/**
 * Play's watch progress (ds.t20, REVIEW.md round 5e/5f): the button filled from the left to position ÷ runtime in the primary,
 * the label drawn again on it in #101010. Only while the title, or the episode on the button, is part-way.
 */
export const partWay = (percent?: number): percent is number => !!percent && percent > 0 && percent < 100;
type Progressed = { UserData?: BaseItemDto['UserData']; RunTimeTicks?: number | null };
/** Where an item stopped, as a percentage of its runtime: nothing once watched or never started. */
export const playPercent = (item?: Progressed) => {
    const position = item?.UserData?.Played ? 0 : item?.UserData?.PlaybackPositionTicks ?? 0;
    return position && item?.RunTimeTicks ? 100 * position / item.RunTimeTicks : undefined;
};
/** Play's word for an item: Resume while it is part-way and not watched, the fill's own rule. */
export const playWord = (item?: Progressed) => (partWay(playPercent(item)) ? 'Resume' : 'Play');
export const PlayFill: FC<{ percent?: number; children: ReactNode }> = ({ percent, children }) => (partWay(percent) ?
    <span className='jfmod-playFill' aria-hidden='true' style={{ clipPath: `inset(0 ${100 - percent}% 0 0)` }}>{children}</span> : null);

/** The current time, renewed on each minute, so an `Ends` time moves on with the clock. */
const useMinute = () => {
    const [now, setNow] = useState(Date.now);
    useEffect(() => {
        let timer = 0;
        const next = () => {
            timer = window.setTimeout(() => {
                setNow(Date.now());
                next();
            }, 60_000 - Date.now() % 60_000 + 50);
        };
        next();
        return () => window.clearTimeout(timer);
    }, []);
    return now;
};

/**
 * The time beside Play in its own glass (S · split row, the user 2026-11-28; reviews/time-left, p=s): the length of what Play will
 * play, `24m left` part-way or the runtime (`40m`, `1h 40m`), over `Ends 11:21 PM` on the viewer's clock, renewed each minute.
 * Hidden widest lines (`8h 88m left`, `Ends 88:88 PM`) hold the width from first paint, so no time or minute moves anything; with
 * no runtime the lines are empty and the width is still held. Plain text, never a focus stop.
 */
/** What Play will play and when it ends: the length (`24m left` part-way, else the runtime) and `Ends 11:21 PM`, on the minute. */
export const usePlayTime = (ticks?: number | null, position?: number | null) => {
    const now = useMinute();
    if (!ticks) return { length: '', ends: '' };
    const left = Math.max(0, ticks - (position ?? 0));
    return {
        length: position ? datetime.getDisplayDuration(left) + ' left' : datetime.getDisplayDuration(ticks),
        ends: 'Ends ' + datetime.getDisplayTime(new Date(now + left / 10_000))
    };
};

export const PlayTime: FC<{ ticks?: number | null; position?: number | null }> = ({ ticks, position }) => {
    const { length, ends } = usePlayTime(ticks, position);
    return <span className='jfmod-playTime'>
        <span className='t1'><span className='jfmod-tg' aria-hidden='true'>8h 88m left</span><span>{length}</span></span>
        <span className='t2'><span className='jfmod-tg' aria-hidden='true'>Ends 88:88 PM</span><span>{ends}</span></span>
    </span>;
};

/** A length as the time lines write it (`40m`, `1h 40m`); none without one. */
export const runtimeText = (ticks?: number | null) => (ticks ? datetime.getDisplayDuration(ticks) : '');

/**
 * The TV's two small lines beside the main button, in every state of it (TVR20, the user 2026-12-12; mockup
 * reviews/tv-response/ux-mockup, idea 2): the time while there is something to play, the runtime over `Not Downloaded` or
 * `Unaired` when there is not, nothing while the button is on its way, and why a play failed (`bad`, idea 7). The hidden widest
 * forms hold the width in all of them, so the glass, and the actions' glass after it, never move.
 */
export const PillLines: FC<{ first: string; second: string; bad?: boolean }> = ({ first, second, bad }) => <span className={'jfmod-playTime' + (bad ? ' jfmod-bad' : '')} role={bad ? 'alert' : undefined}>
    <span className='t1'><span className='jfmod-tg' aria-hidden='true'>8h 88m left</span><span className='jfmod-tg jfmod-tgBad' aria-hidden='true'>Couldn’t play</span><span>{first}</span></span>
    <span className='t2'><span className='jfmod-tg' aria-hidden='true'>Ends 88:88 PM</span><span className='jfmod-tg' aria-hidden='true'>Not Downloaded</span><span>{second}</span></span>
</span>;

/**
 * The phone's time inside Play (the user, 2026-11-28, "looks good"; mockup p=s&layout=phone&pt=inside&pa=2): one small line under
 * the label, `5m left · Ends 11:21 PM`. Its widest form (the digits as 8s, `Ends 88:88 PM`) holds the width, so the minute never
 * moves the pill; no runtime, no line.
 */
export const PlaySmall: FC<{ ticks?: number | null; position?: number | null }> = ({ ticks, position }) => {
    const { length, ends } = usePlayTime(ticks, position);
    if (!length) return null;
    return <span className='jfmod-pin'><span className='jfmod-tg' aria-hidden='true'>{length.replace(/\d/g, '8') + ' · Ends 88:88 PM'}</span>
        <span>{length + ' · ' + ends}</span></span>;
};

/**
 * The phone's Play steps its small line down to Bφ⁻¹ when the row does not fit at Bφ^-0.5 (mockup `pis` b), measured after each
 * render and whenever the row or Play changes size. `ref` is the row, or holds it (`.jfmod-inside`).
 */
export const useInsideFit = (ref: React.RefObject<HTMLElement>, on: boolean) => {
    useLayoutEffect(() => {
        const row = ref.current?.matches('.jfmod-inside') ? ref.current : ref.current?.querySelector<HTMLElement>('.jfmod-inside');
        if (!on || !row) return;
        const fit = () => {
            row.dataset.pis = 'a';
            if (row.scrollWidth > row.clientWidth + 0.5) row.dataset.pis = 'b';
        };
        fit();
        // The row's own size, and Play's: its words change with the episode and the minute, the row's width does not.
        const observer = new ResizeObserver(fit);
        observer.observe(row);
        const play = row.querySelector('.play');
        if (play) observer.observe(play);
        return () => observer.disconnect();
    });
};

/** Where Play resumes an item: its position while part-way, else from the start. */
export const resumeTicks = (item?: Progressed) => (partWay(playPercent(item)) ? item?.UserData?.PlaybackPositionTicks ?? 0 : 0);

/** An episode's code, as Netflix writes it: `S2:E3` (the user kept it on 2026-11-26 over `S2:Ep.3`); a special is `Special 3`. */
export const episodeCode = (season: number | null | undefined, number: number | null | undefined) => {
    if (number == null) return '';
    return season && season > 0 ? `S${season}:E${number}` : `Special ${number}`;
};
