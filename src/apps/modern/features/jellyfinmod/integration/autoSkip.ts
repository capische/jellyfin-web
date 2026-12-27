import type { MediaSegmentDto } from '@jellyfin/sdk/lib/generated-client/models/media-segment-dto';
import { MediaSegmentType } from '@jellyfin/sdk/lib/generated-client/models/media-segment-type';
import { MediaType } from '@jellyfin/sdk/lib/generated-client/models/media-type';
import { isPastSegment } from 'apps/legacy/features/playback/utils/mediaSegments';

import focusManager from 'components/focusManager';
import layoutManager from 'components/layoutManager';
import type { PlaybackManager } from 'components/playback/playbackmanager';
import { EventType } from 'constants/eventType';
import { TICKS_PER_MILLISECOND, TICKS_PER_SECOND } from 'constants/time';
import globalize from 'lib/globalize';
import { ServerConnections } from 'lib/jellyfin-apiclient';
import * as userSettings from 'scripts/settings/userSettings';
import type { PlayerPlugin } from 'types/plugin';
import Events from 'utils/events';
import { getRecapName } from '../api/modApi';
import { icons } from '../design/icons';
import './autoSkip.scss';

/**
 * Auto-skip with a countdown (IDB3; design C chosen by the user 2026-12-04; guide `autoskip-countdown.md`). Upstream's per-user
 * Media Segment Action "Skip" counts down 5 s on one glass pill before it skips: *Skipping Intro* (Recap, or Previously On when
 * the subtitles say so, Preview, Credits), or
 * *Next Episode* when the credits run to the end and something plays after them (Up Next then waits for the credits instead
 * of the last 30–40 s). The pill fills blue over the 5 s; its round × (and Back, and Esc) cancels and the segment plays; the
 * count holds while playback is paused. "Ask to Skip" and "None" stay upstream's.
 * A segment counts down every time playback comes to its start. After that, and in one jumped into, a Skip button in the pill's
 * place shows and goes with the player's controls while playback is inside it (skp.1, reviews/player-skip; pr.10, the user
 * 2026-12-19: "It should be visible with controls"). A cancel with the controls up turns the pill into it. *Next Episode*
 * leaves nothing.
 */

const COUNTDOWN_MS = 5000;
const LEAVE_MS = 236;
/** The hand-over is done at φ⁻⁶ + φ⁻³ s (0.056 s + 0.236 s); the CSS holds the steps. */
const HAND_MS = 292;
/** How long a recap's countdown waits for the server to say what its subtitles call it (idb.r1). */
const RECAP_WAIT_MS = 1500;
/** How far into a segment still counts as its start: playback's time is read up to a second apart, on a busy TV more. */
const START_TICKS = 3 * TICKS_PER_SECOND;

type Player = PlayerPlugin | undefined;

/**
 * The item's recap, and whether its English subtitles announce it as "Previously on" (idb.r1, the user 2026-12-18);
 * `settled` once the server answered or `RECAP_WAIT_MS` passed.
 */
let recap: { segment: MediaSegmentDto; previouslyOn: boolean; settled: boolean; ready: Promise<void> } | undefined;

/** The segment's name: upstream's, but Credits for an outro and Previously On for a recap its subtitles call so. */
const segmentName = (segment: MediaSegmentDto) => {
    if (segment.Type === MediaSegmentType.Outro) return globalize.translate('MediaSegmentCredits');
    if (recap?.segment === segment && recap.previouslyOn) return globalize.translate('MediaSegmentPreviouslyOn');
    return globalize.translate(`MediaSegmentType.${segment.Type}`);
};

/** The pill: the sentence, the same sentence again inside the blue fill (clipped with it), and the round ×. */
const pillHtml = (say: string) => {
    const cancel = globalize.translate('ButtonCancel');
    return `<div class="jfmod-cap" role="timer"><span class="jfmod-capSay">${say}</span>`
        + `<span class="jfmod-capFill" aria-hidden="true"><span class="jfmod-capClip"><span class="jfmod-capSay">${say}</span></span></span>`
        + `<button type="button" class="jfmod-capX focusable" aria-label="${cancel}" title="${cancel}" data-tip="${cancel}">`
        + '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>';
};

/** Where the credits stand for the item playing: the mod owns its Up Next from the moment the segments say so. */
let credits: { segment: MediaSegmentDto } | undefined;
/** The pill while it counts down, or the Skip button. */
let card: { segment: MediaSegmentDto; slot: HTMLElement; stop: () => void; counting: boolean } | undefined;

