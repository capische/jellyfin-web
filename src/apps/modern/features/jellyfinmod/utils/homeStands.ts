import { useSyncExternalStore } from 'react';

import { homeHeld } from './homeHold';

/**
 * Whether Home has been drawn since the app started (ip.10, ip.11). What Home does not need for its first drawing, the code of
 * other pages and reads such as the notifications, waits for it. True from the start in the stock interface and when the app opens
 * on another page; true for good once Home's hero is chosen and a card is in, after `LIMIT_MS` whatever is missing.
 */
const LOOK_MS = 50;
const LIMIT_MS = 3000;
const CARD = '#homeTab .sections .cell:not(.jfmod-loadingCell), #homeTab .sections .card';

let stands = !window.__jfmodBundle;
const waiting = new Set<() => void>();

const drawn = () => {
    const path = window.location.hash.replace(/^#/, '').split('?')[0];
    if (path && path !== '/' && path !== '/home') return true;
    return !!document.querySelector('.jfmod-homeHeroMount') && !homeHeld() && !!document.querySelector(CARD);
};

/** Called once as the app starts. Nothing counts before the shell's header is there: the title page's code fails without it. */
export const watchHomeStands = () => {
    let since = 0;
    const timer = setInterval(() => {
        if (!document.querySelector('.skinHeader')) return;
        since = since || Date.now();
        if (!drawn() && Date.now() - since < LIMIT_MS) return;
        clearInterval(timer);
        // After the frame that shows it is painted.
        requestAnimationFrame(() => setTimeout(() => {
            stands = true;
            for (const told of [...waiting]) told();
        }));
    }, LOOK_MS);
};

const subscribe = (told: () => void) => {
    waiting.add(told);
    return () => {
        waiting.delete(told);
    };
};

export const homeStands = () => stands;
export const useHomeStands = () => useSyncExternalStore(subscribe, homeStands);

/** Runs `then` once Home stands; at once when it does already. */
export const onceHomeStands = (then: () => void) => {
    if (stands) {
        then();
        return;
    }
    const stop = subscribe(() => {
        stop();
        then();
    });
};
