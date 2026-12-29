import React, { type FC } from 'react';

import { formatDisk, freesOf, leavesCopy, listWords, seasonName, sizeOf } from '../constants/diskSpace';
import { Button, DialogContent } from '../design/Controls';
import type { DiskSpaceFile, DiskSpaceTitle } from '../types/diskSpace';
import { askCard } from './askCard';

/** The episodes in these files: one can have several versions, and a file can hold several. */
const codesOf = (files: DiskSpaceFile[]) => new Set(files.flatMap(({ episode, lastEpisode }) => {
    const [, season, first] = /^(.*E)(\d+)$/.exec(episode ?? '') ?? [];
    const more = first && lastEpisode ? Math.max(0, lastEpisode - Number(first)) : 0;
    return [episode, ...Array.from({ length: more }, (_, index) => season + String(Number(first) + index + 1).padStart(2, '0'))];
}));
const episodes = (count: number, kind = '') => `${count} ${kind}${count === 1 ? 'Episode' : 'Episodes'}`;

/** What becomes of the copy in the download folder: a torrent that goes too, before its goal, one that seeds on without it, or a copy that stays. */
const copyNote = (title: DiskSpaceTitle, files: DiskSpaceFile[]) => {
    const ends = files.filter(file => file.seeding === 'ends').length;
    const notes: string[] = [];
    if (ends) {
        let goal = title.beforeGoal ? ', seeding goal not met' : '';
        if (title.beforeGoal === null) goal = ', seeding goal not known';
        notes.push((ends === files.length ? 'Deletes the whole torrent' : 'Deletes torrents') + goal);
    }
    if (files.some(file => file.seeding === 'trims')) notes.push('The rest keeps seeding');
    if (files.some(leavesCopy)) notes.push(ends || notes.length ? 'Some copies in the download folder stay' : 'The copy in the download folder stays');
    return notes.join(' · ');
};

interface AnswerProps {
    name: string;
    files: DiskSpaceFile[];
    /** The button's small second line. */
    notes: string[];
    first?: boolean;
    choice: string;
    onClick: () => void;
}
const Answer: FC<AnswerProps> = ({ name, files, notes, first, choice, onClick }) => {
    const frees = freesOf(files);
    const note = notes.filter(Boolean).join(' · ');
    return <Button kind='destroy' className={'wide-btn jfmod-twoLines' + (first ? ' first' : '')} data-choice={choice} onClick={onClick}>
        <span>{name}{frees > 0 && ' · ' + formatDisk(frees)}</span>
        {note && <small>{note}</small>}
    </Button>;
};

/**
 * Remove Season on the Free Up Space page when only a part of it is watched (approved by the user 2026-12-28): that part alone, to go on
 * watching the rest, or `files`, all of it that is not kept. `watched` is the plugin's word. A part that would free nothing, as when its
 * pack still seeds the rest, is not offered.
 */
export const askSeason = (title: DiskSpaceTitle, files: DiskSpaceFile[], watched: DiskSpaceTitle): Promise<'watched' | 'all' | undefined> => {
    const offered = freesOf(watched.files) > 0;
    const kept = title.files.length - files.length;
    const seen = codesOf(watched.files);
    const others = [...codesOf(title.files)].filter(code => !seen.has(code)).length;
    return askCard<'watched' | 'all'>(choose => <DialogContent title={'Remove ' + seasonName(title)} narrow close={choose()} className='jfmod-spaceDialog'>
        <p className='jfmod-spaceAsk'>{title.title} · {formatDisk(sizeOf(files))}</p>
        <p className='jfmod-spaceFact'>Files are deleted for good. An episode with no file left stays in the library, not monitored.
            {!offered && ' Removing only the watched ones frees nothing: their copy in the download folder stays.'}</p>
        {offered && <Answer first choice='watched' name={'Remove ' + episodes(seen.size, 'Watched ')} files={watched.files} onClick={choose('watched')}
            notes={[`Keeps the other ${others}`, watched.notFinishedBy.length ? 'Not all watched by ' + listWords(watched.notFinishedBy) : '',
                copyNote(watched, watched.files)]} />}
        <Answer first={!offered} choice='all' name={'Remove All ' + episodes(codesOf(files).size)} files={files} onClick={choose('all')}
            notes={[kept ? `Keeps ${kept} pinned` : '', copyNote(title, files)]} />
        <Button initialFocus className='wide-btn' data-choice='cancel' onClick={choose()}>Cancel</Button>
    </DialogContent>);
};
