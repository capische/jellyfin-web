import React, { type FC, type ReactNode, useContext, useEffect, useRef, useState } from 'react';
import { DesignContext } from './Root';
import type { IconName } from './Icon';
import { GRACE_MS, useBackdropTurn } from './imageReveal';
import { Poster } from './Poster';

/**
 * ds.t20, round 7d (the user, 2026-11-17; workspace reviews/fable-design-review/mockup/series7-bg.html?fit=screen&scrim=after2):
 * the hero of a computer's and the TV's series and movie pages. No poster beside the head: the Backdrop, top-anchored, covers a
 * box from 23.6 % of the width to the right edge, its left edge melting into the blurred copy (the art ground). With no Backdrop
 * the poster is the blurred ground and stands whole on the right, as tall as the column. The column's upper block and its
 * reading block each carry a plate (`jfmod-up`, `jfmod-rd`, titleTop.scss).
 */
const isHeld = (url: string) => {
    const image = new Image();
    image.src = url;
    return image.complete;
};

/** Whether a picture has loaded (or failed), for a backdrop that fades in when it arrives (Instant pages, ip.5; Home's hero, ip.6). */
export const useLoaded = (url: string | undefined, on: boolean) => {
    // A picture the browser holds already (the preload's, or the first frame's) shows with the first paint.
    const [loaded, setLoaded] = useState(() => (on && url && isHeld(url) ? url : undefined));
    useEffect(() => {
        if (!on || !url) return;
        const image = new Image();
        let live = true;
        const show = () => {
            if (live) setLoaded(url);
        };
        // Decoded before it fades in, so the fade does not wait on it.
        image.onload = () => {
            image.decode().then(show, show);
        };
        image.onerror = show;
        image.src = url;
        return () => {
            live = false;
            image.onload = image.onerror = null;
        };
    }, [url, on]);
    return !!url && loaded === url;
};

/** When each backdrop on its way was first waited for: the finished page goes on from its first frame's wait. */
const asked = new Map<string, number>();
const waited = (url: string) => performance.now() - (asked.get(url) ?? performance.now());

/** Whether a backdrop is late, by the cards' rule: one here before `GRACE_MS` shows as it comes, with no blur and no fade. */
const useLate = (url: string | undefined, waiting: boolean) => {
    const [late, setLate] = useState(() => (url && waiting && waited(url) >= GRACE_MS ? url : undefined));
    useEffect(() => {
        if (!url) return;
        if (!waiting) {
            asked.delete(url);
            return;
        }
        if (!asked.has(url)) asked.set(url, performance.now());
        const timer = setTimeout(() => {
            if (!isHeld(url)) setLate(url);
        }, GRACE_MS - waited(url));
        return () => clearTimeout(timer);
    }, [url, waiting]);
    return !!url && late === url;
};

/**
 * `blur` (a picture of a few pixels) stands in for a backdrop on its way: under it while it fades in, then gone (the user,
 * 2026-12-22).
 */
const Hero: FC<{ art?: string; blur?: string; poster?: string; name: ReactNode; pill: ReactNode; children: ReactNode; reading?: ReactNode; fade?: boolean }> = ({ art, blur, poster, name, pill, children, reading, fade }) => {
    const ref = useRef<HTMLDivElement>(null);
    const ground = art || poster;
    const loaded = useLoaded(ground, !!fade);
    const late = useLate(ground, !!fade && !loaded);
    useBackdropTurn(ref, late && !!art && !loaded);
    // The picture the blurred one has made room for; one the browser held already never has it.
    const [cleared, setCleared] = useState(loaded ? art : undefined);
    const blurred = late && art && cleared !== art ? blur : undefined;
    let fading = late ? ' jfmod-heroFade' : '';
    // Said of a picture in time too, which it changes nothing for: the page's build waits for it (`pictureShown` in titleFirst.tsx).
    if (fade && loaded) fading += ' jfmod-heroIn';
    return <div ref={ref} className={'ground onart jfmod-hero' + (art ? '' : ' jfmod-heroPlain') + fading}>
        <div className='jfmod-heroArt'>
            {blurred && <div className='jfmod-heroBlurGround' style={{ backgroundImage: `url("${blurred}")` }} />}
            <div className='art' style={ground ? { backgroundImage: `url("${ground}")` } : undefined} />
            {blurred && <div className='jfmod-heroBox jfmod-heroBlur' onTransitionEnd={() => setCleared(art)}>
                <div className='jfmod-heroPic' style={{ backgroundImage: `url("${blurred}")` }} /></div>}
            {art && <div className='jfmod-heroBox'><div className='jfmod-heroPic' style={{ backgroundImage: `url("${art}")` }} /></div>}
            <div className='jfmod-heroScrim' />
        </div>
        <div className='dhead jfmod-titleHead'>
            <div className='col'>
                {!art && poster && <img className='jfmod-heroPoster' src={poster} alt='' />}
                <div className='jfmod-up'>{name}{pill}{children}</div>
                {reading && <div className='jfmod-rd'>{reading}</div>}
            </div>
        </div>
    </div>;
};

/** ds.js head/ground: phone puts the pill and copy outside the centred poster/name block. */
export const Head: FC<{ art?: string; blur?: string; poster?: string; posterBlur?: string; title: ReactNode; lines: ReactNode; pill: ReactNode; children: ReactNode; wide?: boolean; icon?: IconName; titleTop?: boolean; hero?: boolean; reading?: ReactNode; fade?: boolean }> = ({ art, blur, poster, posterBlur, title, lines, pill, children, wide, icon, titleTop, hero, reading, fade }) => {
    const phone = useContext(DesignContext) === 'phone';
    const name = <><h1 className='itemName'>{title}</h1>{lines}</>;
    if (hero) return <Hero art={art} blur={blur} poster={poster} name={name} pill={pill} reading={reading} fade={fade}>{children}</Hero>;
    const image = <div className={'poster' + (wide ? ' wide' : '')}><Poster src={poster} blur={posterBlur} icon={icon ?? (wide ? 'tv' : 'movie')} /></div>;
    // This backdrop is blurred by its own filter: the stand-in lies under it, and the picture covers it when it comes.
    const ground = blur ? { backgroundImage: `url("${art}"), url("${blur}")`, backgroundSize: 'cover, 100% 100%' } : { backgroundImage: `url("${art}")` };
    return <div className='ground onart'>
        <div className='art' style={art ? ground : undefined} /><div className='fade' />
        <div className={'dhead' + (titleTop ? ' jfmod-titleHead' : '')}>{image}{phone ? name : <div className='col'>{name}{pill}{children}</div>}</div>
        {phone && <>{pill}<div className='pad primary' style={{ paddingLeft: '5%', paddingRight: '5%' }}>{children}</div></>}
    </div>;
};
