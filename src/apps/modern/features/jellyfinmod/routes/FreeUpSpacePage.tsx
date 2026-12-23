import type { Api } from '@jellyfin/sdk/lib/api';
import classNames from 'classnames';
import escapeHtml from 'escape-html';
import React, { type FC, type KeyboardEvent, type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';

import confirm from 'components/confirm/confirm';
import focusManager from 'components/focusManager';
import Page from 'components/Page';
import { useApi } from 'hooks/useApi';

import { getDiskSpaceTitles } from '../api/modApi';
import { doesNotFit, filesWord, formatDisk, freesOf, listWords, seasonName, sizeOf, type SpaceGoal, spaceGoalOf, spaceLeft, titleName, titleQuality,
    titleWords } from '../constants/diskSpace';
import { Button } from '../design/Controls';
import { DiskBar } from '../design/DiskLine';
import { Icon } from '../design/Icon';
import { Poster } from '../design/Poster';
import { DesignContext, Root } from '../design/Root';
import { removeOneVersion } from '../hooks/useVersionRemoval';
import { openReleasePickerForEntry } from '../integration/openPicker';
import type { DiskSpace, DiskSpaceFile, DiskSpaceTitle, DiskSpaceTitles } from '../types/diskSpace';
import { watchedDate } from '../utils/watched';

const keyOf = (title: DiskSpaceTitle) => title.entryId + ':' + (title.seasonNumber ?? '');
const removable = (title: DiskSpaceTitle) => title.files.filter(file => !file.kept);
const days = (count: number) => count + (count === 1 ? ' day' : ' days');

/** A removed file: what it gave back, and whether the plugin could not delete it yet and still holds it on the disk. */
interface Gone {
    file: DiskSpaceFile;
    freed: number;
    waits: boolean;
}

/** What Remove did to a row so far: the files gone, and why it stopped before the rest. */
interface Outcome {
    gone: Gone[];
    /** The file being removed now, of how many. */
    running?: { at: number; of: number };
    stopped?: string;
}

const freedBy = (gone: Gone[]) => gone.reduce((sum, item) => sum + item.freed, 0);

const posterOf = (api: Api, title: DiskSpaceTitle) => (title.imageItemId ?
    api.basePath + '/Items/' + encodeURIComponent(title.imageItemId) + '/Images/Primary?fillHeight=180&quality=90' : undefined);

const NOTHING: Outcome = { gone: [] };

/** What the library keeps of the title. */
const staysWords = (title: DiskSpaceTitle, one: boolean, kept: number) => {
    if (title.seasonNumber === null) return 'the title stays in the library' + (kept > 0 || title.elsewhere ? '' : ' as not downloaded');
    return (one ? 'the episode stays' : 'the episodes stay') + ' in the library' + (title.elsewhere ? '' : ' as not downloaded and no longer monitored');
};

/** The one question before a row's files go: what is deleted for good, what stays, and that a refusal ends it. */
const askRemoval = (title: DiskSpaceTitle, files: DiskSpaceFile[]) => {
    const movie = title.seasonNumber === null;
    const last = movie && title.files.length === 1 && !title.elsewhere;
    const one = files.length === 1;
    const kept = title.files.length - files.length;
    const quality = titleQuality(title);
    let label = one ? 'Remove 1 File' : `Remove ${files.length} Files`;
    let question = `Delete the ${filesWord(files.length, title).replace(/^1 /, '')} of ${titleWords(title)} (${formatDisk(sizeOf(files))})?`;
    let what = one ? 'The file is' : 'The files are';
    if (last) {
        label = 'Remove the Last Copy';
        question = [titleName(title), quality, formatDisk(sizeOf(files))].filter(Boolean).join(' · ');
        what = `This removes the last copy and stops monitoring. The ${quality ? quality + ' ' : ''}file is`;
    }
    let text = `${what} deleted permanently and cannot be recovered. ${one ? 'Its' : 'Their'} folder, artwork, subtitles and NFO stay, and ${staysWords(title, one, kept)}.`;
    if (!one) text += ' If one cannot be removed, for example because it is playing, removal stops there and says so.';
    if (title.elsewhere) text += ' Its files on another disk stay.';
    if (kept > 0) text += kept === 1 ? ' One kept file stays.' : ` ${kept} kept files stay.`;
    let heading = label;
    if (last) heading = 'Remove This Version';
    else if (!movie) heading = 'Remove ' + seasonName(title);
    // The dialog takes sanitized HTML, so names from metadata are escaped (hooks/useVersionRemoval).
    return confirm({ title: heading, text: `<b>${escapeHtml(question)}</b><br><br>${escapeHtml(text)}`, confirmText: label, primary: 'delete', card: true });
};

const failureWords = (error: unknown) => (error as { jfmodMessage?: string } | null)?.jfmodMessage
    ?? 'The server did not confirm it. Open this page again to see what is left.';

/** Removes files one after another, each deleted for good through the guarded removal, and stops at the first that is not removed. */
const removeFiles = async (api: Api, title: DiskSpaceTitle, files: DiskSpaceFile[], gone: Gone[], report: (outcome: Outcome, disk?: DiskSpace | null) => void) => {
    const removed = [...gone];
    let disk: DiskSpace | null | undefined;
    for (const [index, file] of files.entries()) {
        report({ gone: [...removed], running: { at: index + 1, of: files.length } }, disk);
        try {
            const result = await removeOneVersion(api, title.entryId, file.bindingId, true);
            // Freed only when the plugin says the file itself is deleted.
            removed.push({ file, freed: (result.deleted && result.physicalBytesReleased) || 0, waits: !result.deleted && !file.linked });
            disk = result.disk;
        } catch (error) {
            const count = files.length > 1 ? `${index} of ${files.length} removed. ` : '';
            report({ gone: [...removed], stopped: `${count}Stopped${file.episode ? ' at ' + file.episode : ''}: ${failureWords(error)}` }, disk);
            return;
        }
    }
    report({ gone: removed }, disk);
};

/** `6 episodes · 1080p WEB-DL`; a movie with one file is its quality alone. */
const factsOf = (title: DiskSpaceTitle, count: number) => {
    let files = '';
    if (title.seasonNumber !== null) files = count + (count === 1 ? ' episode' : ' episodes');
    else if (count > 1) files = count + ' files';
    return [files, titleQuality(title)].filter(Boolean).join(' · ');
};

/** Removed files the plugin could not delete at once: they still take their space until its clean-up. */
const Waiting: FC<{ gone: Gone[]; holdDays: number }> = ({ gone, holdDays }) => {
    const waiting = sizeOf(gone.filter(item => item.waits).map(item => item.file));
    return waiting > 0 ? <span className='line'>{formatDisk(waiting)} could not be deleted yet and leaves the disk after {days(holdDays)}</span> : null;
};

/** A row whose files are all gone: what that gave back. */
const RemovedFacts: FC<{ gone: Gone[]; holdDays: number }> = ({ gone, holdDays }) => {
    const freed = freedBy(gone);
    const linked = gone.every(item => !item.waits) && freed === 0;
    return <><span className='done'>Removed{freed > 0 && ` · ${formatDisk(freed)} freed`}</span>
        {linked && <span>· nothing freed: the copy in the download folder stays</span>}<Waiting gone={gone} holdDays={holdDays} /></>;
};

/** The second line of a row with files: what it is, then what decides whether to remove it, and why a removal stopped. */
const RowFacts: FC<{ title: DiskSpaceTitle; left: DiskSpaceFile[]; outcome: Outcome; holdDays: number }> = ({ title, left, outcome, holdDays }) => {
    const others = left.filter(file => !file.kept);
    const kept = left.length - others.length;
    const facts = factsOf(title, left.length);
    return <>
        {kept > 0 && <span className='kept'><Icon name='pin' />{others.length ? `${kept} kept` : 'Kept'}</span>}
        <span>{kept > 0 && facts ? '· ' : ''}{facts}</span>
        {title.notFinishedBy.length > 0 && <span>· not finished by {listWords(title.notFinishedBy)}</span>}
        {others.length > 0 && freesOf(others) === 0 && <span className='line'>
            {title.seeding ? 'Still seeding, so its copy' : 'Its copy'} in the download folder stays: removing it here frees nothing
        </span>}
        <Waiting gone={outcome.gone} holdDays={holdDays} />
        {outcome.stopped && <span className='line no' role='alert'>{outcome.stopped}</span>}
    </>;
};

const ofMany = ({ at, of }: { at: number; of: number }) => (of > 1 ? ` ${at} of ${of}` : '');

/** The size of the files a row holds, and what removing them gives back where that is less. */
const RowSize: FC<{ files: DiskSpaceFile[] }> = ({ files }) => {
    const others = files.filter(file => !file.kept);
    const frees = freesOf(others);
    return <span className='z'>{formatDisk(sizeOf(files))}{frees < sizeOf(others) && <small>frees {frees > 0 ? formatDisk(frees) : '0'}</small>}</span>;
};

interface RowProps {
    api: Api;
    title: DiskSpaceTitle;
    outcome: Outcome;
    holdDays: number;
    onRemove: (title: DiskSpaceTitle) => void;
}

/** The round bin (a green check once removed). The TV's row is the one stop, so there it only shows what OK does. */
const RowAction: FC<{ name: string; tv: boolean; done: boolean; refused: boolean; off: boolean; press: () => void }> = (
    { name, tv, done, refused, off, press }) => {
    if (done) return <span className='rb ok' role='img' aria-label='Removed'><Icon name='check' /></span>;
    if (tv) return <span className='rb red' aria-hidden='true' aria-disabled={refused}><Icon name='trash' /></span>;
    return <button type='button' className='rb red focusable' data-jfmod-space-remove='' aria-label={name} aria-disabled={off}
        data-tip={refused ? 'This file is kept. Stop keeping it first.' : name} onClick={press}><Icon name='trash' /></button>;
};

const SpaceRow: FC<RowProps> = ({ api, title, outcome, holdDays, onRemove }) => {
    const tv = useContext(DesignContext) === 'tv';
    const { gone, running } = outcome;
    const left = title.files.filter(file => !gone.some(item => item.file === file));
    const done = left.length === 0;
    const refused = !done && left.every(file => file.kept);
    const off = done || refused || !!running;
    const press = useCallback(() => {
        if (!off) onRemove(title);
    }, [off, onRemove, title]);
    const key = useCallback((event: KeyboardEvent) => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        press();
    }, [press]);
    const name = 'Remove ' + titleWords(title);
    let facts = <RowFacts title={title} left={left} outcome={outcome} holdDays={holdDays} />;
    if (running) facts = <span role='status'>Removing{ofMany(running)}…</span>;
    else if (done) facts = <RemovedFacts gone={gone} holdDays={holdDays} />;
    const stop = tv ? { role: 'button', tabIndex: 0, 'aria-label': done ? titleWords(title) + ', removed' : name, 'aria-disabled': off, onClick: press, onKeyDown: key } : {};
    return <div className={classNames('jfmod-crow', { removed: done, focusable: tv })} data-jfmod-space={keyOf(title)} {...stop}>
        <Poster className='th' icon={title.mediaType === 'movie' ? 'movie' : 'tv'} decoding='async' src={posterOf(api, title)} />
        <div className='t'><div className='a'>{titleName(title)}</div><div className='s'>{facts}</div></div>
        <span className='w'>{watchedDate({ LastPlayedDate: title.watchedAt ?? title.addedAt })}</span>
        <RowSize files={done ? title.files : left} />
        <RowAction name={name} tv={tv} done={done} refused={refused} off={off} press={press} />
    </div>;
};

