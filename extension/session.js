import { feed } from './feed.js';
import { profile } from './profile.js';
import { actions as feedActions, attemptKey, attempts, blocked, excluded, interval, validComment, withinHours } from './rules.js';

export async function connect() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.url?.startsWith('https://www.instagram.com/')) {
    throw new Error('Open the Instagram home feed, then select Reconnect.');
  }
  const target = { tabId: tab.id };
  const func = new URL(tab.url).pathname === '/' ? feed : profile;
  async function call(command, args = {}) {
    for (let attempt = 0; ; attempt++) {
      const [frame] = await chrome.scripting.executeScript({ target, func, args: [command, args] });
      if (!frame?.result) throw new Error('Feed unavailable. Reload Instagram and reconnect.');
      target.documentIds = [frame.documentId];
      const result = frame.result;
      if (!result.error) return result;
      // Instagram loads navigation asynchronously. Only initial identification
      // may wait for it; never retry an action or a missing identity mid-run.
      if (command !== 'account' || !result.waitingForProfile || attempt === 6) {
        throw Object.assign(new Error(result.error), {
          noClick: result.noClick === true, identityError: result.identityError === true,
        });
      }
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
  }
  const account = await call('account');
  return { ...account, call, tabId: tab.id };
}

export function select(post, decision, options) {
  const { like, follow, comment, reason } = decision;
  if (typeof like !== 'boolean' || typeof follow !== 'boolean' ||
      typeof comment !== 'string' || typeof reason !== 'string') {
    throw new Error('Invalid AI decision. Test the selected provider.');
  }
  // The model can produce a draft even on a negative relevance verdict.
  if (!like) return [];
  const actions = [];
  if (options.like && post.like) actions.push('like');
  if (options.save && post.save) actions.push('save');
  if (options.provider !== 'rules' && options.follow && post.follow && follow) actions.push('follow');
  if (options.provider !== 'rules' && options.comment && post.comment && post.caption && validComment(comment)) {
    actions.push('comment');
  }
  return actions;
}

export async function checkProvider(provider) {
  if (provider === 'rules') return;
  const result = await chrome.runtime.sendNativeMessage('net.socialsnoot.instagram', {
    provider, probe: true, interests: '', caption: '', description: '',
  }).catch(() => null);
  if (!result?.ready) throw new Error(result?.error || 'Run install.command to update the assistant, then reconnect.');
}

async function analyze(post, interests, signal, provider = 'apple') {
  if (provider === 'rules') {
    return { reason: 'Matched your audience rules.', like: true, follow: false, comment: '' };
  }
  if (!post.caption && !post.description) {
    return { reason: 'No caption or image description.', like: false, follow: false, comment: '' };
  }
  const request = chrome.runtime.sendNativeMessage('net.socialsnoot.instagram', {
    provider, interests, caption: post.caption.slice(0, 900), description: post.description.slice(0, 400),
  }).catch(() => {
    throw new Error('Local AI unavailable. Run install.command in the assistant folder, then retry.');
  });
  const deadline = AbortSignal.any([signal, AbortSignal.timeout(provider === 'apple' ? 30000 : 70000)]);
  const interrupted = new Promise((_, reject) => {
    deadline.onabort = () => reject(new Error('AI timed out. Test your selected provider.'));
  });
  try {
    const result = await Promise.race([request, interrupted]);
    if (result.error) throw new Error(result.error);
    if (provider !== 'apple') {
      if (result.provider !== provider || !result.decision) {
        throw new Error('Provider could not be verified. Update the helper with install.command.');
      }
      return result.decision;
    }
    return result;
  } finally {
    deadline.onabort = null;
  }
}

