import { useQuery, useQueryClient } from '@tanstack/react-query';
import React, { type FC, type MouseEvent, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

import focusManager from 'components/focusManager';
import { playbackManager } from 'components/playback/playbackmanager';
import { useApi } from 'hooks/useApi';
import { getKeyName } from 'scripts/keyboardNavigation';

import { airedLabel, cardPath, daysAgo, missesEarlier, type NewReleaseCard, seasonsLine, stillOf } from '../hooks/useNewReleases';
import { openReleasePickerForEntry } from '../integration/openPicker';
import { useHomeStands } from '../utils/homeStands';
import { isBackKey } from '../shell/dpadModals';
import { getEntryPath, seriesEpisodePath } from '../utils/entryLinks';
import { Cloud, Icon, type IconName } from './Icon';
import { DesignContext, Root } from './Root';
import './notifications.scss';

/**
 * The notifications bar (nb.2; design approved by the user 2026-12-01, workspace reviews/notifications/; guide
 * design/guides/notifications-panel.md): a bell in the top bar with the count of unread rows, and one paper panel that slides in
 * from the right like the player's Subtitle Appearance. Opening it reads nothing (nm read state, the user 2026-12-04): a row is
 * read when it is opened, its button pressed or its Mark as Read, or with Mark All as Read; New holds the rows unread when the
 * panel opened and Earlier the rest, and a row read while it is open keeps its place. The list is read on load, every 5 minutes,
 * on window focus and whenever the library changes (its query is under the user's `JellyfinMod` key, which `LibraryChanged`
 * refreshes).
 */

interface NotificationRow {
    id: string;
    type: 'release' | 'available' | 'ready' | 'system' | 'attention';
    title: string;
    detail: string;
    createdAt: string;
    unread: boolean;
    itemId?: string;
    itemType?: string;
    seriesId?: string;
    entryId?: string;
    section?: string;
    /** A System row's own app page (`#/…`), opened instead of its Settings section. */
    href?: string;
    imageItemId?: string;
    imageType?: string;
    /** Needs Attention's mark on the picture. */
    mark?: 'failed' | 'stalled';
    /** The words of the detail drawn in the error colour (`Stopped:`, `Failed:`). */
    alert?: string;
    /** A System row's glyph; the gear without one. */
    icon?: string;
    /** A System row's code (`condition.client`, `trakt-app-refused`), so its Settings section can repeat it. */
    code?: string;
    release?: NewReleaseCard;
}

interface NotificationList {
    unreadCount: number;
    items: NotificationRow[];
    /** The server's time this list was read at; Read sends it back verbatim, so a row written since stays unread. */
    asOf?: string;
}

const KIND: Record<NotificationRow['type'], string> = {
    release: 'New Release', available: 'Available', ready: 'Ready to Watch', system: 'System', attention: 'Needs Attention'
};
/** The glyphs a System row may name (nm: storage, client, list, link, refresh); anything else is the gear. */
const SYSTEM_GLYPHS: IconName[] = ['storage', 'client', 'list', 'link', 'refresh', 'gear'];
/** The download state mark's failed `!` and stalled bars (`downloadMark.ts`), in the card mark's stroke. */
const MARKS = {
    failed: <><path d='M12 4.6V12.6' strokeWidth='4.4' /><circle cx='12' cy='19' r='2.2' fill='currentColor' stroke='none' /></>,
    stalled: <path d='M9 6V18M15 6V18' />
};
/** The panel's slide, .382 s (shared-chrome motion; the mockup). */
const SLIDE_MS = 382;

export const useNotifications = () => {
    const { api, user } = useApi();
    const stands = useHomeStands();
    return useQuery({
        queryKey: ['JellyfinMod', api?.basePath, user?.Id, 'Notifications'],
        queryFn: async ({ signal }) => (await api!.axiosInstance.get<NotificationList>(api!.basePath + '/JellyfinMod/Notifications', {
            signal, headers: api!.authorizationHeader ? { Authorization: api!.authorizationHeader } : undefined
        })).data,
        // At the app's start the bell waits for Home (ip.11).
        enabled: !!api && !!user?.Id && stands,
        // An older plugin answers 404: no bell, and it is not asked again.
        retry: false,
        refetchInterval: 5 * 60 * 1000,
        refetchOnWindowFocus: true,
        staleTime: 30_000
    });
};

/**
 * The System row of a code while it is listed (nm, READ-PROPOSAL 1a): the Settings section a row opens repeats it in its own
 * notice when the section says nothing of its own about it (Download Client, Indexers, Trakt's refused app).
 */
export const useSystemNotice = (code: string) => {
    const row = useNotifications().data?.items.find(item => item.type === 'system' && item.code === code);
    return row ? { kind: 'warn' as const, text: `${row.title}. ${row.detail}` } : null;
};

/** `12 m ago`, `2 h ago`, `Yesterday`, `3 days ago`; a release by the day it aired: `Today`. */
const ago = (row: NotificationRow) => {
    if (row.type === 'release' && row.release) {
        const days = daysAgo(row.release.airDate);
        if (days <= 0) return 'Today';
        return days === 1 ? 'Yesterday' : `${days} days ago`;
    }
    const minutes = Math.max(0, Math.round((Date.now() - Date.parse(row.createdAt)) / 60_000));
    if (minutes < 60) return `${Math.max(1, minutes)} m ago`;
    if (minutes < 24 * 60) return `${Math.round(minutes / 60)} h ago`;
    const days = Math.round(minutes / (24 * 60));
    return days === 1 ? 'Yesterday' : `${days} days ago`;
};

/** A release row's line, as the New Releases List writes it. */
const releaseLine = (card: NewReleaseCard) => (card.kind === 'season' && !missesEarlier(card) ?
    `Season ${card.seasonNumber} · all ${card.episodeCount} episodes · ${airedLabel(card.airDate)}` :
    `${seasonsLine(card)} · ${airedLabel(card.airDate)}`);

/** Where a row opens: a release its New Releases link, an episode its series on it, a title its page, System its own app page or its Settings section. */
const pathOf = (row: NotificationRow, serverId?: string | null) => {
    const server = serverId ? '&serverId=' + encodeURIComponent(serverId) : '';
    if (row.release) return cardPath(row.release, serverId);
    if (row.type === 'system' && row.href?.startsWith('#/') && !row.href.startsWith('#//')) return row.href;
    if (row.type === 'system') return '#/catalog/settings' + (row.section ? '?section=' + encodeURIComponent(row.section) : '');
    if (row.itemId && row.itemType === 'Episode' && row.seriesId) return seriesEpisodePath({ SeriesId: row.seriesId, Id: row.itemId }, serverId);
    if (row.itemId) return '#/details?id=' + encodeURIComponent(row.itemId) + server;
    if (row.entryId) return '#' + getEntryPath(row.entryId, serverId ?? undefined);
    return '#/home';
};

const Thumb: FC<{ row: NotificationRow }> = ({ row }) => {
    const { api } = useApi();
    const [failed, setFailed] = useState(false);
    let src: string | undefined;
    if (api && row.release) {
        src = stillOf(api.basePath, row.release);
    } else if (api && row.imageItemId && row.imageType) {
        src = `${api.basePath}/Items/${encodeURIComponent(row.imageItemId)}/Images/${row.imageType}?fillWidth=320&quality=90`;
    }
    let glyph: IconName = 'tv';
    if (row.type === 'system') glyph = SYSTEM_GLYPHS.find(name => name === row.icon) ?? 'gear';
    return <span className={'jfmod-nbTh' + (row.type === 'system' ? ' sys' : '')}>
        {src && !failed ? <img src={src} alt='' loading='lazy' onError={() => setFailed(true)} /> : <Icon name={glyph} />}
        {row.mark && <span className={'jfmod-nbMk glassy ' + row.mark} role='img' aria-label={row.mark === 'stalled' ? 'Stalled' : 'Failed'}>
            <svg viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth='2.3' strokeLinecap='round' strokeLinejoin='round' aria-hidden='true'>
                {MARKS[row.mark]}</svg></span>}
    </span>;
};

/** The detail, its alert words (Needs Attention's `Stopped:` or `Failed:`) in the error colour. */
const detailOf = (row: NotificationRow): React.ReactNode[] => {
    const alert = row.alert ?? '';
    const at = alert ? row.detail.indexOf(alert) : -1;
    if (at < 0) return [row.detail];
    return [row.detail.slice(0, at), <span key='err' className='err'>{alert}</span>, row.detail.slice(at + alert.length)];
};

/**
 * Needs Attention's and System's buttons, each opening a page. Administrators settle a stopped download on the Queue (Retry,
 * Remove); the person who asked for it sees it on the title page, since the Queue may be hidden from users (QueueVisibleToUsers).
 */
const pageAction = (row: NotificationRow, path: string, administrator: boolean): { icon: IconName; name: string; to: string } | null => {
    if (row.type === 'attention') return administrator ? { icon: 'client', name: 'Open Queue for', to: '#/catalog/queue' } : { icon: 'right', name: 'Open', to: path };
    if (row.type !== 'system') return null;
    return path.startsWith('#/dashboard') ? { icon: 'dash', name: 'Dashboard', to: path } : { icon: 'gear', name: 'Settings', to: path };
};

const Row: FC<{ row: NotificationRow; unread: boolean; check: boolean; close: (andThen?: () => void) => void; read: (ids: string[]) => void }> = ({
    row, unread, check, close, read
}) => {
    const { api, serverId, user } = useApi();
    const link = useRef<HTMLAnchorElement>(null);
    // Opening a row or pressing its button reads it.
    const opened = () => {
        if (unread) read([row.id]);
    };
    const path = pathOf(row, serverId);
    const label = `${row.title}`;
    let action: { icon: 'play' | 'cloud' | IconName; name: string; run: (opener: HTMLElement) => void } | null = null;
    if (row.type === 'ready' && row.itemId) {
        const itemId = row.itemId;
        action = {
            icon: 'play', name: 'Play', run: () => close(() => {
                playbackManager.play({ ids: [itemId], serverId }).catch(console.error);
            })
        };
    } else if (row.type === 'available' && row.entryId && api) {
        // The release picker on the title, as a card's Download opens it (cardGetRelease.tsx): an episode preselected.
        const nativeItemId = row.itemType === 'Episode' ? row.itemId : undefined;
        const entryId = row.entryId;
        action = {
            icon: 'cloud', name: 'Download', run: () => close(() => {
                openReleasePickerForEntry(api, entryId, { nativeItemId }).catch(console.error);
            })
        };
    } else {
        const page = pageAction(row, path, !!user?.Policy?.IsAdministrator);
        if (page) {
            action = {
                icon: page.icon, name: page.name, run: () => close(() => {
                    window.location.href = page.to;
                })
            };
        }
    }
    const onRow = (event: MouseEvent<HTMLAnchorElement>) => {
        opened();
        if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        close(() => {
            window.location.href = path;
        });
    };
    // Mark as Read: the row loses its dot and weight where it is, and its row takes the focus back.
    const markRead = () => {
        read([row.id]);
        if (link.current) focusManager.focus(link.current);
    };
    return <div className={'jfmod-nbItem' + (unread ? ' unread' : ' seen')}>
        {/* Before the row, so the row keeps its tint while the check holds the TV's focus; only on a computer or a TV (none on touch). */}
        {unread && check && <button type='button' className='jfmod-nbRc glassy focusable' aria-label={`Mark as Read: ${label}`} data-tip='Mark as Read'
            onClick={markRead}><Icon name='check' /></button>}
        <a ref={link} className='jfmod-nbRow focusable' href={path} onClick={onRow}>
            <Thumb row={row} />
            <span className='jfmod-nbTx'>
                <span className='jfmod-nbK'>{unread && <span className='dot' aria-label='Unread' />}{KIND[row.type]} · <span className='ago'>{ago(row)}</span></span>
                <span className='jfmod-nbT'>{row.title}</span>
                <span className='jfmod-nbD'>{row.release ? releaseLine(row.release) : detailOf(row)}</span>
            </span>
        </a>
        {action && <button type='button' className={'jfmod-nbAct focusable' + (action.icon === 'play' ? ' play' : '')}
            aria-label={`${action.name} ${label}`} data-tip={`${action.name} ${label}`}
            onClick={event => {
                opened();
                action?.run(event.currentTarget);
            }}>
            {action.icon === 'cloud' ? <Cloud /> : <Icon name={action.icon} />}</button>}
    </div>;
};

/** Where Left and Right go within a row: the row, its button on the right, its Mark as Read on the left. */
const across = (item: HTMLElement, active: HTMLElement, key: string) => {
    const row = item.querySelector<HTMLElement>('.jfmod-nbRow');
    if (active === row) return item.querySelector<HTMLElement>(key === 'ArrowRight' ? '.jfmod-nbAct' : '.jfmod-nbRc');
    const back = key === 'ArrowRight' ? 'jfmod-nbRc' : 'jfmod-nbAct';
    return active.classList.contains(back) ? row : null;
};

/**
 * Up and Down walk the rows, Right reaches a row's button and Left comes back; Left from an unread row reaches its Mark as Read and
 * Right returns. Up from the first row reaches the head (Mark All as Read while shown, then Close), where Left and Right move
 * between the two (the TV's remote; the computer's keys too).
 */
const step = (panel: HTMLElement, key: string) => {
    const active = document.activeElement as HTMLElement | null;
    const items = Array.from(panel.querySelectorAll<HTMLElement>('.jfmod-nbItem'));
    const item = active?.closest<HTMLElement>('.jfmod-nbItem');
    const index = item ? items.indexOf(item) : -1;
    const rowOf = (at: number) => items[at]?.querySelector<HTMLElement>('.jfmod-nbRow');
    const all = panel.querySelector<HTMLElement>('.jfmod-nbX.all');
    const closer = panel.querySelector<HTMLElement>('.jfmod-nbX:not(.all)');
    const heads: Record<string, HTMLElement | null | undefined> = { ArrowRight: active === all ? closer : null, ArrowLeft: active === closer ? all : null };
    let next: HTMLElement | null | undefined;
    if (key === 'ArrowDown') next = index < 0 ? rowOf(0) : rowOf(index + 1);
    else if (key === 'ArrowUp') next = index <= 0 ? all ?? closer : rowOf(index - 1);
    else if (item && active) next = across(item, active, key);
    else next = heads[key];
    if (!next) return;
    focusManager.focus(next);
    next.scrollIntoView({ block: 'nearest' });
};

const Panel: FC<{ list: NotificationList; bell: HTMLElement | null; onClosed: () => void; onRead: (ids: string[] | null) => Promise<boolean> }> = ({
    list, bell, onClosed, onRead
}) => {
    const device = useContext(DesignContext);
    const ref = useRef<HTMLElement>(null);
    const [shown, setShown] = useState(false);
    // What was read while the panel is open: those rows lose their dot and weight where they are (nm read state).
    const [readIds, setReadIds] = useState<ReadonlySet<string>>(() => new Set());
    const [allRead, setAllRead] = useState(false);
    const isUnread = (row: NotificationRow) => row.unread && !allRead && !readIds.has(row.id);
    // A read the server refused is undone, so a row never looks read while the bell still counts it (nm review P2).
    const unreadAgain = useCallback((ids: string[]) => {
        setReadIds(previous => new Set([...previous].filter(id => !ids.includes(id))));
    }, []);
    const read = useCallback((ids: string[]) => {
        setReadIds(previous => new Set([...previous, ...ids]));
        void onRead(ids).then(saved => {
            if (!saved) unreadAgain(ids);
        });
    }, [onRead, unreadAgain]);
    const readAll = () => {
        setAllRead(true);
        void onRead(null).then(saved => {
            if (!saved) setAllRead(false);
        });
        const closer = ref.current?.querySelector<HTMLElement>('.jfmod-nbX:not(.all)');
        if (closer) focusManager.focus(closer);
    };
    const closing = useRef(false);
    const close = useCallback((andThen?: () => void) => {
        if (closing.current) return;
        closing.current = true;
        setShown(false);
        // A row's own target (a page, playback, the picker) goes first; Close, Esc, Back and a click outside give the bell its focus back.
        if (andThen) {
            andThen();
        } else if (bell?.isConnected) {
            focusManager.focus(bell);
        }
        window.setTimeout(onClosed, device === 'tv' ? 0 : SLIDE_MS);
    }, [bell, device, onClosed]);
    useLayoutEffect(() => {
        const panel = ref.current;
        if (!panel) return;
        // Drawn off screen first, then slid in.
        panel.getBoundingClientRect();
        const frame = requestAnimationFrame(() => setShown(true));
        const first = panel.querySelector<HTMLElement>('.jfmod-nbRow') ?? panel.querySelector<HTMLElement>('.jfmod-nbX');
        if (first) focusManager.focus(first);
        const key = (event: KeyboardEvent) => {
            const name = getKeyName(event);
            if (isBackKey(name)) {
                event.preventDefault();
                event.stopPropagation();
                close();
                return;
            }
            if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(name)) {
                event.preventDefault();
                event.stopPropagation();
                step(panel, name);
            }
        };
        const outside = (event: Event) => {
            const target = event.target as Node;
            if (!panel.contains(target) && !bell?.contains(target)) close();
        };
        document.addEventListener('keydown', key, true);
        document.addEventListener('pointerdown', outside);
        return () => {
            cancelAnimationFrame(frame);
            document.removeEventListener('keydown', key, true);
            document.removeEventListener('pointerdown', outside);
        };
    }, [bell, close]);
    // The groups as the panel opened: New the rows unread then, Earlier the rest, each newest first.
    const fresh = list.items.filter(row => row.unread);
    const earlier = list.items.filter(row => !row.unread);
    // Mark as Read on a computer or a TV only: nothing hovers on a touch screen, where opening a row reads it.
    const check = device === 'computer' || device === 'tv';
    const anyUnread = list.items.some(isUnread);
    return createPortal(<Root className='jfmod-nbRoot'>
        {/* A tap on the scrim is a tap outside the panel, which closes it. */}
        {device === 'phone' && <div className={'jfmod-nbScrim' + (shown ? ' in' : '')} />}
        <section ref={ref} className={'jfmod-nb focuscontainer-y' + (shown ? ' in' : '')} role='dialog' aria-label='Notifications'>
            <div className='jfmod-nbHead'>
                <b>Notifications</b><small>{list.items.length ? 'Last 30 days' : ''}</small>
                {anyUnread && <button type='button' className='jfmod-nbX all focusable' aria-label='Mark All as Read' data-tip='Mark All as Read'
                    onClick={readAll}><Icon name='doneAll' /></button>}
                <button type='button' className='jfmod-nbX focusable' aria-label='Close' onClick={() => close()}><Icon name='close' /></button>
            </div>
            <div className='jfmod-nbList'>
                {list.items.length === 0 && <div className='jfmod-nbEmpty'>
                    <Icon name='bell' /><b>Nothing new</b>
                    <p>New episodes, finished downloads and releases found for what you want show here.</p>
                </div>}
                {fresh.length > 0 && <div className='jfmod-nbCap'>New</div>}
                {fresh.map(row => <Row key={row.id} row={row} unread={isUnread(row)} check={check} close={close} read={read} />)}
                {earlier.length > 0 && <div className='jfmod-nbCap'>Earlier</div>}
                {earlier.map(row => <Row key={row.id} row={row} unread={false} check={check} close={close} read={read} />)}
            </div>
        </section>
    </Root>, document.body);
};

