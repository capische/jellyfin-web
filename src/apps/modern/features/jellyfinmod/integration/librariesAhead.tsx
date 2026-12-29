import type { BaseItemDto } from '@jellyfin/sdk/lib/generated-client/models/base-item-dto';
import { CollectionType } from '@jellyfin/sdk/lib/generated-client/models/collection-type';
import { ItemSortBy } from '@jellyfin/sdk/lib/generated-client/models/item-sort-by';
import { hashKey, useQueryClient } from '@tanstack/react-query';
import React, { type FC, useEffect } from 'react';
import { useLocalStorage } from 'usehooks-ts';

import { getDefaultLibraryViewSettings, getSettingsKey } from 'apps/modern/features/libraries/utils/settings';
import { useUserViews } from 'hooks/api/useUserViews';
import type { LibraryViewSettings } from 'types/library';
import { LibraryTab } from 'types/libraryTab';

import { useBrowseQuery } from '../hooks/useBrowse';
import { useHomeStands } from '../utils/homeStands';

const LibraryAhead: FC<{ view: BaseItemDto }> = ({ view }) => {
    const queryClient = useQueryClient();
    const tab = view.CollectionType === CollectionType.Tvshows ? LibraryTab.Series : LibraryTab.Movies;
    const [settings] = useLocalStorage<LibraryViewSettings>(getSettingsKey(tab, view.Id), getDefaultLibraryViewSettings(tab));
    const { options } = useBrowseQuery(tab, view.Id, settings);
    // A shuffled page has an order of its own on every visit.
    const wanted = !!options.enabled && !settings.SortBy.includes(ItemSortBy.Random);
    const key = hashKey(options.queryKey);
    useEffect(() => {
        if (wanted) void queryClient.prefetchQuery({ ...options, staleTime: Infinity });
        // The key is the whole question.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [queryClient, wanted, key]);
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
