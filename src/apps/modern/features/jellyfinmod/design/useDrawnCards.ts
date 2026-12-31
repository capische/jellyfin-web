import layoutManager from 'components/layoutManager';
import { startTransition, useEffect, useState } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';

import { rememberedTvCard } from '../hooks/useTvGridFocus';
import type { BrowseRow } from '../types/browse';

/** The TV's poster grid is six across (`useTvGridFocus`). */
const ACROSS = 6;
/** A screen shows two rows and a part of the third. */
const FIRST = 3 * ACROSS;

/**
 * How many of a library's cards are drawn (ip.71). The TV drew all hundred at once and stood still for 1 s on Movies and 1.8 s on Shows
 * (the G2, 2026-12-31): now its first screen, then a row in each idle moment. Back draws to under the card it returns to.
 */
export const useDrawnCards = (rows: BrowseRow[]) => {
    const { pathname, search } = useLocation();
    const returning = useNavigationType() === 'POP';
    const [drawn, setDrawn] = useState(FIRST);
    const left = returning ? rememberedTvCard(pathname + search) : undefined;
    const back = left ? rows.findIndex(row => left === (row.kind === 'native' ? 'id:' + row.nativeItem.Id : 'tmdb:' + row.entry.tmdbId)) : -1;
    const count = layoutManager.tv ? Math.min(rows.length, Math.max(drawn, back + 1 + FIRST)) : rows.length;
    const more = count < rows.length;
    useEffect(() => {
        if (!more) return;
        // eslint-disable-next-line compat/compat -- the TV only
        const idle = window.requestIdleCallback(() => startTransition(() => setDrawn(count + ACROSS)), { timeout: 200 });
        return () => window.cancelIdleCallback(idle);
    }, [more, count]);
    return count;
};
