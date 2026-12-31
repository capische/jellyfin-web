/** Draws the next row of the grid on screen at once, for a key that has reached the end of what is drawn (`useDrawnCards`). */
let draw: (() => void) | undefined;
const waiting: (() => void)[] = [];

export const offerMoreCards = (more: () => void) => {
    draw = more;
    return () => {
        if (draw === more) draw = undefined;
        for (const go of waiting.splice(0)) go();
    };
};

/** False when the whole grid is drawn. */
export const drawMoreCards = () => {
    if (!draw) return false;
    draw();
    return true;
};

/** When the grid on screen is next drawn, or its page left; nothing when the whole grid is drawn. */
export const nextCards = () => (draw ? new Promise<void>(resolve => {
    waiting.push(resolve);
}) : undefined);
