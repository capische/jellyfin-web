import type { MediaSegmentDto } from '@jellyfin/sdk/lib/generated-client/models/media-segment-dto';
import { TICKS_PER_SECOND } from 'constants/time';

const isBeforeSegment = (segment: MediaSegmentDto, time: number, direction: number) => {
    if (direction === -1) {
        return (
            typeof segment.EndTicks !== 'undefined'
            && segment.EndTicks <= time
        );
    }
    return (
        typeof segment.StartTicks !== 'undefined'
        && segment.StartTicks > time
    );
};

export const isInSegment = (segment: MediaSegmentDto, time: number) => (
    typeof segment.StartTicks !== 'undefined'
    && segment.StartTicks <= time
    && (typeof segment.EndTicks === 'undefined' || segment.EndTicks > time)
);

/**
 * JellyfinMod: whether playback has gone on past the segment, or stands before it. Its very end is not past it: a TV reports the place it
 * was skipped from once more after the seek there.
 */
export const isPastSegment = (segment: MediaSegmentDto, time: number) => (
    time < (segment.StartTicks ?? 0) || (segment.EndTicks !== undefined && time >= segment.EndTicks + TICKS_PER_SECOND)
);

export const findCurrentSegment = (segments: MediaSegmentDto[], time: number, lastIndex = 0) => {
    const lastSegment = segments[lastIndex];
    if (isInSegment(lastSegment, time)) {
        return { index: lastIndex, segment: lastSegment };
    }

    let direction = 1;
    if (lastIndex > 0 && lastSegment.StartTicks && lastSegment.StartTicks > time) {
        direction = -1;
    }

    for (
        let index = lastIndex, segment = segments[index];
        index >= 0 && index < segments.length;
        index += direction, segment = segments[index]
    ) {
        if (isBeforeSegment(segment, time, direction)) return;
        if (isInSegment(segment, time)) return { index, segment };
    }
};
