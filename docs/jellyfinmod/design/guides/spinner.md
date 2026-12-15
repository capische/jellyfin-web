# Loading spinner

**Add to Library waits on the TMDB page (TVR28; the user: "approve the bug slice and speed fixes 2-5", every layout, since it is
one code path; built, not accepted, gate 1):** after OK on Add to Library the TMDB page stays, its button busy, and this spinner
shows (on the TV after its 0.382 s wait) until Jellyfin has the title's item; then the item's own page opens. Before, the address
changed at once, and the viewer saw the file-less entry page with "Added to Library", a blank and then the series page while the
server built the placeholders: three page changes in 2.6 s on alpha, about 4.9 s on the Pi; now the TMDB page waits 1.4 s and the series page is drawn at 1.75 s on alpha (Suits, 134 episodes). The entry is read again every φ⁻² s
(0.382 s); Back leaves the wait (the spinner goes with that press, as above), and after 15 s the entry page opens as before. Undo
is offered on the item's page (`LibraryUndo` in `NativeEntryDetails`). Code: `waitForTitleItem` and `openAdded` in
`components/TmdbDetails.tsx`.

**The TV's start screen reaches the window's right edge (TVR32, a bug; the user's G2, 2026-12-12: a thin white bar at the right
of the black screen while a video loads; built, not accepted, gate 1, TV only, not reproduced on the Mac):** the fixed black
screen stops at the document's scrollbar, which a scrollable title page has; while `jfmod-startingPlayback` or
`jfmod-chromePlayer` is on the root the document's scrollbar is hidden (`scrollbar-width: none`, and `::-webkit-scrollbar` for
older webOS), and the page under the start screen is black. The Mac's scrollbars overlay the page, so the fix is confirmed only
on the G2. TVR35 (the user's G2, 2026-12-15: the same bar down the right edge of a scrolling title page): the TV's document
scrollbar is hidden on every TV page, not only under the start screen. Code: `integration/playbackStart.scss`.

**The TV's spinner waits 0.382 s, and Back takes it away (TVR22; approved by the user 2026-12-12, "approve", on the mockup
`reviews/tv-response/ux-mockup`, idea 6; built, not accepted, gate 1, TV only):** a press is answered by the pressed control
itself (the .96 dip, `buttons-and-row-actions.md`), so the spinner of a page that loads shows only after **φ⁻² s (0.382 s)**: a
wait shorter than that never flashes it. It is the same spinner in the same place, held at opacity 0 for that long by
`jfmod-spinnerWait` on the portal root (`tvResponse.scss`). The playback start is not delayed: its spinner stands on the black
screen at once (`html.jfmod-startingPlayback`). Back on the TV leaves the wait, so the spinner goes with that press (`leaveWait`
in `Spinner.tsx`), not when the abandoned page's answer arrives. The computer, phone and tablet are unchanged.

**The start screen outlasts the top bar (ds.t20, the user 2026-11-25: "a gray bar in the middle" while the player loads; built,
not accepted):** when the video starts, `integration/playbackStart.ts` keeps the black screen until the player's route has
rendered (`jfmod-chromePlayer` on the root, 618 ms at most), because the top bar leaves a few frames after `playbackstart` and
its search field showed over the first frames of the film. The loading state stays the spinner alone on black; the spinner
still hides at `playbackstart`. Errors, cancels, stops and other navigation remove the screen at once, as before.

**dsD (2026-11-04), built, not accepted:** `integration/playbackStart.scss` retains the existing black-screen geometry,
z-index and timing after deletion of title restyling. The new action pill reaches the original playbackManager path. The overlay,
spinner and listeners still clear on start/error/cancel/stop, resolved refusal, rejection and navigation. [Validation](../dsD.md).

**dsC (2026-11-04), built, not accepted:** `design/Spinner` renders the source’s four-layer markup under `.jfds`, using the copied spinner CSS. Upstream loading remains the API and handles admin; an active spinner transfers back to upstream when leaving the design scope. The old sharedChrome spinner overrides are removed. Playback-start cleanup and dark-on-black colours remain. [Scope and CSS delta](../dsC.md).

**rd3 playback start (approved rulebook §7/D230, built, not accepted):** `integration/playbackStart.ts` is a
small adapter around the unchanged playback start promise. Local Play in the mod shell shows black after the
.146s press, fading .236s (.146s TV), with `loading.show()`'s existing Jellyfin spinner. The starting marker
forces white arc/30% track even in light themes. Playback start, error, **playbackcancelled**, stop, a rejected or
resolved start, hash navigation, popstate and pagehide remove the screen, marker, spinner and listeners. A second
start dismisses the old one. Remote starts and an already-open player do not get this overlay. Reduced motion is
instant. The screen's z-index 9999998 is the named stacking exception below upstream's spinner at 9999999.

**Status:** D231 and rulebook Spinner/Motion, rd2 built, not accepted.

`src/apps/modern/features/jellyfinmod/shell/sharedChrome.scss` overrides upstream's `.docspinner` only in the active mod chrome.
Upstream loading markup, arc layers, animation and show/hide behavior remain intact; no upstream loading file is edited.

The centered box is **6.18vh**, offset by -3.09vh on both axes. The arc and full-circle track have the same upstream **.21em**
thickness. Dark: white arc, white 30% track. Light: black 87% arc and black 25% track. Player menus/pages are always dark in either
theme. Reduced motion stops the loops and shows layer 1 at 55%. TV retains upstream's composited spin. Admin and wizard unchanged.

Exceptions: the viewport-relative 6.18vh size and its centering halves, upstream .21em arc and animation timings, track opacities
and reduced-motion 55%. No backend changes.
