import React, { type FC, type KeyboardEvent, type FocusEvent, useContext } from 'react';
import { watchedLabel } from '../utils/watched';
import itemHelper from 'components/itemHelper';
import { playbackManager } from 'components/playback/playbackmanager';
import layoutManager from 'components/layoutManager';
import { ItemAction } from 'constants/itemAction';
import type { CardOptions } from 'types/cardOptions';
import type { BrowseRow } from '../types/browse';
import { cardRatingValue } from '../constants/ratings';
import { CastNames } from '../components/LibraryCast';
import RatingIcon from '../components/RatingIcon';
import { Cloud, Icon } from './Icon';
import { useImageReveal } from './imageReveal';
import { useCellModel } from './useCellModel';
import { DesignContext } from './Root';

export const activate = (event: KeyboardEvent<HTMLElement>) => {
    // Only the focused control itself: Enter on a link inside the card (an episode's series name) keeps the link's own action
    // (Codex review of ds.t14, P2).
    if (event.target !== event.currentTarget) return;
    if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        event.stopPropagation();
        event.currentTarget.click();
    }
};

export const focusCell = (event: FocusEvent<HTMLElement>, prepare: () => void) => {
    prepare();
    const root = event.currentTarget.closest('.jfds');
    if (root?.classList.contains('dev-phone')) return;
    event.currentTarget.classList.add('focus');
    if (!root?.classList.contains('layout-tv')) event.currentTarget.classList.add('lit');
};
export const blurCell = (event: FocusEvent<HTMLElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) event.currentTarget.classList.remove('focus', 'lit');
};

export const CellSkeleton: FC<{ library?: boolean; wide?: boolean }> = ({ library, wide }) => <div className={'cell jfmod-loadingCell ' + (wide ? 'w' : 'p')} aria-hidden='true'><div className='tile'>
    <span className='post sk' /><div className='sk1' /><div className='sk1' />{library && <div className='sk1' />}
</div></div>;

export type CellModel = ReturnType<typeof useCellModel>;

const FileMark: FC<{ model: CellModel }> = ({ model }) => {
    if (model.countdown !== null) return <span className='mark glassy' title={`File will be removed in ${model.countdown} day${model.countdown === 1 ? '' : 's'}`}><span className='num' data-ds-countdown>{model.countdown}d</span></span>;
    if (model.searching) return <span className='mark glassy' title='Searching'><Icon name='search' /></span>;
    // New Releases: every card has no file, so its date is the one mark (nr.t3; the download mark takes its place while on its way).
    if (model.aired) return <span className='cmark glassy air'>{model.aired}</span>;
    if (model.noFile) return <span className='mark glassy' title='Not Downloaded'><Cloud /></span>;
    return null;
};

const CellMarks: FC<{ model: CellModel }> = ({ model }) => {
    const { count, item, progress } = model;
    return <>
        <span className='corner'>
            {!!count && <span className='pill2'><span>{count}</span></span>}
            {item?.UserData?.Played && <span className='pill2 tick'><Icon name='check' /></span>}
            <FileMark model={model} />
        </span>
        {!!progress && progress < 100 && <span className='prog'><i style={{ width: `${progress}%` }} /></span>}
    </>;
};

/** Watched, Favourite, More: Download lives on the disc of a card with no file and in More (the user, 2026-11-07). None on the TV, which never showed it (ip.74). */
export const CellMenu: FC<{ model: CellModel }> = ({ model }) => {
    const { item, entry, pending, toggle, menu, isPlayed, isFavorite } = model;
    if (useContext(DesignContext) === 'tv') return null;
    const controlClass = 'pi focusable';
    return <span className='hmenu glassy jfmod-cardActions'>
        {item && itemHelper.canMarkPlayed(item) && <span className={controlClass + ' itemAction'} data-action={ItemAction.None} role='button' tabIndex={0} onKeyDown={activate}
            data-tip={watchedLabel({ ...item.UserData, Played: isPlayed })} aria-label={watchedLabel({ ...item.UserData, Played: isPlayed })} data-ds-action='played' aria-pressed={isPlayed} onClick={event => { void toggle(event, 'played'); }}><Icon name='check' /></span>}
        {item && itemHelper.canRate(item) && <span className={controlClass + ' itemAction'} data-action={ItemAction.None} role='button' tabIndex={0} onKeyDown={activate}
            data-tip={isFavorite ? 'Favorite' : 'Add to Favorites'} aria-label={isFavorite ? 'Favorite' : 'Add to Favorites'} data-ds-action='favorite' aria-pressed={isFavorite} onClick={event => { void toggle(event, 'favorite'); }}><Icon name='heart' /></span>}
        {(item || entry && !pending) && <span className={`${controlClass}${item ? ' itemAction' : ''}`} role='button' tabIndex={0}
            onKeyDown={activate} data-tip='More' aria-label='More' data-action={item ? ItemAction.Menu : undefined} onClick={menu}><Icon name='more' /></span>}
    </span>;
};

