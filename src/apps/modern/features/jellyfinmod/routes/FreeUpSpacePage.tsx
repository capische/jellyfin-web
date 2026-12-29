import type { Api } from '@jellyfin/sdk/lib/api';
import classNames from 'classnames';
import escapeHtml from 'escape-html';
import React, { type FC, type FocusEvent, type KeyboardEvent, type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';

import confirm from 'components/confirm/confirm';
import focusManager from 'components/focusManager';
import Page from 'components/Page';
import { useApi } from 'hooks/useApi';

import { deleteVersions, getDiskSpaceTitles } from '../api/modApi';
import { copyLeftWords, copyWords, doesNotFit, filesWord, formatDisk, freesOf, listWords, seasonName, sizeOf, type SpaceGoal, spaceGoalOf, spaceLeft, spaceShort, titleName,
    titleQuality, titleWords } from '../constants/diskSpace';
import { refusedWords } from '../constants/versions';
import { Button } from '../design/Controls';
import { DiskBar } from '../design/DiskLine';
import { Icon, type IconName } from '../design/Icon';
import { Poster } from '../design/Poster';
import { DesignContext, Root } from '../design/Root';
import { askSeason } from '../integration/removeSeason';
import { openReleasePickerForEntry } from '../integration/openPicker';
import type { DiskSpace, DiskSpaceFile, DiskSpaceTitle, DiskSpaceTitles } from '../types/diskSpace';
import { watchedDate } from '../utils/watched';
// The order's icons are New Releases' view icons.
import '../design/newReleases.scss';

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
    /** How many files are being removed now. */
    running?: number;
    stopped?: string;
    /** What the torrents that went with them gave back. */
    seedFreed?: number;
    /** Why a copy that was to go is still there. */
    copyLeft?: string;
    /** The row is not on the disk any more: nothing is offered from it. */
    stale?: boolean;
}

const freedBy = ({ gone, seedFreed = 0 }: Outcome) => gone.reduce((sum, item) => sum + item.freed, seedFreed);

const posterOf = (api: Api, title: DiskSpaceTitle) => (title.imageItemId ?
    api.basePath + '/Items/' + encodeURIComponent(title.imageItemId) + '/Images/Primary?fillHeight=180&quality=90' : undefined);

const NOTHING: Outcome = { gone: [] };

/** What the library keeps of the title. */
const staysWords = (title: DiskSpaceTitle, one: boolean) => {
    if (title.seasonNumber === null) return 'the title stays in the library' + (title.lastCopy ? ' as not downloaded' : '');
    return (one ? 'the episode stays' : 'the episodes stay') + ' in the library as not downloaded and no longer monitored' + (title.lastCopy ? '' : ' where no copy is left');
};

/** The rows as they are now, in their places; one that is not there any more stays as it was shown. */
const withRows = (list: DiskSpaceTitles, fresh: DiskSpaceTitle[]): DiskSpaceTitles => {
    const now = new Map(fresh.map(row => [keyOf(row), row]));
    return { ...list, items: list.items.map(item => now.get(keyOf(item)) ?? item) };
};

const GONE_NOW = 'It is not on this disk any more. The list was read before it went.';

/** A row that is not there any more, whoever removed it, offers nothing; one that is there again offers what it holds now. */
const withGone = (outcomes: Record<string, Outcome>, items: DiskSpaceTitle[], fresh: DiskSpaceTitle[]) => {
    const there = new Set(fresh.map(keyOf));
    const next = { ...outcomes };
    for (const item of items) {
        const key = keyOf(item);
        const known = next[key] ?? NOTHING;
        const gone = new Set(known.gone.map(({ file }) => file.bindingId));
        if (there.has(key)) {
            if (known.stopped === GONE_NOW) next[key] = { ...known, stopped: undefined, stale: undefined };
        } else if (removable(item).some(file => !gone.has(file.bindingId))) {
            next[key] = { ...known, stopped: GONE_NOW, stale: true };
        }
    }
    return next;
};

