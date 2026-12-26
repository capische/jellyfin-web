# Buttons and row actions

**The New Releases view icons (nr.t3/nr.t4, the user 2026-11-28: "3 icons", "phone layout OK"), built, not accepted:** three round
icon buttons, **Calendar**, **Posters** and **List** in that order (the user 2026-11-29), the action pill's `.dbtn`: Bφ² round
and 40 px at least, glyph Bφ¹, Bφ⁻³ apart; hover white 23.6 % (light black 14.6 %) with the design tip (`data-tip`). On Home, B after the row's count, they are
links into the page (none pressed). On the page they sit in one paper pill (Bφ⁻³ padding) and the current view is pressed
(`aria-pressed`, white 85.4 % with a `#101010` glyph; light `rgba(16,16,16,.854)` with a white glyph). TV: the primary Bφ⁻³
ring outside, no fill, no growth; the D-pad goes from the row's title through the three to the row. Phone (Home's row): the
count gives way and the three are 40 px with no gaps at the line's right end (an approved exception to the φ steps). Code:
`NewReleasesIcons` in `components/NewReleasesRow.tsx`, `design/newReleases.scss`.

**Play and its time, S · split row (the user, 2026-11-28; mockup `reviews/time-left/mockup/index.html?p=s`; the time's type and
Play from Start in More approved the same day: "A, keep play from start in ⋮"; one ink for both lines: "use the same color for
left as for ends"): built, not accepted, gate 1, computer only.** On a computer's series and movie title pages and the Home hero the action row is two card glasses on one
line. **Play's glass** holds the one-line Play/Resume pill (unchanged, above), then Bφ⁻¹, then the time as two stacked lines,
both Bφ^-0.5 (0.786 B) / 400 at 85.4 % ink (option A, one ink; it was B / 600 in full ink over Bφ^-0.5 at first): the length of
what Play will play (*24m left* part-way, else the runtime: *40m*, *1h 40m*), Bφ⁻³ over *Ends 11:21 PM*; tabular figures, line height 1, left-aligned and centred on Play; the glass's
padding Bφ⁻² round Play and Bφ⁰ after the text. The *Ends* time is the viewer's clock and moves on each minute; the hidden widest
lines (*8h 88m left*, *Ends 88:88 PM*) hold the width from first paint, so no time, minute or state moves anything, and with no
runtime the lines are empty with the width held. The time is from the item's own runtime and position (a series page: the
selected episode's, a season's and an episode's page too since ds.t29; a Home hero for a series, whose Play picks its episode later, has none); no new request. **The actions'
glass** stands Bφ⁰ after it, Play's glass's outer height (3.333 B + 2 Bφ⁻²), its ends inset Bφ⁻² + (3.333 B − Bφ²) / 2 so its
round buttons (Bφ² boxes, Bφ¹ glyphs) are concentric with them: the title page's trailer, Played, Favourite, More (a part-way
title's rewind is not here: it is **Play from Start**, first in More, [menus.md](menus.md)); the hero's
**More Info** (a text pill, Bφ² high, B / 600, Bφ⁰ padding) then Played, Favourite, More. **No file:** Play is Download as
today, with no time, alone in its glass (Bφ⁻² all round). The text is never a focus stop, and one focus row holds both glasses,
so the keys go Play → the next action across the gap.
**The TV, a tablet and the phone (gate 1 approved by the user 2026-11-28, "approve"; the phone's design "looks good" the same day;
built, not accepted, gate 2).** The TV has the same row at its own B (24.2 px at 1920 × 1080, 16.13 px at 1280 × 720) in its no-blur
glass; the D-pad goes Play → trailer (Home: More Info) → ✓ → ♥ → ⋮ and Back works as before. On the TV Home's More Info draws the round buttons' focus ring (Bφ⁻³, primary; ip.29, it had none). A tablet's page has the computer's
row on its own pill (Play and the round buttons 45 px, the pill's 0.382 em padding, the time at B's Bφ^-0.5); it fits at 768 px,
and at 1024 px the page is a computer's. **The phone** (mockup `?p=s&layout=phone&pt=inside&pa=2`): the time is inside Play, the
label then Bφ⁻³ then one small line, *5m left · Ends 11:21 PM* (*40m · Ends …*, *1h 40m · Ends …*), at Bφ^-0.5 (13.7 px) / 400 in
the label's ink at 85.4 % (#101010 on the grey and on the fill), stepping down to Bφ⁻¹ (10.75 px) where the row does not fit at
13.7 px; its widest form (digits as 8s, *Ends 88:88 PM*) holds the width; the pill is max(44 px, the two lines + 2 Bφ⁻²) and
keeps its fill. Play grows in its glass; ♥ and ⋮ stand in a second glass Bφ⁰ after it, as tall; Play from Start, the trailer
(Home: More Info) and Mark Played go to the top of More ([menus.md](menus.md)). No file: Download, one line, no time. Code: `PlayTime`, `resumeTicks` in `design/playParts.tsx`, `SeriesPlayTime` in `design/SeriesEpisodes.tsx`,
`PlaySmall` (the phone's line), `useInsideFit` in `playParts.tsx`, `TitlePill` in `TitlePage.tsx`, `Hero.tsx`; styles `.jfmod-split`, `.jfmod-inside`,
`.jfmod-glP`, `.jfmod-glA` (`titleTop.scss`, `_golden.scss`), `.jfmod-playTime`, `.jfmod-pin` (`_golden.scss`). It brings the time back beside the button, not in it: *Play in one line* below stands.

**The TV's pill keeps one footprint (TVR20; approved by the user 2026-12-12, "approve", on the mockup `reviews/tv-response/ux-mockup`, idea 2, with its departures 1 and 2; built, not accepted, gate 1, TV only).** On the TV's movie and series title pages Play's glass is the same size in every state of the page, so the actions' glass after it never moves: on its way, Play, Resume, Download, not aired, a file on its way, Retry ([title-pages.md](title-pages.md), TVR23). This replaces "Download alone in its glass, no time" on the TV; the computer, a tablet and the phone keep it.
- **The button** is as wide as the page's widest label, held by hidden copies: on a series *Download S8:E88* with the series' widest season and episode numbers as 8s (and *Download Special 88* when it has specials, its longest *Airs …* date, and *Not Downloaded* for a viewer who cannot download); on a movie with a file *Download*; on a movie with none *Downloading* (the widest word its place can show). The icon stands in the widest icon's box (Download's cloud, Bφ¹), so the words start at one place.
- **The two small lines** are always there at their held width (*8h 88m left*, *Couldn’t play*; *Ends 88:88 PM*, *Not Downloaded*): the time with something to play; the runtime over **Not Downloaded** for Download; the runtime over **Unaired** for an episode not aired; empty on its way. The glass keeps its Bφ⁰ end in every state.
- **On its way** (a movie with no file before its download's state is read): the button's place is a quiet **slot**, white at **φ⁻⁴ (14.6 %)**, no words and no spinner, not a focus stop. The ring starts on the first action (Mark Played), stays on whatever the viewer moved to, and goes to the button when it arrives only if the remote was not touched.
- **A label that is not a button** stands in the same place, outlined: a **Bφ⁻⁶ line of white at φ⁻² (38.2 %)**, ink at **φ⁻¹ (61.8 %)**, not a focus stop: **Airs 19 Dec** for an episode not aired (a button with `aria-disabled` before), and, beyond the mockup's drawn states, the download block's own word while a movie's file is on its way (**Downloading**, **Queued**, **Stalled**, **Importing**, **Failed**, **Unaired**) and **Not Downloaded** for a viewer who cannot download.
- A movie with no file whose page has no download at all keeps the one pill, as before.

Code: `TvPill`, `TvMainPlace`, `seriesPillState`, `moviePillState` in `TitlePage.tsx`; `PillLines` in `playParts.tsx`; `.jfmod-pillT`, `.jfmod-slot`, `.jfmod-quiet`, `.jfmod-mi` in `tvResponse.scss`; `data-jfmod-no-download` set by `NativeEntryDetails.tsx` ends the slot when no download will come.

**Play in one line (ds.t20): the user's review of the production copy, 2026-11-26, built, not accepted.** "The length in buttons -
remove it, movies have in details and episode got in the bottom part": Play and Resume carry no second line any more (no time
left, no *Ends*, no runtime) on any title page, on every layout, and Download likewise; the button reads only *Resume S3:E1*,
*Play S2:E4*, *Download S1:E1*, *Play* or *Resume*, keeps its progress fill, its 3.333em pill and its approved minimum width
(s4, `.actbar .play`), and its width follows from the label, the hidden "… 88" holding it still from episode to episode (the
Bφ^4.5 floor that kept the *Ends* line whole that morning went with the line). The code stays *S2:E3* (`episodeCode`; *S2:Ep.3*
was tried on the copy the same day and the user kept *S2:E3*). Where the paragraphs below describe the small line (*8m left ·
Ends 3:42 PM*, *Play over Ends 11:00 PM*, the TV's 85.4 %), this one wins. With a file the title page's pill holds no round
cloud: More has **Get Another Quality**, after Download All or Add to Playlist (the user's choice of 2026-11-26;
[title-pages.md](title-pages.md)). **Home's hero Resume shows where it
stopped** (the user, 2026-11-26): the title page's progress fill on the hero's Play, the same rule and values (`PlayFill`,
`playPercent`: only while the item is part-way and not watched; the button filled from the left to position ÷ runtime in
`#00a4dc`, its label drawn again on it in `#101010`); the hero's label keeps its one line. The hero's **More Info** opens the title
page: an episode's series with that episode selected (`seriesEpisodePath`, as a Continue Watching card's name; the user, 2026-11-26),
a movie its page.

**Resume and the episode's code (ds.t20, variant B): approved by the user 2026-11-25 from live screenshots
(`reviews/dropdown-rethink/png/resume-b-*.png`), built, not accepted; it reverses "never *Resume*" of 2026-11-17.** The main
button reads **Resume** exactly when its progress fill shows (the title, or the episode on the button, part-way and not
watched; `playWord`, `partWay`), else **Play**. An episode is named by its code, as Netflix writes it: *Resume S2:E3* over
*8m left · Ends 3:42 PM*, a not-started one *Play S2:E4* over *22m · Ends 10:49 PM*, one with no file *Download S1:E1* over
its runtime (a special: *Play Special 3*; `episodeCode`). A movie: *Resume* over *24m left · Ends 9:36 PM*. Home's hero Play
follows the same rule (*Resume S2:E3*, *Play S2:E4*, *Resume*, *Play*), and so does Play on the older episode and other title
pages (*Resume* / *Play*). The accessible label is the same words (an episode's with its own name: "Resume S2:E3, Bad News").
No new sizes: the label stays at B / 700 and the small line at Bφ⁻¹ / 600, as below; the hidden width-setter is the same
words with episode 88. Where the paragraphs below say *Play Episode 7*, "never Resume" or "Season 1 · 24m", this one wins.

**Play in two lines with its progress (ds.t20, option E): approved by the user 2026-11-15/16, REVIEW.md rounds 6 to 6c, built, not
accepted, computer only.** On a computer's series and movie pages Play keeps its 3.333em pill and `.epc` two lines (the small line
Bφ⁻¹ / 600 at 61.8%, Bφ⁻³ under the label; on the TV's title page 85.4 % on the unfilled part too, as on the fill: polish P2,
approved by the user 2026-11-21). Series: *Play Episode 7* over *49m · Ends 10:49 PM*; part-way still *Play Episode 7*
(never *Resume*, the user 2026-11-17) over *32m left · Ends 10:32 PM* (*1h 12m left* over an hour), no season; playback resumes
from the saved position. Movie: *Play* over *Ends 11:00 PM* (its runtime is on the facts line); part-way *Play* over *52m left ·
Ends 9:36 PM*; its small line sets the width (`.jfmod-playE`); the accessible label is *Play* too. On the remote and the
keyboard the Play row is a stop with Left and Right along its buttons, each with a Bφ⁻³ primary ring (none after a click); on
the TV a focused round button shows that ring alone, with no blue fill and no growth, its icon and ground unchanged (the user,
2026-11-18: "selection on TV should be circle not fill"; on every TV page, below). The time is the locale's
(24-hour where it is). **Progress fill:** only while the title, or the episode on the button, is part-way: the button's own box
filled from the left to position ÷ runtime in `#00a4dc`, the label drawn again on it in `#101010`, its small line at 85.4%
(`PlayFill`, `.jfmod-playFill`, clipped with `clip-path`). No separate *Ends* beside the pill. The TV's title page has the same Play at the TV's B (below); phone and tablet keep ds.t18.

**Video row actions moved to More (ds.t12): approved by the user 2026-11-07, built, not accepted.** A Video list row has no
History, Keep or Remove buttons any more, on every layout; they are the title More menu's Selected Version entries
([menus.md](menus.md)). The `data-jfmod-file-history|pin|remove` hooks are gone; the entries are
`[data-ds-actionsheet] .mi[data-id="jfmod-version-history|keep|remove"]`. Text below about the Video row's round actions is history.

**Golden action pill (ds.t10): approved by the user 2026-11-07, 18px base, built, not accepted.** Title head, computer layout only:
values in [title-pages.md](title-pages.md) (Play s0 words and min width s4, icon buttons s2 with s1 glyphs, pill padding s-2 on every side so the ends nest;
Play's 3.333em / 3em / 85.4% and the 40 px minimum kept). **The TV's title page draws the same golden pill at the TV's B** (`.jfmod-titleE` is set on a computer and the TV; B = 24.2 px at 1920 × 1080, 16.13 px at 1280 × 720): Play *Resume S3:E1* is 267 × 81 at B = 24.2, its side padding B and corners 3B, following B, and the remote's focus is the primary Bφ⁻³ ring (5.7 px), no white ring and no growth (the older 1.08 growth on `.play.focus` is gone,
the user 2026-11-26, so a movie's Play is the size of a series') (checked on the build of 2026-11-26). Phone and tablet keep the values below (Play 3.333em high with 3em corners at their root: 45 px, 40.2 px corners, 13.4 px side padding).


**Series main button names its episode (ds.t18): approved by the user 2026-11-08 (first look on beta), built, not accepted.**
On a series page the main button plays (or downloads) the selected episode, so it says which one in two rows:
"Play Episode 3" (or "Download Episode 3") at the button's size, 700, then "Season 1 · 24m" at the layout's s-1, 600, in
61.8% ink, s-3 apart, inside Play's 3.333em height (`.play.epb > .epc`, in `_ds.scss`, every layout; on the computer the
button's size is s0; mockup `reviews/episode-play-button/`). A phone has no room for the words and every action, so there the
button keeps its width and the pill scrolls sideways; a button it brings into view (hover, focus) keeps the bar's .382em inset
on its side (`scroll-margin`, the user 2026-11-23: the More button's hover sat flush with the bar's edge). Specials read "Specials"; no runtime
leaves just the season. A hidden "Play Episode 88" sets the width, so the button and the icons beside it hold still from
episode to episode. No title in the button (the user chose it over options A and B): the episode's own name is on its
card in the rail, in the hover hint and in the `aria-label` ("Play Episode 3, On The Pull"). An unaired episode keeps
its "Airs …" button.

**Status: approved 2026-11-06, D288–D295, built, not accepted.** Computer first look only; phone/TV specifics and full acceptance follow the user's first look. These values supersede the older presentation notes below.

**Prowlarr disconnect (no Remove Prowlarr button):** approved by the user 2026-11-07 ("Approve", ds.t9); built, not accepted, gate 1 on beta.

## Download and Watched (D288–D295)

Every release-start action now says **Download**, including card tips, row actions and More. The picker retains its own
**Get a Release** dialog title; **Get Another Quality** is unchanged. A missing title's eligible pill starts with a blue
`.play.mainb` cloud and Download label, replacing Play, without a second cloud or a status line underneath.
Existing 0.382em pill padding, 3em icon boxes and labelled button minimum 6.854em remain.

On a computer, a played Watched button uses `data-tip` and the same `aria-label`, never native `title`:
`Watched <medium locale date>` plus ` · N times` from `PlayCount >= 2`. Data is `UserData.LastPlayedDate` and `PlayCount`;
format is numeric day, short month, numeric year. No date: Watched. Unplayed: Mark Played. Applies to title pill, card pill,
episode rows and Home hero. The metadata line also shows the date and count, per the user's build brief.
TV Enter and phone tap still toggle immediately (Series/Season still confirm under D281); there is no new date interaction.
Shared date copy: `utils/watched.ts`; native command-host rows reuse `integration/watchedHint.ts`'s batched read.


**Status — D281, approved by the user, 2026-11-06; implemented, live acceptance pending:** Mark Played and Mark Unplayed
on a Series or Season ask first on every design surface: the card pill, title action bar, title-page poster actions and Home
hero. Movie and Episode actions remain immediate. Confirmation awaits the captured item/direction mutation and its existing row refresh;
Cancel, Close, Escape and remote Back change nothing. Retained `.btn.kf` and `.rb.foc` rings are suppressed in pointer mode outside TV
(review fixes, 2026-11-06; built, live acceptance pending). Upstream context menus keep their own behavior. See
[shared chrome](shared-chrome.md) for the dialog and count rules; code: `hooks/usePlayedAction.ts`.

**dsD (2026-11-04), built, not accepted:** title pages use source `actbar/play/dbtn`, row `ib/rb`, and disclosure
`dsc/opn/er` through the design components. Original commands, permissions and busy/refusal guards remain. Real buttons add
focusable/ARIA semantics without upstream visual components; native Played/Favourite controls retain their original calls and
source primary active ink. Per-file History/Keep/Remove act on the same binding. [Full implementation and CSS delta](../dsD.md).

**dsC (2026-11-04), built, not accepted:** `design/Controls` ports the three source `.btn` kinds and dialog shell. Shared confirmations/prompts, queue removal and Remove After Watching use these native controls. The removal plan and immediate retention-save handlers are unchanged; source switch markup replaces the blocklist checkbox. Admin settings/wizard and unported custom content retain their existing controls. [Scope and CSS delta](../dsC.md).

**Add to Library in the split row (ds.t26, approved by the user, workspace `reviews/add-to-library/mockup`), built, not
accepted:** on the Add to Library page ([title-pages.md](title-pages.md)) the main button is Add to Library (blue, the plus),
alone in Play's glass with no time (`.jfmod-glP.nf`, Bφ⁻² padding all round) and no actions' glass; on a phone the split row's
glass runs across the row with Add in it (`.jfmod-split.jfmod-inside`), as the library phone's Play does with no actions beside it.

**rd3 title action pill (approved rulebook §§5/7, built, not accepted):** `.jfmod-titlePage .mainDetailButtons`
is card glass, 3em corners and .382em padding, icon boxes 3em/glyphs 1.6em. Play carries its existing localized
Play/Resume title as a visible label, minimum width 6.854em, white 85.4%/dark ink (light: dark 85.4%/white),
and grows across the phone. Press .96 in .146s; no scale with reduced motion. Every existing action remains;
rare extra actions wrap. Missing movies' existing Download becomes the blue labelled main action in this
pill; its duplicate raised button under the head is removed, and queue status stays there. Add to Library stays
blue, and stays busy on its page until the title's library page opens (TVR28, [spinner.md](spinner.md)). The Played countdown and primary kept infinity remain on the tick. History/Episode Retention keep their real
closed disclosure buttons, with a decorative Material chevron rotating .382s (.146s TV, instant reduced motion). See [title pages](title-pages.md).

**rd2 current presentation (approved redesign D225–D227, built, not accepted):** outside Dashboard, `/catalog/settings` and
its setup wizard, `shell/sharedChrome.scss` draws all labelled buttons as 2.7816em pills (1.3908em corners), side padding
1.618em, 1em Title Case labels. Main: primary/white 700, hover #19b4ea. Other: transparent/.09em neutral outline/600,
hover 12% tint. Destroy: #c62828/white 600, hover #d84343. Disabled labelled buttons: no fill, hairline, 61.8% ink.
Keyboard focus: .15em primary ring .15em off the pill, on `.btn`, the action pill's and the player's `.dbtn` and `.play` and a link; a round `.ib` and a card's `.disc` draw the card pill's .135em ring (ds.t7, built, not accepted). Nothing the design draws shows the browser's own ring. A click never leaves a ring, even after a key press: on a computer the rings show only until the next pointer press (`.ds-pointer`, set on pointer down and cleared on a key; the user, 2026-11-06). TV: .16em ink ring, 1.08 growth, other filled primary; destroy stays red. **The round icon buttons of an action pill** (`.actbar .dbtn`: Home's hero, the title, season, episode and browse pages, the library toolbar, the player's controls) take the primary Bφ⁻³ ring outside the button on the TV, with no fill and no growth, their icon and ground unchanged (the user, 2026-11-18, "yes" to the ring on all pages; `_ds.scss`). In the light theme on the TV (not webOS 6 and earlier) the action pill is the white glass with dark icons and Play is the computer's dark Play; a title page's main button focus ring is the primary there, not white ([card-glass.md](card-glass.md)).
Press .96/.146s, tint .236s; instant focus on TV and no press transform with reduced motion. **On the TV, OK shows the press (TVR22; approved by the user 2026-12-12, "approve", on the mockup `reviews/tv-response/ux-mockup`, idea 6; built, not accepted, gate 1):** the browser draws `:active` for a pointer and for Space, never for Enter, so the shell dips the focused control to .96 on the key's own frame and lets it go after .146 s (`showPress` in `shell/dpadModals.ts`, class `jfmod-pressed`, the transform inline). It covers every focusable the remote can press (buttons, tabs, cards); a control that is already placed by a transform of its own is left alone, as is a text field. On a title page's track control the dip ends as its list opens, since the list stands inside it (ip.7, [track-dropdown.md](track-dropdown.md)). A held OK is one press (TVR16). Row actions retain their existing
40px sizes and glyph state; TV uses the white double ring (.12em paper gap + .16em white = .28em outer shadow), no scaling,
including the Video row's History/Keep/Remove. Refused actions keep their focus stop. The removal dialog's safe outcome is
now outlined; its outcomes remain full-width. Other specialized content/layouts below remain. See [shared chrome](shared-chrome.md).

**Status:** user rules 2026-10-07/08 (three button kinds, Title Case, round icon-only row actions), applied across the
settings area, the Dashboard page, the detail page and the dialogs. Settings › Trakt's red Disconnect (`link_off`) and the
group-title disclosure: user approval 2026-10-29 ("Round red icon is fine, go ahead with Trakt build"; decisions D67, D72,
D74, mockups `reviews/phase13/mockups-v2`); Activity's per-title rows, hint and the main **Connect Trakt**: user approval
2026-10-29 ("looks good"; D125–D130, mockups `reviews/phase13/mockups-v3`); since Phase 14 Connect Trakt shows the device code
inline instead of opening the Trakt plugin's page, the red **Turn Off the Trakt Plugin** and grey **Restart Jellyfin Now** join
the stock-plugin row, and Advanced uses the group-title disclosure (user approval 2026-10-31, "A B C mocks are good", D187,
mockups `reviews/trakt-native/mockup`); Activity as a full-width group header with a
Material chevron and its count, the pinned day bands and the time column: user approval 2026-10-30 (D153–D155, D159 option A,
D162; mockups `reviews/phase13/mockups-v4`); the rows' direction mark in place of the state dot: user approval 2026-10-30
("Trakt glyph accepted too"; D182, mockups `reviews/phase13/mockups-v8`, guide [trakt-direction-mark.md](trakt-direction-mark.md)); the
phone's file-row and pending-entry actions at 40 px: user approval 2026-11-01 ("Phone Video Dropdown - accepted, go implement it."; D197,
mockup `reviews/video-dropdown-phone/mockup/`), built 2026-11-01, gate 1. Record: [UX.md §12.1](../../UX.md) (the authoritative
wording) and PHASE7 *Settings buttons: three kinds*. Code: `settings/settingsWidgets.tsx` (`IconAction`), `settings.scss`,
the detail page's `fileChooser.scss`, the picker's `releasePicker.scss` (`.jfmod-releaseAction`). A poster's actions are not row actions: they sit in its
foot pill, 2em each ([poster-card.md](poster-card.md)).

## Three kinds of button, all the size of Save

| Kind | Colour | Use |
| --- | --- | --- |
| main | blue, the primary `#00a4dc` | the one main action of a view: Save, Add Profile, Continue, Download |
| other | grey | everything else: Cancel, Add Predefined Profiles, Cancel Download, View Queue as a button |
| destroy | red, the error `#c62828` | Remove, Search Again after a failure, Replace in the picker, a confirmation's destructive action (Disconnect) |

**Prowlarr has no remove button** (the user, 2026-11-07, ds.t9): emptying its address, clearing its key with the red bin and
pressing Save asks **Disconnect Prowlarr?** in the settings confirmation ("The indexers synced from it are removed. Indexers
added by hand stay, and grabs keep their recorded source name.", Cancel and a red **Disconnect**); a key cleared while an
address stays says to empty the address too. Saving another Prowlarr's address (another scheme, host, port or path) replaces the
old one's synced indexers with the new one's at once, and says so beside Save: "Saved. The old Prowlarr's indexers are removed
and 7 indexers synced from this one."; a failed sync says it at the top with its code.

Labels in **Title Case** (a short article, conjunction or preposition stays lower case unless first or last: *Add from
TMDB*, *Import and Seeding*); product names keep their spelling. Help, status lines, field labels and notices are sentence case.

## Row actions are round icons

- Every action of a list row (indexers, quality profiles, path mappings, a profile's quality order, the file chooser's
  rows, the picker's rows) is a round icon-only button with a target of at least 40 px. On the signed-in pages the design's
  `.rb` keeps the mockup's visible 2.5em (37 px at a computer's 14.88px root), and its `::before` makes the target 40 px
  (ds.t7, 2026-11-05). Otherwise **2.5em** in the mod's own rows, **2.7816em with a
  1.6696em glyph on upstream's `.listItem` rows** so it matches Played / Favourite / More beside it. On the phone the Video
  list's file rows and the pending entry's X are **2.7816em with a 1.39em glyph** (D197): 2.5em at the phone's 14.4px root is
  36 px, under the minimum. Transparent, like
  upstream's round icons; grey by default, red for a destructive one (bin, cross), the primary for a kept pin.
- Each has an `aria-label` and a Title Case tooltip that name the row it acts on: *Remove Prowlarr 1337x*, *Keep the 1080p
  file*. Icons: Test `network_check`, Edit pencil, Remove red bin, Make Default `star_border`, Move Up / Move Down arrows,
  Fix `build`, Rebind `link`, Disconnect red `link_off` (Settings › Trakt's account row: *Disconnect Trakt for oleksii*, then
  the settings confirmation), Keep `push_pin`, History, Add +, Replace the circular swap. An (i) that explains a short state
  (`InfoOutlined`, in the state's colour) is [info-tip.md](info-tip.md).
- A refused action (nowhere to move, busy, blocked) uses `aria-disabled`, never `disabled`, so the D-pad keeps its place;
  it dims to 45 % and its tooltip says why.
- State lives in the glyph, not in a badge: a working icon animates its own glyph (transform or opacity only), a passed one
  turns green, a failed one turns red and changes shape. Reduced motion stops the animation and dims the glyph instead.
- The hover tint and the focus ring are drawn on the whole round button, never on a smaller circle inside a bigger hit area
  (user, 2026-10-29: the file chooser's 1.75em icons with an invisible 2.5em circle let the tilted pin fill its tint; D107).
- On the TV each icon is a focus stop with the white double focus ring; the arrows walk a row's icons left to right.
  Indicators (the download mark, the file-state marks) are **not** buttons and take none of this.

## A status beside its action

**Status:** approved by the user 2026-11-07 (ds.t9, the Ratings and Prowlarr mockup `reviews/ratings-settings/` in the workspace,
and "the sync line moves next to Sync Now"); built, not accepted. Code: `settings/settingsWidgets.tsx` (`useSavedNote`,
`SavedNote`), `settings.scss` (`.jfmod-savemeta`, `.jfmod-saved`).

- A button's outcome or state is a short muted line **right after that button**, not a notice at the top of the card: the
  secondary text at 0.9em (`.jfmod-savemeta`), sentence case.
- **Saved.** beside Save, in every settings section with a Save (and Prowlarr's card): a small green check (1.236em,
  `#81c784`, light `#2e7d32`) then the save's own words ("Saved.", or "Saved." and what to do next). It goes at the next edit in
  that card (a typed value, a switch, a ticked box, a picked option, a row's move). A section that saves as it changes and has
  no Save (Interface) keeps its notice.
- The sync line beside **Sync Now**, in the Indexers section's bottom bar with Prowlarr's Save: "7 synced indexers · last sync
  …", with the outcome added only when it is not ok; updated after a sync; on a narrow window it wraps under the buttons.
- Errors that need action (a refused save, a conflict with its Reload) stay where they are, at the top.

## A disclosure in the group title's look

A group that is closed by default (the picker's **▸ 12 Rejected**, Settings › Trakt's **ACTIVITY**) opens from a flat
button in the group title's look, not from a raised button: `flatButtonClass()` plus the surface's own class, `aria-expanded`,
a leading chevron, the title in small capitals (0.8em, weight 600, letter-spacing 0.06em) and a short text after it in the
secondary text (0.85em). Its contents follow it; a long list goes in the settings `ScrollList` (a focus stop on the TV whose
arrows scroll it; Activity raises it from 17em to 23em). Not remembered between visits.

The picker's ▸ Rejected keeps the ▸ / ▾ text chevron in its own `aria-hidden` span and the stock focused-button fill on the TV.

Settings › Trakt's Activity (D153, D154) is a group header in its own space:
- 1.2em under the export row, never pulled over its divider.
- The whole column's width is one flat button (0.55em by 0.6em padding; its text lines up with the rows above).
- Material `ChevronRight` (1.35em, the text colour) turns a quarter down when open (0.15 s; none with reduced motion).
- Then **ACTIVITY** and, after a dot, the count: "12 titles in the last 30 days", the same words open and closed.
- On a computer: a quiet full-width `--jf-palette-action-hover` fill under the pointer and on keyboard focus. The text keeps
  its colour (not the flat button's cyan).
- On the TV: the stock cyan fill across the row with dark text and chevron, without the stock 1.2 zoom.

Activity's rows (D125, D130, D162) are one line per title:
- The time comes first, in its own right-aligned 4.6em column with tabular figures, then the direction mark in its own
  1.05em column ([trakt-direction-mark.md](trakt-direction-mark.md), D182), then "**Title** S02E04 · action", tightened to
  0.42em. A failed row's action is red.
- On the phone the time, the mark and the title share the first line and the action goes under the title.

Each day is a `.jfmod-traktDayGroup` (D159): the day in title case at the row's size, weight 600, primary text, on a band a
shade lighter than the section (the paper colour with a 7 % veil of the text colour; 0.4em by 0.6em padding, 0.2em corners,
0.9em above). The band is pinned (`position: sticky`) at the top of the list while its titles scroll under it, and leaves
with its group.
Code: `ReleasePickerDialog.tsx` (`jfmod-rejectedToggle`), `TraktSection.tsx` and `settings.scss` (`jfmod-activityToggle`).

## A warning on a row's title line

**Status:** approved 2026-10-25 (user, Prowlarr slow-setup label, revision 3 of `reviews/prowlarr-slow-hint/` in the workspace; the
title line, and sentence case in the picker). Built in P4.FU27 (built, not accepted). Code: web `components/SlowSetup.tsx`
(`SlowSetupGroup`), `components/slowSetup.scss`; the Dashboard page's `slowSetupLabel()` in `configPage.html`.

- A row that needs a warning which is not a failure (today only an indexer on Prowlarr's slow default `1337x` definition) gets it
  **on the name's line**, never a third line: the group `⚠ Slow setup · How to speed it up` sits **0.5em** after the name at
  **0.85em**, weight 400, the separator ` · ` in the secondary text colour (`.jfmod-indexerSlow`).
- **The warning** (`.jfmod-slow`): Material `Warning` (the filled triangle; an inline SVG with the same path on the Dashboard page),
  **1.15em**, `margin-right .25em`, `vertical-align -.2em`, `aria-hidden`; then the words in sentence case, weight **600**, in the
  warning amber: **`#f2b01e`** on the dark themes (the theme's starIcon, 8.5:1 on the row), **`#7a5000`** on light and Apple TV
  (5.8:1 on `#e8e8e8`). Amber, not red: red means failed, and this row works. The row's pill and icons do not change.
- **The link** is its own words, *How to speed it up*, in the links' look (primary `#00a4dc`, 600, underline on hover and keyboard
  focus), new tab, `noopener`; a focus stop like any link. Not the label as a link: a tooltip would have to say what it does, and
  touch and the TV show none.
- **Wrapping:** the group never breaks inside (`inline-block`, `nowrap`); when it does not fit beside the name it moves under it as
  one piece, and the name wraps as before, never cut.
- The link's address is the plugin's (`slowSetupHowTo` in `GET /Settings/Indexers`, one constant `ProwlarrSync.SlowSetupHowTo`).
  The picker's checklist shows the same warning as a link of its own: [release-picker-sources.md](release-picker-sources.md).

## Removing a download: one dialog, its buttons the outcomes

**Status:** approved 2026-10-29 (user: "looks amazing", the proposal of workspace `reviews/queue-remove-dialog/`; D118–D124 of
`reviews/overnight-2026-10-28/DECISIONS.md`). Built on `feat/queue-remove-items` (gate 1, not accepted). The close X, Escape on a
computer and the grey safe choice on open: user, 2026-10-30 ("Add to dialog X … it should be grey button as it has cancel action",
"Also add ESC to close the dialog"), `fix/queue-dialog-x-items` (gate 1). Replaces the 2026-10-26
Remove from Queue and Remove the Torrent. Code: `integration/queueActions.ts` (`removeWithDialog`, `queueRowActions`),
`components/removeDialog.scss` (`.jfmod-remove*`).

- **Where:** the Queue page's row menu, the picker's added-row X, a missing episode's *Cancel Download* and the pending entry's X
  all open the same dialog for the row's state. A held grab is cancelled without it.
- **The row action names the outcome:** *Cancel Download* (`close`) while anything downloads (queued, downloading, stalled,
  unknown, a pack too); *Remove* (`delete`, with *Retry*) for failed and blocked; *Stop Seeding* (`stop`) for a title in the
  library; none while it identifies, links or scans.
- **Anatomy** (the stock dialog's look in the mod's Inter, as every mod surface; the release name monospace; left-aligned): the action as the title (1.75em, 400) with the close X level with it on the right (the stock
  `paper-icon-button-light` with the material `close` glyph, 41 px, `.jfmod-removeClose`, its glyph on the buttons' right edge, a
  D-pad stop on the TV); the question about the title
  (1.1em: "Stop downloading The Matrix (1999)?", "Remove … from the queue?", "Stop seeding … now?"); the facts in the secondary
  text colour (`42% · 3.1 of 7.4 GB downloaded · nothing of it is in your library yet`; a failure `Failed: <reason>` in
  `#ff7b72`, light `#c62828`; *In your library* and a pack's imported episodes in `#81c784`, light `#2e7d32`); notes at .95em;
  the release name in monospace (.8em, 50 %, one line); *Blocklist this release* ("Later searches skip it."), a stock
  `emby-checkbox`, off; then one full-width raised button per outcome (`.jfmod-removeChoice`, `margin-top .9em`), each with
  its result under it as a `fieldDescription` (`.4em` above). Computer: 36em wide, `1.6em 2em 1.2em` padding; TV: the full
  screen, the column 50 %; phone and low resolutions: full screen.
- **Choices:** the destructive one red (`button-delete`, red under the pointer too), the safe one grey with `autofocus`. On a
  computer and a phone it stays grey when the dialog opens and turns blue only when the keyboard moves focus (`:focus-visible`);
  on the TV it carries the stock focus (blue, grown 1.2×). The X, Back on the TV, Escape on a computer and a click outside are
  the same as the safe one. It closes once: a second key, click, right-click or choice during the close animation is dropped. Focus returns to the opener (the row on the TV, its ⋮ or the opening button
  elsewhere), also after a refused delete asks again.

  | Row | Red | Others |
  | --- | --- | --- |
  | under way, `canDeleteFiles` | *Delete the Download*: "Transmission removes the torrent and deletes the 3.1 GB downloaded so far." | *Keep Downloading* |
  | failed or blocked, `canDeleteFiles` | *Delete the Download*: "… deletes its 7.4 GB." | *Keep the Files*: "… the 7.4 GB stays in the download folder." · *Cancel* |
  | seeding | *Stop Seeding*: "… removes the torrent. The film stays in your library." | *Keep Seeding* |
  | seeding, `canDeleteFiles` (ds.t31, 2026-12-23) | *Delete the Download*: "… removes the torrent and deletes its 7.4 GB." | *Keep the Files* · *Keep Seeding* |
  | anything else (part of it in the library) | *Stop the Download* / *Remove from Queue*: "… removes the torrent (and stops seeding the 2 imported episodes). No file is deleted." | *Keep Downloading* / *Cancel* |

  Seeding has no blocklist; its notes say when JellyfinMod stops it by itself (or "Automatic stop is off, so it seeds until
  you stop it."), that leaving earlier "can count as a hit-and-run" on a private tracker, and that there is nothing to delete
  (the seeding file is the library file's hardlink). Once the library has none of its files, its facts start *Not in your library any more*
  and the download may be deleted; when the plugin refuses that, *Keep the Files* and *Keep Seeding* stay, with its sentence, and nothing is said of the library beside it (built, not accepted). A row that cannot delete says why: "Its files cannot be deleted from here,
  because part of it is already in your library." (a pack adds what stays in the download folder). A pack's "2 of 4 episodes
  are in your library and stay there" counts only linked, scanned or bound episodes (and those blocked after their link, `binding_not_observed`), and shows
  only where nothing is deleted. A Replace adds "Your 1080p
  file stays.". A delete the plugin still refuses (`delete_not_allowed`) opens the dialog again without the delete, with the
  plugin's sentence as the note.

## Do not

- Put a text button inside a list row, or a labelled button where a row icon is the pattern.
- Invent a fourth colour or a smaller size; a secondary action is grey at Save's size.

**Tooltips (ds.t4, 2026-11-05, built, not accepted):** icon actions carry `data-tip` and `aria-label`, never `title`: the shared `[data-tip]::after` draws the rulebook's tooltip (paper, 0.618em corners, 0.382 s wait, 0.236 s fade, none on a phone or TV).
