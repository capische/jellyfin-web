import layoutManager from 'components/layoutManager';
import { type RefObject, useEffect, useRef } from 'react';

import { betweenKeys } from '../utils/betweenKeys';
import { useHomeStands } from '../utils/homeStands';

/*
 * On the TV, pictures under the screen load while the remote rests (ip.70, ip.71). webOS asks for a lazy one only once it is on the
 * screen: the first way down to Cast read, decoded and drew about 15 portraits while the page glided, 2 to 8 late frames on the G2, and
 * Home's rows and the library grids did the same (2026-12-31). Those further along a row stay lazy.
 */

/** `reach`: how far over and under the screen, in screens. */
const load = (root: HTMLElement | null, reach: number) => {
    // Home kept out of the page while another is open.
    if (!root?.isConnected) return;
    for (const image of root.querySelectorAll('img')) {
        if (image.complete) continue;
        const { top, bottom, left, right } = image.getBoundingClientRect();
        if (top > window.innerHeight * (1 + reach)) return;
        if (left >= window.innerWidth || right <= 0 || bottom < -window.innerHeight * reach) continue;
        image.loading = 'eager';
        // Decoded now too, not as it is first drawn. One that fails is its card's own to handle.
        image.decode().catch(() => undefined);
    }
};

/** For a row, or a page of rows: the first screen of each. Nothing before Home has been drawn. */
export const usePicturesAhead = (given?: RefObject<HTMLDivElement>) => {
    const own = useRef<HTMLDivElement>(null);
    const row = given ?? own;
    const stands = useHomeStands();
    // After every drawing: a row's cards change with what is chosen or read.
    useEffect(() => (stands && layoutManager.tv ? betweenKeys(() => load(row.current, Infinity)) : undefined));
    return row;
};

/** How far over and under the screen a grid's posters are loaded, in screens (φ). */
const REACH = 1.618;
/** For a long grid: the rows next to the screen, again after each step through it. `drawn` is how many cards it has. */
export const useGridPicturesAhead = (drawn: number) => {
    const grid = useRef<HTMLDivElement>(null);
    useEffect(() => {
        const root = grid.current;
        if (!root || !layoutManager.tv) return;
        let stop: (() => void) | undefined;
        const next = () => {
            stop?.();
            stop = betweenKeys(() => load(root, REACH));
        };
        next();
        root.addEventListener('focusin', next);
        return () => {
            stop?.();
            root.removeEventListener('focusin', next);
        };
    }, [drawn]);
    return grid;
};
