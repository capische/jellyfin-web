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
/** What removing these files gives back: nothing for one with another hardlink. */
export const freesOf = (files: DiskSpaceTitle['files']) => sizeOf(files.filter(file => !file.linked));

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
