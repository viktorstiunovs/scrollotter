import assert from 'node:assert/strict';
import test from 'node:test';
import { cleanup } from './extension/cleanup.js';
import { discardReview, lifetime, restoreReview, saveReview } from './extension/review.js';
import { clearHold, connect, controls, run } from './extension/session.js';
import { defaults } from './extension/settings.js';

const post = { author: 'creator', id: 'one', caption: 'Film', description: '', published: '', likes: null,
  like: true, save: false, follow: false, comment: false };
const decision = { like: true, follow: false, comment: '', reason: 'Lighting' };
const account = { owner: 'owner', tabId: 7 };
const options = { ...defaults, live: true, includeAuthors: post.author, limit: 1 };
const entry = { key: 'owner:like:one', action: 'like', time: 1, author: post.author, id: post.id };
const target = { action: 'like', post, skipLikes: 0, comment: '' };
const noop = () => {};

function fixture(t) {
  const data = {};
  if (!navigator.locks) {
    Object.defineProperty(navigator, 'locks', { configurable: true, value: { request: (_, fn) => fn() } });
    t.after(() => { delete navigator.locks; });
  }
  const storage = values => ({
    get: async () => ({ ...values }),
    set: async fields => Object.assign(values, structuredClone(fields)),
    remove: async key => { delete values[key]; },
  });
  globalThis.chrome = {
    storage: { local: storage(data), session: storage({}) },
    tabs: { query: async () => [{ id: account.tabId, active: true }] },
  };
  t.after(() => { delete globalThis.chrome; });
  return data;
}

test('a verified warning survives reconnection and only a fresh check for the same owner can clear it', async t => {
  const data = fixture(t);
  const signal = new AbortController().signal;
  const viewer = { id: '123', username: 'owner', hasCookie: true };
  const current = { owner: 'owner', viewer, liveReady: true };
  const warning = { error: 'Resolve the warning', restrictedOwner: 'owner', noClick: true };
  let response = warning;
  const calls = [];
  chrome.tabs.query = async () => [{ id: 7, active: true, url: 'https://www.instagram.com/' }];
  chrome.scripting = { executeScript: async ({ args }) => {
    if (args.length) calls.push(args[0].command);
    return [{ documentId: 'live', result: args.length ? response : undefined }];
  } };
  await assert.rejects(connect(), /Resolve the warning/);
  assert.deepEqual(calls, ['account']);
  assert.deepEqual(Object.keys(data), ['hold:owner']);
  assert.equal(typeof data['hold:owner'], 'string');
  assert.ok(!data['hold:owner'].includes(warning.error));
  response = current;
  const active = await connect();
  assert.equal(active.held, true);
  for (const command of ['draft', 'click', 'prompt', 'confirm']) {
    await assert.rejects(active.call(command, { owner: 'owner' }), { noClick: true, message: /on hold/ });
  }
  assert.deepEqual(calls, ['account', 'account']);
  response = { post };
  assert.deepEqual(await active.call('next', { owner: 'owner', seen: [] }), { post });
  for (response of [warning, { ...current, owner: 'other' }, { ...current, liveReady: false },
    { ...warning, restrictedOwner: 'other' }]) {
    await assert.rejects(clearHold(active, signal));
    assert.deepEqual(Object.keys(data), ['hold:owner']);
  }
  response = current;
  await assert.rejects(clearHold(active, AbortSignal.abort()), { name: 'AbortError' });
  assert.ok(data['hold:owner']);
  data['hold:other'] = true;
  await clearHold(active, signal);
  assert.equal(active.held, false);
  assert.deepEqual(data, { 'hold:other': true });
  assert.ok(calls.every(command => command === 'account' || command === 'next'));
});

test('a concurrent warning supersedes a pending manual recheck', async t => {
  const data = fixture(t);
  data['hold:owner'] = 'first';
  const active = { ...account, held: true, call: async () => {
    data['hold:owner'] = 'newer';
    return { owner: account.owner, liveReady: true };
  } };
  await assert.rejects(clearHold(active, new AbortController().signal), /on hold/);
  assert.equal(active.held, true);
  assert.equal(data['hold:owner'], 'newer');
});

