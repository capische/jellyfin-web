import type { BaseItemDto } from '@jellyfin/sdk/lib/generated-client';
import { useQuery } from '@tanstack/react-query';
import React, { type FC, type ReactNode, useContext, useMemo, useState } from 'react';

import { playbackManager } from 'components/playback/playbackmanager';
import itemHelper from 'components/itemHelper';
import { ItemAction } from 'constants/itemAction';
import ItemsContainer from 'elements/emby-itemscontainer/ItemsContainer';
import { useApi } from 'hooks/useApi';
import { ServerConnections } from 'lib/jellyfin-apiclient';
import datetime from 'scripts/datetime';
import type { ItemDto } from 'types/base/models/item-dto';

import type { EntryDetail } from '../api/modApi';
import { ringLink } from '../components/DownloadStateMark';
import { airDateLong, episodeMark } from '../constants/fileState';
import { asNewVersion, downloadProgress, type DownloadProgress } from '../constants/queue';
import { sameItemId } from '../constants/versions';
import { RELEASES_CAPABILITY, usePluginCapabilities } from '../hooks/useAcquisition';
import { entryDetailQuery, entryIdQuery, nativeEpisodesQuery } from '../hooks/useEntries';
import { currentRowFor, packEpisodeView, useQueue, useQueueCapability } from '../hooks/useQueue';
import { PLACEHOLDER_NOTE } from '../integration/placeholderNote';
import { openReleasePicker } from '../integration/releasePicker';
import { restoreFocusTo } from '../integration/stockHeaderButton';
import type { EntryEpisode } from '../types/entry';
import type { QueueRow } from '../types/queue';
import { getEntryPath, getTmdbImage } from '../utils/entryLinks';
import { watchedLabel } from '../utils/watched';
import { Cloud, Icon } from './Icon';
import { Poster } from './Poster';
import { DesignContext } from './Root';
import { DownloadMark } from './StateMark';
import { miscFacts } from './titleModel';
import { useCellModel } from './useCellModel';

/*
 * The older season page's list, on the phone and a touch tablet (ip.45): Jellyfin's episodes, and between them the ones the plugin
 * lists that Jellyfin has no item for (P1.FU11). Both change with their queries, so a file that comes takes its place's row.
 */
interface RowFact { text: string; star?: boolean; className?: string; title?: string }
interface RowProps {
    data?: Record<string, unknown>;
    title: string;
    facts: RowFact[];
    overview?: string | null;
    image?: string;
    played?: boolean;
    /** How far it has been watched, in percent. */
    progress?: number;
    actions?: ReactNode;
    open: () => void;
    /** A press on the still plays it. */
    play?: () => void;
}

export const ListRow: FC<RowProps> = ({ data, title, facts, overview, image, played, progress, actions, open, play }) => {
    const phone = useContext(DesignContext) === 'phone';
    const [focus, setFocus] = useState(false);
    const still = <Poster src={image} icon='tv' className='stillimage' frame='still'>
        {played && <span className='pill2 tick'><Icon name='check' /></span>}
        {!!progress && <span className='prog'><i style={{ width: progress + '%' }} /></span>}</Poster>;
    const name = <><div className='nm'>{title}</div><div className='ln2'>{facts.map(fact => <span key={fact.text} className={fact.star ? 'star' : fact.className} title={fact.title}>
        {fact.star && <Icon name='star' />}{fact.text}</span>)}</div></>;
    const text = <p className='ov'>{overview}</p>;
    return <div className={'ep focusable' + (focus ? ' focus' : '')} role='link' {...data} tabIndex={0} onFocus={() => setFocus(true)} onBlur={() => setFocus(false)}
        onKeyDown={event => { if (event.key === 'Enter' && event.target === event.currentTarget) open(); }}
        onClick={event => {
            if ((event.target as Element).closest('button')) return;
            if (play && (event.target as Element).closest('.still')) play();
            else open();
        }}>
        {phone ? <><div className='top'>{still}<div className='body'>{name}</div>{actions}</div>{text}</> :
            <>{still}<div className='body'>{name}{text}</div>{actions}</>}
    </div>;
};

const RowButton: FC<{ label: string; icon: ReactNode; pressed?: boolean; data?: Record<string, string>; className?: string; onClick?: (event: React.MouseEvent<HTMLButtonElement>) => void }> = ({ label, icon, pressed, data, className = '', onClick }) =>
    <button type='button' className={'ib focusable' + (pressed ? ' on' : '') + className} data-tip={label} aria-label={label} aria-pressed={pressed} {...data} onClick={onClick}
        onFocus={event => event.currentTarget.classList.add('focus')} onBlur={event => event.currentTarget.classList.remove('focus')}>{icon}</button>;

