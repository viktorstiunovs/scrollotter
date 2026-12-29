import assert from 'node:assert/strict';
import test from 'node:test';
import { defaults, exportSettings, importSettings, readSettings } from './extension/settings.js';

test('legacy settings gain safe defaults and ignore unrecognized live consent', () => {
  const settings = readSettings({ includeAuthors: ' @alice ', live: true });
  assert.equal(settings.includeAuthors, '@alice');
  assert.equal(settings.provider, 'rules');
  assert.equal(settings.like, true);
  assert.equal(settings.totalCap, 20);
  assert.equal('live' in settings, false);
  assert.deepEqual(settings.weekdays, defaults.weekdays);
  assert.equal(readSettings({ totalCap: 100 }).totalCap, 100);
});

test('malformed preferences are rejected rather than silently coerced', () => {
  for (const value of [null, [], 'bad', { aiLimit: -1 }, { aiLimit: 31 }, { gap: '10' },
    { weekdays: [] }, { weekdays: [1, 1] }, { weekdays: [7] },
    { from: '24:00' }, { includeAuthors: 'https://instagram.com/alice' },
    { provider: 'unknown' }, { interests: 'a'.repeat(501) },
    { totalCap: -1 }, { totalCap: 101 }, { totalCap: 1.5 }, { totalCap: '20' }]) {
    assert.throws(() => readSettings(value));
  }
});

test('versioned transfers contain only settings and never transfer provider or consent', () => {
  const text = exportSettings({ ...defaults, provider: 'codex', includeWords: 'film', live: true, token: 'secret' });
  const file = JSON.parse(text);
  assert.equal(file.format, 'scrollotter');
  assert.equal(file.version, 2);
  assert.equal(text.includes('secret'), false);
  assert.equal('provider' in file.settings, false);
  assert.equal('live' in file.settings, false);
  assert.equal(importSettings(text).provider, 'rules');
  assert.equal(importSettings(text).includeWords, 'film');
  assert.equal(importSettings(text).totalCap, 20);
});

test('complete legacy transfers acquire the default total and reject extra or missing fields', () => {
  const file = JSON.parse(exportSettings({ ...defaults, totalCap: 0 }));
  file.version = 1;
  delete file.settings.totalCap;
  assert.equal(importSettings(JSON.stringify(file)).totalCap, 20);
  assert.throws(() => importSettings(JSON.stringify({ ...file, settings: { ...file.settings, totalCap: 20 } })));
  delete file.settings.like;
  assert.throws(() => importSettings(JSON.stringify(file)));
  assert.equal(importSettings(exportSettings({ ...defaults, totalCap: 0 })).totalCap, 0);
});

test('transfers reject malformed, oversized, partial and unrecognized data', () => {
  const file = JSON.parse(exportSettings(defaults));
  const invalid = [
    '{', 'x'.repeat(65537),
    JSON.stringify({ ...file, version: 3 }),
    JSON.stringify({ ...file, extra: true }),
    JSON.stringify({ ...file, settings: { ...file.settings, provider: 'codex' } }),
    JSON.stringify({ ...file, settings: { ...file.settings, aiLimit: 31 } }),
    JSON.stringify({ ...file, settings: { ...file.settings, totalCap: 101 } }),
    JSON.stringify({ ...file, settings: { ...file.settings, hold: true, owner: 'me' } }),
  ];
  const partial = structuredClone(file);
  delete partial.settings.like;
  invalid.push(JSON.stringify(partial));
  const missingTotal = structuredClone(file);
  delete missingTotal.settings.totalCap;
  invalid.push(JSON.stringify(missingTotal));
  for (const text of invalid) assert.throws(() => importSettings(text));
});
