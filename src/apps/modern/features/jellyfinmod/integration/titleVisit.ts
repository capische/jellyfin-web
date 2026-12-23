import { ServerConnections } from 'lib/jellyfin-apiclient';

import { compactId } from './titleOpening';

/**
 * A press on a title's page that waits for a read (a version's, a covered episode's) runs only if the viewer is still there: asked
 * when the read answers, false once that page has been left, even if it is open again, or another user has signed in.
 */
export const titleVisit = (id: string | null | undefined, serverId: string | null | undefined) => {
    const user = () => (serverId ? ServerConnections.getApiClient(serverId)?.getCurrentUserId() : undefined);
    const userId = user();
    let here = true;
    const stop = () => {
        window.removeEventListener('popstate', look);
        window.removeEventListener('hashchange', look);
        document.removeEventListener('viewbeforeshow', look);
    };
    const look = () => {
        if (compactId(new URLSearchParams(window.location.hash.split('?')[1]).get('id')) === compactId(id)) return;
        here = false;
        stop();
    };
    // A page opened by the app's router changes the address with no event of the window's; its view says so.
    window.addEventListener('popstate', look);
    window.addEventListener('hashchange', look);
    document.addEventListener('viewbeforeshow', look);
    return () => {
        look();
        stop();
        return here && user() === userId;
    };
};
