import React, { type FC, useEffect, useState } from 'react';
import ReleasePickerDialog, { type ReleasePickerProps } from '../components/ReleasePickerDialog';
import { getDownloadClientLink } from '../api/modApi';
import { Root } from './Root';

const NAMES_KEY = 'jfmod-releaseNames';
const readNames = () => {
    try {
        return localStorage.getItem(NAMES_KEY) === '1';
    } catch {
        return false;
    }
};
/** The picker's window: what is kept across its searches (Show Names, the download client's link), and what it is for, announced. */
export const ReleasePicker: FC<Omit<ReleasePickerProps, 'names' | 'onNames' | 'client'>> = props => {
    const [names, setNames] = useState(readNames);
    const [client, setClient] = useState<{ name: string; openUrl: string } | null>(null);
    useEffect(() => {
        let live = true;
        getDownloadClientLink(props.api).then(value => {
            if (live) setClient(value);
        }).catch(() => undefined);
        return () => {
            live = false;
        };
    }, [props.api]);
    const toggle = () => {
        setNames(current => {
            try {
                localStorage.setItem(NAMES_KEY, current ? '0' : '1');
            } catch { /* A browser without storage forgets the choice. */ }
            return !current;
        });
    };
    return <Root className='dialogportal jfmod-pickerPortal'>
        <div data-ds-dialog='' className='dialog pickerDialog' role='dialog' aria-modal='true' aria-label={props.intent === 'addVersion' ? 'Get Another Quality' : 'Get a Release'}>
            <ReleasePickerDialog {...props} names={names} onNames={toggle} client={client} />
        </div>
    </Root>;
};
