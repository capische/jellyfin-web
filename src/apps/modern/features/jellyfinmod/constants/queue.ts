import type { QueueRow, QueueSeeding, QueueState, SeedWaitReason } from '../types/queue';

/**
 * The one place queue states and reason codes are worded, as `retentionMessage` is for retention (P5.I8). The
 * sentences match the plugin's own, so a row reads the same whether the server sent `message` or only `reason`.
 */

/** The Health capability a plugin build advertises when it serves the queue (P5.I7). */
export const QUEUE_CAPABILITY = 'queue';

export const QUEUE_ROUTE = '/catalog/queue';

/** The Health capability of a plugin that pushes the queue over Jellyfin's socket (P5.FU12). */
export const QUEUE_PUSH_CAPABILITY = 'queue.push';

/**
 * Polling interval while the queue or an in-flight mark is on screen (UX §10), when the plugin does not push the queue or the
 * socket is closed (P5.FU12).
 */
export const QUEUE_POLL_MS = 3000;

export const QUEUE_STATE_LABEL: Record<QueueState, string> = {
    queued: 'Queued',
    downloading: 'Downloading',
    stalled: 'Stalled',
    identifying: 'Identifying the file',
    linking: 'Linking into the library',
    scanning: 'Waiting for the library scan',
    seeding: 'Seeding',
    blocked: 'Blocked',
    failed: 'Failed',
    unknown: 'Status unknown'
};

const IMPORT_REASONS = new Map([
    ['path_unmapped', 'The download\'s path is not mapped to a folder Jellyfin can open.'],
    ['source_missing', 'The downloaded file could not be found.'],
    ['source_size_mismatch', 'The downloaded file\'s size does not match the torrent.'],
    ['no_video_file', 'The torrent contains no video file.'],
    ['ambiguous_files', 'The torrent contains several files that could be the title.'],
    ['archive_unsupported', 'The release is packed in an archive, which is never extracted.'],
    ['episode_mismatch', 'The file is a different episode from the one grabbed.'],
    ['target_exists', 'This episode already has a file.'],
    ['cross_filesystem', 'The download and the library are on different mounts; nothing was copied.'],
    ['destination_not_writable', 'The library folder cannot be written.'],
    ['destination_collision', 'Another file already has the destination name.'],
    ['library_root_missing', 'The library has no usable folder.'],
    ['scan_timeout', 'Jellyfin did not scan the new file in time.'],
    ['binding_not_observed', 'Jellyfin did not add the new file to the library.'],
    ['client_unreachable', 'The download client cannot be reached.'],
    ['torrent_missing', 'The download client no longer has this torrent.'],
    ['import_disabled', 'Importing is turned off.'],
    ['cancelled', 'It was removed from the queue.'],
    ['target_missing', 'The title was removed from the catalog.'],
    ['client_missing', 'The download client is no longer configured.'],
    // Season and series packs (2026-10-08).
    ['pack_episode_missing', 'The pack holds no file for this episode.'],
    ['pack_no_files', 'No file of the pack matched an episode it was grabbed for.']
]);

const SEED_REASONS = new Map([
    ['seed_goal_unmet', 'Seeding until its goal is met.'],
    ['seeding_incomplete', 'Still downloading.'],
    ['seed_release_disabled', 'Kept seeding: automatic release is off.'],
    ['torrent_not_owned', 'JellyfinMod did not add this torrent.'],
    ['retention_operation_open', 'Waiting for a retention operation to finish.'],
    ['seeding_path_inside_library', 'The seeding copy is inside a library folder.'],
    ['seeding_copy_emptying', 'The watched episodes are being taken out of this download.'],
    ['seeding_copy_emptied', 'You removed its watched episodes and the library has nothing else of it. Remove it here to end the torrent.'],
    ['library_link_unexpected', 'The library file disappeared outside JellyfinMod.'],
    ['seeding_path_unavailable', 'The seeding copy is not where it was imported from.'],
    ['seeding_copy_survived', 'The client removed the torrent but its file is still on disk.'],
    // A pack's torrent is released once, after every one of its files (season and series packs, 2026-10-08).
    ['pack_importing', 'Waiting for the pack\'s other files to be imported.'],
    ['pack_waiting', 'Waiting for the pack\'s other files before the torrent is released.']
]);

