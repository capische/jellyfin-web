import type { CultureDto } from '@jellyfin/sdk/lib/generated-client/models/culture-dto';
import { getLocalizationApi } from '@jellyfin/sdk/lib/utils/api/localization-api';
import { useQuery } from '@tanstack/react-query';
import React, { type FC, type ReactNode, useContext } from 'react';

import { useApi } from 'hooks/useApi';

import { DesignContext } from './Root';
import { DesignMediaMarks } from './MediaMarks';
import { type ReleaseCandidate } from '../types/acquisition';
import { formatSize, qualityText } from '../components/ReleaseRowParts';

/** The stroke set G in ds2.js, shared by relRow, Sources and the picker header. */
export const ReleaseGlyph: FC<{ style?: React.CSSProperties; name: 'plus' | 'swap' | 'tick' | 'incheck' | 'seed' | 'lang' | 'sub' | 'funnel' | 'info' | 'bang' | 'names' | 'client' | 'close' }> = ({ name, style }) => {
    const paths = {
        names: <path d='M5 7H19M5 12H19M5 17H13' />,
        client: <><path d='M12 4V16M7 11L12 16L17 11' /><path d='M5 20H19' /></>,
        close: <path d='M6 6L18 18M18 6L6 18' />,
        plus: <path d='M12 5.5V18.5M5.5 12H18.5' />,
        swap: <><g><path d='M15.38 4.75A8 8 0 0 1 14.07 19.73' /><path d='M15.84 16.67L14.07 19.73L17.13 21.50' /></g><g opacity='.5'><path d='M8.62 19.25A8 8 0 0 1 9.93 4.27' /><path d='M8.16 7.33L9.93 4.27L6.87 2.50' /></g></>,
        tick: <path d='M5 12.5L9.8 17.3L19 8' />,
        incheck: <><circle cx='12' cy='12' r='8.5' /><path d='M8 12.5L10.8 15.3L16 9.5' /></>,
        seed: <path d='M12 19V5M6 11L12 5L18 11' />,
        lang: <><path d='M4 9.5V14.5H8L13 18.5V5.5L8 9.5Z' /><path d='M16.5 9A4.2 4.2 0 0 1 16.5 15' /></>,
        sub: <><rect x='3' y='5' width='18' height='14' rx='2' /><path d='M10.6 10A2.6 2.6 0 1 0 10.6 14M17 10A2.6 2.6 0 1 0 17 14' /></>,
        funnel: <path d='M4 6h16M7 12h10M10 18h4' />,
        info: <><circle cx='12' cy='12' r='8.5' /><path d='M12 11V16.5' /><circle cx='12' cy='7.8' r='1.1' fill='currentColor' stroke='none' /></>,
        bang: <><path d='M12 4.6V12.6' strokeWidth='4.4' /><circle cx='12' cy='19' r='2.2' fill='currentColor' stroke='none' /></>
    };
    return <svg data-ds-glyph={name} viewBox='0 0 24 24' style={{ fill: 'none', ...style }} stroke='currentColor' strokeWidth='2.3' strokeLinecap='round' strokeLinejoin='round' aria-hidden='true'>{paths[name]}</svg>;
};

/** What a pack row holds: a season search's `9 of 10` as plain text after the quality word (A′, the user 2026-12-13), or an All
 * Seasons pack's outlined chip. */
