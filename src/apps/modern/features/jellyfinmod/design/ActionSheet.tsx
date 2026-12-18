/* eslint-disable @typescript-eslint/naming-convention -- upstream material icon IDs are an external API. */
/* eslint-disable react/no-array-index-key -- the imperative API mounts one immutable option list per root. */
import React, { type FC, useContext, useLayoutEffect, useRef } from 'react';
import dialogHelper from 'components/dialogHelper/dialogHelper';
import type { Options } from 'components/actionSheet/actionSheet';
import globalize from 'lib/globalize';
import { DesignContext } from './Root';
import { Button } from './Controls';
import { icons } from './icons';
import { menuIcons } from './menuIcons';
import { mountDialog } from './dialogHost';
import { menuPosition } from './menuPosition';
import { Icon } from './Icon';
import { titleCase } from './titleModel';
import type { MoreMenuSection } from '../integration/moreMenuItem';
import { createDraft, type SubtitleDraft } from '../integration/subtitleStyle';
import { StyleColumn, type StyleKeys } from './SubtitleStyle';

const aliases: Record<string, string> = {
    play_arrow: 'play', play_circle: 'play', shuffle: 'shuffle', playlist_add: 'add', add: 'add',
    collections: 'coll', library_add: 'coll', link: 'link', file_download: 'download', download: 'download',
    edit: 'edit', info: 'info', refresh: 'refresh', star: 'star', schedule: 'clock', timer: 'clock',
    delete: 'trash', delete_forever: 'trash', dashboard: 'dash', arrow_back: 'back', settings: 'gear',
    aspect_ratio: 'ratio', speed: 'speed', high_quality: 'hd', assessment: 'stats', repeat: 'repeat',
    subtitles: 'subs', audiotrack: 'audio', cloud_download: 'cloud', photo: 'image', image: 'image',
    favorite: 'heart', person: 'person', check: 'check', close: 'close', stop: 'close', swap_horiz: 'swap'
};
const paths: Record<string, string> = { ...icons, ...menuIcons, download: menuIcons.down };
const playerIcons: Record<string, string> = { aspectratio: 'ratio', playbackrate: 'speed', quality: 'hd', repeatmode: 'repeat', suboffset: 'subs', subtitleappearance: 'subs', stats: 'stats', 'jfmod-previousepisode': 'previous' };

export const MenuIcon: FC<{ name: string }> = ({ name }) => <svg viewBox='0 0 24 24' aria-hidden='true'><path d={paths[aliases[name] || name] || menuIcons.info} /></svg>;

/** The mod's own additions to upstream's options: the TV server list (server-list.md) is centred over the scrim, focuses an item
 * other than the selected one, keeps its labels' case and sizes its rows. */
export type DesignSheetOptions = Omit<Options, 'items'> & {
    items: (Options['items'][number] & { keepCase?: boolean; className?: string; danger?: boolean })[];
    centered?: boolean;
    className?: string;
    focusId?: string;
};

/** The Subtitles list's Style column (ss.3, SubtitleStyle.tsx): its draft, its keys (taken before the dialog's), what the gear opens,
 * and where the list opens: on the current track, or on the gear when the panel the gear opened closes. */
type StyleHooks = { draft: SubtitleDraft; more: () => void; start: 'tracks' | 'more'; keys: StyleKeys };

/** The row the list opens on. The Subtitles list opens on the current track (its Subtitle Appearance button is the Style column's
 * gear), or on the gear when the panel closes. */
const autofocusItem = (options: DesignSheetOptions, item: DesignSheetOptions['items'][number] & { first?: boolean }, style?: StyleHooks) => {
    if (style?.start === 'more') return false;
    if (options.focusId) return item.id === options.focusId;
    return (item.selected && (!options.titleButton || !!style)) || !!item.first;
};

