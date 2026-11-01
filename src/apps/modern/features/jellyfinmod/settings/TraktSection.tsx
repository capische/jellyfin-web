import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import LinkOffIcon from '@mui/icons-material/LinkOff';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import PersonIcon from '@mui/icons-material/Person';
import WarningIcon from '@mui/icons-material/Warning';
import Button from '@mui/material/Button';
import FormControlLabel from '@mui/material/FormControlLabel';
import Switch from '@mui/material/Switch';
import { type Query, useQuery } from '@tanstack/react-query';
import type { Api } from '@jellyfin/sdk/lib/api';
import React, { type FC, type ReactNode, useCallback, useEffect, useState } from 'react';

import layoutManager from 'components/layoutManager';
import { copy as copyText } from 'scripts/clipboard';

import { flatButtonClass } from '../utils/flatButton';
import { type SectionProps, summariseTrakt, type TraktMe, type TraktOptions, type TraktPerson, traktWhen } from './settingsSections';
import { problemText, request, requestServer } from './settingsApi';
import { IconAction, type NoticeState, SectionFrame, StatePill, useConfirm } from './settingsWidgets';
import { clock, TraktActivityGroup } from './TraktActivity';

import '../components/slowSetup.scss';

/** How often the Home notice reads the Phase 13 export's state again (Phase 13; T5 moves the notice to the person). */
export const TRAKT_POLL_MS = 60000;

/** The Phase 13 export's query, shared by the Home notice (Phase 13 plumbing, removed in T6). */
export const traktExportKey = (api: Api) => ['JellyfinMod', api.basePath, 'TraktExport'];

/** The stock Trakt plugin's page in the Dashboard (the Phase 13 Home notice's Reconnect; removed in T6). */
export const TRAKT_PLUGIN_PAGE = '#/configurationpage?name=trakt';

/** The person's own Trakt state (`GET /JellyfinMod/Trakt/Me`, Phase 14), shared by the section and the rail. */
export const traktMeKey = (api: Api) => ['JellyfinMod', api.basePath, 'TraktMe'];

/** Every 2 seconds while a code waits on trakt.tv (the page goes on by itself once approved), else every minute. */
export const traktMePoll = (query: Query<TraktMe>) => (query.state.data?.connecting || query.state.data?.account?.syncing ? 2000 : 60000);

type Options = Partial<TraktOptions>;

/** What one switch saves, its label and its help. */
interface OptionSpec {
    key: keyof Omit<TraktOptions, 'excludedLibraries'>;
    label: string;
    help?: ReactNode;
}

const CAREFUL = <span className='jfmod-careful'>Careful:</span>;

/** Advanced's groups under their bands (approved mockup c, `reviews/trakt-native/mockup`). */
const ADVANCED: { band: string; options: OptionSpec[] }[] = [
    { band: 'While you watch', options: [
        { key: 'scrobble', label: 'Show what I am watching on Trakt', help: 'Trakt shows it as watching now and counts it when it ends.' },
        { key: 'markWatched', label: 'Mark watched on Trakt when I mark it watched here' },
        { key: 'markUnwatched', label: 'Mark unwatched on Trakt when I mark it unwatched here' }
    ] },
    { band: 'Sync', options: [
        { key: 'sendMissing', label: 'Send watches Trakt is missing', help: 'Each sync sends what you watched here that Trakt does not have, with its time.' },
        { key: 'removeUnwatched', label: 'Remove Trakt plays of titles unwatched here', help: <>{CAREFUL} this removes plays from your Trakt history.</> }
    ] },
    { band: 'Bring from Trakt', options: [
        { key: 'importWatched', label: 'Mark watched here what I watched on Trakt' },
        { key: 'importProgress', label: 'Bring resume points from Trakt', help: 'Where you stopped in another app.' },
        { key: 'importUnwatched', label: 'Mark unwatched here what Trakt has no play of', help: <>{CAREFUL} this clears watched marks here for everything Trakt has not seen.</> }
    ] },
    { band: 'Collection', options: [
        { key: 'collection', label: 'Add my library to my Trakt collection', help: 'Your Trakt collection lists what you have. Watches do not need it.' },
        { key: 'collectionKeep', label: 'Keep titles in my collection after their files are deleted' },
        { key: 'collectionDetails', label: 'Send file details to my collection', help: 'Resolution, HDR and audio of each file.' }
    ] }
];

