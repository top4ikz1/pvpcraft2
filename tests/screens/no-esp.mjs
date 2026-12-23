/**
 * What you see of the opponent (owner 2026-12-17: "remove the esp in game because u can see a lot of stuff about ur
 * opponent ... make it so u can see their health but not esp health", then "dont put the health on them put it
 * somehwere fixed on the opponent screen"). In a bot duel (development build):
 *   - the plate over the opponent holds their name and, since their Ideas board post of 2026-12-17 ("make it so the
 *     opponent health is in minecraft hearts and not numbers and make the health appear above the name tag ... but
 *     like the name not like esp"), ten Minecraft hearts over it: no numbers, no bar, no charge, no hints;
 *   - a wall between you hides both, and they come back when the wall is gone;
 *   - Settings can put the hearts in the panel at the top instead, or show both.
 * Saves tests/screens/out/noesp-*.png. Needs the dev API (8790) and client (5190).
 * Run: node tests/screens/no-esp.mjs
 */
import { chromium } from './browser.mjs';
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

await page.evaluate(() => window.__pvp.nav.reset('game', { mode: 'bot', level: 0, kit: 'sword', map: 'harvest_field' }));
await page.waitForFunction(() => !!window.__game, null, { timeout: 30000 });
await page.waitForTimeout(1200);
await page.click('.gover .resume').catch(() => {});
await page.evaluate(() => {
  const g = window.__game;
  if (!g.input.locked) { g.input.locked = true; g.input.onLock('locked'); }
});
await page.waitForFunction(() => window.__game.host.duel.phase === 'fight', null, { timeout: 30000 });
// The bot stands still four blocks in front, and I look at its chest: every check sees the same picture.
await page.evaluate(() => {
  const g = window.__game, h = g.host, me = { ...h.duel.players[0] };
  h.opponent = () => ({ forward: 0, strafe: 0, jump: false, sneak: false, sprintKey: false, yaw: me.yaw + 180, pitch: 0, slot: 0, attack: false, attackHeld: false, use: false, swap: false, potion: false, target: -1, viewTick: 0 });
  const r = (me.yaw * Math.PI) / 180, x = me.x - Math.sin(r) * 4, y = me.y, z = me.z + Math.cos(r) * 4;
  setInterval(() => {
    const p = h.duel.players[1], s = h.self();
    Object.assign(p, { x, y, z, vx: 0, vy: 0, vz: 0 });
    h.prev[1] = { x, y, z, yaw: me.yaw + 180, pitch: 0 };
    g.input.yaw = (-Math.atan2(x - s.x, z - s.z) * 180) / Math.PI;
    g.input.pitch = 4;
  }, 4);
});
await page.waitForFunction(() => document.querySelector('.hud .plate')?.style.display !== 'none' && document.querySelector('.hud .plate').style.transform, null, { timeout: 8000 }).catch(() => {});
await page.waitForTimeout(400);

const look = () => page.evaluate(() => {
  /** The hearts a player sees there as [full, half, empty, gold], or null when none are shown. */
  const hearts = (q) => {
    const el = document.querySelector(q);
    if (!el || !el.getClientRects().length) return null;
    const n = [0, 0, 0, 0];
    for (const s of el.querySelectorAll('svg')) {
      const c = s.classList;
      n[c.contains('ht-gold') ? 3 : c.contains('ht-half') ? 1 : c.contains('ht-empty') ? 2 : 0]++;
    }
    return n.join(' ');
  };
  const plate = document.querySelector('.hud .plate');
  const target = document.querySelector('.hud .target');
  return {
    plateShown: !!plate && plate.style.display !== 'none' && Number(getComputedStyle(plate).opacity) === 1,
    hearts: hearts('.hud .plate .ohearts'),
    topHearts: hearts('.hud .target .ohearts'),
    heartsOver: (plate?.querySelector('.ohearts')?.getBoundingClientRect().bottom ?? 1e9) <= (plate?.querySelector('.nm')?.getBoundingClientRect().top ?? 0) + 1,
    plateText: plate?.textContent ?? '',
    plateParts: plate ? [...plate.querySelectorAll('*')].map((e) => e.className).filter((c) => typeof c === 'string' && /hp|bar|pch|hint|charge/.test(c)) : [],
    targetText: target?.textContent ?? '',
    targetBar: !!target?.querySelector('.bar'),
  };
});
let s = await look();
check(s.plateShown, 'the name plate shows when nothing is in the way');
check(s.plateParts.length === 0, `the plate has no health, charge or hints (${s.plateParts.join(', ') || 'none'})`);
check(!/\d/.test(s.plateText), `the plate has no numbers ("${s.plateText}")`);
check(s.hearts !== null && s.heartsOver, 'their hearts are over their name');
check(s.topHearts === null, 'no second set of hearts at the top (the default)');
// 13 health and 4 absorption: six full hearts, a half, three empty and two gold.
await page.evaluate(() => { const g = window.__game; window.__pin = setInterval(() => { const p = g.host.duel.players[1]; p.health = 13; p.absorption = 4; }, 5); });
// Four drawn frames, however slow the software renderer is: a fixed 300 ms sometimes looked before the first one.
await page.evaluate(() => new Promise((ok) => { let n = 0; const f = () => (++n > 4 ? ok() : requestAnimationFrame(f)); f(); }));
await page.waitForTimeout(100);
s = await look();
check(s.hearts === '6 1 3 2', `13 health and 4 absorption show as ${s.hearts} (full, half, empty, gold)`);
await page.screenshot({ path: `${OUT}noesp-open.png` });
check(s.plateShown, 'the hearts and name can really be seen, also during spawn protection');
await page.evaluate(() => window.__pvp.settings.set('oppHealthAt', 'top'));
await page.waitForTimeout(200);
s = await look();
check(s.hearts === null && s.topHearts === '6 1 3 2' && !/\d/.test(s.targetText), `"At the top" moves them to the panel (${s.topHearts}, "${s.targetText.trim()}")`);
await page.screenshot({ path: `${OUT}noesp-top.png` });
await page.evaluate(() => window.__pvp.settings.set('oppHealthAt', 'tag'));
await page.waitForTimeout(200);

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
check(placed > 0 && !s.plateShown && s.hearts === null, `a wall in between hides the hearts and the name (${placed} blocks placed)`);
await page.screenshot({ path: `${OUT}noesp-wall.png` });

await page.evaluate(() => {
  const d = window.__game.host.duel;
  for (const [x, y, z] of window.__wall) d.world.set(x, y, z, 0);
  window.__pvp.engine.worldChanged(window.__wall);
});
await page.waitForTimeout(250);
s = await look();
check(s.plateShown && s.hearts !== null, 'both come back when the wall is gone');

check(errors.length === 0, `no page errors (${errors.slice(0, 3).join(' | ') || 'none'})`);
await fetch(`${API}/api/account/delete`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${user.token}` }, body: JSON.stringify({ password: 'screens-test-pass' }) });
await browser.close();
console.log(problems.length ? `PROBLEMS:\n  ${problems.join('\n  ')}` : 'no-esp: all checks passed');
process.exit(problems.length ? 1 : 0);
