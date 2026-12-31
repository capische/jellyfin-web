import React, { type FC, memo, useMemo, useRef, useState } from 'react';
import { useQueries } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { getSections, getFetchDataFn, getRouteUrl } from 'apps/legacy/controllers/favorites';
import Page from 'components/Page';
import ItemsContainer from 'elements/emby-itemscontainer/ItemsContainer';
import Scroller from './scroller/Scroller';
import layoutManager from 'components/layoutManager';
import { useApi } from 'hooks/useApi';
import { ServerConnections } from 'lib/jellyfin-apiclient';
import globalize from 'lib/globalize';
import { setCardData } from 'components/cardbuilder/cardBuilder';
import { ItemAction } from 'constants/itemAction';
import { CardShape } from 'components/cardbuilder/utils/shape';
import type { ItemDto } from 'types/base/models/item-dto';
import type { CardOptions } from 'types/cardOptions';
import { TV_GRID_LOADING, useTvGridFocus } from '../hooks/useTvGridFocus';
import { Cell, CellSkeleton } from './Cell';
import { Root } from './Root';
import { useIdleStep } from './useDrawnCards';
import { usePicturesAhead } from './usePicturesAhead';
import LibraryCast from '../components/LibraryCast';

type FavoriteSection = ReturnType<typeof getSections>[number];
/** Cards of a row in each of its drawings on the TV: its screen shows seven at most. */
const PART = 8;
/** Rows in the page's first drawing on the TV: its screen shows two. */
const FIRST_ROWS = 2;

const Favorites: FC<{ section: FavoriteSection; items: ItemDto[]; whole: boolean; left?: string; reload: () => void }> = ({ section, items, whole, left, reload }) => {
    const row = usePicturesAhead();
    const { user, serverId } = useApi();
    const queryKey = useMemo(() => ['User', user?.Id, 'Items'], [user?.Id]);
    const cells = useMemo(() => {
        const options: CardOptions = { ...section, action: section.action as ItemAction | undefined, shape: section.types === 'Episode' ? CardShape.Backdrop : section.shape,
            serverId, queryKey };
        setCardData(items, options);
        return items.map(item => <Cell key={item.Id} row={{ kind: 'native', nativeItem: item }} options={options} />);
    }, [section, items, serverId, queryKey]);
    // On the TV to under the card Back returns to, and further once every row is there (`whole`).
    const [parts, setParts] = useState(1);
    const back = left ? items.findIndex(item => left === 'id:' + item.Id) : -1;
    const drawn = layoutManager.tv ? Math.max(parts * PART, back + 1 + PART) : items.length;
    useIdleStep(whole && drawn < items.length, drawn, () => setParts(Math.ceil(drawn / PART) + 1));
    return <div ref={row} className='sect plain'><h2 className='rowt'>
        <a href={getRouteUrl(section, serverId)}>{globalize.translate(section.name)}</a></h2>
    <LibraryCast items={items}><Scroller className='ds-rowframe' isCenterFocusEnabled isAllowNativeSmoothScrollEnabled>
        <ItemsContainer isPlain className='rowx scrollSlider focuscontainer-x' queryKey={queryKey} reloadItems={reload}>{cells.slice(0, drawn)}</ItemsContainer>
    </Scroller></LibraryCast></div>;
};
// `memo`: a row that comes does not draw those above it again.
const FavoritesRow = memo(Favorites);

/** Favorites keeps the legacy section queries, including every extra media kind the mockup does not show. */
export const FavoritesPage: FC = () => {
    const { api, user, serverId } = useApi();
    const apiClient = serverId ? ServerConnections.getApiClient(serverId) : undefined;
    const [params] = useSearchParams();
    const ref = useRef<HTMLDivElement>(null);
    const left = useTvGridFocus(ref);
    const sections = useMemo(() => getSections(), []);
    const results = useQueries({ queries: sections.map(section => ({
        queryKey: ['User', user?.Id, 'Items', 'Favorites', section.types, params.get('topParentId')],
        queryFn: () => getFetchDataFn(section).call({ apiClient }) as Promise<{ Items: ItemDto[] }>,
        enabled: !!api && !!user?.Id,
        placeholderData: (previous: { Items: ItemDto[] } | undefined) => previous
    })) });
    const pending = results.some(result => result.isPending);
    const filled = sections.map((section, index) => ({ section, items: results[index].data?.Items ?? [], reload: results[index].refetch })).filter(({ items }) => items.length);
    const hasItems = filled.length > 0;
    // The TV draws the first screen, then in idle moments each row under it, then each row's cards past the screen, a part at a time.
    const [idle, setIdle] = useState(0);
    const steps = Math.max(0, filled.length - FIRST_ROWS);
    const step = layoutManager.tv ? idle : steps;
    useIdleStep(step < steps, step, () => setIdle(step + 1));
    let body;
    if (pending && !hasItems) {
        body = <div className='sect' aria-busy='true'><div className='rowx'>{Array.from({ length: 6 }, (_, index) => <CellSkeleton key={index} />)}</div></div>;
    } else if (!hasItems) {
        body = <div className='empty'><h3>{results.some(result => result.isError) ? 'Unable to load favorites' : 'No favorites yet'}</h3>
            <p>Tap the heart on a movie, a show, an episode or a person and it appears here.</p>
            {results.some(result => result.isError) && <button className='btn' onClick={() => {
                results.forEach(result => {
                    void result.refetch();
                });
            }}>Retry</button>}</div>;
    } else {
        body = filled.slice(0, FIRST_ROWS + step).map(({ section, items, reload }) => <FavoritesRow key={section.types} section={section} items={items}
            reload={reload} whole={step >= steps} left={left} />);
    }
    return <Page id='favoritesPage' title='Favorites' className='mainAnimatedPage libraryPage jfmod-libraryGridPage'>
        <Root><div ref={ref} className='plain' style={{ paddingBottom: '2.618em' }} {...{ [TV_GRID_LOADING]: pending || step < steps ? '' : undefined }}>
            {body}
        </div></Root>
    </Page>;
};
