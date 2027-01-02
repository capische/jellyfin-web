import type { Api } from '@jellyfin/sdk/lib/api';
import type { BaseItemDto, BaseItemPerson } from '@jellyfin/sdk/lib/generated-client';
import { ItemFields } from '@jellyfin/sdk/lib/generated-client/models/item-fields';
import { ItemSortBy } from '@jellyfin/sdk/lib/generated-client/models/item-sort-by';
import { getLibraryApi } from '@jellyfin/sdk/lib/utils/api/library-api';
import { getLiveTvApi } from '@jellyfin/sdk/lib/utils/api/live-tv-api';
import { getShowApi } from '@jellyfin/sdk/lib/utils/api/show-api';
import { getVideoApi } from '@jellyfin/sdk/lib/utils/api/video-api';
import { OutboundWebSocketMessageType } from '@jellyfin/sdk/lib/websocket';
import React, { type FC, type PropsWithChildren, memo, startTransition, useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';

import { setCardData } from 'components/cardbuilder/cardBuilder';
import { getCardTextLines } from 'components/cardbuilder/Card/cardHelper';
import { CardShape } from 'components/cardbuilder/utils/shape';
import { getCardImageUrl } from 'components/cardbuilder/utils/url';
import indicators from 'components/indicators/indicators';
import itemHelper from 'components/itemHelper';
import layoutManager from 'components/layoutManager';
import { ItemAction } from 'constants/itemAction';
import ItemsContainer from 'elements/emby-itemscontainer/ItemsContainer';
import { useApi } from 'hooks/useApi';
import globalize from 'lib/globalize';
import { ServerConnections } from 'lib/jellyfin-apiclient';
import datetime from 'scripts/datetime';
import type { ItemDto } from 'types/base/models/item-dto';
import type { CardOptions } from 'types/cardOptions';
import { queryClient } from 'utils/query/queryClient';

import { mayHaveLivePrograms, nativeSeasonsQuery } from '../hooks/useEntries';
import { useCardRelease } from '../integration/cardGetRelease';
import { onLibraryChange } from '../integration/libraryChanges';
import { withUserData } from '../integration/playedWrites';
import { SILENT_MS } from '../integration/sharedItemRead';
import { compactId } from '../integration/titleOpening';
import { betweenKeys } from '../utils/betweenKeys';
import { activate, blurCell, Cell, focusCell } from './Cell';
import { Icon } from './Icon';
import { Poster } from './Poster';
import Scroller from './scroller/Scroller';
import { usePicturesAhead } from './usePicturesAhead';
import { hasEpisodeRow } from './titleModel';

/*
 * The rows under a title's head, from its item and what is read for it (ip.45): the cast, its scenes, extras and other parts, the titles
 * like it … Upstream's page had the same ones, by the same rules and requests (`setInitialCollapsibleState`, `renderDetails`).
 */
type Read = 'nextUp' | 'seasons' | 'parts' | 'schedule' | 'specials' | 'collections' | 'similar' | 'fromSeason';
/** The rows read from the server, each once it has answered. */
type Answers = Partial<Record<Read, BaseItemDto[]>>;
export interface TitleRowsState {
    item?: BaseItemDto;
    /** The cast may be drawn: at once in a movie's first screen, below an episode row once the page stands. */
    cast: boolean;
    /** So may the rows after it. */
    rest: boolean;
    /** The rows above the scenes have their answers, so the scenes are not moved down. */
    scenes: boolean;
    answers: Answers;
    /** Every row has its answer: what stands under them moves no more. */
    complete: boolean;
}
/** The rows read from the server, as they stand on the page (`TitleRows`). */
const ABOVE_SCENES: Read[] = ['nextUp', 'seasons', 'parts', 'schedule', 'specials'];
const ORDER: Read[] = [...ABOVE_SCENES, 'collections', 'fromSeason', 'similar'];

type Ask = (options: { signal: AbortSignal }) => Promise<BaseItemDto[] | null | undefined>;
type Question = [Read, Ask];
/** What each row asks the server, for a title that may have it. */
const questions = (item: BaseItemDto, older: boolean, api: Api, userId: string): Question[] => {
    const itemId = item.Id ?? '';
    const asked: Question[] = [];
    const fields = [ItemFields.PrimaryImageAspectRatio, ItemFields.CanDelete];
    if (item.Type === 'Series') {
        asked.push(['schedule', async options => {
            const client = ServerConnections.getApiClient(item.ServerId ?? '');
            if (!client || !await mayHaveLivePrograms(client)) return [];
            return (await getLiveTvApi(api).getLiveTvPrograms({ userId, librarySeriesId: itemId, imageTypeLimit: 1, hasAired: false, sortBy: [ItemSortBy.StartDate],
                enableTotalRecordCount: false, limit: 50, enableUserData: false, fields: [ItemFields.ChannelInfo] }, options)).data.Items;
        }]);
        asked.push(['nextUp', async options => (await getShowApi(api).getNextUp({ seriesId: itemId, userId, fields: [ItemFields.MediaSourceCount] }, options)).data.Items]);
        // Its seasons are the episode row's own list (ds.t14): a series with no episodes has their cards.
        if (!item.RecursiveItemCount) {
            asked.push(['seasons', ({ signal }) => {
                const seasons = nativeSeasonsQuery(api, userId, itemId);
                signal.addEventListener('abort', () => {
                    queryClient.cancelQueries({ queryKey: seasons.queryKey }).catch(() => undefined);
                });
                return queryClient.query(seasons);
            }]);
        }
    }
    if (item.SpecialFeatureCount) asked.push(['specials', async options => (await getLibraryApi(api).getSpecialFeatures({ itemId, userId }, options)).data]);
    if ((item.PartCount ?? 0) > 1) asked.push(['parts', async options => (await getVideoApi(api).getAdditionalPart({ itemId, userId }, options)).data.Items]);
    asked.push(['collections', async options => (await getLibraryApi(api).getItemCollections({ itemId, userId, fields: [ItemFields.PrimaryImageAspectRatio] }, options)).data.Items]);
    if (item.Type === 'Movie' || item.Type === 'Series') asked.push(['similar', async options => (await getLibraryApi(api).getSimilarItems({ itemId, userId, limit: 12, fields }, options)).data.Items]);
    const { SeriesId: seriesId, SeasonId: seasonId } = item;
    if (older && item.Type === 'Episode' && seriesId && seasonId) {
        asked.push(['fromSeason', async options => {
            const { data } = await getShowApi(api).getEpisodes({ seriesId, seasonId, userId, fields: [...fields, ItemFields.ItemCounts, ItemFields.MediaSourceCount] }, options);
            return data.Items && data.Items.length > 1 ? data.Items : [];
        }]);
    }
    return asked;
};

/**
 * The rows kept once read, so a page opened again has them at once (ip.59). They change only with the library, but for Next Up, which
 * is read again behind the one last shown.
 */
const KEPT: Read[] = ['nextUp', 'parts', 'specials', 'collections', 'similar'];
const KEPT_MS = 60 * 60 * 1000;
/** Their watched marks are kept current with every other list's (`playedWrites.ts`, `writeUserData`). */
const rowKey = (api: Api, userId: string, itemId?: string, name?: Read) => ['JellyfinMod', api.basePath, userId, 'TitleRow', itemId, name];
/** A row the server does not answer for is given up, so those under it still come; the page's next opening asks again. */
const inTime = (ask: Ask) => new Promise<BaseItemDto[] | null | undefined>((resolve, reject) => {
    // eslint-disable-next-line compat/compat -- the legacy bundle installs abortcontroller-polyfill for older engines
    const asking = new AbortController();
    const late = setTimeout(() => {
        asking.abort();
        reject(new Error('No answer'));
    }, SILENT_MS);
    ask({ signal: asking.signal }).then(resolve, reject).finally(() => clearTimeout(late));
});
const readRow = (api: Api, userId: string, itemId: string, [name, ask]: Question) => (KEPT.includes(name) ? queryClient.query({
    queryKey: rowKey(api, userId, itemId, name), queryFn: async () => await inTime(ask) ?? [], staleTime: name === 'nextUp' ? 0 : Infinity, gcTime: KEPT_MS, retry: false }) : inTime(ask));
const heldRows = (api?: Api, userId?: string, itemId?: string): Answers => (api && userId && itemId ? Object.fromEntries(KEPT
    .map(name => [name, queryClient.getQueryData<BaseItemDto[]>(rowKey(api, userId, itemId, name))]).filter(([, items]) => items)) : {});
onLibraryChange(() => queryClient.removeQueries({ predicate: ({ queryKey }) => queryKey[0] === 'JellyfinMod' && queryKey[3] === 'TitleRow' }));

/** Each in a moment of its own between two keys (ip.39). Returns how to drop those still to come. */
const inTurn = (runs: (() => void)[]) => {
    let cancel: (() => void) | undefined;
    const next = () => {
        const run = runs.shift();
        cancel = run && betweenKeys(() => {
            next();
            run();
        });
    };
    next();
    return () => {
        runs.length = 0;
        cancel?.();
    };
};

/**
 * What is there of the rows of a title's page. Below an episode row they come after the page stands (`drawn`), one at a time and only
 * between two keys, the cast first (ip.14, ip.39); a key that goes to the cast before that has it at once (`castNow`). A computer's
 * page has them from its first drawing, before its press where its card rested, so none is drawn over it later; a TV's movie has its cast,
 * the only one on its screen (ip.59 to ip.61). A row comes once those above it have their answers, so none is moved down. Next Up is read
 * again when something is watched elsewhere while the page is only prepared, not `here` (ip.85).
 */
export const useTitleRows = (item: BaseItemDto | undefined, older: boolean, drawn: boolean, here: boolean) => {
    const { api, user } = useApi();
    const userId = user?.Id;
    const below = !older && hasEpisodeRow(item?.Type);
    const [stood, setStood] = useState(false);
    const [built, setBuilt] = useState<{ of?: string; answers: Answers }>({ answers: {} });
    const [rest, setRest] = useState<string>();
    const itemId = item?.Id;
    const stands = !!item && !older && !layoutManager.tv;
    const may = !!item && !!api && !!userId && (older || drawn || stands);
    const held = useMemo(() => heldRows(api, userId, itemId), [api, userId, itemId]);
    useEffect(() => {
        if (!may || !item?.Id) return;
        const of = item.Id;
        let over = false;
        const waits: (() => void)[] = [];
        const answered = (name: Read, items: BaseItemDto[]) => {
            if (over || held[name] === items) return;
            waits.push(betweenKeys(() => startTransition(() => setBuilt(now => ({ of, answers: { ...(now.of === of ? now.answers : held), [name]: items } })))));
        };
        const stop = inTurn([
            () => startTransition(() => setStood(true)),
            () => startTransition(() => setRest(of)),
            ...questions(item, older, api!, userId!).map(question => () => {
                const [name] = question;
                readRow(api!, userId!, of, question).then(items => answered(name, items ?? []), () => answered(name, []));
            })
        ]);
        return () => {
            over = true;
            stop();
            for (const cancel of waits) cancel();
        };
    // The rows are the title's: a fresh read of its item, or another object for the same server, asks nothing again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [may, itemId, older, api?.basePath, userId]);
    // Their watched marks and progress follow the server's word, as every card's.
    useEffect(() => api?.subscribe([OutboundWebSocketMessageType.UserDataChanged], ({ Data }) => {
        if (compactId(Data?.UserId) !== compactId(userId)) return;
        const changed = new Map((Data?.UserDataList ?? []).map(userData => [compactId(userData.ItemId), () => userData]));
        setBuilt(({ of, answers }) => {
            const now = of === itemId ? { of, answers } : { of: itemId, answers: held };
            const all = Object.entries(now.answers) as [Read, BaseItemDto[]][];
            if (!all.some(([, items]) => items.some(one => changed.has(compactId(one.Id))))) return now;
            return { ...now, answers: Object.fromEntries(all.map(([name, items]) => [name, items.map(one => withUserData(one, changed))])) };
        });
    }), [api, userId, itemId, held]);
    const title = useRef(itemId);
    useEffect(() => {
        title.current = itemId;
    }, [itemId]);
    useEffect(() => {
        const nextUp = !here && may && item ? questions(item, older, api, userId).find(([name]) => name === 'nextUp') : undefined;
        if (!nextUp || !api || !userId || !itemId) return;
        return api.subscribe([OutboundWebSocketMessageType.UserDataChanged], ({ Data }) => {
            if (compactId(Data?.UserId) !== compactId(userId)) return;
            readRow(api, userId, itemId, nextUp).then(items => {
                // Opened before it answered, the page takes it all the same.
                if (title.current === itemId) setBuilt(({ of, answers }) => ({ of: itemId, answers: { ...(of === itemId ? answers : held), nextUp: items ?? [] } }));
            }, () => undefined);
        });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the title's, as the rows above
    }, [here, may, itemId, older, api, userId, held]);
    // A page of another kind has no rows of these to wait for.
    const cast = !below || stood || stands;
    // Kept rows wait for the scenes, which stand above them.
    const all = stands || rest === itemId;
    const asked = useMemo(() => (item && api && userId ? questions(item, older, api, userId).map(([name]) => name) : undefined),
        // eslint-disable-next-line react-hooks/exhaustive-deps -- as they were asked
        [itemId, older, api, userId]);
    const [answers, complete, scenes] = useMemo(() => {
        const got = built.of === itemId ? built.answers : held;
        const due = all && asked ? ORDER.filter(name => asked.includes(name)) : [];
        const waiting = due.findIndex(name => !got[name]);
        return [Object.fromEntries((waiting < 0 ? due : due.slice(0, waiting)).map(name => [name, got[name]])) as Answers, all && !!asked && waiting < 0,
            all && !!asked && (waiting < 0 || !ABOVE_SCENES.includes(due[waiting]))];
    }, [all, asked, built, held, itemId]);
    return useMemo(() => ({
        rows: { item, cast, rest: all, scenes, answers, complete } as TitleRowsState,
        castNow: () => flushSync(() => setStood(true))
    }), [item, cast, all, scenes, answers, complete]);
};

/** A person or a scene: a picture with two lines, and the commands of what its attributes name. */
interface PlainCard { key: string; data: Record<string, string>; title: string; second: string; image?: string; blur?: string; person?: boolean }
const PlainCell: FC<{ card: PlainCard }> = ({ card }) => {
    // A scene's menu names what Download does by the title's file, as every card's.
    const { prepare } = useCardRelease(card.person ? null : card.data['data-id'], card.data['data-type']);
    return <div className={'cell jfmod-posterCell focusable itemAction ' + (card.person ? 'c' : 'w act')} {...card.data}
        role='link' tabIndex={0} onKeyDown={activate} onMouseEnter={prepare} onFocus={event => focusCell(event, prepare)} onBlur={blurCell}>
        <div className='tile'><Poster src={card.image} blur={card.blur} icon={card.person ? 'person' : 'tv'}>{!card.person && <span className='disc hov glassy'><Icon name='play' /></span>}</Poster>
            <div className='capt'><div className='ln t'>{card.title}</div><div className='ln d'>{card.second}</div><div className='ln d' /></div>
        </div>
    </div>;
};

/** What a person is to the title: their part, their job, or the kind of credit. */
const roleOf = ({ Type: type, Role: role }: BaseItemPerson) => {
    if (role && (type === 'Actor' || type === 'GuestStar')) return globalize.translate('PersonRole', role);
    return globalize.translate(!role || role.toLowerCase() === type?.toLowerCase() ? type ?? '' : role);
};
const peopleCards = (item: BaseItemDto, people: BaseItemPerson[], api: Api | undefined): PlainCard[] => {
    const options: CardOptions = { shape: CardShape.PortraitOverflow };
    setCardData(people, options);
    return people.map((person, index) => ({ key: person.Id ?? String(index), person: true, title: person.Name ?? '', second: roleOf(person),
        image: getCardImageUrl({ api, item: person as ItemDto, options, shape: options.shape }).imgUrl,
        blur: (person.PrimaryImageTag && person.ImageBlurHashes?.Primary?.[person.PrimaryImageTag]) || undefined,
        data: { 'data-id': person.Id ?? '', 'data-serverid': item.ServerId ?? '', 'data-type': 'Person', 'data-isfolder': 'false', 'data-action': ItemAction.Link } }));
};
/** The cast row lists actors only (the user, 2026-11-07); a title with none has its crew, each person once with all they did. */
const castOf = (item: BaseItemDto) => {
    const people = item.People ?? [];
    const actors = people.filter(person => person.Type === 'Actor');
    if (actors.length) return actors;
    const crew = new Map<string, BaseItemPerson>();
    for (const person of people) {
        if (person.Type === 'GuestStar' || person.Type === 'Artist' || person.Type === 'AlbumArtist') continue;
        const known = person.Id && crew.get(person.Id);
        crew.set(person.Id ?? String(crew.size), known ? { ...known, Role: roleOf(known) + ' / ' + roleOf(person) } : person);
    }
    return [...crew.values()];
};
const sceneCards = (item: BaseItemDto): PlainCard[] => {
    const chapters = item.Chapters ?? [];
    const client = ServerConnections.getApiClient(item.ServerId ?? '');
    if (!chapters[0]?.ImageTag) return [];
    return chapters.map((chapter, index) => ({ key: String(index), title: chapter.Name ?? '', second: datetime.getDisplayRunningTime(chapter.StartPositionTicks),
        image: chapter.ImageTag ? client?.getScaledImageUrl(item.Id ?? '', { maxWidth: 400, tag: chapter.ImageTag, type: 'Chapter', index }) : undefined,
        data: { 'data-id': item.Id ?? '', 'data-serverid': item.ServerId ?? '', 'data-type': item.Type ?? '', 'data-mediatype': item.MediaType ?? '', 'data-isfolder': String(!!item.IsFolder),
            'data-positionticks': String(chapter.StartPositionTicks ?? 0), 'data-action': ItemAction.Play } }));
};

/** No query of its own: the container reads that query again on every change, and these rows are not one. */
const NO_QUERY = ['JellyfinMod', 'TitleRows'];
/** `cells`: library cards, on which their downloads are drawn (`downloadMark.ts`). */
const Row: FC<PropsWithChildren<{ title: string; name: string; cells?: boolean }>> = ({ title, name, cells, children }) => {
    const row = usePicturesAhead();
    return <div ref={row} className='sect plain' data-ds-section={name} data-jfmod-cells={cells ? '' : undefined}><h2 className='rowt'>{title}</h2>
        <Scroller className='ds-rowframe' isCenterFocusEnabled isAllowNativeSmoothScrollEnabled>
            <ItemsContainer isPlain className='rowx scrollSlider focuscontainer-x' queryKey={NO_QUERY}>{children}</ItemsContainer>
        </Scroller>
    </div>;
};
// `memo`: a row is drawn again only when what it shows changed, not with each step along the episodes above it.
const PlainCards: FC<{ title: string; name: string; cards: PlainCard[] }> = ({ title, name, cards }) => (cards.length ?
    <Row title={title} name={name}>{cards.map(card => <PlainCell key={card.key} card={card} />)}</Row> : null);
const PlainRow = memo(PlainCards);

/** Upstream's options of each row's cards, and its cards' second line. */
const CARDS: Record<Exclude<Read, 'schedule'>, { options: CardOptions; second?: CardOptions; parent?: boolean }> = {
    nextUp: { options: { shape: CardShape.BackdropOverflow }, parent: true },
    seasons: { options: { shape: CardShape.PortraitOverflow } },
    parts: { options: { shape: CardShape.AutoOverflow, action: ItemAction.Play }, second: { showRuntime: true } },
    specials: { options: { shape: CardShape.AutoOverflow, action: ItemAction.Play }, second: { showRuntime: true } },
    collections: { options: { shape: CardShape.PortraitOverflow, coverImage: true }, second: { showYear: true } },
    fromSeason: { options: { shape: CardShape.BackdropOverflow } },
    similar: { options: { shape: CardShape.AutoOverflow }, second: { showYear: true } }
};
const Cells: FC<{ title: string; name: Exclude<Read, 'schedule'>; items?: BaseItemDto[] }> = ({ title, name, items }) => {
    const { options, second, parent = false } = CARDS[name];
    const own = useMemo(() => {
        const sized = { ...options };
        setCardData(items ?? [], sized);
        return sized;
    }, [options, items]);
    // Upstream's rows have a progress bar on what plays, not on a series.
    const shown = useMemo(() => items?.map(item => (indicators.enableProgressIndicator(item) ? item :
        { ...item, UserData: item.UserData && { ...item.UserData, PlayedPercentage: undefined } })), [items]);
    if (!shown?.length) return null;
    return <Row title={title} name={name} cells>{shown.map(item => <Cell key={item.Id} options={{ ...own, serverId: item.ServerId }} row={{ kind: 'native', nativeItem: item as ItemDto,
        title: itemHelper.getDisplayName(item, { includeParentInfo: parent }),
        caption: String((second && getCardTextLines({ isOuterFooter: true, overlayText: false, forceName: false, item: item as ItemDto, cardOptions: second, imgUrl: undefined }).textLines[0]?.title) ?? '') }} />)}</Row>;
};
const CellRow = memo(Cells);

/** The rows in their order (the user, 2026-11-07, ds.t14): Cast, Guest Stars, the rest, More Like This last. */
interface TitleRowsProps {
    rows: TitleRowsState;
    /** The page has its episode row: no seasons, and a season's and an episode's guests are the chosen episode's. */
    beside: boolean;
    /** The page's item is the row's episode: else only its cast stays, until that one's comes. */
    settled: boolean;
    guests?: React.ReactNode;
    /** The older season page's own list. */
    list?: React.ReactNode;
    schedule: (programs: BaseItemDto[]) => React.ReactNode;
}
export const TitleRows: FC<TitleRowsProps> = ({ rows: { item, cast, rest, scenes: standing, answers }, beside, settled, guests, list, schedule }) => {
    const { api } = useApi();
    const people = useMemo(() => (item && cast ? peopleCards(item, castOf(item), api) : []), [item, cast, api]);
    const own = item && rest && settled && !(beside && item.Type !== 'Series');
    const stars = useMemo(() => (own ? peopleCards(item, (item.People ?? []).filter(person => person.Type === 'GuestStar'), api) : []), [own, item, api]);
    const scenes = useMemo(() => (item && standing ? sceneCards(item) : []), [item, standing]);
    return <>
        <PlainRow key='cast' title='Cast' name='cast' cards={people} />
        <PlainRow key='stars' title={globalize.translate('HeaderGuestCast')} name='guestCast' cards={stars} />
        {guests}
        {settled && <>
            <CellRow title={globalize.translate('NextUp')} name='nextUp' items={answers.nextUp} />
            {list}
            {!beside && <CellRow title={globalize.translate('HeaderSeasons')} name='seasons' items={answers.seasons} />}
            <CellRow title={globalize.translate('HeaderAdditionalParts')} name='parts' items={answers.parts} />
            {!!answers.schedule?.length && schedule(answers.schedule)}
            <CellRow title={globalize.translate('SpecialFeatures')} name='specials' items={answers.specials} />
            <PlainRow title={globalize.translate('HeaderScenes')} name='scenes' cards={scenes} />
            <CellRow title={globalize.translate('Collections')} name='collections' items={answers.collections} />
            <CellRow title={globalize.translate('MoreFromValue', item?.SeasonName ?? '')} name='fromSeason' items={answers.fromSeason} />
            <CellRow title={globalize.translate('HeaderMoreLikeThis')} name='similar' items={answers.similar} />
        </>}
    </>;
};
