import ResizeObserver from 'resize-observer-polyfill';

/**
 * Runs `measure` once the browser has laid out the frame `node` is drawn in, before it is painted, and again when the node's size changes.
 * Measured from a layout effect instead, each of a page's measures made the browser lay the page out for itself: seven times over on a
 * TV just back from the player, about 0.2 s each (the G2's log, 2026-12-26). Returns its stop.
 */
export const afterLayout = (node: Element, measure: () => void) => {
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
};
