import React, { type ComponentType, type FC, startTransition, useEffect, useMemo, useState } from 'react';
import { type Location, Outlet, UNSAFE_LocationContext as LocationContext, useLocation, useNavigationType } from 'react-router-dom';

import { LibraryRoutes } from 'apps/modern/features/libraries/constants/libraryRoutes';
import { getDefaultViewIndex } from 'apps/modern/features/libraries/utils/path';
import layoutManager from 'components/layoutManager';
import { appRouter } from 'components/router/appRouter';
import { useUserViews } from 'hooks/api/useUserViews';
import { useApi } from 'hooks/useApi';
import { LibraryTab } from 'types/libraryTab';

import { useLibrariesRead } from '../integration/librariesAhead';
import { betweenKeys } from '../utils/betweenKeys';
import { KeptPageContext } from '../utils/keptPage';

/**
 * Shows and Movies on the TV are built once, while the remote rests, and kept out of sight: a press shows a page that is there already
 * (ip.79; the user, 2026-12-31: "Is there way to hit 50-100ms per page to show everything?"). Under a title page a library stays as it was
 * left, for Back. Anywhere else it starts again, on its first posters, once the remote rests. The player's page and the settings of other
 * route tables unmount all of it, so playback has the memory.
 */

/** Set as the page's code is loaded, by its route or by the app's preloading (`ModAppRouter`). */
let Grid: ComponentType | undefined;
const waiting = new Set<() => void>();
export const keepLibraries = (page: ComponentType) => {
    Grid = page;
    for (const tell of waiting) tell();
};
const useGrid = () => {
    const [, tell] = useState(false);
    useEffect(() => {
        const loaded = () => tell(true);
        waiting.add(loaded);
        return () => {
            waiting.delete(loaded);
        };
    }, []);
    return Grid;
};

const PATHS = [{ path: '/tv', type: 'tvshows', tab: LibraryTab.Series }, { path: '/movies', type: 'movies', tab: LibraryTab.Movies }];
const libraryOf = (search: string) => new URLSearchParams(search).get('topParentId') ?? '';
/** The page a library's plain link opens is its poster grid, not a tab the viewer made its first. */
const opensGrid = (path: string, id: string, tab: LibraryTab) => LibraryRoutes.find(route => route.path === path)?.views
    .find(view => view.index === getDefaultViewIndex(path, id))?.view === tab;

const KeptLibrary: FC<{ page: ComponentType; path: string; link: string; shown: boolean; resting: boolean }> = ({ page: Page, path, link, shown, resting }) => {
    const current = useLocation();
    const navigationType = useNavigationType();
    const [turn, setTurn] = useState(0);
    // The address it was last shown at, or its plain link.
    const [at, setAt] = useState<Location>(() => (shown ? current : { pathname: path, search: link, hash: '', state: null, key: '' }));
    if (shown && at !== current) setAt(current);
    const [fresh, setFresh] = useState(!shown);
    if (shown && fresh) setFresh(false);
    useEffect(() => (resting && !fresh ? betweenKeys(() => startTransition(() => {
        setTurn(last => last + 1);
        setFresh(true);
        setAt({ pathname: path, search: link, hash: '', state: null, key: '' });
    })) : undefined), [resting, fresh, path, link]);
    // Out of sight it is not told of the addresses other pages open at, each of which drew all of it again (ip.85).
    const location = shown ? current : at;
    const [lastType, setLastType] = useState(navigationType);
    if (shown && lastType !== navigationType) setLastType(navigationType);
    const type = shown ? navigationType : lastType;
    const router = useMemo(() => ({ location, navigationType: type }), [location, type]);
    const kept = useMemo(() => ({ kept: true, shown, turn }), [shown, turn]);
    const body = useMemo(() => <Page />, [Page]);
    return <LocationContext.Provider value={router}><KeptPageContext.Provider value={kept}>{body}</KeptPageContext.Provider></LocationContext.Provider>;
};

/** The kept libraries beside the page the address names. */
const Libraries: FC = () => {
    const page = useGrid();
    const { pathname, search } = useLocation();
    const { user } = useApi();
    const { data: views } = useUserViews();
    const read = useLibrariesRead();
    /** The library built for each path, by id. */
    const [built, setBuilt] = useState<Record<string, string | undefined>>({});
    const here = PATHS.some(({ path }) => path === pathname);
    if (here && built[pathname] !== libraryOf(search)) setBuilt({ ...built, [pathname]: libraryOf(search) });
    const underTitle = pathname === '/details';

    const wanted = PATHS.map(({ path, type, tab }) => {
        const view = views?.Items?.find(item => item.CollectionType === type);
        const ready = view?.Id && read.includes(view.Id) && opensGrid(path, view.Id, tab);
        return { path, id: ready ? view.Id : undefined, link: view ? '?' + appRouter.getRouteUrl(view, { context: view.CollectionType }).split('?')[1] : '' };
    });
    // One at a time: the first whose page is not the one its link opens.
    const next = page && !underTitle ? wanted.find(({ path, id }) => path !== pathname && built[path] !== id) : undefined;
    const nextPath = next?.path;
    const nextId = next?.id;
    useEffect(() => (nextPath ? betweenKeys(() => startTransition(() => setBuilt(last => ({ ...last, [nextPath]: nextId })))) : undefined), [nextPath, nextId]);

    return <>{page && wanted.filter(({ path }) => built[path] !== undefined).map(({ path, link }) => <KeptLibrary key={`${user?.Id}${path}${built[path]}`}
        page={page} path={path} link={link} shown={path === pathname} resting={path !== pathname && !underTitle} />)}<Outlet /></>;
};

/** The layout of the mod's own routes. */
export const KeptLibraries: FC = () => (layoutManager.tv ? <Libraries /> : <Outlet />);

/** The route's own page. The TV's is one of `KeptLibraries`. */
export const LibraryRoute: FC = () => (layoutManager.tv || !Grid ? null : <Grid />);
