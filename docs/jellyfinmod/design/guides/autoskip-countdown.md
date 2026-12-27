# Auto-skip countdown

**Status — design C approved by the user, 2026-12-04 ("C, keep white text, white ring on TV, remove in X", mockup
`reviews/introdb-native/autoskip-v2/index.html?d=C`; it replaces the first approved card of the same day, with Skip still the
default for Intro and Credits); gate 1 look approved, then sized as the player's own controls (user, 2026-12-04: "all those
should be the same or used golden ratio", chose "Same as controls"), then Small (pr.11, the user 2026-12-20, workspace `reviews/skip-size`); built, not accepted (IDB3).** Phone, TV and real Chrome follow at gate 2.

Upstream's per-user *Settings › Playback › Media Segment Actions* keeps its three choices; **Skip** now counts down 5 s before
it skips, **Ask to Skip** is the plain [Skip button](skip-button.md) as before, **None** is off. Intro, Recap (pr.8, the user
2026-12-16: TheIntroDB's recap times, which the plugin stores as Recap segments) and Outro default to Skip (a saved choice
stands; kept under the mod's own key since ip.36, so choices the stock interface saved at the same address do not count); a recap counts down as *Skipping Recap* and a cancel leaves *Skip Recap*. When the episode's English (or untagged)
text subtitles say "Previously on" from 15 s before the recap to its end, it reads *Skipping Previously On* and a cancel leaves
*Skip Previously On* (idb.r1, the user 2026-12-18: "show what it says, 'Previously on' or 'Recap'"; built, not accepted). The
plugin answers that on demand (`/JellyfinMod/IntroDb/Items/{id}/Recap`); a recap's countdown waits up to 1.5 s for it and
says *Recap* without an answer. English only; image subtitles are not read. Upstream's Ask to Skip button keeps *Skip Recap*.

- **One glass pill** in the Skip button's place (right 3.3 %, 9.618em from the bottom of the player's type), as wide as its
  content: the sentence, then a round **×**. No number on screen.
  - *Skipping Intro*, *Skipping Recap* (*Skipping Previously On*, above), *Skipping Preview*, *Skipping Credits* (upstream's
    segment names; *Credits* for an outro).
  - *Next Episode* (*Next Video* for anything else) when the credits run to the end, something plays after them and Up Next
    is on in the user's settings (upstream's own rule for Up Next). The pill then appears when the credits start, and
    upstream's Up Next does not open 30–40 s before the end. With no next item the credits get *Skipping Credits*. When the
    credits action is not Skip, upstream's Up Next dialog is unchanged.
  - The pill's accessible name keeps the seconds: *Skipping Intro in 3 seconds* (`role="timer"`).
- **Glass** — the player's glass variables, the [card glass](card-glass.md) dark recipe: `rgba(32,32,32,.12)` with
  `blur(12px) saturate(180%) contrast(.7) brightness(.85)`; black 66 % without blur on the TV and where blur is missing.
- **The fill** — the whole pill fills primary `#00a4dc` from the left over the 5 s, in 0.1 s linear steps, inside the pill's
  round shape. The sentence is drawn twice, once on the glass and once inside the fill, clipped with it (the Resume
  technique), so it stays white over both.
