/* eslint-disable react/no-array-index-key -- the views and the one open list of tracks never change order. */
/* The player's Subtitles menu (ss.6, approved by the user 2026-12-18; guide subtitle-style.md, mockup reviews/second-subtitles round 6):
   one column under a title line, with four views: the tracks, the second subtitle's tracks (Dual), and the Appearance of each
   (Size, Color and More Options, which opens the Subtitle Appearance panel). A style row is one stop: Left and Right step its value
   and the subtitle shows it at once, OK keeps it, and leaving the row or closing the menu drops it. The pointer keeps what it
   clicks; hover changes nothing. */
import React, { type FC, type ReactNode, useLayoutEffect, useReducer, useRef, useState } from 'react';
import focusManager from 'components/focusManager';
import globalize from 'lib/globalize';
import { DualLetters, Icon, Letters } from './Icon';
import { isBackKey } from '../shell/dpadModals';
import { COLOURS, QUICK_COLOURS, QUICK_SIZES, SIZES, choiceName, createDraft, type SubtitleDraft, type SubtitleProfile, type secondSubtitles } from '../integration/subtitleStyle';
import './subtitleStyle.scss';

type Row = 'size' | 'color';
const ROWS = {
    size: { key: 'textSize', label: 'LabelSize', list: QUICK_SIZES, all: SIZES },
    color: { key: 'textColor', label: 'Color', list: QUICK_COLOURS, all: COLOURS }
} as const;
// The three anchors drawn as the letter A, at φ^-½, φ^½ and φ of the row's type; the steps between are dots.
const ANCHORS: Record<number, number> = { 0: 0.786, 3: 1.272, 6: 1.618 };

/** A value's place for stepping: a size by its place among all sizes, so a size saved in the panel that has no step here (Smaller)
 * steps to its neighbours; a colour by its step, and one with none (a grey) steps Right to the first. */
const rank = (row: Row, value: string) => row === 'size' ? SIZES.findIndex(choice => choice[0] === value) : QUICK_COLOURS.indexOf(value);

/** The next step in a direction, or none past the row's end. */
const neighbour = (row: Row, value: string, right: boolean) => {
    const here = rank(row, value);
    const list = ROWS[row].list as readonly string[];
    if (right) return list.find(v => rank(row, v) > here);
    return [...list].reverse().find(v => rank(row, v) >= 0 && rank(row, v) < here);
};

/** What the sheet (ActionSheet.tsx) and the menu share: the second subtitle's list when a pair is possible, the Appearance view the
 * menu opens on when the panel closes, the open view's draft, its keys (taken before the dialog's) and placing it by its control. */
export type SubtitleMenuHooks = {
    second: ReturnType<typeof secondSubtitles>;
    start?: SubtitleProfile;
    draft?: SubtitleDraft;
    more: (profile: SubtitleProfile) => void;
    key?: (name: string) => boolean;
    place?: () => void;
};

/** A track list too long for the menu ends on a whole row. */
export const wholeRows = (sheet: HTMLElement) => {
    const box = sheet.querySelector<HTMLElement>('.jfmod-ssTracks');
    if (!box?.firstElementChild) return;
    box.style.height = '';
    const row = parseFloat(getComputedStyle(box.firstElementChild).height);
    const high = parseFloat(getComputedStyle(box).height);
    if (box.scrollHeight > high + 1) box.style.height = Math.floor(high / row + 0.01) * row + 'px';
    (box.querySelector('.mi:focus') ?? box.querySelector('.mi.sel'))?.scrollIntoView({ block: 'nearest' });
};

const enter = (run: () => void) => (event: React.KeyboardEvent) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    run();
};

/** A title line's button; without `run` it only takes its room, in the sizer. */
const TitleButton: FC<{ stop: string; label?: string; on?: boolean; run?: () => void; children: ReactNode }> = ({ stop, label, on, run, children }) =>
    <div className={`jfmod-ssBtn jfmod-ssBtn-${stop}${run ? ' focusable' : ''}`} role='button' tabIndex={run ? 0 : undefined} data-stop={run && stop}
        title={label} aria-label={on ? `${label}, ${globalize.translate('On')}` : label} onClick={run} onKeyDown={run && enter(run)}>{children}{on && <i />}</div>;

type View = { second: boolean; look: boolean };
const VIEWS: View[] = [{ second: false, look: false }, { second: true, look: false }, { second: false, look: true }, { second: true, look: true }];

