import type { MediaSourceInfo } from '@jellyfin/sdk/lib/generated-client/models/media-source-info';
import React, { type FC, type ReactNode, useCallback, useContext, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { TrackField, ChooseRow } from '../design/TrackField';
import { DesignMediaMarks, QuietTrack, videoQuiet } from '../design/MediaMarks';
import { Icon } from '../design/Icon';
import { DesignContext, quietLook } from '../design/Root';

import { bestFirst, describeVersion, fileMarks, findSource, sameItemId } from '../constants/versions';
import type { VersionDto } from '../types/versions';
import { chooseFile, setTitleState, titleFiles, titleSlot, titleState, useTitleState } from '../integration/titleState';
import { PHONE_COPY_LABEL } from './PhoneMark';

/** The selected file's Keep (in the title's More menu): per-file Keep, or the episode's or title's Keep where that is what the plugin offers. */
export interface PinState {
    kept: boolean;
    /** Read-only (`aria-disabled`) with this reason, for a Keep the page cannot undo. */
    locked?: string;
    title: string;
}

export interface FileChooserProps {
    /** The title's page, which holds the choice (`titleState.ts`). */
    view: HTMLElement;
    versions: VersionDto[];
    /** The copy this device starts with (V1 decision 4); null leaves Jellyfin's default. */
    preferred?: VersionDto | null;
    /** `12 Oct` when the file has a scheduled removal. */
    removeDate: (version: VersionDto) => string | null;
    /** The page item's media sources, once read: each file's marks come from its streams (P7.FU6). */
    sources?: MediaSourceInfo[];
    /** The strip's hosts (`useTrackStrip`): the Video segment and the place under the strip. */
    strip: StripHosts;
    /** Another version on its way (`PendingVersion`): under the strip while the list is closed, inside the list while it is open. */
    pending?: ReactNode;
}

/** The file the page has selected (its default, else the first, before it is read): what the More menu's version group acts on. */
export const selectedVersion = (versions: VersionDto[], current: string) => versions.find(version => sameItemId(version.mediaSourceId, current))
    ?? versions.find(version => version.isDefault) ?? versions[0];

/** The selected file as the page holds it now, read when the More menu opens. */
export const currentVersion = (view: HTMLElement, versions: VersionDto[]) => selectedVersion(versions, titleState(view).choice?.source ?? '');

/**
 * The media source ids Jellyfin lists for this page's item, none on a page with no file to choose. A file the plugin still lists but
 * Jellyfin no longer has (an item Jellyfin re-created under a new id) is not among them, and the page shows only these (user,
 * 2026-10-08: a ghost second row on a one-file movie). Returned as one string so it stays the same value between renders.
 */
export const useSourceIds = (view: HTMLElement) => {
    const { item, choice } = useTitleState(view);
    return choice ? titleFiles(item).map(source => source.Id).join(',') : '';
};

/** Starts this device on the copy that suits it (V1 decision 4), until the viewer chooses one. */
const useDevicePreference = (view: HTMLElement, preferred: VersionDto | null | undefined) => {
    const { choice } = useTitleState(view);
    const wanted = choice && !choice.picked ? preferred?.mediaSourceId : undefined;
    useEffect(() => {
        if (wanted) chooseFile(view, wanted, true);
    }, [view, wanted, choice?.source]);
};

/** Where the strip draws (`useTrackStrip`): the segments' row and the place under it for the Video list and the pending entry. */
export interface StripHosts {
    row: HTMLElement;
    below: HTMLElement;
}

/**
 * The track strip (D4–D9, user-approved 2026-10-28, `reviews/upgrade-status-options/all-in-one`): Video, Audio and Subtitles as
 * one field of three segments in the head, with a place under it.
 */
export const useTrackStrip = (view: HTMLElement, enabled: boolean): StripHosts | null => {
    const [hosts, setHosts] = useState<StripHosts | null>(null);
    useEffect(() => {
        if (!enabled) return;
        const row = document.createElement('div');
        row.className = 'gpk';
        const below = document.createElement('div');
        below.dataset.dsTrackBelow = '';
        const slot = titleSlot(view, 'tracks');
        slot.appendChild(row);
        slot.appendChild(below);
        setTitleState(view, { strip: true });
        setHosts({ row, below });
        return () => {
            row.remove();
            below.remove();
            setTitleState(view, { strip: false });
            setHosts(null);
        };
    }, [view, enabled]);
    // Null in the very render that disables it (the page lists no file any more), not one effect later: the segments must never
    // draw without a file (Codex review of the upgrade status, P2 2).
    return enabled ? hosts : null;
};

/**
 * The Video list. Its rows only choose a file (ds.t12, the user 2026-11-07): History, Keep and Remove act on the selected file
 * from the title's More menu.
 */
const FileChooser: FC<FileChooserProps> = ({ view, versions, preferred, removeDate, sources, strip, pending }) => {
    const current = useTitleState(view).choice?.source ?? '';
    useDevicePreference(view, versions.length > 1 ? preferred : null);
    const [open, setOpen] = useState(false);
    // One file is a plain value on every layout: no chevron, nothing to open, not a stop (the user 2026-11-23: "I don't think we need
    // to have dropdown at all if only 1 video or audio"); a pending entry then sits under the strip.
    const device = useContext(DesignContext);
    const plain = versions.length < 2;
    const selected = selectedVersion(versions, current);
    // The size moved to the caption (`VIDEO · 13.2 GB`, the user 2026-11-07); each row keeps its own.
    const later = (version: VersionDto) => [version.episodeRange, removeDate(version) && 'removes ' + removeDate(version)].filter(Boolean).join(' · ');
    const summary = (version: VersionDto, closed = false) => {
        const name = <span className='r'>{describeVersion(version).resolution}{version.phoneCopy && <span className='pm' title={PHONE_COPY_LABEL}><Icon name='phone' /></span>}</span>;
        const parsed = fileMarks(version, findSource(sources, version.mediaSourceId)).video;
        if (quietLook(device)) {
            // One line: the resolution and Dolby Vision; the codec, ranges, size (and a row's episodes and removal) are the details.
            const video = videoQuiet(parsed);
            // A row's size stands at its right edge, where the sizes compare (design A, the user 2026-11-23).
            if (!closed) return <QuietTrack row name={name} lockup={video.lockup} details={[...video.details, later(version)]} size={describeVersion(version).size} />;
            return <QuietTrack name={name} lockup={video.lockup} details={[...video.details, describeVersion(version).size]} />;
        }
        return <>
            {name}
            <span className='marks'><DesignMediaMarks parsed={parsed} /></span>
            {!closed && <span className='sz2'>{describeVersion(version).size}</span>}
        </>;
    };
    const opening = useCallback(() => setOpen(true), []);
    const closing = useCallback(() => setOpen(false), []);
    return <>
        {createPortal(<TrackField kind='v' name='Video' extra={describeVersion(selected).size ?? undefined} value={summary(selected, true)} enabled={!plain} stacked={false} onOpen={opening} onClose={closing}>
            {bestFirst(versions).map(version => <ChooseRow key={version.mediaSourceId} sourceId={version.mediaSourceId} selected={version === selected}
                onChoose={() => chooseFile(view, version.mediaSourceId)} title={[version.episodeRange, removeDate(version)].filter(Boolean).join(' · ')}>
                {summary(version)}
                {!quietLook(device) && later(version) && <span className='trackextra'>{later(version)}</span>}
            </ChooseRow>)}
            {pending}
        </TrackField>, strip.row)}
        {!open && createPortal(pending, strip.below)}
    </>;
};

export default FileChooser;
