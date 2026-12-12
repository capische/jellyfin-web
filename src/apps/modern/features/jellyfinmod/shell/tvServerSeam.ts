/**
 * The seam between upstream's `Dashboard.selectServer` and the LG TV app's server list
 * (`tvServerHandoff.ts`, `tvServerList.ts`). It imports nothing, so upstream code can reach it
 * without loading the mod. Only the mod entry sets `open`; in the stock entry it stays empty and
 * Select Server behaves as upstream.
 */
export const tvServerList: { open?: (mode?: unknown) => boolean } = {};