/** The defaults a new account starts with (D188), shown dimmed in Advanced while nobody is connected. */
const DEFAULTS: TraktOptions = {
    sendWatches: true, bringWatches: true, scrobble: true, markWatched: true, markUnwatched: false, sendMissing: true, removeUnwatched: false,
    importWatched: true, importProgress: true, importUnwatched: false, collection: false, collectionKeep: true, collectionDetails: true,
    detailedLogs: false, excludedLibraries: []
};

/** How the last sign-in ended without linking, in a sentence. */
const OUTCOME: Record<string, string> = {
    denied: 'The code was refused on trakt.tv, so Trakt is not connected. Connect Trakt again for a new code.',
    used: 'That code was already used, so Trakt is not connected. Connect Trakt again for a new code.',
    expired: 'The code ran out before it was entered on trakt.tv. Connect Trakt again for a new code.',
    failed: 'Trakt did not finish the sign-in. Connect Trakt again to try once more.'
};

/** `today`, `yesterday` or `28 Oct`: the day of a state, for "Connected today" and "Sign-in expired 28 Oct". */
const dayWords = (iso: string) => traktWhen(iso).replace(/ \d{1,2}:\d{2}.*$/, '');

/** The account's Trakt avatar, or the person glyph on the grey disc when there is none. */
const TraktAvatar: FC<{ url?: string | null }> = ({ url }) => {
    const [failed, setFailed] = useState<string | null>(null);
    const onError = useCallback(() => setFailed(url ?? null), [url]);
    if (url && failed !== url) return <img className='jfmod-traktAvatar' src={url} alt='' aria-hidden='true' referrerPolicy='no-referrer' onError={onError} />;
    return <span className='jfmod-traktAvatar jfmod-traktAvatar-none' aria-hidden='true'><PersonIcon /></span>;
};

/** One switch row. `dim` draws it dimmed and refuses presses (aria-disabled, so a TV keeps its focus). */
const OptionSwitch: FC<{ spec: OptionSpec; value: boolean; dim: boolean; save: (change: Options) => void }> = ({ spec, value, dim, save }) => {
    const onChange = useCallback((event: React.ChangeEvent<HTMLInputElement>) => save({ [spec.key]: event.target.checked }), [save, spec.key]);
    // Browsers toggle a checkbox on Space only; a remote has no Space, so its OK (Enter) toggles the switch too.
    const onKeyDown = useCallback((event: React.KeyboardEvent<HTMLButtonElement>) => {
        if (event.key !== 'Enter') return;
        event.preventDefault();
        if (!event.repeat) save({ [spec.key]: !value });
    }, [save, spec.key, value]);
    return (
        <div className={'jfmod-brow' + (dim ? ' jfmod-traktOff' : '')} data-jfmod-trakt={spec.key}>
            <div className='jfmod-brow-main'>
                <FormControlLabel
                    control={<Switch checked={value} onChange={onChange} onKeyDown={onKeyDown} slotProps={{ input: { 'aria-disabled': dim || undefined } }} />}
                    label={spec.label} />
                {spec.help && <div className='fieldDescription'>{spec.help}</div>}
            </div>
        </div>
    );
};

/** The minutes a code still works, read again every 15 seconds while it is shown. */
const useMinutesLeft = (expiresAt: string | undefined) => {
    const [now, setNow] = useState(() => Date.now());
    useEffect(() => {
        if (!expiresAt) return;
        // From the moment a code appears, not from when the section mounted.
        setNow(Date.now());
        const timer = window.setInterval(() => setNow(Date.now()), 15000);
        return () => window.clearInterval(timer);
    }, [expiresAt]);
    return expiresAt ? Math.max(0, Math.ceil((new Date(expiresAt).getTime() - now - 1000) / 60000)) : 0;
};

