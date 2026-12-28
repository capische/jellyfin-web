/**
 * The picture widths the server prepares ahead (the plugin's `TitlePictures`). A page asks for the smallest that fills its place on this screen,
 * the largest when none does: asked at the window's own width, each picture was made while the page waited, a title's background 1.6 s
 * and a poster 0.5 s on the Pi (ip.47, ip.49).
 */
const BACKDROPS = [1920, 3840];
const POSTERS = [320, 480, 640];

const nearest = (prepared: number[], width: number) => prepared.find(one => one >= width) ?? prepared[prepared.length - 1];

export const backdropSize = () => {
    const ratio = window.devicePixelRatio || 1;
    // The API client multiplies by the ratio, and rounds.
    return { maxWidth: nearest(BACKDROPS, window.innerWidth * ratio) / ratio };
};

/** For a poster drawn `width` device pixels wide. Its height follows from the picture, so it is not named. */
export const posterSize = (width: number) => ({ fillWidth: nearest(POSTERS, width) });