test('a failed hold write blocks reconnects without masking a newer saved warning', async t => {
  const data = fixture(t);
  const signal = new AbortController().signal;
  const full = async () => { throw Error('Storage full'); };
  chrome.storage.local.set = full;
  chrome.tabs.query = async () => [{ id: 7, active: true, url: 'https://www.instagram.com/' }];
  let response;
  chrome.scripting = { executeScript: async ({ args }) =>
    [{ documentId: 'live', result: args.length ? response : undefined }] };
  for (const temporary of [true, false]) {
    if (!temporary) chrome.storage.session.set = full;
    response = { error: 'Resolve the warning', restrictedOwner: 'owner', noClick: true };
    await assert.rejects(connect(), /Could not save a permanent hold/);
    assert.deepEqual(data, {});
    assert.equal(!!(await chrome.storage.session.get(null))['hold:owner'], temporary);
    response = { owner: 'owner', liveReady: true, viewer: { username: 'owner' } };
    const active = await connect();
    assert.equal(active.held, true);
    await assert.rejects(active.call('click', target), /on hold/);
    const remove = chrome.storage.local.remove;
    chrome.storage.local.remove = async () => { throw Error('Cannot remove hold'); };
    await assert.rejects(clearHold(active, signal), /Cannot remove hold/);
    assert.equal((await connect()).held, true);
    chrome.storage.local.remove = remove;
    await assert.rejects(clearHold({ ...active, call: async () => {
      data['hold:owner'] = 'another panel';
      return response;
    } }, signal), /on hold/);
    assert.equal(data['hold:owner'], 'another panel');
    await clearHold(active, signal);
    assert.equal((await connect()).held, false);
  }
});

test('holds block automatic and reviewed runs, drafts and profile changes, but allow previews and comparisons', async t => {
  const data = fixture(t);
  data['hold:owner'] = true;
  const signal = new AbortController().signal;
  const calls = [];
  const counts = { followers: 0, following: 0 };
  const call = async command => {
    calls.push(command);
    if (command === 'account') return { owner: account.owner, cleanup: true, counts, liveReady: true };
    if (command === 'next') return { post };
    assert.fail(`Unexpected ${command} during a hold`);
  };
  const feed = { ...account, call };
  const profile = { ...feed, cleanup: true, counts: { followers: 1, following: 1 } };
  const queue = [{ post, decision, actions: ['like'] }];
  for (const settings of [options, { ...options, queue }]) {
    await assert.rejects(run(feed, settings, signal, () => noop, noop), /on hold/);
  }
  await assert.rejects(controls(feed, options, signal, noop, () => false).step('draft', target), /on hold/);
  for (const action of ['follow', 'unfollow']) {
    await assert.rejects(cleanup(profile, defaults, signal, noop, () => false, { action, names: ['creator'] }), /on hold/);
  }
  assert.deepEqual(calls, []);
  await run(feed, { ...options, live: false }, signal, () => noop, noop);
  await cleanup(profile, defaults, signal, noop, () => false);
  assert.deepEqual(calls, ['next', 'account', 'account']);
  assert.deepEqual(data, { 'hold:owner': true });
});

test('a hold arriving during reservation prevents a click; after opening a prompt it preserves the attempt', async t => {
  const data = fixture(t);
  const signal = new AbortController().signal;
  const calls = [];
  const call = async command => {
    calls.push(command);
    if (command === 'click') return { clicked: true };
    if (command === 'prompt') {
      data['hold:owner'] = true;
      return { ready: true };
    }
    assert.fail(`Unexpected ${command}`);
  };
  const session = () => controls({ ...account, call }, options, signal, noop, () => false);
  const save = chrome.storage.local.set;
  chrome.storage.local.set = fields => save({ ...fields, 'hold:owner': true });
  await assert.rejects(session().send({ ...entry }, target, []), /on hold/);
  assert.deepEqual(calls, []);
  assert.deepEqual(data, { 'hold:owner': true });
  delete data['hold:owner'];
  chrome.storage.local.set = save;
  const pending = { key: 'owner:unfollow:creator', action: 'unfollow', time: 1, author: 'creator' };
  await assert.rejects(session().send(pending, { action: 'unfollow', author: 'creator' }, []), /on hold/);
  assert.deepEqual(calls, ['click', 'prompt']);
  assert.deepEqual(data[pending.key], pending);
});

