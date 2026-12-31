import { ThemeProvider } from '@mui/material/styles';
import React, { memo, type ComponentType } from 'react';
import { Outlet, RouterProvider, createHashRouter, useLocation, type RouteObject, useSearchParams } from 'react-router-dom';

import { DASHBOARD_APP_PATHS, DASHBOARD_APP_ROUTES } from 'apps/dashboard/routes/routes';
import { APP_ROUTES as LEGACY_APP_ROUTES } from 'apps/legacy/routes/routes';
import { APP_ROUTES as MODERN_APP_ROUTES } from 'apps/modern/routes/routes';
import { WIZARD_APP_ROUTES } from 'apps/wizard/routes/routes';
import AppHeader from 'components/AppHeader';
import { PUBLIC_PATHS } from 'components/router/appRouter';
import ConnectionRequired from 'components/ConnectionRequired';
import Backdrop from 'components/Backdrop';
import layoutManager from 'components/layoutManager';
import BangRedirect from 'components/router/BangRedirect';
import ErrorBoundary from 'components/router/ErrorBoundary';
import { history as sharedHistory } from 'RootAppRouter';
import ViewManagerPage from 'components/viewManager/ViewManagerPage';
import type { RouterHistory } from 'components/router/routerHistory';
import appTheme from 'themes';
import { ThemeStorageManager } from 'themes/themeStorageManager';

import HomePage from '../routes/HomePage';
import { KeptLibraries, keepLibraries, LibraryRoute } from '../routes/KeptLibraries';
import DetailsPage, { loadTemplate, loadTitle } from '../routes/DetailsPage';

import ModAppLayout from './ModAppLayout';
import { FavoritesPage } from '../design/FavoritesPage';
import { loadPicker } from '../integration/openPicker';
import { onceHomeStands } from '../utils/homeStands';

const HomeRoute = () => {
    const [params] = useSearchParams();
    return params.get('tab') === '1' ? <FavoritesPage /> : <HomePage />;
};

/**
 * The JellyfinMod interface's router (P7.S2, §2.1).
 *
 * It is upstream's `RootAppRouter` with two differences, and no upstream file is edited to get them:
 *
 * 1. The app route table's **layout** is replaced with the JellyfinMod shell. Upstream's table is a single route
 *    object at `/*` whose children hold every screen; taking those children and giving them a different layout
 *    reuses the whole tree — `ConnectionRequired` groups, async and legacy routes, the video page, the fallback —
 *    so every stock screen keeps working and gains the shell around it.
 * 2. Mod-owned routes are added as siblings, so they replace the upstream screen of the same path.
 *
 * The Dashboard and the server wizard keep their own layouts and are imported untouched: both already carry their
 * own full navigation, and wrapping them would give the page two sets of chrome.
 */

/**
 * Paths the JellyfinMod interface owns. Anything not listed falls through to the upstream screen.
 *
 * These are nested inside upstream's app table rather than declared beside it, so they inherit the shell, the
 * sign-in requirement and the error boundary instead of restating them. React Router ranks by path specificity
 * and breaks ties by declaration order, and these are declared first, so a mod path wins over the upstream route
 * of the same name.
 */
const LegacyDisplayPreferences = () => <ViewManagerPage controller='user/display/index' view='user/display/index.html' />;

/**
 * Every page but Home loads on its own (ip.10), as upstream's own pages do, so the app's start runs only Home's code. The
 * router keeps the page shown until the next one is loaded; the pages opened most are loaded once Home stands (`preloadPages`).
 */
const page = (load: () => Promise<{ default: ComponentType }>): Pick<RouteObject, 'lazy'> =>
    ({ lazy: async () => ({ Component: (await load()).default }) });
const loadLibraryGrid = () => import('../routes/LibraryGridPage').then(({ default: Grid }) => {
    keepLibraries(Grid);
    return { default: LibraryRoute };
});
const loadSearch = () => import('../routes/SearchPage');