/**
 * Settings › Trakt (Phase 14, T1; approved mockups a, b and c in `reviews/trakt-native/mockup`): JellyfinMod's own Trakt
 * connection for the signed-in person. In order: the stock Trakt plugin's row while it is on (administrators); the account
 * bar (Connect Trakt, the code while connecting, or the linked account with Disconnect); the lead; the two top switches and the
 * sync line (drawn off and dimmed until an account links); Advanced, closed; and for administrators the other people on this
 * server. Sync Now and Activity come with T2 and T3.
 */
export const TraktSection: FC<SectionProps> = props => {
    const { api, data } = props;
    const [restarting, setRestarting] = useState(false);
    const status = useQuery({
        queryKey: traktMeKey(api),
        queryFn: () => request<TraktMe>(api, 'GET', 'Trakt/Me'),
        enabled: !!data.traktMe,
        initialData: data.traktMe,
        retry: false,
        // After Restart Jellyfin Now the server is read again every 3 seconds until it answers.
        refetchInterval: (query: Query<TraktMe>) => (restarting ? 3000 : traktMePoll(query))
    });
    const me = status.data ?? data.traktMe;
    const people = useQuery({
        queryKey: [...traktMeKey(api), 'Accounts'],
        queryFn: () => request<TraktPerson[]>(api, 'GET', 'Trakt/Accounts'),
        enabled: !!me?.isAdmin,
        retry: false
    });
    const [busy, setBusy] = useState(false);
    const [notice, setNotice] = useState<NoticeState | null>(null);
    const [confirmDialog, ask] = useConfirm();
    const minutesLeft = useMinutesLeft(me?.connecting?.expiresAt);
    const { refetch: refetchMe } = status;
    const { refetch: refetchPeople } = people;
    const refresh = useCallback(() => Promise.all([refetchMe(), refetchPeople()]), [refetchMe, refetchPeople]);

    // The restart is over once the server answers with the plugin gone.
    useEffect(() => {
        if (restarting && status.isSuccess && me?.stock === 'none') {
            setRestarting(false);
            setNotice({ kind: 'ok', text: 'Jellyfin restarted. The Trakt plugin is off, and JellyfinMod now sends your watches to Trakt.' });
        }
    }, [restarting, status.isSuccess, me?.stock]);

    const run = useCallback((work: () => Promise<unknown>, done?: string) => {
        if (busy) return;
        setBusy(true);
        setNotice(null);
        work()
            .then(() => {
                if (done) setNotice({ kind: 'ok', text: done });
                return refresh();
            })
            .catch(error => setNotice({ kind: 'err', text: problemText(error) }))
            .finally(() => setBusy(false));
    }, [busy, refresh]);

    const connect = useCallback(() => {
        if (!me?.app) return;
        run(() => request(api, 'POST', 'Trakt/Me/Connect').catch(error => {
            // 409: Trakt gave no code (not reachable, or it refused); the server's code word is not a sentence for people.
            if (error?.status === 409) return Promise.reject(new Error('Trakt did not give a code just now. Try Connect Trakt again in a moment.'));
            return Promise.reject(error);
        }));
    }, [api, me?.app, run]);
    const cancel = useCallback(() => run(() => request(api, 'DELETE', 'Trakt/Me/Connect')), [api, run]);
    const copy = useCallback(() => {
        const code = me?.connecting?.userCode;
        if (!code) return;
        copyText(code)
            .then(() => setNotice({ kind: 'ok', text: `Copied ${code}.` }))
            .catch(() => setNotice({ kind: 'warn', text: 'The code could not be copied here; type it on trakt.tv/activate.' }));
    }, [me?.connecting?.userCode]);

    const linked = me?.account?.state === 'linked';
    const save = useCallback((change: Options) => {
        if (!linked) return;
        run(() => request(api, 'PUT', 'Trakt/Me/Options', change));
    }, [api, linked, run]);

    const syncNow = useCallback(() => {
        if (!linked || me?.stockLoaded || me?.account?.syncing) return;
        run(() => request(api, 'POST', 'Trakt/Me/Sync'));
    }, [api, linked, me?.account?.syncing, me?.stockLoaded, run]);

    const disconnectMe = useCallback(() => {
        const account = me?.account?.traktUsername ? `the Trakt account ${me.account.traktUsername}` : 'Trakt';
        ask({
            title: 'Disconnect Trakt?',
            text: `Your watches stop going to ${account}, and your Trakt settings here are forgotten. Nothing is removed from Trakt and `
                + 'nothing changes in Jellyfin. You can connect again at any time.',
            action: 'Disconnect',
            onConfirm: () => run(() => request(api, 'DELETE', 'Trakt/Me'), 'Trakt is disconnected.')
        });
    }, [api, ask, me?.account?.traktUsername, run]);
    const disconnectPerson = useCallback((person: TraktPerson) => {
        const account = person.traktUsername ? `the Trakt account ${person.traktUsername}` : 'Trakt';
        ask({
            title: `Disconnect Trakt for ${person.name}?`,
            text: `Watches of ${person.name} stop going to ${account}, and his/her Trakt settings here are forgotten. Nothing is removed `
                + `from Trakt. ${person.name} can connect again from his/her own user menu.`,
            action: 'Disconnect',
            onConfirm: () => run(() => request(api, 'DELETE', `Trakt/Accounts/${person.userId}`), `Trakt is disconnected for ${person.name}.`)
        });
    }, [api, ask, run]);

    const turnOff = useCallback(() => ask({
        title: 'Turn off the Trakt plugin?',
        text: 'JellyfinMod turns the Trakt plugin off as the Dashboard does. It keeps running until Jellyfin restarts; its settings are '
            + 'kept, and you can turn it on again in Dashboard › Plugins.',
        action: 'Turn Off',
        onConfirm: () => run(() => request(api, 'POST', 'Trakt/StockPlugin'))
    }), [api, ask, run]);
    const restart = useCallback(() => ask({
        title: 'Restart Jellyfin now?',
        text: 'Playback stops for everyone on this server while Jellyfin restarts, usually for less than a minute. This page reads the '
            + 'state again once Jellyfin is back.',
        action: 'Restart',
        onConfirm: () => {
            setBusy(true);
            setNotice(null);
            requestServer(api, 'POST', '/System/Restart')
                .then(() => {
                    setRestarting(true);
                    setNotice({ kind: 'warn', text: 'Jellyfin is restarting. This page goes on by itself when it is back.' });
                })
                .catch(error => setNotice({ kind: 'err', text: problemText(error) }))
                .finally(() => setBusy(false));
        }
    }), [api, ask]);

    if (!me) {
        return (
            <SectionFrame id='trakt' eyebrow={props.eyebrow} title='Trakt' state={summariseTrakt(me)}
                notice={{ kind: 'warn', text: 'Unavailable in this plugin build.' }} next={props.next} onGo={props.onGo}><span /></SectionFrame>
        );
    }

    const account = me.account;
    const options: TraktOptions = account?.options ?? DEFAULTS;
    let shown: NoticeState | null = notice;
    if (!shown && !account && !me.connecting && me.outcome) shown = { kind: 'warn', text: OUTCOME[me.outcome] ?? OUTCOME.failed };
    // Nothing connected: the top switches are drawn off and dimmed; Advanced shows the defaults a new account starts with.
    const dim = !linked;
    const { title: syncTitle, line: syncLine } = syncWords(me, linked);
    const syncRefused = !linked || me.stockLoaded || !!account?.syncing;
    let syncTip: string | undefined;
    if (!linked) syncTip = 'Connect a Trakt account first.';
    else if (me.stockLoaded) syncTip = 'Turn the Trakt plugin off first.';

    return (
        <SectionFrame id='trakt' eyebrow={props.eyebrow} title='Trakt' state={summariseTrakt(me)} notice={shown} next={props.next} onGo={props.onGo}>
            {me.stock && me.stock !== 'none' && <StockRow stock={me.stock} busy={busy || restarting} turnOff={turnOff} restart={restart} />}
            <div className='jfmod-blist jfmod-traktAccount'>
                <AccountRow me={me} busy={busy} minutesLeft={minutesLeft} connect={connect} cancel={cancel} copy={copy} disconnect={disconnectMe} />
            </div>
            <p className='fieldDescription jfmod-lead'>
                JellyfinMod sends what you watch here to your Trakt account and brings back what you watched in your other apps. Each person
                on this server connects their own account.
            </p>
            {dim && <p className='fieldDescription jfmod-traktConnectHint'>Connect a Trakt account to turn these on.</p>}
            <OptionSwitch spec={{ key: 'sendWatches', label: 'Send my watches to Trakt',
                help: 'Each watch as it ends, with the time you watched it. A watch Trakt missed while it could not be reached goes at the next sync, never twice.' }}
            value={!dim && options.sendWatches} dim={dim} save={save} />
            <OptionSwitch spec={{ key: 'bringWatches', label: 'Bring my watches from Trakt',
                help: 'Watches and resume points from your other apps. Nothing is marked unwatched here.' }}
            value={!dim && options.bringWatches} dim={dim} save={save} />
            <div className={'jfmod-brow' + (dim ? ' jfmod-traktOff' : '')} data-jfmod-trakt='sync'>
                <div className='jfmod-brow-main'>
                    <strong data-jfmod-trakt-last=''>{syncTitle}</strong>
                    <span className='jfmod-sub'>{syncLine}</span>
                    <div className='jfmod-inlineactions'>
                        <Button variant='contained' color='inherit' onClick={syncNow} aria-disabled={syncRefused || busy || undefined} title={syncTip}
                            data-jfmod-trakt-sync=''>
                            Sync Now
                        </Button>
                    </div>
                </div>
            </div>
            <AdvancedGroup me={me} options={options} dim={dim} save={save} />
            {account && <TraktActivityGroup me={me} />}
            {me.isAdmin && <PeopleList people={(people.data ?? []).filter(person => person.name !== me.viewerName)} busy={busy} disconnect={disconnectPerson} />}
            {confirmDialog}
        </SectionFrame>
    );
};

