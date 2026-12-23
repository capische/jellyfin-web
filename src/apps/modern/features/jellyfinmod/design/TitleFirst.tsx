import type { BaseItemDto } from '@jellyfin/sdk/lib/generated-client';
import { QueryClientProvider } from '@tanstack/react-query';
import React, { type FC, useContext, useEffect, useMemo, useRef } from 'react';
import focusManager from 'components/focusManager';
import { queryClient } from 'utils/query/queryClient';

import { openingStep } from '../integration/openingLog';
import { Head } from './Head';
import { backdropBlur } from './imageReveal';
import { DesignContext, Root } from './Root';
import { LoadingRow, useSeriesEpisodes, type SeriesModel } from './SeriesEpisodes';
import { FactsLine } from './TitleAbout';
import { EpisodeTrackFields, headPill, MovieTracks, rootClass, TitlePill, TitleReading, useCutName, useHeadCommands, useOwnUserData, useVersion } from './TitlePage';
import { shownSource } from './titleCommands';
import { hasEpisodeRow, itemText } from './titleModel';
import { ActionsPlaceholder, CastPlaceholder, RatingsPlaceholder, TextPlaceholder, TrackPlaceholder } from './TitlePlaceholder';

/** The track line once the controls are drawn, a series' its episode to watch's; its shapes until then. */
const FirstTracks: FC<{ item?: BaseItemDto; series?: SeriesModel }> = ({ item, series }) => {
    if (!item) return <TrackPlaceholder />;
    if (!series) return <MovieTracks item={item} />;
    return series.active ? <EpisodeTrackFields series={series} placeholder={<TrackPlaceholder />} inert /> : null;
};

interface FirstProps {
    type: string;
    /** The address the page opens at, which says the episode a series starts on. */
    path: string;
    item?: BaseItemDto;
    art?: string;
    /** The title has a file: its controls and tracks are drawn; one with none keeps their shapes until its page knows its download. */
    tracks: boolean;
    /** The first frame's own element: its More finds its items here. */
    host: HTMLElement;
    /** OK pressed before there was a button: true once, when the controls are drawn. */
    takePress: () => boolean;
    /** More pressed: the page opens its own More when it takes over. */
    pressMore: () => void;
}

/** The file a movie's Play starts; an episode's page starts on its row's own. */
const movieFile = (item: BaseItemDto | undefined) => (item?.Type === 'Movie' ? shownSource(item)?.Id : undefined);

const FirstContent: FC<FirstProps> = ({ type, path, item: read, art, tracks, host, takePress, pressMore }) => {
    const device = useContext(DesignContext);
    const series = hasEpisodeRow(type);
    const ref = useRef<HTMLDivElement>(null);
    const item = useOwnUserData(ref, read);
    const text = useMemo(() => item && itemText(item), [item]);
    const episodes = useSeriesEpisodes(series ? item : undefined, undefined, path);
    const version = useVersion(ref, item, movieFile(item));
    const commands = useHeadCommands(undefined, item, type, true, undefined, version);
    const cutName = useCutName(ref, text?.title ?? '', !!text && type !== 'Movie' && type !== 'Series');
    // The controls once what they show is known: a series' episodes (its main button is the episode to watch), a movie's file.
    const ready = !!item && (series ? !episodes.pending : tracks);
    const pill = ready ? headPill(commands, episodes, undefined).commands.map(command => (command.key === 'btnMoreCommands' ? { ...command, run: pressMore } : command)) : [];
    useEffect(() => {
        if (!ready || device !== 'tv' || !ref.current) return;
        const main = ref.current.querySelector<HTMLElement>('.actbar button.play') ?? ref.current.querySelector<HTMLElement>('.actbar button');
        if (!main) return;
        openingStep('focus', () => focusManager.focus(main));
        // OK pressed while the frame had nothing to press: what it would have pressed now has the focus.
        if (takePress() && main.matches('button.play:not(.mainb)')) main.click();
    }, [ready, device, takePress]);
    return <div ref={ref} className={rootClass(true, true, series, type)}>
        <div className={'jfmod-screen1' + (series ? ' jfmod-screenRow' : '')}>
            <Head titleTop hero fade art={art} blur={backdropBlur(item)} title={text ? text.title : <TextPlaceholder lines={1} />}
                lines={item ? <FactsLine item={item}><RatingsPlaceholder /></FactsLine> :
                    <div className='meta jfmod-factsLine'><TextPlaceholder lines={1} /><RatingsPlaceholder /></div>}
                pill={item && pill.length > 0 ? <TitlePill view={host} item={version ?? item} commands={pill} series={episodes} split='stack' redesign download={false} /> :
                    <ActionsPlaceholder />}
                reading={item && text ? <TitleReading type={type} model={text} item={item} redesign name={cutName} /> :
                    <div className='jfmod-titleReading'><TextPlaceholder lines={2} /></div>}>
                {tracks && <FirstTracks item={ready ? item : undefined} series={series ? episodes : undefined} />}
            </Head>
            {series && <LoadingRow row />}
        </div>
        {!series && <div className='plain titlefoot'><CastPlaceholder /></div>}
    </div>;
};

/**
 * The first frame of a movie's or a series' page (ip.12, ip.17; the user, 2026-12-20: "spit them first including text … and only
 * then the rest"; 2026-12-21: "draw all buttons and episodes info"): the backdrop, the item's text, and the head's own working
 * controls (Play or Resume with its time, the actions, a series' episode to watch, the tracks), drawn with the page's own parts from
 * the item read at the press (or kept from the card's selection), so everything stands where the finished page has it. The ratings,
 * the episodes row and the cast are flat shapes until the page comes.
 */
export const TitleFirst: FC<FirstProps> = props => <QueryClientProvider client={queryClient}><Root tabletAsComputer>
    <FirstContent {...props} /></Root></QueryClientProvider>;
