/* eslint-disable compat/compat, sonarjs/cognitive-complexity, no-console -- a Node test runner, not shipped code */
// Phase 14 live runner: JellyfinMod's own Trakt client against the Trakt stand-in (standins/trakt-export.mjs) in a local
// environment started with JFMOD_TRAKT=1, through the real Jellyfin HTTP host, authentication, the plugin's SQLite and the
// built web in Chromium. The real Trakt is never reached (trakt-export-env.mjs proves api.trakt.tv is the stand-in first).
//
//   P13_ENV=delta P13_OWNER="Phase 14 Trakt" P14_OUT=<folder> node trakt-native.mjs [step...]
//
// Steps (default: all of T1 in order): t1shots t1outcomes t1secrets t1people t1stock t1refresh t1disconnect t1unused t1restore.
// Phase 14 follow-ups (p14.f1): t1unused (a cancelled connect leaves no sign-in), t2waiting (waiting titles: no sync loop,
// already on Trakt), t4details (stale collection details repaired); t4collection also removes nothing of a switched-off library.
// Each step leaves what the next needs; t1restore puts the stock Trakt plugin back on and disconnects every account.
// A T2-T5 step run without stockOff gets it first: JellyfinMod renews no sign-in and sends nothing while the stock plugin
// is loaded, so those steps need it off (a lone t5people timed out waiting for papa's reconnect, 2026-11-01).
// P14_FIRST_LOOK=1 runs only the screenshots (states a, b, c) and leaves the stock plugin and accounts as they were found.
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { verifiedEnv } from './trakt-export-env.mjs';

const { name: envName, origin, controlUrl, envsBin } = await verifiedEnv();
const out = process.env.P14_OUT ?? 'p14-out';
mkdirSync(join(out, 'shots'), { recursive: true });
const TRAKT_ID = '4fe3201e-d6ae-4f2e-8917-e12bda571281';

const results = [];
const record = (step, check, verdict, detail = '') => {
    results.push({ step, check, verdict, detail });
    console.log(`${verdict} [${step}] ${check}${detail ? ' :: ' + detail : ''}`);
};
const verify = (step, check, ok, detail) => record(step, check, ok ? 'PASS' : 'FAIL', detail);
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
async function until(label, check, timeout = 60000, every = 1000) {
    const start = Date.now();
    for (;;) {
        const value = await check();
        if (value) return value;
        if (Date.now() - start > timeout) throw new Error(`timed out after ${Math.round(timeout / 1000)} s waiting for ${label}`);
        await sleep(every);
    }
}

// ---- Jellyfin sessions (tokens in memory only, never printed)
const sessions = {};
const header = who => `MediaBrowser Client="JellyfinMod P14", Device="p14-${who}", DeviceId="p14-${who}", Version="1"${sessions[who] ? `, Token="${sessions[who].token}"` : ''}`;
async function call(who, method, path, body) {
    const response = await fetch(origin + path, {
        method, headers: { 'Content-Type': 'application/json', ...(who ? { Authorization: header(who) } : {}) },
        body: body === undefined ? undefined : JSON.stringify(body)
    });
    const text = await response.text();
    let json = null;
    try { json = text ? JSON.parse(text) : null; } catch { json = null; }
    return { status: response.status, json, text };
}
async function jf(who, method, path, body) {
    const answer = await call(who, method, path, body);
    if (answer.status >= 400) throw new Error(`${who} ${method} ${path} -> ${answer.status}`);
    return answer.json;
}
async function signIn(who) {
    delete sessions[who];
    const reply = await jf(who, 'POST', '/Users/AuthenticateByName', { Username: who, Pw: '' });
    sessions[who] = { token: reply.AccessToken, id: reply.User.Id, admin: reply.User.Policy?.IsAdministrator };
    return sessions[who];
}
const me = (who = 'oleksii') => jf(who, 'GET', '/JellyfinMod/Trakt/Me');
const control = async (path, body) => {
    const response = await fetch(controlUrl + path, { method: body === undefined ? 'GET' : 'POST', headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
    return response.json();
};
const containsSecret = async text => (await control('/contains', { text })).found;
const standin = () => control('/state');
const env = (script, ...args) => execFileSync(join(envsBin, script), [envName, ...args], {
    encoding: 'utf8', env: Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('JFMOD_')))
});
const container = `jellyfinmod-${envName}`;
const inContainer = (...args) => execFileSync('docker', ['exec', container, ...args], { encoding: 'latin1', maxBuffer: 256 * 1024 * 1024 });
async function waitUp() {
    await until('Jellyfin answering', async () => {
        try { return (await fetch(origin + '/System/Info/Public')).ok; } catch { return false; }
    }, 240000, 2000);
    await until('JellyfinMod ready', async () => {
        try {
            await signIn('oleksii');
            return (await call('oleksii', 'GET', '/JellyfinMod/Trakt/Me')).status === 200;
        } catch { return false; }
    }, 120000, 2000);
}
async function restartEnv() {
    env('down.sh');
    env('up.sh');
    await waitUp();
}
const stockPlugin = async () => (await jf('oleksii', 'GET', '/Plugins')).find(plugin => plugin.Id.replace(/-/g, '') === TRAKT_ID.replace(/-/g, ''));
async function connectByApi(who, username) {
    await jf(who, 'POST', '/JellyfinMod/Trakt/Me/Connect');
    await control('/code', { outcome: 'approve', username });
    return until(`${who} linked`, async () => (await me(who)).account?.state === 'linked', 20000, 500);
}
async function ensureLinked(who, username) {
    if (!sessions[who]) await signIn(who);
    if ((await me(who)).account?.state !== 'linked') await connectByApi(who, username);
}
// The people this runner connects; each disconnects his/her own account (nobody can disconnect anyone else's, D193).
const PEOPLE = ['oleksii', 'papa'];
async function disconnectEveryone() {
    for (const who of PEOPLE) {
        if (!sessions[who]) await signIn(who);
        await call(who, 'DELETE', '/JellyfinMod/Trakt/Me');
        await call(who, 'DELETE', '/JellyfinMod/Trakt/Me/Connect');
    }
}


// ---- fixtures for T2-T4: the environment's own movie and show (Peep Show S01E01-02 are files, the rest placeholders)
const fx = {};
async function loadFixtures() {
    const uid = sessions.oleksii.id;
    const movies = await jf('oleksii', 'GET', `/Items?userId=${uid}&IncludeItemTypes=Movie&Recursive=true&Fields=ProviderIds,Path`);
    fx.movie = movies.Items.find(item => item.ProviderIds?.Imdb && item.Path);
    const series = await jf('oleksii', 'GET', `/Items?userId=${uid}&IncludeItemTypes=Series&Recursive=true&Fields=ProviderIds`);
    // The first show with a TVDB id and two episode files.
    for (const candidate of series.Items.filter(item => item.ProviderIds?.Tvdb)) {
        const episodes = await jf('oleksii', 'GET', `/Shows/${candidate.Id}/Episodes?userId=${uid}&Fields=ProviderIds,Path`);
        const real = episodes.Items.filter(item => item.LocationType === 'FileSystem' && item.ParentIndexNumber > 0)
            .sort((a, b) => (a.ParentIndexNumber - b.ParentIndexNumber) || (a.IndexNumber - b.IndexNumber));
        if (real.length < 2) continue;
        fx.series = candidate;
        [fx.e1, fx.e2] = real;
        // One of JellyfinMod's own placeholders (not Jellyfin's virtual missing episode, which Trakt never sees).
        fx.placeholder = episodes.Items.find(item => item.Path?.startsWith('jellyfinmod://'));
        break;
    }
    fx.libraries = (await me()).libraries;
    if (!fx.movie || !fx.e1 || !fx.e2) throw new Error('the environment needs a movie with an IMDb id and two episode files of a show with a TVDB id');
    // The stand-in's account knows this movie (no plays) and this show.
    await control('/mode', { show: { title: fx.series.Name, year: fx.series.ProductionYear, ids: { tvdb: fx.series.ProviderIds.Tvdb, tmdb: Number(fx.series.ProviderIds.Tmdb), imdb: fx.series.ProviderIds.Imdb } } });
    await control('/movies', { movies: [{ title: fx.movie.Name, year: fx.movie.ProductionYear, ids: { imdb: fx.movie.ProviderIds.Imdb, tmdb: Number(fx.movie.ProviderIds.Tmdb) } }] });
}
const label = item => (item.Type === 'Movie' ? item.Name : `S${item.ParentIndexNumber}E${item.IndexNumber}`);
const userData = async item => (await jf('oleksii', 'GET', `/Items?userId=${sessions.oleksii.id}&ids=${item.Id}&Fields=UserData`)).Items[0].UserData;
const unplay = item => call('oleksii', 'DELETE', `/UserPlayedItems/${item.Id}?userId=${sessions.oleksii.id}`);
const markPlayed = item => call('oleksii', 'POST', `/UserPlayedItems/${item.Id}?userId=${sessions.oleksii.id}`);
// The placeholder checks (user, 2026-12-07) need a placeholder: its absence fails the step instead of skipping them.
const needPlaceholder = step => {
    if (!fx.placeholder) throw new Error(`${step} needs one of JellyfinMod's placeholder episodes (a jellyfinmod:// path) in the fixture show`);
};
let playSession = 0;
async function play(item, { stopAt = 1, pause = false, skip = false } = {}) {
    const session = `p14-${item.Id}-${Date.now()}-${playSession++}`;
    const runtime = item.RunTimeTicks ?? 12000000000;
    const report = (path, extra) => jf('oleksii', 'POST', path, { ItemId: item.Id, PlaySessionId: session, CanSeek: true, PlayMethod: 'DirectPlay', ...extra });
    await report('/Sessions/Playing', { PositionTicks: 0, IsPaused: false });
    await sleep(1500);
    if (pause) {
        await report('/Sessions/Playing/Progress', { PositionTicks: 10000000, IsPaused: true, EventName: 'pause' });
        await sleep(1200);
        await report('/Sessions/Playing/Progress', { PositionTicks: 10000000, IsPaused: false, EventName: 'unpause' });
        await sleep(1200);
    }
    if (skip) {
        await report('/Sessions/Playing/Progress', { PositionTicks: Math.round(runtime * 0.3), IsPaused: false, EventName: 'timeupdate' });
        await sleep(1200);
    }
    await report('/Sessions/Playing/Stopped', { PositionTicks: Math.round(runtime * stopAt) });
    await sleep(800);
}
const plays = async item => {
    const state = await standin();
    if (item.Type === 'Movie') return state.movies.find(movie => movie.ids.imdb === item.ProviderIds.Imdb)?.plays ?? [];
    return state.plays.filter(entry => entry.season === item.ParentIndexNumber && entry.number === item.IndexNumber).map(entry => entry.watched_at);
};
const scrobblesOf = (state, item, from = 0) => state.scrobbles.slice(from).filter(entry => (item.Type === 'Movie' ? entry.kind === 'movie' :
    entry.kind === 'episode' && entry.season === item.ParentIndexNumber && entry.number === item.IndexNumber)).map(entry => `${entry.action}@${Math.round(entry.progress)}`);
