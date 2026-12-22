/**
 * Items in the left hand (owner 2026-12-21: "also fix how ur charater is holding the weapon when its in the left hand
 * instead of the right"). In a bot duel (development build) you and the bot, three blocks in front, hold the same item in
 * both hands. The left hand must be the right hand's mirror image: the tip and the grip of each weapon are compared in
 * first person and on the body. Saves tests/screens/out/left-<tag>-<item>.png.
 * Needs the dev API (8790) and client (5190). Run: node tests/screens/left-hand.mjs [tag]
 */
import { chromium } from 'playwright-core';
const API = 'http://127.0.0.1:8790', APP = 'http://127.0.0.1:5190', OUT = 'tests/screens/out';
const tag = process.argv[2] ?? 'now';
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const res = await fetch(`${API}/api/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'left' + Date.now().toString(36).slice(-7), password: 'screens-test-pass' }) });
const user = await res.json();
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
const errors = [], problems = [];
page.on('pageerror', (e) => errors.push(String(e)));
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) problems.push(what); };
await page.addInitScript((t) => localStorage.setItem('pvp2.token', t), user.token);
await page.goto(APP);
await page.waitForFunction(() => window.__pvp && window.__pvp.nav.id !== '', null, { timeout: 45000 });

// The poses themselves: the ends of the item (its sprite runs from the bottom left to the top right corner) in the
// left hand against the right hand's, mirrored.
const ends = await page.evaluate(async () => {
  const held = await import('/src/game/held.ts');
  const at = (m, x, y) => { const e = m.elements; return [0, 1, 2].map((i) => e[i] * x + e[i + 4] * y + e[i + 12]); };
  const out = {};
  for (const [view, table] of [['first person', held.FIRST_PERSON], ['on the body', held.THIRD_PERSON]]) {
    for (const kind of ['handheld', 'bow']) {
      const r = held.displayMatrix(table[kind], false, 1), l = held.displayMatrix(table[kind], true, 1);
      out[`${kind}, ${view}`] = Math.max(...[[8, 8], [-8, -8]].map(([x, y]) => { const a = at(r, x, y), b = at(l, x, y); return Math.hypot(a[0] + b[0], a[1] - b[1], a[2] - b[2]); }));
    }
  }
  return out;
});
for (const [k, d] of Object.entries(ends)) check(d < (k.startsWith('bow, on') ? 6 : 0.5), `${k}: the left hand is the right hand's mirror (${d.toFixed(2)} px off)`);

await page.evaluate(() => { window.__pvp.settings.patch({ setupDone: true, tutorialDone: true, tips: false, itemSway: false }); window.__pvp.nav.reset('game', { mode: 'bot', level: 0, kit: 'sword', map: 'meadow_isle' }); });
await page.addStyleTag({ content: '.hbanner, .hud .prot, .hud .plate, .chatbox { display: none !important; }' });
await page.waitForFunction(() => !!window.__game, null, { timeout: 30000 });
await page.waitForTimeout(1000);
await page.click('.gover .resume').catch(() => {});
await page.evaluate(() => { const g = window.__game; if (!g.input.locked) { g.input.locked = true; g.input.onLock('locked'); } });
await page.waitForFunction(() => window.__game.host.duel.phase === 'fight', null, { timeout: 30000 });
for (const item of ['diamond_sword', 'diamond_axe', 'mace', 'diamond_spear', 'bow', 'golden_apple']) {
  await page.evaluate((id) => {
    const g = window.__game, h = g.host, me = h.duel.players[0], bot = h.duel.players[1];
    clearInterval(window.__pose);
    h.opponent = () => ({ forward: 0, strafe: 0, jump: false, sneak: false, sprintKey: false, yaw: me.yaw + 180, pitch: 0, slot: 0, attack: false, attackHeld: false, use: false, swap: false, potion: false, target: -1, viewTick: 0 });
    const r = (me.yaw * Math.PI) / 180, x = me.x - Math.sin(r) * 2.6, y = me.y, z = me.z + Math.cos(r) * 2.6;
    window.__pose = setInterval(() => {
      for (const p of h.duel.players) { p.inv[p.slot] = { ...p.inv[p.slot], id, n: 1 }; p.off = { ...p.off, id, n: 1 }; p.health = 20; }
      Object.assign(bot, { x, y, z, vx: 0, vy: 0, vz: 0 });
      h.prev[1] = { x, y, z, yaw: me.yaw + 180, pitch: 0 };
      g.input.yaw = me.yaw; g.input.pitch = 6;
    }, 4);
  }, item);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${OUT}/left-${tag}-${item}.png` });
}
check(errors.length === 0, `no page errors${errors.length ? `: ${errors[0]}` : ''}`);
console.log(problems.length ? `left-hand: ${problems.length} FAILED` : 'left-hand: all checks passed');
await browser.close();
process.exit(problems.length ? 1 : 0);
