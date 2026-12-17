/**
 * What you see of the opponent (owner 2026-12-17: "remove the esp in game because u can see a lot of stuff about ur
 * opponent ... make it so u can see their health but not esp health", then "dont put the health on them put it
 * somehwere fixed on the opponent screen"). In a bot duel (development build):
 *   - the plate over the opponent holds only the name (no health bar, no charge, no hints);
 *   - their health is in the fixed panel at the top;
 *   - a wall between you hides the name too, and it comes back when the wall is gone.
 * Saves tests/screens/out/noesp-*.png. Needs the dev API (8790) and client (5190).
 * Run: node tests/screens/no-esp.mjs
 */
import { chromium } from 'playwright-core';
const API = 'http://127.0.0.1:8790', APP = 'http://127.0.0.1:5190';
const OUT = new URL('./out/', import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1');
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const res = await fetch(`${API}/api/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'esp' + Date.now().toString(36).slice(-7), password: 'screens-test-pass' }) });
const user = await res.json();
const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
await page.addInitScript((t) => localStorage.setItem('pvp2.token', t), user.token);
await page.goto(APP);
await page.waitForFunction(() => window.__pvp && window.__pvp.nav.id !== '');
await page.evaluate(() => window.__pvp.settings.patch({ setupDone: true, tutorialDone: true, tips: false }));
const problems = [];
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) problems.push(what); };

await page.evaluate(() => window.__pvp.nav.reset('game', { mode: 'bot', level: 0, kit: 'sword', map: 'vine_court' }));
await page.waitForFunction(() => !!window.__game, null, { timeout: 30000 });
await page.waitForTimeout(1200);
await page.click('.gover .resume').catch(() => {});
await page.evaluate(() => {
  const g = window.__game;
  if (!g.input.locked) { g.input.locked = true; g.input.onLock('locked'); }
});
await page.waitForFunction(() => window.__game.host.duel.phase === 'fight', null, { timeout: 30000 });
// The bot charges in: wait until it is close and in front (Vine Court has a pillar between the spawns).
await page.waitForFunction(() => {
  const g = window.__game, me = g.host.self(), o = g.host.pose(1);
  return Math.hypot(o.x - me.x, o.z - me.z) < 6;
}, null, { timeout: 45000 }); // slower when the computer is busy
await page.waitForTimeout(150);

const look = () => page.evaluate(() => {
  const plate = document.querySelector('.hud .plate');
  const target = document.querySelector('.hud .target');
  return {
    plateShown: !!plate && plate.style.display !== 'none',
    plateText: plate?.textContent ?? '',
    plateParts: plate ? [...plate.querySelectorAll('*')].map((e) => e.className).filter((c) => typeof c === 'string' && /hp|bar|pch|hint|charge/.test(c)) : [],
    targetText: target?.textContent ?? '',
    targetBar: !!target?.querySelector('.bar'),
  };
});
let s = await look();
check(s.plateShown, 'the name plate shows when nothing is in the way');
check(s.plateParts.length === 0, `the plate has no health, charge or hints (${s.plateParts.join(', ') || 'none'})`);
check(/\d/.test(s.targetText) && s.targetBar, `their health is in the fixed panel ("${s.targetText.trim()}")`);
await page.screenshot({ path: `${OUT}noesp-open.png` });

// A cobblestone wall between the camera and the bot.
const placed = await page.evaluate(() => {
  const g = window.__game, d = g.host.duel, me = g.host.self(), o = g.host.pose(1);
  const dx = o.x - me.x, dz = o.z - me.z, len = Math.hypot(dx, dz);
  const ux = dx / len, uz = dz / len, px = -uz, pz = ux;
  const mx = me.x + ux * Math.min(2.2, len / 2), mz = me.z + uz * Math.min(2.2, len / 2);
  const cells = [];
  for (let w = -6; w <= 6; w++) for (let y = -1; y <= 5; y++) {
    const x = Math.floor(mx + px * w * 0.5), z = Math.floor(mz + pz * w * 0.5), yy = Math.floor(me.y) + y;
    if (d.world.get(x, yy, z) === 0) { d.world.set(x, yy, z, 28); cells.push([x, yy, z]); }
  }
  window.__pvp.engine.worldChanged(cells);
  window.__wall = cells;
  return cells.length;
});
await page.waitForTimeout(250);
s = await look();
check(placed > 0 && !s.plateShown, `a wall in between hides the name too (${placed} blocks placed)`);
await page.screenshot({ path: `${OUT}noesp-wall.png` });

await page.evaluate(() => {
  const d = window.__game.host.duel;
  for (const [x, y, z] of window.__wall) d.world.set(x, y, z, 0);
  window.__pvp.engine.worldChanged(window.__wall);
});
await page.waitForTimeout(250);
s = await look();
check(s.plateShown, 'the name comes back when the wall is gone');

check(errors.length === 0, `no page errors (${errors.slice(0, 3).join(' | ') || 'none'})`);
await fetch(`${API}/api/account/delete`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${user.token}` }, body: JSON.stringify({ password: 'screens-test-pass' }) });
await browser.close();
console.log(problems.length ? `PROBLEMS:\n  ${problems.join('\n  ')}` : 'no-esp: all checks passed');
process.exit(problems.length ? 1 : 0);
