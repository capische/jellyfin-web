/* eslint-disable compat/compat -- the TV layout only: webOS 6 is Chromium 79, which has all of Resource Timing. */
import layoutManager from 'components/layoutManager';
import { ServerConnections } from 'lib/jellyfin-apiclient';

/**
 * Diagnostic (ip.9, the user 2026-12-19: "Add time logs to analyze where it sticks"), to be removed once the cause of the slow
 * openings on the TV is found. A TV has no console to read, so when a title page, or Home as the app starts, takes more than 1.5 s
 * to stand, one short text with its times goes to the server's log folder, through Jellyfin's own client log (a server that has it
 * switched off refuses it, and nothing is said). TV layout only; nothing runs except while a page opens, and then one small look
 * at the page every 50 ms, which is also what finds the main thread's stalls.
 */

const SLOW_MS = 1500;
/** The first openings after the app's start are told whatever they took: the longest stall of all was the first one's. */
const FIRST_OPENINGS = 2;
/** An opening that still misses a part after this is closed with what it has: a title may have no picture at all. */
const LIMIT_MS = 15_000;
const LOOK_MS = 50;
const STALL_MS = 200;
/** A press this long before the page's view came is the one that opened it. */
const PRESS_MS = 10_000;
const ROW_MS = 1000;
const REQUESTS = 10;
/** The scripts named under each stall, the longest first. */
const SCRIPTS = 3;
const TITLE_PAGE = 'title page ';

/** A long animation frame (Chromium 123 and later), which names the scripts that held it; not in TypeScript's own types yet. */
interface LongFrame extends PerformanceEntry {
    /** When its drawing began, and in that the style and the layout; 0 when it drew nothing. */
    renderStart: number; styleAndLayoutStart: number;
    scripts: (PerformanceEntry & { invoker: string; sourceURL: string; sourceFunctionName: string; sourceCharPosition: number; forcedStyleAndLayoutDuration: number })[];
}
const LONG_FRAME = 'long-animation-frame';

type Look = (view: HTMLElement) => boolean;
interface Opening {
    what: string;
    start: number;
    parts: Record<string, Look>;
    view?: HTMLElement;
    marks: Map<string, number>;
    /** The time spent in each named step (`openingStep`), and how often it ran. */
    steps: Map<string, [ms: number, runs: number]>;
    /** Told even when it was fast. */
    told: boolean;
    stalls: [at: number, length: number][];
    /** What opened it, and whether its item was read ahead (undefined: a page with no first frame). */
    by: string;
    kept?: boolean;
    /** How long its page took to build before the press; undefined when it was not built. */
    ahead?: number;
    frames: LongFrame[];
    observer?: PerformanceObserver;
    last: number;
    timer: ReturnType<typeof setInterval>;
}

const has = (selector: string): Look => view => !!view.querySelector(selector);
// The head's picture. A page without a hero (an episode's) has its first card's.
const pictureLoaded: Look = view => !!view.querySelector('.jfmod-heroIn, .jfmod-hero.jfmod-heroPlain')
    || !view.querySelector('.jfmod-hero') && Array.from(view.querySelectorAll<HTMLImageElement>('.post img')).some(image => image.complete && image.naturalWidth > 0);
// The page is laid out unseen, behind its placeholder, until it is ready (`TitlePage.tsx`).
const titleDrawn: Look = view => {
    const name = view.querySelector('.jfmod-dsTitleHost .itemName');
    return !!name?.textContent && !name.closest('[style*="opacity: 0"]');
};
const TITLE_DRAWN = 'title drawn';
/** A movie's or a series' first frame (`titleFirst.tsx`, ip.12), which stands before the page itself. */
export const FIRST_TEXT = 'first frame, title and text';
export const FIRST_PICTURE = 'first frame, picture';
/** The steps of the press itself, before that frame can be painted. */
export const PRESS_DRAWS = 'press: first frame begun';
export const FIRST_BUILT = 'press: first frame built and laid out';
/** The page has all its parts (ip.23: from the press on it is one page, and the last of them come in its place). */
export const PAGE_WHOLE = 'page whole';
const EPISODES_DRAWN = 'episodes row drawn';
const PICTURE = 'first picture loaded';
const TITLE: Record<string, Look> = {
    [TITLE_DRAWN]: titleDrawn,
    [EPISODES_DRAWN]: has('[data-ds-section="episodes"]:not(.jfmod-epLoading) .erail .cell'),
    [PICTURE]: pictureLoaded
};
const LOGO_GONE = 'start logo gone';
const HOME: Record<string, Look> = {
    [TITLE_DRAWN]: has('#jfmod-homeHero-title'),
    'first row drawn': has('.sections .card, .sections .cell:not(.jfmod-loadingCell)'),
    [PICTURE]: pictureLoaded,
    [LOGO_GONE]: () => !document.getElementById('jfmodStart')
};
/** Every part is there. A page with no episodes row under way a second after its title stands has none to wait for. */
const complete = ({ parts, marks, view }: Opening, now: number) => Object.keys(parts).every(part => marks.has(part)
    || (part === EPISODES_DRAWN && now - (marks.get(TITLE_DRAWN) ?? now) > ROW_MS && !view?.querySelector('.jfmod-epLoading')));

