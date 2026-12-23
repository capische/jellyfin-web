import DOMPurify from 'dompurify';
import React, { type FC, useState } from 'react';
import dialogHelper from 'components/dialogHelper/dialogHelper';
import globalize from 'lib/globalize';
import { Button, DialogContent, Input } from './Controls';
import { mountDialog } from './dialogHost';
import { readEnvironment } from './Root';

interface DialogOptions {
    title?: string;
    text?: string;
    html?: string;
    /** The prompt's column instead of the full width (the server list's dialogs). */
    narrow?: boolean;
    /** On the TV and the phone a centred card over the dimmed page, its buttons stacked, the action above the safe answer, which keeps the first focus. */
    card?: boolean;
    dialogOptions?: Record<string, unknown>;
    buttons?: { id: string;
        name: string;
        description?: string;
        type?: string;
        /** Takes the first focus instead of the first button (the server list's main button sits last). */
        focus?: boolean }[];
}

export const showDesignDialog = (options: DialogOptions) => {
    const host = dialogHelper.createDialog({ removeOnClose: true, scrollY: false, ...options.dialogOptions });
    let result: string | undefined;
    let closing = false;
    const close = () => {
        if (!closing) dialogHelper.close(host);
    };
    const card = !!options.card && ['tv', 'phone'].includes(readEnvironment().device);
    const first = options.buttons?.find(button => button.focus) ?? options.buttons?.[0];
    const buttons = card ? options.buttons?.slice().reverse() : options.buttons;
    mountDialog(host, <DialogContent title={options.title} close={close} narrow={options.narrow || card}>
        <div data-ds-text='' dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(options.html || options.text || '') }} />
        <div className={card ? 'jfmod-cardFoot' : 'dlgfoot'}>{buttons?.map(button => <React.Fragment key={button.id}>
            <Button initialFocus={button === first} data-id={button.id} kind={button.type === 'delete' ? 'destroy' : undefined}
                className={[button.type === 'submit' && 'main', card && 'wide-btn'].filter(Boolean).join(' ') || undefined}
                onClick={() => {
                    if (!closing) result = button.id;
                    close();
                }}>{button.name}</Button>
            {button.description && <div className='help' dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(button.description) }} />}
        </React.Fragment>)}</div>
    </DialogContent>, close, false, undefined, card ? 'jfmod-cardPortal' : undefined);
    host.addEventListener('closing', () => {
        closing = true;
    });
    return dialogHelper.open(host).then(() => result ? result : Promise.reject(new Error('Dialog closed without resolving')));
};

interface PromptOptions {
    title?: string;
    label?: string;
    value?: string;
    description?: string;
    confirmText?: string
}
const Prompt: FC<PromptOptions & { submit: (value: string) => void;
    close: () => void }> = ({ submit, close, ...options }) => {
    const [value, setValue] = useState(options.value || '');
    return <DialogContent title={options.title} close={close} narrow><form onSubmit={event => {
        event.preventDefault();
        event.stopPropagation();
        submit(value);
    }}><Input initialFocus label={options.label || ''} value={value} help={options.description} onChange={event => setValue(event.target.value)} />
        <div className='dlgfoot'><Button type='submit' kind='main'>{options.confirmText || globalize.translate('ButtonOk')}</Button></div>
    </form></DialogContent>;
};
export const showDesignPrompt = (options: PromptOptions) => {
    const host = dialogHelper.createDialog({ removeOnClose: true, scrollY: false });
    let result: string | undefined;
    let closing = false;
    const close = () => {
        if (!closing) dialogHelper.close(host);
    };
    const submit = (value: string) => {
        if (!closing) result = value;
        setTimeout(close, 300);
    };
    mountDialog(host, <Prompt {...options} submit={submit} close={close} />, close);
    host.addEventListener('closing', () => {
        closing = true;
    });
    return dialogHelper.open(host).then(() => result ? result : Promise.reject(new Error('Prompt closed without resolving')));
};