/** The sync row's title and line: the last sync and its counts, a sync running, or why the last one did not finish. */
const syncWords = (me: TraktMe, linked: boolean) => {
    const account = me.account;
    if (!linked || !account) return { title: 'Not synced yet', line: 'Nothing is sent or brought until a Trakt account is connected.' };
    const quiet = me.quietMinutes ?? 10;
    let title = 'Not synced yet';
    if (account.syncing) title = 'Syncing with Trakt now';
    else if (account.lastSyncError) title = `The last sync did not finish: ${account.lastSyncError}`;
    else if (account.lastSyncAt) title = `Last sync: ${traktWhen(account.lastSyncAt)} · ${account.lastSyncSent ?? 0} sent, ${account.lastSyncBrought ?? 0} brought`;
    let line = `Syncs by itself every day, and ${quiet} minute${quiet === 1 ? '' : 's'} after a watch Trakt missed.`;
    if (me.stockLoaded) line = 'Nothing is sent or brought while the Trakt plugin is on.';
    else if (account.lastSyncError && account.nextSyncAt) line = `Next try ${clock(account.nextSyncAt)}, then less often, at most every 6 hours.`;
    else if (!account.firstSyncDone) line = `Older watches go when you press Sync Now once. ${line}`;
    return { title, line };
};

