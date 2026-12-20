# Skip button

**Status — approved by the user, 2026-11-07 ("It should be the same" as Play); height matched to the control bar by the user,
2026-12-04 ("Match the controls"), then made Small by the user, 2026-12-20 (pr.11, workspace `reviews/skip-size`: "so big
why?"; gate 1); lifted on the phone by the user, 2026-12-04 ("Fine"); built, not accepted.** Computer first look; phone and TV follow at gate 2.

Upstream's player button for media segments (Skip Intro, Skip Outro, Skip Recap and the rest: `.skip-button` in
`components/playback/skipsegment.ts`) is drawn as the title page's Play button ([title-pages.md](title-pages.md)). The player
sits outside `.jfds`, so the values are in rem: 0.951rem type at 600 (Bφ^-½) in the mod font, 2.49rem high (Bφ^1.5, as the countdown pill: 37 px computer, 50 px TV; 40 px on
touch, the finger minimum), 0.747rem side padding, fully
round, white 85.4 % with `#101010` ink, white on hover, a 0.834rem glyph after the label with a 0.179rem gap, no minimum
width, press 0.96 in 0.146 s (none with reduced motion), and the shared 0.15em primary keyboard ring 0.15em off it. The
player is always dark, so there is no light variant. Placement: its right edge lines up with the control pills on the computer's s2 gutter (18 px · φ², 47.1 px; skp.1, the user
2026-12-13: lined up with the countdown, which already sat there; it was 3.3 % in; a phone keeps 3.3 %), and
it sits at 9.618rem from the bottom (upstream's 8rem + φ), clear of the remaining time. On a phone held upright (`layout-mobile`,
portrait), where the control pills wrap to two rows, it sits at 12.382rem: base unit 1rem (the player's type, 14.4 px), 12rem
(the top of the time row, the countdown pill's phone place) plus a φ⁻² gap of 0.382rem. With the controls shown that leaves
about 11 px between the button and the remaining time, as on a computer (the button sits about 4 px above its container's
bottom). While it shows there, the title keeps the series and episode number and drops the episode's name (`.jfmod-osdEpisode`), on one line cut without dots, 9rem short of the right edge (the button's width and inset; the user 2026-12-05: "keep Peep Show - S1:E1 and no ..."). Held sideways the pills share one
row and 9.618rem is already clear. Computer and TV are unchanged.
On the iPhone held upright (the player controls redesign, [player-controls.md](player-controls.md), gate 1 built, not accepted) it sits s-1 above the bottom block (its bar, times and tools), its right edge on the s0 gutter. Upstream's show/hide fade and timing are unchanged. Code: `shell/sharedChrome.scss`, the `html.jfmod-chrome.jfmod-chromePlayer` block.

**Auto-skip (IDB3, approved 2026-12-04):** this button is what **Ask to Skip** shows. **Skip**, now the default for Intro, Recap
(pr.8, 2026-12-16) and Credits, shows no Skip button: it counts down on a filling pill instead ([autoskip-countdown.md](autoskip-countdown.md)).

**With the controls (skp.1, approved by the user 2026-12-13, workspace `reviews/player-skip`; pr.10, the user 2026-12-19: "It
should be visible with controls"; built, not accepted, gate 1):** inside a segment whose action is **Skip**, once its
countdown was cancelled or after a jump into it past its start, this button shows with the player's controls and goes with
them, in the countdown's place; a cancel while the controls show turns the pill into it: *Skip Intro*, *Skip Credits* (an
outro), *Skip Recap* (*Skip Previously On* when the subtitles call the recap so, idb.r1, see
[autoskip-countdown.md](autoskip-countdown.md)), *Skip Preview*. It is the mod's own button inside the countdown's slot
(`.jfmod-capSkip`, `integration/autoSkip.ts` and `.scss`) with this guide's values, so the pill and Skip share one box and one
right edge on every layout (TV s2 gutter, s-1 above the title; computer s2 gutter at 9.618rem; touch as the countdown). Unlike
plain Ask to Skip it never shows without the controls. It fades in and out with upstream's 0.2 s, leaves when the segment ends
or after a press, and takes no focus. A press skips to the segment's end; focus on it then goes to Pause. The TV reaches it
with Up from the hidden controls or from the rail ([player-controls.md](player-controls.md)); OK with the controls hidden
plays or pauses and shows them on Play/Pause (pr.2, the user 2026-12-15; it only showed them before), except while Skip itself
has focus, when OK skips; its ring is the 0.15em primary ring, with a separate `.layout-tv … :focus` rule for webOS 6 (no
`:focus-visible`). Credits that bring the next episode leave nothing (the controls have Next Episode); plain credits follow
the rule, *Skip Credits*. The hand-over's timing is in [autoskip-countdown.md](autoskip-countdown.md).
