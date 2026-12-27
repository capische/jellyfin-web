/* eslint-disable compat/compat, sonarjs/cognitive-complexity -- a Node test boundary, not shipped code */
// Phase 13 stand-in for api.trakt.tv: a Trakt account with a real watch history, for the stock Trakt plugin (v33) in a local
// environment started with JFMOD_TRAKT=1 (envs/compose.trakt.yaml). It terminates TLS itself with the environment's
// api.trakt.tv certificate (TRAKT_TLS_DIR, made by envs/bin/up.sh), so the plugin's hard-coded https://api.trakt.tv is used
// unchanged and the real Trakt is never reached. It serves what the plugin's device authorization, scrobbling and export
// ("Export library to trakt.tv", SyncLibraryTask) call at tag v33:
//
//   POST /oauth/device/code, /oauth/device/token, /oauth/token (refresh), /oauth/revoke
//   GET  /users/settings (the account's username and avatar, which JellyfinMod reads for Settings › Trakt, D49)
//   GET  /sync/watched/shows[?extended=progress], /sync/watched/episodes, /sync/watched/movies, /sync/collection/*,
//        /sync/playback/*, /sync/last_activities (paged with X-Pagination-* headers at the page size set by control; the
//        last activities move whenever the history changes, so the plugin's import, SyncFromTraktTask, reads it again)
//   POST /sync/history (adds one play per episode at its watched_at), /sync/history/remove (recorded, removes nothing
//        unless asked), /sync/collection[/remove], /scrobble/start|pause|stop (a stop at 80 % or more adds a play now)
//
// Every call must carry the plugin's trakt-api-key and trakt-api-version 2; user calls the access token issued here
// (never logged). The account's history is plays of the fixture show (matched by its TVDB or TMDB id) plus, for the
// paging check, filler shows.
//
//   TRAKT_TLS_DIR=<env>/trakt-standin TRAKT_PORT=<env port + 30000> TRAKT_CONTROL_PORT=<loopback port> node trakt-export.mjs
//
// Phase 14 (JellyfinMod's own Trakt client, T0): the JellyfinMod test app is accepted beside the stock plugin's id: its client
// id (TRAKT_CLIENT_ID, default jellyfinmod-test-client-id) in every header, and its secret (TRAKT_CLIENT_SECRET, default
// jellyfinmod-test-client-secret) on every token call; both are test values of this stand-in, not a real Trakt app. Each
// approved device code signs in its own account (the username given on approval), so two Jellyfin users link two accounts;
// a refresh rotates the refresh token and rejects the old one; movies are served in watched, playback and collection;
// scrobbles are recorded per item; history and collection removals are applied; mode.locked answers 423 to every user call.
//
// Control (loopback only): GET /state (plays, counters, request log without credentials); POST /approve [{userCode, username}];
// POST /expire {access?, refresh?} (token suffixes: that access token answers 401, that refresh token is refused);
// POST /code {userCode?, outcome: approve|deny|use|expire|slow_down, username?} (the device-code outcomes 200, 418, 409, 410
// and 429 on the next poll of that code; without userCode the newest code); POST /movies {movies:[{title,year,ids,watched_at}]},
// POST /playback {items:[...]}, POST /collection {movies:[...], shows:[...]} to seed; POST /mode
// {down, rejectRefresh, tokenSeconds, pageSize, failGets:{status,count}, failHistory:{status,count}, slowGets:ms, username, avatar:bool,
// unknown:[{season,number}] (episodes Trakt answers as not found, in a history write and a scrobble)};
// GET /avatar.svg (the account's avatar, for the browser); POST /plays {plays:[{season,number,watched_at}]}
// to seed; POST /forget {season,number}; POST /filler {shows:n}; POST /reset (history and log, keeps the token).
import { createServer as createHttpServer } from 'node:http';
import { createServer as createHttpsServer } from 'node:https';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes, timingSafeEqual } from 'node:crypto';

const port = Number(process.env.TRAKT_PORT ?? 42096);
const controlPort = Number(process.env.TRAKT_CONTROL_PORT ?? 42097);
const tlsDir = process.env.TRAKT_TLS_DIR;
// The stock plugin's public client id (Trakt/Api/TraktURIs.cs): an application identifier it sends in every request
// header, published in its source; not a user credential. Its secret is checked only when TRAKT_STOCK_CLIENT_SECRET is given
// (Phase 14, D298: the borrowed sign-ins renew with it); Phase 13's runner, which sets none, keeps working.
const STOCK_ID = 'bfdd2e032c30c35b368f97ef4ec81587b899bcb028b91a1d4ba5589a4b6a7267';
const STOCK_SECRET = process.env.TRAKT_STOCK_CLIENT_SECRET || '';
// JellyfinMod's test app (Phase 14): test values the runner builds into the plugin under test; never a real Trakt app.
const TEST_ID = process.env.TRAKT_CLIENT_ID || 'jellyfinmod-test-client-id';
const TEST_SECRET = process.env.TRAKT_CLIENT_SECRET || 'jellyfinmod-test-client-secret';
const knownClient = id => id === STOCK_ID || id === TEST_ID;
// A token call (device token, refresh, revoke) must carry its app's secret (the stock plugin's only when one is configured).
const secretOk = body => (body?.client_id === STOCK_ID && (!STOCK_SECRET || same(body?.client_secret, STOCK_SECRET)))
    || (body?.client_id === TEST_ID && same(body?.client_secret, TEST_SECRET));