/** The stock Trakt plugin's row while it is on, or turned off and waiting for a restart (administrators, D188). */
const StockRow: FC<{ stock: 'active' | 'turned_off'; busy: boolean; turnOff: () => void; restart: () => void }> = ({ stock, busy, turnOff, restart }) => (
    <div className='jfmod-blist jfmod-traktStock'>
        <div className='jfmod-brow' data-jfmod-trakt='stock'>
            <div className='jfmod-brow-main'>
                <strong>
                    <span className='jfmod-slow'>
                        <WarningIcon className='jfmod-slowGlyph' aria-hidden='true' focusable='false' />
                        {stock === 'active' ? 'The Trakt plugin is on' : 'The Trakt plugin is turned off. Restart Jellyfin to finish'}
                    </span>
                </strong>
                <div className='fieldDescription'>
                    {stock === 'active' ?
                        'It sends every watch to Trakt too, so each play would count twice. JellyfinMod sends nothing while it is on. Turning it '
                        + 'off finishes at the next restart of Jellyfin; its settings are kept, and you can turn it on again in the Dashboard.' :
                        'It keeps running until Jellyfin restarts, and JellyfinMod sends nothing until then. A restart stops playback for '
                        + 'everyone for a moment.'}
                </div>
                <div className='jfmod-inlineactions'>
                    {stock === 'active' ?
                        <Button variant='contained' color='error' onClick={turnOff} aria-disabled={busy || undefined} data-jfmod-trakt-stock='off'>
                            Turn Off the Trakt Plugin
                        </Button> :
                        <Button variant='contained' color='inherit' onClick={restart} aria-disabled={busy || undefined} data-jfmod-trakt-stock='restart'>
                            Restart Jellyfin Now
                        </Button>}
                </div>
            </div>
        </div>
    </div>
);

