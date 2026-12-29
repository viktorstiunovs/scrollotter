import { clearHistoryView, showHistory, showRuleAllowance } from './activity.js';
import { cleanup } from './cleanup.js';
import { applySettings, cancelProbe, placeTargets, providerChanged, settings, setupTransfer } from './preferences.js';
import { reviewPanel } from './review-panel.js';
import { discardReview, restoreReview } from './review.js';
import { actions, attempts, handles, phrases, remaining24h, usedToday } from './rules.js';
import { clearHold, connect, holdKey, holdMessage, run } from './session.js';
import { defaults, readSettings } from './settings.js';
import { button, byId, element, input, message, status } from './ui.js';
const form = document.forms[0];
const nav = document.querySelector('nav');
const tabs = [...nav.querySelectorAll('button')];
const fields = byId('settings', 'fieldset');
const start = button('start');
const stop = button('stop');
const pause = button('pause');
const live = input('live');
const provider = byId('provider', 'select');
const reconnect = button('connect');
const recheck = button('recheck');
const checks = byId('checks', 'details');
const progress = byId('progress', 'progress');
const group = byId('group', 'select');
const people = byId('people');
const search = input('findPerson');
const current = await chrome.windows.getCurrent();
const review = reviewPanel(() => connection, () => !!session, () => show('run'));
let view = 'run';
let connection = null;
let session = null;
let saved = defaults;
let staged = false;
let groups = null;
let attachment = new AbortController();
let reconnectTimer;
let reconnectAfterStop = false;
let paused = false;
let checkingHold = false;
function mode() {
    const cleanup = connection?.cleanup;
    byId('hold').hidden = !connection?.held;
    recheck.disabled = !!session || checkingHold || !connection?.liveReady;
    live.disabled = !!connection && (!!connection.held || !connection.liveReady);
    if (live.disabled)
        live.checked = false;
    const budget = byId('budget');
    const requests = Math.min(input('aiLimit').valueAsNumber, Number(byId('limit', 'select').value));
    budget.hidden = provider.value === 'rules' || !Number.isInteger(requests) || requests < 0;
    budget.textContent = requests
        ? `Up to ${requests} AI ${requests === 1 ? 'request' : 'requests'} per pass. Adjust in Rules.`
        : 'AI requests are off. Raise the limit in Rules or choose Rules only.';
    start.textContent = cleanup ? 'Compare followers and following' : live.checked ? 'Start live session' : 'Preview feed';
    byId('explain').textContent = connection?.held && connection.liveReady
        ? 'Preview only while live actions are on hold.'
        : live.disabled
            ? 'Preview only. Reload Instagram Home so ScrollOtter can verify the active account for live actions.'
            : live.checked
                ? 'Enabled actions will run automatically, including any public comments. Instagram may restrict automated activity.'
                : 'Review matches before sending anything.';
    byId('mode').textContent = !connection ? '' : cleanup ? 'Profile cleanup' : live.checked ? 'Live' : view === 'run' ? 'Preview' : '';
    byId('mode').classList.toggle('live', live.checked);
}
function show(name, keepStatus = false) {
    view = name;
    for (const tab of tabs) {
        const active = name === tab.dataset.view;
        tab.setAttribute('aria-pressed', String(active));
        byId(tab.dataset.view).hidden = !active;
    }
    start.hidden = name !== 'run';
    form.hidden = name !== 'run' && name !== 'rules';
    byId('relationships').hidden = !groups || name !== 'run' || !connection?.cleanup;
    byId('openProfile').hidden = name !== 'run' || !connection || !!session;
    if (name === 'results')
        review.show();
    if (name !== 'run')
        live.checked = false;
    placeTargets(name === 'run' && !connection?.cleanup);
    mode();
    if (!keepStatus && !session)
        status(staged ? 'Unsaved settings. Save in Rules or reconnect to undo.' : '');
}
function validate(starting = false) {
    const invalid = fields.querySelector(':is(input,textarea,select):invalid');
    if (invalid) {
        show(invalid.closest('section')?.id ?? 'rules');
        const section = invalid.closest('details');
        if (section)
            section.open = true;
        invalid.reportValidity();
        return;
    }
    let values;
    try {
        values = settings();
    }
    catch (error) {
        show('rules');
        if (!byId('weekdays').querySelector(':checked'))
            byId('schedule', 'details').open = true;
        return status(message(error), true);
    }
    if (!starting || connection?.cleanup)
        return values;
    if (values.provider === 'rules') {
        if (!values.like && !values.save) {
            show('run');
            return status('Choose Like or Save for rules-only matching.', true);
        }
        if (!handles(values.includeAuthors).length && !phrases(values.includeWords).length) {
            show('run');
            byId('includeWords').focus();
            return status('Add a creator or phrase to match before starting.', true);
        }
    }
    else if (!values.interests || !actions.some(action => values[action])) {
        show('run');
        return status('Enter your interests and choose at least one action.', true);
    }
    return values;
}
for (const tab of tabs)
    tab.onclick = async () => {
        const account = connection;
        if (!account || session)
            return;
        show(tab.dataset.view);
        if (view === 'history' || view === 'rules') {
            try {
                const stored = await chrome.storage.local.get(null);
                if (account === connection)
                    showHistory(account, stored, view === 'history' ? saved : undefined);
            }
            catch (error) {
                if (account === connection)
                    status(message(error), true);
            }
        }
    };
