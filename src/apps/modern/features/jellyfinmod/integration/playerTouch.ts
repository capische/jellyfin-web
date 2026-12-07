import actionsheet from 'components/actionSheet/actionSheet';
import { playbackManager } from 'components/playback/playbackmanager';
import layoutManager from 'components/layoutManager';
import { appRouter } from 'components/router/appRouter';
import globalize from 'lib/globalize';
import browser from 'scripts/browser';
import { getDisplayRunningTime } from 'scripts/datetime';
import { getKeyName } from 'scripts/keyboardNavigation';
import * as userSettings from 'scripts/settings/userSettings';
import { icons } from '../design/icons';
import './playerTouch.scss';

/* The iPhone player held upright (reviews/player-controls, approved 2026-12-05; gate 1): the transport on the picture, skip
   back and forward with the viewer's Playback lengths, double-tap seeking, Close / PiP / AirPlay at the top and the tools row
   at the bottom. Upstream's controller and its buttons stay; this adds the mod's buttons beside them and the gestures, and
   playerTouch.scss lays them out. Every other device and orientation keeps today's player. Guide: player-controls.md. */

const portrait = window.matchMedia('(orientation: portrait)');
const TAP_MS = 300;
const FEEDBACK_MS = 800;

const svg = (name: keyof typeof icons) => `<svg data-ds-icon="${name}" viewBox="0 0 24 24" aria-hidden="true"><path d="${icons[name]}"/></svg>`;

/** The round arrow with the length inside it (the mockup's glyph); forward is the mirror of back. The baseline puts Inter Bold's
 * digits' ink centre on the ring's centre (12, 12). */
const skipGlyph = (seconds: number, forward: boolean) => '<svg class="jfmod-pcSkipGlyph" viewBox="0 0 24 24" aria-hidden="true">'
    + `<g${forward ? ' transform="translate(24 0) scale(-1 1)"' : ''}>`
    + '<path d="M12 3a9 9 0 1 1-8.2 5.3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'
    + '<path d="M14.6 0.6 12 3l2.6 2.4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></g>'
    + `<text x="12" y="15.25" text-anchor="middle" font-size="9" font-weight="700" fill="currentColor">${seconds}</text></svg>`;

// The setters double as getters when given no value (upstream's userSettings).
const lengths = () => ({
    back: Math.round(userSettings.skipBackLength(undefined) / 1000),
    forward: Math.round(userSettings.skipForwardLength(undefined) / 1000)
});

/** True on an iPhone's player held upright: the layout playerTouch.scss draws. */
const upright = (view: Element) => view.classList.contains('plat-iphone') && view.classList.contains('dev-phone') && portrait.matches;

/** The skip feedback (guide player-controls.md): one disc per side, the arrow turning, the ripple and the running total, which
 * grows while the skips keep coming on the same side (YouTube's). The iPhone shows it over its skip buttons; every other
 * layout over the middle of the half it skips towards. */
const skipFeedback = (view: HTMLElement) => {
    const discs = (['back', 'forward'] as const).map(side => {
        const disc = document.createElement('div');
        disc.className = 'jfmod-pcTap';
        disc.dataset.side = side;
        view.append(disc);
        return disc;
    });
    const paint = () => {
        const { back, forward } = lengths();
        discs[0].innerHTML = `<span class="jfmod-pcRipple"></span>${skipGlyph(back, false)}<span class="jfmod-pcTapSays"></span>`;
        discs[1].innerHTML = `<span class="jfmod-pcRipple"></span>${skipGlyph(forward, true)}<span class="jfmod-pcTapSays"></span>`;
    };
    let timer: ReturnType<typeof setTimeout> | undefined;
    let side: 0 | 1 | undefined;
    let total = 0;
    const show = (to: 0 | 1) => {
        const { back, forward } = lengths();
        total = (side === to ? total : 0) + (to ? forward : back);
        side = to;
        discs.forEach(disc => {
            disc.classList.remove('go');
            if (disc !== discs[to]) disc.classList.remove('on');
        });
        const disc = discs[to];
        const says = disc.querySelector('.jfmod-pcTapSays');
        if (says) says.textContent = `${to ? '+' : '−'}${total} s`;
        view.dataset.pcTap = to ? 'forward' : 'back';
        clearTimeout(timer);
        // A frame without `go` restarts the ripple and the turn for the next skip.
        requestAnimationFrame(() => {
            disc.classList.add('on', 'go');
            timer = setTimeout(() => {
                disc.classList.remove('on', 'go');
                side = undefined;
                delete view.dataset.pcTap;
            }, FEEDBACK_MS);
        });
    };
    paint();
    return { paint, show, showing: () => side, stop: () => clearTimeout(timer) };
};

/** The keys upstream's player seeks with (its onKeyDown and keyboardNavigation): ← → J L on a computer or tablet, the
 * remote's ⏪ ⏩ everywhere; on a TV ← → move the seek bar instead, which shows its own time (the user 2026-12-07). */
