import { mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';

const root = join(import.meta.dirname, '..');
const svg = await readFile(join(root, 'artwork/otter.svg'), 'utf8');
await mkdir(join(root, 'extension/icons'), { recursive: true });
const browser = await chromium.launch({ channel: 'chromium' });
try {
  const page = await browser.newPage();
  await page.setContent(`<style>body{margin:0}svg{width:100%;height:100%}</style>${svg}`);
  for (const size of [16, 32, 48, 128]) {
    await page.setViewportSize({ width: size, height: size });
    await page.screenshot({ path: join(root, `extension/icons/${size}.png`), omitBackground: true });
  }
} finally {
  await browser.close();
}
