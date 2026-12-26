import { onLibraryChange } from './libraryChanges';

/**
 * A native title page's full item, read once per visit (Codex Astra's performance review, A6): the mod's page and upstream's
 * item detail controller both ask for it as the page opens. The same server, user and item share the request while it is in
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
    const read = { request: apiClient.getItem(userId, itemId), answered: false, taken: false };
    reads.set(key, read);
    read.forget = () => {
        if (reads.get(key) === read) reads.delete(key);
    };
    read.request.then(() => {
        read.answered = true;
        if (keepMs && !read.taken) setTimeout(read.forget, keepMs);
        else read.forget();
    }, read.forget);
    return read;
};

/** The mod's own page: the item as soon as it is there. */
export const itemRead = (apiClient, userId, itemId) => {
    const key = keyOf(apiClient, userId, itemId);
    const read = reads.get(key) ?? start(key, apiClient, userId, itemId);
    read.taken = true;
    // Taken after it answered: upstream's controller asks in the same turn as the mod's page, and nothing later shares it.
    if (read.answered) setTimeout(read.forget);
    return read.request;
};

/** @type {((itemId: string) => Promise<void> | undefined) | undefined} */
let held;
/** `until(itemId)` gives the promise upstream's controller waits for before it builds its page (`titleFirst.tsx`, ip.12). */
export const holdStockRead = until => {
    held = until;
};

/** Lets the remote's keys and the next frame in between two parts of a page's work (ip.33). */
export const breath = () => new Promise(resolve => {
    setTimeout(resolve);
});

/** Upstream's item detail controller: the same read, once the page's first frame has been painted, and not in one go with the mod's own page. */
export const sharedItemRead = (apiClient, userId, itemId) => itemRead(apiClient, userId, itemId)
    .then(item => Promise.resolve(held?.(itemId)).then(breath).then(() => item));

/** The item as it is now, never an earlier read's answer: a kept page shown again, or its user data changed. */
export const freshItemRead = (apiClient, userId, itemId) => {
    reads.delete(keyOf(apiClient, userId, itemId));
    return itemRead(apiClient, userId, itemId);
};

/** A click that opens the item's page. Always a new read, so what was changed since the last one shows. */
export const openItemRead = (apiClient, userId, itemId) =>
    start(keyOf(apiClient, userId, itemId), apiClient, userId, itemId, KEEP_MS).request;