/** The row after its torrent turned out not to be deletable, which the list cannot always tell: the next press leaves it alone. */
const withoutEnding = (title: DiskSpaceTitle): DiskSpaceTitle => ({
    ...title, files: title.files.map(file => (file.seeding === 'ends' || file.seeding === 'trims' ? { ...file, seeding: 'stays' as const } : file)),
    watched: title.watched && withoutEnding(title.watched)
});

/** The question's word on the torrent that seeds the files: that it goes too, or why its pack stays. */
const seedingWords = (title: DiskSpaceTitle, files: DiskSpaceFile[]) => {
    if (files.some(file => file.seeding === 'ends')) {
        return ` It is still seeding, so its whole download is deleted too, with anything else in it${title.beforeGoal ? ', before its seeding goal is met' : ''}.`
            + (title.beforeGoal === null ? ' The download client does not answer, so its seeding goal may not be met yet.' : '');
    }
    return files.some(file => file.seeding === 'kept' || file.seeding === 'used') ? ` ${copyWords(files)}.` : '';
};

/** The one question before a row's files go: what is deleted for good, what stays, and that a refusal ends it. */
const askRemoval = (title: DiskSpaceTitle, files: DiskSpaceFile[]) => {
    const movie = title.seasonNumber === null;
    const last = movie && files.length === 1 && title.lastCopy;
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
    let text = `${what} deleted permanently and cannot be recovered. ${one ? 'Its' : 'Their'} library folder, artwork, subtitles and NFO stay, and ${staysWords(title, one)}.`;
    if (!one) text += ' If one cannot be removed, for example because it is playing, removal stops there and says so.';
    text += seedingWords(title, files);
    if (!title.lastCopy && kept === 0) text += ' Its other copies stay.';
    if (kept > 0) text += kept === 1 ? ' One kept file stays.' : ` ${kept} kept files stay.`;
    let heading = label;
    if (last) heading = 'Remove This Version';
    else if (!movie) heading = 'Remove ' + seasonName(title);
    // The dialog takes sanitized HTML, so names from metadata are escaped (hooks/useVersionRemoval).
    return confirm({ title: heading, text: `<b>${escapeHtml(question)}</b><br><br>${escapeHtml(text)}`, confirmText: label, primary: 'delete', card: true });
};

interface Choice { files: DiskSpaceFile[]; watchedOnly: boolean }
/** What the user has removed of the row's files: all of them, only the watched episodes of a season, or none. */
const chooseFiles = async (title: DiskSpaceTitle, files: DiskSpaceFile[]): Promise<Choice> => {
    // Of the watched ones only what is still there to go.
    const seen = title.watched?.files.filter(file => files.some(({ bindingId }) => bindingId === file.bindingId)) ?? [];
    if (!title.watched || !seen.length) return askRemoval(title, files).then(() => ({ files, watchedOnly: false }), () => ({ files: [], watchedOnly: false }));
    const answer = await askSeason(title, files, { ...title.watched, files: seen });
    if (answer === 'watched') return { files: seen, watchedOnly: true };
    return { files: answer ? files : [], watchedOnly: false };
};

/** The refusals about the row as a whole. */
const BEFORE_ANY = new Set(['client_unreachable', 'seeding_copy_stays', 'confirmation_changed']);

