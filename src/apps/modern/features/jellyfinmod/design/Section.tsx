import React, { type FC, type PropsWithChildren, type ReactNode } from 'react';
import ItemsContainer from 'elements/emby-itemscontainer/ItemsContainer';
import Scroller from './scroller/Scroller';
import type { QueryKey } from '@tanstack/react-query';
import { usePicturesAhead } from './usePicturesAhead';
import { RowRefreshContext, useRowMotion } from './useRowMotion';

/**
 * ds.js sect/rowt; the scroller and command container supply behavior only. `pending` marks a row whose cards are not final yet
 * (still being read, or read again), for Home's focus restore: a card missing from such a row may still arrive (homeTab.ts).
 */
export const Section: FC<PropsWithChildren<{ title: ReactNode; name?: string; queryKey?: QueryKey; reload?: () => void; motionIds?: string[]; motionReady?: boolean; pending?: boolean }>> = ({ title, name, children, queryKey, reload, motionIds, motionReady, pending }) => {
    const motion = useRowMotion(children, motionIds, motionReady);
    usePicturesAhead(motion.root);
    return <RowRefreshContext.Provider value={motion.refresh}><div ref={motion.root} className='sect plain' data-ds-section={name}
        data-jfmod-row-pending={pending ? '' : undefined} hidden={motionIds?.length === 0 && !motion.active}>
        <h2 className='rowt'>{title}</h2>
        <Scroller className='ds-rowframe' isCenterFocusEnabled isAllowNativeSmoothScrollEnabled>
            <ItemsContainer isPlain className='rowx scrollSlider focuscontainer-x' queryKey={queryKey} reloadItems={reload}>{motion.content}</ItemsContainer>
        </Scroller>
    </div></RowRefreshContext.Provider>;
};