/**
 * The centre disc: Download for a title with no file, Play for one that plays (Search's library cards draw it too, ds.t16). A New
 * Releases card whose disc is another episode (`model.disc`) downloads or plays that one.
 */
export const CellDisc: FC<{ model: CellModel }> = ({ model }) => {
    const { item, get, shape, download, disc } = model;
    const noFile = disc ? disc.noFile : model.noFile;
    let available = !!item && playbackManager.canPlay(item);
    if (noFile) available = !!get;
    else if (disc) available = true;
    if (shape === 'c' || !available) return null;
    let onClick = noFile ? download : undefined;
    if (!noFile && disc) onClick = disc.play;
    return <span className='disc hov glassy itemAction' role='button' tabIndex={-1}
        data-action={noFile || disc ? ItemAction.None : ItemAction.Play} aria-label={noFile ? 'Download' : 'Play'} data-ds-action={noFile ? 'get' : undefined}
        onKeyDown={activate} onClick={onClick}>{noFile ? <Cloud /> : <Icon name='play' />}</span>;
};

/** The two lead actors, where the page asks for them (`LibraryCast`); blank until known. */
const CastLine: FC<{ id?: string }> = ({ id }) => {
    const names = useContext(CastNames);
    return <div className='ln d' data-jfmod-cast={id}>{id && names[id]}</div>;
};

const CellCaption: FC<{ model: CellModel }> = ({ model }) => {
    const { name, second, rating, item, entry, seriesHref } = model;
    return <div className='capt'>
        {/* No link on the TV, whose remote would stop on it between two cards (the user, 2026-12-24). */}
        {seriesHref && !layoutManager.tv ? <a className='ln t itemAction' data-action={ItemAction.None} href={seriesHref}>{name}</a> : <div className='ln t'>{name}</div>}<div className='ln'>{second}{rating && <span className={'jfmod-cardRating' + (rating.stale ? ' jfmod-cardRating-stale' : '')}> · <RatingIcon rating={rating} />{cardRatingValue(rating)}</span>}</div>
        <CastLine id={item?.Id ?? entry?.id} />
    </div>;
};

const fallbackIcon = (type: string | null | undefined, shape: string) => {
    if (shape === 'c') return 'person';
    if (type === 'Series') return 'tv';
    return 'movie';
};

/** ds.js cell: native actions stay delegated to ItemsContainer's existing command logic. */
export const Cell: FC<{ row: BrowseRow; options: CardOptions; alwaysShowCountdown?: boolean; gridIndex?: number }> = ({ row, options, alwaysShowCountdown, gridIndex }) => {
    const model = useCellModel(row, options, alwaysShowCountdown);
    const { action, item, entry, empty, pending, noFile, shape, source, blur, failedSource, setFailedSource, title, data, open, menu } = model;
    // The download marks read the file state of the episode the disc stands for (`data-jfmod-download-id`): a New Releases card
    // that opens another episode is marked by that episode's, so its ring ends once that one plays (review P2, 2026-11-29).
    const markNoFile = model.disc ? model.disc.noFile : noFile;
    const picture = useImageReveal(source === failedSource ? undefined : source, blur);
    const fallback = fallbackIcon(item?.Type, shape);
    const { flightMenu } = model;
    return <div className={`cell jfmod-posterCell ${shape}${shape === 'c' ? '' : ' act'} focusable${item ? ' itemAction' : ''}`}
        {...data} data-action={item ? action : undefined} tabIndex={0} role='link' aria-label={title} aria-busy={pending || undefined}
        aria-disabled={pending || undefined} data-jfmod-entry-id={pending ? undefined : entry?.id}
        data-jfmod-empty={empty ? '' : undefined} data-jfmod-tmdb-id={entry?.tmdbId} data-jfmod-nofile={markNoFile ? '' : undefined}
        data-jfmod-download-id={model.disc?.id} data-jfmod-series-id={item?.Type === 'Episode' || item?.Type === 'Season' ? item.SeriesId ?? undefined : undefined}
        data-jfmod-opens={model.opens} data-jfmod-grid-index={gridIndex}
        onClick={open} onKeyDown={activate} ref={flightMenu.ref} onMouseEnter={model.prepareRelease} onFocus={event => focusCell(event, model.prepareRelease)} onBlur={blurCell} onContextMenu={flightMenu.onContextMenu ?? menu}>
        <div className='tile'><span className='post'>
            {source && source !== failedSource ? <img ref={picture} src={source} loading='lazy' alt='' onError={() => setFailedSource(source)} /> :
                <Icon name={fallback} className='fallback' />}
            <CellMarks model={model} />
            <CellDisc model={model} />
            {shape !== 'c' && <CellMenu model={model} />}
        </span><CellCaption model={model} /></div>
    </div>;
};