/** Deletes the files for good through the guarded removal, which stops at the first that is not removed. */
const removeFiles = async (api: Api, title: DiskSpaceTitle, { files, watchedOnly }: Choice, before: Outcome): Promise<[Outcome, DiskSpace | null | undefined]> => {
    try {
        const { files: done, reason, disk, seedingBytesReleased, seedingReason } = await deleteVersions(api, title.entryId, files, watchedOnly);
        const removed = done.map((result, index) => ({
            // Freed only when the plugin says the file itself is deleted.
            file: files[index], freed: (result.deleted && result.physicalBytesReleased) || 0, waits: !result.deleted && !files[index].linked
        }));
        const outcome = { gone: [...before.gone, ...removed], seedFreed: (before.seedFreed ?? 0) + seedingBytesReleased, copyLeft: seedingReason ?? before.copyLeft };
        if (!reason) return [outcome, disk];
        // They come before the first file, so nothing went.
        if (BEFORE_ANY.has(reason) && !removed.length) return [{ ...outcome, stopped: refusedWords(reason) }, disk];
        // A file Jellyfin did not let go of is among the removed ones, and is where it stopped.
        const at = files[reason === 'reclaimed_native_cleanup_failed' ? removed.length - 1 : removed.length];
        const count = files.length > 1 ? `${removed.length} of ${files.length} removed. ` : '';
        return [{ ...outcome, stopped: `${count}Stopped${at?.episode ? ' at ' + at.episode : ''}: ${refusedWords(reason)}` }, disk];
    } catch {
        return [{ ...before, stopped: 'The server did not confirm it.' }, null];
    }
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

/** The library files went and their copy did not. */
const CopyLeft: FC<{ outcome: Outcome; holdDays: number }> = ({ outcome, holdDays }) => (outcome.copyLeft ?
    <span className='line no' role='alert'>{copyLeftWords(outcome.copyLeft, holdDays)}</span> : null);

/** A row whose files are all gone: what that gave back. */
const RemovedFacts: FC<{ outcome: Outcome; holdDays: number }> = ({ outcome, holdDays }) => {
    const { gone } = outcome;
    const freed = freedBy(outcome);
    const linked = gone.every(item => !item.waits) && freed === 0 && !outcome.copyLeft;
    return <><span className='done'>Removed{freed > 0 && ` · ${formatDisk(freed)} freed`}</span>
        {linked && <span>· nothing freed: the copy in the download folder stays</span>}<Waiting gone={gone} holdDays={holdDays} /><CopyLeft outcome={outcome} holdDays={holdDays} />
        {outcome.stopped && <span className='line no' role='alert'>{outcome.stopped}</span>}</>;
};

/** The second line of a row with files: what it is, then what decides whether to remove it, and why a removal stopped. */
const RowFacts: FC<{ title: DiskSpaceTitle; left: DiskSpaceFile[]; outcome: Outcome; holdDays: number }> = ({ title, left, outcome, holdDays }) => {
    const others = left.filter(file => !file.kept);
    const kept = left.length - others.length;
    const facts = factsOf(title, left.length);
    const copy = others.length > 0 ? copyWords(others) : null;
    return <>
        {kept > 0 && <span className='kept'><Icon name='pin' />{others.length ? `${kept} kept` : 'Kept'}</span>}
        <span>{kept > 0 && facts ? '· ' : ''}{facts}</span>
        {title.notFinishedBy.length > 0 && <span>· not finished by {listWords(title.notFinishedBy)}</span>}
        {copy && <span className='line'>{copy}</span>}
        <Waiting gone={outcome.gone} holdDays={holdDays} /><CopyLeft outcome={outcome} holdDays={holdDays} />
        {outcome.stopped && <span className='line no' role='alert'>{outcome.stopped}</span>}
    </>;
};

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
    /** The list is older than the last removal and could not be read again. */
    unread: boolean;
    holdDays: number;
    onRemove: (title: DiskSpaceTitle) => void;
}

/** The round bin (a green check once removed). The TV's row is the one stop, so there it only shows what OK does. */
const RowAction: FC<{ name: string; tv: boolean; done: boolean; refused: boolean; stale?: boolean; off: boolean; press: () => void }> = (
    { name, tv, done, refused, stale, off, press }) => {
    if (done) return <span className='rb ok' role='img' aria-label='Removed'><Icon name='check' /></span>;
    if (tv) return <span className='rb red' aria-hidden='true' aria-disabled={refused}><Icon name='trash' /></span>;
    return <button type='button' className='rb red focusable' data-jfmod-space-remove='' aria-label={name} aria-disabled={off}
        data-tip={refused && !stale ? 'This file is kept. Stop keeping it first.' : name} onClick={press}><Icon name='trash' /></button>;
};

