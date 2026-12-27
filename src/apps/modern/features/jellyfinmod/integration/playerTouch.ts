import actionsheet from 'components/actionSheet/actionSheet';
import focusManager from 'components/focusManager';
import { playbackManager } from 'components/playback/playbackmanager';
import { show as showCastMenu } from 'components/playback/playerSelectionMenu';
import layoutManager from 'components/layoutManager';
import { appRouter } from 'components/router/appRouter';
import { EventType } from 'constants/eventType';
import globalize from 'lib/globalize';
import browser from 'scripts/browser';
import { getDisplayRunningTime, getDisplayTime } from 'scripts/datetime';
import { getKeyName } from 'scripts/keyboardNavigation';
import * as userSettings from 'scripts/settings/userSettings';
import Events from 'utils/events';
import { icons } from '../design/icons';
import { shownSkip, skipIsDue } from './autoSkip';
import './playerTouch.scss';
import './playerTv.scss';
import './subtitleLight.scss';

/* The touch player (reviews/player-controls, approved 2026-12-05): iPhone and iPad in the iOS skin, Android phones and tablets
   in the Android skin, in either orientation (gate 1 drew the iPhone held upright, gate 2 the rest). The transport on the
   picture, skip back and forward with the viewer's Playback lengths, double-tap seeking, a top row (iOS: Close / PiP / AirPlay;
   Android: Back, the title, Cast, PiP) and the tools at the bottom; tablets add the Previous / Next Episode pair. The TV draws
   option (b): one title line, the rail, five labelled actions (playerTv.scss). Upstream's controller and its buttons stay; this
   adds the mod's buttons beside them and the gestures. A computer keeps the bar. Guide: player-controls.md. */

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

/** The touch skin: iOS on an iPhone or iPad (upstream knows iPadOS by its touch points), Android on an Android phone or tablet.
 * Keyed on the platform, not the width: a tablet held sideways is wider than the computer's 900 px. */
export const touchSkin = () => {
    if (layoutManager.tv) return undefined;
    if (browser.iOS) return 'ios';
    return browser.android ? 'android' : undefined;
};

/** True in the touch player: the layout playerTouch.scss draws. */
const touchView = (view: Element) => view.classList.contains('plat-touch');

/** The skip feedback (guide player-controls.md): one disc per side, the arrow turning, the ripple and the running total, which
 * grows while the skips keep coming on the same side (YouTube's). The touch player shows it over its skip buttons; the
 * computer and the TV over the middle of the half it skips towards. */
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

/** For the player's More (iOS) / Settings (Android) menu on a phone and More on the TV: Previous Episode first, when the queue
 * has an earlier item (upstream's Previous Track). Tablets and computers keep the button. */
export const previousEpisodeItems = (player: unknown) => {
    const view = document.querySelector('.jfmod-dsPlayer');
    const menu = !!view && ((touchView(view) && view.classList.contains('dev-phone')) || view.classList.contains('layout-tv'));
    if (!menu || playbackManager.getCurrentPlaylistIndex(player) <= 0) return [];
    return [{ name: globalize.translate('PreviousEpisode'), id: 'jfmod-previousepisode' }];
};

export const choosePreviousEpisode = (id: string, player: unknown) => {
    if (id !== 'jfmod-previousepisode') return false;
    playbackManager.previousTrack(player);
    return true;
};

/** One title line ending in "…" without a dangling separator ("Peep Show - S1:E1…", the user 2026-12-05: "trim the dash"):
 * the touch top row and the TV. CSS's ellipsis cannot drop the " -", so the cut is measured. Returns false where the player
 * keeps upstream's title (a computer). */