const profileOf = (view: View): SubtitleProfile => view.second ? 'secondary' : 'primary';

/** One level back, and the button that led here. */
const upFrom = (view: View): [View, string] => view.look ? [{ ...view, look: false }, 'look'] : [{ second: false, look: false }, 'dual'];

/** A view's title line: where you are at the left, where you can go at the right. Without `open` it is the sizer's copy. */
const TitleLine: FC<{ title: string; view: View; second: SubtitleMenuHooks['second']; open?: (view: View, stop?: string) => void }> = ({ title, view, second, open }) => {
    const appearance = globalize.translate('Appearance');
    const dual = globalize.translate('DualSubtitles');
    const name = view.second ? dual : title;
    const go = (next: View, stop?: string) => open && (() => open(next, stop));
    const look = <TitleButton stop='look' label={view.second ? `${dual} \u00b7 ${appearance}` : appearance} run={go({ ...view, look: true })}>
        {view.second ? <DualLetters /> : <Letters />}</TitleButton>;
    if (view.look || view.second) {
        return <div className='jfmod-ssHead'>
            <TitleButton stop='back' run={go(...upFrom(view))}><Icon name='left' /><span>{view.look ? `${name} \u00b7 ${appearance}` : name}</span></TitleButton>
            {!view.look && look}
        </div>;
    }
    return <div className='jfmod-ssHead'>
        <span className='cap0'>{title}</span>
        {second && <TitleButton stop='dual' label={dual} on={second.on} run={go({ second: true, look: false })}>
            <Icon name='subs' /><span>{globalize.translate('Dual')}</span></TitleButton>}
        {look}
    </div>;
};

/** An arrow's next stop. Up and Down: one loop of the title line and the rows; Left and Right: the title line's left and right button. */
const arrowTo = (name: string, look: boolean, bar: HTMLElement[], stops: HTMLElement[], first: HTMLElement): HTMLElement | undefined => {
    const active = document.activeElement as HTMLElement;
    const by = name === 'ArrowDown' || name === 'ArrowRight' ? 1 : -1;
    const inBar = bar.indexOf(active);
    if (name === 'ArrowUp' || name === 'ArrowDown') {
        if (inBar >= 0) return by > 0 ? first : stops[stops.length - 1];
        return stops[stops.indexOf(active) + by] ?? bar[0];
    }
    if (inBar >= 0) return bar[inBar + by];
    if (look) return;
    // With no pair possible the title line has no left button.
    if (by > 0) return bar[bar.length - 1];
    return bar.length > 1 ? bar[0] : undefined;
};

