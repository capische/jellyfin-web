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

const Sheet: FC<{ options: DesignSheetOptions;
    choose: (id: string | null) => void }> = ({ options, choose }) => {
    const phone = useContext(DesignContext) === 'phone';
    const ref = useRef<HTMLDivElement>(null);
    useLayoutEffect(() => {
        if (ref.current?.closest('.opened')) ref.current.classList.add('open');
    }, [phone]);
    // A mod item may carry a group heading and error ink (`integration/moreMenuItem.ts`, the title's selected-version group).
    const items: (DesignSheetOptions['items'][number] & { danger?: boolean; section?: MoreMenuSection; first?: boolean })[] = Array.from(options.items);
    const ordered = [...items.filter(item => item.id !== 'delete'), ...items.filter(item => item.id === 'delete')];
    return <div ref={ref} className={'pmenu focuscontainer-y ' + (phone ? 'sheet bottom msheet' : 'mn from-top') + (options.className ? ' ' + options.className : '')} role='menu' aria-label={options.title || 'Menu'} data-ds-actionsheet=''>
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
        {ordered.map((item, index) => item.divider ? <div className='mhr' key={index} /> : <React.Fragment key={index}>
            {item.section && <div className='jfmod-menuSection'><span className='cap0'>{item.section.caption}</span>
                <span className='jfmod-menuContext'><span className='jfmod-menuLead'>{item.section.lead}</span>{item.section.rest && <small>{item.section.rest}</small>}</span></div>}
            <div className={`mi focusable${item.selected ? ' sel' : ''}${item.disabled ? ' dim' : ''}${item.id === 'delete' || item.danger ? ' redrow' : ''}${item.className ? ' ' + item.className : ''}`}
                role='menuitem' tabIndex={0} data-id={item.id == null || item.id === '' ? item.value : item.id} ref={node => {
                    if (options.focusId ? item.id === options.focusId : (item.selected && !options.titleButton) || item.first) node?.setAttribute('autofocus', '');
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
            </div></React.Fragment>)}
        {options.showCancel && <Button onClick={() => choose(null)}>{globalize.translate('ButtonCancel')}</Button>}
    </div>;
};

/** The actionSheet contract, with player cancellation resolved as an unchanged selection rather than an unhandled rejection. */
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
    return new Promise<string | null>((resolve, reject) => {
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
        mountDialog(dlg, <Sheet options={options} choose={choose} />, () => {
            backedOut = true;
            dialogHelper.close(dlg);
        }, true);
        dlg.addEventListener('closing', () => {
            closing = true;
        });
        dlg.addEventListener('close', () => {
            clearTimeout(timer);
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