test('a warning on verification keeps the single uncertain attempt and prevents any second action', async t => {
  const data = fixture(t);
  t.mock.method(globalThis, 'setTimeout', callback => queueMicrotask(callback));
  chrome.tabs.query = async () => [{ id: 7, active: true, url: 'https://www.instagram.com/' }];
  const calls = [];
  chrome.scripting = { executeScript: async ({ args }) => {
    const command = args[0]?.command;
    if (command) calls.push(command);
    const result = {
      account: { owner: 'owner', viewer: { username: 'owner' }, liveReady: true },
      next: { post: { ...post, save: true } },
      click: { clicked: true },
      verify: { error: 'Resolve the warning', restrictedOwner: 'owner', noClick: true },
    }[command];
    return [{ documentId: 'live', result }];
  } };
  const active = await connect();
  await assert.rejects(run(active, { ...options, save: true }, new AbortController().signal, () => noop, noop),
    /Resolve the warning/);
  assert.deepEqual(calls, ['account', 'next', 'click', 'verify']);
  assert.equal(active.held, true);
  assert.equal(typeof data['hold:owner'], 'string');
  assert.equal(data[entry.key].action, 'like');
  assert.ok(!data[entry.key].confirmed);
  assert.equal(data['owner:save:one'], undefined);
});

test('a full shared allowance avoids scrolling live, requesting AI, preparing drafts and opening cleanup lists', async t => {
  const data = fixture(t);
  const signal = new AbortController().signal;
  const call = () => assert.fail('Reached the page with no remaining live actions');
  const settings = { ...options, provider: 'codex', comment: true, totalCap: 1 };
  const queue = [{ post, decision, actions: ['comment'] }];
  data['owner:unfollow:peter'] = { time: Date.now() - 60000 };
  for (const live of [settings, { ...settings, queue }, { ...settings, totalCap: 0 }]) {
    assert.match(await run({ ...account, call }, live, signal, () => noop, noop), /24-hour action limit.*0 AI requests/);
  }
  const profile = { ...account, call, cleanup: true, counts: { following: 1, followers: 1 } };
  for (const action of ['follow', 'unfollow']) {
    const result = await cleanup(profile, settings, signal, noop, () => false, { action, names: ['creator'] });
    assert.match(result, /0 completed.*24-hour action limit/);
  }
  assert.deepEqual(Object.keys(data), ['owner:unfollow:peter']);
});

test('previews allocate the last slot once per post and live reviews cannot overrun it', async t => {
  const data = fixture(t);
  t.mock.method(globalThis, 'setTimeout', callback => queueMicrotask(callback));
  const signal = new AbortController().signal;
  const settings = { ...options, totalCap: 2, limit: 3, save: true };
  data['owner:follow:earlier'] = { time: Date.now() - 60000 };
  data['someone:save:one'] = Date.now();
  const item = { ...post, save: true, comment: true };
  const updates = [];
  const calls = [];
  const call = async (command, args) => {
    if (command === 'next') return { post: { ...item, id: String(args.seen.length) } };
    calls.push(command);
    if (command === 'locate') return { post: item };
    if (command === 'click') return { clicked: true };
    if (command === 'verify') return { confirmed: true };
    assert.fail(`Unexpected ${command}`);
  };
  const report = (_, __, ___, suggestions) => (outcome, reason) => updates.push({ suggestions, outcome, reason });
  await run({ ...account, call }, { ...settings, live: false }, signal, report, noop);
  assert.deepEqual(updates[0].suggestions, ['like']);
  assert.match(updates[0].outcome, /24-hour action limit/);
  assert.deepEqual(updates.slice(1).map(row => row.reason), ['24-hour action limit', '24-hour action limit']);
  assert.equal(Object.keys(data).length, 2);
  const queue = [{ post: item, decision: { ...decision, comment: 'Great lighting!' }, actions: ['like', 'save', 'comment'] }];
  await run({ ...account, call }, { ...settings, queue, provider: 'codex', comment: true }, signal, report, noop);
  assert.deepEqual(calls, ['locate', 'click', 'verify', 'verify', 'verify', 'verify']);
  assert.equal(data[entry.key].confirmed, true);
  assert.equal(Object.keys(data).length, 3);
});

