import { renderComponent } from 'utils/reactUtils';
import { TitlePage, clearTitleSlots } from '../design/TitlePage';
import { setTitleSources } from '../design/titleModel';
import type { BaseItemDto, MediaSourceInfo } from '@jellyfin/sdk/lib/generated-client';

const visits = new WeakMap<HTMLElement, { type: string; art: string; item?: BaseItemDto; host: HTMLElement; unmount: () => void; cleanup?: () => void }>();

/** Keep the legacy template as the controller's private state; React owns the painted page. */
/**
 * A title page's template paints nothing until the item's type says who paints the page (the user, 2026-11-26: a grey bar flashed
 * on a reload, upstream's `.detailRibbon` showing for a frame or two before the mod's page took the view over). It is hidden by
 * the stylesheet from the moment the view is inserted (`_runtime.scss`); `TITLE_STOCK` gives it back to a type the mod does not
 * paint, a missing item, or a page nothing answers for in three seconds.
 */
export const TITLE_STOCK = 'jfmod-dsTitleStock';

/**
 * The type of the card the last title page was opened from, so the TV's page can stand as its placeholder before its item is read
 * (Instant pages, ip.5). Enter on the TV clicks the card too.
 */
let opened: { id: string; type: string; series: string } | null = null;
const compact = (id: string | null | undefined) => (id ?? '').replace(/-/g, '').toLowerCase();
/** A Home episode card opens its series' page (poster-card.md, What a Home card opens). */
const seriesOf = (card: HTMLElement) => card.getAttribute('data-jfmod-series-id');
document.addEventListener('click', event => {
    const card = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-id][data-type]') : null;
    if (card) opened = { id: compact(card.getAttribute('data-id')), type: card.getAttribute('data-type') ?? '', series: compact(seriesOf(card)) };
}, true);
export const openedType = (id: string) => {
    if (!opened) return undefined;
    if (opened.id === compact(id)) return opened.type;
    return opened.series && opened.series === compact(id) ? 'Series' : undefined;
};

export const holdTitleTemplate = (view: HTMLElement) => {
    view.classList.remove(TITLE_STOCK);
    setTimeout(() => {
        if (!view.classList.contains('jfmod-dsTitle')) view.classList.add(TITLE_STOCK);
    }, 3000);
};

export const titlePage = (view: HTMLElement, type: string, image?: string, sources?: MediaSourceInfo[], item?: BaseItemDto) => {
    if (!['Movie', 'Series', 'Season', 'Episode', 'Person'].includes(type)) {
        view.classList.add(TITLE_STOCK);
        return;
    }
    if (sources) setTitleSources(view, sources);
    view.classList.add('jfmod-titlePage', 'jfmod-dsTitle', 'jfmod-dsPage');
    // The bar lights the library this title belongs to.
    let library = '';
    if (type === 'Movie') library = '/movies';
    else if (type !== 'Person') library = '/tv';
    window.dispatchEvent(new CustomEvent('ds-bar-library', { detail: library }));
    const previous = visits.get(view);
    if (previous) {
        if (image !== undefined) previous.art = image;
        if (item) previous.item = item;
        previous.type = type;
        view.dispatchEvent(new CustomEvent('ds-title-update', { detail: { type, art: previous.art, item: previous.item } }));
        return;
    }
    const host = document.createElement('div');
    host.className = 'jfmod-dsTitleHost';
    view.appendChild(host);
    const unmount = renderComponent(TitlePage, { view, type, art: image ?? '', item }, host);
    visits.set(view, { type, art: image ?? '', item, host, unmount });
    // Kept while the page is hidden: the controller that drew it ends it (`clearTitlePage`) on a new visit or when the view cache
    // drops the view (Instant pages, ip.4: Back shows the page as it was left).
    const hide = () => {
        clearTitleSlots(view);
        unmount();
        host.remove();
        visits.delete(view);
        view.classList.remove('jfmod-dsTitle', 'jfmod-dsPage');
        view.removeEventListener('viewdestroy', hide);
    };
    visits.get(view)!.cleanup = hide;
    view.addEventListener('viewdestroy', hide);
};

export const clearTitlePage = (view: HTMLElement) => visits.get(view)?.cleanup?.();
