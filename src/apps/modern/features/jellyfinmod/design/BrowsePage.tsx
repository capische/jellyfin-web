import type { Api } from '@jellyfin/sdk/lib/api';
import type { BaseItemDto } from '@jellyfin/sdk/lib/generated-client';
import { BaseItemKind } from '@jellyfin/sdk/lib/generated-client/models/base-item-kind';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import React, { type FC, type ReactNode, useContext, useMemo, useRef, useState } from 'react';
import datetime from 'scripts/datetime';
import globalize from 'lib/globalize';
import type { TmdbDetailsProps } from '../components/TmdbDetails';
import { crewCards, roleLabel } from '../components/EntryEpisodeDetails';
import RatingsGroup from '../components/RatingsGroup';
import { discoverTitleQuery } from '../api/modApi';
import { getTmdbImage, getTmdbPath } from '../utils/entryLinks';
import type { EntryEpisode, TmdbMetadata } from '../types/entry';
import type { Rating } from '../types/ratings';
import { Root, DesignContext } from './Root';
import { Head } from './Head';
import { Icon } from './Icon';
import { TitleRow as Section } from './TitleRow';
import { Poster } from './Poster';
import { EpisodeStrip, tmdbSeasonEpisodes, useSeriesEpisodes, type BrowseSeason } from './SeriesEpisodes';
import { About, Credits, FactsLine, useFitLines, useFlowWindow, useNarrowComputer } from './TitleAbout';
import { Clamp, fitOf, useDpad } from './TitlePage';

const yearOf = (date?: string | null) => date?.slice(0, 4);
const shortDate = (date: string) => datetime.toLocaleDateString(datetime.parseISO8601Date(date, false));

export const BrowseCell: FC<{ image?: string; blur?: string; wide?: boolean; person?: boolean; title: string; second?: string; href?: string }> = ({ image, blur, wide, person, title, second, href }) => {
    const device = useContext(DesignContext);
    const [focused, setFocused] = useState(false);
    const shape = wide ? 'w' : 'p';
    return <a href={href} tabIndex={0} aria-label={second ? `${title}, ${second}` : title} className={'cell focusable ' + (person ? 'c' : shape) + (focused && device !== 'phone' ? ' focus' : '')}
        onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}>
        <div className='tile'><Poster src={image} blur={blur} icon={person ? 'person' : 'tv'} />
            <div className='capt'><div className='ln t'>{title}</div><div className='ln d'>{second}</div><div className='ln d' /></div>
        </div>
    </a>;
};

const EpisodeRow: FC<{ episode: EntryEpisode; rating?: number; href: string }> = ({ episode, rating, href }) => {
    const phone = useContext(DesignContext) === 'phone';
    const [focused, setFocused] = useState(false);
    const still = <Poster className='still' src={getTmdbImage(episode.stillPath, 'w500')} icon='tv' />;
    const name = <><div className='nm'>{episode.episodeNumber}. {episode.title}</div><div className='ln2'>
        {episode.airDate && <span>{shortDate(episode.airDate)}</span>}
        {!!episode.runtimeMinutes && <span>{datetime.getDisplayDuration(episode.runtimeMinutes * 600000000)}</span>}
        {!!rating && <span className='star'><Icon name='star' />{rating.toFixed(1)}</span>}
    </div></>;
    const overview = episode.overview && <p className='ov'>{episode.overview}</p>;
    return <a className={'ep focusable' + (focused ? ' focus' : '')} tabIndex={0} href={href}
        onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}>
        {phone ? <><div className='top'>{still}<div className='body'>{name}</div></div>{overview}</> :
            <>{still}<div className='body'>{name}{overview}</div></>}
    </a>;
};

const certificationOf = (metadata: TmdbMetadata) => (metadata.certifications.find(item => item.country === 'US') ?? metadata.certifications[0])?.rating;
const seasonRank = (season: number) => (season > 0 ? season : Number.MAX_SAFE_INTEGER);

/** A series' seasons TMDB has episodes for, in the pill's order; its page opens on the first. */
export const seasonsWithEpisodes = (metadata: TmdbMetadata) => (metadata.seasons.filter(season => season.episodeCount > 0)
    .sort((a, b) => seasonRank(a.number) - seasonRank(b.number)).map(season => ({ number: season.number, count: season.episodeCount })));

