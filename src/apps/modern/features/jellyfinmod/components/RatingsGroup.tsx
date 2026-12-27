import React, { type FC, useCallback, useContext, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';

import layoutManager from 'components/layoutManager';
import inputManager from 'scripts/inputManager';

import { formatValue, formatVotes, isKnownScale, provenance, ratingName, SOURCE_LONG, tooltipLines } from '../constants/ratings';
import type { Rating, RatingSource } from '../types/ratings';
import RatingIcon from './RatingIcon';
import { DesignContext } from '../design/Root';
import { DesignRatings } from '../design/Ratings';
import { ratingHref, type RatingTitle } from '../utils/ratingLinks';
import './ratings.scss';

interface RatingsGroupProps {
    /** The title's ratings; undefined while unknown. */
    ratings: Rating[] | undefined;
    title?: RatingTitle;
    /** The sources ticked, in their order: the row shows those among IMDb, Rotten Tomatoes and Trakt; the popup shows all of them. */
    sources: RatingSource[];
    /** Whether the answer (or the decision that there is none) has arrived. */
    ready: boolean;
    /** Whether the group may exist at all here (a movie or series, ratings on, a plugin with ratings); undefined while unknown. */
    wanted: boolean | undefined;
    /** The stock star this page shows in place of IMDb, when it is not upstream's (the file-less page's own TMDB star). */
    ownStar?: boolean;
    /** With `ownStar`: told whether the page's own star should give way, from the same decision that hides upstream's. */
    onHidesStar?: (hides: boolean) => void;
    /** The plugin is fetching the title's ratings (ds.t16): a spinner in the pill and a "Fetching…" row in the popup. */
    fetching?: boolean;
}

/** The sources the row shows, in the row's order (IMDb where the stock star was, Rotten Tomatoes where the tomato was, Trakt). */
const INLINE_SOURCES: RatingSource[] = ['imdb', 'tomatoes_critic', 'tomatoes_audience', 'trakt'];

/** The widest each inline value can be, for the space reserved before the answer arrives. */
const STAND_IN: Rating[] = [
    { source: 'imdb', value: 10, scale: 'ten', provider: 'mdblist', stale: false },
    { source: 'tomatoes_critic', value: 100, scale: 'percent', provider: 'mdblist', stale: false },
    { source: 'tomatoes_audience', value: 100, scale: 'percent', provider: 'mdblist', stale: false },
    { source: 'trakt', value: 100, scale: 'percent', provider: 'mdblist', stale: false }
];

/**
 * When none of the row's sources is ticked, the row shows the first ticked rating the title has, so the popup stays reachable;
 * the space reserved for it is the widest of the ticked others at their longest values (laid out on top of each other).
 */
const FALLBACK_STAND_INS: Rating[] = [
    { source: 'tmdb', value: 100, scale: 'percent', provider: 'mdblist', stale: false },
    { source: 'metacritic', value: 100, scale: 'percent', provider: 'mdblist', stale: false },
    { source: 'metacritic_user', value: 10, scale: 'ten', provider: 'mdblist', stale: false },
    { source: 'letterboxd', value: 5, scale: 'five', provider: 'mdblist', stale: false },
    { source: 'rogerebert', value: 4, scale: 'four', provider: 'mdblist', stale: false }
];

/** The reserve's key when it was measured for the fallback (any one of the other sources). */
const FALLBACK_KEY = 'fallback';

/** Whether focus already sits after `node` in the page, where a change above it would move it. */
const focusIsPast = (node: Element | null | undefined) => {
    const active = document.activeElement;
    if (!node || !active || active === document.body || !active.isConnected || node.contains(active)) return false;
    return (node.compareDocumentPosition(active) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
};

/**
 * What shows in the row: IMDb, Rotten Tomatoes critics and audience, Trakt, in the row's order; when none of them has a value,
 * the first rating there is, if the space for one was reserved.
 */
const inlineOf = (shown: Rating[], fallback: boolean) => {
    const inline = INLINE_SOURCES.map(source => shown.find(rating => rating.source === source)).filter((rating): rating is Rating => !!rating);
    return inline.length || !fallback ? inline : shown.slice(0, 1);
};

/** What a list shows, as a comparable key: a new answer with the same key changes nothing on screen. */
const keyOf = (list: Rating[]) => list.map(rating => [rating.source, rating.value, rating.votes ?? '', rating.fetchedAt ?? '', rating.stale, rating.url ?? ''].join(':')).join('|');

/**
 * What may show at all: the sources ticked (the user's own choice, else the server's default; user decision 9), in their
 * order. A source not ticked appears nowhere — not in the row, not in the popup.
 */
const enabledOf = (all: Rating[], sources: RatingSource[]) =>
    sources.map(source => all.find(rating => rating.source === source)).filter((rating): rating is Rating => !!rating);

/** One inline rating: its mark over its value (a percent value marked, so its "%" can hang after the digits). */
const Item: FC<{ rating: Rating }> = ({ rating }) => <span className={'jfmod-groupItem' + (rating.stale ? ' jfmod-groupItem-stale' : '')}
    data-jfmod-rating={rating.source}>
    <RatingIcon rating={rating} />
    <span className={'jfmod-groupValue' + (rating.scale === 'percent' ? ' jfmod-groupValue-percent' : '')}>{formatValue(rating)}</span>
</span>;

/**
 * The row's ratings, each with its own mark (Rotten Tomatoes critics' tomato and audience's popcorn apart); the fallback's
 * stand-ins stacked, so the space is the widest one's.
 */
const RowItems: FC<{ list: Rating[]; stack: boolean }> = ({ list, stack }) => {
    const items = list.map(rating => <Item key={rating.source} rating={rating} />);
    return <span className={stack ? 'jfmod-groupStack' : 'jfmod-groupItems'}>{items}</span>;
};

/**
 * The popup (user decision 13): one compact row per ticked rating — its mark, its value, its votes — in aligned columns, exactly
 * as wide as its mark/value/count columns, centered on the group and clamped to the viewport. Rows never wrap. Where a value came from and when is the row's native title and, for a screen reader, hidden text; a value older than
 * the refresh window is dimmed.
 */
const Popup: FC<{ list: Rating[]; id: string; anchor: Element; open: boolean; href: (rating: Rating) => string | undefined; popup: ReturnType<typeof usePopup>; onBlur: (event: React.FocusEvent) => void }> = ({ list, id, anchor, open, href, popup, onBlur }) => {
    const box = useRef<HTMLDivElement>(null);
    const [visible, setVisible] = useState(open);
    useEffect(() => {
        if (open) {
            setVisible(true);
            return;
        }
        let duration = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 146 : 236;
        if (layoutManager.tv) duration = 0;
        const timer = window.setTimeout(() => setVisible(false), duration);
        return () => window.clearTimeout(timer);
    }, [open]);
    useLayoutEffect(() => {
        const place = () => {
            const tip = box.current;
            if (!tip) return;
            const rect = anchor.getBoundingClientRect();
            const gap = 0.382 * parseFloat(getComputedStyle(tip).fontSize);
            const below = rect.bottom + gap + tip.offsetHeight <= window.innerHeight || rect.top - gap - tip.offsetHeight < 0;
            // Below the group if it fits, else above; if neither, as low as it can be while wholly on screen (it may then cover
            // the group; a phone's screen is short), and never above the top (a taller popup scrolls inside, see the styles).
            let top = below ? rect.bottom + gap : rect.top - gap - tip.offsetHeight;
            if (top + tip.offsetHeight > window.innerHeight - gap) top = window.innerHeight - gap - tip.offsetHeight;
            tip.style.top = Math.max(gap, top) + 'px';
            const left = Math.max(gap, Math.min(rect.left + rect.width / 2 - tip.offsetWidth / 2, window.innerWidth - tip.offsetWidth - gap));
            tip.style.left = left + 'px';
            tip.style.setProperty('--jfmod-caret-left', Math.max(gap, Math.min(rect.left + rect.width / 2 - left, tip.offsetWidth - gap)) + 'px');
            tip.dataset.above = String(!below);
        };
        place();
        window.addEventListener('scroll', place, true);
        window.addEventListener('resize', place);
        return () => {
            window.removeEventListener('scroll', place, true);
            window.removeEventListener('resize', place);
        };
    }, [anchor, list, open, visible]);
    if (!visible && !open) return null;
    return <div ref={box} className={'jfmod-ratingsPopover' + (open ? '' : ' jfmod-ratingsPopover-closing')} aria-hidden={!open || undefined}>
        <div id={id} className='jfmod-groupPopup' data-jfmod-ratings-popup='' onPointerEnter={popup.enter} onPointerLeave={popup.leave} onBlur={onBlur}>
            {list.map(rating => {
                const url = href(rating);
                const Row = url ? 'a' : 'div';
                return <Row key={rating.source} className={'jfmod-popRow' + (rating.stale ? ' jfmod-pop-stale' : '')}
                    href={url} target={url ? '_blank' : undefined} rel={url ? 'noreferrer' : undefined} tabIndex={url && !open ? -1 : undefined}
                    onKeyDown={url ? popup.onKeyDown : undefined} onClick={url ? popup.close : undefined} data-jfmod-rating={rating.source}
                    aria-label={tooltipLines(rating).join('. ') + (url ? '. Open on ' + SOURCE_LONG[rating.source] : '')}>
                    <span className='jfmod-popMark'><RatingIcon rating={rating} /></span>
                    <span className='jfmod-popValue'>{formatValue(rating)}</span>
                    <span className='jfmod-popVotes'>{rating.votes ? formatVotes(rating.votes) : ''}</span>
                    <span className='jfmod-ratingsHidden'>{SOURCE_LONG[rating.source] + ', ' + provenance(rating)}</span>
                </Row>;
            })}
        </div>
    </div>;
};

/**
 * The popup's state and the group's handlers: hover (a mouse, on a computer), keyboard focus and Escape, a tap, OK on a TV,
 * and the remote's Back, which is taken only while the popup is open; a tap elsewhere closes it, and so does losing what it
 * shows.
 */
export const usePopup = (box: React.RefObject<HTMLElement>, popupId: string, hasContent: boolean, tv: boolean) => {
    const [open, setOpen] = useState(false);
    const closing = useRef<number>();
    // What pressed the group: OK on a TV, a tap and the keyboard toggle the popup; a mouse click adds nothing to the hover.
    const pointer = useRef<string | null>(null);
    const hover = !tv && typeof window.matchMedia === 'function' && window.matchMedia('(hover: hover)').matches;
    useEffect(() => {
        if (open && !hasContent) setOpen(false);
    }, [open, hasContent]);
    useEffect(() => {
        const node = box.current;
        if (!node || !open) return;
        const onCommand = (event: Event) => {
            if ((event as CustomEvent<{ command?: string }>).detail?.command !== 'back') return;
            event.preventDefault();
            event.stopPropagation();
            setOpen(false);
        };
        inputManager.on(node, onCommand);
        return () => inputManager.off(node, onCommand);
    }, [box, open]);
    useEffect(() => {
        if (!open) return;
        const outside = (event: PointerEvent) => {
            const target = event.target as Node | null;
            if (target && (box.current?.contains(target) || document.getElementById(popupId)?.contains(target))) return;
            setOpen(false);
        };
        document.addEventListener('pointerdown', outside, true);
        return () => document.removeEventListener('pointerdown', outside, true);
    }, [box, open, popupId]);
    const enter = useCallback((event: React.PointerEvent) => {
        if (!hover || event.pointerType !== 'mouse') return;
        window.clearTimeout(closing.current);
        setOpen(true);
    }, [hover]);
    const leave = useCallback((event: React.PointerEvent) => {
        if (!hover || event.pointerType !== 'mouse') return;
        closing.current = window.setTimeout(() => {
            const active = document.activeElement;
            if (active && box.current?.contains(active) && active.matches(':focus-visible')) return;
            setOpen(false);
        }, 150);
    }, [box, hover]);
    const onPointerDown = useCallback((event: React.PointerEvent) => {
        pointer.current = event.pointerType;
    }, []);
    const close = useCallback(() => {
        window.clearTimeout(closing.current);
        setOpen(false);
    }, []);
    const toggle = useCallback((event: React.MouseEvent, href?: string) => {
        const byMouse = pointer.current === 'mouse';
        pointer.current = null;
        if (hover && byMouse) {
            if (href) {
                window.open(href, '_blank', 'noopener,noreferrer');
                close();
            }
            return;
        }
        setOpen(value => !value);
    }, [hover, close]);
    const onFocus = useCallback(() => {
        // Keyboard focus on a computer shows it, as hovering does; a tap's focus leaves the tap's click to decide.
        if (!tv && pointer.current === null) setOpen(true);
    }, [tv]);
    const onBlur = useCallback((event: React.FocusEvent) => {
        const next = event.relatedTarget as Node | null;
        if (!box.current?.contains(next) && !document.getElementById(popupId)?.contains(next)) setOpen(false);
    }, [box, popupId]);
    const onKeyDown = useCallback((event: React.KeyboardEvent) => {
        if (event.key === 'Escape' && !tv && open) {
            box.current?.querySelector<HTMLButtonElement>('[data-jfmod-ratings-group]')?.focus({ preventScroll: true });
            setOpen(false);
            event.stopPropagation();
        }
    }, [box, open, tv]);
    const groupClass = 'jfmod-ratingsGroup' + (open ? ' jfmod-ratingsGroup-open' : '');
    return { open, close, enter, leave, onPointerDown, toggle, onFocus, onBlur, onKeyDown, groupClass };
};

/** The answer, kept as shown: a new answer that shows the same changes nothing. */
const useAnswer = (all: Rating[] | null) => {
    const [shown, setShown] = useState<Rating[] | null>(null);
    const allKey = all ? keyOf(all) : null;
    useLayoutEffect(() => {
        if (all && allKey !== (shown ? keyOf(shown) : null)) setShown(all);
    // `all` is described by `allKey`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [allKey, shown]);
    return shown;
};

/** How the row is laid out around the group: the stock star and tomato shown or hidden, the space reserved, the group there. */
interface RowLayout {
    hideStar: boolean;
    hideCritic: boolean;
    /** The group's least width (the reserve), or '' for its own. */
    minWidth: string;
    /** The group gives its place back (nothing to show here). */
    gone: boolean;
    /** Gone while focus sits below: the row keeps the height it had (`minHeight`), so nothing below it moves. */
    held?: boolean;
}

const sameLayout = (a: RowLayout, b: RowLayout) => a.hideStar === b.hideStar && a.hideCritic === b.hideCritic && a.minWidth === b.minWidth && a.gone === b.gone
    && !!a.held === !!b.held;

const STAR_CLASS = 'jfmod-ratings-hideStar';
const CRITIC_CLASS = 'jfmod-ratings-hideCritic';

/** Hides (or shows again) the stock star and tomato the group stands in for: classes on the row, which upstream's refill keeps. */
const markRow = (row: Element | null, hideStar: boolean, hideCritic: boolean) => {
    row?.classList.toggle(STAR_CLASS, hideStar);
    row?.classList.toggle(CRITIC_CLASS, hideCritic);
};

/**
 * The row's layout for what is known. Before the answer the row is laid out as it will most likely end: the stock star hidden
 * (Jellyfin's own community rating, from TMDB or IMDb, which the group's values duplicate: user, 2026-10-30) and the stock
 * tomato hidden for the Rotten Tomatoes values the group has room for, the room reserved. The answer then gives the reserve
 * back: the group takes the width of what it shows, so the row's next item ("Ends at") moves left once, and no gap is left
 * after a value narrower than the widest one (user, 2026-10-30); one without the Rotten Tomatoes values gives the stock tomato
 * back too. Nothing to show here (not a movie or series, ratings off, no value in the row) gives the place back.
 */
const rowLayoutOf = (wanted: boolean | undefined, answered: boolean, inline: Rating[], reservedFor: string[], reserve: string): RowLayout => {
    if (wanted === false || (answered && !inline.length)) return { hideStar: false, hideCritic: false, minWidth: '', gone: true };
    if (!answered) {
        return { hideStar: true, hideCritic: reservedFor.some(source => source.startsWith('tomatoes')), minWidth: reserve, gone: false };
    }
    const has = (source: string) => inline.some(rating => rating.source === source);
    return { hideStar: true, hideCritic: has('tomatoes_critic') || has('tomatoes_audience'), minWidth: '', gone: false };
};

/**
 * Applies the row's layout before paint. The first one (the group's first paint, before upstream focuses anything) is applied
 * as it is; every later one is a trial: kept only if the row keeps its height while focus sits past it, and never one that
 * takes the group away while it has focus. A refused change keeps the layout already on screen and is tried again when focus
 * leaves the group (`focusMoves`) or the layout changes. Giving the place back only hides the group, so it can come back the
 * same guarded way when there is something to show again (web review 2026-10-08 round 10, P2 2). Upstream refills the row's
 * content, never the row itself, so the classes stay on it across a refill.
 */
const useRowLayout = (box: React.RefObject<HTMLElement>, row: () => Element | null, layout: RowLayout, ownStar: boolean, focusMoves: number,
    onHidesStar?: (hides: boolean) => void) => {
    const applied = useRef<RowLayout | null>(null);
    const rowNode = useRef<Element | null>(null);
    // Stops watching for focus leaving the area below a held row (set while a row is held).
    const stopWatch = useRef<(() => void) | null>(null);
    useLayoutEffect(() => {
        const node = box.current;
        const target = row();
        const previous = applied.current;
        if (!node || (previous && sameLayout(previous, layout))) return;
        if (layout.gone && node.contains(document.activeElement)) return;
        rowNode.current = target;
        stopWatch.current?.();
        // The focus of another page (Home, under a title page being built) is moved by nothing here.
        const guarded = !!previous && !!target?.closest('.jfds, .page')?.contains(document.activeElement) && focusIsPast(target);
        const before = guarded ? target?.getBoundingClientRect().height ?? 0 : 0;
        const put = (next: RowLayout) => {
            node.style.minWidth = next.minWidth;
            node.style.setProperty('--jfmod-ratingsReserve', next.minWidth);
            node.style.display = next.gone ? 'none' : '';
            // A held layout keeps the row as high as it was (a wrapped row included); any other gives the row its own height.
            if (target instanceof HTMLElement) target.style.minHeight = next.held ? before + 'px' : '';
            // The page's own star (the file-less page) follows the same decision as upstream's: one source of truth.
            if (ownStar) onHidesStar?.(next.hideStar);
            else markRow(target, next.hideStar, next.hideCritic);
        };
        const moved = () => Math.abs((target?.getBoundingClientRect().height ?? 0) - before) > 0.5;
        put(layout);
        if (guarded && target && moved()) {
            // Refused while focus sits below. With nothing to show (an empty or failed answer, ratings turned off) the group is
            // gone (nothing left to focus) and the row keeps the height it had: the stock marks come back at once and Play does
            // not move. Otherwise the layout on screen stays. Either way what is on screen is recorded, so a later change
            // compares with it (Codex review 2026-10-30, P2 1, and its re-reviews, P2 1 and 2).
            const kept = layout.gone ? { ...layout, held: true } : previous;
            put(kept);
            applied.current = kept;
            if (kept.held && target instanceof HTMLElement) {
                // The held height is given back once focus is no longer below the row (Up to the header, say): a hidden group
                // never gets the focus whose blur would otherwise try the layout again (Codex re-review 2026-10-30, P3).
                stopWatch.current?.();
                const release = () => {
                    if (focusIsPast(target)) return;
                    target.style.minHeight = '';
                    if (applied.current?.held) applied.current = { ...applied.current, held: false };
                    stopWatch.current?.();
                };
                document.addEventListener('focusin', release);
                stopWatch.current = () => {
                    document.removeEventListener('focusin', release);
                    stopWatch.current = null;
                };
            }
            return;
        }
        applied.current = layout;
    // `layout` is described by its fields; `box` and `row` read the current nodes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [layout.hideStar, layout.hideCritic, layout.minWidth, layout.gone, ownStar, focusMoves]);
    useEffect(() => () => {
        stopWatch.current?.();
        rowNode.current?.classList.remove(STAR_CLASS, CRITIC_CLASS);
        if (rowNode.current instanceof HTMLElement) rowNode.current.style.minHeight = '';
    }, []);
};

/**
 * Whether the group fits its row on one line: no wider than the row, and — outside a phone, whose narrow centred row wraps by
 * design — every item of the row on the group's line.
 */
const fitsOneLine = (row: Element | null, group: HTMLElement) => {
    if (!row) return true;
    const own = row.getBoundingClientRect();
    const box = group.getBoundingClientRect();
    if (box.width > own.width + 0.5) return false;
    if (layoutManager.mobile) return true;
    // A group on its own line under the words (the computer's golden title head, ds.t10) needs only the row's width.
    const line = group.closest('.jfmod-metaRatings');
    if (line && line.getBoundingClientRect().width >= own.width - 0.5) return true;
    return [...row.children].every(child => {
        const rect = child.getBoundingClientRect();
        return !rect.width || !rect.height || (rect.top < box.bottom - 1 && rect.bottom > box.top + 1);
    });
};

/** What the reserve was measured for, and what it holds. */
interface Reserve {
    /** The ticked inline sources it was measured for (a change measures again while focus allows). */
    ticked: string;
    /** The sources the row has room for: the ticked ones, less Trakt when it gave way. */
    sources: string[];
    /** The group's least width, in its own em. */
    em: number;
    /** The width of the group with all its ticked inline sources (Trakt included), in em: the popup's width. */
    fullEm: number;
}

/**
 * The space reserved for the row's ratings, decided once, at the group's first paint (before upstream focuses anything): the
 * ticked ones among IMDb, Rotten Tomatoes critics and audience, and Trakt, at their widest (or the fallback's), laid out
 * hidden and measured with the stock star and tomato already out of the row. If the row does not fit on one line with Trakt,
 * Trakt gives way (user decision 13): it is measured out and the row shows it only in the popup; IMDb and Rotten Tomatoes
 * never give way. A change of the ticked sources (the user's own choice, read after the server's default) decides again only
 * while focus is not past the row or on the group, so nothing is decided again under a focused control.
 */
/** The TV's rows are all as wide, so the first title's measure is every title's: each one laid the whole page out again. */
const tvReserves = new Map<string, Reserve>();

const useReserve = (box: React.RefObject<HTMLElement>, row: () => Element | null, sources: RatingSource[], ownStar: boolean) => {
    const inlineTicked = STAND_IN.filter(rating => sources.includes(rating.source));
    const fallback = !inlineTicked.length && sources.length > 0;
    const standInList = fallback ? FALLBACK_STAND_INS.filter(rating => sources.includes(rating.source)) : inlineTicked;
    const standInKey = fallback ? FALLBACK_KEY : standInList.map(rating => rating.source).join(',');
    const tvKey = layoutManager.tv && !ownStar ? standInKey + '|' + window.innerWidth : undefined;
    const [reserved, setReserved] = useState<Reserve | null>(() => (tvKey && tvReserves.get(tvKey)) || null);
    const measuring = reserved === null || (reserved.ticked !== standInKey && !focusIsPast(box.current) && !box.current?.contains(document.activeElement));
    useLayoutEffect(() => {
        const node = box.current;
        if (!measuring || !node) return;
        const target = row();
        const items = node.querySelector<HTMLElement>('.jfmod-groupItems');
        // What the measurement changes is put back afterwards (a group that gave its place back, its reserve, the row's
        // classes); the layout then applies whatever the new reserve asks for, under its own guard.
        const was = { minWidth: node.style.minWidth, display: node.style.display, star: !!target?.classList.contains(STAR_CLASS),
            critic: !!target?.classList.contains(CRITIC_CLASS) };
        // Measured at its own width on one line (a phone's group otherwise wraps inside its box), in the row as it will be:
        // without the stock marks the group stands in for.
        node.style.minWidth = '';
        node.style.display = '';
        if (items) items.style.flexWrap = 'nowrap';
        if (!ownStar) markRow(target, true, standInKey.includes('tomatoes'));
        const em = Number.parseFloat(getComputedStyle(node).fontSize) || 16;
        const fullEm = node.getBoundingClientRect().width / em;
        let fits = { sources: standInKey.split(','), em: fullEm };
        const trakt = node.querySelector<HTMLElement>('[data-jfmod-rating="trakt"]');
        if (trakt && standInList.length > 1 && !fitsOneLine(target, node)) {
            trakt.style.display = 'none';
            fits = { sources: fits.sources.filter(source => source !== 'trakt'), em: node.getBoundingClientRect().width / em };
            trakt.style.display = '';
        }
        if (items) items.style.flexWrap = '';
        node.style.minWidth = was.minWidth;
        node.style.display = was.display;
        if (!ownStar) markRow(target, was.star, was.critic);
        const now = { ticked: standInKey, sources: fits.sources, em: fits.em, fullEm };
        // A group on a line of its own, in the font it stays in.
        if (tvKey && node.closest('.jfmod-metaRatings') && document.fonts.status === 'loaded') tvReserves.set(tvKey, now);
        setReserved(now);
    // `row` reads the current node.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [box, measuring, standInKey, ownStar, tvKey]);
    const settled = reserved !== null && !measuring ? reserved : null;
    return {
        // While measuring, every ticked stand-in; after, only those the row has room for.
        standInList: settled ? standInList.filter(rating => fallback || settled.sources.includes(rating.source)) : standInList,
        standInKey, reserved: settled, measuring
    };
};

/**
 * The row's ratings within the space reserved: only the sources it has room for (so Trakt, when it gave way, and any source
 * ticked after focus had passed the row, are in the popup only). A title with none of those values shows one rating instead,
 * if there is room for one (the fallback's, or any two of the row's own): Trakt first, which then has room, else the first ticked.
 */
const inlineWithin = (enabled: Rating[], reservedFor: string[]) => {
    const inline = inlineOf(enabled.filter(rating => !INLINE_SOURCES.includes(rating.source) || reservedFor.includes(rating.source)), false);
    if (inline.length || !(reservedFor.includes(FALLBACK_KEY) || reservedFor.length >= 2)) return inline;
    const one = enabled.find(rating => rating.source === 'trakt') ?? enabled[0];
    return one ? [one] : [];
};

/**
 * While the group has focus it keeps what it shows: an answer with nothing for the row (every source unticked, ratings turned
 * off) would otherwise turn the focused button into the hidden stand-in and drop the focus to the page (web review 2026-10-08
 * round 10, P2 1). The change takes effect when focus leaves (`focusLeft`, which also has the layout try again), through the
 * same guarded layout as any other.
 */
const useHeldInline = (box: React.RefObject<HTMLElement>, live: Rating[], measuring: boolean) => {
    const [focusMoves, setFocusMoves] = useState(0);
    const lastShown = useRef<Rating[]>([]);
    const focused = !!box.current && box.current.contains(document.activeElement);
    const inline = !live.length && focused && !measuring ? lastShown.current : live;
    useLayoutEffect(() => {
        if (live.length && !measuring) lastShown.current = live;
    });
    const focusLeft = useCallback(() => setFocusMoves(value => value + 1), []);
    return { inline, focused, focusMoves, focusLeft };
};

/** The popup's width in pixels: the group's with all its ticked inline sources (Trakt too, even when it gave way in the row). */
const popupWidthOf = (node: HTMLElement | null, reserved: Reserve | null, standInKey: string) => {
    if (!node || !reserved || standInKey === FALLBACK_KEY) return null;
    return Math.round(reserved.fullEm * (Number.parseFloat(getComputedStyle(node).fontSize) || 16));
};

/**
 * The ratings in the title's first metadata row (user decisions 10 and 13, 2026-10-08): IMDb in place of the stock star, Rotten
 * Tomatoes critics (tomato) and audience (popcorn) in place of the stock tomato, and Trakt when the row has room; every ticked
 * rating in a compact popup — hover on a computer, a tap on a phone, OK on a TV (Back closes only the popup).
 *
 * Nothing it does moves a focused control (UX §13 rule 2; web review 2026-10-08, P2 2-5):
 * - its width (and whether Trakt is in the row) is decided at its first paint from the widest values it can show; the answer
 *   fills that space and then gives back what it does not use (the group never grows, so the row keeps its line and height);
 * - it is one control: on a TV one focus stop, the group itself, which never moves or goes while it has focus;
 * - every later change to the row (the stock marks back, the space released or given back) is kept only if the row keeps its
 *   height while focus sits below it;
 * - Back is taken only while the popup is open, and the popup closes when there is nothing to show.
 */
// eslint-disable-next-line sonarjs/cognitive-complexity -- existing rating/focus guards shared by two presentations.
const RatingsGroup: FC<RatingsGroupProps> = ({ ratings, sources, ready, wanted, ownStar, onHidesStar, title, fetching }) => {
    const design = useContext(DesignContext);
    const box = useRef<HTMLSpanElement>(null);
    const button = useRef<HTMLButtonElement>(null);
    const row = () => box.current?.closest('.itemMiscInfo, .meta') ?? null;
    const { standInList, standInKey, reserved, measuring } = useReserve(box, row, sources, !!ownStar);
    const popupId = useId();
    const tv = design === 'tv' || (!design && layoutManager.tv);

    const linksReady = tv || title !== undefined;
    const linkable = (rating: Rating) => isKnownScale(rating.scale) && (tv || !!title && !!ratingHref(rating, title));
    const shown = useAnswer(ready && linksReady && ratings && wanted !== false ? enabledOf(ratings.filter(linkable), sources) : null);
    const enabled = shown ?? [];
    const reservedFor = reserved ? reserved.sources : standInKey.split(',');
    const live = inlineWithin(enabled, reservedFor);
    const { inline, focused, focusMoves, focusLeft } = useHeldInline(box, live, measuring);

    // A phone's row is narrower than the group at its widest, so there the group wraps inside its own box and reserves no
    // width: a phone has no remote focus for a late answer to move (UX §13 rule 2 is the TV's).
    const phone = design === 'phone' || (!design && layoutManager.mobile);
    const reserve = reserved && !phone ? reserved.em + 'em' : '';
    const layout = rowLayoutOf(focused && inline.length ? true : wanted, shown !== null, inline, reservedFor, reserve);
    useRowLayout(box, row, layout, !!ownStar, focusMoves, onHidesStar);

    // The popup closes when there is nothing to show, even while the row keeps its last values.
    const popup = usePopup(box, popupId, live.length > 0 && wanted !== false, tv);
    const onBlur = useCallback((event: React.FocusEvent) => {
        popup.onBlur(event);
        focusLeft();
    }, [popup, focusLeft]);

    const href = (rating: Rating) => !tv && title ? ratingHref(rating, title) : undefined;
    const onClick = (event: React.MouseEvent<HTMLButtonElement>) => {
        const source = (event.target as Element).closest('[data-jfmod-rating]')?.getAttribute('data-jfmod-rating');
        const rating = inline.find(value => value.source === source);
        popup.toggle(event, rating ? href(rating) : undefined);
    };
    let resolvedSources = ready && linksReady ? enabled.map(rating => rating.source).join(',') : undefined;
    if (wanted === false) resolvedSources = '';
    const standIn = measuring || !inline.length;
    const label = inline.length ? 'Ratings: ' + inline.map(ratingName).join(', ') + '. More ratings' : undefined;
    const { open, enter, leave } = popup;
    // The TV's popup has its own width: asking for the font's size here would lay the page out in the middle of drawing it.
    const popupWidth = tv ? null : popupWidthOf(box.current, reserved, standInKey);
    if (design) {
        return <DesignRatings href={href} onClick={onClick} resolvedSources={resolvedSources} tv={tv} fullWidth={popupWidth ?? undefined} box={box} button={button} popup={popup} standIn={standIn} stack={standInKey === FALLBACK_KEY} label={label} id={popupId}
            standInList={standInList} inline={inline} enabled={enabled} onBlur={onBlur} fetching={!!fetching && !standIn} waiting={wanted === true && shown === null} own={title?.communityRating} />;
    }
    return <span ref={box} className={popup.groupClass} onPointerEnter={enter} onPointerLeave={leave}
        data-jfmod-full-width={popupWidth ?? undefined} data-jfmod-rating-sources={resolvedSources}>
        <button ref={button} type='button' className={'jfmod-groupButton noautofocus' + (standIn ? ' jfmod-groupButton-standIn' : '')}
            tabIndex={standIn ? -1 : undefined} aria-hidden={standIn || undefined} aria-label={label} aria-expanded={standIn ? undefined : open}
            aria-describedby={open ? popupId : undefined} onPointerDown={popup.onPointerDown} onClick={standIn ? undefined : onClick}
            onFocus={popup.onFocus} onBlur={onBlur} onKeyDown={popup.onKeyDown} data-jfmod-ratings-group=''>
            <RowItems list={standIn ? standInList : inline} stack={standIn && standInKey === FALLBACK_KEY} />
        </button>
        {button.current && <span onPointerEnter={enter} onPointerLeave={leave}>
            <Popup href={href} popup={popup} onBlur={onBlur} list={enabled} id={popupId} anchor={button.current} open={open} />
        </span>}
    </span>;
};

export default RatingsGroup;
