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

try {
    if (inTvFrame()) {
        const name = String(window.name || '');
        if (name.startsWith(PREFIX)) {
            window.name = '';
            const arrived = JSON.parse(name.slice(PREFIX.length)) as Handoff;
            sessionStorage.setItem(SHELL_KEY, JSON.stringify({ AppInfo: arrived.AppInfo, DeviceInfo: arrived.DeviceInfo }));
            // The newer copy of the list wins.
            const incoming = arrived.list as { changed?: number } | undefined;
            const local = JSON.parse(localStorage.getItem(LIST_KEY) || 'null') as { changed?: number } | null;
            if (incoming && typeof incoming === 'object' && (!local || (incoming.changed || 0) >= (local.changed || 0))) {
                localStorage.setItem(LIST_KEY, JSON.stringify(incoming));
            }
        }
        const kept = sessionStorage.getItem(SHELL_KEY);
        // A page that arrived by a switch, or a reload of one, keeps the app's shell from this session.
        if (kept) {
            switched = true;
            restore(JSON.parse(kept) as ShellData);
        }
    }
} catch (err) {
    console.warn('[tvServerList] the hand-off could not be restored', err);
}

/** True inside the LG TV app: its shell is present and names itself Jellyfin for WebOS. */
export function isTvApp() {
    const win = window as unknown as { AppInfo?: { appName?: string } };
    return !!window.NativeShell && !!win.AppInfo && win.AppInfo.appName === APP_NAME;
}

/** Leaves for another server (an origin, no trailing slash), carrying the app's shell and the list. Never carries a token. */
export function handOff(address: string, list: unknown) {
    const win = window as unknown as ShellData;
    window.name = PREFIX + JSON.stringify({ AppInfo: win.AppInfo, DeviceInfo: win.DeviceInfo, list });
    window.location.replace(address + '/web/');
}

const openList = (mode: 'launch' | 'select' | 'signout') => import('./tvServerList')
    .then(module => module.showServerList(mode))
    .catch(err => console.warn('[tvServerList] the list could not open', err));

// Select Server, Change Server and Sign Out (`Dashboard.selectServer`) open the list inside the TV app.
tvServerList.open = mode => {
    if (!isTvApp()) return false;
    void openList(mode === 'signout' ? 'signout' : 'select');
    return true;
};

/* At a real start of the app the list is the first thing seen: when the list already knows two or
 * more servers, the page stays covered (and the remote does nothing under it) until the list has
 * closed, since the list is a centred menu over the dimmed page, not a full screen. A page that
 * arrived by a switch (or a reload of one) is not a start. */
if (!switched && window !== window.top) {
    let known = 0;
    try {
        known = (JSON.parse(localStorage.getItem(LIST_KEY) || 'null') as { servers?: unknown[] } | null)?.servers?.length || 0;
    } catch {
        known = 0;
    }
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
    if (known >= 2) {
        cover = document.createElement('div');
        cover.style.cssText = 'position:fixed;top:0;right:0;bottom:0;left:0;z-index:999997;background:#101010';
        document.documentElement.appendChild(cover);
        window.addEventListener('keydown', swallow, true);
    }
    const started = Date.now();
    let since = 0;
    const tick = () => {
        const ready = isTvApp() && document.readyState === 'complete'
            && !!document.activeElement && document.activeElement !== document.body
            && !document.querySelector('.dialogContainer .opened');
        since = ready ? (since || Date.now()) : 0;
        if (since && Date.now() - since >= 600) {
            // The remote works again once the list is up; the cover goes when the list closes.
            const opened = setInterval(() => {
                if (document.querySelector('.dialogContainer .opened')) {
                    clearInterval(opened);
                    window.removeEventListener('keydown', swallow, true);
                }
            }, 50);
            void openList('launch').finally(() => {
                clearInterval(opened);
                uncover();
            });
        } else if (Date.now() - started < 60000) {
            setTimeout(tick, 300);
        } else {
            uncover();
        }
    };
    setTimeout(tick, 300);
}
