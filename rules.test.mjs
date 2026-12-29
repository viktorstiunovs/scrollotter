import assert from 'node:assert/strict';
import test from 'node:test';
import { attempts, blocked, csv, excluded, interval, remaining24h, usedToday, withinHours } from './extension/rules.js';
import { run } from './extension/session.js';
import { restoreReview, saveReview } from './extension/review.js';

const post = { author: 'alice', id: 'test', caption: 'Shooting #film', description: 'Studio light' };
const rules = { includeAuthors: '@Alice, bob', excludeAuthors: '', includeWords: 'dark, LIGHT', excludeWords: '', likeCap: 1, commentCap: 3, totalCap: 20 };

test('rolling allowance counts mixed and uncertain actions across midnight and its exact boundary', () => {
  const now = new Date(2026, 8, 24, 0, 1).getTime();
  const rows = [
    { action: 'like', time: now - 120000, confirmed: true },
    { action: 'save', time: now - 86400000 + 1, confirmed: false },
    { action: 'follow', time: now + 1000 },
    { action: 'unfollow', time: now - 86400000 },
    { action: 'comment', time: now - 86400001 },
  ];
  assert.equal(remaining24h(rows, 5, now), 2);
  assert.equal(remaining24h(rows, 2, now), 0);
  assert.equal(remaining24h([], 0, now), 0);
  assert.equal(usedToday(rows, 'like', new Date(now)), 0);
  assert.equal(blocked('me', 'save', post, '', { ...rules, saveCap: 10, totalCap: 0 }, []), '24-hour action limit');
});

test('exclusions take precedence over creator and phrase matches', () => {
  assert.equal(excluded(post, rules), '');
  assert.equal(excluded(post, { ...rules, excludeAuthors: 'Bob\nALICE' }), 'Excluded creator');
  assert.equal(excluded(post, { ...rules, excludeWords: '#film' }), 'Excluded phrase');
  assert.equal(excluded(post, { ...rules, includeAuthors: 'alice2' }), 'Outside creator list');
  assert.equal(excluded(post, { ...rules, days: 7 }), 'Old or undated post');
  assert.equal(excluded({ ...post, published: new Date().toISOString() }, { ...rules, days: 1 }), '');
});

test('local working hours wrap midnight and exclude the closing minute', () => {
  const night = { from: '22:30', until: '06:00' };
  const at = (hours, minutes) => new Date(2026, 8, 24, hours, minutes);
  assert.equal(withinHours(night, at(22, 30)), true);
  assert.equal(withinHours(night, at(0, 0)), true);
  assert.equal(withinHours(night, at(6, 0)), false);
  assert.equal(withinHours({ from: '12:00', until: '14:00' }, at(14, 0)), false);
  assert.equal(withinHours({ from: '00:00', until: '00:00' }, at(14, 0)), true);
});

test('legacy and uncertain attempts stay scoped to the owner, count once and reset at local midnight', () => {
  const now = new Date();
  const rows = attempts('me', {
    'other:like:test': now.getTime(),
    'me:like:another': now.getTime(),
    'me:comment:past': { time: +now, comment: 'Great   light trick!' },
    'settings:me': rules,
  });
  assert.equal(rows.length, 2);
  assert.equal(blocked('me', 'like', post, '', rules, rows), 'Daily like limit');
  assert.equal(blocked('me', 'comment', post, 'great light trick!', rules, rows), 'Repeated comment');
  assert.equal(blocked('me', 'like', { id: 'another' }, '', rules, rows), 'Previously attempted');
  now.setDate(now.getDate() + 1);
  now.setHours(0, 0, 0, 0);
  assert.equal(usedToday(rows, 'like', now), 0);
});

test('CSV escapes formula-like and quoted fields', () => {
  const output = csv([{ time: 0, action: 'comment', comment: '=SUM(1,2)"', author: '-bad' }]);
  assert.ok(output.includes(`"'-bad"`));
  assert.ok(output.endsWith(`"'=SUM(1,2)"""`));
});

test('like thresholds and creator cooldowns reject only the affected actions', () => {
  const options = { ...rules, skipLikes: 500, commentDays: 2 };
  assert.equal(excluded({ ...post, likes: 499 }, options), '');
  assert.match(excluded({ ...post, likes: 500 }, options), /threshold/);
  assert.match(excluded({ ...post, likes: null }, options), /unavailable/);
  const rows = attempts('me', {
    'me:comment:earlier': { author: 'alice', time: Date.now() - 86400000 },
    'other:comment:a': { author: 'bob', time: Date.now() },
  });
  assert.match(blocked('me', 'comment', post, 'Another question?', options, rows), /cooldown/);
  assert.equal(blocked('me', 'like', post, '', options, rows), '');
  assert.equal(blocked('me', 'comment', { ...post, author: 'bob' }, '', options, rows), '');
  assert.equal(blocked('me', 'comment', post, '', { ...options, commentDays: 1 }, rows), '');
});

