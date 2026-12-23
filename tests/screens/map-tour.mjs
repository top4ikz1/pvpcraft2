/**
 * A tour of one arena in the game itself (section 18: "show me a screenshot of each"): the menu camera, spawn A, and
 * the places named for that map below, at 1280 x 720 with the interface hidden. Writes tests/screens/out/tour-<id>-<n>.png.
 * Needs the dev API (8790) and client (5190). Run: node tests/screens/map-tour.mjs <map>[,<map>...] [quality]
 */
import { chromium } from './browser.mjs';
const API = 'http://127.0.0.1:8790', APP = 'http://127.0.0.1:5190';
const ids = (process.argv[2] ?? 'petal_garden').split(',');
const quality = process.argv[3] ?? 'high';
// [name, x, y, z, yaw, pitch]: yaw 0 looks along +z, 90 along -x; pitch down is positive.
const STOPS = {
  sky_dojo: [['court', 32, 34, 20, 0, 12], ['gate', 32, 31, 24, 180, 0]],
  clockface: [['face', 32, 58, 14, 0, 62], ['hand', 24, 33, 26, 300, 10], ['under', 60, 14, 6, 45, -14]],
  great_stump: [['axe', 26, 29, 18, 25, 2], ['mushrooms', 38, 28.6, 28, 205, -6], ['top', 32, 52, 14, 0, 60]],
  colosseum: [['stage', 48, 20, 32, 0, 6], ['stands', 27, 25, 40, 300, 12]],
  sunken_oasis: [['pool', 48, 24, 36, 0, 14], ['dune', 66, 26, 32, 40, 14]],
  crystal_cavern: [['middle', 48, 17, 36, 0, 4], ['wall', 36, 15, 40, 80, -4], ['pool', 44, 18, 26, 45, 20]],
  giants_table: [['cake', 48, 28, 38, 0, 10], ['plate', 52, 29, 28, 325, 14], ['cheese', 40, 27, 34, 65, 4], ['room', 48, 34, 12, 0, -2]],
  grand_chess: [['knight', 58, 26, 36, 215, 2], ['queen', 38, 28, 40, 90, 4], ['board', 48, 56, 14, 0, 55]],
  broadside: [['deck', 44, 21, 40, 0, 6], ['planks', 48, 20, 52, 290, 14], ['stern', 44, 19.6, 48, 180, 2], ['side', 110, 24, 56, 90, 4]],
  stonewatch: [['keep', 56, 26, 42, 0, 6], ['walk', 28, 30, 50, 330, 8], ['tower', 40, 26, 26, 135, -6]],
  dragons_rest: [['skull', 66, 28, 24, 318, 2], ['front', 79, 28, 14, 0, 4], ['ribs', 85, 26.6, 50, 0, 0], ['hoard', 64, 28, 52, 0, 12], ['wing', 74, 34, 74, 220, 4]],
};
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const user = await (await fetch(`${API}/api/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'tour' + Date.now().toString(36).slice(-7), password: 'screens-test-pass' }) })).json();
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
await page.addInitScript(([t, q]) => { localStorage.setItem('pvp2.token', t); }, [user.token, quality]);
await page.goto(APP);
await page.waitForFunction(() => window.__pvp && window.__pvp.nav.id !== '');
await page.evaluate((q) => { window.__pvp.settings.patch({ setupDone: true, quality: q, menuTime: 'day' }); window.__pvp.nav.reset('play'); }, quality);
await page.waitForTimeout(1500);
for (const id of ids) {
const map = await page.evaluate(async (id) => {
  const m = await window.__pvp.engine.setMap(id);
  for (const el of document.body.children) if (el.tagName !== 'CANVAS') el.style.display = 'none';
  return { view: m.view, spawn: m.spawns[0], size: m.world.sx };
}, id);
const mid = map.size / 2, floor = map.spawn.y;
const stops = [
  ['menu', map.view.x, map.view.y, map.view.z, map.view.yaw, map.view.pitch],
  ['spawn', map.spawn.x + 0.5, map.spawn.y + 1.62, map.spawn.z, map.spawn.yaw, 4],
  // A map without its own places: the middle at eye height, and the whole ground from above.
  ...(STOPS[id] ?? [['middle', mid + 9, floor + 2.2, mid - 10, 110, 4], ['above', mid, floor + map.size * 0.5, mid - map.size * 0.36, 0, 58]]),
];
for (const [name, x, y, z, yaw, pitch] of stops) {
  await page.evaluate((show) => { for (const c of [window.__pvp.engine.clouds, window.__pvp.engine.cloud3d]) if (c) c.scale.setScalar(show ? 1 : 0.0001); }, name !== 'above'); // the camera is above them
  await page.evaluate(([x, y, z, yaw, pitch]) => {
    const e = window.__pvp.engine;
    window.__tourCam?.();
    window.__tourCam = e.on(() => {
      e.camera.position.set(x, y, z);
      e.camera.rotation.order = 'YXZ';
      e.camera.rotation.set((-pitch * Math.PI) / 180, Math.PI - (yaw * Math.PI) / 180, 0);
    });
  }, [x, y, z, yaw, pitch]);
  await page.waitForTimeout(1100);
  await page.screenshot({ path: `tests/screens/out/tour-${id}-${name}.png` });
  console.log('saved', id, name);
}
}
console.log('page errors:', errors.length ? errors.slice(0, 5) : 'none');
await fetch(`${API}/api/account/delete`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${user.token}` }, body: JSON.stringify({ password: 'screens-test-pass' }) });
await browser.close();
if (errors.length) process.exitCode = 1;