function preferencesChanged() {
    live.checked = false;
    groups = null;
    people.replaceChildren();
    byId('relationships').hidden = true;
    placeTargets(view === 'run' && !connection?.cleanup);
    mode();
}
fields.oninput = event => {
    if (event.target === input('totalCap'))
        showRuleAllowance();
    if (event.target !== live && event.target !== byId('settingsFile'))
        preferencesChanged();
};
provider.onchange = () => {
    preferencesChanged();
    void providerChanged();
};
setupTransfer(() => view === 'rules' && !session ? connection : null, () => {
    staged = true;
    showRuleAllowance();
    preferencesChanged();
    if (!connection?.cleanup)
        void providerChanged();
});
async function savePreferences(account, values) {
    await chrome.storage.local.set({ [`settings:${account.owner}`]: values });
    if (account === connection)
        saved = values;
}
button('saveRules').onclick = async () => {
    const account = connection;
    const values = validate();
    if (!values || !account || session)
        return;
    try {
        await savePreferences(account, values);
        if (account !== connection || session)
            return;
        staged = false;
        preferencesChanged();
        show('run');
        status('Settings saved for this account.');
    }
    catch (error) {
        status(message(error), true);
    }
};
function resetView() {
    connection = groups = null;
    saved = defaults;
    staged = false;
    people.replaceChildren();
    group.value = 'unfollow';
    search.value = '';
    cancelProbe();
    clearHistoryView();
    review.clear();
    applySettings(defaults);
    show('run');
    nav.hidden = form.hidden = checks.hidden = true;
    fields.disabled = start.disabled = true;
    for (const section of byId('rules').querySelectorAll('details'))
        section.open = section.id === 'audience';
    byId('controls').textContent = '';
    for (const tab of tabs)
        tab.disabled = true;
}
function profileTotals({ counts, unavailable, liveReady }) {
    byId('totals').textContent = counts
        ? `${counts.followers.toLocaleString()} ${counts.followers === 1 ? 'follower' : 'followers'} · ${counts.following.toLocaleString()} following` +
            (liveReady ? '' : ' · Comparison only. Verify the active account before making changes.')
        : `${unavailable || 'Waiting for your profile totals.'} Compare will check again.`;
}
async function attach() {
    if (session)
        return;
    clearTimeout(reconnectTimer);
    reconnectAfterStop = false;
    attachment.abort();
    attachment = new AbortController();
    const { signal } = attachment;
    resetView();
    byId('setup').hidden = true;
    byId('account').textContent = 'Checking account…';
    reconnect.disabled = true;
    status('');
    try {
        const account = await connect(signal);
        if (signal.aborted)
            return;
        const key = `settings:${account.owner}`;
        const [stored, drafts] = await Promise.all([
            chrome.storage.local.get([key, 'settings']), account.cleanup ? null : restoreReview(account),
        ]);
        if (signal.aborted)
            return;
        // The active tab or account may change while recovering the saved review.
        const info = await account.call('account');
        const [active] = await chrome.tabs.query({ currentWindow: true, active: true });
        if (signal.aborted)
            return;
        if (active?.id !== account.tabId || active.pendingUrl || !active.url?.startsWith('https://www.instagram.com/')) {
            throw new Error('Instagram is changing pages. Wait for the active page to load.');
        }
        if (info.owner !== account.owner || info.cleanup !== account.cleanup)
            throw new Error('Instagram account changed. Reconnect.');
        let problem = '';
        try {
            saved = readSettings(stored[key]);
        }
        catch (error) {
            staged = true;
            problem = `Could not load preferences: ${message(error)} Review the defaults before saving.`;
        }
        applySettings(saved, stored[key] === undefined ? stored.settings : undefined);
        connection = Object.assign(account, info);
        const onProfile = !!info.cleanup;
        byId('feedOptions').hidden = checks.hidden = onProfile;
        byId('cleanup').hidden = !onProfile;
        tabs[0].textContent = onProfile ? 'Cleanup' : 'Session';
        tabs[1].hidden = onProfile;
        byId('openProfile').textContent = onProfile ? 'Return to Home feed' : 'Open my profile for cleanup';
        byId('account').textContent = `@${account.owner}`;
        if (info.cleanup) {
            profileTotals(info);
        }
        else {
            void providerChanged();
            const { readable, loaded, counts, sources } = info;
            byId('readiness').textContent = `Initial feed check: ${readable} of ${loaded} readable`;
            const available = readable
                ? `Available before filters: ${actions.map(action => `${counts[action]} ${action}`).join(' · ')}. Sessions scroll to find more posts.`
                : loaded ? 'Check for captions and post links. Some action buttons are recognized only in English.'
                    : 'The scanner will wait for posts to load.';
            byId('controls').textContent = `Account identified by ${sources.join(' and ')}. ${available}`;
            checks.open = !readable;
        }
        nav.hidden = fields.disabled = false;
        start.disabled = false;
        for (const tab of tabs)
            tab.disabled = false;
        show('run');
        if (problem)
            status(problem, true);
        else if (drafts) {
            review.restore(drafts);
            status('Review restored. Open Review to continue editing.');
        }
        else if (!button('legacy').hidden)
            status('Earlier settings found. Review them under Rules → Transfer or reset settings.');
    }
    catch (error) {
        if (signal.aborted)
            return;
        resetView();
        byId('account').textContent = 'Not connected';
        byId('setup').hidden = false;
        status(message(error), true);
    }
    finally {
        if (!signal.aborted)
            reconnect.disabled = false;
    }
}
button('openFeed').onclick = async () => {
    try {
        const opened = await chrome.tabs.query({ currentWindow: true, url: 'https://www.instagram.com/*' });
        const home = opened.find(tab => tab.url && new URL(tab.url).pathname === '/');
        if (home?.active)
            await attach();
        else if (home?.id !== undefined)
            await chrome.tabs.update(home.id, { active: true });
        else
            await chrome.tabs.create({ url: 'https://www.instagram.com/' });
    }
    catch (error) {
        status(message(error), true);
    }
};
button('openProfile').onclick = async () => {
    if (!connection || session)
        return;
    const { owner, tabId, cleanup } = connection;
    disconnect();
    try {
        status(cleanup ? 'Opening Instagram Home…' : 'Opening your profile…');
        await chrome.tabs.update(tabId, { url: `https://www.instagram.com/${cleanup ? '' : `${owner}/`}` });
    }
    catch (error) {
        status(message(error), true);
    }
};
function cancel() {
    if (!session)
        return;
    session.abort();
    stop.disabled = true;
    status('Stopping. No further actions will start.');
}
function disconnect() {
    clearTimeout(reconnectTimer);
    reconnectAfterStop = false;
    attachment.abort();
    cancel();
    resetView();
    byId('setup').hidden = false;
    reconnect.disabled = Boolean(session);
    byId('account').textContent = 'Not connected';
}
function reconnectSoon() {
    // Invalidate immediately; coalesce Chrome's activation, URL and load events.
    disconnect();
    byId('account').textContent = 'Checking account…';
    byId('setup').hidden = true;
    if (session)
        reconnectAfterStop = true;
    else
        reconnectTimer = window.setTimeout(attach, 150);
}
stop.onclick = cancel;
pause.onclick = () => {
    paused = !paused;
    pause.textContent = paused ? 'Resume' : 'Pause';
    status(paused ? 'Pausing after the current step…' : 'Resuming…');
};
live.onchange = mode;
reconnect.onclick = attach;
recheck.onclick = async () => {
    const account = connection;
    if (!account?.held || !account.liveReady || checkingHold || session)
        return;
    checkingHold = recheck.disabled = true;
    status('Checking this account for warnings…');
    try {
        await clearHold(account, attachment.signal);
        if (account !== connection)
            return;
        preferencesChanged();
        show('run');
        status('ScrollOtter hold cleared. Live actions are still off.');
        start.focus();
    }
    catch (error) {
        if (account === connection)
            status(message(error), true);
    }
    finally {
        checkingHold = false;
        mode();
    }
};
chrome.storage.onChanged.addListener((changes, area) => {
    if (!connection || (area !== 'local' && area !== 'session') || changes[holdKey(connection.owner)]?.newValue === undefined)
        return;
    connection.held = true;
    live.checked = false;
    if (session)
        return;
    mode();
    if (view === 'results')
        review.show();
    if (groups)
        displayGroup();
});
chrome.runtime.onMessage.addListener((message, sender) => {
    if (message !== 'scrollotter:leaving' || !sender.tab)
        return;
    if (connection) {
        if (sender.tab.id === connection.tabId && sender.documentId === connection.documentId)
            disconnect();
    }
    else if (sender.tab.active && sender.tab.windowId === current.id && !attachment.signal.aborted) {
        // The old document may leave while its saved settings are still being read.
        reconnectSoon();
    }
});
chrome.tabs.onActivated.addListener(({ tabId, windowId }) => {
    if (windowId === current.id && tabId !== connection?.tabId)
        reconnectSoon();
});
chrome.tabs.onUpdated.addListener(async (id, change, tab) => {
    if (!tab.active || tab.windowId !== current.id || (!change.url && !change.status))
        return;
    if (!tab.url?.startsWith('https://www.instagram.com/'))
        return disconnect();
    // A reload starts before Chrome replaces the document. Stop now, even on a list.
    if (change.status === 'loading' && (!change.url || tab.pendingUrl))
        return disconnect();
    const account = connection;
    const path = new URL(tab.url).pathname.replace(/\/$/, '').toLowerCase();
    // Instagram pushes list URLs inside the profile document. A reload at the
    // very same URL must still end the run and attach to the new document.
    if (account?.cleanup && id === account.tabId && session &&
        ['', '/followers', '/following'].some(suffix => path === `/${account.owner}${suffix}`)) {
        const [frame] = await chrome.scripting.executeScript({ target: { tabId: id }, func: () => true, args: [] }).catch(() => []);
        if (connection !== account || frame?.documentId === account.documentId)
            return;
    }
    reconnectSoon();
});
window.addEventListener('pagehide', () => {
    clearTimeout(reconnectTimer);
    reconnectAfterStop = false;
    attachment.abort();
    cancel();
    cancelProbe();
});
const chosen = () => [...people.querySelectorAll('input:checked:enabled')].map(box => box.value);
function updateSelection() {
    const action = group.value;
    const count = chosen().length;
    button('apply').disabled = !groups || !count || (action !== 'follow' && action !== 'unfollow') || count > groups.remaining[action];
    button('apply').textContent = `${action === 'follow' ? 'Follow back' : 'Unfollow'} ${count} ${count === 1 ? 'account' : 'accounts'} live`;
}
function displayGroup() {
    if (!groups)
        return;
    const action = group.value;
    const term = search.value.toLowerCase().trim().replace(/^@/, '');
    const list = groups[action].filter(({ author }) => author.includes(term));
    const readOnly = action === 'mutual' || !connection?.liveReady || connection.held;
    byId('apply').hidden = byId('choosePeople').hidden = readOnly;
    byId('groupInfo').textContent = `${list.length} ${list.length === 1 ? 'account' : 'accounts'}` +
        (readOnly ? '' : ` · ${groups.remaining[action]} left under both limits`);
    // Filtering deliberately clears selection so hidden rows can never be sent.
    people.replaceChildren(...list.map(({ author, reason }) => {
        const li = element('li', '');
        const label = element(readOnly ? 'span' : 'label', `@${author}`);
        if (!readOnly) {
            const box = document.createElement('input');
            box.type = 'checkbox';
            box.value = author;
            box.disabled = !!reason;
            label.prepend(box);
            if (reason)
                label.append(element('small', reason));
        }
        li.append(label);
        return li;
    }));
    updateSelection();
}
group.onchange = () => { search.value = ''; displayGroup(); };
search.oninput = displayGroup;
people.onchange = updateSelection;
for (const name of ['chooseAll', 'chooseNone'])
    button(name).onclick = () => {
        if (!groups || (group.value !== 'follow' && group.value !== 'unfollow'))
            return;
        let left = name === 'chooseAll' ? groups.remaining[group.value] : 0;
        for (const box of people.querySelectorAll('input:enabled'))
            box.checked = left-- > 0;
        updateSelection();
    };
