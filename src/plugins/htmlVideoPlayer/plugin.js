import DOMPurify from 'dompurify';
import { getSubtitleApi } from '@jellyfin/sdk/lib/utils/api/subtitle-api';
import { getSystemApi } from '@jellyfin/sdk/lib/utils/api/system-api';
import debounce from 'lodash-es/debounce';
import Screenfull from 'screenfull';

import { useCustomSubtitles } from 'apps/legacy/features/playback/utils/subtitleStyles';
import subtitleAppearanceHelper, {
    LINE_HEIGHT,
    getLineOffset,
    getTextScale
} from 'components/subtitlesettings/subtitleappearancehelper';
import {
    RESERVED_SECONDARY_LINES,
    getBandLayout,
    getStackGeometry,
    isStacked,
    resolvePlacement
} from 'components/subtitlesettings/subtitlePlacement';
import { AppFeature } from 'constants/appFeature';
import { PluginType } from 'constants/pluginType';
import { ServerConnections } from 'lib/jellyfin-apiclient';
import {
    currentSettings as userSettings,
    SECONDARY_SUBTITLE_APPEARANCE_KEY
} from 'scripts/settings/userSettings';
import { MediaError } from 'types/mediaError';

import browser from '../../scripts/browser';
import appSettings from '../../scripts/settings/appSettings';
import { applyHdrOverlayDim } from '../../components/playback/hdrOverlayDim';
import { appHost } from '../../components/apphost';
import loading from '../../components/loading/loading';
import dom from '../../utils/dom';
import { playbackManager } from '../../components/playback/playbackmanager';
import { appRouter } from '../../components/router/appRouter';
import {
    bindEventsToHlsPlayer,
    destroyHlsPlayer,
    destroyFlvPlayer,
    destroyCastPlayer,
    getCrossOriginValue,
    enableHlsJsPlayerForCodecs,
    resetSrc,
    playWithPromise,
    onEndedInternal,
    saveVolume,
    seekOnPlaybackStart,
    onErrorInternal,
    handleHlsJsMediaError,
    getSavedVolume,
    isValidDuration,
    getBufferedRanges
} from '../../components/htmlMediaHelper';
import itemHelper from '../../components/itemHelper';
import globalize from '../../lib/globalize';
import profileBuilder, { canPlaySecondaryAudio } from '../../scripts/browserDeviceProfile';
import { getIncludeCorsCredentials } from '../../scripts/settings/webSettings';
import { setBackdropTransparency, TRANSPARENCY_LEVEL } from '../../components/backdrop/backdrop';
import Events from '../../utils/events.ts';
import { includesAny } from '../../utils/container.ts';
import { isHls } from '../../utils/mediaSource.ts';
import { isDolbyVision } from 'apps/modern/features/jellyfinmod/constants/videoRange';

const NATIVE_UNSUPPORTED_SUBTITLE_CODECS = ['ssa', 'ass', 'pgssub', 'dvdsub', 'vobsub'];
const ASS_SUBTITLE_CODECS = ['ssa', 'ass'];
const VOBSUB_SUBTITLE_CODECS = ['dvdsub', 'vobsub'];
const BITMAP_SUBTITLE_ASPECT_MODES = ['stretch', 'contain', 'cover'];

/**
 * Returns resolved URL.
 * @param {string} url - URL.
 * @returns {string} Resolved URL or `url` if resolving failed.
 */
function resolveUrl(url) {
    return new Promise((resolve) => {
        const xhr = new XMLHttpRequest();
        xhr.open('HEAD', url, true);
        xhr.onload = function () {
            resolve(xhr.responseURL || url);
        };
        xhr.onerror = function (e) {
            console.error(e);
            resolve(url);
        };
        xhr.send(null);
    });
}

function tryRemoveElement(elem) {
    const parentNode = elem.parentNode;
    if (parentNode) {
        // Seeing crashes in edge webview
        try {
            parentNode.removeChild(elem);
        } catch (err) {
            console.error(`error removing dialog element: ${err}`);
        }
    }
}

function enableNativeTrackSupport(mediaSource, track) {
    if (track?.DeliveryMethod === 'Embed') {
        return true;
    }

    if (browser.firefox && isHls(mediaSource)) {
        return false;
    }

    if (browser.ps4) {
        return false;
    }

    if (browser.web0s) {
        return false;
    }

    // Edge is randomly not rendering subtitles
    if (browser.edge) {
        return false;
    }

    if (browser.iOS && (browser.iosVersion || 10) < 10) {
        // works in the browser but not the native app
        return false;
    }

    if (track) {
        const format = (track.Codec || '').toLowerCase();
        if (NATIVE_UNSUPPORTED_SUBTITLE_CODECS.includes(format)) {
            return false;
        }
    }

    return true;
}

function requireHlsPlayer() {
    return import('hls.js/dist/hls.js').then(({ default: hls }) => {
        hls.DefaultConfig.lowLatencyMode = false;
        hls.DefaultConfig.backBufferLength = Infinity;
        // deprecated with no viable replacement
        // eslint-disable-next-line @typescript-eslint/no-deprecated
        hls.DefaultConfig.liveBackBufferLength = 90;
        return hls;
    });
}

function getMediaStreamVideoTracks(mediaSource) {
    return mediaSource.MediaStreams.filter(function (s) {
        return s.Type === 'Video';
    });
}

function getMediaStreamAudioTracks(mediaSource) {
    return mediaSource.MediaStreams.filter(function (s) {
        return s.Type === 'Audio';
    });
}

function getMediaStreamTextTracks(mediaSource) {
    return mediaSource.MediaStreams.filter(function (s) {
        return s.Type === 'Subtitle';
    });
}

function zoomIn(elem) {
    return new Promise(resolve => {
        const duration = 240;
        elem.style.animation = `htmlvideoplayer-zoomin ${duration}ms ease-in normal`;
        dom.addEventListener(elem, dom.whichAnimationEvent(), resolve, {
            once: true
        });
    });
}

/**
 * Apply a horizontal placement to a native cue.
 *
 * Native cues are positioned with a percentage anchor plus a box width rather than a CSS
 * alignment, so a side placement is expressed as a half-width box pinned to that edge.
 *
 * @param {TextTrackCue} cue - Cue to position.
 * @param {'start'|'center'|'end'} align - Resolved horizontal alignment.
 */
function applyCueAlignment(cue, align) {
    if (align === 'center') return;

    try {
        cue.size = 50;
        cue.align = align === 'start' ? 'start' : 'end';
        cue.positionAlign = 'auto';
        cue.position = align === 'start' ? 0 : 100;
    } catch (error) {
        console.debug('[HtmlVideoPlayer] failed to align native cue', error);
    }
}

/** Everything getNativeCueLine reads apart from the cue itself, as a comparable value. */
function getNativeCueBasis(placement, settings, reserveLines) {
    return `${placement.band}:${getLineOffset(settings)}:${reserveLines}`;
}

/**
 * Where a native cue sits, as a line number.
 *
 * Lines count from the bottom when negative, -1 being the bottom-most, and a cue is placed
 * by its first line - so a multi-line cue has to be pushed up by its own extra lines to keep
 * its last line at the requested offset. `reserveLines` lifts it further, over the slot a
 * stacked secondary layer holds below it.
 */
function getNativeCueLine(text, placement, settings, reserveLines = 0) {
    // Unsigned since placement carries the band.
    const offsetLines = getLineOffset(settings) + reserveLines;

    if (placement.band !== 'bottom') return offsetLines;

    const extraLines = (text.match(/\n/g) || []).length;
    return -(offsetLines + 1) - extraLines;
}

/**
 * For each event, the index of the event at or before it that ends last. Events are ordered by
 * start time only, so a long cue (a sign held for ten seconds) can still be running after later,
 * shorter cues have ended; this lets the search below know when nothing earlier can still cover a
 * time. Indexes rather than times, so a subtitle offset (which shifts every event alike) leaves it
 * valid. Built once per track.
 */
const latestEndIndexes = new WeakMap();

function getLatestEndIndexes(trackEvents) {
    let indexes = latestEndIndexes.get(trackEvents);
    if (!indexes || indexes.length !== trackEvents.length) {
        indexes = new Array(trackEvents.length);
        for (let i = 0; i < trackEvents.length; i++) {
            const previous = i > 0 ? indexes[i - 1] : -1;
            indexes[i] = previous >= 0 && trackEvents[previous].EndPositionTicks >= trackEvents[i].EndPositionTicks ? previous : i;
        }
        latestEndIndexes.set(trackEvents, indexes);
    }
    return indexes;
}

/**
 * The track event covering `ticks`, found by bisection rather than a walk from the start.
 *
 * This runs for both layers on every timeupdate, and a feature-length track holds thousands
 * of events, so the linear scan it replaces was doing real work several times a second on
 * hardware that has none to spare.
 *
 * Events are ordered by start time, so the candidate is the last one that has already begun.
 * Overlapping cues are legal, and the earliest of an overlapping set is the one a scan from the
 * start would have returned, so the search steps back while any earlier cue may still be running
 * (the latest end at or before it is not yet past) to keep that behaviour.
 */
function findTrackEvent(trackEvents, ticks) {
    let low = 0;
    let high = trackEvents.length - 1;
    let candidate = -1;

    while (low <= high) {
        const mid = (low + high) >> 1;

        if (trackEvents[mid].StartPositionTicks <= ticks) {
            candidate = mid;
            low = mid + 1;
        } else {
            high = mid - 1;
        }
    }

    const latestEnd = getLatestEndIndexes(trackEvents);
    let match;
    for (let i = candidate; i >= 0 && trackEvents[latestEnd[i]].EndPositionTicks >= ticks; i--) {
        if (trackEvents[i].EndPositionTicks >= ticks) {
            match = trackEvents[i];
        }
    }

    return match;
}

function normalizeTrackEventText(text, useHtml) {
    const result = text
        .replace(/\\N/gi, '\n') // Correct newline characters
        .replace(/\r/gi, '') // Remove carriage return characters
        .replace(/{\\.*?}/gi, '') // Remove ass/ssa tags
        // Force LTR as the default direction
        .split('\n').map(val => `\u200E${val}`).join('\n');
    return useHtml ? result.replace(/\n/gi, '<br>') : result;
}

function getTextTrackUrl(track, item, format) {
    if (itemHelper.isLocalItem(item) && track.Path) {
        return track.Path;
    }

    let url = playbackManager.getSubtitleUrl(track, item.ServerId);
    if (format) {
        url = url.replace('.vtt', format);
    }

    return url;
}