const fitted = new WeakMap<HTMLElement, string>();
const fitTitle = (name: HTMLElement) => {
    const full = fitted.get(name);
    if (full === undefined) return;
    name.textContent = full;
    // Not laid out (the controls hidden, or the iPhone held upright, which has no title): measured again when shown.
    if (!name.clientWidth || name.scrollWidth <= name.clientWidth) return;
    // The cut drops what would dangle before the dots: spaces and the separators " - ", ":", "·", ",".
    const cut = (n: number) => {
        let end = n;
        while (end > 0 && ' -–—:·,'.includes(full[end - 1])) end--;
        return full.slice(0, end) + '…';
    };
    const fits = (n: number) => {
        name.textContent = cut(n);
        return name.scrollWidth <= name.clientWidth;
    };
    // Whole words first ("Peep Show - S1:E1…" rather than "Peep Show - S1:E1 - Wa…"); a first word too long for the line is cut
    // where it must.
    const words = [...full.matchAll(/ /g)].map(match => match.index).filter(n => n > 0 && fits(n));
    if (words.length) {
        name.textContent = cut(words[words.length - 1]);
        return;
    }
    let low = 0;
    let high = full.length;
    while (low < high) {
        const mid = Math.ceil((low + high) / 2);
        if (fits(mid)) low = mid;
        else high = mid - 1;
    }
    name.textContent = cut(low);
};

export const paintFittedTitle = (name: HTMLElement, text: string) => {
    const view = name.closest('.jfmod-dsPlayer');
    if (!view || !(touchView(view) || view.classList.contains('layout-tv'))) return false;
    // Upstream rewrites Ends At every second, which calls this again: measure only when the text changes (and on show or turn).
    if (fitted.get(name) === text) return true;
    fitted.set(name, text);
    fitTitle(name);
    return true;
};

/** A plain round button of the mod's in the player. */
const button = (className: string, title: string, icon?: keyof typeof icons) => {
    const elem = document.createElement('button');
    elem.type = 'button';
    elem.className = `dbtn ${className}`;
    elem.title = title;
    elem.setAttribute('aria-label', title);
    if (icon) elem.innerHTML = svg(icon);
    return elem;
};

/** Audio & Subtitles on the iPhone and iPad: one button opening today's two lists, or the one there is (the tabbed sheet is a
 * later gate). The TV shows upstream's own Audio and Subtitles buttons instead (`paintTv`). */
const tracksButton = (view: HTMLElement) => {
    const audio = view.querySelector<HTMLElement>('.btnAudio');
    const subtitles = view.querySelector<HTMLElement>('.btnSubtitles');
    const tracks = button('jfmod-pcTracks', `${globalize.translate('Audio')} & ${globalize.translate('Subtitles')}`, 'bubble');
    view.querySelector('.btnVideoOsdSettings')?.before(tracks);
    // Hidden when neither list is there (upstream shows Audio for two tracks or more, Subtitles when there are any).
    const there = () => tracks.classList.toggle('hide', !!audio?.classList.contains('hide') && !!subtitles?.classList.contains('hide'));
    const lists = new MutationObserver(there);
    [audio, subtitles].forEach(elem => {
        if (elem) lists.observe(elem, { attributes: true, attributeFilter: ['class'] });
    });
    there();
    tracks.addEventListener('click', () => {
        const shown = [audio, subtitles].filter((elem): elem is HTMLElement => !!elem && !elem.classList.contains('hide'));
        if (shown.length < 2) {
            if (shown[0]) {
                shown[0].dataset.jfmodTrackParent = 'player';
                shown[0].click();
            }
            return;
        }
        // Back from one of the two lists opens this again with the ring on the entry it was (`showDesignSheet`).
        const back = tracks.dataset.jfmodTrackReturn;
        delete tracks.dataset.jfmodTrackReturn;
        const entry = (id: string, name: string) => ({ name: globalize.translate(name), id, first: back === id });
        actionsheet.show({
            items: [entry('audio', 'Audio'), entry('subtitles', 'Subtitles')],
            positionTo: tracks
        }).then(id => {
            if (id !== 'audio' && id !== 'subtitles') return;
            const target = id === 'audio' ? audio : subtitles;
            if (target) {
                target.dataset.jfmodTrackParent = 'combined';
                target.click();
            }
        }, () => undefined);
    });
    return tracks;
};

/** The player's own volume (the video element's, 0–100), not playbackManager's: on a TV the app reports a physical volume control,
 * so playbackManager's volumeUp / volumeDown do nothing there and its getVolume answers a fixed 1 (pr.6: the G2 showed "1" and
 * the wheel changed nothing). The element's volume sits under the TV's own and starts at 100 on each playback there (upstream
 * restores a saved volume only where the app has no physical control). */
type OwnVolume = { getVolume?: () => number, volumeUp?: () => void, volumeDown?: () => void, isMuted?: () => boolean, setMute?: (mute: boolean) => void };
const ownVolume = (player: unknown) => player as OwnVolume | undefined;

