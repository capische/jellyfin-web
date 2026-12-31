import { createContext } from 'react';

/** A page the TV keeps ready out of sight (`KeptLibraries`); every other page is always shown. */
export const KeptPageContext = createContext({ kept: false, shown: true,
    /** Goes up each time the page starts again, as if just opened. */
    turn: 0 });
