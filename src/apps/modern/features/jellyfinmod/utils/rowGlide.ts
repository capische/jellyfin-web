import focusManager from 'components/focusManager';
import { afterLayout } from './afterLayout';

/** One press φ⁻³ s, a held key φ⁻⁵ s: the episode row's times and curve (`design/tvEpisodeRow.scss`), which the user found smooth. */
const PRESS_MS = 236;
const HELD_MS = 90;
const EASE = 'cubic-bezier(0, 0, 0.618, 1)';

/**
 * The TV's rows slide a focused card to the middle on the compositor (ip.34, the user 2026-12-26: "vertical is much smoother than
 * horizontal"). The browser's own smooth scroll eased in from rest on every press, so quick presses stopped and started. Here the
 * row is scrolled to its new place at once and drawn from where it stood, so the scroll position is always the final one and a
 * press during a slide goes on from what is on screen.
 *
 * A press measures nothing (ip.38): the next card is the row's next element, and where it goes is read in the frame's own layout.
 * Measured in the press, that made the browser lay the page out up to twice more, 0.2 s each on a TV just back from a video.
 */
export const rowGlide = (frame: HTMLElement, slider: HTMLElement) => {
    let slide: Animation | undefined;
    /** How far from its place the slide began. */
    let begun = 0;
    let placed: (() => void) | undefined;
    let held = false;
    const onKey = (event: KeyboardEvent) => {
        held = event.repeat;
        const { key, target } = event;
        if ((key !== 'ArrowLeft' && key !== 'ArrowRight') || event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return;
        const card = target instanceof Element && target.parentElement === slider ? target : null;
        const next = (key === 'ArrowRight') === (document.documentElement.dir !== 'rtl') ? card?.nextElementSibling : card?.previousElementSibling;
        // At either end, and to a card that is no stop, the app's own navigation decides.
        if (!next?.matches('.focusable, a, button')) return;
        focusManager.focus(next);
        if (document.activeElement === next) event.preventDefault();
    };
    const stop = () => {
        slide?.cancel();
        slide = undefined;
    };
    /** How far from its place the row is drawn now, by the slide's own clock: asked of the style, it would lay the page out. */
    const shift = () => {
        const progress = slide?.effect?.getComputedTiming().progress;
        return typeof progress === 'number' ? begun * (1 - progress) : 0;
    };

    /** The remote's wheel takes over: the row stays where it is drawn, before the wheel moves it. */
    const onWheel = () => {
        const drawn = shift();
        if (!drawn) return;
        stop();
        frame.scrollTo({ left: frame.scrollLeft - drawn, behavior: 'instant' });
    };

    frame.addEventListener('keydown', onKey, true);
    frame.addEventListener('wheel', onWheel, { capture: true, passive: true });
    slider.style.willChange = 'transform';
    return {
        center: (card: Element) => {
            // The frame on screen as the press came: the slide goes on from it, at its time. Left to start by itself it waits a frame more, which
            // stopped the row for a frame on every quick press.
            const drawn = shift();
            // eslint-disable-next-line compat/compat -- the TV layout only: Chrome 79 has it.
            const at = document.timeline.currentTime;
            placed?.();
            const done = placed = afterLayout(frame, () => {
                done();
                const now = shift();
                const from = frame.scrollLeft;
                const { left, width } = card.getBoundingClientRect();
                const middle = left - frame.getBoundingClientRect().left + (width - frame.offsetWidth) / 2;
                // A slid row is wider to the browser, so its end would be too: end the slide first.
                stop();
                frame.scrollTo({ left: from + middle - now, behavior: 'instant' });
                // Read back: the browser keeps the row within its ends.
                begun = drawn + frame.scrollLeft - from;
                if (Math.abs(begun) < 1 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
                slide = slider.animate([{ transform: `translateX(${begun}px)` }, { transform: 'translateX(0)' }], { duration: held ? HELD_MS : PRESS_MS, easing: EASE });
                slide.startTime = at;
            });
        },
        stop,
        destroy: () => {
            placed?.();
            stop();
            frame.removeEventListener('keydown', onKey, true);
            frame.removeEventListener('wheel', onWheel, true);
        }
    };
};
