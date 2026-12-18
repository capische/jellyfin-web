# Card glass

**The title page's ratings pill on the TV (TVR27, speed fix 4; the user: "approve the bug slice and speed fixes 2-5"; built, not
accepted, gate 1):** the TV row below now holds for it too: black 66 %, no blur, in the dark themes. It had no TV rule of its
own, so an engine that can blur (webOS 25 and later; the G2 on webOS 26 is Chromium 132) drew the computer's four-function
backdrop blur under the episode row's motion. Its focus and open states are unchanged. The light theme's TV pill keeps the
computer's white glass, as the TV's pills in the light theme below. Code: one rule in `titleTop.scss`.

**The selected episode's band (ds.t20), approved by the user 2026-11-15/16, REVIEW.md rounds 6 to 6c, built, not accepted.** On a
computer the series page's selected episode card (Bφ⁶) carries its two caption lines in a band of this glass along the still's
foot: `--card-glass-bg` / `--card-glass-filter`, padding Bφ⁻² / Bφ⁻¹, the still's bottom corners; the title in the glass ink (not
the primary), the watch bar drawn over the band (`titleTop.scss`, `.jfmod-epRow`). About 40% of the still sits under it.

**Progress disc (ds.t16), approved by the user 2026-11-07, built, not accepted.** The card's centre disc keeps this glass while
it shows a download's ring, percent and `3 of 12` ([download-state-mark.md](download-state-mark.md)); no second tint. Its words
are two digits and a short count, within this guide's "a glyph or two digits" spirit, at 1em and 0.618em 600 in the glass ink.

**Ratings pill (ds.t10): approved by the user 2026-11-07, built, not accepted.** The title head's ratings line on a computer is a
card-glass pill with the same `--card-glass-bg` / `--card-glass-filter` as the action pill ([ratings.md](ratings.md)).


**rd2 top-bar reuse (built, not accepted):** the redesigned scrolled bar reads the same five light-glass tokens as the card,
behind the same two capability checks, with solid theme-paper fallback. TV bar stays transparent; its search field is white 14.6 % (φ⁻⁴) without blur on dark themes (the user, 2026-12-18; waits for the user's look), paper on light
on plain ground and black 66% on art. The track cells now use this mixin too. Dark and Apple TV recipes below stay unchanged.
See [top-bar.md](top-bar.md) and [track-dropdown.md](track-dropdown.md); admin/wizard remain outside the new scope.

**Status:** the top bar's recipe approved 2026-10-09 (flatten, no halo; [design note](../topbar-glass-readability.md)),
reused for every mark on a poster 2026-10-13 ("switch from yellow to white card glyph, and use top bar's exact recipe";
[ring family note, Revision 3](../download-state-ring-family.md)). Built on `next-release` (P7.S6, P4.FU7).
The light theme's white glass: user 2026-11-04 (D259, D262; no rim D258), built in redesign slice 1, not accepted; the top bar keeps the old light
recipe until the top bar's slice. Records: [UX.md §7.3 and §3.3](../../UX.md). Code: `home/homeChrome.scss` (the bar), `components/_cardGlass.scss`
(mixins `card-ink`, `card-glass`), `components/lightGlass.scss` (the tokens), used by `downloadStateMark.scss`, `fileStateMark.scss`, `cardDesign.scss`.

## What it is

One frosted-glass surface for everything that floats over artwork: the scrolled top bar on computer and phone, and the
1.6em discs on a poster (download state, Not Downloaded, Unaired). The recipe is the same value for value, so a disc looks
like a piece of the bar.

## The recipe

Gate: `@supports (backdrop-filter: blur(1px)) and (color: color-mix(in srgb, #000 50%, transparent))`. Autoprefixer adds
the `-webkit-` forms. The bar colour is the theme's `--jf-palette-AppBar-defaultBg`.

| Theme | Background | Backdrop filter | Ink (glyph, arc, text) | Track | Failed |
| --- | --- | --- | --- | --- | --- |
| dark schemes (default) | bar colour at **12 %** | `blur(12px) saturate(180%) contrast(0.7) brightness(0.85)` | `#fff` | white 30 % | `#ff5a4f` |
| `[data-theme='light']` | white at **61.8 %** (`--jfmod-light-glass-fill`) | `blur(12px) saturate(170%) brightness(1.09)`, no contrast step (`--jfmod-light-glass-blur`, `-saturate`, `-brightness`) | black 87 % (`--jfmod-light-glass-ink`) | black 25 % | `#c62828` |
| `[data-theme='appletv']` | bar colour lightened 70 % → white, at **30 %** | `blur(12px) saturate(170%) contrast(0.7) brightness(1.15)` | `text-primary` | black 25 % | `#c62828` |
| **TV layout** (`.layout-tv`), any theme | solid `rgba(0,0,0,.66)` | none | `#fff` | white 30 % | `#ff5a4f` |

**The TV's pills in the light theme (the user, 2026-11-18: "I like white more"):** two looks only. Modern: the `.glassy` pills
(action pill, season pill, Home's hero pill), on every TV page (the user, 2026-11-19), take the light-theme row above, the computer's white glass and ink, and the dark Play;
without blur (`no-bf`), white 85.4 % (1 − φ⁻⁴). Legacy: webOS 6 and earlier keep the dark TV glass, decided by the platform
version, never the model: upstream's `browser.web0sVersion` (Chromium major: 79 → 6, 87 → 22, 94 → 23, 108 → 24, 120 → 25; unknown
counts as old) against `LEGACY_WEBOS_MAX_VERSION = 6` (`Root.tsx`), set as `html.jfmod-webos-legacy`. The card band and the dark
theme on the TV keep the row above.
| no `backdrop-filter` or `color-mix()` | solid `rgba(0,0,0,.66)` (discs); upstream's solid bar | none | `#fff` | white 30 % | `#ff5a4f` |

The ink, track and failure colours are the custom properties `--jfmod-card-ink`, `--jfmod-card-track`,
`--jfmod-card-fail`, set by `card-ink` and changed per theme inside `card-glass`, so a mark's rules read them and never
name a colour. No line, shadow or highlight ring marks the edge of a glass surface.

## Rules

- The light values live in the five tokens of `lightGlass.scss`; change them there. Nothing stacks opacity over the light ink: a small label uses the
  full ink, so it meets 4.5:1 over black and white art.
- Every element over a poster uses this and nothing else: no second tint, no darker disc, no faux highlight. The one
  alternative is the solid fallback above.
- Readability is the user's accepted trade: over a bright poster a 12 % disc reads about 1.4–1.7:1 for its white glyph
  (dark 30 % glass would be 3.6–4.1:1); the look was chosen anyway. Do not darken the recipe to win contrast back.
- Cost: on a 200-card grid the blurred discs roughly double the renderer's compositing work during a scroll, about
  0.1–0.2 ms of a 16.7 ms frame on a desktop or phone; the GPU-side cost on a real TV is unmeasured, which is why TV stays
  solid (the bar's full-width blur already cost D-pad scrolling on webOS). If the phone shows jank, the phone joins TV
  behind the same `.layout-tv`-style switch rather than getting a lighter blur.
- The glass never carries text smaller than the bar's labels; a disc holds a glyph or two digits at most.