/** A segment whose countdown has run, or will not: Skip is offered with the controls while playback is inside it. */
interface Offer {
    segment: MediaSegmentDto;
    inside: () => boolean;
    passed: () => boolean;
    label: () => string;
    skip: () => void;
    /** Skipped: not offered again until playback goes on past the segment, or before it. A TV reports the place it left once more after the seek. */
    leaving: boolean;
}
const offers = new Map<MediaSegmentDto, Offer>();
/** Whether the player's controls show. */
let controls = false;
let watch: ReturnType<typeof setInterval> | undefined;

/** Counts the items played, so segments fetched for an item that has since stopped are dropped. */
let playback = 0;

/** The playing item's segments, for the marks on the bar (`segmentMarks.ts`): the types whose action is not None. */
let playing: MediaSegmentDto[] = [];
const watchers = new Set<(segments: MediaSegmentDto[]) => void>();
const setPlaying = (segments: MediaSegmentDto[]) => {
    playing = segments;
    for (const watcher of watchers) watcher(segments);
};

/** Calls back with the playing item's segments now and whenever they change. Returns its stop. */
export const watchSegments = (watcher: (segments: MediaSegmentDto[]) => void) => {
    watchers.add(watcher);
    watcher(playing);
    return () => {
        watchers.delete(watcher);
    };
};

/** Focus leaving a button that goes: to Pause when the controls show (upstream's Skip does the same), else nowhere. */
const handFocusOn = (slot: HTMLElement) => {
    const focused = document.activeElement as HTMLElement | null;
    if (!focused || !slot.contains(focused)) return;
    focused.blur();
    const pause = slot.parentElement?.querySelector('.videoOsdBottom .btnPause');
    if (pause && focusManager.isCurrentlyFocusable(pause)) focusManager.focus(pause);
};

/** Ends the pill or the Skip button: the pill sinks out (no movement with reduced motion), Skip fades as upstream's does. */
const hideCard = () => {
    if (!card) return;
    const { slot, stop } = card;
    card = undefined;
    stop();
    handFocusOn(slot);
    slot.classList.add('jfmod-out');
    setTimeout(() => slot.remove(), LEAVE_MS + 50);
};

/** The pill's place in the player on screen: a player left by Back stays in the document, hidden, while the view cache keeps it. */
const openSlot = () => {
    const anchor = document.querySelector('.page:not(.hide) > .upNextContainer');
    if (!anchor?.parentElement) return undefined;
    const slot = document.createElement('div');
    slot.className = 'jfmod-capSlot';
    // A press on it never reaches the video.
    const keep = (e: Event) => e.stopPropagation();
    slot.addEventListener('pointerdown', keep);
    slot.addEventListener('click', keep);
    anchor.parentElement.insertBefore(slot, anchor.nextSibling);
    return slot;
};

const addSkipButton = (slot: HTMLElement, offer: Offer) => {
    const skip = document.createElement('button');
    skip.type = 'button';
    skip.className = 'jfmod-capSkip focusable';
    skip.innerHTML = `<span>${offer.label()}</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${icons.next}"/></svg>`;
    skip.addEventListener('click', () => {
        hideCard();
        offer.skip();
    });
    slot.append(skip);
    return skip;
};

/** The offer playback is inside now, if its countdown is not on screen. */
const dueOffer = () => {
    let due: Offer | undefined;
    offers.forEach(offer => {
        if (offer.leaving && offer.passed()) offer.leaving = false;
        if (!offer.leaving && offer.inside()) due ??= offer;
    });
    return card?.counting ? undefined : due;
};

/** Shows Skip with the controls and takes it away with them, or once playback has left its segment. It takes no focus. */
const followControls = () => {
    const due = dueOffer();
    if (card?.counting) return;
    const offer = controls ? due : undefined;
    if (card && card.segment !== offer?.segment) hideCard();
    if (!offer || card) return;
    const slot = openSlot();
    if (!slot) return;
    slot.classList.add('jfmod-capWith');
    addSkipButton(slot, offer);
    card = { segment: offer.segment, slot, stop: () => undefined, counting: false };
};

// The event comes just before upstream shows or hides the controls; the subtitle appearance panel hides them without one.
Events.on(document, EventType.SHOW_VIDEO_OSD, (_e: unknown, open: boolean) => {
    controls = open;
    followControls();
});
const readControls = () => {
    const low = document.querySelector('.page:not(.hide) .videoOsdBottom');
    controls = !!low && !low.classList.contains('videoOsdBottom-hidden') && !low.classList.contains('hide');
    followControls();
};

