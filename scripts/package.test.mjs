import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { mkdtemp, mkdir, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { unzipSync } from 'fflate';
import { packageExtension } from './package.mjs';

const original = JSON.parse(await readFile(new URL('../extension/manifest.json', import.meta.url)));

async function fixture(t) {
  const root = await mkdtemp(join(tmpdir(), 'ig-package-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  for (const dir of ['src/nested', 'extension/icons', 'extension/nested']) {
    await mkdir(join(root, dir), { recursive: true });
  }
  const put = (path, data) => writeFile(join(root, path), data);
  const manifest = { ...original, version: '2.0.0', icons: { 16: 'icons/icon.png' } };
  await put('package.json', JSON.stringify({ name: 'scrollotter', version: '2.0.0' }));
  await put('extension/manifest.json', JSON.stringify(manifest));
  for (const path of ['src/panel.ts', 'src/worker.ts', 'src/nested/util.ts',
    'src/types.d.ts', 'extension/panel.html', 'extension/desktop.html', 'extension/panel.css',
    'extension/panel.js', 'extension/worker.js', 'extension/nested/util.js',
    'extension/icons/icon.png', 'extension/secret.js', 'extension/panel.js.map']) {
    await put(path, path);
  }
  return { root, put, manifest };
}

test('archive is deterministic and contains only runtime assets at root', async t => {
  const { root, put } = await fixture(t);
  const path = await packageExtension(root);
  const first = await readFile(path);
  await put('extension/secret.js', 'changed');
  assert.deepEqual(await readFile(await packageExtension(root)), first);
  assert.equal(path, join(root, 'dist/scrollotter-2.0.0.zip'));
  const files = unzipSync(first);
  assert.deepEqual(Object.keys(files), ['desktop.html', 'icons/icon.png', 'manifest.json', 'nested/util.js',
    'panel.css', 'panel.html', 'panel.js', 'worker.js']);
  assert.equal(JSON.parse(Buffer.from(files['manifest.json']).toString()).version, '2.0.0');
});

test('missing assets, wrong identity, version and permissions fail closed', async t => {
  const { root, put, manifest } = await fixture(t);
  await rm(join(root, 'extension/icons/icon.png'));
  await assert.rejects(packageExtension(root), /ENOENT/);
  await put('extension/icons/icon.png', 'png');
  await rm(join(root, 'extension/nested/util.js'));
  await assert.rejects(packageExtension(root), /ENOENT/);
  await put('extension/nested/util.js', 'compiled');
  const { publicKey } = generateKeyPairSync('rsa', { modulusLength: 1024 });
  await put('extension/manifest.json', JSON.stringify({ ...manifest, key: publicKey.export({ type: 'spki', format: 'der' }).toString('base64') }));
  await assert.rejects(packageExtension(root), /Wrong extension ID/);
  await put('extension/manifest.json', JSON.stringify({ ...manifest, key: 'invalid' }));
  await assert.rejects(packageExtension(root), /Invalid manifest key/);
  await put('extension/manifest.json', JSON.stringify({ ...manifest, version: '1.0.0' }));
  await assert.rejects(packageExtension(root), /version/);
  await put('extension/manifest.json', JSON.stringify({ ...manifest, host_permissions: ['<all_urls>'] }));
  await assert.rejects(packageExtension(root), /host permissions/);
  await put('extension/manifest.json', JSON.stringify({ ...manifest, permissions: [...manifest.permissions, 'nativeMessaging'] }));
  await assert.rejects(packageExtension(root), /permissions/);
  await put('extension/manifest.json', JSON.stringify({ ...manifest, icons: { 16: 'icons/../secret.png' } }));
  await assert.rejects(packageExtension(root), /icon path/);
});

test('never includes symlinks', async t => {
  const { root } = await fixture(t);
  await rm(join(root, 'extension/panel.js'));
  try {
    await symlink('worker.js', join(root, 'extension/panel.js'));
  } catch (error) {
    if (error.code === 'EPERM') return t.skip('Symlink creation unavailable');
    throw error;
  }
  await assert.rejects(packageExtension(root), /Symlink not allowed/);
});
