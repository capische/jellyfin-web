import React, { type FC } from 'react';

import { formatDisk, listWords, spaceLeft, spacePath } from '../constants/diskSpace';
import type { DiskSpace } from '../types/diskSpace';

/** How full a disk is, as a hairline bar (`className` sets its size); with `queue`, paler, what the queue will still fill. */
export const DiskBar: FC<{ disk: DiskSpace; className: string; queue?: boolean }> = ({ disk, className, queue }) => {
    const used = (disk.totalBytes - disk.freeBytes) / disk.totalBytes * 100;
    // More than fits is drawn as a full bar.
    const coming = Math.min(disk.toDownloadBytes / disk.totalBytes * 100, 100 - used);
    return <span className={className} role='meter' aria-label='Disk used' aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(used)}>
        <i style={{ width: used + '%' }} />
        {queue && <i className='q' style={{ width: coming + '%' }} />}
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

/** The Queue page's right half on the computer (approved by the user 2026-12-28): the same facts as its line, with a bar to read them from. */
export const DiskPanel: FC<{ disk: DiskSpace; isAdmin: boolean; onOpen: () => void }> = ({ disk, isAdmin, onOpen }) =>
    <div className='jfmod-diskPanel' title={disk.libraries.length ? 'The disk that holds ' + listWords(disk.libraries) : undefined}>
        <div className='top'><b>{formatDisk(disk.freeBytes)} free</b>
            {isAdmin && disk.downloads && <a className='lnk focusable' href={'#' + spacePath()} onClick={onOpen}>Free Up Space</a>}</div>
        <DiskBar disk={disk} className='jfmod-gbar' queue />
        <div className='fig'><span><b>{formatDisk(disk.totalBytes - disk.freeBytes)}</b> used of {formatDisk(disk.totalBytes)}</span>
            {disk.toDownloadBytes > 0 && <span>{formatDisk(disk.toDownloadBytes)} to download</span>}</div>
    </div>;

/** The release picker's disk line, at its status line's end (approved by the user 2026-12-28): what a new download may take. */
export const PickerDisk: FC<{ disk: DiskSpace; onOpen: () => void }> = ({ disk, onOpen }) => <div className='jfmod-disk'>
    <DiskBar disk={disk} className='jfmod-dbar' queue />
    <span className='jfmod-fig'><b>{formatDisk(disk.totalBytes - disk.freeBytes)}</b> used <i>·</i> <b>{formatDisk(spaceLeft(disk))}</b> free
        {disk.toDownloadBytes > 0 && ' after the queue'}</span>
    <button type='button' className='lnk focusable' onClick={onOpen}>Free Up Space</button>
</div>;