test('a replaced tab cancels delayed account checks and the next connection pins its own document', async t => {
  fixture(t);
  const stop = new AbortController();
  const viewer = { id: null, username: null, hasCookie: false };
  const verified = { id: '123', username: 'owner', hasCookie: true };
  chrome.tabs.query = async () => [{ id: 7, active: true, url: 'https://www.instagram.com/' }];
  let documentId = 'opening';
  let reads = 0;
  chrome.scripting = {
    executeScript: async ({ target, args }) => {
      if (!args.length) return [{ documentId }];
      assert.deepEqual(target.documentIds, [documentId]);
      if (documentId === 'opening') {
        queueMicrotask(() => stop.abort());
        return [{ documentId, result: { error: 'Loading', waitingForProfile: true } }];
      }
      if (args[0].command === 'account') {
        const result = { owner: 'owner', viewer: reads++ ? verified : viewer };
        return [{ documentId, result }];
      }
      assert.deepEqual(args[0].viewer, verified);
      return [{ documentId: 'replacement', result: { post } }];
    },
  };
  await assert.rejects(connect(stop.signal), { name: 'AbortError' });
  documentId = 'feed';
  const active = await connect();
  await active.call('account');
  await assert.rejects(active.call('next', { owner: 'owner', seen: [] }), /Page unavailable or changed/);
});

test('discovery continues through a slow batch, tracks seen post IDs and honors the selected limit', async t => {
  fixture(t);
  t.mock.method(globalThis, 'setTimeout', callback => queueMicrotask(callback));
  const found = [];
  let probes = 0;
  const call = async (command, { seen }) => {
    assert.equal(command, 'next');
    assert.deepEqual(seen, found);
    if (seen.length === 3 && ++probes <= 15) return { waiting: true, moved: probes <= 7 };
    return { post: { ...post, id: String(seen.length + 1) } };
  };
  const result = await run({ ...account, call }, { ...options, live: false, limit: 10 },
    new AbortController().signal, item => { found.push(item.id); return noop; }, noop);
  assert.equal(probes, 16);
  assert.equal(new Set(found).size, 10);
  assert.match(result, /Post limit reached.*Checked 10 posts/);
});

test('discovery stops on a stalled or endlessly unreadable feed, and Stop interrupts the wait', async t => {
  fixture(t);
  t.mock.method(globalThis, 'setTimeout', callback => queueMicrotask(callback));
  for (const moved of [false, true]) {
    let probes = 0;
    const call = async () => {
      if (++probes === 1) return { post };
      assert.ok(probes <= 50);
      return { waiting: true, moved };
    };
    const result = await run({ ...account, call }, { ...options, live: false, limit: 3 },
      new AbortController().signal, () => noop, noop);
    assert.match(result, /No new readable posts loaded.*Checked 1 post/);
  }
  const stop = new AbortController();
  const call = async () => ({ waiting: true, moved: false });
  await assert.rejects(run({ ...account, call }, { ...options, live: false }, stop.signal, () => noop,
    text => { if (text.startsWith('Waiting')) stop.abort(); }), { name: 'AbortError' });
});

test('reviewed posts get one scroll, bounded rechecks, and fresh filters without AI', async t => {
  const data = fixture(t);
  t.mock.method(globalThis, 'setTimeout', callback => queueMicrotask(callback));
  const queue = [{ post, decision, actions: ['like'] }];
  for (const outcome of ['missing', 'changed', 'over limit', 'found']) {
    let reads = 0;
    let clicked = 0;
    const call = async (command, args) => {
      if (command === 'locate') {
        assert.equal(args.checking, reads > 0);
        assert.ok(++reads <= 11);
        if (reads <= 2 || outcome === 'missing') return { waiting: true, moved: reads === 1 };
        if (outcome === 'changed') return { stale: true };
        return { post: { ...post, likes: outcome === 'over limit' ? 100 : 99 } };
      }
      if (command === 'click') {
        assert.equal(args.post.likes, 99);
        clicked++;
        return { clicked: true };
      }
      assert.equal(command, 'verify');
      return { confirmed: true };
    };
    const result = await run({ ...account, call }, { ...options, provider: 'codex', skipLikes: 100, queue },
      new AbortController().signal, () => noop, noop);
    assert.match(result, /0 AI requests/);
    assert.equal(reads, outcome === 'missing' ? 11 : 3);
    assert.equal(clicked, outcome === 'found' ? 1 : 0);
    assert.equal(Object.keys(data).length, clicked);
  }
});

