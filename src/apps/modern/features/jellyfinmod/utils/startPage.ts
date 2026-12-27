/** A start this slow shows the app's own spinner, or whatever else it has to say, instead. */
const START_LIMIT_MS = 15_000;

/**
 * The logo the page itself draws (`shell/start.html`), before any script has run, stays until the first page of the app is there: Home
 * drawn whole, or another page that has finished loading (the user, 2026-12-26: startup page B).
 */
export const endStartPage = () => document.getElementById('jfmodStart')?.remove();

/** Home is steady after φ⁻³ s of frames of which none took longer than `SLOW_FRAME_MS`; one that never is shows after φ s. */
const STEADY_MS = 236;
const SLOW_FRAME_MS = 50;
const STEADY_LIMIT_MS = 1618;

/**
 * On the TV the logo also covers what comes just after Home is drawn (the bell's count, the marks, the code of the next pages), which made
 * its first moments stutter (ip.40, the user, 2026-12-27: "I'd expect it to be prebuilt before showing"). Keys pressed on the logo go nowhere.
 */
export const endStartPageSteady = () => {
    if (!document.getElementById('jfmodStart')) return;
    const onKey = (event: KeyboardEvent) => {
        event.preventDefault();
        event.stopImmediatePropagation();
    };
    window.addEventListener('keydown', onKey, true);
    const start = performance.now();
    let last = start;
    let steadySince = start;
    const frame = () => {
        const now = performance.now();
        if (now - last > SLOW_FRAME_MS) steadySince = now;
        last = now;
        if (now - steadySince < STEADY_MS && now - start < STEADY_LIMIT_MS) {
            requestAnimationFrame(frame);
            return;
        }
        window.removeEventListener('keydown', onKey, true);
        endStartPage();
    };
    requestAnimationFrame(frame);
};

/** Something has finished loading: the end of the start on any page but Home, which says so itself once it is drawn (`showBarWithHome`). */
export const pageLoaded = () => {
    if (!/^(#\/?(home.*)?)?$/.test(window.location.hash)) endStartPage();
};

setTimeout(endStartPage, START_LIMIT_MS);
