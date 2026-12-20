import React, { type FC } from 'react';

/**
 * The flat shapes of a title page's first frame (ip.5, ip.12): paper at 65 % as the loading cell (`.post.sk`), each in the page's
 * own layout, so it stands where the real part will and nothing moves when that part arrives. Widths are φ steps of B near the
 * usual control's; heights are the control's own.
 */
export const RatingsPlaceholder: FC = () => <span className='jfmod-metaRatings'><span className='rgwrap'><i className='jfmod-ph jfmod-phRatings' /></span></span>;

export const ActionsPlaceholder: FC = () => <div className='actbar jfmod-split jfmod-phActions'><i className='jfmod-ph' /></div>;

/** The track line's room while its labels are on their way: Video, Audio, Subtitles. */
export const TrackPlaceholder: FC = () => <div className='gpk jfmod-trackPh' aria-hidden='true'>
    {['v', 'a', 's'].map(kind => <i key={kind} className={'seg jfmod-ph ' + kind} />)}
</div>;

/** A text not known yet: one bar for each of its lines, the last one short. */
export const TextPlaceholder: FC<{ lines: number }> = ({ lines }) => <div className='jfmod-phText' aria-hidden='true'>
    {Array.from({ length: lines }, (_, index) => <div key={index} className='jfmod-phLine'>&nbsp;<i className='jfmod-ph' /></div>)}</div>;

/** Cast under a movie. */
export const CastPlaceholder: FC = () => <div className='sect plain' aria-hidden='true'>
    <h2 className='rowt'>Cast</h2>
    <div className='ds-rowframe'><div className='rowx'>{Array.from({ length: 10 }, (_, index) => <div key={index} className='cell c'>
        <div className='tile'><span className='post sk' /></div></div>)}</div></div>
</div>;

/** The pages with a first frame of their own: a movie's and a series'. */
export const hasTitleFirst = (type: string | null | undefined) => type === 'Movie' || type === 'Series';