/** The bell, just before the avatar on every layout, with the count of unread rows, and its panel. */
export const NotificationsBell: FC = () => {
    const { api, user } = useApi();
    const queryClient = useQueryClient();
    const { data, isError } = useNotifications();
    const ref = useRef<HTMLButtonElement>(null);
    // The list as it was when the panel opened: its groups stay until it closes.
    const [open, setOpen] = useState<NotificationList | null>(null);
    const closed = useCallback(() => setOpen(null), []);
    useEffect(() => () => setOpen(null), []);
    const asOf = open?.asOf;
    // Rows read (ids), or every row (null): up to the shown list's own asOf, so a row written since stays unread (Codex review of nb, P2 2).
    const readNow = useCallback(async (ids: string[] | null): Promise<boolean> => {
        const key = ['JellyfinMod', api?.basePath, user?.Id, 'Notifications'];
        // A read still under way would bring the old count back over the new one (P3 5): stopped first, read again after.
        await queryClient.cancelQueries({ queryKey: key });
        // The rows this read takes from unread, so a refused save gives them back to whichever panel is open by then (nm re-review P2).
        const taken = new Set((queryClient.getQueryData<NotificationList>(key)?.items ?? [])
            .filter(row => row.unread && (!ids || ids.includes(row.id))).map(row => row.id));
        queryClient.setQueryData<NotificationList>(key, previous => {
            if (!previous) return previous;
            const items = previous.items.map(row => (!ids || ids.includes(row.id) ? { ...row, unread: false } : row));
            return { ...previous, items, unreadCount: items.filter(row => row.unread).length };
        });
        if (!api) return false;
        try {
            await api.axiosInstance.post(api.basePath + '/JellyfinMod/Notifications/Read', ids ? { ids } : null, {
                params: asOf ? { asOf } : undefined,
                headers: api.authorizationHeader ? { Authorization: api.authorizationHeader } : undefined
            });
            return true;
        } catch (error) {
            console.error(error);
            const giveBack = (list: NotificationList): NotificationList => {
                const items = list.items.map(row => (taken.has(row.id) ? { ...row, unread: true } : row));
                return { ...list, items, unreadCount: items.filter(row => row.unread).length };
            };
            // In the cache too, so a panel opened before the refetch lands copies them unread (nm re-review 2, P2).
            queryClient.setQueryData<NotificationList>(key, previous => previous && giveBack(previous));
            setOpen(shown => shown && giveBack(shown));
            return false;
        } finally {
            void queryClient.invalidateQueries({ queryKey: key });
        }
    }, [api, user, queryClient, asOf]);
    // One read at a time, so a refused read is given back before a later one starts and never undoes it (nm re-review 3, P2).
    const reads = useRef<Promise<unknown>>(Promise.resolve());
    const onRead = useCallback((ids: string[] | null) => {
        const run = reads.current.then(() => readNow(ids));
        reads.current = run;
        return run;
    }, [readNow]);
    // The bell stands from the bar's first frame while its read waits for Home (ip.11), so nothing beside it moves when the count comes
    // (ds.t25), and no press lands on it, nor the remote's focus, before there is a list to open; a plugin that has no notifications
    // (an older one answers 404) takes it away.
    if (!data && isError) return null;
    const count = data?.unreadCount;
    let countLabel = '';
    if (count) countLabel = count > 99 ? '99+' : String(count);
    return <>
        <button ref={ref} type='button' className={'bic jfmod-nbBell' + (data ? ' focusable' : '') + (open ? ' on' : '')} disabled={!data} aria-expanded={!!open}
            aria-label={'Notifications' + (count ? `, ${count} unread` : '')} data-tip='Notifications' onClick={() => {
                if (!open && data) setOpen(data);
            }}>
            <Icon name='bell' className='icon' />{countLabel && <span className='jfmod-nbCnt'>{countLabel}</span>}
        </button>
        {open && <Panel list={open} bell={ref.current} onClosed={closed} onRead={onRead} />}
    </>;
};

/**
 * The same bell on the pages that keep the original toolbar, JellyfinMod Settings (the user, 2026-12-03: "We need notification icon
 * here too"), in its own design root. Computer and phone draw it among the toolbar's buttons; the TV's legacy header, which hides
 * its right side on Settings, gets it at the end of its top row (`header`).
 */
export const ToolbarBell: FC<{ header?: boolean }> = ({ header }) => {
    const [host, setHost] = useState<Element | null>(null);
    useEffect(() => {
        if (!header) return;
        // libraryMenu draws the header once, at start; wait for it if this page came first.
        const find = () => document.querySelector('.skinHeader .headerTop');
        setHost(find());
        const wait = window.setInterval(() => {
            const found = find();
            if (!found) return;
            setHost(found);
            window.clearInterval(wait);
        }, 500);
        return () => window.clearInterval(wait);
    }, [header]);
    const bell = <Root className='jfmod-nbTool'><NotificationsBell /></Root>;
    if (!header) return bell;
    return host ? createPortal(bell, host) : null;
};