/** The fields of a Jellyfin item that the title page's facts line and credits read (TitleAbout), from TMDB's answer. */
const tmdbItem = (metadata: TmdbMetadata, serverId: string): BaseItemDto => ({
    Id: `tmdb-${metadata.mediaType}-${metadata.tmdbId}`, ServerId: serverId,
    Type: metadata.mediaType === 'movie' ? BaseItemKind.Movie : BaseItemKind.Series,
    ProductionYear: metadata.premiereDate ? Number(metadata.premiereDate.slice(0, 4)) || undefined : undefined,
    Genres: metadata.genres, OfficialRating: certificationOf(metadata),
    RunTimeTicks: metadata.mediaType === 'movie' && metadata.runtimeMinutes ? metadata.runtimeMinutes * 600000000 : undefined,
    ChildCount: metadata.mediaType === 'series' ? metadata.seasons.filter(season => season.number > 0).length : undefined,
    RecursiveItemCount: metadata.mediaType === 'series' ? metadata.seasons.filter(season => season.number > 0).reduce((sum, season) => sum + season.episodeCount, 0) : undefined,
    People: (metadata.cast ?? []).slice().sort((a, b) => a.order - b.order).map(person => ({ Name: person.name, Type: 'Actor' }))
});

/**
 * A series' episodes on its page before it is added (ds.t26): the first season TMDB has episodes for, then the one chosen from the
 * season pill; one read of the plugin's TMDB title per season shown, kept while the next one is read.
 */
const useBrowseSeason = (api: Api, userId: string, metadata: TmdbMetadata, serverId: string): { browse?: BrowseSeason; loading: boolean } => {
    const seasons = useMemo(() => seasonsWithEpisodes(metadata), [metadata]);
    const [chosen, setChosen] = useState<number>();
    const season = chosen ?? (seasons.length ? seasons[0].number : undefined);
    const series = metadata.mediaType === 'series' && season !== undefined;
    const read = useQuery({
        ...discoverTitleQuery(api, userId, 'series', metadata.tmdbId, season),
        enabled: series, placeholderData: keepPreviousData
    });
    const answer = read.data;
    const episodes = useMemo(() => answer && tmdbSeasonEpisodes(answer.episodes ?? [], answer.metadata.episodeRatings,
        (number, episode) => '#' + getTmdbPath('series', metadata.tmdbId, serverId, number, episode), getTmdbImage(metadata.backdropPath, 'w300')),
    [answer, metadata.tmdbId, metadata.backdropPath, serverId]);
    const waiting = read.isPlaceholderData;
    const browse = useMemo(() => (series ? { episodes, seasons, open: setChosen, waiting } : undefined), [series, episodes, seasons, waiting]);
    return { browse, loading: series && read.isPending };
};

/**
 * About's facts for a TMDB title: Directed or Created by, Writers, Producers, Genres and the age rating; without the first and
 * the last under the poster head, which shows them.
 */
const aboutFacts = (data: TmdbDetailsProps['data'], by: string[], byWords: string, poster: boolean) => {
    const names = (type: string) => [...new Set(data.crew.filter(person => person.type === type).map(person => person.name))];
    const writers = names('Writer');
    const producers = names('Producer');
    const certification = certificationOf(data.metadata);
    return [!poster && by.length > 0 && { label: byWords, value: by.join(', ') },
        writers.length > 0 && { label: writers.length > 1 ? 'Writers' : 'Writer', value: writers.join(', ') },
        producers.length > 0 && { label: 'Producers', value: producers.join(', ') },
        data.metadata.genres.length > 0 && { label: 'Genres', value: data.metadata.genres.join(', ') },
        !poster && certification && { label: 'Age rating', value: certification }].filter(fact => !!fact) as { label: string; value: string }[];
};

/** TMDB's score as its own site shows it, a percent (ratings.md: the pill shows TMDb only until the title is in the library). */
const tmdbRatings = (metadata: TmdbMetadata): Rating[] => (metadata.communityRating ? [{ source: 'tmdb', value: metadata.communityRating * 10,
    scale: 'percent', votes: metadata.voteCount, provider: 'tmdb', stale: false }] : []);