/** Whether the controls would bring Skip, and the button while it shows: the TV's Up lands on it (`paintTv` in playerTouch.ts). */
export const skipIsDue = () => !!dueOffer();
export const shownSkip = () => card?.slot.querySelector<HTMLElement>('.jfmod-capSkip') ?? undefined;

/** A new item plays: its segments and upstream's actions, read once they are fetched (`forPlayback` from `resetAutoSkip`). */
export function noteSegments(forPlayback: number, segments: MediaSegmentDto[], skips: (type: MediaSegmentType) => boolean) {
    if (forPlayback !== playback) return;
    hideCard();
    setPlaying(segments);
    // The credits that may bring Up Next are the ones that end last: an item with credits before and after a post-credits scene
    // has two Outros, and only the closing one can reach the end.
    const outro = segments.filter(segment => segment.Type === MediaSegmentType.Outro)
        .reduce<MediaSegmentDto | undefined>((last, segment) => (!last || (segment.EndTicks ?? 0) > (last.EndTicks ?? 0) ? segment : last), undefined);
    credits = outro && skips(MediaSegmentType.Outro) ? { segment: outro } : undefined;
    recap = undefined;
    const recapSegment = segments.find(segment => segment.Type === MediaSegmentType.Recap);
    const serverId = ServerConnections.currentApiClient()?.serverId();
    const api = serverId ? ServerConnections.getApi(serverId) : undefined;
    if (!recapSegment?.ItemId || !skips(MediaSegmentType.Recap) || !api) return;
    // An older plugin, an error or no answer in time: Recap.
    const entry = { segment: recapSegment, previouslyOn: false, settled: false, ready: Promise.resolve() };
    const answer = getRecapName(api, recapSegment.ItemId).then(previouslyOn => {
        entry.previouslyOn = previouslyOn;
    }, () => undefined);
    entry.ready = Promise.race([answer, new Promise<void>(resolve => setTimeout(resolve, RECAP_WAIT_MS))]).then(() => {
        entry.settled = true;
    });
    recap = entry;
}

/** Playback stopped or the next item started: nothing of the last item counts down any more. Returns the new playback's number. */
export function resetAutoSkip() {
    hideCard();
    clearInterval(watch);
    watch = undefined;
    offers.clear();
    credits = undefined;
    recap = undefined;
    setPlaying([]);
    return ++playback;
}

/** The credits run to the end, something plays after them and Up Next is on: upstream's own rule for its Up Next. */
const creditsLeadToNext = (playbackManager: PlaybackManager, segment: MediaSegmentDto, runtimeTicks: number) => !!runtimeTicks
    && (segment.EndTicks ?? Infinity) >= runtimeTicks - TICKS_PER_SECOND
    && !!playbackManager.getNextItem()
    && userSettings.enableNextVideoInfoOverlay();

const nextName = (playbackManager: PlaybackManager) =>
    globalize.translate(playbackManager.getNextItem()?.item?.Type === 'Episode' ? 'HeaderNextEpisode' : 'HeaderNextVideo');

/** The segment's name in the scrub bubble: *Credits · Next Episode* where the credits bring the next item. */
export const segmentLabel = (playbackManager: PlaybackManager, segment: MediaSegmentDto, runtimeTicks: number) => {
    const leads = segment.Type === MediaSegmentType.Outro && creditsLeadToNext(playbackManager, segment, runtimeTicks);
    return leads ? `${segmentName(segment)} · ${nextName(playbackManager)}` : segmentName(segment);
};

/** For the player: true while this item's credits bring the next item, so upstream's Up Next does not open 30–40 s before the end. */
export const creditsUpNext = (playbackManager: PlaybackManager, runtimeTicks: number) =>
    !!credits && creditsLeadToNext(playbackManager, credits.segment, runtimeTicks);

/**
 * Shows the pill in the player and counts down: the fill grows over 5 s and holds while playback is paused; at 0 `onDone`;
 * the × or Back (the remote's Back, Esc) cancels. A press on the pill's body does nothing and never reaches the video.
 * With an `offer` and the controls up a cancel turns the pill into Skip (`handOver`); otherwise it just goes, and Skip comes
 * with the controls (`followControls`). *Next Episode* has no offer.
 */
