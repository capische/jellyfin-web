import React, { type FC } from 'react';
import { icons } from './icons';

export type IconName = keyof typeof icons;
export const Icon: FC<{ name: IconName; className?: string }> = ({ name, className }) => {
    const stroke = ['history', 'client', 'x'].includes(name);
    let style: React.CSSProperties | undefined;
    if (stroke) style = { fill: 'none' };
    if (name === 'pin') style = { transform: 'rotate(45deg)' };
    return <svg data-ds-icon={name} className={className} viewBox='0 0 24 24' aria-hidden='true' style={style}
        stroke={stroke ? 'currentColor' : undefined} strokeWidth='2.3' strokeLinecap='round' strokeLinejoin='round'><path d={icons[name]} /></svg>;
};
const CLOUD_PATHS = <><path d='M8 13.5H6.6a3.6 3.6 0 0 1-.5-7.17A5 5 0 0 1 15.7 5.4a3.9 3.9 0 0 1 2 7.6 3.9 3.9 0 0 1-.7.5' />
    <path d='M12 9v12' /><path d='M8.5 17.5 12 21l3.5-3.5' /></>;

/**
 * The download cloud. With `add`, a filled plus badge sits on its top right, cut out of the cloud: the disc of a title that is
 * not in the library yet, which adds it and opens the release picker (the user, 2026-11-07: variant 1, "1").
 */
export const Cloud: FC<{ className?: string; add?: boolean }> = ({ className, add }) => {
    const id = 'jfmodcp' + React.useId().replace(/[^a-zA-Z0-9]/g, '');
    if (!add) {
        return <svg className={className} viewBox='0 0 24 24' aria-hidden='true'><g fill='none' stroke='currentColor'
            strokeWidth='2.3' strokeLinecap='round' strokeLinejoin='round'>{CLOUD_PATHS}</g></svg>;
    }
    return <svg className={className} viewBox='0 0 24 24' aria-hidden='true'>
        <defs>
            <mask id={id + 'c'}><rect width='24' height='24' fill='#fff' /><circle cx='18.6' cy='5.4' r='5.5' fill='#000' /></mask>
            <mask id={id + 'p'}><rect width='24' height='24' fill='#fff' />
                <path d='M18.6 3.1v4.6M16.3 5.4h4.6' stroke='#000' strokeWidth='1.9' strokeLinecap='round' /></mask>
        </defs>
        <g fill='none' stroke='currentColor' strokeWidth='2.3' strokeLinecap='round' strokeLinejoin='round' mask={`url(#${id}c)`}>{CLOUD_PATHS}</g>
        <circle cx='18.6' cy='5.4' r='4.4' fill='currentColor' mask={`url(#${id}p)`} />
    </svg>;
};

export const Clock: FC = () => <svg viewBox='0 0 24 24' style={{ fill: 'none' }} stroke='currentColor' strokeWidth='2.3' strokeLinecap='round' strokeLinejoin='round' aria-hidden='true'>
    <circle cx='12' cy='12' r='8.5' /><path d='M12 7.5V12L15 14' />
</svg>;

/** The subtitle's Appearance (ss.6, guide subtitle-style.md): Aa, in Inter 600's own outlines. */
export const Letters: FC = () => <svg viewBox='0 0 22.4 24' style={{ width: '1.187em' }} aria-hidden='true'><path d='M0.92 18 5.29 5.49H8.13L12.6 18H10.14L7.92 11.5Q7.59 10.49 7.24 9.22Q6.88 7.95 6.45 6.33H6.92Q6.5 7.96 6.16 9.24Q5.82 10.53 5.52 11.5L3.37 18ZM3.46 14.9V13.1H10.06V14.9ZM16.49 18.19Q15.6 18.19 14.89 17.87Q14.17 17.55 13.76 16.92Q13.35 16.29 13.35 15.36Q13.35 14.57 13.65 14.04Q13.95 13.52 14.46 13.21Q14.96 12.9 15.6 12.74Q16.24 12.58 16.93 12.52Q17.74 12.42 18.26 12.36Q18.77 12.29 19.01 12.14Q19.25 11.99 19.25 11.67V11.63Q19.25 11.16 19.06 10.84Q18.88 10.52 18.51 10.34Q18.15 10.17 17.61 10.17Q17.06 10.17 16.67 10.34Q16.27 10.51 16.01 10.78Q15.76 11.05 15.64 11.36L13.62 10.95Q13.9 10.11 14.48 9.57Q15.06 9.03 15.86 8.76Q16.66 8.49 17.6 8.49Q18.27 8.49 18.94 8.65Q19.62 8.8 20.18 9.17Q20.74 9.54 21.09 10.16Q21.43 10.79 21.43 11.73V18H19.34V16.71H19.26Q19.05 17.1 18.68 17.44Q18.32 17.78 17.77 17.99Q17.23 18.19 16.49 18.19ZM17.06 16.57Q17.74 16.57 18.23 16.3Q18.72 16.03 18.99 15.59Q19.26 15.15 19.26 14.63V13.52Q19.16 13.61 18.9 13.68Q18.64 13.76 18.33 13.82Q18.01 13.88 17.71 13.92Q17.4 13.96 17.19 13.99Q16.7 14.05 16.31 14.2Q15.91 14.36 15.69 14.63Q15.47 14.9 15.47 15.34Q15.47 15.74 15.67 16.01Q15.88 16.29 16.24 16.43Q16.59 16.57 17.06 16.57Z' /></svg>;

/** The second subtitle's Appearance: a letter for each subtitle, the first one's at 50 %. */
export const DualLetters: FC = () => <svg viewBox='0 0 22.65 24' style={{ width: '1.2em' }} aria-hidden='true'>
    <path opacity='.5' d='M0.62 15.4 4.99 2.89H7.83L12.3 15.4H9.84L7.62 8.9Q7.29 7.89 6.94 6.62Q6.58 5.35 6.15 3.73H6.62Q6.2 5.36 5.86 6.64Q5.52 7.93 5.22 8.9L3.07 15.4ZM3.16 12.3V10.5H9.76V12.3Z' />
    <path d='M22.35 21.2H20.11V10.57H18.02Q17.17 10.57 16.62 10.82Q16.08 11.07 15.82 11.55Q15.56 12.02 15.56 12.69Q15.56 13.35 15.82 13.81Q16.08 14.27 16.62 14.51Q17.16 14.75 18 14.75H21.05V16.61H17.71Q16.26 16.61 15.27 16.13Q14.28 15.65 13.77 14.77Q13.26 13.88 13.26 12.69Q13.26 11.5 13.77 10.6Q14.27 9.69 15.25 9.19Q16.24 8.69 17.67 8.69H22.35ZM15.31 21.2H12.8L15.9 15.52H18.35Z' /></svg>;
