import loading from 'components/loading/loading';
import Events from 'utils/events';
import './playbackStart.scss';

let dismiss: (() => void) | undefined;

/** Keep the upstream start promise/result, including its rejection. No playback or routing decisions live here. */
export const withPlaybackStart = async <T>(manager: object, local: boolean, start: () => Promise<T>): Promise<T> => {
    const root = document.documentElement;
    if (!local || !root.classList.contains('jfmod-chrome') || root.classList.contains('jfmod-chromePlayer')) return start();
    dismiss?.();
    const screen = document.createElement('div');
    screen.className = 'jfmod-playbackStart';
    screen.setAttribute('aria-hidden', 'true');
    document.body.appendChild(screen);
    root.classList.add('jfmod-startingPlayback');
    loading.show();
    const events = ['playbackstart', 'playbackerror', 'playbackcancelled', 'playbackstop'];
    let held = false;
    const close = (event?: { type?: string }) => {
        if (dismiss === close) {
            dismiss = undefined;
            root.classList.remove('jfmod-startingPlayback');
            loading.hide();
            events.forEach(name => {
                Events.off(manager, name, close);
            });
            window.removeEventListener('hashchange', close);
            window.removeEventListener('popstate', close);
            window.removeEventListener('pagehide', close);
        }
        if (held) return;
        // The top bar leaves a few frames after the video starts, when the player's route renders: the black stays until
        // then, so the bar and its search field never show over the first frames (the user, 2026-11-25: a gray bar).
        const entersPlayer = event?.type === 'playbackstart' || (event?.type === 'hashchange' && window.location.hash.startsWith('#/video'));
        if (!entersPlayer || !document.querySelector('.videoPlayerContainer') || root.classList.contains('jfmod-chromePlayer')) {
            screen.remove();
            return;
        }
        held = true;
        const release = () => {
            observer.disconnect();
            window.clearTimeout(timer);
            screen.remove();
        };
        const observer = new MutationObserver(() => {
            if (root.classList.contains('jfmod-chromePlayer')) release();
        });
        const timer = window.setTimeout(release, 618);
        observer.observe(root, { attributes: true, attributeFilter: ['class'] });
    };
    dismiss = close;
    events.forEach(event => {
        Events.on(manager, event, close);
    });
    window.addEventListener('hashchange', close);
    window.addEventListener('popstate', close);
    window.addEventListener('pagehide', close);
    try {
        return await start();
    } finally {
        // Also covers early failures (before playInternal), resolved refusals and players with no start event.
        close();
    }
};
