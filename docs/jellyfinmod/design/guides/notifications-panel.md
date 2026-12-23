# Notifications panel

**Status: design approved by the user 2026-12-01 (workspace `reviews/notifications/`, mockup `mockup/index.html`, plan `PLAN.md`;
Q1 (a), Q2 every show); accepted 2026-12-02 (the user's re-verify on beta), merged to master without a Codex review; the later
Codex review's five findings fixed 2026-12-03 (nb.r1: Seen through the list's own `asOf`), the look unchanged.**

**Messages in the bar (nm; proposal `reviews/notifications/messages/PROPOSAL.md`, decided by the user 2026-12-02: Q2 (a) the Home
banners go, Q3 (a) a Needs Attention type, Q4 (b) its requester sees it too; 2026-12-03: the person who added the title counts as
its requester, and the bell shows on Settings too; 2026-12-04: on TV Settings the bell after the clock is OK, and the Home setup
banner's removal is confirmed): accepted 2026-12-04 (the user's re-verify on beta, "Approved"); Codex review fixed and approved; merged.
The title's adder sees a stopped download only when automation asked for it (review fix): one a person asked for stays theirs.**

**Read state and copy that fits (proposal `reviews/notifications/messages/READ-PROPOSAL.md`, mockup `read.html`): read state
approved by the user 2026-12-04 (1a copy that fits, 2a a read state per row, 3a New holds the unread rows); gate 1 (computer
and TV, dark) approved by the user 2026-12-04 ("yes"), with the computer's check on keyboard focus only after a key accepted
("ok"); built, gate 2 (computer, TV 1920 and 1280, phone 375 and 360; dark and light; oleksii and nata; Playwright
Chromium and Google Chrome); accepted 2026-12-04 ("Approved"); merged after the Codex review. A read the server refuses is given
back as unread, in the open panel and the cached list, and reads are sent one at a time (review fixes; the look unchanged).**
A fifth type, **Needs Attention**, and five **conditions** as System rows; the Home setup banner is gone (Phase 14 had already
replaced the Trakt reconnect notice with the person's own Trakt row, which gets the link glyph here).

A bell in the top bar and one paper panel that slides in from the right, like the player's Subtitle Appearance. It lists what
happened for the viewer: **New Release** (the cards of their New Releases aired in the last 30 days (the user's decision), dated by air
date, until played or downloaded),
**Available** (an automation run found releases for a wanted title and grabbed none), **Ready to Watch** (an import finished)
and **System** (a note from the plugin, for administrators, or for the one person it is for).

## Anatomy and values

B is the surface's base (18 px computer and tablet, 17.4 px phone, 24.2 px TV); sN is B·φⁿ.

| Part | Value |
| --- | --- |
| Bell | a Bφ² round stop like SyncPlay and Cast (`.bic`), Bφ¹ glyph, just before the avatar on every layout; `--tint` while open. On Settings, which keeps the original toolbar, the same stop after Search (computer, phone) or at the end of the TV header's top row (after the clock, with the TV bar's 0.236em primary focus ring; the header hides its right side on Settings, so the bell cannot sit before the avatar there) |
| Count | the number of unread rows, while any is unread: a primary pill B high, min B wide, Bφ⁻³ padding, half-height corners, Bφ⁻¹ 700 tabular figures, Bφ⁻⁴ in from the stop's top right, a Bφ⁻⁵ black 30 % edge; `99+` past 99 |
| Panel | fixed, full height, flush right, Bφ⁷ wide, `--paper`, no corners, shadow −Bφ⁻² 0 Bφ¹ black 45 % and a 1 px `--hair` edge; padding 0 Bφ⁻² Bφ⁻²; slides `translateX(105%)` → none in .382 s `cubic-bezier(.2,.8,.2,1)` both ways (none with reduced motion) |
| Head | as tall as the bar (`--jfmod-bar`), padding 0 Bφ⁻² 0 Bφ⁻¹: **Notifications** Bφ¹ 600, *Last 30 days* B at 61.8 % Bφ⁻² after it, a round Close (Bφ², 40 px at least); while a row is unread, **Mark All as Read** Bφ⁻² before Close, drawn as Close (Bφ², 40 px at least, Bφ¹ `done_all` glyph, transparent, hover white 9 %), its computer tooltip under it from its right edge |
| Group caption | **New** (the unread rows), **Earlier** (the read ones), each newest first, sorted at each open: Bφ⁻¹ 600 caps, Bφ⁻⁷ tracking, 61.8 %; padding Bφ⁻¹ Bφ⁻¹ Bφ⁻² (the first Bφ⁻³ on top) |
| Row | Bφ⁻² padding, Bφ⁻¹ corners; hover white 5 % (light black 4 %); keyboard and TV focus `--tint` with the Bφ⁻³ inner primary ring, painted by the link's layer under the whole row, instant |
| Thumb | Bφ⁴ wide (phone Bφ³), 16:9, Bφ⁻¹ corners: an episode's still, else its series' backdrop; a movie's backdrop; a release the New Releases List's still; System a grey tile (white 9 %) with its row's glyph (`icon`: storage, client, list, link, refresh; else the gear) |
| Needs Attention mark | the download state mark's card mark on the thumb: a Bφ¹ round box of card glass (`.glassy`: dark, light, the TV's solid black 66 %), Bφ⁻³ in from the bottom-right corner, its glyph B: the failed bold `!`, or the stalled bars at 55 %; the phone's a Bφ⁰ box and a Bφ⁻¹ glyph (the one size not in [download-state-mark.md](download-state-mark.md)) |
| Text | Bφ⁻¹ after the thumb, line height 1.382: caption `TYPE · 12 m ago` (Bφ⁻¹ 600 caps at 61.8 %, the time 400 in sentence case; a Bφ⁻² primary dot Bφ⁻² before it while unread), Bφ⁻³ below it the title B 600 (400 once read, the thumb then at 85.4 %) on one line (the phone two), then the detail at 85.4 %, two lines at most (the phone four); all ellipsize, never under the button. Needs Attention's failure words (`Stopped:`, `Failed:`, the row's `alert`) in the error ink, regular weight (`#ff7b72` dark, `#c62828` light), as the Queue prints a failure: the panel's one red, a departure the user took with Q3 (a); stalled is not red |
| Mark as Read | on an unread row's thumb, computer and TV only (never touch): a Bφ¹ disc of card glass (`.glassy`, as the Needs Attention mark), Bφ⁻³ in from the thumb's top-left corner, its check glyph B; shown while the row is hovered or holds the keyboard focus (computer: after a key, since a click on the bell also focuses the first row) or is focused (TV); hover white 23.6 % (light white 85.4 %); keyboard and TV focus the primary Bφ⁻³ ring outside, no fill, no growth, the row keeping its tint; the computer's tooltip *Mark as Read* under it from its left edge; `aria-label` *Mark as Read: Peep Show*. It takes no width from the text |
| Tooltips | the computer's two in the panel are the shared tooltip sized in B: 0.854 B, Bφ⁻³ × Bφ⁻¹ padding, Bφ⁻¹ corners, Bφ⁻² under their button |
| Action | Bφ⁻¹ after the text: the round icon-only row action (Bφ², 40 px at least, Bφ¹ glyph, white 9 %, hover 23.6 %); **Play** in Play's white (85.4 %, `#101010` glyph; light theme dark with a white glyph); a computer's tooltip names the row (`Play Peep Show`). Needs Attention: **Open Queue** (the Queue's `client` glyph, `Open Queue for Peep Show`) for an administrator; for the person who asked, **Open** (the `right` chevron) to the title page. A System row that opens the Dashboard: **Dashboard** (`dash`) |
| Empty | the bell Bφ² at 61.8 %, **Nothing new** B 600, one help line at 76.4 %, Bφ² above and below |
| Phone | the same panel at 88 % over a 61.8 % black scrim; the head's title at B, no *Last 30 days* |

## Behaviour

- **Rows and actions.** Ready to Watch: Play (`playbackManager.play({ ids, serverId })`), the row opens the title page (an
  episode its series on it). Available: Download (cloud), the release picker on the title (`openReleasePickerForEntry`, an
  episode preselected), the row opens the title page. System: Settings (gear), the row and the button open its own in-app
  page when it names one (`href`, a `#/…` route such as a person's `#/catalog/trakt`), else Settings at its section
  (`#/catalog/settings?section=…`). New Release: no button; the row opens the series at the episode or season, as the
  New Releases List does (`cardPath`). Needs Attention: the row opens the title page (an episode its series on it); the button the
  Queue for an administrator, the title page for the person who asked (the Queue may be hidden from users).
- **Needs Attention** (`attention`, read at list time, never stored): the Queue's stopped downloads: blocked (not *import turned
  off*), failed and not retried, stalled; one row per grab; dated by its newest `import_blocked` record, when it failed, since it
  stalled; listed while it stays stopped (not cut at 30 days). Seen by administrators, by the grab's requester
  (`GrabOperation.RequestedBy`) and by the person who added the title (its `added` History record's `userId`), each only for a
  title they may read. Detail `S2:E5 · Stopped: The library folder cannot be
  written.`, `Failed: The download client no longer has this torrent.`, `S2:E3 · Stalled at 61 %: no progress for a day`.
- **Conditions** (System rows, `NotificationStore.ConditionAsync`, checked on an administrator's read and seen only by
  administrators): written when first found (new, the bell lights once), kept with
  the same date while they hold, deleted when they clear, dated again after 30 days. *Disk space is low* (automation on and below
  its floor; Settings › Automation), *Download client is offline* (the selected client's fresh snapshot, else one probe kept a
  minute, a probe with no answer too; Settings › Download Client), *Indexers are not ready* (automation on and its last run paused; Settings › Indexers),
  *Finish setting up JellyfinMod* (`n steps left`; the wizard, whose *Stop Reminding Me* drops it),
  *Restart Jellyfin to finish* (`HasPendingRestart`; the Dashboard).
- **Read state.** Opening the panel reads nothing. A row is read when it is opened (the row, or its button), with its **Mark as
  Read**, or with **Mark All as Read**; it then keeps its place and loses its dot and weight while the panel is open, and moves to
  Earlier at the next open. Mark All also hides itself and gives Close the focus. The plugin's `POST Read?asOf=…` takes the shown
  list's own `asOf` (the server's time it was read), with `{ "ids": [...] }` for rows (at most 100, each id at most 200 characters)
  or no ids for Mark All; a read time never moves back, and a row written after `asOf`, or written again later (a pack's Ready to
  Watch row that grows, a newer Trakt row, a condition dated again, a download that stops again), is unread again. A row is
  unread while its date is later than both its own read time (`NotificationReads`) and the user's Mark All time
  (`NotificationsSeen`); reads older than 30 days are pruned. No dismiss. A stored row (Available, Ready to Watch, System) drops off after
  30 days; a New Release row 30 days after its air date, or sooner when it leaves New Releases. The list holds at most 50, newest first.
- **The app's start.** The count is asked for once Home stands (ip.11). The bell itself stands from the bar's first frame and its count comes with the read (ds.t25, the user 2026-12-22), so nothing beside it moves; until then it takes no press and the remote passes it; an older plugin (404) takes the bell away when it answers.
- **Closing.** Close, Esc, a click outside (the phone's scrim) or Back slide it out and give the bell its focus back; a row's
  own target (a page, playback, the picker) goes first.
- **Section notices.** Settings › Download Client, Indexers and Trakt (the refused app) repeat their System row (its server
  `code`) in the section's existing notice, as `Title. Detail`, when the section has no notice of its own.
- **Keys and the TV.** OK on the bell opens it with the first row focused (Close when empty). Up and Down walk the rows (Up from
  the first reaches Mark All as Read, else Close; Right and Left move between them), Right reaches a row's button, Left comes
  back; Left from an unread row reaches its Mark as Read, OK there reads the row and gives the row its focus back, Right returns
  to the row, and on a read row Left does nothing. Back closes.
- **Reading.** `GET /JellyfinMod/Notifications` on load, every 5 minutes, on window focus and on `LibraryChanged` (the query is
  under the user's `JellyfinMod` key). An older plugin (404) shows no bell.

Exceptions to φ: 16:9 thumbs; the 40 px touch minimum; the count's half-height corners and edge; the paper's 1 px edge and
shadow; the phone's 88 % and 61.8 % scrim; the 1.382 text pitch; the glass recipe's own alphas; the phone's two and four lines
(line counts); the Mark as Read disc's Bφ¹ under the 40 px touch minimum (never shown on touch).

Code: `design/Notifications.tsx` (`NotificationsBell`, `ToolbarBell`), `design/notifications.scss`, mounted in `design/Bar.tsx`
(Settings: `shell/ModToolbar.tsx`, and `shell/ModAppLayout.tsx` for the TV's legacy header); the section notices' `useSystemNotice` in
`settings/settingsSections.tsx` and `settings/TraktSection.tsx`; the plugin's
`Api/NotificationsController.cs`, `Services/NotificationStore.cs` and `Services/NotificationConditions.cs`.