const P13_SHOW = { title: 'JellyfinMod P13 Show', year: 2026, ids: { trakt: 9913001, slug: 'jellyfinmod-p13-show', tvdb: '990113', imdb: null, tmdb: null, tvrage: null } };
// The account's one show (its watch history). Phase 14 names another with POST /mode {show: {title, year, ids}} (a library's own
// show, such as an environment's Peep Show); /reset brings back Phase 13's fixture show.
let SHOW = P13_SHOW;

// Device codes by device code: { userCode, outcome: pending|approved|used|denied|expired, slowDown, username, issuedAt }.
// accounts: access token -> username; refreshTokens: refresh token -> username (one live refresh token per sign-in).
const state = {
    codes: new Map(), lastCode: null, accessToken: null, tokens: new Map(), refreshTokens: new Map(), revoked: 0,
    mode: { down: false, rejectRefresh: false, tokenSeconds: 7776000, pageSize: 1000, failGets: null, failHistory: null, slowGets: 0, username: 'p13-standin', avatar: true, unknown: [], locked: false, open: false },
    plays: [], removals: [], collectionPosts: 0, filler: 0, nextId: 1, requests: [], counters: {},
    movies: [], playback: [], collection: { movies: [], shows: [] }, scrobbles: []
};
// Every token ever issued, for POST /contains (a revoked or rotated token must not leak either).
const issued = new Set();
const newestCode = () => (state.lastCode ? state.codes.get(state.lastCode) : null);
const codeByUserCode = userCode => [...state.codes.values()].find(code => code.userCode === userCode) ?? null;
const same = (a, b) => typeof a === 'string' && typeof b === 'string' && a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
const log = entry => {
    state.requests.push({ at: new Date().toISOString(), ...entry });
    if (state.requests.length > 1000) state.requests.shift();
    state.counters[entry.route] = (state.counters[entry.route] ?? 0) + 1;
    console.log(new Date().toISOString(), entry.method, entry.route + (entry.query ?? ''), entry.status);
};
const send = (response, status, body, headers = {}) => {
    response.writeHead(status, { 'Content-Type': 'application/json', ...headers });
    response.end(body === undefined ? '' : JSON.stringify(body));
};
const readJson = request => new Promise(resolve => {
    const chunks = [];
    request.on('data', chunk => chunks.push(chunk));
    request.on('end', () => {
        try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')); } catch { resolve(null); }
    });
});
const syncResponse = (added = 0) => ({
    added: { movies: 0, episodes: added }, deleted: { movies: 0, episodes: 0 }, updated: { movies: 0, episodes: 0 },
    existing: { movies: 0, episodes: 0 }, not_found: { movies: [], shows: [], episodes: [], seasons: [], people: [] }
});
const minute = iso => new Date(Math.floor(new Date(iso).getTime() / 60000) * 60000).toISOString();
// mode.open (a person trying it by hand on an environment's own library): every show is the account's show, and every movie
// sent is known, so plays and scrobbles of any title land; the checks leave it off.
const isShow = ids => !!ids && (state.mode.open || ['tvdb', 'tmdb', 'imdb'].some(key => ids[key] != null && SHOW.ids[key] != null && String(ids[key]) === String(SHOW.ids[key]))
    || ids.trakt === SHOW.ids.trakt || ids.slug === SHOW.ids.slug);
// When the account's watch history last changed, as Trakt's /sync/last_activities reports it.
let activityAt = new Date().toISOString();
const touched = () => { activityAt = new Date().toISOString(); };
let moviesAt = '2026-01-01T00:00:00.000Z';
let pausedAt = '2026-01-01T00:00:00.000Z';
let collectedAt = '2026-01-01T00:00:00.000Z';
// Two id sets name the same title when any id they both carry agrees (trakt, slug, imdb, tmdb, tvdb).
const sameMovie = (a, b) => !!a && !!b && ['trakt', 'slug', 'imdb', 'tmdb', 'tvdb'].some(key => a[key] != null && b[key] != null && String(a[key]) === String(b[key]));
// The seeded movies with at least one play, as Trakt's /sync/watched/movies lists them.
const watchedMovies = () => state.movies.filter(movie => movie.plays.length).map(movie => {
    const last = [...movie.plays].sort().at(-1);
    return { plays: movie.plays.length, last_watched_at: last, last_updated_at: last, movie: { title: movie.title, year: movie.year, ids: movie.ids } };
});
const addPlay = (season, number, watchedAt, source) => {
    touched();
    // Trakt keeps a watch to the minute (observed 2026-10-07).
    state.plays.push({ id: state.nextId++, season, number, watched_at: minute(watchedAt ?? new Date().toISOString()), source });
};