const minuteOf = iso => new Date(Math.floor(new Date(iso).getTime() / 60000) * 60000).toISOString();
async function modConfig(change) {
    const mod = (await jf('oleksii', 'GET', '/Plugins')).find(plugin => plugin.Name === 'JellyfinMod');
    const config = await jf('oleksii', 'GET', `/Plugins/${mod.Id}/Configuration`);
    change(config);
    await jf('oleksii', 'POST', `/Plugins/${mod.Id}/Configuration`, config);
}
const activityOf = async (item, direction = 'to') => (await me()).activity?.find(row => row.direction === direction &&
    (item.Type === 'Movie' ? row.title === item.Name : row.code === `S${String(item.ParentIndexNumber).padStart(2, '0')}E${String(item.IndexNumber).padStart(2, '0')}`))?.state;
async function syncNow(who = 'oleksii') {
    const before = (await me(who)).account?.lastSyncAt;
    const answer = await call(who, 'POST', '/JellyfinMod/Trakt/Me/Sync');
    if (answer.status !== 202) throw new Error(`Sync Now -> ${answer.status} ${answer.text}`);
    return until('the sync to end', async () => {
        const account = (await me(who)).account;
        return !account.syncing && (account.lastSyncAt !== before || account.lastSyncError) ? account : null;
    }, 120000, 1000);
}

// ---- the browser (desktop Chromium, dark theme as the user's account has it)
let browser = null;
const responses = [];
async function openSettings({ viewport = { width: 1440, height: 1000 }, who = 'oleksii', hash = '#/catalog/settings?section=trakt' } = {}) {
    browser ??= await chromium.launch({ headless: true });
    const page = await browser.newPage({ viewport });
    page.on('response', async response => {
        if (!response.url().includes('/JellyfinMod/')) return;
        try { responses.push(await response.text()); } catch { /* a body that is gone */ }
    });
    await page.goto(origin + '/web/', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => !!window.ApiClient, undefined, { timeout: 30000 });
    await page.waitForFunction(() => { try { return !!ApiClient.getCurrentUserId() || /login|selectuser|selectserver/.test(location.hash); } catch { return false; } }, undefined, { timeout: 30000 });
    if (!await page.evaluate(() => { try { return !!ApiClient.getCurrentUserId(); } catch { return false; } })) {
        const field = page.locator('#txtManualName');
        if (!await field.isVisible().catch(() => false)) {
            const chooser = page.locator('.btnManual').first();
            if (await chooser.count()) await chooser.evaluate(node => node.click());
            await field.waitFor({ state: 'visible', timeout: 15000 });
        }
        await field.fill(who);
        await page.waitForTimeout(1200);
        await field.fill(who);
        await page.locator('button:visible').filter({ hasText: 'Sign In' }).first().click();
        await page.waitForFunction(() => location.hash.startsWith('#/home'), undefined, { timeout: 30000 });
    }
    if (hash === '#/home') {
        await page.waitForSelector('.jfmod-homeHero, .homePage', { timeout: 30000 });
        await page.waitForTimeout(3000);
        return page;
    }
    await page.evaluate(target => { location.hash = target; }, hash);
    // Settings › Trakt, or the personal page in the design system (D296).
    await page.waitForSelector(hash === '#/catalog/trakt' ? '#jfmodTraktPage [data-jfmod-trakt-user]' : '.jfmod-check-section[data-section="trakt"]', { timeout: 30000 });
    await page.waitForTimeout(1500);
    return page;
}
const section = page => page.locator('.jfmod-check-section[data-section="trakt"]');
const sectionText = page => section(page).innerText();
async function shot(page, name) {
    const file = join(out, 'shots', `${name}.png`);
    await page.screenshot({ path: file, fullPage: true });
    return file;
}
async function confirmDialog(page) {
    await page.locator('[data-jfmod-confirm="confirm"]').click();
}

