/**
 * The LG TV app's server list, part two: the list itself, drawn with the stock action sheet, prompt
 * and dialog. It opens at a real start of the app and from Select Server, Change Server and Sign Out
 * (`utils/dashboard.js`), and only inside the TV app (`scripts/tvServerHandoff.ts`).
 *
 * The list lives in this server's own `localStorage` and travels to the other server with a switch.
 * It is seeded once, while empty, from `tvServers` in `config.json`. The TV app's stored server is
 * never written: Change Startup Server opens the app's own form.
 */
import escapeHtml from 'escape-html';
import actionsheet from 'components/actionSheet/actionSheet';
import dialog from 'components/dialog/dialog';
import loading from 'components/loading/loading';
import prompt from 'components/prompt/prompt';
import { ServerConnections } from 'lib/jellyfin-apiclient';
import { getKeyName } from 'scripts/keyboardNavigation';
import { LIST_KEY, handOff } from 'scripts/tvServerHandoff';
import { navigate } from 'utils/dashboard';
import fetchLocal from 'utils/fetchLocal';

interface Server {
    address: string;
    label: string;
    /** The user last seen signed in there; null when known signed out; absent while not known. */
    user?: string | null;
    /** The name the server reports for itself. */
    own?: string;
}

interface List {
    servers: Server[];
    /** The server a real start of the app loaded. */
    startup?: string;
    /** The server picked last, the list's starting focus at launch. */
    last?: string;
    /** When the list was last edited (add, rename, remove; not a pick); the newer copy wins when two meet at a switch. A seed is 0. */
    changed: number;
}

interface PublicInfo {
    Id?: string;
    ServerName?: string;
}

export type ListMode = 'launch' | 'select' | 'signout';

const CHECK_MS = 3000;
const BACK_KEYS = ['Back', 'BrowserBack', 'GoBack', 'Escape', 'Backspace'];
let open = false;