/** The description's line allowance as on a library title's page: the hero's fit, or the poster head's (D288–D295). */
const useOverviewLines = (overview: React.RefObject<HTMLDivElement>, view: { tv: boolean; poster: boolean }, series: boolean, has: boolean) => {
    const { tv, poster } = view;
    const narrow = useNarrowComputer() && !tv;
    const flow = useFlowWindow() && !tv;
    const fit = fitOf(!poster, series ? 'Series' : 'Movie', { tv, narrow, flow });
    return useFitLines(fit.base, overview, fit.fits && has);
};

/** The page root's classes: the poster head's golden title head, else the hero's (a movie's top-aligned). */
const heroClass = (poster: boolean, series: boolean) => {
    if (poster) return 'jfmod-titleTop';
    return series ? 'jfmod-titleTop jfmod-titleE' : 'jfmod-titleTop jfmod-titleE jfmod-titleMovie';
};

/**
 * A library title's poster-head lines: Directed or Created by, then the year, runtime, age rating and ratings, and a series'
 * episodes and seasons (TitleLines).
 */
const PhoneLines: FC<{ item: BaseItemDto; by: string[]; byWords: string; children: ReactNode }> = ({ item, by, byWords, children }) => <>
    {by.length > 0 && <div className='by'><span className='jfmod-byLabel'>{byWords}</span> <u>{by.join(', ')}</u></div>}
    <div className='meta'>{item.ProductionYear && <span>{item.ProductionYear}</span>}
        {!!item.RunTimeTicks && <span>{datetime.getDisplayDuration(item.RunTimeTicks)}</span>}
        {item.OfficialRating && <span className='badge'>{item.OfficialRating}</span>}{children}
        {!!item.RecursiveItemCount && <span>{item.RecursiveItemCount} episodes · {item.ChildCount} seasons</span>}</div></>;

/** The poster head's facts under the description, as a library title's shows its own: Starring, Writers, Producers, Genres. */
const PhoneFacts: FC<{ item: BaseItemDto; facts: { label: string; value: string }[] }> = ({ item, facts }) => {
    const names = (item.People ?? []).slice(0, 3).map(person => person.Name).join(', ');
    const lines = [...(names ? [{ label: 'Starring', value: names }] : []), ...facts];
    return lines.length > 0 ? <div className='jfmod-titleFacts'>{lines.map(fact => <div key={fact.label} className='tags'>
        <span className='jfmod-titleFactLabel'>{fact.label}</span><b>{fact.value}</b></div>)}</div> : null;
};

/**
 * ds.t26 (the user, 2026-12-22; workspace reviews/add-to-library/mockup): a TMDB movie or series not in the library is drawn from
 * TMDB's answer as its library title page will be: on a computer and the TV the hero (ds.t20: the facts line, the TMDb ratings
 * pill, Add to Library alone in Play's glass, the description and credits, a series' season pill and episode row; Cast and About
 * below), elsewhere the poster head (its lines, Add, the description and fact lines, the season slider, Cast).
 */
