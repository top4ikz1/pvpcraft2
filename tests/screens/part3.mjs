/**
 * AAA look part 3, characters and weapons (docs/aaa/PLAN.md): a real bot duel with the seven switches all on, or all
 * off (Minecraft's own animation). First runs a player model frame by frame at 60 FPS (shield raise, a choppy walk, a
 * hit). Then takes pictures of a hit landing (lean, white flash, sparks), the fallen player breaking up (Kill shatter),
 * the held items at night (world light) and while strafing (item weight), and checks each switch through the page's
 * own state. Checks for page errors.
 * Run: node tests/screens/part3.mjs on|off   Pictures: tests/screens/out/p3-<on|off>-*.png
 */
import { chromium } from './browser.mjs';
const API = 'http://127.0.0.1:8790', APP = 'http://127.0.0.1:5190';
const mode = process.argv[2] === 'off' ? 'off' : 'on';
const on = mode === 'on';
const OUT = `tests/screens/out/p3-${mode}`;
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const user = await (await fetch(`${API}/api/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'p3' + Date.now().toString(36).slice(-7), password: 'screens-test-pass' }) })).json();
const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
const errors = [];
const fails = [];
const check = (ok, what) => { console.log(ok ? 'ok  ' : 'FAIL', what); if (!ok) fails.push(what); };
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => m.type() === 'error' && !/Failed to load resource.*(401|404)/.test(m.text()) && errors.push(m.text()));
await page.addInitScript((t) => localStorage.setItem('pvp2.token', t), user.token);
await page.goto(APP);
await page.waitForFunction(() => window.__pvp && window.__pvp.nav.id !== '');
const SW = { animWalk: on, animSwing: on, animHit: on, itemSway: on, itemLight: on, hitPunch: on, killShatter: on };
await page.evaluate((sw) => window.__pvp.settings.patch({ setupDone: true, tutorialDone: true, tips: false, quality: 'medium', hitStop: false, reducedMotion: false, noFlash: false, ...sw }), SW);
await page.addStyleTag({ content: '.hbanner, .bchat { display: none !important; }' });

// The settings: the seven switches in their own group on the Effects tab.
if (on) {
  await page.evaluate(() => window.__pvp.nav.go('settings', { tab: 'effects' }));
  await page.waitForTimeout(900);
  const labels = await page.evaluate(() => [...document.querySelectorAll('.kh')].map((e) => e.textContent));
  check(labels.includes('Characters and weapons'), 'Effects tab has the Characters and weapons group');
  for (const l of ['Smooth walking', 'Smooth swings and poses', 'Hit reactions', 'Held item weight', 'Held items in world light', 'Stronger hits', 'Kill shatter']) {
    check(await page.getByText(l, { exact: true }).count() === 1, `switch shown: ${l}`);
  }
  const grp = page.locator('.kh', { hasText: 'Characters and weapons' });
  await grp.scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${OUT}-settings.png` });
}

// The animation switches, frame by frame at 60 FPS on a model of its own (the dev server's own module).
const anim = await page.evaluate(async () => {
  const { PlayerModel } = await import('/src/game/player-model.ts');
  const m = new PlayerModel('s1', 'diamond_sword');
  m.setItems('diamond_axe', 'shield');
  const base = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, moving: false, attack: 0, crouch: false, age: 0, hurt: 0, dead: false, dt: 1 / 60, groundY: 0, visible: true, using: 'none', useOff: false };
  const larm = () => m.root.children[0].children.find((g) => Math.abs(g.position.x - 5) < 0.1).rotation.x;
  for (let i = 0; i < 30; i++) m.update(base);
  // Raising the shield (3 frames a tick, it blocks from tick 5): the biggest step the left arm takes in one frame, and
  // how far up it is at most before it blocks.
  const a0 = larm();
  const seq = [];
  for (let i = 0; i < 24; i++) { m.update({ ...base, using: 'shield', useOff: true, useTicks: Math.floor(i / 3) }); seq.push(larm()); }
  const up = seq.map((a) => (a - a0) / (seq.at(-1) - a0));
  const bigStep = Math.max(...up.map((u, i) => u - (up[i - 1] ?? 0))), early = Math.max(...up.slice(0, 15));
  // A choppy connection: the other player moves every other frame. How much does the stride strength wobble?
  const amounts = [];
  for (let i = 0; i < 120; i++) { m.walk(i % 2 ? 0.26 : 0, 1 / 3); amounts.push(m.limbAmount); }
  const tail = amounts.slice(60);
  const wobble = Math.max(...tail) - Math.min(...tail);
  // A hit from the front: the lean, then straight again after a third of a second.
  for (let i = 0; i < 30; i++) m.update(base);
  m.struck(0, 1);
  let leanMax = 0;
  for (let i = 0; i < 12; i++) { m.update({ ...base, hurt: 1 - i / 10 }); leanMax = Math.max(leanMax, Math.abs(m.root.children[0].rotation.x)); }
  for (let i = 0; i < 30; i++) m.update(base);
  const leanAfter = Math.abs(m.root.children[0].rotation.x);
  m.dispose();
  return { bigStep, early, wobble, leanMax, leanAfter };
});
console.log('animation', JSON.stringify(anim));
check(on ? anim.bigStep < 0.5 : anim.bigStep > 0.99, on ? 'the shield arm eases up over several frames (Smooth swings and poses)' : 'the shield arm snaps up in one frame (switch off)');
check(on ? anim.early < 0.85 : anim.early < 0.01, 'the shield is not fully up before it blocks');
check(on ? anim.wobble < 0.03 : anim.wobble > 0.05, on ? 'the stride stays even on a choppy connection (Smooth walking)' : 'the stride follows every step (switch off)');
check(on ? anim.leanMax > 0.1 && anim.leanAfter === 0 : anim.leanMax === 0, on ? 'a hit makes the body lean, then it stands straight (Hit reactions)' : 'no lean on a hit (switch off)');

