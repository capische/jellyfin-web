import DeleteIcon from '@mui/icons-material/Delete';
import EditIcon from '@mui/icons-material/Edit';
import CloseIcon from '@mui/icons-material/Close';
import SaveIcon from '@mui/icons-material/Save';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import FormControlLabel from '@mui/material/FormControlLabel';
import IconButton from '@mui/material/IconButton';
import Switch from '@mui/material/Switch';
import TextField from '@mui/material/TextField';
import Tooltip from '@mui/material/Tooltip';
import React, { createContext, type FC, type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

import { type DetailOption, detailLabelOf, detailMenuItems } from '../components/detailOptions';
import type { SecretChange } from './settingsApi';

/** A dot with its words: state is never said by colour alone (UX §13). */
export type StateKind = 'ok' | 'warn' | 'err' | 'off' | 'busy';

export const StatePill: FC<{ kind: StateKind; children: ReactNode }> = ({ kind, children }) => (
    <span className={`jfmod-state jfmod-state-${kind}`}><i aria-hidden='true' /><span>{children}</span></span>
);

export interface NoticeState {
    kind: 'ok' | 'warn' | 'err';
    text: string;
    action?: { label: string; run: () => void };
}

export const Notice: FC<{ notice: NoticeState | null }> = ({ notice }) => {
    if (!notice) return null;
    return (
        <div className={`jfmod-notice jfmod-notice-${notice.kind}`} role={notice.kind === 'err' ? 'alert' : 'status'}>
            <i aria-hidden='true' />
            <span className='jfmod-notice-text'>{notice.text}</span>
            {notice.action && (
                <span className='jfmod-notice-action'>
                    <Button variant='contained' color='inherit' onClick={notice.action.run}>{notice.action.label}</Button>
                </span>
            )}
        </div>
    );
};

interface SectionFrameProps {
    id: string;
    eyebrow: string;
    title: string;
    state?: { kind: StateKind; words: string };
    actions?: ReactNode;
    notice: NoticeState | null;
    children: ReactNode;
    onSave?: () => void;
    saving?: boolean;
    saveMeta?: string;
    /** A section's own main button in the footer's Save place, for a section without a Save (Indexers' Add Indexer); `saveMeta` is its status. */
    footerAction?: ReactNode;
    next?: { id: string; title: string };
    onGo: (id: string) => void;
}

/**
 * The setup wizard's Continue (user, 2026-10-15): the wizard provides it, and the step's section card shows it at the end of its
 * footer, in Save's style, beside Save. `blockers` is the one sentence saying what still blocks the step ("test Prowlarr after
 * saving it"), empty once the step is done: the footer shows it left of the buttons and Continue is refused while it is set (P7.FU4).
 * The settings page provides nothing, so its cards have no Continue.
 */
export const WizardContinueContext = createContext<{ blockers: string; run: () => void } | null>(null);

const NextButton: FC<{ next: { id: string; title: string }; onGo: (id: string) => void }> = ({ next, onGo }) => {
    const goNext = useCallback(() => onGo(next.id), [next.id, onGo]);
    return (
        <button type='button' className='jfmod-next' onClick={goNext}>
            Next: {next.title} →
        </button>
    );
};

/**
 * A save's confirmation beside its Save (ds.t9, user 2026-11-07): the notice a save ends with ("Saved.", or "Saved." and what
 * to do next) shows there with a green check instead of at the top, until the next edit in the same area. `onEdit` goes on
 * the area as a change and click capture: an input, a switch, a ticked box, a picked option or a row's move counts as an edit.
 */
export const useSavedNote = (notice: NoticeState | null) => {
    const saved = notice?.kind === 'ok' && notice.text.startsWith('Saved.') ? notice : null;
    const [dismissed, setDismissed] = useState<NoticeState | null>(null);
    const onEdit = useCallback((event: React.SyntheticEvent) => {
        if (!saved) return;
        const target = event.target as HTMLElement;
        if (event.type === 'change' || target.closest?.('[data-row-action], [role="option"]')) setDismissed(saved);
    }, [saved]);
    return { saved: saved && saved !== dismissed ? saved : null, rest: saved ? null : notice, onEdit };
};

export const SavedNote: FC<{ notice: NoticeState | null; id?: string }> = ({ notice, id }) => (notice ? (
    <span className='jfmod-savemeta jfmod-saved' role='status' data-savemeta={id}>
        <svg viewBox='0 0 24 24' aria-hidden='true' focusable='false'><path d='M9 16.17 4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z' /></svg>
        {notice.text}
    </span>
) : null);

/** One section of the checklist: eyebrow, heading, state, body, and the footer with Save and "Next". */
export const SectionFrame: FC<SectionFrameProps> = ({
    id, eyebrow, title, state, actions, notice, children, onSave, saving, saveMeta, footerAction, next, onGo
}) => {
    const wizardContinue = useContext(WizardContinueContext);
    // Only a section with a Save shows its confirmation beside it; one that saves as it changes (Interface) keeps the notice.
    const savedNote = useSavedNote(onSave ? notice : null);
    const topNotice = onSave ? savedNote.rest : notice;
    // With a Continue, the footer is a focuscontainer-right: on the TV, Right from Save lands on Continue, not on the token box's Test
    // icon, which sits up and to the right and was nearer. Left is left alone, so Save still reaches the rail (a focuscontainer-x
    // footer trapped it).
    return (
        <section className='jfmod-check-section' data-section={id} aria-labelledby={`jfmod-h-${id}`}
            onChangeCapture={savedNote.onEdit} onClickCapture={savedNote.onEdit}
        >
            <header className='jfmod-check-sechead'>
                <div>
                    {eyebrow && <div className='jfmod-eyebrow'>{eyebrow}</div>}
                    <h2 id={`jfmod-h-${id}`} tabIndex={-1}>{title}</h2>
                    {state && <StatePill kind={state.kind}>{state.words}</StatePill>}
                </div>
                {actions && <div className='jfmod-sec-actions'>{actions}</div>}
            </header>
            <div className='jfmod-check-secbody'>
                <Notice notice={topNotice} />
                {children}
            </div>
            {(onSave || footerAction || next || wizardContinue) && (
                <footer className={wizardContinue ? 'jfmod-check-secfoot jfmod-wizardfoot focuscontainer-right' : 'jfmod-check-secfoot'}>
                    {wizardContinue?.blockers && (
                        <span className='jfmod-blockers' id='jfmod-blockers' data-wizard-blockers=''>
                            <svg viewBox='0 0 24 24' aria-hidden='true' focusable='false'>
                                <rect x='5' y='11' width='14' height='10' rx='1.5' />
                                <path d='M8 11V7.5A4 4 0 0 1 16 7.5V11' />
                            </svg>
                            <span><b>To continue,</b> {wizardContinue.blockers}.</span>
                        </span>
                    )}
                    {onSave && (
                        <Button variant='contained' onClick={onSave} disabled={saving} data-submit={id}>
                            {saving ? 'Saving…' : 'Save'}
                        </Button>
                    )}
                    {footerAction}
                    {savedNote.saved ? <SavedNote notice={savedNote.saved} id={id} /> : saveMeta && <span className='jfmod-savemeta' data-savemeta={id}>{saveMeta}</span>}
                    {next && <NextButton next={next} onGo={onGo} />}
                    {wizardContinue && (
                        // Refused with aria-disabled, never `disabled`, so a remote keeps its focus on it; pressing it does nothing.
                        <Button variant='contained' className='jfmod-continue' data-wizard='continue' onClick={wizardContinue.blockers ? undefined : wizardContinue.run}
                            aria-disabled={wizardContinue.blockers ? true : undefined} aria-describedby={wizardContinue.blockers ? 'jfmod-blockers' : undefined}
                            title={wizardContinue.blockers ? `Not yet: ${wizardContinue.blockers}` : undefined}
                        >
                            Continue
                        </Button>
                    )}
                </footer>
            )}
        </section>
    );
};

/**
 * The marks of a required field (user, 2026-10-19, `design/guides/settings-field.md`): the asterisk is the label's CSS
 * `::after` (not MUI's `required`, whose DOM text would change the accessible name every runner finds the field by), and
 * the input says `aria-required` for screen readers.
 */
export const REQUIRED_SLOTS = { inputLabel: { className: 'jfmod-required' }, htmlInput: { 'aria-required': true } };

interface SecretFieldProps {
    id: string;
    label: string;
    /** The labelled, unconfigured field is required (a Prowlarr key to add the source); the Configured box needs no mark. */
    required?: boolean;
    configured: boolean;
    change: SecretChange;
    onChange: (change: SecretChange) => void;
    /**
     * A test of the saved secret, offered as the first icon in its box; its words and result sit under the box. With `typed`,
     * the field being typed holds the Test too (ds.t9): `run` then tests the typed value without saving it.
     */
    test?: { id: string; label: string; run: () => void; disabled?: boolean; help?: ReactNode; result: NoticeState | null; state: TestState; typed?: boolean };
    /** A Save at the end of the input (user, 2026-10-09): it saves just this secret, and the caller then starts the field's test. */
    save?: { label: string; run: () => void; busy?: boolean };
    /**
     * The page where the secret is found (Prowlarr's General settings, P7.FU9; MDBList's Preferences, ds.t9): a link at the
     * right end of the field's label line, in every state, opened in a new tab. `text` is its words, `title` its tooltip.
     */
    keyPage?: { href: string; title: string; text: string };
}

/**
 * An icon-only action (user, 2026-10-07 and 2026-10-08): in a secret's box and in every settings list row. Grey, or red when
 * it destroys, as the labelled buttons are; round, at least 40 px. Its name is its aria-label and its tooltip, and names
 * the row it acts on ("Remove Prowlarr 1337x"). While busy or refused it is marked aria-disabled rather than disabled, as
 * the settings area refuses controls: the element and its tooltip stay, so the focus a remote put on it stays too (Codex
 * review 1, P2 1). `data` carries its data attributes (`data-secret-action`, `data-row-action`, …).
 */
export const IconAction: FC<{
    label: string; red?: boolean; disabled?: boolean; refused?: boolean; onClick: () => void; data: Record<string, string | undefined>; children: ReactNode;
    /** The tooltip when it says more than the name (a Test icon's last check), and extra classes. */
    tip?: string; className?: string;
}> = ({ label, red, disabled, refused, onClick, data, children, tip, className }) => {
    const attributes = Object.fromEntries(Object.entries(data).filter(([, value]) => value !== undefined).map(([key, value]) => [`data-${key}`, value]));
    // `disabled` is busy (a request is out); `refused` is "not here" (Move Up on the first row): both keep the focus.
    const off = disabled || refused;
    return (
        <Tooltip title={tip ?? label}>
            <IconButton className={`jfmod-iconbtn jfmod-iconbtn-${red ? 'red' : 'grey'}${disabled ? ' jfmod-busy' : ''}${className ? ' ' + className : ''}`} aria-label={label}
                aria-disabled={off || undefined} onClick={off ? undefined : onClick} {...attributes}
            >
                {children}
            </IconButton>
        </Tooltip>
    );
};

/** What a Test icon shows: untested, running, passed or failed; when it last checked and why it failed go in its tooltip. */
export interface TestState {
    kind: 'idle' | 'testing' | 'ok' | 'fail';
    checkedAt?: string | null;
    reason?: string | null;
}

/** A date and time in the viewer's locale, as the Dashboard page's `when` writes them. */
const localeWhen = (value: string) => {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? value : parsed.toLocaleString();
};

const testTip = (label: string, test: TestState) => {
    const checked = test.checkedAt ? ` · last checked ${localeWhen(test.checkedAt)}` : '';
    const reason = test.reason ? `: ${test.reason}` : '';
    switch (test.kind) {
        case 'testing': return `${label} — testing…`;
        case 'fail': return `${label} — failed${reason}${checked}`;
        case 'ok': return `${label} — passed${checked}`;
        default: return `${label} — not tested yet`;
    }
};

/**
 * The Test icon's glyph (user, 2026-10-09, design C2 "Gauge"): signal arcs with a needle across them. It is the whole
 * indicator: the needle sweeps while the test runs, a pass colours the glyph green, a failure red with the needle dropped.
 * The classes on the button (`jfmod-testing`, `jfmod-test-ok`, `jfmod-test-fail`) drive it; the words are said by the live
 * status beside the icon, and the tooltip adds when it last checked or why it failed.
 */
const TestSignal: FC = () => (
    <svg className='jfmod-testsig' viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth='2.7' strokeLinecap='round' aria-hidden='true'>
        <path d='M8.46 16.46A5 5 0 0 1 15.54 16.46' />
        <path d='M5.64 13.64A9 9 0 0 1 18.36 13.64' />
        <path d='M2.81 10.81A13 13 0 0 1 21.19 10.81' />
        <circle cx='12' cy='19.2' r='1.7' fill='currentColor' stroke='none' />
        <g className='jfmod-testsig-needle'>
            <path className='jfmod-testsig-cut' d='M12 19.2L16.2 7.2' strokeWidth='5.4' />
            <path d='M12 19.2L16.2 7.2' />
        </g>
    </svg>
);

export const TestIcon: FC<{
    label: string; test: TestState; busy?: boolean; refused?: boolean; onClick: () => void; data: Record<string, string | undefined>;
}> = ({ label, test, busy, refused, onClick, data }) => (
    <IconAction label={label} tip={refused ? label : testTip(label, test)} disabled={busy || test.kind === 'testing'} refused={refused} onClick={onClick}
        data={{ ...data, 'test-state': test.kind }}
        className={`jfmod-iconbtn-test${test.kind === 'testing' ? ' jfmod-testing' : ''}${test.kind === 'ok' ? ' jfmod-test-ok' : ''}${test.kind === 'fail' ? ' jfmod-test-fail' : ''}`}
    >
        <span className='jfmod-testglyph' aria-hidden='true'><TestSignal /></span>
    </IconAction>
);

const SecretIcon: FC<{ label: string; red?: boolean; onClick: () => void; action: string; children: ReactNode }> = ({
    label, red, onClick, action, children
}) => (
    <IconAction label={label} red={red} onClick={onClick} data={{ 'secret-action': action }}>{children}</IconAction>
);

/** Where to get a secret, at the right of its label line (P7.FU9, ds.t9). */
const keyPageLink = (keyPage: SecretFieldProps['keyPage']) => (keyPage ? (
    <a className='jfmod-keypage' href={keyPage.href} target='_blank' rel='noopener noreferrer' title={keyPage.title}
        data-secret-action='key-page'>{keyPage.text}<span aria-hidden='true'> ↗</span></a>
) : null);

/** A secret's label line: its name (with the required mark while nothing is stored) and where to get it. */
const SecretHead: FC<{ label: string; marked: boolean; keyPage: SecretFieldProps['keyPage'] }> = ({ label, marked, keyPage }) => (
    <div className='jfmod-secret-head'>
        <span className={marked ? 'jfmod-secret-label jfmod-required' : 'jfmod-secret-label'}>{label}</span>
        {keyPageLink(keyPage)}
    </div>
);

/**
 * How the field being typed is named: with a label line above it (a stored secret, or one with a key page) it has no floating
 * label, and a stored secret's shows a placeholder; its accessible name still says which secret it is.
 */
const secretInputNaming = (label: string, configured: boolean, headed: boolean) => {
    if (!headed) return { fieldNaming: { label }, accessibleName: undefined };
    return {
        fieldNaming: { className: 'jfmod-secret-input', placeholder: configured ? 'New value' : undefined, hiddenLabel: true },
        accessibleName: { 'aria-label': configured ? `New ${label}` : label }
    };
};

/**
 * The icons inside the field being typed, at its right end, as the Configured box holds its own (user, 2026-10-09): Test (the
 * typed value, ds.t9), Save and Keep the Saved One. Test and Save are refused until something is typed.
 */
const SecretInputButtons: FC<{
    typed: boolean; configured: boolean; test: SecretFieldProps['test']; save: SecretFieldProps['save']; keep: () => void;
}> = ({ typed, configured, test, save, keep }) => (
    <span className='jfmod-secret-inputrow'>
        {test?.typed && (
            <TestIcon label={test.label} test={typed ? test.state : { kind: 'idle' }} busy={test.disabled}
                refused={!typed} onClick={test.run} data={{ 'secret-action': 'test', test: test.id }} />
        )}
        {save && (
            <IconAction label={save.label} refused={!typed} disabled={save.busy} onClick={save.run} data={{ 'secret-action': 'save' }}><SaveIcon /></IconAction>
        )}
        {configured && (
            <IconAction label='Keep the Saved One' onClick={keep} data={{ 'secret-action': 'keep' }}><CloseIcon /></IconAction>
        )}
    </span>
);

/**
 * A write-only secret (PHASE7 §5.1): "Configured" with Replace and Clear, a pending clear with Undo, and an
 * input only while a replacement is being typed. The page never receives, holds or logs a stored value.
 * Sections key it by their revision, so a save returns it to "Configured" instead of an empty "New …" input.
 */
export const SecretField: FC<SecretFieldProps> = ({ id, label, required, configured, change, onChange, test, save, keyPage }) => {
    const [editing, setEditing] = useState(false);
    const undo = useCallback(() => onChange({ action: 'unchanged', value: null }), [onChange]);
    const type = useCallback((event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => onChange(event.target.value ?
        { action: 'replace', value: event.target.value } : { action: 'unchanged', value: null }), [onChange]);
    const keep = useCallback(() => {
        setEditing(false);
        onChange({ action: 'unchanged', value: null });
    }, [onChange]);
    const replace = useCallback(() => setEditing(true), []);
    const clear = useCallback(() => onChange({ action: 'clear', value: null }), [onChange]);
    const replacing = editing || change.action === 'replace' || !configured;
    const typedNow = change.action === 'replace' && !!change.value;
    // Enter in the input saves it, as the Save beside it does. Only the input's own Enter: the field also holds Test, whose
    // Enter must test the typed value, not save it.
    const saveOnEnter = useCallback((event: React.KeyboardEvent) => {
        if (save && event.key === 'Enter' && event.target instanceof HTMLInputElement && typedNow && !save.busy) {
            event.preventDefault();
            save.run();
        }
    }, [save, typedNow]);
    // The box holds icon-only actions, Test (when the secret has one), Replace and Clear, in that order (user, 2026-10-07);
    // Undo, which takes back a pending clear, is an ordinary grey button the size of Save.
    // The label line: the secret's name and, when it has one, where to get it. A secret with nothing stored and no key page
    // keeps MUI's floating label instead.
    const headed = configured || !!keyPage;
    const head = headed && <SecretHead label={label} marked={!!required && !configured} keyPage={keyPage} />;
    const below = test && (
        <div className='jfmod-secret-below'>
            {test.help && <div className='fieldDescription'>{test.help}</div>}
            {test.result && <div data-secret-test-result=''><Notice notice={test.result} /></div>}
        </div>
    );
    if (change.action === 'clear') {
        return (
            <div className='jfmod-secret jfmod-secret-pending'>
                {head}
                <div className='jfmod-secret-row'>
                    <span className='jfmod-secret-state'>Will be removed on save</span>
                    <Button variant='contained' color='inherit' onClick={undo}>Undo</Button>
                </div>
                {below}
            </div>
        );
    }
    if (replacing) {
        const typed = typedNow;
        // A stored secret's edit field is the Configured box in another state: a placeholder, no floating label (its height and
        // text start are the box's, see settings.scss); a secret with nothing stored keeps its labelled field.
        const { fieldNaming, accessibleName } = secretInputNaming(label, configured, headed);
        const requiredMarks = required && !configured ? REQUIRED_SLOTS : undefined;
        const buttons = (save || configured || test?.typed) && (
            <SecretInputButtons typed={typed} configured={configured} test={test} save={save} keep={keep} />
        );
        return (
            <div className='jfmod-secret'>
                {/* The header stays while a replacement is typed, as in the Configured view (user, 2026-10-10); the input's own
                    label is then a short prompt, and its accessible name still says which secret it replaces. */}
                {head}
                <TextField
                    id={id}
                    {...fieldNaming}
                    type='password'
                    autoComplete='off'
                    fullWidth
                    margin='dense'
                    value={change.action === 'replace' ? change.value ?? '' : ''}
                    onChange={type}
                    onKeyDown={saveOnEnter}
                    slotProps={{
                        input: { endAdornment: buttons || undefined },
                        inputLabel: headed ? undefined : requiredMarks?.inputLabel,
                        htmlInput: { ...accessibleName, ...requiredMarks?.htmlInput }
                    }}
                />
                {below}
            </div>
        );
    }
    return (
        <div className='jfmod-secret'>
            {head}
            <div className='jfmod-secret-row'>
                <span className='jfmod-secret-state'><span className='jfmod-lock' aria-hidden='true' />Configured</span>
                {test && <span className='jfmod-teststatus' aria-live='polite'>{test.state.kind === 'testing' ? 'Testing…' : ''}</span>}
                {test && (
                    <TestIcon label={test.label} test={test.state} busy={test.disabled} onClick={test.run} data={{ 'secret-action': 'test', test: test.id }} />
                )}
                <SecretIcon label='Replace' onClick={replace} action='replace'><EditIcon /></SecretIcon>
                <SecretIcon label='Clear' red onClick={clear} action='clear'><DeleteIcon /></SecretIcon>
            </div>
            {below}
        </div>
    );
};

/**
 * An example in a field's help line that fills the field when pressed (P7.FU9): an inline text button in the page's link
 * look, through the field's own change path, so Save sees it as typed; focus then goes to the field's input.
 */
export const FillExample: FC<{ value: string; onFill: (value: string) => void }> = ({ value, onFill }) => {
    const fill = useCallback((event: React.MouseEvent<HTMLButtonElement>) => {
        const input = event.currentTarget.closest('.MuiFormControl-root')?.querySelector('input');
        onFill(value);
        input?.focus();
    }, [onFill, value]);
    return <button type='button' className='jfmod-example' aria-label={`Use ${value}`} onClick={fill}>{value}</button>;
};

/** A field of a flat settings form: the DTO key, how to edit it and what to say about it. */
export interface FieldSpec {
    key: string;
    label: string;
    type: 'bool' | 'int' | 'number' | 'text' | 'select' | 'list';
    /** A select's choices; with `detail`, an option is two lines in the open menu and the closed select shows just its label (P4.FU17). */
    options?: DetailOption[];
    help?: ReactNode;
    /** An emptied number is sent as null (the server's nullable fields), not NaN. */
    optional?: boolean;
    /** The field must hold a value to save: its label ends with the asterisk (`.jfmod-required`) and its input `aria-required`. */
    required?: boolean;
    /** What an empty field means, shown in it ("Off" for Prowlarr's Sync every, ds.t9); the label then stays small above it. */
    placeholder?: string;
}

export type Draft = Record<string, unknown>;

type FieldChange = (key: string, value: unknown) => void;

/**
 * MUI draws a select as a `div[role=combobox]`, which upstream's focusManager does not count as focusable: the TV's arrows
 * skipped it (whole-review chunk 4b, P2 3). Its trigger takes the `focusable` class the spatial navigation looks for;
 * Enter opens it, and `shell/dpadModals` drives the open menu.
 */
export const FOCUSABLE_SELECT = { select: { SelectDisplayProps: { className: 'focusable' } } };

/** A required select: MUI puts `aria-required` on a select's hidden native input, so the combobox the user meets takes it itself. */
const REQUIRED_SELECT_SLOTS = {
    inputLabel: REQUIRED_SLOTS.inputLabel,
    select: { SelectDisplayProps: { className: 'focusable', 'aria-required': true as const } }
};

const parseList = (text: string) => text.split(',').map(part => part.trim()).filter(Boolean);

/**
 * A comma-separated list keeps the text as typed while it is edited, so `2000,` keeps its comma (whole-review chunk 4b,
 * P2 2); the parsed list is what the draft holds. A change from outside (a reload) shows the new list.
 */
const ListField: FC<{ field: FieldSpec; value: unknown; onChange: FieldChange }> = ({ field, value, onChange }) => {
    const list = useMemo(() => (Array.isArray(value) ? value.map(String) : []), [value]);
    const [text, setText] = useState(() => list.join(', '));
    useEffect(() => {
        setText(current => (parseList(current).join(',') === list.join(',') ? current : list.join(', ')));
    }, [list]);
    const edit = useCallback((event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
        setText(event.target.value);
        onChange(field.key, parseList(event.target.value));
    }, [field.key, onChange]);
    const tidy = useCallback(() => setText(list.join(', ')), [list]);
    return (
        <TextField
            fullWidth margin='dense' label={field.label} helperText={field.help} value={text} onChange={edit} onBlur={tidy}
            slotProps={field.required ? REQUIRED_SLOTS : undefined}
        />
    );
};

/** One control of a FieldForm, chosen by the field's type. */
const FieldControl: FC<{ field: FieldSpec; value: unknown; onChange: FieldChange }> = ({ field, value, onChange }) => {
    const { key, type, optional } = field;
    const toggle = useCallback((event: React.ChangeEvent<HTMLInputElement>) => onChange(key, event.target.checked), [key, onChange]);
    const choose = useCallback((event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => onChange(key, event.target.value || null), [key, onChange]);
    const edit = useCallback((event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
        const text = event.target.value;
        if (type === 'int') onChange(key, text === '' && optional ? null : parseInt(text, 10));
        else if (type === 'number') onChange(key, text === '' && optional ? null : Number(text));
        else onChange(key, text);
    }, [key, type, optional, onChange]);
    if (type === 'bool') {
        return (
            <div className='jfmod-switchfield'>
                <FormControlLabel
                    control={<Switch checked={!!value} onChange={toggle} />}
                    label={field.label}
                />
                {field.help && <div className='fieldDescription jfmod-checkdesc'>{field.help}</div>}
            </div>
        );
    }
    if (type === 'select') {
        const slots = field.required ? REQUIRED_SELECT_SLOTS : FOCUSABLE_SELECT;
        const options = field.options ?? [];
        const detailed = options.some(option => option.detail);
        return (
            <TextField
                select fullWidth margin='dense' label={field.label} helperText={field.help}
                value={value ?? ''} onChange={choose}
                slotProps={detailed ? { ...slots, select: { ...slots.select, renderValue: detailLabelOf(options) } } : slots}
            >
                {detailMenuItems(options)}
            </TextField>
        );
    }
    if (type === 'list') return <ListField field={field} value={value} onChange={onChange} />;
    let shown = '';
    if (value !== null && value !== undefined) shown = String(value);
    const shrunk = field.placeholder ? { inputLabel: { shrink: true } } : undefined;
    return (
        <TextField
            fullWidth margin='dense' label={field.label} helperText={field.help} placeholder={field.placeholder}
            type={type === 'int' || type === 'number' ? 'number' : 'text'}
            value={shown}
            onChange={edit}
            slotProps={field.required ? REQUIRED_SLOTS : shrunk}
        />
    );
};

/** Only a required field is marked, with the asterisk at the end; no field says "(Optional)" (user, 2026-10-19). */
export const FieldForm: FC<{ fields: FieldSpec[]; draft: Draft; onChange: FieldChange }> = ({
    fields, draft, onChange
}) => (
    <div className='jfmod-group'>
        {fields.map(field => (
            <FieldControl key={field.key} value={draft[field.key]} onChange={onChange} field={field} />
        ))}
    </div>
);

/** Picks the request's keys out of a DTO, so a PATCH never carries a read-only field the server would refuse. */
export const pick = (source: Draft, keys: string[]) => Object.fromEntries(keys.map(key => [key, source[key] ?? null]));

interface PendingConfirm {
    title: string;
    text: string;
    action: string;
    onConfirm: () => void;
}

/**
 * A confirmation as an MUI dialog rather than `window.confirm` (REVIEW-2026-09-24 S8-R2): a native dialog is one a TV
 * remote may not be able to answer, and upstream never uses it. The dialog is an ordinary MUI modal, so on the TV
 * `shell/dpadModals` gives it arrows, Enter and Back, and Back returns focus to the button that opened it. Focus
 * starts on Cancel, so an Enter pressed by mistake removes nothing.
 */
export const useConfirm = (): [ReactNode, (pending: PendingConfirm) => void] => {
    const [pending, setPending] = useState<PendingConfirm | null>(null);
    // The confirmation runs once: a second press that lands before the dialog closes finds it already taken (Codex delta
    // review 8, P2 4, repeated activation).
    const pendingNow = useRef<PendingConfirm | null>(null);
    pendingNow.current = pending;
    const close = useCallback(() => {
        pendingNow.current = null;
        setPending(null);
    }, []);
    const confirm = useCallback(() => {
        const current = pendingNow.current;
        pendingNow.current = null;
        setPending(null);
        current?.onConfirm();
    }, []);
    const element = pending && (
        <Dialog open onClose={close} maxWidth='xs' fullWidth className='jfmod-settingsDialog' data-jfmod-confirm=''>
            <DialogTitle>{pending.title}</DialogTitle>
            <DialogContent><p className='jfmod-lead'>{pending.text}</p></DialogContent>
            <DialogActions>
                {/* eslint-disable-next-line jsx-a11y/no-autofocus -- a destructive confirmation starts on Cancel (MUI's own idiom) */}
                <Button variant='contained' color='inherit' autoFocus onClick={close} data-jfmod-confirm='cancel'>Cancel</Button>
                <Button variant='contained' color='error' onClick={confirm} data-jfmod-confirm='confirm'>{pending.action}</Button>
            </DialogActions>
        </Dialog>
    );
    return [element, setPending];
};

/**
 * A fixed-height scrolling list (user, 2026-10-09): a tab stop with a visible ring, so the keyboard and the TV's remote can
 * reach it, and the arrows scroll it while it has room to go and then let go, so the focus moves on (a remote has no wheel).
 * Its class `focusable` is what upstream's spatial navigation looks for.
 */
export const ScrollList: FC<{ label: string; children: ReactNode }> = ({ label, children }) => {
    const area = useRef<HTMLDivElement>(null);
    const scroll = useCallback((event: React.KeyboardEvent<HTMLDivElement>) => {
        const node = area.current;
        const down = event.key === 'ArrowDown';
        // Only from the region itself: an action inside a row keeps the arrows for moving between rows.
        if (!node || event.target !== node || (!down && event.key !== 'ArrowUp')) return;
        const room = down ? node.scrollHeight - node.clientHeight - node.scrollTop > 1 : node.scrollTop > 0;
        if (!room) return;
        event.preventDefault();
        event.stopPropagation();
        node.scrollTop += (down ? 1 : -1) * parseFloat(getComputedStyle(node).fontSize) * 3;
    }, []);
    return (
        // A region that scrolls has to be reachable without a pointer (WCAG 2.1.1), hence the tab stop on a non-interactive role.
        // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions, jsx-a11y/no-noninteractive-tabindex
        <div ref={area} className='jfmod-blist jfmod-scrolllist focusable' role='region' aria-label={label} tabIndex={0} onKeyDown={scroll}>
            {children}
        </div>
    );
};

/** When something happened, small and dim, in the viewer's locale. */
export const WhenLine: FC<{ words: string; at?: string | null }> = ({ words, at }) => (
    at ? <time className='jfmod-when' dateTime={at}>{words} {localeWhen(at)}</time> : null
);