// The fixture show's watched seasons plus filler shows (each one watched episode) for the paging check.
const fillerShow = index => ({
    plays: 1, last_watched_at: '2026-01-01T00:00:00.000Z', last_updated_at: '2026-01-01T00:00:00.000Z', reset_at: null,
    show: { title: `Filler ${index}`, year: 2000, ids: { trakt: 8000000 + index, slug: `filler-${index}`, tvdb: String(8000000 + index), imdb: null, tmdb: null, tvrage: null } },
    seasons: [{ number: 1, episodes: [{ number: 1, plays: 1, last_watched_at: '2026-01-01T00:00:00.000Z', last_updated_at: '2026-01-01T00:00:00.000Z' }] }]
});
const watchedShows = () => {
    const shows = [];
    for (let index = 0; index < state.filler; index++) shows.push(fillerShow(index));
    if (state.plays.length) {
        const seasons = new Map();
        for (const play of state.plays) {
            const season = seasons.get(play.season) ?? new Map();
            const episode = season.get(play.number) ?? { number: play.number, plays: 0, last_watched_at: play.watched_at, last_updated_at: play.watched_at };
            episode.plays++;
            if (play.watched_at > episode.last_watched_at) episode.last_watched_at = play.watched_at;
            season.set(play.number, episode);
            seasons.set(play.season, season);
        }
        const last = state.plays.map(play => play.watched_at).sort().at(-1);
        shows.push({
            plays: state.plays.length, last_watched_at: last, last_updated_at: last, reset_at: null, show: SHOW,
            seasons: [...seasons].sort((a, b) => a[0] - b[0]).map(([number, episodes]) => ({ number, episodes: [...episodes.values()].sort((a, b) => a.number - b.number) }))
        });
    }
    return shows;
};
const watchedEpisodes = () => watchedShows().flatMap(show => show.seasons.flatMap(season => season.episodes.map(episode => ({
    plays: episode.plays, last_watched_at: episode.last_watched_at, last_updated_at: episode.last_updated_at,
    episode: { season: season.number, number: episode.number, title: null, ids: { trakt: null, tvdb: null, imdb: null, tmdb: null, tvrage: null } },
    show: show.show
}))));
const paged = (url, items) => {
    const limit = Math.max(1, Math.min(Number(url.searchParams.get('limit') ?? 1000), state.mode.pageSize));
    const page = Math.max(1, Number(url.searchParams.get('page') ?? 1));
    const count = Math.max(1, Math.ceil(items.length / limit));
    return {
        body: items.slice((page - 1) * limit, page * limit),
        headers: { 'X-Pagination-Page': String(page), 'X-Pagination-Limit': String(limit), 'X-Pagination-Page-Count': String(count), 'X-Pagination-Item-Count': String(items.length) }
    };
};

// One posted show's episodes into (or out of) the collection's row of that show.
const collectEpisodes = (list, index, item, removing, response2) => {
    if (removing) {
        if (index < 0) return;
        const row = list[index];
        for (const season of item.seasons) {
            const held = row.seasons?.find(have => have.number === season.number);
            if (!held) continue;
            const gone = new Set((season.episodes ?? []).map(episode => episode.number));
            response2.deleted.episodes += held.episodes.filter(episode => gone.has(episode.number)).length;
            held.episodes = held.episodes.filter(episode => !gone.has(episode.number));
        }
        row.seasons = (row.seasons ?? []).filter(season => season.episodes.length > 0);
        if (row.seasons.length === 0) list.splice(index, 1);
        return;
    }
    const { title, year, ids } = item;
    const row = index >= 0 ? list[index] : { show: { title, year, ids }, seasons: [] };
    if (index < 0) list.push(row);
    row.seasons ??= [];
    for (const season of item.seasons) {
        let held = row.seasons.find(have => have.number === season.number);
        if (!held) {
            held = { number: season.number, episodes: [] };
            row.seasons.push(held);
        }
        for (const episode of season.episodes ?? []) {
            const { number, collected_at: at, ...metadata } = episode;
            const stored = { number, collected_at: at ?? new Date().toISOString(), metadata };
            const have = held.episodes.findIndex(entry => entry.number === number);
            if (have >= 0) held.episodes[have] = stored;
            else held.episodes.push(stored);
            response2.added.episodes++;
        }
    }
    row.last_collected_at = new Date().toISOString();
};

