/* eslint-disable compat/compat, sonarjs/cognitive-complexity, no-await-in-loop, no-console -- a Node live runner, not shipped code */
// Phase 14 layout matrix: Settings › Trakt in its three states — (a) not connected, (b) the code on the page, (c) connected with
// Advanced open and another person listed — on computer, phone 390 px, TV 1920×1080 and TV 1280×720 (D-pad, Enter), dark and
// light, in Playwright's Chromium or Google Chrome (P14_BROWSER=chrome). Each page is audited: no sideways scroll, readable
// text (4.5:1; the rows dimmed on purpose while nothing is connected are left out), buttons the settings area's size (as Save, 34 px or more); the TV leaves
// out Open trakt.tv/activate and Copy and shows the code large, and its remote reaches Connect, the code's Cancel, the
// switches, Advanced and Disconnect. The states are set through the plugin's API and the Trakt stand-in; nothing reaches Trakt.
//
//   P13_ENV=delta P13_OWNER="Phase 14 Trakt" P14_OUT=<dir> [P14_BROWSER=chrome] [P14_LAYOUTS=tv1080,tv720] node trakt-native-matrix.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { verifiedEnv } from './trakt-export-env.mjs';

const { name: envName, origin, controlUrl } = await verifiedEnv();
const tier = process.env.P14_BROWSER ?? 'chromium';
const out = join(process.env.P14_OUT ?? 'p14-out', `${envName}-${tier}`);
mkdirSync(out, { recursive: true });
const LAYOUTS = {
    computer: { viewport: { width: 1440, height: 900 } },
    phone: {
        viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
        userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36'
    },
    tv1080: { viewport: { width: 1920, height: 1080 }, tv: true },
    tv720: { viewport: { width: 1280, height: 720 }, tv: true }
};
const only = process.env.P14_LAYOUTS?.split(',').map(name => name.trim()).filter(Boolean);
const RUNS = Object.keys(LAYOUTS).flatMap(layout => ['dark', 'light'].map(theme => [layout, theme])).filter(([layout]) => !only?.length || only.includes(layout));

const results = [];
const verify = (where, check, ok, detail = '') => {
    results.push({ where, check, verdict: ok ? 'PASS' : 'FAIL', detail });
    console.log(`${ok ? 'PASS' : 'FAIL'} [${envName}/${tier}/${where}] ${check}${detail ? ' :: ' + detail : ''}`);
};
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
async function until(label, check, timeout = 30000, every = 500) {
    const start = Date.now();
    for (;;) {
        const value = await check();
        if (value) return value;
        if (Date.now() - start > timeout) throw new Error(`timed out waiting for ${label}`);
        await sleep(every);
    }
}

const sessions = {};
const header = who => `MediaBrowser Client="JellyfinMod P14", Device="p14m-${who}", DeviceId="p14m-${who}", Version="1"${sessions[who] ? `, Token="${sessions[who]}"` : ''}`;
async function call(who, method, path, body) {
    const response = await fetch(origin + path, { method, headers: { 'Content-Type': 'application/json', Authorization: header(who) }, body: body === undefined ? undefined : JSON.stringify(body) });
    const text = await response.text();
    return { status: response.status, json: text && response.headers.get('content-type')?.includes('json') ? JSON.parse(text) : null };
}
async function signIn(who) {
    delete sessions[who];
    sessions[who] = (await call(who, 'POST', '/Users/AuthenticateByName', { Username: who, Pw: '' })).json.AccessToken;
}
const control = async (path, body) => (await fetch(controlUrl + path, { method: body === undefined ? 'GET' : 'POST', headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) })).json();
const me = async who => (await call(who, 'GET', '/JellyfinMod/Trakt/Me')).json;
async function connect(who, username) {
    await call(who, 'POST', '/JellyfinMod/Trakt/Me/Connect');
    await control('/code', { outcome: 'approve', username });
    await until(`${who} linked`, async () => (await me(who)).account?.state === 'linked');
}
const disconnect = who => call(who, 'DELETE', '/JellyfinMod/Trakt/Me');

