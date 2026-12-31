# Poster card

**How a picture arrives (ip.21, the user 2026-12-23: "if image is loaded it's spitted out", "useful if it takes longer than 100ms to show, otherwise I see no sense in it"; built, on
staging for the user's look).** For every card drawn by `Cell` or `Poster`: its room is held before it comes, and it shows the moment the
browser has it, with no fade and no waiting for another picture. One that takes longer than 100 ms has its BlurHash in its box until
then: 16 × 16 pixels, one per picture, made in idle time and kept. It is left out when Display's BlurHash setting is off, and for a
picture without a BlurHash (TMDB's, the rows of a season's list, Search, New Releases' List and Calendar), which keeps its flat paper or
empty room. Code: `design/imageReveal.ts`.

**The TV's Posters view of New Releases (TVR25, a bug; the user: "approve the bug slice and speed fixes 2-5"; built, not accepted,
gate 1, TV only):** each poster fills its slot, a sixth of the row, as on the computer. Home's TV rule for a poster card's width
(`.jfds.dev-tv .cell.p`, a sixth of a row, `_ds.scss`) also reached the card inside the grid's slot, so each poster was a sixth of
its slot, 44 px wide (the user's "Calendar looks awful" on the G2). Code: one rule in `newReleasesPage.scss`.

**New Releases row (nr.t3, the user 2026-11-28; plan NEW-RELEASES.md, mockup workspace `reviews/new-releases/page.html`), built,
not accepted:** under Start Watching, the Home poster card unchanged in size, caption and actions, two kinds: a **season card**
(a season out in full the user has not started: the season's poster, else the series', caption `Season 3`, no unwatched count)
and an **episode card** (the latest aired episode not on disk: the series' poster, `S2:E6 · title`). The corner holds one mark,
the date `AIRED 24 DEC` (`.corner > .cmark.air`: card glass, Bφ⁻¹ caps at 600, Bφ⁻⁷ tracking; `'25` when not this year; the day
and month in the user's locale from the date's own parts, so a viewer west of UTC sees TMDB's day), in the Not Downloaded
cloud's place ([download-state-mark.md](download-state-mark.md)). A click opens the series page on that season (`inSeason`), or
on an episode card on its season's first episode not watched (`episodeId` = the card's `openItemId`, else its own; the user
2026-11-29). **Missed seasons** (the user, 2026-11-29): a card whose show has earlier seasons the user has not watched names
them all in its second line, `Season 3, 4` / `Season 3–7` (an en dash) on a season card, `S3, S4:E7 · title` /
`S2–S4:E7 · title` on an episode card (`seasonsLine` in `hooks/useNewReleases.ts`, through `BrowseRow.caption`); it then opens
the first episode not watched of the earliest missed season (`episodeId` = `openItemId`), a season card too. The disc is that same episode's (the user 2026-11-29): Download opens the picker for it (or the season pack), its
ring is its download, and Play plays it when it already has a file; the caption, the date, Watched and More stay the card's own
episode (`data-jfmod-download-id` on the cell names the disc's episode to the download marks, and `data-jfmod-nofile` is that
episode's file state).
**One card per show with Continue Watching:** a Continue Watching card that plays keeps its show out of this row; a show this
row shows takes the place of Continue Watching's placeholder next episode. The first 20 on Home, then the `All 24` tile
(paper, the next three posters fanned, `All N` at 1.618em 700, `N more` under it), which opens the page in List. Code:
`components/NewReleasesRow.tsx`, `hooks/useNewReleases.ts`, `design/newReleases.scss`, the `aired` field of `BrowseRow` in
`design/Cell.tsx`. The page's Posters view draws the same cards, unchanged, in one grid (six a row, four on a tablet, two on a phone),
newest first, with a month label in a band above each month's first poster (`.jfmod-nrSlot > .jfmod-nrBand > .jfmod-nrLab`,
B 600, the count Bφ⁻¹ at 61.8 % when the month has two or more; repeated plain at 61.8 % over the first poster of a row the
month goes on into; no hairline; never a focus stop). The user approved it on 2026-11-29 (workspace
`reviews/new-releases/posters-dense/mockup/`); it is built, not accepted. Values: [NEW-RELEASES.md](../../NEW-RELEASES.md).

**The centre disc while the title is on its way (ds.t16), approved by the user 2026-11-07, built, not accepted.** The disc
becomes the progress ring with the percent inside (series: a segment per episode and `3 of 12`), the corner download mark steps
aside while it shows, and a click on it opens the title; done closes the ring, checks, holds φ s and gives back Play or
Download. The series page's episode card on its way shows the corner download mark (not the Not Downloaded cloud) and the same
ring under the pointer. Values and states: [download-state-mark.md](download-state-mark.md). Search's library cards draw this disc
and the foot pill too ([search-card.md](search-card.md)).

**Series slider card (ds.t14), approved 2026-11-07, built, not accepted.** The series page's episode cell is this card's 16:9
cell at B: the watched tick outermost in the top-right corner, the Not Downloaded mark to its left; an episode not aired yet
shows only its date there, `AIRS 14 NOV` (card glass, s-1 caps, 600, s-7 tracking; no weekday, the year only when not this
one; no cloud). Selected: the 0.236em ring and a primary title. Hover on an aired episode with no file and nothing in flight:
the card's dim and its centred glass disc (3.236em, glyph 2em) with the cloud, which opens the release dialog for that episode;
none on an episode on its way (its progress ring will show that later). See [title-pages.md](title-pages.md).

**Home's rows on B (ds.t13), approved by the user 2026-11-07 (workspace `reviews/golden-pages/home.html`), built, not accepted.**
On Home a card's own font is B (`_golden.scss`), so its corners (Bφ⁻¹), marks, disc, foot pill, ring and caption follow the
scale and `--jfmod-scale`. Row titles Bφ¹ at 400, line 1, Bφ² above and B over the posters; posters Bφ⁵ and stills Bφ⁶ on a
computer and tablet, Bφ¹ apart (each cell padded half of that so the ring keeps its room), the first on the gutter. The phone
keeps 38.2 % and 61.8 % of the row, Bφ⁻¹ apart; the TV keeps 6 posters or 4 stills a row. Other pages keep the values below
until their own design is approved.

**Foot pill without Download (ds.t11), user 2026-11-07 ("too many download icons"), built, not accepted:** the foot pill is Watched, Favourite, More on every card that draws it (`Cell`, the title pages' cards). Download stays the disc of a card with no file; Download or Get Another Quality is in More: a native item's menu through `moreMenuItem`'s card items, a missing title's own menu (Download, More Info, View Queue). The pill still hugs its buttons and centres. The corner mark is unchanged. Code: `design/Cell.tsx`, `design/useCellModel.ts`, `design/TitlePage.tsx`.

**D284, approved by the user, 2026-11-06; built, live acceptance pending:** Continue Watching keeps a placeholder next episode (`IsPlaceHolder: true`) as the existing file-less episode card: Not Downloaded mark, Get a Release action, no Play and no watched-progress bar; the Home hero skips placeholders.

**Row motion — approved 2026-11-06, D290; computer Continue Watching built, not accepted.** After a card's Watched or
Favourite save succeeds, its glyph updates immediately and the row holds its cards until the server's refetched feeds and ordering dates settle. Compare native
item ids: outgoing cards fade to 0 and drop `0.618em` over `--d1` (`0.236s`); then survivors slide from their old horizontal
positions to their new ones (FLIP) over `--d2` (`0.382s`), while new cards fade in from `translateX(-1.618em)`. Both use
`--ease`, `cubic-bezier(0.236, 0, 0, 1)`. Only transform and opacity transition; no width, margin, gap or scroll animation.
No motion on first load, background refresh, unchanged ids or failed saves/refetches. Outgoing cards and their pill leave
keyboard navigation during the fade. Reduced motion swaps instantly. CSS transitions and a timer avoid `Animation.finished`;
no CSS `min()`/`max()`. Implementation: `design/Section.tsx`, `design/useRowMotion.ts`, `design/rowMotion.scss`,
`design/Cell.tsx`, `design/useCellModel.ts`, `components/HomeMergedRow.tsx`. An empty row disappears after its last card leaves.
**After first look:** other rows (including Favorites) and TV's `0.146s` leave + `0.236s` slide, any-key finish and focus to
the show's next episode at the front, otherwise the replacement slot. TV currently keeps its existing instant update.
Reference: workspace `reviews/design-system/guides/card-motion.md`, `ds6.js`/`ds6.css`, page `card-motion` (D290 supersedes its
proposal status). Physical webOS performance and the remaining layouts await acceptance.

**Status: approved 2026-11-06, D288–D295, built, not accepted.** Computer first look only; phone/TV specifics and full acceptance follow the user's first look. These values supersede the older presentation notes below.

## Watched date and Download (D288–D295)

The card's Download action reads **Download** (the disc, More); **Get Another Quality** is unchanged. In the card's More both sit in the
first group, right after the download item (Download All, upstream's Download), else after Add to Playlist, Delete last (the
user, 2026-11-26; [menus.md](menus.md)). Since ds.t11 (above) the foot pill has no cloud. On a computer its played check
shows the [shared design tip](info-tip.md), `data-tip` and matching `aria-label`, never native `title`:
`Watched <medium locale date>`, adding ` · N times` from 2 plays. Read the item's own `UserData.LastPlayedDate` and
`PlayCount`; no date says Watched, unplayed says Mark Played. No inferred date from a series' episodes.
Geometry, D281 confirmation and row refresh remain unchanged. Phone/TV cards add no date display or interaction.
Code: `design/Cell.tsx`, `design/TitlePage.tsx`, `utils/watched.ts`, `integration/watchedHint.ts`.


**Status — D281, approved by the user, 2026-11-06; implemented, live acceptance pending:** the Played pill asks before
changing a Series or Season, including the title page's season posters. Episodes and movies still toggle immediately.
Confirmation awaits the mutation for the item and direction captured at activation, preserving the row invalidation below;
cancellation makes no change (review fix, 2026-11-06; built, live acceptance pending).
The shared [confirm dialog](shared-chrome.md) owns the copy, server counts and safe TV focus.

**Card geometry fixes (2026-11-05, user brief), built, not accepted:** `Cell` and title-page cards use
`.jfmod-cardActions` to size the same foot pill to its actual buttons and centre it at 50% with a half-width translation.
Padding stays `0.09em` vertically (φ⁻⁵) and `0.236em` horizontally (φ⁻³), with the existing `2em` buttons and `1.618em`
corners. An entry without a Jellyfin item omits Played/Favourite (there is no item to save them against); More offers
**More Info**, opening its existing title page and its permitted management actions, plus **View Queue** while available.
Pending entries have no More. Native items retain their original permissions and delegated More menu.
`.jfmod-posterCell` clips each progress layer against the poster's full `0.618em` radius (φ⁻¹), keeping the existing
`0.28em` track (approved thickness exception), image corners and outer ring. The poster itself keeps visible overflow
for pill tooltips and focus rings. Styles: `design/cardRatings.scss`; no upstream styles change.

**Watched and Favourite answer at once (ds.t7, 2026-11-07, the user: "Fav … does not have the same animation and quickness as on Details page"), built, not accepted:** a pill's Watched or Favourite, and the Home hero's, turn on or off on the click (`design/useShownUserData.ts`), go back to the server's copy once the rows have read it again, and put the old state back if the save fails. The pill's buttons take the title page's press: scale .96, the .236s tint and transform transition (`_ds.scss`, `.hmenu .pi`). The hero's Watched and Favourite now say when they are on, blue as on the title page (`aria-pressed`).

**Watched and Favourite refresh their row (ds.t7, 2026-11-06), built, not accepted:** after the server answers, a pill's Watched or Favourite reads the row again from the caller's key and from the user's own feeds (`['User', userId]`: Resume, Next Up, Latest, Items), as the Home hero does. A Continue Watching episode marked played gives way to its series' next unwatched episode, or leaves the row when there is none; the row keeps its order, newest show first, so the next episode stands where the show now sorts. Before, only the caller's key was read and Home's rows changed only when the server's push came, seconds later or not at all (the user's report: the buttons did nothing).

**ds.t7 (2026-11-05), built, not accepted:** Start Watching (named Recently Added until the user renamed it, 2026-11-25) holds one shape: an episode there (`preferParentPoster`, the row's upstream option) draws its series' 2:3 poster, never a crop of its still, keeps the caption (series, then `S1:E4 · title`) and opens the episode. Continue Watching, Next Up and any row that asks for wide keep the 16:9 still; Favourites' Episodes and Search's Episodes stay stills in rows of their own. A season card (`Cell`: Start Watching, Favourites, Search) names its series, as the user approved: first line the series, second `Season 12 · 2018` (no year, the season's name alone), third unchanged; the poster stays. **What a Home card opens** (the user, 2026-11-26: "open either movie page or title page with accordingly selected episode"): a movie its page; a series its title page on the page's own pick; an episode its series' title page with that episode selected (`episodeId`); a season its series' title page on that season's first episode not yet watched, or its first when all are (`inSeason`, `seriesSeasonPath`). The disc and the foot pill keep their own actions; the rest of the poster and the caption open the page, Enter on the TV the same. Elsewhere a season card still opens the season's page. The series' own Seasons row is the title page's and keeps its plain caption.

**Review fixes (2026-11-04), built, not accepted:** More's Select eligibility and handler recognize `.jfds .cell[data-id]` as well as upstream `.card`, using the existing multiselect controller. Only the Primary Movies/Shows grid uses the fixed three-line caption: its View Settings omits Show Title, Show Year and Enable Card Layout. List, Thumb, Banner and the other image types render through upstream ItemsView with their original controls/settings.

**dsF sweep (2026-11-04), built, not accepted:** every user page now draws `cell`, so `cardDesign.scss` is deleted. A computer window under 600 px takes the phone's page (2 posters a row). `SectionContainer` draws `sect/rowt/rowx` on painted pages, so Suggestions, Genres and Upcoming rows match. Row and pill have no Info: the card or row itself opens the title.

**dsD (2026-11-04), built, not accepted:** title-page cards and person rows now draw source `cell > tile > post`,
`capt` with three fixed-height lines, and lazy images/fallback SVGs through `design/TitlePage.tsx`/`BrowsePage.tsx`. Original native
card nodes remain hidden data/command hosts. Hover/focus forwards the existing release lookup; body, Play and More keep existing
commands. TV has one card stop; its decorative disc/foot actions have tabindex -1. Native horizontal rows retain source cell
padding around the ring, visible poster overflow and no paint containment. LibraryCast's fetching and page-size-0 rule remain.
[CSS, source markup and runner inventory](../dsD.md).

**dsB (2026-11-04), built, not accepted:** HomeMergedRow now uses the same native `Section`/`Cell`, including three fixed caption slots, existing batched LibraryCast and its page-size-0 blank slot. Home uses its original merged feeds and actions. [Scope and CSS adapters](../dsB.md).

**dsA (2026-11-04), built, not accepted:** Movies, Shows and Favorites now draw the mockup's own `Cell` markup from `design/Cell.tsx`, scoped copied CSS, and `LibraryItems`/`LibraryToolbar`. The native structure is `.cell > .tile > .post` plus `.capt`; upstream card restyling remains only on surfaces outside this slice. Cast fetching and the page-size-0 blank third slot stay in `LibraryCast`. [CSS exceptions, retained behavior and validation](../dsA.md).

**Status:** approved by the user: rounded posters D214, D225–D226, the hover D216–D218, D227–D229, the disc D248, the grid and caption D260, the light glass
D258, D259, D262 (workspace `reviews/overnight-2026-10-28/DECISIONS.md`; rulebook [GUIDELINES.md](../GUIDELINES.md) section 5, Cards). Redesign slice 1: **built (not
accepted)**. Code: `components/cardDesign.scss`, `components/lightGlass.scss`, `components/LibraryCast.tsx`, one class and `LibraryCast` in `libraries/components/ItemsView.tsx`
(on the patch surface already). Upstream's `card.scss` and card components are not edited; these rules outrank theirs.

## Values

Base unit 1em (computer 14.88 px, phone 14.4 px, TV 20 px). φ steps named; exceptions are in rulebook section 9.

| Part | Value |
| --- | --- |
| Corners | 0.618em (φ⁻¹), poster and still |
| Hover ring | `0 0 0 0.135em` primary, follows the corners, no lift; in 0.382 s, out 0.236 s. Keyboard focus 0.236em (φ⁻³) |
| Keyboard on a computer or tablet | Tab onto the card shows its pill; a pill icon draws `0 0 0 0.135em` primary |
| Dim | black 23.6 % (φ⁻³), on the overlay's fill, with the ring. The overlay's own opacity stays 1: a parent fading its opacity cuts a child's blur off from the poster |
| Disc | 3.236em (2φ, 48 px at a computer), card glass, glyph 2em; hidden at rest, so a grid pays for no blur until hovered |
| Disc under the pointer | scale 1.146 (55 px), fill white 85.4 % with a `#101010` glyph, light theme `rgba(16,16,16,.854)` with a white glyph; 0.236 s; press scale 1.09 on 0.146 s; no ring; pointer cursor |
| Foot pill | Watched, Favourite, More (ds.t11, user 2026-11-07; Download is on the disc and in More); card glass, hugs its buttons, centred 0.382em above the foot, radius 1.618em, padding 0.236em on every side (even, the user 2026-11-07; was 0.09em by 0.236em); buttons 2em round, glyph 1.236em, hover tint white 23.6 %, light black 14.6 % |
| Phone | no hover, no ring, no overlay buttons: a tap opens the title |
| TV | the ring at 0.236em, solid disc (black 66 %) from `::after`, both instant; press 0.96 at once; no pill, no dim, no blur |
| Missing art | keeps the ratio box and upstream's fallback icon |

## The Movies and Shows grid

**How it comes on the TV (ip.71, built, not accepted):** the first two rows at once (ip.77; three before), then one row in each idle moment, about a second for a hundred cards; Back draws
to under the card it returns to. The posters of the next 1.618 screens load while the remote rests, and so do those of every row on Home, Favorites and Search. Nothing looks different. Favorites
comes the same way: two rows of eight cards, then the rows under them, then the cards past the screen, eight at a time. The menu of three (Watched, Favourite, More) is not built on the
TV, which never showed it; the TV's menu key opens the item's own (ip.74). Only Back returns to the card left; a link to the library opens at its first card.

Class `jfmod-libposters`, on the poster view of those two tabs only (`ImageType` Primary, not the list view); other views and Search keep their own. It overrides the view
settings for that view: 2:3 shape, title and year always on, no card layout.

- **Count**, by media query from a 16.18em target cell, stretched to fill: below 600 px 2; 600 3; 921 4; 1170 5; 1419 6; 1668 7; 1917 8; 2166 9; 2415 10; 2664 11; 2913 12. TV 6 at any size.
- **Cell:** padded 1em, with the gutter reduced by that 1em so a poster's edge sits on it. Phone: flush, 0.618em between cards.
- **Caption:** left-aligned, 0.382em under the poster, three lines at pitch 1.618, each cut with an ellipsis and holding its height when empty: title 700; year 400; the two lead
  actors at 0.854em and 85.4 % ink (1em on the TV).
- **Cast:** one read of the page's native ids (`fields=People`, 100 ids a request), never per title, because the plugin's combined browse has no People. Page size 0: not asked, the
  line stays blank (5000 titles would add about 20 MB). A title with no cast of its own, or no native item, shows its entry's cast if it has one (a series' regulars).

## Rules

- No `color-mix`, `inset`, `aspect-ratio`, flex `gap` or `min()`/`max()` in a rule the TV takes; the glass is behind `@supports`, solid black 66 % with white ink without it.
- `!important` only against upstream's own on `.cardOverlayButtonIcon`.

**The ring needs room:** the ring is drawn outside the poster, so a card must not contain paint. `cardDesign.scss` takes `paint` out of upstream's `.card:not(.show-animation)` containment; with it, a row's cards lose the ring's left side (the user's report, 2026-11-04).

**Marks are no controls (ds.t6, built, not accepted):** a download disc that opens nothing and the Not Downloaded mark keep the default arrow on a card whose click opens its page. The title pages' season cards draw the same pill as the grid: since ds.t11 Watched, Favourite, More, with Download on the disc and in More.

**Icon sizes:** the foot pill's glyphs are 1.236em (18.4 px on a computer) in 2em buttons, the disc's 2em. Each rule also sets `font-size: 1em` on the svg, because MUI's SvgIcon sets 1.5rem and an em width would count from that (the user's report, 2026-11-04).

**Corner marks (ds.t4, 2026-11-05, built, not accepted):** the count (or tick) and the file mark sit in one `.corner` row, top right at 0.225em, with the mark 0.183em left of the count. The count grows and pushes the mark along, so no count width can overlap it. The download mark `downloadMark.ts` paints goes into the same row.

**The TV's rows slide (ip.34, 2026-12-26; asked for by the user; built, not accepted, gate 1):** the focused card goes to the middle in 0.236 s on `cubic-bezier(0, 0, 0.618, 1)`, 0.09 s while the key is held, as the episode row does; a press during a slide goes on from where the row is. Drawn as a transform on `.scrollSlider` (`utils/rowGlide.ts`); no slide with reduced motion.

**Home rows keep their room (Instant pages, ip.2; approved by the user 2026-12-16, decision 4; built, not accepted, gate 1):** Continue Watching shows its loading cards while its only cards are placeholder next episodes waiting for New Releases, and every merged row shows them until the signed-in user and the API are known (before that its feed is off and reads as empty), instead of hiding and then pushing every row under it down when they arrive. Each merged row (Continue Watching, Start Watching, New Releases) remembers per user, in local storage, whether it had cards when it last settled (`jfmod-homeRows-<user>`, `useRowMemory` in `NewReleasesRow.tsx`): a row that was empty draws nothing while it loads, and a row that comes back empty is removed when its loading ends. On the TV Home is kept, not rebuilt, while a title page, the player or Search is open (Search: ip.18, 2026-12-22), so Back shows the same hero, rows and card in its first frame (`park`, `takeParkedHome` in `integration/homeTab.ts`).

**Home after a play (Instant pages, ip.7; approved by the user 2026-12-18; built, not accepted, gate 1):** when playback starts, Continue Watching is read again in the background, also on the computer, where Home is not kept, so Back shows the title that played first in the row and in the hero from the first frame. When playback ends only its progress is read; Start Watching, New Releases and the hero's newest title are read when the server says the play is saved. On the TV the cards are the same elements before and after. Jellyfin puts a movie in the row only from 5 % watched, and never one shorter than its five-minute limit. Code: `integration/queryClientEventHandler.tsx`.

**Loading cards (2026-11-25, built, not accepted):** a Home row's loading card (`CellSkeleton`, `.jfmod-loadingCell`) is as tall as the card that replaces it: 2B of empty room under its three loading lines (the caption's 2Bφ² less the lines' 2Bφ), so a row never grows when its cards arrive; the same 2B on every layout at its own B (measured: 36 px computer and tablet, 48.4 px TV, 34.8 px phone). **The TV's library grid too (TVR22; approved by the user 2026-12-12, "approve", on the mockup `reviews/tv-response/ux-mockup`, idea 6; built, not accepted, gate 1):** Movies and Shows stand at once with loading cards of the cards' own height (measured 532.5 px for both at 1920x1080), the same 2B, in `tvResponse.scss`; the ring is usable while they load and stays where the viewer put it, and goes to the first card only if untouched.
