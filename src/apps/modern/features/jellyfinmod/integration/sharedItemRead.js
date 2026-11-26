/**
 * A native title page's full item, read once per visit (Codex Astra's performance review, A6): the mod's page and upstream's
 * item detail controller both ask for it as the page opens. The same server, user and item share the request while it is in
 * flight; once it has answered, the next ask reads again, so a later reload is fresh.
 */
const reads = new Map();

export const sharedItemRead = (apiClient, userId, itemId) => {
    const key = [apiClient.serverId(), userId, itemId].join('|');
    let read = reads.get(key);
    if (!read) {
        read = apiClient.getItem(userId, itemId);
        reads.set(key, read);
        const forget = () => {
            if (reads.get(key) === read) reads.delete(key);
        };
        read.then(forget, forget);
    }
    return read;
};
