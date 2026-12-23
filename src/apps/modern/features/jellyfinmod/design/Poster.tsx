import React, { type FC, type ReactNode, useState } from 'react';
import { Icon, type IconName } from './Icon';
import { useImageReveal } from './imageReveal';

/**
 * A real lazy image in the mockup's stable ratio box. With `frame`, it stands in a box of that class, which holds the children and
 * takes the waiting class too (a list's still: CSS cannot style a parent on webOS 6, which has no `:has`). `decoding='async'`
 * lets a frame be drawn before the picture is decoded: an episode card arriving in a moving row (TVR31). A picture that is
 * slow to come has its BlurHash `blur` in its place (`imageReveal.ts`).
 */
export const Poster: FC<{ src?: string; blur?: string | null; icon?: IconName; className?: string; frame?: string; decoding?: 'async'; children?: ReactNode }> = ({ src, blur, icon = 'movie', className = 'post', frame, decoding, children }) => {
    const [failed, setFailed] = useState<string>();
    const [loaded, setLoaded] = useState<string>();
    // `jfmod-postWait` while the picture is on its way: a title page draws no grey box for it (the user, 2026-11-26).
    const waiting = !!src && failed !== src && loaded !== src;
    const picture = useImageReveal(failed === src ? undefined : src, blur);
    const wait = waiting ? ' jfmod-postWait' : '';
    const image = src && failed !== src ?
        <img ref={picture} src={src} loading='lazy' decoding={decoding} alt='' onLoad={() => setLoaded(src)} onError={() => setFailed(src)} /> :
        <Icon name={icon} className='fallback' />;
    if (frame) return <div className={frame + wait}><span className={className + wait}>{image}</span>{children}</div>;
    return <span className={className + wait}>{image}{children}</span>;
};