/** Why automation is not grabbing, one short sentence per `pausedReasons` code (P6.M8). */
const AUTOMATION_PAUSED_REASONS = new Map([
    ['disabled', 'Automation is turned off.'],
    ['budget_grabs', 'Today\'s grab budget is used up.'],
    ['too_many_open_imports', 'Too many downloads are still being imported.'],
    ['free_space_floor', 'Free space in the library is below the configured floor.'],
    ['client_unreachable', 'The download client cannot be reached.'],
    ['acquisition_not_ready', 'Indexers or the download client are not ready.'],
    ['breaker_open', 'Every indexer is paused by its circuit breaker after repeated failures.']
]);

/**
 * The queue's automation line for administrators: null when automation runs, a quiet `off` when the master switch
 * is the only reason, and otherwise every reason in words, each once.
 */
export const automationPausedText = (pausedReasons: string[] | null | undefined): { quiet: boolean; text: string } | null => {
    if (!pausedReasons?.length) return null;
    if (pausedReasons.every(reason => reason === 'disabled')) return { quiet: true, text: 'Automation is off.' };
    const sentences = pausedReasons.map(reason => AUTOMATION_PAUSED_REASONS.get(reason) ?? 'Another safeguard is holding it.');
    return { quiet: false, text: 'Automation paused: ' + Array.from(new Set(sentences)).join(' ') };
};

/** The queue's automation card on the computer: whether it runs, and every reason it does not, each once; `floor` is the free space it keeps, in words. */
export const automationCard = (enabled: boolean, pausedReasons: string[], floor?: string): { title: string; text: string } => {
    const reasons = pausedReasons.filter(reason => reason !== 'disabled').map(reason => (reason === 'free_space_floor' && floor ?
        `Free space is under your ${floor} limit.` : AUTOMATION_PAUSED_REASONS.get(reason) ?? 'Another safeguard is holding it.'));
    if (!enabled) return { title: 'Automation is off', text: ['Nothing downloads by itself.', ...new Set(reasons)].join(' ') };
    if (reasons.length) return { title: 'Automation is paused', text: [...new Set(reasons)].join(' ') };
    return { title: 'Automation is on', text: 'Missing episodes and better versions download by themselves.' };
};

/** Refusals of Remove and Retry, by ProblemDetails `type`. */
const ACTION_ERRORS = new Map([
    ['not_in_queue', 'It has already left the queue.'],
    ['seed_release_in_progress', 'The seeding copy is being released. Try again shortly.'],
    ['client_unreachable', 'The download client cannot be reached. Nothing was changed.'],
    ['torrent_not_owned', 'JellyfinMod did not add this torrent, so it was not removed from the client.'],
    ['seeding_path_inside_library', 'The seeding copy is inside a library folder, so it was not removed.'],
    ['client_missing', 'The download client is no longer configured.'],
    ['import_open', 'An import for this download is already running.'],
    ['import_not_retryable', 'Only a blocked or failed import can be retried.'],
    ['grab_missing', 'The original grab no longer exists.'],
    ['grab_not_cancellable', 'It was already sent to the download client.'],
    ['queue_admin_only', 'Only an administrator can change the queue.']
]);

/** The sentence for an import or seed-release reason code; the server's own sentence wins when it sent one. */
export const reasonMessage = (reason: string | null | undefined, serverMessage?: string | null): string | null => {
    if (serverMessage) return serverMessage;
    if (!reason) return null;
    return IMPORT_REASONS.get(reason) ?? SEED_REASONS.get(reason) ?? 'Something needs attention.';
};

export const actionErrorMessage = (error: unknown, fallback: string): string => {
    const data = (error as { response?: { data?: { type?: unknown; title?: unknown } } })?.response?.data;
    const type = typeof data?.type === 'string' ? data.type : '';
    return ACTION_ERRORS.get(type) ?? (typeof data?.title === 'string' ? data.title : fallback);
};

/** Rows whose import has not finished; Retry is offered only for blocked and failed ones. */
export const isRetryable = (state: QueueState) => state === 'blocked' || state === 'failed';

/** Active transfers first, then imports needing attention, then seeding copies (stable within a group). */
const STATE_ORDER: Record<QueueState, number> = {
    downloading: 0, stalled: 0, unknown: 0, queued: 1, identifying: 2, linking: 2, scanning: 2,
    blocked: 3, failed: 3, seeding: 4
};

