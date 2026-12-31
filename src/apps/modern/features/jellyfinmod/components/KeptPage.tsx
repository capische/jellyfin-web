import classNames from 'classnames';
import React, { type FC, type PropsWithChildren, useContext, useEffect, useLayoutEffect, useRef } from 'react';

import type { PageProps } from 'components/Page';
import viewManager from 'components/viewManager/viewManager';

import { KeptPageContext } from '../utils/keptPage';

import './keptPage.scss';

/** What upstream's `Page` tells the shell as it mounts, in its order. */
const SHOWN = ['viewbeforeshow', 'pagebeforeshow', 'viewshow', 'pageshow'];

/** Upstream's `Page` for a page the TV keeps (`KeptLibraries`): it hides the view on screen and tells the shell each time it is shown. */
export const KeptPage: FC<PropsWithChildren<PageProps>> = ({ children, id, className, title, backDropType }) => {
    const { shown } = useContext(KeptPageContext);
    const element = useRef<HTMLDivElement>(null);

    useLayoutEffect(() => {
        const page = element.current;
        page?.toggleAttribute('inert', !shown);
        // The browser lets go of the focus in it only later: until then the page that opens takes it for the viewer's own choice.
        if (!shown && document.activeElement instanceof HTMLElement && page?.contains(document.activeElement)) document.activeElement.blur();
    }, [shown]);

    useEffect(() => {
        if (!shown) return;
        viewManager.hideView();
        const detail = { isRestored: false, options: { enableMediaControl: true, supportsThemeMedia: false } };
        for (const name of SHOWN) element.current?.dispatchEvent(new CustomEvent(name, { bubbles: true, cancelable: false, detail }));
    }, [shown]);

    return <div ref={element} id={id} data-role='page' data-title={title} data-backbutton data-menubutton={false} data-backdroptype={backDropType?.join(',')}
        className={classNames('page', { backdropPage: backDropType?.length, 'jfmod-keptAway': !shown }, className)}>{children}</div>;
};
