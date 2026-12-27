/** One press φ⁻³ s, a held key φ⁻⁵ s: the episode row's times and curve (`design/tvEpisodeRow.scss`), which the user found smooth. */
const PRESS_MS = 236;
const HELD_MS = 90;
const EASE = 'cubic-bezier(0, 0, 0.618, 1)';

/**
 * The TV's rows slide a focused card to the middle on the compositor (ip.34, the user 2026-12-26: "vertical is much smoother than
 * horizontal"). The browser's own smooth scroll eased in from rest on every press, so quick presses stopped and started. Here the
 * row is scrolled to its new place at once and drawn from where it stood, so the scroll position is always the final one and a
 * press during a slide goes on from what is on screen.
 */
export const rowGlide = (frame: HTMLElement, slider: HTMLElement) => {
    let slide: Animation | undefined;
    let held = false;
    const onKey = (event: KeyboardEvent) => {
        held = event.repeat;
    };
    const stop = () => {
        slide?.cancel();
        slide = undefined;
    };
    /** How far from its place the row is drawn now. */
    const shift = () => (slide?.playState === 'running' ? Number(getComputedStyle(slider).transform.split(',')[4]) || 0 : 0);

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
            const drawn = shift();
            const from = frame.scrollLeft;
            const { left, width } = card.getBoundingClientRect();
            const middle = left - frame.getBoundingClientRect().left + (width - frame.offsetWidth) / 2;
            // A slid row is wider to the browser, so its end would be too: end the slide first.
            stop();
            frame.scrollTo({ left: from + middle - drawn, behavior: 'instant' });
            // Read back: the browser keeps the row within its ends.
            const behind = drawn + frame.scrollLeft - from;
            if (Math.abs(behind) < 1 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
            slide = slider.animate([{ transform: `translateX(${behind}px)` }, { transform: 'translateX(0)' }], { duration: held ? HELD_MS : PRESS_MS, easing: EASE });
            // From the frame on screen: left to start by itself it waits one more, which stopped the row for a frame on every quick press.
            // eslint-disable-next-line compat/compat -- the TV layout only: Chrome 79 has it.
            slide.startTime = document.timeline.currentTime;
        },
        stop,
        destroy: () => {
            stop();
            frame.removeEventListener('keydown', onKey, true);
            frame.removeEventListener('wheel', onWheel, true);
        }
    };
};
