import { DesignMenus } from './MenuPresentation';
import { beginNavigationFocus, cancelNavigationFocus } from '../utils/focusOwnership';
import React, { type FC, type KeyboardEvent, type ReactNode, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { getKeyName } from 'scripts/keyboardNavigation';
import { useLocation } from 'react-router-dom';
import { SyncPlayUserAccessType } from '@jellyfin/sdk/lib/generated-client/models/sync-play-user-access-type';
import { useApi } from 'hooks/useApi';
import { useUserViews } from 'hooks/api/useUserViews';
import { useWebConfig } from 'hooks/useWebConfig';
import layoutManager from 'components/layoutManager';
import { appRouter } from 'components/router/appRouter';
import { playbackManager } from 'components/playback/playbackmanager';
import { pluginManager } from 'components/pluginManager';
import { PluginType } from 'constants/pluginType';
import Events from 'utils/events';
import { QUERY_KEY } from 'apps/modern/features/syncPlay/hooks/api/useSyncPlayGroups';
import { useQuery } from '@tanstack/react-query';
import type { GroupInfoDto } from '@jellyfin/sdk/lib/generated-client';
import { queryClient } from 'utils/query/queryClient';
import { showBarWithHome } from '../utils/homeHold';
import { useHomeStands } from '../utils/homeStands';
import RemotePlayMenu from 'apps/modern/components/AppToolbar/menus/RemotePlayMenu';
import RemotePlayActiveMenu from 'apps/modern/components/AppToolbar/menus/RemotePlayActiveMenu';
import SyncPlayMenu from 'apps/modern/components/AppToolbar/menus/SyncPlayMenu';
import AppUserMenu from 'components/toolbar/AppUserMenu';
import BarSearch from './BarSearch';
import { NotificationsBell } from './Notifications';
import { readEnvironment, Root } from './Root';
import { Icon, type IconName } from './Icon';
import { Menu } from './Menu';

const isFavorites = (pathname: string, search: string) => pathname === '/favorites' || pathname === '/home' && new URLSearchParams(search).get('tab') === '1';
/** Home is on screen at `#/home` itself: a `#/home` link navigates nowhere, so the logo and Home ask it to come back to the top (and to its
 * Home tab). From any other `#/home?…` the link navigates. */
const isHomeShown = (pathname: string, search: string) => pathname === '/home' && search === '';
// Heard by the Home tab (integration/homeTab.ts).
const homeToTop = () => window.dispatchEvent(new Event('jfmod-home-top'));
const pageTitles = new Map([['/tv', 'Shows'], ['/movies', 'Movies'], ['/catalog/queue', 'Queue'], ['/catalog/space', 'Free Up Space'], ['/newreleases', 'New Releases'], ['/mypreferencesmenu', 'Settings'],
    ['/mypreferencesdisplay', 'Display'], ['/mypreferenceshome', 'Home'], ['/mypreferencesplayback', 'Playback'], ['/mypreferencessubtitles', 'Subtitles'],
    ['/mypreferencescontrols', 'Controls'], ['/userprofile', 'Profile'], ['/quickconnect', 'Quick Connect']]);

/** Below these many B the computer's link labels fold into icons, and then the wordmark goes (ds.t13, the user 2026-11-07:
 * "Keep the wordmark, fold the labels first"). Each keeps at least B between the links and the centred field. */
const FOLD_LABELS = 88;
const DROP_WORDMARK = 68.5;

const activate = (event: KeyboardEvent<HTMLElement>) => {
    if (getKeyName(event.nativeEvent) !== 'Enter') return;
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.click();
};

/** The TV has no other way to Shows and Movies now that Home draws no My Media row. Each carries its name beside the icon, the
 * computer bar's pill (the user, 2026-12-21: "Labels approved"; top-bar.md), the current library in primary blue. */
const TvLibraries: FC<{ pathname: string }> = ({ pathname }) => {
    const { data: views } = useUserViews();
    const primary = ['tvshows', 'movies'].map(type => views?.Items?.find(view => view.CollectionType === type)).filter(view => !!view);
    const libraryPath = (type?: string | null) => (type === 'tvshows' ? '/tv' : '/movies');
    return <>{primary.map(view => <button className={'focusable lib' + (pathname === libraryPath(view.CollectionType) ? ' on' : '')}
        key={view.Id} aria-label={view.Name ?? ''}
        onClick={event => {
            const from = window.location.hash;
            beginNavigationFocus(event.currentTarget);
            window.location.href = appRouter.getRouteUrl(view, { context: view.CollectionType });
            // Pressed on the library's own page nothing navigates, and a command left pending would own a later, unrelated page
            // change (review 2026-12-12, P3-7); the address itself says whether it moved, whatever its parameters.
            if (window.location.hash === from) cancelNavigationFocus();
        }}>
        <Icon name={view.CollectionType === 'tvshows' ? 'tv' : 'movie'} /><span className='lbl'>{view.Name}</span></button>)}</>;
};

/** The bar is shown once what it draws is known (ds.t25): the signed-in user (SyncPlay, the avatar's menu) and, on the computer and the
 * TV, the libraries their Shows and Movies come from, so it never draws without them and then makes room for them. */
const useBarWait = (phone: boolean) => {
    const { user } = useApi();
    const { isPending } = useUserViews();
    const { pathname, search } = useLocation();
    // The app opening on Home shows the bar with it (`homeTab.ts`, `drawTogether`); opening on any other page, at once.
    const opensHome = pathname === '/home' && !isFavorites(pathname, search);
    useLayoutEffect(() => {
        if (!opensHome) showBarWithHome();
    }, [opensHome]);
    return !user || (!phone && isPending) ? ' jfmod-barWait' : '';
};

const ComputerNavigation: FC = () => {
    const { pathname, search } = useLocation();
    const { data: views } = useUserViews();
    const { menuLinks } = useWebConfig();
    const [more, setMore] = useState(false);
    const closeMore = useCallback(() => setMore(false), []);
    const favorites = isFavorites(pathname, search);
    const [titleLibrary, setTitleLibrary] = useState('');
    useEffect(() => {
        setTitleLibrary('');
        const onTitle = (event: Event) => setTitleLibrary((event as CustomEvent<string>).detail);
        window.addEventListener('ds-bar-library', onTitle);
        return () => window.removeEventListener('ds-bar-library', onTitle);
    }, [pathname, search]);
    const sorted = [...views?.Items ?? []].sort((a, b) => {
        const order = (type?: string | null) => {
            if (type === 'tvshows') return 0;
            if (type === 'movies') return 1;
            return 2;
        };
        return order(a.CollectionType) - order(b.CollectionType);
    });
    const primary = [sorted.find(view => view.CollectionType === 'tvshows'), sorted.find(view => view.CollectionType === 'movies')].filter(view => !!view);
    const remaining = sorted.filter(view => !primary.includes(view));
    const onHome = (event: React.MouseEvent<HTMLAnchorElement>) => {
        // A modified click (a new tab or window) is the browser's.
        if (!isHomeShown(pathname, search) || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        homeToTop();
    };
    return <>
        <a href='#/home' className='logo focusable' aria-label='Home' onClick={onHome} /><a href='#/home' className='name' onClick={onHome}>jellyfinmod</a>
        <span className='nav'>
            <a href='#/home?tab=1' data-tip='Favorites'><span className={favorites ? 'on' : ''}><Icon name='heart' /><span className='lbl'>Favorites</span></span></a>
            {primary.map(view => {
                const viewPath = view.CollectionType === 'tvshows' ? '/tv' : '/movies';
                return <a key={view.Id} href={appRouter.getRouteUrl(view, { context: view.CollectionType })} data-tip={view.Name ?? undefined}>
                    <span className={pathname === viewPath || titleLibrary === viewPath ? 'on' : ''}>
                        <Icon name={view.CollectionType === 'tvshows' ? 'tv' : 'movie'} /><span className='lbl'>{view.Name}</span></span></a>;
            })}
        </span>
        {(remaining.length > 0 || !!menuLinks?.length) && <span className='menuhost'>
            <span className='bic focusable' role='button' tabIndex={0} aria-label='More libraries' onClick={() => setMore(value => !value)}
                onKeyDown={activate}><Icon name='down' className='icon' /></span>
            {more && <Menu label='Libraries' close={closeMore}>
                {remaining.map(view => <a className='mi' key={view.Id} href={appRouter.getRouteUrl(view, { context: view.CollectionType })} onClick={closeMore}>{view.Name}</a>)}
                {menuLinks?.map(link => <a className='mi' key={link.url} href={link.url} target='_blank' rel='noopener noreferrer'>{link.name}</a>)}
            </Menu>}
        </span>}
    </>;
};

export const Bar: FC<{ onDrawer?: React.MouseEventHandler<HTMLElement> }> = ({ onDrawer }) => {
    const { pathname, search } = useLocation();
    const { user } = useApi();
    const [anchor, setAnchor] = useState<{ kind: string; el: HTMLElement } | null>(null);
    const close = useCallback(() => setAnchor(null), []);
    const [playerInfo, setPlayerInfo] = useState(playbackManager.getPlayerInfo());
    const [clock, setClock] = useState(new Date());
    const [tv, setTv] = useState(document.documentElement.classList.contains('layout-tv'));
    const [phone, setPhone] = useState(readEnvironment().device === 'phone');
    const [scrolled, setScrolled] = useState(false);
    const [fit, setFit] = useState('');
    const barRef = useRef<HTMLDivElement>(null);
    // The closed menus, and what they ask the server for, wait for Home to stand (ip.11); the SyncPlay one reads its groups for the label.
    const stands = useHomeStands();
    const { data: groups } = useQuery<GroupInfoDto[]>({ queryKey: QUERY_KEY, enabled: false });
    const waitClass = useBarWait(phone);
    useLayoutEffect(() => {
        const measure = () => {
            const bar = barRef.current;
            if (!bar || tv || phone) {
                setFit('');
                return;
            }
            // The bar's own font is B (_golden.scss), so the thresholds follow the layout's base and --jfmod-scale.
            const base = parseFloat(getComputedStyle(bar).fontSize) || 18;
            const width = bar.getBoundingClientRect().width;
            const tablet = readEnvironment().device === 'tablet';
            setFit((tablet || width < FOLD_LABELS * base ? ' fold' : '') + (tablet || width < DROP_WORDMARK * base ? ' noname' : ''));
        };
        measure();
        window.addEventListener('resize', measure);
        return () => window.removeEventListener('resize', measure);
    }, [tv, phone]);
    useLayoutEffect(() => {
        // Home's retained tab strip needs the same space as the replacement bar above it.
        const header = document.querySelector<HTMLElement>('.skinHeader .headerTop');
        const bar = document.querySelector('.jfds .bar, .jfds .tvbar');
        if (!header || !bar) return;
        const { height, boxSizing } = header.style;
        header.style.height = `${bar.getBoundingClientRect().height}px`;
        header.style.boxSizing = 'border-box';
        return () => {
            header.style.height = height;
            header.style.boxSizing = boxSizing;
        };
    }, [tv, phone]);
    useEffect(() => {
        const header = document.querySelector<HTMLElement>('.skinHeader .headerTop');
        const previousVisibility = header?.style.visibility;
        if (header) header.style.visibility = 'hidden';
        const update = () => setPlayerInfo(playbackManager.getPlayerInfo());
        Events.on(playbackManager, 'playerchange', update);
        const timer = window.setInterval(() => setClock(new Date()), 30000);
        const layout = new MutationObserver(() => {
            setTv(document.documentElement.classList.contains('layout-tv'));
            setPhone(readEnvironment().device === 'phone');
        });
        const resized = () => setPhone(readEnvironment().device === 'phone');
        window.addEventListener('resize', resized);
        layout.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
        const scroll = (event: Event) => {
            const target = event.target;
            // A row or strip scrolled sideways (its scrollTop stays 0) says nothing about the page, so only what can scroll down counts. On the
            // TV the window alone scrolls a page, and asking a row there would lay the page out on every press.
            if (target instanceof Element && (layoutManager.tv || target.scrollHeight <= target.clientHeight || target.closest('.pmenu, .rowx, .MuiPopover-root, .vlist'))) return;
            setScrolled((target instanceof Element ? target.scrollTop : window.scrollY) > 0);
        };
        document.addEventListener('scroll', scroll, true);
        return () => {
            if (header) header.style.visibility = previousVisibility || '';
            Events.off(playbackManager, 'playerchange', update);
            clearInterval(timer);
            layout.disconnect();
            window.removeEventListener('resize', resized);
            document.removeEventListener('scroll', scroll, true);
        };
    }, []);
    const open = (kind: string, el: HTMLElement) => {
        if (kind === 'sync') void queryClient.invalidateQueries({ queryKey: QUERY_KEY });
        setAnchor({ kind, el });
    };
    const sync = user?.Policy?.SyncPlayAccess !== SyncPlayUserAccessType.None && pluginManager.ofType(PluginType.SyncPlay).length > 0;
    const favorites = isFavorites(pathname, search);
    const onArt = ['/home', '/details'].includes(pathname) && !favorites;
    const title = favorites ? 'Favorites' : (pageTitles.get(pathname) || '');
    const iconLink = (icon: IconName, label: string, kind: string) => <span className='bic focusable' role='button' tabIndex={0}
        data-tip={label} aria-label={label} data-ds-menu={kind} onClick={event => open(kind, event.currentTarget)}
        onKeyDown={activate}><Icon name={icon} className='icon' /></span>;
    const syncLabel = groups?.length ? 'SyncPlay groups available' : 'SyncPlay';
    const syncControl = sync && iconLink('people', syncLabel, 'sync');
    let leading: ReactNode;
    if (tv) {
        leading = <>
            <button className='focusable' aria-label='Back' onClick={event => {
                beginNavigationFocus(event.currentTarget);
                void appRouter.back();
            }}><Icon name='back' /></button>
            <button className='focusable' aria-label='Home' onClick={event => {
                if (isHomeShown(pathname, search)) {
                    homeToTop();
                } else {
                    beginNavigationFocus(event.currentTarget);
                    window.location.hash = '#/home';
                }
            }}><Icon name='home' /></button>
            <button className='focusable' aria-label='Favorites' onClick={event => {
                // Pressed on Favorites itself nothing navigates, and a command left pending would own a later, unrelated page change.
                if (window.location.hash !== '#/home?tab=1') beginNavigationFocus(event.currentTarget);
                window.location.hash = '#/home?tab=1';
            }}><Icon name='heart' /></button>
            <TvLibraries pathname={pathname} />
            {/* A library's own page has its name on its pill already. */}
            {title && !['/tv', '/movies'].includes(pathname) && <span className='ttl'>{title}</span>}
        </>;
    } else if (phone) {
        leading = <span className='focusable' role='button' tabIndex={0} aria-label='Open Menu' onClick={onDrawer}
            onKeyDown={activate}><Icon name='menu' className='menu' /></span>;
    } else {
        leading = <>
            {window.NativeShell && appRouter.canGoBack(pathname) && <span className='bic focusable' role='button' tabIndex={0}
                aria-label='Back' onClick={() => { void appRouter.back(); }} onKeyDown={activate}><Icon name='back' className='icon' /></span>}
            <ComputerNavigation />
        </>;
    }
    const scrollClass = scrolled ? ' glassbar' : '';
    const barClass = tv ? 'tvbar focuscontainer-x' : 'bar over focuscontainer-x' + scrollClass + fit;
    return <>
        <Root className={'barroot' + (onArt ? ' onart' : '') + waitClass}>
            <div ref={barRef} className={barClass}>
                {leading}
                {!phone && <BarSearch />}
                <span className='spacer' />
                {syncControl}
                {iconLink('cast', playerInfo?.isLocalPlayer === false ? playerInfo.deviceName || playerInfo.name || 'Cast to Device' : 'Cast to Device', 'cast')}
                {phone && <a className='bic' href='#/search' aria-label='Search'><Icon name='search' className='icon' /></a>}
                <NotificationsBell />
                <span className='avatar focusable' role='button' tabIndex={0} aria-label='User Menu' aria-controls='app-user-menu' aria-haspopup='menu'
                    onClick={event => open('user', event.currentTarget)} onKeyDown={activate}><Icon name='person' /></span>
                {tv && <span className='clock'>{clock.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</span>}
            </div>
        </Root>
        {(stands || anchor) && <DesignMenus.Provider value><SyncPlayMenu open={anchor?.kind === 'sync'} anchorEl={anchor?.el} onMenuClose={close} />
            {playerInfo && !playerInfo.isLocalPlayer ? <RemotePlayActiveMenu open={anchor?.kind === 'cast'} anchorEl={anchor?.el} onMenuClose={close} playerInfo={playerInfo} /> :
                <RemotePlayMenu open={anchor?.kind === 'cast'} anchorEl={anchor?.el} onMenuClose={close} />}
            <AppUserMenu open={anchor?.kind === 'user'} anchorEl={anchor?.el} onMenuClose={close} /></DesignMenus.Provider>}
    </>;
};
