import { MutableRefObject, useLayoutEffect, useRef, useState } from 'react';
import useResizeObserver from '@react-hook/resize-observer';
import ResizeObserver from 'resize-observer-polyfill';

import layoutManager from 'components/layoutManager';

interface Size {
    width: number;
    height: number;
}

export default function useElementSize<
    T extends HTMLElement = HTMLDivElement
>(): [MutableRefObject<T | null>, Size] {
    const target = useRef<T | null>(null);
    const [size, setSize] = useState<Size>({
        width: 0,
        height: 0
    });

    useLayoutEffect(() => {
        // JellyfinMod: the observer's first call has it in the same frame; asking here lays a TV's whole page out for each row.
        if (!layoutManager.tv) target.current && setSize(target.current.getBoundingClientRect());
    }, [target]);

    useResizeObserver(
        target,
        (entry) => setSize(entry.contentRect),
        { polyfill: ResizeObserver }
    );

    return [target, size];
}
