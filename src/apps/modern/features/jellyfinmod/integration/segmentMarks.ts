import type { MediaSegmentDto } from '@jellyfin/sdk/lib/generated-client/models/media-segment-dto';

import layoutManager from 'components/layoutManager';
import { playbackManager } from 'components/playback/playbackmanager';
import { TICKS_PER_SECOND } from 'constants/time';
import { segmentLabel, watchSegments } from './autoSkip';
import './segmentMarks.scss';

/* Segment marks on the player's bar (reviews/progress-segments, round 7, approved by the user 2026-12-18; guide
   player-controls.md): intro, recap and credits as a lighter stretch of the bar itself, and the segment's name over the time
   while the viewer scrubs. TV and computer; the touch player keeps its bar. The stretches are two gradients, painted once per
   item: one on the track in percent, one on upstream's fill at the bar's own width, so the fill uncovers it as it grows. */

type Slider = HTMLInputElement & { getMarkerInfo?: () => { progress: number }[] };

const MARKS = 'jfmod-pcMarks';

/**
 * How much white a segment adds: to the 30 % track, where it is still to play, and to the theme's fill, where it is played.
 * Computer: 38.2 % in all and 20.9 % (#35b7e3 on #00a4dc). The TV, seen from the couch, one step lighter: 61.8 % (φ⁻¹) in all and
 * 38.2 % (φ⁻², #61c7e9) (sm.2, the user 2026-12-19: "on tv it's barely visible").
 */
const { ahead, played } = layoutManager.tv ? { ahead: 0.454, played: 0.382 } : { ahead: 0.117, played: 0.209 };

/** Stretches `[start, end]` in percent of the bar as one hard-edged gradient of white at `alpha`. */
const stretches = (ranges: [number, number][], alpha: number) => {
    const clear = 'rgba(255, 255, 255, 0)';
    const white = `rgba(255, 255, 255, ${alpha})`;
    const stops = ranges.map(([a, b]) => `${clear} ${a.toFixed(3)}%, ${white} ${a.toFixed(3)}%, ${white} ${b.toFixed(3)}%, ${clear} ${b.toFixed(3)}%`);
    return ranges.length ? `linear-gradient(90deg, ${stops.join(', ')})` : 'none';
};

export const paintSegmentMarks = (view: HTMLElement) => {
    const slider = view.querySelector<Slider>('.osdPositionSlider');
    const track = slider?.closest<HTMLElement>('.track');
    const chapters = track?.querySelector<HTMLElement>('.sliderMarkerContainer');
    if (!slider || !track || !chapters || view.classList.contains('plat-touch')) return () => undefined;

    let segments: MediaSegmentDto[] = [];
    const runtime = () => {
        const player = playbackManager.getCurrentPlayer();
        return (player && playbackManager.duration(player)) || 0;
    };
    const ends = (segment: MediaSegmentDto, total: number): [number, number] => [segment.StartTicks ?? 0, Math.min(segment.EndTicks ?? total, total)];

    const draw = () => {
        const total = runtime();
        const ranges = total ?
            segments.map(segment => ends(segment, total))
                .filter(([a, b]) => b > a)
                .sort((x, y) => x[0] - y[0])
                .map(([a, b]): [number, number] => [a / total * 100, b / total * 100]) :
            [];
        track.style.setProperty('--jfmod-segAhead', stretches(ranges, ahead));
        track.style.setProperty('--jfmod-segPlayed', stretches(ranges, played));

        // Upstream builds one mark per chapter, in getMarkerInfo's order. One at 0:00 (files often start it a few
        // milliseconds in) marks nothing: the bar's own start.
        const progress = slider.getMarkerInfo?.().map(chapter => chapter.progress * 100 || 0) ?? [];
        const marks = Array.from(chapters.children);
        marks.forEach((mark, i) => {
            mark.classList.toggle('hide', total > 0 && (progress[i] ?? 0) / 100 * total < TICKS_PER_SECOND);
            mark.classList.toggle('jfmod-onSegment', ranges.some(([a, b]) => progress[i] > a && progress[i] < b));
        });
        // A title with neither keeps the player as it was, scrubbing included.
        view.classList.toggle(MARKS, ranges.length > 0 || marks.some(mark => !mark.classList.contains('hide')));
    };
    const stopSegments = watchSegments(next => {
        segments = next;
        draw();
    });
    const marksBuilt = new MutationObserver(draw);
    marksBuilt.observe(chapters, { childList: true });

    // The fill's gradient is laid out at the bar's width, read when the bar is first shown and when it changes.
    const measure = () => track.style.setProperty('--jfmod-barWidth', `${chapters.getBoundingClientRect().width}px`);
    // eslint-disable-next-line compat/compat -- Chromium 79 (webOS 6) has ResizeObserver.
    const width = new ResizeObserver(measure);
    width.observe(chapters);

    // The bubble's markup is upstream's and is rewritten on every step, so the name is a CSS value its time line draws.
    let said = '';
    const name = () => {
        const total = runtime();
        const at = total * Number(slider.value) / 100;
        const segment = segments.find(candidate => {
            const [a, b] = ends(candidate, total);
            return at >= a && (at < b || b === total);
        });
        const say = segment ? segmentLabel(playbackManager, segment, total) : '';
        if (say === said) return;
        said = say;
        if (say) track.style.setProperty('--jfmod-segName', JSON.stringify(say));
        else track.style.removeProperty('--jfmod-segName');
    };
    slider.addEventListener('input', name);

    return () => {
        stopSegments();
        marksBuilt.disconnect();
        width.disconnect();
        slider.removeEventListener('input', name);
    };
};
