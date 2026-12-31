import type { BaseItemDto } from '@jellyfin/sdk/lib/generated-client';
import { Action } from 'history';
import { useEffect, type FC } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';

import viewManager from 'components/viewManager/viewManager';
import globalize from 'lib/globalize';
import { ServerConnections } from 'lib/jellyfin-apiclient';
import type { RestoreViewFailResponse } from 'types/viewManager';

import { takeFollowed } from '../integration/followEpisode';
import { routeItemRead } from '../integration/sharedItemRead';
import { TITLE_VIEW_CLASS } from '../utils/titleViewClass';
import { holdTitleTemplate, isTitle, openedType } from '../integration/titleOpening';

/**
 * Mod detail dispatcher. A movie's, a series', a season's and an episode's page is the mod's own, drawn from the item in an empty view (ip.45).
 * Every other address keeps upstream's template: a person's page is painted from it, the plugin's entries and TMDB titles have their own
 * controllers on it, and upstream's controller draws the other native types.
 *
 * ViewManagerPage's load/restore lifecycle is mirrored because its hard-coded controller import cannot compose controllers.
 * The build guard checks that lifecycle on upstream updates. Controllers stay lazy: their libraryMenu dependency needs the
 * shell header to exist before initialization.
 */

/** viewManager calls this with `new`; it is a plain function, and so is upstream's own controller. */
type ControllerFactory = (view: HTMLElement, params: Record<string, string>) => void;

/*
 * Everything this route runs is imported on demand, never at module scope.
 *
 * `ModAppRouter` imports this file while the app is still booting, and the modules below reach `libraryMenu`,
 * which reads `.skinHeader` out of the document as it initialises. Pulling them in eagerly ran that before the
 * shell had rendered a header, and the whole bundle died on `null.querySelector` before the first screen —
 * which is exactly what upstream's own route table avoids by loading every legacy controller lazily.
 */
const loadNative = () => import('../integration/nativeEntryDetails');

/** A title's own page: no template, and no controller of upstream's. */
export const loadTitle = async () => {
    const { default: initialize } = await loadNative();
    const controllerFactory: ControllerFactory = function TitleController(view, params) {
        initialize(view, params, true);
    };
    return {
        controllerFactory,
        view: '<div id="itemDetailPage" data-role="page" class="' + TITLE_VIEW_CLASS + '" data-backbutton="true"></div>'
    };
};

const loadController = async (): Promise<ControllerFactory> => {
    const [{ default: initializeEntryDetails }, { default: initializeNativeEntryDetails }, { default: upstreamItemDetails },
        { default: initializeTmdbDetails }] = await Promise.all([
        import('../integration/entryDetails'),
        loadNative(),
        import(/* webpackChunkName: "itemDetails" */ 'apps/legacy/controllers/itemDetails/index'),
        import('../integration/tmdbDetails')
    ]);

    return function DetailController(view, params) {
        holdTitleTemplate(view);
        if (params.entryId) {
            initializeEntryDetails(view, params);
            return;
        }

        // A TMDB title that is not in the library (TM2): the mod's own controller on the same template, like a file-less entry.
        if (params.tmdbId) {
            initializeTmdbDetails(view, params);
            return;
        }

        // The mod first, so its `viewshow` listeners are registered before upstream's, exactly as the old
        // in-file patch arranged by sitting at the top of upstream's function.
        initializeNativeEntryDetails(view, params);
        // Upstream's controller is a side-effect constructor, and the view manager itself calls it with
        // `new`; calling it the same way here is what keeps its behaviour identical.
        // eslint-disable-next-line sonarjs/constructor-for-side-effects
        new (upstreamItemDetails as unknown as new (v: HTMLElement, p: unknown) => void)(view, params);
    };
};

/** Upstream's template with the controllers on it. */
export const loadTemplate = async () => {
    const [controllerFactory, html] = await Promise.all([
        loadController(),
        import(/* webpackChunkName: "itemDetails" */ 'apps/legacy/controllers/itemDetails/index.html')
    ]);
    return { controllerFactory, view: globalize.translateHtml(html) as string };
};

/**
 * Whether the address is a title's own page. The card that was pressed says its type, or an earlier visit; for any other (a reload,
 * an address, a notification) the page's own read of the item does, which starts here, while the page's code loads. An item that cannot be read has no type, and keeps upstream's page.
 */
const opensOwnTitle = async (address: URLSearchParams) => {
    const id = address.get('id');
    if (!id || address.get('entryId') || address.get('tmdbId')) return false;
    const pressed = openedType(id);
    if (pressed) return isTitle(pressed);
    const serverId = address.get('serverId');
    const client = serverId ? ServerConnections.getApiClient(serverId) : ServerConnections.currentApiClient();
    if (!client) return false;
    const read = routeItemRead(client, client.getCurrentUserId(), id).then(({ Type: type }: BaseItemDto) => isTitle(type), () => false);
    const seen = (await loadNative()).seenType(client, id);
    return seen ? isTitle(seen) : read;
};

const DetailsPage: FC = () => {
    const location = useLocation();
    const navigationType = useNavigationType();

    useEffect(() => {
        // An episode's page that moved along its row is already the page of this address (ds.t29).
        if (takeFollowed(location.pathname + location.search)) return;
        const leave = () => {
            viewOptions.cancel = true;
        };
        const viewOptions = {
            url: location.pathname + location.search,
            state: location.state,
            // Set once this address has been left: a view still on its way then is not shown, over whatever is there now (ip.23).
            cancel: false,
            autoFocus: false,
            fullscreen: false,
            options: {
                supportsThemeMedia: false,
                enableMediaControl: true
            }
        };

        const load = async () => {
            // Both resolved before the view is loaded, because the view manager calls the factory synchronously
            // on `viewinit` and the listeners it registers have to exist before `viewshow` fires.
            const [page, { titleView }] = await Promise.all([
                opensOwnTitle(new URLSearchParams(location.search)).then(own => (own ? loadTitle() : loadTemplate())),
                import('../integration/titleFirst')
            ]);
            viewManager.loadView(Object.assign(viewOptions, page, { takeView: (own: HTMLElement) => titleView(own, viewOptions.url) }));
        };

        // A mod card is a plain `<a href="#/details…">`, which the browser follows itself, so the router reports a Pop, as for
        // Back. Restoring then reused the cached view of a page opened before, and its window scroll with it. An entry the browser
        // made that way has no history state, while every entry Back or Forward returns to has the router's or this mark, so a Pop
        // onto an entry without state is a new visit and loads at the top.
        const linked = navigationType === Action.Pop && window.history.state == null;
        if (linked) window.history.replaceState({ jfmodVisited: true }, '');
        if (navigationType !== Action.Pop || linked) {
            void load();
            return leave;
        }

        viewManager.tryRestoreView(viewOptions)
            .catch(async (result?: RestoreViewFailResponse) => {
                if (!result?.cancelled) await load();
            });
        return leave;
    // location.state and navigationType are excluded for the reason upstream excludes them: a dialog updates
    // state while the view stays the same.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [location.pathname, location.search]);

    return null;
};

export default DetailsPage;
