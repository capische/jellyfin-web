import React, { type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import focusManager from 'components/focusManager';
import layoutManager from 'components/layoutManager';
import { getKeyName } from 'scripts/keyboardNavigation';
import { isBackKey } from '../shell/dpadModals';
import { Root } from './Root';

/** The route scope is removed before Dashboard/settings/setup paints. */
export const hasDesignPage = () => {
    const html = document.documentElement;
    // The legacy TV player hides the bar (the page's DS root); its dialogs still belong to the signed-in user shell.
    return html.classList.contains('jfmod-chrome') && (!!document.querySelector('.jfds') || html.classList.contains('jfmod-chromePlayer'));
};

/** A nested field list consumes Back before its dialog; only the top modal owns other keys. */
export const isTopDialog = (host: HTMLElement) => {
    const opened = document.querySelectorAll('.dialogContainer > .opened');
    return opened[opened.length - 1] === host;
};

/** Back to the dialog's opener. It can go while the dialog is open (a grab replaces Download): the TV's D-pad must not fall to the top bar. */
export const returnFocus = (opener: HTMLElement | null) => {
    if (opener?.isConnected) {
        focusManager.focus(opener);
    } else if (layoutManager.tv) {
        const page = document.querySelector<HTMLElement>('.mainAnimatedPage:not(.hide):not(.jfmod-away)');
        const action = page?.querySelector<HTMLElement>('.actbar .focusable');
        if (action) focusManager.focus(action);
        else focusManager.autoFocus(page);
    }
};

/** Keep dialogHelper's host, history, backdrop and focus scope;
replace only its contents. A menu's `intercept` takes keys first and answers whether it used them (the Subtitles
menu, SubtitleStyle.tsx, moves between its title line and rows, steps a style row and goes back one view on Back). `portal` is a
class for the layer the dialog stands on, as `Dialog`'s. */
export const mountDialog = (host: HTMLElement, children: ReactNode, close: () => void, menu = false, intercept?: (name: string) => boolean,
    portal?: string) => {
    host.className = 'focuscontainer hide jfmod-designDialogHost';
    host.dataset.designDialog = 'true';
    host.style.animation = 'none';
    const root = createRoot(host);
    const previous = document.activeElement as HTMLElement | null;
    let closing = false;
    const key = (event: KeyboardEvent) => {
        if (event.defaultPrevented) return;
        const name = getKeyName(event);
        if (closing) {
            // A second Back during the close animation must not also go back in history.
            if (isBackKey(name) && (isTopDialog(host) || !document.querySelector('.dialogContainer > .opened'))) {
                event.preventDefault();
                event.stopPropagation();
                event.stopImmediatePropagation();
            }
            return;
        }
        if (!isTopDialog(host)) return;
        if (intercept?.(name)) {
            event.preventDefault();
            event.stopPropagation();
            event.stopImmediatePropagation();
            return;
        }
        if (isBackKey(name)) {
            event.preventDefault();
            event.stopPropagation();
            event.stopImmediatePropagation();
            closing = true;
            close();
        } else if (menu && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(name)) {
            const items = focusManager.getFocusableElements(host);
            const step = name === 'ArrowUp' || name === 'ArrowLeft' ? -1 : 1;
            const index = items.indexOf(document.activeElement as HTMLElement);
            const next = items[(index + step + items.length) % items.length];
            if (next) {
                event.preventDefault();
                event.stopPropagation();
                focusManager.focus(next);
                next.scrollIntoView({ block: 'nearest' });
            }
        }
    };
    flushSync(() => root.render(<Root className={'dialogportal' + (menu ? ' sheetportal' : '') + (portal ? ' ' + portal : '')}>{children}</Root>));
    // OK on a menu's row is the menu's alone: with its controls hidden behind the menu, the TV player takes Enter on anything but a
    // button as Play / Pause (playback/video/index.js, onKeyDown). React's handlers run first, on the same host.
    if (menu) {
        host.addEventListener('keydown', event => {
            if (['Enter', ' '].includes(event.key)) event.stopPropagation();
        });
    }
    host.addEventListener('open', () => {
        document.addEventListener('keydown', key, true);
    }, { once: true });
    host.addEventListener('closing', () => {
        closing = true;
    }, { once: true });
    host.addEventListener('close', () => {
        closing = true;
        // These dialogs close at once: a double press of Back still means one Back.
        setTimeout(() => document.removeEventListener('keydown', key, true), 200);
        root.unmount();
        returnFocus(previous);
    }, { once: true });
};
