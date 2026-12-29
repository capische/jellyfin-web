import React, { type FC, type ReactNode, useContext, useLayoutEffect, useRef } from 'react';

import focusManager from 'components/focusManager';

import { doesNotFit } from '../constants/diskSpace';
import type { DownloadProgress } from '../constants/queue';
import { Button } from '../design/Controls';
import { DiskEffect } from '../design/DiskLine';
import { pictureWords, soundWords } from '../design/MediaMarks';
import { type ReleaseCoverage, seedersText, useLanguageWords } from '../design/Release';
import { DesignContext } from '../design/Root';
import type { GrabMode, ReleaseCandidate } from '../types/acquisition';
import type { DiskSpace } from '../types/diskSpace';

import type { DownloadMarkLink } from './DownloadStateMark';
import { formatSize, qualityText } from './ReleaseRowParts';

/**
 * How a release grabs (user decision 2, 2026-10-08). `first` is what the main button does: fill where the scope holds nothing, add
 * where it holds files; undefined sends no mode, as before packs. `choices` is true where the scope holds files: the button then says
 * Add, and Replace follows it where the search offers it (only while “Upgrade episodes and allow Replace” is on, user 2026-10-09).
 * `held` counts the files Replace would remove, every copy of each held episode for a pack (`coverage.heldFiles`) and every file of the
 * movie or the episode otherwise (`grab.heldFiles`), as the plugin counts its Replace targets; null when an older plugin does not say
 * (Astra re-review, P1 1). `episodes` is a pack's held episodes.
 */
export interface GrabPlan {
    first: GrabMode | undefined;
    choices: boolean;
    /** Replace follows Add; false while “Upgrade episodes and allow Replace” is off. */
    replace: boolean;
    held: number | null;
    /** A pack: Replace names how many episodes, not "this episode". */
    pack: boolean;
    episodes: number;
    /** A movie's or an episode's Replace: the name of the files `held` counts, sent back so the plugin refuses a changed set. */
    targets?: string;
}

export const PLAIN_PLAN: GrabPlan = { first: undefined, choices: false, replace: false, held: 0, pack: false, episodes: 0 };

/**
 * Replace's name on its button and its question: how many files go, as the plugin counts them. A pack from an older plugin, which
 * does not count files, names its episodes instead; anything else without a count no number.
 */
export const replaceLabel = (plan: GrabPlan) => {
    if (plan.held === null) {
        if (plan.pack) return plan.episodes > 1 ? `Replace ${plan.episodes} Episodes` : 'Replace Episode';
        return 'Replace';
    }
    return plan.held > 1 ? `Replace ${plan.held} Files` : 'Replace File';
};

/** The release being added (user, 2026-10-12): Cancel while its grab is held or sent; once the client has it, its download and Remove. */
export interface AddedRelease {
    accepted: boolean;
    x: 'cancel' | 'remove' | null;
    /** A cancel or removal is under way, or the queue row is not read yet. */
    xOff: boolean;
    onX: () => void;
    progress: DownloadProgress | null;
    /** The download client the ring opens (administrators only, `ringLink`). */
    link?: DownloadMarkLink | null;
}

interface ReleaseDetailsProps {
    /** The release picked; null while the list has none. */
    candidate: ReleaseCandidate | null;
    best: boolean;
    coverage: ReleaseCoverage | null;
    /** Undefined while no search has answered. */
    disk: DiskSpace | null | undefined;
    plan: GrabPlan;
    /** Nothing can be grabbed now. */
    off: boolean;
    /** The search offers Replace on some release, so the buttons take two lines for every one and stay where they are. */
    replaceOffered: boolean;
    /** Its request is on the way. */
    starting: boolean;
    added: AddedRelease | null;
    /** What its grab does or why it failed, over the disk. */
    status: ReactNode;
    names: boolean;
    /** The phone and the tablet: a panel under the list with the quality, the languages, the disk and the buttons. */
    stacked: boolean;
    closeButton: ReactNode;
    onGrab: (candidate: ReleaseCandidate, mode: GrabMode | undefined, plan: GrabPlan) => void;
    onFreeSpace: () => void;
    /** The pointer or the focus came in: the release shown stays the one the buttons mean, whatever arrives. */
    onHold: () => void;
}

const Fact: FC<{ name: string; title?: string; children: ReactNode }> = ({ name, title, children }) =>
    <div><dt>{name}</dt><dd title={title}>{children}</dd></div>;

const Facts: FC<{ candidate: ReleaseCandidate; coverage: ReleaseCoverage | null; names: boolean }> = ({ candidate, coverage, names }) => {
    const languages = useLanguageWords();
    const { parsed } = candidate;
    const picture = pictureWords(parsed);
    const sound = soundWords(parsed);
    const audio = languages(parsed.languages);
    const subtitles = languages(parsed.subtitles);
    return <dl className='pfacts'>
        {coverage && <Fact name={coverage.fact} title={coverage.label}>{coverage.text}</Fact>}
        {picture && <Fact name='Picture'>{picture}</Fact>}
        {sound && <Fact name='Sound'>{sound}</Fact>}
        {audio && <Fact name='Audio' title={audio.all}>{audio.text}</Fact>}
        {subtitles && <Fact name='Subtitles' title={subtitles.all}>{subtitles.text}</Fact>}
        {candidate.freeleech && <Fact name='Freeleech'>Yes</Fact>}
        {names && <><Fact name='Score'>{candidate.score}</Fact><Fact name='Name'><span className='rname'>{candidate.rawTitle}</span></Fact></>}
    </dl>;
};

