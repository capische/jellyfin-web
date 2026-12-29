import { OutboundWebSocketMessageType } from '@jellyfin/sdk/lib/websocket';
import focusManager from 'components/focusManager';
import layoutManager from 'components/layoutManager';
import loading from 'components/loading/loading';
import { ServerConnections } from 'lib/jellyfin-apiclient';
import { queryClient } from 'utils/query/queryClient';
import { breath, freshItemRead, itemRead, SILENT_MS } from './sharedItemRead';
import { renderComponent } from 'utils/reactUtils';

import { getEntries, getEntry } from '../api/modApi';
import { nativeItemFacts, nativeItemKey, prefetchNativeEntry, prefetchSeasonEpisodes } from '../hooks/useEntries';
import NativeEntryDetails, { mediaSourcesKey } from '../components/NativeEntryDetails';
import { redesignedPage } from '../design/Root';
import { TitleFailed } from '../design/TitleFailed';
import { TITLE_REFRESH } from '../design/titleModel';
import { backdropSize } from '../utils/preparedSizes';
import { TITLE_FOLLOW } from './followEpisode';
import { clearTitleFirst, endOpening, firstFrame, openingOf, openMore, titleFirst } from './titleFirst';
import { libraryChanges } from './libraryChanges';
import { keepTitle, sameAsKept, shareRead } from './titlePreload';
import { prefetchItemRatings } from '../components/NativeRatingsLine';
import { moveShuffle } from './shuffleMenu';
import { compactId, holdTitleTemplate, openedType } from './titleOpening';
import { titlePage, clearTitlePage } from './titlePage';
import { playerChanged, resetTracks, titleSlot, titleState } from './titleState';
import { playbackManager } from 'components/playback/playbackmanager';
import Events from 'utils/events';
import { getItemBackdropImageUrl } from 'lib/jellyfin-apiclient/utils/backdropImage';
import { clearBackdrop } from 'components/backdrop/backdrop';
import libraryMenu from 'scripts/libraryMenu';

/**
 * A native item that no longer exists (for example after reclaim) opens its catalog entry instead of an
 * endless spinner, or says plainly that it is unavailable (P3.T14, `tell`). `isCurrent` says whether this page visit is still
 * the one on screen; after the lookup it is asked again, so a lookup that lands after the user moved on neither
 * redirects nor touches the loading indicator (whole-review chunk 4c, P2 5). `until`: when the page's opening has taken long enough (`SILENT_MS`).
 */
async function handleMissingNativeItem(params, until, isCurrent, tell) {
    const inTime = () => ({ timeout: Math.max(1, Math.ceil(until - performance.now())) });
    const client = params.serverId ? ServerConnections.getApiClient(params.serverId) : ServerConnections.currentApiClient();
    const api = client && ServerConnections.getApi(client.serverId());
    try {
        const entries = api ? await getEntries(api, { jellyfinItemId: params.id, limit: 1 }, inTime()) : null;
        // Only the entry read by itself names its placeholder.
        const entry = entries?.items[0] && (await getEntry(api, entries.items[0].id, inTime())).entry;
        if (!isCurrent()) return;
        // An entry that still names this item would open it again, and so without end (ip.62).
        const opens = entry && (entry.jellyfinItemId || entry.placeholderItemId);
        if (entry && !(opens && compactId(opens) === compactId(params.id))) {
            window.location.replace('#/details?entryId=' + encodeURIComponent(entry.id)
                + '&serverId=' + encodeURIComponent(client.serverId()));
            return;
        }
    } catch (lookupError) {
        console.error('[JellyfinMod] Could not look up the entry for a missing item', lookupError);
    }

    if (isCurrent()) tell();
}

/** The type of an item read before. Its page's entry is asked for meanwhile, as the page would have (P1.FU16): the page waits for the type. */
export const seenType = (client, id) => {
    const api = ServerConnections.getApi(client.serverId());
    const userId = client.getCurrentUserId();
    prefetchNativeEntry(api, userId, id);
    return queryClient.getQueryData(nativeItemKey(api, userId, id))?.Type;
};

/**
 * A native title's page. `own`: a movie's, a series', a season's or an episode's, all of it drawn from its item (ip.45). Without it upstream's
 * controller runs beside this one, on its template: a person's page is painted from that, and the other types are upstream's own.
 */
