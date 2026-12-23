/** The updates board (development build): every line of every update fits on one line, on the page and in the popup. */
import { chromium } from './browser.mjs';

const API = 'http://127.0.0.1:8790', APP = 'http://127.0.0.1:5190', OUT = 'tests/screens/out';
const bad = [];
const check = (ok, text) => {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`);
  if (!ok) bad.push(text);
};
const made = await fetch(`${API}/api/register`, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ username: `up${Date.now().toString(36).slice(-8)}`, password: 'screens-test-pass' }),
});
const user = await made.json();
const browser = await chromium.launch({
  executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
page.on('pageerror', (e) => check(false, String(e)));

/** Lines that wrap: taller than one and a half lines of text. */
const wraps = () => page.$$eval('.updl li span', (els) => els
  .filter((e) => e.getBoundingClientRect().height > parseFloat(getComputedStyle(e).lineHeight) * 1.5)
  .map((e) => e.textContent));
const fits = async (where) => {
  const w = await wraps(), n = await page.locator('.updl li:visible').count();
  check(n > 20 && w.length === 0, `${where}: all ${n} lines show and fit${w.length ? ` (${w.join(' | ')})` : ''}`);
};

await page.goto(APP);
await page.waitForSelector('.newsbtn');
await page.click('.newsbtn');
await page.waitForSelector('.pop .upd');
// This browser draws in software: wait for the fade-in to end and two real frames after it.
await page.evaluate(async () => {
  await Promise.all(document.querySelector('.pop-scrim').getAnimations({ subtree: true }).map((a) => a.finished));
  for (let i = 0; i < 2; i++) await new Promise((r) => requestAnimationFrame(r));
});
await fits('popup');
await page.screenshot({ path: `${OUT}/updates-popup.png` });
check(await page.locator('.pop .upd').first().isVisible(), 'the popup stays open');

await page.evaluate((t) => localStorage.setItem('pvp2.token', t), user.token);
await page.reload();
await page.waitForFunction(() => window.__pvp && window.__pvp.nav.id !== '');
await page.evaluate(() => {
  window.__pvp.settings.patch({ setupDone: true, quality: 'low' });
  window.__pvp.nav.reset('home');
  window.__pvp.nav.go('news');
});
await page.waitForSelector('.newslog .upd');
await page.waitForTimeout(900);
check((await page.$$('.newslog .upd')).length > 5, 'the page lists the updates');
for (const [w, h] of [[1280, 720], [1366, 768]]) {
  await page.setViewportSize({ width: w, height: h });
  await page.waitForTimeout(200);
  await fits(`page at ${w}x${h}`);
}
await page.screenshot({ path: `${OUT}/updates-page.png` });
console.log(bad.length ? `PROBLEMS: ${bad.length}` : 'updates: all checks passed');
await browser.close();
process.exit(bad.length ? 1 : 0);
