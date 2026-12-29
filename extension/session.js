import { feed } from './feed.js';
import { attemptKey, attempts, blocked, excluded, validComment, withinHours } from './rules.js';

export async function connect() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.url?.startsWith('https://www.instagram.com/')) {
    throw new Error('Open the Instagram home feed, then select Reconnect.');
  }
  const target = { tabId: tab.id };
  async function call(command, args = {}) {
    for (let attempt = 0; ; attempt++) {
      const [frame] = await chrome.scripting.executeScript({ target, func: feed, args: [command, args] });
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
    throw new Error('Invalid response from local AI. Check the installation.');
  }
  // The model can produce a draft even on a negative relevance verdict.
  if (!like) return [];
  const actions = [];
  if (options.like && post.like) actions.push('like');
  if (options.save && post.save) actions.push('save');
  if (options.follow && post.follow && follow) actions.push('follow');
  if (options.comment && post.comment && post.caption && validComment(comment)) {
    actions.push('comment');
  }
  return actions;
}

async function analyze(post, interests, signal) {
  if (!post.caption && !post.description) {
    return { reason: 'No caption or image description.', like: false, follow: false, comment: '' };
  }
  const request = chrome.runtime.sendNativeMessage('net.socialsnoot.instagram', {
    interests, caption: post.caption.slice(0, 900), description: post.description.slice(0, 400),
  }).catch(() => {
    throw new Error('Local AI unavailable. Run install.command in the assistant folder, then retry.');
  });
  const deadline = AbortSignal.any([signal, AbortSignal.timeout(30000)]);
  const interrupted = new Promise((_, reject) => {
    deadline.onabort = () => reject(new Error('Local AI timed out. Check Apple Intelligence and retry.'));
  });
  try {
    const result = await Promise.race([request, interrupted]);
    if (result.error) throw new Error(result.error);
    return result;
  } finally {
    deadline.onabort = null;
  }
}

export async function testAI() {
  const sample = {
    caption: 'We lit this short film with one desk lamp and a foam board reflector.',
    description: 'A desk lamp beside a small film set.',
  };
  const decision = await analyze(sample, 'Low-budget filmmaking and practical lighting.', new AbortController().signal);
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

export async function run(connection, options, signal, report, status, paused = () => false) {
  const { owner, call } = connection;
  const seen = [];
  const creators = new Set();
  const queue = options.queue;
  const limit = queue?.length ?? options.limit;
  let rows;
  let waits = 0;
  const ready = async (beforeAction = false) => {
    while (true) {
      signal.throwIfAborted();
      if (paused()) {
        status('Paused. Resume to continue this session.');
        await delay(200, signal);
        continue;
      }
      if (!withinHours(options)) throw new Error('Outside your working hours. See Rules.');
      const gap = beforeAction && rows.length ? rows[0].time + options.gap * 1000 - Date.now() : 0;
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
    if (['click', 'draft'].includes(command) && !withinHours(options)) {
      throw new Error('Working hours ended. Check for an unsent draft.');
    }
    dispatch?.();
    return call(command, { ...args, owner });
  };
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
    const decision = selected?.decision ?? await analyze(post, options.interests, signal);
    signal.throwIfAborted();
    rows ??= attempts(owner, await chrome.storage.local.get(null));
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
      await ready(true);
      const reason = excluded(post, options) || blocked(owner, action, post, comment, options, rows);
      if (reason) {
        done.push(reason);
        update(done.join(', '));
        continue;
      }
      status(`${action} · @${post.author} · ${seen.length} of ${limit}`);
      const args = { post, action, comment };
      update([...done, `${action}…`].join(', '));
      if (action === 'comment') {
        await step('draft', args);
        await delay(400, signal);
      }
      signal.throwIfAborted();
      // Record before clicking. A crash or missing acknowledgement must never
      // turn into a second send, even after Chrome restarts.
      const entry = record(action);
      await chrome.storage.local.set({ [entry.key]: entry });
      rows.unshift(entry);
      let dispatched = false;
      try {
        await step('click', args, () => { dispatched = true; });
      } catch (error) {
        // No response after dispatch is ambiguous. Only release a proven non-send.
        if (!dispatched || error.noClick === true) await chrome.storage.local.remove(entry.key);
        throw error;
      }
      // Start the minimum gap after dispatch, not before storage and tab checks.
      entry.time = Date.now();
      await chrome.storage.local.set({ [entry.key]: entry });
      let confirmations = 0;
      for (let attempt = 0; attempt < 12; attempt++) {
        await delay(350, signal);
        if ((await step('verify', args)).confirmed) {
          if (++confirmations === 4) break;
        } else if (confirmations) {
          // A transient success can be an optimistic UI update that rolled back.
          break;
        }
      }
      if (confirmations !== 4) {
        update([...done, `${action} unconfirmed`].join(', '));
        throw new Error(`Check the ${action} on @${post.author}’s post. It won’t be retried.`);
      }
      entry.confirmed = true;
      await chrome.storage.local.set({ [entry.key]: entry });
      done.push({ like: 'Liked', save: 'Saved', follow: 'Followed or requested', comment: 'Commented' }[action]);
      update(done.join(', '));
    }
  }
  return `${options.live ? 'Session' : 'Preview'} complete. Checked ${seen.length} ${seen.length === 1 ? 'post' : 'posts'}.`;
}
