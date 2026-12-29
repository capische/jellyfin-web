# Disk space

**Status:** design approved by the user 2026-12-22 (workspace `reviews/disk-space/mockup`); ds.t27, first look passed the same day
(computer and TV); ds.t28 (deleted at once) and gate 2 (phone, touch tablet, light theme on every layout), built, not accepted; the order's icons and the full-width bar (ds.t30) approved by the user 2026-12-23 (workspace `reviews/disk-space/order/icons`), built, not accepted; removing what still seeds
(ds.t31, words only; the user, 2026-12-23), built, not accepted. Code: `design/DiskLine.tsx`, `integration/notEnoughSpace.tsx`,
`routes/FreeUpSpacePage.tsx`, `constants/diskSpace.ts`, `design/_diskSpace.scss`; the picker's part in
`components/ReleasePickerDialog.tsx`. Every length is a step of the golden scale (`--jfmod-s<n>`, B 18 px / TV 24.2 px); Bφ^-0.5
is 0.786 B. Exceptions: 2:3 posters, the 40 px target.

**The disk** is the one that holds the download client's folder, which the libraries share (hardlinks); with media on several
disks only that one is shown. Figures: TB with two decimals, GB with none from 100 GB, else one (`formatDisk`).

## The Queue's two cards, on the computer

Approved by the user 2026-12-28 (option B, workspace `reviews/disk-space/queue-top`); ip.51, built, not accepted. Under the title two cards of one shape
(`.jfmod-qcard`), Bφ¹ apart, on paper, padding Bφ¹, corners B: a fact at Bφ¹ / 600 with its link at the line's end, one line or a bar, a foot at Bφ^-0.5.
**Automation is off / paused / on** (`AutomationCard`, administrators): *Settings* opens its section; every reason it holds, in words, with the free-space limit named
(*Free space is under your 394 GB limit.*); the foot says that seeding copies are kept. **196 GB free** (`DiskPanel`): *Free Up Space*, a bar Bφ⁻¹ high whose paler
end (38.2 %) is what the queue will still fill, then **3.74 TB** used of 3.94 TB and 33.4 GB to download. For other users the disk's card is alone. An unreachable client
stays a banner over the cards. The TV, the tablet and the phone keep the lines below.
The rows under it (computer): progress, speed and time are B (the user, 2026-12-28: "even bigger is fine"), the last two in columns Bφ³ + Bφ¹ wide, which holds
*23 h 59 min*; column names and second lines are Bφ^-0.5.

## The Queue's disk line

On the page title's line, right, at Bφ^-0.5: a bar in ink (width Bφ⁵, the rows' Progress column; height Bφ⁻³; track
`--ring-track`), then **752 GB** used · **243 GB** free · 17.2 GB to download (the last only while something is), then **Free Up
Space** in the primary, administrators only. A user who is no administrator is told only of the downloads and the libraries they see;
when the download folder cannot be found the figures are the fullest library disk's and the link is gone. Bφ⁻¹ between them. No warning colour: the automation banner says the disk is under its
floor. TV: Up from the first row reaches the link; its ring is Bφ⁻³, Bφ⁻³ outside. The first focus stays on the first row; Back from
Free Up Space lands on the link again. Phone: under the title, the bar as wide as the page, then the figures, then the link where
the line has no room for it. On the phone and the tablet the link takes a finger's 40 px (Bφ⁻¹ above and below) without moving anything.
**Light theme:** the link and the *Kept* pin are `#0277bd`, the primary's darker shade the picker's status line uses there; the
primary itself is too pale as text on the light page. Everything else is the theme's own inks.

## A release that does not fit

It does not fit when its size is over the free space less what the queue still has to fetch; an unknown size says nothing. **The picker's
disk line** (`PickerDisk`; approved by the user 2026-12-28, workspace `reviews/disk-space/next`; ip.48, built, not accepted) stands at the
status line's right end, once there are releases: the Queue's bar with a paler end (38.2 %) for what the queue will still fill,
**3.74 TB** used · **163 GB** free after the queue, **Free Up Space**, which closes the picker and opens that page. Under the status line where
the two do not fit beside each other. The row's size is error ink, and under its marks, Bφ^-0.5 / 600 in
error ink: *Not enough disk space · needs 272 GB, 225 GB free*. Its + (and Replace, and the row) stays a stop and opens the dialog.

