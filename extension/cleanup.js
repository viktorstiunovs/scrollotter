import { attemptKey, attempts, blocked, handles } from './rules.js';
import { controls } from './session.js';
export async function cleanup(account, options, signal, status, paused, selection) {
    const { owner } = account;
    if (!account.counts)
        throw new Error('Cannot verify both profile totals. Reload your profile and reconnect.');
    const { ready, step, send, wait } = controls(account, { ...options, live: true }, signal, status, paused);
    let baseline = account.counts;
    const rows = attempts(owner, await chrome.storage.local.get(null));
    const protectedNames = new Set(handles(options.excludeAuthors));
    const reason = (type, author) => protectedNames.has(author) ? 'Excluded creator'
        : blocked(owner, type, { author }, '', options, rows);
    async function scan(kind, keepOpen = false) {
        await ready();
        const expected = baseline[kind];
        if (!expected)
            return { names: new Set(), checkedAt: Date.now() };
        status(`Opening ${kind}…`);
        const opened = await step('open', { kind });
        if (opened.count !== expected)
            throw new Error('Profile counts changed. Close the list and reconnect.');
        let previous = -1;
        let stalled = 0;
        for (let pass = 0; pass < 300; pass++) {
            await wait(500);
            await ready();
            const checkedAt = Date.now();
            const { names, counts } = await step('read', { kind });
            if (names) {
                if (counts.followers !== baseline.followers || counts.following !== baseline.following ||
                    names.length > expected || names.includes(owner)) {
                    throw new Error('List totals do not match your profile. Close the list and reconnect.');
                }
                status(`Reading ${kind}: ${names.length} of ${expected}`);
                if (names.length === expected) {
                    const unique = new Set(names);
                    if (unique.size !== expected)
                        break;
                    if (!keepOpen) {
                        await step('close', { kind });
                        await wait(350);
                    }
                    return { names: unique, checkedAt };
                }
            }
            if ((names?.length ?? -1) > previous)
                stalled = 0;
            previous = names?.length ?? -1;
            if (++stalled >= 12)
                break;
        }
        throw new Error(`Incomplete ${kind} list. Close it and compare again.`);
    }
    if (!selection) {
        const { names: followers } = await scan('followers');
        const { names: following } = await scan('following');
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
        await ready(rows);
        const skip = reason(action, author);
        if (skip)
            return `${done} completed. ${skip}. Reconnect for updated totals.`;
        if (done) {
            const current = await account.call('account');
            if (!current.cleanup || current.owner !== owner || !current.counts)
                throw new Error('Account or profile totals changed. Reconnect.');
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
        await step('close', { kind });
        done++;
        if (done < names.length)
            await wait(350);
    }
    return `Completed ${done} ${action === 'follow' ? 'follow-back' : 'unfollow'} ${done === 1 ? 'action' : 'actions'}. Reconnect for updated totals.`;
}
