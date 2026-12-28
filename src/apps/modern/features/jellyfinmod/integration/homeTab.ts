import { clearBackdrop } from 'components/backdrop/backdrop';
import * as homeSections from 'components/homesections/homesections';
import focusManager from 'components/focusManager';
import layoutManager from 'components/layoutManager';
import loading from 'components/loading/loading';
import { getUserViewsQuery } from 'hooks/api/useUserViews';
import { ServerConnections } from 'lib/jellyfin-apiclient';
import { history } from 'RootAppRouter';
import * as userSettings from 'scripts/settings/userSettings';
import { queryClient } from 'utils/query/queryClient';
import { renderComponent } from 'utils/reactUtils';

import HomeHero from '../components/HomeHero';
import { heroHeight } from '../design/Hero';
import { composeHomeSections, unmountHomeRows } from './homeSections';
import { getKeyName } from 'scripts/keyboardNavigation';
import { holdHome, homeHeld, showBarWithHome } from '../utils/homeHold';
import { createFocusOwnership, takeNavigationFocus, topBarFocus, type FocusOwnership } from '../utils/focusOwnership';

/** How long the TV's first focus waits for the hero before falling back to the first row. It looks again every frame. */
const HERO_FOCUS_WAIT_MS = 3000;
const HOME_FOCUS_LIMIT_MS = 10000;
/** How long a starting Home may stay behind the spinner for what is not in yet. */
const HOME_HOLD_MS = 4000;
const KEYS_HELD = ['Enter', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'];
const HOLD_CLASS = 'jfmod-homeHold';
/** Sent by the bar's logo and Home while Home is on screen (design/Bar.tsx). */
const HOME_TOP_EVENT = 'jfmod-home-top';

/**
 * Where the D-pad was when the user left Home: the section slot, the row inside it, the card's identity, and its place in
 * that row. A slot can hold several rows (Start Watching and New Releases share one), so the place is counted in the row, never
 * in the slot (review 2026-12-12, P2-1: a New Releases card's place among its siblings was read back among every control of
 * the slot, heading buttons and the row above included).
 */
interface FocusMemory {
    section: string;
    /** The row: which of the slot's own children holds the control. */
    row: number;
    selector: string | null;
    /** A card: its place among its siblings. Another control (a heading button): its place among the row's controls. */
    index: number;
}

/**
 * The TV's place on Home, kept across the page being unmounted.
 *
 * Upstream's legacy Home is a cached view, so Back restores it with the focused card still focused. The mod's Home
 * is a React route that renders afresh, so it has to remember the place itself — "focus is state" (UX Principle 3).
 * Only a Back navigation consumes it; arriving at Home any other way starts at the top, as upstream does.
 */
let rememberedFocus: FocusMemory | null = null;

const IDENTITY = /^[\w-]+$/;
/** Any card that `captureFocus` can name. */
const CARD_IDENTITY = '[data-id], [data-jfmod-tmdb-id]';
const SLOT = '.homeSectionsContainer > .verticalSection';

const captureFocus = (view: HTMLElement, active: HTMLElement | null): FocusMemory | null => {
    if (!active || !view.contains(active)) return null;
    // The slot itself, not a section a merged row draws inside it.
    const section = active.closest<HTMLElement>(SLOT);
    const slot = section ? [...section.classList].find(name => /^section\d+$/.test(name)) : undefined;
    if (!section || !slot || active === section) return null;
    let row: HTMLElement = active;
    while (row.parentElement && row.parentElement !== section) row = row.parentElement;
    const id = active.getAttribute('data-id') ?? '';
    const tmdbId = active.getAttribute('data-jfmod-tmdb-id') ?? '';
    let selector: string | null = null;
    if (IDENTITY.test(id)) selector = `[data-id="${id}"]`;
    else if (IDENTITY.test(tmdbId)) selector = `[data-jfmod-tmdb-id="${tmdbId}"]`;
    // Posters have stable identity and sibling order; no visibility/layout scan belongs on held directional input.
    const index = selector ? Array.prototype.indexOf.call(active.parentElement?.children ?? [], active) as number :
        (focusManager.getFocusableElements(row) as HTMLElement[]).indexOf(active);
    return { section: slot, row: Array.prototype.indexOf.call(section.children, row) as number, selector, index };
};

/**
 * Where the page and each row were when the user left Home with a mouse or a touch (the user, 2026-11-26: Back lost the Start
 * Watching row's place): the page's scroll and every row's, by its slot and its place in the slot. The TV keeps its focus instead,
 * which brings the row and the page along. Only a Back navigation consumes it.
 */
interface ScrollMemory {
    y: number;
    rows: Array<{ section: string; index: number; pos: number }>;
}
let rememberedScroll: ScrollMemory | null = null;

/** A row's frame: upstream's `emby-scroller` element, or the React scroller's frame, which carries the same two methods. */
type RowFrame = HTMLElement & { getScrollPosition?: () => number | undefined; scrollToPosition?: (pos: number, immediate?: boolean) => void };

const rowFrames = (view: HTMLElement) => Array.from(view.querySelectorAll<HTMLElement>(SLOT)).flatMap(section => {
    const slot = [...section.classList].find(name => /^section\d+$/.test(name)) ?? '';
    return Array.from(section.querySelectorAll<RowFrame>('.emby-scroller')).map((frame, index) => ({ section: slot, index, frame }));
});

/** A card the remote can land on: drawn, and not on its way out of its row (`useRowMotion` keeps a leaving card for a moment). */
const isLiveCard = (element: Element | null | undefined): element is HTMLElement => element instanceof HTMLElement
    && (element.hasAttribute('data-id') || element.hasAttribute('data-jfmod-tmdb-id'))
    && !element.classList.contains('jfmod-rowLeave') && focusManager.isCurrentlyFocusable(element);

/** The remembered place in a row that is drawn: a control at its place among the row's controls, a card among the row's cards. */
const placeInRow = (row: Element, memory: FocusMemory): HTMLElement | null => {
    if (!memory.selector) {
        const controls: HTMLElement[] = focusManager.getFocusableElements(row);
        return memory.index >= 0 && controls.length ? controls[Math.min(memory.index, controls.length - 1)] : null;
    }
    // The card has left: the card now in its place, or the nearest one before it, else the next one after.
    const cards = Array.from(row.querySelector(CARD_IDENTITY)?.parentElement?.children ?? []);
    const from = Math.min(Math.max(memory.index, 0), cards.length - 1);
    for (let index = from; index >= 0; index--) if (isLiveCard(cards[index])) return cards[index] as HTMLElement;
    return cards.slice(from + 1).find(isLiveCard) ?? null;
};

/**
 * The one answer to "where is the remembered place now", for Back's first focus and for a row redrawn under the focus alike.
 *
 * The card itself, wherever its slot now draws it. Without it, the same place among the cards of the same row. `settled` says
 * whether that answer is final: a row whose cards are still on their way (not composed yet, loading cards, being read again,
 * a card in but not yet able to take the focus, a card leaving) has none yet, which is not the same as a row that has finished
 * without the card, or has finished empty. Rows draw as they are composed, so a composed row with no card has finished.
 * Out of patience (the first focus has waited its limit), the row is taken as it is drawn: its own cards before another row's.
 */
const resolveRemembered = (view: HTMLElement, memory: FocusMemory, patient = true): { target: HTMLElement | null; settled: boolean } => {
    const waiting = { target: null, settled: false };
    const section = view.querySelector<HTMLElement>(SLOT + '.' + memory.section);
    const row = section?.children.item(memory.row);
    const exact = memory.selector ? row?.querySelector<HTMLElement>(memory.selector) ?? section?.querySelector<HTMLElement>(memory.selector) : null;
    if (isLiveCard(exact)) return { target: exact, settled: true };
    if (!row || (patient && (exact || row.querySelector('.jfmod-loadingCell, .jfmod-rowLeave, [data-jfmod-row-pending]')))) return waiting;
    return { target: placeInRow(row, memory), settled: true };
};

/** The remembered row is gone, or never drew: the slot's first card, so the focus stays near where it was. */
const nearestCard = (view: HTMLElement, memory: FocusMemory) => Array.from(
    view.querySelectorAll<HTMLElement>(`${SLOT}.${memory.section} [data-id], ${SLOT}.${memory.section} [data-jfmod-tmdb-id]`)).find(isLiveCard) ?? null;

/**
 * Home kept while the TV is on a title page, in the player (Instant pages, ip.3; the user's decision 2, 2026-12-16) or on Search
 * (ip.18: Back from Search drew Home again, and after a minute there its hero waited for the refreshed Continue Watching): leaving
 * Home parks its tab instead of destroying it, with its hero, rows, React roots and query observers alive, and the next Home adopts
 * it, so Back shows the same page in its first frame with the same card focused. The libraries, New Releases, lists, the Queue and
 * Free Up Space keep it too (ip.28: Back from them showed the bar over an empty page first). Any other destination (Settings,
 * sign-out, another user or server) destroys it, so a changed Home layout or user is never shown from the past.
 */
let parked: { tab: ModHomeTab; serverId: string; userId: string; unlisten: () => void } | null = null;
const KEPT_ROUTES = ['/home', '/details', '/video', '/search', '/tv', '/movies', '/newreleases', '/list', '/catalog/queue', '/catalog/space'];
const dropParked = () => {
    const tab = parked?.tab;
    parked?.unlisten();
    parked = null;
    tab?.destroy(true);
};
const checkParked = (path: string) => {
    if (!KEPT_ROUTES.includes(path)) dropParked();
};

/** The parked Home for this server and user, moved into the new page's tab; null when there is none to take. */
export const takeParkedHome = (view: HTMLElement): ModHomeTab | null => {
    if (!parked) return null;
    const apiClient = ServerConnections.currentApiClient();
    const { tab, serverId, userId } = parked;
    if (!apiClient || apiClient.serverId() !== serverId || apiClient.getCurrentUserId() !== userId || !tab.adopt(view)) {
        dropParked();
        return null;
    }
    parked.unlisten();
    parked = null;
    return tab;
};

/**
 * The JellyfinMod Home tab (P7.S6).
 *
 * Deliberately the same shape as upstream's `hometab` controller — `onResume`, `onPause`, `destroy` and a
 * `refreshed` flag — because the Home page mounts it exactly where upstream mounts that one. What differs is the
 * content: a hero above the user's own sections, with Continue Watching and Latest merged (UX §7.3).
 *
 * Owning the tab here is what lets `apps/legacy/controllers/hometab.js` go back to being upstream's file. The
 * hero used to be pushed into it from outside; now the page that wants a hero draws one.
 */
export default class ModHomeTab {
    /** Set by the Home page once the tab has loaded once, mirroring upstream's controller contract. */
    refreshed = false;

    private view: HTMLElement;
    private sections: HTMLElement | null;
    private heroMount: HTMLElement | null = null;
    private unmountHero: (() => void) | null = null;
    private generation = 0;
    private focusOwnership: FocusOwnership | null = null;
    private topFocusOwnership: FocusOwnership | null = null;
    private stopHold: (() => void) | null = null;
    /**
     * The last element focused inside Home. Read at pause rather than `document.activeElement`, because by the time
     * the route unmounts the page the next screen may already have taken focus.
     */
    private lastFocused: HTMLElement | null = null;
    private currentFocus: FocusMemory | null = null;
    private resumed = false;
    /** The rows have been composed and read once (`park` keeps only such a Home). */
    private composed = false;
    private focusObserver: MutationObserver | null = null;
    private readonly onFocusIn = (event: FocusEvent) => {
        this.lastFocused = event.target instanceof HTMLElement ? event.target : null;
        this.currentFocus = captureFocus(this.view, this.lastFocused);
    };
    /** The page's and the rows' scroll as last seen while Home was on screen (`rememberedScroll`). */
    private place: ScrollMemory | null = null;
    private readonly onScroll = () => {
        // Once Home's page is gone the scroll is the next page's.
        if (!this.view.isConnected) return;
        this.place = { y: window.scrollY, rows: rowFrames(this.view).map(({ section, index, frame }) => ({ section, index, pos: frame.getScrollPosition?.() ?? 0 })) };
    };

    /** Set by the logo or the bar's Home: this visit no longer goes back to where Home was left (review P2, 2026-11-30). */
    private topped = false;

    /**
     * The logo or the bar's Home while Home is on screen: the Home tab (the retained tab strip may be on Favorites), the top of
     * the page, and on the TV the focus, as a new visit puts them.
     */
    private readonly onTop = () => {
        if (!this.view.isConnected) return;
        this.topped = true;
        // Only when another tab is on: selecting the tab already on runs its resume again. Asked for here: upstream's tab manager looks for the
        // header once, as it loads, and Home's code comes with the start, before there is one (ip.44).
        if (!this.view.classList.contains('is-active')) {
            import('components/maintabsmanager').then(({ selectedTabIndex }) => selectedTabIndex(0)).catch(console.error);
        }
        window.scrollTo(0, 0);
        if (layoutManager.tv) {
            this.focusOwnership?.release();
            this.topFocusOwnership?.release();
            const ownership = createFocusOwnership(document.activeElement);
            this.topFocusOwnership = ownership;
            this.autoFocusWhenReady(this.generation, null, Date.now(), ownership);
        }
    };

    constructor(view: HTMLElement) {
        this.view = view;
        this.sections = view.querySelector<HTMLElement>('.sections');
        window.addEventListener(HOME_TOP_EVENT, this.onTop);
        if (layoutManager.tv) {
            // A stale row can be replaced after Back already restored its card. Keep that card's identity when its
            // DOM node disappears, but never move off a control the viewer has chosen meanwhile.
            this.focusObserver = new MutationObserver(() => {
                const current = this.view;
                if (!this.resumed || document.activeElement !== document.body || !this.lastFocused || this.lastFocused.isConnected
                    || !this.currentFocus || !current.isConnected || !current.getClientRects().length) return;
                // The same answer as Back's: while the row is still drawing this waits for its next change.
                const { target, settled } = resolveRemembered(current, this.currentFocus);
                const next = target ?? (settled ? nearestCard(current, this.currentFocus) : null);
                if (next) focusManager.focus(next);
            });
        } else {
            window.addEventListener('scroll', this.onScroll, { passive: true });
        }
        this.bind();
    }

    /** The listeners on the tab's own element, which a parked Home moves to the next page's (`adopt`). */
    private bind() {
        if (layoutManager.tv) {
            this.view.addEventListener('focusin', this.onFocusIn);
            this.focusObserver?.observe(this.view, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-jfmod-row-pending'] });
        } else {
            // A row's own scroll: the native one, or the transform's `scrollanimate`; neither bubbles, so caught on the way down.
            this.view.addEventListener('scroll', this.onScroll, { capture: true, passive: true });
            this.view.addEventListener('scrollanimate', this.onScroll, { capture: true, passive: true });
        }
    }

    private unbind() {
        this.focusObserver?.disconnect();
        this.view.removeEventListener('focusin', this.onFocusIn);
        this.view.removeEventListener('scroll', this.onScroll, { capture: true });
        this.view.removeEventListener('scrollanimate', this.onScroll, { capture: true });
    }

    /** Leaving Home on the TV: kept for the next Home (`takeParkedHome`) instead of destroyed. */
    park() {
        if (parked) dropParked();
        const apiClient = ServerConnections.currentApiClient();
        // A Home left before its rows were composed is drawn afresh: the composition writes into the element it started with.
        if (!layoutManager.tv || !apiClient || !this.sections || !this.composed) {
            this.destroy(true);
            return;
        }
        // The app's router navigates with the History API, which fires no `hashchange`: its own history says where it went.
        const unlisten = history.listen(({ location }: { location: { pathname: string } }) => checkParked(location.pathname));
        parked = { tab: this, serverId: apiClient.serverId(), userId: apiClient.getCurrentUserId(), unlisten };
        checkParked(history.location.pathname);
    }

    /** The next Home page's tab takes the parked hero and rows: the same nodes, moved, with their React roots alive. */
    adopt(view: HTMLElement) {
        const sections = view.querySelector<HTMLElement>('.sections');
        const kept = this.sections;
        if (!sections || !kept) return false;
        this.unbind();
        sections.className = kept.className;
        while (kept.firstChild) sections.appendChild(kept.firstChild);
        this.sections = sections;
        if (this.heroMount) sections.parentNode?.insertBefore(this.heroMount, sections);
        this.view = view;
        this.bind();
        // Per visit, as for a new Home: the logo pressed on an earlier visit does not give up this visit's remembered card.
        this.topped = false;
        return true;
    }

    onResume(options: { autoFocus?: boolean; refresh?: boolean; restoreFocus?: boolean } = {}) {
        this.resumed = true;
        this.focusOwnership?.release();
        // Back pressed with the focus in the top bar: the card Home remembers takes it, as from any control of the page left.
        const outgoing = options.restoreFocus && rememberedFocus ? topBarFocus() : null;
        this.focusOwnership = layoutManager.tv && options.autoFocus ? takeNavigationFocus(outgoing) : null;
        this.mountHero();
        // The TV layout's navigation is upstream's legacy header, not the shell's React toolbar, so Home's
        // transparent bar is applied to that header here. Desktop and mobile get it from the shell's toolbar.
        const sections = this.sections;
        if (!sections) return;

        if (!options.refresh) {
            void homeSections.resume(sections, options);
            // A kept Home (Back on the TV, `adopt`): its cards are already in, so the focus goes back on this frame.
            if (options.autoFocus) {
                const memory = options.restoreFocus ? rememberedFocus : null;
                rememberedFocus = null;
                this.autoFocusWhenReady(this.generation, memory);
            }
            return;
        }

        const current = ++this.generation;
        const apiClient = ServerConnections.currentApiClient();
        if (!apiClient) return;
        // A new visit's focus waits for the hero's Play only, not for the rows to be composed and read (Instant pages, ip.3).
        const early = options.autoFocus && !(options.restoreFocus && rememberedFocus);
        if (early) {
            rememberedFocus = null;
            this.autoFocusWhenReady(current, null);
        }

        void apiClient.getCurrentUser()
            .then(async (user: { Id?: string }) => {
                // The bar's own read of the libraries (`ModAppLayout`), not a second request for them.
                const views = await queryClient.query(getUserViewsQuery(ServerConnections.getApi(apiClient.serverId()),
                    { userId: apiClient.getCurrentUserId() }));
                // A resume that was superseded while the user was being fetched must not draw over the newer one.
                if (current !== this.generation) return;
                await composeHomeSections(sections, {
                    apiClient,
                    user,
                    userSettings,
                    userViews: views.Items ?? []
                });
                if (current !== this.generation) return;
                // Back puts the rows and the page where they were as the merged rows draw, not after upstream's sections' reads.
                const place = options.restoreFocus && !layoutManager.tv && !this.topped ? rememberedScroll : null;
                rememberedScroll = null;
                if (place) this.restoreScroll(current, place);
                // As upstream's loadSections does: once composed (and, on webOS 1.2, once the polyfilled custom elements
                // have upgraded), every native section fetches its first data. Without it Continue Listening, Continue
                // Reading, Active Recordings and other libraries' Latest rows stayed empty (whole-review chunk 4c, P2 3).
                await new Promise(resolve => setTimeout(resolve, 0));
                if (current !== this.generation) return;
                await homeSections.resume(sections, { refresh: true });
                if (current !== this.generation) return;
                this.composed = true;
                if (!options.autoFocus || early) return;
                const memory = options.restoreFocus ? rememberedFocus : null;
                rememberedFocus = null;
                this.autoFocusWhenReady(current, memory);
            })
            .catch((error: unknown) => {
                console.error('[JellyfinMod] Home sections failed to load', error);
            });
    }

    onPause() {
        this.resumed = false;
        this.topFocusOwnership?.release();
        this.focusOwnership?.release();
        if (layoutManager.tv) rememberedFocus = this.currentFocus;
        else rememberedScroll = this.place;
        // Not homeSections.pause: the mod's React rows are .itemsContainer too and have no pause of their own.
        this.sections?.querySelectorAll<HTMLElement & { pause?: () => void }>('.itemsContainer').forEach(row => {
            row.pause?.();
        });
    }

    /** @param keepBackdrop leaving Home for another page, whose own backdrop must not be cleared */
    destroy(keepBackdrop = false) {
        this.topFocusOwnership?.release();
        this.focusOwnership?.release();
        this.generation++;
        this.unbind();
        window.removeEventListener(HOME_TOP_EVENT, this.onTop);
        window.removeEventListener('scroll', this.onScroll);
        this.lastFocused = null;
        if (this.sections) {
            unmountHomeRows(this.sections);
            homeSections.destroySections(this.sections);
        }
        this.stopHold?.();
        this.unmountHero?.();
        this.unmountHero = null;
        this.heroMount?.remove();
        this.heroMount = null;
        this.sections = null;
        if (!keepBackdrop) clearBackdrop();
    }

    /**
     * The first focus on the TV, once there is something at the top to take it (UX §13 rules 1–2).
     *
     * The hero and the merged rows are React and fetch their own data, so they arrive after the sections have been
     * composed. Focusing straight away put the ring on the first upstream row (My Media) and then drew the hero and
     * Continue Watching *above* it, which is exactly the "nothing arrives above the focus ring" rule broken. So the
     * focus waits, briefly, for the hero's Play; with no hero it falls back to upstream's first-focusable rule, and
     * a user who has already moved is never pulled back.
     *
     * Coming back to Home, the target is instead the card the user left from, once its row has rendered.
     */
    private stillWaiting(waited: number) {
        // The hero not chosen yet, or Home still behind the spinner: its Play may yet come (a slow server).
        const coming = !this.composed || homeHeld('hero') || !!this.heroMount?.classList.contains(HOLD_CLASS);
        return waited < HERO_FOCUS_WAIT_MS || (coming && waited < HOME_FOCUS_LIMIT_MS);
    }

    private autoFocusWhenReady(generation: number, memory: FocusMemory | null, started = Date.now(), ownership = this.focusOwnership) {
        if (generation !== this.generation || !ownership?.owned()) return;
        const waited = Date.now() - started;
        const active = document.activeElement;
        if (active && active !== document.body && this.view.contains(active)) return;
        // Nothing behind the spinner takes the focus: OK would play what is not shown yet.
        if (this.heroMount?.classList.contains(HOLD_CLASS)) {
            requestAnimationFrame(() => this.autoFocusWhenReady(generation, memory, started, ownership));
            return;
        }
        // A remembered card given up for the logo or the bar's Home: the new visit's target instead.
        const remembered = this.topped ? null : memory;
        let target: HTMLElement | null | undefined;
        if (remembered) {
            // While the remembered row is still drawing, its place names something else, so the focus waits for it (TVR7: at
            // 4x slowdown Back landed on New Releases' Calendar button, 3 of 3).
            const found = resolveRemembered(this.view, remembered, waited < HERO_FOCUS_WAIT_MS);
            target = found.target;
            if (!target && (found.settled || waited >= HERO_FOCUS_WAIT_MS)) target = nearestCard(this.view, remembered);
            // Its whole slot has emptied: the visit starts as a new one does.
            if (!target && found.settled) {
                this.autoFocusWhenReady(generation, null, started, ownership);
                return;
            }
        } else {
            target = this.heroMount?.querySelector<HTMLElement>('.hero2 .actbar .play');
        }
        if (target) {
            focusManager.focus(target);
            return;
        }
        // The fallback waits for the rows too: the first focus starts before they are composed, and on a slow start the page would
        // otherwise have nothing but the settings link to focus (ten seconds at most).
        if (this.stillWaiting(waited)) {
            requestAnimationFrame(() => this.autoFocusWhenReady(generation, remembered, started, ownership));
            return;
        }
        focusManager.autoFocus(this.view);
    }

    /**
     * Back to Home puts every row and then the page where they were, each once its cells are in (a row that is too short yet keeps
     * the scroller at its end, so it is tried again); five seconds at most, and never against the user's own scrolling.
     */
    private restoreScroll(generation: number, memory: ScrollMemory) {
        let rows = memory.rows.filter(row => row.pos > 0);
        let stopped = false;
        const stop = () => {
            stopped = true;
        };
        const events = ['wheel', 'touchstart', 'mousedown', 'keydown'];
        const listen = (on: boolean) => {
            for (const name of events) {
                if (on) window.addEventListener(name, stop, { capture: true, passive: true, once: true });
                else window.removeEventListener(name, stop, { capture: true });
            }
        };
        listen(true);
        const started = Date.now();
        const step = () => {
            if (generation !== this.generation || stopped || this.topped || Date.now() - started > 5000) {
                listen(false);
                return;
            }
            const frames = rowFrames(this.view);
            rows = rows.filter(row => {
                const frame = frames.find(candidate => candidate.section === row.section && candidate.index === row.index)?.frame;
                if (!frame?.scrollToPosition || !frame.querySelector('.scrollSlider > [data-id]')) return true;
                frame.scrollToPosition(row.pos, true);
                return (frame.getScrollPosition?.() ?? 0) < row.pos - 1;
            });
            const room = document.documentElement.scrollHeight - window.innerHeight;
            if (room >= memory.y - 1) window.scrollTo(0, memory.y);
            // Every frame, so a row is put back on the frame its cells arrive instead of being seen at its start first.
            if (rows.length || Math.abs(window.scrollY - memory.y) > 1) requestAnimationFrame(step);
            else listen(false);
        };
        step();
    }

    /** The hero sits above the sections, and only where there is room for it. */
    private mountHero() {
        if (this.heroMount || !this.sections) return;
        // Before the hero mounts, so its first word is heard.
        holdHome();
        // The TV layout gets the hero too, but the shell has to be able to focus past it; that is why it is a
        // sibling of the sections rather than wrapping them.
        const mount = document.createElement('div');
        mount.className = 'jfmod-homeHeroMount';
        this.sections.before(mount);
        this.heroMount = mount;
        this.unmountHero = renderComponent(HomeHero, {}, mount);
        if (layoutManager.tv) mount.classList.add('jfmod-homeHeroTv');
        // The setup banner and the Trakt reconnect notice that stood under the hero are rows of the notifications bar now (nm, the
        // user 2026-12-02: "Notifications should be used"; the banner's removal confirmed 2026-12-04).
        // With what stands under the rows (the TV's settings buttons), so nothing shows alone and is then pushed down.
        const under = Array.from(this.sections.parentElement?.children ?? []).filter((node): node is HTMLElement => node instanceof HTMLElement
            && !!(this.sections!.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING));
        this.drawTogether([mount, this.sections, ...under]);
    }

    /**
     * Home shows in one go (the user, 2026-12-24): behind the spinner until the hero with its picture and ratings, the rows' cards and
     * the pictures on the first screen are all in, `HOME_HOLD_MS` at most. The hero's room is kept from the start (`heroHeight`),
     * and closes when there is none.
     */
    private drawTogether(parts: HTMLElement[]) {
        const [hero, ...rest] = parts;
        hero.style.minHeight = heroHeight() + 'px';
        parts.forEach(part => {
            part.classList.add(HOLD_CLASS);
        });
        loading.show();
        // Keys for a page nobody sees yet go nowhere, and leave its first focus to it.
        const onKey = (event: KeyboardEvent) => {
            const active = document.activeElement;
            if (!KEYS_HELD.includes(getKeyName(event) ?? '') || (active && active !== document.body && !parts.some(part => part.contains(active)))) return;
            event.preventDefault();
            event.stopImmediatePropagation();
        };
        if (layoutManager.tv) window.addEventListener('keydown', onKey, true);
        let frame = 0;
        const show = () => {
            window.removeEventListener('keydown', onKey, true);
            parts.forEach(part => {
                part.classList.remove(HOLD_CLASS);
            });
            showBarWithHome(true);
            loading.hide();
        };
        const stop = () => {
            cancelAnimationFrame(frame);
            clearTimeout(cap);
            clearTimeout(end);
            hero.style.minHeight = '';
            show();
            this.stopHold = null;
        };
        const cap = setTimeout(show, HOME_HOLD_MS);
        // A part that never answers (a read that hangs) gives the hero's room back after ten seconds.
        const end = setTimeout(stop, 10000);
        const onFirstScreen = (image: HTMLImageElement) => {
            const { top, left } = image.getBoundingClientRect();
            return top < window.innerHeight && left < window.innerWidth;
        };
        const ready = () => {
            const ratings = hero.querySelector('.jfmod-metaRatings');
            return this.composed && (!ratings || !!ratings.querySelector('[data-jfmod-rating-sources]')) && !hero.querySelector('.jfmod-heroFade:not(.jfmod-heroIn)')
                && !rest.some(part => part.querySelector('.jfmod-loadingCell, [data-jfmod-row-pending]'))
                && !rest.some(part => Array.from(part.querySelectorAll('img')).some(image => !image.complete && onFirstScreen(image)));
        };
        const check = () => {
            const chosen = !homeHeld('hero');
            // Chosen: the hero draws its own height, or there is none and its room closes.
            if (chosen) hero.style.minHeight = '';
            if (chosen && ready()) stop();
            else frame = requestAnimationFrame(check);
        };
        frame = requestAnimationFrame(check);
        this.stopHold = stop;
    }
}