export interface ReleaseCoverage {
    text: string;
    label?: string;
    plain?: boolean;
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
 * At most two languages, the user's preferred ones first, then `+N` for the rest (A′, the user 2026-12-13); the full list is the
 * title and the spoken name.
 */
const LanguageRun: FC<{ codes: string[]; preferred: string[]; kind: 'Audio' | 'Subtitles'; glyph: 'lang' | 'sub' }> = ({ codes, preferred, kind, glyph }) => {
    const rank = (code: string) => {
        const at = preferred.indexOf(code);
        return at < 0 ? preferred.length : at;
    };
    const ordered = codes.map((code, index) => ({ code, index })).sort((a, b) => rank(a.code) - rank(b.code) || a.index - b.index).map(item => item.code);
    const all = kind + ': ' + ordered.join(' · ');
    return <span className='rlang' title={all} aria-label={all}><ReleaseGlyph name={glyph} />{ordered.slice(0, 2).join(' · ')}
        {ordered.length > 2 && <span className='rmore'>+{ordered.length - 2}</span>}</span>;
};

/** ds2.js relRow, including its separate three-line phone structure. */
export const Release: FC<{ candidate: ReleaseCandidate; actions: ReactNode; coverage: ReleaseCoverage | null; progress?: ReactNode;
    names?: boolean; children?: ReactNode }> = ({ candidate: r, actions, coverage, progress, names, children }) => {
    const phone = useContext(DesignContext) === 'phone';
    const device = useContext(DesignContext);
    const configuration = useApi().user?.Configuration;
    const twoLetter = useTwoLetterCodes();
    const preferred = [configuration?.AudioLanguagePreference, configuration?.SubtitleLanguagePreference]
        .map(code => code && twoLetter?.get(code.toLowerCase())).filter((code): code is string => !!code);
    const left = <><span className='rq'>{qualityText(r.parsed)}</span>
        {coverage?.plain && <span className='rcovt' aria-label={coverage.label}>{coverage.text}</span>}
        {r.heldQuality && <span className='incheck' title={r.inLibrary ? 'In library' : 'Quality in library'}><ReleaseGlyph name='incheck' /></span>}
        {r.freeleech && <span className='rflag fl' title='Freeleech'>FL</span>}
        {(r.proper || r.repack) && <span className='rflag pr'>{r.proper ? 'PROPER' : 'REPACK'}</span>}
        {coverage && !coverage.plain && <span className='rflag'>{coverage.text}</span>}</>;
    const languages = <>{r.parsed.languages?.length ? <LanguageRun codes={r.parsed.languages} preferred={preferred} kind='Audio' glyph='lang' /> : null}
        {r.parsed.subtitles?.length ? <LanguageRun codes={r.parsed.subtitles} preferred={preferred} kind='Subtitles' glyph='sub' /> : null}</>;
    const size = <span className='sz'>{formatSize(r.size)}</span>;
    const seeds = <span className='sd' aria-label={r.seeders === null ? 'Seeders unknown' : r.seeders + ' seeders'}><ReleaseGlyph name='seed' /> {r.seeders ?? '?'}</span>;
    const indexer = r.detailsUrl && device !== 'tv' ? <a data-ds-indexer='' className={phone ? 'focusable' : 'ix focusable'} href={r.detailsUrl} target='_blank' rel='noopener noreferrer'
        onClick={event => event.stopPropagation()} title={'Open on ' + r.indexerName}>{r.indexerName}</a> : <span data-ds-indexer='' className={phone ? undefined : 'ix'}>{r.indexerName}</span>;
    const marks = <span className='marks'><DesignMediaMarks parsed={r.parsed} /></span>;
    // Computer and TV (A′, the user 2026-12-13): the title group and the marks share line 1 while they fit; when they do not, the
    // marks drop to a second line whole. The columns and the action stay on line 1.
    return <>{phone ? <>
        <div className='rl'>{left}<span className='rcols'><span>{formatSize(r.size)}</span><span style={{ marginLeft: '.618em' }}><ReleaseGlyph name='seed' style={{ display: 'inline-block', width: '1em', height: '1em', verticalAlign: '-.12em' }} />{r.seeders ?? '?'}</span></span></div>
        <div className='rl'>{languages}<span className='rcols'>{indexer}</span></div>
        <div className='rl'>{marks}{actions}</div>
    </> : <div className='rl n'><div className='lead'><span className='tl'>{left}{languages}</span>{marks}</div>
        <span className='rcols'>{size}{seeds}{indexer}</span>{actions}</div>}
    {progress}{children}{names && <div className='rname'>{r.rawTitle} · score {r.score}</div>}
    </>;
};
