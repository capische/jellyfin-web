# Skip button

**Status — approved by the user, 2026-11-07 ("It should be the same" as Play); height matched to the control bar by the user,
2026-12-04 ("Match the controls"); lifted on the phone by the user, 2026-12-04 ("Fine"); built, not accepted.** Computer first look; phone and TV follow at gate 2.

Upstream's player button for media segments (Skip Intro, Skip Outro, Skip Recap and the rest: `.skip-button` in
`components/playback/skipsegment.ts`) is drawn as the title page's Play button ([title-pages.md](title-pages.md)). The player
sits outside `.jfds`, so the values are in rem: 0.9rem type at 600 in the mod font, 3.764rem high (the control bar's height: its 3rem button and 0.382rem padding each side, so
every pill at the bottom of the player is one height: 56 px computer, 75.3 px TV, 54.2 px phone), 0.888rem side padding (Hφ⁻³), fully
round, white 85.4 % with `#101010` ink, white on hover, a 1.26rem glyph after the label with a 0.27rem gap, minimum width
6.09rem (Hφ¹), press 0.96 in 0.146 s (none with reduced motion), and the shared 0.15em primary keyboard ring 0.15em off it. The
player is always dark, so there is no light variant. Placement: its right edge lines up with the control pills (3.3 % in), and
it sits at 9.618rem from the bottom (upstream's 8rem + φ), clear of the remaining time. On a phone held upright (`layout-mobile`,
portrait), where the control pills wrap to two rows, it sits at 12.382rem: base unit 1rem (the player's type, 14.4 px), 12rem
(the top of the time row, the countdown pill's phone place) plus a φ⁻² gap of 0.382rem. With the controls shown that leaves
about 11 px between the button and the remaining time, as on a computer (the button sits about 4 px above its container's
bottom). While it shows there, the title keeps the series and episode number and drops the episode's name (`.jfmod-osdEpisode`), on one line cut without dots, 9rem short of the right edge (the button's width and inset; the user 2026-12-05: "keep Peep Show - S1:E1 and no ..."). Held sideways the pills share one
row and 9.618rem is already clear. Computer and TV are unchanged.
On the iPhone held upright (the player controls redesign, [player-controls.md](player-controls.md), gate 1 built, not accepted) it sits s-1 above the bottom block (its bar, times and tools), its right edge on the s0 gutter. Upstream's show/hide fade and timing are unchanged. Code: `shell/sharedChrome.scss`, the `html.jfmod-chrome.jfmod-chromePlayer` block.

**Auto-skip (IDB3, approved 2026-12-04):** this button is what **Ask to Skip** shows. **Skip**, now the default for Intro and
Credits, shows no Skip button: it counts down on a filling pill instead ([autoskip-countdown.md](autoskip-countdown.md)).