let current: Opening | undefined;
let openings = 0;
let pressed = 0;
let pressedBack = false;

/** The page's script memory, which Chromium alone tells. */
const memory = () => {
    const { memory: heap } = performance as Performance & { memory?: { usedJSHeapSize: number; jsHeapSizeLimit: number } };
    return heap ? `script memory ${Math.round(heap.usedJSHeapSize / 1e6)} of ${Math.round(heap.jsHeapSizeLimit / 1e6)} MB` : 'script memory unknown';
};

/** What a layout goes over: an opening after playback cost five times as much in forced layouts (2026-12-26). */
export const pageState = () => `${document.getElementsByTagName('*').length} elements, ${document.querySelectorAll('.page').length} pages, `
    + `${document.querySelectorAll('video').length} videos, ${document.styleSheets.length} style sheets, fonts ${document.fonts.status}`;

const row = (cells: (string | number)[]) => cells.map(cell => String(cell).padStart(7)).join('');

/** The requests of this opening, slowest first: what each waited for, and its path, without host, query or token. */
const requestLines = (start: number, end: number) => {
    const entries = (performance.getEntriesByType('resource') as PerformanceResourceTiming[])
        .filter(entry => entry.startTime >= start - 1 && entry.startTime <= end);
    const slowest = [...entries].sort((a, b) => b.duration - a.duration).slice(0, REQUESTS).map(entry => {
        // Served from the browser's own cache, or by another host: the browser tells no phases.
        const phases = entry.requestStart ?
            [entry.requestStart - entry.startTime, entry.responseStart - entry.requestStart, entry.responseEnd - entry.responseStart].map(Math.round) : ['-', '-', '-'];
        return row([Math.round(entry.startTime - start), ...phases, Math.round(entry.duration)]) + '  ' + new URL(entry.name).pathname;
    });
    return [`Slowest of ${entries.length} requests (${entries.find(entry => entry.nextHopProtocol)?.nextHopProtocol ?? 'cached'})`,
        row(['start', 'queued', 'wait', 'load', 'total']), ...slowest];
};

/**
 * What each long frame in a stall went on (ip.30): in scripts, in style, layout and paint, and the rest, in which the main thread waited (for
 * the drawing of the frame before, say, which the graphics chip does).
 */
const frameLines = (frames: LongFrame[], start: number, at: number, length: number) => frames
    .filter(frame => frame.startTime < at + length && frame.startTime + frame.duration > at)
    .map(({ startTime, duration, styleAndLayoutStart, scripts }) => {
        const script = scripts.reduce((sum, { duration: ms }) => sum + ms, 0);
        const drawn = styleAndLayoutStart ? startTime + duration - styleAndLayoutStart : 0;
        return row([Math.round(startTime - start), Math.round(duration)])
            + `  frame: scripts ${Math.round(script)}, style, layout and paint ${Math.round(drawn)}, other ${Math.round(Math.max(0, duration - script - drawn))}`;
    });

/** The scripts that held the main thread longest during a stall: when, how long, forced layout, and where they are in the bundle. */
const scriptLines = (frames: LongFrame[], start: number, at: number, length: number) => frames.flatMap(frame => frame.scripts)
    .filter(script => script.startTime < at + length && script.startTime + script.duration > at)
    .sort((a, b) => b.duration - a.duration).slice(0, SCRIPTS)
    .map(script => row([Math.round(script.startTime - start), Math.round(script.duration), Math.round(script.forcedStyleAndLayoutDuration)])
        + `  ${script.invoker.split('?')[0]} ${script.sourceFunctionName || '(anonymous)'} ${script.sourceURL.split('?')[0].split('/').pop()}:${script.sourceCharPosition}`);

