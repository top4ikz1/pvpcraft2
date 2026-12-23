/**
 * Smooth edges (owner 2026-12-17: "fix the anti aliasing and make it so that we can control it because right now u can
 * see the pixels in the game like the outlines of blocks"): the same places with each choice, close crops blown up
 * three times, and how jagged the picture is (steps between neighbour pixels that no softer pixel sits between). Also
 * checks that old saves with the on/off switch open with the new choices. Writes tests/screens/out/edges-*.png.
 * Needs the dev API (8790) and client (5190). Run: node tests/screens/edges.mjs
 */
import { chromium } from './browser.mjs';
const API = 'http://127.0.0.1:8790', APP = 'http://127.0.0.1:5190';
const WAYS = [
  ['off', { antiAlias: 'off', texSmooth: 'crisp', soften: 0 }],
  ['soften', { antiAlias: 'off', texSmooth: 'crisp', soften: 1 }],
  ['4x-crisp', { antiAlias: '4x', texSmooth: 'crisp', soften: 0 }],
  ['4x-smooth', { antiAlias: '4x', texSmooth: 'smooth', soften: 0 }],
  ['8x-smooth-soften', { antiAlias: '8x', texSmooth: 'smooth', soften: 0.3 }],
];
// [map, x, y, z, yaw, pitch] or the map's own menu view.
const VIEWS = [['petal_garden', 32, 32.6, 29, 20, 6], ['broadside', 44, 21, 40, 0, 6], ['krakens_cove', 51, 38, 39, 125, 14]];
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const user = await (await fetch(`${API}/api/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'ed' + Date.now().toString(36).slice(-7), password: 'screens-test-pass' }) })).json();
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error' || (/THREE\.|GL_INVALID|shader/i.test(m.text()) && !(/Program Info Log:/.test(m.text()) && !/\berror\b/i.test(m.text())))) errors.push(m.text().slice(0, 400)); });
await page.addInitScript((t) => localStorage.setItem('pvp2.token', t), user.token);
await page.goto(APP);
await page.waitForFunction(() => window.__pvp && window.__pvp.nav.id !== '');
await page.evaluate(() => { window.__pvp.settings.patch({ setupDone: true, tutorialDone: true, tips: false, quality: 'medium', waving: false, clouds: 'off' }); window.__pvp.nav.reset('home'); });
await page.waitForTimeout(1500);
const fails = [];
const old = await page.evaluate(() => {
  const s = window.__pvp.settings;
  const keep = { antiAlias: s.s.antiAlias };
  s.importFrom({ quality: 'high', antiAlias: true });
  const r = [s.s.antiAlias, s.s.texSmooth, s.s.soften];
  s.patch({ quality: 'medium', ...keep });
  return r;
});
if (typeof old[0] !== 'string') fails.push(`an old save opened as ${JSON.stringify(old)}`);
await page.evaluate(() => window.__pvp.settings.patch({ waving: false, clouds: 'off' }));
await page.screenshot({ path: 'tests/screens/out/edges-home.png' });
const jag = {};
for (const [name, set] of WAYS) {
  await page.evaluate((s) => window.__pvp.settings.patch(s), set);
  for (const [id, x, y, z, yaw, pitch] of VIEWS) {
    await page.evaluate(async ([id, x, y, z, yaw, pitch]) => {
      const e = window.__pvp.engine;
      await e.setMap(id);
      for (const el of document.body.children) if (el.tagName !== 'CANVAS') el.style.visibility = 'hidden';
      window.__cam?.();
      window.__cam = e.on(() => {
        e.camera.position.set(x, y, z);
        e.camera.rotation.order = 'YXZ';
        e.camera.rotation.set((-pitch * Math.PI) / 180, Math.PI - (yaw * Math.PI) / 180, 0);
      });
      await new Promise((r) => setTimeout(r, 3500));
    }, [id, x, y, z, yaw, pitch]);
    const shot = await page.screenshot({ path: `tests/screens/out/edges-${id}-${name}.png` });
    const r = await page.evaluate(async (b64) => {
      const im = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
      const c = new OffscreenCanvas(im.width, im.height), g = c.getContext('2d');
      g.drawImage(im, 0, 0);
      const d = g.getImageData(0, 0, im.width, im.height).data, w = im.width;
      const L = (i) => 0.3 * d[i * 4] + 0.59 * d[i * 4 + 1] + 0.11 * d[i * 4 + 2];
      let hard = 0;
      for (let y = 1; y < im.height - 1; y++) for (let x = 2; x < w - 2; x++) {
        if (x > 380 && x < 600) continue; // the character stands there
        const i = y * w + x, a = L(i - 1), b = L(i), e = L(i + 1), f = L(i - 2);
        if (Math.abs(b - a) > 24 && Math.abs(e - b) < 4 && Math.abs(a - f) < 4) hard++;
      }
      return hard;
    }, shot.toString('base64'));
    (jag[id] ??= {})[name] = r;
  }
}
for (const [id, o] of Object.entries(jag)) {
  console.log(id, Object.entries(o).map(([k, v]) => `${k}: ${v} hard steps`).join(' | '));
  if (o['4x-smooth'] > o['off'] * 0.6) fails.push(`${id}: smooth edges left ${o['4x-smooth']} hard steps of ${o['off']}`);
}
console.log('errors:', errors.length ? [...new Set(errors)].slice(0, 6) : 'none');
for (const f of fails) console.log('FAIL', f);
console.log(fails.length || errors.length ? 'edges: FAILED' : 'edges: all checks passed');
await fetch(`${API}/api/account/delete`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${user.token}` }, body: JSON.stringify({ password: 'screens-test-pass' }) });
await browser.close();
if (errors.length || fails.length) process.exitCode = 1;
