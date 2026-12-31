# Subtitles menu with Dual subtitles, and the Subtitle Appearance panel

**Status:** the one-column menu is `reviews/second-subtitles/` round 6, approved by the user 2026-12-18 ("go with Letters, build it");
it replaces ss.3's Style column (approved 2026-12-16), whose Size and Color rows it keeps. The Appearance icons are
Aa First: Aa on the first list, two letters on the second (the user, 2026-12-18, "2 Aa First: this one"). The panel is round 1's
redraw on glass (approved 2026-12-15). Built, not accepted: gate 1 (TV 1920×1080 and the computer 1440×900) only.
Tasks ss.1 (panel), ss.3 (Size and Color), ss.6 (the menu, Dual), ss.7 (a step saves at once; the user, 2026-12-19: "we don't have save
button").

Code: `design/SubtitleStyle.tsx` (the views, the title line and the keys), `design/subtitleStyle.scss`, `integration/subtitleStyle.ts`
(values, names, the draft, the second subtitle's tracks), `Letters` and `DualLetters` in `design/Icon.tsx`, the Subtitles branch of
`design/ActionSheet.tsx`, the menu `intercept` of `mountDialog` in `design/dialogHost.tsx`; the panel in
`components/playback/playerSubtitleSettings.js` / `.template.html` / `.scss`; the panel's way back to More Options in
`closeSubtitleAppearanceSettings` (`apps/legacy/controllers/playback/video/index.js`). The stock entry keeps upstream's Secondary
Subtitles row and sheet.

## The Subtitles menu

Opened by the player's Subtitles control, anchored as [menus.md](menus.md) says, focus on the **current track**. One column on the
player's glass: a title line over the view. The left of the title line says where you are, and with an arrow it leads back one level;
the right says where you can go.

| View | Left | Right | Rows |
|---|---|---|---|
| Subtitles | the caption SUBTITLES | Appearance, then **Dual** (a dot when a second is on; ip.72, the user 2026-12-31: size first, Dual "mostly won't be selected") | Off and every track |
| the second list | ‹ Dual Subtitles | Appearance | Off and the text tracks, without the first subtitle's |
| the first's Appearance | ‹ Subtitles · Appearance | | Size, Color, More Options |
| the second's Appearance | ‹ Dual Subtitles · Appearance | | Size, Color, More Options |

- **Dual** is there only when a pair is possible: the first subtitle is a text track (not Off, an image, ASS or burned in) and there is
  another one. Picking a track closes the menu. The second starts at size **Small**; it goes Off when the first is Off, cannot pair
  or becomes the second's own track.
- **Title line:** φ² (2.618em) high. Its buttons are φ² high with φ⁻¹ (.618em) sides and corners, the last .382em (φ⁻²) from the edge:
  icon 1em, .382em, text .854em 600 at 85.4 % white, no chrome at rest; Dual's dot .382em, primary. **Appearance** is an icon alone,
  φ² square, with its name as tooltip and label (Appearance; Dual Subtitles · Appearance): **Aa** in Inter 600's own outlines
  (22.4 × 24, 1.187em wide), with or without a possible pair; on the second list **A Я**, a letter for each subtitle, the first
  one's at 50 % (22.65 × 24, 1.2em wide). Both 1.272em (φ^½) high.
- **Width:** every view takes the widest one's (title lines and track names), at least φ⁶ (17.944em). The left edge and the foot above
  the control never change; the height is the view's own, up to the menus' 20em on the TV and 80 % elsewhere, and a list too long for
  it ends on a whole row and scrolls (`.jfmod-ssTracks`).
- **Size** and **Color** rows: each one stop φ³ (4.236em) high, rounded φ⁻¹, 1em in: a φ (1.618em) label line (the name; the value at
  .854em in 61.8 % ink at the right) over a φ² track of the row's full width. **More Options**
  is a menu row with a 1em chevron; it opens the panel on this view's profile.
- **Size**, thirteen steps: the seven main sizes with one between each pair (design A of workspace `reviews/subtitle-size`, chosen by the
  user 2026-12-30). The letter A (600, 85.4 % white) at Tiniest, Normal and Extra Large, .786 / 1.128 / 1.439em; the other four main
  sizes are dots (85.4 % white), the six between are points (61.8 %). The current step: a primary A or a primary dot. Dots, points and
  the current dot are whole pixels, or they draw as ovals: 7, 3 and 11 px on the TV, 5, 2 and 8 px elsewhere. The steps share the row
  and never widen the menu.

  | Step | Size (stored) | Subtitle |
  |---|---|---|
  | 1 · A | Tiniest (`tiniest`) | .4em |
  | 2 · point | Tinier (`tinier`) | .5em |
  | 3 · dot | Tiny (`tiny`) | .6em |
  | 4 · point | Smaller (`smaller`) | .8em |
  | 5 · dot | Small (`small`) | 1em |
  | 6 · point | Below Normal (`belownormal`) | 1.18em |
  | 7 · A | Normal (`''`) | 1.36em |
  | 8 · point | Above Normal (`abovenormal`) | 1.54em |
  | 9 · dot | Large (`large`) | 1.72em |
  | 10 · point | Large Plus (`largeplus`) | 1.86em |
  | 11 · dot | Larger (`larger`) | 2em |
  | 12 · point | Larger Plus (`largerplus`) | 2.1em |
  | 13 · A | Extra Large (`extralarge`) | 2.2em |

  Below Normal, Above Normal, Large Plus and Larger Plus are the mod's, halfway between upstream's own sizes; the panel and Settings list
  them too. Extra Smaller (.7em) stays in the panel; a size saved there reads by its name with no step lit, and Left / Right step to its
  neighbours.
- **Color**, the six caption colours (CEA-608's less Blue and Black, which do not read on a dark picture): White, Yellow, Cyan,
  **Green #00ff00** (608's full green; the panel's Green is the same since ss.3, upstream's #008000 was too dark on video),
  Magenta, Red, as 1.236em (2·φ⁻¹) dots with a 1 px 50 % white edge spread over the same track. The current one is ringed .146em
  dark and .146em white (φ⁻⁴). A colour saved in the panel (a grey, Blue, Black) reads by its name; Right steps to White.
- **Focus:** the TV's 12 % fill and menus.md's .236em primary ring round the whole row or button; off the TV the keyboard's .135em
  ring on 8 %, none for a pointer. Named exception: off the TV a colour's cell, the title line's buttons and More Options are 40 px (the
  pointer's target; the thirteen size cells share the row, 21.5 px wide and φ² high), so the column is at least 280 px and the row's sides.
- **Glass:** the player's lists, black 66 % (menus.md, `--menu-glass`). While the menu is open the player's title steps aside
  (`html.jfmod-playerMenuOpen .jfmod-osdName`, under every player list since ss.2). The Subtitles control keeps no ring of its
  own while its menu holds the focus.

### Keys and values

| On | Key | Goes to |
|---|---|---|
| a track | Left / Right | ‹ on the second list, Appearance on the first when there is a Dual, else nothing / Appearance |
| the first, last row | Up, Down | the title line's left button (one loop) |
| the title line | Left, Right; Down; Up | the other button; the current track, or Size; the last row |
| Size, Color | Left, Right | a step the subtitle shows and the device keeps at once |
| anywhere | Back, or OK on ‹ | one view back, on the button that led there; from Subtitles, Back closes the menu |

- There is nothing to confirm: Back, a change of view and any close of the menu leave the value as it was last stepped. Nothing seeks.
- **Pointer:** a click on a step keeps it at once and focuses its row; hover changes nothing; the D-pad still steps
  right after a click. The wheel over the list scrolls the tracks and changes no value.
- The panel's Back (or ×) leaves for the picture, with no menu and no controls (ip.72, the user 2026-12-31: "too many back clicks").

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
  primary tick on the kept one, focus on it. Remote focus previews (drawn on the picture, not stored, so an app closed before OK
  keeps the kept value; ss.7); OK keeps and returns to the rows on that setting; Back reverts and returns. Back on the rows closes the panel. Focus: the TV's .236em inner primary ring with 12 % fill; off the TV a pointer's
  8 % grey and the keyboard's .135em.

Not yet checked: the phone and 1280×720 layouts (gate 2), the G2, real Chrome.
