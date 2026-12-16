/* The Subtitles list's Style row and Style menu (ss.1, B2 with Astra's changes, approved by the user 2026-12-15; guide
   subtitle-style.md). The list holds the tracks; its last row, pinned under them, is Style with the current size and colour as a
   hint. OK opens the Style menu in the same list: a title row, a Size row of five chips, a Color row of three, and More Options,
   which opens the Subtitle Appearance panel. The chips preview on remote focus, OK commits, Back reverts and returns to the tracks. */
import React, { type FC, useLayoutEffect, useRef } from 'react';
import focusManager from 'components/focusManager';
import { Icon } from './Icon';
import { isBackKey } from '../shell/dpadModals';
import { COLOURS, QUICK_COLOURS, QUICK_SIZES, SIZES, choiceName, isRemoteFocus, styleHint, type SubtitleDraft } from '../integration/subtitleStyle';
import './subtitleStyle.scss';

// The letter A at five sizes: φ⁻¹, φ^-½, φ⁰, φ^½, φ¹ of the row's type.
const LETTER = [0.618, 0.786, 1, 1.272, 1.618];

export const StyleRow: FC<{ draft: SubtitleDraft; open: () => void; focus?: boolean }> = ({ draft, open, focus }) =>
    <div className='mi focusable jfmod-ssStyle' role='menuitem' tabIndex={0} data-id='jfmod-subtitleStyle'
        ref={node => {
            if (focus && node) setTimeout(() => focusManager.focus(node), 0);
        }}
        onClick={open} onKeyDown={event => {
            if (event.key === 'Enter') {
                event.preventDefault();
                open();
            }
        }}>
        <span className='tx0'>Style</span><span className='jfmod-ssHint'>{styleHint(draft.get())}</span><Icon name='right' className='nx' />
    </div>;

const enter = (fn: () => void) => (event: React.KeyboardEvent) => {
    if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        fn();
    }
};

export const StyleMenu: FC<{ draft: SubtitleDraft; back: () => void; more: () => void; focusMore?: boolean }> = ({ draft, back, more, focusMore }) => {
    const ref = useRef<HTMLDivElement>(null);
    const [, update] = React.useReducer((n: number) => n + 1, 0);
    const value = draft.get();
    useLayoutEffect(() => {
        // Entering lands on the current size (Astra's change); back from the panel, on More Options.
        const target = ref.current?.querySelector<HTMLElement>(focusMore ? '.jfmod-ssMore' : '.jfmod-ssSizes .on')
            ?? ref.current?.querySelector<HTMLElement>('.jfmod-ssSizes [data-v=""]');
        if (target) focusManager.focus(target);
    }, [focusMore]);
    // The dialog focuses its `autofocus` stop when it opens (on More Options when the panel brings the menu back).
    const auto = (on: boolean) => (node: HTMLElement | null) => {
        if (on) node?.setAttribute('autofocus', '');
        else node?.removeAttribute('autofocus');
    };
    const chip = (key: string, v: string, label: string, body: React.ReactNode) =>
        <span key={v} ref={auto(!focusMore && key === 'textSize' && value[key] === v)} className={'focusable jfmod-ssChip' + (value[key] === v ? ' on' : '')} role='menuitemradio' tabIndex={0}
            aria-checked={value[key] === v} aria-label={label} data-v={v}
            onFocus={() => {
                if (isRemoteFocus()) draft.preview(key, v);
            }}
            onClick={() => {
                draft.commit(key, v);
                update();
            }}
            onKeyDown={enter(() => {
                draft.commit(key, v);
                update();
            })}>{body}</span>;
    return <div ref={ref} className='jfmod-ssMenu'>
        <div className='mi focusable jfmod-ssTitle' role='menuitem' tabIndex={0} onFocus={draft.revert} onClick={back} onKeyDown={enter(back)}>
            <Icon name='prev' className='jfmod-ssBack' /><span className='tx0'>Subtitle Style</span></div>
        <div className='mhr' />
        <div className='jfmod-ssRow jfmod-ssSizes' role='group' aria-label='Size'><span className='tx0'>Size</span><span className='jfmod-ssChips'>
            {QUICK_SIZES.map((v, i) => chip('textSize', v, choiceName(SIZES, v), <b style={{ fontSize: LETTER[i] + 'em' }}>A</b>))}</span></div>
        <div className='jfmod-ssRow jfmod-ssColours' role='group' aria-label='Color'><span className='tx0'>Color</span><span className='jfmod-ssChips'>
            {QUICK_COLOURS.map(v => chip('textColor', v, choiceName(COLOURS, v), <span className='jfmod-ssDot' style={{ backgroundColor: v }} />))}</span></div>
        <div className='mhr' />
        <div ref={auto(!!focusMore)} className='mi focusable jfmod-ssMore' role='menuitem' tabIndex={0} onFocus={draft.revert} onClick={more} onKeyDown={enter(more)}>
            <Icon name='gear' /><span className='tx0'>More Options</span><Icon name='right' className='nx' /></div>
    </div>;
};

/** The Style menu's remote keys, taken before the dialog's own (design/dialogHost.tsx): Up and Down move between the title, the Size
 * row, the Color row and More Options, landing on a row's current value; Left and Right walk a row and stop at its ends; Back
 * reverts and returns to the tracks. Answers whether it took the key. */
export const styleKeys = (root: HTMLElement | null, name: string, back: () => void) => {
    if (!root) return false;
    if (isBackKey(name)) {
        back();
        return true;
    }
    const rows: HTMLElement[][] = [
        Array.from(root.querySelectorAll<HTMLElement>('.jfmod-ssTitle')),
        Array.from(root.querySelectorAll<HTMLElement>('.jfmod-ssSizes .jfmod-ssChip')),
        Array.from(root.querySelectorAll<HTMLElement>('.jfmod-ssColours .jfmod-ssChip')),
        Array.from(root.querySelectorAll<HTMLElement>('.jfmod-ssMore'))
    ];
    const active = document.activeElement as HTMLElement | null;
    const row = rows.findIndex(r => r.includes(active as HTMLElement));
    if (row < 0) return false;
    let next: HTMLElement | undefined;
    if (name === 'ArrowUp' || name === 'ArrowDown') {
        const target = rows[row + (name === 'ArrowUp' ? -1 : 1)];
        next = target?.find(el => el.classList.contains('on')) ?? target?.find(el => el.dataset.v === '') ?? target?.[0];
    } else if (name === 'ArrowLeft' || name === 'ArrowRight') {
        next = rows[row][rows[row].indexOf(active as HTMLElement) + (name === 'ArrowLeft' ? -1 : 1)];
    } else {
        return false;
    }
    if (next) focusManager.focus(next);
    return true;
};
