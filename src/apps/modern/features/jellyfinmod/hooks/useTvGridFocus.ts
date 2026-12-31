import { type RefObject, useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';

import autoFocuser from 'components/autoFocuser';
import focusManager from 'components/focusManager';
import layoutManager from 'components/layoutManager';
import { getKeyName } from 'scripts/keyboardNavigation';
import { takeNavigationFocus, topBarFocus } from '../utils/focusOwnership';
import { drawMoreCards } from '../utils/moreCards';

/**
 * Where the remote is on a React library grid, kept the way upstream's legacy grid kept it (P7 TV shell).
 *
 * Upstream's legacy grids were cached views: Back from a detail page showed the same DOM again, focus and all, and
 * their controllers re-ran `autoFocuser` after every page change. A React page is rendered afresh, so the same three
 * guarantees are made here explicitly (UX Principle 3, "focus is state"):
 *
 * 1. **First focus** lands on the first card once the grid has cards, unless the user has already moved.
 * 2. **Back returns to the card the user left from**, on the same page of results.
 * 3. **Focus is never dropped to the document.** A focused control that disappears or becomes disabled — the Next
 *    button on the last page, a card replaced by the next page's — hands focus to its nearest equivalent: the same
 *    paging button once it is enabled again, the other paging button, or the first card. With focus on `<body>`
 *    the next key press would start again from the top of the page.
 */

/** Last focused card per library view (path and query), for the lifetime of the page load. */
const lastFocusedCard = new Map<string, string>();

/** The persistent Search field defers to a result remembered for this history visit. */
export const hasRememberedTvGridFocus = (viewKey: string) => lastFocusedCard.has(viewKey);
/** The same for each visit, by its history entry, so Back finds the card of the visit it returns to (ip.75). */
const cardOfVisit = new Map<string, string>();
let visits = 0;
/** The history entry on screen: the router's own key, or the mark given here to one the browser made from a plain `#/tv` link. */
const openVisit = () => {
    const state = window.history.state as { key?: string; jfmodVisited?: string | boolean } | null;
    return { fresh: !state, id: String(state?.key ?? state?.jfmodVisited ?? `${Date.now()}-${++visits}`) };
};

const cardIdentity = (card: Element) => {
    const key = card.getAttribute('data-jfmod-key');
    if (key) return 'search:' + key;
    const id = card.getAttribute('data-id');
    if (id) return 'id:' + id;
    const tmdbId = card.getAttribute('data-jfmod-tmdb-id');
    return tmdbId ? 'tmdb:' + tmdbId : null;
};

const findCard = (container: Element, identity: string) => (
    Array.from(container.querySelectorAll<HTMLElement>('.card, .cell')).find(card => cardIdentity(card) === identity) ?? null
);

/** Set on the page's root while a row of it is still being read (Favorites reads one row per kind): a remembered card may yet arrive. */
export const TV_GRID_LOADING = 'data-jfmod-grid-loading';

const isUsable = (element: HTMLElement | null) => (
    !!element && element.isConnected && focusManager.isCurrentlyFocusable(element)
    && element.getAttribute('aria-disabled') !== 'true'
);

/** Upstream's paging buttons, by title: when one cannot take focus back, the other can. */
const OTHER_PAGING_BUTTON: Record<string, string | undefined> = { Next: 'Previous', Previous: 'Next' };

/** How long a paging button may stay disabled while its page loads before focus settles on the grid instead. */
const RESCUE_WAIT_MS = 4000;

/** A cast section may follow the posters; only the final poster's index defines the last row. */
const isFinalPosterRow = (grid: Element, index: number) => {
    let last = grid.lastElementChild;
    while (last && !last.matches('.cell.p[data-jfmod-grid-index]')) last = last.previousElementSibling;
    return Math.floor(index / 6) === Math.floor(Number(last?.getAttribute('data-jfmod-grid-index')) / 6);
};

/** A row that is final only because the rest is not drawn yet gets the next one now (ip.75). */
const hasRowBelow = (grid: Element, index: number) => !isFinalPosterRow(grid, index) || drawMoreCards();

/** `shown`: false while a kept page (`KeptLibraries`) is out of sight; each time it is shown is a visit. */
export const useTvGridFocus = (pageRef: RefObject<HTMLElement>, shown = true) => {
    const [tv, setTv] = useState(layoutManager.tv);
    useEffect(() => {
        const observer = new MutationObserver(() => setTv(document.documentElement.classList.contains('layout-tv')));
        observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
        return () => observer.disconnect();
    }, []);
    const location = useLocation();
    const navigationType = useNavigationType();
    const viewKey = location.pathname + location.search;
    // The bar's links are plain `#/tv` ones, for which the router reports a Pop as for Back; only what Back returns to has a history
    // state, the router's or this mark (`HomePage`). Decided once per visit (ip.74).
    const visit = useMemo(openVisit, [viewKey, shown]);
    /** The card Back returns to, as `cardIdentity` names it. */
    const left = useMemo(() => (shown && navigationType === 'POP' && !visit.fresh ? cardOfVisit.get(visit.id) : undefined), [visit]);
    useEffect(() => {
        if (shown && window.history.state == null) window.history.replaceState({ jfmodVisited: visit.id }, '');
    }, [visit, shown]);

    useEffect(() => {
        const page = pageRef.current;
        if (!tv || !page || !shown) return;

        const restoreIdentity = left;
        // A history return may mount before the outgoing page hides, or with the focus left in the top bar, which is
        // outside every page. Neither is a new header choice: the remembered card takes the focus back.
        const initialActive = document.activeElement;
        const outgoingPage = initialActive?.closest('.page');
        const opener = restoreIdentity && ((outgoingPage && outgoingPage !== page.closest('.page')) || topBarFocus()) ? initialActive : null;
        const ownership = takeNavigationFocus(opener);
        let placed = false;
        /** A control that lost focus and should get it back, and when it was lost. */
        let rescue: { title: string | null, since: number } | null = null;
        let rescueTimer: ReturnType<typeof setTimeout> | undefined;

        // A page can hold several rows (Favorites: movies, shows, episodes, people), each its own container.
        const firstCard = () => {
            for (const grid of page.querySelectorAll('.itemsContainer')) {
                const first = focusManager.getFocusableElements(grid, 1)[0] as HTMLElement | undefined;
                if (first) return first;
            }
            return undefined;
        };
        const focusIsOnPage = () => {
            const active = document.activeElement;
            return !!active && active !== document.body && page.contains(active);
        };
        const focusIsLost = () => {
            const active = document.activeElement;
            return !active || active === document.body;
        };

        const placeInitialFocus = () => {
            if (placed || !ownership.owned()) return;
            const first = firstCard();
            if (!first) return;
            // A Back that only closed a menu or dialog over the grid (its history entry) finds focus back on its opener: it stays there.
            const restore = restoreIdentity && !focusIsOnPage() ? findCard(page, restoreIdentity) : null;
            // The remembered card can be in a row that has not arrived yet: the first row to draw does not take its focus
            // (review 2026-12-12, P2-2). Once every row has answered, the first card is the fallback.
            if (restoreIdentity && !restore && !focusIsOnPage() && page.hasAttribute(TV_GRID_LOADING)) return;
            placed = true;
            if (restore) {
                focusManager.focus(restore);
                restore.scrollIntoView?.({ block: 'center' });
            } else if (!focusIsOnPage()) {
                focusManager.focus(first);
            }
        };

        const toolbarButton = (title: string) => page.querySelector<HTMLElement>(`.MuiToolbar-root button[title="${title}"], .libhead button[data-tip="${title}"]`);

        const tryRescue = () => {
            if (!rescue || !focusIsLost()) {
                rescue = null;
                return;
            }
            const same = rescue.title ? toolbarButton(rescue.title) : null;
            if (isUsable(same)) {
                focusManager.focus(same);
                rescue = null;
                return;
            }
            // Upstream disables both paging buttons while a page loads, so the other one being usable means the
            // load is over and this one stays disabled: Next on the last page hands over to Previous, as legacy did.
            const otherTitle = rescue.title ? OTHER_PAGING_BUTTON[rescue.title] : undefined;
            const other = otherTitle ? toolbarButton(otherTitle) : null;
            if (isUsable(other)) {
                focusManager.focus(other);
                rescue = null;
                return;
            }
            const waited = Date.now() - rescue.since;
            if (waited < RESCUE_WAIT_MS && same?.isConnected) return;
            const memory = lastFocusedCard.get(viewKey);
            const remembered = memory ? findCard(page, memory) : null;
            const target = isUsable(remembered) ? remembered : firstCard();
            rescue = null;
            if (target) focusManager.focus(target);
            else autoFocuser.autoFocus(page);
        };

        /** The last element on this page that had focus, so a loss can be traced back to what was lost. */
        let lastFocused: HTMLElement | null = null;

        const startRescue = () => {
            if (rescue || !placed || !focusIsLost() || !page.isConnected || page.closest('.jfmod-away')) return;
            // Closing a pop-up can hide its focused row before unmount restores its opener. Moving focus here would
            // make React restore the rescued card over that opener during the close commit.
            if (lastFocused?.closest('[role="menu"], [role="dialog"], .MuiModal-root, .dialogContainer')) return;
            rescue = { title: lastFocused?.getAttribute('title') ?? lastFocused?.getAttribute('data-tip') ?? null, since: Date.now() };
            tryRescue();
            clearTimeout(rescueTimer);
            rescueTimer = setTimeout(tryRescue, RESCUE_WAIT_MS + 50);
        };

        const onFocusIn = (e: FocusEvent) => {
            lastFocused = e.target as HTMLElement;
            const card = lastFocused.closest?.('.card, .cell');
            const identity = card && page.contains(card) ? cardIdentity(card) : null;
            if (!identity) return;
            lastFocusedCard.set(viewKey, identity);
            cardOfVisit.set(visit.id, identity);
        };

        // TV poster grids are six columns. Interior moves inspect only the adjacent card; irregular rows and edges
        // keep upstream's spatial navigation, including the toolbar, alphabet rail and incomplete final row.
        const onKeyDown = (event: KeyboardEvent) => {
            const card = event.target;
            if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey
                || !(card instanceof HTMLElement) || !card.matches('.libposters > .cell.p[data-jfmod-grid-index]')) return;
            const grid = card.parentElement!;
            const index = Number(card.dataset.jfmodGridIndex);
            const below = (getKeyName(event) || event.key) !== 'ArrowDown' || hasRowBelow(grid, index);
            // Upstream finds the neighbour there, in a row just drawn too (ip.78).
            if (getComputedStyle(grid).direction === 'rtl') return;
            const column = index % 6;
            let nextIndex;
            if (event.key === 'ArrowLeft' && column > 0) {
                nextIndex = index - 1;
            } else if (event.key === 'ArrowRight' && column < 5) {
                nextIndex = index + 1;
            } else if (event.key === 'ArrowUp') {
                nextIndex = index - 6;
            } else if (event.key === 'ArrowDown') {
                nextIndex = index + 6;
                // At the final poster row there is no downward neighbour, even if a cast section follows its cells.
                if (!below) {
                    event.preventDefault();
                    event.stopPropagation();
                    return;
                }
            } else {
                return;
            }
            const next = grid.children.item(nextIndex);
            if (!(next instanceof HTMLElement) || next.dataset.jfmodGridIndex !== String(nextIndex) || !isUsable(next)) return;
            const from = card.getBoundingClientRect();
            const to = next.getBoundingClientRect();
            const horizontal = event.key === 'ArrowLeft' || event.key === 'ArrowRight';
            if (horizontal ? Math.abs(from.top - to.top) > 1 : Math.abs(from.left - to.left) > 1) return;
            event.preventDefault();
            event.stopPropagation();
            focusManager.focus(next);
        };

        // Browsers differ on whether removing or disabling the focused element fires `focusout`, so a loss is
        // looked for both here and after every change to the page.
        const onFocusOut = (e: FocusEvent) => {
            if (!e.relatedTarget) requestAnimationFrame(startRescue);
        };

        const observer = new MutationObserver(() => {
            placeInitialFocus();
            if (rescue) tryRescue();
            else startRescue();
        });
        observer.observe(page, { childList: true, subtree: true, attributes: true, attributeFilter: ['disabled', TV_GRID_LOADING] });
        page.addEventListener('focusin', onFocusIn);
        page.addEventListener('keydown', onKeyDown);
        page.addEventListener('focusout', onFocusOut);
        placeInitialFocus();

        return () => {
            ownership.release();
            observer.disconnect();
            clearTimeout(rescueTimer);
            page.removeEventListener('focusin', onFocusIn);
            page.removeEventListener('keydown', onKeyDown);
            page.removeEventListener('focusout', onFocusOut);
        };
    }, [viewKey, visit, left, pageRef, tv, shown]);
    return left;
};
