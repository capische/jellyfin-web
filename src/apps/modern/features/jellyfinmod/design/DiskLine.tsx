import React, { type FC } from 'react';

import { formatDisk, listWords, spacePath } from '../constants/diskSpace';
import type { DiskSpace } from '../types/diskSpace';

/** How full a disk is, as a hairline bar (`className` sets its size). */
export const DiskBar: FC<{ disk: DiskSpace; className: string }> = ({ disk, className }) => {
    const used = (disk.totalBytes - disk.freeBytes) / disk.totalBytes * 100;
    return <span className={className} role='meter' aria-label='Disk used' aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(used)}>
        <i style={{ width: used + '%' }} />
    </span>;
};

/** The Queue page's disk line, beside its title: the bar, used, free, and what the queue still has to download. */
export const DiskLine: FC<{ disk: DiskSpace; isAdmin: boolean; onOpen: () => void }> = ({ disk, isAdmin, onOpen }) =>
    <div className='jfmod-disk' title={disk.libraries.length ? 'The disk that holds ' + listWords(disk.libraries) : undefined}>
        <DiskBar disk={disk} className='jfmod-dbar' />
        <span className='jfmod-fig'><b>{formatDisk(disk.totalBytes - disk.freeBytes)}</b> used <i>·</i> <b>{formatDisk(disk.freeBytes)}</b> free
            {disk.toDownloadBytes > 0 && <> <i>·</i> {formatDisk(disk.toDownloadBytes)} to download</>}</span>
        {isAdmin && disk.downloads && <a className='lnk focusable' href={'#' + spacePath()} onClick={onOpen}>Free Up Space</a>}
    </div>;
