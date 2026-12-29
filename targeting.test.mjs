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
  const statuses = [];
  const result = await run(account, { ...defaults, provider: 'codex', limit: 3, aiLimit: 1 },
    new AbortController().signal, (post, reason) => (message, skipped) => reports.push({ id: post.id, reason, message, skipped }),
    message => statuses.push(message));
  assert.equal(calls, 1);
  assert.match(result, /1 AI request/);
  assert.equal(reports[0].reason, 'No eligible actions on this post');
  assert.equal(reports[2].reason, 'Session AI request limit reached');
  assert.deepEqual(reports.map(row => row.skipped), [reports[0].reason, undefined, reports[2].reason]);
  assert.deepEqual(statuses.filter(message => message.includes('AI request')), ['Checking @bob · AI request 1 of 1']);
});

test('skip counts use one fixed category per missed post and preserve the individual explanation', async t => {
  const reasons = [];
  let requests = 0;
  globalThis.chrome = {
    storage: { local: { get: async () => ({}) } },
    permissions: { contains: async () => true },
    runtime: { sendNativeMessage: async () => ({
      provider: 'codex', decision: { like: false, follow: false, comment: '', reason: `Specific explanation ${++requests}` },
    }) },
  };
  t.after(() => { delete globalThis.chrome; });
  const posts = ['giveaway', 'giveaway', '', 'art', 'light'];
  const account = { owner: 'me', call: async (_, { seen }) => ({
    post: { id: String(seen.length), author: 'creator', caption: posts[seen.length], description: '', like: true },
  }) };
  const result = await run(account, { ...defaults, provider: 'codex', limit: 5, excludeWords: 'giveaway' },
    new AbortController().signal, (_, reason) => (_, skipped) => reasons.push([reason, skipped]), () => {});
  assert.match(result, /Checked 5 posts.*2 AI requests/);
  assert.equal(requests, 2);
  assert.deepEqual(reasons, [
    ['Excluded phrase', 'Excluded phrase'], ['Excluded phrase', 'Excluded phrase'],
    ['No caption or image description.', 'No caption or image description'],
    ['Specific explanation 1', 'AI found no match'], ['Specific explanation 2', 'AI found no match'],
  ]);
});

test('AI progress counts only decisions, excluding denied access and model setup', async t => {
  const requests = [];
  const account = { owner: 'me', call: async () => ({ post: { id: 'one', author: 'creator', caption: 'Art', description: '', like: true } }) };
  globalThis.chrome = {
    storage: { local: { get: async () => ({}) } },
    permissions: { contains: async () => false },
  };
  globalThis.LanguageModel = {
    availability: async () => 'available',
    create: async () => {
      assert.deepEqual(requests, []);
      return {
        prompt: async () => {
          assert.deepEqual(requests, ['Checking @creator · AI request 1 of 1']);
          return JSON.stringify({ like: true, follow: false, comment: '', reason: 'Art' });
        },
        destroy() {},
      };
    },
  };
  t.after(() => { delete globalThis.chrome; delete globalThis.LanguageModel; });
  const preview = provider => run(account, { ...defaults, provider, limit: 1 }, new AbortController().signal,
    () => () => {}, message => { if (message.includes('AI request')) requests.push(message); });
  await assert.rejects(preview('codex'), /Allow desktop access/);
  assert.match(await preview('browser'), /1 AI request/);
  assert.equal(requests.length, 1);
});
