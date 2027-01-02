import '../utils/quickElements';
import { ReactQueryDevtools } from '@tanstack/react-query-devtools';
import { defaultShouldDehydrateQuery, dehydrate, type Query, type QueryKey } from '@tanstack/react-query';
import { PersistQueryClientProvider, type PersistedClient, type Persister } from '@tanstack/react-query-persist-client';
import { createStore } from 'idb-keyval';
import React from 'react';

import QueryClientEventHandler from 'components/QueryClientEventHandler';
import layoutManager from 'components/layoutManager';
import { ApiProvider } from 'hooks/useApi';
import { UserSettingsProvider } from 'hooks/useUserSettings';
import { WebConfigProvider } from 'hooks/useWebConfig';
import browser from 'scripts/browser';
import { persister, queryClient } from 'utils/query/queryClient';

import ModAppRouter from './ModAppRouter';
import { installDpadModals } from './dpadModals';
import CardGetRelease from '../integration/cardGetRelease';
import DownloadMarks from '../integration/downloadMarks';
import JellyfinModQueryClientEventHandler from '../integration/queryClientEventHandler';
import { LibrariesAhead } from '../integration/librariesAhead';
import WatchedHint from '../integration/watchedHint';
import { watchOpenings } from '../integration/openingLog';
import { watchRowScrolling } from '../integration/scrollLog';
import { fillHome } from '../utils/homeReads';
import { watchHomeStands } from '../utils/homeStands';

/**
 * The JellyfinMod interface's application root (P7.S2).
 *
 * Deliberately the same provider stack as upstream's `RootApp`, in the same order, so every upstream screen the
 * shell embeds finds the context it expects. Only the router differs. Upstream's `RootApp` is left untouched and
 * still roots the stock entry; when an upstream merge changes the stack here, the build's boot guard is what
 * makes the divergence loud (PHASE7 §3.1, S1 evidence).
 */

// '@tanstack/query-devtools' requires 'Proxy', which cannot be polyfilled for legacy browsers, and the devtools
// button takes d-pad focus on the TV.
const supportsReactQueryDevtools = window.Proxy && !browser.tv;

// Back closes an open MUI pop-up instead of leaving the page, and on the TV the remote can move inside one.
installDpadModals();

// Diagnostics: the times of slow openings (ip.9) and of row scrolling (ip.16) on the TV go to the server's log folder.
watchOpenings();
watchRowScrolling();
watchHomeStands();
// The first screen's answer, asked by the app's first script (ip.23), goes where Home's readers look.
fillHome();

/**
 * The stored query cache, written when the remote is quiet (TVR14).
 *
 * Upstream's persister copies the whole cache into IndexedDB, on the main thread, on every cache event: three copies for
 * one query that fetches once. A remote press that starts a read paid for them before its frame, and one server message
 * that invalidates many queries paid for them many times over (36% of the episode rail's busy time at 4x slowdown; review
 * 2026-12-11, gain 1). The cache itself stays, because a reload draws Home from it. Only the writing moves: the newest
 * snapshot is kept in memory and written at most once every `WRITE_EVERY_MS`, never within `KEY_REST_MS` of a key, and at
 * once when the page is hidden or left, so nothing is lost. Upstream's persister is wrapped here, not changed.
 */
const WRITE_EVERY_MS = 2000;
const KEY_REST_MS = 1000;
/** The newest snapshot not yet known to be in the store. */
let unwritten: PersistedClient | undefined;
/** The cache has changed since: a snapshot is taken only to be written, not at every change (ip.76). */
let changed = false;
const newest = () => {
    if (changed) {
        unwritten = { buster: __JF_BUILD_VERSION__, timestamp: Date.now(), clientState: dehydrate(queryClient, { shouldDehydrateQuery: storedAcrossStarts }) };
        changed = false;
    }
    return unwritten;
};
let writeTimer: ReturnType<typeof setTimeout> | undefined;
let lastKey = 0;

const stopTimer = () => {
    clearTimeout(writeTimer);
    writeTimer = undefined;
};

/**
 * A snapshot leaves `unwritten` only when its own write has succeeded (review 2026-12-12, P3-5). Until then a page left during
 * the write still has it to commit (`writeOnLeave`), and a write that fails leaves it for the next one. A write of an older
 * snapshot finishing late does not clear a newer one.
 */
const stored = (client: PersistedClient) => {
    if (unwritten === client) unwritten = undefined;
};

const write = (client: PersistedClient) => {
    persister.persistClient(client).then(() => stored(client), (error: unknown) => {
        console.warn('[JellyfinMod] the query cache was not stored', error);
    });
};

const writeWhenQuiet = () => {
    writeTimer = undefined;
    const rest = KEY_REST_MS - (performance.now() - lastKey);
    if (rest > 0) {
        writeTimer = setTimeout(writeWhenQuiet, rest);
        return;
    }
    const client = newest();
    if (client) write(client);
};

