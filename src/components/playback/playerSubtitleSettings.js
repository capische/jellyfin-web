import escapeHtml from 'escape-html';
import focusManager from 'components/focusManager';
import globalize from 'lib/globalize';
import keyboardnavigation from 'scripts/keyboardNavigation';
import { titleCase } from 'apps/modern/features/jellyfinmod/design/titleModel';
import {
    BACKGROUNDS, COLOURS, FONTS, POSITIONS, SHADOWS, SIZES, WEIGHTS,
    choiceName, createDraft, isRemoteFocus
} from 'apps/modern/features/jellyfinmod/integration/subtitleStyle';

import './playerSubtitleSettings.scss';
import template from './playerSubtitleSettings.template.html';

/* The Subtitle Appearance panel (ss.1, round 1's panel on glass, approved by the user 2026-12-15 with B2 and Astra's changes;
   guide subtitle-style.md, mockup reviews/subtitle-appearance). Each setting is one row with its value; OK opens its values in
   place of the rows, the focused value previews live on the picture, OK keeps it and Back reverts it. Vertical Position is a
   stepper (Left / Right). Changes save as they are kept; Reset to Defaults, the last row, clears the profile. */

const ROWS = [
    { key: 'textSize', label: 'LabelTextSize', choices: SIZES },
    { key: 'textWeight', label: 'LabelTextWeight', choices: WEIGHTS },
    { key: 'font', label: 'LabelFont', choices: FONTS },
    { key: 'textColor', label: 'LabelTextColor', choices: COLOURS, swatch: true },
    { key: 'textBackground', name: 'Background', choices: BACKGROUNDS, background: true },
    { key: 'dropShadow', label: 'LabelDropShadow', choices: SHADOWS },
    { key: 'position', label: 'LabelSubtitlePosition', choices: POSITIONS },
    { key: 'verticalPosition', label: 'LabelSubtitleVerticalPosition', stepper: { min: 0, max: 16 } }
];

const PATHS = {
    back: 'M15.4 5.4 8.8 12l6.6 6.6 1.4-1.4L11.6 12l5.2-5.2z',
    chev: 'M8.6 5.4 15.2 12l-6.6 6.6-1.4-1.4 5.2-5.2-5.2-5.2z',
    tick: 'M9 16.2 4.8 12l-1.4 1.4L9 19 21 7l-1.4-1.4z',
    reset: 'M12 5V2L8 6l4 4V7a5 5 0 1 1-5 5H5a7 7 0 1 0 7-7z'
};
const svg = (name, cls) => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true"><path d="${PATHS[name]}"/></svg>`;
const rowName = (row) => row.name || titleCase(globalize.translate(row.label));

export default class PlayerSubtitleSettings {
    constructor(options) {
        this.options = options;
        this.profile = options.profile || 'primary';
        this.draft = createDraft(this.profile);
        this.open = null;
        this.element = document.createElement('div');
        this.element.classList.add('playerSubtitleSettings', 'jfmod-sa', 'focuscontainer');
        this.element.innerHTML = globalize.translateHtml(template, 'core');
        this.rows = this.element.querySelector('.jfmod-saRows');

        this.onClick = this.onClick.bind(this);
        this.onKeyDown = this.onKeyDown.bind(this);
        this.onFocus = this.onFocus.bind(this);
        this.updateSubtitleLayout = this.updateSubtitleLayout.bind(this);
        this.element.addEventListener('click', this.onClick);
        this.element.addEventListener('keydown', this.onKeyDown);
        this.element.addEventListener('focusin', this.onFocus);
        document.documentElement.classList.add('playerSubtitleSettings-open');
        options.container.appendChild(this.element);
        window.addEventListener('resize', this.updateSubtitleLayout);
        this.render('textSize');
        this.updateSubtitleLayout();
    }

