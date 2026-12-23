/**
 * The shield and walls (owner 2026-12-22: "they or u can still hit them THRU the shield" and "when u go to like a block
 * and keep on going into it ur player like bugs").
 *   1. A bot duel, stopped in time: the other player's shield and mine at every tick of the raise. It must look up only
 *      from the tick it blocks (5), and its sound comes then. Pictures: tests/screens/out/shield-<tick>.png.
 *   2. An online match on the dev server: one player walks into a wall for five seconds and their view must stand still.
 *   3. In the same match: how long after the holder's own screen the other one shows the shield up.
 * Hits on a raised shield over the network: shared/test/netcode.test.ts and tests/online/online.test.ts.
 * Needs the dev API (8790) and client (5190). Run: node tests/screens/shield.mjs [online]   (online: only parts 2 and 3)
 */
import { chromium } from './browser.mjs';
const API = 'http://127.0.0.1:8790', APP = 'http://127.0.0.1:5190';
const OUT = new URL('./out/', import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1');
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const problems = [], errors = [];
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${what}`); if (!ok) problems.push(what); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function player(name, view = { width: 960, height: 540 }) {
  const res = await fetch(`${API}/api/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: name + Date.now().toString(36).slice(-6), password: 'screens-test-pass' }) });
  const user = await res.json();
  const page = await (await browser.newContext({ viewport: view })).newPage();
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript((t) => localStorage.setItem('pvp2.token', t), user.token);
  await page.goto(APP);
  await page.waitForFunction(() => window.__pvp && window.__pvp.nav.id !== '');
  await page.evaluate(() => window.__pvp.settings.patch({ setupDone: true, tutorialDone: true, tips: false, quality: 'low' }));
  return page;
}
async function play(page) {
  await page.waitForFunction(() => !!window.__game, null, { timeout: 30000 });
  await sleep(1200);
  await page.click('.gover .resume', { timeout: 4000 }).catch(() => {});
  await page.evaluate(() => { const g = window.__game; if (!g.input.locked) { g.input.locked = true; g.input.onLock('locked'); } });
  await page.waitForFunction(() => window.__game.host.duel.phase === 'fight', null, { timeout: 40000 });
}

// ------------------------------------------------------------------ 1. every tick of the raise
if (!process.argv.includes('online')) {
  const page = await player('shd');
  await page.evaluate(() => window.__pvp.nav.reset('game', { mode: 'bot', level: 0, kit: 'axe_shield', map: 'harvest_field' }));
  await play(page);
  // Time stands still; the other player 2.6 blocks in front of me, facing me. The left arm's angle tells how far up it is.
  await page.evaluate(() => {
    const g = window.__game, h = g.host, me = h.self(), p = h.duel.players[1];
    h.paused = true;
    const r = (me.yaw * Math.PI) / 180;
    Object.assign(p, { x: me.x - Math.sin(r) * 2.6, y: me.y, z: me.z + Math.cos(r) * 2.6, yaw: me.yaw + 180, pitch: 0, vx: 0, vy: 0, vz: 0, using: 'none', useTicks: 0 });
    h.snapPrev();
    g.input.yaw = me.yaw;
    g.input.pitch = 5;
  });
  await sleep(500);
  const arm = () => page.evaluate(() => {
    let x = null;
    window.__pvp.engine.dynamic.traverse((o) => { if (o.isGroup && o.scale.x > 0.05 && o.scale.x < 0.07 && x === null) x = Math.min(...o.children.filter((c) => c.isGroup && Math.abs(Math.abs(c.position.x) - 5) < 0.6).map((c) => c.rotation.x)); });
    return x;
  });
  const down = await arm(), at = [];
  for (let k = 0; k <= 5; k++) {
    await page.evaluate((k) => {
      const h = window.__game.host, [me, p] = h.duel.players;
      for (const q of [p, me]) Object.assign(q, { using: 'shield', useOff: true, useTicks: k });
      h.onTick({ swung: false });
      h.onTick({ swung: false });
    }, k);
    await sleep(450);
    at.push(await arm());
    await page.screenshot({ path: `${OUT}shield-${k}.png` });
  }
  const share = at.map((a) => (a - down) / (at[5] - down));
  console.log('how far up the arm is, ticks 0 to 5:', share.map((s) => s.toFixed(2)).join(' '));
  check(share.slice(0, 5).every((s) => s < 0.8), 'before it blocks the shield does not look up');
  check(share.slice(1).every((s, i) => s > share[i] - 0.03), 'it comes up step by step');
  check(Math.abs(at[5] - down) > 0.4, 'once it blocks it is up');
  await page.context().close();
}

