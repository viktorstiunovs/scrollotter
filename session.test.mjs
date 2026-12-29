import assert from 'node:assert/strict';
import test from 'node:test';
import { cleanup } from './extension/cleanup.js';
import { discardReview, lifetime, restoreReview, saveReview } from './extension/review.js';
import { controls, run } from './extension/session.js';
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
  const local = {
    get: async () => ({ ...data }),
    set: async fields => Object.assign(data, structuredClone(fields)),
    remove: async key => { delete data[key]; },
  };
  globalThis.chrome = {
    storage: { local },
    tabs: { query: async () => [{ id: account.tabId, active: true }] },
  };
  t.after(() => { delete globalThis.chrome; });
  return data;
}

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
      assert.equal(command, 'confirm');
      throw Object.assign(new Error('Unverified prompt'), { noClick: true });
    };
    const { send } = controls({ ...account, call }, options, stop.signal, noop, () => false);
    await assert.rejects(send({ ...entry, key, action }, { ...target, action }, []),
      action === 'like' ? { name: 'AbortError' } : /Unverified prompt/);
    assert.ok(data[key] && !data[key].confirmed);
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
      assert.fail(`Unexpected ${command} for ${action}`);
    };
    await assert.rejects(cleanup({ ...account, call, counts, cleanup: true }, defaults,
      new AbortController().signal, noop, () => false, { action, names: ['creator'] }), /comparison is too old/);
    assert.deepEqual(data, {});
  }
});
