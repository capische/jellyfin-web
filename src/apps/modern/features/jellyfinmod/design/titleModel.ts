import DOMPurify from 'dompurify';
import globalize from 'lib/globalize';
import itemHelper from 'components/itemHelper';
import type { BaseItemDto, MediaStream, NameGuidPair } from '@jellyfin/sdk/lib/generated-client';
import markdownIt from 'markdown-it';
import { CardShape } from 'components/cardbuilder/utils/shape';
import { getCardImageUrl } from 'components/cardbuilder/utils/url';
import mediaInfo from 'components/mediainfo/mediainfo';
import { appRouter } from 'components/router/appRouter';
import { ServerConnections } from 'lib/jellyfin-apiclient';
import type { ItemDto } from 'types/base/models/item-dto';
import { titleCase } from './titleCase';
import type { IconName } from './Icon';
import { describeDownload, type DownloadProgress } from '../constants/queue';
import { findSource, linesOfSize } from '../constants/versions';
import { mainVideoStream } from '../constants/videoRange';
import { rememberCommandOpener } from '../integration/commandOpener';
import { PLACEHOLDER_NOTE } from '../integration/placeholderNote';
import { chooseFile, chooseTrack, titleFiles, titleState, tracksOf } from '../integration/titleState';

/** A title page's event asking its visit to read the item again in place (`nativeEntryDetails.js`), after its More changed it. */
export const TITLE_REFRESH = 'ds-title-refresh';

