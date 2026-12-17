/**
 * A tour of one arena in the game itself (section 18: "show me a screenshot of each"): the menu camera, spawn A, and
 * the places named for that map below, at 1280 x 720 with the interface hidden. Writes tests/screens/out/tour-<id>-<n>.png.
 * Needs the dev API (8790) and client (5190). Run: node tests/screens/map-tour.mjs <map> [quality]
 */
import { chromium } from 'playwright-core';
const API = 'http://127.0.0.1:8790', APP = 'http://127.0.0.1:5190';
const id = process.argv[2] ?? 'cloudstep';
const quality = process.argv[3] ?? 'high';
// [name, x, y, z, yaw, pitch]: yaw 0 looks along +z, 90 along -x; pitch down is positive.
const STOPS = {
  cloudstep: [
    ['shrine', 50, 41, 35, 0, 12], ['hill', 56, 44, 20, 40, 14], ['tower', 66, 52, 31, 330, 28], ['stair', 64.6, 43.4, 29.4, 300, -22], ['cave', 58.5, 36, 30.5, 270, 4],
    ['crypt', 50.5, 29.6, 46, 0, 6], ['grove', 46, 38, 22, 120, 8], ['bridge', 28, 37, 46.5, 90, 6], ['side', 50, 64, -10, 0, 30],
  ],
  frostforge: [
    ['bridge', 50, 35, 39, 0, 8], ['rift', 14, 40, 50, 270, 22], ['glacier', 50, 36, 20, 300, 10], ['icecave', 63.5, 32.6, 31.5, 270, 2],
    ['crag', 53, 40, 47, 112, 16], ['lavatube', 36.5, 32.6, 31.5, 90, 2], ['smelter', 41, 34, 28, 185, 6], ['hearth', 38.5, 32.6, 19.5, 170, 6],
    ['sidebridge', 27.5, 34, 36, 0, 14],
  ],
  vine_court: [
    ['pyramid', 50, 37, 24, 0, 6], ['top', 50.5, 41.6, 47.5, 180, 16], ['chamber', 46.5, 32.6, 49.5, 270, 4], ['crypt', 46.5, 28.6, 48.5, 300, 4],
    ['court', 60, 40, 18, 305, 28], ['courtin', 66.5, 29.6, 33.5, 200, 2], ['tunnel', 73.5, 28.4, 37, 0, 2],
    ['terrace', 42, 38, 16, 45, 14], ['hut', 27.5, 35.6, 24.5, 270, 4], ['wall', 50, 50, -10, 0, 30],
  ],
  twin_spires: [
    ['spire', 61, 46, 20, 295, 12], ['grove', 62, 44, 42, 135, 10], ['stair', 77.5, 41.8, 29.5, 250, -58], ['deck', 77.5, 58.6, 28, 15, 20],
    ['walkway', 76.5, 58.6, 40, 0, 8], ['temple', 64, 49, 44, 0, 28], ['bowl', 64, 38.6, 60.5, 0, 4], ['bridges', 47, 46, 33, 27, 12],
    ['side', 44, 50, 64, 90, 18], ['cave', 30.5, 43.6, 58.5, 90, 2], ['falls', 22.5, 34, 90, 180, -12],
  ],
  neon_crossing: [
    ['avenue', 64, 44, 30, 0, 6], ['bridge', 60, 44, 58, 270, 10], ['quay', 45, 38.6, 57, 270, 2], ['footbridge', 36, 48, 53, 45, 24],
    ['arcade', 52, 44, 44, 90, 8], ['arcadein', 40, 41.6, 44, 90, 4], ['upstairs', 38, 47.6, 46, 90, 4], ['roof', 36, 52.6, 38, 0, 8],
    ['yard', 77, 47, 33, 315, 16], ['park', 52, 46, 18, 90, 14], ['metro', 89.5, 43, 8, 0, 20], ['passage', 89, 30.6, 28, 0, 2],
    ['station', 31.5, 30.6, 61.5, 270, 4], ['side', 64, 66, -26, 0, 30],
  ],
  jungle_gates: [
    ['fort', 75, 38, 19, 0, 14], ['gate', 75, 36, 47, 180, 6], ['wall', 62.5, 37.6, 18.5, 340, 12], ['village', 51, 38, 39, 125, 14],
    ['hut', 25, 35.6, 46.5, 180, 4], ['walkway', 37, 35.6, 43.5, 90, 4], ['cave', 91, 33, 30.5, 285, 2], ['chamber', 109, 33, 35, 270, 8],
    ['hilltop', 104, 44, 26, 30, 14], ['treehouse', 33, 40.6, 61, 285, 6], ['shrine', 56, 35, 51, 180, 14], ['causeway', 75, 33.6, 39, 0, 2],
    ['temple', 75, 45, 73, 180, 12], ['hall', 70.5, 32.6, 70.5, 315, 6], ['crypt', 67.5, 27.6, 67.5, 315, 6], ['tunnel', 99, 26.6, 57, 50, 4],
    ['side', 75, 78, -34, 0, 30],
  ],
  neon_districts: [
    ['square', 75, 40, 31, 180, 12], ['station', 64, 36.6, 14.5, 270, 4], ['billboard', 75, 44, 34, 180, 6], ['downtown', 53.5, 37, 33.5, 135, -14],
    ['lobby', 33, 36.6, 27, 135, 6], ['skybridge', 36.5, 44.6, 21.5, 270, 4], ['towerroof', 33.5, 59, 27.5, 315, 14], ['hotelroof', 24, 44.6, 41, 315, 14],
    ['market', 100.5, 36.6, 20.5, 270, 4], ['shop', 111, 36.6, 12.5, 0, 6], ['docks', 96, 46, 53, 285, 14], ['ship', 124.5, 41.6, 58, 180, 16],
    ['park', 34, 40, 66, 135, 12], ['nightmarket', 62, 37.5, 63, 180, 8], ['club', 82.5, 36.6, 51, 270, 6], ['avenue', 75, 38, 39, 0, 4],
    ['boulevard', 50, 38, 69, 270, 4], ['railway', 24, 43.6, 73.5, 270, 4], ['rstation', 65, 43.6, 69.5, 270, 4], ['subway', 60, 28.6, 65, 315, 6],
    ['tunnel', 58.5, 28.6, 40, 0, 2], ['side', 75, 84, -38, 0, 30],
  ],
  blossom_shrine: [
    ['yard', 32, 33, 7, 0, 10], ['pavilion', 38, 34, 22, 25, 8], ['inside', 29.5, 32.6, 29.5, 315, 2], ['pond', 27, 37, 24.5, 115, 28],
    ['bridge', 21, 31.5, 16.5, 350, 6], ['falls', 0, 34, 34, 222, 10], ['terrace', 36.5, 38, 19, 227, 20], ['teahouse', 45.5, 32.6, 14.5, 116, 4],
    ['grotto', 44.5, 29.6, 17.5, 180, 4], ['garden', 37, 35, 33, 229, 28], ['grove', 29.5, 35, 13.5, 125, 16], ['side', 32, 50, -12, 0, 30],
  ],
  snowfall_yard: [
    ['yard', 32, 36, 5, 0, 14], ['square', 25.5, 34, 31.5, 270, 10], ['stalls', 38, 36, 31, 190, 22], ['stair', 17, 34, 31.5, 270, 30],
    ['cellar', 30.5, 26.6, 29.5, 315, 4], ['cabin', 28, 37, 7, 52, 14], ['cabinin', 20.5, 32.6, 15.5, 163, 6], ['loft', 19.5, 36.6, 16.5, 180, 20],
    ['tower', 36, 38, 19, 227, -8], ['lookout', 44.5, 43.6, 12, 32, 20], ['smithy', 43.5, 33.5, 29, 180, 10], ['side', 32, 52, -12, 0, 30],
  ],
  neon_rooftops: [
    ['roof', 32, 56, 24, 180, 50], ['billboard', 32, 43, 16, 180, -10], ['catwalk', 31, 47, 17, 60, 40], ['helipad', 32, 50, 21, 0, 42],
    ['middle', 27, 39.6, 27, 315, 6], ['sign', 11, 42, 42, 180, 8], ['fireescape', 23, 46, 10, 45, 18], ['tallroof', 12, 48.5, 14, 315, 15],
    ['tank', 14, 48, 14, 35, -12], ['hut', 36, 43, 16, 212, 4], ['stair', 38.5, 42.6, 11.5, 180, 40], ['penthouse', 27, 37.6, 9, 330, 4],
    ['side', 32, 62, -14, 0, 30],
  ],
  meadow_isle: [
    ['mound', 32, 32.6, 29, 0, 4], ['pond', 30, 33, 22, 62, 20], ['falls', 2, 30, 34, 234, 15], ['knoll', 42.5, 31.6, 24, 33, 6],
    ['side', 32, 46, -6, 0, 30],
  ],
  cinder_knoll: [
    ['knoll', 32, 32.6, 29, 0, 4], ['lava', 28, 34, 18, 50, 30], ['lavafall', 2, 32, 30, 232, 15], ['ice', 35, 32, 20, 321, 25],
    ['drift', 45.5, 31.6, 26, 44, 4], ['side', 32, 46, -6, 0, 30],
  ],
  moss_hollow: [
    ['hollow', 48, 34, 37, 0, 30], ['mosaic', 48, 42, 40, 0, 60], ['pool', 42, 34, 33, 41, 25], ['ridge', 68, 34.6, 38, 42, 6],
    ['cliff', 10, 30, 40, 306, 15], ['pyramid', 20, 36, 50, 77, 0], ['side', 48, 54, -2, 0, 30],
  ],
  neon_park: [
    ['plaza', 48, 36, 40, 0, 25], ['walk', 51, 32, 34, 345, 10], ['pool', 60, 34, 30, 326, 25], ['mound', 34, 34.6, 37, 337, 6],
    ['edge', 8, 30, 30, 305, 12], ['skyline', 30, 33, 20, 135, -2], ['side', 48, 54, -2, 0, 30],
  ],
  highland_isle: [
    ['pond', 62, 35, 38, 41, 22], ['ridge', 64, 34.6, 58, 0, 4], ['hill', 86, 36.6, 50, 29, 6], ['falls', 8, 32, 72, 231, 15],
    ['rim', 50, 35, 24, 49, 8], ['side', 64, 62, -4, 0, 30],
  ],
  glacier_flats: [
    ['dome', 64, 35.6, 60, 0, 4], ['fissure', 80, 37, 50, 304, 22], ['lavafall', 118, 34, 48, 49, 15], ['lake', 76, 36, 38, 318, 25],
    ['drift', 46, 34.6, 37, 337, 4], ['side', 64, 62, -4, 0, 30],
  ],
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
const map = await page.evaluate(async (id) => {
  const m = await window.__pvp.engine.setMap(id);
  for (const el of document.body.children) if (el.tagName !== 'CANVAS') el.style.visibility = 'hidden';
  return { view: m.view, spawn: m.spawns[0] };
}, id);
const stops = [
  ['menu', map.view.x, map.view.y, map.view.z, map.view.yaw, map.view.pitch],
  ['spawn', map.spawn.x + 0.5, map.spawn.y + 1.62, map.spawn.z, map.spawn.yaw, 4],
  ...(STOPS[id] ?? []),
];
for (const [name, x, y, z, yaw, pitch] of stops) {
  await page.evaluate(([x, y, z, yaw, pitch]) => {
    const e = window.__pvp.engine;
    window.__tourCam?.();
    window.__tourCam = e.on(() => {
      e.camera.position.set(x, y, z);
      e.camera.rotation.order = 'YXZ';
      e.camera.rotation.set((-pitch * Math.PI) / 180, Math.PI - (yaw * Math.PI) / 180, 0);
    });
  }, [x, y, z, yaw, pitch]);
  await page.waitForTimeout(1800);
  await page.screenshot({ path: `tests/screens/out/tour-${id}-${name}.png` });
  console.log('saved', name);
}
console.log('page errors:', errors.length ? errors.slice(0, 5) : 'none');
await fetch(`${API}/api/account/delete`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${user.token}` }, body: JSON.stringify({ password: 'screens-test-pass' }) });
await browser.close();
if (errors.length) process.exitCode = 1;