const Sheet: FC<{ options: DesignSheetOptions; tracks?: boolean;
    choose: (id: string | null) => void; style?: StyleHooks }> = ({ options, tracks, choose, style }) => {
    const phone = useContext(DesignContext) === 'phone';
    const ref = useRef<HTMLDivElement>(null);
    useLayoutEffect(() => {
        if (ref.current?.closest('.opened')) ref.current.classList.add('open');
    }, [phone]);
    // A mod item may carry a group heading and error ink (`integration/moreMenuItem.ts`, the title's selected-version group).
    const items: (DesignSheetOptions['items'][number] & { danger?: boolean; section?: MoreMenuSection; first?: boolean })[] = Array.from(options.items);
    const ordered = [...items.filter(item => item.id !== 'delete'), ...items.filter(item => item.id === 'delete')];
    const rows = ordered.map((item, index) => item.divider ? <div className='mhr' key={index} /> : <React.Fragment key={index}>
        {item.section && <div className='jfmod-menuSection'><span className='cap0'>{item.section.caption}</span>
            <span className='jfmod-menuContext'><span className='jfmod-menuLead'>{item.section.lead}</span>{item.section.rest && <small>{item.section.rest}</small>}</span></div>}
        <div className={`mi focusable${item.selected ? ' sel' : ''}${item.disabled ? ' dim' : ''}${item.id === 'delete' || item.danger ? ' redrow' : ''}${item.className ? ' ' + item.className : ''}`}
            role='menuitem' tabIndex={0} data-id={item.id == null || item.id === '' ? item.value : item.id} ref={node => {
                if (autofocusItem(options, item, style)) node?.setAttribute('autofocus', '');
            }}
            aria-disabled={item.disabled} title={item.title} onClick={() => {
                const id = item.id == null || item.id === '' ? item.value : item.id;
                if (!item.disabled) choose(id == null ? null : String(id));
            }}
            onKeyDown={event => {
                if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    event.currentTarget.click();
                }
            }}>
            {(item.icon || playerIcons[item.id || '']) && !(item.icon === 'check' && item.selected) && <MenuIcon name={item.icon || playerIcons[item.id || '']} />}
            <span className='tx0'>{item.keepCase ? item.name : titleCase(item.name || item.textContent || item.innerText || '')}{item.secondaryText && <small>{item.secondaryText}</small>}</span>
            {item.asideText && <span className='sub'>{item.asideText}</span>}
            {['aspectratio', 'playbackrate', 'quality', 'repeatmode'].includes(item.id || '') && <Icon name='right' className='nx' />}
        </div></React.Fragment>);
    // The Subtitles list splits in two: the tracks, which scroll on their own, and the Style column (ss.3, SubtitleStyle.tsx).
    if (style) {
        return <div ref={ref} className={'pmenu focuscontainer-y open jfmod-ssList ' + (phone ? 'sheet bottom msheet' : 'mn from-top')} role='menu'
            aria-label={options.title || 'Menu'} data-ds-actionsheet=''>
            {phone && <span className='sgrab' />}
            <div className='jfmod-ssCol'><div className='jfmod-ssHead'><span className='cap0'>{options.title}</span></div><div className='jfmod-ssTracks'>{rows}</div></div>
            <div className='jfmod-ssRule' />
            <StyleColumn draft={style.draft} keys={style.keys} more={style.more} gearFirst={style.start === 'more'} />
        </div>;
    }
    return <div ref={ref} className={'pmenu focuscontainer-y ' + (phone ? 'sheet bottom msheet' : 'mn from-top') + (tracks ? ' jfmod-trackList' : '') + (options.className ? ' ' + options.className : '')} role='menu' aria-label={options.title || 'Menu'} data-ds-actionsheet=''>
        {phone && <span className='sgrab' />}
        {options.title && <span className='cap0'>{options.title}</span>}
        {options.titleButton && <><div className='mi focusable' role='menuitem' tabIndex={0} aria-label={options.titleButton.title}
            ref={node => {
                if (!options.items.some(item => item.selected)) node?.setAttribute('autofocus', '');
            }}
            onClick={() => choose(options.titleButton?.id || null)} onKeyDown={event => {
                if (event.key === 'Enter') event.currentTarget.click();
            }}>
            <MenuIcon name={options.titleButton.icon} /><span className='tx0'>{options.titleButton.title}</span></div><div className='mhr' /></>}
        {options.text && <p className='mnote'>{options.text}</p>}
        {rows}
        {options.showCancel && <Button onClick={() => choose(null)}>{globalize.translate('ButtonCancel')}</Button>}
    </div>;
};