/** What the visit is for: the disk's own figures, or how much a release that does not fit still needs. Both follow the free space as read
 * after each removal; `start` is the disk when the page opened, `freed` what was deleted here. */
const Goal: FC<{ disk: DiskSpace; start: DiskSpace; goal: SpaceGoal | null; freed: number; back: () => void }> = ({ disk, start, goal, freed, back }) => {
    if (!goal) {
        return <div className='jfmod-goal'><div className='g'>
            <div className='big' role='status'>{formatDisk(disk.freeBytes)} free</div>
            <div className='line2'><b>{formatDisk(disk.totalBytes - disk.freeBytes)}</b> used of {formatDisk(disk.totalBytes)}
                {freed > 0 && <> · freed <b>{formatDisk(freed)}</b> here</>}</div>
            <DiskBar disk={disk} className='jfmod-gbar' />
        </div></div>;
    }
    const needed = goal.size - spaceLeft(start);
    const short = goal.size - spaceLeft(disk);
    const fits = !doesNotFit(goal.size, disk);
    let line: ReactNode = 'Nothing freed yet. Remove titles below until the bar is full';
    if (freed > 0 && needed > 0) line = <>Freed <b>{formatDisk(freed)}</b> of the {formatDisk(needed)} needed</>;
    else if (fits) line = <><b>{formatDisk(spaceLeft(disk))}</b> free, {formatDisk(goal.size)} needed</>;
    const share = fits ? 100 : Math.max(0, Math.min(100, (needed - short) / needed * 100));
    return <div className='jfmod-goal'><div className='g'>
        <div className={'big' + (fits ? ' ok' : '')} role='status'>{fits ? <><Icon name='check' />Enough space for {goal.quality}</> : `${formatDisk(short)} still needed`}</div>
        <div className='line2'>{line}</div>
        <div className='jfmod-gbar' role='progressbar' aria-label='Space freed' aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(share)}>
            <i style={{ width: share + '%' }} /></div>
    </div>{fits && <Button kind='main' className='jfmod-spaceBack' onClick={back}>Back to Get a Release</Button>}</div>;
};

