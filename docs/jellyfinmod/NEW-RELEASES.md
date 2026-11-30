# New Releases on Home — plan

**Status 2026-11-28: built (not accepted).** The user approved the plan and the mockup (workspace `reviews/new-releases/page.html`)
and asked for the build overnight, with the gates run together for the morning test (no first look between slices, on the user's
instruction). nr.t1–nr.t4 are built on plugin and web `feat/new-releases`; the plugin scenario and the browser runner pass
(computer, TV 1920, phone 375); acceptance (§7) waits for the user's test on the production copy. Where the build differs from
this plan:

- One read serves the row, Continue Watching's de-duplication and the page: the web asks `limit=0&upcoming=true` once and the row
  takes the first 20 (the server sorts every card to cap them anyway), so the three never disagree.
- The page holds every card; only the Home row leaves out a show Continue Watching plays.
- Each card carries its Jellyfin item, so no second read; the season card also says how many episodes the season has.
- The List and Posters views group by the date the card shows (`airDate`); the row orders by `sortDate`, as planned.
- The Calendar's `+N more` opens the rest of that day in place; the List's download ring is the still's (the card's corner mark
  and disc), not a ring beside Download.
- The answer is kept per user on the server, and so are Continue Watching and Start Watching (the user, 2026-11-28: "also cache
  Continue Watching and Start Watching the same way"): both rows are built by the plugin (`/JellyfinMod/Home/ContinueWatching`,
  `/JellyfinMod/Home/StartWatching`, [API.md](API.md)) with the browser's former reads, and the browser builds them itself only
  when the plugin cannot answer. On the production copy (2026-11-28) both rows held the same cards, in the same order, from the
  plugin as from the browser.
- An episode card opens its season's first episode not watched (`openItemId`, the user 2026-11-29), and its disc (Download, the
  ring, Play when that episode has a file) and the List row's Download are that episode's; the card's date, caption, Watched and
  More stay its own episode's.
- **Every missed season** (the user, 2026-11-29): a card's season line names every season the user has missed, from the first
  with an aired episode after the furthest one played (on disk or not, specials left out) up to the card's own: a season card
  `Season 4`, `Season 3, 4` or `Season 3–7`; an episode card `S4:E7 · title`, `S3, S4:E7 · title` or `S2–S4:E7 · title`. The
  endpoint says so with `firstSeasonNumber` (only when below `seasonNumber`; an older web ignores it and draws the card as before),
  and `openItemId` becomes the first episode not watched, by season and episode, from that season up to the card's episode. A
  season card gets `openItemId` only when it names earlier seasons: it then opens that episode (`episodeId`), and its disc and the
  List row's Download are that episode's, as an episode card's; a season card that names only itself still opens its season
  (`inSeason`) and downloads its pack. The line is the same on Home, Posters, the List and the Calendar (`seasonsLine`); the List
  keeps `all N episodes` and the Calendar `N episodes` only for a single season, a range keeps its date alone.
