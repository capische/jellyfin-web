import { ServerConnections } from 'lib/jellyfin-apiclient';
import Events from 'utils/events';
import { renderComponent } from 'utils/reactUtils';
import { TitlePage, clearTitleSlots } from '../design/TitlePage';
import { setTitleSources } from '../design/titleModel';
import { endOpening, openingOf, takeTitleFirst } from './titleFirst';
import { TITLE_STOCK, TITLE_TYPES } from './titleOpening';
import type { BaseItemDto, MediaSourceInfo } from '@jellyfin/sdk/lib/generated-client';

const visits = new WeakMap<HTMLElement, { type: string; art: string; item?: BaseItemDto; host: HTMLElement; unmount: () => void; cleanup?: () => void }>();

/** A page with no first frame (a phone's, a person's, an entry's), or one whose first frame has gone. */
const drawPage = (view: HTMLElement, type: string, art?: string, item?: BaseItemDto) => {
    const host = document.createElement('div');
    host.className = 'jfmod-dsTitleHost';
    view.appendChild(host);
    return { host, unmount: renderComponent(TitlePage, { view, host, type, art, item, onDrawn: () => endOpening(openingOf(visits.get(view)?.item?.Id)) }, host) };
};

/** Keep the legacy template as the controller's private state; React owns the painted page. */
export const titlePage = (view: HTMLElement, type: string, image?: string, sources?: MediaSourceInfo[], item?: BaseItemDto) => {
    if (!TITLE_TYPES.includes(type)) {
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
    const { host, unmount } = takeTitleFirst(view, type, item) ?? drawPage(view, type, image, item);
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

/**
 * Upstream's sign-out empties its view cache with no word to the views in it (`viewContainer.js` `reset`), and their pages' React
 * trees lived on, one more set at every sign-out: they are told here, as when the cache drops one.
 */
Events.on(ServerConnections, 'localusersignedout', () => {
    for (const view of document.querySelectorAll('.jfmod-titlePage')) view.dispatchEvent(new CustomEvent('viewdestroy', {}));
});