/** An episode of the season as either side knows it, at the number it stands at. */
interface ListEpisode { number: number; item?: BaseItemDto; own?: EntryEpisode }
const listOf = (items: BaseItemDto[], entry: EntryDetail | undefined, season: number): ListEpisode[] => {
    const held = new Set(items.flatMap(({ IndexNumber: from, IndexNumberEnd: to }) => (from == null ? [] : Array.from({ length: (to ?? from) - from + 1 }, (_, at) => from + at))));
    const all = (entry?.episodes ?? []).filter(episode => episode.seasonNumber === season);
    const native = items.map(item => ({ number: item.IndexNumber ?? Infinity, item,
        own: all.find(episode => sameItemId(episode.placeholderItemId, item.Id) || sameItemId(episode.jellyfinItemId, item.Id)) ?? all.find(episode => episode.episodeNumber === item.IndexNumber) }));
    const missing = all.filter(episode => episode.availability !== 'onDisk' && !held.has(episode.episodeNumber) && !items.some(item => sameItemId(item.Id, episode.jellyfinItemId)))
        .map(own => ({ number: own.episodeNumber, own }));
    return [...native, ...missing].sort((a, b) => a.number - b.number);
};

interface Download { progress: DownloadProgress; row: QueueRow }
/** What the download of an episode says in its row: its figure on the facts line, and its mark. */
const useDownloads = (entryId: string | undefined, list: ListEpisode[]) => {
    const capability = useQueueCapability();
    const items = useQueue({ enabled: capability.available && !!entryId, poll: 'slow' }).data?.items;
    return useMemo(() => new Map(list.flatMap(({ own }): [string, Download][] => {
        const row = own && entryId && items ? currentRowFor(items, entryId, own.id) : undefined;
        const view = row && own && (row.pack ? packEpisodeView(row, own.id) : row);
        return view && view.state !== 'seeding' ? [[own!.id, { progress: asNewVersion(downloadProgress(view), [view]), row: view }]] : [];
    })), [entryId, items, list]);
};
const FIGURE: Partial<Record<DownloadProgress['kind'], string>> = { failed: ' figs fail', queued: ' wait', stalled: ' wait' };
const figureOf = ({ progress }: Download): RowFact => ({ text: progress.text, className: 'dlf' + (FIGURE[progress.kind] ?? '') + (progress.stale ? ' stale' : ''), title: progress.tooltip });

/** The end of a row: the file's state, or Download in its place, then the row's own actions. */
const Actions: FC<{ own?: EntryEpisode; missing: boolean; download?: Download; get?: (opener: HTMLElement) => void; children?: ReactNode }> = ({ own, missing, download, get, children }) => {
    const mark = own && missing ? episodeMark(own) : undefined;
    let state: ReactNode;
    if (download) {
        const { progress, row } = download;
        state = <span className='ib' data-ds-state-kind={progress.kind} data-tip={progress.tooltip} aria-label={progress.tooltip}><DownloadMark progress={progress} size='row' link={ringLink([row], progress)} /></span>;
    } else if (mark === 'missing' && get) {
        state = <RowButton label='Not Downloaded' icon={<Cloud />} data={{ 'data-ds-state-kind': 'not-downloaded' }} onClick={event => get(event.currentTarget)} />;
    } else if (mark) {
        const label = mark === 'unaired' && own?.airDate ? 'Airs ' + airDateLong(own.airDate) : 'Not Downloaded';
        const kind = mark === 'unaired' ? mark : 'not-downloaded';
        state = <span className='ib' data-ds-state-kind={kind} data-tip={label} aria-label={label}><DownloadMark kind={kind} size='row' /></span>;
    }
    return <div className='acts'>{state}{children}</div>;
};

const detailsOf = ({ Id: id = '', ServerId: serverId }: BaseItemDto) => `#/details?id=${encodeURIComponent(id)}&serverId=${encodeURIComponent(serverId ?? '')}`;

const NativeRow: FC<{ episode: ListEpisode & { item: BaseItemDto }; download?: Download; get?: (opener: HTMLElement) => void }> = ({ episode: { item, own }, download, get }) => {
    const phone = useContext(DesignContext) === 'phone';
    const model = useCellModel({ kind: 'native', nativeItem: item as ItemDto }, { action: ItemAction.Link, serverId: item.ServerId });
    const client = ServerConnections.getApiClient(item.ServerId ?? '');
    const missing = !!item.IsPlaceHolder && own?.availability !== 'onDisk';
    const playable = !item.IsPlaceHolder && playbackManager.canPlay(item);
    // The phone's row has no Played, and the state mark takes the heart's place (ds.js season).
    const marked = !!download || missing;
    const play = () => {
        playbackManager.play({ ids: [item.Id!], serverId: item.ServerId, startPositionTicks: item.UserData?.PlaybackPositionTicks ?? 0 }).catch(() => undefined);
    };
    const { Primary: primary } = item.ImageTags ?? {};
    const watched = watchedLabel({ ...item.UserData, Played: model.isPlayed });
    return <ListRow data={model.data} title={itemHelper.getDisplayName(item, { includeParentInfo: false })} overview={item.Overview?.replace(PLACEHOLDER_NOTE, '').trim()}
        facts={[...miscFacts(item, false).map(({ text, star }) => ({ text, star })), ...(download ? [figureOf(download)] : [])]}
        image={primary ? client?.getScaledImageUrl(item.Id!, { fillWidth: 500, fillHeight: 500, type: 'Primary', tag: primary }) : undefined}
        played={!!item.UserData?.Played} progress={item.UserData?.PlayedPercentage ?? undefined}
        open={() => {
            window.location.hash = detailsOf(item);
        }} play={playable ? play : undefined}
        actions={<Actions own={own} missing={missing} download={download} get={get}>
            {playable && <RowButton label='Play' icon={<Icon name='play' />} onClick={play} />}
            {!phone && itemHelper.canMarkPlayed(item) && <RowButton label={watched} icon={<Icon name='check' />} pressed={model.isPlayed} data={{ 'data-ds-watched': '' }}
                onClick={event => { void model.toggle(event, 'played'); }} />}
            {!(phone && marked) && itemHelper.canRate(item) && <RowButton label={model.isFavorite ? 'Favorite' : 'Add to Favorites'} icon={<Icon name='heart' />} pressed={model.isFavorite}
                onClick={event => { void model.toggle(event, 'favorite'); }} />}
            <RowButton label='More' icon={<Icon name='more' />} className=' itemAction' data={{ 'data-action': ItemAction.Menu }} />
        </Actions>} />;
};

