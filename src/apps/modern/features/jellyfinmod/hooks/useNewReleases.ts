import { useQuery } from '@tanstack/react-query';
import { isAxiosError } from 'axios';

import globalize from 'lib/globalize';
import { useApi } from 'hooks/useApi';
import type { ItemDto } from 'types/base/models/item-dto';

import { newReleasesKey } from '../utils/homeReads';
import { seriesEpisodePath, seriesSeasonPath } from '../utils/entryLinks';

/** One New Releases card (NEW-RELEASES.md §3): a season out in full, or the latest aired episode not on disk. */
export interface NewReleaseCard {
    seriesId: string;
    /** Every series item of the show the user may use (a show in two libraries has two); an older plugin sends none. */
    seriesIds?: string[];
    itemId: string;
    kind: 'season' | 'episode';
    seasonNumber: number;
    episodeNumber?: number | null;
    /** `YYYY-MM-DD`, the date the label shows. */
    airDate: string;
    /** `YYYY-MM-DD`, the season's latest air date: what orders the cards. */
    sortDate: string;
    seriesName: string;
    title?: string | null;
    episodeCount: number;
    item: ItemDto;
    /**
     * The episode a card opens: the first the user has not watched from `firstSeasonNumber` (else its own season) up to the card's
     * episode, else its own. A season card has one only when it names earlier seasons; an older plugin sends none.
     */
    openItemId?: string | null;
    /** The first season the user has missed, only when below `seasonNumber` (the user, 2026-11-29); an older plugin sends none. */
    firstSeasonNumber?: number | null;
}

/** An episode of a watched show still to air (the Calendar view's faded days). */
export interface UpcomingEpisode {
    seriesId: string;
    seriesName: string;
    seasonNumber: number;
    episodeNumber: number;
    title?: string | null;
    airDate: string;
}

export interface NewReleases {
    total: number;
    items: NewReleaseCard[];
    upcoming?: UpcomingEpisode[];
}

/** How many cards the Home row shows (the user, 2026-11-28: "show let's say 20 shows"). */
export const ROW_CAP = 20;

export const NEW_RELEASES_ROUTE = '/newreleases';

/**
 * The page's three views (the user, 2026-11-28): a Calendar, a List (the default) and Posters. Never remembered. Drawn in this
 * order, Calendar, Posters, List (the user, 2026-11-29), on Home and in the page's switcher; the D-pad follows it.
 */
export type NewReleasesView = 'a' | 'b' | 'c';
export const NEW_RELEASES_VIEWS: { view: NewReleasesView; icon: 'calendar' | 'list' | 'posters'; label: string }[] = [
    { view: 'a', icon: 'calendar', label: 'Calendar' },
    { view: 'c', icon: 'posters', label: 'Posters' },
    { view: 'b', icon: 'list', label: 'List' }
];

export const newReleasesPath = (view?: NewReleasesView) => '#' + NEW_RELEASES_ROUTE + (view && view !== 'b' ? '?view=' + view : '');

/** A Jellyfin id as the server writes it in one place or another (with or without dashes), for comparing. */
export const sameId = (id?: string | null) => (id ?? '').replace(/-/g, '').toLowerCase();

/** Whether a card names earlier missed seasons than its own (`firstSeasonNumber`). */
export const missesEarlier = (card: NewReleaseCard) => typeof card.firstSeasonNumber === 'number' && card.firstSeasonNumber < card.seasonNumber;

/**
 * A card's season line, every season the user has missed (the user, 2026-11-29): a season card `Season 4`, `Season 3, 4` or
 * `Season 3–7`; an episode card `S4:E7 · title`, `S3, S4:E7 · title` or `S2–S4:E7 · title`.
 */
export const seasonsLine = (card: NewReleaseCard) => {
    const first = missesEarlier(card) ? card.firstSeasonNumber! : card.seasonNumber;
    const span = card.seasonNumber - first + 1;
    if (card.kind === 'season') {
        if (span === 1) return `Season ${card.seasonNumber}`;
        return `Season ${first}${span === 2 ? ', ' : '–'}${card.seasonNumber}`;
    }
    let lead = '';
    if (span === 2) lead = `S${first}, `;
    else if (span > 2) lead = `S${first}–`;
    return `${lead}S${card.seasonNumber}:E${card.episodeNumber}${card.title ? ' · ' + card.title : ''}`;
};

