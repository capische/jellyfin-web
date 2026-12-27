/** A start this slow shows the app's own spinner, or whatever else it has to say, instead. */
const START_LIMIT_MS = 15_000;

/**
 * The logo the page itself draws (`shell/start.html`), before any script has run, stays until the first page of the app is there: Home
 * drawn whole, or another page that has finished loading (the user, 2026-12-26: startup page B).
 */
export const endStartPage = () => document.getElementById('jfmodStart')?.remove();

/** Something has finished loading: the end of the start on any page but Home, which says so itself once it is drawn (`showBarWithHome`). */
export const pageLoaded = () => {
    if (!/^(#\/?(home.*)?)?$/.test(window.location.hash)) endStartPage();
};

setTimeout(endStartPage, START_LIMIT_MS);