function showPill(playbackManager: PlaybackManager, player: Player, segment: MediaSegmentDto, say: string, stillDue: () => boolean, onDone: () => void, offer?: Offer) {
    hideCard();
    const slot = openSlot();
    if (!slot) return false;
    slot.innerHTML = pillHtml(say);
    const pill = slot.querySelector<HTMLElement>('.jfmod-cap')!;
    const clip = slot.querySelector<HTMLElement>('.jfmod-capClip')!;
    const button = slot.querySelector<HTMLButtonElement>('.jfmod-capX')!;

    let elapsed = 0;
    let last = Date.now();
    let timer: ReturnType<typeof setInterval> | undefined;
    let shown = -1;
    // What had focus before × took it on the TV: it gets it back on a cancel.
    let before: Element | null = null;
    const stop = () => {
        if (timer) clearInterval(timer);
        timer = undefined;
        window.removeEventListener('command', onCommand, true);
        document.removeEventListener('keydown', onKey, true);
    };
    const cancel = () => {
        if (card?.slot === slot) hideCard();
    };
    /** The viewer's cancel (×, Back, Esc): the segment plays. */
    const userCancel = () => {
        if (card?.slot !== slot) return;
        if (!offer || !controls) {
            cancel();
            return;
        }
        stop();
        if (slot.contains(document.activeElement)) {
            (document.activeElement as HTMLElement).blur();
            if (before?.isConnected && focusManager.isCurrentlyFocusable(before)) focusManager.focus(before);
        }
        card.counting = false;
        card.stop = handOver(slot, offer);
    };
    // Back (the remote, a gamepad, Esc on the TV) arrives as the input manager's command; Esc on a computer as a key.
    function onCommand(e: Event) {
        if ((e as CustomEvent<{ command?: string }>).detail?.command !== 'back') return;
        e.preventDefault();
        e.stopPropagation();
        userCancel();
    }
    function onKey(e: KeyboardEvent) {
        if (e.key !== 'Escape' || layoutManager.tv) return;
        e.preventDefault();
        e.stopPropagation();
        userCancel();
    }
    const tick = () => {
        const now = Date.now();
        if (!playbackManager.paused(player)) elapsed += now - last;
        last = now;
        if (!stillDue()) {
            cancel();
            return;
        }
        clip.style.width = `${Math.min(100, (elapsed / COUNTDOWN_MS) * 100)}%`;
        const seconds = Math.max(0, Math.ceil((COUNTDOWN_MS - elapsed) / 1000));
        if (seconds !== shown) {
            shown = seconds;
            pill.setAttribute('aria-label', globalize.translate('MediaSegmentCountdownLabel', say, seconds));
        }
        if (elapsed >= COUNTDOWN_MS) {
            cancel();
            onDone();
        }
    };

    button.addEventListener('click', userCancel);
    window.addEventListener('command', onCommand, true);
    document.addEventListener('keydown', onKey, true);
    card = { segment, slot, stop, counting: true };
    timer = setInterval(tick, 100);
    tick();
    if (layoutManager.tv) {
        setTimeout(() => {
            if (card?.slot !== slot || !slot.contains(button)) return;
            before = document.activeElement;
            focusManager.focus(button);
        }, 50);
    }
    return true;
}

/**
 * The hand-over (skp.1): the sentence, fill and × fade out; the box narrows on its right edge to the Skip button's width and
 * turns white; Skip's label and glyph fade in (the steps are in autoSkip.scss). Skip takes no focus; `followControls` ends it.
 * Returns its stop.
 */
function handOver(slot: HTMLElement, offer: Offer) {
    const pill = slot.querySelector<HTMLElement>('.jfmod-cap');
    const skip = addSkipButton(slot, offer);
    const morph = !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    let done: ReturnType<typeof setTimeout> | undefined;
    if (pill) {
        pill.setAttribute('aria-hidden', 'true');
        pill.style.width = `${pill.offsetWidth}px`;
        slot.classList.add('jfmod-hand');
        // The start is laid out before the end is set, so the width and the colour run from the pill's own.
        // eslint-disable-next-line sonarjs/void-use
        void pill.offsetWidth;
        if (morph) pill.style.width = `${skip.offsetWidth}px`;
        slot.classList.add('jfmod-handGo');
        done = setTimeout(() => {
            // Skip takes over the white box at once: its own background comes back without its colour transition.
            skip.style.transition = 'none';
            pill.remove();
            slot.classList.remove('jfmod-hand', 'jfmod-handGo');
            // eslint-disable-next-line sonarjs/void-use
            void skip.offsetWidth;
            skip.style.removeProperty('transition');
        }, HAND_MS);
    }
    return () => clearTimeout(done);
}

/**
 * *Next Episode* at 0: the next item plays now only where upstream would play it at the end, with the user's *Play next
 * episode automatically* on (or a next item that is not a video). Otherwise the credits are skipped to their end, as
 * upstream's own skip does, and upstream decides there. Credits without an end go to the next item, as upstream's skip does.
 */
