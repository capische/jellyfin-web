import type { Api } from '@jellyfin/sdk/lib/api';
import type { MediaSourceInfo } from '@jellyfin/sdk/lib/generated-client/models/media-source-info';
import type { MediaStream } from '@jellyfin/sdk/lib/generated-client/models/media-stream';
import { useQuery } from '@tanstack/react-query';
import React, { type FC, type ReactNode, useContext, useEffect } from 'react';
import { createPortal } from 'react-dom';

import { getLanguageNames } from '../api/modApi';
import { TRACK_ROLE_NAME, trackExtraWords, trackModifier, trackRole, type TrackRole } from '../constants/tracks';
import { findSource, streamMarks, subtitleFormat } from '../constants/versions';
import globalize from 'lib/globalize';
import { chooseTrack, tracksOf, useTitleState } from '../integration/titleState';
import { type StripHosts } from './FileChooser';
import { AudioTrackMarks, audioQuiet, QuietTrack } from '../design/MediaMarks';
import { DesignContext, quietLook } from '../design/Root';
import { TrackField, ChooseRow } from '../design/TrackField';

// The media marks' own styles.

/**
 * The Audio and Subtitles rows as dropdowns drawn like the Video one (P7.FU6, user-approved design 2026-10-17, UX §11.2): the
 * same field, chevron and paper list, the current entry marked by a blue left bar. Each entry is the track's language, the
 * release picker's media marks read from its stream, and its flags. The entries are the chosen file's tracks in upstream's order;
 * the choice is the page's (`titleState.ts`), which Play sends. One audio track is drawn as the same field without a chevron, not
 * a focus stop.
 */

interface Entry {
    /** The title's extra words (a dub's studio, a commentary's speakers): the row's second line in the list, never in the cell. */
    extra?: string;
    value: string;
    /** The track's own title, as the entry's tooltip. */
    title: string;
    content: ReactNode;
    /** The closed value on a computer, which has no caption to name the field: `Subtitles Off`, `No Audio`. */
    quiet?: ReactNode;
    /** The closed control's value, where it differs from the row's (the TV's quiet control over its own list). */
    closed?: ReactNode;
}

/** The commentary glyph (D61): a speech bubble, someone talking over the film. */
const CommentaryGlyph: FC = () => <svg viewBox='0 0 16 14' aria-hidden='true' focusable='false'>
    <path fillRule='evenodd' d='M2.2 .6h11.6c.9 0 1.6.7 1.6 1.6v6.5c0 .9-.7 1.6-1.6 1.6H7.4L3.6 13.4V10.3H2.2c-.9 0-1.6-.7-1.6-1.6V2.2C.6 1.3 1.3.6 2.2.6ZM3.6 3.4v1.5h8.8V3.4Zm0 2.9v1.5h5.8V6.3Z' />
</svg>;

/** The row's one role mark (D61, D63, D79, D80): outlined like the channel tag, the commentary bubble as a glyph. */
const RoleMark: FC<{ role: TrackRole }> = ({ role }) => <span className={role === 'comm' ? 'rflag glyph' : 'rflag'} title={TRACK_ROLE_NAME[role]}>
    {role === 'comm' ? <CommentaryGlyph /> : role}
</span>;

/**
 * The language in 600 and its short modifier (D60), which wraps out of sight first when the cell is narrow (D78); a language
 * still too long is cut with an ellipsis.
 */
export const TrackLanguage: FC<{ language: string; modifier?: string | null; children?: ReactNode }> = ({ language, modifier, children }) => <span className='r'>
    <span className='language'>{language}</span>
    {modifier && <span className='modifier'>({modifier})</span>}
    {children}
</span>;

/**
 * One track as its cell and its row draw it (D59, D76): language and modifier, the format marks, at most one role mark. The
 * track's own title is never drawn as it is; its extra words are the list's second line (`trackExtraWords`, D81 option A).
 */
export const TrackText: FC<{ stream: MediaStream; names: Record<string, string> | undefined; closed?: boolean }> = ({ stream, names, closed }) => {
    const code = stream.Language?.toLowerCase() ?? '';
    const language = names?.[code] ?? (stream.Language || 'Unknown');
    const format = stream.Type === 'Subtitle' ? subtitleFormat(stream) : null;
    const role = trackRole(stream);
    const device = useContext(DesignContext);
    // Quiet on every layout, the control and the list's rows alike (the TV's rows too: design A, gate 2, the user 2026-11-23).
    const quiet = quietLook(device);
    if (quiet) {
        // The quiet controls: the language, the Dolby lockup and the channels; the format chip, the role's mark and the extra words are the details.
        const parsed = streamMarks(stream);
        const audio = stream.Type === 'Audio' ? audioQuiet(parsed) : { lockup: null, format: null };
        return <QuietTrack name={<TrackLanguage language={language} modifier={trackModifier(stream)} />} lockup={audio.lockup}
            channels={stream.Type === 'Audio' ? parsed.audioChannels : null} chip={format} mark={role && <RoleMark role={role} />}
            details={[audio.format, trackExtraWords(stream)]} row={!closed} />;
    }
    // The role mark right after the language, so the marks line up on every row (polish P4, the user 2026-11-21).
    return <>
        <TrackLanguage language={language} modifier={trackModifier(stream)}>{role && <RoleMark role={role} />}</TrackLanguage>
        {stream.Type === 'Audio' ? <AudioTrackMarks parsed={streamMarks(stream)} /> : <span className='marks'>
            {format && <span className='mk tag'><span>{format}</span></span>}
        </span>}
    </>;
};

