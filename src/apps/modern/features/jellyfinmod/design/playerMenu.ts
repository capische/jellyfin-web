import actionsheet, { type Options } from 'components/actionSheet/actionSheet';
import { hasDesignPage } from './dialogHost';

const BACK = 'jfds-back';

/** P.menus' player sublist: Back reopens the existing controller, with its original options. */
export const playerSubmenu = (options: Options, name: string, parent: () => Promise<unknown>): Promise<unknown> => {
    if (!hasDesignPage()) return actionsheet.show(options);
    // Dismissal reopens the parent without replaying any old submenu selection after that parent finishes.
    const back = () => parent().then(() => null);
    return actionsheet.show({ ...options, titleButton: { id: BACK, title: name, icon: 'arrow_back' } }).then(id => {
        if (id === BACK || id === null) return back();
        return id;
    }, back);
};