export const SubtitleMenu: FC<{ title: string; hooks: SubtitleMenuHooks; names: string[]; rows: ReactNode; secondRows?: ReactNode }> = ({ title, hooks, names, rows, secondRows }) => {
    const [view, setView] = useState<View>({ second: hooks.start === 'secondary', look: !!hooks.start });
    const [pend, setPend] = useState<{ row: Row; value: string } | null>(null);
    const [, update] = useReducer((n: number) => n + 1, 0);
    const column = useRef<HTMLDivElement>(null);
    // The stop a change of view leaves the focus on: a title button, or the view's first place (its current track, or Size).
    const focusOn = useRef<string>();
    const { draft, second } = hooks;
    const profile = profileOf(view);
    const keptOf = (row: Row) => String(draft?.get()[ROWS[row].key] ?? '');
    const valueOf = (row: Row) => pend?.row === row ? pend.value : keptOf(row);
    const drop = () => {
        draft?.revert();
        setPend(null);
    };
    const step = (row: Row, value: string) => {
        if (value === keptOf(row)) return drop();
        draft?.preview(ROWS[row].key, value);
        setPend({ row, value });
    };
    const keep = (row: Row, value: string) => {
        draft?.commit(ROWS[row].key, value);
        setPend(null);
        update();
    };
    const open = (next: View, stop = 'first') => {
        drop();
        hooks.draft = next.look ? createDraft(profileOf(next)) : undefined;
        focusOn.current = stop;
        setView(next);
    };

    const all = (selector: string) => Array.from(column.current?.querySelectorAll<HTMLElement>(selector) ?? []);
    const first = () => all('.jfmod-ssTracks .mi.sel')[0] ?? all('.jfmod-ssTracks .mi, .jfmod-ssRow')[0];
    const focus = (stop?: HTMLElement) => {
        if (!stop) return;
        focusManager.focus(stop);
        stop.scrollIntoView({ block: 'nearest' });
    };
    useLayoutEffect(() => {
        if (!focusOn.current) return;
        // The foot and the width stay, the height is the view's own.
        hooks.place?.();
        focus(all(`[data-stop="${focusOn.current}"]`)[0] ?? first());
        // eslint-disable-next-line react-hooks/exhaustive-deps -- only a change of view moves the focus.
    }, [view]);

    // The remote's keys, taken before the dialog's (design/dialogHost.tsx). Up and Down: one loop of the rows and the title line.
    // Left and Right: a step on Size and Color, else the title line's left and right button (arrowTo). Back: one view back.
    hooks.key = name => {
        if (isBackKey(name)) {
            if (!view.second && !view.look) return false;
            open(...upFrom(view));
            return true;
        }
        if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(name)) return false;
        const row = (document.activeElement as HTMLElement).dataset.row as Row | undefined;
        if (row && (name === 'ArrowLeft' || name === 'ArrowRight')) {
            const next = neighbour(row, valueOf(row), name === 'ArrowRight');
            if (next !== undefined) step(row, next);
            return true;
        }
        drop();
        focus(arrowTo(name, view.look, all('.jfmod-ssHead .focusable'), all('.jfmod-ssTracks .mi, .jfmod-ssRow, .jfmod-ssMore'), first()));
        return true;
    };

    const mark = (row: Row, value: string, index: number) => {
        if (row === 'color') return <span className='jfmod-ssDot' style={{ backgroundColor: value }} />;
        return ANCHORS[index] ? <b style={{ fontSize: ANCHORS[index] + 'em' }}>A</b> : <i />;
    };
    const slider = (row: Row) => {
        const { label, list, all: choices } = ROWS[row];
        const name = globalize.translate(label);
        const value = valueOf(row);
        // The pointer keeps the value it clicks at once (it has no preview).
        const click = (event: React.MouseEvent<HTMLDivElement>) => {
            const cell = (event.target as HTMLElement).closest<HTMLElement>('[data-v]');
            if (cell) keep(row, cell.dataset.v ?? '');
            focusManager.focus(event.currentTarget);
        };
        return <div className={'focusable jfmod-ssRow' + (pend?.row === row ? ' jfmod-ssPend' : '')} role='slider' tabIndex={0} data-row={row}
            aria-label={name} aria-valuemin={1} aria-valuemax={list.length} aria-valuenow={list.indexOf(value) + 1}
            aria-valuetext={choiceName(choices, value)} onClick={click} onKeyDown={event => {
                // OK keeps the step.
                if (event.key === 'Enter' && pend?.row === row) {
                    event.preventDefault();
                    keep(row, pend.value);
                }
            }}>
            <span className='jfmod-ssLabel'><span>{name}</span><span className='jfmod-ssValue'>{choiceName(choices, value)}</span></span>
            <span className='jfmod-ssTrack'>{list.map((v, i) =>
                <span key={v} className={'jfmod-ssCell' + (v === value ? ' on' : '') + (pend?.row === row && v === keptOf(row) ? ' kept' : '')}
                    data-v={v} aria-label={choiceName(choices, v)}>{mark(row, v, i)}</span>)}</span>
        </div>;
    };

    const more = () => {
        drop();
        hooks.more(profile);
    };

    const tracks = <div key={profile} className='jfmod-ssTracks'>{view.second ? secondRows : rows}</div>;
    return <div ref={column} className='jfmod-ssCol'>
        <TitleLine title={title} view={view} second={second} open={open} />
        {view.look ? <>
            {slider('size')}
            {slider('color')}
            <div className='mi focusable jfmod-ssMore' role='menuitem' tabIndex={0} ref={node => {
                if (hooks.start) node?.setAttribute('autofocus', '');
            }} onClick={more} onKeyDown={enter(more)}><span className='tx0'>{globalize.translate('MoreOptions')}</span><Icon name='right' /></div>
        </> : tracks}
        {/* Every view takes the widest one's width: their title lines and the track names, with no height. */}
        <div className='jfmod-ssSizer' aria-hidden='true'>
            {VIEWS.filter(of => second || !of.second).map((of, i) => <TitleLine key={i} title={title} view={of} second={second} />)}
            {names.map((name, i) => <div key={i} className='mi'><span className='tx0'>{name}</span></div>)}
        </div>
    </div>;
};
/* eslint-enable react/no-array-index-key */