interface TrackDropdownProps {
    name: string;
    entries: Entry[];
    value: string;
    enabled: boolean;
    onChoose: (value: string) => void;
}

const TrackDropdown: FC<TrackDropdownProps> = ({ name, entries, value, enabled, onChoose }) => {
    const current = entries.find(entry => entry.value === value) ?? entries[0];
    // The quiet controls' rows carry the extra words in their details (`TrackText`).
    const quiet = quietLook(useContext(DesignContext));
    if (!current) return null;
    return <TrackField kind={name === 'Audio' ? 'a' : 's'} name={name} value={current.closed ?? current.content} quietValue={current.quiet} title={current.title} extra={current.extra} enabled={enabled && entries.length > 1} stacked={false}>
        {entries.map(entry => <ChooseRow key={entry.value} trackValue={entry.value} selected={entry === current} title={entry.title} onChoose={() => onChoose(entry.value)}>
            {entry.content}{entry.extra && !quiet && <span className='trackextra'>{entry.extra}</span>}
        </ChooseRow>)}
    </TrackField>;
};

interface TrackRowProps {
    view: HTMLElement;
    /** The strip it draws into. */
    host: HTMLElement;
    type: 'Audio' | 'Subtitle';
    sources: MediaSourceInfo[] | undefined;
    names: Record<string, string> | undefined;
}

/** The chosen file's audio or subtitle tracks as a dropdown. */
const TrackRow: FC<TrackRowProps> = ({ view, host, type, sources, names }) => {
    const { item, choice } = useTitleState(view);
    if (!choice) return null;
    const name = type === 'Audio' ? 'Audio' : 'Subtitles';
    const streams = tracksOf(findSource(sources ?? item?.MediaSources, choice.source)?.MediaStreams, type);
    const choose = (value: string) => chooseTrack(view, type === 'Audio' ? { audio: value } : { subtitle: value });
    // A file without such tracks keeps its cell, at its fixed width, reading None, so switching the file never resizes the
    // strip or its lists (user, 2026-10-29; D131, replacing D30's hidden segment).
    if (!streams.length) {
        const none = [{ value: '', title: `No ${name.toLowerCase()}`, content: <TrackLanguage language='None' />, extra: undefined,
            quiet: <TrackLanguage language={'No ' + name} /> }];
        return createPortal(<TrackDropdown name={name} entries={none} value='' enabled={false} onChoose={choose} />, host);
    }
    const entries: Entry[] = streams.map(stream => ({ value: String(stream.Index), title: stream.DisplayTitle ?? '',
        content: <TrackText stream={stream} names={names} />, closed: <TrackText stream={stream} names={names} closed />,
        extra: trackExtraWords(stream) || undefined }));
    if (type === 'Subtitle') {
        entries.unshift({ value: '-1', title: globalize.translate('Off'), content: <TrackLanguage language='Off' />, quiet: <TrackLanguage language='Subtitles Off' /> });
    }
    return createPortal(<TrackDropdown name={name} entries={entries} value={type === 'Audio' ? choice.audio : choice.subtitle}
        enabled={type === 'Subtitle' || streams.length > 1} onChoose={choose} />, host);
};

/** The Audio and Subtitles dropdowns, with the language names once those are read. */
interface TrackDropdownsProps {
    api: Api;
    view: HTMLElement;
    sources: MediaSourceInfo[] | undefined;
    strip: StripHosts;
}

/** On the title page's view once its track line shows its final labels (Instant pages, ip.5; `TitlePage.tsx`). */
export const TRACKS_FINAL = 'data-ds-tracks-final';

const TrackDropdowns: FC<TrackDropdownsProps> = ({ api, view, sources, strip }) => {
    const languages = useQuery({
        queryKey: ['JellyfinMod', api.basePath, 'LanguageNames'],
        queryFn: ({ signal }) => getLanguageNames(api, { signal }),
        staleTime: Infinity,
        retry: false
    });
    const final = !!sources && !languages.isPending;
    useEffect(() => {
        if (!final) return;
        view.setAttribute(TRACKS_FINAL, '');
        return () => view.removeAttribute(TRACKS_FINAL);
    }, [final, view]);
    return <>
        <TrackRow view={view} host={strip.row} type='Audio' sources={sources} names={languages.data} />
        <TrackRow view={view} host={strip.row} type='Subtitle' sources={sources} names={languages.data} />
    </>;
};

export default TrackDropdowns;