const steps = {
    // States a, b and c of the approved mockups, as the person sees them.
    async t1shots() {
        await disconnectEveryone();
        await control('/reset', {});
        await control('/mode', { username: 'kxalex', tokenSeconds: 7776000 });
        const stock = (await me()).stock;
        let page = await openSettings();
        let text = await sectionText(page);
        verify('t1shots', 'a: not connected, Connect Trakt shown', /oleksii · not connected to Trakt/.test(text) && await page.locator('[data-jfmod-trakt-connect]').isVisible());
        if (stock === 'active') verify('t1shots', 'a: the stock plugin row with Turn Off the Trakt Plugin', /The Trakt plugin is on/.test(text) && await page.locator('[data-jfmod-trakt-stock="off"]').isVisible());
        verify('t1shots', 'a: the two switches drawn off and dimmed', await page.locator('[data-jfmod-trakt="sendWatches"] input').isChecked() === false
            && await page.locator('[data-jfmod-trakt="sendWatches"]').getAttribute('class').then(cls => cls.includes('jfmod-traktOff')));
        record('t1shots', 'a screenshot', 'INFO', await shot(page, 'a-not-connected'));

        await page.locator('[data-jfmod-trakt-connect]').click();
        await page.waitForSelector('[data-jfmod-trakt-code]', { timeout: 15000 });
        const shown = await page.locator('[data-jfmod-trakt-code]').innerText();
        const issued = (await standin()).codes.at(-1)?.userCode;
        verify('t1shots', 'b: the stand-in\'s code is shown', shown === issued, `${shown} / ${issued}`);
        text = await sectionText(page);
        verify('t1shots', 'b: minutes left, Open trakt.tv/activate and Cancel', /The code works for (9|10) more minutes/.test(text)
            && await page.locator('[data-jfmod-trakt-open]').isVisible() && await page.locator('[data-jfmod-trakt-cancel]').isVisible());
        record('t1shots', 'b screenshot', 'INFO', await shot(page, 'b-device-code'));

        // A second person is connected too: oleksii's page still shows only oleksii's own account (D193).
        await signIn('papa');
        const before = Date.now();
        await control('/code', { userCode: issued, outcome: 'approve', username: 'kxalex' });
        await page.waitForSelector('.jfmod-traktUser [data-jfmod-trakt-disconnect="oleksii"]', { timeout: 15000 });
        verify('t1shots', 'c: linked within one poll after approval', Date.now() - before < 6000, `${Date.now() - before} ms`);
        await connectByApi('papa', 'papa-trakt');
        await page.close();
        page = await openSettings();
        await page.waitForSelector('[data-jfmod-trakt-disconnect="oleksii"]', { timeout: 30000 });
        await page.waitForTimeout(2000);
        await page.locator('[data-jfmod-trakt="advanced"] .jfmod-activityToggle').click();
        await page.waitForSelector('.jfmod-traktAdvanced', { timeout: 5000 });
        text = await sectionText(page);
        verify('t1shots', 'c: the bar shows the Trakt username and avatar', /oleksii · kxalex on Trakt/.test(text)
            && await page.locator('.jfmod-traktAccount img.jfmod-traktAvatar').evaluate(img => img.complete && img.naturalWidth > 0));
        verify('t1shots', 'c: the switches on, Advanced open with its 12 settings', await page.locator('[data-jfmod-trakt="sendWatches"] input').isChecked()
            && await page.locator('.jfmod-traktAdvanced .MuiSwitch-root').count() === 11 + (await me()).libraries.length);
        verify('t1shots', 'c: no other people while papa is connected: only oleksii\'s own account', (await me('papa')).account?.state === 'linked'
            && !/papa/i.test(text) && !/^Other people on this server$/m.test(text) && await page.locator('.jfmod-traktUser').count() === 1, text.split('\n').filter(line => /papa/i.test(line)).join(' | '));
        record('t1shots', 'c screenshot', 'INFO', await shot(page, 'c-connected-advanced'));
        // An option saved for this person only.
        await page.locator('[data-jfmod-trakt="collection"] input').click();
        await until('collection saved', async () => (await me()).account.options.collection === true, 10000, 500);
        verify('t1shots', 'an Advanced switch saves for this person only', (await me('papa')).account.options.collection === false);
        await jf('oleksii', 'PUT', '/JellyfinMod/Trakt/Me/Options', { collection: false });
        await page.close();
    },

    // Denied, used and expired codes each end with their sentence and Connect again.
    async t1outcomes() {
        await call('oleksii', 'DELETE', '/JellyfinMod/Trakt/Me');
        let page = await openSettings();
        const sentences = { deny: /refused on trakt\.tv/, use: /already used/, expire: /ran out before it was entered/ };
        for (const outcome of ['deny', 'use', 'expire']) {
            await page.locator('[data-jfmod-trakt-connect]').click();
            await page.waitForSelector('[data-jfmod-trakt-code]', { timeout: 15000 });
            await control('/code', { outcome });
            await page.waitForSelector('[data-jfmod-trakt-connect]', { timeout: 15000 });
            const text = await sectionText(page);
            verify('t1outcomes', `${outcome}: its sentence and Connect Trakt again`, sentences[outcome].test(text), text.split('\n').find(line => sentences[outcome].test(line)) ?? '');
        }
        // slow_down: one 429 on a poll, then the approval still links.
        await page.locator('[data-jfmod-trakt-connect]').click();
        await page.waitForSelector('[data-jfmod-trakt-code]', { timeout: 15000 });
        await control('/code', { outcome: 'slow_down' });
        await sleep(2500);
        await control('/code', { outcome: 'approve', username: 'kxalex' });
        await page.waitForSelector('[data-jfmod-trakt-disconnect="oleksii"]', { timeout: 20000 });
        verify('t1outcomes', 'slow_down is ridden out and the approval links', (await me()).account?.state === 'linked');
        // Cancel forgets the code.
        await call('oleksii', 'DELETE', '/JellyfinMod/Trakt/Me');
        await page.close();
        page = await openSettings();
        await page.locator('[data-jfmod-trakt-connect]').click();
        await page.waitForSelector('[data-jfmod-trakt-cancel]', { timeout: 15000 });
        await page.locator('[data-jfmod-trakt-cancel]').click();
        await page.waitForSelector('[data-jfmod-trakt-connect]', { timeout: 15000 });
        verify('t1outcomes', 'Cancel goes back to Connect Trakt', !(await me()).connecting);
        await page.close();
        await connectByApi('oleksii', 'kxalex');
    },

    // No answer, page, log line or database row contains a token; the secret file is 0600.
    async t1secrets() {
        const page = await openSettings();
        await page.waitForTimeout(2000);
        await page.close();
        verify('t1secrets', `no JellyfinMod answer in the browser contains a token (${responses.length} answers)`, !(await containsSecret(responses.join('\n'))));
        const api = [await call('oleksii', 'GET', '/JellyfinMod/Trakt/Me'), await call('papa', 'GET', '/JellyfinMod/Trakt/Me')];
        verify('t1secrets', 'no API answer contains a token', !(await containsSecret(api.map(answer => answer.text).join('\n'))));
        const log = inContainer('sh', '-c', 'cat /config/log/*.log');
        verify('t1secrets', `the server log contains no token (${log.length} bytes)`, !(await containsSecret(log)));
        const db = inContainer('sh', '-c', 'cat /config/data/jellyfinmod/jellyfinmod.db /config/data/jellyfinmod/jellyfinmod.db-wal 2>/dev/null');
        verify('t1secrets', `the plugin database contains no token (${db.length} bytes, read inside the container)`, !(await containsSecret(db)));
        const xml = inContainer('sh', '-c', 'cat /config/plugins/configurations/JellyfinMod.xml');
        verify('t1secrets', 'the plugin XML contains no token', !(await containsSecret(xml)));
        const secrets = inContainer('sh', '-c', 'cat /config/data/jellyfinmod/acquisition-secrets.json');
        verify('t1secrets', 'the tokens are in the secret store', await containsSecret(secrets));
        const mode = inContainer('stat', '-c', '%a', '/config/data/jellyfinmod/acquisition-secrets.json').trim();
        verify('t1secrets', 'the secret file is mode 0600', mode === '600', mode);
        const requests = JSON.stringify((await standin()).requests);
        verify('t1secrets', 'the stand-in\'s request log holds no credential', !(await containsSecret(requests)));
    },

    // Each person sees and changes only his/her own account; nobody, administrators included, reads anyone else's (D193).
    async t1people() {
        const papa = await signIn('papa');
        await ensureLinked('oleksii', 'kxalex');
        await ensureLinked('papa', 'papa-trakt');
        verify('t1people', 'papa is not an administrator', papa.admin === false);
        const mine = await me('papa');
        verify('t1people', 'papa sees his/her own account and no stock-plugin state', mine.account?.traktUsername === 'papa-trakt' && mine.stock == null && mine.viewerName === 'papa');
        verify('t1people', 'papa cannot turn the stock plugin off (403)', (await call('papa', 'POST', '/JellyfinMod/Trakt/StockPlugin')).status === 403);
        const own = await me();
        verify('t1people', 'oleksii sees only oleksii\'s own account', own.viewerName === 'oleksii' && own.account?.traktUsername === 'kxalex' && !('isAdmin' in own));
        for (const who of ['oleksii', 'papa']) {
            const answer = await call(who, 'GET', '/JellyfinMod/Trakt/Accounts');
            verify('t1people', `there is no list of everyone's accounts, for ${who} either (${answer.status})`, answer.status === 404 || answer.status === 405);
        }
        verify('t1people', 'anonymous /JellyfinMod/Trakt/Me is 401', (await call(null, 'GET', '/JellyfinMod/Trakt/Me')).status === 401);
        verify('t1people', 'anonymous Connect is 401', (await call(null, 'POST', '/JellyfinMod/Trakt/Me/Connect')).status === 401);
    },

    // The stock plugin: the row, Turn Off (asks), the restart row, nothing sent while loaded, Restart Jellyfin Now, gone.
    async t1stock() {
        const plugin = await stockPlugin();
        if (plugin?.Status !== 'Active') return record('t1stock', 'the stock Trakt plugin is active here', 'SKIP', plugin?.Status ?? 'not installed');
        const page = await openSettings();
        verify('t1stock', 'the amber row shows while it is on', /The Trakt plugin is on/.test(await sectionText(page)));
        const before = (await standin()).requests.length;
        await page.locator('[data-jfmod-trakt-stock="off"]').click();
        await page.waitForSelector('[data-jfmod-confirm=""]', { timeout: 5000 });
        verify('t1stock', 'Turn Off asks first', /Turn off the Trakt plugin\?/.test(await page.locator('[data-jfmod-confirm=""]').innerText()));
        await confirmDialog(page);
        await page.waitForSelector('[data-jfmod-trakt-stock="restart"]', { timeout: 15000 });
        verify('t1stock', 'the row says to restart', /Restart Jellyfin to finish/.test(await sectionText(page)));
        // The host says Restart (disabled, waiting for a restart) until Jellyfin restarts.
        verify('t1stock', 'the host lists the plugin as turned off', ['Disabled', 'Restart'].includes((await stockPlugin())?.Status), (await stockPlugin())?.Status);
        record('t1stock', 'turned-off screenshot', 'INFO', await shot(page, 't1-stock-turned-off'));
        // While its assembly is loaded JellyfinMod reads no profile and renews nothing; only the placeholders' sync may go out
        // (option A, user 2026-12-08: the activity stamps, the watched lists, history adds).
        await me();
        await sleep(1500);
        const sent = (await standin()).requests.slice(before)
            .filter(entry => entry.client === 'jellyfinmod' && !/^\/sync\/(last_activities|watched\/|history$)/.test(entry.route));
        verify('t1stock', 'nothing but the placeholders\' sync reached the stand-in from JellyfinMod while the plugin is loaded', sent.length === 0, sent.map(entry => entry.route).join(','));
        await page.locator('[data-jfmod-trakt-stock="restart"]').click();
        await page.waitForSelector('[data-jfmod-confirm=""]', { timeout: 5000 });
        verify('t1stock', 'Restart asks first', /Restart Jellyfin now\?/.test(await page.locator('[data-jfmod-confirm=""]').innerText()));
        await confirmDialog(page);
        await sleep(5000);
        await waitUp();
        await page.waitForFunction(() => !document.querySelector('[data-jfmod-trakt-stock]'), undefined, { timeout: 120000 });
        const restarted = await sectionText(page);
        verify('t1stock', 'after the restart the row is gone and the page says so', await page.locator('[data-jfmod-trakt-stock]').count() === 0
            && /Jellyfin restarted\. The Trakt plugin is off/.test(restarted), restarted.split('\n').find(line => /restarted/.test(line)) ?? '');
        const after = await stockPlugin();
        verify('t1stock', 'after the restart the plugin is disabled in GET /Plugins', after?.Status === 'Disabled', after?.Status);
        const tasks = await jf('oleksii', 'GET', '/ScheduledTasks');
        // The stock plugin's tasks (category Trakt); JellyfinMod's own "Sync with Trakt" (category JellyfinMod) stays.
        const stockTasks = tasks.filter(task => task.Category === 'Trakt' || /^TraktSync/.test(task.Key ?? ''));
        verify('t1stock', 'its scheduled tasks are gone', stockTasks.length === 0, stockTasks.map(task => task.Name).join(','));
        verify('t1stock', 'the stock state is none', (await me()).stock === 'none' && (await me()).stockLoaded === false);
        await page.close();
    },

    // Refresh: once under parallel requests; kept while Trakt is down; a refused refresh pauses only that person.
    async t1refresh() {
        if ((await me()).stockLoaded) return record('t1refresh', 'the stock plugin is not loaded', 'SKIP', 'run t1stock first');
        await ensureLinked('papa', 'papa-trakt');
        await call('oleksii', 'DELETE', '/JellyfinMod/Trakt/Me');
        await control('/mode', { tokenSeconds: 4 });
        await connectByApi('oleksii', 'kxalex');
        const tokensBefore = (await standin()).counters['/oauth/token'] ?? 0;
        await sleep(4500);
        await Promise.all(Array.from({ length: 6 }, () => me()));
        await sleep(2500);
        const once = ((await standin()).counters['/oauth/token'] ?? 0) - tokensBefore;
        verify('t1refresh', 'an expired token is refreshed once under 6 parallel requests', once === 1, `${once} refresh call(s)`);
        verify('t1refresh', 'the old refresh token was rotated out', (await standin()).liveRefreshTokens.kxalex === 1, JSON.stringify((await standin()).liveRefreshTokens));

        await sleep(3500);
        await control('/mode', { down: true });
        await me();
        await sleep(2500);
        verify('t1refresh', 'with Trakt down during the refresh the account stays linked', (await me()).account?.state === 'linked');
        await control('/mode', { down: false });
        const beforeUp = (await standin()).counters['/oauth/token'] ?? 0;
        await me();
        await until('refresh after Trakt returns', async () => ((await standin()).counters['/oauth/token'] ?? 0) > beforeUp, 15000, 500);
        verify('t1refresh', 'it refreshes when Trakt returns', (await me()).account?.state === 'linked');

        await sleep(3500);
        await control('/mode', { rejectRefresh: true });
        await me();
        await until('reconnect', async () => (await me()).account?.state === 'reconnect', 15000, 500);
        verify('t1refresh', 'a rejected refresh moves only that person to reconnect', (await me('papa')).account?.state === 'linked');
        const page = await openSettings();
        const text = await sectionText(page);
        verify('t1refresh', 'the page shows Sign-in expired and Reconnect Trakt', /Sign-in expired today/.test(text) && /Reconnect Trakt/.test(text));
        record('t1refresh', 'reconnect screenshot', 'INFO', await shot(page, 't1-reconnect'));
        await control('/mode', { rejectRefresh: false, tokenSeconds: 7776000 });
        await page.locator('[data-jfmod-trakt-connect]').click();
        await page.waitForSelector('[data-jfmod-trakt-code]', { timeout: 15000 });
        await control('/code', { outcome: 'approve', username: 'kxalex' });
        await page.waitForSelector('.jfmod-traktUser:not(.jfmod-brow-err) [data-jfmod-trakt-disconnect="oleksii"]', { timeout: 20000 });
        verify('t1refresh', 'reconnecting resumes the person (linked, options kept)', (await me()).account?.state === 'linked');
        await page.close();
    },

    // Disconnect revokes at the stand-in, removes the row and the secret; a restart keeps all of it.
    async t1disconnect() {
        await ensureLinked('oleksii', 'kxalex');
        await ensureLinked('papa', 'papa-trakt');
        const before = (await standin()).revoked;
        const page = await openSettings();
        await page.locator('[data-jfmod-trakt-disconnect="oleksii"]').click();
        await page.waitForSelector('[data-jfmod-confirm=""]', { timeout: 5000 });
        await confirmDialog(page);
        await page.waitForSelector('[data-jfmod-trakt-connect]', { timeout: 15000 });
        verify('t1disconnect', 'Disconnect revoked the sign-in at the stand-in', (await standin()).revoked === before + 1);
        verify('t1disconnect', 'the account is gone', !(await me()).account);
        verify('t1disconnect', 'the stand-in no longer has a live refresh token for it', !(await standin()).liveRefreshTokens.kxalex);
        await page.close();
        await restartEnv();
        verify('t1disconnect', 'after a restart oleksii stays disconnected', !(await me()).account);
        await signIn('papa');
        verify('t1disconnect', 'after a restart papa stays linked', (await me('papa')).account?.state === 'linked');
        // Papa disconnects his/her own account; oleksii's disconnect never touched it.
        verify('t1disconnect', 'papa\'s own Disconnect', (await call('papa', 'DELETE', '/JellyfinMod/Trakt/Me')).status === 204 && !(await me('papa')).account);
    },

    // p14.f1 (item 6): a connect cancelled after Trakt gave the tokens (during the slowed profile read) leaves no account, and the
    // pair is revoked at Trakt.
    async t1unused() {
        await signIn('papa');
        await call('papa', 'DELETE', '/JellyfinMod/Trakt/Me');
        const before = (await standin()).revoked;
        await control('/mode', { slowGets: 6000 });
        try {
            await jf('papa', 'POST', '/JellyfinMod/Trakt/Me/Connect');
            await control('/code', { outcome: 'approve', username: 'papa-trakt' });
            // The tokens are issued (a live refresh token for papa-trakt): JellyfinMod is reading the profile now.
            await until('the tokens issued', async () => (await standin()).liveRefreshTokens['papa-trakt'] === 1, 20000, 200);
            await call('papa', 'DELETE', '/JellyfinMod/Trakt/Me/Connect');
            await sleep(8000);
            verify('t1unused', 'a connect cancelled while linking leaves no account', !(await me('papa')).account);
            verify('t1unused', 'its sign-in is revoked at Trakt', (await standin()).revoked === before + 1 && !(await standin()).liveRefreshTokens['papa-trakt'],
                `${(await standin()).revoked - before} revoked, ${JSON.stringify((await standin()).liveRefreshTokens)}`);
        } finally {
            await control('/mode', { slowGets: 0 });
            await call('papa', 'DELETE', '/JellyfinMod/Trakt/Me/Connect');
        }
    },


    // The stock plugin off for everything T2 on (JellyfinMod sends nothing while it is loaded); t1restore turns it on again.
    async stockOff() {
        const plugin = await stockPlugin();
        if (plugin && plugin.Status === 'Active') {
            await jf('oleksii', 'POST', '/JellyfinMod/Trakt/StockPlugin');
            await restartEnv();
        }
        verify('stockOff', 'the stock plugin is not loaded', (await me()).stockLoaded === false);
        await modConfig(config => { config.TraktExportTestMinutes = 1; });
        await control('/reset', {});
        await control('/mode', { username: 'kxalex', tokenSeconds: 7776000 });
        await disconnectEveryone();
        await connectByApi('oleksii', 'kxalex');
        await loadFixtures();
        for (const item of [fx.movie, fx.e1, fx.e2, fx.placeholder].filter(Boolean)) await unplay(item);
        await sleep(6000);
        await control('/reset', {});
        await loadFixtures();
    },

    // Scrobbling: a movie and an episode to the end; a pause and a skip; a stop at 40 %.
    async t2scrobble() {
        for (const item of [fx.movie, fx.e1]) {
            const from = (await standin()).scrobbles.length;
            const before = Date.now();
            await play(item);
            await until(`${label(item)} scrobbled`, async () => (await plays(item)).length >= 1, 30000, 500);
            const state = await standin();
            const list = scrobblesOf(state, item, from);
            const at = (await plays(item))[0];
            verify('t2scrobble', `${label(item)} to the end: start and stop, one play at the watch time`, list.join(',') === 'start@0,stop@100' &&
                (await plays(item)).length === 1 && Math.abs(new Date(at).getTime() - before) < 120000, `${list.join(',')} plays ${(await plays(item)).length} at ${at}`);
            await until(`${label(item)} activity`, async () => (await activityOf(item)) === 'scrobbled', 10000, 500);
            verify('t2scrobble', `${label(item)} reads "marked watched (as it ended)" in Activity`, true);
        }
        const from = (await standin()).scrobbles.length;
        await play(fx.e2, { pause: true, skip: true, stopAt: 0.4 });
        await sleep(2000);
        const list = scrobblesOf(await standin(), fx.e2, from);
        verify('t2scrobble', 'a pause sends pause, unpausing and a skip send start, a stop at 40 % sends pause', list.join(',') === 'start@0,pause@0,start@0,start@30,pause@40', list.join(','));
        verify('t2scrobble', 'the stop at 40 % added no play', (await plays(fx.e2)).length === 0);
        verify('t2scrobble', 'Activity says stopped at 40 %', (await activityOf(fx.e2)) === 'stopped');
        for (const item of [fx.movie, fx.e1, fx.e2]) await unplay(item);
        await sleep(6000);
    },

    // Instant marks: one history add or removal per title after 5 s; the stock bug case; placeholders (a watch only), excluded libraries.
    async t2marks() {
        await control('/reset', {});
        await loadFixtures();
        needPlaceholder('t2marks');
        await markPlayed(fx.e1);
        await sleep(2500);
        verify('t2marks', 'nothing is sent before the 5 s batch ends', ((await standin()).counters['/sync/history'] ?? 0) === 0);
        await until('the batch', async () => (await plays(fx.e1)).length === 1, 15000, 500);
        const data = await userData(fx.e1);
        verify('t2marks', 'marking watched sends one history add with the last-played time', (await plays(fx.e1)).length === 1 &&
            minuteOf((await plays(fx.e1))[0]) === minuteOf(data.LastPlayedDate), `${(await plays(fx.e1))[0]} / ${data.LastPlayedDate}`);
        await unplay(fx.e1);
        await sleep(7000);
        verify('t2marks', 'unmarking sends nothing while "Mark unwatched on Trakt" is off (the default)', (await standin()).removals === 0 && (await plays(fx.e1)).length === 1);
        await jf('oleksii', 'PUT', '/JellyfinMod/Trakt/Me/Options', { markUnwatched: true });
        await markPlayed(fx.e1);
        await sleep(7000);
        await unplay(fx.e1);
        await until('the removal', async () => (await standin()).removals === 1, 15000, 500);
        verify('t2marks', 'with it on, unmarking sends one removal and the play is gone', (await plays(fx.e1)).length === 0);
        // The stock bug case: watched off, unwatched on: marking watched sends nothing (never a removal).
        await jf('oleksii', 'PUT', '/JellyfinMod/Trakt/Me/Options', { markWatched: false });
        const removals = (await standin()).removals;
        const adds = (await standin()).counters['/sync/history'] ?? 0;
        await markPlayed(fx.e2);
        await sleep(7000);
        verify('t2marks', 'with "Mark watched on Trakt" off, marking watched sends nothing (no removal)', (await standin()).removals === removals && ((await standin()).counters['/sync/history'] ?? 0) === adds);
        await jf('oleksii', 'PUT', '/JellyfinMod/Trakt/Me/Options', { markWatched: true, markUnwatched: false });
        await unplay(fx.e2);
        // An excluded library sends nothing.
        const moviesLibrary = fx.libraries.find(library => library.name === 'Movies');
        await jf('oleksii', 'PUT', '/JellyfinMod/Trakt/Me/Options', { excludedLibraries: [moviesLibrary.id] });
        const quiet = (await standin()).counters['/sync/history'] ?? 0;
        await markPlayed(fx.movie);
        await sleep(7000);
        verify('t2marks', 'a title of a switched-off library sends nothing', ((await standin()).counters['/sync/history'] ?? 0) === quiet && (await plays(fx.movie)).length === 0);
        // A placeholder marked watched here (a cinema visit) sends one history add; unmarked, no removal even with "Mark
        // unwatched on Trakt" on (user, 2026-12-07: a watch goes to the other side, an unwatched state never does).
        await markPlayed(fx.placeholder);
        await until('the placeholder\'s history add', async () => (await plays(fx.placeholder)).length === 1, 15000, 500);
        const placeholderData = await userData(fx.placeholder);
        verify('t2marks', 'a placeholder marked watched sends one history add with the last-played time', (await plays(fx.placeholder)).length === 1
            && minuteOf((await plays(fx.placeholder))[0]) === minuteOf(placeholderData.LastPlayedDate), `${(await plays(fx.placeholder))[0]} / ${placeholderData.LastPlayedDate}`);
        await jf('oleksii', 'PUT', '/JellyfinMod/Trakt/Me/Options', { markUnwatched: true });
        const removalsBefore = (await standin()).removals;
        await unplay(fx.placeholder);
        await sleep(7000);
        verify('t2marks', 'a placeholder unmarked sends no removal, even with "Mark unwatched on Trakt" on', (await standin()).removals === removalsBefore
            && (await plays(fx.placeholder)).length === 1, `${(await standin()).removals - removalsBefore} removal(s)`);
        verify('t2marks', 'nothing was scrobbled or collected for the placeholder', !scrobblesOf(await standin(), fx.placeholder).length && (await standin()).collectionPosts === 0);
        await jf('oleksii', 'PUT', '/JellyfinMod/Trakt/Me/Options', { excludedLibraries: [], markUnwatched: false });
        for (const item of [fx.movie, fx.e1, fx.e2, fx.placeholder].filter(Boolean)) await unplay(item);
        await sleep(6000);
    },

    // Trakt down: watches wait, survive a restart, go once when Trakt is back; Sync Now twice and a restart add nothing.
    async t2offline() {
        await control('/reset', {});
        await loadFixtures();
        await control('/mode', { down: true });
        const watched = {};
        for (const item of [fx.e1, fx.e2, fx.movie]) {
            await play(item);
            watched[item.Id] = (await userData(item)).LastPlayedDate;
        }
        await until('three titles waiting', async () => {
            const rows = (await me()).activity ?? [];
            return rows.filter(row => row.state === 'waiting').length === 3;
        }, 90000, 2000);
        verify('t2offline', 'playback and watched state are fine here', (await Promise.all([fx.e1, fx.e2, fx.movie].map(userData))).every(data => data.Played));
        verify('t2offline', 'Activity says waiting for all three', true);
        await restartEnv();
        verify('t2offline', 'a restart keeps them waiting', ((await me()).activity ?? []).filter(row => row.state === 'waiting').length === 3);
        const next = (await me()).account.nextSyncAt;
        verify('t2offline', 'a sync is due within the test pace (1 min)', !!next && new Date(next).getTime() - Date.now() < 125000, next);
        await control('/mode', { down: false });
        await until('the waiting sync', async () => (await Promise.all([fx.e1, fx.e2, fx.movie].map(plays))).every(list => list.length === 1), 240000, 3000);
        for (const item of [fx.e1, fx.e2, fx.movie]) {
            verify('t2offline', `${label(item)} sent once at its watch time`, (await plays(item)).length === 1 && minuteOf((await plays(item))[0]) === minuteOf(watched[item.Id]),
                `${(await plays(item)).join(',')} / ${watched[item.Id]}`);
        }
        await until('activity sent', async () => ((await me()).activity ?? []).filter(row => row.state === 'sent').length >= 3, 15000, 1000);
        verify('t2offline', 'Activity says marked watched for all three', true);
        await syncNow();
        await syncNow();
        await restartEnv();
        await syncNow();
        verify('t2offline', 'Sync Now twice and a restart add nothing', (await Promise.all([fx.e1, fx.e2, fx.movie].map(plays))).every(list => list.length === 1));
    },

    // 429, 500 on a GET and 502 are ridden out; a 500 on a POST is not retried and the next sync repairs it; history on page 2+.
    async t2errors() {
        for (const [status, words] of [[429, '429 with Retry-After'], [500, '500 on a read'], [502, '502'], [503, '503']]) {
            await control('/mode', { failGets: { status, count: 1 } });
            const account = await syncNow();
            verify('t2errors', `${words} is ridden out`, !account.lastSyncError, account.lastSyncError ?? '');
        }
        await control('/forget', { season: fx.e1.ParentIndexNumber, number: fx.e1.IndexNumber });
        await control('/mode', { failHistory: { status: 500, count: 1 } });
        const failed = await syncNow();
        const posts = (await standin()).requests.filter(entry => entry.route === '/sync/history').length;
        verify('t2errors', 'a 500 on the history write is not retried and the sync says so', failed.lastSyncError === 'Trakt answered 500', failed.lastSyncError ?? '');
        await syncNow();
        verify('t2errors', 'the next sync repairs it: one play', (await plays(fx.e1)).length === 1 && (await standin()).requests.filter(entry => entry.route === '/sync/history').length === posts + 1);
        await control('/filler', { shows: 300 });
        await control('/mode', { pageSize: 100 });
        await syncNow();
        const pages = (await standin()).requests.filter(entry => entry.route === '/sync/watched/shows' && /page=4/.test(entry.query ?? ''));
        verify('t2errors', 'the history on the last of 4 pages is found, nothing sent twice', pages.length > 0 && (await plays(fx.e1)).length === 1 && (await plays(fx.e2)).length === 1);
        await control('/filler', { shows: 0 });
        await control('/mode', { pageSize: 1000 });
    },

    // Remove Trakt plays of titles unwatched here (Careful): only those, only when on.
    async t2remove() {
        await unplay(fx.e2);
        await sleep(6000);
        await syncNow();
        verify('t2remove', 'off (the default): a title unwatched here keeps its Trakt play', (await plays(fx.e2)).length === 1);
        await jf('oleksii', 'PUT', '/JellyfinMod/Trakt/Me/Options', { removeUnwatched: true });
        await syncNow();
        verify('t2remove', 'on: the Trakt play of the title unwatched here is removed, the others stay', (await plays(fx.e2)).length === 0 && (await plays(fx.e1)).length === 1 && (await plays(fx.movie)).length === 1);
        await jf('oleksii', 'PUT', '/JellyfinMod/Trakt/Me/Options', { removeUnwatched: false });
        const page = await openSettings();
        await page.locator('[data-jfmod-trakt="activity"] .jfmod-activityToggle').click();
        await page.waitForSelector('.jfmod-traktItem', { timeout: 10000 });
        record('t2remove', 'activity screenshot', 'INFO', await shot(page, 't2-activity'));
        verify('t2remove', 'the sync row shows the last sync and its counts', /Last sync: today .* sent, \d+ brought/.test(await sectionText(page)));
        await page.close();
    },

    // p14.f1 (item 2): a title left waiting brings no sync back while the sync would not send it ("Send watches Trakt is missing"
    // off); a waiting title Trakt already has reads "already on Trakt" after the sync, not sent, and gets no second play.
    async t2waiting() {
        await control('/reset', {});
        await loadFixtures();
        for (const item of [fx.e1, fx.e2]) await unplay(item);
        await sleep(6000);
        try {
            await jf('oleksii', 'PUT', '/JellyfinMod/Trakt/Me/Options', { scrobble: false, sendMissing: false });
            await syncNow();
            await play(fx.e1);
            await until('the title waiting', async () => (await activityOf(fx.e1)) === 'waiting', 20000, 1000);
            verify('t2waiting', 'sending missing watches off: a waiting title schedules no sync', !(await me()).account.nextSyncAt, (await me()).account.nextSyncAt ?? '');
            const synced = await syncNow();
            verify('t2waiting', 'nor does the sync after it', !synced.nextSyncAt && (await activityOf(fx.e1)) === 'waiting', `${synced.nextSyncAt ?? ''} ${await activityOf(fx.e1)}`);
            const last = (await me()).account.lastSyncAt;
            await sleep(75000);
            verify('t2waiting', 'no sync ran in more than the quiet time (1 min)', (await me()).account.lastSyncAt === last, `${last} / ${(await me()).account.lastSyncAt}`);
            await jf('oleksii', 'PUT', '/JellyfinMod/Trakt/Me/Options', { scrobble: true, sendMissing: true });
            await syncNow();
            verify('t2waiting', 'back on, Sync Now sends it once and it reads sent', (await plays(fx.e1)).length === 1 && (await activityOf(fx.e1)) === 'sent', `${(await plays(fx.e1)).length} ${await activityOf(fx.e1)}`);
            // Trakt down at the stop: e2 waits; meanwhile Trakt gets its play elsewhere; the sync has nothing to send for it. The
            // stand-in's down mode refuses new connections only, so the step first waits out the open keep-alive connection the Sync Now
            // just before left (the 2026-12-04 failure on charlie: the scrobbles went through it), as t2offline's gap does.
            await control('/mode', { down: true });
            await sleep(20000);
            const from = (await standin()).scrobbles.length;
            await play(fx.e2);
            try {
                await until('e2 waiting', async () => (await activityOf(fx.e2)) === 'waiting', 60000, 1000);
            } catch (error) {
                throw new Error(`${error.message}; e2 reads ${await activityOf(fx.e2)}, scrobbles ${scrobblesOf(await standin(), fx.e2, from).join(',') || 'none'}`);
            }
            await control('/plays', { plays: [{ season: fx.e2.ParentIndexNumber, number: fx.e2.IndexNumber, watched_at: new Date().toISOString() }] });
            await control('/mode', { down: false });
            await syncNow();
            verify('t2waiting', 'a waiting title Trakt already has reads "already on Trakt", with no second play', (await activityOf(fx.e2)) === 'already on Trakt' && (await plays(fx.e2)).length === 1,
                `${await activityOf(fx.e2)}, ${(await plays(fx.e2)).length} play(s)`);
        } finally {
            await control('/mode', { down: false });
            await jf('oleksii', 'PUT', '/JellyfinMod/Trakt/Me/Options', { scrobble: true, sendMissing: true });
            for (const item of [fx.e1, fx.e2]) await unplay(item);
            await sleep(6000);
        }
    },


    // Bringing: Trakt's watches become watched here with Trakt's time; the 10-minute rule and the higher play count; resume points.
    async t3import() {
        for (const item of [fx.movie, fx.e1, fx.e2, fx.placeholder].filter(Boolean)) await unplay(item);
        await sleep(6000);
        await control('/reset', {});
        await loadFixtures();
        needPlaceholder('t3import');
        await control('/plays', { plays: [{ season: fx.e1.ParentIndexNumber, number: fx.e1.IndexNumber, watched_at: '2026-09-01T20:00:00Z' },
            { season: fx.e1.ParentIndexNumber, number: fx.e1.IndexNumber, watched_at: '2026-09-01T20:00:00Z' },
            { season: fx.placeholder.ParentIndexNumber, number: fx.placeholder.IndexNumber, watched_at: '2026-09-03T19:00:00Z' }] });
        await control('/movies', { movies: [{ title: fx.movie.Name, year: fx.movie.ProductionYear, ids: { imdb: fx.movie.ProviderIds.Imdb, tmdb: Number(fx.movie.ProviderIds.Tmdb) }, watched_at: '2026-09-02T21:00:00Z' }] });
        const pausedAt = new Date(Date.now() - 60000).toISOString();
        const show = (await standin()).show;
        await control('/playback', { items: [{ type: 'episode', progress: 50, paused_at: pausedAt, show, episode: { season: fx.e2.ParentIndexNumber, number: fx.e2.IndexNumber } },
            { type: 'episode', progress: 40, paused_at: pausedAt, show, episode: { season: fx.placeholder.ParentIndexNumber, number: fx.placeholder.IndexNumber } }] });
        // Only oleksii's own account's history posts count: another linked person's scheduled sync may post meanwhile.
        const own = (await me()).account?.traktUsername;
        const ownAdds = log => log.requests.filter(entry => entry.route === '/sync/history' && entry.username === own);
        const adds = ownAdds(await standin()).length;
        const account = await syncNow();
        const e1 = await userData(fx.e1);
        const movie = await userData(fx.movie);
        verify('t3import', 'a Trakt episode watch becomes watched here with Trakt\'s time and play count', e1.Played && minuteOf(e1.LastPlayedDate) === '2026-09-01T20:00:00.000Z' && e1.PlayCount === 2,
            `${e1.Played} ${e1.LastPlayedDate} ${e1.PlayCount}`);
        verify('t3import', 'a Trakt movie watch becomes watched here with Trakt\'s time', movie.Played && minuteOf(movie.LastPlayedDate) === '2026-09-02T21:00:00.000Z', `${movie.Played} ${movie.LastPlayedDate}`);
        const e2 = await userData(fx.e2);
        const half = Math.round((fx.e2.RunTimeTicks ?? 0) / 2);
        verify('t3import', 'a paused title gets its resume point', !e2.Played && Math.abs(e2.PlaybackPositionTicks - half) < 600000000, `${e2.PlaybackPositionTicks} / ${half}`);
        const placeholder = await userData(fx.placeholder);
        verify('t3import', 'a Trakt watch of a placeholder marks it watched here with Trakt\'s time', placeholder.Played && minuteOf(placeholder.LastPlayedDate) === '2026-09-03T19:00:00.000Z',
            `${placeholder.Played} ${placeholder.LastPlayedDate}`);
        verify('t3import', 'a placeholder gets no resume point from Trakt', placeholder.PlaybackPositionTicks === 0, String(placeholder.PlaybackPositionTicks));
        verify('t3import', 'the sync line counts what it brought', account.lastSyncBrought === 4, String(account.lastSyncBrought));
        const after = await standin();
        // Only this step's fixture titles count (the two imported watches and the paused episode): a title watched here that Trakt
        // lacks is sent, as it should be, whatever this step does (a fresh environment's own watch, such as Peep Show S1E2, went at
        // this Sync Now and failed the old count, 2026-12-03). Labels as the stand-in writes them in `sent`.
        const fixtures = [`movie ${fx.movie.ProviderIds.Imdb}`, ...[fx.e1, fx.e2, fx.placeholder].map(episode => `${fx.series.Name} S${episode.ParentIndexNumber}E${episode.IndexNumber}`)];
        verify('t3import', 'an imported watch is not sent back (no history add)', !!own && !ownAdds(after).slice(adds).some(entry => (entry.sent ?? []).some(sent => fixtures.includes(sent))),
            `${own}: ${JSON.stringify(after.requests.filter(entry => entry.route === '/sync/history').map(entry => ({ account: entry.username, sent: entry.sent })))}`);
        verify('t3import', 'Activity says marked watched here and the playback position', (await activityOf(fx.e1, 'from')) === 'imported' && (await activityOf(fx.e2, 'from')) === 'position');
        const indicator = await jf('oleksii', 'GET', `/JellyfinMod/Trakt/Items/${fx.e1.Id}`);
        verify('t3import', 'the detail page\'s Trakt indicator has the history (Q16)', indicator.installed && indicator.hasHistory, JSON.stringify(indicator));
        // 10 minutes: a Trakt play 5 minutes newer keeps the time here (the higher count still comes); 30 minutes newer moves it.
        await control('/plays', { plays: [{ season: fx.e1.ParentIndexNumber, number: fx.e1.IndexNumber, watched_at: '2026-09-01T20:05:00Z' }] });
        await syncNow();
        const close = await userData(fx.e1);
        verify('t3import', 'a Trakt play less than 10 minutes newer keeps the time here, takes the higher count', minuteOf(close.LastPlayedDate) === '2026-09-01T20:00:00.000Z' && close.PlayCount === 3,
            `${close.LastPlayedDate} ${close.PlayCount}`);
        await control('/plays', { plays: [{ season: fx.e1.ParentIndexNumber, number: fx.e1.IndexNumber, watched_at: '2026-09-01T20:40:00Z' }] });
        await syncNow();
        verify('t3import', 'a Trakt play more than 10 minutes newer moves the time here', minuteOf((await userData(fx.e1)).LastPlayedDate) === '2026-09-01T20:40:00.000Z');
        // Unchanged Trakt activity and library: the second import reads no list (the paused lists are read only by the import).
        await syncNow();
        const before = (await standin()).requests.length;
        await syncNow();
        const reads = (await standin()).requests.slice(before).filter(entry => entry.route.startsWith('/sync/playback'));
        verify('t3import', 'unchanged last_activities and library: the second import makes no list reads', reads.length === 0, `${reads.length} playback read(s)`);
    },

    // Nothing is ever marked unwatched here (user, 2026-12-07: watched takes priority); the old Careful switch is gone. The
    // sync's missing watches add a placeholder watched here that Trakt lacks to its history.
    async t3unwatched() {
        needPlaceholder('t3unwatched');
        await jf('oleksii', 'PUT', '/JellyfinMod/Trakt/Me/Options', { markWatched: false, sendMissing: false });
        await markPlayed(fx.e2);
        await markPlayed(fx.placeholder);
        await sleep(7000);
        await control('/forget', { season: fx.e2.ParentIndexNumber, number: fx.e2.IndexNumber });
        await control('/forget', { season: fx.placeholder.ParentIndexNumber, number: fx.placeholder.IndexNumber });
        // An older web page or client still sending the removed option changes nothing.
        await jf('oleksii', 'PUT', '/JellyfinMod/Trakt/Me/Options', { importUnwatched: true });
        verify('t3unwatched', 'the option is gone from the person\'s settings', !('importUnwatched' in (await me()).account.options), JSON.stringify((await me()).account.options));
        await syncNow();
        verify('t3unwatched', 'titles Trakt has no play of stay watched here (a file and a placeholder)', (await userData(fx.e2)).Played && (await userData(fx.placeholder)).Played
            && (await userData(fx.e1)).Played && (await userData(fx.movie)).Played);
        verify('t3unwatched', 'Activity has no "marked unwatched here"', (await activityOf(fx.e2, 'from')) !== 'unwatched' && (await activityOf(fx.placeholder, 'from')) !== 'unwatched');
        await jf('oleksii', 'PUT', '/JellyfinMod/Trakt/Me/Options', { sendMissing: true, markWatched: true });
        await syncNow();
        verify('t3unwatched', 'the sync adds a placeholder watched here that Trakt lacks to its history', (await plays(fx.placeholder)).length === 1, JSON.stringify(await plays(fx.placeholder)));
        verify('t3unwatched', 'and no removal went to Trakt', (await standin()).removals === 0, String((await standin()).removals));
        for (const item of [fx.movie, fx.e1, fx.e2, fx.placeholder]) await unplay(item);
    },


    // The collection: the sync adds what it lacks; library adds, an update with other file details and a removal (keep off)
    // reach the stand-in once each, debounced; keep on: no removal; placeholders never.
    async t4collection() {
        const media = join(envsBin, '..', 'pool', envName, 'test-media', 'movies');
        const folder = join(media, 'JellyfinMod P14 Movie (2026)');
        const file = join(folder, 'JellyfinMod P14 Movie (2026).mkv');
        const source = join(envsBin, '..', '..', 'media', 'tv', 'Peep Show (2003)', 'Season 01');
        const episodeFile = execFileSync('ls', [source], { encoding: 'utf8' }).split('\n').find(name => name.endsWith('.mkv'));
        const movieFile = execFileSync('sh', ['-c', `ls "${join(envsBin, '..', '..', 'media', 'movies')}"/*/*.mkv | head -1`], { encoding: 'utf8' }).trim();
        const scan = async () => {
            await jf('oleksii', 'POST', '/Library/Refresh');
            await sleep(4000);
            await until('the scan to end', async () => {
                const tasks = await jf('oleksii', 'GET', '/ScheduledTasks?isHidden=false');
                return tasks.find(task => task.Key === 'RefreshLibrary')?.State === 'Idle';
            }, 180000, 2000);
            await sleep(12000);
        };
        const fixture = async () => (await jf('oleksii', 'GET', `/Items?userId=${sessions.oleksii.id}&IncludeItemTypes=Movie&Recursive=true&SearchTerm=JellyfinMod%20P14&Fields=MediaStreams,LocationType`)).Items[0];
        const collected = async () => (await standin()).collection.movies.find(row => row.movie?.ids?.imdb === 'tt9914001');
        // A title whose file is gone stays in JellyfinMod's catalog as a placeholder, so a removal is Jellyfin's own delete of the
        // item, and the cleanup removes the catalog entry through the admin API (never its files).
        const removeItem = async () => {
            const item = await fixture();
            if (item?.LocationType === 'FileSystem') await call('oleksii', 'DELETE', `/Items/${item.Id}`);
            await sleep(14000);
        };
        const cleanEntries = async () => {
            const entries = (await jf('oleksii', 'GET', '/JellyfinMod/Entries?limit=200')).items.filter(entry => entry.title.startsWith('JellyfinMod P14'));
            for (const entry of entries) await call('oleksii', 'DELETE', `/JellyfinMod/Entries/${entry.id}`);
        };
        try {
            await control('/reset', {});
            await loadFixtures();
            await jf('oleksii', 'PUT', '/JellyfinMod/Trakt/Me/Options', { collection: true, collectionKeep: true, collectionDetails: true });
            await syncNow();
            const state = await standin();
            verify('t4collection', 'the sync adds what the collection lacks, with file details', state.collection.movies.some(row => row.movie?.ids?.imdb === fx.movie.ProviderIds.Imdb && row.metadata?.resolution === 'hd_1080p')
                && state.collection.shows.length > 0, `${state.collection.movies.length} movie(s), ${state.collection.shows.length} show(s)`);
            const sentEpisodes = JSON.stringify(state.collection.shows);
            verify('t4collection', 'placeholders are never sent to the collection', !/"number":3/.test(sentEpisodes) || !fx.placeholder, sentEpisodes.slice(0, 200));
            // A library add.
            mkdirSync(folder, { recursive: true });
            cpSync(join(source, episodeFile), file);
            writeFileSync(join(folder, 'movie.nfo'), '<?xml version="1.0" encoding="utf-8"?><movie><title>JellyfinMod P14 Movie</title><year>2026</year>'
                + '<uniqueid type="imdb" default="true">tt9914001</uniqueid><uniqueid type="tmdb">9914001</uniqueid><imdbid>tt9914001</imdbid><tmdbid>9914001</tmdbid></movie>');
            let posts = (await standin()).collectionPosts;
            await scan();
            await until('the fixture movie in the collection', collected, 60000, 1000);
            verify('t4collection', 'a library add reaches the collection once, with its file details', (await standin()).collectionPosts === posts + 1 && (await collected()).metadata?.resolution === 'sd_480p',
                `${(await standin()).collectionPosts - posts} post(s), ${JSON.stringify((await collected()).metadata)}`);
            // An update with the same file details sends nothing; other file details send one update.
            posts = (await standin()).collectionPosts;
            await jf('oleksii', 'POST', `/Items/${(await fixture()).Id}/Refresh?metadataRefreshMode=FullRefresh&replaceAllMetadata=false`);
            await sleep(16000);
            verify('t4collection', 'an update with the same file details sends nothing', (await standin()).collectionPosts === posts);
            rmSync(file);
            cpSync(movieFile, file);
            await scan();
            await until('the new file details', async () => (await collected())?.metadata?.resolution === 'hd_1080p', 60000, 1000);
            verify('t4collection', 'an update with other file details reaches the collection once', (await standin()).collectionPosts === posts + 1, `${(await standin()).collectionPosts - posts} post(s)`);
            // A removal: kept with keep on; removed with keep off.
            posts = (await standin()).collectionPosts;
            await removeItem();
            rmSync(folder, { recursive: true, force: true });
            verify('t4collection', 'keep on: a removed title stays in the collection (and its placeholder is not sent)', !!(await collected()) && (await standin()).collectionPosts === posts,
                `${(await standin()).collectionPosts - posts} post(s)`);
            await cleanEntries();
            await jf('oleksii', 'PUT', '/JellyfinMod/Trakt/Me/Options', { collectionKeep: false });
            const readd = async () => {
                mkdirSync(folder, { recursive: true });
                cpSync(join(source, episodeFile), file);
                writeFileSync(join(folder, 'movie.nfo'), '<?xml version="1.0" encoding="utf-8"?><movie><title>JellyfinMod P14 Movie</title><year>2026</year><imdbid>tt9914001</imdbid><tmdbid>9914001</tmdbid></movie>');
                await scan();
                await until('the fixture back', async () => (await fixture())?.LocationType === 'FileSystem', 60000, 2000);
                await sleep(12000);
            };
            // p14.f1 (item 8): keep off, but the title's library switched off: its removal goes nowhere (decided by the libraries it was
            // in when it was removed, not read again from the removed title).
            const movies = fx.libraries.find(library => library.name === 'Movies');
            await jf('oleksii', 'PUT', '/JellyfinMod/Trakt/Me/Options', { excludedLibraries: [movies.id] });
            await readd();
            posts = (await standin()).collectionPosts;
            await removeItem();
            rmSync(folder, { recursive: true, force: true });
            verify('t4collection', 'keep off, its library switched off: a removed title stays in the collection', !!(await collected()) && (await standin()).collectionPosts === posts,
                `${(await standin()).collectionPosts - posts} post(s)`);
            await cleanEntries();
            await jf('oleksii', 'PUT', '/JellyfinMod/Trakt/Me/Options', { excludedLibraries: [] });
            await readd();
            await removeItem();
            rmSync(folder, { recursive: true, force: true });
            await until('the removal', async () => !(await collected()), 60000, 1000);
            verify('t4collection', 'keep off: a removed title is removed from the collection', true);
        } finally {
            await removeItem().catch(() => undefined);
            rmSync(folder, { recursive: true, force: true });
            await cleanEntries().catch(() => undefined);
            await sleep(3000);
            await jf('oleksii', 'PUT', '/JellyfinMod/Trakt/Me/Options', { collection: false, collectionKeep: true, excludedLibraries: [] });
            verify('t4collection', 'no JellyfinMod P14 fixture is left in the library', !(await fixture()));
        }
    },

    // p14.f1 (item 1), p14.f2: with "Send file details" on, the sync sends a title the collection holds with other file details, and
    // only that title (the episodes are listed under their show's seasons, so they are compared too), with Trakt's own collected_at;
    // once Trakt holds them it sends nothing; with it off, other details send nothing; an HDR and a 3D Trakt holds that the file
    // does not have count as other details.
    async t4details() {
        const sentPosts = (state, from) => state.requests.slice(from).filter(entry => entry.route === '/sync/collection').map(entry => entry.sent ?? []);
        const row = state => state.collection.movies.find(entry => entry.movie?.ids?.imdb === fx.movie.ProviderIds.Imdb);
        const stale = async (change = { resolution: 'sd_480p' }) => {
            const state = await standin();
            const movies = state.collection.movies.map(entry => (entry.movie?.ids?.imdb === fx.movie.ProviderIds.Imdb ? { ...entry, metadata: { ...entry.metadata, ...change } } : entry));
            await control('/collection', { movies, shows: state.collection.shows });
        };
        try {
            await control('/reset', {});
            await loadFixtures();
            await jf('oleksii', 'PUT', '/JellyfinMod/Trakt/Me/Options', { collection: true, collectionKeep: true, collectionDetails: true });
            await syncNow();
            verify('t4details', 'the first sync fills the collection with file details', row(await standin())?.metadata?.resolution === 'hd_1080p', JSON.stringify(row(await standin())?.metadata ?? null));
            // Trakt's copy goes stale while JellyfinMod is not running (the real case: a file replaced while the collection was off, or
            // an update that failed); within one run a title whose details were already sent is not sent again for them.
            const collectedAt = row(await standin())?.collected_at;
            verify('t4details', 'the episodes are in the collection under their show\'s seasons', (await standin()).collection.shows.some(show => show.seasons?.some(season => season.episodes?.length > 0)));
            await stale();
            await restartEnv();
            let from = (await standin()).requests.length;
            await syncNow();
            const posts = sentPosts(await standin(), from);
            verify('t4details', 'the sync sends the title with other details on Trakt, and only it', posts.length === 1 && posts[0].join(',') === `movie ${fx.movie.ProviderIds.Imdb}`
                && row(await standin())?.metadata?.resolution === 'hd_1080p', JSON.stringify(posts));
            verify('t4details', 'the repair keeps Trakt\'s collected_at', row(await standin())?.collected_at === collectedAt, `${collectedAt} / ${row(await standin())?.collected_at}`);
            from = (await standin()).requests.length;
            await syncNow();
            verify('t4details', 'once Trakt holds them, the next sync sends nothing', sentPosts(await standin(), from).length === 0, JSON.stringify(sentPosts(await standin(), from)));
            const own = row(await standin())?.metadata ?? {};
            await jf('oleksii', 'PUT', '/JellyfinMod/Trakt/Me/Options', { collectionDetails: false });
            await stale();
            from = (await standin()).requests.length;
            await syncNow();
            verify('t4details', '"Send file details" off: other details send nothing', sentPosts(await standin(), from).length === 0, JSON.stringify(sentPosts(await standin(), from)));
            // An HDR and a 3D on Trakt the file does not have (or another HDR than the file's).
            await jf('oleksii', 'PUT', '/JellyfinMod/Trakt/Me/Options', { collectionDetails: true });
            await stale({ resolution: own.resolution, hdr: own.hdr === 'hlg' ? 'hdr10' : 'hlg', '3d': !own['3d'] });
            await restartEnv();
            from = (await standin()).requests.length;
            await syncNow();
            const repaired = row(await standin())?.metadata ?? {};
            verify('t4details', 'an HDR and a 3D the file does not have are sent again', sentPosts(await standin(), from).length === 1 && (repaired.hdr ?? null) === (own.hdr ?? null)
                && !!repaired['3d'] === !!own['3d'], `${JSON.stringify(sentPosts(await standin(), from))} ${JSON.stringify(repaired)}`);
        } finally {
            await jf('oleksii', 'PUT', '/JellyfinMod/Trakt/Me/Options', { collection: false, collectionKeep: true, collectionDetails: true });
        }
    },

    // A library switched off: nothing of it is sent, imported or scrobbled.
    async t4libraries() {
        await control('/reset', {});
        await loadFixtures();
        const shows = fx.libraries.find(library => library.name === 'Shows');
        await jf('oleksii', 'PUT', '/JellyfinMod/Trakt/Me/Options', { excludedLibraries: [shows.id] });
        const from = (await standin()).scrobbles.length;
        await play(fx.e1);
        await sleep(4000);
        verify('t4libraries', 'a title of a switched-off library is not scrobbled', scrobblesOf(await standin(), fx.e1, from).length === 0);
        await control('/plays', { plays: [{ season: fx.e2.ParentIndexNumber, number: fx.e2.IndexNumber, watched_at: '2026-09-03T20:00:00Z' }] });
        await syncNow();
        verify('t4libraries', 'nor imported from Trakt, nor sent by the sync', !(await userData(fx.e2)).Played && (await plays(fx.e1)).length === 0);
        await jf('oleksii', 'PUT', '/JellyfinMod/Trakt/Me/Options', { excludedLibraries: [] });
        for (const item of [fx.e1, fx.e2]) await unplay(item);
    },

    // The detail page's external links include Trakt with the stock link shapes.
    async t4links() {
        const urls = async item => (await jf('oleksii', 'GET', `/Users/${sessions.oleksii.id}/Items/${item.Id}`)).ExternalUrls ?? [];
        const trakt = list => list.filter(link => link.Name === 'Trakt').map(link => link.Url);
        const movie = trakt(await urls(fx.movie));
        const series = trakt(await urls(fx.series));
        const episode = trakt(await urls(fx.e1));
        verify('t4links', 'a movie links to trakt.tv/movies/<imdb>', movie.length === 1 && movie[0] === `https://trakt.tv/movies/${fx.movie.ProviderIds.Imdb}`, movie.join(','));
        verify('t4links', 'a show links to trakt.tv/shows/<imdb>', series.length === 1 && series[0] === `https://trakt.tv/shows/${fx.series.ProviderIds.Imdb}`, series.join(','));
        verify('t4links', 'an episode links to its show\'s season and episode', episode.length === 1 && episode[0] === `https://trakt.tv/shows/${fx.series.ProviderIds.Imdb}/seasons/${fx.e1.ParentIndexNumber}/episodes/${fx.e1.IndexNumber}`, episode.join(','));
    },

    // Detailed logs: request bodies at Debug, never a token.
    async t4logs() {
        await jf('oleksii', 'PUT', '/JellyfinMod/Trakt/Me/Options', { detailedLogs: true });
        await control('/forget', { season: fx.e1.ParentIndexNumber, number: fx.e1.IndexNumber });
        await markPlayed(fx.e1);
        await sleep(8000);
        await syncNow();
        const log = inContainer('sh', '-c', 'tail -c 3000000 "$(ls -t /config/log/log_*.log | head -1)"');
        verify('t4logs', 'request bodies are written at Debug', /\[DBG\].*TraktClient: Trakt "POST" "\/sync\/history": "\{/.test(log) && /Trakt answered 200 to "GET" "\/sync\/watched\/shows/.test(log));
        verify('t4logs', 'no token in the log', !(await containsSecret(log)));
        await jf('oleksii', 'PUT', '/JellyfinMod/Trakt/Me/Options', { detailedLogs: false });
        await unplay(fx.e1);
    },


    // The other settings obeyed: the two masters, scrobbling off, the import's watched and resume-point switches.
    async t5options() {
        await control('/reset', {});
        await loadFixtures();
        for (const item of [fx.movie, fx.e1, fx.e2]) await unplay(item);
        await sleep(6000);
        // Send my watches off: no scrobble, no mark, no export.
        await jf('oleksii', 'PUT', '/JellyfinMod/Trakt/Me/Options', { sendWatches: false });
        await play(fx.e1);
        await markPlayed(fx.movie);
        await sleep(7000);
        await syncNow();
        const quiet = await standin();
        verify('t5options', '"Send my watches to Trakt" off: no scrobble, no mark, nothing in the sync', quiet.scrobbles.length === 0 && (quiet.counters['/sync/history'] ?? 0) === 0);
        await jf('oleksii', 'PUT', '/JellyfinMod/Trakt/Me/Options', { sendWatches: true });
        for (const item of [fx.movie, fx.e1]) await unplay(item);
        await sleep(6000);
        // Scrobbling off: a play to the end is not scrobbled; it waits and the sync sends it.
        await jf('oleksii', 'PUT', '/JellyfinMod/Trakt/Me/Options', { scrobble: false });
        await play(fx.e1);
        await until('the title waiting', async () => (await activityOf(fx.e1)) === 'waiting', 20000, 1000);
        verify('t5options', '"Show what I am watching" off: no scrobble; the watch waits for the sync', (await standin()).scrobbles.length === 0);
        await until('the sync sends it', async () => (await plays(fx.e1)).length === 1, 150000, 3000);
        verify('t5options', 'the sync after the quiet time sent it', true);
        await jf('oleksii', 'PUT', '/JellyfinMod/Trakt/Me/Options', { scrobble: true });
        // The import's switches: watched marks off, resume points off, then the master off.
        await unplay(fx.e1);
        await sleep(6000);
        await control('/plays', { plays: [{ season: fx.e2.ParentIndexNumber, number: fx.e2.IndexNumber, watched_at: '2026-09-05T20:00:00Z' }] });
        await control('/playback', { items: [{ type: 'movie', progress: 25, paused_at: new Date(Date.now() - 60000).toISOString(), movie: { title: fx.movie.Name, ids: { imdb: fx.movie.ProviderIds.Imdb } } }] });
        await jf('oleksii', 'PUT', '/JellyfinMod/Trakt/Me/Options', { importWatched: false, importProgress: false, sendMissing: false });
        await syncNow();
        verify('t5options', 'watched marks and resume points off: nothing comes in', !(await userData(fx.e2)).Played && (await userData(fx.movie)).PlaybackPositionTicks === 0);
        await jf('oleksii', 'PUT', '/JellyfinMod/Trakt/Me/Options', { importWatched: true, importProgress: true, bringWatches: false });
        await syncNow();
        verify('t5options', '"Bring my watches from Trakt" off: nothing comes in', !(await userData(fx.e2)).Played && (await userData(fx.movie)).PlaybackPositionTicks === 0);
        await jf('oleksii', 'PUT', '/JellyfinMod/Trakt/Me/Options', { bringWatches: true });
        await syncNow();
        verify('t5options', 'back on: the watch and the resume point come in', (await userData(fx.e2)).Played && (await userData(fx.movie)).PlaybackPositionTicks > 0);
        await jf('oleksii', 'PUT', '/JellyfinMod/Trakt/Me/Options', { sendMissing: true });
        for (const item of [fx.movie, fx.e1, fx.e2]) await unplay(item);
        await call('oleksii', 'POST', `/Users/${sessions.oleksii.id}/Items/${fx.movie.Id}/UserData`, { PlaybackPositionTicks: 0 });
    },

    // The user menu's Trakt page for a person who is not an administrator; the Home notice per person.
    async t5people() {
        await signIn('papa');
        await call('papa', 'DELETE', '/JellyfinMod/Trakt/Me');
        let page = await openSettings({ who: 'papa', hash: '#/home' });
        await page.locator('[aria-controls="app-user-menu"]').first().click();
        await page.waitForSelector('#app-user-menu', { timeout: 10000 });
        const menu = await page.locator('#app-user-menu').innerText().catch(() => '');
        verify('t5people', 'the user menu of a person who is not an administrator has Trakt', /\bTrakt\b/.test(menu) && await page.locator('#app-user-menu a[href$="/catalog/trakt"]').count() === 1, menu.replace(/\n/g, ' | '));
        record('t5people', 'user menu screenshot', 'INFO', await shot(page, 't5-user-menu'));
        await page.close();
        page = await openSettings({ who: 'papa', hash: '#/catalog/trakt' });
        let text = await page.locator('#jfmodTraktPage').innerText();
        verify('t5people', 'the Trakt page: Connect Trakt, no stock-plugin row, no other people', /Not connected/.test(text) && await page.locator('[data-jfmod-trakt-connect]').isVisible() && !/Trakt plugin is/.test(text) && !/Other people/i.test(text));
        record('t5people', 'personal page screenshot', 'INFO', await shot(page, 't5-personal-not-connected'));
        await page.locator('[data-jfmod-trakt-connect]').click();
        await page.waitForSelector('[data-jfmod-trakt-code]', { timeout: 15000 });
        await control('/code', { outcome: 'approve', username: 'papa-trakt' });
        await page.waitForSelector('[data-jfmod-trakt-disconnect="papa"]', { timeout: 20000 });
        verify('t5people', 'papa connects his/her own account from the page', (await me('papa')).account?.traktUsername === 'papa-trakt');
        record('t5people', 'personal page linked screenshot', 'INFO', await shot(page, 't5-personal-linked'));
        await page.close();
        // Papa's sign-in is refused: his/her Home says so with Reconnect Trakt; oleksii's Home says nothing about papa (D193).
        await call('papa', 'DELETE', '/JellyfinMod/Trakt/Me');
        await control('/mode', { tokenSeconds: 4 });
        await connectByApi('papa', 'papa-trakt');
        await sleep(4500);
        await control('/mode', { rejectRefresh: true });
        await me('papa');
        await until('papa reconnect', async () => (await me('papa')).account?.state === 'reconnect', 15000, 500);
        await control('/mode', { rejectRefresh: false, tokenSeconds: 7776000 });
        // Papa's own notifications row says so and opens his/her Trakt page; Home has no Trakt banner; oleksii gets no row about
        // papa (D193; a Home banner is only for an unusable Jellyfin, the user 2026-12-02).
        const traktRow = async who => (await jf(who, 'GET', '/JellyfinMod/Notifications')).items?.find(row => row.type === 'system' && /Trakt/.test(row.title));
        const papaRow = await until('papa\'s Trakt row', () => traktRow('papa'), 15000, 500);
        verify('t5people', 'papa\'s own row: Connect Trakt again, opening the personal page', papaRow.title === 'Connect Trakt again' && papaRow.href === '#/catalog/trakt', papaRow.title);
        page = await openSettings({ who: 'papa', hash: '#/home' });
        verify('t5people', 'papa\'s Home has no Trakt banner', await page.locator('[data-ds-notice="trakt"]').count() === 0);
        record('t5people', 'papa home screenshot', 'INFO', await shot(page, 't5-home-person'));
        await page.close();
        verify('t5people', 'papa is still in reconnect for the administrator\'s look', (await me('papa')).account?.state === 'reconnect' && (await me()).account?.state === 'linked');
        verify('t5people', 'the administrator gets no row about papa', !(await traktRow('oleksii')) || !/papa/i.test((await traktRow('oleksii')).detail));
        await call('papa', 'DELETE', '/JellyfinMod/Trakt/Me');
    },

    // Option A (user, 2026-12-08): with the stock Trakt plugin LOADED, JellyfinMod syncs the placeholders only, on the stock
    // plugin's sign-in borrowed read-only. A show added through JellyfinMod gets its placeholders marked from Trakt at once (no
    // Sync Now), the daily task brings later plays, a placeholder marked watched here sends one history add, and a real title gets
    // nothing from JellyfinMod (the stock plugin owns it). Named outside t2-t9 so the runner does not turn the stock plugin off.
    async stockPlaceholders() {
        const STEP = 'stockPlaceholders';
        const uid = sessions.oleksii.id;
        if ((await stockPlugin())?.Status !== 'Active' || (await me()).stockLoaded !== true) throw new Error('needs the stock Trakt plugin loaded');
        verify(STEP, 'the stock Trakt plugin is loaded', true);
        await modConfig(config => {
            config.TraktExportTestMinutes = 1;
        });
        await control('/reset', {});
        await control('/mode', { username: 'kxalex', tokenSeconds: 7776000 });
        await disconnectEveryone();
        // oleksii signs in to the stock plugin with its own device flow (the stand-in approves the code).
        await jf('oleksii', 'POST', `/Trakt/Users/${uid}/Authorize`);
        await control('/approve', { username: 'kxalex' });
        await until('the stock plugin signed in', async () => (await jf('oleksii', 'GET', `/Trakt/Users/${uid}/PollAuthorizationStatus`))?.isAuthorized === true, 60000, 2000);
        // JellyfinMod borrows a stock sign-in once per person at its start: forget the runner's own earlier Disconnect note.
        rmSync(join(envsBin, '..', 'pool', envName, 'config', 'data', 'jellyfinmod', 'trakt-borrowed.txt'), { force: true });
        await restartEnv();
        await until('the borrowed sign-in', async () => (await me()).account?.state === 'linked', 90000, 2000);
        verify(STEP, 'JellyfinMod borrowed the stock plugin\'s sign-in while it is loaded', (await me()).borrowed === true && (await me()).stockLoaded === true);
        const tokenCalls = async () => (await standin()).requests.filter(entry => entry.route.startsWith('/oauth/token')).length;
        const tokensAtStart = await tokenCalls();
        await loadFixtures();
        // A real movie Trakt has a play of: JellyfinMod must leave it to the stock plugin.
        await unplay(fx.movie);
        await control('/movies', { movies: [{ title: fx.movie.Name, year: fx.movie.ProductionYear, ids: { imdb: fx.movie.ProviderIds.Imdb, tmdb: Number(fx.movie.ProviderIds.Tmdb) }, watched_at: '2026-08-02T21:00:00Z' }] });
        // The show to add: the stand-in's account has watched S1E1 and S1E2 long ago.
        const shows = (await jf('oleksii', 'GET', '/Library/VirtualFolders')).find(folder => folder.CollectionType === 'tvshows');
        await control('/mode', { show: { title: 'Fawlty Towers', year: 1975, ids: { tmdb: 2207 } } });
        await control('/plays', { plays: [{ season: 1, number: 1, watched_at: '2026-08-01T20:00:00Z' }, { season: 1, number: 2, watched_at: '2026-08-01T20:40:00Z' }] });
        let entryId = null;
        try {
            const added = await jf('oleksii', 'POST', '/JellyfinMod/Entries', { mediaType: 'series', tmdbId: 2207, targetLibraryId: shows.ItemId });
            entryId = added.entry?.id ?? added.id;
            const series = await until('the added show\'s placeholders', async () => {
                const found = (await jf('oleksii', 'GET', `/Items?userId=${uid}&IncludeItemTypes=Series&Recursive=true&SearchTerm=Fawlty&Fields=Path`)).Items
                    .find(item => item.Path?.startsWith('jellyfinmod://'));
                if (!found) return null;
                const list = (await jf('oleksii', 'GET', `/Shows/${found.Id}/Episodes?userId=${uid}&Fields=Path`)).Items;
                return list.length >= 6 ? found : null;
            }, 120000, 2000);
            const episodes = async () => (await jf('oleksii', 'GET', `/Shows/${series.Id}/Episodes?userId=${uid}&Fields=Path,UserData`)).Items;
            const episode = async (season, number) => (await episodes()).find(item => item.ParentIndexNumber === season && item.IndexNumber === number);
            verify(STEP, 'adding the show made placeholder episodes', (await episodes()).every(item => item.Path?.startsWith('jellyfinmod://')), String((await episodes()).length));
            // Marked from Trakt right after the placeholders were made: no Sync Now (it is refused while the stock plugin is loaded).
            await until('S1E1 marked from Trakt', async () => (await episode(1, 1))?.UserData?.Played, 60000, 1000);
            const e11 = (await episode(1, 1)).UserData;
            verify(STEP, 'a placeholder of the new show is marked watched from Trakt at once, with Trakt\'s time', e11.Played && minuteOf(e11.LastPlayedDate) === '2026-08-01T20:00:00.000Z', `${e11.Played} ${e11.LastPlayedDate}`);
            verify(STEP, 'the other watched one too; one Trakt has no play of stays unwatched', (await episode(1, 2)).UserData.Played && !(await episode(1, 3)).UserData.Played);
            verify(STEP, 'a real title Trakt has a play of is left to the stock plugin (not marked here)', !(await userData(fx.movie)).Played);
            // The schedule: a later Trakt play reaches the placeholder through JellyfinMod's "Sync with Trakt" task.
            await control('/plays', { plays: [{ season: 1, number: 3, watched_at: '2026-08-03T20:00:00Z' }] });
            const task = (await jf('oleksii', 'GET', '/ScheduledTasks')).find(entry => entry.Key === 'JellyfinModTraktSync');
            await call('oleksii', 'POST', `/ScheduledTasks/Running/${task.Id}`);
            await until('S1E3 marked by the task', async () => (await episode(1, 3))?.UserData?.Played, 60000, 1000);
            verify(STEP, 'the scheduled task brings a later Trakt play to a placeholder', (await episode(1, 3)).UserData.Played);
            // Here to Trakt: a placeholder marked watched (a cinema visit) sends one history add.
            const s21 = await episode(2, 1);
            const addsOf = async sentLabel => (await standin()).requests.filter(entry => entry.route === '/sync/history' && (entry.sent ?? []).includes(sentLabel)).length;
            await markPlayed(s21);
            await until('the placeholder\'s history add', async () => (await plays(s21)).length === 1, 20000, 500);
            await sleep(6000);
            verify(STEP, 'a placeholder marked watched here sends exactly one history add', (await plays(s21)).length === 1 && await addsOf('Fawlty Towers S2E1') === 1,
                `${(await plays(s21)).length} play(s), ${await addsOf('Fawlty Towers S2E1')} add(s)`);
            // A real title marked watched: JellyfinMod sends nothing (no Activity row of its own); the stock plugin may send it once.
            const movieLabel = `movie ${fx.movie.ProviderIds.Imdb}`;
            await markPlayed(fx.movie);
            await sleep(8000);
            verify(STEP, 'a real title marked watched gets nothing from JellyfinMod', !(await activityOf(fx.movie, 'to')) && await addsOf(movieLabel) <= 1,
                `${await activityOf(fx.movie, 'to')} / ${await addsOf(movieLabel)} add(s)`);
            // Never an unwatched state: with both removal options on, unmarking the placeholder and a sync send no removal.
            await jf('oleksii', 'PUT', '/JellyfinMod/Trakt/Me/Options', { markUnwatched: true, removeUnwatched: true });
            await unplay(s21);
            await sleep(7000);
            await call('oleksii', 'POST', `/ScheduledTasks/Running/${task.Id}`);
            await sleep(8000);
            verify(STEP, 'no removal reaches Trakt, even with both removal options on', (await standin()).removals === 0 && (await plays(s21)).length === 1,
                `${(await standin()).removals} removal(s)`);
            verify(STEP, 'no sign-in was renewed (the stock plugin\'s pair stays its own)', await tokenCalls() === tokensAtStart, `${await tokenCalls() - tokensAtStart} token call(s)`);
        } finally {
            await jf('oleksii', 'PUT', '/JellyfinMod/Trakt/Me/Options', { markUnwatched: false, removeUnwatched: false }).catch(() => undefined);
            await unplay(fx.movie);
            if (entryId) await call('oleksii', 'DELETE', `/JellyfinMod/Entries/${entryId}`);
            await disconnectEveryone();
        }
    },

    // Back to the baseline: the stock plugin on again (as found), nobody connected.
    async t1restore() {
        await disconnectEveryone();
        if (fx.movie) for (const item of [fx.movie, fx.e1, fx.e2, fx.placeholder].filter(Boolean)) await unplay(item);
        await modConfig(config => { config.TraktExportTestMinutes = 0; });
        const plugin = await stockPlugin();
        if (plugin && plugin.Status !== 'Active') {
            await jf('oleksii', 'POST', `/Plugins/${plugin.Id}/${plugin.Version}/Enable`);
            await restartEnv();
        }
        verify('t1restore', 'the stock Trakt plugin is active again', (await stockPlugin())?.Status === 'Active' || !plugin, (await stockPlugin())?.Status);
        const left = [];
        for (const who of PEOPLE) if ((await me(who)).account) left.push(who);
        verify('t1restore', 'nobody is connected', left.length === 0, left.join(','));
        await control('/reset', {});
    }
};

