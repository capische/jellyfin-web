import type { Api } from '@jellyfin/sdk/lib/api';
import { useQuery } from '@tanstack/react-query';
import React, { createContext, type FC, type PropsWithChildren, useMemo } from 'react';

import { useApi } from 'hooks/useApi';
import { useUserSettings } from 'hooks/useUserSettings';
import type { ItemDto } from 'types/base/models/item-dto';

import { getCast } from '../api/modApi';
import type { BrowseRow } from '../types/browse';
import { useHomeStands } from '../utils/homeStands';

/** Ids in one request. */
const CHUNK = 100;

/**
 * One request per page of the grid, never per title; a page bigger than a chunk takes a request per chunk. The plugin answers each
 * title's two lead actors, as Jellyfin's People read gives them, without building whole items (about 0.3 s for 100 titles on the
 * Pi, against 1.3 to 1.8 s for the People read).
 */
const readCast = async (api: Api, ids: string[]) => {
    const chunks: string[][] = [];
    for (let start = 0; start < ids.length; start += CHUNK) chunks.push(ids.slice(start, start + CHUNK));
    const answers = await Promise.all(chunks.map(chunk => getCast(api, chunk)));
    return Object.assign({}, ...answers) as Record<string, string>;
};

/** Rows that ask within `TOGETHER_MS`, as Home's do once it stands, share one request (ip.11). */
const TOGETHER_MS = 50;
let asking: { ids: Set<string>; cast: Promise<Record<string, string>> } | null = null;
const fetchCast = (api: Api, ids: string[]) => {
    if (!asking) {
        const together = new Set<string>();
        asking = { ids: together, cast: new Promise(resolve => setTimeout(resolve, TOGETHER_MS)).then(() => {
            asking = null;
            return readCast(api, [...together]);
        }) };
    }
    for (const id of ids) asking.ids.add(id);
    return asking.cast;
};

interface LibraryCastProps {
    /** The grid's plain rows, or the catalog's combined rows. */
    items?: ItemDto[];
    rows?: BrowseRow[];
}

/** By the id of the card's item, or of its entry where it has no item. */
export const CastNames = createContext<Record<string, string>>({});

/**
 * The third caption line of the Movies and Shows grids (D260): the two lead actors under each poster, blank until known and blank
 * when there is no cast, so every card holds the same height. The cards inside read their own (`Cell.tsx`).
 *
 * The plugin's combined browse answers with fixed fields and no People, so the page's cast is asked for in one read of its ids,
 * for the plain grid too. A page size of 0 means no paging: a 5000-title library would add about 20 MB, so no cast is asked for
 * and the line stays blank. A title with no cast of its own, or no native item, shows the cast the plugin's entry carries, a series' regulars.
 */
const LibraryCast: FC<PropsWithChildren<LibraryCastProps>> = ({ items, rows, children }) => {
    const { api, user } = useApi();
    const { libraryPageSize } = useUserSettings();
    const stands = useHomeStands();

    const nativeIds = (rows ? rows.flatMap(row => row.kind === 'native' ? [row.nativeItem.Id] : []) : items?.map(item => item.Id) ?? [])
        .filter((id): id is string => !!id);
    const idsKey = nativeIds.join();
    const { data: cast } = useQuery({
        queryKey: ['JellyfinMod', api?.basePath, user?.Id, 'LibraryCast', idsKey],
        queryFn: () => fetchCast(api!, nativeIds),
        enabled: stands && !!api && !!user?.Id && !!libraryPageSize && nativeIds.length > 0,
        staleTime: 5 * 60 * 1000
    });

    const names = useMemo(() => {
        const known: Record<string, string> = {};
        if (!libraryPageSize) return known;
        for (const row of rows ?? []) {
            const key = row.kind === 'native' ? row.nativeItem.Id : row.entry.id;
            const credits = row.entry?.metadata?.cast;
            if (key && credits?.length) known[key] = credits.slice(0, 2).map(person => person.name).join(', ');
        }
        for (const [id, line] of Object.entries(cast ?? {})) {
            if (line) known[id] = line;
        }
        return known;
    }, [libraryPageSize, rows, cast]);

    return <CastNames.Provider value={names}>{children}</CastNames.Provider>;
};

export default LibraryCast;
