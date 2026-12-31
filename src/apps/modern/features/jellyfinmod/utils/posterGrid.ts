import { ImageType } from '@jellyfin/sdk/lib/generated-client/models/image-type';

import { type LibraryViewSettings, ViewMode } from 'types/library';

/** Whether a library is shown as its grid of posters, not as a list or by another picture. */
export const isPosterGrid = (settings?: LibraryViewSettings) => settings?.ViewMode !== ViewMode.ListView && (settings?.ImageType ?? ImageType.Primary) === ImageType.Primary;
