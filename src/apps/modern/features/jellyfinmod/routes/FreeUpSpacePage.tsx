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
import { confirmVersionRemoval, removeOneVersion } from '../hooks/useVersionRemoval';
import { openReleasePickerForEntry } from '../integration/openPicker';
import type { DiskSpaceFile, DiskSpaceTitle, DiskSpaceTitles } from '../types/diskSpace';
import { watchedDate } from '../utils/watched';

const keyOf = (title: DiskSpaceTitle) => title.entryId + ':' + (title.seasonNumber ?? '');
const removable = (title: DiskSpaceTitle) => title.files.filter(file => !file.kept);
const days = (count: number) => count + (count === 1 ? ' day' : ' days');

/** What Remove did to a row so far: the files gone, and why it stopped before the rest. */
interface Outcome {
    gone: DiskSpaceFile[];
    /** The file being removed now, of how many. */
    running?: { at: number; of: number };
    stopped?: string;
}

const posterOf = (api: Api, title: DiskSpaceTitle) => (title.imageItemId ?
    api.basePath + '/Items/' + encodeURIComponent(title.imageItemId) + '/Images/Primary?fillHeight=180&quality=90' : undefined);

const NOTHING: Outcome = { gone: [] };

/** The one question before a season's files, or a movie's several files: what goes, what stays, and that a refusal ends it. */
const removeAllText = (title: DiskSpaceTitle, files: DiskSpaceFile[]) => {
    const kept = title.files.length - files.length;
    const stays = title.seasonNumber === null ? 'the title stays' : 'the episodes stay';
    const question = `Delete the ${filesWord(files.length, title)} of ${titleWords(title)} (${formatDisk(sizeOf(files))})?`;
    let text = `Their folders, subtitles and artwork stay, and ${stays} in the library as not downloaded and no longer monitored. `
        + 'They are removed one by one; if one cannot be removed, for example because it is playing, removal stops there and says so.';
    if (kept > 0) text += kept === 1 ? ' One kept file stays.' : ` ${kept} kept files stay.`;
    return `<b>${escapeHtml(question)}</b><br><br>${text}`;
};

/** A movie's own confirmation is the file row's; a season (or a movie with several files) asks once for all of its files. */
const askRemoval = (title: DiskSpaceTitle, files: DiskSpaceFile[]) => {
    if (title.seasonNumber === null && title.files.length === 1) {
        const quality = titleQuality(title);
        return confirmVersionRemoval(quality, { isLast: true }, 'movie', [titleName(title), quality, formatDisk(sizeOf(files))].filter(Boolean).join(' · '));
    }
    const label = files.length === 1 ? 'Remove 1 File' : `Remove ${files.length} Files`;
    return confirm({ title: title.seasonNumber === null ? label : 'Remove ' + seasonName(title), text: removeAllText(title, files), confirmText: label, primary: 'delete', card: true });
};

const failureWords = (error: unknown) => (error as { jfmodMessage?: string } | null)?.jfmodMessage
    ?? 'The server did not confirm it. Open this page again to see what is left.';

/** Removes files one after another through the guarded removal, and stops at the first that is not removed. */
const removeFiles = async (api: Api, title: DiskSpaceTitle, files: DiskSpaceFile[], gone: DiskSpaceFile[], report: (outcome: Outcome) => void) => {
    const removed = [...gone];
    for (const [index, file] of files.entries()) {
        report({ gone: [...removed], running: { at: index + 1, of: files.length } });
        try {
            await removeOneVersion(api, title.entryId, file.bindingId);
        } catch (error) {
            const count = files.length > 1 ? `${index} of ${files.length} removed. ` : '';
            report({ gone: [...removed], stopped: `${count}Stopped${file.episode ? ' at ' + file.episode : ''}: ${failureWords(error)}` });
            return;
        }
        removed.push(file);
    }
    report({ gone: removed });
};

/** `6 episodes · 1080p WEB-DL`; a movie with one file is its quality alone. */
const factsOf = (title: DiskSpaceTitle, count: number) => {
    let files = '';
    if (title.seasonNumber !== null) files = count + (count === 1 ? ' episode' : ' episodes');
    else if (count > 1) files = count + ' files';
    return [files, titleQuality(title)].filter(Boolean).join(' · ');
};

