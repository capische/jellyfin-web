import { ServerConnections } from 'lib/jellyfin-apiclient';

import { compactId } from './titleOpening';

const MOVED = 'ds-title-moved';
/** An episode's page became another episode's in place (`followEpisode.ts`): a press still waiting there is on that page's visit yet. */
export const visitMoved = (from: string | null, to: string | null) =>
    window.dispatchEvent(new CustomEvent(MOVED, { detail: { from: compactId(from), to: compactId(to) } }));

/**
 * A press on a title's page that waits for a read (a version's, a covered episode's) runs only if the viewer is still there: asked
 * when the read answers, false once that page has been left, even if it is open again, or another user has signed in. `pressed` goes with
 * a page left before its address came.
 */
export const titleVisit = (id: string | null | undefined, serverId: string | null | undefined, pressed?: Element) => {
    const user = () => (serverId ? ServerConnections.getApiClient(serverId)?.getCurrentUserId() : undefined);
    const userId = user();
    let own = compactId(id);
    const open = () => compactId(new URLSearchParams(window.location.hash.split('?')[1]).get('id')) === own;
    // The first frame takes a press before the address is the title's (`titleFirst.tsx`).
    let arrived = open();
    let left = false;
    const follow = (event: Event) => {
        const { from, to } = (event as CustomEvent<{ from: string; to: string }>).detail;
        if (own === from) own = to;
    };
    const stop = () => {
        window.removeEventListener(MOVED, follow);
        window.removeEventListener('popstate', look);
        window.removeEventListener('hashchange', look);
        document.removeEventListener('viewbeforeshow', look);
    };
    const look = () => {
        arrived = open();
        left = !arrived;
        if (left) stop();
    };
    // A page opened by the app's router changes the address with no event of the window's; its view says so.
    window.addEventListener(MOVED, follow);
    window.addEventListener('popstate', look);
    window.addEventListener('hashchange', look);
    document.addEventListener('viewbeforeshow', look);
    return () => {
        stop();
        return !left && (open() || (!arrived && pressed?.isConnected !== false)) && user() === userId;
    };
};
