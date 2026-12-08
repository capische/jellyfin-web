# Phase 14 — Trakt inside JellyfinMod

**Status: accepted, merged to `master` 2026-12-03** (12.4 line; see the 12.4 note below and the build log's last entries). JellyfinMod is its own Trakt client and the stock Trakt plugin is turned off (D186–D188 in the
workspace's `reviews/overnight-2026-10-28/DECISIONS.md`). Planned 2026-10-31 by an Opus 5.5 high agent (`reviews/trakt-native/PLAN-draft.md`
in the workspace, copied here as the authoritative outline); approved mockups a, b and c in the workspace's
`reviews/trakt-native/mockup/`. Built on branches `feat/phase14-trakt-items` (from `main-items`, Jellyfin 12.2) and `feat/phase14-trakt`
(from `main-stubs`, Jellyfin 12.0), plugin and web. The build state per slice is in *Build log* at the end.

**12.4 line (2026-12-01).** `main-items` moved to Jellyfin 12.4 (plugin `ab1ad0c`, web `434a4ec5b4`) and `main-stubs` was
retired, so Phase 14 is carried onto 12.4 by cherry-pick on branches `feat/native-trakt` (plugin and web, from `main-items`).
The plugin's seven commits applied unchanged; the web's met the design-system redesign in four places (the Home notice is
drawn as the design system's `noticex`, the TV button uses `btn focusable`, the Phase 7 adapter row and the settings styles were
merged). Status on 12.4: **built (not accepted)**. Gate 1 on charlie (12.4 with the stock Trakt 33 installed, against the
stand-in): states a, b and c in Chromium, computer, dark and light, 22 of 22 checks; plugin suites PhaseZeroSmoke, PhaseOneSmoke
and PhaseSevenTraktIntegration pass on the Mac. Not run on 12.4: the live list, the full matrix, real Chrome, the Codex review (that was 2026-12-01).
D298 (2026-12-01): the stock plugin's sign-ins are borrowed automatically from the first start (T7 in the build log).
Gate 1 approved 2026-12-02. Gate 2 on charlie, 2026-12-02 (stand-in): live list 129 of 129, layout matrix 108 of 108 in Chromium and in
real Chrome, the personal page in computer, phone and both TVs, dark and light, in both browsers. Not run: the Codex review, a
physical TV, a real renew, and the notifications row (not hooked).
User re-verified gate 2 ("Works", 2026-12-02). **T9** (user, 2026-12-02: "for now use stock app"): until a build carries JellyfinMod's
own Trakt app, new connections use the stock plugin's public app as well (connect, renew, revoke); borrowed sign-ins carry their
own `"borrowed"` mark, so such a connection is not shown as borrowed. This amends D187 for now; JellyfinMod's own app replaces it
when the user registers one.
The old branches `feat/phase14-trakt-items` and `feat/phase14-trakt` (12.2 and 12.0) are superseded by these.


## The request

> "Look as Trakt plugin settings and if needed adjust JellyfinMod to support all the same features BUT make sure to disable
> Trakt plugin as it will conflict with JellyfinMod" (user, 2026-10-31)

> "JellyfinMod should be standalone thing that supports Trakt and TMDb. So you can borrow all the features from the plugin and
> push them to JellyfinMod but make sure you disable Trakt or warn user to disable it." (user, 2026-10-31)

So JellyfinMod owns Trakt end to end: its own Trakt sign-in for the signed-in person (no user dropdown), its own scrobbling,
marks, sync, import and collection, and **no dependency on the stock Trakt plugin** (no reading its settings or tokens, no
running its tasks). The stock plugin is turned off, because two writers would count each play twice.

Phase 13 ([PHASE13.md](PHASE13.md)) is accepted and merged; this plan
replaces its plumbing and keeps its outcomes (missed watches reach Trakt at their own time, never twice; import; Activity).

## 1. What the stock plugin does (source read at v33, `jellyfin/jellyfin-plugin-trakt`, tag `v33`; v31 noted)

Read only, from a fresh clone in the session scratchpad. Line references are to v33.

