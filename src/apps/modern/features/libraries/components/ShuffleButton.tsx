import type { ActionRenderer } from '../../jellyfinmod/design/Action';
import { CollectionType } from '@jellyfin/sdk/lib/generated-client/models/collection-type';
import { ItemSortBy } from '@jellyfin/sdk/lib/generated-client/models/item-sort-by';
import React, { FC, useCallback } from 'react';
import Shuffle from '@mui/icons-material/Shuffle';
import Button from '@mui/material/Button';

import { useLibrary } from 'apps/modern/features/libraries/hooks/useLibrary';
import { playbackManager } from 'components/playback/playbackmanager';
import globalize from 'lib/globalize';
import { getFiltersQuery } from 'utils/items';
import { LibraryViewSettings } from 'types/library';
import { LibraryTab } from 'types/libraryTab';
import type { ItemDto } from 'types/base/models/item-dto';

interface ShuffleButtonProps {
    renderButton?: ActionRenderer;
    item: ItemDto | undefined
    items: ItemDto[]
    viewType: LibraryTab
    collectionType: CollectionType | undefined
    hasFilters: boolean
    isTextVisible: boolean
    libraryViewSettings: LibraryViewSettings
    disabled?: boolean
    /** JellyfinMod: the combined grid's own state, when it owns the page and the stock query does not run. */
    isPending?: boolean
    totalRecordCount?: number
}

const ShuffleButton: FC<ShuffleButtonProps> = ({
    renderButton,
    item,
    items,
    viewType,
    collectionType,
    hasFilters,
    isTextVisible,
    libraryViewSettings,
    disabled = false,
    isPending: pendingOverride,
    totalRecordCount: totalOverride
}) => {
    const { itemsResult } = useLibrary();
    const isPending = pendingOverride ?? itemsResult?.isPending ?? true;
    const totalRecordCount = totalOverride ?? itemsResult?.data?.TotalRecordCount ?? 0;

    const shuffle = useCallback(() => {
        // For the Homevideos library Videos tab, pass items directly to playback since
        // the playback manager hardcodes MediaTypes: 'Photo' for the Homevideos library
        // which would exclude videos from the queue
        if (item && !hasFilters && !(viewType === LibraryTab.Videos && collectionType === CollectionType.Homevideos)) {
            playbackManager.shuffle(item);
        } else {
            playbackManager.play({
                items,
                autoplay: true,
                queryOptions: {
                    ParentId: item?.Id ?? undefined,
                    ...getFiltersQuery(viewType, libraryViewSettings),
                    SortBy: [ItemSortBy.Random]
                }
            }).catch(err => {
                console.error('[ShuffleButton] failed to play', err);
            });
        }
    }, [collectionType, hasFilters, item, items, libraryViewSettings, viewType]);

    return (
        renderButton ? renderButton({ onClick: shuffle, disabled: disabled || isPending || totalRecordCount === 0, title: globalize.translate('Shuffle') }) : (<Button
            title={globalize.translate('Shuffle')}
            startIcon={isTextVisible ? <Shuffle /> : undefined}
            onClick={shuffle}
            disabled={disabled || isPending || totalRecordCount <= 1}
        >
            {isTextVisible ? (
                globalize.translate('Shuffle')
            ) : (
                <Shuffle />
            )}
        </Button>)
    );
};

export default ShuffleButton;
