# Startup page

**Status:** design A chosen by the user on 2026-12-27 ("I actually like A arrow turns better"), after B (a line below a still logo) had been built (ip.35); built, not accepted. Mockup: workspace `reviews/startup`.

The approved JellyfinMod logo, its arrow turning around the tape as the sign of loading. It is part of the page itself, so it is the first thing painted, and it stays until the first page is there: Home drawn whole, or another page that has finished loading. No fade: it goes in the frame Home comes.

- **Base:** B = 18 px; TV and windows from 1600 px 24.2 px; phones 17.4 px.
- **Mark:** Bφ⁵ square (phone Bφ⁴). **Word:** mark × φ wide, Bφ¹ under the mark.
- **Moving part:** the ring (the arrow and the purple sweep), one turn in 2.618 s at an even speed, on `transform` only, so it runs while scripts hold the page. The tape stands still at 0.7 of its size in the logo, so the ring passes clear of it. With reduced motion the ring stands still.
- **Colours:** blue `#06acf5` and purple `#ac4bee`, the logo's own. Dark: ground `#101010`, "Jellyfin" white. Light: ground `#f2f2f2`, "Jellyfin" `#101010`. The theme is that of whoever used the device last.
- **Files:** `shell/start.html` (put in `jellyfinmod.html` by `scripts/jellyfinmod-build/startPage.js`), `utils/startPage.ts` (its end, after 15 s at the latest). The stock document keeps Jellyfin's own logo.

The logo is traced from the plugin's `Assets/logo.png`; the LG app's own launch picture is not ours.
