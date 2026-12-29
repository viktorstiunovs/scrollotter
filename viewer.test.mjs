import assert from 'node:assert/strict';
import test from 'node:test';
import { installViewer } from './extension/viewer.js';

const id = '9876543210123456789';
const viewer = (username = 'Owner.Name', userId = id) =>
  ['PolarisViewer', [], { id: userId, data: { id: userId, username } }, 7365];
const shared = viewerId => ['XIGSharedData', [], { native: { config: { viewerId } } }];
const script = (...define) => JSON.stringify({ require: [['ScheduledServerJS', 'handle', null, [{ __bbox: { define } }]]] });

function fixture(t) {
  installViewer();
  t.after(() => { delete globalThis.scrollOtterViewer; delete globalThis.scrollOtterNavigation; delete globalThis.document; });
  return (scripts, cookie = '', expected) => {
    globalThis.document = { cookie, querySelectorAll: () => scripts.map(textContent => ({ textContent })) };
    return globalThis.scrollOtterViewer(expected);
  };
}

function refused(result) {
  assert.equal(result.identityError, true);
  assert.equal(result.noClick, true);
  assert.equal(result.username, undefined);
}

test('only signed-in viewer definitions contribute a handle; the numeric cookie alone cannot identify one', t => {
  const read = fixture(t);
  const unrelated = JSON.stringify({ user: { username: 'other', id }, suggestions: [viewer('other')] });
  assert.deepEqual(read([unrelated, script(shared(id))], `ds_user_id=${id}`), { id, username: null, hasCookie: true });
  const record = viewer();
  record[2].data.biography = 'not for the panel';
  const json = [unrelated, script(record, shared(id)), JSON.stringify({ define: [viewer('owner.name')] })];
  assert.deepEqual(read(json, `ignore=secret; ds_user_id=${id}; extra=private`),
    { id, username: 'owner.name', hasCookie: true });
  assert.deepEqual(read(json), { id, username: 'owner.name', hasCookie: false });
});

test('a named shared viewer needs a matching account ID and must agree with Polaris', t => {
  const read = fixture(t);
  const record = shared(id);
  record[2].native.config.viewer = { id, username: 'Owner.Name' };
  assert.equal(read([script(record)]).username, 'owner.name');
  assert.equal(read([script(record, viewer())]).username, 'owner.name');
  refused(read([script(record, viewer('other'))]));
  record[2].native.config.viewer.id = '42';
  refused(read([script(record)]));
});

test('ambiguous, malformed, signed-out and inconsistent viewer evidence rejects the entire page', t => {
  const read = fixture(t);
  for (const bad of [viewer(''), viewer('bad/name'), viewer('.'), viewer('a..b'), viewer('a'.repeat(31)),
    viewer('owner', '0'), viewer('owner', Number.MAX_SAFE_INTEGER + 1), ['PolarisViewer', [], { data: null, id: null }]]) {
    refused(read([script(bad)]));
  }
  const conflict = viewer();
  conflict[2].data.id = '42';
  refused(read([script(conflict)]));
  refused(read([script(viewer()), script(viewer('other'))]));
  refused(read([script(viewer(), shared('42'))]));
  refused(read(['{"define":[["PolarisViewer",']));
  for (const cookie of ['ds_user_id=42', 'ds_user_id=invalid', `ds_user_id=${id}; ds_user_id=42`]) {
    refused(read([script(viewer())], cookie));
  }
});

test('an active connection rejects lost or replaced viewer evidence even when the handle is unchanged', t => {
  const read = fixture(t);
  assert.deepEqual(read([], '', { hasCookie: false }), read([]));
  assert.deepEqual(read([], `ds_user_id=${id}`, { hasCookie: true, id }), read([], `ds_user_id=${id}`));
  const json = [script(viewer())];
  const cookie = `ds_user_id=${id}`;
  const expected = read(json, cookie);
  assert.deepEqual(read(json, cookie, expected), expected);
  refused(read([], cookie, expected));
  refused(read(json, '', expected));
  refused(read([script(viewer('changed'))], cookie, expected));
  refused(read([script(viewer('Owner.Name', '42'))], 'ds_user_id=42', expected));
  refused(read([], 'ds_user_id=42', read([], cookie)));
});