button('apply').onclick = () => {
    const action = group.value;
    if (action !== 'follow' && action !== 'unfollow')
        return;
    void begin(false, { action, names: chosen() });
};
button('selected').onclick = () => begin(true);
form.onsubmit = event => {
    event.preventDefault();
    if (view === 'run')
        void begin(false);
    else if (view === 'rules')
        button('saveRules').click();
};
async function begin(reviewed, selection) {
    const account = connection;
    if (!account || session || checkingHold || (account.cleanup ? reviewed : selection))
        return;
    const values = validate(true);
    if (!values)
        return;
    const options = { ...values, live: account.cleanup ? !!selection : reviewed || live.checked };
    if (options.live && account.held)
        return status(holdMessage, true);
    if (options.live && !account.liveReady)
        return status('Reload Instagram to verify the active account.', true);
    if (staged && options.live) {
        show('rules');
        return status('Save your staged settings before running live, or reconnect to undo them.', true);
    }
    if (reviewed) {
        try {
            Object.assign(options, review.selection());
        }
        catch (error) {
            return status(message(error), true);
        }
        if (!options.queue?.length)
            return;
    }
    const controller = new AbortController();
    const { signal } = controller;
    session = controller;
    paused = false;
    groups = null;
    people.replaceChildren();
    search.value = '';
    if (!account.cleanup) {
        review.clear();
        show('results');
        progress.max = options.queue?.length ?? options.limit;
        progress.value = 0;
        progress.hidden = false;
    }
    form.hidden = false;
    checks.hidden = fields.hidden = fields.disabled = start.hidden = reconnect.disabled = recheck.disabled = true;
    byId('openProfile').hidden = byId('relationships').hidden = true;
    byId('mode').textContent = options.live ? 'Live' : account.cleanup ? 'Comparing' : 'Preview';
    byId('mode').classList.toggle('live', options.live);
    pause.textContent = 'Pause';
    for (const tab of tabs)
        tab.disabled = true;
    stop.hidden = stop.disabled = pause.hidden = false;
    stop.focus();
    try {
        await navigator.locks.request('feed-session', { ifAvailable: true }, async (lock) => {
            if (!lock)
                throw new Error('Another window is running a session.');
            signal.throwIfAborted();
            if (account.cleanup) {
                const result = await cleanup(account, values, signal, status, () => paused, selection);
                if (typeof result === 'string')
                    return status(result);
                const rows = attempts(account.owner, await chrome.storage.local.get(null));
                signal.throwIfAborted();
                const left = remaining24h(rows, values.totalCap);
                groups = { ...result, remaining: {
                        follow: Math.min(left, Math.max(0, values.followCap - usedToday(rows, 'follow'))),
                        unfollow: Math.min(left, Math.max(0, values.unfollowCap - usedToday(rows, 'unfollow'))),
                    } };
                displayGroup();
                status(account.liveReady && !account.held ? 'Comparison complete. Select accounts to change.' : 'Comparison complete. Results are read-only.');
            }
            else {
                if (!staged)
                    await savePreferences(account, values);
                status(await run(account, options, signal, review.report, status, () => paused));
                if (!review.hasDrafts())
                    await discardReview(account);
            }
        });
    }
    catch (error) {
        const stopped = signal.aborted;
        if (!stopped && ((!account.cleanup && options.live && !account.held) || (error instanceof Error && 'identityError' in error && error.identityError))) {
            disconnect();
        }
        status(stopped ? 'Stopped. Check Instagram for any open list, pending action or unsent draft.' : message(error), true);
    }
    finally {
        session = null;
        stop.hidden = pause.hidden = progress.hidden = true;
        start.disabled = fields.disabled = !connection;
        reconnect.disabled = fields.hidden = live.checked = false;
        for (const tab of tabs)
            tab.disabled = !connection;
        if (connection) {
            if (connection.cleanup)
                profileTotals(connection);
            checks.hidden = !!account.cleanup;
            show(!account.cleanup && byId('activity').childElementCount ? 'results' : 'run', true);
            tabs.find(tab => tab.dataset.view === view)?.focus({ preventScroll: true });
        }
        if (reconnectAfterStop)
            void attach();
    }
}
await attach();
