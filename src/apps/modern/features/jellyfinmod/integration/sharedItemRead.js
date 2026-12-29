import { onLibraryChange } from './libraryChanges';

/** A server that has not answered for this long is taken as one that failed. */
export const SILENT_MS = 15_000;

/**
 * A native title page's full item, read once per visit (Codex Astra's performance review, A6): what opens the page and what draws it
 * both ask for it, and on a page of another type (a person, a collection) upstream's item detail controller too. The same server, user and item share the request while it is in
 * flight; once it has answered, the next ask reads again, so a later reload is fresh.
 *
 * The click that opens the page starts the read (ip.7, `titlePage.ts`), which may answer before the page asks: that answer is
 * kept for the page, for two seconds at most, and forgotten as soon as the page has taken it.
 */
const reads = new Map();
// One still under way may answer with what has changed since: the next ask reads again.
onLibraryChange(() => reads.clear());
const KEEP_MS = 2000;
const keyOf = (apiClient, userId, itemId) => [apiClient.serverId(), userId, itemId].join('|');

const start = (key, apiClient, userId, itemId, keepMs) => {
    const read = { request: apiClient.getItem(userId, itemId), answered: false, taken: false, keepMs };
    reads.set(key, read);
    read.forget = () => {
        if (reads.get(key) === read) reads.delete(key);
    };
    read.request.then(() => {
        read.answered = true;
        if (!read.keepMs || read.taken) read.forget();
        else if (read.keepMs !== Infinity) setTimeout(read.forget, read.keepMs);
    }, read.forget);
    return read;
};

/** The page's item, for the mod's page and for upstream's controller beside it. */
export const itemRead = (apiClient, userId, itemId) => {
    const key = keyOf(apiClient, userId, itemId);
    const read = reads.get(key) ?? start(key, apiClient, userId, itemId);
    read.taken = true;
    // Taken after it answered: upstream's controller asks in the same turn as the mod's page, and nothing later shares it.
    if (read.answered) setTimeout(read.forget);
    return read.request;
};

/** The read of a page opened by its address, whose type says which page it is (`DetailsPage.tsx`): it waits for that page's code. */
export const routeItemRead = (apiClient, userId, itemId) =>
    start(keyOf(apiClient, userId, itemId), apiClient, userId, itemId, Infinity).request;

/** Lets the remote's keys and the next frame in between two parts of a page's work (ip.33). */
export const breath = () => new Promise(resolve => {
    setTimeout(resolve);
});

/** The item as it is now, never an earlier read's answer: a kept page shown again, or its user data changed. */
export const freshItemRead = (apiClient, userId, itemId) => {
    const key = keyOf(apiClient, userId, itemId);
    const older = reads.get(key);
    if (older) older.replaced = true;
    reads.delete(key);
    return itemRead(apiClient, userId, itemId);
};

/**
 * The read of a card just selected on a computer (`titlePreload.ts`), which a click that comes before its answer takes over (ip.61).
 * Nothing when the item was read anew meanwhile (Retry): that answer is newer.
 */
export const aheadItemRead = (apiClient, userId, itemId) => {
    const key = keyOf(apiClient, userId, itemId);
    const read = reads.get(key) ?? start(key, apiClient, userId, itemId);
    read.ahead = true;
    return read.request.then(item => (read.replaced ? undefined : item));
};

/** A click that opens the item's page. A new read, so what was changed since the last one shows, unless the selection's is still under way. */
export const openItemRead = (apiClient, userId, itemId) => {
    const key = keyOf(apiClient, userId, itemId);
    const read = reads.get(key);
    if (!read?.ahead || read.answered) return start(key, apiClient, userId, itemId, KEEP_MS).request;
    read.keepMs = KEEP_MS;
    return read.request;
};