export default function initializeNativeEntryDetails(view, params, own = false) {
    let mount;
    let unmount;
    let undoShuffle;
    let generation = 0;
    /** Takes away what says that the title could not be read (`fail`). */
    let unfail;
    const clearFailure = () => {
        unfail?.();
        unfail = undefined;
    };
    /** What the page shows for its item: the plugin's parts. */
    const unmountItem = () => {
        unmount?.();
        unmount = undefined;
        mount?.remove();
        mount = undefined;
    };
    // The type of a season's or an episode's page opened redesigned, which it stays in a window made narrower (`TitlePage.tsx`).
    let laidOut;
    const redesigned = type => type === laidOut || redesignedPage(type);
    const hide = () => {
        laidOut = undefined;
        clearTitlePage(view);
        // Upstream sets the title's Backdrop on the whole window, under the painted page; left there it shows for the frames
        // between this page and the next (the user, 2026-11-25: "the background blinks" on a click in Cast).
        clearBackdrop();
        generation++;
        clearFailure();
        unmountItem();
        undoShuffle?.();
        undoShuffle = undefined;
    };
    /**
     * Whether the user a read was made for is still the one signed in to its server: a read that answers after a sign-out writes
     * no cache, so another user's item never lands under their name (Codex Astra review of the web, P2 8).
     */
    const stillSignedIn = (client, userId) => !!userId && client.getCurrentUserId() === userId;
    const remember = (client, userId, item, asked) => {
        if (!stillSignedIn(client, userId)) return;
        // A redesigned page's text and picture for its next first frame (ip.13); its state is read fresh. The other pages draw
        // from the whole item as last read.
        if (redesigned(item.Type)) keepTitle(client, item, asked);
        else queryClient.setQueryData([...nativeItemKey(ServerConnections.getApi(client.serverId()), userId, params.id), 'Seen'], item);
    };
    /**
     * Back to a title page the view cache kept (Instant pages, ip.4; the user's decision, 2026-12-16): the page is shown as it was
     * left, with its focus, and only the item is read again, in place, so Resume, the time left and the watched mark are current.
     */
    // Each item's user data changes seen while the page is shown: a read that began before one is older than what the socket
    // brought (Astra re-review of the web, P2 5).
    const userDataChanges = new Map();
    const changesOf = id => userDataChanges.get(compactId(id)) ?? 0;
    /** The file chosen in the page's Video list. */
    const chosenFile = () => compactId(titleState(view).choice?.source);
    const refresh = () => {
        const client = params.serverId ? ServerConnections.getApiClient(params.serverId) : ServerConnections.currentApiClient();
        if (!client || !params.id) return;
        const visit = generation;
        const routeChanges = changesOf(params.id);
        const userId = client.getCurrentUserId();
        const asked = libraryChanges();
        freshItemRead(client, userId, params.id).then(fresh => {
            // A change of the item seen while this read was on its way started a newer read, which draws instead.
            if (visit !== generation || !fresh || !stillSignedIn(client, userId) || changesOf(params.id) !== routeChanges) return;
            remember(client, userId, fresh, asked);
            shareRead(client, fresh, asked);
            titlePage(view, fresh.Type, getItemBackdropImageUrl(client, fresh, backdropSize()) ?? '', fresh);
            // A series page's episodes hold each one's position and watched mark, which its Resume sends (Codex Astra review of the
            // web, P1 2): they are read again too, in place, keeping the selected episode.
            // So are those of a season's and an episode's page.
            // So is the chosen file's own item, when it is another version (Codex Astra review of the web, P2 4).
            const seriesId = fresh.Type === 'Series' ? fresh.Id : redesigned(fresh.Type) && fresh.SeriesId;
            const ownKey = ['JellyfinMod', ServerConnections.getApi(client.serverId())?.basePath, userId];
            const chosen = chosenFile();
            // The page's own episode has just been read; another show's is another page's.
            queryClient.invalidateQueries({ queryKey: [...ownKey, 'EpisodeItem'], predicate: ({ queryKey, state }) => queryKey[4] !== fresh.Id
                && (compactId(queryKey[4]) === chosen || !!seriesId && state.data?.SeriesId === seriesId) }).catch(() => undefined);
            if (!seriesId) return;
            for (const surface of ['SeriesEpisodes', 'CoveredEpisodeFiles']) {
                queryClient.invalidateQueries({ queryKey: [...ownKey, surface, seriesId] }).catch(() => undefined);
            }
        }, () => undefined);
    };
    // The server may save the player's last position after Back has read the item: while the kept page is shown, a change to its
    // item's user data reads it again.
    let unwatch;
    const watchUserData = () => {
        unwatch?.();
        const client = params.serverId ? ServerConnections.getApiClient(params.serverId) : ServerConnections.currentApiClient();
        unwatch = client?.subscribe?.([OutboundWebSocketMessageType.UserDataChanged], ({ Data }) => {
            if (compactId(Data?.UserId) !== compactId(client.getCurrentUserId())) return;
            const changed = (Data?.UserDataList ?? []).map(userData => compactId(userData.ItemId));
            for (const id of changed) userDataChanges.set(id, changesOf(id) + 1);
            if (changed.includes(compactId(params.id)) || changed.includes(chosenFile())) refresh();
        });
    };
    // Leaving keeps the page: its React trees stay for Back. Only the window's backdrop goes, which upstream sets on the whole
    // window under a person's painted page (the user, 2026-11-25: "the background blinks" on a click in Cast); its restore puts it back.
    // A read still on its way belongs to the visit that ended: it no longer draws a first frame, paints or redirects (Codex Astra
    // review of the web, P2 7). Back to a page that was built reads its item again (`refresh`); one left before it was built is
    // built again.
    //
    // The control the remote was last on goes with it: the view cache keeps the one focused as the page goes, which by then is the
    // next title's first frame's, and Back from the show or the season went to the first link, not the one pressed (ds.t29).
    /** This visit's opening: a view the cache drops later has no part in a newer one of the same title. */
    let opened;
    let lastFocused;
    let leftOn;
    const noteFocus = event => {
        lastFocused = event.target;
    };
    const onPlayer = () => playerChanged(view);
    /** The spinner is up for this page's item: it goes with the page too, but never one another part has put up (the player's). */
    let awaited = false;
    const loaded = () => {
        if (awaited) loading.hide();
        awaited = false;
    };
    const leave = () => {
        Events.off(playbackManager, 'playerchange', onPlayer);
        leftOn = lastFocused;
        generation++;
        endOpening(opened);
        opened = undefined;
        unwatch?.();
        unwatch = undefined;
        clearBackdrop();
        if (own) libraryMenu.setTransparentMenu(false);
        loaded();
    };
    /** The server did not give the item: the page says so, with Retry, in place of an endless spinner (ip.62); `gone`: the library has it no more. */
    const fail = (gone = false) => {
        endOpening(openingOf(params.id));
        clearFailure();
        if (own) loaded();
        else loading.hide();
        const host = document.createElement('div');
        host.className = 'jfmod-dsTitleHost';
        // Upstream's empty template goes meanwhile: its logo's place lies over the button.
        const rest = Array.from(view.children);
        for (const part of rest) part.style.setProperty('display', 'none', 'important');
        view.prepend(host);
        // Upstream's page of an unknown type is opened again whole: a title's own page may be what the answer asks for.
        const unmountFailure = renderComponent(TitleFailed, { gone, retry: () => (own ? show(undefined, true) : window.location.reload()) }, host);
        unfail = () => {
            unmountFailure();
            host.remove();
            for (const part of rest) part.style.removeProperty('display');
        };
        if (layoutManager.tv) focusManager.focus(host.querySelector('.btn'));
    };
    /** `again`: asked anew, not shared with a read that has not answered. */
    const show = async (event, again = false) => {
        if (own) {
            libraryMenu.setTransparentMenu(!layoutManager.mobile);
            libraryMenu.setTitle('');
        }
        if (event?.detail?.isRestored && mount) {
            clearTitleFirst();
            if (layoutManager.tv && leftOn?.isConnected && document.activeElement !== leftOn) focusManager.focus(leftOn);
            resetTracks(view);
            refresh();
            watchUserData();
            Events.on(playbackManager, 'playerchange', onPlayer);
            return;
        }
        hide();
        // Retry shows the page again without its having left.
        Events.off(playbackManager, 'playerchange', onPlayer);
        Events.on(playbackManager, 'playerchange', onPlayer);
        if (own) {
            awaited = true;
            loading.show();
        } else {
            holdTitleTemplate(view);
        }
        const currentGeneration = generation;
        const client = params.serverId ? ServerConnections.getApiClient(params.serverId) : ServerConnections.currentApiClient();
        const api = client && ServerConnections.getApi(client.serverId());
        if (!api || !params.id) return;
        const userId = client.getCurrentUserId();
        // The page's entry is read from the moment the route is known, beside upstream's own loading, not after the reads
        // below (P1.FU16). A season's own id finds no entry; its series' is read once its series is known.
        prefetchNativeEntry(api, userId, params.id);
        // An item seen before (or a season listed on its series' page) is not waited for: the page
        // draws at once from what it knows, and a read that finds the item gone still takes the page over (P1.FU16).
        const itemKey = nativeItemKey(api, userId, params.id);
        const known = queryClient.getQueryData(itemKey);
        // The whole item as last read: a title seen before draws its page from it at once, instead of the page without an item
        // (the poster head and the Seasons row) until this visit's read answers (the user, 2026-11-25).
        const seenKey = [...itemKey, 'Seen'];
        const seen = known && queryClient.getQueryData(seenKey);
        let arrived = false;
        const until = performance.now() + SILENT_MS;
        const missing = error => {
            // A page drawn from the item as last read stays when the server only failed.
            if (currentGeneration !== generation || error?.status !== 404 && seen) return;
            hide();
            const visit = generation;
            if (error?.status === 404) handleMissingNativeItem(params, until, () => visit === generation, () => fail(true));
            else fail();
        };
        // A movie's or a series' page stands at once as its first frame, the text and the picture where they are known (ip.12): the
        // type comes from the page's facts or the card it was opened from, else with the item. The rest is built once it is painted.
        const opening = known?.Type ?? openedType(params.id);
        titleFirst(params.id, opening, client, view);
        opened = openingOf(params.id);
        const asked = libraryChanges();
        const fullItem = (again ? freshItemRead : itemRead)(client, userId, params.id).then(item => sameAsKept(client, item));
        // The plugin rates only movies and series (Ratings/Items answers a season, an episode or a person with none): a redesigned
        // season's and episode's page shows its series' ratings (ds.t29), the others read none (Codex Astra's performance review, A1).
        const partOf = facts => (redesignedPage(facts?.Type) && facts.Type !== 'Series' ? facts.SeriesId : undefined);
        const ratedOf = facts => (partOf(facts) ? { id: facts.SeriesId, type: 'Series' } : { id: params.id, type: facts?.Type ?? null });
        const isRated = facts => ['Movie', 'Series'].includes(ratedOf(facts).type);
        const seriesEntry = part => prefetchNativeEntry(api, userId, part.SeriesId, part.Type === 'Episode' ? params.id : undefined);
        const paint = full => {
            if (redesignedPage(full.Type) && partOf(full)) laidOut = full.Type;
            loaded();
            clearFailure();
            titlePage(view, full.Type, getItemBackdropImageUrl(client, full, backdropSize()) ?? '', full);
        };
        // Its answer still opens the page when it comes.
        const silent = own && setTimeout(() => {
            if (currentGeneration === generation && awaited) fail();
        }, SILENT_MS);
        const told = () => clearTimeout(silent);
        fullItem.then(told, told);
        const read = fullItem.then(async fresh => {
            if (currentGeneration === generation) clearFailure();
            if (currentGeneration === generation && fresh) {
                const painted = firstFrame(client, fresh, asked, view);
                opened = openingOf(params.id);
                await painted;
            }
            arrived = true;
            if (currentGeneration === generation && fresh) paint(fresh);
            const facts = nativeItemFacts(fresh);
            // An answer after Retry, or after the page went or moved to another episode, writes nothing over what was read since.
            if (currentGeneration !== generation || !stillSignedIn(client, userId)) return facts;
            queryClient.setQueryData(itemKey, facts);
            // The files' streams are in this visit's read: the file chooser takes them instead of reading the item again (ip.15).
            if (fresh?.MediaSources) queryClient.setQueryData(mediaSourcesKey(api, userId, params.id), fresh.MediaSources);
            if (fresh) remember(client, userId, fresh, asked);
            return facts;
        });
        // Behind its first frame the page waits for the read: what the viewer watched and what is on disk are never an older read's.
        const listed = redesignedPage(opening) ? undefined : known;
        if (listed) read.catch(missing);
        // The ratings (`HeadRatings` in TitlePage.tsx) are read beside the page's own reads; nothing waits for them.
        const askRatings = facts => {
            if (isRated(facts)) prefetchItemRatings(api, userId, ratedOf(facts).id).catch(() => undefined);
        };
        // Before the type is known a title is asked for as if it were rated.
        const early = known?.Type ? known : { Type: opening ?? 'Movie' };
        askRatings(early);
        let item;
        let user;
        try {
            [item, user] = await Promise.all([listed ?? read, client.getCurrentUser()]);
        } catch (error) {
            if (currentGeneration !== generation) return;
            if (error?.status === 404) await handleMissingNativeItem(params, until, () => currentGeneration === generation, () => fail(true));
            else fail();
            return;
        }
        if (currentGeneration !== generation) return;
        if (seen && !arrived) paint(seen);
        else titlePage(view, item?.Type);
        // The head draws Watched, Favourite and Resume from the item (ip.17): it follows the item's user data while shown.
        if (own) watchUserData();
        if (ratedOf(item).id !== ratedOf(early).id) askRatings(item);
        if (item?.SeriesId && (item.Type === 'Season' || partOf(item))) seriesEntry(item);
        // The older season page's own list (`SeasonList.tsx`).
        if (item?.Type === 'Season' && !partOf(item)) prefetchSeasonEpisodes(api, userId, item);
        // Shuffle stays in the header only for shows watched in any order; elsewhere it moves into More (P1.FU12).
        undoShuffle = moveShuffle(view, item, client);
        // Apart from the page's own drawing, so a key is served between them (ip.33).
        await breath();
        if (currentGeneration !== generation) return;
        mountItem(item, user, client, api);
    };
    /** The plugin's parts for the page's item, in the head's slots. */
    function mountItem(item, user, client, api) {
        mount = document.createElement('div');
        mount.className = 'jfmod-nativeEntryDetails';
        titleSlot(view, 'augment').appendChild(mount);
        // The file chooser, Download, the retention countdown and the items of More are placed by the component itself (`titleState.ts`).
        unmount = renderComponent(NativeEntryDetails, {
            api,
            userId: client.getCurrentUserId(),
            serverId: client.serverId(),
            itemId: params.id,
            // A season page looks its series' entry up and opens the picker for its own season.
            itemType: item?.Type,
            seriesId: item?.SeriesId,
            seasonNumber: item?.IndexNumber,
            isAdmin: !!user?.Policy?.IsAdministrator,
            ownRow: redesigned(item?.Type) && !!item?.SeriesId,
            view
        }, mount);
        openMore();
    }
    /**
     * An episode's page moved along its row (ds.t29, `followEpisode.ts`): it is that episode's now. Only what hangs on the item is
     * mounted again; the ratings are the show's and stay. What was still on its way for the last episode is dropped.
     */
    const follow = async ({ detail: item }) => {
        const client = params.serverId ? ServerConnections.getApiClient(params.serverId) : ServerConnections.currentApiClient();
        const api = client && ServerConnections.getApi(client.serverId());
        if (!api) return;
        generation++;
        const visit = generation;
        unmountItem();
        params.id = item.Id;
        const userId = client.getCurrentUserId();
        prefetchNativeEntry(api, userId, item.Id);
        queryClient.setQueryData(nativeItemKey(api, userId, item.Id), nativeItemFacts(item));
        if (item.MediaSources) queryClient.setQueryData(mediaSourcesKey(api, userId, item.Id), item.MediaSources);
        remember(client, userId, item);
        titlePage(view, item.Type, getItemBackdropImageUrl(client, item, backdropSize()) ?? '', item);
        const user = await client.getCurrentUser();
        if (visit === generation) mountItem(item, user, client, api);
    };
    const destroy = () => {
        leave();
        hide();
        view.removeEventListener('focusin', noteFocus);
        view.removeEventListener('viewshow', show);
        view.removeEventListener('viewbeforehide', leave);
        view.removeEventListener('viewdestroy', destroy);
        view.removeEventListener(TITLE_REFRESH, refresh);
        view.removeEventListener(TITLE_FOLLOW, follow);
    };
    view.addEventListener('focusin', noteFocus);
    view.addEventListener('viewshow', show);
    view.addEventListener('viewbeforehide', leave);
    view.addEventListener('viewdestroy', destroy);
    // The head's More changed the item (an edit, a metadata refresh): read it again in place (ip.17, `titleCommands.ts`).
    view.addEventListener(TITLE_REFRESH, refresh);
    view.addEventListener(TITLE_FOLLOW, follow);
}
