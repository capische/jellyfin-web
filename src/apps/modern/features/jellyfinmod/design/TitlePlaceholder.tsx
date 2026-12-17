import React, { type FC } from 'react';

/**
 * The TV's title page before its item is read (Instant pages, ip.5; the user's decision 1, 2026-12-16, on the mockup
 * reviews/instant-pages): every part in its final box as a flat placeholder, the loading cell's look (`.post.sk`, `.sk1`), so the page
 * is there at once and nothing moves when it fills. The boxes are the measured boxes of the settled movie and series pages at
 * 1920×1080, written in px of that page and drawn in em of the TV's B (24.2 px), so they follow `--jfmod-scale`. Each control's box
 * is the measured box of that control (a named exception to the φ steps); text bars are Bφ⁻¹ high, the second 61.8 % wide.
 */
const B = 24.2;
const em = (px: number) => px / B + 'em';

type Part = ['b', number, number, number, number, string?] | ['t', number, number, number];

const caption = (x: number, y: number, w: number): Part[] => [['t', x, y + 15, w], ['t', x, y + 15 + 14.96 + 9.24, w * 0.618]];
const still = (x: number, y: number, w: number, h: number): Part[] => [['b', x, y, w, h, 'jfmod-phPost'], ...caption(x, y + h, w)];

const HEAD: Record<'Movie' | 'Series', Part[]> = {
    Movie: [
        ['t', 63, 206, 451], ['b', 63, 233, 144, 78, 'jfmod-phPill'],
        ['b', 63, 326, 423, 99, 'jfmod-phPill'], ['b', 510, 326, 289, 99, 'jfmod-phPill'],
        ['b', 63, 440, 136, 63, 'jfmod-phPill'], ['b', 209, 440, 296, 63, 'jfmod-phPill'], ['b', 514, 440, 229, 63, 'jfmod-phPill'],
        ['t', 63, 530, 1137], ['t', 63, 569, 703], ['t', 63, 629, 520],
        ...[0, 1, 2, 3, 4, 5, 6, 7, 8].flatMap(index => still(63 + 204 * index, 839, 164, 246))
    ],
    Series: [
        ['t', 63, 206, 601], ['b', 63, 233, 146, 78, 'jfmod-phPill'],
        ['b', 63, 326, 498, 99, 'jfmod-phPill'], ['b', 585, 326, 353, 99, 'jfmod-phPill'],
        ['b', 63, 440, 122, 63, 'jfmod-phPill'], ['b', 195, 440, 203, 63, 'jfmod-phPill'], ['b', 407, 440, 229, 63, 'jfmod-phPill'],
        ['t', 63, 530, 1128], ['t', 63, 569, 697], ['t', 63, 629, 560],
        ['b', 63, 703, 176, 54, 'jfmod-phPill'], ['b', 63, 767, 434, 244, 'jfmod-phPost'],
        ...[513, 796, 1079, 1363, 1646].flatMap(x => still(x, 767, 268, 151))
    ]
};

export const hasTitlePlaceholder = (type: string) => type === 'Movie' || type === 'Series';

export const TitlePlaceholder: FC<{ type: string; name?: string | null }> = ({ type, name }) => {
    if (!hasTitlePlaceholder(type)) return null;
    return <div className='jfmod-titlePh' aria-hidden='true'>
        {name ? <div className='jfmod-phText' style={{ left: em(63), top: em(121) }}><span className='jfmod-phName'>{name}</span></div> :
            <i className='jfmod-phBar' style={{ left: em(63), top: em(145), width: em(703) }} />}
        {type === 'Movie' && <div className='jfmod-phText' style={{ left: em(63), top: em(777) }}><span className='jfmod-phRowt'>Cast</span></div>}
        {HEAD[type as 'Movie' | 'Series'].map(part => (part[0] === 'b' ?
            <i key={part.join()} className={'jfmod-phBox ' + (part[5] ?? '')} style={{ left: em(part[1]), top: em(part[2]), width: em(part[3]), height: em(part[4]) }} /> :
            <i key={part.join()} className='jfmod-phBar' style={{ left: em(part[1]), top: em(part[2]), width: em(part[3]) }} />))}
    </div>;
};

/** The track line's room while its labels are on their way: the placeholder's three pills, in the line itself (Video, Audio, Subtitles). */
export const TrackPlaceholder: FC = () => <div className='gpk jfmod-trackPh' aria-hidden='true'>
    {[136, 296, 229].map(width => <i key={width} className='seg' style={{ width: em(width) }} />)}
</div>;
