import type { BaseItemDto, UserItemDataDto } from '@jellyfin/sdk/lib/generated-client';
import { useLayoutEffect, useRef } from 'react';

import globalize from 'lib/globalize';
import itemHelper from 'components/itemHelper';
import itemContextMenu from 'components/itemContextMenu';
import { playbackManager } from 'components/playback/playbackmanager';
import { appRouter } from 'components/router/appRouter';
import { ServerConnections } from 'lib/jellyfin-apiclient';

import { fileSources, sameItemId } from '../constants/versions';
import { deviceMediaSource } from '../integration/deviceSource';
import { reportPlaybackFailure } from '../integration/playbackStart';
import { shuffle, shufflesInHeader } from '../integration/shuffleMenu';
import { setTitleState, titleState } from '../integration/titleState';
import { titleVisit } from '../integration/titleVisit';
import { commandOf, TITLE_REFRESH, type TitleCommand } from './titleModel';

/**
 * A movie's and a series' head actions from the item itself (ip.17, the first slice of the page taking over upstream's item detail
 * controller; the user, 2026-12-21: "draw all buttons … why do I need old jellyfin code there?"). The same buttons upstream's
 * controller shows, by its own rules (`reloadPlayButtons`, `reloadUserDataButtons`, `setTrailerButtonVisibility`, the More
 * menu), and each runs what the controller's click runs, with no controller: so the page's first frame draws them working and the
 * finished page keeps them. Each command is named by upstream's button class, which the pill, the More menu's items and the focus
 * memory already know it by.
 */

/** The user data a command of the head changed, for the page to show before the server's own change comes (`useOwnUserData`). */
export const TITLE_OWN_USERDATA = 'ds-title-own-userdata';
export interface OwnUserData { itemId: string; userData: Partial<UserItemDataDto> }
/** From the pressed button; a first frame's button is gone once the page has taken over, and the page's head gets it then. */
export const shareUserData = (from: Element, detail: OwnUserData) => (from.isConnected ? from : document.querySelector('.page:not(.hide) .jfmod-dsTitleHost .actbar'))
    ?.dispatchEvent(new CustomEvent(TITLE_OWN_USERDATA, { bubbles: true, detail }));

/**
 * The file and tracks chosen on the page (`titleState.ts`); in a first frame, which holds none, the ones its track line shows
 * (`MovieTracks` in `TitlePage.tsx`): the file this device starts and that file's default tracks.
 */
const choiceIn = (item: BaseItemDto, view?: HTMLElement) => {
    const chosen = view && titleState(view).choice;
    if (chosen) return { mediaSourceId: chosen.source, audioStreamIndex: chosen.audio || undefined, subtitleStreamIndex: chosen.subtitle };
    const source = shownSource(item);
    if (!source) return {};
    return { mediaSourceId: source.Id ?? undefined, audioStreamIndex: source.DefaultAudioStreamIndex ?? undefined,
        subtitleStreamIndex: source.DefaultSubtitleStreamIndex ?? -1 };
};

/** The file a movie's head shows before its page has chosen one: the one this device starts. */
export const shownSource = (item: BaseItemDto) => {
    const sources = fileSources(item.MediaSources ?? []);
    return deviceMediaSource(sources, null, { startPosition: item.UserData?.PlaybackPositionTicks ?? 0 }) ?? sources[0];
};

/** A command of the plugin's own in the head of a title's page, while `enabled`. */
export const useHeadCommand = (view: HTMLElement, enabled: boolean, name: string, label: string, run: (opener: HTMLElement) => void) => {
    const latest = useRef(run);
    latest.current = run;
    // A layout effect: the button is there in the same frame as what enabled it (P1.FU23).
    useLayoutEffect(() => {
        if (!enabled) return;
        const command = make(name, label, opener => latest.current(opener));
        setTitleState(view, { commands: [...titleState(view).commands, command] });
        return () => setTitleState(view, { commands: titleState(view).commands.filter(other => other !== command) });
    }, [view, enabled, name, label]);
};

