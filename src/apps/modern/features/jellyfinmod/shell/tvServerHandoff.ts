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
/** The app's shell as it was at the last start, in this server's own localStorage. */
const LAST_SHELL_KEY = 'tvServerList.lastShell';
/** This server's copy of the list, in its own localStorage. */
export const LIST_KEY = 'tvServerList';
const APP_NAME = 'Jellyfin for WebOS';

const inTvFrame = () => window !== window.top && /web0s|webos/i.test(navigator.userAgent);

/** This page came by a switch (or a reload of one), not by a start of the app. */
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

/**
 * The app injects its shell only once the page has been parsed, after the page's own scripts have run: started on this server, the page
 * called itself Jellyfin Web, without the TV's screen and sound abilities, Select Server or Exit (2026-12-26). So each start keeps the
 * shell and the next one begins with it; the app's own takes its place when it comes. The first start of all begins again once.
 */
if (inTvFrame()) {
    const began = !!window.NativeShell;
    let kept: string | null = null;
    try {
        kept = localStorage.getItem(LAST_SHELL_KEY);
        if (kept && !began) restore(JSON.parse(kept) as ShellData);
    } catch (err) {
        console.warn('[tvServerList] the last shell could not be restored', err);
    }
    window.addEventListener('load', () => setTimeout(() => {
        if (!isTvApp()) return;
        const { AppInfo, DeviceInfo } = window as unknown as ShellData;
        const now = JSON.stringify({ AppInfo, DeviceInfo });
        if (now === kept) return;
        try {
            localStorage.setItem(LAST_SHELL_KEY, now);
        } catch {
            return;
        }
        if (!began && !kept) window.location.reload();
    }));
}

/** Leaves for another server (an origin, no trailing slash), carrying the app's shell and the list. Never carries a token. */
export function handOff(address: string, list: unknown) {
    const win = window as unknown as ShellData;
    window.name = PREFIX + JSON.stringify({ AppInfo: win.AppInfo, DeviceInfo: win.DeviceInfo, list, from: window.location.origin });
    window.location.replace(address + '/web/');
}

const openList = (mode: 'select' | 'signout') => import('./tvServerList')
    .then(module => module.showServerList(mode, !switched))
    .catch(err => console.warn('[tvServerList] the list could not open', err));

// Select Server, Change Server and Sign Out (`Dashboard.selectServer`) open the list inside the TV app.
tvServerList.open = mode => {
    if (!isTvApp()) return false;
    void openList(mode === 'signout' ? 'signout' : 'select');
    return true;
};
