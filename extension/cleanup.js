import { attemptKey, attempts, blocked, handles } from './rules.js';
import { controls } from './session.js';

export async function cleanup(account, options, signal, status, paused, selection) {
  const { owner } = account;
  const { ready, step, send, wait } = controls(account, { ...options, live: true }, signal, status, paused);
  const action = selection?.action;
  const lists = {};
  const order = action === 'follow' ? ['following', 'followers'] : ['followers', 'following'];
  const rows = attempts(owner, await chrome.storage.local.get(null));
  const protectedNames = new Set(handles(options.excludeAuthors));
  const reason = (type, author) => protectedNames.has(author) ? 'Excluded creator'
    : blocked(owner, type, { author }, '', options, rows);
  for (const kind of order) {
    await ready();
    const expected = account.counts[kind];
    lists[kind] = new Set();
    if (!expected) continue;
    status(`Opening ${kind}…`);
    const opened = await step('open', { kind });
    if (opened.count !== expected) throw new Error('Profile counts changed. Close the list and reconnect.');
    let previous = -1;
    let stalled = 0;
    for (let pass = 0; pass < 300; pass++) {
      await wait(500);
      await ready();
      const { names, counts } = await step('read', { kind });
      if (names) {
        if (counts.followers !== account.counts.followers || counts.following !== account.counts.following ||
            names.length > expected || names.includes(owner)) {
          throw new Error('List totals do not match your profile. Close the list and reconnect.');
        }
        status(`Reading ${kind}: ${names.length} of ${expected}`);
        if (names.length === expected) {
          lists[kind] = new Set(names);
          break;
        }
      }
      if ((names?.length ?? -1) > previous) stalled = 0;
      previous = names?.length ?? -1;
      if (++stalled >= 12) break;
    }
    if (lists[kind].size !== expected) throw new Error(`Incomplete ${kind} list. Nothing sent. Close it and retry.`);
    if (!selection || kind === order[0]) {
      await step('close', { kind });
      await wait(350);
    }
  }
  const groups = { follow: [], unfollow: [], mutual: [] };
  for (const author of lists.followers) {
    groups[lists.following.has(author) ? 'mutual' : 'follow'].push(author);
  }
  for (const author of lists.following) if (!lists.followers.has(author)) groups.unfollow.push(author);
  if (!selection) {
    return Object.fromEntries(Object.entries(groups).map(([type, names]) => [
      type, names.sort().map((author) => ({ author, reason: type === 'mutual' ? '' : reason(type, author) })),
    ]));
  }
  if (!['follow', 'unfollow'].includes(action) || !selection.names.length ||
      selection.names.some((name) => !groups[action].includes(name))) {
    throw new Error('Relationships changed. Close the list and scan again.');
  }
  const kind = order[1];
  let done = 0;
  for (const author of selection.names) {
    await ready(rows);
    const skip = reason(action, author);
    if (skip) return `${done} completed. ${skip}. Close the list and reconnect.`;
    status(`${action === 'follow' ? 'Following' : 'Unfollowing'} @${author} · ${done + 1} of ${selection.names.length}`);
    const entry = { action, author, time: Date.now(), key: attemptKey(owner, action, { author }) };
    await send(entry, { author, action, kind, ...account.counts, done }, rows);
    done++;
  }
  await step('close', { kind });
  return `Completed ${done} ${action === 'follow' ? 'follow-back' : 'unfollow'} ${done === 1 ? 'action' : 'actions'}. Reconnect for updated totals.`;
}