- **×** — the controls' round button (`.dbtn` proportions: 3em, 1.6em glyph, at the pill's em), white glyph, bare at rest like every other × in the app (`.rb`, the notifications bar's ×; the user 2026-12-05), white 14.6 % (φ⁻⁴) on hover, pressed to 96 %. Its `aria-label`, `title` and
  `data-tip` read *Cancel*. TV: × takes focus and shows a white ring, 0.15em wide at 0.15em offset (the user's choice over
  the shared primary ring, so it shows over the blue); a keyboard focus on a computer shows the same ring.
- **Phone** — the pill spans the width with Up Next's 5 % margins (12em up); × sits at the right end. On the iPhone held upright ([player-controls.md](player-controls.md), gate 1 built, not accepted) it spans the s0 gutters and sits s-1 above the bottom block.
- **Motion** — the pill rises Bφ¹ and fades in over 0.382 s; it sinks B and fades out over 0.236 s at 0, when playback leaves
  the segment and on a cancel of *Next Episode*. With reduced motion it appears at once and fades out without sinking; the
  fill still runs.
- **Skip with the controls** (pr.10, the user 2026-12-19: "It should be visible with controls"; built, not accepted, gate 1):
  while playback is inside a segment whose action is Skip and no countdown is running (it was cancelled, or playback jumped into
  the segment), the [Skip button](skip-button.md) stands in the pill's place with the player's controls and goes with them, with
  0.2 s fades. The pill itself still shows without the controls.
- **A cancel with the controls up hands over to Skip** (skp.1, approved by the user 2026-12-13, workspace
  `reviews/player-skip`; built, not accepted, gate 1): ×, Back or Escape on *Skipping …* turns the pill into Skip in the same
  place. With the controls hidden the pill just goes, and Skip comes with the next controls. φ steps of a second: the
  sentence, the fill and × fade out over 0.090 s (φ⁻⁵); from 0.056 s (φ⁻⁶) the box narrows on its right edge to Skip's width
  and turns from glass to white 85.4 % over 0.236 s (φ⁻³, ease-out); from 0.146 s (φ⁻⁴) Skip's label and glyph fade in over
  0.146 s, on that one white box (Skip's own fill stays clear until the pill's box is removed); done at 0.292 s. Reduced
  motion: no morph, the pill fades out over 0.146 s, then Skip fades in. Held upright on a phone the full-width pill narrows
  to the right-aligned button. Focus goes back to what had it before × took it (nothing visible with the controls hidden).
  Cancelling *Next Episode* leaves nothing, as before.
- **Behaviour** — at 0 the player seeks to the segment's end (to the next item for *Next Episode*, or when the segment has no
  end) and the pill goes. *Next Episode* plays the next item only where upstream would at the end, with *Play next episode
  automatically* on; with it off the credits are skipped to their end and upstream's end of playback applies. Only ×, Back
  (the remote's Back) or Escape cancel; the segment then plays, the player stays, and Skip is there with the controls (above).
  A press on the pill's body does nothing and never pauses the video. The count holds while playback is paused; moving the
  mouse or opening the controls changes nothing. Seeking out of the segment ends the count without a skip, and so does seeking
  back while it counts and staying past the segment's first 3 s: the segment plays and Skip is there with the controls (Codex
  Astra review of the web, 2026-12-20); back to its first 3 s it counts down again. A segment counts
  down every time playback comes to its start (its first 3 s), however often in one playback; an item resumed inside one
  counts down too. Jumping into a segment past its start, ahead or back, does not: Skip with the controls instead. *Next
  Episode* leaves nothing; jumped ahead into, its credits still count down, and jumped back into, upstream's Up Next has them.
- **HDR** — the pill's contents dim as upstream dims what is drawn over HDR video on webOS 6 and newer (the fill too).

## Sizes

Small (pr.11, the user 2026-12-20): the pill is Bφ^1.5 high, as the [Skip button](skip-button.md). Its em is 0.6615rem (9.84px
computer, 13.23px TV) and 10.627px on touch, where it stays 40 px high and × answers a finger over the whole height:

| Value | em | From |
| --- | --- | --- |
| Pill padding (top, right, bottom) | 0.382 | `.actbar`, φ⁻² |
| Pill corners | 3 | `.actbar` |
| × size | 3 | `.dbtn`, as Play/Pause |
| × glyph | 1.6 | `.dbtn` |
| Pill height (0.382 + 3 + 0.382) | 3.764 | Bφ^1.5; 40 px on touch |
| × to sentence | 1.1124 | mockup C's step |
| Sentence (600, Inter) and its left padding | 0.951rem | Bφ^-½ |

| Layout | Pill | × | Sentence |
| --- | --- | --- | --- |
| Computer | 37px | 29.5px | 14.2px |
| TV | 49.8px | 39.7px | 19px |
| Phone | 40px | 31.9px (40px to touch) | 13.7px |

Exceptions: the place (9.618em up, the right edge on the computer's s2 gutter, the TV's s-1 above the title; the phone's 5 % and
12em, the touch layouts' s-1 above the bottom block); the TV ring's 0.15em. Mockup C
drew the pill at 60.2px with a 46.6px × on a computer; Small replaces that.

Code: `integration/autoSkip.ts` (`showPill`, `countDownToSkip`, `followControls`, `creditsUpNext`), `integration/autoSkip.scss`; thin adapters
in `mediaSegmentManager.ts`, `mediaSegmentSettings.ts` and `video/index.js` (PHASE7 §3.2).

**First play (skp.2, 2026-12-15):** TheIntroDB fetches an item's segments when it starts playing, so the first play of an
episode reports no segments although they land a second or two later (seen on staging: Tulsa King S4E1, found 2 s after
the play began). The player asks for segments whatever the item reports and, when none came back, asks once more after 4 s.
