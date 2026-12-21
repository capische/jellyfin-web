/* eslint-disable compat/compat, no-restricted-globals -- a Node acceptance runner, not shipped code */
/* global window, document, ApiClient, location, localStorage, performance, navigator */
// webOS engine smoke check (tv.m1): a short TV-layout pass of the built web app in the Chromium build that a webOS TV
// version ships, so a missing CSS or JS feature in that engine shows up here before it reaches the TV. It does not stand in
// for the TV: CPU, memory, hardware decoding and the Magic Remote are only on the device.
//
// Steps per engine: sign in as oleksii (empty password); Home renders in the TV layout; arrow keys move focus, Enter opens
// the focused card and Back returns; a movie and a series title page open and Back leaves them; playback starts, the
// controls show, the Subtitles menu opens and closes; the Queue page opens; and no uncaught errors. Screenshot per step,
// console errors, and the time to first paint and to the whole title page. Playback's user data is put back afterwards.
//
//   WEBOS_TOOLS     folder holding the engines (engines/<webos>/...) and their throw-away profiles
//   WEBOS_ENGINES   comma list of engine ids from ENGINES below (default: every engine whose binary is present)
//   JELLYFINMOD_URL local environment to test, loopback only (for example http://127.0.0.1:13096)
//   WEBOS_OUT       folder for report.md, report.json and screenshots (default: WEBOS_TOOLS/runs/<UTC time>)
//   WEBOS_HEADED=1  show the browser window
import { chromium } from 'playwright';
import { copyFileSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { join, resolve } from 'node:path';

// One row per webOS TV version: the engine LG lists on "Web API and Web Engine" (webostv.developer.lge.com), the build run
// for it, and LG's user agent for that version. The app reads "Web0S" and the Chrome major from the user agent
// (src/scripts/browser.js) and takes its webOS code paths from it, so the user agent belongs to the engine.
const ENGINES = [
    {
        id: '26',
        lg: 'Chromium 132 (132.0.6834.207)',
        build: 'Chrome for Testing 132.0.6834.159 mac-arm64 (newest published build of the 6834 branch)',
        binary: 'engines/26/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing',
        userAgent: 'Mozilla/5.0 (Web0S; Linux/SmartTV) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/132.0.6834.207 Safari/537.36 WebAppManager'
    },
    {
        // LG's simulator: its own window with the webOS TV user agent and PalmSystem/webOSSystem, but Electron 28.3.3, so the
        // engine underneath is Chromium 120 (webOS 25's), not 132. The runner writes a webOS app whose page opens the
        // environment's /web/, starts the simulator on it with a debugging port and drives that page.
        id: 'sim26',
        lg: 'webOS TV 26 Simulator 1.5.0 (LG): Electron 28.3.3, Chromium 120.0.6099.291 under a webOS 26 user agent',
        build: 'webOS_TV_26_Simulator_1.5.0_mac.zip (ARM64)',
        binary: 'sim/26/webOS_TV_26_Simulator_1.5.0/webOS_TV_26_Simulator_1.5.0.app/Contents/MacOS/webOS_TV_26_Simulator_1.5.0',
        icon: 'sim/26/webOS_TV_26_Simulator_1.5.0/webOS_TV_26_Simulator_1.5.0.app/Contents/Resources/resource/icon/icon.png',
        simulator: true
    }
];

const USER = 'oleksii';
const VIEWPORT = { width: 1920, height: 1080 };
// The webOS remote's Back arrives as keyCode 461 (src/scripts/keyboardNavigation.js maps it to 'Back').
const WEBOS_BACK = 461;
// Play on the title (detail) page: the redesign's button.play (a movie's also carries data-ds-command btnPlay, a series'
// does not), or the stock .btnPlay. Scoped to the detail page so Home's hero Play never counts. Cards are .cell or .card.
const TITLE_PLAY = '.itemDetailPage:not(.hide) button.play, .itemDetailPage:not(.hide) .detailPagePrimaryContainer .btnPlay:not(.hide)';
const CARD = '.cell, .card';
// Menus: the redesign's sheet (design/ActionSheet.tsx, data-ds-actionsheet) or a stock action sheet or dialog.
const DIALOG = '[data-ds-actionsheet], .actionSheet, [role=dialog]';
// RFC 6381 codec strings for the stream codecs Jellyfin reports, so the page's own canPlayType decides what this engine
// can decode. The webOS profile advertises the TV's hardware decoders (AC-3, E-AC-3, DTS); desktop Chromium has none of
// them, so a title with such audio fails here and plays on the TV. Playback is checked on a title the engine can decode.
const CODEC_MIME = {
    h264: 'video/mp4; codecs="avc1.640028"', hevc: 'video/mp4; codecs="hvc1.1.6.L120.90"', vp9: 'video/webm; codecs="vp9"', av1: 'video/mp4; codecs="av01.0.08M.08"',
    aac: 'audio/mp4; codecs="mp4a.40.2"', mp3: 'audio/mpeg', opus: 'audio/webm; codecs="opus"', flac: 'audio/flac', vorbis: 'audio/webm; codecs="vorbis"',
    ac3: 'audio/mp4; codecs="ac-3"', eac3: 'audio/mp4; codecs="ec-3"', dts: 'audio/mp4; codecs="dtsc"', truehd: 'audio/mp4; codecs="mlpa"'
};

const tools = process.env.WEBOS_TOOLS ? resolve(process.env.WEBOS_TOOLS) : null;
if (!tools || !existsSync(tools)) throw new Error('WEBOS_TOOLS must name the engines folder');
const origin = new URL(process.env.JELLYFINMOD_URL ?? (() => { throw new Error('JELLYFINMOD_URL is required'); })());
if (!['127.0.0.1', 'localhost'].includes(origin.hostname)) throw new Error('Runs only against a local environment (loopback)');
const outRoot = resolve(process.env.WEBOS_OUT ?? join(tools, 'runs', new Date().toISOString().replace(/[:.]/g, '-')));
const wanted = process.env.WEBOS_ENGINES?.split(',').map(id => id.trim());
const engines = ENGINES.filter(engine => (wanted ? wanted.includes(engine.id) : existsSync(join(tools, engine.binary))));
if (!engines.length) throw new Error('No engine to run: none of the requested engines is present under WEBOS_TOOLS');

const info = await fetch(new URL('/System/Info/Public', origin)).then(response => response.json());
if (!/^jellyfinmod-[a-z]+$/.test(info.ServerName ?? '')) throw new Error(`${origin.host} answers as "${info.ServerName}", not a local JellyfinMod environment`);

const until = async (check, timeout, label) => {
    const deadline = Date.now() + timeout;
    while (Date.now() < deadline) {
        const value = await check().catch(() => null);
        if (value) return value;
        await new Promise(done => setTimeout(done, 250));
    }
    throw new Error(`timed out after ${timeout / 1000}s waiting for ${label}`);
};
const noIds = text => String(text).replace(/[0-9a-f]{32}/g, '<id>');

/** Writes a webOS app that opens the environment, starts LG's simulator on it with a debugging port and attaches to its page. */
async function startSimulator(engine) {
    const app = join(tools, 'apps', engine.id);
    rmSync(app, { recursive: true, force: true });
    mkdirSync(app, { recursive: true });
    copyFileSync(join(tools, engine.icon), join(app, 'icon.png'));
    // disableBackHistoryAPI: the remote's Back reaches the page as keyCode 461, as in the Jellyfin webOS app.
    writeFileSync(join(app, 'appinfo.json'), JSON.stringify({ id: 'org.jellyfinmod.smoke', version: '1.0.0', vendor: 'JellyfinMod', type: 'web', main: 'index.html',
        title: 'JellyfinMod', icon: 'icon.png', largeIcon: 'icon.png', resolutionWidth: VIEWPORT.width, resolutionHeight: VIEWPORT.height, disableBackHistoryAPI: true }, null, 2));
    writeFileSync(join(app, 'index.html'), `<!DOCTYPE html><meta charset="utf-8"><body style="background:#101010"><script>location.replace(${JSON.stringify(new URL('/web/', origin).href)})</script>`);
    const port = await new Promise((done, fail) => { const server = createServer().listen(0, '127.0.0.1', () => { const { port } = server.address(); server.close(() => done(port)); }).on('error', fail); });
    // The simulator reads the app folder from its first argument and launch parameters from the second.
    const simulator = spawn(join(tools, engine.binary), [app, '{}', `--remote-debugging-port=${port}`], { stdio: 'ignore' });
    const endpoint = `http://127.0.0.1:${port}`;
    await until(() => fetch(`${endpoint}/json/version`).then(response => response.ok), 60000, 'the simulator to start');
    const attached = await chromium.connectOverCDP(endpoint);
    const page = await until(() => Promise.resolve(attached.contexts().flatMap(c => c.pages()).find(p => p.url().startsWith(origin.origin))), 60000, 'the app page in the simulator');
    return { simulator, attached, page };
}

async function runEngine(engine) {
    const out = join(outRoot, `webos-${engine.id}`);
    rmSync(out, { recursive: true, force: true });
    mkdirSync(out, { recursive: true });
    const profile = join(tools, 'profiles', engine.id);
    rmSync(profile, { recursive: true, force: true });

    const report = { engine: engine.id, lg: engine.lg, build: engine.build, server: `${info.ServerName} ${info.Version}`, steps: [], consoleErrors: [], pageErrors: [], timings: {} };
    let context, page, simulator = null, attached = null;
    if (engine.simulator) ({ simulator, attached, page } = await startSimulator(engine));
    else context = await chromium.launchPersistentContext(profile, {
        executablePath: join(tools, engine.binary),
        headless: process.env.WEBOS_HEADED !== '1',
        viewport: VIEWPORT,
        userAgent: engine.userAgent,
        serviceWorkers: 'block',
        args: ['--no-first-run', '--no-default-browser-check', '--disable-crash-reporter', '--autoplay-policy=no-user-gesture-required']
    });
    if (!page) page = context.pages()[0] ?? await context.newPage();
    context = page.context();
    let stepName = 'start';
    page.on('console', message => { if (message.type() === 'error') report.consoleErrors.push({ step: stepName, text: noIds(message.text()).slice(0, 400) }); });
    page.on('pageerror', error => report.pageErrors.push({ step: stepName, text: String(error.message).split('\n')[0].slice(0, 400) }));
    const cdp = await context.newCDPSession(page);
    report.browserVersion = (await cdp.send('Browser.getVersion').catch(() => ({}))).product ?? null;
    const back = async () => {
        for (const type of ['rawKeyDown', 'keyUp']) await cdp.send('Input.dispatchKeyEvent', { type, windowsVirtualKeyCode: WEBOS_BACK, nativeVirtualKeyCode: WEBOS_BACK, key: 'GoBack', code: 'GoBack' });
    };
    const step = async (name, body) => {
        stepName = name;
        const started = Date.now();
        const entry = { name, verdict: 'PASS' };
        const errorsBefore = report.pageErrors.length;
        try {
            const detail = await body();
            if (detail !== undefined) entry.detail = detail;
            if (detail?.skip) entry.verdict = 'SKIP';
        } catch (error) {
            entry.verdict = 'FAIL';
            entry.error = String(error?.message ?? error).split('\n')[0].slice(0, 400);
        }
        if (report.pageErrors.length > errorsBefore && entry.verdict !== 'FAIL') {
            entry.verdict = 'FAIL';
            entry.error = 'uncaught error: ' + report.pageErrors[errorsBefore].text;
        }
        entry.ms = Date.now() - started;
        entry.screenshot = `${String(report.steps.length + 1).padStart(2, '0')}-${name}.png`;
        await page.screenshot({ path: join(out, entry.screenshot) }).catch(() => { entry.screenshot = null; });
        report.steps.push(entry);
        console.log(`${entry.verdict} [webOS ${engine.id}] ${name}${entry.error ? ' :: ' + entry.error : ''}${entry.detail ? ' :: ' + JSON.stringify(entry.detail).slice(0, 300) : ''}`);
    };
    const signedIn = () => page.evaluate(() => { try { return !!ApiClient.getCurrentUserId(); } catch { return false; } });
    const api = (path, method = 'GET', body) => page.evaluate(async ({ path, method, body }) => {
        const response = await fetch(ApiClient.getUrl(path), { method, body: body && JSON.stringify(body),
            headers: { Authorization: `MediaBrowser Token="${ApiClient.accessToken()}"`, ...(body ? { 'Content-Type': 'application/json' } : {}) } });
        const text = await response.text();
        return response.ok ? (text ? JSON.parse(text) : {}) : { status: response.status };
    }, { path, method, body });
    const hash = () => page.evaluate(() => location.hash);
    const KEPT = { PlaybackPositionTicks: 0, Played: false, PlayCount: 0, LastPlayedDate: null };
    const differs = (a, b) => Object.keys(KEPT).some(key => a[key] !== b[key]);
    const userData = async () => {
        const answer = await api(`/Items?userId=${userId}&IncludeItemTypes=Movie,Episode&Recursive=true&LocationTypes=FileSystem&EnableUserData=true`);
        return answer.Items && Object.fromEntries(answer.Items.map(item => [item.Id, Object.fromEntries(Object.entries(KEPT).map(([key, empty]) => [key, item.UserData?.[key] ?? empty]))]));
    };
    const onHome = async () => (await hash()).startsWith('#/home');
    const playing = () => page.evaluate(() => !!document.querySelector('video'));
    const shown = selector => page.evaluate(selector => [...document.querySelectorAll(selector)].some(el => el.getBoundingClientRect().height > 0), selector);
    const titleReady = () => shown(TITLE_PLAY);
    // The whole title page: the Play button is drawn and every image in the viewport has finished loading.
    const titleComplete = () => page.evaluate(() => [...document.querySelectorAll('.page:not(.hide) img')]
        .filter(img => { const box = img.getBoundingClientRect(); return box.bottom > 0 && box.top < window.innerHeight && box.width > 0; })
        .every(img => img.complete));
    const openTitle = async id => {
        const started = Date.now();
        await page.evaluate(id => { location.hash = '#/details?id=' + id; }, id);
        await until(titleReady, 30000, 'the title page');
        const ready = Date.now() - started;
        await until(titleComplete, 30000, 'the title page images');
        return { readyMs: ready, completeMs: Date.now() - started };
    };
    // On the TV layout the first Back in the player brings up its controls and the next one leaves, so press Back until the
    // condition holds (at most three times) and say how many it took.
    const backUntil = async (condition, label) => {
        for (let presses = 1; presses <= 3; presses++) {
            await back();
            try { await until(condition, 5000, label); return presses; } catch { /* press again */ }
        }
        throw new Error(`three Back presses did not reach ${label}`);
    };
    const goHome = async () => {
        await page.evaluate(() => { location.hash = '#/home'; });
        await until(onHome, 10000, 'Home');
        await page.waitForTimeout(500);
    };

    let userId, movie, series, playable, before = null;
    try {
        await step('sign-in', async () => {
            await page.goto(new URL('/web/', origin).href, { waitUntil: 'domcontentloaded' });
            await until(() => page.evaluate(() => !!window.ApiClient), 30000, 'the app to load');
            await until(async () => await signedIn() || page.evaluate(() => /login|selectuser|selectserver/.test(location.hash)), 30000, 'the sign-in page');
            const paint = await page.evaluate(() => performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? null);
            report.timings.firstContentfulPaintMs = paint && Math.round(paint);
            if (!await signedIn()) {
                const field = page.locator('#txtManualName');
                if (!await field.isVisible().catch(() => false)) {
                    const manual = page.locator('.btnManual').first();
                    await manual.waitFor({ state: 'attached', timeout: 20000 }).catch(() => {});
                    if (await manual.count()) await manual.evaluate(node => node.click());
                    await field.waitFor({ state: 'visible', timeout: 15000 });
                }
                await field.fill(USER);
                await page.locator('#txtManualPassword').fill('');
                await page.locator('button:visible').filter({ hasText: 'Sign In' }).first().click();
                await until(signedIn, 30000, 'sign-in');
            }
            userId = await page.evaluate(() => ApiClient.getCurrentUserId());
            const detected = await page.evaluate(() => navigator.userAgent.includes('Web0S'));
            return { firstContentfulPaintMs: report.timings.firstContentfulPaintMs, webosUserAgent: detected };
        });
        if (!userId) throw new Error('not signed in; the later steps need a session');
        // Every title with a file, with the user data that playing it changes, so the run can put back what it changed.
        before = await userData();
        if (!before) throw new Error('could not read the user data to restore later, so nothing is played');

        await step('home', async () => {
            await page.evaluate(() => localStorage.setItem('layout', 'tv'));
            const started = Date.now();
            await page.reload({ waitUntil: 'domcontentloaded' });
            await until(signedIn, 30000, 'the session after reload');
            await page.evaluate(() => { if (!location.hash.startsWith('#/home')) location.hash = '#/home'; });
            await until(async () => await page.evaluate(() => document.documentElement.classList.contains('layout-tv')) && shown(`.page:not(.hide) :is(${CARD})`), 30000, 'Home cards in the TV layout');
            report.timings.homeMs = Date.now() - started;
            const paint = await page.evaluate(() => performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? null);
            report.timings.homeFirstContentfulPaintMs = paint && Math.round(paint);
            return { homeMs: report.timings.homeMs, firstContentfulPaintMs: report.timings.homeFirstContentfulPaintMs, cards: await page.evaluate(selector => document.querySelectorAll(`.page:not(.hide) :is(${selector})`).length, CARD) };
        });

        await step('home-keys', async () => {
            const focus = () => page.evaluate(() => {
                const el = document.activeElement;
                if (!el || el === document.body) return null;
                const box = el.getBoundingClientRect();
                return `${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0]}@${Math.round(box.left)},${Math.round(box.top)}`;
            });
            await page.waitForTimeout(800);
            const start = await focus();
            await page.keyboard.press('ArrowDown');
            await page.waitForTimeout(400);
            await page.keyboard.press('ArrowRight');
            await page.waitForTimeout(400);
            const moved = await focus();
            if (!moved || moved === start) throw new Error(`arrow keys did not move focus (${start} -> ${moved})`);
            if (!await page.evaluate(selector => !!document.activeElement?.closest(selector), CARD)) return { start, moved, note: 'focus is not on a card, so Enter was not tried' };
            const before = await hash();
            await page.keyboard.press('Enter');
            await until(async () => (await hash()) !== before, 15000, 'Enter to open the focused card');
            const opened = noIds(await hash());
            await page.waitForTimeout(3000);
            const startedPlayback = await playing();
            const backPresses = await backUntil(async () => await onHome() && !await playing(), 'Home');
            return { start, moved, opened, startedPlayback, backPresses };
        });

        const items = async (type, extra = '') => (await api(`/Items?userId=${userId}&IncludeItemTypes=${type}&Recursive=true&Limit=50&Fields=MediaStreams&SortBy=SortName${extra}`)).Items ?? [];
        // One query per type, so many episodes cannot crowd the movies out of the page; only titles with a file on disk.
        const withFiles = [...await items('Movie', '&LocationTypes=FileSystem'), ...await items('Episode', '&LocationTypes=FileSystem')].filter(item => item.LocationType === 'FileSystem');
        const decodable = await page.evaluate(map => Object.fromEntries(Object.entries(map).map(([codec, mime]) => [codec, document.createElement('video').canPlayType(mime) !== ''])), CODEC_MIME);
        report.decodable = decodable;
        const streams = item => (item.MediaStreams ?? []).filter(stream => stream.Type === 'Video' || stream.Type === 'Audio');
        const canDecode = item => {
            const video = streams(item).filter(s => s.Type === 'Video');
            const audio = streams(item).find(s => s.Type === 'Audio');
            return video.length > 0 && video.every(s => decodable[s.Codec]) && !!audio && decodable[audio.Codec];
        };
        const hasSubtitles = item => (item.MediaStreams ?? []).some(stream => stream.Type === 'Subtitle');
        movie = withFiles.find(item => item.Type === 'Movie');
        // Playback: a title whose first audio and every video track this engine decodes, with a subtitle track if one exists.
        playable = withFiles.filter(canDecode).sort((a, b) => hasSubtitles(b) - hasSubtitles(a))[0];
        report.undecodable = withFiles.filter(item => !canDecode(item)).map(item => ({ name: item.Name, codecs: streams(item).map(s => s.Codec) }));
        series = (await items('Series'))[0];

        for (const [name, item] of [['movie-title', movie], ['series-title', series]]) {
            await step(name, async () => {
                if (!item) return { skip: true, note: `no ${name.split('-')[0]} in this library` };
                await goHome();
                const times = await openTitle(item.Id);
                report.timings[name] = times;
                await page.waitForTimeout(500);
                await back();
                await until(onHome, 15000, 'Back to leave the title page');
                return times;
            });
        }

        await step('playback', async () => {
            if (!playable) return { skip: true, note: 'no title with a file this engine can decode', undecodable: report.undecodable };
            await goHome();
            await openTitle(playable.Id);
            await page.locator(TITLE_PLAY).locator('visible=true').first().focus();
            await page.keyboard.press('Enter');
            const started = Date.now();
            const seconds = await until(() => page.evaluate(() => { const v = document.querySelector('video'); return v && !v.paused && v.currentTime >= 3 ? Math.round(v.currentTime) : null; }), 90000, 'the video to play 3 s');
            const delivery = await page.evaluate(() => { const src = document.querySelector('video')?.currentSrc ?? ''; return /\.m3u8/.test(src) ? 'HLS (transcode or remux)' : /static=true/i.test(src) ? 'direct' : src.startsWith('blob:') ? 'MSE (HLS through hls.js)' : 'other'; });
            return { item: playable.Name, codecs: streams(playable).map(s => s.Codec), seconds, delivery, msToThreeSeconds: Date.now() - started };
        });

        await step('player-controls', async () => {
            if (!await playing()) return { skip: true, note: 'no playback' };
            await page.keyboard.press('ArrowUp');
            await until(() => page.evaluate(() => { const osd = document.querySelector('.videoOsdBottom'); return osd && !osd.classList.contains('videoOsdBottom-hidden') && osd.getBoundingClientRect().height > 0; }), 10000, 'the player controls to show');
            return {};
        });

        await step('subtitles-menu', async () => {
            if (!await playing()) return { skip: true, note: 'no playback' };
            const offered = await page.evaluate(() => { const b = document.querySelector('.videoOsdBottom .btnSubtitles'); return !!b && !b.classList.contains('hide'); });
            if (!offered) return { skip: true, note: 'the playing item has no subtitle track, so the player hides the Subtitles button' };
            await page.keyboard.press('ArrowUp');
            await page.locator('.videoOsdBottom .btnSubtitles').focus();
            await page.keyboard.press('Enter');
            await until(() => shown(DIALOG), 10000, 'the Subtitles menu');
            const options = await page.evaluate(() => document.querySelectorAll('[data-ds-actionsheet] [role^=menuitem], .actionSheet .actionSheetMenuItem, [role=dialog] [role^=menuitem]').length);
            await page.waitForTimeout(400);
            await back();
            await until(async () => !await shown(DIALOG), 10000, 'Back to close the Subtitles menu');
            return { options, stillPlaying: await playing() };
        });

        await step('stop-playback', async () => {
            if (!await playing()) return { skip: true, note: 'no playback' };
            const backPresses = await backUntil(async () => !await playing(), 'leaving the player');
            return { backPresses, now: noIds(await hash()) };
        });

        await step('queue', async () => {
            const started = Date.now();
            await page.evaluate(() => { location.hash = '#/catalog/queue'; });
            await until(() => page.evaluate(() => location.hash.startsWith('#/catalog/queue')
                && [...document.querySelectorAll('.queue, .empty, [class*=jfmod-queue]')].some(el => el.getBoundingClientRect().height > 0)), 20000, 'the Queue page');
            return { ms: Date.now() - started };
        });
    } catch (error) {
        report.aborted = String(error?.message ?? error).split('\n')[0];
        console.log(`ABORT [webOS ${engine.id}] ${report.aborted}`);
    } finally {
        if (before) {
            // Put back the user data of every title the run played (resume position, played, play count, last played), so
            // Continue Watching and Next Up are as they were.
            if (await playing().catch(() => false)) await backUntil(async () => !await playing(), 'leaving the player').catch(() => {});
            await page.waitForTimeout(2000);
            const changed = Object.entries(await userData().catch(() => null) ?? {}).filter(([id, now]) => before[id] && differs(now, before[id])).map(([id]) => id);
            for (const id of changed) await api(`/UserItems/${id}/UserData?userId=${userId}`, 'POST', before[id]).catch(() => null);
            const after = await userData().catch(() => null);
            const still = after ? Object.keys(before).filter(id => after[id] && differs(after[id], before[id])) : ['unreadable'];
            report.restored = { changed: changed.length, matches: still.length === 0, stillDifferent: still };
        }
        await page.evaluate(() => localStorage.removeItem('layout')).catch(() => {});
        if (simulator) {
            await attached.close().catch(() => {});
            simulator.kill('SIGTERM');
        } else {
            await context.close();
        }
        rmSync(profile, { recursive: true, force: true });
    }
    const failed = report.steps.some(entry => entry.verdict === 'FAIL') || report.aborted || report.pageErrors.length || (report.restored && !report.restored.matches);
    report.verdict = failed ? 'FAIL' : 'PASS';
    writeFileSync(join(out, 'report.json'), JSON.stringify(report, null, 1) + '\n');
    return report;
}

const reports = [];
for (const engine of engines) reports.push(await runEngine(engine));

const lines = ['# webOS engine smoke check', '', `Server: ${info.ServerName} ${info.Version}. Run: ${new Date().toISOString()}.`, ''];
for (const report of reports) {
    lines.push(`## webOS ${report.engine}: ${report.verdict}`, '', `LG lists ${report.lg}. Ran ${report.build}; the browser reports ${report.browserVersion}.`, '');
    lines.push('| Step | Result | ms | Detail | Screenshot |', '| --- | --- | --- | --- | --- |');
    for (const entry of report.steps) {
        lines.push(`| ${entry.name} | ${entry.verdict} | ${entry.ms} | ${(entry.error ?? JSON.stringify(entry.detail ?? '')).replace(/\|/g, '\\|').slice(0, 240)} | ${entry.screenshot ? `[png](webos-${report.engine}/${entry.screenshot})` : ''} |`);
    }
    lines.push('', `Timings (ms): ${JSON.stringify(report.timings)}`, '');
    if (report.aborted) lines.push(`Aborted: ${report.aborted}`, '');
    lines.push(`Uncaught errors: ${report.pageErrors.length ? '' : 'none'}`, ...report.pageErrors.map(e => `- (${e.step}) ${e.text}`), '');
    lines.push(`Codecs this engine decodes: ${Object.entries(report.decodable ?? {}).filter(([, ok]) => ok).map(([c]) => c).join(', ')}. Titles it cannot decode (they play on the TV): ${JSON.stringify(report.undecodable ?? [])}`, '');
    lines.push(`Console errors: ${report.consoleErrors.length ? '' : 'none'}`, ...report.consoleErrors.slice(0, 30).map(e => `- (${e.step}) ${e.text.replace(/\n/g, ' ')}`), '');
    if (report.restored) lines.push(`User data put back after playback: ${JSON.stringify(report.restored)}`, '');
}
writeFileSync(join(outRoot, 'report.md'), lines.join('\n'));
console.log(`\n${reports.map(r => `webOS ${r.engine}: ${r.verdict}`).join('\n')}\nReport: ${join(outRoot, 'report.md')}`);
process.exit(reports.every(r => r.verdict === 'PASS') ? 0 : 1);
