import { VideoRangeType } from '@jellyfin/sdk/lib/generated-client/models/video-range-type';

/**
 * Jellyfin's `VideoRangeType` classified once, for the detail page, the device's copy and the player alike (hc.20). Every
 * Dolby Vision profile Jellyfin names counts as Dolby Vision; `DOVIInvalid` (metadata Jellyfin could not use, so the base layer
 * plays) and `Unknown` do not, and fall back to the stream's broad `VideoRange`.
 */
const DOLBY_VISION: ReadonlySet<string> = new Set([VideoRangeType.Dovi, VideoRangeType.DoviWithHdr10, VideoRangeType.DoviWithHlg,
    VideoRangeType.DoviWithSdr, VideoRangeType.DoviWithEl, VideoRangeType.DoviWithHdr10Plus, VideoRangeType.DoviWithElhdr10Plus]);
const HIGH_RANGE: ReadonlySet<string> = new Set([VideoRangeType.Hdr10, VideoRangeType.Hdr10Plus, VideoRangeType.Hlg]);

export const isDolbyVision = (type: string | null | undefined) => !!type && DOLBY_VISION.has(type);

/** HDR10, HDR10+ or HLG: high dynamic range other than Dolby Vision. */
export const isHighRange = (type: string | null | undefined) => !!type && HIGH_RANGE.has(type);

/**
 * A file's main picture: the video stream Jellyfin marks as the default, else its first video stream (a file can list a second
 * angle or a preview before the main one). Every page and the device's copy read the same stream (hc.24).
 */
export const mainVideoStream = <T extends { Type?: string | null; IsDefault?: boolean | null }>(streams: T[] | null | undefined): T | undefined =>
    streams?.find(stream => stream.Type === 'Video' && stream.IsDefault) ?? streams?.find(stream => stream.Type === 'Video');