export const sortQueueRows = (rows: QueueRow[]): QueueRow[] => rows
    .map((row, index) => ({ row, index }))
    .sort((a, b) => (STATE_ORDER[a.row.state] ?? 5) - (STATE_ORDER[b.row.state] ?? 5)
        || Date.parse(a.row.createdAt) - Date.parse(b.row.createdAt) || a.index - b.index)
    .map(item => item.row);

/** Truncates rather than rounds, so 99.6 % never reads as finished. */
export const progressPercent = (progress: number | null | undefined): number | null => {
    if (progress === null || progress === undefined || !Number.isFinite(progress)) return null;
    return Math.floor(Math.min(1, Math.max(0, progress)) * 100);
};

export const formatBytes = (bytes: number | null | undefined): string | null => {
    if (bytes === null || bytes === undefined) return null;
    if (bytes >= 1e12) return (bytes / 1e12).toFixed(2) + ' TB';
    if (bytes >= 1e9) return (bytes / 1e9).toFixed(1) + ' GB';
    if (bytes >= 1e6) return Math.round(bytes / 1e6) + ' MB';
    if (bytes >= 1e3) return Math.round(bytes / 1e3) + ' kB';
    return bytes + ' B';
};

export const formatRate = (bytesPerSecond: number | null | undefined): string | null => {
    const size = formatBytes(bytesPerSecond);
    return size === null ? null : size + '/s';
};

export const formatDuration = (seconds: number | null | undefined): string | null => {
    if (seconds === null || seconds === undefined || seconds < 0) return null;
    if (seconds < 60) return Math.ceil(seconds) + ' s';
    const minutes = Math.round(seconds / 60);
    if (minutes < 60) return minutes + ' min';
    const hours = Math.floor(minutes / 60);
    if (hours < 48) return hours + ' h' + (minutes % 60 ? ' ' + (minutes % 60) + ' min' : '');
    return Math.round(hours / 24) + ' d';
};

/**
 * Age of an observation, measured against the server's own `generatedAt` so a skewed client clock cannot make a
 * stale row look fresh (UX §14).
 */
export const updatedAgo = (observedAt: string | null, generatedAt: string): string | null => {
    if (!observedAt) return null;
    const seconds = Math.max(0, Math.round((Date.parse(generatedAt) - Date.parse(observedAt)) / 1000));
    if (!Number.isFinite(seconds)) return null;
    return 'Updated ' + (formatDuration(seconds) ?? '0 s') + ' ago';
};

export const episodeCode = (seasonNumber: number, episodeNumber: number) =>
    'S' + String(seasonNumber).padStart(2, '0') + 'E' + String(episodeNumber).padStart(2, '0');

/** The parsed primary line: the entry title, and for an episode its code and name, for a pack its label. */
export const queueRowTitle = (row: QueueRow): string => {
    let title = row.releaseTitle;
    if (row.entry) title = row.entry.year ? row.entry.title + ' (' + row.entry.year + ')' : row.entry.title;
    // One row for a whole pack: `Season 1 pack · 4 episodes` (season and series packs, 2026-10-08).
    if (row.pack) return title + ' · ' + row.pack.label;
    if (!row.episode) return title;
    return title + ' · ' + episodeCode(row.episode.seasonNumber, row.episode.episodeNumber)
        + (row.episode.title ? ' · ' + row.episode.title : '');
};

const PACK_PROBLEM_STATES = new Set(['blocked', 'failed']);

/** A blocked or failed import of a pack's episode, or one the pack skipped because it holds no file for it. */
export const packProblem = (importState: string | null, reason: string | null) => !!importState
    && (PACK_PROBLEM_STATES.has(importState) || (importState === 'cancelled' && reason === 'pack_episode_missing'));

/**
 * A pack row's episodes that need attention while the torrent's own row reads otherwise: `S01E03: The pack holds no file
 * for this episode.` One sentence per episode, none when every episode is fine.
 */
export const packEpisodeProblems = (row: QueueRow): string[] => (row.pack?.episodes ?? [])
    .filter(episode => packProblem(episode.importState, episode.reason))
    .map(episode => episodeCode(episode.seasonNumber, episode.episodeNumber) + ': ' + (reasonMessage(episode.reason) ?? 'Something needs attention.'));

const WAIT_WORDS: Record<SeedWaitReason, string> = {
    complete: 'the download to finish',
    ratio: 'the ratio goal',
    time: 'the seeding time goal'
};

const joinWords = (words: string[]) => {
    if (words.length < 2) return words.join('');
    return words.slice(0, -1).join(', ') + ' and ' + words[words.length - 1];
};