/** The main item's own read (`/Users/{id}/Items/{id}` or `/Items/{id}`) on a title page. */
const itemAnswered = (opening: Opening) => {
    const id = /[0-9a-f]{32}$/.exec(opening.what)?.[0];
    const entry = id && (performance.getEntriesByType('resource') as PerformanceResourceTiming[])
        .find(({ name, startTime }) => startTime >= opening.start - 1 && new URL(name).pathname.endsWith('/Items/' + id));
    return entry ? entry.responseEnd : undefined;
};

/** 0: built, with no controls to time it by (a title with no file). */
const builtIn = (ms?: number) => {
    if (ms === undefined) return 'no';
    return ms ? `in ${Math.round(ms)} ms` : 'yes';
};

const finish = (why?: string) => {
    const opening = current;
    if (!opening) return;
    current = undefined;
    clearInterval(opening.timer);
    opening.frames.push(...(opening.observer?.takeRecords() ?? []) as LongFrame[]);
    opening.observer?.disconnect();
    // The app did not start at Home (the sign-in page, a title's own address).
    if (opening.parts === HOME && !opening.view) return;
    const { start, marks } = opening;
    const now = performance.now();
    // A page left, or given up on, before its title stood took at least until now.
    const end = marks.has(TITLE_DRAWN) ? Math.max(...marks.values()) : now;
    const client = ServerConnections.currentApiClient();
    if (!opening.told && end - start <= SLOW_MS || !client) return;
    const item = itemAnswered(opening);
    if (item) marks.set('item answered', item);
    const from = opening.parts === HOME ? 'the app\'s start' : 'the press';
    const note = why ? ` (${why})` : '';
    const chromium = /Chrom\w+\/(\d+)/.exec(navigator.userAgent)?.[1] ?? '?';
    const stalls = opening.stalls.filter(([at]) => at < end);
    const kept = opening.kept ? 'yes' : 'no';
    const readAhead = opening.kept === undefined ? '' : `, read ahead: ${kept}, built ahead: ${builtIn(opening.ahead)}`;
    const firstFrame = [FIRST_TEXT, FIRST_PICTURE].filter(part => marks.has(part)).map(part => `${Math.round(marks.get(part)! - start)} ms to the ${part}`);
    const text = [
        `JellyfinMod ${end - start > SLOW_MS ? 'slow ' : ''}opening (TV diagnostic): ${opening.what}`,
        `${new Date().toISOString()}, ${window.innerWidth}x${window.innerHeight}, Chromium ${chromium}`,
        `${Math.round(end - start)} ms from ${from} to the last part${note}`,
        `opened by ${opening.by}${readAhead}, ${Math.round(start / 1000)} s after the app's start, ${memory()}`,
        pageState(),
        ...firstFrame,
        ...[...marks].sort((a, b) => a[1] - b[1]).map(([part, at]) => row([Math.round(at - start)]) + '  ' + part),
        ...Object.keys(opening.parts).filter(part => !marks.has(part)).map(part => row(['-']) + '  ' + part),
        ...(opening.steps.size ? ['Steps that measure the page (ms, times)'] : []),
        ...[...opening.steps].map(([name, [ms, runs]]) => row([Math.round(ms), runs]) + '  ' + name),
        `Main thread stalls over ${STALL_MS} ms${opening.observer ? ', each with its longest scripts (start, length, forced layout)' : ''}`,
        ...(stalls.length ? stalls.flatMap(([at, length]) => [row([Math.round(at - start)]) + `  for ${Math.round(length)} ms`,
            ...frameLines(opening.frames, start, at, length), ...scriptLines(opening.frames, start, at, length)]) : ['   none']),
        ...requestLines(start, end)
    ].join('\n');
    client.ajax({ type: 'POST', url: client.getUrl('ClientLog/Document'), data: text, contentType: 'text/plain' }).catch(() => undefined);
};

/** Stamped once the frame with it has been painted, so the painting counts too. */
const mark = (opening: Opening, part: string) => {
    requestAnimationFrame(() => setTimeout(() => {
        if (!opening.marks.has(part)) opening.marks.set(part, performance.now());
    }));
};