const Group: FC<{ name: string; column: string; note?: string; titles: DiskSpaceTitle[]; row: (title: DiskSpaceTitle) => ReactNode }> = (
    { name, column, note, titles, row }) => (titles.length ? <>
    <div className='jfmod-gtitle'><b>{name}</b><span>{titles.length} · {formatDisk(titles.reduce((sum, title) => sum + sizeOf(title.files), 0))}{note}</span>
        <span className='cols' aria-hidden='true'><b>{column}</b><b>Size</b><i /></span></div>
    {titles.map(row)}
</> : null);

/** `/catalog/space`: what is on the disk downloads land on, watched longest ago first, with Remove beside each (disk space). */
const FreeUpSpacePage: FC = () => {
    const { api, user } = useApi();
    const isAdmin = !!user?.Policy?.IsAdministrator;
    const [query] = useSearchParams();
    const goal = useMemo(() => spaceGoalOf(query), [query]);
    const tv = useContext(DesignContext) === 'tv';
    const page = useRef<HTMLDivElement>(null);
    // Read once per visit, never polled and out of the catalog's own reads: a removal here would otherwise read the whole list again.
    const [list, setList] = useState<DiskSpaceTitles | null>(null);
    // The disk as read after the last removal; the list's own until then.
    const [diskNow, setDiskNow] = useState<DiskSpace | null>(null);
    const [failed, setFailed] = useState(false);
    const [outcomes, setOutcomes] = useState<Record<string, Outcome>>({});
    // One removal at a time, from the first press: a second one while a confirmation is open or a request runs does nothing.
    const pending = useRef(false);

    useEffect(() => {
        if (!api || !isAdmin) return;
        let live = true;
        getDiskSpaceTitles(api).then(next => {
            if (live) setList(next);
        }, () => {
            if (live) setFailed(true);
        });
        return () => {
            live = false;
        };
    }, [api, isAdmin]);

    useEffect(() => {
        const first = tv && list ? page.current?.querySelector<HTMLElement>('.jfmod-spaceBack, .jfmod-crow:not([aria-disabled="true"])') : null;
        if (first) focusManager.focus(first);
    }, [goal, list, tv]);

    const onRemove = useCallback((title: DiskSpaceTitle) => {
        if (!api || pending.current) return;
        const key = keyOf(title);
        const { gone } = outcomes[key] ?? NOTHING;
        const files = removable(title).filter(file => !gone.some(item => item.file === file));
        if (!files.length) return;
        pending.current = true;
        const report = (outcome: Outcome, disk?: DiskSpace | null) => {
            setOutcomes(current => ({ ...current, [key]: outcome }));
            if (disk) setDiskNow(disk);
        };
        askRemoval(title, files).then(() => removeFiles(api, title, files, gone, report), () => undefined).finally(() => {
            pending.current = false;
        });
    }, [api, outcomes]);
    const back = useCallback(() => {
        if (api && goal) {
            openReleasePickerForEntry(api, goal.entryId, { episodeId: goal.episodeId, seasonNumber: goal.seasonNumber, intent: goal.intent })
                .catch(() => undefined);
        }
    }, [api, goal]);

    let content: ReactNode;
    if (user && !isAdmin) {
        content = <p className='jfmod-for' role='status'>Only an administrator can remove media.</p>;
    } else if (failed) {
        content = <p className='jfmod-for' role='status'>The disk could not be read. Open this page again to try once more.</p>;
    } else if (!list || !api) {
        content = <p className='jfmod-for' role='status'>Reading the disk…</p>;
    } else {
        const freed = Object.values(outcomes).reduce((sum, outcome) => sum + freedBy(outcome.gone), 0);
        const holds = 'the disk that holds ' + listWords(list.disk.libraries);
        const row = (title: DiskSpaceTitle) => <SpaceRow key={keyOf(title)} api={api} title={title} outcome={outcomes[keyOf(title)] ?? NOTHING}
            holdDays={list.holdDays} onRemove={onRemove} />;
        content = <>
            <div className='jfmod-for'>{goal ? <>To get <b>{[goal.title, goal.quality].filter(Boolean).join(' · ')}</b> ({formatDisk(goal.size)}) on {holds}</> :
                holds.charAt(0).toUpperCase() + holds.slice(1)}</div>
            <Goal disk={diskNow ?? list.disk} start={list.disk} goal={goal} freed={freed} back={back} />
            <div className='jfmod-order'>Watched longest ago first. Remove deletes the files and keeps the title in your library as not downloaded.</div>
            <Group name='Watched' column='Last Watched' titles={list.items.filter(title => title.watchedAt)} row={row} />
            <Group name='Not Watched Yet' column='Added' note=' · added longest ago first' titles={list.items.filter(title => !title.watchedAt)} row={row} />
        </>;
    }
    return <Page id='jfmodFreeUpSpacePage' title='Free Up Space' className='mainAnimatedPage jfmod-spacePage'>
        <div className='jfmod-space' ref={page}><h1>Free Up Space</h1>{content}</div>
    </Page>;
};

const DesignFreeUpSpacePage: FC = () => <Root><FreeUpSpacePage /></Root>;
export default DesignFreeUpSpacePage;
