/* The Subtitles list's Style column (ss.3, "Idea 3 refined", approved by the user 2026-12-16 with Tiniest as the first size; guide
   subtitle-style.md, mockup reviews/subtitle-appearance design D). The list splits in two: the tracks on the left, Style on the
   right with the gear (the Subtitle Appearance panel) at its top right and two slider rows, Size (seven steps, A · · A · · A) and
   Color (six). A row is one stop: Left and Right step its value and the subtitle shows it at once, OK keeps it, and Back, leaving
   the row or closing the list drops it. The pointer keeps what it clicks; hover changes nothing. */
import React, { type FC, useReducer, useState } from 'react';
import focusManager from 'components/focusManager';
import { Icon } from './Icon';
import { isBackKey } from '../shell/dpadModals';
import { COLOURS, QUICK_COLOURS, QUICK_SIZES, SIZES, choiceName, type SubtitleDraft } from '../integration/subtitleStyle';
import './subtitleStyle.scss';

type Row = 'size' | 'color';
const ROWS = {
    size: { key: 'textSize', label: 'Size', list: QUICK_SIZES, all: SIZES },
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

/** A track's keys: Up and Down walk the tracks (round, as every list), Right crosses to Size, Left stays. */
const trackKey = (name: string, tracks: HTMLElement[], at: number, size?: HTMLElement) => {
    if (name === 'ArrowRight') {
        if (size) focusManager.focus(size);
        return true;
    }
    if (name === 'ArrowUp' || name === 'ArrowDown') {
        const next = tracks[(at + (name === 'ArrowUp' ? -1 : 1) + tracks.length) % tracks.length];
        focusManager.focus(next);
        next.scrollIntoView({ block: 'nearest' });
        return true;
    }
    return name === 'ArrowLeft';
};

export type StyleKeys = { handle?: (name: string) => boolean };

export const StyleColumn: FC<{ draft: SubtitleDraft; keys: StyleKeys; more: () => void; gearFirst: boolean }> = ({ draft, keys, more, gearFirst }) => {
    const [pend, setPend] = useState<{ row: Row; value: string } | null>(null);
    const [, update] = useReducer((n: number) => n + 1, 0);
    const [column, setColumn] = useState<HTMLDivElement | null>(null);
    const kept = draft.get();
    const keptOf = (row: Row) => String(kept[ROWS[row].key] ?? '');
    const valueOf = (row: Row) => pend?.row === row ? pend.value : keptOf(row);
    const drop = () => {
        draft.revert();
        setPend(null);
    };
    const step = (row: Row, value: string) => {
        if (value === keptOf(row)) return drop();
        draft.preview(ROWS[row].key, value);
        setPend({ row, value });
    };
    const keep = (row: Row, value: string) => {
        draft.commit(ROWS[row].key, value);
        setPend(null);
        update();
    };

    // The remote's keys, taken before the dialog's (design/dialogHost.tsx). Tracks: Up and Down walk them, Right crosses to Size.
    // Style: Up and Down move between the gear, Size and Color (leaving a row drops its step); Left and Right step the value;
    // Left at the first value or on the gear, and Back, return to the current track.
    keys.handle = name => {
        const menu = column?.closest('.pmenu');
        const active = document.activeElement as HTMLElement;
        const tracks = Array.from(menu?.querySelectorAll<HTMLElement>('.jfmod-ssTracks .mi') ?? []);
        const stops = Array.from(column?.querySelectorAll<HTMLElement>('.jfmod-ssGear, .jfmod-ssRow') ?? []);
        if (tracks.includes(active)) return trackKey(name, tracks, tracks.indexOf(active), stops[1]);
        const stop = stops.indexOf(active);
        if (stop < 0) return false;
        const toTrack = () => {
            drop();
            const current = tracks.find(track => track.classList.contains('sel')) ?? tracks[0];
            if (current) focusManager.focus(current);
            return true;
        };
        if (isBackKey(name)) return toTrack();
        if (name === 'ArrowUp' || name === 'ArrowDown') {
            const next = stops[stop + (name === 'ArrowUp' ? -1 : 1)];
            if (next) {
                drop();
                focusManager.focus(next);
            }
            return true;
        }
        const row = active.dataset.row as Row | undefined;
        if (!row) return name === 'ArrowLeft' ? toTrack() : name === 'ArrowRight';
        return rowKey(row, name, toTrack);
    };
    // A style row's arrows: Left and Right step, Left past the first value returns to the track (OK is the row's own key).
    const rowKey = (row: Row, name: string, toTrack: () => boolean) => {
        if (name !== 'ArrowLeft' && name !== 'ArrowRight') return false;
        const next = neighbour(row, valueOf(row), name === 'ArrowRight');
        if (next !== undefined) step(row, next);
        else if (name === 'ArrowLeft') return toTrack();
        return true;
    };

    const mark = (row: Row, value: string, index: number) => {
        if (row === 'color') return <span className='jfmod-ssDot' style={{ backgroundColor: value }} />;
        return ANCHORS[index] ? <b style={{ fontSize: ANCHORS[index] + 'em' }}>A</b> : <i />;
    };
    const slider = (row: Row) => {
        const { label, list, all } = ROWS[row];
        const value = valueOf(row);
        // The pointer keeps the value it clicks at once (it has no preview).
        const click = (event: React.MouseEvent<HTMLDivElement>) => {
            const cell = (event.target as HTMLElement).closest<HTMLElement>('[data-v]');
            if (cell) keep(row, cell.dataset.v ?? '');
            focusManager.focus(event.currentTarget);
        };
        return <div className={'focusable jfmod-ssRow' + (pend?.row === row ? ' jfmod-ssPend' : '')} role='slider' tabIndex={0} data-row={row}
            aria-label={label} aria-valuemin={1} aria-valuemax={list.length} aria-valuenow={list.indexOf(value) + 1}
            aria-valuetext={choiceName(all, value)} onClick={click} onKeyDown={event => {
                // OK keeps the step.
                if (event.key === 'Enter' && pend?.row === row) {
                    event.preventDefault();
                    keep(row, pend.value);
                }
            }}>
            <span className='jfmod-ssLabel'><span>{label}</span><span className='jfmod-ssValue'>{choiceName(all, value)}</span></span>
            <span className='jfmod-ssTrack'>{list.map((v, i) =>
                <span key={v} className={'jfmod-ssCell' + (v === value ? ' on' : '') + (pend?.row === row && v === keptOf(row) ? ' kept' : '')}
                    data-v={v} aria-label={choiceName(all, v)}>{mark(row, v, i)}</span>)}</span>
        </div>;
    };

    return <div ref={setColumn} className='jfmod-ssCol jfmod-ssStyleCol'>
        <div className='jfmod-ssHead'><span className='cap0'>Style</span>
            <span className='focusable jfmod-ssGear' role='button' tabIndex={0} aria-label='More Options'
                ref={node => {
                    if (gearFirst) node?.setAttribute('autofocus', '');
                }}
                onClick={more} onKeyDown={event => {
                    if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        more();
                    }
                }}><Icon name='gear' /></span></div>
        {slider('size')}
        {slider('color')}
    </div>;
};
