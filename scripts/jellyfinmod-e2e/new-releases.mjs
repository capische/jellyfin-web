/* eslint-disable compat/compat, no-restricted-globals, @stylistic/max-statements-per-line, no-empty-function, sonarjs/cognitive-complexity -- a Node acceptance runner, not shipped code */
/* global window, document, ApiClient, localStorage, location, getComputedStyle */
// New Releases (NEW-RELEASES.md, nr.t3 and nr.t4) in a real browser against a running mod instance with the plugin's endpoint,
// signed in as oleksii with an empty password. Read-only: it opens pages and clicks cards, and changes nothing on the server, except
// the Watched step, which runs only on a local environment, only on a card of a named fixture show, and puts the episode's user
// data (played, position, play count, last played) back as it found it, whatever happens.
//   - Home: the row right under Start Watching, its title, count and three view icons, the corner dates (`AIRED 24 DEC`, `'25`
//     when not this year, the same day in a time zone west of UTC), its cards the endpoint's first 20 newest first;
//   - Continue Watching: no placeholder of a show the row shows, and the row has no show Continue Watching plays;
//   - a click on an episode card opens its series page with its season's first episode not watched selected (the card's
//     `openItemId`, else itself), a season card on that season; Back returns to Home; the computer's logo opens Home at the top, from another page and on Home itself (its Home tab when the
//     retained tab strip is on Favorites, and while a Back's sections still load), and the TV bar's Home on Home;
//   - the title opens the page in List; the three icons, Calendar, Posters and List in that order, open their views; the page's switcher moves between them in
//     place; a plain `#/newreleases` is List again (nothing remembered); the Calendar's coming episodes are faded with `AIRS`;
//   - phone: the title and the three icons on one line, no count; TV: the D-pad goes title → Calendar → Posters → List → the row;
//   - an episode card whose season has an earlier episode not watched: its disc (Home, Posters) and the List row's Download are
//     that episode's (`data-jfmod-download-id`, the still's `data-id`, and the cell's `data-jfmod-nofile` its file state), and the
//     picker they open names it (one with no file is preferred; one on disk has Play instead); it is closed at once and every grab
//     request is aborted, so nothing is ever grabbed. A Posters card opens that episode too.
//
//   JELLYFINMOD_TEST_URL=http://<host>:<port>/   a mod instance (18096, 28096, 48096) or a local environment on 127.0.0.1
//   [JELLYFINMOD_WEB_PATH=/web/]  [JELLYFINMOD_BROWSER=chromium|chrome]  [JELLYFINMOD_LAYOUTS=desktop,tv1080,mobile]
//   [JELLYFINMOD_THEME=dark|light]  the browser's theme for the user (appTheme, kept in this browser only)
//   [JELLYFINMOD_NR_PICKER=0]  skip opening the release picker (it searches the indexers); the attributes are still checked
//   [JELLYFINMOD_SHOTS=<folder>]  [JELLYFINMOD_NR_FIXTURES=<series name>,…]  the local environment's fixture shows the Watched
//   step may mark; without it the step is skipped
//   [JELLYFINMOD_HOME_ROWS_EXPECT=server|client]  whether Continue Watching and Start Watching must be read from the plugin's
//   endpoints (nr.t5) or built in the browser (an older plugin's 404); [JELLYFINMOD_HOME_ROWS_OUT=<file>] writes both rows' cards
//   per layout, and [JELLYFINMOD_HOME_ROWS_BASELINE=<file>] checks that they hold the same cards, in the same order, as that file
import { readFileSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

const origin = new URL(process.env.JELLYFINMOD_TEST_URL ?? (() => { throw new Error('JELLYFINMOD_TEST_URL is required'); })());
// Port 8096 is production on any host, a tunnel or a forward to it included (review P1, 2026-11-28).
if (origin.port === '8096') throw new Error('Never production');
const loopback = ['127.0.0.1', 'localhost'].includes(origin.hostname);
if (!loopback && !['18096', '28096', '48096'].includes(origin.port)) throw new Error('Runs on the mod instances or a local environment only');
const FIXTURES = new Set((process.env.JELLYFINMOD_NR_FIXTURES ?? '').split(',').map(value => value.trim()).filter(Boolean));
const WEB_PATH = process.env.JELLYFINMOD_WEB_PATH ?? '/web/';
const SHOTS = process.env.JELLYFINMOD_SHOTS ?? '.';
const tier = process.env.JELLYFINMOD_BROWSER ?? 'chromium';
const THEME = process.env.JELLYFINMOD_THEME ?? 'dark';
const PICKER = process.env.JELLYFINMOD_NR_PICKER !== '0';
const layouts = (process.env.JELLYFINMOD_LAYOUTS ?? 'desktop,tv1080,mobile').split(',').filter(Boolean);
const LAYOUTS = {
    // West of UTC on purpose: the label prints TMDB's date, never the day before (check 10).
    desktop: { viewport: { width: 1440, height: 900 }, timezoneId: 'America/Los_Angeles', locale: 'en-AU' },
    mobile: {
        viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true, locale: 'en-AU',
        userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36'
    },
    // The design's tablet: a window 600–899 px wide on the desktop layout (Root's readEnvironment).
    tablet: { viewport: { width: 820, height: 1180 }, locale: 'en-AU' },
    tv1080: { viewport: { width: 1920, height: 1080 }, tv: true, locale: 'en-AU' },
    tv720: { viewport: { width: 1280, height: 720 }, tv: true, locale: 'en-AU' }
};

/** Ends the API session the run signed in with, so the matrix leaves no sessions behind. */
const logOut = page => page.evaluate(() => fetch(ApiClient.getUrl('Sessions/Logout'), { method: 'POST',
    headers: { Authorization: `MediaBrowser Token="${ApiClient.accessToken()}"` } }).then(reply => reply.status)).catch(() => null);

const results = [];
const EXPECT_ROWS = process.env.JELLYFINMOD_HOME_ROWS_EXPECT;
const BASELINE_ROWS = process.env.JELLYFINMOD_HOME_ROWS_BASELINE ? JSON.parse(readFileSync(process.env.JELLYFINMOD_HOME_ROWS_BASELINE, 'utf8')) : null;
const homeRows = {};
const record = (label, check, pass, detail) => {
    const verdict = pass ? 'PASS' : 'FAIL';
    results.push({ label, check, verdict, detail });
    console.log(`${verdict} [${label}] ${check}${detail === undefined ? '' : ' · ' + JSON.stringify(detail).slice(0, 700)}`);
};

const norm = id => String(id ?? '').replace(/-/g, '').toLowerCase();
// Every series item of a card's show (a show in two libraries has two), as the app compares them.
const seriesOf = card => (card.seriesIds?.length ? card.seriesIds : [card.seriesId]).map(norm);

async function signIn(page, beforeSubmit) {
    await page.goto(new URL(WEB_PATH, origin).href, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => !!window.ApiClient, undefined, { timeout: 30000 });
    await page.waitForFunction(() => {
        try { return !!ApiClient.getCurrentUserId() || /login|selectuser|selectserver/.test(location.hash); } catch { return false; }
    }, undefined, { timeout: 30000 });
    if (await page.evaluate(() => { try { return !!ApiClient.getCurrentUserId(); } catch { return false; } })) return;
    const field = page.locator('#txtManualName');
    if (!await field.isVisible().catch(() => false)) {
        const chooser = page.locator('.btnManual').first();
        await chooser.waitFor({ state: 'attached', timeout: 20000 }).catch(() => {});
        if (await chooser.count()) await chooser.evaluate(node => node.click());
        await field.waitFor({ state: 'visible', timeout: 15000 });
    }
    await page.waitForTimeout(1000);
    await field.fill('oleksii');
    await page.locator('#txtManualPassword').fill('');
    if (beforeSubmit) await beforeSubmit();
    await page.locator('button:visible').filter({ hasText: 'Sign In' }).first().click();
    await page.waitForFunction(() => { try { return !!ApiClient.getCurrentUserId(); } catch { return false; } }, undefined, { timeout: 30000 });
    await page.waitForFunction(() => location.hash.startsWith('#/home'), undefined, { timeout: 30000 });
}

const apiGet = (page, path) => page.evaluate(async url => {
    const response = await fetch(ApiClient.getUrl(url), { headers: { Authorization: `MediaBrowser Token="${ApiClient.accessToken()}"` } });
    return response.ok ? response.json() : null;
}, path);

const go = async (page, hash) => {
    await page.evaluate(target => { location.hash = target; }, hash);
    await page.waitForTimeout(600);
};

/** The Home rows by title, each with its cards' item ids, and the New Releases row's header and corner labels. */
const readHome = page => page.evaluate(() => {
    const home = document.querySelector('.page:not(.hide) .homeSectionsContainer') ?? document;
    const sections = [...home.querySelectorAll('.sect')].filter(section => !section.hidden);
    const rows = sections.map(section => ({
        title: section.querySelector('h2.rowt .jfmod-nrGo')?.textContent?.trim() ?? section.querySelector('h2.rowt')?.textContent?.trim(),
        ids: [...section.querySelectorAll('.cell[data-id]')].map(cell => cell.dataset.id),
        nr: !!section.closest('.jfmod-nrRow')
    }));
    const nr = home.querySelector('.jfmod-nrRow .sect');
    const marks = nr ? [...nr.querySelectorAll('.cell[data-id]')].map(cell => {
        const mark = cell.querySelector('.corner > .cmark.air');
        return { id: cell.dataset.id, text: mark?.textContent ?? null, shown: mark ? getComputedStyle(mark).textTransform : null,
            cloud: !!cell.querySelector('.corner > .mark') };
    }) : [];
    const icons = nr ? [...nr.querySelectorAll('.jfmod-nrIcons a')].map(link => ({ href: link.getAttribute('href'), label: link.getAttribute('aria-label') })) : [];
    return { rows, marks, icons, count: nr?.querySelector('.jfmod-nrCount')?.textContent ?? null,
        countShown: nr ? getComputedStyle(nr.querySelector('.jfmod-nrCount') ?? nr).display !== 'none' : null,
        tile: nr?.querySelector('.jfmod-nrAll')?.textContent ?? null };
});

async function waitForRow(page) {
    await page.waitForFunction(() => {
        const nr = document.querySelector('.page:not(.hide) .jfmod-nrRow .sect');
        return !!nr && nr.querySelectorAll('.cell[data-id]').length > 0 && !nr.querySelector('.jfmod-loadingCell');
    }, undefined, { timeout: 45000 });
    await page.waitForTimeout(1200);
}

/**
 * A cold Home (check 14): a fresh browser context (no persisted query cache, service workers blocked), signed in, with one feed held
 * back 2.5 s; both rows are sampled every 50 ms from the sign-in click. A card seen in a row that is not in that row once everything
 * has settled showed and then left.
 */
async function coldHome(browser, layout, pattern) {
    const options = { ...LAYOUTS[layout], serviceWorkers: 'block' };
    const tv = !!options.tv;
    delete options.tv;
    const context = await browser.newContext(options);
    if (tv) await context.addInitScript(() => localStorage.setItem('layout', 'tv'));
    const page = await context.newPage();
    let delayed = 0;
    await page.route(url => pattern.test(url.pathname), async route => {
        delayed++;
        await new Promise(resolve => setTimeout(resolve, 2500));
        await route.continue().catch(() => {});
    });
    try {
        await signIn(page, () => page.evaluate(() => {
            const rows = () => {
                const home = document.querySelector('.page:not(.hide) .homeSectionsContainer');
                const result = { cw: [], nr: [], sw: [] };
                if (!home) return result;
                for (const section of home.querySelectorAll('.sect')) {
                    const ids = [...section.querySelectorAll('.cell[data-id]')].map(cell => cell.dataset.id);
                    if (section.closest('.jfmod-nrRow')) result.nr = ids;
                    else if (/Continue Watching/.test(section.querySelector('h2.rowt')?.textContent ?? '')) result.cw = ids;
                    else if (/Start Watching/.test(section.querySelector('h2.rowt')?.textContent ?? '')) result.sw = ids;
                }
                return result;
            };
            const state = { seen: { cw: new Set(), nr: new Set() }, first: { cw: null, nr: null, sw: null }, start: Date.now(), rows };
            state.timer = setInterval(() => {
                const now = rows();
                now.cw.forEach(id => state.seen.cw.add(id));
                now.nr.forEach(id => state.seen.nr.add(id));
                if (now.cw.length && state.first.cw === null) state.first.cw = Date.now() - state.start;
                if (now.nr.length && state.first.nr === null) state.first.nr = Date.now() - state.start;
                if (now.sw?.length && state.first.sw === null) state.first.sw = Date.now() - state.start;
            }, 50);
            window.jfmodNrSampler = state;
        }));
        await page.waitForTimeout(10000);
        const result = await page.evaluate(() => {
            const state = window.jfmodNrSampler;
            clearInterval(state.timer);
            const last = state.rows();
            return { cw: [...state.seen.cw].filter(id => !last.cw.includes(id)), nr: [...state.seen.nr].filter(id => !last.nr.includes(id)),
                final: { cw: last.cw.length, nr: last.nr.length }, firstMs: state.first };
        });
        return { ...result, delayed };
    } finally {
        await logOut(page);
        await context.close();
    }
}

const pad = value => String(value ?? '').padStart(2, '0');

// The seasons a card names (the user, 2026-11-29), written here from the copy, not from the app: a season card `Season 4`,
// `Season 3, 4`, `Season 3–7`; an episode card `S4:E7 · title`, `S3, S4:E7 · title`, `S2–S4:E7 · title`.
const multi = card => typeof card.firstSeasonNumber === 'number' && card.firstSeasonNumber < card.seasonNumber;
const lineOf = card => {
    const first = multi(card) ? card.firstSeasonNumber : card.seasonNumber;
    const span = card.seasonNumber - first + 1;
    const join = span === 2 ? ', ' : '\u2013';
    if (card.kind === 'season') return span === 1 ? `Season ${card.seasonNumber}` : `Season ${first}${join}${card.seasonNumber}`;
    const lead = span === 1 ? '' : `S${first}${join}`;
    return `${lead}S${card.seasonNumber}:E${card.episodeNumber}${card.title ? ' · ' + card.title : ''}`;
};

/**
 * Opens the release picker from `opener` (a click, or Enter on the TV), checks that its scope names `label` (`S02E01`), and closes
 * it without choosing anything. Returns what it read.
 */
async function pickerNames(page, opener, label, tv) {
    if (tv) {
        await opener.focus();
        await page.keyboard.press('Enter');
    } else {
        await opener.click();
    }
    const dialog = page.locator('.pickerDialog');
    const opened = await dialog.waitFor({ state: 'visible', timeout: 20000 }).then(() => true, () => false);
    let scope = null;
    if (opened) {
        scope = await page.waitForFunction(() => {
            const match = /Episode:\s*(S\d+E\d+)/.exec(document.querySelector('.pickerDialog .dlgbody')?.innerText ?? '');
            return match ? match[1] : null;
        }, undefined, { timeout: 20000 }).then(handle => handle.jsonValue(), () => null);
        await dialog.locator('.dlghead button[aria-label="Close"]').click();
        await dialog.waitFor({ state: 'detached', timeout: 10000 }).catch(() => {});
    }
    return { opened, scope, expected: label, closed: await dialog.count() === 0 };
}

async function run(browser, layout) {
    const name = `${layout}, ${THEME}, ${tier}`;
    const tv = !!LAYOUTS[layout].tv;
    const options = { ...LAYOUTS[layout] };
    delete options.tv;
    const context = await browser.newContext(options);
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(String(error.message).slice(0, 200)));
    const prefix = `${SHOTS}/${tier}-${THEME}-${layout}`;
    const shot = (file, fullPage = false) => page.screenshot({ path: `${prefix}-${file}.png`, fullPage }).catch(() => {});
    // Nothing is ever grabbed: the picker is only opened and closed, and a grab request would be aborted here.
    let grabs = 0;
    await page.route(url => /\/JellyfinMod\/Releases\/Grab/i.test(url.pathname), route => { grabs++; return route.abort(); });
    try {
        await signIn(page);
        if (tv) {
            await page.evaluate(() => localStorage.setItem('layout', 'tv'));
            await page.reload({ waitUntil: 'domcontentloaded' });
            await page.waitForFunction(() => { try { return !!ApiClient.getCurrentUserId(); } catch { return false; } }, undefined, { timeout: 30000 });
        }
        if (THEME !== 'dark') {
            await page.evaluate(value => localStorage.setItem(`${ApiClient.getCurrentUserId()}-appTheme`, value), THEME);
            await page.reload({ waitUntil: 'domcontentloaded' });
            await page.waitForFunction(() => { try { return !!ApiClient.getCurrentUserId(); } catch { return false; } }, undefined, { timeout: 30000 });
        }
        await page.waitForFunction(value => document.documentElement.getAttribute('data-theme') === value, THEME, { timeout: 15000 }).catch(() => {});
        record(name, `the ${THEME} theme is applied`, await page.evaluate(() => document.documentElement.getAttribute('data-theme')) === THEME);
        const answer = await apiGet(page, 'JellyfinMod/Home/NewReleases?limit=0&upcoming=true');
        record(name, 'the endpoint answers the signed-in user with cards', !!answer?.items?.length, answer && { total: answer.total, upcoming: answer.upcoming?.length });
        if (!answer?.items?.length) return;
        await go(page, '#/home');
        await waitForRow(page);
        const home = await readHome(page);
        const titles = home.rows.map(row => row.title);
        const startIndex = titles.findIndex(title => /Start Watching/.test(title ?? ''));
        const nrIndex = home.rows.findIndex(row => row.nr);
        record(name, 'the row is right under Start Watching, titled New Releases', nrIndex >= 0 && nrIndex === startIndex + 1 &&
            /^New Releases/.test(home.rows[nrIndex].title ?? ''), titles);

        // Continue Watching and Start Watching: from the plugin's endpoints or built here (nr.t5), and their cards for the comparison.
        const sources = await page.evaluate(() => performance.getEntriesByType('resource').map(entry => new URL(entry.name).pathname)
            .filter(path => /\/JellyfinMod\/Home\/(ContinueWatching|StartWatching)|\/Shows\/NextUp|\/Items\/Latest/.test(path)));
        const server = sources.some(path => path.endsWith('/JellyfinMod/Home/ContinueWatching')) && sources.some(path => path.endsWith('/JellyfinMod/Home/StartWatching'));
        const client = sources.some(path => path.endsWith('/Shows/NextUp')) && sources.some(path => path.endsWith('/Items/Latest'));
        if (EXPECT_ROWS) record(name, `Continue Watching and Start Watching are ${EXPECT_ROWS === 'server' ? "read from the plugin's endpoints" : 'built in the browser after the endpoints\' 404'}`,
            EXPECT_ROWS === 'server' ? server && !client : client, [...new Set(sources)]);
        homeRows[layout] = { cw: home.rows.find(row => /Continue Watching/.test(row.title ?? ''))?.ids ?? [],
            sw: home.rows.find(row => /Start Watching/.test(row.title ?? ''))?.ids ?? [] };
        if (BASELINE_ROWS?.[layout]) {
            for (const row of ['cw', 'sw']) record(name, `${row === 'cw' ? 'Continue Watching' : 'Start Watching'} holds the same cards, in the same order, as the baseline`,
                JSON.stringify(homeRows[layout][row]) === JSON.stringify(BASELINE_ROWS[layout][row]),
                { now: homeRows[layout][row], baseline: BASELINE_ROWS[layout][row] });
        }
        // Home's first paint, cold, with nothing held back: when each row first shows a card after the sign-in click.
        const paint = await coldHome(browser, layout, /^$/);
        record(name, 'Home first paint, cold (ms after sign-in to the first card of each row)', paint.firstMs.cw !== null && paint.firstMs.sw !== null,
            paint.firstMs);

        for (const [slow, pattern] of [['New Releases', /\/JellyfinMod\/Home\/NewReleases/],
            ['Continue Watching', /\/Shows\/NextUp|\/UserItems\/Resume|\/JellyfinMod\/Home\/ContinueWatching/]]) {
            const flicker = await coldHome(browser, layout, pattern);
            record(name, `while Home loads cold with ${slow} late, no card shows in a row and then leaves it`,
                flicker.delayed > 0 && !flicker.cw.length && !flicker.nr.length && flicker.final.nr > 0, flicker);
        }

        // Continue Watching's cards: which play and which are placeholders.
        const cw = home.rows.find(row => /Continue Watching/.test(row.title ?? ''));
        const cwItems = cw?.ids.length ? (await apiGet(page, `Users/${await page.evaluate(() => ApiClient.getCurrentUserId())}/Items?Ids=${cw.ids.join(',')}`))?.Items ?? [] : [];
        const playing = new Set(cwItems.filter(item => !item.IsPlaceHolder && item.SeriesId).map(item => norm(item.SeriesId)));
        const expected = answer.items.filter(card => !seriesOf(card).some(id => playing.has(id))).slice(0, 20);
        const shown = home.rows[nrIndex].ids.map(norm);
        record(name, 'the row draws the endpoint\'s cards newest first, the first 20, without a show Continue Watching plays',
            JSON.stringify(shown) === JSON.stringify(expected.map(card => norm(card.itemId))), { shown: shown.length, expected: expected.length });
        const rowSeries = new Set(expected.flatMap(seriesOf));
        const doubled = cwItems.filter(item => item.IsPlaceHolder && rowSeries.has(norm(item.SeriesId)));
        record(name, 'Continue Watching leaves out the placeholder of a show the row shows', doubled.length === 0, doubled.map(item => item.SeriesName));
        const user = await page.evaluate(() => ApiClient.getCurrentUserId());
        const nextUp = await apiGet(page, `Shows/NextUp?userId=${user}&limit=24&jfmodPlaceholders=true&enableResumable=false`);
        const takenOver = (nextUp?.Items ?? []).filter(item => item.IsPlaceHolder && rowSeries.has(norm(item.SeriesId))).map(item => item.SeriesName);
        record(name, 'there was a Next Up placeholder for a show in the row to leave out (the de-duplication is exercised)', takenOver.length > 0, takenOver);

        const byId = new Map(answer.items.map(card => [norm(card.itemId), card]));
        // The expected label in the browser's own locale (en-AU writes `June`, `Sept`), from TMDB's day at UTC.
        const labels = await page.evaluate(dates => Object.fromEntries(dates.map(date => {
            const [year, month, day] = date.split('-').map(Number);
            const text = new Date(Date.UTC(year, month - 1, day)).toLocaleDateString(navigator.language, { day: 'numeric', month: 'short', timeZone: 'UTC' });
            return [date, `AIRED ${text}${year === new Date().getFullYear() ? '' : ` '${String(year).slice(2)}`}`.toUpperCase()];
        })), answer.items.map(card => card.airDate));
        const wrong = home.marks.filter(mark => mark.text?.toUpperCase() !== labels[byId.get(norm(mark.id))?.airDate ?? ''] || mark.shown !== 'uppercase' || mark.cloud);
        record(name, 'every card shows its corner date (AIRED 24 DEC, \'25 when not this year) in caps, in place of the cloud, on TMDB\'s day',
            home.marks.length > 0 && wrong.length === 0, { sample: home.marks.slice(0, 3).map(mark => mark.text), wrong: wrong.slice(0, 3) });
        // A card that names earlier missed seasons says so in its second line (Season 3–7, S3, S4:E7 · title); the rest keep their own.
        const captions = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll('.page:not(.hide) .jfmod-nrRow .cell[data-id]')]
            .map(cell => [cell.dataset.id, cell.querySelectorAll('.capt .ln')[1]?.textContent ?? null])));
        const multiHome = expected.filter(multi);
        const wrongLines = multiHome.filter(card => captions[card.item.Id] !== lineOf(card));
        console.log(`INFO [${name}] cards naming missed seasons: ${answer.items.filter(multi).length} of ${answer.total}, on Home ${multiHome.length}: `
            + JSON.stringify(answer.items.filter(multi).map(card => `${card.seriesName}: ${lineOf(card)}`)));
        record(name, 'Home: a card naming missed seasons shows them in its second line (Season 3, 4 / Season 3–7 / S3, S4:E7 · title)',
            wrongLines.length === 0, { checked: multiHome.length, wrong: wrongLines.map(card => [lineOf(card), captions[card.item.Id]]) });
        record(name, 'the header holds the three view icons: Calendar, Posters, List', JSON.stringify(home.icons.map(icon => icon.label)) ===
            JSON.stringify(['Calendar', 'Posters', 'List']) && home.icons[0].href === '#/newreleases?view=a' && home.icons[1].href === '#/newreleases?view=c' &&
            home.icons[2].href === '#/newreleases', home.icons);
        if (layout === 'mobile') {
            const line = await page.evaluate(() => {
                const head = document.querySelector('.page:not(.hide) .jfmod-nrRow h2.rowt');
                const title = head.querySelector('.jfmod-nrGo').getBoundingClientRect();
                const icons = [...head.querySelectorAll('.jfmod-nrIcons .dbtn')].map(icon => icon.getBoundingClientRect());
                return { title: [title.top, title.bottom, title.width], icons: icons.map(icon => [icon.top, icon.width, icon.right]), width: window.innerWidth };
            });
            record(name, 'phone: the title and the three 40 px icons on one line, the count hidden', !home.countShown &&
                line.icons.every(icon => Math.abs(icon[0] - line.icons[0][0]) < 1 && Math.round(icon[1]) === 40) &&
                line.icons[0][0] < line.title[1] && line.icons[2][2] <= line.width, line);
        } else {
            record(name, 'the count shows the number of cards', home.count === String(answer.total), home.count);
        }
        await page.locator('.page:not(.hide) .jfmod-nrRow').scrollIntoViewIfNeeded().catch(() => {});
        await page.waitForTimeout(800);
        await shot('row');
        await page.locator('.page:not(.hide) .jfmod-nrRow').screenshot({ path: `${prefix}-row-only.png` }).catch(() => {});
        await page.locator('.page:not(.hide) .jfmod-nrRow h2.rowt').screenshot({ path: `${prefix}-row-header.png` }).catch(() => {});

        if (tv) {
            // The D-pad: the row's title, then Calendar, Posters and List from left to right, then down into the row.
            await page.locator('.page:not(.hide) .jfmod-nrGo').focus();
            const steps = [];
            const focused = () => page.evaluate(() => {
                const active = document.activeElement;
                if (active?.classList.contains('jfmod-nrGo')) return 'title';
                if (active?.classList.contains('jfmod-nrIcon')) return active.getAttribute('aria-label');
                if (active?.closest('.jfmod-nrRow .sect') && active.classList.contains('cell')) return 'row';
                return active?.className ?? null;
            });
            steps.push(await focused());
            for (let index = 0; index < 3; index++) {
                await page.keyboard.press('ArrowRight');
                await page.waitForTimeout(300);
                steps.push(await focused());
            }
            await page.keyboard.press('ArrowDown');
            await page.waitForTimeout(400);
            steps.push(await focused());
            record(name, 'TV: the D-pad goes title → Calendar → Posters → List → the row', JSON.stringify(steps) ===
                JSON.stringify(['title', 'Calendar', 'Posters', 'List', 'row']), steps);
            await page.locator('.page:not(.hide) .jfmod-nrRow h2.rowt').screenshot({ path: `${prefix}-header-focus.png` }).catch(() => {});
            await page.keyboard.press('Enter');
            await page.waitForTimeout(1500);
            record(name, 'TV: Enter on a card opens its series page', /#\/details\?id=/.test(await page.evaluate(() => location.hash)), await page.evaluate(() => location.hash));
            await page.keyboard.press('Backspace');
            await page.waitForTimeout(1500);
            if (!(await page.evaluate(() => location.hash)).startsWith('#/home')) await page.goBack();
            await page.waitForTimeout(1000);
        }

        // Clicks: an episode card and a season card open the series page on the right episode or season.
        for (const kind of ['episode', 'season']) {
            // An episode card that opens an earlier episode than its own, when there is one (the user, 2026-11-29).
            // A season card that names earlier missed seasons when there is one (it opens their first episode not watched).
            const card = expected.find(value => value.kind === kind && (kind !== 'episode' || (value.openItemId && norm(value.openItemId) !== norm(value.itemId))) &&
                (kind !== 'season' || multi(value)))
                ?? expected.find(value => value.kind === kind && (kind !== 'episode' || (value.openItemId && norm(value.openItemId) !== norm(value.itemId))))
                ?? expected.find(value => value.kind === kind);
            if (!card) { record(name, `a ${kind} card to click`, false, 'none on Home'); continue; }
            await go(page, '#/home');
            await waitForRow(page);
            const cell = page.locator(`.page:not(.hide) .jfmod-nrRow .cell[data-id="${card.item.Id}"]`);
            await cell.scrollIntoViewIfNeeded();
            await cell.locator('.capt').click();
            await page.waitForTimeout(1500);
            const hash = await page.evaluate(() => location.hash);
            const series = norm(card.item.SeriesId ?? card.seriesId);
            const query = new URLSearchParams(hash.split('?')[1]);
            const byEpisode = kind === 'episode' || !!card.openItemId;
            const ok = norm(query.get('id')) === series && (byEpisode ? norm(query.get('episodeId')) === norm(card.openItemId ?? card.itemId)
                : query.get('inSeason') === String(card.seasonNumber));
            let what = 'a season card opens its series page on that season';
            if (kind === 'episode') what = 'an episode card opens its series page with its first episode not watched selected';
            else if (byEpisode) what = `a season card naming missed seasons (${lineOf(card)}) opens its series page on their first episode not watched`;
            record(name, `a click on ${what}`, ok, hash);
            await page.goBack();
            await page.waitForTimeout(1200);
            record(name, `Back returns to Home (${kind})`, (await page.evaluate(() => location.hash)).startsWith('#/home'), await page.evaluate(() => location.hash));
        }

        // The bar's logo opens Home at the top, from a Home left scrolled (the user, 2026-11-30): it is a plain `#/home` link, which
        // the router reports as Back, and Home put back the scroll it was left at. The computer's bar only; the phone's menu routes.
        if (!tv && layout !== 'mobile') {
            await go(page, '#/home');
            await waitForRow(page);
            await page.locator('.page:not(.hide) .jfmod-nrRow .cell[data-id]').first().evaluate(cell => cell.scrollIntoView({ block: 'center' }));
            await page.waitForTimeout(500);
            const leftY = await page.evaluate(() => window.scrollY);
            await page.locator('.page:not(.hide) .jfmod-nrRow .cell[data-id] .capt').first().click();
            await page.waitForFunction(() => location.hash.startsWith('#/details'), undefined, { timeout: 15000 });
            await page.waitForTimeout(1200);
            await page.locator('a.logo').first().click();
            await waitForRow(page);
            await page.waitForTimeout(1500);
            const logo = await page.evaluate(() => ({ hash: location.hash, y: window.scrollY }));
            record(name, 'the logo opens Home at the top, not where Home was left', leftY > 0 && logo.hash.startsWith('#/home') && logo.y === 0, { leftY, ...logo });

            // On Home already the logo is a link to itself and navigates nowhere, so Home comes back to the top itself (review P2,
            // 2026-11-30); the entry keeps its mark, so a Back to it still restores where it was left, and the logo then goes to the top.
            const scrollHome = async () => {
                await page.locator('.page:not(.hide) .jfmod-nrRow .cell[data-id]').first().evaluate(cell => cell.scrollIntoView({ block: 'center' }));
                await page.waitForTimeout(500);
                return page.evaluate(() => window.scrollY);
            };
            const onHomeY = await scrollHome();
            await page.locator('a.logo').first().click();
            await page.waitForTimeout(800);
            const onHome = await page.evaluate(() => ({ hash: location.hash, y: window.scrollY, state: window.history.state != null }));
            record(name, 'the logo on a scrolled Home brings it to the top', onHomeY > 0 && onHome.hash === logo.hash && onHome.y === 0 && onHome.state,
                { leftY: onHomeY, ...onHome });
            // Back puts Home where it was left: the offset just before leaving, within a few pixels (review P3, 2026-11-30).
            await scrollHome();
            const backY = await page.evaluate(() => window.scrollY);
            await page.locator('.page:not(.hide) .jfmod-nrRow .cell[data-id] .capt').first().click();
            await page.waitForFunction(() => location.hash.startsWith('#/details'), undefined, { timeout: 15000 });
            await page.waitForTimeout(1200);
            await page.goBack();
            await waitForRow(page);
            const restored = await page.waitForFunction(target => Math.abs(window.scrollY - target) <= 4 && window.scrollY, backY, { timeout: 6000 })
                .then(handle => handle.jsonValue()).catch(() => page.evaluate(() => window.scrollY));
            await page.locator('a.logo').first().click();
            await page.waitForTimeout(800);
            const afterBack = await page.evaluate(() => ({ hash: location.hash, y: window.scrollY }));
            record(name, 'Back still restores Home where it was left, and the logo then brings it to the top', backY > 0 && Math.abs(restored - backY) <= 4 &&
                afterBack.hash.startsWith('#/home') && afterBack.y === 0, { backY, restored, ...afterBack });

            // The logo while a Back's sections still load (review P2, 2026-11-30): the user views read is held back, the logo clicked
            // meanwhile, and the scroll Home was left at must not come back once the sections draw.
            await scrollHome();
            const leftAt = await page.evaluate(() => window.scrollY);
            await page.locator('.page:not(.hide) .jfmod-nrRow .cell[data-id] .capt').first().click();
            await page.waitForFunction(() => location.hash.startsWith('#/details'), undefined, { timeout: 15000 });
            await page.waitForTimeout(1200);
            const viewsRead = url => /\/(UserViews|Users\/[^/]+\/Views)$/i.test(url.pathname);
            let held = 0;
            let released = 0;
            await page.route(viewsRead, async route => {
                held++;
                await new Promise(resolve => setTimeout(resolve, 3000));
                released++;
                await route.continue().catch(() => {});
            });
            await page.goBack();
            await page.waitForFunction(() => location.hash.startsWith('#/home') && !!document.querySelector('.page:not(.hide) .jfmod-homeHeroMount'),
                undefined, { timeout: 15000 });
            const pending = held - released;
            await page.locator('a.logo').first().click();
            await waitForRow(page);
            await page.unroute(viewsRead);
            let highest = 0;
            for (let sample = 0; sample < 15; sample++) {
                highest = Math.max(highest, await page.evaluate(() => window.scrollY));
                await page.waitForTimeout(200);
            }
            record(name, 'the logo while a Back’s sections load keeps Home at the top', leftAt > 0 && pending > 0 && highest === 0,
                { leftAt, heldAtClick: pending, highest, hash: await page.evaluate(() => location.hash) });

            // The retained tab strip on Favorites at `#/home` (review P2, 2026-11-30): the logo brings back the Home tab, at the top.
            // The strip is hidden by the computer's bar, so its Favorites button is pressed from the page.
            const favoritesShown = await page.locator('.tabs-viewmenubar .emby-tab-button[data-index="1"]').isVisible().catch(() => false);
            await page.locator('.tabs-viewmenubar .emby-tab-button[data-index="1"]').evaluate(button => button.click());
            await page.waitForFunction(() => document.querySelector('#favoritesTab')?.classList.contains('is-active'), undefined, { timeout: 5000 }).catch(() => {});
            await page.waitForTimeout(1000);
            const onFavorites = await page.evaluate(() => ({ hash: location.hash, favorites: !!document.querySelector('#favoritesTab')?.classList.contains('is-active') }));
            await page.locator('a.logo').first().click();
            await page.waitForTimeout(1000);
            const fromFavorites = await page.evaluate(() => ({ hash: location.hash, y: window.scrollY, home: !!document.querySelector('#homeTab')?.classList.contains('is-active'),
                favorites: !!document.querySelector('#favoritesTab')?.classList.contains('is-active'), cards: document.querySelectorAll('#homeTab .jfmod-nrRow .cell[data-id]').length }));
            record(name, 'the logo with the tab strip on Favorites brings back the Home tab at the top', onFavorites.favorites && onFavorites.hash === '#/home' &&
                fromFavorites.home && !fromFavorites.favorites && fromFavorites.y === 0 && fromFavorites.hash === '#/home' && fromFavorites.cards > 0,
            { favoritesShown, onFavorites, fromFavorites });

            // From a query-bearing `#/home?…` the logo is an ordinary link and navigates to `#/home`.
            await go(page, '#/home?tab=0');
            await waitForRow(page);
            const queryY = await scrollHome();
            await page.locator('a.logo').first().click();
            await page.waitForTimeout(1200);
            const fromQuery = await page.evaluate(() => ({ hash: location.hash, y: window.scrollY }));
            record(name, 'the logo from `#/home?tab=0` navigates to `#/home`', fromQuery.hash === '#/home', { queryY, ...fromQuery });
        }

        // The TV bar's Home on Home: the top, and the focus where a new visit puts it (review P2, 2026-11-30): the hero's Play, or with
        // no hero the first row's, which takes three seconds to fall back to (review P3, 2026-11-30).
        if (tv) {
            const where = () => page.evaluate(() => {
                const active = document.activeElement;
                const visible = document.querySelector('.page:not(.hide)');
                return { y: window.scrollY, inPage: !!active && active !== document.body && !!visible?.contains(active),
                    hero: !!visible?.querySelector('.hero2 .actbar .play'), inRows: !!active?.closest('.homeSectionsContainer'),
                    focus: active ? `${active.tagName}.${active.className}|${active.getAttribute('aria-label') ?? ''}|${active.closest('.hero2') ? 'hero' : ''}` : null };
            });
            const settled = async () => {
                await page.waitForFunction(() => {
                    const active = document.activeElement;
                    return !!active && active !== document.body && !!document.querySelector('.page:not(.hide)')?.contains(active);
                }, undefined, { timeout: 6000 }).catch(() => {});
                await page.waitForTimeout(400);
                return where();
            };
            await go(page, '#/newreleases');
            await go(page, '#/home');
            await waitForRow(page);
            const fresh = await settled();
            for (let index = 0; index < 4; index++) {
                await page.keyboard.press('ArrowDown');
                await page.waitForTimeout(400);
            }
            const down = await where();
            await page.locator('.tvbar button[aria-label="Home"]').focus();
            await page.keyboard.press('Enter');
            const after = await settled();
            const freshTarget = fresh.hero ? fresh.focus?.endsWith('|hero') : fresh.inRows;
            record(name, 'TV: Home on a scrolled Home brings it to the top with the focus a new visit puts', down.y > 0 && after.y === fresh.y &&
                after.inPage && after.focus === fresh.focus && !!freshTarget, { fresh, down, after });
        }

        // The disc follows the episode the card opens (the user, 2026-11-29): an episode card whose season has an earlier episode
        // not watched names that episode to the download marks, and its Download opens the picker on it.
        // The episode it opens may already be on disk, when the disc is Play (review P3, 2026-11-29): one with no file (a placeholder)
        // is preferred for the picker checks, and the disc is checked against the opened episode's own file state either way.
        let other = null;
        let openedItem = null;
        for (const card of expected.filter(value => value.kind === 'episode' && value.openItemId && norm(value.openItemId) !== norm(value.itemId))) {
            const read = await apiGet(page, `Users/${user}/Items/${card.openItemId}`);
            if (!other || read?.IsPlaceHolder === true) [other, openedItem] = [card, read];
            if (read?.IsPlaceHolder === true) break;
        }
        let otherLabel = null;
        const otherMissing = openedItem?.IsPlaceHolder === true;
        if (!other) {
            record(name, 'an episode card on Home that opens an earlier episode (for the disc checks)', false, 'none on Home');
        } else {
            otherLabel = `S${pad(openedItem?.ParentIndexNumber)}E${pad(openedItem?.IndexNumber)}`;
            // Jellyfin sends IsPlaceHolder only when true: an episode with a file leaves it out.
            record(name, `the episode ${otherLabel} the card opens is read`, norm(openedItem?.Id) === norm(other.openItemId),
                { id: other.openItemId, IsPlaceHolder: openedItem?.IsPlaceHolder ?? null });
            await go(page, '#/home');
            await waitForRow(page);
            const cell = page.locator(`.page:not(.hide) .jfmod-nrRow .cell[data-id="${other.item.Id}"]`);
            await cell.scrollIntoViewIfNeeded();
            const named = await cell.getAttribute('data-jfmod-download-id');
            record(name, `Home: the disc of ${other.seriesName} S${pad(other.seasonNumber)}E${pad(other.episodeNumber)} is ${otherLabel}'s (data-jfmod-download-id)`,
                norm(named) === norm(other.openItemId), { named, openItemId: other.openItemId, own: other.item.Id });
            // The download marks read the opened episode's file state from the cell, so a ring ends once that one plays (review P2).
            const markedNoFile = await cell.getAttribute('data-jfmod-nofile') !== null;
            record(name, `Home: the cell's no-file mark is ${otherLabel}'s (${otherMissing ? 'no file' : 'on disk'}), not its own episode's`,
                markedNoFile === otherMissing, { markedNoFile, otherMissing });
            if (PICKER && !tv && layout !== 'mobile' && !otherMissing) {
                await cell.hover();
                await page.waitForTimeout(500);
                const label = await cell.locator('.disc').getAttribute('aria-label').catch(() => null);
                record(name, `Home: the disc is Play, since ${otherLabel} is on disk`, label === 'Play', label);
            } else if (PICKER && !tv && layout !== 'mobile') {
                await cell.hover();
                await page.waitForTimeout(500);
                const disc = cell.locator('.disc[data-ds-action="get"]');
                if (await disc.count()) {
                    const picked = await pickerNames(page, disc, otherLabel, false);
                    record(name, `Home: the disc's Download opens the picker on ${otherLabel} (the episode the card opens), closed with nothing grabbed`,
                        picked.opened && picked.scope === otherLabel && picked.closed && grabs === 0, { ...picked, grabs });
                } else {
                    record(name, 'Home: the disc shows Download on hover', false, await cell.locator('.disc').getAttribute('aria-label').catch(() => null));
                }
            } else {
                console.log(`SKIP [${name}] Home disc's picker: ${PICKER ? 'the disc is a hover control, not drawn for the TV D-pad or a phone tap' : 'JELLYFINMOD_NR_PICKER=0'}`);
            }
        }

        // Every card that opens another episode (a season card naming missed seasons too) carries that episode's file state, on disk
        // or not, and one whose episode is on disk has Play (review P2/P3, 2026-11-29).
        const openedMarks = async (where, cards, cellOf) => {
            const marks = [];
            let played = null;
            // Every eligible card is checked: an unreadable target or a missing cell is a failure, never a skip (review P3, 2026-11-29).
            for (const card of cards.filter(value => value.openItemId && norm(value.openItemId) !== norm(value.itemId))) {
                const read = await apiGet(page, `Users/${user}/Items/${card.openItemId}`);
                const cell = cellOf(card);
                if (norm(read?.Id) !== norm(card.openItemId) || !await cell.count()) {
                    marks.push({ series: card.seriesName, kind: card.kind, failed: norm(read?.Id) !== norm(card.openItemId) ? 'target unreadable' : 'no cell' });
                    continue;
                }
                const missing = read.IsPlaceHolder === true;
                marks.push({ series: card.seriesName, kind: card.kind, missing, marked: await cell.getAttribute('data-jfmod-nofile') !== null });
                if (!missing && !played) played = { card, cell };
            }
            record(name, `${where}: every card that opens another episode carries that episode's no-file mark`, marks.length > 0
                && marks.every(mark => !mark.failed && mark.missing === mark.marked), marks);
            if (played && !tv && layout !== 'mobile') {
                await played.cell.scrollIntoViewIfNeeded();
                await played.cell.hover();
                await page.waitForTimeout(500);
                const label = await played.cell.locator('.disc').getAttribute('aria-label').catch(() => null);
                record(name, `${where}: ${played.card.seriesName}'s disc is Play, since the episode it opens is on disk`, label === 'Play', label);
            } else if (!played) {
                console.log(`SKIP [${name}] ${where} Play disc: no card opens an episode on disk`);
            }
        };
        await go(page, '#/home');
        await waitForRow(page);
        await openedMarks('Home', expected, card => page.locator(`.page:not(.hide) .jfmod-nrRow .cell[data-id="${card.item.Id}"]`));

        // Watched in the foot pill takes the card out of the row; unplayed brings it back (check 13). Only on a local environment and
        // an episode card of a named fixture show; the episode's user data is read first and put back in `finally` (review P1).
        const fixture = expected.find(card => card.kind === 'episode' && FIXTURES.has(card.seriesName));
        // Named fixtures with no card of theirs is a failure, not a skip: the check would vanish from a green run (review P2).
        if (loopback && layout === 'desktop' && !fixture && FIXTURES.size) {
            record(name, 'precondition: an episode card of a JELLYFINMOD_NR_FIXTURES show is in the row', false, [...FIXTURES]);
        }
        if (loopback && layout === 'desktop' && !FIXTURES.size) console.log(`SKIP [${name}] Watched in the foot pill: no JELLYFINMOD_NR_FIXTURES named`);
        if (loopback && layout === 'desktop' && fixture) {
            const itemId = fixture.item.Id;
            const saved = await page.evaluate(async id => {
                const reply = await fetch(ApiClient.getUrl(`UserItems/${id}/UserData`, { userId: ApiClient.getCurrentUserId() }),
                    { headers: { Authorization: `MediaBrowser Token="${ApiClient.accessToken()}"` } });
                return reply.ok ? reply.json() : null;
            }, itemId);
            if (!saved) throw new Error('could not read the fixture episode\'s user data, so the Watched step does not run');
            try {
                await go(page, '#/home');
                await waitForRow(page);
                const cell = page.locator(`.page:not(.hide) .jfmod-nrRow .cell[data-id="${itemId}"]`);
                await cell.hover();
                await cell.locator('[data-ds-action="played"]').click();
                await page.waitForTimeout(400);
                const confirm = page.locator('.dialogContainer button, .jfds .dlg button').filter({ hasText: /Mark|Played|OK|Yes/ }).first();
                if (await confirm.isVisible().catch(() => false)) await confirm.click();
                const gone = await page.waitForFunction(id => !document.querySelector(`.page:not(.hide) .jfmod-nrRow .cell[data-id="${id}"]`), itemId,
                    { timeout: 20000 }).then(() => true, () => false);
                record(name, 'Watched in the foot pill takes the card out of the row', gone);
            } finally {
                // Unplayed clears played, position, play count and last played; then whatever the episode had is written back.
                await page.evaluate(async ({ id, data }) => {
                    const headers = { Authorization: `MediaBrowser Token="${ApiClient.accessToken()}"`, 'Content-Type': 'application/json' };
                    const userId = ApiClient.getCurrentUserId();
                    await fetch(ApiClient.getUrl(`UserPlayedItems/${id}`, { userId }), { method: 'DELETE', headers });
                    if (data.Played || data.PlaybackPositionTicks || data.PlayCount || data.LastPlayedDate) {
                        await fetch(ApiClient.getUrl(`UserItems/${id}/UserData`, { userId }), { method: 'POST', headers, body: JSON.stringify({
                            Played: data.Played, PlaybackPositionTicks: data.PlaybackPositionTicks, PlayCount: data.PlayCount,
                            LastPlayedDate: data.LastPlayedDate
                        }) });
                    }
                }, { id: itemId, data: saved });
            }
            const restored = await page.evaluate(async id => (await fetch(ApiClient.getUrl(`UserItems/${id}/UserData`, { userId: ApiClient.getCurrentUserId() }),
                { headers: { Authorization: `MediaBrowser Token="${ApiClient.accessToken()}"` } })).json(), itemId);
            const same = ['Played', 'PlaybackPositionTicks', 'PlayCount', 'LastPlayedDate'].every(key => (restored[key] ?? null) === (saved[key] ?? null));
            record(name, 'the episode\'s user data is back as it was (played, position, play count, last played)', same,
                { saved: [saved.Played, saved.PlaybackPositionTicks, saved.PlayCount], restored: [restored.Played, restored.PlaybackPositionTicks, restored.PlayCount] });
            // The restore went past the app (a raw request), so the page is loaded again to read the rows afresh. The open page is
            // given the server's user-data event first: reloaded before it, the app starts from its persisted cache, which is
            // fresh for 30 s (useNewReleases' staleTime) and still holds the row without the card.
            await page.waitForFunction(id => !!document.querySelector(`.page:not(.hide) .jfmod-nrRow .cell[data-id="${id}"]`), itemId,
                { timeout: 30000 }).catch(() => {});
            await page.reload({ waitUntil: 'domcontentloaded' });
            await page.waitForFunction(() => { try { return !!ApiClient.getCurrentUserId(); } catch { return false; } }, undefined, { timeout: 30000 });
            const back = await page.waitForFunction(id => !!document.querySelector(`.page:not(.hide) .jfmod-nrRow .cell[data-id="${id}"]`), itemId,
                { timeout: 30000 }).then(() => true, () => false);
            record(name, 'marked unplayed again, the card comes back', back);
        }

        // The page: the title opens List; the icons open their views; the switcher moves in place; nothing remembered.
        await go(page, '#/home');
        await waitForRow(page);
        await page.locator('.page:not(.hide) .jfmod-nrGo').click();
        await page.waitForSelector('#jfmodNewReleasesPage .jfmod-nrArow', { timeout: 30000 });
        await page.waitForTimeout(800);
        const list = await page.evaluate(() => ({
            view: document.querySelector('#jfmodNewReleasesPage .jfmod-nrPage')?.dataset.jfmodView,
            rows: document.querySelectorAll('#jfmodNewReleasesPage .jfmod-nrArow').length,
            labels: [...document.querySelectorAll('#jfmodNewReleasesPage .jfmod-nrIcons .dbtn')].map(button => button.getAttribute('aria-label')),
            pressed: [...document.querySelectorAll('#jfmodNewReleasesPage .jfmod-nrIcons .dbtn')].map(button => button.getAttribute('aria-pressed')),
            hash: location.hash
        }));
        record(name, 'the title opens the page in List, every card a row; the switcher reads Calendar, Posters, List with List pressed', list.view === 'b' &&
            list.rows === answer.total && JSON.stringify(list.labels) === JSON.stringify(['Calendar', 'Posters', 'List']) &&
            JSON.stringify(list.pressed) === JSON.stringify(['false', 'false', 'true']), list);
        await page.locator('#jfmodNewReleasesPage .jfmod-nrPhead').screenshot({ path: `${prefix}-page-switch.png` }).catch(() => {});
        await shot('list');
        await shot('list-full', true);
        // Every row's line: a single season keeps `all N episodes`; a card naming missed seasons shows the range and its date.
        const lines = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll('#jfmodNewReleasesPage .jfmod-nrArow[data-id]')]
            .map(row => [row.dataset.id, row.querySelector('.jfmod-nrL2')?.textContent ?? null])));
        const wrongList = answer.items.filter(card => {
            const text = lines[card.item.Id] ?? '';
            if (!text.startsWith(lineOf(card) + ' ')) return true;
            if (card.kind === 'season') return multi(card) === /· all \d+ episodes ·/.test(text);
            return false;
        });
        record(name, 'List: every row names its missed seasons (all N episodes only for a single season) and its date', wrongList.length === 0,
            { rows: Object.keys(lines).length, wrong: wrongList.slice(0, 3).map(card => [lineOf(card), lines[card.item.Id]]) });
        const missed = answer.items.find(card => multi(card) && card.openItemId);
        if (missed) {
            const target = await apiGet(page, `Users/${user}/Items/${missed.openItemId}`);
            const opensLabel = `S${pad(target?.ParentIndexNumber)}E${pad(target?.IndexNumber)}`;
            const listRow = page.locator(`#jfmodNewReleasesPage .jfmod-nrArow[data-id="${missed.item.Id}"]`);
            await listRow.scrollIntoViewIfNeeded();
            await listRow.screenshot({ path: `${prefix}-list-missed.png` }).catch(() => {});
            await listRow.locator('.jfmod-nrAlink').click();
            await page.waitForTimeout(1500);
            const hash = await page.evaluate(() => location.hash);
            const query = new URLSearchParams(hash.split('?')[1]);
            const earliest = target?.ParentIndexNumber === missed.firstSeasonNumber;
            record(name, `List: ${missed.seriesName} (${lineOf(missed)}) opens ${opensLabel}, the first not watched of its earliest missed season`,
                norm(query.get('id')) === norm(missed.item.SeriesId ?? missed.seriesId) && norm(query.get('episodeId')) === norm(missed.openItemId) && earliest,
                { hash, opens: opensLabel, firstSeasonNumber: missed.firstSeasonNumber });
            await page.goBack();
            await page.waitForSelector('#jfmodNewReleasesPage .jfmod-nrArow', { timeout: 15000 });
            await page.waitForTimeout(800);
        } else {
            console.log(`SKIP [${name}] List click on a card naming missed seasons: none in the answer`);
        }
        if (other) {
            const listRow = page.locator(`#jfmodNewReleasesPage .jfmod-nrArow[data-id="${other.item.Id}"]`);
            const still = await listRow.locator('.jfmod-nrStill').getAttribute('data-id').catch(() => null);
            record(name, `List: ${other.seriesName}'s row keeps its own episode, and its still (download ring) is ${otherLabel}'s`,
                await listRow.count() === 1 && norm(still) === norm(other.openItemId), { still, openItemId: other.openItemId });
            if (PICKER) {
                const button = listRow.locator('.jfmod-nrDl');
                await listRow.scrollIntoViewIfNeeded();
                if (await button.count()) {
                    const picked = await pickerNames(page, button, otherLabel, tv);
                    record(name, `List: Download opens the picker on ${otherLabel}${tv ? ' (Enter on the TV)' : ''}, closed with nothing grabbed`,
                        picked.opened && picked.scope === otherLabel && picked.closed && grabs === 0, { ...picked, grabs });
                } else {
                    record(name, 'List: the row has Download', false);
                }
            }
        }
        await page.locator('#jfmodNewReleasesPage .jfmod-nrIcons .dbtn[aria-label="Calendar"]').click();
        await page.waitForSelector('#jfmodNewReleasesPage .jfmod-nrGridm', { timeout: 15000 });
        await page.waitForTimeout(1200);
        const calendar = await page.evaluate(() => ({
            hash: location.hash, view: document.querySelector('#jfmodNewReleasesPage .jfmod-nrPage')?.dataset.jfmodView,
            month: document.querySelector('#jfmodNewReleasesPage .jfmod-nrMnav h2')?.textContent,
            soon: [...document.querySelectorAll('#jfmodNewReleasesPage .jfmod-nrEv.soon')].map(event => ({
                tag: event.querySelector('.tag')?.textContent, opacity: getComputedStyle(event).opacity })),
            events: document.querySelectorAll('#jfmodNewReleasesPage .jfmod-nrEv').length,
            phoneDays: document.querySelectorAll('#jfmodNewReleasesPage .jfmod-nrCal.phone .day').length
        }));
        const now = new Date();
        const thisMonth = now.toLocaleDateString('en-AU', { month: 'long' }) + ' ' + now.getFullYear();
        const upcomingThisMonth = (answer.upcoming ?? []).filter(episode => Number(episode.airDate.split('-')[1]) === now.getMonth() + 1 &&
            Number(episode.airDate.split('-')[0]) === now.getFullYear());
        record(name, 'the switcher moves to Calendar in place, on the current month', /^#\/newreleases\?view=a/.test(calendar.hash) && calendar.view === 'a' &&
            calendar.month === thisMonth, calendar);
        if (layout !== 'mobile') {
            record(name, 'Calendar: this month\'s coming episodes are faded with AIRS', upcomingThisMonth.length === 0 ||
                calendar.soon.length > 0 && calendar.soon.every(event => /^Airs /i.test(event.tag ?? '') && Number(event.opacity) < 0.7), { expected: upcomingThisMonth.length, soon: calendar.soon.slice(0, 3) });
        }
        await shot('calendar');
        await shot('calendar-full', true);
        if (upcomingThisMonth.length || calendar.events) {
            const event = page.locator('#jfmodNewReleasesPage .jfmod-nrEv').first();
            if (await event.count()) {
                await event.scrollIntoViewIfNeeded();
                await event.click();
                await page.waitForTimeout(1500);
                record(name, 'a Calendar release opens its series page', /#\/details\?id=/.test(await page.evaluate(() => location.hash)), await page.evaluate(() => location.hash));
                await page.goBack();
                await page.waitForSelector('#jfmodNewReleasesPage', { timeout: 15000 });
                await page.waitForTimeout(800);
            }
        }
        await page.locator('#jfmodNewReleasesPage .jfmod-nrIcons .dbtn[aria-label="Posters"]').click();
        await page.waitForSelector('#jfmodNewReleasesPage .jfmod-nrGrid .cell[data-id]', { timeout: 15000 });
        await page.waitForTimeout(1200);
        const posters = await page.evaluate(() => ({
            hash: location.hash, cells: document.querySelectorAll('#jfmodNewReleasesPage .jfmod-nrGrid .cell[data-id]').length,
            chips: [...document.querySelectorAll('#jfmodNewReleasesPage .jfmod-nrChip')].map(chip => chip.textContent),
            months: [...document.querySelectorAll('#jfmodNewReleasesPage .jfmod-nrGrid .jfmod-nrLab:not(.cont)')].map(label => label.textContent),
            repeats: [...document.querySelectorAll('#jfmodNewReleasesPage .jfmod-nrGrid .jfmod-nrLab.cont')].map(label => label.textContent),
            focusableLabels: document.querySelectorAll('#jfmodNewReleasesPage .jfmod-nrLab.focusable, #jfmodNewReleasesPage .jfmod-nrLab[tabindex]').length
        }));
        // One grid, a month's label over its first poster: one first label a month (the months of the cards' own dates), none a focus stop.
        const answerMonths = new Set(answer.items.map(card => card.airDate.slice(0, 7))).size;
        record(name, 'Posters: every card in one grid, a label a month, with All / Full seasons / New episodes', /view=c/.test(posters.hash)
            && posters.cells === answer.total && posters.chips.length === 3 && /^All/.test(posters.chips[0])
            && posters.months.length === answerMonths && posters.focusableLabels === 0, { ...posters, answerMonths });
        await shot('posters');
        await shot('posters-full', true);
        await openedMarks('Posters', answer.items, card => page.locator(`#jfmodNewReleasesPage .jfmod-nrGrid .cell[data-id="${card.item.Id}"]`));
        if (other) {
            const poster = page.locator(`#jfmodNewReleasesPage .jfmod-nrGrid .cell[data-id="${other.item.Id}"]`);
            await poster.scrollIntoViewIfNeeded();
            const named = await poster.getAttribute('data-jfmod-download-id');
            record(name, `Posters: the disc of ${other.seriesName}'s card is ${otherLabel}'s`, norm(named) === norm(other.openItemId), named);
            record(name, `Posters: the card's no-file mark is ${otherLabel}'s`, (await poster.getAttribute('data-jfmod-nofile') !== null) === otherMissing,
                { otherMissing });
            if (PICKER && layout === 'desktop' && !otherMissing) console.log(`SKIP [${name}] Posters picker: ${otherLabel} is on disk (its disc is Play)`);
            if (PICKER && layout === 'desktop' && otherMissing) {
                await poster.hover();
                await page.waitForTimeout(500);
                const picked = await pickerNames(page, poster.locator('.disc[data-ds-action="get"]'), otherLabel, false);
                record(name, `Posters: the disc's Download opens the picker on ${otherLabel}, closed with nothing grabbed`,
                    picked.opened && picked.scope === otherLabel && picked.closed && grabs === 0, { ...picked, grabs });
            }
            // A poster opens the episode it names (its season's first not watched).
            if (tv) {
                await poster.focus();
                await page.keyboard.press('Enter');
            } else {
                await poster.locator('.capt').click();
            }
            await page.waitForTimeout(1500);
            const hash = await page.evaluate(() => location.hash);
            const query = new URLSearchParams(hash.split('?')[1]);
            record(name, `Posters: ${tv ? 'Enter on' : 'a click on'} the card opens its series page on ${otherLabel}`, norm(query.get('id')) === norm(other.item.SeriesId ?? other.seriesId) &&
                norm(query.get('episodeId')) === norm(other.openItemId), hash);
            await page.goBack();
            await page.waitForSelector('#jfmodNewReleasesPage .jfmod-nrGrid .cell[data-id]', { timeout: 15000 });
            await page.waitForTimeout(800);
            // The same card again, from a scrolled page: a detail page visited before still opens at the top (the user, 2026-11-29;
            // a card is a plain link, which the router reports as Back, and the cached page kept the list's scroll).
            const again = page.locator(`#jfmodNewReleasesPage .jfmod-nrGrid .cell[data-id="${other.item.Id}"]`);
            if (!tv) await again.evaluate(cell => { cell.scrollIntoView({ block: 'start' }); window.scrollBy(0, -120); });
            await page.waitForTimeout(300);
            // A grid that fits the viewport cannot scroll, so the list starts at the top there (review P3, 2026-11-29).
            const { listY, scrollable } = await page.evaluate(() => ({
                listY: window.scrollY, scrollable: document.scrollingElement.scrollHeight > window.innerHeight
            }));
            if (tv) {
                await again.focus();
                await page.keyboard.press('Enter');
            } else {
                await again.locator('.capt').click();
            }
            await page.waitForTimeout(1500);
            const reopened = await page.evaluate(() => ({ hash: location.hash, y: window.scrollY }));
            record(name, 'Posters: the same card again opens its series page at the top', /^#\/details/.test(reopened.hash) && reopened.y === 0 && (tv || !scrollable || listY > 0),
                { listY, scrollable, ...reopened });
            await page.goBack();
            await page.waitForSelector('#jfmodNewReleasesPage .jfmod-nrGrid .cell[data-id]', { timeout: 15000 });
            await page.waitForTimeout(800);
        }
        // The page was opened from Home once; Back from it goes home, not through each view.
        await page.goBack();
        await page.waitForTimeout(1500);
        record(name, 'Back from the page returns to Home (the switcher replaced the view in place)', (await page.evaluate(() => location.hash)).startsWith('#/home'),
            await page.evaluate(() => location.hash));
        // Each Home icon opens its own view; a plain address is List again.
        for (const [labelText, view, selector] of [['Calendar', 'a', '.jfmod-nrGridm'], ['Posters', 'c', '.jfmod-nrGrid'], ['List', 'b', '.jfmod-nrList']]) {
            await go(page, '#/home');
            await waitForRow(page);
            await page.locator(`.page:not(.hide) .jfmod-nrRow .jfmod-nrIcons a[aria-label="${labelText}"]`).click();
            await page.waitForSelector(`#jfmodNewReleasesPage ${selector}`, { timeout: 15000 });
            const opened = await page.evaluate(() => document.querySelector('#jfmodNewReleasesPage .jfmod-nrPage')?.dataset.jfmodView);
            record(name, `Home's ${labelText} icon opens the page in ${labelText}`, opened === view, opened);
        }
        await go(page, '#/home');
        await go(page, '#/newreleases');
        await page.waitForSelector('#jfmodNewReleasesPage .jfmod-nrPage', { timeout: 15000 });
        record(name, 'a plain #/newreleases opens List: the last view is not remembered',
            await page.evaluate(() => document.querySelector('#jfmodNewReleasesPage .jfmod-nrPage')?.dataset.jfmodView) === 'b');
        if (tv) {
            // Down from a row's link goes to its buttons, then to the next row's link.
            await page.locator('#jfmodNewReleasesPage .jfmod-nrAlink').first().focus();
            const walk = [];
            for (let press = 0; press < 2; press++) {
                await page.keyboard.press('ArrowDown');
                await page.waitForTimeout(300);
                walk.push(await page.evaluate(() => {
                    const rows = [...document.querySelectorAll('#jfmodNewReleasesPage .jfmod-nrArow')];
                    const active = document.activeElement;
                    let kind = active?.getAttribute('aria-label') ?? active?.textContent?.trim();
                    if (active?.classList.contains('jfmod-nrAlink')) kind = 'link';
                    else if (active?.matches('.jfmod-nrActs button')) kind = 'action:' + kind;
                    return `${rows.findIndex(row => row.contains(active))}:${kind}`;
                }));
            }
            // The first Down lands on one of row 0's buttons; with a second row, the next lands on its link (review P3).
            // Only one of row 0's buttons counts (`.jfmod-nrActs button`), never another link such as the still (review P3).
            const firstOk = walk[0]?.startsWith('0:action:');
            record(name, 'TV: the D-pad walks the List\'s rows, a row\'s buttons between them',
                answer.total < 1 || firstOk && (answer.total < 2 || walk[1] === '1:link'), walk);
            await shot('page-tv-focus');
        }
        record(name, 'no page errors', errors.length === 0, errors);
        record(name, 'no grab was sent', grabs === 0, grabs);
    } catch (error) {
        record(name, 'the run finished', false, String(error.message ?? error).slice(0, 400));
        await shot('error');
    } finally {
        await logOut(page);
        await context.close();
    }
}

const browser = await chromium.launch(tier === 'chrome' ? { channel: 'chrome', headless: true } : { headless: true });
try {
    for (const layout of layouts) await run(browser, layout);
} finally {
    await browser.close();
}
if (process.env.JELLYFINMOD_HOME_ROWS_OUT) writeFileSync(process.env.JELLYFINMOD_HOME_ROWS_OUT, JSON.stringify(homeRows, null, 1));
const failed = results.filter(result => result.verdict === 'FAIL');
console.log(`\n${results.length - failed.length} of ${results.length} checks passed${failed.length ? '; failed: ' + failed.map(result => `[${result.label}] ${result.check}`).join(' | ') : ''}`);
process.exit(failed.length ? 1 : 0);
