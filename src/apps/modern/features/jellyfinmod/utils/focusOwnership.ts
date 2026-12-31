/**
 * Whether a page may still place TV focus itself. Stock detail pages focus their first action once; this page's actions
 * arrive in stages (the entry, then the plugin's capabilities), so it may move its own automatic focus forward, but only
 * until the user acts. Ownership starts at `viewshow`, before anything loads, so any key, click or touch during loading
 * ends it, and a focus target that is already valid when the page opens (a header control the user selected, or the
 * target Back restored) is kept.
 *
 * One case is not a choice made on the new page: a history return (the remote's Back) pressed while the focus was in the
 * top bar. The bar belongs to no page, so its control is still focused and valid when the page comes back, but it was the
 * page left behind that the user was on. A grid or Home that remembers its card then takes the focus back to that card,
 * as it did before ownership (`topBarFocus`, passed as the opener); the next key still ends ownership.
 */
export interface FocusOwnership {
    /** True while no user input has happened since the visit began. */
    readonly owned: () => boolean;
    /** Whether the page may focus `target` now: owned, and nothing valid has focus except what the page itself placed. */
    readonly mayFocus: (target: HTMLElement) => boolean;
    /** Records that the page placed focus on `target`. */
    readonly placed: (target: HTMLElement) => void;
    /** Ends ownership and removes the listeners (the visit ended). */
    readonly release: () => void;
}

const EVENTS = ['keydown', 'pointerdown', 'mousedown', 'touchstart', 'click'] as const;

const isValidTarget = (element: Element | null): element is HTMLElement =>
    !!element && element !== document.body && element.isConnected && element.getClientRects().length > 0;

/**
 * An explicit navigation command may move off its opener, until the next user input ends ownership. A focus already in the opening
 * `page` is valid without asking the browser, which would lay the half-built page out for it, 0.03 s on the G2 (ip.80).
 */
export const createFocusOwnership = (opener?: Element | null, page?: Element | null): FocusOwnership => {
    const focused = document.activeElement;
    let owned = focused === opener || !(page?.contains(focused) || isValidTarget(focused));
    let last: HTMLElement | null = opener instanceof HTMLElement ? opener : null;
    const end = () => {
        owned = false;
    };
    for (const name of EVENTS) document.addEventListener(name, end, true);
    return {
        owned: () => owned,
        mayFocus: target => {
            if (!owned || target === document.activeElement) return false;
            const active = document.activeElement;
            return !isValidTarget(active) || active === last;
        },
        placed: target => {
            last = target;
        },
        release: () => {
            owned = false;
            for (const name of EVENTS) document.removeEventListener(name, end, true);
        }
    };
};

/** The focused control of the persistent top bar, which no page owns: on a history return it stands for the page left behind. */
export const topBarFocus = () => {
    const active = document.activeElement;
    return active?.closest('.tvbar') ? active : null;
};

let navigation: { origin: string; destination?: string; ownership: FocusOwnership } | undefined;

/** Record the actual bar command before routing; later input can cancel it while the destination loads. */
export const beginNavigationFocus = (opener: HTMLElement) => {
    navigation?.ownership.release();
    navigation = { origin: window.location.hash, ownership: createFocusOwnership(opener) };
};

/** The command navigated nowhere (its page is already the one on screen): nothing is left pending for a later page change. */
export const cancelNavigationFocus = () => {
    navigation?.ownership.release();
    navigation = undefined;
};

/** Give the destination the command's original ownership, rather than inferring intent from its current focus. */
export const takeNavigationFocus = (outgoing?: Element | null) => {
    const pending = navigation;
    if (pending && window.location.hash !== pending.origin) {
        navigation = undefined;
        if (!pending.destination || pending.destination === window.location.hash) return pending.ownership;
        pending.ownership.release();
    }
    return createFocusOwnership(outgoing);
};

// An unconsumed command must not authorize a later, unrelated route change.
window.addEventListener('hashchange', event => {
    if (!navigation) return;
    const hash = new URL(event.newURL).hash;
    if (!navigation.destination) {
        navigation.destination = hash;
    } else if (navigation.destination !== hash) {
        navigation.ownership.release();
        navigation = undefined;
    }
});