async function open(browser, layout, theme) {
    const { tv, ...options } = LAYOUTS[layout];
    const context = await browser.newContext(options);
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(String(error.message).split('\n')[0]));
    await page.goto(origin + '/web/', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => !!window.ApiClient, undefined, { timeout: 30000 });
    if (tv) {
        await page.evaluate(() => localStorage.setItem('layout', 'tv'));
        await page.reload({ waitUntil: 'domcontentloaded' });
        await page.waitForFunction(() => !!window.ApiClient, undefined, { timeout: 30000 });
    }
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
    await page.waitForTimeout(2000);
    if (theme !== 'dark') await page.evaluate(id => document.documentElement.setAttribute('data-theme', id), theme);
    await page.waitForTimeout(400);
    return { context, page, errors };
}

/** No sideways scroll, the weakest readable text, the smallest button. */
const audit = page => page.evaluate(() => {
    const section = document.querySelector('.jfmod-check-section[data-section="trakt"]');
    const rgb = value => (value.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number);
    const alpha = value => { const parts = value.match(/[\d.]+/g) ?? []; return parts.length > 3 ? Number(parts[3]) : 1; };
    const lum = ([r, g, b]) => [r, g, b].map(c => c / 255).map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
    const backgroundOf = element => {
        const layers = [];
        for (let node = element; node; node = node.parentElement) {
            const colour = getComputedStyle(node).backgroundColor;
            if (colour === 'transparent' || alpha(colour) === 0) continue;
            layers.push(colour);
            if (alpha(colour) >= 1) break;
        }
        let base = layers.length && alpha(layers.at(-1)) >= 1 ? rgb(layers.pop()) : [16, 16, 16];
        for (const layer of layers.reverse()) {
            const a = alpha(layer);
            base = rgb(layer).map((c, i) => (c * a) + (base[i] * (1 - a)));
        }
        return base;
    };
    const ratio = element => {
        const a = lum(rgb(getComputedStyle(element).color));
        const b = lum(backgroundOf(element));
        return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    };
    const texts = [...section.querySelectorAll('h2, strong, .jfmod-sub, .fieldDescription, .jfmod-notice-text, .MuiFormControlLabel-label, .jfmod-traktHandle, .jfmod-traktCodeText, .jfmod-advBand, .jfmod-careful, .jfmod-slow, .jfmod-peopleHead, .jfmod-activityTitle, .jfmod-activityCount')]
        .filter(node => node.offsetParent && !node.closest('.jfmod-traktOff'));
    const buttons = [...section.querySelectorAll('button, a.MuiButton-root')].filter(node => node.offsetParent && !node.closest('.jfmod-check-secfoot') &&
        !node.classList.contains('jfmod-activityToggle'));
    const weakest = texts.map(node => ({ node, value: ratio(node) })).sort((a, b) => a.value - b.value)[0];
    const smallest = buttons.map(node => ({ text: node.getAttribute('aria-label') || node.textContent.trim(), height: node.getBoundingClientRect().height })).sort((a, b) => a.height - b.height)[0];
    return {
        overflow: document.scrollingElement.scrollWidth - window.innerWidth,
        weakest: weakest?.value ?? 21,
        weakestText: weakest ? `${weakest.node.className || weakest.node.tagName} "${weakest.node.textContent.trim().slice(0, 40)}" ${weakest.value.toFixed(2)}` : '',
        smallest: smallest ? Math.round(smallest.height) : 99,
        smallestText: smallest ? `${smallest.text} ${Math.round(smallest.height)} px` : '',
        code: (() => { const code = section.querySelector('.jfmod-traktCodeText'); return code ? parseFloat(getComputedStyle(code).fontSize) : 0; })()
    };
});

async function check(page, where, state) {
    const result = await audit(page);
    verify(where, `${state}: no sideways scroll`, result.overflow <= 0, `${result.overflow} px`);
    verify(where, `${state}: text 4.5:1 or better`, result.weakest >= 4.5, result.weakestText);
    // The settings area's buttons are all sized like Save (buttons-and-row-actions.md): 34.8 px at its 13 px type; round icons 40 px.
    verify(where, `${state}: buttons the settings size (34 px or more)`, result.smallest >= 34, result.smallestText);
    return result;
}

/** The TV remote: ArrowDown from the section's heading reaches the element, within a number of presses. */
async function reachByDown(page, selector, presses = 25) {
    await page.evaluate(() => document.querySelector('.jfmod-check-section[data-section="trakt"] h2')?.focus());
    for (let index = 0; index < presses; index++) {
        if (await page.evaluate(target => !!document.activeElement?.closest(target) || document.activeElement?.matches(target), selector)) return true;
        await page.keyboard.press('ArrowDown');
        await page.waitForTimeout(150);
    }
    return page.evaluate(target => !!document.activeElement?.closest(target) || document.activeElement?.matches(target), selector);
}