/** A seeding copy's ratio and time, each against its goal. */
const seedingFigures = (seeding: QueueSeeding): string | null => {
    const parts: string[] = [];
    if (seeding.ratio !== null) {
        parts.push('ratio ' + seeding.ratio.toFixed(2) + (seeding.goalRatio !== null ? ' of ' + seeding.goalRatio.toFixed(2) : ''));
    }
    const seeded = formatDuration(seeding.seedingSeconds);
    if (seeded) {
        const goal = formatDuration(seeding.goalSeconds);
        parts.push('seeded ' + seeded + (goal ? ' of ' + goal : ''));
    }
    return parts.length ? parts.join(' · ') : null;
};

/**
 * A seeding copy in words (P4.FU28): its figures (`ratio 0.19 of 1.00 · seeded 4 d of 7 d`, lower-case, as they follow the state
 * word) and one line each for what the release waits for and why it is kept. Goal-unmet is no reason of its own: the waiting
 * line says it.
 */
export const seedingFacts = (seeding: QueueSeeding): { figures: string | null; lines: string[] } => {
    const lines: string[] = [];
    if (seeding.state === 'removing') {
        lines.push('Releasing the seeding copy');
    } else if (seeding.waitingFor.length > 0) {
        const words = joinWords(seeding.waitingFor.map(reason => WAIT_WORDS[reason] ?? reason));
        lines.push('Waiting for ' + words);
    } else if (seeding.goalMetAt) {
        lines.push('Goal met');
    }
    if (seeding.state === 'blocked' && seeding.reason !== 'seed_goal_unmet') {
        const why = reasonMessage(seeding.reason);
        if (why) lines.push(why);
    } else if (!seeding.releaseEnabled && seeding.state !== 'removing' && seeding.waitingFor.length === 0) {
        lines.push(reasonMessage('seed_release_disabled') ?? '');
    }
    return { figures: seedingFigures(seeding), lines };
};

/**
 * A download's look wherever it shows (P4.FU1, 2026-10-12; the ring family P4.FU6, user-approved 2026-10-13): the disc's glyph
 * and arc (`kind`, `percent` 0..100, null for none), the meta line's words (`text`) and the disc's tooltip (`tooltip`); `stale`
 * is a client that could not be read, kept at its last value and dimmed.
 */
export interface DownloadProgress {
    kind: 'queued' | 'downloading' | 'stalled' | 'importing' | 'failed';
    percent: number | null;
    /** The meta line: `42% · 12 min left`, `Stalled · 42%`, `Queued`, `Importing…`, `Failed · reason` (no "Downloading" word: the figure alone says it). */
    text: string;
    /** Every disc's tooltip, the only figure on a card: `Downloading · 42% · 12 min left · 3 MB/s`. */
    tooltip: string;
    stale: boolean;
    /**
     * Another version of a title that already plays (D12, user-approved 2026-10-28): the downloading ring draws the picker's +
     * instead of its arrow, still; the other states keep their glyphs.
     */
    plus?: boolean;
}

/** The ring family's kinds beyond a download's (P4.FU28): a seeding copy (the up arrow, its arc how far to release) and its release. */
export type MarkKind = DownloadProgress['kind'] | 'seeding' | 'releasing';

/** What a disc draws: a download's look, or a seeding copy's (`seedProgress`). */
export interface MarkProgress extends Omit<DownloadProgress, 'kind'> {
    kind: MarkKind;
}

/** `12 min left`, `1 h 05 min left`. */
export const etaText = (seconds: number) => {
    const minutes = Math.max(1, Math.round(seconds / 60));
    if (minutes < 60) return minutes + ' min left';
    return Math.floor(minutes / 60) + ' h ' + String(minutes % 60).padStart(2, '0') + ' min left';
};

const IMPORTING_STATES = new Set<QueueState>(['identifying', 'linking', 'scanning']);