const handler = async (request, response) => {
    const url = new URL(request.url, 'https://api.trakt.tv');
    const route = url.pathname;
    const entry = { method: request.method, route, query: url.search || undefined };
    const reply = (status, body, headers) => {
        entry.status = status;
        log(entry);
        send(response, status, body, headers);
    };
    entry.apiHeaders = request.headers['trakt-api-version'] === '2' && knownClient(request.headers['trakt-api-key']);
    entry.client = request.headers['trakt-api-key'] === TEST_ID ? 'jellyfinmod' : 'stock';
    if (!entry.apiHeaders) return reply(403, { error: 'missing trakt-api-key or trakt-api-version' });
    const tokenReply = username => {
        state.accessToken = randomBytes(32).toString('hex');
        // As on Trakt, a new authorization does not end the tokens issued before it: they stay valid until they expire.
        state.tokens.set(state.accessToken, username);
        issued.add(state.accessToken);
        // Trakt rotates the refresh token on every token answer; the one used before stops working.
        const refreshToken = randomBytes(32).toString('hex');
        state.refreshTokens.set(refreshToken, username);
        issued.add(refreshToken);
        return { access_token: state.accessToken, token_type: 'bearer', expires_in: state.mode.tokenSeconds, refresh_token: refreshToken, scope: 'public', created_at: Math.floor(Date.now() / 1000) };
    };

    if (request.method === 'POST' && route === '/oauth/device/code') {
        const body = await readJson(request);
        if (!knownClient(body?.client_id)) return reply(401, { error: 'invalid_client' });
        const deviceCode = randomBytes(20).toString('hex');
        const userCode = 'JFMP' + randomBytes(2).toString('hex').toUpperCase();
        state.codes.set(deviceCode, { userCode, outcome: 'pending', slowDown: 0, username: state.mode.username, issuedAt: Date.now() });
        state.lastCode = deviceCode;
        return reply(200, { device_code: deviceCode, user_code: userCode, verification_url: 'https://trakt.tv/activate', expires_in: 600, interval: 1 });
    }
    if (request.method === 'POST' && route === '/oauth/device/token') {
        const body = await readJson(request);
        const code = typeof body?.code === 'string' ? state.codes.get(body.code) : null;
        if (!code || !knownClient(body?.client_id)) return reply(404, { error: 'invalid_device_code' });
        if (!secretOk(body)) return reply(401, { error: 'invalid_client' });
        if (code.slowDown > 0) {
            code.slowDown--;
            return reply(429, { error: 'slow_down' });
        }
        switch (code.outcome) {
            case 'pending': return reply(400, { error: 'authorization_pending' });
            case 'used': return reply(409, { error: 'already_used' });
            case 'denied': return reply(418, { error: 'access_denied' });
            case 'expired': return reply(410, { error: 'expired_token' });
            default:
                code.outcome = 'used';
                entry.username = code.username;
                return reply(200, tokenReply(code.username));
        }
    }
    if (request.method === 'POST' && route === '/oauth/token') {
        const body = await readJson(request);
        if (!secretOk(body)) return reply(401, { error: 'invalid_client' });
        const username = typeof body?.refresh_token === 'string' ? [...state.refreshTokens].find(([issued]) => same(body.refresh_token, issued))?.[1] : undefined;
        if (state.mode.rejectRefresh || username === undefined) return reply(401, { error: 'invalid_grant' });
        state.refreshTokens.delete(body.refresh_token);
        return reply(200, tokenReply(username));
    }
    if (request.method === 'POST' && route === '/oauth/revoke') {
        const body = await readJson(request);
        if (!secretOk(body)) return reply(401, { error: 'invalid_client' });
        // The access token stops working; its sign-in's refresh tokens go with it.
        const issued = typeof body?.token === 'string' ? [...state.tokens.keys()].find(token => same(body.token, token)) : undefined;
        if (issued) {
            const username = state.tokens.get(issued);
            state.tokens.delete(issued);
            for (const [refresh, owner] of state.refreshTokens) if (owner === username) state.refreshTokens.delete(refresh);
            state.revoked++;
        }
        entry.revoked = !!issued;
        return reply(200, {});
    }

    const bearer = (request.headers.authorization ?? '').replace(/^Bearer /, '');
    const account = [...state.tokens].find(([issued]) => same(bearer, issued))?.[1];
    entry.authorized = account !== undefined;
    if (!entry.authorized) return reply(401, { error: 'invalid_token' });
    entry.username = account;
    // A locked Trakt account (Trakt's 423): every user call is refused until it is unlocked on trakt.tv.
    if (state.mode.locked) return reply(423, { error: 'locked' });

    if (request.method === 'GET') {
        // A slow Trakt: every read waits, so a run lasts long enough to change the plugin's links while it goes.
        if (state.mode.slowGets > 0) await new Promise(resolve => setTimeout(resolve, state.mode.slowGets));
        const fail = state.mode.failGets;
        if (fail && fail.count > 0) {
            fail.count--;
            return reply(fail.status, { error: 'injected' }, fail.status === 429 ? { 'Retry-After': '1' } : {});
        }
        if (route === '/users/settings') {
            // The avatar is served by the control port on this Mac, which the browser reaches (the real Trakt's comes from its CDN).
            const avatar = state.mode.avatar ? { full: `http://127.0.0.1:${controlPort}/avatar.svg` } : { full: null };
            return reply(200, { user: { username: account, private: false, name: 'P13 Stand-in', vip: false, images: { avatar } }, account: { timezone: 'Australia/Sydney' } });
        }
        let items;
        switch (route) {
            // As the real Trakt since 2026-12: no seasons unless they are asked for.
            case '/sync/watched/shows':
                items = watchedShows();
                if (url.searchParams.get('extended') !== 'progress') items = items.map(({ seasons, ...show }) => show);
                break;
            case '/sync/watched/episodes': items = watchedEpisodes(); break;
            case '/sync/watched/movies': items = watchedMovies(); break;
            case '/sync/collection/movies': items = state.collection.movies; break;
            case '/sync/collection/shows': items = state.collection.shows; break;
            case '/sync/playback/movies': items = state.playback.filter(item => item.type === 'movie'); break;
            case '/sync/playback/episodes': items = state.playback.filter(item => item.type === 'episode'); break;
            case '/sync/last_activities': {
                const quiet = '2026-01-01T00:00:00.000Z';
                return reply(200, { all: activityAt, movies: { watched_at: moviesAt, paused_at: pausedAt, collected_at: collectedAt }, episodes: { watched_at: activityAt, paused_at: pausedAt, collected_at: collectedAt },
                    shows: { hidden_at: quiet } });
            }
            default: return reply(404, { error: 'not found' });
        }
        const { body, headers } = paged(url, items);
        return reply(200, body, headers);
    }
    if (request.method === 'POST') {
        const body = await readJson(request) ?? {};
        if (route === '/sync/history') {
            // What was sent, without credentials: movies by IMDb id, episodes as show title with SxE (a failed check prints it).
            entry.sent = [...(body.movies ?? []).map(movie => `movie ${movie.ids?.imdb ?? movie.title}`),
                ...(body.shows ?? []).flatMap(show => (show.seasons ?? []).flatMap(season => (season.episodes ?? [])
                    .map(episode => `${show.title ?? show.ids?.tvdb} S${season.number}E${episode.number}`))),
                ...(body.episodes ?? []).map(episode => `episode ${JSON.stringify(episode.ids ?? {})}`)];
            // A write Trakt refuses (the reads before it succeed): the plugin logs it and its task still says Completed.
            const fail = state.mode.failHistory;
            if (fail && fail.count > 0) {
                fail.count--;
                return reply(fail.status, { error: 'injected' });
            }
            let added = 0;
            const notFound = syncResponse();
            for (const show of body.shows ?? []) {
                if (!isShow(show.ids)) {
                    notFound.not_found.shows.push(show);
                    continue;
                }
                for (const season of show.seasons ?? []) {
                    for (const episode of season.episodes ?? []) {
                        // An episode Trakt does not know: named back by season and number, as Trakt answers a show's episode.
                        if (state.mode.unknown.some(lost => lost.season === season.number && lost.number === episode.number)) {
                            notFound.not_found.episodes.push({ season: season.number, number: episode.number, ids: {} });
                            continue;
                        }
                        addPlay(season.number, episode.number, episode.watched_at, 'history');
                        added++;
                    }
                }
            }
            // Episodes sent by their own ids are unknown here: the plugin sends them again by show, season and number.
            for (const episode of body.episodes ?? []) notFound.not_found.episodes.push(episode);
            // A movie this account knows (seeded with POST /movies) gets one play at its watched_at; any other is not found.
            let addedMovies = 0;
            for (const movie of body.movies ?? []) {
                if (state.mode.open && !state.movies.some(seeded => sameMovie(seeded.ids, movie.ids))) state.movies.push({ title: movie.title, year: movie.year, ids: movie.ids, plays: [] });
                const known = state.movies.find(seeded => sameMovie(seeded.ids, movie.ids));
                if (!known) {
                    notFound.not_found.movies.push(movie);
                    continue;
                }
                known.plays.push(minute(movie.watched_at ?? new Date().toISOString()));
                moviesAt = new Date().toISOString();
                addedMovies++;
            }
            notFound.added.episodes = added;
            notFound.added.movies = addedMovies;
            entry.added = added + addedMovies;
            return reply(201, notFound);
        }
        if (route === '/sync/history/remove') {
            // Applied: every play of each named episode of the fixture show, and of each named movie, is removed.
            state.removals.push(body);
            const response2 = syncResponse();
            for (const show of body.shows ?? []) {
                if (!isShow(show.ids)) continue;
                for (const season of show.seasons ?? []) {
                    for (const episode of season.episodes ?? []) {
                        const before = state.plays.length;
                        state.plays = state.plays.filter(play => !(play.season === season.number && play.number === episode.number));
                        response2.deleted.episodes += before - state.plays.length;
                    }
                }
            }
            for (const movie of body.movies ?? []) {
                const known = state.movies.find(seeded => sameMovie(seeded.ids, movie.ids));
                if (known) {
                    response2.deleted.movies += known.plays.length;
                    known.plays = [];
                    moviesAt = new Date().toISOString();
                }
            }
            touched();
            return reply(200, response2);
        }
        if (route === '/sync/collection' || route === '/sync/collection/remove') {
            // Applied: movies and shows are added (with any file details sent, kept and served as Trakt's `metadata`, which
            // /sync/collection/* returns) or removed by their ids. What was sent, without credentials: movies by IMDb id, shows by title.
            state.collectionPosts++;
            entry.sent = [...(body.movies ?? []).map(movie => `movie ${movie.ids?.imdb ?? movie.title}`), ...(body.shows ?? []).map(show => `show ${show.title ?? show.ids?.tvdb}`)];
            const removing = route.endsWith('/remove');
            const response2 = syncResponse();
            for (const key of ['movies', 'shows']) {
                for (const item of body[key] ?? []) {
                    const list = state.collection[key];
                    const index = list.findIndex(have => sameMovie(have[key === 'movies' ? 'movie' : 'show']?.ids, item.ids));
                    // A show with seasons: its episodes are collected (or removed) one by one, each with its own details, and
                    // /sync/collection/shows lists them under the show's top-level seasons, as Trakt does.
                    if (key === 'shows' && Array.isArray(item.seasons)) {
                        collectEpisodes(list, index, item, removing, response2);
                        continue;
                    }
                    if (removing) {
                        if (index >= 0) list.splice(index, 1);
                        response2.deleted[key === 'movies' ? 'movies' : 'episodes']++;
                    } else {
                        const { title, year, ids, collected_at: at, ...metadata } = item;
                        const row = { collected_at: at ?? new Date().toISOString(), [key === 'movies' ? 'movie' : 'show']: { title, year, ids }, metadata };
                        if (index >= 0) list[index] = row;
                        else list.push(row);
                        response2.added[key === 'movies' ? 'movies' : 'episodes']++;
                    }
                }
            }
            collectedAt = new Date().toISOString();
            return reply(201, response2);
        }
        if (route.startsWith('/scrobble/')) {
            const action = route.slice('/scrobble/'.length);
            const progress = Number(body.progress ?? 0);
            // An episode Trakt does not know: its scrobble is answered 404, as Trakt does, and adds nothing.
            if (state.mode.unknown.some(lost => lost.season === body.episode?.season && lost.number === body.episode?.number)) return reply(404, { error: 'not found' });
            // Every scrobble is recorded per item (the Phase 14 checks read start, pause and stop with their progress).
            state.scrobbles.push({ at: new Date().toISOString(), action, progress, kind: body.movie ? 'movie' : 'episode', ids: (body.movie ?? body.show)?.ids ?? null,
                season: body.episode?.season ?? null, number: body.episode?.number ?? null, username: account });
            if (state.scrobbles.length > 1000) state.scrobbles.shift();
            if (state.mode.open && body.movie && !state.movies.some(seeded => sameMovie(seeded.ids, body.movie.ids))) state.movies.push({ title: body.movie.title, year: body.movie.year, ids: body.movie.ids, plays: [] });
            const movie = body.movie ? state.movies.find(seeded => sameMovie(seeded.ids, body.movie.ids)) : null;
            const scrobbled = action === 'stop' && progress >= 80 && (!!movie || (isShow(body.show?.ids) && body.episode?.season !== undefined));
            if (scrobbled && movie) {
                movie.plays.push(minute(new Date().toISOString()));
                moviesAt = new Date().toISOString();
            } else if (scrobbled) { addPlay(body.episode.season, body.episode.number, null, 'scrobble'); }
            entry.scrobbled = scrobbled;
            return reply(201, { id: state.nextId, action: scrobbled ? 'scrobble' : action, progress, show: body.show ?? null, episode: body.episode ?? null });
        }
    }
    return reply(404, { error: 'not found' });
};

