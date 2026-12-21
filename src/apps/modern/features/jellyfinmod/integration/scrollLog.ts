/* eslint-disable compat/compat -- the TV layout only: webOS 6 is Chromium 79, which has PerformanceObserver and long tasks. */
import layoutManager from 'components/layoutManager';
import { ServerConnections } from 'lib/jellyfin-apiclient';

/**
 * Diagnostic (ip.16, the user 2026-12-20: "Scrolling is slow with one item scroll, not hold"; "add the scroll timing log"), to be
 * removed once the cause is found. For each single Left or Right press in a row it times, on the TV itself, when the focus moved,
 * when the row started and stopped moving, and the frames that took too long; a held key is left out. The presses go to the
 * server's log folder in one text through Jellyfin's client log, as `openingLog.ts` does, once enough are gathered or the remote
 * rests. TV layout only; nothing runs between presses.
 */

/** How long one press is watched: a slide is about 270 ms. */
const WATCH_MS = 1200;
const SLOW_FRAME_MS = 50;
/** One text per this many presses, or after the remote rests this long with any gathered. */
const BATCH = 12;
const REST_MS = 20_000;
const ROW_SELECTOR = '.scrollSlider.focuscontainer-x';
const KEYS = ['ArrowLeft', 'ArrowRight'];

interface Press {
    row: string;
    card: number;
    key: string;
    focus?: number;
    start?: number;
    end?: number;
    distance: number;
    frames: number;
    slowFrames: number;
    longest: number;
    longTasks: number;
}

let presses: Press[] = [];
let restTimer: ReturnType<typeof setTimeout> | undefined;
/** Ends the press being watched; the next press ends it early, so quick single presses are all counted. */
let endCurrent: (() => void) | undefined;
let longTasks: { start: number; duration: number }[] = [];

const rowName = (slider: Element) => {
    let section: Element | null = slider;
    for (let depth = 0; section && depth < 6; depth++, section = section.parentElement) {
        const heading = section.querySelector('h1, h2, h3, .sectionTitle');
        if (heading && !slider.contains(heading)) return (heading.firstChild?.textContent ?? heading.textContent ?? '').trim() || '?';
    }
    return '?';
};

/** Where the row stands: native scrolling on webOS, a transform elsewhere (`lib/scroller`). */
const position = (slider: HTMLElement) => {
    const transform = getComputedStyle(slider).transform;
    const shift = transform && transform !== 'none' ? Number(transform.split(',')[4]) || 0 : 0;
    return (slider.parentElement?.scrollLeft ?? 0) - shift;
};

const pad = (cells: (string | number | undefined)[]) => cells.map(cell => String(cell === undefined ? '-' : cell).padStart(7)).join('');

const send = () => {
    clearTimeout(restTimer);
    const client = ServerConnections.currentApiClient();
    if (!presses.length || !client) return;
    const chromium = /Chrom\w+\/(\d+)/.exec(navigator.userAgent)?.[1] ?? '?';
    const text = [
        'JellyfinMod row scrolling (TV diagnostic)',
        `${new Date().toISOString()}, ${window.innerWidth}x${window.innerHeight}, Chromium ${chromium}`,
        'ms from the key: focus moved, row started and stopped moving; px moved; frames; frames over ' + SLOW_FRAME_MS + ' ms; longest frame; long tasks',
        pad(['focus', 'start', 'stop', 'px', 'frames', 'slow', 'longest', 'tasks']) + '  key, card px, row',
        ...presses.map(press => pad([press.focus, press.start, press.end, press.distance, press.frames, press.slowFrames, press.longest, press.longTasks])
            + `  ${press.key.replace('Arrow', '')}, ${press.card}, ${press.row}`)
    ].join('\n');
    presses = [];
    client.ajax({ type: 'POST', url: client.getUrl('ClientLog/Document'), data: text, contentType: 'text/plain' }).catch(() => undefined);
};

const watch = (event: KeyboardEvent) => {
    const slider = (document.activeElement as HTMLElement | null)?.closest<HTMLElement>(ROW_SELECTOR);
    if (!slider) return;
    endCurrent?.();
    const start = event.timeStamp;
    const from = document.activeElement;
    const first = position(slider);
    const press: Press = { row: rowName(slider), card: (from as HTMLElement).offsetWidth, key: event.key, distance: 0, frames: 0, slowFrames: 0, longest: 0, longTasks: 0 };
    let last = position(slider);
    let previous = start;
    const frame = (now: number) => {
        if (ended) return;
        if (press.focus === undefined && document.activeElement !== from) press.focus = Math.round(now - start);
        const here = position(slider);
        if (here !== last) {
            if (press.start === undefined) press.start = Math.round(now - start);
            press.end = Math.round(now - start);
            last = here;
        }
        // Frames only while the row moves, or until it starts: a resting page draws none.
        if (press.end === undefined || now - start <= (press.end ?? 0) + SLOW_FRAME_MS) {
            const gap = now - previous;
            press.frames++;
            if (gap > SLOW_FRAME_MS) press.slowFrames++;
            press.longest = Math.max(press.longest, Math.round(gap));
        }
        previous = now;
        if (now - start < WATCH_MS) {
            requestAnimationFrame(frame);
        } else {
            end();
        }
    };
    let ended = false;
    const end = () => {
        if (ended) return;
        ended = true;
        endCurrent = undefined;
        const until = performance.now();
        press.distance = Math.round(last - first);
        press.longTasks = longTasks.filter(task => task.start >= start && task.start < until).length;
        longTasks = longTasks.filter(task => task.start >= until);
        presses.push(press);
        if (presses.length >= BATCH) {
            send();
        } else {
            clearTimeout(restTimer);
            restTimer = setTimeout(send, REST_MS);
        }
    };
    endCurrent = end;
    requestAnimationFrame(frame);
};

/** Called once as the app starts, beside `watchOpenings`. */
export const watchRowScrolling = () => {
    try {
        new PerformanceObserver(list => {
            for (const entry of list.getEntries()) longTasks.push({ start: entry.startTime, duration: entry.duration });
        }).observe({ entryTypes: ['longtask'] });
    } catch {
        // No long tasks in this browser: the frames still tell.
    }
    window.addEventListener('keydown', event => {
        // The layout is known only once the app has read its settings, after this runs.
        if (layoutManager.tv && event.isTrusted && !event.repeat && KEYS.includes(event.key)) watch(event);
    }, true);
};
/* eslint-enable compat/compat */
