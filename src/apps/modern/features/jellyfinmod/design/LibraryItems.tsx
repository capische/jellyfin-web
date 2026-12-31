import React, { type FC, useCallback, useLayoutEffect, useMemo, useState } from 'react';
import { ImageType } from '@jellyfin/sdk/lib/generated-client/models/image-type';
import { ItemSortBy } from '@jellyfin/sdk/lib/generated-client/models/item-sort-by';
import { useLibrary } from 'apps/modern/features/libraries/hooks/useLibrary';
import ItemsView from 'apps/modern/features/libraries/components/ItemsView';
import { useApi } from 'hooks/useApi';
import { CardShape } from 'components/cardbuilder/utils/shape';
import { setCardData } from 'components/cardbuilder/cardBuilder';
import ItemsContainer from 'elements/emby-itemscontainer/ItemsContainer';
import type { BrowseResult } from '../api/modApi';
import type { BrowseRow } from '../types/browse';
import { type LibraryViewSettings, ViewMode } from 'types/library';
import { Cell, CellSkeleton } from './Cell';
import { useDrawnCards } from './useDrawnCards';
import { useGridPicturesAhead } from './usePicturesAhead';
import LibraryCast from '../components/LibraryCast';

const NO_ROWS: BrowseRow[] = [];
/** The plugin's own rows, where they are more than the library's or a filter only it answers is on. */
const combinedRows = (data: BrowseResult | undefined, settings?: LibraryViewSettings) => (data && (data.hasCatalogEntries || settings?.Filters?.FileStates?.length
    || settings?.Filters?.RetentionDueWithinDays) ? data : undefined);
const isPosterGrid = (settings?: LibraryViewSettings) => settings?.ViewMode !== ViewMode.ListView && (settings?.ImageType ?? ImageType.Primary) === ImageType.Primary;

/** `left`: the card Back returns to, which the page draws to. */
export const LibraryItems: FC<{ left?: string }> = ({ left }) => {
    const { id, content, viewSettings, setViewSettings, browseResult, itemsResult } = useLibrary();
    const { api, user, serverId } = useApi();
    const [width, setWidth] = useState(window.innerWidth);
    useLayoutEffect(() => {
        const resize = () => setWidth(window.innerWidth);
        window.addEventListener('resize', resize);
        return () => window.removeEventListener('resize', resize);
    }, []);
    const reset = useCallback(() => setViewSettings?.(previous => ({ ...previous, StartIndex: 0, Filters: undefined, Alphabet: undefined })), [setViewSettings]);
    const combined = combinedRows(browseResult?.data, viewSettings);
    const items = itemsResult?.data?.Items;
    const rows: BrowseRow[] = useMemo(() => combined?.items ?? (items ?? []).map(nativeItem => ({ kind: 'native', nativeItem })), [combined, items]);
    const posters = isPosterGrid(viewSettings);
    // The rows of the page or filter before stand in until the new ones answer.
    const settings = JSON.stringify(viewSettings ?? null);
    const [list, setList] = useState(settings);
    if (list !== settings && !browseResult?.isPlaceholderData) setList(settings);
    const drawn = useDrawnCards(posters ? rows : NO_ROWS, list, left);
    const grid = useGridPicturesAhead(drawn);
    const queryKey = useMemo(() => (combined ? ['JellyfinMod', api?.basePath, user?.Id, 'Browse'] : ['User', user?.Id, 'Items']), [combined, api, user?.Id]);
    const alwaysShowCountdown = !!viewSettings?.Filters?.RetentionDueWithinDays;
    // Kept, so a row added to the grid does not draw the cards above it again.
    const cells = useMemo(() => {
        const options = { shape: CardShape.Portrait, imageType: ImageType.Primary, showTitle: true, showYear: true, context: content?.collectionType ?? undefined, serverId, queryKey };
        setCardData(rows.flatMap(row => row.kind === 'native' ? [row.nativeItem] : []), options);
        return rows.map((row, index) => <Cell key={row.kind === 'native' ? row.nativeItem.Id : row.entry.id} row={row} options={options} gridIndex={index} alwaysShowCountdown={alwaysShowCountdown} />);
        // eslint-disable-next-line react-hooks/exhaustive-deps -- the pictures asked for are as wide as the window's posters
    }, [rows, queryKey, content?.collectionType, serverId, alwaysShowCountdown, width]);
    if (!posters) return <ItemsView />;
    const loading = browseResult?.isSelectingSource || (!combined && (!itemsResult || itemsResult.isPending));
    const error = combined ? browseResult?.error : itemsResult?.error;
    // A computer window narrowed to a phone's width keeps the phone's two posters a row.
    const count = Math.max(2, Math.round((width - width * 0.033 - 5.236 * 14.88 + 2 * 14.88) / (16.18 * 14.88)));
    const emptyKind = content?.collectionType === 'tvshows' ? 'shows' : 'movies';
    let body;
    if (loading) {
        body = <div className='grid libposters' aria-busy='true' aria-label='Loading' style={{ '--n': count } as React.CSSProperties}>
            {Array.from({ length: 14 }, (_, index) => <CellSkeleton key={index} library />)}
        </div>;
    } else if (error && !rows.length) {
        body = <div className='empty' role='alert'><h3>Unable to load this view</h3>
            <p>{error.message}</p><button className='btn' onClick={() => { void (combined ? browseResult?.refetch() : itemsResult?.refetch()); }}>Retry</button></div>;
    } else if (!rows.length) {
        body = <div className='empty'><h3>Nothing here</h3><p>This view has no {emptyKind} yet. Add one from Search, or clear the filter.</p>
            <button className='btn' onClick={reset}>Clear Filter</button></div>;
    } else {
        body = <LibraryCast rows={rows}><ItemsContainer isPlain className='grid libposters' parentId={id} queryKey={queryKey}
            reloadItems={combined ? browseResult?.refetch : itemsResult?.refetch}>
            {cells.slice(0, drawn)}
        </ItemsContainer></LibraryCast>;
    }
    return <div ref={grid} className='libgrid' style={{ '--n': count } as React.CSSProperties}>
        {body}
        {content?.isAlphabetPickerEnabled && !viewSettings?.SortBy.includes(ItemSortBy.Random) && <div className='rail' aria-label='Alphabet'>
            {'#ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map(letter => <button key={letter} className='focusable'
                aria-label={letter} aria-pressed={viewSettings?.Alphabet === letter}
                onFocus={event => {
                    const rail = event.currentTarget.parentElement;
                    if (rail && rail.scrollHeight > rail.clientHeight) event.currentTarget.scrollIntoView({ block: 'nearest', inline: 'nearest' });
                }}
                onClick={() => setViewSettings?.(previous => ({ ...previous, StartIndex: 0, Alphabet: previous.Alphabet === letter ? undefined : letter }))}><span className={viewSettings?.Alphabet === letter ? 'on' : undefined}>{letter}</span></button>)}
        </div>}
    </div>;
};
