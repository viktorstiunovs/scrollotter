import { feed } from './feed.js';
import { profile } from './profile.js';
import { installViewer } from './viewer.js';
import { analyze, validDecision } from './providers.js';
import { actions, attemptKey, attempts, blocked, excluded, interval, validComment, withinHours } from './rules.js';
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
    async function call(command, args) {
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
            // Only retry missing evidence on initial load. Never retry a dispatch.
            if (viewer || command !== 'account' || !result.waitingForProfile || attempt === 6) {
                throw Object.assign(new Error(result.error), {
                    noClick: result.noClick === true, identityError: result.identityError === true,
                });
            }
            await delay(500, signal);
        }
    }
    const account = await call('account');
    return { ...account, call, tabId: tab.id, documentId: installed.documentId };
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
        if (options.live && command !== 'verify') {
            do {
                await ready();
                const tabs = await chrome.tabs.query({ url: 'https://www.instagram.com/*' });
                if (tabs.length !== 1 || tabs[0].id !== connection.tabId || !tabs[0].active) {
                    throw new Error('Keep just one Instagram tab open. Reload the feed and reconnect.');
                }
                if (tabs[0].pendingUrl)
                    throw new Error('Instagram is loading a new page. Start a new session when it is ready.');
                // Pause can arrive during an async storage write or tab lookup.
            } while (paused());
            checkTime();
        }
        signal.throwIfAborted();
        dispatch?.();
        return call(command, { ...args, owner });
    }
    async function send(entry, args, rows) {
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
    let history;
    let stalled = 0;
    let searches = 0;
    let calls = 0;
    while (seen.length < limit) {
        await ready();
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
        const pending = chosen.filter((_, index) => !reasons[index]);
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
            update(`Preview: ${pending.join(', ')}`);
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
            update(done.join(', '));
        }
    }
    if (!seen.length)
        throw new Error('Could not read the feed. Check the language and post controls.');
    const outcome = seen.length < limit ? 'No new readable posts loaded.' :
        `${options.live ? 'Session' : 'Preview'} complete.${queue ? '' : ' Post limit reached.'}`;
    return `${outcome} Checked ${seen.length} ${seen.length === 1 ? 'post' : 'posts'}. ${calls} AI ${calls === 1 ? 'request' : 'requests'}.`;
}
