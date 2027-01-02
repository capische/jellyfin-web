import { clearBackdrop } from 'components/backdrop/backdrop';
import loading from 'components/loading/loading';
import { ServerConnections } from 'lib/jellyfin-apiclient';
import libraryMenu from 'scripts/libraryMenu';
import { queryClient } from 'utils/query/queryClient';
import { renderComponent } from 'utils/reactUtils';

import { discoverTitleQuery } from '../api/modApi';
import TmdbDetails from '../components/TmdbDetails';
import { preconnectTmdbImages } from '../utils/entryLinks';
import { createFocusOwnership } from '../utils/focusOwnership';

/**
 * The page of a TMDB title that is not in the library (TM2, D196): `#/details?tmdbType=movie|series&tmdbId=N[&season=S[&episode=E]]`,
 * drawn on upstream's detail template from `GET /JellyfinMod/Discover/Title`. Nothing here has a Jellyfin item, so upstream's
 * controller never runs for it.
 */
export default function initializeTmdbDetails(view, params) {
    const mount = document.createElement('div');
    mount.className = 'jfmod-entryDetailsRoot';
    view.appendChild(mount);
    view.classList.add('jfmod-dsBrowse', 'jfmod-dsPage');
    let unmount;
    let renderMount;
    let generation = 0;
    let focusOwnership;
    let stopReading;

    const hide = () => {
        generation++;
        focusOwnership?.release();
        focusOwnership = undefined;
        stopReading?.();
        stopReading = undefined;
        unmount?.();
        unmount = undefined;
        renderMount?.remove();
        renderMount = undefined;
        mount.textContent = '';
        libraryMenu.setTransparentMenu(false);
        clearBackdrop();
        const backdrop = view.querySelector('#itemBackdrop');
        if (backdrop) backdrop.style.backgroundImage = '';
        loading.hide();
    };
    const show = async () => {
        hide();
        preconnectTmdbImages();
        focusOwnership = createFocusOwnership();
        const ownership = focusOwnership;
        const currentGeneration = generation;
        await new Promise(resolve => setTimeout(resolve, 0));
        if (currentGeneration !== generation) return;
        const client = params.serverId ? ServerConnections.getApiClient(params.serverId) : ServerConnections.currentApiClient();
        const api = client && ServerConnections.getApi(client.serverId());
        const mediaType = params.tmdbType === 'series' ? 'series' : 'movie';
        const tmdbId = Number(params.tmdbId);
        const season = params.season !== undefined && mediaType === 'series' ? Number(params.season) : undefined;
        const episode = season !== undefined && params.episode !== undefined ? Number(params.episode) : undefined;
        if (!api || !Number.isInteger(tmdbId) || tmdbId <= 0 || (season !== undefined && !(Number.isInteger(season) && season >= 0))) {
            mount.textContent = 'This title cannot be opened.';
            return;
        }
        const reading = discoverTitleQuery(api, client.getCurrentUserId(), mediaType, tmdbId, season);
        // A page left before its title came no longer waits for it.
        stopReading = () => {
            queryClient.cancelQueries({ queryKey: reading.queryKey, exact: true, type: 'inactive' }).catch(() => undefined);
        };
        loading.show();
        try {
            const [data, user] = await Promise.all([
                queryClient.query(reading),
                client.getCurrentUser()
            ]);
            if (currentGeneration !== generation) return;
            stopReading = undefined;
            if (!data) throw new Error('The title was not read');
            libraryMenu.setTitle('');
            renderMount = document.createElement('div');
            mount.appendChild(renderMount);
            unmount = renderComponent(TmdbDetails, { api, data, view, serverId: client.serverId(), userId: client.getCurrentUserId(),
                isAdmin: !!user.Policy?.IsAdministrator, season, episode, focusOwnership: ownership }, renderMount);
        } catch {
            if (currentGeneration !== generation) return;
            mount.textContent = 'This title could not be read from TMDB. Try again, or return to the search.';
        } finally {
            if (currentGeneration === generation) loading.hide();
        }
    };
    const destroy = () => {
        hide();
        view.removeEventListener('viewshow', show);
        view.removeEventListener('viewbeforehide', hide);
        view.removeEventListener('viewdestroy', destroy);
        mount.remove();
        view.classList.remove('jfmod-dsBrowse', 'jfmod-dsPage');
    };
    view.addEventListener('viewshow', show);
    view.addEventListener('viewbeforehide', hide);
    view.addEventListener('viewdestroy', destroy);
}
