import { checkProvider, desktopAccess, isDesktop, setupBrowser, testAI } from './providers.js';
import { actions } from './rules.js';
import { defaults, exportSettings, fileLimit, importSettings, readSettings, settingNames } from './settings.js';
import { button, byId, download, input, message, status } from './ui.js';
const provider = byId('provider', 'select');
const interests = byId('interests', 'textarea');
const days = [...byId('weekdays').querySelectorAll('input')];
const setup = button('setupProvider');
const revoke = button('revoke');
const test = button('testAI');
const result = byId('aiResult');
const state = byId('providerState');
const file = input('settingsFile');
const transferResult = byId('transferResult');
let probe = new AbortController();
let legacy;
function field(name) {
    const el = byId(name);
    if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement)
        return el;
    throw new Error(`Missing setting: ${name}`);
}
export function settings() {
    const entries = settingNames.map(name => {
        if (name === 'weekdays')
            return [name, days.filter(day => day.checked).map(day => Number(day.value))];
        const el = field(name);
        if (el instanceof HTMLInputElement && el.type === 'checkbox')
            return [name, el.checked];
        if (typeof defaults[name] === 'number')
            return [name, el.value ? Number(el.value) : NaN];
        return [name, el.value.trim()];
    });
    return readSettings(Object.fromEntries(entries));
}
function showRange() {
    const gap = input('gap').valueAsNumber;
    const extra = input('extra').valueAsNumber;
    byId('range').textContent = !Number.isFinite(gap + extra) ? '' : extra
        ? `Each wait varies from ${gap} to ${gap + extra} seconds.` : `Fixed minimum of ${gap} seconds.`;
}
input('gap').oninput = input('extra').oninput = showRange;
export function placeTargets(onSession) {
    const local = provider.value === 'rules';
    const destination = byId(onSession && local ? 'sessionTargets' : 'ruleTargets');
    const targets = byId('targets');
    // Reattaching the focused textarea on each input would interrupt typing.
    if (targets.parentElement !== destination)
        destination.append(targets);
    const match = input('matchAll').checked ? 'all phrases' : 'any phrase';
    byId('matchHint').textContent = `Use commas or line breaks. Match ${match}` +
        `${input('wholeWords').checked ? ' as complete words' : ''}. Both lists apply if filled.`;
}
export function applySettings(values, previous) {
    for (const name of settingNames) {
        if (name === 'weekdays') {
            for (const day of days)
                day.checked = values.weekdays.includes(Number(day.value));
            continue;
        }
        const el = field(name);
        if (el instanceof HTMLInputElement && el.type === 'checkbox')
            el.checked = values[name] === true;
        else
            el.value = String(values[name]);
    }
    legacy = previous;
    button('legacy').hidden = !legacy;
    input('live').checked = false;
    file.value = '';
    transferResult.textContent = '';
    showRange();
}
export function cancelProbe() {
    probe.abort();
    setup.hidden = revoke.hidden = test.hidden = result.hidden = true;
    state.textContent = result.textContent = '';
}
export async function providerChanged() {
    cancelProbe();
    probe = new AbortController();
    const { signal } = probe;
    const value = provider.value;
    const local = value === 'rules';
    const label = provider.selectedOptions[0].label.split(' · ')[0];
    interests.hidden = interests.disabled = local;
    for (const el of interests.labels)
        el.hidden = local;
    for (const action of ['follow', 'comment']) {
        const box = input(action);
        box.disabled = local;
        for (const el of box.labels ?? [])
            el.hidden = local;
    }
    byId('providerHint').textContent = local ? 'Enter a phrase or creator to find matches.'
        : value === 'browser' ? 'Gemini Nano reads post text on this device. No cloud requests.'
            : value === 'apple' ? 'Uses the optional Mac helper. Post text stays on this device.'
                : `${label} receives your instructions, captions and image descriptions, including in previews. Uses your subscription allowance.`;
    state.classList.remove('error');
    if (local)
        return;
    state.textContent = 'Checking availability…';
    test.textContent = `Test ${label}`;
    result.textContent = value === 'codex' || value === 'claude'
        ? 'Testing sends a sample to the provider and uses its allowance.' : 'Uses a sample caption. No Instagram actions.';
    try {
        const info = await checkProvider(value, signal);
        if (signal.aborted)
            return;
        state.textContent = info.message;
        state.classList.toggle('error', !info.ready && !info.setup);
        revoke.hidden = !isDesktop(value) || info.setup === 'permission';
        setup.hidden = !info.setup;
        setup.disabled = false;
        setup.textContent = info.setup === 'download' ? 'Set up Chrome AI' : 'Allow desktop access';
        test.hidden = result.hidden = !info.ready;
        test.disabled = false;
    }
    catch (error) {
        if (signal.aborted)
            return;
        state.textContent = message(error);
        state.classList.add('error');
        revoke.hidden = !isDesktop(value);
    }
}
setup.onclick = async () => {
    const { signal } = probe;
    setup.disabled = true;
    try {
        if (provider.value === 'browser') {
            state.textContent = 'Preparing Chrome AI…';
            await setupBrowser(signal, text => { state.textContent = text; });
        }
        else if (!await chrome.permissions.request(desktopAccess)) {
            throw new Error('Desktop access declined. You can still use Rules only or Chrome AI.');
        }
        if (!signal.aborted)
            await providerChanged();
    }
    catch (error) {
        if (!signal.aborted) {
            setup.disabled = false;
            state.textContent = message(error);
            state.classList.add('error');
        }
    }
};
revoke.onclick = async () => {
    input('live').checked = false;
    input('live').dispatchEvent(new Event('change'));
    try {
        await chrome.permissions.remove(desktopAccess);
        await providerChanged();
    }
    catch (error) {
        status(message(error), true);
    }
};
test.onclick = async () => {
    const value = provider.value;
    const { signal } = probe;
    const name = value === 'apple' ? 'Local AI' : provider.selectedOptions[0].label.split(' · ')[0];
    test.disabled = true;
    result.textContent = 'Reading a sample filmmaking caption…';
    try {
        const reason = await testAI(value, signal);
        if (!signal.aborted)
            result.textContent = `${name} is ready. Sample result: ${reason}`;
    }
    catch (error) {
        if (!signal.aborted)
            result.textContent = message(error);
    }
    finally {
        if (!signal.aborted)
            test.disabled = false;
    }
};
export function setupTransfer(current, staged) {
    function stage(values) {
        applySettings({ ...values, provider: 'rules' }, legacy);
        staged();
        const enabled = actions.filter(action => values[action]).join(', ') || 'none';
        transferResult.textContent = `Actions: ${enabled}. AI instructions: ${values.interests || 'none'}. ` +
            'Review the settings above. Save settings to keep them, or reconnect to undo.';
        status('Settings ready for review in Rules only. Changes are unsaved.');
    }
    button('exportSettings').onclick = () => {
        try {
            download('scrollotter-settings.json', exportSettings(settings()), 'application/json');
            transferResult.textContent = 'Settings exported. The file may contain private instructions and handles.';
        }
        catch (error) {
            transferResult.textContent = message(error);
        }
    };
    button('legacy').onclick = () => {
        try {
            stage(readSettings(legacy));
        }
        catch (error) {
            transferResult.textContent = message(error);
        }
    };
    button('resetSettings').onclick = () => stage(defaults);
    button('importSettings').onclick = () => file.click();
    file.onchange = async () => {
        const selected = file.files?.[0];
        const account = current();
        file.value = '';
        if (!selected || !account)
            return;
        try {
            if (selected.size > fileLimit)
                throw new Error('Settings files must be 64 KB or smaller.');
            const values = importSettings(await selected.text());
            if (account === current())
                stage(values);
        }
        catch (error) {
            if (account === current())
                transferResult.textContent = message(error);
        }
    };
}