const make = (name: string, label: string, run: (opener: HTMLElement) => void, pressed?: boolean): TitleCommand => {
    const node = document.createElement('button');
    node.className = name;
    node.title = label;
    if (pressed !== undefined) node.setAttribute('aria-pressed', String(pressed));
    return { ...commandOf(node), key: name, run };
};

/** Whether what was pressed still stands once its read has answered: the page not left, the same version chosen. */
const pressedOn = (item: BaseItemDto, view?: HTMLElement) => {
    const here = titleVisit(item.Id, item.ServerId);
    const { mediaSourceId } = choiceIn(item, view);
    return () => here() && choiceIn(item, view).mediaSourceId === mediaSourceId;
};

/**
 * Upstream's `getPlayOptions` and `playItem`: the shown item (the chosen version's when one is), with the page's choices. `version` is
 * the chosen version's own item once the head shows it; pressed before that, it is waited for.
 */
const play = (item: BaseItemDto, version: BaseItemDto | undefined, fromStart: boolean, view?: HTMLElement) => {
    const chosen = choiceIn(item, view);
    const start = (target: BaseItemDto) => {
        playbackManager.play({ items: [target], startPositionTicks: fromStart ? 0 : target.UserData?.PlaybackPositionTicks || 0, ...chosen })
            .catch(() => undefined);
    };
    // Upstream holds the chosen version's own item, with its own resume point.
    const client = ServerConnections.getApiClient(item.ServerId!);
    const known = version ?? item;
    if (!client || !chosen.mediaSourceId || chosen.mediaSourceId === known.Id) {
        start(known);
        return;
    }
    const stands = pressedOn(item, view);
    client.getItem(client.getCurrentUserId(), chosen.mediaSourceId).then(read => {
        if (stands()) start(read);
    }, error => {
        // With no resume point of its own to start at, the version's failed read is a failed start.
        if (stands()) reportPlaybackFailure(error);
    });
};

/**
 * What an episode's page does its own way (ds.t29): its row can have moved on before upstream's hidden selects, so the file shown and
 * the start are the row's (`version` when that file is an item of the episode's own, `unsure` while which file it is waits for a read), and More waits until the page's menu items are the
 * shown episode's, then says which file that is and whether the page still shows it.
 */
export interface RowCommands { version?: string; unsure: boolean; fromStart: () => void; ready: () => Promise<{ source?: string; stands: () => boolean }>; another?: (opener: HTMLElement) => void }

/** Upstream's `onMoreCommandsClick` and `getContextMenuOptions`: the shown version read again, its menu, and what follows. */
const showMore = (item: BaseItemDto, opener: HTMLElement, view?: HTMLElement, row?: Awaited<ReturnType<RowCommands['ready']>>) => {
    const client = ServerConnections.getApiClient(item.ServerId!);
    if (!client) return;
    const shown = (row ? row.source : choiceIn(item, view).mediaSourceId) || item.Id!;
    const stands = row?.stands ?? pressedOn(item, view);
    Promise.all([client.getItem(client.getCurrentUserId(), shown), client.getCurrentUser()]).then(([selected, user]) => {
        if (!stands()) return;
        return itemContextMenu.show({
            item: selected, open: false, play: false, playAllFromHere: false, queueAllFromHere: false, positionTo: opener, cancelTimer: false,
            record: false, deleteItem: selected.CanDelete === true, shuffle: false, instantMix: false, user, share: true
        }).then((result: { deleted?: boolean; updated?: boolean }) => {
            if (result?.deleted) {
                const parentId = selected.SeasonId || selected.SeriesId || selected.ParentId;
                const gone = parentId ? appRouter.showItem(parentId, selected.ServerId) : appRouter.goHome();
                Promise.resolve(gone).catch(() => undefined);
            } else if (result?.updated) {
                view?.dispatchEvent(new Event(TITLE_REFRESH));
            }
        });
    }).catch(() => undefined);
};

