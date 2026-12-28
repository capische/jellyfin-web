import { useEffect, useRef } from 'react';

import type { PlayedBadge } from '../constants/detailPage';
import { setTitleState, useTitleState } from './titleState';

/** The countdown on the head's Watched (design step 4, user 2026-10-07; UX §1.1 exception 1). */
export const usePlayedBadge = (view: HTMLElement, badge: PlayedBadge | null) => {
    const text = badge?.text;
    const kept = !!badge?.kept;
    const title = badge?.title ?? '';
    useEffect(() => {
        if (!text) return;
        setTitleState(view, { badge: { text, title, kept } });
        return () => setTitleState(view, { badge: undefined });
    }, [view, text, kept, title]);
};

/** How long the plugin takes to see a played change and start (or end) a retention window before the page asks again. */
const PLAYED_SETTLE_MS = 2500;

/**
 * When the title is marked watched, or no longer, the page asks the plugin again shortly after, so the badge follows a window that
 * the change started or ended without reloading the page.
 */
export const usePlayedRefresh = (view: HTMLElement, refresh: () => void) => {
    const refreshRef = useRef(refresh);
    refreshRef.current = refresh;
    const { played } = useTitleState(view);
    const last = useRef(played);
    useEffect(() => {
        if (played === undefined || last.current === played) return;
        const known = last.current !== undefined;
        last.current = played;
        if (!known) return;
        const timer = window.setTimeout(() => refreshRef.current(), PLAYED_SETTLE_MS);
        return () => window.clearTimeout(timer);
    }, [played]);
};