test('stop, pause and review expiry interrupt recovery before any new page request', async t => {
  const data = fixture(t);
  let time = Date.now();
  t.mock.method(Date, 'now', () => time);
  t.mock.method(globalThis, 'setTimeout', callback => queueMicrotask(callback));
  for (const mode of ['stop', 'pause', 'expire']) {
    const controller = new AbortController();
    let reads = 0;
    const call = async command => {
      assert.equal(command, 'locate');
      assert.equal(++reads, 1);
      if (mode === 'stop') controller.abort();
      if (mode === 'expire') time += 1000;
      return { waiting: true, moved: true };
    };
    const queue = [{ post, decision, actions: ['like'] }];
    const status = text => { if (text.startsWith('Paused')) controller.abort(); };
    await assert.rejects(run({ ...account, call }, { ...options, expires: time + 500, queue }, controller.signal,
      () => noop, status, () => mode === 'pause' && reads > 0), mode === 'expire' ? /Review expired/ : { name: 'AbortError' });
    assert.equal(reads, 1);
    assert.deepEqual(data, {});
  }
});

test('pause during the final tab lookup holds the click and stop releases a non-send', async t => {
  const data = fixture(t);
  const stop = new AbortController();
  let paused = false;
  const calls = [];
  chrome.tabs.query = async () => {
    paused = true;
    return [{ id: account.tabId, active: true }];
  };
  const { send } = controls({ ...account, call: command => calls.push(command) }, options, stop.signal,
    text => { if (text.startsWith('Paused')) queueMicrotask(() => stop.abort()); }, () => paused);
  await assert.rejects(send({ ...entry }, target, []), { name: 'AbortError' });
  assert.deepEqual(calls, []);
  assert.deepEqual(data, {});
});

test('a pending navigation blocks reconnection to the old page and releases an unsent click', async t => {
  const data = fixture(t);
  const url = 'https://www.instagram.com/';
  chrome.tabs.query = async () => [{ id: account.tabId, active: true, url, pendingUrl: url }];
  await assert.rejects(connect(), /finish loading/);
  const call = () => assert.fail('Clicked on the old page');
  const { send } = controls({ ...account, call }, options, new AbortController().signal, noop, () => false);
  await assert.rejects(send({ ...entry }, target, []), /loading a new page/);
  assert.deepEqual(data, {});
});

test('review expiry during reservation or tab lookup prevents the click', async t => {
  const data = fixture(t);
  const now = t.mock.method(Date, 'now', () => 1000);
  const calls = [];
  chrome.tabs.query = async () => {
    now.mock.mockImplementation(() => 1200);
    return [{ id: account.tabId, active: true }];
  };
  const { send } = controls({ ...account, call: command => calls.push(command) }, { ...options, expires: 1100 },
    new AbortController().signal, noop, () => false);
  await assert.rejects(send({ ...entry }, target, []), /Review expired/);
  assert.deepEqual(calls, []);
  assert.deepEqual(data, {});
});

test('stop after a click or an unverified unfollow prompt retains the reservation', async t => {
  const data = fixture(t);
  for (const action of ['like', 'unfollow']) {
    const stop = new AbortController();
    const key = action === 'like' ? entry.key : 'owner:unfollow:creator';
    const call = async command => {
      if (command === 'click') {
        assert.ok(data[key]);
        if (action === 'like') stop.abort();
        return { clicked: true };
      }
      assert.equal(command, 'prompt');
      throw Object.assign(new Error('Unverified prompt'), { noClick: true });
    };
    const { send } = controls({ ...account, call }, options, stop.signal, noop, () => false);
    await assert.rejects(send({ ...entry, key, action }, { ...target, action }, []),
      action === 'like' ? { name: 'AbortError' } : /Unverified prompt/);
    assert.ok(data[key] && !data[key].confirmed);
  }
});