const playCommands = (item: BaseItemDto, view?: HTMLElement, version?: BaseItemDto, row?: RowCommands) => {
    // A title the plugin holds a place for has no file to play (the page's placeholder state).
    if (!playbackManager.canPlay(item) || item.IsPlaceHolder) return [];
    const resumable = ((version ?? item).UserData?.PlaybackPositionTicks || 0) > 0;
    return [
        make('btnPlay', globalize.translate(resumable ? 'ButtonResume' : 'Play'), () => play(item, version, false, view)),
        ...(resumable ? [make('btnReplay', globalize.translate('Play'), () => (row ? row.fromStart() : play(item, version, true, view)))] : [])
    ];
};

const userDataCommands = (item: BaseItemDto, shown: () => string | undefined) => {
    const commands: TitleCommand[] = [];
    if (itemHelper.canMarkPlayed(item)) {
        // Run by the page (`useTitleCommand`): the watched toggle with its confirmation.
        const played = !!item.UserData?.Played;
        commands.push(make('btnPlaystate', globalize.translate(played ? 'Watched' : 'MarkPlayed'), () => undefined, played));
    }
    if (itemHelper.canRate(item)) {
        const favorite = !!item.UserData?.IsFavorite;
        commands.push(make('btnUserRating', globalize.translate(favorite ? 'Favorite' : 'AddToFavorites'), opener => {
            const client = ServerConnections.getApiClient(item.ServerId!);
            const itemId = shown();
            if (!itemId) return;
            client?.updateFavoriteStatus(client.getCurrentUserId(), itemId, !favorite)
                .then((userData: UserItemDataDto) => shareUserData(opener, { itemId, userData }), () => undefined);
        }, favorite));
    }
    return commands;
};

/**
 * The head's commands for a movie or a page with an episode row, in upstream's order: Play, Play from Start (resumable), Trailer, Shuffle (a series
 * watched in any order), Watched, Favourite, More. `view` is the page whose choices Play sends; a first frame has none. `version` is
 * the chosen version's own item, whose resume point, watched and favourite state the commands show and change (`useVersion`); until it
 * is read (`unread`) Watched and Favourite are off, so a press never changes what is not shown. An episode Jellyfin has no item for has none.
 */
export const itemCommands = (item: BaseItemDto, view?: HTMLElement, version?: BaseItemDto, row?: RowCommands, unread = false): TitleCommand[] => {
    if (!item.Id) return [];
    const commands = playCommands(item, view, version, row);
    if ((item.LocalTrailerCount || item.RemoteTrailers?.length) && playbackManager.getSupportedCommands().includes('PlayTrailers')) {
        commands.push(make('btnPlayTrailer', globalize.translate('ButtonTrailer'), () => {
            playbackManager.playTrailers(item).catch(() => undefined);
        }));
    }
    // Any other show has Shuffle in More (P1.FU12, `shuffleMenu.ts`).
    if (commands.length && item.IsFolder && (view && titleState(view).shuffles || shufflesInHeader(item.Genres ?? []))) {
        commands.push(make('btnShuffle', globalize.translate('Shuffle'), () => shuffle(item)));
    }
    // The item whose state the head shows; none when another file of a movie has been chosen since it was drawn.
    const state = version ?? item;
    const shown = () => (item.Type !== 'Movie' || sameItemId(choiceIn(item, view).mediaSourceId ?? state.Id, state.Id) ? state.Id : undefined);
    commands.push(...userDataCommands(state, shown).map(command => ({ ...command, disabled: unread })));
    commands.push(make('btnMoreCommands', globalize.translate('ButtonMore'), opener => {
        if (row) row.ready().then(ready => showMore(item, opener, view, ready), () => undefined);
        else showMore(item, opener, view);
    }));
    if (row?.another) commands.push(make('jfmod-getRelease', 'Download', row.another));
    return commands.map(command => ({ ...command, of: { item, shown } }));
};
