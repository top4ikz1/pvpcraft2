/**
 * Sliders and option rows (owner, 2026-12-08: "they are SO basic"): each menu look draws its own.
 *  1. Every slider's fill matches its value (--v), also after moving it with the keyboard.
 *  2. Screenshots of the Video and Audio tabs in Block, Crafted, Smooth and Glass.
 * Needs the dev API (8790) and dev client (5190). Run: node tests/screens/controls.mjs
 * Screenshots: tests/screens/out/controls-*.png
 */
import { chromium } from './browser.mjs';
const API = 'http://127.0.0.1:8790', APP = 'http://127.0.0.1:5190';
const OUT = 'tests/screens/out';
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const fails = [];
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${what}`); if (!ok) fails.push(what); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const username = 'ct' + Date.now().toString(36).slice(-7);
const res = await fetch(`${API}/api/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username, password: 'tools-test-pass' }) });
const user = await res.json();
const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => m.type() === 'error' && !/Failed to load resource.*(401|404)/.test(m.text()) && errors.push(m.text()));
await page.addInitScript((t) => localStorage.setItem('pvp2.token', t), user.token);
await page.goto(APP);
await page.waitForFunction(() => window.__pvp && window.__pvp.nav.id !== '');
await page.evaluate(() => window.__pvp.settings.patch({ setupDone: true }));
const go = async (tab) => {
  await page.evaluate((tab) => { window.__pvp.nav.reset('home'); window.__pvp.nav.go('settings', { tab }); }, tab);
  await sleep(900);
};

// ------------------------------------------------------------------ 1. the fill follows the value
await go('video');
const fills = await page.evaluate(() => [...document.querySelectorAll('input.range')].map((r) => {
  const v = Number(r.style.getPropertyValue('--v'));
  const want = (Number(r.value) - Number(r.min)) / (Number(r.max) - Number(r.min));
  return { label: r.getAttribute('aria-label'), ok: Math.abs(v - want) < 0.001 };
}));
check(fills.length > 0 && fills.every((f) => f.ok), `every slider's fill matches its value (${fills.length} sliders)`);
const fov = page.locator('input.range[aria-label="Field of view"]');
await fov.focus();
const before = await fov.evaluate((r) => r.style.getPropertyValue('--v'));
await page.keyboard.press('ArrowRight');
await page.keyboard.press('ArrowRight');
const after = await fov.evaluate((r) => ({ v: Number(r.style.getPropertyValue('--v')), want: (Number(r.value) - 50) / 60 }));
check(Math.abs(after.v - after.want) < 0.001 && String(after.v) !== before, `moving a slider with the keys moves its fill (${before} to ${after.v.toFixed(3)})`);
const native = await page.evaluate(() => getComputedStyle(document.querySelector('input.range')).appearance);
check(native === 'none', `the browser's own slider is not drawn (appearance ${native})`);

// ------------------------------------------------------------------ 2. the menu look (one since 2026-12-17)
for (const look of ['forged']) {
  for (const tab of ['video', 'audio']) {
    await go(tab);
    await page.mouse.move(5, 5);
    await page.screenshot({ path: `${OUT}/controls-${look}-${tab}.png` });
  }
  // A close-up: one slider row and one option row, with the slider focused (the focus ring shows).
  await go('video');
  await page.locator('input.range[aria-label="Field of view"]').focus();
  const rows = await page.evaluate(() => {
    const fov = document.querySelector('.srow[data-key="fov"]');
    fov.scrollIntoView({ block: 'center' });
    const a = fov.getBoundingClientRect();
    // The option row nearest to it, so both are on the screen.
    const segRow = [...document.querySelectorAll('.srow')].filter((r) => r.querySelector('.seg')).sort((x, y) => Math.abs(x.getBoundingClientRect().top - a.top) - Math.abs(y.getBoundingClientRect().top - a.top))[0];
    const b = segRow.getBoundingClientRect();
    return { x: Math.min(a.left, b.left), y: Math.min(a.top, b.top), r: Math.max(a.right, b.right), b: Math.max(a.bottom, b.bottom) };
  });
  await page.screenshot({ path: `${OUT}/controls-${look}-close.png`, clip: { x: rows.x, y: rows.y - 6, width: rows.r - rows.x, height: Math.min(420, rows.b - rows.y + 12) } });
}

console.log(errors.length ? `page errors:\n  ${[...new Set(errors)].slice(0, 6).join('\n  ')}` : 'no page errors');
await fetch(`${API}/api/account/delete`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${user.token}` }, body: JSON.stringify({ password: 'tools-test-pass' }) });
console.log(fails.length || errors.length ? `FAILED ${fails.length}:\n  ${fails.join('\n  ')}` : 'controls: all checks passed');
await browser.close();
process.exit(fails.length || errors.length ? 1 : 0);
