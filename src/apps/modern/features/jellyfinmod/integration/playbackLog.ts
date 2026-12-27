import layoutManager from 'components/layoutManager';
import { playbackManager } from 'components/playback/playbackmanager';
import { ServerConnections } from 'lib/jellyfin-apiclient';
import Events from 'utils/events';

import { pageState } from './openingLog';

/**
 * Diagnostic (ip.38), to be removed with `openingLog.ts`: on the G2 what a script asked of the layout cost five times as much just
 * after a video. The same small work, a script loop and a layout of its own, is timed as playback starts and every few seconds for a minute after it
 * ends. Both slow: the TV itself is busy. Neither, while an opening is slow: the page is at fault. TV layout only.
 */
const EVERY_MS = 5000;
const SAMPLES = 12;
const LOOP = 300_000;
const BOXES = 200;

const timed = (run: () => void) => {
    const start = performance.now();
    run();
    return performance.now() - start;
};

const sample = () => {
    const script = timed(() => {
        let sum = 0;
        for (let i = 0; i < LOOP; i++) sum = (sum + i * 7) % 1013;
        if (sum < 0) console.debug(sum);
    });
    // What the page itself has waiting to be laid out is told apart from the box's own.
    const waiting = timed(() => document.body.getBoundingClientRect());
    const box = document.createElement('div');
    box.style.cssText = 'position:fixed;visibility:hidden;contain:strict;width:200px;height:200px';
    box.innerHTML = '<span>box </span>'.repeat(BOXES);
    document.body.append(box);
    const layout = timed(() => box.lastElementChild!.getBoundingClientRect());
    box.remove();
    return [script, waiting, layout].map(ms => ms.toFixed(1).padStart(8)).join('') + `  ${pageState()}`;
};

let lines: string[] = [];
let timer: ReturnType<typeof setTimeout> | undefined;

const send = () => {
    const client = ServerConnections.currentApiClient();
    const text = ['JellyfinMod after playback (TV diagnostic)', `${new Date().toISOString()}, seconds after the video ended; ms for a script loop, the page's waiting layout, a layout of ${BOXES} words`, ...lines].join('\n');
    client?.ajax({ type: 'POST', url: client.getUrl('ClientLog/Document'), data: text, contentType: 'text/plain' }).catch(() => undefined);
};

/** Called once as the app starts, beside `watchOpenings`. */
export const watchAfterPlayback = () => {
    Events.on(playbackManager, 'playbackstart', () => {
        clearTimeout(timer);
        if (layoutManager.tv) lines = [' before' + sample()];
    });
    Events.on(playbackManager, 'playbackstop', () => {
        clearTimeout(timer);
        if (!layoutManager.tv) return;
        const ended = performance.now();
        const next = () => {
            lines.push(String(Math.round((performance.now() - ended) / 1000)).padStart(7) + sample());
            if (lines.length <= SAMPLES) timer = setTimeout(next, EVERY_MS);
            else send();
        };
        timer = setTimeout(next, EVERY_MS);
    });
};
