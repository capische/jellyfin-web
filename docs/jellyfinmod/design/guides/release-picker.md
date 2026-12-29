# Release picker: the list and the picked release

**Status:** design 2, "List and Consequence", approved by the user 2026-12-29 ("Implement 2 list and details"; workspace `reviews/disk-space/release-blank`);
ip.58, built, not accepted (pictures: `reviews/disk-space/release-built`). It replaces the row A′ (2026-12-13), its round row buttons, the picker's disk
line (ip.48) and *Not Enough Disk Space*. Sources, its train, its checklist and the searching ring keep [release-picker-sources.md](release-picker-sources.md).
Code: `components/ReleasePickerDialog.tsx` (the search, the list, the keys), `components/ReleaseDetails.tsx` (the pane), `design/Release.tsx` (a row),
`design/DiskLine.tsx` (`DiskEffect`), `design/ReleasePicker.tsx` (the window), `design/_picker.scss` (every value).

Every length is a step of the golden scale; small text is Bφ^-0.5 (0.786 B, 19 px on the TV, where nothing is smaller).

## The window

- **Computer:** Bφ² from the window's edges, at most Bφ⁸ + Bφ⁷ by Bφ⁸, corners Bφ¹. **TV, tablet, phone:** full screen. Its height never follows its rows.
- **The list 61.8 %, the pane 38.2 %** (`.plist`, `.ppane`). Dark: paper and `#2b2b2b`; the TV `#161616` and paper. Light: paper and the ground.
- **Phone and tablet** (`.stacked`): the list, and the pane a panel at the foot, there once a release is picked. A phone on its side has the two side by side.
- Its name for screen readers is *Get a Release* or *Get Another Quality*. In view it is beside the title where there is no episode to name.

## The list

- **Head:** the title Bφ¹ / 600, then the episode's own title in 85.4 % ink (else what the window is for), under it when both do not fit.
- **Fields:** Search For (a series) and Quality Profile, pills Bφ² high, as wide as their value (`S01E02`; the open list has the whole words), their names for screen readers only.
  Their lists open over the window, at a list's own width (at most Bφ⁷, on the phone inside the gutters).
- Fields and tools share a line where they fit; else the tools stand under the fields, and no value is cut for them.
- **Tools** (`.ptool`): **Sources**, **Show Names** (pressed: the primary), each its glyph in a round button's 2.5em box and its word at 600. **Open Transmission** stands
  under the list, over a hairline; on the phone and the tablet its glyph alone among the tools; never on the TV.
- **Status line**, small, with *Size*, *Seeders*, *Indexer* over their columns (Bφ³ + B, Bφ³ + B, Bφ⁴ + B). Under a hairline the list, which alone scrolls. What Add and
  Replace do stands first in it, small.
- **A row** (`.rel`): at least Bφ³ high, padding and corners Bφ⁻¹. The quality B / 600; in small words *8.4 GB short* (error ink), its grab's state (600), *Best match*, a pack's `9 of 10` or
  `Seasons 1–3 · 24 episodes`, *Freeleech*, *Proper*; the media marks under it ([media-marks.md](media-marks.md)). A quality in the library has the green check. A rejected one adds why, in error
  ink. With Show Names on, the release's name on one line (whole on the phone and the tablet).
- **Phone and tablet row:** size at the end of the first line; *31 seeders · RU. RuTracker.org* and the shortfall on a third.
- **Picked:** white 12 % (`--tint`), the quality in the primary (light theme `#0277bd`). Hover 8 %. The TV's focus is the Bφ⁻³ primary ring inside the row's edge.
- *1 rejected by the profile* opens the rejected ones.

## The pick

The best release (the first that is not rejected) is picked until the person picks: a click, a tap, or the focus coming to a row. Theirs stays while more arrive, and also once the pointer or the
focus is in the pane, so the buttons never come to mean another release. When theirs leaves the list the best is picked again. Opened on a title with a grab under way, that release is picked.
**Picking never downloads,** and a double click only picks.

## The pane

- *Best match*, *Your pick* or *Rejected* small / 600; the quality Bφ² / 700; size · seeders · indexer (a link to its page, not on the TV); why it was rejected; then the
  facts it has, in words (name column Bφ⁴): Episodes or Seasons, Picture, Sound, Audio, Subtitles (two languages, then +N), Freeleech; with Show Names on, Score and
  Name. A fact it does not have is left out. What does not fit scrolls; the foot never moves.
- **The disk** (`.jfmod-effect`), always as high: **183 GB** free after this (Bφ¹ / 600) with *188 GB free of 3.94 TB* at the end; a bar Bφ⁻¹ high of the **free** space
  alone: running downloads (38.2 % ink), this release (primary), what remains; what the two are. Free after this is the free space less the queue and the release.
  - *It does not fit:* **8.4 GB** short in error ink, the release's part of the bar red.
  - *Disk space not read:* that, and nothing is refused. *Size unknown:* the free space alone, nothing refused.
  - The phone, the tablet and windows under 1366 px have the whole disk on a line of its own.
- **Buttons**, Bφ² high, Bφ⁻¹ apart: **Get This Release** (main), then **Free Up Space**, which opens that page with this release as its goal. When it does not fit Get This Release
  is off and Free Up Space is the main one. Where the title has files: **Add** (main) and **Replace File**, **Replace 2 Files** or **Replace 3 Episodes** (destroy; off for a quality already held), Free Up Space on a line under them,
  for every release of that search, so the first button stays where it is. Replace and a rejected release ask first, in their dialogs' own words.
- **Its grab** takes the disk's place: *Sending to the download client in 4 s.* with *Adding…* (off) and **Cancel**; then the ring with *42% · 12 min left* and *In the Queue* (off) with
  **Remove From Queue** (destroy, administrators). A failure stands over the disk in error ink with the release's name, and the row says *Failed*. The other releases are dimmed
  and theirs say *Another release is in the download queue.* The grab of a release this search does not list stands at the top of the list.

## Keys (the TV's D-pad, and a computer's arrows)

The focus starts on the best release and, untouched, goes with it. Up and Down pick the next one. **Right or OK** goes to the first button that is not off, **Left** back to the
picked row. In the pane Right, Down and Up go from button to button, Up from the first line to Close. Up from the first release goes to the fields, Left and Right along them, the tools and Close;
**Down from there returns to the picked row**, never to another. An OK held on a row does not press the button it goes to. Back closes. After a press the focus stays on the
first button; when Cancel goes, it returns there. Anything the person does ends the placing of the focus (TVR7).

## Speed

A row is memoised and takes plain values, so a press draws two rows and the pane however long the list is; a poll of a running search keeps the rows it already had. The TV's bar does not
animate. TV, 40 rows, one Up or Down to the next frame: 9 to 11 ms at 6×, 30 to 40 ms at 20× in Chromium on the Mac (before, when a press only moved the ring: 7 and 26 ms).

## Do not

- Put a control in a row, or let a click, a tap or an OK on one download.
- Place the buttons by what is over them, or change how many lines they take from one release to the next.
- Sort or filter by anything but Sources; the plugin's order is the list's.
