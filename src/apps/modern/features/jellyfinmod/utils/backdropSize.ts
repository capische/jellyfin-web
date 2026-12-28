/**
 * The width a title's background is asked for at: one of the two the server prepares ahead (the plugin's `TitlePictures`), the smallest
 * that fills the window. Asked at the window's own width, the server made each title's while the page waited, 1.6 s on the Pi (ip.47).
 */
const PREPARED = [1920, 3840];

export const backdropSize = () => {
    const ratio = window.devicePixelRatio || 1;
    const width = PREPARED.find(one => one >= window.innerWidth * ratio) ?? PREPARED[PREPARED.length - 1];
    // The API client multiplies by the ratio, and rounds.
    return { maxWidth: width / ratio };
};
