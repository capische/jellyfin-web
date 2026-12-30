# Menus and action sheets

**Menu glass (the user, 2026-12-16 on the G2: "Glass looks cool now I want it on all other menus"), built, not accepted, gate 1
(TV 1920).** Glass is the rule for every menu, list and sheet, no longer the Subtitles list's departure: action sheets and the
player's lists (Audio, Subtitles, More and their sublists), card and title-page More menus, the user and library menus, field
dropdowns (`.fld .pmenu`), the title page's track chooser (`.vlist.chooser`), the ratings links menu on the TV, and MUI menus and
select lists (`.MuiPopover-paper`, not the info popover). Values, in two tokens every menu reads (`--menu-glass`,
`--menu-glass-filter`, `design/_ds.scss`; MUI's copy in `shell/sharedChrome.scss`):

| Where | Fill | Filter | Ink |
| --- | --- | --- | --- |
| dark themes and the player (any theme) | computer, tablet and phone page menus black 50 % (the user, 2026-12-18: "a little big more transparent", from 66 %; off the φ scale; approved by the user the same day, "good"), 66 % without `backdrop-filter`; the TV's page menus black 86.7 % (the user, 2026-12-18: "set menus to 86.7%", after 78.6 % was "too transparent"; the user's own value, off the φ scale); the player's lists stay 66 % ("Player list 66% is fine") | off the TV `blur(12px) saturate(180%)`; TV none | white |
| light theme, computer, tablet and phone | white 61.8 % (`--light-glass-fill`) | the light glass's `blur(12px) saturate(170%) brightness(1.09)` | black 87 % |
| light theme on the TV, or no `backdrop-filter` | white 85.4 % (1 − φ⁻⁴, the TV pills' value) | none | black 87 % |

Shape, rows, shadow, focus and motion stay as below. Info and file-history popovers keep their own paper.

**The user menu's groups (the user, 2026-12-28: "build the menu with lines between the groups"; workspace `reviews/user-menu`), ip.52, built, not
accepted.** Four groups with a line between: the person's own (Profile, Settings, Ratings Display, Trakt, **Watch Together**), the downloads (Queue and, for
administrators, **Free Up Space**), the server (Manage Server, Manage Metadata, JellyfinMod Settings), and Quick Connect with Sign Out. *Watch Together* is
SyncPlay, which has no button in the bar any more; its menu opens in this one's place. *Free Up Space* has a line for each library disk under its words
(`design/SpaceMenuItem.tsx`, `GET /JellyfinMod/DiskSpace`), in 0.786em from where they start: where it is mounted as Jellyfin sees it (5em), a bar 0.486em high of what is
used, red (`--err`) while less is free than automation keeps, and what is free (600). On the TV this menu
is as tall as its groups need, not the other menus' 20em.

**Play from Start in More (the user, 2026-11-28: "A, keep play from start in ⋮"; gate 1 approved the same day), built, not accepted,
gate 2, every layout.** A
part-way title's rewind (upstream's play from the start, `btnReplay`) is not a round button in the split row's actions glass any
more: the title page's own More menu has **Play from Start** as its first item, by the play actions (as a card's menu starts
with Resume and Play All from Here), shown only while the title is part-way, as the button was; it runs the same command.
`data-id="jfmod-more-playFromStart"`, the rewind glyph. Code: `first` in `integration/moreMenuItem.ts`, `PLAY_FROM_START` and
`usePillMenuItem` in `design/TitlePage.tsx`. **On a phone** (the user, 2026-11-28, "looks good" for ♥ ⋮ with the time inside Play)
the title page's More starts with Play from Start (part-way only), **Play Trailer** (`jfmod-more-playTrailer`) and **Mark Played**
/ **Mark Unplayed** (`jfmod-more-markPlayed`), in that order, each running the button it replaces; the Home hero's More starts
with **More Info** (`jfmod-more-moreInfo`) and **Mark Played** (`jfmod-more-markPlayed`), its card items (`data-jfmod-hero-more`).