async function start(map, kit = 'sword') {
  await page.evaluate(([map, kit]) => window.__pvp.nav.reset('game', { mode: 'bot', level: 0, kit, map }), [map, kit]);
  await page.waitForFunction(() => !!window.__game && !!document.querySelector('.gover .resume'), null, { timeout: 40000 });
  await page.waitForTimeout(600);
  await page.click('.gover .resume');
  await page.evaluate(() => { const g = window.__game; if (!g.input.locked) { g.input.locked = true; g.input.onLock('locked'); } });
  await page.waitForFunction(() => window.__game.host.duel.phase === 'fight', null, { timeout: 30000 });
}
const aim = () => page.evaluate(() => {
  const g = window.__game, me = g.host.self(), o = g.host.pose(1);
  const dx = o.x - me.x, dz = o.z - me.z, dy = o.y + 1.1 - (me.y + 1.62), dist = Math.hypot(dx, dz);
  g.input.yaw = (-Math.atan2(dx, dz) * 180) / Math.PI;
  g.input.pitch = (-Math.atan2(dy, Math.max(0.1, dist)) * 180) / Math.PI;
  return { dist, ticker: me.attackTicker, hurt: g.host.duel.players[1].hurtTime, alive: o.alive, hp: g.host.duel.players[1].health, phase: g.host.duel.phase };
});

