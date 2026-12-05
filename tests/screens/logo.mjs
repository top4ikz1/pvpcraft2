/** Close-up of the wordmark on the log in screen and in the side bar, at 2x pixels. Needs the dev servers. */
import { chromium } from 'playwright-core';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
const OUT = join(dirname(fileURLToPath(import.meta.url)), 'out');
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: 2 });
const page = await ctx.newPage();
await page.goto('http://127.0.0.1:5190', { waitUntil: 'load' });
await page.waitForSelector('.authbrand .wordmark', { timeout: 15000 });
await page.waitForTimeout(800);
await page.locator('.authbrand').screenshot({ path: join(OUT, 'logo-auth.png') });
const box = await page.locator('.authbrand .wordmark').boundingBox();
console.log('auth wordmark', JSON.stringify(box));
await browser.close();
