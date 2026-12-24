/**
 * Chromebook performance check (spec section 4): plays a bot duel on the Low preset at 1366x768 while Chrome's CPU
 * throttling slows this PC down, and records every frame. There is no Chromebook here, so this emulates a slow CPU
 * only; the graphics card is this PC's, so draw calls and triangles per frame are reported as the graphics load.
 *
 * "Busy time" is how long the page worked on a frame: the frame callbacks (game, 3D drawing), then layout and paint,
 * until the next task can run. 60 FPS needs it under 16.7 ms on every frame.
 *
 * Needs the dev API (8790) and dev client (5190). Run: node tests/perf/fps.mjs [rates, default 1,4,6] [seconds]
 * Optional: KIT=fireball, MAP=stonewatch (default: the bot duel's own pick) and QUALITY=medium (default low; medium and high also
 * draw the scenery around the arena), PACK=heavy (effect pack, default clean), CROWD=team3 or CROWD=last with SIZE=12
 * or SHAPE=2x6 (teams x players, for CROWD=ctf, bedquick, bedfull) (a match of more than two: every bot thinks and is drawn here, and nobody dies, so all of them stay to the end).
 */
import { chromium } from '../screens/browser.mjs';
const API = 'http://127.0.0.1:8790', APP = 'http://127.0.0.1:5190';
const RATES = (process.argv[2] ?? '1,4,6').split(',').map(Number);
const SECONDS = Number(process.argv[3] ?? 25);
const MAP = process.env.MAP ?? '', QUALITY = process.env.QUALITY ?? 'low', PACK = process.env.PACK ?? 'clean', CROWD = process.env.CROWD ?? '', SIZE = Number(process.env.SIZE ?? 0);
const SHAPE = process.env.SHAPE ? { teams: Number(process.env.SHAPE.split('x')[0]), per: Number(process.env.SHAPE.split('x')[1]) } : null;
console.log(`map: ${MAP || 'default'}, quality: ${QUALITY}, effects: ${PACK}${CROWD ? `, ${CROWD} with ${SHAPE ? `${SHAPE.teams} x ${SHAPE.per}` : SIZE || 'its usual number of'} players` : ''}`);
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const j = await (await fetch(`${API}/api/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'perf' + Date.now().toString(36).slice(-6), password: 'perf-test-pass' }) })).json();
const gpu = await (async () => {
  const p = await browser.newPage();
  const r = await p.evaluate(() => { const gl = document.createElement('canvas').getContext('webgl2'); const e = gl?.getExtension('WEBGL_debug_renderer_info'); return e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : 'unknown'; });
  await p.close();
  return r;
})();
console.log(`graphics: ${gpu}`);
const rows = [];
for (const rate of RATES) {
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript((k) => { window.__kit = k; }, process.env.KIT ?? '');
  await page.addInitScript((t) => {
    localStorage.setItem('pvp2.token', t);
    window.__frames = []; window.__busy = []; window.__draw = [];
    let last = 0, t0 = 0;
    const ch = new MessageChannel();
    ch.port1.onmessage = () => window.__busy.push(performance.now() - t0);
    const tick = (now) => {
      requestAnimationFrame(tick);
      if (last) window.__frames.push(now - last);
      last = now;
      t0 = performance.now();
      ch.port2.postMessage(0);
      // Draw calls and triangles of the whole previous frame (the engine draws the world, then the hand view).
      const r = window.__pvp?.engine?.renderer;
      if (r) {
        if (r.info.autoReset) r.info.autoReset = false;
        else window.__draw.push([r.info.render.calls, r.info.render.triangles]);
        r.info.reset();
      }
    };
    requestAnimationFrame(tick);
  }, j.token);
  await page.goto(APP);
  await page.waitForFunction(() => window.__pvp && window.__pvp.nav.id !== '');
  await page.evaluate(([map, q, pack, crowd, size, shape]) => {
    const s = window.__pvp.settings;
    s.set('setupDone', true); s.set('quality', q); s.set('renderScale', 1); s.set('fxPack', pack);
    window.__pvp.nav.reset('home');
    window.__pvp.nav.go('game', { mode: 'bot', level: 1, ...(window.__kit ? { kit: window.__kit } : {}), ...(map ? { map } : {}), ...(crowd ? { crowd, ...(size ? { size } : {}), ...(shape ? { shape } : {}) } : {}) });
  }, [MAP, QUALITY, PACK, CROWD, SIZE, SHAPE]);
  await page.waitForSelector('.gover.on .resume');
  await page.click('.gover.on .resume');
  await page.waitForTimeout(300);
  if (!(await page.evaluate(() => window.__game.input.locked))) await page.evaluate(() => { const g = window.__game; g.input.locked = true; g.input.onLock('locked'); });
  if (CROWD) await page.evaluate(() => window.__game.host.duel.mods.who.forEach((w) => { w.god = true; }));
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate });
  await page.waitForTimeout(6000); // countdown, and the governor settles
  await page.evaluate(() => { window.__frames.length = 0; window.__busy.length = 0; window.__draw.length = 0; });
  // The player is steered from inside the page (aim, walk in, swing at full charge), so the test does not reach into
  // the page during the measurement and its own work is not counted as the game's.
  await page.evaluate(() => {
    let w = false;
    const key = (type) => document.dispatchEvent(new KeyboardEvent(type, { code: 'KeyW', key: 'w', bubbles: true }));
    const click = () => { for (const type of ['mousedown', 'mouseup']) document.dispatchEvent(new MouseEvent(type, { button: 0, bubbles: true })); };
    window.__auto = setInterval(() => {
      const g = window.__game;
      if (!g || window.__pvp.nav.id !== 'game') return;
      const me = g.host.self(), o = g.host.pose(1);
      const dx = o.x - me.x, dz = o.z - me.z, dy = o.y + 1.2 - (me.y + 1.62), dist = Math.hypot(dx, dz);
      g.input.yaw = (-Math.atan2(dx, dz) * 180) / Math.PI;
      g.input.pitch = (-Math.atan2(dy, Math.max(0.1, dist)) * 180) / Math.PI;
      const fight = g.host.duel.phase === 'fight';
      if (fight && dist > 2.4 && !w) { key('keydown'); w = true; }
      else if ((!fight || dist <= 2.4) && w) { key('keyup'); w = false; }
      if (fight && dist < 3.2 && me.attackTicker >= 12) click();
    }, 100);
  });
  await page.waitForTimeout(SECONDS * 1000);
  const res = await page.evaluate(() => {
    const f = window.__frames.slice();
    const b = window.__busy.slice().sort((x, y) => x - y);
    const total = f.reduce((x, y) => x + y, 0);
    const pct = (a, p) => a[Math.min(a.length - 1, Math.floor(a.length * p))];
    const d = window.__draw;
    return {
      frames: f.length, fps: (f.length / total) * 1000, median: pct(b, 0.5), p95: pct(b, 0.95), p99: pct(b, 0.99), max: b[b.length - 1],
      slow: b.filter((x) => x > 16.7).length / b.length, governor: window.__pvp.engine.governor,
      calls: d.reduce((x, y) => x + y[0], 0) / Math.max(1, d.length), tris: d.reduce((x, y) => x + y[1], 0) / Math.max(1, d.length),
      pixels: `${window.__pvp.engine.renderer.domElement.width}x${window.__pvp.engine.renderer.domElement.height}`,
      score: window.__game?.host?.duel?.score?.join('-') ?? window.__pvp.nav.id,
    };
  });
  rows.push({ rate, ...res, errors: errors.length });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  await page.close();
}
await browser.close();
console.log('');
console.log('CPU slowdown | frames | page FPS | busy median ms | busy 95% ms | busy 99% ms | busy max ms | busy over 16.7 ms | governor | drawn at | draw calls | triangles | score (me-bot)');
for (const r of rows) {
  console.log([
    `${r.rate}x`.padEnd(12), String(r.frames).padStart(6), r.fps.toFixed(0).padStart(8), r.median.toFixed(1).padStart(14), r.p95.toFixed(1).padStart(11),
    r.p99.toFixed(1).padStart(11), r.max.toFixed(1).padStart(11), `${(r.slow * 100).toFixed(1)}%`.padStart(17), `${Math.round(r.governor * 100)}%`.padStart(8),
    r.pixels.padStart(8), String(Math.round(r.calls)).padStart(10), String(Math.round(r.tris)).padStart(9), r.score,
  ].join(' | '));
}
if (rows.some((r) => r.errors)) { console.log('page errors during the run'); process.exitCode = 1; }
