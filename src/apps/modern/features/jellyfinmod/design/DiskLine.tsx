import React, { type FC } from 'react';

import { formatSize } from '../components/ReleaseRowParts';
import { formatDisk, listWords, spaceLeft, spacePath, spaceShort } from '../constants/diskSpace';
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

/** The Queue page's disk card on the computer (approved by the user 2026-12-28): the same facts as its line, with a bar to read them from. */
export const DiskPanel: FC<{ disk: DiskSpace; isAdmin: boolean; onOpen: () => void }> = ({ disk, isAdmin, onOpen }) =>
    <div className='jfmod-qcard' title={disk.libraries.length ? 'The disk that holds ' + listWords(disk.libraries) : undefined}>
        <div className='top'><b>{formatDisk(disk.freeBytes)} free</b>
            {isAdmin && disk.downloads && <a className='lnk focusable' href={'#' + spacePath()} onClick={onOpen}>Free Up Space</a>}</div>
        <DiskBar disk={disk} className='jfmod-gbar' queue />
        <div className='fig'><span><b>{formatDisk(disk.totalBytes - disk.freeBytes)}</b> used of {formatDisk(disk.totalBytes)}</span>
            {disk.toDownloadBytes > 0 && <span>{formatDisk(disk.toDownloadBytes)} to download</span>}</div>
    </div>;

/**
 * What a release does to the disk downloads land on (ip.58): what is free after it or how much it lacks, over a bar of the free space
 * alone: what the queue still has to fetch, this release, then what remains. `disk` undefined is not known yet, and draws nothing;
 * `size` undefined is no release, null one that does not say.
 */
export const DiskEffect: FC<{ disk: DiskSpace | null | undefined; size: number | null | undefined }> = ({ disk, size }) => {
    if (!disk?.downloads) return <div className='jfmod-effect'><div className='fig'>{disk !== undefined && <span className='quiet'>Disk space not read</span>}</div></div>;
    const short = spaceShort(size ?? 0, disk);
    const share = (bytes: number) => Math.min(100, bytes / Math.max(1, disk.freeBytes) * 100) + '%';
    let figure = <><b>{formatDisk(spaceLeft(disk) - (size ?? 0))}</b> {size ? 'free after this' : 'free'}</>;
    if (short > 0) figure = <span className='no'><b>{formatDisk(short)}</b> short</span>;
    return <div className={'jfmod-effect' + (short > 0 ? ' short' : '')} title={disk.libraries.length ? 'The disk that holds ' + listWords(disk.libraries) : undefined}>
        <div className='fig'><span>{figure}</span><span className='of'>{formatDisk(disk.freeBytes)} free of {formatDisk(disk.totalBytes)}</span></div>
        <div className='jfmod-gbar'><i className='q' style={{ width: share(disk.toDownloadBytes) }} />
            {!!size && <i className='r' style={{ width: share(size) }} />}</div>
        <div className='legend'>{disk.toDownloadBytes > 0 && <span className='q'>Running downloads</span>}
            {size === null && <span>Size unknown</span>}{!!size && <span className='r'>This release {formatSize(size)}</span>}</div>
    </div>;
};
