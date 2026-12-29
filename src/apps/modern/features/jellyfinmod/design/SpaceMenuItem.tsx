import Storage from '@mui/icons-material/Storage';
import { useQuery } from '@tanstack/react-query';
import React, { useEffect, type FC } from 'react';

import { useApi } from 'hooks/useApi';

import { getLibraryDisks } from '../api/modApi';
import { DISK_SPACE_ROUTE, formatDisk, listWords } from '../constants/diskSpace';
import { ListItemIcon, ListItemText, MenuItem } from './MenuPresentation';

/**
 * The profile menu's Free Up Space with a gauge for each library disk (approved by the user 2026-12-28), for administrators. The disks are read
 * once while the menu is closed, so it opens with them, and again whenever it opens.
 */
export const SpaceMenuItem: FC<{ open: boolean; onClick: () => void }> = ({ open, onClick }) => {
    const { api } = useApi();
    const { data: disks, refetch } = useQuery({
        queryKey: ['JellyfinMod', 'LibraryDisks', api?.basePath],
        queryFn: ({ signal }) => getLibraryDisks(api!, { signal }),
        enabled: !!api,
        // An older plugin has none: the item stands without its gauges.
        retry: false,
        staleTime: Infinity
    });
    useEffect(() => {
        if (open && api) void refetch();
    }, [api, open, refetch]);
    return <MenuItem className='jfmod-mspace' to={DISK_SPACE_ROUTE} onClick={onClick}>
        <ListItemIcon icon='storage'><Storage /></ListItemIcon>
        <ListItemText>Free Up Space</ListItemText>
        {disks?.map(disk => <span key={disk.mount} className={'jfmod-mdisk' + (disk.low ? ' low' : '')} title={'Holds ' + listWords(disk.libraries)}>
            <span className='n'>{disk.mount}</span>
            <span className='g'><i style={{ width: (disk.totalBytes - disk.freeBytes) / disk.totalBytes * 100 + '%' }} /></span>
            <b aria-label={formatDisk(disk.freeBytes) + ' free'}>{formatDisk(disk.freeBytes)}</b>
        </span>)}
    </MenuItem>;
};
