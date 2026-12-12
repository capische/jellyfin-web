/**
 * The LG TV app's server list, part one: the hand-off between servers.
 *
 * The jellyfin-webos app loads a server's web in a frame and injects `AppInfo`, `DeviceInfo` and
 * `NativeShell` into it once. When the server list switches servers, the framed page navigates itself
 * to the other server, which would lose all three (the device id, the Dolby Vision/HDR flags, Select
 * Server and Exit). So before it navigates, the page puts them in `window.name`, which survives the
 * navigation, and this module, imported before anything reads the app host, rebuilds them on arrival.
 *
 * Imported first in the mod entry (`src/jellyfinmod.jsx`), so it imports only the import-free seam:
 * anything reaching `apphost` would read the device id before the shell is back.
 *
 * `window.name` carries the app's own shell data and the server list (addresses, labels, one user
 * name), never a token or a password. It is honoured only inside a frame under the webOS user agent
 * and is cleared as soon as it is read.
 */

import { assetUrl } from 'utils/assetUrl';

import { tvServerList } from './tvServerSeam';

interface ShellData {
    AppInfo?: { appName?: string; deviceId?: string } & Record<string, unknown>;
    DeviceInfo?: Record<string, unknown> | null;
}

interface Handoff extends ShellData {
    list?: unknown;
    /** The origin the app left. */
    from?: string;
}

interface StoredList {
    servers?: { address?: string; user?: string | null }[];
    startup?: string;
    last?: string;
    changed?: number;
}

const PREFIX = 'jellyfinTvServerList:';
const SHELL_KEY = 'tvServerList.shell';
/** This server's copy of the list, in its own localStorage. */
export const LIST_KEY = 'tvServerList';
const APP_NAME = 'Jellyfin for WebOS';

const inTvFrame = () => window !== window.top && /web0s|webos/i.test(navigator.userAgent);

let switched = false;

/*
 * The functions of the app's own shell (jellyfin-webos frontend/js/webOS.js, MPL-2.0): every call
 * posts a message to the app, which acts only on `selectServer` and `AppHost.exit`.
 */
function buildShell(appInfo: NonNullable<ShellData['AppInfo']>, deviceInfo: ShellData['DeviceInfo']) {
    const post = (type: string, data?: unknown) => {
        // The app's own page may be a file: URL, so its origin cannot be named; it reads only the type.
        // eslint-disable-next-line sonarjs/post-message
        window.top?.postMessage({ type, data }, '*');
    };
    const features = ['exit', 'externallinkdisplay', 'htmlaudioautoplay', 'htmlvideoautoplay', 'imageanalysis',
        'physicalvolumecontrol', 'displaylanguage', 'otherapppromotions', 'targetblank', 'screensaver',
        'subtitleappearancesettings', 'subtitleburnsettings', 'chromecast', 'multiserver'];
    const info = deviceInfo || null;
    const shell = {
        AppHost: {
            init: () => {
                post('AppHost.init', appInfo);
                return Promise.resolve(appInfo);
            },
            appName: () => appInfo.appName,
            appVersion: () => appInfo.appVersion,
            deviceId: () => appInfo.deviceId,
            deviceName: () => appInfo.deviceName,
            exit: () => post('AppHost.exit'),
            getDefaultLayout: () => 'tv',
            getDeviceProfile: (profileBuilder: (options: Record<string, unknown>) => unknown) => profileBuilder({
                enableMkvProgressive: false,
                enableSsaRender: true,
                supportsDolbyAtmos: info ? info.dolbyAtmos : null,
                supportsDolbyVision: info ? info.dolbyVision : null,
                supportsHdr10: info ? info.hdr10 : null
            }),
            getSyncProfile: (profileBuilder: (options: Record<string, unknown>) => unknown) => profileBuilder({ enableMkvProgressive: false }),
            supports: (command: string) => !!command && features.indexOf(command.toLowerCase()) !== -1,
            screen: () => (info ? { width: info.screenWidth, height: info.screenHeight } : null)
        },
        selectServer: () => post('selectServer'),
        downloadFile: (url: string) => post('downloadFile', { url }),
        enableFullscreen: () => post('enableFullscreen'),
        disableFullscreen: () => post('disableFullscreen'),
        getPlugins: () => [],
        openUrl: (url: string, target: string) => post('openUrl', { url, target }),
        updateMediaSession: (mediaInfo: unknown) => post('updateMediaSession', { mediaInfo }),
        hideMediaSession: () => post('hideMediaSession')
    };
    return shell;
}