function getSubtitleFileNameHint(track) {
    const candidates = [track?.Path];
    for (const candidate of candidates) {
        if (!candidate) {
            continue;
        }

        const sanitized = candidate.split(/[?#]/)[0];
        const fileName = sanitized.split(/[\\/]/).pop();
        if (fileName) {
            return fileName;
        }
    }

    const codec = (track?.Codec || '').toLowerCase();
    if (VOBSUB_SUBTITLE_CODECS.includes(codec)) {
        return 'subtitle.mks';
    }

    return undefined;
}

function getBitmapSubtitleDisplaySettings() {
    const aspectMode = userSettings.getSubtitleAppearanceSettings()?.aspectMode;
    const normalizedAspectMode = typeof aspectMode === 'string' ? aspectMode.toLowerCase() : 'stretch';

    if (BITMAP_SUBTITLE_ASPECT_MODES.includes(normalizedAspectMode)) {
        return {
            aspectMode: normalizedAspectMode
        };
    }

    return {
        aspectMode: 'contain'
    };
}

function getSubtitleTimeOffset(playOptions, subtitleOffset = 0) {
    return ((playOptions?.transcodingOffsetTicks || 0) / 10000000) + subtitleOffset;
}

function getDefaultProfile() {
    return profileBuilder({});
}

const PRIMARY_TEXT_TRACK_INDEX = 0;
const VOBSUB_DEBAND_THRESHOLD = 64;
const VOBSUB_DEBAND_RANGE = 15;
const SECONDARY_TEXT_TRACK_INDEX = 1;
/** The longest a TV's old position is taken for a seek it has not caught up with. */
const SEEK_SETTLE_MS = 3000;
/** Closer than this, in seconds, two positions are one place (right and left again), but for the rounding to ticks; a frame is more. */
const SAME_PLACE = 0.001;
/** Two reports of a playing video closer than this, in seconds, are playback going on, not a late report of another seek. */
const PLAYS_ON = 1;

/**
 * Where a seek to `time` can end: inside what the element can seek in, else inside its length.
 * @param {HTMLMediaElement} element
 * @param {number} time In seconds.
 */
function reachable({ seekable, duration }, time) {
    const last = seekable.length - 1;
    const [start, end] = last >= 0 && seekable.end(last) > seekable.start(0) ? [seekable.start(0), seekable.end(last)] : [0, duration];
    return Math.max(start, isValidDuration(end) ? Math.min(time, end) : time);
}

/**
 * Whether a transcode only repackages the video, so an HDR source stays HDR: the server's
 * reasons for it are all about the audio or the container.
 * @param {object} mediaSource
 * @returns {boolean}
 */
function transcodeKeepsVideo(mediaSource) {
    try {
        const reasons = new URL(mediaSource.TranscodingUrl, window.location.href).searchParams.get('TranscodeReasons');
        return !!reasons && reasons.split(',').every((reason) => /^(Audio|SecondaryAudio|ContainerNotSupported)/.test(reason));
    } catch {
        return false;
    }
}

export class HtmlVideoPlayer {
    /**
     * @type {string}
     */
    name;
    /**
     * @type {string}
     */
    type = PluginType.MediaPlayer;
    /**
     * @type {string}
     */
    id = 'htmlvideoplayer';
    /**
     * Let any players created by plugins take priority
     *
     * @type {number}
     */
    priority = 1;
    /**
     * @type {boolean}
     */
    isFetching = false;
    /**
     * @type {HTMLDivElement | null | undefined}
     */
    #videoDialog;
    /**
     * @type {number | undefined}
     */
    #subtitleTrackIndexToSetOnPlaying;
    /**
     * @type {number | undefined}
     */
    #secondarySubtitleTrackIndexToSetOnPlaying;
    /**
     * @type {number | null}
     */
    #audioTrackIndexToSetOnPlaying;
    /**
     * @type {any | null | undefined}
     */
    #currentAssRenderer;
    /**
     * @type {any | null | undefined}
     */
    #currentBitmapSubRenderer;
    /**
     * @type {number | undefined}
     */
    #customTrackIndex;
    /**
     * @type {number | undefined}
     */
    #customSecondaryTrackIndex;
    /**
     * @type {boolean | undefined}
     */
    #showTrackOffset;
    /**
     * @type {number | undefined}
     */
    #currentTrackOffset;
    /**
     * @type {HTMLElement | null | undefined}
     */
    #secondaryTrackOffset;
    /**
     * @type {HTMLElement | null | undefined}
     */
    #videoSubtitlesElem;
    /**
     * @type {HTMLElement | null | undefined}
     */
    #videoSecondarySubtitlesElem;
    /**
     * @type {any | null | undefined}
     */
    #currentTrackEvents;
    /**
     * @type {any | null | undefined}
     */
    #currentSecondaryTrackEvents;
    /**
     * @type {string[] | undefined}
     */
    #supportedFeatures;
    /**
     * @type {HTMLVideoElement | null | undefined}
     */
    #mediaElement;
    /**
     * Last text written to each subtitle layer, so identical cues are not re-rendered.
     * @type {string[]}
     */
    #renderedSubtitleText = ['', ''];
    /**
     * The primary track when it is drawn by the browser as native cues, kept so its cue
     * lines can be re-derived if the secondary layer appears or moves under it.
     * @type {TextTrack | null}
     */
    #primaryNativeTrack = null;
    /**
     * What the primary's cue lines were last built from, so an appearance change that does
     * not move them does not walk the whole cue list.
     * @type {string}
     */
    #primaryNativeCueBasis = '';
    /**
     * The cue stylesheet as it was last written, so an unchanged one is not rewritten.
     * @type {string}
     */
    #cueCss = '';
    /**
     * @type {Map<TextTrackCue, { position: number | string, positionAlign?: string, size: number }>}
     */
    #subtitleSettingsCueLayouts = new Map();
    /**
     * @type {boolean}
     */
    #subtitleSettingsOpen = false;
    /**
     * @type {number}
     */
    #subtitleSettingsPanelWidth = 0;
    /**
     * @type {number}
     */
    #fetchQueue = 0;
    /**
     * @type {Map<number, { token: symbol, active: boolean }>}
     */
    #pendingSubtitleLoads = new Map();
    /**
     * @type {string | undefined}
     */
    #currentSrc;
    /**
     * @type {boolean | undefined}
     */
    #started;
    /**
     * @type {boolean}
     */
    #initialAudioPending = false;
    // Bumped by play(), stop() and destroy(), so a start that is waiting on the paused audio
    // switch can tell it was replaced or cancelled and must not touch the element any more.
    #playGeneration = 0;
    /** @type {(() => void) | null} */
    #cancelAudioSwitch = null;
    /**
     * @type {boolean | undefined}
     */
    #timeUpdated;
    /**
     * @type {number | null | undefined}
     */
    #currentTime;

    /**
     * The position the element itself last reported, in seconds.
     * @type {number | null | undefined}
     */
    #reportedTime;

    /**
     * A seek the element has not caught up with: a TV goes on reporting the position before it for a moment, above all when a
     * paused video is played on. `left` are that position and those of the seeks this one took over from, which it may report too;
     * `since` is when it first did, since a paused video reports nothing; `there` once the last report was the target's.
     * @type {{ left: number[], to: number, since?: number, there?: boolean } | null}
     */
    #seek = null;

    /**
     * @private (used in other files)
     * @type {any | undefined}
     */
    _flvPlayer;

    /**
     * @private (used in other files)
     * @type {any | undefined}
     */
    _hlsPlayer;
    /**
     * @private (used in other files)
     * @type {any | null | undefined}
     */
    _castPlayer;
    /**
     * @private (used in other files)
     * @type {any | undefined}
     */
    _currentPlayOptions;
    /**
     * @type {any | undefined}
     */
    #lastProfile;

    constructor() {
        if (browser.edgeUwp) {
            this.name = 'Windows Video Player';
        } else {
            this.name = 'Html Video Player';
        }
    }

    currentSrc() {
        return this.#currentSrc;
    }

    /**
     * @private
     */
    incrementFetchQueue() {
        if (this.#fetchQueue <= 0) {
            this.isFetching = true;
            Events.trigger(this, 'beginFetch');
        }

        this.#fetchQueue++;
    }

    /**
     * @private
     */
    decrementFetchQueue() {
        this.#fetchQueue--;

        if (this.#fetchQueue <= 0) {
            this.isFetching = false;
            Events.trigger(this, 'endFetch');
        }
    }

    /**
     * @private
     */
    beginPendingSubtitleLoad(targetTextTrackIndex, loadToken) {
        const pendingLoad = this.#pendingSubtitleLoads.get(targetTextTrackIndex);
        if (!pendingLoad || pendingLoad.token !== loadToken || pendingLoad.active) {
            return;
        }

        pendingLoad.active = true;
        this.incrementFetchQueue();
    }

    /**
     * @private
     */
    endPendingSubtitleLoad(targetTextTrackIndex, loadToken) {
        const pendingLoad = this.#pendingSubtitleLoads.get(targetTextTrackIndex);
        if (!pendingLoad || (loadToken && pendingLoad.token !== loadToken)) {
            return;
        }

        this.#pendingSubtitleLoads.delete(targetTextTrackIndex);
        if (pendingLoad.active) {
            this.decrementFetchQueue();
        }
    }

    /**
     * @private
     */
    createBitmapSubtitleRendererOptions(videoElement, track, item, targetTextTrackIndex) {
        const loadToken = Symbol(String(targetTextTrackIndex));
        const displaySettings = getBitmapSubtitleDisplaySettings();
        this.endPendingSubtitleLoad(targetTextTrackIndex);
        this.#pendingSubtitleLoads.set(targetTextTrackIndex, {
            token: loadToken,
            active: false
        });

        return {
            video: videoElement,
            subUrl: getTextTrackUrl(track, item),
            timeOffset: getSubtitleTimeOffset(this._currentPlayOptions, this.#currentTrackOffset),
            streamingLoad: true,
            rangeRequests: true,
            prefetchWindow: { before: 1, after: 2 },
            ...(displaySettings ? { displaySettings } : {}),
            onLoading: () => this.beginPendingSubtitleLoad(targetTextTrackIndex, loadToken),
            onLoaded: () => this.endPendingSubtitleLoad(targetTextTrackIndex, loadToken),
            onError: () => this.endPendingSubtitleLoad(targetTextTrackIndex, loadToken)
        };
    }

    /**
     * @private
     */
    updateVideoUrl(streamInfo) {
        const mediaSource = streamInfo.mediaSource;
        const item = streamInfo.item;

        // Huge hack alert. Safari doesn't seem to like if the segments aren't available right away when playback starts
        // This will start the transcoding process before actually feeding the video url into the player
        // Edit: Also seeing stalls from hls.js
        if (mediaSource && item && !mediaSource.RunTimeTicks && isHls(mediaSource) && streamInfo.playMethod === 'Transcode' && (browser.iOS || browser.osx)) {
            const hlsPlaylistUrl = streamInfo.url.replace('master.m3u8', 'live.m3u8');

            loading.show();

            console.debug(`prefetching hls playlist: ${hlsPlaylistUrl}`);

            return ServerConnections.getApi(item.ServerId).axiosInstance.get(hlsPlaylistUrl)
                .then(() => {
                    console.debug(`completed prefetching hls playlist: ${hlsPlaylistUrl}`);
                    streamInfo.url = hlsPlaylistUrl;
                })
                .catch(() => {
                    console.error(`error prefetching hls playlist: ${hlsPlaylistUrl}`);
                })
                .finally(loading.hide);
        } else {
            return Promise.resolve();
        }
    }

    async play(options) {
        this.#cancelPendingStart();
        this.#started = false;
        // Disarmed until the new source is attached, so a late event from the previous source
        // cannot apply a selection to the wrong tracks.
        this.#initialAudioPending = false;
        this.#timeUpdated = false;

        this.#currentTime = null;
        this.#reportedTime = null;
        this.#seek = null;

        if (options.resetSubtitleOffset !== false) this.resetSubtitleOffset();

        if (appSettings.get('subtitlerenderpgs') === 'true') {
            void import('libbitsub')
                .then(({ warmup }) => warmup())
                .catch((error) => console.warn('[libbitsub] worker prewarm failed; renderer fallback will be used', error));
        }

        const elem = await this.createMediaElement(options);
        this.#applyAspectRatio(options.aspectRatio || this.getAspectRatio());
        // webOS 6 and newer lift web graphics to HDR peak brightness while HDR video plays,
        // so white overlays glare; style.scss dims them while this class is set.
        // A video transcode may be tone-mapped to SDR while the source still says HDR, so only
        // streams that keep the video count. Dolby Vision with an SDR base layer is reported
        // as SDR but is shown as Dolby Vision, so it counts too.
        const hdrVideo = browser.web0sVersion >= 6
            && (options.playMethod !== 'Transcode' || transcodeKeepsVideo(options.mediaSource))
            && options.mediaSource.MediaStreams?.some((s) => s.Type === 'Video'
                && (s.VideoRange === 'HDR' || isDolbyVision(s.VideoRangeType)));
        applyHdrOverlayDim();
        document.documentElement.classList.toggle('hdrPlayback', !!hdrVideo);

        await this.updateVideoUrl(options);
        return this.setCurrentSrc(elem, options);
    }

    /**
     * @private
     */
    setSrcWithFlvJs(elem, options, url) {
        return import('flv.js').then(({ default: flvjs }) => {
            const flvPlayer = flvjs.createPlayer({
                type: 'flv',
                url: url
            },
            {
                seekType: 'range',
                lazyLoad: false
            });

            flvPlayer.attachMediaElement(elem);
            this.armInitialAudioTrack();
            flvPlayer.load();

            this._flvPlayer = flvPlayer;

            // This is needed in setCurrentTrackElement
            this.#currentSrc = url;

            return flvPlayer.play();
        });
    }

    /**
     * @private
     */
    async setSrcWithHlsJs(elem, options, url) {
        const Hls = await requireHlsPlayer();
        const includeCorsCredentials = await getIncludeCorsCredentials();

        return new Promise((resolve, reject) => {
            let maxBufferLength = 30;

            // Some browsers cannot handle huge fragments in high bitrate.
            // This issue usually happens when using HWA encoders with a high bitrate setting.
            // Limit the BufferLength to 6s, it works fine when playing 4k 120Mbps over HLS on chrome.
            // https://github.com/video-dev/hls.js/issues/876
            if ((browser.chrome || browser.edgeChromium || browser.firefox) && playbackManager.getMaxStreamingBitrate(this) >= 25000000) {
                maxBufferLength = 6;
            }

            const hls = new Hls({
                startPosition: options.playerStartPositionTicks / 10000000,
                manifestLoadingTimeOut: 20000,
                maxBufferLength,
                maxMaxBufferLength: maxBufferLength,
                videoPreference: { preferHDR: true },
                xhrSetup(xhr) {
                    xhr.withCredentials = includeCorsCredentials;
                }
            });
            hls.loadSource(url);
            hls.attachMedia(elem);
            this.armInitialAudioTrack();

            bindEventsToHlsPlayer(this, hls, elem, this.onError, resolve, reject);

            this._hlsPlayer = hls;

            // This is needed in setCurrentTrackElement
            this.#currentSrc = url;
        });
    }

    /**
     * @private
     */
    async setCurrentSrc(elem, options) {
        elem.removeEventListener('error', this.onError);

        let val = options.url;
        console.debug(`playing url: ${val}`);

        // Convert to seconds
        const seconds = (options.playerStartPositionTicks || 0) / 10000000;
        if (seconds) {
            val += `#t=${seconds}`;
        }

        destroyHlsPlayer(this);
        destroyFlvPlayer(this);
        destroyCastPlayer(this);

        let secondaryTrackValid = true;

        this.#subtitleTrackIndexToSetOnPlaying = options.mediaSource.DefaultSubtitleStreamIndex == null ? -1 : options.mediaSource.DefaultSubtitleStreamIndex;
        if (this.#subtitleTrackIndexToSetOnPlaying != null && this.#subtitleTrackIndexToSetOnPlaying >= 0) {
            const initialSubtitleStream = options.mediaSource.MediaStreams[this.#subtitleTrackIndexToSetOnPlaying];
            if (!initialSubtitleStream || initialSubtitleStream.DeliveryMethod === 'Encode') {
                this.#subtitleTrackIndexToSetOnPlaying = -1;
                secondaryTrackValid = false;
            }
            // secondary track should not be shown if primary track is no longer a valid pair
            if (initialSubtitleStream && !playbackManager.trackHasSecondarySubtitleSupport(initialSubtitleStream, this)) {
                secondaryTrackValid = false;
            }
        } else {
            secondaryTrackValid = false;
        }

        this.#audioTrackIndexToSetOnPlaying = options.playMethod === 'Transcode' ? null : options.mediaSource.DefaultAudioStreamIndex;

        this._currentPlayOptions = options;

        if (secondaryTrackValid) {
            this.#secondarySubtitleTrackIndexToSetOnPlaying = options.mediaSource.DefaultSecondarySubtitleStreamIndex == null ? -1 : options.mediaSource.DefaultSecondarySubtitleStreamIndex;
            if (this.#secondarySubtitleTrackIndexToSetOnPlaying != null && this.#secondarySubtitleTrackIndexToSetOnPlaying >= 0) {
                const initialSecondarySubtitleStream = options.mediaSource.MediaStreams[this.#secondarySubtitleTrackIndexToSetOnPlaying];
                if (!initialSecondarySubtitleStream || !playbackManager.trackHasSecondarySubtitleSupport(initialSecondarySubtitleStream, this)) {
                    this.#secondarySubtitleTrackIndexToSetOnPlaying = -1;
                }
            }
        } else {
            this.#secondarySubtitleTrackIndexToSetOnPlaying = -1;
        }

        const crossOrigin = getCrossOriginValue(options.mediaSource);
        if (crossOrigin) {
            elem.crossOrigin = crossOrigin;
        }

        if (enableHlsJsPlayerForCodecs(options.mediaSource, 'Video') && isHls(options.mediaSource)) {
            return this.setSrcWithHlsJs(elem, options, val);
        } else if (options.playMethod !== 'Transcode' && options.mediaSource.Container?.toUpperCase() === 'FLV') {
            return this.setSrcWithFlvJs(elem, options, val);
        } else {
            // On webOS a chosen non-default track is switched while paused, before any sound.
            const switchBeforePlay = browser.web0s && this.#audioTrackIndexToSetOnPlaying != null
                && this.getSupportedAudioStreams().length >= 2;
            elem.autoplay = !switchBeforePlay;

            const includeCorsCredentials = await getIncludeCorsCredentials();
            if (includeCorsCredentials) {
                // Safari will not send cookies without this
                elem.crossOrigin = 'use-credentials';
            }

            const generation = this.#playGeneration;
            elem.src = val;
            this.#currentSrc = val;
            if (switchBeforePlay) {
                const switched = await this.switchAudioTrackBeforePlay(elem);
                if (switched && generation === this.#playGeneration) {
                    await this.flushBufferedAudio(elem);
                }
            }
            // Stopped or replaced while waiting: that start owns the element now. The manager
            // is told it never started, not that it succeeded.
            if (generation !== this.#playGeneration) {
                return Promise.reject(Object.assign(new Error('Playback cancelled'), { playbackCancelled: true }));
            }
            this.armInitialAudioTrack();
            return playWithPromise(elem, this.onError);
        }
    }

    setSubtitleStreamIndex(index) {
        this.setCurrentTrackElement(index);
    }

    setSecondarySubtitleStreamIndex(index) {
        this.setCurrentTrackElement(index, SECONDARY_TEXT_TRACK_INDEX);
    }

    resetSubtitleOffset() {
        this.#currentTrackOffset = 0;
        this.#secondaryTrackOffset = 0;
        this.#showTrackOffset = false;
    }

    enableShowingSubtitleOffset() {
        this.#showTrackOffset = true;
    }

    disableShowingSubtitleOffset() {
        this.#showTrackOffset = false;
    }

    isShowingSubtitleOffsetEnabled() {
        return this.#showTrackOffset;
    }

    /**
     * @private
     */
    getTextTracks() {
        const videoElement = this.#mediaElement;
        if (videoElement) {
            return Array.from(videoElement.textTracks)
                .filter(function (trackElement) {
                    // get showing .vtt textTack
                    return trackElement.mode === 'showing';
                });
        } else {
            return null;
        }
    }

    setSubtitleOffset = debounce(this._setSubtitleOffset, 100);

    /**
     * @private
     */
    _setSubtitleOffset(offset) {
        const offsetValue = parseFloat(offset);

        // if .ass currently rendering
        if (this.#currentAssRenderer) {
            this.updateCurrentTrackOffset(offsetValue);
            this.#currentAssRenderer.timeOffset = getSubtitleTimeOffset(this._currentPlayOptions, offsetValue);
        } else if (this.#currentBitmapSubRenderer) {
            this.updateCurrentTrackOffset(offsetValue);
            this.#currentBitmapSubRenderer.timeOffset = getSubtitleTimeOffset(this._currentPlayOptions, offsetValue);
        } else {
            const trackElements = this.getTextTracks();
            // if .vtt currently rendering
            if (trackElements?.length > 0) {
                trackElements.forEach((trackElement, index) => {
                    this.setTextTrackSubtitleOffset(trackElement, offsetValue, index);
                });
            } else if (this.#currentTrackEvents || this.#currentSecondaryTrackEvents) {
                this.#currentTrackEvents && this.setTrackEventsSubtitleOffset(this.#currentTrackEvents, offsetValue, PRIMARY_TEXT_TRACK_INDEX);
                this.#currentSecondaryTrackEvents && this.setTrackEventsSubtitleOffset(this.#currentSecondaryTrackEvents, offsetValue, SECONDARY_TEXT_TRACK_INDEX);
            } else {
                this.updateCurrentTrackOffset(offsetValue);
                console.debug('No available track, cannot apply offset: ', offsetValue);
            }
        }
    }

    /**
     * @private
     */
    updateCurrentTrackOffset(offsetValue, currentTrackIndex = PRIMARY_TEXT_TRACK_INDEX) {
        let offsetToCompare = this.#currentTrackOffset;
        if (this.isSecondaryTrack(currentTrackIndex)) {
            offsetToCompare = this.#secondaryTrackOffset;
        }

        let relativeOffset = offsetValue;
        const newTrackOffset = offsetValue;

        if (offsetToCompare) {
            relativeOffset -= offsetToCompare;
        }

        if (this.isSecondaryTrack(currentTrackIndex)) {
            this.#secondaryTrackOffset = newTrackOffset;
        } else {
            this.#currentTrackOffset = newTrackOffset;
        }

        // relative to currentTrackOffset
        return relativeOffset;
    }

    /**
     * @private
     * These browsers will not clear the existing active cue when setting an offset
     * for native TextTracks.
     * Any previous text tracks that are on the screen when the offset changes will remain next
     * to the new tracks until they reach the end time of the new offset's instance of the track.
     */
    requiresHidingActiveCuesOnOffsetChange() {
        return !!browser.firefox;
    }

    /**
     * @private
     */
    hideTextTrackWithActiveCues(currentTrack) {
        if (currentTrack.activeCues) {
            currentTrack.mode = 'hidden';
        }
    }

    /**
     * Forces the active cue to clear by disabling then re-enabling the track.
     * The track mode is reverted inside of a 0ms timeout to free up the track
     * and allow it to disable and clear the active cue.
     * @private
     */
    forceClearTextTrackActiveCues(currentTrack) {
        if (currentTrack.activeCues) {
            currentTrack.mode = 'disabled';
            setTimeout(() => {
                currentTrack.mode = 'showing';
            }, 0);
        }
    }

    /**
     * @private
     */
    setTextTrackSubtitleOffset(currentTrack, offsetValue, currentTrackIndex) {
        if (currentTrack.cues) {
            offsetValue = this.updateCurrentTrackOffset(offsetValue, currentTrackIndex);
            if (offsetValue === 0) {
                return;
            }

            const shouldClearActiveCues = this.requiresHidingActiveCuesOnOffsetChange();
            if (shouldClearActiveCues) {
                this.hideTextTrackWithActiveCues(currentTrack);
            }

            Array.from(currentTrack.cues)
                .forEach(function (cue) {
                    cue.startTime -= offsetValue;
                    cue.endTime -= offsetValue;
                });

            if (shouldClearActiveCues) {
                this.forceClearTextTrackActiveCues(currentTrack);
            }
        }
    }

    /**
     * @private
     */
    setTrackEventsSubtitleOffset(trackEvents, offsetValue, currentTrackIndex) {
        if (Array.isArray(trackEvents)) {
            offsetValue = this.updateCurrentTrackOffset(offsetValue, currentTrackIndex) * 1e7; // ticks
            if (offsetValue === 0) {
                return;
            }
            trackEvents.forEach(function (trackEvent) {
                trackEvent.StartPositionTicks -= offsetValue;
                trackEvent.EndPositionTicks -= offsetValue;
            });
        }
    }

    getSubtitleOffset() {
        return this.#currentTrackOffset;
    }

    isPrimaryTrack(textTrackIndex) {
        return textTrackIndex === PRIMARY_TEXT_TRACK_INDEX;
    }

    isSecondaryTrack(textTrackIndex) {
        return textTrackIndex === SECONDARY_TEXT_TRACK_INDEX;
    }

    /**
     * @private
     */
    isAudioStreamSupported(stream, deviceProfile, container) {
        const codec = (stream.Codec || '').toLowerCase();

        if (!codec) {
            return true;
        }

        if (!deviceProfile) {
            // This should never happen
            return true;
        }

        const profiles = deviceProfile.DirectPlayProfiles || [];

        return profiles.some(function (p) {
            return p.Type === 'Video'
                    && includesAny((p.Container || '').toLowerCase(), container)
                    && includesAny((p.AudioCodec || '').toLowerCase(), codec);
        });
    }

    /**
     * @private
     */
    getSupportedAudioStreams() {
        const profile = this.#lastProfile;

        const mediaSource = this._currentPlayOptions.mediaSource;
        const container = mediaSource.Container.toLowerCase();

        return getMediaStreamAudioTracks(mediaSource).filter((stream) => {
            return this.isAudioStreamSupported(stream, profile, container);
        });
    }

    setAudioStreamIndex(index) {
        const streams = this.getSupportedAudioStreams();

        if (streams.length < 2) {
            // If there's only one supported stream then trust that the player will handle it on it's own
            return;
        }

        let audioIndex = -1;

        for (const stream of streams) {
            audioIndex++;

            if (stream.Index === index) {
                break;
            }
        }

        if (audioIndex === -1) {
            return;
        }

        const elem = this.#mediaElement;
        if (!elem) {
            return;
        }

        // https://developer.mozilla.org/en-US/docs/Web/API/HTMLMediaElement/audioTracks

        /**
         * @type {ArrayLike<any>|any[]}
         */
        const elemAudioTracks = elem.audioTracks || [];
        console.debug(`found ${elemAudioTracks.length} audio tracks`);

        // Already the only track enabled: leave it alone. On webOS every assignment makes the
        // TV rebuild its audio track list and stall the pipeline, and a start applies the
        // choice several times (before play, on each early media event, on opening the OSD).
        const currentTracks = Array.from(elemAudioTracks);
        if (currentTracks.length && currentTracks.every((track, i) => track.enabled === (i === audioIndex))) {
            return;
        }

        for (const [i, audioTrack] of Array.from(elemAudioTracks).entries()) {
            if (audioIndex === i) {
                console.debug(`setting audio track ${i} to enabled`);
                audioTrack.enabled = true;
            } else {
                console.debug(`setting audio track ${i} to disabled`);
                audioTrack.enabled = false;
            }
        }
    }

    stop(destroyPlayer) {
        const elem = this.#mediaElement;
        const src = this.#currentSrc;

        document.documentElement.classList.remove('hdrPlayback');
        this.#cancelPendingStart();

        if (elem) {
            if (src) {
                elem.pause();
            }

            onEndedInternal(this, elem, this.onError);
        }

        this.destroyCustomTrack(elem);

        if (destroyPlayer) {
            this.destroy();
        }

        return Promise.resolve();
    }

    destroy() {
        this.setSubtitleOffset.cancel();
        this.#cancelPendingStart();

        destroyHlsPlayer(this);
        destroyFlvPlayer(this);

        setBackdropTransparency(TRANSPARENCY_LEVEL.None);
        document.body.classList.remove('hide-scroll');
        document.documentElement.classList.remove('hdrPlayback');

        const videoElement = this.#mediaElement;

        if (videoElement) {
            this.#mediaElement = null;

            this.destroyCustomTrack(videoElement);
            videoElement.removeEventListener('timeupdate', this.onTimeUpdate);
            videoElement.removeEventListener('ended', this.onEnded);
            videoElement.removeEventListener('volumechange', this.onVolumeChange);
            videoElement.removeEventListener('pause', this.onPause);
            videoElement.removeEventListener('loadedmetadata', this.applyInitialAudioTrack);
            videoElement.removeEventListener('canplay', this.applyInitialAudioTrack);
            videoElement.audioTracks?.removeEventListener?.('addtrack', this.applyInitialAudioTrack);
            videoElement.removeEventListener('playing', this.onPlaying);
            videoElement.removeEventListener('play', this.onPlay);
            videoElement.removeEventListener('click', this.onClick);
            videoElement.removeEventListener('dblclick', this.onDblClick);
            videoElement.removeEventListener('waiting', this.onWaiting);
            videoElement.removeEventListener('canplay', this.onCanPlay);
            videoElement.removeEventListener('error', this.onError); // bound in htmlMediaHelper

            resetSrc(videoElement);
            // JellyfinMod (ip.38): without this webOS may keep its video pipeline after the element is gone (LG's "Changing video source").
            if (browser.web0s) videoElement.load();

            videoElement.parentNode.removeChild(videoElement);
        }

        const dlg = this.#videoDialog;
        if (dlg) {
            this.#videoDialog = null;
            dlg.parentNode.removeChild(dlg);
        }

        if (Screenfull.isEnabled) {
            Screenfull.exit();
        } else if (document.webkitIsFullScreen && document.webkitCancelFullscreen) {
            // iOS Safari
            document.webkitCancelFullscreen();
        }
    }

    /**
     * @private
     * @param e {Event} The event received from the `<video>` element
     */
    onEnded = (e) => {
        /**
         * @type {HTMLMediaElement}
         */
        const elem = e.target;
        document.documentElement.classList.remove('hdrPlayback');
        this.destroyCustomTrack(elem);
        onEndedInternal(this, elem, this.onError);
    };

    /**
     * The position to go by when the element reports `time`: the one last sought to, until the element is nearer to it than to any it
     * has left, or has kept to those for so long that the seek has failed. Back where it was, it may still report the place between.
     * @param time {number}
     */
    #settledTime(time) {
        const last = this.#reportedTime;
        this.#reportedTime = time;
        const seek = this.#seek;
        if (!seek) return time;
        seek.since ??= performance.now();
        const others = seek.left.filter(old => Math.abs(old - seek.to) >= SAME_PLACE);
        const playsOn = seek.there && !this.#mediaElement?.paused && Math.abs(time - last) < PLAYS_ON;
        const reached = playsOn || others.every(old => Math.abs(time - seek.to) < Math.abs(time - old));
        seek.there = reached;
        const waiting = performance.now() - seek.since < SEEK_SETTLE_MS;
        if (!waiting || (reached && others.length === seek.left.length)) this.#seek = null;
        return waiting && !reached ? seek.to : time;
    }

    /**
     * @private
     * @param e {Event} The event received from the `<video>` element
     */
    onTimeUpdate = (e) => {
        /**
         * @type {HTMLMediaElement}
         */
        const elem = e.target;
        // get the player position and the transcoding offset
        const time = this.#settledTime(elem.currentTime);

        if (time && !this.#timeUpdated) {
            this.#timeUpdated = true;
            this.ensureValidVideo(elem);
        }

        this.#currentTime = time;

        const currentPlayOptions = this._currentPlayOptions;
        // Not sure yet how this is coming up null since we never null it out, but it is causing app crashes
        if (currentPlayOptions) {
            let timeMs = time * 1000;
            timeMs += ((currentPlayOptions.transcodingOffsetTicks || 0) / 10000);
            this.updateSubtitleText(timeMs);
        }

        Events.trigger(this, 'timeupdate');
    };

    /**
     * @private
     * @param e {Event} The event received from the `<video>` element
     */
    onVolumeChange = (e) => {
        /**
         * @type {HTMLMediaElement}
         */
        const elem = e.target;
        saveVolume(elem.volume);
        Events.trigger(this, 'volumechange');
    };

    /**
     * Switches to the chosen audio track while the element is still paused. An LG C1 starts
     * on the file's default track and only switches a second or two into playback when told
     * after `playing`, but accepts a switch while paused and confirms it with the track list's
     * `change` event about 140 ms later. So the element loads without autoplay, the track is
     * switched once the full list is known, and playback starts on the confirmation, under the
     * loading spinner that stays up until `playing`. Resolves at the latest after 3 s, so
     * playback starts whatever the TV does.
     * @private
     * @param elem {HTMLMediaElement} The video element
     * @returns {Promise<void>}
     */
    /**
     * A TV applies a changed audio track only once the audio it had already buffered has played
     * (a few seconds on webOS), so the file's default track is heard first. A seek flushes that
     * buffer, and while the video is still paused it cannot be seen or heard.
     * @private
     * @param {HTMLMediaElement} elem
     * @returns {Promise<void>}
     */
    flushBufferedAudio(elem) {
        return new Promise((resolve) => {
            const done = () => {
                clearTimeout(timer);
                elem.removeEventListener('seeked', done);
                resolve();
            };
            const timer = setTimeout(done, 1500);
            elem.addEventListener('seeked', done);
            elem.currentTime += 0.001;
        });
    }

    /**
     * Cancels a start that is waiting on the paused audio switch: its listeners and timer go and
     * the wait resolves, and the start then sees the bumped generation and stops.
     * @private
     */
    #cancelPendingStart() {
        this.#playGeneration++;
        this.#cancelAudioSwitch?.();
    }

    /**
     * @private
     * @param {HTMLMediaElement} elem
     * @returns {Promise<boolean>} Whether a track was switched, as opposed to already being right.
     */
    switchAudioTrackBeforePlay(elem) {
        const index = this.#audioTrackIndexToSetOnPlaying;

        return new Promise((resolve) => {
            let switched = false;
            let timer = null;
            const events = ['loadedmetadata', 'loadeddata', 'canplay'];

            const finish = () => {
                if (this.#cancelAudioSwitch === finish) this.#cancelAudioSwitch = null;
                clearTimeout(timer);
                events.forEach((ev) => {
                    elem.removeEventListener(ev, trySwitch);
                });
                elem.audioTracks?.removeEventListener?.('addtrack', trySwitch);
                elem.audioTracks?.removeEventListener?.('change', onChange);
                resolve(switched);
            };
            const onChange = () => {
                if (switched) finish();
            };
            this.#cancelAudioSwitch = finish;
            const trySwitch = () => {
                if (switched) return;
                const streams = this.getSupportedAudioStreams();
                const position = streams.findIndex((stream) => stream.Index === index);
                const tracks = Array.from(elem.audioTracks || []);
                if (position === -1) {
                    finish();
                    return;
                }
                if (tracks.length < streams.length) return;
                if (tracks.every((track, i) => track.enabled === (i === position))) {
                    finish();
                    return;
                }

                switched = true;
                this.setAudioStreamIndex(index);
            };

            events.forEach((ev) => {
                elem.addEventListener(ev, trySwitch);
            });
            elem.audioTracks?.addEventListener?.('addtrack', trySwitch);
            elem.audioTracks?.addEventListener?.('change', onChange);
            timer = setTimeout(finish, 3000);
            trySwitch();
        });
    }

    /**
     * Arms the initial audio selection once the new source is attached to the element. Media
     * events for the new source are queued as tasks, so arming synchronously after attaching (or
     * in the microtask that follows) is in place before the first of them. If the element already
     * reported `playing` meanwhile, the start has been consumed and the OSD path handles it.
     * @private
     */
    armInitialAudioTrack() {
        this.#initialAudioPending = !this.#started && this.#audioTrackIndexToSetOnPlaying != null;
    }

    /**
     * Selects the chosen audio track at the first point the element lists its tracks, before
     * autoplay produces sound or as soon after as the engine allows. Waiting for the OSD route
     * let the file's default track be heard for a second or two first. Engines fill
     * `audioTracks` at different moments (desktop Chrome by `loadedmetadata`; TV engines may add
     * them later), so this runs on `loadedmetadata`, every `addtrack`, `canplay` and once more as
     * `playing` fires. It waits for the full list: `setAudioStreamIndex` maps by position and
     * disables every other track, so acting on a partial list could leave the wrong track or
     * none enabled. It is armed when play() attaches the new source and disarmed at the first
     * `playing`, so it cannot act on the previous source's tracks or undo a track the user picks
     * later.
     * @private
     */
    applyInitialAudioTrack = () => {
        const elem = this.#mediaElement;
        if (!this.#initialAudioPending || !elem || !this.canSetAudioStreamIndex()) {
            return;
        }

        const trackCount = elem.audioTracks?.length || 0;
        if (!trackCount || trackCount < this.getSupportedAudioStreams().length) {
            return;
        }

        this.setAudioStreamIndex(this.#audioTrackIndexToSetOnPlaying);
    };

    /**
     * @private
     */
    onNavigatedToOsd = () => {
        const dlg = this.#videoDialog;
        if (dlg) {
            dlg.classList.remove('videoPlayerContainer-onTop');

            this.onStartedAndNavigatedToOsd();
        }
    };

    /**
     * @private
     */
    onStartedAndNavigatedToOsd() {
        // If this causes a failure during navigation we end up in an awkward UI state
        this.setCurrentTrackElement(this.#subtitleTrackIndexToSetOnPlaying);

        if (this.#audioTrackIndexToSetOnPlaying != null && this.canSetAudioStreamIndex()) {
            this.setAudioStreamIndex(this.#audioTrackIndexToSetOnPlaying);
        }

        if (this.#secondarySubtitleTrackIndexToSetOnPlaying != null && this.#secondarySubtitleTrackIndexToSetOnPlaying >= 0) {
            /**
             * Using a 0ms timeout to set the secondary subtitles because of some weird race condition when
             * setting both primary and secondary tracks at the same time.
             * The `TextTrack` content and cues will somehow get mixed up and each track will play a mix of both languages.
             * Putting this in a timeout fixes it completely.
             */
            setTimeout(() => this.setSecondarySubtitleStreamIndex(this.#secondarySubtitleTrackIndexToSetOnPlaying), 0);
        }
    }

    /**
     * @private
     * @param e {Event} The event received from the `<video>` element
     */
    onPlaying = (e) => {
        /**
         * @type {HTMLMediaElement}
         */
        const elem = e.target;
        if (!this.#started) {
            this.applyInitialAudioTrack();
            this.#initialAudioPending = false;
            this.#started = true;
            elem.removeAttribute('controls');

            loading.hide();

            seekOnPlaybackStart(this, e.target, this._currentPlayOptions.playerStartPositionTicks, () => {
                if (this.#currentAssRenderer) {
                    this.#currentAssRenderer.timeOffset = getSubtitleTimeOffset(this._currentPlayOptions, this.#currentTrackOffset);
                    this.#currentAssRenderer.resize();
                    this.#currentAssRenderer.resetRenderAheadCache(false);
                }

                if (this.#currentBitmapSubRenderer) {
                    this.#currentBitmapSubRenderer.timeOffset = getSubtitleTimeOffset(this._currentPlayOptions, this.#currentTrackOffset);
                    this.#currentBitmapSubRenderer.updateCanvasSize?.();
                }
            });

            if (this._currentPlayOptions.fullscreen) {
                appRouter.showVideoOsd().then(this.onNavigatedToOsd);
            } else {
                setBackdropTransparency(TRANSPARENCY_LEVEL.Backdrop);
                this.#videoDialog.classList.remove('videoPlayerContainer-onTop');

                this.onStartedAndNavigatedToOsd();
            }
        }
        Events.trigger(this, 'playing');
    };

    /**
     * @private
     */
    onPlay = () => {
        Events.trigger(this, 'unpause');
    };

    /**
     * @private
     */
    ensureValidVideo(elem) {
        if (elem !== this.#mediaElement) {
            return;
        }

        if (elem.videoWidth === 0 && elem.videoHeight === 0) {
            const mediaSource = this._currentPlayOptions?.mediaSource;

            // Only trigger this if there is media info
            // Avoid triggering in situations where it might not actually have a video stream (audio only live tv channel)
            if (!mediaSource || mediaSource.RunTimeTicks) {
                onErrorInternal(this, MediaError.NO_MEDIA_ERROR);
            }
        }
    }

    /**
     * @private
     */
    onClick = () => {
        Events.trigger(this, 'click');
    };

    /**
     * @private
     */
    onDblClick = () => {
        Events.trigger(this, 'dblclick');
    };

    /**
     * @private
     */
    onPause = () => {
        Events.trigger(this, 'pause');
    };

    onWaiting = () => {
        Events.trigger(this, 'waiting');
    };

    onCanPlay = () => {
        Events.trigger(this, 'canplay');
    };

    /**
     * @private
     * @param e {Event} The event received from the `<video>` element
     */
    onError = (e) => {
        /**
         * @type {HTMLMediaElement}
         */
        const elem = e.target;
        const errorCode = elem.error ? (elem.error.code || 0) : 0;
        const errorMessage = elem.error ? (elem.error.message || '') : '';
        console.error(`media element error: ${errorCode} ${errorMessage}`);

        let type;

        switch (errorCode) {
            case 1:
                // MEDIA_ERR_ABORTED
                // This will trigger when changing media while something is playing
                return;
            case 2:
                // MEDIA_ERR_NETWORK
                type = MediaError.NETWORK_ERROR;
                break;
            case 3:
                // MEDIA_ERR_DECODE
                if (this._hlsPlayer) {
                    handleHlsJsMediaError(this);
                    return;
                } else {
                    type = MediaError.MEDIA_DECODE_ERROR;
                }
                break;
            case 4:
                // MEDIA_ERR_SRC_NOT_SUPPORTED
                type = MediaError.MEDIA_NOT_SUPPORTED;
                break;
            default:
                // seeing cases where Edge is firing error events with no error code
                // example is start playing something, then immediately change src to something else
                return;
        }

        onErrorInternal(this, type);
    };

    /**
     * @private
     */
    destroyCustomRenderedTrackElements(targetTrackIndex) {
        const removeSubtitleLayer = (subtitleElement) => {
            const layer = subtitleElement?.parentNode;
            const band = layer?.parentNode;
            const container = band?.parentNode;
            if (layer) {
                tryRemoveElement(layer);
            }
            if (band && !band.children.length) {
                tryRemoveElement(band);
            }
            if (container && !container.children.length) {
                tryRemoveElement(container);
            }
        };

        if (this.isPrimaryTrack(targetTrackIndex)) {
            if (this.#videoSubtitlesElem) {
                removeSubtitleLayer(this.#videoSubtitlesElem);
                this.#videoSubtitlesElem = null;
            }
            this.#renderedSubtitleText[PRIMARY_TEXT_TRACK_INDEX] = '';
        } else if (this.isSecondaryTrack(targetTrackIndex)) {
            if (this.#videoSecondarySubtitlesElem) {
                removeSubtitleLayer(this.#videoSecondarySubtitlesElem);
                this.#videoSecondarySubtitlesElem = null;
            }
            this.#renderedSubtitleText[SECONDARY_TEXT_TRACK_INDEX] = '';
        } else {
            // destroy all
            const subtitleElement = this.#videoSubtitlesElem || this.#videoSecondarySubtitlesElem;
            // inner -> layer -> band -> container
            const subtitlesContainer = subtitleElement?.parentNode?.parentNode?.parentNode;
            if (subtitlesContainer) {
                tryRemoveElement(subtitlesContainer);
            }
            this.#videoSubtitlesElem = null;
            this.#videoSecondarySubtitlesElem = null;
            this.#renderedSubtitleText = ['', ''];
        }
    }

    /**
     * @private
     */
    destroyNativeTracks(videoElement, targetTrackIndex) {
        if (videoElement) {
            const destroySingleTrack = typeof targetTrackIndex === 'number';
            const allTracks = videoElement.textTracks || []; // get list of tracks
            for (let index = 0; index < allTracks.length; index++) {
                const track = allTracks[index];
                // Skip all other tracks if we are targeting just one
                if (destroySingleTrack && targetTrackIndex !== index) {
                    continue;
                }
                if (track.label.includes('manualTrack')) {
                    track.mode = 'disabled';
                }
            }
        }
    }

    /**
     * @private
     */
    destroyStoredTrackInfo(targetTrackIndex) {
        if (this.isPrimaryTrack(targetTrackIndex)) {
            this.#customTrackIndex = -1;
            this.#currentTrackEvents = null;
        } else if (this.isSecondaryTrack(targetTrackIndex)) {
            this.#customSecondaryTrackIndex = -1;
            this.#currentSecondaryTrackEvents = null;
        } else { // destroy all
            this.#customTrackIndex = -1;
            this.#customSecondaryTrackIndex = -1;
            this.#currentTrackEvents = null;
            this.#currentSecondaryTrackEvents = null;
        }
    }

    /**
     * @private
     */
    destroyCustomTrack(videoElement, targetTrackIndex) {
        if (targetTrackIndex === undefined) {
            this.endPendingSubtitleLoad(PRIMARY_TEXT_TRACK_INDEX);
            this.endPendingSubtitleLoad(SECONDARY_TEXT_TRACK_INDEX);
        } else {
            this.endPendingSubtitleLoad(targetTrackIndex);
        }

        if (targetTrackIndex === undefined || this.isPrimaryTrack(targetTrackIndex)) {
            this.#primaryNativeTrack = null;
            this.#primaryNativeCueBasis = '';
        }

        this.destroyCustomRenderedTrackElements(targetTrackIndex);
        this.destroyNativeTracks(videoElement, targetTrackIndex);
        this.destroyStoredTrackInfo(targetTrackIndex);

        // Losing one layer changes where the other belongs - a primary lifted over a
        // secondary that is no longer there has to come back down - and nothing else runs
        // the layout again until an appearance setting is touched.
        if (this.#videoSubtitlesElem || this.#primaryNativeTrack) {
            this.updateSubtitleAppearance();
        }

        const octopus = this.#currentAssRenderer;
        if (octopus) {
            octopus.dispose();
        }
        this.#currentAssRenderer = null;

        const pgsOrVobSubRenderer = this.#currentBitmapSubRenderer;
        if (pgsOrVobSubRenderer) {
            pgsOrVobSubRenderer.dispose();
        }
        this.#currentBitmapSubRenderer = null;
    }

    /**
     * @private
     */
    async fetchSubtitles(track, item) {
        this.incrementFetchQueue();
        try {
            const response = await fetch(getTextTrackUrl(track, item, '.js'));

            if (!response.ok) {
                throw new Error(response);
            }

            return response.json();
        } finally {
            this.decrementFetchQueue();
        }
    }

    /**
     * @private
     */
    setTrackForDisplay(videoElement, track, targetTextTrackIndex = PRIMARY_TEXT_TRACK_INDEX) {
        if (!track) {
            // Destroy all tracks by passing undefined if there is no valid primary track
            this.destroyCustomTrack(videoElement, this.isSecondaryTrack(targetTextTrackIndex) ? targetTextTrackIndex : undefined);
            return;
        }

        let targetTrackIndex = this.#customTrackIndex;
        if (this.isSecondaryTrack(targetTextTrackIndex)) {
            targetTrackIndex = this.#customSecondaryTrackIndex;
        }

        // skip if already playing this track
        if (targetTrackIndex === track.Index) {
            return;
        }

        this.resetSubtitleOffset();
        const item = this._currentPlayOptions.item;

        this.destroyCustomTrack(videoElement, targetTextTrackIndex);

        if (this.isSecondaryTrack(targetTextTrackIndex)) {
            this.#customSecondaryTrackIndex = track.Index;
        } else {
            this.#customTrackIndex = track.Index;
        }
        this.renderTracksEvents(videoElement, track, item, targetTextTrackIndex);
    }

    /**
     * @private
     */
    renderSsaAss(videoElement, track, item) {
        const supportedFonts = ['application/vnd.ms-opentype', 'application/x-truetype-font', 'font/otf', 'font/ttf', 'font/woff', 'font/woff2'];
        const availableFonts = [];
        const attachments = this._currentPlayOptions.mediaSource.MediaAttachments || [];
        const api = ServerConnections.getApi(item.ServerId);
        attachments.forEach(i => {
            // we only require font files and ignore embedded media attachments like covers as there are cases where ffmpeg fails to extract those
            if (supportedFonts.includes(i.MimeType)) {
                // embedded font url
                availableFonts.push(api.getUri(i.DeliveryUrl));
            }
        });
        const htmlVideoPlayer = this;
        import('@jellyfin/libass-wasm').then(({ default: SubtitlesOctopus }) => {
            const mediaSource = this._currentPlayOptions.mediaSource;
            const videoStream = getMediaStreamVideoTracks(mediaSource)[0];

            const options = {
                video: videoElement,
                subUrl: getTextTrackUrl(track, item),
                fonts: availableFonts,
                workerUrl: `${appRouter.baseUrl()}/libraries/subtitles-octopus-worker.js`,
                legacyWorkerUrl: `${appRouter.baseUrl()}/libraries/subtitles-octopus-worker-legacy.js`,
                onError() {
                    // HACK: Clear JavascriptSubtitlesOctopus: it gets disposed when an error occurs
                    htmlVideoPlayer.#currentAssRenderer = null;

                    // HACK: Give JavascriptSubtitlesOctopus time to dispose itself
                    setTimeout(() => {
                        onErrorInternal(this, MediaError.ASS_RENDER_ERROR);
                    }, 0);
                },
                timeOffset: (this._currentPlayOptions.transcodingOffsetTicks || 0) / 10000000,

                // new octopus options; override all, even defaults
                renderMode: 'wasm-blend',
                dropAllAnimations: false,
                libassMemoryLimit: 40,
                libassGlyphLimit: 40,
                targetFps: videoStream?.ReferenceFrameRate || 24,
                prescaleFactor: 0.8,
                prescaleHeightLimit: 1080,
                maxRenderHeight: 2160,
                resizeVariation: 0.2,
                renderAhead: 90
            };

            Promise.all([
                getSystemApi(api).getNamedConfiguration({ key: 'encoding' }).then(({ data }) => data),
                // Worker in Tizen 5 doesn't resolve relative path with async request
                resolveUrl(options.workerUrl),
                resolveUrl(options.legacyWorkerUrl)
            ]).then(([config, workerUrl, legacyWorkerUrl]) => {
                options.workerUrl = workerUrl;
                options.legacyWorkerUrl = legacyWorkerUrl;

                if (config.EnableFallbackFont) {
                    getSubtitleApi(api).getFallbackFontList().then(({ data: fontFiles = [] }) => {
                        fontFiles.forEach(font => {
                            availableFonts.push(api.getUri(
                                `/FallbackFont/Fonts/${encodeURIComponent(font.Name)}`,
                                { ApiKey: api.accessToken }
                            ));
                        });
                        this.#currentAssRenderer = new SubtitlesOctopus(options);
                    });
                } else {
                    this.#currentAssRenderer = new SubtitlesOctopus(options);
                }
            });
        });
    }

    /**
     * @private
     */
    renderPgs(videoElement, track, item, targetTextTrackIndex = PRIMARY_TEXT_TRACK_INDEX) {
        const options = this.createBitmapSubtitleRendererOptions(videoElement, track, item, targetTextTrackIndex);
        const onLoaded = options.onLoaded;
        const onError = options.onError;
        options.onLoaded = () => {
            if (this.#currentBitmapSubRenderer) {
                this.#currentBitmapSubRenderer.timeOffset = getSubtitleTimeOffset(this._currentPlayOptions, this.#currentTrackOffset);
                this.#currentBitmapSubRenderer.updateCanvasSize?.();
            }
            onLoaded?.();
        };
        options.onError = (error) => {
            console.error('[libbitsub] pgs error', error);
            onError?.(error);
        };
        options.onEvent = (event) => {
            if (event?.type === 'error' || event?.type === 'loaded' || event?.type === 'cue-change' || event?.type === 'renderer-change' || event?.type === 'worker-state') {
                console.debug('[libbitsub] pgs', event);
            }
        };
        import('libbitsub').then((libbitsub) => {
            this.#currentBitmapSubRenderer = new libbitsub.PgsRenderer(options);
            requestAnimationFrame(() => {
                if (this.#currentBitmapSubRenderer) {
                    this.#currentBitmapSubRenderer.updateCanvasSize?.();
                }
            });
        }).catch((error) => {
            this.endPendingSubtitleLoad(targetTextTrackIndex);
            console.error(error);
        });
    }

    /**
     * @private
     */
    renderVobSub(videoElement, track, item, targetTextTrackIndex = PRIMARY_TEXT_TRACK_INDEX) {
        const options = {
            ...this.createBitmapSubtitleRendererOptions(videoElement, track, item, targetTextTrackIndex),
            fileName: getSubtitleFileNameHint(track)
        };
        const onLoaded = options.onLoaded;
        const onError = options.onError;
        options.onLoaded = () => {
            if (this.#currentBitmapSubRenderer) {
                this.#currentBitmapSubRenderer.timeOffset = getSubtitleTimeOffset(this._currentPlayOptions, this.#currentTrackOffset);
                this.#currentBitmapSubRenderer.setDebandEnabled?.(true);
                this.#currentBitmapSubRenderer.setDebandThreshold?.(VOBSUB_DEBAND_THRESHOLD);
                this.#currentBitmapSubRenderer.setDebandRange?.(VOBSUB_DEBAND_RANGE);
                this.#currentBitmapSubRenderer.updateCanvasSize?.();
            }
            onLoaded?.();
        };
        options.onError = (error) => {
            console.error('[libbitsub] vobsub error', error);
            onError?.(error);
        };
        options.onEvent = (event) => {
            if (event?.type === 'error' || event?.type === 'loaded' || event?.type === 'cue-change' || event?.type === 'renderer-change' || event?.type === 'worker-state') {
                console.debug('[libbitsub] vobsub', event);
            }
        };
        import('libbitsub').then((libbitsub) => {
            this.#currentBitmapSubRenderer = new libbitsub.VobSubRenderer(options);
            requestAnimationFrame(() => {
                if (this.#currentBitmapSubRenderer) {
                    this.#currentBitmapSubRenderer.updateCanvasSize?.();
                }
            });
        }).catch((error) => {
            this.endPendingSubtitleLoad(targetTextTrackIndex);
            console.error(error);
        });
    }

    /**
     * @private
     */
    renderSubtitlesWithCustomElement(videoElement, track, item, targetTextTrackIndex) {
        this.fetchSubtitles(track, item).then((subtitleData) => {
            // Exit if the video element was destroyed while fetching subtitles
            if (!this.#mediaElement) return;

            if (!this.#videoSubtitlesElem && !this.isSecondaryTrack(targetTextTrackIndex)) {
                const subtitlesLayer = document.createElement('div');
                subtitlesLayer.classList.add('videoSubtitlesLayer', 'videoSubtitlesLayer-primary');
                const subtitlesElement = document.createElement('div');
                subtitlesElement.classList.add('videoSubtitlesInner');
                subtitlesLayer.appendChild(subtitlesElement);
                this.#videoSubtitlesElem = subtitlesElement;
                this.#currentTrackEvents = subtitleData.TrackEvents;
            } else if (!this.#videoSecondarySubtitlesElem && this.isSecondaryTrack(targetTextTrackIndex)) {
                const subtitlesLayer = document.createElement('div');
                subtitlesLayer.classList.add('videoSubtitlesLayer', 'videoSubtitlesLayer-secondary');
                const secondarySubtitlesElement = document.createElement('div');
                secondarySubtitlesElement.classList.add('videoSecondarySubtitlesInner');
                subtitlesLayer.appendChild(secondarySubtitlesElement);
                this.#videoSecondarySubtitlesElem = secondarySubtitlesElement;
                this.#currentSecondaryTrackEvents = subtitleData.TrackEvents;
            } else {
                return;
            }

            this.updateSubtitleAppearance();
        });
    }

    /**
     * Get the container the subtitle bands live in, creating it on first use.
     * @private
     */
    #getSubtitlesContainer() {
        let container = document.querySelector('.videoSubtitles');
        if (!container && this.#mediaElement?.parentNode) {
            container = document.createElement('div');
            container.classList.add('videoSubtitles');
            this.#mediaElement.parentNode.appendChild(container);
        }
        return container;
    }

    /**
     * Get the top or bottom band, creating it on first use.
     * @private
     */
    #getSubtitleBand(container, band) {
        const className = `videoSubtitlesBand-${band}`;
        let elem = container.querySelector(`.${className}`);
        if (!elem) {
            elem = document.createElement('div');
            elem.classList.add('videoSubtitlesBand', className);
            container.appendChild(elem);
        }
        return elem;
    }

    /**
     * Move each subtitle layer into the band its placement names and set the band's layout.
     *
     * Layers in a band are flex siblings, which is what makes overlap impossible: the bottom
     * band is laid out in reverse so its first child sits on the floor and the next stacks
     * above it. Two layers in the same band with different alignments (bottom left + bottom
     * right) share a line instead, as a row.
     *
     * The secondary is appended first, so it is the one that sits against the band edge and
     * the primary stacks inboard of it.
     *
     * @private
     */
    #placeSubtitleLayers() {
        const primaryLayer = this.#videoSubtitlesElem?.parentNode;
        const secondaryLayer = this.#videoSecondarySubtitlesElem?.parentNode;
        if (!primaryLayer && !secondaryLayer) return;

        const container = this.#getSubtitlesContainer();
        if (!container) return;

        // The panel may already be open when a track starts rendering.
        this.#applySubtitleContainerInset(container);

        const primaryPlacement = resolvePlacement(
            userSettings.getSubtitleAppearanceSettings().position);
        const secondaryPlacement = resolvePlacement(
            userSettings.getSubtitleAppearanceSettings(SECONDARY_SUBTITLE_APPEARANCE_KEY).position);

        // Order matters: the secondary is appended first so it ends up nearest the screen
        // edge, with the primary above it.
        if (secondaryLayer) {
            this.#getSubtitleBand(container, secondaryPlacement.band).appendChild(secondaryLayer);
        }
        if (primaryLayer) {
            this.#getSubtitleBand(container, primaryPlacement.band).appendChild(primaryLayer);
        }

        const sharedBand = primaryLayer && secondaryLayer
            && primaryPlacement.band === secondaryPlacement.band ?
            primaryLayer.parentNode :
            null;
        const isRow = !!sharedBand
            && getBandLayout(primaryPlacement, secondaryPlacement) === 'row';

        for (const band of container.querySelectorAll('.videoSubtitlesBand')) {
            band.classList.toggle('videoSubtitlesBand-row', isRow && band === sharedBand);

            // Drop bands that no longer hold a layer
            if (!band.children.length) tryRemoveElement(band);
        }
    }

    /**
     * @private
     */
    setSubtitleAppearance(elem, innerElem, targetTextTrackIndex = PRIMARY_TEXT_TRACK_INDEX) {
        const appearanceKey = this.isSecondaryTrack(targetTextTrackIndex) ?
            SECONDARY_SUBTITLE_APPEARANCE_KEY :
            undefined;
        subtitleAppearanceHelper.applyStyles({
            text: innerElem,
            window: elem
        }, userSettings.getSubtitleAppearanceSettings(appearanceKey));
    }

    updateSubtitleAppearance() {
        this.#placeSubtitleLayers();

        if (this.#videoSubtitlesElem) {
            this.setSubtitleAppearance(
                this.#videoSubtitlesElem.parentNode,
                this.#videoSubtitlesElem,
                PRIMARY_TEXT_TRACK_INDEX
            );
        }
        if (this.#videoSecondarySubtitlesElem) {
            this.setSubtitleAppearance(
                this.#videoSecondarySubtitlesElem.parentNode,
                this.#videoSecondarySubtitlesElem,
                SECONDARY_TEXT_TRACK_INDEX
            );
        }
        this.setCueAppearance();
        this.#alignSubtitleLayers();
        this.#lineUpNativePrimaryCues();
    }

    /**
     * Fix up what the band layout cannot express on its own. Runs after
     * setSubtitleAppearance, whose inline styles it overwrites.
     * @private
     */
    #alignSubtitleLayers() {
        const primaryLayer = this.#videoSubtitlesElem?.parentNode;
        const secondaryLayer = this.#videoSecondarySubtitlesElem?.parentNode;
        if (!secondaryLayer) return;

        const primarySettings = userSettings.getSubtitleAppearanceSettings();
        const secondarySettings = userSettings.getSubtitleAppearanceSettings(
            SECONDARY_SUBTITLE_APPEARANCE_KEY);
        const primaryPlacement = resolvePlacement(primarySettings.position);
        const secondaryPlacement = resolvePlacement(secondarySettings.position);

        // Start from the helper's own margins, with no reservation; applyStackGeometry puts
        // one back if the pair does turn out to be stacked.
        secondaryLayer.style.height = '';

        const sharesBand = primaryLayer && primaryPlacement.band === secondaryPlacement.band;

        if (sharesBand && getBandLayout(primaryPlacement, secondaryPlacement) === 'row') {
            // Each layer already owns its half of the band, so centre the text within that
            // half rather than pushing it out to the bezel where overscan clips it.
            primaryLayer.style.justifyContent = 'center';
            secondaryLayer.style.justifyContent = 'center';

            // Neither is above the other, so match the primary's offset to sit level.
            const primaryMargin = getComputedStyle(primaryLayer);
            secondaryLayer.style.marginBottom = primaryMargin.marginBottom;
            secondaryLayer.style.marginTop = primaryMargin.marginTop;
            return;
        }

        this.#applyStackGeometry();
    }

    /**
     * Reserve the secondary's slot and lift the primary clear of it.
     *
     * Both layers measure from the same band edge, but a flex column adds up its children:
     * the primary's margin is a gap above the secondary's slot, not a distance from the
     * screen. Converting the two settings to pixels here is what lets the gap be computed so
     * that the primary still ends up its own configured distance from the edge - or further
     * out, when the secondary's slot would otherwise reach into it.
     *
     * The reservation is the whole point: it is a fixed height taken from the settings, so a
     * secondary cue arriving or expiring cannot move the primary, and a primary cue cannot
     * move the secondary either.
     *
     * @private
     */
    #applyStackGeometry() {
        const secondaryLayer = this.#videoSecondarySubtitlesElem?.parentNode;
        if (!secondaryLayer) return;

        const primarySettings = userSettings.getSubtitleAppearanceSettings();
        const secondarySettings = userSettings.getSubtitleAppearanceSettings(
            SECONDARY_SUBTITLE_APPEARANCE_KEY);

        // A primary that is not ours - native cues, ASS, bitmap - has no layer to push, and
        // is kept clear of the reservation through its own cue lines instead.
        if (!this.#videoSubtitlesElem
            || !isStacked(primarySettings.position, secondarySettings.position)) return;

        const container = secondaryLayer.closest('.videoSubtitles');
        if (!container) return;

        const basePx = parseFloat(getComputedStyle(container).fontSize) || 0;
        const { secondaryReserve, primaryGap } = getStackGeometry(
            getLineOffset(primarySettings) * LINE_HEIGHT * basePx,
            getLineOffset(secondarySettings) * LINE_HEIGHT * basePx,
            LINE_HEIGHT * getTextScale(secondarySettings) * basePx
        );

        // Overwrites the helper's margins, so this has to run after setSubtitleAppearance.
        secondaryLayer.style.height = `${secondaryReserve}px`;

        const primaryLayer = this.#videoSubtitlesElem.parentNode;
        if (resolvePlacement(primarySettings.position).band === 'bottom') {
            primaryLayer.style.marginBottom = `${primaryGap}px`;
        } else {
            primaryLayer.style.marginTop = `${primaryGap}px`;
        }
    }

    #updateNativeSubtitleSettingsLayout() {
        const videoElement = this.#mediaElement;

        if (!this.#subtitleSettingsOpen) {
            for (const [ cue, layout ] of this.#subtitleSettingsCueLayouts) {
                try {
                    cue.position = layout.position;
                    cue.size = layout.size;
                    if (layout.positionAlign !== undefined) {
                        cue.positionAlign = layout.positionAlign;
                    }
                } catch (error) {
                    console.debug('[HtmlVideoPlayer] failed to restore native subtitle layout', error);
                }
            }
            this.#subtitleSettingsCueLayouts.clear();
            return;
        }

        const videoWidth = videoElement?.getBoundingClientRect().width;
        if (!videoWidth || !videoElement.textTracks) return;

        const availablePercent = Math.max(0, Math.min(100,
            ((videoWidth - this.#subtitleSettingsPanelWidth) / videoWidth) * 100));

        for (const track of Array.from(videoElement.textTracks)) {
            for (const cue of Array.from(track.cues || [])) {
                if (!this.#subtitleSettingsCueLayouts.has(cue)) {
                    this.#subtitleSettingsCueLayouts.set(cue, {
                        position: cue.position,
                        positionAlign: cue.positionAlign,
                        size: cue.size
                    });
                }

                try {
                    cue.positionAlign = 'center';
                    cue.position = availablePercent / 2;
                    cue.size = availablePercent;
                } catch (error) {
                    console.debug('[HtmlVideoPlayer] failed to adjust native subtitle layout', error);
                }
            }
        }
    }

    setSubtitleSettingsOpen(open, panelWidth = 0) {
        this.#subtitleSettingsOpen = open;
        this.#subtitleSettingsPanelWidth = panelWidth;

        this.#applySubtitleContainerInset(document.querySelector('.videoSubtitles'));
        this.#updateNativeSubtitleSettingsLayout();
    }

    /**
     * Hold the subtitle container clear of the settings panel.
     *
     * Set here rather than in CSS because the stylesheet would have to reach for
     * min()/max() to size the panel, which older TV browsers cannot parse - and a
     * var() carrying an unparseable value is invalid at computed-value time, taking
     * 'right' back to its initial 'auto' and collapsing the container to
     * shrink-to-fit rather than leaving it full width.
     *
     * @private
     */
    #applySubtitleContainerInset(container) {
        if (!container) return;

        container.style.right = this.#subtitleSettingsOpen && this.#subtitleSettingsPanelWidth ?
            `${this.#subtitleSettingsPanelWidth}px` :
            '';
    }

    /**
     * @private
     */
    getCueCss(appearance, selector) {
        return `${selector}::cue {
                ${appearance.text.map((s) => s.value !== undefined && s.value !== '' ? `${s.name}:${s.value}!important;` : '').join('')}
            }`;
    }

    /**
     * @private
     */
    setCueAppearance() {
        const css = this.getCueCss(
            subtitleAppearanceHelper.getStyles(userSettings.getSubtitleAppearanceSettings()),
            '.htmlvideoplayer');

        // Replacing a stylesheet invalidates style for the whole document, and this runs on
        // every step of the appearance sliders. Most of those steps - anything to do with
        // placement - do not change a cue's own styling at all.
        if (css === this.#cueCss) return;
        this.#cueCss = css;

        const elementId = `${this.id}-cuestyle`;

        let styleElem = document.querySelector(`#${elementId}`);
        if (!styleElem) {
            styleElem = document.createElement('style');
            styleElem.id = elementId;
            document.getElementsByTagName('head')[0].appendChild(styleElem);
        }

        styleElem.innerHTML = css;
    }

    /**
     * @private
     */
    async renderTracksEvents(videoElement, track, item, targetTextTrackIndex = PRIMARY_TEXT_TRACK_INDEX) {
        if (!itemHelper.isLocalItem(item) || track.IsExternal) {
            const format = (track.Codec || '').toLowerCase();
            if (ASS_SUBTITLE_CODECS.includes(format)) {
                this.renderSsaAss(videoElement, track, item);
                return;
            }
            if (format === 'pgssub') {
                this.renderPgs(videoElement, track, item, targetTextTrackIndex);
                return;
            }
            if (VOBSUB_SUBTITLE_CODECS.includes(format)) {
                this.renderVobSub(videoElement, track, item, targetTextTrackIndex);
                return;
            }

            if (this.isSecondaryTrack(targetTextTrackIndex) || useCustomSubtitles(userSettings)) {
                this.renderSubtitlesWithCustomElement(videoElement, track, item, targetTextTrackIndex);
                return;
            }
        }

        let trackElement = null;
        const updatingTrack = videoElement.textTracks && videoElement.textTracks.length > (this.isSecondaryTrack(targetTextTrackIndex) ? 1 : 0);
        if (updatingTrack) {
            trackElement = videoElement.textTracks[targetTextTrackIndex];
            // This throws an error in IE, but is fine in chrome
            // In IE it's not necessary anyway because changing the src seems to be enough
            try {
                trackElement.mode = 'showing';
                while (trackElement.cues.length) {
                    trackElement.removeCue(trackElement.cues[0]);
                }
            } catch (e) {
                console.error('error removing cue from textTrack', e);
            }

            trackElement.mode = 'disabled';
        } else {
            // There is a function addTextTrack but no function for removeTextTrack
            // Therefore we add ONE element and replace its cue data
            trackElement = videoElement.addTextTrack('subtitles', 'manualTrack', 'und');
        }

        // download the track json
        this.fetchSubtitles(track, item).then(data => {
            // Exit if the video element was destroyed while fetching subtitles
            if (!this.#mediaElement) return;

            console.debug(`downloaded ${data.TrackEvents.length} track events`);

            const isSecondary = this.isSecondaryTrack(targetTextTrackIndex);
            const subtitleAppearance = userSettings.getSubtitleAppearanceSettings(
                isSecondary ? SECONDARY_SUBTITLE_APPEARANCE_KEY : undefined);
            const placement = resolvePlacement(subtitleAppearance.position);
            const reserveLines = isSecondary ? 0 : this.#getSecondaryReserveLines();

            // add some cues to show the text
            // in safari, the cues need to be added before setting the track mode to showing
            for (const trackEvent of data.TrackEvents) {
                const TrackCue = window.VTTCue || window.TextTrackCue;
                const text = normalizeTrackEventText(trackEvent.Text, false);
                const cue = new TrackCue(trackEvent.StartPositionTicks / 10000000, trackEvent.EndPositionTicks / 10000000, text);

                if (cue.line === 'auto') {
                    cue.line = getNativeCueLine(text, placement, subtitleAppearance, reserveLines);
                }

                applyCueAlignment(cue, placement.align);

                trackElement.addCue(cue);
            }

            trackElement.mode = 'showing';

            if (!isSecondary) {
                this.#primaryNativeTrack = trackElement;
                this.#primaryNativeCueBasis = getNativeCueBasis(
                    placement, subtitleAppearance, reserveLines);
            }

            this.#updateNativeSubtitleSettingsLayout();
        });
    }

    /**
     * Lines of the band edge the secondary layer's slot occupies, expressed in lines of
     * *primary* text so it can be handed to a native cue.
     *
     * Zero unless a custom secondary is stacked under the primary, which is the only case
     * where the primary has to be lifted to make room for it.
     *
     * @private
     */
    #getSecondaryReserveLines() {
        if (!this.#videoSecondarySubtitlesElem) return 0;

        const primarySettings = userSettings.getSubtitleAppearanceSettings();
        const secondarySettings = userSettings.getSubtitleAppearanceSettings(
            SECONDARY_SUBTITLE_APPEARANCE_KEY);

        if (!isStacked(primarySettings.position, secondarySettings.position)) return 0;

        const slotLines = getLineOffset(secondarySettings) + RESERVED_SECONDARY_LINES;
        const scale = getTextScale(secondarySettings) / (getTextScale(primarySettings) || 1);

        return Math.ceil(slotLines * scale);
    }

    /**
     * Re-place a natively rendered primary above the secondary's reserved slot.
     *
     * A native cue's box cannot be measured or moved into a band, so the only lever is its
     * line number. Because the reservation is a fixed number of lines, this runs when the
     * settings change rather than as cues come and go - re-lining a full track is far too
     * much work to be doing several times a second on a TV.
     *
     * @private
     */
    #lineUpNativePrimaryCues() {
        const track = this.#primaryNativeTrack;
        if (!track) return;

        const settings = userSettings.getSubtitleAppearanceSettings();
        const placement = resolvePlacement(settings.position);
        const reserveLines = this.#getSecondaryReserveLines();

        const basis = getNativeCueBasis(placement, settings, reserveLines);
        if (basis === this.#primaryNativeCueBasis) return;
        this.#primaryNativeCueBasis = basis;

        try {
            for (const cue of track.cues || []) {
                cue.line = getNativeCueLine(cue.text, placement, settings, reserveLines);
            }
        } catch (error) {
            console.debug('[HtmlVideoPlayer] failed to re-line native cues', error);
        }
    }

    /**
     * @private
     */
    updateSubtitleText(timeMs) {
        const allTrackEvents = [this.#currentTrackEvents, this.#currentSecondaryTrackEvents];
        const subtitleTextElements = [this.#videoSubtitlesElem, this.#videoSecondarySubtitlesElem];
        const ticks = timeMs * 10000;

        for (let i = 0; i < allTrackEvents.length; i++) {
            const trackEvents = allTrackEvents[i];
            const subtitleTextElement = subtitleTextElements[i];

            if (trackEvents && subtitleTextElement) {
                // This runs on every timeupdate, so skip the sanitize and the DOM write
                // unless the cue actually changed - otherwise identical text is re-parsed
                // and re-laid out several times a second, for both layers.
                const text = findTrackEvent(trackEvents, ticks)?.Text || '';
                if (text === this.#renderedSubtitleText[i]) continue;
                this.#renderedSubtitleText[i] = text;

                if (text) {
                    subtitleTextElement.innerHTML = DOMPurify.sanitize(
                        normalizeTrackEventText(text, true));
                    subtitleTextElement.classList.remove('hide');
                } else {
                    subtitleTextElement.classList.add('hide');
                }
            }
        }
    }

    /**
     * @private
     */
    setCurrentTrackElement(streamIndex, targetTextTrackIndex) {
        console.debug(`setting new text track index to: ${streamIndex}`);

        const mediaStreamTextTracks = getMediaStreamTextTracks(this._currentPlayOptions.mediaSource);

        let track = streamIndex === -1 ? null : mediaStreamTextTracks.filter(function (t) {
            return t.Index === streamIndex;
        })[0];

        // This play method can only check if it is real direct play, and will mark Remux as Transcode as well
        const isDirectPlay = this._currentPlayOptions.playMethod === 'DirectPlay';
        const burnInWhenTranscoding = appSettings.alwaysBurnInSubtitleWhenTranscoding();

        let sessionPromise;
        if (!isDirectPlay && burnInWhenTranscoding) {
            const apiClient = ServerConnections.getApiClient(this._currentPlayOptions.item.ServerId);
            sessionPromise = apiClient.getSessions({
                deviceId: apiClient.deviceId()
            }).then(function (sessions) {
                return sessions[0] || {};
            }, function () {
                return Promise.resolve({});
            });
        } else {
            sessionPromise = Promise.resolve({});
        }

        const player = this;

        sessionPromise.then((s) => {
            if (!s.TranscodingInfo || s.TranscodingInfo.IsVideoDirect) {
                // restore recorded delivery method if any
                mediaStreamTextTracks.forEach((t) => {
                    t.DeliveryMethod = t.realDeliveryMethod ?? t.DeliveryMethod;
                });
                player.setTrackForDisplay(player.#mediaElement, track, targetTextTrackIndex);
                if (enableNativeTrackSupport(player._currentPlayOptions?.mediaSource, track)) {
                    if (streamIndex !== -1) {
                        player.setCueAppearance();
                    }
                } else {
                    // null these out to disable the player's native display (handled below)
                    streamIndex = -1;
                    track = null;
                }
            } else {
                // record the original delivery method and set all delivery method to encode
                // this is needed for subtitle track switching to properly reload the video stream
                mediaStreamTextTracks.forEach((t) => {
                    t.realDeliveryMethod = t.DeliveryMethod;
                    t.DeliveryMethod = 'Encode';
                });
                // unset stream when switching to transcode
                player.setTrackForDisplay(player.#mediaElement, null, -1);
            }
        });
    }

    /**
     * @private
     */
    createMediaElement(options) {
        const dlg = document.querySelector('.videoPlayerContainer');

        if (!dlg) {
            return import('./style.scss').then(() => {
                if (options.fullscreen) loading.show();

                const playerDlg = document.createElement('div');
                playerDlg.setAttribute('dir', 'ltr');
                playerDlg.classList.add('videoPlayerContainer');
                if (options.fullscreen) {
                    playerDlg.classList.add('videoPlayerContainer-onTop');
                }

                let html = '';
                const cssClass = 'htmlvideoplayer';

                // Can't autoplay in these browsers so we need to use the full controls, at least until playback starts
                if (!appHost.supports(AppFeature.HtmlVideoAutoplay)) {
                    html += '<video class="' + cssClass + '" preload="metadata" autoplay="autoplay" controls="controls" webkit-playsinline playsinline>';
                } else if (browser.web0s) {
                    // in webOS, setting preload auto allows resuming videos
                    html += '<video class="' + cssClass + '" preload="auto" autoplay="autoplay" webkit-playsinline playsinline>';
                } else {
                    // Chrome 35 won't play with preload none
                    html += '<video class="' + cssClass + '" preload="metadata" autoplay="autoplay" webkit-playsinline playsinline>';
                }

                html += '</video>';

                playerDlg.innerHTML = html;
                const videoElement = playerDlg.querySelector('video');

                // TODO: Move volume control to PlaybackManager. Player should just be a wrapper that translates commands into API calls.
                if (!appHost.supports(AppFeature.PhysicalVolumeControl)) {
                    videoElement.volume = getSavedVolume();
                }

                videoElement.addEventListener('timeupdate', this.onTimeUpdate);
                videoElement.addEventListener('ended', this.onEnded);
                videoElement.addEventListener('volumechange', this.onVolumeChange);
                videoElement.addEventListener('pause', this.onPause);
                videoElement.addEventListener('loadedmetadata', this.applyInitialAudioTrack);
                videoElement.addEventListener('canplay', this.applyInitialAudioTrack);
                videoElement.audioTracks?.addEventListener?.('addtrack', this.applyInitialAudioTrack);
                videoElement.addEventListener('playing', this.onPlaying);
                videoElement.addEventListener('play', this.onPlay);
                videoElement.addEventListener('click', this.onClick);
                videoElement.addEventListener('dblclick', this.onDblClick);
                videoElement.addEventListener('waiting', this.onWaiting);
                videoElement.addEventListener('canplay', this.onCanPlay);
                if (options.backdropUrl) {
                    videoElement.poster = options.backdropUrl;
                }

                document.body.insertBefore(playerDlg, document.body.firstChild);
                this.#videoDialog = playerDlg;
                this.#mediaElement = videoElement;

                delete this.forcedFullscreen;

                if (options.fullscreen) {
                    // At this point, we must hide the scrollbar placeholder, so it's not being displayed while the item is being loaded
                    document.body.classList.add('hide-scroll');

                    // Enter fullscreen in the webOS browser to hide the top bar
                    if (!window.NativeShell && browser.web0s && Screenfull.isEnabled) {
                        Screenfull.request().then(() => {
                            this.forcedFullscreen = true;
                        });
                        return videoElement;
                    }

                    // don't animate on smart tv's, too slow
                    if (!browser.slow && browser.supportsCssAnimation()) {
                        return zoomIn(playerDlg).then(function () {
                            return videoElement;
                        });
                    }
                }

                return videoElement;
            });
        } else {
            if (options.fullscreen) {
                // we need to hide scrollbar when starting playback from page with animated background
                document.body.classList.add('hide-scroll');

                // Enter fullscreen in the webOS browser to hide the top bar
                if (!this.forcedFullscreen && !window.NativeShell && browser.web0s && Screenfull.isEnabled) {
                    Screenfull.request().then(() => {
                        this.forcedFullscreen = true;
                    });
                }
            }

            const videoElement = dlg.querySelector('video');
            if (options.backdropUrl) {
                // update backdrop image
                videoElement.poster = options.backdropUrl;
            }

            return Promise.resolve(videoElement);
        }
    }

    /**
     * @private
     */
    canPlayMediaType(mediaType) {
        return (mediaType || '').toLowerCase() === 'video';
    }

    /**
     * @private
     */
    supportsPlayMethod(playMethod, item) {
        if (appHost.supportsPlayMethod) {
            return appHost.supportsPlayMethod(playMethod, item);
        }

        return true;
    }

    /**
     * @private
     */
    getDeviceProfile(item, options) {
        return HtmlVideoPlayer.getDeviceProfileInternal(item, options).then((profile) => {
            this.#lastProfile = profile;
            return profile;
        });
    }

    /**
     * @private
     */
    static getDeviceProfileInternal(item, options) {
        if (appHost.getDeviceProfile) {
            return appHost.getDeviceProfile(item, options);
        }

        return getDefaultProfile();
    }

    /**
     * @private
     */
    static getSupportedFeatures() {
        const list = [];

        const video = document.createElement('video');
        if (
            // Check non-standard Safari PiP support
            typeof video.webkitSupportsPresentationMode === 'function' && video.webkitSupportsPresentationMode('picture-in-picture') && typeof video.webkitSetPresentationMode === 'function'
            // Check standard PiP support
            || document.pictureInPictureEnabled
        ) {
            list.push('PictureInPicture');
        }

        if (browser.safari || browser.iOS || browser.iPad) {
            list.push('AirPlay');
        }

        if (typeof video.playbackRate === 'number') {
            list.push('PlaybackRate');
        }

        list.push('SetBrightness');
        list.push('SetAspectRatio');
        list.push('SecondarySubtitles');

        return list;
    }

    supports(feature) {
        if (!this.#supportedFeatures) {
            this.#supportedFeatures = HtmlVideoPlayer.getSupportedFeatures();
        }

        return this.#supportedFeatures.includes(feature);
    }

    // Save this for when playback stops, because querying the time at that point might return 0
    currentTime(val) {
        const mediaElement = this.#mediaElement;
        if (mediaElement) {
            if (val != null) {
                const to = reachable(mediaElement, val / 1000);
                this.#seek = { left: this.#seek ? [...this.#seek.left, this.#seek.to] : [this.#reportedTime ?? mediaElement.currentTime], to };
                this.#currentTime = to;
                mediaElement.currentTime = to;
                return;
            }

            const currentTime = this.#currentTime;
            // The start is a position too, once sought to.
            if (currentTime || this.#seek) {
                return currentTime * 1000;
            }

            return (mediaElement.currentTime || 0) * 1000;
        }
    }

    duration() {
        const mediaElement = this.#mediaElement;
        if (mediaElement) {
            const duration = mediaElement.duration;
            if (isValidDuration(duration)) {
                return duration * 1000;
            }
        }

        return null;
    }

    canSetAudioStreamIndex() {
        const video = this.#mediaElement;
        if (video) {
            return canPlaySecondaryAudio(video);
        }

        return false;
    }

    static onPictureInPictureError(err) {
        console.error(`Picture in picture error: ${err}`);
    }

    setPictureInPictureEnabled(isEnabled) {
        const video = this.#mediaElement;

        if (document.pictureInPictureEnabled) {
            if (video) {
                if (isEnabled) {
                    video.requestPictureInPicture().catch(HtmlVideoPlayer.onPictureInPictureError);
                } else {
                    document.exitPictureInPicture().catch(HtmlVideoPlayer.onPictureInPictureError);
                }
            }
        } else if (video?.webkitSupportsPresentationMode && typeof video.webkitSetPresentationMode === 'function') {
            video.webkitSetPresentationMode(isEnabled ? 'picture-in-picture' : 'inline');
        }
    }

    isPictureInPictureEnabled() {
        if (document.pictureInPictureEnabled) {
            return !!document.pictureInPictureElement;
        } else if (window.Windows) {
            return this.isPip || false;
        } else {
            const video = this.#mediaElement;
            if (video) {
                return video.webkitPresentationMode === 'picture-in-picture';
            }
        }

        return false;
    }

    isAirPlayEnabled() {
        if (document.AirPlayEnabled) {
            return !!document.AirplayElement;
        }

        return false;
    }

    setAirPlayEnabled(isEnabled) {
        const video = this.#mediaElement;

        if (document.AirPlayEnabled) {
            if (video) {
                if (isEnabled) {
                    video.requestAirPlay().catch(function(err) {
                        console.error('Error requesting AirPlay', err);
                    });
                } else {
                    document.exitAirPLay().catch(function(err) {
                        console.error('Error exiting AirPlay', err);
                    });
                }
            }
        } else {
            video.webkitShowPlaybackTargetPicker();
        }
    }

    setBrightness(val) {
        const elem = this.#mediaElement;

        if (elem) {
            val = Math.max(0, val);
            val = Math.min(100, val);

            let rawValue = val;
            rawValue = Math.max(20, rawValue);

            const cssValue = rawValue >= 100 ? 'none' : (rawValue / 100);
            elem.style['-webkit-filter'] = `brightness(${cssValue})`;
            elem.style.filter = `brightness(${cssValue})`;
            elem.brightnessValue = val;
            Events.trigger(this, 'brightnesschange');
        }
    }

    getBrightness() {
        const elem = this.#mediaElement;
        if (elem) {
            const val = elem.brightnessValue;
            return val == null ? 100 : val;
        }
    }

    seekable() {
        const mediaElement = this.#mediaElement;
        if (mediaElement) {
            const seekable = mediaElement.seekable;
            if (seekable?.length) {
                let start = seekable.start(0);
                let end = seekable.end(0);

                if (!isValidDuration(start)) {
                    start = 0;
                }
                if (!isValidDuration(end)) {
                    end = 0;
                }

                return (end - start) > 0;
            }

            return false;
        }
    }

    pause() {
        const mediaElement = this.#mediaElement;
        if (mediaElement) {
            mediaElement.pause();
        }
    }

    // This is a retry after error
    resume() {
        this.unpause();
    }

    unpause() {
        const mediaElement = this.#mediaElement;
        if (mediaElement) {
            mediaElement.play();
        }
    }

    paused() {
        const mediaElement = this.#mediaElement;
        if (mediaElement) {
            return mediaElement.paused;
        }

        return false;
    }

    setPlaybackRate(value) {
        const mediaElement = this.#mediaElement;
        if (mediaElement) {
            mediaElement.playbackRate = value;
        }
    }

    getPlaybackRate() {
        const mediaElement = this.#mediaElement;
        if (mediaElement) {
            return mediaElement.playbackRate;
        }
        return null;
    }

    getSupportedPlaybackRates() {
        return [{
            name: '0.5x',
            id: 0.5
        }, {
            name: '0.75x',
            id: 0.75
        }, {
            name: '1x',
            id: 1.0
        }, {
            name: '1.25x',
            id: 1.25
        }, {
            name: '1.5x',
            id: 1.5
        }, {
            name: '1.75x',
            id: 1.75
        }, {
            name: '2x',
            id: 2.0
        }, {
            name: '2.5x',
            id: 2.5
        }, {
            name: '3x',
            id: 3.0
        }, {
            name: '3.5x',
            id: 3.5
        }, {
            name: '4.0x',
            id: 4.0
        }];
    }

    setVolume(val) {
        const mediaElement = this.#mediaElement;
        if (mediaElement) {
            mediaElement.volume = Math.pow(val / 100, 3);
        }
    }

    getVolume() {
        const mediaElement = this.#mediaElement;
        if (mediaElement) {
            return Math.min(Math.round(Math.pow(mediaElement.volume, 1 / 3) * 100), 100);
        }
    }

    volumeUp() {
        this.setVolume(Math.min(this.getVolume() + 2, 100));
    }

    volumeDown() {
        this.setVolume(Math.max(this.getVolume() - 2, 0));
    }

    setMute(mute) {
        const mediaElement = this.#mediaElement;
        if (mediaElement) {
            mediaElement.muted = mute;
        }
    }

    isMuted() {
        const mediaElement = this.#mediaElement;
        if (mediaElement) {
            return mediaElement.muted;
        }
        return false;
    }

    #applyAspectRatio(val = this.getAspectRatio()) {
        const mediaElement = this.#mediaElement;
        if (mediaElement) {
            if (val === 'auto') {
                mediaElement.style.removeProperty('object-fit');
            } else {
                mediaElement.style['object-fit'] = val;
            }
        }

        if (this.#currentBitmapSubRenderer) {
            this.#currentBitmapSubRenderer.updateCanvasSize?.();
        }
    }

    setAspectRatio(val) {
        appSettings.aspectRatio(val);
        this.#applyAspectRatio(val);
    }

    getAspectRatio() {
        return appSettings.aspectRatio() || 'auto';
    }

    getSupportedAspectRatios() {
        return [{
            name: globalize.translate('Auto'),
            id: 'auto'
        }, {
            name: globalize.translate('AspectRatioCover'),
            id: 'cover'
        }, {
            name: globalize.translate('AspectRatioFill'),
            id: 'fill'
        }];
    }

    togglePictureInPicture() {
        return this.setPictureInPictureEnabled(!this.isPictureInPictureEnabled());
    }

    toggleAirPlay() {
        return this.setAirPlayEnabled(!this.isAirPlayEnabled());
    }

    getBufferedRanges() {
        const mediaElement = this.#mediaElement;
        if (mediaElement) {
            return getBufferedRanges(this, mediaElement);
        }

        return [];
    }

    getStats() {
        const mediaElement = this.#mediaElement;
        const playOptions = this._currentPlayOptions || [];

        const categories = [];

        if (!mediaElement) {
            return Promise.resolve({
                categories: categories
            });
        }

        const mediaCategory = {
            stats: [],
            type: 'media'
        };
        categories.push(mediaCategory);

        const mediaInfos = [];
        mediaInfos.push(this._hlsPlayer ? 'HLS' : 'Video');
        if (playOptions.url) {
            //  create an anchor element (note: no need to append this element to the document)
            let link = document.createElement('a');
            //  set href to any path
            link.setAttribute('href', playOptions.url);
            const protocol = (link.protocol || '').replace(':', '');

            if (protocol) {
                mediaInfos.push(`(${protocol})`);
            }

            link = null;
        }
        if (mediaInfos.length) {
            mediaCategory.stats.push({
                label: globalize.translate('LabelStreamType'),
                value: mediaInfos.join('  ')
            });
        }

        const videoCategory = {
            stats: [],
            type: 'video'
        };
        categories.push(videoCategory);

        const devicePixelRatio = window.devicePixelRatio || 1;
        const rect = mediaElement.getBoundingClientRect ? mediaElement.getBoundingClientRect() : {};
        let height = Math.round(rect.height * devicePixelRatio);
        let width = Math.round(rect.width * devicePixelRatio);

        const viewInfos = [];
        // Don't show player dimensions on smart TVs because the app UI could be lower
        // resolution than the video and this causes users to think there is a problem
        if (width && height && !browser.tv) {
            viewInfos.push(`${width}x${height}`);
        }

        height = mediaElement.videoHeight;
        width = mediaElement.videoWidth;
        if (width && height) {
            viewInfos.push(`${width}x${height}`);
        }
        if (viewInfos.length) {
            videoCategory.stats.push({
                label: globalize.translate('LabelPlayerSizes'),
                value: viewInfos.join(' / ')
            });
        }

        if (mediaElement.getVideoPlaybackQuality) {
            videoCategory.stats.push({
                label: globalize.translate('LabelPlaybackQuality'),
                value: mediaElement.getVideoPlaybackQuality().droppedVideoFrames
            });
        }

        const audioCategory = {
            stats: [],
            type: 'audio'
        };
        categories.push(audioCategory);

        const sinkId = mediaElement.sinkId;
        if (sinkId) {
            audioCategory.stats.push({
                label: 'Sink Id:',
                value: sinkId
            });
        }

        return Promise.resolve({
            categories: categories
        });
    }
}

export default HtmlVideoPlayer;
