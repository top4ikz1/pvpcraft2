/**
 * The other player's items in third person, seen from a normal distance (development build): the training dummy with
 * its shield held (tutorial start, 7 blocks) and raised (the Axe lesson, 5 blocks). Saves
 * tests/screens/out/opp-<tag>-<name>.png. Needs the dev API (8790) and client (5190).
 * Run: node tests/screens/opponent.mjs <tag>
 */
import { chromium } from 'playwright-core';
const API = 'http://127.0.0.1:8790', APP = 'http://127.0.0.1:5190';
const tag = process.argv[2] ?? 'now';
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const res = await fetch(`${API}/api/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'opp' + Date.now().toString(36).slice(-7), password: 'screens-test-pass' }) });
const user = await res.json();
const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
await page.addInitScript((t) => localStorage.setItem('pvp2.token', t), user.token);
await page.goto(APP);
await page.waitForFunction(() => window.__pvp && window.__pvp.nav.id !== '');
await page.evaluate(() => window.__pvp.settings.set('setupDone', true));
await page.addStyleTag({ content: '.hbanner { display: none !important; }' });

for (const [name, params] of [['held', { mode: 'tutorial' }], ['raised', { mode: 'lesson', lesson: 'axe-break' }]]) {
  await page.evaluate((p) => window.__pvp.nav.reset('game', p), params);
  await page.waitForTimeout(1200);
  await page.click('.gover .resume');
  await page.evaluate(() => {
    const g = window.__game;
    if (!g.input.locked) { g.input.locked = true; g.input.onLock('locked'); }
  });
  await page.waitForTimeout(800);
  // Look at the dummy, a little to its side so the shield arm shows.
  await page.evaluate(() => {
    const g = window.__game, me = g.host.self(), o = g.host.pose(1);
    g.input.yaw = (-Math.atan2(o.x - me.x, o.z - me.z) * 180) / Math.PI + 4;
    g.input.pitch = 6;
  });
  await page.waitForTimeout(700);
  await page.screenshot({ path: `tests/screens/out/opp-${tag}-${name}.png` });
}
console.log('page errors:', errors.length ? errors.slice(0, 5) : 'none');
await browser.close();
