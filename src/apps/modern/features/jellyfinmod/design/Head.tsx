import React, { type FC, type ReactNode, useContext, useEffect, useState } from 'react';
import { DesignContext } from './Root';
import type { IconName } from './Icon';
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
        image.onload = image.onerror = () => setLoaded(url);
        image.src = url;
        return () => {
            image.onload = image.onerror = null;
        };
    }, [url, on]);
    return !!url && loaded === url;
};

const Hero: FC<{ art?: string; poster?: string; name: ReactNode; pill: ReactNode; children: ReactNode; reading?: ReactNode; fade?: boolean }> = ({ art, poster, name, pill, children, reading, fade }) => {
    const ground = art || poster;
    const loaded = useLoaded(ground, !!fade);
    let fading = fade ? ' jfmod-heroFade' : '';
    if (fade && loaded) fading += ' jfmod-heroIn';
    return <div className={'ground onart jfmod-hero' + (art ? '' : ' jfmod-heroPlain') + fading}>
        <div className='jfmod-heroArt'>
            <div className='art' style={ground ? { backgroundImage: `url("${ground}")` } : undefined} />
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
export const Head: FC<{ art?: string; poster?: string; title: ReactNode; lines: ReactNode; pill: ReactNode; children: ReactNode; wide?: boolean; icon?: IconName; titleTop?: boolean; hero?: boolean; reading?: ReactNode; fade?: boolean }> = ({ art, poster, title, lines, pill, children, wide, icon, titleTop, hero, reading, fade }) => {
    const phone = useContext(DesignContext) === 'phone';
    const name = <><h1 className='itemName'>{title}</h1>{lines}</>;
    if (hero) return <Hero art={art} poster={poster} name={name} pill={pill} reading={reading} fade={fade}>{children}</Hero>;
    const image = <div className={'poster' + (wide ? ' wide' : '')}><Poster src={poster} icon={icon ?? (wide ? 'tv' : 'movie')} /></div>;
    return <div className='ground onart'>
        <div className='art' style={art ? { backgroundImage: `url("${art}")` } : undefined} /><div className='fade' />
        <div className={'dhead' + (titleTop ? ' jfmod-titleHead' : '')}>{image}{phone ? name : <div className='col'>{name}{pill}{children}</div>}</div>
        {phone && <>{pill}<div className='pad primary' style={{ paddingLeft: '5%', paddingRight: '5%' }}>{children}</div></>}
    </div>;
};
