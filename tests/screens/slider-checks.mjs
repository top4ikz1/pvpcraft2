/**
 * Settings sliders (owner 2026-12-15: "u cant scroll on them"): a drag moves them all the way (Sensitivity used to stop
 * after one step, because the tab was redrawn under the drag; Interface size ran to the end, because its zoom moved
 * the slider under the pointer), and the mouse wheel moves them a step without scrolling the page. Needs the dev API (8790) and client (5190). Run: node tests/screens/slider-checks.mjs
 */
import { chromium } from 'playwright-core';
const API = 'http://127.0.0.1:8790', APP = 'http://127.0.0.1:5190';
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const user = await (await fetch(`${API}/api/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'sld' + Date.now().toString(36).slice(-7), password: 'screens-test-pass' }) })).json();
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
await page.addInitScript((t) => localStorage.setItem('pvp2.token', t), user.token);
await page.goto(APP);
await page.waitForFunction(() => window.__pvp && !document.getElementById('boot'), null, { timeout: 20000 });
await page.evaluate(() => { window.__pvp.settings.patch({ setupDone: true, quality: 'low' }); window.__pvp.nav.reset('home'); window.__pvp.nav.go('settings', { tab: 'controls' }); });
let fail = 0;
for (const [tab, key] of [['controls', 'sens'], ['audio', 'volMaster'], ['audio', 'volCombat'], ['menus', 'guiScale']]) {
  await page.evaluate((tab) => { window.__pvp.nav.reset('home'); window.__pvp.nav.go('settings', { tab }); }, tab);
  await page.waitForTimeout(800);
  const r = await page.evaluate((key) => { const el = document.querySelector(`.srow[data-key="${key}"] input.range`); if (!el) return null; el.scrollIntoView({ block: 'center' }); const b = el.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height }; }, key);
  if (!r) { console.log(tab, key, 'no slider'); fail++; continue; }
  const before = await page.evaluate((key) => window.__pvp.settings.s[key], key);
  // Drag from the knob's place to 85% along, in small steps like a hand.
  const v0 = await page.evaluate((key) => { const el = document.querySelector(`.srow[data-key="${key}"] input.range`); return (Number(el.value) - Number(el.min)) / (Number(el.max) - Number(el.min)); }, key);
  const y = r.y + r.h / 2;
  await page.mouse.move(r.x + 8 + v0 * (r.w - 16), y);
  await page.mouse.down();
  for (let i = 1; i <= 12; i++) await page.mouse.move(r.x + 8 + (v0 + ((0.85 - v0) * i) / 12) * (r.w - 16), y);
  await page.mouse.up();
  await page.waitForTimeout(200);
  const after = await page.evaluate((key) => window.__pvp.settings.s[key], key);
  console.log(`${tab} ${key} drag: ${before} -> ${after}`);
  // The drag ended at 85% along: the value must be there too, not one step on.
  const frac = await page.evaluate((key) => { const el = document.querySelector(`.srow[data-key="${key}"] input.range`); return (Number(el.value) - Number(el.min)) / (Number(el.max) - Number(el.min)); }, key);
  if (Math.abs(frac - 0.85) > 0.08) { console.log(`FAIL: ${key} stopped at ${Math.round(frac * 100)}% of its range`); fail++; }
  const sy = await page.evaluate(() => document.scrollingElement.scrollTop + [...document.querySelectorAll('*')].reduce((a, e) => a + e.scrollTop, 0));
  const r2 = await page.evaluate((key) => { const b = document.querySelector(`.srow[data-key="${key}"] input.range`).getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; }, key);
  await page.mouse.move(r2.x, r2.y);
  for (let i = 0; i < 3; i++) { await page.mouse.wheel(0, 100); await page.waitForTimeout(60); }
  await page.waitForTimeout(400);
  const wheeled = await page.evaluate((key) => window.__pvp.settings.s[key], key);
  const sy2 = await page.evaluate(() => document.scrollingElement.scrollTop + [...document.querySelectorAll('*')].reduce((a, e) => a + e.scrollTop, 0));
  console.log(`${tab} ${key} wheel down x3: ${after} -> ${wheeled}, page scrolled ${sy2 - sy}px`);
  // Interface size re-zooms the page when it applies, which can move the scroll a fraction of a pixel.
  if (!(wheeled < after) || Math.abs(sy2 - sy) >= 1) fail++;
}
console.log(fail ? 'FAIL' : 'ok');
if (fail) process.exitCode = 1;
await fetch(`${API}/api/account/delete`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${user.token}` }, body: JSON.stringify({ password: 'screens-test-pass' }) });
await browser.close();
