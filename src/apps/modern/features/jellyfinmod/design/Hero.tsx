import React, { type FC, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { BaseItemDto } from '@jellyfin/sdk/lib/generated-client/models/base-item-dto';
import { watchedLabel } from '../utils/watched';
import { registerCardMenuItem } from '../integration/moreMenuItem';
import { sameItemId } from '../constants/versions';
import itemHelper from 'components/itemHelper';
import ItemsContainer from 'elements/emby-itemscontainer/ItemsContainer';
import { setCardData } from 'components/cardbuilder/cardBuilder';
import { ItemAction } from 'constants/itemAction';
import { useApi } from 'hooks/useApi';
import { useToggleFavoriteMutation } from 'apps/modern/features/libraries/hooks/api/useToggleFavorite';
import { useTogglePlayedMutation } from 'apps/modern/features/libraries/hooks/api/useTogglePlayed';
import { getDataAttributes } from 'utils/items';
import type { ItemDto } from 'types/base/models/item-dto';
import datetime from 'scripts/datetime';
import { useQueryClient } from '@tanstack/react-query';
import { nativeRatingTitle } from '../utils/ratingLinks';
import NativeRatingsLine from '../components/NativeRatingsLine';
import { Root, DesignContext, readEnvironment } from './Root';
import { Action } from './Action';
import { useShownUserData } from './useShownUserData';
import { usePlayedAction } from '../hooks/usePlayedAction';
import { Icon } from './Icon';
import { useLoaded } from './Head';
import { useBackdropTurn } from './imageReveal';
import { episodeCode, PlayFill, PlaySmall, PlayTime, playPercent, playWord, resumeTicks, useInsideFit } from './playParts';

interface Props {
    item: BaseItemDto | ItemDto;
    backdrop: string;
    overview?: string | null | false;
    details: string;
    onPlay: () => void;
    error: string | null;
}

/** ds.js P.home's H on page.html's frame: a computer's height comes from its window's width, whatever the window's own height. */
/** A phone held sideways: a touch screen in landscape under 500 px tall (not a tablet, not a narrow desktop window); _golden.scss uses the same query. */
const PHONE_SIDEWAYS = '(orientation: landscape) and (max-height: 500px) and (pointer: coarse)';

export const heroHeight = () => {
    const width = window.innerWidth;
    let frame = window.innerHeight;
    const { device } = readEnvironment();
    // A phone held sideways: the hero fills the screen, Continue Watching under the fold (the user, 2026-12-07; _golden.scss).
    if (device === 'phone' && window.matchMedia(PHONE_SIDEWAYS).matches) return frame;
    if (device === 'computer') {
        frame = 900;
        if (width <= 1280) frame = 720;
        else if (width >= 2560) frame = 1440;
        else if (width >= 1920) frame = 1080;
    }
    return Math.round(frame * (frame <= 720 ? 0.764 : 0.618));
};

/**
 * A phone's Home hero (S · split row, the user 2026-11-28, pa=2): More Info and Mark Played leave the row for the top of its More,
 * as card items of the hero's own More (`data-jfmod-hero-more`), in the mockup's order.
 */
const useHeroMenuItems = (on: boolean, item: Pick<BaseItemDto, 'UserData'> & { Id?: string | null }, details: string, played: boolean, togglePlayed: () => void) => {
    const latest = useRef({ details, played, togglePlayed });
    latest.current = { details, played, togglePlayed };
    const itemId = item.Id ?? '';
    const canMark = itemHelper.canMarkPlayed(item);
    useEffect(() => {
        if (!on || !itemId) return;
        const ours = (element: HTMLElement, id: string) => element.hasAttribute('data-jfmod-hero-more') && sameItemId(id, itemId);
        const removers = [
            registerCardMenuItem(({ itemId: id, element }) => Promise.resolve(ours(element, id) ? {
                id: 'jfmod-more-moreInfo', name: 'More Info', icon: 'info', first: true,
                run: () => { window.location.hash = latest.current.details; }
            } : null)),
            canMark ? registerCardMenuItem(({ itemId: id, element }) => Promise.resolve(ours(element, id) ? {
                id: 'jfmod-more-markPlayed', name: watchedLabel({ ...item.UserData, Played: latest.current.played }), icon: 'check', first: true,
                run: () => latest.current.togglePlayed()
            } : null)) : null
        ];
        return () => removers.forEach(remove => {
            remove?.();
        });
    }, [on, itemId, canMark, item.UserData]);
};

/** ds.js Home hero and actbar, supplied by HomeHero's existing choice/play logic. */
const HeroBody: FC<Props> = ({ item, backdrop, overview, details, onPlay, error }) => {
    const device = useContext(DesignContext);
    const { api, user, serverId } = useApi();
    const queryClient = useQueryClient();
    const played = useTogglePlayedMutation();
    const runPlayed = usePlayedAction();
    const favorite = useToggleFavoriteMutation();
    const shown = useShownUserData(item.Id, item.UserData?.Played, item.UserData?.IsFavorite);
    const [height, setHeight] = useState(heroHeight);
    useLayoutEffect(() => {
        // Only a width change counts: iOS Safari resizes the window's height each time its toolbar hides or shows during a
        // scroll, and following that made the hero, and everything under it, jump while scrolling.
        let width = window.innerWidth;
        const resize = () => {
            if (window.innerWidth === width) return;
            width = window.innerWidth;
            setHeight(heroHeight());
        };
        window.addEventListener('resize', resize);
        return () => window.removeEventListener('resize', resize);
    }, []);
    setCardData([item as ItemDto], { serverId });
    const toggle = async (kind: 'played' | 'favorite') => {
        if (!item.Id) return;
        const itemId = item.Id;
        const isPlayed = shown.played;
        const isFavorite = shown.favorite;
        const change = async () => {
            shown.show(kind, kind === 'played' ? !isPlayed : !isFavorite);
            if (kind === 'played') await played.mutateAsync({ itemId, isPlayed });
            else await favorite.mutateAsync({ itemId, isFavorite });
            await queryClient.invalidateQueries({ queryKey: ['JellyfinMod', api?.basePath, user?.Id] });
            await queryClient.invalidateQueries({ queryKey: ['User', user?.Id] });
        };
        try {
            if (kind === 'played') await runPlayed({ ...item, UserData: { ...item.UserData, Played: isPlayed } }, change);
            else await change();
        } catch (failure) {
            shown.reset();
            console.error(failure);
        }
    };
    const data = getDataAttributes({ action: ItemAction.Menu, itemId: item.Id, itemServerId: serverId, itemType: item.Type,
        itemMediaType: item.MediaType, itemIsFolder: item.IsFolder, itemUserData: item.UserData });
    const title = item.Type === 'Episode' ? item.SeriesName || item.Name : item.Name;
    // As the title page's main button: Resume while part-way, and an episode by its code (the user, 2026-11-25).
    const playLabel = [playWord(item), item.Type === 'Episode' && episodeCode(item.ParentIndexNumber, item.IndexNumber)].filter(Boolean).join(' ');
    // S · split row (the user, 2026-11-28): Play and its time in one glass, More Info and the round actions in a second; the time is
    // what Play plays, a movie's or an episode's (a series' Play picks its episode later, so it has none). Beside Play on a computer,
    // the TV and a tablet; inside it on a phone, where only ♥ and ⋮ stay beside it and More Info and Mark Played go to More.
    const split = device === 'phone' ? 'inside' : 'stack';
    const inside = split === 'inside';
    // A series' Play starts an episode the hero does not know: its glass holds Play alone, as Netflix's banner does (the user, 2026-11-30).
    const timed = item.Type === 'Movie' || item.Type === 'Episode';
    const ticks = timed ? item.RunTimeTicks : undefined;
    const text = useRef<HTMLDivElement>(null);
    useInsideFit(text, inside);
    useHeroMenuItems(inside, item, details, shown.played, () => {
        void toggle('played');
    });
    const label = inside ? <span className='epc'><b>{playLabel}</b><PlaySmall ticks={ticks} position={resumeTicks(item)} /></span> : playLabel;
    // Resume shows where it stopped, as the title page's Play does (the user, 2026-11-26).
    const play = <Action icon='play' label={label} title={playLabel} onClick={onPlay}>
        <PlayFill percent={playPercent(item)}><Icon name='play' />{label}</PlayFill></Action>;
    const actions = <>
        {device !== 'phone' && <a className='txt focusable' href={details}>More Info</a>}
        {!inside && itemHelper.canMarkPlayed(item) && <Action icon='check' title={watchedLabel({ ...item.UserData, Played: shown.played })} pressed={shown.played}
            onClick={() => { void toggle('played'); }} />}
        {itemHelper.canRate(item) && <Action icon='heart' title={shown.favorite ? 'Favorite' : 'Add to Favorites'} pressed={shown.favorite}
            onClick={() => { void toggle('favorite'); }} />}
        <span {...data} className='itemAction' data-action={ItemAction.Menu} data-jfmod-hero-more={inside ? '' : undefined}><Action icon='more' title='More' onClick={() => undefined} /></span>
    </>;
    // The text draws as soon as the hero is chosen and the backdrop fades in under it once it has loaded (the TV, ip.6; tvResponse.scss).
    const loaded = useLoaded(backdrop, device === 'tv');
    const hero = useRef<HTMLDivElement>(null);
    useBackdropTurn(hero, device === 'tv' && !loaded);
    // The TV's focus scrolling would centre Play and take the bar off the top of the page: the hero stays at the page's top.
    const holdTop = device === 'tv' ? { 'data-scroll-mode-y': 'custom', onFocusCapture: () => window.scrollTo(0, 0) } : {};
    return <div ref={hero} className={'hero2 onart' + (device === 'tv' ? ' jfmod-heroFade' : '') + (loaded ? ' jfmod-heroIn' : '')} data-jfmod-hero-id={item.Id} data-jfmod-detail-href={details} {...holdTop} style={{ height }}>
        <div className='pic' style={{ backgroundImage: `url("${backdrop}")` }} /><div className='scrim' /><div className='foot' />
        <div className='herotext' ref={text}>
            <h1 id='jfmod-homeHero-title'>{device === 'phone' ? <a href={details}>{title}</a> : title}</h1>
            <div className='meta'>
                {item.Type === 'Episode' && <span data-jfmod-hero-episode>{itemHelper.getDisplayName(item)}</span>}
                {item.ProductionYear && <span>{item.ProductionYear}</span>}
                {!!item.RunTimeTicks && <span>{datetime.getDisplayDuration(item.RunTimeTicks)}</span>}
                {item.OfficialRating && <span className='badge'>{item.OfficialRating}</span>}
                {/* The ratings take their own line under the words, as on the title head (ds.t13). */}
                {api && user?.Id && item.Id && <span className='jfmod-metaRatings'><NativeRatingsLine key={item.Id} api={api} userId={user.Id} itemId={item.Id}
                    title={Promise.resolve(nativeRatingTitle(item))} knownType={item.Type} itemType={Promise.resolve(item.Type ?? undefined)} /></span>}
            </div>
            {overview && <p>{overview}</p>}
            <ItemsContainer isPlain className={'actbar focuscontainer-x jfmod-split' + (inside ? ' jfmod-inside' : '')}>
                <div className={'jfmod-glP glassy' + (timed ? '' : ' nf')}>{play}{!inside && timed && <PlayTime ticks={ticks} position={resumeTicks(item)} />}</div>
                <div className='jfmod-glA glassy'>{actions}</div>
            </ItemsContainer>
            {error && <p role='status'>{error} <a href={details}>More Info</a></p>}
        </div>
    </div>;
};

export const Hero: FC<Props> = props => <Root><HeroBody {...props} /></Root>;