/** The code to enter on trakt.tv while connecting (mockup b); on the TV the code shows large and Open and Copy are left out. */
const ConnectingRow: FC<{ me: TraktMe; busy: boolean; minutesLeft: number; cancel: () => void; copy: () => void }> = ({ me, busy, minutesLeft, cancel, copy }) => {
    const tv = layoutManager.tv;
    const connecting = me.connecting!;
    return (
        <div className='jfmod-brow jfmod-traktUser' data-jfmod-trakt-user={me.viewerName}>
            <TraktAvatar />
            <div className='jfmod-brow-main'>
                <strong>{me.viewerName}<span className='jfmod-traktHandle'> · connecting to Trakt</span></strong>
                <span className='jfmod-sub'><StatePill kind='busy'>Waiting for you on trakt.tv</StatePill></span>
                <div className='fieldDescription'>
                    {tv ? 'On your phone or computer, open trakt.tv/activate, sign in to your Trakt account and enter this code:' :
                        'Open trakt.tv/activate on this computer or your phone, sign in to your Trakt account and enter this code:'}
                </div>
                <div className='jfmod-traktCode'>
                    <span className='jfmod-traktCodeText' data-jfmod-trakt-code=''>{connecting.userCode}</span>
                    {!tv && <IconAction label='Copy the Code' className='jfmod-traktCopy' onClick={copy} data={{ 'jfmod-trakt-copy': '' }}><ContentCopyIcon /></IconAction>}
                </div>
                <div className='fieldDescription jfmod-traktCodeHelp'>
                    {`The code works for ${minutesLeft} more minute${minutesLeft === 1 ? '' : 's'}. This page goes on by itself once you approve.`}
                </div>
                <div className='jfmod-inlineactions'>
                    {!tv && (
                        <Button variant='contained' href={connecting.verificationUrl} target='_blank' rel='noopener noreferrer'
                            startIcon={<OpenInNewIcon />} data-jfmod-trakt-open=''>
                            Open trakt.tv/activate
                        </Button>
                    )}
                    <Button variant='contained' color='inherit' onClick={cancel} aria-disabled={busy || undefined} data-jfmod-trakt-cancel=''>Cancel</Button>
                </div>
            </div>
        </div>
    );
};

