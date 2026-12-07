# Player controls (phone, touch)

**Status — design approved by the user 2026-12-05 ("approved, trim the dash"; decisions in the workspace's
`reviews/player-controls/DECISIONS.md`, mockup `reviews/player-controls/mockup/index.html?layout=phone&os=ios`); gate 1
(first look): the iPhone held upright only, built, not accepted (pc.1).** Android, iPhone landscape, tablet, computer and
TV keep today's player until their gates; the tabbed Audio / Subtitles / Quality sheet and the chapters strip are not built
yet (today's sheets stay behind the buttons).

The iPhone player held upright draws AVPlayer's layout over the picture. Base unit B = 17.4 px (the phone's golden base,
`--jfmod-s0`); every value is a φ step of it (`sN` = B·φᴺ, `sh` = B·φ^-½, `sH` = B·φ^½). Named exceptions: the 44 pt iOS
touch target, the safe-area insets, the video's own aspect ratio, 1 px chapter marks.

## Anatomy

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

## Code

`integration/playerTouch.ts` (`paintTouchControls`: the injected Close, skip, Audio & Subtitles and double-tap elements, the
gesture, seeking; `previousEpisodeItems` / `choosePreviousEpisode` for More), `integration/playerTouch.scss` (everything under
`.page.jfds.jfmod-dsPlayer.plat-iphone.dev-phone` in `@media (orientation: portrait)`), called from
`integration/playerDesign.ts`; the More adapter in `components/playback/playersettingsmenu.js` (PHASE7 §3.2). The screenshot
script sets the insets through `--jfmod-pcSat` / `--jfmod-pcSab` (Playwright has none).
