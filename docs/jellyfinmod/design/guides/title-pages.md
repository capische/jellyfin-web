# Title pages and art ground

**Series and movie pages redesigned on a computer and the TV (ds.t20): approved by the user 2026-11-15/16 (workspace
`reviews/fable-design-review/REVIEW.md`, the approved section, rounds 6 to 6c), 2026-11-16 (animate the selection) and 2026-11-17
(round 7d, mockup `series7-bg.html?view=after&scrim=after2&fit=screen&cred=line`, replacing the poster head and the TV glide);
built, not accepted, first look on beta (computer and TV, dark).** B on a computer **grows with the screen** (round 7g, the user
2026-11-18, `scale=grow`): drawn for 1440 × 900 at 18 px, B = clamp(18 px, min(2vh, 1.25vw), 29.12 px) × `--jfmod-scale`, so
18 at 1440 × 900 and smaller, 21.6 at 1920 × 1080, 28.8 at 2560 × 1440; the page declares its tokens again under that B, and
the season pill's 40 px floor and the Dolby lockup's 16 px scale with it (40/18 B, 16/18 B). The bar keeps its own B and the page
keeps the bar's gutter (Bφ² of the bar's B), so their left edges stay aligned. 24.2 px on the TV (16.13 px on a
1280 × 720 screen, in proportion to its height; the bar keeps its own B), unchanged; every value Bφⁿ. The phone keeps its page
(`.jfmod-titleE` is set on a computer and the TV). On the phone the head's blurred art and its fade hold their top edge while the head fills in (the user,
2026-11-26: Mercy's page shifted, CLS 0.25): the art's top is Bφ³ above the ground, about the old −8 %, and the fade covers the
whole ground, clear for its first 61.8 % (`_ds.scss`), so the crop looks as before and nothing moves. Code: `design/Head.tsx` (`Hero`), `TitlePage.tsx` (`Screen1`), `TitleAbout.tsx`
(`useFitLines`), `SeriesEpisodes.tsx` (`EpisodeRow`, `useTvScreen`, `useTvKeys`), `titleTop.scss` (the ds.t20 and round 7d blocks).

- **Hero (round 7d), no poster in the head.** The ground runs up under the bar. The Backdrop covers a box from 23.6 % (φ⁻³) of the
  width to the right edge, top-anchored, **16:9 at its own width** (42.975 % of the hero's width high, `.jfmod-heroBox`), so the
  Backdrop is never zoomed past its cover at the box's width (the user, 2026-11-18: "Why matrix is so ugly on desktop?"): a hero
  shorter than the box crops its foot, a taller one (a narrow or tall window) shows the ground under the picture, whose foot fades
  out over Bφ⁴. Its left edge melts over 14.6 % (φ⁻⁴) of its width into the blurred copy, dimmed to brightness 0.236 (φ⁻³; the
  art ground's 0.4 read as a grey smear) so it reads as ground. One mask per element (the box's left melt, the picture's foot). Scrim: the foot (the ground at the box's foot, 61.8 %
  at Bφ², 23.6 % at Bφ³, gone at Bφ⁴) and the bar (76.4 % at the top, 61.8 % at its foot, gone Bφ³ under it). **Plates** behind
  the text, each as wide as its text plus a Bφ⁴ fade to the right: 38.2 % behind title, facts, ratings, actions and tracks
  (fading over Bφ³ above and below); 0 → 14.6 % → 38.2 % → 61.8 % → 76.4 % behind the description and credits, down to the stills.
  The title and reading glow with the ground (`0 0 Bφ⁻² 76.4 %, 0 0 B 61.8 %`); facts and tracks one tighter layer at 85.4 % and no B layer, the facts line exactly the track controls' halo (`0 0 Bφ⁻³ 85.4 %, 0 0 Bφ⁻² 76.4 %`; the user's choice of 2026-11-26).
  **No Backdrop:** the poster is the blurred ground and stands whole on the right, as tall as the column (an `<img>`, width auto),
  no plates. webOS 6: one mask per plate (the other fade in its background), no `aspect-ratio`, `inset`, flex `gap` or `min()`.
  Named exceptions: the 23.6 % / 14.6 % box (window proportions), 2:3 poster, 16:9 stills.
