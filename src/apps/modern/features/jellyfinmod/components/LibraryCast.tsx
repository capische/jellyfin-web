import type { Api } from '@jellyfin/sdk/lib/api';
import { useQuery } from '@tanstack/react-query';
import React, { type FC, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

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
    /** How many of them have their card (`useDrawnCards`); all when not given. */
    drawn?: number;
}

/**
 * The third caption line of the Movies and Shows grids (D260): the two lead actors under each poster, blank until known and blank
 * when there is no cast, so every card holds the same height. A portal into each card's text, so upstream's card is unchanged.
 *
 * The plugin's combined browse answers with fixed fields and no People, so the page's cast is asked for in one read of its ids,
 * for the plain grid too. A page size of 0 means no paging: a 5000-title library would add about 20 MB, so no cast is asked for
 * and the line stays blank. A title with no cast of its own, or no native item, shows the cast the plugin's entry carries, a series' regulars.
 */
const LibraryCast: FC<LibraryCastProps> = ({ items, rows, drawn }) => {
    const { api, user } = useApi();
    const { libraryPageSize } = useUserSettings();
    const stands = useHomeStands();
    const anchor = useRef<HTMLSpanElement>(null);
    const [targets, setTargets] = useState<{ key: string; node: Element }[]>([]);

    const nativeIds = (rows ? rows.flatMap(row => row.kind === 'native' ? [row.nativeItem.Id] : []) : items?.map(item => item.Id) ?? [])
        .filter((id): id is string => !!id);
    const idsKey = nativeIds.join();
    const { data: cast } = useQuery({
        queryKey: ['JellyfinMod', api?.basePath, user?.Id, 'LibraryCast', idsKey],
        queryFn: () => fetchCast(api!, nativeIds),
        enabled: stands && !!api && !!user?.Id && !!libraryPageSize && nativeIds.length > 0,
        staleTime: 5 * 60 * 1000
    });

    const entryCast: Record<string, string> = {};
    for (const row of rows ?? []) {
        const key = row.kind === 'native' ? row.nativeItem.Id : row.entry.id;
        const credits = row.entry?.metadata?.cast;
        if (key && credits?.length) entryCast[key] = credits.slice(0, 2).map(person => person.name).join(', ');
    }

    const rowsKey = idsKey + '|' + (rows ?? []).map(row => row.entry?.id ?? '').join();
    useLayoutEffect(() => {
        const cards = anchor.current?.parentElement?.querySelectorAll('.card, .cell') ?? [];
        setTargets(Array.from(cards).flatMap((card, index) => {
            const node = card.querySelector('[data-jfmod-cast]') ?? card.querySelector('.cardText')?.parentElement;
            const key = card.getAttribute('data-id') ?? card.getAttribute('data-jfmod-entry-id') ?? 'card' + index;
            return node ? [{ key, node }] : [];
        }));
    }, [rowsKey, drawn]);

    return <>
        <span ref={anchor} hidden />
        {targets.map(({ key, node }) => {
            const names = libraryPageSize ? cast?.[key] || entryCast[key] || '' : '';
            const content = node.hasAttribute('data-jfmod-cast') ? names : <div className='cardText jfmod-cardCast'>{names}</div>;
            return createPortal(content, node, key);
        })}
    </>;
};

export default LibraryCast;