const browser = await chromium.launch(tier === 'chrome' ? { headless: true, channel: 'chrome' } : { headless: true });
await signIn('oleksii');
await signIn('papa');
try {
    for (const [layout, theme] of RUNS) {
        const where = `${layout}-${theme}`;
        const tv = !!LAYOUTS[layout].tv;
        await disconnect('oleksii');
        await disconnect('papa');
        await control('/reset', {});
        await control('/mode', { username: 'kxalex', tokenSeconds: 7776000 });
        const { context, page, errors } = await open(browser, layout, theme);
        try {
            // (a) Not connected.
            await check(page, where, 'a');
            await page.screenshot({ path: join(out, `${where}-a.png`), fullPage: true });
            if (tv) verify(where, 'a: the remote reaches Connect Trakt', await reachByDown(page, '[data-jfmod-trakt-connect]'));
            // (b) The code.
            if (tv) {
                await page.evaluate(() => document.querySelector('[data-jfmod-trakt-connect]')?.focus());
                await page.keyboard.press('Enter');
            } else {
                await page.locator('[data-jfmod-trakt-connect]').click();
            }
            await page.waitForSelector('[data-jfmod-trakt-code]', { timeout: 15000 });
            const b = await check(page, where, 'b');
            await page.screenshot({ path: join(out, `${where}-b.png`), fullPage: true });
            if (tv) {
                verify(where, 'b: no Open trakt.tv/activate and no Copy on the TV, the code large', await page.locator('[data-jfmod-trakt-open], [data-jfmod-trakt-copy]').count() === 0 && b.code >= 40, `${b.code} px`);
                verify(where, 'b: the remote reaches Cancel', await reachByDown(page, '[data-jfmod-trakt-cancel]'));
            } else {
                verify(where, 'b: Open trakt.tv/activate and Copy are there', await page.locator('[data-jfmod-trakt-open]').isVisible() && await page.locator('[data-jfmod-trakt-copy]').isVisible());
            }
            // (c) Connected, Advanced open, another person listed.
            await control('/code', { outcome: 'approve', username: 'kxalex' });
            await page.waitForSelector('[data-jfmod-trakt-disconnect="oleksii"]', { timeout: 15000 });
            await connect('papa', 'papa-trakt');
            await page.reload({ waitUntil: 'domcontentloaded' });
            await page.waitForSelector('[data-jfmod-trakt-person="papa"]', { timeout: 30000 });
            if (theme !== 'dark') await page.evaluate(id => document.documentElement.setAttribute('data-theme', id), theme);
            if (tv) {
                verify(where, 'c: the remote reaches the first switch', await reachByDown(page, '[data-jfmod-trakt="sendWatches"]'));
                verify(where, 'c: the remote reaches Advanced', await reachByDown(page, '[data-jfmod-trakt="advanced"] .jfmod-activityToggle', 40));
                await page.keyboard.press('Enter');
            } else {
                await page.locator('[data-jfmod-trakt="advanced"] .jfmod-activityToggle').click();
            }
            await page.waitForSelector('.jfmod-traktAdvanced', { timeout: 5000 });
            await page.waitForTimeout(500);
            await check(page, where, 'c');
            await page.screenshot({ path: join(out, `${where}-c.png`), fullPage: true });
            if (tv) {
                await page.evaluate(() => document.querySelector('[data-jfmod-trakt-disconnect="oleksii"]')?.focus());
                verify(where, 'c: Disconnect takes the remote\'s focus', await page.evaluate(() => document.activeElement?.getAttribute('aria-label')) === 'Disconnect Trakt for oleksii');
            }
            verify(where, 'no page error', errors.length === 0, errors.join(' | '));
        } catch (error) {
            verify(where, 'the run went to its end', false, error.message.split('\n')[0]);
        } finally {
            await context.close();
        }
    }
} finally {
    await disconnect('oleksii');
    await disconnect('papa');
    await control('/reset', {});
    await browser.close();
}
const failed = results.filter(result => result.verdict === 'FAIL');
writeFileSync(join(out, 'results.json'), JSON.stringify(results, null, 2));
console.log(`\n${results.length - failed.length} passed, ${failed.length} failed (${envName}, ${tier})`);
process.exitCode = failed.length ? 1 : 0;