function restore(data: ShellData) {
    if (window.NativeShell || !data.AppInfo || data.AppInfo.appName !== APP_NAME) return;
    const win = window as unknown as Record<string, unknown>;
    win.AppInfo = data.AppInfo;
    win.DeviceInfo = data.DeviceInfo;
    win.NativeShell = buildShell(data.AppInfo, data.DeviceInfo);
    // The app's one style rule (frontend/css/webOS.css).
    const style = document.createElement('style');
    style.textContent = '.layout-tv body::-webkit-scrollbar{display:none}';
    (document.head || document.documentElement).appendChild(style);
}

/** Keeps the newer copy of the list; the edit time (`changed`) decides. An older arriving copy still brings the last pick,
 * the server the app started on and the sign-in seen on the server it left. */
function mergeList(arrived: Handoff) {
    const incoming = arrived.list as StoredList | undefined;
    if (!incoming || typeof incoming !== 'object' || !Array.isArray(incoming.servers)) return;
    let local: StoredList | null = null;
    try {
        local = JSON.parse(localStorage.getItem(LIST_KEY) || 'null') as StoredList | null;
    } catch {
        local = null;
    }
    let kept = incoming;
    if (local && Array.isArray(local.servers) && (local.changed || 0) > (incoming.changed || 0)) {
        kept = local;
        if (incoming.last) kept.last = incoming.last;
        if (incoming.startup) kept.startup = incoming.startup;
        const left = incoming.servers.find(server => server && server.address === arrived.from);
        const there = local.servers.find(server => server && server.address === arrived.from);
        if (left && there && left.user !== undefined) there.user = left.user;
    }
    localStorage.setItem(LIST_KEY, JSON.stringify(kept));
}

if (inTvFrame()) {
    let arrived: Handoff | null = null;
    try {
        const name = String(window.name || '');
        if (name.startsWith(PREFIX)) {
            window.name = '';
            arrived = JSON.parse(name.slice(PREFIX.length)) as Handoff;
        }
    } catch (err) {
        console.warn('[tvServerList] the hand-off could not be read', err);
    }
    try {
        // A page that arrived by a switch, or a reload of one, keeps the app's shell from this session.
        const shell: ShellData | null = arrived ?
            { AppInfo: arrived.AppInfo, DeviceInfo: arrived.DeviceInfo } :
            JSON.parse(sessionStorage.getItem(SHELL_KEY) || 'null') as ShellData | null;
        if (shell) {
            switched = true;
            restore(shell);
        }
    } catch (err) {
        console.warn('[tvServerList] the hand-off could not be restored', err);
    }
    if (arrived) {
        // Storage can be full or hold a broken copy; neither may cost the shell above.
        try {
            sessionStorage.setItem(SHELL_KEY, JSON.stringify({ AppInfo: arrived.AppInfo, DeviceInfo: arrived.DeviceInfo }));
        } catch (err) {
            console.warn('[tvServerList] the shell could not be kept for a reload', err);
        }
        try {
            mergeList(arrived);
        } catch (err) {
            console.warn('[tvServerList] the list could not be kept', err);
        }
    }
}

/** True inside the LG TV app: its shell is present and names itself Jellyfin for WebOS. */
export function isTvApp() {
    const win = window as unknown as { AppInfo?: { appName?: string } };
    return !!window.NativeShell && !!win.AppInfo && win.AppInfo.appName === APP_NAME;
}

/** Leaves for another server (an origin, no trailing slash), carrying the app's shell and the list. Never carries a token. */
export function handOff(address: string, list: unknown) {
    const win = window as unknown as ShellData;
    window.name = PREFIX + JSON.stringify({ AppInfo: win.AppInfo, DeviceInfo: win.DeviceInfo, list, from: window.location.origin });
    window.location.replace(address + '/web/');
}

const openList = (mode: 'launch' | 'select' | 'signout', showing?: () => boolean) => import('./tvServerList')
    .then(module => module.showServerList(mode, showing))
    .catch(err => console.warn('[tvServerList] the list could not open', err));

// Select Server, Change Server and Sign Out (`Dashboard.selectServer`) open the list inside the TV app.
tvServerList.open = mode => {
    if (!isTvApp()) return false;
    void openList(mode === 'signout' ? 'signout' : 'select');
    return true;
};

