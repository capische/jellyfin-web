import { BaseItemKind } from '@jellyfin/sdk/lib/generated-client/models/base-item-kind';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Action } from 'history';
import { useNavigationType, useSearchParams } from 'react-router-dom';

import globalize from 'lib/globalize';
import { clearBackdrop } from 'components/backdrop/backdrop';
import spinner from 'components/loading/loading';
import layoutManager from 'components/layoutManager';
import Page from 'components/Page';
import { EventType } from 'constants/eventType';
import Events from 'utils/events';

import 'elements/emby-tabs/emby-tabs';
import 'elements/emby-button/emby-button';
import 'elements/emby-scroller/emby-scroller';
import TvSettingsLink from '../components/TvSettingsLink';
import ModHomeTab, { takeParkedHome } from '../integration/homeTab';
import { showBarWithHome } from '../utils/homeHold';

type OnResumeOptions = {
    autoFocus?: boolean;
    refresh?: boolean;
    restoreFocus?: boolean;
};

type ControllerProps = {
    onResume: (
        options: OnResumeOptions
    ) => void;
    refreshed: boolean;
    onPause: () => void;
    destroy: (keepBackdrop?: boolean) => void;
    /** The mod's Home tab on the TV: kept for the next Home instead of destroyed (Instant pages, ip.3). */
    park?: () => void;
};

/**
 * The JellyfinMod Home page (P7.S6).
 *
 * Upstream's Home shell, tab for tab: the same page chrome, the same Home and Favorites tabs, the same tab
 * manager. Only the first tab's controller differs — it is the mod's, which draws the hero and the merged rows —
 * and Favorites still mounts upstream's own controller, because there is nothing the mod wants to change about it.
 *
 * Staying this close to upstream is the point. Home is the screen most likely to drift, and a page that shares
 * upstream's structure is one an upstream change can still be read against.
 */
