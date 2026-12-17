# Subtitles list with its Style column, and the Subtitle Appearance panel

**Status:** the Style column is "Idea 3 refined" (design D, mockup round 5), approved by the user 2026-12-16 ("Approved with
instead of Extra Small start with Tiniest"); it replaces ss.1's pinned Style row and Style menu (B2 with Astra's changes, approved
2026-12-15), which the user withdrew in round 4 ("I don't like styles to be first menu on subtitles menu…"). The panel is round 1's
redraw on glass. Built, not accepted: gate 1 (TV 1920×1080) only. Design: workspace `reviews/subtitle-appearance/`
(`index.html?design=D`, round 1 at `round1.html`). Tasks ss.1 (panel), ss.3 (Style column).

Code: `design/SubtitleStyle.tsx` (the Style column and the list's keys), `design/subtitleStyle.scss`, `integration/subtitleStyle.ts`
(values, names, the draft), the split list and its `StyleHooks` in `design/ActionSheet.tsx`, the menu `intercept` of `mountDialog`
in `design/dialogHost.tsx`; the panel in `components/playback/playerSubtitleSettings.js` / `.template.html` / `.scss`; the panel's
way back to the list's gear in `closeSubtitleAppearanceSettings` (`apps/legacy/controllers/playback/video/index.js`).

## The Subtitles list

Opened by the player's Subtitles control, anchored as [menus.md](menus.md) says, focus on the **current track**. It splits in two
on one glass: the **tracks** on the left and **Style** on the right, a 1 px hairline (`--hair`) between them, .382em (φ⁻²) clear
either side.

- **Tracks:** only the tracks (Secondary Subtitles, upstream's row, stays first when the player offers it), at least φ⁶ (17.944em)
  wide; they scroll on their own (`.jfmod-ssTracks`) inside the menu's 20em TV cap, the Style column stays in view beside them.
  Upstream's Subtitle Appearance row is not drawn: the gear is its place.
- **Heads:** both columns open with a φ² (2.618em) head: the caption (SUBTITLES, STYLE; menus.md's `.cap0`), and at the Style
  head's right the **gear**, a φ² round stop with a 1.4em glyph, .382em from the edge; it opens the panel.
- **Style rows:** **Size** and **Color**, each one stop φ³ (4.236em) high, rounded φ⁻¹ (.618em), 1em in: a φ (1.618em) label line
  (the name; the value at .854em in 61.8 % ink at the right, primary while a step is not yet kept) over a φ² (2.618em) track
  11.326em wide (seven φ cells). The column is 13.33em (267 px on the TV); with the tracks the list is about 657 px on the TV
  (wider when a track's name is long).
- **Size**, seven steps as A · · A · · A: the letter A (600, 85.4 % white) at the three anchors, .786 / 1.272 / 1.618em
  (φ^-½, φ^½, φ), and .382em (φ⁻²) 61.8 % dots between. The current step: a primary A or a .618em (φ⁻¹) primary dot.

  | Step | Size (stored) | Subtitle |
  |---|---|---|
  | 1 · A | Tiniest (`tiniest`) | .4em |
  | 2 · dot | Tiny (`tiny`) | .6em |
  | 3 · dot | Small (`small`) | 1em |
  | 4 · A | Normal (`''`) | 1.36em |
  | 5 · dot | Large (`large`) | 1.72em |
  | 6 · dot | Larger (`larger`) | 2em |
  | 7 · A | Extra Large (`extralarge`) | 2.2em |

  Tiniest first, Normal on the middle A and Extra Large on the last (the user's change); the two steps below Normal spread evenly
  by ratio over .4–1.36em (about ×1.5 each), above it upstream's own Large and Larger. Tinier, Extra Smaller and Smaller stay in
  the panel; a size saved there reads by its name with no step lit, and Left / Right step to its neighbours.
- **Color**, the six caption colours (CEA-608's less Blue and Black, which do not read on a dark picture): White, Yellow, Cyan,
  **Green #00ff00** (608's full green; the panel's Green is the same since ss.3, upstream's #008000 was too dark on video),
  Magenta, Red, as 1.236em (2·φ⁻¹) dots with a 1 px 50 % white edge spread over the same track. The current one is ringed .146em
  dark and .146em white (φ⁻⁴). A colour saved in the panel (a grey, Blue, Black) reads by its name; Right steps to White.
- While a step is not yet kept, the kept value shows as a φ⁻⁵ (.09em) 61.8 % hollow ring (a dot) or an underlined A.
- **Focus:** the TV's 12 % fill and menus.md's .236em primary ring round the whole row or the gear's disc; off the TV the
  keyboard's .135em ring on 8 %, none for a pointer. Named exception: off the TV a cell is 40 px wide (the pointer's target), the
  track 280 px, the gear at least 40 px.
- **Glass:** every menu's glass (menus.md, `--menu-glass`). While the list is open the player's title steps aside
  (`html.jfmod-playerMenuOpen .jfmod-osdName`, under every player list since ss.2). The Subtitles control keeps no ring of its
  own while its list holds the focus.

### Keys and values

- **Tracks:** Up and Down walk them (round, as every list), OK picks one and closes the list, Right crosses to **Size**, Back
  closes the list.
- **Style:** Up and Down move between the gear, Size and Color (and stop at the ends). **Left and Right step the row's value and
  the subtitle shows it at once**; OK keeps it. Back drops a step not yet kept and returns to the **current track** in one press;
  Left at a row's first step, or on the gear, does the same. Leaving a row, the gear, a track pick and any close of the list
  (outside click, the controls timing out) also drop it. Nothing seeks.
- **Pointer:** a click on a step keeps it at once and focuses its row; hover changes nothing (no preview); the D-pad still steps
  right after a click. The wheel over the list scrolls the tracks and changes no value.
- **The gear** opens the panel; the panel's Back (or ×) returns to the list with the focus on the gear.

## The Subtitle Appearance panel

B = the player's B (24.2 px on the TV, 18 px on a computer); sN = B·φᴺ.

- Full height at the right, s6 wide, padding s1 / s0 / s0, glass as the list. Title **Subtitle Appearance** at B·φ^½ 600;
  a × (40 px) for a pointer only (the TV leaves by Back). The **Primary / Secondary** tabs ([tabs.md](tabs.md)'s segmented
  control; Left / Right switch them).
- One row per setting, s2 high, s-1 inside and round, s-4 apart: **Text Size, Text Weight** (all five weights; the TV draws
  them with the bundled Noto Sans 100–300), **Font, Text Color** (s-1 swatch; Green #00ff00 since ss.3), **Background** (None, Light, Medium, Dark: black
  at 0, 38.2, 61.8 and 85.4 %, a B by s-1 sample), **Drop Shadow, Position, Vertical Position** (a stepper 0–16: Left / Right,
  or its arrows, shown on focus). A row's value .854em at 70 %, a s-1 chevron s-2 after it. A divider (1 px, s-2 above and below,
  s-1 in) and **Reset to Defaults** (the profile's saved values go) last. No Save or Reset buttons: a kept value saves at once.
- OK on a row shows its **values in place** of the rows (no title or tabs above): **‹ Setting**, a divider, the values with a
  primary tick on the kept one, focus on it. Remote focus previews; OK keeps and returns to the rows on that setting; Back reverts
  and returns. Back on the rows closes the panel. Focus: the TV's .236em inner primary ring with 12 % fill; off the TV a pointer's
  8 % grey and the keyboard's .135em.

Not yet checked: the computer, phone and 1280×720 layouts (gate 2; the phone sheet stacks the Style column under the tracks,
not yet designed), the G2, real Chrome.
