/**
 * The lights on the night maps (owner 2026-12-17: "the lights on the dark map are way too bright"): the same eight
 * places on the four neon maps, with how much of each picture is burnt out (nearly white) and how bright it is on
 * average. Writes tests/screens/out/night-<tag>-<map>-<n>.png. Needs the dev API (8790) and client (5190).
 * Run: node tests/screens/night.mjs [tag] [quality]
 */
import { chromium } from 'playwright-core';
const API = 'http://127.0.0.1:8790', APP = 'http://127.0.0.1:5190';
const tag = process.argv[2] ?? 'now', quality = process.argv[3] ?? 'medium';
const VIEWS = [
  ['neon_park', 'spawn'], ['neon_park', 'view'],
  ['neon_crossing', 64, 44, 30, 0, 6], ['neon_crossing', 40, 41.6, 44, 90, 4],
  ['neon_districts', 75, 40, 31, 180, 12], ['neon_districts', 60, 28.6, 65, 315, 6],
  ['neon_rooftops', 32, 43, 16, 180, -10], ['neon_rooftops', 32, 50, 21, 0, 42],
];
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const user = await (await fetch(`${API}/api/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'ni' + Date.now().toString(36).slice(-7), password: 'screens-test-pass' }) })).json();
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
await page.addInitScript((t) => localStorage.setItem('pvp2.token', t), user.token);
await page.goto(APP);
await page.waitForFunction(() => window.__pvp && window.__pvp.nav.id !== '');
await page.evaluate((q) => { window.__pvp.settings.patch({ setupDone: true, tutorialDone: true, tips: false, quality: q }); window.__pvp.nav.reset('play'); }, quality);
await page.waitForTimeout(1000);
let worst = 0;
for (const [i, [id, x, y, z, yaw, pitch]] of VIEWS.entries()) {
  await page.evaluate(async ([id, x, y, z, yaw, pitch]) => {
    const e = window.__pvp.engine;
    const m = await e.setMap(id);
    e.setTime('night');
    for (const el of document.body.children) if (el.tagName !== 'CANVAS') el.style.visibility = 'hidden';
    const s = m.spawns[0];
    const v = x === 'view' ? m.view : x === 'spawn' ? { x: s.x + 0.5, y: s.y + 1.62, z: s.z, yaw: s.yaw, pitch: 6 } : { x, y, z, yaw, pitch };
    window.__cam?.();
    window.__cam = e.on(() => {
      e.camera.position.set(v.x, v.y, v.z);
      e.camera.rotation.order = 'YXZ';
      e.camera.rotation.set((-v.pitch * Math.PI) / 180, Math.PI - (v.yaw * Math.PI) / 180, 0);
    });
    await new Promise((r) => setTimeout(r, 2200));
  }, [id, x, y, z, yaw, pitch]);
  const shot = await page.screenshot({ path: `tests/screens/out/night-${tag}-${id}-${i}.png` });
  const r = await page.evaluate(async (b64) => {
    const im = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
    const c = new OffscreenCanvas(im.width, im.height), g = c.getContext('2d');
    g.drawImage(im, 0, 0);
    const d = g.getImageData(0, 0, im.width, im.height).data;
    let burnt = 0, sum = 0;
    for (let k = 0; k < d.length; k += 4) {
      const lo = Math.min(d[k], d[k + 1], d[k + 2]);
      if (lo > 225) burnt++;
      sum += 0.2126 * d[k] + 0.7152 * d[k + 1] + 0.0722 * d[k + 2];
    }
    return { burnt: (400 * burnt) / d.length, mean: (4 * sum) / d.length };
  }, shot.toString('base64'));
  worst = Math.max(worst, r.burnt);
  console.log(`${id} ${i}: burnt out ${r.burnt.toFixed(1)}%, average brightness ${r.mean.toFixed(0)}`);
}
console.log('errors:', errors.length ? errors.slice(0, 4) : 'none', '| worst burnt out:', worst.toFixed(1) + '%');
await fetch(`${API}/api/account/delete`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${user.token}` }, body: JSON.stringify({ password: 'screens-test-pass' }) });
await browser.close();