**Not Enough Disk Space:** the narrow dialog, centred as confirms are; on the TV and the phone a card over the dimmed picker, not a full
screen (`jfmod-cardPortal`; the phone's is as wide as the page inside its gutters). The same for a movie, a Replace, a season pack and
an episode; Free Up Space then keeps which one it was, for Back to Get a Release.
The question at 1.1em, the facts in the secondary ink, a bar (height Bφ⁻²) of free over needed with *free*, *short* (error ink) and
*needed* under it, the release's name, then **Free Up Space** (main, first focus) and **Choose Another Release**. There is no way to
download anyway.

## Remove a season: watched episodes only

Approved by the user 2026-12-28 (workspace `reviews/disk-space/next`); ip.48, built, not accepted. A season of which this user has watched only a
part asks with an answer on each full-width button (`integration/removeSeason.tsx`): **Remove 7 Watched Episodes · 13.4 GB**, then
**Remove All 9 Episodes · 17.2 GB**, then **Cancel** with the first focus. The buttons are 1em (φ⁰) apart and the first 1.618em (φ¹) under
the words (the user, 2026-12-29: "increase space between button to look golden"); every card with stacked full-width buttons has the same (`.wide-btn`). What an answer does besides is the button's own second line, Bφ^-0.5 / 400
(the user, 2026-12-28: "move the hint inside red button"), in as few words as it takes: *Keeps the other 2 · Not all watched by Anna*, *Deletes the whole torrent,
seeding goal not met*, *The copy in the download folder stays*, *Keeps 1 pinned*. Over them only the title with its size and *Files are deleted for good.
An episode with no file left stays in the library, not monitored.* Counts are of episodes, not of files. The amounts are what the disk gets back. The part is the plugin's (`watched` of
`GET /DiskSpace/Titles`): not kept, watched by the user who asks, with nobody in the middle of it, and as its own removal. **The plugin holds the delete to it**
(`watchedOnly`; Codex Astra review of ip.48, ip.50): each file is asked again right before it goes (`RetentionLiveCheck.IsWatchedAsync`), counting every copy of the
episode on any disk and everybody's place in it. A file that holds several episodes, or is not known to be that episode, is never in the part. Its copy in the download
folder goes too (the user, 2026-12-28: "remove downloads", "unselect those from download torrent"; ip.53): a torrent that holds nothing else ends; any other seeds on
(*The rest keeps seeding*), the watched files left out of it and each taken out through the quarantine as a library file is, a file with only the bytes in its neighbours' pieces
put in its place (what a copy has under another name is never touched), then checked by the client. The amount leaves those bytes out (`sharedBytes`).
What cannot be done safely frees nothing, so it is not offered, and the question says why. *Remove All* still ends
its torrents, but never one whose files another torrent in the client uses, which the list says beforehand. A file of several episodes counts as each of them (`lastEpisode`). Every other row asks as before.

## The Free Up Space page

`/catalog/space`, administrators. Title Bφ¹ / 600; what the visit is for; a headline Bφ¹ / 600 over one line and a bar as wide as the page.

- **Order** (the user, 2026-12-23): two icons at the end of the headline's line, over the bar: New Releases' view icons on their paper pill
  ([buttons-and-row-actions.md](buttons-and-row-actions.md)), the hourglass for *Longest Ago* (how the page opens) and the clock with an arrow for
  *Recently Watched*, the current one pressed. The line under the bar says it in words. Both groups turn round; nothing is hidden and
  nothing is read again. Back to Get a Release stands before them.

- **From the Queue:** the free space, used of total and *freed 4.1 GB here*, the used bar.
- **From the picker:** *44.5 GB still needed*, *Freed 12.5 GB of the 57.0 GB needed* and a bar; a green check, *Enough space for 4K
  Remux* and **Back to Get a Release** when the disk has the room.
- The headline, its bar and Back to Get a Release follow the disk as read again after each removal, never a sum of file sizes; only
  *freed* adds up what the plugin says it deleted here.
