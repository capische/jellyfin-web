/* eslint-disable compat/compat, sonarjs/cognitive-complexity, no-console -- a Node test runner, not shipped code */
// Phase 14 live runner: JellyfinMod's own Trakt client against the Trakt stand-in (standins/trakt-export.mjs) in a local
// environment started with JFMOD_TRAKT=1, through the real Jellyfin HTTP host, authentication, the plugin's SQLite and the
// built web in Chromium. The real Trakt is never reached (trakt-export-env.mjs proves api.trakt.tv is the stand-in first).
//
//   P13_ENV=delta P13_OWNER="Phase 14 Trakt" P14_OUT=<folder> node trakt-native.mjs [step...]
//
// Steps (default: all of T1 in order): t1shots t1outcomes t1secrets t1people t1stock t1refresh t1disconnect t1restore.
// Each step leaves what the next needs; t1restore puts the stock Trakt plugin back on and disconnects every account.
// P14_FIRST_LOOK=1 runs only the screenshots (states a, b, c) and leaves the stock plugin and accounts as they were found.
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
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
async function disconnectEveryone() {
    for (const person of await jf('oleksii', 'GET', '/JellyfinMod/Trakt/Accounts')) {
        await call('oleksii', 'DELETE', `/JellyfinMod/Trakt/Accounts/${person.userId}`);
    }
    await call('oleksii', 'DELETE', '/JellyfinMod/Trakt/Me/Connect');
}

// ---- the browser (desktop Chromium, dark theme as the user's account has it)
let browser = null;
const responses = [];
async function openSettings(viewport = { width: 1440, height: 1000 }) {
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
        await field.fill('oleksii');
        await page.waitForTimeout(1200);
        await field.fill('oleksii');
        await page.locator('button:visible').filter({ hasText: 'Sign In' }).first().click();
        await page.waitForFunction(() => location.hash.startsWith('#/home'), undefined, { timeout: 30000 });
    }
    await page.evaluate(() => { location.hash = '#/catalog/settings?section=trakt'; });
    await page.waitForSelector('.jfmod-check-section[data-section="trakt"]', { timeout: 30000 });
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

        // A second person, so c shows the other-people list (as the mockup's anna).
        await signIn('papa');
        const before = Date.now();
        await control('/code', { userCode: issued, outcome: 'approve', username: 'kxalex' });
        await page.waitForSelector('.jfmod-traktUser [data-jfmod-trakt-disconnect="oleksii"]', { timeout: 15000 });
        verify('t1shots', 'c: linked within one poll after approval', Date.now() - before < 6000, `${Date.now() - before} ms`);
        await connectByApi('papa', 'papa-trakt');
        await page.close();
        page = await openSettings();
        await page.waitForSelector('[data-jfmod-trakt-person="papa"]', { timeout: 30000 });
        await page.locator('[data-jfmod-trakt="advanced"] .jfmod-activityToggle').click();
        await page.waitForSelector('.jfmod-traktAdvanced', { timeout: 5000 });
        text = await sectionText(page);
        verify('t1shots', 'c: the bar shows the Trakt username and avatar', /oleksii · kxalex on Trakt/.test(text)
            && await page.locator('.jfmod-traktAccount img.jfmod-traktAvatar').evaluate(img => img.complete && img.naturalWidth > 0));
        verify('t1shots', 'c: the switches on, Advanced open with its 13 settings, other people listed', await page.locator('[data-jfmod-trakt="sendWatches"] input').isChecked()
            && await page.locator('.jfmod-traktAdvanced .MuiSwitch-root').count() === 12 + (await me()).libraries.length && /papa · papa-trakt on Trakt/.test(text));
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
        const api = [await call('oleksii', 'GET', '/JellyfinMod/Trakt/Me'), await call('oleksii', 'GET', '/JellyfinMod/Trakt/Accounts'), await call('papa', 'GET', '/JellyfinMod/Trakt/Me')];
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

    // A non-administrator connects his/her own account and cannot read or change anyone else's.
    async t1people() {
        const papa = await signIn('papa');
        await ensureLinked('oleksii', 'kxalex');
        await ensureLinked('papa', 'papa-trakt');
        verify('t1people', 'papa is not an administrator', papa.admin === false);
        const mine = await me('papa');
        verify('t1people', 'papa sees his/her own account and no stock-plugin state', mine.account?.traktUsername === 'papa-trakt' && mine.stock == null && mine.viewerName === 'papa');
        const oleksiiId = sessions.oleksii.id;
        verify('t1people', 'papa cannot list accounts (403)', (await call('papa', 'GET', '/JellyfinMod/Trakt/Accounts')).status === 403);
        verify('t1people', 'papa cannot disconnect oleksii (403)', (await call('papa', 'DELETE', `/JellyfinMod/Trakt/Accounts/${oleksiiId}`)).status === 403);
        verify('t1people', 'papa cannot turn the stock plugin off (403)', (await call('papa', 'POST', '/JellyfinMod/Trakt/StockPlugin')).status === 403);
        verify('t1people', 'oleksii is still linked', (await me()).account?.state === 'linked');
        for (const path of ['/JellyfinMod/Trakt/Me', '/JellyfinMod/Trakt/Accounts']) {
            verify('t1people', `anonymous ${path} is 401`, (await call(null, 'GET', path)).status === 401);
        }
        verify('t1people', 'anonymous Connect is 401', (await call(null, 'POST', '/JellyfinMod/Trakt/Me/Connect')).status === 401);
        const list = await jf('oleksii', 'GET', '/JellyfinMod/Trakt/Accounts');
        verify('t1people', 'the administrator\'s list shows both', list.map(person => person.name).sort().join(',') === 'oleksii,papa', list.map(person => person.name).join(','));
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
        // While its assembly is loaded JellyfinMod reads no profile and renews nothing.
        await me();
        await sleep(1500);
        const sent = (await standin()).requests.slice(before).filter(entry => entry.client === 'jellyfinmod');
        verify('t1stock', 'nothing reached the stand-in from JellyfinMod while the plugin is loaded', sent.length === 0, sent.map(entry => entry.route).join(','));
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
        verify('t1stock', 'its scheduled tasks are gone', !tasks.some(task => /trakt/i.test(task.Key ?? '') || /trakt\.tv/i.test(task.Name ?? '')), tasks.filter(task => /trakt/i.test(task.Name)).map(task => task.Name).join(','));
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
        // An administrator disconnects someone else.
        await jf('oleksii', 'DELETE', `/JellyfinMod/Trakt/Accounts/${sessions.papa.id}`);
        verify('t1disconnect', 'the administrator disconnected papa', !(await me('papa')).account);
    },

    // Back to the baseline: the stock plugin on again (as found), nobody connected.
    async t1restore() {
        await disconnectEveryone();
        const plugin = await stockPlugin();
        if (plugin && plugin.Status !== 'Active') {
            await jf('oleksii', 'POST', `/Plugins/${plugin.Id}/${plugin.Version}/Enable`);
            await restartEnv();
        }
        verify('t1restore', 'the stock Trakt plugin is active again', (await stockPlugin())?.Status === 'Active' || !plugin, (await stockPlugin())?.Status);
        verify('t1restore', 'nobody is connected', (await jf('oleksii', 'GET', '/JellyfinMod/Trakt/Accounts')).length === 0);
        await control('/reset', {});
    }
};

const FIRST_LOOK = process.env.P14_FIRST_LOOK === '1';
const order = process.argv.slice(2).length ? process.argv.slice(2) : (FIRST_LOOK ? ['t1shots'] : Object.keys(steps));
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