/** The player's page, by the names its own route loads it (`ViewManagerPage`): the first Play fetched and ran it in the press (ip.44). */
const loadPlayer = () => Promise.all([
    import(/* webpackChunkName: "playback-video-index" */ 'apps/legacy/controllers/playback/video/index'),
    import(/* webpackChunkName: "playback-video-index-html" */ 'apps/legacy/controllers/playback/video/index.html')
]);

/** One at a time, each when the browser is idle, the title page first: it is what Home opens. */
const preloadPages = () => {
    const loads: (() => Promise<unknown>)[] = [loadTitle, loadTemplate, loadPlayer, loadLibraryGrid, loadSearch, loadPicker];
    // Safari has no idle callback.
    // eslint-disable-next-line compat/compat
    const idle = window.requestIdleCallback ?? ((run: () => void) => setTimeout(run, 200));
    const next = () => {
        const load = loads.shift();
        // A load that fails is tried again when its page is opened.
        if (load) {
            idle(() => {
                load().then(next, next);
            });
        }
    };
    next();
};
onceHomeStands(preloadPages);

const MOD_ROUTES: RouteObject[] = [
    // Every layout (P7 TV shell). The page is upstream's legacy Home shape — `mainTabsManager` tabs in the header,
    // `homesections` rows, `focusManager` autofocus — so the TV layout's d-pad rules apply to it unchanged, and the
    // TV's legacy header gets Home's transparent bar from the mod's Home tab rather than from upstream's
    // `hometab.js`, which is back to its upstream text.
    { path: 'home', Component: HomeRoute },
    // Every layout: both upstream route tables resolve `search` to the same React component, so there is no
    // legacy-view or focus difference to hold this one back (P7.S6).
    { path: 'search', ...page(loadSearch) },
    // Every layout: `details` is a legacy view in both tables, and the mod route loads the same view through the
    // same view manager, so nothing about the page changes with the layout (P7.S6).
    { path: 'details', Component: DetailsPage },
    // Every layout: the administrator settings area (P7.S8). It is a mod route rather than an upstream one, so no
    // upstream route table is edited; the page itself refuses ordinary users (UX §14).
    { path: 'catalog/settings', ...page(() => import('../settings/SettingsPage')) },
    // The first-run wizard (P7.S10): the settings sections in setup order, gated on the server's readiness checks.
    { path: 'catalog/settings/setup', ...page(() => import('../settings/SetupWizardPage')) },
    // Every layout: Ratings display, every signed-in user's choice of rating sources (Phase 9, plan decision 8). A mod route,
    // so upstream's legacy display preferences page stays unedited.
    { path: 'catalog/preferences', ...page(() => import('../routes/RatingsPreferencesPage')) },
    // Every layout: what is on the disk downloads land on, for administrators (disk space); the page refuses other users.
    { path: 'catalog/space', ...page(() => import('../routes/FreeUpSpacePage')) },
    // The approved Preferences pages. Display always loads the legacy controller, which both layouts share, because the painted
    // page drives a controller's own native fields; every other page keeps its upstream route.
    { path: 'mypreferencesmenu', ...page(() => import('../design/PrefsMenu').then(({ PrefsMenu }) => ({ default: PrefsMenu }))) },
    { path: 'mypreferencesdisplay', Component: LegacyDisplayPreferences },
    // Trakt for everyone who is not an administrator (Phase 14, D189): the person's own Trakt account.
    { path: 'catalog/trakt', ...page(() => import('../routes/TraktPage')) },
    // The legacy layouts — the TV above all — browse Movies and TV on the modern React grid, the same grid the
    // modern layout reaches through upstream's own routes (PHASE7 decision 13). One grid means every grid feature
    // is built once, and upstream's legacy `movies.js` and `tvshows.js` controllers stay unedited. The modern layout
    // keeps upstream's routes, whose app bar already carries the toolbar this page renders itself.
    ...[
        { path: 'movies', ...page(loadLibraryGrid) },
        { path: 'tv', ...page(loadLibraryGrid) }
    ]
];

/**
 * Upstream's app table is `[{ path: '/*', children: [...] }]`. We depend on that shape, so say so loudly rather
 * than rendering a blank page if an upstream release changes it.
 */
