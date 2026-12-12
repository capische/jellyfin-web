import { clearBackdrop } from 'components/backdrop/backdrop';
import * as homeSections from 'components/homesections/homesections';
import focusManager from 'components/focusManager';
import layoutManager from 'components/layoutManager';
import { selectedTabIndex } from 'components/maintabsmanager';
import { ServerConnections } from 'lib/jellyfin-apiclient';
import * as userSettings from 'scripts/settings/userSettings';
import { renderComponent } from 'utils/reactUtils';

import HomeHero from '../components/HomeHero';
import { heroHeight } from '../design/Hero';
import { composeHomeSections, unmountHomeRows } from './homeSections';
import { holdHome, homeHeld } from '../utils/homeHold';
import { createFocusOwnership, takeNavigationFocus, topBarFocus, type FocusOwnership } from '../utils/focusOwnership';

/** How long the TV's first focus waits for the hero before falling back to the first row. */
const HERO_FOCUS_WAIT_MS = 3000;
const HERO_FOCUS_POLL_MS = 100;
/** Sent by the bar's logo and Home while Home is on screen (design/Bar.tsx). */
const HOME_TOP_EVENT = 'jfmod-home-top';

/** Where the D-pad was when the user left Home: the section slot, the card's identity, and its position. */
interface FocusMemory {
    section: string;
    selector: string | null;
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

const captureFocus = (view: HTMLElement, active: HTMLElement | null): FocusMemory | null => {
    if (!active || !view.contains(active)) return null;
    // The slot itself, not a section a merged row draws inside it.
    const section = active.closest<HTMLElement>('.homeSectionsContainer > .verticalSection');
    const slot = section ? [...section.classList].find(name => /^section\d+$/.test(name)) : undefined;
    if (!section || !slot) return null;
    const id = active.getAttribute('data-id') ?? '';
    const tmdbId = active.getAttribute('data-jfmod-tmdb-id') ?? '';
    let selector: string | null = null;
    if (IDENTITY.test(id)) selector = `[data-id="${id}"]`;
    else if (IDENTITY.test(tmdbId)) selector = `[data-jfmod-tmdb-id="${tmdbId}"]`;
    // Posters have stable identity and sibling order; no visibility/layout scan belongs on held directional input.
    const index = selector ? Array.prototype.indexOf.call(active.parentElement?.children ?? [], active) as number :
        (focusManager.getFocusableElements(section) as HTMLElement[]).indexOf(active);
    return { section: slot, selector, index };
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

const rowFrames = (view: HTMLElement) => Array.from(view.querySelectorAll<HTMLElement>('.homeSectionsContainer > .verticalSection')).flatMap(section => {
    const slot = [...section.classList].find(name => /^section\d+$/.test(name)) ?? '';
    return Array.from(section.querySelectorAll<RowFrame>('.emby-scroller')).map((frame, index) => ({ section: slot, index, frame }));
});

/** The remembered element, once its row has rendered; the same position in that row if the card itself is gone. */
const findRemembered = (view: HTMLElement, memory: FocusMemory): HTMLElement | null => {
    const section = view.querySelector<HTMLElement>('.homeSectionsContainer > .verticalSection.' + memory.section);
    if (!section) return null;
    const focusables: HTMLElement[] = focusManager.getFocusableElements(section);
    if (!focusables.length) return null;
    const exact = memory.selector ? section.querySelector<HTMLElement>(memory.selector) : null;
    if (exact && focusables.includes(exact)) return exact;
    return memory.index >= 0 ? focusables[Math.min(memory.index, focusables.length - 1)] : null;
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

    private readonly view: HTMLElement;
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
        // Only when another tab is on: selecting the tab already on runs its resume again.
        if (!this.view.classList.contains('is-active')) selectedTabIndex(0);
        window.scrollTo(0, 0);
        if (layoutManager.tv) {
            this.focusOwnership?.release();
            this.topFocusOwnership?.release();
            const ownership = createFocusOwnership(document.activeElement);
            this.topFocusOwnership = ownership;
            this.autoFocusWhenReady(this.generation, null, 0, ownership);
        }
    };

    constructor(view: HTMLElement) {
        this.view = view;
        this.sections = view.querySelector<HTMLElement>('.sections');
        window.addEventListener(HOME_TOP_EVENT, this.onTop);
        if (layoutManager.tv) {
            view.addEventListener('focusin', this.onFocusIn);
            // A stale row can be replaced after Back already restored its card. Keep that card's identity when its
            // DOM node disappears, but never move off a control the viewer has chosen meanwhile.
            this.focusObserver = new MutationObserver(() => {
                if (!this.resumed || document.activeElement !== document.body || !this.lastFocused || this.lastFocused.isConnected
                    || !this.currentFocus || !view.isConnected || !view.getClientRects().length) return;
                const target = findRemembered(view, this.currentFocus);
                if (target) focusManager.focus(target);
            });
            this.focusObserver.observe(view, { childList: true, subtree: true });
        } else {
            window.addEventListener('scroll', this.onScroll, { passive: true });
            // A row's own scroll: the native one, or the transform's `scrollanimate`; neither bubbles, so caught on the way down.
            view.addEventListener('scroll', this.onScroll, { capture: true, passive: true });
            view.addEventListener('scrollanimate', this.onScroll, { capture: true, passive: true });
        }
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
            return;
        }

        const current = ++this.generation;
        const apiClient = ServerConnections.currentApiClient();
        if (!apiClient) return;

        void apiClient.getCurrentUser()
            .then(async (user: { Id?: string }) => {
                const views = await apiClient.getUserViews({}, apiClient.getCurrentUserId());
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
                if (!options.autoFocus) return;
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
        this.focusObserver?.disconnect();
        this.view.removeEventListener('focusin', this.onFocusIn);
        window.removeEventListener(HOME_TOP_EVENT, this.onTop);
        window.removeEventListener('scroll', this.onScroll);
        this.view.removeEventListener('scroll', this.onScroll, { capture: true });
        this.view.removeEventListener('scrollanimate', this.onScroll, { capture: true });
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
    private autoFocusWhenReady(generation: number, memory: FocusMemory | null, waited = 0, ownership = this.focusOwnership) {
        if (generation !== this.generation) return;
        if (!ownership?.owned()) return;
        const active = document.activeElement;
        if (active && active !== document.body && this.view.contains(active)) return;
        // A remembered card given up for the logo or the bar's Home: the new visit's target instead.
        const remembered = this.topped ? null : memory;
        let target = remembered ?
            findRemembered(this.view, remembered) :
            this.heroMount?.querySelector<HTMLElement>('.hero2 .actbar .play');
        // "The same position" is for a card that has left a row that is drawn. While the slot is still drawing (the card is in
        // but cannot take the focus yet, or one of the slot's rows has no card yet) the position names something else, so the
        // remembered card waits (TVR7: at 4x slowdown Back landed on New Releases' Calendar button, 3 of 3).
        if (target && remembered?.selector && !target.matches(remembered.selector) && waited < HERO_FOCUS_WAIT_MS) {
            const slot = target.closest('.homeSectionsContainer > .verticalSection');
            const rows = Array.from(slot?.querySelectorAll('.emby-scroller') ?? []);
            if (slot?.querySelector(remembered.selector) || !rows.length || rows.some(row => !row.querySelector(CARD_IDENTITY))) target = null;
        }
        if (target) {
            focusManager.focus(target);
            return;
        }
        if (waited < HERO_FOCUS_WAIT_MS) {
            setTimeout(() => this.autoFocusWhenReady(generation, remembered, waited + HERO_FOCUS_POLL_MS, ownership), HERO_FOCUS_POLL_MS);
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
     * Nothing arrives above a row already on screen (`utils/homeHold.ts`). The hero's room is kept from the start (its height
     * is the window's, `heroHeight`) and the hero is shown in it once it is chosen and its ratings line has settled; the rows
     * show at once (the user, 2026-11-25: a placeholder is fine, so the rows need not wait for the hero; the notices they once
     * waited for are rows of the notifications bar now). A second at most for the hero.
     */
    private drawTogether(parts: HTMLElement[]) {
        const [hero, ...rest] = parts;
        hero.style.minHeight = heroHeight() + 'px';
        parts.forEach(part => {
            part.style.opacity = '0';
        });
        let frame = 0;
        let heroShown = false;
        let restShown = false;
        const showHero = () => {
            hero.style.opacity = '';
            heroShown = true;
        };
        const showRest = () => {
            rest.forEach(part => {
                part.style.opacity = '';
            });
            restShown = true;
        };
        const cap = setTimeout(() => {
            showHero();
            showRest();
        }, 1000);
        const stop = () => {
            cancelAnimationFrame(frame);
            clearTimeout(cap);
            clearTimeout(end);
            hero.style.minHeight = '';
            showHero();
            showRest();
            this.stopHold = null;
        };
        // A part that never answers (a read that hangs) gives the hero's room back after ten seconds.
        const end = setTimeout(stop, 10000);
        const check = () => {
            const chosen = !homeHeld('hero');
            // Chosen: the hero draws its own height, or there is none and its room closes.
            if (chosen) hero.style.minHeight = '';
            const ratings = hero.querySelector('.jfmod-metaRatings');
            if (!heroShown && chosen && (!ratings || ratings.querySelector('[data-jfmod-rating-sources]'))) showHero();
            if (!restShown) showRest();
            if (heroShown && restShown && chosen) stop();
            else frame = requestAnimationFrame(check);
        };
        frame = requestAnimationFrame(check);
        this.stopHold = stop;
    }
}
