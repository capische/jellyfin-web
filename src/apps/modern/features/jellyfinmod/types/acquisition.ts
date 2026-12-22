/**
 * Phase 4 acquisition contract, mirroring the plugin's release and grab DTOs (PHASE4.md A1).
 * The server never sends a download link, passkey or credential; nothing here can hold one.
 */

import type { DiskSpace } from './diskSpace';

export interface ParsedRelease {
    title: string | null;
    year: number | null;
    seasonNumber: number | null;
    episodeNumbers: number[];
    seasonPack: boolean;
    absoluteNumbering: boolean;
    dailyNumbering: boolean;
    resolution: string | null;
    source: string | null;
    codec: string | null;
    audio: string | null;
    hdr: string | null;
    group: string | null;
    proper: boolean;
    repack: boolean;
    quality: string | null;
    /** Upper-case ISO 639-1 codes, `MULTI` or `DUAL`; absent from plugins before the picker redesign (2026-10-10). */
    languages?: string[] | null;
    subtitles?: string[] | null;
    /** `5.1`, `7.1`; null when the title names none. */
    audioChannels?: string | null;
    /** The rip word a Blu-ray encode's name uses (`BDRip`, `BRRip`), for its label; the tier stays `bluray` (P4.FU22). */
    rip?: string | null;
}

export interface ReleaseRejection {
    code: string;
    message: string;
}

export interface ScoreContribution {
    code: string;
    points: number;
}

export interface ReleaseCandidate {
    releaseId: string;
    indexerId: string;
    indexerName: string;
    /** The indexer's colour, an index into `INDEXER_COLOURS` (P4.FU25); absent from older plugins. */
    indexerColorIndex?: number;
    rawTitle: string;
    parsed: ParsedRelease;
    match: { identity: string; method: string };
    size: number | null;
    seeders: number | null;
    peers: number | null;
    publishedAt: string | null;
    freeleech: boolean | null;
    proper: boolean;
    repack: boolean;
    infoHash: string | null;
    sameHashReleaseIds: string[];
    score: number;
    contributions: ScoreContribution[];
    eligible: boolean;
    rejections: ReleaseRejection[];
    seedRatio: number | null;
    seedMinutes: number | null;
    /**
     * The candidate's quality is already held (P6.M6). Add still takes it, another file of the same quality (user, 2026-10-29);
     * only Replace with it answers 409 `held_quality`.
     */
    heldQuality?: boolean;
    /** Set by the picker on the row whose own release was just imported: it reads as in the library and has no actions. */
    inLibrary?: boolean;
    /** What a pack row covers; null outside season and series searches, absent from plugins without `acquisition.packs`. */
    coverage?: PackCoverage | null;
    /**
     * The release's page on the tracker (Torznab `comments`, else an http guid), never one that carries a credential; null when
     * the indexer gives none, absent from older plugins (release picker, 2026-10-12).
     */
    detailsUrl?: string | null;
}

/** `episode` searches one episode, `season` packs of one season, `series` complete-series packs (season packs, 2026-10-08). */
export type ReleaseScope = 'episode' | 'season' | 'series';

/** How a grab writes held episodes: `fill` only the missing ones, `add` another version beside, `replace` it. */
export type GrabMode = 'fill' | 'add' | 'replace';

/** A pack row's seasons (empty for a complete pack that names none) and the searched episodes it covers. */
export interface PackCoverage {
    seasons: number[];
    complete: boolean;
    missing: number;
    held: number;
    /** The files the held episodes hold, every copy of each: what Replace removes; absent from an older plugin. */
    heldFiles?: number | null;
}

/** One episode a season or series search covers. */
export interface CoveredEpisode {
    episodeId: string;
    seasonNumber: number;
    episodeNumber: number;
    held: boolean;
}

/** `addVersion` adds a version beside the held file (P6.M6); the default is `acquire`. */
export type ReleaseIntent = 'acquire' | 'addVersion';

export interface IndexerOutcome {
    indexerId: string;
    name: string;
    /** `ok` and `no_results` are complete; anything else is a failure worth showing. */
    status: string;
    message: string | null;
    resultCount: number;
    truncated: boolean;
    retryAfterSeconds: number | null;
    /** The indexer's colour, an index into `INDEXER_COLOURS` (P4.FU25); absent from older plugins. */
    colorIndex?: number;
}