- **Posters as one grid** (the user approved the redesign on 2026-11-29; workspace `reviews/new-releases/posters-dense/mockup/`):
  the Posters view no longer draws a heading and a grid per month, which left most rows half empty. Its cards run in one grid,
  newest first, at the same columns (six on a computer and the TV, four on a tablet, two on a phone) and the same cards. Every
  cell keeps a label band above its poster, so the rows line up. A month's label (B, 600) sits over its first poster, wherever in
  the row that falls, and spans that month's cells in the row; it carries the count (Bφ⁻¹, 61.8 %) only when the month has two or
  more releases. When a month goes on into the next row, that row's first cell repeats the month's name, plain, at 61.8 % and
  without the count. The year is written as the corner mark's, `November '25`, with none for the current year. There is no
  hairline under a label, but its room stays (Bφ⁻² + Bφ⁻² from the label to the poster), and Bφ¹ above the first band. Labels
  are text, never focus stops, so the TV's D-pad moves through the grid as before. The filters work out the labels again for
  what they show. The column count comes from the layout (`DesignContext`), the same one that sets the cells' widths, rather
  than being read from the laid-out grid as the mockup does.
- On a phone the page's header has no back button (the phone's own back and the bar lead out): with it, the title and the
  switcher did not fit one line at 375 px. The switcher's icons there are 40 px with no gaps, as the row's header.

**The request (the user, 2026-11-28):** "New Released - the goal of it - the section under Start Watching and it will have
TV Shows that I have watched and they got new seasons or started showing new episodes. I think if there is a full seasons
release - one card for it, if new season with non-full episodes show the last not-downloaded aired episode. This section
will have labels like "Aired 24 Dec" (if year is different, than current add year as YY). For full seasons - date of season
release OR first episode if season release is not available"

**Read for this plan:** web `main-items` ([HomeMergedRow.tsx](../../src/apps/modern/features/jellyfinmod/components/HomeMergedRow.tsx:81),
[homeSections.ts](../../src/apps/modern/features/jellyfinmod/integration/homeSections.ts:94),
[useCellModel.ts](../../src/apps/modern/features/jellyfinmod/design/useCellModel.ts:117),
[useContinueWatching.ts](../../src/apps/modern/features/jellyfinmod/hooks/useContinueWatching.ts:63),
[entryLinks.ts](../../src/apps/modern/features/jellyfinmod/utils/entryLinks.ts:14),
[SeriesEpisodes.tsx](../../src/apps/modern/features/jellyfinmod/design/SeriesEpisodes.tsx:61)). For the plugin I read the newest
line, `fix/stub-cleanup-own-folders` (2026-11-26, the worktree `plugin/.claude/worktrees/prodcopy-build`). Plugin `master` is
older (October) and has neither `EpisodeListPreloader` nor `PlaceholderItems` (checked with `git grep` on `master`), so this plan
does not describe it.

## 1. What the row is

New Releases is a row of TV shows the user has watched that now have something new they do not have yet. It sits directly under
Start Watching. Start Watching lists what is on disk, newest first. New Releases lists aired episodes and seasons that are
**not** on disk, for the shows this user follows. Each card is one of two kinds:

- **Season card:** a season that is out in full and that the user has not started. The card stands for the whole season and
  carries the season's date.
- **Episode card:** a season still airing (or one the user has already started). The card shows the **latest aired episode not
  on disk** and carries that episode's date.

Each card has a corner label, `Aired 24 Dec`, or `Aired 24 Dec '25` when the year is not the current one.

## 2. Which shows qualify, and what is "new"

All of the following rules are evaluated per user, from Jellyfin's own played state. Plays that the stock Trakt plugin imports
are saved through `IUserDataManager` as ordinary Jellyfin plays, so they count as well.

1. **"I have watched" the show:** the user has played at least one episode of it, specials left out. The plugin already reads
   this as `LibraryAccess.LastPlayedEpisode(user, series)` (P4.FU3, next-up priority), which returns the furthest episode the user
   has played. A show the user dropped after its pilot still counts; the user accepted this (2026-11-28: any played episode).
2. **New to this user:** the card's episode, or the card's season, comes after the furthest episode the user has played. A
   season card needs a season number higher than the furthest played season. An episode card needs a later (season, episode)
   position. So nothing the user has already watched ever shows, and a season the user has started never becomes a season card.
