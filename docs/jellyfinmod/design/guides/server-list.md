# Server list (LG TV app)

**Status:** approved by the user 2026-12-12 ("approve, implement and deploy to prod and add staging to the list"; launch-first approved 2026-12-12), with the
proposal's defaults: the list opens at a real start of the app only (not on resume), and Add Server uses the two stock prompts.
Built, not accepted: the C1 check is the acceptance step. Design: workspace `reviews/tv-server-picker/` (proposal, mockup,
options and the hand-off emulation). The production branch carries the same list in the stock look
(`components/tvServerList/tvServerList.ts`, `scripts/tvServerHandoff.ts`).

Code: `shell/tvServerHandoff.ts` (first import of `src/jellyfinmod.jsx`: restores the app's shell after a switch, opens the
list at a start), `shell/tvServerList.ts` (the list), `shell/tvServerSeam.ts` (the seam upstream's `Dashboard.selectServer`
calls), `design/serverList.scss`; the sheet's options `centered`, `focusId`, `className` and the items' `keepCase` and
`className` in `design/ActionSheet.tsx` (`DesignSheetOptions`); a dialog button's `focus` and the dialog's `narrow` in `design/Dialogs.tsx`; the `dns`,
`tv` and `plus` paths in `design/menuIcons.ts`.

## When it shows

- Only inside the LG TV app (the app's shell is present and names itself *Jellyfin for WebOS*). Browsers, phones and other
  clients keep upstream's Select Server.
- At a real start of the app, when two or more servers are known: the list is the first thing seen. The page stays under a
  dark cover (#101010, the remote inert) while it loads and while the list is open; the cover goes when the list closes
  (user, 2026-12-12: "It needs to show server selection first"). A fresh install (no list saved yet) is covered too and
  uncovers at once when the seeds in `config.json` (the bundle's own) and this server make fewer than two, or, when
  `config.json` does not answer within 3 s, uncovers and goes on without the list for that start. The cover never outlasts 15 s once
  the list begins to open, 60 s in all, or 3 s after the page loaded outside the TV app; a list that would come later stays
  shut. Not after a switch, nor on a reload after one. Focus on the server picked last; the check on the server you are on.
- Always from Select Server (user menu), Change Server (sign-in page) and Sign Out, also with one server known; focus on this
  server. After Sign Out the sign-in page is underneath and the line *Signed out of <name>.* sits under the caption.

## Anatomy

- The paper menu of [menus.md](menus.md), **centred over a 61.8 % black scrim** (the backdrop), the same place every time:
  the list can open with no opener. This departs from menus.md's anchored, undimmed menu (approved with the design).
- Caption *Select Server* (`.cap0`). One row per server: the `dns` icon, the label (as typed, no Title Case, primary ink and
  the .618em check on this server, menus.md *Current*), the address under it (`· this server` on this one) at .854em, and the
  sign-in line at the right (*Signed in as oleksii*, *Not signed in*, or nothing while not known). Then a divider,
  **Add Server** (`plus`) and **Edit Servers** (`edit`).
- *Edit Servers*: *Rename <name>* for each server, *Remove <name>* (error ink) for a server that is neither this one nor the
  one the app starts on, a divider, *Change Startup Server* with the line *Opens the TV app's own address form* (`tv`).
- Prompts and dialogs are the mod's paper dialog (`showDesignPrompt`, `showDesignDialog`), full screen on the TV with the
  prompt's narrow column (the dialogs pass `narrow`), at the top of the screen as every mod prompt (the mockup centred it
  vertically), main button last at the right:
  *<name> Is Not Answering* focuses **Stay on <name>** (with `focus`), *Remove <name>?* focuses **Cancel**.
- Where no mod page is up (`hasDesignPage()` false), upstream's sheet draws the same items (check icon on this server).

## Values (golden scale, `_golden.scss`)

B = 24.2 px on the TV, 18 px on a computer. Menu Bφ⁷ wide, padding Bφ⁻², corners Bφ⁰; a server row Bφ³ high, other rows Bφ²;
row corners Bφ⁻¹, side padding Bφ⁰, icon to label Bφ⁻¹; divider inset Bφ⁻¹ with Bφ⁻² above and below; aside gap Bφ⁰; TV
focus ring .236em (menus.md); scrim φ⁻¹ black. Exceptions kept from menus.md: the 1.4em icon, the .72em caption, the .854em
second line, aside and note, the 1 px divider, the 20em TV height cap.

## Copy

*Select Server*, *Add Server*, *Edit Servers*, *Signed out of <name>.*; prompts *Add Server* (Address, "The server's address and
port, for example <this host>:8096.", **Next**; Name, "Shown in the server list. The server calls itself <own name>.",
**Add**) and *Rename Server* (**Save**); *The Server Is Not Answering* (**Edit Address**, Cancel); *<name> Is Not Answering*
("<address> did not answer within 3 seconds. You are still on <name>.", **Stay on <name>**, Try Again); *Remove <name>?* ("It
is taken off this list. Its sign-in stays on the TV, so adding it again finds it signed in.", Cancel, **Remove**).

## Behaviour and storage

- A pick of another server checks `System/Info/Public` for 3 s (the spinner; Back cancels), then puts the app's shell
  (`AppInfo`, `DeviceInfo`), the list and the origin it left in `window.name` and replaces the page with that server's `/web/`.
  The arriving page clears `window.name`, rebuilds `NativeShell` first, then keeps the shell in `sessionStorage` for a reload
  and keeps the newer list (full or broken storage costs only the list, never the shell). No token or password is ever in
  `window.name`; each server keeps its own sign-in.
- The list is in each server's own `localStorage` (`tvServerList`), seeded once, while empty, from `tvServers` in
  `config.json`, which the build writes from `JELLYFIN_WEB_TV_SERVERS` (deploy-time, never in the source). Its change time
  moves only on an edit (add, rename, remove), never on a pick; a seed has 0, so an edit always wins over it. When the arriving
  copy is older, the arriving page keeps its own and takes from the arriving one only the last pick, the server the app
  started on and the sign-in seen on the server it left.
- The TV app's stored server is never written; *Change Startup Server* opens the app's own form.
