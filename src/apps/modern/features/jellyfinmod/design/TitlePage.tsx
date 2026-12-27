import type { BaseItemDto, BaseItemPerson, MediaSourceInfo } from '@jellyfin/sdk/lib/generated-client';
import type { Api } from '@jellyfin/sdk/lib/api';
import { queryOptions, useQuery } from '@tanstack/react-query';
import { useApi } from 'hooks/useApi';
import React, { type FC, startTransition, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { queryClient } from 'utils/query/queryClient';
import { createPortal, flushSync } from 'react-dom';
import { appHost } from 'components/apphost';
import globalize from 'lib/globalize';
import layoutManager from 'components/layoutManager';
import { AppFeature } from 'constants/appFeature';
import { hasRatedLink, nativeRatingTitle } from '../utils/ratingLinks';
import { entryDetailQuery, entryIdQuery } from '../hooks/useEntries';
import NativeRatingsLine from '../components/NativeRatingsLine';
import focusManager from 'components/focusManager';
import inputManager from 'scripts/inputManager';
import { useTogglePlayedMutation } from 'apps/modern/features/libraries/hooks/api/useTogglePlayed';
import { EventType } from 'constants/eventType';
import Events from 'utils/events';
import { Head } from './Head';
import { watchedLabel, watchedDate } from '../utils/watched';
import RatingIcon from '../components/RatingIcon';
import { Root, DesignContext, quietLook, redesignedPage } from './Root';
import { Icon, Cloud, Clock, type IconName } from './Icon';
import { backdropBlur } from './imageReveal';
import { Poster } from './Poster';
import { Dialog } from './Dialog';
import { Button } from './Controls';
import { DownloadMark } from './StateMark';
import { TitleRow as Section } from './TitleRow';
import { TrackField, ChooseRow } from './TrackField';
import { hasEpisodeRow, itemFacts, itemText, readSections, readTitle, runTitleCommand, titleShows, type TitleCard, type TitleCommand, type TitleText, type InlinePart, type TitleTrack } from './titleModel';
import { itemCommands, shareUserData, shownSource, TITLE_OWN_USERDATA, type OwnUserData, type RowCommands } from './titleCommands';
import { useViewShown } from '../components/NativeEntryDetails';
import { followEpisode } from '../integration/followEpisode';
import { DesignMediaMarks, QuietTrack, videoQuiet } from './MediaMarks';
import { fileSources, findSource, linesOfSize, sameItemId, streamMarks } from '../constants/versions';
import { mainVideoStream } from '../constants/videoRange';
import { DOWNLOAD_ANCHORS, type MoreMenuItem, registerMoreMenuItem } from '../integration/moreMenuItem';
import { getLanguageNames } from '../api/modApi';
import { TrackLanguage, TrackText, TRACKS_FINAL } from '../components/TrackDropdown';
import { ActionsPlaceholder, CastPlaceholder, RatingsPlaceholder, TextPlaceholder, TrackPlaceholder } from './TitlePlaceholder';
import { formatBytes } from '../constants/queue';
import { rememberCommandOpener } from '../integration/commandOpener';
import { deviceMediaSource } from '../integration/deviceSource';
import { openingStep } from '../integration/openingLog';
import { afterLayout } from '../utils/afterLayout';
import { PLAYBACK_FAILED, type PlaybackFailure } from '../integration/playbackStart';
import { usePlayedAction, type PlayedItem } from '../hooks/usePlayedAction';
import { titleStands } from '../integration/afterTitle';
import { betweenKeys } from '../utils/betweenKeys';
import { titleVisit } from '../integration/titleVisit';
import { ServerConnections } from 'lib/jellyfin-apiclient';
import { createFocusOwnership, type FocusOwnership } from '../utils/focusOwnership';
import { useSeriesEpisodes, useLiveEpisode, SeriesMainButton, SeriesPlayTime, seriesHasMain, EpisodeStrip, LoadingRow, episodePath, inFlight, GuestStars, episodeWords, episodeLabel, episodeItemQuery, glideMs, type SeriesEpisode, type SeriesModel } from './SeriesEpisodes';
import { useInsideFit, PlayFill, PlaySmall, PlayTime, PillLines, usePlayTime, runtimeText, partWay, playPercent, playWord, resumeTicks } from './playParts';
import { About, Credits, FactsLine, useFlowWindow, useNarrowComputer, useFitLines, type AboutFile } from './TitleAbout';

const slots = new WeakMap<HTMLElement, Map<string, HTMLDivElement>>();
/** Keep controller portals and their focus/state alive when head changes structure on a layout switch. `children` stand while it is empty. */
const slotNode = (view: HTMLElement, name: string) => {
    let own = slots.get(view);
    if (!own) {
        own = new Map();
        slots.set(view, own);
    }
    let node = own.get(name);
    if (!node) {
        node = document.createElement('div');
        node.dataset.dsSlot = name;
        own.set(name, node);
    }
    return node;
};
const Slot: FC<{ view: HTMLElement; name: string; className?: string; children?: React.ReactNode }> = ({ view, name, className, children }) => {
    const target = slotNode(view, name);
    return <div className={className} ref={host => {
        if (!host || target.parentElement === host) return;
        const old = target.closest('.meta');
        const next = host.closest('.meta');
        if (old && next) for (const cls of ['jfmod-ratings-hideStar', 'jfmod-ratings-hideCritic']) next.classList.toggle(cls, old.classList.contains(cls));
        host.insertBefore(target, host.firstChild);
    }}>{children}</div>;
};

const Inline: FC<{ parts: InlinePart[]; underline?: boolean }> = ({ parts, underline }) => <>{parts.map(part => part.href || part.command ?
    <a key={part.key} className='focusable' href={part.href || '#'} target={part.target} rel={part.target === '_blank' ? 'noreferrer' : undefined}
        onClick={event => {
            if (part.command) {
                event.preventDefault();
                part.command.click();
            }
        }}>{underline ? <u>{part.text}</u> : part.text}</a> : <React.Fragment key={part.key}>{part.text}</React.Fragment>)}</>;

/** ds.js's `Genres: <b>Comedy</b>`: the label is the source's first part when it ends in a colon. */
const Labelled: FC<{ parts: InlinePart[]; label?: string }> = ({ parts, label }) => {
    const labelled = parts[0]?.text.endsWith(': ');
    return <>{(labelled || label) && <span className='jfmod-titleFactLabel'>{labelled ? parts[0].text.replace(/: $/, '') : label}</span>}<b><Inline parts={labelled ? parts.slice(1) : parts} /></b></>;
};

/**
 * The description's line allowance and whether it fits its room: the TV at 4 lines (TVR34, the user 2026-12-13; was 2, round 6c),
 * a narrow computer at 2, others at 3; round 7d's fit cuts a series page further; a movie on a computer shows it whole, with no
 * "more" (the user, 2026-11-25: the hero grows with it); a window narrower than 4:3 flows.
 */
export const fitOf = (redesign: boolean, type: string | undefined, view: { tv: boolean; narrow: boolean; flow: boolean }) => {
    const movie = redesign && !view.flow && !view.tv && !view.narrow && type === 'Movie';
    if (movie) return { base: 99, fits: false };
    let base = 3;
    if (redesign && view.tv) base = 4;
    else if (redesign && view.narrow) base = 2;
    return { base, fits: redesign && !view.flow && hasEpisodeRow(type) };
};

/** What a cut text's dialog shows on the TV: the title, its tagline and the whole text (TVR34). */
interface ClampFull { title: string; tagline?: string; text: React.ReactNode }

/**
 * Phone and tablet cut a long text at `lines` lines with "more" at the end of the last one, and "less" after it in full (the user,
 * 2026-11-10: the description at 3 lines, Tags at 1). A text that fits gets neither. With `computer` a computer cuts it too (ds.t20:
 * Tags on every title page, a series' description); the TV shows it whole. With `full` the TV's "more" is a remote stop that opens
 * the whole text in a dialog (TVR34, the user 2026-12-13: "if more text is too big - let's do 4b"); Back, or OK on Close, returns
 * the ring to "more".
 */
export const Clamp: FC<{ lines: number; className?: string; computer?: boolean; full?: ClampFull; children: React.ReactElement }> = ({ lines, className, computer, full, children }) => {
    const device = useContext(DesignContext);
    const clamps = device === 'phone' || device === 'tablet' || (!!computer && (device === 'computer' || device === 'tv'));
    const text = useRef<HTMLDivElement>(null);
    const [open, setOpen] = useState(false);
    const [reading, setReading] = useState(false);
    const [cut, setCut] = useState(false);
    useLayoutEffect(() => {
        const node = text.current;
        if (!clamps || open || !node) return;
        return afterLayout(node, () => {
            const now = openingStep('more', () => node.scrollHeight > node.clientHeight + 1);
            if (now !== cut) flushSync(() => setCut(now));
        });
    }, [clamps, open, children, cut]);
    // An open text folds again when the window's width or its words change (a rotated tablet, new metadata), so it is measured
    // afresh and a text that now fits loses "less" too (Codex review of ds.t14, P3). The window's width, not the text's, so the
    // page scrollbar that opening may bring does not fold it straight back.
    useLayoutEffect(() => {
        const node = text.current;
        if (!open || !node) return;
        const width = window.innerWidth;
        const fold = () => setOpen(false);
        const resize = () => {
            if (window.innerWidth !== width) fold();
        };
        const words = new MutationObserver(fold);
        window.addEventListener('resize', resize);
        words.observe(node, { childList: true, subtree: true, characterData: true });
        return () => {
            window.removeEventListener('resize', resize);
            words.disconnect();
        };
    }, [open]);
    if (!clamps) return children;
    // On the TV "more" is a stop only where it opens the dialog; elsewhere there it marks the cut and is no D-pad stop (round 6c;
    // the user, 2026-11-17).
    const dialog = device === 'tv' && full ? full : undefined;
    const stop = device !== 'tv' || !!dialog;
    const toggle = <button type='button' className={'jfmod-more' + (stop ? ' focusable' : '')} tabIndex={stop ? 0 : -1}
        aria-expanded={dialog ? undefined : open} aria-haspopup={dialog ? 'dialog' : undefined}
        onClick={() => (dialog ? setReading(true) : setOpen(!open))}>{open ? 'less' : 'more'}</button>;
    const close = () => setReading(false);
    return <><div className={'jfmod-clamp' + (open ? ' open' : '') + (className ? ' ' + className : '')} style={{ '--jfmod-lines': lines } as React.CSSProperties}>
        <div ref={text} className='jfmod-clampText'>{!open && cut && toggle}{children}{open && toggle}</div></div>
    {dialog && reading && <Dialog title={dialog.title} close={close} headClose={false} portal='jfmod-overviewPortal' className='jfmod-overviewDialog'>
        {dialog.tagline && <p className='jfmod-overviewTagline'>{dialog.tagline}</p>}
        <p className='jfmod-overviewText'>{dialog.text}</p>
        <div className='dlgfoot'><Button initialFocus onClick={close}>Close</Button></div>
    </Dialog>}</>;
};

const commandClass = (command: TitleCommand) => command.play ? 'play' : 'dbtn';

/** Download, then More, at the pill's end; every other command keeps its order (Array.prototype.sort is stable). */
const rankLast = (command: TitleCommand) => ({ cloud: 1, more: 2 } as Record<string, number>)[command.icon] ?? 0;
/** Cast, then Guest Stars, then the rest, More Like This last (the user, 2026-11-07, ds.t14). */
const sectionRank = (key: string) => {
    if (/guestCast/i.test(key)) return 1;
    if (/cast/i.test(key)) return 0;
    if (/similar/i.test(key)) return 3;
    return 2;
};
const isSeasonCard = (card: TitleCard) => card.attributes['data-type'] === 'Season' || 'data-jfmod-season' in card.attributes;
/** The cast row lists actors only (the user, 2026-11-07); a row with no typed actors keeps every card. */
const castCards = (cards: TitleCard[]) => {
    const actors = cards.filter(card => card.attributes['data-type'] === 'Actor');
    return actors.length ? actors : cards;
};
type Sections = ReturnType<typeof readSections>;
/** Scenes of the episode the page has left: each plays from its own, until upstream has built the new one's. */
const otherScenes = ({ key, cards }: Sections[number], item?: BaseItemDto) => key === 'scenesCollapsible' && cards.some(card => !sameItemId(card.attributes['data-id'], item?.Id));
/** Beside an episode row: no seasons, and a season's and an episode's guests are the chosen episode's (`GuestStars`). */
const inRow = (section: Sections[number], type: string) => section.cards.some(isSeasonCard) || (type !== 'Series' && sectionRank(section.key) === 1);
const footSections = (sections: Sections, seriesMain: boolean, type: string) => sections.filter(section => !(seriesMain && inRow(section, type)))
    .map(section => (sectionRank(section.key) === 0 && type !== 'Person' ? { ...section, cards: castCards(section.cards) } : section))
    .sort((a, b) => sectionRank(a.key) - sectionRank(b.key));
const pillCommands = (commands: TitleCommand[], seriesMain: boolean, seriesPlay: boolean, downloadKind?: string) => commands.filter(command => (seriesMain ?
    !command.play && (command.icon !== 'cloud' || seriesPlay) : command.icon !== 'cloud' || downloadKind !== 'unaired'));
/** The pill's commands, and the cloud that goes to More instead: with something to play it is "Get Another Quality" there; with
 * no file it stays the blue Download (the user, 2026-11-26). */
const splitPill = (all: TitleCommand[], seriesMain: boolean, seriesPlay: boolean, downloadKind: string | undefined, download: boolean) => {
    const listed = pillCommands(all, seriesMain, seriesPlay, downloadKind);
    const hasPlay = seriesMain ? seriesPlay : all.some(command => command.play);
    const anotherQuality = !download && hasPlay ? listed.find(command => command.icon === 'cloud') : undefined;
    return { commands: listed.filter(command => command !== anotherQuality), anotherQuality };
};
/** The head's pill commands in their order, the cloud that goes to More, and whether the main button is Download. */
const headPill = (all: TitleCommand[], series: SeriesModel, downloadKind: string | undefined) => {
    const download = !series.active && !all.some(command => command.play) && downloadKind === 'none';
    // A series page's main button follows the selected episode.
    const { commands, anotherQuality } = splitPill(all, series.active, series.showsPlay, downloadKind, download);
    if (download) commands.sort((a, b) => Number(b.icon === 'cloud') - Number(a.icon === 'cloud'));
    // With something to play, Download gets another quality: the rarer action goes last, before More (the user, 2026-11-07).
    else commands.sort((a, b) => rankLast(a) - rankLast(b));
    return { commands, anotherQuality, download };
};
const factClass = (fact: { badge: boolean; star: boolean; critic: boolean }) => {
    if (fact.badge) return 'badge';
    if (fact.star) return 'star';
    if (fact.critic) return 'critic';
    return undefined;
};

const useTitleCommand = (view: HTMLElement, item?: PlayedItem) => {
    const runPlayed = usePlayedAction();
    const played = useTogglePlayedMutation();
    return (command: TitleCommand, opener: HTMLElement) => {
        if (command.disabled) return;
        const host = command.node.closest<HTMLElement>('[data-id][data-type]');
        const target = item || { Id: host?.dataset.id, Type: host?.dataset.type };
        // A command of the page's own has no controller button that could have gone, and its first frame's button goes when the page
        // takes over, while a series' Watched still waits for its confirmation (ip.17).
        const live = () => !!command.run || (command.node.isConnected && opener.isConnected);
        const run = () => {
            if (live()) runTitleCommand(view, command, opener);
        };
        if (command.icon === 'check') {
            const itemId = command.of ? command.of.shown() : target.Id;
            const isPlayed = !!command.pressed;
            const here = titleVisit(command.of?.item.Id ?? new URLSearchParams(window.location.hash.split('?')[1]).get('id'),
                command.of?.item.ServerId ?? ServerConnections.currentApiClient()?.serverId(), opener);
            void runPlayed({ ...target, UserData: { Played: isPlayed } }, async () => {
                if (!itemId || !live() || !here()) return;
                const state = await played.mutateAsync({ itemId, isPlayed });
                // Native header controls own their state; card controls refresh through their query keys. A page that draws
                // upstream's Watched from the item still sets upstream's hidden one, whose change the retention countdown follows
                // (`usePlayedRefresh`).
                const button = (command.run ? view.querySelector<HTMLElement>('.mainDetailButtons > .btnPlaystate') : command.node) as
                    (HTMLElement & { setItem?: (value: PlayedItem & { ServerId?: string }) => void }) | null;
                button?.setItem?.({ Id: itemId, ServerId: button.dataset.serverid ?? (item as { ServerId?: string | null } | undefined)?.ServerId ?? undefined,
                    Type: target.Type, UserData: { Played: state } });
                if (command.run) shareUserData(opener, { itemId, userData: { Played: state } });
                Events.trigger(document, EventType.REFRESH_NEEDED);
            }, here).catch(console.error);
        } else {
            run();
        }
    };
};

/** A pill command moved into this page's own header More, for its own item; it runs the same command. */
const usePillMenuItem = (view: HTMLElement, command: TitleCommand | undefined, item: BaseItemDto | undefined,
    entry: Pick<MoreMenuItem, 'id' | 'name' | 'icon' | 'after' | 'first'>) => {
    const run = useTitleCommand(view, item);
    const latest = useRef({ command, run, entry });
    latest.current = { command, run, entry };
    // Any of its files: More opens for the one shown.
    const itemIds = [item?.Id, ...(item?.MediaSources ?? []).map(source => source.Id)].filter(Boolean).join(',');
    const on = !!command;
    const id = entry.id;
    useEffect(() => {
        if (!on || !itemIds) return;
        const { icon, after, first } = latest.current.entry;
        return registerMoreMenuItem({
            id, icon, after, first,
            // Read when the menu opens, so Mark Played follows the title's state.
            get name() {
                return latest.current.entry.name;
            },
            matches: options => {
                const button = options.positionTo as HTMLElement | null | undefined;
                return !!button && view.contains(button) && !!button.closest('.jfmod-dsTitleHost .actbar')
                    && !!button.getAttribute('data-ds-command')?.split(' ').includes('btnMoreCommands') && itemIds.split(',').some(own => sameItemId(own, options.item?.Id));
            },
            run: opener => {
                const { command: current, run: runCommand } = latest.current;
                if (current) runCommand(current, (opener as HTMLElement | null) ?? view);
            }
        }) ?? undefined;
    }, [view, on, itemIds, id]);
};

/**
 * With a file, the round cloud is no longer in the pill: More has "Get Another Quality", which runs the same command (the user,
 * 2026-11-26, the cards' ds.t11 rule on the title page), in the first group after the download item (DOWNLOAD_ANCHORS).
 */
const ANOTHER_QUALITY = { id: 'jfmod-more-another-quality', name: 'Get Another Quality', icon: 'cloud_download', after: DOWNLOAD_ANCHORS };
/** A part-way title's rewind leaves the split row's actions glass for More, first, by the play actions (the user, 2026-11-28: "keep play from start in ⋮"). */
const PLAY_FROM_START = { id: 'jfmod-more-playFromStart', name: 'Play from Start', icon: 'rew', first: true };

// Play says Resume while the item is part-way (the user, 2026-11-25); the controller's command resumes a started item.
const commandLabel = (command: TitleCommand, item?: BaseItemDto) => {
    if (command.icon === 'check') return watchedLabel({ ...item?.UserData, Played: command.pressed });
    return command.play ? playWord(item) : command.label;
};

/**
 * A movie's Play on a computer (ds.t20, option E): Play, or Resume while part-way, one line (the user, 2026-11-26: the time left
 * is in the details), the button filled to the position while part-way, as the controller's Play resumes it.
 */
const MoviePlayLabel: FC<{ item: BaseItemDto; inside?: boolean }> = ({ item, inside }) => {
    // The phone's time inside Play, under the label (the user, 2026-11-28).
    const small = inside && <PlaySmall ticks={item.RunTimeTicks} position={resumeTicks(item)} />;
    const label = <><Icon name='play' /><span className='epc'><b>{playWord(item)}</b>{small}</span></>;
    return <>{label}<PlayFill percent={playPercent(item)}>{label}</PlayFill></>;
};

const MoviePlay: FC<{ view: HTMLElement; command: TitleCommand; item: BaseItemDto; inside?: boolean }> = ({ view, command, item, inside }) => {
    const run = useTitleCommand(view, item);
    return <button type='button' className='play epb jfmod-playE focusable' aria-label={playWord(item)} data-ds-command={command.node.className}
        onClick={event => run(command, event.currentTarget)}
        onFocus={event => event.currentTarget.classList.add('focus')} onBlur={event => event.currentTarget.classList.remove('focus')}><MoviePlayLabel item={item} inside={inside} /></button>;
};

const Command: FC<{ view: HTMLElement; command: TitleCommand; row?: boolean; item?: BaseItemDto; download?: boolean }> = ({ view, command, row, item, download }) => {
    const run = useTitleCommand(view, item);
    const label = commandLabel(command, item);
    let kind = row ? 'ib' : commandClass(command);
    if (download) kind = 'play mainb';
    let tip = command.badge?.title ?? label;
    if (command.icon === 'check') tip = label;
    return <button type='button'
        className={kind + ' focusable' + (command.pressed ? ' on' : '') + (command.disabled ? ' off' : '')}
        data-tip={command.play || download ? undefined : tip} aria-label={label}
        data-ds-watched={command.icon === 'check' && !item ? '' : undefined} data-id={item?.Id} data-type={item?.Type} aria-pressed={['check', 'heart'].includes(command.icon) ? command.pressed : undefined}
        data-ds-state-kind={row && command.icon === 'cloud' ? 'not-downloaded' : undefined} aria-disabled={command.disabled} data-ds-command={command.node.className} onClick={event => run(command, event.currentTarget)}
        onFocus={event => event.currentTarget.classList.add('focus')} onBlur={event => event.currentTarget.classList.remove('focus')}>
        {(row || download) && command.icon === 'cloud' ? <Cloud /> : <Icon name={command.icon} />}{(command.play || download) && label}
        {command.badge && <span className={'tickb' + (command.badge.kept ? ' kept' : '')}>{command.badge.text}</span>}
    </button>;
};

/** S · split row on a movie's page and a page with an episode row: the time beside Play on a computer, the TV and a tablet, inside it on a phone. */
const splitKind = (device: unknown, type: string, part: boolean) => {
    if (type !== 'Movie' && type !== 'Series' && !part) return undefined;
    return device === 'phone' ? 'inside' : 'stack';
};

interface TitlePillProps {
    view: HTMLElement;
    item?: BaseItemDto;
    commands: TitleCommand[];
    series: SeriesModel;
    /** S · split row: `stack` beside Play (computer, TV, tablet), `inside` Play (phone); none keeps the one pill. */
    split?: 'stack' | 'inside';
    redesign: boolean;
    download: boolean;
    /** A title with no file: its download's state once known, and whether none will come (the TV's main button place). */
    state?: { downloadKind?: string; noDownload: boolean };
}

/** The phone keeps ♥ and ⋮ in its actions glass; Play from Start, the trailer and Mark Played go to the top of More (pa=2). */
const PLAY_TRAILER = { id: 'jfmod-more-playTrailer', name: 'Play Trailer', icon: 'theaters', first: true };
const MARK_PLAYED = { id: 'jfmod-more-markPlayed', name: 'Mark Played', icon: 'check', first: true };

/**
 * The head's action pill. S · split row (the user, 2026-11-28; reviews/time-left, p=s): Play and its time in one glass, the
 * round actions in a second glass Bφ⁰ after it; one focus row still holds both, so the keys cross the gap. On a computer, the TV
 * and a tablet the time stands beside Play; on a phone it is inside Play and only ♥ and ⋮ stay beside it.
 */
/** The actions that leave the split row for the top of More: Play from Start, and on a phone the trailer and Mark Played. */
const useMovedActions = (view: HTMLElement, item: BaseItemDto | undefined, commands: TitleCommand[], kind?: 'stack' | 'inside') => {
    const inside = kind === 'inside';
    const fromStart = kind ? commands.find(command => command.icon === 'rew') : undefined;
    const trailer = inside ? commands.find(command => command.icon === 'theaters') : undefined;
    const played = inside ? commands.find(command => command.icon === 'check') : undefined;
    usePillMenuItem(view, fromStart, item, PLAY_FROM_START);
    usePillMenuItem(view, trailer, item, PLAY_TRAILER);
    usePillMenuItem(view, played, item, { ...MARK_PLAYED, name: played ? commandLabel(played, item) : MARK_PLAYED.name });
    return new Set([fromStart, trailer, played].filter(Boolean));
};

/** The time beside Play (not on a phone, whose time is inside Play): a series' selected episode's, or the title's own. */
const pillTime = (series: SeriesModel, episode: SeriesModel['selected'], item: BaseItemDto, timed: boolean) => {
    if (series.active) return <SeriesPlayTime episode={episode} />;
    return timed ? <PlayTime ticks={item.RunTimeTicks} position={resumeTicks(item)} /> : null;
};

/** What stands in the TV's main button place: a button, a label that is not one, or the quiet slot while it is on its way. */
type TvMain = { kind: 'slot' }
    | { kind: 'quiet'; icon: IconName | 'cloud'; label: string }
    | { kind: 'button'; icon: IconName | 'cloud'; label: string; aria: string; primary?: boolean; percent?: number; command?: string; press: (opener: HTMLElement) => void };
interface TvPillState { main: TvMain; lines: [string, string]; ghosts: string[] }

/** The words a file on its way, or none, puts in the main button's place (the download block's own words). */
const QUIET_WORDS: Record<string, string> = { downloading: 'Downloading', stalled: 'Stalled', queued: 'Queued', importing: 'Importing', failed: 'Failed',
    none: 'Not Downloaded', unaired: 'Unaired' };

/** A series page's main place, for the episode under the remote. */
const seriesPillState = (series: SeriesModel, episode: SeriesModel['selected'], time: { length: string; ends: string }, underWay?: string): TvPillState => {
    // The page's widest label holds the button's width: Download with the series' widest code, and its longest air date.
    const digits = (value: number) => Number('8'.repeat(String(Math.max(1, value)).length));
    const seasons = digits(Math.max(...series.episodes.map(candidate => candidate.season)));
    const numbers = digits(Math.max(...series.episodes.map(candidate => candidate.number ?? 0)));
    const airs = series.episodes.reduce((longest, candidate) => (candidate.airs && candidate.airs.length > longest.length ? candidate.airs : longest), '');
    const ghosts = [episodeWords('Download', { season: seasons, number: numbers }),
        ...(series.episodes.some(candidate => candidate.season <= 0) ? [episodeWords('Download', { season: 0, number: numbers })] : []),
        ...(airs ? ['Airs ' + airs] : []), ...(series.canAcquire ? [] : [QUIET_WORDS.none])];
    const runtime = runtimeText(episode?.ticks);
    if (!episode) return { main: { kind: 'slot' }, lines: ['', ''], ghosts };
    if (episode.airs) return { main: { kind: 'quiet', icon: 'clock', label: 'Airs ' + episode.airs }, lines: [runtime, QUIET_WORDS.unaired], ghosts };
    if (episode.hasFile) {
        const word = partWay(episode.progress) ? 'Resume' : 'Play';
        return { main: { kind: 'button', icon: 'play', label: episodeWords(word, episode), aria: episodeLabel(word, episode), percent: episode.progress,
            press: () => series.play(episode) }, lines: [time.length, time.ends], ghosts };
    }
    if (underWay) return { main: { kind: 'quiet', icon: 'cloud', label: underWay }, lines: [runtime, ''], ghosts };
    if (!series.canAcquire) return { main: { kind: 'quiet', icon: 'cloud', label: QUIET_WORDS.none }, lines: [runtime, ''], ghosts };
    return { main: { kind: 'button', icon: 'cloud', label: episodeWords('Download', episode), aria: episodeLabel('Download', episode), primary: true,
        press: opener => series.download(episode, opener) }, lines: [runtime, QUIET_WORDS.none], ghosts };
};

/** An episode's own page says that its file is on its way in the main button's place, with the download in the tracks' (ds.t29). */
const underWayWord = (series: SeriesModel, episode: SeriesModel['selected'], kind?: string) =>
    (series.follows && kind && kind !== 'none' && !episode?.hasFile && episode?.key === series.selected?.key ? QUIET_WORDS[kind] : undefined);

/** A movie page's main place (and a series' whose episodes are not known): Play, Download, the file's state, or the slot. */
const moviePillState = (item: BaseItemDto, commands: TitleCommand[], download: boolean, state: TitlePillProps['state'],
    time: { length: string; ends: string }, run: (command: TitleCommand, opener: HTMLElement) => void): TvPillState | undefined => {
    const play = commands.find(command => command.play);
    const cloud = commands.find(command => command.icon === 'cloud');
    const runtime = runtimeText(item.RunTimeTicks);
    if (play) {
        return { main: { kind: 'button', icon: 'play', label: playWord(item), aria: playWord(item), percent: playPercent(item), command: play.node.className,
            press: opener => run(play, opener) }, lines: [time.length, time.ends], ghosts: ['Download'] };
    }
    // With no file the widest word is the download's own state; a viewer who cannot download reads `Not Downloaded` there.
    const ghosts = [QUIET_WORDS.downloading, ...(cloud ? [] : [QUIET_WORDS.none])];
    if (download && cloud) {
        return { main: { kind: 'button', icon: 'cloud', label: 'Download', aria: 'Download', primary: true, command: cloud.node.className,
            press: opener => run(cloud, opener) }, lines: [runtime, QUIET_WORDS.none], ghosts };
    }
    const word = state?.downloadKind ? QUIET_WORDS[state.downloadKind] : undefined;
    if (word) return { main: { kind: 'quiet', icon: state?.downloadKind === 'unaired' ? 'clock' : 'cloud', label: word }, lines: [runtime, ''], ghosts };
    // Not known yet: the place is held. Known, and nothing will come: no main button (the one pill, as on every layout).
    return state?.noDownload ? undefined : { main: { kind: 'slot' }, lines: ['', ''], ghosts };
};

const TvMainPlace: FC<{ main: TvMain; ghosts: string[] }> = ({ main, ghosts }) => {
    // The icon's box is the widest icon's (Download's cloud), so the words start at one place in every state.
    const icon = (name: IconName | 'cloud') => <span className='jfmod-mi'><Cloud className='jfmod-tg' />{name === 'cloud' ? <Cloud /> : <Icon name={name} />}</span>;
    const copy = (label: string) => <span className='epc'><b>{label || '\u00a0'}</b>{ghosts.map(ghost => <span key={ghost} className='ghost' aria-hidden='true'>{ghost}</span>)}</span>;
    if (main.kind === 'slot') return <span className='play epb jfmod-slot' aria-busy='true' aria-label='Loading'>{icon('cloud')}{copy('')}</span>;
    if (main.kind === 'quiet') return <span className='play epb jfmod-quiet'>{icon(main.icon)}{copy(main.label)}</span>;
    const label = <>{icon(main.icon)}{copy(main.label)}</>;
    return <button type='button' className={'play epb focusable' + (main.primary ? ' mainb' : '')} aria-label={main.aria} data-ds-command={main.command}
        onClick={event => main.press(event.currentTarget)}
        onFocus={event => event.currentTarget.classList.add('focus')} onBlur={event => event.currentTarget.classList.remove('focus')}>
        {label}<PlayFill percent={main.percent}>{label}</PlayFill></button>;
};

/**
 * The TV's action pill (TVR20; approved by the user 2026-12-12 on the mockup reviews/tv-response/ux-mockup, idea 2): Play's glass
 * has one footprint per page in every state (on its way, Play, Resume, Download, not aired, a file on its way), so the actions'
 * glass after it never moves. The button is as wide as the page's widest label, the two small lines keep their held width, and
 * the glass keeps its Bφ⁰ end. On its way, the button's place is a quiet slot and not a focus stop; a label that is not a
 * button (`Airs 19 Dec`) is not one either.
 */
const TvPill: FC<TitlePillProps & { item: BaseItemDto }> = ({ view, item, commands, series, download, state }) => {
    const seriesMain = series.active;
    const episode = useLiveEpisode(series);
    const moved = useMovedActions(view, item, commands, 'stack');
    const run = useTitleCommand(view, item);
    const resumes = seriesMain ? partWay(episode?.progress) : false;
    const time = usePlayTime(seriesMain ? episode?.ticks : item.RunTimeTicks, seriesMain ? (resumes && episode?.item?.UserData?.PlaybackPositionTicks) || 0 : resumeTicks(item));
    const pill = seriesMain ? seriesPillState(series, episode, time, underWayWord(series, episode, state?.downloadKind)) : moviePillState(item, commands, download, state, time, run);
    const taken = pill?.main.kind === 'button' ? pill.main.command : undefined;
    const rest = commands.filter(command => !moved.has(command) && (!taken || command.node.className !== taken));
    const button = (command: TitleCommand) => <Command key={command.key} view={view} command={command} item={item} />;
    const bar = useRef<HTMLDivElement>(null);
    const split = !!pill;
    // A play that failed at this button (TVR23, the mockup's idea 7): the button is Retry in the same box, the reason in its two
    // lines, until OK tries again, the ring leaves it, or the button is another episode's.
    const playing = (seriesMain ? episode?.key : item.Id) ?? '';
    const [failure, setFailure] = useState<{ of: string; reason: string }>();
    const current = useRef(playing);
    current.current = playing;
    useEffect(() => {
        const failed = (event: Event) => {
            // The ring has not moved: only the button that was pressed says so.
            const active = document.activeElement;
            if (active && bar.current?.contains(active) && active.matches('button.play:not(.mainb)')) setFailure({ of: current.current, reason: (event as CustomEvent<PlaybackFailure>).detail.reason });
        };
        const left = (event: FocusEvent) => {
            if (event.target instanceof HTMLElement && event.target.matches('button.play')) setFailure(undefined);
        };
        const node = bar.current;
        document.addEventListener(PLAYBACK_FAILED, failed);
        node?.addEventListener('focusout', left);
        return () => {
            document.removeEventListener(PLAYBACK_FAILED, failed);
            node?.removeEventListener('focusout', left);
        };
    }, [split]);
    if (!pill) return <div className='actbar glassy focuscontainer-x short'>{rest.map(button)}</div>;
    const retry = failure?.of === playing && pill.main.kind === 'button' && !pill.main.primary ? pill.main : undefined;
    const main: TvMain = retry ? { ...retry, icon: 'refresh', label: 'Retry', aria: 'Retry', percent: undefined, press: opener => {
        setFailure(undefined);
        retry.press(opener);
    } } : pill.main;
    const lines = retry && failure ? ['Couldn’t play', failure.reason] : pill.lines;
    return <div ref={bar} className='actbar focuscontainer-x jfmod-split jfmod-pillT'>
        <div className='jfmod-glP glassy'><TvMainPlace main={main} ghosts={pill.ghosts} /><PillLines first={lines[0]} second={lines[1]} bad={!!retry} /></div>
        {rest.length > 0 && <div className='jfmod-glA glassy'>{rest.map(button)}</div>}
    </div>;
};

const TitlePill: FC<TitlePillProps> = props => {
    const tv = useContext(DesignContext) === 'tv';
    return tv && props.split === 'stack' && props.item ? <TvPill {...props} item={props.item} /> : <SplitPill {...props} />;
};

const SplitPill: FC<TitlePillProps> = ({ view, item, commands, series, split, redesign, download, state }) => {
    const seriesMain = series.active;
    const ref = useRef<HTMLDivElement>(null);
    // A series' main button and its time are the episode's under the remote: on the TV's row that is ahead of the page's own
    // selection while the remote moves, and the pill is drawn again on its own, without the page (fix round 2, TVR17).
    const episode = useLiveEpisode(series);
    const main = seriesMain ? undefined : commands.find(command => command.play || (download && command.icon === 'cloud'));
    const hasMain = seriesMain ? seriesHasMain(series, episode) && !underWayWord(series, episode, state?.downloadKind) : !!main;
    const kind = item && hasMain ? split : undefined;
    const inside = kind === 'inside';
    const moved = useMovedActions(view, item, commands, kind);
    useInsideFit(ref, inside);
    const button = (command: TitleCommand) => ((redesign || inside) && item && command.play ? <MoviePlay key={command.key} view={view} command={command} item={item} inside={inside} /> :
        <Command key={command.key} view={view} command={command} item={item} download={download && command.icon === 'cloud'} />);
    if (!kind || !item) {
        return <div className={'actbar glassy focuscontainer-x' + (download || seriesMain || commands.some(command => command.play) ? '' : ' short')}>
            {seriesMain && hasMain && <SeriesMainButton series={series} episode={episode} />}{commands.map(button)}</div>;
    }
    const timed = seriesMain ? !!episode?.hasFile && !episode.airs : !!main?.play;
    const rest = commands.filter(command => command !== main && !moved.has(command));
    return <div ref={ref} className={'actbar focuscontainer-x jfmod-split' + (inside ? ' jfmod-inside' : '')}>
        <div className={'jfmod-glP glassy' + (timed ? '' : ' nf')}>{seriesMain ? <SeriesMainButton series={series} episode={episode} inside={inside} /> : main && button(main)}{!inside && pillTime(series, episode, item, timed)}</div>
        {rest.length > 0 && <div className='jfmod-glA glassy'>{rest.map(button)}</div>}
    </div>;
};

const openCard = (card: TitleCard) => {
    const action = card.node.matches('button, .itemAction') ? card.node : card.node.querySelector<HTMLElement>('.cardImageContainer.itemAction, .listItemBody .itemAction, .jfmod-missingRowLink');
    if (action) action.click();
    else if (card.href) window.location.hash = card.href;
    else card.node.click();
};
const primaryAction = (command?: TitleCommand) => {
    if (command?.icon === 'cloud') return 'get';
    if (command?.icon === 'play') return 'play';
    return 'open';
};

const posterActionIcon = (primary: TitleCommand | undefined, mark: TitleCard['mark']) => primary?.icon === 'cloud' || mark?.kind === 'not-downloaded' ? <Cloud /> : <Icon name={primary?.icon ?? 'play'} />;

const TrackValue: FC<{ option?: TitleTrack['options'][number]; closed?: boolean }> = ({ option, closed }) => {
    const device = useContext(DesignContext);
    if (quietLook(device)) {
        const video = option?.video ? videoQuiet(streamMarks(option.video)) : { lockup: null, details: [] };
        const size = option?.size ? formatBytes(option.size) : null;
        // A chooser row's size stands at its right edge (design A, the user 2026-11-23).
        return <QuietTrack name={<span className='r'>{option?.text}</span>} lockup={video.lockup} row={!closed}
            details={closed ? [...video.details, size] : video.details} size={closed ? null : size} />;
    }
    return <>
        <span className='r'>{option?.text}</span>
        {option?.video && <span className='marks'><DesignMediaMarks parsed={streamMarks(option.video)} /></span>}
        {!!option?.size && <span className={closed ? 'size2' : 'sz2'}>{formatBytes(option.size)}</span>}
    </>;
};

/** The selected episode's files, the one shown (chosen, else the one Play would start) and how to choose another. */
const useEpisodeSource = (series: SeriesModel, on = true) => {
    const { api, user } = useApi();
    const episode = on ? series.selected : undefined;
    const itemId = episode?.hasFile ? episode.item?.Id ?? '' : '';
    const userId = user?.Id ?? '';
    const { data: sources, isPlaceholderData } = useQuery({
        ...episodeItemQuery(api, userId, itemId),
        select: item => fileSources((item.MediaSources ?? []).filter(source => !episode?.sourceId || sameItemId(source.Id, episode.sourceId))),
        // Keep the strip in place while another episode's sources load, within the same server and user only.
        placeholderData: (previous, previousQuery) => previousQuery?.queryKey[1] === api?.basePath
            && previousQuery?.queryKey[2] === userId ? previous : undefined
    });
    const names = useLanguageNames();
    if (!episode || !itemId || !sources?.length) return { episode, itemId, names };
    const chosen = series.tracks?.key === episode.key ? series.tracks : { key: episode.key, source: episode.sourceId };
    // A track choice names its file too, so Play starts the file whose streams were shown.
    const set = (next: Omit<typeof chosen, 'key'>) => {
        if (!isPlaceholderData) series.setTracks({ ...chosen, ...next, key: episode.key });
    };
    // The file Play would start unless one is chosen (Codex review of ds.t19, P2): the device's copy, as `useSeriesEpisodes` plays it.
    const resume = episode.progress ? episode.item?.UserData?.PlaybackPositionTicks ?? 0 : 0;
    const source = findSource(sources, chosen.source) ?? deviceMediaSource(sources, null, { startPosition: resume }) ?? sources[0];
    return { episode, itemId, names, sources, source, chosen, set, isPlaceholderData };
};

/** The server's language names for the track lists, read once (a title's card selected reads it ahead, `titlePreload.ts`). */
export const languageNamesQuery = (api?: Api) => queryOptions({
    queryKey: ['JellyfinMod', api?.basePath, 'LanguageNames'],
    queryFn: ({ signal }) => getLanguageNames(api!, { signal }),
    enabled: !!api, staleTime: Infinity, retry: false
});
const useLanguageNames = () => {
    const { api } = useApi();
    return useQuery(languageNamesQuery(api)).data;
};

interface TrackSet { source?: string; audio?: number; subtitle?: number }

/**
 * A file's Video, Audio and Subtitles controls and their lists: a series' selected episode's (`EpisodeTrackFields`), and a movie's in
 * its page until upstream's own line has its labels (`MovieTracks`), where it is `inert`.
 */
const SourceTracks: FC<{ id: string; sources: MediaSourceInfo[]; source: MediaSourceInfo; audio?: number; subtitle?: number;
    names?: Record<string, string>; waiting?: boolean; busy?: boolean; inert?: boolean; set: (next: TrackSet) => void; }> = ({ id, sources, source, audio: chosenAudio, subtitle: chosenSubtitle, names, waiting = false, busy = false, inert = false, set }) => {
    // The quiet controls never stack, on any layout (2026-11-18).
    const stacked = false;
    const streams = source.MediaStreams ?? [];
    const audios = streams.filter(stream => stream.Type === 'Audio');
    const subtitles = streams.filter(stream => stream.Type === 'Subtitle');
    const audio = chosenAudio ?? source.DefaultAudioStreamIndex ?? audios[0]?.Index;
    const subtitle = chosenSubtitle ?? source.DefaultSubtitleStreamIndex ?? -1;
    const option = (candidate: MediaSourceInfo, index: number) => {
        const video = mainVideoStream(candidate.MediaStreams);
        const lines = video && linesOfSize(video.Width, video.Height);
        return { value: candidate.Id ?? '', text: lines ? lines + 'p' : 'Video ' + (index + 1), video, size: candidate.Size };
    };
    const current = audios.find(stream => stream.Index === audio);
    const subtitleNow = subtitles.find(stream => stream.Index === subtitle);
    // A new file closes the old chooser; its retained controls cannot change the new one while loading.
    return <div key={id} className='gpk' aria-busy={waiting || busy} data-jfmod-wait={waiting ? '' : undefined}
        ref={node => node?.toggleAttribute('inert', inert)}>
        <TrackField kind='v' name='Video' waiting={waiting} value={<TrackValue closed option={option(source, sources.indexOf(source))} />}
            enabled={sources.length > 1}
            stacked={stacked}>
            {sources.map((candidate, index) => <ChooseRow key={candidate.Id} sourceId={candidate.Id ?? undefined} selected={candidate === source}
                onChoose={() => set({ source: candidate.Id ?? undefined, audio: undefined, subtitle: undefined })}><TrackValue option={option(candidate, index)} /></ChooseRow>)}
        </TrackField>
        <TrackField kind='a' name='Audio' waiting={waiting} enabled={audios.length > 1} stacked={stacked} title={current?.DisplayTitle ?? undefined}
            value={current ? <TrackText stream={current} names={names} closed /> : <TrackLanguage language='None' />}
            quietValue={current ? undefined : <TrackLanguage language='No Audio' />}>
            {audios.map(stream => <ChooseRow key={stream.Index} trackValue={String(stream.Index)} selected={stream === current} title={stream.DisplayTitle ?? undefined}
                onChoose={() => set({ source: source.Id ?? undefined, audio: stream.Index ?? undefined })}><TrackText stream={stream} names={names} /></ChooseRow>)}
        </TrackField>
        <TrackField kind='s' name='Subtitles' waiting={waiting} enabled={subtitles.length > 0} stacked={stacked} title={subtitleNow?.DisplayTitle ?? undefined}
            value={subtitleNow ? <TrackText stream={subtitleNow} names={names} closed /> : <TrackLanguage language={subtitles.length ? 'Off' : 'None'} />}
            quietValue={subtitleNow ? undefined : <TrackLanguage language={subtitles.length ? 'Subtitles Off' : 'No Subtitles'} />}>
            <ChooseRow trackValue='-1' selected={!subtitleNow} onChoose={() => set({ source: source.Id ?? undefined, subtitle: -1 })}><TrackLanguage language='Off' /></ChooseRow>
            {subtitles.map(stream => <ChooseRow key={stream.Index} trackValue={String(stream.Index)} selected={stream === subtitleNow} title={stream.DisplayTitle ?? undefined}
                onChoose={() => set({ source: source.Id ?? undefined, subtitle: stream.Index ?? undefined })}><TrackText stream={stream} names={names} /></ChooseRow>)}
        </TrackField>
    </div>;
};

/**
 * The selected episode's Video, Audio and Subtitles on a series page (ds.t19; phone, tablet and TV too, the user, 2026-11-10): the
 * title page's controls and chooser over the episode's own media sources; Play sends the choices (`useSeriesEpisodes`). Until the page
 * is whole they are drawn only once they and the language names are known, `placeholder` until then, and `inert` (ip.17).
 */
const EpisodeTrackFields: FC<{ series: SeriesModel; placeholder?: React.ReactElement; inert?: boolean }> = ({ series, placeholder, inert }) => {
    const device = useContext(DesignContext);
    const { itemId, names, sources, source, chosen, set, isPlaceholderData } = useEpisodeSource(series);
    // On the TV's row the remote runs ahead of the page (`createLiveSelection`): until it rests and the episode's details are
    // read, the values here are another episode's. They stay in place, dimmed, keep the focus and do not open (TVR21).
    const page = series.selected?.key;
    const ahead = useSyncExternalStore(series.live.subscribe, () => {
        const key = series.live.get();
        return key !== undefined && key !== page;
    });
    const waiting = device === 'tv' && (ahead || !!isPlaceholderData);
    if (placeholder && itemId && (!sources || !source || !names)) return placeholder;
    // An episode with no file keeps the controls' room on a series with files, so a selection never moves the row or Cast (7d).
    if (!sources || !source || !chosen || !set) {
        // Only the computer's and the TV's fitted first screen need it; a phone or tablet leaves no gap (the user, 2026-11-23).
        const keep = (device === 'computer' || device === 'tv') && series.episodes.some(candidate => candidate.hasFile);
        return keep ? <div className='gpk jfmod-gpkEmpty' aria-hidden='true'><span className='seg'>&nbsp;</span></div> : null;
    }
    return <SourceTracks id={itemId} sources={sources} source={source} audio={chosen.audio} subtitle={chosen.subtitle} names={names} waiting={waiting}
        busy={!!isPlaceholderData} inert={!!inert || (!!isPlaceholderData && device !== 'tv')} set={set} />;
};

/** A movie's track line from its own item, as its page will draw it, once the language names are known; still (`inert`): the first
 * frame's, and the page's until its own line has its final labels (ip.19). */
const MovieTracks: FC<{ item: BaseItemDto }> = ({ item }) => {
    const { api } = useApi();
    const names = useQuery(languageNamesQuery(api)).data;
    const sources = useMemo(() => fileSources(item.MediaSources ?? []), [item.MediaSources]);
    const source = shownSource(item);
    if (!names || !source) return <TrackPlaceholder />;
    return <SourceTracks id={item.Id ?? ''} sources={sources} source={source} names={names} inert set={() => undefined} />;
};

/** The source cell's disc and foot pill, forwarding the original card commands. */
const PosterActions: FC<{ card: TitleCard; view: HTMLElement }> = ({ card, view }) => {
    const device = useContext(DesignContext);
    const run = useTitleCommand(view, { Id: card.node.dataset.id, Type: card.node.dataset.type, Name: card.title });
    const primary = card.commands.find(command => ['play', 'cloud'].includes(command.icon));
    const playCommand = !card.node.matches('[data-jfmod-placeholder], [data-jfmod-nofile], [data-jfmod-empty]') && !!card.node.dataset.id
        && ['Movie', 'Series', 'Season', 'Episode'].includes(card.node.dataset.type ?? '');
    // Watched, Favourite, More (the user, 2026-11-07): Play and Download stay on the disc, and Download is in More's menu.
    const pillOrder = ['check', 'heart'];
    const pillRank = (command: TitleCommand) => {
        const rank = pillOrder.indexOf(command.icon);
        return rank < 0 ? pillOrder.length : rank;
    };
    const menuCommands = card.commands.filter(command => command !== primary && command.icon !== 'cloud').sort((a, b) => pillRank(a) - pillRank(b));
    return <>
        {(primary || playCommand) && <button type='button' className={'disc hov glassy' + (device === 'tv' ? '' : ' focusable')} tabIndex={device === 'tv' ? -1 : 0} data-ds-primary-action={primary ? primaryAction(primary) : 'play'} aria-label={primary?.label || 'Play ' + card.title} onClick={event => {
            event.stopPropagation();
            if (primary) run(primary, event.currentTarget);
            // The same existing shortcut command as a remote's Play key, on the original command host.
            else card.node.dispatchEvent(new CustomEvent('command', { bubbles: true, cancelable: true, detail: { command: 'play' } }));
        }}>{posterActionIcon(primary, card.mark)}</button>}
        {menuCommands.length > 0 && <span className='hmenu glassy jfmod-cardActions'>{menuCommands.map(command => <button type='button' key={command.key} className={'pi' + (device === 'tv' ? '' : ' focusable')} tabIndex={device === 'tv' ? -1 : 0} data-tip={commandLabel(command)} aria-label={commandLabel(command)} data-ds-watched={command.icon === 'check' ? '' : undefined}
            data-ds-action={{ check: 'played', heart: 'favorite', cloud: 'get' }[command.icon as string]}
            aria-pressed={['check', 'heart'].includes(command.icon) ? command.pressed : undefined}
            onClick={event => {
                event.stopPropagation();
                run(command, event.currentTarget);
            }}><Icon name={command.icon} /></button>)}</span>}
    </>;
};

const cardState = (card: TitleCard) => {
    const mark = card.mark;
    if (!mark) return null;
    if (mark.kind === 'countdown') return <span className='num'>{mark.date}</span>;
    if (mark.kind === 'searching') return <Icon name='search' />;
    return <DownloadMark kind={mark.kind} progress={mark.progress} size={card.row ? 'row' : 'card'} link={mark.link} />;
};

/** A person's BlurHash: upstream's cast cards have none, the page's item does. */
const personBlur = (people: BaseItemPerson[] | null | undefined, card: TitleCard) => {
    const person = card.shape === 'c' ? people?.find(({ Id }) => Id === card.attributes['data-id']) : undefined;
    return person?.PrimaryImageTag ? person.ImageBlurHashes?.Primary?.[person.PrimaryImageTag] : undefined;
};

const CardStill: FC<{ card: TitleCard }> = ({ card }) => <Poster src={card.image} blur={card.blur} icon='tv' className='stillimage' frame='still'>
    {card.played && <span className='pill2 tick'><Icon name='check' /></span>}
    {card.downloadProgress && <span className='prog' data-ds-progress=''><i className='dl' style={{ width: card.downloadProgress }} /></span>}
    {card.progress && <span className='prog'><i style={{ width: card.progress }} /></span>}</Poster>;

const CardCorner: FC<{ card: TitleCard; state: React.ReactNode }> = ({ card, state }) => <span className='corner'>
    {card.played && <span className='pill2 tick'><Icon name='check' /></span>}
    {card.count && <span className='pill2'>{card.count}</span>}
    {state && <span className={'cmark glassy' + (['countdown', 'searching'].includes(card.mark?.kind ?? '') ? ' mark' : '') + (card.mark?.kind === 'unaired' ? ' pillm' : '')} data-ds-state-kind={card.mark?.kind} title={card.mark?.label}>{card.mark?.kind === 'unaired' ? <><Clock /><span>{card.mark.date}</span></> : state}</span>}
</span>;

/** ds.js season: a phone's row has no Played, and the state mark takes the heart's place. */
const phoneRowCommands = (card: TitleCard, marked: boolean) => {
    const hasState = marked || card.commands.some(command => command.icon === 'cloud');
    return card.commands.filter(command => command.icon !== 'check' && (command.icon !== 'heart' || !hasState));
};

const Card: FC<{ card: TitleCard; view: HTMLElement; blur?: string | null }> = ({ card, view, blur = card.blur }) => {
    const device = useContext(DesignContext);
    const [focus, setFocus] = useState(false);
    const host = useRef<HTMLDivElement>(null);
    useEffect(() => {
        const painted = host.current;
        if (!painted) return;
        const forward = (event: Event) => {
            if (event.defaultPrevented) return;
            const source = event as CustomEvent;
            rememberCommandOpener(card.node, painted);
            const command = new CustomEvent('command', { bubbles: true, cancelable: true, detail: source.detail });
            if (!card.node.dispatchEvent(command)) event.preventDefault();
            // The hidden original has already offered the command to upstream's listeners.
            event.stopPropagation();
        };
        inputManager.on(painted, forward);
        return () => inputManager.off(painted, forward);
    }, [card.node]);
    const open = () => openCard(card);
    const still = <CardStill card={card} />;
    const name = <><div className='nm'>{card.title}</div><div className='ln2'>{card.facts.length ? card.facts.map(fact => <span key={fact.text} className={fact.figure?.className ?? (fact.star ? 'star' : undefined)} title={fact.figure?.title}>{fact.star && <Icon name='star' />}{fact.text}</span>) : <span>{card.second}</span>}</div></>;
    const overview = <p className='ov'>{card.overview}</p>;
    const state = cardState(card);
    // A failure takes Download's place on the row: the bang is an indicator, never both (download-state-mark.md).
    const failedRow = card.mark?.kind === 'failed';
    const commands = failedRow ? card.commands.filter(command => command.icon !== 'cloud') : card.commands;
    const rowCommands = device === 'phone' ? phoneRowCommands({ ...card, commands }, !!state) : commands;
    const actions = <div className='acts'>{state && (failedRow || !card.commands.some(command => command.icon === 'cloud')) && <span className='ib' data-ds-state-kind={card.mark?.kind} data-tip={card.mark?.label} aria-label={card.mark?.label}>{state}</span>}{rowCommands.map(command => <Command key={command.key} command={command} view={view} row />)}</div>;
    const prepare = () => card.node.dispatchEvent(new Event('pointerover', { bubbles: true }));
    const attributes = { ref: host, tabIndex: 0, onMouseEnter: prepare, onFocus: () => {
        setFocus(true);
        prepare();
    }, onBlur: () => setFocus(false),
    onKeyDown: (event: React.KeyboardEvent) => { if (event.key === 'Enter' && event.target === event.currentTarget) open(); },
    onContextMenu: (event: React.MouseEvent) => {
        event.preventDefault();
        rememberCommandOpener(card.node, event.currentTarget as HTMLElement);
        card.node.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
    }, onClick: (event: React.MouseEvent) => {
        if ((event.target as Element).closest('button')) return;
        const play = card.row && (event.target as Element).closest('.still') && !card.node.hasAttribute('data-jfmod-placeholder') ? card.node.querySelector<HTMLElement>('.listItemImageButton') : null;
        if (play) play.click();
        else open();
    } };
    if (card.row) {
        return <div className={'ep focusable' + (focus ? ' focus' : '')} data-ds-source-classes={card.node.className} data-ds-href={card.href} {...card.attributes} {...attributes}>
            {device === 'phone' ? <><div className='top'>{still}<div className='body'>{name}</div>{actions}</div>{overview}</> :
                <>{still}<div className='body'>{name}{overview}</div>{actions}</>}
        </div>;
    }
    return <div className={'cell jfmod-posterCell focusable ' + card.shape + (card.shape !== 'c' ? ' act' : '') + (card.downloadProgress ? ' ds-downloading' : '') + (focus && device !== 'phone' ? ' focus' : '')} data-ds-source-classes={card.node.className} data-ds-href={card.href} {...card.attributes} {...attributes}>
        <div className='tile'><Poster src={card.image} blur={blur} icon={({ c: 'person', p: 'movie', w: 'tv' } as const)[card.shape]}>
            <CardCorner card={card} state={state} />
            {card.downloadProgress && <span className='prog' data-ds-progress=''><i className='dl' style={{ width: card.downloadProgress }} /></span>}
            {card.progress && <span className='prog'><i style={{ width: card.progress }} /></span>}
            {card.shape !== 'c' && <PosterActions card={card} view={view} />}
        </Poster><div className='capt'><div className='ln t'>{card.title}</div><div className='ln d' data-jfmod-count={card.captionCount ? '' : undefined}>{card.second}</div><div className='ln d' /></div>
        </div>
    </div>;
};

const TitleLinks: FC<{ view: HTMLElement; type: string; links: { label: string; href: string }[] }> = ({ view, type, links }) => {
    const device = useContext(DesignContext);
    const [ratedSources, setRatedSources] = useState<string[] | null>(null);
    useLayoutEffect(() => {
        const slot = view.querySelector('[data-ds-slot="ratings"]');
        const read = () => {
            const value = slot?.querySelector<HTMLElement>('[data-jfmod-rating-sources]')?.dataset.jfmodRatingSources;
            setRatedSources(value === undefined ? null : value.split(','));
        };
        const observer = new MutationObserver(read);
        if (slot) observer.observe(slot, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-jfmod-rating-sources'] });
        read();
        return () => observer.disconnect();
    }, [view]);
    if (device === 'tv' || layoutManager.tv || !appHost.supports(AppFeature.ExternalLinks)) return null;
    const waiting = !view.hasAttribute('data-jfmod-entry-no-ratings') && ratedSources === null && ['Movie', 'Series', 'Season', 'Episode'].includes(type);
    const shown = waiting ? [] : links.filter(link => !hasRatedLink(link.label, ratedSources ?? []));
    if (!waiting && !shown.length) return null;
    return <div className={'links' + (waiting ? ' jfmod-ratingLinksPending' : '')}>{shown.map((link, index) => <React.Fragment key={link.href}>
        {index > 0 && ', '}<a className='focusable' href={link.href} target='_blank' rel='noreferrer'><b>{link.label}</b></a></React.Fragment>)}</div>;
};

/** Studios, Writers and the other details, Genres, Tags (one line with "more" on a computer, phone and tablet) and the links. */
const TitleFacts: FC<{ view: HTMLElement; type: string; model: ReturnType<typeof readTitle> }> = ({ view, type, model }) => {
    // The TV shows every tag: its "more" is no remote stop (Codex review of 1cfb7e7fec, P2).
    const tv = useContext(DesignContext) === 'tv';
    return <div className='jfmod-titleFacts'>
        {model.details.filter(parts => parts.length).map(parts => <div className='tags' data-ds-detail='' key={parts.map(part => part.text).join('')}><Labelled parts={parts} /></div>)}
        {model.genres.length > 0 && <div className='tags'><Labelled parts={model.genres} label='Genres' /></div>}
        {model.tags.length > 0 && <div className='tags jfmod-titleTags'><Clamp lines={1} computer={!tv}><Labelled parts={model.tags} label='Tags' /></Clamp></div>}
        <TitleLinks view={view} type={type} links={model.links} />
    </div>;
};

type TitleModel = ReturnType<typeof readTitle>;

/** A season's or an episode's name keeps to one line, so the buttons under it never move (ds.t29): the whole name when it is cut. */
const useCutName = (root: React.RefObject<HTMLElement>, title: string, on: boolean) => {
    const [cut, setCut] = useState<string>();
    useLayoutEffect(() => {
        if (!on) return;
        const measure = () => {
            const name = root.current?.querySelector('.itemName');
            setCut(name && name.scrollWidth > name.clientWidth + 1 ? title : undefined);
        };
        measure();
        window.addEventListener('resize', measure);
        return () => window.removeEventListener('resize', measure);
    }, [root, title, on]);
    return cut === title ? cut : undefined;
};

/**
 * The reading text. On a computer's series and movie pages (ds.t20) the description is cut at 3 lines with "more" (below 1440 px
 * wide at 2, with no tagline) and the credits follow it; the facts move to About at the foot.
 */
const TitleReading: FC<{ type: string; model: TitleText; item?: BaseItemDto; redesign: boolean; drawn?: boolean; facts?: React.ReactNode; name?: string }> = ({ type, model, item, redesign, drawn, facts, name }) => {
    const tv = useContext(DesignContext) === 'tv';
    const narrow = useNarrowComputer() && !tv;
    const flow = useFlowWindow() && !tv;
    const tagline = model.tagline && !(redesign && narrow);
    const overview = useRef<HTMLDivElement>(null);
    // The TV cuts the description at 2 lines (round 6c) and keeps its tagline; round 7d's fit cuts further on a series page,
    // except in a window narrower than 4:3, where the page flows.
    const fit = fitOf(redesign, type, { tv, narrow, flow });
    const lines = useFitLines(fit.base, overview, fit.fits && model.overview.length > 0, drawn, item?.Id);
    return <div className='jfmod-titleReading'>
        {model.originalTitle && <div className='tags'>{model.originalTitle}</div>}
        <div className='jfmod-titleText'>{name && <p className='jfmod-tagline'>{name}</p>}{tagline && <p className='jfmod-tagline'>{model.tagline}</p>}{model.overview.length > 0 && <div ref={overview} className='overview'>
            <Clamp lines={lines} computer={redesign} full={{ title: model.title, tagline: model.tagline || undefined, text: <Inline parts={model.overview} /> }}>
                <p data-ds-overview=''><Inline parts={model.overview} /></p></Clamp></div>}</div>
        {redesign && item ? <Credits item={item} byWords={model.byWords} by={model.by.length > 0 && (tv ? model.by.map(part => part.text).join('') : <Inline parts={model.by} />)} /> :
            facts}
    </div>;
};

/** About's title facts: Created by or Directed by, the details (Writers, Studios, …), every genre, the age rating and every tag. */
const aboutFacts = (model: TitleModel, item: BaseItemDto) => {
    const facts: { label: string; value: React.ReactNode }[] = [];
    if (model.by.length) facts.push({ label: model.byWords || (item.Type === 'Series' ? 'Created by' : 'Directed by'), value: <Inline parts={model.by} /> });
    for (const parts of model.details) {
        const labelled = parts[0]?.text.endsWith(': ');
        const label = parts[0]?.text.replace(/: $/, '');
        if (labelled && label !== globalize.translate('Genres')) facts.push({ label, value: <Inline parts={parts.slice(1)} /> });
    }
    if (item.Genres?.length) facts.push({ label: 'Genres', value: item.Genres.join(', ') });
    if (item.OfficialRating) facts.push({ label: 'Age rating', value: item.OfficialRating });
    if (model.tags.length) facts.push({ label: 'Tags', value: <Inline parts={model.tags[0]?.text.endsWith(': ') ? model.tags.slice(1) : model.tags} /> });
    return facts;
};

/** The selected file for About: a movie's Video control, or the series' selected episode and its chosen file. */
const MovieAbout: FC<{ view: HTMLElement; model: TitleModel; item: BaseItemDto }> = ({ view, model, item }) => {
    const names = useLanguageNames();
    // The controller's own file select, which the head's Video control drives (TrackDropdown): About reads and sets it the same way.
    const select = view.querySelector<HTMLSelectElement>('.selectSource');
    const file: AboutFile = { sources: item.MediaSources ?? [], selected: select?.value ?? model.tracks.find(track => track.kind === 'v')?.value, names, onSelect: source => {
        if (!select || !source.Id || select.value === source.Id) return;
        select.value = source.Id;
        select.dispatchEvent(new Event('change', { bubbles: false, cancelable: true }));
    } };
    return <About title={model.title} facts={aboutFacts(model, item)} links={<TitleLinks view={view} type={item.Type ?? ''} links={model.links} />} file={file} />;
};

const SeriesAbout: FC<{ view: HTMLElement; model: TitleModel; item: BaseItemDto; series: SeriesModel }> = ({ view, model, item, series }) => {
    const { episode, names, sources, source, set } = useEpisodeSource(series);
    const file: AboutFile = { sources: sources ?? [], selected: source?.Id ?? undefined, names,
        episode: episode && `S${episode.season}:E${episode.number ?? ''} · ${episode.title}`,
        onSelect: next => set?.({ source: next.Id ?? undefined, audio: undefined, subtitle: undefined }) };
    return <About title={model.title} facts={aboutFacts(model, item)} links={<TitleLinks view={view} type='Series' links={model.links} />} file={file} />;
};

/**
 * Round 7d (the user, 2026-11-17): the first screen is the hero and, on a series, the episode row; the hero grows to fill what the
 * row leaves, so the row's foot sits Bφ² above the screen's foot and Cast starts at the fold (titleTop.scss, `jfmod-screen1`).
 */
const Screen1: FC<{ redesign: boolean; strip: React.ReactNode; children: React.ReactElement }> = ({ redesign, strip, children }) => (redesign ?
    <div className={'jfmod-screen1' + (strip ? ' jfmod-screenRow' : '')}>{children}{strip}</div> : children);

/**
 * The ratings in the head's facts line: from the page's first frame to its last the same ones, with their values as soon as the title's
 * answer is here (ip.29). A redesigned season's and episode's page (`part`) shows its show's (ds.t29).
 */
const HeadRatings: FC<{ view: HTMLElement; item: BaseItemDto; part: boolean }> = ({ view, item, part }) => {
    const { api, user } = useApi();
    const userId = user?.Id ?? '';
    const own = part ? { id: item.SeriesId, type: 'Series' } : { id: item.Id, type: item.Type };
    // The show's ids, for the links: its entry's, which the episode row reads.
    const keyApi = api ?? ({ basePath: '' } as Api);
    const entryId = useQuery({ ...entryIdQuery(keyApi, userId, part && own.id || ''), enabled: false }).data;
    const show = useQuery({ ...entryDetailQuery(keyApi, userId, entryId ?? ''), enabled: false }).data?.entry;
    const title = useMemo(() => {
        if (!part) return nativeRatingTitle(item);
        // Null: the plugin has no entry for it, so there are no ids to come.
        if (!show && entryId !== null) return undefined;
        return { title: item.SeriesName ?? '', movie: false, imdbId: show?.imdbId, tmdbId: show?.tmdbId };
    }, [part, item, show, entryId]);
    if (!api || !userId || !own.id) return null;
    return createPortal(<span className='jfmod-ratingsMount'><NativeRatingsLine key={own.id} api={api} userId={userId} itemId={own.id} type={own.type} title={title} /></span>, slotNode(view, 'ratings'));
};

/** The redesigned head's facts, their shape until the item is read; `children` are the ratings. */
const HeadFacts: FC<{ item?: BaseItemDto; children: React.ReactNode }> = ({ item, children }) => (item ? <FactsLine item={item}>{children}</FactsLine> :
    <div className='meta jfmod-factsLine'><TextPlaceholder lines={1} />{children}</div>);

/** The page root's classes: the golden title head, ds.t20's redesign, and a movie's (top-aligned) hero. */
const rootClass = (titleTop: boolean, redesign: boolean, seriesMain: boolean, type: string, trackWait: boolean) => {
    const names = titleTop ? ['jfmod-titleTop'] : [];
    if (redesign && isPart(type)) names.push('jfmod-oneLine');
    if (redesign) names.push('jfmod-titleE');
    if (redesign && !seriesMain) names.push('jfmod-titleMovie');
    if (trackWait) names.push('jfmod-trackWait');
    return names.join(' ') || undefined;
};

const AboutFoot: FC<{ view: HTMLElement; model: TitleModel; item: BaseItemDto; series: SeriesModel }> = ({ view, model, item, series }) => (series.active ?
    <SeriesAbout view={view} model={model} item={item} series={series} /> : <MovieAbout view={view} model={model} item={item} />);

/** The rows under the head: the series' episodes first, then Cast, Guest Stars (a series' selected episode's), the rest, More Like This. */
const FootRows: FC<{ view: HTMLElement; sections: Sections; series: SeriesModel; item?: BaseItemDto; strip: boolean }> = ({ view, sections, series, item, strip }) => {
    const guestsAfter = sections.filter(section => sectionRank(section.key) < 2).pop();
    const guests = series.active && <GuestStars key='guests' series={series} serverId={item?.ServerId} />;
    // Guest Stars keeps its place in the list by its key: the cast coming before it does not build it again, or take its focus (ip.39).
    const rows: React.ReactNode[] = guestsAfter ? [] : [guests];
    for (const section of sections) {
        rows.push(section.cards.some(card => card.row) ?
            <div key={section.key} className='eps plain' data-ds-section={section.key}>{section.cards.map(card => <Card key={card.key} card={card} view={view} />)}</div> :
            <Section key={section.key} title={sectionRank(section.key) === 0 ? 'Cast' : section.title} name={section.key}>{section.cards.map(card => <Card key={card.key} card={card} view={view} blur={personBlur(item?.People, card)} />)}</Section>);
        if (section === guestsAfter) rows.push(guests);
    }
    return <>{strip && (series.active || series.loading) && <EpisodeStrip series={series} />}{rows}</>;
};

/** The parents or credit line and the metadata under the title (every page but a computer's series and movie, ds.t20). */
const TitleLines: FC<{ view: HTMLElement; model: TitleModel; type: string; item?: BaseItemDto }> = ({ view, model, type, item }) => {
    let here = '';
    if (type === 'Season') here = model.title;
    else if (type === 'Episode' && item?.IndexNumber != null) here = 'Episode ' + item.IndexNumber;
    const watched = item?.UserData?.Played && watchedDate(item.UserData) ? watchedLabel(item.UserData) : null;
    return <>{model.parents.length > 0 && <div className='by'>{model.parents.map((parent, index) => <React.Fragment key={parent.href}>
        {index > 0 && ' › '}<a className='focusable' href={parent.href} onClick={event => {
            if (parent.command) {
                event.preventDefault();
                parent.command.click();
            }
        }}><u>{parent.label}</u></a></React.Fragment>)}{here && ' › ' + here}</div>}
    {!model.parents.length && model.by.length > 0 && <div className='by'><span className='jfmod-byLabel'>{model.byWords}</span> <Inline parts={model.by} underline /></div>}
    <div className='meta'>{type === 'Season' && item?.ProductionYear && <span>{item.ProductionYear}</span>}{type === 'Season' && !!item?.ChildCount && <span>{item.ChildCount} episodes</span>}
        {model.meta.filter(fact => !fact.endsAt).map(fact => <span key={fact.text} className={factClass(fact)}>
            {fact.star && <Icon name='star' />}{fact.critic && <RatingIcon className='rm rt' rating={{ source: 'tomatoes_critic', value: parseFloat(fact.text), scale: 'percent' }} />}{fact.parts.length ? <Inline parts={fact.parts} /> : fact.text}</span>)}
        {model.facts.map(fact => <span key={fact.text}>{fact.href ? <a href={fact.href} target='_blank' rel='noreferrer'>{fact.text}</a> : fact.text}</span>)}
        <Slot view={view} name='ratings' className='jfmod-metaRatings' />
        {type === 'Series' && !!item?.RecursiveItemCount && <span>{item.RecursiveItemCount} episodes · {item.ChildCount} seasons</span>}
        {model.meta.filter(fact => fact.endsAt).map(fact => <span key={fact.text} data-ds-endsat=''><Inline parts={fact.parts} /></span>)}
        {watched && <span className='jfmod-watchedMeta'><Icon name='check' />{watched}</span>}
    </div></>;
};

/**
 * Round 7d's D-pad path (the user, 2026-11-17), the keyboard's arrows on a computer and the remote on the TV: the Play row (Play
 * and the buttons beside it, Left and Right between them) → the track controls (Video always among them; Left and Right between
 * them, OK opens one) → the season pill → the row (selected episode) → Cast, Up retracing it to the control last focused in each. The row's own keys are `useTvKeys`. On a computer the app has no arrow navigation, so the
 * other arrows move the focus here as the TV's does; the mouse is untouched. On the TV a cut description's "more" is a stop between
 * the track controls and the season pill (TVR34, the user 2026-12-13); Left and Right keep it.
 */
export const useDpad = (root: React.RefObject<HTMLDivElement>, on: boolean, tv: boolean) => {
    useEffect(() => {
        const node = root.current;
        if (!on || !node) return;
        let track: HTMLElement | null = null;
        let action: HTMLElement | null = null;
        const first = (selector: string) => Array.from(node.querySelectorAll<HTMLElement>(selector)).find(element => element.offsetParent !== null) ?? null;
        const selected = () => first('.jfmod-epRow .cell.sel') ?? first('.jfmod-epRow .cell[data-key]');
        const tracks = () => (track?.isConnected ? track : first('.gpk .seg.focusable'));
        const play = () => (action?.isConnected ? action : first('.actbar button.play') ?? first('.actbar button'));
        const more = () => (tv ? first('.jfmod-titleReading .overview .jfmod-more.focusable') : null);
        const routes: Record<string, (element: HTMLElement) => HTMLElement | null> = {
            ArrowDown: element => {
                // Down from a control whose list is open goes back into that list (Codex review of ds.t20, P2).
                if (element.getAttribute('aria-expanded') === 'true') {
                    return document.querySelector<HTMLElement>('.vlist [aria-selected=true]') ?? document.querySelector<HTMLElement>('.vlist .vrow');
                }
                if (element.closest('.actbar')) return tracks() ?? more() ?? first('.jfmod-epRow .spill') ?? selected();
                if (element.closest('.gpk')) return more() ?? first('.jfmod-epRow .spill') ?? selected();
                // Another season on its way: the ring waits on the season pill for its episodes (`BrowseSeason.waiting`).
                if (element.closest('.jfmod-epRow .spill')) return first('.jfmod-epRow .erail[inert]') ? element : selected();
                // A movie has no season pill: Down from "more" goes on as the D-pad finds it (Cast).
                if (element === more()) return first('.jfmod-epRow .spill') ?? selected();
                return null;
            },
            ArrowUp: element => {
                if (element.closest('.jfmod-epRow .spill')) return more() ?? tracks() ?? play();
                if (element === more()) return tracks() ?? play();
                if (element.closest('.gpk')) return play();
                return null;
            },
            ArrowLeft: element => (element === more() ? element : null),
            ArrowRight: element => (element === more() ? element : null)
        };
        // The last track control and the last button of the Play row focused, so Up and Down return to them.
        const remember = (event: FocusEvent) => {
            const element = event.target as HTMLElement;
            const seg = element.closest<HTMLElement>('.gpk .seg');
            if (seg) track = seg;
            const button = element.closest<HTMLElement>('.jfmod-hero .actbar button');
            if (button) action = button;
        };
        // Left and Right along the Play row and the track controls, in their drawn order; at either end the focus stays.
        // Only the enabled, visible controls of the row the focus is in (Codex review of 1cfb7e7fec, P2).
        const along = (element: HTMLElement, step: number) => {
            const row = element.closest<HTMLElement>('.actbar, .gpk');
            const items = Array.from(row?.querySelectorAll<HTMLElement>(row.matches('.actbar') ? 'button.focusable' : '.seg.focusable') ?? [])
                .filter(item => item.offsetParent !== null && !item.matches(':disabled, .off, [inert] *'))
                .sort((a, b) => a.getBoundingClientRect().left - b.getBoundingClientRect().left);
            const at = items.findIndex(item => item === element || item.contains(element));
            return at < 0 ? null : items[Math.max(0, Math.min(items.length - 1, at + step))];
        };
        const key = (event: KeyboardEvent) => {
            const element = event.target as HTMLElement;
            // An open track list walks its own rows (TrackField `walkList`).
            if (!node.contains(element) || element.matches('input, textarea, select') || element.closest('.vlist') || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
            const sideways = (event.key === 'ArrowLeft' || event.key === 'ArrowRight') && element.closest('.actbar, .gpk');
            const step = event.key === 'ArrowRight' ? 1 : -1;
            const route = sideways ? along(element, step) : routes[event.key]?.(element);
            if (route) focusManager.focus(route);
            else if (tv || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key) || element === document.body) return;
            else focusManager[({ ArrowLeft: 'moveLeft', ArrowRight: 'moveRight', ArrowUp: 'moveUp', ArrowDown: 'moveDown' } as const)[event.key as 'ArrowLeft']](element);
            event.preventDefault();
            event.stopPropagation();
        };
        node.addEventListener('focusin', remember);
        node.addEventListener('keydown', key);
        return () => {
            node.removeEventListener('focusin', remember);
            node.removeEventListener('keydown', key);
        };
    }, [root, on, tv]);
};

/**
 * The page is drawn in one go (the user, 2026-11-25: "the whole page keeps re-adjusting and moving"): hidden, though laid out and
 * measured, until its name, a series' episodes, its ratings line and the head's picture are in, then shown two frames later, once the fit of the
 * first screen has run. A second at most, counted from the visit (`here`), so a slow or failed read never keeps the page away.
 * A page that `stands` from the press (ip.23) is not hidden: its shapes give way to what is known now in one commit.
 */
const useDrawn = (known: boolean, art: string | undefined, here: boolean, stands: boolean) => {
    const [drawn, setDrawn] = useState(false);
    const [loaded, setLoaded] = useState<string>();
    useEffect(() => {
        if (!art) return;
        const image = new Image();
        image.onload = image.onerror = () => setLoaded(art);
        // The page waits for this picture: it goes ahead of the pictures below it (TVR31; an engine without the hint ignores it).
        image.setAttribute('fetchpriority', 'high');
        image.src = art;
        return () => {
            image.onload = image.onerror = null;
        };
    }, [art]);
    useEffect(() => {
        if (!here) return;
        const cap = setTimeout(() => setDrawn(true), 1000);
        return () => clearTimeout(cap);
    }, [here]);
    const ready = here && known && (!art || loaded === art);
    // Counted from the page's own commit, and shown in the second frame itself: an ordinary effect and update each wait their turn
    // behind the reads and scripts still arriving (ip.19).
    useLayoutEffect(() => {
        if (!ready) return;
        if (stands) {
            setDrawn(true);
            return;
        }
        const show = () => flushSync(() => setDrawn(true));
        let frame = requestAnimationFrame(() => {
            frame = requestAnimationFrame(show);
        });
        return () => cancelAnimationFrame(frame);
    }, [ready, stands]);
    return drawn;
};

/**
 * Whether the TV's track line shows its final labels (Instant pages, ip.5): the line keeps its room until then and is drawn once.
 * A read that never answers (the sources', the language names') gives the line back after a second.
 */
const useTracksFinal = (view: HTMLElement, on: boolean) => {
    const [final, setFinal] = useState(false);
    useEffect(() => {
        if (!on) return;
        let frame = 0;
        // Two frames later, as the page itself (`useDrawn`): the dropdowns' last labels are committed by then.
        const reveal = () => setFinal(true);
        const second = () => {
            frame = requestAnimationFrame(reveal);
        };
        const read = () => {
            if (!view.hasAttribute(TRACKS_FINAL) || frame) return;
            frame = requestAnimationFrame(second);
        };
        const observer = new MutationObserver(read);
        observer.observe(view, { attributes: true, attributeFilter: [TRACKS_FINAL] });
        read();
        const cap = setTimeout(() => setFinal(true), 1000);
        return () => {
            observer.disconnect();
            clearTimeout(cap);
            cancelAnimationFrame(frame);
        };
    }, [view, on]);
    return final;
};

/**
 * A movie's track line on a page that stands from the press: its item's own, still, until upstream's has its final labels (ip.5, ip.19),
 * so the line keeps its room and is drawn once.
 */
const useTrackWait = (view: HTMLElement, here: boolean, stands: boolean, item: BaseItemDto | undefined) => {
    const room = stands && item?.Type === 'Movie' && !item.IsPlaceHolder && !!item.MediaSources?.length;
    const final = useTracksFinal(view, here && room);
    return room && !final;
};

/**
 * Whether the episode row's stills in the window have loaded (the user, 2026-11-26: "during refresh on Lupin I have noticed grey
 * box again"): the page waits for them as for the head's picture, within the same second at most.
 */
const useStillsLoaded = (root: React.RefObject<HTMLElement>, rail: boolean, shown: boolean, placeheld: boolean) => {
    const [loaded, setLoaded] = useState(false);
    // A page that stands from the press does not wait for its stills: their boxes are fixed (Instant pages, ip.5, ip.12).
    const active = rail && !placeheld;
    useEffect(() => {
        // Shown already (the one-second cap): a still that never arrives no longer keeps a frame loop going (review P3-4).
        if (!active || shown) return;
        let frame = 0;
        const check = () => {
            const cards = Array.from(root.current?.querySelectorAll<HTMLElement>('[data-ds-section="episodes"]:not(.jfmod-epLoading) .erail .cell') ?? [])
                .filter(card => card.getBoundingClientRect().right > 0 && card.getBoundingClientRect().left < window.innerWidth);
            // The stills in view load now, not when the hidden page's lazy loading gets to them.
            for (const image of cards.map(card => card.querySelector<HTMLImageElement>('.post img'))) {
                if (image?.loading !== 'lazy') continue;
                // The page waits for these too: ahead of the cast's portraits and the rows below (TVR31).
                image.setAttribute('fetchpriority', 'high');
                image.loading = 'eager';
            }
            // A card without a still draws its glyph at once.
            if (cards.length && cards.every(card => card.querySelector<HTMLImageElement>('.post img')?.complete ?? true)) setLoaded(true);
            else frame = requestAnimationFrame(check);
        };
        frame = requestAnimationFrame(check);
        return () => cancelAnimationFrame(frame);
    }, [root, active, shown]);
    return !active || loaded;
};

/**
 * Whether the ratings line under the title knows what it shows. It keeps a line's room while it reads and gives the room back
 * when the title has no ratings, which moved the buttons and the text up after the page was shown (a season, an episode). A page whose
 * line keeps its room (`held`) has nothing to wait for.
 */
const useRatingsSettled = (view: HTMLElement, shown: boolean, held: boolean) => {
    const [settled, setSettled] = useState(false);
    useLayoutEffect(() => {
        // Once the page is shown the answer no longer matters: the whole view is not watched any more (review P3-4).
        if (shown || held) return;
        const read = () => setSettled(view.hasAttribute('data-jfmod-entry-no-ratings') || !!view.querySelector('[data-ds-slot="ratings"] [data-jfmod-rating-sources]'));
        const observer = new MutationObserver(read);
        observer.observe(view, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-jfmod-rating-sources', 'data-jfmod-entry-no-ratings'] });
        read();
        return () => observer.disconnect();
    }, [view, shown, held]);
    return settled || held;
};

/** A button of the head's action pill (the episode row's pager is an `.actbar.static`). */
const HEAD_ACTION = '.actbar:not(.static) button';

/** The controller's rows under the head, and anything inside them. */
const SECTIONS = '.detailVerticalSection, #childrenContent';
const touchesSections = (records: MutationRecord[]) => records.some(record => {
    const target = record.target instanceof Element ? record.target : record.target.parentElement;
    return !!target?.closest(SECTIONS) || [...Array.from(record.addedNodes), ...Array.from(record.removedNodes)]
        .some(node => node instanceof Element && (node.matches(SECTIONS) || !!node.querySelector(SECTIONS)));
});

/** Whether anything but those rows changed: the head is read again only then (ip.30). */
const touchesHead = (records: MutationRecord[]) => records.some(record => {
    const target = record.target instanceof Element ? record.target : record.target.parentElement;
    return !target?.closest(SECTIONS);
});

interface FootState {
    dirty: boolean; deferred: boolean; held: boolean; cancel: (() => void) | undefined;
    /** The rows last read, and the rows the page shows: a transition read but not drawn yet is drawn at once by a key. */
    next: Sections | null; committed: Sections | null;
}
/** The rows read and drawn between two keys, in a transition React can interrupt, so a key press is served first. */
const buildLater = (view: HTMLElement, state: FootState, set: (sections: Sections) => void) => {
    if (state.cancel) return;
    state.cancel = betweenKeys(() => {
        state.cancel = undefined;
        if (!state.dirty) return;
        state.dirty = false;
        const next = readSections(view);
        state.next = next;
        startTransition(() => set(next));
    });
};

/**
 * A series' page on the TV and a computer is shown with its head and episode row first (Instant pages, ip.14): Cast, Guest Stars,
 * More Like This, chapters, extras and About, all below the fold, are built after it is shown, in a later task.
 * Their place below the fold is held meanwhile (`jfmod-footWait`), so nothing moves and the page keeps its scrollbar; a key
 * pressed before they are in builds them at once, so Down still finds Cast. Every other page draws its rows with its head.
 * The TV builds them, upstream's hidden ones too, one row at a time and only between keys (ip.39): Left, Right and OK do not need them and paid
 * for them all. Down from the episode row before the cast is in builds that alone, which it goes to.
 * Returns whether the rows may draw before their first build (no rows yet is not the same as rows on their way).
 */
interface FootRowsOptions {
    root: React.RefObject<HTMLDivElement>; view: HTMLElement; state: FootState; placeheld: boolean; type: string; drawn: boolean;
    built: Sections | null; set: (sections: Sections) => void;
}
const useFootRows = ({ root, view, state, placeheld, type, drawn, built, set }: FootRowsOptions) => {
    // The rows of a page with an episode row sit under it, below the fold; a movie's first row is in its first screen and comes with the head.
    const deferred = placeheld && hasEpisodeRow(type);
    const tv = useContext(DesignContext) === 'tv';
    state.deferred = deferred;
    state.held = deferred && !drawn;
    useLayoutEffect(() => {
        state.committed = built;
    }, [state, built]);
    useEffect(() => {
        if (deferred && drawn && state.dirty) buildLater(view, state, set);
    }, [view, state, deferred, drawn, set]);
    useEffect(() => {
        const node = root.current;
        if (!node || !deferred) return;
        const now = (event: KeyboardEvent) => {
            // On the TV only Down from the episode row goes to them.
            if (tv && !(drawn && event.key === 'ArrowDown' && (event.target as Element).closest('.jfmod-epRow .erail'))) return;
            if (tv) {
                if (state.committed?.some(section => sectionRank(section.key) === 0)) return;
                // Built just now, it is not in what was last read.
                if (titleStands(view, true)) state.dirty = true;
            } else if (state.held) {
                return;
            }
            state.cancel?.();
            state.cancel = undefined;
            const next = state.dirty ? readSections(view) : state.next;
            state.dirty = false;
            if (!next || next === state.committed) return;
            state.next = next;
            flushSync(() => set(next));
        };
        // Before the page's own keys and the app's navigation, which then find the rows in place.
        node.addEventListener('keydown', now, true);
        return () => node.removeEventListener('keydown', now, true);
    }, [root, view, state, deferred, drawn, tv, set]);
    return !deferred;
};

interface TitlePageProps {
    /** Upstream's page, whose controller this one reads. A redesigned page is built before the route has brought it (ip.23, `titleFirst.tsx`). */
    view?: HTMLElement;
    /** The page's own element, which stands in for the view until then. */
    host: HTMLElement;
    type: string;
    art?: string;
    item?: BaseItemDto;
    /** The address the page opens at, while the window's is still the one before. */
    path?: string;
    /** The title has no file: its controls and tracks keep their shapes until its download is known. */
    noFile?: boolean;
    /** The episode row before the view comes: a page built at the press has its shapes, so the head is painted sooner. */
    rows?: boolean;
    /** The head's controls stand, with the view still to come: the remote goes to them. */
    onControls?: () => void;
    /** More pressed before the page is whole: its menu holds items only the whole page adds. */
    onMore?: () => void;
    /** The page is whole. */
    onDrawn: () => void;
}

/** ds.js head/actbar/sect/season and ds2.js title pages. No controller-owned element is painted here. */
/**
 * The item with the user data its own head just changed (Favourite, Watched), until the server's change brings the item again
 * (`titleCommands.ts`): the head shows the press at once, as upstream's own buttons did.
 */
const useOwnUserData = (root: React.RefObject<HTMLElement>, item: BaseItemDto | undefined) => {
    const [own, setOwn] = useState<{ of: BaseItemDto; userData: OwnUserData['userData'] }>();
    const latest = useRef(item);
    latest.current = item;
    useEffect(() => {
        const node = root.current;
        const changed = (event: Event) => {
            const { itemId, userData } = (event as CustomEvent<OwnUserData>).detail;
            const shown = latest.current;
            if (!shown || !sameItemId(shown.Id, itemId)) return;
            setOwn(current => ({ of: shown, userData: { ...(current?.of === shown ? current.userData : shown.UserData), ...userData } }));
        };
        node?.addEventListener(TITLE_OWN_USERDATA, changed);
        return () => node?.removeEventListener(TITLE_OWN_USERDATA, changed);
    }, [root]);
    return useMemo(() => (item && own?.of === item ? { ...item, UserData: { ...item.UserData, ...own.userData } as BaseItemDto['UserData'] } : item), [item, own]);
};

/**
 * The chosen version's own item: another file of a movie or an episode is an item of its own, with its own resume point, watched and favourite
 * state, which the head shows and changes. None when that is the page's item; `unread` until it is read, and when that failed, and
 * while it is `unsure` which file it is.
 */
const useVersion = (root: React.RefObject<HTMLElement>, item: BaseItemDto | undefined, sourceId: string | null | undefined, unsure = false) => {
    const { api, user } = useApi();
    const other = item && sourceId && !sameItemId(sourceId, item.Id) ? sourceId : '';
    const version = useOwnUserData(root, useQuery(episodeItemQuery(api, user?.Id ?? '', other)).data);
    return { version, unread: unsure || (!!other && !version) };
};

/**
 * A movie's head commands and those of a page with an episode row are the page's own, from the item (ip.17; a season's and an episode's
 * on the redesigned head, `redesign`); the mod's own buttons in upstream's row (Download), a season's Shuffle and the retention
 * countdown on Watched still come from it. An episode's page asks nothing of upstream's row but the countdown (`row`): that row is
 * the last episode's for a moment. Every other page keeps upstream's buttons.
 */
const useHeadCommands = (view: HTMLElement | undefined, item: BaseItemDto | undefined, type: string, redesign: boolean,
    model: Partial<Pick<TitleModel, 'commands' | 'modCommands' | 'playedBadge'>>, { version, unread }: ReturnType<typeof useVersion>, row?: RowCommands) => {
    const mine = type === 'Movie' || type === 'Series' || (redesign && hasEpisodeRow(type));
    const own = useMemo(() => (item && mine ? itemCommands(item, view, version, row, unread) : undefined), [item, mine, view, version, row, unread]);
    const badge = model.playedBadge;
    const listed = model.commands;
    const mod = row ? undefined : model.modCommands;
    return useMemo(() => {
        if (!own) return listed ?? [];
        const shuffle = type === 'Season' ? (listed ?? []).filter(command => command.icon === 'shuffle') : [];
        return [...shuffle, ...own.map(command => (badge && command.icon === 'check' ? { ...command, badge } : command)), ...(mod ?? [])];
    }, [own, badge, mod, listed, type]);
};

/**
 * Play on a series' or a season's page while its episodes are still read (they were slower than the second the page waits), or could not
 * be: it is the episode's the page starts on, once that is known, and never Jellyfin's Next Up in its place (`playWhenKnown`).
 */
const withRowPlay = ({ pending, failed, playWhenKnown }: SeriesModel, type: string, commands: TitleCommand[]) => (
    (pending || failed) && (type === 'Series' || type === 'Season') ? commands.map(command => (command.play ? { ...command, run: playWhenKnown } : command)) : commands);

/** What an episode the plugin alone knows shows: it has no Jellyfin item, so its page has no Watched, Favourite or More. */
const entryItem = (episode: SeriesEpisode, page: BaseItemDto): BaseItemDto => ({ Type: 'Episode', Name: episode.title, IndexNumber: episode.number,
    ParentIndexNumber: episode.season, SeriesId: page.SeriesId, SeriesName: page.SeriesName, ServerId: page.ServerId, RunTimeTicks: episode.ticks,
    PremiereDate: episode.entryEpisode?.airDate, Overview: episode.entryEpisode?.overview });

/** The rest of the page follows a card once its glide is over (`glideMs`), so the glide and the next press are not held up. */
const frames = () => new Promise<void>(resolve => {
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
});

/**
 * An episode's page is its row's selected episode's (ds.t29). The head draws that episode at once from what is held: the list's item, and
 * its own read when it comes (the one the tracks take). What hangs on upstream's hidden page and the plugin's mounts (the download, the
 * version menu, Cast, Scenes, the address) follows once the row rests (`followEpisode`); until then `settled` is false and the page
 * shows nothing of the last episode that could be acted on. An answer for an episode already left finds another one selected.
 */
const useRowEpisode = (view: HTMLElement, root: React.RefObject<HTMLElement>, series: SeriesModel, page: BaseItemDto | undefined, drawn: boolean) => {
    const { api, user } = useApi();
    const userId = user?.Id ?? '';
    const episode = series.follows && series.active ? series.selected : undefined;
    const id = episode ? series.itemId : '';
    const read = useQuery(episodeItemQuery(api, userId, id)).data;
    const settled = !episode || sameItemId(page?.Id, id);
    const item = useMemo(() => {
        if (!episode || !page) return page;
        return read ?? (settled ? page : episode.native) ?? entryItem(episode, page);
    }, [episode, page, read, settled]);
    const address = episode && episodePath(episode, page?.ServerId, id || undefined);
    // The address the page stands at, as it was opened until the row moves.
    const stands = useRef<string>();
    // Left before it had followed (the player opened from the row), it follows when it is back.
    const onScreen = useViewShown(view);
    useEffect(() => {
        if (!drawn || !onScreen || !address || (id && !settled && !read)) return;
        if (settled) stands.current ??= address;
        if (stands.current === address && (settled || !id)) return;
        const moving = !!root.current?.querySelector('.jfmod-epRow .erail')?.contains(document.activeElement);
        const timer = setTimeout(() => {
            if (followEpisode(view, address, settled ? undefined : read)) stands.current = address;
        }, moving ? glideMs(layoutManager.tv) : 0);
        return () => clearTimeout(timer);
    }, [view, root, drawn, onScreen, address, id, settled, read]);
    const { play, download, canAcquire, pressedOn, tracks } = series;
    // The file its Video control shows, once it is this episode's.
    const { source: file, isPlaceholderData } = useEpisodeSource(series, !!episode);
    const source = isPlaceholderData ? undefined : file?.Id ?? undefined;
    // A combined file's watched state is not this episode's. Of its own files the one Play would start: chosen, or the row's own start,
    // before the files are read; this device's of several only then. Jellyfin's list says which episodes have several.
    const own = !episode?.sourceId && !episode?.borrowedItem;
    const version = own ? source ?? tracks?.source : undefined;
    const unsure = own && !version && (episode?.native?.MediaSourceCount ?? 1) > 1;
    const latest = useRef({ address, source });
    latest.current = { address, source };
    const row = useMemo<RowCommands | undefined>(() => (episode ? {
        version,
        unsure,
        fromStart: () => play(episode, true),
        another: canAcquire && episode.hasFile && episode.entryEpisode ? opener => download(episode, opener) : undefined,
        // Its More holds the page's own items (the versions, Keep, Remove After Watching), which come as the page follows.
        ready: async () => {
            const same = pressedOn(episode);
            const here = () => latest.current.address === address && !view.classList.contains('hide');
            if (!settled && address) {
                const next = await queryClient.query(episodeItemQuery(api, userId, id));
                // The row moved on, or the page was left, while it was read: More is not that episode's any more.
                if (!here() || !followEpisode(view, address, next)) throw new Error('The page shows another episode.');
                await frames();
            }
            const shown = latest.current.source ?? id;
            return { source: shown, stands: () => same() && (latest.current.source ?? id) === shown };
        }
    } : undefined), [view, api, userId, id, episode, address, settled, version, unsure, play, download, canAcquire, pressedOn]);
    // The last episode's download, notices and retention keep their room, unseen, until the page has followed the row.
    return { episode, item, settled, row, late: settled ? undefined : 'jfmod-behind' };
};

/** Upstream's hidden file select holds the file the row's Video control shows: the version menu (File History, Keep, Remove) acts on it. */
const FileInStep: FC<{ view: HTMLElement; series: SeriesModel }> = ({ view, series }) => {
    const id = useEpisodeSource(series).source?.Id;
    useEffect(() => {
        const select = view.querySelector<HTMLSelectElement>('.selectSource');
        if (!select) return;
        const step = () => {
            const option = Array.from(select.options).find(candidate => sameItemId(candidate.value, id));
            if (!option || option.selected) return;
            select.value = option.value;
            select.dispatchEvent(new Event('change'));
        };
        step();
        // Upstream fills its select in its own time, and again.
        const filled = new MutationObserver(step);
        filled.observe(select, { childList: true });
        return () => filled.disconnect();
    }, [view, id]);
    return null;
};

/** The file the head shows: a movie's in upstream's select (until that is there, the one Play starts), an episode's page's in its row's own controls. */
const chosenFile = (view: HTMLElement, type: string, item: BaseItemDto | undefined, whole: boolean, row?: RowCommands) => {
    if (type !== 'Movie') return row?.version;
    return view.querySelector<HTMLSelectElement>('.selectSource')?.value || (item && !whole ? shownSource(item)?.Id : undefined);
};

/** A redesigned season's and episode's page: its words are always the item's, on one line each (ds.t29). */
const isPart = (type: string) => type !== 'Movie' && type !== 'Series' && redesignedPage(type);

/** The head's and About's words: a part's and, until upstream's hidden page is filled (ip.19, ip.23), a movie's and a series' are the item's. */
const wordsOf = (model: TitleModel, part: boolean, item: BaseItemDto | undefined, stands: boolean): TitleText =>
    (item && (part || (!model.title && stands)) ? itemText(item) : model);

/** What About says of the row's episode, and its download's state: upstream's hidden page may still be the last episode's. */
const useRowModel = (model: TitleModel, words: TitleText, episode: SeriesEpisode | undefined, item: BaseItemDto | undefined, settled: boolean): TitleModel => useMemo(() => {
    if (!episode || !item) return model;
    const onItsWay = inFlight(episode) ? 'downloading' : undefined;
    return { ...model, ...words, ...itemFacts(item), downloadKind: (settled && model.downloadKind) || onItsWay };
}, [model, words, episode, item, settled]);

/**
 * The page's first screen has all its parts. One that shows more of upstream's hidden page waits for it: a movie's cast, and the poster of
 * a title with no Backdrop. A discovered series' list on its way counts too (its loading row is for the one-second cap only).
 */
const firstScreenIn = ({ type, item, words, model, series, built, art, redesign }: { type: string; item?: BaseItemDto; words: TitleText; model: TitleModel; series: SeriesModel; built: Sections | null; art?: string; redesign: boolean }) => {
    if (!words.title || series.pending || series.loading) return false;
    if (!redesign || isPart(type) || (art && hasEpisodeRow(type))) return true;
    return !!model.title && (hasEpisodeRow(type) || !item?.People?.length || !!built?.some(section => sectionRank(section.key) < 2));
};

interface TrackLineProps {
    view: HTMLElement; type: string; item?: BaseItemDto; model: TitleModel; series: SeriesModel;
    /** Its shapes: the page is not whole, and which file it shows is not known. */
    shapes: boolean;
    noFile?: boolean;
    waiting: boolean; still: boolean; tracksFinal: boolean; downloading: boolean; children?: React.ReactNode;
}
/** The head's track line: a series' selected episode's, a movie's own, or upstream's plain one until the mod's takes its place. */
const TrackLine: FC<TrackLineProps> = ({ view, type, item, model, series, shapes, noFile, waiting, still, tracksFinal, downloading, children }) => <>
    {still && item && <MovieTracks item={item} />}{shapes && !noFile && (!item || hasEpisodeRow(type)) && <TrackPlaceholder />}
    <Slot view={view} name='tracks' />
    {series.active && !shapes && !downloading && <EpisodeTrackFields series={series} placeholder={waiting ? <TrackPlaceholder /> : undefined} inert={waiting} />}
    {children}
    {!series.active && !waiting && model.tracks.length > 0 && <div className='gpk'>
        {model.tracks.map(track => <TrackField key={track.name} kind={track.kind} name={track.name}
            value={<TrackValue closed option={track.options.find(option => option.value === track.value) ?? track.options[0]} />}
            enabled={track.enabled && track.options.length > 1} stacked={false} waiting={!tracksFinal}>
            {track.options.map(option => <ChooseRow key={option.value} selected={option.value === track.value} onChoose={() => {
                track.select.value = option.value;
                track.select.dispatchEvent(new Event('change', { bubbles: true, cancelable: true }));
            }}><TrackValue option={option} /></ChooseRow>)}
        </TrackField>)}
    </div>}
</>;

/** On the TV About comes with More Like This, whose place it had at the foot of the screen until that answered. */
const lastRowIn = (view: HTMLElement, type: string) => !layoutManager.tv || !['Movie', 'Series'].includes(type)
    || view.querySelector('#similarCollapsible')?.hasAttribute('data-jfmod-answered') !== false;

/** The rows under the head, or a movie's cast's shapes until the page is whole. */
const Foot: FC<{ view: HTMLElement; type: string; waiting: boolean; ready: boolean; redesign: boolean; sections: Sections; series: SeriesModel; model: TitleModel; page?: BaseItemDto; item?: BaseItemDto }> = ({ view, type, waiting, ready, redesign, sections, series, model, page, item }) => {
    // Before the title's words are known their height is not either, and the shapes would move down with them.
    if (waiting && !hasEpisodeRow(type)) return item ? <CastPlaceholder /> : null;
    if (!ready) return null;
    return <><FootRows view={view} sections={sections} series={series} item={page} strip={!redesign} />
        {redesign && item && lastRowIn(view, type) && <AboutFoot view={view} model={model} item={item} series={series} />}</>;
};

/** An episode Jellyfin has no item for has no actions, but its main button, as any (Play of a combined file, Download, its air date). */
const pillStands = (device: unknown, commands: TitleCommand[], series: SeriesModel, downloadKind?: string) => commands.length > 0
    || (series.active && (device === 'tv' || (seriesHasMain(series, series.selected) && !underWayWord(series, series.selected, downloadKind))));

/** What the head's controls show is known: a page with an episode row waits for its episodes (its main button is the episode to watch). */
const headKnown = (type: string, item: BaseItemDto | undefined, series: SeriesModel, noFile?: boolean) => !!item && (hasEpisodeRow(type) ? !series.pending : !noFile);

/** The page's words, until its item is read their shapes. */
const Reading: FC<React.ComponentProps<typeof TitleReading>> = props => (props.redesign && !props.item ?
    <div className='jfmod-titleReading'><TextPlaceholder lines={2} /></div> : <TitleReading {...props} />);

/** Before its view has come, the remote is told when the head's controls stand. */
const useControlsTold = (here: boolean, known: boolean, tell?: () => void) => {
    useEffect(() => {
        if (!here && known) tell?.();
    }, [here, known, tell]);
};

/** The hero's picture only from a real Backdrop, the item's own or inherited: upstream's helper falls back to the Primary image,
 * which the 16:9 box would crop; with none the whole poster stands in (Codex review of 1cfb7e7fec, P2). The older heads take any. */
const headArtOf = ({ item, art, type }: { item?: BaseItemDto; art: string; type: string }, redesign: boolean, model: TitleModel) => {
    if (redesign) return item?.BackdropImageTags?.length || item?.ParentBackdropImageTags?.length ? art : undefined;
    return art || (type === 'Person' ? model.image : undefined);
};

/** The page is laid out with an episode row: a series' whose episodes are on their way, or whose item is, has its room. */
const hasRow = (series: SeriesModel, awaited: boolean, type: string) => series.active || series.loading || (awaited && hasEpisodeRow(type));
const Strip: FC<{ series: SeriesModel; ready: boolean }> = ({ series, ready }) => (ready ? <EpisodeStrip series={series} /> : <LoadingRow row />);

/** The page's name, its shape until the item is read. */
const nameOf = (words: TitleText, awaited: boolean) => (awaited ? <TextPlaceholder lines={1} /> : words.title);

/** More, pressed before the page is whole, opens then: its menu holds items only the whole page adds. */
const withMore = (commands: TitleCommand[], waiting: boolean, onMore?: () => void) => (waiting && onMore ?
    commands.map(command => (command.key === 'btnMoreCommands' ? { ...command, run: onMore } : command)) : commands);

/** What the page reads of upstream's hidden one. */
const useModel = (view: HTMLElement, item: BaseItemDto | undefined, here: boolean) => {
    const model = useState(() => readTitle(view, item, false));
    // A page not opened yet is filled with another title (ip.41): what was read from the first one goes.
    const [of, setOf] = useState(item);
    if (!here && of !== item) {
        setOf(item);
        model[1](readTitle(view, item, false));
    }
    return model;
};

const Content: FC<TitlePageProps & { openedPart: boolean }> = ({ openedPart, view: page, host, type: openedAs, art: openedArt = '', item: openedItem, path, noFile, rows: rowReady, onControls, onMore, onDrawn }) => {
    const here = !!page;
    const view = page ?? host;
    // What the page was opened with, until its view tells of a change (`titlePage.ts`).
    const [updated, setUpdated] = useState<{ type: string; art: string; item?: BaseItemDto }>();
    const environment = useMemo(() => updated ?? { type: openedAs, art: openedArt, item: openedItem }, [updated, openedAs, openedArt, openedItem]);
    const [model, setModel] = useModel(view, openedItem, here);
    // The rows under the head, read apart from it: null until first built (`useFootRows`).
    const [built, setBuilt] = useState<Sections | null>(null);
    const foot = useRef<FootState>({ dirty: true, deferred: false, held: true, cancel: undefined, next: null, committed: null });
    const shownItem = useRef(openedItem);
    shownItem.current = environment.item;
    const ref = useRef<HTMLDivElement>(null);
    const focused = useRef(false);
    const hadMain = useRef(false);
    const focusOwnership = useRef<FocusOwnership>();
    const device = useContext(DesignContext);
    useLayoutEffect(() => {
        if (!here || device !== 'tv') return;
        const ownership = createFocusOwnership();
        focusOwnership.current = ownership;
        return () => ownership.release();
    }, [view, here, device]);
    useLayoutEffect(() => {
        if (!here) return;
        const state = foot.current;
        let last = '';
        // `changed`: the page itself was told of a change, which is drawn whatever the hidden page shows.
        const readHead = (changed: boolean) => {
            const next = openingStep('hidden head read', () => readTitle(view, shownItem.current, false));
            const shows = titleShows(view, next);
            if (!changed && shows === last) return;
            last = shows;
            setModel(next);
        };
        const read = (rows: boolean, head = true, changed = true) => {
            state.dirty ||= rows;
            if (head) readHead(changed);
            if (!state.dirty) return;
            if (!state.deferred) {
                state.dirty = false;
                setBuilt(readSections(view));
            } else if (!state.held) {
                buildLater(view, state, setBuilt);
            }
        };
        // The controller builds its hidden page in many steps (a read each): one read of it a frame, and its rows only when they
        // changed. It read the whole page, every card, and drew the page again on each step (29 times opening a series, ip.14).
        let frame = 0;
        let rows = false;
        let head = false;
        let told = false;
        const observer = new MutationObserver(records => {
            rows ||= touchesSections(records);
            head ||= touchesHead(records);
            // The view's own marks are read as the page draws, too.
            told ||= records.some(record => record.target === view);
            frame ||= requestAnimationFrame(() => {
                frame = 0;
                const [changed, heads, marks] = [rows, head, told];
                rows = head = told = false;
                read(changed, heads, marks);
            });
        });
        const source = view.querySelector('.detailPageWrapperContainer');
        if (source) observer.observe(source, { childList: true, subtree: true, attributes: true, characterData: true });
        observer.observe(view, { attributes: true, attributeFilter: ['class', 'data-jfmod-placeholder', 'data-ds-tracks-mounted', 'data-jfmod-download-state', 'data-jfmod-no-download'] });
        const update = (event: Event) => {
            const { detail } = event as CustomEvent<{ type: string; art: string; item?: BaseItemDto }>;
            shownItem.current = detail.item;
            setUpdated(detail);
            read(true);
        };
        const change = () => read(false);
        view.addEventListener('ds-title-update', update);
        view.addEventListener('change', change, true);
        read(true);
        return () => {
            observer.disconnect();
            cancelAnimationFrame(frame);
            state.cancel?.();
            state.cancel = undefined;
            view.removeEventListener('ds-title-update', update);
            view.removeEventListener('change', change, true);
        };
    }, [view, here, setModel]);
    const { type } = environment;
    const part = openedPart || isPart(type);
    const series = useSeriesEpisodes(type === 'Series' || part || redesignedPage(type) ? environment.item : undefined, undefined, path, here);
    const seriesMain = series.active;
    // Whether the page was shown at the last render: the checks below stop then (review P3-4), and start again for a new page.
    const [shown, setShown] = useState(false);
    const { episode, item: pageItem, settled, row, late } = useRowEpisode(view, ref, series, environment.item, shown);
    const item = useOwnUserData(ref, pageItem);
    // ds.t20: a computer's and the TV's movie pages and those with an episode row take the redesigned head, episode row and About
    // (REVIEW.md rounds 6 to 6c; the TV's row below the head with the glide, the user 2026-11-17; a season's and an episode's, ds.t29).
    // Such a page stands from the press (ip.23): its shapes until each part is known, and nothing of it is ever hidden.
    const redesign = (part || redesignedPage(type)) && (!here || !!environment.item);
    // The file chosen in the head's Video list, which draws the page again (`change` above); an episode row's page knows its own.
    const version = useVersion(ref, item, chosenFile(view, type, item, shown, row), row?.unsure);
    const headItem = version.version ?? item;
    // Upstream's plain track line stands only until the page's own takes its place: a list opened on it would close by itself (ip.7).
    const tracksFinal = useTracksFinal(view, model.tracks.length > 0);
    // Laid out as a series' while its episodes are on their way, so nothing moves when they arrive (the pill keeps upstream's Play).
    const awaited = redesign && !item;
    const seriesPage = hasRow(series, awaited, type);
    const headCommands = useHeadCommands(view, item, type, redesign, settled ? model : {}, version, row);
    useDpad(ref, redesign, device === 'tv');
    const headArt = headArtOf(environment, redesign, model);
    // The redesigned head's facts line holds its ratings' room; the older head (season, episode, person) gives it back.
    const ratingsSettled = useRatingsSettled(view, shown, redesign);
    const stillsLoaded = useStillsLoaded(ref, series.active, shown, redesign);
    const words = useMemo(() => wordsOf(model, part, item, redesign), [model, part, item, redesign]);
    const whole = firstScreenIn({ type, item, words, model, series, built, art: headArt, redesign }) && stillsLoaded && ratingsSettled;
    const drawn = useDrawn(whole, redesign ? undefined : headArt, here, redesign);
    const trackWait = useTrackWait(view, here, redesign, item);
    useEffect(() => setShown(drawn), [drawn]);
    const footStands = useFootRows({ root: ref, view, state: foot.current, placeheld: redesign, type: environment.type, drawn, built, set: setBuilt });
    const footReady = footStands || built !== null;
    useEffect(() => {
        // Download is mounted before the controller has revealed Play: wait for the controller's own buttons.
        if (device !== 'tv' || !drawn || !focusOwnership.current?.owned()
            || !headCommands.some(command => ['check', 'heart'].includes(command.icon)) || !ref.current) return;
        const active = document.activeElement;
        const lost = !active || active === document.body;
        // The first frame gave its focus to the same button here as it went (ip.17): the viewer's place is kept.
        if (!focused.current && active && ref.current.contains(active) && active.matches(HEAD_ACTION)) {
            focused.current = true;
            hadMain.current = !!ref.current.querySelector('.actbar button.play');
            return;
        }
        // The main button, when it is a button: its place may hold a slot or a label, which are not stops (TVR20).
        const main = ref.current.querySelector<HTMLElement>('.actbar button.play');
        const arrived = !!main && !hadMain.current;
        hadMain.current = !!main;
        // Once placed, the focus is placed again only when the control that held it is gone (review P2-3), or when the main
        // button arrives in its reserved place: a movie with no file gets Download after the first placement, and the ring the
        // page itself put on "Mark Played" goes to it. The viewer's own input ends the ownership, so a focus they moved is
        // never taken.
        const onAction = focused.current && arrived && !!active && ref.current.contains(active) && active.matches(HEAD_ACTION);
        if (!onAction && (focused.current ? !lost : !lost && !view.contains(active))) return;
        const first = main ?? ref.current.querySelector<HTMLElement>('.actbar button');
        if (first) focusManager.focus(first);
        focused.current = true;
    }, [device, drawn, headCommands, model.downloadKind, view]);
    // The head's action the viewer is on, by the controller's own command, kept so it can be found again: the pill is drawn anew
    // when its primary action arrives (Download on a movie with no file), which removes the focused button. The page's own first
    // placement moves forward only while nobody has pressed anything (above); after a press the viewer's own choice is kept, on
    // the same command, before the next frame (review 2026-12-12, P2-3: Right to Favorite before Download left no focus).
    const lastAction = useRef<{ node: HTMLElement; command?: string; index: number }>();
    useEffect(() => {
        if (device !== 'tv') return;
        const remember = (event: FocusEvent) => {
            const button = event.target instanceof HTMLElement ? event.target.closest<HTMLElement>(HEAD_ACTION) : null;
            const bar = button && ref.current?.contains(button) ? button.closest('.actbar') : null;
            lastAction.current = button && bar ? { node: button, command: button.dataset.dsCommand,
                index: Array.from(bar.querySelectorAll(HEAD_ACTION)).indexOf(button) } : undefined;
        };
        document.addEventListener('focusin', remember, true);
        return () => document.removeEventListener('focusin', remember, true);
    }, [device]);
    useLayoutEffect(() => {
        const last = lastAction.current;
        if (!last || last.node.isConnected || !ref.current) return;
        lastAction.current = undefined;
        const active = document.activeElement;
        if ((active && active !== document.body) || focusOwnership.current?.owned()) return;
        const buttons = Array.from(ref.current.querySelectorAll<HTMLElement>(HEAD_ACTION));
        const target = buttons.find(button => !!last.command && button.dataset.dsCommand === last.command)
            ?? buttons[Math.min(last.index, buttons.length - 1)];
        if (target) focusManager.focus(target);
    });
    // Shown while its episodes were on their way, a series' page had upstream's Play focused; the episodes replace it with the
    // main button, which takes the focus it leaves behind.
    useEffect(() => {
        if (device !== 'tv' || !seriesMain || !focused.current || !ref.current) return;
        if (document.activeElement && document.activeElement !== document.body) return;
        const main = ref.current.querySelector<HTMLElement>('.actbar button.play');
        if (main) focusManager.focus(main);
    }, [device, seriesMain]);
    useLayoutEffect(() => {
        if (!drawn) return;
        onDrawn();
    }, [drawn, onDrawn, view]);
    useLayoutEffect(() => {
        if (drawn) titleStands(view);
    }, [drawn, onDrawn, view]);
    const waiting = redesign && !drawn;
    const known = headKnown(type, item, series, noFile);
    const shapes = waiting && !known;
    useControlsTold(here, known, onControls);
    const cutName = useCutName(ref, words.title, part);
    const rowModel = useRowModel(model, words, episode, item, settled);
    const lines = redesign ? <HeadFacts item={item}><Slot view={view} name='ratings' className='jfmod-metaRatings'><RatingsPlaceholder /></Slot></HeadFacts> :
        <TitleLines view={view} model={model} type={environment.type} item={item} />;
    const { commands: listed, anotherQuality, download } = headPill(headCommands, series, rowModel.downloadKind);
    usePillMenuItem(view, anotherQuality, headItem, ANOTHER_QUALITY);
    const commands = withRowPlay(series, type, withMore(listed, waiting, onMore));
    const pill = shapes ? <ActionsPlaceholder /> : pillStands(device, commands, series, rowModel.downloadKind) && <TitlePill view={view} item={headItem} commands={commands} series={series} split={splitKind(device, type, part)}
        redesign={redesign} download={download} state={rowModel} />;
    // A series' seasons are the slider's now: no season row (ds.t14). The last episode's rows go when the row moves (they play it), its
    // cast stays until the new one's comes.
    const sections = footSections(built ?? [], seriesPage, type)
        .filter(section => sectionRank(section.key) === 0 || (settled && !otherScenes(section, environment.item)));
    const reading = <Reading type={environment.type} model={words} item={item} redesign={redesign} drawn={drawn} name={cutName}
        facts={<TitleFacts view={view} type={environment.type} model={model} />} />;
    const strip = seriesPage && <Strip series={series} ready={here || !!rowReady} />;
    // A person's page takes the golden title head and rows on a computer (ds.t15); phone, tablet and TV keep its old head.
    const titleTop = environment.type !== 'Person' || device === 'computer';
    return <div ref={ref} className={rootClass(titleTop, redesign, seriesPage, type, trackWait)} style={redesign || drawn ? undefined : { opacity: 0, pointerEvents: 'none' }}>
        <Screen1 redesign={redesign} strip={strip}><Head titleTop={titleTop} title={nameOf(words, awaited)} poster={model.image} posterBlur={model.blur} art={headArt} blur={backdropBlur(environment.item)} lines={lines} pill={pill} wide={environment.type === 'Episode'} icon={environment.type === 'Person' ? 'person' : undefined}
            hero={redesign} reading={redesign && reading} fade={redesign}>
            <Slot view={view} name='notice' className={late} />
            <TrackLine view={view} type={type} item={item} model={model} series={series} shapes={shapes} noFile={noFile} waiting={waiting} still={trackWait} tracksFinal={tracksFinal}
                downloading={!!underWayWord(series, episode, rowModel.downloadKind)}>{episode && settled && <FileInStep view={view} series={series} />}</TrackLine>
            <Slot view={view} name='download' className={late} />
            {!redesign && reading}
            <Slot view={view} name='augment' className={late} />
        </Head></Screen1>
        {environment.item && <HeadRatings view={view} item={environment.item} part={part && redesign} />}
        <div className={'plain titlefoot' + (footReady ? '' : ' jfmod-footWait')}><Slot view={view} name='sections' />
            <Foot view={view} type={type} waiting={waiting} ready={footReady} redesign={redesign} sections={sections} series={series} model={rowModel} page={environment.item} item={item} /></div>
    </div>;
};
/** A season's and an episode's page opened redesigned stays so in a window made narrower: the older one's lists went as it opened (`nativeEntryDetails.js`). */
export const TitlePage: FC<TitlePageProps> = props => {
    const [part] = useState(() => isPart(props.type));
    return <Root tabletAsComputer keepDevice={part}><Content {...props} openedPart={part} /></Root>;
};

export const clearTitleSlots = (view: HTMLElement) => slots.delete(view);
/** The page's slots are its view's once that is there. */
export const giveTitleSlots = (host: HTMLElement, view: HTMLElement) => {
    const own = slots.get(host);
    if (own) slots.set(view, own);
    slots.delete(host);
};