- **First screen (fit=screen):** on a series the hero and the episode row fill the screen (`jfmod-screen1`, the screen's height
  less the bar's): **Align Top** (round 7g, the user 2026-11-18, as a movie): the head's text starts B under the bar (Bφ¹ on the TV, TVR33 below) and the
  room left lies between the credits and the season pill, never less than Bφ¹ in any mode (fit, flow, TV; the user
  2026-11-19: "A gap should be between Starring and Season button"; the fit gives up description lines for it) (the lower plate fades out over Bφ⁴ at its foot, its top's steps in reverse, no visible line); the row's foot (the selected card's ring) Bφ² above the screen's foot (the
  TV's safe foot), Cast's title at the fold, and nothing below moves while a selection animates (the row's height is fixed). The
  description gives up whole lines, down to one, until the row fits, and takes them back when the hero has room under the head (`useFitLines`,
  computer, tablet and TV alike; it replaces the touch-only cut). A window too short even for one line scrolls (below ~776 px).
  **Window shape decides the fit (computer, the user 2026-11-18):** at 4:3 or wider the page fits the screen as above; a window
  narrower than 4:3 (portrait, near-square such as 1000 × 928, 5:4 such as 1280 × 1024; `@media (max-aspect-ratio: 3999/3000)`,
  `useFlowWindow`) **flows**: the hero is as tall as its content, the row, Cast and the rest follow straight after, the fit loop
  does not run and the description keeps its normal cap; movies flow the same way, and the picture keeps its 16:9 box. The TV
  always fits.
  **A movie:** its head sits at the hero's top and the hero ends Bφ² under the credits, at least φ⁻¹ (61.8 %) of the screen
  high (the user, 2026-11-18); Cast follows it on the first screen.
- **Column:** title; the **facts line** Bφ⁻² under it, `year • Genres • seasons or runtime • age rating • Ended|Continuing`
  (series only; never "TV Series"), B at pitch φ, 76.4% ink, bullets with Bφ⁻¹ either side; Genres three at most, and if the
  line would wrap *Science Fiction* becomes *Sci-Fi*, then genres drop from the end, keeping one (`FactsLine`). Then the ratings
  pill, the action pill, the track controls (each B apart; Bφ⁻¹ on the TV), the tagline and description Bφ¹ under the tracks (cut
  at 3 lines with **more**; below 1440 px wide, the build's choice, no tagline and 2 lines; the TV up to 4 lines with its tagline, TVR34 below; a movie on a computer shows the whole text with no **more**, the hero growing with it, the user 2026-11-25; Safari draws the cut as a block capped at the lines, since it drops the floats of `-webkit-box`), and
  the **credits on one line** B under it: *Created by* (a movie: *Directed by*) and *Starring* (the first three actors), Bφ¹ apart,
  wrapping Bφ⁻² apart when they must; label 61.8% with Bφ⁻¹ after it, names 400 at 76.4%, linked (plain on the TV).
- **The remote, and the keyboard on a computer (round 7d, the user 2026-11-17):** the path is the Play row (Play and the buttons
  beside it, Left and Right between them) → the track controls (each with a choice is a stop, OK opening its list; one file or one audio track
  is a plain value and not a stop, the user 2026-11-23, replacing "Video is always a stop", [track-dropdown.md](track-dropdown.md); Left and Right between them) → the season pill (a stop; OK opens the season list) → the row → Cast, Up retracing it to the
  control last focused in each (`useDpad`; a Bφ⁻³ primary ring on the Play row's buttons, the track controls, the season pill and
  the focused card; on a computer the arrows move the focus there as the TV's do; the mouse is
  untouched). Focus entering the row lands on the selected episode; **selection follows focus** and rests in the row's **first
  slot**, under the title, the season pill and Play (the user with Astra and Fable, 2026-11-23, no arrow for earlier episodes): Left and Right slide the row one card under it while the arriving card grows Bφ⁵ → Bφ⁶ and the leaving one shrinks, a
  card leaving the row fades out and one entering fades in, φ^-1.5 (0.486 s; the user slowed it 2026-11-24, then asked a bit faster 2026-11-25) on an even ease in and out, cubic-bezier(0.382, 0, 0.618, 1), not --ease's quick start, the row moving by exactly how far a kept card moved; the leaving card keeps its look and slides out to the left, fading only in the last φ⁻² of the move, while its focus ring fades out and the arriving card's fades in (script animations, since the TV turns focus transitions off; the user, 2026-11-25). Positions are read as drawn, so a held or quickly repeated key carries on from where the row is, at speed (ease out only, started on the same frame), with no jump or pause (`useRowSlide`); at the row's end the last card's
  right edge stops on the right margin and the ring moves on along the row (ip.25, below). **OK plays the episode at once** (resuming one started), or on an episode with no file does what the head's
  button does (Download). The first screen opts out of the TV's scroll manager (`data-scroll-mode-*`), and focus coming back into
  it from Cast glides the page to the top (0.618 s, `--d3`, on `--ease`; instant with reduced motion; on a computer only when the
  keyboard moved it). The page opens with the selected episode in the first slot, or, near the end, with the row at its end.
- **Selected is not focused (the user, 2026-11-18, cx2 of `series7-bg.html`):** the selected card keeps its Bφ⁶ size and band, and
  the band takes a **wash of the primary**, 38.2 % (φ⁻²) at its leading edge, gone at 61.8 % (φ⁻¹) of its width, over its glass
  (a plain linear-gradient, webOS 6), the ink unchanged; no ring is drawn round it. The blue Bφ⁻³ ring is the remote's or the
  keyboard's focus only and is added to the wash, so on the TV, where focus in the row selects, the focused card is the big card
  with the wash and the ring. On a computer the mouse shows the wash and no ring, and the pointer over a small card draws the Bφ⁻³ ring in the solid primary, the guidelines' field ring and the keyboard's, on every card on the page: the episodes (the
  selected one over its wash) and every row under them, Cast, Guest Stars, Next Up, More Like This and the rest; every other page
  keeps upstream's 0.135em hover (the user, 2026-11-18/19: "this is the thickness!", "Cast and Guest don't have the same hover
  including selected Episode", then every row; the
  user, 2026-11-18: "blue but somehow faded out? or thinner?"); the keyboard's ring stays Bφ⁻³ solid. The watch bar is clipped to the still's
  corners on every card. **No two rings touch:** at least Bφ⁻² of clear ground between rings; the season pill draws its ring
  inside its edge and sits Bφ⁻² above the stills, and the selected card has no ring at rest, so Bφ⁻² stays clear.
- **TV:** the description stops at Bφ⁸; the track controls are the computer's quiet ones at the TV's B, each a remote stop with
  the Bφ⁻³ ring round it, opening the TV's own list (the user, 2026-11-18, [track-dropdown.md](track-dropdown.md)); in the light
  theme the pills take the computer's white glass, webOS 6 and earlier keeping the dark ([card-glass.md](card-glass.md));
  the credit names are no D-pad stops, and *more* is one only where the description is cut (TVR34 below); the season pill is B + 2 Bφ⁻¹ high with no 40 px floor. The selected card takes the wash above,
  the focused one the blue ring too; its band is the TV glass (black 66 %, white, no blur). iPadOS Safari's desktop-class user agent gets the computer
  page; an iPad that reports a mobile user agent gets the phone page, unchanged. **Tablets (the user, 2026-11-19):** a touch
  tablet under 900 px wide (iPadOS Safari's desktop-class agent in portrait) draws the title page as the computer's (`Root
  tabletAsComputer`), so it fits in landscape and flows in portrait as a computer window of that shape; the rest of the app keeps
  its tablet page. A swipe across the episode row pages it as the arrows do (`touch-action: pan-y`), and a tap selects a card as a
  click does (a card with no file shows the cloud disc, which a tap or a click on it opens).
- **Play (option E, one line since 2026-11-26):** [buttons-and-row-actions.md](buttons-and-row-actions.md); it reads *Resume* while the title is part-way and names
  an episode by its code, *Resume S2:E3* / *Play S2:E4* (the user, 2026-11-25; it replaced "never Resume" of 2026-11-17), on the older
  episode and other title pages' Play too (*Resume* / *Play*; the controller's command resumes). Nothing sits beside the action pill.
- **Polish (P1–P7 of the Astra review, approved by the user 2026-11-21), built, not accepted:** in the light theme the hero's
  glow loses its B-wide layer (title and reading Bφ⁻², facts and tracks Bφ⁻³ and Bφ⁻²); the TV's Play small line 85.4 % on the
  unfilled part ([buttons-and-row-actions.md](buttons-and-row-actions.md)); the computer's episode pager a capsule of the
  season pill's height (40/18 B), arrows 40/18 B (≥ 40 px), chevrons Bφ⁻¹; the TV track list's rows (now design A's, 2026-11-23)
  ([track-dropdown.md](track-dropdown.md)); the episode cards' bullet at 61.8 % and the star centred on the score, the caption's own size (1em, B; the user's choice of 2026-11-26, it was Bφ⁻¹); the
  rating chip's chevron Bφ⁻¹, Bφ⁻² after the marks ([ratings.md](ratings.md)); the mouse's hover ring 4.25 px (Bφ⁻³ of the 18 px
  reference B) at every window size, the keyboard's focus growing with the page. The season list opens on the current season.
- **Episode row (series):** full width under the head on the gutter. The season pill (40 px high, a named exception) and the
  arrows on one line, *Next episode 21 Nov* B after the pill when Jellyfin knows an unaired episode; Bφ⁻² to the stills. Small
  stills Bφ⁵ (199.6 × 112.3) with their two lines under them (Bφ⁻² above); the **selected** episode, the one on Play, Bφ⁶
  (323 × 181.7) with the wash (above) and its two lines in a bottom card-glass band ([card-glass.md](card-glass.md)).
  Bφ⁻¹ apart, top-aligned; the row a fixed height, the selected still's, so nothing under it moves while a selection
  animates (the user, 2026-11-17). **Whole cards only:** k = 1 + ⌊(W − Bφ⁶) ÷ (Bφ⁵ + Bφ⁻¹)⌋
  (B grows with a computer's screen, so the count follows the window and B), the rest empty; the row opens at min(selected, N − k), so the selected episode sits near the
  start with earlier ones behind it. A click on a card selects it (Play and the track controls follow at once) and the
  change is animated: the new card grows Bφ⁵ → Bφ⁶ while the old one shrinks and the cards after them slide, over the mod's
  0.486 s (φ^-1.5) and cubic-bezier(0.382, 0, 0.618, 1), each caption fading in at its new place, band or under the still; instant with reduced motion,
  and the row does not scroll. Its **title is a link to the episode's page**. The arrows page k − 1 cards; the pill names the
  first card's season and jumps to a season. No wider gap before a season's first card (whole cards only).
  **A strip like Cast on the computer (Group B, approved by the user 2026-11-26, built, not accepted; it replaces "whole cards
  only" there):** every episode in one strip open to the window's edges, so it is filled to the right edge with the last card
  cut off and never leaves empty room. It scrolls natively (`EpisodeStripRow`, the gutter is the rail's own padding), so a
  trackpad, a wheel and shift-wheel move it as smoothly as the page (the user, 2026-11-26: "Scrolling a bit jiggly"; the mouse
  no longer drags it). **Two lines hold it, as on Netflix** (the user, 2026-11-26): the Season button's left edge and the ‹ ›
  pager's right edge. A card clicked or focused while partly past the left line slides until its left edge meets the Season
  button's; one partly past the right line slides until its right edge meets the pager's, the next card showing beyond it so
  the next click is there; a whole card does not move. Next starts its page on the Season line, Previous ends its page on the
  pager line; at the far left episode 1 rests on the Season line, at the series' end the last card on the pager line. Every
  move is one glide of 0.486 s on the even ease, cubic-bezier(0.382, 0, 0.618, 1), stopped by the user's own scrolling; a click
  grows the card over --d1 (0.236 s). The keys keep round 7d's focused-first slide (the selected card on the Season line;
  anchored at the strip's end). It opens with the selected episode on the Season line, or at the strip's end. The pill names
  the first card wholly in view. The TV keeps the windowed row and its slide, with one card more than fit whole, so its row
  runs to the window's edge too. **An episode with no still of its own** (one not aired yet, a season TMDB has no pictures
  for) shows its TMDB still when Jellyfin has none, else the series' Backdrop, never a grey box (the user, 2026-11-26).
- **About ⟨title⟩** at the foot after the rows: row title Bφ¹ / 400 with Bφ² above and B below; two columns 61.8% : 38.2%,
  Bφ² apart; labels 61.8% in a Bφ⁴ column (the file's Bφ³), B before values at 400 / 76.4%, rows Bφ⁻² apart, a wrapped track
  hangs B; words only. Left: Created or Directed by, the details (Writers, Studios, …), Genres, Age rating, Tags, all of them,
  then the external links. Right, the selected file (the head's Video control, or the selected episode's): *Episode*, *Versions*
  (several files: one line each, the selected one in the primary with the check, a click selects it) or *Version*, *File*,
  *Video* (two lines), *Audio* (six lines, then *N more*), *Subtitles* (a paragraph per format).

**Video, Audio and Subtitles as quiet controls (ds.t19): approved by the user 2026-11-08, built, not accepted, computer first look.**
On a computer the track strip under the pill is three quiet controls with one chooser ([track-dropdown.md](track-dropdown.md)),
s0 under the pill; a series page shows them for the selected episode, and Play sends the episode's choices.

**Person page on the golden head (ds.t15), the user's brief 2026-11-07, built, not accepted, gate 1 on beta (computer, dark).**
On a computer a person's page takes the title head and rows below as they are (`jfmod-titleTop`, `TitlePage.tsx`): the photo at
poster : column = 1 : φ², the name s2 / 700, Born and Birth place as metadata words with a bullet between them, the ♥ ⋯ pill (a
`.short` pill, s-2 padding), the biography at B in the reading measure (at most s8), the IMDb / TMDB links at B, and the
filmography rows as the title rows (s1 titles, s5 posters, s1 apart). Phone, tablet and TV keep the person's old head.

**Ratings and progress on title pages (ds.t16), approved by the user 2026-11-07, built, not accepted.** The ratings pill on a
first open hands TMDb over to the fetched sources ([ratings.md](ratings.md)); a file-less page's ratings now follow the entry's
later reads (every 3 s while the plugin fetches). On the series page an episode card whose file is on its way shows the corner
download mark and, under the pointer, the card's progress ring ([download-state-mark.md](download-state-mark.md)); a click still
only selects it.

**Series page, rows and Download's glyph (ds.t14): approved by the user 2026-11-07 (workspace `reviews/title-golden/series.html`),
built, not accepted, gate 1 on beta (computer, dark).** A series page has **no season row and no season page from it**: under the
head, a **season pill** (card glass, the season's name at B / 600, an s0 chevron s-2 after it, padding s-1 with s0 on the left, at
least 40 px high, full round) and the slider's arrow pill (s-3 padding, s2 buttons, s0 glyphs) share the row title's line, then
**one continuous slider of every episode** in order (Jellyfin's episodes joined to the plugin's list: its file state, air dates
and the episodes Jellyfin lacks; TMDB-only specials stay out). The pill names the season of the first card wholly in view at the
left edge, so it switches once a season's last card has passed and back when scrolling left; its list (menus.md) scrolls the
slider smoothly to that season's first card and leaves the selection. A season's first card has s2 more before it (s3 in all).
Cards are the poster card's 16:9 cell ([poster-card.md](poster-card.md)): s6 stills s1 apart, `N. Title` in 700 and
`24m • ★ 7.9` below, no description. The episode the page was opened on (`episodeId`: on Home, as Netflix does it, a Continue Watching episode with a file plays from its card, resuming one started, and its name opens the series page this way; any other episode on Home opens it from the card; Home's hero **More Info** on an episode does too (the user, 2026-11-26: "More Info should go to title page with the episode selected"), and a season's card on Home opens it on that season's first episode not yet watched, or its first (`inSeason`); the user, 2026-11-10), else the episode **last opened** (the latest `UserData.LastPlayedDate`; the next aired regular episode after it when that one is finished, Specials and episodes not aired yet skipped, so a finished episode does not offer itself again; the first episode of a show never played, watched to its end or up to date (review P3-2, 2026-11-28); the user, 2026-11-25: "the recent one should win, the one last opened; if no recent, the first one"; before that the first unwatched one, which offered Lupin's missing S1:E1 while S3:E1 was in progress), is selected (a 0.236em primary ring and a primary
title; hover keeps the 0.135em ring) and opens second from the left, or first when the two cards do not both fit in the part of
the strip the window shows (a phone; the user 2026-11-23, the computer's rule); a click selects. The pill's **main button follows the
selection**: **Play S2:E4**, or **Resume S2:E3** for an episode in progress (the user, 2026-11-25), **Download S1:E1** (blue, first) for an
episode with no file, or a disabled **Airs 14 Nov** (clock, hairline, muted ink) for one not aired. With a file the round cloud is no
longer in the pill: More has **Get Another Quality** for the whole series, the series' own cloud (review P3-10; the user's choice of 2026-11-26, the cards' ds.t11
rule), opening the same Get a Release dialog. Episode Retention, History and the per-episode download lines are gone
from the series page; the season total under the pill (`0 of 1 episode · 0% · 1 h 58 min left`) is the one download line
(the user, 2026-11-07). On a computer, hovering a card of an aired episode with no file and nothing on its way shows the poster
card's glass disc with the cloud: it opens the same Get a Release dialog as Download with that episode preselected in its scope
switch (`episodePage`); a click elsewhere on the card still only selects it.
**Phone, tablet and TV (the user, 2026-11-10, built, not accepted, gate 1 on beta):** the same pill and strip at each layout's
own B, with no arrow pill (touch swipes the strip; the TV's D-pad walks it, Enter selects). Pill row s1 above; phone stills s5
s0 apart, tablet and TV s6 s1 apart; a season's first card has s1 more. On the TV the selection keeps the 0.135em ring and the
focused card takes the 0.236em one; the pill takes an s-3 primary ring on focus (ds.t20's first screen on the computer and
the TV instead: the wash and the blue ring, as above).
A card selected while partly off the strip slides to its left edge, whole (the user, 2026-11-10).
**Description and Tags on phone and tablet (the user, 2026-11-10, built, not accepted, gate 1 on beta):** a description longer than
3 lines is cut at 3 and Tags at 1, with an ellipsis and a lowercase **more** (the full ink `--text`, 700, the text's own size, s-2 after it) at
the end of the last line; opened, the full text ends in **less**. A text that fits gets neither; the TV shows it whole, a computer
cuts Tags and a series' description since ds.t20 (below) (`Clamp` in TitlePage.tsx, `.jfmod-clamp` in titleTop.scss).
**Quieter facts on Season and Episode pages (ds.t20, the user, 2026-11-11, `reviews/fable-design-review` P2, built, not accepted):** on a
computer the fact values are 400 in the description's 76.4% ink, the labels stay 61.8%, and Tags take one line with **more** (white
700 in the dark theme, the text colour in the light). The series and movie pages moved these facts to About (below).
**The selected episode's tracks on phone, tablet and TV (the user, 2026-11-10, built, not accepted, gate 1 on beta):** under the
pill, the selected episode's track controls as a movie's (track-dropdown.md): the quiet controls and chooser on phone and tablet
(the user, 2026-11-11), the strip on the TV; they follow the selection and Play sends the choices, as on a computer. On a phone the
controls are centred under the centred head, the phone's Bφ⁻¹ (10.75 px) apart (the user 2026-11-23, option 2,
[track-dropdown.md](track-dropdown.md)).
Rows on every title page (computer): titles s1 at line 1, s2 above and s0 below, on the gutter; posters s5, people s4, stills
s6, s1 apart. Order: **Cast** (actors only), **Guest Stars** (a series page's: the selected episode's, titled with its
`S1:E1 · Title`), the rest, **More Like This** last. **Download's cloud is s1** (the round actions' glyph size; Play's triangle
stays s0) on every title head, movie and episode too (the user, 2026-11-07: it read smaller than the strip, tick and heart).
Code: `design/SeriesEpisodes.tsx`, `TitlePage.tsx`, `_golden.scss` (ds.t14), `titleTop.scss`.

**Home's hero on B (ds.t13), approved by the user 2026-11-07 (workspace `reviews/golden-pages/home.html`), built, not accepted.**
The hero takes the golden head's type and steps (`_golden.scss`) on every layout, on the page gutter, Bφ¹ above its foot:
title Bφ² at 700, line 1 (phone Bφ¹); the metadata at B with bullets and a plain-text rating; the ratings on their own card-glass
pill under it (the hero wraps them in `.jfmod-metaRatings`, as the head does), B below; the overview at B, at most Bφ⁸ wide, B
below the pill; the action pill Bφ¹ below, Play's words at B in its 3.333em, More Info B, round actions Bφ² with Bφ¹ glyphs. The
top fade over the art is Bφ⁴. The font of every page is Inter since ds.t13 (was Noto Sans for the title and reading text).

**Bigger poster and golden track strip (ds.t12): approved by the user 2026-11-07 ("bigger i like more"), built, not accepted,
gate 1 on beta.** On a computer the poster is no longer s6: **poster : column = 1 : φ²** of the head's inner width after the s1
gap (`width: calc((100% - s1) / 3.618)`, 2:3 kept): 319.7 / 837.0 px at a 1280 window, 363.9 / 952.8 at 1440, 496.6 / 1300.1 at
1920 (measured; reference `reviews/title-golden/`, "Poster 1 : φ²"). **Named exception:** a proportion of the window, so it does
not follow `--jfmod-scale`. The reading measure stays at most s8 (845.6 px); the track strip takes the whole column
([track-dropdown.md](track-dropdown.md), ds.t12: 60.88 px fields s-1 under the pill). An episode's 16:9 still keeps its rule.

**Golden title head (ds.t10): approved by the user 2026-11-07, 18px base, built, not accepted.** Computer layout only (gate 1
on beta); phone, tablet and TV keep the D288–D295 values below. Reference: workspace `reviews/title-golden/`, its 18px proposal
and `NOTES.md`. Every length is a token of the golden scale in `design/_golden.scss`, declared on `.jfds.dev-computer:not(.layout-tv)`:
`--jfmod-scale` (unitless, default 1, the one zoom knob; set it on `.jfds`), `--jfmod-base` = 18px × scale (1.2097 × the 14.88px
root) and `--jfmod-s<n>` = base × φⁿ for n = −7 … 8 (written `sN` below; `s0` is the base). Plain px, so nothing compounds.
Code: `design/titleTop.scss` (the ds.t10 block), `Ratings.tsx`, `TitlePage.tsx`.

- Head: padding s1 / s2, font s0 (every em inside the head now reads 18px). Poster s6 wide until ds.t12, now 1 : φ² of the head (above) (2:3; an episode's 16:9 still keeps 27.6%),
  s-1 corners, shadow 0 s-1 s1 black 61.8%; column s1 from the poster.
- Title s2, weight 700, line height 1. Directed by s-2 below it, s0 at pitch φ, label and names in full ink, names underlined
  in currentColor, thickness s-6, offset s-5.
- Metadata s0 at pitch φ in 76.4% ink: year • runtime • R • Ends at • Watched, the rating a plain word (no box), bullets 61.8%
  ink with s-1 either side, lines s-2 apart. The watched check s0, s-3 before its words, same ink.
- Ratings on their own line s0 below the metadata ([ratings.md](ratings.md)), then the action pill s0 below them.
- Action pill padding s-2 on every side, so Play's round end nests in the pill's (the user, 2026-11-07: "Bad padding" on
  the proposal's s-2 / s-1). The end after the last round action is s-2 + (Play's 3.333em − s2) / 2 (13.31 px at 18 px), so that action's hover
  circle is as far from the pill's end as from its top and bottom (the user, 2026-11-07: "Padding"); a pill with no Play (`.short`)
  keeps s-2. Play s0 words, min width s4, side padding s0, glyph s0 with s-2 before its word, s-2 before the
  first icon; Play keeps 3.333em / 3em / 85.4% white. Icon buttons s2 round (40 px minimum), glyphs s1.
- Tracks s0 below the pill ([track-dropdown.md](track-dropdown.md)). Reading s1 below them, at most s8 wide: tagline s0/600 in full
  ink, s-2 to the overview, s0 at pitch φ in 76.4% ink; facts s0 below, s0 at pitch φ, s-2 apart, labels 61.8% with
  s-1 after them; values 400 in 76.4% ink and Tags one line with "more" since ds.t20 (above; was 600 in full ink, 3 lines).


**Status: approved 2026-11-06, D288–D295, built, not accepted.** Computer first look only; phone/TV specifics and full acceptance follow the user's first look. These values supersede the older presentation notes below.

## Season and episode pages (ds.t29)

**An episode with several files.** Its page, or a series' page, opened by another version's own id (Continue Watching lists the version being
watched) keeps that version for Play, the progress, the tracks, Watched, Favourite and More, and its address; opened by the episode's own id it
starts on the version the viewer is part-way through, else on the device's copy (`startsWith` in `SeriesEpisodes.tsx`). A file chosen in the
Video list goes before both. ✓ and ♥ are off until the file Play would start is known and read; an episode of one file (Jellyfin's `MediaSourceCount`) never waits. Play and More that wait for a read run for
the episode and the file they were pressed on, or not at all once the ring or the Video list is on another (`pressedOn`).

**Status: approved by the user 2026-12-22 ("Yes, build the Season and Episode pages", mockup workspace
`reviews/season-episode/mockup`); built, not accepted, gate 1 (computer and TV, dark). The phone and the touch tablet keep the older
head until gate 2 (`redesignedPage` in `design/Root.tsx`, the one rule for every part); a TMDB season's and episode's page keeps its own.**

- **The series page's own parts:** the hero, the facts line, the ratings pill, the action pill, the track line, the episode row
  (`EpisodeStrip`), Cast, Guest Stars and About. Play stands where a movie's and a series' does whatever the episode (1920 × 1080:
  72.6, 335.2 on the TV; 55.4, 290.3 on a computer), and the row under it too, but for an episode whose file is on its way: its download
  stands in the tracks' room, and is taller, so the row stands lower (about Bφ⁴ on the TV); on a computer it has no main button, as a movie then.
- **Title:** the season's name, or the episode's number and name, on **one line**, Bφ² at 700, at most Bφ⁸ + Bφ⁴ wide, cut with an
  ellipsis; when it is cut, the whole name stands in the tagline's place over the description, with no gap, and takes one of its lines.
- **Facts line** (`PathFacts` in `design/TitleAbout.tsx`), one line: the way back, then the facts. An episode: `Show › Season 5 • 14 Apr
  2026 • 1h 6m • ★ 6.7 • TV-MA • ✓ Watched 20 Dec 2026 · 3 times`; a season: `Show • 2026 • 8 episodes`. The links are underlined
  Bφ⁻⁶, Bφ⁻⁴ under the words, `›` with Bφ⁻¹ on each side; a long show's name is cut first. On the TV, Up from the ratings reaches
  them: a Bφ⁻³ primary ring, corners Bφ⁻³, its box Bφ⁻³ wider than the words on each side.
- **Ratings:** the pill holds the **show's** ratings (the plugin rates no season and no episode); the episode's own star is in the facts line.
- **An episode's page follows its row.** The chosen episode is the page's: title, facts, Play, ✓ and ♥ from what is held, at once or, on the
  TV, when the remote rests or leaves the row (as a series' page); the
  description, credits and tracks with that episode's one read; and once the row rests (its glide, 0.486 s; at once when the focus has
  left the row) the address, the download under the tracks, More's file items, Cast and Scenes (`useRowEpisode`,
  `integration/followEpisode.ts`). Until then the last episode's download and notices keep their room unseen (`.jfmod-behind`) and its
  playable rows are away; More waits for its own episode. An answer for an episode already left is dropped, and once the viewer has opened something else the page changes no address. With another file
  of the episode chosen, ✓, ♥, Play from Start and More are that file's (`useVersion`). Back from the player
  shows the kept page; a reload opens the episode at the address. An episode Jellyfin has no item for shows no ✓, ♥ or More, and its
  main button and time as any other: Play of a combined file, Download, or its air date (`pillStands`).
- **The layout it opened with.** Opened redesigned, the page stays so when the window is made narrower than 900 px, as a touch tablet's
  movie page looks (`keepDevice` in `design/Root.tsx`): upstream's own lists, which the older page shows, went as it opened.
- **A season's page** holds that season's episodes and starts on the one to watch. Its pill lists every season of the show and opens the
  chosen one's page. OK on a card opens the episode's page on the TV (as the season's list did); on a computer a click chooses it and its name links.
- **Gone:** the poster head, More from Season and the season's own list (their two reads of the episodes with them); the row has both.
- **First frame, preload and rows after the head** (ip.12 to ip.20) are the series page's.

## Home hero on a phone held sideways (ds.t23)

**Status: approved 2026-12-07 (the user: "approved, build the iPhone landscape hero"; workspace
`reviews/phone-landscape-home/mockup`), built, not accepted.** The phone page (`.jfds.dev-phone`) under
`@media (orientation: landscape) and (max-height: 500px) and (pointer: coarse)` (`PHONE_SIDEWAYS` in `Hero.tsx`), so a
tablet on the mobile layout and a narrow desktop window keep the upright hero; upright is unchanged. B is the phone's 17.4 px, every value Bφⁿ. `--jfmod-sal` / `--jfmod-sar`
are `env(safe-area-inset-left/right)` (the page is `viewport-fit=cover`).

- **Title:** one line with an ellipsis; 0.146em (Bφ⁻⁴ of its em) padding above and below, given back by negative margins, so
  accents are not clipped.
- **Height:** the window's height (`heroHeight()`, `Hero.tsx`), so Continue Watching starts under the fold; it follows a rotation
  (a width change), not Safari's toolbar.
- **Column** (`.herotext`): left, at the left inset + B, Bφ¹ above the hero's foot, 61.8 % of (width − both insets − 2B) wide,
  left-aligned. Title Bφ¹ 700; facts Bφ⁻² below, bullets Bφ⁻¹ either side; the description Bφ⁻¹ below; each one line with an
  ellipsis. Under 290 px tall the description goes. The ratings pill is not drawn here (no room); the title page keeps it.
- **Actions:** the phone's split row ([buttons-and-row-actions.md](buttons-and-row-actions.md)), B below the column's text, as
  wide as its content: Play at least Bφ⁵ with its time inside, ♥ and ⋮ in their own glass B after it.
- **Shade:** the foot scrim becomes a side shade, black 61.8 % at the left edge, 38.2 % at 38.2 % of the width, nothing at
  61.8 %; the bar's fade (D225, Bφ⁴) stays and the foot fade is Bφ³.
- **Edges:** the bar and Home's rows pad the insets + B either side ([top-bar.md](top-bar.md)), so the Dynamic Island covers
  nothing.

Code: the last block of `design/_golden.scss`, `heroHeight` in `design/Hero.tsx`.

## One page, built ahead (ip.23, 2026-12-23)

**Status: asked for by the user 2026-12-23 ("make sure the page is built before it reaches TV so it's almost immediate to display",
"Yes, build all steps and deploy to staging"); built, not accepted. The computer and the TV; the phone, the tablet's seasons and episodes and
the person page keep theirs. Nothing looks different once the page stands; where this section and the next one differ, this one holds.**

- **One page from the press to Back.** A movie's, a series', a season's and an episode's page is drawn once. There is no first frame apart from
  it, and nothing takes over: the shapes of the parts not known yet are the page's own, and each part comes in its shape's place.
- **Built while its card is selected.** A card under the pointer reads its title after φ⁻⁵ s (0.09 s), with all its page needs beside it, and once
  that has answered its page is built in idle time (ip.61; the TV reads after φ⁻² s, 0.382 s, and builds none),
  laid out in its place and unseen (`jfmod-titleAhead`), with its backdrop decoded: the head, the working controls, the tracks and the episode
  row with its stills. One page at a time; another selection, signing out or another user drops it. It is outside the document's body and
  `inert`, so the remote never finds its controls. It asks the plugin for nothing to be done and reads nothing at rest.
- **The press shows it,** focuses Play, lets it paint, and only then opens the address; the page's view takes the same page in, with its focus,
  its row's place and no second fade of the episodes' names. Back or OK pressed in between are the page's: Back stays on the card.
- **A computer's page comes in one go (ip.61, the user 2026-12-29: "it's still not spitting out the whole thing in one go"; approved: Codex Astra's four
  steps, workspace `reviews/title-one-go/astra.md`).** A click before its page is ready scales the card to .96 (`jfmod-pressed`, 0.146 s) and keeps the page
  behind until the new one, laid out unseen, has its first screen: controls, ratings, backdrop, episodes, its rows down to the window's foot and
  every picture in the window. φ⁻³ s (0.236 s) from the click at most: then it shows with what it has. A click elsewhere or Back in between ends it.
- **A title the server does not give (ip.62, the user 2026-12-29: "fix the endless spinner when the server fails to answer")** says *Unable to load this title*
  with **Retry**, in Shows' and Movies' own look (`TitleFailed.tsx`), at once for an error and after 15 s of silence; an answer that comes later still opens the
  page. The TV's focus goes to Retry. A page drawn from the item as last read stays. A title that is gone says *This title is no longer in
  the library*, with **Open Home**, also when the plugin's entry still names it, which opened the two pages in turn without end.
- **Rows never move down.** A row comes once those above it have answered, and About once all have, on every layout.
- **A press before it is built, on the TV,** draws the head at once from what is known, the row as shapes. A title not read yet has its words and its picture
  painted first, for 0.236 s (φ⁻³ s) at most each, before the address opens.
  What its page needs besides the item is asked for at the press (a series' episodes, the files of the one it starts on, a movie's and a
  series' entry: `readPressed`), and taken in once the words are painted, so Play and the tracks follow them in the page's own order. A title
  opened by its address asks as its item comes, before the page is built (`readAround`). The entry and its detail are one request
  (`GET /JellyfinMod/Title/{id}`, [API.md](../../API.md)), on every way in.
- **What still comes after the press:** the ratings, and what stands below the fold. A
  movie's page has its Cast from its first drawing, never shapes for it (ip.60, the user 2026-12-29); a computer's has Scenes, More Like This and About then too, and every title's rows are kept once read, so a page opened again
  asks nothing and draws none of them later (ip.59, the user 2026-12-29: "it redraws More Like This all the time").
  More pressed before the page is whole opens once it is, with all its items.
- **Pictures under the TV's screen (ip.70, the user 2026-12-31: "a small jiggle" on the first way down to Cast):** each row loads the ones of its first
  screen while the remote rests, so none is read, decoded or drawn while the page glides (`usePicturesAhead.ts`). Those further along a row come as it slides.
- The ratings' waiting stand-in counts for its shape's width alone, so the head's plate no longer darkens the picture for a moment.
- Code: `integration/titleFirst.tsx` (building, showing and handing over the page, the held press), `integration/titlePreload.ts` (when),
  `integration/titleOpening.ts` (the press), `integration/titlePage.ts`, `design/TitlePage.tsx` (`view` comes late), the foot of `design/titleTop.scss`.

## First frame and preload (ip.12–ip.13, 2026-12-20)

**Status: approved by the user 2026-12-20 (the order on the mockup workspace `reviews/title-first/index.html`; "Can you preload when
selected? And keep let's say 50 recent ones?"); built, not accepted, gate 1 (TV 1920 × 1080 and computer 1440 × 900, dark). A
movie's and a series' page on a computer and the TV, a season's and an episode's since ds.t29; the phone, the tablet and the person page keep theirs.**

- **Title, text and picture first.** The press draws the page's first frame: the backdrop, title, facts, tagline, description and the
  Starring and Directed by line, all real, with flat shapes where the ratings, the buttons, the tracks and the episodes
  will be (a movie's cast is real, ip.60). The rest of the page is built only after that frame has been painted, and the two change places in one frame with no
  fade; nothing moves, only the shapes' widths become the controls' own. No big spinner shows over it.
- **A picture that is late** does not hold the text: the text shows, the rest of the page waits φ⁻³ s (0.236 s) more for the picture,
  and after that the picture shows whenever it comes. Text not known yet is bars, one per line.
- **The shapes:** paper at 65 % (`.post.sk`'s look), no shimmer, blur or animation, round ends, in the page's own layout, so their
  places need no table of boxes. Ratings Bφ⁴ × Bφ²; the buttons one pill Bφ⁷ wide and as high as Play's glass; tracks Bφ⁴, Bφ⁵
  and Bφ⁴; the season pill at least Bφ⁴; text bars Bφ⁻¹ high, Bφ⁸ wide, the last line's 61.8 %. A title without a file has no track
  shapes. The finished page keeps the ratings' shapes until they are known, and a movie's still track line (its
  shapes while the language names are not known) until its own line is final (ip.19).
- **Differs from the mockup:** the season pill has no "Season 1" text (the season is not known yet), and a series has track shapes too.
- **The head's controls in the first frame (ip.17, the user 2026-12-21: "draw all buttons and episodes info"; built, not accepted,
  gate 1).** A movie with a file and every series draw their real head in the first frame, from the item: Play or Resume with its
  fill and time (a series' Resume S·E of the episode to watch, its time and Ends at), the round actions (Trailer, Shuffle, Watched,
  Favourite, More), and the track line (Video, Audio, Subtitles) of the file Play starts. They are the page's own components with
  the page's own values, so the finished page takes over with every control in the same box; the track line is still (`inert`)
  until then. A series draws them once its episodes are known (kept from the card's selection, else its read), the shapes until
  then; a movie without a file keeps the shapes until its page knows its download. The ratings and the episode row stay
  shapes.
- **How the backdrop arrives (ip.21, the user 2026-12-23: "if image is loaded it's spitted out", "useful if it takes longer than 100ms to show, otherwise I see no sense in it";
  built, on staging for the user's look).** It shows the moment it has loaded, with no fade. One that takes longer than 100 ms, counted
  from the first frame on through the finished page, has the server's BlurHash of it in its box until then, over a ground at the usual
  φ⁻³ (0.236) brightness (`useLate` in `Head.tsx`); a title without a BlurHash, and TMDB's, keeps the plain ground. The copy is 16 × 16
  pixels, made when the card is selected (`backdropBlur`). Where the backdrop is only the blurred ground behind a poster (the phone's
  title pages, the older person head), the copy lies under the picture in the same box, and the picture covers it. The cards follow
  [poster-card.md](poster-card.md), How a picture arrives.
- **The same episode from the first frame (ip.20).** The first frame draws before the address changes, so a card on Home carries the
  address it opens (`data-jfmod-opens`; a name's link has its own `href`), and the first frame and the read ahead pick the episode
  or the season from that, by the page's own rule (`startIndex` in `SeriesEpisodes.tsx`).
- **They work from the first moment.** Play, Trailer, Shuffle, Watched and Favourite run what the finished page's do, with the same
  file and tracks. A press that waits for a read (a version's, a combined episode's) runs only if its page has not been left and the same
  version is still chosen, and a version that cannot be read is a failed start. Watched and Favourite
  change exactly the state they show: with another file chosen they are off (`.off`) until that file's own state is read, and stay off when it
  cannot be. Play on a series' or a season's page whose episodes are still being read waits for the
  episode the page starts on (`playWhenKnown`), an OK pressed before it was drawn too; it is dropped when the viewer moves to another episode
  first, and Next Up is never played in its place. Episodes that could not be read are asked for again by the next Play, which says so when that
  fails too. With another version of a movie chosen (or listed first, as a part-way one
  is), the head is that file's: Play or Resume with its time, Play from Start, Watched and Favourite show and change its own state,
  once it is read. Favourite and Watched show their new state when the server answers (a series' Watched after its confirmation, which may be given
after the page has taken over); the page shows it, and the first frame only if it is drawn again before the page takes over. More
  pressed on the first frame opens the page's own More as the page takes over, because only the page adds some of its items (Play
  from Start, Another Quality, the versions, Refresh Ratings, Keep Series).
- **Keys meanwhile (TV).** The focus is on the main button as soon as it is drawn; OK presses it (held OK presses once), Left and
  Right move along the head's controls, Up and Down do nothing until the page is there. An OK pressed before the controls are drawn
  is remembered and presses Play or Resume when they are, never Download. A series with combined episodes waits for their own watched
  state too, which can move the episode it starts on (read ahead with the card); a page drawn before that answers, a second at most,
  keeps an OK on its Play the same way and then plays the episode it settles on. When the page takes over, its same button takes the focus,
  so the ring never leaves the screen. A dialog one of them opened (Watched's question) keeps the keys and the focus, also when the page
  takes over under it. Back returns to the card. On a computer the head's controls take clicks; the shapes do not.
- **The episode row's loading shapes** are shared: the phone's and the tablet's are flat too, with no "Season 1" text, at the same height.
- **Preload.** A card focused on the TV, or under the mouse on a computer, for φ⁻² s (0.382 s) reads the title it would open and that
  page's backdrop at the page's own address; moving past cards reads nothing. An episode's or a season's card on Home reads its
  series; a card whose press plays reads nothing. The 50 titles last selected or opened are kept, the whole item as the page reads
  it (with its watched state, progress and files, ip.17) and the compressed picture, in memory only; the head's words are worked out
  then, so the press does no Markdown work. A title's first selection also reads the server's language names (once), its entry and, for a
  series, its episodes and the files of the episode its page will start on, for a movie the item of the file it starts on when that is another version; a title kept already reads nothing more.
  Signing out, or another user or server, empties it. Only the selected title's backdrop is decoded before it is drawn (ip.23).
- **Kept data stays current:** the server's user data events (watched, progress, favourite) are written into the kept titles, the
  series' episodes and their files, and the visit's own read draws over what was kept. After a library change nothing asked for before it is kept (`integration/libraryChanges.ts`),
  and the card that rests selected is read again, once.
- Code: `integration/titleFirst.tsx` (when it stands and goes, its keys), `design/TitlePage.tsx`, `design/TitlePlaceholder.tsx`,
  `design/titleCommands.ts` (the head's commands from the item, also the finished page's), `integration/titlePreload.ts`, the foot
  of `design/titleTop.scss`.

## The page is its item's (ip.45, 2026-12-27)

**Status: asked for by the user 2026-12-27 ("just replace it in one go everywhere"); built, not accepted. Nothing looks different; every layout.**

A movie's, a series', a season's and an episode's page is drawn from the item and the plugin's answers. Upstream's controller and template are not there: its view is
empty but for the page. Where a section below speaks of upstream's hidden page or its selects for these four types, this one replaces it; a person's page and the plugin's
entry pages are still painted from the template.

- **Head:** `itemModel` (`design/titleModel.ts`), in upstream's words and order; the older head's facts line is upstream's own `mediaInfo`.
- **The page's choices:** the file, the tracks, the plugin's commands, Download's state and the retention mark are held per view (`integration/titleState.ts`), and Play,
  More and the menus read them there.
- **Rows** (`design/TitleRows.tsx`): Cast, Guest Stars, Next Up, Additional Parts, the schedule, Special Features, Scenes, Collections, More from Season (older look), More
  Like This last. Upstream's rules for which are there. Items are Home's `Cell`; people and scenes are a plain cell. Each row asks once, after the page stands, between
  two keys (`utils/betweenKeys.ts`); a movie's cast is in its first screen, and Down from an episode row that comes before the cast has it at once.
  A row not answered within 15 s is left out, so those under it come; Scenes come once the rows above them have answered (ip.64).
- **Older season list** (phone, touch tablet; `design/SeasonList.tsx`): one read of the episodes, with the plugin's missing ones between them.
- **Which page an address is** (`routes/DetailsPage.tsx`): the pressed card's type, else an earlier visit's, else the page's own read of the item.

## The head first, the rows after (ip.14, 2026-12-20)

**Status: approved by the user 2026-12-20 ("yes, build the page code and repeated calls fixes"); built, not accepted, gate 1. Nothing
looks different. A series' page on a computer and the TV, a season's and an episode's since ds.t29; a movie's first row is in its first screen, so a
movie, the phone, the tablet and the person page build their rows with their head, as before.**

- **Order.** The buttons, the tracks, the ratings and the episodes row are built first. The rows under them (Cast, Guest Stars, Next
  Up, More Like This, extras, collections and About's foot) are built after the page is shown, in a task of their own that a key
  press is served before.
- **Their place is held** a screen high (`.jfmod-footWait`, `tvResponse.scss`), so the page keeps its height and its scrollbar and
  nothing on screen moves when they come. Their place starts just above the bottom edge (52 px on the TV, 47 px on the
  computer), so for a moment that strip is empty where the first row's heading begins. A key pressed before they come builds them
  at once, before the page's own key handler runs, so Down from the head reaches Cast as before. A page kept for Back keeps its rows.
- **No wait for the signed-in user.** The page's React roots take the app's known server and user from their first render
  (`design/Root.tsx`), so their reads leave at mount; a new root used to find them a render or two later, about a second at CPU 20×.
- **The hidden Home stays still.** Opening a title no longer draws every Home card again (`useQueue` hands each card the same answer).
- Code: `design/TitleRows.tsx` (`useTitleRows`), `design/TitlePage.tsx` (`useCastNow`), `design/Root.tsx`,
  `hooks/useQueue.ts`.

## One read each (ip.15, 2026-12-20)

**Status: approved by the user 2026-12-20 (about the wasted reads: "fix these"); built, not accepted, gate 1. Nothing looks
different; every layout.**

- **The item once.** Upstream's theme music takes the read the press started (`readOpened` seeds its query); a movie's file chooser
  takes the files' streams from the visit's fresh read instead of reading the item again (`mediaSourcesKey`).
- **The entry once.** The watched mark's refresh starts from the button's state once upstream has bound it, so binding it is not
  taken for a change (`usePlayedRefresh`); a real toggle still reads the entry again. The opening's entry reads go out on the press
  (`fetch`, not axios, whose request left 0.5 s later behind the page being built), with axios as the fallback.
- **No Live TV read where none can be.** A series' Upcoming schedule is not read for a user without the Live TV permission, nor
  when the user's views have no Live TV: the server lists that view exactly when Live TV is on for the user (the permission, and a
  tuner or a second service), and programs exist only then. A user who hid any view from My Media, or views not read yet, count as
  Live TV, since a hidden view is left out of the list; a server that uses Live TV keeps the schedule (`mayHaveLivePrograms`).
- Freshness stands: watched state, progress and files come from the visit's own read, never from the preload or an older answer.

## Instant pages on the TV (ip.4–ip.5, 2026-12-16)

**Status: approved by the user 2026-12-16 ("Instant pages mockup and the 5 decisions — approved", mockup
`reviews/instant-pages/index.html`); built, not accepted, gate 1 (TV 1920 × 1080). Replaces the one paint below on the TV's movie
and series pages; the computer, phone, tablet and the TV's season, episode and person pages keep it. Its placeholders and its
swap are replaced by the first frame above (ip.12), on the computer too; the fade, the track line and Back stand.**

- **The backdrop shows at once** when it has loaded, behind the fixed scrim (its 0.236 s fade went on 2026-12-23).
- **The track line is drawn once.** A playable movie's line keeps its room from the first frame (flat shapes, `TrackPlaceholder`) and
  shows once its labels are final (`data-ds-tracks-final`: the strip's sources and language names are read, or no strip will come),
  a second at most; it is not drawn from upstream's first render and then again (`.jfmod-trackWait`, `tvResponse.scss`).
- **Back keeps the page.** A title page in the view cache is not torn down when it is hidden: Back from the player shows it as it was
  left, with its focus, and only the item is read again in place, so Resume, the time left and the watched mark are current. The view cache stays at upstream's 3.

## Speed fixes (ip.7, 2026-12-18)

**Status: approved by the user 2026-12-18; built, not accepted, gate 1 (TV 1920 × 1080 and the computer). Nothing looks different.**

- **The details come from the item.** A movie's and a series' credit line and details (Created by or Directed by, Writers, Studios,
  Genre) are drawn from the item itself, with the same words, order and links (`itemDetails` in `design/titleModel.ts`, every
  layout). Person and entry pages take them from the template.
- **The item is asked for on the click.** OK or a click on a card that opens a title page starts the page's own read in that frame
  (`readOpened` in `integration/titleOpening.ts`; a click that plays, opens a menu or marks Watched starts none, and resting on a card
  reads only its title's text and picture, ip.13). The answer waits for the page for two seconds at most and is forgotten once the page has taken it. Every click
  asks anew, and Back or a change of the item's user data never takes an earlier answer (`sharedItemRead.js`), so no page is old.

## Home hero piece by piece on the TV (ip.6, 2026-12-17)

**Status: approved by the user 2026-12-17 ("Home hero, piece by piece - looks good, let's try it", workspace mockup
`reviews/hero-loading/index.html`), and the cold start the same day ("remember last hero, but add a check if it's changed ... it
waits for the right one"); built, not accepted, gate 1 (TV 1920 × 1080, dark). The computer, phone and tablet keep the one paint.**

- **Text first.** The hero is shown the frame it is chosen: title, meta line, overview and buttons, Play focused, over the dark
  hold. It waits only to know whether its ratings line is there (ratings on, and a movie or series), so the bottom-anchored text
  never moves; a second at most, as before (`drawTogether` in `integration/homeTab.ts`).
- **The backdrop fades in** under the text over φ⁻³ s (0.236 s, `cubic-bezier(0.236, 0, 0, 1)`) once it has loaded, as the title
  pages' does; the scrim and the foot stay, so the text reads the same before and after (`.hero2.jfmod-heroFade`, `tvResponse.scss`;
  `useLoaded` from `Head.tsx`). In the light theme the room under it is the dark paper `#202020`. A kept Home (Back) does not fade again.
- **The ratings pill holds its place** while its values are on their way: the stand-in's glass shows with the ratings spinner
  (`.jfmod-rspin`, [ratings.md](ratings.md)) where the first mark goes, and the values replace it (`.jfmod-rwait`). The pill's width
  before the values is the stand-in's (the user's ticked sources at their widest values), so a title with fewer values narrows the
  pill once; nothing else moves. Departure from the mockup, which drew the settled width from a remembered hero.
- **The app's start: never one hero and then another.** What is remembered is how Home was last read (the user, the server and
  its rows' parameters, `jfmod-homeRead` in local storage, written on every layout), not the hero itself. The app's first script asks
  that read again, whole, in one request (`GET JellyfinMod/Home/FirstScreen`, `utils/firstScreen.ts`; ip.23), and its answer is in the
  query cache before Home mounts (`utils/homeReads.ts`). The TV's hero chooses only from a settled read (`HomeHero.tsx`), so Home
  draws at mount the last hero when nothing changed and the new one when something was watched elsewhere; when there is no answer by
  then, the hero room waits for its own read and the hero is drawn once. It is asked only of the server the page came from: an app whose saved
  address is another name of its server starts without it. The hero gets its frame before the rows are composed
  (`homeTab.ts`, four frames at most). The newest-title fallback is asked only while nothing in progress is known. Not sped up: an
  episode that needs its series read.

## The Add to Library page (ds.t26)

**Status: approved by the user (through the coordinating session: "Approved"; workspace `reviews/add-to-library/mockup`), built, not accepted; gate 1
passed on staging (computer and TV, dark; the user, 2026-12-22); gate 2 (phone, tablet, light) built.** The page of a TMDB movie
or series that is not in the library (`#/details?tmdbType=movie|series&tmdbId=N`, `BrowsePage.tsx` `TitleHero`) is drawn as that
title's library page will be, from TMDB's answer, on every layout, by the library's own rule (`Root tabletAsComputer`): the
hero on a computer, a touch tablet and the TV; the poster head (D288–D295) elsewhere (a phone, a window under 900 px without
touch). After Add the library page opens with the main button in the same place (the user: "keep buttons on the same position
everywhere"); only its label changes. A TMDB season's or episode's page keeps the old poster head. Every value is the hero's or
the phone head's; nothing new is drawn.

- **Root:** `jfmod-titleTop jfmod-titleE` (`jfmod-titleMovie` without an episode row), `jfmod-screen1`, `Head hero`.
- **Facts line** (`FactsLine`): year, three genres at most, the runtime or the regular seasons, the US age rating (else the
  first); no Ended / Continuing (Jellyfin's, after Add).
- **Ratings pill:** TMDb alone, as a percent ([ratings.md](ratings.md)).
- **Actions:** **Add to Library**, blue, alone in Play's glass ([buttons-and-row-actions.md](buttons-and-row-actions.md)); the
  TV's first focus.
- **Reading:** the description, cut as on the library page (`fitOf`, `useFitLines`, `Clamp`; on the TV its "more" is
  a remote stop that opens the whole text, TVR34), and the credits line, *Directed
  by* or *Created by* and *Starring*, names not linked.
- **A series:** the season pill and the episode row (`EpisodeStrip`, `useSeriesEpisodes(undefined, browse)`) on the first season
  TMDB has episodes for (regular seasons first, Specials last). The pill lists every season with episodes; choosing one reads
  that season (one `Discover/Title?season=N` per season shown, the last kept on screen while the next is read; its
  cards take no focus and no press meanwhile, and Down on the TV stays on the season pill until the new ones are in). While the first
  is read the loading row holds the room and the hero is already drawn. Cards carry no file mark; on a computer a card's title
  opens the episode's TMDB page; OK on the TV selects only.
- **Below:** **Cast** (TMDB's billed actors, the character under the name) and **About ⟨title⟩** (Directed or Created by,
  Writers, Producers, Genres, Age rating; no file column).
- **Keys:** the title page's path (`useDpad`): Add → season pill → the row → Cast, Up retracing it. Opened from the search grid
  with OK, Add has the focus (focus ownership: a page opened while the top bar holds the focus leaves it there).
- **Poster head (a phone):** the library's poster head: the poster, the title, *Directed by* or *Created by* underlined, then the
  year, the runtime, the age rating as a badge and the TMDb rating stacked, and a series' *N episodes · M seasons* line (TMDB's
  regular seasons, as the library's line holds it, so Add stands where the library's main button will); **Add to Library**
  alone, across the split row's glass on a phone (`jfmod-split jfmod-inside`); the description at 3 lines with "more"; then the library phone's fact lines (*Starring*,
  *Writers*, *Producers*, *Genres*); a series' season pill and slider (`EpisodeSlider`, its pill reading the chosen season as
  above), then Cast. No About (the library phone has none).
- **Without TMDB data:** no backdrop draws the poster in the hero's place, as a library title does; no score, no ratings line; no
  description, no reading text. A season TMDB does not answer for leaves the row out.

## Drawing the page (smoothness, 2026-11-25)

**Status: built, not accepted; first look on the production copy (computer, dark). The user, 2026-11-25: "the background blinks
… the whole page keeps re-adjusting and moving".** No look changes: the settled page is the approved one.

- **One paint.** A title page is laid out and measured hidden (`opacity: 0` on the page's root inside `.jfds`, so the ground still
  covers the window) and shown once its name, a series' episodes and entry, and the head's picture are in, two frames later so
  the first screen's fit has run; after 1 s it is shown with what it has (`TitlePage.tsx` `useDrawn`, `SeriesEpisodes.tsx`
  `pending`). **Shown the moment it is ready (ip.19, 2026-12-22; built, not accepted, nothing looks different):** the two frames
  count from the page's own commit and the second one draws it, the description is fitted again in that commit, a computer's and
  the TV's series page with a Backdrop takes its words from its item until upstream's hidden page is filled, and a movie's track
  line stays (still, `inert`) until its own has its final labels, where it used to turn into shapes for a moment. Nothing new is drawn while it waits: the ground and the app's own spinner. A series' page also waits for the episode
  stills in the window (`useStillsLoaded`, the user 2026-11-26: a reload of Lupin showed grey stills for a moment), within the
  same second; those stills load at once instead of lazily, a discovered series' list on its way keeps the page hidden too, and
  a picture still on its way when the second is up leaves its card's room empty instead of grey (`.jfmod-postWait`; a card with
  no picture keeps its grey and glyph). The settled page is unchanged. **Nothing of upstream's template paints first** (the user,
  2026-11-26: a full-width grey bar flashed on a reload, upstream's `.detailRibbon`): the template is hidden from the moment the
  view is inserted until the item's type says who paints the page (`titleOpening.ts` `TITLE_STOCK`, three seconds at most),
  and a season's or an episode list's still on its way leaves its room empty instead of grey.
- **A title seen before** (a season, an episode, a person, and every title on the phone) draws from the item as last read (`nativeEntryDetails.js`, the `Seen` query key), so it never shows the
  page without an item (the poster head and the Seasons row) first; this visit's read then updates it.
- **Home keeps every place from the start** (`integration/homeTab.ts` `drawTogether`, `utils/homeHold.ts`; placeholders allowed,
  the user 2026-11-25): the hero's room is reserved at once (its height comes from the window) and the hero is shown in it when
  it is chosen and its ratings line has settled; the notices and the rows are shown together as soon as the setup and Trakt
  notices know whether they show, a second at most, so nothing arrives above a row already on screen. The TV's settings buttons
  under the rows are held with them. A row's loading cards are as tall as the cards that replace them (`poster-card.md`).
  **Back to Home puts it back** (the user, 2026-11-26): with a mouse or a touch Home keeps the page's scroll and every row's
  while it is on screen, and a Back navigation returns each row and then the page there once their cells are in (five seconds at
  most, never against the user's own scrolling; `homeTab.ts` `restoreScroll`); the TV restores its focus instead.
  The title page keeps the one paint: its first screen is fitted to its data, so no placeholder can stand where the content lands,
  with one exception: **a series' episode row keeps its place while its episodes are on their way** (the user, 2026-11-26: Peaky
  Blinders showed no episodes for a couple of seconds). Shown after its second with Jellyfin's episodes or the entry still loading,
  or the plugin still reading a discovered series' full list, the page is laid out as a series' and the row stands at its own size
  with loading cards: the season pill's room and blank stills with the poster card's TV glyph (the computer's and the TV's first
  card at the selected size); the pill keeps upstream's Play until the episodes arrive. With no episodes at all there is no row
  (`SeriesEpisodes.tsx` `loading`, `LoadingRow`).
- **The ratings line is waited for on the older head** (a person's, and a season's and an episode's on the phone and the tablet; `useRatingsSettled`): it keeps a line's room while it reads and gives it back when the title
  has none, which moved a season's and an episode's buttons and text up 65 px after the page was shown.
- **The player's timeline keeps its height** before the times are known (a zero-width strut of the times' size, `_runtime.scss`),
  so the title and timeline do not jump when playback opens.
- **Between pages** upstream's full-window Backdrop is cleared when a title page hides, so it never shows for the frames before
  the next page.

## External links (D276/D277)

**Status: approved 2026-11-06, D276/D277, built, not accepted.** The bottom `.links` line shows only sources
without a displayed popup row: TVDB, other `ExternalUrls`, or an unticked/unavailable rating source. Shared
RT and Metacritic site links give way to either corresponding row. With no ratings (off, unsupported,
failed or empty), keep every link. Keep a one-line reservation while the ratings decision is pending,
then draw the remainder or collapse once; ratings off draws at once. File-less pages build IMDb, TMDB
and Trakt links from the entry's ids, including series ids for child pages, by [ratings.md](ratings.md).
Hide the line entirely when `layoutManager.tv || !appHost.supports(AppFeature.ExternalLinks)`; TV never
gets links from ratings either. No server metadata is changed by opening a link.

## Title head (D288–D295)

Base 1em (computer 14.88 px). The head remains stacked, never split. Top/bottom padding 1.618em (φ¹), poster 27.6%,
0.618em corners (φ⁻¹), poster/column gap 1.618em (φ¹). Title 2.618em/600 at pitch 1.236; Directed by 1em (φ⁰), its
label 85.4%, 0.382em below the title and 0.382em before meta items, spaced 1em. Meta to pill 1.618em.

Status and reading each stop at 46.98em (φ⁸); file track pickers retain the full column. Pill to status 1em; status (or pill
when absent) to reading 1.618em. Tagline 1em/600 at pitch 1.618; 0.382em to overview, 1em at pitch 1.618. Facts 1em
below, 0.854em at pitch 1.618, 0.382em apart, labels 61.8%, names 600. Tags clamp at 3 lines. Links 0.854em, 0.618em
below facts; keep only sources without ratings (D276), none on TV.

For a title with no file and no active download, Download is the blue `.play.mainb` with the cloud glyph, first in the pill,
and the status slot is empty. A user without download permission sees the slim Not Downloaded line; Unaired shows its date
line and no Download. Active states retain the compact paper card ([download block](download-block.md)).
With a file to play, the cloud is not in the pill (the user's choice of 2026-11-26, the cards' ds.t11 rule on the title page;
before, it sat at the pill's end, 2026-11-07): the pill is Play (or Resume), trailer, Played, Favourite, More, and More has
**Get Another Quality** in its first group, right after the download item (a series' Download All, upstream's Download on an item
that has it), else after Add to Playlist; Delete stays last (`DOWNLOAD_ANCHORS`, every More menu, [menus.md](menus.md)), which opens the same Get a Release dialog the cloud opened (a series' whole series, as the cloud did); movie, series (the whole series),
season and episode pages, every layout. With no file, Download stays the blue main button.
On a computer the pill is split in two glasses, Play with its time (two lines at Bφ^-0.5 / 400, both at 85.4 % ink: the user,
2026-11-28, "use the same color for left as for ends") and then the round actions (S · split row, the user 2026-11-28; values in [buttons-and-row-actions.md](buttons-and-row-actions.md)); a part-way title's rewind (upstream's play from
the start) leaves the pill for More as **Play from Start**, its first item (the user, 2026-11-28: "keep play from start in ⋮").
The TV has the same row at its B and a tablet on its own pill; the phone has the time inside Play and only ♥ and ⋮ beside it, the
trailer and Mark Played at the top of More (gate 1 approved 2026-11-28; the phone's design "looks good"; values in
[buttons-and-row-actions.md](buttons-and-row-actions.md), [menus.md](menus.md)).

A played title with a valid `UserData.LastPlayedDate` ends its metadata with a blue 1.236em check, 0.236em before
`Watched <medium locale date>` at 85.4%. The user's build brief includes ` · N times` from `PlayCount >= 2` on this line
and the computer tip. No date adds no metadata; the button still says Watched. Unplayed keeps Mark Played.

Focus: Download (or first pill icon), right through the pill; ratings above; View Queue then the state action below,
then facts' linked names and Cast & Crew. Status line, ring, marks, pack and bar are not TV stops. Series/Season Played
confirmation (D281) is retained. Code: `design/TitlePage.tsx`, `Head.tsx`, `titleTop.scss`, `components/DownloadBlock.tsx`.


**Status — D281, approved by the user, 2026-11-06; implemented, live acceptance pending:** the Series/Season header's
Played button and title-page poster pill ask through the [shared confirm](shared-chrome.md) before awaiting an explicit
mutation for the captured item and direction. The same guard covers an episode row's Played action (immediate for an Episode).
Native custom controls keep their state update and refresh event; cancellation makes no change. Home hero Series/Season
Played uses the same guard (review fix, 2026-11-06; built, live acceptance pending).

**Review fixes (2026-11-04), built, not accepted:** painted episode rows and title cards forward cancellable remote `command` events with their detail to the original hidden card host, retaining the painted opener for menus. Consumption by upstream is reflected back to the original event so Play/Menu do not fall through to global playback actions. Click/context-menu behavior and approved markup stay unchanged.

**dsF sweep (2026-11-04), built, not accepted:** `by` reads `Directed by` / `Created by`; details are `.tags` lines (`Label: <b>value</b>`), links bold, More from Season below the cast; season and series show the mockup's counts; the phone's row drops Played and the state takes the heart's place; the bar lights the title's library. `renderOverview` selects `p.overview`, because a painted `div.overview` inside the view crashed the controller.

**dsD (2026-11-04): built, not accepted.** The user's native-markup instruction supersedes the earlier rd3 restyling.
Approved source: workspace design-system `head`, `actbar`, `sect`, `cell`, season/episode rows and title pages.
[Complete CSS delta, behavior, retained upstream infrastructure and runner inventory](../dsD.md).

`design/TitlePage.tsx`, `Head.tsx`, `TitleRow.tsx`, `TrackField.tsx`, `DlBlock.tsx`, `Pending.tsx`, `Ratings.tsx` and
`BrowsePage.tsx` own the visible movie, series, season, episode, person and TMDB browse markup under `.jfds`.
They output source elements/classes with the copied source stylesheets nested at import. They do not restyle the legacy template.
The original template remains hidden as the controller's data/select/command host. Upstream and mod data/actions remain owners.
Dashboard, mod settings, wizard and other native detail types retain their existing presentation.

The source head has the poster and one column (27.6% / remainder, 1em gap). Phone: centered poster at 61.8%, title and metadata,
then the action pill and 5% content gutters. The source art ground, static image/filter/fade, title/reading text (Inter since ds.t13), Inter dense
controls, white Play, glass pickers and solid TV/capability fallback values are unchanged. Root observes real layout/theme markers
without a reload. A shared upstream heading rule is neutralized so it cannot truncate titles or replace the source phone size.

Real images stay lazy. Missing/failed images retain 2:3 poster or 16:9 still boxes and the source fallback glyph. Corners follow the
source .618em. Native cells hold three caption lines even when empty. Row/still focus and hover rings stay outside the art box;
no card paint containment is introduced. Lists and histories scroll to their final entry.

Actions dispatch the existing controller handlers. Play reads the same original source/audio/subtitle selects and resume mode;
card Play forwards the original shortcut command. Played awaits its captured mutation; Favourite still clicks its existing custom control. More carries the
real painted opener and retains mod registrations, deletion warnings/return and permissions. Download uses the same picker.
The existing playback black screen and spinner clean up on every success/error/cancel/rejection/navigation path.

Original titles, taglines, metadata/tag/external links, series air time and secondary facts remain. Native extra card sections keep
their original loaders and commands; missing seasons/episodes keep their ordering and import replacement. Person birth/death/place
facts and their links are read from the existing controller. Chapter playback keeps its position and sort context. A TMDB person
with no native destination remains an inert, reachable person cell. No fixture-only recommendations or ratings are invented.

Versions, tracks, download/pending states, retention badges/disclosures, per-file history, Trakt, Add/Undo and ratings preferences
follow their guides' dsD sections. Earlier `.jfmod-titlePage`/`titlePages.scss` visual measurements are superseded by the source CSS.

Verification uses the offline dsD/dsC browser runners with real components, original controller functions, source styles and blocked
network. Compiler/linter results are recorded with the slice. Server-backed and physical webOS acceptance remain unrun under the
user's environment restriction; this page documents a built slice, not accepted or deployed behavior.

Every row on a title or browse page (`TitleRow.tsx`) sits on upstream's scroller, with the same arrows and focus walking as Home's rows (D252).

**Row arrows (ds.t5, 2026-11-05, the user was told; built, not accepted):** the rows' arrows are the library toolbar's small glass pill and chevrons (`.actbar.static.glassy`, padding 0.236em, buttons 2.618em, 46 px tall at the computer's 14.88 px), not upstream's large buttons. They sit on the row title's line at the row's right edge, centred on the title's text (`top: 2.165em`) and entirely above the posters: 8 px clear at 1440 and 1280, dark and light. A computer only (`dev-computer` with a fine pointer) and only while the row can scroll: tablet, touch and TV have none and scroll by swipe or focus. At either end the arrow that cannot move is dimmed (`.dbtn.off`, 45 %). Home, title, browse, Search and Favorites rows draw the same pill (`emby-scrollbuttons/ScrollButtons.tsx`, `_runtime.scss`). The scroller re-measures when a row's cells change, because Home's skeletons give way to data without the frame changing size.

**Home hero height (ds.t4, 2026-11-05, built, not accepted):** on a computer the height follows the window's width like the mockup's frames: up to 1280 px wide 720 × 0.764 (550), up to 1919 px 900 × 0.618 (556), up to 2559 px 1080 × 0.618 (667), from 2560 px 1440 × 0.618 (890). Phone, tablet and TV use the window's height. Episode stills keep the mockup's `overflow: hidden`, so the image follows the ring's corners.

**TV response repair (2026-12-11, TVR2; built, not accepted):** A covered combined episode keeps its own episode identity and credits even while a native missing-episode placeholder remains. Playback uses its visible owner and mandatory source; runtime, progress, remaining time and resume use that source. A Video choice on a native episode updates those same fields before Play. Episode recency uses the viewer's per-version `lastPlayedDate` from the plugin, since the host can project an alternate's date onto the primary DTO. Explicit null means never played; older plugins without the field retain the legacy fallback.

**About link focus (TVR7, approved by the user 2026-12-11 from the live-style screenshot):** TV inline links use the existing primary ring, 0.236em (Bφ⁻³), offset 0.146em (Bφ⁻⁴), with 0.236em corners; no text or row geometry changes. Code: `tvResponse.scss` under `jfmod-tvResponse`. Built, final acceptance pending.

**TVR6 held-input visibility repair (built, not accepted):** a single episode press retains the approved 0.486s glide. Repeated held presses finish pending rail/ring/arrival-opacity animation and move the actual selected card before paint, preventing selection from outrunning the visible rail. An immediate direction reversal remains part of that held run; once the key is released for a frame, a later single press uses the normal glide.

**TVR17 the row moves ahead of the page (fix round 2, 2026-12-12; built, not accepted):** on the TV's episode row Left and Right move the ring, the selected card and the head's main button with its time at once (`Play S2:E3`, its progress fill, `24m left`, and what OK does), and nothing else on the page is drawn for the press. The rest of the page follows when the remote rests: the Video, Audio and Subtitles line, About's file, Guest Stars and the read of the episode's details (one `GET /Items/{id}` per rest, not per card passed). Rest is 0.5 s after a single press (one glide, so the details change as the card arrives), 0.15 s after a held run is released, never while Left or Right is still down, and at once when the focus leaves the row (Up, Down) or OK is pressed. A click, the computer's strip and the phone's slider select at once, as before. Code: `createLiveSelection` and `useLiveEpisode` in `SeriesEpisodes.tsx` (`MOVE_REST_MS`, `KEY_REST_MS`).

**TVR18 a held key moves with no glide (fix round 2, 2026-12-12; built, not accepted, not yet shown to the user):** while Left or Right is held on the TV's episode row, and for 0.5 s after the run ends (one glide), the cards take their sizes and the captions their places at once: no 0.486 s width transition and no caption fade to lay out on every repeat, and the row measures nothing for a move from one card to the next. A single press keeps the approved 0.486 s glide; a press inside the 0.5 s after a held run moves at once too. Code: `data-jfmod-held` set by `useTvKeys`, the two rules in `tvResponse.scss`. This is its own commit so it can be dropped.

**TVR19 a held key slides the row in 0.146 s, and the page follows a 0.236 s rest (approved by the user 2026-12-12, "approve", on the TV mockup `reviews/tv-response/ux-mockup`, idea 1, and "looks okay" on the held slide; built, not accepted, gate 1):** TVR18's sizes, ring and captions still change on the same frame while Left or Right is held, and the row no longer jumps under them: it slides one card in **0.146 s (φ⁻⁴ s)** on its transform only, `cubic-bezier(0.2, 0.6, 0.3, 1)`. A repeat during a slide carries on from where the row is (never further than two cards to the right of its place nor one to the left, where the card with the ring comes in over the screen's edge and about half of it shows on a step's first frame), the card leaving the first slot goes out with the row, small and fading from 61.8 % of the slide, and at the row's end a repeat moves nothing. One card's step is Bφ⁵ + Bφ⁻¹, read once from two small cards. A single press keeps the 0.486 s glide. The rest after a single press is **0.236 s (φ⁻³ s)**, not 0.5 s: the tracks, About's file, Guest Stars and the one item read follow then, part-way through the glide. The 0.15 s after a held run, "never while the key is down" and "at once when the focus leaves or OK is pressed" stand (TVR17), so a held run costs one read, at its end, where the mockup counts two. Code: `HELD_SLIDE_MS`, `HELD_EASE`, `railPitch` and the held branch of `useRowSlide` in `SeriesEpisodes.tsx`; `MOVE_REST_MS`.

**The TV's row is faster (ip.24, the user 2026-12-24: "so it's faster", with Fable; built, not accepted, gate 1, TV only):** a single press glides in **0.236 s (φ⁻³ s; first 0.300 s, then the user the same day: "episode zoom in can be a little bit faster")** on `cubic-bezier(0, 0, 0.618, 1)`, at speed from its first frame, in place of 0.486 s on the even ease; this replaces the TV's part of the user's choices of 2026-11-24 and 2026-11-25. The row, the cards, the ring and the leaving and arriving cards share it. The band's tint, the episode's name and details, and the caption under the card left behind fade in over **0.146 s (φ⁻⁴ s)**, `ease-out`, so a name can be read between quick presses; a card sliding out keeps its caption with no fade. The rest of an episode's page follows after 0.236 s, and the held run's cool-down is the same length. The held slide (0.146 s), the 0.236 s rest and the computer are unchanged. Code: `glideMs` in `SeriesEpisodes.tsx`, the caption rules in `tvResponse.scss`.

**The TV's row stops at its end (ip.25, the user 2026-12-24: "we should not scroll till the last episode is first in the row, it should stick the right"; built, not accepted, gate 1, TV only):** the row slides under the first slot until the last card's right edge meets the right margin (Bφ², the page's gutter), and stands there: the ring, the size and the band then move from card to card along it, on the same 0.236 s glide (0.146 s held), and Left takes them back to the first slot before the row slides again. The first card then stands part-way over the left margin, as on the computer's strip. A series whose episodes all fit never slides. The season pill names the selected episode's season. This replaces the room to the right of 2026-11-23. Code: `useRowFit` and `rowPlace` in `SeriesEpisodes.tsx`.

**The TV's row is Spotlight (ip.26, the user 2026-12-24: "build Spotlight", from three designs in the workspace's `reviews/episode-row`, and 2026-12-24 on the G2: "runs smoothly"; built, not accepted, gate 2 run, TV only). It replaces, on the TV, the growing card, the band and the glides of round 7d, TVR18, TVR19, TVR29, TVR30 and ip.24; ip.25's stop at the end stands.** B is the TV's B.

- **Cards:** all one size, the still Bφ⁵·⁵ wide (341 px at 1920), 16:9, Bφ⁻¹ apart; the row's height is unchanged (Bφ⁶ × 9/16). Time and score (B, white) on the still's foot over a shade, clear to black 76.4 %, padding Bφ¹ / Bφ⁻¹ / Bφ⁻². The name under it: B, 700, one line, Bφ⁻² below, cut with an ellipsis. Marks and watch bar as before; no centre disc on the chosen card (a download keeps its corner mark).
- **The light** stands in the first place: the Bφ⁻³ primary ring round the chosen still (only while the row has the focus) and the page's ground at 38.2 % (φ⁻²) over the cards on either side, from half a gap off it.
- **Movement:** one strip slides under the light, on `transform`. At the row's end the strip stands and the light moves. One press 0.236 s (φ⁻³ s), `cubic-bezier(0, 0, 0.618, 1)`; held Right 0.090 s (φ⁻⁵ s), held Left 0.056 s (φ⁻⁶ s). Nothing grows or fades. The previous episode's edge shows in the left margin.
- **The season list** chooses the season's first episode, Play with it, and the strip slides to it (ip.29, the user 2026-12-26: "it switches when I expect to scroll to the first episode"): φ⁻¹ s (0.618 s) on `--ease`, over the cards of both ends only, so a season far away takes as long as the next one. Left or Right meanwhile goes on from the season's place at once; reduced motion places it. `seasonGlide`, `useSeasonGlide`.
- **Couldn't play · OK to retry** (TVR23) stands in the place of the time and the score, in the dark theme's `#ff7b72` in both themes: the still's foot is dark in both.

Code: `EpisodeRow`, `SpotCard`, `stripOffset` in `SeriesEpisodes.tsx`; `tvEpisodeRow.scss`.

**TVR23 a play that fails is said at the control, with Retry (approved by the user 2026-12-12, "approve", on the TV mockup `reviews/tv-response/ux-mockup`, idea 7 and departure 7; built, not accepted, gate 1, TV only):** when OK on Play or Resume cannot start the video and nothing else says why (the server out of reach, or the read refused), the ring stays on the button, which becomes **Retry** in the same box (the refresh glyph, the same width, the actions' glass unmoved), and its two lines read **Couldn’t play** (600) over the reason, **No connection** or **Server error**, in the theme's failure ink (`--err`, `#ff7b72`). OK tries again; moving the ring off the button, or another episode taking the button, puts Play back. On an episode card the card's last line reads **Couldn’t play · OK to retry** in the same ink at 600 until the ring leaves the card or OK tries again. No dialog and no toast: a failure upstream already explains with its own message, or a start the viewer cancelled, shows nothing here. Code: `reportPlaybackFailure` and the `jfmod-playbackfailed` event in `integration/playbackStart.ts`, `TvPill` in `TitlePage.tsx`, `data-jfmod-failed` from `useTvKeys` in `SeriesEpisodes.tsx`, the rules in `tvResponse.scss`. The computer, phone and tablet are unchanged.

**TVR29 and TVR30 the episode row glides on transforms, and its ring fades by opacity (speed fixes 2 and 3; the user: "approve the bug slice and speed fixes 2-5"; built, not accepted, gate 1, TV only):** a single press on the TV's episode row looks as before (TVR19's held slide is unchanged), with far less layout, paint and raster work per press: 16 single presses at 4x CPU in bundled Chromium went from 531 layouts, 1576 paints and 4628 raster tasks (850 ms) to 116, 736 and 1351 (295 ms). Each press's set-up costs more on the main thread (style recalculation 339 → 558 ms over the 16, a 24 ms keydown at 4x) and Chromium counts more dropped frames (3 → 23 at 4x, 13 → 28 at 6x) with an unchanged frame-interval p95 (17.8 → 18.0 ms); the G2 decides whether it is smoother. The cards take their sizes at once (`data-jfmod-glide` on the row turns their `width` transition off for a remote's press) and each starts where, and as large as, it was drawn: the card moves (`translateX`), its still scales from its top left corner, the corner marks scaled back to their own size, the caption under a still that shrinks rides its foot, and the band of the card that grows takes the still's width and foot with its lines scaled back, all on the row's own 0.486 s timing. The focus ring is drawn once on an overlay over the still (`i.jfmod-ering`), which fades and scales with it while the still's own ring is off (`data-jfmod-ring`); the leaving card's ring fades out the same way. Departures during the 0.486 s, by design of the method: the still's corner radius and the watch bar's thickness scale with the still, and the band's text is clipped at the band's edge instead of ending in an ellipsis. A pointer's click keeps the cards' own transition; the computer's keyboard keeps the width transition and the `box-shadow` fade. Measured on alpha in bundled Chromium (the workspace's `reviews/tv-response/g2-assessment-data/fix/`). Code: `glideCards`, `resizeCard`, `unscaled`, `placesOf`, `fadeRing`, `fadeShadow`, `sendOut`, `slideHeld` and `useRowSlide` in `SeriesEpisodes.tsx`; the row's block in `tvResponse.scss`.

**TVR31 stills are asked for at the size they are drawn (speed fix 5; the user: "approve the bug slice and speed fixes 2-5"; built, not accepted, gate 1):** on the TV a still, and a series' backdrop standing in for one, is asked for 448 px wide on a 1x screen (the selected card is Bφ⁶, 434 px at B 24.2), not 640, about half the pixels to decode; a 2x screen and the computer keep 640. The episode cards' pictures decode asynchronously (`decoding="async"`), so a card arriving in a moving row does not hold a frame, and the head's picture and the stills in view, which the page waits for, are fetched first (`fetchpriority="high"`; an engine without the hint ignores it). What the page looks like is unchanged. Code: `stillWidth` in `SeriesEpisodes.tsx`, `Poster`'s `decoding`, `useDrawn` and `useStillsLoaded` in `TitlePage.tsx`.

**TVR33 the TV's head starts Bφ¹ under the bar (approved by the user 2026-12-13, "39 px ... let's do this", on the workspace's `reviews/tv-response/title-center`, state 5 gap 1; built, not accepted, gate 1, TV only):** Align Top stays, so every title starts on one line, but the room above the head is Bφ¹ (39 px at B 24.2, 26 px at 720p), the title's own size ÷ φ, not B, which read as the head hanging from the bar. The room under the credits stays at least Bφ¹ too: the fit gives up description lines before the head comes closer than that to the season pill. On series and movies alike; a movie's hero grows by Bφ¹ − B and Cast starts that much lower. The computer keeps B. Code: one rule in `titleTop.scss`.

**TVR34 the TV's description shows up to 4 lines, and "more" is a stop only when it is cut (approved by the user 2026-12-13, "if more text is too big - let's do 4b", on the workspace's `reviews/tv-response/title-center`, states 4a and 4b; built, not accepted, gate 1, TV only):** the TV's description shows up to **4 whole lines** that fit (was 2; the fit above still gives lines up on a series). A text that fits shows whole, with no **more**. A cut text ends in an ellipsis and **more**, which is then a remote stop between the track controls and the season pill: the track controls' Bφ⁻³ primary ring, drawn inside it with Bφ⁻² of room around the word (Bφ⁻¹ side padding, Bφ⁻¹ corners), so the cut text's box never clips it. OK opens the shared dialog over the page dimmed to 61.8 % black, not the TV's full-screen dialog: the title (the dialog's own 1.618em/400 head, no round Close), the tagline at 600 and the whole description at the page's B with lines Bφ¹ at 85.4 % ink, its text Bφ⁷ (703 px) wide, and **Close** focused at the foot's start. Back, or OK on Close, returns the ring to **more**. Named exception: the dialog's top at 250 px, the approved TV dialogs' line. The computer, phone and tablet keep their **more** and **less** in place. Code: `fitOf`, `Clamp` (`full`) and `TitleReading` in `TitlePage.tsx`, `Dialog`'s `portal` and `headClose` in `Dialog.tsx`, the rules in `tvResponse.scss`.

**One go, one glide (ip.27, the user 2026-12-24; built, not accepted, gate 1 on the TV):**

- **The page glides** on the TV's Home and title pages when the focus moves it, down as well as up: 0.618 s on `--ease`, as coming back up from Cast did; pressed again
  while it moves, it goes on from where it is at full speed. Rows still step at once. Reduced motion jumps. `utils/pageGlide.ts`, called from `scrollManager.js`.
- **The ratings are never empty.** Until they answer, the pill shows Jellyfin's own rating (the star, one decimal) and the spinner, in the first frame too; a season's or an
  episode's page, whose series' own is not at hand, the spinner. They come with the title's own answer (`JellyfinMod/Title`), not by a second request.
- **The cards around the one that rests are read ahead too, on the TV (ip.31; built, not accepted):** the eight nearest on the screen, one at a time (`readNear` in `titlePreload.ts`), so an OK the moment another
  card is reached shows its ratings, Play and episodes with the title.
- **The keys are the page's as soon as it has its view (ip.33, 2026-12-26; built, not accepted):** before its last parts are in. An arrow pressed earlier, or one that moved nothing because the part it leads to was
  still to come, is pressed again when that can be (`pressAgain` in `titleFirst.tsx`). What completes the page (its own second draw, upstream's hidden page, the plugin's parts) comes in separate tasks with a breath between them.
- **A page stands where it was built, from before the press to Back (ip.31, 2026-12-26; built, not accepted):** it is built among the app's views, under the page shown, and drawn there at 1 % (the browser draws nothing
  wholly transparent ahead); the press reveals it, and the route's view is that same element (`titleView`), so nothing is moved. On the TV its first screen keeps a layer of its own (`will-change`), or each of these steps drew it all again.
  An opening's drawing jobs went from about 300 to 140, those at the press from 73 to 26. Nothing looks different.
- **The TV's ground is the backdrop's BlurHash, not a live blur (ip.30, 2026-12-26; built, not accepted):** the same copy that stands in for a late backdrop, at 23.6 % (`.jfmod-heroBlurGround`). The
  live 40 px blur of the whole picture took 45 % of the drawing work of an opening. The dark theme looks the same, the light theme's left edge is a little paler. A title with no Backdrop or no BlurHash, and the computer, keep the live blur.
- **The rows under the head come after the page (ip.30):** each in an idle moment once the title page stands (`design/TitleRows.tsx` since ip.45); the rows are the same. A movie's cast, in its first screen, comes with it.
- **The same ratings from the first frame to the last (ip.29, the user 2026-12-26: "Before display you know what ratings are - why not show them immediately?"; built, not accepted):** the page draws
  them itself (`HeadRatings` in `TitlePage.tsx`, every layout) from the title's own answer, with no shape or spinner first when the card had rested; the spinner is left for a title pressed at once and for
  ratings the plugin is still fetching. The episode row stands in the first frame too, as soon as its episodes are read (`titleFirst.tsx`), not with the route's own work.
- **The ratings are no part of the head plate's width (ip.29, the user: "I see the background darken a bit"):** counted beside the facts they widened it from 980 to 1294 px at 1920 when they came, over the picture.
- **The Seasons list** opens and closes at once on the TV (it faded for 0.382 s).
- **Home shows whole:** behind the spinner until the banner with its picture and ratings, the rows' cards and the pictures on the first screen are in, 4 s at most
  (`drawTogether` in `homeTab.ts`; every layout). The TV's first focus waits for the banner's Play as long as it may still come, 10 s at most.
- **A card's name is no stop** for the remote on the TV, and a long one ends in an ellipsis on every layout (it ran on over the next card, and Right stopped on it).