const TitleHero: FC<TmdbDetailsProps & { add: ReactNode }> = ({ api, data, serverId, userId, add }) => {
    const { metadata, crew, creators } = data;
    const device = useContext(DesignContext);
    const tv = device === 'tv';
    // The poster head wherever a library title draws it: not a computer or the TV (a phone, a narrow window without touch).
    const poster = device !== 'computer' && !tv;
    const root = useRef<HTMLDivElement>(null);
    const overview = useRef<HTMLDivElement>(null);
    const movie = metadata.mediaType === 'movie';
    const item = useMemo(() => tmdbItem(metadata, serverId), [metadata, serverId]);
    const season = useBrowseSeason(api, userId, metadata, serverId);
    // The loading row holds the episode row's room while the season is read (the hero is drawn at once).
    const series = { ...useSeriesEpisodes(undefined, season.browse), ...(season.loading && { loading: true }) };
    const row = series.active || series.loading;
    const lines = useOverviewLines(overview, { tv, poster }, row, !!metadata.overview);
    useDpad(root, !poster, tv);
    const by = movie ? [...new Set(crew.filter(person => person.type === 'Director').map(person => person.name))] : creators;
    const byWords = movie ? 'Directed by' : 'Created by';
    const ratings = tmdbRatings(metadata);
    const facts = aboutFacts(data, by, byWords, poster);
    const actors = (metadata.cast ?? []).slice().sort((a, b) => a.order - b.order);
    const reading = <div className='jfmod-titleReading'>
        <div className='jfmod-titleText'>{metadata.overview && <div ref={overview} className='overview'>
            <Clamp lines={lines} computer={!poster} full={{ title: metadata.title, text: metadata.overview }}><p data-ds-overview=''>{metadata.overview}</p></Clamp></div>}</div>
        {poster ? <PhoneFacts item={item} facts={facts} /> : <Credits item={item} byWords={byWords} by={by.length > 0 && by.join(', ')} />}
    </div>;
    const ratingsGroup = <div className='jfmod-metaRatings'>
        <RatingsGroup ratings={ratings} sources={['tmdb']} ready wanted={ratings.length > 0}
            title={{ title: metadata.title, movie, imdbId: metadata.imdbId, tmdbId: metadata.tmdbId }} />
    </div>;
    const lineOfFacts = poster ? <PhoneLines item={item} by={by} byWords={byWords}>{ratingsGroup}</PhoneLines> : <FactsLine item={item}>{ratingsGroup}</FactsLine>;
    const pill = <div className={'actbar focuscontainer-x jfmod-split' + (device === 'phone' ? ' jfmod-inside' : '')}><div className='jfmod-glP glassy nf'>{add}</div></div>;
    const head = <Head titleTop hero={!poster} fade title={metadata.title} art={getTmdbImage(metadata.backdropPath, 'w1280')} poster={getTmdbImage(metadata.posterPath, 'w500')}
        lines={lineOfFacts} pill={pill} reading={!poster && reading}>{poster ? reading : null}</Head>;
    return <div ref={root} className={heroClass(poster, row)}>
        {poster ? head : <div className={'jfmod-screen1' + (row ? ' jfmod-screenRow' : '')}>{head}{row && <EpisodeStrip series={series} />}</div>}
        <div className='plain titlefoot'>
            {poster && row && <EpisodeStrip series={series} />}
            {actors.length > 0 && <Section title='Cast' name='cast'>{actors.map(person => <BrowseCell key={`${person.id}:${person.order}`} person
                image={getTmdbImage(person.profilePath, 'w185')} title={person.name} second={person.character || globalize.translate('Actor')} />)}</Section>}
            {!poster && <About title={metadata.title} facts={facts} file={{ sources: [], onSelect: () => undefined }} />}
        </div>
    </div>;
};

/**
 * ds.t26: a movie's and a series' page is drawn as a library title's page on every layout (a tablet as a computer, as there); a
 * season's and an episode's page keep the poster head.
 */
export const BrowsePage: FC<TmdbDetailsProps & { add: ReactNode }> = props => (props.season === undefined ?
    <Root tabletAsComputer><TitleHero {...props} /></Root> : <Root><PosterBrowsePage {...props} /></Root>);

