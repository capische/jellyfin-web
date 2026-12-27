import type { BaseItemDto } from '@jellyfin/sdk/lib/generated-client';

import { redesignedPage } from '../design/Root';
import { betweenKeys } from '../utils/betweenKeys';

/**
 * What upstream's hidden item page builds for the rows under a redesigned title page's head (More Like This, Next Up, the cast …) comes
 * after the page itself (ip.30): built while the page was still coming, it held up the page's ratings and Play and the next key.
 */
interface Row {
    run: () => void;
    /** The cast, which Down from the episode row goes to. */
    cast: boolean;
}
interface Title {
    /** The page stands, whole. */
    stands: boolean;
    item?: BaseItemDto;
    waiting: Row[];
    /** One of them is on its way. */
    running?: boolean;
}
const titles = new WeakMap<HTMLElement, Title>();

const takeCast = (title: Title) => {
    const at = title.waiting.findIndex(row => row.cast);
    return at < 0 ? undefined : title.waiting.splice(at, 1)[0];
};
/** One row at a time, the cast first, each in a moment of its own between two keys (ip.39). */
const runNext = (title: Title) => {
    if (title.running || !title.stands || !title.waiting.length) return;
    title.running = true;
    betweenKeys(() => {
        title.running = false;
        if (!title.stands) return;
        (takeCast(title) ?? title.waiting.shift())?.run();
        runNext(title);
    });
};

/** A visit of a title page begins in this view (`nativeEntryDetails.js`): the stock interface's pages have none, and wait for nothing. */
export const titleBegins = (view: HTMLElement) => {
    const title = titles.get(view);
    // Back to a page left before it stood: the rows upstream has left to build are still to come.
    if (title) title.stands = false;
    else titles.set(view, { stands: false, waiting: [] });
};

/** `castNow`: Down is leaving the episode row, and has to find the cast. The other rows still come one at a time. Returns whether the cast was built now. */
export const titleStands = (view: HTMLElement, castNow = false) => {
    const title = titles.get(view);
    if (!title) return false;
    title.stands = true;
    const cast = castNow ? takeCast(title) : undefined;
    cast?.run();
    runNext(title);
    return !!cast;
};

/** Whether the mod draws this item's whole page, so upstream's copy of it is never seen. */
export const isOwnTitle = (view: HTMLElement, item: BaseItemDto) => titles.has(view) && redesignedPage(item.Type);

/** Upstream's controller builds its page for `item`: what it still had to build for an earlier one is dropped. */
export const titleItem = (view: HTMLElement, item: BaseItemDto) => {
    const title = titles.get(view);
    if (title) Object.assign(title, { item, waiting: [] });
};

/** Runs one of its rows once the title page stands; at once on a page the mod does not draw. */
export const afterTitle = (view: HTMLElement, item: BaseItemDto, run: () => void, cast = false) => {
    const title = titles.get(view);
    if (!title || !isOwnTitle(view, item)) {
        run();
        return;
    }
    const now = () => {
        if (titles.get(view) === title && title.item === item) run();
    };
    title.waiting.push({ run: now, cast });
    runNext(title);
};

/** A series' seasons are its episode row's own list: no season cards beside one (ds.t14). */
export const seasonsInRow = (view: HTMLElement, item: BaseItemDto) => titles.has(view) && item.Type === 'Series' && !!item.RecursiveItemCount;
