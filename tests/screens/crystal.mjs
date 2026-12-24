/**
 * Crystal Lite in the game (owner 2026-12-09: "like real crystal but simplified", popped by a hit): the crystal held in
 * the hand (slot 2; the off-hand has the totem since 2026-12-23), set on the ground by the dummy, seen up close, then hit and popped. Runs the Crystal placement lesson
 * against the training dummy at 1366 x 768. Writes tests/screens/out/crystal-<name>.png.
 * Needs the dev API (8790) and client (5190). Run: node tests/screens/crystal.mjs
 */
import { chromium } from './browser.mjs';
const API = 'http://127.0.0.1:8790', APP = 'http://127.0.0.1:5190';
const OUT = 'tests/screens/out';
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const user = await (await fetch(`${API}/api/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'cry' + Date.now().toString(36).slice(-7), password: 'screens-test-pass' }) })).json();
const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => m.type() === 'error' && !/Failed to load resource.*(401|404)/.test(m.text()) && errors.push(m.text()));
await page.addInitScript((t) => localStorage.setItem('pvp2.token', t), user.token);
await page.goto(APP);
await page.waitForFunction(() => window.__pvp && window.__pvp.nav.id !== '');
await page.evaluate(() => window.__pvp.settings.patch({ setupDone: true, menuTime: 'day' }));
let fails = 0;
const check = (ok, what) => {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${what}`);
  if (!ok) fails++;
};

// The Crystal placement lesson, from the Training card.
await page.evaluate(() => window.__pvp.nav.reset('play', { training: true }));
await page.waitForSelector('.lessons .lesson');
await page.waitForTimeout(400);
const idx = await page.evaluate(() => [...document.querySelectorAll('.lessons .lesson b')].findIndex((b) => /crystal/i.test(b.textContent)));
await page.click(`.lessons .lesson:nth-child(${idx + 1})`);
await page.click('.bigplay');
await page.waitForFunction(() => window.__pvp.nav.id === 'game' && window.__game && document.querySelector('.gover.on .resume'));
await page.waitForTimeout(500);
await page.click('.gover .resume');
// Aim every tick: at the dummy's chest, at the ground short of it, or at my standing crystal.
await page.evaluate(() => {
  const g = window.__game;
  if (!g.input.locked) { g.input.locked = true; g.input.onLock('locked'); }
  window.__aim = 'chest';
  window.__ev = [];
  const origEv = g.host.onEvent;
  g.host.onEvent = (e) => { window.__ev.push(e); origEv(e); };
  const origTick = g.host.onTick;
  g.host.onTick = (o) => {
    origTick(o);
    const me = g.host.self(), op = g.host.pose(1);
    let tx = op.x, ty = op.y + 1.1, tz = op.z;
    const mine = g.host.duel.crystals.find((c) => c.owner === 0);
    if (window.__aim === 'ground') { tx = me.x + (op.x - me.x) * 0.6; tz = me.z + (op.z - me.z) * 0.6; ty = op.y; }
    else if (window.__aim === 'crystal' && mine) { tx = mine.x; ty = mine.y + 1; tz = mine.z; }
    const dx = tx - me.x, dz = tz - me.z, dy = ty - (me.y + 1.62);
    g.input.yaw = (-Math.atan2(dx, dz) * 180) / Math.PI;
    g.input.pitch = (-Math.atan2(dy, Math.max(0.1, Math.hypot(dx, dz))) * 180) / Math.PI;
  };
});
const state = () => page.evaluate(() => {
  const g = window.__game, d = g.host.duel, me = g.host.self(), o = g.host.pose(1);
  const mine = d.crystals.find((c) => c.owner === 0);
  return {
    phase: d.phase, dist: Math.hypot(o.x - me.x, o.z - me.z), hp: me.health, them: d.players[1].health, cd: me.crystalCd,
    crystals: d.crystals.length, own: mine ? Math.hypot(mine.x - me.x, mine.z - me.z) : -1, aimed: !!(mine && d.crystalAimed(me, 3)),
    held: me.inv[me.slot].n > 0 ? me.inv[me.slot].id : null, off: me.off.n > 0 ? me.off.id : null,
    score: Number(document.querySelector('.hud .coach .cscore b')?.textContent ?? 'NaN'),
  };
});
await page.waitForFunction(() => window.__game.host.duel.phase === 'fight', null, { timeout: 40000 });
/** Wait for `n` ticks of the duel: on a busy computer the game in this test runs slower than the clock. */
const ticks = async (n) => { const t = await page.evaluate(() => window.__game.host.duel.tick); await page.waitForFunction((to) => window.__game.host.duel.tick >= to, t + n, { timeout: 30000 }); };
// Walk up to about 3.5 blocks from the dummy.
for (let i = 0; i < 80; i++) {
  const st = await state();
  if (st.dist <= 3.6) break;
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(50);
}
await page.keyboard.up('KeyW');
await page.keyboard.press('Digit2');
await page.waitForTimeout(700);
let st = await state();
check(st.held === 'crystal' && st.off === 'totem', `crystal in hand, totem in the other (${st.held}, ${st.off}), ${st.dist.toFixed(1)} blocks from the dummy`);
await page.screenshot({ path: `${OUT}/crystal-held.png` });
const bar = await page.evaluate(() => { const r = document.querySelector('.hud .bottom').getBoundingClientRect(); return { x: r.x - 8, y: r.y - 8, width: r.width + 16, height: r.height + 16 }; });
await page.screenshot({ path: `${OUT}/crystal-hotbar.png`, clip: bar });

