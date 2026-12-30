import { createHash, createPublicKey } from 'node:crypto';
import { lstat, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { zipSync } from 'fflate';

const extensionId = 'ljdhomolocjlndcipmacggficdfcneeo';

async function regularFile(root, path) {
  let current = root;
  for (const part of path.split('/')) {
    current = join(current, part);
    if ((await lstat(current)).isSymbolicLink()) throw Error(`Symlink not allowed: ${path}`);
  }
  if (!(await lstat(current)).isFile()) throw Error(`Not a file: ${path}`);
  return readFile(current);
}

async function sources(root, directory = 'src') {
  if ((await lstat(join(root, directory))).isSymbolicLink()) throw Error(`Symlink not allowed: ${directory}`);
  const files = [];
  for (const entry of await readdir(join(root, directory), { withFileTypes: true })) {
    const path = `${directory}/${entry.name}`;
    if (entry.isSymbolicLink()) continue;
    if (entry.isDirectory()) files.push(...await sources(root, path));
    else if (entry.isFile() && path.endsWith('.ts') && !path.endsWith('.d.ts')) {
      files.push(path.slice(4, -3) + '.js');
    }
  }
  return files;
}

export async function packageExtension(root = resolve(import.meta.dirname, '..')) {
  const pkg = JSON.parse(await regularFile(root, 'package.json'));
  const manifest = JSON.parse(await regularFile(root, 'extension/manifest.json'));
  if (!/^[a-z0-9][a-z0-9._-]*$/.test(pkg.name) ||
      !/^\d+(?:\.\d+){0,3}$/.test(manifest.version) || pkg.version !== manifest.version) {
    throw Error('Invalid package name or mismatched package and manifest versions');
  }
  let key;
  try {
    key = Buffer.from(manifest.key, 'base64');
    if (key.toString('base64') !== manifest.key) throw Error();
    createPublicKey({ key, format: 'der', type: 'spki' });
  } catch {
    throw Error('Invalid manifest key');
  }
  const id = [...createHash('sha256').update(key).digest().subarray(0, 16)]
    .map(byte => String.fromCharCode(97 + (byte >> 4), 97 + (byte & 15))).join('');
  if (id !== extensionId) throw Error('Wrong extension ID');
  if (manifest.manifest_version !== 3 || manifest.side_panel?.default_path !== 'panel.html' ||
      manifest.background?.service_worker !== 'worker.js' ||
      JSON.stringify(manifest.permissions) !== JSON.stringify(['sidePanel', 'scripting', 'storage']) ||
      JSON.stringify(manifest.optional_permissions) !== JSON.stringify(['nativeMessaging']) ||
      manifest.optional_host_permissions || manifest.content_scripts ||
      JSON.stringify(manifest.host_permissions) !== JSON.stringify(['https://www.instagram.com/*'])) {
    throw Error('Unexpected manifest runtime paths or host permissions');
  }
  const icons = Object.values(manifest.icons || {});
  if (icons.some(path => typeof path !== 'string' ||
      !/^icons\/(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_.-]+\.png$/.test(path))) {
    throw Error('Invalid manifest icon path');
  }
  const files = [...new Set(['manifest.json', 'panel.html', 'desktop.html', 'panel.css', ...icons, ...await sources(root)])].sort();
  if (!files.includes('worker.js') || !files.includes('panel.js')) throw Error('Missing runtime source');
  const entries = {};
  for (const file of files) entries[file] = [await regularFile(root, `extension/${file}`), { mtime: new Date(1980, 0, 1) }];
  const archive = zipSync(entries, { level: 9 });
  const output = join(root, 'dist', `${pkg.name}-${manifest.version}.zip`);
  await mkdir(dirname(output), { recursive: true });
  await writeFile(output, archive);
  console.log(`${output}: ${archive.length} bytes, SHA-256 ${createHash('sha256').update(archive).digest('hex')}`);
  return output;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  await packageExtension();
}
