import assert from 'node:assert/strict';
import test from 'node:test';
import { analyze, checkProvider, setupBrowser, validDecision } from './extension/providers.js';

const signal = () => new AbortController().signal;
const post = { caption: 'film', description: 'light' };
const decision = { like: true, follow: false, comment: '', reason: 'Relevant' };

test('browser readiness is observational; only explicit setup creates a session', async (t) => {
  let state = 'downloadable', creates = 0, destroyed = 0, progress;
  globalThis.LanguageModel = {
    availability: async () => state,
    create: async ({ monitor }) => {
      creates++;
      monitor({ addEventListener: (_, callback) => callback({ loaded: 0.42 }) });
      return { destroy: () => destroyed++ };
    },
  };
  t.after(() => { delete globalThis.LanguageModel; });
  assert.equal((await checkProvider('browser', signal())).setup, 'download');
  state = 'downloading';
  assert.equal((await checkProvider('browser', signal())).setup, 'download');
  state = 'available';
  assert.equal((await checkProvider('browser', signal())).ready, true);
  state = 'unavailable';
  assert.equal((await checkProvider('browser', signal())).ready, false);
  assert.equal(creates, 0);
  await setupBrowser(signal(), value => { progress = value; });
  assert.equal(progress, 'Downloading Chrome AI: 42%');
  assert.equal(creates, 1);
  assert.equal(destroyed, 1);
});

test('desktop provider requires consent before any native contact', async (t) => {
  let sent = 0, allowed = false;
  globalThis.chrome = {
    permissions: { contains: async () => allowed },
    runtime: { sendNativeMessage: async () => { sent++; return { ready: true }; } },
  };
  t.after(() => { delete globalThis.chrome; });
  assert.equal((await checkProvider('codex', signal())).setup, 'permission');
  await assert.rejects(analyze(post, '', signal(), 'codex'), /Allow desktop access/);
  assert.equal(sent, 0);
  allowed = true;
  assert.equal((await checkProvider('codex', signal())).ready, true);
  assert.equal(sent, 1);
});

test('browser decisions are isolated, bounded and validated without fallback', async (t) => {
  let input, destroys = 0, reply = JSON.stringify(decision), nativeCalls = 0;
  globalThis.chrome = { runtime: { sendNativeMessage: async () => { nativeCalls++; } } };
  globalThis.LanguageModel = {
    availability: async () => 'available',
    create: async () => ({
      prompt: async text => { input = JSON.parse(text); return reply; },
      destroy: () => destroys++,
    }),
  };
  t.after(() => { delete globalThis.LanguageModel; delete globalThis.chrome; });
  assert.deepEqual(await analyze({ caption: 'a'.repeat(1000), description: 'b'.repeat(500) },
    'c'.repeat(600), signal(), 'browser'), decision);
  assert.deepEqual([input.caption.length, input.description.length, input.interests.length], [900, 400, 500]);
  reply = '{"like":true}';
  await assert.rejects(analyze(post, '', signal(), 'browser'), /Invalid AI decision/);
  reply = 'not json';
  await assert.rejects(analyze(post, '', signal(), 'browser'), /unreadable JSON/);
  assert.equal(destroys, 3);
  assert.equal(nativeCalls, 0);
  assert.equal(validDecision({ ...decision, extra: true }), false);
  assert.equal(validDecision({ ...decision, reason: ' ' }), false);
});

test('cancellation destroys the session even when the pending prompt ignores its signal', async (t) => {
  let nativeCalls = 0, started, destroyed = 0;
  const ready = new Promise(resolve => { started = resolve; });
  globalThis.chrome = { runtime: { sendNativeMessage: async () => { nativeCalls++; } } };
  globalThis.LanguageModel = {
    availability: async () => 'available',
    create: async () => ({ prompt: () => { started(); return new Promise(() => {}); }, destroy: () => destroyed++ }),
  };
  t.after(() => { delete globalThis.LanguageModel; delete globalThis.chrome; });
  const controller = new AbortController();
  const pending = analyze(post, '', controller.signal, 'browser');
  await ready;
  controller.abort();
  await assert.rejects(pending, { name: 'AbortError' });
  assert.equal(destroyed, 1);
  assert.equal(nativeCalls, 0);
});