test('optional wait range preserves the minimum and never exceeds the displayed maximum', (t) => {
  const random = t.mock.method(Math, 'random', () => 0);
  assert.equal(interval({ gap: 5, extra: 3 }), 5000);
  random.mock.mockImplementation(() => 0.999999);
  assert.equal(interval({ gap: 5, extra: 3 }), 8000);
  assert.equal(interval({ gap: 5 }), 5000);
});

test('rules-only and ineligible posts never send to a model; preview simulates comment cooldown', async (t) => {
  const requests = [];
  globalThis.chrome = {
    storage: { local: { get: async () => ({}) } },
    permissions: { contains: async () => true },
    runtime: { sendNativeMessage: async (_, data) => {
      requests.push(data.provider);
      return { provider: 'codex', decision: { reason: 'Lighting', like: true, follow: false, comment: 'How did you light that?' } };
    } },
  };
  t.after(() => { delete globalThis.chrome; });
  const account = { owner: 'me', call: async (_, { seen }) =>
    ({ post: { ...post, id: String(seen.length), like: true, comment: true } }) };
  const preview = async (options) => {
    const results = [];
    await run(account, { ...rules, limit: 2, aiLimit: 2, interests: '', ...options }, new AbortController().signal,
      (_, reason, __, suggestions) => (message) => results.push({ reason, suggestions, message }), () => {});
    return results;
  };
  const local = await preview({ provider: 'rules', like: true, comment: true });
  assert.deepEqual(local[0].suggestions, ['like']);
  assert.match(local[1].reason, /Daily like limit/);
  await preview({ provider: 'codex', like: true, likeCap: 0 });
  assert.deepEqual(requests, []);
  const cloud = await preview({ provider: 'codex', comment: true, commentDays: 5 });
  assert.match(cloud[1].reason, /cooldown/);
  assert.deepEqual(requests, ['codex']);
  await assert.rejects(preview({ provider: 'claude', like: true }), /Provider could not be verified/);
});

test('reservation is released only for a proven non-send', async (t) => {
  for (const outcome of ['cancel', 'noClick', 'unknown']) {
    const stop = new AbortController();
    const stored = {};
    let clicks = 0;
    globalThis.chrome = {
      tabs: { query: async () => [{ id: 1, active: true }] },
      storage: { session: { get: async () => ({}) }, local: {
        get: async () => stored,
        set: async (entries) => {
          Object.assign(stored, entries);
          if (outcome === 'cancel') stop.abort();
        },
        remove: async (key) => { delete stored[key]; },
      } },
    };
    t.after(() => { delete globalThis.chrome; });
    const account = { owner: 'me', tabId: 1, call: async (command) => {
      if (command === 'locate') return { post: { ...post, like: true } };
      assert.equal(command, 'click');
      clicks++;
      throw Object.assign(new Error('Dispatch failed'), { noClick: outcome === 'noClick' });
    } };
    const queue = [{ post, actions: ['like'], decision: { like: true, reason: 'Lighting', follow: false, comment: '' } }];
    await assert.rejects(run(account, { ...rules, live: true, like: true, gap: 2, queue }, stop.signal,
      () => () => {}, () => {}), outcome === 'cancel' ? { name: 'AbortError' } : /Dispatch failed/);
    assert.equal(clicks, outcome === 'cancel' ? 0 : 1);
    assert.equal(Boolean(stored['me:like:test']), outcome === 'unknown');
  }
});

test('draft recovery cannot cross owner or tab and rejects expired reviews', async (t) => {
  const data = {};
  globalThis.chrome = { storage: { session: {
    get: async () => ({ ...data }),
    set: async (values) => Object.assign(data, values),
    remove: async (keys) => keys.forEach((key) => delete data[key]),
  } } };
  t.after(() => { delete globalThis.chrome; });
  const account = { owner: 'me', tabId: 1 };
  const item = { post: { ...post, published: '', like: true, save: false, follow: false, comment: false },
    decision: { like: true, follow: false, comment: '', reason: 'Lighting' },
    suggestions: ['like'], checked: ['like'], draft: '' };
  await saveReview(account, Date.now() + 10000, [item]);
  assert.deepEqual((await restoreReview(account)).items, [item]);
  assert.equal(await restoreReview({ ...account, owner: 'other' }), null);
  assert.equal(await restoreReview({ ...account, tabId: 2 }), null);
  await saveReview(account, Date.now() - 1, [post]);
  assert.equal(await restoreReview(account), null);
  assert.deepEqual(data, {});
});
