import { attemptKey, attempts, blocked, handles } from './rules.js';
import { controls } from './session.js';
export async function cleanup(account, options, signal, status, paused, selection) {
    const { owner } = account;
    const { ready, step, send, wait } = controls(account, { ...options, live: !!selection }, signal, status, paused);
    if (!selection) {
        // The viewer often arrives before the profile statistics. Re-read on each
        // comparison, but never silently replace the baseline of a live selection.
        status('Checking both profile totals…');
        for (let attempt = 0; attempt < 9; attempt++) {
            if (attempt)
                await wait(500);
            await ready();
            const current = await account.call('account');
            signal.throwIfAborted();
            if (!current.cleanup || current.owner !== owner)
                throw new Error('Account changed. Open your own profile.');
            account.counts = current.counts;
            account.unavailable = current.unavailable;
            account.liveReady = current.liveReady;
            if (current.counts)
                break;
        }
    }
    if (!account.counts)
        throw new Error(account.unavailable || 'Cannot verify both profile totals. Try Compare again.');
    let baseline = account.counts;
    const rows = attempts(owner, await chrome.storage.local.get(null));
    const protectedNames = new Set(handles(options.excludeAuthors));
    const reason = (type, author) => protectedNames.has(author) ? 'Excluded creator'
        : blocked(owner, type, { author }, '', options, rows);
    async function close(kind) {
        await step('close', { kind });
        let checks = 0;
        while (!(await step('closed', { kind })).closed) {
            if (++checks === 30)
                throw new Error(`The ${kind} list did not close. Close it manually and compare again.`);
            await wait(200);
        }
    }
    async function scan(kind, keepOpen = false) {
        await ready();
        const expected = baseline[kind];
        if (!expected)
            return { names: new Set(), checkedAt: Date.now() };
        status(`Opening ${kind}…`);
        const opened = await step('open', { kind });
        if (opened.count !== expected)
            throw new Error('Profile counts changed. Close the list and compare again.');
        let previous = -1;
        let stalled = 0;
        for (let pass = 0; pass < 300; pass++) {
            await wait(500);
            await ready();
            const checkedAt = Date.now();
            const { names, counts, moved } = await step('read', { kind });
            if (names) {
                if (counts.followers !== baseline.followers || counts.following !== baseline.following ||
                    names.length > expected || names.includes(owner)) {
                    throw new Error('List totals do not match your profile. Close the list and compare again.');
                }
                status(`Reading ${kind}: ${names.length} of ${expected}`);
                if (names.length === expected) {
                    const unique = new Set(names);
                    if (unique.size !== expected)
                        break;
                    if (!keepOpen)
                        await close(kind);
                    return { names: unique, checkedAt };
                }
            }
            const loaded = names?.length ?? -1;
            stalled = moved || loaded > previous ? 0 : stalled + 1;
            previous = Math.max(previous, loaded);
            if (stalled >= 12)
                break;
        }
        throw new Error(`Incomplete ${kind} list. Close it and compare again.`);
    }
    if (!selection) {
        const { names: followers } = await scan('followers');
        const { names: following } = await scan('following');
        // Even a list that was empty can change while the other one is open.
        await ready();
        const current = await account.call('account');
        signal.throwIfAborted();
        if (!current.cleanup || current.owner !== owner || current.counts?.followers !== baseline.followers ||
            current.counts.following !== baseline.following)
            throw new Error('Profile totals changed. Compare again.');
        account.liveReady = current.liveReady;
        const groups = { follow: [], unfollow: [], mutual: [] };
        for (const author of [...followers].sort()) {
            if (following.has(author))
                groups.mutual.push({ author, reason: '' });
            else
                groups.follow.push({ author, reason: reason('follow', author) });
        }
        for (const author of [...following].sort()) {
            if (!followers.has(author))
                groups.unfollow.push({ author, reason: reason('unfollow', author) });
        }
        return groups;
    }
    const { action, names } = selection;
    if ((action !== 'follow' && action !== 'unfollow') || !names.length || names.length !== new Set(names).size) {
        throw new Error('Invalid selection. Compare again.');
    }
    const kind = action === 'follow' ? 'followers' : 'following';
    const changed = 'Relationships changed. Close the list and scan again.';
    let done = 0;
    for (const author of names) {
        const skip = reason(action, author);
        if (skip)
            return `${done} completed. ${skip}. Compare again for updated totals.`;
        await ready(rows);
        if (done) {
            const current = await account.call('account');
            if (!current.cleanup || current.owner !== owner || !current.counts)
                throw new Error('Account or profile totals changed. Compare again.');
            const delta = (current.counts.following - account.counts.following) * (action === 'follow' ? 1 : -1);
            if (current.counts.followers !== account.counts.followers || delta < 0 || delta > done)
                throw new Error(changed);
            baseline = current.counts;
        }
        // Recheck membership after pacing for every person. Equal totals can hide a swap.
        const following = await scan('following');
        const followers = await scan('followers', action === 'follow');
        // The closed list is our only evidence of absence. Pausing must not extend it.
        const expires = (action === 'follow' ? following : followers).checkedAt + 30000;
        if (names.slice(done).some(name => followers.names.has(name) !== (action === 'follow') ||
            following.names.has(name) !== (action === 'unfollow')))
            throw new Error(changed);
        if (action === 'unfollow' && !(await scan('following', true)).names.has(author))
            throw new Error(changed);
        if (Date.now() >= expires)
            throw new Error('The comparison is too old. Close the list and compare again.');
        status(`${action === 'follow' ? 'Following' : 'Unfollowing'} @${author} · ${done + 1} of ${names.length}`);
        const entry = { action, author, time: Date.now(), key: attemptKey(owner, action, { author }) };
        await send(entry, { author, action, kind, ...baseline, expires }, rows);
        await close(kind);
        done++;
    }
    return `Completed ${done} ${action === 'follow' ? 'follow-back' : 'unfollow'} ${done === 1 ? 'action' : 'actions'}. Compare again for updated totals.`;
}
