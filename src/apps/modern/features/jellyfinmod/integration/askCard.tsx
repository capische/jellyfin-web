import type { ReactNode } from 'react';

import dialogHelper from 'components/dialogHelper/dialogHelper';
import layoutManager from 'components/layoutManager';

import { mountDialog } from '../design/dialogHost';

/**
 * A question with an answer on each full-width button, over what it is about: the narrow dialog on the computer, a card on the TV and the
 * phone. Resolves to the answer chosen, or undefined when it was closed, once the dialog has left the history.
 */
export const askCard = <T, >(draw: (choose: (answer?: T) => () => void) => ReactNode): Promise<T | undefined> => {
    const host = dialogHelper.createDialog({ removeOnClose: true, scrollY: false, size: layoutManager.tv ? 'fullscreen' : undefined });
    let chosen: T | undefined;
    let closing = false;
    host.addEventListener('closing', () => {
        closing = true;
    });
    const close = () => {
        if (!closing) dialogHelper.close(host);
    };
    const choose = (answer?: T) => () => {
        if (!closing) chosen = answer;
        close();
    };
    mountDialog(host, draw(choose), close, false, undefined, 'jfmod-cardPortal');
    return dialogHelper.open(host).then(() => chosen);
};