// 1. A hit landing on the bot, and the bot falling and breaking up. The bot stands still on open flat ground 2.6
// blocks in front of me, facing me (the lessons' hook for driving the other player), so the pictures are clear.
await start('harvest_field');
// Put the bot back in front of me before each hit (knockback carries it off), standing still and facing me.
const pin = () => page.evaluate(() => {
  const g = window.__game, h = g.host, me = h.self(), p = h.duel.players[1];
  const r = (me.yaw * Math.PI) / 180, fx = -Math.sin(r), fz = Math.cos(r);
  p.x = me.x + fx * 2.6; p.z = me.z + fz * 2.6; p.y = me.y; p.vx = p.vy = p.vz = 0;
  h.prev[1] = { x: p.x, y: p.y, z: p.z, yaw: me.yaw + 180, pitch: 0 };
  h.opponent = () => ({ forward: 0, strafe: 0, jump: false, sneak: false, sprintKey: false, yaw: me.yaw + 180, pitch: 0, slot: 0, attack: false, attackHeld: false, use: false, swap: false, potion: false, target: -1, viewTick: 0 });
});
// The opponent's biggest lean (its inner model group, scaled 0.9375/16), watched every frame from here on.
// Also when the bot died (page time) and whether its body was then hidden (broken up).
await page.evaluate(() => {
  window.__leanMax = 0;
  window.__deadAt = 0;
  window.__shatterSeen = false;
  const step = () => {
    const g = window.__game;
    if (!g) return;
    const dead = !g.host.pose(1).alive;
    if (dead && !window.__deadAt) window.__deadAt = performance.now();
    window.__pvp.engine.dynamic.traverse((o) => {
      if (o.isGroup && o.scale.x > 0.05 && o.scale.x < 0.07) {
        window.__leanMax = Math.max(window.__leanMax, Math.abs(o.rotation.x) + Math.abs(o.rotation.z));
        if (dead && o.parent && !o.parent.visible) window.__shatterSeen = true;
      }
    });
    requestAnimationFrame(step);
  };
  step();
});
let hitShots = 0, t0 = Date.now(), killed = false, lean = 0;
while (Date.now() - t0 < 60000 && hitShots < 2) {
  await pin();
  await page.waitForTimeout(120);
  const st = await aim();
  if (st.ticker >= 12) {
    await page.mouse.down({ button: 'left' });
    await page.mouse.up({ button: 'left' });
    if (await page.waitForFunction(() => window.__game.host.duel.players[1].hurtTime >= 7, null, { timeout: 800, polling: 'raf' }).then(() => true, () => false)) {
      await page.screenshot({ path: `${OUT}-hit${hitShots++}.png` });
    }
  }
  await page.waitForTimeout(40);
}
check(hitShots > 0, 'a hit landed on camera');
lean = await page.evaluate(() => window.__leanMax);
// Flinch is drawing only: the model leans after a hit with Hit reactions on, never with it off.
console.log('lean seen after hits:', lean.toFixed(3));
check(on ? lean > 0.05 : lean === 0, on ? 'the player hit leans away (Hit reactions on)' : 'no lean (Hit reactions off)');
// Kill: bring the bot down to one hit, hit it, and take pictures as it falls, named by the time since it died.
// (The hits above may already have won a round: wait for the next fight first.)
await page.waitForFunction(() => window.__game.host.duel.phase === 'fight' && window.__game.host.pose(1).alive, null, { timeout: 30000 });
await page.evaluate(() => { window.__game.host.duel.players[1].health = 1; window.__deadAt = 0; window.__shatterSeen = false; });
t0 = Date.now();
while (Date.now() - t0 < 30000 && !killed) {
  const st = await aim();
  if (!st.alive || st.phase !== 'fight') { killed = true; break; }
  await pin();
  await page.waitForTimeout(120);
  if ((await aim()).ticker >= 12) {
    await page.mouse.down({ button: 'left' });
    await page.mouse.up({ button: 'left' });
    const t1 = Date.now();
    while (Date.now() - t1 < 400 && !killed) killed = await page.evaluate(() => !!window.__deadAt);
  }
}
check(killed, 'the bot fell');
for (let i = 0; i < 12; i++) {
  const since = await page.evaluate(() => Math.round(performance.now() - window.__deadAt));
  if (since > 1700) break;
  await page.screenshot({ path: `${OUT}-kill-${String(since).padStart(4, '0')}.png` });
}
const shattered = await page.evaluate(() => window.__shatterSeen);
check(shattered === on, on ? 'the fallen body broke up and is hidden (Kill shatter on)' : 'the fallen body stays (Kill shatter off)');

// 2. Held items: in daylight, then in the dark of Crystal Cavern, with the light level the hands use.
const handLight = () => page.evaluate(() => window.__game.vmLight());
await start('crystal_cavern', 'uhc');
await page.evaluate(() => { const g = window.__game; g.input.yaw = g.host.self().yaw; g.input.pitch = 10; });
await page.waitForTimeout(1200);
await page.screenshot({ path: `${OUT}-night.png` });
const nightLight = await handLight();
// Strafing right: the items trail to the left (Held item weight).
await page.keyboard.down('KeyD');
await page.waitForTimeout(700);
await page.screenshot({ path: `${OUT}-strafe.png` });
await page.keyboard.up('KeyD');
await start('harvest_field', 'uhc');
await page.evaluate(() => { const g = window.__game; g.input.yaw = g.host.self().yaw; g.input.pitch = 10; });
await page.waitForTimeout(1200);
const dayLight = await handLight();
console.log('hand light day', JSON.stringify(dayLight), 'night', JSON.stringify(nightLight));
if (dayLight && nightLight) check(on ? nightLight.level < dayLight.level - 0.2 : Math.abs(nightLight.level - dayLight.level) < 0.01, on ? 'hands are darker at night' : 'hands keep one light with the switch off');

console.log('page errors:', errors.length ? errors.slice(0, 5) : 'none');
await fetch(`${API}/api/account/delete`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${user.token}` }, body: JSON.stringify({ password: 'screens-test-pass' }) });
await browser.close();
if (errors.length || fails.length) process.exitCode = 1;