export async function testAI(provider) {
  const sample = {
    caption: 'We lit this short film with one desk lamp and a foam board reflector.',
    description: 'A desk lamp beside a small film set.',
  };
  const decision = await analyze(sample, 'Low-budget filmmaking and practical lighting.', new AbortController().signal, provider);
  select(sample, decision, {});
  return decision.reason;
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

export function controls(connection, options, signal, status, paused) {
  const { owner, call } = connection;
  const ready = async (rows) => {
    const due = rows?.length ? rows[0].time + interval(options) : 0;
    while (true) {
      signal.throwIfAborted();
      if (paused()) {
        status('Paused. Resume to continue this session.');
        await delay(200, signal);
        continue;
      }
      if (!withinHours(options)) throw new Error('Outside your working hours. See Rules.');
      const gap = due - Date.now();
      if (gap <= 0) return;
      status(`Next action in ${Math.ceil(gap / 1000)}s`);
      await delay(Math.min(gap, 1000), signal);
    }
  };
  const step = async (command, args, dispatch) => {
    if (options.live && command !== 'verify') {
      const tabs = await chrome.tabs.query({ url: 'https://www.instagram.com/*' });
      if (tabs.length !== 1 || tabs[0].id !== connection.tabId || !tabs[0].active) {
        throw new Error('Keep just one Instagram tab open. Reload the feed and reconnect.');
      }
    }
    signal.throwIfAborted();
    if (['click', 'draft', 'confirm'].includes(command) && !withinHours(options)) {
      throw new Error('Working hours ended. Check for an unsent draft.');
    }
    dispatch?.();
    return call(command, { ...args, owner });
  };
  async function send(entry, args, rows) {
    // Reserve before dispatch. Only release a proven non-send.
    await chrome.storage.local.set({ [entry.key]: entry });
    let dispatched = false;
    let openedPrompt = false;
    try {
      await step('click', args, () => { dispatched = true; });
      if (entry.action === 'unfollow') {
        openedPrompt = true;
        await delay(450, signal);
        await ready();
        await step('confirm', args);
      }
    } catch (error) {
      if (!dispatched || (error.noClick === true && !openedPrompt)) await chrome.storage.local.remove(entry.key);
      throw error;
    }
    entry.time = Date.now();
    rows.unshift(entry);
    await chrome.storage.local.set({ [entry.key]: entry });
    let confirmations = 0;
    for (let attempt = 0; attempt < 12; attempt++) {
      await delay(350, signal);
      if ((await step('verify', args)).confirmed) {
        if (++confirmations === 4) break;
      } else if (confirmations) break;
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
  let rows;
  let waits = 0;
  while (seen.length < limit) {
    await ready();
    const selected = queue?.[seen.length];
    status(`Looking for post ${seen.length + 1} of ${limit}…`);
    const current = selected ? await step('locate', { post: selected.post }) : await step('next', { seen });
    const { post } = current;
    signal.throwIfAborted();
    if (current.stale) {
      seen.push(selected.post.id);
      report(selected.post, 'Post changed or no longer loaded.')('Skip');
      continue;
    }
    if (!post) {
      if (++waits === 4) return 'No more readable posts in view.';
      await delay(800, signal);
      continue;
    }
    waits = 0;
    seen.push(post.id);
    const skip = excluded(post, options) || (options.unique && creators.has(post.author) && 'Already selected this creator');
    if (skip) {
      report(post, skip)('Skip');
      continue;
    }
    status(`Reading @${post.author} · ${seen.length} of ${limit}`);
    rows ??= attempts(owner, await chrome.storage.local.get(null));
    signal.throwIfAborted();
    if (!selected) {
      const possible = feedActions.filter((action) => options[action] && post[action] &&
        (action !== 'comment' || post.caption) && (options.provider !== 'rules' || ['like', 'save'].includes(action)));
      const exclusions = possible.map((action) => blocked(owner, action, post, '', options, rows));
      if (exclusions.every(Boolean)) {
        report(post, exclusions[0] || 'No eligible actions')('Skip');
        continue;
      }
    }
    const decision = selected?.decision ?? await analyze(post, options.interests, signal, options.provider);
    signal.throwIfAborted();
    const actions = select(post, decision, options).filter((action) => !selected || selected.actions.includes(action));
    const comment = decision.comment.trim();
    const reasons = actions.map((action) => blocked(owner, action, post, comment, options, rows));
    const pending = actions.filter((_, index) => !reasons[index]);
    const update = report(post, decision.reason, pending.includes('comment') ? comment : '',
      options.live ? [] : pending, decision);
    if (!pending.length) {
      update(reasons[0] || (decision.like ? 'No eligible actions' : 'Skip'));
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
    for (const action of pending) {
      await ready(rows);
      const reason = excluded(post, options) || blocked(owner, action, post, comment, options, rows);
      if (reason) {
        done.push(reason);
        update(done.join(', '));
        continue;
      }
      status(`${action} · @${post.author} · ${seen.length} of ${limit}`);
      const args = { post, action, comment, skipLikes: options.skipLikes || 0 };
      update([...done, `${action}…`].join(', '));
      if (action === 'comment') {
        await step('draft', args);
        await wait(400);
      }
      signal.throwIfAborted();
      await send(record(action), args, rows);
      done.push({ like: 'Liked', save: 'Saved', follow: 'Followed or requested', comment: 'Commented' }[action]);
      update(done.join(', '));
    }
  }
  return `${options.live ? 'Session' : 'Preview'} complete. Checked ${seen.length} ${seen.length === 1 ? 'post' : 'posts'}.`;
}
