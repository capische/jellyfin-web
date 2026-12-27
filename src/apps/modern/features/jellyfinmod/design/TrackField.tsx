import React, { type FC, type ReactNode, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import focusManager from 'components/focusManager';
import inputManager from 'scripts/inputManager';
import { getKeyName } from 'scripts/keyboardNavigation';
import { isBackKey } from '../shell/dpadModals';
import { Icon, type IconName } from './Icon';
import { restBox } from './menuPosition';
import { DesignContext, quietLook, quietTracks } from './Root';

type TrackKind = 'v' | 'a' | 's';
interface ChooserTab { name: string; kind: string }

const KIND_ICON: Record<TrackKind, IconName> = { v: 'display', a: 'audio', s: 'subs' };
/** The strip's choosable fields, in Video, Audio, Subtitles order: the chooser's tabs, which are the controls themselves. */
const chooserTabs = (trigger: HTMLElement | null): ChooserTab[] => Array.from(trigger?.parentElement?.querySelectorAll<HTMLElement>('.seg.focusable[data-jfmod-kind]') ?? [])
    .map(field => ({ name: field.dataset.jfmodTrackField ?? '', kind: field.dataset.jfmodKind ?? '' }))
    .sort((a, b) => 'vas'.indexOf(a.kind) - 'vas'.indexOf(b.kind));

/**
 * Left/Right inside an open list: only the pending entry has a button (its X), walked from the entry; a choice row keeps the
 * focus (itself), so a TV remote never leaves the open list sideways.
 */
const sideStop = (row: HTMLElement, key: string) => {
    const stops = [row, ...Array.from(row.querySelectorAll<HTMLElement>('button.focusable'))];
    return stops[stops.indexOf(document.activeElement as HTMLElement) + (key === 'ArrowLeft' ? -1 : 1)] ?? (row.matches('.vrow') ? row : undefined);
};

/** The open list's arrow keys: Up and Down walk its rows (Up from the first returns to the field); Left and Right walk a pending
 * entry's X, and in the chooser they open the next control's list, the controls row being its tabs. */
type Chooser = { kind: string; tabs: ChooserTab[]; switchTo: (name: string) => void } | null;

/** Left and Right on a row of the computer's chooser open the tab beside this one, as the mockup's keys do. */
const switchTab = (event: React.KeyboardEvent<HTMLElement>, key: string, chooser: Chooser) => {
    if (!chooser || (key !== 'ArrowLeft' && key !== 'ArrowRight')) return false;
    const at = chooser.tabs.findIndex(tab => tab.kind === chooser.kind);
    const to = chooser.tabs[(at + (key === 'ArrowLeft' ? -1 : 1) + chooser.tabs.length) % chooser.tabs.length];
    event.preventDefault();
    event.stopPropagation();
    if (to && to.kind !== chooser.kind) chooser.switchTo(to.name);
    return true;
};

/** Up and Down walk the rows; Up from the first returns to the field (in the chooser, its control: the open tab). */
const verticalStop = (list: HTMLElement, row: HTMLElement, key: string, back: HTMLElement | null) => {
    const rows = Array.from(list.querySelectorAll<HTMLElement>('.vrow, .pend'));
    const destination = rows[rows.indexOf(row) + (key === 'ArrowUp' ? -1 : 1)];
    const next = destination?.matches('.vrow') ? destination : destination?.querySelector<HTMLElement>('button.focusable');
    return next ?? (key === 'ArrowUp' && row === rows[0] ? back : undefined);
};

/** Reveal a chooser row in its own list without scrolling the page or the clipped artwork behind it. */
const focusInChooser = (element: HTMLElement, chooser: HTMLElement) => {
    element.focus({ preventScroll: true });
    const scroller = chooser.querySelector<HTMLElement>('.clist');
    if (!scroller?.contains(element)) return;
    const row = element.getBoundingClientRect();
    const box = scroller.getBoundingClientRect();
    if (row.top < box.top) scroller.scrollTop -= box.top - row.top;
    else if (row.bottom > box.bottom) scroller.scrollTop += row.bottom - box.bottom;
};

/** The open list's arrow keys: rows up and down, a pending entry's X sideways, the chooser's tabs sideways from a row. */
const walkList = (event: React.KeyboardEvent<HTMLElement>, chooser: Chooser, trigger: HTMLElement | null) => {
    const key = getKeyName(event.nativeEvent);
    const row = (event.target as HTMLElement).closest<HTMLElement>('.vrow, .pend');
    if (!row || (row.matches('.vrow') && switchTab(event, key, chooser))) return;
    let next: HTMLElement | null | undefined;
    if (key === 'ArrowLeft' || key === 'ArrowRight') next = sideStop(row, key);
    if (key === 'ArrowUp' || key === 'ArrowDown') {
        next = verticalStop(event.currentTarget, row, key, trigger);
    }
    if (!next) return;
    event.preventDefault();
    event.stopPropagation();
    if (chooser) {
        focusInChooser(next, event.currentTarget);
    } else {
        focusManager.focus(next);
        next.scrollIntoView({ block: 'nearest' });
    }
};

/**
 * One row of controls (the user 2026-11-11, "remove word Subtitles - make it one row"): while the controls would wrap with the
 * field's name in its value, the row takes `jfmod-tight` and the value drops it (`Subtitles Off` → `Off`). Measured again when the
 * row or a control changes size.
 */
const useTightRow = (trigger: React.RefObject<HTMLElement>, active: boolean) => useLayoutEffect(() => {
    const row = trigger.current?.parentElement;
    if (!active || !row) return;
    const segs = () => Array.from(row.querySelectorAll<HTMLElement>(':scope > .seg'));
    const fit = () => {
        // A hidden page (a title page kept for Back) has no boxes to measure: keep the last fit until it shows again.
        if (!row.getClientRects().length) return;
        row.classList.remove('jfmod-tight');
        const boxes = segs().map(seg => seg.getBoundingClientRect());
        row.classList.toggle('jfmod-tight', boxes.some(box => box.top >= boxes[0].bottom - 1));
    };
    // Its first call comes before the paint and after the frame's own layout, so nothing is laid out for it alone (`afterLayout.ts`).
    // eslint-disable-next-line compat/compat -- Chromium 79 supports ResizeObserver; older engines measure now and on resize.
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(fit);
    if (!observer) fit();
    for (const node of [row, ...segs()]) observer?.observe(node);
    window.addEventListener('resize', fit);
    return () => {
        observer?.disconnect();
        window.removeEventListener('resize', fit);
        row.classList.remove('jfmod-tight');
    };
}, [trigger, active]);

/**
 * The list and its rail (the user 2026-11-09, B): while the rows do not fit, an s0 rail at the list's right edge with a chevron at
 * each end (shown while that end has more rows) and a thumb whose length and place are the visible part's; no native scroll bar.
 */
const ScrollRail: FC<{ name: string; children?: ReactNode }> = ({ name, children }) => {
    const list = useRef<HTMLDivElement>(null);
    const [view, setView] = useState({ top: 0, size: 1 });
    const measure = useCallback(() => {
        const node = list.current;
        if (!node) return;
        setView({ top: node.scrollTop / node.scrollHeight, size: node.clientHeight / node.scrollHeight });
    }, []);
    // The rows change with the tab and the selection; measure after each render of them, and when the window resizes.
    useLayoutEffect(measure, [children, measure]);
    useEffect(() => {
        window.addEventListener('resize', measure);
        return () => window.removeEventListener('resize', measure);
    }, [measure]);
    const fits = view.size > 0.999;
    const up = !fits && view.top > 0.001;
    const down = !fits && view.top + view.size < 0.999;
    const label = name.toLowerCase();
    return <div className={'cbox' + (fits ? '' : ' scrolls')}>
        <div ref={list} className='clist' role='listbox' aria-label={name} onScroll={measure}>{children}</div>
        {!fits && <div className='crail' role='img' aria-label={[up && `More ${label} above`, down && `More ${label} below`].filter(Boolean).join(', ')}>
            <Icon name='down' className={'up' + (up ? '' : ' off')} />
            <span className='ctrack'><span className='cthumb' style={{ top: view.top * 100 + '%', height: view.size * 100 + '%' }} /></span>
            <Icon name='down' className={down ? undefined : 'off'} />
        </div>}
    </div>;
};

/** A computer's quiet control (ds.t19): the kind's icon, the value, a chevron when there is a choice; plain and no focus stop without. */
interface QuietFieldProps {
    kind: TrackKind;
    name: string;
    enabled: boolean;
    open: boolean;
    onToggle: (event: React.MouseEvent) => void;
    onKeyDown: (event: React.KeyboardEvent) => void;
    children: ReactNode;
    /** The TV's list, inside its control. */
    sheet?: ReactNode;
}

const QuietField = React.forwardRef<HTMLDivElement, QuietFieldProps>(({ kind, name, enabled, open, onToggle, onKeyDown, children, sheet }, ref) => {
    if (!enabled) {
        return <div ref={ref} className={'seg ' + kind} data-jfmod-track-field={name} data-jfmod-kind={kind}>
            <Icon name={KIND_ICON[kind]} className='kicon' /><span className='val'>{children}</span>
        </div>;
    }
    return <div ref={ref} role='button' tabIndex={0} aria-haspopup='listbox' aria-expanded={open} aria-label={name} className={'seg ' + kind + ' focusable'}
        data-jfmod-track-field={name} data-jfmod-kind={kind} onClick={onToggle} onKeyDown={onKeyDown}>
        <Icon name={KIND_ICON[kind]} className='kicon' /><span className='val'>{children}</span><Icon name='down' className='chev' />{sheet}
    </div>;
});
QuietField.displayName = 'QuietField';

/**
 * ds2.js stripAt/seg: open lists are paper, inline on narrow screens, anchored to their cell otherwise. On a computer (ds.t19, the
 * user 2026-11-08; phone and tablet 2026-11-11) the field is a quiet control (its kind's icon, the value, a chevron) and its list
 * opens in one paper chooser under the strip with no head of its own (the user 2026-11-11): the controls row is its tabs, the open
 * control on the tint, and another control closes this list and opens its own.
 */
/** A click on the control that is not in its open list. */
const outsideList = (list: React.RefObject<HTMLDivElement>, toggle: () => void) => (event: React.MouseEvent) => {
    if (!list.current?.contains(event.target as Node)) toggle();
};

/** Where a quiet control's list goes: the computer's chooser and the phone's card list after it; the TV's list in it, as from the
 * captioned field (`.gpk .seg > .vlist`). */
const placeSheet = (sheet: ReactNode, quiet: boolean, inCard: boolean): [ReactNode, ReactNode] => (quiet || inCard ? [undefined, sheet] : [sheet, undefined]);

export const TrackField: FC<{ kind: TrackKind; name: string; value: ReactNode; enabled?: boolean; stacked: boolean;
    children?: ReactNode; onOpen?: () => void; onClose?: () => void; closeOnChoose?: boolean; title?: string; extra?: string;
    /** The value shown is not confirmed for what is selected yet (the TV's episode row, TVR21): it keeps the focus and does not open. */
    waiting?: boolean;
    /** The closed quiet value, where no caption names the field (`Subtitles Off`); `value` (`Off`, the icon naming it) while the
     * controls would not fit one row with it (`useTightRow`). */
    quietValue?: ReactNode }> = ({ kind, name, value, enabled = true, stacked, children, onOpen, onClose, closeOnChoose = true, title, extra, waiting, quietValue }) => {
    const device = useContext(DesignContext);
    // The list: the computer's one chooser, or the TV's own list; the trigger: the quiet control on every layout.
    const quiet = quietTracks(device);
    const look = quietLook(device);
    const [open, setOpen] = useState(false);
    const [tabs, setTabs] = useState<ChooserTab[]>([]);
    const [focus, setFocus] = useState(false);
    const trigger = useRef<HTMLDivElement>(null);
    const list = useRef<HTMLDivElement>(null);
    const focused = useRef<{ source?: string | null; track?: string | null; control?: string }>();
    useTightRow(trigger, look && !!quietValue);
    const close = useCallback(() => {
        setOpen(false);
        onClose?.();
    }, [onClose]);

    useEffect(() => {
        if (!open) return;
        const key = (event: KeyboardEvent) => {
            if (!isBackKey(getKeyName(event)) || event.defaultPrevented || document.querySelector('.dialogContainer .dialog, .historyportal')) return;
            event.preventDefault();
            event.stopPropagation();
            close();
            trigger.current?.focus();
        };
        const command = (event: Event) => {
            if ((event as CustomEvent<{ command?: string }>).detail?.command !== 'back' || event.defaultPrevented || document.querySelector('.dialogContainer .dialog, .historyportal')) return;
            event.preventDefault();
            close();
            trigger.current?.focus();
        };
        const outside = (event: Event) => {
            // A dialog opened from the list (Cancel Download's confirmation) owns the focus for a while; the list stays open so
            // the focus can return to its opener (Codex re-review of ds.t20, P2).
            if ((event.target as Element).closest('.historyportal, .dialogContainer')) return;
            if (!trigger.current?.contains(event.target as Node) && !list.current?.contains(event.target as Node)) close();
        };
        // The title head rises over the episode row while its list is open (titleTop.scss, jfmod-listOpen).
        const head = trigger.current?.closest('.jfmod-titleHead');
        head?.classList.add('jfmod-listOpen');
        window.addEventListener('keydown', key, true);
        document.addEventListener('pointerdown', outside);
        // The focus leaving the control and its list closes it, so Tab, or the TV remote's arrows, never leave a list open behind
        // the focus or two lists open (Codex reviews of ds.t19 and ds.t20, P2).
        document.addEventListener('focusin', outside);
        inputManager.on(window, command);
        return () => {
            head?.classList.remove('jfmod-listOpen');
            window.removeEventListener('keydown', key, true);
            document.removeEventListener('pointerdown', outside);
            document.removeEventListener('focusin', outside);
            inputManager.off(window, command);
        };
    }, [close, open, quiet]);
    useLayoutEffect(() => {
        if (!open || !list.current) return;
        // The TV's list is inside its control, which OK has just dipped (`showPress`): the dip ends as the list opens, or the list
        // would draw at .96 and its rows would move as it ended (ip.7).
        if (trigger.current?.contains(list.current)) trigger.current.style.transform = '';
        const selected = list.current.querySelector<HTMLElement>('[aria-selected=true]') ?? list.current.querySelector<HTMLElement>('.focusable');
        if (selected) {
            if (quiet) focusInChooser(selected, list.current);
            else focusManager.focus(selected);
            // The list opens with the current row in its middle (design A), the TV's too.
            const scroller = list.current.querySelector<HTMLElement>('.clist');
            if (scroller) {
                const row = selected.getBoundingClientRect();
                const box = scroller.getBoundingClientRect();
                scroller.scrollTop += row.top + row.height / 2 - (box.top + box.height / 2);
            }
        }
    }, [open, quiet]);
    // The chooser hangs from its own control, as wide as its rows, never past the column (design A, the user 2026-11-23); a phone's
    // is the column's width, as before. Placed again when its width changes (the rail's room arrives a render later) or the window's.
    useLayoutEffect(() => {
        const panel = list.current;
        const control = trigger.current;
        if (!open || !quiet || !panel || !control || device === 'phone') return;
        const place = () => {
            // The column, not the controls' row, which is only as wide as the controls.
            const strip = panel.parentElement?.getBoundingClientRect();
            const column = (panel.closest('.col') ?? panel.parentElement)?.getBoundingClientRect();
            if (!strip || !column) return;
            const box = restBox(control);
            const left = Math.max(column.left, Math.min(box.left, column.right - panel.offsetWidth));
            panel.style.left = left - strip.left + 'px';
            // Under its own control when the controls wrap onto a second line.
            panel.style.top = box.bottom - strip.top + 'px';
        };
        place();
        // eslint-disable-next-line compat/compat -- Chromium 79 supports ResizeObserver; older engines keep the resize fallback.
        const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(place);
        observer?.observe(panel);
        window.addEventListener('resize', place);
        return () => {
            observer?.disconnect();
            window.removeEventListener('resize', place);
        };
    }, [open, quiet, device]);
    useLayoutEffect(() => {
        if (!open || !focused.current || document.activeElement !== document.body) return;
        const was = focused.current;
        const rows = Array.from(list.current?.querySelectorAll<HTMLElement>('.vrow') ?? []);
        const row = rows.find(node => was.source ? node.dataset.jfmodMediaSourceId === was.source : node.dataset.jfmodTrack === was.track);
        const action = was.control && (row ?? list.current)?.querySelector<HTMLElement>(`[${was.control}]`);
        focusManager.focus(action || row || trigger.current);
    });
    const choose = (event: React.MouseEvent) => {
        event.stopPropagation();
        if (closeOnChoose && (event.target as HTMLElement).closest('[data-ds-choose]')) {
            close();
            trigger.current?.focus();
        }
    };
    // A dropdown over the page under its own field, stacked or not; only the phone opens it in the card (D197), right
    // under its field (`data-list` orders it there, since a portal appends it after the strip's last field).
    const inCard = stacked && document.documentElement.classList.contains('layout-mobile');
    const switchTo = (other: string) => {
        close();
        trigger.current?.parentElement?.querySelector<HTMLElement>(`.seg[data-jfmod-track-field="${other}"]`)?.click();
    };
    // Every layout's quiet controls draw design A's list (the TV's too, gate 2, the user 2026-11-23); only the computer, phone and
    // tablet have one chooser with tabs, the TV keeps its own list inside its control and its own keys.
    const sheet = open && <div ref={list} className={'vlist focuscontainer-y' + (look ? ' chooser' : '')} data-list={kind}
        role={look ? undefined : 'listbox'} aria-label={look ? undefined : name} tabIndex={-1} onClick={choose}
        onFocusCapture={event => {
            const target = event.target as HTMLElement;
            const row = target.closest<HTMLElement>('.vrow');
            focused.current = { source: row?.dataset.jfmodMediaSourceId, track: row?.dataset.jfmodTrack,
                control: target.hasAttribute('data-jfmod-pending-remove') ? 'data-jfmod-pending-remove' : undefined };
        }}
        onKeyDown={event => walkList(event, quiet ? { kind, tabs, switchTo } : null, trigger.current)}>{look ? <ScrollRail name={name}>{children}</ScrollRail> : children}</div>;
    const toggle = () => {
        if (!enabled || (waiting && !open)) return;
        if (open) {
            close();
            return;
        }
        // The computer chooser's tabs (only its quiet fields carry a kind, so elsewhere this is empty).
        setTabs(chooserTabs(trigger.current));
        onOpen?.();
        setOpen(true);
    };
    const keys = (event: React.KeyboardEvent) => {
        if (event.target === event.currentTarget && ['Enter', ' '].includes(event.key)) {
            event.preventDefault();
            toggle();
        }
    };
    const role = enabled ? 'button' : undefined;
    const control = enabled ? { tabIndex: 0, 'aria-haspopup': 'listbox' as const, 'aria-expanded': open } : {};
    if (look) {
        const [inner, after] = placeSheet(sheet, quiet, inCard);
        return <><QuietField ref={trigger} kind={kind} name={name} enabled={enabled} open={open}
            onToggle={outsideList(list, toggle)} sheet={inner}
            onKeyDown={keys}>{quietValue ? <><span className='jfmod-long'>{quietValue}</span><span className='jfmod-short'>{value}</span></> : value}</QuietField>{after}</>;
    }

    return <><div ref={trigger} role={role} {...control}
        className={'seg ' + kind + ' glassy' + (open || focus ? ' on' : '') + (enabled ? ' focusable' : '')}
        title={title} aria-label={name} data-jfmod-track-field={name}
        onFocus={event => { if (event.target === event.currentTarget) setFocus(true); }} onBlur={() => setFocus(false)}
        onClick={outsideList(list, toggle)}
        onKeyDown={keys}>
        <span className='cap'>{name}{extra && <span className='x'>{' · ' + extra}</span>}</span><span className='val'>{value}{enabled && <Icon name={open ? 'up' : 'down'} className='chev end' />}</span>
        {!inCard && sheet}
    </div>{inCard && sheet}</>;
};

export const ChooseRow: FC<{ selected: boolean; onChoose: () => void; title?: string; children: ReactNode; sourceId?: string; trackValue?: string }> = ({ selected, onChoose, title, children, sourceId, trackValue }) =>
    <div className={'vrow focusable' + (selected ? ' sel' : '')} tabIndex={0} role='option' aria-selected={selected} title={title}
        data-jfmod-track={trackValue} data-ds-choose='' data-jfmod-media-source-id={sourceId} onClick={onChoose}
        onKeyDown={event => {
            if (event.key === 'Enter' && event.target === event.currentTarget) {
                event.preventDefault();
                event.currentTarget.click();
            }
        }}
        onFocus={event => event.currentTarget.classList.add('foc')} onBlur={event => event.currentTarget.classList.remove('foc')}>{children}</div>;