/**
 * Where upstream's persister keeps the cache (`utils/query/queryClient.ts`): idb-keyval's default database and store, under
 * upstream's own key. Named here only for the write below; should upstream move its cache, that write lands beside it and
 * a page left inside the quiet window loses those last seconds of cache again, nothing else. The build's boot guard
 * (`scripts/jellyfinmod-build/bootGuard.js`) fails when `queryClient.ts` or the installed idb-keyval changes, so the three
 * names are looked at again then.
 */
const CACHE_DATABASE = 'keyval-store';
const CACHE_STORE = 'keyval';
const CACHE_KEY = 'jellyfin-query-cache';
let cacheDatabase: IDBDatabase | undefined;
try {
    createStore(CACHE_DATABASE, CACHE_STORE)('readonly', store => {
        cacheDatabase = store.transaction.db;
    }).catch(() => undefined);
} catch {
    // No IndexedDB here: upstream's own writes are refused the same way, and the shell must still load.
}

/**
 * The page is hidden or left with a snapshot not yet written. Upstream's write does not survive leaving: its transaction
 * commits only after a callback the closing page never runs (Chromium 153: lost on a reload, on navigating away and on
 * close). A put committed explicitly inside the handler does, so that is what is issued here; an engine without `commit`
 * (before Chromium 76) gets upstream's write, the best it can do.
 */
const writeOnLeave = () => {
    const client = newest();
    if (!client) return;
    stopTimer();
    try {
        if (!cacheDatabase || typeof IDBTransaction.prototype.commit !== 'function') throw new Error('no explicit commit');
        const transaction = cacheDatabase.transaction(CACHE_STORE, 'readwrite');
        transaction.oncomplete = () => stored(client);
        // Refused after this handler has returned (the store is full, the database is closing). A page that was only hidden is
        // still here, so upstream's write tries again; the snapshot is kept either way.
        transaction.onabort = () => write(client);
        transaction.objectStore(CACHE_STORE).put(client, CACHE_KEY);
        transaction.commit();
    } catch {
        write(client);
    }
};

/**
 * Whole shows are not stored with the rest: the TV read them all back as the app started, before Home (0.64 s of its start on the G2), and
 * a card at rest reads its show again anyway (ip.30). Nor are a title's rows: what changed while the app was closed would never reach them;
 * nor TMDB titles, which the plugin keeps itself (tm2.r5).
 */
const NOT_STORED = ['SeriesEpisodes', 'EntryDetail', 'CoveredEpisodeFiles', 'EpisodeItem', 'TitleRow', 'DiscoverTitle'];
const notStored = (queryKey: QueryKey) => queryKey[0] === 'JellyfinMod' && NOT_STORED.includes(queryKey[3] as string);

const quietPersister: Persister = {
    persistClient: () => {
        changed = true;
        if (writeTimer === undefined) writeTimer = setTimeout(writeWhenQuiet, WRITE_EVERY_MS);
        return Promise.resolve();
    },
    // What an earlier build stored and this one does not is left out too.
    restoreClient: async () => {
        const client = await persister.restoreClient();
        return client && { ...client, clientState: { ...client.clientState, queries: client.clientState.queries.filter(({ queryKey }) => !notStored(queryKey)) } };
    },
    // A cleared store must not get an older snapshot written back over it.
    removeClient: () => {
        stopTimer();
        unwritten = undefined;
        changed = false;
        return persister.removeClient();
    }
};

const storedAcrossStarts = (query: Query) => defaultShouldDehydrateQuery(query) && !notStored(query.queryKey);

window.addEventListener('keydown', () => {
    lastKey = performance.now();
}, true);
window.addEventListener('pagehide', writeOnLeave);
document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') writeOnLeave();
});

const ModApp = () => (
    <PersistQueryClientProvider
        client={queryClient}
        persistOptions={{
            buster: __JF_BUILD_VERSION__,
            persister: quietPersister,
            // Nothing at each change, which only says that there is one (`newest`).
            dehydrateOptions: { shouldDehydrateQuery: () => false, shouldDehydrateMutation: () => false }
        }}
    >
        <ApiProvider>
            <UserSettingsProvider>
                <WebConfigProvider>
                    <QueryClientEventHandler />
                    <JellyfinModQueryClientEventHandler />
                    <DownloadMarks />
                    <CardGetRelease />
                    <LibrariesAhead />
                    <WatchedHint />
                    <ModAppRouter />
                </WebConfigProvider>
            </UserSettingsProvider>
        </ApiProvider>
        {supportsReactQueryDevtools && !layoutManager.tv && (
            <ReactQueryDevtools initialIsOpen={false} />
        )}
    </PersistQueryClientProvider>
);

export default ModApp;
