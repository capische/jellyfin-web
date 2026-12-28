import { useLayoutEffect } from 'react';

/** The root marker reaches body portals, and is removed before an excluded route paints. */
export const useChromeScope = (enabled: boolean, art: boolean, player: boolean) => {
    useLayoutEffect(() => {
        if (!enabled) return;
        const root = document.documentElement;
        root.classList.add('jfmod-chrome');
        root.classList.toggle('jfmod-chromeArt', art);
        root.classList.toggle('jfmod-chromePlayer', player);
        // The browser's own video, not a native player's: asked once here, as `:has()` on <html> would ask at every change from then on (ip.38).
        root.classList.toggle('jfmod-chromePageVideo', player && !!document.querySelector('.videoPlayerContainer'));

        // Some upstream menus express selection only with an icon, rather than aria-selected.
        // Keep that source of truth; add the presentation hook without changing their controls.
        const markCurrent = () => {
            document.querySelectorAll<HTMLElement>('.MuiMenuItem-root').forEach(row => {
                row.classList.toggle('jfmod-currentChoice', !!row.querySelector(
                    '[data-testid="CheckIcon"], [data-testid="ArrowUpwardIcon"], [data-testid="ArrowDownwardIcon"]'
                ));
            });
        };
        markCurrent();
        // Only what a menu brings or changes: every element added anywhere asked the whole page for menus (ip.43).
        const ofMenu = ({ target, addedNodes }: MutationRecord) => !!(target as Element).closest('.MuiPopover-root')
            || Array.from(addedNodes).some(node => node instanceof Element && !!node.querySelector('.MuiMenuItem-root'));
        const observer = new MutationObserver(records => {
            if (records.some(ofMenu)) markCurrent();
        });
        observer.observe(document.body, { childList: true, subtree: true });
        return () => {
            observer.disconnect();
            root.classList.remove('jfmod-chrome', 'jfmod-chromeArt', 'jfmod-chromePlayer', 'jfmod-chromePageVideo');
            document.querySelectorAll('.jfmod-currentChoice').forEach(row => {
                row.classList.remove('jfmod-currentChoice');
            });
        };
    }, [enabled, art, player]);
};
