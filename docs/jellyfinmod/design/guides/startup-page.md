# Startup page

**Status:** design B, the still logo with a line (ip.63, user on 2026-12-29: the turning arrow "is overkill"). It was built first (ip.35), replaced by A, the turning arrow, on 2026-12-27, and is back; built, not accepted. Mockup: workspace `reviews/startup`.

The approved JellyfinMod logo, still, with a thin line moving below it. It is part of the page itself, so it is the first thing painted, and it stays until the first page is there: Home drawn whole, or another page that has finished loading. No fade: it goes in the frame Home comes.

- **Base:** B = 18 px; TV and windows from 1600 px 24.2 px; phones 17.4 px.
- **Mark:** Bφ⁵ square (phone Bφ⁴). **Word:** mark × φ wide, Bφ¹ under the mark. **Line:** as wide as the word, Bφ⁻³ high, Bφ² under it.
- **Moving part:** 38.2 % of the line, end to end in 1.618 s and back, on `transform` only, so it runs while scripts hold the page. Still with reduced motion.
- **Colours:** blue `#06acf5` and purple `#ac4bee`, the logo's own. Dark: ground `#101010`, "Jellyfin" white. Light: ground `#f2f2f2`, "Jellyfin" `#101010`. The theme is that of whoever used the device last.
- **Files:** `shell/start.html` (put in `jellyfinmod.html` by `scripts/jellyfinmod-build/startPage.js`), `utils/startPage.ts` (its end, after 15 s at the latest). The stock document keeps Jellyfin's own logo.

The logo is traced from the plugin's `Assets/logo.png`; the LG app's own launch picture is not ours.
