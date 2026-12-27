import { playbackManager } from 'components/playback/playbackmanager';
import { readEnvironment } from '../design/Root';
import { icons } from '../design/icons';
import { paintFittedTitle, paintTouchControls, touchSkin } from './playerTouch';
import { paintSegmentMarks } from './segmentMarks';
import { mainVideoStream } from '../constants/videoRange';

const svg = (name: keyof typeof icons) => `<svg data-ds-icon="${name}" viewBox="0 0 24 24" aria-hidden="true"><path d="${icons[name]}"/></svg>`;

/** An episode's own name sits in its own span, so a phone can drop it while Skip Intro shows ("Peep Show - S1:E1"). */
const paintName = (name: Element, text: string, item?: { Type?: string | null; Name?: string | null } | null) => {
    const episode = item?.Type === 'Episode' && item.Name ? ` - ${item.Name}` : '';
    const split = !!episode && text.endsWith(episode);
    name.textContent = split ? text.slice(0, -episode.length) : text;
    if (!split) return;
    const span = document.createElement('span');
    span.className = 'jfmod-osdEpisode';
    span.textContent = episode;
    name.append(span);
};

/** The player's template carries the mockup's markup; this adds its root classes (always dark), its icons and its title line. */
export const paintPlayer = (view: HTMLElement) => {
    view.querySelectorAll<HTMLElement>('[data-ds-i]').forEach(button => {
        button.insertAdjacentHTML('beforeend', button.dataset.dsI!.split(' ').map(name => svg(name as keyof typeof icons)).join(''));
    });
    const update = () => {
        const { device, layout, noBlur } = readEnvironment();
        view.className = view.className.replace(/\b(dev-\S+|layout-\S+|no-bf)\b/g, '').trim() + ` jfds jfmod-dsPlayer dev-${device} layout-${layout}${noBlur ? ' no-bf' : ''}`;
        view.dataset.theme = 'dark';
        // The touch player's rules outside this page (`playerTouch.scss`), which count only while the player is on screen.
        const skin = touchSkin();
        if (skin) Object.assign(document.documentElement.dataset, { jfmodTouchSkin: skin, jfmodTouchSize: device === 'phone' ? 'phone' : 'tablet' });
    };
    update();
    const environment = new MutationObserver(update);
    environment.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-theme'] });
    window.addEventListener('resize', update);

    // Upstream puts the title in the header's page title, and the controller's own .osdTitle stays empty for video.
    const pageTitle = document.querySelector('.skinHeader .pageTitle');
    const name = view.querySelector<HTMLElement>('.jfmod-osdName');
    const facts = view.querySelector('.jfmod-osdFacts');
    // Upstream pads Ends At with spaces for its own layout; here it follows the facts after a dot.
    const endsAt = view.querySelector('.endsAtText');
    const originalTitle = view.querySelector('.osdTitle');
    const titleContainer = view.querySelector('.osdMainTextContainer');
    const title = () => {
        titleContainer?.classList.toggle('jfmod-empty', !originalTitle?.textContent?.trim());
        const ends = endsAt?.textContent ?? '';
        if (endsAt && ends !== ends.trim()) endsAt.textContent = ends.trim();
        const text = (pageTitle?.textContent ?? '').replace(/ \(\d{4}\)$/, '');
        const player = playbackManager.getCurrentPlayer();
        const item = player && playbackManager.currentItem(player);
        // The touch top row and the TV fit the title on one line; the computer keeps its episode span.
        if (name && !paintFittedTitle(name, text)) paintName(name, text, item);
        if (!player) return;
        const height = mainVideoStream<{ Type?: string; IsDefault?: boolean; Height?: number }>(playbackManager.currentMediaSource(player)?.MediaStreams)?.Height;
        if (facts) facts.textContent = [item?.ProductionYear, height && `${height}p`].filter(Boolean).join(' · ');
    };
    const titles = new MutationObserver(title);
    if (pageTitle) titles.observe(pageTitle, { childList: true, characterData: true, subtree: true });
    if (originalTitle) titles.observe(originalTitle, { childList: true, characterData: true, subtree: true });
    if (endsAt) titles.observe(endsAt, { childList: true });
    // Before the first title: the touch and TV classes decide how it is drawn.
    const touch = paintTouchControls(view);
    title();
    const marks = paintSegmentMarks(view);

    return () => {
        marks();
        touch();
        environment.disconnect();
        titles.disconnect();
        window.removeEventListener('resize', update);
    };
};
