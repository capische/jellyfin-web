# Subtitle style menu and Subtitle Appearance panel

**Status:** design B2 with Astra's changes, approved by the user 2026-12-15 ("Subtitles B2 with Astra's changes — approve"); the
panel is round 1's redraw on glass from the same mockup. Built, not accepted: gate 1 (TV 1920×1080) only. Design: workspace
`reviews/subtitle-appearance/` (`index.html?design=B2`, round 1 at `round1.html`). The full panel replaces the design system's
earlier panel (`reviews/design-system`, player, subtitle-primary). Task ss.1.

Code: `design/SubtitleStyle.tsx` (Style row, Style menu, its keys), `design/subtitleStyle.scss`, `integration/subtitleStyle.ts`
(values, names, the draft), the sheet's `StyleHooks` in `design/ActionSheet.tsx`, the menu `intercept` of `mountDialog` in
`design/dialogHost.tsx`; the panel in `components/playback/playerSubtitleSettings.js` / `.template.html` / `.scss`; the panel's
way back to the Style menu in `closeSubtitleAppearanceSettings` (`apps/legacy/controllers/playback/video/index.js`).

## The Subtitles list

- Opened by the player's Subtitles control, anchored as [menus.md](menus.md) says. It holds **only the tracks** (Secondary
  Subtitles, upstream's row, stays first when the player offers it), focus on the **current track**. Its last row, after a
  divider, is **Style**: the current size and colour as a hint (**Normal · White**, 61.8 % ink, 1em after the name) and a
  .618em chevron. A size or colour saved elsewhere reads by its own name (Tiny, Green); a custom colour by its value.
- **Style stays in view:** only the tracks scroll (`.jfmod-ssTracks`, inside the menu's 20em TV cap); the caption, the divider and
  Style do not.
- **Glass:** every menu's glass (menus.md, `--menu-glass`): black 66 %, no blur on the TV; off the TV `blur(12px) saturate(180%)`.
  While the list is open the player's title steps aside (`html.jfmod-playerMenuOpen .jfmod-osdName`, under every player list since ss.2), so no white text shows through it.
- The Subtitles control keeps no ring of its own while its list holds the focus.

## The Style menu

OK on Style turns the same list into the Style menu, placed again against the control:

- A title row **‹ Subtitle Style** (600; OK goes back), a divider, the **Size** row, the **Color** row, a divider and
  **More Options** (gear, chevron), which opens the panel.
- **Size:** five chips, the letter A at .618, .786, 1, 1.272 and 1.618em (φ⁻¹ … φ¹): Smaller, Small, Normal, Large, Larger.
  **Color:** three dots, White, Yellow, Cyan (the full palette stays in the panel). Chips are 2.618em round, .382em apart (margins,
  not flex gap, for webOS 6); a dot is 1.236em with a 1 px 50 % white edge. The kept value: primary ink on 20 % primary (a dot: a
  .146em dark and .292em white ring). TV focus: menus.md's .236em primary ring, round, with the 12 % fill; off the TV the
  keyboard's .135em ring, none for a pointer, at least 40 px (named exception).
- Rows 2.618em; the row's name 1em in, its chips at the end, at least 1em after the name.

### Keys and values

- **Preview on remote focus, commit on OK, Back reverts** (Astra's change): focusing a chip draws its value on the picture at once
  (one value at a time differs from the kept set, so a move to the other row previews only that row's value); OK keeps it; the
  title row and More Options show the kept values. Back, OK on the title, a choice of track, More Options and any close of the
  list (outside click, the controls timing out) put back what was kept. A pointer's hover never previews; its click keeps. "Remote focus" is the last input being a key, not a pointer move or press
  (`isRemoteFocus`), so the D-pad previews again right after a Magic Remote click; upstream's `ds-pointer` stays set in the player
  until Tab and is not used for this. The wheel over the list scrolls it and changes no value.
- Entering lands on the **current size** (Normal when the size is not one of the five). Up and Down move between the title, Size,
  Color and More Options, landing on a row's kept value (its first chip when the value is not offered); Left and Right walk a row
  and stop at its ends; nothing seeks. Back returns to the tracks with the focus on Style.
- **More Options** opens the panel; the panel's Back (or ×) returns to the Style menu with the focus on More Options.

## The Subtitle Appearance panel

B = the player's B (24.2 px on the TV, 18 px on a computer); sN = B·φᴺ.

- Full height at the right, s6 wide, padding s1 / s0 / s0, glass as the list. Title **Subtitle Appearance** at B·φ^½ 600;
  a × (40 px) for a pointer only (the TV leaves by Back). The **Primary / Secondary** tabs ([tabs.md](tabs.md)'s segmented
  control; Left / Right switch them).
- One row per setting, s2 high, s-1 inside and round, s-4 apart: **Text Size, Text Weight** (all five weights; the TV draws
  them with the bundled Noto Sans 100–300), **Font, Text Color** (s-1 swatch), **Background** (None, Light, Medium, Dark: black
  at 0, 38.2, 61.8 and 85.4 %, a B by s-1 sample), **Drop Shadow, Position, Vertical Position** (a stepper 0–16: Left / Right,
  or its arrows, shown on focus). A row's value .854em at 70 %, a s-1 chevron s-2 after it. A divider (1 px, s-2 above and below,
  s-1 in) and **Reset to Defaults** (the profile's saved values go) last. No Save or Reset buttons: a kept value saves at once.
- OK on a row shows its **values in place** of the rows (no title or tabs above): **‹ Setting**, a divider, the values with a
  primary tick on the kept one, focus on it. Remote focus previews; OK keeps and returns to the rows on that setting; Back reverts
  and returns. Back on the rows closes the panel. Focus: the TV's .236em inner primary ring with 12 % fill; off the TV a pointer's
  8 % grey and the keyboard's .135em.

Not yet checked: the computer, phone and 1280×720 layouts (gate 2), the G2, real Chrome.
