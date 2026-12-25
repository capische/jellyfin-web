/** cubic-bezier(x1, 0, 0, 1) solved for x by bisection: the mod's --ease from rest (x1 0.236), at full speed at once when already moving (0). */
const ease = (t: number, x1: number) => {
    const curve = (a: number, b: number, u: number) => 3 * a * u * (1 - u) * (1 - u) + 3 * b * u * u * (1 - u) + u * u * u;
    let lo = 0;
    let hi = 1;
    for (let step = 0; step < 24; step++) {
        const mid = (lo + hi) / 2;
        if (curve(x1, 0, mid) < t) lo = mid;
        else hi = mid;
    }
    return curve(0, 1, (lo + hi) / 2);
};

/** φ⁻¹ s (--d3). */
const GLIDE_MS = 618;
let frame = 0;
let target: number | undefined;

/** Whether the page on screen glides when the TV's focus moves it (the user, 2026-12-24): Home and the title pages. */
export const pageGlides = () => document.documentElement.classList.contains('jfmod-chrome')
    && ['/home', '/details'].includes(window.location.hash.slice(1).split('?')[0]);

/**
 * Glides the page to `y`, as focus coming back up from Cast does. A new place while it moves goes on from where the page is; the page
 * scrolled by anything else meanwhile (another page, the pointer's wheel) is left to that.
 */
export const glidePage = (y: number) => {
    const end = Math.max(0, Math.min(Math.round(y), document.documentElement.scrollHeight - window.innerHeight));
    if (target === end) return;
    const moving = target !== undefined;
    cancelAnimationFrame(frame);
    target = undefined;
    const from = window.scrollY;
    if (Math.abs(end - from) < 1) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        window.scrollTo(0, end);
        return;
    }
    target = end;
    const start = performance.now();
    let at = from;
    const step = (now: number) => {
        if (Math.abs(window.scrollY - at) > 1) {
            target = undefined;
            return;
        }
        const t = Math.max(0, Math.min(1, (now - start) / GLIDE_MS));
        at = from + (end - from) * ease(t, moving ? 0 : 0.236);
        window.scrollTo(0, at);
        if (t < 1) frame = requestAnimationFrame(step);
        else target = undefined;
    };
    frame = requestAnimationFrame(step);
};
