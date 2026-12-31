/** Draws the next row of the grid on screen at once, for a key that has reached the end of what is drawn (`useDrawnCards`). */
let draw: (() => void) | undefined;

export const offerMoreCards = (more: () => void) => {
    draw = more;
    return () => {
        if (draw === more) draw = undefined;
    };
};

/** False when the whole grid is drawn. */
export const drawMoreCards = () => {
    if (!draw) return false;
    draw();
    return true;
};