const Home = () => {
    const [ searchParams ] = useSearchParams();
    // A Back navigation returns the TV's focus to the card it left from (the mod Home tab remembers it), and the page's scroll elsewhere.
    // The logo and the bar's Home are plain `#/home` links, which the browser follows itself, so the router reports a Pop, as for Back;
    // such an entry has no history state, while every entry Back or Forward returns to has the router's or this mark (DetailsPage).
    // Decided once per visit: the callbacks below depend on it.
    const navigationType = useNavigationType();
    const [ isReturning ] = useState(() => navigationType === Action.Pop && window.history.state != null);
    useEffect(() => {
        if (window.history.state == null) window.history.replaceState({ jfmodVisited: true }, '');
    }, []);
    const initialTabIndex = parseInt(searchParams.get('tab') ?? '0', 10);

    const libraryMenu = useMemo(async () => ((await import('scripts/libraryMenu')).default), []);
    const mainTabsManager = useMemo(() => import('components/maintabsmanager'), []);
    const tabController = useRef<ControllerProps | null>();
    const tabControllers = useMemo<ControllerProps[]>(() => [], []);

    const documentRef = useRef<Document>(document);
    const element = useRef<HTMLDivElement>(null);
    // Set when the page unmounts: a controller still loading then is destroyed instead of mounting its rows.
    const disposed = useRef(false);
    // The controller each tab is still loading, shared by every request for that tab until it is kept.
    const pendingControllers = useRef<Record<number, Promise<ControllerProps>>>({});

    const setTitle = useCallback(async () => {
        (await libraryMenu).setTitle(null);
    }, [ libraryMenu ]);

    const getTabs = () => {
        return [{
            name: globalize.translate('Home')
        }, {
            name: globalize.translate('Favorites')
        }];
    };

    const getTabContainers = () => {
        return element.current?.querySelectorAll('.tabContent');
    };

    const getTabController = useCallback((index: number) => {
        if (index == null) {
            throw new Error('index cannot be null');
        }

        const existing = tabControllers[index];
        if (existing) return Promise.resolve(existing);
        // A tab asked for again while its controller is still loading shares that load: two controllers would both mount,
        // and only the one kept would ever be destroyed (final Pi review, P3 4).
        const loading = pendingControllers.current[index];
        if (loading) return loading;

        const tabContent = element.current?.querySelector(".tabContent[data-index='" + index + "']") as HTMLElement;

        // The app's start-up spinner has gone with what it stood for: Home's stands until Home is whole (the user, 2026-12-24).
        if (index === 0) spinner.show();
        // Slot 0 is the mod's own tab; slot 1 is upstream's Favorites, imported unchanged. They are built
        // separately because their constructors differ — upstream's shell hid that behind a dynamic import.
        const built: Promise<ControllerProps> = index === 0 ?
            // A step later, as an import was: the tab is built once its page is in place.
            Promise.resolve().then(() => {
                // The tab's own spinner goes on from here (`drawTogether`); a kept Home needs none.
                spinner.hide();
                return (takeParkedHome(tabContent) ?? new ModHomeTab(tabContent)) as unknown as ControllerProps;
            }) :
            import(/* webpackChunkName: "[request]" */ 'apps/legacy/controllers/favorites')
                .then(({ default: FavoritesTab }) => new FavoritesTab(tabContent, null) as unknown as ControllerProps);

        const kept = built.then(controller => {
            if (disposed.current) {
                // Home was left meanwhile: the page shown now may have installed its own backdrop, which must stay.
                controller.destroy?.(true);
                throw new Error('Home was left before its tab loaded');
            }
            tabControllers[index] = controller;
            return controller;
        });
        // Settled either way, the next request reads the kept controller or loads again (no `finally`: older webOS lacks it).
        const forget = () => {
            delete pendingControllers.current[index];
        };
        kept.then(forget, forget);
        pendingControllers.current[index] = kept;
        return kept;
    }, [ tabControllers ]);

    const loadTab = useCallback((index: number, previousIndex: number | null) => {
        getTabController(index).then((controller) => {
            const refresh = !controller.refreshed;

            controller.onResume({
                autoFocus: previousIndex == null && layoutManager.tv,
                refresh: refresh,
                restoreFocus: isReturning
            });

            controller.refreshed = true;
            tabController.current = controller;
        }).catch(err => {
            if (disposed.current) return;
            console.error('[Home] failed to get tab controller', err);
            // Home cannot be drawn: the bar is the way out of it.
            showBarWithHome();
        });
    }, [ getTabController, isReturning ]);

    const onTabChange = useCallback((e: { detail: { selectedTabIndex: string; previousIndex: number | null }; }) => {
        const newIndex = parseInt(e.detail.selectedTabIndex, 10);
        const previousIndex = e.detail.previousIndex;

        const previousTabController = previousIndex == null ? null : tabControllers[previousIndex];
        if (previousTabController?.onPause) {
            previousTabController.onPause();
        }

        loadTab(newIndex, previousIndex);
    }, [ loadTab, tabControllers ]);

    const onSetTabs = useCallback(async () => {
        const manager = await mainTabsManager;
        // Home may be left while the tab manager is still loading (the first visit of a session); upstream's manager has
        // no tabs element yet then, and a Resume that selects a tab on it throws.
        if (disposed.current) return;
        manager.setTabs(element.current, initialTabIndex, getTabs, getTabContainers, null, onTabChange, false);
    }, [ initialTabIndex, mainTabsManager, onTabChange ]);

    const onResume = useCallback(async () => {
        void setTitle();
        clearBackdrop();

        const currentTabController = tabController.current;

        if (!currentTabController) {
            const manager = await mainTabsManager;
            if (disposed.current) return;
            manager.selectedTabIndex(initialTabIndex);
        } else if (currentTabController?.onResume) {
            currentTabController.onResume({});
        }
        (documentRef.current.querySelector('.skinHeader') as HTMLDivElement).classList.add('noHomeButtonHeader');
    }, [ initialTabIndex, mainTabsManager, setTitle ]);

    const onPause = useCallback(() => {
        const currentTabController = tabController.current;
        if (currentTabController?.onPause) {
            currentTabController.onPause();
        }
        (documentRef.current.querySelector('.skinHeader') as HTMLDivElement).classList.remove('noHomeButtonHeader');
    }, []);

    const renderHome = useCallback(() => {
        void onSetTabs();
        void onResume();
    }, [ onResume, onSetTabs ]);

    useEffect(() => {
        if (documentRef.current?.querySelector('.headerTabs')) {
            renderHome();
        }

        return () => {
            onPause();
        };
    }, [onPause, renderHome]);

    // Leaving Home destroys every tab controller: the hero and the merged rows are React roots of their own, which removing
    // the page does not unmount, and their API listeners and query observers would outlive it (whole-review chunk 4c, P2 2).
    // The TV's Home tab is parked instead, for Back (`homeTab.ts`, `takeParkedHome`), which owns its end.
    useEffect(() => {
        disposed.current = false;
        return () => {
            disposed.current = true;
            for (const controller of tabControllers.splice(0)) {
                if (controller?.park) controller.park();
                else controller?.destroy?.(true);
            }
            tabController.current = null;
        };
    }, [tabControllers]);

    useEffect(() => {
        const doc = documentRef.current;
        if (doc) Events.on(doc, EventType.HEADER_RENDERED, renderHome);

        return () => {
            if (doc) Events.off(doc, EventType.HEADER_RENDERED, renderHome);
        };
    }, [ renderHome ]);

    return (
        <div ref={element}>
            <Page
                id='indexPage'
                className='jfmod-dsHomePage jfmod-dsPage mainAnimatedPage homePage libraryPage allLibraryPage pageWithAbsoluteTabs withTabs'
                isBackButtonEnabled={false}
                backDropType={[
                    BaseItemKind.Movie,
                    BaseItemKind.Series,
                    BaseItemKind.Book
                ]}
            >
                <div className='tabContent pageTabContent' id='homeTab' data-index='0'>
                    <div className='sections'></div>
                    <TvSettingsLink />
                </div>
                <div className='tabContent pageTabContent' id='favoritesTab' data-index='1'>
                    <div className='sections'></div>
                </div>
            </Page>
        </div>
    );
};

export default Home;