test('a timed-out provider cannot return a late decision', async t => {
  const timeout = new AbortController();
  t.mock.method(AbortSignal, 'timeout', () => timeout.signal);
  globalThis.chrome = {
    permissions: { contains: async () => true },
    runtime: { sendNativeMessage: async () => {
      timeout.abort();
      return { provider: 'codex', decision };
    } },
  };
  t.after(() => { delete globalThis.chrome; });
  await assert.rejects(analyze(post, '', signal(), 'codex'), /timed out/);
});

test('desktop provider identity and decision must match the selected provider', async (t) => {
  let response = { provider: 'claude', decision };
  globalThis.chrome = {
    permissions: { contains: async () => true },
    runtime: { sendNativeMessage: async () => response },
  };
  t.after(() => { delete globalThis.chrome; });
  await assert.rejects(analyze(post, '', signal(), 'codex'), /could not be verified/);
  response = { provider: 'codex', decision: { ...decision, like: 'yes' } };
  await assert.rejects(analyze(post, '', signal(), 'codex'), /Invalid AI decision/);
});

function staleRuntime(t, sendNativeMessage) {
  globalThis.chrome = { permissions: { contains: async () => true }, runtime: {} };
  const remove = t.mock.fn();
  globalThis.document = {
    createElement: () => ({ contentWindow: { chrome: { runtime: { sendNativeMessage } } }, remove }),
    body: { appendChild: frame => frame.onload() },
  };
  t.after(() => { delete globalThis.chrome; delete globalThis.document; });
  return remove.mock;
}

test('a stale panel sends one decision after loading and checking the new document', async t => {
  const calls = [];
  const removed = staleRuntime(t, async (host, input) => {
    calls.push([host, input]);
    return { provider: 'codex', decision };
  });
  document.body.appendChild = frame => {
    calls.push([frame.src, frame.hidden]);
    frame.onload();
  };
  assert.deepEqual(await analyze(post, 'lighting', signal(), 'codex', async stage => calls.push(stage)), decision);
  assert.deepEqual(calls, [['desktop.html', true], 'decision',
    ['net.socialsnoot.instagram', { provider: 'codex', interests: 'lighting', ...post }]]);
  assert.equal(removed.callCount(), 1);
});

test('a missing or blocked desktop document gives recovery steps before spending a request', async t => {
  const removed = staleRuntime(t);
  await assert.rejects(analyze(post, '', signal(), 'codex', assert.fail), /Close and reopen ScrollOtter/);
  document.body.appendChild = frame => frame.onerror();
  await assert.rejects(checkProvider('codex', signal()), /Close and reopen ScrollOtter/);
  assert.equal(removed.callCount(), 2);
});

test('cancellation and revocation during document load prevent any desktop request', async t => {
  const send = t.mock.fn();
  const removed = staleRuntime(t, send);
  const appended = Promise.withResolvers();
  document.body.appendChild = appended.resolve;
  const controller = new AbortController();
  const pending = checkProvider('codex', controller.signal);
  const frame = await appended.promise;
  controller.abort();
  await assert.rejects(pending, { name: 'AbortError' });
  assert.equal(removed.callCount(), 1);
  frame.onload();
  document.body.appendChild = frame => {
    chrome.permissions.contains = async () => false;
    frame.onload();
  };
  await assert.rejects(analyze(post, '', signal(), 'codex', assert.fail), /Allow desktop access/);
  assert.equal(send.mock.callCount(), 0);
  assert.equal(removed.callCount(), 2);
});

test('a timeout removes a stalled desktop document or pending native request without retrying', async t => {
  const send = t.mock.fn(() => new Promise(() => {}));
  const removed = staleRuntime(t, send);
  let deadline;
  t.mock.method(AbortSignal, 'timeout', () => (deadline = new AbortController()).signal);
  for (const load of [false, true]) {
    document.body.appendChild = frame => { if (load) frame.onload(); };
    const pending = checkProvider('codex', signal());
    await new Promise(resolve => setImmediate(resolve));
    deadline.abort();
    await assert.rejects(pending, /timed out/);
    assert.equal(send.mock.callCount(), Number(load));
  }
  assert.equal(removed.callCount(), 2);
});

test('synchronous native invocation errors remain actionable', async t => {
  globalThis.chrome = {
    permissions: { contains: async () => true },
    runtime: { sendNativeMessage: () => { throw new TypeError('internal'); } },
  };
  t.after(() => { delete globalThis.chrome; });
  await assert.rejects(checkProvider('codex', signal()), /Desktop AI unavailable/);
});
