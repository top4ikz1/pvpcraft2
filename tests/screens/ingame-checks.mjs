/**
 * Two in-game checks (2026-12-15):
 * 1. Going straight into a match from the home screen (what a page refresh does to rejoin a duel) leaves the camera
 *    at the player, not up in the menu's sky view (the menu world used to finish loading late and take the camera).
 * 2. Holding the scoreboard key (Tab) does not drop the frame rate (it used to redraw both heads every frame).
 * Needs the dev API (8790) and client (5190). Run: node tests/screens/ingame-checks.mjs
 */
import { chromium } from 'playwright-core';
const API = 'http://127.0.0.1:8790', APP = 'http://127.0.0.1:5190';
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const user = await (await fetch(`${API}/api/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'igc' + Date.now().toString(36).slice(-7), password: 'screens-test-pass' }) })).json();
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
await page.addInitScript((t) => localStorage.setItem('pvp2.token', t), user.token);
await page.goto(APP);
await page.waitForFunction(() => window.__pvp && window.__pvp.nav.id !== '');
await page.evaluate(() => window.__pvp.settings.patch({ setupDone: true, quality: 'low', menuMap: 'cloudstep' }));
let fail = 0;

// 1. Home, then straight into a duel in the same moment.
await page.evaluate(() => {
  const { nav } = window.__pvp;
  nav.reset('home');
  nav.go('game', { mode: 'bot', level: 0, map: 'meadow_isle', bot: 'none' });
});
await page.waitForTimeout(6000);
const cam = await page.evaluate(() => {
  const e = window.__pvp.engine, c = e.camera.position, m = e.map;
  return { cam: [c.x, c.y, c.z].map((v) => +v.toFixed(1)), map: m?.id, view: m ? [m.view.x, m.view.y, m.view.z] : null, spawn: m ? [m.spawns[0].x, m.spawns[0].y, m.spawns[0].z] : null };
});
const d = Math.hypot(cam.cam[0] - cam.spawn[0], cam.cam[1] - cam.spawn[1] - 1.6, cam.cam[2] - cam.spawn[2]);
console.log(`camera ${JSON.stringify(cam)} -> ${d.toFixed(1)} blocks from the player's eye`);
if (cam.map !== 'meadow_isle' || d > 3) { console.log('FAIL: the camera is not at the player'); fail++; }
await page.screenshot({ path: 'tests/screens/out/ingame-rejoin-camera.png' });

// 2. Frame rate with the scoreboard open and closed.
await page.mouse.click(480, 270);
await page.waitForTimeout(1500);
const fpsOver = async (ms) => page.evaluate((ms) => new Promise((r) => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < ms) requestAnimationFrame(f); else r(Math.round((n * 1000) / (performance.now() - t0))); }; requestAnimationFrame(f); }), ms);
const closed = await fpsOver(4000);
// Keys count only while the mouse is captured (pointer lock), which a headless browser cannot do: open the
// scoreboard through the same handler the Tab key calls.
const board = (on) => page.evaluate((on) => window.__game.input.onScoreboard?.(on), on);
await board(true);
await page.waitForTimeout(300);
const open = await fpsOver(4000);
const shown = await page.evaluate(() => document.querySelector('.board.on') !== null);
await page.screenshot({ path: 'tests/screens/out/ingame-scoreboard.png' });
await board(false);
console.log(`frame rate: scoreboard closed ${closed} FPS, open ${open} FPS (board shown: ${shown})`);
if (!shown) { console.log('FAIL: the scoreboard did not open'); fail++; }
if (open < closed * 0.85) { console.log('FAIL: the scoreboard costs frame rate'); fail++; }

console.log('errors:', errors.length ? errors : 'none');
await fetch(`${API}/api/account/delete`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${user.token}` }, body: JSON.stringify({ password: 'screens-test-pass' }) });
await browser.close();
if (fail || errors.length) process.exitCode = 1;
