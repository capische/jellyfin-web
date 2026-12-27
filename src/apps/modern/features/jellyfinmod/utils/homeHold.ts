import { useEffect } from 'react';

import layoutManager from 'components/layoutManager';

import { endStartPage, endStartPageSteady } from './startPage';

/**
 * Home is drawn in one go (the user, 2026-11-25: "everything is supposed to be in place with no moving"): the hero arrives after
 * the rows and used to push them down. The Home tab holds the page hidden (`homeTab.ts`) until
 * each part named here has said whether it draws anything.
 */
const held = new Set<string>();

const HOME_PARTS = ['hero'];

export const holdHome = () => {
    held.clear();
    for (const part of HOME_PARTS) held.add(part);
};

export const homeHeld = (part?: string) => (part ? held.has(part) : held.size > 0);

/** A part of Home says it is still reading (`pending`) or has what it draws, which may be nothing. */
export const useHomePart = (part: string, pending: boolean) => {
    useEffect(() => {
        if (!pending) held.delete(part);
    }, [part, pending]);
};

/** On `html` from the first page the app shows: until then the bar waits, so an app that opens on Home shows both in one frame (ip.28).
 * `home`: Home itself is drawn. */
export const showBarWithHome = (home = false) => {
    document.documentElement.classList.add('jfmod-barShown');
    if (home && layoutManager.tv) endStartPageSteady();
    else endStartPage();
};