const SpaceRow: FC<RowProps> = ({ api, title, outcome, unread, holdDays, onRemove }) => {
    const tv = useContext(DesignContext) === 'tv';
    const { gone, running } = outcome;
    const left = title.files.filter(file => !gone.some(item => item.file.bindingId === file.bindingId));
    const done = left.length === 0;
    const stale = unread || outcome.stale;
    const refused = !done && (stale || left.every(file => file.kept));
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
    if (running) facts = <span role='status'>Removing{running > 1 && ` ${running} files`}…</span>;
    else if (done) facts = <RemovedFacts outcome={outcome} holdDays={holdDays} />;
    const stop = tv ? { role: 'button', tabIndex: 0, 'aria-label': done ? titleWords(title) + ', removed' : name, 'aria-disabled': off, onClick: press, onKeyDown: key } : {};
    return <div className={classNames('jfmod-crow', { removed: done, focusable: tv })} data-jfmod-space={keyOf(title)} {...stop}>
        <Poster className='th' icon={title.mediaType === 'movie' ? 'movie' : 'tv'} decoding='async' src={posterOf(api, title)} />
        <div className='t'><div className='a'>{titleName(title)}</div><div className='s'>{facts}</div></div>
        <span className='w'>{watchedDate({ LastPlayedDate: title.watchedAt ?? title.addedAt })}</span>
        <RowSize files={done ? title.files : left} />
        <RowAction name={name} tv={tv} done={done} refused={refused} stale={stale} off={off} press={press} />
    </div>;
};

/** The list's two orders (the user, 2026-12-23), as the server lists it and turned round; `first` starts the line under the bar. */
const ORDERS: { recent: boolean; icon: IconName; label: string; first: string }[] = [
    { recent: false, icon: 'hourglass', label: 'Longest Ago', first: 'Watched longest ago first' },
    { recent: true, icon: 'history', label: 'Recently Watched', first: 'Recently watched first' }
];

const OrderIcons: FC<{ recent: boolean; onPick: (recent: boolean) => void }> = ({ recent, onPick }) => (
    <span className='jfmod-nrIcons' role='group' aria-label='Order'>
        {ORDERS.map(order => <button key={order.icon} type='button' className='dbtn focusable jfmod-nrIcon' aria-label={order.label} data-tip={order.label}
            aria-pressed={order.recent === recent} onClick={() => onPick(order.recent)}><Icon name={order.icon} /></button>)}
    </span>
);

/** What the visit is for: the disk's own figures, or how much a release that does not fit still needs. Both follow the free space as read
 * after each removal; `start` is the disk when the page opened, `freed` what was deleted here. `order` stands at the line's end, over the bar. */
