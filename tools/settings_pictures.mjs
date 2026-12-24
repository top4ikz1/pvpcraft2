/**
 * The pictures on the setting cards: the real game, taken with each choice switched on, so what a card shows is what you get.
 * Needs the local servers (docs/DEPLOY.md, "Run it here"). Run: node tools/settings_pictures.mjs <folder for the big ones>
 * then python tools/settings_pictures.py <that folder>, which writes client/public/assets/set-*.webp.
 */
import { mkdirSync } from 'node:fs';
import { chromium } from '../tests/screens/browser.mjs';

const OUT = process.argv[2] ?? 'tests/screens/out/settings', only = process.argv[3]?.split(',');
mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ channel: 'chrome', headless: true });
const name = `pic${Date.now().toString(36).slice(-7)}`;
const u = await (await fetch('http://127.0.0.1:8790/api/register', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: name, password: 'screens-test-pass' }) })).json();
const p = await b.newPage({ viewport: { width: 960, height: 540 } });
p.on('pageerror', (e) => console.log('ERR', String(e)));
await p.addInitScript((t) => localStorage.setItem('pvp2.token', t), u.token);
await p.goto('http://127.0.0.1:5190');
await p.waitForFunction(() => window.__pvp && window.__pvp.nav.id !== '');
const set = (o) => p.evaluate((x) => window.__pvp.settings.patch(x), o);
const cam = (c) => p.evaluate((x) => { window.__cam = x; }, c);
const shot = async (id, wait = 450) => { await p.waitForTimeout(wait); await p.screenshot({ path: `${OUT}/${id}.png` }); console.log(id); };
const want = (k) => !only || only.includes(k);

// The world behind the menus: no hands, no display.
const BASE = { setupDone: true, tips: false, showFps: false, botChat: false, autoLower: false, renderScale: 1, menuMap: 'petal_garden', menuTime: 'day', menuCam: 'still', reducedMotion: true, fov: 60, quality: 'high', antiAlias: '4x', texSmooth: 'smooth', colour: 'natural' };
await set(BASE);
await p.evaluate(() => window.__pvp.nav.go('home'));
await p.waitForTimeout(3500);
await p.evaluate(() => {
  const st = document.createElement('style');
  st.textContent = '#app > *:not(canvas) { visibility: hidden !important; } #app::before, #app::after { display: none !important; } .mctip, .toast { display: none !important; }';
  document.head.append(st);
  const e = window.__pvp.engine;
  e.on(() => { if (window.__cam) { const [x, y, z, a, b, c, f] = window.__cam; e.camera.position.set(x, y, z); e.camera.fov = f ?? 60; e.camera.updateProjectionMatrix(); e.camera.lookAt(a, b, c); } });
});
const SCENE = [20, 33, 39.2, 32, 30, 32], WATER = [23, 31.4, 38, 33, 28.6, 30], SKY = [23, 31, 38, 33, 37, 24];
for (const [k, at, list, more] of [
  ['quality', SCENE, ['low', 'medium', 'high', 'ultra'], (v) => ({ quality: v })],
  ['water', WATER, ['simple', 'fancy'], (v) => ({ water: v })],
  ['clouds', SKY, ['off', 'flat', 'fancy'], (v) => ({ clouds: v })],
  ['colour', SCENE, ['natural', 'vivid', 'warm', 'cool'], (v) => ({ colour: v })],
  ['antiAlias', SCENE, ['off', '2x', '4x', '8x'], (v) => ({ antiAlias: v })],
  ['texSmooth', SCENE, ['crisp', 'smooth'], (v) => ({ texSmooth: v })],
]) {
  if (!want(k)) continue;
  await cam(at);
  for (const v of list) {
    await set({ ...BASE, quality: 'low' });
    await set({ ...BASE, quality: 'high', ...more(v) });
    await shot(`${k}-${v}`, 900);
  }
}

// A hit in each effect pack, and where the other player's hearts are.
if (want('fxPack') || want('oppHealthAt') || want('shadows')) {
  await p.reload();
  await p.waitForFunction(() => window.__pvp && window.__pvp.nav.id !== '');
  await set({ ...BASE, reducedMotion: false });
  await p.evaluate(() => window.__pvp.nav.go('game', { mode: 'bot', level: 1, kit: 'sword', map: 'petal_garden' }));
  await p.waitForSelector('.gover.on .btn.primary', { timeout: 40000 });
  await p.waitForTimeout(500);
  await p.click('.gover.on .btn.primary');
  await p.waitForFunction(() => window.__game.host.duel.phase === 'fight', null, { timeout: 20000 });
  await p.waitForTimeout(1500);
  await p.evaluate(() => { const { host, input } = window.__game, [a, o] = host.duel.players; host.setDrive('freeze'); Object.assign(o, { x: a.x, y: a.y, z: a.z + 3.1, yaw: 180, protectedTicks: 0, health: 13 }); input.yaw = 0; input.pitch = 6; });
  await p.waitForTimeout(600);
  if (want('oppHealthAt')) await p.evaluate(() => { const [a, o] = window.__game.host.duel.players; o.z = a.z + 6; });
  if (want('oppHealthAt')) for (const v of ['tag', 'top', 'both']) { await set({ oppHealthAt: v }); await shot(`oppHealthAt-${v}`); }
  if (want('shadows')) {
    await p.evaluate(() => { const { host, input } = window.__game, [a, o] = host.duel.players; document.querySelector('.hud').style.visibility = 'hidden'; Object.assign(o, { z: a.z + 4.2, yaw: 140 }); input.pitch = 24; });
    for (const v of ['off', 'soft', 'sharp']) { await set({ shadows: v }); await shot(`shadows-${v}`, 900); }
    await p.evaluate(() => { const { host, input } = window.__game; host.duel.players[1].yaw = 180; input.pitch = 6; });
    await set({ shadows: 'soft' });
  }
  if (want('fxPack')) {
    await p.evaluate(() => { const [a, o] = window.__game.host.duel.players; o.z = a.z + 3.4; });
    await p.evaluate(() => { document.querySelector('.hud').style.visibility = 'hidden'; });
    for (const v of ['clean', 'sharp', 'minimal', 'heavy']) {
      await set({ fxPack: v });
      await p.waitForTimeout(700);
      await p.evaluate(() => { const { host } = window.__game, o = host.duel.players[1]; host.onEvent({ t: 'hit', a: 0, v: 1, dmg: 6.5, crit: true, sprint: true, sweep: false, smash: false, ranged: false, weapon: 'Diamond Sword', x: o.x, y: o.y + 1.2, z: o.z - 0.3 }); });
      await shot(`fxPack-${v}`, 60);
    }
  }
}
await b.close();
