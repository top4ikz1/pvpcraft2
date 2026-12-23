/**
 * In-game pictures of each duel arena (section 18: "show me a screenshot of each"), taken from the map's own menu
 * camera with the interface hidden, and what a player sees standing on spawn A. Writes tests/screens/out/map-<id>.png
 * (2560 x 1440 drawn at one and a half times that, everything on its highest) and spawn-<id>.png;
 * tools/make_map_cards.py turns the map shots into the loading screens and the cards. NOSPAWN=1 leaves the second out. Needs the dev API (8790) and client (5190).
 * Run: node tests/screens/maps.mjs [map ...]
 */
import { chromium } from './browser.mjs';
const API = 'http://127.0.0.1:8790', APP = 'http://127.0.0.1:5190';
const maps = process.argv.slice(2).length ? process.argv.slice(2) : ['sky_dojo', 'stonewatch', 'colosseum'];
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const res = await fetch(`${API}/api/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'maps' + Date.now().toString(36).slice(-7), password: 'screens-test-pass' }) });
const user = await res.json();
const page = await browser.newPage({ viewport: { width: 2560, height: 1440 }, deviceScaleFactor: 1.5 });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
await page.addInitScript((t) => localStorage.setItem('pvp2.token', t), user.token);
await page.goto(APP);
await page.waitForFunction(() => window.__pvp && window.__pvp.nav.id !== '');
await page.evaluate(() => { window.__pvp.settings.patch({ setupDone: true, quality: 'ultra', menuTime: 'day', renderScale: 1, showFps: false }); window.__pvp.nav.reset('play'); });
await page.waitForTimeout(1500);
for (const [id, shot] of maps.flatMap((m) => (process.env.NOSPAWN ? [[m, 'map']] : [[m, 'map'], [m, 'spawn']]))) {
  await page.evaluate(async ([id, shot]) => {
    const e = window.__pvp.engine;
    const map = await e.setMap(id);
    window.__mapCam?.();
    const s = map.spawns[0];
    const v = shot === 'map' ? map.view : { x: s.x + 0.5, y: s.y + 1.62, z: s.z, yaw: s.yaw, pitch: 4 };
    // Runs after the menu drift, so this camera wins.
    window.__mapCam = e.on(() => {
      e.camera.position.set(v.x, v.y, v.z);
      e.camera.rotation.order = 'YXZ';
      e.camera.rotation.set((-v.pitch * Math.PI) / 180, Math.PI - (v.yaw * Math.PI) / 180, 0);
    });
    for (const el of document.body.children) if (el.tagName !== 'CANVAS') el.style.display = 'none'; // also takes the menu character out: it is drawn where its box is
  }, [id, shot]);
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `tests/screens/out/${shot}-${id}.png` });
  console.log('saved', shot, id);
}
console.log('page errors:', errors.length ? errors.slice(0, 5) : 'none');
await browser.close();
if (errors.length) process.exitCode = 1;
