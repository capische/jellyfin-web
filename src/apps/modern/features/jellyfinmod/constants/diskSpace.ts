import type { DiskSpace, DiskSpaceTitle } from '../types/diskSpace';
import type { ReleaseIntent } from '../types/acquisition';
import { formatBytes } from './queue';
import { qualityLabel, qualityName } from './quality';

/** The Free Up Space page (disk space, approved by the user 2026-12-22). */
export const DISK_SPACE_ROUTE = '/catalog/space';

/** A disk's figure: `2.65 TB`, `286 GB`, `36.2 GB`; whole GB from 100, where a decimal says nothing. */
export const formatDisk = (bytes: number) => (bytes >= 1e11 && bytes < 1e12 ? Math.round(bytes / 1e9) + ' GB' : formatBytes(bytes) ?? '');

/** What a new download may take, as shown: the free space less what the queue still has to fetch. */
export const spaceLeft = (disk: DiskSpace) => Math.max(0, disk.freeBytes - disk.toDownloadBytes);

/** How much must go before a release of this size fits: what the queue already lacks counts too, so never from `spaceLeft`. */
export const spaceShort = (size: number, disk: DiskSpace) => Math.max(0, size + disk.toDownloadBytes - disk.freeBytes);

/** Whether a release of this size does not fit; an unknown size and a disk that is not known to be the downloads' say nothing. */
export const doesNotFit = (size: number | null, disk: DiskSpace | null | undefined): disk is DiskSpace =>
    !!disk?.downloads && size !== null && spaceShort(size, disk) > 0;

/** The release a visit to the Free Up Space page makes room for, and the picker it goes back to. Kept in the address, so a reload keeps it. */
export interface SpaceGoal {
    entryId: string;
    /** `Gladiator II (2024)`. */
    title: string;
    /** `4K Remux`. */
    quality: string;
    size: number;
    episodeId?: string;
    seasonNumber?: number;
    intent?: ReleaseIntent;
}

export const spacePath = (goal?: SpaceGoal) => {
    if (!goal) return DISK_SPACE_ROUTE;
    const query = new URLSearchParams({ entryId: goal.entryId, title: goal.title, quality: goal.quality, size: String(goal.size) });
    if (goal.episodeId) query.set('episodeId', goal.episodeId);
    if (goal.seasonNumber !== undefined) query.set('seasonNumber', String(goal.seasonNumber));
    if (goal.intent) query.set('intent', goal.intent);
    return DISK_SPACE_ROUTE + '?' + query.toString();
};

export const spaceGoalOf = (query: URLSearchParams): SpaceGoal | null => {
    const entryId = query.get('entryId');
    const size = Number(query.get('size')) || 0;
    if (!entryId || size <= 0) return null;
    const season = query.get('seasonNumber');
    return {
        entryId, size, title: query.get('title') ?? '', quality: query.get('quality') ?? '',
        episodeId: query.get('episodeId') ?? undefined,
        seasonNumber: season === null ? undefined : Number(season),
        intent: query.get('intent') === 'addVersion' ? 'addVersion' : undefined
    };
};

/** `Movies and Shows`, `Movies, Shows and Kids`. */
export const listWords = (names: string[]) => (names.length < 2 ? names.join('') :
    names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1]);

export const sizeOf = (files: DiskSpaceTitle['files']) => files.reduce((sum, file) => sum + file.sizeBytes, 0);
/** Whether removing the file leaves its copy in the download folder: another hardlink, whose torrent does not go with it. */
export const leavesCopy = (file: DiskSpaceTitle['files'][number]) => file.linked && file.seeding !== 'ends' && file.seeding !== 'trims';
/** What removing these files gives back: nothing for one that leaves its copy. */
export const freesOf = (files: DiskSpaceTitle['files']) => files.filter(file => !leavesCopy(file)).reduce((sum, file) => sum + file.sizeBytes - file.sharedBytes, 0);

/** What to do about a copy whose library file went and that is still there: the Queue has the torrent's row unless the client let go of it. */
export const copyLeftWords = (reason: string, holdDays: number) => {
    if (reason === 'copy_left') return 'The download client ended the seeding but left the copy in the download folder. Delete it there.';
    if (reason === 'copy_not_emptied') return 'A copy in the download folder could not be emptied, so its space is not free yet. Remove the download in the Queue once the rest is watched.';
    if (reason === 'recheck_failed') return 'The download client did not finish its part yet. That is done by itself as soon as it answers.';
    if (reason === 'library_file_waits') {
        return `The library file could not be deleted yet, so its torrent seeds on and the copy in the download folder stays. Remove it in the Queue after ${holdDays} days.`;
    }
    if (reason === 'torrent_gone') return 'The download client no longer had its torrent, so nothing was deleted there. Its download may still be on the disk.';
    return 'Its torrent could not be deleted, so the copy in the download folder is still there. Remove it in the Queue.';
};

/** Why a copy stays although it is seeded by a pack: another part of the pack is in use. */
const PACK_STAYS = { kept: 'A kept file is in the same pack', used: 'The library still uses another part of its pack' };

/** What removing these files does to the copy in the download folder, or null when there is none (ds.t31). */
export const copyWords = (files: DiskSpaceTitle['files']) => {
    if (files.some(file => file.seeding === 'ends')) return 'Still seeding: removing it also ends the seeding';
    const stays = files.filter(leavesCopy);
    const why = stays.find(file => file.seeding)?.seeding;
    const nothing = freesOf(files) === 0;
    if (why === 'kept' || why === 'used') {
        return PACK_STAYS[why] + ', so its copy in the download folder stays' + (nothing ? ': removing it here frees nothing' : '');
    }
    if (!stays.length || !nothing) return null;
    return (why ? 'Still seeding, so its copy' : 'Its copy') + ' in the download folder stays: removing it here frees nothing';
};

/** `1080p WEB-DL` as everywhere (constants/quality). */
export const titleQuality = (title: DiskSpaceTitle) => qualityName(title.quality) || qualityLabel(title.resolution, null);

export const seasonName = (title: DiskSpaceTitle) => (title.seasonNumber === 0 ? 'Specials' : 'Season ' + title.seasonNumber);

/** `Fawlty Towers · Season 1`, `Inception (2010)`. */
export const titleName = (title: DiskSpaceTitle) => {
    if (title.seasonNumber !== null) return title.title + ' · ' + seasonName(title);
    return title.title + (title.year ? ` (${title.year})` : '');
};

/** In a sentence: `Fawlty Towers Season 1`. */
export const titleWords = (title: DiskSpaceTitle) => titleName(title).replace(' · ', ' ');

export const filesWord = (count: number, title: DiskSpaceTitle) => {
    const noun = title.seasonNumber === null ? 'file' : 'episode file';
    return count + ' ' + noun + (count === 1 ? '' : 's');
};