const FIRST_LOOK = process.env.P14_FIRST_LOOK === '1';
const order = process.argv.slice(2).length ? process.argv.slice(2) : (FIRST_LOOK ? ['t1shots'] : Object.keys(steps));
// A step after stockOff needs what stockOff sets up even when run on its own: the stock plugin off (JellyfinMod renews no
// sign-in while it is loaded), the test pace, oleksii connected and the fixtures.
const firstLater = order.findIndex(step => /^t[2-9]/.test(step));
if (!order.includes('stockOff') && firstLater >= 0) order.splice(firstLater, 0, 'stockOff');
await signIn('oleksii');
try {
    for (const step of order) {
        try {
            await steps[step]();
        } catch (error) {
            record(step, 'step ran to the end', 'FAIL', error.message);
        }
    }
} finally {
    if (FIRST_LOOK) {
        // The first look leaves the environment as it was found: nobody connected.
        await disconnectEveryone().catch(() => undefined);
    }
    await browser?.close();
}
const failed = results.filter(result => result.verdict === 'FAIL');
writeFileSync(join(out, 'results.json'), JSON.stringify(results, null, 2));
console.log(`\n${results.filter(result => result.verdict === 'PASS').length} passed, ${failed.length} failed (${envName})`);
process.exitCode = failed.length ? 1 : 0;
