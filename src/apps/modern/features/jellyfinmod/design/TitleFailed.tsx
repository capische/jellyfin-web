import React, { type FC } from 'react';

import { Root } from './Root';

/** A title's page whose item the server did not give, or has no more (ip.62), in the words and look of Shows and Movies (`LibraryItems.tsx`). */
export const TitleFailed: FC<{ gone: boolean; retry: () => void }> = ({ gone, retry }) => <Root>
    <div className='empty' role='alert'><h3>{gone ? 'This title is no longer in the library' : 'Unable to load this title'}</h3>
        {gone ? <p>Its files were removed, or it was replaced.</p> : <p>The server did not answer. Try again in a moment.</p>}
        {gone ? <a className='btn focusable' href='#/home'>Open Home</a> : <button type='button' className='btn focusable' onClick={retry}>Retry</button>}</div>
</Root>;
