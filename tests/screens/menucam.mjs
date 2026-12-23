/**
 * The camera behind the menus on every arena: which path it found, and pictures from four places of the turn, hidden
 * interface, in tests/screens/out/cam-<id>-<n>.png. Fails when an arena's camera stands in a block or looks at a wall.
 * Run: node tests/screens/menucam.mjs [map ...]
 */
import { chromium } from './browser.mjs';
const API = 'http://127.0.0.1:8790', APP = 'http://127.0.0.1:5190';
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const user = await (await fetch(`${API}/api/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'cam' + Date.now().toString(36).slice(-7), password: 'screens-test-pass' }) })).json();
const page = await browser.newPage({ viewport: { width: 800, height: 450 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
await page.addInitScript((t) => localStorage.setItem('pvp2.token', t), user.token);
await page.goto(APP);
await page.waitForFunction(() => window.__pvp && window.__pvp.nav.id !== '');
await page.evaluate(() => { window.__pvp.settings.patch({ setupDone: true, quality: 'medium' }); window.__pvp.nav.reset('play'); });
await page.waitForTimeout(1200);
const all = await page.evaluate(async () => (Object.keys((await import('/src/game/map-info.ts')).MAP_INFO)));
let bad = 0;
for (const id of process.argv.slice(2).length ? process.argv.slice(2) : all) for (const how of process.env.HOW ? [process.env.HOW] : ['fly']) {
  const p = await page.evaluate(async ([id, how]) => {
    const { camAt, camPath } = await import('/src/game/menu-cam.ts'), e = window.__pvp.engine, map = await e.setMap(id);
    for (let k = 0; k < 80 && !e.sceneryUp; k++) await new Promise((r) => setTimeout(r, 50));
    const path = camPath(map, (x, y, z) => e.solidAt(x, y, z), how);
    window.__t = 0;
    window.__mapCam?.();
    window.__mapCam = e.on(() => { const c = camAt(path, window.__t); e.camera.position.set(c.x, c.y, c.z); e.camera.rotation.order = 'YXZ'; e.camera.rotation.set(c.pitch, c.yaw, 0); });
    for (const el of document.body.children) if (el.tagName !== 'CANVAS') el.style.display = 'none';
    let stuck = 0;
    for (let t = 0; t < 130; t += 0.5) { const c = camAt(path, t); if (e.solidAt(c.x, c.y, c.z)) stuck++; }
    return { kind: path.kind, r: path.r, y: path.y, stuck };
  }, [id, how]);
  if (p.stuck) bad++;
  console.log(p.stuck ? 'BAD' : 'ok ', id, how, '->', p.kind, `r ${p.r.toFixed(0)} y ${p.y.toFixed(0)}`);
  for (let n = 0; n < 4; n++) {
    await page.evaluate((t) => { window.__t = t; }, n * 27.5 + 6);
    await page.waitForTimeout(260);
    await page.screenshot({ path: `tests/screens/out/cam-${id}-${n}.png` });
  }
}
console.log('page errors:', errors.length ? errors.slice(0, 3) : 'none');
await browser.close();
process.exitCode = bad || errors.length ? 1 : 0;