const keySide = (e: KeyboardEvent): 0 | 1 | undefined => {
    // Upstream prevents the default of the keys it seeks with, so a prevented key still counts.
    if (e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) return undefined;
    const key = getKeyName(e);
    // keyboardNavigation leaves media keys to the Media Session outside a TV, where they arrive as no key press.
    const mediaKeys = browser.tv || !('mediaSession' in navigator);
    if (mediaKeys && key === 'MediaRewind') return 0;
    if (mediaKeys && key === 'MediaFastForward') return 1;
    if (layoutManager.tv || document.querySelector('.playerSubtitleSettings')) return undefined;
    if (['ArrowLeft', 'Left', 'KeyJ'].includes(key)) return 0;
    if (['ArrowRight', 'Right', 'KeyL'].includes(key)) return 1;
    return undefined;
};

/** For the player's More menu: Previous Episode first, when the queue has an earlier item (upstream's Previous Track). */
export const previousEpisodeItems = (player: unknown) => {
    const view = document.querySelector('.jfmod-dsPlayer');
    if (!view || !upright(view) || playbackManager.getCurrentPlaylistIndex(player) <= 0) return [];
    return [{ name: globalize.translate('PreviousEpisode'), id: 'jfmod-previousepisode' }];
};

export const choosePreviousEpisode = (id: string, player: unknown) => {
    if (id !== 'jfmod-previousepisode') return false;
    playbackManager.previousTrack(player);
    return true;
};

