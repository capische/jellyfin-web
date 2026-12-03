import React from 'react';
import SetupBanner from '../components/SetupBanner';
import { Root } from './Root';

/**
 * ds2.js Home notices; their original hooks and commands remain the owners. Only the setup banner: a Home banner is for when
 * Jellyfin is unusable (the user, 2026-12-02); a lost Trakt sign-in is the person's own notifications row.
 */
export const HomeNotices = () => <Root><SetupBanner /></Root>;
