import layoutManager from 'components/layoutManager';
import { startTransition, useEffect, useState } from 'react';
import { flushSync } from 'react-dom';

import type { BrowseRow } from '../types/browse';
import { offerMoreCards } from '../utils/moreCards';

/** The TV's poster grid is six across (`useTvGridFocus`). */
const ACROSS = 6;
/** The TV's screen shows two rows; the third is drawn in the first idle moment (ip.77). */
const FIRST = 2 * ACROSS;

/** Runs `step` in the next idle moment, while there is `more`: the TV draws a long page in small parts. `at` changes with each. */
export const useIdleStep = (more: boolean, at: number, step: () => void) => {
    useEffect(() => {
        if (!more) return;
        // eslint-disable-next-line compat/compat -- the TV only
        const idle = window.requestIdleCallback(() => startTransition(step), { timeout: 200 });
        return () => window.cancelIdleCallback(idle);
        // Once for each part.
    }, [more, at]);
};

/**
 * How many of a library's cards are drawn (ip.71). The TV drew all hundred at once and stood still for 1 s on Movies and 1.8 s on Shows
 * (the G2, 2026-12-31): now its first screen, then a row in each idle moment. Back draws to under the card it returns to (`left`).
 */
export const useDrawnCards = (rows: BrowseRow[], list: string, left?: string) => {
    // Another page or filter (`list`) starts again; the same list read again keeps what it has.
    const [state, setState] = useState({ list, drawn: FIRST });
    // The list Back returned to: another one, chosen after it, does not draw to that card.
    const [returned, setReturned] = useState<string>();
    const drawn = state.list === list ? state.drawn : FIRST;
    const found = left ? rows.findIndex(row => left === (row.kind === 'native' ? 'id:' + row.nativeItem.Id : 'tmdb:' + row.entry.tmdbId)) : -1;
    if (found >= 0 && returned === undefined) setReturned(list);
    const back = returned === undefined || returned === list ? found : -1;
    const count = layoutManager.tv ? Math.min(rows.length, Math.max(drawn, back + 1 + FIRST)) : rows.length;
    const more = count < rows.length;
    const add = () => setState({ list, drawn: count + ACROSS });
    useIdleStep(more, count, add);
    useEffect(() => (more ? offerMoreCards(() => flushSync(add)) : undefined));
    return count;
};
