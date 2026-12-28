import React from 'react';

import { copyWords, formatDisk, freesOf, listWords, seasonName, sizeOf } from '../constants/diskSpace';
import { Button, DialogContent } from '../design/Controls';
import type { DiskSpaceFile, DiskSpaceTitle } from '../types/diskSpace';
import { askCard } from './askCard';

const amount = (files: DiskSpaceFile[]) => (freesOf(files) > 0 ? ' · ' + formatDisk(freesOf(files)) : '');
const episodes = (count: number, kind: string) => `${count} ${kind}${count === 1 ? 'Episode' : 'Episodes'}`;

interface Season {
    title: DiskSpaceTitle;
    /** What Remove takes: all of it that is not kept. */
    files: DiskSpaceFile[];
    /** The part this user has watched (the plugin's word). */
    watched: DiskSpaceTitle;
    /** What becomes of the torrent that seeds these files, as a sentence. */
    seeding: (title: DiskSpaceTitle, files: DiskSpaceFile[]) => string;
}

/**
 * Remove Season on the Free Up Space page when only a part of it is watched (approved by the user 2026-12-28): that part alone, to go on
 * watching the rest, or all of it. A part that would free nothing, because its pack still seeds the rest, is not offered and says why.
 */
export const askSeason = ({ title, files, watched, seeding }: Season): Promise<'watched' | 'all' | undefined> => {
    const rest = files.length - watched.files.length;
    const frees = freesOf(watched.files) > 0;
    const kept = title.files.length - files.length;
    return askCard<'watched' | 'all'>(choose => <DialogContent title={'Remove ' + seasonName(title)} narrow close={choose()} className='jfmod-spaceDialog'>
        <p className='jfmod-spaceAsk'>{title.title} · {files.length} episodes · {formatDisk(sizeOf(files))}</p>
        <p className='jfmod-spaceFact'>Files are deleted permanently and cannot be recovered. The library folder, artwork, subtitles and NFO stay, and removed
            episodes stay in the library as not downloaded and no longer monitored. If one cannot be removed, for example because it is playing, removal stops there and says so.
        {kept > 0 && (kept === 1 ? ' One kept file stays.' : ` ${kept} kept files stay.`)}</p>
        {frees ? <>
            <Button kind='destroy' className='wide-btn first' data-choice='watched' onClick={choose('watched')}>
                Remove {episodes(watched.files.length, 'Watched ')}{amount(watched.files)}</Button>
            <div className='help'>Keeps the other {rest}, so you can go on watching.
                {watched.notFinishedBy.length > 0 && ` Not all watched by ${listWords(watched.notFinishedBy)}.`}{seeding(watched, watched.files)}</div>
        </> : <p className='jfmod-spaceFact'>Removing only the {episodes(watched.files.length, 'watched ').toLowerCase()} is not offered. {copyWords(watched.files)}.</p>}
        <Button kind='destroy' className={'wide-btn' + (frees ? '' : ' first')} data-choice='all' onClick={choose('all')}>
            Remove All {episodes(files.length, '')}{amount(files)}</Button>
        {seeding(title, files) && <div className='help'>{seeding(title, files).trim()}</div>}
        <Button initialFocus className='wide-btn' data-choice='cancel' onClick={choose()}>Cancel</Button>
    </DialogContent>);
};
