import { OutboundWebSocketMessageType } from '@jellyfin/sdk/lib/websocket';
import focusManager from 'components/focusManager';
import layoutManager from 'components/layoutManager';
import loading from 'components/loading/loading';
import { ServerConnections } from 'lib/jellyfin-apiclient';
import { queryClient } from 'utils/query/queryClient';
import { freshItemRead, itemRead } from './sharedItemRead';
import { renderComponent } from 'utils/reactUtils';

import { getEntries } from '../api/modApi';
import { nativeItemFacts, nativeItemKey, prefetchNativeChildren, prefetchNativeEntry } from '../hooks/useEntries';
import NativeEntryDetails, { mediaSourcesKey } from '../components/NativeEntryDetails';
import { redesignedPage } from '../design/Root';
import { TITLE_REFRESH } from '../design/titleModel';
import { TITLE_FOLLOW } from './followEpisode';
import { clearTitleFirst, endOpening, firstFrame, openingOf, openMore, titleFirst } from './titleFirst';
import { libraryChanges } from './libraryChanges';
import { keepTitle, keptTitle, sameAsKept, shareRead } from './titlePreload';
import { nativeRatingTitle } from '../utils/ratingLinks';
import NativeRatingsLine, { prefetchItemRatings } from '../components/NativeRatingsLine';
import TraktIndicator from '../components/TraktIndicator';
import { TRAKT_ITEM_TYPES } from '../constants/trakt';
import { observePlaceholderNote } from './placeholderNote';
import { moveShuffle } from './shuffleMenu';
import { holdTitleTemplate, openedType, TITLE_STOCK } from './titleOpening';
import { titlePage, clearTitlePage } from './titlePage';
import { getItemBackdropImageUrl } from 'lib/jellyfin-apiclient/utils/backdropImage';
import { clearBackdrop } from 'components/backdrop/backdrop';

import './placeholderPage.scss';

/** On a placeholder's page (an item with no file, P1.FU24, P1.FU30) upstream's Play, Replay and "Ends at" are hidden: nothing can play. */
const PLACEHOLDER_ATTRIBUTE = 'data-jfmod-placeholder';

/**
 * A native item that no longer exists (for example after reclaim) opens its catalog entry instead of an
 * endless spinner, or says plainly that it is unavailable (P3.T14). `isCurrent` says whether this page visit is still
 * the one on screen; after the lookup it is asked again, so a lookup that lands after the user moved on neither
 * redirects nor touches the loading indicator (whole-review chunk 4c, P2 5).
 */
async function handleMissingNativeItem(view, params, error, isCurrent) {
    endOpening(openingOf(params.id));
    view.classList.add(TITLE_STOCK);
    if (error?.status !== 404 || !params.id) return;
    const client = params.serverId ? ServerConnections.getApiClient(params.serverId) : ServerConnections.currentApiClient();
    const api = client && ServerConnections.getApi(client.serverId());
    try {
        const entries = api ? await getEntries(api, { jellyfinItemId: params.id, limit: 1 }) : null;
        if (!isCurrent()) return;
        const entry = entries?.items[0];
        if (entry) {
            window.location.replace('#/details?entryId=' + encodeURIComponent(entry.id)
                + '&serverId=' + encodeURIComponent(client.serverId()));
            return;
        }
    } catch (lookupError) {
        console.error('[JellyfinMod] Could not look up the entry for a missing item', lookupError);
    }

    if (!isCurrent()) return;
    loading.hide();
    const content = view.querySelector('.detailPageContent') ?? view;
    const message = document.createElement('p');
    message.className = 'jfmod-nativeUnavailable padded-left padded-right';
    message.textContent = 'This item is no longer in the library. ';
    const link = document.createElement('a');
    link.href = '#/home';
    link.textContent = 'Open Home';
    message.appendChild(link);
    content.prepend(message);
}