/** ds2.js P.browse and ds.js season episode rows for a TMDB season's and episode's page, with the existing TMDB response and Add command. */
const PosterBrowsePage: FC<TmdbDetailsProps & { add: ReactNode }> = ({ data, serverId, season, episode: number, add }) => {
    const { metadata, crew } = data;
    const episodes = (data.episodes ?? []).slice().sort((a, b) => a.episodeNumber - b.episodeNumber);
    const episode = number === undefined ? undefined : episodes.find(item => item.episodeNumber === number);
    const tmdbSeason = metadata.seasons.find(item => item.number === season);
    const isSeason = season !== undefined && number === undefined;
    const isEpisode = number !== undefined;
    const seasonName = tmdbSeason?.name || `Season ${season}`;
    const title = isEpisode ? `${number}. ${episode?.title ?? ''}` : seasonName;
    const episodeHref = (n: number) => '#' + getTmdbPath('series', metadata.tmdbId, serverId, season, n);
    const seriesHref = '#' + getTmdbPath('series', metadata.tmdbId, serverId);
    const seasonHref = (n: number) => '#' + getTmdbPath('series', metadata.tmdbId, serverId, n);
    const detailCrew = isEpisode ? episode?.credits?.crew ?? [] : crew;
    const namesOf = (type: string) => [...new Set(detailCrew.filter(person => person.type === type).map(person => person.name))];
    const directors = namesOf('Director');
    const writers = namesOf('Writer');
    const certification = certificationOf(metadata);
    const by = <div className='by'><a href={seriesHref}>{metadata.title}</a>{isEpisode && season !== undefined && <> › <a href={seasonHref(season)}>{seasonName}</a></>}</div>;
    const rating = isEpisode && episode ? metadata.episodeRatings?.[episode.tmdbId] : metadata.communityRating;
    const runtime = isEpisode ? episode?.runtimeMinutes : undefined;
    const overview = isEpisode ? episode?.overview ?? null : tmdbSeason?.overview || metadata.overview;
    const lines = <>{by}<div className='meta'>
        {isEpisode ? episode?.airDate && <span>{shortDate(episode.airDate)}</span> : <span>{yearOf(tmdbSeason?.airDate)}</span>}
        {!!runtime && <span>{datetime.getDisplayDuration(runtime * 600000000)}</span>}
        {isSeason && <span>{episodes.length || tmdbSeason?.episodeCount || 0} episodes</span>}
        {certification && <span className='badge'>{certification}</span>}
        {!!rating && <span className='star'><Icon name='star' />{rating.toFixed(1)}</span>}
    </div></>;
    const cast = [...(metadata.cast ?? []).map(person => ({ key: `cast:${person.id}:${person.order}`, name: person.name,
        role: roleLabel('Actor', person.character), profilePath: person.profilePath })), ...crewCards(detailCrew)];
    const guests = episode?.credits?.guestStars ?? [];
    return <><Head art={getTmdbImage(metadata.backdropPath, 'w1280')}
        poster={getTmdbImage(isEpisode ? episode?.stillPath : tmdbSeason?.posterPath || metadata.posterPath, 'w500')}
        title={title} lines={lines} wide={isEpisode} pill={<div className='actbar glassy focuscontainer-x'>{add}</div>}>
        <div className='overview'>{overview && <p>{overview}</p>}
            {writers.length > 0 && <p>{globalize.translate(writers.length > 1 ? 'Writers' : 'Writer')}: {writers.join(', ')}</p>}
            {isEpisode && directors.length > 0 && <p>{globalize.translate(directors.length > 1 ? 'Directors' : 'Director')}: {directors.join(', ')}</p>}
            {isEpisode && metadata.genres.length > 0 && <p>{globalize.translate(metadata.genres.length > 1 ? 'Genres' : 'Genre')}: {metadata.genres.join(', ')}</p>}
        </div>
    </Head><div className='plain' style={{ paddingBottom: '2.618em' }}>
        {isSeason && <div className='eps plain' data-ds-section='children'>{episodes.map(item => <EpisodeRow key={item.episodeNumber} episode={item}
            rating={metadata.episodeRatings?.[item.tmdbId]} href={episodeHref(item.episodeNumber)} />)}</div>}
        {isEpisode && cast.length > 0 && <Section title='Cast & Crew' name='cast'>{cast.map(person => <BrowseCell key={person.key} person
            image={getTmdbImage(person.profilePath, 'w185')} title={person.name} second={person.role} />)}</Section>}
        {isEpisode && guests.length > 0 && <Section title='Guest Stars' name='guests'>{guests.map(person => <BrowseCell key={person.id} person
            image={getTmdbImage(person.profilePath, 'w185')} title={person.name} second={roleLabel('GuestStar', person.character)} />)}</Section>}
        {isEpisode && episodes.length > 1 && <Section name='more' title={<>More from <a href={seasonHref(season!)}>{seasonName}</a></>}>
            {episodes.filter(item => item.episodeNumber !== number).map(item => <BrowseCell key={item.episodeNumber} wide
                image={getTmdbImage(item.stillPath, 'w300')} title={`${item.episodeNumber}. ${item.title}`}
                second={item.airDate ? shortDate(item.airDate) : undefined} href={episodeHref(item.episodeNumber)} />)}
        </Section>}
    </div></>;
};