    /** The rows, or the values of the open setting in their place; `focusKey` is the stop to focus. */
    render(focusKey) {
        const value = this.draft.get();
        let html = '';
        if (this.open) {
            const row = ROWS.find(r => r.key === this.open);
            html += `<div class="jfmod-saRow jfmod-saBack" tabindex="0" data-stop="back">${svg('back', 'jfmod-saIc')}<span class="jfmod-saName">${escapeHtml(rowName(row))}</span></div><div class="jfmod-saHr"></div>`;
            row.choices.forEach(([v]) => {
                const current = (value[row.key] ?? '') === v;
                html += `<div class="jfmod-saRow jfmod-saOpt${current ? ' jfmod-saCur' : ''}" role="menuitemradio" aria-checked="${current}" tabindex="0" data-stop="v" data-v="${escapeHtml(v)}">`
                    + svg('tick', 'jfmod-saTick') + this.mark(row, v) + `<span class="jfmod-saName">${escapeHtml(choiceName(row.choices, v))}</span></div>`;
            });
        } else {
            ROWS.forEach(row => {
                const v = value[row.key];
                if (row.stepper) {
                    const n = parseInt(v, 10) || 0;
                    html += `<div class="jfmod-saRow" tabindex="0" data-stop="${row.key}"><span class="jfmod-saName">${escapeHtml(rowName(row))}</span><span class="jfmod-saStep">`
                        + `<i data-step="-1" class="${n <= row.stepper.min ? 'jfmod-saOff' : ''}">${svg('back', '')}</i><b>${n}</b><i data-step="1" class="${n >= row.stepper.max ? 'jfmod-saOff' : ''}">${svg('chev', '')}</i></span></div>`;
                } else {
                    html += `<div class="jfmod-saRow" role="menuitem" tabindex="0" data-stop="${row.key}"><span class="jfmod-saName">${escapeHtml(rowName(row))}</span>`
                        + `<span class="jfmod-saVal">${this.mark(row, v)}${escapeHtml(choiceName(row.choices, v))}</span>${svg('chev', 'jfmod-saChev')}</div>`;
                }
            });
            html += `<div class="jfmod-saHr"></div><div class="jfmod-saRow" role="menuitem" tabindex="0" data-stop="reset">${svg('reset', 'jfmod-saIc')}<span class="jfmod-saName">Reset to Defaults</span></div>`;
        }
        this.rows.innerHTML = html;
        // A setting's values stand alone, as in the mockup: no title or tabs above its back row.
        this.element.querySelector('.jfmod-saTabs').hidden = !!this.open;
        this.element.querySelector('.jfmod-saHead').hidden = !!this.open;
        this.element.querySelectorAll('.jfmod-saTab').forEach(tab => {
            tab.setAttribute('aria-selected', String(tab.dataset.profile === this.profile));
        });
        const target = focusKey && (this.rows.querySelector(focusKey === 'v' ? '.jfmod-saCur' : `[data-stop="${focusKey}"]`)
            || this.element.querySelector(`[data-stop="${focusKey}"]`));
        if (target) focusManager.focus(target);
    }

    mark(row, v) {
        if (row.swatch) return `<span class="jfmod-saSwatch" style="background:${escapeHtml(v || 'transparent')}"></span>`;
        if (row.background) return `<span class="jfmod-saBg" style="background:${escapeHtml(v || 'transparent')}"></span>`;
        return '';
    }

    stops() {
        return [this.element.querySelector('.jfmod-saTabs:not([hidden])'), ...this.rows.querySelectorAll('[data-stop]')].filter(Boolean);
    }

    selectProfile(profile) {
        if (profile === this.profile) return;
        this.draft.revert();
        this.profile = profile;
        this.draft = createDraft(profile);
        this.render('tabs');
    }

    openValues(key) {
        this.open = key;
        this.render('v');
        if (!this.rows.querySelector('.jfmod-saCur')) focusManager.focus(this.rows.querySelector('.jfmod-saOpt'));
    }

    /** Back to the rows on the setting; an unconfirmed preview goes. */
    closeValues() {
        const key = this.open;
        this.draft.revert();
        this.open = null;
        this.render(key);
    }

