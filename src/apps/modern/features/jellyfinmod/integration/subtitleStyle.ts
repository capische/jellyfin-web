/* The subtitle style's values and its draft (ss.1, approved by the user 2026-12-15), and the second subtitle's tracks (ss.6, approved
   2026-12-18; guide subtitle-style.md). Shared by the Subtitles menu (design/SubtitleStyle.tsx) and the Subtitle Appearance panel
   (components/playback/playerSubtitleSettings.js). The values are upstream's subtitle appearance settings, stored on the device
   (userSettings), and the player draws them through its own updateSubtitleAppearance. */
import type { MediaStream } from '@jellyfin/sdk/lib/generated-client/models/media-stream';
import globalize from 'lib/globalize';
import { playbackManager } from 'components/playback/playbackmanager';
import { currentSettings as userSettings, SECONDARY_SUBTITLE_APPEARANCE_KEY } from 'scripts/settings/userSettings';

export type SubtitleProfile = 'primary' | 'secondary';
export type Appearance = Record<string, string | number | undefined>;
/** A value and its name: a translation key, or the name itself where upstream has none. */
export type Choice = [value: string, name: string];

export const SIZES: Choice[] = [['tiniest', 'Tiniest'], ['tinier', 'Tinier'], ['tiny', 'Tiny'], ['extrasmaller', 'ExtraSmaller'],
    ['smaller', 'Smaller'], ['small', 'Small'], ['belownormal', 'BelowNormal'], ['', 'Normal'], ['abovenormal', 'AboveNormal'],
    ['large', 'Large'], ['largeplus', 'LargePlus'], ['larger', 'Larger'], ['largerplus', 'LargerPlus'], ['extralarge', 'ExtraLarge']];
export const WEIGHTS: Choice[] = [['thinnest', 'Thinnest'], ['thinner', 'Thinner'], ['thin', 'Thin'], ['normal', 'Normal'], ['bold', 'Bold']];
export const FONTS: Choice[] = [['', 'Default'], ['typewriter', 'Typewriter'], ['print', 'Print'], ['console', 'Console'],
    ['cursive', 'Cursive'], ['casual', 'Casual'], ['smallcaps', 'SmallCaps']];
// Settings > Subtitles' TV colour list, Green at the caption standard's full #00ff00 (ss.3; upstream's #008000 is too dark on video).
export const COLOURS: Choice[] = [['#ffffff', 'SubtitleWhite'], ['#d3d3d3', 'SubtitleLightGray'], ['#808080', 'SubtitleGray'],
    ['#505050', 'SubtitleDarkGray'], ['#ffff00', 'SubtitleYellow'], ['#00ff00', 'SubtitleGreen'], ['#00ffff', 'SubtitleCyan'],
    ['#0000ff', 'SubtitleBlue'], ['#ff00ff', 'SubtitleMagenta'], ['#ff0000', 'SubtitleRed'], ['#000000', 'SubtitleBlack']];
// Upstream's textBackground takes any CSS colour; the panel offers black at the φ alphas (0, 38.2, 61.8 and 85.4 %).
export const BACKGROUNDS: Choice[] = [['transparent', 'None'], ['rgba(0, 0, 0, 0.382)', 'Light'], ['rgba(0, 0, 0, 0.618)', 'Medium'],
    ['rgba(0, 0, 0, 0.854)', 'Dark']];
export const SHADOWS: Choice[] = [['none', 'None'], ['raised', 'Raised'], ['depressed', 'Depressed'], ['uniform', 'Uniform'], ['', 'DropShadow']];
export const POSITIONS: Choice[] = [['top', 'PositionTop'], ['bottom', 'PositionBottom'], ['bottom-left', 'PositionBottomLeft'],
    ['bottom-right', 'PositionBottomRight']];

/** The Size and Color rows' steps (ss.3): seven main sizes with one between each pair (the user, 2026-12-30), so every other step
 * is a main one; Tiniest first, Normal in the middle and Extra Large last; the six caption colours (CEA-608's less Blue and Black). The full lists stay in the panel. */
export const QUICK_SIZES = ['tiniest', 'tinier', 'tiny', 'smaller', 'small', 'belownormal', '', 'abovenormal', 'large', 'largeplus', 'larger', 'largerplus',
    'extralarge'];
export const QUICK_COLOURS = ['#ffffff', '#ffff00', '#00ffff', '#00ff00', '#ff00ff', '#ff0000'];

const WORDS = new Set(['None', 'Light', 'Medium', 'Dark']);
const keyOf = (profile: SubtitleProfile) => profile === 'secondary' ? SECONDARY_SUBTITLE_APPEARANCE_KEY : undefined;