/** The words of one download, for the meta line and the tooltip. `rate` (bytes per second) only while it downloads. */
export const describeDownload = (kind: DownloadProgress['kind'], percent: number | null, stale: boolean,
    detail: { eta?: number | null; rate?: number | null; reason?: string } = {}): DownloadProgress => {
    const eta = detail.eta ? etaText(detail.eta) : null;
    let text: string;
    let tooltip: string;
    if (kind === 'downloading') {
        text = [percent + '%', eta].filter(Boolean).join(' · ');
        tooltip = ['Downloading', percent + '%', eta, detail.rate ? formatRate(detail.rate) : null].filter(Boolean).join(' · ');
    } else if (kind === 'stalled') {
        text = 'Stalled · ' + percent + '%';
        tooltip = 'Stalled at ' + percent + '%';
    } else if (kind === 'importing') {
        text = 'Importing…';
        tooltip = 'Importing…';
    } else if (kind === 'failed') {
        text = 'Failed · ' + (detail.reason ?? 'see the download queue');
        tooltip = text;
    } else {
        // The client's own queue position is not in the queue answer, so no "2 ahead" (P4.FU6).
        text = 'Queued';
        tooltip = 'Queued';
    }
    return { kind, percent: kind === 'queued' ? null : percent, text, tooltip: tooltip + (stale ? ' · last known' : ''), stale };
};

/**
 * One queue row as a download: queued, downloading, stalled, importing, failed or blocked. A client that cannot be read
 * (`unknown`) shows `last`, the last row it could be read for, or else the row's own last value, dimmed.
 */
export const downloadProgress = (row: QueueRow | null, last: QueueRow | null = null): DownloadProgress => {
    const stale = row?.state === 'unknown';
    const shown = stale ? last ?? row : row;
    const percent = progressPercent(shown?.progress);
    if (!shown || shown.state === 'queued' || percent === null) return describeDownload('queued', null, stale);
    if (IMPORTING_STATES.has(shown.state)) return describeDownload('importing', 100, stale);
    if (shown.state === 'stalled') return describeDownload('stalled', percent, stale);
    if (shown.state === 'failed' || shown.state === 'blocked') {
        return describeDownload('failed', percent, stale, { reason: shown.message ?? shown.reason ?? undefined });
    }
    return describeDownload('downloading', percent, stale, { eta: shown.etaSeconds, rate: stale ? null : shown.downloadRateBytes });
};

/**
 * A seeding copy as a disc (P4.FU28, user-approved 2026-10-26): the arc is how far it is from release, by the slower of its goals
 * (the copy is released only when every goal is met: ratio 0.19 of 1.00 and 4 d of 7 d is 19 %), full once the goals are met;
 * releasing turns importing's segment. No figure without the plugin's seeding block.
 */
export const seedProgress = (seeding: QueueSeeding | null): MarkProgress => {
    const figures = seeding ? seedingFacts(seeding).figures : null;
    const tooltip = 'Seeding' + (figures ? ' · ' + figures : '');
    if (seeding?.state === 'removing') return { kind: 'releasing', percent: null, text: 'Releasing', tooltip, stale: false };
    let percent = 0;
    if (seeding?.goalMetAt || (seeding && seeding.waitingFor.length === 0)) {
        percent = 100;
    } else if (seeding) {
        const shares = [[seeding.ratio, seeding.goalRatio], [seeding.seedingSeconds, seeding.goalSeconds]]
            .filter(([, goal]) => goal !== null && goal > 0).map(([value, goal]) => (value ?? 0) / (goal as number));
        percent = shares.length ? Math.floor(Math.min(1, Math.max(0, Math.min(...shares))) * 100) : 0;
    }
    return { kind: 'seeding', percent, text: 'Seeding', tooltip, stale: false };
};

/**
 * A download that brings a title which already plays another version (the upgrade status, D12): a movie's or an episode's Add
 * or Replace, or an `add` / `replace` pack's episode that held a file (a pack's whole row only when it held every one).
 */
export const isNewVersion = (row: QueueRow): boolean => {
    if (row.newVersion !== undefined) return row.newVersion;
    if (row.pack) return row.pack.mode !== 'fill' && row.pack.episodes.length > 0 && row.pack.episodes.every(episode => !!episode.held);
    return row.intent === 'addVersion';
};

/** The row's Replace removes what the title holds once the new file is in the library. */
/**
 * The one season a season pack's claimed episodes are in, read from the episodes (not from the label, which is the server's text
 * for display); undefined for a series pack, or when the episodes are not yet listed or span seasons.
 */
export const packSeason = (row: QueueRow): number | undefined => {
    const seasons = new Set((row.pack?.episodes ?? []).map(episode => episode.seasonNumber));
    return row.pack?.scope === 'season' && seasons.size === 1 ? [...seasons][0] : undefined;
};

export const isReplace = (row: QueueRow) => (row.pack?.mode ?? row.mode) === 'replace';

