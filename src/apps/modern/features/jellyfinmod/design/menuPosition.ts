/** The scale OK gives the focused control on the TV for φ⁻⁴ s (TVR22, `showPress` in `shell/dpadModals.ts`, class `jfmod-pressed`). */
export const PRESS_SCALE = 0.96;

/**
 * An element's box at rest. A menu opens while the control that opened it is still drawn pressed, and must be placed by the
 * control's own box, or it stands 2 % of the control off (and somewhere else when the same menu is opened again without a press).
 */
export const restBox = (node: Element) => {
    const box = node.getBoundingClientRect();
    const pressed = node.closest('.jfmod-pressed');
    if (!pressed) return box;
    const drawn = pressed.getBoundingClientRect();
    const x = drawn.left + drawn.width / 2;
    const y = drawn.top + drawn.height / 2;
    const left = x + (box.left - x) / PRESS_SCALE;
    const top = y + (box.top - y) / PRESS_SCALE;
    const width = box.width / PRESS_SCALE;
    const height = box.height / PRESS_SCALE;
    return { left, top, width, height, right: left + width, bottom: top + height };
};

/** Put paper a φ^-2 gap from its anchor, flipping above it when the room is below; `end` lines its right edge up with the anchor's. */
export const menuPosition = (anchor: Element, dialog: HTMLElement, gapEms = 0.382, end = false) => {
    const box = restBox(anchor);
    const em = parseFloat(getComputedStyle(dialog).fontSize);
    const gap = gapEms * em;
    const width = dialog.offsetWidth;
    const height = dialog.offsetHeight;
    const below = box.bottom + gap;
    const above = box.top - gap - height;
    const top = below + height <= window.innerHeight - em ? below : above;
    const left = Math.max(em, Math.min(end ? box.right - width : box.left, window.innerWidth - Math.max(em, window.innerWidth * 0.033) - width));
    dialog.style.transformOrigin = `${top >= box.bottom ? 'top' : 'bottom'} ${end ? 'right' : 'left'}`;
    return { top: Math.max(em, top), left };
};