/** A choice's name: upstream's translation, or the mod's English word (Background has no upstream list). */
export const choiceName = (choices: Choice[], value: unknown, fallback?: string) => {
    const found = choices.find(choice => choice[0] === (value ?? ''));
    if (!found) return fallback ?? String(value ?? '');
    return WORDS.has(found[1]) && choices === BACKGROUNDS ? found[1] : globalize.translate(found[1]);
};

/** Missing values read as what the player draws for them. */
export const readAppearance = (profile: SubtitleProfile = 'primary'): Appearance => {
    const settings = userSettings.getSubtitleAppearanceSettings(keyOf(profile)) as Appearance;
    return { ...settings, textSize: settings.textSize ?? '', textColor: settings.textColor || '#ffffff',
        textWeight: settings.textWeight || 'normal', textBackground: settings.textBackground || 'transparent' };
};

const redraw = () => (playbackManager.getCurrentPlayer() as { updateSubtitleAppearance?: () => void } | null)?.updateSubtitleAppearance?.();

/** Stores the values (a preview of the same profile ends) and draws them. */
export const writeAppearance = (settings: Appearance, profile: SubtitleProfile = 'primary') => {
    userSettings.previewSubtitleAppearance(null, keyOf(profile));
    userSettings.setSubtitleAppearanceSettings(settings, keyOf(profile));
    redraw();
};

/** Draws the values without storing them, or (null) the stored ones again (ss.7). */
const showPreview = (settings: Appearance | null, profile: SubtitleProfile) => {
    userSettings.previewSubtitleAppearance(settings, keyOf(profile));
    redraw();
};

/** The menu commits every step (ss.7). The panel previews on focus, commits on OK and reverts on Back: one value at a time differs from the committed set,
 * so moving to another row previews only that row's value. Pointer hover never previews (the caller asks only for remote focus). A preview
 * is only drawn, never stored, so an app closed before OK keeps the value that was kept (Codex Astra review of the web, P2 11; ss.7). */
export const createDraft = (profile: SubtitleProfile = 'primary') => {
    let committed = readAppearance(profile);
    let dirty = false;
    return {
        get: () => committed,
        preview(key: string, value: string | number) {
            dirty = true;
            showPreview({ ...committed, [key]: value }, profile);
        },
        commit(key: string, value: string | number) {
            committed = { ...committed, [key]: value };
            dirty = false;
            writeAppearance(committed, profile);
        },
        revert() {
            if (!dirty) return;
            dirty = false;
            showPreview(null, profile);
        },
        /** Reset to Defaults: the profile's saved values go, as upstream's Reset did. */
        reset() {
            dirty = false;
            writeAppearance({}, profile);
            committed = readAppearance(profile);
        }
    };
};

export type SubtitleDraft = ReturnType<typeof createDraft>;

/** The second subtitle's list, or nothing when no pair is possible: the player cannot draw one, the first subtitle is Off or cannot
 * pair (an image, ASS or burned-in track), or there is no other text track. */
export const secondSubtitles = () => {
    const player = playbackManager.getCurrentPlayer();
    if (!player || !playbackManager.playerHasSecondarySubtitleSupport(player)) return;
    const first = playbackManager.getSubtitleStreamIndex(player);
    if (!playbackManager.trackHasSecondarySubtitleSupport(playbackManager.getSubtitleStream(player, first), player)) return;
    const tracks: MediaStream[] = playbackManager.secondarySubtitleTracks(player).filter((track: MediaStream) => track.Index !== first);
    if (!tracks.length) return;
    const current = playbackManager.getSecondarySubtitleStreamIndex(player) ?? -1;
    return {
        on: current !== -1,
        items: [{ Index: -1, DisplayTitle: globalize.translate('Off') }, ...tracks].map(track => ({
            id: String(track.Index), name: track.DisplayTitle ?? '', selected: track.Index === current
        })),
        pick: (id: string | null) => {
            if (id !== null && Number(id) !== current) playbackManager.setSecondarySubtitleStreamIndex(Number(id), player);
        }
    };
};

// The last input, for the preview: a key previews, a pointer's hover does not. Not `ds-pointer` (design/Root.tsx), which the player
// keeps after a click until Tab, so one Magic Remote click would end the D-pad preview for the rest of the session.
let lastInput: 'key' | 'pointer' = 'key';
if (typeof document !== 'undefined') {
    const set = (input: typeof lastInput) => () => {
        lastInput = input;
    };
    document.addEventListener('keydown', set('key'), true);
    document.addEventListener('pointerdown', set('pointer'), true);
    document.addEventListener('pointermove', set('pointer'), true);
}

/** Focus that came from a remote's or keyboard's key, not a pointer. */
export const isRemoteFocus = () => lastInput === 'key';