const api = tlsDir ?
    createHttpsServer({ key: readFileSync(join(tlsDir, 'trakt.key')), cert: readFileSync(join(tlsDir, 'trakt.crt')) }, handler) :
    createHttpServer(handler);
// "Trakt cannot be reached": every connection fails at once. The forwarder in front (BusyBox nc) keeps the client's side
// open when this side only closes, which would make every request hang until HttpClient's timeout; a few bytes that are
// not TLS end the handshake immediately instead, so the client fails as fast as on a lost route or a failed DNS lookup.
api.on('connection', socket => {
    if (state.mode.down) {
        log({ method: 'CONNECT', route: '(down)', status: 0 });
        socket.end('unreachable\r\n');
        setTimeout(() => socket.destroy(), 200);
    }
});

const control = createHttpServer(async (request, response) => {
    const url = new URL(request.url, 'http://control');
    if (request.method === 'GET' && url.pathname === '/avatar.svg') {
        response.writeHead(200, { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'no-store' });
        return response.end(readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'trakt-avatar.svg')));
    }
    if (request.method === 'GET' && url.pathname === '/activate') {
        // A stand-in for trakt.tv/activate, for a person trying the sign-in by hand (Phase 14 first look): the codes waiting,
        // each with Approve and Deny, as the person on trakt.tv would answer. Loopback only, like every control.
        const rows = [...state.codes.values()].reverse().map(code => `<tr><td><code>${code.userCode}</code></td><td>${code.outcome}</td><td>`
            + (code.outcome === 'pending' ? `<button onclick="answer('${code.userCode}','approve')">Approve</button> <button onclick="answer('${code.userCode}','deny')">Deny</button>` : '')
            + '</td></tr>').join('');
        response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
        return response.end(`<!doctype html><meta charset="utf-8"><title>Trakt stand-in: activate</title><body style="font:16px system-ui;margin:2em">`
            + `<h1>Trakt stand-in: trakt.tv/activate</h1><p>Approve signs in as <input id="u" value="${state.mode.username}"> (a test account of this stand-in, never the real Trakt).</p>`
            + `<table cellpadding="6"><tr><th>Code</th><th>State</th><th></th></tr>${rows || '<tr><td colspan="3">No code yet: press Connect Trakt in Jellyfin.</td></tr>'}</table>`
            + `<script>function answer(userCode,outcome){fetch('/code',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({userCode,outcome,username:document.getElementById('u').value})}).then(()=>location.reload())}</script>`);
    }
    if (request.method === 'GET' && url.pathname === '/state') {
        return send(response, 200, {
            deviceCodeIssued: !!state.lastCode, approved: ['approved', 'used'].includes(newestCode()?.outcome), tokenIssued: !!state.accessToken, mode: state.mode,
            plays: state.plays, removals: state.removals.length, collectionPosts: state.collectionPosts, filler: state.filler,
            counters: state.counters, requests: state.requests,
            // Phase 14: the codes' user codes and outcomes, the signed-in accounts (usernames only), live refresh tokens per
            // account (a count), revocations, movies, playback, collection and scrobbles. Never a token or a device code.
            codes: [...state.codes.values()].map(code => ({ userCode: code.userCode, outcome: code.outcome, username: code.username })),
            accounts: [...new Set(state.tokens.values())], liveRefreshTokens: [...state.refreshTokens.values()].reduce((counts, user) => ({ ...counts, [user]: (counts[user] ?? 0) + 1 }), {}),
            show: SHOW, revoked: state.revoked, movies: state.movies, playback: state.playback, collection: state.collection, scrobbles: state.scrobbles
        });
    }
    const body = request.method === 'POST' ? await readJson(request) ?? {} : {};
    if (request.method === 'POST' && (url.pathname === '/approve' || url.pathname === '/code')) {
        // The person on trakt.tv: approves (signing in as `username`, default mode.username), denies, or the code is used
        // elsewhere or expires; slow_down answers the next poll 429. The newest code unless `userCode` names one.
        const code = body.userCode ? codeByUserCode(body.userCode) : newestCode();
        if (!code) return send(response, 409, { error: 'no device code yet' });
        const outcome = url.pathname === '/approve' ? 'approve' : body.outcome;
        switch (outcome) {
            case 'approve': code.outcome = 'approved'; if (typeof body.username === 'string') code.username = body.username; break;
            case 'deny': code.outcome = 'denied'; break;
            case 'use': code.outcome = 'used'; break;
            case 'expire': code.outcome = 'expired'; break;
            case 'slow_down': code.slowDown++; break;
            default: return send(response, 400, { error: 'outcome is approve, deny, use, expire or slow_down' });
        }
        return send(response, 200, { userCode: code.userCode, outcome: code.outcome, username: code.username });
    }
    if (request.method === 'POST' && url.pathname === '/expire') {
        // D298's staged sign-ins: the access token whose suffix is `access` stops working (a profile read answers 401, the
        // refresh still works); with `refresh` too, the refresh token is refused as well (a sign-in Trakt no longer accepts).
        // Suffixes only, so the runner never handles a whole token.
        const ends = (token, suffix) => typeof suffix === 'string' && suffix.length >= 6 && token.endsWith(suffix);
        let expired = 0;
        for (const token of [...state.tokens.keys()].filter(issuedToken => ends(issuedToken, body.access))) {
            state.tokens.delete(token);
            expired++;
        }
        for (const token of [...state.refreshTokens.keys()].filter(issuedToken => ends(issuedToken, body.refresh))) {
            state.refreshTokens.delete(token);
            expired++;
        }
        return send(response, 200, { expired });
    }
    if (request.method === 'POST' && url.pathname === '/contains') {
        // Whether a text (a response, a log, a database file) contains any secret this stand-in issued: an access or refresh
        // token, live or not, or a device code. The secrets never leave the stand-in; only the answer does.
        const text = typeof body.text === 'string' ? body.text : '';
        const secrets = [...issued, ...state.codes.keys()];
        return send(response, 200, { found: secrets.some(secret => text.includes(secret)), checked: secrets.length, length: text.length });
    }
    if (request.method === 'POST' && url.pathname === '/movies') {
        // Movies this account knows, each with its plays (watched_at: one play then; plays: [iso...] several).
        for (const movie of body.movies ?? []) {
            const plays = movie.plays ?? (movie.watched_at ? [movie.watched_at] : []);
            state.movies = state.movies.filter(seeded => !sameMovie(seeded.ids, movie.ids));
            state.movies.push({ title: movie.title, year: movie.year, ids: movie.ids, plays: plays.map(minute) });
        }
        moviesAt = new Date().toISOString();
        return send(response, 200, { movies: state.movies });
    }
    if (request.method === 'POST' && url.pathname === '/playback') {
        // Paused titles as Trakt's /sync/playback lists them: { type: movie|episode, progress, paused_at, movie | show+episode }.
        state.playback = (body.items ?? []).map((item, index) => ({ id: 7000 + index, ...item }));
        pausedAt = new Date().toISOString();
        return send(response, 200, { playback: state.playback });
    }
    if (request.method === 'POST' && url.pathname === '/collection') {
        state.collection = { movies: body.movies ?? [], shows: body.shows ?? [] };
        collectedAt = new Date().toISOString();
        return send(response, 200, { collection: state.collection });
    }
    if (request.method === 'POST' && url.pathname === '/mode') {
        for (const key of ['down', 'rejectRefresh', 'avatar', 'locked', 'open']) if (typeof body[key] === 'boolean') state.mode[key] = body[key];
        if (typeof body.username === 'string') state.mode.username = body.username;
        for (const key of ['tokenSeconds', 'pageSize', 'slowGets']) if (Number.isFinite(body[key])) state.mode[key] = body[key];
        if ('failGets' in body) state.mode.failGets = body.failGets;
        if ('failHistory' in body) state.mode.failHistory = body.failHistory;
        if (Array.isArray(body.unknown)) state.mode.unknown = body.unknown;
        if (body.show?.ids) SHOW = { title: body.show.title ?? 'Show', year: body.show.year ?? 2000, ids: { trakt: 9914001, slug: 'phase14-show', imdb: null, tmdb: null, tvdb: null, tvrage: null, ...body.show.ids } };
        return send(response, 200, { mode: state.mode });
    }
    if (request.method === 'POST' && url.pathname === '/plays') {
        for (const play of body.plays ?? []) addPlay(play.season, play.number, play.watched_at, 'seed');
        return send(response, 200, { plays: state.plays });
    }
    if (request.method === 'POST' && url.pathname === '/forget') {
        // Trakt no longer has this episode's plays (as if removed on trakt.tv): the next export must send it again.
        state.plays = state.plays.filter(play => !(play.season === body.season && play.number === body.number));
        touched();
        return send(response, 200, { plays: state.plays });
    }
    if (request.method === 'POST' && url.pathname === '/filler') {
        state.filler = Number(body.shows ?? 0);
        return send(response, 200, { filler: state.filler });
    }
    if (request.method === 'POST' && url.pathname === '/reset') {
        state.plays = [];
        touched();
        state.removals = [];
        state.collectionPosts = 0;
        state.filler = 0;
        state.requests = [];
        state.counters = {};
        state.mode = { ...state.mode, down: false, rejectRefresh: false, pageSize: 1000, failGets: null, failHistory: null, slowGets: 0, username: 'p13-standin', avatar: true, unknown: [], locked: false, open: false };
        state.movies = [];
        SHOW = P13_SHOW;
        state.playback = [];
        state.collection = { movies: [], shows: [] };
        state.scrobbles = [];
        return send(response, 200, { reset: true });
    }
    return send(response, 404, { error: 'not found' });
});

api.listen(port, '127.0.0.1', () => console.log(`trakt export stand-in on 127.0.0.1:${port}${tlsDir ? ' (TLS)' : ''}`));
control.listen(controlPort, '127.0.0.1', () => console.log(`trakt export control on 127.0.0.1:${controlPort}`));
