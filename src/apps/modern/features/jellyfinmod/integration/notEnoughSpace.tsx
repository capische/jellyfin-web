import React from 'react';

import dialogHelper from 'components/dialogHelper/dialogHelper';
import layoutManager from 'components/layoutManager';

import { formatDisk, spaceLeft, spaceShort } from '../constants/diskSpace';
import { Button, DialogContent } from '../design/Controls';
import { mountDialog } from '../design/dialogHost';
import type { DiskSpace } from '../types/diskSpace';

interface Shortage {
    quality: string;
    release: string;
    size: number;
    disk: DiskSpace;
}

/**
 * Not Enough Disk Space (approved by the user 2026-12-22), in place of a download that does not fit: what is missing, Free Up Space
 * and Choose Another Release. There is no way to download anyway: a torrent that cannot fit fills the disk Jellyfin writes to.
 * Resolves true for Free Up Space, once the dialog has left the history.
 */
export const askForSpace = ({ quality, release, size, disk }: Shortage): Promise<boolean> => {
    const host = dialogHelper.createDialog({ removeOnClose: true, scrollY: false, size: layoutManager.tv ? 'fullscreen' : undefined });
    let free = false;
    let closing = false;
    host.addEventListener('closing', () => {
        closing = true;
    });
    const close = () => {
        if (!closing) dialogHelper.close(host);
    };
    const choose = (value: boolean) => () => {
        if (!closing) free = value;
        close();
    };
    const left = spaceLeft(disk);
    const short = spaceShort(size, disk);
    mountDialog(host, <DialogContent title='Not Enough Disk Space' narrow close={close} className='jfmod-spaceDialog'>
        <p className='jfmod-spaceAsk'>{quality} needs {formatDisk(size)}; {formatDisk(left)} is free.</p>
        <p className='jfmod-spaceFact'>The media disk has {formatDisk(disk.freeBytes)} free{disk.toDownloadBytes > 0
            && <>, and the downloads in the queue still need {formatDisk(disk.toDownloadBytes)} of it</>}. Free
            up {formatDisk(short)} to get this release.</p>
        <div className='jfmod-fit'>
            <div className='jfmod-gbar'><i style={{ width: left / size * 100 + '%' }} /></div>
            <div className='jfmod-fitWords'><span><b>{formatDisk(left)}</b> free</span><span className='no'>{formatDisk(short)} short</span>
                <span><b>{formatDisk(size)}</b> needed</span></div>
        </div>
        <div className='rname jfmod-spaceName'>{release}</div>
        <Button kind='main' initialFocus className='wide-btn first' data-choice='space' onClick={choose(true)}>Free Up Space</Button>
        <div className='help'>Shows what is on this disk, watched longest ago first, with Remove beside each.</div>
        <Button className='wide-btn' data-choice='other' onClick={choose(false)}>Choose Another Release</Button>
    </DialogContent>, close, false, undefined, 'jfmod-cardPortal');
    return dialogHelper.open(host).then(() => free);
};