test('unfollow waits read-only for a prompt and never retries a dispatch', async t => {
  const data = fixture(t);
  t.mock.method(globalThis, 'setTimeout', callback => queueMicrotask(callback));
  for (const mode of ['ready', 'timeout', 'stop', 'stale']) {
    const stop = new AbortController();
    const calls = [];
    const key = `owner:unfollow:${mode}`;
    let probes = 0;
    const call = async command => {
      calls.push(command);
      if (command === 'click' || command === 'confirm') return { clicked: true };
      if (command === 'verify') return { confirmed: true };
      assert.equal(command, 'prompt');
      probes++;
      if (mode === 'stop') stop.abort();
      if (mode === 'stale' && probes === 2) throw new Error('The comparison is too old.');
      return { ready: mode === 'ready' && probes === 4 };
    };
    const { send } = controls({ ...account, call }, options, stop.signal, noop, () => false);
    const result = send({ ...entry, key, action: 'unfollow' },
      { action: 'unfollow', author: mode, kind: 'following', followers: 1, following: 1, expires: Date.now() + 30000 }, []);
    if (mode === 'ready') await result;
    else await assert.rejects(result, mode === 'stop' ? { name: 'AbortError' } :
      mode === 'stale' ? /comparison is too old/ : /prompt did not appear/);
    assert.equal(calls.filter(command => command === 'click').length, 1);
    assert.equal(calls.filter(command => command === 'confirm').length, mode === 'ready' ? 1 : 0);
    assert.ok(data[key]);
    assert.equal(!!data[key].confirmed, mode === 'ready');
  }
});

test('list close waits for the owner route without repeating close', async t => {
  fixture(t);
  t.mock.method(globalThis, 'setTimeout', callback => queueMicrotask(callback));
  const counts = { followers: 1, following: 0 };
  for (const mode of ['ready', 'timeout', 'stop']) {
    const stop = new AbortController();
    const calls = [];
    let probes = 0;
    const call = async command => {
      calls.push(command);
      if (command === 'account') return { owner: 'owner', cleanup: true, counts };
      if (command === 'open') return { count: 1 };
      if (command === 'read') return { names: ['fan'], counts };
      if (command === 'close') return { closed: true };
      assert.equal(command, 'closed');
      if (mode === 'stop') stop.abort();
      return { closed: mode === 'ready' && ++probes === 4 };
    };
    const result = cleanup({ ...account, call, cleanup: true }, defaults, stop.signal, noop, () => false);
    if (mode === 'ready') assert.equal((await result).follow.length, 1);
    else await assert.rejects(result, mode === 'stop' ? { name: 'AbortError' } : /list did not close/);
    assert.equal(calls.filter(command => command === 'close').length, 1);
  }
});

test('failure writing the reservation prevents dispatch; stale reviews never call a model', async t => {
  fixture(t);
  const calls = [];
  const call = async command => {
    calls.push(command);
    return { stale: true };
  };
  const signal = new AbortController().signal;
  const { send } = controls({ ...account, call }, options, signal, noop, () => false);
  chrome.storage.local.set = async () => { throw Error('Storage full'); };
  await assert.rejects(send({ ...entry }, target, []), /Storage full/);
  const reports = [];
  await run({ ...account, call }, { ...options, provider: 'codex', queue: [{ post, decision, actions: ['like'] }] },
    signal, (_, reason) => { reports.push(reason); return noop; }, noop);
  assert.deepEqual(calls, ['locate']);
  assert.match(reports[0], /changed/);
});

test('review deadline is forwarded to the isolated page for a final check', async t => {
  const data = fixture(t);
  const expires = Date.now() + 5000;
  const call = async (command, args) => {
    if (command === 'locate') return { post };
    assert.equal(command, 'click');
    assert.equal(args.expires, expires);
    throw Object.assign(new Error('Review expired in page'), { noClick: true });
  };
  await assert.rejects(run({ ...account, call }, { ...options, expires, queue: [{ post, decision, actions: ['like'] }] },
    new AbortController().signal, () => noop, noop), /Review expired in page/);
  assert.deepEqual(data, {});
});