/** The TV's volume level, design C (pr.5, chosen by the user 2026-12-15; player-controls.md): the number, a standing track and the
 * speaker glyph on one glass pill at the right. Drawn from the player's `volumechange`; shown by a wheel notch, it fades φ² s
 * (2.618 s) after the last one (the fade's 0.236 s is in playerTv.scss). */
const volumeLevel = (view: HTMLElement) => {
    const elem = document.createElement('div');
    elem.className = 'jfmod-pcVolume';
    elem.setAttribute('aria-hidden', 'true');
    elem.innerHTML = '<span class="jfmod-pcVolumeNum"></span><span class="jfmod-pcVolumeTrack"><span class="jfmod-pcVolumeFill"></span></span><span class="jfmod-pcVolumeGlyph"></span>';
    view.appendChild(elem);
    const num = elem.querySelector<HTMLElement>('.jfmod-pcVolumeNum');
    const fill = elem.querySelector<HTMLElement>('.jfmod-pcVolumeFill');
    const glyph = elem.querySelector<HTMLElement>('.jfmod-pcVolumeGlyph');
    let bound: unknown;
    let timer = 0;
    let drawn = '';
    const draw = () => {
        const player = bound;
        if (!player) return;
        const level = Math.max(0, Math.min(100, Math.round(ownVolume(player)?.getVolume?.() ?? 0)));
        const muted = !!ownVolume(player)?.isMuted?.();
        let name: keyof typeof icons = 'audio';
        if (muted) name = 'volumeOff';
        else if (level === 0) name = 'volumeZero';
        else if (level < 50) name = 'volumeDown';
        elem.classList.toggle('jfmod-pcVolumeMuted', muted);
        if (num) num.textContent = String(level);
        if (fill) fill.style.height = `${level}%`;
        if (glyph && drawn !== name) {
            glyph.innerHTML = svg(name).replace('<svg ', '<svg class="jfmod-pcVolumeIcon" ');
            drawn = name;
        }
    };
    const bind = (player: unknown) => {
        if (player === bound) return;
        if (bound) Events.off(bound, 'volumechange', draw);
        bound = player;
        if (bound) Events.on(bound, 'volumechange', draw);
    };
    return {
        show: (player: unknown) => {
            bind(player);
            draw();
            elem.classList.add('jfmod-pcVolumeShown');
            clearTimeout(timer);
            timer = window.setTimeout(() => elem.classList.remove('jfmod-pcVolumeShown'), 2618);
        },
        stop: () => {
            clearTimeout(timer);
            bind(undefined);
            elem.remove();
        }
    };
};

/** TV option (b): the five actions carry their labels (Pause / Play, Audio, Subtitles, Next Episode, More), drawn under the
 * disc by playerTv.scss from `data-jfmod-label` (pb.1, the discs approved by the user 2026-12-13). Audio and Subtitles are
 * upstream's own buttons, each opening its own list; upstream hides Audio with one track and Subtitles with none. */