// ------------------------------------------------------------------ 2. online: walking into a wall
const A = await player('wla', { width: 640, height: 360 }), B = await player('wlb', { width: 640, height: 360 });
for (const p of [A, B]) await p.evaluate(() => { const s = window.__pvp.settings; s.set('lastKit', 'axe_shield'); s.set('queueKits', ['axe_shield']); window.__pvp.nav.go('play', { mode: 'quick' }); });
await A.click('.bigplay');
await sleep(500);
await B.click('.bigplay');
for (const p of [A, B]) {
  await p.waitForFunction(() => !!document.querySelector('.vote'), null, { timeout: 20000 });
  await p.locator('.vote').getByText('Colosseum', { exact: true }).first().click({ timeout: 8000 });
}
for (const p of [A, B]) await p.waitForFunction(() => !!window.__game?.host?.matchId, null, { timeout: 30000 });
await Promise.all([play(A), play(B)]);
console.log('online match on', await A.evaluate(() => window.__game.host.duel.map.id));
// Which way to walk: tried out with the game's own movement code. The wall must be one whose edge lands a hair inside
// the block when the place is sent as a 32-bit number (half of all walls): that was the bug.
const way = await A.evaluate(async () => {
  const url = performance.getEntriesByType('resource').map((r) => r.name).find((n) => n.includes('/shared/src/sim/control.ts'));
  const { moveSelf } = await import(url);
  const h = window.__game.host, w = h.duel.world, me = h.self();
  let best = null;
  for (let yaw = 0; yaw < 360; yaw += 4) {
    const p = { ...me, inv: me.inv.map((s) => ({ ...s })), off: { ...me.off } };
    const inp = { forward: 1, strafe: 0, jump: false, sneak: false, sprintKey: false, yaw, pitch: 0 };
    let stuck = 0, t = 0;
    for (; t < 240 && stuck < 30 && p.y > me.y - 4; t++) {
      const x = p.x, z = p.z;
      moveSelf(w, p, inp, false);
      stuck = p.hCollision && p.onGround && Math.hypot(p.x - x, p.z - z) < 0.12 ? stuck + 1 : 0;
    }
    if (stuck < 30) continue;
    for (const axis of ['x', 'z']) {
      const f = ((p[axis] % 1) + 1) % 1, side = Math.abs(f - 0.7) < 1e-6 ? 1 : Math.abs(f - 0.3) < 1e-6 ? -1 : 0;
      if (side && (Math.fround(p[axis]) - p[axis]) * side > 1e-7 && (!best || t < best.t)) best = { t, yaw, axis, at: p[axis] };
    }
  }
  return best;
});
check(!!way, `a wall to walk into (${way ? `yaw ${way.yaw}, ${way.axis} ${way.at.toFixed(2)}, ${(way.t / 20).toFixed(1)} s away` : 'none found'})`);
if (way) {
  await A.evaluate((way) => {
    const g = window.__game;
    window.__seen = [];
    const step = () => {
      g.input.yaw = way.yaw;
      window.__seen.push({ t: performance.now(), v: g.host.myPos()[way.axis] });
      if (window.__seen) requestAnimationFrame(step);
    };
    step();
  }, way);
  await A.keyboard.down('KeyW');
  await sleep(way.t * 50 + 2000);
  await A.evaluate(() => { window.__seen.length = 0; });
  await sleep(5000);
  const seen = await A.evaluate(() => window.__seen.map((s) => s.v));
  await A.keyboard.up('KeyW');
  const lo = Math.min(...seen), hi = Math.max(...seen);
  let back = 0;
  for (let i = 1; i < seen.length; i++) back += Math.abs(seen[i] - seen[i - 1]);
  console.log(`${seen.length} frames against the wall: between ${lo.toFixed(4)} and ${hi.toFixed(4)}, moved ${back.toFixed(4)} blocks in all`);
  check(Math.abs(hi - way.at) < 0.01 || Math.abs(lo - way.at) < 0.01, 'the player is at the wall');
  check(hi - lo < 0.002, 'walking on into it, the view stands still');
}

// ------------------------------------------------------------------ 3. online: A's shield on B's screen
// Both pages note, by the computer's clock, when they show A's shield fully up.
const later = [];
for (let k = 0; k < 5; k++) {
  const watch = (p, own) => p.evaluate((own) => new Promise((done) => {
    const h = window.__game.host, t0 = performance.now();
    const step = () => {
      const s = own ? h.self() : h.pose(h.opp);
      if (s.using === 'shield' && s.useTicks >= 5) return done(performance.timeOrigin + performance.now());
      if (performance.now() - t0 > 6000) return done(null);
      requestAnimationFrame(step);
    };
    step();
  }), own);
  const seen = Promise.all([watch(A, true), watch(B, false)]);
  await sleep(150);
  await A.mouse.down({ button: 'right' });
  const [a, b] = await seen;
  if (k === 0) await B.screenshot({ path: `${OUT}shield-online.png` });
  await A.mouse.up({ button: 'right' });
  if (a && b) later.push(Math.round(b - a));
  await sleep(500);
}
console.log(`the shield is up on the other screen ${later.join(', ')} ms after the holder's own`);
check(later.length === 5, 'the other player sees every raise');
check([...later].sort((x, y) => x - y)[2] < 100, 'and at about the same time');
check(errors.length === 0, `no page errors${errors.length ? `: ${errors.slice(0, 3).join(' | ')}` : ''}`);
await browser.close();
console.log(problems.length ? `FAILED ${problems.length}:\n  ${problems.join('\n  ')}` : 'shield and walls: all checks passed');
process.exitCode = problems.length ? 1 : 0;
