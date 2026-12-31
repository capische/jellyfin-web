import type { BaseItemDto } from '@jellyfin/sdk/lib/generated-client/models/base-item-dto';
import { CollectionType } from '@jellyfin/sdk/lib/generated-client/models/collection-type';
import { ItemSortBy } from '@jellyfin/sdk/lib/generated-client/models/item-sort-by';
import { hashKey, useQueryClient } from '@tanstack/react-query';
import React, { type FC, useEffect, useSyncExternalStore } from 'react';
import { useLocalStorage } from 'usehooks-ts';

import { getDefaultLibraryViewSettings, getSettingsKey } from 'apps/modern/features/libraries/utils/settings';
import { useUserViews } from 'hooks/api/useUserViews';
import type { LibraryViewSettings } from 'types/library';
import { LibraryTab } from 'types/libraryTab';

import { useBrowseQuery } from '../hooks/useBrowse';
import { useHomeStands } from '../utils/homeStands';
import { isPosterGrid } from '../utils/posterGrid';

/** The libraries whose first page of posters is read, by id: the TV builds those pages ahead (`KeptLibraries`). */
let read: readonly string[] = [];
const told = new Set<() => void>();
const tellRead = (id: string, is: boolean) => {
    if (read.includes(id) === is) return;
    read = is ? [...read, id] : read.filter(other => other !== id);
    for (const tell of told) tell();
};
const subscribe = (tell: () => void) => {
    told.add(tell);
    return () => {
        told.delete(tell);
    };
};
export const useLibrariesRead = () => useSyncExternalStore(subscribe, () => read);

const LibraryAhead: FC<{ view: BaseItemDto }> = ({ view }) => {
    const queryClient = useQueryClient();
    const tab = view.CollectionType === CollectionType.Tvshows ? LibraryTab.Series : LibraryTab.Movies;
    const [settings] = useLocalStorage<LibraryViewSettings>(getSettingsKey(tab, view.Id), getDefaultLibraryViewSettings(tab));
    const { options } = useBrowseQuery(tab, view.Id, settings);
    // A shuffled page has an order of its own on every visit.
    const wanted = !!options.enabled && !settings.SortBy.includes(ItemSortBy.Random);
    const posters = isPosterGrid(settings);
    const key = hashKey(options.queryKey);
    useEffect(() => {
        if (!wanted) return;
        let on = true;
        void queryClient.prefetchQuery({ ...options, staleTime: Infinity }).then(() => {
            if (on && posters && queryClient.getQueryData(options.queryKey)) tellRead(view.Id!, true);
        });
        return () => {
            on = false;
            tellRead(view.Id!, false);
        };
        // The key is the whole question.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [queryClient, wanted, key, posters]);
    return null;
};

/**
 * Shows and Movies read ahead, once Home stands (the user, 2026-12-29: "should be quick as hell"): a click draws the rows at once, and the
 * page reads them again behind them. Rows already known, from this start or an earlier one, are not asked for here.
 */
export const LibrariesAhead: FC = () => {
    const { data: views } = useUserViews();
    const stands = useHomeStands();
    const libraries = stands ? views?.Items ?? [] : [];
    return libraries.filter(view => view.CollectionType === CollectionType.Tvshows || view.CollectionType === CollectionType.Movies)
        .map(view => <LibraryAhead key={view.Id} view={view} />);
};
