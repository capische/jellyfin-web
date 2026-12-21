import type { CollectionType } from '@jellyfin/sdk/lib/generated-client/models/collection-type';
import React, { type FC } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useDebounceValue } from 'usehooks-ts';

import Page from 'components/Page';
import useSearchParam from 'hooks/useSearchParam';
import globalize from 'lib/globalize';

import { Root } from '../design/Root';
import { SearchBody, Suggestions } from '../design/Search';
import CatalogSearchResults from '../components/CatalogSearchResults';

const COLLECTION_TYPE_PARAM = 'collectionType';
const PARENT_ID_PARAM = 'parentId';
const QUERY_PARAM = 'query';
/** The library answers each term at once; this short rest only skips the letters of a word typed quickly (sr.1). */
const LOCAL_REST_MS = 200;
/**
 * TMDB and the People and Episodes rows wait until the term has rested this long (sr.1), so a word spelled letter by letter on
 * the TV remote reads only the library for each letter.
 */
const FULL_REST_MS = 1000;

/**
 * The JellyfinMod Search page (P7.S6).
 *
 * Upstream's search page, field for field: the same `Page`, the same `SearchFields` and the same suggestions when the
 * field is empty. The library half of the results starts after a short rest; TMDB and the extra rows after a longer one. The single difference is the results component — `CatalogSearchResults`,
 * which renders upstream's own `SearchResults` sections and adds the Add-from-TMDB zone beneath them (W4, W13).
 *
 * This used to be an edit to `apps/legacy/routes/search.tsx`, swapping that one import. Owning the route here
 * instead is what lets that upstream file go back to its upstream text (§3.2), so "plugin off" is stock by
 * construction rather than by gating.
 *
 * Registered for both layouts, because both route tables resolve `search` to the same React component; nothing
 * about this page is layout-specific beyond what upstream's own components already handle.
 */
const SearchPage: FC = () => {
    const [searchParams] = useSearchParams();
    const parentIdQuery = searchParams.get(PARENT_ID_PARAM) || undefined;
    const collectionTypeQuery = (searchParams.get(COLLECTION_TYPE_PARAM) || undefined) as CollectionType | undefined;
    const [query, setQuery] = useSearchParam(QUERY_PARAM);
    const [debouncedQuery] = useDebounceValue(query, LOCAL_REST_MS);
    const [restedQuery] = useDebounceValue(query, FULL_REST_MS);

    return (
        <Page
            id='searchPage'
            title={globalize.translate('Search')}
            className='mainAnimatedPage libraryPage allLibraryPage noSecondaryNavPage jfmod-searchPage'
        >
            <Root><SearchBody query={query} onSearch={setQuery}>
                {!debouncedQuery ? (
                    <Suggestions
                        parentId={parentIdQuery}
                    />
                ) : (
                    <CatalogSearchResults
                        parentId={parentIdQuery}
                        collectionType={collectionTypeQuery}
                        query={debouncedQuery}
                        rested={restedQuery === debouncedQuery}
                    />
                )}
            </SearchBody></Root>
        </Page>
    );
};

export default SearchPage;
