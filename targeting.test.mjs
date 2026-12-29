import assert from 'node:assert/strict';
import test from 'node:test';
import { defaults } from './extension/settings.js';
import { excluded, withinHours } from './extension/rules.js';
import { run } from './extension/session.js';

test('overnight working windows belong to the starting weekday including Sunday wrap', () => {
  const options = { from: '22:00', until: '06:00', weekdays: [0] };
  assert.equal(withinHours(options, new Date(2026, 8, 27, 22)), true);
  assert.equal(withinHours(options, new Date(2026, 8, 28, 5, 59)), true);
  assert.equal(withinHours(options, new Date(2026, 8, 28, 6)), false);
  assert.equal(withinHours(options, new Date(2026, 8, 28, 22)), false);
});

test('whole-phrase matching respects unicode boundaries, literal punctuation and all terms', () => {
  const post = { author: 'alice', caption: 'Café and C++ light', description: '' };
  const rules = { ...defaults, wholeWords: true, matchAll: true, includeWords: 'café, c++' };
  assert.equal(excluded(post, rules), '');
  assert.equal(excluded({ ...post, caption: 'caféteria and C++ light' }, rules), 'Missing a required phrase');
  assert.equal(excluded(post, { ...rules, excludeWords: 'light' }), 'Excluded phrase');
  assert.equal(excluded(post, { ...rules, matchAll: false, includeWords: 'missing, light' }), '');
});

test('AI preflight skips ineligible posts and enforces a per-session request budget', async (t) => {
  let calls = 0;
  const reports = [];
  globalThis.chrome = {
    storage: { local: { get: async () => ({}) } },
    permissions: { contains: async () => true },
    runtime: { sendNativeMessage: async () => {
      calls++;
      return { provider: 'codex', decision: { like: true, follow: false, comment: '', reason: 'Match' } };
    } },
  };
  t.after(() => { delete globalThis.chrome; });
  const posts = [
    { id: 'a', author: 'alice', caption: 'film', description: '', like: false },
    { id: 'b', author: 'bob', caption: 'film', description: '', like: true },
    { id: 'c', author: 'carol', caption: 'film', description: '', like: true },
  ];
  const account = { owner: 'me', call: async (_, { seen }) => ({ post: posts[seen.length] }) };
  const result = await run(account, { ...defaults, provider: 'codex', limit: 3, aiLimit: 1 },
    new AbortController().signal, (post, reason) => message => reports.push({ id: post.id, reason, message }), () => {});
  assert.equal(calls, 1);
  assert.match(result, /1 AI request/);
  assert.equal(reports[0].reason, 'No eligible actions on this post');
  assert.equal(reports[2].reason, 'Session AI request limit reached');
});
