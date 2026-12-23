import getServerAddress from 'lib/jellyfin-apiclient/utils/getServerAddress';
import { toIsoDateOnlyString } from 'utils/date';

import { lastKnown } from './lastKnown';

/**
 * One request for Home's first screen (ip.23, step 4), asked by the app's first script with the sign-in this browser keeps.
 *
 * Before Home may draw, the app used to ask one thing after another, each waiting for the last: the server's public information,
 * its information (which checks the token), the user, their display preferences, their libraries. `GET JellyfinMod/Home/FirstScreen`
 * answers them and the first rows together, while the scripts still run; only the display preferences are asked beside it, by their
 * own address, since the plugin has no way to answer them as Jellyfin does. The start-up's own reads take their part of it
 * (`takeParts`), and the rows find theirs in the query cache (`fillHome`, `homeReads.ts`). A part that is not there, or a request
 * that failed or is late, is asked as before. What is kept in this browser is how Home was last asked, never an answer.
 */

/** How Home was last read here: whose it was and its rows' parameters. */
export interface HomeRead {
    basePath: string;
    userId: string;
    /** Whether Home shows Continue Watching and Next Up, and the user's "Max days in Next Up" and rewatching. */
    resume: boolean;
    nextUp: boolean;
    maxDays: number;
    rewatching: boolean;
    /** Whether Home shows its Latest Media section: Start Watching of these libraries, and New Releases. */
    latest: boolean;
    libraryIds: string[];
}

/** Each part is what its own request answers; one the server could not give in time is missing. */
export interface FirstScreen {
    publicInfo?: unknown;
    systemInfo?: unknown;
    user?: unknown;
    displayPreferences?: unknown;
    views?: unknown;
    continueWatching?: { Items?: unknown[] };
    startWatching?: { Items?: unknown[] };
    newReleases?: unknown;
    ratingsDefaults?: unknown;
    /** The ratings of the movie at the head of Continue Watching, which is the hero. */
    ratings?: { itemId: string; answer: unknown };
}

const memory = lastKnown<HomeRead>('jfmod-homeRead');

/** Remembers how Home was asked, for the next start. */
export const rememberHomeRead = (read: HomeRead) => {
    if (JSON.stringify(memory.read()) !== JSON.stringify(read)) memory.save(read);
};

/** The day before which a series no longer counts as in progress, from the user's "Max days in Next Up". */
export const nextUpCutoff = (maxDays: number) => {
    const oldest = new Date();
    oldest.setDate(oldest.getDate() - maxDays);
    return toIsoDateOnlyString(oldest);
};

/** The start-up's reads wait this long for the answer, counted from its asking, then go to the server themselves. */
const LIMIT_MS = 1000;
/** How long after its asking the answer may stand in for a request: a slow TV's scripts take seconds to come to them. */
const FRESH_MS = 10_000;

type SavedServer = Parameters<typeof getServerAddress>[0] & { UserId?: string | null; AccessToken?: string | null };

/**
 * The token this browser keeps for that user and server; none when signed out, or when the app is set not to sign in by itself. Only for
 * the server this page came from: another may no longer be the one that gave the token, which the app's sign-in finds out first. An app
 * whose saved address is not the page's own (another name of the same server, too) starts as before.
 */
const savedToken = ({ basePath, userId }: HomeRead) => {
    if (localStorage.getItem('enableAutoLogin') === 'false' || new URL(basePath).origin !== window.location.origin) return undefined;
    const servers = (JSON.parse(localStorage.getItem('jellyfin_credentials') ?? '{}') as { Servers?: SavedServer[] }).Servers ?? [];
    return servers.find(server => server.UserId === userId && getServerAddress(server) === basePath)?.AccessToken ?? undefined;
};

/** The user's display preferences, as upstream's user settings ask them (`userSettings.js`). */
export const DISPLAY_PREFERENCES = { displayPreferencesId: 'usersettings', client: 'emby' };

type Answer = Promise<FirstScreen | undefined>;

