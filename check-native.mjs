// Opt-in macOS smoke check: invokes only the installed Apple host with synthetic text.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { isAbsolute, join } from 'node:path';
import { validDecision } from './extension/providers.js';

assert.equal(process.platform, 'darwin', 'The Apple native host requires macOS.');
const manifest = JSON.parse(await readFile(join(homedir(),
  'Library/Application Support/Google/Chrome/NativeMessagingHosts/net.socialsnoot.instagram.json'), 'utf8'));
assert.equal(manifest.name, 'net.socialsnoot.instagram');
assert.equal(manifest.type, 'stdio');
assert.deepEqual(manifest.allowed_origins, ['chrome-extension://ljdhomolocjlndcipmacggficdfcneeo/']);
assert.ok(isAbsolute(manifest.path));
const input = Buffer.from(JSON.stringify({
  provider: 'apple', interests: 'Practical filmmaking',
  caption: 'A desk lamp lights a miniature set.', description: 'A small studio.',
}));
const header = Buffer.alloc(4);
header.writeUInt32LE(input.length);
const child = spawn(manifest.path, manifest.allowed_origins, { stdio: ['pipe', 'pipe', 'inherit'] });
const chunks = [];
child.stdout.on('data', (chunk) => chunks.push(chunk));
child.stdin.end(Buffer.concat([header, input]));
const exit = await new Promise((resolve, reject) => {
  const timer = setTimeout(() => { child.kill(); reject(new Error('Native host timed out.')); }, 60000);
  child.on('error', (error) => { clearTimeout(timer); reject(error); });
  child.on('close', (code) => { clearTimeout(timer); resolve(code); });
});
assert.equal(exit, 0, 'Native host exited unsuccessfully.');
const output = Buffer.concat(chunks);
assert.ok(output.length >= 4, 'Native host returned no framed response.');
assert.equal(output.readUInt32LE(0), output.length - 4, 'Invalid native response frame.');
const reply = JSON.parse(output.subarray(4).toString());
assert.ok(!reply.error, reply.error);
assert.ok(validDecision(reply), 'Native reply did not meet the extension decision schema.');
console.log('Apple native host returned a valid decision.');