function playNextOrSkip(playbackManager: PlaybackManager, player: Player, segment: MediaSegmentDto) {
    const next = playbackManager.getNextItem()?.item;
    const end = segment.EndTicks;
    if (!end || !next) {
        playbackManager.nextTrack(player);
        return;
    }
    const forPlayback = playback;
    void Promise.resolve(ServerConnections.getApiClient(next.ServerId)?.getCurrentUser())
        .then(user => !!user?.Configuration?.EnableNextEpisodeAutoPlay || next.MediaType !== MediaType.Video, () => false)
        .then(autoPlay => {
            if (forPlayback !== playback) return;
            if (autoPlay) playbackManager.nextTrack(player);
            else playbackManager.seek(end, player);
        });
}

/**
 * Whether the pill counting for this segment stays. The manager asks again for it only when playback went back inside it: a seek
 * back past its first seconds ends the count and the segment plays, with Skip offered as for one jumped into; back to its start it
 * counts down again (Codex Astra review of the web, P2 9).
 */
const keepsCounting = (segment: MediaSegmentDto, now: number, lastTime: number, jumpedIn: boolean) => {
    if (!card?.counting || card.segment !== segment) return false;
    if (!(lastTime > 0 && now < lastTime - TICKS_PER_SECOND)) return true;
    if (jumpedIn) hideCard();
    return false;
};

/**
 * Upstream's Skip action for a segment playback has just entered. Returns false when upstream's own skip should run instead: it
 * ignores a segment shorter than a second. Otherwise it counts down on the pill: *Next Episode* for credits that lead to the next
 * item, else *Skipping Intro* (Recap, Preview, Credits). One that playback jumped into past its start only offers Skip with the
 * controls. `lastTime` is -1 or 0 when the item starts inside a segment (a resume), which counts down.
 */
export function countDownToSkip(playbackManager: PlaybackManager, player: Player, segment: MediaSegmentDto, lastTime: number): boolean {
    if (segment.StartTicks && segment.EndTicks && segment.EndTicks - segment.StartTicks < TICKS_PER_SECOND) return false;
    const start = segment.StartTicks ?? 0;
    const now = playbackManager.currentTime(player) * TICKS_PER_MILLISECOND;
    const jumpedIn = lastTime > 0 && now > start + START_TICKS;
    // Its pill is counting and stays, or its skip is still landing. A pill for another segment gives way to this one.
    if (keepsCounting(segment, now, lastTime, jumpedIn) || offers.get(segment)?.leaving) return true;
    // The recap's name is on its way: the countdown waits for it, at most RECAP_WAIT_MS (idb.r1).
    const inside = () => {
        const time = playbackManager.currentTime(player) * TICKS_PER_MILLISECOND;
        return time >= start - TICKS_PER_SECOND && (segment.EndTicks === undefined || time < segment.EndTicks);
    };
    if (recap?.segment === segment && !recap.settled) {
        const forPlayback = playback;
        // Only while playback is still in the recap and no other segment's pill counts: an answer that comes after a jump into
        // the intro never takes the intro's countdown away (Codex Astra review of the web, P2 10).
        void recap.ready.then(() => {
            if (forPlayback !== playback || !inside() || (card?.counting && card.segment !== segment)) return;
            countDownToSkip(playbackManager, player, segment, jumpedIn ? lastTime : -1);
        });
        return true;
    }

    if (segment.Type === MediaSegmentType.Outro && creditsLeadToNext(playbackManager, segment, playbackManager.duration(player))) {
        // Jumped back into, upstream's Up Next has them; jumped ahead into, they count down.
        const jumpedBack = jumpedIn && lastTime > start;
        credits = jumpedBack ? undefined : { segment };
        return jumpedBack || showPill(playbackManager, player, segment, nextName(playbackManager), inside, () => playNextOrSkip(playbackManager, player, segment));
    }
    const offer: Offer = offers.get(segment) ?? {
        segment,
        inside,
        passed: () => isPastSegment(segment, playbackManager.currentTime(player) * TICKS_PER_MILLISECOND),
        label: () => globalize.translate('MediaSegmentSkipPrompt', segmentName(segment)),
        skip: () => {
            offer.leaving = true;
            if (segment.EndTicks) playbackManager.seek(segment.EndTicks, player);
            else playbackManager.nextTrack(player);
        },
        leaving: false
    };
    offers.set(segment, offer);
    watch ??= setInterval(readControls, 250);
    if (jumpedIn) return true;
    const say = globalize.translate('MediaSegmentSkipping', segmentName(segment));
    return showPill(playbackManager, player, segment, say, inside, offer.skip, offer);
}
