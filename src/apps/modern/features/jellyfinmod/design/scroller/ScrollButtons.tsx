// JellyfinMod: upstream's former elements/emby-scrollbuttons/ScrollButtons.tsx with the mod's changes, kept here for the mod's rows after
// upstream replaced it with a swiper scroller (ef0d29f20b, 2026-11-16).
import React, { type FC, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { DesignContext } from 'apps/modern/features/jellyfinmod/design/Root';
import { Action } from 'apps/modern/features/jellyfinmod/design/Action';
import scrollerFactory from 'lib/scroller';
import globalize from 'lib/globalize';
import IconButton from 'elements/emby-button/IconButton';
import 'elements/emby-scrollbuttons/emby-scrollbuttons.scss';
import { ScrollDirection, scrollerItemSlideIntoView } from 'elements/emby-scrollbuttons/utils';

interface ScrollButtonsProps {
    scrollerFactoryRef: React.MutableRefObject<scrollerFactory | null>;
    scrollState: {
        scrollSize: number;
        scrollPos: number;
        scrollWidth: number;
    }
}

const ScrollButtons: FC<ScrollButtonsProps> = ({ scrollerFactoryRef, scrollState }) => {
    const design = useContext(DesignContext);
    const [localeScrollPos, setLocaleScrollPos] = useState<number>(0);
    const scrollButtonsRef = useRef<HTMLDivElement>(null);

    const onScrollButtonClick = useCallback((direction: ScrollDirection) => {
        scrollerItemSlideIntoView({
            direction,
            scroller: scrollerFactoryRef.current,
            scrollState
        });
    }, [scrollState, scrollerFactoryRef]);

    const triggerScrollLeft = useCallback(() => onScrollButtonClick(ScrollDirection.LEFT), [ onScrollButtonClick ]);
    const triggerScrollRight = useCallback(() => onScrollButtonClick(ScrollDirection.RIGHT), [ onScrollButtonClick ]);

    useEffect(() => {
        const parent = scrollButtonsRef.current?.parentNode as HTMLDivElement;
        parent.classList.add('emby-scroller-container');

        let localeAwarePos = scrollState.scrollPos;
        if (globalize.getIsElementRTL(scrollButtonsRef.current)) {
            localeAwarePos *= -1;
        }
        setLocaleScrollPos(localeAwarePos);
    }, [scrollState.scrollPos]);

    if (design) {
        return <div ref={scrollButtonsRef} className='emby-scrollbuttons'>
            <div className='actbar static glassy'>
                <Action icon='prev' title='Previous' onClick={triggerScrollLeft} disabled={localeScrollPos <= 0} />
                <Action icon='nextp' title='Next' onClick={triggerScrollRight}
                    disabled={scrollState.scrollWidth > 0 && localeScrollPos + scrollState.scrollSize >= scrollState.scrollWidth} />
            </div>
        </div>;
    }

    return (
        <div ref={scrollButtonsRef} className='emby-scrollbuttons padded-right'>

            <IconButton
                type='button'
                className='emby-scrollbuttons-button btnPrev'
                onClick={triggerScrollLeft}
                icon='chevron_left'
                disabled={localeScrollPos <= 0}
            />

            <IconButton
                type='button'
                className='emby-scrollbuttons-button btnNext'
                onClick={triggerScrollRight}
                icon='chevron_right'
                disabled={scrollState.scrollWidth > 0 && localeScrollPos + scrollState.scrollSize >= scrollState.scrollWidth}
            />
        </div>
    );
};

export default ScrollButtons;