const Goal: FC<{ disk: DiskSpace | null; start: DiskSpace; goal: SpaceGoal | null; freed: number; back: () => void; order: ReactNode }> = (
    { disk, start, goal, freed, back, order }) => {
    // The disk or its list could not be read after a removal: nothing is said about what fits, and the rows offer nothing.
    if (!disk) {
        return <div className='jfmod-goal'><div className='top'><div className='g'>
            <div className='big' role='status'>Free space not known</div>
            <div className='line2'>The disk downloads go to could not be read again after the last removal. Open this page again to see what is left.</div>
        </div>{order}</div></div>;
    }
    if (!goal) {
        return <div className='jfmod-goal'>
            <div className='top'><div className='g'>
                <div className='big' role='status'>{formatDisk(disk.freeBytes)} free</div>
                <div className='line2'><b>{formatDisk(disk.totalBytes - disk.freeBytes)}</b> used of {formatDisk(disk.totalBytes)}
                    {freed > 0 && <> · freed <b>{formatDisk(freed)}</b> here</>}</div>
            </div>{order}</div>
            <DiskBar disk={disk} className='jfmod-gbar' />
        </div>;
    }
    const needed = spaceShort(goal.size, start);
    const short = spaceShort(goal.size, disk);
    const fits = !doesNotFit(goal.size, disk);
    let line: ReactNode = 'Nothing freed yet. Remove titles below until the bar is full';
    if (freed > 0 && needed > 0) line = <>Freed <b>{formatDisk(freed)}</b> of the {formatDisk(needed)} needed</>;
    else if (fits) line = <><b>{formatDisk(spaceLeft(disk))}</b> free, {formatDisk(goal.size)} needed</>;
    const share = fits ? 100 : Math.max(0, (needed - short) / needed * 100);
    return <div className='jfmod-goal'>
        <div className='top'><div className='g'>
            <div className={'big' + (fits ? ' ok' : '')} role='status'>{fits ? <><Icon name='check' />Enough space for {goal.quality}</> : `${formatDisk(short)} still needed`}</div>
            <div className='line2'>{line}</div>
        </div>{fits && <Button kind='main' className='jfmod-spaceBack' onClick={back}>Back to Get a Release</Button>}{order}</div>
        <div className='jfmod-gbar' role='progressbar' aria-label='Space freed' aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(share)}>
            <i style={{ width: share + '%' }} /></div>
    </div>;
};

/** The TV's first row keeps the page at its top, with the title and the figures, as long as the row itself is on the screen there. */
const holdTop = ({ currentTarget }: FocusEvent<HTMLElement>) => {
    window.scrollTo(0, Math.max(0, window.scrollY + currentTarget.getBoundingClientRect().bottom - window.innerHeight));
};

const Group: FC<{ name: string; column: string; note?: string; titles: DiskSpaceTitle[]; row: (title: DiskSpaceTitle) => ReactNode }> = (
    { name, column, note, titles, row }) => (titles.length ? <>
    <div className='jfmod-gtitle'><b>{name}</b><span>{titles.length} · {formatDisk(titles.reduce((sum, title) => sum + sizeOf(title.files), 0))}{note}</span>
        <span className='cols' aria-hidden='true'><b>{column}</b><b>Size</b><i /></span></div>
    {titles.map(row)}
</> : null);

