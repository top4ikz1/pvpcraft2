/** Renders docs/stage2/logo/options.html to options.png, serving the game's assets from client/public. */
import { chromium } from 'playwright-core';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join, extname } from 'node:path';
const HERE = dirname(fileURLToPath(import.meta.url));
const PUB = join(HERE, '../../../client/public');
const TYPES = { '.html': 'text/html', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2' };
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const page = await browser.newPage({ viewport: { width: 1296, height: 900 }, deviceScaleFactor: Number(process.argv[2] ?? 1) });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
await page.route('http://logo.local/**', async (route) => {
  const path = new URL(route.request().url()).pathname;
  const file = path === '/options.html' ? join(HERE, 'options.html') : join(PUB, path);
  try { await route.fulfill({ body: await readFile(file), contentType: TYPES[extname(file)] ?? 'application/octet-stream' }); }
  catch { await route.fulfill({ status: 404, body: '' }); }
});
await page.goto('http://logo.local/options.html');
await page.waitForSelector('body[data-ready="1"]', { timeout: 15000 });
await page.waitForTimeout(300);
await page.locator('#page').screenshot({ path: join(HERE, 'options.png') });
for (const l of ['A', 'B', 'C']) await page.locator(`#opt-${l}`).screenshot({ path: join(HERE, `option-${l}.png`) });
console.log(errors.length ? `errors: ${errors.join(' | ')}` : 'rendered, no errors');
await browser.close();
