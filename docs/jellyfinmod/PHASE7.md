# Phase 7 — setup, admin UI and UI delivery

**Review follow-ups:** [REVIEW-2026-09-23.md](REVIEW-2026-09-23.md) (three S4 takeover findings, fixed in
`ce49172`) and [REVIEW-2026-09-24.md](REVIEW-2026-09-24.md) (sixteen findings, worked 2026-09-24; see the
*Phase 7 remaining — handover* below for what is still open).

Planning draft, 2026-09-20. Read [PLAN.md](PLAN.md), [README.md](README.md) §1, §3, §7.1 and
§9.2, [UX.md](UX.md) §1, §2, §7.3, §12, §13 and §14, [PHASE1.md](PHASE1.md) §6–§7,
[PHASE4.md](PHASE4.md) (settings and secrets), [PHASE5.md](PHASE5.md) (path mappings and the
import probe), [PHASE6.md](PHASE6.md) (automation settings), [REVIEW.md](REVIEW.md) (the browser
acceptance runner) and [API.md](API.md) alongside this refinement. This document plans work; it
does not establish that Phases 4–6 have passed live acceptance, it writes no product code, and it
does not authorize any deployment. Every default below that is not quoted from an earlier accepted
decision or from the 2026-09-20 user decisions is **Proposed, not user-approved**.

The 2026-09-19 user decisions recorded in PHASE4, PHASE5 and PHASE6 apply unchanged: Transmission
is the only download client, secrets live in the plugin secret store and are write-only, every
import is a same-mount hardlink, automation and seed release are off until an administrator
enables them.

Phase 7 is where the product stops being "a fork you deploy by hand plus a plugin you configure
through a Dashboard page and raw API" and becomes "install the plugin and Jellyfin is the new
product; disable it and stock Jellyfin is still there, byte for byte". Nothing in it changes what
the catalog, acquisition, import, retention or automation do; it changes what the interface is,
how it is delivered, how it is configured and how it is switched on and off.

## Accepted user decisions — 2026-09-20 and 2026-09-21

These were decided by the user on 2026-09-20. They override any proposal below that disagrees.

1. **Full replacement, not a skin.** With the plugin enabled, the new interface replaces the
   original Jellyfin web experience completely at the normal `/web` address: its own shell,
   navigation, home, library browse, detail, search and settings. Every stock screen a user
   relies on is either reimplemented in the new interface or reachable through it, including the
   Jellyfin Dashboard and playback; nothing becomes unreachable. Disabling or uninstalling the
   plugin restores the original interface byte for byte. Already-reclaimed media stays reclaimed.
   The staged order is shell and navigation first, then home, browse, detail and search, then
   settings and admin, each stage accepted in a real browser on desktop, mobile and TV.
2. **Delivery route:** plugin-served UI combined with the plugin patching Jellyfin's
   `index.html` itself (options (b) + (c) in §4). Enabling the plugin makes the new interface the
   experience at `/web`; disabling or uninstalling restores stock exactly. The runtime capability
   switch inside the fork (option (a)) is the first staged step and the in-app "stock look when
   the plugin is off" behaviour. Swap in place is the preferred takeover mechanism; redirect is
   the fallback. The third-party File Transformation plugin is not an option.
3. **Distribution:** a custom Docker image, stock Jellyfin plus the plugin preinstalled, is the
   preferred shape; the versioned release archive with `JELLYFIN_WEB_DIR` or a volume is a
   secondary, documented shape.
4. **The `jellyfin-web` fork stays the source of the interface and keeps pulling upstream.**
   `master` tracks upstream Jellyfin Web, `jellyfin-mod` carries the mod, the fork builds the new
   interface, the plugin ships and serves that built bundle and patches `index.html`, and the
   image is stock Jellyfin plus that plugin. The plugin never contains a hand-maintained copy of
   the interface. Full replacement therefore means a separate build entry inside the fork, not
   rewriting upstream screens in place, with a minimal, enumerated patch surface, reuse of
   upstream modules, a documented upstream merge routine and a version/compatibility matrix.
5. **Retention keeps the media folder.** After a file is reclaimed, its folder and every
   sidecar (`.nfo`, subtitles, artwork, extras) stay on disk and empty folders are not tidied.
   This is current behaviour and is recorded as accepted; Phase 7 plans no change to it.
6. **Test hygiene.** Acceptance runs must not leave fixtures behind in the user's library or
   catalog: no leftover "JellyfinMod …" movies or shows. Every fixture is disposable, created
   only in the isolated writable test library, and removed at the end of the run, or explicitly
   listed for cleanup if a run aborts.

The four below answer open questions 1, 2, 4 and 7. They replace the proposed defaults where
they differ; the remaining open questions stay open and their proposed defaults stand.

7. **Takeover is on wherever the web root is writable** (open question 1; replaces default 1's
   "off until enabled"). Installing the plugin takes over `/web` automatically as soon as it
   can, in every shape, not only in the image. Three things follow and are requirements, not
   options: an explicit administrator setting still turns the takeover **off**, and the failsafe
   and restore paths of §4.4 and §4.6 are unchanged; the automatic takeover is **visible** —
   the plugin logs it at every patch and Health and the settings Interface section report that
   it happened and why, so an administrator who did not ask for it can see why `/web` changed;
   and a read-only web root still degrades to plugin-path serving with the blocker (default 4),
   never to a failure or a forced remount.
8. **The isolated compose keeps its bind mount and makes it read-write** (open question 2;
   replaces the §4.8 proposal of removing it). The mount stays so `jellyfin-sync --local --test`
   keeps working; only `ro` becomes `rw`. **This deliberately differs from the shipped Docker
   image**, where there is no bind mount and the container's own stock web directory is the
   takeover target. The two shapes are therefore not interchangeable evidence: S5 and S11 must
   verify the **image** path as well as the bind-mounted one, and a takeover result on the
   isolated instance alone never stands for the image.
9. **The look is server-wide only** (open question 4; confirms default 16). There is no per-user
   "classic Jellyfin" preference in Phase 7, and none is built speculatively.
10. **The stock-for-now list is accepted as planned** (open question 7; confirms default 9).
    Music, live TV, books, photos, playlists and collections stay upstream screens inside the
    mod shell for Phase 7. They are reachable and fully functional there; moving any of them to
    Reimplement is a later phase decision, and none of them blocks the takeover being on by
    default.

**Accepted 2026-09-21.**

11. **The Docker image preconfigures the self-hosted repository** (§S5.1; settles what was
    proposed there). A manual install still registers nothing, and the README documents the one
    step for that case. The preconfiguration has to be honest and reversible, which means all of
    the following, and they are requirements rather than preferences:
    - It appears in Manage Repositories like any other, clearly named, and removing it leaves
      the plugin working. Only the details panel and the update path depend on it; the catalog,
      acquisition, import, retention and the interface do not.
    - The image's documentation says it points at **the server's own address**, so no external
      service is contacted. That is the reason it is defensible to ship it already registered.
    - It is **image configuration, not plugin behaviour**: the plugin never writes the
      repository list at runtime, on any install, however convenient that would be.
    - If a JellyfinMod repository is already registered — the operator added it by hand first —
      the image does not add a second one.

12. **The modern React grid stays patched; it is not forked into the mod** (§S6, Stage B browse).
    Unlike Home, search and detail, the mod's browse changes live *inside* upstream components
    rather than behind a route, so owning them would mean mirroring `hooks/useLibrary.tsx`,
    `ItemsView.tsx`, `LibraryToolbar.tsx`, `PlayAllButton.tsx`, `ShuffleButton.tsx`,
    `filter/FilterButton.tsx` and `components/filterdialog/` — roughly 600 lines to hand-merge
    forever. That is the cost §3.1 weighed when it chose boot option (1), and it applies here
    unchanged: a small additive patch that shows up in a diff beats a large silent fork.
    Ownership is not the goal; a different experience is, and the patched grid already delivers
    it. So these files are **enumerated in §3.2 with `permanent` lifetime** rather than a
    Stage-B one, and Stage B browse is complete without them.

    **What would reopen this:** Phase 12 work — the quality ladder, preferred sources,
    version ticks on cards — needing a grid upstream cannot host. Not a tidiness argument.

**Accepted 2026-09-24.**

13. **The TV layout browses Movies and TV on the modern React grid** (work queue item 2, the TV and
    D-pad shell). The two alternatives were keeping upstream's legacy `movies.js` / `tvshows.js`
    patched for the TV alone, or owning them — about 1 500 copied upstream lines, because their tab
    dispatch also pulls in `moviesrecommended.js` and `tvrecommended.js`. The user chose the modern
    grid for the long term, for three reasons:
    - **one grid instead of two**, so every future grid feature — per-media retention controls, the
      Phase 12 quality ladder, version ticks on cards, device presets — is built once;
    - **D-pad handling for MUI pop-ups is needed anyway** — Back closes the open menu instead of
      leaving the page — for the settings area, the wizard and the per-media controls, so building
      it for the grid is not extra work;
    - **it invests where upstream's React side lives**, rather than in the legacy controllers
      upstream is moving away from.

    How it is built: the mod router sends `movies` and `tv` to `routes/LibraryGridPage.tsx` in the
    legacy layouts (the TV, and upstream's `desktop-legacy` / `mobile-legacy`), which is upstream's
    `LibraryPage` with `LibraryToolbar` moved inside the page under the legacy header; no upstream
    route table is edited. MUI pop-ups get Back and D-pad from `shell/dpadModals.ts`, a mechanism
    installed once for every MUI pop-up the mod shows on a TV. Focus placement, restore after Back
    and rescue from disabled controls come from `hooks/useTvGridFocus.ts`. The legacy grid
    controllers and the filter dialog's File group are handed back (§3.2).

## Outcome and boundaries

An operator runs the JellyfinMod image, or installs the plugin into a stock server. Every browser
and web-based TV client that opens `/web` gets the JellyfinMod interface: its own shell, home,
Movies and TV browse, search, detail pages and settings, with playback, other library types,
user preferences, Quick Connect and the Jellyfin Dashboard reached through it as the upstream
modules they are. On the first administrator sign-in a wizard walks through TMDB, the download
client, indexers (typed by hand or synced from Prowlarr), a quality profile and switching
acquisition on, each step gated by a real connection test. Every setting the product has lives in
one administrator-only settings area, with secrets that are written but never read back. Turning
the plugin off or removing it returns the byte-identical stock page and a plain Jellyfin keeps
working on the same data. The fork keeps merging upstream, and a Jellyfin release upgrade has a
checklist rather than a rewrite.

- Phase 7 owns: the mod bundle entry inside the fork and its shell, navigation and routing; the
  mod-owned home, browse, detail and search screens (built from the Phase 1–6 components);
  packaging and serving the built bundle from the plugin; the `index.html` takeover engine with
  its pristine copy, markers, checksums, reconcile-at-startup, failsafe and restore; the image
  and archive shapes; the upstream maintainability contract; the settings contract that unifies
  XML-held and SQLite-held settings behind typed endpoints; the settings area and wizard; native
  Prowlarr support.
- Phase 7 reuses and does not rewrite: the Phase 4 settings resources, secret store, readiness
  blockers and Test endpoints; the Phase 5 path-mapping probe and `TestImportPath`; the Phase 6
  automation settings and status; Health `capabilities` and the web's existing gating; every
  Phase 1–6 web component (`EntryCards`, `FileFilterGroup`, `CatalogSearchResults`,
  `HomeMergedRow`, `HomeHero`, `NativeEntryDetails`, `ReleasePickerDialog`, `QueuePage`,
  `VersionRows`, `RetentionStatus`); upstream playback, authentication, API client, routing,
  input and layout modules.
- Phase 7 does not change any catalog, acquisition, import, retention or automation behaviour.
  A value saved through the new settings area has exactly the effect it has today when saved
  through the Dashboard page. Retention's folder and sidecar behaviour is unchanged (decision 5).
- The takeover writes exactly two files into the web root (`index.html` and a stock copy beside
  it), never a bundle file; it never edits any other host file, never changes host configuration
  and never fails plugin startup. Every write is atomic and every restore is verified by checksum.
- Nothing upstream is removed from the fork's stock entry (UX Principle 0). The mod entry is a
  second application built from the same tree; upstream screens it does not own are imported,
  not copied.
- All development, deployment and E2E use `jellyfinmod-test` on `<isolated-test-port>` with state
  under `<isolated-state-dir>`, the disposable Transmission, the Torznab boundary server and a new
  Prowlarr boundary server. Production `jellyfin` on `<production-port>`, its web root, its media
  mounts and its Transmission are never contacted or changed. Nothing in this phase starts before
  the entry gates below.

## Accepted decisions carried into this phase

- Additive only; preserve upstream CSS; three layout modes; degrade when the plugin is absent;
  never blank a grid on refetch (PLAN non-negotiables). They now apply to the mod entry's own
  screens as design rules, and to the stock entry unchanged.
- Settings and destructive actions are admin-only, enforced by the server (Phase 1). Search,
  grab and profile changes are admin-only (Phase 4 A1). Queue visibility defaults to
  administrators (Phase 5 default 1).
- Secrets are references into the `0600` secret store; no DTO, log, history event or diagnostic
  returns a value (PHASE4 user decision 3).
- Retention reclaims the media file only: the folder, `.nfo`, subtitles, artwork and extras stay,
  empty folders are not removed, catalog entry and history stay (decision 5 above; PHASE3
  sidecar and T18 evidence).
- The web bundle uses only API surface present in the pinned 10.11 server (README §7.1).
- Never port GPL-3.0 Sonarr/Radarr/Prowlarr code; behaviour may inform tests, source may not.

## Acceptance conventions for this phase

- Real E2E through the running isolated server and a real browser; plugin suites through a real
  Kestrel host with authentication, serialization, migrations and SQLite; boundary servers over
  real HTTP for TMDB, Torznab, Transmission and Prowlarr. No unit tests, no mocked clients. Type
  checks, lint, stylelint and builds are supporting evidence only.
- Browser matrices cover desktop, mobile at 390 px, TV 1920×1080 and TV 1280×720 with
  `localStorage.setItem('layout','tv')`, driven by arrow keys, Enter and Back; physical webOS
  evidence is reported separately (PLAN definition of done 4 and 6).
- Sign in as `oleksii` with an empty password; an ordinary user and anonymous requests for
  every authorization check.
- **Hygiene (decision 6).** Every fixture the runner or a checklist creates carries the
  `JellyfinMod` prefix, is created only in the isolated writable test library and the isolated
  catalog, and is removed at the end of the run; the runner already removes what it confirmed it
  created, and Phase 7 extends that to entries, indexers, sources, profiles, clients and web-root
  state. An aborted run prints a cleanup list (entry ids, native item paths, torrent hashes,
  files written to the web root) and the checklist's last step is to work through it. A final
  check in every run asserts that no `JellyfinMod`-prefixed title remains in any library or in
  `GET /Entries`, and that `<web-root>` holds only the two files the engine owns or none.
- Evidence records plugin revision and bundle id from Health, image tag, host version, the merged
  master SHA and which host services the suites simulated; no LAN address or host path.

## What exists today

Recorded from the source on plugin `master` (`7299b07`) and web `jellyfin-mod` (`2d380e424c`)
on 2026-09-20, so the tasks below say accurately what is new.

| Area | Exists | Gap Phase 7 closes |
| --- | --- | --- |
| Web app shape | One webpack entry `main.jellyfin` (`src/index.jsx`) plus theme entries; `RootAppRouter` composes modern-or-legacy user routes (chosen by `layoutManager.modern`; TV uses legacy), dashboard routes and wizard routes under a hash router; `details`, `video`, `list`, `lyrics`, `queue`, login and server selection are legacy views in every layout. | No second entry; the mod is a set of additive mounts inside stock screens (nine upstream files). |
| Mod web features | `features/jellyfinmod/**`: entry cards and marks, File filter group, two-zone search, native detail augmentation, merged Home rows, hero and top-bar restyle, release picker, queue page, version rows, retention status; capability gating with `retry: false`. | No mod-owned shell, navigation, home, browse, detail or search pages; the hero and top bar mount whenever the fork runs, plugin or not. |
| Settings API | `GET/POST/PATCH/DELETE /JellyfinMod/Settings/{Indexers,DownloadClients,QualityProfiles}`, `POST …/Indexers/{id}/Test`, `POST …/DownloadClients/{id}/Test`, `GET/PATCH /Settings/Acquisition` (with `ready`, `blockers`, `holdSeconds`, `seedProtectionMatchesClient`), `GET/PATCH /Settings/Import`, `GET/PUT …/DownloadClients/{id}/PathMappings`, `POST …/TestImportPath`, `GET/PATCH /Settings/Automation`, `GET /Automation/{Status,Decisions,Targets}`, `POST /Automation/Run`. All `RequiresElevation`, revisioned, unknown fields rejected. | No overview endpoint; no typed endpoint for discovery (TMDB) or retention; no Prowlarr; no setup state. |
| Secrets | `AcquisitionSecretStore`: one plugin-owned JSON file, mode `0600`, atomic replace; rows hold `sec_…` references; DTOs report `apiKeyConfigured` / `passwordConfigured`; `SecretChangeRequest` actions `unchanged` / `replace` / `clear`. `Plugin.UpdateConfiguration` moves the TMDB token, TMDB key and the seed-protection Transmission password out of XML into the same store. | Nothing; Phase 7 adds one secret (the Prowlarr API key). |
| Where settings live | Acquisition, import and automation settings in the SQLite `AcquisitionSettings` row with per-area revisions. Discovery (TMDB), retention (mode, days, selected user, favourites) and the **seed-protection** Transmission RPC URL/username/password in XML `PluginConfiguration`, edited through the host's plugin-configuration API by `configPage.html`. | Two Transmission connections (seed protection in XML, acquisition client in SQLite) that can disagree; `seedProtectionMatchesClient` only reports it. |
| Admin UI | `configPage.html` (Dashboard → Plugins → JellyfinMod): Discovery, Retention (+ Seed protection), Library reconciliation, Manual acquisition (defaults, Torznab indexers, download client, path mappings, quality profiles), Import and seeding, Automation (+ recent decisions). Not browser-verified for Phases 4–6. | No settings inside the JellyfinMod interface; no wizard; no readiness overview. |
| Health | `GET /JellyfinMod/Health` returns `Name`, `Version`, `Ok` and `Capabilities` (`browse.dueWithinDays` … `automation`, `versions`). | No `revision`, no bundle or takeover state (X4's `revision`/`lastMigration` still open). |
| Bundle | `dist/` ≈ 60 MB with source maps, ≈ 2 300 top-level files; `output.publicPath: ''`; entry files are `[name].bundle.js` with a query-string hash, chunks `[name].[contenthash].chunk.js`; `runtimeChunk: 'single'`; `HashRouter`; `serviceworker.js` registered by relative URL; `fetchLocal('config.json')` resolves against the document URL. | Served only by bind-mounting `dist/` over the container's web directory (`jellyfin-sync`); nothing in the plugin package. |
| Deploy tooling | `jellyfin-sync` with `--test` / `--plugin` targeting (X3 partially landed); the isolated compose bind-mounts the fork's `dist/` over the web directory read-only and has exactly one writable bind mount (PHASE5 I1 evidence). | The web directory must become writable, or unnecessary, for the takeover. |
| Browser acceptance | `scripts/jellyfinmod-e2e/browser-review.mjs` (Playwright over CDP, 19 checks in ≈ 75 s, quick mode in ≈ 35 s, per-step timings, fixture cleanup) against the isolated instance. | New steps for the shell, mod screens, takeover, failsafe, restore, settings, wizard and Prowlarr; the hygiene assertion. |

## 1. Architecture

```
jellyfin-web fork                      plugin (JellyfinMod)                 host
  master  = upstream + prod fixes        jellyfinmod-web.zip  ───extract──▶  <plugin-data>/web/<bundleId>/
  jellyfin-mod = master + mod            JellyfinMod.dll                      │ served at
     │ npm run build                     ├ /web-mod/<bundleId>/ ◀─────┘
     ├ dist/index.html      (stock entry, unchanged screens)      ├ takeover engine ──▶ <web-root>/index.html (patched)
     ├ dist/jellyfinmod.html (mod entry: shell + mod screens      │                      <web-root>/index.jellyfinmod-stock.html
     │                        + upstream screens imported)        └ pristine copy ──▶ <plugin-data>/web-root/
     └ dist/jellyfinmod-web.json (bundleId, webCommit, ranges)
docker image = jellyfin/jellyfin:<pinned> + plugin folder + entrypoint that installs it
```

The fork is the only place interface code lives. One build produces both entries and their
shared chunks; the plugin zip is `dist/` without source maps; the plugin serves it and renders
`/web/index.html` from `jellyfinmod.html`. Stock is whatever the host ships; the plugin only ever
rewrites one file of it and keeps its original.

## 2. Full replacement: screens, stages and what "stock" means

### 2.1 The mod entry shadows what it owns and imports the rest

`src/jellyfinmod.jsx` is a second webpack entry. It runs the same boot as `src/index.jsx` (server
connections, `playbackManager`, plugins, themes, `layoutManager`, `inputManager`, `autoFocuser`,
`globalize`, the service worker; see §3.1 for how the boot is shared) and mounts
`ModAppRouter` instead of `RootAppRouter`. `ModAppRouter` is a hash router whose route table is:

1. the mod routes, listed first so they shadow upstream paths of the same name: `home`, `movies`,
   `tv`, `search`, `details`, `catalog/queue`, `catalog/settings`, `catalog/settings/setup`;
2. upstream's route tables imported unchanged, `MODERN_APP_ROUTES` or `LEGACY_APP_ROUTES` by
   `layoutManager.modern`, then `DASHBOARD_APP_ROUTES` and `WIZARD_APP_ROUTES`, so every other
   stock path (music, live TV, books, photos, playlists, collections, user preferences, Quick
   Connect, login, the video player, the Dashboard, the server wizard) resolves to the upstream
   screen rendered inside the mod shell.

`details` is shadowed by a dispatcher: it reads the item type first and renders the mod detail
page for movies, series, seasons and episodes (and for file-less entries), and mounts the upstream
`itemDetails` view unchanged for everything else (albums, artists, people, books, photos, live TV).
The mod shell provides the top bar, navigation, user menu and page chrome for every route,
including the imported ones; the imported legacy views keep their own `.skinHeader` hidden by the
same mechanism the modern layout uses today, and the Dashboard keeps its own left navigation.

### 2.2 Screen inventory

Per stock screen: **Reimplement** (mod-owned page in `features/jellyfinmod/`), **Embed** (the
upstream module imported and rendered inside the mod shell, reachable from mod navigation),
**Stock for now** (the upstream screen, reached through the shell, with no mod work in Phase 7).
Nothing is unreachable at any stage.

| Stock screen | Route(s) | Phase 7 | Stage | Notes |
| --- | --- | --- | --- | --- |
| Select server, add server, login, forgot password, Quick Connect sign-in | `selectserver`, `addserver`, `login`, `forgotpassword*`, `quickconnect` | Embed | A | Upstream session views under the mod shell's minimal (logo-only) chrome; authentication code untouched |
| Home | `home` | Reimplement | B | Hero, merged Continue Watching, merged Recently Added, the user's remaining Home sections rendered with upstream `homesections` builders (Embed inside the page), Home settings honoured |
| Movies library (grid, suggestions, trailers, favourites, collections, genres) | `movies` | Reimplement grid; Embed the other tabs | B | The grid is `EntryCards` + upstream filter dialog with the File group; Suggestions, Trailers, Favorites, Collections, Genres tabs render the upstream tab controllers inside the mod page shell |
| TV library (shows, suggestions, upcoming, genres, episodes) | `tv` | Reimplement shows grid; Embed the other tabs | B | As Movies |
| Search | `search` | Reimplement | B | Two zones: upstream `SearchResults` sections imported, plus Add from TMDB (existing `CatalogSearchResults`) |
| Movie / series / season / episode detail | `details` | Reimplement | B | Mod detail page with native playback actions from upstream `itemContextMenu` and `playbackManager`; file-less entries; History, retention, versions, Search releases, Keep, Remove |
| Album, artist, person, book, photo, live TV item detail | `details` | Embed | A | Dispatcher falls through to the upstream `itemDetails` view |
| Video player, OSD, subtitles, chapters, SyncPlay | `video` | Embed | A | Upstream `videoosd` and `htmlVideoPlayer`; full-screen, shell hidden as today |
| Music (albums, artists, playlists, songs, genres), music player bar, queue, lyrics | `music`, `musicvideos`, `queue`, `lyrics` | Stock for now | A | Upstream views under the mod shell; out of scope for the catalog |
| Live TV (guide, channels, recordings, schedule, series timers) | `livetv` | Stock for now | A | Upstream views under the mod shell |
| Books, photos and home videos, playlists, collections, mixed folders, generic list | `books`, `homevideos`, `playlists`, `boxsets`, `mixed`, `list` | Stock for now | A | Upstream views under the mod shell; `list` also serves genre and person drill-downs |
| Download queue | `catalog/queue` | Reimplement (exists) | A | Existing `QueuePage`, mounted in the mod shell |
| User: profile, display, home screen, playback, subtitles, controls, Quick Connect | `userprofile`, `mypreferences*`, `quickconnect` | Embed | C | Upstream user settings pages, reached from the mod user menu under a *Jellyfin preferences* heading |
| Metadata manager | `edititemmetadata` (legacy) | Embed | A | Upstream view, reached from the user menu as today |
| Jellyfin Dashboard (general, users, libraries, playback, networking, keys, logs, plugins, tasks, devices, activity, live TV, branding, backups) | `dashboard/**` | Embed | A | Upstream `DASHBOARD_APP_ROUTES` inside the mod shell, with its own left navigation; the JellyfinMod plugin page stays reachable there |
| Server first-run wizard | `wizard*` | Embed | A | Upstream `WIZARD_APP_ROUTES`; a fresh server still sets itself up |
| JellyfinMod settings and setup | `catalog/settings`, `catalog/settings/setup` | Reimplement (new) | C | §5 and §7 |
| Top bar, drawer / library navigation, user menu, theme, back handling | (shell) | Reimplement | A | Own shell; library links from `useUserViews` and `appRouter.getRouteUrl(view)` as upstream does, so every library type keeps a destination |

"Stock for now" screens keep every upstream behaviour because they are the upstream code; they
only gain the mod shell around them. Moving one of them to Reimplement is a later phase decision,
not a Phase 7 task.

### 2.3 Stages and their acceptance

Each stage is accepted in the built browser against the isolated instance on desktop, mobile,
TV 1920×1080 and TV 1280×720 by D-pad, signed in as `oleksii`, with an ordinary user for
authorization, and with physical webOS evidence reported separately.

**Stage A — shell and navigation (S2).** The mod entry builds and runs; the shell, library
navigation, user menu, theme and Back work; every route in the inventory resolves and every
Embed and Stock-for-now screen is reachable and functional inside the shell; the mod-owned
screens are, for this stage, the existing `catalog/queue` and a placeholder-free pass-through for
`home`, `movies`, `tv`, `search` and `details` to the upstream screens (so Stage A alone is a
complete, usable interface). Acceptance: sign in, browse each library type, play a movie and an
episode to the end and back, open the Dashboard and save a setting there, run the server wizard on
a scratch config, use Quick Connect, change a user preference, sign out, from every layout; with
the plugin transport blocked the shell still renders and every stock screen still works.

**Stage B — home, browse, detail, search (S6).** The mod-owned pages replace the pass-throughs.
Acceptance per page mirrors the Phase 1–6 acceptances they absorb (W2–W7, A7, I8, M8, T14, T19):
file-less entries sorted among owned ones with correct paging, the File and Due filters composed
with stock groups, two-zone search with optimistic add and Undo rules, the detail page with native
Play, resume, mark played, favourite, versions, History, retention, Search releases, Keep and
Remove, the hero and merged rows honouring Home settings, grids never blanking, focus never
leaving the focused container on TV. The stock entry's additive mounts for a screen are removed
only after its mod page passes (§3.2).

**Stage C — settings and admin (S7–S10).** The settings area, the wizard, Prowlarr and the
embedded upstream user preferences and Dashboard under the mod user menu. Acceptance per §5–§7.

**What disabled must look like, at every stage.** The host's byte-identical stock `index.html`
at `/web`; stock Jellyfin on the same data. Entries, history, evaluations, grabs, imports, secrets
and the pristine copy stay in `<plugin-data>`. No scheduled task runs, so retention, import, seed
release and automation stop. Already-reclaimed files stay reclaimed: their folders and sidecars
remain on disk (decision 5) and the stock library no longer lists the titles, which is stock
behaviour. Torrents the plugin added stay in Transmission untouched; downloads that complete
while the plugin is off are imported when it comes back through the Phase 5 recovery path.
Re-enabling never re-runs setup.

## 3. Upstream maintainability

### 3.1 A separate entry, one build, one bundle for the plugin

- `webpack.common.js` gains one entry, `'main.jellyfinmod': './jellyfinmod.jsx'`, and one more
  `HtmlWebpackPlugin` instance producing `jellyfinmod.html` from the same template with
  `chunks: ['main.jellyfinmod', 'serviceworker']`. Shared vendor chunks are emitted once; the
  stock entry's output is byte-for-byte what it is today apart from the shared chunk names the
  split-chunks plugin already assigns.
- `output.publicPath` becomes `'auto'` so chunk and `strings/` loading is relative to the
  runtime script's own URL, which is what lets the same files be served from `/web/` (archive
  shape, stock entry) and from the plugin path (swap in place). The stock entry is unaffected in
  behaviour because its scripts and document share a directory in every shape.
- The build writes `dist/jellyfinmod-web.json`: `bundleId` (12 hex characters of a hash over the
  file list and contents without source maps), `webCommit`, `upstreamMergeBase` (the upstream
  commit `master` last merged), `builtAt`, `expectsCapabilities` (Health capability names the
  bundle uses) and `supportedServer` (`min`, `maxExclusive`, from §3.5). `jellyfinmod.html`
  carries `<meta name="jellyfinmod-web" content="<bundleId>">` at build time.
- **Boot sharing.** `src/index.jsx` performs upstream's start-up sequence. Two options; the
  proposed one is the first. (1) `src/jellyfinmod.jsx` imports the same upstream modules and
  repeats the sequence, so no upstream file is edited and the merge routine diffs `index.jsx`
  against the mod entry's boot section on every upstream merge (a listed checklist item).
  (2) Factor `index.jsx` into `boot.ts` + `index.jsx` and import `boot.ts` from both entries,
  one upstream edit that conflicts on every upstream touch of the boot. S1 decides after
  measuring how much of `index.jsx` is boot versus render.
- **How the plugin consumes it.** `npm run build:production` builds both entries;
  `jellyfin-sync --test --plugin-web` (and the release pipeline) zips `dist/` without `.map`
  files into `jellyfinmod-web.zip` beside `JellyfinMod.dll` in the plugin package; the plugin
  extracts and serves it (§4.3) and renders `/web/index.html` from `jellyfinmod.html`. The
  stock `index.html` in `dist/` is used only by the archive shape and by development.

### 3.2 The patch surface, enumerated

Every edit to an upstream file is listed here; a Jellyfin release upgrade walks this table. Rows
struck through have been handed back and are kept for one release as a record of what came out;
`git diff <fork point> -- <file>` is empty for each (`master` carries the mod, so the check compares with `upstream/master`). The target state is the permanent rows only.

**Checked by the build (2026-09-24, REVIEW-2026-09-24 P7-R1).** `scripts/jellyfinmod-build/patchSurface.js` runs
in every webpack build and on its own (`node scripts/jellyfinmod-build/patchSurface.js`): the upstream files that
differ from the fork point with `upstream/master` — everything outside `src/apps/modern/features/jellyfinmod/`, `docs/`,
`scripts/jellyfinmod-*`, `src/jellyfinmod.jsx` and the fork's own `CLAUDE.md` and `jellyfin-sync` files — must be
exactly the non-struck rows below, and every struck row must have no change left. A production build fails, and a
development server warns, naming each file. Each row names every file in full so the check can read it; the
change to a file and the change to its row go in the same commit.

| Upstream file | Why | What breaks if upstream changes it | Lifetime |
| --- | --- | --- | --- |
| `webpack.common.js` | second entry, second `HtmlWebpackPlugin`, `publicPath: 'auto'`, the `jellyfinmod-web.json` emit, the boot guard, the patch-surface check, the startup page in the mod's document (ip.35, `scripts/jellyfinmod-build/startPage.js`), the `modStart` cache group (the mod's start libraries as one file, ip.31), the oldest browser the code is written for (`BROWSERSLIST` and TypeScript's `target`: Chrome 79 and iOS 14, ip.33), a `?raw` rule that imports the picker's media-mark SVGs as source text, and the `config.json` copy writing `tvServers` from `JELLYFIN_WEB_TV_SERVERS` for the TV server list (2026-12-12) | build fails loudly; re-apply the additions | permanent |
| `.escheckrc` | `ecmaVersion` `es10`, as the code is written since ip.33 | the check of the built code fails on the newer syntax | permanent (added 2026-12-26) |
| ~~`package.json`~~ | `build:mod`-related scripts and the e2e runner reference | — | **never needed (corrected 2026-09-24, P7-R1).** The e2e runner is its own package under `scripts/jellyfinmod-e2e/`; `git diff master` is empty |
| ~~`src/apps/legacy/controllers/hometab.js`~~ | mounts hero and top bar (W7) | — | **removed (P7 TV shell).** The mod router owns `home` in every layout, and the mod Home tab applies the TV header's transparent bar itself; `git diff master` is empty |
| `src/components/homesections/homesections.js` | ~~merged rows (W6)~~ **one exported keyword**: `getAllSectionsToShow` (P7.S6) | the mod Home cannot read the user's section choices and would have to copy the selection rule, which would then drift | permanent, and deliberately small |
| ~~`src/apps/legacy/controllers/movies/movies.js`, `src/apps/legacy/controllers/shows/tvshows.js`~~ | combined browse and File filter (W2, W3, W8) | — | **removed (P7 TV shell, decision 13).** The mod router serves `movies` and `tv` in every legacy layout from the modern grid, so nothing in the mod entry reaches these controllers; `git diff master` is empty on both, and the `integration/legacyLibrary` shim that served them is deleted |
| ~~`src/apps/legacy/routes/search.tsx`~~ | Add from TMDB section (W4) | — | **removed (P7.S6).** The mod router owns `search`; `git diff master` is empty |
| `src/apps/legacy/controllers/playback/video/index.html` | the on-screen controls' template redrawn with the approved mockup's markup; every class the controller reads stays on it as a hook (redesign dsF) | the player shows upstream's controls | **permanent while the redesign holds** |
| `src/apps/legacy/controllers/playback/video/index.js` | one call to `paintPlayer(view)`, which sets the mockup's root classes and icons on the template; playback, tracks and keys are untouched (redesign dsF); `showComingUpNextIfNeeded` returns early while `creditsUpNext` (IDB3) says the credits bring the next item through the mod's countdown; the Audio and Subtitles lists' handlers return when the list answers `null` (dismissed with no track selected, TVR13) before they read an index; the Subtitle Appearance panel opened from the Subtitles menu's More Options starts on that menu's profile and goes back to it (`jfmodStyleReturn` / `jfmodStyleOpen` on `.btnSubtitles`, ss.6; upstream's Secondary Subtitles row and sheet stay for the stock entry); `getOpenedDialog` also sees the mod's design dialogs (pr.7); leaving the player while it buffers hides the spinner (ip.8) | the player's markup has no root classes or icons; Up Next opens 30–40 s before the end; a dismissed Audio list with no current track is an unhandled rejection or sends `NaN` to the player; the controls hide under an open Audio or Subtitles list and leave it alone on screen; the spinner stays on every later page | **permanent while the redesign holds** |
| `src/components/upnextdialog/upnextdialog.js` | `getHtml` draws the mockup's `.upnext`, keeping the same hook classes, and sets the next item's still (redesign dsF) | Up Next shows upstream's dialog | **permanent while the redesign holds** |
| `src/apps/legacy/features/playback/utils/mediaSegmentManager.ts` | Skip goes through `countDownToSkip` first (IDB3), the segments go to `noteSegments` with the playback number `resetAutoSkip` returns on start (a late response for an earlier item is dropped), and `resetAutoSkip` on stop; a segment that playback has left, or gone back in, can be entered again (pr.10) | Skip seeks at once, as upstream | **permanent while auto-skip holds** |
| `src/apps/legacy/features/playback/utils/mediaSegmentSettings.ts` | Intro, Recap (pr.8, user 2026-12-16) and Outro default to Skip instead of Ask to Skip (IDB3, user 2026-12-04); the choices are kept under the mod's own key, `jfmodSegmentAction`, so the stock interface's saved defaults at the same address do not count (ip.36) | upstream's Ask to Skip default | **permanent while auto-skip holds** |
| `src/apps/legacy/features/playback/utils/mediaSegments.ts`, `src/components/playback/skipsegment.ts` | `isPastSegment`, and a segment just skipped with Ask to Skip's button is not offered again until playback is past it: a TV reports the place it left once more after the seek (ip.36) | the button comes back for a second after it was pressed | permanent while a TV reports so (added 2026-12-27) |
| `src/hooks/useElementSize.ts` | on the TV the size comes from the observer alone, in the same frame (ip.36) | each row of a page lays the whole page out once more, about 0.2 s after playback on the G2 | permanent (added 2026-12-27) |
| `src/strings/en-us.json` | four strings of the auto-skip countdown: `MediaSegmentSkipping`, `MediaSegmentCountdownLabel`, `MediaSegmentCredits` (IDB3), `MediaSegmentPreviouslyOn` (idb.r1); `PreviousEpisode` for the phone's More (pc.1); `Appearance`, `Color`, `Dual`, `DualSubtitles`, `MoreOptions` of the Subtitles menu (ss.6) | missing strings show their keys | **permanent while auto-skip holds** |
| `src/strings/de.json`, `src/strings/uk.json` | the Subtitles menu's five strings in German and Ukrainian, last in each file (ss.6) | the menu shows them in English | permanent while the Subtitles menu holds (added 2026-12-18) |
| `src/apps/legacy/controllers/itemDetails/index.js` | one flag: `reloadFromItem(…, keepArtwork)`, passed `true` by `refreshSelectedVersion`, skips only `renderImage`, `renderLogo`, `renderHeaderBackdrop` and `renderBackdrop`, so choosing a file in the Video list does not redraw the cover (P7.FU6, D138). The redesign adds a dispatch adapter for its painted action pill and `renderOverview` selecting `p.overview`, because the painted page has its own `div.overview` inside the view. ds.t22 (Astra A6): `getPromise` reads the item through the mod's `sharedItemRead`, so the mod's title page and this controller share the one in-flight request for the same server, user and item. ip.4 (Instant pages): a `ds-title-userdata` listener beside the dispatch adapter sets `currentItem.UserData` and calls `reloadPlayButtons` and `reloadUserDataButtons`, as upstream's own `onUserDataChanged` does while shown, for a page kept in the view cache and shown again after the player; it takes `{ itemId, userData }` and ignores another item's, so a version chosen in the Video list keeps its own progress (Codex Astra review of the web, P2 4). ip.15 (One read each): `renderChildren` takes a series' seasons from the mod's `sharedSeasons` (the title page's own read, asked with both sets of fields; upstream's `getSeasons` when the server's api is not known), and `renderSeriesSchedule` hides the Upcoming section without reading programs when `mayHaveLivePrograms` says the user's views have no Live TV. ds.t29: a `ds-title-follow` listener takes the item of the episode an episode's page moved to along its row (`currentItem`, then `reloadFromItem` with the artwork kept), and `renderChildren` passes over a page without `#listChildrenCollapsible`, which a season's page with its own episode row takes away. ip.30: on a title page the mod draws, the rows under its head (Next Up, scenes, extras, collections, More Like This, further parts, the guest cast and, but for a movie, the cast) are built once that page stands (`afterTitle`), a series' season cards not at all (its episode row has the list), and the hidden overview is not measured; elsewhere nothing changes. Earlier the file carried the detail augmentation (W5, T14), handed back in P7.S6; an answer for a visit that has ended draws nothing, and a page left before its answer reads again when shown (ip.35) ip.44: `renderLogo` and `renderOverview` do nothing on a page the mod draws. | a version switch redraws the poster, logo and backdrops again (the cover flickers) | **permanent while the strip's Video list switches versions** (re-added 2026-10-29) |
| `src/components/viewContainer.js` | `renameView(view, from, url)`: an episode's page that moved along its row to another episode is kept under that episode's address, while `from`, the address now, is still its own (ds.t29); a view whose address was left while it was loading is hidden and forgotten instead of shown (`options.cancel`, ip.23); `options.takeView(view)` may answer with an element already among the views, which becomes the new view where it stands (ip.31: a title page drawn at the press or before it) | Back from the player builds the page again instead of restoring it, or restores another episode's; Back at once after OK can leave the title's page over Home | permanent while an episode's page follows its row (added 2026-12-22) |
| `src/components/itemContextMenu.js` | redesign D268: maps hidden command hosts to painted openers; Select eligibility and dispatch recognize native `.jfds .cell[data-id]` hosts as well as upstream cards | re-apply the small presentation change on a merge | permanent |
| `src/apps/modern/features/libraries/hooks/useLibrary.tsx`, `src/apps/modern/features/libraries/components/ItemsView.tsx`, `src/apps/modern/features/libraries/components/LibraryToolbar.tsx`, `src/apps/modern/features/libraries/components/PlayAllButton.tsx`, `src/apps/modern/features/libraries/components/ShuffleButton.tsx`, `src/apps/modern/features/libraries/components/filter/FilterButton.tsx` | combined browse, File and Due filter groups, paging and Play All/Shuffle gating for the modern grid, which since decision 13 serves every layout including the TV (W2, W3, W8); ds.t22 (Astra A7): `useLibrary` sends no stock grid query while Browse says the combined grid owns the page | every grid loses file-less entries, the File and Due groups and the merged total | **permanent** by decision 12; revisited only if Phase 12 work needs a grid upstream cannot host |
| `src/types/library.ts` | the `FileStates` and `RetentionDueWithinDays` fields on upstream's `Filters` (`6645d7d397`, `cb3b7daf44`), which the grid rows above read and persist with the view settings | the File and Due filters fail to type-check, or a renamed `Filters` drops them from saved view settings | **permanent** with the grid rows above (added 2026-09-24, P7-R1) |
| ~~`src/components/filterdialog/filterdialog.js`, `src/components/filterdialog/filterdialog.template.html`, `src/components/filterdialog/filterIndicator.js`~~ | the File and Due filter groups in the legacy grids' filter dialog (W3, W8) | — | **removed (P7 TV shell, decision 13).** Only the legacy `movies.js` / `tvshows.js` opened this dialog in the movies and series modes that showed the group; the modern grid's `FilterButton` carries the File and Due groups itself. `git diff master` is empty on all three |
| `src/components/QueryClientEventHandler.tsx` | the REFRESH_NEEDED and UserDataChanged events invalidate every `['User', userId]` query instead of only its `Items` queries, so the mod's catalog and watch-state surfaces refresh (`8a2db7f70f`, `0a3ba1c871`); the mod's own handler stays in `integration/queryClientEventHandler` | the mod's surfaces stop refreshing after a watched toggle or a user-data event until the broader invalidation is re-applied | permanent (re-added 2026-12-08, patch-surface check against upstream) |
| `src/apps/modern/components/AppToolbar/index.tsx` | imports `homeChrome.scss` and the Home top-bar state (W7/W12) | top-bar restyle gone in the stock entry | until the stock entry no longer shows the W7 top bar, then removed; the mod shell's own bar does not need it |
| `src/components/router/routerHistory.ts` | `RouterHistory.adopt(router)`, so the shared history drives the router that is actually rendered (P7.S2 login fix) | the mod bundle navigates upstream's router instead of its own: the address bar moves and the screen does not | permanent |
| `src/utils/assetUrl.ts` | **new file**, the one helper the four rows below call | nothing; a new file never conflicts | permanent |
| `src/utils/fetchLocal.ts` | roots `config.json` at the bundle (S3) | `config.json` is fetched from beside the document instead of from the bundle | permanent |
| `src/components/ThemeCss.tsx` | roots the theme stylesheet at the bundle (S3) | the theme stylesheet 404s from the plugin path | permanent |
| `src/utils/image.ts` | roots the device images at the bundle (S3) | device icons 404 from the plugin path | permanent |
| `src/apps/legacy/routes/user/userprofile.tsx` | roots the default avatar at the bundle (S3) | the default avatar 404s from the plugin path | permanent |
| `src/plugins/syncPlay/ui/playbackPermissionManager.js` | roots the silent sound at the bundle (S3) | the SyncPlay permission probe 404s from the plugin path | permanent |
| `src/components/toolbar/AppUserMenu.tsx` | the Queue item (I8), the *JellyfinMod settings* item (S8) and the *Ratings display* item (Phase 9, every user of a plugin that lists `ratings`) and the *Trakt* item (Phase 14, every user who is not an administrator, on a plugin that lists `trakt.native`), the last three shown only inside the mod entry (S8-R1) | Queue, the settings area and Ratings display unreachable from the user menu | **permanent (corrected 2026-09-24, P7-R1).** The mod shell renders upstream's `AppUserMenu` rather than its own, so both entries share this file |
| `src/apps/modern/routes/asyncRoutes/user.ts`, `src/apps/modern/routes/catalog/queue.tsx`, `src/apps/modern/routes/newreleases.tsx` | the `catalog/queue` route in the stock entry's modern layout, and the `newreleases` route of the New Releases page beside it (nr.t4, 2026-11-28) | the stock user menu's Queue item leads to not-found | as long as the stock user menu offers Queue; the mod router owns `catalog/*` in the mod entry |
| `src/apps/legacy/routes/asyncRoutes/user.ts` | the same `catalog/queue` route for the legacy layouts (TV, `desktop-legacy`, `mobile-legacy`) of the stock entry (`56b7e9983d`), and the same `newreleases` route (nr.t4) | the stock entry's Queue on a TV leads to not-found | with the row above (added 2026-09-24, P7-R1) |
| `src/elements/emby-scrollbuttons/emby-scrollbuttons.js` | one guard: a scroller detached before its first frame no longer throws (`08e899f0e4`) | an uncaught `scrollHandler is not a function` when a Home row is torn down during first paint | **a production fix carried on `jellyfin-mod` (added 2026-09-24, P7-R1).** It belongs on `master`; it moves there through the production procedure, and the row is then struck when the rebase makes the diff empty |
| `src/components/playback/playbackmanager.js` | one import and one call: `translateItemsForPlayback` hands every queue it builds to the mod's `integration/playQueue` `skipPlaceholders`, so Play All, Shuffle, Play from here, a season's or series' Play, Instant Mix and Add to queue leave placeholder items out and start at the first playable item (P1.FU28) | queues reach a placeholder again and stop there with upstream's placeholder message | permanent while the mod writes placeholders (added 2026-10-15, P1.FU28) |
| `src/components/playback/playbackmanager.js` (second seam) | one import and two calls: `getOptimalMediaSource` takes the requested source id and the play options and first asks the mod's `integration/deviceSource` `deviceMediaSource`, and `playInternal` asks it for an item no source was asked or kept for before it matches the remembered tracks (Codex review of Phase 12, P2), so a card's, the hero's, Continue Watching's and Next Up's Play start the device's copy of a title with several files (TVs and computers the best, phones the one at 1080p or below); it answers null, and upstream decides as before, for a requested source, a resumed play, one source, or outside the mod entry (Phase 12 M35) | every Play outside the detail page starts the main (highest) copy again, transcoded on a phone | as long as Phase 12's copies exist (added 2026-10-29, Phase 12 M35) |
| `src/apps/legacy/controllers/favorites.js` | redesign D268: draws the mockup's markup or presents through the mod's design components | re-apply the small presentation change on a merge | permanent |
| `src/apps/modern/components/AppToolbar/menus/RemotePlayActiveMenu.tsx` | redesign D268: draws the mockup's markup or presents through the mod's design components | re-apply the small presentation change on a merge | permanent |
| `src/apps/modern/components/AppToolbar/menus/RemotePlayMenu.tsx` | redesign D268: draws the mockup's markup or presents through the mod's design components | re-apply the small presentation change on a merge | permanent |
| `src/apps/modern/components/AppToolbar/menus/SyncPlayMenu.tsx` | redesign D268: draws the mockup's markup or presents through the mod's design components | re-apply the small presentation change on a merge | permanent |
| `src/apps/modern/features/libraries/components/NewCollectionButton.tsx` | redesign D268: draws the mockup's markup or presents through the mod's design components | re-apply the small presentation change on a merge | permanent |
| `src/apps/modern/features/libraries/components/NewPlaylistButton.tsx` | redesign D268: draws the mockup's markup or presents through the mod's design components | re-apply the small presentation change on a merge | permanent |
| `src/apps/modern/features/libraries/components/QueueButton.tsx` | redesign D268: draws the mockup's markup or presents through the mod's design components | re-apply the small presentation change on a merge | permanent |
| `src/components/common/SectionContainer.tsx` | redesign D268: draws the mockup's markup or presents through the mod's design components; on the swiper-based rewrite (`ef0d29f20b`, 2026-11-30 rebase) the painted branch renders the items as cards inside the mod's `Section` and links the title with the router | re-apply the small presentation change on a merge | permanent |
| `src/apps/modern/features/libraries/components/SortButton.tsx` | redesign D268: draws the mockup's markup or presents through the mod's design components | re-apply the small presentation change on a merge | permanent |
| `src/apps/modern/features/libraries/components/ViewSettingsButton.tsx` | redesign D268: native View Settings menu; omits Show Title, Show Year and Enable Card Layout only on the fixed-caption Movies/Shows Primary grid (D260), retaining them on List and other image types | re-apply the small presentation change on a merge | permanent |
| `src/apps/modern/features/libraries/components/filter/FiltersAudioLanguages.tsx` | redesign D268: draws the mockup's markup or presents through the mod's design components | re-apply the small presentation change on a merge | permanent |
| `src/apps/modern/features/libraries/components/filter/FiltersEpisodesStatus.tsx` | redesign D268: draws the mockup's markup or presents through the mod's design components | re-apply the small presentation change on a merge | permanent |
| `src/apps/modern/features/libraries/components/filter/FiltersFeatures.tsx` | redesign D268: draws the mockup's markup or presents through the mod's design components | re-apply the small presentation change on a merge | permanent |
| `src/apps/modern/features/libraries/components/filter/FiltersGenres.tsx` | redesign D268: draws the mockup's markup or presents through the mod's design components | re-apply the small presentation change on a merge | permanent |
| `src/apps/modern/features/libraries/components/filter/FiltersOfficialRatings.tsx` | redesign D268: draws the mockup's markup or presents through the mod's design components | re-apply the small presentation change on a merge | permanent |
| `src/apps/modern/features/libraries/components/filter/FiltersSeriesStatus.tsx` | redesign D268: draws the mockup's markup or presents through the mod's design components | re-apply the small presentation change on a merge | permanent |
| `src/apps/modern/features/libraries/components/filter/FiltersStatus.tsx` | redesign D268: draws the mockup's markup or presents through the mod's design components | re-apply the small presentation change on a merge | permanent |
| `src/apps/modern/features/libraries/components/filter/FiltersStudios.tsx` | redesign D268: draws the mockup's markup or presents through the mod's design components | re-apply the small presentation change on a merge | permanent |
| `src/apps/modern/features/libraries/components/filter/FiltersSubtitleLanguages.tsx` | redesign D268: draws the mockup's markup or presents through the mod's design components | re-apply the small presentation change on a merge | permanent |
| `src/apps/modern/features/libraries/components/filter/FiltersTags.tsx` | redesign D268: draws the mockup's markup or presents through the mod's design components | re-apply the small presentation change on a merge | permanent |
| `src/apps/modern/features/libraries/components/filter/FiltersVideoTypes.tsx` | redesign D268: draws the mockup's markup or presents through the mod's design components | re-apply the small presentation change on a merge | permanent |
| `src/apps/modern/features/libraries/components/filter/FiltersYears.tsx` | redesign D268: draws the mockup's markup or presents through the mod's design components | re-apply the small presentation change on a merge | permanent |
| `src/apps/modern/features/syncPlay/components/SyncPlayGroupListItem.tsx` | redesign D268: draws the mockup's markup or presents through the mod's design components | re-apply the small presentation change on a merge | permanent |
| `src/components/AppHeader.tsx` | redesign D268: draws the mockup's markup or presents through the mod's design components | re-apply the small presentation change on a merge | permanent |
| `src/components/actionSheet/actionSheet.ts` | redesign D268: draws the mockup's markup or presents through the mod's design components | re-apply the small presentation change on a merge | permanent |
| `src/components/cardbuilder/Card/Card.tsx` | redesign D268: draws the mockup's markup or presents through the mod's design components | re-apply the small presentation change on a merge | permanent |
| `src/components/multiSelect/multiSelect.js` | redesign D268: draws the mockup's markup or presents through the mod's design components | re-apply the small presentation change on a merge | permanent |
| `src/elements/emby-itemscontainer/ItemsContainer.tsx` | redesign D268: draws the mockup's markup or presents through the mod's design components | re-apply the small presentation change on a merge | permanent |
| ~~`src/elements/emby-scroller/Scroller.tsx`~~ | redesign ds.t5: measures once after adding its scroll listener and again whenever the row's cells change, so a row whose cells arrive after mount gets its arrows and can scroll; ds.t20: puts the legacy element's `getScrollPosition` and `scrollToPosition` on the frame, so Home returns each row to where it was on Back | re-apply the small effect change on a merge; drop the measuring if upstream measures after data arrives | **handed back (Jellyfin 12.4 rebase, 2026-11-30, p0.v124).** Upstream deleted the file when it moved its rows to a swiper scroller (`ef0d29f20b`); the mod's copy, with these changes, now lives in `src/apps/modern/features/jellyfinmod/design/scroller/` for the mod's own rows; `git diff master` is empty |
| ~~`src/elements/emby-scrollbuttons/ScrollButtons.tsx`~~ | redesign D268: draws the mockup's markup or presents through the mod's design components | re-apply the small presentation change on a merge | **handed back (Jellyfin 12.4 rebase, 2026-11-30, p0.v124).** Upstream deleted the file when it moved its rows to a swiper scroller (`ef0d29f20b`); the mod's copy, with these changes, now lives in `src/apps/modern/features/jellyfinmod/design/scroller/` for the mod's own rows; `git diff master` is empty |
| ~~`src/apps/legacy/controllers/session/login/index.js`~~ | redesign D268: shared its sign-in actions with the mod's page | — | **removed (2026-11-11 rebase onto upstream).** Upstream moved this page to the SDK; it keeps its own actions and the mod's sign-in page keeps `signInActions.js`; `git diff master` is empty |
| `src/components/confirm/confirm.ts` | ds.t27: one optional `card` field, passed on to the mod's dialog (a centred card on the TV and the phone) | keep the field on a merge | permanent |
| `src/components/dialog/dialog.js` | redesign D268: draws the mockup's markup or presents through the mod's design components | re-apply the small presentation change on a merge | permanent |
| `src/components/dialogHelper/dialogHelper.js` | redesign D268: draws the mockup's markup or presents through the mod's design components | re-apply the small presentation change on a merge | permanent |
| `src/components/images/imageLoader.js` | ip.21: a card keeps `data-blurhash` once upstream has drawn its blur, so the title pages' More Like This can read it | without it those cards only fade in; drop the one removed line's change on a merge | permanent |
| `src/components/loading/loading.ts` | redesign D268: draws the mockup's markup or presents through the mod's design components; `hide()` ends the startup page (ip.35) | re-apply the small presentation change on a merge | permanent |
| `src/components/playback/playersettingsmenu.js` | redesign D268: draws the mockup's markup or presents through the mod's design components; on a touch phone and on the TV More / Settings starts with Previous Episode (pc.1–2: two calls into `integration/playerTouch.ts`); TVR13 guards dismissed More/Quality/Aspect Ratio/Playback Rate selections so Back preserves playback settings | re-apply the small presentation change on a merge | permanent |
| `src/components/prompt/prompt.js` | redesign D268: draws the mockup's markup or presents through the mod's design components | re-apply the small presentation change on a merge | permanent |
| `.gitignore` | ignores `jellyfin-sync.env`, `CLAUDE.local.md` and `.claude/launch.json`, the fork's local settings and notes | a local settings file shows as untracked; re-add the three lines | permanent (added 2026-12-08, patch-surface check against upstream) |
| `src/utils/dashboard.js` | the LG TV app's server list (2026-12-12, guide `design/guides/server-list.md`): `selectServer(mode)` first offers the call to the mod's import-free seam `shell/tvServerSeam.ts`, which only the mod entry fills and which takes it only inside the TV app; `logout` passes `'signout'` | Select Server, Change Server and Sign Out open the TV app's own address form again instead of the server list | permanent while the server list exists |
| `src/RootApp.tsx` | the React Query devtools button is not mounted wherever the TV layout is in use (`layoutManager.tv`), because it takes d-pad focus; the constant is renamed `supportsReactQueryDevtools` | the devtools button takes remote focus on a TV layout again; the boot guard also hashes this file | permanent (added 2026-12-08) |
| `src/components/actionSheet/actionSheet.scss`, `src/styles/_mixins.scss` | the boxed TV player menus: `.actionSheet-boxed` as a compact translucent box, the `player-overlay-surface` and `player-overlay-clear-fill` mixins (webOS 6 keeps the fill without the blur), and the colour-dot ring of the subtitle lists | the TV player menus take over the whole screen again and the in-player subtitle panel loses its frost | permanent (added 2026-12-08) |
| `src/components/focusManager.js` | d-pad navigation measures alignment across the direction of travel from a labelled row (`getAlignmentElement`), so focus stays in the nearest row; what is inside an `inert` element is never a stop (ip.31: a title page prepared among the views) | up and down jump to a distant row beside a select or checkbox | permanent (added 2026-12-08) |
| `src/components/layoutManager.js` | `modern` is set only for an explicit layout value, so saving Display settings with the layout on Auto keeps the legacy app; the `noPlayerOverlayBlur` class on webOS 6 and newer | a TV loses its top bar after saving Display settings on Auto; the webOS 6 menus show a solid box over the video | permanent (added 2026-12-08) |
| `src/components/playback/hdrOverlayDim.js`, `src/components/playbackSettings/playbackSettings.js`, `src/components/playbackSettings/playbackSettings.template.html`, `src/scripts/settings/appSettings.js` | the *Dim overlays during HDR playback* setting and its brightness slider (webOS 6 and newer only); `hdrOverlayDim.js` is a **new file** | the HDR overlays are not dimmed and the setting is gone from Playback settings | permanent (added 2026-12-08) |
| `src/components/playback/playerSubtitleSettings.js`, `src/components/playback/playerSubtitleSettings.scss`, `src/components/playback/playerSubtitleSettings.template.html` | the in-player subtitle appearance panel (**new files**), with primary and secondary layers and remote navigation | the in-player subtitle settings are gone | permanent (added 2026-12-08) |
| `src/components/subtitlesettings/subtitleappearancehelper.js`, `src/components/subtitlesettings/subtitlesettings.js`, `src/components/subtitlesettings/subtitlesettings.scss`, `src/components/subtitlesettings/subtitlesettings.template.html`, `src/components/subtitlesettings/sliderValue.js`, `src/components/subtitlesettings/sliderValue.scss`, `src/components/subtitlesettings/subtitlePlacement.ts`, `src/components/subtitlesettings/subtitlePlacement.test.ts`, `src/scripts/settings/userSettings.js`, `src/strings/en-gb.json` | subtitle placement (Position, Vertical position, Space between subtitles) for the primary and secondary subtitles, the remembered secondary language and kind (forced, for the hearing impaired), matched in `playbackmanager.js` `findRememberedSecondarySubtitle` (hc.17), the secondary's default size Small (ss.6), smaller text sizes and lighter weights, an in-memory preview that `getSubtitleAppearanceSettings` draws and `previewSubtitleAppearance` sets, for the player's appearance panel (ss.7); `sliderValue.*` and `subtitlePlacement.*` are **new files** | subtitle appearance settings lose placement, the secondary layer and the new sizes, and the new strings show their keys | permanent (added 2026-12-08) |
| `src/components/playback/playbackmanager.js` (third seam) | one condition in `setSubtitleStreamIndex`: picking as primary the track that is the secondary turns the secondary Off (ss.6) | the same line is drawn twice | permanent while the Subtitles menu holds (added 2026-12-18) |
| `src/elements/emby-playstatebutton/emby-playstatebutton.js` | triggers `REFRESH_NEEDED` once the server has taken the played or unplayed change, so Home progress refreshes (`0a3ba1c871`) | Continue Watching and Next Up keep stale progress after a watched toggle | permanent (added 2026-12-08) |
| `src/elements/emby-select/emby-select.js` | a select inside `.boxedSelectMenus` opens its action sheet as the compact boxed menu | the in-player subtitle panel's selects open full-screen on a TV | permanent (added 2026-12-08) |
| `src/elements/emby-tabs/emby-tabs.js`, `src/elements/emby-tabs/emby-tabs.scss`, `src/styles/librarybrowser.scss` | the section tabs fade at an end the strip carries on past (`emby-tabs-more-start` and `-end`); the TV tab strip is 50% wide so it stops short of the header buttons | tabs beyond the edge give no sign that they exist; the last tab crowds the header buttons on a TV | permanent (added 2026-12-08) |
| `src/scripts/libraryMenu.js` | Left and Right step through the TV header's controls in on-screen order, round the ends, so no control is a dead end | focus stops dead on the first tab or jumps across the header on a TV | permanent (added 2026-12-08) |
| `src/lib/scroller/index.js` | a scroller measured before it is laid out keeps its reflow pending and ignores a position computed from a zero frame, so Home rows start at the beginning on first open | a row opens scrolled to a random offset when focus lands before layout | permanent (added 2026-12-08) |
| `src/components/htmlMediaHelper.js` | hls.js's event and error names come from the player itself (`hls.constructor`) and not from an import: it was in the start's scripts, 621 KB (ip.43) | hls.js is read at every start again | permanent (added 2026-12-27) |
| `src/lib/jellyfin-apiclient/connectionManager.js` | one value: a web app served by its own server (`manualAddressOnly`) asks its one address at once and not after 100 ms (ip.44) | every start waits 100 ms more | until upstream takes it (added 2026-12-27) |
| `src/plugins/htmlVideoPlayer/plugin.js`, `src/plugins/htmlVideoPlayer/style.scss` | the player: primary and secondary subtitle layers with placement, a cue lookup by bisection that still finds a long cue overlapping later, shorter ones (hc.3), the HDR overlay dim (Dolby Vision as the mod's `constants/videoRange.ts` classifies Jellyfin's `VideoRangeType`, one import, hc.20), a paused audio-track switch flushed on webOS, a pending start cancelled on stop, the element reset with `load()` as it goes on webOS (ip.38), and, while a TV still reports where it was before a seek, the seek's target gone by instead: the last of several, inside what can be reached, the start included (hc.21) | the subtitle placement, the HDR dim and the webOS audio-switch fixes are gone, the slider's dot jumps back after a seek from playback | permanent (added 2026-12-08) |
| `src/components/scrollManager.js` | two imports, a branch in the `focusin` listener (along a row the page's place is checked in the frame's own layout, `utils/afterLayout.ts`, ip.38) and one in `doScroll`: on the mod's Home and title pages the TV's page glides to its place (`utils/pageGlide.ts`, ip.27); any other page and every row scroll as upstream | the page jumps from row to row again | permanent while the glide holds (added 2026-12-24) |

Removing a row means restoring the upstream text of that file on `jellyfin-mod`, verified by
`git diff master -- <file>` being empty. It is only worth doing when the mod screen that replaces
it is actually serving every layout that reached the patched file; otherwise it removes the
feature rather than the seam, which is why the two legacy grid controllers stayed until the TV
layout moved to the modern grid (decision 13).

Upstream files the mod **mirrors** rather than edits are not in this table, because they are not
patched: `src/index.jsx` (boot option (1) was chosen, so its former "only under option (2)" row is gone),
`src/RootApp.tsx` and `src/components/viewManager/ViewManagerPage.tsx`. `src/RootApp.tsx` is the one exception: it
is mirrored and also carries the small TV devtools edit in its row above. `src/config.json` is read by the mod entry
and never edited, so it is not a row either.
`scripts/jellyfinmod-build/bootGuard.js` hashes each one and fails the build when upstream changes
it, so a mirroring that nobody remembers cannot go quiet. The stock entry then differs from upstream only in build
configuration, and "plugin off" is stock by construction rather than by gating.

### 3.3 Upstream modules the new interface depends on

Imported, never copied: `lib/jellyfin-apiclient` and `ServerConnections` (servers, sessions,
authentication, Quick Connect), `components/apphost`, `components/playback/playbackmanager`,
`plugins/htmlVideoPlayer`, `plugins/htmlAudioPlayer`, the `video` OSD route, `components/router/
appRouter` and `routerHistory`, `apps/legacy/routes` and `apps/modern/routes` tables,
`apps/dashboard/routes`, `apps/wizard/routes`, `components/cardbuilder` (`useCard`, `CardWrapper`,
`CardBox`), `components/layoutManager`, `scripts/inputManager`, `scripts/keyboardNavigation` (`getKeyName`,
`isInteractiveElement`), `components/focusManager`, `components/autoFocuser`,
`scripts/scrollManager`, `components/viewManager` (for embedded legacy views), `lib/globalize`,
`themes/*` and `ThemeStorageManager`, `elements/emby-*`, `hooks/useUserViews`, `hooks/useApi`,
`hooks/useItem`, `hooks/useCurrentTab`, `components/Page`, `scripts/libraryMenu`, `apps/modern/features/libraries`
(`LibraryProvider`, `LibraryToolbar`, `PageTabContent`, the view constants, the filter dialog and view settings), `components/itemContextMenu`,
`components/homesections`, `utils/fetchLocal`, `serviceworker`. A new dependency is added to this
list in the same commit that introduces it.

### 3.4 The upstream merge routine

**Rewritten 2026-09-24 (S5) as a runnable procedure.** The first version said `git merge upstream/master`
and `git merge master`; the fork's own rules (`jellyfin-web/CLAUDE.md`, *Rebase workflow*) keep
`jellyfin-mod` linear and forbid merging `master` into it, so the routine is a **rebase**. Both
rebases rewrite published branches, so steps 2 and 4 need the user's explicit authorization each
time, and every push is `--force-with-lease` against the tip recorded in step 1. Record both SHAs,
the upstream tip, the bundle ids and the results of steps 5–9 in the phase evidence.

1. **Record the starting point.** In the fork:
   ```bash
   git fetch upstream && git fetch origin
   git rev-parse origin/master origin/jellyfin-mod upstream/master   # write all three down
   git rev-list --count "$(git merge-base origin/master upstream/master)"..upstream/master   # pending upstream commits
   ```
   Zero pending means there is nothing to do.
2. **Refresh `master` (the production fork).** In a clean worktree off `origin/master`:
   `git rebase upstream/master`. Production fixes are replayed on top; a conflict here is a
   production fix colliding with upstream and is resolved on its own merits. Build the stock entry
   (`npm ci && npm run build:production`), then `git push --force-with-lease=master:<recorded master>
   origin HEAD:master`. Production is deployed from `master` only through its own procedure, never
   through the mod instances.
3. **Check what upstream touched.** `git diff <old master>..master --stat -- $(the §3.2 files)
   src/index.jsx src/RootApp.tsx src/components/viewManager/ViewManagerPage.tsx` lists the patched
   and mirrored files the rebase will meet; re-check the §3.3 list against upstream renames with
   `git diff <old master>..master --name-status -M | grep '^R'`.
4. **Rebase `jellyfin-mod`.** In a clean worktree off `origin/jellyfin-mod`:
   `git rebase master` (never `--rebase-merges`). Conflicts are allowed only in the §3.2 files; a
   conflict anywhere else means an upstream module the mod imports changed, and is fixed in
   `features/jellyfinmod/`, never by editing the upstream file.
5. **Build and static checks.** `npm ci`, `npm run build:production` (both entries). The boot
   guard (`scripts/jellyfinmod-build/bootGuard.js`, run by the build) fails by name if upstream
   changed `src/index.jsx`, `src/RootApp.tsx` or `ViewManagerPage.tsx`; mirror the change into the
   mod entry and record the new hash in the same commit. The patch-surface check
   (`scripts/jellyfinmod-build/patchSurface.js`, also run by the build) fails by name if the rebased branch changes
   an upstream file §3.2 does not list, or a listed one no longer differs; fix the table or the file before going on. Then `npx tsc --noEmit`, feature eslint and
   stylelint. `dist/jellyfinmod-web.json` shows the new `upstreamMergeBase` and a new `bundleId`.
   (`patch-check.mjs` was not built, S4 evidence; the live takeover run in step 7 replaces it.)
6. **Plugin suites.** Rebuild the plugin and run every suite under the plugin's `tests/` with
   `dotnet run -c Release --project tests/<Suite>/<Suite>.csproj` on the test host; all exit 0
   (`PhaseSevenTakeoverIntegration` takes the new `jellyfinmod-web.zip` path as its argument).
7. **Deploy to an isolated instance.** `./jellyfin-sync --local --test --plugin-web` builds the fork,
   packages the bundle into the plugin and deploys both; after the restart Health shows the new
   `web.bundleId` and `takeover.state = "patched"` (the engine re-renders because the id changed).
8. **Browser acceptance.** The Playwright runner in full, then quick mode after any fix, TV layouts
   included, on bundled Chromium and then on Google Chrome; physical webOS after a UI-visible change.
9. **Host upgrade, if the merge coincides with one.** Change the digest in the plugin's
   `docker/Dockerfile`, rebuild the image (`scripts/build-release.sh`, then `docker build`), run
   `scripts/jellyfinmod-e2e/image-review.mjs` against a disposable container, confirm the engine
   recorded the new stock hash (§4.4), add the host version to `JELLYFINMOD_TESTED_SERVERS` in
   `webpack.common.js`, and add a row to §3.5.
10. **Push `jellyfin-mod`.** `git push --force-with-lease=jellyfin-mod:<recorded jellyfin-mod>
    origin HEAD:jellyfin-mod`, then confirm `git rev-parse origin/jellyfin-mod` is the rebased tip.
    Other agents' worktrees on the old tip rebase onto it before their next push.

### 3.5 Version and compatibility matrix

**Retargeted 2026-09-24 (user decision, before S11).** The plugin now compiles against Jellyfin
**12.0.0** on **.NET 10** (`Jellyfin.Controller`/`Jellyfin.Model` `12.0.0`, EF Core `10.0.11` — the
host's own), and `targetAbi` is **`12.0.0.0`**. **Jellyfin 10.11 is no longer supported:** a 10.11
server marks the plugin `NotSupported` and never loads it, and the bundle's
`supportedServer.minimum` is `12.0.0.0` to match. README §7.1 records the decision and what was
removed with 10.11. Everything below this paragraph that names `10.11.0.0` as the minimum describes
the state before the retarget; the matrix itself now reads with `12.0.0.0` as `targetAbi`.

**Corrected 2026-09-20 (S1 evidence, confirmed by the coordinator).** The rows below originally
described a pinned `10.11.x` line with a `supportedServer` range of `min` and `maxExclusive`.
That line is stale. The isolated instances genuinely run the `jellyfin/jellyfin` image that
reports **`Version: 12.0.0`**, and the plugin loads and works against it: `targetAbi` is a
*minimum*, `10.11.0.0`, which 12.0.0 satisfies. README §7.1 still describes the 10.11.11 pair;
that discrepancy is noted here and left for the README's own revision rather than rewritten from
this document.

Support is therefore expressed as **a minimum plus a tested-on list**, never as a guessed upper
bound. `jellyfinmod-web.json` carries `supportedServer: { minimum: "<targetAbi>", testedOn: [
"12.0.0" ] }`. A host at or above the minimum is supported; a host outside it degrades to stock
with a named blocker rather than being guessed about. An untested host above the minimum runs,
and says so, rather than being refused — refusing every version nobody has tried yet would make
each host release an outage.

| Host server | Plugin load | Bundle at `/web` | Behaviour |
| --- | --- | --- | --- |
| Below `targetAbi` (`12.0.0.0`; so every 10.11.x) | Not loaded (`NotSupported`) | Stock | Nothing runs; if a patched file was left behind, the failsafe shows stock and the log names it |
| At or above the minimum, in `testedOn` (today `12.0.0`) | Loaded | JellyfinMod | Supported |
| At or above the minimum, not in `testedOn` | Loaded | JellyfinMod | Runs; Health and the Interface section report `server_version_untested` with the observed version, and the merge routine adds it to `testedOn` once a real run passes. Not a blocker: an untried version is unknown, not known-bad |
| Loaded but a real incompatibility is found | Loaded | Stock | The engine applies no takeover, restores any previous one, reports blocker `server_version_unsupported`, and keeps serving the bundle at its own path so an administrator can evaluate it. Reaching this state is reported, never worked around silently |
| Bundle newer than plugin (archive shape or a retained bundle after rollback) | Loaded | JellyfinMod | Capability gating hides surfaces the plugin lacks; the Overview shows the id mismatch |
| Plugin newer than bundle (a retained older bundle in a resident client) | Loaded | JellyfinMod (old) | Works while the API stays additive within the grace period; `expectsCapabilities` is a subset |

Moving the plugin itself to .NET 10 and a 12.x `targetAbi` was separate work when this was written;
it was done on 2026-09-24 (the paragraph at the top of this section).

**Tested, 2026-09-24 (S5).** Only combinations actually run are listed; everything else in the table
above is policy, not evidence.

| Host | How it ran | Plugin | Bundle | Shape | Result |
| --- | --- | --- | --- | --- | --- |
| Jellyfin 12.0.0, `jellyfin/jellyfin@sha256:baba6304…5ef5`, arm64 | `capische/jellyfinmod:0.1.0.0` on a disposable container, empty config | 0.1.0.0 (plugin `6b91df3`, code of `cdb6e7b`) | `973b049f196a` (web `cca474e246`) | image, own web directory | Loaded; migrations applied; patched automatically; Health `ok`, `hostVersion` `12.0.0.0`, no `server_version_untested`; takeover off restores the host's own `index.html` byte for byte |
| same host | stock image, plugin copied from the release archive, `JELLYFIN_WEB_DIR` at the archive's `web/` | same | same | archive, fork served by host | `forkServedByHost`, nothing written |
| same host | isolated and acceptance instances (S3, S4, S6–S10 evidence) | earlier revisions | earlier bundles | bind-mounted `dist/` | as recorded in those sections |

| Jellyfin 12.0.0, same digest, arm64 | `capische/jellyfinmod:0.1.0.0` rebuilt after the retarget (image `9a07af179fad`), fresh container, empty config; and the same image offline against a `.backup` copy of the acceptance database | 0.1.0.0 **built for 12.0.0 / .NET 10** (plugin `f443a62`) | `991019ca45ec` (web `25cbac123b`) | image, own web directory | Loaded, `Active`, `targetAbi` `12.0.0.0`; migrations applied; patched automatically; repository registered; the database copy byte-identical table by table (§S5 retarget evidence) |
| same host | acceptance instance, bind-mounted web root | same | same | plugin folder | Loaded; Health `ok`, `hostVersion` `12.0.0.0`, `supportedServer.minimum` `12.0.0.0`, no blocker; browser smoke passed on Chromium and Chrome |

No host below `targetAbi` or above 12.0.0 has been run; those rows stay untested. Since the retarget,
every 10.11.x host is below `targetAbi` by construction.

## 4. UI delivery

### 4.1 The requirement as behaviour

| Plugin | Web root | What `/web` serves | Who sees it |
| --- | --- | --- | --- |
| Enabled, takeover on | writable, patched | JellyfinMod interface (plugin-served bundle) | every browser and web-based TV client (`jellyfin-webos`, Tizen) |
| Enabled, takeover on | read-only | stock; JellyfinMod at `<baseUrl>/web-mod/` only; Health and settings show the blocker | as above; the mod address is opened by hand |
| Enabled, takeover off | any | stock; JellyfinMod at its own path | as above |
| Enabled, host already serves the fork (archive shape) | fork bind-mounted | the fork, unpatched (recognised by the bundle meta tag) | as above |
| Disabled or uninstalled cleanly | restored | byte-identical stock `index.html` | as above |
| Removed by hand while patched | patched file left behind | the failsafe loads the stock copy from the same directory; the address stays `/web/` | as above |
| Any | any | native iOS/Android apps, Kodi, Infuse, Findroid, Streamyfin | unaffected: they never load `/web` (README §9.2) |

### 4.2 Why File Transformation is not needed

The fork is the new interface, built and tested as a whole; there is no stock bundle to inject
scripts into at request time, so an in-process HTML transformer buys nothing that serving our own
bundle and rewriting one file on disk does not, and it would put a third-party dependency between
the user and the login page.

### 4.3 Routes compared, and the chosen staging

| Route | What it is | Cost | Risk | "Enable → new product, disable → stock"? |
| --- | --- | --- | --- | --- |
| (a) runtime capability switch in the fork | The deployed fork shows the stock look when Health is unreachable or lacks `ui`. With the separate entry this becomes two things: the stock entry sheds its mod mounts (§3.2) and the mod entry degrades to native browsing and playback with mod surfaces hidden. | Small: gates and the mount removals. | Low; it is the existing degradation contract (UX §14, W14). | Only where the fork is deployed by hand; still needs a web deploy. |
| (b) plugin-served UI | The plugin package carries the built bundle and serves it anonymously under `<baseUrl>/web-mod/<bundleId>/`. | Medium: packaging (well under 60 MB per release once maps are excluded), extraction, static serving with cache headers, bundle identity in Health. | Low–medium: the app must run from a non-`/web` document (rooted fetches, service worker). No host file touched. | Enable → available at a second address; disable → gone; not at `/web`. |
| (c) plugin patches `index.html` | The plugin rewrites the host's `/web/index.html` to load (b)'s bundle, keeps a pristine copy, re-applies after upgrades, restores on disable. | Medium–high: a small but safety-critical file engine and a writable web root. | Medium: a wrong write blanks the login page and the Dashboard needed to fix it; hence failsafe and manual recovery. | Yes, at `/web`, for browsers and web TV clients. |
| (d) distribution shapes | Image `FROM jellyfin/jellyfin` with the plugin preinstalled; or an archive plus `JELLYFIN_WEB_DIR` / a volume. | Image: build pipeline, entrypoint, writable web directory. Archive: documentation and `jellyfin-sync`. | Image: low once built; the web root is inside the container and stock again on recreate, which (c) handles. Archive: the operator owns the swap back. | Image with (b)+(c): yes, no operator steps. Archive: enable yes; disable is an operator action. |

Order, per decision 2: (a) with Stage A, then (b)+(c) as one engine with two modes, then (d)
with the image as the shipped shape. Native mobile and TV clients are unaffected by every route;
web-based TV clients follow whatever `/web` serves, which is the point of (c).

### 4.4 Takeover mechanisms

Both mechanisms start from the same pieces: the plugin serves the bundle at
`<baseUrl>/web-mod/<bundleId>/` (S3), and the engine (S4) owns `<web-root>/index.html`
with a pristine copy. They differ only in what the patched file contains.

**Mechanism 1 — swap in place (recommended).** The patched `index.html` is rendered from the
bundle's `jellyfinmod.html`: every `<script src>`, stylesheet `<link>`, icon and manifest
reference is rewritten to the absolute plugin path (`<baseUrl>/web-mod/<bundleId>/…`,
`<baseUrl>` read from the host's network configuration), a marker comment and the
`jellyfinmod-web` meta tag are present, and a small inline failsafe script comes first in
`<head>`. The document URL stays `/web/index.html`; `HashRouter` routes (`#/home`,
`#/details?id=…`) are untouched, so every link and bookmark keeps working. Two build facts make
it work: `publicPath: 'auto'` (chunks and `strings/` load relative to the runtime script's URL)
and one `modAssetRoot()` helper that roots the few document-relative fetches (`config.json`, the
manifest, the service-worker registration). Costs: the asset audit and the service-worker scope
question (S1). Benefits: one file rewritten in the web root, byte-exact restore, no address
change, and the same served bundle is what the read-only fallback serves.

*Rejected variant — copy the bundle into the web root.* It would avoid asset rooting, but the
bundle's entry files are not content-hashed (`main.jellyfin.bundle.js`, `runtime.bundle.js`,
`config.json`, `serviceworker.js`, `themes/…`) and would overwrite their stock namesakes, so a
byte-exact restore would need a manifest of hundreds of files and disk for two copies. One file is
the right blast radius.

*Spike-only variant — route takeover with `hostwebclient=false`.* If the host is told not to
serve the web client, a plugin controller could claim `/web/**` with no file writes. It fails the
requirement on its own: uninstalling the plugin then leaves nothing at `/web` until the operator
flips the setting back. S1 records whether the host routes `/web` to a plugin controller in that
mode, as evidence only.

**Mechanism 2 — redirect (fallback).** The patched `index.html` is the stock file with one
injected head script: unless `?jfmod=stock` is present, probe the bundle manifest with a short
`XMLHttpRequest` and, on success, `location.replace('<baseUrl>/web-mod/<bundleId>/' +
location.hash)`. The app then runs from its own directory, so relative fetches need no rooting and
the service-worker scope is natural. Costs: the address changes, deep links map only because both
sides use hash routes, the host's `/` → `/web/index.html` redirect gets a second hop, the probe
adds latency to every cold start, and a resident TV client that stored the mod address keeps it
after the plugin is gone. Kept as the fallback if S1's spike shows the app cannot run correctly as
a `/web/` document with rooted assets.

**Failsafe (both mechanisms).** The inline head script defines `__jfmodStock()`: fetch
`index.jellyfinmod-stock.html` from the same directory by `XMLHttpRequest`, then
`document.open(); document.write(html); document.close()`, so stock renders at the unchanged
`/web/` address with its own relative asset URLs; if that fetch fails,
`location.replace('index.jellyfinmod-stock.html' + location.search + location.hash)`; a
`sessionStorage` counter prevents a loop. Every rewritten `<script>` and stylesheet `<link>`
carries `onerror="__jfmodStock()"`, and on `DOMContentLoaded` (which deferred scripts precede)
the script checks `window.__jfmodBundle`, a global the mod entry sets in its first statement;
absent means the bundle never executed, and stock loads. This covers the plugin removed by hand,
the plugin disabled in the Dashboard (its assembly is not loaded, so nothing serves the bundle),
the bundle directory deleted, and a bundle served at a wrong path. `document.write` and
`XMLHttpRequest` are used deliberately: they work on the oldest webOS engines the fork supports.

**Manual recovery.** Documented in the plugin README and printed in the plugin log at every
patch: copy `<web-root>/index.jellyfinmod-stock.html` over `<web-root>/index.html`, or copy
`<plugin-data>/web-root/index.html.pristine`, or, in the image shape, recreate the container. No
step needs the Dashboard, because the Dashboard is inside the page that may be broken.

### 4.5 Bundle packaging, serving and identity (S3)

- Plugin package (JPRM `build.yaml` `artifacts`) gains `jellyfinmod-web.zip`: `dist/` without
  `.map` files. Source maps are published separately with the release.
- On startup the plugin extracts the zip, if `<plugin-data>/web/<bundleId>/` is absent, into a
  temporary sibling and renames it into place; it verifies the file list and sizes against the
  manifest and refuses to serve a bundle that fails (`web.bundle = "corrupt"` blocker; stock
  stays). Previous bundles are kept for `WebBundleGraceDays` (default 14, at most three bundles)
  so a resident TV client that loaded an older page keeps working after an upgrade (the reason
  `jellyfin-sync` retains old assets, `ff89608a6c`), then pruned.
- Serving: an `[AllowAnonymous]` controller at `web-mod/{bundleId}/{**path}` returns
  `PhysicalFile` with the right content type, range support and `Cache-Control: public,
  max-age=31536000, immutable`; `web-mod/` (no id) answers the current bundle's
  `jellyfinmod.html` with `Cache-Control: no-store` and rewritten asset URLs, so the read-only
  fallback and the redirect mechanism have one address. `..` and encoded separators are rejected;
  only files inside the extracted bundle are served; the secret store and database are outside.
  `serviceworker.js` is served with `Service-Worker-Allowed: <baseUrl>/web/` (S1 decides whether
  the swapped page registers it).
- Health gains `revision`, `lastMigration` (X4) and `web: { bundleId, webCommit,
  upstreamMergeBase, servedAt, supportedServer, takeover: { mode, state, webRoot: "writable" |
  "readOnly" | "unknown", stockSha256, patchedSha256, blocker } }`; `capabilities` gains `ui`,
  `ui.web` and `ui.takeover`.

### 4.6 The takeover engine (S4)

State lives in `<plugin-data>/web-root/state.json` (`webRoot`, `stockSha256`, `patchedSha256`,
`bundleId`, `patchedAt`, `hostVersion`) beside `index.html.pristine` and, when it exists,
`index.html.pristine.prev`. The web root is `IApplicationPaths.WebPath`. The engine runs at
startup after the database is ready, when `UiTakeoverEnabled` changes, and when a new bundle is
installed; never concurrently with itself; never when the host version is outside the bundle's
`supportedServer` (§3.5). Every write is temporary file + `fsync` + rename inside the web root;
nothing is truncated in place.

`UiTakeoverEnabled` **defaults to true** (decision 7), so the first startup after an install
patches on its own, with no administrator step and no wizard step. Because that is a change an
administrator did not ask for, it must never be silent: every patch and every restore writes an
`interface_patched` / `interface_restored` history row and a log line at information level
naming the bundle id, both hashes and the manual recovery, and `state.json` records
`patchedBy` (`automatic` on the default path, `setting` when an administrator changed the switch,
`bundle` on a re-render after an upgrade). **As built (2026-09-24, REVIEW-2026-09-24 S4-R4 and
P7-R3):** `automatic` also covers every re-patch the plugin makes by itself — after a host upgrade, a
container recreate, a changed base URL or a hand edit; the history rows carry `bundleId`,
`previousBundleId`, both hashes and `patchedBy`, and a restore records `restoredBy`: `setting` (the
switch is off), `restoreStock` (*Restore stock now*, switch unchanged) or `noBundle`. No row carries a
path. A base URL change takes effect in Jellyfin only after a restart (observed on 12.0.0: until then
the host redirects every request to the new prefix and serves none there), and the engine re-renders
for the new prefix at that restart. Health and the Interface section surface the same
value, so "why did `/web` change?" is answerable from the Dashboard without reading the log.

| Observed `<web-root>/index.html` | Action | State |
| --- | --- | --- |
| Web root missing, not a directory, or a write probe (`.jellyfinmod-write-probe`, removed at once) fails | Nothing written | `readOnly`; blocker `web_root_read_only`; own path only |
| Carries the fork's build meta tag and no takeover marker | Nothing written | `forkServedByHost`; no blocker |
| No marker, and either no record or `sha256 == stockSha256` | Copy to `index.html.pristine` and to `index.jellyfinmod-stock.html`; render the patched file from the pristine copy | `patched` |
| No marker and `sha256 != stockSha256` | Host upgrade replaced the file: move the old pristine to `.prev`, record the new stock, re-patch from it, log both hashes and the host version | `patched` |
| Marker present, `sha256 == patchedSha256`, `bundleId` current | Nothing | `patched` |
| Marker present, `bundleId` differs | Re-render **from the pristine copy** | `patched` |
| Marker present, `sha256 != patchedSha256` | Edited or cut short: re-render from the pristine copy if it verifies against `stockSha256`; otherwise leave untouched | `patched`, or `inconsistent` with blocker `patched_file_modified` |
| Marker present, no pristine copy | Leave untouched; name `index.jellyfinmod-stock.html` as the restore source if present | `inconsistent`, blocker `pristine_missing` |
| `UiTakeoverEnabled` false or host outside `supportedServer`, marker present | Restore the pristine copy, verify `sha256 == stockSha256`, remove the stock copy | `stock` (with `server_version_unsupported` when that was the cause) |
| `UiTakeoverEnabled` false, no marker | Nothing | `stock` |

Never double-patch: the only renderer input is the pristine copy, and a marked file is never
treated as stock. Never patch blind: if the stock file cannot be read completely or the pristine
copy cannot be written and verified first, nothing else is written.

Disable and uninstall: `UiTakeoverEnabled = false` restores at once. `BasePlugin.OnUninstalling`
(S1 confirms the hook and when the host calls it) restores and removes the stock copy; if the host
removes the assembly without calling it, the failsafe covers the next page load and the manual
recovery the rest. Dashboard uninstall removes the plugin folder and its XML configuration;
`<plugin-data>` (database, secret store, extracted bundles, pristine copy) is kept unless the
operator deletes it (S1 confirms on the pinned host).

Per-user versus server-wide: the takeover is server-wide by construction. A per-user "classic
look" can exist only inside the mod entry (a display preference that routes that user to the
embedded upstream screens instead of the mod-owned ones) and is an open question; the first
slice is server-wide.

### 4.7 Upgrades, rollback, skew and caches

- **Plugin upgrade** installs a new bundle id, re-renders from the pristine copy, keeps the
  previous bundle for the grace period and reports both ids. A browser or TV client holding the
  old page keeps loading the old bundle from its immutable path and talks to the new plugin API
  through capability gating, which is why the API stays additive within a release line and why
  route or field removals wait for the grace period.
- **Plugin rollback** is the same operation with the older id.
- **Host upgrade** replaces the stock file; the engine notices the changed hash at the next
  startup and re-patches, provided the new host is inside `supportedServer`; otherwise it
  restores stock and reports the blocker (§3.5). The image pins the host version, so a host
  upgrade is a deliberate image release that runs §3.4.
- **Cache busting.** `index.html` is the only unhashed document and the host serves it; S1
  records the `Cache-Control` the pinned host emits for it, and the plan states the consequence:
  a browser that cached the stock page shows stock until that cache expires or the page reloads.
  Everything under a bundle id is immutable and the id changes with every build.
- **Resident TV clients** cache the page and its assets until the app is fully closed; the
  existing guidance stands (PHASE1 §7, `jellyfin-web/CLAUDE.md` Deployment): fully close and
  reopen `jellyfin-webos` after an upgrade; a server restart does not reload their bundle; the
  retained previous bundle keeps them working until then.
- **Skew visibility:** the settings Overview shows `bundleId`, `webCommit`,
  `upstreamMergeBase`, plugin version and revision, and warns when the running page's meta tag
  differs from Health's current id.

### 4.8 Distribution shapes (S5)

**Docker image (preferred).** `FROM jellyfin/jellyfin:<pinned host version>`; the plugin release
folder (`JellyfinMod.dll`, `meta.json`, `jellyfinmod-web.zip`) is copied into the image at
`/opt/jellyfinmod/plugin/`; an entrypoint wrapper installs or updates it into
`$JELLYFIN_CONFIG_DIR/plugins/JellyfinMod_<version>/` when missing or older (never downgrading,
never touching other plugins), then `exec`s the stock entrypoint. The image's web directory
(beside the server executable; S1 records the exact path and owner) stays inside the container
filesystem, so it is writable for the runtime user once the Dockerfile grants it, it is stock
again on every container recreate, and the engine re-patches at startup. No web bind mount exists
in this shape. `JELLYFINMOD_UI_TAKEOVER=true|false` is read at first start only, when the plugin
configuration does not exist yet; since the takeover is now on by default everywhere (decision 7)
its only remaining use is `false`, for an operator who wants the image's plugin without the
interface. Rollback is `docker compose` to the previous image tag — **corrected in S5:** that rolls
back the host, not the plugin. The entrypoint never downgrades, because the plugin's migrations are
forward-only, so a newer plugin already in the config volume keeps running with its own bundle after
an image rollback; running an older plugin is a deliberate operator step (plugin README,
*Distribution*). The acceptance line "downgrading serves the previous bundle and does not downgrade
the plugin folder" cannot both hold, and the second half is the one kept.

**Release archive (secondary).** `jellyfinmod-<version>.zip` containing `plugin/` and `web/`
(the same `dist/`). Operators install `plugin/` into a stock server (the engine works as in the
image if the web directory is writable), or also point `JELLYFIN_WEB_DIR` / a volume at `web/`,
in which case the engine detects the meta tag and stays out (`forkServedByHost`) and "disable →
stock" is their swap back; in that shape `web/index.html` is the fork's stock entry and
`web/jellyfinmod.html` the mod entry, and the operator chooses which the host's default file is.

**Isolated test instance.** **Accepted 2026-09-20 (decision 8):** the bind mount of `dist/` over
the web directory **stays** and becomes read-write; it is not removed. That keeps
`jellyfin-sync --local --test` working unchanged, and the takeover target on the isolated
instance is the bind-mounted directory. Recorded without paths. `jellyfin-sync --test` gains
`--plugin-web` and keeps `--local --test`; X3's production refusals apply unchanged.

This is **not** the image's shape. The image has no web bind mount: its target is the container's
own stock web directory, which is writable only if the Dockerfile made it so and which returns to
stock on every recreate. The two differ in ownership, in what "stock" is, and in what a recreate
does, so S5 and S11 verify the image path separately (decision 8) and an isolated-instance pass
never stands in for it.

**Consequence of keeping the mount — "stock" differs between the two shapes, and S4 must say so.**
With the mount kept, the isolated instance's web root holds *the fork's own* `dist/`, so the file
the engine takes as pristine is the fork's stock-entry `index.html`, not the host image's. On the
isolated instance, therefore, "restore to stock" means "restore the fork's stock entry", which
renders the upstream app and passes the runner's stock checks, but is not byte-identical to the
file the host image ships. Only the image shape proves the byte-identical-to-the-host claim.
S4 records which file its hashes are of; S5 and S11 carry the host-stock claim.

Note also that this does **not** make the isolated instance the `forkServedByHost` case of §4.6.
That row keys off `<web-root>/index.html` carrying the bundle meta tag, and per §3.1 the tag is
written to `jellyfinmod.html` only — the stock entry's `index.html` is byte-for-byte what upstream
produces and carries no tag. So a bind-mounted `dist/` is patched like any other web root.
`forkServedByHost` therefore only triggers if a future build also stamps the stock entry, which
S2 must not do; S1 flags the inconsistency between §3.1 and the §4.6 row for the plan to settle.

## 5. Unified settings area

Administrator-only, inside the JellyfinMod interface, reachable from the mod user menu beside
Queue and from a link on the Dashboard plugin page. **Proposed route:** `/catalog/settings`,
owned by the mod router (a second mod route beside `/catalog/queue`; UX §2.1's "only new route"
counted the stock entry, and the mod entry has its own table). The Dashboard `configPage.html`
stays until parity (S8), then shrinks to readiness, the Interface section and a link; it is a
plugin-owned page. Three design directions for that page, with static mockups and a recommendation
on what carries over to S8, are in
[`design/config-page/README.md`](design/config-page/README.md) (2026-09-21, proposal only).

| Section | Contents | Backing (existing → new) |
| --- | --- | --- |
| Overview | Readiness per area with blockers, plugin version and revision, bundle id and takeover state, upstream merge base, last runs, setup progress | new `GET /Settings/Overview` |
| Discovery | TMDB Read Access Token (write-only, `configured` indicator, Replace / Clear), **Test** | XML today → `GET/PATCH /Settings/Discovery`, `POST /Settings/Discovery/Test`; storage moves to the SQLite settings row with a one-time XML import |
| Download client | Transmission URL, username, password (write-only), label, client and local directories, Test, ordered path mappings with verification, **Test import path**; seed protection becomes "use the acquisition client" (default) or a separate endpoint | existing client resources, `PathMappings`, `TestImportPath`; XML seed-protection fields → `SeedProtectionSource` with `GET/PATCH /Settings/SeedProtection` and Test |
| Indexers | Manual Torznab indexers and the Prowlarr source (§6) with a synced list, capabilities, breaker state and budgets | existing `Indexers` + `Prowlarr` resources |
| Quality profiles | Existing editor; default selection | existing |
| Acquisition | Enable (refused with blockers until ready), default profile, hold seconds | existing |
| Import and seeding | Existing switches and values | existing `Settings/Import` |
| Retention | Enabled, days, mode with the Selected user picker (T13), favourites exemption, preview, latest run | XML today → `GET/PATCH /Settings/Retention` (storage stays XML in the first slice) |
| Automation | Existing settings, status, budgets, breakers, Run now, decisions | existing |
| Interface | Takeover on/off (on by default, decision 7), when it last applied and whether the plugin or an administrator did it, web root state, bundle ids, supported server range, "Restore stock now", manual recovery text | new `GET/PATCH /Settings/Interface`, `POST /Settings/Interface/RestoreStock` |
| Diagnostics | Reconciliation latest, orphans, conflicts | existing |
| Jellyfin preferences and Dashboard | Links into the embedded upstream user preferences and Dashboard (§2.2) | upstream |

Rules: secrets are write-only everywhere and the page never receives a value; every save echoes
the revision and shows the 409 message on conflict; every Test reports a code and a sentence,
never a raw exception or a URL with credentials; styles are `em`-sized, feature-local
`jfmod-settings*`, stock `emby-*` inputs, no `display: contents`, no flex `gap`. On TV the page is
single-column and D-pad reachable; it is an administrator surface "never used on a TV" (UX §12),
so TV acceptance is reachability, readability and Back, while data entry is desktop and mobile.

### 5.1 The Dashboard page is already Option B — what S8 takes verbatim

The user chose **Option B (Checklist)** on 2026-09-21 and
`plugin/JellyfinMod/Configuration/configPage.html` was rebuilt as it: a persistent readiness rail
in pipeline order is the navigation, one section shows at a time, and indexers and quality profiles
are edited in a sheet. It is one file — markup, one `jfmod-settings` stylesheet and the vanilla
wiring the page already had — and it covers the ten sections above **plus** the Interface section
and the retention preview and latest run, none of which the page had any UI for before.

This is the reason Option B was chosen, so S8 reimplements the section *bodies* in React against
the same DTOs and takes the rest as it stands:

| Piece | Where in the file | Note |
| --- | --- | --- |
| The `jfmod-settings` stylesheet | `<style id="jfmod-settings-style">` | Two blocks: the shared `jfmod-` vocabulary (state pill, chip, notice, secret, list row, ordered row, group, key/value list) and the Option B layer (rail, section, sheet). Move it to a `.scss` the fork imports and change nothing but the delivery. Every size is `em`; there is no flex/grid `gap` and no `display: contents` (UX §13 W11); the amber attention state is the theme's star token and every dot repeats itself in words, so nothing is said by colour alone. |
| `BLOCKER_SENTENCES` and `BLOCKER_SECTIONS` | the script's copy block | The six `Settings/Acquisition` blockers as one sentence each, plus which section owns the fix. The rail head, the Grabbing refusal and S10's step 5 all read this one map; a blocker must never be shown as a bare code again. |
| `PAUSE_SENTENCES`, `PATH_SENTENCES` | the same block | Automation `pausedReasons`, and the path-mapping and import-probe codes, as sentences. |
| `CONFLICT_MESSAGE` and `fail()` | the script | Every 409 renders as an inline notice **in the section that refused**, carrying the server's own title plus a Reload that re-reads and clears it. |
| The secret component | `renderSecret`, `secretChange`, `secretXmlValue` | `Configured` with Replace and Clear; Clear becomes a pending *Will be removed on save* with Undo; and the two write shapes the API actually wants — `{action, value}` for the typed endpoints, `''` / `__clear__` for the XML plugin configuration. The page never receives, holds or logs a value. |
| The section markup | each `<section class="jfmod-check-section">` | Eyebrow, `h2` with `tabindex="-1"` so navigation can put focus on it, state pill, header-action slot, notice slot, `jfmod-group`s with quiet subheadings, footer with Save, the revision line and **Next: … →**. |
| The sheet | `openSheet` / `closeSheet` | About sixty lines, owned rather than riding `dialogHelper`: first focus inside, Tab trapped, Escape and Back close it and return focus to the row's Edit button. It sits in the fork's own dialog z-index band (999998/999999) so it covers the app bar instead of sliding under it. |
| The rail and `summarise()` | `SECTIONS`, `summarise`, `renderRail` | One case per area turning the DTOs into a state kind and one line of text. When `GET /Settings/Overview` lands it should return exactly these, and `summarise()` becomes the client-side fallback rather than the source. |

What the mockup asked for and the page could not honour, so S8 knows what is still open:

- **No TMDB Test and no *Test all* indexers.** Neither endpoint exists; both are S7 work.
- **No "· since <date>" on a secret.** The DTOs carry `apiKeyConfigured` / `passwordConfigured` /
  `*Ref` and never when the secret was stored. The component omits the date; add `secretSetAt` in
  S7 if it is wanted back.
- **No `#section=` deep link.** The Dashboard owns the hash (`#/configurationpage?name=JellyfinMod`),
  so the page keeps the chosen section in `sessionStorage` instead. S8 owns its own route and can
  put the section in the URL as the mockup does.
- **Units live in labels, not overlaid on the field.** The mockup's `jfmod-unit` overlays a stock
  `emby-input` whose padding the page does not own.
- **"Make default" is a `PATCH /Settings/Acquisition`,** not a per-profile endpoint.
- **One implementation trap worth carrying forward:** `emby-input`'s legacy `createdCallback`
  returns early when the element already carries the `emby-input` class, which leaves it without
  its label element and makes `attachedCallback` throw. Build stock inputs without that class and
  let the element add it on upgrade.

Where Jellyfin's own TMDb settings are separate: the host's TMDb metadata provider
(Dashboard → Plugins → TMDb) has its own key handling, language and "include adult" options and
is what scans and refreshes use. JellyfinMod's discovery token is a different credential for a
different purpose, so titles, posters and languages can disagree between a discovery result and
the item Jellyfin later creates. The Discovery section says so and links to the host page; Phase 7
does not share the key.

## 6. Native Prowlarr support

One Prowlarr base URL and API key; the plugin imports and keeps in step Prowlarr's torrent
indexers as ordinary JellyfinMod indexers, each pointed at Prowlarr's per-indexer Torznab feed.
Prowlarr's API (consulted through Context7 on 2026-09-20: `GET /api/v1/indexer`,
`GET /api/v1/indexer/{id}/status`, `GET /api/v1/system/status`, `GET /api/v1/health`,
`X-Api-Key` header or `apikey` query, the per-indexer Newznab/Torznab endpoint) is the contract;
observed behaviour of the disposable Prowlarr in S1 wins over documentation.

| Aspect | Proposed first slice |
| --- | --- |
| Record | `ProwlarrSource`: `Id`, `Name`, `BaseUrl`, `ApiKeySecretRef`, `Enabled`, `SyncIntervalMinutes` (360), `LastSyncAt`, `LastSyncOutcome`, `LastError`, `ConsecutiveEmptySyncs`, `Revision`. One source in the first slice. `AcquisitionIndexer` gains `ManagedBy` (`manual` / `prowlarr`), `ProwlarrSourceId?`, `ProwlarrIndexerId?`, `ProwlarrRemovedAt?`, `AdminOverridesJson`. |
| Secret | Stored once in the `0600` store; synced indexers hold no key; the Torznab client resolves it through the source, so rotating it once rotates every feed; it is sent as the Torznab `apikey` parameter only to the source's own host. |
| Sync | `GET /api/v1/indexer`; keep `protocol == "torrent"` and `enable == true`; per indexer: name (suffixed with the source name on collision), `BaseUrl = <prowlarr>/<prowlarrIndexerId>/api`, categories = the movie and TV trees intersected with advertised `capabilities.categories`, priority from Prowlarr's `priority`, `DownloadHosts` = the Prowlarr host plus the hosts of `indexerUrls` when `supportsRedirect` (the Phase 4 no-redirect client host-checks every hop). Then the existing `t=caps` verification per synced indexer; a failure leaves it disabled with `LastError`. |
| Removal and disable | Missing from Prowlarr → disabled with `prowlarr_removed`, kept 30 days (grabs keep the source name), then deleted. Disabled in Prowlarr → disabled locally. `status.disabledTill` → the Phase 6 breaker opens until then. Re-appearing → re-enabled unless the administrator disabled it locally. |
| Overrides | Per synced indexer the administrator may change only enabled, minimum interval, daily budget and seed minimums; a sync never overwrites those. |
| Rate limits | Phase 6 per-indexer interval, budget and breaker apply unchanged; Prowlarr's own limits and 429 trip the same breaker; sync is one request per run plus one `t=caps` per changed indexer. |
| Fail-closed | A sync error changes nothing. An HTTP 200 with zero torrent indexers disables synced indexers only after two consecutive empty syncs at least one hour apart. A body missing `id`, `name`, `protocol` or `enable` aborts with `prowlarr_schema`. `http`/`https` only, no userinfo or query in the base URL; TLS errors are errors. A sync never enables what the administrator disabled. |
| Test | `POST /Settings/Prowlarr/Test`: `system/status`, `health`, count of enabled torrent indexers; codes `unauthorized`, `unreachable`, `timeout`, `prowlarr_schema`, `no_torrent_indexers`. |
| Scheduling | `IScheduledTask` `JellyfinModProwlarrSync`. **As built (2026-09-24, S9-R1):** the task wakes every 15 minutes and syncs each enabled source whose own `SyncIntervalMinutes` (default 360, at least 15) has passed since its last sync. Routes carry the source id (see the API contract). |
| Capability | `acquisition.prowlarr`. |

Prowlarr's "applications" push is not used; JellyfinMod is not one of those applications and a
pull model keeps the API key on our side only.

## 7. First-run wizard

Administrator-only; ordered; each step blocked until its connection test passed for the current
revision; resumable because its state is derived from the readiness checks the product already
enforces, not from stored progress.

| Step | Passes when | Refuses |
| --- | --- | --- |
| 1 Discovery | TMDB token configured and `Discovery/Test` succeeded for the current revision; or no token and Jellyfin's built-in TMDb connection available (P1.FU13, no test needed) | Continuing without a passing test of a saved token, or with no token and no Jellyfin connection |
| 2 Indexers | At least one enabled indexer with verified capabilities, typed by hand or synced | Continuing with none verified |
| 3 Download client | Client saved, `Test` verified, destination checks passed, at least one path mapping verified, `TestImportPath` returned `linked` for the target library root. **As built (S7, recorded here 2026-09-24, P7-R3):** `Setup/State` checks the selected client is enabled and verified and every mapping verified; `TestImportPath`'s result is not persisted, so the server cannot require `linked`, and the wizard runs the probe itself | A download directory inside any library root (`destination_inside_library`), on another filesystem (`destination_not_same_filesystem`, `cross_filesystem`), an unverified mapping |
| 4 Quality profile | At least one profile and a default selected | An empty profile, a cutoff outside the allowed qualities |
| 5 Enable | `PATCH /Settings/Acquisition` with `enabled: true` succeeded | The existing 409 `acquisition_not_ready` with blockers, shown verbatim |
| 6 Optional | Retention mode and days, automation (off by default), the interface takeover | Enabling automation while acquisition is disabled |

**Order changed 2026-10-15 (P6.FU1, user: "Then you should reorder and put Prowlarr before Download Client"):**
Indexers is step 2 and the Download client step 3, so the Prowlarr saved with the indexers can offer its own download
clients to the client step ("Found in Prowlarr", [UX.md](UX.md) §12.2; research in
[design/service-discovery.md](design/service-discovery.md), option 1). `Setup/State`, the wizard, the settings area and the
Dashboard page list the steps in this order.

Server side: `GET /Setup/State` returns steps with `status` (`done` / `pending` / `blocked`),
reasons, `completedAt` / `dismissedAt`; `POST /Setup/Dismiss`. Web side: an administrator whose
state is neither complete nor dismissed sees a banner on the mod Home linking to
`/catalog/settings/setup`; the app never redirects by itself. The wizard reuses the settings
sections' forms and Tests. On TV it is reachable and navigable by D-pad with Back; data entry is
verified on desktop and mobile.

## 7.1 Trakt — verify and keep compatible

Requested by the user on 2026-09-20: *"if the Trakt plugin is installed, use it to report watched
state and current-view tracking."* **Only the Q16 indicator is implemented (§7.1.3, 2026-09-25); the rest is a plan.**

The honest answer is smaller than the request implies, so it is worth stating before the detail.

### 7.1.1 What the stock Trakt plugin already does

Established from `jellyfin/jellyfin-plugin-trakt` on 2026-09-20, not from memory:

- Its `ServerMediator` subscribes to the **server's own** events: `ISessionManager`'s
  `PlaybackStart`, `PlaybackProgress` and `PlaybackStopped`, `IUserDataManager`'s `UserDataSaved`,
  and the library's `ItemAdded` / `ItemUpdated` / `ItemRemoved`.
- It scrobbles a watch when `PlaybackStopped` reports `PlayedToCompletion`; short of that it sends
  a paused state at the current percentage. It acts only for users who have Trakt credentials and
  have scrobbling enabled, and only for movies and episodes.
- `SyncFromTraktTask` runs the other way: it writes watched state, play counts, last-played times
  and playback positions **from** Trakt **into** Jellyfin user data through
  `IUserDataManager.SaveUserData`. Items that are not in the local library are skipped.

**Therefore the JellyfinMod interface has nothing to report to Trakt, and must not try.** Trakt
never sees a browser. It sees Jellyfin's server-side events, which are raised because a client
used Jellyfin's ordinary playback session and user-data APIs. The mod interface already does
that, because it embeds upstream's `playbackManager` and the upstream `video` route unchanged
(§3.3) rather than reimplementing playback.

So Phase 7.1 is scoped to **verify and keep compatible**. Any task here that starts with "send"
or "report to Trakt" is the wrong task: a second scrobbler would double every play.

### 7.1.2 What the new interface must keep doing

Each of these is upstream behaviour the mod interface inherits; the work is proving it still
holds once the mod entry, shell and Stage B pages are in front of it, not building it.

| Behaviour | Why Trakt depends on it | Where it comes from |
| --- | --- | --- |
| Playback session reporting (`POST /Sessions/Playing`) | Raises `PlaybackStart`; without it a play never begins on Trakt | upstream `playbackManager` |
| Progress ticks (`POST /Sessions/Playing/Progress`) | Drives the paused/progress state and the resume point | upstream `playbackManager` |
| Stop reporting (`POST /Sessions/Playing/Stopped`) with an accurate position | `PlayedToCompletion` is what turns a play into a scrobble | upstream `playbackManager` |
| Mark played / unplayed | Raises `UserDataSaved`, which the mediator also listens to | upstream item context menu and detail actions |
| Resume points | Written as user data; read back by `SyncFromTraktTask` | upstream |

The risk is not that these are missing today — the S1 spike played a movie and an episode through
the mod router — but that a Stage B page reimplements a detail action with its own API call and
quietly drops one. The acceptance below is written against that risk.

### 7.1.3 Detecting the plugin, and what to show

- **Detection is server-side.** `GET /Plugins` requires elevation, so an ordinary user's browser
  cannot ask whether Trakt is installed. If any surface needs to know, the JellyfinMod plugin
  reports it: a `trakt` block in Health carrying `installed`, `version` and `configuredForUser`,
  derived from the host's own plugin list. The plugin's id must be read off an installed copy
  rather than hard-coded from documentation, which does not publish it.
- **Superseded 2026-09-24 by the user's answer to Q16:** the detail page shows a small Trakt indicator when the
  plugin is installed and the title has Trakt history (§7.1.6). Built 2026-09-25 as described under *Q16 as built*
  below. The proposal it replaces is kept for the record:
- ~~**Proposed surfaces: none in the first slice.**~~ Trakt state is not JellyfinMod state, and the
  detail page already shows Jellyfin's watched state, which is what Trakt reads and writes. A
  Trakt badge would be a second source of truth for the same fact. The proposed first slice shows
  nothing and only guarantees that scrobbling keeps working.
- **Absent or unconfigured plugin: nothing happens, visibly.** No error, no console noise, no
  banner, and above all no effect on playback. The interface never waits on a Trakt answer before
  starting a video. This is the same degradation contract as UX §14.

#### Q16 as built (2026-09-25)

**What "the title has Trakt history" honestly means.** The stock Trakt plugin has no history endpoint of its own, and
JellyfinMod must never read that plugin's stored tokens or call Trakt itself (a second Trakt client would be a second
source of truth and would handle someone else's credentials). What JellyfinMod can see is the plugin's
`SyncFromTraktTask` writing Trakt's history *into* Jellyfin: `IUserDataManager.SaveUserData(…, UserDataSaveReason.Import)`
(read in its source at tag `v31`). So the indicator means **"watch history for this title arrived from Trakt for you"**,
observed when Jellyfin raises `UserDataSaved` with reason `Import` while the Trakt plugin is active **and the host is
running its import task** — Jellyfin's own NFO parser also saves with `Import` (`BaseNfoParser`, when an NFO user for
watch data is configured), so an `Import` alone proves nothing about Trakt (review P2-1, 2026-09-26). Titles synced
before JellyfinMod started observing show the indicator after Trakt's next sync touches them (the task only saves an
item whose state changes, so a title already in sync is touched when its Trakt state next changes).

- **Detection.** `TraktPluginState` reads the host's own `IPluginManager.Plugins` for id
  `4fe3201e-d6ae-4f2e-8917-e12bda571281` (the `guid` of the plugin's `build.yaml`; the installed copy's `GET /Plugins`
  entry reports the same id — Q16 evidence). Only an `Active` copy counts: disabled, uninstalled, waiting for a restart
  (`Restart`), unsupported or failed copies do not. `configuredForUser` from the plan above is **not** built: knowing
  whether a user has linked Trakt would mean reading the Trakt plugin's configuration, which the design rules out.
  `TraktPluginState.IsImporting()` asks the host's `ITaskManager.ScheduledTasks` whether the task with
  `Key == "TraktSyncFromTraktTask"` is `Running` — host state only. Both lists are copied before they are read, and a
  read that fails answers "not installed" / "not importing".
- **Recording.** `TraktObservationListener`, an `IHostedService` separate from `RetentionEventListener`, subscribes to
  `UserDataSaved`; for a `Movie` or `Episode` saved with `Import` while the plugin is active and its import task runs
  (anything else — an NFO import, say — neither records nor removes a row) it queues the user and
  item ids on a channel and one reader writes them through a scoped `ModDbContext`, in batches of up to 200, after
  `DatabaseInitializer` is ready (a minute at most, then the batch is dropped with a warning). An import whose data is
  played or carries a resume point upserts the row; an import with neither (Trakt reporting the title unwatched)
  removes it. **Departure from the settled design:** a play count alone does not count — the plugin's "unwatched"
  import clears `Played` and leaves Jellyfin's own play count untouched, so a count proves nothing about Trakt. Rows
  are pruned: `ILibraryManager.ItemRemoved` takes a movie's or episode's own rows and a season's or series' episode
  rows, and users that no longer exist lose theirs at start and every five minutes (the host raises no deletion event a
  plugin can rely on; the `RetentionEventListener` pattern). On stop the listener stops taking events and writes what
  is already queued, bounded by the host's stop token. Logs carry ids at most, never user-data values.
- **Data.** One table, `TraktObservations` (`UserId`, `JellyfinItemId`, `SeriesId`, `SeasonId` read off the episode,
  `FirstSyncedAt`, `LastSyncedAt`), unique on (`UserId`, `JellyfinItemId`), one self-contained migration
  `PhaseSevenTraktObservations`, generated with the repository's `dotnet-ef` (9.0.11 against EF Core 10.0.11; it warns
  about the version and generates correctly) and regenerated after rebasing onto the retention migrations. A new
  migration makes this plugin **0.1.0.1** (`build.yaml`, changelog). Downgrading to 0.1.0.0 (older image, the newer
  plugin folder removed) leaves `TraktObservations` as an orphan table the older assembly ignores.
  *Superseded 2026-09-27 (user decision, once):* the Trakt indicator ships as a republished **0.1.0.0**, over the
  build of 2026-09-25. The image replaces an installed 0.1.0.0 only with a later build of it (plugin `ea519c2`;
  in-place upgrade in `evidence/live-p4-p6/README.md`).
- **API.** Health gains `Trakt: {Installed, Version}` — `Version` for administrators only — and the capability
  `trakt.history`;
  `GET /JellyfinMod/Trakt/Items/{itemId}` (`[Authorize]`, any signed-in user) answers `{installed, hasHistory,
  lastSyncedAt}` for the signed-in user only, 404 for an item the user cannot see (`ILibraryManager.GetItemById<T>(id,
  user)`, the host's own visibility check) before anything else, and a season or series answers for its episodes the
  user can still see. [API.md](API.md#trakt-indicator-phase-7-q16).
- **Web.** `TraktIndicator` (`components/TraktIndicator.tsx`, `traktIndicator.scss`, `api/traktApi.ts`,
  `constants/trakt.ts`) has its own mount, `jfmod-traktMount`, the first child of upstream's `.detailSectionContent`,
  created by `integration/nativeEntryDetails.js` only for a native movie, episode, season or series page — so it
  shows on a title with no catalog entry, and an empty mount takes no space. It asks
  `GET /JellyfinMod/Trakt/Items/{id}` only when Health lists `trakt.history` and reports `Trakt.Installed` (read by
  `getPluginHealth` as `traktInstalled`), so without the Trakt plugin a detail page sends no Trakt request at all, and
  it renders only when the answer says `installed` and `hasHistory`: a primary-coloured "Trakt" chip (card radius, em
  sizes) and "Watch history synced · <date>", with `role="note"`, `title` and `aria-label` "Watch history synced from
  Trakt · <date>". `retry: false`; any error, an older plugin or no Trakt plugin renders nothing. It is not a control:
  nothing in it is focusable. It sits below the button row a TV's focus starts on, so arriving never moves what is
  focused. No upstream file changed; §3.2 is unchanged.

### 7.1.4 Retention, which is where the two actually meet

Watched state lives in Jellyfin's user data, attached to the `BaseItem`. Retention deletes the
media file and the item, so that user data goes with it — but the Trakt history was written when
the title was watched and is unaffected. Nothing is lost on Trakt's side and nothing is
duplicated, because retention never replays anything.

Two consequences worth stating plainly:

- `SyncFromTraktTask` skips items that are not in the library, so a reclaimed title is simply not
  considered. It does not error and does not resurrect anything. The JellyfinMod entry stays as
  the placeholder it already is.
- If the title is re-acquired later, the same task will mark it watched again from Trakt. That is
  correct, and it is also the more interesting interaction: **Trakt can now be the thing that
  tells Jellyfin a title was watched**, including watched somewhere else entirely. JellyfinMod's
  retention reads Jellyfin's user data, so a watch that arrived from Trakt would start a retention
  window exactly as a local watch does. That is arguably right, and it is certainly a behaviour an
  administrator should be told about rather than discover. It is open question 14 below.

### 7.1.5 Acceptance

Real browser against the acceptance instance with the Trakt plugin installed and authorised for
the test user, plus one run with it uninstalled. No fixture left behind.

- A movie played to the end in the mod interface produces a Trakt scrobble; the same movie played
  to roughly half and stopped produces a paused state and no scrobble. Verified by Trakt's own
  history for the test account, not by reading Jellyfin's logs.
- An episode does the same.
- Mark played and mark unplayed from the mod detail page each move Trakt's watched state.
- A resume point set in the mod interface survives a reload and is the one Jellyfin reports.
- The network log for a full play shows exactly one `Sessions/Playing`, progress ticks, and one
  `Sessions/Playing/Stopped` — no duplicate session reporting from any mod surface.
- With the Trakt plugin uninstalled: every one of the above still plays, marks and resumes
  correctly, with no error toast, no uncaught exception and no failed request.
- Retention: a watched title reclaimed by retention leaves its Trakt history intact, its
  JellyfinMod entry present as a placeholder, and `SyncFromTraktTask` completing without error.
- Desktop, mobile and both TV layouts, since playback reporting is the same code in each.

**Q16 indicator acceptance (2026-09-25).** With the stock Trakt plugin 31.0.0.0 installed through the Dashboard catalog
of a disposable container and a stand-in `api.trakt.tv` over real HTTPS: after the plugin's own device authorization
and `SyncFromTraktTask`, Jellyfin's user data for a generated movie and episode is played through `Import`, JellyfinMod
records it, and the indicator shows on the movie, the episode, its season and its series in desktop, mobile 390 px,
TV 1920×1080 and TV 1280×720 (Chromium, then Google Chrome); not on titles without an import, never for a second user;
not focusable and the TV's D-pad walk unchanged; with the plugin disabled and then uninstalled it disappears and nothing
errors. On the acceptance instance (no Trakt plugin) nothing shows, nothing fails and the detail pages' geometry and D-pad
walk equal the released build's. Evidence: *Q16 evidence* below.

#### Q16 review fixes (2026-09-26)

The Fable-high review of Q16 found one P2 and seven P3 items plus a downgrade check; all are fixed, the branches are
rebased onto plugin `master` `11f0a67` and web `jellyfin-mod` `be9b812da6`, and nothing is pushed. The fixes were
folded into the commits they belong to, not stacked (each commit stands on its own); the pre-review branches are kept
as `p7-q16-backup-pre-review` (on the old bases) and `p7-q16-pre-review-rebased` (replayed onto the new ones, so
`git diff p7-q16-pre-review-rebased p7-q16` is exactly the fix delta).

- **Plugin `p7-q16`:** `dd2f4e0` rename, `720d84d feat(trakt,p7.q16)` — P2-1 an import is recorded or removed only
  while the host's `TraktSyncFromTraktTask` is `Running` (`ITaskManager.ScheduledTasks`), so an `Import` from any other
  source (an NFO refresh) changes nothing; P3-1 Health's `Trakt.Version` for administrators only; P3-3 the plugin and
  task lists are copied and an error reads as "not installed" / "not importing"; P3-4 the observation queue is drained
  on stop, bounded by the stop token; P3-5 rows are pruned on `ItemRemoved` (a movie or episode its own rows, a season
  or series its episodes') and for users that no longer exist, at start and every 5 minutes. `97074b6 test(e2e,p7.q16)`
  covers each of these on the real plugin host; `2018335 build(release,p7.q16)` P3-7 version **0.1.0.1**; `6420b45
  docs(image,p7.q16)` README *Troubleshooting*: the one start-up repository 503 is harmless upstream timing. The Trakt
  migration `20260925104923_PhaseSevenTraktObservations` is still the last one (the retention fixes since added none).
- **Web `p7-q16`:** `f3eb2040f1` rename, `4cd62ccceb feat(trakt,p7.q16)` — P3-2 `getPluginHealth` returns
  `traktInstalled` and the indicator asks `Trakt/Items` only when Health lists `trakt.history` and says Trakt is
  installed; the mount exists only on Movie, Episode, Season and Series pages. `5f2e8e4934 test(e2e,p7.q16)` P3-6
  `fresh-env.sh` defaults to `capische/jellyfin-mod:0.1.0.0`; `log-errors.sh` lists ERR/FTL lines less the start-up
  repository 503 before `Core startup complete` and less two upstream socket lines (below). `101682729d` adds the
  runner steps `nfo`, `logs`, `downgrade` and `fresh-env.sh downgrade <image>`.

**Build.** Web bundle **`a21d1547277d`** (web commit `7c0b6d5ee3`, kept as local branch `p7-q16-bundle-src`: the
rewrite after it changed only `scripts/jellyfinmod-e2e/standins/log-errors.sh`, so `src/` equals the branch tip's),
plugin **0.1.0.1**, `JellyfinMod.dll` sha256 `80ab1532f8a7f869…`, `jellyfinmod-web.zip` `582a1e66fcf905b5…`, image
**`jellyfinmod-q16:candidate` `e2d7ed995b6f`** on the test host.

**Suites (test host, SDK 10 offline, `q16-run-all.sh` on `q16-src` = plugin `6420b45`):** all **13** `exit=0`,
`PhaseTenRetentionIntegration` and `PhaseFourIntegration` included (`evidence/p7-q16/review/suites/`).

**Disposable container** (image `e2d7ed995b6f`, Trakt 31.0.0.0 from the catalog, stand-in `api.trakt.tv`; evidence
`review/live-rebased.json`): setup 6/6, install 5/5 (Health `0.1.0.1`, bundle `a21d1547277d`), authorize 4/4, sync
14/14 + INFO (the ordinary user's Health without `Trakt.Version`, the administrator's with it), `nfo` 8/8 + INFO (the
refresh read both `.nfo` files while the task was idle; nothing recorded or deleted; a real sync afterwards recorded),
indicator present Chromium desktop + TV 1080 34/34, uninstall 3/3, indicator absent Chromium desktop + TV 1080
**63/63** with no `Trakt/Items` request on any page (the earlier `ERR_ABORTED` did not recur), `logs` 1/1, downgrade to
`capische/jellyfin-mod:0.1.0.0` 3/3 (Health ok `0.1.0.0`; 30 migrations with the Trakt one last and its table left
as an orphan with its 2 rows; no ERR line). Torn down and proved gone (0 containers, 0 networks, state directory and
local secret copies gone, 38096 and 38130–38139 free; the one remaining `standins.mjs` belongs to
`jellyfinmod-live48096`).

**Found and classified: upstream socket errors.** The first `logs` run failed on 20 `[ERR] … Token is required. URL
GET /socket.` lines. A probe on the same container (`review/socket-probe.json`) signed in through the form, waited, and
signed out, first with the takeover off (stock Jellyfin Web 12.0.0 from the image), then on: both clients logged two
"Token is required" while a fresh page loads before sign-in and three "Invalid token" when a page stays open after a
sign-out — identical, so upstream (b). `log-errors.sh` now counts exactly those two `/socket` lines apart as
"upstream socket"; any other ERR on `/socket` is still reported. The re-run passed.

**28096** (acceptance; stop → copy the four files → start; retention read before and after each step: `enabled:
false`, 14 days, revision 49 throughout; users nata, oleksii, papa, vika; no Trakt plugin; no JellyfinMod title):
Health `0.1.0.1`, bundle `a21d1547277d`, takeover `patched`, `Trakt: {Installed: false}`, `trakt.history` listed, no
ERR/FTL at start. `degrade` against the committed 2026-09-25 baselines failed the **episode** geometry in all four
layouts in both browsers (overview 100–134 px lower). The episode page now shows JellyfinMod's version rows (the
series' catalog entry answers with that episode's version, rendered about 0.6 s after the page), which the 2026-09-25
runs did not. **A/B:** the released build (`backups/pre-q16/plugin`, bundle `ee34ba8ae7a3`) deployed the same way
showed the same episode positions (628/731/608/595) in 22/22 per browser, so the change is 28096's data since
2026-09-25, not Q16 — those runs are the fresh baselines `review/28096-released-baseline-rebased-<browser>.json`. The
Q16 build redeployed and run against them: **37/38 in each browser**; the one row is the known TV 1080 movie walk,
geometry equal and walk entry 6 alone differing ("Keep" in the released build, "Keep indefinitely" in this one —
retention's `10ddea6478`, not Q16). The container's ERR lines during these runs were the upstream socket line only.
28096 is left on the Q16 build.

**Codex review fixes (2026-09-26/27).** The Codex (`gpt-6-astra`, high) review of that delta found one P2 and six P3
items; all are fixed and folded into their commits (pre-fix tips kept: plugin `6420b45`, web branch
`p7-q16-pre-codex-fix` `153907955c`). Plugin `c429873 feat(trakt,p7.q16)`: P2 an observation for a row deleted
earlier in the same batch reuses that tracked entity (its state restored to `Modified`) instead of saving the delete;
P3 an observation is written only while its item and user exist, and rows of items that no longer exist are removed on
every twelfth user check (hourly); P3 `TraktPluginState` filters the workers by `TraktSyncFromTraktTask` before reading
the one `State`, inside the `try`; P3 `StopAsync` waits for the cancelled tasks bounded by the host's stop token.
`71274fa test(e2e,p7.q16)` adds unwatched → watched and removal → re-import in one batch, a late import of a removed
item, the periodic check, and a task whose `State` throws. Web `283eb4abb7 feat(trakt,p7.q16)`: the indicator asks
`Trakt/Items` only while the latest Health read succeeded (`isSuccess`), so a failed refresh over a cached
`traktInstalled: true` stops it. `17353c44bf test(e2e,p7.q16)`: `log-errors.sh` allows exactly one repository error per
start, before `Core startup complete`, and only with the exact level, logger and URL and the next line exactly
`HttpRequestException: … 503 (Service Unavailable).`; a second one, another status or a `503` in a stack is reported
(checked on synthetic logs with macOS awk and the host's mawk).

Build: plugin `5b2c969`, `JellyfinMod.dll` `aeadfbb322f7b12c…`, bundle **`41cd7dbe7d8d`** (web `2d529509b5`),
`jellyfinmod-web.zip` `a31ff1428caa5c64…`, image `jellyfinmod-q16:candidate` `d58a3b54a8d6`. Suites on `q16-src` =
plugin `5b2c969`: all 13 `exit=0` (`review/suites/*-codex-fix*`), and after the web rebuild
`PhaseSevenTraktIntegration` and `PhaseSevenTakeoverIntegration` (with the new zip) again `exit=0`
(`review/codex-fix/`). tsc and feature eslint silent. 28096: `backups/q16-package` replaced, stop → copy the four
files → start, healthy, no ERR/FTL at start; before and after: Health `0.1.0.1`, `patched`, `Trakt: {Installed:
false}`, `trakt.history`, retention `enabled: false`, 14 days, revision 49, users nata, oleksii, papa, vika, no
JellyfinMod title, device count unchanged; bundle `a21d1547277d` → `41cd7dbe7d8d`. `degrade` against the
2026-09-26 released baselines: **37/38 in Chromium and in Chrome**, the one row the known TV 1080 movie walk (geometry
equal, walk entry 6 alone: "Keep" → "Keep indefinitely", retention's). The container logged only the upstream
`/socket` "Token is required" lines during the runs.

**Next.** A Codex re-review of this delta, then the Sonnet-high verification from
`.claude/briefs/verify-q16.md` (ids updated), then push and merge.

#### Q16 evidence — 2026-09-25

Built on the merged retention tips — plugin `master` `348168b`, web `jellyfin-mod` `6b13699fd8` — as plugin
`p7-q16` (`feat(trakt,p7.q16)`, `test(e2e,p7.q16)`) and web `p7-q16` (`feat(trakt,p7.q16)`, `test(e2e,p7.q16)`, this
docs commit). Web bundle **`6e30f5418c77`** (web `283a0896e0`), `JellyfinMod.dll` sha256 `e2a90c5d453b06fc…`, plugin
0.1.0.0 with zero warnings; tsc, feature eslint and stylelint silent; §3.2 "matches the 22 upstream files" (no
upstream file changed). The migration was regenerated after the rebase, on top of the seven PhaseTen migrations.
Evidence files: [`evidence/p7-q16/`](evidence/p7-q16/) (`live.json`, `28096-degrade.json`, the released baselines,
`shots/`, `suites/`, `container-log-excerpt.txt`); no LAN address, host path, token or id in any of them.

| Step | Result |
| --- | --- |
| Plugin suites, test host, SDK 10 offline (`q16-run-all.sh`, own `q16-src`) | **All twelve pass** on the rebased source, `PhaseSevenTraktIntegration` included: migration on top of the released schema (rows kept, unique index, integrity), 401 anonymous, 404 hidden or unknown item, `installed:false` without the plugin, with it pending a restart and disabled, recording from real `UserDataSaved` events with `Import` only (six other reasons and a history-less import ignored, a resume point recorded), series and season aggregation, a hidden episode stops counting, one row per user and item, an unwatched import removes the row, a 300-item burst recorded in full, per-user isolation, persistence across a restart, no listener warning. Before the rebase `PhaseThreeIntegration` failed once (a 5 s wait, while the host was also building the image) and passed on two immediate re-runs and in the rebased run: host load, not Q16 (`suites/pre-rebase-phase-three-flake.txt`) |
| Live: image from the release context (`jellyfinmod-q16:candidate`), disposable container on 38096, `fresh-env.sh` with `JFMOD_TRAKT=1` | Stand-in `api.trakt.tv` over real HTTPS (`--add-host` + the run's own CA, like TMDB); fixture media generated by the image's ffmpeg (`stage-trakt`: two movies with `[tmdbid-…]`, one show with `[tvdbid-…]`, S01E01, S01E02, S02E01) |
| setup, install (Chromium) | 6/6, 5/5. The catalog offers Trakt **31.0.0.0** (`targetAbi` 12.0.0.0, *Jellyfin Stable*); Dashboard → Plugins → All → Trakt → **Install**: the server downloaded it (`Restart` pending), and after a restart `GET /Plugins` on the installed copy reports **id `4fe3201ed6ae4f2e8917e12bda571281`**, 31.0.0.0, `Active` — the id JellyfinMod uses; Health `Trakt: {Installed: true, Version: "31.0.0.0"}` |
| authorize | 4/4: `POST /Trakt/Users/{id}/Authorize` (the plugin's own API), the code approved on the stand-in, `PollAuthorizationStatus` `isAuthorized: true`; the stand-in saw `POST /oauth/device/code 200`, `/oauth/device/token 400` then `200`, every call with the plugin's API key and version |
| sync | 13/13 and one INFO. "Import watched states and playback progress from trakt.tv" completed; the stand-in served `GET /sync/watched/movies`, `/sync/watched/shows`, `/sync/history/movies`, `/sync/history/episodes`, `/sync/playback/movies`, `/sync/playback/episodes`, all authorized; Jellyfin's database has the movie and S01E01 **played** for the administrator only; JellyfinMod `hasHistory: true` for the movie, S01E01, season 1 and the series and `false` for the unwatched movie, S01E02, S02E01 and season 2; the second user `false` everywhere; anonymous 401, unknown 404. **INFO (upstream):** until a restart, Jellyfin 12.0.0's API kept serving the pre-import user data (`Played: false`) although its database had the import; after a restart it reports both played (checked). Not JellyfinMod's: the plugin reads neither |
| Indicator present — four layouts × two users (Chromium 153.0.8010.12, Chrome 153.0.8010.53) | **67/67 on Chromium, 67/67 on Chrome.** Desktop, mobile 390 px, TV 1920×1080, TV 1280×720: the administrator's movie, episode, season 1 and series show "Trakt Watch history synced · <date>" (title and label "Watch history synced from Trakt · <date>"), 0.9 em of the root, first in the content section, inside the viewport, nothing focusable; the three negative controls and every page of the second user show nothing (empty mount, height 0); on TV the D-pad walk from Play never lands on it; no failed Trakt or Health request and no page error (the ordinary user's `403` on `/JellyfinMod/Queue` is the queue's admin-only design, listed as benign). Screenshots `shots/*-admin-{movie,series}.png` |
| Disable (Dashboard → Enable plugin off) | Jellyfin 12.0.0 answers a disable with `Restart` and greys the switch out until a restart (upstream); JellyfinMod reports `Installed: false` at once. The first two runs of this step were runner errors (it expected `Disabled`, then clicked the greyed switch; both NOT VERIFIED rows are in `live.json`); corrected, 5/5 including `Disabled` after a restart. Indicator absent: **69/69 Chromium, 69/69 Chrome** while `Restart`, and again 69/69 each after the restart; the TV D-pad walk equals the walk with the indicator shown, in both browsers |
| Uninstall (Dashboard → Uninstall → confirm, restart) | 3/3: no Trakt in `/Plugins`, Health `Installed: false`; indicator absent **69/69 Chromium, 69/69 Chrome** |
| Container log | No WRN/ERR from `TraktObservationListener`; two `[ERR] … accessing the plugin manifest: http://localhost:8096/JellyfinMod/Repository` at container starts, from the image's repository registration racing the server's own start — not Q16 code, recorded for a separate look (`container-log-excerpt.txt`) |
| 28096 degradation (no Trakt plugin), four layouts, Chromium and Chrome | Baseline on the released build `ee34ba8ae7a3` first: 22/22 in each browser (no mount, no Trakt request); a second Chromium baseline showed the lazy rows below the overview (Next Up, Seasons) end at different heights between two loads of the same page, so only the header, genres and overview positions are compared. Backed up (`backups/pre-q16`: the four package files, `config/data/jellyfinmod`, the web root), stop → copy the four files → start; Health `6e30f5418c77`, takeover `patched`, `trakt.history`, `Trakt: {Installed: false}`, retention unchanged. **37/38 in each browser**: no indicator anywhere, the Trakt request answered 200 `installed:false`, empty mount of height 0, geometry equal to the released build in every layout, no failed request, no page error. The one FAIL per browser is TV 1080's movie D-pad walk: identical elements in identical order, but the Keep button's title now reads "Keep indefinitely" where the released build said "Keep" — retention's `10ddea6478`, merged before Q16, **not Q16** |
| 28096 restore | Stop, the four released files (byte-identical to `backups/s11-package-release`), `config/data/jellyfinmod` and the web root restored from `backups/pre-q16` (`diff -r`: equal), start: Health bundle **`ee34ba8ae7a3`**, takeover `patched` with the same patched hash as before, 22 migrations (no `TraktObservations`), retention `enabled: false`, 14 days, revision 49 — as before; users nata, oleksii, papa, vika; device count and hash equal to before (every runner session signed out); user data 5 143 of 5 143 rows equal (`userdata-db.mjs diff` exit 0); no JellyfinMod title |
| Cleanup | `fresh-env.sh down`: 0 containers, 0 networks, state directory gone, nothing listening on 38096 or 38130–38139, no Trakt stand-in, local secret copies gone (one `node standins.mjs` on the host belongs to another agent's run, port base 48110). Kept on purpose for the verifier: the image `jellyfinmod-q16:candidate` `7ea2c4597131`, `backups/q16-package` and `backups/pre-q16` on 28096, and the `q16-*` build directories on the test host |

### 7.1.6 Open questions this section adds

**Answered by the user directly on 2026-09-24** (question tool in the coordinating session; recorded here by S11):
Q14 **yes** — a watch imported from Trakt counts toward retention exactly like a local watch, and only watches
after the retention baseline count; Q15 **no** — reclaimed files are never reported to Trakt; Q16 — **show a small
indicator** on the mod detail page, in every layout, when the Trakt plugin is installed and the title has Trakt
history, implemented only after S11 passes. The retention-start warning (including Trakt-sourced windows) belongs to
the retention work (PHASE10), not to Phase 7. The original questions stay below, struck through.

14. ~~**Trakt-sourced watches and retention.**~~ **Answered 2026-09-24: yes.** Should a watch that arrived *from* Trakt — watched on
    another device, imported by `SyncFromTraktTask` — start a JellyfinMod retention window like a
    local watch (proposed: yes, because the user has watched it), or should retention count only
    watches observed on this server? Consumed by 7.1 and PHASE3's observation rules.
15. ~~**Reclaimed titles on Trakt.**~~ **Answered 2026-09-24: no.** Should reclaiming a file be reported to Trakt at all — for
    example removed from a collection list (proposed: **no**; Trakt tracks what you watched, not
    what you store, and JellyfinMod deliberately keeps the entry as the durable record)?
16. ~~**Trakt state on screen.**~~ **Answered 2026-09-24: a small indicator on the detail page.** Show nothing (proposed), or show a small indicator on the detail
    page when the plugin is installed and the title has Trakt history?

## Entry gates and dependencies

**Proposed, not user-approved.** Phase 7 work starts only after the current product passes live
acceptance:

1. The T18 real-window retention run has completed on the isolated instance and its checkpoint
   is recorded in PHASE3.
2. Phase 4 A8 is accepted on the isolated instance with the disposable Transmission.
3. The Phase 5 (I3–I9) and Phase 6 (M2–M9) live checklists are recorded as passed, including
   the browser matrices, with the Dashboard forms browser-verified.
4. The Phase 3 blockers T7–T10 remain green on the revision Phase 7 builds on; X1 (merged master
   SHA recorded) and X3 are in place; X4's Health fields land in S3 if still open.
5. The isolated compose change (§4.8) is applied and recorded without paths: the web bind mount
   becomes read-write and stays (decision 8). The coordinator makes this change; no agent edits
   the isolated compose.
6. A disposable Prowlarr on the test host, or the decision to use only the boundary server, is
   recorded (open question 9).
7. The runner's fixture cleanup covers every fixture type this phase creates before any Phase 7
   run touches the isolated catalog (decision 6).

## Data model and ownership

Use the existing SQLite database with new migrations; plugin configuration stays XML-serializable.

| Record | Minimum contents and invariants |
| --- | --- |
| `AcquisitionSettings` (existing row) | Gains `TmdbReadAccessTokenRef`, `DiscoveryRevision`, `DiscoveryVerifiedRevision`, `SeedProtectionSource` (`acquisitionClient` / `separate`), `SeedProtectionRpcUrl?`, `SeedProtectionUsername?`, `SeedProtectionPasswordRef?`, `SeedProtectionRevision`, `UiTakeoverEnabled` (**default true**, decision 7),
`WebBundleGraceDays` (14), `InterfaceRevision`, `SetupCompletedAt?`, `SetupDismissedAt?`. A one-time migration step imports the XML values and existing secret references and leaves the XML fields empty. |
| `ProwlarrSource` | As in §6; unique name; deleting it deletes its synced indexers unless a grab is active on one (409, like clients). |
| `AcquisitionIndexer` (existing) | Gains `ManagedBy`, `ProwlarrSourceId?`, `ProwlarrIndexerId?`, `ProwlarrRemovedAt?`, `AdminOverridesJson`. |
| Takeover state | Not in SQLite: `<plugin-data>/web-root/state.json` and the pristine copies, so a lost database never loses the restore source. |
| Web bundles | `<plugin-data>/web/<bundleId>/` plus `current` and `retained.json`. |
| History | `settings_changed` (admin, area, revision; no values), `prowlarr_synced` (counts), `interface_patched`, `interface_restored` (hashes). |

Ownership: the engine owns two files in the web root and everything under `<plugin-data>/web*`.
Settings endpoints own their rows; the Dashboard page becomes a client of the same endpoints.
Prowlarr sync owns only indexers with `ManagedBy = prowlarr`. The mod entry owns
`features/jellyfinmod/**` and `src/jellyfinmod.jsx`; no other web file.

## API contract

All routes under `/JellyfinMod`, camelCase, UTC ISO 8601; everything here except `Web/**` and
`Health` requires `Policies.RequiresElevation`. S1 publishes the DTOs in API.md with one example
each.

| Endpoint | Contract |
| --- | --- |
| `GET /web-mod/` and `GET /web-mod/{bundleId}/{**path}` (anonymous, outside `/JellyfinMod`) | Static serving per §4.5; 404 for unknown ids and paths; no directory listing. |
| `GET /Health` | Adds `revision`, `lastMigration`, `web` (§4.5); `capabilities` adds `ui`, `ui.web`, `ui.takeover`, `acquisition.prowlarr`, `settings.overview`, `setup`. |
| `GET /Settings/Overview` | `{ plugin: { version, revision }, web: <Health.web>, areas: [{ id, ready, blockers[], revision, lastRun? }], setup: <summary> }`. |
| `GET/PATCH /Settings/Discovery`, `POST /Settings/Discovery/Test` | `{ tokenConfigured, revision, source }` (`source` since P1.FU13: `token`, `jellyfin` or `none`, see [API.md](API.md) *Discovery*); PATCH takes `{ token: <SecretChangeRequest>, revision }`; Test answers `ConnectionTestDto` (with `source`; `?source=jellyfin` is the read-only diagnostic). |
| `GET/PATCH /Settings/SeedProtection`, `POST /Settings/SeedProtection/Test` | `{ source, rpcUrl?, username?, passwordConfigured, matchesAcquisitionClient, revision }`. |
| `GET/PATCH /Settings/Retention` | The XML-backed fields with the Dashboard's validation; Selected user without a valid user is refused (T13). |
| `GET/PATCH /Settings/Interface`, `POST /Settings/Interface/RestoreStock` | `{ takeoverEnabled, state, webRoot, bundleId, retainedBundleIds[], supportedServer, hostVersion, stockSha256, patchedSha256, patchedAt, patchedBy (`automatic` / `setting` / `bundle`; §4.6 says when each applies), blocker, recovery, revision }`; `patchedBy` and `patchedAt` are how an administrator sees that the takeover applied itself (decision 7). RestoreStock performs the restore row of §4.6 without changing the switch. |
| `GET/POST /Settings/Prowlarr`, `PATCH/DELETE /Settings/Prowlarr/{id}`, `POST /Settings/Prowlarr/{id}/Test`, `POST /Settings/Prowlarr/{id}/Sync` | Source DTO with `apiKeyConfigured`; sync outcome `{ code, seen, created, updated, disabled, removed, verified, failed[] }`, synchronous (200). **As built (S9, recorded here 2026-09-24, P7-R3):** the routes carry the source id; the first draft's id-less paths were never built. A `PATCH` that changes `baseUrl` moves the synced feeds in the same save and re-syncs at once (S9-R3). |
| `GET /Settings/Indexers` (existing) | Rows gain `managedBy`, `prowlarrSourceId`, `prowlarrIndexerId`, `prowlarrRemovedAt`, `breakerOpenUntil`. |
| `GET /Setup/State`, `POST /Setup/Dismiss` | `{ complete, dismissedAt, steps: [{ id, status, reasons[] }] }`. |

## Tasks and acceptance

| ID | Task and owner | Depends on | Required evidence |
| --- | --- | --- | --- |
| S1 | Decisions, spikes and contract | Gates 1–7 | Host static-serving facts, image web-directory writability, uninstall hook, boot-sharing choice, asset audit, swap spike, Prowlarr observed behaviour, DTOs |
| S2 | Mod bundle entry and shell (Stage A); option (a) | S1 | Built browser: every stock screen reachable through the shell; plugin off → stock; stock entry unchanged |
| S3 | Plugin-served bundle (option b) | S1, S2 | Package with bundle, extraction, immutable serving, Health `web`, app runs at its own path in all layouts |
| S4 | `index.html` takeover engine (option c) | S3 | Every row of the state table on the isolated instance; failsafe; byte-identical restore; read-only; server-range refusal; patch-check tool |
| S5 | Distribution, merge routine and compatibility | S3, S4 | Image from the pinned host: install, recreate, rollback; archive detected; `--plugin-web`; one documented upstream merge executed end to end |
| S6 | Mod-owned home, browse, detail and search (Stage B); mount removals | S2 | Phase 1–6 browser acceptances re-passed on the mod pages; upstream files restored per §3.2 |
| S7 | Settings contract consolidation; plugin | S1 | Typed endpoints, XML import migration, seed-protection unification, real HTTP as admin / user / anonymous |
| S8 | Unified settings area (Stage C); web | S7, S2 | Built browser, every section saves and re-reads across a restart, secrets never returned, desktop / mobile / TV |
| S9 | Native Prowlarr support; plugin and web | S7, S8 | Prowlarr boundary (and disposable Prowlarr if approved): sync, removal, disable, breaker, fail-closed, one secret |
| S10 | First-run wizard; plugin and web | S7–S9 | Fresh isolated database to acquisition enabled through the wizard alone; every refusal shown |
| S11 | Isolated end-to-end acceptance and release gate | S1–S10 | Full chain, runner extended, upgrade / rollback / recreate / upstream merge, hygiene assertion, production never contacted |

Commit scopes: `docs(setup,p7.s1)`, `feat(shell,p7.s2)`, `feat(ui-delivery,p7.s3)`,
`feat(ui-delivery,p7.s4)`, `build(dist,p7.s5)`, `feat(shell,p7.s6)`, `feat(settings,p7.s7)`,
`feat(settings,p7.s8)`, `feat(prowlarr,p7.s9)`, `feat(setup,p7.s10)`, `test(setup,p7.s11)`;
fixes use `fix(<component>,p7.sN)`.

### S1 — settle the host and fork facts before touching either

Record, with evidence from the pinned host, the fork and the isolated instance, no published paths:

- **Static serving.** How the pinned server serves `IApplicationPaths.WebPath` under `/web`
  (default file, `Cache-Control` for `index.html`, `BaseUrl` prefixing), what `/` redirects to,
  and whether an `[AllowAnonymous]` plugin controller can serve files with custom headers and
  range requests.
- **Web directory in the image.** Exact path and ownership for the pinned version, and whether
  the isolated container's runtime user can write to it once the read-only bind mount is
  removed; if not, the `chown` the Dockerfile needs.
- **Uninstall hook.** Whether `BasePlugin.OnUninstalling` is called on Dashboard uninstall, when,
  and what the host deletes and keeps.
- **Boot sharing.** How much of `src/index.jsx` is start-up versus render; choose option (1) or
  (2) of §3.1 and record the diff routine.
- **Asset audit.** Every document-relative fetch in the fork and whether `publicPath: 'auto'`
  moves chunk and `strings/` loading to the runtime script's URL; the service-worker policy for
  swapped pages.
- **Swap spike.** Serve the current bundle from a temporary anonymous path on the isolated
  instance and load a hand-rendered swapped `index.html` from a scratch copy of the web directory
  (never the live one): sign in, browse, play, TV layout. Go/no-go between mechanisms 1 and 2.
- **Route takeover** with `hostwebclient=false` on a scratch container: evidence only.
- **Embedding spike.** A throwaway `ModAppRouter` that lists a mod `home` first and imports the
  upstream route tables: confirm route shadowing, that the Dashboard, video player, login and a
  legacy library view render under a different root layout, and how the legacy `.skinHeader` is
  hidden. This is the go/no-go for §2.1.
- **Package size.** `dist/` without maps zipped, extraction time on the Pi, disk for three
  bundles.
- **Prowlarr.** Against the disposable Prowlarr or its boundary: the fields of `GET /api/v1/
  indexer`, the per-indexer Torznab URL form, `t=caps` through it with `apikey`, and whether
  `.torrent` downloads redirect or proxy.
- **Contract.** Publish the DTOs, capability names and `jellyfinmod-web.json` fields in API.md.

**Acceptance** — a dated *S1 evidence* heading records each answer with the command or API used,
redacted, names the mechanism S4 builds and the boot option S2 uses, and confirms the screen
inventory of §2.2 against the fork's actual route tables.

#### S1 evidence — 2026-09-20, part 1: the fork

Recorded against web `jellyfin-mod` at `dcc8d33403` and plugin `master` at `7299b07`. Everything
here is answered from the fork's own sources and a local production build; no server was
contacted and nothing was deployed. The host-side items (static serving, the image's web
directory, the uninstall hook, the swap spike, route takeover, Prowlarr, extraction time) are
**still open** — they need the isolated instance, which is running the T18 retention acceptance.
They are listed again at the end of this heading.

**Route tables and shadowing (§2.1 mechanism, confirmed with one correction).**
`src/RootAppRouter.tsx` builds `createHashRouter` from one element whose children are
`layoutManager.modern ? MODERN_APP_ROUTES : LEGACY_APP_ROUTES`, then `DASHBOARD_APP_ROUTES`,
`WIZARD_APP_ROUTES`, then a `!/*` `BangRedirect`. Both app tables are a **single** `RouteObject`
with `path: '/*'` — modern uses `lazy: () => import('../AppLayout')`, legacy uses
`Component: AppLayout` (`src/apps/legacy/AppLayout`, a different file) — whose children are an
index redirect to `/home`, a `ConnectionRequired` group of user routes and a public group ending
in a `*` `FallbackRoute`. Correction to §2.1: **listing the mod routes first is not what makes
them shadow upstream.** React Router ranks matches by path specificity, not array order, so a
top-level static `home` outranks the imported `'/*'` regardless of position. Two consequences
S2 must handle, neither of them blocking:

- A mod route declared as a sibling of the imported table renders **outside** `AppLayout`, which
  is what the mod shell wants — but it also renders outside the table's `ConnectionRequired`
  wrapper and its `ErrorBoundary`. The mod shell must wrap its own routes in
  `ConnectionRequired` (`src/components/ConnectionRequired.tsx`, access levels
  `admin` / `public` / `user` / `wizard`) and an `ErrorBoundary` itself.
- The imported tables' own `*` fallback lives inside `'/*'`, so it still catches unknown paths.
  Ordering the mod routes first is kept anyway, as documentation of intent.

**How the legacy `.skinHeader` is hidden (§2.1's open mechanism, answered).** No new mechanism is
needed. `src/components/AppHeader.tsx` already renders the legacy `.mainDrawer`, `.skinHeader`
and `.mainDrawerHandle` stubs and hides them with `display: none` when `isHidden` is set;
`RootAppRouter` passes `layoutManager.modern || isNewLayoutPath`. Its own comment records why the
elements must stay in the DOM: legacy views address them directly and the app crashes without
them. The mod shell renders `<AppHeader isHidden />` unconditionally and gets the same behaviour
in every layout, including the legacy views it embeds.

**Boot sharing (§3.1 — decision: option (1), with a mechanical guard).** `src/index.jsx` is 220
lines. Only 14 are render — `import RootApp` and `renderApp()`, which clears `#reactRoot`, shows
`loading` and mounts `<RootApp />`. The other ~206 are start-up: polyfills and auto-running
imports, site styles, `appHost.init()`, last-server resolution and `initApiClient`,
`initializeAutoCast`, `loadCoreDictionary` plus the two `localusersigned*` culture handlers,
`loadFonts`, `loadPlugins`, the `requestfail` handlers, `initializeServerConnections`,
`loadPlatformFeatures` and `registerServiceWorker`, then `keyboardNavigation.enable()` and
`autoFocuser.enable()`. So the split is roughly 94% boot / 6% render.

That ratio argues for option (2) on paper, but option (2) means deleting ~200 lines from an
upstream file that upstream edits regularly, which conflicts on every touch and is the largest
single item the merge routine would carry. The user's standing constraint is the opposite: keep
unavoidable edits to upstream files minimal and enumerated. **S2 therefore takes option (1)** —
`src/jellyfinmod.jsx` repeats the sequence, `src/index.jsx` is not edited, and the §3.2 row for
it stays empty.

Option (1)'s real risk is silent divergence: an upstream change to the boot that nobody mirrors.
S2 removes that risk mechanically instead of relying on the merge checklist. The build records a
hash of `src/index.jsx`'s boot region (everything except the `renderApp` function and the
`RootApp` import) in `scripts/jellyfinmod-build/`, and the build fails, loudly and by name, when
that hash changes without the recorded value being updated in the same commit that mirrors the
change into the mod entry. Merge-routine step 3 stays as the human half of the same check.

**Asset audit (§3.1, fork half).** Every document-relative fetch in the fork, and what each needs
when the document is `/web/index.html` but the assets are served from the plugin's path:

| What | Where | Resolves against | Needs |
| --- | --- | --- | --- |
| `config.json` | `hooks/useWebConfig.tsx` and `scripts/settings/webSettings.js`, both via `utils/fetchLocal` | the document URL — `fetchLocal` assigns the URL to a detached `<a>` and `XMLHttpRequest.open`s the result | `modAssetRoot()`; the only two call sites, both passing the bare string `'config.json'` |
| Chunks, `[name].[contenthash].chunk.js`, extracted CSS | webpack runtime | `output.publicPath`, today `''` (document-relative) | `publicPath: 'auto'`, which roots them at the runtime script's own URL |
| Translation dictionaries | `lib/globalize/index.js`, `import('../../strings/${url}')` | the webpack runtime, as a dynamic chunk | nothing beyond `publicPath: 'auto'` |
| `serviceworker.js` | `src/index.jsx` `registerServiceWorker()` | the document URL | a decision, not a rewrite: the mod entry either registers from the asset root with `Service-Worker-Allowed`, or does not register in swap mode. **Open — needs the host spike**, since the header must come from the plugin's own controller |
| `manifest.json`, favicons, touch icons | `src/index.html` `<link>` elements | the document URL | rewritten by the takeover renderer along with the script and stylesheet URLs (§4.4), not by application code |
| date-fns locales | `utils/dateFnsLocale.ts` | dynamic `import()`, webpack runtime | nothing |

So the application-code surface is **one helper at two call sites**. Everything else is either the
webpack runtime (one config line) or the takeover renderer's job. This supports mechanism 1 (swap
in place) as far as the fork can answer; the go/no-go still needs the host spike.

**Package size (§4.5).** The production build emits **no** source maps, so "`dist/` without
`.map`" is `dist/` as built: 2 346 files, 60 MB on disk, **34.2 MB zipped** (`zip -r -X`, ~1 s on
the workstation). Three retained bundles are therefore ~180 MB extracted on the Pi. Extraction
time on the Pi is not yet measured.

**Bundle identity, built and verified.** A prototype of the §3.1 emitter was built and run against
a full production build: a webpack plugin at `PROCESS_ASSETS_STAGE_REPORT` hashes every emitted
asset's name and contents, excluding `.map` files, the manifest itself and the HTML document that
carries the id, takes 12 hex characters of the sha-256, emits `jellyfinmod-web.json` and inserts
`<meta name="jellyfinmod-web" content="…">` after `<head>`. It produced a stable id over 2 347
assets and the matching meta tag. The prototype stamped the **stock** `index.html`, which S2 must
not do — it stamps `jellyfinmod.html` only, so the stock entry's output stays byte-for-byte what
upstream produces. The prototype was reverted rather than committed, because S2 owns this file
and S1 writes no product code; it is kept for S2 to adapt.

#### S1 evidence — 2026-09-20, part 2: the host and the embedding spike

Recorded on the dedicated **acceptance instance** (`jellyfinmod-acceptance`, its own compose,
its own Transmission, its own library, web root bind-mounted read-write). Production and the
retention instance were not contacted. Addresses and host paths are omitted.

**Static serving.** `GET /web/index.html` answers `200` with `Cache-Control: no-cache`, an
`ETag` and `Last-Modified`, and no `Expires`. This is better news than §4.7 assumed: `no-cache`
means a browser revalidates the document on every load rather than serving a cached copy, so a
patched `index.html` is picked up on the next page load and the "a browser that cached the stock
page shows stock until the cache expires" caveat does not apply to this host. Hashed assets are
served with `ETag` and `Last-Modified` but **no** `Cache-Control` at all, so they fall to
heuristic caching — which is why the plugin serving them itself with `immutable` (§4.5) is worth
doing. `GET /` answers `302` to the relative `web/`, and `GET /web/` serves `index.html` as the
default document. Range support is advertised (`Accept-Ranges: bytes`).

**Web directory in the image.** In the pinned image the web root is `root:root`, mode `0755`.
The containers here run as `1000:1000`, so **the image's own web directory is not writable by the
runtime user** and the Docker image shape (§4.8) needs an explicit `chown` or `chmod` in the
Dockerfile — S5 must not assume it inherits writability. On the acceptance instance the web root
is a bind mount owned by the host user the container runs as, and a write probe from inside the
container succeeds, so the takeover target there is writable today.

**Host version — a correction to §3.5.** The pinned image reports `Version: 12.0.0`, not the
`10.11.11` §3.5 and README §7.1 describe. The plugin's `targetAbi` of `10.11.0.0` is a *minimum*,
so it still loads, and it does: `GET /JellyfinMod/Health` answers `200` with `Ok: true` and the
sixteen Phase 1–6 capabilities. But `supportedServer` in `jellyfinmod-web.json` must be written
against what the host actually reports, and §3.5's "pinned line `10.11.x`" row does not describe
this deployment. Flagged for the plan; S3 should not encode `10.11.x` without settling it.

**Embedding spike — go.** The §2.1 mechanism was proven by building it rather than by a
throwaway: a second entry whose router imports upstream's route tables and replaces only the app
table's layout. Driven with Playwright over CDP against the acceptance instance, **13 of 13
checks passed**: the mod entry executes and sets `window.__jfmodBundle`; its `jellyfinmod.html`
meta tag equals `jellyfinmod-web.json`'s `bundleId`; the upstream login view signs in under the
mod router; Home, the Movies library, the TV library and search all render; a real item detail
page renders through the legacy `viewManager`; the Dashboard renders with its own layout, as does
the Dashboard plugins page (whose `/web/configurationpage` URL is absolute and unaffected); the
TV layout renders Home through the **legacy** route table; and the stock entry still renders and
carries neither the marker nor the meta tag. The only console noise was pre-existing: one missing
translation key and two missing artwork images in the acceptance library.

One correction to §2.2 follows from the spike. The **Dashboard and the server wizard keep their
own layouts** and are imported completely untouched, rather than being re-parented under the mod
shell. Both already carry their own full navigation, so wrapping them would give those pages two
sets of chrome, and leaving them alone is what makes "the Dashboard keeps working" true by
construction. They are reached from the mod shell's user menu.

**Service-worker policy (default 7) — decided conservatively, still flaggable.** The mod entry
registers the worker only when the bundle is served from the document's own directory; when the
document is `/web/index.html` and the bundle is not, it logs why and registers nothing. A worker
cannot claim a scope above its own directory without `Service-Worker-Allowed`, and that header
has to come from the plugin's controller, which does not exist until S3. Offline support is the
only thing lost in swap mode. S3 can revisit it once it owns the response headers.

**Still open.** `BasePlugin.OnUninstalling` behaviour (needs a plugin build to carry it, so it
lands with S4); the end-to-end swap spike with a real patched `index.html` (S4, once the plugin
serves the bundle); route takeover with `hostwebclient=false`; Prowlarr's observed API (S9);
bundle extraction time on the Pi (S3). None of these blocks S2, whose go/no-go is answered above.

### S2 — the mod entry, its shell, and stock by construction (Stage A)

Add `src/jellyfinmod.jsx`, the webpack entry, `jellyfinmod.html`, `jellyfinmod-web.json`,
`window.__jfmodBundle`, `modAssetRoot()`, `ModAppRouter` per §2.1 with pass-through routes for
the pages Stage B will own, and the shell: top bar (the accepted UX §7.3 look, now as the shell's
own component rather than a restyle of `.skinHeader`), library navigation from `useUserViews`,
user menu (Queue, JellyfinMod settings when admin, Jellyfin preferences, Metadata manager,
Dashboard when admin, Quick Connect, Select server, Sign out), theme provider, Back handling,
and the UX §14 degradation. Remove the stock entry's `AppUserMenu` and `catalog/queue` mounts
once the shell carries them (§3.2). Add `ui` to Health capabilities (S3 ships it; S2 tests
against a build that advertises it).

**Acceptance** — built browser on the isolated instance at desktop, mobile, TV 1920×1080 and
1280×720 by D-pad, as `oleksii` and as an ordinary user:

- `dist/` contains `index.html`, `jellyfinmod.html`, shared chunks and `jellyfinmod-web.json`;
  the stock entry's page renders and behaves exactly as before (the runner's existing 19 checks
  pass against it).
- Opening `jellyfinmod.html`: sign in (password form and Quick Connect), the shell shows every
  library the user has with the right destination, each Embed and Stock-for-now screen of §2.2
  opens inside the shell and works (browse a music library, open the live TV guide if configured,
  a playlist, a collection, a person page, the Dashboard general page with a save and revert, the
  server wizard on a scratch config, user display preferences with a change and revert), a movie
  and an episode play to the end and Back returns to the page that opened them.
- With the plugin transport blocked, the shell renders, every stock screen works, and no mod
  surface shows; with it restored, the mod surfaces return without a reload of the focused grid.
- TV: the shell's navigation is reachable by arrows, Enter opens, Back returns, no focus trap; the
  legacy views' own header is hidden under the shell in all layouts.
- `git diff master -- src/components/toolbar/AppUserMenu.tsx src/apps/modern/routes/asyncRoutes/
  user.ts` is empty and `routes/catalog/queue.tsx` is gone from the stock entry's tree.
- `npx tsc --noEmit`, feature eslint and stylelint pass (supporting evidence only).

### S3 — the plugin serves its own bundle

Package, extract, verify and serve per §4.5; extend Health; add `WebBundleGraceDays` and
retention of previous bundles; add `jellyfin-sync --test --plugin-web`.

**Acceptance** — isolated instance, deployed with the X3 tooling, the read-only web mount still in
place (this task proves (b) alone):

- After restart `<plugin-data>/web/<bundleId>/` exists and matches the manifest; Health reports
  `web.bundleId`, `servedAt`, `supportedServer` and `capabilities` including `ui.web`.
- `GET <baseUrl>/web-mod/` returns `jellyfinmod.html` with `no-store` and absolute asset
  URLs; assets under the id answer `immutable`; `../` and encoded separators are 404; anonymous
  access works for these routes only (`Settings/**` still 401/403).
- At that address, in every layout: Home, Movies, search, a file-less detail, a native playback,
  the queue, the release picker and the Dashboard work; the network log shows no request under
  `/web/` other than the host's own.
- Deploying a second build keeps the first bundle served at its old path and lists both; after
  the grace period (shortened in the isolated XML) the older one is pruned; a fourth build prunes
  the oldest at once.

#### S3 evidence — 2026-09-20, on the acceptance instance

**Address, accepted by the user on 2026-09-20: `/web-mod`.** The interface is a static site
someone types into a browser, so it mirrors the host's own `/web` instead of sitting under
`/JellyfinMod`. Every API this plugin exposes stays under `/JellyfinMod`; only the bundle moved.
The earlier `/JellyfinMod/Web` path is **dropped, not redirected** — nothing had been published
on it, and a redirect would be one more address to keep working for ever.

Collision and shadowing were checked rather than assumed: `/web/` and `/web/index.html` still
answer `200` from the host's own static root, unchanged; `/web-mod` answers with and without a
trailing slash; `/JellyfinMod/Web/` is now `404`. The app's own routing is a `HashRouter`, so
everything after `#` is resolved in the browser and cannot collide with a server route — deep
links were opened directly at `/web-mod/#/movies?topParentId=…&collectionType=movies` and
`/web-mod/#/details?id=…` and both rendered, as did `/web-mod/#/dashboard`.

| Check | Result |
| --- | --- |
| Bundle installed and verified | The plugin recomputes the bundle id from the extracted files and refuses a mismatch; it matched, and Health reports `bundleId`, `webCommit`, `servedAt`, `retainedBundleIds`, `hostVersion` and `supportedServer` |
| Capabilities | `ui` and `ui.web` advertised |
| Document | `Cache-Control: no-store`, the takeover marker, `window.__jfmodAssetRoot`, the meta tag equal to the manifest's `bundleId`, and no relative script or stylesheet left in it |
| Assets | `Cache-Control: public, max-age=31536000, immutable`, `Accept-Ranges: bytes` |
| Traversal | `../../../etc/passwd`, percent-encoded `..%2f`, backslash `..%5c` and `../jellyfinmod.db` all `404`; an unknown bundle id `404` |
| Authorization | `/JellyfinMod/Settings/Acquisition` and `/JellyfinMod/Health` answer `401` anonymously; only `web-mod/**` is anonymous |
| Retention of a superseded bundle | A second build left both ids in `retainedBundleIds`, and the older bundle still served both its document and its assets at its own path. Two bundles occupied ~121 MB |
| Running from the plugin path | Home, Movies, search, a detail page and the Dashboard all render, with **zero** requests under `/web/` and no failed requests |

**Service worker (default 7) — moot on an HTTP deployment, and measured rather than assumed.**
`navigator.serviceWorker` is `undefined` for **both** the mod and the stock entry on this server,
because a LAN HTTP origin is not a secure context. So no service worker is registered today in
either interface, and the conservative choice not to register one in swap mode costs nothing
here. The question only becomes real for an HTTPS deployment, where the header must come from
the plugin's own controller; it stays open until then.

**Two defects were found by deploying, not by reading.** The first build answered `500` on the
bundle document because the controller declared both a relative and an absolute route for the
same action, which makes every request to it an ambiguous match. The second was quieter: the
manifest's `testedOn` and `expectsCapabilities` arrived empty because `System.Text.Json` leaves
a get-only collection property alone, so the bundle silently claimed to support no server at all.
Both are fixed; both are the reason S3 acceptance is a live run and not a build.

**A correction to the S1 asset audit.** The audit found the document-relative fetches that go
through `fetchLocal` and the webpack runtime, and missed four that are built as plain relative
strings at runtime: the theme stylesheet (`ThemeCss.tsx`), the device images (`utils/image.ts`),
the default avatar (`userprofile.tsx`) and the silent sound (`playbackPermissionManager.js`). The
theme stylesheet `404`ed from the plugin path. All four now go through one `assetUrl` helper that
is a no-op unless a JellyfinMod document declared where its bundle lives. **This grew the patch
surface of §3.2 by four upstream files plus one new file**, which §3.2 must record.

### S4 — take over `/web/index.html` and give it back

Implement the engine per §4.6 with the mechanism S1 chose, the failsafe, the server-range check,
the Interface settings and `RestoreStock`, the log lines with the manual recovery, and
`scripts/jellyfinmod-e2e/patch-check.mjs` (renders and asserts the patched file offline from a
stock fixture and `jellyfinmod.html`). Apply the isolated compose change first (gate 5).

**Acceptance** — isolated instance, its web bind mount now read-write (decision 8), hashes checked
with `sha256sum` on the test host. Note that this proves the **bind-mounted** shape only; the
image's own web directory is S5's and S11's to prove:

- Fresh install, no administrator action: a first start with no plugin configuration patches
  `/web` on its own (decision 7), the log names the bundle id, both hashes and the manual
  recovery, a `interface_patched` history row exists, and Health and `Settings/Interface` report
  `patchedBy: "automatic"` with `patchedAt`. Setting `JELLYFINMOD_UI_TAKEOVER=false` before that
  first start leaves stock in place and nothing is written.
- Turning the takeover on writes exactly two files; `index.html.pristine` equals the original
  stock file by hash; `/web/` in a fresh session shows the JellyfinMod shell with the address
  `/web/index.html#/home`; bookmarks (`/web/index.html#/details?id=…`, `/web/#/search`,
  `/web/index.html#/dashboard`) open the right pages.
- Turning it off restores a file whose hash equals the recorded stock hash; the stock copy is
  gone; `/web/` shows stock Jellyfin and the runner's stock checks pass against it. Record
  explicitly which file that hash is of: on the isolated instance the web root is the fork's
  bind-mounted `dist/`, so it is the fork's stock entry, not the host image's stock file (§4.8).
- Host-upgrade simulation: replace `index.html` with a differently hashed stock file from another
  web release and restart; the engine re-patches from the new file, keeps `.prev`, and a later
  restore yields the new stock file. With the bundle's `supportedServer` narrowed in a test build
  to exclude the running host, startup restores stock and reports `server_version_unsupported`.
- Double-patch guard: restart twice, redeploy the same build, edit the patched file by hand; no
  restart renders from a marked file; the edited case reports `patched_file_modified` and
  re-renders from the pristine copy.
- Failsafe: with the takeover on, stop the container, remove the plugin folder, start; `/web/`
  renders stock at the same address (stock copy fetched, `document.write` applied; no blank page,
  no reload loop) on desktop, mobile and TV layout; the manual recovery copies the stock file back
  and the next load is plain stock. Repeat with the bundle directory deleted and with the plugin
  disabled in the Dashboard; re-enabling re-verifies without rewriting an unchanged file.
- Read-only: make the web directory read-only for the container and restart; startup succeeds,
  Health shows `webRoot: "readOnly"` and the blocker, the settings area explains it, nothing is
  written, the own-path address works.
- `patch-check.mjs` passes on the current fixture and fails on a fixture with a stock script tag
  left in place.
- Security: `RestoreStock` and `Settings/Interface` answer 401/403 for anonymous and ordinary
  users; the served path cannot read outside the bundle.

#### S4 evidence — 2026-09-20, on the acceptance instance

Every row of §4.6's state table was walked live. Hashes are `sha256` of the file on disk.

| Row | Result |
| --- | --- |
| First start, no administrator action | Patched by itself (decision 7). Exactly two files written: the patched `index.html` and `index.jellyfinmod-stock.html`. `patchedBy: "automatic"`, log naming both hashes and the manual recovery |
| Restart twice | Hash unchanged both times; no double-patch |
| Patched file edited by hand | Detected, warned, re-rendered back to the exact expected hash |
| Host upgrade simulated (different stock file) | New stock recorded, previous pristine archived to `.prev`, re-patched, stock copy updated; warning named both hashes |
| Takeover off via `PATCH /Settings/Interface` | Restored to **exactly** the recorded stock hash; `index.jellyfinmod-stock.html` removed; state `stock` |
| Takeover on again | Re-patched |
| Plugin folder removed, container restarted | **Failsafe fired**: the bundle never ran, 12 asset requests 404ed, the stock copy was fetched and written in at the unchanged `/web/` address, no reload loop |
| Web root made read-only | State `readOnly`, blocker logged, nothing written, `/web-mod/` still serving. Restored to writable and it re-patched on its own |

Hashes from the run: the host image's own stock `index.html` is
`a1308635f90142b14245f13c4f6307e0a4dbea34bb1cb398b6bc59f7379cfbe3`; the fork's stock entry, which that web root
held before the walk, is `5e21b9e4aaab3c5217e3dc28bfed9addacf8d9ee2c35f3d11bcd74daa5bfa542`.

**Two defects that only deploying found.** The patched document was being rendered from the *host's* `index.html`
with its URLs rewritten into the bundle directory — which contains the stock entry too, so the page loaded a
working Jellyfin that was not this interface, and the failsafe correctly replaced it with stock. The pristine
copy's job is to be the way back, not the input; the bundle's own document is the input, and it is never a
patched file, so patches still cannot stack. Separately, `onerror` had been hooked to every `<link>`, so a
missing touch icon would have torn the page down to stock — a far worse failure than the one it reacted to. Only
entry scripts and stylesheets report failure now.

**A gap those fixes exposed, and closed.** The engine re-rendered only when the bundle id changed, so a plugin
upgrade that changed the *rendering* would look at a correctly-recorded patched file and decide there was nothing
to do — silently, and surviving restarts. `WebDocumentRenderer.Version` is now recorded in the state and a change
in it triggers a re-render exactly like a change of bundle.

**`Cache-Control` is friendlier than §4.7 assumed.** The pinned host serves `/web/index.html` with `no-cache`, so
a browser revalidates the document on every load and picks up a patched file immediately. The "a browser that
cached the stock page shows stock until the cache expires" caveat does not apply to this host.

**A caching effect worth knowing.** The first failsafe test appeared to pass when it should not have: the bundle
loaded from the browser's disk cache, because everything under a bundle id is served `immutable`. That is the
cache doing its job — a client that already has the bundle keeps working even when the plugin is gone — but it
means a failsafe test is only meaningful with the cache disabled.

**Not built: `scripts/jellyfinmod-e2e/patch-check.mjs`** (agreed 2026-09-21). Writing it in JavaScript would mean
a second implementation of the renderer, and two sources of truth for a safety-critical transform is worse than
one plus live evidence. If an offline guard is wanted later, the right shape is a small .NET harness invoking the
real `WebDocumentRenderer`, which is integration-style rather than a unit test.

### S5 — image, archive, merge routine and compatibility

Dockerfile and entrypoint per §4.8; first-start variable; archive layout; README sections for both
shapes, upgrade, rollback, manual recovery and the §3.4 routine; the compatibility matrix
published with the release notes.

**Acceptance** — built on the test host for its architecture and run as a second isolated
service on `<isolated-image-port>` with its own config volume and disposable media (never the
production compose, never the shared `jellyfinmod-test` volumes):

- A fresh container from the image installs the plugin into its config volume, applies
  migrations, patches `/web` **with no administrator step** (decision 7), and a browser sign-in
  lands in the JellyfinMod shell. This is the image's own web directory, not a bind mount, so it
  is verified here separately from S4's evidence (decision 8): record the directory's ownership
  and mode, that the runtime user could write it, and the `patchedBy: "automatic"` report.
- `JELLYFINMOD_UI_TAKEOVER=false` on a fresh container leaves the image's web directory stock,
  reports the switch as the reason, and the interface is still reachable at the plugin path.
- Repository, preconfigured (decision 11), verified **on the image's own web directory, not the
  bind-mounted one**: a fresh container comes up with the JellyfinMod repository already in
  Manage Repositories, clearly named and pointing at the server's own address;
  `GET /Packages/JellyfinMod?assemblyGuid=<guid>` answers; and Dashboard → Plugins shows the
  plugin with its version and no error banner.
- Removing that repository entry in the Dashboard leaves the plugin fully working — catalog,
  acquisition, import, retention and the interface all unaffected — and only the details panel
  and the update path stop being available. Re-adding it restores them.
- A container started against a config volume that already has a JellyfinMod repository
  registered does not gain a second copy.
- `docker compose up -d --force-recreate` results in a re-patched page after startup;
  downgrading to the previous image tag serves the previous bundle and does not downgrade the
  plugin folder.
- Archive shape: pointing the isolated web mount at the unzipped `web/` makes the engine report
  `forkServedByHost` and write nothing.
- `jellyfin-sync --test --plugin-web` builds, packages and deploys; every X3 production refusal
  still exits non-zero before any remote action.
- One upstream merge is executed end to end per §3.4 on the isolated instance (the current
  upstream tip at the time), recorded with both SHAs, the patch-check result, suite results, the
  Playwright timings and the bundle id change.

#### S5 evidence — 2026-09-24, on a disposable image service

Opus, high effort. Plugin `master` `6b91df3` (image files) and `25e0fc2` (README), web `jellyfin-mod`
`f743b92f16` (`--plugin-web`) and `3f70db6789` (probe). Run on a disposable container of the image on
its own port with its own config and cache on the test host, never the production compose and never
the `jellyfinmod-test` or acceptance volumes; no production media was mounted. Driven by
`scripts/jellyfinmod-e2e/image-review.mjs` on Playwright's bundled Chromium 153.0.8010.12, then on
Google Chrome 153.0.8010.53. The administrator was created by that runner through the first-run wizard
with a generated password that was never printed, and destroyed with the container.

**What was built.** `docker/Dockerfile` and `docker/jellyfinmod-entrypoint.sh` in the plugin, and
`scripts/build-release.sh`, which turns a built fork `dist/` into the plugin package, the release
archive and the image context. The plugin is compiled natively on the workstation (Docker there cannot
run `csc`); the image build only copies, so it was built on the test host itself, arm64, from
`jellyfin/jellyfin@sha256:baba6304…5ef5` (Jellyfin 12.0.0), as `capische/jellyfinmod:0.1.0.0`. It is
not published to any registry (open question 11 stands).

**A finding that changed the entrypoint.** A repository entry written into `system.xml` before the
first start does not survive it: a fresh server runs `AddDefaultPluginRepository` as a setup
migration, and that migration *replaces* the whole list with the default one. The first image did
exactly that and came up without the entry. The entrypoint now lets the first start finish, stops
it, adds the entry and starts Jellyfin for real — one extra start-up, once per config volume (20–24 s
here; first start to ready 66 s in total).

| Check | Result |
| --- | --- |
| Fresh container, empty config | Plugin installed to `plugins/JellyfinMod_0.1.0.0`, migrations applied, loaded on 12.0.0; wizard still runs (`IsStartupWizardCompleted` false) |
| Image web directory | stock image `root:root 0755`; this image `1000:1000 0775`, only the directory, its files stay `root 0644`; runtime user `1000:1000` wrote it |
| Takeover, no administrator step | Patched at first start: stock `a1308635…cfbe3` (the host image's own `index.html`), patched `80fad6b4…6e93`, two files written; Health `state: patched`, `webRoot: writable`, `patchedBy: automatic` |
| Browser sign-in | Lands in the JellyfinMod shell at `/web/#/home` with meta `973b049f196a`; the settings area names the same bundle |
| Authenticated Health | `200`, `Ok: true`, version `0.1.0.0`, `hostVersion` `12.0.0.0`, no blocker; anonymous `401` |
| Repository preconfigured | Manage Repositories lists *JellyfinMod (this server)* once, at `http://localhost:8096/JellyfinMod/Repository`, above *Jellyfin Stable* |
| Dashboard → Plugins | JellyfinMod, Status Active, Version 0.1.0.0, Repository *JellyfinMod (this server)*, revision history, **no** repository error |
| Repository removed (as an administrator, through `/Repositories`) | Not re-added by a restart (marker); interface, Health and `/JellyfinMod/Entries` unaffected; the plugin page then shows the repository error — the only thing that depended on it |
| Repository re-added | Details panel and revision history return |
| Already registered, marker absent | Entrypoint logs "already registered; not adding another"; still one entry |
| `docker compose up -d --force-recreate` | New container id, web directory stock again, re-patched at startup to the same patched hash; users, plugin database (22 migrations) and the repository entry intact |
| Takeover off (Settings/Interface) | `index.html` restored to `a1308635…cfbe3`, stock copy removed; `/web` is stock in both browsers (no bundle, marker, meta or `/web-mod` request), `/web-mod/` still `200`; after a recreate the switch persisted and `cmp` against the unmodified host image's `index.html` is byte-identical |
| Takeover on again | Patched, `patchedBy: setting`; after the next recreate `patchedBy: startup` |
| `JELLYFINMOD_UI_TAKEOVER=false`, fresh container | Nothing written to the web root (hash `a1308635…`, no JellyfinMod files); Interface section `takeoverEnabled: false`, `state: stock`; `/web-mod/` `200` |
| Never downgrade | With a newer JellyfinMod folder in the config (simulated `0.1.0.1`), the image logged that it does not replace it and Jellyfin loaded the newer one; with it removed, the image installed its own again |
| Archive shape | Stock host image, plugin from the archive's `plugin/`, `JELLYFIN_WEB_DIR` at its `web/` mounted read-write: `forkServedByHost`, no blocker, a checksum of every file in `web/` unchanged; `/web/jellyfinmod.html` signs in to the shell with zero `/web-mod` requests (both browsers) |
| `jellyfin-sync --plugin-web` | Built `dist/`, zipped it without maps (2 384 files) and deployed DLL, logo, `meta.json` and the zip to a scratch plugin folder with `--no-restart`; `--plugin-web` without `--test`, without `--local`, and the existing X3 refusals all exit 2 before any remote action |

**Chromium versus Chrome.** The same 7 review checks, the stock checks, the archive check and the
forkServedByHost check passed on both, with the same bundle id and the same Health report.
Screenshots of Home, Plugins, the plugin page, Repositories and Settings match in content; only
anti-aliasing differs.

**Found, not fixed (S4 scope).** §4.6 promises `interface_patched` / `interface_restored` history
rows; the `History` table had none after several patches and restores, and nothing in the plugin
writes them. The log lines and Health do report every patch.

**Not verified in S5.** An upgrade between two real plugin versions in the image (both images
carried 0.1.0.0; the downgrade guard was verified with a simulated newer folder); `--plugin-web` into
a running instance with a restart (both isolated instances were owned by other work); mobile and TV
layouts on the image (desktop only); removing the repository and switching the takeover by clicking
through the Dashboard and the Interface section rather than through the same endpoints from the
signed-in page; the §3.4 routine executed end to end — one upstream commit (`134e6add88`, a
translation) is pending, and running it rewrites `master` and `jellyfin-mod`, which needs the user's
authorization.

**Cleanup.** Every disposable container (`jellyfinmod-s5`, the takeover-off and the archive
containers), their config, cache, media and context directories and the extracted archive were
removed, as were the generated secret files on the workstation. The image `capische/jellyfinmod:0.1.0.0`
is kept on the test host as the deliverable.

#### S5 retarget to Jellyfin 12.0.0 on .NET 10 — evidence, 2026-09-24

Opus 5.5, high effort. The user's decision of 2026-09-24 (PLAN): drop 10.11, retarget before S11.
Plugin `master` `f443a62`; web `jellyfin-mod` `f080c3faa4` (bundle minimum), `a351f8bf5a`
(`jellyfin-sync` output path), `25cbac123b` (README §7.1) and this commit; bundle `991019ca45ec`.

**What the 12.0.0 packages say.** `Jellyfin.Controller` and `Jellyfin.Model` `12.0.0` target
`net10.0`; `Jellyfin.Database.Implementations` `12.0.0` depends on EF Core Relational `10.0.11`,
and the acceptance host's `jellyfin.deps.json` loads `Microsoft.EntityFrameworkCore*` and
`Microsoft.Data.Sqlite.Core` `10.0.11`, SQLitePCLRaw `2.1.12`, on the .NET `10.0.11` runtime. The
plugin now references exactly those: `net10.0`, 12.0.0, EF Core `10.0.11`, `targetAbi` `12.0.0.0`
(JPRM-generated `meta.json`). Built with the .NET 10 SDK `10.0.401`: zero warnings, zero errors.
(12.1.0 is published too; the pin follows the host, which runs 12.0.0.)

**What no longer compiled, and the 10.11 workarounds removed.** The plugin itself compiled
unchanged; only test fixtures that set `PrimaryVersionId` as a string broke. Removed anyway, because
12 has the proper API: the reflection that read `Video.PrimaryVersionId` as a string (10.11) or a
`Guid?` (12) is now a property read; the extra-version lookup no longer computes
`GetNewItemId(path, typeof(Video))` — the id 10.11 used and 12 deletes on upgrade — but reads the
versions Jellyfin links to the title through `ILibraryManager.GetLocalAlternateVersionIds`, the list
its own media sources come from. The Phase 5 fixture models 12 accordingly (extra versions typed
like the main item with owner and primary version set, hidden from item queries, promotion keeping
the promoted item's id); the Phase 2 fixture's `Jellyfin12Movie` shim is gone. Enumerating every
version through `GetMediaSources`, merged versions and query visibility of versions stay V1.

**`ExecuteUpdate` / `ExecuteDelete`.** The rule came from a real failure (T18, 2026-09-19): compiled
against EF Core 9, whose `ExecuteUpdate` takes `Expression<Func<SetPropertyCalls<T>,
SetPropertyCalls<T>>>`, the plugin hit a type-load failure on the host's EF Core 10, whose
`ExecuteUpdate` takes `Action<UpdateSettersBuilder<T>>`, and startup stopped. Compiled against the
host's own `10.0.11`, both now bind to members the host has, so the technical reason for the rule
is gone. What remains is ordinary EF behaviour: bulk statements bypass the change tracker and
`SaveChanges` transactions, so they are for set-based writes that need neither. No data-access code
was changed in this task; `DatabaseInitializer`'s comment now says the tracked update is no longer
required.

**Suites** on the test host in the `mcr.microsoft.com/dotnet/sdk:10.0` container (SDK 10.0.401),
offline: all eleven .NET suites pass — Phase 0 and 1 smoke, Phase 2, 3, 3-protection, 5, 6, S7
settings, S9 Prowlarr, the takeover suite (with the new `jellyfinmod-web.zip`) unprivileged, and
Phase 4 as root as before — and the image test `tests/image/entrypoint-rewrite.sh` passes on the new
image.

**Existing databases upgrade.** The new image ran offline (`--network none`, so a copied download
client or indexer could not be contacted) against a `.backup` copy of the acceptance plugin
database. It loaded the plugin, logged *database migrations applied* (no new migration exists; all
22 recorded), and after it stopped every table — 29 tables including `Entries` 264,
`EntryBindings` 317, `RetentionEvaluations` 54, `History` 394, `__EFMigrationsHistory` 22 — had
the same row count and content checksum, the same schema hash, `integrity_check` ok and no
foreign-key violations. The acceptance database holds no Keep and no deadline today (every
`RetentionPolicy` inherit, every `Deadline` null), so those are proven unchanged by the checksums
rather than by a set value.

**Fresh container.** The rebuilt image on an empty config: installed the plugin, loaded it on
12.0.0, applied migrations, patched `/web` automatically with `991019ca45ec`, registered *JellyfinMod
(this server)* after the first-start pass, and the installed `meta.json` reads `targetAbi`
`12.0.0.0`, `Active`; `/JellyfinMod/Repository` publishes `targetAbi` `12.0.0.0`; anonymous Health
`401`; no `[ERR]` or `[FTL]` line. Container and its directories removed afterwards.

**Acceptance instance.** Backed up to `backups/pre-jf12` (DLL, `meta.json`, bundle zip, logo, XML,
secret store, `.backup` of the database with its checksums, recovery state and the patched
`index.html`), then the package was copied into the plugin folder and only that service restarted.
Startup log: plugin loaded, migrations applied, bundle `991019ca45ec` extracted and applied at `/web`
(`bundle`), repository package built, no error line. Database after the restart against the backup:
identical except one `interface_patched` history row for the bundle change and the seed-release
row's live Transmission observation. `scripts/jellyfinmod-e2e/retarget-smoke.mjs`: **8 of 8 on
Playwright's Chromium 153.0.8010.12 and 8 of 8 on Google Chrome 153.0.8010.53** — sign-in as
`oleksii` lands on Home in the mod shell with the new bundle; Home shows the hero and card rows;
authenticated Health `ok`, host `12.0.0.0`, minimum `12.0.0.0`, takeover `patched`, no blocker,
anonymous `401`; a detail page renders; the settings area opens with its eleven sections; Dashboard →
Plugins → JellyfinMod shows 0.1.0.0, Active, no repository error; no page errors. Desktop only.

**Not done here.** The plugin version stays `0.1.0.0`, so an image or repository update does not
replace an installed 0.1.0.0 built for 10.11 (the entrypoint never replaces an equal version); a
version bump is the release's decision (S11). The isolated test instance (18096) and production
were not touched; 18096 still runs the build before the retarget.

### S5.1 — the plugin publishes its own repository

A plugin installed by copying files has no repository behind it. The Dashboard asks every configured repository
for the package, finds nothing, and shows *"An error occurred while getting the plugin details from the
repository"* above the entry. The banner is the cosmetic part; the real cost is no version history and no update
path, which S5 needs anyway.

So the plugin serves its own repository, in the same spirit as the bundle:

- `GET /JellyfinMod/Repository` (anonymous) returns the manifest, in the shape the server parses: an array of
  packages, each with `guid`, `name`, `description`, `overview`, `owner`, `category` and a `versions` array of
  `version`, `changelog`, `targetAbi`, `sourceUrl`, `checksum`, `timestamp`, `repositoryName`, `repositoryUrl`.
  Anonymous because the server fetches a repository as an ordinary outbound request, with no session and no
  token, exactly as it fetches anyone else's.
- `GET /JellyfinMod/Repository/{package}.zip` (anonymous) serves the installable package, built from the
  installed plugin directory, flat, which is the layout the server extracts.
- **Everything is derived from JPRM's `meta.json`**, never restated. `plugin/CLAUDE.md` forbids hand-writing
  that file, and a hand-maintained repository manifest would be the same mistake one step removed: a second
  description of the plugin, free to drift from the plugin.
- `checksum` is the hex MD5 of the very file `sourceUrl` serves, computed from that file. The server hashes the
  download and refuses it on a mismatch, so a manifest whose checksum disagrees with its package is worse than
  no manifest at all: it renders, and then the install fails.
- `sourceUrl` and `repositoryUrl` are built from the request that arrived, so they are right for however the
  administrator registered the repository — by address, by hostname, behind a proxy, under a base URL — without
  the plugin having to be told what the server is called.
- Failure is never fatal: no readable `meta.json` means the endpoints answer `503` and the plugin works exactly
  as before, with the Dashboard reporting what it reported already.

**Offline by design.** A self-hosted manifest needs no internet access, which is the point for a server that has
none, and for a Docker image that should work the moment it starts. A public manifest — GitHub-hosted, as most
Jellyfin plugins do — remains the right answer for *distributing releases to other people*, and is a separate
piece of work from this one. The two do not conflict: the same JPRM output feeds both.

**Registration is an administrator's decision, and stays one.** The plugin never edits the server's repository
list. Adding a repository changes where the server will fetch and execute code from, and doing that silently on
someone's behalf at startup would be indefensible however convenient. Two supported routes:

1. **Manual, one step:** Dashboard → Plugins → Manage Repositories → add
   `<your-server>/JellyfinMod/Repository`. Removing it is the same step in reverse and leaves the plugin working.
2. **The Docker image ships it preconfigured** (S5), because there the operator chose the image and the image is
   the product. Still visible and still removable in the same Dashboard list.

**Accepted 2026-09-21 (decision 11).** The image preconfigures it; a manual install never registers anything by
itself. No opt-in switch is built at all: a setting that rewrites the server's repository list would be plugin
behaviour, and this is deliberately image configuration. The image's entry must be visible, clearly named and
removable without breaking the plugin, must point at the server's own address so nothing external is contacted,
and must not be added twice if the operator already registered one by hand.

**Acceptance** — live on the acceptance instance, with the repository registered on that instance only:

- `GET /JellyfinMod/Repository` returns a manifest the server parses when the repository is added.
- `GET /Packages/JellyfinMod?assemblyGuid=<guid>` returns the package rather than `404`.
- The MD5 of the served package equals the manifest's `checksum`.
- Dashboard → Plugins shows JellyfinMod with its version and no error banner.
- The suites cover it, so a manifest missing a required field, or disagreeing with its package, fails a run.

### S6 — the mod owns home, browse, detail and search (Stage B)

Build the mod pages from the existing components: Home (hero, merged rows, remaining upstream
sections through `homesections` builders), Movies and TV grids (`EntryCards`, upstream filter
dialog with the File and Due groups, view settings, other tabs embedded), search (upstream
`SearchResults` sections plus `CatalogSearchResults`), the detail dispatcher and the movie /
series / season / episode page (native actions through `itemContextMenu` and `playbackManager`,
`NativeEntryDetails` content, `VersionRows`, `RetentionStatus`, `HistoryToggle`, release picker,
Keep, Remove with the stock confirm). As each page passes, restore the corresponding upstream
files of §3.2 on `jellyfin-mod` and delete the integration shims that only served them.

#### The Home hero always offers Play — accepted 2026-09-21

User feedback, verbatim: *"main home screen background should be recent tv show or movie with play button."*

What the code actually did, checked rather than assumed: the Play button was gated on
`item.Type === BaseItemKind.Movie`. It had nothing to do with `canPlay`, and a series hero therefore offered only
*More info*. That is the behaviour the user hit, and it is now removed — the hero offers Play for whatever it is
showing.

**What Play starts, and why it is not reimplemented here.** The hero calls
`playbackManager.play({ ids: [item.Id] })`, and for a series upstream already resolves that in
`getSeriesOrSeasonPlaybackPromise`: it asks for Next Up first — which is the in-progress episode when there is
one and otherwise the next unwatched — and then plays the episode list from there, so a fully watched series
starts again at its first episode. That is exactly the "resume, else next unwatched, else first" order, it is the
same resolution the detail page's Play uses, and reusing it is what stops the two disagreeing.

**When nothing is playable.** The button is not silently dropped. If playback cannot start — most likely a series
whose episodes are not on disk — the hero says so under the actions and points at *More info*, because a hero
button that does nothing is worse than one that explains itself.

**The hero only chooses a title that has something to play.** Real data made this necessary rather than
theoretical: the acceptance library holds 105 series but only 514 episodes, and the newest of them — *Tehran*,
*Disclaimer*, *Stranger Things* — have **no episodes at all**. The hero was picking one of those, so the user's
Play button could only ever fail. Candidates are now filtered by `RecursiveItemCount` for a series; a movie in
the library has a file by definition. The explanation above stays as a backstop for a title that stops being
playable between being chosen and being clicked.

**The candidate pool is 200, not 40.** A library import adds a hundred titles at once. With 40, every candidate
after the rescan was a series and the hero could not have shown a movie at all. With 200 the pool holds 54
movies alongside the series, so the rule can pick either type; it picks a series today because every series was
indexed more recently than every movie, which is what "most recent" honestly means here.

#### S6 evidence — the Home hero, 2026-09-21

Against the acceptance instance on bundle `50446611ceb6`, ids re-derived live after the rescan.

| Check | Result |
| --- | --- |
| Selection rule can pick either type | Pool of 160 candidates → 104 playable with a backdrop, of which **54 are movies**; the first movie ranks 50th. Chosen: `Series: Under the Bridge` |
| Series hero offers Play | Visible |
| What Play resolves to | Next Up → `S1:E1 Looking Glass`, unplayed, resume position 0 |
| Series hero Play actually starts it | Server session reported `NowPlayingItem` = that exact episode id, type `Episode`, video element present |
| Movie Play through the same call | `Night of the Living Dead` started, type `Movie`, video element present |
| Nothing-playable explanation | Proven on the previous bundle `1c749aead235`, before the filter existed: clicking Play on *Tehran* (0 episodes) showed "Nothing to play yet. Open More info to see what is available." instead of a dead button |
| Instance left quiet | Playback stopped; `NowPlayingItem` null |

**Not yet proven: a movie *as the hero*.** It could not be produced naturally, because every series was indexed
more recently than every movie, so the newest playable candidate is always a series today. The movie half is
evidenced by the same `playbackManager.play({ ids })` call the hero makes, driven on a movie, plus the absence of
any type gate in the component. Producing a genuine movie hero needs either a movie newer than all 105 series or
a deliberate fixture, and neither was worth doing inside a window the parity run was waiting on.

#### The hero is what you are in the middle of, and as tall as the window is wide — decided 2026-10-07

**Decision (user, 2026-10-07), reviewing Home on a ~2000 px desktop window:** the hero shows what the user is in the
middle of, like Continue watching; only when nothing is in progress does it fall back to the newest title. Its height
follows the window width so the backdrop fits instead of being cropped to a strip with heads cut off.

**Selection** (`HomeHero.tsx`, `hooks/useContinueWatching.ts`). The hero is the first item of the merged Continue
watching list, read through the same hook as the row (`HomeMergedRow` `ContinueRow`), so both use the same request
parameters, share one cache entry per feed and cannot disagree: upstream's resume and Next Up feeds, resume winning
on a duplicate id, newest first. A resumed item sorts by its own `UserData.LastPlayedDate`; **a Next Up episode sorts
by when the user last played any episode of its show** (decided 2026-10-08, below); each falls back to `DateCreated`
(now requested for resume items too, which need it when a resume point has no play date). The Next Up request now honours the user's own Next Up
settings as upstream's Next Up section does (*max days in Next Up* as `nextUpDateCutoff`, *rewatching* as
`enableRewatching`); the merged row gains the same, which it did not have before. **Each feed takes part only when the
user's Home settings show its section** (Continue Watching, Next Up), for the row and the hero alike, and the hook
ignores a left-out feed's cached data: a disabled query still hands back what another reader cached, which put a
hidden section back into the row (Codex review 2026-10-08, P2).

- A movie shows its own backdrop, name and overview; **Play** resumes it from `UserData.PlaybackPositionTicks` with the
  call upstream's Continue watching card makes (`playbackManager.play({ ids, startPositionTicks, serverId })`).
- An episode (resumed or Next Up) shows the **series** backdrop and the series name, with the episode line under it in
  the cards' form (`itemHelper.getDisplayName`, e.g. "S2:E4 - Off 15"); the overview is the episode's, else the
  series'. The backdrop is the inherited pair (`ParentBackdropItemId` + `ParentBackdropImageTags`) when the episode
  carries it; Jellyfin only fills that pair for an episode with no artwork of its own, so otherwise the series is read
  (one lookup for all such episodes, which also supplies missing overviews) before the episode is passed over.
  **Play** plays or resumes that exact episode; **More info** opens the episode, as the card does.
- Only movies and episodes are candidates, and one with no backdrop at all is skipped for the next (on 18096 another
  session's backdrop-less fixture episode headed the row on 2026-10-08 and the hero correctly passed it over); when
  none is left the hero falls back to the previous newest-with-backdrop-and-file query, unchanged in what it asks for
  (its query key, 200 candidates, the `RecursiveItemCount` filter, Play resolved by `playbackManager`).
- **The fallback is fetched alongside the feeds, and the hero keeps what it shows while the next choice is worked
  out** (Codex review 2026-10-08, P2): a cold Home with nothing in progress has its hero, and its Play, inside
  `homeTab.ts`'s 3-second TV first-focus window, and finishing the last in-progress title swaps the hero instead of
  unmounting a focused Play while the fallback loads.
- **Next Up is ordered by when the show was last watched — decided 2026-10-08.** The user, verbatim: *"sort next up
  by when I last watched the show"*. Before, a Next Up episode sorted by its own play date, else when it was added, so
  the next episode of the show watched last night sank below older resumed titles whenever it had been in the library
  for a while. The server gives no show-level play date (a series' own `UserData.LastPlayedDate` comes back empty), so
  the hook reads the user's 100 most recently played episodes in one request (`DatePlayed` descending) and takes each
  show's newest; only when that batch is full of dated plays and a Next Up show is missing from it is that show read on
  its own (one episode, `parentId`, `DatePlayed` descending). A show with no play date keeps `DateCreated`. The dates
  are keyed `['JellyfinMod', basePath, userId, 'ContinueWatching', …]`, which `queryClientEventHandler.tsx` now
  invalidates on `UserDataChanged` with the feeds, and the list does not count as settled until they are read, so the
  hero never shows the old order first.
- **Moving on needs no reload.** The feeds' keys (`['User', id, 'ResumeItems' | 'NextUp', …]`) and every `HomeHero`
  key are already invalidated by `integration/queryClientEventHandler.tsx` on the server's `UserDataChanged`, which
  playback stop sends; nothing had to be added there. Proven both ways below.

**Sizing** (`homeChrome.scss`). `height: 43.5vw` (about 2.3:1) between the old `min-height: 34em` floor and a
`max-height: 80vh` cap (min-height wins on a short window); mobile `56.25vw` (a whole 16:9 frame) over its 29em floor,
and on a phone on its side (`max-height: 30em`) the floor gives way to the cap and the overview to two lines, so Play
stays on screen; TV keeps its 37em floor under the same width rule. `background-position: center top` keeps the top
of the frame, where faces are, and lets the crop fall under the gradient and text. Plain `vw`/`em`/`vh`: no
`clamp()`, `min()`, `max()` or `aspect-ratio`, which the webOS 6–22 targets (Chromium 79–87, decision 5) do not all
have, and still no flex `gap` or `display: contents`.

#### S6 evidence — the hero follows what you are watching, 2026-10-07/08

`scripts/jellyfinmod-e2e/home-hero.mjs` against the isolated instance 18096 as `oleksii`, branch
`feat/home-hero-continue`, final runs on 2026-10-08 against tip `2f4d3fe608` on `jellyfin-mod` `d2088c8a5e` (bundle
`f26dd03564f9`), then again after rebasing onto `jellyfin-mod` `70e790b26c` (the settings design fix) against tip
`5844e6cb9a` (bundle `b5558841b693`) with identical verdicts; this record's own amendment followed. **How the bundle
ran:** 18096 was serving another session's bundle, so rather than replace it the runner served this branch's `dist/`
(`jellyfinmod.html`, the takeover entry) from a loopback port with `config.json` naming 18096 — upstream's own dev
arrangement — against the real server, its auth, sessions, websocket and playback. Real Google Chrome 153.0.8010.54 and
Playwright's Chromium 153.0.8010.12, both headless. The in-progress states were produced by playing real items
(*Tacoma FD* S1:E5 "The B-Team", *Interstate 60*, both played before, so playing them can be undone exactly).

| Check | Result — **every check passes on real Chrome and on Chromium** (63 verdicts each, plus INFO records) |
| --- | --- |
| (a) Partly watched episode | Hero `Tacoma FD`, line `S1:E5 - The B-Team`, series backdrop, More info → the episode; it is the first Continue watching card with a backdrop |
| (a) Episode Play | Server session `NowPlayingItem` = that episode id, first reported at 881 s against 881 s saved (resumed, not restarted) |
| Episode finished, hero moves on | Resumed at 95 % (1 398 of 1 472 s) and stopped: the server marks it played; the hero moves to `Sugar (2024)` / `S2:E4 - Off 15`, the new first card with a backdrop, **same page, no reload** |
| (b) Partly watched movie, newer than any episode | Hero `Interstate 60`, no episode line, the first card; Play resumed at 5 366 s against 5 363 s saved (Chromium: 5 366 against 5 356) |
| Invalidation alone | Home left open, the movie's old state written back over the API: the hero followed the pushed `UserDataChanged` to the next first card, no navigation, no reload |
| (c) Nothing in progress | All 12 resume positions cleared and *max days in Next Up* 0 (the user setting): both feeds empty; the hero showed the newest playable title with a backdrop, `Peaky Blinders: The Immortal Man`, as before |
| Home settings honoured | Next Up hidden from Home: the hero and all 12 row cards come from resume only, none of the 8 cached Next Up-only cards return. Resume hidden: the hero (*Guillermo del Toro's Cabinet of Curiosities*) and all 8 cards come from Next Up only, none of the 12 cached resume-only cards return. Home settings written back exactly. The same check **failed on the pre-fix bundle** (21 cards with Next Up hidden, the resume item *Sugar* as hero with Resume hidden), which is the shared-cache fault the fix closes |
| Backdrop-less candidate | On 2026-10-08 another session's fixture episode with no backdrop headed the row; the hero passed it over for the next card, as the rule says |
| (d) Desktop height = the width rule, to the pixel | 1280×800 601 px (0.84 of the frame shown, was 551 / 0.76); 1920×1080 880 (0.81, was 0.51); 2000×1125 915 (0.81, was 0.49); 2560×1440 1 158 (0.80, was 551 / 0.38) |
| (d) Mobile | 390×844 461 px, the floor, unchanged; 844×390 355 px, title and Play inside a hero that fits the screen (was 461 px, Play below the fold) |
| (d) TV | 1920×1080 895 px (0.83, was 800 / 0.74); 1280×720 800 px, the floor, unchanged. First focus on Play; Down to the first card, on screen; Up back to the hero (through the plugin's setup banner on this instance). The first-focus scroll is upstream's centring and predates this: the Continue watching title lands at 777 px against 778 px with the old rules |
| Run hygiene | Every user-data change goes through one ledger and is written back and read back equal (12 items); only the two snapshotted items may play (anything else is refused before it starts: none was); only an allowlist of writes may reach the server (none refused); database snapshot before and after: every UserData row of every item the run touched or played identical, hidden fields included, and no other changed row named by any request the run sent (rows another session changed meanwhile are listed, not restored) |
| Page errors | None in any layout |

Screenshots and `results.json`: the session scratchpad (`final/chrome`, `final/chromium`), not committed:
`a-episode-hero-1920.png`, `b-movie-hero-1920.png`, `c-newest-hero-1920.png`, `finish-moved-on-1920.png`,
`sections-*-hidden-1920.png`, `d-<layout>.png` with `d-<layout>-before.png` (the previous rules put back in the same
page). Review: Codex GPT-6.1 Sol high, full review of `jellyfin-mod...feat/home-hero-continue` ("approve with fixes",
seven findings, all fixed except that a remembered audio or subtitle choice cannot be written back through the API, so
the database check fails the run instead, which Codex accepted) and six re-reviews of the fix deltas, the last
"approve".

**Not verified here:** the bundle deployed on 18096 itself (it was serving another session's work) and the physical
LG TV; both belong to this slice's acceptance before it is called accepted. Status: **built (not accepted)**.

#### S6 evidence — Next Up by when the show was last watched, 2026-10-08

Same runner, its new `nextup` step, against 18096 as `oleksii` under this session's lease (10:22–10:52 Sydney), tip
`44733d1b66` on `jellyfin-mod` `70e790b26c` (bundle `600992f20c40`). **76 of 76 on Playwright's Chromium 153.0.8010.12
and 76 of 76 on real Google Chrome 153.0.8010.54**, every earlier check included.

| Check | Result (both browsers) |
| --- | --- |
| The show watched most recently | *South Park* S1:E6 "Death" (played, last played 2024-11-10) resumed at 95 % and stopped: watched again now; the show's Next Up stays S1:E10 "Damien" |
| Old rule would have buried it | "Damien" was added 2024-01-10 and last touched 2026-03-16, so 8 resumed titles (*Sugar*, *Late Shift*, *Outlander*, *Bad Thoughts*, *Tacoma FD*, *People We Meet on Vacation*, *Interstate 60*, *Obituary*) would have led it |
| New rule | "Damien" leads Continue Watching, all 8 resumed titles after it; the hero shows *South Park* / `S1:E10 - Damien` |
| Finishing an episode | After *Tacoma FD* S1:E5 is finished the hero moves to *Tacoma FD*'s next episode — the show just watched — rather than to an older title |
| Restored | Every changed item written back and read back equal; every database row of every item played or written identical before and after |

**Two traces the API cannot undo, left on 18096 by runs on 2026-10-08 before the runner's guards existed:**
*Brave New World (2020)* S1:E1 "Pilot" gained two user-data rows under its own id (keys `643e3f99-…` and
`tt9814116001001`), value-identical to its older rows kept under the placeholder item, because Jellyfin writes a row
for every key when it saves an item not saved since the 10.11 migration; and *South Park* S1:E6 "Death" now remembers
audio track 1 and subtitles off (`1|-1`, was `null|null`), which playback stores and the API cannot clear. The watch
state of both (played, play count, position, last played) is as it was. Removing them needs the database itself and
waits for the user's decision. The runner now refuses, before touching it, any item that would gain rows or remembered
tracks this way.

#### S6 evidence — the frosted bar, and the hero over a stale cache, 2026-10-08

Codex (gpt-6.1-sol, high) rejected the Next Up fix delta with one runner P1 (an episode could autoplay before the run
had guarded and remembered it) and two P2s (a Home opened over a stale cache withheld the hero until every refetch
finished, so on a slow network a row took the TV's first focus and the hero then arrived above it; the frosted bar's
fixed dark tint left the light theme's black text unreadable). Fixed: playback is allowed per item only once it is
guarded and remembered; the hero's first choice comes from the cache, later ones wait for the refetches; the tint is
the theme's own bar colour (`--AppBar-background`) at 72 %. The fix delta's re-review: approve, no findings.

Deployed to 28096 through the plugin's web zip (bundle `0205a6d181af` from `4a5554b930`) and run against the served
bundle as `oleksii` under this session's lease (13:02–13:25 Sydney): **98 of 98 on Playwright's Chromium and 98 of 98
on real Google Chrome**, every earlier check included.

| Check | Result (both browsers) |
| --- | --- |
| TV over a stale cache | Cache older than the one-minute staleness, the three feed refetches held 5 s: Play took the first focus 0.7–0.9 s after reload, before any feed answered, and kept it once they did |
| Scrolled bar, dark theme | Glass (blur 14px, tint 72 %) on every computer and phone layout; white text 17.2:1 over the tint on the page ground |
| Scrolled bar, light theme | Glass with the light theme's bar colour; black text 17.6:1 over the tint on the page ground (#f2f2f2) |
| TV bar | Solid `#101010`, no blur |
| Restored | Every database row of every item played or written identical before and after; no other changed row named by any request |

#### S6 — the frosted bar made more see-through, 2026-10-09

Built (not accepted): the user approved the first look on 18096 (bundle `e670776beceb`, `ce2fd6063a`) and is
re-verifying. The 2026-10-08 bar was too opaque, and a first retune (22 %, brightness 0.66) too subtle; the user chose
see-through over the 4.5:1 floor. Values: dark themes the bar colour at 12 %, blur 12, brightness 0.85, saturate 180; light
20 % (brightness 1.1); Apple TV 30 % (brightness 1.15); `contrast(0.7)` in every theme's backdrop filter to flatten the
bright patches behind the labels (chosen over a text halo, an outline and a darker tint: see
`design/topbar-glass-readability.md`). No line or shadow under the bar: the 1px
hairline the first version drew read as a white line and is gone (`box-shadow: none`). TV is unchanged: transparent
gradient scrim, no backdrop filter.

Looked at, not run through the playback runner (a style change is tested by looking): plain page loads of the deployed
18096 bundle as `oleksii`, bar scrolled over the hero and over the first three poster rows, Playwright Chromium. Show-through
is the slope of the bar's grey on the page's, in 16 × 8 px blocks; the label contrast is the labels' colour against the bar's
pixels with the labels hidden, brightest 5 % of blocks (method in the design notes). Bundle `0251b4e71958`
(`7084d7976d`: flatten, no halo), desktop 1920 and phone:

| Theme / layout | Show-through, hero (rows) | Worst label over the hero | Worst label over a poster row |
| --- | --- | --- | --- |
| Dark, desktop 1920 | 0.47 (0.40-0.48) | 3.95 | 3.27 (Movies, brightest poster) |
| Light | 0.55 (0.46-0.54) | 3.73 | 4.27 |
| Apple TV | 0.50 (0.42-0.49) | 4.42 | 5.01 |
| wmc / blueradiance / purplehaze | 0.47 (0.39-0.43) | 3.42 / 3.51 / 3.84 | 2.83 / 2.90 / 3.17 |
| Phone 390 portrait: dark / light / Apple TV | 0.42 / 0.49 / 0.45 | 5.47 / 5.72 / 6.47 | 3.11 / 6.78 / 7.48 |
| Phone 844 landscape: dark / light | 0.44 / 0.52 | 5.91 / 6.09 | 4.40 / 4.30 |
| (2026-10-08 bar, dark, desktop 1920) | 0.27 (0.23-0.28) | 7.62 | 6.82 |
| (see-through bar with a halo, before flatten) | 0.67 (0.57-0.68) | 3.35 | 2.59 |

Flatten trades about 0.2 of show-through for 0.6-0.8 of a contrast point over the worst spots. The cost of the user's
choice remains: the worst label over a real poster is below 4.5:1 in the dark themes (2.8-3.3:1 over the brightest
poster). TV: the header is transparent with its gradient scrim and no backdrop filter, no shadow (unchanged). The runner
`home-hero.mjs` asserts these values (tint, blur 12, contrast 0.7, brightness per theme, no shadow, no hairline, no label
halo) in its layout and glass steps and records the label contrast as information; the TV assertions are unchanged.

**Acceptance** — built browser on the isolated instance in every layout, with disposable
fixtures only, each removed at the end:

- Home hero: Play is present and starts playback for **both** a movie hero and a series hero; the series case
  starts the in-progress or next unwatched episode; a title with nothing playable shows the reason instead of a
  dead button.
- Home: hero honours Latest exclusions and `canPlay`; merged rows sort per W10; the user's Home
  section choices are honoured; a file-less wanted title appears in Recently Added with its mark
  and a reclaimed one does not.
- Browse: W2, W3 and W8 acceptance on the mod grids (sorting and paging with file-less entries,
  combined filters surviving a reload, no blanking, D-pad reachable filter menu; with the plugin
  transport blocked the grid is the native list); Suggestions, Favorites, Collections and Genres
  tabs work inside the page.
- Search: W4 and W13 acceptance (two zones, optimistic add, Undo for admins only, focus stays in
  the field, TMDB down leaves the rest working, TV and mobile operable).
- Details: W5, T14, T19, A7, M8 acceptance on the mod page (Play and resume for owned items,
  mark played, favourite, versions drive playback with the chosen `mediaSourceId`, History,
  retention line, Search releases with the hold and Cancel, Keep by keyboard, Remove with the
  stock confirm, native 404 for a reclaimed title handled); a person and an album still open the
  upstream view through the dispatcher.
- `git diff master -- <each restored upstream file>` is empty; the runner's stock checks pass
  against the stock entry.
- Hygiene: the run's final assertion finds no `JellyfinMod`-prefixed title in any library or in
  `GET /Entries`.

#### S6 evidence — cast images, the browse merge and search, 2026-09-21

On the isolated instance, plugin build from `master` + the fix below, web bundles `fa503504d766`
then `a9435092c681` (`webCommit 45cf9e98d3`), host `12.0.0`. Playwright's bundled Chromium,
headless, signed in as `oleksii`. The instance's web bind mount was removed for these runs so the
plugin serves its own bundle at `/web-mod/`, with the container's own stock web root at `/web/`
for side-by-side comparison; the takeover itself reports `readOnly` / `web_root_read_only` there,
because the image's web directory is root-owned and the service runs as uid 1000.

**Cast and guest-star portraits: not a mod defect.** Reported as "Guests and Cast are empty on new
mod". Driven on a series detail page (`Peaky Blinders`, 28 people, 28 with a primary image tag):

| Shape | Result |
| --- | --- |
| Stock entry at `/web/` | All 28 cards lose `lazy-hidden`; the horizontally visible ones take their `background-image` |
| Mod entry, bundle served from the web root | Identical |
| Mod entry, bundle served from the plugin path (`/web-mod/`) | Identical; portraits render at 1280×900, 390×844 and 1920×1080 with `layout=tv` |

The page's scroll container is `BODY.libraryDocument`, so the lazy loader's viewport-rooted
observer needs the window scrolled, not an inner container. An earlier probe that reported the
cards "never unveiling" had simply not scrolled far enough, on both sides. The `serverId=undefined`
in cast hrefs is present on the stock entry too, so it is a pre-existing fork quirk and not the
cause. **Untested shape:** the genuinely patched `/web/index.html`, which cannot be produced on
this instance for the reason above.

**The mod TV grid was showing each owned series twice, not losing 38 of them.** Measured against
the API rather than by counting cards: the Shows library holds 105 native series, and
`POST /JellyfinMod/Browse` returned 162 rows — 105 native plus 57 catalog entries, 55 of which
were unbound entries naming a title the library already owns (`state: none`,
`jellyfinItemId` unset). The first page of 100 therefore held 67 native series and 33 duplicates,
which is exactly the "67 of 105" that was read as truncation. There is no cap in that path: paging
worked throughout, and a browser walk reached rows 101–162 including all five titles thought to be
unreachable. The fix is in `BrowseController`: the dedup by title identity ran only when no target
library was given, and now always runs, so a title is one row whether or not its entry is bound
(PHASE1 "never see duplicates of accessible owned titles").

After the fix, browser walks with the Next control: Shows 100 + 8 = 108 rows (105 native + 3
entries not on disk) against stock's 105; Movies 54 against stock's 54.

**Stock does page this route.** The claim that stock caps at 100 cards with no paging control is
wrong: the stock grid walks 100 + 5 = 105 and reaches *The White Lotus*, *Will Trent*,
*Yellowstone (2018)*, *You* and *Young Sherlock (2026)*. Nothing is unreachable on either side.

**Search is mod-owned and its upstream row is out.** `apps/legacy/routes/search.tsx` is restored
(`git diff master` empty) and the mod router owns `search`, in both layouts. Typed `peaky` and
observed: mod shows *Shows* plus *Add from TMDB* with the file-state mark on the owned card, and
focus stays in `#searchTextInput`; the fork's own stock entry at `/web-mod/<id>/index.html` shows
only upstream's sections with no `jfmod-` element. Confirmed at 1440×900, 390×844 and, driven by
keyboard rather than a mouse, at 1920×1080 and 1280×720 with `layout=tv`. No page errors.

**Patch surface correction.** §3.2 does not list `apps/modern/features/libraries/`
(`ItemsView.tsx`, `LibraryToolbar.tsx`, `hooks/useLibrary.tsx`, `PlayAllButton.tsx`,
`ShuffleButton.tsx`, `filter/FilterButton.tsx`), which carry the combined-browse mounts for the
modern grids, nor `components/filterdialog/` (`filterdialog.js`, `filterdialog.template.html`,
`filterIndicator.js`) or `components/QueryClientEventHandler.tsx`. They belong in the table with
the `movies.js` / `tvshows.js` row's lifetime.

#### S6 evidence — the detail route, 2026-09-21

Bundle built from the branch and served by the plugin on the isolated instance; Playwright's
bundled Chromium, headless, signed in as `oleksii`.

The mod router owns `details`. It composes the page rather than editing upstream's file: upstream's
template and controller for a native item with the mod's augmentation registered first, the mod's
own controller for a `entryId` with no file, and no mod work at all for anything the catalog does
not know. What that bought back:

| Upstream file | State |
| --- | --- |
| `apps/legacy/controllers/itemDetails/index.js` | restored, `git diff master` empty |
| `apps/legacy/routes/search.tsx` | restored, `git diff master` empty |
| `components/itemContextMenu.js` | restored, `git diff master` empty — nothing wraps the stock More menu now |

The mod's own commands (Search releases, Get another quality, Search now) left the stock More menu
and are plain buttons in the mod's section, so the wrap that used to need `executeCommand`
exported is gone. A monkey-patch was considered and rejected: it would not appear in a diff.

| Page | Observed |
| --- | --- |
| Series (`Peaky Blinders`) | Upstream Play, Trailer, Shuffle, Mark played, Add to favorites, More; Next Up, Seasons, Cast & Crew, Guest Stars; mod Search releases, Keep, History ("Discovered in Jellyfin library"), retention line |
| Movie (`20 Days in Mariupol`) | Upstream Play, Trailer, Mark played, Add to favorites, More; mod Search releases, Get another quality, Keep, Version rows, History, retention |
| File-less entry (`1923`, `state: none`) | Mod page on upstream's template: Keep, Monitor, Remove entry, Refresh metadata, History |
| Person (`A.C. Lyles`) | Upstream view, no mod section — the dispatcher falling through |
| Missing native item | "This item is no longer in the library. Open Home", rendered from the mod's own 404 handling rather than from inside upstream's catch |
| Stock More menu | Opens with upstream's eleven commands and nothing else |

Layouts: movie page verified at 1440×900, 390×844, and 1920×1080 and 1280×720 with `layout=tv`,
no page errors in any. On TV, ArrowDown from the page reaches *Get another quality* and *Search
releases*, so the mod actions are d-pad reachable.

**Not verified.** The reclaim redirect (a native id whose item is gone but whose entry exists,
which should land on `?entryId=`) — no such item exists on the instance; the code path is the one
that already served it, only its caller changed. A native episode shows no mod section because the
server returns no entry for an episode item id on this instance (episodes are discovered at series
level and left unbound); that is a data condition, not the route, and it predates this change.

**Browse stays patched, and that is now the accepted answer (decision 12).** Unlike search and
detail, the mod's browse changes live inside upstream components rather than behind a route, so
owning them would mean mirroring `useLibrary`, `ItemsView` and `LibraryToolbar` — roughly 600
lines to hand-merge forever, which is the cost §3.1 weighs against a patch. Stage B browse is
complete with them in place.

The two legacy controllers were then checked rather than restored on the strength of that, and
they must stay too, for a different reason: **the TV layout is the only layout that reaches them,
and nothing else serves TV browse.** Driven at 1920×1080 with `layout=tv`, the Shows grid renders
100 cards, all of them mod-rendered, with 48 file-state marks and the filter control present.
Restoring `movies.js` and `tvshows.js` today would take the catalog off the TV grid entirely.
They come out with the TV shell slice, alongside the `hometab.js` row that is deferred for the
same reason. **Superseded 2026-09-24 by decision 13:** the TV now browses on the modern grid and both
controllers are back to their upstream text.

#### TV and D-pad shell — handover, 2026-09-24

Work queue item 2 (PLAN). Opus, high effort. Branch `p7-tv`, worktree `.claude/worktrees/p7-tv`, pushed to
`origin/jellyfin-mod`. This agent was stopped by the coordinator before the Chrome pass; everything below is
Playwright-bundled Chromium, headless, against the acceptance instance (28096) serving the branch's bundle at
`/web/` through the takeover.

**Done in code.**

- The mod router owns `home` in every layout. `hometab.js` is back to upstream (`git diff master` empty); the TV
  header's transparent bar is applied by the mod Home tab (`integration/homeChrome.ts`, now a small
  `attachLegacyTopbar` helper) and detached when the tab pauses.
- TV first focus on Home waits for the hero's Play instead of landing on the first upstream row and having the
  hero and merged rows drawn above it (UX §13 rule 2). Back to Home restores focus to the card the user left from
  (UX Principle 3), because the React Home renders afresh where upstream's legacy Home was a cached view.
- **A TV regression found and fixed:** `ModAppLayout` imported upstream's `AppOverrides.scss` statically, so its
  modern-only `.libraryPage { padding-top: 0 !important }` applied on the TV. Every legacy page's toolbar sat
  under `.skinHeader`, and the Movies/TV grids' paging, view, sort and **Filter** buttons were unreachable by
  D-pad (measured: Filter at y=20 under an 87 px header; the fork's stock entry puts it at y=154). The overrides
  now load only with the modern layout, as upstream loads them.
- The TV chrome stays upstream's legacy header, deliberately: it is the D-pad-proven surface, and MUI menus in
  front of a remote would trade its Back and focus model for an unproven one.

**Verified (Chromium, bundle `0350bcab50fa`).** TV 1920×1080 and 1280×720, keyboard only: Home first focus on the
hero Play; Down walks Continue watching → Recently Added → My Media; Enter on a merged-row card opens details and
Escape (Back) returns with focus on that card; Up reaches the header tabs; Favorites and Home tabs by Enter, the
bar detaches and re-attaches; Search opened from the header by Enter, typed query keeps focus in the field,
upstream zone plus Add from TMDB with the file-state mark, both reachable by Down, Back returns Home. Movie detail:
Down reaches Search releases / Get another quality / Keep, Right walks them. Grids: Shows 100 cards on page one of
105 with 48 mod cards and 48 marks; Movies 55 of 55 with 54 and 54; Filter reached by D-pad, the dialog carries the
File group, Back closes it and stays on the grid. No page errors. Desktop 1440×900 and mobile 390×844 (Android UA,
`layout-mobile`): Home hero and sections, search with both zones, detail with the mod section, both grids with
marks, no page errors.

**Not done or not verified at that point** — each resolved or carried into part 2 below.

- The real Google Chrome pass had not run — run in part 2, on the part-2 bundle.
- Physical webOS: not run — still open, see part 2.
- `movies.js` and `tvshows.js` were still patched, left for a user decision — decided (decision 13) and handed
  back in part 2.
- The Search releases picker opened by Enter on TV was not reached by the probe — reached and operated in part 2,
  which also found and fixed why it could never have worked with a quality profile configured.

**Next step (then).** Re-run the probe on real Chrome and decide the two legacy grid rows with the user.

#### TV and D-pad shell — part 2: the modern grid on TV, 2026-09-24

Opus, high effort. Same branch and worktree, fast-forwarded to `origin/jellyfin-mod`. Decision 13 recorded above.
Acceptance instance 28096, the branch's bundle packaged into the plugin and served at `/web/` by the takeover.

**Done in code.**

- `routes/LibraryGridPage.tsx`: in the legacy layouts the mod router sends `movies` and `tv` to upstream's
  `LibraryProvider` + `LibraryToolbar` + `PageTabContent`, the toolbar inside the page under `.skinHeader`. The
  modern layout keeps upstream's own routes. No upstream route table is edited.
- `shell/dpadModals.ts` (+ `.scss`): while an MUI modal is open, every Back key (Escape, 461, 10009, BrowserBack,
  VIDAA Backspace) and every `back` command closes the top pop-up only; focus returns to its opener. On the TV,
  arrows move spatially inside the top pop-up only, Right/Left step into and out of a control nested in a row,
  Enter toggles checkboxes and switch rows, and opening a pop-up focuses its first control. Primary-fill focus on
  MUI controls on the TV, since older webOS has no `:focus-visible`. Installed once from `ModApp`.
- `hooks/useTvGridFocus.ts`: first focus on the first card; Back from details returns to the card left from;
  a focused control that disappears or is disabled hands focus to its twin paging button or the first card
  instead of dropping it to `<body>`.
- `routes/libraryGridPage.scss`: the toolbar is a `focuscontainer-x` (its two ends are a screen apart, so Right
  from the view menu used to pick a card); upstream's TV card focus ring (`show-focus`), which the React card never
  applies; compact alphabet letters on 720-line screens, where the column ran over the header.
- **A pre-existing defect found and fixed:** the release picker rendered `<select is="emby-select">` from React,
  which the v0 custom-elements polyfill rejects (`t.toLowerCase is not a function`), unmounting the picker whenever
  a quality profile exists — in every layout. `components/EmbySelect.tsx` creates it from markup like upstream's
  `SelectElement`.
- **Handed back** (`git diff master` empty on each): `apps/legacy/controllers/movies/movies.js`,
  `shows/tvshows.js`, `components/filterdialog/filterdialog.js`, `filterdialog.template.html`,
  `filterIndicator.js`. `integration/legacyLibrary.{ts,scss}` deleted.
- The probe is committed as `scripts/jellyfinmod-e2e/tv-shell.mjs` (`JELLYFINMOD_TEST_URL`,
  `JELLYFINMOD_BROWSER=chromium|chrome`, `JELLYFINMOD_TV_LAYOUTS`, `JELLYFINMOD_TV_SECTIONS`); its last check is the
  decision-6 hygiene assertion (no `JellyfinMod`-prefixed title in the libraries or in the 159 catalog entries).

**Verified — bundle `a1f72eb7b8ea`, the hand-back included.** Playwright's bundled Chromium 153.0.8010.12 and
real Google Chrome 153.0.8010.53, both headless: **142 of 142 checks pass on each**, identical results. Layouts
TV 1920×1080 and 1280×720 (keyboard only), desktop 1440×900, mobile 390×844 (Android UA), and `desktop-legacy`
1440×900.

| Area | Observed on TV, by keys only |
| --- | --- |
| Shows grid | 100 cards on page 1 of 105, 50 mod cards, 50 file-state marks (legacy grid: 48/48); first focus on the first card |
| Movies grid | 55 of 55, 54 mod cards, 54 marks (legacy: 54/54) |
| Filter | reached along the toolbar by arrows, opens by Enter with focus on the first accordion; File group lists On disk, Not downloaded, Downloading, Reclaimed, Due within 7 days; Enter on Not downloaded filters Shows 100 → 55 cards with the pop-up still open, Enter again restores 100 |
| Sort, View settings | open by Enter with focus inside; Down moves within; Right reaches the grid-view row's settings button, Enter opens card settings, Down walks them |
| Back | Escape **and the remote's 461** close Filter, Sort and View settings, stay on the grid, focus back on the opener; with nothing open, 461 navigates back to Home |
| View menu | Enter opens it, Down + Enter switches to Suggestions (`tab=1`, sections render); 461 returns to the grid tab |
| Paging | Next by remote → 101–105 of 105; when Next disables on the last page, focus stays on the paging buttons (Previous) instead of dropping to the page; Previous back to 1–100 |
| Focus restore | Enter on a card opens details; Escape returns with focus on the same card |
| Release picker | from a movie page: Down to the mod actions, arrows along the row to Search releases, Enter opens it; focus lands on the top release row when the search returns; Up/Down stay inside; Enter on the profile select opens upstream's action sheet and Back closes only the sheet; Escape and 461 each close the picker with focus back on Search releases. Nothing grabbed |
| Home, search, details | unchanged from part 1, all passing |
| Stock entry (`/web-mod/<id>/index.html`, TV, Chromium) | upstream legacy grid, 0 `jfmod` elements, filter dialog without a File group, no page errors |

Page errors: none from the mod. Backing out of any `emby-select` logs upstream's own unhandled
`ActionSheet closed without resolving` (emby-select has no `catch`); stock does the same, and the probe reports it
separately.

**Grid timings, TV 1920×1080, median of three** (Home → grid by in-app navigation; key → focus and key → the second
painted frame over 16–20 arrow presses; Next page to the first new card). Measured on the legacy grid (bundle
`0350bcab50fa`) before the hand-back, and on the modern grid (`a1f72eb7b8ea`):

| | Chromium legacy | Chromium modern | Chrome legacy | Chrome modern |
| --- | --- | --- | --- | --- |
| Shows, first card (ms) | 475 | 464 | 507 | 478 |
| Movies, first card (ms) | 257 | 240 | 279 | 265 |
| Key → focus (ms, Shows / Movies) | 0.8 / 0.8 | 1.1 / 0.8 | 1.3 / 0.7 | 1.2 / 0.7 |
| Key → painted frame (ms, Shows / Movies) | 19.6 / 17.2 | 21.0 / 20.7 | 18.6 / 14.9 | 20.6 / 23.5 |
| Next page, first new card (ms) | 166 | 221 | 187 | 211 |

The modern grid reaches its first card as fast or faster; a key press paints 2–9 ms later (well under one frame);
a page change is 24–55 ms slower. **This is a desktop Mac, not a TV**: an LG TV's CPU renders React far slower, and none of
these numbers stands for the device.

**Differences a user will see.** Six posters per row on the TV, which is upstream's TV card size
(`.itemsContainer-tv > .portraitCard`); the mod's legacy grid showed nine only because its wrapper element defeated
that rule. The view tabs move from the header strip to the toolbar's view menu, which adds Studios and Playlists to
Movies and Collections and Playlists to Shows. Sort and view choices are the modern grid's saved settings, shared
with the desktop, not the legacy grid's. At 1280×720 the page keeps upstream's padding for a two-row header, so a
band stays empty above the toolbar where the legacy tabs used to sit.

**Not done or not verified.**

- **Physical LG TV: not run.** Desktop emulation, in either browser, is not device evidence. Checklist for the
  user, after fully closing and reopening the Jellyfin app on the TV:
  1. Movies and Shows open with a card focused and a visible blue ring on it.
  2. Up reaches the toolbar; Left/Right walk the whole row (view menu, Play All, Shuffle, Filter, Sort, View
     settings, Previous, Next).
  3. Filter → OK opens it with a highlighted row; Down to File, OK, Down to Not downloaded, OK filters the grid;
     OK again clears it; the remote's **Back closes the pop-up and stays on the grid**. Same for Sort and View
     settings.
  4. With nothing open, Back leaves the grid as before.
  5. Next page and Previous page by OK; focus stays on a paging button.
  6. OK on a card, then Back: focus returns to the same card.
  7. On a movie page, Search releases → OK: the picker opens, Up/Down move inside it, Back closes it. Do not press
     OK on a release row — that grabs it.
  8. Scrolling down the grid stays smooth, and the alphabet on the right does not cover the clock.
- The other tabs (Genres, Upcoming, Networks, Episodes, Collections, Playlists, Studios) are upstream's modern tab
  views; only Suggestions was opened and driven by remote.
- `desktop-legacy` was checked for rendering (grids with marks, Home, search, detail), not driven by keys;
  `mobile-legacy` reaches the same route and was not run.

**Instance state.** 28096's packaged bundle was swapped for these runs and the original
(`6219abbfdcab`) restored at the end; the probe leaves no browser-side layout override and creates nothing on the
server.

**Next step.** The physical-TV checklist above. Then work queue item 3.

#### Phase 7 remaining — handover

Kept current by whoever works S11. Last update 2026-09-24 (review fixes), Opus 5.5, high effort.

- **S7, S8, S9, S10: implemented; acceptance partial** (REVIEW-2026-09-24 P7-R2). Plugin `8efe9ea`, `cdb6e7b`; web
  `350c0de050`, `16b71bff3b`, `b4800a09c5`, `7bc5931da2`. Each evidence section below keeps its "Not verified" list;
  what is still missing is named in the S11 steps of *Review fixes — 2026-09-24* below, not left as debt.
- **REVIEW-2026-09-24:** worked 2026-09-24. Thirteen findings fixed and verified, two fixed in the documentation (S7-R4,
  P7-R3), S4-R5 disputed with live evidence, P7-R2 partly closed. Commits and evidence per finding in [REVIEW-2026-09-24.md](REVIEW-2026-09-24.md).
- **S5 (2026-09-24):** image, archive, `--plugin-web`, the §3.4 procedure and the §3.5 tested rows done; see *S5
  evidence*. Publishing to `ghcr.io/capische/jellyfinmod` (renamed `ghcr.io/capische/jellyfin-mod` on 2026-09-25) was authorized by the user directly on 2026-09-24 ("Yes, once
  gh is ready"; `gh` has `write:packages`); published 2026-09-25 after S11 passed (see *Release 0.1.0.0*).
- **§3.4 merge routine: run for real, 2026-09-24** (authorized by the user directly: "Yes, I authorize it"). See
  *S11 evidence*, merge row.
- **S11: passed, 2026-09-25** — see *S11 — result* below.
- **Instance:** see *S11 — result*.
- **Probes:** `scripts/jellyfinmod-e2e/review-fixes.mjs` (S8-R1, S8-R2), `settings-dashboard.mjs` (S7),
  `settings-area.mjs` (S8), `settings-prowlarr.mjs` (S9), `setup-wizard.mjs` (S10), `image-review.mjs` (S5); plugin
  suites under `tests/` (the takeover suite takes a `jellyfinmod-web.zip` path) and the image test
  `tests/image/entrypoint-rewrite.sh`.

#### Review fixes — 2026-09-24

Opus 5.5, high effort. Plugin `732cea3`..`1c1098c`, web `c8e3437e12`..`689bf7151d`. Every plugin suite passes on the
test host (twelve .NET suites plus the image test); PhaseThreeIntegration and PhaseSixIntegration each failed once
on timing in one sequential run of all suites and passed on an immediate re-run, unchanged code.

**Live on 28096, 2026-09-24.**

| Check | Result |
| --- | --- |
| Deploy of plugin `1c1098c` and bundle `07499d1414e2`, then `cb3ac1e01a5b` | Health `patched`, `patchedBy: bundle`; one `interface_patched` history row per change naming both bundle ids and hashes, no path (S4-R4) |
| Base URL `/jfprobe` set without a restart | The host redirected every path (including `/JellyfinMod/Health`) to `/jfprobe/…` and served nothing there (`404`) until restarted — host behaviour, so S4-R5 is disputed. After the restart `/jfprobe/web/` served the page with every asset under `/jfprobe/web-mod/<id>/`, Health `patched`, an `automatic` history row. Restored to an empty base URL and re-rendered |
| Retained bundles | 30 bundles (≈1.8 GB) before; after `1c1098c` three (179 MB), the cap §4.5 always promised (found here, fixed in `1c1098c`) |
| Prowlarr through a synced indexer (P7-R2, S9) | A stand-in Prowlarr and Torznab feed on the test host's Docker bridge (never the production Prowlarr; the two manual indexers on 28096 that point at it were switched off for the run). Source added with a generated key; Test `ok`; Sync created and verified one indexer (`t=caps` with the source key); `GET /Releases` for *Night of the Living Dead* (intent `addVersion`) returned the stand-in release, identity `verified` by `imdbid`, eligible, score 114; the grab passed its 5 s hold and **the acceptance Transmission accepted the torrent**; the queue showed it. Removed with `DELETE /Queue/{id}` `removeFromClient`, no torrent, resume file or data left in the acceptance Transmission. The database, XML and secret store were then restored to the pre-run snapshot, byte for byte for the XML and store, and the indexers re-read exactly as before |
| S8-R1 and S8-R2 in the browser (`review-fixes.mjs`) | **27 of 27 on Playwright's Chromium 153.0.8010.12 and 27 of 27 on Google Chrome 153.0.8010.53**, identical: the mod entry's menu offers *JellyfinMod settings*, the stock entry at `/web-mod/<id>/index.html` does not; on the TV at 1920×1080 and 1280×720, Down from Home reaches *JellyfinMod settings* in four presses, Enter opens the area, the rail reaches Indexers, Right enters the section, Down and Right reach a disposable indexer's Remove, Enter opens the dialog on Cancel, the remote's Back (461) closes it and removes nothing, Right + Enter removes it, Back returns to Home; no page errors; no fixture left |

**Found and fixed on the way:** in the TV settings area Down from a section heading fell back into the rail and
never reached the section's rows; the section column is now a `focuscontainer-y` (amended into `378d8ddd10`).

#### S11 — result: passed (2026-09-25)

**S11 passed** on the final build, verified by a separate Sonnet-high verifier in five runs after the S11 agent's own
runs; every failure was classified and either fixed (mod), corrected in the harness, or shown identical on stock. The
user then authorized the push and the publication directly ("Yes, push and publish", 2026-09-25).

**Commit ids.** Before the push the unpushed S11 history was rewritten once to take host paths out of evidence files
and out of `fresh-env.sh` (which now requires `JFMOD_ROOT` and `JFMOD_SSH`); no source file changed, and the ids in this
section are the published ones. Bundle `21c0905b4568` was built before that rewrite, from the tree that is now
`448113e717`.

**The accepted build.** Plugin 0.1.0.0 for Jellyfin 12.0.0 / .NET 10 — plugin `p7-s11` `e5b3c95` (code of `ad06745`):
`439f727` release changelog and image source label, `d6fdc88` D1, `ad06745` D7, `e5b3c95` README (published image and
tag policy). Web bundle **`21c0905b4568`** (web `448113e717`) on 28096 and in the release candidate image
`606ca92eb2dd`; nothing under `src/` changed after it (only runners and evidence). Deploys to 28096 go *stop → copy the
four package files → start*: copying over the loaded assembly and restarting made the old process log
`BadImageFormatException` / `[FTL]` while shutting down. 28096 is left patched, retention 14 days and off; backups
`backups/pre-s11`, packages `backups/s11-package*`.

**Chromium versus Chrome.** Every runner ran on Playwright's Chromium 153.0.8010.12 and on Google Chrome 153.0.8010.53
with the same results, except where noted per run: the transcode path differs (Chrome keeps HEVC video and converts only
AC-3 audio, Chromium transcodes the video too), stock and mod always matched within a browser, and every browser-only
miss was a race classified below (network transport errors, the double sign-out 401).

**Verification runs (Sonnet high; evidence `evidence/p7-s11/verify/`, `rerun2/` … `rerun5/`).** Run 1 covered the
whole checklist (`.claude/briefs/verify-s11.md` in the workspace): part A on 28096 — smoke, review fixes, security, the
Queue, the settings changes against stand-ins, takeover off and on with hashes, `browser-review` to its end,
`tv-shell`, the settings runners, the full-replacement sweep in four layouts, parity on Chrome (246 PASS, 0 FAIL; 55
movies and 105 series), hygiene — and part B, the fresh install on the image through `fresh-env.sh`. Re-runs 2–5 each
repeated only what changed and what failed. Re-run 5: mobile sweep 49 PASS, 9 NOT PRESENT, 0 FAIL in both browsers;
hygiene PASS (5 143 of 5 143 user-data rows equal, settings equal, four users, no fixture, the verifier's device deleted
and its token refused).

**Verification run 1 (Sonnet high, 2026-09-25; evidence `evidence/p7-s11/verify/`):** everything passed except five
items, classified by the S11 agent:

| Item | Class | Evidence and disposition |
| --- | --- | --- |
| Sweep, TV 1280×720: settings links and Dashboard rows unreachable ("focus stuck at the header's SyncPlay button") | **(c) mod, small** | Reproduced by keys: the links *were* reachable (Down past the last rail step, then Right), but at 720 Right from the first rail steps, and Left from the section's *Next*, jumped into the header, because its SyncPlay button was nearer than the section's first control; the sweep's geometric walk followed it there. Fixed in `518830b551` (settings area and wizard are a `focuscontainer-x`); re-probed at 720 and 1080: Right enters the section, Left returns to the rail, Up reaches the header |
| Fresh install on Chrome: `acquire` NOT VERIFIED, then `import`, `play`, `queue` failing | **(a) harness, one root cause** | The failure screenshot shows the picker "No release passes the profile · 1 rejected": the checklist's `stage` published a 98 MB 1080p **BluRay** release with the group `S11`, and the wizard's profile allows only 1080p WEB-DL (the group `S11` also reads as season 11, found once before). Every later step depended on that grab. Fixed in `984135d716` (a ≈19 MB 1080p WEB-DL, group `JFMOD`, as the passing run staged) |
| `settings-changes` on Chrome: the fallback removed a *JellyfinMod Standin Transmission* after the Dashboard delete passed | **not reproduced** | The page delete removed the created id (the runner waited for it); a client with the same name existed afterwards. Four targeted Chrome and Chromium probes of create → Test → delete through the Dashboard page made exactly one `POST`, one `Test` and one `DELETE` and left nothing. End state was clean. The runner now records every download-client write (`448113e717`), so a recurrence names its source |
| Part B `mobile` did not assert the D8 links | **(a) checklist gap** | `448113e717`: the step now checks the links are shown at 390 px and that tapping *Setup wizard* and *Dashboard* opens each |
| The verifier printed one 28096 session token | hygiene | Its device (`verify`) deleted on 28096 (`DELETE /Devices`), which revokes the token: no device, session or `Devices` row with that app remains |

**Verification re-run 2 (Sonnet high, 2026-09-25; evidence `evidence/p7-s11/verify/rerun2/`):** smoke, review fixes,
the settings area in four layouts (32/32 both browsers), settings-changes (20/20 both; the Chrome leftover of run 1 did
not recur) and hygiene passed. Classified by the S11 agent:

| Item | Class | Evidence and disposition |
| --- | --- | --- |
| Sweep, TV 720: focus "stuck at *Next: Discovery*" before the settings links, the preferences menu and the profile | **(a) harness** | Replaying the sweep's own walk: its focus key was class and position only, and on a 720p screen every rail step scrolls into the same place with the same classes, so it took *Quality profiles*, *Grabbing* … for steps already tried and gave up on keys it had never pressed there. With the element's identity in the key the same walk reaches *Setup wizard* in 13 presses (Down to the last step, Down to the link row, Right, Right), which is the path a remote user has. D9 stays: without it Right and Left left the page for the header |
| Sweep, TV 1080: *Series detail* (`Failed to fetch`, `net::ERR_ADDRESS_UNREACHABLE` on an image) and *Search* (`net::ERR_TIMED_OUT` on an image) | **environment (network)** | Transport errors between the workstation and the test host, not HTTP answers: the same routes passed in every other layout and run. Recorded NOT VERIFIED; re-run 3 repeats the layout once when only such errors occur |
| Sweep, mobile: *Dashboard: General* hidden by the drawer; Chrome *Plugins* and *Plugins → JellyfinMod* | **(a) harness** | On both entries and both browsers, three times each, tapping Open Menu showed the drawer in ≈ 40–80 ms, *General* and *Plugins* opened, the drawer closed, and the Plugins page listed the JellyfinMod card. The sweep pressed Open Menu a second time while the drawer was still opening, closing it; it now opens the drawer only while it is closed |
| Fresh install, `queue` on Chrome: rows render (D6 fixed) but the "automation off" notice check failed | **(a) harness** | The queue showed "Automation paused: Automation is turned off. Free space in the library is below the configured floor." — both reasons true: the switch is off and the test host's disk is past the default 10 % floor. The queue names every reason, the switch first (`constants/queue.ts`), and says "Automation is off." only when the switch is the only one; the check now accepts either |

No product code changed after re-run 2; 28096 keeps `21c0905b4568`, the image keeps `606ca92eb2dd`. Re-run 3 is the
top section of the checklist.

**Verification re-run 3 (Sonnet high, 2026-09-25; evidence `evidence/p7-s11/verify/rerun3/`):** every row passed —
the TV 720 and TV 1080 settings, preferences and Dashboard rows in both browsers, the fresh-install chain on
`606ca92eb2dd` through acquire, hardlink import and the queue — except mobile *Dashboard: General* (NOT VERIFIED, both
browsers). **Class (a), harness.** Reproduced the runner's exact path by hand (user menu → Dashboard → Open Menu → a
real touch tap on *General*) on the mod and the stock entry in both browsers: the drawer opens, the link is on top at
its centre, and *General* opens every time. With a drawer trace, the runner never opened the drawer for that row: the
Dashboard home's *Server* card also links to `#/dashboard/settings`, so its "is the link visible" check found that card
and skipped opening the drawer. It now checks the drawer's own link (and waits for the slide-in to finish); one mobile
run on Chromium: 49 PASS, 9 NOT PRESENT, 0 FAIL. Re-run 4 repeats that row in both browsers.

**Verification re-run 4 (Sonnet high, 2026-09-25; evidence `evidence/p7-s11/verify/rerun4/`):** mobile *Dashboard:
General* and every other Dashboard row passed in both browsers; Chrome's mobile layout passed whole. One Chromium row
failed, *Sign out*, with a 401 on `POST /Sessions/Logout`. **Class (b), upstream:** Sign Out posts `/Sessions/Logout`
twice on the fork's stock entry exactly as on the mod — 16 of 16 sign-outs, both entries, both browsers, desktop and
mobile, two POSTs each (one usually aborted by the navigation to the login page); the mod does not touch the logout
path (`connectionManager.logoutOfServer`, `AppUserMenu` unchanged in that respect). When the second request arrives
after the first has revoked the token the server answers 401; the user is signed out either way. The sweep now names it
as benign (`b662b1a984`). Re-run 5 repeats the mobile layout and forbids API sign-ins or device changes while the sweep
runs.

**Local `master` (workspace note).** A worktree outside this repository's `.claude/worktrees` (not created by S11) has
the local `master` branch checked out at `2132b05175`, the pre-rebase tip; all 14 of its commits are on
`origin/master` `1717a170e4` as rebased equivalents (`git cherry` shows every one as `-`). `patchSurface.js` compares
against the local `master` by default, so builds need `JELLYFINMOD_PATCH_BASE=origin/master` until the coordinator
resets that ref.

**Verification (new workspace rule, 2026-09-25):** re-run 2 is the section *Re-run 2* at the top of the checklist. checklist re-runs go to a separate Sonnet-high verifier, not to
the Opus run. The checklist is `.claude/briefs/verify-s11.md` (workspace, not in this repository): part A on 28096 in
Chromium then Chrome (smoke, review fixes, security, Queue D6, settings changes D2–D5 against stand-ins, takeover off
with hashes, `browser-review` to its end, `tv-shell`, settings runners, the sweep in four layouts, parity on Chrome,
hygiene), part B the fresh install on `424d897d2364` through `scripts/jellyfinmod-e2e/standins/fresh-env.sh` (up,
stage, the throwaway administrator, `s11-fresh.mjs` steps including `breaker` for D7 and `mobile` for D8, the image
recheck, down). Two Opus workers that had started these runs were stopped by the coordinator after about three
minutes; their disposable container, TLS terminator, network, stand-ins and state directory were removed and proved
gone (0 containers, 0 networks, nothing listening on 38096–38119, the directory gone); 28096 was left unchanged
(takeover `patched`, settings equal the pre-S11 snapshot, four users, no `JellyfinMod` title).

#### Release 0.1.0.0 — 2026-09-25

Authorized by the user directly ("Yes, push and publish", 2026-09-25).

- **Pushed (fast-forwards, remote tips checked before and after):** web `jellyfin-mod` `a279641ebf` → `286df3e108`;
  plugin `master` `f443a62` → `e5b3c95`. The retention branch (`p10-retention`) rebases onto these tips.
- **Release build from those tips:** bundle **`ee34ba8ae7a3`** (web `286df3e108`, upstream merge base `134e6add88`;
  nothing under `src/` differs from the verified bundle `21c0905b4568`), plugin 0.1.0.0 built with zero warnings.
  Deployed to 28096 (stop → copy → start, clean start); `retarget-smoke` 8 of 8 on Chromium and on Chrome.
- **Published:** `ghcr.io/capische/jellyfinmod:0.1.0.0` and `:latest` (now **`ghcr.io/capische/jellyfin-mod`**, see the
  rename below), one index
  **`sha256:beb3d41c5b00e945c70c5ef852eb3766cc61018e38adbe8ea589bde4371533bd`** for linux/amd64
  (`sha256:8366d3b6fb54…`) and linux/arm64 (`sha256:6f789416baac…`), built with buildx from the release context on
  `jellyfin/jellyfin@sha256:baba6304…5ef5` (Jellyfin 12.0.0), `SOURCE_DATE_EPOCH` of the plugin tip,
  `--provenance=false`. The registry credential lived only in a temporary Docker configuration, was logged out after
  each use and is not in the keychain.
- **Checked:** both tags resolve to that index with both platforms; the arm64 image pulled by digest and started
  on an empty config patched `/web` with `ee34ba8ae7a3` by itself, registered its repository, Health `401`
  anonymously, the repository `200`; its `JellyfinMod.dll` and `jellyfinmod-web.zip` are byte-identical to the release
  package. amd64 is checked by content only (stock Jellyfin 12.0.0 itself crashes under the workstation's emulation).
- **Renamed and public (2026-09-25, the user's direct decision: "Yes, rename; delete old").** The image is published as
  **`ghcr.io/capische/jellyfin-mod`**. The exact 0.1.0.0 index was copied, not rebuilt, to `jellyfin-mod:0.1.0.0` and
  `:latest`; the user made the package public and deleted `ghcr.io/capische/jellyfinmod`. Checked anonymously with an
  empty Docker configuration: both tags resolve to `sha256:beb3d41c5b00e945c70c5ef852eb3766cc61018e38adbe8ea589bde4371533bd`
  with linux/amd64 and linux/arm64, and the old name answers 403. Every later release publishes under `jellyfin-mod`
  only, and a version tag is never overwritten (fix forward with the next version and move `latest`).

**Next.** Q16, the Trakt indicator, with its own Fable-high review and Sonnet verification.

#### Release 0.1.0.0, republished — 2026-09-28

Authorized by the user directly ("Overwrite 0.1.0.0", 2026-09-27, and "Stick to 0.1.0.0 version until I manually
increase it or say 'publish / release 0.1.0.0 and move to the next version'"). This supersedes the rule above that a
version tag is never overwritten, until the user moves to the next version (workspace `CLAUDE.md`, *Versioning*).

- **Included:** plugin `master` `8d3c6c0` and web `jellyfin-mod` `d9718b3788`: the Trakt indicator (7.1, Q16), the
  Phase 4–6 live-acceptance fixes, and the image entrypoint's same-version upgrade (a later build of the same version
  replaces the installed one, compared by `meta.json` timestamp). Verified before release by the Sonnet checklist
  C0–C12 and approved by the Codex code review.
- **Build:** bundle **`76d08b85c7eb`** reused, not rebuilt: nothing outside `docs/` and `scripts/jellyfinmod-e2e/`
  differs between its source `7bf3356f42` and `d9718b3788`, and re-hashing the `dist/` files the way the manifest
  does reproduces `76d08b85c7eb` over 2367 files (upstream merge base `134e6add88`). Plugin 0.1.0.0 built with zero
  warnings by `scripts/build-release.sh`; `meta.json` timestamp **`2026-09-27T23:54:58Z`**, later than every earlier
  0.1.0.0 build.
- **Published:** `ghcr.io/capische/jellyfin-mod:0.1.0.0` and `:latest`, one index
  **`sha256:dd0949337f166f9d52b14122ddbf3ca4ed95b5f335a0f343ff9ac94103394f89`** for linux/amd64
  (`sha256:3c2960f0ca09…`) and linux/arm64 (`sha256:bea7de66c154…`), buildx on the same pinned Jellyfin 12.0.0 base,
  `SOURCE_DATE_EPOCH` of the plugin tip, `--provenance=false`. The credential lived only in a temporary Docker
  configuration without a credential store, was logged out and deleted, and no ghcr.io keychain entry exists.
- **Checked anonymously** (empty Docker configuration): both tags resolve to that index with both platforms. The arm64
  image, pulled by digest on the Pi and started as a throwaway container on an empty config (port 58096), installed
  the plugin, applied migrations, patched `/web` with `76d08b85c7eb` by itself (`patchedBy: automatic`), registered its
  repository (`200`); Health answered `401` anonymously and `0.1.0.0`, `Ok: true` for a throwaway administrator.
  Container, volumes and image were removed afterwards.
- **Servers already running 0.1.0.0:** the image upgrades in place on recreate, through the same-version upgrade in
  its entrypoint. A server that installed 0.1.0.0 from a plugin repository keeps the first 0.1.0.0 build (2026-09-25)
  until the plugin is reinstalled, because the host does not offer the same version as an update.

#### Release 0.1.0.0, republished with V1 — 2026-09-28

Authorized by the user directly ("Overwrite 0.1.0.0", 2026-09-28), under the standing rule that merged work ships as
0.1.0.0 until the user moves to the next version.

- **Included:** plugin `master` `a48f857` and web `jellyfin-mod` `f88ad4884b`: V1, versions on Jellyfin 12 (accepted
  2026-09-28, [V1.md](V1.md)), with everything in the previous republish.
- **Build:** plugin built from the pushed tip with zero warnings; `scripts/build-release.sh`, DLL sha256 `4a600328…`
  (identical to the build accepted live on 28096 and 48096); bundle **`b2255a8438fc`** reused (source `a5da07cd23`;
  nothing outside `docs/` and `scripts/jellyfinmod-e2e/` differs up to the tip); `meta.json` timestamp
  **`2026-09-28T11:05:58Z`**, later than `2026-09-27T23:54:58Z`, so images already on 0.1.0.0 upgrade in place.
- **Published:** `ghcr.io/capische/jellyfin-mod:0.1.0.0` and `:latest`, one index
  **`sha256:00f309cd687dd0afc751d40fafb4b607eaaab94ab36de2554588410395454fe4`** for linux/amd64
  (`sha256:e0ffefe11fdc…`) and linux/arm64 (`sha256:a757a1211b12…`); buildx builder `multiarch`, pinned Jellyfin 12.0.0
  base, `SOURCE_DATE_EPOCH` of the plugin tip, `--provenance=false`. The credential lived only in a temporary Docker
  configuration with no credential helper on the path; logged out, deleted, no ghcr.io keychain entry.
- **Checked anonymously:** both tags resolve to that index with both platforms. The arm64 image, pulled by digest on
  the Pi and started as a throwaway container on an empty config (port 58096): Health `401` anonymously and `0.1.0.0`,
  `Ok: true` with `versions.v1` and `versions.remove` for a throwaway administrator; `/web` patched with
  `b2255a8438fc` by itself (`automatic`) and served from `/web-mod/b2255a8438fc/`; repository `200`. One [ERR] at
  first start: the host read the plugin's own repository while the server still answered 503 (startup race; `200`
  afterwards). Container, config and image removed afterwards.

#### Release 0.1.0.0, republished with the whole-review fixes — 2026-10-03

Authorized by the user directly ("Squash first, then push and republish", 2026-10-03), under the standing rule that merged work ships as 0.1.0.0 until the user moves to the next version.

- **Included:** plugin `master` `abeffb7` and web `jellyfin-mod` `1924001186` (the squashed whole-codebase review fixes: 60 findings, Codex approve on both repositories, live acceptance on 28096 in Chromium, Chrome and the mobile viewport), with everything in the previous republish. 0.1.0.0 ships detach and keep only: nothing deletes downloaded files automatically; the download cleanup tool is deferred to the next version (user decision, 2026-10-02).
- **Build:** web rebuilt from the pushed tip, bundle **`a8d28bf5c349`** (`webCommit` `1924001186`, upstream merge base `134e6add88`, 2362 files); plugin built from the pushed tip with zero warnings; `scripts/build-release.sh`, DLL sha256 `f5711282…65029`, web zip `977af4e1…dce0`; `meta.json` timestamp **`2026-10-03T04:29:38Z`**, later than `2026-09-28T11:05:58Z`, so images already on 0.1.0.0 upgrade in place.
- **Checked before the push (Pi, throwaway containers on 58096):** fresh install from the candidate: 34 migrations, `/web` patched with `a8d28bf5c349` by itself (`automatic`), repository `200` and registered once, Health `401` anonymously and `0.1.0.0`, `Ok: true` for a throwaway administrator, no [ERR]. In-place upgrade from the published index `sha256:00f309cd…` on the same volume: the entrypoint replaced build `2026-09-28T11:05:58Z` with `2026-10-03T04:29:38Z`, the two new migrations applied (32 → 34, integrity ok), retention and setup state written on the old build read back unchanged, bundle re-patched, no [ERR]. The repair for the withdrawn cleanup-run migrations is a no-op on that path (the published build never ran them); its delete path was exercised by the Phase 5 suite and live on 28096 (`withdrawn-upgrade-live.py`). The DLL in the image is byte-identical to the Mac build.
- **Published:** `ghcr.io/capische/jellyfin-mod:0.1.0.0` and `:latest`, one index **`sha256:b9703e07c4521c21ee56d7957b6d35232552bc91887628d3821c0ef7b98f6a82`** for linux/amd64 (`sha256:3add865fafb4…`) and linux/arm64 (`sha256:0545bf47c02c…`); buildx builder `multiarch`, pinned Jellyfin 12.0.0 base, `SOURCE_DATE_EPOCH` of the plugin tip, `--provenance=false`. The credential lived only in a temporary Docker configuration with no credential helper on the path; logged out, deleted, no ghcr.io keychain entry.
- **Checked anonymously:** both tags resolve to that index with both platforms. The arm64 image, pulled by digest on the Pi and started as a throwaway container on an empty config (port 58096): Health `401` anonymously and `0.1.0.0`, `Ok: true` for a throwaway administrator; `/web` patched with `a8d28bf5c349` by itself (`automatic`) and served from `/web-mod/a8d28bf5c349/`; repository `200`; 34 migrations; no [ERR] (the startup race did not occur). Container, config and image removed afterwards. Rollback: the previous index `sha256:00f309cd…` still resolves.

#### Settings area design fix and the Dashboard drawer entry, republished as 0.1.0.0 — 2026-10-07

Asked for by the user (session "settings design shift"), run alongside Phase 9 in its own worktrees by the user's choice
("Start now, in worktrees"); republishing authorized directly ("Yes, republish 0.1.0.0"), after review and live acceptance.

- **What was wrong.** The settings area (`/catalog/settings`, §5 and S8) and the wizard looked broken next to the Dashboard
  page: upstream's theme gives MUI `Button` the default variant `contained`, so about twenty secondary actions without a
  variant (Replace, Clear, Undo, Test, Edit, Remove, Up, Make default…) drew as filled primary buttons; the `.jfmod-* > *`
  row-spacing rules lost to the emotion class that resets an MUI control's margin to 0, so buttons touched each other and
  their texts; `.jfmod-testline` kept the Dashboard page's `-0.6em` top margin, which pulled the Test line into the secret
  box. The same sweep found the rail and lead links in the browser's default blue, the wizard's stacked Optional sections
  touching, a double dot in the wizard's step notice, switch descriptions 7 px off their label, Next touching Save on a
  phone, the Home setup banner unstyled until the settings page had been opened once, and red Clear/Remove unreadable
  (about 2:1) under the TV's focus fill in a dialog because of the lifted rule's `!important`.
- **Fix (web `jellyfin-mod` `bcc12a88c0`…`67c91a5a59`, mod files only, §3.2 unchanged).** Every button in the settings
  area, the wizard and the Home banner names its variant: commits (Save, Add Prowlarr, Continue) contained, section
  actions outlined, inline actions text, Clear and Remove red text as on the Dashboard page; Replace and Undo take the
  secret box's own text colour. Row-spacing rules also name `.MuiButtonBase-root` / `.MuiFormControl-root` (one class
  above emotion; still child margins, no flex `gap`, UX §13 W11). `.jfmod-danger-text` drops `!important`. Plain colour
  fallbacks precede the new `var()` declarations.
- **Dashboard drawer (plugin `master` `e44e05f`).** The configuration page sets `EnableInMainMenu`, `DisplayName`
  "JellyfinMod" and `MenuIcon` `video_library`, so upstream's Plugins drawer section links to it; only that entry is
  highlighted on the page. No web change.
- **Review.** Codex GPT-6.1 Sol, high: first review request changes (three P2: red on the TV focus fill, and two runner
  gaps); re-reviews 2–3 request changes (runner gaps only, no shipped regression); re-review 4 approve with nits (fixed);
  re-review 5 **approve with nits** — one P3 left: the runner's disabled-colour expectations are the Dark theme's, which
  the runner now states. Records under the session scratchpad (`review-settingsfix-1..5.md`).
- **Live acceptance on 28096** (bundle `a21c898e2a4c` from web `2fb6e5c277`; nothing outside `scripts/` differs up to
  `67c91a5a59`). `scripts/jellyfinmod-e2e/settings-design.mjs`, new: all eleven sections, the secret's Replace and Clear
  states, the indexer and profile editors at every scroll position, all six wizard steps and the Dashboard drawer entry,
  at desktop, mobile, TV 1080 and TV 720, with each button's role checked by variant and painted colours, overlaps and
  touching neighbours, the TV focus contrast in dialogs, the TMDB Test and a Discovery save round-trip — **354/354 on
  Playwright Chromium and 354/354 on Google Chrome**. Regression runners on both browsers: `settings-prowlarr` 9/9,
  `setup-wizard` 23/23, `settings-area` 28/29 — its stale-revision step waits for an error notice that the whole-review
  release (`1924001186`) replaced with the warning "changed somewhere else while you were editing" (class (a), harness;
  the runner predates that change). Retention days put back to 14 after each run.
- **Seen once during acceptance, upstream:** Jellyfin 12.0.0 itself crashed (`SynchronizationLockException` in
  `WebSocketController.DisposeAsync`, `Emby.Server.Implementations`) while browser contexts closed their sockets; Docker
  restarted it. Not mod code; not reproduced in the later runs.
- **Published:** `ghcr.io/capische/jellyfin-mod:0.1.0.0` and `:latest`, one index
  **`sha256:bae873702b5cef2f486512349adb75dafe8d3dc99904dad0b767ef5ca251d667`** for linux/amd64 (`sha256:9fe2f0233ea1…`)
  and linux/arm64 (`sha256:f6c0a1d1f872…`); buildx builder `multiarch`, pinned Jellyfin 12.0.0 base, `SOURCE_DATE_EPOCH`
  of the plugin tip, `--provenance=false`; DLL sha256 `e67456864cc1…`, web zip `2feb130b764b…`, `meta.json` timestamp
  **`2026-10-07T11:24:19Z`**, later than `2026-10-03T04:29:38Z`, so images already on 0.1.0.0 upgrade in place. The
  credential lived only in a temporary Docker configuration without a credential store; logged out, deleted, no ghcr.io
  keychain entry. Both tags resolve anonymously (public). The arm64 image, pulled by digest on the Pi and started as a
  throwaway container on an empty config (port 58096): Health `401` anonymously, `/web` patched with `a21c898e2a4c` by
  itself, repository `200`, no [ERR]; its DLL is byte-identical to the release package; container, config and image
  removed. Rollback: the previous index `sha256:b9703e07c452…` still resolves by digest. 28096 runs this build.

#### Settings buttons: three kinds at the size of Save, and icons in the secret box — 2026-10-08

Asked for by the user on 2026-10-07, starting from "make the clear and remove red brighter" and settled in follow-ups:
"use this styles for buttons in settings" (the Dashboard home's Scan All Libraries / Restart / Shutdown), "3 type of
buttons: grey, blue and red. Red - delete (destruction), blue - important like Save, the rest are grey", grey buttons
"must be the same size as Save", "Restore stock now should be red", blue is the main action of its view, "Icons on buttons
only where they help", and for the secret field "these buttons can be just icons, also test you can inside the field as
button". The user approved a preview on 28096 before review and acceptance. This replaces the red-text Clear and Remove
of the previous section.

- **Rule.** Red destroys: Clear, every Remove, the confirmation's Remove, Delete, Delete this client, Restore stock now.
  Blue is the one main action of a view: each Save, the wizard's Continue, the Home banner's Set up, Add profile, and Sync
  now when a Prowlarr source exists, otherwise Add indexer (the Prowlarr card's Save / Add Prowlarr and Save mappings are
  grey); on the Dashboard page Save, New indexer and New profile. Grey is everything else, Cancel included. All are the
  size of Save; no text, outlined or small button is left. Labelled buttons carry no icon.
- **Web (`jellyfin-mod`, `06163fd26d`…`4d124d9f5c`, mod files only).** MUI's contained Button at its default size, bold,
  as upstream's Dashboard draws its own: `color` primary, `inherit` (the theme's `Button.inheritContainedBg`, the fill of
  upstream's `.raised` Cancel) or `error`. Blue text is dark in every scheme (the Apple TV scheme computes white on its
  cyan, 2.9:1); blue's hover is primary-light (dark text on MUI's primary-dark is 3.9:1); grey's hover is its own fill
  with 12% of the text colour over it (Purple Haze's hover fill is a bright cyan under white text, 1.5:1); in a TV dialog
  the focus fill keeps dark text, one class above `shell/dpadModals.scss`; a focused filled or icon button on the TV gets
  a ring in the text colour. Adjacent buttons sit 0.86em apart (about 12 px, as upstream's Stacks), still child margins;
  a section's own actions take their own line on a narrow screen.
- **Secret box.** Test (Discovery token only, `NetworkCheck` / `network_check`), Replace (pencil) and Clear (red, bin) are
  round icon buttons inside the "Configured" box, at least 40 px, centred, with aria-label and tooltip ("Test token",
  "Replace", "Clear"). The separate Test row is gone: its description and the test's result sit under the box. A result
  shows only beside the saved token it tested (hidden by a pending clear or a later save); a busy Test is refused with
  `aria-disabled`, so the remote keeps its focus on it. Undo is a grey labelled button.
- **Dashboard page (plugin `master` `515e6ab`…`a11d585`).** Upstream's `raised button-submit`, `raised button-delete`
  and `raised`, without `jfmod-btn-sm`; hover and focus states that upstream leaves under 4.5:1 are set for this page
  only, and every focused button takes a shadow ring (upstream's `.emby-button` forbids outlines with `!important`). The
  token's icon buttons match the settings page; a test answer that no longer belongs (a save or a clear made while it
  was out) is dropped whole, with no notice and no reload.
- **Contrast, Dark scheme.** Blue 6.5:1 (hover 7.7:1), grey 10.0:1 (hover 7.0:1), red 5.6:1 (hover 9.3:1); focused, at
  least 6.5:1 in every scheme. Every enabled button in all six shipped schemes keeps 4.5:1 at rest, under the pointer and
  focused (runner-measured).
- **Review.** Codex GPT-6.1 Sol, high: review 1 request changes (three P2: focus lost when Test went busy, a test result
  kept under a replaced or cleared token, Apple TV focus text 2.9:1; four P3); re-review 2 closed them in the web and
  found the Dashboard page's async failure path still able to publish a stale answer; re-review 3 found that path's
  error body read and a reload that dropped edits; re-review 4 **approve**; a focus-ring fix found by acceptance,
  re-review 5 **approve**. Records under the session scratchpad (`review-dangerred-1..5.md`).
- **Live acceptance on 28096** (bundle `3e544bd3a8f2` from web `a721d807a8`; nothing outside `scripts/` differs up to
  `4d124d9f5c`; plugin `a11d585`). `scripts/jellyfinmod-e2e/settings-design.mjs` now asserts each button's kind by its
  words and place, one blue per view, every labelled button the height of Save, no icon on a labelled button, 4.5:1 at
  rest, under the pointer and focused, the six schemes on desktop and the TV, the secret box's icons (order, names,
  size, centring, tooltips, arrow order with rings, Test by Enter keeping focus, the result under the box and hidden by
  a pending clear), and the Dashboard page's kinds, sizes, states and token Test — **688/688 on Playwright Chromium and
  688/688 on Google Chrome** at desktop, mobile, TV 1080 and TV 720. Regression runners on both browsers:
  `setup-wizard` 23/23, `settings-prowlarr` 9/9, `settings-area` 28/29 (the same stale-revision harness step as before,
  class (a)). Retention days put back to 14. **Not republished**: 0.1.0.0 / `:latest` still carry the previous section's
  build until the user approves another overwrite. 28096 runs this build.

#### Settings rows as named icons, and Title Case — 2026-10-08

Asked for by the user on 2026-10-08 from a screenshot of the Indexers rows ("replace this to icons"), then the Quality
profiles rows ("The same here. Find other places like this and update"), and "Replace 'JellyfinMod settings' to
JellyfinMod Settings. Also update Add indexer to Add Indexer and similar." The user approved a preview on 28096 ("go").
The rule is UX §12.1.

- **Row icons.** Every action of a list row is a round icon of at least 40 px, as in a secret's box, named after its row
  in its aria-label and tooltip ("Remove Prowlarr 1337x"): Test `network_check`, Edit pencil, Remove red bin, Make
  Default `star_border`, Move Up / Move Down arrows, Fix `build` (blocker rows), and on the Dashboard page Rebind `link`
  and Keep `push_pin` (episode conflicts). Rows: indexers, quality profiles, path mappings, a profile's quality order
  (the web gains Move Down), blockers, conflicts. Busy actions and moves with nowhere to go are refused with
  aria-disabled, never disabled; a refused icon drops its fill and keeps its glyph in the secondary text colour (8:1);
  the TV's dialog navigation reaches it. The Default chip stays a status chip. Buttons outside rows stay labelled.
- **Title Case** for buttons, page, section, group and dialog titles, rail items, the user menu's *JellyfinMod
  Settings*, the TV settings link, the setup banner's *Set Up*, the wizard's steps, and the queue and release picker's
  own labels (*Remove from Queue*, *Open in Client*, *View Queue*, *Another Quality for …*, *More Movie Results from
  TMDB*), on both pages. Descriptions, status lines, chips and server sentences unchanged; no API change. Left to the
  detail-page and Home hero sessions, which own those files: *Continue watching*, *More info*, and the detail page's
  *Remove entry*, *Search releases*, *Search now*, *Refresh metadata*, *Get again*, *Keep series*, *Stop keeping*,
  *Get another quality*, *Remove this version*.
- **Found by acceptance, fixed:** on the TV the settings page moved the focus to its rail step whenever its data was read
  again, so a row's Test sent the remote to the rail when the list refreshed (pre-existing since S8). It now places the
  focus on the rail once, when the area renders, and afterwards only when the focus was lost.
- **Web** (`jellyfin-mod`, `63a5a6cc87`…`6fa09c7bf7`, mod files only; `AppUserMenu.tsx` changes one string on the mod's
  own line). **Plugin** (`master`, `c86271a`, `f7c274c`, `configPage.html`). Version stays 0.1.0.0.
- **Review.** Codex GPT-6.1 Sol, high: review 1 request changes (P2: initial TV focus could stay outside settings,
  refused arrows faded under 4.5:1, the TV dialog skipped refused icons, two runner defects; P3: an empty refusal note,
  a title-cased section name in a sentence — withdrawn on re-review); re-review 2: every product finding closed, no
  regression, one runner defect left (the focus check could read before the settings reread finished), fixed in
  `6fa09c7bf7` without another round (runner scope rule). Records under the session scratchpad
  (`review-rowscase-1..2.md`).
- **Live acceptance on 28096** (bundle `d58eb8c49a49` from `d456ab5263`; nothing outside `scripts/` and `docs/` differs
  up to the tip; plugin DLL from `f7c274c`). `settings-design.mjs` now also asserts that every list-row action is an
  icon named after its row on both pages, the quality order's refused ends, the TV arrow order along a row and onto a
  refused arrow, the focus after a row's Test once the reread has finished, the row tooltips, and Title Case of titles,
  rail items, labelled buttons and the user menu — **810/810 on Playwright Chromium and 810/810 on Google Chrome** at
  desktop, mobile, TV 1080 and TV 720 (the TV-only check changed after review re-run on Chromium TV 1080, 168/168).
  Regression runners: Chromium `setup-wizard` 23/23, `settings-prowlarr` 9/9, `review-fixes` 27/27 (on the pre-review
  build; `settings-area` TV layouts re-run on the final build, 16/16); Chrome on the final build `setup-wizard` 23/23,
  `settings-prowlarr` 9/9, `review-fixes` 27/27, `settings-area` 28/29 (the known stale-revision harness step, class
  (a)). Retention days put back to 14 after each run; no fixture left. **Not republished**: waits for the combined
  republish after the detail-page fix. 28096 runs this build.
- **Follow-up (runners, not blocking):** `rows-preview.mjs` should delete its preview profile in a `finally` and check the
  deletion.
- **`settings-area.mjs` stale-revision step, fixed 2026-10-08** (`test(settings,p7.s8)`, runner only). It now asserts
  what the shipped page shows for a retention save against a stale revision with an unsaved edit: the competing save,
  the server's 409, exactly one notice, a warning (`role=status`) reading "These settings changed somewhere else while
  you were editing. Your edits are kept until you reload." with one Reload, the edit kept; Reload takes the server's copy
  and clears it; the next save answers 200 with "Saved."; the original days back in the field and the API. The original
  days are read from the API and put back in a `finally` when a step throws (checked with an injected failure). Also
  tightened: both "every section" checks compare the headings with the shipped Title Case titles in order, and the
  remote's Back (461) check asserts the focus on its opener that it names. Port 48096 is accepted. Run on 48096
  (plugin `f7c274c`, bundle `166f18f69c7f` from `9805c2eb8b`): **33/33 on Playwright Chromium 153.0.8010.12; Google
  Chrome 153.0.8010.54 33/33** on its second full run — the first full Chrome run was 32/33, a `CancelledError` page
  error in the mobile layout, not reproduced in nine mobile-only Chrome runs and the second full run (unclassified).
  Codex GPT-6.1 Sol, high, one pass: **approve**, no defects, no hardening ideas. 48096 restored byte for byte afterwards.
- **Found by that run, product (fixed 2026-10-08, next entry):** `PartialSaveError` (`settingsApi.ts`) extends `Error`, and
  ts-loader compiles it to ES5 (`tsconfig` target `ES5`), so `error instanceof PartialSaveError` is false and
  `problemText` answers "The request failed.". Any retention refusal after seed protection was saved loses the sentence
  "Seed protection was saved; retention was not. …"; for a stale revision without an unsaved edit the page shows only
  "The request failed." with no Reload (seen live on 48096). With an edit, the draft's warning replaces it, as above.
  Fix direction: `Object.setPrototypeOf(this, PartialSaveError.prototype)` in its constructor, or a marker property as
  `isSettingsProblem` uses; then `settings-area.mjs` would see the error notice instead of the warning and needs updating.
- **Partial save message under the ES5 build, fixed 2026-10-08** (`fix(settings,p7.s8)` `48c68b4803`, product). The
  partial save is now a marker object, `{ jfmodPartialSave: true, message }` (`partialSave`, checked by `isPartialSave`),
  as `SettingsProblem` already was, instead of an `Error` subclass; it was the only `extends Error` in the web source and
  nothing else in the mod extends a built-in. A stale retention save now shows, with or without an unsaved edit, one error
  (`role=alert`) "Seed protection was saved; retention was not. These settings changed somewhere else since this page
  loaded. Reload to see the current values, then save again." with one Reload; the draft's warning gives way to it (it
  keeps an error that already offers a Reload). `settings-area.mjs` (`85f0f1fb5e`, `1bac1076c0`) asserts both cases (seed
  protection 200, retention 409, that one error, the field unchanged or the edit kept, Reload clears it, the next save
  200) and, from Codex's P3, the revisions under Save against the API; `settings-design.mjs` accepts 48096. Codex
  GPT-6.1 Sol, high: product **approve** with no findings (`review-errfix-1.md`); runner pass **approve** (`-2.md`).
  Live on 48096 (plugin `f7c274c`, bundle `a9f5c21037e4` from `85f0f1fb5e`; later commits touch `scripts/` and `docs/`
  only): `settings-area` **35/35 on Playwright Chromium 153.0.8010.12 and 35/35 on Google Chrome 153.0.8010.54**.
  `settings-design` on 48096: Chromium 836/840, the four failures not from this change — the two TMDB Test checks (48096
  reaches TMDB through its stand-in, which was not running: environment) and, in the mobile layout, Prowlarr's Save,
  Test, Sync Now and Remove wrapping onto two lines 4 px apart in the Indexers section and the wizard (48096 is the only
  instance with a Prowlarr source; 28096 and 18096 have none, which is why the 810/810 runs never met it: **product,
  open, follow-up**). Google Chrome on 48096 the same, 836/840 with the same four. Merged on the user's decision
  (relayed 2026-10-08) not to wait for 18096 or 28096 for a run without those four. 48096 restored afterwards: config
  and cache byte for byte with their metadata, the container's web directory (only the takeover's `index.html` had
  changed) and both containers exited; the TMDB stand-in's proxy was started for a check and stopped again.
- **Follow-up (product, fixed 2026-10-08, entry below):** at 390 px, with a Prowlarr source configured, the Prowlarr box's Save, Test, Sync Now and
  Remove wrap onto two lines 4 px apart in the settings area's Indexers section and in the wizard's Indexers step
  (`settings-design` "no buttons or texts touch", mobile, on 48096). The row needs the button gap between wrapped lines.
- **Follow-up (runners, done 2026-10-08, entry below; from the partial save review):** `settings-area.mjs` could save once right after
  the unedited case's Reload (only the edited case checks the 200), and could assert the page's own server address before
  its first write, beside the port allowlist.
- **Prowlarr row on a phone and the runner follow-ups, fixed 2026-10-08** (`fix(settings,p7.s8)` `807ef4bff5`, product;
  `test(settings,p7.s8)` `643679b40a`, runner). `.jfmod-inlineactions` buttons gain a 0.56em bottom margin, so wrapped
  lines keep the 0.86em the buttons keep side by side, and the row's bottom margin goes from 1.4em to 0.9em; margins,
  not flex `gap`, for older webOS. Measured on 48096 for every such row (Path Mappings, Prowlarr, Restore Stock Now):
  the space below it is 20.67 px against 20.83 px before on desktop and mobile, 27.8 against 28 px on TV 1080; only the
  mobile Prowlarr row wraps. `settings-area.mjs` checks before any write that the page's `ApiClient` talks to the
  instance in `JELLYFINMOD_TEST_URL` and stops otherwise, and saves once after the unedited case's Reload (200,
  "Saved."). Live on 48096 (plugin `f7c274c`, bundle `aeb407ad49d5` from `643679b40a`) with its TMDB stand-in running
  from a scratch state, its 7-day certificates (expired 2026-10-02) re-issued for the run: `settings-area` **39/39** and
  `settings-design` **828/828 on Playwright Chromium 153.0.8010.12 and on Google Chrome 153.0.8010.54**. 828 rather than
  840: with TMDB answering, setup is complete, so the Home setup banner is not shown and its three checks per layout
  are not audited (they passed on 48096 in the partial save run). Codex GPT-6.1 Sol, high:
  product **approve** with no findings, runner pass no defects (`review-errfix-3.md`); one hardening idea left open below.
  48096 restored afterwards: config,
  cache and certificates byte for byte with their metadata, the stand-ins and logs folders unchanged, the container's
  web directory, the stand-in process stopped and all four containers exited.
- **Follow-up (runners, done 2026-10-08):** `settings-area.mjs` could check the page's server again after each reload and
  in the clean-up retries, not only before the first write. Done in `test(settings,p7.s8)` `b06afdba29`: the check runs
  after the TV layout reload and the reload that re-reads the saved days, inside the competing save before its PATCH,
  and inside every clean-up attempt, which refuses to write and reports the server it found. Codex GPT-6.1 Sol, high,
  one pass: **approve**, no defects (`review-errfix-4.md`). 48096 (bundle `aeb407ad49d5`, plugin `f7c274c`):
  `settings-area` **39/39 on Playwright Chromium 153.0.8010.12 and on Google Chrome 153.0.8010.54**; 48096 restored
  byte for byte afterwards and its lease released.
- **Follow-up (runners, done 2026-10-08, from that pass):** after the clean-up's refusal branch reloads the app, wait for a
  signed-in `ApiClient` as the error branch does; check the page's server after the final reload before recording that
  the original days are restored. Done in `test(settings,p7.s8)` `2fd5b4ab03` (one `reloadApp` helper for both clean-up
  branches; the restored-days check requires the reloaded page's server). Codex GPT-6.1 Sol, high, one pass: **approve**,
  no defects, no further ideas (`review-errfix-5.md`). 48096 (bundle `aeb407ad49d5`, plugin `f7c274c`): `settings-area`
  **39/39 on Playwright Chromium 153.0.8010.12 and on Google Chrome 153.0.8010.54**; 48096 backed up afresh after the
  user's manual test, restored byte for byte and its lease released. No runner follow-up is open from this work.

#### Settings buttons, row icons, Title Case and the settings fixes, republished as 0.1.0.0 — 2026-10-08

Authorized by the user on 2026-10-08 ("republish now with the settings work"), one overwrite of `0.1.0.0` and `:latest`,
without waiting for the detail-page fix (which the earlier plan was to combine with it). The version stays 0.1.0.0. This
replaces the "Not republished" notes of the three sections above.

- **Contents.** Web `jellyfin-mod` `3364b4da43` (product code `06163fd26d`…`807ef4bff5`: the three button kinds and the
  secret box's icons, list rows as named icons and Title Case, the TV focus fixes, the partial save message under the ES5
  build, the Prowlarr row's wrap on a phone; the commits after `807ef4bff5` touch `scripts/` and `docs/` only, so the
  shipped code is that of `28d8951899`). Plugin `master` `f7c274c` (`515e6ab`…`f7c274c`: the Dashboard page's button
  kinds, token icons, row icons and Title Case). Nothing from `fix/detail-page-design`, `jellyfinmod-phase9`,
  `feat/home-hero-continue` or `fix/resolution-tier`: plugin `master` had already moved on to the Phase 9 merge
  (`ce9d216`) when this was built, and the release was built from `f7c274c`, not from the branch tip.
- **Build.** Clean detached worktrees of exactly those commits; `npm ci` and `npm run build:production` (bundle
  **`e5ea8cf933aa`**: the bundle id hashes every emitted file and the main bundles embed the web commit, so it differs
  from the `26386ef4bf23` of a `28d8951899` build with the same code); `dotnet build -c Release` 0 warnings;
  `scripts/build-release.sh` into `plugin/artifacts/release-0.1.0.0-settings-buttons` of the main checkout. DLL sha256
  `57e1ec783719…`, web zip `fca5aac99205…`, release archive `698e08756cdd…`, `meta.json` timestamp
  **`2026-10-08T08:17:44Z`**, later than `2026-10-07T11:24:19Z`.
- **Before the push, on the Pi (arm64, image built natively from the same context, throwaway container on 58096).**
  In-place upgrade from the published index `bae873702b5c…`: the entrypoint logged "replaced JellyfinMod 0.1.0.0 build
  2026-10-07T11:24:19Z with build 2026-10-08T08:17:44Z", installed DLL `57e1ec783719…`, `/web` patched with
  `e5ea8cf933aa`, anonymous Health `401`, repository `200`, no [ERR]. Fresh install on an empty config: the same DLL and
  bundle, Health `401`, repository `200`, no [ERR].
- **Published:** `ghcr.io/capische/jellyfin-mod:0.1.0.0` and `:latest`, one index
  **`sha256:5c81e4839c152cc00fd47f30cd4eccb1b43a87d5fe50bff647c7f48d384a5927`** for linux/amd64
  (`sha256:b789a33a1500…`) and linux/arm64 (`sha256:4b244169cd5f…`); buildx builder `multiarch`, pinned Jellyfin 12.0.0
  base, `SOURCE_DATE_EPOCH` of `f7c274c`, `--provenance=false`. The credential lived only in a temporary Docker
  configuration with no credential helper on the `PATH`; logged out, deleted, no ghcr.io keychain entry. Both tags
  resolve anonymously to the same index (public).
- **arm64 smoke test after the push**, pulled anonymously by the index digest on the Pi, empty config, throwaway
  container on 58096, run three times: Health `401` anonymously, `/web` patched with `e5ea8cf933aa` by itself,
  repository `200` once started, the installed DLL and the image's DLL byte-identical to the release package
  (`57e1ec783719…`), `meta.json` `2026-10-08T08:17:44Z`. Each run logged one [ERR]: the host's Update Plugins task read
  `http://localhost:8096/JellyfinMod/Repository` before "Core startup complete" and got `503` — the documented,
  harmless first-start race (the pre-push fresh install happened not to hit it). Containers, configs and images removed.
- **Rollback:** the previous index `sha256:bae873702b5cef2f486512349adb75dafe8d3dc99904dad0b767ef5ca251d667` and the one
  before it, `sha256:b9703e07c452…`, still resolve by digest
  (`docker buildx imagetools create -t …:0.1.0.0 -t …:latest ghcr.io/capische/jellyfin-mod@<digest>`).

#### Resolution tier fix, republished as 0.1.0.0 — 2026-10-09

Authorized by the user on 2026-10-09 ("republish 0.1.0.0 with the resolution fix"), one overwrite of `0.1.0.0` and
`:latest`. The version stays 0.1.0.0. The user chose to ship plugin `master` as it stood and to keep the published web
bundle.

- **Contents.** Plugin `master` `cb5c6f9`: the resolution fix (a version's tier is the larger of its width and height tiers,
  on Jellyfin 12's own boundaries, so a 3840×1600 file is 2160p and 1920×800 is 1080p; used by the version rows and by
  retention's ranking) and `a637fb4` (bindings whose item is gone). Web unchanged: the published bundle **`e5ea8cf933aa`**
  (web `3364b4da43`), taken from the 2026-10-08 release archive, so nothing from `12322785b6` (home hero, glass top bar),
  `fix/detail-page-design` or Phase 9 ships.
- **Build.** Clean detached worktree of `cb5c6f9`; `dotnet build -c Release` 0 warnings; `scripts/build-release.sh` into
  `plugin/artifacts/release-0.1.0.0-resolution-tier` of the main checkout. DLL sha256 `fe47aaac3241…` (no Phase 9 code),
  `meta.json` timestamp **`2026-10-09T02:48:51Z`**, later than `2026-10-08T08:17:44Z`.
- **Before the push, on the Pi** (arm64, image built natively from the same context, throwaway containers on 58096, a
  throwaway administrator): fresh install and in-place upgrade from the published index `5c81e483…` (the entrypoint logged
  "replaced JellyfinMod 0.1.0.0 build 2026-10-08T08:17:44Z with build 2026-10-09T02:48:51Z"): authenticated Health `200`,
  plugin 0.1.0.0 `Active`, one plugin folder holding DLL `fe47aaac3241…`, Health reports bundle `e5ea8cf933aa` with the
  takeover `patched`, `/web` serves the JellyfinMod entry, no [ERR].
- **Published:** `ghcr.io/capische/jellyfin-mod:0.1.0.0` and `:latest`, one index
  **`sha256:9c3525549ed611922384b4a22bb260578282ba7e14c5d26918e0baed651a3970`** for linux/amd64
  (`sha256:21f289505b46…`) and linux/arm64 (`sha256:b86952d17774…`); buildx builder `multiarch`, pinned Jellyfin 12.0.0
  base, `SOURCE_DATE_EPOCH` of `cb5c6f9`, `--provenance=false`. Credential only in a temporary Docker configuration with no
  credential helper; logged out, deleted, no ghcr.io keychain entry. Both tags resolve anonymously to the same index.
- **arm64 smoke test after the push**, pulled by the index digest on the Pi: the same checks as before the push, fresh and
  upgrade from `5c81e483…`, all pass. Each start logged the documented first-start [ERR] (the Update Plugins task read the
  repository before startup finished and got `503`). Containers, configs and the candidate image removed.
- **Rollback:** the previous index `sha256:5c81e4839c152cc00fd47f30cd4eccb1b43a87d5fe50bff647c7f48d384a5927`, then
  `sha256:bae873702b5c…`, still resolve by digest.

#### Home hero and frosted top bar, republished as 0.1.0.0 — 2026-10-09

Authorized by the user on 2026-10-09 after testing both on the isolated instance ("Looks great. Push and release and
republish"), one overwrite of `0.1.0.0` and `:latest`. The version stays 0.1.0.0.

- **Contents.** Web `jellyfin-mod` `aa88dbd42d`, bundle **`d3efe2e4444e`**: the Home hero and Continue watching (`12322785b6`,
  Next Up ordered by last watched) and the final scrolled top bar (see-through glass: the theme's bar colour at 12 %, light
  20 %, Apple TV 30 %; blur 12px, `contrast(0.7)`, brightness 0.85 / 1.1 / 1.15; no label halo, no hairline; TV bar stays
  transparent), with the runner and design notes (`docs/jellyfinmod/design/topbar-glass-readability.md`; the comparison
  images show the user's library artwork, are kept locally and are not in the public repository). Plugin `master` `7290d31`,
  code unchanged since `cb5c6f9`; Phase 9 and `fix/detail-page-design` do not ship.
- **Build.** Clean detached worktree of plugin `7290d31`; `dotnet build -c Release` 0 warnings; the web dist built once from
  `aa88dbd42d` (the bundle tested below); `scripts/build-release.sh` into
  `plugin/artifacts/release-0.1.0.0-hero-glass` of the main checkout. DLL sha256 `46a07045bd52…`, `meta.json` timestamp
  **`2026-10-09T10:54:49Z`**, later than `2026-10-09T02:48:51Z`.
- **Before the push.** On 18096: `home-hero.mjs` steps `d` and `glass` (layout and glass, desktop 1920, phone 390, 844
  landscape, TV 1920, all themes) 187/187 on Chromium and 187/187 on real Chrome, plus plain page loads of Home over the hero
  and a poster row in dark, light and Apple TV on desktop, phone 390 and 844 landscape and the TV bar transparent, 23/23 on
  each. Not run in this pass: the playback steps (`a`, `finish`, `b`, `nextup`, `c`, `sections`), unchanged since their
  acceptance. Known intermittent: the TV step "Up from the hero reaches the bar" failed in about half of the repeat runs when
  the instance served the page (focus on "Set Up"), passed in both full runs and 4/4 when the runner served the bundle from
  loopback; cause not found, not caused by the glass change (TV styles unchanged). Codex `gpt-6.1-sol` high: first pass
  approve with fixes (P1 the runner's `JELLYFINMOD_WEB_ENTRY` could name another instance, fixed; P3 stale handover text),
  re-review of the fix approve. On the Pi (arm64, image built natively, throwaway containers on 58096, throwaway
  administrator): fresh install and in-place upgrade from the published index `9c352554…` (the entrypoint logged "replaced
  JellyfinMod 0.1.0.0 build 2026-10-09T02:48:51Z with build 2026-10-09T10:54:49Z"): Health `Ok`, plugin 0.1.0.0 `Active`,
  bundle `d3efe2e4444e`, takeover `patched`.
- **Published:** `ghcr.io/capische/jellyfin-mod:0.1.0.0` and `:latest`, one index
  **`sha256:73e5fb87ec5e56103795a3e070bfe7b30b2aa93309e229cdacef4b8c9e934d00`** for linux/amd64 (`sha256:299b1cfb6f95…`) and
  linux/arm64 (`sha256:7ffc6571ce0e…`); buildx builder `multiarch`, pinned Jellyfin 12.0.0 base, `SOURCE_DATE_EPOCH` of
  plugin `7290d31`, `--provenance=false`. The first push moved only `:latest`; `0.1.0.0` was then pointed at the same index
  with `imagetools create`. Credential only in a temporary Docker configuration with no credential helper; logged out,
  deleted, no ghcr.io keychain entry. Both tags resolve anonymously to the same index.
- **arm64 start after the push**, pulled by the index digest on the Pi: first start (two "Startup complete" lines), Health
  `Ok`, version 0.1.0.0, bundle `d3efe2e4444e`, commit `aa88dbd42d`, takeover `patched`. Container, config and image removed.
- **Rollback:** the previous index `sha256:9c3525549ed611922384b4a22bb260578282ba7e14c5d26918e0baed651a3970`, then
  `sha256:5c81e4839c15…`, still resolve by digest
  (`docker buildx imagetools create -t …:0.1.0.0 -t …:latest ghcr.io/capische/jellyfin-mod@<digest>`).

#### Top bar on every page with a fade, republished as 0.1.0.0 — 2026-10-10

Authorized by the user on 2026-10-10 ("Release the lease and republish 0.1.0.0") after they looked at it on 18096 (reload of
`/web-mod/`), one more overwrite of `0.1.0.0` and `:latest`. The version stays 0.1.0.0.

- **Contents.** Web `jellyfin-mod` `2c83810caf`, bundle **`63b3d9261349`**: the frosted top bar now applies on every page on
  computer and phone, not only Home (`ModAppLayout` no longer gates `jfmod-homeAppBar` on `/home`; the class keeps its
  Home-era name), and it fades between transparent and glass over 250 ms instead of switching (the transparent state carries
  the neutral filter list so `backdrop-filter` interpolates). Both were folded into the flatten commit, so every web commit from
  it on was rewritten (the hashes quoted in the entry above are the pre-rewrite ones the image of 2026-10-09 was built from).
  TV bar unchanged (transparent). Plugin `master` `9459ce5`, code unchanged since `cb5c6f9`; Phase 9 and
  `fix/detail-page-design` do not ship.
- **Build.** Clean detached worktree of plugin `9459ce5`; `dotnet build -c Release` 0 warnings; the web dist built once from
  `2c83810caf` (the bundle the user looked at); `scripts/build-release.sh` into
  `plugin/artifacts/release-0.1.0.0-topbar-all-pages` of the main checkout. DLL sha256 `6b553b4f6354…`, `meta.json` timestamp
  **`2026-10-10T04:09:07Z`**, later than `2026-10-09T10:54:49Z`.
- **Before the push.** The user checked the finished bar on the isolated instance 18096. Run on the Mac (linux/arm64, image built
  there, throwaway container on 127.0.0.1:58096, throwaway administrator): fresh install and in-place upgrade from the published
  index `73e5fb87…` (the entrypoint logged "replaced JellyfinMod 0.1.0.0 build 2026-10-09T10:54:49Z with build
  2026-10-10T04:09:07Z"): Health `Ok`, plugin 0.1.0.0 `Active`, bundle `63b3d9261349`, takeover `patched`. **Not run in this pass:**
  the `home-hero.mjs` runner and the real-Chrome pass, and a Codex review of this delta (a one-line class change and one CSS
  rule, accepted by the user's own check).
- **Published:** `ghcr.io/capische/jellyfin-mod:0.1.0.0` and `:latest`, one index
  **`sha256:041c81fa3432b326d30491eb8d1da1476a98a6ef8d4a35d1be52842fe08dcfef`** for linux/amd64 (`sha256:1b5774593082…`) and
  linux/arm64 (`sha256:ed5893da9fb2…`); buildx builder `multiarch`, pinned Jellyfin 12.0.0 base, `SOURCE_DATE_EPOCH` of plugin
  `9459ce5`, `--provenance=false`. `:latest` was pushed by the build and `0.1.0.0` pointed at the same index with
  `imagetools create`. Credential only in a temporary Docker configuration with no credential helper; logged out, deleted, no
  ghcr.io keychain entry. Both tags resolve anonymously to the same index.
- **arm64 start after the push**, pulled by the index digest (on the Mac): first start (two "Startup complete" lines), Health
  `Ok`, version 0.1.0.0, bundle `63b3d9261349`, commit `2c83810caf`, takeover `patched`. Container, config and image removed.
- **Rollback:** the previous index `sha256:73e5fb87ec5e56103795a3e070bfe7b30b2aa93309e229cdacef4b8c9e934d00`, then
  `sha256:9c3525549ed6…`, still resolve by digest
  (`docker buildx imagetools create -t …:0.1.0.0 -t …:latest ghcr.io/capische/jellyfin-mod@<digest>`).

#### Settings polish — 2026-10-09/10 (`fix/settings-polish`, built, not accepted)

The user's list after looking at the live Dashboard page on an acceptance instance (UX §12.1, *Settings polish*). Both
pages carry it: the settings area (React) and the plugin's Dashboard page `configPage.html`, which the screenshots showed.

- **Test icon.** Design C2 "Gauge" (user, 2026-10-10, designed in its own session; the first build drew a tick or cross
  on the corner and was replaced): signal arcs with a needle as the whole indicator, with no corner mark. Idle is the text
  colour; while the test runs the needle sweeps across the arcs and the row's status reads "Testing…" (a polite live
  region); a pass turns the glyph green; a failure red with the needle dropped. The row no longer carries "verified
  <date>": the date is in the tooltip ("last checked …", or why it failed). Applies to the indexer rows and the TMDB token's
  box.
- **Hover** scales an icon 1.08 over 140 ms (transform and opacity only), none under reduced motion.
- **The TMDB token is one field.** Replace turns the Configured box into the input with a round Save and a round Keep inside
  it at the right; Save writes just the token (one PATCH) and then starts its Test. The other secrets have no field Save.
- **Number fields' spin arrows** are drawn for a dark field (`color-scheme`), ≥ 4.5:1 in all six schemes.
- **Aligned fields (Dashboard page only).** `alignFieldRows()` gives every label of a row of columns the height of the
  tallest; changed screens: Download Client (Username/Password, folders, label/link), Grabbing, Import and Seeding (Seed
  Floor, Cadence and Files), Retention, Automation; the settings area has no side-by-side rows.
- **Diagnostics** lists scroll in a fixed-height focusable region with a time on each entry, newest first. Plugin: additive
  `detectedAt` (episode conflict) and `addedAt` (entry in a removed library, when it was catalogued), UTC, no migration;
  `PhaseOneSmoke` asserts them through the real host.
- **Evidence** (local environment `alpha`, Playwright Chromium 153 and Google Chrome): see the run results in the session
  report; runner `scripts/jellyfinmod-e2e/settings-polish.mjs` (Torznab server of its own, real pass and fail, hover, token
  Save then Test, alignment, spin arrows, scrolling diagnostics). Codex review 1: request changes, seven findings, six closed
  (the reduced-motion veil was declined: a colour change is not motion); the fix-delta re-review waits for the Codex usage
  reset.

#### S11 evidence

Running record, 2026-09-24/25. Plugin revisions and bundle ids per row; evidence files under
[`evidence/p7-s11/`](evidence/p7-s11/) (`image/`, `parity/`, `runner/`). No LAN address, host path or secret in any of
them.

| Step | Result |
| --- | --- |
| §3.4 upstream merge, run for real (2026-09-24) | Upstream tip `134e6add88` (one pending Weblate translation). `master` `2132b05175` → **`1717a170e4`** (14 production commits replayed, no conflict); `jellyfin-mod` `cbaf51c6f4` → **`a279641ebf`** (`git rebase --onto` the new `master` from the old fork point, 144 commits, no conflict; the only diff against the old tip is `src/strings/ja.json`). Upstream touched no §3.2 or mirrored file and renamed nothing. Stock entry of `master` built; mod build: patch surface "§3.2 matches the 22 upstream files", boot guard passed, tsc 0, stylelint 0, bundle `9fe379afd867`, `upstreamMergeBase` `134e6add88`. `PhaseSevenTakeoverIntegration` with the new zip: exit 0. Deployed to 28096; `retarget-smoke` 8/8 on Chromium and Chrome. Pushed atomically, `--force-with-lease` against both recorded tips; `git ls-remote` shows `1717a170e4` and `a279641ebf` (re-verified 2026-09-25). `p10-retention` (web and plugin) is based on the old tips and needs a rebase before its next push. `patchSurface.js` compares against the local `master` ref, so after a remote rewrite set `JELLYFINMOD_PATCH_BASE=origin/master` until the local ref is reset |
| 1 Fresh install, image, empty config (Chromium and Chrome) | Plugin installed, 22 migrations, `/web` patched with no administrator step (`automatic`), repository once. The JellyfinMod wizard end to end with a stand-in TMDB over real HTTPS (`--add-host` + its CA inside the disposable container only), stand-in Prowlarr, Torznab and Transmission: refusals (`destination_inside_library`, `/dev/shm` as a second filesystem, unverified mapping, empty profile, cutoff outside the allowed qualities, the 409 `acquisition_not_ready` verbatim), resume in a new session, Dismiss, TV reachability at both sizes; search, grab, hardlink import (link count 2), play to the end. **Four defects found and fixed** (D1–D4 below). Final image: 66/66 on Chromium, Chrome the same |
| 1 T18 and Phase 6 on the fresh install | T18 with a one-minute window: the file reclaimed, folder, `.nfo`, subtitle and poster kept (decision 5), entry and history kept; item 5 (seeding below goal blocks, `seed_goal_unmet`) PASS. Phase 6 checklist through the settings area: items 1–6, 9–11 PASS; the breaker had **no queue banner** (fixed, `ad06745` + `bf0d41131b`, suite-verified, not yet in the browser); a new episode after its delay and an upgrade to cutoff were **not verified** live (no TV stand-in; time) — both stay covered by `PhaseSixIntegration` |
| 2 Takeover matrix, image's own web directory | Restart twice (no double patch), hand edit and host-upgrade simulation repaired (`.prev` kept), `--force-recreate` re-patched, takeover off from the Interface section **byte-identical (`cmp`) to the host image's `index.html` `a1308635…cfbe3`** also after a recreate, on again, failsafe with the bundle directory deleted and with the plugin disabled (no blank page, no loop, four layouts), manual recovery, read-only web root, `JELLYFINMOD_UI_TAKEOVER=false`, repository removed / re-added / never twice. The image's entrypoint reinstalls a missing plugin at every start, so the "plugin folder removed" failsafe row cannot occur in the image shape, and a Dashboard uninstall is undone by the next start (stock stays only because the switch is off); removing the mod from the image means using the stock image |
| 2 Upgrade with sessions left open (28096, bind-mounted shape) | `upgrade-sessions.mjs`, Chromium: a desktop and a TV-1080 session on bundle `991019ca45ec` kept working across the deploy of `9fe379afd867` and a restart (21 and 6 lazy requests served from the retained bundle path, no failure, no page error); a full reload ran the new bundle; **6/6**. Chrome not run. A real upgrade between two plugin *versions* is impossible: only 0.1.0.0 exists; not faked. Rollback to `0.1.0.0-pre-merge`: the image rolled back, the entrypoint kept the plugin folder (never downgrades), as designed |
| 3 Stock parity (28096, takeover shape) | Mod side `/web/` (patched), stock side the fork's stock entry at `/web-mod/<id>/index.html`. **Chromium 245 PASS / 1 FAIL** (a 30 s page timeout in the two-version check, passed on two re-runs: flake) on `9fe379afd867`; **Chrome 246 PASS / 0 FAIL**, 2 allowed skips (no box set, no m2ts) on `3b7675071649`. Inventory 55 movies and 105 series identical on stock, mod and the API, every season and episode, also in both TV layouts. Seek, stop-and-resume, audio switch, subtitle switch and subtitle off pass on *Highlander*, *David Beckham Infamous*, *Mercy* (4K HDR) and *Lessons of Tolerance*. User data restored and proved at database level (5 143 rows identical) |
| 3 Parity triage (user, 2026-09-24) | Every failure of the stale 2026-09-22 run and of the iterations is **class (a), harness**: the B4 "Ends at" badge read across a minute boundary; ten un-paced ArrowRight presses coalescing into one skip; a stop point below the server's 5 % resume minimum and a 30 s wait shorter than a 4K start; "Remember selections" carrying one side's track choice into the other; a title whose only subtitle was already on; "More like this" cards varying per request; the mod's merged Continue Watching row (accepted design); Backspace instead of Escape for TV Back. No (b), **no (c)**. Table and per-row evidence: `evidence/p7-s11/parity/parity-report.md` |
| 3 Stock with the takeover off, 28096 | **Not yet run** (next step 2). On the image it passed byte-identically (step 2 row) |
| 4 Image shape | As step 2 rows; mobile and TV layouts on the image pass |
| 5 Full-replacement sweep (`replacement-sweep.mjs`, Chrome, four layouts, opened from the shell, TV by keys) | 175 PASS, 10 FAIL, 15 NOT VERIFIED, 32 NOT PRESENT (no music, live TV, books, photos, playlists or collections library on 28096). The failures: **the Queue crashed for an administrator** on desktop and mobile (product, fixed `41b62de63d`, not yet deployed); Dashboard sub-pages on TV — no arrow key leaves the drawer's first link, **identical on the stock entry** (class b); the TV shell has no link to the metadata manager or the Queue (reached by address); the rest harness (mobile selectors, a SyncPlay focus trap at 720, one missed click). Chromium sweep not run |
| 6 Security | `security-sweep.mjs`, **14/14 on Chromium and on Chrome** (and again in the final runner pass): a disposable non-administrator (no password), 58 routes anonymous 401 and ordinary 403 (Health 200), anonymous bundle and repository 200, nine traversal forms 404, leak check over 146 responses against every value in the secret store, the ordinary user's menu without *JellyfinMod settings* or Dashboard and the settings area and wizard refusing on desktop and mobile with no settings request sent; the user deleted and gone (user, list, devices) |
| 7 Browser runners, 28096, bundle `aa4774e84dbf` | Chromium / Chrome: `retarget-smoke` 8/8 both; `tv-shell` 135/135 and 134/135 (one Back-focus miss at 720 on Chrome only, unclassified); `review-fixes` 27/27 both; `settings-area` 32/32 both; `settings-dashboard` 9/9 and 8/9 (a first-try timeout, NOT VERIFIED); `settings-prowlarr` 9/9 both; `takeover-review` 10/10 both; `security-sweep` 14/14 both; `browser-review` stops at "Keep is not reachable by ArrowDown" on TV 1080 in both browsers (unclassified; the rest of it not run) |
| P7-R2 remainder | Secret Replace / Clear / Undo and the Transmission, import-path, indexer and Prowlarr Tests (wrong credential, unreachable, timeout) from the page against stand-ins: PASS on the fresh install. Ordinary-user browser check: PASS (step 6). Feature eslint: **silent** (137 → 0, behaviour-neutral refactor, `0b753fbb4b`, `4f35279cff`) |
| Plugin suites (test host, SDK 10.0.401) | All eleven pass on plugin `p7-s11` (`PhaseFourIntegration` updated for the first-client rule; `PhaseSixIntegration` for the breaker reason) |
| Physical LG webOS (6–22) | Not run — the user's own check; checklist in the S11 report |

**Defects found by S11 and fixed** (all mod-only; each re-verified live except where noted):

| | Defect | Fix |
| --- | --- | --- |
| D1 | A fresh install could not leave wizard step 2: the step needs a *selected* client and the only selector is step 5 | plugin `d6fdc88`: a client created when none exists is selected; reviewed (Fable, high), narrowed so a deliberate "None" with clients present is never changed |
| D2 | The import-path probe and Prowlarr *Sync now* results vanished | web `52f0b7d1b9` |
| D3 | *Add an indexer* always failed validation (`automateTitleMatches: null`) | web `20c705934d` |
| D4 | A saved replaced secret stayed an empty "New …" field | web `20c705934d` |
| D5 | A new download client with a blank username failed validation (`username: null`), and validation errors named no field | web `d461cb838c`, `73c72dafef` (found by the review) |
| D6 | An administrator's Queue crashed with its first row (`<button is=…>` against the custom-elements polyfill) | web `41b62de63d` — verified on a disposable container, **not yet on 28096** |
| D7 | The indexer breaker never reached the queue banner | plugin `ad06745`, web `bf0d41131b` — suite-verified, **not yet in a browser** |
| D8 | On a phone the settings area hid its link list, so after setup there was no way to the setup wizard or the Dashboard from it | web `5ced2c7f2a` (found by the sweep) — **not yet verified in a browser** |
| D9 | On a TV at 1280×720, Right from the first settings-rail steps and Left from a section's *Next* jumped into the header | web `518830b551` (found by the sweep, verification run 1) — re-probed by keys; awaiting verification re-run 2 |

### S6.T — the title page takes over upstream's item detail controller (ip.17 onward, 2026-12-21)

The user, on a title page that showed only its picture and text first ("why can't you display buttons, play time and episode
information besides images? … One request can give all information"), then "Can jellyfin code be improved or rewritten for
performance?", chose **option 3**: the mod's title page takes over every duty upstream's `itemDetails` controller has on a movie's
and a series' page, slice by slice, until the controller no longer runs there; and, on the first profile ("12% is a tiny part of
2 sec, I expected ms"), the page's own costs are targets as much as the controller's. The episode page, the season page, the
person page and the phone keep theirs unless a slice says otherwise. Owner: this section; each slice is an `ip.` task in PLAN.md.

**Where the time goes (profile, before slice 1).** Playwright Chromium, TV 1920 × 1080, CPU 20×, local charlie, a series (Peep
Show) selected 1 s then opened: page shown at 1767 ms, the main thread busy 1261 ms of it. By source (inclusive, overlapping):
React's own work 844 ms, the mod's design code 457 ms, the mod's integration code 374 ms (of it `nativeEntryDetails` 201 ms,
`titlePage` 81 ms), upstream's controller about 150 ms (`reload` 71, `reloadFromItem` 66, the people row 36, `cardBuilder` 35,
`scroller` 20), emotion's style insertion 50–58 ms self, style recalculation 164 ms, layout 81 ms, paint and layers about 80 ms;
timers 602 ms; long tasks of 255, 438, 845, 1224 and 1589 ms starts. A movie at 20×: shown at 1169 ms, busy 900 ms, controller
about 100 ms. At 6× a series is shown at 487 ms, busy 335 ms, controller about 30 ms. The first frame at the press cost 141 ms at
20×: the head's words 54 ms (Markdown 21, of it a new renderer per call 13; linkify 13; DOMPurify 11; DOMParser 7), the facts
line's fit 40 ms (the first frame's first layout, forced early), React 59 ms.

So the controller is a tenth of the cost; the rest is the page's: its React roots, the controller's hidden page that the title page
reads back (a MutationObserver re-reading it once a frame, `getComputedStyle` per button), several roots each with the full
provider stack (`renderComponent`: query client, API, user settings, web config, MUI theme with emotion, each mounted with
`flushSync`), the waits that hold the page (the picture's φ⁻³ s, double frames), and style and layout over a page plus its hidden
twin.

**The three ways each part could go** (asked by the user 2026-12-21; option 3 chosen for the whole):

| Part | 1 · thin adapters in upstream | 2 · a generic upstream PR | 3 · the mod's page does it (chosen) |
|---|---|---|---|
| Head buttons and their rules | keeps the hidden buttons and the DOM read; no TV gain | upstream has no reason to expose button state; months | the page's own commands from the item; the first frame is real (slice 1) |
| Text, facts, overview | an adapter per render function, each a merge conflict | a render-free controller is a rewrite upstream would review for long | the page draws from the item it already holds |
| Tracks and versions | the selects stay upstream's; the page keeps writing them | possible but large (selects are public API for plugins) | page state, as a series' episode already has |
| Rows (cast, similar, seasons, collections, theme media, next up) | the hidden cards stay: the largest style and layout cost | upstream's card builder is shared by every page; no | the page's own rows from its own queries |
| Route, view cache, Back | — | — | stays upstream's: the router, the view cache and `viewshow` are the adapter |

Option 1 keeps every cost that matters on the TV (the hidden twin, the DOM read, the double render) and adds a merge conflict per
adapter. Option 2 is right for upstream but no sooner than months, and none of these duties is something upstream wants changed for
everyone. Option 3 costs a one-time build per slice and then removes upstream's code from the path: **merges get simpler**, because
every slice removes an adapter from §3.2 instead of adding one, and once slice 5 lands the `itemDetails` row of §3.2 serves only the
pages the mod does not draw (albums, artists, books, photos, live TV), with no mod adapter in it.

**The slices, by TV gain.** Each is its own `ip.` task with a gate 1 first look, its acceptance check, and its numbers before and
after at CPU 6× and 20×.

| Slice | Duty taken over | What stops running | Acceptance check | Expected TV gain |
|---|---|---|---|---|
| 1 · ip.17 (built) | The head's commands from the item (Play or Resume with progress and time, Play from Start, Trailer, Shuffle, Watched, Favourite, More, by upstream's own rules) and the first frame drawing them working, with a series' episode to watch and the track line; the head's words worked out at selection | Nothing of the controller yet (its hidden buttons are no longer read for these pages); the press's Markdown work | The first frame's controls are the page's in the same boxes; Play, early OK and each action work from the first frame; same playback options as before | Working Play at the press instead of at the page: TV 6× 609 → 63 ms (series), 379 → 51 ms (movie); 20× 1607 → 204 and 1420 → 171 ms (PLAN.md ip.17) |
| 2 · Text and facts | Name, original title, tagline, overview, details lines, external links, the misc info row from the item (the first frame already does) | `renderName`, `renderOverview`, `renderDetails`, `renderMiscInfo`, `ItemDetailsMetadataList`, the head's DOM read and the per-frame MutationObserver for the head | The finished head reads nothing from the hidden page; words identical in every language the page shows | Most of `reload`/`reloadFromItem` (≈ 70 ms at 20×) and the page's re-renders per controller step |
| 3 · Rows | Cast, Guest Stars, More Like This, collections, extras and chapters, theme media, Next Up, from the page's own queries (one per row, cached), drawn by `TitleRow` | The hidden template's cards, `cardBuilder`, `scroller`, `renderCast`, `renderSimilarItems`, the controller's second request wave (NextUp, Similar, ThemeMedia, Collections, Ancestors) | Same rows, same order and cards; each read once per opening | The hidden twin's style and layout (a large share of 164 + 81 ms at 20×) and ≈ 90 ms of controller script; 5–6 requests the page itself asks for when needed |
| 4 · Tracks and versions (movie) | A movie's file, audio and subtitle choice as page state (as a series' episode already is), Play and More reading it | `renderTrackSelections` and the selects' change handlers, the file chooser writing upstream's selects, the `keepArtwork` adapter | Choosing a file, an audio track or subtitles plays exactly that; a version's own resume point | The track line's mount-and-wait (`useTracksFinal`), one React root fewer |
| 5 · The controller is not started | User data follow-up, the More menu's result, backdrop and logo, theme music, `getPromise` — the page owns the route for a movie and a series; the dispatcher no longer starts `itemDetails` for them | The controller on these pages; the adapters `ds-title-userdata`, the dispatch adapter, `renderOverview`'s `p.overview`, `sharedItemRead` in `getPromise`, `sharedSeasons`, `mayHaveLivePrograms` | §3.2 lists no mod change to `itemDetails` for movies and series; every page action works | The controller's remaining script, its template's parse and style |

**The page's own costs** (first-class, the user 2026-12-21; each goes with the slice named or on its own):

| Cost (20×, before) | How it comes down | Expected |
|---|---|---|
| The first frame's own draw, 141 ms | Slice 1: the words worked out while the card is selected and kept with the item, one Markdown renderer (done); the fit's forced layout stays (it is the frame's first layout). The frame now draws the whole head, so it costs 166 ms at 20× (React 156 ms of it) | Next: profile the head's React draw by component (not yet split) and cut what is not on the first frame's screen; target under 100 ms at 20× |
| The page's React roots: each `renderComponent` mounts query client, API, user settings, web config, the MUI theme and emotion, with `flushSync` | One root for the title page (the mod's `Root` and the query client only); the entry details, ratings line and Trakt mark become its children | One provider stack instead of four or five; emotion's 50 ms goes where no MUI control is drawn |
| The title page re-reading the controller's hidden page | Goes with slices 2–5; until then, read only the parts not yet taken over | The per-frame reads and the re-renders they cause |
| Waits: the picture's φ⁻³ s, double frames, the controller waiting for the first frame | Kept while they buy a stable frame; the controller's wait goes with slice 5 | The page stands as soon as its parts are drawn |
| Style and layout over the page and its hidden twin | Goes with slices 2–3 (the twin shrinks), then 5 | Most of the 164 + 81 ms at 20× |
| The first frame drawn again when Favourite or Watched answers: 132 ms at 6× for one changed button (the whole head re-renders) | Memoise the head's parts on what each shows, so a changed button redraws only itself | Most of the 132 ms |
| A Play pressed in the first frame competes with the page being built (its request waits ≈ 0.5 s at 6×) | Hold the page's build while the player starts from the first frame (the page is behind the player anyway) | The player's request as soon as Play is pressed |

**What stays upstream's** (the adapter): the router and the `details` route, the view cache and Back, `viewshow`/`viewbeforehide`,
the player (`playbackManager`), the item menu (`itemContextMenu`), the action sheet, the image and backdrop helpers, globalize. The
page calls these services directly, never through the controller's buttons.

### S7 — one settings contract behind every form

Add the migration and typed endpoints of the API contract; import the XML-held discovery and
seed-protection values once; make the Phase 3 seed reader take its connection from the
acquisition client when `SeedProtectionSource = acquisitionClient`; make `configPage.html` call
the typed endpoints so both UIs share one path; add `Settings/Overview`, `Setup/State` and the
history events.

**Acceptance** — real HTTP on the isolated instance:

- The migration applies to a copy of the isolated database with clean integrity and foreign-key
  checks; after restart discovery still works without re-entering the token, and `Discovery`
  reports `tokenConfigured: true` and never a value.
- `SeedProtection = acquisitionClient`: `Retention/Preview` shows plugin-added torrents protected
  through the acquisition client's endpoint with no XML URL configured; `separate` with a wrong
  URL blocks with `seed_state_unknown` and never reclaims.
- Every new endpoint answers 401 anonymous and 403 ordinary user; every PATCH without the current
  revision answers 409; unknown fields are 400.
- The Dashboard page still saves and re-reads every field across a restart.

#### S7 evidence — 2026-09-24

Opus, high effort. Plugin `master` `8efe9ea`, deployed to the acceptance instance (28096) over `ce49172`, web bundle
unchanged (`9aea38d0cc4d`). Host `12.0.0`.

**What was built.** Open question 13 is implemented at its proposed default (PHASE7 says each task implements its
proposed default and flags it; it is still open for the user):

- Migration `PhaseSevenSettings` adds to the `AcquisitionSettings` row the TMDB token reference, the discovery
  revision and verified revision, the seed-protection source (`acquisitionClient` by default, default 12) with a
  separate endpoint, username and password reference, a retention revision, and `SetupCompletedAt` /
  `SetupDismissedAt`. Existing rows start every new area at revision 1.
- A one-time import at startup moves the XML token reference and the XML seed-protection endpoint into that row
  and empties the XML fields. An endpoint that is the selected acquisition client with the same account becomes
  `acquisitionClient` (its password reference is dropped); any other endpoint becomes `separate`, unchanged. It is
  idempotent and runs at every startup, so a value an older page writes into the XML is picked up next time; until
  then a value still in the XML wins, so nothing is silently ignored.
- Typed, revisioned, administrator-only endpoints: `Settings/Discovery` (+`Test`), `Settings/SeedProtection`
  (+`Test`), `Settings/Retention` (XML-backed, T13 selected-user check), `Settings/Overview`, `Setup/State`,
  `Setup/Dismiss`. Unknown fields 400, missing revision 400, stale revision 409, secrets write-only. Health
  advertises `settings.overview`, `settings.discovery`, `settings.seedProtection`, `settings.retention`, `setup`.
- Seed protection reads the selected acquisition client when no separate endpoint is set, so `Settings/Acquisition`
  now reports `seedProtectionMatchesClient: true` in that case (the Phase 4 suite's assertion was updated to say so).
- `settings_changed` history rows (area, revision, administrator id; never a value) with `EntryId` empty.
- The Dashboard page saves the TMDB token, retention and seed protection through the typed endpoints, shows the
  revisions, and gains **Test** buttons for TMDB and seed protection; seed protection is a source choice (download
  client or a separate Transmission) instead of a bare URL. The optional v3 TMDB key stays in the XML.

**Deviations, recorded rather than hidden.**

- `UiTakeoverEnabled`, `WebBundleGraceDays` and `InterfaceRevision` stay in the XML where S4 put them; the data-model
  row listed them in SQLite. `Settings/Interface` is unchanged from S4.
- `Setup/State` step 2 checks the selected client is enabled and verified and every path mapping is verified. The
  `TestImportPath` result is not persisted, so the step cannot require `linked`; the wizard runs the probe itself.
- `Settings/Overview` reports `plugin.revision` as the assembly's informational version, which is the version
  number today; a git revision would need a build change.

**Suite — `tests/PhaseSevenSettingsIntegration`** (real Kestrel host, authentication, authorization, MVC
serialization, EF migrations, SQLite; real HTTP TMDB, Transmission RPC and Torznab boundary servers; ≈ 36 s):
migration from a Phase 6 database with clean `integrity_check` and `foreign_key_check`; the startup import (XML
emptied, references moved, secrets unchanged in the `0600` store); every new route 401 anonymous and 403 ordinary
user; discovery `ok`, `unauthorized`, `unreachable` (dropped connection), `timeout` (20 s boundary delay against the
15 s client timeout) and `not_configured`, with the boundary receiving the moved token as the bearer credential;
seed protection `ok`, `unauthorized`, `unreachable`, `not_configured`, credentials in the URL refused, replaced and
cleared passwords removed from the store; retention with an unknown selected user refused; stale revisions 409 and
unknown fields 400; the Overview's acquisition blockers equal to `Settings/Acquisition`'s; setup walked from
indexers pending to complete through the existing resources; `settings_changed` rows without values; a restart
re-reads every value. 55 responses and every log line leak-checked for the five secrets. All eleven suites pass
(Phase 0–6, the takeover suite with a real `jellyfinmod-web.zip`, and this one).

**Live on 28096**, signed in as `oleksii` with an empty password over real HTTP:

| Check | Result |
| --- | --- |
| Startup log | `moved the TMDB token reference …` and `moved the seed-protection connection … as acquisitionClient`, then migrations applied |
| New routes | 200 as administrator, 401 anonymous; no `sec_` in any body |
| Discovery after the move | `tokenConfigured: true`, `Discovery/Test` → `ok` against the real TMDB, and `Discover/Search` for a movie returns 19 results — no token re-entered |
| Seed protection | `acquisitionClient`, effective endpoint the acceptance Transmission, `Test` → `ok` (Transmission 4.0.5, RPC 17), `seedProtectionMatchesClient: true` |
| Retention preview | answers with 107 inspected; retention is off on this instance, so nothing is due |
| Dashboard page (`settings-dashboard.mjs`) | 9 of 9 on Playwright's Chromium 153.0.8010.12 **and** on real Google Chrome 153.0.8010.53, identical: moved token shown, TMDB Test `(ok)`, seed Test `(ok)`, retention days 14 → 15 saved and re-read, restored to 14, 66 settings responses without a secret reference, no page errors |

**Not verified.** Ordinary-user 403 was proven in the suite only: the instance's other accounts have passwords this
agent does not have and must not ask for. `Retention/Preview` protecting a plugin-added torrent through the
acquisition client was not shown live, because retention is off there and turning it on is a delete-path change.
An apparent finding — a deep link to `#/configurationpage?name=JellyfinMod` landing on Home — was the probe's own
timing: the sign-in flow navigates to Home a moment after the session exists and overwrites any hash set before
that. The S8 probe waits for that navigation; the Dashboard probe arrives from the plugin list.

Backups of the pre-S7 database, XML and secret store are beside the instance under `backups/pre-8efe9ea`, and the
previous plugin as `JellyfinMod.dll.pre-8efe9ea`.

### S8 — the settings area (Stage C)

Route, sections, forms, Tests, secrets handling and TV behaviour per §5; styles feature-local;
links to the embedded upstream preferences and Dashboard.

**Acceptance** — built browser on the isolated instance as `oleksii`, plus an ordinary user:

- Every section saves, shows the echoed revision and re-reads the value after a restart; a stale
  revision shows the 409 message and reloads on request.
- Secrets: replacing the TMDB token, the Transmission password and the Prowlarr key never puts a
  value in any response (the runner's leak check is extended to the settings routes); Clear
  removes it; the indicator flips.
- Tests: TMDB, Transmission, import path, indexer and Prowlarr each show a code and sentence for
  success, wrong credential, unreachable host and timeout, driven by the boundary servers.
- Overview shows readiness per area with the same blockers `Settings/Acquisition` returns, the
  bundle id equal to the page's meta tag, the upstream merge base, and a warning when the ids
  differ (loading the retained older bundle).
- Ordinary user: no menu item, direct navigation shows the UX §14 message, every endpoint 403.
- Mobile at 390 px: no horizontal scroll; TV: every section reachable by D-pad, Back returns to
  the opener, no focus trap; an older plugin without `settings.overview` hides the route.

#### S8 evidence — 2026-09-24

Opus, high effort. Web `jellyfin-mod` `350c0de050` (feature) and `e516bb4430` (probe), bundle `5667c9eb9536`,
served at `/web/` on 28096 by the takeover over plugin `8efe9ea`.

**What was built.** `/catalog/settings` is a **mod route** (no upstream route table edited), administrator-only,
gated on `settings.overview`, with the chosen section in the URL (`?section=`, replaced rather than pushed so Back
leaves the area for its opener). The Option B shape of §5.1 carries over: the readiness rail in pipeline order,
one section at a time, eyebrow / heading / state pill / notice / footer with Save, the revision line and
**Next**. The `jfmod-settings` stylesheet is the Dashboard page's, lifted into `settings/settings.scss` with only
the delivery changed (stylelint clean). `BLOCKER_SENTENCES`, `BLOCKER_SECTIONS`, `PAUSE_SENTENCES`,
`PATH_SENTENCES` and `CONFLICT_MESSAGE` are carried verbatim into `settings/settingsApi.ts`, plus sentences for the
S7 setup reasons. Sections: Overview (blockers with **Fix** links, plugin version, the server's bundle id against
this page's meta tag with a skew warning, build commit, takeover state, a link to the wizard), Discovery (secret,
Save, Test), Download client (fields, password secret, Test, ordered path mappings with save and the import-path
probe), Indexers and Quality profiles (lists with Test / Edit / Remove, edited in dialogs, Make default), Grabbing
(enable with the `acquisition_not_ready` blockers as sentences), Import and seeding, Retention (with the selected
user and seed protection's source, separate endpoint, secret and Test, plus the preview and latest run),
Automation (with Run now and recent decisions), Interface (switch, state, who applied it and when, Restore stock
now, the recovery text), Diagnostics (read-only counts). The rail links to Jellyfin preferences, the Dashboard and
the wizard. The user menu gains **JellyfinMod settings** beside Queue, for administrators of a plugin that offers
it — one more item in the already-patched `AppUserMenu.tsx` block (§3.2 row unchanged in kind).

**Deviation from §5, recorded.** §5 asks for stock `emby-*` inputs. The React page uses the modern Dashboard's MUI
controls instead: `emby-*` elements cannot be created from React without the markup workaround of
`components/EmbySelect.tsx`, and decision 13 already names MUI pop-ups under `shell/dpadModals` as the TV mechanism
for this area. Secrets, sizes (`em`), `jfmod-` classes and the no-`gap` rule are kept.

**Browser, `scripts/jellyfinmod-e2e/settings-area.mjs`** — **32 of 32 on Playwright's Chromium 153.0.8010.12 and 32
of 32 on real Google Chrome 153.0.8010.53, identical**, on the dev build `99d3cfd8c9de`; then 24 of 24 (Chrome:
desktop, mobile, TV 1280×720) and 10 of 10 (Chromium: desktop) on the committed build `5667c9eb9536`.

| Layout | Observed |
| --- | --- |
| Desktop 1440×900 | The user menu offers *JellyfinMod settings*; it opens the area; the Overview shows the server's bundle id equal to the page's meta tag; all eleven sections open; Discovery Test `TMDB accepted the token. (ok)`; retention days saved, echoed with the revision, re-read after a full reload; a save against a stale revision (another session saved first) shows the conflict sentence with **Reload**, which clears it and the next save succeeds; the original value restored |
| Mobile 390×844 (Android UA) | All sections open through the section picker, which replaces the rail; no horizontal scroll (overflow 0) |
| TV 1920×1080 and 1280×720, keys only | Focus starts on the current rail step; Down + Enter reaches every section; Enter on a select opens its menu, Escape and the remote's 461 each close only the menu and return focus to it, staying on the page; Back with nothing open returns to Home, where the area was opened from |
| Every layout | No settings response carries a secret reference; no page errors |

The retention days were left at 15 by an aborted first run and restored to 14 through the endpoint afterwards; the
XML's retention fields now match the pre-S7 backup field for field.

**Not done or not verified.**

- **Ordinary user:** the menu item's admin gate and the page's refusal were not exercised in a browser — the other
  accounts have passwords this agent does not have. The endpoints' 403 is proven in the S7 suite.
- **Secrets through the area** were not replaced live (the TMDB token and the Transmission password are the
  instance's real ones); replace / clear / indicator are proven in the S7 suite, and the component's Replace /
  Clear / Undo were not clicked in the browser.
- **Tests for Transmission, the import path, an indexer and Prowlarr** with wrong credential, unreachable host and
  timeout were not driven from the page; the endpoints' codes are proven in the S7 and Phase 4 suites.
- **"An older plugin without `settings.overview` hides the route"** — the gate exists in code (menu item hidden,
  page explains), not exercised against an older plugin.
- **Save across a restart** was not driven from this page; the values re-read after the restarts that deployed
  each build, and the S7 suite restarts its host.
- **Parity with the Dashboard page is not claimed** item by item; the Dashboard page stays until it is (§5).
- **Feature eslint is not clean** (about 110 findings in the new files, mostly `react/jsx-no-bind` and naming);
  `tsc --noEmit` and stylelint are clean. Supporting evidence only, but it is debt.

### S9 — Prowlarr

Plugin: source resources, sync task, indexer extensions, fail-closed rules, Test. Web: the
Prowlarr card in Indexers with the synced list and per-indexer state. Test infrastructure: a real
HTTP Prowlarr boundary server (`/api/v1/system/status`, `/api/v1/health`, `/api/v1/indexer`,
`/api/v1/indexer/{id}/status`, `/{id}/api` forwarding to the Torznab boundary) with scenarios for
removal, disable, `disabledTill`, 401, 429, 5xx, schema drift and an empty list.

**Acceptance** — isolated instance:

- Saving a source and pressing Sync creates one local indexer per enabled torrent indexer with the
  documented name, feed URL, categories, priority and download hosts, verifies each by `t=caps`
  through the boundary, and `GET /Releases` for a disposable movie returns candidates from a
  synced indexer; a grab through it reaches the disposable Transmission (Phase 4 A8 path
  unchanged).
- The Prowlarr key exists once in the secret store; synced indexer rows have no key reference;
  rotating the key makes the next search use it everywhere.
- Removing an indexer in the boundary disables it locally with `prowlarr_removed` and keeps its
  grabs' source names; disabling it disables it; `disabledTill` opens the breaker; an
  administrator override of the daily budget survives three syncs.
- One empty list changes nothing; two, an hour apart (clock override documented), disable the
  synced indexers; a 401 or malformed body aborts with the code and changes nothing.
- Anonymous and ordinary-user calls to every Prowlarr route are refused; the source URL is never
  echoed with credentials; the log never prints the key.
- If gate 6 approved a disposable Prowlarr: the same flow against it, version recorded; all its
  indexers and the source are removed afterwards.

#### S9 evidence — 2026-09-24

Opus, high effort. Plugin `master` `cdb6e7b`; web `jellyfin-mod` `b4800a09c5` (card) and `8f4b021d43` (probes), bundle
`a3ecb472798a`, both on 28096. Open question 9 is implemented at its proposed default — **boundary server only**;
no disposable Prowlarr was started, and the production Prowlarr was not contacted. Open question 10 at its default:
removed indexers are disabled for 30 days, then deleted.

**What was built.** `ProwlarrSource` (one per install in this slice) and the indexer columns of the data model
(migration `PhaseSevenProwlarr`; existing indexers become `manual`). `ProwlarrSync` pulls `GET /api/v1/indexer`
with `X-Api-Key`, keeps torrent indexers, and per indexer writes name (suffixed `(<source>)` on a collision),
`<prowlarr>/<id>/api`, the movie and TV categories it advertises (both trees when it advertises none), its
priority and download hosts (Prowlarr's host, plus `indexerUrls` hosts when `supportsRedirect`); every new or
changed enabled one is verified by `t=caps` through Prowlarr. Synced rows hold **no key**:
`AcquisitionConfiguration.EndpointAsync` resolves the source's key, so one rotation reaches every feed and the key
only goes to the source's host. Fail-closed per §6. `GET /api/v1/indexerstatus` `disabledTill` opens the Phase 6
breaker. An administrator may change only enabled, pacing, budget and seed minimums on a synced indexer, an
off-switch is remembered in `AdminOverridesJson`, and deleting a synced indexer is refused (`prowlarr_managed`).
Routes: `GET/POST /Settings/Prowlarr`, `PATCH/DELETE /Settings/Prowlarr/{id}`, `POST …/{id}/Test`,
`POST …/{id}/Sync` (synchronous; the contract's id-less paths became id paths). Scheduled task
`JellyfinModProwlarrSync`, every 6 hours. `prowlarr_synced` history rows. Capability `acquisition.prowlarr`;
indexer rows gain `managedBy`, `prowlarrSourceId`, `prowlarrIndexerId`, `prowlarrRemovedAt`, `breakerOpenUntil`.
Web: a Prowlarr card in the Indexers section (source form with write-only key, Test, Sync now with the outcome as a
sentence, Remove), synced rows marked and not removable.

**Suite — `tests/PhaseSevenProwlarrIntegration`** (real Kestrel host; a real HTTP Prowlarr boundary whose `/{id}/api`
forwards to the Torznab boundary; ≈ 27 s): every route 401 anonymous and 403 ordinary user; a URL with credentials
refused; a wrong key → `unauthorized` and the sync changes nothing; Test reads system status, health and the list;
the first sync creates both torrent indexers (usenet skipped), with the documented name (suffixed beside a manual
`Alpha`), feed URL, categories `2000, 2040, 5000, 5040` (8000 dropped), priority and download hosts, verifies the
enabled one by `t=caps` carrying the source key, and leaves the disabled one off; synced rows hold no key reference
and the key exists **once** in the secret store; a budget override survives three syncs while identity edits are
ignored and deletion is refused; rotating the key makes the next synced-indexer request use it; `disabledTill` opens
the breaker; disabled in Prowlarr disables, enabled again re-enables, an administrator's off-switch wins; 401, 429,
a body missing `protocol` and a 500 each abort with their code and change nothing; one empty list and a second
within the hour change nothing, a second one two hours later (test clock) disables the synced indexers as
`prowlarr_removed`; reappearing re-enables; removed and 31 days later (test clock) deleted; deleting the source
removes its indexers and key and keeps the manual one; no log line or response carries a key. All twelve plugin
suites pass on `cdb6e7b`.

**Browser — `settings-prowlarr.mjs`**, 9 of 9 on Chromium 153.0.8010.12 and on real Chrome 153.0.8010.53: the card
adds a `JellyfinMod Prowlarr` source pointing at a closed port with a dummy key, Test reports
`Prowlarr could not be reached from this server. (unreachable)`, Sync now reports `The sync changed nothing
(unreachable).` and creates no indexer, Remove leaves no source behind, no response carries the key, no page errors.

**Not verified.** A release search and a grab through a synced indexer reaching the disposable Transmission (the
suite proves `t=caps` through Prowlarr with the source key, which is the same endpoint resolution a search uses, but
no `GET /Releases` was run through it); a real Prowlarr (question 9 still open); the observed shape of
`/api/v1/indexerstatus` on a real Prowlarr (the boundary follows the documented one).

### S10 — the wizard

Server `Setup/State` and `Dismiss`; web wizard reusing S8's forms; Home banner for
administrators; refusals per §7.

**Acceptance** — isolated instance with a fresh copy of the database (entries kept, acquisition
settings cleared), built browser as `oleksii`:

- The banner appears for the administrator and not for an ordinary user; the wizard cannot
  advance past Discovery until the TMDB test passes; past Download client until Test, destination
  and import-path probe pass, with a directory inside the library root and one on a second bind
  mount each refused with the documented code; past Indexers until one is verified (once by hand,
  once by Prowlarr); past Quality profile until a default exists; Enable succeeds only then, and
  the 409 blocker list shows when tried earlier.
- Closing the browser mid-way and returning resumes at the first incomplete step; Dismiss hides
  the banner and the wizard stays reachable from Settings.
- After completion a grab from the picker reaches the disposable Transmission.
- TV: the wizard opens, each step is readable and Back returns; desktop and mobile carry the
  data-entry checks. Every fixture the run created is removed.

#### S10 evidence — 2026-09-24

Opus, high effort. Server side landed with S7 (`Setup/State`, `Setup/Dismiss`, readiness-derived steps; proven in
`tests/PhaseSevenSettingsIntegration`, which walks setup from indexers pending to complete). Web `7bc5931da2`
(wizard and banner) and `16b71bff3b` (fresh reads), bundle `a3ecb472798a`.

**What was built.** `/catalog/settings/setup` (mod route): the rail lists the six steps with the server's status;
each step renders the settings area's own section (Discovery, Download client, Indexers, Quality profile, Grabbing,
then Retention, Automation and Interface as the optional step); **Continue** is refused until `Setup/State` says the
step is done; the page resumes at the first incomplete step and then stays put. The mod Home shows a banner to
administrators while setup is neither complete nor dismissed, with **Set up** and **Dismiss**; nothing redirects.
A real defect was found here and fixed for the whole area: the app persists its query cache across reloads with a
long staleness, so the banner showed a state that was no longer true and the settings area could have edited a
stale revision; both now refetch on mount.

**Browser — `setup-wizard.mjs`**, 23 of 23 on Chromium and on real Chrome, desktop, mobile 390×844 and TV
1920×1080. The run is reversible: it saves the TMDB token *unchanged*, which only advances the discovery revision
and makes step 1 incomplete again; the wizard's own Test completes it. Observed in each layout: the Home banner
appears (`JellyfinMod is not set up yet: 1 step(s) left …`); Set up (on TV, the route) opens the wizard at
Discovery with Continue refused; Test passes against the real TMDB and unlocks Continue; Continue moves to the
download client step; after a reload setup is complete and the banner is gone; mobile has no horizontal scroll; on
TV Enter drives Test and Continue and Back leaves the wizard for Home; no page errors.

**Not done or not verified.** The acceptance run **from a fresh copy of the database** was not done: on 28096 that
means clearing the instance's working acquisition settings, and it was not worth the risk inside this window. Each
step's refusals (`destination_inside_library`, `cross_filesystem`, an unverified mapping, an empty profile, a
cutoff outside the allowed qualities, the 409 `acquisition_not_ready`) are enforced by the existing resources and
proven in the Phase 4, Phase 5 and S7 suites, and the page shows the server's sentence for each, but they were not
provoked through the wizard in a browser. Dismiss from the banner was not clicked live (it is proven in the S7
suite); the step "past Indexers once by Prowlarr" was not run against a real Prowlarr.

### S11 — isolated acceptance and release gate

On `jellyfinmod-test` with the compose change applied (the web bind mount read-write, decision 8),
the plugin revision and bundle id from Health, production never contacted, signed in as `oleksii`
with an empty password:

1. Fresh install path: deploy the package to a clean isolated config, sign in at `/web/`, run the
   wizard end to end, sync Prowlarr, grab, import, play, and confirm the T18 retention cycle and
   the Phase 6 automation checklist still pass with settings saved only through the new area;
   confirm the reclaimed fixture's folder and sidecars remain (decision 5).
2. Takeover matrix: S4's rows, plus a plugin upgrade with a browser and a TV-layout session left
   open (both keep working on the retained bundle; after a full reload they run the new one).
3. Stock parity: with the takeover off and with the plugin uninstalled, the runner's stock checks
   pass on the restored page and hashes are recorded — on the isolated instance against the
   fork's stock entry, and in step 4 against the image's host-stock file, which is the one that
   carries the byte-identical claim (§4.8).
4. Image shape (S5) on the second isolated service: install, recreate, rollback; one upstream
   merge per §3.4 if one is pending. The takeover matrix of step 2 is **re-run here against the
   image's own web directory** (decision 8): the isolated instance's read-write bind mount is a
   different shape — different ownership, different "stock", and a recreate that resets it — so
   its result never stands for the image's. Record both, and record that a fresh image container
   takes over with no administrator step (decision 7).
5. Full-replacement sweep: every row of §2.2 opened from the shell in every layout, including the
   Dashboard, user preferences, Quick Connect, the video player and one screen of each
   Stock-for-now library type present on the isolated instance.
6. Security: anonymous and ordinary-user sweeps of every new route; leak check over every
   response for the three secrets; served-bundle path traversal.
7. Browser: the runner extended with steps for the shell (S2), own-path bundle (S3), takeover,
   failsafe and restore (S4), mod pages (S6), settings and secrets (S8), Prowlarr (S9) and the
   wizard (S10), in all four layouts; physical webOS evidence reported separately, including the
   "fully close and reopen" step after an upgrade.
8. Hygiene: the final assertion finds no `JellyfinMod`-prefixed title in any library or entry
   list, no leftover indexer, source, profile or client from the run, and the web root in its
   expected state; an aborted run's cleanup list is worked through before the gate closes.
9. Record plugin and web revisions, bundle ids, upstream merge base, image tag, host version,
   timings, Pi memory and the merged master SHA; restore the isolated instance to its prior
   configuration.

Phase 7 is complete only when an operator can go from the image or a stock server plus the
plugin to the JellyfinMod interface at `/web` through the wizard alone; every screen a user needs
is reimplemented or reachable through the shell; every setting is in the settings area with
secrets never read back; Prowlarr indexers arrive by sync; the upstream merge routine has been
run once for real; and switching the plugin off or removing it provably returns a byte-identical
stock page with no manual step and no fixture left behind.

## Live acceptance checklist (S2–S11)

Run after the entry gates, on `jellyfinmod-test` only:

1. Apply the compose change (coordinator, not an agent): the fork bind mount **stays** and
   becomes read-write (decision 8); confirm the container can write it; record without paths.
2. Deploy the S2 + S3 build: Health lists `ui`, `ui.web`; the own-path address works in all
   layouts; every §2.2 screen opens through the shell.
3. Confirm the takeover applied by itself on first start (decision 7) and that Health and the
   Interface section say so; hash checks; bookmarks; TV layout at `/web/`; then exercise the off
   switch and turn it back on.
4. Host-upgrade simulation, server-range refusal, double-patch guard, edited-file case.
5. Failsafe: plugin folder removed; Dashboard disable; bundle directory removed; manual recovery.
6. Read-only web root: startup, blocker, own path.
7. Restore: hashes equal; stock runner checks pass.
8. Stage B pages: W2–W7, A7, I8, M8, T14, T19 matrices on the mod pages; restored upstream files
   diff clean.
9. Settings area: every section, secrets leak check, Tests against boundaries, ordinary user.
10. Prowlarr: sync, removal, disable, breaker, empty-list rule, key rotation.
11. Wizard from a fresh copy of the database; refusals; resume; dismiss.
12. Image shape on the second isolated service: install, recreate, rollback; one upstream merge.
13. Regressions: T18 cycle (folder and sidecars retained), A8 flow, Phase 5 and 6 checklists.
14. Hygiene assertion; record revisions, ids, timings, Pi memory; restore the instance's prior
    state.

## Risks

| Risk | Required response |
| --- | --- |
| A bad `index.html` write blanks the login page and the Dashboard needed to fix it | Pristine copy verified before any write; atomic rename; failsafe loads the stock copy from the same directory; manual recovery printed in the log and README; the image resets on recreate |
| Double-patching or patching a fork-served root | Marker detection; the renderer's input is always the pristine copy; the build meta tag is recognised as `forkServedByHost` |
| Host upgrade silently reverts to stock or moves the API under the bundle | Startup reconcile compares hashes and re-patches only inside `supportedServer`; outside it restores stock with a named blocker; the image pins the host |
| Web root not writable in the image for a non-root user | S1 measures; Dockerfile `chown`; read-only state degrades to own path with a visible blocker, never a startup failure |
| The app misbehaves as a `/web/` document with assets elsewhere | S1 swap spike is the go/no-go; `publicPath: 'auto'` and one asset-root helper; mechanism 2 is the fallback |
| Embedding upstream screens under a different root layout breaks them | S1 embedding spike; upstream route tables imported unchanged; the legacy header hidden by the mechanism the modern layout already uses; Stage A accepts every screen before Stage B starts |
| Full replacement drifts into rewriting upstream screens | Inventory fixes Reimplement to home, browse, detail and search; everything else is Embed or Stock for now; the patch surface shrinks as pages land |
| The stock entry silently diverges from upstream | §3.2 rows are removed as pages pass; `git diff master` per file is part of acceptance; the merge routine allows conflicts only in the listed files |
| Boot duplication drifts from `index.jsx` | Merge routine step 3; or option (2) if S1 finds the boot too large to mirror |
| Resident TV clients hold an old bundle after an upgrade | Previous bundles retained at immutable paths; additive API within a release line; existing close-and-reopen guidance |
| Cached stock `index.html` in browsers | S1 records the host's cache headers; the consequence is stated; no attempt to change host headers |
| Secrets leak through the new settings surface or Prowlarr URLs | Write-only DTOs, one store, leak check extended, no userinfo in URLs, key sent only to its own host |
| A Prowlarr outage or bad answer empties the indexer list | Fail-closed rules: errors change nothing, two empty syncs an hour apart, schema check, admin overrides preserved |
| The settings area becomes a second source of truth | Both UIs call the same typed endpoints from S7; the Dashboard page shrinks only after S8 parity |
| Fixtures left in the user's library or catalog | Prefix, isolated library only, cleanup at the end, cleanup list on abort, final assertion in every run |
| Package size and Pi disk | Maps excluded; at most three bundles retained; sizes recorded in S1 |
| Production touched by an image test | Second isolated service with its own volumes and port; X3 refusals; the production compose is never referenced |

## Defaults chosen here — needs user decision

Each is the conservative option behind a named setting or documented default. Items 1 and 16 were
**accepted by the user on 2026-09-20** and are recorded as such; the rest are not accepted yet.

1. ~~**Takeover default after install:** `UiTakeoverEnabled` off until enabled.~~
   **Superseded — accepted 2026-09-20 (decision 7):** `UiTakeoverEnabled` defaults **on**, in
   every shape, and the takeover applies as soon as the web root is writable. The setting
   remains, so an administrator can turn it off; `JELLYFINMOD_UI_TAKEOVER` remains as the
   image's first-start override, now able only to turn it *off*. Every automatic patch is logged
   and reported in Health and the Interface section.
2. **Mechanism:** swap in place, with redirect as the fallback decided by the S1 spike.
3. **Failsafe:** load the stock copy in place (`document.write`), falling back to navigation; the
   stock copy is written beside `index.html` (a second file in the web root) so recovery needs
   nothing from the plugin.
4. **Web root read-only:** degrade to own-path serving with a blocker; never fail startup; no
   remount or host-configuration change.
5. **Server outside `supportedServer`:** restore stock, blocker, own path still served.
6. **Bundle retention:** 14 days (`WebBundleGraceDays`), at most three bundles.
7. **Service worker in swap mode:** registered from the asset root with `Service-Worker-Allowed`
   if S1 shows it works on the pinned host and on TV; otherwise not registered in swap mode.
8. **Boot sharing:** option (1), mirror the boot in the mod entry and diff on every merge; S1 may
   recommend option (2).
9. **Screen inventory:** Reimplement = shell, home, Movies and TV grids, search, movie / series /
   season / episode detail, queue, settings, wizard; Embed = session views, other detail types,
   video player, user preferences, metadata manager, Dashboard, server wizard, the other library
   tabs; Stock for now = music, live TV, books, photos, playlists, collections, mixed, list.
10. **Settings route:** `/catalog/settings` in the mod router; the Dashboard page stays until S8
    parity, then shrinks.
11. **Storage moves:** discovery and seed protection to the SQLite settings row with a one-time
    import; retention stays XML behind a typed endpoint.
12. **Seed protection source:** `acquisitionClient` by default; `separate` available.
13. **Prowlarr rules:** torrent indexers only, one source, 6-hour sync, removed indexers disabled
    for 30 days then deleted, two empty syncs an hour apart before disabling, admin overrides
    limited to enabled, budgets and seed minimums.
14. **Wizard entry:** a Home banner for administrators, no automatic redirect; Dismiss available.
15. **TV scope of the settings area and wizard:** reachable and navigable by D-pad; data entry
    verified on desktop and mobile.
16. **Per-user look:** server-wide only. **Accepted 2026-09-20 (decision 9)**; no per-user
    preference is built in Phase 7.

## Open questions for the user

**Answered 2026-09-20:** 1, 2, 4 and 7 — see decisions 7–10 under *Accepted user decisions*.
**Answered 2026-09-24:** 3, 5, 6, 8, 9, 10, 11, 12 and 13, each recorded at its item. They are struck
through below rather than deleted, so a reader of an older evidence note can still find them. None of
questions 1–13 remains open. **Answered 2026-09-24 by the user directly:** 14–16 (Trakt, §7.1.6) — Q14 yes, Q15 no,
Q16 a small indicator on the detail page; no Phase 7 question remains open.

1. ~~**Takeover default.**~~ **Answered:** on wherever the web root is writable, with an explicit
   off switch, logging and Health/settings visibility (decision 7). Consumed by S4 and S5.
2. ~~**Writable web root in the isolated compose.**~~ **Answered:** keep the bind mount, make it
   read-write; the image's own web directory is a separate shape that S5 and S11 verify
   separately (decision 8). Consumed by gate 5, S4, S5 and S11.
3. ~~**Behaviour across host upgrades.**~~ **Answered 2026-09-24:** re-apply the takeover automatically at the next start when the new host is within `supportedServer`, as built. Original question: Re-patch automatically at the next startup after a changed
   stock file inside `supportedServer` (proposed), or hold the takeover off after any host
   upgrade until an administrator confirms? Consumed by S4.
4. ~~**Per-user versus server-wide look.**~~ **Answered:** server-wide only; no per-user
   preference (decision 9). Consumed by S2 and S8.
5. ~~**Web-based TV clients.**~~ **Answered 2026-09-24:** accepted — `jellyfin-webos` and Tizen follow `/web` and switch with the takeover; a full app close is needed after upgrades. The user's physical TV is an **LG on webOS 6–22 (about 2021–2022)**, the target for TV compatibility notes and the real-TV checklist (PLAN open question 17). Original question: Accept that `jellyfin-webos` and Tizen follow `/web` and switch with
   the takeover, with a full app close after upgrades (proposed)? Which physical webOS model
   verifies S4 (PLAN open question 17)? Consumed by S4 and S11.
6. ~~**Failsafe file in the web root.**~~ **Answered 2026-09-24:** keep both copies — the stock copy beside `index.html` and the pristine copy in plugin data — as built. Original question: Write the stock copy beside `index.html` (proposed, two
   files), or keep only the pristine copy in `<plugin-data>`? Consumed by S4.
7. ~~**Stock-for-now list.**~~ **Answered:** accepted as planned — music, live TV, books, photos,
   playlists and collections stay upstream screens inside the mod shell for Phase 7, and none of
   them blocks the takeover default (decision 10). Consumed by S2 and S6.
8. ~~**Boot sharing.**~~ **Answered 2026-09-24:** mirror the boot in the mod entry, hash-guarded, as built. Original question: Mirror the boot in the mod entry (proposed) or factor `index.jsx` (one
   permanent upstream edit)? Consumed by S1 and S2.
9. ~~**Prowlarr test harness.**~~ **Answered 2026-09-24:** a stand-in (boundary) server only; tests never contact a real Prowlarr. Original question: Boundary server only (proposed), or also a disposable Prowlarr
   container on the test host, and whose indexers may it hold (PLAN open question 18)? Consumed
   by gate 6 and S9.
10. ~~**Prowlarr removal window.**~~ **Answered 2026-09-24:** disable, then delete after 30 days, as built. Original question: Disable for 30 days then delete (proposed), disable forever, or
    delete immediately? Consumed by S9.
11. ~~**Docker image name, registry and host pin.**~~ **Answered 2026-09-24:** publish as `ghcr.io/capische/jellyfinmod`, built on Jellyfin 12.0.0 pinned by digest, as tested. **Renamed 2026-09-25 by the user's direct decision:** the image is `ghcr.io/capische/jellyfin-mod`; `jellyfinmod` was deleted. Original question: Under `capische/` to match the repositories
    (proposed), published where, and is the host pinned to `10.11.11` for the first image?
    Consumed by S5.
12. ~~**Wizard on TV.**~~ **Answered 2026-09-24:** reachable and navigable by remote only; full data entry on the TV is not required. Original question: Reachable and navigable only (proposed), or full data-entry acceptance on TV?
    Consumed by S10.
13. ~~**Settings storage.**~~ **Answered 2026-09-24:** keep discovery and seed-protection secrets in the plugin database, write-only through the API, as built — with the S7-R1 import fix. Original question: Move discovery and seed protection to SQLite with a one-time import
    (proposed), or keep every host-visible setting in XML? Consumed by S7.
