/** The release picker for the code that is there from the app's start; the picker itself loads once Home stands, or on use (ip.10). */
export const loadPicker = () => import('./releasePicker');

export const openReleasePickerForEntry = async (...args: Parameters<typeof import('./releasePicker')['openReleasePickerForEntry']>) =>
    (await loadPicker()).openReleasePickerForEntry(...args);
