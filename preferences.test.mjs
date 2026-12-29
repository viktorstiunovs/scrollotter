import assert from 'node:assert/strict';
import test from 'node:test';
import { defaults, exportSettings, importSettings, readSettings } from './extension/settings.js';

test('legacy settings gain safe defaults and ignore unrecognized live consent', () => {
  const settings = readSettings({ includeAuthors: ' @alice ', live: true });
  assert.equal(settings.includeAuthors, '@alice');
  assert.equal(settings.provider, 'rules');
  assert.equal(settings.like, true);
  assert.equal('live' in settings, false);
  assert.deepEqual(settings.weekdays, defaults.weekdays);
});

test('malformed preferences are rejected rather than silently coerced', () => {
  for (const value of [null, [], 'bad', { aiLimit: -1 }, { aiLimit: 31 }, { gap: '10' },
    { weekdays: [] }, { weekdays: [1, 1] }, { weekdays: [7] },
    { from: '24:00' }, { includeAuthors: 'https://instagram.com/alice' },
    { provider: 'unknown' }, { interests: 'a'.repeat(501) }]) {
    assert.throws(() => readSettings(value));
  }
});

test('versioned transfers contain only settings and never transfer provider or consent', () => {
  const text = exportSettings({ ...defaults, provider: 'codex', includeWords: 'film', live: true, token: 'secret' });
  const file = JSON.parse(text);
  assert.equal(file.format, 'scrollotter');
  assert.equal(file.version, 1);
  assert.equal(text.includes('secret'), false);
  assert.equal('provider' in file.settings, false);
  assert.equal('live' in file.settings, false);
  assert.equal(importSettings(text).provider, 'rules');
  assert.equal(importSettings(text).includeWords, 'film');
});

test('transfers reject malformed, oversized, partial and unrecognized data', () => {
  const file = JSON.parse(exportSettings(defaults));
  const invalid = [
    '{', 'x'.repeat(65537),
    JSON.stringify({ ...file, version: 2 }),
    JSON.stringify({ ...file, extra: true }),
    JSON.stringify({ ...file, settings: { ...file.settings, provider: 'codex' } }),
    JSON.stringify({ ...file, settings: { ...file.settings, aiLimit: 31 } }),
  ];
  const partial = structuredClone(file);
  delete partial.settings.like;
  invalid.push(JSON.stringify(partial));
  for (const text of invalid) assert.throws(() => importSettings(text));
});