/** `/catalog/space`: what is on the disk downloads land on, watched longest ago or recently watched first, with Remove beside each (disk space). */
const FreeUpSpacePage: FC = () => {
    const { api, user } = useApi();
    const isAdmin = !!user?.Policy?.IsAdministrator;
    const [query] = useSearchParams();
    const goal = useMemo(() => spaceGoalOf(query), [query]);
    const tv = useContext(DesignContext) === 'tv';
    const page = useRef<HTMLDivElement>(null);
    // Read once per visit, never polled and out of the catalog's own reads: a removal here would otherwise read the whole list again.
    const [list, setList] = useState<DiskSpaceTitles | null>(null);
    // The disk as read after the last removal, null when it or the list could not be: every figure is old then. The list's own until then.
    const [diskNow, setDiskNow] = useState<DiskSpace | null>();
    const [failed, setFailed] = useState(false);
    const [recent, setRecent] = useState(false);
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

    // The row a removal is about, which keeps the TV's focus: read again it can stand in the other group, which is another element.
    const about = useRef('');
    const ready = !!list;
    useEffect(() => {
        const first = tv && ready ? page.current?.querySelector<HTMLElement>('.jfmod-spaceBack, .jfmod-crow:not([aria-disabled="true"])') : null;
        if (first) focusManager.focus(first);
    }, [goal, ready, tv]);

    useEffect(() => {
        if (!tv || !about.current || document.activeElement !== document.body) return;
        const row = [...page.current?.querySelectorAll<HTMLElement>('.jfmod-crow') ?? []].find(element => element.dataset.jfmodSpace === about.current);
        if (row) focusManager.focus(row);
    }, [list, tv]);

    const onRemove = useCallback((title: DiskSpaceTitle) => {
        if (!api || pending.current) return;
        const key = keyOf(title);
        const before = { ...outcomes[key] ?? NOTHING, stopped: undefined };
        const all = removable(title).filter(file => !before.gone.some(item => item.file.bindingId === file.bindingId));
        if (!all.length) return;
        pending.current = true;
        about.current = key;
        const report = (outcome: Outcome) => setOutcomes(current => ({ ...current, [key]: outcome }));
        chooseFiles(title, all).then(async choice => {
            const { files } = choice;
            if (!files.length) return;
            report({ ...before, running: files.length });
            const [outcome, disk] = await removeFiles(api, title, choice, before);
            report(outcome);
            setDiskNow(disk?.downloads ? disk : null);
            // It stopped, a part of the row stays, or its pack is another row's too: the rows are read again before anything more is asked,
            // since what they showed may not be so any more.
            if (!outcome.stopped && files.length === all.length && !files.some(file => file.seeding === 'used')) return;
            const now = await getDiskSpaceTitles(api).catch(() => null);
            setDiskNow(now?.disk.downloads ? now.disk : null);
            if (!now?.disk.downloads) return;
            const fresh = outcome.stopped === refusedWords('seeding_copy_stays') ? now.items.map(item => (keyOf(item) === key ? withoutEnding(item) : item)) : now.items;
            setList(current => current && withRows(current, fresh));
            setOutcomes(current => withGone(current, list?.items ?? [], fresh));
        }).catch(() => undefined).finally(() => {
            pending.current = false;
        });
    }, [api, list, outcomes]);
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
    } else if (!list.disk.downloads) {
        content = <p className='jfmod-for' role='status'>The folder downloads go to cannot be found, so it is not known which files to remove to make room.
            Check the download client in Settings.</p>;
    } else {
        const freed = Object.values(outcomes).reduce((sum, outcome) => sum + freedBy(outcome), 0);
        const holds = 'the disk that holds ' + listWords(list.disk.libraries);
        const ordered = recent ? list.items.slice().reverse() : list.items;
        const watched = ordered.filter(title => title.watchedAt);
        const unwatched = ordered.filter(title => !title.watchedAt);
        const top = watched[0] ?? unwatched[0];
        const row = (title: DiskSpaceTitle) => {
            const line = <SpaceRow key={keyOf(title)} api={api} title={title} outcome={outcomes[keyOf(title)] ?? NOTHING} unread={diskNow === null} holdDays={list.holdDays} onRemove={onRemove} />;
            return tv && title === top ? <div key={keyOf(title)} data-scroll-mode-y='custom' onFocusCapture={holdTop}>{line}</div> : line;
        };
        content = <>
            <div className='jfmod-for'>{goal ? <>To get <b>{[goal.title, goal.quality].filter(Boolean).join(' · ')}</b> ({formatDisk(goal.size)}) on {holds}</> :
                holds.charAt(0).toUpperCase() + holds.slice(1)}</div>
            <Goal disk={diskNow === undefined ? list.disk : diskNow} start={list.disk} goal={goal} freed={freed} back={back} order={<OrderIcons recent={recent} onPick={setRecent} />} />
            <div className='jfmod-order' role='status'>{ORDERS.find(order => order.recent === recent)?.first}. Remove deletes the files and keeps the title in your library as not downloaded.</div>
            <Group name='Watched' column='Last Watched' titles={watched} row={row} />
            <Group name='Not Watched Yet' column='Added' note={` · added ${recent ? 'most recently' : 'longest ago'} first`} titles={unwatched} row={row} />
        </>;
    }
    return <Page id='jfmodFreeUpSpacePage' title='Free Up Space' className='mainAnimatedPage jfmod-spacePage'>
        <div className='jfmod-space' ref={page}><h1>Free Up Space</h1>{content}</div>
    </Page>;
};

const DesignFreeUpSpacePage: FC = () => <Root><FreeUpSpacePage /></Root>;
export default DesignFreeUpSpacePage;