/** The show's series ids, normalised for comparison: every copy, or the card's own series when the plugin names none. */
export const seriesIdsOf = (card: NewReleaseCard) => (card.seriesIds?.length ? card.seriesIds : [card.seriesId]).map(sameId);

/**
 * Every card and the upcoming episodes in one read, shared by the Home row, Continue Watching's de-duplication and the page: the
 * row and the page then never disagree, and the server's work is the same either way (it sorts every card to cap them). Keyed under
 * the user's `JellyfinMod` key, which a card's Watched or a finished import invalidates. An older plugin answers 404 and is not asked
 * again: a failed read means no row. A 503 (the server's every build was overtaken by events, a library scan's say) is asked again
 * twice, 1 s and 2 s later (review, 2026-11-29).
 */
export const useNewReleases = (enabled = true) => {
    const { api, user } = useApi();
    return useQuery({
        queryKey: newReleasesKey(api?.basePath, user?.Id),
        queryFn: async ({ signal }) => (await api!.axiosInstance.get<NewReleases>(api!.basePath + '/JellyfinMod/Home/NewReleases', {
            signal, params: { limit: 0, upcoming: true },
            headers: api!.authorizationHeader ? { Authorization: api!.authorizationHeader } : undefined
        })).data,
        enabled: enabled && !!api && !!user?.Id,
        retry: (failures, error) => failures < 2 && isAxiosError(error) && error.response?.status === 503,
        staleTime: 30_000
    });
};

const parts = (date: string) => date.split('-').map(Number);

/** A `YYYY-MM-DD` date as that day, at midnight UTC: what the label prints, never shifted to the viewer's time zone. */
export const dayOf = (date: string) => {
    const [year, month, day] = parts(date);
    return new Date(Date.UTC(year, month - 1, day));
};

/** `24 Dec` in the user's locale, from the date's own parts. */
export const dayMonth = (date: string) =>
    dayOf(date).toLocaleDateString(globalize.getCurrentDateTimeLocale(), { day: 'numeric', month: 'short', timeZone: 'UTC' });

/** `'25` when the date's year is not the viewer's current year, else nothing (the user, 2026-11-28). */
export const yearMark = (date: string) => {
    const [year] = parts(date);
    return year === new Date().getFullYear() ? '' : ` '${String(year).slice(2)}`;
};

/** The card's corner label: `Aired 24 Dec`, `Aired 24 Dec '25`; `Airs 3 Dec` for one still to come. */
export const airedLabel = (date: string, verb: 'Aired' | 'Airs' = 'Aired') => `${verb} ${dayMonth(date)}${yearMark(date)}`;

/** Today's date as `YYYY-MM-DD` in the viewer's own calendar. */
export const todayString = () => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
};

/** Whole days from `date` to today (0 today, 1 yesterday). */
export const daysAgo = (date: string) => Math.round((dayOf(todayString()).getTime() - dayOf(date).getTime()) / 864e5);

/**
 * Where a card opens: its series page with the first episode not watched of the seasons it names selected (`openItemId`, else
 * itself), a season that names only itself its series page on that season (as on Home).
 */
export const cardPath = (card: NewReleaseCard, serverId?: string | null) => (card.kind === 'season' && !card.openItemId ?
    seriesSeasonPath({ SeriesId: card.item.SeriesId ?? card.seriesId, IndexNumber: card.seasonNumber }, serverId) :
    seriesEpisodePath({ SeriesId: card.item.SeriesId ?? card.seriesId, Id: card.openItemId ?? card.item.Id }, serverId));

/** A List row's 16:9 still: an episode's own, else the series' backdrop. */
export const stillOf = (basePath: string, card: NewReleaseCard) => {
    const item = card.item;
    if (card.kind === 'episode' && item.Id && item.ImageTags?.Primary) {
        return `${basePath}/Items/${item.Id}/Images/Primary?fillWidth=640&quality=90&tag=${encodeURIComponent(item.ImageTags.Primary)}`;
    }
    if (item.ParentBackdropItemId && item.ParentBackdropImageTags?.[0]) {
        return `${basePath}/Items/${item.ParentBackdropItemId}/Images/Backdrop?fillWidth=640&quality=90&tag=${encodeURIComponent(item.ParentBackdropImageTags[0])}`;
    }
    return `${basePath}/Items/${encodeURIComponent(card.seriesId)}/Images/Backdrop?fillWidth=640&quality=90`;
};
