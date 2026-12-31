import layoutManager from 'components/layoutManager';
import { useEffect, useRef } from 'react';

import { betweenKeys } from '../utils/betweenKeys';

/**
 * A title page's row under the TV's screen loads the pictures of its first screen while the remote rests (ip.70). webOS asks for a lazy
 * one only once it is on the screen: the first way down to Cast read, decoded and drew about 15 portraits while the page glided, 2 to 8
 * late frames on the G2 (2026-12-31). For the row's own element; those further along the row stay lazy.
 */
export const usePicturesAhead = () => {
    const row = useRef<HTMLDivElement>(null);
    // After every drawing: a row's cards change with the episode chosen above it.
    useEffect(() => (layoutManager.tv ? betweenKeys(() => {
        for (const image of row.current?.querySelectorAll('img') ?? []) {
            if (image.complete || image.getBoundingClientRect().left >= window.innerWidth) continue;
            image.loading = 'eager';
            // Decoded now too, not as it is first drawn. One that fails is its card's own to handle.
            image.decode().catch(() => undefined);
        }
    }) : undefined));
    return row;
};