| Area | Real behaviour |
| --- | --- |
| Sign-in | Device flow per Jellyfin user, admin-only endpoints (`TraktController`: `Authorize`, `PollAuthorizationStatus`, `Deauthorize`). The server polls `/oauth/device/token` at Trakt's interval until approved, denied (418), used (409) or expired; tokens saved **in the plugin XML** in plain text. Deauthorize revokes at Trakt (best effort) and deletes the user's entry with all its settings. App credentials are constants in `TraktURIs.cs`, public in the source. |
| Token refresh | Before every request: if the saved expiry (75 % of `expires_in`) has passed, it **blanks the access token first**, then refreshes; any failure (Trakt refusing, or simply no internet at that moment) leaves the user with no token, and every path then skips that user until someone authorizes again. That is the 2026-10-07 incident. No lock: two parallel requests can refresh twice. |
| Requests | One request at a time for the whole server (a static semaphore). Retries 3 times: 429 by `Retry-After` (else 1 s doubling), 502/503/504 and network errors from 30 s doubling with jitter, 500 only on GETs (a POST may have applied). 423 = account locked, logged. Paging 250 per page up to 500 pages from `X-Pagination-*`. |
| Scrobble ("Enable Scrobbling") | On playback start → `scrobble/start` with the percent; on progress only when pause state changes or a skip (> 10 s off real time) → `start` / `pause`; on stop → `scrobble/stop` at 100 when Jellyfin says played to completion, otherwise `pause` at the percent. Movies and episodes; multi-episode files send each number; ids first, then season/number if Trakt answers not found. A failed scrobble is logged and **dropped**. |
| Instant marks ("Instantly mark as watched/unwatched") | Only `UserDataSaveReason.TogglePlayed` (a person marking by hand), batched per user for 5 s (100 at most, per series) → `sync/history` with Jellyfin's last-played time, or `sync/history/remove`. Bug: with "watched" off and "unwatched" on, marking **watched** sends a removal. |
| Scheduled export ("Export library to trakt.tv", `SyncLibraryTask`, no default trigger) | Per linked user: reads Trakt's watched movies, watched shows with progress, lazily watched episodes (id match for absolute numbering) and the collection; sends every played-here title Trakt has no play of (with `LastPlayedDate`; never a second play), removes Trakt plays of unplayed-here titles when "Sync unwatched" is on, adds to the collection what Trakt lacks or whose file details differ. Never removes from the collection. |
| Import ("Import watched states and playback progress", `SyncFromTraktTask`, no default trigger) | Skips a user whose `/sync/last_activities` and library are unchanged since the last run (v33). Marks watched here what Trakt has watched (keeps the higher play count, the later time, Trakt's time only when > 10 min newer), honours a show's rewatch reset, marks **unwatched** here what Trakt has no play of when "keep unwatched" is off (default on), sets resume points from Trakt's paused list when Trakt's pause is newer. Saves with `UserDataSaveReason.Import`, which its own scrobbler ignores. |
| Collection ("Sync Jellyfin library to Trakt Collection") | Library add/update/remove events of real movies, episodes and series, debounced 10 s, → `sync/collection` (remove only when "Don't remove from Trakt" is off). With "Send media technical info" on, resolution, HDR, audio codec and channels, 3D and "digital" go with each item. |
| Exclusions ("Exclude library folders") | A list of folder paths per user; an item whose path **contains** one is never sent or imported (`CanSync`: a real file, movie with IMDb or TMDB id, episode with a number or ids whose series has TV ids). |
| Logging ("Enable debug logging") | Logs each request's JSON body at Debug (titles and ids; not tokens). |
| Not on its page | A **Trakt link** among an item's external links (`ExternalUrlProvider`); API-only endpoints `Rate` and `RecommendedMovies/Shows` that no Jellyfin client calls. |
| v31 (the 12.0 line) vs v33 | v33 needs Jellyfin 12.1+. v31 lacks the paging fixes, the retry back-off, the `last_activities` gate and the lazy episode match, so its export could post plays Trakt already had (why Phase 13 refused `old_plugin` on 12.0). The settings shape is the same. With JellyfinMod's own client this difference disappears: both lines get the same behaviour. |

## 2. Feature inventory: stock option → JellyfinMod → where

The 20/80 split: what nearly everyone wants (connect, send my watches, bring my watches, sync now) is at the top; every other
stock option is kept, in plain words, under a closed **Advanced**. Defaults are the stock defaults unless marked *(D)*.

| Stock option (key) | JellyfinMod | Where | Default |
| --- | --- | --- | --- |
| User dropdown (`selectUser`) | Gone: the signed-in person's own account only, administrators included (D193: nobody sees anyone else's). | top | — |
| Authorize Device | **Connect Trakt**: the code appears inline with *Open trakt.tv/activate*, Copy and Cancel; the page goes on by itself. | top | — |
| De-authorize Device | Red round `link_off` **Disconnect** (revokes at Trakt, deletes the tokens and this person's Trakt settings). | top | — |
| — (new master) | **Send my watches to Trakt**: master for every outgoing watch (scrobble, instant marks, sync of missing watches). | top | on |
| — (new master) | **Bring my watches from Trakt**: master for the import (watched marks and resume points; never unwatched, see below). | top | on |
| Scheduled tasks (no triggers) | **Sync Now** and the last-sync line; sync runs by itself daily and 10 min after a watch Trakt missed (Phase 13's pacing). After connecting, older watches go only after the person presses Sync Now once *(D, keeps D18's intent without a switch)*. | top | — |
| Enable Scrobbling (`Scrobble`) | Show what I am watching on Trakt | Advanced › While you watch | on |
| Instantly mark as watched (`PostSetWatched`) | Mark watched on Trakt when I mark it watched here | Advanced › While you watch | on |
| Instantly mark as unwatched (`PostSetUnwatched`) | Mark unwatched on Trakt when I mark it unwatched here (the stock bug fixed) | Advanced › While you watch | off |
| Sync 'watched' items during scheduled task (`PostWatchedHistory`) | Send watches Trakt is missing | Advanced › Sync | on |
| Sync 'unwatched' items during scheduled task (`PostUnwatchedHistory`) | Remove Trakt plays of titles unwatched here (*Careful*) | Advanced › Sync | off |
| Keep Jellyfin's 'watched' (`SkipWatchedImportFromTrakt`) | Mark watched here what I watched on Trakt (inverted) | Advanced › Bring from Trakt | on |
| Don't import playback progress (`SkipPlaybackProgressImportFromTrakt`) | Bring resume points from Trakt (inverted) | Advanced › Bring from Trakt | on |
| Keep Jellyfin's 'unwatched' (`SkipUnwatchedImportFromTrakt`) | Not ported (user, 2026-12-07: watched takes priority; an unwatched state never travels from Trakt). The switch was removed; its database column stays, never read. | — | — |
| Sync library to Trakt Collection (`SynchronizeCollections`) | Add my library to my Trakt collection | Advanced › Collection | **off** *(D, stock is on)* |
| Don't remove from Trakt when deleted (`DontRemoveItemFromTrakt`) | Keep titles in my collection after their files are deleted | Advanced › Collection | on |
| Send media technical info (`ExportMediaInfo`) | Send file details to my collection (resolution, HDR, audio) | Advanced › Collection | on |
| Exclude library folders (`LocationsExcluded`) | One switch per library (Movies, Shows) *(D: per library, not per folder)* | Advanced › Libraries | all on |
| Enable debug logging (`ExtraLogging`) | Write detailed Trakt logs (never tokens) | Advanced › Troubleshooting | off |
| External Trakt link (no option) | JellyfinMod's own `IExternalUrlProvider`, same URLs | always | — |
| `Rate`, `Recommended*` endpoints | Not ported: no client calls them; Phase 9 already shows Trakt's rating through MDBList. | — | — |

Already covered by Phase 13 and kept as outcomes: the missed-watch catch-up with no double count (now JellyfinMod's own
diff, the same rule as `SyncLibraryTask`), the import before the export on Sync Now (D109), Activity with the direction mark
(D182), the Home reconnect notice (D20, now shown to the person whose sign-in expired), the per-title Trakt indicator (Q16).

## 3. Recommended design

### 3.1 In the plugin

- **One Trakt client** (`Services/Trakt/TraktClient.cs`): `IHttpClientFactory` `NamedClient.Default`, `trakt-api-version: 2`,
  `trakt-api-key` = JellyfinMod's client id. One request at a time for the server (as stock, which keeps inside Trakt's
  1 POST/s and 1000 GET/5 min per user), the stock retry rules (429 by `Retry-After`, 502/503/504 and network errors with
  back-off, 500 retried on GETs only), paging by `X-Pagination-*`, 423 → state *locked*. Base URL fixed to
  `https://api.trakt.tv` (the envs' stand-in answers that name, as now).
- **Accounts** in plugin SQLite, one forward-only migration: table `TraktAccounts` (`UserId` PK, Trakt username and avatar
  URL, `TokenRef` into the existing `AcquisitionSecretStore` (file 0600; the access and refresh token never in SQLite, XML,
  logs, responses or the browser), access expiry, state `linked | reconnect | locked`, connected-at, the 14 options as columns,
  enabled library ids, the import's `last_activities` stamps, `LastSyncAt`, the first-sync flag). XML stays free of
  per-user data (plugin rule: no dictionaries in `PluginConfiguration`).
- **Device flow for the signed-in person**: `POST /JellyfinMod/Trakt/Me/Connect` (any signed-in user, only for themselves,
  user id from the token's claims) asks `/oauth/device/code` and returns `{userCode, verificationUrl, expiresAt}`; the server
  polls `/oauth/device/token` at Trakt's interval (+1 s on 429 `slow_down`) in one background job per user; 400 pending,
  404/410 expired, 409/418 denied end it with a state the page shows. On approval: tokens into the secret store, one
  `/users/settings` read for the username and avatar, state linked. `DELETE …/Me/Connect` cancels.
- **Token refresh, fixed**: refresh when the saved expiry is near, under a per-account lock (refresh tokens rotate), and
  **never blank the old token first**. A network failure keeps both tokens and retries later; only Trakt's `invalid_grant`
  (400/401 on `/oauth/token`) moves the account to *reconnect*, which pauses only that person and shows Reconnect on their
  page and Home. New tokens are written to the secret store atomically before use.
- **Sending** (`TraktSendService`, hosted): playback start/progress/stop → scrobble with the stock rules; `TogglePlayed`
  saves → 5 s batches to `sync/history` (or `/remove`) with Jellyfin's last-played time. Skipped: placeholder and virtual
  items and quiet re-saves (`PlaceholderUserData.IsResaving`), libraries switched off, items `CanSync` refuses (the stock
  rule, already ported in Phase 13's `TraktLink.CanSync`). Every result is written to Activity from Trakt's own answer
  (added / not found), so no log reading. A failed send marks the title *waiting* and schedules a sync 10 min later, retrying
  15 min doubling to 6 h (Phase 13's pacing, now around JellyfinMod's own sync).
- **Sync** (`TraktSyncService`, an `IScheduledTask` "Sync with Trakt", daily trigger, plus Sync Now and the waiting trigger):
  per linked person, import first, then the export diff (the stock `SyncLibraryTask` rules: send what Trakt has no play of,
  with `LastPlayedDate`, never a second play; remove only with the Careful switch), then the collection diff when on. One run
  at a time; Sync Now joins a running one.
- **Import**: the stock `SyncFromTraktTask` rules including the `last_activities` gate, rewatch reset, the 10-minute rule and
  the higher play count; saves with `UserDataSaveReason.Import` so retention reads it as "watched on another device (Trakt)"
  as today, and writes the Q16 `TraktObservations` row directly (no "is the stock import running" guess).
- **Collection**: library added/updated/removed events debounced 10 s, file details when on, removal only when "keep" is off;
  placeholders (`.disc` stubs on the 12.0 line) never sent, which closes Phase 13's follow-up D19.
- **External link**: an `IExternalUrlProvider` with the stock URLs (`trakt.tv/movies|shows/<imdb>`, episode path).
- **API** (all `[Authorize]`; tokens never in an answer):
  `GET /JellyfinMod/Trakt/Me` (account, state, options, last sync, connecting code, Activity of this person's titles);
  `POST|DELETE …/Me/Connect`; `PUT …/Me/Options`; `POST …/Me/Sync`; `DELETE …/Me` (Disconnect);
  administrators: `POST /JellyfinMod/Trakt/StockPlugin` (turns it off; its state is in `…/Me`). No endpoint lists or
  disconnects anyone else's account (D193). `GET /JellyfinMod/Trakt/Items/{id}` stays. Health capability `trakt.native` replaces `trakt.export`.
- **A deleted Jellyfin user** loses its account row and secret (the periodic user check the listeners already run).

### 3.2 In the web

- **Settings › Trakt** (step 11, administrators): the stock-plugin row while that plugin is loaded, the account bar, the short
  lead, the two switches, the sync line with Sync Now, **▸ Advanced** (closed, the group-title disclosure; its groups under
  bands like Activity's days) and **▸ Activity** (closed, unchanged). The administrator's own account only: no list of other
  people and no Disconnect for anyone else (D193, user 2026-11-01: "admin should not care about someone's trakt - remove this
  part completely").
- **Everyone else**: a **Trakt** item in the user menu (like *Ratings Display*, every signed-in user, mod entry only) opens
  `/catalog/trakt`, the same section component in personal mode: no stock-plugin row. That is the simplest
  surface for people who are not administrators: one menu item, one page, the same layout the administrator sees.
- The Home reconnect notice goes only to the person whose sign-in expired, with *Reconnect Trakt* to that person's own page; an
  administrator's Home says nothing about anyone else's Trakt (D193).
- On the TV the code and `trakt.tv/activate` show large and *Open trakt.tv/activate* is left out (no browser on the TV); the
  page polls until approved. Copy is left out on the TV too.
- Components reused as their guides say: main / grey / red buttons and the round red `link_off`
  ([buttons-and-row-actions.md](design/guides/buttons-and-row-actions.md)), the
  amber warning on a row's title line (same guide) for the stock-plugin row, the group-title disclosure for Advanced, the day
  band look for Advanced's groups, help lines as in
  [settings-field.md](design/guides/settings-field.md), the direction mark
  unchanged ([trakt-direction-mark.md](design/guides/trakt-direction-mark.md)).
  [info-tip.md](design/guides/info-tip.md) was read; no (i) is needed (every
  option has a one-line help). New in this design, for the user's approval: the inline **device code block** (monospace code
  on a 7 % veil, round Copy) and the **band as a group heading** inside Advanced. The device code block gets a guide only if
  a second surface reuses it.
- **Copy rule, one person (user, 2026-11-01, replacing the 2026-10-31 "his/her" rule: "why it's so long and weird and some
  gender language … simply say something like 'Trakt connection is lost. Reconnect to Trakt'").** Copy is short and uses no
  pronouns for a person: name the person or address the reader. The Home notice reads "Your Trakt connection is lost. Reconnect
  to keep syncing your watches." with Reconnect Trakt. (The administrator's line "Trakt connection is lost for papa." and the
  other-people row of D192 were removed with D193.)
- **Not connected, the switches look off** (user, 2026-10-31). While nothing is connected (states (a) and (b)) the two top
  switches are drawn **off**, dimmed to 45 % and `aria-disabled`, under "Connect a Trakt account to turn these on."; they turn
  on (their defaults) when the account links. This amends D129's "with their saved values" for this section.

### 3.3 The stock Trakt plugin: turn it off with one click (recommended)

- JellyfinMod reads Jellyfin's own plugin list (`IPluginManager.Plugins`: id `4fe3201e-…`, status, whether its assembly is
  loaded) and the saved sign-ins (D298), and writes one thing in the plugin's settings: `jellyfinmod://` in each user's excluded
  locations (`TraktPlaceholderGuard`, plugin `29c4364`; its `ExcludePlaceholders` moved to `TraktStockPlugin` in the rebase).
- **While its assembly is loaded, JellyfinMod sends nothing to Trakt for anyone** (connecting is allowed; since 2026-12-08 the
  placeholders are the one exception, see *Placeholders beside the stock plugin* in the build log). Settings › Trakt
  shows the amber row *The Trakt plugin is on* with a red **Turn Off the Trakt Plugin**; it asks first, then calls
  `IPluginManager.DisablePlugin` (what the Dashboard's Disable does) and the row says *Turned off. Restart Jellyfin to finish*
  with a grey **Restart Jellyfin Now** (asks first: a restart stops playback for everyone). After the restart the assembly is not
  loaded, its scheduled tasks and Dashboard page are gone, and JellyfinMod starts. Its XML (with its tokens) is left as it was.
- **Undo**: turn off JellyfinMod's Trakt (Disconnect), enable the plugin in Dashboard › Plugins and restart; its own sign-ins
  need authorizing again once JellyfinMod has renewed a borrowed one (D298: refresh tokens rotate, so the copy in its XML is spent).
- **The alternative, warn only** (a row with a link to Dashboard › Plugins): loses the one-click path; the admin must find the
  plugin, disable it and restart, and until then JellyfinMod still sends nothing. **Disabling automatically at startup** (no
  click) is not recommended: it changes another plugin without the admin seeing it, and still needs a restart.

### 3.4 Trakt app credentials (blocking)

The device flow needs a client id and a client secret (both sent on `/oauth/device/token` and every refresh). Options:

| Option | What it loses |
| --- | --- |
| **A. The user registers a "JellyfinMod" app at trakt.tv; its id and secret are built into the plugin** from the ignored `plugin/.env` at build time (never committed). *Recommended.* | The secret is readable from the published image (as every open-source Trakt client's is, the stock plugin included); if Trakt disables that app, every install stops until a release with a new one. The app is under the user's Trakt account. |
| B. An administrator enters their own Trakt app in Settings › Trakt (secret store, a *Key Page* link to trakt.tv/oauth/applications). | Every server owner must register an app before anyone can connect: a setup step most people will not understand. Adds two fields and a state. |
| C. Reuse the stock plugin's id and secret (public in its source). | The consent screen says "Jellyfin", not JellyfinMod; it depends on the stock plugin's app (the user asked for standalone) and Jellyfin can rotate it; against Trakt's API terms for another product. Not recommended. |

What the user does for A: sign in at trakt.tv, create an application named JellyfinMod with redirect URI
`urn:ietf:wg:oauth:2.0:oob`, and put its two values in `plugin/.env` (I cannot create accounts or apps for you). Tests never
need them: the stand-in accepts a test id the runner configures (see slice T0).

**Existing links are borrowed** (D298, user 2026-12-01, replacing "existing links do not carry over" and D296's Keep button).
From its very first start (user, 2026-12-02) JellyfinMod reads the stock plugin's `Trakt.xml` and takes over each person's sign-in by
itself; it renews nothing while that plugin is loaded, and afterwards renews with the stock plugin's own public app (option C, for these borrowed sign-ins only; new connections use JellyfinMod's app).
See the T7 build-log entry. Nothing on Trakt changes; a watch made during the switch is sent by the first Sync Now (the diff).

### 3.5 What Phase 13 code is deleted

Plugin: `Services/Trakt/TraktPluginState.cs` (reflection over the stock settings, `ReadLinks`, `ReadProfileAccess`,
`FindExportTask/FindImportTask`, `IsImporting`, `MinimumExportVersion`); in `TraktExportService.cs` everything that drives and
reads the host's tasks (log-line regexes, run judging, `_judgedExports/_judgedImports`, `_beforeImport`, task start/complete
handlers, the refusals `not_installed`, `old_plugin`, `unknown`, `unwatched_history`, `unwatched_import`, the "reported live by
the Trakt plugin" rows); `TraktExportController` and its DTOs (`TraktExportStatusDto` and friends) for the `…/Me` API;
`TraktObservationListener`'s attribution of `Import` saves (the importer writes observations itself); `PluginConfiguration`
`TraktAutoExport` and `TraktImport` (per-person options now; `TraktExportTestMinutes` becomes the test pace of the new sync).
Kept: `TraktActivity` table and `TraktActivityLog`, `TraktObservations` (Q16), `TraktController.GetItem`, the pacing numbers.
Web: `TRAKT_PLUGIN_PAGE`, `refusalSentence`, `importLine`, the plugin-worded `userLine`/`nextLine` copy, `minimumVersion`,
the `old_plugin` branch; `TraktSection.tsx` is rewritten around `…/Me`, its Activity and direction mark kept.
Docs: PHASE13's "stock plugin stays the only writer" sections are marked superseded with a link here; API.md's Phase 13 block
replaced; the buttons guide's Connect line (it no longer opens the plugin page).

## 4. Decisions this reverses, and the two lines

Proposed numbers, from D186 (the log is not changed by this draft):

- **D186. JellyfinMod is its own Trakt client** and the stock Trakt plugin is turned off. Reverses D16 (stock plugin the only
  writer), D17 (read its link state), D21 (Trakt < 33 refused), D48 (Disconnect through its Deauthorize), D49 (profile read
  with its token), D128's "Connect opens the Trakt plugin's page", and Phase 13's "JellyfinMod never signs in to Trakt itself".
  Keeps D18's intent (older watches only after one Sync Now), D19 is closed (placeholders never sent), D20 moves to the person.
- **D187. Credentials: option A** (user's JellyfinMod app, built in from the ignored `.env`).
- **D188. Stock plugin: turn off with one click and a restart button; JellyfinMod sends nothing while it is loaded.**
- **D189. Per-person surface: Settings › Trakt for administrators, a user-menu Trakt page for everyone else.**
- **D190. Defaults**: stock defaults, except the collection off and older watches only after the first Sync Now.
- **D191. Libraries instead of folders** for exclusions. Loses: leaving out one folder of a library with several.
- **D192. TMDb, section 5**: (a) Discovery's fallback becomes JellyfinMod's own TMDB requests with a JellyfinMod key
  (100 % reproducible, slice TM1); (b) provider ids on library items stay Jellyfin's (not 100 %, left out).

**Both lines** (12.0 `main-stubs`, 12.2 `main-items`): the same code on both. The 12.0 line stops refusing (`old_plugin`) and
gets the full feature, because nothing depends on the stock plugin's version any more. Line differences that matter: the
12.0 line has placeholders (skip rule), and the import's user-data cache note of PHASE13 (12.2's single-item answers can stay
stale after an import) still applies to the Import save. One migration per line with the same id, as Phase 13's.

## 5. TMDb: can JellyfinMod mimic Jellyfin's TMDb support exactly?

User, 2026-10-31: "If you can 100% mimic use Jellyfin TMDb support - do it." Read from the workspace `jellyfin/` checkout
(`master` at `v12.0-rc7-263`, plus the tags `v12.0` and `v12.2` for the two lines) and the plugin's own code. Planning only.

**Found first: Jellyfin's TMDb is not a removable plugin.** It is built into the server (`MediaBrowser.Providers/Plugins/Tmdb`).
`ApplicationHost.cs:517` always registers `TmdbClientManager`. The plugin list holds only a placeholder record for it
(`PluginManager.CreatePluginInstance`: "Create a dummy record for the providers"), whose path is the assembly file, so it cannot
be uninstalled (`CanUninstall` false). `DisablePlugin` would write `meta.json` "inside" a DLL path, so in practice it cannot be
disabled either. This holds on both 12.0 and 12.2. What an administrator can switch off is TMDb as a **metadata downloader per
library** (library settings), plus their own Identify choices per title. So "a server where Jellyfin's TMDb is disabled" means
libraries where the admin chose to turn TMDb off.

### (a) Discovery's fallback when no TMDB token is saved — **100 % reproducible**

- **Today:** `Services/JellyfinTmdb.cs` uses reflection to bind five methods of the host's `TmdbClientManager`:
  `GetMovieAsync`, `GetSeriesAsync`, `GetSeasonAsync`, `SearchMovieAsync` and `SearchSeriesAsync`, all in `en-US`. A signature
  that changes breaks it with one log line.
- **Which key it uses** (`TmdbClientManager` constructor): the TMDb settings' `TmdbApiKey` when an admin has entered one, otherwise
  Jellyfin's own built-in key, a constant in `TmdbUtils.cs` (public in Jellyfin's source). Jellyfin's TMDb settings are where
  that admin key comes from.
- **Why it can be reproduced with no loss:** `TmdbClient.cs` already makes JellyfinMod's own TMDB v3 requests (details with
  certifications, search, seasons with episodes and their credits) for the saved token or v3 key, and maps them to the same
  `TmdbMetadata` / `Episode` records the binding fills ("as `TmdbClient.GetDetailsAsync` does").
  - It is equal or better on every point the binding's own remarks list: search has further pages (the manager returns the
    first page only), a missing title and a refused key are told apart (the manager reports both as nothing), and a changed
    Jellyfin signature cannot break it.
  - The only behaviour of the manager it lacks is its one-hour answer cache. That is request volume, not data; Discovery already
    stores what it reads in SQLite.
  - An admin who wants their own key enters it in JellyfinMod's Discovery: the v3 key field already exists (`TmdbApiKey`), so
    the admin key is not lost either.
  - The 12.0 → 12.2 changes to Jellyfin's TMDb code are image-language and size handling and people credits. JellyfinMod does
    not read those through the binding.
- **The key is a decision for the user, as with Trakt:**

  | Key when no token is saved | What it loses |
  | --- | --- |
  | **A. A JellyfinMod TMDB key the user registers** (free, themoviedb.org account → Settings → API), built in from the ignored `plugin/.env` at build time, never committed. *Recommended.* | The key can be read from the published image; if TMDB revokes it, the fallback stops until a release with a new key (a saved token still works). |
  | B. Copy Jellyfin's built-in key into JellyfinMod. | It uses Jellyfin's application identity with TMDB, against TMDB's one-key-per-application terms; Jellyfin can rotate it. Not recommended without your explicit OK. |
  | C. Keep the binding (no change). | Not standalone, and still fragile to Jellyfin's method signatures. |

  I do not reproduce the built-in key's value anywhere.

### (b) TMDB/IMDb/TVDB ids on library items for Trakt matching — **not 100 %, left out**

Jellyfin's metadata refresh writes those ids: the TMDb movie, series, season and episode providers, merged with NFO files,
OMDb and any installed TVDb plugin, in the library's own downloader order. Filling them from JellyfinMod on libraries where the
admin turned TMDb off would lose or change:

1. **The admin's choice.** TMDb off for a library is deliberate. JellyfinMod writing ids there would override it.
2. **Jellyfin's identification.** To match, JellyfinMod would have to re-implement:
   - Emby.Naming's name and year parsing of folders and files
   - the TMDb providers' search ranking and `/find` lookups by IMDb or TVDB id
   - the series display orders and TMDb episode groups (`TmdbEpisodeGroupId`), absolute and specials numbering
   - the per-episode external ids

   Each Jellyfin release changes this code (12.2 already changed `TmdbEpisodeProvider` and `TmdbMissingEpisodeProvider`), so
   the copy would drift.
3. **Precedence and corrections.** Jellyfin decides which of NFO, other providers, locked fields and a person's Identify result
   wins. An outside writer either overwrites those or has to guess which ones win. A later Jellyfin refresh may also undo or keep
   JellyfinMod's ids, depending on the library's settings.
4. **Additivity.** It would write into Jellyfin's own items, which the mod otherwise only reads.

So JellyfinMod keeps reading the ids Jellyfin wrote, on both lines. Trakt then matches as the stock plugin does: by ids, and
for an episode by season and number when its series has ids. A title with no ids is skipped and listed, never guessed.
JellyfinMod's own catalog entries (missing titles) already carry TMDB ids from its own requests.

## 6. Slices and acceptance

Every check runs through real HTTP: a real Jellyfin in a local environment started with `JFMOD_TRAKT=1`
(`envs/compose.trakt.yaml`, commit e0a8923), the plugin's real API with authentication and SQLite, the built web in a real
browser, and the Trakt stand-in as api.trakt.tv. No unit tests, no real Trakt account in tests. First look and gate 2 on
**beta (13096)**, then the other envs; never 8096 or the Pi. Leases as the workspace rules say.

**T0 — stand-in extension** (test-only, one Codex pass for real defects only): `standins/trakt-export.mjs` accepts the client
id the runner sets (`TRAKT_CLIENT_ID`; the stock id stays accepted so Phase 13's runner keeps working until T6) and checks the
secret on token calls; device-code outcomes on request (pending, slow_down 429, denied 418, used 409, expired 410); refresh
rotating the refresh token and rejecting the old one; movies in watched, playback and collection; scrobble start/pause/stop
recorded per item; `sync/history/remove` and `sync/collection/remove` applied; 423 locked; a request log without credentials.
*Done when* the Phase 13 live list still passes against it and its new controls answer as documented.

**T1 — connect, tokens, disconnect, stock-plugin row (first look)**. Plugin: client, `TraktAccounts` migration, secret store,
device flow, refresh with the lock and keep-on-failure, `/users/settings`, `…/Me`, `…/Me/Connect`, `…/Me` DELETE (revoke),
`…/StockPlugin` (detect, disable, restart). Web: the account bar in its three states, the code block, the
stock-plugin row, the top switches and Sync Now (dimmed until linked), Advanced closed. Acceptance:
1. As oleksii (empty password) on beta: Connect shows the stand-in's code; approving on the stand-in links within one poll; the
   bar shows the Trakt username and avatar; denied, used and expired codes each end with their sentence and Connect again.
2. No answer, page, log line or Activity row contains a token (searched in responses, the browser's network log, the server
   log and the SQLite file); the secret file is mode 0600.
3. A second, non-administrator user connects their own account from the user-menu Trakt page; each person's `…/Me` shows only
   that person's account, there is no endpoint for anyone else's (D193), anonymous gets 401.
4. Refresh: an expired access token is refreshed once under parallel requests (one `/oauth/token` call); with Trakt down during
   the refresh the account stays linked and refreshes when Trakt returns; a rejected refresh shows Reconnect on that person's
   page and Home only, and reconnecting resumes them.
5. Disconnect revokes at the stand-in, removes the row and the secret; a restart keeps all of the above.
6. With the stock plugin installed and active: the amber row shows, Turn Off asks, disables it through the host, the row says
   restart; nothing reaches the stand-in from JellyfinMod while its assembly is loaded; after Restart Jellyfin Now the plugin is
   disabled in `GET /Plugins`, its tasks are gone, and the row is gone. The env is restored to its baseline (plugin enabled
   again) before the lease is released.
*First look*: computer, dark, on beta: states (a), (b), (c) as in the mockup (Advanced may be the closed header plus T5's
content if built). Stop and show.

**T2 — sending**. Scrobble, instant marks, the export diff, waiting and retry pacing, Activity from Trakt's answers, skip rules.
1. A movie and an episode played to the end each give start and stop on the stand-in and one play at the watch time; a pause
   and a skip send pause/start; stopping at 40 % sends pause, no play.
2. Marking watched and unwatched by hand sends one history add or remove per title after 5 s (the stock bug case sends no
   removal); an excluded library and a quiet re-save send nothing; a placeholder marked watched sends one history add and
   unmarked sends no removal (user, 2026-12-07).
3. Trakt down: three episodes finished, playback and watched state fine, Activity *waiting*; a restart keeps them waiting;
   Trakt back: the sync 10 min (test pace 1 min) later sends each once at its watch time; Sync Now twice and a restart add
   nothing (Phase 13's offline, catchup and no-duplicate steps on the new code).
4. 429 with Retry-After, 500 on a GET, 502/503 are ridden out; a 500 on a POST is not retried and the next diff repairs it;
   history on page 2 is found before sending.
5. Remove Trakt plays of unwatched titles (Careful) removes only the stand-in's plays of titles unwatched here, only when on.

**T3 — bringing**. Import with the `last_activities` gate, rewatch reset, resume points, Q16; never an unwatched mark.
1. Watches seeded on the stand-in become watched here with Trakt's time (rules of the 10 minutes and the higher play count),
   a placeholder's too; a paused title gets its resume point (a placeholder never); nothing is ever marked unwatched here
   (user, 2026-12-07: the Careful unwatched import was removed).
2. An imported watch is not sent back (no history add); retention reads it as "watched on another device (Trakt)"; the detail
   page's Trakt indicator shows it (Q16).
3. Unchanged `last_activities` and library: the second import makes no list reads.

**T4 — collection, file details, libraries, external link, logs**.
1. Collection on: library adds, an update with different file details and a delete (with keep off) reach the stand-in once,
   debounced; keep on: no removal; placeholders never sent (12.0 line).
2. A library switched off: nothing of it is sent, imported or scrobbled.
3. The detail page's external links include Trakt with the stock URL shapes.
4. Detailed logs on: request bodies at Debug, no token anywhere.

**T5 — Advanced and the people surfaces**. All 12 settings (13 until 2026-12-07) saved per person and obeyed; the user-menu Trakt page for every
user; the Home reconnect notice per person, never about anyone else (D193); TV (code large,
no Open button, D-pad through Connect, Cancel, Copy-less code, switches, Advanced and Activity).

**T6 — delete the Phase 13 plumbing and update the docs** (section 3.5); PHASE13 superseded parts, API.md, PLAN.md status,
UX.md §12, the buttons guide's Connect line, a guide for the code block only if reused. Phase 13's runners are retired or folded
into the new live runner (`scripts/jellyfinmod-e2e/trakt-native.mjs`) and matrix (`trakt-native-matrix.mjs`).

**TM1 — TMDB without Jellyfin's TMDb connection (section 5 (a), after the Trakt slices)**. Plugin: `TmdbClient` uses the
built-in JellyfinMod key when no token or v3 key is saved. `JellyfinTmdb.cs` and its registration are deleted. Discovery's
Test checks the built-in key and Health reports the source `builtin`. Web: Settings › Discovery says "Using JellyfinMod's
built-in TMDB key" (no other visual change, so no mockup). The TMDB stand-in (`standins.mjs`, plain HTTP behind the env's TLS
front) accepts the test key the runner builds in. Acceptance, through real HTTP and SQLite on beta, then the other envs:
1. With no token saved, Discovery's Test passes against the stand-in, which receives the built-in key as `api_key` and no
   bearer token. A search, adding a movie, adding a series with its seasons and episodes (credits included), and a refresh
   give the same entries, fields and episode lists as the Phase 1 and P1.FU13 checks recorded through Jellyfin's connection.
2. Search page 2 is returned (the binding returned page 1 only). A missing title reads "not found", a refused key reads
   "rejected", and a 500 or a timeout reads its own sentence.
3. A saved token or v3 key still wins over the built-in key. Removing it falls back to the built-in key without a restart.
4. No response, log line or Health field contains the built-in key or a saved token. A runtime check confirms no
   `TmdbClientManager` call is made.
5. Both lines (12.0 env and 12.2 env) pass 1–4. Plugin suites Phase 0 and 1 smoke and Phase 7 settings (Linux) pass.

**Gate 2 (after the first look is approved)**: the full live list on beta and the other envs, the layout matrix (computer,
phone 390 px, TV 1920 and 1280; dark and light; both states; no sideways scroll; text 4.5:1) in Chromium and real Google Chrome,
both lines (beta 12.2 and an env on 12.0 for the stubs line). Plugin suites on the Mac: smoke 0 and 1, PhaseSevenTrakt (rewritten
for the native API). **Review**: one Codex GPT-6.1 Sol high review of the whole change after the user approves the tested
change; the stand-in and runners get one pass for real defects only.

Estimated in agent time: T0–T1 one 5-hour window, T2–T4 about two, T5–T6 and gate 2 about one, TM1 under half of one,
Codex one review plus a fix delta. TM1 has nothing to look at beyond one line of copy, so it follows the normal flow and is
reviewed in the same Codex review.


## Build log

- **T0** (stand-in, test-only): `scripts/jellyfinmod-e2e/standins/trakt-export.mjs` accepts JellyfinMod's test app
  (`TRAKT_CLIENT_ID`/`TRAKT_CLIENT_SECRET`, defaults `jellyfinmod-test-client-id`/`jellyfinmod-test-client-secret`, test values only)
  beside the stock id; device-code outcomes on request (`POST /code` approve, deny, use, expire, slow_down); one account per approved
  code; refresh rotation; movies in watched, playback and collection; scrobbles per item; removals applied; 423 locked; a
  `GET /activate` page that stands in for trakt.tv/activate for a person trying it by hand; `POST /contains` answers whether a text
  holds any secret it issued (the tokens never leave it).
- **T1** (connect, tokens, disconnect, stock-plugin row): plugin `TraktAccounts` table (migration `TraktAccounts`), `TraktClient`,
  `TraktAccounts` service (device flow, refresh under a per-account lock that never blanks the old tokens, profile, Disconnect),
  `TraktStockPlugin` (the host's plugin list only), `TraktAccountController` (`/JellyfinMod/Trakt/Me`, `Me/Connect`, `Me/Options`,
  `StockPlugin`), Health capability `trakt.native`. The Trakt app's id and secret come from the build environment or the
  repository's ignored `.env` (target `JfmodTraktApp`); a build without them says Connect cannot work. Web: Settings › Trakt rewritten
  around `…/Me` (states a, b, c; Advanced's 13 settings saved per person); Restart Jellyfin Now uses
  the server's own `POST /System/Restart`. Live runner `scripts/jellyfinmod-e2e/trakt-native.mjs` (steps `t1*`).
- **T2** (sending): `TraktSendService` (scrobble start, pause, start on a skip, stop at 100 or pause at the percent; instant marks
  batched 5 s, the stock bug fixed), `TraktSyncService` (the export diff, the waiting and retry pacing, Sync Now, one run per person),
  `TraktSyncTask` ("Sync with Trakt", daily at 04:00), `TraktClient` retries and paging, Activity from Trakt's answers (kept
  `TraktActivity` table, new states `scrobbled`, `removed`), migration `TraktSyncState`. Web: Sync Now, the sync line with its
  counts, Activity in personal form. Test pace: the plugin configuration's `TraktExportTestMinutes` (1 = the 10 minutes become 1
  and the retry waits a thirtieth). Runner steps `stockOff`, `t2*`.
- **T3** (bringing): `TraktImport` in the sync before the export (the `last_activities` gate with the person's options and library,
  watched marks with Trakt's time, the 10-minute rule, the higher play count, the rewatch reset, resume points, the Careful unwatched
  import), Q16 observations written by the import, `GET /JellyfinMod/Trakt/Items/{id}` answering for a native account. Activity's
  time for a brought title is when it was brought. Runner steps `t3*`.
- **T4** (collection, libraries, link, logs): `TraktCollection` (library add, update with other file details, removal with keep
  off; debounced 10 s; file details; the sync's collection diff, never removing), `TraktExternalUrls` (`IExternalUrlProvider`,
  only while the stock plugin is not loaded), the per-library switches obeyed by sending, importing and scrobbling, detailed logs
  at Debug. On the 12.2 line a title whose file is gone stays in JellyfinMod's catalog as a placeholder, so the live check removes
  its fixture through Jellyfin's own delete and then the catalog entry. Runner steps `t4*`.
- **T5** (people surfaces): `/catalog/trakt` (`routes/TraktPage.tsx`, the section in personal form) from a *Trakt* item in the user
  menu for every signed-in person who is not an administrator (upstream `AppUserMenu.tsx`, its PHASE7 §3.2 row updated) and a TV
  button beside Ratings Display; the Home reconnect notice per person (`TraktReconnectNotice.tsx` reads `…/Me`); the accounts
  of deleted Jellyfin users are disconnected by the sync loop. Advanced's settings are
  obeyed (checked in `t2*`–`t5options`). Runner steps `t5*`.
- **T6** (Phase 13 plumbing removed): plugin `TraktPluginState`, `TraktExportService`, `TraktExportController` and their DTOs,
  `PluginConfiguration.TraktAutoExport`/`TraktImport`, capability `trakt.export`, `TraktActivityLog`'s export-judging methods;
  `TraktObservationListener` records only saves made inside `TraktImport.Saving()` (no reading of the stock plugin's tasks);
  `GET /JellyfinMod/Trakt/Items/{id}` and Health's `Trakt.Installed` answer whether the person has a Trakt account. Web: the
  Phase 13 types and constants, runners `trakt-export.mjs` and `trakt-export-matrix.mjs` (folded into `trakt-native.mjs`).
  Docs: PHASE13 marked superseded, API.md's Phase 13 block replaced, PLAN.md, the buttons guide. The plugin suite
  `PhaseSevenTraktIntegration` is rewritten for the native import and accounts. Kept on purpose: `TraktExportTestMinutes` (the
  test pace), the stand-in's acceptance of the stock client id, Phase 7's `q16-trakt.mjs` runner (it drives the stock plugin and
  is now obsolete; left for its owner to retire).
- **Gate 1** (2026-10-31, first look on beta, T1 build): states a, b and c screenshot in Chromium; the user's overnight message
  (D190) stood in for the approval. Screenshots in the workspace's `reviews/phase14/gate1/`.
- **Gate 2** (2026-11-01, both lines, against the stand-in): the live list `trakt-native.mjs` 118/118 on delta (12.2, items line)
  and 129/129 on charlie (12.0 baseline with Trakt 31, stubs line; one runner check fixed and re-run); the matrix
  `trakt-native-matrix.mjs` 108/108 in each of Chromium and Google Chrome on both lines (computer, phone 390 px, TV 1920 and 1280;
  dark and light; states a, b, c); plugin suites PhaseZeroSmoke, PhaseOneSmoke and PhaseSevenTraktIntegration on the Mac, both
  lines. Not run: the retention "watched on another device (Trakt)" read after a native import (code path unchanged: the Import
  reason), a real Trakt account (no app registered yet), the physical TVs. Screenshots in `reviews/phase14/gate2/`. Waiting for the
  user's re-check (gate 3), then the Codex review.
- **D193** (2026-11-01, both lines): the administrator's view of other people's Trakt is removed. Plugin: `GET` and `DELETE
  /JellyfinMod/Trakt/Accounts`, `TraktPersonDto` and `…/Me`'s `isAdmin`. Web: Settings › Trakt's *Other people on this server*
  (`PeopleList`, `PersonRow`, the per-person Disconnect and its confirmation, `.jfmod-peopleHead`, `.jfmod-people`), the
  administrator's Home sentence about others (`othersSentence`) and its Details button, the `TraktPerson` type and the Accounts
  query. Runners: `trakt-native.mjs` checks that oleksii's page and Home show nothing of papa while papa is connected or
  expired, and that `…/Accounts` is gone; `trakt-native-matrix.mjs` state (c) no longer connects a second person. Runner fix: a
  T2–T5 step run alone now gets `stockOff` first, not only the fixtures (a lone `t5people` timed out waiting for papa's
  reconnect, because JellyfinMod renews no sign-in while the stock plugin is loaded). Gate-1 screenshots in the workspace's
  `reviews/phase14/d193/`.
- **12.4 port and T7–T8** (2026-12-01, branches `feat/native-trakt`): the work above carried onto Jellyfin 12.4 (see the status
  note at the top). **T7, D298** (user, replacing D296's Keep button and Home switch-over notice): JellyfinMod **borrows** the
  sign-ins people had in the stock Trakt plugin by itself, from the very first start: `TraktAccounts.BorrowStockSignInsAsync`
  (run by the sync loop once per start, again in 10 minutes while Trakt does not answer) reads its `Trakt.xml`, and for each person
  with an entry and no account checks the tokens with one profile read (renewing once when Trakt refuses the access token) and
  saves them with `"app":"stock"`, so every renewal and call uses the stock plugin's own public app (`TRAKT_STOCK_CLIENT_ID`/`SECRET`,
  built in from the ignored `.env`; a token call's `trakt-api-key` names the same app as its body). Each person once
  (`<data>/jellyfinmod/trakt-borrowed.txt`), so a Disconnect is not undone at the next start; a sign-in Trakt no longer accepts
  becomes an account in `reconnect` (the existing "connect again" state and Home notice). `…/Me` says `borrowed`; Settings › Trakt
  says "Borrowed today from the Trakt plugin, so there was no code to enter." and the personal page "Borrowed from the Trakt plugin
  today". While the stock plugin is loaded JellyfinMod sends, renews and revokes
  nothing (refresh tokens are single-use), and uses the pair in `Trakt.xml` until it has renewed one itself (`"own"`). The notifications bar's System row is not hooked yet (that bar is not on `master`). **T8** the personal Trakt page
  (`/catalog/trakt`) redrawn in the design system like Ratings Display (`routes/TraktPage.tsx`, `routes/traktPage.scss`; approved
  mockups D297 in the workspace's `reviews/trakt-native/mockup-12.4/`).
  First-install check on charlie (12.4, Phase 14 not there before, stock Trakt 33 really running, the stand-in checking the stock
  secret), 2026-12-02: on the first start oleksii and vika (valid) were borrowed with no renewal; papa (access token run out) at the
  next start, after the stock plugin itself had renewed it; Disconnect of vika while the stock plugin ran revoked nothing and was not
  undone; the stock plugin's own task renewed oleksii's and papa's pairs, and after Turn Off and a restart JellyfinMod renewed
  oleksii's newest pair and synced, again after another restart; nata (refused) went to "connect again" only then. A wrong stock
  secret (2026-12-01) left a person unborrowed and unmarked.
  Real Trakt: the stock client id gets a device code; a real renew was not run (it needs a
  real stock-plugin sign-in, which it would rotate). Screenshots in the workspace's `reviews/phase14/first-install/`.
- **Reviews and merge** (2026-12-02/03): Fable (read-only) and Codex GPT-6.1 Sol at medium effort (the user's request) reviewed both
  branches; Opus high fixed 13 items (`p14.r1`: one per-person history gate and held titles so a watch reaches Trakt once, collection
  changes only for people with access, no write retried after a timeout or 504, the rewatch reset only in the import and removals,
  borrow and renewal safe against cancellation and exceptions, no Disconnect undone, Careful unwatched only after the first Sync Now and
  never for waiting titles, multi-episode files, options rechecked at the batch, the import stamp as a hash). Codex re-reviewed that
  delta once; Opus fixed its four items (`p14.r2`: counted holds, the Disconnect re-read before a borrow links, a 409 on a
  multi-episode stop, the runner check). Round 2 was not reviewed. **T10/T11** notifications: each person's own row ("Trakt sign-in
  borrowed", "Connect Trakt again", opening `#/catalog/trakt`) replaces the Home Trakt banner; administrators get "Trakt is paused: the
  Trakt plugin is on", "Restart Jellyfin to finish" and "Trakt refuses JellyfinMod's app" (user, 2026-12-03). The live list's
  1-in-7 failure was the restored environment's own watch (Peep Show S1E2) sent, correctly, at the first Sync Now after a restore; the
  check now looks only at the step's own titles. Live list 130/130 on charlie; matrices 108/108 in Chromium and Chrome (round 1).
- **Follow-ups** (2026-12-04, user: "build the follow-ups", then "run Fable and Codex review and merge"): built by Opus high
  (`p14.f1`): stale collection details repaired against Trakt's collection `metadata`; a waiting title schedules a sync only when the sync
  would send it, and a waiting row Trakt already has reads "already on Trakt"; instant marks go in requests of 100 instead of dropping
  marks over 100; the borrowed copy follows the stock plugin's renewals in `Trakt.xml`; a renewed token keeps its app for calls in flight;
  a sign-in left unused by a cancelled or failed connect is removed and revoked (never the stock plugin's own pair); every episode of a
  multi-episode file counts in the collection; a removed title's exclusion uses the libraries captured at removal. Reviewed by Fable and
  Codex GPT-6.1 Sol medium; Opus fixed their findings (`p14.f2`: only Trakt's own detail values, a lost HDR or 3D repaired with
  Trakt's own `collected_at` per episode, details cached per item, not-found adds not reposted, safer borrowed-copy saves and link
  cancels, held titles stay waiting, a sync scheduled when sending turns on); the f2 delta re-reviewed once by Codex, its one item fixed
  and not reviewed again. Live list 145/145 on charlie (new steps `t1unused`, `t2waiting`, `t4details`); `t4collection` and `t4details`
  again on the final commit. Not proven live: more than 100 marks, a stock-plugin renewal followed by the borrowed copy, a
  multi-episode file. Known limits: Trakt cannot clear an HDR value (resent at most once per start); the audio and channel lists come
  from Trakt's list as known, not confirmed from its docs. Web copy not made: an Activity line for "already on Trakt" and the waiting
  wording while "Send watches Trakt is missing" is off.
- **Watched takes priority** (user, 2026-12-07, plugin and web `fix/prod-safety-2`): a watch recorded on either side goes to the
  other and an unwatched state travels in neither direction. Removed: the import's "Mark unwatched here what Trakt has no play of"
  (`importUnwatched`: the option, its code path and its Advanced switch; the `TraktAccounts.ImportUnwatched` column stays, never
  read, because it is `NOT NULL` without a default). Placeholders: Trakt's watches mark them watched here, and one marked watched
  here (a cinema visit) is added to Trakt's history by the instant mark and by the sync's missing watches; a placeholder still
  sends no removal, scrobble, collection change or resume point. This is JellyfinMod's own client only: while the stock Trakt
  plugin is loaded, placeholders stay excluded from it. "Mark unwatched on Trakt" and "Remove Trakt plays of titles unwatched
  here" stay off by default. Runner: `t2marks` and `t3import` check the placeholder in both directions, `t3unwatched` that
  nothing is unmarked here, `t1shots` counts 12 Advanced settings. Live on charlie (12.4, stand-in, steps `stockOff t2marks
  t2offline t2waiting t3import t3unwatched t1restore`): 41 of 43. The two failures are the fixture, not the change: the fixture
  show's second file runs 6 s, under the import's 30-second rule, so its resume point is never set; "a paused title gets its
  resume point" passed only because 0 is within its tolerance, and the brought count and the Activity check could not pass.
  Runner follow-up: pick a fixture episode longer than a minute. Not run: `t1shots` (no web build deployed), `t4collection`.
  The first Sync Now sent the 22 placeholders already watched on charlie that the stand-in lacked.
- **Placeholders beside the stock plugin** (option A, user 2026-12-08, plugin and web `fix/prod-safety-2`): one sender per item.
  While the stock Trakt plugin is loaded it keeps every real item, and JellyfinMod syncs only its own placeholders, which the
  stock plugin never sees (`jellyfinmod://` in its excluded locations). On the person's sign-in borrowed from that plugin (D298,
  read-only: the `Trakt.xml` pair is used as it is and never renewed or revoked here; nothing is written to that plugin's
  settings except the exclusion): the import brings Trakt's watches to placeholders only (Trakt's time, never a resume point,
  never an unwatched mark), right after a placeholder pass makes items (`PlaceholderItems.MadeAt`, so an added show is marked
  at once) and on the "Sync with Trakt" task; the export adds placeholders watched here that Trakt lacks (only watches since the
  borrow, because Sync Now stays refused while the stock plugin is loaded); a placeholder marked watched here is one history add.
  No removal, scrobble or collection change goes out: `TraktClient` lets only the activity stamps, the watched lists and
  history adds through beside the stock plugin. A placeholder that becomes a real file already has its watch on Trakt, so the
  stock plugin's export finds it there. A person with no borrowed or own sign-in gets nothing. An access token that has run
  out is never renewed here: Trakt's 401 fails that sync (the person's Trakt page shows the error; no state change, no
  notification) and it is tried again after 15 minutes, doubling up to 6 hours, by which time the stock plugin has renewed the
  pair at its next call; a placeholder marked meanwhile waits for that sync. A real title's waiting row from before the stock
  plugin was on does not bring the placeholders' sync back (it is the stock plugin's).
  Runner step `stockPlaceholders` (stock plugin loaded, stand-in only): 11 of 11 on charlie. It covers the borrow while the
  stock plugin is loaded, adding Fawlty Towers through JellyfinMod (12 placeholders marked from the stand-in's plays with no Sync
  Now), the task bringing a later play, one history add for a placeholder marked watched here, nothing from JellyfinMod for a real
  movie (the stock plugin's own one add), 0 removals with both removal options on, and 0 token calls. `t2marks t2waiting t3import
  t3unwatched t1restore` again: 32 of 34, the same two fixture failures. `t1stock` now allows the placeholders' sync calls
  (not run).
  The administrators' notice "Trakt is paused" is no longer exact (placeholders sync); its copy is left for the user.
