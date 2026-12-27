import { MediaSegmentType } from '@jellyfin/sdk/lib/generated-client/models/media-segment-type';

import { UserSettings } from 'scripts/settings/userSettings';

import { MediaSegmentAction } from '../constants/mediaSegmentAction';

// The mod's own key: the stock interface saves its defaults (no action for a recap) with every save of its settings page, and this server's
// address may have been another server's (2026-12-26: the TV skipped no recap).
const PREFIX = 'jfmodSegmentAction';
// JellyfinMod (IDB3, user 2026-12-04; Recap pr.8, user 2026-12-16): Intro, Recap and Outro skip by default, with the mod's
// countdown; a saved choice stands.
const DEFAULT_ACTIONS: Partial<Record<MediaSegmentType, MediaSegmentAction>> = {
    [MediaSegmentType.Intro]: MediaSegmentAction.Skip,
    [MediaSegmentType.Recap]: MediaSegmentAction.Skip,
    [MediaSegmentType.Outro]: MediaSegmentAction.Skip
};

export const getId = (type: MediaSegmentType) => `${PREFIX}__${type}`;

export function getMediaSegmentAction(userSettings: UserSettings, type: MediaSegmentType): MediaSegmentAction {
    const action = userSettings.get(getId(type), false);
    const defaultAction = DEFAULT_ACTIONS[type] || MediaSegmentAction.None;

    return action ? action as MediaSegmentAction : defaultAction;
}
