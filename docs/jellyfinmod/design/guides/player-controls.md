# Player controls

**Status — design approved by the user 2026-12-05 ("approved, trim the dash"; decisions in the workspace's
`reviews/player-controls/DECISIONS.md`, mockup `reviews/player-controls/mockup/index.html`); gate 1 (the iPhone held upright and
the key / remote skip feedback) approved 2026-12-07; gate 2 (every other layout) built, not accepted (pc.2).** The tabbed Audio /
Subtitles / Quality sheet and the chapters strip are not built yet (today's sheets stay behind the buttons). **TV Audio and
Subtitles discs (pb.1): approved by the user 2026-12-13 (workspace `reviews/tv-response/player-tracks`, the discs with idea A,
⋯ More, labels always under the discs, More last); built, not accepted, gate 1.** **Skip after a cancelled countdown (skp.1):
approved 2026-12-13 (`reviews/player-skip`, Decisions); built, not accepted, gate 1.** **TV remote fixes (pr.1–5, the user
2026-12-15): the wheel shows the controls, OK with them hidden plays or pauses and then shows them, the Play/Pause slot keeps
one width, the clock is back top right, the wheel turns the volume and shows its level (design C); built, not accepted, gate
1.** **Segment marks (sm.1): approved by the user 2026-12-18 (workspace `reviews/progress-segments/round7.html`, view `f`);
built, not accepted, gate 1, TV and computer only.** **Lighter marks on the TV (sm.2) and Skip with the controls (pr.10), the user
2026-12-19 on the G2: built, not accepted, gate 1.**

Three families. **Touch** — iPhone and iPad in the iOS skin, Android phones and tablets in the Android skin, either way up,
keyed on the platform (`browser.iOS`, `browser.android`), not the width: a tablet held sideways is wider than the computer's
900 px. **Computer** — the two glass pills, refined. **TV** — option (b), Netflix / YouTube on TV. Base unit B per surface:
phone 17.4 px, tablet and computer 18 px, TV 24.2 px (`--jfmod-s0`); every value is a φ step of it (`sN` = B·φᴺ, `sh` =
B·φ^-½, `sH` = B·φ^½). Named exceptions: the 44 pt iOS and 48 dp Android targets, the safe-area insets, the video's own
aspect ratio, 1 px chapter marks, the computer's 56 px pills and 44.6 px buttons, the TV's 60 px discs, the countdown and Skip
geometry of their guides.

## Touch

The iPhone held upright is gate 1's drawing below; the other touch layouts differ only where listed after it.

- **Dim and fades** — a flat 23.6 % (φ⁻³) black over the picture; a top fade 61.8 % → 0 over s4; a bottom fade from 0 at s4
  above the bottom block to 85.4 % at the edge (38.2 % and 14.6 % at the ramp's φ points). They go with the controls.
- **No header, no title** (the user, 2026-12-05). The top row: **Close** at the left, **Picture in Picture** and **AirPlay**
  at the right; [card-glass](card-glass.md) discs s2 with sH glyphs, s-2 below the top inset on the s0 gutters, s-1 apart.
  SyncPlay and Cast are not drawn here. Close goes back, as upstream's Back.
- **Transport** on the picture's centre: Play/Pause a white disc s3 (white 85.4 % playing, full white paused, the glyph nudged
  to the optical centre) with an s2 `#101010` glyph; **skip back** and **skip forward** s1 either side of it, s2 glyphs in
  s3 targets (the user 2026-12-06, "bigger"; their centres s3 + s1 from the picture's centre, where the double-tap feedback
  sits). A tap gives the double tap's feedback below. The glyphs carry the user's own lengths (*Settings › Playback*, `skipBackLength` / `skipForwardLength`).
  The length is Inter Bold, named (a button's `inherit` is the system font on iOS), its ink centred on the ring's centre.
- **Bottom block**, s-1 above the bottom inset, gutter to gutter:
  - the **bar**: s-3 at rest, no thumb, white 30 % track, primary fill, chapters as 1 px white 61.8 % marks, in a 44 pt hit
    area;
  - the **times**: elapsed at the left, remaining (`-17:14`, upstream's sign) at the right, sh 600 white 85.4 %;
  - the **tools row** at the right, s-2 apart, the last glyph on the gutter: **Next Episode** (when there is one), **Audio &
    Subtitles** (the speech bubble: one of them opens its list, both ask which), **More** (⋯). More starts with
    **Previous Episode** when the queue has one (decision A). sH glyphs in 44 pt targets.
- **Seeking** (the thumb dragged): the bar grows to s-2 with an s0 white thumb; the transport, the top row and the tools fade;
  the times follow the thumb; the preview shows the time at s0 600, s0 above the bar, over the thumb and stopped at the bar's
  ends, with the trickplay still above it (s-2 corners) when the server has one.
- **Double tap** on the left or right half seeks back or forward by the user's length; a single tap still shows or hides the
  controls (it waits 0.3 s for a second tap). While the feedback shows, each further single tap on that half seeks again
  (YouTube's). Feedback, the same for a skip button, centred on that side's skip button, with **no backing disc** (Fable's
  decision, 2026-12-07, after the user saw "grey-ish then bigger lighter"): the s2 skip glyph takes the button's place in the
  same frame, the **running total** fades in under it in 0.146 s at sh 600 with a dark text shadow (`−10 s`, `−20 s`, … while
  the taps keep coming on one side; the user 2026-12-06), a white 14.6 % s4 circle fades in over 0.090 s and out by
  0.382 s, at one size (it grew from s3 at first, which read as two circles; the user 2026-12-07), and per tap the arrow swings 60° the way it skips and back in 0.382 s; the number stays still (it grew by φ⁻² at
  first, which read as a wobble; the user 2026-12-07). 0.8 s after the last tap the button is back in the same frame and the total fades in 0.236 s. The controls stay as
  they were. Reduced motion drops the ripple and the swing; the total's fade stays. The player draws no system tap
  highlight (`-webkit-tap-highlight-color: transparent`): Safari's grey on a plain button showed as a second, darker circle.
- **Keys and the remote** (every layout but the iPhone's taps; approved 2026-12-07): when upstream seeks by the user's length
  (← → J L on a computer or tablet, the remote's ⏪ ⏩ on a TV), the same feedback shows over the middle of the half it skips
  towards (centred at 25 % and 75 % of the width, vertically centred, s4 at that layout's B), with the same running total and
  timing. On a TV, ← → with the controls hidden move the seek bar, which shows its own time: no feedback there.
- **Countdown and Skip** — the [auto-skip countdown](autoskip-countdown.md) and the [Skip button](skip-button.md) sit s-1
  above the bottom block, the countdown gutter to gutter, Skip's right edge on the gutter.

### The other touch layouts (gate 2)

- **Held sideways (iPhone, iPad)**: the title shows in the top row, one line s0 600, s-2 after Close, ending in "…"; held
  upright an iPhone or iPad has none (the user, 2026-12-05).
- **A phone held sideways** (iOS and Android; approved 2026-12-07, built, not accepted; mockup
  `reviews/phone-landscape-home/mockup/player.html`): the times and the tools share one line under the bar — on iOS elapsed at
  the left, −remaining, then the tools s-1 after it (Next Episode when there is one, Audio & Subtitles, More), as the Android
  phone already does. The transport (and the skip feedback on its skip buttons) is centred in the band between the top row's
  foot and the top of the bar's 44 pt / 48 dp hit area, not on the picture's centre, so a short screen (Safari with tabs,
  932 × 300) keeps Play clear of both; sizes as approved. Upright is unchanged.
- **Android skin**: the top row is **Back**, the **title** (one line s0 600) over its **facts** (sh, white 85.4 %, s-4 under
  it), **Cast** (the cast picker, `playerSelectionMenu`) and **Picture in Picture**: bare sH glyphs in 48 dp targets, s-2
  apart. The bar shows an s-1 white thumb at rest (s0 seeking). The times read **elapsed / total** (`6:49 / 24:03`, the slash
  white 61.8 %, s-3 either side). On a phone the times and the tools share one line, s-1 apart, the tools at the right:
  **Next Episode**, **Subtitles**, **Audio**, **Settings** (gear), **Full Screen**; they wrap to a second line s-2 below if
  they cannot fit at 48 dp. Settings starts with **Previous Episode** when the queue has one (decision A).
- **The title's cut** (touch and TV): one line ending in "…" at a whole word, without a dangling separator — "Peep Show -
  S1:E1…", not "Peep Show - S1:E1 - Wa…" or "… S1:E1 -…" (the user, 2026-12-05: "trim the dash"). Measured in
  `playerTouch.ts`, again when the controls show and when the window turns.
- **Tablets** (iPad, Android tablet; B 18, gutters s1): the times line under the bar (each skin's own), then **Previous
  Episode · Next Episode** at the bottom left — s2 boxes s-2 apart, the first glyph on the gutter, the platform target as the
  hit area — and the skin's tools at the right; Previous Episode is not in More / Settings there. The transport, top row,
  fades, seeking and double tap are the phone's at the tablet's B.
- **Countdown and Skip**: s-1 above the bottom block; on a phone held upright the countdown spans the gutters, held sideways
  and on a tablet it is content-width at the right gutter, clear of the centre transport.
- **The skip feedback** sits on that side's skip button on every touch layout, as on the iPhone.
- Upstream's own Rewind / Fast Forward give way to the skip pair everywhere on touch; the header (Back, SyncPlay, Cast) is
  not drawn there (SyncPlay is not reachable from the touch player).

## Computer

The two glass pills stay (transport left, secondary right, existing order). Gutters s2, bottom inset s1. The title **s1** 600
on one line with "…", its facts **sh** white 85.4 % s-3 under it; the timeline s-1 under them, its times **sh 600** white
85.4 %; the pills s0 below. The bar is **s-3** with an **sh** thumb; seeking (the thumb dragged or moved by keys) it grows to
**s-2** with an **s0** thumb. The bottom block's own box carries the fade: nothing → **61.8 % at the title's top** over s4
(38.2 % and 14.6 % at the ramp's φ points) → 85.4 % at the edge, so the title never sits on the clear start (the desk lamp
at 6:49 of Peep Show S1E1). No full-picture dim. The countdown keeps its height (bottom 9.618 em) with its right edge on the s2 gutter, as the pills'.

## Segment marks (TV and computer, sm.1)

On a title with segments or chapters the bar itself shows its intro, recap and credits, from Jellyfin's media segments (only
the types the user has not set to do nothing). A title with neither keeps the bar, the thumb and the bubble above and below
exactly as they are. The touch player keeps its bar.

- **A segment** is a lighter stretch of the bar, over the 30 % white track where it is still to play and over the bar's own fill
  where it is played, so it follows the theme. The TV is one step lighter (sm.2, the user 2026-12-19: "on tv it's barely visible"):

  | Layout | Still to play | Contrast with the track | Played | Contrast with the fill |
  | --- | --- | --- | --- | --- |
  | Computer | white 11.7 %, 38.2 % (φ⁻²) in all | 1.38 (1.16) | white 20.9 %, `#35b7e3` | 1.23 |
  | TV | white 45.4 %, 61.8 % (φ⁻¹) in all | 3.16 (2.24) | white 38.2 % (φ⁻²), `#61c7e9` | 1.48 |

  The track is see-through, so its contrast follows the picture behind: the first figure is over black, the one in brackets is read
  off the player over a dark grey frame (track `#6f6e6e`). Before sm.2 the TV had the computer's values. No edge, no name at rest, no amber, no size of its own.
- **Height** — TV s-3 at rest (5.7 px), s-2 with the rail focused (9.2 px), **s-1 only while scrubbing** (15 px), each at once.
  Computer s-3 (4.25 px) → **s-1** while scrubbing (11.1 px), over 0.236 s, centred on the thumb.
- **Chapter marks** — over the fill. TV: 1 px, the bar's full height at all three sizes, white 61.8 %, black 61.8 % inside a
  segment. Computer: upstream's 2 × 12 px. None in the first second (the bar's own start).
- **Scrubbing** — the bubble has no box: the time s0 600, its foot s0 above the bar's centre, and over it, 2 px apart, the name
  of the segment under the thumb at sh 600 white 85.4 %. Outside a segment the time is alone. The name is the player's own
  (`segmentLabel`): Intro, Recap or Previously On, Credits, and **Credits · Next Episode** when the credits run to the end and
  an episode follows. Stopped at the bar's ends; a trickplay still stays above both. The title (with the computer's facts)
  steps aside and its box stays, so the bar does not move. No chapter name while scrubbing; the computer's resting pointer
  still shows upstream's bubble with it.
- **Cost** — two gradients painted once per title and one custom property per scrub step that changes the name; no blur, no
  per-frame script, no height transition on the TV.

## TV — option (b)

No pills and no top row (the header is not drawn; Back is the remote's). The **clock** shows top right with the controls
(pr.4, the user 2026-12-15: "bring it back", as the older player's header had it): upstream's own time format, s0 600 white
85.4 %, its right edge on the s2 gutter and its top s1 below the edge, a dark 61.8 % shadow s-1 wide (the TV has no top fade),
fading with the controls. From the bottom, s1 above the edge on s2 gutters:
**five actions** s1 apart — **Play/Pause** (a white 85.4 % disc, `#101010` glyph), **Audio** (the `audio` speaker glyph),
**Subtitles** (the `subs` captions glyph), **Next Episode** (only when there is one), **More** (the `moreH` ⋯ glyph;
upstream's settings menu, unchanged: Previous Episode first when the queue has one) — each a 60 px black 66 % disc with an s1
glyph and its **label** s0 600 white 85.4 % s-2 beneath, always shown. Play/Pause sits in a slot of one width, B·φ^2.5
(s2·φ^½, 80.6 px; "Pause" is 71.7 px), so nothing in the row moves when its label turns between *Play* and *Pause* (pr.3, the
user 2026-12-15); a longer word in another language ends in "…" (*Abspielen*, *Reproducir*, *Воспроизвести*). Audio and Subtitles are upstream's own buttons
(`.btnAudio`, `.btnSubtitles`, pb.1): OK opens that list alone (`menus.md`, unchanged) .382em above its stop, left edges
together, the ring on the current track; picking a track closes it; Back closes it and the ring returns to its disc. Upstream
hides Audio with one audio track and Subtitles with none; the row then closes up. Presses from Play: Audio list 2,
Subtitles list 3, Next Episode 4 (Right ×3, OK), More 4 on a movie and 5 on an episode; s0 above them **elapsed** and **−remaining** at sh 600, s-2 under the **rail**, which spans the gutters in an
s0 band (s-3 bar, s0 white thumb); s-1 above the rail the **title**, s1 600 on one line with "…" (the touch cut). Focus: the
primary s-3 ring round the disc (round the thumb on the rail, where the bar grows to s-2), no fill, no growth, at once; the
label turns white. Left / Right walk the actions and stop at the ends; Up reaches the rail, where Left / Right seek by
upstream's steps. The remote with the controls hidden (option (b), the user 2026-12-07): **OK** (the wheel press) plays or
pauses, then shows them with focus on Play/Pause (pr.2, the user 2026-12-15; until then it only showed them, playback
unchanged), so a second OK on that disc undoes it; **Left / Right** show them with focus on the rail
and seek by the skip length on that first press (upstream's rail step, committed after 1 s or at once by OK; no second seek);
**Up** shows them on the rail without seeking; so does the **wheel** (the Magic Remote's; pr.1, the user 2026-12-15: upstream turns
the volume with it and never shows the controls). Each notch also turns the player's own volume (the video element's, not playbackManager's, which does nothing on a TV that reports a physical volume control and answers 1; pr.6) by upstream's step of 2 (0–100; a
notch while muted unmutes first) and shows the **volume level**, design C (pr.5, chosen by the user 2026-12-15, "C"; workspace
`reviews/tv-response/player-volume`): one glass pill as wide as a disc (60 px), its right edge on the s2 gutter, centred on the
height; top to bottom, s0 padding and s0 apart, the number s0 600, the rail's track standing up s5 tall and s-2 wide (white 30 %,
primary fill from the bottom) and the speaker glyph s1 (Audio's from 50, the one-wave speaker below, the speaker alone at 0, and
**the crossed speaker when muted**, the user 2026-12-15, with the fill white 38.2 % and the number 61.8 %). It shows on a notch,
follows the player's `volumechange`, and fades over 0.236 s (φ⁻³ s) 2.618 s (φ² s) after the last notch. Upstream's own volume
overlay (loaded in a browser, not in the webOS app) is not drawn on the TV player. The wheel never seeks or
scrolls the page; over an open list (the mod's design dialogs too) or the subtitle appearance panel the wheel scrolls it and the volume stays as it is. The controls do not hide while one of the player's lists is open (Audio, Subtitles, More, the subtitle appearance lists; pr.7: they hid and left the list alone on screen); the idle timer starts again when it closes. OK on the rail toggles playback; Back cancels a countdown first, then hides the
controls, then leaves the player. OK while a countdown runs with the controls hidden cancels it (focus is on its ×). **Up with
the controls hidden inside a segment that is not counting down** (skp.1, pr.10) shows them, and Skip with them, with focus on
Skip, one press; Down from Skip goes to the rail, Up from the rail back to Skip (from an action, Up, Up). Skip takes no focus by itself, and loses it when the
controls hide, so OK with them hidden plays or pauses then (pr.2); while × or Skip has focus OK presses that button. The fade is the computer's (61.8 % at the title's top). The countdown and
Ask to Skip sit **s-1 above the title**, right edge on the gutter (option (b)'s named placement departure). webOS 6: no
`:has()`, flex `gap`, `inset`, `:focus-visible` or `min()`/`max()` in `playerTv.scss`.

## Code

`integration/playerTouch.ts` — `paintTouchControls`: the touch classes (`plat-touch`, `plat-ios` / `plat-android`), the
injected skip pair, top row (Close / Back, the title block, Cast; upstream's PiP and AirPlay moved into it), Audio &
Subtitles (iPhone and iPad), the gestures, the seeking class and touch times on every layout, the TV's labels (`paintTv`) and
its hidden-OK, hidden-Up and wheel rules, its clock and its volume level; `paintFittedTitle` for the
title's cut; `previousEpisodeItems` / `choosePreviousEpisode` for a phone's More / Settings and the TV's More.
`integration/playerTouch.scss` (everything under `.page.jfds.jfmod-dsPlayer.plat-touch`), `integration/playerTv.scss` (under
`.layout-tv`), the computer's values in `design/_runtime.scss` (`.page.jfds.jfmod-dsPlayer`), called from
`integration/playerDesign.ts`; the More adapter in `components/playback/playersettingsmenu.js` (PHASE7 §3.2).
`integration/segmentMarks.ts` + `.scss` — `paintSegmentMarks`, the marks and the named bubble; its segments and names come
from `watchSegments` and `segmentLabel` in `integration/autoSkip.ts`. No upstream file is patched for it. The screenshot
scripts set the insets through `--jfmod-pcSat` / `--jfmod-pcSab` / `--jfmod-pcSal` / `--jfmod-pcSar` (Playwright has none).

**TVR13 behavior repair (built, not accepted):** while an options menu is open, Back closes only that menu level, leaving the player controls visible. Back from the Audio or Subtitles list returns to the Audio & Subtitles choice (on the iPhone and iPad; on the TV, since pb.1, to its own disc); choosing a track closes the list and keeps the controls. The current track receives initial focus even when Subtitle Appearance is above it.

**TVR24 the parent comes back as it was (approved by the user 2026-12-12, "approve", on the TV mockup `reviews/tv-response/ux-mockup`, idea 4c; built, not accepted, gate 1; the TV no longer has the combined control since pb.1, so this holds for the iPhone and iPad):** Back from the Audio or Subtitles list shows the Audio & Subtitles choice again in the same box, anchored to the same button, with **the ring on the entry the viewer went into** (it was on the first entry, Audio). The next Back closes that menu and leaves the controls; the one after hides them. Code: `jfmodTrackReturn` set by `showDesignSheet` (`ActionSheet.tsx`) and read by `tracksButton` (`integration/playerTouch.ts`).

**Subtitles list and title (ss.1, approved by the user 2026-12-15; built, not accepted, gate 1):** while the Subtitles list is open on the TV the title line steps aside (`html.jfmod-playerMenuOpen`), so it does not show through the glass list (since ss.2, 2026-12-16, while any player list is open: Audio, More and their sublists too); the Subtitles disc keeps no ring of its own while its list holds the focus. The menu, Dual Subtitles (ss.6) and the Subtitle Appearance panel: [subtitle-style.md](subtitle-style.md).
