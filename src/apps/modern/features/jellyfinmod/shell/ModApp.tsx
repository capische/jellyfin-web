import { ReactQueryDevtools } from '@tanstack/react-query-devtools';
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
import WatchedHint from '../integration/watchedHint';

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
let unwritten: PersistedClient | undefined;
let writeTimer: ReturnType<typeof setTimeout> | undefined;
let lastKey = 0;

const takeUnwritten = () => {
    clearTimeout(writeTimer);
    writeTimer = undefined;
    const client = unwritten;
    unwritten = undefined;
    return client;
};

const write = (client: PersistedClient) => {
    persister.persistClient(client).catch((error: unknown) => {
        console.warn('[JellyfinMod] the query cache was not stored', error);
    });
};

const writeWhenQuiet = () => {
    const rest = KEY_REST_MS - (performance.now() - lastKey);
    if (rest > 0) {
        writeTimer = setTimeout(writeWhenQuiet, rest);
        return;
    }
    const client = takeUnwritten();
    if (client) write(client);
};

/**
 * Where upstream's persister keeps the cache (`utils/query/queryClient.ts`): idb-keyval's default database and store, under
 * upstream's own key. Named here only for the write below; should upstream move its cache, that write lands beside it and
 * a page left inside the quiet window loses those last seconds of cache again, nothing else.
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
    const client = takeUnwritten();
    if (!client) return;
    try {
        if (!cacheDatabase || typeof IDBTransaction.prototype.commit !== 'function') throw new Error('no explicit commit');
        const transaction = cacheDatabase.transaction(CACHE_STORE, 'readwrite');
        transaction.objectStore(CACHE_STORE).put(client, CACHE_KEY);
        transaction.commit();
    } catch {
        write(client);
    }
};

const quietPersister: Persister = {
    persistClient: client => {
        unwritten = client;
        if (writeTimer === undefined) writeTimer = setTimeout(writeWhenQuiet, WRITE_EVERY_MS);
        return Promise.resolve();
    },
    restoreClient: persister.restoreClient,
    // A cleared store must not get an older snapshot written back over it.
    removeClient: () => {
        takeUnwritten();
        return persister.removeClient();
    }
};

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
            persister: quietPersister
        }}
    >
        <ApiProvider>
            <UserSettingsProvider>
                <WebConfigProvider>
                    <QueryClientEventHandler />
                    <JellyfinModQueryClientEventHandler />
                    <DownloadMarks />
                    <CardGetRelease />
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