export default function initializeNativeEntryDetails(view, params) {
    // The plugin's note for native apps never shows here: the page has its own marks (P1.FU31).
    const stopNote = observePlaceholderNote(view);
    let mount;
    let traktMount;
    let ratingsMount;
    let unmount;
    let unmountTrakt;
    let undoShuffle;
    let unmountRatings;
    let ratingsRowWatch;
    let generation = 0;
    /** What the page shows for its item: the plugin's parts and the Trakt mark. */
    const unmountItem = () => {
        unmount?.();
        unmount = undefined;
        unmountTrakt?.();
        unmountTrakt = undefined;
        traktMount?.remove();
        traktMount = undefined;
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
        unmountItem();
        undoShuffle?.();
        undoShuffle = undefined;
        ratingsRowWatch?.disconnect();
        ratingsRowWatch = undefined;
        unmountRatings?.();
        unmountRatings = undefined;
        ratingsMount?.remove();
        ratingsMount = undefined;
        view.removeAttribute(PLACEHOLDER_ATTRIBUTE);
    };
    /**
     * The ratings group (user decisions 10 and 13, 2026-10-08) lives in upstream's first metadata row, where the stock star and tomato
     * are. Upstream fills that row when it renders the item — before it focuses Play, which it does asynchronously — and
     * fills it again on later renders by replacing the row's content, which drops the group. A MutationObserver on the row
     * puts the same mount (and its React tree) back in place in the same microtask, before paint: the first time, before
     * Play has focus, so the reserved space is there from the first paint; on a refill, at the same place, giving focus back
     * to the group if the refill took it away (web review 2026-10-08, P2 2).
     */
    const watchRatingsRow = (rated, api, userId, title) => {
        const row = view.querySelector('[data-ds-slot="ratings"]') ?? view.querySelector('.detailRibbon .itemMiscInfo-primary');
        if (!row) return;
        ratingsMount = document.createElement('span');
        ratingsMount.className = 'jfmod-ratingsMount';
        const mountNode = ratingsMount;
        // Whether the group had focus when upstream's refill took it out. Focus moving elsewhere names where it went; a removal
        // does not, and the refill's MutationObserver (a microtask) runs before the timer that settles an unexplained loss
        // (a click on nothing, the window losing focus) once the group is back in the page.
        let focused = false;
        mountNode.addEventListener('focusin', () => {
            focused = true;
        });
        mountNode.addEventListener('focusout', event => {
            if (event.relatedTarget) {
                focused = false;
                return;
            }
            setTimeout(() => {
                if (mountNode.isConnected && !mountNode.contains(document.activeElement)) focused = false;
            });
        });
        const place = () => {
            if (!row.firstChild && !row.hasAttribute('data-ds-slot')) return;
            const before = row.querySelector('.starRatingContainer, .closedCaptionMediaInfoText, .mediaInfoCriticRating, .endsAt');
            if (mountNode.parentNode === row && (!before || mountNode.nextSibling === before)) return;
            row.insertBefore(mountNode, before);
            if (!unmountRatings) {
                unmountRatings = renderComponent(NativeRatingsLine, { api, userId, itemId: rated.id, knownType: rated.type, title,
                    itemType: Promise.resolve(rated.type) }, mountNode);
            } else if (focused && (!document.activeElement || document.activeElement === document.body)) {
                mountNode.querySelector('[data-jfmod-ratings-group]')?.focus({ preventScroll: true });
            }
        };
        ratingsRowWatch = new MutationObserver(place);
        ratingsRowWatch.observe(row, { childList: true });
        place();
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
    const compactId = id => String(id ?? '').replace(/-/g, '').toLowerCase();
    /**
     * Back to a title page the view cache kept (Instant pages, ip.4; the user's decision, 2026-12-16): the page is shown as it was
     * left, with its focus, and only the item is read again, in place, so Resume, the time left and the watched mark are current.
     * Upstream's controller missed the user data changes while hidden; the item's new user data is handed to it too.
     */
    // Each item's user data changes seen while the page is shown: a read that began before one is older than what the socket
    // brought, and upstream's own listener has applied that already (Astra re-review of the web, P2 5).
    const userDataChanges = new Map();
    const changesOf = id => userDataChanges.get(compactId(id)) ?? 0;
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
            titlePage(view, fresh.Type, getItemBackdropImageUrl(client, fresh, { maxWidth: window.innerWidth }) ?? '', fresh.MediaSources, fresh);
            // A series page's episodes hold each one's position and watched mark, which its Resume sends (Codex Astra review of the
            // web, P1 2): they are read again too, in place, keeping the selected episode.
            // So are those of a season's and an episode's page.
            const seriesId = fresh.Type === 'Series' ? fresh.Id : redesigned(fresh.Type) && fresh.SeriesId;
            if (seriesId) {
                const own = ['JellyfinMod', ServerConnections.getApi(client.serverId())?.basePath, userId];
                for (const surface of ['SeriesEpisodes', 'CoveredEpisodeFiles']) {
                    queryClient.invalidateQueries({ queryKey: [...own, surface, seriesId] }).catch(() => undefined);
                }
                // The page's own episode has just been read; another show's is another page's.
                queryClient.invalidateQueries({ queryKey: [...own, 'EpisodeItem'],
                    predicate: query => query.queryKey[4] !== fresh.Id && query.state.data?.SeriesId === seriesId }).catch(() => undefined);
            }
            // Upstream's controller takes the user data of the copy it holds, matched by item id as its own onUserDataChanged does:
            // with another version chosen in the Video list, that version's own is read (Codex Astra review of the web, P2 4).
            const handOver = item => {
                if (item?.UserData) view.dispatchEvent(new CustomEvent('ds-title-userdata', { detail: { itemId: item.Id, userData: item.UserData } }));
            };
            handOver(fresh);
            const chosen = view.querySelector('.selectSource')?.value;
            if (chosen && compactId(chosen) !== compactId(fresh.Id)) {
                const chosenChanges = changesOf(chosen);
                client.getItem(userId, chosen).then(version => {
                    if (visit === generation && stillSignedIn(client, userId) && changesOf(chosen) === chosenChanges) handOver(version);
                }, () => undefined);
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
            if (changed.includes(compactId(params.id))) refresh();
        });
    };
    // Leaving keeps the page: its React trees stay for Back. Only the window's backdrop goes, which upstream sets on the whole
    // window under the painted page (the user, 2026-11-25: "the background blinks" on a click in Cast); its restore puts it back.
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
    const leave = () => {
        leftOn = lastFocused;
        generation++;
        endOpening(opened);
        opened = undefined;
        unwatch?.();
        unwatch = undefined;
        clearBackdrop();
    };
    const show = async event => {
        if (event?.detail?.isRestored && mount) {
            clearTitleFirst();
            if (layoutManager.tv && leftOn?.isConnected && document.activeElement !== leftOn) focusManager.focus(leftOn);
            refresh();
            watchUserData();
            return;
        }
        hide();
        holdTitleTemplate(view);
        const currentGeneration = generation;
        const client = params.serverId ? ServerConnections.getApiClient(params.serverId) : ServerConnections.currentApiClient();
        const api = client && ServerConnections.getApi(client.serverId());
        const target = view.querySelector('.detailSectionContent');
        if (!api || !target || !params.id) return;
        const userId = client.getCurrentUserId();
        // The page's entry is read from the moment the route is known, beside upstream's own loading, not after the reads
        // below (P1.FU16). A season's own id finds no entry; its series' is read once its series is known.
        prefetchNativeEntry(api, userId, params.id);
        // Asked for here rather than read out of upstream's failure. Upstream's controller does its own
        // getItem and, when the item is gone (a reclaim, a library removal), logs and leaves the page empty;
        // reading that used to mean a patch inside its catch. Owning the route means asking the same question
        // ourselves. It costs one extra request per native detail page, which is the price of the patch
        // coming out (P7.S6, P3.T14). An item seen before (or a season listed on its series' page) is not waited for: the page
        // draws at once from what it knows, and a read that finds the item gone still takes the page over (P1.FU16).
        const itemKey = nativeItemKey(api, userId, params.id);
        const known = queryClient.getQueryData(itemKey);
        // The whole item as last read: a title seen before draws its page from it at once, instead of the page without an item
        // (the poster head and the Seasons row) until this visit's read answers (the user, 2026-11-25).
        const seenKey = [...itemKey, 'Seen'];
        const seen = known && queryClient.getQueryData(seenKey);
        let arrived = false;
        const missing = error => {
            if (error?.status !== 404 || currentGeneration !== generation) return;
            hide();
            const visit = generation;
            handleMissingNativeItem(view, params, error, () => visit === generation);
        };
        // A movie's or a series' page stands at once as its first frame, the text and the picture where they are known (ip.12): the
        // type comes from the page's facts or the card it was opened from, else with the item. The rest is built once it is painted.
        const opening = known?.Type ?? openedType(params.id);
        titleFirst(params.id, opening, client);
        opened = openingOf(params.id);
        const asked = libraryChanges();
        const fullItem = itemRead(client, userId, params.id).then(item => sameAsKept(client, item));
        // The plugin rates only movies and series (Ratings/Items answers a season, an episode or a person with none): a redesigned
        // season's and episode's page shows its series' ratings (ds.t29), the others read none (Codex Astra's performance review, A1).
        // The ratings' links take the series' own ids from its item where it is held, else from its entry, which the row reads anyway.
        const partOf = facts => (redesignedPage(facts?.Type) && facts.Type !== 'Series' ? facts.SeriesId : undefined);
        const ratedOf = facts => (partOf(facts) ? { id: facts.SeriesId, type: 'Series' } : { id: params.id, type: facts?.Type ?? null });
        const isRated = facts => ['Movie', 'Series'].includes(ratedOf(facts).type);
        const seriesEntry = part => prefetchNativeEntry(api, userId, part.SeriesId, part.Type === 'Episode' ? params.id : undefined);
        const seriesTitle = async part => {
            const series = keptTitle(client, part.SeriesId);
            if (series) return nativeRatingTitle(series);
            const entry = (await seriesEntry(part))?.entry;
            return { title: part.SeriesName, movie: false, imdbId: entry?.imdbId, tmdbId: entry?.tmdbId };
        };
        const ratingTitle = fullItem.then(fresh => {
            if (!isRated(fresh)) return undefined;
            return partOf(fresh) ? seriesTitle(fresh) : nativeRatingTitle(fresh);
        });
        ratingTitle.catch(() => undefined);
        const paint = full => {
            // The movie, series and redesigned pages draw these lines from the item (`titleModel.ts`): upstream's hidden copy, six React
            // roots, is not drawn at all (ip.7). Its controller passes over a page without the block. The same for an episode's More
            // from Season and a season's list, each a read of the episodes the page's own row has (ds.t29).
            const own = redesignedPage(full.Type);
            if (own || full.Type === 'Movie' || full.Type === 'Series') view.querySelector('.itemDetailsGroup')?.remove();
            if (own && partOf(full)) laidOut = full.Type;
            if (own) view.querySelector('.moreFromSeasonSection')?.remove();
            if (own && full.Type === 'Season') view.querySelector('#listChildrenCollapsible')?.remove();
            titlePage(view, full.Type, getItemBackdropImageUrl(client, full, { maxWidth: window.innerWidth }) ?? '', full.MediaSources, full);
        };
        const read = fullItem.then(async fresh => {
            if (currentGeneration === generation && fresh) {
                const painted = firstFrame(client, fresh, asked);
                opened = openingOf(params.id);
                await painted;
            }
            arrived = true;
            if (currentGeneration === generation && fresh) paint(fresh);
            const facts = nativeItemFacts(fresh);
            if (!stillSignedIn(client, userId)) return facts;
            queryClient.setQueryData(itemKey, facts);
            // The files' streams are in this visit's read: the file chooser takes them instead of reading the item again (ip.15).
            if (fresh?.MediaSources) queryClient.setQueryData(mediaSourcesKey(api, userId, params.id), fresh.MediaSources);
            if (fresh) remember(client, userId, fresh, asked);
            return facts;
        });
        // Behind its first frame the page waits for the read: what the viewer watched and what is on disk are never an older read's.
        const listed = redesignedPage(opening) ? undefined : known;
        if (listed) read.catch(missing);
        // The ratings group goes into upstream's first metadata row before upstream fills it, and its data is read beside the
        // page's own reads (Phase 9). Nothing waits for it: the group reserves its place at its first paint, and the page's own
        // state (a placeholder's hidden Play, review 2026-10-28 P2 2) is applied as soon as the item is known.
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
            await handleMissingNativeItem(view, params, error, () => currentGeneration === generation);
            return;
        }
        if (currentGeneration !== generation) return;
        if (seen && !arrived) paint(seen);
        else titlePage(view, item?.Type);
        // A redesigned head draws Watched, Favourite and Resume from the item (ip.17): it follows the item's user data
        // while shown, as upstream's controller did for its own buttons.
        if (redesignedPage(item?.Type)) watchUserData();
        if (ratedOf(item).id !== ratedOf(early).id) askRatings(item);
        watchRatingsRow(ratedOf(item), api, userId, ratingTitle);
        if (item?.SeriesId && (item.Type === 'Season' || partOf(item))) seriesEntry(item);
        if (!partOf(item)) prefetchNativeChildren(api, userId, params.id, item ?? {});
        // Shuffle stays in the header only for shows watched in any order; elsewhere it moves into More (P1.FU12).
        undoShuffle = moveShuffle(view, item, client);
        mountItem(item, user, client, api, target);
    };
    /** The plugin's parts for the page's item, in the head's slots. */
    function mountItem(item, user, client, api, target) {
        view.toggleAttribute(PLACEHOLDER_ATTRIBUTE, !!item?.IsPlaceHolder);
        mount = document.createElement('div');
        mount.className = 'jfmod-nativeEntryDetails';
        (view.querySelector('[data-ds-slot="augment"]') ?? target).appendChild(mount);
        // The file chooser, the header icon, the Played badge and the More-menu item are placed by the component itself, inside
        // upstream's Video row, header row and Played button (0.1.0.0 detail page design fix, 2026-10-07; UX §1.1).
        // The Trakt indicator has its own mount, so it shows on a title that has no catalog entry too (P7.Q16). It
        // leads the content section: below the button row a TV's focus starts on, so arriving never moves what is
        // focused, and an empty mount takes no space.
        // Only the four types Trakt history can belong to get the mount.
        if (TRAKT_ITEM_TYPES.includes(item?.Type)) {
            traktMount = document.createElement('div');
            traktMount.className = 'jfmod-traktMount';
            const traktTarget = view.querySelector('[data-ds-slot="augment"]') ?? target;
            traktTarget.insertBefore(traktMount, traktTarget.firstChild);
            unmountTrakt = renderComponent(TraktIndicator, {
                api,
                userId: client.getCurrentUserId(),
                itemId: params.id
            }, traktMount);
        }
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
        const target = view.querySelector('.detailSectionContent');
        if (!api || !target) return;
        generation++;
        const visit = generation;
        unmountItem();
        params.id = item.Id;
        const userId = client.getCurrentUserId();
        prefetchNativeEntry(api, userId, item.Id);
        queryClient.setQueryData(nativeItemKey(api, userId, item.Id), nativeItemFacts(item));
        if (item.MediaSources) queryClient.setQueryData(mediaSourcesKey(api, userId, item.Id), item.MediaSources);
        remember(client, userId, item);
        titlePage(view, item.Type, getItemBackdropImageUrl(client, item, { maxWidth: window.innerWidth }) ?? '', item.MediaSources, item);
        const user = await client.getCurrentUser();
        if (visit === generation) mountItem(item, user, client, api, target);
    };
    const destroy = () => {
        leave();
        hide();
        stopNote();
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