3. **No time limit** (the user, 2026-11-28: "Always until watched, they will be sorted by release date, so eventually it will
   be pushed down"). A card stays until the user watches it, or until it is downloaded, when it moves to Start Watching. The row
   is ordered newest release first, so old releases sink, and the row shows only the first 20 (§5). The New Releases page holds every
   card.
4. **Aired:** the air date is on or before today's UTC date. This is the same test that decides whether a placeholder item
   exists (`PlaceholderService.Items`), so the row and the placeholders always agree.
5. **Not on disk:** a card exists only for something with no file. An episode that is grabbed or downloading still counts, and
   its card shows the download mark and ring until the import puts it on disk. After that, the episode is in Start Watching instead.
6. **Specials (season 0) are left out**, as the preloader's airing test leaves them out.

**Season card or episode card**, for each season that passes these rules:

- **Out in full:** every episode TMDB lists for the season has aired, and the number of distinct listed episodes equals the
  season's `episodeCount` (a leftover row after a renumbering makes it an episode card). If the user has not started the season and none of its episodes is on disk, the season gets one **season card**.
  The user said "not downloaded" only about episodes. This plan applies it to seasons as well, so a new season that is already
  fully downloaded never shows here; it is in Start Watching instead. The user can overturn this reading.
- **Otherwise** (the season is still airing, the user has started it, or some of its episodes are on disk), it gets one
  **episode card** for the latest aired episode that is not on disk. This follows the user's words: "the last
  not-downloaded aired episode".
- *What this means in practice:* a weekly season the user has not started becomes a season card once its finale airs. If the
  user has not started a season that is still airing, the card shows its newest aired episode, not episode 1. The click opens
  that episode's page, where the season's other episodes are one step away.

**One card per show:** if a show has several new seasons (for example, two seasons came out while the user was away), only the
newest season's card shows.

## 3. Where the data comes from

The plugin already has almost everything the row needs:

| Need | Already there |
| --- | --- |
| Every episode with its air date and file state | the plugin's `Episodes` table: `AirDate` (TMDB `air_date`, stored as UTC midnight), `State` (`OnDisk`, `Grabbed`, `Downloading`, …), `SeasonNumber`. The preloader loads this full TMDB list for every series in the library (`EpisodeListPreloader`, "Preload everything", 2026-11-26) |
| The season's date and episode count | the entry's stored metadata (`MetadataJson` `seasons[]`: `airDate`, `episodeCount`). It comes from both the token path (`TmdbClient`) and the no-token path (`JellyfinTmdb`, from TMDbLib's `Season.AirDate`), so the first-episode fallback is needed only where TMDB gives no season date |
| A Jellyfin item to draw and open | each missing aired episode is a placeholder Jellyfin item (P1.FU30, `IsPlaceHolder`, its `PremiereDate` set to the air date), and so is its season. The plugin already resolves these ids (`placeholderItemId` in the detail API) |
| Per-user watched state | Jellyfin's played flags. `LibraryAccess.LastPlayedEpisode` reads one series; the endpoint reads every played episode of the user in one query instead (below) |
| Access rules | `LibraryAccess` (readable libraries, content restrictions) |

**The gap: new seasons of a show between seasons never arrive.** The preloader refreshes a series again only while it is
"airing", which means it has an episode with no date or a date still to come (`EpisodeListPreloader.PassAsync`, plugin
`Services/EpisodeListPreloader.cs:63`). Automation's daily refresh (P6.M4, `AutomationRunner.RefreshAiringSeriesAsync`) uses the
same test, and a series page refreshes only a list it has never loaded. So once a show's last known episode has aired, the
plugin never reads TMDB for that show again, and when TMDB adds the next season, the plugin never sees it. This is exactly the
row's main case. **The fix, with no migration:**

- Keep TMDB's series `status` in the stored metadata. This is one more property in `TmdbMetadata`, read from the details call
  both paths already make (`status` in the JSON, `TvShow.Status` in TMDbLib).
- The preloader's pass also refreshes every series whose status is not `Ended` or `Canceled`, at most **once a day**. A series
  stored before this change has no status, so it counts as not ended and is refreshed once, which records its status.
- The once-a-day mark is the existing `AutomationTargets.MetadataRefreshedAt`, the same column P6.M4's daily refresh already
  writes, so the two refreshes never repeat each other's work. The limit applies only to this new path: a series still airing
  keeps being refreshed on every pass, as today.
  - **Verify in nr.t1:** today these rows are made only for monitored series (P6.M4 makes a bookkeeping row with
    `NextSearchAt` at its maximum). nr.t1 must confirm that such a row for an unmonitored series is harmless to automation's
    target reads (`AutomationRunner`, `AutomationController`). If it is not, the fallback is an in-memory mark, which costs one
    extra refresh after each restart. Refreshing a series makes its new placeholders, as a first load
  already does today.
- Cost: one TMDB pass a day over the returning series, one series at a time, with the existing 2 s pause between series. The
  preloader already logs each pass's length. Measure it on the production copy (28096).

**New API: one read-only endpoint, and no new tables or columns.** `GET /JellyfinMod/Home/NewReleases?limit=20`, `[Authorize]`.
`limit=0` returns every card, for the New Releases page. The user comes from authentication, never from a parameter. The endpoint does
this:

1. Reads every episode the user has played, specials left out, in one Jellyfin query (`IsPlayed`, episodes, the same query
   `LastPlayedEpisode` makes for one series), and keeps the furthest (season, episode) per series. There is no time window any
   more to keep the candidate set small, so the endpoint does not make one query per series.
2. Reads the aired episodes not on disk of those series from the plugin database: season > 0, in a series entry bound to a
   Jellyfin series in a library this user can read.
3. Applies §2, and returns at most one card per series, newest first, with the total count:

```json
{ "total": 24, "items": [
  { "seriesId": "…", "itemId": "…", "kind": "season", "seasonNumber": 3, "episodeNumber": null,
    "airDate": "2026-11-21", "sortDate": "2026-11-21" },
  { "seriesId": "…", "itemId": "…", "kind": "episode", "seasonNumber": 2, "episodeNumber": 6,
    "airDate": "2026-11-26", "sortDate": "2026-11-26" }
] }
```

- `itemId` is the Jellyfin item to draw: the placeholder episode, or for a season card the season item.
- `airDate` is the date the label shows, a plain `YYYY-MM-DD`. For a season card it is TMDB's season date, else its first
  episode's.
- `sortDate` orders the row. It is the latest air date in the card's season, so it equals `airDate` except for a season that
  aired weekly.
- If the plugin has no Jellyfin item for a card, the card is left out. This happens when a library's "Show missing episodes as
  Jellyfin items" is off, or for the few minutes before the placeholder sync makes the item. *What this loses:* a library with
  placeholders turned off gets no New Releases (they are on by default).

**For the Calendar view** the endpoint also returns the upcoming episodes and seasons of those series when asked
(`upcoming=true`): the same `Episodes` rows dated after today, drawn faded with `Airs 3 Dec`. The List and Posters views do not
ask for them. An upcoming episode has no placeholder item yet (placeholders are made only for aired episodes), so its answer
carries the series id, the numbers, the title and the date instead of an `itemId`. The Calendar draws it from those, and a
click opens the series page on that season (`inSeason`).

**Why not compute it in the browser:** the browser would need each watched series' plugin episode list, one request per series.
The server already holds every input in one place. The endpoint's target is to stay well under Browse's 0.45 s on the
production copy (the ds.t22 measurements), measured there.

## 4. The card

- **Shape:** the 2:3 poster, matching Start Watching directly above it, at Home's B scale (Bφ⁵ posters, Bφ¹ apart).
  - A season card draws its season's poster, falling back to the series poster, as season cards do on Home today.
  - An episode card draws its series' poster (`preferParentPoster`), as Start Watching's episodes already do. A still in a 2:3
    box would be cropped.
- **Caption:** the existing three lines of `Cell`, unchanged.
  - Line 1 is the series.
  - Line 2 is `Season 3` for a season card or `S2:E6 · title` for an episode card.
  - Line 3 is the cast, as in every Home row.
- **The label:** the existing corner date mark of the series page's episode cards (ds.t14, `.corner > .cmark.air`: card glass,
  caps, 600), with **Aired** in place of **Airs**. Because that mark uses capitals, it reads `AIRED 24 DEC`, just as the series
  page reads `AIRS 14 NOV`. If the user prefers sentence case, it is a one-line style change.
  - **Format:** day and short month in the user's locale (en-AU and en-GB give `24 Dec`). When the year is not the viewer's
    current year, append an apostrophe and two digits: `Aired 24 Dec '25`.
  - **Formatting the date:** the date comes as `YYYY-MM-DD` and is formatted from its parts (or with `timeZone: 'UTC'`), so a
    viewer west of UTC never sees the day before. `airsLabel` today parses the date as an instant, which can show the day before
    west of UTC.
  - The label replaces the Not Downloaded cloud on this row, because every card on it has no file by definition. One mark is
    enough (the user, 2026-11-07: "too many download icons").
  - While the episode or season is downloading, the download mark takes the label's place in the corner, exactly as it takes
    the Unaired date's place today ("the disc wins over the Not Downloaded and Unaired marks in the corner",
    [download-state-mark.md](design/guides/download-state-mark.md)). When the centre ring shows, the corner mark steps aside
    (ds.t16). Once the download fails or is cancelled, the label comes back.
