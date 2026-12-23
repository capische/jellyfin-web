import { ServerConnections } from 'lib/jellyfin-apiclient';

import { compactId } from './titleOpening';

/**
 * A press on a title's page that waits for a read (a version's, a covered episode's) runs only if the viewer is still there: asked
 * when the read answers, false once that page has been left, even if it is open again, or another user has signed in.
 */
export const titleVisit = (id: string | null | undefined, serverId: string | null | undefined) => {
    const user = () => (serverId ? ServerConnections.getApiClient(serverId)?.getCurrentUserId() : undefined);
    const userId = user();
    const open = () => compactId(new URLSearchParams(window.location.hash.split('?')[1]).get('id')) === compactId(id);
    // The first frame takes a press before the address is the title's (`titleFirst.tsx`).
    let arrived = open();
    let left = false;
    const stop = () => {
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
    window.addEventListener('popstate', look);
    window.addEventListener('hashchange', look);
    document.addEventListener('viewbeforeshow', look);
    return () => {
        stop();
        return !left && (open() || !arrived) && user() === userId;
    };
};