// Set it: right mouse on the ground between me and the dummy.
await page.evaluate(() => { window.__aim = 'ground'; });
await ticks(4);
await page.mouse.down({ button: 'right' });
await ticks(2);
await page.mouse.up({ button: 'right' });
await ticks(3);
st = await state();
// No reload since 2026-12-15 (owner: "theres no reload"), so the cooldown stays at 0.
check(st.crystals === 1 && st.cd === 0, `a crystal is set (${st.crystals} standing, ${st.own.toFixed(1)} blocks away), no reload (${st.cd})`);
await page.evaluate(() => { window.__aim = 'crystal'; });
await page.waitForTimeout(900);
await page.screenshot({ path: `${OUT}/crystal-placed.png` });

// No timer: it is still there after 3 s.
await ticks(60);
st = await state();
check(st.crystals === 1 && st.them === 20 && st.hp === 20, `still standing after 3 s, nobody hurt (${st.crystals}, me ${st.hp}, dummy ${st.them})`);

// Up close from the side, with the interface hidden, two moments of its spin.
await page.evaluate(() => {
  const e = window.__pvp.engine, c = window.__game.host.duel.crystals[0];
  document.querySelector('.hud').style.visibility = 'hidden';
  window.__cam = e.on(() => {
    e.camera.position.set(c.x + 1.9, c.y + 1.75, c.z - 1.3);
    e.camera.lookAt(c.x, c.y + 0.85, c.z);
  });
});
await page.waitForTimeout(700);
await page.screenshot({ path: `${OUT}/crystal-close.png` });
await page.waitForTimeout(450);
await page.screenshot({ path: `${OUT}/crystal-close2.png` });
await page.evaluate(() => {
  const e = window.__pvp.engine, c = window.__game.host.duel.crystals[0];
  window.__cam();
  window.__cam = e.on(() => {
    e.camera.position.set(c.x - 4.5, c.y + 2.6, c.z + 1.5);
    e.camera.lookAt(c.x, c.y + 0.8, c.z + 0.5);
  });
});
await page.waitForTimeout(600);
await page.screenshot({ path: `${OUT}/crystal-side.png` });
await page.evaluate(() => { window.__cam(); window.__cam = null; document.querySelector('.hud').style.visibility = ''; });

// Step back to about 3 blocks, then hit it.
for (let i = 0; i < 30; i++) {
  st = await state();
  if (st.own >= 2.9) break;
  await page.keyboard.down('KeyS');
  await page.waitForTimeout(50);
}
await page.keyboard.up('KeyS');
await ticks(20); // still, and the swing charged
st = await state();
check(st.aimed, `aiming at the crystal from ${st.own.toFixed(1)} blocks`);
const before = await page.evaluate(() => { window.__ev = []; const g = window.__game, me = g.host.self(); return { locked: g.input.locked, enabled: g.input.enabled, using: me.using, miss: me.missTime, stagger: me.stagger, swingTick: me.swingTick, pause: !!document.querySelector('.gover.on') }; });
console.log('before the click:', JSON.stringify(before));
// Who stands how far from it: the dummy paces up and down, so either of us can be the closer one.
const far = await page.evaluate(() => { const d = window.__game.host.duel, c = d.crystals[0]; return d.players.map((p) => Math.hypot(p.x - c.x, p.y - c.y, p.z - c.z)); });
await page.mouse.down({ button: 'left' });
await page.mouse.up({ button: 'left' });
await page.waitForTimeout(60);
await page.screenshot({ path: `${OUT}/crystal-pop1.png` });
console.log('after the click:', JSON.stringify(await page.evaluate(() => ({ swingTick: window.__game.host.self().swingTick, tick: window.__game.host.duel.tick }))));
await page.waitForTimeout(160);
await page.screenshot({ path: `${OUT}/crystal-pop2.png` });
await ticks(14);
st = await state();
const ev = await page.evaluate(() => window.__ev.filter((e) => e.t === 'burst' || e.t === 'hit' || e.t === 'env').map((e) => `${e.t}:${e.kind ?? e.weapon ?? e.cause ?? ''}:${e.a ?? ''}>${e.v ?? e.p ?? ''}:${e.dmg?.toFixed?.(1) ?? ''}`));
console.log('events:', ev.join(' | '));
// The lesson puts both back to full health after a hit, so the damage is read from the events.
const dmg = await page.evaluate(() => ({
  them: window.__ev.filter((e) => e.t === 'hit' && e.v === 1).reduce((a, e) => a + (e.dmg ?? 0), 0),
  me: window.__ev.filter((e) => (e.t === 'env' && e.p === 0) || (e.t === 'hit' && e.v === 0)).reduce((a, e) => a + (e.dmg ?? 0), 0),
}));
check(st.crystals === 0, 'the hit popped it');
check(dmg.them > 0, `the dummy took ${dmg.them.toFixed(1)}`);
check(dmg.me > 0 && (far[0] > far[1] ? dmg.me <= dmg.them : dmg.me >= dmg.them), `whoever is closer takes more: me ${dmg.me.toFixed(1)} from ${far[0].toFixed(1)} blocks, the dummy ${dmg.them.toFixed(1)} from ${far[1].toFixed(1)}`);
check(st.score >= 1, `the lesson counted it (${st.score})`);
console.log('page errors:', errors.length ? errors.slice(0, 5) : 'none');
console.log(fails ? `${fails} FAILED` : 'ALL PASS');
await fetch(`${API}/api/account/delete`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${user.token}` }, body: JSON.stringify({ password: 'screens-test-pass' }) });
await browser.close();
if (fails || errors.length) process.exitCode = 1;
