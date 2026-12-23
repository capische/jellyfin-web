/** The disk downloads land on, mirroring the plugin's DiskSpaceDto (disk space). */
export interface DiskSpace {
    totalBytes: number;
    freeBytes: number;
    /** What the downloads in the queue still have to fetch. */
    toDownloadBytes: number;
    /** The movie and TV libraries with a folder on it. */
    libraries: string[];
}

export interface DiskSpaceFile {
    bindingId: string;
    /** `S01E02`; null for a movie. */
    episode: string | null;
    sizeBytes: number;
    /** The file has another hardlink, so removing it here frees nothing. */
    linked: boolean;
    /** An administrator's Keep refuses its removal. */
    kept: boolean;
}

/** One movie, or one season of a series. */
export interface DiskSpaceTitle {
    entryId: string;
    mediaType: 'movie' | 'series';
    title: string;
    year: number | null;
    seasonNumber: number | null;
    imageItemId: string | null;
    quality: string | null;
    resolution: string | null;
    /** The newest play of any user. */
    watchedAt: string | null;
    addedAt: string | null;
    /** Users who started it and have some of it left. */
    notFinishedBy: string[];
    seeding: boolean;
    /** It has files on another disk too, which are not listed here. */
    elsewhere?: boolean;
    files: DiskSpaceFile[];
}

export interface DiskSpaceTitles {
    disk: DiskSpace;
    /** How many days a removed file that could not be deleted at once stays on the disk. */
    holdDays: number;
    items: DiskSpaceTitle[];
}
