/**
 * World and lighting effects (docs/aaa/PLAN.md): the same views with each Graphics preset, plus single switches.
 * Fails on any page error or shader error. Writes tests/screens/out/gfx-<map>-<view>-<preset>.png and prints the
 * frame rate the headless browser reached (software drawing: only useful to compare presets with each other).
 * Needs the dev API (8790) and client (5190). Run: node tests/screens/gfx.mjs [preset ...]
 */
import { chromium } from './browser.mjs';
const API = 'http://127.0.0.1:8790', APP = 'http://127.0.0.1:5190';
const presets = process.argv.slice(2).length ? process.argv.slice(2) : ['low', 'medium', 'high', 'ultra'];
// [map, view name, x, y, z, yaw, pitch, time]: yaw 0 looks along +z; pitch down is positive.
const VIEWS = [
  ['meadow_isle', 'spawn', null, 0, 0, 0, 6, 'day'],
  ['glacier_flats', 'menu', null, 0, 0, 0, 0, 'day'],
  ['grand_chess', 'menu', null, 0, 0, 0, 0, 'sunset'],
  ['blossom_shrine', 'grove', 46, 34, 40, 200, 25, 'day'],
  ['crystal_cavern', 'night', null, 0, 0, 0, 0, 'night'],
];
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const user = await (await fetch(`${API}/api/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'gfx' + Date.now().toString(36).slice(-7), password: 'screens-test-pass' }) })).json();
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
/** Windows graphics drivers comment on shaders that work (three's own FXAA too); only their errors count. */
const onlyWarnings = (t) => /Program Info Log:/.test(t) && !/\berror\b/i.test(t);
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error' || (/THREE\.WebGLProgram|shader/i.test(m.text()) && !onlyWarnings(m.text()))) errors.push(m.text().slice(0, 300)); });
await page.addInitScript((t) => localStorage.setItem('pvp2.token', t), user.token);
await page.goto(APP);
await page.waitForFunction(() => window.__pvp && window.__pvp.nav.id !== '');
await page.evaluate(() => { window.__pvp.settings.patch({ setupDone: true, menuTime: 'day' }); window.__pvp.nav.reset('play'); });
await page.waitForTimeout(1000);
for (const q of presets) {
  await page.evaluate((q) => window.__pvp.settings.patch({ quality: q }), q);
  for (const [id, name, x, y, z, yaw, pitch, time] of VIEWS) {
    const fps = await page.evaluate(async ([id, x, y, z, yaw, pitch, time]) => {
      const e = window.__pvp.engine;
      const m = await e.setMap(id);
      e.setTime(time);
      for (const el of document.body.children) if (el.tagName !== 'CANVAS') el.style.visibility = 'hidden';
      const v = x === null ? { x: m.view.x, y: m.view.y, z: m.view.z, yaw: m.view.yaw, pitch: m.view.pitch } : { x, y, z, yaw, pitch };
      if (x === null && y === 0 && z === 0 && pitch === 6) Object.assign(v, { x: m.spawns[0].x + 0.5, y: m.spawns[0].y + 1.62, z: m.spawns[0].z, yaw: m.spawns[0].yaw, pitch: 6 });
      window.__gfxCam?.();
      window.__gfxCam = e.on(() => {
        e.camera.position.set(v.x, v.y, v.z);
        e.camera.rotation.order = 'YXZ';
        e.camera.rotation.set((-v.pitch * Math.PI) / 180, Math.PI - (v.yaw * Math.PI) / 180, 0);
      });
      await new Promise((r) => setTimeout(r, 2500));
      return Math.round(e.fps);
    }, [id, x, y, z, yaw, pitch, time]);
    await page.screenshot({ path: `tests/screens/out/gfx-${id}-${name}-${q}.png` });
    console.log(`${q.padEnd(6)} ${id} ${name}: ${fps} FPS (headless)`);
  }
}
console.log('errors:', errors.length ? [...new Set(errors)].slice(0, 6) : 'none');
await fetch(`${API}/api/account/delete`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${user.token}` }, body: JSON.stringify({ password: 'screens-test-pass' }) });
await browser.close();
if (errors.length) process.exitCode = 1;