/** The actionSheet contract, with player cancellation resolved as an unchanged selection rather than an unhandled rejection. */
/** Player lists open now; the player's title hides while any is. */
let playerMenus = 0;

export const showDesignSheet = (options: DesignSheetOptions) => {
    const dlg = dialogHelper.createDialog({ removeOnClose: true, scrollY: false, enableHistory: options.enableHistory });
    const requestedAnchor = options.positionTo || document.activeElement;
    // Upstream's track lists open from its own buttons: visible on the TV (pb.1), hidden behind the combined control on the
    // iPhone and iPad, which is then the visible opener.
    const trackButton = requestedAnchor?.matches('.btnAudio, .btnSubtitles') ? requestedAnchor as HTMLElement : null;
    const playerTracks = trackButton?.closest('.jfmod-dsPlayer')?.querySelector<HTMLElement>('.jfmod-pcTracks');
    const trackParent = trackButton?.dataset.jfmodTrackParent;
    if (trackButton) delete trackButton.dataset.jfmodTrackParent;
    const secondary = !!trackButton && options.title === globalize.translate('SecondarySubtitles');
    const anchor = trackButton && !trackButton.getClientRects().length ? playerTracks ?? requestedAnchor : requestedAnchor;
    let selected: string | null = null;
    let closing = false;
    let backedOut = false;
    let resolved = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const returnToTrackParent = () => {
        if (!backedOut || !trackButton) return;
        if (secondary) {
            trackButton.dataset.jfmodTrackParent = trackParent ?? 'player';
            setTimeout(() => trackButton.click(), 0);
        } else if (trackParent === 'combined' && playerTracks?.isConnected) {
            // The parent comes back with the ring on the entry the viewer went into (the TV mockup's idea 4c, 2026-12-12).
            playerTracks.dataset.jfmodTrackReturn = trackButton.matches('.btnAudio') ? 'audio' : 'subtitles';
            setTimeout(() => playerTracks.click(), 0);
        }
    };
    // The Subtitles list (its Subtitle Appearance button) draws the Style column instead, the button its gear (ss.3, SubtitleStyle.tsx).
    const subtitleStyle = !!trackButton?.matches('.btnSubtitles') && !secondary && options.titleButton?.id === 'subtitleappearance';
    const styleStart = trackButton?.dataset.jfmodStyleOpen === 'more' ? 'more' : 'tracks';
    if (trackButton) delete trackButton.dataset.jfmodStyleOpen;
    return new Promise<string | null>((resolve, reject) => {
        const style: StyleHooks | undefined = subtitleStyle && trackButton ? { draft: createDraft(), start: styleStart, keys: {}, more: () => {
            // The gear opens the panel through the list's own answer; the panel's Back comes back here, to the gear (playback/video/index.js).
            style?.draft.revert();
            trackButton.dataset.jfmodStyleReturn = 'more';
            choose(options.titleButton?.id || null);
        } } : undefined;
        const choose = (id: string | null) => {
            if (closing) return;
            selected = id;
            if (id === 'secondarysubtitle' && trackButton) trackButton.dataset.jfmodTrackParent = trackParent ?? 'player';
            if (id !== null && options.resolveOnClick && (!Array.isArray(options.resolveOnClick) || options.resolveOnClick.includes(id))) {
                resolved = true;
                resolve(id);
            }
            dialogHelper.close(dlg);
        };
        mountDialog(dlg, <Sheet options={options} tracks={!!trackButton} choose={choose} style={style} />, () => {
            backedOut = true;
            dialogHelper.close(dlg);
        }, true, style && (name => style.keys.handle?.(name) ?? false));
        dlg.addEventListener('closing', () => {
            closing = true;
        });
        dlg.addEventListener('close', () => {
            clearTimeout(timer);
            // A previewed size or colour that was never confirmed goes back however the list closes.
            style?.draft.revert();
            if (resolved) return;
            if (selected === null) {
                if (anchor?.closest('.jfmod-dsPlayer')) {
                    if (trackButton) {
                        // A direct one-list opener has no intermediate parent. Secondary Subtitles returns to the primary list.
                        returnToTrackParent();
                        const current = options.items.find(item => item.selected);
                        const unchanged = current?.id ?? current?.value;
                        // With no selected row there is no unchanged selection to report. The dismissal is then the explicit
                        // "nothing chosen" answer, null, as for the player's other menus: the player's track handlers return on
                        // it before they read an index (playback/video/index.js), where a rejection had no handler in their
                        // chain and a made-up id reached the player as NaN (review 2026-12-12, P3-6).
                        resolve(unchanged ?? null);
                    } else if (anchor instanceof HTMLSelectElement) {
                        // An emby-select writes back whatever the sheet answers (emby-select.js), so a dismissed list answers the
                        // select's unchanged value: null blanked the subtitle appearance field it came from (sa.1).
                        resolve(anchor.value);
                    } else {
                        // Player menus have no cancellation action; let their native promise chains finish normally.
                        resolve(null);
                    }
                } else {
                    reject(new Error('ActionSheet closed without resolving'));
                }
            } else {
                options.callback?.(selected);
                resolve(selected);
            }
        }, { once: true });
        dlg.addEventListener('open', () => {
            const position = () => {
                const root = dlg.querySelector<HTMLElement>('.jfds');
                const sheet = dlg.querySelector<HTMLElement>('.pmenu');
                if (!root || !sheet) return;
                if (root.classList.contains('dev-phone')) {
                    sheet.style.removeProperty('top');
                    sheet.style.removeProperty('left');
                } else if (options.centered) {
                    // The same place every time, over the scrim: the list may open with no opener (server-list.md).
                    sheet.style.top = Math.round((window.innerHeight - sheet.offsetHeight) / 2) + 'px';
                    sheet.style.left = Math.round((window.innerWidth - sheet.offsetWidth) / 2) + 'px';
                } else if (anchor) {
                    const pos = menuPosition(anchor, sheet);
                    sheet.style.top = pos.top + 'px';
                    sheet.style.left = pos.left + 'px';
                }
                const backdrop = (dlg as HTMLElement & { backdrop?: HTMLElement }).backdrop;
                if (backdrop) backdrop.style.opacity = root.classList.contains('dev-phone') || options.centered ? '0.618' : '0';
            };
            position();
            if (anchor?.closest('.jfmod-dsPlayer')) {
                // The player's title steps aside under every glass list, so no text shows through it (the mockup, round 2;
                // menus.md). Counted, since a sublist opens before the list it replaces has closed.
                playerMenus++;
                document.documentElement.classList.add('jfmod-playerMenuOpen');
                dlg.addEventListener('close', () => {
                    playerMenus--;
                    if (!playerMenus) document.documentElement.classList.remove('jfmod-playerMenuOpen');
                }, { once: true });
            }
            window.addEventListener('resize', position);
            const observer = new MutationObserver(position);
            const root = dlg.querySelector('.jfds');
            if (root) observer.observe(root, { attributes: true, attributeFilter: ['class', 'data-theme'] });
            dlg.addEventListener('close', () => {
                window.removeEventListener('resize', position);
                observer.disconnect();
            }, { once: true });
        }, { once: true });
        if (options.timeout) timer = setTimeout(() => dialogHelper.close(dlg), options.timeout);
        void dialogHelper.open(dlg).catch(reject);
    });
};

/* eslint-enable react/no-array-index-key */
/* eslint-enable @typescript-eslint/naming-convention */