- **Rows:** one per movie and per season, *Watched* (by any user's newest play) then *Not Watched Yet* (by the date added). Padding Bφ⁻¹ by B, corners Bφ⁻¹, poster Bφ² wide; name B / 600; second line, date and *frees 0* Bφ^-0.5; date
  and size columns Bφ⁴; the bin Bφ² round with a Bφ¹ glyph. TV: the row is the one stop (Bφ⁻³ ring), OK is Remove; the first row
  keeps the page at its top.
  Phone: names wrap, no date column, no hover ground; Back to Get a Release as wide as the page.
- **Second line:** the pin and *Kept* (the bin at 45 %, refused), *6 episodes · 576p DVD*, *not finished by Anna* (started, some of
  it left), and what becomes of a copy in the download folder (`copyWords`):
  - *Still seeding: removing it also ends the seeding*: its torrent goes too, so the size is the full one, without *frees 0*.
  - *A kept file is in the same pack* (or *The library still uses another part of its pack*)*, so its copy in the download folder stays:
    removing it here frees nothing*, with *frees 0*.
  - *Its copy in the download folder stays: removing it here frees nothing* for any other hardlink, *Still seeding, so its copy …* when its
    torrent may not be deleted. With *frees 0*.
- **Removed:** the row at 61.8 %, a green check, *Removed · 4.4 GB freed*, or *Removed · nothing freed: the copy in the download folder
  stays*.

**Deleted at once** (the user, 2026-12-22: "yes, remove them, but keep the folder and nfo images and so on (for now)"). Only here:
Remove on a title's file row, Replace, upgrades and retention still hold a file for a week. The page asks the same guarded removal to
delete the files it takes out (`POST …/Versions/Delete`), naming each as it listed it: one replaced since is refused, and its row is
read again. The folder, artwork, subtitles and NFO stay. Freed is said only when the plugin says
the file is deleted; when it could not delete it, the row says *700 MB could not be deleted yet and leaves the disk after 7 days*
(`holdDays`): the plugin's daily clean-up takes it then, up to a day later.

**What still seeds** (ds.t31; the user, 2026-12-23: "seeding should not prevent me from removing"). Only here and in the Queue, by the
administrator's own press; retention, upgrades, Replace and Remove This Version respect the seeding goals. The question adds *It is still
seeding, so its whole download is deleted too, with anything else in it*, and *before its seeding goal is met* when that is so (*The download
client does not answer, so its seeding goal may not be met yet* when that is not known); for a pack that stays, the row's own sentence.
What stays is the library's: *Its library folder, artwork, subtitles and NFO stay*. *Freed* counts the copy only once the client confirmed and the files are gone. Before anything
goes: *It is still seeding and the download client does not answer, so nothing was removed. Try again when it is back.*, or *Its torrent
cannot be deleted from here, so nothing was removed. Removing it now leaves the copy in the download folder.*, and then the next press
does that. After the library's files went, on the removed row in error ink: *Its torrent could not be deleted, so the copy in the download
folder is still there. Remove it in the Queue.*, or *The download client ended the seeding but left the copy in the download folder.
Delete it there.*, or, while the library file itself waits in the quarantine, *The library file could not be deleted yet, so its torrent
seeds on and the copy in the download folder stays. Remove it in the Queue after 7 days.*, or *The download client no longer had its torrent, so nothing was deleted there. Its download may
still be on the disk.*

**Only what was asked** (Codex review 2026-12-23): the plugin deletes what the row showed, and checks again before each step: this file, whether
it is the last copy, which download goes with it and whether that is before its goal. When one of them changed, nothing more goes and the
row, read again, says *Removing it would not do what was asked any more, so it was not removed. The row shows it as it is now.* After a refusal,
and after a file of a pack another row shares, the rows are read again before the next question. A row that is not there any more says *It is
not on this disk any more. The list was read before it went.*, with the bin off. A reason to stop shows on a row whose files all went, too. When the disk or the
list cannot be read after a removal the headline is *Free space not known*, *The disk downloads go to could not be read again after the last
removal. Open this page again to see what is left.*, nothing is said to fit and every bin is off. A refusal keeps the TV's focus on its row,
also when the row moves to the other group.
Back to Get a Release opens Get a Release, not Get Another Quality, when the title's last copy went.

**Remove** is Remove This Version, file by file ([buttons-and-row-actions.md](buttons-and-row-actions.md)). Both
questions say the files are *deleted permanently and cannot be recovered*, and that the folder, artwork, subtitles and NFO stay. A
movie with one file is asked as on its file row (*Remove the Last Copy*). While a copy stays anywhere, on another disk too
(`lastCopy`, the plugin's word), it is not the last one: *Remove 1 File*, *Its other copies stay*. For a season it adds *where no copy is left*,
since only some of its episodes may have one. A season asks once, then its files go
in one request, one after another through the same guarded removal (*Removing 6 files…*); a kept file is left out from the start. On the TV and the phone both questions, here and on a title's file row, are the Not Enough Disk Space card (`card` in
`design/Dialogs.tsx`), not the full screen: the red action above, **Cancel** under it with the first focus (approved mockup, asked
again by the user 2026-12-22). The first refusal stops it: *2 of 6 removed. Stopped at S01E03: This file is playing. …* in error ink, the
row keeping the files it still has. An answer that never came is never called a removal.
