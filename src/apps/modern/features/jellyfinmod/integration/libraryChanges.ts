/**
 * What the library's changes put out of date (Codex review of ip.23): an answer asked for before the last one is not kept, since it may
 * name a file that has gone. Told by the server's LibraryChanged (`queryClientEventHandler.tsx`).
 */
let count = 0;
const told = new Set<() => void>();

/** How many there have been: taken when something is asked for, and compared when it answers. */
export const libraryChanges = () => count;
export const onLibraryChange = (run: () => void) => {
    told.add(run);
};
export const libraryChanged = () => {
    count++;
    told.forEach(run => {
        run();
    });
};
