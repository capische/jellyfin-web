import type { Api } from '@jellyfin/sdk/lib/api';
import React, { type FC, useCallback, useLayoutEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';

import layoutManager from 'components/layoutManager';
import datetime from 'scripts/datetime';

import type { EntryDetail } from '../api/modApi';
import { airDateLong, episodeMark } from '../constants/fileState';
import { openReleasePicker } from '../integration/releasePicker';
import { restoreFocusTo } from '../integration/stockHeaderButton';
import type { EntryEpisode } from '../types/entry';
import { getEntryPath, getTmdbImage } from '../utils/entryLinks';
import FileStateMark, { type MarkDownload } from './FileStateMark';

import './entryList.scss';
import './missingChildren.scss';

/** The release picker opened from a mark, for its episode, as that one's own page opens it. */
const usePickerFor = (api: Api, detail: EntryDetail, onChanged: () => void) => useCallback(
    (episodeId: string) => (button: HTMLElement) => {
        openReleasePicker({
            api, entryId: detail.entry.id, title: detail.entry.title, mediaType: detail.entry.mediaType, episodes: detail.episodes,
            episodeId, episodePage: true, episodeListLoaded: detail.episodeListLoaded, onChanged
        }).then(() => restoreFocusTo(button), () => restoreFocusTo(button));
    }, [api, detail, onChanged]);

export const episodesWord = (count: number) => count + (count === 1 ? ' episode' : ' episodes');

/**
 * A TMDB poster or still for a season or episode Jellyfin has no item for (P1.FU14), filling upstream's image box as its own
 * image does (cover, centred, lazy). Null while there is none, or once it failed to load (offline, a blocked CDN): the
 * caller then draws the dashed placeholder with the number.
 */
export const useTmdbCover = (path: string | null | undefined, size: 'w185' | 'w300' | 'w342' | 'w500') => {
    const src = getTmdbImage(path, size);
    const [failed, setFailed] = useState<string>();
    const onError = useCallback(() => setFailed(src), [src]);
    return src && failed !== src ? <img className='jfmod-missingImage' src={src} alt='' loading='lazy' decoding='async' onError={onError} /> : null;
};

/** The `#/details?entryId=…&season=N` route: the mod's page for a season Jellyfin does not have (P1.FU11). */
export const seasonPath = (entryId: string, season: number, serverId: string) => getEntryPath(entryId, serverId) + '&season=' + season;

/** The `#/details?entryId=…&season=N&episode=M` route: the mod's page for an episode Jellyfin does not have (P1.FU15). */
export const episodePath = (entryId: string, season: number, episode: number, serverId: string) =>
    seasonPath(entryId, season, serverId) + '&episode=' + episode;

interface EpisodeRowProps {
    episode: EntryEpisode;
    /** TMDB's rating of the episode, from the series' metadata (P1.FU14). */
    rating?: number;
    download: MarkDownload | null;
}

/**
 * Upstream's meta items for an episode Jellyfin has no item for: the air date (in `airDate`'s format), its runtime format
 * ("42m", "1h 2m") and its star with one decimal (P1.FU14). Shared by the rows and the episode's page (P1.FU15).
 */
export const episodeMetaItems = (episode: EntryEpisode, rating: number | undefined, airDate: (date: string) => string = airDateLong) => [
    episode.airDate && <div className='mediaInfoItem' key='date'>{airDate(episode.airDate)}</div>,
    !!episode.runtimeMinutes && <div className='mediaInfoItem' key='runtime'>{datetime.getDisplayDuration(episode.runtimeMinutes * 600000000)}</div>,
    !!rating && <div className='starRatingContainer mediaInfoItem' key='rating'>
        <span className='material-icons starIcon star' aria-hidden='true' />{rating.toFixed(1)}
    </div>
].filter(Boolean);

/**
 * An episode with no Jellyfin item, drawn as upstream draws an episode row: TMDB's still (else a dashed 16:9 placeholder with
 * its number), "N. Title", the meta line (air date, runtime, rating), the overview, and the mark at the end. The row opens the
 * episode's page (P1.FU15); its title is the page's link for the keyboard.
 */
const MissingEpisodeRow: FC<EpisodeRowProps & { href: string }> = ({ episode, rating, download, href }) => {
    const mark = episodeMark(episode);
    const cover = useTmdbCover(episode.stillPath, layoutManager.tv ? 'w500' : 'w300');
    const meta = episodeMetaItems(episode, rating);
    return <>
        <div className={'listItemImage listItemImage-large jfmod-missingStill' + (cover ? '' : ' jfmod-missingEmpty')
            + (layoutManager.tv ? ' listItemImage-large-tv' : '')}>
            {cover ?? <span className='jfmod-missingNumber' aria-hidden='true'>{episode.episodeNumber}</span>}
        </div>
        <div className='listItemBody'>
            {layoutManager.tv ?
                <h2 className='listItemBodyText'><bdi>{episode.episodeNumber}. {episode.title}</bdi></h2> :
                <div className='listItemBodyText'><bdi><a className='jfmod-missingRowLink' href={href}>
                    {episode.episodeNumber}. {episode.title}</a></bdi></div>}
            {meta.length > 0 && <div className='secondary listItemBodyText jfmod-missingMeta'>{meta}</div>}
            {episode.overview && <div className='secondary listItem-overview listItemBodyText'><bdi>{episode.overview}</bdi></div>}
        </div>
        {mark && <div className='jfmod-missingRowEnd'>
            <FileStateMark state={mark} airDate={episode.airDate} variant='row' download={mark === 'missing' ? download : null} />
        </div>}
        {layoutManager.mobile && episode.overview && <div className='secondary jfmod-episodeSummary'><bdi>{episode.overview}</bdi></div>}
    </>;
};

interface EpisodeRowsProps {
    api: Api;
    view: HTMLElement;
    detail: EntryDetail;
    season: number;
    serverId: string;
    canAcquire: boolean;
    onChanged: () => void;
}

/** The episode list of the mod's page for a season Jellyfin does not have (P1.FU11), in upstream's list of its template: a row for each episode. */
export const MissingEpisodeRows: FC<EpisodeRowsProps> = ({ api, view, detail, season, serverId, canAcquire, onChanged }) => {
    const [container, setContainer] = useState<Element | null>(null);
    useLayoutEffect(() => {
        setContainer(view.querySelector('#listChildrenCollapsible .itemsContainer'));
    }, [view]);
    const missing = useMemo(() => detail.episodes.filter(episode => episode.seasonNumber === season && episode.availability !== 'onDisk')
        .sort((a, b) => a.episodeNumber - b.episodeNumber), [detail.episodes, season]);
    const pickerFor = usePickerFor(api, detail, onChanged);
    if (!container) return null;
    const { tv } = layoutManager;
    const Tag = tv ? 'button' : 'div';
    return createPortal(<>{missing.map(episode => {
        const href = '#' + episodePath(detail.entry.id, episode.seasonNumber, episode.episodeNumber, serverId);
        // The row's mark is the administrator's button (P1.FU22), named for its episode; its tooltip stays *Not Downloaded*.
        const download = canAcquire ? { label: `Download for Episode ${episode.episodeNumber}, ${episode.title}`, open: pickerFor(episode.id) } : null;
        // The whole row opens the episode's page (P1.FU15), as upstream's rows open theirs, except its icon (which stops its own click)
        // and the title's link (which follows itself).
        return <Tag key={episode.id} type={tv ? 'button' : undefined} className={'listItem listItem-largeImage jfmod-missingSlot jfmod-missingRow' + (tv ? ' listItem-button listItem-focusscale' : '')}
            data-jfmod-episode-id={episode.id} data-jfmod-entry-id={detail.entry.id} aria-label={tv ? `${episode.episodeNumber}. ${episode.title}` : undefined}
            onClick={(event: React.MouseEvent) => {
                if (!(event.target as Element).closest('a')) window.location.hash = href;
            }}>
            <MissingEpisodeRow episode={episode} rating={detail.entry.metadata?.episodeRatings?.[episode.tmdbId]} download={download} href={href} />
        </Tag>;
    })}</>, container);
};