const read = (home: HomeRead, token: string) => {
    const get = async <T>(path: string, params: Record<string, string> = {}): Promise<T | undefined> => {
        try {
            const response = await fetch(`${home.basePath}${path}?${new URLSearchParams(params)}`, {
                headers: { accept: 'application/json', Authorization: `MediaBrowser Token="${token}"` }
            });
            return response.ok ? await response.json() as T : undefined;
        } catch {
            return undefined;
        }
    };
    const row = { resume: String(home.resume), nextUp: String(home.nextUp), nextUpDateCutoff: nextUpCutoff(home.maxDays), rewatching: String(home.rewatching) };
    const screen: Answer = get('/JellyfinMod/Home/FirstScreen', { ...row, latest: String(home.latest), libraryIds: home.libraryIds.join(',') });
    const preferences: Answer = get('/DisplayPreferences/' + DISPLAY_PREFERENCES.displayPreferencesId,
        { userId: home.userId, client: DISPLAY_PREFERENCES.client }).then(displayPreferences => ({ displayPreferences }));
    // Without it (an older plugin, one still starting) the hero's own reads still leave before Home mounts, as they did (ip.6).
    const hero: Answer = screen.then(async parts => {
        if (parts) return undefined;
        const [continueWatching, ratingsDefaults] = await Promise.all([
            get<FirstScreen['continueWatching']>('/JellyfinMod/Home/ContinueWatching', row), get('/JellyfinMod/Ratings/Defaults')]);
        return { continueWatching, ratingsDefaults };
    });
    return { signIn: Promise.all([screen, preferences]).then(([parts]) => parts), answers: [screen, preferences, hero] };
};

/**
 * Gives the start-up's own reads their part of the answer in place of a request, each of the signed-in ones once: they are made by
 * upstream's sign-in (`connectionManager.js`) and its API client, which have no cache to fill. Only until the user, the last of
 * them, is taken or the answer is no longer fresh, and only these three addresses; every other request goes straight through, as does one
 * signed with another token than the answer was given to (another tab signed in or out since).
 */
const takeParts = (home: HomeRead, token: string, answer: Answer) => {
    const parts = new Map<string, 'publicInfo' | 'systemInfo' | 'user'>([
        [`${home.basePath}/System/Info/Public`, 'publicInfo'],
        [`${home.basePath}/System/Info`, 'systemInfo'],
        [`${home.basePath}/Users/${home.userId}`, 'user']
    ]);
    const late = new Promise<undefined>(resolve => setTimeout(() => resolve(undefined), LIMIT_MS));
    const direct = window.fetch;
    // The parts go too, for a fetch that something else has wrapped meanwhile.
    const stop = () => {
        parts.clear();
        if (window.fetch === taking) window.fetch = direct;
    };
    const taking: typeof fetch = async (input, init) => {
        const part = typeof input === 'string' && (init?.method ?? 'GET') === 'GET' ? parts.get(input) : undefined;
        const signed = () => Object.values(init?.headers ?? {}).some(value => String(value).includes(`"${token}"`));
        if (!part || part !== 'publicInfo' && !signed()) return direct.call(window, input, init);
        if (part !== 'publicInfo') parts.delete(input as string);
        if (part === 'user') stop();
        const body = (await Promise.race([answer, late]))?.[part];
        return body ? new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' } }) : direct.call(window, input, init);
    };
    window.fetch = taking;
    setTimeout(stop, FRESH_MS);
};

/** Asks for the first screen when the app starts on Home and this browser has shown it before, signed in as this user. */
const ask = () => {
    try {
        const home = memory.read();
        const path = window.location.hash.replace(/^#/, '').split('?')[0];
        if (!home || !['', '/', '/home'].includes(path)) return null;
        const token = savedToken(home);
        if (!token) return null;
        const askedAt = Date.now();
        const { signIn, answers } = read(home, token);
        takeParts(home, token, signIn);
        return { home, answers, askedAt };
    } catch {
        // No storage, or it holds something else: the app starts as it did before.
        return null;
    }
};

export const firstScreen = ask();