export const SeasonList: FC<{ season: BaseItemDto }> = ({ season }) => {
    const { api, user } = useApi();
    const userId = user?.Id ?? '';
    const seriesId = season.SeriesId ?? '';
    const items = useQuery({ ...nativeEpisodesQuery(api!, userId, seriesId, season.Id ?? ''), enabled: !!api && !!userId && !!seriesId }).data;
    const entryId = useQuery({ ...entryIdQuery(api!, userId, seriesId), enabled: false }).data;
    const { data: entry, refetch } = useQuery({ ...entryDetailQuery(api!, userId, entryId ?? ''), enabled: false });
    const canAcquire = usePluginCapabilities(api, !!user?.Policy?.IsAdministrator).includes(RELEASES_CAPABILITY) && !!user?.Policy?.IsAdministrator;
    const list = useMemo(() => (items ? listOf(items, entry, season.IndexNumber ?? 0) : []), [items, entry, season.IndexNumber]);
    const downloads = useDownloads(entry?.entry.id, list);
    const getOf = (own?: EntryEpisode) => (canAcquire && entry && own ? (opener: HTMLElement) => {
        const back = () => restoreFocusTo(opener);
        openReleasePicker({ api: api!, entryId: entry.entry.id, title: entry.entry.title, mediaType: entry.entry.mediaType, episodes: entry.episodes, episodeId: own.id,
            episodePage: true, episodeListLoaded: entry.episodeListLoaded, onChanged: () => {
                refetch().catch(() => undefined);
            } }).then(back, back);
    } : undefined);
    if (!list.length) return null;
    return <ItemsContainer isPlain className='eps plain' queryKey={['JellyfinMod', 'TitleRows']}>{list.map(({ number, item, own }) => {
        const download = own && downloads.get(own.id);
        if (item) return <NativeRow key={item.Id} episode={{ number, item, own }} download={download} get={getOf(own)} />;
        const rating = entry?.entry.metadata?.episodeRatings?.[own!.tmdbId];
        return <ListRow key={own!.id} title={own!.episodeNumber + '. ' + own!.title} overview={own!.overview} image={getTmdbImage(own!.stillPath, 'w300')}
            facts={[...(own!.airDate ? [{ text: airDateLong(own!.airDate) }] : []), ...(own!.runtimeMinutes ? [{ text: datetime.getDisplayDuration(own!.runtimeMinutes * 600000000) }] : []),
                ...(rating ? [{ text: rating.toFixed(1), star: true }] : []), ...(download ? [figureOf(download)] : [])]}
            open={() => {
                window.location.hash = '#' + getEntryPath(entry!.entry.id, season.ServerId ?? undefined) + `&season=${own!.seasonNumber}&episode=${own!.episodeNumber}`;
            }} actions={<Actions own={own} missing download={download} get={getOf(own)} />} />;
    })}</ItemsContainer>;
};

/** A series' coming programs on Live TV; a press opens the program's page. */
export const ScheduleList: FC<{ programs: BaseItemDto[] }> = ({ programs }) =>
    <ItemsContainer isPlain className='eps plain' queryKey={['JellyfinMod', 'TitleRows']}>{programs.map(program => <ListRow key={program.Id} title={datetime.toLocaleString(datetime.parseISO8601Date(program.StartDate), { weekday: 'long', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}
        facts={[{ text: itemHelper.getDisplayName(program, { includeParentInfo: false }) }]} data={{ 'data-id': program.Id, 'data-serverid': program.ServerId, 'data-type': program.Type }}
        image={program.ChannelPrimaryImageTag ? ServerConnections.getApiClient(program.ServerId ?? '')?.getScaledImageUrl(program.ChannelId!, { type: 'Primary', tag: program.ChannelPrimaryImageTag, fillWidth: 80 }) : undefined}
        open={() => {
            window.location.hash = detailsOf(program);
        }} />)}</ItemsContainer>;