/** The account bar: Connect Trakt (mockup a), the code (mockup b) or the person's linked account with Disconnect (mockup c). */
const AccountRow: FC<{
    me: TraktMe; busy: boolean; minutesLeft: number; connect: () => void; cancel: () => void; copy: () => void; disconnect: () => void;
}> = ({ me, busy, minutesLeft, connect, cancel, copy, disconnect }) => {
    if (me.connecting) return <ConnectingRow me={me} busy={busy} minutesLeft={minutesLeft} cancel={cancel} copy={copy} />;
    const account = me.account;
    if (!account) {
        return (
            <div className='jfmod-brow jfmod-traktUser' data-jfmod-trakt-user={me.viewerName}>
                <TraktAvatar />
                <div className='jfmod-brow-main'>
                    <strong>{me.viewerName}<span className='jfmod-traktHandle'> · not connected to Trakt</span></strong>
                    <span className='jfmod-sub'><StatePill kind='off'>Not connected</StatePill></span>
                    <div className='fieldDescription'>
                        {me.app ?
                            'Connect shows a short code here. You enter it on trakt.tv/activate while signed in to your Trakt account; nothing else to set up.' :
                            'This JellyfinMod build has no Trakt app built in, so Trakt cannot be connected yet. A build with JellyfinMod’s Trakt app adds it.'}
                    </div>
                    <div className='jfmod-inlineactions'>
                        <Button variant='contained' onClick={connect} aria-disabled={busy || !me.app || undefined}
                            title={me.app ? undefined : 'No Trakt app is built into this JellyfinMod build.'} data-jfmod-trakt-connect=''>
                            Connect Trakt
                        </Button>
                    </div>
                </div>
            </div>
        );
    }
    const reconnect = account.state === 'reconnect';
    let pill: ReactNode = <StatePill kind='ok'>Linked</StatePill>;
    let line = `Connected ${dayWords(account.connectedAt)}. These settings are yours; other people on this server connect their own account.`;
    if (reconnect) {
        pill = <StatePill kind='err'>{`Sign-in expired ${dayWords(account.stateSince)}`}</StatePill>;
        line = 'Trakt did not renew your sign-in, so nothing is sent or brought for you until you connect again. Your settings are kept.';
    } else if (account.state === 'locked') {
        pill = <StatePill kind='warn'>Locked on Trakt</StatePill>;
        line = 'Trakt says this account is locked. Unlock it on trakt.tv; JellyfinMod tries again by itself.';
    }
    return (
        <div className={'jfmod-brow jfmod-traktUser' + (reconnect ? ' jfmod-brow-err' : '')} data-jfmod-trakt-user={me.viewerName}>
            <TraktAvatar url={account.avatarUrl} />
            <div className='jfmod-brow-main'>
                <strong>{me.viewerName}{account.traktUsername && <span className='jfmod-traktHandle'> · {account.traktUsername} on Trakt</span>}</strong>
                <span className='jfmod-sub'>{pill}</span>
                <div className='fieldDescription'>{line}</div>
                {reconnect && (
                    <div className='jfmod-inlineactions'>
                        <Button variant='contained' onClick={connect} aria-disabled={busy || !me.app || undefined} data-jfmod-trakt-connect=''>Reconnect Trakt</Button>
                    </div>
                )}
            </div>
            <div className='jfmod-rowactions'>
                <IconAction label={`Disconnect Trakt for ${me.viewerName}`} red disabled={busy} onClick={disconnect}
                    data={{ 'jfmod-trakt-disconnect': me.viewerName }}><LinkOffIcon /></IconAction>
            </div>
        </div>
    );
};

/** Advanced, closed by default: its groups under bands, each switch saved for this person (mockup c). */
const AdvancedGroup: FC<{ me: TraktMe; options: TraktOptions; dim: boolean; save: (change: Options) => void }> = ({ me, options, dim, save }) => {
    const [open, setOpen] = useState(false);
    const toggle = useCallback(() => setOpen(value => !value), []);
    return (
        <div className={'jfmod-group jfmod-traktActivity jfmod-traktAdvancedGroup' + (open ? ' is-open' : '')} data-jfmod-trakt='advanced'>
            <button type='button' className={flatButtonClass() + ' jfmod-activityToggle'} aria-expanded={open} onClick={toggle}>
                <ChevronRightIcon className='jfmod-activityChevron' aria-hidden='true' />
                <span className='jfmod-activityTitle'>Advanced</span>
                <span className='jfmod-activityCount'>13 settings</span>
            </button>
            {open && (
                <div className='jfmod-traktAdvanced'>
                    {ADVANCED.map(group => (
                        <React.Fragment key={group.band}>
                            <div className='jfmod-advBand' role='heading' aria-level={4}>{group.band}</div>
                            {group.options.map(spec => <OptionSwitch key={spec.key} spec={spec} value={options[spec.key]} dim={dim} save={save} />)}
                        </React.Fragment>
                    ))}
                    <div className='jfmod-advBand' role='heading' aria-level={4}>Libraries</div>
                    <div className={'jfmod-brow jfmod-libSwitches' + (dim ? ' jfmod-traktOff' : '')} data-jfmod-trakt='libraries'>
                        <div className='jfmod-brow-main'>
                            {me.libraries.map(library => <LibrarySwitch key={library.id} library={library} options={options} dim={dim} save={save} />)}
                            <div className='fieldDescription'>Titles in a library that is off are never sent to Trakt or changed from it.</div>
                        </div>
                    </div>
                    <div className='jfmod-advBand' role='heading' aria-level={4}>Troubleshooting</div>
                    <OptionSwitch spec={{ key: 'detailedLogs', label: 'Write detailed Trakt logs', help: 'For finding a problem. Sign-in tokens are never written.' }}
                        value={options.detailedLogs} dim={dim} save={save} />
                </div>
            )}
        </div>
    );
};

