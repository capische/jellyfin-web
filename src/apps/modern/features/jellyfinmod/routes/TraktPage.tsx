import { useQuery } from '@tanstack/react-query';
import React, { type FC, type ReactNode, useCallback, useEffect, useState } from 'react';

import Page from 'components/Page';
import layoutManager from 'components/layoutManager';
import { useApi } from 'hooks/useApi';
import { copy as copyText } from 'scripts/clipboard';

import { showDesignDialog } from '../design/Dialogs';
import { Icon } from '../design/Icon';
import { Root } from '../design/Root';
import { problemText, request } from '../settings/settingsApi';
import { type TraktMe, type TraktOptions, traktWhen } from '../settings/settingsSections';
import { traktMeKey, traktMePoll } from '../settings/TraktSection';
import { clock, TraktActivityList } from '../settings/TraktActivity';

import '../settings/settings.scss';
import './traktPage.scss';

type Options = Partial<TraktOptions>;
type Key = keyof Omit<TraktOptions, 'excludedLibraries'>;

const CAREFUL = <span className='jfmod-tpCareful'>Careful:</span>;

/** Advanced's groups, each a card under its heading (approved mockup c, `reviews/trakt-native/mockup-12.4`, D297). */
const ADVANCED: { band: string; options: { key: Key; label: string; help?: ReactNode }[] }[] = [
    { band: 'While you watch', options: [
        { key: 'scrobble', label: 'Show what I am watching on Trakt', help: 'Trakt shows it as watching now and counts it when it ends.' },
        { key: 'markWatched', label: 'Mark watched on Trakt when I mark it watched here' },
        { key: 'markUnwatched', label: 'Mark unwatched on Trakt when I mark it unwatched here' }
    ] },
    { band: 'Sync', options: [
        { key: 'sendMissing', label: 'Send watches Trakt is missing', help: 'Each sync sends what you watched here that Trakt does not have.' },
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

/** The defaults a new account starts with (D188), shown dimmed while nobody is connected. */
const DEFAULTS: TraktOptions = {
    sendWatches: true, bringWatches: true, scrobble: true, markWatched: true, markUnwatched: false, sendMissing: true, removeUnwatched: false,
    importWatched: true, importProgress: true, importUnwatched: false, collection: false, collectionKeep: true, collectionDetails: true,
    detailedLogs: false, excludedLibraries: []
};

const OUTCOME: Record<string, string> = {
    denied: 'The code was refused on trakt.tv. Connect Trakt again for a new code.',
    used: 'That code was already used. Connect Trakt again for a new code.',
    expired: 'The code ran out before it was entered. Connect Trakt again for a new code.',
    failed: 'Trakt did not finish the sign-in. Connect Trakt again to try once more.'
};

const LinkOff: FC = () => <svg viewBox='0 0 24 24' aria-hidden='true'><path fill='currentColor' d='M17 7h-4v1.9h4c1.71 0 3.1 1.39 3.1 3.1 0 1.43-.98 2.63-2.31 2.98l1.46 1.46C20.88 15.61 22 13.95 22 12c0-2.76-2.24-5-5-5m-1 4h-2.19l2 2H16zM2 4.27l3.11 3.11C3.29 8.12 2 9.91 2 12c0 2.76 2.24 5 5 5h4v-1.9H7c-1.71 0-3.1-1.39-3.1-3.1 0-1.59 1.21-2.9 2.76-3.07L8.73 11H8v2h2.73L13 15.27V17h1.73l4.01 4L20 19.74 3.27 3z' /></svg>;
const Copy: FC = () => <svg viewBox='0 0 24 24' aria-hidden='true'><path fill='currentColor' d='M16 1H4c-1.1 0-2 .9-2 2v14h2V3h12zm3 4H8c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h11c1.1 0 2-.9 2-2V7c0-1.1-.9-2-2-2m0 16H8V7h11z' /></svg>;

/** One switch row in a card (the Ratings Display row: `srow2` with the `sw` switch). `dim` draws it dimmed and refuses presses. */
const Row: FC<{ label: string; help?: ReactNode; on: boolean; dim: boolean; toggle: () => void; id: string }> = ({ label, help, on, dim, toggle, id }) => (
    <div className={'srow2' + (dim ? ' jfmod-tpDim' : '')} data-jfmod-trakt={id}>
        <span className='tx'><b>{label}</b>{help && <small>{help}</small>}</span>
        <span className='ctl'>
            <button type='button' className={'sw focusable' + (on ? ' on' : '')} role='switch' aria-checked={on} aria-disabled={dim || undefined}
                aria-label={label} onClick={dim ? undefined : toggle}><i /></button>
        </span>
    </div>
);

/** A closed or open heading that shows its cards below it (Advanced, Activity). */
const More: FC<{ title: string; count: string; open: boolean; toggle: () => void; id: string }> = ({ title, count, open, toggle, id }) => (
    <button type='button' className={'jfmod-tpMore focusable' + (open ? ' is-open' : '')} aria-expanded={open} onClick={toggle} data-jfmod-trakt={id}>
        <Icon name='right' /><span>{title}</span><small>{count}</small>
    </button>
);

const minutesLeft = (expiresAt: string, now: number) => Math.max(0, Math.ceil((new Date(expiresAt).getTime() - now - 1000) / 60000));

interface Actions { connect: () => void; cancel: () => void; copy: () => void; disconnect: () => void }

/** The account card's words while nothing is connected: no app in this build, how a code ended, or how to connect. */
const notConnectedHelp = (me: TraktMe) => {
    if (!me.app) return 'This JellyfinMod build has no Trakt app built in, so Trakt cannot be connected yet.';
    if (me.outcome) return OUTCOME[me.outcome] ?? OUTCOME.failed;
    return 'Connect shows a short code. Enter it on trakt.tv/activate while signed in to Trakt.';
};

/** The code to enter on trakt.tv (mockup b); on the TV the code shows larger and Copy and Open are left out. */
const ConnectingCard: FC<{ me: TraktMe; busy: boolean; now: number; actions: Actions }> = ({ me, busy, now, actions }) => {
    const connecting = me.connecting!;
    const tv = layoutManager.tv;
    return <div className='scard' data-jfmod-trakt-user={me.viewerName}>
        <div className='srow2'>
            <span className='jfmod-tpAvatar'><Icon name='person' /></span>
            <span className='tx'><b>Enter this code on trakt.tv/activate</b>
                <small>{`This page goes on by itself once you approve it. The code works for ${minutesLeft(connecting.expiresAt, now)} more minutes.`}</small></span>
            <span className='ctl'><button className='btn focusable' type='button' onClick={actions.cancel} aria-disabled={busy || undefined} data-jfmod-trakt-cancel=''>Cancel</button></span>
        </div>
        <div className='jfmod-tpCode'>
            <code data-jfmod-trakt-code=''>{connecting.userCode}</code>
            {!tv && <button className='rb focusable' type='button' aria-label='Copy the Code' onClick={actions.copy} data-jfmod-trakt-copy=''><Copy /></button>}
        </div>
        {!tv && <div className='jfmod-tpOpen'>
            <a className='btn main focusable' href={connecting.verificationUrl} target='_blank' rel='noopener noreferrer' data-jfmod-trakt-open=''>Open trakt.tv/activate</a>
        </div>}
    </div>;
};

/** The person's account card: not connected (mockup a), the code (b), or the linked account (c). */
const AccountCard: FC<{ me: TraktMe; busy: boolean; now: number; actions: Actions }> = ({ me, busy, now, actions }) => {
    if (me.connecting) return <ConnectingCard me={me} busy={busy} now={now} actions={actions} />;
    const account = me.account;
    if (!account) {
        return <div className='scard' data-jfmod-trakt-user={me.viewerName}><div className='srow2'>
            <span className='jfmod-tpAvatar'><Icon name='person' /></span>
            <span className='tx'><b>Not connected</b><small>{notConnectedHelp(me)}</small></span>
            <span className='ctl'>
                <button className={'btn main focusable' + (me.app ? '' : ' dis')} type='button' onClick={actions.connect}
                    aria-disabled={busy || !me.app || undefined} data-jfmod-trakt-connect=''>Connect Trakt</button>
            </span>
        </div></div>;
    }
    const reconnect = account.state === 'reconnect';
    const day = traktWhen(account.connectedAt).replace(/ \d{1,2}:\d{2}.*$/, '');
    let state = me.borrowed ? `Borrowed from the Trakt plugin ${day}` : `Connected ${day}`;
    if (reconnect) state = 'Your Trakt connection is lost. Reconnect to keep syncing your watches.';
    else if (account.state === 'locked') state = 'Trakt says this account is locked. Unlock it on trakt.tv.';
    return <div className='scard' data-jfmod-trakt-user={me.viewerName}><div className='srow2'>
        <span className='jfmod-tpAvatar'>{account.avatarUrl ? <img src={account.avatarUrl} alt='' referrerPolicy='no-referrer' /> : <Icon name='person' />}</span>
        <span className='tx'><b>{account.traktUsername ? `${account.traktUsername} on Trakt` : 'Trakt'}</b>
            <small><i className={'jfmod-tpState' + (reconnect ? ' err' : '')} />{state}</small></span>
        <span className='ctl'>
            {reconnect && <button className='btn main focusable' type='button' onClick={actions.connect} aria-disabled={busy || undefined} data-jfmod-trakt-connect=''>Reconnect Trakt</button>}
            <button className='rb red focusable' type='button' aria-label='Disconnect Trakt' onClick={actions.disconnect} aria-disabled={busy || undefined}
                data-jfmod-trakt-disconnect={me.viewerName}><LinkOff /></button>
        </span>
    </div></div>;
};

/** The Sync card's last line: the last sync and its counts, a sync running, or why the last one did not finish. */
const syncWords = (me: TraktMe, linked: boolean) => {
    const account = me.account;
    if (!linked || !account) return { title: 'Not synced yet', line: 'Connect a Trakt account to turn these on.' };
    const quiet = me.quietMinutes ?? 10;
    let title = 'Not synced yet';
    if (account.syncing) title = 'Syncing with Trakt now';
    else if (account.lastSyncError) title = `The last sync did not finish: ${account.lastSyncError}`;
    else if (account.lastSyncAt) title = `Synced ${traktWhen(account.lastSyncAt)} · ${account.lastSyncSent ?? 0} sent, ${account.lastSyncBrought ?? 0} brought`;
    let line = `Syncs by itself every day, and ${quiet} minute${quiet === 1 ? '' : 's'} after a watch Trakt missed.`;
    if (me.stockLoaded) line = 'Nothing is sent or brought while the Trakt plugin is on.';
    else if (account.lastSyncError && account.nextSyncAt) line = `Next try ${clock(account.nextSyncAt)}.`;
    else if (!account.firstSyncDone) line = `Older watches go when you press Sync Now once. ${line}`;
    return { title, line };
};

/** Advanced, open: each group a card under its heading, then Libraries and Troubleshooting (mockup c). */
const AdvancedCards: FC<{ me: TraktMe; options: TraktOptions; dim: boolean; save: (change: Options) => void }> = ({ me, options, dim, save }) => {
    const libraryOff = (id: string) => options.excludedLibraries.includes(id);
    const flipLibrary = (id: string) => save({ excludedLibraries: libraryOff(id) ? options.excludedLibraries.filter(other => other !== id) : [...options.excludedLibraries, id] });
    return <>
        {ADVANCED.map(group => <React.Fragment key={group.band}>
            <h2 className='sect2'>{group.band}</h2>
            <div className='scard'>{group.options.map(spec => <Row key={spec.key} id={spec.key} label={spec.label} help={spec.help}
                on={options[spec.key]} dim={dim} toggle={() => save({ [spec.key]: !options[spec.key] })} />)}</div>
        </React.Fragment>)}
        <h2 className='sect2'>Libraries</h2>
        <div className='scard'>{me.libraries.map((library, index) => <Row key={library.id} id={`library-${library.id}`} label={library.name}
            help={index === me.libraries.length - 1 ? 'A library that is off is never sent to Trakt or changed from it.' : undefined}
            on={!libraryOff(library.id)} dim={dim} toggle={() => flipLibrary(library.id)} />)}</div>
        <h2 className='sect2'>Troubleshooting</h2>
        <div className='scard'><Row id='detailedLogs' label='Write detailed Trakt logs' help='For finding a problem. Sign-in tokens are never written.'
            on={options.detailedLogs} dim={dim} toggle={() => save({ detailedLogs: !options.detailedLogs })} /></div>
    </>;
};

/**
 * Trakt for every signed-in person who is not an administrator (Phase 14, D189), drawn in the design system like Ratings
 * Display (D296, approved mockups D297): the person's account, the Sync card, Advanced and Activity. Administrators use
 * Settings › Trakt, which keeps the settings area's look.
 */
const TraktPage: FC = () => {
    const { api } = useApi();
    const status = useQuery({
        queryKey: api ? traktMeKey(api) : ['JellyfinMod', 'TraktMe'],
        queryFn: () => request<TraktMe>(api!, 'GET', 'Trakt/Me'),
        enabled: !!api,
        retry: false,
        refetchInterval: traktMePoll
    });
    const me = status.data;
    const { refetch } = status;
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState<string | null>(null);
    const [advanced, setAdvanced] = useState(false);
    const [activity, setActivity] = useState(false);
    const [now, setNow] = useState(() => Date.now());
    const expiresAt = me?.connecting?.expiresAt;
    useEffect(() => {
        if (!expiresAt) return;
        setNow(Date.now());
        const timer = window.setInterval(() => setNow(Date.now()), 15000);
        return () => window.clearInterval(timer);
    }, [expiresAt]);

    const run = useCallback((work: () => Promise<unknown>, done?: string) => {
        if (busy || !api) return;
        setBusy(true);
        setMessage(null);
        work()
            .then(() => {
                if (done) setMessage(done);
                return refetch();
            })
            .catch(error => setMessage(problemText(error)))
            .finally(() => setBusy(false));
    }, [api, busy, refetch]);

    const connect = useCallback(() => run(() => request(api!, 'POST', 'Trakt/Me/Connect').catch(error => Promise.reject(error?.status === 409 ?
        new Error('Trakt did not give a code just now. Try Connect Trakt again in a moment.') : error))), [api, run]);
    const cancel = useCallback(() => run(() => request(api!, 'DELETE', 'Trakt/Me/Connect')), [api, run]);
    const copy = useCallback(() => {
        const code = me?.connecting?.userCode;
        if (!code) return;
        copyText(code).then(() => setMessage(`Copied ${code}.`)).catch(() => setMessage('The code could not be copied here; type it on trakt.tv/activate.'));
    }, [me?.connecting?.userCode]);
    const linked = me?.account?.state === 'linked';
    const save = useCallback((change: Options) => {
        if (linked) run(() => request(api!, 'PUT', 'Trakt/Me/Options', change));
    }, [api, linked, run]);
    const syncNow = useCallback(() => {
        if (linked && !me?.stockLoaded && !me?.account?.syncing) run(() => request(api!, 'POST', 'Trakt/Me/Sync'));
    }, [api, linked, me?.account?.syncing, me?.stockLoaded, run]);
    const disconnect = useCallback(() => {
        const name = me?.account?.traktUsername ? `the Trakt account ${me.account.traktUsername}` : 'Trakt';
        showDesignDialog({
            title: 'Disconnect Trakt?',
            text: `Your watches stop going to ${name}, and your Trakt settings here are forgotten. Nothing is removed from Trakt and nothing `
                + 'changes in Jellyfin. You can connect again at any time.',
            buttons: [{ id: 'disconnect', name: 'Disconnect', type: 'delete' }, { id: 'cancel', name: 'Cancel' }]
        }).then(choice => {
            if (choice === 'disconnect') run(() => request(api!, 'DELETE', 'Trakt/Me'), 'Trakt is disconnected.');
        }).catch(() => undefined);
    }, [api, me?.account?.traktUsername, run]);
    const toggleAdvanced = useCallback(() => setAdvanced(value => !value), []);
    const toggleActivity = useCallback(() => setActivity(value => !value), []);

    let content: ReactNode = <p className='help'>Loading…</p>;
    if (status.isError) {
        content = <p className='help'>Trakt is not available on this server.</p>;
    } else if (me) {
        const options = me.account?.options ?? DEFAULTS;
        const dim = !linked;
        const syncOff = !linked || me.stockLoaded || !!me.account?.syncing;
        const sync = syncWords(me, linked);
        content = <>
            <p className='help'>JellyfinMod sends what you watch here to your Trakt account and brings back what you watched in your other apps.</p>
            <h2 className='sect2'>Your account</h2>
            <AccountCard me={me} busy={busy} now={now} actions={{ connect, cancel, copy, disconnect }} />
            {message && <p className='help' role='status' data-jfmod-trakt-message=''>{message}</p>}
            <h2 className='sect2'>Sync</h2>
            <div className='scard'>
                <Row id='sendWatches' label='Send my watches to Trakt' help='Each watch as it ends, with its time. A watch Trakt missed goes at the next sync, never twice.'
                    on={!dim && options.sendWatches} dim={dim} toggle={() => save({ sendWatches: !options.sendWatches })} />
                <Row id='bringWatches' label='Bring my watches from Trakt' help='Watches and resume points from your other apps. Nothing is marked unwatched here.'
                    on={!dim && options.bringWatches} dim={dim} toggle={() => save({ bringWatches: !options.bringWatches })} />
                <div className={'srow2' + (dim ? ' jfmod-tpDim' : '')} data-jfmod-trakt='sync'>
                    <span className='tilei'><Icon name='refresh' /></span>
                    <span className='tx'><b data-jfmod-trakt-last=''>{sync.title}</b><small>{sync.line}</small></span>
                    <span className='ctl'><button className={'btn focusable' + (syncOff ? ' dis' : '')} type='button' onClick={syncNow}
                        aria-disabled={syncOff || busy || undefined} data-jfmod-trakt-sync=''>Sync Now</button></span>
                </div>
            </div>
            <More id='advanced' title='Advanced' count='13 settings' open={advanced} toggle={toggleAdvanced} />
            {advanced && <AdvancedCards me={me} options={options} dim={dim} save={save} />}
            {me.account && <>
                <More id='activity' title='Activity' count={`${me.activity?.length ?? 0} titles in the last 30 days`} open={activity} toggle={toggleActivity} />
                {activity && <div className='scard jfmod-tpActivity jfmod-settings'><TraktActivityList me={me} /></div>}
            </>}
        </>;
    }

    return (
        <Page id='jfmodTraktPage' title='Trakt' className='mainAnimatedPage libraryPage noSecondaryNavPage'>
            <Root><div className='pcol plain'>
                <h1 className='ptitle'>Trakt</h1>
                {content}
            </div></Root>
        </Page>
    );
};

export default TraktPage;