/** How long a start waits for the list once it begins to open it, and for the app at all. */
const OPEN_MS = 15000;
const START_MS = 60000;

/** How many servers `config.json`'s `tvServers` and this one make: the list a fresh install is seeded with.
 * Null when `config.json` did not answer in time. */
function seededCount(): Promise<number | null> {
    return new Promise(resolve => {
        setTimeout(() => resolve(null), 3000);
        fetch(assetUrl('config.json'), { cache: 'no-store' })
            .then(response => response.json())
            .then((config: { tvServers?: { address?: string }[] }) => {
                const origins = new Set([window.location.origin]);
                (config.tvServers || []).forEach(seed => {
                    const typed = String(seed.address || '').trim();
                    try {
                        // eslint-disable-next-line sonarjs/no-clear-text-protocols
                        origins.add(new URL(/^https?:\/\//i.test(typed) ? typed : 'http://' + typed).origin);
                    } catch {
                        // Not an address; the list skips it too.
                    }
                });
                resolve(origins.size);
            })
            .catch(() => resolve(null));
    });
}

/* At a real start of the app the list is the first thing seen: when the list already knows two or
 * more servers, or none is saved yet in the TV app (a fresh install, seeded from `config.json`),
 * the page stays covered (and the remote does nothing under it) until the list is up; the cover
 * goes when the list closes, since the list is a centred menu over the dimmed page, not a full
 * screen. A fresh install uncovers as soon as its seeds
 * make fewer than two servers. The cover never outlasts its deadlines: 15 s once the list begins to
 * open, 60 s in all, 3 s after the page loaded outside the TV app; a list that comes after that stays
 * shut. A page that arrived by a switch (or a reload of one) is not a start. */
if (!switched && window !== window.top) {
    let saved = 0;
    try {
        saved = (JSON.parse(localStorage.getItem(LIST_KEY) || 'null') as StoredList | null)?.servers?.length || 0;
    } catch {
        saved = 0;
    }
    const fresh = saved === 0 && inTvFrame();
    let cover: HTMLElement | null = null;
    const swallow = (event: KeyboardEvent) => {
        event.preventDefault();
        event.stopImmediatePropagation();
    };
    const uncover = () => {
        if (!cover) return;
        cover.remove();
        cover = null;
        window.removeEventListener('keydown', swallow, true);
    };
    let listUp = false;
    let gaveUp = false;
    const giveUp = () => {
        if (listUp) return;
        gaveUp = true;
        uncover();
    };
    if (saved >= 2 || fresh) {
        cover = document.createElement('div');
        cover.style.cssText = 'position:fixed;top:0;right:0;bottom:0;left:0;z-index:999997;background:#101010';
        document.documentElement.appendChild(cover);
        window.addEventListener('keydown', swallow, true);
    }
    if (fresh) {
        void seededCount().then(count => {
            // Unknown: this start goes on without the list rather than show it late over the page.
            if (count === null) giveUp();
            else if (count < 2) uncover();
        });
    }
    setTimeout(giveUp, START_MS);
    let since = 0;
    let outside = 0;
    const tick = () => {
        if (gaveUp) return;
        const complete = document.readyState === 'complete';
        outside = complete && !isTvApp() ? (outside || Date.now()) : 0;
        const ready = isTvApp() && complete
            && !!document.activeElement && document.activeElement !== document.body
            && !document.querySelector('.dialogContainer .opened');
        since = ready ? (since || Date.now()) : 0;
        if (outside && Date.now() - outside >= 3000) {
            giveUp();
        } else if (since && Date.now() - since >= 600) {
            // The remote works again once the list is up; the cover goes when the list closes, or when it does not open in time.
            setTimeout(giveUp, OPEN_MS);
            const opened = setInterval(() => {
                // Only the list's own sheet counts: it says so (listUp) right before it shows.
                if (listUp && document.querySelector('.dialogContainer .opened')) {
                    clearInterval(opened);
                    window.removeEventListener('keydown', swallow, true);
                }
            }, 50);
            void openList('launch', () => {
                if (gaveUp) return false;
                listUp = true;
                return true;
            }).finally(() => {
                clearInterval(opened);
                uncover();
            });
        } else {
            setTimeout(tick, 300);
        }
    };
    setTimeout(tick, 300);
}