export const paintTouchControls = (view: HTMLElement) => {
    const feedback = skipFeedback(view);
    view.addEventListener('viewshow', feedback.paint);
    // Bubbling, after upstream's own handler has seeked; only while a video plays in this view.
    const onKey = (e: KeyboardEvent) => {
        const side = keySide(e);
        if (side !== undefined && playbackManager.getCurrentPlayer() && !view.classList.contains('hide')) feedback.show(side);
    };
    window.addEventListener('keydown', onKey);
    const stopKeys = () => {
        feedback.stop();
        window.removeEventListener('keydown', onKey);
        view.removeEventListener('viewshow', feedback.paint);
    };
    if (!browser.iOS || browser.ipad) return stopKeys;
    view.classList.add('plat-iphone');

    // The transport: skip back and forward either side of upstream's Play/Pause (upstream hides its own Rewind and Fast
    // Forward below 50em with !important).
    const pause = view.querySelector('.btnPause');
    const back = document.createElement('button');
    const forward = document.createElement('button');
    back.type = 'button';
    forward.type = 'button';
    back.className = 'dbtn jfmod-pcSkip jfmod-pcBack';
    forward.className = 'dbtn jfmod-pcSkip jfmod-pcFwd';
    back.title = globalize.translate('Rewind');
    forward.title = globalize.translate('FastForward');
    pause?.before(back);
    pause?.after(forward);
    // Upstream disables its own pair when the stream cannot seek.
    const upstreamBack = view.querySelector<HTMLButtonElement>('.btnRewind');
    const seekable = new MutationObserver(() => {
        back.disabled = !!upstreamBack?.disabled;
        forward.disabled = !!upstreamBack?.disabled;
    });
    if (upstreamBack) seekable.observe(upstreamBack, { attributes: true, attributeFilter: ['disabled'] });

    // Close, at the top left like AVPlayer's; the header (Back, SyncPlay, Cast) is not shown on the iPhone held upright.
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'dbtn jfmod-pcClose';
    close.title = globalize.translate('ButtonClose');
    close.setAttribute('aria-label', close.title);
    close.innerHTML = svg('close');
    view.querySelector('.osdControls')?.prepend(close);
    close.addEventListener('click', () => {
        appRouter.back().catch((err: unknown) => console.error('[playerTouch] back failed', err));
    });

    // Audio & Subtitles: one bubble opening today's two lists (the tabbed sheet is a later gate).
    const audio = view.querySelector<HTMLElement>('.btnAudio');
    const subtitles = view.querySelector<HTMLElement>('.btnSubtitles');
    const settings = view.querySelector('.btnVideoOsdSettings');
    const tracks = document.createElement('button');
    tracks.type = 'button';
    tracks.className = 'dbtn jfmod-pcTracks';
    tracks.title = `${globalize.translate('Audio')} & ${globalize.translate('Subtitles')}`;
    tracks.setAttribute('aria-label', tracks.title);
    tracks.innerHTML = svg('bubble');
    settings?.before(tracks);
    tracks.addEventListener('click', () => {
        const shown = [audio, subtitles].filter((button): button is HTMLElement => !!button && !button.classList.contains('hide'));
        if (shown.length < 2) {
            shown[0]?.click();
            return;
        }
        actionsheet.show({
            items: [{ name: globalize.translate('Audio'), id: 'audio' }, { name: globalize.translate('Subtitles'), id: 'subtitles' }],
            positionTo: tracks
        }).then(id => (id === 'audio' ? audio : subtitles)?.click(), () => undefined);
    });
    // More: upstream's settings menu under AVPlayer's dots.
    settings?.insertAdjacentHTML('beforeend', svg('moreH'));

    const paintLengths = () => {
        const { back: b, forward: f } = lengths();
        back.innerHTML = skipGlyph(b, false);
        forward.innerHTML = skipGlyph(f, true);
        back.setAttribute('aria-label', `${globalize.translate('Rewind')} ${b} s`);
        forward.setAttribute('aria-label', `${globalize.translate('FastForward')} ${f} s`);
    };
    paintLengths();
    view.addEventListener('viewshow', paintLengths);

    // A skip button and a double tap seek and show the same feedback.
    const seekBy = (side: 0 | 1) => {
        const player = playbackManager.getCurrentPlayer();
        if (!player) return;
        if (side) playbackManager.fastForward(player);
        else playbackManager.rewind(player);
        feedback.show(side);
    };
    back.addEventListener('click', () => seekBy(0));
    forward.addEventListener('click', () => seekBy(1));

    // One tap shows or hides the controls, as upstream does; two taps within 300 ms on a half seek instead, and the controls
    // stay as they were. Upstream toggles on the first touch at once, so a touch on the picture is held here (capture, before
    // the view's own listener) and handed to upstream only when no second tap follows.
    let lastTap = 0;
    let lastTouch = 0;
    let tapTimer: ReturnType<typeof setTimeout> | undefined;
    let handingOver = false;
    const controlsOrPanels = '.videoOsdBottom, .upNextContainer, .jfmod-capSlot, .playerSubtitleSettings, .skip-button-container, button, input';
    const onPointerDown = (e: PointerEvent) => {
        if (handingOver || e.pointerType !== 'touch' || !upright(view)) return;
        const target = e.target as Element | null;
        if (!target || !view.contains(target) || target.closest(controlsOrPanels)) return;
        e.stopPropagation();
        const now = Date.now();
        lastTouch = now;
        const side = e.clientX < window.innerWidth / 2 ? 0 : 1;
        // While the feedback shows, each further tap on that half seeks again.
        if (feedback.showing() === side) {
            clearTimeout(tapTimer);
            lastTap = 0;
            seekBy(side);
            return;
        }
        if (now - lastTap < TAP_MS) {
            clearTimeout(tapTimer);
            lastTap = 0;
            seekBy(side);
            return;
        }
        lastTap = now;
        tapTimer = setTimeout(() => {
            // Upstream's own single-tap path (its toggle is private): the same touch, a moment later.
            handingOver = true;
            /* eslint-disable compat/compat -- iPhones with this player run Safari 13 or newer, which has PointerEvent. */
            view.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch' }));
            window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerType: 'touch' }));
            /* eslint-enable compat/compat */
            handingOver = false;
        }, TAP_MS);
    };
    // Upstream's double click is a mouse's full screen; a double tap must not reach it.
    const onDoubleClick = (e: MouseEvent) => {
        if (upright(view) && Date.now() - lastTouch < 2 * TAP_MS) e.stopPropagation();
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('dblclick', onDoubleClick, true);

    // Seeking: the bar grows and everything but the bar, the times and the preview fades while the slider is dragged.
    // The times follow the thumb, as in the mockup; upstream rewrites them on every time update, so an observer puts the scrub times back.
    const slider = view.querySelector<HTMLInputElement>('.osdPositionSlider');
    const positionText = view.querySelector('.osdPositionText');
    const durationText = view.querySelector('.osdDurationText');
    const scrubTimes = () => {
        if (!slider || !view.classList.contains('jfmod-pcSeeking')) return;
        const runtime = playbackManager.duration(playbackManager.getCurrentPlayer()) || 0;
        const at = Math.round(runtime * Number(slider.value) / 100);
        const texts: [Element | null, string][] = [[positionText, getDisplayRunningTime(at)], [durationText, '-' + getDisplayRunningTime(runtime - at)]];
        for (const [elem, text] of texts) {
            if (runtime && elem && elem.textContent !== text) elem.textContent = text;
        }
    };
    const times = new MutationObserver(scrubTimes);
    [positionText, durationText].forEach(elem => {
        if (elem) times.observe(elem, { childList: true, characterData: true, subtree: true });
    });
    const seekingOn = () => {
        view.classList.add('jfmod-pcSeeking');
        scrubTimes();
    };
    const seekingOff = () => view.classList.remove('jfmod-pcSeeking');
    slider?.addEventListener('input', seekingOn);
    slider?.addEventListener('change', seekingOff);

    return () => {
        seekable.disconnect();
        times.disconnect();
        clearTimeout(tapTimer);
        stopKeys();
        document.removeEventListener('pointerdown', onPointerDown, true);
        document.removeEventListener('dblclick', onDoubleClick, true);
        view.removeEventListener('viewshow', paintLengths);
        slider?.removeEventListener('input', seekingOn);
        slider?.removeEventListener('change', seekingOff);
    };
};
