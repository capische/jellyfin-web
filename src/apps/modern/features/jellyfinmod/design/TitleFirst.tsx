import type { BaseItemDto } from '@jellyfin/sdk/lib/generated-client';
import React, { type FC, useMemo } from 'react';

import { Head } from './Head';
import { Root } from './Root';
import { LoadingRow } from './SeriesEpisodes';
import { FactsLine } from './TitleAbout';
import { rootClass, TitleReading } from './TitlePage';
import { itemText } from './titleModel';
import { ActionsPlaceholder, CastPlaceholder, RatingsPlaceholder, TextPlaceholder, TrackPlaceholder } from './TitlePlaceholder';

/**
 * The first frame of a movie's or a series' page (ip.12; the user, 2026-12-20: "spit them first including text … and only then the
 * rest"): the backdrop and the item's text, drawn with the page's own parts so every line stands where the finished page has it,
 * and flat shapes for the ratings, the buttons, the tracks, the episodes and the cast. Before the item is known its text is bars.
 */
export const TitleFirst: FC<{ type: string; item?: BaseItemDto; art?: string; tracks: boolean }> = ({ type, item, art, tracks }) => {
    const series = type === 'Series';
    const text = useMemo(() => item && itemText(item), [item]);
    return <Root tabletAsComputer><div className={rootClass(true, true, series)}>
        <div className={'jfmod-screen1' + (series ? ' jfmod-screenRow' : '')}>
            <Head titleTop hero fade art={art} title={text ? text.title : <TextPlaceholder lines={1} />}
                lines={item ? <FactsLine item={item}><RatingsPlaceholder /></FactsLine> :
                    <div className='meta jfmod-factsLine'><TextPlaceholder lines={1} /><RatingsPlaceholder /></div>}
                pill={<ActionsPlaceholder />}
                reading={item && text ? <TitleReading type={type} model={text} item={item} redesign /> :
                    <div className='jfmod-titleReading'><TextPlaceholder lines={2} /></div>}>
                {tracks && <TrackPlaceholder />}
            </Head>
            {series && <LoadingRow row />}
        </div>
        {!series && <div className='plain titlefoot'><CastPlaceholder /></div>}
    </div></Root>;
};
