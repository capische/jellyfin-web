import type { ItemDto } from 'types/base/models/item-dto';

import type { Entry, RetentionSummary } from './entry';
import type { Rating } from './ratings';

/** Native IDs and plugin IDs remain separate throughout browse rendering and navigation. */
export type BrowseRow = {
    kind: 'native';
    nativeItem: ItemDto;
    entry?: Entry | null;
    retention?: RetentionSummary | null;
    /** The requested card source's value, only when the request asked for one (P9.R7). */
    rating?: Rating | null;
    /** New Releases' corner date, `Aired 24 Dec` (nr.t3): it takes the Not Downloaded mark's place. */
    aired?: string;
    /** The episode a New Releases card selects on its series page, when not its own (its season's first not watched). */
    openEpisodeId?: string | null;
    /** The card's second line in place of the item's own: New Releases' season line when it names earlier missed seasons (`Season 3–7`, `S3, S4:E7 · title`), a title page's rows. */
    caption?: string;
    /** Its first line in place of the item's own, on a title page's rows. */
    title?: string;
} | {
    kind: 'entry';
    entry: Entry;
    retention?: RetentionSummary | null;
    rating?: Rating | null;
};
