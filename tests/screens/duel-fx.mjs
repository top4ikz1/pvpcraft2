/**
 * Cosmetics in a real bot duel (development build, stage 4): my weapon look, swing trail, hit particles, hit sound set
 * and kill effect, and the named bot's own gear (Jinx: crimson wrap, checker shield, spark trail, stars, firework).
 * Plays until the first round ends and takes screenshots of swings, hits and the kill. Checks for page errors.
 * Run: node tests/screens/duel-fx.mjs [pack]   Screenshots: tests/screens/out/dfx-*.png
 */
import { chromium } from 'playwright-core';
const API = 'http://127.0.0.1:8790', APP = 'http://127.0.0.1:5190';
const pack = process.argv[2] ?? 'clean';
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const res = await fetch(`${API}/api/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'dfx' + Date.now().toString(36).slice(-7), password: 'screens-test-pass' }) });
const user = await res.json();
const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => m.type() === 'error' && !/Failed to load resource.*(401|404)/.test(m.text()) && errors.push(m.text()));
await page.addInitScript((t) => localStorage.setItem('pvp2.token', t), user.token);
await page.goto(APP);
await page.waitForFunction(() => window.__pvp && window.__pvp.nav.id !== '');
await page.evaluate((p) => {
  window.__pvp.settings.patch({ setupDone: true, quality: 'medium', fxPack: p, gear: 'g1.ocean.plain.ember.stars.lightning.flex..sky', hitSound: 'punch', lastKit: 'sword' });
  window.__pvp.nav.go('game', { mode: 'bot', bot: 'jinx', kit: 'sword', map: 'cloudstep' });
}, pack);
await page.waitForTimeout(1500);
await page.click('.gover .resume');
await page.waitForTimeout(300);
await page.evaluate(() => { const g = window.__game; if (!g.input.locked) { g.input.locked = true; g.input.onLock('locked'); } });
const t0 = Date.now();
let shots = 0, lastRound = 1, killShot = false;
while (Date.now() - t0 < 90_000) {
  const st = await page.evaluate(() => {
    const g = window.__game;
    if (!g || window.__pvp.nav.id !== 'game') return { done: true };
    const d = g.host.duel, me = g.host.self(), o = g.host.pose(1);
    const dx = o.x - me.x, dz = o.z - me.z, dy = o.y + 1.2 - (me.y + 1.62);
    const dist = Math.hypot(dx, dz);
    g.input.yaw = (-Math.atan2(dx, dz) * 180) / Math.PI;
    g.input.pitch = (-Math.atan2(dy, Math.max(0.1, dist)) * 180) / Math.PI;
    return { done: false, phase: d.phase, round: d.round, dist, hp: [d.players[0].health, d.players[1].health], ticker: me.attackTicker };
  });
  if (st.done) break;
  if (st.phase === 'fight') {
    if (st.dist > 2.4) await page.keyboard.down('KeyW'); else await page.keyboard.up('KeyW');
    if (st.dist < 3.2 && st.ticker >= 12) {
      await page.mouse.down({ button: 'left' });
      await page.mouse.up({ button: 'left' });
      if (shots < 4 && Date.now() - t0 > 6000) {
        await page.waitForTimeout(90);
        await page.screenshot({ path: `tests/screens/out/dfx-${pack}-swing${shots++}.png` });
      }
    }
  } else await page.keyboard.up('KeyW');
  if (st.round > lastRound && !killShot) {
    killShot = true;
    break;
  }
  if (!killShot && st.phase !== 'fight' && st.phase !== 'countdown' && Date.now() - t0 > 5000) {
    // The round just ended: the kill effect is playing where a player fell.
    await page.waitForTimeout(250);
    await page.screenshot({ path: `tests/screens/out/dfx-${pack}-kill.png` });
    killShot = true;
    break;
  }
  await page.waitForTimeout(40);
}
const fps = await page.evaluate(() => document.querySelector('.fps')?.textContent ?? '');
console.log('pack', pack, 'swing shots', shots, 'kill shot', killShot, fps);
console.log('page errors:', errors.length ? errors.slice(0, 5) : 'none');
await browser.close();
if (errors.length) process.exitCode = 1;
