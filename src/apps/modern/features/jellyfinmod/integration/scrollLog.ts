/* eslint-disable compat/compat -- the TV layout only: webOS 6 is Chromium 79, which has PerformanceObserver and long tasks. */
import layoutManager from 'components/layoutManager';
import { ServerConnections } from 'lib/jellyfin-apiclient';

/**
 * Diagnostic (ip.16, the user 2026-12-20: "Scrolling is slow with one item scroll, not hold"; "add the scroll timing log"), to be
 * removed once the cause is found. For each single Left or Right press in a row it times, on the TV itself, when the focus moved,
 * when the row started and stopped moving, and the frames that took too long; a held key is left out, the press it began with
 * too. On a title's page Up and Down are timed as well, by the page's own scroll (ip.46, the user 2026-12-27: "I still see a small
 * jitter when scrolling the first time to cast"). The presses go to the server's log folder in one text through Jellyfin's client log, as `openingLog.ts` does, once enough
 * are gathered or the remote rests. TV layout only; nothing runs between presses, long tasks are observed only while a press is
 * watched (Astra re-review of the web, P2 7 and P3 9).
 */

/** How long one press is watched: a slide is about 270 ms. */
const WATCH_MS = 1200;
const SLOW_FRAME_MS = 50;
/** Longer than one frame of a 60 Hz screen: a step the eye may see while the page moves. */
const LATE_FRAME_MS = 25;
/** One text per this many presses, or after the remote rests this long with any gathered. */
const BATCH = 12;
const REST_MS = 20_000;
const ROW_SELECTOR = '.scrollSlider.focuscontainer-x';
const TITLE_SELECTOR = '.jfmod-dsTitleHost';
const KEYS = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'];

interface Press {
    row: string;
    /** The time of day, to find the page's opening in its own log. */
    time: string;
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
    /** The late frames while it moved: when, and how long. */
    late: string[];
    /** The frames over 50 ms: what held them (Chromium 123 and later). */
    held: string[];
}

interface LongScript { duration: number; invoker: string; sourceURL: string; sourceCharPosition: number }

let presses: Press[] = [];
let restTimer: ReturnType<typeof setTimeout> | undefined;
/**
 * Ends the press being watched: kept when the next press ends it early, so quick single presses are all counted, and dropped when
 * the key starts repeating, since a held key moves the row on.
 */
let endCurrent: ((keep: boolean) => void) | undefined;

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
        pad(['focus', 'start', 'stop', 'px', 'frames', 'slow', 'longest', 'tasks']) + '  key, card px, row, time; late: frames over ' + LATE_FRAME_MS + ' ms, at + length',
        ...presses.map(press => pad([press.focus, press.start, press.end, press.distance, press.frames, press.slowFrames, press.longest, press.longTasks])
            + `  ${press.key.replace('Arrow', '')}, ${press.card}, ${press.row}, ${press.time}` + (press.late.length ? '\n          late: ' + press.late.join(', ') : '') + press.held.map(frame => '\n          ' + frame).join(''))
    ].join('\n');
    presses = [];
    client.ajax({ type: 'POST', url: client.getUrl('ClientLog/Document'), data: text, contentType: 'text/plain' }).catch(() => undefined);
};

const watch = (event: KeyboardEvent) => {
    const upDown = event.key === 'ArrowUp' || event.key === 'ArrowDown';
    const slider = (document.activeElement as HTMLElement | null)?.closest<HTMLElement>(upDown ? TITLE_SELECTOR : ROW_SELECTOR);
    if (!slider) return;
    endCurrent?.(true);
    const start = event.timeStamp;
    // The long tasks of this press only, from an observer that lives as long as it is watched.
    let longTasks = 0;
    const count = (entries: PerformanceEntryList) => {
        for (const entry of entries as (PerformanceEntry & { styleAndLayoutStart?: number; scripts?: LongScript[] })[]) {
            if (entry.entryType === 'longtask') {
                if (entry.startTime >= start) longTasks++;
            } else if (entry.duration > SLOW_FRAME_MS && entry.startTime + entry.duration >= start) {
                const scripts = [...entry.scripts ?? []].sort((a, b) => b.duration - a.duration).slice(0, 3)
                    .map(script => `${Math.round(script.duration)} ${script.invoker} ${script.sourceURL.split('/').pop()?.split('?')[0]}:${script.sourceCharPosition}`);
                press.held.push(`at ${Math.round(entry.startTime - start)} for ${Math.round(entry.duration)}, drawing ${Math.round(entry.styleAndLayoutStart ? entry.startTime + entry.duration - entry.styleAndLayoutStart : 0)}: ${scripts.join('; ')}`);
            }
        }
    };
    let observer: PerformanceObserver | undefined;
    try {
        observer = new PerformanceObserver(list => count(list.getEntries()));
        observer.observe({ entryTypes: ['longtask', 'long-animation-frame'] });
    } catch {
        // No long tasks in this browser: the frames still tell.
        observer = undefined;
    }
    const from = document.activeElement;
    let first: number | undefined;
    let last = 0;
    const press: Press = { row: upDown ? '' : rowName(slider), time: new Date(performance.timeOrigin + start).toISOString().slice(11, 23), card: 0, key: event.key, distance: 0, frames: 0, slowFrames: 0, longest: 0, longTasks: 0, late: [], held: [] };
    let previous = start;
    // Asked once a frame is drawn, when its layout is known, and no more once the row rests: asked before that, it laid out the title page
    // being built for the resting card, frame after frame, and held up the next press (ip.36).
    const read = (now: number) => {
        if (ended) return;
        const here = upDown ? window.scrollY : position(slider);
        if (first === undefined) {
            first = last = here;
            press.card = (from as HTMLElement).offsetWidth;
        } else if (here !== last) {
            press.start ??= Math.round(now - start);
            press.end = Math.round(now - start);
            last = here;
        }
    };
    const frame = (now: number) => {
        if (ended) return;
        if (press.focus === undefined && document.activeElement !== from) press.focus = Math.round(now - start);
        // Frames only while the row moves, or until it starts: a resting page draws none.
        if (press.end === undefined || now - start <= (press.end ?? 0) + SLOW_FRAME_MS) {
            const gap = now - previous;
            press.frames++;
            if (gap > SLOW_FRAME_MS) press.slowFrames++;
            if (gap > LATE_FRAME_MS) press.late.push(`${Math.round(previous - start)}+${Math.round(gap)}`);
            press.longest = Math.max(press.longest, Math.round(gap));
            setTimeout(read, 0, now);
        }
        previous = now;
        if (now - start < WATCH_MS) {
            requestAnimationFrame(frame);
        } else {
            end(true);
        }
    };
    let ended = false;
    const end = (keep: boolean) => {
        if (ended) return;
        ended = true;
        endCurrent = undefined;
        if (observer) {
            count(observer.takeRecords());
            observer.disconnect();
        }
        if (!keep) return;
        press.distance = Math.round(last - (first ?? last));
        press.longTasks = longTasks;
        // The row it came to.
        if (upDown) press.row = document.activeElement?.closest<HTMLElement>('[data-ds-section]')?.dataset.dsSection ?? 'head';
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
    window.addEventListener('keydown', event => {
        // The layout is known only once the app has read its settings, after this runs.
        if (!layoutManager.tv || !event.isTrusted || !KEYS.includes(event.key)) return;
        if (event.repeat) endCurrent?.(false);
        else watch(event);
    }, true);
};
/* eslint-enable compat/compat */
