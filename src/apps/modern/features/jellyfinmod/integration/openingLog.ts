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
/** An opening that still misses a part after this is closed with what it has: a title may have no picture at all. */
const LIMIT_MS = 15_000;
const LOOK_MS = 50;
const STALL_MS = 200;
/** A press this long before the page's view came is the one that opened it. */
const PRESS_MS = 10_000;
const ROW_MS = 1000;
const REQUESTS = 10;
const TITLE_PAGE = 'title page ';

type Look = (view: HTMLElement) => boolean;
interface Opening {
    what: string;
    start: number;
    parts: Record<string, Look>;
    view?: HTMLElement;
    marks: Map<string, number>;
    stalls: [at: number, length: number][];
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
const EPISODES_DRAWN = 'episodes row drawn';
const PICTURE = 'first picture loaded';
const TITLE: Record<string, Look> = {
    [TITLE_DRAWN]: titleDrawn,
    [EPISODES_DRAWN]: has('[data-ds-section="episodes"]:not(.jfmod-epLoading) .erail .cell'),
    [PICTURE]: pictureLoaded
};
const HOME: Record<string, Look> = {
    [TITLE_DRAWN]: has('#jfmod-homeHero-title'),
    'first row drawn': has('.sections .card, .sections .cell:not(.jfmod-loadingCell)'),
    [PICTURE]: pictureLoaded
};
/** Every part is there. A page with no episodes row under way a second after its title stands has none to wait for. */
const complete = ({ parts, marks, view }: Opening, now: number) => Object.keys(parts).every(part => marks.has(part)
    || (part === EPISODES_DRAWN && now - (marks.get(TITLE_DRAWN) ?? now) > ROW_MS && !view?.querySelector('.jfmod-epLoading')));

let current: Opening | undefined;
let pressed = 0;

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

/** The main item's own read (`/Users/{id}/Items/{id}` or `/Items/{id}`) on a title page. */
const itemAnswered = (opening: Opening) => {
    const id = /[0-9a-f]{32}$/.exec(opening.what)?.[0];
    const entry = id && (performance.getEntriesByType('resource') as PerformanceResourceTiming[])
        .find(({ name, startTime }) => startTime >= opening.start - 1 && new URL(name).pathname.endsWith('/Items/' + id));
    return entry ? entry.responseEnd : undefined;
};

const finish = (why?: string) => {
    const opening = current;
    if (!opening) return;
    current = undefined;
    clearInterval(opening.timer);
    // The app did not start at Home (the sign-in page, a title's own address).
    if (opening.parts === HOME && !opening.view) return;
    const { start, marks } = opening;
    const now = performance.now();
    // A page left, or given up on, before its title stood took at least until now.
    const end = marks.has(TITLE_DRAWN) ? Math.max(...marks.values()) : now;
    const client = ServerConnections.currentApiClient();
    if (end - start <= SLOW_MS || !client) return;
    const item = itemAnswered(opening);
    if (item) marks.set('item answered', item);
    const from = opening.parts === HOME ? 'the app\'s start' : 'the press';
    const note = why ? ` (${why})` : '';
    const chromium = /Chrom\w+\/(\d+)/.exec(navigator.userAgent)?.[1] ?? '?';
    const stalls = opening.stalls.filter(([at]) => at < end);
    const firstFrame = [FIRST_TEXT, FIRST_PICTURE].filter(part => marks.has(part)).map(part => `${Math.round(marks.get(part)! - start)} ms to the ${part}`);
    const text = [
        `JellyfinMod slow opening (TV diagnostic): ${opening.what}`,
        `${new Date().toISOString()}, ${window.innerWidth}x${window.innerHeight}, Chromium ${chromium}`,
        `${Math.round(end - start)} ms from ${from} to the last part${note}`,
        ...firstFrame,
        ...[...marks].sort((a, b) => a[1] - b[1]).map(([part, at]) => row([Math.round(at - start)]) + '  ' + part),
        ...Object.keys(opening.parts).filter(part => !marks.has(part)).map(part => row(['-']) + '  ' + part),
        `Main thread stalls over ${STALL_MS} ms`,
        ...(stalls.length ? stalls.map(([at, length]) => row([Math.round(at - start)]) + `  for ${Math.round(length)} ms`) : ['   none']),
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

/** A part painted outside the page's view, told by the code that painted it. */
export const openingMark = (part: string) => {
    if (current?.parts === TITLE && !current.marks.has(part)) current.marks.set(part, performance.now());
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

const begin = (what: string, start: number, parts: Opening['parts']) => {
    finish('left for another page');
    current = { what, start, parts, marks: new Map(), stalls: [], last: start || performance.now(), timer: setInterval(look, LOOK_MS) };
};

/** A press on a card that opens this title's page: measured from the press (`titlePage.ts`). */
export const titlePressed = (id: string) => {
    if (layoutManager.tv) begin(TITLE_PAGE + id, pressed, TITLE);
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
        begin(TITLE_PAGE + (id ?? 'of an entry'), now - pressed < PRESS_MS ? pressed : now, TITLE);
    }
    current!.view = view;
    mark(current!, 'view shown');
};

/** Called once as the app starts: Home's first drawing, from the moment the app was opened. */
export const watchOpenings = () => {
    if (!layoutManager.tv) return;
    const press = (event: Event) => {
        if (event.isTrusted && (event.type === 'click' || ['Enter', 'GoBack', 'Escape'].includes((event as KeyboardEvent).key))) pressed = event.timeStamp;
    };
    window.addEventListener('keydown', press, true);
    window.addEventListener('click', press, true);
    document.addEventListener('viewbeforeshow', event => viewComes(event.target as HTMLElement));
    // The browser keeps 250 requests unless told otherwise, and silently no more once it has them.
    performance.setResourceTimingBufferSize(1000);
    performance.addEventListener('resourcetimingbufferfull', () => performance.clearResourceTimings());
    begin('Home as the app starts', 0, HOME);
    current!.marks.set('app script running', performance.now());
};
/* eslint-enable compat/compat */