/** The controller remains the source of localized facts, permissions, commands and ordered lists. */
export interface TitleCommand {
    key: string;
    node: HTMLElement;
    label: string;
    icon: IconName;
    play: boolean;
    pressed: boolean;
    disabled: boolean;
    badge?: { text: string; title: string; kept: boolean };
    /** A command of the page's own (`titleCommands.ts`, ip.17): what it does, with no controller button to click. */
    run?: (opener: HTMLElement) => void;
    /** The page's item, and the id whose watched and favourite state a press changes: the file's shown now, whether its own item has been read or not. */
    of?: { item: BaseItemDto; shown: () => string | undefined };
}
export interface TitleCard {
    node: HTMLElement;
    attributes: Record<string, string>;
    key: string;
    title: string;
    second: string;
    facts: { text: string; star: boolean; figure?: { className: string; title?: string } }[];
    overview: string;
    image?: string;
    blur?: string;
    href?: string;
    shape: 'p' | 'w' | 'c';
    row: boolean;
    commands: TitleCommand[];
    played: boolean;
    count?: string;
    progress?: string;
    downloadProgress?: string;
    mark?: { kind: string; progress?: DownloadProgress; date?: string; label?: string; link?: { name: string; url: string } };
}
const text = (node: Element | null | undefined) => node?.textContent?.trim() ?? '';
const shown = (node: Element) => !node.classList.contains('hide') && !node.hasAttribute('hidden') && getComputedStyle(node).display !== 'none';
const iconOf = (node: Element): IconName => {
    const cls = node.className + ' ' + (node.querySelector('.material-icons')?.className ?? '') + ' ' + (node.getAttribute('aria-label') ?? '') + ' ' + node.getAttribute('title');
    for (const [pattern, icon] of [
        ['PlayTrailer|theaters', 'theaters'], ['Playstate|played|check', 'check'], ['UserRating|favorite', 'heart'],
        ['getRelease|Get a Release|Download|cloud|search|Download This', 'cloud'], ['More|more|menu', 'more'], ['Shuffle|shuffle', 'shuffle'],
        ['Replay|replay', 'rew'], ['Play|play', 'play'], ['remove|delete|close', 'close'], ['history', 'history'],
        ['keep|pin', 'pin'], ['bookmark', 'check'], ['Download|get_app', 'arrow']
    ] as const) if (new RegExp(pattern, 'i').test(cls)) return icon;
    return 'more';
};
const commandKeys = new WeakMap<HTMLElement, string>();
let commandSequence = 0;
const commandKey = (node: HTMLElement) => {
    let key = commandKeys.get(node);
    if (!key) {
        key = String(++commandSequence);
        commandKeys.set(node, key);
    }
    return key;
};
export const commandOf = (node: HTMLElement): TitleCommand => {
    return { node, key: commandKey(node), label: titleCase(node.title || node.getAttribute('aria-label') || text(node)), icon: iconOf(node),
        play: node.classList.contains('btnPlay'),
        pressed: node.classList.contains('playstatebutton-played') || node.classList.contains('ratingbutton-withrating') || node.getAttribute('aria-pressed') === 'true',
        disabled: node.hasAttribute('disabled') || node.getAttribute('aria-disabled') === 'true' };
};
const imageOf = (node: Element | null): string | undefined => {
    const img = node?.querySelector<HTMLImageElement>('img');
    if (img) return img.getAttribute('data-src') || img.getAttribute('src') || undefined;
    const image = node?.querySelector<HTMLElement>('[data-src], [data-imageurl], [style*="background-image"]');
    return image?.getAttribute('data-src') || image?.getAttribute('data-imageurl') || /url\(["']?(.*?)["']?\)/.exec(image?.style.backgroundImage ?? '')?.[1];
};
/** The BlurHash upstream's card has for its picture. */
const blurOf = (node: Element | null) => node?.querySelector('[data-blurhash]')?.getAttribute('data-blurhash') ?? undefined;
const markOf = (node: HTMLElement): TitleCard['mark'] => {
    // A row with no file whose download failed: the hidden row keeps its Not Downloaded mark, the state is on the row itself.
    if (node.classList.contains('jfmod-dlRow--failed') && !node.querySelector('[data-jfmod-kind="failed"]')) {
        const failed = describeDownload('failed', null, false);
        return { kind: 'failed', progress: { ...failed, tooltip: node.querySelector<HTMLElement>('.jfmod-dlMeta')?.title || failed.tooltip } };
    }
    const mark = node.querySelector<HTMLElement>('[data-jfmod-kind]') ?? node.querySelector<HTMLElement>('.jfmod-mark--none, .jfmod-mark--unaired, .jfmod-mark--countdown, .jfmod-mark--inFlight');
    if (!mark) return undefined;
    if (mark.classList.contains('jfmod-mark--countdown')) return { kind: 'countdown', date: text(mark.querySelector('.jfmod-countdown')), label: mark.title };
    if (mark.classList.contains('jfmod-mark--inFlight')) return { kind: 'searching', label: mark.title };
    let kind = mark.dataset.jfmodKind ?? 'not-downloaded';
    if (mark.classList.contains('jfmod-mark--unaired')) kind = 'unaired';
    const url = mark.getAttribute('data-jfmod-open');
    const link = url ? { name: mark.getAttribute('aria-label') || 'Download client', url } : undefined;
    if (kind === 'not-downloaded' || kind === 'unaired') return { kind, date: text(mark.querySelector('.jfmod-markDate')), label: mark.title, link };
    if (!['downloading', 'stalled', 'queued', 'importing', 'failed', 'seeding'].includes(kind)) return undefined;
    const fill = mark.querySelector<SVGElement>('.arc .val');
    const percent = fill ? Number(fill.getAttribute('stroke-dasharray')?.split(' ')[0] || 0) : null;
    const progress = describeDownload(kind as DownloadProgress['kind'], percent, mark.classList.contains('stale'));
    return { kind, progress: { ...progress, tooltip: mark.title || progress.tooltip }, link };
};

/** ds2.js epRow's `dlf`: the row's download words, from the hidden row's figure (download-block.md, treatment B). */
const figureOf = (item: Element) => {
    if (!item.classList.contains('jfmod-dlMeta')) return undefined;
    const has = (name: string) => item.classList.contains('jfmod-dlMeta--' + name);
    let className = 'dlf';
    if (has('failed')) className += ' figs fail';
    if (has('queued') || has('stalled')) className += ' wait';
    if (has('stale')) className += ' stale';
    return { className, title: (item as HTMLElement).title || undefined };
};

export const cardOf = (node: HTMLElement, index: number): TitleCard => {
    const lines = Array.from(node.querySelectorAll('.cardText, .listItemBodyText, .jfmod-missingTitle, .jfmod-missingMeta'));
    const link = node.querySelector<HTMLAnchorElement>('a[href]:not([href="#"])');
    const id = node.getAttribute('data-id');
    const server = node.getAttribute('data-serverid');
    const row = node.classList.contains('listItem') || node.classList.contains('jfmod-missingRow') || !!node.querySelector('.jfmod-missingRow');
    const type = node.getAttribute('data-type');
    const factNodes = Array.from(lines[1]?.querySelectorAll('.mediaInfoItem, .jfmod-dlMeta') ?? []);
    // Without a meta line (a phone's row) the download's figure is the row's last line.
    const figure = node.querySelector('.jfmod-dlMeta');
    if (figure && !factNodes.includes(figure)) factNodes.push(figure);
    const facts = factNodes.map(item => ({ text: text(item), star: item.classList.contains('starRatingContainer'), figure: figureOf(item) }));
    let shape: TitleCard['shape'] = 'p';
    if (type === 'Episode' || /backdrop|Backdrop/.test(node.className)) shape = 'w';
    if (type === 'Person' || node.classList.contains('personCard')) shape = 'c';
    return { node, attributes: Object.fromEntries(Array.from(node.attributes).filter(attribute => attribute.name.startsWith('data-')).map(attribute => [attribute.name, attribute.value])), key: id || node.getAttribute('data-jfmod-episode-id') || node.getAttribute('data-jfmod-season') || String(index), title: text(lines[0]) || node.getAttribute('aria-label') || '',
        second: facts.length ? facts.map(fact => fact.text).join(' · ') : text(lines[1]), facts, overview: text(node.querySelector('.listItem-overview, .jfmod-episodeSynopsis, .jfmod-missingSynopsis, .jfmod-episodeSummary')),
        image: imageOf(node), blur: blurOf(node), mark: markOf(node), href: link?.getAttribute('href') || (id ? `#/details?id=${encodeURIComponent(id)}&serverId=${encodeURIComponent(server ?? '')}` : undefined),
        shape, row,
        // The mockup's row and pill have no Info: the row or card itself opens the title.
        commands: Array.from(node.querySelectorAll<HTMLElement>('button, .cardOverlayButton')).filter(item => shown(item) && !item.matches('[data-action="link"]')).map(commandOf),
        played: !!node.querySelector('.playedIndicator'), count: text(node.querySelector('.countIndicator')) || undefined,
        progress: node.querySelector<HTMLElement>('.itemProgressBarForeground')?.style.width,
        downloadProgress: node.querySelector<HTMLElement>('.jfmod-dlBar-fill, .jfmod-missingProgressFill')?.style.width };
};
export interface TitleTrack {
    name: string;
    kind: 'v' | 'a' | 's';
    options: { value: string; text: string; video?: MediaStream; size?: number | null }[];
    value: string;
    choose: (value: string) => void;
}
/** The page's plain track line: the files of a title the plugin lists none of, and the tracks of the chosen one. */
export const readTracks = (view: HTMLElement): TitleTrack[] => {
    const { item, choice, strip } = titleState(view);
    if (!choice || strip) return [];
    const files = titleFiles(item);
    const streams = findSource(files, choice.source)?.MediaStreams;
    const named = (stream: MediaStream) => ({ value: String(stream.Index), text: stream.DisplayTitle ?? '' });
    const none = [{ value: '', text: globalize.translate('None') }];
    const audio = tracksOf(streams, 'Audio').map(named);
    return [
        { name: 'Video', kind: 'v', value: choice.source, choose: value => chooseFile(view, value), options: files.map((file, index) => {
            const video = mainVideoStream(file.MediaStreams);
            const lines = video && linesOfSize(video.Width, video.Height);
            // A source's Name can include its audio. Only its video stream describes this list (D105).
            return { value: file.Id ?? '', text: lines ? lines + 'p' : globalize.translate('Video') + ' ' + (index + 1), video, size: file.Size };
        }) },
        { name: 'Audio', kind: 'a', value: choice.audio, choose: value => chooseTrack(view, { audio: value }), options: audio.length ? audio : none },
        { name: 'Subtitles', kind: 's', value: choice.subtitle, choose: value => chooseTrack(view, { subtitle: value }),
            options: [{ value: '-1', text: globalize.translate('Off') }, ...tracksOf(streams, 'Subtitle').map(named)] }
    ];
};

export interface InlinePart {
    key: string; text: string; href?: string; target?: string; command?: HTMLElement;
    /** On a details line's label, the line's `Person.Type` (Creator, Director, ...) when it was built from the item. */
    kind?: string;
}
/** Keep upstream's metadata and synopsis links without copying any upstream elements. */
const inlineOf = (node: Element | null | undefined): InlinePart[] => {
    if (!node) return [];
    const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
    const parts: InlinePart[] = [];
    while (walker.nextNode()) {
        const textNode = walker.currentNode;
        let value = textNode.textContent ?? '';
        if (textNode.parentElement?.closest('.label')) value += ': ';
        const link = textNode.parentElement?.closest<HTMLAnchorElement>('a');
        const command = textNode.parentElement?.closest<HTMLElement>('.itemAction, button');
        parts.push({ key: String(parts.length), text: value, href: link?.getAttribute('href') ?? undefined,
            target: link?.getAttribute('target') ?? undefined, command: command ?? undefined });
    }
    return parts;
};

/** The title pages with an episode row: a series', and its seasons' and episodes' own (ds.t29). */
export const hasEpisodeRow = (type: string | null | undefined) => type === 'Series' || type === 'Season' || type === 'Episode';

/** Upstream's details lines (`ItemDetailsMetadataList`: Writers, Studios, Genres …) from the item, in its order, words and links. */
const itemDetails = (item: BaseItemDto): InlinePart[][] => {
    const context = item.Type === 'Movie' ? 'movies' : 'tvshows';
    const line = (label: string, type: string, names: NameGuidPair[]): InlinePart[] => (names.length ? [
        { key: 'label', text: globalize.translate(names.length > 1 ? label + 's' : label) + ': ', kind: label },
        ...names.flatMap((name, index) => [...(index ? [{ key: 'gap' + index, text: ', ' }] : []), { key: String(index), text: name.Name ?? '',
            href: appRouter.getRouteUrl({ Id: name.Id, Name: name.Name, Type: type, ServerId: item.ServerId }, { context }) as string }])
    ] : []);
    return [
        ...['Author', 'Creator', 'Director', 'Writer'].map(kind => line(kind, 'Person', (item.People ?? []).filter(person => person.Type === kind))),
        line('Studio', 'Studio', item.Studios ?? []), line('Genre', 'Genre', item.GenreItems ?? [])
    ].filter(parts => parts.length);
};

const labelOf = (parts: InlinePart[] | undefined) => parts?.[0]?.text.replace(/: $/, '') ?? '';
/** The credits a by line names, in upstream's order of its details lines, and their words. */
const BY_KINDS = [['Creator', 'Created by'], ['Director', 'Directed by']];
/** The creators' or directors' line of the details, and its words: Created by, Directed by. A line read from upstream's page is the one whose label is that kind's word. */
const byLine = (details: InlinePart[][]) => {
    for (const [kind, words] of BY_KINDS) {
        const line = details.find(parts => (parts[0]?.kind ? parts[0].kind === kind : [globalize.translate(kind), globalize.translate(kind + 's')].includes(labelOf(parts))));
        if (line) return { line, by: line.slice(1), byWords: words };
    }
    return { line: undefined, by: [], byWords: '' };
};

/**
 * A title's reading text from its item: upstream's own words and Markdown path (`renderName`, `renderOverview`, `renderTagline`).
 */
let markdown: ReturnType<typeof markdownIt> | undefined;
const texts = new Map<string, TitleText>();
/** As many as the kept titles (`titlePreload.ts`). */
const TEXTS = 50;
/** What the text is made of: a fresh read of the same title with the same words finds the text worked out before. */
const textKey = (item: BaseItemDto) => JSON.stringify([item.Id, item.ServerId, item.Name, item.ParentIndexNumber, item.IndexNumber, item.OriginalTitle, item.Taglines?.[0], item.Overview,
    item.People?.filter(person => person.Type === 'Creator' || person.Type === 'Director').map(person => [person.Type, person.Name, person.Id])]);
const readText = (item: BaseItemDto) => {
    const { by, byWords } = byLine(itemDetails(item));
    // One renderer for every overview: making one per call built its rules each time (ip.17, 13 ms of a 141 ms first frame at 20×).
    // eslint-disable-next-line sonarjs/disabled-auto-escaping -- upstream's own sanitized path, in a document that runs and loads nothing
    markdown ??= markdownIt({ html: true });
    const overview = new DOMParser().parseFromString(DOMPurify.sanitize(markdown.render((item.Overview ?? '').replace(PLACEHOLDER_NOTE, ''))), 'text/html').body;
    // As upstream's: a link in the text opens apart.
    for (const anchor of overview.querySelectorAll('a')) anchor.setAttribute('target', '_blank');
    return { title: itemHelper.getDisplayName(item, { includeParentInfo: false }), originalTitle: item.OriginalTitle && item.OriginalTitle !== item.Name ? item.OriginalTitle : '',
        tagline: item.Taglines?.[0] ?? '', overview: inlineOf(overview), by, byWords };
};
export type TitleText = ReturnType<typeof readText>;
/**
 * The item's own title, taglines, overview and credits for the page's head. Worked out once per title and words: a kept title has it
 * worked out while its card is selected (`titlePreload.ts`), so the press does no markdown work (ip.17).
 */
export const itemText = (item: BaseItemDto): TitleText => {
    const key = textKey(item);
    const found = texts.get(key) ?? readText(item);
    texts.delete(key);
    texts.set(key, found);
    if (texts.size > TEXTS) texts.delete(texts.keys().next().value!);
    return found;
};

const factOf = (node: Element) => ({ text: text(node), badge: node.classList.contains('mediaInfoOfficialRating'), star: node.matches('.jfmod-entryStar, .starRatingContainer'),
    critic: node.classList.contains('mediaInfoCriticRating'), endsAt: node.classList.contains('endsAt'), parts: inlineOf(node) });

/** Upstream's facts line of an item (year, runtime, rating …), by its own rules for each type and layout; its lists leave the air date out. */
export const miscFacts = (item: BaseItemDto, originalAirDate = true) => {
    const line = document.createElement('div');
    line.innerHTML = mediaInfo.getPrimaryMediaInfoHtml(item, { interactive: true, episodeTitle: false, subtitles: false, originalAirDate });
    // A placeholder has no file to finish.
    return Array.from(line.children).filter(node => !(item.IsPlaceHolder && node.classList.contains('endsAt'))).map(factOf).filter(fact => fact.text);
};

/** A shown link's address, or none for one that is not an address. */
const addressOf = (url: string | null | undefined) => {
    try {
        return new URL(url ?? '').href;
    } catch {
        return undefined;
    }
};

/** A series' `Airs Mondays at 21:00`, in upstream's words. */
const airTime = ({ AirDays: days, AirTime: time, Status: status }: BaseItemDto) => {
    const on = days?.length === 7 ? 'daily' : (days ?? []).map(day => day + 's').join(',');
    const words = on + (time ? ' at ' + time : '');
    return words && (status === 'Ended' ? 'Aired ' : 'Airs ') + words;
};

/** The older head's picture has the shape of its own picture (`cardImage.ts`). */
const posterShape = (ratio: number | null | undefined) => {
    if (!ratio || ratio > 0.8 && ratio < 1.33) return CardShape.Square;
    if (ratio >= 3) return CardShape.Banner;
    return ratio >= 1.33 ? CardShape.Backdrop : CardShape.Portrait;
};

/** A movie's, a series', a season's or an episode's page from its item alone, in upstream's words and order (ip.45). `lines`: the item of the file whose facts line it has, which the redesigned head has its own way. */
export const itemModel = (item: BaseItemDto, lines: BaseItemDto | false | undefined): TitleModel => {
    const details = itemDetails(item);
    const { line } = byLine(details);
    const airs = item.Type === 'Series' && airTime(item);
    const [tagsLabel] = globalize.translate('TagsValue', '\n').split('\n');
    const link = (type: string, id: string | null | undefined, label: string | null | undefined) => ({ type, id, label: label ?? '',
        href: appRouter.getRouteUrl({ Id: id, Type: type, ServerId: item.ServerId }) as string });
    const { imgUrl, blurhash } = getCardImageUrl({ api: ServerConnections.getApi(item.ServerId ?? ''), item: item as ItemDto, options: { width: window.innerWidth * 0.25 },
        shape: posterShape(item.PrimaryImageAspectRatio) });
    return { ...itemText(item), meta: lines ? miscFacts(lines) : [], facts: [], commands: [],
        parents: [...(item.SeriesName && item.SeriesId ? [link('Series', item.SeriesId, item.SeriesName)] : []),
            ...(item.Type === 'Episode' && item.ParentIndexNumber != null ? [link('Season', item.SeasonId, item.SeasonName)] : [])],
        image: imgUrl, blur: blurhash ?? undefined, genres: [],
        tags: item.Tags?.length ? [{ key: 'label', text: tagsLabel }, ...item.Tags.flatMap((tag, index) => [...(index ? [{ key: 'gap' + index, text: ', ' }] : []),
            { key: String(index), text: tag, href: appRouter.getRouteUrl('tag', { tag, serverId: item.ServerId }) as string }])] : [],
        details: [...details.filter(parts => parts !== line), ...(airs ? [[{ key: 'airs', text: airs }]] : [])],
        links: (item.ExternalUrls ?? []).flatMap(({ Name: name, Url: url }) => {
            const href = addressOf(url);
            return href ? [{ label: name ?? '', href }] : [];
        }) };
};

/** The controller's rows under the head (Cast, More Like This, chapters, extras, seasons), each with its cards. */
export const readSections = (view: HTMLElement) => {
    const host = view.querySelector('.detailPageWrapperContainer');
    const sections = Array.from(host?.querySelectorAll<HTMLElement>('.detailVerticalSection, #childrenContent > .verticalSection') ?? []).filter(section => shown(section) && !section.querySelector('#childrenContent > .verticalSection')).flatMap(section => {
        const cards = Array.from(section.querySelectorAll<HTMLElement>('.card, .listItem, .jfmod-missingSlot')).filter(node => !node.parentElement?.closest('.card, .listItem, .jfmod-missingSlot')).map(cardOf);
        return cards.length ? [{ key: section.id || section.getAttribute('data-type') || section.className, title: text(section.querySelector('h2')), cards }] : [];
    });
    // The template has More from Season above the cast; the mockup's episode page has it below.
    const fromSeason = (key: string) => (key.includes('moreFromSeasonSection') ? 1 : 0);
    sections.sort((a, b) => fromSeason(a.key) - fromSeason(b.key));
    return sections;
};

/** What a title's page says: from its item (`itemModel`), or, on a page upstream's controller builds, from its hidden copy (`readTitle`). */
export interface TitleModel extends TitleText {
    parents: { label: string; href: string; type?: string; id?: string | null; command?: HTMLElement }[];
    meta: ReturnType<typeof factOf>[];
    /** A person's birthday, birthplace and death. */
    facts: { text: string; href?: string | null }[];
    image?: string;
    blur?: string;
    genres: InlinePart[];
    tags: InlinePart[];
    details: InlinePart[][];
    links: { label: string; href: string }[];
    commands: TitleCommand[];
}

export const readTitle = (view: HTMLElement): TitleModel => {
    const host = view.querySelector('.detailPageWrapperContainer');
    const name = host?.querySelector('.nameContainer');
    const primaryName = name?.querySelector('.itemName, h3') ?? name?.querySelector('h1');
    const title = inlineOf(primaryName).filter(part => !part.command && !part.href).map(part => part.text).join('').replace(/^\s*-\s*/, '').trim() || text(primaryName);
    const parents = Array.from(name?.querySelectorAll<HTMLAnchorElement>('a[href]') ?? []).map(node => ({ label: text(node), href: node.getAttribute('href')!, command: node.classList.contains('itemAction') ? node : undefined }));
    const meta = Array.from(host?.querySelectorAll('.itemMiscInfo-primary > :not(.jfmod-ratingsMount)') ?? [])
        .filter(shown)
        .map(factOf).filter(fact => fact.text);
    if (!meta.length && text(host?.querySelector('.itemMiscInfo-primary'))) meta.push({ text: text(host?.querySelector('.itemMiscInfo-primary')), badge: false, star: false, critic: false, endsAt: false, parts: [] });
    const facts = ['#itemBirthday', '#itemBirthLocation', '#itemDeathDate'].flatMap(selector => {
        const node = host?.querySelector(selector);
        return node && shown(node) && text(node) ? [{ text: text(node), href: node.querySelector('a')?.getAttribute('href') }] : [];
    });
    const details = Array.from(host?.querySelectorAll('.detailsGroupItem') ?? []).map(inlineOf);
    const { line, by, byWords } = byLine(details);
    return { title, originalTitle: text(name?.querySelector('.originalTitle')), parents, meta, facts, by, byWords, image: imageOf(host?.querySelector('.detailImageContainer') ?? null),
        blur: blurOf(host?.querySelector('.detailImageContainer') ?? null),
        overview: inlineOf(host?.querySelector('.overview')), genres: inlineOf(host?.querySelector('.itemGenres')),
        tagline: text(host?.querySelector('.tagline')),
        tags: inlineOf(host?.querySelector('.itemTags')),
        details: [...details.filter(parts => parts !== line), ...Array.from(host?.querySelectorAll('#seriesAirTime:not(.hide), .itemMiscInfo-secondary:not(.hide)') ?? []).map(inlineOf)].filter(parts => parts.length),
        links: Array.from(host?.querySelectorAll<HTMLAnchorElement>('.itemExternalLinks a') ?? []).map(node => ({ label: text(node), href: node.getAttribute('href')! })),
        commands: Array.from(host?.querySelectorAll<HTMLElement>('.mainDetailButtons > button') ?? []).filter(shown).map(commandOf) };
};

/** What a title model shows: the same again changes nothing on the page. */
export const titleShows = (model: ReturnType<typeof readTitle>) => JSON.stringify(model, (_, value: unknown) => (value instanceof HTMLElement ? commandKey(value) : value));

/** Native handlers receive the real painted opener; custom-element toggles keep their original element/state. */
export const runTitleCommand = (view: HTMLElement, command: TitleCommand, opener: HTMLElement) => {
    if (command.disabled) return;
    rememberCommandOpener(command.node, opener);
    if (command.run) return command.run(opener);
    const event = new CustomEvent('ds-title-command', { cancelable: true, detail: { source: command.node, opener } });
    if (view.dispatchEvent(event)) command.node.click();
};