test('pausing during model setup or permission checks prevents a later request', async t => {
  fixture(t);
  t.after(() => { delete globalThis.LanguageModel; });
  for (const provider of ['browser', 'codex']) {
    let paused = false;
    const stop = new AbortController();
    chrome.permissions = { contains: async () => { paused = true; return true; } };
    chrome.runtime = { sendNativeMessage: () => assert.fail('Sent to the desktop helper while paused') };
    globalThis.LanguageModel = {
      availability: async () => 'available',
      create: async () => {
        paused = true;
        return { prompt: () => assert.fail('Prompted while paused'), destroy: noop };
      },
    };
    const status = text => { if (text.startsWith('Paused')) queueMicrotask(() => stop.abort()); };
    await assert.rejects(run({ ...account, call: async () => ({ post }) }, { ...options, provider, live: false },
      stop.signal, () => noop, status, () => paused), { name: 'AbortError' });
  }
});

test('pause during desktop recovery defers the request and its budget until resume', async t => {
  fixture(t);
  chrome.permissions = { contains: async () => true };
  chrome.runtime = {};
  const sendNativeMessage = t.mock.fn(async () => ({ provider: 'codex', decision }));
  const remove = t.mock.fn();
  const opening = Promise.withResolvers();
  globalThis.document = {
    createElement: () => ({ contentWindow: { chrome: { runtime: { sendNativeMessage } } }, remove }),
    body: { appendChild: opening.resolve },
  };
  t.after(() => { delete globalThis.document; });
  let paused = false;
  const messages = [];
  const status = text => {
    if (text.startsWith('Paused')) {
      assert.equal(sendNativeMessage.mock.callCount(), 0);
      assert.deepEqual(messages, []);
      paused = false;
    }
    if (text.includes('AI request')) messages.push(text);
  };
  const pending = run({ ...account, call: async () => ({ post }) }, { ...options, provider: 'codex', live: false, aiLimit: 1 },
    new AbortController().signal, () => noop, status, () => paused);
  const frame = await opening.promise;
  paused = true;
  frame.onload();
  assert.match(await pending, /1 AI request/);
  assert.equal(paused, false);
  assert.deepEqual(messages, ['Checking @creator · AI request 1 of 1']);
  assert.equal(sendNativeMessage.mock.callCount(), 1);
  assert.equal(remove.mock.callCount(), 1);
});

test('a later discard waits for pending edits and malformed or repeated review items never restore', async t => {
  fixture(t);
  const actions = [];
  const gate = Promise.withResolvers();
  const item = { post, decision, suggestions: ['like'], checked: ['like'], draft: '' };
  const expires = Date.now() + 10000;
  let items = [item];
  chrome.storage.session = {
    set: async () => { await gate.promise; actions.push('save'); },
    remove: async () => { actions.push('delete'); },
    get: async () => ({ 'review:7:owner': { expires, items } }),
  };
  const save = saveReview(account, expires, items);
  const clear = discardReview(account);
  gate.resolve();
  await Promise.all([save, clear]);
  assert.deepEqual(actions, ['save', 'delete']);
  for (const invalid of [[item, item], [{ ...item, checked: ['comment'] }], [{ ...item, decision: null }]]) {
    items = invalid;
    assert.equal(await restoreReview(account), null);
  }
  chrome.storage.session.get = async () => ({ 'review:7:owner': { expires: Date.now() + lifetime * 2, items: [item] } });
  assert.equal(await restoreReview(account), null);
});

test('Compare waits for missing controls and verifies both totals again after closing the lists', async t => {
  fixture(t);
  t.mock.method(globalThis, 'setTimeout', callback => queueMicrotask(callback));
  const counts = { followers: 1, following: 0 };
  for (const changed of [false, true]) {
    let checks = 0;
    const call = async (command, args) => {
      if (command === 'account') {
        checks++;
        const totals = checks === 1 ? null : changed && checks === 3 ? { ...counts, following: 1 } : counts;
        return { owner: account.owner, cleanup: true, counts: totals, liveReady: checks < 3 };
      }
      assert.equal(args.kind, 'followers');
      if (command === 'open') return { count: 1 };
      if (command === 'read') return { names: ['fan'], counts };
      if (command === 'close') return { closed: true };
      if (command === 'closed') return { closed: true };
      assert.fail(`Unexpected ${command}`);
    };
    const profile = { ...account, call, counts: null, cleanup: true };
    const result = cleanup(profile, defaults, new AbortController().signal, noop, () => false);
    if (changed) await assert.rejects(result, /totals changed/);
    else {
      assert.deepEqual((await result).follow.map(row => row.author), ['fan']);
      assert.equal(profile.liveReady, false);
    }
    assert.equal(checks, 3);
  }
});

