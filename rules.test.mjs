import assert from 'node:assert/strict';
import test from 'node:test';
import { attempts, blocked, csv, excluded, usedToday, withinHours } from './extension/rules.js';
import { run } from './extension/session.js';
import { restoreReview, saveReview } from './extension/review.js';

const post = { author: 'alice', id: 'test', caption: 'Shooting #film', description: 'Studio light' };
const rules = { includeAuthors: '@Alice, bob', excludeAuthors: '', includeWords: 'dark, LIGHT', excludeWords: '', likeCap: 1, commentCap: 3 };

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

test('reservation is released only for a proven non-send', async (t) => {
  for (const outcome of ['cancel', 'noClick', 'unknown']) {
    const stop = new AbortController();
    const stored = {};
    let clicks = 0;
    globalThis.chrome = {
      tabs: { query: async () => [{ id: 1, active: true }] },
      storage: { local: {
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
  await saveReview(account, Date.now() + 10000, [post]);
  assert.deepEqual((await restoreReview(account)).items, [post]);
  assert.equal(await restoreReview({ ...account, owner: 'other' }), null);
  assert.equal(await restoreReview({ ...account, tabId: 2 }), null);
  await saveReview(account, Date.now() - 1, [post]);
  assert.equal(await restoreReview(account), null);
  assert.deepEqual(data, {});
});