const paintTv = (view: HTMLElement) => {
    const pause = view.querySelector<HTMLElement>('.btnPause');
    const next = view.querySelector<HTMLElement>('.btnNextTrack');
    const settings = view.querySelector<HTMLElement>('.btnVideoOsdSettings');
    const audio = view.querySelector<HTMLElement>('.btnAudio');
    const subtitles = view.querySelector<HTMLElement>('.btnSubtitles');
    if (audio) audio.dataset.jfmodLabel = globalize.translate('Audio');
    if (subtitles) subtitles.dataset.jfmodLabel = globalize.translate('Subtitles');
    if (next) next.dataset.jfmodLabel = globalize.translate('HeaderNextEpisode');
    if (settings) {
        settings.dataset.jfmodLabel = globalize.translate('ButtonMore');
        settings.insertAdjacentHTML('beforeend', svg('moreH'));
    }
    // Upstream swaps the icon's class between pause and play_arrow.
    const label = () => {
        if (pause) pause.dataset.jfmodLabel = globalize.translate(pause.querySelector('.play_arrow') ? 'Play' : 'ButtonPause');
    };
    label();
    const state = new MutationObserver(label);
    if (pause) state.observe(pause, { attributes: true, subtree: true, attributeFilter: ['class'] });

    // OK with the controls hidden plays or pauses, then shows them with focus on Play/Pause (pr.2, the user 2026-12-15: the
    // Magic Remote's wheel press; option (b) only showed them). Caught before upstream's handler, which skips a focused button;
    // the controls are shown through upstream's own path for a navigation key (Up), then Play/Pause takes focus. A button
    // outside the controls (the countdown's ×, Skip) keeps its OK. Left / Right already seek on
    // the first press upstream (the rail steps by the skip lengths and commits after 1 s), so they are left alone.
    // Up with the controls hidden where they bring a Skip (skp.1, the user 2026-12-13; pr.10) shows them the same way with focus
    // on Skip, one press, where it would land on the rail. The OK path's own synthetic Up is not a press: skipped.
    const low = view.querySelector<HTMLElement>('.videoOsdBottom');
    const onOk = (e: KeyboardEvent) => {
        if (e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) return;
        const key = getKeyName(e);
        const up = key === 'ArrowUp' || key === 'Up';
        if (key !== 'Enter' && !(up && e.isTrusted)) return;
        if (!low || !pause || view.classList.contains('hide') || !playbackManager.getCurrentPlayer()) return;
        if (!low.classList.contains('videoOsdBottom-hidden') && !low.classList.contains('hide')) return;
        if (up && !skipIsDue()) return;
        const target = e.target as Element | null;
        if (target?.closest?.('button') && !low.contains(target)) return;
        // A form field or the subtitle appearance panel keeps its own OK (a select opens its options).
        if (target?.closest?.('select, input, textarea, .playerSubtitleSettings')) return;
        // The mod's design dialogs replace dialogHelper's 'dialog' class (design/dialogHost.tsx), so they are matched by their own marker.
        if (document.querySelector('.dialogContainer .dialog, .dialogContainer [data-design-dialog]')) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        if (!up) playbackManager.playPause(playbackManager.getCurrentPlayer());
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', code: 'ArrowUp', bubbles: true, cancelable: true }));
        // The controls just shown bring Skip with them (pr.10).
        focusManager.focus((up && shownSkip()) || pause);
    };
    window.addEventListener('keydown', onOk, true);

    // The wheel (the Magic Remote's; pr.1, the user 2026-12-15) shows hidden controls as Up does: through the same synthetic Up,
    // so focus lands on the rail. Each notch also turns the player's volume by upstream's step (a notch while muted unmutes) and
    // shows the volume level, design C (pr.5, the user 2026-12-15); upstream's own handler is stopped so the step is not taken
    // twice, and the page never scrolls. A dialog (a track list) and the subtitle appearance panel keep their own wheel.
    const volume = volumeLevel(view);
    const onWheel = (e: WheelEvent) => {
        if (!low || view.classList.contains('hide') || !playbackManager.getCurrentPlayer()) return;
        // A list (dialogHelper's or the mod's design dialog) or the subtitle appearance panel scrolls natively; upstream's handler
        // is kept from turning the volume under it, unseen.
        if (document.querySelector('.dialogContainer .dialog, .dialogContainer [data-design-dialog], .playerSubtitleSettings')) {
            e.stopPropagation();
            return;
        }
        e.preventDefault();
        e.stopImmediatePropagation();
        const player = playbackManager.getCurrentPlayer();
        if (e.deltaY) {
            const own = ownVolume(player);
            if (own?.volumeUp && own.volumeDown && own.getVolume) {
                if (own.isMuted?.()) own.setMute?.(false);
                if (e.deltaY < 0) own.volumeUp();
                else own.volumeDown();
                volume.show(player);
            }
        }
        if (!low.classList.contains('videoOsdBottom-hidden') && !low.classList.contains('hide')) return;
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', code: 'ArrowUp', bubbles: true, cancelable: true }));
    };
    window.addEventListener('wheel', onWheel, { capture: true, passive: false });

    // The clock top right while the controls show (pr.4, the user 2026-12-15: "bring it back"; upstream draws it in the header,
    // which option (b) does not draw). Upstream's own format and 1 s tick; it follows the bottom block's shown state.
    const clock = document.createElement('div');
    clock.className = 'jfmod-pcClock';
    clock.setAttribute('aria-hidden', 'true');
    view.appendChild(clock);
    const tick = () => {
        const text = getDisplayTime(new Date());
        if (clock.textContent !== text) clock.textContent = text;
    };
    tick();
    const ticker = setInterval(tick, 1000);
    const shown = () => clock.classList.toggle('jfmod-pcClockShown', !!low && !low.classList.contains('videoOsdBottom-hidden') && !low.classList.contains('hide'));
    const osd = new MutationObserver(shown);
    if (low) osd.observe(low, { attributes: true, attributeFilter: ['class'] });
    shown();
    return () => {
        volume.stop();
        clearInterval(ticker);
        osd.disconnect();
        clock.remove();
        state.disconnect();
        window.removeEventListener('keydown', onOk, true);
        window.removeEventListener('wheel', onWheel, { capture: true });
    };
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

    // Seeking, on every layout: the bar grows and the thumb shows while the slider is dragged (or moved by keys).
    const slider = view.querySelector<HTMLInputElement>('.osdPositionSlider');
    const positionText = view.querySelector('.osdPositionText');
    const durationText = view.querySelector('.osdDurationText');
    // On touch the times follow the thumb, as in the mockup; Android shows elapsed / total, iOS elapsed and −remaining. Upstream
    // rewrites them on every time update, so an observer puts the mod's times back.
    const touchTimes = () => {
        if (!slider || !touchView(view)) return;
        const runtime = playbackManager.duration(playbackManager.getCurrentPlayer()) || 0;
        if (!runtime) return;
        const seeking = view.classList.contains('jfmod-pcSeeking');
        const at = Math.round(runtime * Number(slider.value) / 100);
        let duration: string | undefined;
        if (view.classList.contains('plat-android')) duration = getDisplayRunningTime(runtime);
        else if (seeking) duration = '-' + getDisplayRunningTime(runtime - at);
        const texts: [Element | null, string | undefined][] = [[positionText, seeking ? getDisplayRunningTime(at) : undefined], [durationText, duration]];
        for (const [elem, text] of texts) {
            if (text && elem && elem.textContent !== text) elem.textContent = text;
        }
    };
    const times = new MutationObserver(touchTimes);
    [positionText, durationText].forEach(elem => {
        if (elem) times.observe(elem, { childList: true, characterData: true, subtree: true });
    });
    const seekingOn = () => {
        view.classList.add('jfmod-pcSeeking');
        touchTimes();
    };
    const seekingOff = () => {
        view.classList.remove('jfmod-pcSeeking');
        touchTimes();
    };
    slider?.addEventListener('input', seekingOn);
    slider?.addEventListener('change', seekingOff);

    // The fitted title is measured again when the controls show and when the window turns.
    const name = view.querySelector<HTMLElement>('.jfmod-osdName');
    const refit = () => requestAnimationFrame(() => {
        if (name) fitTitle(name);
    });
    window.addEventListener('resize', refit);
    Events.on(document, EventType.SHOW_VIDEO_OSD, refit);

    const stopTv = layoutManager.tv ? paintTv(view) : () => undefined;
    const stopShared = () => {
        stopTv();
        feedback.stop();
        times.disconnect();
        window.removeEventListener('keydown', onKey);
        window.removeEventListener('resize', refit);
        Events.off(document, EventType.SHOW_VIDEO_OSD, refit);
        view.removeEventListener('viewshow', feedback.paint);
        slider?.removeEventListener('input', seekingOn);
        slider?.removeEventListener('change', seekingOff);
    };
    const skin = touchSkin();
    if (!skin) return stopShared;
    view.classList.add('plat-touch', `plat-${skin}`);
    const ios = skin === 'ios';

    // The transport: skip back and forward either side of upstream's Play/Pause (upstream hides its own Rewind and Fast
    // Forward below 50em with !important).
    const pause = view.querySelector('.btnPause');
    const back = button('jfmod-pcSkip jfmod-pcBack', globalize.translate('Rewind'));
    const forward = button('jfmod-pcSkip jfmod-pcFwd', globalize.translate('FastForward'));
    pause?.before(back);
    pause?.after(forward);
    // Upstream disables its own pair when the stream cannot seek.
    const upstreamBack = view.querySelector<HTMLButtonElement>('.btnRewind');
    const seekable = new MutationObserver(() => {
        back.disabled = !!upstreamBack?.disabled;
        forward.disabled = !!upstreamBack?.disabled;
    });
    if (upstreamBack) seekable.observe(upstreamBack, { attributes: true, attributeFilter: ['disabled'] });

    // The top row; the header (Back, SyncPlay, Cast) is not shown on touch. iOS: Close at the left like AVPlayer's, PiP and
    // AirPlay at the right, the title between them held sideways. Android: Back, the title and its facts, Cast, PiP.
    const top = document.createElement('div');
    top.className = 'jfmod-pcTop';
    const close = button('jfmod-pcClose', globalize.translate(ios ? 'ButtonClose' : 'ButtonBack'), ios ? 'close' : 'back');
    close.addEventListener('click', () => {
        appRouter.back().catch((err: unknown) => console.error('[playerTouch] back failed', err));
    });
    const titles = document.createElement('div');
    titles.className = 'jfmod-pcTitles';
    titles.append(...[view.querySelector('.jfmod-osdName'), view.querySelector('.player .sub')].filter((elem): elem is Element => !!elem));
    top.append(close, titles);
    if (!ios) {
        const cast = button('jfmod-pcCast', globalize.translate('ButtonCast'), 'cast');
        cast.addEventListener('click', () => showCastMenu(cast));
        top.append(cast);
    }
    top.append(...[view.querySelector('.btnPip'), view.querySelector('.btnAirPlay')].filter((elem): elem is Element => !!elem));
    view.querySelector('.osdControls')?.prepend(top);

    if (ios) {
        tracksButton(view);
        // More: upstream's settings menu under AVPlayer's dots.
        view.querySelector('.btnVideoOsdSettings')?.insertAdjacentHTML('beforeend', svg('moreH'));
    }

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
    let lastSide: 0 | 1 = 0;
    let lastTouch = 0;
    let tapTimer: ReturnType<typeof setTimeout> | undefined;
    let handingOver = false;
    const controlsOrPanels = '.videoOsdBottom, .upNextContainer, .jfmod-capSlot, .playerSubtitleSettings, .skip-button-container, button, input';
    const onPointerDown = (e: PointerEvent) => {
        if (handingOver || e.pointerType !== 'touch') return;
        const target = e.target as Element | null;
        if (!target || !view.contains(target) || target.closest(controlsOrPanels)) return;
        e.stopPropagation();
        const now = Date.now();
        lastTouch = now;
        // A second finger is not a tap: it ends the sequence, so a pinch neither seeks nor toggles.
        if (!e.isPrimary) {
            clearTimeout(tapTimer);
            lastTap = 0;
            return;
        }
        const side = e.clientX < window.innerWidth / 2 ? 0 : 1;
        // While the feedback shows, each further tap on that half seeks again.
        if (feedback.showing() === side) {
            clearTimeout(tapTimer);
            lastTap = 0;
            seekBy(side);
            return;
        }
        // Two taps seek only on the same half; a tap on the other half starts over.
        if (now - lastTap < TAP_MS && side === lastSide) {
            clearTimeout(tapTimer);
            lastTap = 0;
            seekBy(side);
            return;
        }
        clearTimeout(tapTimer);
        lastTap = now;
        lastSide = side;
        tapTimer = setTimeout(() => {
            // Upstream's own single-tap path (its toggle is private): the same touch, a moment later.
            handingOver = true;
            /* eslint-disable compat/compat -- the touch player runs on iOS Safari 13+ and Android Chrome, which have PointerEvent. */
            view.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch' }));
            window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerType: 'touch' }));
            /* eslint-enable compat/compat */
            handingOver = false;
        }, TAP_MS);
    };
    // Upstream's double click is a mouse's full screen; a double tap must not reach it.
    const onDoubleClick = (e: MouseEvent) => {
        if (Date.now() - lastTouch < 2 * TAP_MS) e.stopPropagation();
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('dblclick', onDoubleClick, true);

    return () => {
        seekable.disconnect();
        clearTimeout(tapTimer);
        stopShared();
        document.removeEventListener('pointerdown', onPointerDown, true);
        document.removeEventListener('dblclick', onDoubleClick, true);
        view.removeEventListener('viewshow', paintLengths);
    };
};
