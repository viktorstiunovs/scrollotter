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
  t.after(() => {
    delete globalThis.scrollOtterViewer;
    delete globalThis.scrollOtterNavigation;
    delete globalThis.scrollOtterCount;
    delete globalThis.scrollOtterNotice;
    delete globalThis.document;
  });
  return (scripts, cookie = '', expected, refreshingOwner) => {
    globalThis.document = { cookie, querySelectorAll: () => scripts.map(textContent => ({ textContent })) };
    return globalThis.scrollOtterViewer(expected, refreshingOwner);
  };
}

test('only visible explicit notice text can attach a verified matching owner', t => {
  fixture(t);
  globalThis.NodeFilter = { SHOW_TEXT: 4 };
  t.after(() => { delete globalThis.NodeFilter; });
  const node = (text, { hidden = false, excluded = false, item = null, children = [] } = {}) => ({
    innerText: text, children,
    checkVisibility: () => !hidden,
    closest: selector => selector.startsWith('li,') ? item : excluded ? {} : null,
  });
  const check = (regions, expected = 'owner', ready = true) => {
    globalThis.document = {
      querySelectorAll: () => regions,
      createTreeWalker: region => {
        const parts = (region.children.length ? region.children : [region])
          .map(el => ({ parentElement: el, textContent: el.innerText }));
        return { nextNode: () => parts.shift() };
      },
    };
    return globalThis.scrollOtterNotice('owner', expected, ready);
  };
  for (const text of ['Action Blocked', 'We restrict certain activity to protect our community',
    'We limit how often you can do certain things', 'We suspect automated behavior on your account',
    'Confirm it’s you', 'Try again later\nWe restrict certain\nactivity to protect our community.',
    'We detected an unusual login attempt', 'Your account has been temporarily blocked.',
    'Your account has been restricted. Learn more', 'We’ve detected automated behavior on your account']) {
    const result = check([node(text)]);
    assert.equal(result.restrictedOwner, 'owner');
    assert.equal(result.noClick, true);
    assert.ok(!result.error.includes(text));
  }
  assert.equal(check([node('Action Blocked')], 'other').restrictedOwner, undefined);
  assert.equal(check([node('Action Blocked')], 'owner', false).restrictedOwner, undefined);
  assert.equal(globalThis.scrollOtterNotice('owner', undefined, true).restrictedOwner, 'owner');
  const linked = node('We restrict certain activity. Help', {
    children: [node('We restrict'), node('certain activity.'), node('Help', { excluded: true })],
  });
  assert.equal(check([linked]).restrictedOwner, 'owner');
  assert.equal(check([node('Action Blocked', { item: {} })]).restrictedOwner, 'owner');
  for (const region of [node('Action Blocked', { hidden: true }), node('Action Blocked', { excluded: true }),
    node('Action Blocked', { children: [node('Action Blocked', { item: {} })] }),
    node('Action Blocked', { children: [node('Action Blocked', { excluded: true })] }),
    node('Action Blocked', { children: [node('Action Blocked', { hidden: true })] }),
    node('Something went wrong'), node('action blocked fan account')]) {
    assert.equal(check([region]), null);
  }
});

test('feed and profile counts accept exact grouped integers and reject rounded or mixed labels', t => {
  fixture(t);
  const count = globalThis.scrollOtterCount;
  for (const text of ['1234567', '1,234,567', '1.234.567', '1 234 567', '1\u202f234\u202f567', '١٬٢٣٤٬٥٦٧', '۱٬۲۳۴٬۵۶۷']) {
    assert.equal(count(text), 1234567, text);
  }
  assert.equal(count('0'), 0);
  for (const text of ['', '1.1K', '1 23', '13 likes', '1.234,567', '1,5', '12 34', '-5', '9007199254740992']) {
    assert.equal(count(text), null, text);
  }
});

function refused(result) {
  assert.equal(result.identityError, true);
  assert.equal(result.noClick, true);
  assert.equal(result.username, undefined);
}

test('beforeunload invalidates queued page operations and sends one notice per document', t => {
  const events = new EventTarget();
  const sent = [];
  globalThis.addEventListener = events.addEventListener.bind(events);
  globalThis.chrome = { runtime: { sendMessage: async message => sent.push(message) } };
  t.after(() => { delete globalThis.addEventListener; delete globalThis.chrome; });
  const read = fixture(t);
  installViewer();
  const json = [script(viewer())];
  const current = read(json);
  events.dispatchEvent(new Event('beforeunload'));
  refused(read(json, '', current));
  assert.deepEqual(sent, ['scrollotter:leaving']);
});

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

test('only an account check can bind late sign-in details, and only to the same owner', t => {
  const read = fixture(t);
  const initial = read([]);
  const json = [script(viewer())];
  const cookie = `ds_user_id=${id}`;
  const owner = 'owner.name';
  refused(read(json, cookie, initial));
  refused(read(json, cookie, initial, 'another'));
  const bound = read(json, cookie, initial, owner);
  assert.deepEqual(bound, read(json, cookie));
  refused(read(json, '', bound, owner));
  refused(read([], cookie, bound, owner));
  refused(read([script(viewer(owner, '42'))], 'ds_user_id=42', bound, owner));
});
