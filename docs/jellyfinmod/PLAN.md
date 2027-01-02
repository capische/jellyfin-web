# JellyfinMod — implementation plan

**TV server list (2026-12-12, srvlist): built (not accepted).** In the LG TV app a list of servers opens at a real start and from Select Server, Change Server and Sign Out, and switches servers keeping the app's shell (hand-off through `window.name`, no token). Approved design in the workspace's `reviews/tv-server-picker/`; guide [server-list.md](design/guides/server-list.md). Emulated E2E passed; acceptance is the user's check on the C1. The production branch carries the same list in the stock look.

**TV response review (2026-12-11, TVR1–TVR13): built (not accepted).** The user tightened the response target from 50 ms to 33 ms from a received remote press
to the first visible focus response, including held directional repeats and reversals. Physical webOS latency remains an acceptance gate; the large-library stress run passed, and desktop TV emulation is supporting evidence only. No release or production deployment.
Latest continuation (2026-12-11): Search history focus, player menu Back/anchors, directional row edges and empty-picker focus have behavioral repairs. The live grouped fixture exposed and repaired a native-placeholder/combined-source collision and host-projected played dates; per-source progress, time, credits, explicit Video selection and actual seek now pass on TV1080/720 and desktop in Chromium/Chrome. Real 100/1000-poster stress passes 128/128 expected moves per browser, including partial last rows and bar Back restoration. Final full matrices passed 119/0 in each browser. Astra approved the plugin and requested a web repair delta for Quality/track cancellation, rapid consecutive reversals and picker header focus; the delta is built; targeted menu, subtitle, picker header and rapid-reversal checks now pass on Chromium and Chrome at both TV sizes. The final full matrix passed 119/0 per browser after the usage reset; Astra 6.2 High approved the final web repair delta (`641187f2e1`) and plugin (`034f731`). The user approved the inline-link focus ring, narrow TV header and scrolling 720p alphabet on 2026-12-11; repairs passed final browser visual validation. Physical-TV latency is unmeasured and a one-off 224 ms Chrome startup frame remains unreproduced rather than explained; no universal 33 ms claim. Still built (not accepted), ready for hardware verification.

Repair tracking: TVR1 playback marker generation; TVR2 shared-file episode playback and indexed episode joins; TVR3 bounded
poster-grid navigation; TVR4 release lookups only on TV action intent; TVR5 shared episode detail reads; TVR6 outgoing-card-only
animation snapshots; TVR7 initial focus ownership on Home, grids and cold title pages; TVR8 non-cancelling fallback polling; TVR9 batched episode bindings;
TVR10 grouped retention summaries; TVR11 batched series played dates; TVR12 interrupted quarantine purge recovery;
TVR13 menu close focus ownership. Web and plugin repairs live on `tv-response-50ms`; TVR12 has a Linux integration regression.

**Fix round after the Fable review (2026-12-12, TVR14–TVR15): built (not accepted).** On `tv-response-fable` in both repositories, cut
from `tv-response-50ms`, not pushed. TVR7: Back with the focus in the top bar returns to the card on grids and Home again; the bar's
Favorites moves the focus into the page; a movie without a file keeps its first focus when Download replaces Mark Played; Home's
restore waits for the slot's rows before it falls back to a position. TVR13: a dismissed track list with no selected row rejects
again. TVR14: the query cache is written to IndexedDB when the remote is quiet (at most every 2 s, never within 1 s of a key) and,
with an explicitly committed write, when the page is hidden or left; the mod's shell only, upstream's persister is wrapped, not
changed. TVR15 (plugin): the browse grid's native rows come from one batch DTO call; 13 Browse answers byte-identical, a 32-series
page 171 ms to 24 ms. Measured on local alpha in bundled Chromium only, at 1920x1080 and 1280x720: single episode rail presses at
4x slowdown 42–66 ms to 20–22 ms p50, at 6x 64–116 ms to 30–34 ms; Home, grids and the movie page unchanged. Not run: real Chrome,
the physical TV, the Linux suites, the Codex review. Open from the review: gain 3 (less work per rail move; the rail still passes
33 ms on 5 to 20 of 42 held presses at 6x) and P3 items 2–12.

**Fix round 2 after the Codex review (2026-12-12, TVR7, TVR13–TVR18): built (not accepted).** On `tv-response-fable` in both
repositories, with `tv-response-50ms` (the 2026-12-11 upstream sync) merged in first; not pushed. TVR7: Home remembers the row,
the card and its place, and one resolver serves Back and a row redrawn under the focus (a card that left its row gives the focus to
that row's nearest card); Favorites restores a card in any of its rows; a title page keeps the action the viewer moved to when
Download arrives and the pill is drawn again; Movies or Shows pressed on its own page leaves no pending focus command. TVR16: a held
OK is one activation (its repeats stop at the shell, except in a text field). TVR14: the cache snapshot is kept until its own write
has succeeded, and the boot guard also pins upstream's `queryClient.ts` and idb-keyval 6.3.0. TVR13: a dismissed track list with no
selected row resolves with nothing and the player ignores it. TVR15 (plugin): `scripts/browse-parity.py` compares the batch grid
with the per-row one through a real host; the one difference, a series row's `UserData.Key` after a save (while the host's cache
keeps the row), is recorded as known. TVR17: the TV's episode row and the head's main button follow the remote at once, and the page's selection (and its item
read) follows when the remote rests: 0.5 s after a single press, 0.15 s after a held run, never while Left or Right is down.
TVR18, its own commit so it can be dropped: while Left or Right is held, and for 0.5 s after, the row moves with no glide and
measures nothing; a single press keeps the 0.486 s glide. This last one changes what a held key looks like and has not been shown
to the user. Measured on local alpha, bundled Chromium, quiet server: held episode row presses at 6x slowdown 28–33 ms to 15–17 ms
p50, 3–15 of 42 over 33 ms to 0; item reads in a 42-press held run 33–35 to 0–2; key to focus p95 at 6x 17–19 ms to 10–12 ms.
The under-10 ms focus target at 6x is not quite met, and with server events arriving the 6x p95 (43–45 ms) did not improve.
Real Google Chrome agrees on the P2 checks and the 6x rail. Not run: the physical TV, phone and computer layouts, the Linux
suites, the Codex review. Record: `reviews/tv-response/fable-review.md`, "Fix round 2".

**TV UX mockup build (2026-12-12, TVR19–TVR24): built (not accepted), gate 1 (first look).** The seven ideas of the TV mockup the
user approved on 2026-12-12 ("approve", workspace `reviews/tv-response/ux-mockup`, with its seven departures from the guides, and
"looks okay" on the held slide), on `tv-response-fable` (web only, on top of fix round 2). TVR19: while Left or Right is held the
episode row slides one card in 0.146 s on its transform (sizes, ring and captions still change on the key's frame), and the page
follows a 0.236 s rest after a single press; a held run costs one item read, at its end. TVR20: the TV's action pill keeps one
footprint: the main action's place holds Play, Resume, Download, a quiet label (Airs, Not Downloaded, Downloading and the
other download states) or an empty slot while a movie's state loads, the two small lines stay, and the other actions never
move; the ring goes to Download when it arrives only if the viewer has not moved it. TVR21: the track row keeps its place, its
values at 38.2 % ink while the remote is ahead of the page, and a waiting control does not open. TVR22: OK dips the focused
control to 0.96 for 0.146 s, the library grid's loading cards are as tall as the cards, the spinner waits 0.382 s and leaves
with Back; menus are placed by their anchor at rest. TVR23: a play that fails without a word turns Play into Retry in the same
box with the reason in its two lines, and an episode card says so on its last line (a start the server refuses with a 500 still
gets upstream's own Playback Error dialog, as before). TVR24: Back from the player's Audio or
Subtitles list returns the ring to the entry the viewer went into. Already right before this build and only verified: Back to
the same card and place, one layer per Back, the episode kept selected while the ring is elsewhere. Checked on local alpha,
bundled Chromium, TV layout at 1920x1080: the 41-check walk of the mockup's states passes at 1x and at 6x slowdown; the round-2
P2 checks pass again. Cost, at 6x on the held row: key to focus 9 ms to 10–11 ms p50 (p95 10–11 to 12–14), key to painted
16–17 ms to 26–28 ms p50 with 4–8 of 42 presses over 33 ms (0–4 before): the slide keeps the frame clock running, so the
second frame after a key now waits for it. Not run: real Chrome, the physical TV, 1280x720, phone and computer layouts, the
Linux suites, the Codex review. Guides updated with each commit: title-pages, buttons-and-row-actions, track-dropdown,
poster-card, spinner, menus, player-controls.

**TV fix slice after the G2 assessment (2026-12-13, TVR25–TVR34): built (not accepted), gate 1 (first look).** On
`tv-response-fable` (web only), from the workspace's `reviews/tv-response/g2-assessment-20261212.md` and `slice-handover.md`. The
user: "approve the bug slice and speed fixes 2-5", then "39 px ... let's do this" and "if more text is too big - let's do 4b"
(2026-12-13, `reviews/tv-response/title-center`). TVR25: New Releases' Posters view fills its slots on the TV (each poster was
44 px). TVR26: an episode's versions leave the plugin's `jellyfinmod://` placeholder out ("Video 2"). TVR27: the title page's
ratings pill is solid on the TV's dark themes (no backdrop blur on webOS 25 and later). TVR28: Add to Library waits on the TMDB
page, busy with the spinner, until Jellyfin has the title's item, then opens its page (every layout). TVR29–30: a single press on
the TV's episode row glides on transforms and its ring fades by opacity (in Chromium about a fifth of the layouts and a third of the raster work, but more dropped frames and a heavier keydown; the G2 decides). TVR31: TV stills
at 448 px on a 1x screen, async decoding, high fetch priority for what the page waits on. TVR32: the TV's document scrollbar is
hidden under the start screen and the player (the white bar on the G2; not reproduced on the Mac, to confirm on the TV). TVR33: the TV's head starts
Bφ¹ under the bar. TVR34: the TV's description shows up to 4 lines; a cut one's "more" is a remote stop opening the whole text in
a dialog. Guides: title-pages, poster-card, card-glass, track-dropdown, spinner, buttons-and-row-actions. Checked on local alpha
(Jellyfin 12.4, the `tvr-fable` plugin build), bundled Chromium, TV layout at 1920x1080: see the workspace's
`reviews/tv-response/g2-assessment-data/fix/opus-after/`. Not run: real Chrome, the physical TV, 1280x720, phone and computer
layouts, the Linux suites, the Codex review.

**Player buttons and Skip after a cancel (2026-12-13, pb.1, skp.1): built (not accepted), gate 1 (first look).** On
`feat/player-buttons`, cut from `tv-response-fable` (web only). pb.1 (the discs approved by the user 2026-12-13, workspace
`reviews/tv-response/player-tracks`, idea A): the TV player's row is Play · Audio · Subtitles · Next Episode · More, round
discs with labels always under them; Audio and Subtitles are upstream's own buttons, each opening its own list, hidden by
upstream with one audio track or no subtitles; More (⋯) keeps today's menu. The combined Audio & Subtitles control stays on
the iPhone and iPad; the computer is unchanged. skp.1 (`reviews/player-skip`, Decisions): cancelling the auto-skip countdown
hands the pill over in 0.292 s to a Skip button in the same place, kept until the segment ends; cancelling Next Episode leaves
nothing; the computer's plain Skip moves to the s2 gutter; on the TV, Up with the controls hidden lands on Skip. Guides:
player-controls, skip-button, autoskip-countdown. Checked on local alpha (Jellyfin 12.2, the `tvr-fable` plugin build, test
intros seeded in the environment's database), bundled Chromium: TV 1920x1080 and computer 1440x900, the phone held upright's
hand-over end state. Not run: real Chrome, the physical TV, 1280x720, the phone held sideways and tablets, the light theme,
the Codex review.

**TV remote fixes on the same branch (2026-12-15, pr.1–5): built (not accepted), gate 1.** From the user's LG G2 (Magic
Remote): pr.1 the wheel shows hidden controls as Up does (focus on the rail) and on the TV no longer turns the volume (upstream's
`onWheel`) or seeks; pr.2 OK (the wheel press) with the controls hidden plays or pauses, then shows them on Play/Pause, except
while the countdown's × or Skip has focus (this replaces option (b)'s "OK only shows them"); pr.3 the Play/Pause slot is
B·φ^2.5 (80.6 px) wide, so the row no longer moves 11.7 px when its label changes; pr.4 the clock is back top right while the controls show
(upstream's format, s0 600, right edge on the s2 gutter, top s1; the older player had it in the header that option (b) does not
draw); pr.5 (the user chose design C, `reviews/tv-response/player-volume`) each wheel notch turns the player's volume by 2 and
shows a vertical level at the right, the crossed speaker when muted. Guides: player-controls, skip-button.
Checked on local alpha (Jellyfin 12.2), bundled Chromium, TV 1920x1080 (workspace `reviews/player-remote-gate1`). Not run:
real Chrome, the physical TV (whether the G2's wheel press arrives as Enter), 1280x720, the Codex review.

**Segment marks (2026-12-18, sm.1): built (not accepted), gate 1.** Intro, recap and credits show as lighter stretches of the
player's own bar, and the scrub bubble names the one under the thumb (design approved 2026-12-18, workspace
`reviews/progress-segments/round7.html`, view `f`; values in `design/guides/player-controls.md`). Web only
(`feat/player-buttons`), no upstream file patched, TV and computer; the touch player is unchanged. Checked on local charlie
in Playwright Chromium at 1920x1080. Not run: the physical TV, real Chrome, 1280x720, other themes, the Codex review.

**Recap fix (2026-12-18, idb.r1): built (not accepted), gate 1.** TheIntroDB sometimes types a "Previously on" as a second
intro (Tulsa King S4E6: intros 11.8–65 s and 350–415 s, no recap), so the player counted down *Skipping Intro* over the recap.
Plugin (`fix/introdb-recap`): when TheIntroDB sends two or more intros, no recap, and the first starts within the opening
minute, the first is saved as a Recap (times only; with Recap switched off it is left out); rows saved before the rule are
retyped at the next scan with no request. `GET /JellyfinMod/IntroDb/Items/{id}/Recap` says whether the episode's English or
untagged text subtitles (external or embedded, read through Jellyfin's own subtitle reader; no image subtitles) say "Previously
on" from 15 s before the Recap to its end; on demand, nothing stored, no migration. Web (`feat/player-buttons`): the countdown
and the Skip it hands over to read *Skipping Previously On* / *Skip Previously On* when so, else *Skipping Recap* /
*Skip Recap*; a recap's countdown waits up to 1.5 s for that answer. English only. Upstream's Ask to Skip button still reads
*Skip Recap* (not covered). Guide: autoskip-countdown. Suite: `tests/IntroDbIntegration` passed on local charlie (12.4).
Gate 1 on staging (28096, plugin `cc8451e`, web bundle `9826fe68b176`): after one Media Segment Scan Tulsa King S4E6 is Recap
11.8–65 s + Intro 350–415 s and S4E8 Recap 18.9–65 s + Intro 150–213 s; their subtitles never say "Previously on" (Recap);
Reacher S4E4 and S4E5 do (Previously On); the first fix read only the first English track, which on Reacher is a partial
one. Of 366 staging titles with a Recap, 27 have English text subtitles. The player was checked on local charlie with the same
plugin and bundle (Peep Show S01E01 given two intros, TV 1920x1080, bundled Chromium; workspace `reviews/recap-fix-gate1`):
*Skipping Recap* / *Skip Recap* without subtitles, *Skipping Previously On* / *Skip Previously On* with an uploaded .srt.
Not run: the physical TV, computer and phone layouts, real Chrome, the Linux suites, the Codex review.

**Skip times at import (2026-12-19, idb.r2-3): built (not accepted).** A new file was looked up before Jellyfin had read its
length, so credits that run to the end were dropped and the episode waited about a month (the likely cause for Tulsa King S4E9).
Plugin (`fix/introdb-recap`): the lookup waits for the length, each answer writes one `Skip times for …` log line, and an episode
that aired within the last week is asked again daily. Checked on local beta (12.4) with `IntroDbIntegration` and its `arrival` run,
which fails on the code before. Not run: staging, the Codex review.

**Skip times asked daily (2026-12-31, idb.r4-5): built (not accepted, not reviewed).** TheIntroDB had recaps for Reacher S4E2, E3 and E6
that prod had not seen: a title found once waited about a month. Until a user has watched it, every title is now asked about once a day,
whatever the last answer (user: "Before watched move to try introdb once a day"); watched, it waits for the refresh days, or 14 days
without times. About 440 requests a day on prod, of 5,000 allowed without a key. `IntroDbIntegration` passes on local beta (12.4).

**Back leaves the player with the remote's pointer in use (2027-01-02, pl.1): built (not accepted).** The user: "although play was selected back on remote
did react after 5-7th time only". Back hid the controls, the hand's next small movement of the pointer showed them again, and each further Back only hid them
once more. On the TV, pointer movement alone does not show them for 3 s after Back; a click or a key does at once.

**Titles not in the library open at once (2027-01-02, tm2.r2): built (not accepted).** The user: "Add support to remember titles I don't have yet", "it's
definitely better on first start and more over you can feel anything above 200ms". Jellyfin's own TMDb connection kept an answer for an hour and lost it at
a restart. The plugin keeps each title and season shown as a file in Jellyfin's cache folder (`TmdbTitleCache`): answered at once, read again behind the
answer when older than a day, removed by Jellyfin's cache clean-up after thirty days; the user's access is checked on each answer as before. On the TV and
under a pointer a card that rests selected reads its title, its picture, and a series' first season with the stills on screen (`prepareTmdbTitle`). Astra's review (tm2.r3): what the browser keeps names its user, a kept title is never removed on an unclear
answer, a page left early stops its read. The app keeps the 300 titles and seasons
last read in memory, about 9 KB each, and none for its next start (tm2.r5; the user: "Can you keep memory bound? I.e. let's say 300 titles?").

**Findings of the two reviews of ip.66-84 and idb.r4-5 (2027-01-01, ip.85 and idb.r6): built (not accepted).** The user: "Fix all and make sure we
don't use much of theintrodb". Skip times: asking again uses at most a tenth of TheIntroDB's daily limit (500 of 5,000), counted in SQLite, and a library
too large for that waits longer between turns; new files, a change of kinds and Look Again Now are asked all the same; a daily answer that leaves a kind out,
or has nothing, keeps the times found before; a watched title waits its usual time at once; the user list is read once a minute, not once per title.
TV: the remote's pointer reaches the title page again (the kept libraries' empty box lay over it), a kept library closes its menu as it leaves, a page opened from one
gets the focus, a prepared show reads Next Up again when something is watched elsewhere, and a kept library is not drawn again at other pages' addresses.
Left as it is on purpose: a kept library still reads its rows again when a watched or favourite mark changes, so it opens with the right marks.

**Download queue speed (2026-12-19, p5.fu9): built (not accepted).** `GET /JellyfinMod/Queue` took 19–20 s on staging for 4 rows:
for each of its 22 episodes the access check listed every series in the library. Plugin (`fix/queue-speed`): it now looks in the
episode's own series first, and the old listing stays as the fallback, so who may see a row does not change. Phase Two to Five
suites pass. Live on staging: 0.3 s (0.9 s for the first read after a restart), the same rows. Not run: the Codex review.

**Small Skip button (2026-12-20, pr.11): built (not accepted), gate 1.** The user on the LG G2: "so big why?"; chose Small in
workspace `reviews/skip-size`. The Skip button and the countdown are Bφ^1.5 high: 50 px on the TV, 37 px on a computer, 40 px on
touch. Guides: skip-button, autoskip-countdown. Not yet checked in a built app.

**Skip with the controls (2026-12-19, pr.10): built (not accepted), gate 1.** From the user on the LG G2. Upstream left a segment
for good once it was cancelled or jumped back into, and upstream's skip ignored a jump back, so going back to a recap, or to zero
and playing into it, did nothing; and the Skip left by a cancelled countdown stayed when the controls had gone. Now a segment counts
down every time playback comes to its start, and inside one that is not counting down Skip shows with the controls and goes with
them. Plain credits follow the same rule; credits that bring the next episode leave nothing, as before. One condition in upstream's
`mediaSegmentManager.ts` (PHASE7's list). Guides: autoskip-countdown, skip-button, player-controls. Checked on local beta
(Jellyfin 12.4), Playwright Chromium, TV 1920 × 1080 and computer 1440 × 900, real playback with the segments answered in the
browser (workspace `reviews/tv-feedback-20261219`). Not run: the physical TV, phone and tablet, TV 1280 × 720, real Chrome, the
Codex review. Found, not changed: on the TV, Back with the controls showing hides them before it cancels a countdown.

**Codex Astra review of the web (2026-12-20, pr.10, pr.5, idb.r1): built (not accepted).** A seek back inside a segment while its
countdown runs ends the count (Skip with the controls), and back to its start counts down again; a recap's countdown that waited for
its name starts only while playback is still in the recap; the TV wheel leaves the Subtitle Appearance panel alone. Web
`fix/astra-review-web`. Checked on local beta and echo (Jellyfin 12.4), Playwright Chromium, real playback, failing before the fix and
passing after: a seek back during the credits' Next Episode countdown, and the wheel over the panel on the TV layout. Not run: the
plain-segment and back-to-start branches of the rewind, the recap case (no recap segment on the envs), the LG TV, real Chrome. Found,
not changed: on the computer layout upstream's own wheel handler (`video/index.js`) still turns the volume over the panel.

**Lighter segment marks on the TV (2026-12-19, sm.2): built (not accepted), gate 1.** The user on the LG G2: "id like to lighter
blue and grey as on tv it's barely visible". One φ step up on the TV only: 61.8 % white in all ahead, and the fill lifted by 38.2 %
(were 38.2 % and 20.9 %; the computer keeps them). Values and contrasts: player-controls guide. Chosen on local beta by setting them
on the running page at rest and while scrubbing, Playwright Chromium 1920 × 1080. Not run: the physical TV, which decides.

**Title top (2026-11-06, D288–D295): built (not accepted), computer first look.** Stacked φ⁸ reading/status, Download copy, missing-state pill/line/card and watched dates. No commit or deployment; server data untouched. Phone/TV specifics, full matrix and review remain after user approval. See [title pages](design/guides/title-pages.md).

Task list for agents. Each task is self-contained: an agent that has read the **Briefing** below
and its own task entry should be able to finish without asking a question.

**Jellyfin 12 retarget — decided by the user, 2026-09-24.** Asked what the point of supporting an
older Jellyfin was once 12 had shipped, the user chose to drop Jellyfin 10.11 and retarget the
plugin to **Jellyfin 12.0.0 on .NET 10**, as its own task, **before S11**, so that S11 accepts the
build that ships. Every instance (production, isolated test, acceptance) already runs 12.0.0 and the
image is built on 12.0.0 pinned by digest. The plugin now targets `net10.0`, `Jellyfin.Controller`/
`Jellyfin.Model` `12.0.0`, EF Core `10.0.11` and `targetAbi` `12.0.0.0`; 10.11 is no longer supported.
Rationale and what was removed: [README §7.1](README.md#71-confirmed-target-server-1200-on-net-10);
matrix and evidence: [PHASE7 §3.5](PHASE7.md#35-version-and-compatibility-matrix) and the S5 retarget
evidence. Version enumeration through `GetMediaSources` (V1) and episode versions (E7) stay separate
tasks. This supersedes the 10.11.11 pins in P1 below and in open question 15.

**Review issues, 2026-09-24:** see [REVIEW-2026-09-24.md](REVIEW-2026-09-24.md) for the Phase 7
review of the S4 fixes, S5, S7–S10 and the TV shell (no P1, four P2, twelve P3). Worked on
2026-09-24: thirteen are fixed and verified, two are documentation fixes, S4-R5 is disputed with
live evidence, and P7-R2 is partly closed (the Prowlarr grab ran live; the fresh-database wizard, the ordinary-user browser check
and the secret actions in the page are named S11 steps). Each finding carries its commit and
evidence there.

**Review issues, 2026-09-23:** see [REVIEW-2026-09-23.md](REVIEW-2026-09-23.md) for three
Phase 7 S4 takeover bugs (repeated fallback, base URL and interrupted recovery-state write). All
three are fixed and verified in plugin `ce49172`, as that document records.

**Phase 1 refinement, 2026-09-06:** read [`PHASE1.md`](PHASE1.md) before P5/P6 or web tasks.
It records the accepted permissions and Home redesign, corrects the integration assumptions,
and adds technical gates. The Phase 1 tasks below are not independently implementation-ready
until those gates are resolved. Phase 0 is complete; its verification is recorded below.

Two repos, siblings:

```
jellyfin-mod/
  jellyfin-web/   the web fork      — tasks prefixed W
  plugin/         the server plugin — tasks prefixed P
```

---

## Briefing — read before any task

Read in this order. Do not skip; several questions in these are settled and reopening one wastes
the task.

1. The repo's own `CLAUDE.md` (`jellyfin-web/CLAUDE.md` or `plugin/CLAUDE.md`).
2. `jellyfin-web/docs/jellyfinmod/README.md` — architecture, plugin target, data model, risks.
3. `jellyfin-web/docs/jellyfinmod/UX.md` — the interface, and why it is that shape.
4. This file.
5. For Phase 1, `jellyfin-web/docs/jellyfinmod/PHASE1.md` — current decisions and technical gates.

**Proposed (review 2026-09-18, not user-approved):** treat the docs on the newest phase branch as
authoritative — currently the `jellyfinmod-phase4` line, carried by the review branch until it is
merged — not the copy in an older phase checkout. Older phase branches receive a pointer to that
location (X2). Add a sixth reading item: 6. For review remediation, read
[`REVIEW-2026-09-18.md`](REVIEW-2026-09-18.md) and the Review remediation sections of PHASE1–3
and this file. Changing the workspace `CLAUDE.md` branch rule that sends agents to
`jellyfinmod-phase1` is a user decision (open question 14) (tests-contract#9, medium, verified;
plan-ops#3, medium, single-source).

`jellyfin-web/docs/jellyfinmod/prototype/movies-prototype.html` is a working click-through of the
target design. Open it in a browser when a task says "match the prototype".

### The one idea

**A title is one entry that may or may not have a media file behind it.** Entries live in the
plugin's own SQLite database and are never Jellyfin `BaseItem`s. There is no separate "catalog"
section, no new browse route, and no redirect — `/movies` and `/tv` already *are* the list.

### Non-negotiables

- **Additive only.** Nothing upstream is removed, replaced or reordered — not a route, tab, menu
  item, sort field, filter group, view mode or track selector. If a change reads as "replace X with
  Y", it is the wrong change.
- **Preserve upstream CSS.** Never edit an existing selector or an existing `.scss` file. New styles
  go in new files; new classes are prefixed `jfmod-`; values are read from `themes/_base/theme.ts`,
  `card.scss` and `librarybrowser.scss`, not invented. Everything sizes in `em` — `.layout-tv` is
  125% and `.layout-mobile` is 90%, so a `px` value silently breaks both.
  **User-approved exception (2026-09-06):** implement UX §7.3's top-bar redesign and new Home
  hero in Phase 1. Keep its styles in new feature-local files and retain existing navigation
  actions. This exception does not authorize restyling other upstream surfaces.
- **Three layout modes.** `layoutManager` gives TV a `<button>` card, mobile `CardOverlayButtons`,
  desktop `CardHoverMenu`. Additions slot into all three; never assume a mouse.
- **Corners are allocated.** `.cardIndicators` owns top-right; mobile overlay buttons own
  bottom-right; JellyfinMod uses **top-left**.
- **Degrade when the plugin is absent.** Every plugin query is `retry: false`; a missing or older
  plugin must leave the app fully usable, never a spinner or a crash.
- **Never blank a grid on refetch.** Use `placeholderData: previous => previous`. Unmounting a
  container throws D-pad focus to the top of the page — a TV bug, not a nicety.

### Phase 1 permissions — decided 2026-09-06

The catalog is shared. Users may see and add titles only in libraries they can access.
Removal and settings changes are admin-only. Enforce these rules in the plugin API, including
direct requests by entry ID; hiding a web control is not authorization. Discovery exclusions
must not reveal entries from libraries the requesting user cannot access.

P5 and P6 must test anonymous, ordinary-user and admin requests, including a user without access
to the target library. Derive the user from authentication rather than trusting a request user ID.

W4's **Undo** is admin-only because it removes a saved entry. Ordinary users receive the add
confirmation without Undo. Failed optimistic adds still roll back locally for all users.

**Automatic expiry, accepted:** in Phase 3, retention reclaims eligible media automatically
unless an admin disables it. No confirmation is needed for each expiry. Preserve catalog entries
and history, and retain the existing deletion safeguards. Phase 1 adds no automatic deletion.
**Accepted 2026-09-20:** reclaiming removes the media file only. The title's folder and every
sidecar (`.nfo`, subtitles, artwork, extras) stay on disk, and empty folders are not tidied.
This is current behaviour, recorded as accepted; no phase plans to change it.

**Proposed safety gate (review 2026-09-18, not user-approved):** Phase 3 is implemented.
Automatic retention stays disabled on non-disposable media until the review blockers T7, T8, T9,
T10 and T18 pass on the isolated test instance; Selected user mode on real media also waits for
T13. This defers enabling retention; it does not change the accepted automatic-expiry decision.
The trigger is re-acquired media being due immediately (plugin-retention-policy#1, critical,
verified) and the enabled cycle never having run on the live host (plan-ops#1, high, verified).
Whether to adopt the gate is open question 5.

### Development conventions

Conventional Commits, lower case, imperative, no trailing full stop. One task per commit where
practical. Web: 4-space indent, TypeScript, `npx tsc --noEmit` and `npx eslint` must both pass.
Plugin: `TreatWarningsAsErrors` is on; XML doc comments are required on public members.

**Proposed (review 2026-09-18, not user-approved):** at each phase start and before each isolated
acceptance, merge `origin/master` into the current phase branch and record the merged master SHA
in the phase evidence. Fixes land on the newest phase line, or on a short-lived branch merged into
it, the same day; older phase branches are frozen after acceptance. See X1 (plan-ops#4, medium,
single-source; plan-ops#3, medium, single-source).

### Definition of done, every task

1. The acceptance check in the task passes.
2. The task's own diff contains no changes outside its stated scope. Preserve unrelated existing
   changes and work by other agents; the entire shared checkout need not be clean.
3. For web tasks: `npx tsc --noEmit -p tsconfig.json` exits 0 and
   `npx eslint src/apps/modern/features/jellyfinmod --ext .ts,.tsx` is silent.
4. For UI tasks: verified at **desktop**, **mobile**, and at **1920×1080 with `localStorage.setItem('layout','tv')`**
   driven by arrow keys only.

**Proposed (review 2026-09-18, not user-approved):** add these items after item 4.

5. Mod SCSS passes the repository `stylelint` gate (static-checks#1, low, single-source).
6. TV checks also cover 1280×720 with Enter and Back, and physical webOS evidence is reported
   separately from TV-layout emulation. Whether one physical webOS run is mandatory to close a
   TV-touching phase is open question 17, not a rule.
7. Evidence records the plugin revision reported by Health (X4) and states which host services
   the automated suites simulate (plan-ops#5, medium, single-source; tests-contract#2, medium,
   verified).
8. Acceptance never relies on hand-seeded database state for behaviour the product is supposed
   to produce (plan-ops#1, high, verified).

---

## Already done — do not redo

| | |
| --- | --- |
| Plugin scaffold | `Plugin.cs`, `PluginServiceRegistrator.cs`, `PluginConfiguration.cs`, `configPage.html`, `Data/{Entry,HistoryRecord,ModDbContext}.cs`, `Api/HealthController.cs`, `build.yaml`, `Directory.Build.props` |
| Web scaffold | `features/jellyfinmod/{types/entry.ts, constants/fileState.ts, api/modApi.ts, hooks/useEntries.ts, components/FileStateMark.tsx, components/fileStateMark.scss}` |

**Phase 0 complete, 2026-09-06:** plugin Release build passes with zero warnings; migrations,
local persistence and deployment-script checks pass. Version 0.1.0.0 is deployed on the Pi and
shown Active in Dashboard. Authenticated Health succeeds with `Ok: true`; anonymous Health
returns 401. The configuration page saves, and its saved XML plus the database schema and single
migration record survive another container restart. Live tables are empty at this phase; local
smoke tests verified persistence with rows. The original deployed DLL SHA256 matched the built artifact:
`9dba934e888d9d47abd50919fc5b8cdcf6dc1f46c0099ce4cdeba86f657aa571`.

**Correction (review 2026-09-18):** "deployment-script checks pass" overstates the committed
tooling. The committed `jellyfin-sync` can only restart the production service and defaults its
web directory to production. The `--plugin`/`--test` targeting existed only as uncommitted edits,
and `--plugin` without `--test` targets the production plugin folder. The plugin still reports
`0.1.0.0` through Phase 3, so builds cannot be told apart. See X3 and X4 (plan-ops#2, medium,
verified; plan-ops#5, medium, single-source).

**Packaging follow-up, 2026-09-08:** the approved logo and clean Phase 0 package are deployed.
The installed plugin image endpoint returns the approved PNG, the manifest reports Active, and
the container is healthy with only the initial migration applied. The replacement DLL SHA256 is
`d39ece42b435e339bf41cab39e59ee1965f054eb1383429b0954bc9700d70a62`.
The plugin source and packaging are public at
[`capische/jellyfin-mod`](https://github.com/capische/jellyfin-mod), commit
`19226340d9719bb66276dedc248939fab1f2b4dc`. This published baseline excludes Phase 1 work.

**Known packaging limitation:** Dashboard displays `PluginLoadRepoError` because this manually
installed plugin has no package in a configured repository. Installed status and Settings work;
this is repository metadata lookup, not a plugin-load failure. Publishing/repository registration
is separate work; publishing source on GitHub does not register a Jellyfin package repository.
Health uses the host's PascalCase JSON; the Phase 1 client now normalizes the response explicitly.
Verify that conversion through the deployed web application and real plugin Health endpoint during
Phase 1 E2E acceptance; a mocked wire-contract unit test is not sufficient.

---

# Phase 0 — it loads

## P1 · Build the plugin and prove it loads
**Repo** plugin · **Depends on** nothing · **Blocks** everything

Install the .NET 9 SDK, then `dotnet build -c Release JellyfinMod/JellyfinMod.csproj`. Fix whatever
the compiler says; the scaffold has never been compiled, so expect real errors — likely candidates
are `IPluginServiceRegistrator`'s exact signature and analyzer complaints under
`TreatWarningsAsErrors`.

Do not change the plugin GUID, the target framework, or the package versions to make it build. If
`Jellyfin.Controller 10.11.11` genuinely does not expose something, record that in the task output
rather than bumping the version — the pin matches the running server on purpose.

**Acceptance** `dotnet build -c Release` succeeds with zero warnings.

## P2 · Install it on the Pi and answer Health
**Repo** plugin · **Depends on** P1

Copy `JellyfinMod.dll` into a new folder under the server's `plugins/` directory, restart Jellyfin.

**Acceptance** the plugin appears in Dashboard → Plugins as **JellyfinMod**; its configuration page
opens and saves; `GET /JellyfinMod/Health` returns 200 for a signed-in user and 401 for an
anonymous one; all of this survives a container restart.

## P3 · Create the database on first run
**Repo** plugin · **Depends on** P2

Add an EF Core migration and apply it at startup (an `IHostedService`, or on first context use).
The database file goes at `Plugin.Instance.DataPath/jellyfinmod.db` — **not** under
`BasePlugin.DataFolderPath`, which can gain a `_<Version>` suffix on upgrade and orphan the data.

**Acceptance** the file exists after a restart, has the `Entries` and `History` tables, and a
second restart does not recreate or wipe it.

## P4 · Teach `jellyfin-sync` about the plugin
**Repo** jellyfin-web · **Depends on** P1 · **Files** `jellyfin-sync`, `jellyfin-sync.env.example`

The script currently ships `dist/` only. Add a second target that builds the plugin and rsyncs the
DLL, behind a flag so a web-only deploy stays fast. Host-specific paths belong in the untracked
`jellyfin-sync.env`, never in a tracked file — this repo is a public fork.

**Acceptance** `./jellyfin-sync --local` behaves exactly as before; the new flag deploys the plugin
and restarts the container.

**Proposed (review 2026-09-18, not user-approved):** extend this acceptance. `--plugin` implies
the isolated target unless `--production` is given; every production-refusal case exits non-zero
before any remote action; the script prints the plugin commit and dirty state and backs up
`jellyfinmod.db` before the restart. The work is tracked as X3 (plan-ops#2, medium, verified).

---

# Phase 1 — entries appear

Before these tasks, implement `PHASE1.md`'s accepted multi-library identity contract and prove the
combined-query and file-less-details integration. Implement shared TMDB metadata fetching before
P5's create acceptance. The minimum owned-identity lookup is a Phase 1 dependency of P6/W4;
full backfill can stay in Phase 2. W6 also depends on the entry APIs and combined-query work.

## P5 · Entries API
**Repo** plugin · **Depends on** P3 · **Files** new `Api/EntriesController.cs`, `Services/`

```
GET    /JellyfinMod/Entries          list + filter
POST   /JellyfinMod/Entries          create from a TMDB id
GET    /JellyfinMod/Entries/{id}     one entry, including its history
PATCH  /JellyfinMod/Entries/{id}     monitored, quality profile, reclaim override
DELETE /JellyfinMod/Entries/{id}     optionally deleting files
```

`GET` takes `mediaType`, `state[]`, `query`, `targetLibraryId`, `startIndex`, `limit`, `sortBy`, and
returns `{ items, totalRecordCount }`. Match `api/modApi.ts` in the web repo exactly — if the shapes
disagree, the API is wrong, since the web client is already written.

All `[Authorize]`. Admin-only endpoints use `[Authorize(Policy = Policies.RequiresElevation)]`.
There is no `Policies.DefaultAuthorization`.

**Acceptance** each verb round-trips against the real server; `GET` filters and pages correctly;
creating an entry writes an `added` row to `History`.

## P6 · TMDB discovery proxy
**Repo** plugin · **Depends on** P5 · **Files** new `Services/TmdbClient.cs`, `Api/DiscoverController.cs`

`GET /JellyfinMod/Discover/Search?q=&type=` returns TMDB results **minus every id already held as an
entry** — the exclusion happens server-side, from the plugin's own table. This is what makes the
web's "Add from TMDB" section correct by construction: it is defined as the leftovers, so a title
can never appear twice.

Use `IHttpClientFactory.CreateClient(NamedClient.Default)`. The API key comes from plugin config and
never reaches the client.

**Acceptance** searching a title you already hold does not return it; searching one you do not does.

## W1 · Render the file mark on cards
**Repo** jellyfin-web · **Depends on** nothing (works against fixtures) · **Blocks** W2, W3

`Cards` and `Card` take no children and no render prop, so there is **no per-card extension point** —
verify this before designing around it. Do not add `children` to upstream's `Card`.

Add `features/jellyfinmod/components/EntryCard.tsx`: a thin component over the **unmodified**
`useCard`, `CardWrapper` and `CardBox`, rendering `FileStateMark` as a sibling of the stock
indicators. It replaces `Cards` + `Card` for catalog surfaces only — roughly fifteen lines of
mapping — and reuses everything below them untouched. Call `setCardData` first, as `Cards` does.

**Acceptance** a grid of entries renders with marks top-left; the stock played tick and unplayed
count still render top-right; hover menu on desktop, overlay buttons on mobile, and focus scale on
TV all behave exactly as on an unmodified card. Zero upstream files changed.

## W2 · File-less entries in the Movies and TV grids
**Repo** jellyfin-web · **Depends on** W1, P5

Merge plugin entries that have no `jellyfinItemId` into the existing library grid, sorted together
with real items rather than appended. Entries with a `jellyfinItemId` are already in the grid as
Jellyfin items — do not double them; dedupe on the provider id.

**Acceptance** `/movies` shows wanted titles alongside owned ones with correct sorting and paging;
with the plugin stopped, `/movies` is exactly upstream's page.

## W3 · The File filter group
**Repo** jellyfin-web · **Depends on** W2 · **Files** new `components/FileFilterGroup.tsx`, one mount in `filter/FilterButton.tsx`

Add a **File** group to the existing `Filter ▾` menu: On disk · Not downloaded · Downloading ·
Reclaimed, as checkboxes that compose with the Played and Genre groups already there. No chip row —
that was considered and rejected in UX.md §5.2; do not reintroduce it.

**Acceptance** ticking two boxes across two groups produces one combined query; state is reflected in
`LibraryViewSettings` so a filtered library survives a reload; the grid never blanks between
refetches; the menu is reachable and operable by D-pad.

## W4 · Two-zone search
**Repo** jellyfin-web · **Depends on** P6, W1

Upstream's search page keeps its own `Movies` / `Shows` / `Episodes` / `People` sections, now
including file-less entries. Append one new section, **Add from TMDB**, rendered from
`/Discover/Search`. Reserve its space with skeletons from the first keystroke: content arriving
*above* the focus ring moves the D-pad cursor out from under the user.

Do not modify `useSearchItems` or `SearchResults`; compose them.

`+` on a TMDB card creates the entry optimistically, moves the card up into the section above, keeps
focus in the search field, and offers Undo to admins only. Ordinary users see the confirmation
without Undo. No quality-profile dialog on add.

**Acceptance** typing "blade" returns what you have under upstream's headings and only leftovers
under Add from TMDB; adding three titles in a row requires no navigation; TMDB being down leaves the
rest of the page working.

## W5 · Entry page additions
**Repo** jellyfin-web · **Depends on** P5

Two additions to upstream's existing item page, nothing else: **Search releases** in the button row
(primary where Play would be for a file-less entry, in the More menu otherwise), and a **History**
row in the metadata block — collapsed to one line, expanding on click.

**Scope expanded by the user, 2026-09-06:** wanted shows include individual episode tracking,
not only season summaries. P5 must supply persistent episode records, metadata, availability,
native bindings and admin-only monitoring. Include episodes in the detail adapter and preserve
native navigation for downloaded episodes. Monitoring does not trigger downloads in Phase 1.
See `PHASE1.md` §5 for identity, refresh and acceptance requirements.

An entry with no file has no Video / Audio / Subtitle rows because there is nothing to describe.
That absence is the design; do not add a "File: not downloaded" row to fill it.

**Acceptance** an owned movie retains upstream behavior plus the action and History additions;
series also expose the accepted episode tracking without breaking native episode playback.

## W6 · Home merges
**Repo** jellyfin-web · **Depends on** W1, W2, P5

Merge Continue Watching with Next Up into one row, and Latest Movies with Latest TV Shows into one
Recently Added row. Every other Home row is untouched.

**Acceptance** both merged rows sort correctly across their two sources; file-less entries appear in
Recently Added with their mark.

## W7 · Redesigned top bar and Home hero
**Repo** jellyfin-web · **Depends on** W2, W5, W6

**Explicitly included by the user, 2026-09-06.** Implement UX §7.3's gradient-to-solid top bar
and Home hero. Use feature-local components/styles and narrowly scoped toolbar/navigation mounts.
Keep all existing navigation destinations and account actions accessible in every layout mode.
Use an accessible native title for the hero; expose Play only for playable media. Omit the hero
when no suitable title exists. Respect the user's Home section visibility choices in W6.

**Acceptance** desktop, mobile and TV checks cover scrolling, text contrast, focus visibility,
navigation, Back, restricted-library accounts and the empty-library fallback. Check the deployed
build on webOS before calling device verification complete. See `PHASE1.md` §7.

**Decision (user, 2026-10-07), owned by P7.S6:** the hero is what the user is in the middle of — the first item of the
merged Continue watching list, from the feeds the user's Home settings show, with the series backdrop and the episode
line for an episode, Play resuming that item — and only when nothing is in progress the newest title; its height
follows the window width. **Released** 2026-10-09 as 0.1.0.0, index
`sha256:73e5fb87ec5e56103795a3e070bfe7b30b2aa93309e229cdacef4b8c9e934d00` (web bundle `d3efe2e4444e`), and again on
2026-10-10, index `sha256:041c81fa3432b326d30491eb8d1da1476a98a6ef8d4a35d1be52842fe08dcfef` (web bundle `63b3d9261349`),
which puts the frosted bar on every page with a fade; rules and
evidence in [`PHASE7.md`](PHASE7.md) §S6, *The hero is what you are in the middle of*, *Home hero and frosted top bar,
republished* and *Top bar on every page with a fade, republished*.
**Decision (user, 2026-10-08), same owner:** Next Up is ordered by when the user last watched the show (the newest play
of any of its episodes, else when the episode was added), in the row and therefore in the hero; recorded in UX §7.3,
evidence in [`PHASE7.md`](PHASE7.md) §S6. Released with the hero.
**Decision (user, 2026-12-10), same owner:** the row is the 24 most recent of the user's watch activity: finish episode 5 and
episode 6 is the first card. Resume is read 24 deep (was 12, which cut in-progress titles as a group) and Next Up 48, and the 24
count only cards the row draws, so a placeholder New Releases shows takes no card's place (UX §7.3). **Built (not accepted)** on
web and plugin `fix/continue-watching-recency`.
**Decision (user, 2026-10-09), same owner:** the scrolled Home top bar is see-through frosted glass on computer and phone
(values in `homeChrome.scss`, design notes in `design/topbar-glass-readability.md`), transparent on TV. **Released** with the hero.

---

# Later phases

Planning may proceed while Phase 1 is in progress. Do not deploy these until Phase 1 passes
acceptance on the Pi. Phases 2 and 3 have task breakdowns; Phase 4 onward remain sketches.

**Correction (review 2026-09-18):** "Phase 4 onward remain sketches" is stale: Phase 4 has a task
breakdown in [`PHASE4.md`](PHASE4.md) (plan-ops#8, low, single-source). Current status:

- **Acceptance is a gate (user, 2026-09-25):** a phase is done only when its live checklist
  passes; one owner per behaviour.
- Phase 0 — foundation: accepted.
- Phase 1 — catalog: accepted (see [`PHASE1.md`](PHASE1.md)).
- Phase 2 — reconciliation: accepted (18096, 2026-09-15).
- Phase 3 — retention: accepted; the real-window run RW passed on 18096 on 2026-09-27, shared with
  Phase 10 (see [`PHASE3.md`](PHASE3.md) and [`PHASE10.md`](PHASE10.md)).
- Phase 4 — indexers and manual grab: accepted (live acceptance 2026-09-26/28, brief
  `live-acceptance-p4-p6`, evidence in [`evidence/live-p4-p6/`](evidence/live-p4-p6/README.md)),
  apart from the version rows, which are deferred to V1 (see [`PHASE4.md`](PHASE4.md)). Two rows
  stay NOT VERIFIED live and are covered by the suite instead: the old-plugin fallback (the X4
  guard refuses an older build against this database) and the kill after remote accept, before
  local commit (`PhaseFourIntegration`).
- Phase 5 — import: accepted (live acceptance 2026-09-26/28; a real-service pipeline was also
  proven 2026-09-20 on 28096); its version rows (second-version import, checklist 6 and I9 case 3)
  were accepted through V1 row 14 on 2026-09-28 (see [`PHASE5.md`](PHASE5.md) and [`V1.md`](V1.md)).
- Phase 6 — automation: accepted without exceptions on 2026-09-28 (live acceptance 2026-09-26/28;
  its version rows, M5–M8 version parts and questions 5 and 7, through V1 rows 14–21) (see
  [`PHASE6.md`](PHASE6.md) and [`V1.md`](V1.md)).
- Phase 7 — setup, admin UI and UI delivery, with 7.1 (the Trakt indicator, Q16): released as
  0.1.0.0, republished on 2026-10-03 with the whole-review fixes (the user's decision to keep 0.1.0.0):
  `ghcr.io/capische/jellyfin-mod:0.1.0.0` and `:latest`, index
  `sha256:b9703e07c4521c21ee56d7957b6d35232552bc91887628d3821c0ef7b98f6a82`, from plugin `abeffb7`
  and web `1924001186` (bundle `a8d28bf5c349`); on 2026-09-28 with V1:
  `sha256:00f309cd687dd0afc751d40fafb4b607eaaab94ab36de2554588410395454fe4`, from plugin `a48f857`
  and web `f88ad4884b` (bundle `b2255a8438fc`); earlier the same day
  `sha256:dd0949337f166f9d52b14122ddbf3ca4ed95b5f335a0f343ff9ac94103394f89` (plugin `8d3c6c0`, web
  `d9718b3788`, bundle `76d08b85c7eb`); the first index was
  `sha256:beb3d41c5b00e945c70c5ef852eb3766cc61018e38adbe8ea589bde4371533bd`. S11 accepted (re-runs
  1–5, Chromium and Chrome); the physical LG C1 (webOS 6) check is the user's. Work on Phase 7
  started before the current product passed live acceptance (T18 real-window run, Phase 4 A8,
  Phase 5/6 live checklists), which was the original entry gate; that is now recorded as a process
  fault which the acceptance-is-a-gate rule above (2026-09-25) prevents going forward (see
  [`PHASE7.md`](PHASE7.md), *Release 0.1.0.0*). [`PARITY.md`](PARITY.md) plans the stock `/web`
  versus mod `/web-mod` parity acceptance (P7.S6); it is a plan, not evidence, and has not been run.
  **Republished 2026-12-01** from the `main-items` line on Jellyfin 12.4.0 (user: "yes publish and rehearse on 28096"; still
  0.1.0.0; base `jellyfin/jellyfin@sha256:fea863d0cd9e…`, the 12.4 digest pinned in `docker/Dockerfile`): index
  `sha256:7baa0d956628be315ca656d28d92d58113d86285b81bddcc5d0965154e9a10a8` (amd64 `276f41d7b3e5…`, arm64 `540495a5cb1a…`) on
  `0.1.0.0` and `:latest`, from plugin `ab1ad0c` and web `434a4ec5b4` (`JELLYFINMOD_PATCH_BASE=41943c6b52`, bundle
  `612fc5d7812e`), DLL sha256 `5db8d7774d6b…`, meta.json `2026-12-01T08:22:40Z`. Rollback target: the 2026-11-01 `main-stubs`
  index `sha256:f1f15d9443f8f66e67dbb0146ddf535882157a177bf49ccc1a65eb7cc2bc0ec4` (Jellyfin 12.0.0). Smoke on the Mac (fresh
  install, in-place upgrade from `f1f15d94…` with Jellyfin 12.0 → 12.4, Health OK and takeover `patched` in both) and an arm64
  start by digest passed; the image rehearsal on the production copy is recorded in the workspace's
  `reviews/prod-upgrade-12.4/PLAN.md`. Not run: a Codex review of the release itself.
  **Republished 2026-12-08** from `master` with the production safety fixes (user: "go ahead: publish the image and refresh
  28096 from production"; still 0.1.0.0, same 12.4 base): index
  `sha256:9779324173b1f7b17509ec6f77070d424159d204a9639dbd76a8b49df71de313` (amd64 `28c282e37519…`, arm64 `a03fe025d938…`) on
  `0.1.0.0` and `:latest`, from plugin `0c22504` and web `c0a7a31d77` (patch surface checked against `upstream/master`, bundle
  `186c03ea5afe`), DLL sha256 `49031a2a4a9c…`, meta.json `2026-12-08T23:22:57Z`. Rollback target: the 2026-12-01 index
  `sha256:7baa0d956628be315ca656d28d92d58113d86285b81bddcc5d0965154e9a10a8`. Smoke on the Mac (fresh install; in-place upgrade
  from `7baa0d95…`, "replaced JellyfinMod 0.1.0.0 build 2026-12-01T08:22:40Z with build 2026-12-08T23:22:57Z", bundle
  `612fc5d7812e` → `186c03ea5afe`; Health OK and takeover `patched` in both, no `[ERR]`) and an arm64 start by digest after the
  push passed. Staging (28096) was refreshed from production and runs this digest. Not run: a Codex review of the release itself.
- Phase 8 — release attributes and playback evidence: planned, not scheduled (see
  [`PHASE8.md`](PHASE8.md)).
- Phase 9 — ratings: **accepted 2026-10-30** (the user accepted it; Codex approved the final fix delta; merged into main-stubs and main-items), started 2026-10-07 on the user's decision (see [`PHASE9.md`](PHASE9.md)). R1–R8
  implemented on the `jellyfinmod-phase9` branches (plugin `abeffb7..612d557`, web from `95709dc6ca`); all 14 plugin
  suites pass on the test host (the new `PhaseNineRatingsIntegration` included), and the live chain passed on 18096 against an MDBList
  stand-in in Chromium and real Chrome (39/39 each), fixtures removed. 2026-10-08: automatic fetching on arrival and at setup
  (user decision 8) and inline ratings with source marks and tooltips added, built on the Mac (suites and a design preview),
  not yet reviewed or run live. Later on 2026-10-08 the user moved the ratings back into the first metadata row with a popup and
  changed the default sources (decision 9: IMDb, RT critics and audience, Trakt); the plugin default and settings checkboxes are
  committed; the user picked look A with changes (decision 13: Trakt gives way when the row is full, a rows-only popup as wide as
  the group), built and committed (PHASE9 *Final design*). Open questions 2–4 answered by the user on 2026-10-07.
  **2026-10-28: ported onto both lines** as branches `phase9-ratings-items` and `phase9-ratings-stubs` in both repositories
  (PHASE9 *Port onto the main lines*), suites passing on both, deployed to the local environment delta (items line, Jellyfin
  12.2.0) for the user's review. Status: **built (not accepted)**. Waiting for the user's review, the user's MDBList key
  (open question 1), the remaining matrix (real Chrome, mobile, TV 720, the live chain) and the one Codex review. Not merged
  into either line; still 0.1.0.0.
- Phase 10 — per-media retention: accepted; the real-window run RW passed on 2026-09-27, merged
  with retention off at plugin `11f0a67` (web bundle `9d30aba7e9b3`); suites 12/12 on 2026-09-25.
  Retention stays off on real media until the user decides otherwise (see
  [`PHASE10.md`](PHASE10.md)).
- Phase 11 — notifications and the bell: planned, not scheduled (see [`PHASE11.md`](PHASE11.md)).
- Phase 12 — multiple held qualities: the first slice, **a best copy for TVs and computers and a 1080p copy for phones** (M30–M38,
  plan `reviews/phase12/PLAN-REFRESH.md`, design approved by the user 2026-10-29), is **accepted 2026-10-30** (user: "Phase 12
  accepted, run codex and merge"; the Codex review and the merge into main-stubs and main-items follow): M30, M31, M32–M34,
  M35 and M36 on both lines (`feat/phase12-items` on `main-items`, `feat/phase12` on `main-stubs`), with the user's later changes
  (no Get 1080p for Phones row, D103; Add of any release, D108; best-first list and phones at 1080p or below, D114; the phone mark
  as a small suffix, D133; the phone icon on every Plays Everywhere profile, D180; Any Quality listed last, D181); gate 2 run on
  charlie (computer, phone, TV 1280 and 1920, dark and light, Chromium and real Chrome). M37 waits for the movie Replace branch;
  M38's real-services run and the physical C1 and G2 checks stay with the user. The outline in [`PHASE12.md`](PHASE12.md) stays the backlog.
- Phase 13 — offline episode watches to Trakt: **accepted** 2026-10-31 (built 2026-10-28) on branches
  `phase13-trakt-items` (from `main-items`) and `phase13-trakt-stubs` (from `main-stubs`), plugin and web; refinement and
  build in [`PHASE13.md`](PHASE13.md). Owns outgoing episode recovery; Phase 7 Q16 keeps incoming history observations.
  The stock Trakt plugin stays the only Trakt writer: JellyfinMod schedules its export and reports its state (superseded by
  Phase 14, whose T6 removed this plumbing).
  Codex review-clean 2026-10-29 for the export; the account bar, the import, the per-title Activity and its direction mark
  followed (D125–D136, D153–D163, D182). Gate 2 passed 2026-10-31 on both lines (live list 103/103, matrix 134/134 in Chromium
  and Chrome); Codex reviewed the additions and re-reviewed their fixes, its last two P3s fixed (PHASE13). Accepted because
  the user's "finish everything" while away stood in for the gate 3 re-check (D184, workspace `reviews/overnight-2026-10-28/DECISIONS.md`); the merge follows.
- TM2 — TMDB search grid and browse pages (user, 2026-11-01, D204): **accepted** 2026-11-04 on both lines, branches
  `feat/tmdb-browse-items` (from `main-items`) and `feat/tmdb-browse` (from `main-stubs`) in both repositories; plan, tasks and
  checks in [`TMDB-BROWSE.md`](TMDB-BROWSE.md), the card in [`design/guides/search-card.md`](design/guides/search-card.md). One
  vertical grid of movies and shows, full matches with 100 or more votes first, then by votes (D253), a browse page for a TMDB title with one Add to Library. Gate 1
  approved (D232). Gate 2 ran 2026-11-02: 939 of 939 per line in Chromium and in Chrome, computer, phone, TV 1920 and 1280, dark and
  light, and the plugin's `Discover/Title` over real HTTP. The Seasons row got the other rows' arrows at the user's word (D252, `tm2.b4`),
  re-run on the rows it touches. Undo right after + no longer brings a title back (`tm2.u1`, `main-stubs` only: `main-items` has no such path). The Codex review's fixes are in (`tm2.u2`, plugin on both lines; `tm2.r1`, web on both lines), their re-review follows; not merged.
- Phase 14 — Trakt inside JellyfinMod: **accepted** (started 2026-10-31; carried onto Jellyfin 12.4 on 2026-12-01; merged to
  `master` in both repositories 2026-12-03 from `feat/native-trakt`). Gates 1-3 passed on charlie (user re-verify 2026-12-03: "ok");
  reviewed by Fable and by Codex GPT-6.1 Sol at medium effort (user's request), fixed by Opus (round 1), the round-1 fix delta
  re-reviewed once by Codex Sol medium and fixed again (round 2); **round 2 and the admin rows (T11) were not reviewed**. The user
  tests a real Trakt renewal after the merge. Borrowing of the stock plugin's sign-ins from the first start (D298), the stock app for
  new connections until JellyfinMod has its own (D299), per-person and admin notification rows. Outline and build log in
  [`PHASE14.md`](PHASE14.md). JellyfinMod becomes its own Trakt client (each person's own sign-in, scrobbling, marks, sync, import,
  collection) and the stock Trakt plugin is turned off (D186–D188). Owns everything Trakt from now on; it replaces Phase 13's
  plumbing (deleted in its slice T6) and keeps Phase 13's outcomes and Phase 7 Q16's indicator.
- **Planned new feature (user, 2026-10-12, to start after the current detail-page, picker and episode-list work): download the first episode and the next unwatched episode first, and import each episode as soon as it finishes.** For a season or series pack (or several torrents), the torrent client is told to download the files of the first episode and the person's next unwatched episode (per Jellyfin watch state, kept current as episodes are watched) with high priority, and the import (Phase 5) takes a finished file straight away instead of waiting for the whole torrent, so the person can start watching while the rest downloads. Owners to name when it is designed: Phase 4 (grab handoff, torrent file priority through the client) and Phase 5 (per-file import while a torrent is incomplete, its seed and hardlink rules), with Phase 6's queue states. Needs a design pass (client capabilities: Transmission file priority and sequential download; partial-pack import safety; what retention does with files still seeding); not started.
- Phase 1 follow-up, **built (not accepted) (user, 2026-10-12): the full season and episode list for a library-discovered series.**
  Phase 1 (accepted 2026-09-06) tracks every TMDB season and episode, aired or not, but only for a series added through TMDB;
  a series that reconciliation discovered in the library has no TMDB list (see [`PHASE10.md`](PHASE10.md), *Why episodes are
  unbound*), so the release picker's scope list and the series page show no seasons or episodes that are not on disk. This was
  not planned from the start. Phase 1 owns the behaviour (episode records, TMDB season and episode metadata, Refresh); the
  picker only reads it. Slice: the plugin reads the TMDB season and episode list for any series entry, kept per Phase 10's
  position-identity rules, and the picker shows every season and episode with downloaded, missing and unaired marked.
  Design: [`design/p1-full-episode-list.md`](design/p1-full-episode-list.md). Built 2026-10-12: plugin `next-release`
  `1016350..e355db3` (p1.fu1–4: new rows follow the series' monitoring, `episodes_listed` and `episodeListLoaded`, the
  smoke cases, one TMDB request for a series' seasons) and web p1.fu5–7 (the picker and the file-less series page load the
  list once per page visit). Plugin suites pass; not deployed, no live first look yet, no Codex review yet.
  **P1.FU9–10, built (not accepted) 2026-10-12** (user: any user loads the list; a series picker offers seasons only):
  plugin `feat/episode-list-on-open` `e355db3..bf2d471` (`POST /Entries/{id}/EpisodeList` for anyone who may read the
  entry, one shared load, Phase 1 smoke cases) and web `feat/episode-list-on-open` from `76400aac37` (opening a series or
  season page loads the list once per visit for every user; the series picker lists All Seasons and each season;
  full-episode-list.mjs). Mac suites pass; not deployed, no live first look yet, no Codex review yet.
- Release picker, the added row and the release page link (WR, design approved by the user 2026-10-12): **built (not
  accepted)**. The grabbed row keeps its two action slots (falling arrow, then a green tick; a red X that cancels during the
  hold and afterwards removes the torrent from the queue after a question, administrators only), shows its download from the
  queue (an amber bar and `42% · 12 min left`, stalled, Importing…, Failed; imported, it reads as in the library), and comes
  back when the picker reopens; the grab block has no Cancel. The indexer name links to the release's page on the tracker
  (plugin `detailsUrl` from Torznab `comments`, else an http `guid`, never one with a credential); Open Transmission sits
  in the title row. Owner: Phase 4 (picker, candidate contract) with Phase 5's queue as the progress source. Built on
  `next-release`: plugin `bf2d471..8d468e5` (Phase 4, 5, 6 and 7 Prowlarr suites pass in the Linux container) and web
  `8b0bafae08..9947e2337e`; described in [UX.md](UX.md) §9.1. Layout checked in Chromium and Chrome against local env
  bravo with intercepted picker answers (not E2E); not deployed, no live first look yet, no Codex review yet.
  **P1.FU11, built (not accepted) 2026-10-12: every season and episode on the native pages** (user-approved design,
  version 9 of the sheet; UX §3.1 and §7.2.1): web `feat/missing-seasons-episodes` from `8b0bafae08`. The series page shows
  a mod card for each plugin season with no Jellyfin season item, in season order among upstream's cards; the season page a
  mod row for each plugin episode with no Jellyfin episode, in episode order; a missing season opens the mod's season page
  (`#/details?entryId=…&season=N`). Every mark moves top-right, on disk shows nothing, the amber Not Downloaded is an
  administrator's button opening the picker in its scope (season, episode, movie, series) and an indicator for others, and
  Unaired is the clock with the short air date. Runner `missing-seasons-episodes.mjs`; `tv-shell.mjs` no longer requires a
  mark on a grid. Typecheck, lint and the production build pass; not deployed, no live first look yet, no Codex review yet.
  The downloading states (P4.FU1), the card hover Get a Release and the Shuffle change (P1.FU12) followed.
  **P4.FU1, built (not accepted) 2026-10-12: downloads on cards and rows** (the downloading part of the same approved sheet,
  version 9 with the card corrections; [UX.md](UX.md) §3.1 and §3.3): web `next-release` `fc404fdf44..4d018f3689` (code and
  runners; docs in the commit after). Every card (library grids, Home rows, search, Continue Watching and Next Up, season cards,
  the mod's file-less and missing-season cards) shows a title, season or episode on its way: a 0.24em amber bar at the poster's
  bottom with the watched part in the primary on top, the white arrow inside upstream's count pill or the amber arrow in the dark
  disc, the mean of a series' or season's episodes; every season-page and list row the bar along its bottom edge and the figure
  at its end (Queued, `42% · 12 min left`, stalled, Importing…, Failed; the arrows, the row bar and the row figure are superseded
  by P4.FU6's ring family, 2026-10-13). One queue read per page, every 5 s only while something
  on the page downloads; one component (`integration/downloadMarks.tsx`) draws them all, with the picker's added-row mapping
  and colours now shared. The in-flight ring and grabbed icon leave `FileStateMark`. Owner: Phase 4 follow-up, with Phase 5's
  queue as the source; no plugin change. Typecheck, lint and the production build pass; a static render of the built CSS was
  checked; not deployed, no live first look yet (runner `card-progress.mjs`, intercepted queue answers), no Codex review yet.
  The card hover Get a Release and the Shuffle change are P1.FU12 below. First look on 28096 (2026-10-12, Chromium,
  intercepted queue answers): `card-progress.mjs` 15/17 desktop and 32/34 mobile and TV against the deployed `f7c95ac4b5`;
  the failures were a file-less series' native card (fixed in `eb73bfdcae`) and the phone row figure (fixed in `67262ac880`),
  both waiting for a redeploy of the `af3b40f6ea`-or-later build.
  **P1.FU12, built (not accepted) 2026-10-12: Get a Release on cards and Shuffle only where it makes sense** (the last two
  parts of the same approved sheet, section 2 unchanged; [UX.md](UX.md) §5.7 and §1.1 exception 3): web `next-release` from
  `5558d99092`. Administrators get the cloud icon in a card's hover overlay after Favorite (movie, series, season, episode;
  series and seasons with pack search; only titles the plugin has an entry for), *Get Another Quality* on a movie or episode on
  disk, and the same item in the card's menu (overlay More, right-click, TV Menu key); it opens the picker in the card's scope.
  The header Shuffle stays only on shows whose genres are comedy, animation, reality, talk, game, documentary, kids or news;
  elsewhere it is hidden and offered in the More menu, which presses the hidden button. `moreMenuItem.ts` now holds several page
  items and card items. Runner `card-get-shuffle.mjs`. Typecheck, lint, stylelint and the production build pass; the runner
  passed 55/55 in Chromium on desktop, phone and TV against 28096 with the local build served in place of the instance's (not
  acceptance); not deployed, no live first look yet, no Codex review yet. Not verified: an ordinary user (no user with an empty
  password on 28096); the phone's card menu (upstream draws no More on the phone's grids and season cards).
  **P1.FU13, built (not accepted) 2026-10-12: the TMDB token is optional** (user 2026-10-12: "build it ... and update TMDb
  settings page with note - optional"). Owner: Phase 1 (discovery), with the settings copy from P7.S7. With no token saved,
  discovery, Add, Refresh and the episode-list load go through Jellyfin's own `TmdbClientManager` (bound by name to Jellyfin
  12.0.0's signatures; TMDbLib 3.0.0 compiled against, the host's copy used); a saved token still wins; 503 only with neither.
  Settings name the source ("Using Jellyfin's TMDb connection" / "Using your token"), the note reads "Leave empty to
  use Jellyfin's built-in TMDb connection." (the field label carries "(Optional)"), the setup's Discovery step is done without a token, and
  `Discovery/Test?source=jellyfin` is a read-only diagnostic ([API.md](API.md) *Discovery*). Limits: one search page, no TMDB
  status on failures (a missing title is 404), one request per season, the manager's hour cache. Plugin `next-release`
  `8d468e5..f5f5108`, web `521a391b1b..1079219ff0` (code and runner) and the docs commit after. Mac suites (Phase 0, 1, 2, 3,
  10, Q16) and Linux suites (Phase 3 protection, 4, 5, 6, 7 settings, Prowlarr, takeover) pass; typecheck, lint and the
  production build pass. Outside a host, the built plugin in a copy of Jellyfin 12's plugin load context against the host
  assemblies of local env alpha read Breaking Bad, Peaky Blinders (60 episodes), 1923, The Simpsons (39 seasons, 888 episodes)
  and The Matrix from real TMDB. Not deployed; live check `tmdb-via-jellyfin.mjs` on 28096 pending; no Codex review yet.
  **P1.FU14, built (not accepted) 2026-10-12: missing seasons and episodes look like ones that exist** (user 2026-10-12:
  "For TMDb import - I see no covers, those must be imported too with all descriptions and related information - exact like
  when episode exists"; [UX.md](UX.md) §7.2.1, [API.md](API.md) *Season overviews and episode ratings*). Owner: Phase 1
  (episode records and TMDB metadata), the P1.FU11 cards and rows only draw it. Finding: the plugin already stored and
  returned every episode's still, overview, runtime and air date and every season's poster (all 112 missing episodes of
  The Wheel of Time, 1923 and Peaky Blinders on 28096 had them, by either TMDB source); the web drew none of it. Built: the
  season card shows TMDB's season poster (w342), each missing episode row its still (w300, w500 on the TV), "N. Title",
  the meta line in upstream's items (air date, runtime as upstream formats it, TMDB's rating with upstream's star) and the
  overview; the mod's season page the season's overview and first air year. Lazy images that fall back to the dashed
  placeholder when absent or failing. The plugin now keeps each season's overview and TMDB's episode ratings in the series'
  metadata (no column, no migration); a series loaded before has none, and opening it loads its list once more (the P1.FU9
  load); the administrator's Refresh does the same. Not built: cast, guest stars and crew for a missing episode (needs a
  column or table and a page to show them). Plugin `next-release` `f5f5108..410b380`, web `next-release` `6a6d71562b` (code) and
  `7402853b1c` (runner), and the docs commit after. Mac suites (Phase 0, 1, 2, 3, 10) and Linux suites (Phase 1, 4, 5, 6) pass; typecheck,
  lint, stylelint and the production build pass. Not deployed; live check `missing-seasons-episodes.mjs` on 28096 pending;
  no Codex review yet.
  **P1.FU15, built (not accepted) 2026-10-12: cast, guest stars and crew for a missing episode, on its own page** (user
  2026-10-12: "yes, go ahead and implement this part too. it should be identical to what downloaded have."; [UX.md](UX.md)
  §7.2.1, [API.md](API.md) *Cast, guest stars and crew*). Owner: Phase 1 (episode records and TMDB metadata); the P1.FU11 rows
  open the page. Plugin: each episode keeps TMDB's guest stars and crew as Jellyfin 12.0's TMDB episode provider keeps them
  (15 guest stars by order; directors, writers by writer, screenplay or novel, producers, 15 at most) in the new nullable
  `Episodes.CreditsJson` column (migration `20261012095715_EpisodeCredits`, forward-only, one added column, no table rebuild;
  it applied cleanly to a copy of 28096's database at `SeasonPacks`), returned as `credits` on every episode (null: not loaded;
  empty lists: none); the series keeps its regular cast (TMDB's series `credits`, 15 at most) as `cast` in its metadata, read by
  appending `credits` to the details request it already makes, or through Jellyfin's TMDb connection. A series loaded before
  has no `cast` and loads its list once more on opening (the P1.FU14 pattern). Web: the missing episode's row (mod and native
  season pages) opens `#/details?entryId=…&season=N&episode=M` (on the TV the row is now a stop, Right reaches its icon); the
  page is upstream's episode layout with the plugin's data, person cards without links. Differences from a downloaded
  episode's page: no file actions or media info; the regulars are the series' current ones, not the episode's own cast; names
  link nowhere. Plugin `next-release` `410b380..4f92ecb` (code, migration and suites), web `next-release` `13c08e411a` (code) and
  `7e7f59fd9f` (runner), and the docs commit after. Mac suites (Phase 0, 1 with the old-schema upgrade and the credits checks)
  and all 14 suites (Mac and Linux, Phase 10 after writing its old-schema episode as that schema had it) pass; typecheck, lint, stylelint and the production build pass; the runner passed in
  Chromium (456 checks) and Chrome on desktop, phone and TV against local environment alpha with both builds; the Jellyfin
  TMDb path was read against real TMDB outside a host. Not deployed to a Pi instance; no ordinary-user run (no user with an
  empty password); no Codex review yet.
  **P4.FU5, built (not accepted) 2026-10-12: each pack episode shows its own download** (user 2026-10-12: "Is there way to
  show per episode progress if the whole season or all seasons are downloading?"; the web part of the next-up priority design,
  [design/next-up-priority-download.md](design/next-up-priority-download.md) §7; [UX.md](UX.md) §3.3, [API.md](API.md) *Queue*).
  Owner: Phase 4 follow-up, with Phase 5's queue (P5.FU3) as the source. An episode's row, card and detail line take its own
  file of a pack from `pack.episodes` (its percent and bar, *Queued* before it starts, *Importing…* once its file is finished or
  being imported, *Failed · reason* for its own import, its time left as its remaining bytes at the pack's rate); season and
  series cards keep one bar for the pack; the approved row format is unchanged, so no mockup. Plugin: `sizeBytes` on each pack
  episode (the file's length) and the fix that `DownloadOrderService` sends `queue-move-top` only when a queued single-episode
  torrent is not already first (it asked on every 15 s tick; `queuePosition` is now read). Plugin `feat/pack-episode-progress`
  from `1f716df` (`db24c49` the queue-move-top fix, `618efb7` `sizeBytes`), web `feat/pack-episode-progress` from `9d50a4a81c` (`4e4eece7cb` code, `2b260b64f9` runner,
  and the docs commit). All 13 plugin suites pass on the merged tree with both commits (Mac: Phase 0 and 1 smoke, 2, 3, 10, Q16 Trakt; Linux container: Phase 3 protection, 4, 5, 6, 7 settings, Prowlarr, takeover), the first run of `1f716df`'s two merged lines together. Typecheck, eslint, stylelint and the production build pass; `card-progress.mjs` (a pack
  with episodes at different progress, intercepted queue answers, not a live download) passed 66/66 with 3 not verified (no
  file-less entry) in Chromium and Chrome on desktop, phone and TV 1080 against local environment bravo with both builds. Not
  deployed to a Pi instance; no live first look yet; no Codex review yet. Open for the user: a pack episode's own long
  *Failed · reason* figure (P4.FU1's failed row, now reached by pack episodes) squeezes the row's text to a narrow column on
  the TV.
  **P1.FU16, built (not accepted) 2026-10-12: missing seasons, episodes and Get a Release without waiting** (user, testing
  28096: "the rest must be immediately"). Owner: Phase 1 (the P1.FU11 cards and rows, the header icon). Cause: the native
  page read its entry only after its own item read, in two sequential plugin requests (lookup, then detail), then Jellyfin's
  seasons or episodes, and kept it per page item, so a season page never reused its series' entry and every revisit waited
  for the item read; a first list load also refetched the entry after the POST that answers it. Fix (web only): the route
  starts the entry reads at once and the native children as soon as the item type is known; the entry is kept by entry id
  (shared by the series, its seasons and the mod's season and episode pages, refreshed in the background); a known item is not
  waited for (a 404 still takes the page over); the list load's answer is drawn directly. Web `fix/instant-missing-children`
  from `0f174f8f17`. Measured (Chromium, medians of three fresh contexts, ms after navigation, local build over 28096's data):
  season page after its series 252–290 → 149–151 (rows) and 208–258 → 34–37 (icon), series cards 349 → 260, the mod's season
  page 74 → 41, revisits 83–114 → 29–35; a first TMDB load draws its cards when the POST ends (alpha 2473 → 1177). Left: a
  series' first visit still waits for the plugin's own lookup and detail (on the Pi up to about 130 + 260 ms server time for a
  series with files, Peep Show). `missing-seasons-episodes.mjs` passed on alpha (456 checks, desktop, phone, TV; ordinary user
  nata 293). Not deployed to a Pi instance; no real-Chrome pass; no Codex review yet. Items 2 and 3 of the same report (the
  Not Downloaded mark on a watched season with no files, and its glyph) wait for the user's choice on
  [`design/not-downloaded-mark.html`](design/not-downloaded-mark.html).
  **P1.FU17, built (not accepted) 2026-10-12: the Not Downloaded mark's cloud glyph, on watched seasons with no file, and
  downloads on upstream's season cards** (user 2026-10-12: "A, option 1" on
  [`design/not-downloaded-mark.html`](design/not-downloaded-mark.html); then, testing 28096: "I expect if you see downloading
  and drill down you see what and where it downloads"; [UX.md](UX.md) §3.1, §3.3, §7.2.1). Owner: Phase 1 (the marks, P1.FU11);
  the download part is P4.FU1's `downloadMarks`. Web only, the plugin API is unchanged. (1) The glyph: a download arrow out of a
  small cloud, everywhere `FileStateMark` draws Not Downloaded (cards, rows, the mod's pages); colours, disc, sizes, focus ring
  and tooltips unchanged; the header's Get a Release keeps its icon. (2) The rule: a season or episode with no file shows Not
  Downloaded whatever its watched state. Upstream's own season cards (Jellyfin season items; Delhi Crime's Seasons 1 and 2 are
  empty folders that Jellyfin reports as played) now carry the mark: Not Downloaded when none of the season's episodes in the
  entry's list is on disk, Unaired when all are unaired with a date, nothing when one is on disk or the entry lists none of the
  season; administrators get the picker on that season, ordinary users an indicator; drawn from the cached entry (P1.FU16), no
  new waits. (3) Option 1: on a card the mark sits just left of the tick or count (`CardMarkSlot`, shared with the library
  grid's native cards); on a native list row it comes before upstream's played check. (4) Downloads: a native season or episode
  was placed by its own series item, which is not always the entry's: with the library's automatic series grouping one show in
  two folders has two series items (1923 on 28096: the read-only folder holds the seasons, the download folder is the entry's
  item), so its season cards showed no download while the series card did. Each placed series now finds its entry once through
  `GET /Entries?jellyfinItemId=`; the season cards draw the bar and the arrow (in the count pill for a season with files, else
  the disc, which hides Not Downloaded). Web `feat/cloud-mark` from `068ce9cca4`: `936d5e8f2f` (code), the runner commit and
  this docs commit. Checks: typecheck, eslint, stylelint and the production build (with `JELLYFINMOD_PATCH_BASE=843ccd8f52`)
  pass; `missing-seasons-episodes.mjs`, extended (upstream season cards by the new rule, the mark beside the tick, a redrawn card,
  the picker and the TV hop from an upstream card, the glyph, and season downloads from an intercepted queue answer: a season
  pack on an empty season under another series item and one episode of a season with files), passed in Chromium (desktop 336,
  phone and TV 1080 682 checks, 0 failed) and real Chrome (desktop, phone, TV 1080: 1018 checks, 0 failed) on local environment
  alpha, as oleksii and the ordinary user nata, with plugin `next-release` `618efb7` and a fixture (an empty `Season 02` folder
  for Peep Show in a second Shows folder, automatic series grouping on, the 1923 shape), all removed afterwards. Not run: a
  live download (the queue answer was intercepted), the TV at 1280×720, a physical TV, a Pi instance (not deployed), the
  library list view's mark-before-check order (no file-less native title in alpha's list), the Unaired clock on an upstream season card (no such season in the data), Codex review.
  **P1.FU18, built (not accepted) 2026-10-13: a missing episode's person cards show the person icon at once and fade
  their portraits in** (user, testing 28096 on 1923 S1 E1: "Cast / Crew / Guests have no pictures ... They showed up with a
  quiet delay. I did not expect that."). Owner: Phase 1 (the P1.FU15 page). Cause: not a late start. The portrait requests
  already leave with the entry data (about 15 ms after it); the wait is TMDB's image server, which answers Sydney from Los
  Angeles: a cold connection costs about 0.35 to 0.55 s before the first image can be asked for, and in a profile that does
  not yet know the server speaks HTTP/2 the browser holds the low-priority portraits back until the still has loaded. Until
  then each card showed an empty image box, and the portraits popped in. Fix (web only): each person card shows upstream's
  person icon on its default background until its portrait has loaded, then the portrait fades in over it with upstream's
  image fade and its Faster Animations setting (no fade under reduced motion; a failed portrait leaves the icon); the
  entry route opens the connection to `image.tmdb.org` while it reads the entry (a `preconnect` hint; Chrome honours it in a
  normal profile, not in an incognito one, and Playwright's own Chromium ignores it). Measured on 28096 with the build served
  in place of the deployed bundle (read-only), ms after navigation, Google Chrome with a fresh normal profile, from Home:
  cards 365–390 (one run 876, its entry read took 800 ms); the last portrait in view loaded at 1654–1738 before and
  1294–1389 after (that one run 1777); every portrait request was on the wire by 434–1105 after and 977–1454 before. From the season page (warm connection, the entry already known): cards 32–42, portraits requested
  at 42–52 and loaded by 325–541, the same before and after. The plugin's `GET Entries/{id}` is about 265–300 ms for 1923
  and Peep Show alike (not 870 ms; independent of the episodes' credits), so it was left alone. On local environment alpha
  the entry read takes about 35 ms, too short for the hint to help: the last portrait loads at 1295–1366 ms before and
  1306–1333 after. The fade is upstream's: 0.1 s with Faster Animations on (upstream's default), 0.5 s with it off. Web
  `fix/portraits-load` from `068ce9cca4` (`2c2807f3dc`). Typecheck, eslint, stylelint and the production build pass;
  `missing-seasons-episodes.mjs` passed 888/888 in Chromium on desktop, phone and TV 1080 (administrator and ordinary user
  nata) against alpha with plugin `next-release` `618efb7`; a read-only check on alpha found every loaded portrait at
  opacity 1 over the person icon on all three layouts, with upstream's `fadein` and none under reduced motion. Not deployed
  to a Pi instance; no real-Chrome runner pass; no Codex review yet.
  **P4.FU6, built (not accepted) 2026-10-13: the download state ring family on every card, row and line** (user-approved
  design, version 3 of the artifact and its defaults, [`design/download-state-ring-family.html`](design/download-state-ring-family.html)
  and [`.md`](design/download-state-ring-family.md); user 2026-10-13: "ring only, arrow, time left: meta line + tooltip ...
  Redo all cards and details and rows with new approved design ... remove arrow from the design but have two icons if the
  download in progress"; [UX.md](UX.md) §3.1, §3.3, §9.1). Owner: Phase 4 follow-up (P4.FU1's `downloadMarks`), with Phase 5's
  queue as the source; web only, no plugin change. One painter, `DownloadStateMark` (`paintDownloadMark`,
  `downloadStateMark.scss`): a disc, an amber arc at the percent, a glyph per state (arrow bobbing, clock, importing spinner
  with a turning arc, pause with the arc at 55 %, red bang). Cards: a 1.6em dark disc, the first of upstream's indicators, so
  left of the plain count pill or tick (two icons; P4.FU1's white arrow in the pill is gone), the two-layer bar kept, the
  figure in the tooltip (`Downloading · 42% · 12 min left · 3 MB/s`). Rows: ring only (the bar and the figure at a row's end
  are gone), the 2.5em transparent disc first in the end slot, the figure on the meta line after the date (`42% · 12 min
  left`, `1 h 05 min left`, `42% · stalled`, `queued`, `importing…`, `Failed · reason` cut with an ellipsis), or the row's last
  text line where upstream hides its meta line (the phone); a failure takes the Not Downloaded button as a red bang
  (`… — search again`, it opens the picker; never both), a row without one gets the red bang disc. The detail line reads
  `In the download queue · 42% · 12 min left · View queue` after the disc; the Queue page shows the disc in place of the state
  word (the progress bar kept); the release picker's added row puts the disc in the Add slot (the X and the marks line figure
  kept, the bar gone). Pack episodes keep their own figure (P4.FU5). Gaps against the artifact: no `queued · 2 ahead` (the queue
  answer has no position in the client's queue: the plugin reads Transmission's `queuePosition` only for its own torrents, and
  counting the waiting torrents ahead would need a read of every torrent in the client, so not added as a small change); the
  rate is the queue page's `formatRate` (`3 MB/s`, whole megabytes, not `3.1 MB/s`); the picker's added row keeps its figure on
  the marks line (its meta line) where the artifact's row shows none. Web `feat/download-state-ring` from `dd1a02c373`:
  `fb4b674fe2` (code), `439a4903a5` (runners) and the docs commit. Typecheck, eslint (feature folder), stylelint, the patch
  surface check (22 upstream files, against `master`) and the production build pass. `card-progress.mjs`, rewritten for the
  family (intercepted queue, release search and grab answers, not a live download), passed 115/115 in Chromium and 115/115 in
  real Chrome on desktop, phone and TV 1080; `missing-seasons-episodes.mjs` (season card downloads now read the disc beside
  the plain pill) passed 336 (desktop) and 681 (phone and TV 1080) in each of Chromium and Chrome, as oleksii and the ordinary
  user nata; both against local environment alpha (lease 10:39–11:09 Sydney) with plugin `next-release` `618efb7` and this
  build, alpha reset to its baseline afterwards. Not run: a live download, the TV at 1280×720, a physical TV, a Pi instance
  (not deployed), the Unaired clock beside a download, the light scheme on cards (dark discs on posters, unchanged), Codex
  review.
  **P1.FU19, built (not accepted) 2026-10-13: Get a Release in place of Play on a card with nothing on disk, every mark an
  indicator, row marks at upstream's button size, a missing episode's page shows its download** (user, testing Ted Lasso's
  Seasons row on 28096: "We don't need Play. Instead of Play there should be the Cloud to download the season. As for the
  clickable state icon, let's remove it for now."; then "I don't think we need highlight / hover over non clickable icon",
  "Why it has this icon when download is going in progress on episode page?" and "make the episode [state icon] the same size
  as info and fav and heart icons"; [UX.md](UX.md) §3.1, §3.3, §5.7, §7.2.1). Owner: Phase 1 (the P1.FU11/P1.FU17 marks and
  the P1.FU12 card Get a Release), with P4.FU6's discs for the hover and size parts; web only, no plugin change. (1) A card with
  nothing on disk (upstream's season cards with no episode on disk by P1.FU17's rule, a download in progress included, and a
  library entry's native card with nothing on disk) is marked `data-jfmod-nofile`: upstream's centre Play (and the phone's
  overlay Play) is hidden for everyone, and an administrator's Get a Release takes the centre in Play's own classes, with no
  second cloud in the bottom row; the mod's own file-less and missing-season cards get the same centre icon on the desktop
  hover (`CardHoverGet`); ordinary users get neither; a season with a file keeps Play. (2) Every mark is an indicator (no
  button, no focus stop or TV hop, no pointer, no "search again" on a failed row), behind `MARK_CLICKABLE = false` in
  `constants/fileState.ts`, the button code kept. (3) No hover look on anything that is not a control: the marks and discs get
  the default pointer, and the release picker's added-row Add slot (holding the disc) no longer grows or takes the veil; the X
  keeps its hover. (4) A row's Not Downloaded, Unaired clock, failed bang and (on list rows) download disc take the box and
  glyph of upstream's round row buttons: 2.7816em and 1.6696em (41.4/24.8px desktop, 40.1/24.0px phone, 55.6/33.4px TV;
  before 37.2/20.8, 36.0/20.2 and 50/28px); the detail line, the Queue page and the picker keep 2.5em; cards keep 1.6em. (5)
  The mod's page for a missing episode: the still carries the episode's ids, so `downloadMarks` draws its download (the disc
  takes the corner from Not Downloaded, a failure included) and the page shows `QueueStatusLine` at the end of upstream's
  content section, as a downloaded episode's page does (both superseded by P1.FU20's download block and plain still). Web `feat/hover-cloud` from `next-release` `d17d1457e9` (code, runners
  and docs commits). Checks: typecheck, eslint (feature folder: no errors), stylelint and the production build pass.
  `missing-seasons-episodes.mjs` (the hover centre, Tab order, the picker from the centre icon on upstream's and the mod's
  cards, the inert marks, the row size, the TV's absent stops, the episode page's download from an intercepted queue answer)
  passed 1049 checks in real Chrome (0 failed, 24 not verified: lazy posters below the fold) and in Chromium 1049 with one
  phone failure that was the runner reading upstream's hidden copy of the still (fixed, the phone re-run 339/0); as oleksii and
  the ordinary user nata, desktop, phone and TV 1080. `card-progress.mjs` (failed rows as indicators, the row disc's size
  against the row's heart, no hover look on card, row and failure discs and on the picker's Add slot, the X's veil kept)
  passed 119/119 in Chromium and in Chrome on the three layouts. Both against local environment alpha (lease 14:22–14:52
  Sydney) with plugin `next-release` `618efb7`, this build and a fixture (an empty `Peep Show (2003)/Season 02` folder in a
  second Shows folder, automatic series grouping on), alpha reset to its baseline afterwards. `card-get-shuffle.mjs` (Play
  kept on a card with a file) ran in Chromium against 18096 with this build served in place (read-only, lease 14:45–14:49):
  74 passed, 3 failed, 2 not verified; the three failures are the season and series card clouds, absent because 18096's
  plugin has no `acquisition.packs` (not a P1.FU19 behaviour). Not run: a live download (queue answers intercepted), the TV at
  1280×720, a physical TV, a Pi instance deployment, a file-less movie's search card (alpha has none), `card-get-shuffle.mjs`
  in Chrome, Codex review.
  **P1.FU20, built (not accepted) 2026-10-13: a missing episode's page shows its download in a block** (user-approved design,
  version 2 of the artifact, [`design/missing-episode-page-download-block.html`](design/missing-episode-page-download-block.html)
  and [`.md`](design/missing-episode-page-download-block.md); user 2026-10-13: "Looks good besides I see no sense in download
  cloud over the episode card in episode page, too much information"; [UX.md](UX.md) §7.2.1 and §3.3, [API.md](API.md)
  *Queue*). Owner: Phase 1 (the P1.FU15 page), with P4.FU6's ring family and Phase 5's queue as the source. Where a downloaded
  episode's page has its Video / Audio / Subtitle selectors, one panel (`DownloadBlock`): the ring at a new `page` size (4em,
  3.2em on the phone, the percent inside while it downloads or stalls), the state and its figures (`Downloading 42% · 14 min
  left · 3.1 MB/s · 1.9 of 4.6 GB`, a pack episode's own file), the release name, the picker's marks from the queue row's
  `parsed`, the size and the indexer's name, Open in the client for administrators (not on the TV), a pack's line (`Season 2
  pack · this episode is file 2 of 6`) with one dot per pack episode, a 0.28em bar, and View Queue, Cancel Download (the
  picker's torrent-only removal, administrators), Search Again (failed) and Get a Release (not downloaded) for administrators
  who may search; stalled, queued, importing, failed, not downloaded and unaired (`airs … · in 7 months`) as drawn. The still
  carries no mark or disc any more (P1.FU19's disc and the Not Downloaded and Unaired marks on it are gone; cards and rows keep
  theirs), and P1.FU19's detail line on this page is replaced by the block. When the queue's row finishes, the page reads its
  entry again and opens Jellyfin's own episode page (its selectors and Play). The misc line gains the series' certification (US,
  else the first) and the page its genres line, from the stored TMDB metadata (no plugin change). Plugin: each queue row carries
  the grab's stored `parsed` release and `indexerName` (additive). Not built (not cheap): the indexer's release page link (the
  grab keeps no `detailsUrl`; a column and migration), so the name is plain text. Gaps against the artifact: no `2 ahead in
  Transmission` (no client queue position, as P4.FU6), queued reads `waiting to start`; stalled reads `no progress for 20 min`
  (the queue does not know the seeders); Open Transmission is hidden on the TV, as in the picker; the page has no More button
  (P1.FU15); Cancel Download is upstream's grey raised button, not the drawn pill. Plugin `feat/queue-parsed-marks` from
  `618efb7` (`b52a64a`): Phase 4 and 5 (Linux container), Phase 0 and 1 smoke (Mac) pass, with new Phase 5 checks of `parsed`
  and `indexerName` on a movie row and a pack row. Web `feat/download-block` from `01b85914a7`: `36b64b840c` (code),
  `5be9df694b` (runner) and the docs commit. Typecheck, eslint (feature folder: no errors), stylelint and the production build
  pass. `missing-seasons-episodes.mjs`, extended with every state of the block from intercepted queue and entry answers (not a
  live download), passed 1170/1170 in Chromium on desktop, phone and TV 1080 as oleksii and the ordinary user nata;
  `card-progress.mjs` (the painter's new size touches every disc) 119/119 in Chromium; the same 1170/1170 and 119/119 in real Chrome. Both against local
  environment alpha (lease 15:16–16:10 Sydney) with plugin `b52a64a` and this build, alpha reset to its baseline afterwards.
  Not run: a live download and import, the TV at 1280×720, a physical TV, a Pi instance deployment, Codex review.
  **P4.FU7, built (not accepted) 2026-10-13: the card disc is the top bar's glass, with a white glyph** (user-approved design,
  version 11 of the artifact and [`design/download-state-ring-family.md`](design/download-state-ring-family.md) *Revision 3*;
  user 2026-10-13: "switch from yellow to white card glyph, and use top bar's exact recipe"; [UX.md](UX.md) §3.1, §3.3). Owner:
  Phase 4 follow-up (P4.FU6's ring family); web only, style only, no plugin change. The 1.6em card disc, and the card's Not
  Downloaded and Unaired marks (so every mark on a poster looks alike), take the scrolled top bar's recipe from `homeChrome.scss`
  value for value under the same `@supports` gate: the theme's bar colour (`--jf-palette-AppBar-defaultBg`; MUI's own
  `--AppBar-background` exists only on the bar) at 12 % over `blur(12px) saturate(180%) contrast(0.7) brightness(0.85)`, the
  light scheme 20 % with `saturate(170%)` and `brightness(1.1)`, Apple TV's lightened colour at 30 % with `brightness(1.15)`;
  the glyph and the arc take the bar's text colour (white, the light schemes' dark text, a failure red); the solid black 66 %
  disc with the white glyph stays on the TV layout and without `backdrop-filter` or `color-mix()`. Rows, bars, the picker, the
  Queue page, the detail line and the episode-page block stay amber and unchanged. Web `feat/glass-disc` from `303f6722d5`:
  `30a52fa29f` (style, new `_cardGlass.scss` shared by the two stylesheets), the runner commit and the docs commit.
  Typecheck, stylelint and the production build pass; the built CSS carries the `-webkit-` forms. `card-progress.mjs` (the card
  disc asserts: white glyph and arc, the glass on the computer and the phone, solid on the TV) passed 122/122 in Chromium and
  122/122 in real Chrome on desktop, phone and TV 1080, against local environment charlie (lease 17:03–17:42 Sydney) with plugin
  `b52a64a` and this build, charlie reset to its baseline afterwards. Computed on the page in both browsers: `backdrop-filter:
  blur(12px) saturate(1.8) contrast(0.7) brightness(0.85)` over `color-mix(#202020 12%)`, a white glyph, arc and 30 % track on
  the dark theme; the light theme 20 % `saturate(1.7) brightness(1.1)` with a black glyph, 25 % track, failed `#c62828`; Apple
  TV 30 % `brightness(1.15)` with `rgba(0, 0, 0, 0.87)`; the TV layout `backdrop-filter: none` over black 66 % with the white
  glyph in every theme.
  Not run: the GPU cost of a blur per disc on a real phone or a TV, a physical TV, a Pi instance deployment, Codex review.
  **P4.FU8, built (not accepted) 2026-10-15: the icon colour replaces amber in the whole download design** (user 2026-10-15:
  "replace yellow in this design to the color of icons, light for dark theme and dark for light. Keeping it simple."; design:
  ring family artifact v12 and the episode page v3, [`design/download-state-ring-family.md`](design/download-state-ring-family.md)
  *Revision 4*; [UX.md](UX.md) §3.3). Owner: Phase 4 follow-up (P4.FU6's ring family) with P1.FU20's block; web only, style
  only, no plugin change. **Supersedes every "amber" in P4.FU1, P4.FU5, P4.FU6, P4.FU7, P1.FU11, P1.FU17, P1.FU20, P1.FU22 and
  the picker's added row above and in UX.md.** A card's disc is white (the light schemes' dark text); the card's bar the same
  at 85 %; a row's disc and a not-downloaded row mark the colour of upstream's round row icons beside them; the meta line's
  figures, the picker's added-row figure and the detail line are the line's ordinary secondary text; the episode-page block's
  ring, `42 %`, bar and pack dots (not the green imported ones) the page's text colour; stalled is the same colour at 55 %
  opacity; the card disc's hover is scale 1.08 only (the clickable card mark, off since P1.FU19); failed red unchanged; the
  amber tokens (`--jfmod-dl-stalled`, `--jfmod-dl-text`, `--jfmod-dl-text-stalled`, `--jfmod-dlblock-amber`) are gone. A row's
  Not Downloaded keeps P1.FU22's upstream round-icon hover (primary glyph over its veil), which the design's "scale only"
  hover does not mention. Accepted trade, recorded by the design session: a downloading row no longer stands out by colour alone.
  Web `style/download-icon-colour` from `2173444a36`: `24678a4a97` (style), the runner commit and the docs commit. Typecheck, stylelint, eslint and the production build pass;
  `card-progress.mjs` (amber asserts replaced by the upstream neighbours' computed colours, a light-scheme card check added) passed
  104/104 with 6 not verified (a missing season with a pack: the local series has none) in Chromium and in real Chrome on desktop, phone and
  TV 1080, against local environment bravo (lease 18:00-18:27 Sydney; reset to its baseline and stopped afterwards) with this build served
  in place of its web. `missing-seasons-episodes.mjs` (the download block's ring, figure, arc and bar equal the block's text colour)
  passed 507/507 in Chromium and in real Chrome on desktop, phone and TV 1080 against 28096 READ-ONLY (Peep Show's entry, this build
  served by route interception, queue answers intercepted; no deploy, restart or setting). Upstream's round row icons read live on 28096:
  `rgba(255, 255, 255, 0.7)` dark, `rgba(0, 0, 0, 0.87)` light, equal to the row text and the meta line's text, as inherited. Not run:
  a live download, a physical TV, a deployment, Codex review (the user decides when).
  **P4.FU9, built (not accepted) 2026-10-15: quality profile presets, 4K with fallback as the default, and the simple
  profile dialog** (user 2026-10-15: "Can you predefine 4K, 2K, 1080p and other quality profiles? And set up by default 4K
  downloaded with fallback to lower quality profiles?"; then, on the redesign: "Love new design. Go ahead and implement it.";
  [API.md](API.md) *Quality vocabulary and presets*, [UX.md](UX.md) §12 *Quality Profiles in the settings area*). Owner:
  Phase 4 (profiles and scoring). **Default (user's words above): the 4K preset, falling back to 2K, 1080p and 720p.**
  Plugin: six presets as data (`Assets/quality-presets.json`: 4K, 2K, 1080p, 720p, Any Quality, SD, each with a one-line
  description; Balanced or Small size caps per the design's tiers, no minimum size, minimum seeders 2, upgrades off with the
  first quality as cutoff); a fresh install (no profile, acquisition settings never saved) gets them at start with 4K as
  its default, any other install is untouched; `GET/POST Settings/QualityProfiles/Presets` lists them and adds only the
  missing ones by stable id (a name another profile has is skipped); profiles gain `presetId`; 1440p joins the vocabulary
  (Blu-ray, WEB-DL, WEBRip) and the parser. Fallback needs no new mechanism: a profile is ordered best first and its rank
  (100 points a step) outweighs every other score part, so the picker and automation take the best allowed release on offer
  and the next one down when it is missing or rejected (proved through the hosted API with a Torznab stand-in: 4K chosen
  when present, 2K or 1080p when the 4K copies are absent or too large, 720p when only 720p is acceptable). No migration.
  Web: the Quality Profiles section and dialog of the approved redesign (simple form, Advanced matrix and order, live rules,
  row summaries, Predefined chip, Add Predefined Profiles while one is missing); one difference from the mock: a size choice
  sets only a maximum, since a profile-wide minimum would refuse the smaller copies it falls back to. Plugin
  `feat/quality-presets` from `next-release` `b52a64a`; web `feat/quality-presets` rebased onto `jellyfin-web-prowlarrfirst`
  (P7.FU1 and P6.FU1 below it). All 13 plugin suites pass (Phase 4 in the Linux container with the new preset scenarios);
  `quality-profiles.mjs` passes on local environment echo in Chromium (desktop, phone, a TV smoke) and real Chrome (desktop,
  phone). Not run: the Pi, the Dashboard page's own profile editor (unchanged), `s11-fresh.mjs` (Pi image rig; it still
  drives the old dialog and expects an empty profile step, so it needs updating), Codex review.
  **P4.FU9 follow-up, built (not accepted) 2026-12-05, gate 1 (`fix/settings-design-checks`):** the dialog's segmented
  buttons take the φ gaps (0.618em apart, 0.382em between wrapped rows and above the line under them; they touched at
  0.3em), and on the TV the remote reaches and opens Advanced and Change the order tried (each summary a D-pad stop; Up and
  Down stay inside a dialog's scrolling content before its actions, `shell/dpadModals.ts`, UX §13 rule 9). Guide:
  [quality-profiles.md](design/guides/quality-profiles.md). Gate 1 approved by the user 2026-12-05 with the summaries' TV
  ring. Gate 2 on local environment charlie: `settings-design.mjs` 835/835 on Chromium and on real Chrome,
  `quality-profiles.mjs` 124/124 on both. A keyboard walk of every settings and wizard dialog on the TV: all controls reached except some
  of the profile dialog's segmented buttons and matrix cells, which Right skips on master too (fewer reached there); a follow-up.
  Fixed the same day: Left and Right stay on the focused control's row while it has a control that way (`shell/dpadModals.ts`,
  UX §13 rule 9). focusManager counted a control on another row that spans the source sideways (the Predefined picker, the
  Advanced summary) as no distance away, and took the dialog's whole content as the row of a segmented button, so that control
  won. The walk now reaches every control of the profile dialog (77 of 77), and Right and Left step through every segmented row
  and matrix row in order; at a row's end they move as before.
  `tv-shell.mjs` grid menus' remote Back fails intermittently on master and on this build alike (design menus, not MUI pop-ups).
  Not run: a physical TV, Codex review.
  **P4.FU10, built (not accepted) 2026-10-17: a grab is queued from the moment it is made, on every page and device** (user,
  testing 28096 after adding a season pack and opening the season: its rows showed Not Downloaded; "it is better to show queued
  state than a wrong one"; [UX.md](UX.md) §3.3 and §9.1, [API.md](API.md) *Queue*). Owner: Phase 4 follow-up (P4.FU6's
  `downloadMarks`), with Phase 5's queue as the source. Causes, measured live on local environment bravo against the
  unchanged `next-release` builds (web `8a2599fb4c`, plugin `2d7a79f`) with `queued-state.mjs`: a grab is held 5 s before it is
  sent and the queue listed it only once the client accepted it, so a page opened, reloaded or opened on another device during
  the hold read no row and drew Not Downloaded, and with nothing on its way nothing read the queue again (no poll at all) until
  the next navigation: E03–E06 stayed Not Downloaded for the whole hold and after it on a reloaded page and a second browser;
  even the tab that grabbed (with `8a2599fb4c`'s event) showed the cloud from Add until the first 5 s poll after the client
  had it (10.4 s, never queued); another version of an episode or the movie showed nothing. After the queue fix, three
  smaller gaps: native placeholder rows waited for a Jellyfin lookup (about 25 ms locally, longer on the Pi) with the cloud
  showing; a page's first draw used a cached queue answer from before the grab; a finished import showed Not Downloaded until
  the page drew the new item (38 s on bravo). Plugin (additive, no migration): `GET /Queue` lists a grab the client has not
  accepted yet (held, being sent, unconfirmed) as a `queued` row with the grab's id, `importState` `held` or `submitting` and a
  pack's claimed episodes; held grabs are read before the imports, so the accept never leaves a read with neither. Web: the
  marks read those rows; a page's Not Downloaded waits hidden until its own queue read is drawn (at most 1.5 s); new cards,
  rows and marks are drawn on before they are painted; placeholder rows and upstream season cards carry their entry and
  episode or season (`MissingChildren.tsx`); with nothing on its way the queue is read once a minute and when the tab is shown;
  a finished import keeps `importing…` on a card or row while the page still shows the title without its file (at most
  3 min, kept across upstream redraws); the Queue page's held row has *Cancel* and *Waiting to be sent to the download
  client.*; the download block cancels a held grab without the torrent question. The `jfmod-grab` event stays as the
  same-tab speed-up (an immediate read). Checked by reading the code: a pack never claims unaired episodes or specials
  (`ReleaseTargets.Covered`), so their marks are unchanged; a season card of season 0 is not stamped and keeps the lookup.
  *"The text is not popping"*: the row disc is the topmost element under the pointer, its tooltip (`Downloading · 50% · …`,
  `Importing…`) and the meta line (`50% · 1 min left`, `importing…`) are set and update with each read (checked in the runner,
  hover screenshots), so nothing is broken there; if the user means that `importing…` does not stand out (plain secondary
  text since P4.FU8), that is a design change for a mockup, not built. Plugin `fix/queued-state` from `next-release` `2d7a79f` (`ab55fb0`);
  web `fix/queued-state` from `next-release` `8a2599fb4c`: `64eceef0f2` (code), `868384a09f` (runner, stand-in per-file
  progress) and this docs commit. Typecheck, eslint (feature files), stylelint and the production build pass; plugin suites
  Phase 4 and 5 pass (Linux container, with the change). `queued-state.mjs` (live: real grabs through the stand-ins' Torznab and
  Transmission, a real import into a writable copy of Peep Show with placeholders, states sampled every animation frame and
  100 ms) passed 61/61 in Chromium and 61/61 in real Chrome on local environment bravo (desktop; the hold scenarios also on
  the phone and TV 1080; reset to its baseline before each run and after): one episode from its row (queued 0.2–0.3 s after
  Add), another version of E01 and of the movie, a pack inside its hold with a reload, a second browser and Cancel on the
  Queue page, a handoff that fails (client down: queued, then Not Downloaded), and a Season 2 pack from the picker to all six
  files (each row queued, its own download, importing and its file; the series page's season card, the E04 page and the
  Queue page the same; no Not Downloaded and no step back anywhere). Not run: a Pi instance, a series pack and a replace grab
  (the same held-grab path), an ordinary user with the queue open to users, the TV at 1280×720, Codex review. Measured, for
  the other session's import-to-Play work: a finished file to the entry on disk about 67 s, then 38 s more until the season
  page drew the file (covered by `importing…`).
  **P4.FU11, built (not accepted) 2026-10-17: a finished download is playable in seconds, with no cloud between** (user
  2026-10-17: shorten the delay between a download finishing and the file showing as playable, and keep the importing ring until
  it really is; 2026-10-18: "make the delays go away"). Owner: Phase 5's import (P5.I5) with P4.FU6's ring family; carried on and
  finished by P4.FU12 below, which owns the behaviour now. Cause, measured on local environment charlie (Chromium, the page sampled
  every 100 ms, seconds after the download finished): the import reported the new file to Jellyfin's library monitor, which acts only
  after its quiet delay (60 s), so Jellyfin had the playable file at 73 s; the import completed at the monitor's next poll (88 s); the
  marks dropped the ring at the queue's `seeding` while the page still held the placeholder, and the page read its items again only
  10 s after Jellyfin's batched `LibraryChanged` (113 s): 22 s of the Not Downloaded cloud between. A pack's reports refreshed nothing
  until the escalated library scan (Play at 105 s); a movie waited the same 60 s. This slice: the import makes Jellyfin look at the
  destination at once (first `ChangedExternally()` on the nearest folder, replaced in P4.FU12 by `FolderRefresh`), a changed binding
  wakes the import monitor, a queue read that finds a waiting download complete wakes it too, the web reads its items again when the
  queue shows an import finished, and the mod's `LibraryChanged` refresh waits 250 ms instead of 10 s (a 1.5 s queue read while a
  file finished was dropped again by P4.FU12's push). Codex's first draft's guard (complete only when the bound item is a
  non-placeholder video at the destination path) was dropped: a further media source's binding names its owner item, so it could
  block a version's import. On the queued-state base (2026-10-18, before P4.FU12): episode Play 4.5–4.9 s, pack of 4 4.5–4.8 s,
  movie 3.1 s, no cloud. Runner: `import-delay.mjs`, `import-delay-fixture.py`, `import-delay-report.mjs` (charlie only).
  **P4.FU12, built (not accepted) 2026-10-18: no delay between what happens and what the pages show** (user 2026-10-18: "Go with
  what Codex proposed", then "fine, finish no delay work"; design [`design/no-delay-codex-design.md`](design/no-delay-codex-design.md),
  research [`design/no-delay-jellyfin-research.md`](design/no-delay-jellyfin-research.md), audit
  [`design/no-delay-import-audit.md`](design/no-delay-import-audit.md) B1 and B3–B8, B2 left out; what changed:
  [`design/missing-media-user-actions.md`](design/missing-media-user-actions.md) §18; [UX.md](UX.md) §3.3, §9). Owner: Phase 5's
  import and Phase 1's placeholders (P1.FU24–29), with P4.FU6's marks and P4.FU10's queued state. No migration, version 0.1.0.0; the
  only API change is the response-only `playableItemId` on an entry and an episode. **Push, not poll:** the plugin sends Jellyfin's
  own `LibraryChanged` to each user's sessions at once (`LibraryNotifications`, only the ids that user may see) after an import
  completes, a delete is repaired, placeholders are written or removed, and a native item is removed after a reclaim or a version
  removal; the web reads its queue and then its catalog on it, and after the person's own Remove Entry, Sync Now and Remove
  Placeholders. **The one fallback poll** is `hooks/useEntryFallbackPoll.ts` (an open title's detail once a second, every 5 s after
  30 s, only while it waits and the socket is down or no push came within 5 s); the download client has no push, so the plugin reads
  it every 2 s while an import or a replacement awaits its download, once per freshness window whoever asks, and not at all when
  nothing waits. Plugin: deletes made in Jellyfin repaired per title from Jellyfin's removals (`DeleteRepair`, scoped absence proof,
  no library-wide pass); `FolderRefresh` makes Jellyfin hold written files by validating the nearest folder (never a library
  folder's refresh); an import completes when Jellyfin can play the file; the plugin deletes the Jellyfin items of its own removed
  placeholders at once, marked by item id (B1); a real file beside a placeholder syncs the title at once (B3); a removal after a
  reclaim or replacement is pushed (B5); replacements are looked at every second (B8). Web: the importing ring stays until the page
  has drawn the file's own item; the marks' queue is refreshed before the catalog on a push. Finisher's fixes (2026-10-18): a pack
  row's state comes from an import still waiting for its download before one importing (it stepped back from importing to
  downloading once pack episodes imported in seconds); the queue is read before the catalog on a push (a redraw drew a stale queued
  on the playable file); a card or row that is the file's own item ends the ring at once (none, then importing again, for a frame);
  Remove Placeholders and Remove Entry wait, under the library lock, for discoveries asked for before them (a discovery still
  running could make items after the removal looked, later read as a user's deletes); the native season and episode lists are read
  again when a page draws them unless read within 2 s (a copy restored from the persisted cache after a reload showed a
  placeholder's row and the mod's missing row for the same episode); the Transmission transport keeps the last session id per
  endpoint (each client read was a 409 and a retry).

  | Before → after (local bravo, 100 ms DOM samples; after = Sonnet's runs, then the finisher's final build in Chromium / Chrome) | Before | After |
  | --- | --- | --- |
  | Import, episode: download done to Play | 110–134 s | 2.9–3.0 s; final 2.3 s / 4.0 s, no cloud |
  | Import, pack of 4 | 111 s | 2.7 s; final 2.8–2.9 s / 2.4–2.5 s |
  | Import, movie | 91 s | 1.9 s; final 3.9 s / 3.9 s |
  | Import, ordinary user, socket up | 110 s | 2.9 s; final 2.5 s, one read (the push's), no poll |
  | Import, socket blocked (the fallback) | — | 2.0 s; final 3.2 s (four reads, one a second) |
  | Remove Placeholders | 60.3 s | 0.03–0.12 s; final 0.05–0.23 s |
  | Sync Now, both libraries | 62.2 s | 1.7 s; final 2.2 s |
  | Remove Entry | 60.1 s | 0.07 s; final 0.14 s |
  | A real file beside a placeholder: the stub gone after the binding | next sync | 0.2–1.1 s; final 0.15 s (Jellyfin itself takes 63 s to see a copied file) |
  | Jellyfin's Delete media: season / episode / movie | 60 s and more | 1.6 / 1.6 / 0.5 s; final 1.7 / 1.1 / 0.5 s |
  | Jellyfin's Delete media: whole series | 60 s and more | 4.8 s alone, 12–14.5 s right after other steps (Jellyfin's own TMDb refresh of the new series item) |

  Tests (final build, plugin `5f2199e`, web this commit's line, local bravo, no TMDB token): all 13 plugin suites pass (Phase 4, 5,
  6, 7 settings/Prowlarr/takeover and 3 protection in the Linux container); `queued-state.mjs` 61/61 in Chromium and in Chrome
  (54/61 before the finisher's fixes; 58/61 on next-release, its 3 failures real flicker of the same kind), its opt-in B8 step 6/6
  (15 client requests in 30 s while an import waits, the same with a page polling the queue, none when nothing waits; 30 before
  the session id was kept); `import-delay.mjs` with no cloud sample on any surface in either browser; `placeholder-redelete.mjs`
  34/34 (Chromium) and its browser and series steps 9/9 (Chrome); `placeholder-flows.mjs` with Remove Placeholders right after Sync
  Now leaving nothing behind after 75 s; `card-progress.mjs` 125/125 in both browsers (its disc and importing-colour checks brought
  up to the card frame disc of `8a2599fb4c` and the importing word of `e8b835537c`; next-release fails the same 6 checks with the
  old runner); `picker-added-row.mjs` desktop, phone and TV pass in both browsers; `missing-seasons-episodes.mjs` 1244/1254 in both
  browsers, the 10 failures identical on unchanged next-release (a Season 1 card says "6 episodes" where the runner expects 2, and
  the TV administrator's Not Downloaded button check), so not this slice's; a one-off browser check that Remove Placeholders and
  Remove Entry show on the next page without a reload, in both browsers. Not run: the Pi, 28096, a physical TV, the TV at
  1280×720, Codex review. Seen, not fixed: a page loaded in the second or two while Jellyfin has made placeholder items but not
  yet given them their numbers drew them nameless at the top beside the mod's missing rows (a page already open converges at
  once). Cover push, built (not accepted) 2026-10-19 (plugin `feat/cover-push` `9f9440e` on `main-stubs`, the same delta
  `b371f96` on `main-items`; landed 2026-10-22): an item the plugin told the clients about (a placeholder title made again after
  a delete, a new title, an import) and a removed one are watched for two minutes (`LibraryNotifications`, at most 1000), and a
  first cover is told as `ItemsUpdated` 3 s after it came, the rest of a burst in one more message once no cover came for 3 s,
  so an open page shows the poster without Jellyfin's 30 s batch; the 3 s let the placeholder listener put back the user data
  Jellyfin parked for a re-made id first. Not run: real Chrome, the Pi, Codex review. Review fixes 2026-10-22 (the Opus review of
  that day, workspace `reviews/fable-review-2026-10-22.md`): Remove Placeholders and Remove Entry now drop the Series and Season
  items of the folders they removed and report the surviving parents again (P2-4; on local delta with real-time monitoring off,
  Peep Show's eight emptied seasons left Jellyfin 0.6 s after Remove Placeholders); an import Blocked after its scans no longer
  keeps the one-second local pass running (P2-5; looked at on a binding change and the full ticks); a card on Home, a library grid
  or search reads the title's detail itself while its importing ring waits, once per queue read, so the ring ends there too (P2-6:
  on local echo the grid cards' rings ended 2.3 to 3.6 s after the download, where they had stayed until the 10-minute stop;
  `import-delay.mjs` now samples the library grid's card; first look on echo, waiting for the user). Runners: `settings-changes.mjs` sweeps no Prowlarr source without a
  snapshot, `prowlarr-first.mjs` cleans up only an environment it proved fresh, `placeholder-redelete.mjs` and
  `placeholder-flows.mjs` prove one pool environment first (`local-env.mjs`, never alpha or beta), `placeholder-flows.mjs` has a
  verdict, and `import-delay-report.mjs --verify` fails a ring that never clears.
  **P4.FU13, built (not accepted) 2026-10-19: quality profiles list best first everywhere, and the picker has no "Title default"**
  (user 2026-10-19: "Higher profiles first, i.e. 4k 2k. Make those changes in settings, not drop down"; then "No sense in Default
  if 4k is default. So it should be 4k (Default) selected, that's it."). Owner: P4.FU9's profiles. One order, decided in the data:
  `GET /Settings/QualityProfiles` returns profiles by the resolution of each one's best (first) quality, descending, then name, so a
  fresh six read 4K, Any Quality, 2K, 1080p, 720p, SD; the Settings list, the wizard step, the Default profile select and the picker
  all show it as given and none sorts. The brief's literal rule (position of the best quality in the global quality list) cannot give
  4K, 2K, 1080p because that list puts `remux-1080p` above `bluray-1440p`, so the key is the resolution number; the tie-break is name
  (not allowed-quality count) so 4K precedes Any Quality. The predefined dropdown in the dialog keeps its shipped order (4K, 2K, 1080p,
  720p, Any Quality, SD). The picker's Quality Profile dropdown lists the profiles, the default reads "4K (Default)", and the selected
  entry is the title's own profile or else the default; picking the profile the search already uses sends no override. Plugin
  `feat/profile-order`, web `feat/profile-order`. Not run: real Chrome, TV, Codex review, the Pi.
  **P4.FU14, built (not accepted) 2026-10-19: the 4K predefined profile has no file size limit** (user 2026-10-19, after a 35.1 GB 4K
  WEB-DL season pack sat under Rejected with "The profile limits size per hour, but the runtime is unknown.": "Remove file size limit
  for 4K defaults. Any size for highest limits."). Owner: Phase 4's presets (P4.FU9). The 4K preset's `maximumBytesPerHour` is `null`
  (the Large tier, like Any Quality) in `quality-presets.json`; 2K 10 GB per hour, 1080p 6, 720p 1 and SD 0.5 stay. Its row reads
  "4K first, then down to 720p · any size · no upgrades" and the dialog opens with Large pressed. No migration: presets are copied only
  when added, so an existing install keeps its stored 4K profile until its owner edits it (API.md, [UX.md](UX.md) §12, the
  [Quality Profiles guide](design/guides/quality-profiles.md)). Checks: plugin `PhaseFourIntegration` preset scenario on Linux (the
  4K profile has no maximum, the other caps are asserted, an 80 GB 4K remux is eligible); `quality-profiles.mjs` 63/63 in Chromium
  (desktop and phone) on local environment delta, with the picker check now showing the 15 GB 4K row accepted; typecheck clean. Not
  run: real Chrome, TV, Codex review.

  **P4.FU15, built (not accepted) 2026-10-19: the download state text, treatment B** (user 2026-10-19, after the design session's
  playground, artifact <https://claude.ai/artifact/G2NS7itUD3zTFSeoBdW2i4>: "I'd go with B, 600, Inter, but no need for
  Downloading... just put % and time"; [guide](design/guides/download-state-mark.md) *Text*, [download block](design/guides/download-block.md),
  [UX.md](UX.md) §3.3). Owner: P4.FU6's ring family (the text states); web only, style and strings only, no plugin change. One rule
  for every state replaces the importing-only one: the whole state text in the text colour at 600 in Inter with tabular figures,
  queued and stalled at 75 %, failed red, a client that could not be read at 55 %, no animation. Strings (`describeDownload`):
  `42% · 12 min left` (no "Downloading" word; `42%` alone when the time is unknown), `Queued`, `Importing…`, `Stalled · 42%`,
  `Failed · reason`; tooltips and the picker row's label keep the full words. The download block's line is the same B: downloading
  shows the figures only (the word stays visually hidden for assistive technology), the other states keep their word. The
  Queue page draws discs, not words, and is unchanged. Runners moved to the new strings: `card-progress.mjs`,
  `missing-seasons-episodes.mjs`, `queued-state.mjs`. Gate 1 (first look) on local
  delta; the rest, real Chrome and the Codex review are not run.
  **P4.FU16, built (not accepted) 2026-10-19: an administrator's download ring opens the download client, and the Queue page's
  titles and client are links** (user 2026-10-19: "Can you make download or queued clickable and open in download client?", then
  "The buttons only (I believe you meant a ring)" and "Administrators only"; on the Queue page: no empty room between State and
  Client, the title split into links, the client name a link and Open in Client out of the row menu; [UX.md](UX.md) §3.3, §10;
  guide [download-state-mark.md](design/guides/download-state-mark.md), which said "never a control" and now names this
  exception). Owner: Phase 4's ring family (P4.FU6) with Phase 5's queue page. Web only, no plugin change, no migration: the link
  is the queue row's `client.openUrl`, the client's saved Web interface link, which `GET /JellyfinMod/Queue` already sends to
  administrators only (null for everyone else), so the rings read it from the queue the page already holds, with no new request
  and nothing new exposed. `ringLink` (`components/DownloadStateMark.tsx`): a queued, downloading, importing or stalled ring on
  cards, rows, the detail line, the Queue page, the picker's added row and the download block becomes `role="link"`, a Tab stop on
  desktop and phone, a pointer, the cyan ring for the keyboard only, the tooltip's second line `Open <client name>` (a thin hover
  ring in the disc's ink was built and taken out after the user's look: "Selection of buttons are awful, probably remove selection
  at all");
  a click or Enter opens the link in a new tab (`noopener`) and stops there, so a card's or row's title does not open. Not on the
  TV, not for a failed disc or the cloud, not for an ordinary user, not without a saved Web interface link: those stay as they
  were (an ordinary user's card disc still forwards its click to the card). Queue page (`components/QueuePage.tsx`, `queue.scss`):
  the State column takes the width of what it holds and the title 50 % (was 30 % and 20 %); the title's parts link the series,
  `Season N` and the episode (the mod's season and episode routes) on desktop and phone (the TV row is a button, so text); the
  desktop table's cells share one centre line (`vertical-align: middle`, was top); the row menu has no title above its items
  (user: "No need for such header at all. Just show menu Remove"; on the TV's action sheet too), and on the desktop table it is
  a popover under the three dots that does not dim the page (user: "why menu mutes / darkens the whole page? it's menu"; MUI's
  Menu as the track dropdown's; phone and TV keep the action sheet, which still dims); the
  Client cell no longer wraps and its name is a link for administrators with a saved link; `Open in Client` is gone from the row
  menu (`integration/queueActions.ts`; it was administrators only, so no ordinary user loses anything; the TV's action sheet,
  which had it, now has no link out to the client). First look on local environment charlie (Chromium headless, web built from
  `main-stubs` `2ac29996ae` plus this slice, plugin `main-stubs` `5f2199e`, stand-ins at port base 38210 with a Season 2 pack at
  25 %, another version of S01E01 queued and of the movie at 42 %, Web interface link set to the shared Transmission's page):
  administrator desktop 1440 and 1280 25/25 each, phone 360 25/25, TV 1920×1080 16/16 (no links), ordinary user (nata) desktop
  and phone 19/19 each (no link, no client in any response), administrator with an empty Web interface link 20/20 (no links).
  Not run: real Chrome, the TV at 1280×720, a physical TV, the full runner matrix, the importing and stalled states live (same
  code path as queued and downloading), a failed ring live (excluded by `ringLink`), Codex review.
  **P1.FU21, built (not accepted) 2026-10-13: every season card says how many episodes it has** (user: "it should be 10
  episodes, screenshot showed nothing", Ted Lasso's Season 4 with 10 files; [UX.md](UX.md) §3.1). Owner: Phase 1 (the P1.FU11
  season cards). Upstream's own season cards on a series page get the mod's missing season cards' second line, `N episodes`
  (`1 episode`), in the same `div.cardText.cardTextCentered.cardText-secondary` with a `bdi`, drawn into upstream's card after
  its title by `MissingSeasonCards` (DOM augmentation like P1.FU17's marks, no upstream file touched, back with the card when
  upstream redraws it). N is the season item's `ChildCount` (the mod's own season read, `nativeSeasonsQuery`, now asks for
  that field: same request, no new wait); a season Jellyfin keeps with no episode counts the entry's list, as the mod's cards
  do; no line when neither has one. A partly downloaded season shows Jellyfin's count alone, since the mod's cards have no "on
  disk of total" form. The line is marked by a `data-jfmod-count` attribute, not a `jfmod-` class, because `modFont.scss` gives
  every `jfmod-` class the mod's Inter font (found by the typography check; the mod cards' line keeps Noto Sans). Web
  `feat/season-episode-count` from `next-release` `303f6722d5`: `e3b18c8fa0` (code), `465d85fa23` (runner) and this docs commit.
  Checks: typecheck, eslint, stylelint and the production build pass. `missing-seasons-episodes.mjs` extended (on every upstream
  season card the line equals Jellyfin's count, once, right under the title, with the mod line's computed look and an unchanged
  cover; it returns once after a redraw; a native season page has none; the mod cards' check unchanged). Live, read-only on 28096
  (nothing written: the build served in place of `/web/` by Playwright route interception, signed in as oleksii; the only
  non-GET requests were sign-in and the Home's own `POST /JellyfinMod/Browse` read): a probe with the runner's new checks on Ted
  Lasso (mod Seasons 1–3, native Season 4 with 10 files reads "10 episodes"), Delhi Crime (empty native Seasons 1 and 2 read the
  list's 7 and 5; mod Season 3) and 1923 (empty native Season 1 reads 8, Season 2 Jellyfin's 7) passed in Chromium (100 checks)
  and real Chrome (101 checks), 0 failed, on desktop, phone and TV 1080. Not verified: the look comparison on 1923 (no mod card
  in its row) and one Chrome TV screenshot (timed out; the Chromium one exists). **Not run:** the full runner (its picker and
  queue steps are not read-only on 28096; the local environments' plugins lack the TMDB list load and deploying `next-release`
  there was not permitted), the ordinary user (28096 has no non-administrator with an empty password), the TV at 1280×720, a
  physical TV, a deployment, Codex review. Noticed, older than this change and left alone: an upstream season card's title sits
  0.3em above the mod cards' titles (the mod cards wrap their lines in a `.cardFooter` with its padding; upstream's have none).
  **P1.FU22, built (not accepted) 2026-10-13: a row's Not Downloaded is white, and an administrator's button that opens the
  picker** (user, with a screenshot of 1923 S1E1's row on 28096: "Replace yellow with white and add hover effect + click which
  open the picker for the episode"; [UX.md](UX.md) §3.1, §3.3). Owner: Phase 1 (the P1.FU11/P1.FU17 marks, P1.FU19's switch);
  web only, no plugin change. Rows only (a missing episode's row on the native and the mod's season pages, a library list row):
  the glyph takes the colour of upstream's round row icons (`color: inherit`, the row's text colour: white 70 % dark, the dark
  text light) for everyone; for administrators it is a button again, `MARK_CLICKABLE` now per kind (`{ card: false, row: true }`):
  upstream's round-icon hover (the theme's primary glyph over its veil, 0.2 s, no scale) under the mouse and pressed, a pointer,
  the cyan keyboard ring, Enter and Space, named *Get a Release for Episode 1, 1923* (a library row: *Get a Release for* the
  title), the tooltip kept *Not Downloaded* (chosen: the tooltip says what the mark means, as before, and the name what the
  click does; no collision found). It opens the picker in the row's scope (an episode: Episode, its season, All Seasons, as the
  episode page's Get a Release; a title: the title's picker). TV: the row is the stop, Right reaches the mark (focused: the
  primary glyph over its veil and the white ring), Enter opens the picker, Left returns; Down never lands on it, and Right does
  not go into a hidden (downloading) or disabled mark. Ordinary users: a plain indicator, as before. Cards unchanged; the
  Unaired clock and every download disc unchanged; a failure on an administrator's row disables the button while it holds it
  (the red bang stays an indicator, its tooltip and name the failure's; both given back after). Web `feat/row-mark-click` from
  `next-release` `71ba91d893`: `c1d7a0a31f` (code), `f63940280b` (runners) and this docs commit. Checks: typecheck, eslint (the
  changed files: no errors), stylelint and the production build pass. Values found live on 28096 (candidate CSS injected on the
  deployed page, read-only): upstream's heart and info hover `rgb(0, 164, 220)` over `rgba(0, 164, 220, 0.2)`, the row icons
  `rgba(255, 255, 255, 0.7)` dark and `rgba(0, 0, 0, 0.87)` light. Runs, all read-only against 28096 with this build served in
  place of `/web/` by Playwright route interception (`JELLYFINMOD_LOCAL_DIST`, new in both runners; a look before a deploy, not
  acceptance), signed in as oleksii, 1923 (entry `8f9dcb37…`, native Season 1 with 8 missing episodes):
  `missing-seasons-episodes.mjs` passed in Chromium on desktop (102 pass, 0 failed), phone (93, 0) and TV 1080 (98, 0; a first
  TV run failed only on the runner expecting a pointer where the TV layout hides it, fixed) and in real Chrome 287 pass, 0
  failed on the three layouts; `card-progress.mjs` (intercepted queue, search and grab answers) passed in Chromium (desktop and
  phone 0 failed, TV 20/20 after the same runner fix) and in Chrome 63 pass, 0 failed, 21 not verified (no movie entry given,
  no series list row in its run). A probe (not committed) checked a library list row in Chromium and Chrome: Adolescence in
  the Shows list filtered to Not Downloaded carries the button, white at rest, the hover look, a click opens the picker, on
  the TV Right, Enter and Left as above. The picker steps ran real release searches on 28096 (`GET /JellyfinMod/Releases`,
  database reads and indexer queries; nothing grabbed). **Not run:** a local environment (deploying the plugin and the build to
  alpha was not permitted by the permission system, so nothing ran there), the ordinary user (28096 has no non-administrator
  with an empty password), the Right hop on a failed or downloading row on the TV, the button coming back after a failure
  clears, the TV at 1280×720, a physical TV, a Pi deployment, Codex review.
  **P1.FU23, built (not accepted) 2026-10-13: Get a Release without delay everywhere, and no Play where nothing can play**
  (user, testing Fleabag on 28096: the season card's hover cloud "was not there and appeared after about 1 second ... Fix it
  everywhere, on each page cloud button exists"; then, on Kleo's library card: "Supposed to be Cloud download instead of Play
  button as nothing available to play"; [UX.md](UX.md) §5.7 and §3.3). Owner: Phase 1 (the P1.FU12 card cloud, the P1.FU19
  centre, the header icon). Web only, no plugin change. Causes, measured read-only on 28096 (Chromium, web `71ba91d893`
  deployed): (1) the card cloud (series page season cards, library grids, Home, search) was inserted hidden and shown only after
  the card was hovered and two plugin reads answered (a season: Jellyfin's item, then the entry lookup): 446 ms after the card
  was drawn and 356 ms after the hover on Fleabag's season card, 464 ms after the hover on a Home episode card, 158 ms on a
  library series card; a card seen within the minute showed it from cache but still 4 to 72 frames after the card; (2) the TV's
  and phone's card menu waited for the same lookup before opening (404 ms to the sheet on a season card, 50 ms once known);
  (3) a native page's header icon waited for the entry lookup and detail (440 ms after the header on a first visit of a series
  page on the phone, 116 to 131 ms on a movie page) and was inserted in a passive effect; (4) every cloud waited for the Health
  read, kept only in the query cache that is restored from IndexedDB after the first cards and dropped on every deploy; (5)
  Kleo is a series item with no season and no episode (`RecursiveItemCount` 0, entry state `none`), but P1.FU19 marked only
  the cards whose owner knew they had no file (a series page's season cards, the mod's entry cards), so upstream's own cards
  in grids, search and Home kept Play. Fix: the icon is inserted visible by the observer in the task that draws (or redraws)
  the card, from the administrator flag, the capabilities and the card's type; the lookup on first hover or focus only sets
  its label or removes it on a title without release search (on 28096 one title of 164, no season or episode: shown
  optimistically, hidden on the answer); the card menu's item is in the sheet when it opens; the header icon follows the
  item's type until the entry is read, is inserted in a layout effect, and a press before the entry is in shows upstream's
  spinner and opens the picker when it is; the last Health answer is kept in local storage (`utils/lastKnown.ts`; a failed
  read forgets it). One read per user lists the series whose recursive episode count is 0 and the seasons whose child count
  is 0 (two Jellyfin item reads; a season's own count because with automatic series grouping a season's series id can name
  another series item), kept in local storage and refreshed with the catalog on library changes; their cards carry
  `data-jfmod-empty` from their first frame: no Play for anyone, the administrator's cloud in the centre. After (local build
  served in place of the deployed one, same runner): every card place 0 frames after the card is drawn (0 to 4 ms), already
  there when pointed at; the TV's season card menu 98 ms to the sheet on a first visit (upstream's own commands) and 49 ms
  after; headers 0 frames, except a page not seen before, where the mod's and upstream's parallel item reads land up to 3
  frames apart (10 to 45 ms); Kleo with no Play and the centre cloud in grid and search, also with a download on its way.
  Web `fix/cloud-no-delay` from `next-release` `71ba91d893`: `06c58688d3` (code), `77c52fd088` (runner) and this docs commit.
  Checks: typecheck, eslint (feature folder: no errors), stylelint and the production build pass. New runner
  `cloud-no-delay.mjs` (a MutationObserver installed before the app stamps cards, header rows and card sheets; first, warm and
  full-load passes): against the deployed `71ba91d893` 111 passed and 39 failed (the causes above); with this build 150 passed,
  0 failed in Chromium and 149 passed, 1 failed in real Chrome (a movie header 3 frames after the row on a first TV visit, the
  item-read race; the runner now allows 3 frames there and the Chrome TV re-run passed 24/24), on desktop, phone and TV 1080,
  as oleksii, read-only on 28096 (lease held by the next-release session for the user's testing; nothing deployed or changed,
  the queue answer for the download case intercepted in the browser). Not verified: an ordinary user (28096 has no
  non-administrator with an empty password), the phone's card menu (upstream draws no More on the phone's grids and season
  cards). Not run: `card-get-shuffle.mjs` and `missing-seasons-episodes.mjs` (their picker steps run release searches, not
  read-only on 28096), the TV at 1280×720, a physical TV, a deployment, Codex review. The row Not Downloaded mark is left to
  `feat/row-mark-click`.
  Then (user 2026-10-27 on beta: "I've removed Matrix through Delete Media ... I see no grab icon over the poster") the card
  of a title whose movie was deleted in Jellyfin offered no Get a Release until a reload. A library grid draws a title's card
  keyed by its entry (`EntryCards`), so when the movie's item is replaced by its placeholder React keeps the card element and
  only changes its `data-id`; the card's answer was tied to the element (`data-jfmod-asked` and the injected icon), so a card
  first pointed at after the delete but before the grid refreshed asked for the deleted item, got no entry and hid the icon,
  and no lookup was ever made for the placeholder (the plugin answers it at once; `GET /Entries?jellyfinItemId=` was never
  sent). A card pointed at before the delete kept "Get Another Quality" instead. The icon and the asked mark now carry their
  item: a card drawn for another item is drawn and asked again (the observer also watches `data-id`), and a late answer for
  the old item is not applied. Web only, the same on both lines. Measured on bravo (Chromium, desktop, Movies grid, The
  Matrix deleted through Jellyfin's `DELETE /Items/{id}` with the grid open and the card first hovered 0.45 s later): before,
  no icon on the placeholder card in 90 s on both lines (items 12.2, stubs 12.0); after, the icon 1.1 s (items) and 1.6 s
  (stubs) after the delete, as soon as the card shows the placeholder, and it opens the picker; the details page's Delete
  Media then the Movies link: 1.3 s. Web `fix/card-grab-after-delete` `8b60b82be5` (items), `fix/card-grab-after-delete-stubs`
  `3af9a2a0a7` (stubs); deployed to beta (bundle `59838307aba0`) and alpha (`a3bc99ee9823`), whose Matrix cards show the icon.
  **Not run:** phone and TV (no hover icon there; the card menu reads the answer per item already), real Chrome, the full
  matrix, Codex review. Built (not accepted).
  **P1.FU29 follow-up, built (not accepted) 2026-10-27: a movie or series deleted from its page goes to its library** (user
  2026-10-27 on beta: "when I removed Matrix I was redirected to Movies page and I don't see Matrix anymore"). Not a filter
  and not timing: upstream's detail page shows the deleted item's parent, and a movie's or a series' parent is one of the
  library's physical folders, so Delete Media landed on that folder's list (`#/list?parentId=…`, "Sort by Folders", "1-2 of
  2", the folder's own children; beta's Matrix was in `/test-media/movies-w`, which holds only Inception and The Matrix
  Reloaded). The items line makes the placeholder in the library's first folder (`/data5/Movies`), so it never showed there,
  even after a reload; the stubs line writes the stub beside the deleted file, where only a reload showed it. The page's own
  More menu now shows the title's library (its `CollectionFolder` ancestor, read while the page shows; the top bar reads the
  same query) through the existing More-menu wrap (`registerDeleteReturn`, no upstream file edited); episodes and seasons keep
  upstream's navigation. Measured on bravo (Chromium, desktop, details → More → Delete media): before, the folder list
  with no Matrix for 20 s and after a reload (items 12.2); after, the Movies grid at once and the placeholder card in place of
  the deleted one 1–2 s after the delete, without a reload (items 12.2: The Matrix, Inception; stubs 12.0: The Matrix; real
  Chrome once on items: The Matrix Reloaded), Peep Show's delete lands on Shows with its placeholder series card at 2 s, an
  episode's delete still lands on its season. Web `fix/grid-after-delete` (items), `fix/grid-after-delete-stubs` (stubs);
  deployed to beta and alpha. **Not run:** phone and TV layouts, a card menu's Delete (the wrap does not claim it), the full
  matrix, Codex review. Built (not accepted).
  **P7.FU4, built (not accepted) 2026-10-15: what blocks a setup step is said beside Continue** (user 2026-10-15, option A of the design
  session's `wizard-step-blockers`: "A, tell parent to implement it"; [UX.md](UX.md) §12.2). The top notice ("This step is not done yet. …")
  is gone; the step card's footer shows one muted line with a lock, "To continue, <instruction>.", built from the step's blocker codes, and
  Continue is refused with `aria-disabled` (still focusable) at about 45 % with the tooltip "Not yet: …". Web `feat/wizard-blockers` from
  `next-release` `542d096889`: `SetupWizardPage.tsx`, `settingsWidgets.tsx`, `settings.scss`; runners `setup-wizard.mjs`, `s11-fresh.mjs`,
  `settings-design.mjs` read the new element. Not accepted: runs on the local environment bravo only, whose plugin predates next-release.
  **P7.FU6, built (not accepted) 2026-10-17: the track block as three dropdowns** (user-approved design v5 of
  `video-row-file-size`: "Logos, A for size"; [UX.md](UX.md) §11.2). Owner: Phase 7 follow-up on the Phase 6 file chooser;
  web only, no plugin or API change, no upstream file (the Audio and Subtitles selects are hidden like the Version select,
  §1.1 exception 2). The Video value shows the resolution and video marks with the file size muted at its right end before
  the chevron, and no audio; each row of the open list reads video, a hairline, its default audio track's marks and the
  extras, then the size right-aligned (on a phone the audio and extras take a second line). Audio and Subtitles are one
  shared `TrackDropdown` (an MUI listbox drawn like the Video field, the current entry with a blue left bar): language (the
  server's culture names), the release picker's `MediaMarks` from the stream (`streamMarks` in `constants/versions.ts`:
  codec, profile for HE-AAC, DTS-HD MA, DTS:X, TrueHD and Atmos, channels, `VideoRangeType`), and muted Default, Forced, SDH
  and the stream's title (Commentary); Subtitles start with Off and show the format. Entries are the hidden select's options;
  a choice sets it and dispatches emby-select's own `change`, so Play sends the same stream index. One audio track is a
  static field. The item's media sources are read once (`getMediaSources`, which also replaces the TV's range-type read).
  Web `feat/detail-track-dropdowns` from `next-release` `f1efa4fd1c`: `5186604f4b` (code), `3207dce599` (runner) and this
  docs commit. Checks: typecheck, eslint (changed files; the runner keeps one older nested-ternary error at its pack
  checks), stylelint, the patch-surface check and the production build pass. `detail-design.mjs` with
  `JELLYFINMOD_DD_TRACKS` (the movie with two E-AC3 5.1 tracks and 36 SRT subtitles, an episode with AAC 2.0 and a
  Commentary track, an episode with one track) plus the one-file and movie scenarios, on the local environment delta under
  its lease: 636 passed, 4 failed in Chromium and the same in real Chrome on desktop, phone, TV 1080 and TV 720; every
  track-dropdown check passed in both, and the 4 failures are the baseline plugin's missing `history.files` (no History icon
  on the one-file row), not this change. Not verified: a file with DTS-HD MA, TrueHD or Atmos (none in the local media), a
  file with two versions, Dolby Vision or HDR10 marks, an ordinary user, a physical TV, the next-release plugin, Codex review.

  **P7.FU6 follow-up, accepted 2026-11-03: the Video list on every layout** (full matrix on both lines in Chromium and real Chrome, the user approved it, Codex approved the product code after one P2 fix round on resize focus) (the user's "go", 2026-11-03; D166, D197-D199,
  D232, D236, D238 in workspace `reviews/overnight-2026-10-28/DECISIONS.md`; [track-dropdown.md](design/guides/track-dropdown.md)). The open
  list is placed again on a resize; the phone's list sits in the track card with two-line rows and 40 px actions; on the computer and the TV
  it is exactly the Video cell, two-line rows when narrow; a narrow strip stacks at 995 px and under (11.7em, a named exception), with the
  narrow rows' size on line 1; the TV walks a row by itself; the pending entry stacks in a list under 24em. Web only, on
  `fix/video-list-resize` and `fix/video-list-resize-items`. The closed Video value drops a mark whole on every layout (D242, D244). Gate 2's final pass ran
  `detail-design.mjs` with `JELLYFINMOD_DD_VL` on both lines (items on charlie, Jellyfin 12.2; stubs on a 12.0 delta, restored after): desktop
  1440, 1280, 1172, 1100, 1024, 1008, 1000, 996, 995, 994, 985, 980 and a live resize, phone 360, 390 and 430, TV 1920 and 1280 with keys,
  dark and light, Chromium and real Chrome: 1151 of 1151 dark and 1096 of 1096 light on each. Two stubs light TV 1920 failures were the
  runner's: the dark run beside it had Kept the same file, and a kept file has no Remove; alone that layout passes 72 of 72 in both browsers.
  The sections of `detail-design.mjs` older than the strip (one-file, tracks) still read upstream's rows and were not used. Not run: the
  physical TV.
  **P7.FU7, built (not accepted) 2026-10-19: an asterisk at the end of the required settings fields' labels, and no "(Optional)" anywhere** (user
  2026-10-19: "Go with asterisks everywhere", after [design/required-fields-audit.md](design/required-fields-audit.md) and
  [design/optional-field-marker.html](design/optional-field-marker.html); [UX.md](UX.md) §12.1, guide
  [settings-field.md](design/guides/settings-field.md)). Owner: Phase 7 (the settings area and wizard); web only, no plugin or API
  change. The star is the label's CSS `::after` (`.jfmod-required`, outside the accessible name) with `aria-required` on the input;
  twelve fields carry it (Prowlarr address and key while none is saved, indexer Name and Torznab address, download client Name, RPC
  address and both folders, the two mapping paths, and while shown Selected user and a separate seed's RPC address). `FieldForm`
  no longer appends "(Optional)" and the TMDB label is "TMDB API Read Access Token". Runners `s11-fresh.mjs` (Seconds between
  searches, Searches per day) and `whole-review-web.mjs` (Minimum seeders) lose the suffix. Web `feat/required-asterisk` from
  `main-stubs` (the former `next-release`) `2ac29996ae`. Not run: the full matrix, real Chrome, Codex review. Stale and left alone: `s11-fresh.mjs` 378, 385
  and 953 (*Upgrade until (Optional)*, an "Add a quality" list), which no longer match the profile dialog since P4.FU9.

  **P7.FU8, built (not accepted) 2026-10-19: the Prowlarr card loses its Name field** (user 2026-10-19, with a screenshot of the
  card: "I don't need field. It's useless", choosing *Name*; [UX.md](UX.md) §12.1, [API.md](API.md) *Settings*). Owner: Phase 7 S9
  (the Prowlarr source) and its settings card. Only one Prowlarr source can exist (`Create` answers 409 `prowlarr_source_exists`
  for a second), so the name never told sources apart; it only appears in the sync log, the `prowlarr_synced` history line and
  as the suffix on a synced indexer whose name collides. Web: the card shows Prowlarr address, Sync every, Sync on a schedule
  and the API key, and sends no name. Plugin: `name` is optional on `POST`/`PATCH /Settings/Prowlarr` (a new source is "Prowlarr",
  an edit without one keeps the stored name, `invalid_name` is gone); a name that is sent is still stored, so older callers keep
  working, and an existing source keeps its name. Runners `prowlarr-first.mjs`, `s11-fresh.mjs`, `settings-changes.mjs` and
  `settings-prowlarr.mjs` no longer fill the field; the `settings-changes.mjs` hygiene pass removes a Prowlarr source the snapshot
  lacked instead of one named `JellyfinMod …`. Web `feat/prowlarr-no-name` on `feat/required-asterisk` `f7a089d091`; plugin
  `feat/prowlarr-no-name` on `main-stubs` `5f2199e`. Not run: the full matrix, real Chrome, TV, Codex review.
  **P7.TV, built (not accepted) 2026-10-28: Enter toggles the switches outside pop-ups on the TV** (user 2026-10-28: "fix TV
  enter"; [UX.md](UX.md) §13 rule 10). The remote's OK did nothing on the settings area's switches (Missing Episodes per library,
  Serve this interface at /web, and every on/off field of the sections), because browsers toggle a checkbox on Space and
  `shell/dpadModals.ts` gave Enter to checkboxes inside MUI pop-ups only. Now a second, bubble-phase keydown listener there toggles
  a focused checkbox or switch outside a pop-up on the TV layout: once per press (`event.repeat` ignored, inside pop-ups too),
  skipped when the event's default was already prevented (`emby-checkbox`, and Phase 13's Trakt switch, whose own Enter handler
  stays authoritative and does not toggle twice), skipped for an `aria-disabled` one. The Missing Episodes and Interface switches
  keep their focus while they save (`aria-disabled` on the input and a busy guard in the handler, as Trakt's, instead of
  `disabled`). Desktop and phone are unchanged (Space and click). Web only: `dpadModals.ts`, `PlaceholdersSection.tsx`,
  `settingsSections.tsx`. Then the dropdowns (user 2026-10-28: "fix the dropdowns too"): on the TV, Up and Down on a closed
  select outside a pop-up (Grabbing's Download client and Default quality profile, Retention's Start the window when and Read
  seeding state from) opened its menu; `dpadModals.ts` now moves the focus past it with the spatial navigation upstream's keys
  use, OK opens it, and the open menu keeps the pop-up rules. Not run: the physical TV, Codex review.

  **P6.FU1, built (not accepted) 2026-10-15: Indexers before the Download Client in setup, and the client filled from
  Prowlarr** (user 2026-10-15: "Then you should reorder and put Prowlarr before Download Client", approving option 1 of
  [design/service-discovery.md](design/service-discovery.md); [PHASE7.md](PHASE7.md) §7, [UX.md](UX.md) §12.2,
  [API.md](API.md) *Settings*). Owner: Phase 7 S10 (the wizard), with S9's Prowlarr source. (1) Order: Discovery, Indexers,
  Download Client, Quality Profile, Turn Grabbing On, Optional, in `Setup/State`, the wizard, the settings area and the
  Dashboard page (its step numbers and Next links); step ids and deep links unchanged. (2) Plugin: `GET
  /JellyfinMod/Settings/Prowlarr/{id}/DownloadClients` (administrators only) reads Prowlarr's `api/v1/downloadclient` with
  the saved key server-side (no redirects, 20 s, 256 KiB cap), returns implementation, name, enabled, host, port, useSsl,
  urlBase, username and, for Transmission, the RPC address; never a password; plus the private default gateway from
  `/proc/net/route`. (3) Web: *Found in Prowlarr* in the Download Client section, one button per Transmission client that
  fills name, address and username and saves nothing; other kinds named as not supported yet; after a failed
  (unreachable) Test of a client taken from Prowlarr, one *Try <gateway>:<port>* suggestion that only fills the address;
  nothing shown without Prowlarr, without clients in it, on a failing Prowlarr, or once the client is verified. Plugin
  `feat/prowlarr-clients` from `next-release` `b52a64a`: `ae68ce4` (order), `2cdaea5` (endpoint). Web
  `feat/wizard-prowlarr-first`, rebased on `style/wizard-continue` (`13d274bd96`, P7.FU1): the research note, `90be6089ae`
  (order), `9eb75a57a0` (Found in Prowlarr), `9060b20000` (runner `prowlarr-first.mjs` and the Prowlarr stand-in's
  `api/v1/downloadclient`), `1543b611ab` (runner orders) and this docs commit. Evidence, local environment delta (Mac, under
  its lease): `PhaseSevenProwlarrIntegration` (download-client read: fields mapped, RPC address built, no password masked or
  not, no other field, key sent once server-side, 403 for an ordinary user, 401 anonymous, size cap, refused key, 404) and
  `PhaseSevenSettingsIntegration` (step order) pass in the Linux SDK container; `prowlarr-first.mjs` 75/75 in Chromium and
  75/75 in real Chrome on desktop, phone, TV 1080 and TV 720 (fresh setup resumes at Indexers, Prowlarr added and synced in
  step 2, Found in Prowlarr, Use fills without saving, the Test of Prowlarr's `localhost` fails with its normal message, the
  gateway `192.168.147.1` offered once and its Test passes, no key or password in any response, fixtures removed);
  `settings-area.mjs` 39/39 Chromium and Chrome; `settings-design.mjs` 852/852 Chrome, 844/846 Chromium (the two TV failures
  were the fixture: a synced indexer has no key to Clear; 348/348 on TV after adding a manual indexer); the Dashboard page's
  order, eyebrows and Next links checked in Chromium and Chrome. Not run: `setup-wizard.mjs` (needs a completed setup),
  `s11-fresh.mjs` (the Pi's disposable image container; its order expectations were updated, not run), the other plugin
  suites, a real Prowlarr, a physical TV, Codex review.
- Phase 1 follow-up, **planned (missed requirement, user 2026-10-13): missing media behaves exactly like available media,
  only without Play, in the mod's web and in stock apps.** The user: "Media availability should not affect watched, fav,
  info and other actions. EVERYWHERE.", "That should be expected in TMDb phase.", on the first plan's plugin table: "Why do
  I need a table if Jellyfin should have it?", "I'd expect everything will behave EXACTLY as when the file exists ...
  visible everywhere where with media it appears", and on native apps: Next Up "matters as iOS clients may use jellyfin
  server". Requirement: every missing movie, series, season and episode the plugin knows from TMDB (and every reclaimed one)
  is a real Jellyfin item with Jellyfin's own cards, pages, ✓ ♥ ⓘ ⋯, Favourites, filters, counts and search, per user;
  marking a season or series watched marks its missing episodes; a missing item marked watched or favourite arrives that
  way when its file comes, keeping the date; nothing offers it as playable, in any client. Owner: Phase 1 (the TMDb
  catalog). Touches Phase 5 (the import replaces the placeholder), Phase 3/10 (retention ignores placeholders and writes one
  back after a reclaim), Phase 4 (Get a Release and download states on placeholder items) and Phase 6/7 (Play hidden,
  marks, TV). Research on Jellyfin 12.0.0 (source `v12.0`, experiments on local environment delta, 2026-10-13): virtual
  items fail the bar in five places; a separate library duplicates series; user data needs an item; empty folders are always
  ✓. **Jellyfin's own media stubs** (0-byte `.disc` files) meet it: real items with full TMDB metadata and `IsPlaceHolder:
  true` for every client, never probed, refused for play by upstream web, carry-over of played, favourite and date when the
  real file replaces them. For stock apps a plugin MVC filter (proven live with a throwaway plugin) removes stubs from
  `/Shows/NextUp`, answers `PlaybackInfo` with `NotAllowed` and refuses downloads; no server change is needed.
  Plan: [`design/missing-media-user-actions.md`](design/missing-media-user-actions.md). Slices: **P1.FU24** stubs for
  missing episodes and seasons of held series plus the native-client filter; **P1.FU25** import swap and retention;
  **P1.FU26** file-less series and movies; **P1.FU27** backfill, mod surfaces become fallback-only (built, not accepted
  2026-10-17); **P1.FU28** Next Up's
  next real episode and play queues that skip stubs; **P1.FU29** placeholders come back after a delete in Jellyfin (built,
  not accepted 2026-10-17); **P1.FU30** placeholders as Jellyfin items with no file instead of stubs, on Jellyfin 12.2 (built,
  not accepted 2026-10-18, below); **P1.FU31** the overview note for native apps on placeholder items (built, not accepted
  2026-10-19, below). No migration of the plugin's database; the items line removes the stubs line's files once at start (review
  fixes 2026-10-22, below). Approved 2026-10-15 ("Go and implement isPlaceHolder"; on the plan's
  questions: "go with your recommendations": aired episodes only, a marked stub with Kodi's message, ~~off by default per
  library after a dry run~~ on by default with a per-library opt-out (user, after the first look on alpha: "Show missing
  episodes - should be enabled by default. That's the point."), nothing in read-only folders, Next Up to show the next real episode and play queues to skip stubs in P1.FU28,
  whose design is the plan's section 11). It reverses the 2026-09-04 and PHASE3 "no placeholder files" decisions (recorded in
  README and PHASE1). Commits carry `p1.fu24`–`p1.fu28` ids so the Phase 1 history reorganisation stays mechanical (the plan's
  section 8).
  **P1.FU24, built (not accepted) 2026-10-15: missing episodes of held series as Jellyfin placeholder items, and the
  native-client filter.** Owner: Phase 1 (the TMDb catalog); first part of the user-visible gate (first look pending). Plugin
  `feat/placeholder-stubs` from `next-release` `b52a64a`: `ca872f0` (code), `693bdbf` (Phase 5 suite check); web
  `feat/placeholder-stubs` from `next-release` `2173444a36`: the plan commit, `8cf2ad1b88` (code), `6f3c23b234` (runner) and this
  docs commit. Plugin: per TV library switch, on by default (`PluginConfiguration.PlaceholderDisabledLibraryIds`, an opt-out
  list, since the follow-up below), a dry run listing every path,
  the sync writing `Season NN/<Series (Year)> SNNENN.disc` where the import puts the file (shared `SeriesFolders`), only inside a
  library root and the bound series folder, never over a file, never beside a file that already is the episode, never through a
  link out of the series folder, nothing in a read-only folder (said in the dry run); stubs marked (first line
  `<!-- JellyfinMod placeholder v1 -->`, Kodi's `<discstub>` message) and only marked files ever removed or treated as the
  plugin's; `DateCreated` = air date and TMDB's runtime when Jellyfin creates or saves the item; reconciliation reads placeholder
  episodes as not on disk; the entry detail's `placeholderItemId`; a sync and the import remove an episode's stub when its file
  arrives; *Remove placeholders* with its own dry run; a six-hourly sync task; the MVC filter (Next Up and Latest without stubs,
  PlaybackInfo `NotAllowed`, Download, stream and HLS 404, playback reports dropped, `CanDownload` false; plugin stubs only,
  whatever the switch, fail-safe). No migration, version 0.1.0.0. API: [API.md](API.md) *Placeholders for missing episodes*.
  Web: upstream's placeholder rows on a season page get the row Not Downloaded mark (an administrator's Get a Release button),
  no Play on the image and no "Ends at"; a placeholder's page has no Play, Replay or "Ends at"; a placeholder's card anywhere
  carries the Not Downloaded indicator and no Play; a season or series with only placeholders reads as having no file;
  Settings *Missing Episodes* (switch, Preview, Remove Placeholders, each asking first); [UX.md](UX.md) §3.1. The mod's own
  missing cards and rows stay as the fallback where there is no placeholder. Checks: plugin build; Phase 1 smoke and Phase 2 on
  macOS pass, Phase 5 in the Linux container passes (with the new import-swap check); web typecheck, eslint (changed files and
  the runner: no errors), stylelint and the production build pass. Live on local environment alpha (Jellyfin 12.0.0, lease
  held by this session, the Shows library pointed at a writable copy of Peep Show, reset to the baseline afterwards): the
  read-only library's dry run writes nothing and says why; the writable one's lists 52 then (with a user's `.disc`, a 0-byte
  `.disc` and a `Season 08` link out of the folder added) 44 stubs; turning it on wrote 44 (52 seconds until Jellyfin held them
  all); a real file arriving for a played and favourite stub replaced it with played, favourite and date kept. New runner
  `missing-as-media.mjs` (real HTTP as a native app, then the browser; nothing intercepted): 49 checks, 0 failed in Chromium on
  desktop, phone and TV 1080 as oleksii and nata, with Remove Placeholders (only marked `.disc` files went, the user's two
  `.disc` files stayed) and the switch put back; a second run after the stubs were written again (stamping by the save
  listener alone): 24 checks, 0 failed. Not run: real Chrome, the TV at 1280×720, a real native app (the user's first look),
  stock `/web` (upstream's own bundle; the native-client HTTP checks stand in for stock clients), the import swap live
  through Transmission (the Phase 5 suite covers it), 28096 and the Pi, Codex review. Open: FU28 (Next Up's next real
  episode, play queues) after the first look; where upstream's series and season header Play start when the next episode is a
  placeholder was not checked (FU28's play-queue part).
  **Follow-up, built 2026-10-15 after the first look** (user: "Show missing episodes - should be enabled by default. That's the
  point."): the switch is on for every TV library, a new one included, and off only where an administrator turns it off
  (`PlaceholderDisabledLibraryIds`; the earlier opt-in element in an old XML is skipped by the reader, checked live); a sync
  writes at most 10 series per library and run with a 3-second pause between series and answers `pending`, and the task runs
  every 15 minutes, first one interval after start, so a large library fills in batches; `GET /Placeholders` says whether a
  library can be written at all. Settings *Missing Episodes* shows each library's state (On, Off (turned off by you),
  Read-only: nothing written) and count, turns it back on without asking, and on turning it off asks *Remove existing
  placeholders now?*. All guards unchanged. Checks: Phase 1 smoke (new: every TV library on by default, administrators only, a
  library with no writable folder writes nothing, a movie library has no switch) and Phase 2 pass on macOS; web typecheck,
  eslint, the production build. Live on local environment charlie (lease held by this session, reset afterwards; alpha was the
  user's first look): with the old opt-in element in the XML the plugin loads and the library is on; the read-only library
  (the real `:ro` mount) writes nothing and its dry run says `read_only` for every season (runner, 3 checks, 0 failed); on the
  writable copy `missing-as-media.mjs` (no longer turning the switch on itself, with the opt-out check: turned off, a sync
  writes nothing; turned back on, 44 written, 0 pending) 51 checks, 0 failed in Chromium on desktop, phone and TV 1080 as
  oleksii and nata with Remove Placeholders, and 29, 0 failed on desktop on the final build. Not verified: batching across
  more than one series (the local media set has one series); Phase 5 not re-run (the import is unchanged by the follow-up).
  **P1.FU25, built (not accepted) 2026-10-15: the import swaps a placeholder for the file in one step, and retention ignores
  placeholders and writes one back after a reclaim.** Owner: Phase 1; touches Phase 5 (the import) and Phase 3/10 (retention,
  PHASE10 S20). Plugin `feat/placeholder-swap` from `feat/placeholder-stubs` `709349f`; web `feat/placeholder-swap` from
  `477fc88874`. Import: once the file is linked, verified and recorded, and before the scan, the episode's marked stubs leave its
  series folder and every season folder in it (another folder that held one is reported too), so Jellyfin swaps the items in one
  refresh; the recovery of a `linked` import repeats it; an import blocked before its link changes nothing; a stub it cannot
  remove leaves the import complete, logged once, for the sync (`file_present`, now across the series' folders). The sync writes
  no stub for an episode with an open import (`importing`), counts a stub anywhere in the series, and treats a reclaimed episode
  as aired. Retention: a placeholder is never a candidate (preview `placeholder`, executor refusal, besides reconciliation never
  binding one); after a plain reclaim of an episode's last file (a multi-episode file: every episode it held) the plugin writes the
  episode's stub in the same folder under the import's name (TV library with placeholders on, writable folder inside the library,
  never a library folder), only after the unlink is recorded and never deleting anything, reports the folder, and appends
  "; a placeholder keeps the episode in Jellyfin" to the `reclaimed` history; the preview marks such rows `leavesPlaceholder` and
  counts `placeholders` (Settings' Retention line says how many). A series whose every file was reclaimed keeps its folder for the
  import and the sync (the entry's series item). Web: a placeholder's page opens the file's page by itself once the swap lands
  (its entry is read by id, since the placeholder's item is gone); Retention help and preview line. Movies keep no stub after a
  reclaim (file-less movies are P1.FU26). API: [API.md](API.md) *Placeholders* (the swap) and *Retention* (preview fields).
  Checks: plugin build; Phase 5 (new `PlaceholderSwapScenarios`: a season pack swapping three stubs, one in the series folder;
  a dry run and a sync while an episode downloads write none for it; a blocked import leaves its stub byte for byte; a read-only
  folder: the import completes, one warning, the next sync removes the stub, only it) and Phase 3 protection (new: a bound stub
  blocked and refused; a reclaim and a multi-episode reclaim leave exactly their stubs; history; a movie gets none) pass in the
  Linux container, as do Phase 4, 6 and 7 settings (unchanged); Phase 1 smoke, 2, 3 and 10 on macOS pass; web typecheck and eslint on the changed files. Live on local
  environment charlie (Jellyfin 12.0.0, lease held by this session, Shows pointed at a writable copy of Peep Show, reset to the
  baseline afterwards; seed protection pointed at an empty Transmission stand-in): S01E02 watched and favourite by oleksii,
  retention (1-minute test window) reclaimed it, left `Peep Show (2003) S01E02.disc`, and Jellyfin's new item for it carried
  played, play count 1, favourite and the original date by key (new item id, the old one 404); the plugin recorded no new
  completion and the history says a placeholder was left; the stub never appeared in the preview. A file swapped in for a
  played and favourite stub carried the marks the same way (and its retention waits for a new watch). In Chromium the stub's
  page (no Play, Get a Release) turned into the file's page with Play 105 s after the swap, without a reload. **Found:** Jellyfin
  12's list endpoints (`/Shows/{id}/Episodes`, `/Items`) can show a just-swapped item as unplayed until a restart when a client
  read it in the second or two before its first metadata refresh (its user-data key is then its id); `/Items/{id}` and the
  played and favourite filters are right throughout, and an item not read in that window lists right. Not run: an import
  through Transmission on a live instance (the suite covers the plugin side; the physical swap was checked live), real Chrome,
  phone and TV layouts, 28096 and the Pi, Codex review.
  **Follow-up, fixed 2026-10-15 (plugin `abfcdec`):** the cause is Jellyfin 12's `UserDataManager`: list answers read user data
  through `GetUserDataBatch`, which caches each user's data per item id and caches "unplayed" for an item with no stored rows;
  the old item's rows are re-attached to the new id only at its first metadata refresh (`ReattachUserDataAsync`), which never
  touches that cache. After a new movie or episode's first refresh, when it then holds stored user data, the plugin saves each
  such user's data once more, unchanged, through `IUserDataManager` (`UpdateUserData`), which replaces the cache entry; the
  retention listener skips that save (no completion), the Trakt plugin acts only on `TogglePlayed`, the plugin's Trakt indicator
  only on `Import`. Live on local environment charlie (no restart): a list read caught a swapped-in episode as unplayed right
  after it appeared and it read played and favourite 1 to 2 s later, in every run; checked by `placeholder-titles.mjs`.
  **P1.FU26, built (not accepted) 2026-10-15: movies and series with no file as Jellyfin placeholder items.** Owner: Phase 1;
  touches Phase 5 (the movie import swap), Phase 3/10 (a movie reclaim leaves a placeholder) and Phase 7 (Settings). Plugin
  `feat/placeholder-titles` from `feat/placeholder-swap` `636293c`: `af75778` (code), `1ee91ea` (suites); web
  `feat/placeholder-titles` from `b65cf75ff5`: `b737557361` (cards and pages), `58d35e9f9c` (Settings status), `777ba50bd8`
  (runners) and this docs commit. A released movie with no file (added from TMDb, wanted, or reclaimed) gets a marked placeholder
  where its import puts the file (`Title (Year) [tmdbid-N]/Title (Year) [tmdbid-N].disc`, first writable library folder, or its
  `[tmdbid-N]` folder already there); an unreleased one gets none. A series with nothing on disk gets its own `Series (Year)
  [tmdbid-N]` folder with a placeholder per aired episode. Same guards as P1.FU24 (marker, only marked files removed, never over a
  file, path checks, nothing in a read-only folder, per-library switch, now listed for movie libraries too, batched sync, dry run
  and Remove Placeholders); Add, the first episode-list load and Refresh sync that entry at once. Jellyfin makes the items at its
  next look at the folder (its library monitor delay, about a minute). Reconciliation never binds a placeholder movie and
  backfills nothing from placeholders alone; the entry stays not on disk, finds its item (`placeholderItemId` on the entry
  detail and Browse rows; `Entries?jellyfinItemId=` with the placeholder movie's id) and Browse answers the placeholder item as
  the title's one row carrying the entry (its state for the state filter). The import puts the movie's file into the
  placeholder's folder and removes the placeholder in one step; a file-less series' first episode lands in its placeholder
  folder. A reclaim of a movie's last file in a folder of its own leaves the movie's placeholder (preview `leavesPlaceholder`,
  history note). Removing a never-imported title from the catalog removes its placeholders and the folders left empty (a series
  bound only to its placeholders' series item can now be removed). Stub episodes of a file-less series get TMDB's runtime and
  their air date (found by the series' binding or TMDB id). The response filter already covered placeholder movies (Video).
  Web: the mod's file-less card gives way to the placeholder's card (mark, no Play, administrator's centre cloud; the injected
  Not Downloaded mark on stock cards for placeholder movies and all-placeholder series, never two marks), the mod's
  `?entryId=` page opens the placeholder's page, an all-placeholder series page has no Play, a placeholder movie's page follows
  its import to the file, Recently Added keeps placeholder titles by their added date; Settings *Missing Episodes* has a status
  line and state in the rail and its head like every other section (coordinator, from the user: it "does not have on off and
  status similarly to for example Retention"). API: [API.md](API.md) *Placeholders for missing episodes and titles*; UX: [UX.md](UX.md)
  §3.1. Checks: plugin build; Phase 1 smoke, 2, 3 and 10 on macOS pass; Phase 3 protection (new: a movie reclaim leaves its
  stub, history note, preview) and Phase 5 (new: a placeholder movie written, never bound, found by its id, imported into its
  folder with the placeholder gone; a file-less series' folder for aired episodes only, removed with its entry) pass in the Linux
  container; web typecheck, eslint on the changed files, production build. Live on local environment charlie (Jellyfin 12.0.0,
  lease held by this session, the Movies and Shows libraries given an extra writable folder, no TMDB token: Jellyfin's TMDb
  connection; reset to the baseline afterwards): new runner `placeholder-titles.mjs` (TMDb search and Add of a movie, a series
  and an unreleased movie as the mod does, then real HTTP as a native app and the browser; nothing intercepted) 76 checks, 0
  failed in Chromium on desktop, phone and TV 1080 as oleksii and nata (before the series-stamp fix), and on the final code 77
  checks, 0 failed in real Chrome on the same layouts and users (with the stamp check).
  `settings-area.mjs` (now with Missing Episodes): every section opens and the status reads the same in the rail and the head on
  desktop and phone, TV reaches every section; its desktop run then stops at the Discovery test button (a click timeout in the
  Discovery section, which this slice does not touch; not diagnosed; Chromium and Chrome alike; one Chrome TV run also logged a
  `selectedIndex` page error that two reruns in both browsers did not repeat). `missing-as-media.mjs` (P1.FU24) on the swapped
  series: 28 of 29 before the stamp fix (the missing runtimes of a file-less series' stubs), 29 of 29 on the final code. Not run: an
  import through Transmission on a live instance (the Phase 5 suite covers it), the TV at 1280×720, a real native app, stock
  `/web`, 28096 and the Pi, Codex review. Known: an empty library folder Jellyfin has never scanned has no folder item, so the
  first placeholders written into it wait for the next library scan (the local test setup scans once after adding the folder).
  **P1.FU28, built (not accepted) 2026-10-15: Next Up shows the next real episode after a gap, and play queues skip
  placeholders.** Owner: Phase 1; touches Phase 6/7 (playback in the web). Plugin `feat/placeholder-queues` from
  `feat/placeholder-titles` `1ee91ea`: `c3a9f94`; web `feat/placeholder-queues` from `9a9e876b08`: `370716cab7` (code),
  `998b8b3c83` (runner) and this docs commit. Design and what is fixed where: [design §11 and §15](design/missing-media-user-actions.md).
  Plugin (the response filter only, in process, no second HTTP call): Next Up puts in a placeholder's slot the first episode of
  the series after it that is neither a placeholder nor virtual (the placeholder's played state, specials left out), as the
  stock answer with the request's own fields, image and user-data options, and only when the user may open it (a user-scoped
  query applies parental rating and tags; library access is checked on the item, because a query by series key does not apply
  it); the slot is dropped, total lowered, when no real episode follows, it is already in the page, or it is resumable and the
  request said `enableResumable=false`. Resume leaves placeholders out; `/Shows/{id}/Episodes` with `startItemId` (sent only by
  queue builders: upstream web, Android TV) leaves out the placeholders after the start item. Listings are unchanged
  (`isMissing=false` is also Swiftfin's season-list request). Web: upstream's one queue step (`translateItemsForPlayback`) hands
  every queue to `integration/playQueue.ts`, which leaves placeholders out and starts at the first playable item at or after the
  one asked for (patch surface: `playbackmanager.js`, one import and one call, [PHASE7.md](PHASE7.md) §3.2). **Server-side:** Next
  Up (Home row, apps, the series Play start of upstream web, Findroid and Android TV), Resume, episode queues from a start item.
  **Web only:** Play All, Shuffle, Play from here, season and series Play and Shuffle, a library's Play All and Shuffle with
  placeholder movies, Add to queue and Play next (the Jellyfin iOS and Android apps show this web). **Not fixable without a
  server change:** native apps' season, series and library queues (Swiftfin, Findroid, Infuse, Kodi playlists, Android TV's season
  play) and server-driven play-next: they reach the placeholder and stop with `NotAllowed`. Instant Mix is audio only in Jellyfin
  12. **Found:** Jellyfin 12's own `/Shows/NextUp?seriesId=` answers for a series in a library the user cannot open (stock
  behaviour, not the filter's; not changed). Checks: plugin build; Phase 1 smoke and Phase 2 on macOS pass; web typecheck, eslint
  on the changed files and the runner, patch-surface check, production build. Live on local environment charlie (Jellyfin
  12.0.0, lease held by this session 21:05 to the end of the run, reset to the baseline afterwards; Shows pointed at a writable
  copy of Peep Show with small `.webm` files for S01E01, S01E02, S01E05 and S02E02, the plugin's placeholders for the other 50;
  Fawlty Towers added from TMDb as a file-less series with S01E04 swapped for a `.webm`; The Matrix Reloaded as a placeholder
  movie and a `.webm` movie in Movies' writable folder): new runner `placeholder-queues.mjs` 49 checks, 0 failed in Chromium and
  49, 0 failed in real Chrome on desktop, phone and TV 1080 (22 HTTP checks as a native app: Next Up untouched, in a season,
  across a season, at the end, two series with limit/startIndex and totals, `enableTotalRecordCount=false`, rewatching,
  `parentId` and `nextUpDateCutoff`, resumable, a blocked tag on the real episode (nata gets the next one she may see), no library
  access (nothing), the replacement's DTO options; Resume and its legacy route; listings keep placeholders, `startItemId` queues
  do not; Instant Mix; PlaybackInfo; and per layout Home's continue row, the series' Play (starts at S01E05), the season's Play,
  Shuffle, an episode's Play (queue E02, E05, S02E02), Play All From Here on a real and on a placeholder row (TV rows have no ⋯:
  not verified there) and the movie library's Play All and Shuffle, read from the web's own start report). The P1.FU24 runner
  `missing-as-media.mjs` on the same instance: 29 checks, 0 failed (Next Up now answers S01E05). Not run: a real native app
  (Swiftfin, the Jellyfin iOS app, Infuse, Kodi, Android TV), Phase 5 in the Linux container (the filter is not in its host),
  the TV at 1280×720, 28096 and the Pi, Codex review.
  **P1.FU27, built (not accepted) 2026-10-17: the existing catalogue is backfilled with placeholders, with progress, Sync Now
  and a watched restore; the mod's own missing surfaces become the fallback.** Owner: Phase 1; touches Phase 3/10 (the restore,
  [PHASE10.md](PHASE10.md) S21) and Phase 4 (the download block). Plugin `feat/placeholder-backfill` from `feat/placeholder-queues`
  `c3a9f94`: `25ae18d` (code), `0549abb` (suites); web `feat/placeholder-backfill` from `0707607aef`: the code, runner and docs
  commits. Design and what is where: [design §16](design/missing-media-user-actions.md). **Automatic:** the sync task's trigger
  fires every 5 minutes; while placeholders are pending each run writes a batch (10 titles per library, 3 s apart; unchanged),
  else every 15 minutes; never two batches at once (Sync Now answers 409), never during a Jellyfin library scan (the batch waits,
  or ends after the title in hand), one report of the changed folders per run. **Found on Jellyfin 12.0.0 and fixed:** an interval
  task that has never completed first runs one hour after start and a queued run does not re-arm it (a starter queues the first
  batch 5 minutes after start and re-arms the triggers); Jellyfin re-arms at `max(last end, last start, now + 1 min) + interval`,
  so the busy pace is one batch every 6 minutes; a library folder that was empty at its last scan has no item and a report of it
  refreshes nothing (a run that wrote into one asks for a library scan once). **Needs the administrator only for:** turning a
  library off, Sync Now (optional), Remove Placeholders, Restore Watched State From Retention History (dry run, then a
  confirmation). Settings *Missing Episodes* shows `Placeholders: N of M titles done · P placeholders pending` and the pace. API:
  [API.md](API.md) `Placeholders/Progress`, `SyncNow`, `RestoreWatched`. **Web:** a placeholder episode's or movie's Jellyfin page
  shows the download block (P1.FU20) where a file's page has its track selectors; the mod's missing season cards and episode rows
  show only where Jellyfin has no item, and an item that appears mid-visit replaces them when upstream's own list (drawn again by
  the mod, upstream's file unpatched) shows it, without a reload and never two rows for one episode; the season card's count adds
  the mod's own rows; the mod's own episode, season and title pages open Jellyfin's page once a placeholder appears. No code
  removed (no fallback is unreachable).
  **Checks:** plugin build; Phase 1 smoke (new: Progress, Sync Now and the restore administrators only, their shapes), Phase 2 and
  Phase 10 on macOS pass; Phase 5 in the Linux container passes with the new `BackfillScenarios` (25 pre-placeholder series and a
  reclaimed one converge in three Sync Now batches of at most 10 with the counters following, a running scan defers a batch with
  nothing written, each batch reports once at the library folder, a second Sync Now during a batch is 409, one stub per episode;
  the restore waits before Jellyfin's first refresh, lists only the user with no data with the recorded date, ignores a revoked
  record and an unreclaimed episode, saves exactly that mark, a second run none, one history line) and Phase 3 protection passes;
  web typecheck, eslint on the changed files and the runner, production build. **Live on local environment charlie** (Jellyfin
  12.0.0, no TMDB token: Jellyfin's TMDb connection; lease held by this session; reset to the baseline afterwards): a synthetic
  catalogue seeded into the plugin database with the container stopped, of 191 real TMDB titles found through the plugin's
  discovery: 130 file-less series (3 aired episodes each), 10 held series with a file in the writable Shows folder (3 also an
  S01E02), 6 reclaimed series and 5 reclaimed movies with completion records, 40 file-less movies. **Convergence:** 480
  placeholders pending at start, 191 of 191 titles done in 15 batches (12 scheduled, 3 Sync Now from the runners): the first 5 min after start, then one
  every 6 min; 54 s per batch while both libraries had work, 27 s once only TV had; at the busy pace a catalogue this size takes
  about 5 + 14 × 6 = 89 minutes (the Mac slept through part of the run, so the wall clock is not the measure). 487 placeholders
  (TMDB list loads added some) all Jellyfin items, no duplicate file or item at any of 140 samples. **Scan load:** no full library
  scan except the one asked for the empty Movies folder; Jellyfin refreshes each new placeholder, its season and its series once
  through its own file monitor (470 refresh lines for 487 placeholders, peak 124 in a minute) plus one metadata-named pass later;
  container memory rose with the item count from 253 to a median of 630 MiB (max 745), CPU median 0.3 %. **Reclaimed titles:**
  every one got its placeholder. Three S01E02 files marked watched by oleksii (genuine `TogglePlayed` completion records), deleted
  and marked reclaimed: parked within 90 days (The Night Shift), the placeholder came back played, play count 1, original date, by
  key; parked rows aged past 90 days and Jellyfin's *Clean up user data* run (Sunday Night Theatre), or the rows deleted (The Night
  Of), it came back unplayed. Jellyfin's cleanup deletes detached rows older than 90 days only when run: it has no default trigger
  in 12.0. Restore dry run: 13 marks (those two and the 11 seeded reclaimed titles) with their recorded dates, 1 kept (The Night
  Shift), 0 waiting; applied: all 13 played with their dates; a second run restores nothing (14 kept). **Found and fixed:**
  Jellyfin's `SaveUserData` refreshes only the item instance it is given, so a save through a freshly loaded copy left two
  placeholders that had just been read answering unplayed until a restart; the restore now saves through the cached instance
  (rechecked: a cached placeholder read played at once on its page and in its season list). Runner `placeholder-backfill.mjs`
  (queue answers intercepted for the block, everything else real): 93 checks per browser on desktop, phone and TV 1080 as oleksii and nata (the block's Not Downloaded, Downloading, a season
  pack's own file with its line and dots, Importing, Failed, the actions per role, no Play; a placeholder movie's page; the ring on
  the placeholder's own season row; one row per episode and one card per season with the right count; search once; Peep Show's
  read-only fallback rows; Settings' progress line, Sync Now and Restore Watched State's dry run): Chromium 92 of 93 and Chrome 92
  of 93, the one failure in each the intermittent page error below. Mid-visit swap (desktop): a placeholder removed
  inside the container, the season page showed the mod's row, Sync Now wrote it again and Jellyfin's row replaced the mod's with no
  reload and never both at once (sampled every 500 ms), 4 checks, 0 failed. **Found, not fixed (outside this slice):** on TV an intermittent
  `selectedIndex` page error, `maintabsmanager.selectedIndex` called by the mod's Home page (`routes/HomePage.tsx`, unchanged here)
  resuming its tabs after the runner had already left Home; seen in Chrome and once in Chromium (P1.FU26 saw it too).
  **Not run:** the Pi and 28096 (a measurement of 28096's 105 shows), a real TV and real native apps, the TV at 1280×720, Codex
  review; the switch-off-then-Remove path in the browser (Remove Placeholders itself is P1.FU24's, unchanged). Fixture artifacts
  that are not product behaviour: the seed gave episodes made-up TMDB ids, so opening a series page (P1.FU9's list load) added a
  second plugin row per position; a file deleted from the macOS side stayed visible to `stat` inside OrbStack's VM.
  **P0.FU1, built (not accepted) 2026-10-18: the plugin retargeted to Jellyfin 12.2.0** (user 2026-10-18: stay a plugin and
  retarget to 12.2). Owner: Phase 0 (the build and the image). `Jellyfin.Controller`/`Jellyfin.Model` `12.2.0`, `targetAbi`
  `12.2.0.0`, the Dockerfile on the 12.2 image by digest; EF Core 10.0.11 and TMDbLib 3.0.0 stay (the 12.2 image ships the same);
  the web bundle names 12.2.0 as its minimum and tested server. A 12.0 plugin build is refused by 12.2 and this one by 12.0. The
  local environments take `JFMOD_SERVER=12.2` (uncommitted in the workspace's envs/, which carries another session's pool work).
  Checks: build with no warnings; all 13 suites (Phase 0, 1, 2, 3, Trakt and 10 on macOS; 3 protection, 4, 5, 6, 7 settings,
  Prowlarr and takeover in the Linux container) pass on 12.2; the baseline's database migrates from 12.0 to 12.2 in about 2 s.
  Found on 12.2: a library scan request is dropped while another scan runs; user data is read from an item instance's loaded rows;
  a new episode has an empty `SeriesId` until its first refresh. **Not done:** the Pi instances 18096, 28096 and 48096 stay on
  12.0.0 (deploying there needs the 12.2 image first); Codex review.
  **P0.V124, built (not accepted) 2026-11-30: Jellyfin 12.4 server, web on upstream trunk** (user 2026-11-30: "Latest dev +
  plugin on 12.4"; v12.4 sits on upstream's `release-12.z` branch, while both forks follow trunk, 13.0.0-dev). Owner: Phase 0.
  Server fork `master` fast-forwarded to upstream trunk `ce2884c0ef`. Web `master` (36 production commits) rebased onto trunk
  `67920ed5ab` (reusing the weekly automation's 2026-11-24 resolutions), and `main-items` (1091 commits, linear) onto it: patch
  base `JELLYFINMOD_PATCH_BASE=41943c6b52` until `origin/master` holds it. Upstream's swiper rewrite of SectionContainer
  (`ef0d29f20b`) deleted `Scroller.tsx` and `ScrollButtons.tsx`; the mod's patched copies moved to
  `features/jellyfinmod/design/scroller/` (two §3.2 rows handed back) and SectionContainer's painted branch was re-applied on the
  new props; the mod entry mirrors the JSX-free `index.ts` start-up. Plugin: `Jellyfin.Controller`/`Jellyfin.Model` `12.4.0`,
  `targetAbi` `12.4.0.0`, EF Core `10.0.14` (the 12.4 host's), the image on `jellyfin/jellyfin` 12.4.20261026-211555 by digest; no
  API change was needed. The bundle names 12.4.0 as its minimum and tested server. Checks: typecheck, scoped eslint, stylelint and
  both production builds pass; the plugin and all 14 suites build with no warnings; the macOS suites and the Linux suites pass;
  on local environment charlie (Jellyfin 12.4) `retarget-smoke.mjs`, `detail-design.mjs` (desktop) and `home-hero.mjs` give the
  same results as the pre-rebase build on 12.2 (their failures are stale checks and missing fixtures, identical on both).
  **Not done:** the user's first look, light theme, phone and TV layouts, real Chrome, the Pi instances, Codex review, push.
  **Upstream sync 2026-12-12** (user: "rebase from the fork server and web including new version and push"; done as a merge, so
  published `master` is not rewritten). No Jellyfin release is newer than 12.4, and both forks follow trunk: the server fork
  fast-forwards 20 commits to `645b8138e9`, the web merges 40 to `30886459be` (these include the web fixes made on
  `release-12.z` after 12.4). Two conflicts: `mediaSegmentManager.ts` (upstream's playback id and reset on stop, with the
  auto-skip calls kept) and `userprofile.tsx` (imports). The §3.2 patch surface is unchanged. The plugin stays on 12.4.0.
  Checks: typecheck, eslint on `src`, stylelint, the production build, the server build and the plugin build pass; on local
  environment charlie (12.4) Home, a movie, an episode and the credits countdown across two episodes pass on Chromium and Chrome.
  **P1.FU30, built (not accepted) 2026-10-18: placeholders as Jellyfin items with no file, with no stub code** (user 2026-10-18:
  "try virtual non-file placeholder items"; then "beta (12.2) must run virtual items only with no stub code"). Owner: Phase 1's
  placeholders (P1.FU24–29), with Phase 5's import swap and Phase 3/10's reclaim. Design and what is where:
  [design §19](design/missing-media-user-actions.md). Two branches in each repository: **`feat/virtual-items-only`** (plugin on
  next-release `5f2199e`: `30e8780` retarget, `fb6105d` items; web on `2ac29996ae`: `34bec17fbb`, `1e231d393a`, `63e8a1afc1`
  runners), deployed to the comparison environment beta; and **`feat/virtual-items`** (plugin `25bfc44`, web `dbeb243444`, on
  the older next-release `ab55fb0`/`b939526738`, not rebased), which keeps the stubs too behind a `PlaceholderMode` setting with a
  dry-run migration ("N stubs would be replaced by M items", items made first, then the stubs removed; reversible), the fallback
  for a server that already has stubs. No migration of the plugin's database, version 0.1.0.0. API: [API.md](API.md)
  *Placeholders* (`items` replaces `stubs` and `writable`; `GET`/`POST Placeholders/Items[/Remove]`). **Code** (plugin product
  code, not counting migrations): 38,476 lines on next-release, 38,349 on items-only; the placeholder files themselves 3,355 and
  3,246; against next-release 1,760 lines removed and 1,633 added (the stub writer, remover, stamp and swap out, the item store
  and its repair in), tests 941 removed (the stub scenarios) and 25 added; web 54 removed and 794 added, 659 of them the two live
  runners. **Measured** on beta (seeded like alpha, `compare-diff.sh` with only the expected differences): Delete media of an
  episode, a season, a series and a movie brings the placeholders back in 0.43, 0.45, 0.50 and 0.38 s (stubs with P4.FU12: 1.1,
  1.7, 4.8–14.5 and 0.5 s); the open series page shows a deleted season again in 1.2 s. On delta: imports Play in 3.3 s (episode)
  and 2.1 s (pack), the movie playable in 2.2 s, no cloud; a reclaim leaves the episode as a placeholder in 0.7 s and the movie in
  3.6 s with the marks kept; a library removed and added again has its placeholders back in 10 s. **Checks:** all 13 suites pass
  on the items-only build (Phase 5 failed twice under load, once on a pre-existing SQLite race in the 20 parallel queue polls,
  once a replacement scenario's timing, then passed on its own); `placeholder-items.mjs` (39 checks: backfill, the four deletes,
  a file copied in, the open series page, a file-less series becoming real, restart and scan, an ordinary user, the opt-out,
  Remove Entry, the library removed and added again, Remove All Virtual Items leaving no row) passes but one, below;
  `placeholder-reclaim.mjs` 6 of 6; `import-delay.mjs` with `IMPORT_DELAY_ITEMS=1`, no cloud sample. **Open:** after a
  file-less series becomes real, the real series' favourite shows on lists but on its own page only after a restart (Jellyfin's
  single-item answer comes from a stale cached instance); about a second without a season card on the open series page while
  a deleted season is replaced. **Not run:** the Pi, real Chrome, the TV and phone layouts, a 100-episode series, Codex review.
  **Review fixes, 2026-10-22** (the Opus review of that day, workspace `reviews/fable-review-2026-10-22.md`: P1-1 and P2-1 to P2-3). **A server that ran
  the stubs line** (P1-1): `PlaceholderStubCleanup` runs once at start, before any placeholder item is made (a sync waits for it,
  at most a minute, then defers its items; the reclaim's items wait for it too): every `.disc` file in a TV or movie library
  whose first line is the stubs' marker goes, with Jellyfin's item for each removed stub; a `.disc` without the marker, a link,
  a file over 4 KB and every folder are never touched (**user, 2026-11-29: "never delete folders, only delete stub files (for
  now)"**: until then the clean-up also dropped the season and `[tmdbid-N]` title folders the removal left empty, guarded by a
  device-and-inode check of the library locations, and each Codex round of that guard found another P1 (a check/delete race,
  symlink aliasing, NFS views); plugin `61534e1` on `fix/stub-cleanup-own-folders` removes the folder path. What it loses: the season, title
  and series folders a removal empties stay on disk, so Jellyfin may show an empty season or series until the user deletes the
  folder. Codex reviews of that commit, plugin `000ff42`, `0a61fbb` and `850aeee`: the plugin removes no Jellyfin item; it reports each
  folder it removed a stub from to Jellyfin's library monitor and Jellyfin's scan drops the stub's item (until then the title
  source treats a stub item whose file is gone, or a `.disc` whose marker it cannot read, as no media). Each library location is opened once and held by descriptor (its
  links followed that once), the title and season folders opened below it without following a link and listed through their
  descriptors; a stub is checked and unlinked through one no-follow, non-blocking handle (a regular file with one link, at most
  4 KB, starting with the marker and a line break), its name read again with that handle open just before the unlink. Left: a
  file renamed into the name, or the stub rewritten in place, in the instant between that check and the unlink (two system
  calls), accepted for a one-time start-up migration. Jellyfin's item removal, its scan's included (`Folder.ValidateChildren`
  calls the same `DeleteItem`), deletes the trickplay folder named like the file beside it and promotes or deletes other
  versions: so a stub with such a folder beside it, or whose rows (owned and alternate ones included, looked up under every name
  the configured locations give its folder) are in a version group, stays with its item for good, and so does one where either
  check could not be read; a trickplay folder made after that check is still Jellyfin's scan's to delete. A kept stub episode
  still covers its episode in the placeholder sync; reconciliation leaves a kept stub out of its group's versions, so it is never
  bound; a real file grouped under a kept main stub stays unobserved (its title missing) until the stub is gone, written up
  rather than built, as the production server holds no `.disc` file. The run is recorded as done only after every location of every
  library was resolved (fewer locations than the library's paths, or none, counts as not) and walked (a location with nothing in
  it counts as not there, so an empty library, like any non-Linux host, is never recorded) and every candidate read and removed. Open: with
  placeholders off, an emptied series folder keeps a native series with no episode, which reconciliation binds and catalog
  removal then refuses (409) until the user deletes the folder, as for an empty series folder of their own; allowing the removal
  alone would not hold, as reconciliation backfills an entry from a series with no episode again);
  the run is recorded in the configuration (`PlaceholderStubsRemoved`) and repeated at the next start while a stub could not be
  removed. Until then the title source never takes a marked stub for a movie's file. The delete repair then makes the items for
  what the stubs stood for at once, with the stubs' user data (Jellyfin's keys). Chosen over a "refuse to run over stubs" gate:
  the marker makes the plugin's own files certain, and the clean-up is the stubs line's own Remove Placeholders rules. Measured on
  local delta (Jellyfin 12.0 with the stubs line and 61 stubs, then 12.2 with this line): 61 stub files removed at start, no
  `.disc` item left, 60 episode and 1 movie placeholder items, no S/E twice, a stubbed episode's played date and favourite kept,
  the stub-only movie not on disk and nothing of it due. **Uninstall and Remove All Virtual Items** (P2-1): the uninstall turns
  placeholders off in every library first (Jellyfin keeps the services until its restart), and both remove each library's items
  under its lease; a sync reads the switch again before each title. **The lease** (P2-2) is released across the 3 s pause between
  titles and the title's work read again under it, as on the stubs line. **Items added** (P2-3): an added item starts a sync only
  when one of the plugin's items can be its twin, as an update does, never every library for an episode whose series id is not
  set yet. **Open, a user decision** (P2-1): a plugin disabled from the Dashboard, or not loaded after a Jellyfin upgrade, leaves
  its placeholder items as present, unplayable items nobody can delete (not file items, so no scan removes them) and no filter
  in front of them; the way out is to enable or reinstall the plugin and use Remove All Virtual Items, or else to remove and add
  the library again. **Decided by the user, 2026-10-24: a warning is enough, no Dashboard dialog.** The Missing Episodes section
  says so in one help line under Remove All Virtual Items ([UX.md](UX.md) §3.1, *Virtual items when JellyfinMod does not run*);
  checked on local beta in Chromium at 1440 and 360 px. **Tests:** Phase 5 `PlaceholderItemsScenarios` (the clean-up, the marked stub never bound nor due, and the
  catalog side of Delete media: bindings cleared once, history once per removal, the series on disk through its other season,
  the early `LibraryChanged` only to a user who sees the library); all of Phase 1 smoke, 2, 3, 3 protection, 4, 5 and 6 pass.
  `placeholder-items.mjs` on delta (12.2) 57 of 60, the same three failing on the unchanged line on bravo (the note at the
  backfill's first read, and the series' favourite after a whole-series delete and after its file arrives);
  `placeholder-reclaim.mjs` 8 of 8 with its new scope checks. Not restored: the backfill batching, the import swap's edge
  cases and the watched restore's write path.
  **Phase 5 fix, 2026-10-25** (plugin `d687eaf`, test only): the stub clean-up scenario's real episode beside the stubs is
  backfilled as a title, and its fixture clean-up left that entry's `media_missing` history behind whenever the backfill had
  bound the file first (a race), so the run's last check failed. The scenario now waits for the backfill, removes the series,
  waits for the delete repair and removes the entry and its history; the last check names any rows it finds. No product
  change; Phase 5 passes twice in the Linux container (516–519 s); Codex GPT-6.1 Sol high (test-only pass): approve.
  **P1.FU31, built (not accepted) 2026-10-19: the overview note for native apps** (user 2026-10-19: native clients see
  placeholder items as ordinary items; instead of a placeholder clip or stream the item's overview starts with a short note, and
  nothing else is added; playback stays refused). Owner: P1.FU30's item store. Branches `feat/placeholder-note` off `main-items`
  in both repositories. Every placeholder series, season, episode and movie's `Overview` is `Not downloaded yet. Request it from
  the JellyfinMod web app.`, a blank line, then the title's own overview (`PlaceholderItems.Note`, the one constant); no stream,
  clip, media source or tagline. Set when the item is made; one with no overview of its own gets it with its first refresh
  (Jellyfin fills only an empty overview). `PlaceholderItemListener` puts it back, exactly once, after any save that lost or
  doubled it (a refresh with replace all, an edit), and takes it off any other item, so a real item that takes a placeholder's
  place never keeps it. The web app removes the note's paragraph from the details page's overviews (the item's and its episode
  rows', a MutationObserver from `integration/nativeEntryDetails.js`, `integration/placeholderNote.ts`); no upstream file is
  patched. API: [API.md](API.md) *Placeholders*; design [§20](design/missing-media-user-actions.md). **Checks** on delta
  (Jellyfin 12.2, no TMDB token, Chromium headless): `placeholder-items.mjs` with a new `note` step and checks in `backfill`,
  `browser` and `arrive`, 58 checks, 57 pass; the one failure is P1.FU30's open point (the real series' favourite on its own page
  after a whole-series swap). The note is on the episode, season, series and movie placeholders, once, the title's overview below
  it; an edit with the note twice is put right in 1.9 s; after a forced full refresh with replace all metadata the note is back on
  all four in 2.3 s (the overviews read without it for about 1.7 s, the listener's pause), still once five seconds later, the
  overview below it TMDb's as before; PlaybackInfo still NotAllowed; the web episode, movie and season pages show the overviews
  without the note; the real episodes, season, series and movie that took placeholders' places have none, and a real item given
  the note loses it in 0.7 s. Phase 0 and 1 smoke pass on macOS. **Not run:** a real native app (Swiftfin, Android TV, Infuse),
  the Pi, real Chrome, the TV and phone layouts, Codex review. **Known limits:** a placeholder made with no overview shows no note
  until Jellyfin's queued refresh has run (1.7 s on delta; longer in a big backfill); a placeholder whose TMDb overview is empty
  keeps the note alone, and a later default refresh does not fill it (a full refresh does); the mod's Home hero and the item's
  Share text are not stripped (no placeholder reaches them today).
- Phase 1 follow-up **P1.FU32, built (not accepted) 2026-10-19: when it was watched, in the played tick's tooltip** (user,
  2026-10-19: "hover over watched check should show a hint when it was watched"). Web only, on `feat/watched-hint` from
  `main-stubs`; no upstream file touched (mounted in the mod's `ModApp.tsx`), so the patch surface is unchanged. Hovering
  upstream's played tick on a card, a list row's or the detail page's Played button, or the Watched button of a card's hover
  menu shows `Watched 12 Oct 2026, 9:41 pm` (the user's `LastPlayedDate`, in the date locale); a played item with no date says
  `Watched`; series, season and collection ticks are left as they are (their own date is empty, and their episodes' latest would
  cost a request per card). One `GET /Items?Ids=` per page for the played ticks it shows (none on TV and phone, which have no
  hover), kept current by `UserDataChanged`. Rule in [UX.md](UX.md) §5.7; code `integration/watchedHint.ts`. First look on
  local environment bravo (Chromium, desktop): movie and episode cards, a React library grid's card, season-page rows, the
  episode and movie Played buttons; Home and the Shows grid 0 extra requests, the Movies grid and the season page 1. **Not
  run:** real Chrome, the phone and TV layouts, a placeholder (missing-media) item, a large library, Codex review.
- Small web follow-ups of 2026-10-24, **built (not accepted)**, web only, on `fix/row-cursor` from `main-stubs` (so both lines
  carry them); no upstream file touched. **P1.FU33** (user: "Episodes list view when hover over poster no hand icon, as everywhere
  else"): on a computer upstream draws a season's episode rows with no row action (`.listItem[data-action=none]`, the arrow), yet
  their image opens the episode; an additive rule in `integration/placeholderPage.scss` gives such an image the hand, an image with
  no action keeps the arrow; phone and TV rows were already links. **P4.FU18** ("Shows page - I click download and by default
  should be selected 'All Seasons'"): the release picker opened from a series page or a series card starts on All Seasons (it
  started on the non-selectable *Choose what to search for* and searched nothing); a season page keeps its season, an episode
  page its episode ([UX.md](UX.md) §9). **P4.FU17** ("update dropdown with profiles to contain more detailed information"): the
  Grabbing step's and section's Default quality profile options show the Quality Profiles row's summary under the name
  ([guides/quality-profiles.md](design/guides/quality-profiles.md)). **P4.FU19** ("As for quality profiles see more about it
  here", on the picker's native profile list): the release picker's Quality Profile becomes the same two-line MUI menu, drawn
  like the scope switch, choosing as before. **P7.FU9** ("replace http://host:9696 with clickable
  http://prowlarr:9696", "add inside API Key field … Key Page and link to prowlarr"): the Prowlarr address's example fills the
  field, and the empty API key field links to `<address>/settings/general` while the address is a URL
  ([guides/settings-field.md](design/guides/settings-field.md), UX §12.1). Checked on local beta (items line) in Chromium headless
  only; **not run:** real Chrome, the TV layout, any runner, Codex review.
  **P4.FU20, built (not accepted) 2026-10-24: library-found titles take releases that carry their ids, and come back after a
  delete** (user 2026-10-24: every UA. utp.to release for The Matrix (1999) on alpha refused with "The indexer reports a
  different title identity"; "keep the TVDB rule"). Owner: Phase 4. An entry made when Jellyfin first saw a file kept the
  folder name, no IMDb id and no release date, so the evaluator counted a release's IMDb id as a mismatch and the placeholder
  plan counted the movie as unreleased (a delete in Jellyfin never brought it back). Now a provider id is a mismatch only when
  both sides know it; a movie release carrying a TVDB id is a series (Teen Titans and The Matrix Reloaded share TMDB id 604).
  Reconciliation fills what an entry lacks from the Jellyfin item (the name while the title is still the folder name, IMDb id,
  year, release date, overview, runtime); existing entries get it on the next reconciliation pass, new ones on Jellyfin's
  first metadata update, which now counts as a change. A movie with no release date but an earlier year counts as released
  (stubs line; the items line had it), and a title already in folder form is not tagged twice. Plugin main-stubs `b0b59c5`
  `fdf6a9d`, main-items `0789cb0` `f1b94aa` (the items line carries its own copy). Phase 2/3/4/5 suites pass on both lines;
  live on bravo (Prowlarr utp.to, delete repair) on both. **Not run:** real Chrome, full matrix, Codex review.
  Then (user 2026-10-24: "for TMDb can you add to compare TV show or Movies so no confusion?") a release's TMDB id is
  compared only when the release is the same kind as the entry: the kind comes from a tvdbid, the Torznab categories
  (2000s movie, 5000s TV, every `<category>` now read) and season/episode/pack markers in the name; a release the indexer
  lists as the other kind is refused ("The indexer lists this release as a TV series, not a movie." and the reverse) even
  with an equal TMDB number; series now compare TMDB ids too; an undecided kind keeps the old comparison. Plugin main-stubs
  `ebebff3`, main-items `b451577`; Phase 4 and 6 pass on both lines.
  Then (user 2026-10-26: "you telling me that The Matrix is only available in utp.to?") an entry made from a folder name kept
  "The Matrix (1999) [tmdbid-603]" (beta): its file was gone before the fill could run, placeholders are never observed, and every
  text-only indexer answered the decorated query with nothing. A provider tag (`[tmdbid-…]`, `[imdbid-…]`, `[tvdbid-…]`,
  `{tmdb-…}`) is the only sign of a folder name (`ImportNaming.TitleOf`; "Dune (2021)" is left alone): the fill also renames a
  title that still carries one, and a release search never sends a tag (a movie drops the year too, which its query adds anyway;
  a series keeps it). A placeholder-only entry made from a tagged folder keeps showing its tagged name until its file returns; its
  searches are clean. Plugin main-items `fix/entry-folder-title-items` `c63c7b6` `51376f3`. Codex GPT-6.1 Sol high: two rounds; the clean-up pass that caused the
  remaining findings was removed. Phase 2/4 pass on both lines; live on beta The Matrix searches every text indexer again.
  **Not run:** real Chrome, full matrix. Built (not accepted).
  **P4.FU21, built (not accepted) 2026-10-24: a season's and a series' total download in its header** (user 2026-10-22: "Season
  total is good too but apply new download state text"; 2026-10-24: "keep B", "yes add series page total"; the design session's
  proposal, artifact <https://claude.ai/artifact/B6Ro1yXbYBfvpGWNiYgck4>, [design note](design/season-total-download.md) with its
  page and screenshots; [UX.md](UX.md) §3.3; guide [download-state-mark.md](design/guides/download-state-mark.md) *Where it sits*,
  *Text*). Owner: P4.FU6's ring family. Web only, no plugin change: the queue rows already carry the bytes, sizes, time left and
  each pack episode's progress. On the native and the mod's season page and on the native series page
  (`components/SeasonTotal.tsx`, mounted by `NativeEntryDetails` and `EntrySeasonDetails`; `seasonTotal.scss`): a non-button
  `span.jfmod-seasonTotal` in upstream's action row after Get a Release (its header button names `jfmod-seasonTotal` in `before`)
  and before Favourite, holding the row-size ring and `N of M episodes · <state text>`; on the phone the figure is a centred line
  under the row (`.jfmod-seasonTotalLine`). The whole figure is treatment B (P4.FU15): text colour, 600, Inter, tabular figures,
  queued and stalled at 75 %, no "Downloading" word, no animation. The total is `batchProgress` in `constants/queue.ts` (beside
  `aggregateProgress`, which the cards keep unchanged): M every episode of the season (or of every season) a queue row names (a
  pack once per episode, a finished one by a row still listed), N those in the library, failed and blocked left out, the percent
  bytes over the batch when every size is known else the plain mean, the longest time left of the torrents downloading, the
  liveliest kind; the tooltip adds the breakdown, by state on a season (`2 done, 4 downloading, 2 queued`) and by season on a
  series (`Season 1: 3 of 8 · Season 2: 2 of 8`). Never a control or a stop, an administrator's included (P4.FU16's client link
  is not on it). The mod's own page for a series with no Jellyfin item keeps its raised buttons and has no total. Gate 1 (first
  look) on local environment charlie (Jellyfin 12.0.0, web `main-stubs` `b22ddee0c8` plus this slice, plugin `main-stubs`
  `fdf6a9d`), Chromium headless, intercepted queue answers for Peep Show: the native Season 1 page, the mod's Season 2 page and the
  series page, queued, downloading, importing, mixed and none at desktop 1440, phone 360 and TV 1920×1080, dark and light. Row
  order Play, (Trailer,) Shuffle, Played, Get a Release, total, Favourite, More; the TV's focus skips the total; the series
  tooltip reads `Downloading · 53% · 3 h 20 min left · 4 MB/s · Season 1: 1 of 2 · Season 2: 2 of 6`. Not run: real Chrome, the
  TV at 1280×720, a live download, the full runner matrix, Codex review.
  **P2.R7 follow-up, built (not accepted) 2026-10-24: a binding outside every library root is dropped and never fallen back
  to** (user 2026-10-24: "start the Peep Show stale data fix"). Owner: Phase 2 (reconciliation), with the delete repair of
  P1.FU29/P4.FU12. A binding under a root the library no longer has (local beta: Peep Show under `/data5/TV Series`, removed
  as a library path while its files stay) could never be proven absent, so it was kept and, after Peep Show was deleted in
  Jellyfin, the delete repair fell back to it: the entry stayed on disk through a gone series, two episodes pointed at gone
  items and the series page hid them, no placeholders came back. Now a binding outside every current location of its
  library is dropped by the post-scan absence check and by the delete repair of its title even when its file still exists
  (only the row; no file is touched), and the delete repair never falls back to a copy whose Jellyfin item is gone. This
  replaces P2.R6 acceptance item 4's direct existence check for files outside the current locations; files under a current
  root keep the old proof rules. Plugin main-stubs `0c54488`, main-items `c237796`; Phase 2/3 (macOS) and Phase 5 (Linux)
  pass on both lines, new checks fail before the fix; live on local echo on both lines. An env's next library scan cleans
  existing stale bindings. **Not run:** browser check of the series page, the Pi, Codex review.
  **P4.FU22, built (not accepted) 2026-10-24: Russian and Ukrainian tracker names match by title words and year, full
  discs are refused, and a Blu-ray rip is labelled as a rip** (user 2026-10-24: every RuTracker release for Inception (2010)
  refused as a title mismatch). Owner: Phase 4. RuTracker, Kinozal and Mazepa put a local title first (`Начало / Inception
  [2010, США, …, UHD BDRemux 2160p]`), so the parsed title never matched. When it does not, the evaluator now looks for the
  entry's title or original title as whole words anywhere in the name (bounded by the start, a bracket, a slash or a leading
  article before it, and the end, a bracket, a slash, a year or a season or episode marker after it); a film's year is the
  first one after the title, and a run of years is a collection and refused. Provider-id rules are unchanged and still win.
  Season forms `S1E1-6 of 6`, `Сезон: N`, `Серии: A-B из C` are read. A pixel resolution wins over UHD/4K; a full Blu-ray
  disc (BD25/50/66/100, Full BD, BDMV, ISO, BR-DISK, COMPLETE BLURAY) is source `disc` and refused with "Full disc releases
  cannot be imported."; BDRip, BD-Rip and BRRip stay in the Blu-ray tier but carry their own word (`parsed.rip`), which the
  picker shows instead of "Blu-ray", and a full disc reads "Full Disc" (web `ReleaseRowParts.tsx`, `constants/quality.ts`,
  [guides/quality-profiles.md](design/guides/quality-profiles.md), [UX.md](UX.md)). Plugin main-stubs `731b1e1`, main-items
  `d8c6804`; web main-stubs `9cf758429c`, main-items `89b02c201c`. Phase 4 (with its new real-tracker-title scenario) passes
  on both lines in the Linux SDK container; web typecheck and eslint clean on both. Live on local alpha (stubs) and beta
  (items), Inception (2010): RuTracker 27 rows, the 19 named `Начало / Inception [2010` none refused for the title (7
  eligible, 10 without a readable resolution, 2 full discs), the 8 for other titles (The Cobol Job, Extras, HBO First Look)
  refused for the title; all 50 BDRip/BRRip rows across indexers labelled as rips. **Not run:** the picker in a browser, real
  Chrome, the Pi, Codex review.
  **P4.FU23, built (not accepted) 2026-10-24: an indexer gets 60 seconds for its queries** (was 20). Owner: Phase 4.
  `TorznabOptions.Default` covers all of one indexer's queries and pages; indexers behind Prowlarr (1337x through
  FlareSolverr, RuTracker) take 10 to 22 seconds a query, since Prowlarr reads paced pages and queues every client's query
  behind the one before, so a title that needs its fallback query ran out of time and came back partial. Plugin main-stubs
  `d8037cc`, main-items `89b16f1`; Phase 4's new slow-indexer scenario (two 12-second queries under the production bound)
  passes on both lines. **Not run:** the Pi, Codex review.
  **P4.FU24, built (not accepted) 2026-10-25: the release picker shows releases as indexers answer** (user-approved design,
  2026-10-25, without the small ring in the status line; workspace `reviews/progressive-results/` DECISION.md and mockup;
  [UX.md](UX.md) §9). Owner: Phase 4 (the picker and the progress side channel). Plugin: each indexer that answers stores the
  ranked rows so far (blocklist read before the fan-out) as a snapshot under the search id fixed at the start, and
  `GET /Releases/Progress/{key}` returns it as `search` with its grab availability; the final snapshot replaces it under the
  same id, so the existing grab path (`searchId` + `releaseId`) takes a row before the slowest indexer is done. Web
  (`ReleasePickerDialog.tsx`, `releasePicker.scss`): the rows replace the searching block once any indexer has rows; the status
  line reads `N releases so far · waiting for …` (names in `#74c9ec`, `#0277bd` on the light theme); rows grab while others ask; a late indexer's rows carry
  `.jfmod-releaseItem--arrived` (a primary left edge fading over 2 s, no tint; user 2026-10-25 first look), only the
  release list scrolls (`.jfmod-releaseScroll`; header, choices, notice and status line stay at the top); the hovered (after the pointer moved) or focused
  row keeps its screen place; the final answer wins and the finished state is unchanged. Phase 4 checks a fast indexer's rows
  are readable from the progress and grabbable (then cancelled) while a slow one still asks (passes in the Linux SDK
  container). Plugin `feat/progressive-results` `5a4b095`, web `feat/progressive-results` `4393c30ad9` `eca633e10c`, both from `main-stubs`;
  items line `feat/progressive-results-items` from `main-items`: plugin `c6e72ba`, web `77a0d021a3` `12fd0c9e81` (cherry-picks); Phase 4
  passes on both lines in the Linux SDK container. Gate 1 (first look) on local alpha, approved 2026-10-25 with two changes
  (edge-only mark, list-only scroll; follow-up commit). Gate 2: alpha (stubs, bundle `e14b1d27ffbd`) and beta (items, bundle
  `f1a839687682`), Inception (2010): Playwright Chromium laptop 1280×860, phone 390×844 and TV 1920×1080 in dark and light, and
  real Chrome laptop dark and light, 16 runs, all checks pass (first rows replace the block, status and asking colour, no
  partial line while asking, edge-only arrival, the hovered or D-pad-focused row moves under 0.5 px while the Quality Profile
  stays put, finished status, one search id); on each environment Add was pressed on the rows so far 1.7 s before the search
  ended, held (202) and cancelled during the hold, nothing sent, `/Grabs` empty. Progress was replayed to the page at stretched
  timing (the server's own answers) so each state could be checked. **Not run:** the TV at 1280×720, a real TV or phone, the Pi. Codex GPT-6.1 Sol high: approve with fixes, three
  P2s fixed in follow-up commits (Progress rechecks on every poll that the requester can still read the entry, episode and
  pack episodes, else the concealed 404, with a mid-search check in Phase 4; the rows so far reach screen readers through the
  live region; a focused Rejected toggle is kept in place), and the fix delta approved; Phase 4 and the affected browser runs
  re-passed. The waiting names use `#0277bd` on the light theme (4.8:1 on white; user 2026-10-25). Room is left for the Sources control
  in the title row (a later task).
  **P4.FU25, built (not accepted) 2026-10-25: the release picker's Sources and each indexer's colour** (user-approved design,
  2026-10-25, finished state F1, and the searching ring recoloured the same day; design note
  [release-picker-source-filter.md](design/release-picker-source-filter.md) Revisions 2, 5 and 5b, mockup
  [release-picker-sources-dot.html](design/release-picker-sources-dot.html); [UX.md](UX.md) §9;
  [guides/release-picker-sources.md](design/guides/release-picker-sources.md), [guides/indexer-colour.md](design/guides/indexer-colour.md)).
  Owner: Phase 4 (the picker and its search). Plugin: `AcquisitionIndexer.ColorIndex` (migration `IndexerColours`, forward-only:
  the indexers already there get the palette in priority-then-name order), given on first save as the least used of eight and
  kept; returned in `GET /Settings/Indexers`, every search's and progress line's `indexers[]` and each candidate
  (`indexerColorIndex`); `GET /Releases` takes optional repeated `indexerIds` and asks only those enabled indexers (409
  `no_chosen_indexers` when none is). Web: the funnel icon first in the title row with its corner dot and the train, the checklist
  (untick hides, tick-in asks alone and merges, new searches ask the ticked, remembered per browser), the status line's
  `N of M sources`, the ring's segments and lines in indexer colours, the colour before each indexer's name in both settings
  pages. Phase 4 checks the colours across adds, a removal, a wrap and a restart, and that `indexerIds` asks only those
  indexers. Plugin `feat/picker-sources` `11b74cb`, web `feat/picker-sources` `044e572b5e`, both from `main-stubs`; items line
  `feat/picker-sources-items` from `main-items`: plugin `9fa10a3`, web `a1a1f169e9` (cherry-picks). Phase 4 passes on both lines
  in the Linux SDK container. Gate 1 (first look) on local alpha, laptop dark, `reviews/picker-sources/first-look/` in the
  workspace; the user then asked for gate 2 without waiting (2026-10-25). Gate 2: alpha (stubs, bundle `9eb2724920c3`) and beta
  (items, bundle `0e3a20140e8d`), Inception (2010) Get Another Quality: Playwright Chromium laptop 1280×860, phone 390×844 and TV
  1920×1080 in dark and light, and real Chrome laptop dark and light, 16 runs, all checks pass (ring and line colours, the
  train, the F1 red dot, the icon's place, the checklist's order, colours, ticks and states, untick hides rows and counts
  `6 of 7 sources` with a grey dot and no request, re-tick restores, focus back on the icon, on the TV arrows and Enter in the
  menu, on the phone the menu full width; laptop: a narrowed new search sends six ids, a tick-in sends one and its rows join,
  the settings swatches); reduced motion shows the still blue dot on both. Progress was replayed at stretched timing (the
  server's own answers). Fixed during gate 2: the checklist now focuses its first line on opening (MUI's MenuList props reach
  the item), which the TV needed. `reviews/picker-sources/gate-2/` in the workspace. Codex GPT-6.1 Sol high: approve with fixes,
  six P2 and one P3, fixed in follow-up commits (the held grab's row stays when its source is unticked; a ticked-in indexer's
  rows show and grab without the search's own; a saved choice that leaves none ticked ticks the first; colours are given under
  the insert's write lock and ignore indexers removed in the same save; the promise that a re-added indexer gets its old colour
  back is dropped; the lead changes colour without a transition); the fix re-review found one more P2 (a held rejected row of a
  ticked-in indexer lost its Cancel when the search caught up: the Rejected group now closes only when a new search starts),
  fixed, and that delta approved. **Not run:** the TV at 1280×720, a real TV or phone, the Pi.
  **P4.FU26, built (not accepted) 2026-10-25: a script and how-to that let users make Prowlarr's 1337x searches fast**
  (user 2026-10-25: "a script or instructions how to change it, so users can go and fix it"). Owner: Phase 4. Prowlarr's
  official 1337x definition reads four keyword pages three seconds apart (10–12 s a search, more through FlareSolverr).
  Plugin `scripts/prowlarr-1337x-fast.sh` writes `Definitions/Custom/1337x-fast.yml` from the user's current official
  `1337x.yml` (id `1337x-fast`, name `1337x Fast`, keyword pages 2–4 render page 1, which Prowlarr skips; RSS unchanged;
  stops if the expected page pattern is missing), switches every `1337x` indexer through the API (sets `definitionName`
  and the hidden `definitionFile` field, keeps id, name, tags and settings), times one search before and after;
  `--restore` switches back and removes the file; idempotent; the API key comes from an env var, a file or `config.xml`,
  never the command line, and never shows in a trace or through a `.curlrc`. A new Custom file loads without a restart; a
  changed one needs a restart (the script says so at once). How-to `docs/prowlarr-1337x-fast.md` (why; costs: the first
  20 results under the indexer's sort, newest first by default, with seeders/desc and Disable sorting unchecked as an
  option, and no automatic definition updates for 1337x; script; manual UI steps; undo), linked from the README. Plugin
  `feat/prowlarr-1337x-fast` `3b8c359` from `main-stubs`, items line `532509e` (cherry-pick) from `main-items`. Tested on a
  throwaway local Prowlarr 2.6.5.5623 with FlareSolverr: "the matrix" 80 rows in 9.2 s → 20 rows in 2.9 s, RSS still 80
  items, restore leaves the indexer byte-identical, re-runs are no-ops. Codex GPT-6.1 Sol high: approve with fixes (three
  P2, two P3: key tracing, atomic replace, sort wording, restart note, quoted undo line), then one more P2 (the temporary
  file is reserved with `mktemp` and only this run's file is cleaned up) and P3 (Disable sorting), all fixed by amending;
  final delta approved. **Not run:** the Pi or any household Prowlarr, Radarr/Sonarr app sync after the switch, the manual
  UI path in a browser.
  **P4.FU27, built (not accepted) 2026-10-25: Settings and the picker mark an indexer on Prowlarr's slow default 1337x
  definition** (user-approved design 2026-10-25, revision 3 with the label on the title line and casing A; workspace
  `reviews/prowlarr-slow-hint/` index.html and DECISION-PENDING.md; [UX.md](UX.md) §9;
  [guides/buttons-and-row-actions.md](design/guides/buttons-and-row-actions.md) *A warning on a row's title line*,
  [guides/release-picker-sources.md](design/guides/release-picker-sources.md)). Owner: Phase 4 (the Prowlarr sync's indexers,
  the picker's Sources), with P4.FU26's how-to as the link. Plugin: the sync stores each synced indexer's Prowlarr
  `definitionName` (`AcquisitionIndexer.ProwlarrDefinitionName`, migration `IndexerDefinitionNames`, forward-only, one nullable
  column filled by the next sync) and reads it again on every sync without counting an update or re-verifying;
  `GET /Settings/Indexers` returns `slowSetupHowTo`, the how-to's address, for definition `1337x` and null for `1337x-fast`, any
  other definition and manual indexers. The address is one constant, `ProwlarrSync.SlowSetupHowTo`, which names
  `main-stubs` (`docs/prowlarr-1337x-fast.md` is not on `master` yet): **switch it to `master` when this line is released.**
  Web (`components/SlowSetup.tsx`, `slowSetup.scss`): Settings rows read `EN. 1337x ⚠ Slow setup · How to speed it up` on the
  name's line (0.85em, 0.5em after the name, never breaking inside, moving under a long name as one piece), the link opening the
  how-to in a new tab; the checklist line reads `EN. 1337x ⚠ slow setup`, a link with tooltip "How to speed it up" that opens the
  how-to without toggling the line and is no focus stop (Enter always toggles). Amber `#f2b01e` dark, `#7a5000` light and Apple
  TV; on the TV's focused checklist line (primary fill) the label takes the line's dark ink (about 1.5:1 in amber; not in the
  mockup). The Dashboard page draws the same group in the name's `strong` (inline SVG glyph). The Phase 7 Prowlarr suite (it
  holds the Prowlarr stand-in; Phase 4 has none) checks `1337x` is flagged, `1337x-fast` and a manual indexer are not, a sync
  after the definitions swap flips them with no update, no new revision and no re-verification, and the column in SQLite.
  Plugin `feat/slow-setup-hint` `b0141b7` from `main-stubs`, items line `feat/slow-setup-hint-items` `2babd05`; web
  `feat/slow-setup-hint` `eb88dd3313` from `main-stubs`, items line `a89e4923e5` (cherry-picks). Phase 7 Prowlarr and Phase 4
  pass on both lines in the Linux SDK container. Live: alpha (stubs, bundle `a6467a71567e`) and beta (items, bundle
  `fd283fcbba4f`) sync `definitionName` from the Pi's Prowlarr (EN. 1337x `1337x-fast`, so none is flagged live); the flag was
  staged in the browser (the Settings answer passed through with `slowSetupHowTo` set for EN. 1337x). Gate 1 (first look) on
  alpha laptop dark, then gate 2 without waiting (user away, coordinator's instruction): Playwright Chromium laptop 1280×860,
  phone 390×844 and TV 1920×1080 in dark and light, and real Chrome laptop dark and light, on both, 16 runs, all checks pass
  (label only on the flagged indexer in the React rows, the Dashboard page and the checklist; computed amber, sizes and glyph;
  link href, `_blank`, `noopener`; clicking the checklist label opens a new page and leaves the line's tick; clicking the line
  toggles; keyboard and D-pad Enter toggles and the label never takes focus; a long name on the phone moves the group under the
  name; no page errors). Codex GPT-6.1 Sol high: approve with fixes, one P2 (the checklist link was still a D-pad stop:
  `shell/dpadModals` counts every `a[href]`, so Right on the flagged line reached it and Enter opened the how-to; a pointer press
  could leave focus on it), fixed in a follow-up commit (`data-jfmod-dpad-skip` left out of the D-pad's candidates; a press keeps
  focus on the line; middle and Ctrl/Cmd clicks still open the link natively); TV dark and light on both and laptop dark on alpha
  re-pass with Right/Left, focus-after-press and native-click checks added. Seen, pre-existing (not P4.FU27): on the TV, Right
  or Left on any checklist line moves focus to the menu itself. **Not run:** a real TV or phone, the TV at 1280×720, the Pi.
  The fix delta's re-review: approve. Seen, not fixed:
  `.jfmod-refused .jfmod-checkdesc` and `.jfmod-secret-pending` draw `#f2b01e` text on the light theme (1.6:1).
  **WR follow-up, built (not accepted) 2026-10-26: Add stays usable when the picker reopens on an active grab** (user report on
  beta: "I've cancelled the download and clicked Get a Release - + is disabled"). Owner: the release picker's added row (WR). A
  picker reopened while a grab is held or in the client follows that grab and found its row only by infohash; RuTracker rows
  carry a torrent file, so the search has no infohash and every Add stayed off with no tick, no X and no reason. The added row
  now falls back to the one row with the grab's title, indexer and size, only when exactly one row matches (Codex final review,
  2026-10-26: with two alike neither is marked); when the followed grab has no such row in the list (another profile, an
  unticked source, two alike), the status line keeps "This title already has an active grab." and the grab's block stays. The
  queue removal itself was correct. Web `fix/add-after-remove-items` `2645268492` `c8ce273efb`, plugin unchanged. Verified on local delta (Playwright Chromium, desktop: the
  bug before, the added row with its X after, Add again after removal, Cancel in the hold, the no-row reason). **Not run:** mobile,
  TV, real Chrome, Codex review.
  **P4.FU25 follow-up, built (not accepted) 2026-10-26: an indexer's failure behind an (i) in Sources, no red partial line, no
  sources count in the status line** (user-approved design, workspace `reviews/picker-failure-info/` revision 2, tooltip above the
  (i), "drop the sources part"; [guides/info-tip.md](design/guides/info-tip.md), [guides/release-picker-sources.md](design/guides/release-picker-sources.md)).
  A failed checklist line reads `failed` with an (i) after the name; hover shows the plugin's message (or the short reason) in a
  tooltip above it; a click, a tap or the TV's Enter opens the reusable `InfoPopover` (title, round Close, message; full width on
  the phone); the (i) never toggles the line; on the TV Right reaches it and Back returns to it. The red "Partial results" line
  and the status line's `N of M sources` are gone. Also the same day: the Sources button no longer clips the train, the checklist
  ticks are centred, the menu keeps its width while states change, the finished dot returns after re-ticking, and a failure reads
  as a short reason. Web `feat/failure-info-items` `5063f3b9e5`. Gate 2 on alpha and beta: Chromium laptop, phone, TV 1080 and 720, dark and light, and real
  Chrome laptop dark and light, 20 runs pass. **Not run:** Codex review, a real TV or phone. Codex final review fix (2026-10-26):
  the computer's keyboard reaches the (i) with Right, Left returns, Enter opens the popover, Escape returns to the (i); checked
  on the stubs line (local delta, Chromium laptop dark and light, TV 1080 dark), cherry-picked here unchanged.
  **P4.FU28, built (not accepted) 2026-10-26: the Queue page's State column as discs only, a seeding disc, every detail in a tip**
  (user-approved design 2026-10-26, "approve both"; workspace `reviews/queue-state-icons/`; [guides/download-state-mark.md](design/guides/download-state-mark.md),
  [guides/info-tip.md](design/guides/info-tip.md), [UX.md](UX.md) §3.3 and §10). Owner: Phase 4's ring family (P4.FU6) with Phase 5's
  queue page. Web only, no plugin change (the queue rows already carry the seeding ratio, time and goals), no migration. A seeding
  copy gets the ring family's up arrow at row size, its arc how far it is from release by the slower goal (`seedProgress`; full once
  the goals are met; releasing turns importing's segment; no motion); an administrator's seeding disc opens the client like a
  download's. The State column holds only discs: the held line, a blocked or failed reason, the seeding goals and a pack's episode
  problems move into the disc's tip, a MUI tooltip above the disc on the computer (one fact per line, then `Open <client>`), the
  reusable `InfoPopover` on a phone tap (state as title, the facts, the `Open <client>` link; the tap no longer opens the client),
  and lines under the disc on the TV, whose row stays one button. "Seeding until its goal is met." is gone. Web
  `feat/queue-state-discs` (from `main-stubs`) and `feat/queue-state-discs-items` (from `main-items`). Gate 2 on alpha (stubs) and
  beta (items) with `scripts/jellyfinmod-e2e/queue-state-discs.mjs`: the environments' own rows (alpha's Fawlty Towers pack and
  beta's Adolescence pack and The Matrix, all seeding) plus eleven staged states in the intercepted queue answer (held, blocked,
  failed, stalled, linking, unknown, a pack with a skipped episode, seeding at 19 %, goal met with release off, releasing, a
  blocked release); Chromium laptop, phone, TV 1080 and 720, dark and light, and real Chrome laptop dark and light, 20 runs pass.
  **Not run:** Codex review, a real TV or phone, a live downloading row (none was downloading during the run; staged ones covered it).
  Codex final review fix (2026-10-26): every computer disc is a Tab stop with its tooltip on focus (an unlinked one through its
  wrapper, `.jfmod-queueStateFocus`); checked on the stubs line (local delta, Chromium laptop dark and light, TV 1080 dark, phone
  dark), cherry-picked here unchanged.
  **P5.I7/I8 follow-up, built (not accepted) 2026-10-27: Remove from Queue deletes the downloaded files** (user-approved copy,
  workspace `reviews/queue-remove-delete/`). Withdrawn on 2026-10-26 after the final Codex GPT-6.1 Sol high review
  (`reviews/final-2026-10-26/codex-plugin.md`), then brought back by the **user's decision of 2026-10-27: "just use
  transmission api to remove the file"**: the deletion stays Transmission's own `torrent-remove` with `delete-local-data`, with
  no per-download folder and no plugin-side deletion. **Accepted risk (user, 2026-10-27):** another torrent in the same client
  whose files have identical names in the same folder can lose them, and the review's other P1s (incomplete folder and `.part`
  names, bind-mount aliases, the gap between the checks and the RPC) are not addressed by this decision. `DELETE /Queue/{id}` takes `deleteFiles`:
  only with `removeFromClient`, only for a torrent the plugin added (owner label) whose data is outside every library and has no
  second name (link count 1), and only while nothing of it was imported (no import of its grab or infohash recorded a
  destination, linked or bound; no seed release; for a pack none of its episodes); otherwise 409 `delete_not_allowed` with
  nothing changed. Two review P2s fixed: (6) the removed row's own infohash is always read from the client, so a failed,
  unimported torrent is no longer taken as gone and its files kept; (7) a torrent the client no longer has removes the row with
  nothing deleted and is checked before the eligibility checks, so it never answers `delete_not_allowed`, also while a seed
  release is still `removing` (its RPC went through, then timed out): `seed_release_in_progress` now applies only to a removal
  that deletes nothing, and a deleting one whose torrent is still there gets `delete_not_allowed` (Codex re-review 2026-10-27); and (P3 9) every
  refusal of a deleting removal is 409 `delete_not_allowed`. The Queue dialog offers "Delete the downloaded files" (ticked,
  indented 2.2em, only while the client option is ticked) for queued/downloading/stalled/failed rows; seeding rows say the
  seeding copy stays. Remove the Torrent (picker X, Cancel Download) deletes the files, with the new text; both Removes stay red
  under the pointer. Plugin `2108c01` `8c12687`, web `414a81443e`. Phase 5 passes on both lines in the Linux
  container (with a failed unimported row whose files are deleted, and an imported seeding row whose torrent was removed by
  hand: 200, row gone, nothing deleted). Live on local charlie with the real Prowlarr and the shared Transmission: a
  downloading row removed from the Queue page with Delete ticked, and a picked release removed with the picker's X after 90 s
  of downloading; both times the `.part` file, the folder and the torrent were gone (charlie reset afterwards). Deployed to
  alpha and beta; the dialogs checked there on intercepted rows (Chromium laptop dark), nothing removed. **Not run:** Codex
  review of the two fixes, the full dialog matrix (phone, TV, light, Chrome) on this build, TV 1280×720, a physical TV.
  **P5.I7/I8 follow-up, built (not accepted) 2026-10-29: one removal dialog whose buttons are the outcomes** (user on beta:
  "Remove and then 'Stop importing The Matrix (1999)?' also remove from torrent - confusing"; proposal workspace
  `reviews/queue-remove-dialog/`, approved "looks amazing"; D118–D124 and the build's decisions in
  `reviews/overnight-2026-10-28/DECISIONS.md`). Replaces Remove from Queue and Remove the Torrent everywhere (Queue page, picker X,
  Cancel Download, pending entry X): the row action names the outcome (Cancel Download, Remove, Stop Seeding, none while
  importing), each choice is a button with its result under it, the destructive one red and the safe one focused; Delete the
  Download only where the plugin's new `canDeleteFiles` says nothing of the download is in a library. Plugin: `canDeleteFiles` on
  administrators' queue rows by the removal's own test, and that test counts a recorded destination as imported only while a file
  is at that path (user, 2026-10-29: a link that failed left its planned destination, so a blocked download such as The Matrix's
  could never be deleted). Phase 5 suite: a blocked row with nothing at its destination is deletable and deleted; the download's
  own hardlink or another file there still refuses; seeding and partly imported pack rows report `canDeleteFiles` false. Gate 1
  (computer, dark) approved by the user ("looks great for me"); gate 2 on local bravo with real rows from the stand-ins
  (`scripts/jellyfinmod-e2e/queue-remove-dialog.mjs`): the four states on desktop, phone, TV 1920 and 1280, dark and light, 112
  checks each in Chromium and Chrome (TV: the sheet's Remove by D-pad, focus on the safe choice, Up and Down between buttons,
  OK and Back close it, focus back on the row; elsewhere back on the ⋮); the pending entry's X on a Replace ("Your 1080p file
  stays."), the episode page's Cancel Download on a pack and the picker's X (Keep, then a real Delete of the download), and a
  blocked Add whose file has a second name: the refused delete asks again without it and focus returns to the X, enabled.
  Phase 5 and 6 suites pass on both lines. Accepted by the user 2026-10-30 ("Queue remove dialog - accepted"). Adversarial Codex
  GPT-6.1 Sol high review (workspace `reviews/queue-remove-dialog/codex-review.md`): no server-side bypass, two P2s fixed: a
  pack counts as in the library only its linked, scanned or bound episodes and never promises that while its files can be
  deleted (a pack whose episodes all failed said "6 of 6 episodes are in your library and stay there" beside Delete the
  Download: failed before, passes after); the runner's live delete now proves the files were there, the client got
  delete-local-data and the files are gone. Re-run after the fixes: the dialog on every layout and theme, 176 checks each in
  Chromium and Chrome, and the openers with the live delete. Codex re-review approved with a P3, fixed: an episode blocked
  after its link (`binding_not_observed`, the hardlink kept) counts as in the library ("1 of 4" before, "2 of 4" after, on a
  rewritten Queue read: the plugin completes such an import within seconds). **Not run:** a physical TV.
  **P4.FU29, built (not accepted) 2026-10-28: Add on a release still seeding imports it again from the seeding copy** (user
  report on beta: The Matrix's 1080p row lost its + after Add and had it back on reopening; user decision 2026-10-28:
  "re-import from the seeding copy instead of re-downloading"). Owners: the grab (P4, `GrabService`) and the release picker's
  added row (WR). Cause: the earlier grab still owns the torrent's infohash while it seeds, so Add was refused with
  `duplicate_hash`; the picker then followed that finished grab as its added row, matched the hashless RuTracker row by title,
  read its seeding queue row as imported and drew the row as in the library with no +, every row off until reopened. Now the
  grab of such a torrent (same title, earlier grab accepted, not a pack, its import completed and none open, no seed release
  removing; a person's grab, not automation) starts a new import of the earlier grab instead (it holds the title while the
  import runs; the finished import's seed release closes as `reimported`, so the queue keeps one row), sends nothing to the
  client and answers 200 with that grab; and a refusal naming a finished grab no longer turns the row into an added or
  in-library row (`isLive` needs `active`). Not covered: a torrent still in the client that no grab owns any more (a row
  removed from the queue with its torrent kept by hand), which still fails with `client_torrent_exists`. No design change.
  Plugin `8a012b4` (stubs `19ea168`), web `11457eca9d` (stubs `72e4c4d371`). Phase 5 passes on both lines in the Linux container with a new scenario (added again
  after Delete Media: no torrent-add, the seeding file hardlinked again, one seeding row). Live on local bravo (Jellyfin 12.2,
  real Prowlarr, shared Transmission, a 829 MB 1337x row with no infohash): before, Add answered `duplicate_hash` and the row
  read in library with no +; after, Add showed Importing… and the movie was back in 3 s with no new grab and one queue row,
  twice; the + was the same on four opens (and a reload) during the download, after Delete Media, and on beta's The Matrix.
  Bravo reset afterwards. Deployed to beta (items) and alpha (stubs). **Not run:** phone, TV, real Chrome, a grab on the
  stubs line live, Codex review.
  **P6.M6 follow-up, built (not accepted) 2026-10-28: Replace for a movie's Get Another Quality** (user 2026-10-28: "There
  should've been two buttons + and replace instead of plus as upgrade should be supported"; decisions 1 and 2 of that day).
  Owner: P6.M6 (Get another quality), with the 2026-10-09 replace rule. A movie's rows offer Add and Replace, the episode
  pair as it is ([buttons-and-row-actions.md](design/guides/buttons-and-row-actions.md), no new design), only while
  `episodeUpgradesEnabled` is on; the switch keeps its key and is now labelled "Upgrade episodes and allow Replace" (Settings ›
  Automation and the Dashboard page). It now gates automatic episode upgrades and extra episode versions (unchanged) and
  Replace for packs, episodes and movies; movie upgrades still follow their quality profile. Replace removes every file the
  movie holds when the new file's import completes (`ReplaceTargets` fixed under the library lock; a file added later is
  never one), through the episode Replace's guarded removal (`RetentionExecutor.ReplaceVersionAsync`: per-file Keep,
  playback, sharing, retained downloads, the successor still bound, unchanged and played, title Keep read last); title Keep
  keeps every file, and the switch turned off before the import completes removes nothing. The search's `grab.heldFiles`
  names the count: "Replace 3 Files" and "Replace the 3 files of this movie?" ([API.md](API.md) *addVersion*). Phase 6 suite
  extended (modes, the refusal, the late switch-off, a three-file replace, Keep); Phase 5 passes unchanged. **Not run:**
  phone, TV, light, real Chrome, a real movie replace live, Codex review.
  **Re-import as another version (P4.FU29 with P6.M6, user 2026-10-28** on beta: Replace on The Matrix's seeding "BDRip 1080p,
  HEVC, 60 FPS" showed no progress, refused `duplicate_hash`; and "when replace download is done - it can be reused in get a
  new quality"): Add and Replace in Get Another Quality on a release this plugin still seeds for the title, whose library
  file is gone (deleted, or removed by a Replace), import it again from the seeding copy as another version, under every
  P4.FU29 guard; the earlier grab takes the request's mode, so Replace removes what the title holds once the copy is bound
  and Add keeps it. A copy whose file is still bound answers 409 `duplicate_hash` "This release is already in your
  library.". A Replace leaves the replaced file's torrent seeding, so it can be reused this way; once its seed release has
  ended it is an ordinary download. Live on beta: that Replace imported the seeding copy (no new torrent; 4 torrents
  before and after) and removed `v1.avi`, whose own torrent keeps seeding. Phase 6 covers +, Replace and the refusal from
  seeding copies a Replace removed.
  **Codex review 2026-10-28 (request changes, four plugin P1s; web clean), fixed:** (1) a movie's or an episode's Replace
  fixes its targets when the grab or the re-import is admitted (`GrabOperations.ReplaceTargets`, forward-only migration
  `GrabReplaceTargets`), so a version added while it downloads stays; a pack still fixes each episode's targets when its
  import completes (its accepted behaviour); (2) a replacement removes only the binding it chose, so a file bound again at
  that path (re-added from its seeding copy) is kept as `binding_changed`; (3) the switch is read at completion for every
  scope and again at the removal (`replace_disabled`); (4) the successor must have a video stream from its probe under the
  removal's locks, else the replacement waits and its 24-hour limit keeps the old files. An untracked version (one being
  imported) is waited out. Each P1 reproduced in Phase 5/6 with its fix reverted. **Codex re-review (request changes), fixed:**
  a movie's or an episode's pending replacement whose grab has no fixed targets (decided by an older build) is refused and
  removes nothing more (packs unchanged); turning Replace off takes the retention execution gate before it saves (order:
  settings gate, execution gate, library locks), so it waits for a removal under way and no later removal reads it on; and a
  pending replacement is refused for good once the switch is off, before any passing hold, so switching it on again never
  revives it. Each reproduced in Phase 6 with its fix reverted. **Final re-review (one new P1, fixed):** a grab's dispatch took
  the library lease before the settings gate, so with a switch-off waiting for a removal that waited for that library the
  three deadlocked; the dispatch now takes the settings gate first (one order everywhere: settings gate, execution gate,
  library locks), and a save takes the execution gate only when it turns Replace from on to off. Phase 6 runs the three at
  once behind a held library and they all finish; with the old order they never do.
  **P6.M6 follow-up, built (not accepted) 2026-10-28 overnight: the upgrade status and the track strip** (the user's picks
  2026-10-28: option 3 for "a title that already plays, with another copy on its way", strip B with the tightened lists of
  approach 1; overnight decisions D4-D13 and D27-D38 in workspace `reviews/overnight-2026-10-28/DECISIONS.md`; mockups
  `reviews/upgrade-status-options/` and `reviews/replace-upgrade-design/DESIGN.md` §2-3). Owner: P6.M6 (Get another
  quality and its versions). The detail page's Video, Audio and Subtitles are one strip of captioned segments; the Video list is
  as wide as the strip, Audio and Subtitles lists hang under their segment up to 34em, the subtitle list is 20em and scrolls,
  a track title that only repeats the language or marks is dropped and a long one is cut last; Back closes the open Video
  list. A new version on its way shows under the strip (inside the open Video list) as the pending entry: the ring with the +,
  quality and marks, the state and `· replaces 1080p` / `· another version` (failed `· 1080p stays`), the administrator's red X
  with the Remove the Torrent question (none while importing). Cards, rows, the Queue disc and the season and series headers
  draw the + for a new version; the totals count it apart (`1 new version · 60%`) and no longer count a finished torrent's
  episodes (the "3 of 4 episodes" bug); the Queue page reads `Replaces 1080p: 2160p Remux`; the picker's grab block says what
  happens to the current file; the picker's TV list has room for the Replace focus ring. Plugin: queue rows carry `mode`,
  a Replace's `replaces` (its grab's fixed targets with the resolution of their file names) and a pack episode's `held`
  ([API.md](API.md) *Mode and what a Replace removes*), no migration. Guides: [track-dropdown.md](design/guides/track-dropdown.md),
  [download-state-mark.md](design/guides/download-state-mark.md), new [pending-version.md](design/guides/pending-version.md).
  Branches `feat/upgrade-status-items` (beta) and `feat/upgrade-status` (alpha), not pushed. Checked on beta (laptop dark and
  light, phone, TV 1920x1080 and 1280x720 with the D-pad, Chromium and real Chrome; queue rows and the worst case staged in the
  browser, every write blocked) and on alpha (laptop dark, Chromium and Chrome); typecheck, lint, stylelint and the production
  build on both lines; Phase 5 and Phase 6 in the Linux container on both lines. **Codex review (gpt-6.1-sol high): request
  changes, four P2 and one P3, fixed in the feature commit:** once the new version is in the library the page loads afresh on
  the title's main copy, so upstream's sources hold it; the strip goes in the same render when no file is listed (it crashed);
  removing a pack whose episodes have started importing keeps what it downloaded and says so (D39; it was refused with
  `delete_not_allowed`); a queue answering 403 hides what was read before; a season card takes the + from its own episodes.
  Each reproduced in a staged browser check that failed before and passes after. **Codex re-review: three P2s left, fixed:**
  the reload after a download ends belongs to the page the controller was opened on (its own item id, not the address at mount;
  never once the viewer started moving on, or the page went away),
  it no longer depends on seeing the row as seeding (the page reloads whenever the re-read files differ from upstream's Version
  select, so a cancellation reloads nothing), and a queue that answered 403 keeps its rows hidden until a read succeeds again,
  through later errors too (cleared by the next successful read, no clock involved; second re-review).
  **Codex approved** after four re-reviews (`reviews/upgrade-status-build/codex-rereview4.md`; the third and fourth closed
  the reload's binding to the page the controller was opened on and the denial being cleared only by a successful read).
  **Full matrix on the final reviewed code passed** (2026-10-29, workspace `reviews/upgrade-status-build/final/`): on beta the 12
  staged fix checks and the detail page (real, worst case, every pending state), the card +, the season total, the Queue page,
  the episode page and the picker block, in laptop dark and light, phone, TV 1920x1080 and 1280x720 with the D-pad, in Chromium
  and in real Chrome; the stubs line on alpha in Chromium and Chrome. **Built (not accepted), waiting for the user's own check.**
  **Not run:** a real Add or Replace end to end with the pending entry live (beta's own downloads were only read), a physical TV.
- Whole-codebase review fixes (all 60 findings, 42 plugin and 18 web): **released** 2026-10-03 as 0.1.0.0 (see
  [`PHASE7.md`](PHASE7.md), *Release 0.1.0.0, republished with the whole-review fixes*). Codex GPT-6.1 Sol high approved
  both repositories (plugin `a48f857..abeffb7`, web `d49d215b4b..1924001186`, squashed from 77 and 37 fix commits);
  live acceptance on 28096 in Chromium, Chrome and the mobile viewport; all 13 suites and the image test on the Pi.
  0.1.0.0 ships detach and keep: nothing deletes downloaded files automatically. **Deferred to the next version
  (user, 2026-10-02):** a manual "remove unused downloads" tool; a first implementation was withdrawn after four
  Codex rounds kept finding serious defects in its delete code, and is kept locally at
  `refs/keep/cleanup-button-20261002` in both repositories for its own design and review.
- Settings area design fix and the Dashboard drawer entry (2026-10-07): **released** as 0.1.0.0, index
  `sha256:bae873702b5cef2f486512349adb75dafe8d3dc99904dad0b767ef5ca251d667`, from plugin `e44e05f` and web `67c91a5a59`
  (bundle `a21c898e2a4c`). Explicit button variants and working row spacing in `/catalog/settings`, the wizard and the
  Home banner; "JellyfinMod" under Plugins in the Dashboard drawer. Codex approve with nits; settings design runner
  354/354 on Chromium and Chrome on 28096 (see [`PHASE7.md`](PHASE7.md), *Settings area design fix*). That index is
  superseded by the 2026-10-08 republish below and stays the rollback target.
- Settings buttons as three kinds (red destroys, blue is the view's main action, grey the rest, all the size of Save) and
  icon actions in a secret's box (2026-10-08): **released** 2026-10-08 as 0.1.0.0, index
  `sha256:5c81e4839c152cc00fd47f30cd4eccb1b43a87d5fe50bff647c7f48d384a5927` (web `3364b4da43`, bundle `e5ea8cf933aa`;
  plugin `f7c274c`) — merged at plugin `master` `a11d585` and web
  `jellyfin-mod` (code `4d124d9f5c`); Codex approve after four re-reviews; settings design runner 688/688 on Chromium and
  Chrome on 28096 (see [`PHASE7.md`](PHASE7.md), *Settings buttons: three kinds*, and *Settings buttons, row icons,
  Title Case and the settings fixes, republished*).
- Settings list rows as named icons and Title Case in both settings pages (2026-10-08), with the TV focus fixes: **released** 2026-10-08 as 0.1.0.0, index
  `sha256:5c81e4839c152cc00fd47f30cd4eccb1b43a87d5fe50bff647c7f48d384a5927` (web `3364b4da43`, bundle `e5ea8cf933aa`;
  plugin `f7c274c`) —
  merged at plugin `master` (`f7c274c`) and web `jellyfin-mod` (code `d456ab5263`); Codex re-review 2 closed every product finding
  (its one remaining finding was in a runner, fixed without another round); settings design runner 810/810 on Chromium and Chrome on 28096. Rule in UX §12.1. Released in the 2026-10-08
  republish (see [`PHASE7.md`](PHASE7.md), *Settings rows as named icons*).
- Settings polish (2026-10-09/10: Test icon states as the gauge glyph, the TMDB token as one field with Save, hover, spin
  arrows, aligned Dashboard fields, timed scrolling diagnostics): **built (not accepted)** on `fix/settings-polish` of both
  repositories (not merged); Codex fix-delta re-review waits for the usage reset (see [`PHASE7.md`](PHASE7.md), *Settings
  polish*).
- Settings partial save message under the ES5 build and the Prowlarr row's wrap on a phone (2026-10-08): **released** 2026-10-08 as 0.1.0.0, index
  `sha256:5c81e4839c152cc00fd47f30cd4eccb1b43a87d5fe50bff647c7f48d384a5927` (web `3364b4da43`, bundle `e5ea8cf933aa`;
  plugin `f7c274c`) — a stale retention save
  said "The request failed." with no Reload; web fix `48c68b4803` on `jellyfin-mod`, Codex approve, `settings-area` 35/35
  on Chromium and Chrome on 48096; `settings-design` 836/840 on both there, the four failures outside the change (stopped
  TMDB stand-in; the Prowlarr row's mobile wrap), accepted by the user's decision to merge without waiting for 18096.
  The wrap is fixed by `807ef4bff5` (with the runner follow-ups, `643679b40a`): `settings-area` 39/39 and
  `settings-design` 828/828 on Chromium and Chrome on 48096 with its TMDB stand-in. Released in the 2026-10-08 republish (see
  [`PHASE7.md`](PHASE7.md), *Partial save message under the ES5 build*).
- Resolution tier by width and height (2026-10-08): **released** 2026-10-09 as 0.1.0.0, index
  `sha256:9c3525549ed611922384b4a22bb260578282ba7e14c5d26918e0baed651a3970` (plugin `cb5c6f9`, web bundle `e5ea8cf933aa`
  unchanged) — a version's resolution is the larger of its width and height tiers on Jellyfin 12's boundaries (a 3840×1600
  file read "1080p" by height alone); version rows and retention's ranking share the rule. `PhaseSixIntegration` covers it
  over HTTP; live on 18096, Fleabag S1E1 and Tokyo Vice S1E1 read 2160p and Foundation S3E1 and Pachinko S1E3 read 1080p,
  as stock does. Codex approve, no findings (see [`PHASE7.md`](PHASE7.md), *Resolution tier fix, republished*).
- 0.1.0.0 detail page design fix: **built (not accepted)**. The user rejected the released episode and movie
  page design and dictated a new one on 2026-10-07 (header *Get a release* icon, the Video row as the file chooser,
  per-file history, a countdown badge on the Played tick, the file-less page's raised button, the episode window in
  the stock More menu). A fix of the released page, framed like the settings design fix, on `fix/detail-page-design`
  in both repositories; design record, acceptance checklist and evidence in
  [design/episode-page-design-spec.md](design/episode-page-design-spec.md); the page is described in
  [UX.md](UX.md) §7, §7.2, §8 and §11. A candidate for republishing 0.1.0.0 once accepted; the user decides.
  Live checklist on 18096, 2026-10-08: passed in Chromium and real Chrome except the queue line during a grab (NOT
  VERIFIED, no download client on 18096); waiting for the user's acceptance and rulings on three flagged choices.
- V1 — versions on Jellyfin 12: **accepted** 2026-09-28 (rows 1–21 live on 28096 and 48096, Chromium and Chrome;
  Codex re-review of the final plugin delta `1e56db4..a48f857` with no findings, web passed re-review 3); merged at
  plugin `master` `a48f857` and web `jellyfin-mod` (V1 code `2580d5d67d`, plus these status notes), still 0.1.0.0.
  Owner of all version behaviour, including Phase 5/6's version rows (see [`V1.md`](V1.md)).
- webOS performance: postponed by the user until further notice (research in the workspace brief
  `research-webos-targets`).

- **Phase 2 — reconciliation.** Match entries to existing Jellyfin items by provider id; backfill
  the existing library, then maintain bindings as media changes. Phase 1 already supplies the
  minimum lookup needed to avoid duplicate discovery results. See [`PHASE2.md`](PHASE2.md) for
  the remaining R1–R5 tasks: repeatable backfill, ongoing sync, missing-media handling and
  per-user state checks. No downloads or file deletion in this phase.
- **Phase 3 — retention.** See [`PHASE3.md`](PHASE3.md) for T1–T6: watched-user policy,
  eligibility/protection checks, recoverable reclamation, daily task, admin-only Keep and
  countdown UI. Expiry is automatic unless disabled, including manual task runs. Preserve seed
  goals and distinguish unlinked size from freed disk space. The refinement recommends no STRM
  placeholders. The accepted watched-user setting is All users (default), Selected user, or
  Any user; other proposed defaults are identified in the refinement.
- **Phase 4 — indexers and manual grab.** Torznab (`t=caps` first), release parsing, quality
  profiles, scoring; qBittorrent first. **Do not port Sonarr's or Radarr's parsers — they are GPL-3.0
  and Jellyfin is GPL-2.0-only.** MIT references, or regexes written against their test cases.
  Web: release picker dialog, rejected releases listed with reasons, raw release title always visible.
  **Correction (review 2026-09-18):** the task breakdown is [`PHASE4.md`](PHASE4.md). "qBittorrent
  first" conflicts with Phase 3, whose seed protection reads Transmission only; the download
  client is open question 6 (prior-H4c, medium, verified).
  **Accepted 2026-09-20/21 (PHASE4 user decision 7):** on text-only indexers a release matched on
  parsed title and exact year is a manual-grab candidate with `match.identity == "title"`;
  automation takes it only from an indexer with `automateTitleMatches` on (default off). This
  replaces the A1 rule that `q`-only rows are always `identity_unverified`. Implemented on
  plugin `master` (`474bd91`).
- **Phase 5 — import pipeline.** Watch the client, hardlink into the library under the version
  naming convention, targeted scan, bind the item id. Honour seed goals. Web: `/catalog/queue`, the
  only new route in the design.
  **Proposed (review 2026-09-18, not user-approved):** make ownership of the seeding copy explicit.
  After the effective seed goals are met, remove the torrent and its data as a durable operation
  (or through a verified client share-limit action), leaving the library hardlink, and account
  for space freed later separately from a 0-byte reclaim. This is clarification only: the earlier
  claim that no phase owns the seeding copy (prior-H3) was refuted, because README §6 already
  assigns it to Phase 5.
  **Planned (2026-09-19):** [`PHASE5.md`](PHASE5.md) breaks this down into I1–I9, including a
  durable seeding-copy release operation, container path mapping and the queue route. Every default
  there is proposed; entry gates include Phase 4 A8, blockers T7–T10 and T18, open question 3
  (single mount) and open question 6 (download client).
  **Accepted 2026-09-20/21:** live acceptance (A8, I3–I9, M2–M9) runs against real services — a
  separate real Transmission on the same VPN as production's (never the production client), real
  Prowlarr read-only for indexers, one shared mount, production media read-only — recorded under
  PHASE5 *Accepted user decisions — 2026-09-20/21: live acceptance services*.
- **Phase 6 — automation and multi-quality.** Scheduled search for monitored entries; upgrade to
  cutoff; enrich the existing version selector with resolution, codec, audio and size.
  **Planned (2026-09-19):** [`PHASE6.md`](PHASE6.md) breaks this down into M1–M9: scheduled
  searches with backoff, budgets and a kill switch, new-episode acquisition, upgrade-to-cutoff as a
  Phase 3 operation with `upgrade_replaced` provenance, Get another quality, retention per version
  and the D-pad-operable version selector. Every default is proposed; depends on Phase 5 I9.
  Phase 5 and Phase 6 open questions are listed in those documents, not renumbered here.
  **Follow-up moved to Phase 12 (2026-09-25):** [`PHASE12.md`](PHASE12.md) *Phase 12 —
  multiple held qualities (M10–M21)*: an ordered preference ladder with must-have rungs that
  define the copies a title holds, per server/library/title scope, attribute vocabulary with
  confidence, dynamic-range and audio ticks, user-defined string-match rules, per-indexer release
  title grammars, language and subtitle preferences, editable device presets and picker chips.
  Acquisition-side only; retention is unchanged. Its open questions 11–22 are listed there.
- **Phase 7 — setup, admin UI and UI delivery.** Make the product installable and switchable:
  enable the plugin and Jellyfin becomes the new product at `/web`; disable or uninstall it and
  the byte-identical stock interface is back on the same data.
  **Planned (2026-09-20):** [`PHASE7.md`](PHASE7.md) breaks this down into S1–S11. User
  decisions of 2026-09-20 recorded there: full replacement (own shell, navigation, home, browse,
  detail, search and settings, with every other stock screen embedded or reachable), delivery as
  a plugin-served bundle plus the plugin patching the host's `index.html` (swap in place
  preferred, redirect as fallback, File Transformation excluded), a custom Docker image as the
  preferred shape, the `jellyfin-web` fork staying the source of the interface with a separate
  mod entry, an enumerated patch surface and an upstream merge routine, retention keeping media
  folders and sidecars, and fixture hygiene. It also plans the unified admin settings area,
  native Prowlarr support and the first-run wizard. Every other default there is proposed; its
  open questions are listed in that document, not renumbered here.
- **Work queue and model assignment — accepted 2026-09-21.** Run strictly in order, one agent at a
  time, no parallel agents. Stop all work when 10% of the weekly allowance remains and resume at the
  reset.
  1. Deploy the Browse dedup fix to the acceptance instance, re-run the A1 grid gate there, and run
     the full browser suite once on real Google Chrome. Opus, medium. These convert agent claims into
     acceptance evidence and block everything else.
  2. The TV and D-pad shell (Phase 7), which also carries the deferred legacy grid and `hometab.js`
     restores. **Reassigned by the user on 2026-09-24 from Fable to Opus at high effort.** Progress and handover
     in PHASE7 "TV and D-pad shell — handover" and its part 2. **Decided 2026-09-24 (PHASE7 decision 13):** the TV
     browses on the modern React grid; the legacy grid controllers are handed back.
  3. Per-media tracking and retention (below). **Reassigned by the user on 2026-09-24 from Fable to Opus at
     high effort** (design first, then implementation). Design, tasks, open questions and handover in
     [`PHASE10.md`](PHASE10.md).
- **Per-media entries and retention — accepted 2026-09-21.** Verbatim: *"We need control per media
  file no matter it's a movie or episode. Therefore, if I watched episode – remove it, and each media
  should have separate retention."* Entries bind to an individual media file, not only to a series,
  so an episode carries its own retention deadline, its own Keep, and its own versions; series-level
  entries stay as the container. A watched episode becomes eligible for removal on its own schedule
  without touching its siblings. This supersedes the series-level-only binding and answers the
  "unbound episodes" question left open by Phase 7 S6: episode pages get the mod section. Retention
  is the delete path, so design and critical verification run on Opus 5.5 at high effort (**changed
  by the user on 2026-09-24: Fable is no longer used anywhere**), and no reclaim ships without live
  E2E on the isolated instance.
- **Phases 8 and 9 are out of scope for the production release. Accepted 2026-09-21:** the user
  ruled both optional for a real production release and deferred them until after it. Neither
  blocks the release gate, and no release criterion may depend on them. They keep their outlines
  below and are picked up only on an explicit later decision.
- **Phase 8 — release attribute enrichment and playback evidence.** Future, **not scheduled**;
  outline only in [`PHASE8.md`](PHASE8.md) (E1–E12): tracker detail-page reads behind a
  deterministic or optional model-assisted extractor (output treated as untrusted input), post-import
  truth from real media streams including Dolby Vision profiles, a device capability catalogue
  favouring the user's registered devices with device-targeted and plays-everywhere selection,
  and direct-play diagnostics that report rather than re-grab. Depends on Phase 12
  and Phase 7 S8–S9; its open questions are listed there.
- **Phase 9 — ratings and title enrichment.** **Started 2026-10-07** on the user's explicit decision; task-level plan,
  evidence and handover in [`PHASE9.md`](PHASE9.md) (R1–R8), status *accepted 2026-10-30*. **Accepted 2026-09-21:** MDBList is the single ratings
  source (IMDb, TMDB, Trakt, Rotten Tomatoes critic and audience, plus its extra sources as
  optional), the host's OMDb plugin data is a read-only fallback for on-disk titles, and Google
  ratings are dropped. Ratings live in plugin SQLite, the key in the secret store, and a missing
  or failing provider makes ratings absent without touching browsing or playback. Its four open
  questions are listed there.
- **Phase 11 — notifications and the bell.** Future, **not scheduled**; outline only in
  [`PHASE11.md`](PHASE11.md). **Requested 2026-09-24:** a bell in the top bar with an unread badge
  that opens a list of messages, per user, on desktop, mobile and TV. First events: retention windows
  starting (including Trakt-imported watches) and files about to be deleted, then downloads,
  upgrades, indexer failures and interface changes. The user asked for it to be planned, not
  implemented now. Its open questions are listed there.
- **Phase 12 — multiple held qualities.** First slice (a best copy and a 1080p copy for phones) **accepted 2026-10-30**; the rest is
  future, **not scheduled**; outline in
  [PHASE12.md](PHASE12.md). Moved out of PHASE6.md's follow-up on 2026-09-25. The user wants to
  hold more than one quality on purpose — for example a best-possible version for the living-room
  television and a compatible one for everything else — chosen on attributes a flat quality list
  cannot see. Its open questions 11–22 are listed there.
- **Phase 13 — offline episode watches to Trakt.** **Accepted** 2026-10-31 (the phase list above); outline in
  [PHASE13.md](PHASE13.md). Requested 2026-10-07 after recovering missing Peaky Blinders watches:
  preserve original watch times, retry after internet returns, prevent duplicate plays, offer
  explicit missing-watch catch-up and reconnect when authorization fails. Initial scope is watches
  received by Jellyfin while Trakt is unreachable; fully disconnected client playback needs a
  separate scope decision. The stock-plugin integration and export ownership are design gates.

---

# Cross-cutting remediation — review 2026-09-18

**Proposed (review 2026-09-18, not user-approved):** these tasks come from the consolidated
review, [`REVIEW-2026-09-18.md`](REVIEW-2026-09-18.md), of plugin `81c1aae` and web `c45b7fc588`.
Every item here is a proposal. PHASE4 proposed entry gates 6–9 (Phase 3 blockers, P7, X1, X3,
X4, A9) block Phase 4 deployment. Phase-level tasks live in
the Review remediation sections of [`PHASE1.md`](PHASE1.md), [`PHASE2.md`](PHASE2.md) and
[`PHASE3.md`](PHASE3.md), and in the proposed amendments to [`PHASE4.md`](PHASE4.md). The
blocker set across the plan is P7, T7, T8, T9, T10, T18, X1 and X3. T13 and X4 are on the
blocker path through T18 (and X4 through PHASE4 gate 8). Acceptance uses the
repository boundaries only: real-host integration on the isolated test instance (port 18096),
with real HTTP, Jellyfin authentication and authorization, serialization, migrations and SQLite;
and built-browser E2E there on desktop, mobile and TV layout at 1920×1080 and 1280×720, driven by
arrow keys, Enter and Back, signed in as `oleksii` with an empty password. No unit tests.

## X1 · Integrate branches: carry fixes forward and merge production master
**Repo** plugin, jellyfin-web · **Depends on** nothing · **Priority** blocker ·
**Findings** plan-ops#3 (medium, single-source), plan-ops#4 (medium, single-source)

Fixes have landed on `jellyfinmod-phase1` without reaching the newer phase lines: plugin commit
`fba11e3` (access batching, search folding, partial metadata) is absent from phase2, phase3 and
`jellyfinmod-phase4`, and its port is P7. Production's `origin/master` carries two fixes no phase
branch has — `ff89608a6c` (asset retention for resident TV clients in `jellyfin-sync`) and
`b72ac53721` (Home progress refresh in `QueryClientEventHandler`) — and the mod rewrote the same
`QueryClientEventHandler` lines. Port every unported fix onto the phase4 line and merge
`origin/master` into the phase4 web line, resolving `QueryClientEventHandler` semantically: keep
production's `['User', id]` refresh together with the mod's debounced catalog invalidation. The
workspace `CLAUDE.md` rule "keep existing Phase 1 web work on `jellyfinmod-phase1`" can be changed
only by the user (open question 14); until then, record where each fix lands. Commit as, for
example, `chore(branches,x1): merge production master into phase4`.

**Acceptance** In both repos, every commit that `git cherry jellyfinmod-phase4 <older phase
branch>` marks `+` is either patch-identical on the phase4 line or named in a port commit there
(a `(cherry picked from commit …)` or `Ported-from:` trailer); adapted ports have new patch-ids,
so `git cherry` alone cannot show them as ported. The evidence records the list of mappings. `origin/master` is merged into the phase4 web line with
`QueryClientEventHandler` resolved as above, and the merged master SHA is recorded. On the
isolated test instance, production's `b72ac53721` behaviour survives the merge: after an episode
is marked played in the built browser (desktop, mobile and TV layouts), the native `['User', id]`
queries refetch (network log) and the mod's catalog invalidation still fires. The full Home and
Continue Watching row check belongs to W10, which depends on X1.
A resident webOS TV surviving a redeploy with `ff89608a6c` asset retention is physical evidence,
reported separately from emulation.

## X2 · Name one authoritative docs location and verify recorded push evidence
**Repo** jellyfin-web · **Depends on** X1 · **Priority** high ·
**Findings** tests-contract#9 (medium, verified)

The main `jellyfin-web` checkout, where the workspace rules send agents, is on
`jellyfinmod-phase1`, whose docs lack the Phase 2 final acceptance, the Phase 3 checkpoints and
the retention API contract. PHASE3 T6 records the evidence commits as pushed, and local tracking
refs suggested the branches were ahead of origin, but those refs were stale: a read-only
`git ls-remote` during the review showed `jellyfinmod-phase3` at `81c1aae` and
`jellyfinmod-phase3-web` at `c45b7fc588` on origin; X2 records the formal confirmation. Name the authoritative
docs branch in the Briefing, verify the push record, and leave pointers on older branches.
Commit as, for example, `docs(plan,x2): name authoritative docs branch`.

**Acceptance**
- The Briefing names the authoritative docs branch.
- `git ls-remote origin` in both repos confirms that plugin `81c1aae` and web `c45b7fc588` (and
  the T6 evidence commits) are on origin, or they are pushed.
- The PHASE3 T6 correction note records the result.
- Older phase branches' docs carry a pointer; this is a separate task on those branches.

## X3 · Make `jellyfin-sync` safe by default for mod work
**Repo** jellyfin-web · **Depends on** X1 · **Priority** blocker ·
**Findings** plan-ops#2 (medium, verified), plan-ops#4 (medium, single-source)

The committed script targets production by default and can restart only the production service;
plugin and test targeting existed only as uncommitted edits, where `--plugin` without `--test`
selects the production plugin folder. No database backup precedes the restart that applies
migrations, and the plugin path prints no commit. Make the isolated target the default for mod
work and fail closed. Host-specific values stay in the ignored `jellyfin-sync.env`. Commit as,
for example, `chore(deploy,x3): default mod deploys to the isolated target`.

**Acceptance** committed on the trunk line:
- `--plugin` implies the isolated target unless `--production` is given.
- `--local` on a `jellyfinmod-*` branch refuses without `--test`.
- The script prints the plugin commit and dirty state, and refuses a dirty tree without
  `--allow-dirty`.
- It copies `jellyfinmod.db` to a timestamped backup inside the isolated state directory before
  the restart.
- Host mode refuses when its compose file is absent.
- Every refusal path exits non-zero before any ssh, rsync or restart, shown by trace output.
- An isolated deploy to `jellyfinmod-test` (port 18096) passes the startup-log, Dashboard plugin
  page, authenticated Health and database-persistence checks. Production is never contacted.

## X4 · Identify and downgrade-guard deployed plugin builds
**Repo** plugin, jellyfin-web · **Depends on** nothing · **Priority** high ·
**Findings** plan-ops#5 (medium, single-source)

The plugin reports `0.1.0.0` through ten migrations and three phases, Health returns only name,
version and `Ok`, and an older build starts `Ok` on a newer schema because EF ignores unknown
applied migrations. Evidence ties builds to DLL SHA-256 values from staged copies with no commit.
Bump the version per phase, embed the commit, extend Health, and refuse to become ready on a
database that holds unknown migrations. PHASE4 A7's capability gating and W14 consume the Health
fields. Commit as, for example, `feat(health,x4): report revision and capabilities`.

**Acceptance**
- The plugin version is bumped per phase (0.3.x for Phase 3, 0.4.x for Phase 4) with
  `build.yaml` changelog entries.
- `GET /JellyfinMod/Health` returns `revision`, `lastMigration` and `capabilities`, asserted
  through the built web client on the isolated test instance.
- Starting an older build against a copy of the isolated database that holds newer migrations
  leaves `IsReady` false (Health 503, no task registration); the database is then restored.
- Builds come from a git worktree, and the commit is recorded in evidence.

## X5 · Provide one run script, real-host integration coverage and CI for the plugin suites
**Repo** plugin · **Depends on** nothing · **Priority** high ·
**Findings** prior-L5 (low, verified), tests-contract#2 (medium, verified)

The five integration executables have no single runner, the plugin README documents no Phase 3
commands, and no CI runs them. The suites replace Jellyfin host services and authentication with
`DispatchProxy` stubs, so they are supporting evidence only, and the T6 wording overstates them.
The live T1, T3 and T6 runs did exercise the real host, but not repeatably. Add a runner, CI for
the stub-based suites, and repeatable real-host suites for the retention and browse contracts.
An ephemeral disposable Jellyfin container would conflict with the rule that all E2E runs on
`jellyfinmod-test`, so it waits for a user decision (open question 15). Commit as, for example,
`test(integration,x5): add a single suite runner`.

**Acceptance**
- One script runs every plugin integration executable and fails on the first non-zero exit.
- The plugin README documents the Phase 3 commands.
- Retention and browse contracts have repeatable real-host suites against the isolated test
  instance: real Jellyfin authentication, users, and played and favourite state driven through
  the Jellyfin API. The ephemeral-container harness is added only if the user approves it.
- A CI job runs the stub-based suites on phase branches, on ARM64 where `statx` matters.
- Evidence text states which host services were simulated.

## X6 · Keep LAN addresses and local paths out of committed docs
**Repo** jellyfin-web · **Depends on** nothing · **Priority** medium ·
**Findings** critic-invariants#5 (low, single-source)

Acceptance write-ups committed and pushed the test host's LAN URL, the isolated state directory's
absolute paths and a local workspace path, which the workspace rules forbid. The review branch
redacts the current docs; keep them clean with a guard. Scrubbing already published history is a
separate user decision (open question 16). Commit as, for example,
`chore(docs,x6): guard docs against local addresses`.

**Acceptance**
- A grep of `docs/` on the trunk line finds no private IPv4 address and no absolute Linux or
  macOS home-directory path.
- A pre-commit or CI grep guard exists and rejects a test commit that contains one.
- Published-history scrubbing happens only after explicit user authorization, using
  force-with-lease with verified remote tips.

---

## Open questions — decide before the phase that needs them

1. **STRM placeholders for file-less entries?** UX.md §6.2 recommends no — merge them client-side so
   the wishlist stays out of Kodi and Swiftfin. Needed before W2.
2. **Watched-state policy decided 2026-09-11:** with retention enabled, admins choose All users
   (default), Selected user (account picker), or Any user. See `PHASE3.md` for timer semantics.
3. **Do downloads land on the same filesystem as the library?** Determines whether hardlinks work at
   all. Needed before Phase 5 — and it is a deployment question, not a code one.
4. **Publication name decided by the user, 2026-09-08:** publish as `capische/jellyfin-mod`,
   matching the web fork's account and public visibility. This supersedes the earlier requirement
   to rename before publishing.

The following are **Open question for the user (review 2026-09-18):** items raised by
[`REVIEW-2026-09-18.md`](REVIEW-2026-09-18.md). None is decided; each names the task that
consumes the answer. Accepted decisions above and in the phase documents stay unchanged.

5. **Safety gate.** Should automatic retention stay disabled on non-disposable media until
   blockers T7, T8, T9, T10 and T18 pass (plus T13 for Selected user mode)? This is a proposal;
   the accepted automatic-expiry decision is unchanged (plan-ops#1, high, verified;
   plugin-retention-policy#1, critical, verified). Consumed by T18 and the PHASE3 safety gate.
6. **Download client for Phase 4.** A Transmission write driver (matches the deployed client and
   the existing read adapter), qBittorrent with a new qBittorrent read adapter, or both? The
   answer changes A1, A5, A6, A9 and T17 (prior-H4c, medium, verified).
7. **Mistaken grabs before the Phase 5 queue exists.** Keep one Enter with no confirmation, add a
   short server-side cancellable hold with `POST /Grabs/{id}/Cancel`, or require a second Enter
   on TV and mobile? Consumed by PHASE4 A7 and A8 (plan-ops#6, medium, single-source).
8. **All users eligible set.** All users is accepted as the default. Should it keep counting
   every user with library access, even though users blocked by parental rating or tags then
   prevent reclamation forever, or count only users who can actually see the item? Should All
   users remain the default? Consumed by T11 (plugin-retention-policy#5, medium, single-source).
9. **Quarantine or soft delete.** Add a quarantine step before the physical unlink
   (same-filesystem rename, delayed purge, exact attribution after a crash), or keep direct
   unlink, where a missing prepared file ends in a terminal "vanished" state? Consumed by T9 and
   T12 (plugin-retention-safety#3, medium, single-source).
10. **Entry Remove when native bindings exist.** Refuse with 409, keep a tombstone that preserves
    Keep and policy so reconciliation does not recreate a bare entry, or keep the current hard
    delete? Consumed by T10 (plugin-reconciliation-data#1, medium, verified).
11. **Grace semantics.** Should a transient block (another user's brief playback, a favourite
    toggle, a new user, access errors) preserve the existing grace start instead of restarting
    the full window? Consumed by T11 (plugin-retention-policy#9, low, single-source).
12. **Favourite seasons.** Should favourite seasons protect their episodes, as favourite series
    already do? Consumed by T11.
13. **Keep reversal.** Add an admin un-Keep and a per-entry days editor? Keep would still be one
    action with no confirmation. Consumed by T13 (prior-M9, low, verified).
14. **Branch rule.** Replace the workspace `CLAUDE.md` rule "keep existing Phase 1 web work on
    `jellyfinmod-phase1`" with "the newest phase branch is trunk; older phase branches are frozen
    after acceptance", and switch both main checkouts to it? Only the user can change
    `CLAUDE.md`. Consumed by X1 and X2 (plan-ops#3, medium, single-source).
15. **Test harness.** May an ephemeral disposable Jellyfin 10.11.11 container (CI or local,
    ephemeral port) serve as an additional integration boundary, or must all host-level tests
    stay on `jellyfinmod-test` (port 18096)? Consumed by X5 (tests-contract#2, medium, verified).
16. **Published history.** Scrub the LAN IP and local paths already pushed to origin? This needs
    an explicit force-push authorization under the history-rewrite rule. Consumed by X6
    (critic-invariants#5, low, single-source).
17. **Physical webOS.** Which TV model and webOS/Chromium version is the target? The answer
    decides W11's severity. Must one physical webOS run be mandatory to close any phase that
    touches TV UI? Consumed by W11 and Definition of done item 6 (critic-gaps#3, high, verified;
    web-home-rules-tv#8, low, verified).
18. **Phase 4 indexer evidence.** Is any real indexer allowed for read-only capability queries,
    and which one, or should A1 rely only on the Torznab boundary server? Where do its keys live
    (proposed: the ignored `plugin/.env`)? Consumed by A9 and A1 (plan-ops#7, low, single-source).
19. **Existence oracle.** After P11 equalises the 404, accept the residual leak (discovery offers
    titles that exist but are hidden from the user) as a documented limitation? Consumed by P11
    (plugin-authz-entries#7, low, verified).
20. **API keys.** Should user-scoped mod endpoints reject API keys with 401, or should admin
    automation get a defined API-key contract? Consumed by P11 (plugin-authz-entries#6, low,
    verified).
21. **Overlapping libraries.** When libraries share a path, should each library get its own
    entry and binding for the same native item, or should one library own it with the overlap
    documented? Consumed by R7 (plugin-reconciliation-data#3, high, verified).


## Approved redesign — rd3 title pages (2026-11-03)

**Built (not accepted).** The approved rulebook in [design/GUIDELINES.md](design/GUIDELINES.md) governs the art-ground
heads, action pill, Video/Audio/Subtitles and Ratings pickers, download panel, versions, retention disclosures,
season/episode rows and person pages. The implementation and named scale exceptions are recorded in
[title-pages.md](design/guides/title-pages.md); every affected component guide is updated. Local playback startup
owns its black loading screen and clears it on start/error/cancel/stop, settled or rejected start, and navigation.

Scope: this worktree only, no branch/staging/commit operations, plugin changes, deployment, server or network access.
Offline component checks exercise real template/components/styles with browser requests blocked; they do not claim
live acceptance. TypeScript/stylelint/ESLint checks supplement them. Real Google Chrome acceptance, physical webOS
D-pad/performance and existing live runners remain unrun under that restriction. Discovery/file-less child responses
need per-source ratings from the backend to display the mockup's IMDb/Rotten Tomatoes values; no values are fabricated.

## dsA — mockup markup foundation (2026-11-04)

**Built (not accepted).** The user's dsA slice ports the approved bar, Cell, Movies/Shows grid and controls,
Favorites, loading/empty states and scoped CSS into `features/jellyfinmod/design`. Existing hooks and command
controllers own behavior. Live theme/layout markers update the port without reloading. Admin, settings and setup
keep their current presentation. Source CSS adaptations, remaining upstream markup, runner changes and verification
limits are recorded in [dsA.md](design/dsA.md). No deployment or server-backed acceptance was performed; those remain
unverified under this task's prohibition on touching other environments. Home, detail pages, picker, Queue, player
and Preferences are outside this slice.

## dsB — native Home, Search/browse and sign-in (2026-11-04)

**Built (not accepted).** Home hero/merged rows/notices, Search grid/page field/suggestions, TMDB browse heads/rows and sign-in now
draw the approved mockup markup under `.jfds`, keeping existing data/actions. Replaced restyling is removed. [Complete CSS delta,
retained behaviors, runners and validation](design/dsB.md). No instance/deployment/commit was changed; server-backed and physical-device
acceptance remain unrun under the user's environment restriction.


## dsC — native shared menus, controls and dialogs (2026-11-04)

**Built (not accepted).** Shared actionSheet/dialog/prompt/loading APIs now dispatch to the approved native design markup
in the signed-in design shell. Queue removal and Remove After Watching use native dialogs/controls. Existing action,
permission, result and focus/history logic remain. Player sublists retain their controllers and gain source Back rows.
[Scope, retained custom markup, complete CSS delta, runner list and validation](design/dsC.md). No deployment, server,
plugin, setting, dependency, branch or commit changed. Bespoke editor/picker/preferences/track content ports and live/physical
device acceptance remain outside the completed shared-API conversion and are explicitly listed in that report.


## dsD — native title pages, versions, download block and ratings (2026-11-04)

**Built (not accepted).** Movie/series/season/episode/person and TMDB browse pages draw source heads, action pills, cells,
rows, tracks/version lists, download/pending blocks, disclosures/history and ratings settings under `.jfds`. The original
legacy template is hidden controller state; Play/More/shortcuts, original selects, API/hooks, permissions, ratings reservation
and playback-start cleanup remain authoritative. Replaced title/picker styles are removed. [Complete CSS and behavior inventory,
runner list and verification limits](design/dsD.md). No server, environment, plugin, setting, dependency, branch or commit changed.
Live API/playback/acquisition and physical-device acceptance remain unrun under this task's explicit environment restriction.

## ds.t5–t6 — the redesign's testing round (2026-11-05)

**Built (not accepted).** The whole redesign (rd, dsA–dsF) ran its runners on the local pool, stubs line on bravo and items line
on charlie, then real Chrome. The user has not seen this round, and physical TVs and phones have not run it. Codex's review
of the end state and the merge are still to come.

- **Passed:** row arrows (46 px pill, 0 poster overlaps at 1440 and 1280, dark and light); tmdb-browse rows in Chrome (800/0);
  tv-shell in Chrome (131/0); detail-design (242/0, 65 not verified: no fixture for tracks, packs or a grab); p9-design (123/0,
  offline); queue-d6 (18/18); queue-state-discs; queue-remove-dialog (including a real delete); episode-retention (39/0);
  quality-profiles (64/0); card-get-shuffle (59/0); missing-seasons-episodes (19/0); missing-as-media (21/0); placeholder-backfill
  (45/0); undo-race (9/0); live-play in Chrome (7/0); live-picker and live-queue (0 failed; the indexer link has no fixture); the page sweep on 68 page states in Chrome and Chromium on both lines (no
  fact differs); the setup wizard against beta (same tree and styles at 1440, phone and TV).
- **Stale checks rewritten** to prove the same behaviour on the painted DOM; each is in its runner's commit. The product changes
  they found are in the `fix(design,ds.t5)` and `fix(design,ds.t6)` commits.
- **Not rewritten:** `card-progress` (64 checks read the pre-redesign mark geometry through the hidden source; its states are
  proven by queue-state-discs, the picker's real add and reopen, and its screenshots) and `queue-remove-delete` (its dialog class
  was already gone before the redesign; the delete is proven by queue-remove-dialog).
- **Not run:** `q16-trakt` (a disposable container and the Trakt plugin), `whole-review-web` (its guard and helper need 28096 on
  the Pi), `p9-ratings` (its helper needs the Pi's 18096); home-hero's next-up and newest-title steps lack a fixture shape.
- **Needs the user's look:** the TV bar's Shows and Movies buttons (the mockup has no TV way to the libraries once Home has no My
  Media row).
- **Known, not a regression:** on a computer, Tab past a row's right edge scrolls the page sideways; beta does the same.
- **Also the same as beta:** Dashboard's Libraries and Playback groups are not reached by Down on a TV (focus goes to the user menu
  and on to Devices), and the Dashboard's plugin page logs a 404 for `/Packages/JellyfinMod` where no plugin repository is set.

## D290 — row motion (2026-11-06)

**Computer Continue Watching built (not accepted).** The approved leave/FLIP/enter sequence and reduced motion are the first-look
slice; see [poster-card.md](design/guides/poster-card.md). No deployment or live user-data mutation in this worktree. Other rows,
TV timing/key cancellation/focus handoff, the full layout matrix and physical webOS verification follow the user's first look.

## ds.t7 — the last round before the merge (2026-11-05)

**Built (not accepted); all live checks run, awaiting the user's merge.** Both lines carry the same product delta (stubs on bravo,
12.0; items on charlie, 12.2), deployed and run in real Chrome. The user has not looked at this round.

- **Fixed in the product:** Preferences stops its form scan while hidden; upstream's sentence-case labels read in Title Case; the
  selection menu's Escape raises nothing; a row's round action has its 41 px target at the mockup's size; a failed row's red mark and
  the block's grey glass agree with the rulebook; the TV bar's icons reach 4.5:1 over a white hero; row figures, discs, the added
  row's slot, the video size, the phone mark and a card's Not Downloaded pointer; the keyboard's ring is the rulebook's on every
  plain button the design draws, never the browser's (player bar included); Recently Added holds one 2:3 shape, an episode drawing its
  series' poster; a season card away from its series names the series; the approved tab control (D273) draws Primary and Secondary
  on the Preferences Subtitles page and in the player panel; on a TV grid, Back that only closes a menu no longer sends focus to the
  last card when the opener already has it.
- **Checks rewritten** to read the painted DOM, each in its runner's commit (`test(design,ds.t7)`): card-progress, queue-remove-delete,
  episode-retention, whole-review-web, replacement-sweep's restore, home-hero, p9-ratings, live-picker, live-queue, tv-shell,
  missing-seasons-episodes, placeholder-queues; new runners `ds-t7`, `ds-tabs` and `ds-t7-replace` (Replace through the picker to the
  end).
- **Not a redesign defect, found here (plugin):** Replace, and Remove This Version on a title's default copy, leave the surviving file
  with no user data: a played favourite reads unplayed, not favourite, count 0 (both lines, real E2E). Jellyfin re-attaches parked user
  data only at a new item's first refresh, and the import comes before the old file goes. Owned by the plugin's Replace/Remove path.
- **Still intermittent (TV):** after Back closes a menu over a TV grid, focus sometimes lands on the grid's first card instead of the
  opener (about one close in 30, one tv-shell run in three, under two parallel Chrome runs); a Home card's Back once left focus on
  the document. Not reproduced alone or under 8x CPU throttling.
- **Classified, not changed:** `placeholder-queues` paged Next Up totals count series beyond the page (plugin filter); `quality-profiles`
  needs the six predefined profiles (charlie 64/0, bravo has HD and Any); `p9-ratings`' stale card needs values aged in the database;
  `replacement-sweep`'s Dashboard focus and `/Packages` 404 are beta's too; `q16-trakt` needs a disposable fresh server on the Pi
  (the painted Trakt line was read with an intercepted answer on four layouts).

**Last fixes, test pass and review (2026-11-06), merged; built (not accepted) until the user's final test on beta.** After the
user's looks (D278–D287, D292): one player bar; a card's row refreshes after Watched or Favourite and the next episode goes to the
front of Continue Watching; no ring after a click, even after a key press (`.ds-pointer`, ratings group included); the card pill
hugs its buttons, progress stays inside the poster corners, the ratings popup opens below its marks; a whole series or season asks
before Mark Played or Unplayed (D281); confirms and alerts are centred on computer and tablet (D287). The gate-2 matrix passed on
both lines (bravo 12.0, charlie 12.2), Chromium and real Chrome, computer, tablet, phone, TV 1080 and 720, dark and light, with
no product defect (only the known intermittent TV Back focus, the stale-card fixture and a phone OSD timing in `ds-tabs`). The
Codex review (gpt-6.1-sol high) of `517483ee2b..cd01e38eed` found two P2s and a P3, fixed in "send the confirmed played change,
count episodes as the server marks them and drop held rings on a click" and approved on re-review; the affected checks re-ran
green on both lines. The p9 run had left a fixture MDBList key and stand-in ratings on bravo and charlie; both plugin databases
were restored from the copies taken before the run.

## Clickable rating links — D274/D276/D277 (2026-11-06)

**Built (not accepted), computer first look.** Title-head mouse marks open validated source URLs; popup rows are
anchors on computer/touch, with touch sizing included. TV remains display only and has no external-links line.
The bottom line removes only sites represented in the popup, retaining all links without ratings. Web defaults
include TMDB; the plugin owns its defaults migration and optional source URL delivery. Guides: [ratings](design/guides/ratings.md),
[title pages](design/guides/title-pages.md). No deployment or server-data changes. Real plugin URL delivery,
real Chrome, physical touch/TV devices, the full matrix and user acceptance remain later gates.

First-look validation: TypeScript, changed-file ESLint/stylelint and the development build pass. The build
retains inherited patch-surface warnings and four Sass import deprecations. Playwright Chromium: 37 passed,
0 failed, with real ratings answers and browser-only URL/default/source-list interception; computer links,
keyboard order, malformed fallbacks, no-ratings/TMDB-only/unticked cases, TV 1920/1280 and phone sizing.

## ds.t9 — key fields, Saved. beside Save, Advanced and the Prowlarr schedule (2026-11-07)

**Built (not accepted), gate 1: computer first look on beta (main-items line only).** From the approved Ratings settings mockup
(`reviews/ratings-settings/` in the workspace) and the user's additions the same day: every API key and token field tests the
value in it, typed or saved, without storing it (MDBList key, TMDB token, Prowlarr key with its address), and holds Test, Save
and Keep while typed; Ratings gets the in-field Save and Get a Key ↗; test results in words only; "Saved." with a green check
beside Save in every section with a Save; Ratings' two numbers and the manual indexers (with Add Indexer) move into a closed
Advanced; Ratings' copy cut and Fetching on one line; Prowlarr's separate Test goes, Remove becomes Remove Prowlarr, the sync
line sits beside Sync Now, and *Sync every* carries the schedule (empty is Off, Option B), beside the address. Plugin: the
three Test endpoints accept an optional typed value (`API.md`). Guides: [secret field](design/guides/secret-field.md) (new),
[settings field](design/guides/settings-field.md), [buttons and row actions](design/guides/buttons-and-row-actions.md),
[wizard step footer](design/guides/wizard-step-footer.md), [ratings](design/guides/ratings.md). Not ported to main-stubs;
phone, TV, light theme, real Chrome and the Codex review are later gates.

**Prowlarr reconnect (the user, 2026-11-07, "Approve"); built (not accepted), gate 1 on beta.** Saving an address that names
another Prowlarr (scheme, host, port or path; a trailing slash ignored) removes the old one's synced indexers in the same save
and syncs the new one at once; emptying the address and clearing the key, then Save, asks "Disconnect Prowlarr?" and removes the
source and its synced indexers (hand-added indexers and grab history stay); an indexer deleted in Prowlarr keeps the 30-day
window; the Remove Prowlarr button is gone. Plugin `PATCH`/`DELETE Settings/Prowlarr` ([API.md](API.md)); guides
[buttons and row actions](design/guides/buttons-and-row-actions.md), [settings field](design/guides/settings-field.md).

## ds.t10 — the golden title head (2026-11-07)

**Built (not accepted), gate 1: computer first look on beta (main-items line only).** The user approved the 18px proposal
(workspace `reviews/title-golden/`): "Let's try 18px one - but keep css easier to zoom out or zoom in the whole design", then
asked for uniform pill padding ("Bad padding") and for the golden rules to reach every page later. A shared golden scale,
`design/_golden.scss` (`--jfmod-scale`, `--jfmod-base` = 18px × scale on a computer, `--jfmod-s-7` … `--jfmod-s8`), drives the
movie/series/season/episode head on a computer: title, Directed by, metadata with bullets and a plain R, the ratings on their own
card-glass pill with a chevron, the action pill, the track strip, reading and facts. Phone, tablet and TV keep their values.
Guides: [title pages](design/guides/title-pages.md), [ratings](design/guides/ratings.md),
[track dropdown](design/guides/track-dropdown.md), [buttons and row actions](design/guides/buttons-and-row-actions.md),
[media marks](design/guides/media-marks.md), [card glass](design/guides/card-glass.md). Other pages (Home, Search, …) adopt the
scale only after their own approved designs. Light theme, phone/TV designs, real Chrome and the Codex review are later gates.

## ds.t11 — the card foot pill without Download (2026-11-07)

**Built (not accepted), gate 1: computer first look on beta (main-items line only).** The user, on a hovered Continue Watching
card: "Remove Get Another Release from the toolbar, too many download icons". The card foot pill is Watched, Favourite, More on
every card and on the title pages' season and episode cards; Download stays on the centre disc of a card with no file, and
Download / Get Another Quality stay in the card's More menu (a title with no Jellyfin item gets Download at the top of its own
menu). Guide: [poster card](design/guides/poster-card.md). Light theme, real Chrome and the Codex review are later gates.

## ds.t12 — golden track dropdowns, choice-only Video rows, the φ² poster (2026-11-07)

**Built (not accepted), gate 1: computer first look on beta (main-items line only).** The user kept Codex's dropdown proposal
(workspace `reviews/dropdown-golden/`): "I like it. Let's keep what codex suggested"; field height "Codex version" (60.88 px, after
"dropdowns a bit too big comparing with Play row"); "file size should be moved to Video similarly like 576 KBPS"; and the bigger
poster, "bigger i like more" (poster : column = 1 : φ²). On a computer title head: fields 60.88 px with s1 corners, s-1 under the
pill, Video and Audio s6 and Subtitles the rest (at least s5, so 1440 stays a row beside the bigger poster; 1280 stacks), captions
one line, the Video caption carries the size, the open lists and their marks on the golden scale. On every layout the Video rows
only choose: History, Keep and Remove act on the selected file from the title's More menu (a Selected Version group). Runners
`ds-d`, `detail-design`, `episode-retention` and `whole-review-web` drive those entries (not run yet). Guides:
[track dropdown](design/guides/track-dropdown.md), [menus](design/guides/menus.md),
[buttons and row actions](design/guides/buttons-and-row-actions.md), [media marks](design/guides/media-marks.md),
[title pages](design/guides/title-pages.md), [pending version](design/guides/pending-version.md). The full suites, phone/TV
matrix, light theme, real Chrome and the Codex review are later gates.

## ds.t13 — the top bar, Home and Search on the golden scale, in Inter (2026-11-07)

**Built (not accepted), gate 1: computer first look on beta (main-items line only).** The user approved the golden pages
(workspace `reviews/golden-pages/`, rulebook `reviews/design-system/GUIDELINES.md` §1): the bases per layout ("Agree": computer
and tablet 18 px, phone 17.4 px, TV 24.2 px), the new top bar, "Keep the wordmark, fold the labels first; tablet 3 across", the
Search cast cut ("Accept that"), Home's first row under the fold ("Perfect"), no "Search" title in the TV bar, and Inter for
every page ("stick with Inter it's the one you use for mock ups"); then "Looks good for me". `design/_golden.scss` now sets B on
every layout (`--jfmod-base`, `--jfmod-gut`, `--jfmod-bar`) and draws the bar, Home's hero and rows, and the Search grid from the
tokens, so the one `--jfmod-scale` zooms them; `Bar.tsx` folds the labels below 88 B, then drops the wordmark below 68.5 B; page
offsets read the bar's height (`--jfmod-bar`, `--jfmod-barh`); `.jfds` and the shared chrome use `jfmod-inter`, and
`shell/chromeFont.scss` (the Noto faces) is deleted. Guides: [top bar](design/guides/top-bar.md),
[title pages](design/guides/title-pages.md) (Home's hero), [poster card](design/guides/poster-card.md),
[search card](design/guides/search-card.md), [shared chrome](design/guides/shared-chrome.md). Verified only on the computer, dark,
at 1440 and 1920 in Playwright Chromium; tablet, phone, TV, the light theme, real Chrome, the runners and the Codex review are
later gates. Other pages (libraries, Favorites, Preferences, …) keep their values until their own designs.

## ds.t14 — the series page's episodes, the title rows and Download's glyph (2026-11-07)

**Built (not accepted), gate 1: computer first look on beta.** The user approved the series page design (workspace
`reviews/title-golden/series.html`): no Season X page and no season row; a small season pill (body type) over one continuous
episode slider across every season, the pill following the scroll ("approved"); the first unwatched episode selected; no episode
descriptions; no Episode Retention or History for now; the main button Play (never Resume, no code), Download (blue, left, the
bigger glyph) for an episode with no file, a disabled air date for one not aired, and Get Another Quality only beside Play; blue
hover rings; `AIRS 14 NOV` top right with no cloud and the Not Downloaded cloud top right; rows Cast, Guest Stars, More Like
This last on every title page. Also the user's bug report: Download's cloud read smaller than the round actions, now s1 on
every title head. Code: `design/SeriesEpisodes.tsx`, `TitlePage.tsx`, `_golden.scss`, `titleTop.scss`,
`components/NativeEntryDetails.tsx`. Guides: [title pages](design/guides/title-pages.md), [poster card](design/guides/poster-card.md).
Verified only on the computer (1440, 1920), dark; phone, tablet, TV, light theme, real Chrome and the suites are not run.

## ds.t15 — the release picker, the person page and the Queue on the golden scale (2026-11-07)

**Built (not accepted), gate 1: computer first look on beta.** The user's reports of 2026-11-07: the picker's Sources list
("Sources · 6 of 7") opened behind the dialog, under its right edge; now it opens above it, hanging from its button's right edge
(`design/Menu.tsx`, `menuPosition.ts`, `_runtime.scss`). The release picker and its Sources list on B, kept compact ("do not make
it massive or too big"); a person's page with the golden title head and title rows; the Queue page on B ("do not make it too big").
Computer only, in `design/_golden.scss` (ds.t15 blocks), `TitlePage.tsx`, `Queue.tsx`. Guides:
[release picker sources](design/guides/release-picker-sources.md), [title pages](design/guides/title-pages.md),
[download state mark](design/guides/download-state-mark.md). Verified only on the computer (1440, 1920), dark, in Playwright
Chromium; phone, tablet, TV, the light theme, real Chrome, the runners and the Codex review are later gates.

## ds.t16 — the ratings pill while the plugin fetches, and the card's progress disc (2026-11-07)

**Built (not accepted), gate 1: computer first look on beta.** The user approved two designs (workspace
`reviews/progress-ratings/`, `DECISIONS.md`) and said "start the ratings and progress build". **Ratings, option B "Hand-over":**
the plugin's ratings answer gains `fetching` (entry detail: `ratingsFetching`), true while an MDBList fetch of the title waits or
runs; the web re-reads every 3 s while it is set (native page and file-less page) and stops when it clears; TMDb stands in with a
spinner, then steps out for IMDb, RT critics, RT audience and Trakt. Additive: an older web ignores the field, a newer web against an
older plugin behaves as before. **Progress, split A:** while anything of a title is on its way the card's centre disc is a
progress ring with the percent inside (a series: one segment per episode, a wider gap between seasons, `3 of 12`, one ring above 24;
the percent from `batchProgress()`), queued, downloading, stalled, importing, done and failed states; the corner download mark steps
aside; a click opens the title; the same ring on the series page's in-flight episode card. Fixed with it: the corner's Not
Downloaded cloud beside the download mark. Added from the user's first look at Search: a library title's search card takes Home's
disc (Play, Download, the ring) and foot pill. Plugin: `RatingsAutoFetch`, `RatingsStore.FetchingAsync`, `RatingsRefreshQueue`,
`ItemRatingsDto`, `EntryDetail` (Phase 9 suite extended). Web: `design/Ratings.tsx`, `design/ProgressDisc.tsx`,
`design/downloadMark.ts`, `integration/downloadMarks.tsx`, `design/SeriesEpisodes.tsx`, `design/SearchCell.tsx`,
`components/CatalogSearchResults.tsx`, `design/progressRatings.scss`. Guides: [ratings](design/guides/ratings.md),
[download state mark](design/guides/download-state-mark.md), [poster card](design/guides/poster-card.md),
[card glass](design/guides/card-glass.md), [title pages](design/guides/title-pages.md), [search card](design/guides/search-card.md).
Verified only on the computer, dark, 1440, in Playwright Chromium; phone, tablet, TV, light theme, real Chrome, the browser runners
and the Codex review are later gates.

## ds.t17 — Search's TMDB result: Download adds and opens the picker (2026-11-07)

**Built (not accepted), gate 1: computer first look on beta.** The user: "Yes, + with download disc that adds and opens the
picker". On a Search result not in the library the hover/focus disc is the Download cloud (`Download <title>`); one click adds the
title as the + did, then opens the existing release picker for the whole movie or series; closed without a grab the title stays
in the library with no file. Add to Library (the add alone) moves to the card's More, on a new foot pill with More only (a TMDB
result has no item for Watched or Favourite), beside Download. Automation: adding starts no search; the entry is monitored, so with
automation on the next scheduled run (hourly trigger, `AutomationIntervalHours`) searches it, as after any add; no plugin change.
Code: `design/SearchCell.tsx`, `components/CatalogSearchResults.tsx`. Guides: [search card](design/guides/search-card.md),
[menus](design/guides/menus.md). Runners that click `[data-jfmod-add]` (`tmdb-browse`, `detail-design`, `browser-review`,
`s11-fresh`, `undo-race`) now also get the picker and need a close step; not run. Verified only on the computer, dark, 1440, in
Playwright Chromium; phone, tablet, TV, light theme, real Chrome and the Codex review are later gates.

Fixed with it (the user's report, "Dropdown does not fit"): the picker's Search For and Quality Profile lists were drawn inside the
scrolling dialog and cut off while it was short; a field's list in a dialog now opens over the dialog (`.overdialog`,
`menuPosition`, above the pill when there is no room below), at its field's width and type. Guide:
[release picker sources](design/guides/release-picker-sources.md).

## ds.t19 — Video, Audio and Subtitles as quiet controls with one chooser (2026-11-08)

**Built (not accepted), gate 1: computer first look on beta.** The user chose Codex's design (workspace
`reviews/netflix-tracks/codex.html`): "I love this one. Less chrome. Same control." On a computer the three glass fields under the
action pill become quiet icon-led controls (`4K [HDR10] ⌄`, `English DD+ Atmos 5.1 ⌄`, `Subtitles Off ⌄`) and a click opens one
paper chooser with Video / Audio / Subtitles tabs; one file shows its video plainly; a 1280 px window or narrower puts Video on its
own line. The rows, data and selection stay `FileChooser`'s and `TrackDropdown`'s (the stock selects remain the source of truth, so
Play sends the chosen source, audio and subtitle indexes as before). New with it: the series page shows the selected episode's
controls (it had no strip) and Play passes the choices. Code: `design/TrackField.tsx`, `design/titleTop.scss`,
`components/FileChooser.tsx`, `components/TrackDropdown.tsx`, `components/NativeEntryDetails.tsx`, `design/TitlePage.tsx`,
`design/SeriesEpisodes.tsx`, `design/MediaMarks.tsx`. Guides: [track dropdown](design/guides/track-dropdown.md),
[media marks](design/guides/media-marks.md), [title pages](design/guides/title-pages.md). Verified only on the computer (1920,
1440, 1024), dark, in Playwright Chromium; phone, tablet, TV, the light theme, real Chrome, the runners and the Codex review are
later gates.

## ds.t20 — the series and movie title pages redesigned on the computer and the TV (2026-11-17)

**Status 2026-11-25: built, reviewed (not accepted).** The user approved the title pages, the track chooser (design A), the
phone strip and the episode row (focused episode first under the title, the row gliding 0.486 s on an even ease, the leaving card
sliding out, the ring cross-fading, held keys carrying on). Matrix on beta in Playwright Chromium and real Chrome: computer, TV
1920 and 1280, light, season break, series end with the mouse arrows, phone, tablet, reduced motion, held keys. Codex gpt-6.1-sol
high reviewed origin/main-items..0cd51630da (no P1; two P2 and two P3 fixed in the following commit, two delta re-reviews,
approved). Acceptance: the user's own test on the production copy (28096); the C1 waits for the TV.

**2026-11-26, the user's review of the production copy, built (not accepted):** Play's copy at least Bφ^4.5 so its Ends line
shows whole (S3:E4 kept); Home's hero Resume with the progress fill; Back to Home restores the page's and the rows' scroll; a
series' episode row keeps its place with loading cards while its episodes load, and the page waits for the stills in view (no
grey box); the computer's episode row is a strip like Cast (Group B), each page starting on a whole card at the gutter.

**Built (not accepted), first look on beta (computer and TV).** Round 7d's hero (the Backdrop on the right, melting into the blurred
ground, plates and glow; no poster in the head, a whole poster on the right when there is no Backdrop), the first screen of hero
and episode row with the description cut to fit, credits on one line, Play label E with its fill, the big selected card in a
fixed-height row, About at the foot, and the TV's D-pad path (Play → tracks → season pill → row → Cast; selection follows focus,
OK plays). Spec: workspace `reviews/fable-design-review/REVIEW.md` (approved section, rounds 6 to 7d, user 2026-11-15 to 17) and
[title pages](design/guides/title-pages.md). Phone unchanged. Verified in Playwright Chromium (computer, tablet landscape and TV
emulated, dark); the light theme, real Chrome, the C1, the runners and the Codex review are later gates.

**Track chooser design A (the user 2026-11-23, with B's "No Subtitles"), built (not accepted), gate 1: computer, dark, on beta.**
The chooser hangs from its own control as wide as its rows, the tick under the control's icon, the details at the row's right
end with Video's size last; one file or one audio track has no dropdown; filled marks take no glow (the user's first look,
2026-11-23); [track dropdown](design/guides/track-dropdown.md). The TV's rows,
phone, tablet, light, real Chrome and the Codex review are later gates.

## ds.t21 — no Allow grabs switch (2026-11-25)

The user found it confusing that releases could be searched but not grabbed, and chose to drop the switch ("drop",
2026-11-25). Grabs are allowed once acquisition is ready: a verified indexer, a selected, enabled and tested download client and
a default quality profile. The 5-second hold stays ("A grab can be cancelled for 5 seconds before it is sent", now the help of
Grabbing's Download client). Automatic grabs keep their own gate, Automation's *Search and grab on a schedule*, off by default,
so a fresh install still grabs nothing by itself. The plugin no longer reads its stored `Enabled` column (no migration; an install
updated with the switch off grabs again), `Settings/Acquisition` answers `enabled` equal to `ready` and PATCH ignores it for
older webs and scripts; `acquisition_disabled` is gone except as the history sentence of grabs that failed with it. The wizard's
fifth step keeps its id `enable` and is titled *Grabbing*; the Dashboard page loses its checkbox. Owner: Phase 4 (manual grab),
with Phase 7's settings and wizard.

**Status 2026-11-25: built (not accepted).** Plugin `fix/stub-cleanup-own-folders`, web `fix/drop-allow-grabs`.

## ds.t22 — pages load faster on the production copy (2026-11-25)

The user found pages slow to load ("about a couple of seconds"). Measured on the production copy (28096, the real library) with a
request timer per endpoint section, the time went to three places; each is fixed without changing any answer (the responses of
Browse, the entry lookup, the entry detail and the ratings read compared field by field before and after; the cast line of all
198 titles of Home, Movies and Shows compared name by name):

- **One title's access check listed its whole library.** `LibraryAccess.CanRead` for one entry, the lookup by item, the detail's
  series and the readable-episode check each read every movie or series of the library to find one id (100–600 ms a request,
  about four times per title page). `LibraryAccess.NativeItem` runs the same query narrowed to the item's presentation key; a key
  that holds more than one item still decides through the whole listing.
- **The detail re-read entry-wide rows per episode.** `VersionReader` reads an entry's import labels, imports, seed releases and
  keeps once per detail instead of once per on-disk episode.
- **The grid's cast line** asked Jellyfin for People on 100 items (1.3–1.8 s, after Browse). `POST /JellyfinMod/Browse/Cast`
  ([API](API.md#combined-browse)) answers the same two names from one people query (about 0.36 s).

| Endpoint (median of 7, warm) | Before | After |
| --- | --- | --- |
| Entries?jellyfinItemId, Lupin / Adolescence / a movie | 146 / 32 / 76 ms | 39 / 30 / 33 ms |
| Entries/{id}, Lupin / Adolescence / a movie | 320 / 162 / 91 ms | 100 / 54 / 48 ms |
| Ratings/Items/{id}, Lupin / Adolescence / a movie | 143 / 30 / 74 ms | 35 / 29 / 32 ms |
| Cast line for 100 titles | 1762 ms (People) | 379 ms (Browse/Cast) |

Page data ready (headless Chromium, in-app navigation in a fresh session, median of 5 runs, the deferred watched-date read left
out): Lupin 706 → 396 ms, Shows with its cast line about 2.4 s → 1.0 s, Movies about 1.6 s → 0.45 s; a repeat visit (cast line
cached) is unchanged at about 0.5 s for Shows and 0.2 s for Movies. Adolescence and a movie were already bounded by upstream's own
reads (Similar, the next-up item) and are unchanged. A full reload of Home spent about 0.9 s on the rows' People reads (one run);
they are Browse/Cast reads of about 0.1 s now.

Left: Browse itself (Shows about 0.45–0.5 s: the library listing and one item DTO per row; Jellyfin's batch DTO call would save
about half but answers `UserData.Key` differently, so it was not used), upstream's own title-page reads (Similar, the next-up
item), the cast line still waiting for Browse, `config.json` read once per React root (about 10 small reads a title page).

**Status 2026-11-25: built (not accepted).** Plugin `fix/stub-cleanup-own-folders`, web `perf/page-load`.

**2026-11-26, Codex Astra's performance review (web, `main-items`), built (not accepted), first look on the production copy:**
A1 a season's, an episode's and a person's page read no ratings and no parent series for the ratings' links and settle the
ratings slot when the type is known (first visit, median of 3: season 216 → 171 ms, episode 244 → 172 ms; series reads per
visit 2 → 1 and 1 → 0); A3 Home holds for its notices only for an administrator (an administrator's reads at the route's
entry saved nothing and were dropped); A6 the mod and upstream's controller share one in-flight full-item read (2 → 1 per
first visit; a movie 271 → 225 ms with A1); A7 no stock `/Items` grid query while Browse says the combined grid owns the page
(each page, sort or letter: 1 → 0, same rows; a first visit keeps both). A2 (the bar spacer's 61 px jump) was not reproduced
on Home ↔ title, library, search or the `/video` redirect; the player path needs playback and was not run.

## ds.t23 — the Home hero on a phone held sideways (2026-12-07)

The user found the phone's Home hero squeezed when the iPhone is held sideways: the bar on the title, the text climbing under it,
Play stretched across, the Dynamic Island over the menu. Approved design (the user, 2026-12-07: "approved, build the iPhone
landscape hero"): workspace `reviews/phone-landscape-home/mockup`. Only the phone page in landscape changes: the hero fills the
window's height, the title, facts, one line of description and the split row sit left in a column 61.8 % of the safe width over a
side shade, and the bar and Home's rows keep the safe-area insets + B. Guide: [title pages](design/guides/title-pages.md) (Home
hero on a phone held sideways), [top bar](design/guides/top-bar.md). Owner: this slice.

**Status 2026-12-07: built (not accepted), gate 1** on beta in Playwright WebKit (iPhone, 844×390 and 932×300 with the insets
stood in at 47 px; 390×844 upright unchanged). Not run: the user's iPhone, other layouts, the light theme, a movie or series in
the hero, real Chrome, the Codex review.

**Status 2026-12-07: accepted, merged to master.** The user approved the build ("Looks okay"); a movie and a series in the hero,
dark and light, passed on beta. Codex gpt-6.1-sol high: approve after fixes (P2 the sideways query also caught a mobile-layout
iPad and a narrow desktop window; P3 accents clipped on the one-line title), both fixed and the delta approved. Not run: the
user's own iPhone.

## ds.t25 — the top bar stands at once (2026-12-22)

**Built (not accepted).** The user: "when home page opens first the top bar has one style and then changes and you can see it". Cause, measured frame by frame at CPU 6× on the production copy: on the computer the bar was drawn before the signed-in user and the libraries were known, so Shows and Movies arrived about 350 ms later and pushed the field, and the bell arrived about 1 s later still (once Home stood, ip.11) and moved SyncPlay and Cast 51 px left. On the TV the legacy header's paper band faded in under the page and its own buttons showed for about 50 ms before the bar, overlapping it for a frame, because `html.jfmod-chrome` waited for the signed-in user; then Shows and Movies arrived and shrank the field, then the bell came. Now the bar is held hidden until the user and the libraries are known and shows complete in one frame, the bell stands from that frame and only its count comes later, and on the TV the page's marker follows the route from its first frame and CSS keeps the legacy header's buttons hidden on mod pages. No look changes. Playwright Chromium, CPU 6×, cold start of Home, medians of 7 (before → after): the bar's first frame computer 206 → 584 ms and TV 520 → 635 ms (it now waits for what it draws), the bar complete 1365 → 584 ms and 1373 → 635 ms, the hero's words 825 → 800 ms and 833 → 719 ms, the first card 938 → 855 ms and 963 → 883 ms. With every API answer slowed by 250 ms (medians of 3): the bar's first frame computer 220 → 1822 ms and TV 1528 → 1854 ms, the bar complete 2719 → 1822 ms and 2720 → 1854 ms, the hero's words 2081 → 1968 ms and 2053 → 1947 ms; the bar now shows with the page instead of before it. These runs start with no saved query cache (a returning browser has the libraries saved and waits only for the user). The phone (it waits only for the user) and the tablet draw one bar layout in every visible frame. Not run: real Chrome, the LG TV, TV 1280 × 720, the light theme, the Codex review. Guides: [top bar](design/guides/top-bar.md), [notifications panel](design/guides/notifications-panel.md).

## ds.t26 — the Add to Library page on the title page's hero (2026-12-22)

The page of a TMDB movie or series that is not in the library (TM2, `#/details?tmdbType=…&tmdbId=…`) still drew the old poster
head (D288–D295) while the library's title pages had moved to the ds.t20 hero. Approved design (the user, through the
coordinating session: "Approved"): workspace `reviews/add-to-library/mockup`. On a computer and the TV the page draws the library title page's hero
from TMDB's answer: the facts line, the ratings pill with TMDb only, **Add to Library** alone in Play's glass (no Add and
Download), the description and credits; a series the season pill and the episode row on its first season; Cast (actors only)
and About below. After Add the library page opens as before, in the same layout. The phone, a tablet and a TMDB season's or
episode's page keep the poster head. Cost: a series reads its shown season once more (`Discover/Title?season=N`; the plugin
returns episodes only for a season asked for), after the hero is drawn; a movie reads nothing new. Guides:
[title pages](design/guides/title-pages.md) (The Add to Library page), [ratings](design/guides/ratings.md),
[buttons](design/guides/buttons-and-row-actions.md). Owner: this slice.

**Gate 2 (2026-12-22, the user passed gate 1: "yes"; the TV description keeps up to 4 lines, "keep buttons on the same position
everywhere"):** the page follows the library title page's layout rule everywhere: the hero on a computer, a touch tablet
(`tabletAsComputer`) and the TV; the poster head on a phone and a window under 900 px without touch (title, *Directed by* /
*Created by*, year, runtime, age badge, TMDb, a series' episodes and seasons; Add, across the split row on a phone; the
description at 3 lines; the library's fact lines; the season pill and slider; Cast; no About); the light theme on every layout. The TMDB page's
old poster head now serves only a TMDB season's and episode's page (its series Seasons row is gone). The TV focus fault seen at
gate 1 is not one: opened from the search grid with OK, Add has the focus; it stays in the top bar only when the page was opened
while the bar held it (focus ownership).

**Status 2026-12-22: built (not accepted), gate 2 matrix run** on the local environment echo (12096), built from a merge with
`preview/staging-20261214` (plugin `preview/staging-20261218`), in Playwright Chromium and then headless real Google Chrome:
computer 1920, touch tablet 820, phone 390, a window 820 wide without touch, TV 1920 and TV 1280, dark and light; not in the
library (a movie, a series, a title with no backdrop, score or description, a two-line name, a series whose only season is
Specials, a series whose Specials TMDB will not answer), Add pressed (OK on the TV), the added and downloading states (stand-in
Torznab and Transmission at 42 %), season switching, the TV's search → OK path and a TMDB season's and episode's page. All pass
but one: under the poster head (phone, narrow window) the library page opened by Add has no *Directed by* / *Created by* line
until Jellyfin reads the new item's people (not within 150 s on echo; there after a later refresh), so its main button starts a
line (25 px) above where Add stood; with the people read, the places match. Not run: the LG G2, the Codex review.

**Status 2026-12-22: built (not accepted), gate 1** on staging 28096 in Playwright Chromium (computer 1920×1080, TV layout,
dark; a movie and a series not in the library): season switching (one read per new season, none on going back), the TV path
Add → season pill → card → Cast and back, OK on a card selects, a card's title opens the TMDB episode page. Not run: the phone, the light theme, real Chrome, the LG G2, the Codex review.

## nr — New Releases on Home (2026-11-28)

A Home row under Start Watching: the aired seasons and episodes not on disk of shows the user has watched, a season out in full as
one card, a season airing as its latest aired episode not on disk, each labelled `Aired 24 Dec` (`'25` when not this year), newest
first until watched, the first 20 on Home and every card on the New Releases page (`#/newreleases`, List, Calendar and Posters
views, List by default). A card's placeholder next episode leaves Continue Watching (D284 narrowed, the user 2026-11-28). Owner:
P7.S6 (Home rows) for the web, Phase 1's catalog for the refresh and the endpoint. Plan: [NEW-RELEASES.md](NEW-RELEASES.md).

**Status 2026-11-28: built (not accepted).** nr.t0–nr.t4 on plugin and web `feat/new-releases` (deviations in
[NEW-RELEASES.md](NEW-RELEASES.md)); waiting for the user's test on the production copy, then the reviews.

## nb — the notifications bar (2026-12-01)

A bell in the top bar before the avatar, with the count of new rows, opening a paper panel that slides in from the right (like
Subtitle Appearance): New Release (the cards of the user's own New Releases aired in the last 30 days (the user's decision),
judged new by air date, read at list time, gone when played or downloaded, or 30 days after airing),
Available (an automation run skipped a release for minimum score or seeders, one row per title), Ready to Watch (an import
finished, one row per grab, filtered by the viewer's access) and System (administrators, or the one person it is for (the user's
decision: per person), one row per key and person; migration `NotificationUser`; it opens its Settings section or an in-app
route it names, `href` starting `#/`, migration `NotificationHref`). Seen on open; no
per-row read state, dismiss or Mark All Read; stored rows kept 30 days, at most 50 rows. Plan and mockup: workspace `reviews/notifications/`
(approved by the user 2026-12-01); guide [notifications-panel.md](design/guides/notifications-panel.md). Owner: this slice (nb);
the plugin's table `Notifications` and `NotificationsSeen` (migration `Notifications`), `GET /JellyfinMod/Notifications`,
`POST /JellyfinMod/Notifications/Seen`.

**Status 2026-12-02: accepted** (the user's re-verify on beta: "looks good"), **merged to `master` in both repositories without
a Codex review** (the user: "Continue but don't use Codex for review for now"; "Merge notifications to master"). Gate 1 (computer and TV) approved by the user
2026-12-01. Gate 2 passed on beta 2026-12-02: computer, tablet, TV 1080 and 720, phone, dark and light, Playwright Chromium and
real Chrome; end to end an Available row from a real automation run that skipped a release (an episode's preselected in the
picker, a movie's), a season pack's single Ready row through the real import, per-person System rows (two people, neither sees
the other's), the bell's count after an import without a reload; all plugin suites. Not run: the user's re-verify, a physical
TV. Findings left open: the light theme's caption reads 4.32:1 (the approved 61.8 %); a person's System row leads to Settings,
which is for administrators only; a season card leaves the list 30 days after its first episode aired.
Out of scope (the user): toasts, push, per-type settings, dismiss, a full page, real System events.

## nm — messages into the notifications bar (2026-12-02)

The user: "move all jellyfin / jellyfinmod messages into bar". Taken as events and problems only (Q1 not answered, taken as
recommended: *Saved*, *Added* and the other click feedback stay toasts; confirmations and playback errors stay dialogs). A fifth
type, **Needs Attention** (`attention`, read at list time from the Queue's blocked, failed and stalled downloads; seen by
administrators, with Open Queue, and by the person who asked for the download or added the title, whose button opens the title page), and five
**conditions** as System rows that come and go with their problem (`NotificationStore.ConditionAsync`, checked when a list is
read, `Services/NotificationConditions.cs`): disk space low, download client offline, indexers not ready, setup not finished,
restart pending (for administrators). The Home setup banner is removed with its Home hold (Phase 14 already replaced the Trakt
reconnect notice with the person's own Trakt row, which owns it and gets the link glyph here);
the wizard's *Hide the Home Banner* is *Stop Reminding Me*. No table, no migration. Owner: this slice (nm), on top of nb. Proposal,
inventory, mockup and build plan: workspace `reviews/notifications/messages/`; guide
[notifications-panel.md](design/guides/notifications-panel.md).

**Status 2026-12-03: built, gate 2 (not accepted).** Gate 1 (computer and TV, dark) approved by the user on beta. Gate 2 adds: the
person who added a title counts as a requester of its stopped downloads (the user: "yes"; the add's `added` History record carries
`userId`, so no column or migration), the bell on JellyfinMod Settings too (the original toolbar on computer and phone, the end of
the TV's legacy header row), a probe that times out kept the minute like an answer, and the e2e runner that looked for the
removed setup banner checks the bar's row instead (`setup-wizard.mjs`; Phase 14 deleted `trakt-export.mjs` and `trakt-export-matrix.mjs`
and its own runner checks the person's Trakt row). Rebased onto Phase 14 (native Trakt): the slice's own *Reconnect Trakt*
condition is dropped, since Phase 14 owns the person's Trakt row and the administrators' Trakt rows. Matrix on beta in
Playwright Chromium and Google Chrome (computer, TV 1920×1080 and 1280×720, phone; dark and light; oleksii and nata; Home,
Settings, Queue and `#/catalog/trakt`). Not run yet: the Codex review; live, the disk, indexers and restart rows (suite only).

The user, 2026-12-04: on TV Settings the bell after the clock is OK ("bell after clock ok"), and removing the Home setup banner is
confirmed ("banner removal yes").

**nm.7–8, read state and copy that fits (2026-12-04): built, gate 1 (not accepted).** Proposal
`reviews/notifications/messages/READ-PROPOSAL.md`, mockup `read.html`, approved by the user "1a 2a 3a". nm.7: the nine System
rewrites (the six Trakt rows are Native Trakt's copy, changed in place), the phone's title on two lines and detail on four, and
Settings › Download Client, Indexers and Trakt (the refused app) repeat their row in the section's notice (the list's new `code`).
nm.8: a read state per row replaces Seen on open: table `NotificationReads (UserId, Key, ReadAt)` (migration
`NotificationReads`), `POST /JellyfinMod/Notifications/Read?asOf=` with row ids or none for Mark All (which moves
`NotificationsSeen.SeenAt`, kept, and drops that user's older reads), `POST Seen` removed, `isNew`/`newCount` now
`unread`/`unreadCount`, reads pruned after 30 days; the panel's Mark as Read check (computer hover, TV Left; none on touch), Mark
All as Read in the head while something is unread, New holding the unread rows and Earlier the read ones. Gate 1 on beta in
Playwright Chromium (computer and TV 1920×1080, dark, oleksii). Not run yet: phone, tablet, light, TV 1280×720, Google Chrome,
nata, the e2e runners, the Codex review. Gate 1 approved by the user 2026-12-04 ("yes"); the computer showing the check on keyboard
focus only after a key (a click on the bell also focuses the first row), where the mockup shows it on any focus, accepted ("ok").

**Status 2026-12-04: nm.7–8 built, gate 2 (not accepted).** Matrix on beta in Playwright Chromium and Google Chrome: computer,
TV 1920×1080 and 1280×720, phone 375 and 360 px; dark and light; oleksii and nata; Home, Settings, Queue and `#/catalog/trakt`;
nothing read on opening, the check (computer hover, TV Left and OK; none on the phone), read by opening a row, the next open (New
and Earlier), Mark All and the open after it, Esc giving the bell its focus, nata reading her row while oleksii's copy stays
unread, the phone's two title and four detail lines in use with nothing cut. Section notices live: Download Client (the offline
client), Indexers (a real automation run paused because acquisition is not ready) and Trakt (a stored refused-app row: this build
carries no Trakt app, so the refusal itself cannot happen on beta). Not run: `setup-wizard.mjs` (beta is not among the local
environments it accepts, and its setup is unfinished), `trakt-native.mjs` (it needs an environment started with the Trakt
stand-in and a build with the stand-in's test app), the tablet layout, Back as its own close path (only Escape was pressed), the
refused-app trigger (no suite raises it), the physical TVs, the Codex review. Seen and left as proposed: the phone's caption can
cut (*NEEDS ATTENTION · Yesterd…*). The first matrix order (a hash change to the Trakt page right after sign-in) logged an
unhandled `CancelledError` on the phone, before any read, while the bar's first `UserViews` load was aborted; the matrix lets
Home settle first, and the bar's cancelled load is a follow-up for its owner.

**Status 2026-12-04: nm accepted and merged.** The user re-verified on beta and approved ("Approved"). Rebased onto Phase 14's
f1–f2 fixes; all 14 plugin suites passed. Codex review (gpt-6.1-sol, high) of `origin/master..feat/messages`: three P2s, then
four re-reviews of the fix deltas until approved (nm.9): the title's adder counts only when automation asked for the download (a
download a person asked for stays theirs; `GrabOperation.RequestedBy` is never empty); a torrent missing, back and missing again
gets a new `import_blocked` record and date (only a returned missing torrent clears it, so import turned off still writes one
record, checked in Phase 5); a read the server refuses is given back as unread in the open panel and the cached list, and reads
are sent one at a time. Re-run: Phase 1 smoke, Phase 4 and Phase 5 suites, the refused-read checks in Playwright Chromium and
Google Chrome on beta (the last change, reads one at a time, in Chromium only). Follow-ups stay as listed above (the cancelled
`UserViews` load, the phone caption, the untested runners, tablet and Back).

## pc — player controls redesign (2026-12-05)

The video player's controls redesigned for every layout: phone and tablet YouTube-style (centre transport with the user's skip
lengths, double tap to seek with a ripple, bar, times and tools along the bottom), iOS drawn as AVPlayer, the TV as Netflix /
YouTube on TV (option b), Previous Episode first in the phone's More (decision A). Design, decisions and mockup: workspace
`reviews/player-controls/` (approved by the user 2026-12-05); guide [player-controls.md](design/guides/player-controls.md).
Owner: this slice (pc) for the player's controls; the countdown and Skip button stay IDB3's
([autoskip-countdown.md](design/guides/autoskip-countdown.md), [skip-button.md](design/guides/skip-button.md)), placed here.

**Status 2026-12-06: pc.1 built, gate 1 (not accepted).** The first look: the iPhone held upright only (no title, Close / PiP /
AirPlay discs, centre transport, double tap, bottom block, seeking, paused, Previous Episode in More, the countdown's and Skip's
place), on web `feat/player-controls`, deployed to beta and shot in Playwright WebKit as an iPhone (390×844). Upstream's
`video/index.js` is untouched; the behaviour is mod code (`integration/playerTouch.ts`), the More adapter in
`playersettingsmenu.js` and one string (PHASE7 §3.2). Not built yet: Android, iPhone landscape, tablet, computer, TV, the tabbed
Audio / Subtitles / Quality sheet, the chapters strip. Not run: the matrix, real Chrome, a physical iPhone, the Codex review.

**Status 2026-12-07: pc.2 built, gate 2 (not accepted).** Gate 1 approved by the user 2026-12-07. Built on the same branch: the
Android phone upright (Back, a one-line title cut at a whole word, Cast, PiP, elapsed / total, Previous Episode first in
Settings), the phone sideways on iOS and Android, the touch tablet both ways (the iPad follows the iPhone, the Android tablet the
Android skin, Previous · Next Episode at the bottom left), the computer refinements (fade to 61.8 % at the title, φ type and
timeline, the bar grows while seeking) and the TV option (b) (`integration/playerTv.scss`; with the controls hidden OK only shows
them, Left / Right show them and seek). Gate 2 approved by the user 2026-12-07 (Android without a device). Deployed to beta and run as the
layout matrix in Playwright Chromium / WebKit and Google Chrome (workspace `reviews/player-controls/gate2/`). Not built: the
tabbed Audio / Subtitles / Quality sheet, the chapters strip, iOS chapters, the TV volume and chapters in More. Not run: webOS on the C1, physical phones and tablets, the Codex review.

**Status 2026-12-07: accepted on touch and the computer, merged to master; the TV built (not accepted).** The user approved the
phone held sideways ("Approved") and asked for the review and merge. Android sideways passed in Google Chrome. Codex gpt-6.1-sol
high: approve after fixes (P2 TV OK swallowed Enter on the subtitle appearance fields; P2 taps on different halves or a second
finger seeked), both fixed and the delta approved. The TV option (b) waits for the user's test on the C1 once the other features
are ready.

## grp — Get a Release rows and partial packs (2026-12-13)

The release picker's row on the computer and the TV becomes design A′ (workspace `reviews/release-picker-rows/`, the user's
decisions 2026-12-13): the quality word, then a season search's coverage as plain text (`9 of 10`, a full pack `10 of 10`), the
flags, at most two audio and two subtitle languages with the user's preferred ones first and `+N`, then the media marks with one
audio mark and Atmos inside it, all on one line while they fit; the TV picker moves onto B with 50 px actions. The plugin lists
partial season packs (a run of two or more episodes of the season, `9 of 10`) in a season search whatever Prefer packs says,
orders by quality first and then the episodes a release fills, rejects one episode in a season search (`One episode (S4:E9), not
a pack.`; the picker says `No pack of Season 4 yet · 9 of 10 episodes have aired` when nothing is left), reads `S04E01-E09` as the
run 1–9, and keeps one audio format with the Atmos flag (a Dolby track with Atmos ranks above DTS). A partial pack's grab fills
the episodes it holds. Automation is unchanged: it still takes season-titled packs only (Prefer packs for automation, default
off, is not built). Owner: P4 (the picker and the pack search). Guides: [release-picker-sources.md](design/guides/release-picker-sources.md),
[media-marks.md](design/guides/media-marks.md). Open: a season-titled pack counts every aired episode of its season (README
question 4, a publish-date count, is not built).

**Status 2026-12-13: built (not accepted), gate 1.** Plugin and web `feat/get-a-release`; first look on a local environment in
Playwright Chromium (computer and TV). Not run: the phone, the light theme, real Chrome, the Codex review.

**Codex Astra review of the web (2026-12-20, grp.3): built (not accepted).** Without the plugin's season total the no-pack line
says only how many episodes have aired. Web `fix/astra-review-web`; not run live (the plugin on beta sends the total).

## ip — Instant pages on the TV (2026-12-16)

Home and the title pages stand at once on the TV and do not move once drawn (the user's approval 2026-12-16 of the mockup
`reviews/instant-pages/index.html` and its five decisions). ip.2: Continue Watching keeps its room while it loads, and each
merged Home row remembers per user whether it was empty, so an empty row draws nothing and a row that comes back empty goes at
the end of loading (decision 4). ip.3: the TV keeps Home alive while a title page or the player is open, so Back shows the same
rows and card in its first frame, and the hero takes the focus as it arrives (decision 2). ip.4: a title page is kept on Back
(upstream's view cache, still 3 views, decision 3) and re-reads its item when shown again or when its user data changes, so the
watched mark and Play are current after the player. ip.5: the TV's title page shows at once with flat placeholders in the final
boxes and the track line keeps its room until its labels are final (decision 1, replacing the 2026-11-25 one-go reveal). Back to
the Movies and TV grids is out of scope (decision 5). Owner: this slice. Upstream patch: one listener in `itemDetails/index.js`
(PHASE7.md patch table). Guides: [title-pages.md](design/guides/title-pages.md), [track-dropdown.md](design/guides/track-dropdown.md),
[poster-card.md](design/guides/poster-card.md).

**Status 2026-12-16: built (not accepted), gate 1.** Web `feat/instant-pages`; first look on the local environment charlie in
Playwright Chromium, TV 1920 × 1080, CPU 6× with a 250 ms API delay (workspace `reviews/instant-pages/measure/`). TV only: Home
kept on Back, the placeholders and the held track line. Every layout: title pages kept on Back and re-read when shown, the merged
rows' loading and memory, the track line's one-row fit skipped while its page is hidden, and user-data refetches held until
playback stops. Not run: the computer, phone and tablet, TV 1280 × 720, series pages, real Chrome, the LG TV, the Codex review.

**ip.6 Home hero piece by piece (TV), 2026-12-17: built (not accepted), gate 1.** The user approved the mockup
`reviews/hero-loading/index.html` ("Home hero, piece by piece - looks good, let's try it") and decided the app's start
("remember last hero, but add a check if it's changed ... it waits for the right one"). On the TV the hero's text, buttons and
Play show the frame it is chosen, the backdrop fades in under them (φ⁻³ s), and the ratings pill holds its place with the spinner
until its values answer. When the app starts, it asks the hero's own first read (the plugin's Continue Watching, with the
parameters it was last asked with) unless the cache holds it from the last minute, with the ratings defaults and the head movie's
ratings, as soon as it has signed in and before Home mounts; the TV's hero chooses only from a settled read, so it is never drawn
from an old row and then replaced. The TanStack cache lifetime (24 h, `ModApp.tsx`) is unchanged. Every layout: the read's
parameters are remembered and the hero reads the ratings defaults at mount (no visible change; not run off the TV). Guides:
[title-pages.md](design/guides/title-pages.md), [ratings.md](design/guides/ratings.md). Measured on charlie, Chromium, TV
1920 × 1080, CPU 6×, API +250 ms (workspace `reviews/hero-loading/measure/`): cold start with a movie hero, text from 2189–2232 ms
to 1292–1430 ms, at Home mount (1236–1356), with its values; warm unchanged (about 1070 ms); a warm start over a row older than a
minute after watching elsewhere draws the new hero at once (was: the old one, replaced 400 ms later); CLS warm 0.013 and cold
0.032 as before (the cold value is the pre-existing Continue Watching cell move); Back to Home still kept (CLS 0, focus restored,
no second fade). Not run: the computer, phone and tablet, TV 1280 × 720, the light theme, real Chrome, the LG TV, the Codex
review.

**ip.10 Less script before Home, 2026-12-20: built (not accepted), gate 1.** The user approved two changes to the app's start that
change nothing in how Home looks. Every page but Home, the title page's frame and Favorites now loads on its own, as upstream's pages
do (`shell/ModAppRouter.tsx`): Movies and TV, Search, Settings, Setup, the preferences pages, Trakt and Sign In. The title page's own
drawing and the release picker load apart too (`integration/titlePage.ts`, `integration/openPicker.ts`); what a title page needs from
the press stays at the start (`integration/titleOpening.ts`), and Home's hero takes the Play button's parts from `design/playParts.tsx`
instead of the whole series page. Once Home stands (`utils/homeStands.ts`: the hero chosen, a card painted; three seconds at most) and
the browser is idle, the title page, Movies and TV, Search and the picker are loaded one at a time. No upstream file is changed.

Measured on beta's server with a copy of each build in front of it, Chromium, TV 1920 × 1080, CPU 6×, one browser at a time, a fresh
profile per block, medians of 9 runs each: script before the first card 6458 to 5483 KB unpacked (1502 to 1253 KB sent, 98 to 90 files),
script time to the hero's text 549 to 515 ms, first request 685 to 659 ms, text 1114 to 1084 ms, first card 1249 to 1211 ms. The first
title page opened three seconds after Home 204 to 141 ms (the computer 226 to 156 ms). Slower, CPU 6×: a title page pressed in the
first card's own frame 173 to 197 ms, Search 82 to 103 ms, Movies 64 to 79 ms. Left alone: upstream's library toolbar and the
dashboard's routes, a few ms each. Computed styles of every element and screenshots of 18 pages are the same in both builds, TV and
computer 1440 × 900, also after other pages had loaded their styles; only Settings differs, in the text of the bundle's own id. Not run: real Chrome, the phone and tablet, TV 1280 × 720, the light theme, the LG TV, the Codex review.

**ip.11 Requests that wait for Home, 2026-12-20: built (not accepted), gate 1.** The same approval. Until Home stands (ip.10's
signal) these are held: the notifications, the download queue, Quick Connect and the SyncPlay groups (the closed menus of the bar are
drawn then, or when pressed) and the three reads of titles without a file, unless this browser has no kept answer to draw from. Health
is asked once (`usePluginHealth` takes the capabilities' read), and the cast lines of Home's rows share one request. While the queue is
unread the Not Downloaded marks stay hidden, as before, so none shows and then changes; at a start this now lasts until Home stands
plus the read (1.5 s at most). Everything the hero and the rows draw from leaves when it did. Health drives which features show; the
"Reload the page" notice after a server update reads the settings overview, not Health. No upstream file is changed.

Measured as ip.10. This change alone, against ip.10, TV, CPU 6×, 12 runs each: text 1088 to 1046 ms, first card 1223 to 1158 ms.
ip.10 and ip.11 together against before: 28 to 26 requests, 21 to 13 of them before the hero's text. TV, CPU 6×, 12
runs each: text 1102 to 1030 ms, first card 1230 to 1135 ms, Home still 1228 to 1132 ms, script to the text 540 to 488 ms, first
request 682 to 639 ms. With 250 ms added to every answer, 9 runs: text 2314 to 2246 ms, first card 2648 to 2566 ms. With no slowing:
text 354 to 342 ms, first card 382 to 342 ms. No kept answers, CPU 6×: text 1119 to 1053 ms, first card 1259 to 1166 ms. The computer
1440 × 900, CPU 6×: text 1125 to 1070 ms, first card 1293 to 1218 ms. Openings, TV, CPU 6×: a title page three seconds after Home 211
to 146 ms, in the first card's frame 174 to 208 ms, Search 82 to 102 ms, Movies 62 to 77 ms. A start with a download on a Home card
(queue answer given in the browser, not a live download), CPU 6×: the mark shows 1448 to 1349 ms after the start on the TV, about 0.1 s
after its card. `card-progress.mjs` fails the same five checks on the old build and the new (beta's Season 1 card and the queue count)
and passes the same others. Not run: as ip.10, and a live download.

**ip.12 Title, text and picture first, 2026-12-20: built (not accepted), gate 1.** The user: "spit them first including text when you
open a show or movie and only then the rest of the stuff"; the order approved on the mockup workspace `reviews/title-first/index.html`.
On a computer and the TV a press on a movie or a series draws the page's first frame at once (`integration/titleFirst.tsx`): backdrop,
title, facts, description and people, with flat shapes for the rest. The mod's page and upstream's controller start only once that
frame has been painted, after at most 0.236 s more for a picture on its way. Found on the way and fixed, since they moved the
page: on a computer a movie's track line fell away for a frame, and the ratings pill glided in from the width of its stand-in. The
opening log tells the first frame's text and picture apart from the last part, and no longer takes Home's loading cards for its first
row. No upstream file is changed. Look and rules: `design/guides/title-pages.md`, First frame and preload.

**ip.13 Preload the selected title, 2026-12-20: built (not accepted), gate 1.** The user: "Can you preload when selected? And keep
let's say 50 recent ones?" (`integration/titlePreload.ts`). A card selected for 0.382 s reads the title it opens and its backdrop; the
last 50 selected or opened stay in memory, for one user and server.

Measured for both on beta's server with a copy of each build in front of it, Chromium, one browser at a time, builds alternated, a
fresh profile per run, medians of 9 runs, in ms before to after: from the press to the first frame with title, text and picture, and
to the last part (buttons, tracks, ratings, row). 20× is nearest the user's TV.

| | first frame, TV 20× | last part, TV 20× | first frame, TV 6× | last part, TV 6× | first frame, computer 6× | last part, computer 6× | first frame, computer 20× | last part, computer 20× |
|---|---|---|---|---|---|---|---|---|
| Show, selected 1 s | 1684 to 216 | 1957 to 1950 | 498 to 61 | 529 to 579 | 769 to 65 | 769 to 764 | 2202 to 222 | 2501 to 2492 |
| Movie, selected 1 s | 1170 to 195 | 1428 to 1454 | 346 to 57 | 433 to 476 | 393 to 62 | 411 to 499 | 1283 to 214 | 1391 to 1665 |
| Show, pressed at once | 1666 to 505 | 1884 to 2005 | 525 to 149 | 533 to 581 | 778 to 172 | 778 to 768 | 1840 to 622 | 2487 to 2655 |
| Movie, pressed at once | 1125 to 502 | 1431 to 1509 | 340 to 144 | 422 to 460 | 408 to 172 | 411 to 503 | 1313 to 622 | 1411 to 1771 |
| Show, cold link | 5674 to 4436 | 5881 to 6034 | 1687 to 1324 | 1731 to 1828 | 2035 to 1377 | 2036 to 2026 | 6196 to 4737 | 6925 to 6957 |

**The last part is up to 6 % later on the TV at 20×** (a show selected first is not; 4 to 10 % at 6×), and more on the computer's movie, whose tracks
now show once, with their final labels. The buttons alone are 309 ms later on a show pressed at once (1666 to 1975, TV 20×).
Passed on TV 1920 × 1080 and computer 1440 × 900, dark: every box of the first frame keeps its place in the finished page (under
0.6 px; widths of shapes change), also with a tagline, no backdrop, no text and a late picture (answers changed in the browser); moving past cards reads nothing; the opened page takes the kept picture without a request; the 51st title
drops the oldest; Back to the same card and scroll; arrows, Back and OK before the buttons; sign out and in empties the store; a
failed read ends as before; a show opened again, Back to it from a cast member and to a movie from the player; a season's card and a
Movies grid card; the phone's loading row keeps its height. A movie without a file was only simulated: it has no track shapes, but the
text under its buttons moved up 17 px on the TV (13 px on the computer), since that page came with no main button. Not run: real Chrome, the phone and tablet, TV 1280 × 720, the light theme, a switch to another user, a
real title without a file, the LG TV, the Codex review.

**ip.14 A series' head first, its rows after, 2026-12-20: built (not accepted), gate 1.** The user: "yes, build the page code and
repeated calls fixes". A profile with source maps (Chromium, TV 1920 × 1080, CPU 20×, staging 28096 read through a proxy that drops
writes) showed the page never idle and its time spread over work done more than once: the mod re-read upstream's hidden page 29
times while the controller filled it (290–325 ms of script on a series), the hidden Home redrew every card at the press (the queue
hook handed each card a new object on every fetch state), and each new React root of the page waited a render or two for the
signed-in user before its first read (1–1.3 s). On a computer and the TV a series' page now builds the buttons, tracks, ratings and
episodes row first and the rows under them (Cast, Guest Stars, Next Up, More Like This, extras, About's foot) after it is shown, in a
task a key press is served before; their place is held a screen high, so nothing moves, and a key pressed before they come builds
them before the page's own key handler runs, so Down reaches Cast. A movie's first row is in its first screen (its top at 723 of
1080 px on the TV), so a movie builds its rows with its head as before. On every page the hidden page is read once a frame and its
rows only when they changed; the page's roots take the app's known server, user and token at once; Home's cards keep their answer.
Look and rules: `design/guides/title-pages.md`, The head first. No upstream file is changed.

**ip.15 One read each, 2026-12-20: built (not accepted), gate 1.** The user, on the wasted reads ("title details and seasons are each
read twice, and Live TV is checked although this show has nothing there"): "fix these". One read of the item (upstream's theme
music takes the press's read; a movie's file chooser takes the streams from the visit's read), of the seasons (upstream's
controller takes the page's read, asked with both sets of fields) and of the entry (the watched refresh no longer takes upstream's
first binding for a toggle) per opening. A series' Upcoming schedule is not read for a user without the Live TV permission, nor when
the user's views have no Live TV, which the server lists exactly when Live TV is on for the user (the permission, and a tuner or a
second service); a user who hid any view from My Media, or views not read yet, count as yes. The opening's entry reads go out at
once with `fetch` (axios sent its request 0.5 s after it was asked, at CPU 20×, behind the page being built; a series' row waits
for it), with axios as the fallback. Freshness unchanged: watched, progress and files come from the visit's own read. Upstream
patch: `itemDetails/index.js`, two adapters (PHASE7.md §3.2). Rules: the guide, One read each.

**Codex Astra review of the web (2026-12-20, ip.4, ip.12, ip.13): built (not accepted).** A placeholder page kept for Back opens
its imported file's page only when shown again, never over another page; a series page's episodes, their files and the picked
episode are read again on a user data change and when the kept page returns; a kept page hands upstream's controller the user data
of the version it shows (by item id) and refreshes the watched and favourite buttons; leaving a title page ends its visit, so a late
read draws no first frame; a read made for one user caches nothing once another is signed in. Web `fix/astra-review-web`. Checked on local beta and echo (Jellyfin 12.4), Playwright Chromium, computer layout, failing before the fix and passing
after: the placeholder swap (import completion simulated in the browser's copy of the entry answer), a late title read, and a series
page after playing an episode (Resume, seek ahead, Back shows the new time and Play resumes there; three episode reads after Back). A
movie's kept page after playback and a slow title left and opened again pass on both builds (regression). Not run: the version and
second-user cases (one version and no second test account on the envs), the LG TV, real Chrome.

Measured for both together on beta's server with a copy of each build in front of it (before: `feat/instant-pages` at 199438e9c9),
Chromium, one browser at a time, builds alternated, a fresh profile per run, medians of 9, in ms from the press, before to after:
first frame (title, text and picture), the main button focused (the computer focuses nothing: buttons shown), the row (a series:
the episodes row; a movie: its first row in view), the last part, and requests from the press to 4 s after the page stands. **The
Mac was loaded** (load average 7–9: indexing and a second agent's builds) during the final run; at TV 20× its spread was 1–1.5 s,
so TV 20× is also given from the run before the last fixes (movie rows still deferred, the item seed before the first frame), taken
under a lighter load; the series' path did not change between them.

| | first frame | main button | row | last part | requests |
|---|---|---|---|---|---|
| TV 6×, show selected 1 s | 73 to 76 | 681 to 575 | 681 to 575 | 691 to 575 | 16 to 13 |
| TV 6×, show pressed at once | 194 to 200 | 689 to 567 | 689 to 566 | 696 to 581 | 16 to 13 |
| TV 6×, movie selected 1 s | 66 to 65 | 437 to 431 | 452 to 440 | 542 to 506 | 11 to 9 |
| TV 6×, movie pressed at once | 182 to **189** | 476 to 462 | 469 to 457 | 544 to 495 | 11 to 9 |
| computer 6×, show selected 1 s | 88 to **93** | 929 to 823 | 929 to 823 | 948 to 823 | 16 to 13 |
| computer 6×, show pressed at once | 223 to 223 | 918 to 816 | 918 to 816 | 936 to 816 | 17 to 14 |
| computer 6×, movie selected 1 s | 79 to **83** | 480 to 479 | 514 to 486 | 581 to 548 | 11 to 9 |
| computer 6×, movie pressed at once | 211 to **217** | 512 to **526** | 512 to **527** | 599 to 575 | 12 to 10 |
| TV 20×, show selected 1 s (lighter load) | 230 to 240 | 1881 to 1820 | 1939 to 1820 | 2108 to 1820 | 16 to 13 |
| TV 20×, show pressed at once (lighter load) | 593 to 571 | 2224 to 1900 | 2224 to 1900 | 2282 to 1952 | 16 to 13 |
| TV 20×, show selected 1 s (loaded) | 323 to 306 | 2416 to **2728** | 2785 to 2728 | 3042 to 2728 | 16 to 13 |
| TV 20×, show pressed at once (loaded) | 1179 to 748 | 2736 to 2486 | 2847 to 2486 | 2969 to 2604 | 16 to 13 |
| TV 20×, movie selected 1 s (loaded) | 258 to **303** | 1897 to 1879 | 1928 to 1914 | 2080 to 1993 | 11 to 9 |
| TV 20×, movie pressed at once (loaded) | 712 to 720 | 1899 to 1828 | 1963 to 1852 | 2190 to 2018 | 11 to 9 |

**Slower:** the first frame by 3–7 ms at 6× in four of eight cases (the item seed was moved after the first frame's start, which did
not remove it); a movie pressed at once on the computer shows its buttons 14 ms later; at TV 20× under load a show selected first shows
its buttons later (the page now shows buttons and row together; the spread there is over a second, the lighter run had them 61 ms
sooner). Requests gone: the second item read (show and movie), the second seasons read and the Live TV programs (show), the movie's
third item read and its second entry read; `config.json` is still read once per React root.

Passed on local beta (Playwright Chromium): TV 1920 × 1080 and computer 1440 × 900, a series' rows held at "shown" and no box of the
head moved when they came, layout shift 0, and a movie has no hold; one key while the rows are held builds them before the key's
handler (3 of 3 at CPU 20×); Down from the main button through every section the same pressed at once and after the rows came (movie:
tracks, Cast, About; series: episodes, Cast, Guest Stars, Next Up, About); reads per opening on a movie, a series and a season's
card; a Live TV view in the user's views still reads the schedule (views answered in the browser), none without it; an episode's
page; marking watched (one entry read at the opening, a toggle reads it again; restored); Get Another Quality opens the release
dialog from the page's More (closed, nothing grabbed); played for real 72 s, Back and opened again: the page showed the server's
fresh state (beta's server marked the 180 s test file played, so Resume itself was not reached; restored); ip.13's behaviour checks
(preload, Back to the same card and scroll, early OK and arrows, a cast member's page and Back, Play, the season card, opening again,
sign out and in, no spinner); the phone's row and foot in the same place as before. During those checks beta's Jellyfin stopped once
on its own `WebSocketController.DisposeAsync` exception while many browsers closed at once; it was started again. Not run: real
Chrome, the LG TV, tablet, TV 1280 × 720, the light theme, a movie and a series without a file (beta has none; staging's entry list
could not be read through the test's read-only proxy), a server with real Live TV, the Codex review. A series' held place starts 52 px
above the bottom of the TV's screen (47 px on the computer), so that strip is briefly empty where Cast's heading begins. Left alone:
upstream's hidden controller still builds its own cards and cast (about 300 ms at 20×), each React root reads `config.json`, and a
season's page reads its episodes twice.

**ip.9 Opening times from the TV, 2026-12-19: built (not accepted), a diagnostic to remove once the cause of the slow openings is
found.** The user: "I just opened Tulsa king as series page and it took 5-6 seconds to show it. Add time logs to analyze where it
sticks". TV layout only: a title page, or Home as the app starts, that takes more than 1.5 s to stand sends one text to the server's
log folder through Jellyfin's client log (`POST /ClientLog/Document`, files `upload_Jellyfin Web_*.log`): when the view, the title,
the item's answer, the episodes row and the first picture came, the main thread's stalls over 200 ms, and the ten slowest requests
(path without host, query or token; queued, wait, load). Nothing is sent for a quick opening or when the server has client logs off
(`AllowClientLogUpload`). One module, `integration/openingLog.ts`, started in `ModApp.tsx`, with one line in `titlePage.ts` for the
press. Checked on local beta (Jellyfin 12.4), Playwright Chromium, TV 1920 × 1080: files written for a delayed item and for a slowed
CPU, none for quick openings or the computer layout. Not run: the LG TV.

**ip.7 Speed fixes, 2026-12-18: built (not accepted), gate 1.** The user approved five fixes and a sixth if small. Web
`feat/instant-pages`, which takes in `feat/subtitle-style` (ss.1 to ss.5) so the track lists are the ones the user tests.

- Movie and series pages draw their details from the item; upstream's hidden copy of them is not drawn. Every layout.
- A title page's item is asked for on OK or the click, not once its view has loaded. Every layout; Home's More Info still reads as
  the page loads.
- Home after a play: Continue Watching is read in the background when playback starts, and only its progress when it ends. On the TV
  the kept Home already did the first; the computer drew the old hero for about 0.35 s first.
- The player's Audio and Secondary Subtitles lists open with no fade on the TV. The other TV menus keep theirs.
- A title page's track list on the TV opens in its final place: the control's press dip no longer scales the list inside it.
- A track list opened while the page is still settling no longer closes by itself: the plain line does not open until the final one
  stands (about 10 to 260 ms at CPU 6×), so OK in that moment does nothing. Every layout.

Measured on charlie, Chromium, TV 1920 × 1080, CPU 6×, API +250 ms, medians of 16 runs before and 8 after: a movie opened from Home
618 to 430 ms, again 468 to 342 ms; a series 879 to 810 ms; Back to Home 14 and 16 ms, unchanged. The computer, 4 runs each: 667 to
505, 495 to 344 and 1027 to 933 ms. Moving upstream's one `emby-scroller` on Back was left alone: on charlie it is in a hidden row,
so its cost could not be measured. Not run: real Chrome, the phone's live pass (its details text was compared), TV 1280 × 720, the LG TV,
the full matrix, the Codex review.

**ip.17 The head's controls in the first frame, 2026-12-21: built (not accepted), gate 1.** The user: "When opening tv show or media
why can't you display buttons, play time and episode information besides images? … One request can give all information", then
"Yes draw all buttons and episodes info and why do I need old jellyfin code there? Can this info be prepared ahead?", and on the
plan "Go for option 3" (the title page takes over upstream's item detail controller, slice by slice; PHASE7.md S6.T, this is its
slice 1). A movie's and a series' first frame draws the page's own working head from the item: Play or Resume with its fill and
time, Trailer, Shuffle, Watched, Favourite and More, a series' episode to watch, and the track line; the finished page keeps the
same commands (`design/titleCommands.ts`, upstream's own rules and services, no controller button clicked) and takes over with
every control in the same box. OK, Left and Right work on them at once; an OK pressed earlier plays once when Play is drawn; the
page's same button takes the focus as it takes over; More pressed on the first frame opens the page's own More as it takes over
(some of its items only the page adds). The selected card's read keeps the whole item (watched, progress, files) with its words
worked out, and reads the language names and a series' episodes, entry and its next episode's files once; the server's user data
and library events keep what is kept current (a series' episodes and an episode's files now stay current for a minute with no
event, not 2 s, so a card rested on is not read again when it opens). Web `feat/title-controls-first`. Guide: [title-pages.md](design/guides/title-pages.md)
(First frame and preload).

Measured on local charlie, Playwright Chromium, medians of 3 runs, from the key press (a scratch runner, not kept in the repository,
no API delay). Working Play is the moment a pressable Play stands (before ip.17 that was the finished page):

| Case | Working Play, before → after | Page shown, before → after | Requests of the opening (with the selection's) |
|---|---|---|---|
| TV 6×, series selected 1 s | 609 → **63 ms** | 609 → 422 ms | 13 → 8 (18 → 17) |
| TV 6×, series selected 5 s | 529 → **63 ms** | 529 → 414 ms | 13 → 8 (18 → 17) |
| TV 6×, series pressed at once | 480 → 429 ms | 480 → 487 ms | 17 → 16 |
| TV 6×, movie selected 1 s | 379 → **51 ms** | 379 → 368 ms | 9 → 8 (13 → 12) |
| TV 6×, movie selected 5 s | 377 → **52 ms** | 377 → 368 ms | 9 → 8 (13 → 12) |
| TV 6×, movie pressed at once | 348 → **57 ms** | 348 → 355 ms | 13 → 12 |
| TV 20×, series selected 1 s | 1607 → **204 ms** | 1607 → 1289 ms | 14 → 8 (19 → 17) |
| TV 20×, series selected 5 s | 1586 → **202 ms** | 1586 → 1356 ms | 14 → 8 (19 → 17) |
| TV 20×, series pressed at once ¹ | 1587 → 1402 ms | 1587 → 1575 ms | 18 → 17 |
| TV 20×, movie selected 1 s ¹ | 1420 → **171 ms** | 1420 → 1045 ms | 9 → 8 (13 → 12) |
| TV 20×, movie pressed at once ¹ | 1676 → **171 ms** | 1676 → 1070 ms | 14 → 12 |
| Computer 6×, series hovered 1 s ¹ | 640 → **54 ms** | 640 → 521 ms | 14 → 9 (18 → 13) |
| Computer 6×, movie hovered 1 s ¹ | 378 → **54 ms** | 378 → 336 ms | 9 → 8 (15 → 15) |

¹ Both sides from an earlier session the same night, the after side on the build before the one-minute episode reads and the
deferred More; the rest were measured side by side on the final build. The same before build measured in
two sessions gave a series at TV 6× 470 and 609 ms, so the page-shown column moves by up to about 140 ms between runs; working
Play does not. The TV 20× request counts of the ¹ rows come from a run whose browser buffer could drop entries (TV 6× counts agreed between
both kinds of run).

A series pressed with no selection first still waits for its episodes before its main button is known (it is drawn as a
placeholder until then). From the press to the player's first request (`PlaybackInfo`), Play pressed as soon as it stands: TV 6×
series 858 → 708–765 ms, movie 647 → 578–599 ms, computer 6× series 1010 → 800 ms; an OK pressed before Play stands plays once
(TV 6× series 714 ms, movie 20× 1396 ms). That request still waits about half a second behind the page's own requests and build
(PHASE7.md S6.T, the play-first item). The first frame's words now come 47 → 63 ms (6×) and 136 → 204 ms (20×) after the press:
it draws the whole head, not only the words. Profile of a series at 20× (one run): page shown 1767 → 1619 ms, script busy 1261 →
1194 ms; the first frame's draw 141 → 166 ms, with no Markdown in it any more (React drawing the head is 156 ms of it).

Checked on local charlie (Jellyfin 12.4, plugin preview/staging-20261218), Playwright Chromium, TV 1920 × 1080 and computer 1440 ×
900, dark: the first frame's buttons, time lines and track line against the finished page's, box for box (TV equal to the pixel;
the computer's whole page 0.12 px lower than its first frame, as before ip.17); Play from the first frame on both layouts, with
the real OK key on the TV and an OK pressed before the controls (one playback request each); the same playback options as the
before build (resume point, file, audio, subtitles) from the first frame and from the finished page; at CPU 20×, pressed on the
first frame: Favourite and a movie's Watched (one request each; the page shows the new state; the server answered while the first
frame stood, but the first frame was not drawn again before the page took over: redrawing its head takes 132 ms at 6×, PHASE7.md
S6.T), a series' Watched with its confirmation given after the page took over (one request, the page shows it), More (the page's
own More opens as it takes over and stays open, but without the three version items the page adds a moment later), the real
Left/Right and OK keys (Right, Right, OK marks Watched; the focus carries on to the page's same button, and Escape from More
returns to More); on the finished page Favourite, Watched and More's items, and Trailer, Shuffle and Play from Start against the
before build (the same requests: the trailer from its remote address, a random episode, a start of 0), each put back. A first
frame as long as the TV's (about 2 s on the G2) was not reproduced here: holding the page's other reads 2 s did not lengthen it.
Not run: the phone and tablet (they use the same commands; their first look is gate 2), TV 1280 × 720, the light theme, a movie
with several versions, a series with a Download button on screen, a series page after a playback or an episode's watched toggle
(its episodes are now kept a minute when no event says otherwise), real Chrome, the LG TV, the Codex review.

**ip.18 Home kept while Search is open, 2026-12-22: built (not accepted).** The user: "The home background refreshes and you can see it blink when you go search media and then use back back back". Cause: on the TV Home was kept (ip.3) only while a title page or the player was open; Search dropped it, so Back from Search built Home again: its rows went blank, then loading cards, then cards, and after a minute in Search (the reads' 60 s freshness) its hero also waited for Continue Watching to be read again (with the API slowed by 250 ms, the hero's room was empty for about 380 ms after Back). Search is now one of the routes that keep Home (`KEPT_ROUTES` in `integration/homeTab.ts`), so Back from Search, also through a title page (Search → title → Back → Back), shows the same hero, rows and card in its first frame. TV, Playwright Chromium, CPU 6×, Back from Search to Home, medians of 5: first frame with the hero 98 → 112 ms (the kept page is shown in one frame), first card 259 → 112 ms; after 65 s in Search with the API slowed by 250 ms, the hero 433 ms → in the first frame (79 ms). The focus after Back is unchanged (the bar's field, as before). The computer does not keep Home (ip.3 is the TV's), so there Back from Search still builds Home again and still blinks: one empty frame, then the hero (from cache, about 20 ms after the page, no fade), then Continue Watching as an empty row, loading cards and cards over about 230 ms (6×). Keeping Home on the computer too is a decision for the user (it holds Home's page in memory while other pages are open). Not run: real Chrome, the LG TV, TV 1280 × 720, the light theme, the Codex review. Guide: [poster card](design/guides/poster-card.md).

**ip.19 The title page shown the moment it is ready, 2026-12-22: built (not accepted), gate 1.** The user: "Title page is still
weirdly slow", then "start with the TV log change, then the title reveal". Two commits on web `perf/title-reveal`. (1) The TV's
opening log names the three longest scripts under each stall, with their forced layout (long animation frames, Chromium 123 and
later), what opened the page, and whether its item was read ahead. (2) The page was ready in its first render and then stood hidden:
it waited for its name in upstream's hidden page, then its reveal queued behind the reads and scripts still arriving. It is now shown
in the second frame after its commit. The name alone gained nothing measurable; the reveal's own frame is the gain. The description's
fit counts from the lines it measured and runs once more in the reveal's commit (without that, 2 of 8 runs showed it uncut and the
episode row moved 35 px). Movies, and titles without a Backdrop, still wait for the hidden page: their first screen draws its cast or poster.

Page shown, Playwright Chromium, TV 1920 × 1080, CPU 20×, card rested 1 s, both builds in turn against staging's data (read only):
series 1396 (1317–1454) → 1214 ms (1175–1231), 8 runs each; movie 1378 (1288–1429) → 1204 ms (1162–1233), 7 runs each, and its track
line no longer blinks. Local charlie: series pressed at once 1446 → 1331 ms with overlapping ranges; computer at 6× 519 → 486 ms, within
its noise. Checked on charlie: nothing moves after the page is shown on the series, season, episode, movie and person pages at TV
1920 and 1280, computer 1440 and phone 390, and the remote's keys on the TV's movie and series. Not run: the LG TV, real Chrome, the
light theme, the Codex review.

**ip.20 The card's own episode in the first frame, 2026-12-22: built (not accepted), gate 1.** A Home episode card could open on
another episode's button for a moment ("Resume S1:E1", then "Download S1:E3"), and an early OK would have pressed that one. The first
frame is drawn before the address changes and read the episode from Home's address, so it fell back to the series' last opened
episode. The card now carries the address it opens (`data-jfmod-opens`), and the first frame and the read ahead use it. Local charlie,
Playwright Chromium, CPU 6×, every Home card that opens a series (11): the first frame named another episode than the page on 5 before
and on none after, on the TV with the card rested 1 s, the TV pressed at once and the computer. Not run: an OK pressed during the
first frame, a season card whose season is not the one last watched, the LG TV, real Chrome, the light theme, the Codex review.

**ip.21 now, 2026-12-23 (`55fe323c82`): built, on staging (marker `4fb92b360a27`), not reviewed.** The user on staging: "I still it slower,
can you remove this bluehash effect? or lower so if image is loaded it's spitted out", then "This effect could be useful if it takes
longer than 100ms to show, otherwise I see no sense in it". A picture shows the moment it has loaded; one that takes longer than 100 ms
has its BlurHash until then. Gone: the fades (the title pages' backdrop fade of ip.5 and ip.12 too), and the page order, which held loaded
pictures back. Home's hero on the TV keeps its fade (ip.6). Staging, real Chrome: every card shown as its picture came, no blur drawn;
the title pages' backdrop with no blur, 5 of 5. Charlie: with 150 ms more latency the blur stood from about 0.11 s and the picture replaced it on
arrival; slow and failed pictures, 3 combinations (Chrome computer light and phone dark, Chromium TV dark), 140 of 141, the one the disk
cache artefact below. A title page shown, against staging's build before (`855f80f774`), medians: TV CPU 6× series 482 → 486 ms, movie
505 → 505, CPU 20× series 1838 → 1667, computer 6× series 721 → 701: no change beyond the noise. Not run: the other 9 combinations, the
LG TV, the Codex review. What follows is the record of the earlier forms.

**ip.23 One request, and a page built ahead, 2026-12-23: approved by the user, in five steps** ("Yes, build all steps and deploy to staging"; Codex Astra's
answer in the workspace's `reviews/tv-one-request/ANSWER.md`). 1: the TV's opening report times each step that measures the page and tells the first
two openings after a start whatever they took. 2: Home's hero asks for its picture at the screen's width, at the title page's own address. 3: one title
tree, built while its card is selected. 4: one request for Home's first screen. 5: one request for a title. All five built (not accepted).

**ip.23 step 5, a title pressed before it was read, 2026-12-23: built (not accepted), gate 1.** Web `perf/one-tree`, plugin `perf/one-request`. What such a
title waited for, one after another: a series its item, episodes and entry together, then the entry's detail, which its Play needs, then, once
drawn, the files of the episode it starts on, which the tracks need; a movie only its item for the title, picture, Play and tracks, then after the
route the entry and then its detail, for the whole page; a season and an episode, by address, their item and (twice) their entry, then its detail, and
the episodes only once the page had been built; a title without a file as an episode. The plugin now answers the entry with its detail in one
request (`GET /JellyfinMod/Title/{id}`, [API.md](API.md)), used on every way in, a rested card's too, and everything else is asked beside it at the press or as
the item comes, not after the page is built. Jellyfin's own parts (the item, the episodes, the files) stay their own requests: they cannot be answered
from the plugin without a copy of its controllers. The answers are taken in once the words are painted. Guide:
[title-pages.md](design/guides/title-pages.md) (One page, built ahead).

Alpha's server, the build before (`255486d7bd`) and this one in turn, Playwright Chromium, medians in ms from the press, before → after (series 10 to 12
presses each, movie 5 to 6):

| Pressed at once | Words | Picture | Working Play | Tracks | Whole | Requests |
|---|---|---|---|---|---|---|
| TV 6×, series | 132 → 116 | 185 → 172 | 237 → **172** | 510 → 342 | 527 → 480 | 14 → 13 |
| TV 6×, movie | 71 → 71 | 124 → 115 | 71 → 71 | 71 → 71 | 469 → **382** | 8 → 7 |
| TV 6×, 80 ms delay, series | 158 → 158 | 240 → 233 | 557 → **204** | 764 → 474 | 764 → **532** | 14 → 13 |
| TV 6×, 80 ms delay, movie | 144 → 150 | 228 → 228 | 144 → 150 | 144 → 150 | 613 → **474** | 8 → 7 |
| TV 20×, series | 465 → 437 | 523 → 601 | 1430 → **601** | 1835 → 1532 | 1835 → 1650 | 14 → 13 |
| TV 20×, movie | 254 → 249 | 321 → 315 | 254 → 249 | 254 → 249 | 1380 → 1354 | 8 → 7 |
| TV 20×, 80 ms delay, series | 389 → 422 | 457 → 599 | 1581 → **592** | 1829 → 1449 | 1829 → 1445 | 14 → 13 |
| TV 20×, 80 ms delay, movie | 265 → 253 | 342 → 311 | 265 → 253 | 265 → 253 | 1382 → 1280 | 8 → 7 |
| Computer 6×, series | 148 → 142 | 161 → 191 | 193 → 184 | 486 → 468 | 589 → 513 | 16 → 15 |
| Computer 6×, movie | 105 → 105 | 131 → 131 | 105 → 105 | 105 → 105 | 464 → 407 | 9 → 8 |
| Computer 6×, 80 ms delay, series | 200 → 189 | 243 → 277 | 540 → **235** | 719 → 625 | 719 → 625 | 16 → 15 |
| Computer 6×, 80 ms delay, movie | 204 → 186 | 331 → 314 | 204 → 186 | 204 → 186 | 714 → **592** | 9 → 8 |
| By address, TV 6×, 80 ms delay, series | 324 → 331 | 388 → 419 | 585 → **443** | 736 → 629 | 736 → 629 | 13 → 12 |
| By address, TV 6×, 80 ms delay, movie | 264 → 262 | 304 → 324 | 264 → 262 | 264 → 262 | 492 → 507 | 8 → 7 |

At 20× a series' picture can come up to 0.14 s later, as Play is drawn before it (**open**). Everything in one fabricated answer, tried first, had the words
44 to 92 ms later (they wait for the slowest part) and Play no sooner. Without the endpoint, the same reads only asked together, Play waited one more
answer (461 against 209 ms, TV 6× with 80 ms). The endpoint's time on this Mac, warm, against its two requests: a series of 40 episodes 33 against 37 ms, a movie
17 against 22; cold 26 to 404 ms (the first after a restart). 14 commands on the plugin's database, as the two together; one for a title without an entry.

**ip.27, Home in one go, the glide, and ratings that are never empty, 2026-12-25: built (not accepted), gate 1.** Web `perf/one-tree`, plugin `perf/one-request`; five fixes
the user asked for on 2026-12-24, `design/guides/title-pages.md`. Chromium on staging's data: Home's parts at 6× came over 0.5 s and now show in one frame, about as late as the last did
before; each glide 0.58 s with no frame over 34 ms at 6×, single and held, Home and The Boys; one request fewer on a title's page; the Seasons list in one frame. The ratings are
fetched again weekly by default (was 14 days; PhaseNineRatings passes). Not run: the TV, real Chrome, the matrix.

**ip.28, the bar together with Home, 2026-12-25: built (not accepted), gate 1.** The user: Back showed Home and the bar one after the other, "all should go together". Measured on staging at 6x: Back from a title page or the player already showed both in one frame; Back from Shows, Movies or New Releases built Home again for about 0.4 s beside the bar, and the app's opening showed the bar about 0.5 s before Home. Now the TV keeps Home behind those pages, and at the opening the bar waits for Home: one frame in both cases (TV and computer). Not run: the G2, phone, real Chrome, the matrix, Codex review.

**ip.29, ratings and episodes with the page, 2026-12-26: built (not accepted), first look on staging.** Five reports from the G2. Ratings: a page built ahead still drew their shape and swapped the values in after 0.2 s (CPU 4x); they are in the first frame now. Episodes: read after 0.2 s and drawn after 0.63 s (6x, OK pressed at once), with the route's work; drawn after 0.25 s now. The picture darkened by up to 30 % as the ratings came: the head's plate widened under them; it keeps its width. A season chosen in the TV's list slides the row to its first episode. Home's More Info had the focus but no ring. Web only. Matrix (Home's opening, the title pages, the season list, Back from six pages): Chromium TV 1920 and 1280, computer, tablet, phone, dark and light, and Chrome TV, computer and phone; it covers ip.27 and ip.28 too. Seen, not new: a movie page is wider than the window at 820 and 1440 px on a computer. Codex review waits.

**ip.37, one frame, reading ahead by the screen, 2026-12-27: built (not accepted).** The user, on ip.36: "Most of the stuff fixed", then four faults.

- **Rest, then Right**: the G2 still held a press 0.2 to 0.8 s after a rest on a title. Building its page under Home is what does it on the TV (Chrome shows none of it at 20x), so the TV builds none any more; a page is drawn at the press from what is held, 0.2 to 0.3 s on the G2. In its place the titles on the screen and on the next one, right and below, are read ahead (`readScreen`): item, entry, episodes, backdrop and first stills, one title at a time and in idle time, ended by the next move. One request for all of them was left out: parsing it would hold the TV up, which this must not. The scroll log names what holds a frame over 100 ms.
- **The bar, the season and the episodes with the title**: they came in four steps. The bar scrolls away with Home and is now fixed while a title opens; the ground reaches up under it, where Home showed through; the episode row is in the first frame when its episodes are held.
- **Back from the player**: Home and the title's page have the position playback stopped at in their first frame, written here (`writePlayed`); the server's answer follows.
- **The Trakt line** is gone from the title pages, with its request (the user: "remove it, I don't care about it"). Settings, Trakt keeps the activity list.
- **Checked**: Chrome filmed at 1x, 4x, 12x and 20x (first frame whole, stills one frame later); Back from the player, with the reports refused, shows the new position, the title first in its row and in the hero, where ip.36 showed the old one; Home reads about 20 titles in its first 6 s, none during quick presses; matrix TV 1920 and 1280, light, computer, phone, Chrome TV and computer. Not run: the G2, tablet, Codex review.

**ip.46, the TV's scroll log times Up and Down on a title's page, 2026-12-28: built (not accepted).** The user: "I still see a small
jitter when scrolling the first time to cast". On the Mac slowed 6 times the first Down shows no late frame, before and after ip.45, with every
photo there before the press; the log knew only Left and Right. `scrollLog.ts` now has the page's own scroll too, with each frame over 25 ms and
what held those over 50 ms. The cause is not known; the next reading from the G2 says whether it is script or drawing.

**ip.47 (2026-12-28), built, not accepted:** a title's background is asked for at 1920 or 3840 wide, the two the plugin prepares ahead; a computer asked at its window's own width, which the Pi made while the page waited (Suits in Safari: 1.6 s), and the cast waited for it. The top bar shows the JellyfinMod logo alone.

**ip.48 (2026-12-28), built, not accepted:** the disk line in the release picker, and removing only the watched episodes of a season on the Free Up Space page. The user: "add to remove dialog extra button to remove watched episodes only, so I can free up some space but keep watching it".

**ip.49 (2026-12-28), built, not accepted:** the computer's Queue page has its disk in the right half; posters are asked for at 320, 480 or 640 wide, which the plugin prepares ahead for movies, series, seasons and the first eight of a title's cast (`utils/preparedSizes.ts`; `components/cardbuilder/utils/url.ts` is a new line of the upstream patch surface).

**ip.50 (2026-12-28), built, not accepted:** the Codex Astra review of ip.48 (workspace `reviews/ip48/astra.md`: six P1, three P2, one P3), all fixed: Remove Watched Episodes is held to by the plugin right before each file goes, and a torrent whose files another torrent uses is never deleted with its data. The check of those fixes (`reviews/ip48/astra-fixes.md`: five P1, five P2) is fixed too: the confirmation names the episode, a request must say whether only watched files go, a place in a file of several episodes counts for each of them, links and unreadable files of another torrent count as shared, and the watched part never ends a torrent. The sign-in page shows the logo.

**ip.51 (2026-12-28), built, not accepted:** the Queue's top on the computer is two cards of one shape, automation and the disk (option B), and its progress, speed and time are B.

**ip.52 (2026-12-28), built, not accepted:** the user menu in four groups, with Free Up Space and a gauge for each library disk, and SyncPlay as Watch Together instead of a button in the bar.

**ip.53 (2026-12-28), built, not accepted:** Remove Watched Episodes frees the space of a pack that still seeds: the watched files are left out of the torrent and replaced in the download folder by a file with only the shared bytes (a deleted one breaks the piece it shares with the next episode: tried on Transmission 4.1.3), and the rest seeds on. This replaces ip.50's rule that it never touches a torrent.

**ip.54 (2026-12-28), built, not accepted:** automation takes a pack with a part of a season too. With two or more aired wanted episodes missing, also while the season airs, it looks for a pack first: the whole season once all of it has aired, else the part that fills the most. Only the missing episodes are claimed, and when an episode changes before the download starts the pack is dropped and the episodes are searched one at a time.

**ip.55 (2026-12-29), built, not accepted:** automation counts each running download once, a pack too, however many episodes it brings (user: "yes, count a pack as one download"). A pack that fills more episodes than the running limit is taken now, and the automation status shows the same count.

**ip.56 (2026-12-29), built, not accepted:** the gap between a dialog's stacked full-width buttons is 1em, was 0.618em (user: "increase space between button to look golden").

**ip.57 (2026-12-29), built, not accepted:** Shows and Movies draw at once (user: "Should be quick as hell"). The page waited for `POST /Browse`: 1.8 s on prod after a pause, about 0.5 s for Shows otherwise. Both libraries are now read once Home stands (`integration/librariesAhead.tsx`), so a click draws rows already here and reads them again behind them; a row no longer carries the title's seasons and episode ratings (423 of 628 KB for Shows), and Jellyfin's part of the page's rows is built in one go.

**ip.64 (2026-12-29), built, not accepted:** the findings of Codex Astra's review of ip.55 to ip.63 (workspace `reviews/codex-1229`; no P1, six P2, three P3).

1. A title's kept rows are not stored across starts of the app: what changed while it was closed never reached them. Those an earlier build stored are left out as well.
2. An item's answer that comes after Retry, or after the page went or moved to another episode, writes nothing over newer data, nor does the read ahead that shared it.
3. A missing item's entry is read by itself before the page goes to it: only that names its placeholder, without which the two pages could send to each other without end.
4. The release window: the focus goes with the pick on a computer too until the person acts, and a key acts on the row it is pressed on.
5. A missing item and its entry's lookup have 15 s together.
6. A row the server does not answer for within 15 s no longer holds back those under it; its request is given up, and it is asked for again at the next opening.
7. Retry adds no second playback listener.
8. Browse builds a collection's card on its own: counted with the others, Jellyfin leaves out collections inside it.
9. Scenes come once the rows above them have their answers.

**ip.65 (2026-12-29), built, not accepted:** upstream Jellyfin Web `master` merged up to `bd1c34c914` (375 commits: translations, hls.js on its
worker, a toast when a subtitle upload fails, `expose-loader` removed, test files left out of dynamic imports). The server stays on 12.4, the
newest release.

**ip.80 (2026-12-31), built, not accepted, not reviewed:** a title page opening on the TV no longer lays itself out half built only to ask whether the focused button can be seen (user: "Do this"). The button is the page's own, put there by its first frame, so the answer is known. 34 to 46 ms in three of four profiled openings on the G2.

**ip.84 (2027-01-01), built, on prod and staging, not accepted, not reviewed:** Home on the TV as the remote walks over it (user: "home page is
lagging after couple up down", "Randomly walk"). Every rest of 0.4 s on a card built its title's page (ip.81), which the G2 decoded and drew under
the next presses. It is now built after a rest of 1 s. The same three 36 s walks on the G2, time lost to late frames, before and after: 0.43 to
2.1 s and 0.6 s; 0.31 s and 0.34 s; 0.25 s and 0.05 s. A press just as a page is being built still meets one of 0.1 to 0.15 s. A show's first
episode pictures are asked for as its episodes are read, not by its page (user: "I have seen episode images loading"): Reacher opened after a
rest of 1 s with an empty cache had them 0.79 s after the press, 0.03 s now; after 0.5 s all but one are there with their row.

**ip.83 (2026-12-31), built, on prod and staging, not accepted, not reviewed, not measured on the G2:** the TV's work after a prepared title page is on the screen (user: "Yes", to "that last 0.5 s"). Hiding the library and showing the page styled every element of both again, because `inert`, `visibility` and `pointer-events` are inherited: a hidden page is `jfmod-away` for the remote and keeps its styles (`content-visibility`), 1041 elements styled after a press before, 136 now. A change of address no longer draws the app's theme and shell again. Chrome at 12x, three openings each, prod against staging: time lost to late frames 0.20 s, 0.13 s for a movie and 0.27 s, 0.15 s for a show.

**ip.82 (2026-12-31), built, not accepted, not reviewed:** a library opened while the app is still starting has its first card's title, and those around it, read ahead without a key press first (user: "Yes fix the issue you skipped"). The card had its focus before the code that watches for it had loaded.

**ip.81 (2026-12-31), built, not accepted, not reviewed:** on the TV too, the title a card rests on is built out of sight, so OK shows a page that is there (user: "yes, build both on staging and measure on my TV"). Its head, its episode row and its rows below are three parts, each begun only while the remote rests, so an immediate Down does not wait for them. The page has its view's classes from the start (given at the press, they restyled all of its 930 elements), and the signed-in user's value no longer changes with each page drawn, which drew every card of a kept library again. It replaces ip.41's page filled at the press, which gained nothing on the G2 (kept as branch `archive/ip41-spare-pages`). On the G2, medians of five openings after 4 s on a card, prod against staging: a show's first screen complete 0.75 s, 0.02 s; time lost to late frames as it opens 0.62 s, 0.53 s (movies 0.60 s, 0.47 s), and during three Downs from 0.5 s after OK 0.25 s, 0.02 s (movies 0.12 s, 0.03 s). Moves from card to card are as before, 0.03 s. What is left at the press is the route's own work.

**ip.79 (2026-12-31), built, not accepted, not reviewed:** Shows and Movies are kept ready on the TV (user: "yes, build the always-ready Shows and Movies pages on staging"). Once Home stands and their rows are read, each is built out of sight while the remote rests (`routes/KeptLibraries.tsx`), and a press shows it. Under a title page a library stays as it was left, for Back; anywhere else it starts again on its first posters. Its rows are read again each time it is shown. The player unmounts them. A library in list view, in random order or opening on another tab is not built ahead. On the G2, four openings each from a rested Home, first painted posters (median): Shows 0.15 s against 0.36 s on prod, Movies 0.13 s against 0.40 s; time lost to late frames 0.23 s against 0.32 s and 0.10 s against 0.27 s. Keeping them painted under Home gained nothing more.

**ip.77 (2026-12-31), built, not accepted; reviewed with ip.78:** the poster painting made cheaper on the TV (user: "yes, try the cheaper poster painting next"). Tried live on the G2 first: corners, marks, text and pictures cost little; the page's ground did, because it grew with each row and everything on it was painted again. The TV's ground on Shows, Movies and the title pages is now as large as the screen, and a library draws its two visible rows first, not three. The kept date formatter of ip.76 comes with this build: the build of 02:23 had failed without its row in PHASE7 §3.2, and the one before went to prod.

**ip.78 (2026-12-31), built, not accepted:** what the Codex review of ip.76 and ip.77 (GPT-6.3 Astra, high) found, all four real. The screen-sized ground lay under upstream's background, so the Apple TV and Purple Haze themes showed theirs behind Shows, Movies and the title pages (white text on pale blue): the page is isolated now. The rows drawn after the first two are read ahead as they come. Down in a right-to-left language draws the next row too. Date options that name no part of the date are formatted by the browser's own method again.

**ip.76 (2026-12-31), built, not accepted, not reviewed:** the ideas Codex Astra and Grok put first from new recordings on the G2 (user: "implement the best ideas from Astra and Grok"; workspace `reviews/perf-1231`). The blurred stand-ins are drawn on one canvas the processor keeps, and only for a picture on the screen (reading them back from the graphics chip was 449 ms of a profiled Shows opening); the stored cache is copied once, when it is written, not at every change; the closed ratings list is built when it is first opened; a row on the TV is not measured as it is made; a date's formatter is kept (Grok 4.7's idea). Not taken: reading fewer titles ahead, which the user asked for (ip.37).

**ip.75 (2026-12-31), built, not accepted:** what the reviews of ip.70 to ip.74 found (Codex GPT-6.1 Sol, then GPT-6.3-Astra, then Grok 4.7; workspace `reviews/review-1231`; user: "fix everything they found and deploy to prod"). Next Episode follows the queue, shuffle and repeat while playing, and a player's own queue; the Subtitle Appearance panel leaves for the picture from More too; Back finds the card of the visit it returns to; Down at the end of the drawn rows draws the next one; another page or filter starts with three rows again; Favorites does not wait for its slowest kind; no picture far above the screen is loaded ahead; the actors' names stay on a Home card that leaves; posters follow a resized window.

**ip.74 (2026-12-31), built, not accepted, not reviewed:** opening Shows, Movies, Home and Favorites on the TV (user: "Can you do better or not? Ask Codex for help"; Codex Astra read the G2's recordings, workspace `reviews/codex-1231`). ip.71's count of drawn cards outlived the page, so Shows after Movies drew about 60 at once: it starts again for each library. A poster no longer builds the TV's never-shown card menu, is not drawn a second time as it comes, and holds its two actors itself, with no portal. Favorites draws two rows, then the rest in idle moments. A bar link to a library opens at its first card, as Home's does; only Back returns to the card left.

**ip.73 (2026-12-31), built, not accepted, not reviewed:** the player's Next Episode is hidden on the last episode (user: "hide on the last episode"), where the credits count down as *Skipping Credits* and go to the end, as before; once shown it had stayed for the whole queue.

**ip.72 (2026-12-31), built, not accepted, not reviewed:** in the player's Subtitles menu Aa (Appearance) stands before Dual and is the first button Up or Right reaches (user: "flip Aa and Dual so size is first selected"); Back from the Subtitle Appearance panel goes to the picture, not to the menu (user: "too many back clicks"). Guide `subtitle-style.md`.

**ip.71 (2026-12-31), built, not accepted, not reviewed:** every page was measured on the G2 as ip.70 was (user: "go through EACH page and do the same"). Shows and Movies stood still for 1.8 s and 1 s at their first opening, all hundred cards in one drawing: the TV now draws the first three rows, then one in each idle moment (`design/useDrawnCards.ts`); Back draws to under the card it returns to. Home, Favorites, Search and the two grids load the pictures under the screen while the remote rests (`design/usePicturesAhead.ts`). Queue, Free Up Space, Settings, Trakt and the user pages scrolled without a late frame and are as they were.

**ip.70 (2026-12-31), built, not accepted, not reviewed:** the first way down to Cast on the TV no longer jerks (user: "I see a small jiggle and then it runs smoothly"). Measured on the G2 itself, through Developer Mode: webOS asked for the portraits only once they were on the screen, so about 15 were read, decoded and drawn during the glide, 2 to 8 late frames at a title's first opening. A title's rows now load the pictures of their first screen while the remote rests (`design/usePicturesAhead.ts`). Guide `title-pages.md`.

**ip.69 (2026-12-30), built, not accepted, not reviewed:** the Size row keeps the menu's old width (ip.67 had widened it on the computer; user: "Yayks. Can it be smaller?") and shows the seven main sizes with a small point between each pair, thirteen in all: design A of `reviews/subtitle-size`. Larger Plus (2.1em) is new. Guide `subtitle-style.md`.

**ip.68 (2026-12-30), built, not accepted, not reviewed:** the TV player's *Dim Overlays During HDR Video* has an icon, a sun with one half dark (user: "create one that matches the feature"). Guide `menus.md`.

**ip.67 (2026-12-30), built, not accepted, not reviewed:** the Subtitles menu's Size has eleven steps, not seven (user: "Add more in between sizes at least 2 or 3"): Smaller joins the row; Below Normal (1.18em), Above Normal (1.54em) and Large Plus (1.86em) are new, also in the panel and in Settings. Guide `subtitle-style.md`.

**ip.66 (2026-12-30), built, not accepted, not reviewed:** Free Up Space opens with Recently Watched first (user: "Make Recently Watched as default"); the switch and its icons are the same. Guide `disk-space.md`.

**ip.63 (2026-12-29), built, not accepted, not reviewed:** the startup page is the still logo with a moving line again (design B of `reviews/startup`); the turning arrow of ip.35 is gone (user: "overkill"). Guide `startup-page.md`.

**ip.62 (2026-12-29), built, not accepted, not reviewed:** a title page whose item the server does not give says so, with Retry, instead of a spinner that never ends (user: "fix the endless spinner when the server fails to answer"). At once for an error, after 15 s when no answer comes.

**ip.61 (2026-12-29), built, not accepted, not reviewed:** ever different titles open in one go on a computer (user: "by clicking through each movie or tv show i see it's still not spitting out the whole thing in one go … Ask Astra", then "yes, build all four steps and deploy to prod"). Read 0.09 s after the pointer comes, not 0.38; the page behind stays until the first screen is in, 0.236 s at most; the window's pictures count as part of it; rows come in the page's order and About last, so nothing is pushed down (user: "when I open Bad Thought and then Lupin I see something is blinking"). First openings clicked after 0.25 s, real Chrome: 4 to 6 later changes in the window before, 0 to 1 now. The TV builds and holds nothing. Advice and recordings: workspace `reviews/title-one-go`.

**ip.60 (2026-12-29), built, not accepted:** the TV's movie page has its real Cast in its first drawing (user: "do the same for TV, no grey shapes before Cast"); the shapes for it are gone from every layout. Scenes and More Like This start below the TV's screen and come right after.

**ip.59 (2026-12-29), built, not accepted:** a title's rows are not drawn again at every opening (user: "When I open Million Dollar Baby it redraws More Like This all the time including Scenes and probably a bit of Cast"). A page came in four steps each time, shapes, Cast, Scenes, More Like This, and asked for the last again. A computer's movie page now has them all in its first drawing, built while its card rests selected; on every layout the rows the server answers are kept until the library changes (Next Up is read again behind the one shown). Second opening in test Chromium: all rows at 12 to 14 ms (before 248 to 396 ms), no request.

**ip.58 (2026-12-29), built, not accepted:** the release picker is a list and the picked release's details (user: "Implement 2 list and details"; design 2 of `reviews/disk-space/release-blank`). A row is picked, never pressed: the pane says what the release is, what the disk has after it, and has the one button that gets it, with Free Up Space beside it, the main one when it does not fit. The row buttons, the picker's disk line and *Not Enough Disk Space* are gone. Guide [release-picker.md](design/guides/release-picker.md).

**ip.45, title pages without Jellyfin's hidden page, 2026-12-27: built (not accepted).** The user, on ip.44's report: "just replace it in one go everywhere, go
ahead". A movie's, a series', a season's and an episode's page is built from the item and the plugin's answers on every layout. Upstream's
`itemDetails/index.js` and its template neither run nor are in the document for these four; people, collections, music, books, Live TV and the rest keep them, and so
do the plugin's own entry and TMDB pages. Nothing looks or works differently; the gain is speed.

- **The way.** Today's behaviour was recorded first (what each page paints, asks the server and sends the player: 23 titles, TV, computer, phone, tablet, an
  administrator and a plain user) and each step compared with it.
- **State.** The chosen file and tracks, the plugin's commands and the retention mark are one small state per page (`integration/titleState.ts`), not upstream's
  hidden selects and buttons.
- **Head and rows.** `itemModel` (`design/titleModel.ts`) for the words; `design/TitleRows.tsx` for the rows, by upstream's rules and requests, after the page stands
  and between two keys, the cast first; `design/SeasonList.tsx` for the older season page's list on the phone and a touch tablet.
- **Dispatch** (`routes/DetailsPage.tsx`). The type comes from the pressed card or an earlier visit, else from the page's own read of the item. A view keeps its kind for life.
- **Gone.** The re-reading of the hidden page, upstream's cards built only to be read, the selects' mirror, `afterTitle.ts`, `upstreamChildren.js`, and all but four of
  the patches in `itemDetails/index.js` (PHASE7.md §3.2).
- **Measured** on the Mac against prod's library, TV layout, medians of three or four, old and new. Unchanged: the first frame, Back, and at 6x how fast a series' page is
  whole. Script time at 20x: movie 1156 → 787 ms, series 1436 → 1207, episode by address 1232 → 775. Whole page at 20x: movie 676 → 533 ms, series 1062 → 905, episode by address
  1140 → 690. A movie's page has half the elements (1458 → 732). An episode's page asks for one list less. On the computer a movie's cast comes 0.08 s later (6x, 242 → 319 ms). Not
  known: what the TV gains.
- **Checked** in Chromium and Chrome: the two recordings again, pictures of each page at the top and scrolled, ways in and out, writes, the picker, Shuffle, a removed title, sign-out.
  Older runners in `scripts/jellyfinmod-e2e` (`missing-seasons-episodes`, `placeholder-*`, `cloud-no-delay`, `import-delay` and others) look for upstream's hidden lists and need new selectors.
- **Differs on purpose or as a result**: a title shown in another version keeps its own Scenes and Collections (they went); More lists the plugin's items once on a page opened several times;
  the menu of a card with a file says Get Another Quality.

**ip.44, Jellyfin's own code, the first steps, 2026-12-27: built (not accepted).** The user: "Ask fable and astra how we can rewrite jellyfin code to make it
faster?", then "Go ahead with all findings fix them and deploy and rebase". Both, asked apart, say the same: do not rewrite upstream, stop running its hidden
title page. Reports: workspace `reviews/upstream-1227/`.

- **Play.** The player gets the episode the page has read (one request fewer), and its page's code comes once Home stands, not in the first Play's press. The queue
  read before every episode (0.46 s for South Park, 0.43 s for Suits on the Pi: 100 episodes built in full, 13 and 12 kept) is the plugin's to shorten (`PlaceholderFilter`).
- **Start.** Markdown (about 120 KB) came with a two-line helper for menus (`design/titleCase.ts`); Home's code comes with the start, which ip.43 could not do because
  upstream's `maintabsmanager.js` looks for the header as it loads (now asked for when needed); the only server address is asked at once, not after 100 ms;
  fonts and plugins are fetched beside the dictionary. The start's scripts: 2.89 → 2.84 MB with Home's in them. Home at 8x on the Mac: no difference outside
  the noise (2.55 and 2.60 s, seven starts each); what the TV gains is not known.
- **Title page.** The hidden page gets no text and no logo picture; the words are the item's.

Left: Back's second focus (6 ms, the same card), a shorter list of old browsers' helpers (10 to 15 ms, webOS 6 at risk), an own app shell (both advise against it).
Next, on staging first: the hidden title page itself, in steps: the cast, then the head's facts and tracks, then the other rows, then no controller for movies, series,
seasons and episodes. A CPU profile from the TV should come before the large step.

**ip.43, the review by Astra and Fable, web part, 2026-12-27: built (not accepted).** The user: "can you review the code for performance changes
related to JS and also if there is any bloating? Use Astra and Fable", then "Go fix all of them, deploy to prod and rebase staging". Reports: workspace
`reviews/perf-1227/`. The server's part is below.

- **Start.** hls.js (621 KB) comes with the player only (`htmlMediaHelper.js`); the title page, the episode row and the release picker are out of the
  start again (`integration/playedWrites.ts` apart from `titlePreload.ts`). The start's scripts: 3.97 → 2.89 MB, 19 files → 16. Home at 8x: 2.9 to 3.3 s →
  2.5 to 2.9 s. OK pressed as Home appears opens as fast as before.
- **After the start.** The items with no file are the plugin's one answer (`GET /JellyfinMod/Items/WithoutFiles`, about 100 KB) and no longer three
  whole lists read from Jellyfin (2.2 MB, 0.55 s on the Pi).
- **Cards.** One subscription for what all cards ask alike (`useCardFacts`), not one per question and card; a card is not drawn twice as it mounts.
- **Watchers.** Download marks look at the cards that changed, and at none while only seeding copies are in the queue; the menus' tick, the hover icon, the watched
  hint and the Preferences painter watch only where they are of use; no queue read at a page change while the socket keeps it current; pop-ups are looked for among `body`'s children.
- **Gone.** The benchmark after each video (its question is answered: ip.38 worked), 8 files and 9 exports nothing used.

**The plugin's part** (13 commits, `b96a78d` to `af92d28`; one migration, `ItemLookupIndexes`, three indexes). On the Pi: South Park's title answer 0.22 → 0.08 s,
Suits 0.14 → 0.07 s; the queue read before an episode plays 0.40 to 0.55 → 0.07 to 0.20 s (South Park), 0.42 to 0.48 → 0.06 to 0.19 s (Suits), the same list. On the Mac: a page of
Shows for a user with a rating limit 122 → 36 ms (administrators: no change, every title is still built for each page); Home's rows are ready 0.15 s after a stop; the
bell's checks run in the background; idle database commands 46 → 26 a minute. 904 recorded answers are the same before and after; the suites pass, but the IntroDb and
Takeover ones were not run.

Measured and left: compression is on already (brotli, 2.58 → 0.94 MB); Calendar's data is 4 KB of Home's answer; copying the query cache is 4 to 7 ms of an opening at 12x,
and its writer guards against lost data. Tried and taken out: loading Home's code with the start, which upstream's header must come before.

**ip.42, upstream's old controls are found by the browser, 2026-12-27: built (not accepted).** The user: "Go fix the old compatibility library in
prod and deploy it". `webcomponents.js` walked every element added to or taken from the page, in script, to find upstream's `emby-…` controls, and
the whole document at each one registered later. `utils/quickElements.ts` puts one selector in its place; the polyfill's own code still makes,
attaches and detaches them. Mod entry only; a browser with the old elements of its own (webOS 6) keeps them. The controls on 24 page visits, TV
and computer, are the same as before, all made and attached. Script under the polyfill in the 2.5 s of an opening, 12x: 55 and 42 ms → 47 and 28,
of about 0.7 to 1 s: a small gain, not the third a profile of the press alone had suggested.

**ip.40, Home is steady when it is first seen, 2026-12-27: built (not accepted).** The user: "I also see a little bot of jitter on the home
page too. So I'd expect it to be prebuilt before showing". The G2 (ip.38): Home drawn at 5.4 s, then frames of 142 and 180 ms: what waits for
Home (the bell's count, the marks, the next pages' code) ran as it was first seen. On the TV the start's logo now stays until 236 ms of frames under
50 ms have passed, 1.6 s at most (`utils/startPage.ts`), and the TV's log says when it went. After playback the G2 is as fast as before it since
ip.38: the fixed layout 7 to 12 ms for a minute (18 before the video).

**ip.39, the rows below come between key presses, and backdrops stay ready, 2026-12-27: built (not accepted).** The user, on the G2: "background
isn't always on when selected", and "when I use down it moves jitter for a bit cast is loaded and everything is fine afterwards".

1. The rows under the episode row (upstream's hidden ones and the page's) are built one at a time, the cast first, in an idle moment and on the
   TV never within 382 ms of a key (`utils/betweenKeys.ts`), from when the page stands. Down no longer builds them all; Down from the episode
   row before the cast is in builds the cast alone. Guest Stars keeps its place as the cast comes before it, so it is not built twice.
2. The backdrops read ahead are kept for the same 50 titles as their data (about 170 KB each, compressed; ip.30 had cut them to one). ip.37 read
   them ahead but emptied every one at the next move: the listener that gives up a download outlived the download.

Bundled Chromium: at 12x three titles opened from Home had the picture in the title's own frame (two of them 0.23 and 0.38 s after it before). At 20x seven Downs from the
opening: longest gap between frames 98 ms, at the press that reached the cast none over 50.

**ip.38, moving without measuring, 2026-12-27: built (not accepted).** The user, on five options from Fable and Grok
(`reviews/tv-nav-1227`): "Go implement 1 and 2 and probably 5".
- **1, the rows under the fold.** A page with an episode row on the TV reads and builds Cast, Guest Stars, More Like This and About on Down, the wheel, or
  a second without a key, upstream's hidden ones too. Before, any key built them all inside its press.
- **2, the player.** webOS: `load()` after the source is cleared, as LG's guide says. Whether it helps is not known.
- **5, Left and Right.** The next card is the row's next element, and its place is read in the frame's own layout (`utils/rowGlide.ts`). With each forced layout
  made to cost 200 ms, a press was drawn after about 416 ms before, 11 to 20 ms now.
- **Found on the way: the player's style sheets.** Rules on `<html>` with `:has()` (the touch player's, and the black behind the video) made every later change
  to any page restyle hundreds of elements from the first video until the app restarted (690 and 489 against 201 on Home in Chrome). The root is
  told by attributes and a class instead. The likely cause of the G2's layouts being five times as dear after a video; its log will say.
- **Log.** `integration/playbackLog.ts` times the same small script and layout before a video and for a minute after.
- Left: the phone's title rule beside Skip (`sharedChrome.scss`) still asks `:has()` on `<html>`, on the phone layout only.

**ip.36, faults on the G2 after ip.35, 2026-12-27: built (not accepted), not deployed.** The user: "if I rest on boys and go right on the next show there is delay", "delay on opening", "Title page some jumps during loading", "a little of movement of player bar on start", "No skip recap on boys", "Skip intro if selected, it jumps and I see for a second still the button".

- **Slow presses and openings**: the G2's log has all three slow openings within 20 s of playback stopping; each layout a script forced took about 0.2 s (the facts line 195-243 ms, against 36-42 ms the same day before playback) while the scripts themselves were as fast as ever. The cause in the TV is not known and Chrome does not show it. The press and a page built ahead now force none: the facts line, "more", the description's lines, the track row, the ratings and the episode row are measured in the frame's own layout (`utils/afterLayout.ts`), and the ratings' reserve is measured once on the TV. The scroll log itself asked for the row's place in every frame for 1.2 s after a press, and so laid out the page being built ahead each time; it asks after the frame now, and only while the row moves. The TV log tells what the page holds.
- **Jumps**: the Trakt line's place is held on the TV for a watched title; About comes with More Like This; the cast's shapes wait for the title's words; the player's template is not shown before its look, and its times' line is there from the start.
- **Skip**: a skipped segment is not offered again until playback is past it, for the mod's button and upstream's; the choices have their own key, which starts everyone's again at Skip.
- **The TV app's link**: started on this server, the page took itself for Jellyfin Web, because the app injects its shell after our scripts; the shell is kept from the last start. The first start begins again once.
- **Checked** (Chrome, CPU 6x): forced layouts and styles in the press on a title just reached 7 → 0, its script 54 → 28 ms; with each forced layout made to cost 0.2 s, a press after resting on a title waits 1 ms instead of up to 403, once 202. Skip coming back was reproduced before with a position reported late, and is gone. Matrix: TV 1920 and 1280, light, computer, phone, Chrome on all three; the tablet's movie page is still too wide (known). Not run: the G2, Codex review. That Recap was off by a choice saved at this address is likely, not proven.

**ip.35, the reviews' findings and the startup page, 2026-12-27: built (not accepted), first look on the everyday server (8096).** Astra 6.3 and Grok 4.7 reviewed ip.24 to ip.34 (workspace `reviews/review-1226`); the user: "Go with B and the rest".

1. The episode row: every move places the focus, also on the card it named last (OK played S5:E1 under the ring on S5:E2); a season's slide that was interrupted does not play again.
2. Scenes of the episode just left are not shown.
3. A title that is gone says so again (the page was blank).
4. An arrow pressed on a title whose parts are still coming is kept until the page has its focus.
5. Home behind its spinner takes no focus and no key (OK started a video).
6. An item page left before its item was read draws nothing over the next page, and is read again on Forward.
7. Ratings end their wait for a show the plugin has no entry for.
8. The remote's wheel during a row's slide goes on from where the row is drawn.
9. Startup page A (`reviews/startup`, guide `startup-page.md`; B, a line under a still logo, was built first and replaced the next day at the user's word): the approved logo with its arrow turning, in the page itself, from the first paint until Home is drawn.

Reproduced before and gone after: 1, 3, 5 and 4's earliest press; 2, 8 and the wheel checked on the new build; 6 and 7 by the code only.

**p14.f2, Trakt's watched episodes, 2026-12-26: built, on the everyday server since 2026-12-27.** Trakt lists a show's episodes in `/sync/watched/shows` only with `extended=progress`; without it the import marked no episode and the sync sent every watched one again (962 plays; Trakt drops those it has at the same time). `TraktClient.GetWatchedAsync` asks for them and takes an answer without them as unread. The stand-in answers as Trakt does now. Local E2E on charlie: the import of an episode and a placeholder failed before and passes now, sending, removal and errors pass; two resume checks need an episode longer than that environment's 6 s clip.

**ip.34, the TV's rows slide as smoothly as the page, 2026-12-26: built (not accepted), first look on staging.** The user: "It feels vertical is much smoother than horizontal", then "Yes and deploy". Grok's third review: workspace `reviews/grok-1226/answer3.md`. Rows used the browser's smooth scroll, which eases in from rest on every press: 458 px in 0.35 s, and a press during it fell from 13 to 2 px a frame. Now `utils/rowGlide.ts` puts the scroll position in its place at once and slides the row there on the compositor, with the episode row's times and curve (0.236 s, held 0.09 s); a press during a slide goes on from what is drawn. TV only, every row of `design/Section.tsx` (Home and Search). Left: the row's first cards still do not move it, as centring stops at its start; the scroll log stays.

**ip.33, no long script after a title opens, and newer code, 2026-12-26: built (not accepted), first look on staging.** The user: "Yes, fix the script freeze and try the newer format". After ip.31 the G2 still showed 0.8 to 1.1 s of blocked time per opening, now mostly scripts, and Up and Down were refused until the page was whole.

1. The longest script after the first frame went from 317 to about 97 ms (CPU 12x): the page's second draw is sliced, upstream's hidden page and the plugin's parts wait for a task of their own. Arrows work from when the page has its view; an earlier one is kept and pressed again.
2. The code is written for Chrome 79 and iOS 14 instead of Chrome 27: the start's scripts 4.39 → 3.51 MB (4.99 before ip.31), Home about 10 % sooner at 6x. Browsers older than those no longer work, in the stock interface of this build either.

Tried and left: React's compiler on React 18 (478 functions compiled, 168 not, among them the title page, the episode row and Home; no gain beyond the noise). Left: the route change itself, about 140 ms at 12x, mostly React Router.

**ip.32, the TV app no longer asks for a server at a start, 2026-12-26: built (not accepted).** The user: "make current staging as prod and no need to ask to choose a server anymore? Keep change server in the menu". Select Server, Change Server and Sign Out still open the list. The TV app itself must be set to start on staging once (*Edit Servers*, *Change Startup Server*); production's own web still asks.

**ip.31, no freeze after a title opens, 2026-12-26: built (not accepted), first look on staging.** The user: "build all three and put on staging", from Grok's second review (`reviews/grok-1226/answer2.md`). The G2's logs of four openings: the page frozen 0.28 to 0.69 s as it was moved into the route's view.

1. The page is built where it stays, among the views, drawn under Home before the press, and becomes the route's view (`titleView`); its first screen keeps a layer on the TV. Drawing jobs per opening about 300 → 140, at the press 73 → 26 (Chromium).
2. The eight cards nearest the resting one are read ahead (`readNear`), about 280 KB a rest. OK at once on a card just reached (6x): title, ratings, Play and episodes together at 0.07 to 0.14 s; before, ratings 0.16 to 0.18 and Play 0.26 to 0.29. Approved as a packet from the plugin; done with the reads there are, which need no second shape of a show to keep right. It loses a sweep across a row that never rests.
3. The start's libraries are one file: 52 scripts of 4.99 MB → 17 of 4.39 MB.

Seen, older, not built: a title opened from another title's row sometimes takes two Backs (two history entries, on ip.30 too).

**ip.30, Grok's eleven speed suggestions, 2026-12-26: built (not accepted), first look on staging.** The user: "Go implement all of suggestions. 11, but keep logs". Grok 4.7 reviewed the web code (workspace `reviews/grok-1226`); each suggestion was checked first.

| # | Suggestion | Done |
|---|---|---|
| 1 | The hidden page during an opening | Its rows are built after the page stands; season cards not at all. Next Up stays: it is a row of the page |
| 2 | Re-reading the hidden page | Only when something else than its rows changed, and the same head draws nothing |
| 3 | The diagnostic layout read | Gone. The TV's log stays, and says what each stall went on: scripts, style with layout and paint, other |
| 4 | The live blur | The TV's ground is the BlurHash |
| 5 | The plugin's title answer | Without the overview and credits of the episodes Jellyfin has |
| 6 | Fifty backdrops | One held; the others in the browser's cache |
| 7 | The row's light | **No change:** it stands still but at the row's end, where its shades must move with it; `will-change` only while moving would hitch on the first press |
| 8 | The episode list's fields | Its stills only: 78 → 53 KB for 40 episodes, 586 → 438 KB for 337 |
| 9 | Home's arrows | **No change:** measured 3 to 15 ms to the focus and 5 to 20 ms of scrolling at 6x; the change proposed would stop the page's glide |
| 10 | Styles before Home | The dashboard's and Live TV's come after it, about 8 KB of 550: little |
| 11 | Old lists | Let go after 5 minutes, and not stored: what the start reads back went from 1027 to 255 KB after one show |

Seen, not built: `hls.js` (620 KB) is read at every start though only the player uses it (upstream's `htmlMediaHelper.js`), and the start asks for over a hundred files.

**ip.26, the TV's episode row as Spotlight, 2026-12-24: built (not accepted), gate 2 run; no code review yet.** Web `perf/one-tree`; the user chose it from three designs
(`reviews/episode-row`). Equal cards slide under a light that stands still; `design/guides/title-pages.md`. About 470 lines of script motion are gone. Bundled Chromium on
staging's data, 1920 and 1280: single, quick and held presses both ways, the row's end, the season list. At 6× no frame over 34 ms; at 20× the longest gap of a press is
83 ms (133 ms for the row before). On the G2 the user finds it smooth. Gate 2 on staging's data: the light theme, 1280, a series of three, missing, unaired and pictureless
episodes, long names, the season and episode pages, a failed play, and real Chrome 153 (presses and holds at 6×, no frame over 34 ms). A download, a queued and a failed one were
only drawn from answers altered in the browser, as nothing was downloading. Fixed there: the score showed through "Couldn't play", whose ink was dark on dark in the light theme.

**ip.25, the TV's episode row stops at its end, 2026-12-24: built (not accepted), gate 1.** Web `perf/one-tree`, asked for by the user. The last card stops on
the right margin and the ring moves on along the row; `design/guides/title-pages.md`. Checked in Chromium at 1920 (1× and 6×) and 1280 on staging's data: single
presses, quick presses and holds both ways, and a series of three episodes, which never slides. Not run: the light theme, real Chrome, the TV.

**ip.24, a faster episode row on the TV, 2026-12-24: built (not accepted), gate 1.** Web `perf/one-tree`, asked for by the user, timings with Fable. One
press glides in 0.236 s (first 0.300 s; the user asked for a little faster) from full speed (was 0.486 s with a soft start), and the band's tint and words are there in 0.146 s; values and reasons in
`design/guides/title-pages.md`. At 6× the old row dropped no frame either, so its length was the wait. The TV's own GPU is not measured.

**ip.23, the second Codex round (`codex-1223`, reviews 4 and 6), 2026-12-24: fixed (not accepted).** Season and episode pages (ds.t29), the speed fixes
and the player's seek (hc.21), on web `perf/one-tree` and plugin `perf/one-request`. Every finding of P1 and P2 was made to happen on a local server first.
*A press belongs to what it was made for.* A page opened by a version's own id keeps that version (it had turned into the episode's first file: Play from
the start, Watched on the other file), and an episode opens on the version part-way through; Watched and Favourite are off until the chosen file's own state
is read; Play pressed before the episodes are known starts that episode only, or says why not; More is of the episode and the file it was pressed on.
*The player's seek* (hc.21): the start is a position too, so progress and the next jump go on from it; of several quick jumps the last target stands until the
element is nearer to it than to any place it left, or for 3 s; a target past the end, or past what a live stream can seek to, is that edge.
*Back at once after OK* (the open item below): `DetailsPage.tsx` still showed the page it had started loading once the route was left. It now tells the view it
was left, before or while it loads, and `viewContainer.js` drops it. Back in the moment between the press going on and the router's new address was lost (and at Home on a
TV would have closed the app); the page is left as it comes. OK and Back 0 to 300 ms apart on the TV's Home, title over Home / Back lost: 9 and 3 of 52 (CPU 6×), 9 and 3 of 26
(20×) before; none of 65 and of 52 after.
*Season and episode pages* (ds.t29): an episode with no Jellyfin item keeps its main button; a page opened redesigned stays so in a narrower window, which
had taken its episodes away.
*One rule for what was read ahead*: an answer asked for before the library's last change is not kept (`integration/libraryChanges.ts`; one count, told by the one
handler of LibraryChanged): not a title's item, not the page built from it, not the entry that came with `Title`, which also gives way to a detail read since. A change reads
only a card that rests selected, once. A pressed title's answers wait for its own words only, and 1.5 s at most. A rested movie's entry is read with it (its page had asked at the
press), and the item of the file it starts on; a series with no file is known by the item that holds its place, so its detail is asked once. Back reads the page's own item, not other
shows' episodes. The plugin's `Title` finds the entry without working out its queue twice. (13 → 11 database commands for a movie, 42 → 40 for a series of 117 episodes).
Checked in Chromium and real Chrome on local alpha with a generated episode of two files, removed since, and the lists of steps 3 to 5; rested and pressed openings and Home's
start, builds in turn, are level with staging's (a pressed series at TV 20× with 80 ms: Play 527 → 532 ms, the row 1301 → 1260). Shown with the server's answer altered in the browser: an episode
with no Jellyfin item, a movie of two files. Not run: the LG TV, a live stream, a tablet. **Open:** a Season or Episode page opened under 900 px and then widened shows its
episodes twice, the row and the old list; one narrowed to 500 px can be scrolled sideways a little.

**ip.23, the third Codex round (`codex-1223`, review 10), 2026-12-24: 1 to 6, 8 and 12 fixed (not accepted), each made to happen first.** Left for later: 7, a library change during an episode's
follow; 9, a seek into a gap between two seekable ranges; 10, the two lists above; 11, one extra read of the chosen file on Back. The plugin: `Title` refuses what the entry's own detail refuses, by the entry's
own library, where its item has moved to another.
*The player's seek*: frame by frame on a paused video, two quick presses go two frames on.
*A row's follow* changes only the address of its own page: a cast member opened just after a move opens, where the follow had taken the address back.
*One check for a press that waits* (`pressedOn` in `SeriesEpisodes.tsx`): Play and More run only while the viewer is on the same page, episode (the ring's, ahead of the page) and file. Watched and Favourite
are the file's Play would start, the row's own start included, and off until it is read and while two files leave that open.
*Back in the moment before the router's address* survives a page that is complete at once, and counts once. A card read ahead no longer waits for a title opened later.
*Review 12's three*, fixed the same day. A frame on, a frame back and Play: the position goes on with the video, where it had stood for up to 3 s.
Which episodes have several files is Jellyfin's own list's to say (`MediaSourceCount`, 0.3 ms more for 40 episodes), so Watched and Favourite wait there without the plugin's answer too, and never on an episode of one file.
More does not open either when the page itself has moved to another file while its menu was read.
*Review 13* closed the first and left two for later, each needing several rare things at once. More pressed on an episode of several files in the moment before the page follows the row opens for the file the page
shows by then. A frame on, a frame back, Play and Pause again within 3 s puts the position back by what was played: ending that seek earlier would let a TV's late report of the place between move the dot again (hc.21).

**ip.23, the Codex review's findings on steps 1 to 4 and what they touch, 2026-12-23: fixed (not accepted).** The workspace's
`reviews/codex-1223/3-web-speed.findings.md`; all thirteen were real, and each was made to happen in a browser before its fix. 1: the early
request's token goes only to the server the page came from, so an app whose saved address is another name of its server starts as before the early request.
2, 6, 9, 13: an opening is one object: a late answer, an old view's end, the refresh and the picture's wait belong to it, not to its title's id, and an
answer also to its user; so does step 5's wait for its words, which a title that did not answer had passed on to the next one. 3: the early answer stands in only for a request signed with its own token. 4: Watched and Favourite act on the file shown as
soon as it is chosen; its id is known before its item is read, so they need not wait, and a failed read changes nothing; until it is read, what a press does is what the button said, the first file's state. 5: Play on a series' or a
season's page whose episodes are still read waits for the episode it starts on. 7: sign-out ends the kept title pages. 8: a library change
drops the titles read ahead and reads the selected one again. 10: a held click whose picture has gone goes to its control. 11: no Watched question once
the page has been left. 12: 500 blurred pictures are kept, and one nobody waits for is not made. Of the plugin's, 9: the first screen's libraries
are read in one call (19 → 14 database commands, warm). No upstream file is changed. Against staging's build, on a busy Mac: Home's
start, rested openings and the keys along the rows are the same, and a pressed series' Play at TV 20× with 80 ms stays step 5's gain (1418 → 547 ms).
Checked in Chromium and real Chrome with the lists of steps 3 to 5. Not run: the LG TV, a movie with two real files (the second was made up in the
browser), the Codex re-review. **Open then, fixed 2026-12-24**: Back pressed about 20 ms after OK could leave the title's page
over Home (7 of 52 tries on staging's build, 2 of 52 on this one): the route loads its view though it has been left (`routes/DetailsPage.tsx`, `load`).

**ip.23 step 4, one request for Home's first screen, 2026-12-23: built (not accepted), gate 1.** Web `perf/one-tree`, plugin `perf/one-request`. Home
could not draw before six reads had been answered one after another: the server's public information, its information (which checks the token), the
user, their display preferences, their libraries, the rows. The app's first script now asks `GET JellyfinMod/Home/FirstScreen` ([API.md](API.md)) with
the sign-in this browser keeps and how Home was last read, and the display preferences beside it, while the other scripts still run
(`utils/firstScreen.ts`); the sign-in's three reads take their part of the answer in place of a request, and the rest is in the query cache
before Home mounts (`utils/homeReads.ts`, in place of ip.6's `heroCheck.ts`). A part that is missing, or one later than a second, is asked as before;
with no answer at all (an older plugin, one still starting) Continue Watching and the ratings' defaults are asked by themselves at once, as ip.6 did.
A hero whose answer is in gets its frame before the rows are composed. No upstream file is changed; no answer is kept in the browser beyond
the query cache it already had.

What Home asked at a start on the TV (32, six of them `config.json`, of which one leaves the browser): needed for the first screen and now in the
one answer: public and private information, the user, the libraries, Continue Watching, New Releases (Continue Watching's placeholders wait for it),
the ratings' defaults, the hero's ratings, and Start Watching, the next row. Asked twice, now once: the public information, the libraries. Needless with
something in progress, no longer asked once Continue Watching is in at mount (from the second start on): the newest 200 titles for the hero, and the
episode check of the first. Left as they were: the capabilities,
Health, Branding, Active Recordings and, once Home stands (ip.11), the queue, the notifications, Quick Connect, SyncPlay, the titles without a file
and the cast.

Local alpha's server, the build before (`2b052144f5`) and this one in turn, a kept browser profile ten minutes older at every start, Playwright
Chromium, 4 to 10 starts each, medians in ms from the start of the page, before → after. The delay is added to every answer by the local port, for a TV's
network and a Pi's time.

| | Bar | Hero, Play | First row | Last picture | API requests |
|---|---|---|---|---|---|
| TV 6× | 884 → 823 | 999 → **966** | 1127 → **1035** | 1148 → 1054 | 32 → 20 |
| TV 20× | 2838 → 2739 | 3448 → **3290** | 3779 → **3577** | 3834 → 3629 | 33 → 21 |
| TV 6×, 80 ms delay | 1238 → 818 | 1333 → **960** | 1501 → **1027** | 1519 → 1043 | 33 → 20 |
| TV 20×, 80 ms delay | 3133 → 2722 | 3579 → **3312** | 4104 → **3610** | 4160 → 3659 | 33 → 21 |
| Computer 6× | 894 → 831 | 1001 → 984 | 1171 → 1062 | 1198 → 1078 | 32 → 20 |
| Computer 20× | 2993 → 2895 | 3612 → 3427 | 4027 → 3752 | 4063 → 3841 | 32 → 20 |
| Computer 6×, 80 ms delay | 1272 → 842 | 1382 → 990 | 1597 → 1069 | 1614 → 1099 | 32 → 20 |
| Phone 6×, 80 ms delay | 1349 → 902 | 1442 → 1056 | 1605 → 1115 | 1631 → 1131 | 33 → 21 |
| TV 6×, 80 ms delay, no kept query cache | 1410 → 825 | 1321 → 969 | 1476 → 1014 | 1483 → 1041 | 33 → 20 |
| The same, nothing in progress, one library (3 starts) | 1405 → 797 | 1475 → 1065 | 1626 → 945 | 1630 → 955 | 34 → 24 |
| TV 6×, the endpoint answering 404 | 885 → 855 | 1030 → 1013 | 1128 → 1091 | 1147 → 1113 | 32 → 30 |
| TV 20×, the endpoint answering 404 | 2813 → 2774 | 3409 → 3348 | 3739 → 3658 | 3851 → 3718 | 33 → 31 |
| TV 6×, 80 ms delay, the endpoint answering 404 | 1234 → 1135 | 1329 → 1224 | 1512 → 1393 | 1539 → 1410 | 33 → 30 |

Tried on the way: the duplicates dropped with nothing asked early, hero 1021 → 1148 and row 1126 → 1081 at TV 6×; the same reads asked early side
by side instead of in one answer, within 25 ms of it with 28 requests, so most of the gain is the early asking. The server's time on this Mac: 115 to
142 ms with every row built anew after a restart (68 database commands), 5 to 20 ms from the kept rows (19; the same reads apart 47, with the hero's
newest titles 12 more). Not measured on the Pi.

A title opened from Home has its first frame as before (rested, TV 20×: series 72 → 72 ms, movie 68 → 72; TV 6× 26 → 23, 27 → 26). The keys along the
rows at 20×, every 640 to 800 ms, 144 presses each, to their paint: median 27 → 27, p90 55 → 55, longest 80 → 91. Back to Home on the TV 45 → 43 ms; on
the computer at 6× the hero is shown 26 ms later (91 → 117) and the row as before (**open**). An answer slower than a second holds the sign-in for that
second (**open**). The first start after the update has nothing remembered to ask with and starts as before. Now the scripts are what a start waits for:
the answer is there at 0.2 s, the bar at 0.8 (TV 6×).

Checked on alpha in Chromium and real Chrome: TV, computer and phone; the endpoint failing (500, 404, 401), slow and with parts missing; an ended
session; automatic sign-in off; sign-out and another user, who may see one library and has nothing in progress; an episode watched and a Home section
changed elsewhere; the last title in progress finished while Home is open. Each part equals its own request's answer for an administrator and for that
user. Home's pixels are the same as before (TV and computer dark and light, phone dark). Real Chrome asks the user a second time, before and after: its
cast player does, upstream's own. Suites on the Mac: Phase 0 and 1 smoke (a first-screen scenario is new), Phase 9 ratings. Not run: the LG TV, the Pi,
the tablet, an episode whose series must be read for its picture, the Codex review.

**ip.23 step 3, one title page built ahead, 2026-12-23: built (not accepted), gate 1.** Web `perf/one-tree`. The first frame's own React root is gone:
`TitlePage` draws the press and the finished page, and upstream's view comes to it late. A card at rest has its page built in idle time (0.618 s after
the selection; the head, then the episode row), laid out and unseen outside the document's body; the press shows it, focuses Play, lets it paint, and
then the held click goes on to the route, whose view takes the same page in. One page at a time. Guide: [title-pages.md](design/guides/title-pages.md)
(One page, built ahead). Two smaller changes came with it: a series pressed before it was read asks for its episodes and its entry at the press, and
the route waits for a title's words and picture then (0.236 s at most each).

Local alpha's server, the build before (`e8b31fc876`) and this one in turn from two local ports with the browser's own cache, Playwright Chromium, TV 1920 × 1080 and computer
1440 × 900, medians in ms from the key press or the click, before → after. First: the first title after a start (3 runs each); series and movie: the later
ones (6 runs each). Whole: Play, the tracks and the row or the cast stand, with no shape left but the ratings'.

| Rested, CPU | First frame, picture, working Play | Episode row | Whole |
|---|---|---|---|
| TV 20×, first | 435 → **94** | 1299 → 94 | 1299 → 805 |
| TV 20×, series | 284 → **71** | 915 → 72 | 915 → 572 |
| TV 20×, movie | 146 → **66** | | 1045 → 893 |
| TV 6×, first | 123 → **25** | 384 → 25 | 384 → 237 |
| TV 6×, series | 82 → **24** | 285 → 24 | 286 → 196 |
| TV 6×, movie | 41 → **19** | | 301 → 259 |
| Computer 20×, first | 477 → **168** | 1697 → 168 | 1697 → 1084 |
| Computer 20×, series | 348 → **144** | 1357 → 144 | 1357 → 848 |
| Computer 20×, movie | 156 → **92** | | 1256 → 1133 |
| Computer 6×, first | 135 → **55** | 523 → 55 | 523 → 330 |
| Computer 6×, series | 93 → **40** | 371 → 40 | 371 → 273 |
| Computer 6×, movie | 46 → **21** | | 358 → 311 |

| Pressed at once, TV | Words | Picture | Working Play | Whole |
|---|---|---|---|---|
| 20×, first | 550 → 402 | 615 → 503 | 1606 → 1196 | 1678 → 1520 |
| 20×, series | 379 → 208 | 462 → 326 | 942 → 364 | 1145 → 927 |
| 20×, movie | 318 → 195 | 383 → 255 | 318 → 195 | 1060 → 1073 |
| 6×, first | 155 → 115 | 223 → 204 | 443 → 204 | 511 → 423 |
| 6×, series | 103 → 63 | 188 → 110 | 191 → 85 | 367 → 284 |
| 6×, movie | 102 → 58 | 161 → 100 | 102 → 58 | 352 → 373 |

A card rested 1 s measures as one rested 3 s (20×: series 323 → 75, movie 152 → 64). Keys along Home's rows, to their paint, median / p90 / longest:
every 180 to 340 ms at 20× 19/29/41 → 20/31/50 (120 presses each); every 420 to 580 ms 21/30/69 → 22/33/53 (120); every 640 to 800 ms, so that a press lands while a page is being built,
20/30/41 → **24/53/80** (96), at 6× 14/20/23 → 11/19/24 (48). So a press in the 0.2 s a page is built in can come about 40 ms later at 20× (**open**: it was not to get slower; the page's first style and layout are the next to cut). After 30 titles: script memory 28.7 → 29.2 MB, DOM
nodes 12018 → 10591, never more than one page ready. A rested series also loads its row's stills.

Found on the way: Home's badges and progress bars showed through the first frame until the view came, and the ring left Play for the same time
(upstream's click focuses its card); both are gone. The head's plate widened over the picture while the ratings were on their way; it keeps its width. A
page of a season only the plugin knows (`entryId` and `season`) stayed blank on the computer and the TV; it shows as the older page it is (seen with a
season number the show does not have; no real one was at hand).
Left out: the ratings, the Trakt mark and the entry's parts as children of the page's one root (each still mounts the app's full providers), and
upstream's hidden page, which is still what the whole page waits for (S6.T slices 3 and 5).

**ip.21 How pictures arrive: built, full matrix passed 2026-12-23, not yet reviewed (not accepted).** The user approved the first look
on staging ("Yes, images load fine, start the remaining BlurHash tests and finish with it"). Added at gate 2: the phone's title pages,
and the season and episode heads on every device, have the BlurHash under their blurred ground too. Matrix on local charlie, web
`3f6e27f9b4`, 12 combinations (phone 390 × 844, computer 1440 × 900, TV 1920 × 1080; dark and light): Playwright Chromium 153 273 of 274,
real Chrome 159 272 of 274. The 3 failures are the check's: with requests intercepted the browser has no disk cache, so stills shown
before were fetched again on the TV's second visit (no effect was drawn on them); with the browser's own cache the same visits pass
20 of 20, every picture in the first frame. Phone order with rows scrolled into view: 24 of 24. Speed, TV, medians, staging before ip.21
(`56333d21e1`) → this build with the review fixes of `3600ba74d9`: CPU 20×: Home's first cards 5543 → 5449 ms, a key along the episodes
111 → 123 (80 presses each), longest frame 133 → 133, along a Home row 33 → 31, between rows 38 → 30, a series' page 1607 → 1602, a
movie's 1488 → 1575, first frame 398 → 400 and 242 → 267; CPU 6×: 1388 → 1522, 32 → 35, 25 → 27, 26 → 26, a series' page 398 → 404. All
within their ranges. No blur, as before: TMDB pictures, the season page's own list, Search, New Releases' List and Calendar; Home's hero
too. Not run: the LG TV on this build, tablet, the Codex review.

**No effect for a picture in time, 2026-12-23 (`79314c9c4f`).** The user on Mac Chrome: "if it's not loading - no need for the effect, it
should be immediately". On staging in Chrome the cards' pictures came 25 to 74 ms after their card, and the blur and fade kept them back
to 226 to 286 ms. A card's picture here within 0.236 s now shows as it comes, with no blur, fade or turn. Charlie, real Chrome, the browser's own
cache: no effect on any picture, first visit or reload; with 100 ms more latency, one of four on Home, at 269 ms. Slow pictures again,
4 combinations: 182 of 184 (the 2 are the same disk cache artefact as above), phone order 12 of 12.
The backdrop of a title page follows the same rule (`3bad37cea6`, the user: "yes, same rule for the backdrop"), counted from the first
frame on through the finished page. On staging since 2026-12-23 at the user's word, web `ff83abe433`, marker `4718f3f0dcd6`: 9 of 10 title
pages opened in real Chrome with no effect, the tenth was late and had its blur. Charlie, on that build: a backdrop 0.9 s late has its
blur from about 0.24 s after the first frame, kept as the page takes over, and fades in once; slow pictures, 3 combinations, 141 of 141. Not run on it: the other 9 combinations, the
CPU timings, the LG TV, the Codex review.

**First look, 2026-12-22.** The user approved the mockup (workspace `reviews/image-reveal`):
a title page's backdrop and the cards have their BlurHash in their place until they come (the cards since the user's "BlurHash on the
cards too", 2026-12-22), and pictures show in the page's order. Web `feat/image-reveal`, on `preview/staging-20261214`; put on staging
at the user's word to test it with the rest. With the cards' blurs, against staging's build before
(`56333d21e1`), TV, medians at CPU 20× and 6×: Home's first cards 5330 → 5238 and 1471 → 1542 ms, a key along a Home row 30 → 28 and
26 → 23, between rows 31 → 30 and 22 → 24, along the episodes 118 → 121 and 33 → 32, a series' page shown 1341 → 1339 and 367 → 383.
The other figures below are from before the cards had blurs. Guides: [title pages](design/guides/title-pages.md), [poster card](design/guides/poster-card.md).
Local charlie, Playwright Chromium, TV 1920 × 1080 and computer 1440 × 900, pictures delayed at random by 40 to 220 ms: in order in
all but one case, where a card had waited its 0.236 s; delayed by 150 to 1100 ms, several come out of order, as the limit means. Going
back and opening again draws no effect; a missing picture leaves none hidden. Page shown, TV, CPU 20×, 6 runs each, before and after in
turn: series 1416 → 1377 ms, movie 1465 → 1417 ms, first frame 343 → 361 and 217 → 229 ms, all within their ranges. Home's hero keeps
its own fade on the TV and none on the computer. Not run: the LG TV, real Chrome, the light theme, the phone's fades, the Codex review.

**Codex Astra review of the staging preview, 2026-12-22, findings 13 to 23: built (not accepted).** Nothing looks different but 15's
words and 21. Web and plugin `fix/astra-review-1222`; findings 1 to 12 (disk space) are fixed apart.

- **13, ds.t26:** choosing a season on the Add to Library page holds the old season's cards (no focus, no press) until the new ones
  are in. Before, Down on the TV entered a card that then went, which left the remote with no focus or in Cast.
- **14, ip.17:** the first frame's Play waits for the combined episodes' own watched state, and an early OK plays the episode that
  settles on. Before, a season opened from its card could start an episode already watched.
- **16, ip.17:** Play and More on another version wait for a read; when it answers after Back, or after another choice, nothing
  starts over the next page, and a failed read says Couldn't play.
- **15, ip.17:** with another version of a movie chosen, the head shows and changes that file's resume point, watched and favourite
  state (one read of it, shared). Before, it said Play over a part-way file, and Watched and Favourite changed the other one.
- **17, ip.17:** the first frame leaves the keys and the focus to a dialog over it. Before, OK in Watched's question was swallowed
  and then played the title.
- **22, ip.12:** the TV's opening log takes a first frame's marks only from the title that is opening, while its frame stands.
- **18, ip.13:** a watched change is written only into the reads of its own user and server.
- **21, ds.t26 (looks different):** a cut description on the Add to Library page opens in full from "more" on the TV, as a library
  title's.
- **19, sr.1:** when a library read fails, upstream's search is the whole answer. Before, its result could stand beside the grid's
  own copy, or over "No results".
- **23, ds.t25:** the bell takes no press, and the remote passes it, until its list is read; it stands in its place, unchanged.
- **20, cw:** Continue Watching reads Next Up on, once, when placeholders left fewer than 24 shows with a file in the first 48 and
  the feed has more; the plugin and the web's fallback alike. The usual case stays one read. The Phase 1 suite covers it.
- **14's cost:** the combined episodes' state is read ahead with the card, so Play comes as early as before. CPU 6x, answers 60 ms
  late, medians of 5, press to Play, before and after: TV 51 and 74 ms, computer 65 and 74 ms with the card selected first, computer 501
  and 458 ms pressed at once; a plain series 62 and 77, 64 and 59, 467 and 497 ms (the runs' own spread).

## ss — the player's subtitles menu and appearance (2026-12-15)

The player's Subtitles list, the Size and Color of a subtitle in it, the second subtitle (Dual Subtitles) and the Subtitle
Appearance panel. Guide [subtitle-style.md](design/guides/subtitle-style.md); mockups in the workspace's `reviews/subtitle-appearance/`
and `reviews/second-subtitles/` (round 6). Owner: this slice, on web `feat/subtitle-style`, which also carries the menu glass (ss.2,
ss.4, ss.5; [menus.md](design/guides/menus.md)).

**Status 2026-12-18: ss.6 built, gate 1 (not accepted).** The Subtitles menu is one column with a title line and four views (the
tracks, Dual Subtitles, and the Appearance of each with More Options) in place of ss.3's Style column; the second starts at Small
and goes off when the first becomes its track. Checked with real playback in Playwright Chromium on the TV (1920×1080) and the
computer (1440×900) against a local 12.4 environment. Not run: the phone and tablet matrix, 1280×720, real Chrome, the G2, German and
Ukrainian on screen, the first-use delay of an embedded track on the Pi, the Codex review.

**Status 2026-12-20: ss.7 built, gate 1 (not accepted).** The user on the G2: a size changed with Left and Right was lost on Back, and
there is no Save. A step in the menu's Size and Color rows is now saved at once; the not-yet-kept marks are gone. The panel's value
lists still keep with OK and go back with Back.

**Codex Astra review of the web (2026-12-20, ss.7): built (not accepted).** A value previewed in the panel is drawn from memory and
stored only on OK, so a TV that closes the app first keeps the kept value; the menu's Size and Color steps still store at once. Web
`fix/astra-review-web`. Checked on local beta and echo (Jellyfin 12.4), Playwright Chromium, real playback, computer and TV, failing before the
fix and passing after: the stored setting read before OK, and the picture's cue size on preview, after Back (the kept size again,
nothing stored) and after OK. Not run: the LG TV, real Chrome.

## qs — the queue read, pictures made at import and the queue over the socket (2026-12-20)

Three server-side speed changes the user approved on 2026-12-20 ("can this be done async during import? ideally we need all those
tasks to be done during import"; "push queue updates over the websocket instead of polling, can progress also be reported back
through websockets so no extra requests needed?"). Plugin branch `perf/queue-push` (from `fix/queue-speed`), web branch
`perf/queue-push` (from `feat/instant-pages` at 8a567ae191). No migration, no setting, plugin version 0.1.0.0.

**P5.FU10 The queue read judges each title once, 2026-12-20: built (not accepted), gate 1.** `GET /JellyfinMod/Queue` with 4 rows
took about 190 ms on staging (200 ms alone, 360 ms beside the title page's other reads). The cost was the access check: each row's
title and each of a pack's episodes was judged on its own, and every judgement listed the whole library through Jellyfin
(25 library listings and 3 episode listings for 4 rows on charlie). The rows are now built by one `QueueReader` that judges each
title once per read and checks an episode against its own series' episode ids only (`ILibraryManager.GetItemIds` by the series'
presentation key, which applies the user's restrictions as the library listing does). Same rows and the same access rules: on
charlie an administrator's and a tag-restricted user's rows were identical before and after, and an episode tagged with the user's
blocked tag left only that user's queue. Handler time on charlie 45 to 80 ms before, 8 to 14 ms after; staging `GET /Queue`
(4 rows, ten reads) median 186 ms before, 59 ms after.

**P5.FU11 A title's first-look pictures are made in the background, 2026-12-20: built (not accepted), gate 1.** When a movie's,
series' or episode's pictures land or change (Jellyfin's `ItemUpdated` with `ImageUpdate`, which an import's refresh raises), the
sizes its title page asks for are made through Jellyfin's own image processor with the same options its image controller builds
(webp, as a Chromium browser's `Accept` asks), one at a time, idling as long as each picture took. A daily task, "Prepare JellyfinMod
title pictures" (first run an hour after start), does the same for every title and its episodes and makes only what is missing, so
the pictures Jellyfin's cache cleanup removes 30 days after they were made come back. Sizes, as captured from Chromium at TV
1920 × 1080 and computer 1440 × 900: backdrop `maxWidth=1920&quality=80`, posters `298 × 447` and `320 × 480` at 96, the first 8
cast pictures `fillWidth=240&quality=90`, a series' backdrop `fillWidth=640&quality=90`, episode stills `fillWidth=448` (TV) and
`640` (computer) at 90. Not prepared: the computer's backdrop and card posters, whose sizes follow the window width × devicePixelRatio
(1440 at 1×, 2880 at 2×), and logos, which are served as the original file. On staging the first pass made 6326 pictures for 163 titles
in 19 min 41 s and added 212 MB (502 to 714 MB, 10 126 to 16 452 files); the server answered `/System/Info` in 13 to 27 ms meanwhile.
After it every title's 1920 backdrop came from the cache (median 22 ms, was about 320 ms when made), as did the posters and stills
(17 ms), with no new file. On charlie a stand-in import's episode stills were in the cache within 5 s.

**P5.FU12 The queue over Jellyfin's socket, 2026-12-20: built (not accepted), gate 1.** Every 3 s, when anything a queue row is read
from has moved (an operation's state or time, the queue settings, a client read), the plugin sends each user with a connected session
the rows `GET /JellyfinMod/Queue` would answer them, with the same visibility, only when they differ from what that user was sent
last; a seeding copy's ratio and time alone go at most once a minute. It is Jellyfin's `RefreshProgress` message with
`JellyfinModQueue` (or `private`), which stock clients ignore; Health advertises `queue.push`. The web takes the rows into the
shared queue query and stops polling while the socket is open; it reads once on opening, once when the socket closes (polling
resumes) and once when it opens again. An older plugin, a stock client or a closed socket polls as before. On charlie the Queue page
read the queue once and showed 31, 62 and 93 % from pushes; 140 s with no change brought no read. Staging runs the plugin with the
old web, which still polls every 3 s and takes no harm from the pushes. Not run: real Chrome, the TV and phone layouts, the LG TV,
the Codex review.

**P5.FU12 Codex Astra review of the web, 2026-12-20: built (not accepted).** The web stops polling only once a read begun with the
socket open has answered or a push has come, and every open reads the queue, the first too; a failed read polls again. A push cancels
the read still on its way; a `private` push hides the rows at once, as a 403; a pushed value that is not a queue is read again. Web
`fix/astra-review-web`. Checked on local beta (Jellyfin 12.4, plugin `preview/staging-20261218`), Playwright Chromium, failing before the fix
and passing after; the pushes were test messages added on the routed socket and the failed read an injected 500 (no ordinary test
user can sign in). Not run: a change made before the first socket open, the TV and phone layouts, real Chrome.

## sr — search speed (2026-12-21)

**sr.1 Library results first, 2026-12-21: built (not accepted), gate 1.** The user: "the search bar is freaking slow on tv and I would
expect local media to pop out fast". The grid waited for TMDB before it drew a card, and every term also ran upstream's whole search
(artists, people, studios, videos, two item reads, then a sequential 800-item read), nine requests at once against the browser's six
connections. Now the library is read 0.2 s after the last key and drawn when it answers; TMDB and the People and Episodes rows are
read once the term has rested 1 s, and TMDB's cards follow the library's below them (the shown cards keep their places). A page reads
two screens of cards per kind, measured on the grid; the cast line uses the plugin's cast read (23–32 ms) instead of Jellyfin's
People read (0.1–1.7 s). Upstream's full search runs only when the plugin is down or its browse failed; artists, albums, songs,
studios, collections, videos, programs, photos and books are no longer read on this page (a decision for the user). Guide:
[search card](design/guides/search-card.md). No plugin change: on staging one Browse takes 75–190 ms, warm or after 5 and 10 quiet
minutes; the full-library read it does per key is a finding, not built. Measured on staging (read-only, real Chrome, the bundle
served to the browser by interception, one sample per cell, each on a fresh term), last key to the first library card: computer 1×
979 and 1162 ms before, 394 and 389 ms after; TV CPU 6× 797 → 411 ms; TV CPU 20× 2433 → 511 ms. Letter by letter on the TV at 6×,
0.8 s apart: before, 7–12 requests a letter and a card for 3 of 6 letters (1.1–1.3 s); after, 2–4 requests a letter and a card for
every letter (0.39–0.51 s), TMDB once. 1.2 s apart (longer than the rest) TMDB is read per letter too, a newer letter cancelling it.
Back a letter: 265 ms, no request. TMDB's first card now comes 1.1–2.7 s after the last key (the rest plus TMDB). Web
`fix/search-fast`. Checked on local beta with Playwright Chromium: library before TMDB, add from search and Undo keep the card's
place, TV Down and Right, browse-failed fallback. Not run: phone, TV 1280×720, the LG TV, repeated samples; the plugin-down
fallback (Health answering 503) stays on skeletons, before and after alike; its cause is not investigated.

**sr.2 Movies and shows only, 2026-12-21: built (not accepted).** The user: "just titles of tv shows and movies (for now)", then "take People and Episodes out of search". The People and Episodes rows (and their two reads per rested term) are removed; Studios and Collections stay out. The page reads the library's movies and shows and TMDB only. Guide: [search card](design/guides/search-card.md).

**sr.3 Loading cards at the cards' size, 2026-12-22: built (not accepted).** The user: "Search media - it shows small posters and then they become bigger. Why not show blank the size poster will be". Cause: the result grid is a flex item of upstream's flex `.itemsContainer` and shrank to its content, so a grid of loading cards alone (which have no width of their own) was laid out at about a fifth of the cards' width (computer 1920 × 1080: 58 × 149 px against 371 × 654 px), then grew when the first card arrived. The grid now takes its row (`flex-grow: 1`, `min-width: 0`) and a loading card's caption is as tall as the card's, so every loading card stands at the place and size of the card that replaces it (equal to the pixel on the computer, the TV, the tablet and the phone, Playwright Chromium at CPU 6×). The page size is measured on that card: 20 a page per kind on the computer and the TV and 10 on the phone, as before; the tablet 15 instead of 18. Search to the first card at 6× is unchanged (computer 448 → 438 ms, TV 450 → 443 ms, medians of 5). Not run: real Chrome, the LG TV, TV 1280 × 720, the light theme, the Codex review. On the phone the cards also widened twice more as results came (186 → 232 → 343 px): a long one-line title widened the grid past the window; `min-width: 0` keeps them at 186 px. Guide: [search card](design/guides/search-card.md).

## ds.t27 — disk space (2026-12-22)

**Built (not accepted), gate 1: computer and TV.** The user: "can you add to queue page how much space left and used; and when I'm planning to download popup window should say "not enough disk space" and clean button should forward me to a page with media sorted by recently watched and offer to remove media files". Design approved 2026-12-22 (workspace `reviews/disk-space/mockup`); guide [disk space](design/guides/disk-space.md). Plugin and web `feat/disk-space`; capability `diskSpace`; no migration.

- **Plugin:** `disk` (total, free, still to download, libraries) in `GET /Queue`, its push and a release search's `grab`; `GET /DiskSpace/Titles` (administrators) for the page. The disk is worked out from the download client's folder and the library roots; a push is not sent for free space alone.
- **Web:** the Queue's disk line, the picker's mark and Not Enough Disk Space, `/catalog/space`. Remove is the existing Remove this version, file by file; a season stops at the first refusal.
- **Settled by the user 2026-12-22:** the first look passed; files removed on this page are deleted at once (ds.t28).

**ds.t28 Deleted at once, 2026-12-22: built (not accepted); an earlier build is on staging.** The user, asked whether files removed from Free Up Space should be deleted at once although a mistake cannot be undone: "yes, remove them, but keep the folder and nfo images and so on (for now)". `POST …/Versions/Delete` runs the whole guarded removal, move into the quarantine included, then deletes only the entry that removal recorded, with the weekly purge's own checks; if that fails the file waits for the weekly purge and the page says so. Remove elsewhere, Replace, upgrades and retention still hold a file for 7 days. The page's figures follow the disk, read again after each removal. No migration.

**ds.t27 gate 2, 2026-12-22: built (not accepted, not reviewed, not on staging).** Phone, touch tablet and the light theme on every layout for the Queue's disk line, Not Enough Disk Space, Free Up Space and the Remove questions (on the phone a centred card, as on the TV). The popup is proven for a movie, a Replace, a season pack and an episode. Fixed on the way: a release chosen from a picker that Free Up Space had opened left every later dialog waiting, so Remove did nothing there; on the TV, Back from Free Up Space lost the link; the Remove question said a resolution twice; *last copy* when another disk holds one (`lastCopy` in `GET /DiskSpace/Titles`). The matrix passed on the fixed build: Chromium and Chrome, computer 1920, tablet 820, phone 390, an 820 window, TV 1920 and 1280, dark and light, with real deletes on fixtures in every run (workspace `reviews/disk-space/built/gate2`).

**Codex review of ds.t27, ds.t28, ds.t30 and ds.t31, 2026-12-23: 18 findings fixed, built (not accepted; the fixes are not reviewed, not on staging).** `confirm` names all that was shown (the file, the last copy, the download that goes with it and its goal), and the removal checks it again before each step; no migration. Also: a second copy hidden from an administrator is not listed or removable; an episode retried meanwhile keeps its download; freed space only for what the client confirmed; what an imported pack still fetches counts as to download; one library walk per removal; Continue Watching fills a hidden version's place; the page reads its rows again after a refusal and after half of a shared pack, and says so when it cannot. A second round (nine findings, 2026-12-24) is fixed as well: a torrent goes only while it still holds every file its open seed releases name, for the whole pack; its goal is read again before the delete; the wait for the files to go no longer holds other queue work and records what was seen.

**ds.t31 Removing what still seeds, 2026-12-23: built (not accepted, not reviewed, not on staging).** The user: "seeding should not prevent me from removing". Remove on Free Up Space also deletes the torrent JellyfinMod added and its copy, once every library file of it is gone, and the Queue may delete a seeding row's download the library has nothing left of. One service, `DownloadRemoval`, holds the Queue's removal and its checks for both; they run before the first library file goes and again before the client is asked. A pack with a kept file, another episode or another title in use, or an open import seeds on, and the row says so. Retention, upgrades, Replace and Remove This Version are untouched. A restart between the two deletes leaves the seeding row in the Queue, which can now be removed there. No migration. Proven with a real Transmission 4.1.3 and hardlinks on a local environment, 17 live checks, in Chromium and Chrome on the TV, the computer and the phone (workspace `reviews/disk-space/built/remove-seeding`); two titles in one torrent, a copy linked into a library, playing now and a client that leaves the file are proven in the Phase 5 suite only. Cost: the list 22 to 38 ms with three torrents seeding, the Queue unchanged.

**ds.t30 Free Up Space's order, 2026-12-23: built (not accepted), gate 1.** The user: "I'd like to have a filter Recently Watched and opposite to that", then, of a two-name rail, "Nah, ugly. Can it be as icons and above progress line, so line stays through the whole page"; the icons approved the same day. The page turns round the list it has; no request, no plugin change.

**ds.t27/ds.t28 review, 2026-12-22: twelve findings fixed, built (not accepted; the fixes are not reviewed, not on staging).** Codex Astra asked for changes; an earlier review had approved ds.t28. A confirmed file is named by its path and fingerprint and refused once another took its place (1); playback is read again right before the move and right before the unlink (2); nothing is deleted at once in a quarantine folder that is not the server's own or that others may write to (3); a file whose item Jellyfin keeps waits in the quarantine and ends the batch (4); no fit decision and no list while the download disk is unknown (5); each download counts once with its known size, in one statement (6); hidden episodes and versions are not listed and refuse a batch before it starts (7); a user who is no administrator sees only their own part of the figures (8); the shortfall counts what the queue lacks (9); the picker reads the disk again when a grab starts or ends (10); a season is one request that reads the library once (11: 22 files of a season in a library of 860 episodes, on the Mac: 13.6–14.3 s before, 2.4–3.2 s after); the plugin says whether it is the last copy (12). Proven in Phase 6's disk space scenario, where each fix was taken out once to see it fail. No migration.

**ds.t28 Deleted at once, 2026-12-22: built (not accepted, not reviewed, not on staging).** The user, asked whether files removed from Free Up Space should be deleted at once although a mistake cannot be undone: "yes, remove them, but keep the folder and nfo images and so on (for now)". `POST …/Versions/{bindingId}/Remove?deleteNow=true` runs the whole guarded removal, move into the quarantine included, then deletes only the entry that removal recorded, with the weekly purge's own checks; if that fails the file waits for the weekly purge and the page says so. Remove elsewhere, Replace, upgrades and retention still hold a file for 7 days. The page's figures follow the disk, read again after each removal. No migration. Before a release: one Codex review, because this deletes real files.

## ds.t29 — the season and episode pages on the title page's hero (2026-12-22)

**Built (not accepted), gate 1: computer and TV, dark.** The user: "Yes, build the Season and Episode pages" (design approved on the
workspace `reviews/season-episode/mockup`, with its three recommendations: the two pages stay separate; the pill shows the show's
ratings and the episode's own star is a fact; moving along the row on an episode's page changes the page to that episode). Owner: this
slice takes the season's and the episode's heads over from ds.t20. Guide: [title pages](design/guides/title-pages.md) (Season and
episode pages). Web only: no plugin change, no migration.

- **Same parts as the series page**, so nothing new to learn or to load: hero, facts line, ratings, action pill, tracks, episode row,
  Cast, Guest Stars, About. One rule says where (`redesignedPage`): a computer and the TV; the phone, the touch tablet and a TMDB
  season's and episode's page keep theirs.
- **The page follows the row in place** (`integration/followEpisode.ts`): one item read for the episode chosen, its entry lookup and
  its collections, all after the press; upstream's hidden controller and the plugin's mounts take the item over, and the kept view and
  the address are renamed. Upstream patch: `itemDetails/index.js` (two more seams) and `viewContainer.js` (`renameView`), PHASE7.md §3.2.
- **Reads on opening** (cold, TV): a season 8 (was 11), an episode 11 (was 9: the row's list of the show's episodes, the show's entry and
  ratings are new; More from Season's heavy read is gone). Moving along the row reads nothing on the press.
- **Gate 2:** phone, touch tablet, the light theme, real Chrome, the full matrix. Then the user's check and the one Codex review.