const embedUpstreamApp = (routes: RouteObject[]): RouteObject => {
    const [table, ...rest] = routes;
    if (!table || rest.length > 0 || table.path !== '/*' || !table.children?.length) {
        throw new Error(
            '[JellyfinMod] The upstream app route table is not the single "/*" route this build expects. '
            + 'Re-check apps/{modern,legacy}/routes/routes.tsx after the upstream merge (PHASE7 §3.4).'
        );
    }

    // Upstream reaches its layout through `lazy` (modern) or `Component` (legacy); both are replaced here, and
    // the children are reused exactly as upstream declares them.
    return {
        path: table.path,
        Component: ModAppLayout,
        children: [
            { Component: ConnectionRequired, children: [{ Component: KeptLibraries, children: MOD_ROUTES }], ErrorBoundary },
            { element: <ConnectionRequired level='public' />, children: [{ path: 'login', ...page(() => import('../routes/SignInPage')) }], ErrorBoundary },
            ...table.children
        ]
    };
};

/** `memo`: only what reads the address is drawn again as it changes, not the theme and all under it (ip.83). */
const ModRootLayout = memo(RootShell);

const router = createHashRouter([
    {
        element: <ModRootLayout />,
        children: [
            embedUpstreamApp(layoutManager.modern ? MODERN_APP_ROUTES : LEGACY_APP_ROUTES),
            ...DASHBOARD_APP_ROUTES,
            ...WIZARD_APP_ROUTES,
            {
                path: '!/*',
                Component: BangRedirect
            }
        ]
    }
]);

/**
 * The shared history is pointed at this router, which is the one actually on screen.
 *
 * `appRouter` and `dialogHelper` both navigate through a single `history` that upstream creates alongside its own
 * router. Left alone, every navigation in this bundle would drive that router instead of this one: the address
 * bar would move, because both read the same window hash, and the mounted router would never hear about it. The
 * visible symptom is a control that appears to do nothing — signing in, for instance, authenticating and then
 * leaving the login form on screen until the page is reloaded by hand.
 *
 * Adopting rather than replacing keeps upstream's module-initialisation order exactly as it is. `appRouter` is
 * constructed at module scope and reads `history.location` while doing so, so the history has to exist before it
 * is imported — which is precisely what importing it from upstream's router guarantees.
 */
(sharedHistory as RouterHistory).adopt(router);

export const history = sharedHistory;

export default function ModAppRouter() {
    return <RouterProvider router={router} />;
}

/**
 * `AppHeader` renders the legacy `.skinHeader`, `.mainDrawer` and `.mainDrawerHandle` elements, which must exist
 * in the DOM in every layout because legacy views address them directly; `isHidden` only sets `display: none`.
 * The mod shell owns navigation outside playback. On `/video` in the legacy layouts (the TV), upstream's player shows
 * and hides the legacy header through classes, so its toolbar is not hidden there. The modern layout hides the legacy
 * header everywhere, as upstream does: its video page draws a bar of its own, and showing both doubled the player's bar.
 */
const RoutedHeader = () => {
    const location = useLocation();
    const isNewLayoutPath = Object.values(DASHBOARD_APP_PATHS)
        .some(path => location.pathname.startsWith(`/${path}`));

    return (
        <AppHeader
            isHidden={layoutManager.modern || isNewLayoutPath || location.pathname === '/login'}
            isToolbarHidden={location.pathname !== '/video' && !PUBLIC_PATHS.includes(location.pathname) && !location.pathname.startsWith('/catalog/settings')
                && !(location.pathname === '/home' && !location.search.includes('tab=1'))}
        />
    );
};

/** The outermost layout, mirroring upstream's `RootAppLayout`. */
function RootShell() {
    return (
        <ThemeProvider
            theme={appTheme}
            defaultMode='dark'
            storageManager={ThemeStorageManager}
        >
            <Backdrop />
            <RoutedHeader />

            <Outlet />
        </ThemeProvider>
    );
}