/** Other people on this server with a Trakt account, for administrators: each one's state and a red Disconnect. */
const PeopleList: FC<{ people: TraktPerson[]; busy: boolean; disconnect: (person: TraktPerson) => void }> = ({ people, busy, disconnect }) => {
    if (!people.length) return null;
    return (
        <>
            <div className='jfmod-peopleHead' role='heading' aria-level={4}>Other people on this server</div>
            <div className='jfmod-blist jfmod-people'>
                {people.map(person => <PersonRow key={person.userId} person={person} busy={busy} disconnect={disconnect} />)}
            </div>
        </>
    );
};

const PersonRow: FC<{ person: TraktPerson; busy: boolean; disconnect: (person: TraktPerson) => void }> = ({ person, busy, disconnect }) => {
    const onDisconnect = useCallback(() => disconnect(person), [disconnect, person]);
    return (
        <div className={'jfmod-brow jfmod-traktUser' + (person.state === 'reconnect' ? ' jfmod-brow-err' : '')} data-jfmod-trakt-person={person.name}>
            <TraktAvatar url={person.avatarUrl} />
            <div className='jfmod-brow-main'>
                <strong>{person.name}{person.traktUsername && <span className='jfmod-traktHandle'> · {person.traktUsername} on Trakt</span>}</strong>
                <span className='jfmod-sub'>
                    {person.state === 'linked' && <StatePill kind='ok'>Linked</StatePill>}
                    {person.state === 'reconnect' && <StatePill kind='err'>{`Sign-in expired ${dayWords(person.stateSince)}`}</StatePill>}
                    {person.state === 'locked' && <StatePill kind='warn'>Locked on Trakt</StatePill>}
                </span>
                {person.state === 'reconnect' && (
                    <div className='fieldDescription'>{`${person.name} reconnects from Trakt in his/her own user menu; his/her Home shows how.`}</div>
                )}
            </div>
            <div className='jfmod-rowactions'>
                <IconAction label={`Disconnect Trakt for ${person.name}`} red disabled={busy} onClick={onDisconnect}
                    data={{ 'jfmod-trakt-disconnect': person.name }}><LinkOffIcon /></IconAction>
            </div>
        </div>
    );
};

/** One library's switch in Advanced › Libraries: on unless the library is left out of Trakt. */
const LibrarySwitch: FC<{ library: { id: string; name: string }; options: TraktOptions; dim: boolean; save: (change: Options) => void }> = ({
    library, options, dim, save
}) => {
    const off = options.excludedLibraries.includes(library.id);
    const toggle = useCallback(() => {
        save({ excludedLibraries: off ? options.excludedLibraries.filter(id => id !== library.id) : [...options.excludedLibraries, library.id] });
    }, [library.id, off, options.excludedLibraries, save]);
    const onKeyDown = useCallback((event: React.KeyboardEvent<HTMLButtonElement>) => {
        if (event.key !== 'Enter') return;
        event.preventDefault();
        if (!event.repeat) toggle();
    }, [toggle]);
    return (
        <FormControlLabel
            control={<Switch checked={!off} onChange={toggle} onKeyDown={onKeyDown} slotProps={{ input: { 'aria-disabled': dim || undefined } }} />}
            label={library.name} />
    );
};
