/**
 * Loading screens (owner 2026-12-15: "instead of ur screen being black or a long freeze it shows that the game is
 * loading"):
 * 1. Start-up: the logo screen is up at once, its bar moves, and it fades once the menu world is there.
 * 2. A match: the arena's loading screen is up at once, shows real progress, and fades when the arena is built.
 * 3. Pictures of the screen held mid-load (out/loading-screen-a.png, -b.png).
 * Both measure the longest gap between frames while loading (a freeze shows as one long gap).
 * Needs the dev API (8790) and client (5190). Run: node tests/screens/loading-checks.mjs
 */
import { chromium } from 'playwright-core';
const API = 'http://127.0.0.1:8790', APP = 'http://127.0.0.1:5190';
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const user = await (await fetch(`${API}/api/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'ldc' + Date.now().toString(36).slice(-7), password: 'screens-test-pass' }) })).json();
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
await page.addInitScript((t) => {
  localStorage.setItem('pvp2.token', t);
  // Frame gaps from the very start of the page.
  window.__gaps = { max: 0, last: 0, on: true };
  const f = (now) => { const g = window.__gaps; if (g.last && g.on) g.max = Math.max(g.max, now - g.last); g.last = now; requestAnimationFrame(f); };
  requestAnimationFrame(f);
  // The page's own longest block (a freeze of the game itself); frame gaps also include the software GPU here.
  window.__long = 0;
  new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__long = Math.max(window.__long, e.duration); }).observe({ type: 'longtask', buffered: true });
}, user.token);
let fail = 0;

// 1. Start-up.
const t0 = Date.now();
await page.goto(APP, { waitUntil: 'commit' });
await page.waitForSelector('#boot', { timeout: 5000 });
await page.waitForTimeout(250);
await page.screenshot({ path: 'tests/screens/out/loading-boot.png' });
const bootBar = await page.evaluate(() => document.querySelector('#boot .boot-bar i')?.style.width ?? '');
await page.waitForFunction(() => !document.getElementById('boot'), null, { timeout: 20000 }).catch(() => { console.log('FAIL: the start-up screen never went away'); fail++; });
const bootMs = Date.now() - t0;
const bootGap = await page.evaluate(() => Math.round(window.__gaps.max));
const bootLong = await page.evaluate(() => Math.round(window.__long));
console.log(`start-up screen: up at once (bar ${bootBar || 'start'}), gone after ${bootMs} ms, longest frame gap ${bootGap} ms, longest page block ${bootLong} ms`);
await page.waitForTimeout(800);
await page.screenshot({ path: 'tests/screens/out/loading-after-boot.png' });

// 2. A match.
await page.evaluate(() => window.__pvp.settings.patch({ setupDone: true, quality: 'medium' }));
await page.evaluate(() => { window.__gaps.max = 0; window.__gaps.last = 0; });
await page.waitForTimeout(3000);
await page.evaluate(() => { window.__gaps.max = 0; window.__gaps.last = 0; window.__long = 0; });
const m0 = Date.now();
await page.evaluate(() => window.__pvp.nav.go('game', { mode: 'bot', level: 1, map: 'glacier_flats', kit: 'sword' }));
await page.waitForSelector('.ld', { timeout: 2000 }).catch(() => { console.log('FAIL: no loading screen'); fail++; });
await page.waitForTimeout(350);
const mid = await page.evaluate(() => ({ name: document.querySelector('.ld-name')?.textContent, pct: document.querySelector('.ld-row .num')?.textContent, label: document.querySelector('.ld-row span')?.textContent }));
await page.screenshot({ path: 'tests/screens/out/loading-match.png' });
await page.waitForFunction(() => !document.querySelector('.ld'), null, { timeout: 30000 }).catch(() => { console.log('FAIL: the match loading screen never went away'); fail++; });
const matchMs = Date.now() - m0;
const matchGap = await page.evaluate(() => Math.round(window.__gaps.max));
const matchLong = await page.evaluate(() => Math.round(window.__long));
const world = await page.evaluate(() => window.__pvp.engine.map?.id);
console.log(`match screen: ${JSON.stringify(mid)}, gone after ${matchMs} ms, world ${world}, longest frame gap ${matchGap} ms, longest page block ${matchLong} ms`);
if (world !== 'glacier_flats') { console.log('FAIL: the arena was not built'); fail++; }
await page.waitForTimeout(500);
await page.screenshot({ path: 'tests/screens/out/loading-match-after.png' });

// 3. The screen itself, held at a moment of loading (a headless browser is too slow to catch it mid-load).
for (const [map, kit, mode, f, label, file] of [['glacier_flats', 'sword', 'Online duel', 0.42, 'Building the arena', 'loading-screen-a'], ['neon_districts', 'crystal', 'Bot duel', 0.86, 'Joining the duel', 'loading-screen-b']]) {
  await page.evaluate(async ([map, kit, mode, f, label]) => {
    const { loading } = await import('/src/core/loading.ts');
    loading.show({ map, kit, mode });
    loading.progress(f, label);
  }, [map, kit, mode, f, label]);
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `tests/screens/out/${file}.png` });
  await page.evaluate(async () => (await import('/src/core/loading.ts')).loading.drop());
}

console.log('errors:', errors.length ? errors : 'none');
await fetch(`${API}/api/account/delete`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${user.token}` }, body: JSON.stringify({ password: 'screens-test-pass' }) });
await browser.close();
if (fail || errors.length) process.exitCode = 1;