/** A part painted outside the page's view, told by the code that painted it for the title `id`; nothing while another title opens. */
export const openingMark = (part: string, id: string) => {
    if (current?.what === TITLE_PAGE + id && !current.marks.has(part)) current.marks.set(part, performance.now());
};

/** Runs a step that measures the page, adding its time to the title's opening: which of them held a stall (TV only). */
export const openingStep = <T>(name: string, run: () => T): T => {
    const opening = current;
    if (opening?.parts !== TITLE) return run();
    const start = performance.now();
    const result = run();
    const [ms, runs] = opening.steps.get(name) ?? [0, 0];
    opening.steps.set(name, [ms + performance.now() - start, runs + 1]);
    return result;
};

/** Whether the title's item was kept as its first frame opened (`titleFirst.tsx`). */
export const openingKept = (kept: boolean) => {
    if (current?.parts === TITLE) current.kept ??= kept;
};

/** How long the page was in building before the press, if it was. */
export const openingAhead = (ms?: number) => {
    if (current?.parts === TITLE) current.ahead ??= ms;
};

const look = () => {
    const opening = current;
    if (!opening) return;
    const now = performance.now();
    if (now - opening.last > LOOK_MS + STALL_MS) opening.stalls.push([opening.last, now - opening.last]);
    opening.last = now;
    const { view } = opening;
    if (view) for (const [part, found] of Object.entries(opening.parts)) if (!opening.marks.has(part) && found(view)) mark(opening, part);
    if (complete(opening, now)) finish();
    else if (now - opening.start > LIMIT_MS) finish('stopped waiting');
};

const watchFrames = (frames: LongFrame[]) => {
    if (!PerformanceObserver.supportedEntryTypes?.includes(LONG_FRAME)) return undefined;
    const observer = new PerformanceObserver(list => frames.push(...list.getEntries() as LongFrame[]));
    // Buffered for the app's start, whose first frames were over before this ran.
    observer.observe({ type: LONG_FRAME, buffered: true });
    return observer;
};

const begin = (what: string, by: string, start: number, parts: Opening['parts']) => {
    finish('left for another page');
    const frames: LongFrame[] = [];
    current = { what, by, start, parts, marks: new Map(), steps: new Map(), told: parts === TITLE && ++openings <= FIRST_OPENINGS, stalls: [], frames, observer: watchFrames(frames), last: start || performance.now(),
        timer: setInterval(look, LOOK_MS) };
};

/** A press on a card that opens this title's page: measured from the press (`titlePage.ts`). */
export const titlePressed = (id: string) => {
    if (layoutManager.tv) begin(TITLE_PAGE + id, 'a card', pressed, TITLE);
};

const viewComes = (view: HTMLElement) => {
    const title = view.id === 'itemDetailPage';
    // Home is measured only as the app starts; a title page opened by a card, since the press.
    const known = current && !current.view && current.parts === (title ? TITLE : HOME) && (title || view.classList.contains('homePage'));
    if (!known) {
        finish('left for another page');
        if (!title) return;
        // Opened another way (Home's More Info, an address, Back): since the press before it.
        const now = performance.now();
        const id = new URLSearchParams(window.location.hash.split('?')[1]).get('id');
        const recent = now - pressed < PRESS_MS;
        const press = pressedBack ? 'Back' : 'another press';
        begin(TITLE_PAGE + (id ?? 'of an entry'), recent ? press : 'an address', recent ? pressed : now, TITLE);
    }
    current!.view = view;
    mark(current!, 'view shown');
};

/** Called once as the app starts: Home's first drawing, from the moment the app was opened. */
export const watchOpenings = () => {
    if (!layoutManager.tv) return;
    const press = (event: Event) => {
        const { key } = event as KeyboardEvent;
        const back = key === 'GoBack' || key === 'Escape';
        if (!event.isTrusted || !(event.type === 'click' || key === 'Enter' || back)) return;
        pressed = event.timeStamp;
        pressedBack = back;
    };
    window.addEventListener('keydown', press, true);
    window.addEventListener('click', press, true);
    document.addEventListener('viewbeforeshow', event => viewComes(event.target as HTMLElement));
    // The browser keeps 250 requests unless told otherwise, and silently no more once it has them.
    performance.setResourceTimingBufferSize(1000);
    performance.addEventListener('resourcetimingbufferfull', () => performance.clearResourceTimings());
    begin('Home as the app starts', 'the app\'s start', 0, HOME);
    current!.marks.set('app script running', performance.now());
};
/* eslint-enable compat/compat */
