import { feed } from './feed.js';
import { profile } from './profile.js';
import { installViewer } from './viewer.js';
import { analyze, validDecision } from './providers.js';
import { actions, attemptKey, attempts, blocked, excluded, interval, remaining24h, validComment, withinHours } from './rules.js';
export const holdKey = (owner) => `hold:${owner}`;
export const holdMessage = 'Live actions are on hold. Resolve the warning on Instagram, then recheck this account.';
const unsavedHolds = new Map();
async function readHold(owner) {
    const key = holdKey(owner);
    const [local, session] = await Promise.all([chrome.storage.local.get(key), chrome.storage.session.get(key)]);
    const unsaved = unsavedHolds.get(owner);
    if (local[key] !== undefined || session[key] !== undefined || unsaved !== undefined) {
        return { saved: local[key], temporary: session[key], unsaved };
    }
}
async function rememberHold(owner) {
    const key = holdKey(owner);
    const warning = crypto.randomUUID();
    return navigator.locks.request(key, async () => {
        try {
            await chrome.storage.local.set({ [key]: warning });
        }
        catch {
            // Local storage can be full. Keep other panels protected for this browser session.
            try {
                await chrome.storage.session.set({ [key]: warning });
            }
            catch {
                unsavedHolds.set(owner, warning);
            }
            return 'Instagram showed a warning. Could not save a permanent hold. Check Chrome storage before closing this panel.';
        }
        unsavedHolds.delete(owner);
    });
}
async function checkTab(tabId) {
    const tabs = await chrome.tabs.query({ url: 'https://www.instagram.com/*' });
    if (tabs.length !== 1 || tabs[0].id !== tabId || !tabs[0].active) {
        throw new Error('Keep just one Instagram tab open. Reload the feed and reconnect.');
    }
    if (tabs[0].pendingUrl)
        throw new Error('Instagram is loading a new page. Start a new session when it is ready.');
}
export async function clearHold(account, signal) {
    const key = holdKey(account.owner);
    const warning = await readHold(account.owner);
    await checkTab(account.tabId);
    signal.throwIfAborted();
    const current = await account.call('account');
    signal.throwIfAborted();
    if (!current.liveReady || current.owner !== account.owner || current.cleanup !== account.cleanup) {
        throw new Error('Cannot verify the active account. Reload Instagram and reconnect.');
    }
    // Another panel may have observed a new warning during the page check.
    await navigator.locks.request(key, async () => {
        const latest = await readHold(account.owner);
        if (latest?.saved !== warning?.saved || latest?.temporary !== warning?.temporary ||
            latest?.unsaved !== warning?.unsaved)
            throw new Error(holdMessage);
        signal.throwIfAborted();
        await chrome.storage.local.remove(key);
        if (latest?.temporary !== undefined)
            await chrome.storage.session.remove(key);
        unsavedHolds.delete(account.owner);
        account.held = false;
    });
}
export async function connect(signal = new AbortController().signal) {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    signal.throwIfAborted();
    if (tab?.id === undefined || !tab.url?.startsWith('https://www.instagram.com/')) {
        throw new Error('Open Instagram Home or your own profile in this window.');
    }
    if (tab.pendingUrl)
        throw new Error('Waiting for Instagram to finish loading.');
    const target = { tabId: tab.id };
    const func = new URL(tab.url).pathname === '/' ? feed : profile;
    const [installed] = await chrome.scripting.executeScript({ target, func: installViewer, args: [] });
    if (!installed?.documentId)
        throw new Error('Page unavailable. Reload Instagram and reconnect.');
    target.documentIds = [installed.documentId];
    let viewer;
    let owner;
    let connection;
    async function call(command, args) {
        if (connection?.held && ['draft', 'click', 'prompt', 'confirm'].includes(command)) {
            throw Object.assign(new Error(holdMessage), { noClick: true });
        }
        const request = { ...args, command, viewer, owner: args?.owner ?? owner };
        for (let attempt = 0;; attempt++) {
            signal.throwIfAborted();
            const [frame] = await chrome.scripting.executeScript({ target, func, args: [request] });
            if (!frame?.result || frame.documentId !== installed.documentId) {
                throw new Error('Page unavailable or changed. Reload Instagram and reconnect.');
            }
            const result = frame.result;
            if (!('error' in result)) {
                if ('viewer' in result) {
                    if (owner && result.owner !== owner)
                        throw Object.assign(new Error('Instagram account changed.'), { identityError: true });
                    owner = result.owner;
                    viewer = result.viewer;
                }
                return result;
            }
            const restricted = result.restrictedOwner;
            if (restricted && (!owner || owner === restricted)) {
                if (connection)
                    connection.held = true;
                const failure = await rememberHold(restricted);
                if (failure)
                    throw Object.assign(new Error(failure), { noClick: result.noClick === true });
            }
            // Only retry missing evidence on initial load. Never retry a dispatch.
            if (restricted || viewer || command !== 'account' || !result.waitingForProfile || attempt === 6) {
                throw Object.assign(new Error(result.error), {
                    noClick: result.noClick === true, identityError: result.identityError === true,
                });
            }
            await delay(500, signal);
        }
    }
    const account = await call('account');
    connection = { ...account, call, tabId: tab.id, documentId: installed.documentId, held: await readHold(account.owner) !== undefined };
    return connection;
}
export function select(post, decision, options) {
    if (!validDecision(decision))
        throw new Error('Invalid AI decision. Test the selected provider.');
    const selected = [];
    if (!decision.like)
        return selected;
    if (options.like && post.like)
        selected.push('like');
    if (options.save && post.save)
        selected.push('save');
    if (options.provider !== 'rules' && options.follow && post.follow && decision.follow)
        selected.push('follow');
    if (options.provider !== 'rules' && options.comment && post.comment && post.caption && validComment(decision.comment)) {
        selected.push('comment');
    }
    return selected;
}
function delay(ms, signal) {
    signal.throwIfAborted();
    return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
            signal.removeEventListener('abort', abort);
            resolve();
        }, ms);
        function abort() {
            clearTimeout(timer);
            reject(signal.reason);
        }
        signal.addEventListener('abort', abort, { once: true });
    });
}
// A virtualized feed may need a render after returning to the sampled position.
export async function locate(post, signal, read) {
    for (let attempt = 0; attempt <= 10; attempt++) {
        if (attempt)
            await delay(200, signal);
        signal.throwIfAborted();
        const result = await read({ post, checking: attempt > 0 });
        if (!('waiting' in result))
            return result;
    }
    return { stale: true };
}
export function controls(connection, options, signal, status, paused) {
    const { owner, call } = connection;
    function checkTime() {
        if (options.expires !== undefined && options.expires <= Date.now()) {
            throw new Error('Review expired. Check for an unsent draft and preview again.');
        }
        if (!withinHours(options))
            throw new Error('Outside your working days or hours. See Rules.');
    }
    async function ready(rows) {
        const due = rows?.length ? rows[0].time + interval(options) : 0;
        while (true) {
            signal.throwIfAborted();
            if (options.live && connection.held)
                throw new Error(holdMessage);
            if (paused()) {
                status('Paused. Resume to continue this session.');
                await delay(200, signal);
                continue;
            }
            checkTime();
            const gap = due - Date.now();
            if (gap <= 0)
                return;
            status(`Next action in ${Math.ceil(gap / 1000)}s`);
            await delay(Math.min(gap, 1000), signal);
        }
    }
    async function step(command, args, dispatch) {
        if ((options.live || connection.cleanup) && command !== 'verify') {
            do {
                await ready();
                await checkTab(connection.tabId);
                if (options.live && (connection.held || await readHold(owner))) {
                    connection.held = true;
                    throw new Error(holdMessage);
                }
                // Pause can arrive during an async storage write or tab lookup.
            } while (paused());
            checkTime();
        }
        signal.throwIfAborted();
        dispatch?.();
        return call(command, { ...args, owner });
    }
    async function send(entry, args, rows) {
        if (!remaining24h(rows, options.totalCap))
            throw new Error('24-hour action limit reached.');
        // Reserve before dispatch. Only release a proven non-send.
        await chrome.storage.local.set({ [entry.key]: entry });
        let dispatched = false;
        let openedPrompt = false;
        try {
            const sent = await step('click', args, () => { dispatched = true; });
            if (sent.clicked !== true)
                throw new Error('Could not verify the click. Check Instagram.');
            if (args.action === 'unfollow') {
                openedPrompt = true;
                let checks = 0;
                while (!(await step('prompt', args)).ready) {
                    if (++checks === 30)
                        throw new Error('The unfollow prompt did not appear. Check Instagram; this action won’t be retried.');
                    await delay(200, signal);
                }
                const confirmation = await step('confirm', args);
                if (confirmation.clicked !== true)
                    throw new Error('Check the unfollow prompt on Instagram.');
            }
        }
        catch (error) {
            const noClick = error instanceof Error && 'noClick' in error && error.noClick === true;
            if (!dispatched || (noClick && !openedPrompt))
                await chrome.storage.local.remove(entry.key);
            throw error;
        }
        entry.time = Date.now();
        rows.unshift(entry);
        await chrome.storage.local.set({ [entry.key]: entry });
        let confirmations = 0;
        for (let attempt = 0; attempt < 12; attempt++) {
            await delay(350, signal);
            if ((await step('verify', args)).confirmed === true) {
                if (++confirmations === 4)
                    break;
            }
            else if (confirmations)
                break;
        }
        if (confirmations !== 4) {
            throw new Error(`Check the ${entry.action} for @${entry.author}. It won’t be retried.`);
        }
        entry.confirmed = true;
        await chrome.storage.local.set({ [entry.key]: entry });
    }
    return { ready, step, send, wait: (ms) => delay(ms, signal) };
}
export async function run(connection, options, signal, report, status, paused = () => false) {
    const { owner } = connection;
    const { ready, step, send, wait } = controls(connection, options, signal, status, paused);
    const seen = [];
    const creators = new Set();
    const queue = options.queue;
    const limit = queue?.length ?? options.limit;
    const skip = (post, reason) => report(post, reason)('Skip', reason);
    let history = options.live ? attempts(owner, await chrome.storage.local.get(null)) : undefined;
    let stalled = 0;
    let searches = 0;
    let calls = 0;
    while (seen.length < limit) {
        await ready();
        if (options.live && history && !remaining24h(history, options.totalCap)) {
            return `24-hour action limit reached. Checked ${seen.length} of ${limit} ${limit === 1 ? 'post' : 'posts'}. ${calls} AI ${calls === 1 ? 'request' : 'requests'}.`;
        }
        const selected = queue?.[seen.length];
        status(`Looking for post ${seen.length + 1} of ${limit}…`);
        const current = selected ? await locate(selected.post, signal, args => step('locate', args)) : await step('next', { seen });
        signal.throwIfAborted();
        if (selected && current.stale) {
            seen.push(selected.post.id);
            skip(selected.post, 'Post changed or no longer loaded.');
            continue;
        }
        const { post } = current;
        if (!post) {
            const moved = 'moved' in current && current.moved;
            stalled = moved ? 0 : stalled + 1;
            // Allow slow batches to mount, but bound even a moving feed of unreadable posts.
            if (stalled >= 12 || ++searches >= 48)
                break;
            status(`${moved ? 'Scrolling' : 'Waiting for more posts'}… Checked ${seen.length} of ${limit}.`);
            await wait(moved ? 250 : 800);
            continue;
        }
        stalled = searches = 0;
        seen.push(post.id);
        const exclusion = excluded(post, options) || (options.unique && creators.has(post.author) && 'Already selected this creator');
        if (exclusion) {
            skip(post, exclusion);
            continue;
        }
        status(`Reading @${post.author} · ${seen.length} of ${limit}`);
        const rows = history ??= attempts(owner, await chrome.storage.local.get(null));
        signal.throwIfAborted();
        if (!selected) {
            const possible = actions.filter(action => options[action] && post[action] &&
                (action !== 'comment' || post.caption) && (options.provider !== 'rules' || action === 'like' || action === 'save'));
            const exclusions = possible.map(action => blocked(owner, action, post, '', options, rows));
            if (exclusions.every(Boolean)) {
                skip(post, exclusions[0] || 'No eligible actions on this post');
                continue;
            }
            if (options.provider !== 'rules' && (post.caption || post.description)) {
                if (calls >= options.aiLimit) {
                    skip(post, 'Session AI request limit reached');
                    continue;
                }
                await ready();
            }
        }
        const decision = selected ? selected.decision : await analyze(post, options.interests, signal, options.provider, async (stage) => {
            await ready();
            if (stage === 'decision') {
                calls++;
                status(`Checking @${post.author} · AI request ${calls} of ${Math.min(options.aiLimit, limit)}`);
            }
        });
        signal.throwIfAborted();
        const chosen = select(post, decision, options).filter(action => !selected || selected.actions.includes(action));
        const comment = decision.comment.trim();
        const reasons = chosen.map(action => blocked(owner, action, post, comment, options, rows));
        const eligible = chosen.filter((_, index) => !reasons[index]);
        const pending = eligible.slice(0, remaining24h(rows, options.totalCap));
        const limited = pending.length < eligible.length ? ' · 24-hour action limit reached' : '';
        const update = report(post, decision.reason, pending.includes('comment') ? comment : '', options.live ? [] : pending, decision);
        if (!pending.length) {
            const reason = reasons[0] || (decision.like ? 'No eligible actions on this post'
                : post.caption || post.description ? 'AI found no match' : 'No caption or image description');
            update(decision.like ? reason : 'Skip', reason);
            continue;
        }
        creators.add(post.author);
        const record = (action) => ({
            action, author: post.author, id: post.id, time: Date.now(),
            key: attemptKey(owner, action, post),
            ...(action === 'comment' ? { comment } : {}),
        });
        if (!options.live) {
            rows.unshift(...pending.map(record));
            update(`Preview: ${pending.join(', ')}${limited}`);
            continue;
        }
        const done = [];
        let sent = false;
        for (const action of pending) {
            await ready(rows);
            const reason = excluded(post, options) || blocked(owner, action, post, comment, options, rows);
            if (reason) {
                done.push(reason);
                update(done.join(', '), !sent && done.length === pending.length ? done[0] : undefined);
                continue;
            }
            status(`${action} · @${post.author} · ${seen.length} of ${limit}`);
            const args = { post, action, comment, skipLikes: options.skipLikes || 0 };
            if (options.expires !== undefined)
                args.expires = options.expires;
            update([...done, `${action}…`].join(', '));
            if (action === 'comment') {
                await step('draft', args);
                await wait(400);
            }
            signal.throwIfAborted();
            await send(record(action), args, rows);
            sent = true;
            done.push({ like: 'Liked', save: 'Saved', follow: 'Followed or requested', comment: 'Commented' }[action]);
            update(done.join(', ') + limited);
        }
    }
    if (!seen.length)
        throw new Error('Could not read the feed. Check the language and post controls.');
    const outcome = seen.length < limit ? 'No new readable posts loaded.' :
        `${options.live ? 'Session' : 'Preview'} complete.${queue ? '' : ' Post limit reached.'}`;
    return `${outcome} Checked ${seen.length} ${seen.length === 1 ? 'post' : 'posts'}. ${calls} AI ${calls === 1 ? 'request' : 'requests'}.`;
}
