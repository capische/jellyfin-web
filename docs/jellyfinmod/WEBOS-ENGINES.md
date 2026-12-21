# webOS engine smoke check (tv.m1)

**What it is.** One command runs a short TV smoke check of the built web app in the Chromium build that a webOS TV
version ships, and reports pass or fail per step with a screenshot each. It catches engine breaks (a CSS or JS feature
that an older Chromium lacks) before they reach the TV. **It does not replace the TV.** A Mac cannot show the TV's CPU and
memory limits, its hardware decoders (AC-3, E-AC-3, DTS, Dolby Vision), the Magic Remote pointer, or LG's app runtime
(`window.webOS`, `PalmSystem`, the Jellyfin webOS app's `NativeShell`). Performance is judged on the TV.

Status: built (not accepted), 2026-12-20. Only webOS 26 for now (user, 2026-12-20: "use only one webOS 26 for testing now,
the other will go later"). Runner: [`scripts/jellyfinmod-e2e/webos-tv-smoke.mjs`](../../scripts/jellyfinmod-e2e/webos-tv-smoke.mjs).

## Engines

From LG's [Web API and Web Engine](https://webostv.developer.lge.com/develop/specifications/web-api-and-web-engine) page
(read 2026-12-20; webosbrew.org's old engine table now answers 404):

| webOS TV | Year | Engine (LG) | User agent Chrome build | Native Apple Silicon build | Here |
| --- | --- | --- | --- | --- | --- |
| 26 | 2026 | Chromium 132 | 132.0.6834.207 | Chrome for Testing 132.0.6834.159 | **in use** |
| 25 | 2025 | Chromium 120 | 120.0.6099.270 | snapshot r1217362 area | later |
| 24 | 2024 | Chromium 108 | 108.0.5359.211 | snapshot r1058933 area | later |
| 23 | 2023 | Chromium 94 | 94.0.4606.128 | snapshot r911516 | later |
| 22 | 2022 | Chromium 87 | 87.0.4280.88 | no arm64 snapshot found | Intel build under Rosetta |
| 6.x | 2021 | Chromium 79 | 79.0.3945.79 | no arm64 snapshot found | Intel build under Rosetta |

- The user's TV is an **LG G2 on webOS 26**, which LG lists as Chromium 132. Chrome for Testing publishes no .207 build, so
  the newest build of the same branch (6834) stands in; same engine, a few security patches apart.
- The earliest Apple Silicon Chromium snapshot found is r882387 (about Chromium 92), so webOS 22 and 6.x would need an
  Intel build under Rosetta. Rosetta is **not installed** on this Mac (`arch -x86_64 /usr/bin/true` fails); installing it is a system change
  the user decides.
- The app reads the webOS version from the Chrome major in the user agent (`src/scripts/browser.js` `web0sVersion`), and
  has no branch for 132 yet: webOS 26 reports as 25. Nothing in the code checks for 26 today, so it changes no behaviour.
- **LG's "webOS TV 26 Simulator" 1.5.0 is Electron 28.3.3, which embeds Chromium 120.0.6099.291**: webOS 25's engine, not
  26's. It was tried on 2026-12-20 (it gives the page LG's webOS 26 user agent, `PalmSystem` and `webOSSystem`, but no
  `window.webOS` or `NativeShell`; the smoke steps passed in it) and then deleted at the user's request: Chromium 132 is
  the engine check.
- **Nothing here simulates TV speed.** The engine runs at the Mac's speed (so did the simulator). The nearest yardstick
  is Chrome's CPU throttling, `WEBOS_CPU_SLOWDOWN` below.

## Setup (one folder, no installers)

Everything lives in `~/Projects/webos-tools/` (beside the `jellyfin-mod` folder, user 2026-12-20); deleting that folder
removes it all. No Homebrew, no `/Applications`, no global npm installs, no Rosetta.

```sh
T=~/Projects/webos-tools
mkdir -p $T/engines/26 && cd $T/engines/26
curl -fLO https://storage.googleapis.com/chrome-for-testing-public/132.0.6834.159/mac-arm64/chrome-mac-arm64.zip
unzip -q chrome-mac-arm64.zip && rm chrome-mac-arm64.zip      # 307 MB unpacked
```

`curl` sets no quarantine flag, so macOS opens it without a prompt. Each run uses a throw-away profile under
`$T/profiles/<id>` and deletes it at the end; reports and screenshots go to `$T/runs/<UTC time>/`.

Outside that folder, the runs only update one file that already existed: `~/Library/Preferences/com.google.chrome.for.testing.plist`
(shared by every Chrome for Testing on the Mac; its only key is `LastRunAppBundlePath`).

## Run

```sh
.claude/scripts/lease.sh claim beta --owner <session> --task "webOS engine smoke check"   # workspace root; release after
cd jellyfin-web/scripts/jellyfinmod-e2e && npm ci        # Playwright only; it downloads no browser
WEBOS_TOOLS=~/Projects/webos-tools JELLYFINMOD_URL=http://127.0.0.1:13096 node webos-tv-smoke.mjs
```

It refuses anything that is not a loopback `jellyfinmod-<name>` environment. `WEBOS_ENGINES=26` picks engines (default:
every engine present), `WEBOS_HEADED=1` shows the window. Exit code 0 means every engine passed. About 40 s per engine.

`WEBOS_CPU_SLOWDOWN=6` (or `20`) slows the page's CPU by that factor with Chrome's CPU throttling, the project's yardstick
for the TV. It slows JavaScript, style and layout, not the TV's GPU, memory, decoder or network, so its timings rank
changes (faster or slower than before) and do not predict the G2's. The report notes the factor.

What it does per engine, at 1920×1080 with LG's own user agent for that version (the app takes its webOS code paths from
the user agent) and `localStorage.layout = 'tv'`:

1. **sign-in** as `oleksii` with an empty password; first contentful paint.
2. **home** renders in the TV layout with cards; time to cards.
3. **home-keys**: ArrowDown and ArrowRight move focus, Enter opens the focused cell (on Continue Watching that starts
   playback), Back returns to Home. Back is sent as the webOS remote's keyCode 461.
4. **movie-title** and **series-title** open, timed to the Play button (ready) and to every image in view loaded
   (complete); Back leaves. Play is `button.play` on the detail page (a movie's also carries `data-ds-command`
   btnPlay, a series' does not).
5. **playback** of a title whose video and first audio track this engine decodes (asked of the page's own
   `canPlayType`), with a subtitle track when one exists; it must play 3 s.
6. **player-controls** show on a key press; **subtitles-menu** opens from the Subtitles button and Back closes it while the
   video keeps playing; **stop-playback**: Back leaves the player (the first Back in the TV player brings up the controls,
   the second leaves).
7. **queue**: `#/catalog/queue` renders.
8. **No uncaught errors**: any uncaught error fails the run. On the Mac there is no LG app runtime, so code that expects
   `window.NativeShell` or `window.webOS` can throw where the TV would not (for example Exit's `webOS.platformBack` in
   `src/components/apphost.js`). Such an error is still reported as a failure, and judged by reading where it came from.
   One run where the E-AC-3 movie failed to play logged `not granted` and `Permissions check failed`, and at 20× CPU
   slowdown playback logs `not granted`. Chrome rejects a fullscreen request made more than 5 s after the key press
   with `Permissions check failed` (tested), and the player asks for fullscreen on its webOS path when there is no
   `NativeShell` (`src/plugins/htmlVideoPlayer/plugin.js`). `not granted` is in neither the app bundle nor screenfull, so it
   comes from the browser; which API raises it is not confirmed. The runs at 1× and 6× log neither.

Before playing, it records the user data of every title with a file, and afterwards puts back whatever changed (resume
position, played, play count, last played), then checks it matches. Titles the engine cannot decode are listed: their audio
is one the webOS profile advertises for the TV's hardware decoder (for example E-AC-3), so on the Mac they end in "Playback
failed because the media is not supported by this client" and on the TV they play.

## Results

2026-12-20, beta (`jellyfinmod-beta`, Jellyfin 12.4.0; its web bundle is the `staging-preview` build of 2026-12-18, from
branch `preview/staging-20261214`, exact commit not recorded), webOS 26 engine (Chrome for Testing 132.0.6834.159,
mac-arm64, headless). Timings are the Mac's, not the TV's (ms).

| Step | 1× | 6× CPU slowdown | 20× CPU slowdown |
| --- | --- | --- | --- |
| sign-in (first paint) | PASS, 66–148 | PASS, 129 | PASS, 2885 |
| home (to cards) | PASS, 350–359 | PASS, 1025 | PASS, 3223 |
| home-keys | PASS | PASS | PASS |
| movie-title (ready / complete) | PASS, 95–135 / 145–365 | PASS, 414 / 465 | PASS, 1320 / 1506 |
| series-title (ready / complete) | PASS, 104–139 / 104–404 | PASS, 392 / 521 | PASS, 1207 / 1515 |
| playback (Peep Show S1E1, HEVC + AAC, direct) | PASS, 3 s after 6.3 s | PASS, 6.3 s | **FAIL**: plays (6.8 s) but logs an uncaught `not granted` |
| player-controls | PASS | PASS | PASS |
| subtitles-menu | PASS, 2 options | PASS | PASS |
| stop-playback | PASS, 2 Back presses | PASS | PASS |
| queue | PASS | PASS, 331 | PASS, 590 |

1× and 6×: no uncaught errors, no console errors. 20×: the one uncaught error above, twice in a row; see item 8. User data
put back and matching after each run (one earlier run, before the runner restored every title, changed Peep Show S1E1's
play count and last-played date; both were put back from beta's backup of that morning). The engine decodes H.264, HEVC
(macOS hardware), VP9, AV1, AAC, MP3, Opus, FLAC and Vorbis; the beta movie (H.264 + E-AC-3) is the one title it cannot
play, as expected.

Earlier runs measured the series page at 85–125 ms: the wait then also matched Home's hero Play button, so those numbers
were wrong (a series' Play has no `data-ds-command`). An earlier run against alpha (Jellyfin 12.2, web bundle from
2026-11-25) failed on markup the 12.4 line has since changed; alpha is not a target for this check.