/** One indexer's line of a running search (`GET /Releases/Progress/{key}`). */
export interface IndexerProgress {
    indexerId: string;
    name: string;
    /** `queued`, `verifying`, `asking`, or the final status (`ok`, `no_results`, a failure code). */
    state: string;
    startedAt: string | null;
    resultCount: number;
    retryAfterSeconds: number | null;
    /** The indexer's colour, an index into `INDEXER_COLOURS` (P4.FU25); absent from older plugins. */
    colorIndex?: number;
}

export interface ReleaseProgress {
    indexers: IndexerProgress[];
    finished: boolean;
    /**
     * The rows of the indexers that have answered, ranked as the final list and grabbable by its `searchId` (the final answer
     * carries the same id); null until one has, absent from older plugins (P4.FU24).
     */
    search?: ReleaseSearch | null;
}

export interface ReleaseSearch {
    searchId: string;
    /** Echoed by plugins with `versions`; absent from older ones. */
    intent?: ReleaseIntent;
    createdAt: string;
    expiresAt: string;
    target: {
        entryId: string;
        episodeId: string | null;
        mediaType: 'movie' | 'series';
        title: string;
        year: number | null;
        seasonNumber: number | null;
        episodeNumber: number | null;
        /** Absent from plugins without `acquisition.packs`, which search one episode or a movie. */
        scope?: ReleaseScope;
        covered?: CoveredEpisode[];
        /** A season search: how many episodes TMDB lists for the season, aired or not (the M of `9 of 10`). */
        seasonEpisodes?: number;
    };
    profile: { id: string; name: string; revision: number; inherited: boolean };
    grab: {
        available: boolean;
        reason: string | null;
        holdSeconds: number;
        activeOperationId: string | null;
        /**
         * The modes this search's rows may offer (user, 2026-10-09): `replace` only while “Upgrade episodes and allow Replace” is on. Absent from
         * older plugins, whose rows offer what they did before.
         */
        modes?: GrabMode[];
        /** For a movie's or an episode's another version, how many files it holds: what Replace removes (user, 2026-10-28). */
        heldFiles?: number | null;
        /** The name of those files, sent back with Replace: the plugin refuses it when they changed since (409 `replace_targets_changed`). */
        replaceTargets?: string | null;
        /** This search, on the quality profile for phones, adds the copy phones play to a title that has none (Phase 12): Add only. */
        forPhones?: boolean;
        /** How full the disk downloads land on is; null when it cannot be read, absent from an older plugin. */
        disk?: DiskSpace | null;
    };
    candidates: ReleaseCandidate[];
    eligibleCount: number;
    rejectedCount: number;
    indexers: IndexerOutcome[];
    partial: boolean;
    truncated: boolean;
}

/** `pending` is the cancellable server-side hold (user decision 2). */
export type GrabState = 'pending' | 'submitting' | 'accepted' | 'failed' | 'unknown' | 'cancelled';

export interface GrabOperation {
    id: string;
    state: GrabState;
    active: boolean;
    cancellable: boolean;
    entryId: string | null;
    episodeId: string | null;
    releaseTitle: string;
    indexerName: string;
    quality: string | null;
    size: number | null;
    infoHash: string | null;
    score: number;
    seedRatio: number | null;
    seedMinutes: number | null;
    holdUntil: string;
    createdAt: string;
    updatedAt: string;
    submittedAt: string | null;
    acceptedAt: string | null;
    cancelledAt: string | null;
    failureCode: string | null;
    message: string;
    /** Credential-free client link, only after verified acceptance. */
    openUrl: string | null;
    /** Absent from plugins without `acquisition.packs`. */
    scope?: ReleaseScope | 'title';
    seasonNumber?: number | null;
    mode?: GrabMode;
}

export interface QualityProfile {
    id: string;
    name: string;
    qualities: string[];
    minimumBytesPerHour: number | null;
    maximumBytesPerHour: number | null;
    revision: number;
    isDefault: boolean;
    /** The quality profile for phones (Phase 12); absent before `copies`. */
    isPhoneProfile?: boolean;
    /** Best on My TVs (`tvs`), Plays Everywhere (`everywhere`) or No Preference (null); absent before `copies`. */
    prefer?: 'tvs' | 'everywhere' | null;
}

/** Newest grab for an entry or episode on detail reads (P4.A6). Ordinary users see only state and time. */
export interface AcquisitionSummary {
    state: GrabState;
    updatedAt: string;
    operationId: string | null;
    releaseTitle: string | null;
    quality: string | null;
    failureCode: string | null;
}
