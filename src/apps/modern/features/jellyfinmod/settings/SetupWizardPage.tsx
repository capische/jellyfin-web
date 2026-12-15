import { useQueryClient } from '@tanstack/react-query';
import React, { type FC, useCallback, useEffect, useMemo, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';

import Page from 'components/Page';
import { useApi } from 'hooks/useApi';

import { usePluginHealth } from '../hooks/useEntries';
import { blockerSentence, request, type SetupState } from './settingsApi';
import {
    AutomationSection, ClientSection, DiscoverySection, GrabbingSection, IndexersSection, InterfaceSection, IntroDbSection, ProfilesSection, RetentionSection,
    type SectionProps, type SettingsData
} from './settingsSections';
import { useSettingsData } from './SettingsPage';
import { Notice, WizardContinueContext } from './settingsWidgets';

import './settings.scss';

/** The capability that says this plugin build derives setup state from readiness (P7.S7). */
export const SETUP_CAPABILITY = 'setup';

/** Each step shows settings-area sections; `id` names the section and keys it in the step. */
const STEPS: { id: string; title: string; sections: { id: string; Section: FC<SectionProps> }[] }[] = [
    { id: 'discovery', title: 'Discovery', sections: [{ id: 'discovery', Section: DiscoverySection }] },
    // Indexers before the download client (P6.FU1, user 2026-10-15): the Prowlarr saved there offers its clients next.
    { id: 'indexers', title: 'Indexers', sections: [{ id: 'indexers', Section: IndexersSection }] },
    { id: 'downloadClient', title: 'Download Client', sections: [{ id: 'client', Section: ClientSection }] },
    { id: 'qualityProfile', title: 'Quality Profile', sections: [{ id: 'profiles', Section: ProfilesSection }] },
    // The step id predates the removal of "Allow grabs" (user, 2026-11-25): the step is done once grabbing is ready.
    { id: 'enable', title: 'Grabbing', sections: [{ id: 'grabbing', Section: GrabbingSection }] },
    // TheIntroDB first in Optional (user 2026-12-15): its band imports the stock plugin's key and turns the plugin off.
    { id: 'optional', title: 'Optional', sections: [
        { id: 'introdb', Section: IntroDbSection }, { id: 'retention', Section: RetentionSection }, { id: 'automation', Section: AutomationSection }, { id: 'interface', Section: InterfaceSection }
    ] }
];

/** A rail step's state as a pill kind: done is ok, blocked is off, anything else still wants attention. */
const stepKind = (state: string): 'ok' | 'warn' | 'off' => {
    if (state === 'done') return 'ok';
    if (state === 'blocked') return 'off';
    return 'warn';
};

/** The sections' own "Next" and Fix links do nothing here: the wizard moves with Continue. */
const stayOnStep = () => { /* the wizard moves with Continue */ };

/** The wizard's rail: every step with its state, the way back to all settings, and the banner's Hide link. */
const WizardRail: FC<{
    setup: SetupState;
    current: string;
    onStep: (event: React.MouseEvent<HTMLButtonElement>) => void;
    onDismiss: (event: React.MouseEvent<HTMLAnchorElement>) => void;
}> = ({ setup, current, onStep, onDismiss }) => (
    <nav className='jfmod-check-rail' aria-label='Setup steps'>
        <div className='jfmod-check-head'>
            <h2>Set Up JellyfinMod</h2>
            <p>{setup.complete ? 'Everything required is done.' : 'Each step unlocks when the one before it passes its test.'}</p>
        </div>
        <ol className='jfmod-check-steps'>
            {STEPS.map((item, at) => {
                const itemState = setup.steps.find(step => step.id === item.id)?.status ?? 'pending';
                return (
                    <li key={item.id}>
                        <button type='button' className={`jfmod-step k-${stepKind(itemState)}`} data-step={item.id} aria-current={item.id === current ? 'true' : 'false'}
                            onClick={onStep}
                        >
                            <span className='jfmod-step-n' aria-hidden='true'>{at + 1}</span>
                            <span className='jfmod-step-text'>
                                <span className='jfmod-t'>{item.title}</span>
                                <span className='jfmod-s'>{itemState}</span>
                            </span>
                        </button>
                    </li>
                );
            })}
        </ol>
        <div className='jfmod-check-links'>
            <a href='#/catalog/settings'>All Settings</a>
            {!setup.dismissedAt && (
                <a href='#/catalog/settings/setup' onClick={onDismiss}>Stop Reminding Me</a>
            )}
        </div>
    </nav>
);

/**
 * What still blocks a step, as the one instruction shown beside Continue ("test Prowlarr after saving it and add at least one
 * indexer and turn it on", P7.FU4). It comes from the step's blocker codes, the same list the rail's state comes from, so the
 * two cannot disagree; the Prowlarr and profile codes say a little more when the data shows what is missing. Empty when the step is done.
 */
const INSTRUCTIONS = new Map([
    ['discovery_token_missing', 'save a TMDB token and test it'],
    ['discovery_unverified', 'test the TMDB token'],
    ['no_download_client', 'save a download client and test it'],
    ['download_client_unverified', 'test the download client'],
    ['download_client_disabled', 'turn the download client on'],
    ['path_mapping_unverified', 'verify the mapping so hard links work'],
    ['acquisition_not_ready', 'finish the steps before this one']
]);

const blockerInstructions = (reasons: string[], data: SettingsData): string => {
    const lines = reasons.flatMap(code => {
        // A saved Prowlarr with no indexers has not synced yet: its test brings them in.
        if (code === 'no_verified_indexer') return [data.prowlarr?.[0] && !data.indexers.length ? 'test Prowlarr after saving it' : 'add at least one indexer and turn it on'];
        if (code === 'no_default_profile') {
            const choose = 'choose a default with the star on its row';
            return data.profiles.length ? [choose] : ['add a profile (Add Predefined Profiles gives you 4K, 2K and 1080p)', choose];
        }
        return [INSTRUCTIONS.get(code) ?? blockerSentence(code).replace(/\.$/, '')];
    }).filter((line, at, all) => all.indexOf(line) === at);
    const last = lines.pop();
    if (!last) return '';
    return lines.length ? `${lines.join(', ')} and ${last}` : last;
};

/**
 * `/catalog/settings/setup` — the first-run wizard (P7.S10, PHASE7 §7).
 *
 * Its progress is not stored: every step's status comes from `Setup/State`, which derives it from the readiness
 * checks the product already enforces, so closing the browser and coming back resumes at the first incomplete step.
 * Each step is the settings area's own section; Continue is refused until the server says the step is done.
 */
const SetupWizardPage: FC = () => {
    const { api, user } = useApi();
    const queryClient = useQueryClient();
    const isAdmin = !!user?.Policy?.IsAdministrator;
    const health = usePluginHealth();
    const available = health.data?.ok === true && health.data.capabilities.includes(SETUP_CAPABILITY);
    const settings = useSettingsData(isAdmin && available);
    const { refetch } = settings;
    // The current step's first heading, read when a Retry settles: the step can change while the read is under way.
    const stepHeading = useRef<string | undefined>(undefined);
    const retry = useCallback(() => {
        // A Retry that recovers removes the banner holding the focused button. Focus then moves to the current step's
        // heading, so a keyboard or remote keeps its place in the wizard instead of starting over from the page (Codex
        // delta review 4, P3 3).
        refetch().catch(() => undefined).finally(() => window.setTimeout(() => {
            const active = document.activeElement;
            if (active && active !== document.body && active.isConnected) return;
            const heading = stepHeading.current ? document.getElementById(stepHeading.current) : null;
            heading?.focus();
        }, 0));
    }, [refetch]);
    const [params, setParams] = useSearchParams();
    const setup = settings.data?.overview?.setup;
    const status = (id: string) => setup?.steps.find(step => step.id === id);
    const firstOpen = STEPS.find(step => status(step.id)?.status !== 'done')?.id ?? 'optional';
    const current = STEPS.some(step => step.id === params.get('step')) ? params.get('step')! : firstOpen;
    const index = STEPS.findIndex(step => step.id === current);
    const step = STEPS[index];
    stepHeading.current = `jfmod-h-${step.sections[0].id}`;
    const next = STEPS[index + 1];
    const go = useCallback((id: string) => setParams({ step: id }, { replace: true }), [setParams]);
    // Each rail step carries its id in `data-step`, so one handler serves the whole rail.
    const openStep = useCallback((event: React.MouseEvent<HTMLButtonElement>) => go(event.currentTarget.dataset.step!), [go]);
    // Continue is only rendered while there is a next step.
    const continueToNext = useCallback(() => go(next.id), [go, next]);
    const stepDone = status(current)?.status === 'done';
    // A step the server calls pending without a reason still refuses Continue.
    const blockers = stepDone || !settings.data ? '' : blockerInstructions(status(current)?.reasons ?? [], settings.data) || 'finish this step';
    const wizardContinue = useMemo(() => (next ? { blockers, run: continueToNext } : null), [next, blockers, continueToNext]);
    const dismiss = useCallback((event: React.MouseEvent<HTMLAnchorElement>) => {
        event.preventDefault();
        // The bar's "Finish setting up" row goes with the reminder (nm): its list is read again.
        void request(api!, 'POST', 'Setup/Dismiss').then(() => Promise.all([settings.refetch(),
            queryClient.invalidateQueries({ queryKey: ['JellyfinMod', api?.basePath, user?.Id, 'Notifications'] })]));
    }, [api, settings, queryClient, user]);
    // Resume at the first incomplete step, then stay there: finishing it must not move the page by itself.
    useEffect(() => {
        if (setup && !params.get('step')) setParams({ step: firstOpen }, { replace: true });
    }, [setup, params, firstOpen, setParams]);

    let content: React.ReactNode;
    if (!user || health.isLoading) {
        content = <p className='jfmod-lead'>Loading…</p>;
    } else if (!isAdmin) {
        content = <p className='jfmod-lead'>Setting up JellyfinMod is for administrators.</p>;
    } else if (!available) {
        content = <p className='jfmod-lead'>The JellyfinMod plugin on this server has no setup wizard. Use the JellyfinMod page in the Dashboard.</p>;
    } else if (!settings.data || !api || !setup) {
        content = settings.isError ?
            <Notice notice={{ kind: 'err', text: 'Setup could not be loaded.', action: { label: 'Retry', run: retry } }} /> :
            <p className='jfmod-lead'>Loading…</p>;
    } else {
        content = (
            // focuscontainer-x: on the TV, Left and Right cross between the rail and the section and never jump up into
            // the header; at 1280×720 the header's SyncPlay button was nearer than the section's first control (P7.S11
            // sweep). Up still reaches the header.
            <div className='jfmod-settings jfmod-check focuscontainer-x'>
                <WizardRail setup={setup} current={current} onStep={openStep} onDismiss={dismiss} />
                {/* focuscontainer-y: on the TV, Up and Down stay in the section instead of falling back into the rail
                    beside it (REVIEW-2026-09-24 S8-R2); Left and Right still cross between the two. */}
                <div className='jfmod-check-main focuscontainer-y' data-wizard-state={status(current)?.status}>
                    {/* A section whose read failed is not an empty one: say so, with a Retry, as the settings page does
                        (whole-review fixes review, P2 4). */}
                    {!!settings.data.failures?.length && <div data-jfmod-settings-failures=''><Notice notice={{
                        kind: 'err', text: `Some settings could not be read (${settings.data.failures.join(', ')}); what they show may be incomplete.`,
                        action: { label: 'Retry', run: retry }
                    }} /></div>}
                    <WizardContinueContext.Provider value={wizardContinue}>
                        {/* The step's place is said once, over its first section (user 2026-12-15: every Optional section said 6 of 6). */}
                        {step.sections.map(({ id, Section }, at) => (
                            <div key={id} className='jfmod-wizardSection'>
                                <Section api={api} data={settings.data!} reload={settings.refetch} onGo={stayOnStep}
                                    eyebrow={at === 0 ? `Step ${index + 1} of ${STEPS.length}` : ''} />
                            </div>
                        ))}
                    </WizardContinueContext.Provider>
                </div>
            </div>
        );
    }

    return (
        <Page id='jfmodSetupPage' title='Set Up JellyfinMod' className='mainAnimatedPage libraryPage noSecondaryNavPage'>
            <div className='padded-left padded-right padded-top padded-bottom-page'>{content}</div>
        </Page>
    );
};

export default SetupWizardPage;
