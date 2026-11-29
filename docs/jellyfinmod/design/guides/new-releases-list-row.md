# New Releases list row

**Status: approved by the user 2026-11-28 (view B of the New Releases page, its default; mockup workspace
`reviews/new-releases/page.html?screen=page&view=b`; plan [NEW-RELEASES.md](../../NEW-RELEASES.md) §5, §8), built, not accepted. 2026-11-28: the row became a link with its buttons beside it (Astra review P3),
the look unchanged. 2026-11-29 (the user): an episode row opens, and downloads, its season's first episode not watched; a row
names every missed season and opens, and downloads, the first episode not watched of the earliest.**

A date-grouped row for a release the user has not got yet: the List view of `#/newreleases`. One group per day a release aired,
newest first; a year heading where the year changes from the current one.

## Anatomy and values

B is the surface's base (18 px computer and tablet, 17.4 px phone, 24.2 px TV); sN is B·φⁿ.

| Part | Value |
| --- | --- |
| Group | a hairline (`--hair`) above, B above and below; the date column then the rows |
| Date column | s4 wide, sticky under the bar (`--jfmod-bar`), s1 before the rows: weekday s-1 caps 600 at 76.4 %, the day s2 700, the month s-1 caps (`'25` when not this year), then `Today` / `Yesterday` / `3 days ago` s-1 600 in the primary |
| Row | s-2 padding, s-1 corners, s-1 between rows; hover white 5 % (light black 4 %); keyboard and TV focus `--tint` with the primary s-3 ring, painted by the link's layer under the whole row |
| Still | s6 wide, 16:9, the card's `.post` (corners, Not Downloaded as the card's, the download mark and ring painted by `paintCellDownload` while on its way); an episode's own still, else the series' backdrop |
| Text | s1 after the still, at most s8 wide: the series s1 700; then `Season 4 · all 7 episodes · Aired 27 Nov` or `S2:E6 · title · Aired 26 Nov`; a card naming missed seasons (the user 2026-11-29) `Season 3–5 · Aired 27 Nov` or `S3, S4:E7 · title · Aired 26 Nov`, no episode count (600 at 85.4 %, the tail 400 at 76.4 %); two lines of overview at 76.4 % (the placeholder note left out) |
| Actions | beside the link, not in it: s-1 under the text, s-2 apart: **Download** (Play's white 85.4 %, s2 high, the cloud s1; light theme dark), only when the user may download; **Mark Played** and **More**, the round row actions (`.rb`, s2, 40 px at least, glyph s1) |
| Phone | the date on one line above its rows; the still full width, the text under it, no overview |

## Behaviour

- The text (title, line, overview) is a real link (`a.jfmod-nrAlink`) to the series page on the episode (`episodeId`) or the
  season (`inSeason`); the still is the same link for the mouse, out of the tab order and hidden from screen readers. The
  buttons sit beside the link, so a screen reader reads one link and three buttons (review P3, 2026-11-28). A click anywhere on
  the row but a button follows the link; Enter on the TV the same. On the TV, Down goes from a row's link to its buttons, then to
  the next row.
- Download opens the release picker for the episode the row opens (its season's first not watched, `openItemId`, else its own;
  the user 2026-11-29) or the season pack (`useCardRelease`), and the still's ring and no-file state are that episode's too; Mark Played saves at once, asks first
  for a season (D281), and the release leaves the list when the rows read again; More is the item's own menu.
- The list holds every card of the endpoint ([API.md](../../API.md#home-new-releases-nrt2)), grouped by the date the card shows.

Code: `ListView` and `ListRow` in `components/NewReleasesPage.tsx`, styles `design/newReleasesPage.scss`.
