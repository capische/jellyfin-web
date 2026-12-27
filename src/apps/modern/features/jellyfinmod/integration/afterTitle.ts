import type { BaseItemDto } from '@jellyfin/sdk/lib/generated-client';

import { redesignedPage } from '../design/Root';

/**
 * What upstream's hidden item page builds for the rows under a redesigned title page's head (More Like This, Next Up, the cast …) comes
 * after the page itself (ip.30): built while the page was still coming, it held up the page's ratings and Play and the next key.
 */
interface Title {
    /** The page stands, whole. */
    stands: boolean;
    item?: BaseItemDto;
    waiting: (() => void)[];
}
const titles = new WeakMap<HTMLElement, Title>();

// eslint-disable-next-line compat/compat -- capability detection: an engine without it takes the next task.
const whenIdle = (run: () => void) => (window.requestIdleCallback ? window.requestIdleCallback(run, { timeout: 500 }) : window.setTimeout(run));

/** A visit of a title page begins in this view (`nativeEntryDetails.js`): the stock interface's pages have none, and wait for nothing. */
export const titleBegins = (view: HTMLElement) => {
    const title = titles.get(view);
    // Back to a page left before it stood: the rows upstream has left to build are still to come.
    if (title) title.stands = false;
    else titles.set(view, { stands: false, waiting: [] });
};

/** `now`: Down is leaving the episode row, and has to find them. */
export const titleStands = (view: HTMLElement, now = false) => {
    const title = titles.get(view);
    if (!title || title.stands) return;
    title.stands = true;
    if (now) {
        for (const run of title.waiting.splice(0)) run();
        return;
    }
    // Each in an idle moment of its own, so a key is served between them.
    for (const run of title.waiting.splice(0)) whenIdle(run);
};

/** Whether the mod draws this item's whole page, so upstream's copy of it is never seen. */
export const isOwnTitle = (view: HTMLElement, item: BaseItemDto) => titles.has(view) && redesignedPage(item.Type);

/** Upstream's controller builds its page for `item`: what it still had to build for an earlier one is dropped. */
export const titleItem = (view: HTMLElement, item: BaseItemDto) => {
    const title = titles.get(view);
    if (title) Object.assign(title, { item, waiting: [] });
};

/** Runs one of its rows once the title page stands; at once on a page the mod does not draw. */
export const afterTitle = (view: HTMLElement, item: BaseItemDto, run: () => void) => {
    const title = titles.get(view);
    if (!title || !isOwnTitle(view, item)) {
        run();
        return;
    }
    const now = () => {
        if (titles.get(view) === title && title.item === item) run();
    };
    if (title.stands) whenIdle(now);
    else title.waiting.push(now);
};

/** A series' seasons are its episode row's own list: no season cards beside one (ds.t14). */
export const seasonsInRow = (view: HTMLElement, item: BaseItemDto) => titles.has(view) && item.Type === 'Series' && !!item.RecursiveItemCount;