test('a failed comparison names the missing evidence and can be stopped while waiting', async t => {
  fixture(t);
  t.mock.method(globalThis, 'setTimeout', callback => queueMicrotask(callback));
  for (const cancel of [false, true]) {
    const stop = new AbortController();
    let probes = 0;
    const call = async command => {
      assert.equal(command, 'account');
      if (++probes === 2 && cancel) stop.abort();
      return { owner: account.owner, cleanup: true, counts: null, unavailable: 'Cannot verify the exact following total.' };
    };
    await assert.rejects(cleanup({ ...account, call, cleanup: true }, defaults, stop.signal, noop, () => false),
      cancel ? { name: 'AbortError' } : /exact following total/);
    assert.equal(probes, cancel ? 2 : 9);
  }
});

test('comparison follows a long scroll but never combines incomplete snapshots to infer absence', async t => {
  fixture(t);
  t.mock.method(globalThis, 'setTimeout', callback => queueMicrotask(callback));
  const counts = { followers: 2, following: 0 };
  for (const complete of [true, false]) {
    let reads = 0;
    const call = async command => {
      if (command === 'account') return { owner: 'owner', cleanup: true, counts };
      if (command === 'open') return { count: 2 };
      if (command === 'read') {
        if (++reads <= 15) return { moved: true, names: ['one'], counts };
        return { moved: false, names: complete ? ['one', 'two'] : ['two'], counts };
      }
      if (command === 'close' && complete) return { closed: true };
      if (command === 'closed' && complete) return { closed: true };
      assert.fail(`Unexpected ${command}`);
    };
    const result = cleanup({ ...account, call, cleanup: true }, defaults, new AbortController().signal, noop, () => false);
    if (complete) assert.equal((await result).follow.length, 2);
    else await assert.rejects(result, /Incomplete followers/);
    assert.ok(reads > 15 && reads < 30);
  }
});

test('a cleanup scan that finds duplicate rows cannot perform a relationship action', async t => {
  fixture(t);
  const calls = [];
  const counts = { followers: 2, following: 2 };
  const call = async command => {
    calls.push(command);
    if (command === 'open') return { count: 2 };
    if (command === 'read') return { names: ['same', 'same'], counts };
    assert.fail(`Unexpected ${command}`);
  };
  await assert.rejects(cleanup({ ...account, call, counts, cleanup: true }, defaults,
    new AbortController().signal, noop, () => false, { action: 'unfollow', names: ['creator'] }), /Incomplete/);
  assert.deepEqual(calls, ['open', 'read']);
});

test('waiting to close a checked list cannot extend proof of absence for either relationship action', async t => {
  const data = fixture(t);
  const counts = { followers: 1, following: 1 };
  let time = Date.now();
  t.mock.method(Date, 'now', () => time);
  t.mock.method(globalThis, 'setTimeout', callback => queueMicrotask(callback));
  for (const action of ['follow', 'unfollow']) {
    const absentFrom = action === 'follow' ? 'following' : 'followers';
    const call = async (command, { kind }) => {
      if (command === 'open') return { count: 1 };
      if (command === 'read') return { counts, names: [kind === absentFrom ? 'other' : 'creator'] };
      if (command === 'close') {
        if (kind === absentFrom) time += 30000;
        return { closed: true };
      }
      if (command === 'closed') return { closed: true };
      assert.fail(`Unexpected ${command} for ${action}`);
    };
    await assert.rejects(cleanup({ ...account, call, counts, cleanup: true }, defaults,
      new AbortController().signal, noop, () => false, { action, names: ['creator'] }), /comparison is too old/);
    assert.deepEqual(data, {});
  }
});