/**
 * The files a Replace removes, in words (D11, user 2026-10-28: "use profile and I don't think you need `the`"): `1080p`, two
 * `1080p, 720p`, three or more (or two of one quality) `3 files`; `the current file` when the plugin did not name them. `labelOf`
 * gives the page's own label of a file by its binding (the Video list's), else the plugin's from the file name.
 */
export const replacedWords = (row: QueueRow, labelOf?: (bindingId: string) => string | null | undefined) => {
    const labels = (row.replaces ?? []).map(target => labelOf?.(target.bindingId) ?? target.label);
    const named = labels.every(Boolean) && new Set(labels).size === labels.length;
    if (labels.length === 1 && named) return { words: labels[0] as string, many: false };
    if (labels.length === 2 && named) return { words: labels.join(', '), many: true };
    if (labels.length >= 2) return { words: labels.length + ' files', many: true };
    return { words: 'the current file', many: false };
};

/** A new version's muted flag (D11): `replaces 1080p` or `another version`. */
export const versionFlag = (row: QueueRow, labelOf?: (bindingId: string) => string | null | undefined) =>
    (isReplace(row) ? 'replaces ' + replacedWords(row, labelOf).words : 'another version');

/**
 * A download's look for a new version (D12): while it downloads the ring draws the + and the tooltip leads with "New version";
 * a Replace adds a second line, `Replaces 1080p`. Every other state keeps its look.
 */
export const asNewVersion = <T extends DownloadProgress>(progress: T, rows: QueueRow[]): T => {
    if (!rows.length || !rows.every(isNewVersion)) return progress;
    const downloading = progress.kind === 'downloading';
    let tooltip = downloading ? progress.tooltip.replace(/^Downloading/, 'New version') : progress.tooltip;
    if (rows.length === 1 && isReplace(rows[0])) tooltip += '\nReplaces ' + replacedWords(rows[0]).words;
    return { ...progress, plus: downloading, tooltip };
};

/** Something is on its way for the title: a card shows its bar and disc. Failed, blocked and seeding rows are not. */
export const isUnderWay = (row: QueueRow) => row.state !== 'failed' && row.state !== 'blocked' && row.state !== 'seeding';

/**
 * Several downloads as one (a series or a season with episodes on their way): the mean of their percentages, the longest
 * time left, the rate of the torrents downloading (a pack once), and the liveliest kind (downloading, then importing, stalled,
 * queued).
 */
export const aggregateProgress = (rows: QueueRow[]): DownloadProgress | null => {
    if (rows.length === 0) return null;
    if (rows.length === 1) return downloadProgress(rows[0]);
    const parts = rows.map(row => downloadProgress(row));
    const percent = Math.floor(parts.reduce((sum, part) => sum + (part.percent ?? 0), 0) / parts.length);
    const kind = (['downloading', 'importing', 'stalled', 'queued'] as const).find(name => parts.some(part => part.kind === name)) ?? 'queued';
    const downloading = rows.filter(row => row.state === 'downloading');
    const eta = Math.max(0, ...downloading.map(row => row.etaSeconds ?? 0));
    const rates = new Map(downloading.map(row => [row.id, row.downloadRateBytes ?? 0]));
    const rate = Array.from(rates.values()).reduce((sum, value) => sum + value, 0);
    return describeDownload(kind, percent, parts.every(part => part.stale), { eta, rate });
};

/**
 * A batch of episodes on their way, as one figure (a season's or series' header, P4.FU21): `done` of `total` episodes that had
 * no file, and `versions` episodes that already play and get a new version (D12).
 */
export interface BatchProgress extends DownloadProgress {
    done: number;
    total: number;
    versions: number;
    /** Each episode counted, by season and number, with how far it is (0..1; one in the library or importing is whole): the card ring's segments (ds.t16). */
    segments: { season: number; fill: number }[];
}

/**
 * One episode of a batch: its season and number, its own view (`packEpisodeView` for a pack) and the queue row it comes from
 * (the torrent).
 */
export interface BatchEpisode {
    season: number;
    number: number;
    view: QueueRow;
    row: QueueRow;
}

const seasonWord = (season: number) => (season === 0 ? 'Specials' : 'Season ' + season);