    step(row, delta) {
        const n = parseInt(this.draft.get()[row.key], 10) || 0;
        const next = Math.max(row.stepper.min, Math.min(row.stepper.max, n + delta));
        if (next !== n) this.draft.commit(row.key, next);
        this.render(row.key);
    }

    activate(stop) {
        const id = stop.dataset.stop;
        if (id === 'back') {
            this.closeValues();
        } else if (id === 'v') {
            this.draft.commit(this.open, stop.dataset.v);
            const key = this.open;
            this.open = null;
            this.render(key);
        } else if (id === 'reset') {
            this.draft.reset();
            this.render('reset');
        } else if (ROWS.some(r => r.key === id && r.choices)) {
            this.openValues(id);
        }
    }

    /** A remote's focus on a value previews it on the picture; a pointer's does not. */
    onFocus(event) {
        const stop = event.target.closest?.('[data-stop]');
        if (!stop || !this.open) return;
        if (stop.dataset.stop === 'v' && isRemoteFocus()) this.draft.preview(this.open, stop.dataset.v);
        else if (stop.dataset.stop === 'back') this.draft.revert();
    }

    onClick(event) {
        const tab = event.target.closest('.jfmod-saTab');
        if (tab) {
            this.selectProfile(tab.dataset.profile);
            return;
        }
        if (event.target.closest('.jfmod-saClose')) {
            this.options.onClose?.();
            return;
        }
        const stepper = event.target.closest('[data-step]');
        const stop = event.target.closest('[data-stop]');
        if (stepper && stop) {
            this.step(ROWS.find(r => r.key === stop.dataset.stop), parseInt(stepper.dataset.step, 10));
            return;
        }
        if (stop && stop.dataset.stop !== 'tabs') this.activate(stop);
    }

    onKeyDown(event) {
        // Remotes report keys a keyboard never would, so the name is normalised first.
        const key = keyboardnavigation.getKeyName(event);
        const stop = event.target.closest?.('[data-stop]');
        const take = () => {
            event.preventDefault();
            event.stopPropagation();
        };
        if (key === 'Escape' || key === 'Back') {
            // One level at a time: the values go back to the rows; the rows close the panel and bring the controls back. Kept from
            // the player's Back command, which would hide the controls it brings back.
            take();
            if (this.open) this.closeValues();
            else this.options.onClose?.();
            return;
        }
        if (key === 'ArrowUp' || key === 'ArrowDown') {
            take();
            const stops = this.stops();
            const next = stops[stops.indexOf(stop) + (key === 'ArrowUp' ? -1 : 1)];
            if (next) focusManager.focus(next);
            return;
        }
        if (key === 'ArrowLeft' || key === 'ArrowRight') {
            take();
            const delta = key === 'ArrowLeft' ? -1 : 1;
            if (stop?.dataset.stop === 'tabs') this.selectProfile(delta < 0 ? 'primary' : 'secondary');
            const row = ROWS.find(r => r.key === stop?.dataset.stop && r.stepper);
            if (row) this.step(row, delta);
            return;
        }
        if (key === 'Enter' && stop) {
            take();
            if (stop.dataset.stop !== 'tabs') this.activate(stop);
        }
    }

    updateSubtitleLayout() {
        this.options.player?.setSubtitleSettingsOpen?.(true, this.element.getBoundingClientRect().width);
    }

    destroy() {
        // A previewed value that was never kept goes when the panel does.
        this.draft.revert();
        this.element.removeEventListener('click', this.onClick);
        this.element.removeEventListener('keydown', this.onKeyDown);
        this.element.removeEventListener('focusin', this.onFocus);
        window.removeEventListener('resize', this.updateSubtitleLayout);
        this.options.player?.setSubtitleSettingsOpen?.(false);
        document.documentElement.classList.remove('playerSubtitleSettings-open');
        this.element.remove();
        this.options = null;
    }
}