**Get Another Quality and Download in every More menu (the user, 2026-11-26), built, not accepted.** The mod's item, **Get Another
Quality** on a title with a file or the plugin's **Download** on one without, sits in the menu's first group, right after the
download item (a series' **Download All**, upstream's **Download** on an item that has it), else right after **Add to Playlist**;
Delete stays last. The same in every More menu: a title page's own (movie, series, season, episode) and every card's (Home's
Continue Watching and rows, library grids, Search, the title pages' episode, season and Next Up cards), on every layout. Code:
`DOWNLOAD_ANCHORS` and `after` in `integration/moreMenuItem.ts`, the card item in `integration/cardGetRelease.tsx`.

**Selected Version group (ds.t12): approved by the user 2026-11-07, built, not accepted, gate 1 on beta.** The title's More menu
ends with a group for the file the Video field has selected: a divider, the caption **Selected Version** (`.cap0`), a context line
(the resolution in 600, then its video and size at .854em, 70 %; `.jfmod-menuContext`), then **File History**, **Keep This Version**
/ **Stop Keeping This Version** (the episode's or title's Keep keeps its own words: Keep the Episode, Keep the Movie, Kept …), a
divider and **Remove This Version…** in error ink, before Delete Media. Entries a viewer may not use are absent (History needs
`history.files`; Keep and Remove are an administrator's); a refused Keep (locked, or busy) stays `aria-disabled` at 45 % with its
reason as the tooltip. File History opens the popover from the More button and Back returns the focus there. The group's rows keep
this guide's row values (2.618em, 1.4em icons); the proposal's golden rows (s2, s0 icons, s6 width) wait for the menus' own golden
pass. The same group shows in the phone's bottom sheet and the TV's anchored menu. Code: `integration/moreMenuItem.ts` (`divider`,
`section`, `disabled`, `title`, `danger`, `run(opener)`), `design/ActionSheet.tsx`, `useVersionMenu` in `components/NativeEntryDetails.tsx`.

**Search's TMDB result More (ds.t17), the user 2026-11-07, built, not accepted:** a result not in the library has a foot pill
with More alone; its action sheet is **Download** (add, then the release picker) and **Add to Library** (the add only), with the
existing row values. Code: `design/SearchCell.tsx`. See [search card](search-card.md).

**Entry card More (2026-11-05, user brief), built, not accepted:** a non-pending design `Cell` with an entry and no
Jellyfin item uses the existing action sheet for **More Info** (its title page, where entry management remains) and,
when available, **View Queue**. Native-item More and the existing in-flight context menu retain their handlers.

**A menu is placed by its anchor at rest (TVR22, 2026-12-12; built, not accepted):** on the TV, OK draws the focused control at .96 for .146 s (`buttons-and-row-actions.md`), and a menu opens inside that time. Its place is worked out from the control's own box, not the pressed one (`restBox` in `design/menuPosition.ts`, used by `menuPosition`, `MenuPresentation` and the track list of `TrackField`), so the same menu stands in the same place however it was opened. New code that places something against a control that OK can press measures it with `restBox`.

**The TV's track lists open at once (ip.7; approved by the user 2026-12-18; built, not accepted, gate 1):** the player's Audio list (and its Secondary Subtitles) is there in the frame it opens, with no 0.146 s fade (`.jfmod-trackList`, `design/ActionSheet.tsx`). The Subtitles list and a title page's lists never had one. The TV's other menus (More, the player's settings, sort, ratings) keep the fade.

**Review fixes (2026-11-04), built, not accepted:** outside dismissal excludes only the actual anchor or previously focused control, never `<body>` when Safari leaves focus there. File History has a focus scope/container: Up/Down scroll its existing 80% viewport surface, Left/Right and Tab stay inside, Back closes it and restores the file icon. Movies/Shows Primary grids omit Show Title, Show Year and Enable Card Layout (fixed D260 caption); List and other image types keep those controls.

**dsF sweep (2026-11-04), built, not accepted:** menus stay inside the page's 3.3% gutter. The user menu has the caption and the mockup's order (Queue and Ratings Display first, JellyfinMod Settings with the admin links). Action sheet entries are Title Case. A click no longer leaves a keyboard ring; `ds-pointer` on `html` marks pointer input.

**dsD (2026-11-04), built, not accepted:** title More and per-file history now use source `pmenu` and `hpop/hh/ol/li`
with real painted anchors. File history keeps binding-specific data, scrolls at 80% viewport height and consumes key/remote Back
before the list beneath it; focus returns to its original file icon. Monitor retains its menuitemcheckbox state. Card-menu
registrations recognize native cells/episode rows without changing their action logic. [Details and CSS inventory](../dsD.md).

**dsC (2026-11-04), built, not accepted:** shared action sheets now render the mockup’s own `.pmenu`/`.mi`/SVG markup through upstream’s API, including player settings and sublists. Phone sheets scroll; native motion classes, selected/refused rows, history, callback timing and Back/focus remain. The old chromeActionSheet decorator and action-sheet restyling are removed. [Scope, CSS delta and validation](../dsC.md).

**dsA (2026-11-04), built, not accepted:** Top-bar, library view/sort/filter/settings menus draw native `.pmenu`/`.mi` markup; phone sheets add the original scrim and grab handle and scroll to the last entry. View settings draw switches; sort retains every option and its original handler, including explicit order rows. Existing More action sheets remain in their current command renderer for this slice. [Runtime adapters and validation](../dsA.md).

**Status:** approved rulebook Menus and Dropdowns (D220, D225–D227, D251), rd2 built, not accepted.

Code: shell `sharedChrome.scss`, `motionChrome.scss`, `chromeActionSheet.ts`, `useChromeScope.ts`, `ChromeTheme.tsx`;
upstream `components/actionSheet/actionSheet.ts` is a thin presentation adapter. Applies only under `html.jfmod-chrome`.

- Glass (above), 1em corners, .382em padding, soft shadow; minimum 17.94em. Rows at least 2.618em (phone 2.7816em), .618em corners,
  1em horizontal padding; optional 1.4em icon with .618em to the name. The TV player's Dim Overlays During HDR Video
  has a sun with one half dark (`dim`, 2026-12-30). Group labels .72em/600, uppercase, .06em tracking,
  61.8% ink. Dividers 1px with .618em inset. Trailing values .854em, 70% ink.
- Current: primary name plus the .618em primary check at .236em from the left; no selected fill, left bar or trailing check.
  The title page's track chooser is the exception (design A, the user 2026-11-23, [track-dropdown.md](track-dropdown.md)): the
  tick alone in its own column, the name in normal ink; the other menus keep the blue name until their own pass.
  Marks/icons and metadata keep their own ink. Legacy selection comes from the existing options; MUI selection comes from
  aria-selected/Mui-selected or its existing Check/Sort-direction icon, without changing what a row does.
- Hover: grey fill, .236s, pointer only. Keyboard: .135em inner primary ring. TV: .236em inner primary ring, instant;
  selection stays under the ring. Refused aria-disabled actions stay reachable and dim to 45%; their existing refusal remains.
  Only Delete Media is destructive and moved to the end in generic legacy menus; Sign Out stays neutral. No new actions or submenus.
- Computer/tablet: float .382em from the opener, flipping above when below would not fit, clamped to a 1em viewport margin.
  TV uses the same anchored menu, **at most 20em tall (400px at the TV root)**, internally scrolling; upstream focus scrolling/history
  and Back remain. Player menus use the dark glass in either theme. Floating menus keep
  the page/video undimmed; their transparent backdrop retains outside-click dismissal.
- Phone: full-width bottom sheet, 1em top corners, 2.618em by .236em handle, 61.8% black scrim, at most 80vh. The sheet's
  flex child has min-height 0 and its list scrolls vertically, including on a short landscape phone; no entry is clipped away.
  Field-owned MUI Select and track lists remain anchored, never converted to sheets. Info and file-history popovers
  keep their own guide/anchor/width and are excluded from menu paper, caps and sheets.
- Opening/closing and reduced motion follow [shared-chrome.md](shared-chrome.md). No loops, no page-load motion.

Exceptions: the approved 40px phone row, 20em/400px TV height cap, 80vh phone cap, 1.4em icon, caption/trailing type,
1px dividers, opacity/shadow recipes, .135em keyboard ring, .964 menu scale, and half-sized handle geometry.

**TV response repairs (TVR7/TVR13, built, not accepted):** the top design dialog consumes Back before the player key handler. A player track submenu stays anchored to the visible Audio & Subtitles control and initially focuses its selected row; Back returns to the Audio/Subtitles choice when that chooser opened the list, while a selection returns to the player. Cancellation preserves the current track and does not reject the native player menu chain. Non-player action sheets retain their cancellation contract.

**Short TV alphabet (TVR7, approved by the user 2026-12-11 from the live proposal):** At viewport heights up to800px, the library alphabet scrolls inside its own20em cap, reusing this guide's TV menu height exception. Letter sizes and targets remain; keyboard focus scrolls the strip without moving the page. Code: `tvResponse.scss` under `jfmod-tvResponse`. Built, final acceptance pending.

**TVR13 empty selection (fix round 2, 2026-12-12, built, not accepted):** a player track list dismissed while none of its rows is selected (an Audio list whose current track is not listed) answers `null`, the same "nothing chosen" answer as the player's other menus, and the player's Audio and Subtitles handlers return on it without touching the track. It no longer rejects: the player's chain has no rejection handler.

**TVR13 dismissal delta (built; targeted Chromium/Chrome retest passed 2026-12-11; physical-TV acceptance pending):** More submenus return to More on Back and do not apply a native selection on dismissal. Audio/Subtitles returns to its chooser only when that chooser actually opened it; a direct single-list opener returns to the player. The second subtitle's list is a view of the Subtitles menu since ss.6.

**A select's list on the TV (sa.1, 2026-12-15, built, not accepted; no visual change):** a select drawn as a list (emby-select on the TV and webOS: the player's Subtitle Appearance fields) opens again: the More-item wrap reads any array-like item list, where a select's option collection threw before any list was drawn. OK on a row of an open design list picks it with the player's controls hidden too (the player's hidden-controls OK steps aside for `[data-design-dialog]`, which the design host carries instead of dialogHelper's `dialog` class). Back or an outside click on a select's list answers the select's unchanged value, never null, so the field keeps its value. Back in the Subtitle Appearance panel closes only the panel and brings the controls back with focus on More. Code: `idsOf` in `integration/moreMenuItem.ts`, `onOk` in `integration/playerTouch.ts`, `design/ActionSheet.tsx`, `components/playback/playerSubtitleSettings.js`.

**The Subtitles menu (ss.6, approved by the user 2026-12-18; built, not accepted, gate 1; it replaces ss.3's Style column):** the player's Subtitles list is one column with a title line and four views: the tracks, the second subtitle's (Dual Subtitles) and the Appearance of each (Size, Color, More Options). It is the one menu that changes its content in place: its width, left edge and foot stay. A menu may take keys before the dialog (`intercept` of `mountDialog`), which it uses for its title line, its slider rows and Back. OK on a menu's row never reaches the page: with its controls hidden behind an open menu, the TV player would take it as Play / Pause (ss.6). Values, keys and the panel: [subtitle-style.md](subtitle-style.md).
