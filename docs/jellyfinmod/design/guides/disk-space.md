# Disk space

**Status:** design approved by the user 2026-12-22 (workspace `reviews/disk-space/mockup`); ds.t27, built, not accepted, gate 1
(computer and TV; the phone's rules are written, not looked at). Code: `design/DiskLine.tsx`, `integration/notEnoughSpace.tsx`,
`routes/FreeUpSpacePage.tsx`, `constants/diskSpace.ts`, `design/_diskSpace.scss`; the picker's part in
`components/ReleasePickerDialog.tsx`. Every length is a step of the golden scale (`--jfmod-s<n>`, B 18 px / TV 24.2 px); Bφ^-0.5
is 0.786 B. Exceptions: 2:3 posters, the 40 px target.

**The disk** is the one that holds the download client's folder, which the libraries share (hardlinks); with media on several
disks only that one is shown. Figures: TB with two decimals, GB with none from 100 GB, else one (`formatDisk`).

## The Queue's disk line

On the page title's line, right, at Bφ^-0.5: a bar in ink (width Bφ⁵, the rows' Progress column; height Bφ⁻³; track
`--ring-track`), then **752 GB** used · **243 GB** free · 17.2 GB to download (the last only while something is), then **Free Up
Space** in the primary, administrators only. Bφ⁻¹ between them. No warning colour: the automation banner says the disk is under its
floor. TV: Up from the first row reaches the link; its ring is Bφ⁻³, Bφ⁻³ outside. The first focus stays on the first row.

## A release that does not fit

It does not fit when its size is over the free space less what the queue still has to fetch; an unknown size says nothing. The
picker's status line ends with **225 GB** free after the queue. The row's size is error ink, and under its marks, Bφ^-0.5 / 600 in
error ink: *Not enough disk space · needs 272 GB, 225 GB free*. Its + (and Replace, and the row) stays a stop and opens the dialog.

**Not Enough Disk Space:** the narrow dialog, centred as confirms are; on the TV a card over the dimmed picker, not a full screen.
The question at 1.1em, the facts in the secondary ink, a bar (height Bφ⁻²) of free over needed with *free*, *short* (error ink) and
*needed* under it, the release's name, then **Free Up Space** (main, first focus) and **Choose Another Release**. There is no way to
download anyway.

## The Free Up Space page

`/catalog/space`, administrators. Title Bφ¹ / 600; what the visit is for; a headline Bφ¹ / 600 over one line and a bar, Bφ⁸ wide.

- **From the Queue:** the free space, used of total, the used bar.
- **From the picker:** *46.4 GB still needed*, a bar of what was removed; *Enough removed for 4K Remux* once that covers it; a green
  check, *Enough space for 4K Remux* and **Back to Get a Release** only when the disk itself has the room.
- **Rows:** one per movie and per season, *Watched* (longest ago first, by any user's newest play) then *Not Watched Yet* (added
  longest ago first). Padding Bφ⁻¹ by B, corners Bφ⁻¹, poster Bφ² wide; name B / 600; second line, date and *frees 0* Bφ^-0.5; date
  and size columns Bφ⁴; the bin Bφ² round with a Bφ¹ glyph. TV: the row is the one stop (Bφ⁻³ ring), OK is Remove.
- **Second line:** the pin and *Kept* (the bin at 45 %, refused), *6 episodes · 576p DVD*, *not finished by Anna* (started, some of
  it left), and for a file with another hardlink *Its copy in the download folder stays: removing it here frees nothing*.
- **Removed:** the row at 61.8 %, a green check, *Removed · frees 4.4 GB after 7 days*.

**When the space comes back.** Remove takes a file out of the library into the plugin's quarantine on the same disk. The daily
retention run (03:00 unless its trigger was changed) deletes what has been there for more than 7 days, with retention on or off, so
the space returns up to a day after the 7. The page says *after 7 days* (`holdDays`), never *in* or *within*, with the one line
*Removed files leave the disk at the first daily clean-up after 7 days*, and never calls that space free until the disk says so.

**Remove** is Remove This Version, file by file ([buttons-and-row-actions.md](buttons-and-row-actions.md)). A movie with one file asks
the file row's own question. A season asks once, then its files go one after another through the same guarded removal; a kept file is
left out from the start. On the TV both questions, here and on a title's file row, are the Not Enough Disk Space card (`card` in
`design/Dialogs.tsx`), not the full screen: the red action above, **Cancel** under it with the first focus (approved mockup, asked
again by the user 2026-12-22). The first refusal stops it: *2 of 6 removed. Stopped at S01E03: This file is playing. …* in error ink, the
row keeping the files it still has. An answer that never came is never called a removal.
