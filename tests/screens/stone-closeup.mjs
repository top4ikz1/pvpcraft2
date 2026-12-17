/**
 * Close-up of the Stone texture in a real duel view (development build): pauses a Cloudstep bot duel, stands the
 * player two blocks in front of the east shrine boulder and takes screenshots facing it and from further back.
 * Run: node tests/screens/stone-closeup.mjs   Screenshots: tests/screens/out/stone-near.png, stone-far.png
 */
import { chromium } from 'playwright-core';
const API = 'http://127.0.0.1:8790', APP = 'http://127.0.0.1:5190';
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const res = await fetch(`${API}/api/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'st' + Date.now().toString(36).slice(-7), password: 'screens-test-pass' }) });
const user = await res.json();
const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
await page.addInitScript((t) => localStorage.setItem('pvp2.token', t), user.token);
await page.goto(APP);
await page.waitForFunction(() => window.__pvp && window.__pvp.nav.id !== '');
await page.evaluate(() => {
  window.__pvp.settings.patch({ setupDone: true, quality: 'high' });
  window.__pvp.nav.go('game', { mode: 'bot', level: 0, kit: 'sword', map: 'cloudstep' });
});
await page.waitForTimeout(1500);
await page.click('.gover .resume');
await page.waitForTimeout(300);
await page.evaluate(() => { const g = window.__game; if (!g.input.locked) { g.input.locked = true; g.input.onLock('locked'); } });
await page.waitForFunction(() => window.__game.host.duel.phase === 'fight', null, { timeout: 20000 });
for (const [name, z, pitch] of [['near', 36.5, 8], ['far', 41.5, 4]]) {
  await page.evaluate(([z, pitch]) => {
    const g = window.__game;
    if (!g.input.locked) { g.input.locked = true; g.input.onLock('locked'); }
    g.host.paused = true; // development test only: hold the duel still
    const me = g.host.duel.players[g.host.me];
    me.x = 42.5; me.y = 25; me.z = z;
    if (g.host.prevMe) Object.assign(g.host.prevMe, { x: 42.5, y: 25, z });
    g.input.yaw = 180; // face -z, toward the boulder
    g.input.pitch = pitch;
  }, [z, pitch]);
  await page.waitForTimeout(700);
  await page.screenshot({ path: `tests/screens/out/stone-${name}.png` });
}
console.log(errors.length ? `page errors: ${errors.slice(0, 3).join(' | ')}` : 'no page errors');
await browser.close();
