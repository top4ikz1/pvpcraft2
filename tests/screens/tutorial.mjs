/**
 * Plays the tutorial (section 12) in a real browser (development build) as a player would: walks to the dummy, sprint
 * hits, three full-charge hits, a jumping crit, blocks with the shield, knocks the dummy's shield down with the axe and
 * wins a round against the Easy bot. Checks it finishes in under 3 minutes of play and is saved as done. Screenshots:
 * tests/screens/out/tut-<step>.png. Needs the dev API (8790) and client (5190).
 * Run: node tests/screens/tutorial.mjs
 */
import { chromium } from 'playwright-core';
const API = 'http://127.0.0.1:8790', APP = 'http://127.0.0.1:5190';
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const res = await fetch(`${API}/api/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'tut' + Date.now().toString(36).slice(-7), password: 'screens-test-pass' }) });
const user = await res.json();
const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => m.type() === 'error' && !/Failed to load resource.*(401|404)/.test(m.text()) && errors.push(m.text()));
await page.addInitScript((t) => localStorage.setItem('pvp2.token', t), user.token);
await page.goto(APP);
await page.waitForFunction(() => window.__pvp && window.__pvp.nav.id !== '');
await page.evaluate(() => {
  const s = window.__pvp.settings;
  s.patch({ setupDone: true, homeMode: 'train', homeLesson: '' }); // what finishing first-time setup does
  // A sprint key (players can bind one in Settings, Controls); the default is double-tap W.
  s.set('keys', { ...s.s.keys, sprint: 'ControlLeft' });
  window.__pvp.nav.reset('home');
});

// Home offers the tutorial to a new player.
// (first-time setup picks Training and the tutorial, so the big PLAY button starts it).
await page.waitForSelector('.bigplay');
const offered = await page.evaluate(() => ({ train: !!document.querySelector('.mode.m-train.on'), tut: document.querySelector('.lesson.tut.on')?.textContent ?? '', play: document.querySelector('.bigplay')?.textContent ?? '' }));
console.log(offered.train && /tutorial/i.test(offered.tut) ? 'PASS Home offers the tutorial' : `FAIL Home does not offer the tutorial: ${JSON.stringify(offered).slice(0, 160)}`);
await page.click('.bigplay');
await page.waitForFunction(() => window.__pvp.nav.id === 'game' && window.__game);
await page.waitForTimeout(1000);
await page.screenshot({ path: 'tests/screens/out/tut-start.png' });
await page.click('.gover .resume');
await page.evaluate(() => {
  const g = window.__game;
  if (!g.input.locked) { g.input.locked = true; g.input.onLock('locked'); }
  // Record my state at each of my hits (to tell why a hit was or was not a crit).
  window.__hits = [];
  const orig = g.host.onEvent;
  g.host.onEvent = (e) => {
    if (e.t === 'hit' && e.a === 0) {
      const me = g.host.self();
      window.__hits.push({ crit: e.crit, sprint: e.sprint, dmg: e.dmg, ground: me.onGround, fall: +me.fallDistance.toFixed(2), vy: +me.vy.toFixed(3) });
    }
    orig(e);
  };
  // For the crit step: swing at the right tick, as a player's timing would (polling from here is too coarse).
  const origTick = g.host.onTick;
  g.host.onTick = (o) => {
    origTick(o);
    if (!window.__autoCrit) return;
    const me = g.host.self(), op = g.host.pose(1);
    const dist = Math.hypot(op.x - me.x, op.z - me.z);
    if (!me.onGround && me.fallDistance > 0.15 && me.attackTicker >= 20 && dist < 3.3) {
      document.dispatchEvent(new MouseEvent('mousedown', { button: 0 }));
      document.dispatchEvent(new MouseEvent('mouseup', { button: 0 }));
    }
  };
});

const shots = new Set();
const t0 = Date.now();
let held = { w: false, s: false, right: false };
let lastStep = '', stepAt = Date.now(), tapAt = 0, backing = false, wUpAt = 0;
async function key(k, down) {
  if (held[k] === down) return;
  held[k] = down;
  const code = { w: 'KeyW', s: 'KeyS' }[k];
  if (k === 'right') await (down ? page.mouse.down({ button: 'right' }) : page.mouse.up({ button: 'right' }));
  else await (down ? page.keyboard.down(code) : page.keyboard.up(code));
}
async function click() {
  await page.mouse.down({ button: 'left' });
  await page.mouse.up({ button: 'left' });
}
let result = null;
while (Date.now() - t0 < 240000) {
  const st = await page.evaluate(() => {
    const g = window.__game;
    if (!g || window.__pvp.nav.id !== 'game') return { gone: true, nav: window.__pvp.nav.id, game: !!g };
    const end = document.querySelector('.gover.on h2')?.textContent ?? '';
    const d = g.host.duel, me = g.host.self(), o = g.host.pose(1);
    const dx = o.x - me.x, dz = o.z - me.z, dy = o.y + 1.1 - (me.y + 1.62);
    const dist = Math.hypot(dx, dz);
    g.input.yaw = (-Math.atan2(dx, dz) * 180) / Math.PI;
    g.input.pitch = (-Math.atan2(dy, Math.max(0.1, dist)) * 180) / Math.PI;
    const step = document.querySelector('.hud .coach h3')?.textContent?.replace('✓ ', '') ?? '';
    const top = document.querySelector('.hud .coach .top span')?.textContent ?? '';
    const fb = document.querySelector('.hud .coach .fb')?.textContent ?? '';
    return { gone: false, end, phase: d.phase, dist, step, top, fb, ticker: me.attackTicker, slot: me.slot, vy: me.vy, fall: me.fallDistance, onGround: me.onGround, sprinting: me.sprinting, hp: me.health, oppAlive: o.alive };
  });
  if (st.gone) {
    console.log('left the game screen:', JSON.stringify(st));
    break;
  }
  if (st.end) { result = st.end; break; }
  if (st.step !== lastStep) {
    console.log(`${((Date.now() - t0) / 1000).toFixed(1)} s  ${st.top}: ${st.step}`);
    lastStep = st.step;
    stepAt = Date.now();
    backing = false;
    await key('right', false);
    await page.evaluate(() => (window.__autoCrit = false));
    await key('w', false);
    await key('s', false);
    await page.keyboard.up('ControlLeft');
  }
  if (st.fb) process.stdout.write(`      says: ${st.fb}\n`);
  if (process.env.DEBUG && Date.now() % 2000 < 60) console.log('   ', JSON.stringify({ ...st, backing, held }));
  const name = st.step.toLowerCase().replace(/[^a-z]+/g, '-');
  if (!shots.has(name) && Date.now() - stepAt > 1500) {
    await page.screenshot({ path: `tests/screens/out/tut-${name}.png` });
    shots.add(name);
  }
  if (st.phase !== 'fight') { await key('w', false); await key('s', false); await page.waitForTimeout(80); continue; }
  switch (st.step) {
    case 'Move':
      await key('w', st.dist > 2.5);
      break;
    case 'Sprint hit':
      // Back off, then run in holding the sprint key (set to Left Ctrl for this test) and hit when close.
      if (!tapAt) { backing = st.dist < 6.5; tapAt = 1; }
      if (backing) {
        await key('w', false);
        await key('s', true);
        if (st.dist > 6.5) { backing = false; await key('s', false); }
      } else {
        await page.keyboard.down('ControlLeft');
        await key('w', true);
        if (st.dist < 3 && st.ticker >= 20) {
          await click();
          await page.keyboard.up('ControlLeft');
          backing = true;
        }
      }
      break;
    case 'Charge timing':
      await key('w', st.dist > 2.6);
      if (st.slot !== 0) await page.keyboard.press('Digit1');
      if (st.dist < 3 && st.ticker >= 20) await click();
      break;
    case 'Critical hit': {
      // Pressing W again within 7 ticks of letting go starts a sprint (double-tap), and sprint hits are never crits.
      const now = Date.now();
      if (st.dist > 2.6 && !held.w && now - wUpAt > 500) await key('w', true);
      if (st.dist <= 2.6 && held.w) { await key('w', false); wUpAt = now; }
      if (st.dist < 3.1 && st.ticker >= 20 && st.onGround && !st.sprinting && !held.w) {
        // Hold Space for a little over a tick: keys are read once per tick, as in Minecraft.
        await page.evaluate(() => (window.__autoCrit = true));
        await page.keyboard.down('Space');
        await page.waitForTimeout(110);
        await page.keyboard.up('Space');
      }
      break;
    }
    case 'Shield':
      await key('w', false);
      await key('right', true);
      break;
    case 'Axe disable':
      await key('right', false);
      if (st.slot !== 0) await page.keyboard.press('Digit1');
      await key('w', st.dist > 2.4);
      if (st.dist < 3 && st.ticker >= 20) await click();
      break;
    case 'Win one round':
      if (st.slot !== 1) await page.keyboard.press('Digit2');
      await key('w', st.dist > 2.4);
      if (st.dist < 3.1 && st.ticker >= 12) await click();
      break;
  }
  await page.waitForTimeout(50);
}
await key('w', false); await key('s', false); await key('right', false);
await page.waitForTimeout(600);
await page.screenshot({ path: 'tests/screens/out/tut-done.png' });
const saved = await page.evaluate(() => ({ done: window.__pvp.settings.s.tutorialDone, best: window.__pvp.settings.s.lessons.tutorial, card: document.querySelector('.gover.on')?.textContent ?? '' }));
console.log(/^tutorial complete$/i.test(result) ? 'PASS' : 'FAIL', 'end card:', result, '| saved done:', saved.done, 'best s:', saved.best);
console.log(`played ${saved.best} s of tutorial (limit 180 s): ${saved.best < 180 ? 'PASS' : 'FAIL'}`);
console.log('page errors:', errors.length ? errors.slice(0, 8) : 'none');
await browser.close();
if (!/^tutorial complete$/i.test(result) || !saved.done || errors.length) process.exitCode = 1;