/** The buttons, always at the pane's foot: what the release offers, then Free Up Space, which leads when the release does not fit. */
const Actions: FC<ReleaseDetailsProps> = ({ candidate, disk, plan, off, replaceOffered, starting, added, onGrab, onFreeSpace }) => {
    const short = !!candidate && !added && !candidate.inLibrary && doesNotFit(candidate.size, disk);
    const id = candidate?.releaseId;
    const refused = off || short || !candidate || !!candidate.inLibrary;
    let label = plan.choices ? 'Add' : 'Get This Release';
    if (added || starting) label = added?.accepted ? 'In the Queue' : 'Adding…';
    else if (candidate?.inLibrary) label = 'In the Library';
    const rejected = candidate?.eligible === false ? 'the rejected release ' : '';
    return <div className={'pacts' + (replaceOffered ? ' two' : '')}>
        <Button key='main' kind='main' disabled={refused || !!added || starting} data-jfmod-release-add={id}
            aria-label={candidate ? label + ': ' + rejected + candidate.rawTitle : undefined}
            onClick={() => candidate && onGrab(candidate, plan.choices ? 'add' : plan.first, plan)}>{label}</Button>
        {!added && candidate && plan.choices && plan.replace && <Button key='replace' kind='destroy' data-jfmod-release-replace={id}
            aria-label={'Replace the files held with ' + rejected + candidate.rawTitle}
            // Replace never takes a quality already held; Add does (user, 2026-10-29).
            disabled={refused || starting || !!candidate.heldQuality} title={candidate.heldQuality ? 'Quality in library' : undefined}
            onClick={() => onGrab(candidate, 'replace', plan)}>{replaceLabel(plan)}</Button>}
        {added?.x && <Button key='x' kind={added.x === 'remove' ? 'destroy' : undefined} data-jfmod-release-x={id} disabled={added.xOff} onClick={added.onX}>
            {added.x === 'cancel' ? 'Cancel' : 'Remove From Queue'}</Button>}
        {(replaceOffered || !added?.x) && <Button key='space' className='space' kind={short ? 'main' : undefined} onClick={onFreeSpace}>Free Up Space</Button>}
    </div>;
};

/**
 * The picker's right pane (ip.58, design 2, the user 2026-12-29): the picked release's facts, then, at a fixed place, what it does to
 * the disk and its buttons. The facts give way when there is no room; the buttons never move.
 */
export const ReleaseDetails: FC<ReleaseDetailsProps> = props => {
    const { candidate, best, coverage, disk, added, status, names, stacked, closeButton, onHold } = props;
    const device = useContext(DesignContext);
    const languages = useLanguageWords();
    const host = useRef<HTMLDivElement>(null);
    const focused = useRef(false);
    // A button that goes while it has the focus (Cancel, once the grab is cancelled) hands it to the main one, never to the page.
    useLayoutEffect(() => {
        const main = host.current?.querySelector<HTMLElement>('.pacts .btn');
        if (focused.current && main && (!document.activeElement || document.activeElement === document.body)) focusManager.focus(main);
    });
    let tag = best ? 'Best match' : 'Your pick';
    if (candidate?.eligible === false) tag = 'Rejected';
    if (candidate?.inLibrary) tag += ' · In library';
    else if (candidate?.heldQuality) tag += ' · Quality in library';
    const from = candidate && (candidate.detailsUrl && device !== 'tv' ?
        <a className='lnk focusable' data-ds-indexer='' href={candidate.detailsUrl} target='_blank' rel='noopener noreferrer'
            title={'Open on ' + candidate.indexerName}>{candidate.indexerName}</a> : <span data-ds-indexer=''>{candidate.indexerName}</span>);
    const spoken = [languages(candidate?.parsed.languages), languages(candidate?.parsed.subtitles)];
    return <div className='ppane' ref={host} onPointerMove={onHold} onPointerDownCapture={onHold} onFocus={() => {
        focused.current = true;
        onHold();
    }} onBlur={() => {
        focused.current = false;
    }}>
        {closeButton}
        {candidate && (stacked ? <div className='pabout'>
            <div className='pbrief'><b>{qualityText(candidate.parsed)} · {formatSize(candidate.size)}</b>{from}</div>
            <div className='pfrom small'>{[spoken[0] && 'Audio ' + spoken[0].text, spoken[1] && 'Subtitles ' + spoken[1].text].filter(Boolean).join(' · ')}</div>
        </div> : <div className='pabout scrollY'>
            <div className='ptag small'>{tag}</div>
            <div className='pquality'>{qualityText(candidate.parsed)}</div>
            <div className='pfrom'>{formatSize(candidate.size)} · {seedersText(candidate.seeders)} · {from}</div>
            {!candidate.eligible && <p className='rreason'>{candidate.rejections.map(rejection => rejection.message).join(' ')}</p>}
            <Facts candidate={candidate} coverage={coverage} names={names} />
        </div>)}
        <div className='pfoot'>
            {status}
            {!added && <DiskEffect disk={disk} size={candidate?.inLibrary ? undefined : candidate?.size} />}
            <Actions {...props} />
        </div>
    </div>;
};
