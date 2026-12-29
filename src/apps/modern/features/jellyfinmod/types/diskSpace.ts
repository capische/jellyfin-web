/** The disk downloads land on, mirroring the plugin's DiskSpaceDto (disk space). */
export interface DiskSpace {
    totalBytes: number;
    freeBytes: number;
    /** What the downloads in the queue still have to fetch. */
    toDownloadBytes: number;
    /** The movie and TV libraries with a folder on it. */
    libraries: string[];
    /** Downloads land on it. Otherwise their folder cannot be found: figures to show, which say nothing about what fits. */
    downloads: boolean;
}

/** A disk that holds movie or TV libraries, for the profile menu's gauge (the plugin's LibraryDiskDto). */
export interface LibraryDisk {
    /** Where it is mounted, as Jellyfin sees it. */
    mount: string;
    totalBytes: number;
    freeBytes: number;
    /** Less is free than automation keeps. */
    low: boolean;
    libraries: string[];
}

export interface DiskSpaceFile {
    bindingId: string;
    /** Names what the row shows of it: deleting it is refused once another file, another last copy or another download took its place. */
    confirm: string;
    /** `S01E02`; null for a movie. */
    episode: string | null;
    /** The number of the last episode in a file that holds several, as 5 for S01E04-E05. */
    lastEpisode: number | null;
    sizeBytes: number;
    /** The file has another hardlink, so removing it here frees nothing unless its torrent goes with it. */
    linked: boolean;
    /** An administrator's Keep refuses its removal. */
    kept: boolean;
    /**
     * What removing the row does to the torrent that still seeds the file: it is deleted with its copy (`ends`), or stays because a
     * kept file of the row is part of it (`kept`), the library uses another part (`used`), or it may not be deleted (`stays`). Of a watched
     * episode also `trims`: its copy is emptied, and the torrent seeds the rest on.
     */
    seeding: 'ends' | 'kept' | 'used' | 'stays' | 'trims' | null;
    /** With `trims`, what the emptied copy keeps: the bytes in its neighbours' pieces of the torrent. */
    sharedBytes: number;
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
    /** A torrent that ends with the row has not met its seeding goal; null when the download client does not answer. */
    beforeGoal: boolean | null;
    /** Nothing of it is left once its files that are not kept are removed, on any disk. */
    lastCopy: boolean;
    files: DiskSpaceFile[];
    /** The part of a season this user has watched and nobody is in the middle of, as a row of its own; null when there is none or it is all. */
    watched?: DiskSpaceTitle | null;
}

export interface DiskSpaceTitles {
    disk: DiskSpace;
    /** How many days a removed file that could not be deleted at once stays on the disk. */
    holdDays: number;
    items: DiskSpaceTitle[];
}
