import layoutManager from 'components/layoutManager';

/** How long after a key the remote counts as resting: φ⁻² s, more than the steps of quick presses. */
const REST_MS = 382;
let lastKey = -Infinity;
window.addEventListener('keydown', () => {
    lastKey = performance.now();
}, true);

/**
 * Runs work nobody is waiting for in an idle moment of its own, on the TV never while keys are pressed (ip.39): a press is not held up by it.
 * `rest` is how long after a key it waits there, for work heavier than a pause between two presses has room for. Returns how to call it off.
 */
export const betweenKeys = (run: () => void, rest = REST_MS) => {
    let timer: number | undefined;
    let idle: number | undefined;
    const start = () => {
        const left = layoutManager.tv ? lastKey + rest - performance.now() : 0;
        if (left > 0) timer = window.setTimeout(start, left);
        else run();
    };
    const wait = () => {
        if (window.requestIdleCallback) idle = window.requestIdleCallback(start, { timeout: 500 });
        else timer = window.setTimeout(start);
    };
    wait();
    return () => {
        clearTimeout(timer);
        if (idle !== undefined) window.cancelIdleCallback(idle);
    };
};
