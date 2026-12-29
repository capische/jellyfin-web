import type { CultureDto } from '@jellyfin/sdk/lib/generated-client/models/culture-dto';
import { getLocalizationApi } from '@jellyfin/sdk/lib/utils/api/localization-api';
import { useQuery } from '@tanstack/react-query';
import React, { type FC } from 'react';

import { useApi } from 'hooks/useApi';

import { DesignMediaMarks } from './MediaMarks';
import { type ReleaseCandidate } from '../types/acquisition';
import { formatSize, qualityText } from '../components/ReleaseRowParts';

/** The stroke set G in ds2.js, shared by the picker's rows, Sources and its tools. */
export const ReleaseGlyph: FC<{ style?: React.CSSProperties; name: 'tick' | 'incheck' | 'funnel' | 'info' | 'names' | 'client' | 'close' }> = ({ name, style }) => {
    const paths = {
        names: <path d='M5 7H19M5 12H19M5 17H13' />,
        client: <><path d='M12 4V16M7 11L12 16L17 11' /><path d='M5 20H19' /></>,
        close: <path d='M6 6L18 18M18 6L6 18' />,
        tick: <path d='M5 12.5L9.8 17.3L19 8' />,
        incheck: <><circle cx='12' cy='12' r='8.5' /><path d='M8 12.5L10.8 15.3L16 9.5' /></>,
        funnel: <path d='M4 6h16M7 12h10M10 18h4' />,
        info: <><circle cx='12' cy='12' r='8.5' /><path d='M12 11V16.5' /><circle cx='12' cy='7.8' r='1.1' fill='currentColor' stroke='none' /></>
    };
    return <svg data-ds-glyph={name} viewBox='0 0 24 24' style={{ fill: 'none', ...style }} stroke='currentColor' strokeWidth='2.3' strokeLinecap='round' strokeLinejoin='round' aria-hidden='true'>{paths[name]}</svg>;
};

/** What a pack holds: a season search's `9 of 10` (its Episodes), or what an All Seasons pack covers (its Seasons). */
export interface ReleaseCoverage {
    text: string;
    label?: string;
    fact: 'Episodes' | 'Seasons';
}

/**
 * The parser's two-letter code (`FI`) for each code Jellyfin may store as a language preference: every culture's three-letter
 * names (both ISO 639-2 forms, `fin`, `ger` and `deu`) and its own two-letter name, from Jellyfin's culture list. Built once per
 * list; the list is read once and kept, as it does not change while the server runs.
 */
const twoLetterCodes = new WeakMap<CultureDto[], Map<string, string>>();
const twoLetterOf = (cultures: CultureDto[]) => {
    let codes = twoLetterCodes.get(cultures);
    if (!codes) {
        codes = new Map();
        for (const culture of cultures) {
            const two = culture.TwoLetterISOLanguageName;
            if (!two || two.length !== 2) continue;
            for (const name of [two, culture.ThreeLetterISOLanguageName, ...(culture.ThreeLetterISOLanguageNames ?? [])]) {
                if (name) codes.set(name.toLowerCase(), two.toUpperCase());
            }
        }
        twoLetterCodes.set(cultures, codes);
    }
    return codes;
};

const useTwoLetterCodes = () => {
    const { api } = useApi();
    const { data } = useQuery({
        queryKey: ['Cultures'],
        queryFn: async ({ signal }) => (await getLocalizationApi(api!).getCultures({ signal })).data,
        enabled: !!api,
        staleTime: Infinity
    });
    return data ? twoLetterOf(data) : undefined;
};

/**
 * A release's languages in words: at most two, the user's preferred ones first (Jellyfin's audio and subtitle language preferences),
 * then `+N` for the rest (A′, the user 2026-12-13); `all` is the whole list. Null for a release that names none.
 */
export const useLanguageWords = () => {
    const configuration = useApi().user?.Configuration;
    const twoLetter = useTwoLetterCodes();
    const preferred = [configuration?.AudioLanguagePreference, configuration?.SubtitleLanguagePreference]
        .map(code => code && twoLetter?.get(code.toLowerCase())).filter((code): code is string => !!code);
    const rank = (code: string) => {
        const at = preferred.indexOf(code);
        return at < 0 ? preferred.length : at;
    };
    return (codes: string[] | null | undefined) => {
        if (!codes?.length) return null;
        const ordered = codes.map((code, index) => ({ code, index })).sort((a, b) => rank(a.code) - rank(b.code) || a.index - b.index).map(item => item.code);
        return { text: ordered.slice(0, 2).join(' ') + (ordered.length > 2 ? ' +' + (ordered.length - 2) : ''), all: ordered.join(' · ') };
    };
};

export const seedersText = (seeders: number | null) => {
    if (seeders === null) return 'Seeders unknown';
    return seeders + (seeders === 1 ? ' seeder' : ' seeders');
};

export interface ReleaseProps {
    candidate: ReleaseCandidate;
    coverage: ReleaseCoverage | null;
    /** The first of the list, which the picker picks until the person does. */
    best: boolean;
    inLibrary: boolean;
    /** What it lacks on the disk, `8.4 GB`; null while it fits. */
    short: string | null;
    /** Where its grab is: `Adding…`, `42% · 12 min left`, `Failed`. */
    state: string | null;
    failure: boolean;
    /** The phone and the tablet: size on the first line, seeders and indexer on a third, no columns. */
    stacked: boolean;
    names?: boolean;
}

/**
 * What a release row shows (ip.58, design 2 "List and Consequence", the user 2026-12-29): the quality with its plain words, the media
 * marks under it, then the size, the seeders and the indexer in columns. Nothing in it is a control: the row is picked whole.
 */
export const Release: FC<ReleaseProps> = ({ candidate: r, coverage, best, inLibrary, short, state, failure, stacked, names }) => {
    const held = inLibrary || r.heldQuality;
    const words = [best && 'Best match', coverage?.text, r.freeleech && 'Freeleech', r.proper && 'Proper', r.repack && 'Repack'];
    const top = <span className='rline'><b className='rq'>{qualityText(r.parsed)}</b>
        {held && <span className='incheck' title={inLibrary ? 'In library' : 'Quality in library'}><ReleaseGlyph name='incheck' /></span>}
        {short && !stacked && <span className='rshort'>{short} short</span>}
        {state && <span className={'rstate' + (failure ? ' no' : '')}>{state}</span>}
        {words.filter(Boolean).map(word => <span key={word as string} className='rword' aria-label={word === coverage?.text ? coverage?.label : undefined}>{word}</span>)}
    </span>;
    const size = <span className='sz'>{formatSize(r.size)}</span>;
    return <>
        <span className='rt'>
            {stacked ? <span className='rtop'>{top}{size}</span> : top}
            <span className='rline small'><span className='marks'><DesignMediaMarks parsed={r.parsed} /></span></span>
            {stacked && <span className='rline small rfrom'><span>{seedersText(r.seeders)} · {r.indexerName}</span>{short && <span className='rshort'>{short} short</span>}</span>}
            {!r.eligible && <span className='rreason'>{r.rejections.map(rejection => rejection.message).join(' ')}</span>}
            {names && <span className='rname'>{r.rawTitle}</span>}
        </span>
        {!stacked && <>{size}
            <span className='sd' aria-label={seedersText(r.seeders)}>{r.seeders ?? '?'}</span>
            <span className='ix' data-ds-indexer='' title={r.indexerName}>{r.indexerName}</span></>}
    </>;
};