/** A server's origin, as `http://host:port`, or null when it is not an address. */
const norm = (value: string) => {
    const typed = String(value || '').trim();
    if (!typed) return null;
    try {
        // A typed address without a scheme is a LAN server, which serves plain http.
        // eslint-disable-next-line sonarjs/no-clear-text-protocols
        const url = new URL(/^https?:\/\//i.test(typed) ? typed : 'http://' + typed);
        return url.protocol.startsWith('http') && url.hostname ? url.origin : null;
    } catch {
        return null;
    }
};
const shown = (address: string) => address.replace(/^https?:\/\//i, '');
const here = () => norm(window.location.origin) || window.location.origin;

function load(): List | null {
    try {
        const list = JSON.parse(localStorage.getItem(LIST_KEY) || 'null') as List | null;
        if (!list || !Array.isArray(list.servers)) return null;
        list.servers = list.servers.filter(server => server && norm(server.address) && server.label);
        return list;
    } catch {
        return null;
    }
}

function save(list: List) {
    localStorage.setItem(LIST_KEY, JSON.stringify(list));
}

/** Resolves `fallback` when `promise` takes longer than CHECK_MS, so opening the list never hangs. */
const bounded = <T>(promise: Promise<T>, fallback: T) => Promise.race([
    promise,
    new Promise<T>(resolve => setTimeout(() => resolve(fallback), CHECK_MS))
]);

/** The servers in `config.json`'s `tvServers`; null when it did not answer in time. */
async function seeds(): Promise<Server[] | null> {
    try {
        const config = await bounded(fetchLocal('config.json', { cache: 'no-store' }).then(response => response.json()), null) as { tvServers?: { name?: string; address?: string }[] } | null;
        if (!config) return null;
        return (config.tvServers || []).flatMap(seed => {
            const address = norm(seed.address || '');
            return address ? [{ address, label: seed.name || shown(address) }] : [];
        });
    } catch {
        return [];
    }
}

/** GET System/Info/Public within three seconds. Back cancels while it waits. */
function check(address: string, spinner: boolean): Promise<PublicInfo | null | 'cancel'> {
    return new Promise(resolve => {
        let done = false;
        const finish = (result: PublicInfo | null | 'cancel') => {
            if (done) return;
            done = true;
            clearTimeout(timer);
            document.removeEventListener('keydown', onKey, true);
            if (spinner) loading.hide();
            resolve(result);
        };
        const onKey = (event: KeyboardEvent) => {
            if (BACK_KEYS.indexOf(getKeyName(event)) === -1) return;
            event.preventDefault();
            event.stopPropagation();
            finish('cancel');
        };
        const timer = setTimeout(() => finish(null), CHECK_MS);
        if (spinner) {
            loading.show();
            document.addEventListener('keydown', onKey, true);
        }
        fetch(address + '/System/Info/Public', { cache: 'no-cache' })
            .then(response => (response.ok ? response.json() : null))
            .then((info: PublicInfo | null) => finish(info && info.Id ? info : null))
            .catch(() => finish(null));
    });
}

/** The user signed in here; null when signed out; undefined when the server did not say in time. */
async function signedInAs(): Promise<string | null | undefined> {
    const apiClient = ServerConnections.currentApiClient();
    if (!apiClient?.getCurrentUserId()) return null;
    const user = await bounded(apiClient.getCurrentUser().catch(() => null), undefined);
    return user === undefined ? undefined : user?.Name || null;
}

async function prepare(mode: ListMode): Promise<List> {
    let list = load();
    let unseeded = false;
    if (!list?.servers.length) {
        const seeded = await seeds();
        unseeded = !seeded;
        list = { servers: seeded || [], changed: 0 };
    }
    const self = here();
    let entry = list.servers.find(server => server.address === self);
    if (!entry) {
        const info = await check(self, false);
        const own = info && info !== 'cancel' ? info.ServerName : undefined;
        entry = { address: self, label: own || shown(self), own };
        list.servers.push(entry);
    }
    if (mode === 'launch') list.startup = self;
    // A list made while config.json did not answer is not kept, so the next start seeds it.
    if (!unseeded) save(list);
    return list;
}

const cancelled = () => null;

async function notAnswering(server: Server, hereLabel: string) {
    return dialog.show({
        title: `${server.label} Is Not Answering`,
        text: escapeHtml(`${shown(server.address)} did not answer within 3 seconds. You are still on ${hereLabel}.`),
        buttons: [
            { id: 'stay', name: `Stay on ${hereLabel}`, type: 'submit' },
            { id: 'retry', name: 'Try Again' }
        ]
    }).catch(cancelled);
}

/** Picks another server: checks it, then hands the app over. Returns true when the list is done. */
async function pick(list: List, server: Server, user: string | null | undefined): Promise<boolean> {
    const hereLabel = list.servers.find(entry => entry.address === here())?.label || shown(here());
    for (;;) {
        const info = await check(server.address, true);
        if (info === 'cancel') return false;
        if (info) {
            const self = list.servers.find(entry => entry.address === here());
            if (self && user !== undefined) self.user = user;
            server.own = info.ServerName;
            // A pick is no edit: it leaves `changed` alone, so this copy cannot overwrite newer edits there.
            list.last = server.address;
            save(list);
            loading.show();
            handOff(server.address, list);
            return true;
        }
        const answer = await notAnswering(server, hereLabel);
        if (answer === 'stay') return true;
        if (answer !== 'retry') return false;
    }
}

/** The address gave no answer. True: Edit Address. */
async function notAdded(address: string) {
    const answer = await dialog.show({
        title: 'The Server Is Not Answering',
        text: escapeHtml(`${shown(address)} did not answer within 3 seconds, so nothing was added. Check the address, and that the server is running.`),
        buttons: [
            { id: 'edit', name: 'Edit Address', type: 'submit' },
            { id: 'cancel', name: 'Cancel' }
        ]
    }).catch(cancelled);
    return answer === 'edit';
}

const askAddress = (typed: string) => prompt({
    title: 'Add Server',
    label: 'Address',
    value: typed,
    description: `The server’s address and port, for example ${window.location.hostname}:8096.`,
    confirmText: 'Next'
}).catch(cancelled) as Promise<string | null>;

const askName = (own: string) => prompt({
    title: 'Add Server',
    label: 'Name',
    value: own,
    description: `Shown in the server list. The server calls itself ${own}.`,
    confirmText: 'Add'
}).catch(cancelled) as Promise<string | null>;

/** Checks a typed address: the server's answer, 'retype' (Back or Edit Address) or 'stop' (Cancel). */
async function reach(address: string | null, typed: string): Promise<PublicInfo | 'retype' | 'stop'> {
    const info = address ? await check(address, true) : null;
    if (info === 'cancel') return 'retype';
    if (info) return info;
    return await notAdded(address || typed) ? 'retype' : 'stop';
}

/** Add Server: the address, then the name. Returns the address to focus. */
async function add(list: List): Promise<string | undefined> {
    let typed = window.location.hostname + ':';
    for (;;) {
        const value = await askAddress(typed);
        if (value == null) return undefined;
        typed = value;
        const address = norm(value);
        const known = address && list.servers.find(server => server.address === address);
        if (known) return known.address;
        const info = await reach(address, value);
        if (info === 'stop') return undefined;
        if (info === 'retype' || !address) continue;
        const own = info.ServerName || shown(address);
        const label = await askName(own);
        if (label == null) continue;
        list.servers.push({ address, label: label.trim() || own, own });
        list.changed = Date.now();
        save(list);
        return address;
    }
}

async function rename(list: List, server: Server) {
    const label = await prompt({
        title: 'Rename Server',
        label: 'Name',
        value: server.label,
        description: server.own ? `Shown in the server list. The server calls itself ${server.own}.` : 'Shown in the server list.',
        confirmText: 'Save'
    }).catch(cancelled) as string | null;
    if (label?.trim()) {
        server.label = label.trim();
        list.changed = Date.now();
        save(list);
    }
}

async function remove(list: List, server: Server) {
    const answer = await dialog.show({
        title: `Remove ${server.label}?`,
        text: 'It is taken off this list. Its sign-in stays on the TV, so adding it again finds it signed in.',
        buttons: [
            { id: 'cancel', name: 'Cancel' },
            { id: 'remove', name: 'Remove', type: 'delete' }
        ]
    }).catch(cancelled);
    if (answer !== 'remove') return;
    list.servers = list.servers.filter(entry => entry !== server);
    if (list.last === server.address) list.last = undefined;
    list.changed = Date.now();
    save(list);
}

/** Edit Servers: rename, remove, or the TV app's own form. Returns the address to focus, or 'left'. */
async function edit(list: List): Promise<string | undefined> {
    const self = here();
    const items: object[] = list.servers.map((server, index) => ({ id: 'rename:' + index, name: 'Rename ' + server.label, icon: 'edit' }));
    list.servers.forEach((server, index) => {
        // Never the server you are on, nor the one the app starts on: a start would bring it back.
        if (server.address !== self && server.address !== list.startup) {
            items.push({ id: 'remove:' + index, name: 'Remove ' + server.label, icon: 'delete' });
        }
    });
    items.push({ divider: true }, { id: 'startup', name: 'Change Startup Server', secondaryText: 'Opens the TV app’s own address form', icon: 'tv' });
    const id = await actionsheet.show({ title: 'Edit Servers', items } as Parameters<typeof actionsheet.show>[0]).catch(cancelled) as string | null;
    if (id === 'startup') {
        window.NativeShell?.selectServer?.();
        return 'left';
    }
    const server = id ? list.servers[Number(id.split(':')[1])] : undefined;
    if (!id || !server) return undefined;
    if (id.startsWith('rename:')) {
        await rename(list, server);
        return server.address;
    }
    await remove(list, server);
    return undefined;
}

function signInLine(known: string | null | undefined) {
    if (known) return 'Signed in as ' + known;
    return known === null ? 'Not signed in' : '';
}

function listItems(list: List, focus: string, user: string | null | undefined) {
    const self = here();
    const items: object[] = list.servers.map((server, index) => {
        const isHere = server.address === self;
        return {
            id: 'pick:' + index,
            name: server.label,
            secondaryText: shown(server.address) + (isHere ? ' · this server' : ''),
            asideText: signInLine(isHere ? user : server.user),
            icon: isHere ? 'check' : 'dns',
            selected: server.address === focus
        };
    });
    items.push({ divider: true }, { id: 'add', name: 'Add Server', icon: 'add' }, { id: 'edit', name: 'Edit Servers', icon: 'edit' });
    return items;
}

/** Acts on a row of the list. Returns the next focus, or null when the list is done. */
async function choose(list: List, id: string, focus: string, user: string | null | undefined): Promise<string | null> {
    const self = here();
    if (id === 'add') return await add(list) || focus;
    if (id === 'edit') {
        const next = await edit(list);
        return next === 'left' ? null : next || self;
    }
    const server = list.servers[Number(id.split(':')[1])];
    if (!server || server.address === self) return null;
    return await pick(list, server, user) ? null : server.address;
}

/** Opens the server list. At launch it opens only when two or more servers are known; `showing()` runs right before each sheet and keeps the list shut when it returns false. */
export async function showServerList(mode: ListMode, showing: () => boolean = () => true) {
    if (open) return;
    open = true;
    try {
        const list = await prepare(mode);
        if (mode === 'launch' && list.servers.length < 2) return;
        if (mode === 'signout') await Promise.resolve(navigate('login')).catch(cancelled);
        const self = here();
        const hereLabel = list.servers.find(server => server.address === self)?.label || shown(self);
        let focus: string | null = mode === 'launch' && list.last ? list.last : self;
        while (focus) {
            const user = await signedInAs();
            if (!showing()) return;
            const id = await actionsheet.show({
                title: 'Select Server',
                text: mode === 'signout' ? `Signed out of ${hereLabel}.` : undefined,
                items: listItems(list, focus, user)
            } as Parameters<typeof actionsheet.show>[0]).catch(cancelled) as string | null;
            focus = id ? await choose(list, id, focus, user) : null;
        }
    } finally {
        open = false;
    }
}
