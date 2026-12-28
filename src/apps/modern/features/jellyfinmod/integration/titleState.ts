import type { BaseItemDto, MediaStream } from '@jellyfin/sdk/lib/generated-client';
import { useSyncExternalStore } from 'react';

import itemHelper from 'components/itemHelper';
import { playbackManager } from 'components/playback/playbackmanager';

import type { TitleCommand } from '../design/titleModel';
import { fileSources, findSource } from '../constants/versions';
import { deviceMediaSource } from './deviceSource';

/** The file and tracks chosen on a title's page, as Play sends them: upstream's selects held the same words (ip.45). */
export interface TitleChoice {
    source: string;
    /** `''`: the file has none. */
    audio: string;
    /** `-1`: off. */
    subtitle: string;
    /** The viewer chose the file: this device's own copy no longer takes its place. */
    picked?: boolean;
}

/** What a title's page holds beside its item, one for each view: its parts, the plugin's and the head's, read and change it here (ip.45). */
export interface TitleState {
    item?: BaseItemDto;
    /** None where there is no file to choose from, or a player that takes none. */
    choice?: TitleChoice;
    /** The plugin's track line (`FileChooser.tsx`) stands in place of the plain one. */
    strip?: boolean;
    /** What the download block of a title with no file says; none while it is not known. */
    download?: string;
    /** No download block will come. */
    noDownload?: boolean;
    /** Whether the title is watched, as last known: the retention countdown follows it. */
    played?: boolean;
    /** The plugin's own commands of the head (Download). */
    commands: TitleCommand[];
    /** The retention countdown on Watched. */
    badge?: TitleCommand['badge'];
    /** A season's show is watched in any order: its Shuffle stands in the head. */
    shuffles?: boolean;
    /** Goes up as another player is chosen, which may take no files, or no trailers. */
    player: number;
}

const EMPTY: TitleState = { commands: [], player: 0 };
const states = new WeakMap<HTMLElement, TitleState>();
const readers = new WeakMap<HTMLElement, Set<() => void>>();

export const titleState = (view: HTMLElement) => states.get(view) ?? EMPTY;
export const setTitleState = (view: HTMLElement, change: Partial<TitleState>) => {
    states.set(view, { ...titleState(view), ...change });
    readers.get(view)?.forEach(read => {
        read();
    });
};
export const useTitleState = (view: HTMLElement) => useSyncExternalStore(told => {
    const own = readers.get(view) ?? new Set();
    readers.set(view, own.add(told));
    return () => {
        own.delete(told);
    };
}, () => titleState(view));

/** A file's audio or subtitle tracks in upstream's order. */
export const tracksOf = (streams: MediaStream[] | null | undefined, type: 'Audio' | 'Subtitle') =>
    (streams ?? []).filter(stream => stream.Type === type).sort(itemHelper.sortTracks);

/** A file and the tracks it starts with, as upstream's selects stood. */
const startOf = (item: BaseItemDto, source: string): TitleChoice => {
    const file = findSource(item.MediaSources ?? undefined, source);
    const first = (type: 'Audio' | 'Subtitle', index: number | null | undefined, none: string) => {
        const indexes = tracksOf(file?.MediaStreams, type).map(stream => String(stream.Index));
        return indexes.includes(String(index)) ? String(index) : none || indexes[0] || '';
    };
    return { source, audio: first('Audio', file?.DefaultAudioStreamIndex, ''), subtitle: first('Subtitle', file?.DefaultSubtitleStreamIndex, '-1') };
};

/** The file a title starts with: the one this device plays best. */
export const shownSource = (item: BaseItemDto) => {
    const sources = titleFiles(item);
    return deviceMediaSource(sources, null, { startPosition: item.UserData?.PlaybackPositionTicks ?? 0 }) ?? sources[0];
};

/** The title's files. */
export const titleFiles = (item: BaseItemDto | undefined) => fileSources(item?.MediaSources ?? []);

// A placeholder has no file.
const choosable = (item: BaseItemDto) => !item.IsPlaceHolder && !!item.MediaSources?.length && itemHelper.supportsMediaSourceSelection(item)
    && playbackManager.getSupportedCommands().includes('PlayMediaSource') && playbackManager.canPlay(item);

/** The page's item is this one now, as read: what was chosen stays while its file is there. */
export const setTitleItem = (view: HTMLElement, item: BaseItemDto) => {
    const { choice } = titleState(view);
    const kept = choice && item.MediaSources?.some(source => source.Id === choice.source) ? choice : undefined;
    setTitleState(view, { item, played: !!item.UserData?.Played,
        choice: choosable(item) ? kept ?? startOf(item, shownSource(item).Id ?? '') : undefined });
};
/** Another player was chosen (`playerchange`). */
export const playerChanged = (view: HTMLElement) => {
    const { item, player } = titleState(view);
    if (!item) return;
    setTitleItem(view, item);
    setTitleState(view, { player: player + 1 });
};
/** Another file of the title, with the tracks it starts with. `own`: this page's choice, not the viewer's. */
export const chooseFile = (view: HTMLElement, id: string | null | undefined, own = false) => {
    const { item, choice } = titleState(view);
    const source = findSource(item?.MediaSources ?? undefined, id ?? undefined)?.Id;
    if (!item || !choice || !source) return;
    const picked = choice.picked || !own;
    if (source !== choice.source) setTitleState(view, { choice: { ...startOf(item, source), picked } });
    else if (picked !== !!choice.picked) setTitleState(view, { choice: { ...choice, picked } });
};
export const chooseTrack = (view: HTMLElement, change: Partial<Pick<TitleChoice, 'audio' | 'subtitle'>>) => {
    const { choice } = titleState(view);
    if (choice) setTitleState(view, { choice: { ...choice, ...change } });
};
/** Back to the page: its file starts with its own tracks again, as upstream drew its selects anew. */
export const resetTracks = (view: HTMLElement) => {
    const { item, choice } = titleState(view);
    if (item && choice) setTitleState(view, { choice: { ...startOf(item, choice.source), picked: choice.picked } });
};

/** The parts of a title's page that others draw into, kept while the head changes structure: one of each name for a view. */
const slots = new WeakMap<HTMLElement, Map<string, HTMLDivElement>>();
export const titleSlot = (view: HTMLElement, name: string) => {
    let own = slots.get(view);
    if (!own) {
        own = new Map();
        slots.set(view, own);
    }
    let node = own.get(name);
    if (!node) {
        node = document.createElement('div');
        node.dataset.dsSlot = name;
        own.set(name, node);
    }
    return node;
};
export const clearTitle = (view: HTMLElement) => {
    slots.delete(view);
    states.delete(view);
};
/** The page's slots are its view's once that is there; the first frame, still drawn until the view's page takes its place, has the same ones. */
export const giveTitleSlots = (host: HTMLElement, view: HTMLElement) => {
    const own = slots.get(host) ?? new Map<string, HTMLDivElement>();
    slots.set(host, own);
    slots.set(view, own);
};
