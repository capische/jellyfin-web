import React, { type FC, type ReactNode, useState } from 'react';
import { Icon, type IconName } from './Icon';

/** A real lazy image in the mockup's stable ratio box. */
export const Poster: FC<{ src?: string; icon?: IconName; className?: string; children?: ReactNode }> = ({ src, icon = 'movie', className = 'post', children }) => {
    const [failed, setFailed] = useState<string>();
    const [loaded, setLoaded] = useState<string>();
    // `jfmod-postWait` while the picture is on its way: a title page draws no grey box for it (the user, 2026-11-26).
    const waiting = !!src && failed !== src && loaded !== src;
    return <span className={className + (waiting ? ' jfmod-postWait' : '')}>{src && failed !== src ?
        <img src={src} loading='lazy' alt='' onLoad={() => setLoaded(src)} onError={() => setFailed(src)} /> :
        <Icon name={icon} className='fallback' />}{children}</span>;
};
