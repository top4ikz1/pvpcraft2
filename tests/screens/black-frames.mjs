/**
 * No blank frames (found 2026-12-22): the automatic resolution steps cleared the picture after it was drawn, so every
 * step showed one black frame, a flicker on slow computers. In a bot duel (development build) this forces a step every
 * eight frames and reads the drawn picture back at the end of every frame. Also tries the Settings that rebuild the
 * drawing. Needs the dev API (8790) and client (5190). Run: node tests/screens/black-frames.mjs
 */
import { chromium } from 'playwright-core';
const API = 'http://127.0.0.1:8790', APP = 'http://127.0.0.1:5190';
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const res = await fetch(`${API}/api/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'blk' + Date.now().toString(36).slice(-7), password: 'screens-test-pass' }) });
const user = await res.json();
const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
const problems = [];
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) problems.push(what); };
await page.addInitScript((t) => localStorage.setItem('pvp2.token', t), user.token);
await page.goto(APP);
await page.waitForFunction(() => window.__pvp && window.__pvp.nav.id !== '', null, { timeout: 45000 });
await page.evaluate(() => { window.__pvp.settings.patch({ setupDone: true, tutorialDone: true, tips: false, quality: 'medium', autoLower: true }); window.__pvp.nav.reset('game', { mode: 'bot', level: 0, kit: 'sword', map: 'meadow_isle' }); });
await page.waitForFunction(() => window.__game && !document.querySelector('.ld'), null, { timeout: 40000 });
await page.waitForTimeout(1500);
/** Watch `n` frames; `poke(i)` runs before each. A frame is black when a row of points across the picture all are. */
const watch = (n, what) => page.evaluate(([n, what]) => new Promise((done) => {
  const e = window.__pvp.engine, s = window.__pvp.settings, gl = document.querySelector('canvas.gfx').getContext('webgl2');
  let i = 0, black = 0, steps = 0, was = e.governor;
  const px = new Uint8Array(4);
  const frame = () => {
    // Runs after the engine's own frame: the drawn picture is still there.
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    let lit = 0;
    for (let k = 1; k < 8; k++) {
      gl.readPixels(Math.floor((gl.drawingBufferWidth * k) / 8), Math.floor(gl.drawingBufferHeight * 0.7), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      if (px[0] + px[1] + px[2] > 12) lit++;
    }
    if (!lit) black++;
    if (e.governor !== was) { steps++; was = e.governor; }
    if (++i >= n) return done({ black, steps, frames: n });
    if (i % 8 === 0) {
      if (what === 'governor') { if (e.governor <= 0.56) { e.governor = 1; was = 1; } e.fps = 20; e.fpsT = 0.5; e.frames = 1; e.slowFor = 3; }
      else if (what === 'settings') s.patch([{ antiAlias: 'off' }, { antiAlias: '4x' }, { glow: 0.5 }, { glow: 0 }, { renderScale: 0.7 }, { renderScale: 1 }, { soften: 0.5 }, { soften: 0 }][(i / 8) % 8]);
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}), [n, what]);
let r = await watch(120, 'governor');
check(r.steps >= 5 && r.black === 0, `automatic resolution: ${r.black} black frames in ${r.frames} with ${r.steps} steps`);
r = await watch(100, 'settings');
check(r.black === 0, `changing the picture settings: ${r.black} black frames in ${r.frames}`);
console.log(problems.length ? `black-frames: ${problems.length} FAILED` : 'black-frames: all checks passed');
await browser.close();
process.exit(problems.length ? 1 : 0);