/** A row whose files are all gone: what that gives back, and when. */
const RemovedFacts: FC<{ gone: DiskSpaceFile[]; holdDays: number }> = ({ gone, holdDays }) => {
    const freed = freesOf(gone);
    if (freed > 0) return <span className='done'>Removed · frees {formatDisk(freed)} after {days(holdDays)}</span>;
    return <><span className='done'>Removed</span><span>· nothing freed: the copy in the download folder stays</span></>;
};

/** The second line of a row with files: what it is, then what decides whether to remove it, and why a removal stopped. */
const RowFacts: FC<{ title: DiskSpaceTitle; left: DiskSpaceFile[]; stopped?: string }> = ({ title, left, stopped }) => {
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
        {stopped && <span className='line no' role='alert'>{stopped}</span>}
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
    const { gone, running, stopped } = outcome;
    const left = title.files.filter(file => !gone.includes(file));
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
    let facts = <RowFacts title={title} left={left} stopped={stopped} />;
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

/** What the visit is for: the disk's own figures, or how much a release that does not fit still needs. */
const Goal: FC<{ list: DiskSpaceTitles; goal: SpaceGoal | null; removed: number; back: () => void }> = ({ list, goal, removed, back }) => {
    const { disk, holdDays } = list;
    // Removed files stay on the disk until the plugin deletes them, those of an earlier visit too.
    const held = list.heldBytes + removed;
    if (!goal) {
        return <div className='jfmod-goal'><div className='g'>
            <div className='big'>{formatDisk(disk.freeBytes)} free</div>
            <div className='line2'><b>{formatDisk(disk.totalBytes - disk.freeBytes)}</b> used of {formatDisk(disk.totalBytes)}
                {held > 0 && <> · <b>{formatDisk(held)}</b> of it removed, free after {days(holdDays)}</>}</div>
            <DiskBar disk={disk} className='jfmod-gbar' />
        </div></div>;
    }
    const needed = goal.size - spaceLeft(disk);
    let big: ReactNode = `${formatDisk(Math.max(0, needed - held))} still needed`;
    let line: ReactNode = 'Nothing removed yet. Remove titles below until the bar is full';
    if (held > 0) line = <>Removed <b>{formatDisk(held)}</b> of the {formatDisk(needed)} needed · it leaves the disk after {days(holdDays)}</>;
    if (held >= needed) big = `Enough removed for ${goal.quality}`;
    const fits = !doesNotFit(goal.size, disk);
    if (fits) {
        big = <><Icon name='check' />Enough space for {goal.quality}</>;
        line = <><b>{formatDisk(spaceLeft(disk))}</b> free, {formatDisk(goal.size)} needed</>;
    }
    const share = fits ? 100 : Math.min(100, held / needed * 100);
    return <div className='jfmod-goal'><div className='g'>
        <div className={'big' + (fits ? ' ok' : '')} role='status'>{big}</div>
        <div className='line2'>{line}</div>
        <div className='jfmod-gbar' role='progressbar' aria-label='Space removed' aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(share)}>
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
    }, [list, tv]);

    const onRemove = useCallback((title: DiskSpaceTitle) => {
        if (!api || pending.current) return;
        const key = keyOf(title);
        const { gone } = outcomes[key] ?? NOTHING;
        const files = removable(title).filter(file => !gone.includes(file));
        if (!files.length) return;
        pending.current = true;
        const report = (outcome: Outcome) => setOutcomes(current => ({ ...current, [key]: outcome }));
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
        const removed = Object.values(outcomes).reduce((sum, outcome) => sum + freesOf(outcome.gone), 0);
        const holds = 'the disk that holds ' + listWords(list.disk.libraries);
        const row = (title: DiskSpaceTitle) => <SpaceRow key={keyOf(title)} api={api} title={title} outcome={outcomes[keyOf(title)] ?? NOTHING}
            holdDays={list.holdDays} onRemove={onRemove} />;
        content = <>
            <div className='jfmod-for'>{goal ? <>To get <b>{[goal.title, goal.quality].filter(Boolean).join(' · ')}</b> ({formatDisk(goal.size)}) on {holds}</> :
                holds.charAt(0).toUpperCase() + holds.slice(1)}</div>
            <Goal list={list} goal={goal} removed={removed} back={back} />
            <div className='jfmod-order'>Watched longest ago first. Removed files leave the disk at the first daily clean-up after {days(list.holdDays)}.</div>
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