- **Click:** the card body and caption open the series' title page, using the routes `Cell` already uses on Home.
  - An episode card opens `#/details?id=<series>&episodeId=<episode>` with that episode selected (`seriesEpisodePath`).
  - A season card opens `#/details?id=<series>&inSeason=N`, which selects that season's first unwatched episode, so episode 1 of
    a new season (`seriesSeasonPath`).
  - Enter does the same on the TV.
- **Download:** nothing new; this is the existing `Cell` behaviour for a placeholder.
  - On a computer, hover shows the centre glass disc with **Download**. On an episode card it opens the release picker for that
    episode. On a season card it opens the picker for the season pack (`useCardRelease`, packs for Series and Season).
  - **Download** is also in More.
  - Once a download starts, the disc becomes the progress ring (ds.t16). For a season this is a segment per episode and
    `3 of 12`.
  - A user who may not download sees the same card without the disc's Download, as everywhere else.
- **Foot pill:** Watched, Favourite and More, as on every card. Marking a card watched moves the user's furthest played episode
  forward, so the card leaves with the existing row motion (D290).

## 5. Order, limit, empty state, title and overlap

- **Order:** newest `sortDate` first. On a tie, the series name decides.
- **Limit:** the first **20** cards (the user, 2026-11-28: "show let's say 20 shows and then open Calendar with all unwatched tv
  show seasons sorted by release date"). Every card is on the **New Releases page**, a new mod route beside the Queue's
  (`#/newreleases?view=a|b|c`, mounted as the Queue is in `legacyRoutes/user.ts`). The route lists only this row's cards and
  adds no catalog section, so it keeps to the rule against a separate catalog.
- **The way in** (the user, 2026-11-28: "Can I have 3 icons in place of calendar, those icons will go to New Releases page with
  view type and view Types available A B C, default B. If selected from the bar the filter is applied"):
  - **Header icons:** after the title and the count, three round icons, **Calendar** (A), **Posters** (C) and **List** (B), in
    that order (the user, 2026-11-29; first drawn Calendar, List, Posters, then Posters, Calendar, List).
    Each opens the page in its view. The title (`New Releases ›`) and the row's last tile (`All 24`) open it in List. On Home
    no icon is pressed, because they are ways in, not a setting.
  - **Page switcher:** the page's header holds the same three icons in one paper pill, with the current view pressed.
  - **Never remembered** (the user, 2026-11-28: "no, don't remember the last view"): the icon pressed on Home, or List, decides
    the view every time. Nothing is stored.
  - **Icon style:** the action pill's round buttons ([buttons-and-row-actions.md](design/guides/buttons-and-row-actions.md),
    `.actbar .dbtn`): Bφ² round, at least 40 px, glyph Bφ¹, Bφ⁻³ apart and B after the count. The hover tint is white 23.6 %,
    with the design tip on a computer.
  - **TV:** focus is the primary Bφ⁻³ ring outside the button, with no fill and no growth. The D-pad order is the title, then
    Calendar, Posters and List from left to right, then down into the row.
  - **Phone:** at Bφ² (45.5 px) with the count, the title wrapped onto two lines. So on the phone the count gives way and the
    icons are drawn at the 40 px touch minimum, with no gaps, at the line's right end. Measured in the mockup: the title takes
    220 px and the icons 120 px, which fits the 355 px between the gutters on one line. Both are exceptions to the φ steps,
    approved by the user (2026-11-28: "phone layout OK").
- **Empty:** the row is not drawn. It is also not drawn when the plugin is absent or older (an older plugin's 404 is not asked
  again, and a failed request means no row). A 503, when events overtook every build on the server, is asked again twice, 1 s
  and 2 s later (review, 2026-11-29); after that the row is left out until Home is opened again.
- **Loading:** the existing loading cards, so the page does not jump (`CellSkeleton`, ds.t13).
- **Where it mounts:** in the Latest Media slot of `composeHomeSections`, right after Start Watching and before the other
  libraries' own Latest rows. It needs no new upstream section type, and the upstream Home settings list stays as it is.
  - *What this loses:* a user who hides Latest Media in their Home settings loses New Releases too.
- **Title:** **New Releases** (the user, 2026-11-28).
- **How it differs from the other rows:**
  - *Continue Watching* (resume plus Next Up) is what you are in the middle of. It already keeps a placeholder next episode (D284,
    `jfmodPlaceholders`). Next Up gives the **next unwatched** episode, while this row gives the **latest aired one not on disk**,
    so for a caught-up weekly viewer both rows would show the same episode, and after a finished season Next Up's placeholder
    `S6:E1` and the new season's card are the same news.
  - **The rule, one card per show across the two rows** (the user approved it on 2026-11-28, narrowing D284):
    - When Continue Watching has a card for the show **that plays** (a resume, or a Next Up episode with a file), that card wins
      and New Releases leaves the show out until it is caught up.
    - When Continue Watching's card for the show is a **placeholder**, New Releases' card takes its place, and Continue Watching
      leaves that placeholder out.
    - Continue Watching keeps every other placeholder, as D284 says.

    Both rows read each other's
    cached data in the browser. Continue Watching waits for the New Releases answer, or its failure, before drawing placeholders,
    so a card never flashes in one row and then moves. The hero already skips placeholders and is unchanged.
  - *Start Watching* lists only what is on disk and New Releases only what is not, so the same card can never be in both. A show
    can appear in both with different cards, for example episode 5 just downloaded and episode 6 just aired. This is accepted for
    now. If the user dislikes it, a follow-up can drop the show from one of the rows.

## 6. Edge cases: now and later

**Handled now:** these each fall out of the rules above at no extra cost.

- Specials (season 0) are left out.
- When a show has several new seasons, only the newest season's card shows.
- An episode already downloaded gives no card, and the card moves to the latest aired episode that is still missing.
- A season that is partly on disk gets an episode card, not a season card.
- A card for something downloading shows the download ring.
- Anything the user has watched never shows.
- **Time zones:** "aired" is TMDB's calendar date compared with today's UTC date, the same rule the placeholders use. TMDB dates
  are local dates in the show's own country. For a viewer in Sydney, a US show can therefore count as aired for up to a day
  before its US broadcast, but no release exists before then anyway. The label prints the date as TMDB gives it and never shifts
  it to another time zone.

**Later**, only if the user asks:

- Hiding a show from the row (for example a show dropped after its pilot).
- Seasons released in parts (for example Volume 1 and Volume 2) read as a season still airing, so they get an episode card.
- Libraries with TVDB numbering, whose episodes carry no TMDB id, are matched by position and may be wrong.
- Movies (sequels) are out of scope.
- Bringing the series page's `Airs 14 Nov 2027` onto the same `'27` year style is a one-line follow-up, listed for the user and
  not part of this work.

## 7. Slices, PLAN entry and acceptance

**PLAN.md entry**, to add when the user approves this plan:

> **nr — New Releases on Home (2026-11-28).** A Home row under Start Watching: the aired seasons and episodes not on disk of
> shows the user has watched, a season out in full as one card, a season airing as its latest aired episode not on disk, each
> labelled `Aired 24 Dec` (`'25` when not this year), newest first until watched, the first 20 on Home and every card in a full
> view. A card's placeholder next episode leaves Continue Watching (D284 narrowed, the user 2026-11-28). Owner: P7.S6 (Home rows) for the web, Phase 1's catalog for the
> refresh and the endpoint. Plan: [NEW-RELEASES.md](NEW-RELEASES.md). **Status: planned.**

| Task | Repo | What | Done when |
| --- | --- | --- | --- |
| **nr.t0** | workspace `reviews/` | the static mockup of the row with its three icons and the page with its three views (§8), no app code | the user approves it |
| **nr.t1** | plugin | keep TMDB's series `status`; the preloader refreshes series not `Ended`/`Canceled` once a day, marked in `AutomationTargets.MetadataRefreshedAt` | checks 1–2 pass |
| **nr.t2** | plugin | `GET /JellyfinMod/Home/NewReleases` (§3) with `limit` and `total`, and `upcoming=true` for the Calendar view, with its section in [API.md](API.md) | checks 3–9 and 19 pass |
| **nr.t3** | web | the row in `HomeMergedRow` (a third mode that reuses `RowShell` and `Cell`; a `useNewReleases` hook; an `aired` field on the native `BrowseRow` for the label), the date format, and the Continue Watching rule. Gate 1: the computer layout, dark, in Playwright Chromium on the user's first-look environment | checks 10–14 pass on the computer; the user approves the first look |
| **nr.t4** | web | the page (`#/newreleases?view=a\|b\|c`, List by default) with its switcher and all three views, which ship together: List (B, a new date-grouped row component), Posters (C, `Cell` in one grid with a month label over each month's first poster, with three filter chips; one grid since 2026-11-29) and Calendar (A, a month grid with month paging and the upcoming episodes); the row header's three icons and the last tile | checks 18–21 pass on the computer; the user approves its first look |
| **nr.t5** | web | gate 2 for nr.t3 and nr.t4: phone, tablet, TV 1920 and 1280, light theme, real Chrome; guides updated | checks 10–21 pass everywhere |

**Process:**

- **What the three views add:** nr.t4 becomes the largest web slice. It holds one page component with a switcher and three
  bodies. The List view needs a new row component, which needs its own guide. The Calendar view needs month paging, a sparse
  grid with its own TV focus rules, and nr.t2's `upcoming=true`. The Posters view reuses `Cell` and the library grid. If the
  first look must stay small, the first part is the page with List (the default) and the row's icons. Posters and Calendar
  follow in the same task before gate 2, because the user asked for the three to ship together.
- **Order:** nr.t1 and nr.t2 follow the normal plugin flow, since nothing in them is visible. nr.t3 and nr.t4 follow the four
  gates (first look, the rest, re-verify, review). There is one Codex `gpt-6.1-sol` high review at the end, over both repos'
  diffs.
- **Commits:** for example `feat(catalog,nr.t1): refresh returning series once a day` and
  `feat(home,nr.t3): show new releases under start watching`.
- **Instances:** each live step claims its instance's lease first and releases it afterwards.

**E2E acceptance checklist.** Every check runs against a real Jellyfin, with the plugin over HTTP and SQLite, signed in as
`oleksii` with an empty password, plus an ordinary user and a user without access to the test library. TMDB is the Phase 1 smoke
suite's TMDB boundary server (`tests/PhaseOneSmoke/ApiSmoke.cs`), which makes a season appear, or an episode air, on demand. No
unit tests. Production 8096 is never used.

1. A series whose episodes have all aired, with status `Returning Series`: after the boundary server adds season N+1, one
   preloader pass stores the new episodes and makes their placeholder items. The fixture's new season has every episode aired,
   so the series is not "airing", and a second pass within a day does not ask TMDB for it again.
2. A series with status `Ended` is not refreshed by that pass. A series stored before nr.t1, with no status, is refreshed once and
   then has its status stored.
3. Anonymous requests to the endpoint get 401. The ordinary user's answer reflects their own plays, not the admin's. The user
   without access to the library gets no card from it, even when that library holds the only qualifying show.
4. A whole season dropped on one date, unstarted: one season card dated with the season's air date. With the season date removed
   from the boundary's answer, the card is dated by episode 1.
5. A weekly season with episodes 1–4 aired and 5–8 dated in the future: an episode card for episode 4. After episode 4 is put on
   disk, the card shows episode 3. After episodes 1–4 are all on disk, there is no card.
6. A show with no played episode: no card. A show whose furthest played episode is S2:E4: no card for anything at or before
   S2:E4.
7. An episode that aired 400 days ago and is still unwatched gives a card, ordered after the newer ones. One that aired today
   (UTC) gives a card. One that airs tomorrow gives none, and appears only in the Calendar view's upcoming days, faded.
8. Season 0 gives no card. Two new seasons give one card, for the newer one.
9. A library with placeholders off: no card for it, and no error.
10. Home on a computer: the row is under Start Watching, titled as the user chose, with the labels `AIRED 24 DEC` and
    `AIRED 24 DEC '25` (a fixture dated last year). In a time zone west of UTC, the same day still shows.
11. A click on an episode card opens the series page with that episode selected (`episodeId`). A click on a season card opens it
    on that season's episode 1 (`inSeason`). Back returns to Home with the rows' scroll restored.
12. The disc's Download opens the picker for the episode, or for the season pack. Grabbing from the picker turns the disc into
    the progress ring. After the import, the card leaves New Releases and the show appears in Start Watching.
13. Watched in the foot pill removes the card with the row motion. Marking it unplayed brings the card back.
14. Overlap with Continue Watching: a caught-up show's new episode shows once, in New Releases, not as Continue Watching's
    placeholder. A show with a resumable episode shows only in Continue Watching. No card flashes and then moves.
15. With no qualifying show, the row is absent. With the plugin stopped or older, Home loads with no row and no spinner, and
    Continue Watching keeps its placeholders.
16. TV 1920×1080 and 1280×720: the D-pad reaches the row, Enter opens a card's page, and Back returns. Phone: a tap opens the
    page, and the row uses the phone's 38.2 % posters. Light and dark themes.
17. The whole list passes again on real Google Chrome. Afterwards no `JellyfinMod …` fixtures are left, and any test library is
    removed through `DELETE /Library/VirtualFolders`. `GET /UserViews` for `oleksii` then shows only the instance's own
    libraries.
18. With more than 20 cards, Home shows 20. The row's title and last tile (`All 24`) open the page in List with every card,
    newest first. Back returns to Home with the rows' scroll restored.
19. Calendar on Home opens the page in the Calendar view, on the current month. Upcoming episodes there are faded with
    `AIRS 3 DEC`, and a click opens the series page on that season. Posters opens the Posters view. A plain `#/newreleases`
    opens List.
20. The page's switcher shows the current view pressed and moves between the three views without leaving the page. After
    leaving the page in Calendar and opening it again from the title, it opens in List: nothing is remembered.
21. TV: the D-pad goes from the row's title to Calendar, Posters and List, then down into the row. In each view it reaches every
    card, and Back returns to Home. Phone: the title and the three icons stay on one line.

**Guides that change, in nr.t3's and nr.t4's commits** (besides the ones below, a new guide and index row for the List view's
date-grouped row, and [buttons-and-row-actions.md](design/guides/buttons-and-row-actions.md) for the view icons and their pressed
state):

- [poster-card.md](design/guides/poster-card.md): the New Releases row, its card kinds, the label replacing the cloud, and the
  one-card-per-show rule with Continue Watching.
- [download-state-mark.md](design/guides/download-state-mark.md): on this row the date takes the Not Downloaded mark's place,
  and the download mark wins over the date while the episode or season is downloading, as it wins over the Unaired date.
- [UX.md](UX.md) §7.3 records the third Home row. Its §18 question 1 recommended that a Home row of titles not on disk be a
  toggle, off by default. This row has no toggle: the user asked for it, it shows only shows they watch, and it hides itself
  when empty. A toggle can follow if the user wants one.
- [title-pages.md](design/guides/title-pages.md) changes only if the user also takes the `'27` follow-up for `Airs`.

No new guide is needed, because the label is the existing corner date mark.

## 8. What the mockup must show (nr.t0)

The mockups are static pages in the workspace `reviews/new-releases/`, served by the reviews-mockups server
(`http://127.0.0.1:8770/new-releases/page.html`). Controls on the page switch the layout, the screen (the Home row or the
page) and the view. There are three views: **A**, a month calendar; **B**, a list grouped by date (the default); **C**, a poster
wall grouped by month (since 2026-11-29 one grid with month labels in the rows; see the build notes at the top). The
mockup draws the existing components with their guides' values. It has no build and no app code.

**References (public pages only, 2026-11-28).**

- **Trakt:** a personal calendar of the shows you watched, collected or put on your watchlist. It marks season premieres and
  new series apart (a green premiere banner in its emails). Its 2025 "Lite" redesign added Continue Watching and Start Watching
  lists, and Start Watching sorts newly released titles by air date. The calendar was redesigned in February 2026.
- **Netflix:** New & Hot holds Coming Soon (a dated list with Remind Me), what is trending, and the Top 10. It was moved into
  the top navigation in the April 2026 mobile redesign.
- **The user's own reference:** a TV app's Calendar row with a "Calendar ›" title and `Today` / `In 5 days` chips
  (`reviews/design-system/questions/ref-calendar-row.webp`).

The recommendation was B. The user chose all three, as views of one page, with B as the default.

- **Base and scale:** Home's base unit B = 18 px on a computer, with `--jfmod-scale`. The φ step of each value:
  - posters Bφ⁵, with Bφ¹ between them
  - row title Bφ¹, at weight 400
  - Bφ² above the row title and B below it
  - the corner mark: padding Bφ⁻¹, text Bφ⁻¹ in caps at 600, tracking Bφ⁻⁷ (the ds.t14 values); its `0.225em` corner offset is
    not a φ step but an approved value it keeps
  - the caption: three lines at pitch φ
  - the hover disc 2φ, the foot pill as in the poster card guide

  The exceptions are the 2:3 poster ratio and the 40 px minimum touch target.
- **Context:** Home with Continue Watching, Start Watching and New Releases one under another, so the row's place and its
  difference from Start Watching are visible.
- **Cards:** a season card (`Season 3`, `AIRED 21 NOV`), an episode card (`S2:E6 · title`, `AIRED 26 NOV`), and a card from last
  year (`AIRED 24 DEC '25`). Each is shown in four states: at rest, hovered with the Download disc, downloading (the download
  mark in the label's place, and the disc's ring with `3 of 12` for a season), and keyboard-focused.
- **Label placement:** the corner date only, the placement the user already chose for an unaired date (design-system question
  Q3, "Corner date"). The caption keeps its three lines.
- **Layouts:** computer 1440, TV 1920 (6 posters a row, a focus ring, no pill) and phone 390 (38.2 % posters), in dark. The light
  theme follows once a design is picked.
- **The page:** the row header with the three icons on each layout, and the page in each view.
- **Screenshots:** in `reviews/new-releases/shots/`.

## 9. Decisions and open questions

**Decided by the user, 2026-11-28:**

1. **Title:** New Releases.
2. **Watched:** any played episode of the show.
3. **No time window:** a card stays until watched, newest release first. The first 20 show on Home, and every card is in a full
   view, possibly as a calendar. The user asked for three designs, with Trakt and Netflix as references.
4. **Overlap:** a show shows once. Its placeholder next episode leaves Continue Watching while New Releases shows the show,
   which narrows D284.

The readings in §2 (a fully downloaded new season leaves this row for Start Watching) and the lost cases in §3 and §5 stand
unless the user objects.

5. **The page:** all three designs ship as views of one New Releases page, with List (B) as the default. Three icons in the
   row's header open it in each view, and the page's switcher holds the same three.
6. **The view is not remembered:** the icon pressed on Home, or List, decides it every time.

7. **Upcoming episodes in the Calendar view:** shown faded, as drawn ("Keep upcoming episodes in Calendar").
8. **The phone's row header:** the count is hidden and the icons are 40 px with no gaps, an approved exception to the φ steps
   ("phone layout OK").

**Open:** nothing.