/**
 * A season's or series' episodes as one download (P4.FU21, user 2026-10-22 and 2026-10-24): `total` counts every episode the
 * queue has a row for (on its way, importing, or in the library by a row still listed; a pack once per episode), `done` those in
 * the library; a failed or blocked episode is left out. The percent is the bytes downloaded over the bytes expected when every
 * size is known (a done or importing episode is all of its bytes), else the plain mean of the percentages, as the cards'; the
 * time left is the longest of the torrents downloading; the kind the liveliest. The tooltip adds the breakdown: by state for a
 * season (`2 done, 4 downloading, 2 queued`), by season for a series (`Season 1: 3 of 8 · Season 2: 2 of 8`). Null when nothing
 * is on its way.
 */
export const batchProgress = (episodes: BatchEpisode[], bySeason = false): BatchProgress | null => {
    // A torrent that is finished (its row seeding) is history, not part of what is on its way (D12: "3 of 4 episodes" counted an
    // earlier pack's seeding row).
    const counted = episodes.filter(({ view, row }) => view.state !== 'failed' && view.state !== 'blocked' && row.state !== 'seeding');
    const moving = counted.filter(({ view }) => view.state !== 'seeding');
    if (moving.length === 0) return null;
    const parts = moving.map(({ view }) => downloadProgress(view));
    // An episode that already plays counts as a new version, never as one of "N of M episodes" (D12).
    const firsts = counted.filter(({ view }) => !isNewVersion(view));
    const versions = counted.filter(({ view }) => isNewVersion(view));
    const done = firsts.filter(({ view }) => view.state === 'seeding').length;
    const kind = (['downloading', 'importing', 'stalled', 'queued'] as const).find(name => parts.some(part => part.kind === name)) ?? 'queued';
    const size = (view: QueueRow) => view.sizeBytes ?? 0;
    const got = (view: QueueRow) => {
        if (view.state === 'seeding' || IMPORTING_STATES.has(view.state)) return size(view);
        return view.downloadedBytes ?? size(view) * (view.progress ?? 0);
    };
    const percent = counted.every(({ view }) => size(view) > 0) ?
        Math.floor(100 * counted.reduce((sum, { view }) => sum + got(view), 0) / counted.reduce((sum, { view }) => sum + size(view), 0)) :
        Math.floor(((counted.length - moving.length) * 100 + parts.reduce((sum, part) => sum + (part.percent ?? 0), 0)) / counted.length);
    const torrents = new Map(moving.filter(({ row }) => row.state === 'downloading').map(({ row }) => [row.id, row]));
    const eta = Math.max(0, ...Array.from(torrents.values(), row => row.etaSeconds ?? 0));
    const rate = Array.from(torrents.values()).reduce((sum, row) => sum + (row.downloadRateBytes ?? 0), 0);
    const base = describeDownload(kind, Math.min(100, Math.max(0, percent)), parts.every(part => part.stale), { eta, rate });
    let breakdown: string;
    if (bySeason) {
        const seasons = Array.from(new Set(counted.map(episode => episode.season))).sort((a, b) => a - b);
        breakdown = seasons.map(season => {
            const own = counted.filter(episode => episode.season === season);
            return seasonWord(season) + ': ' + own.filter(({ view }) => view.state === 'seeding').length + ' of ' + own.length;
        }).join(' · ');
    } else {
        const counts = [[counted.length - moving.length, 'done'] as const, ...(['downloading', 'importing', 'stalled', 'queued'] as const)
            .map(name => [parts.filter(part => part.kind === name).length, name] as const)].filter(([count]) => count > 0);
        const word = counted.length === 1 ? ' episode' : ' episodes';
        breakdown = counts.length > 1 ? counts.map(([count, name]) => count + ' ' + name).join(', ') : counted.length + word;
    }
    // The tooltip names each new version: `S01E02: another version`, `S01E02: replaces 1080p`.
    const named = versions.map(({ season, number, view }) => '\n' + episodeCode(season, number) + ': ' + versionFlag(view)).join('');
    const plus = base.kind === 'downloading' && firsts.length === 0;
    const segments = [...counted].sort((a, b) => a.season - b.season || a.number - b.number)
        .map(({ season, view }) => ({ season, fill: view.state === 'seeding' || IMPORTING_STATES.has(view.state) ? 1 : view.progress ?? 0 }));
    return { ...base, plus, tooltip: (plus ? base.tooltip.replace(/^Downloading/, 'New version') : base.tooltip) + ' · ' + breakdown + named,
        done, total: firsts.length, versions: versions.length, segments };
};
