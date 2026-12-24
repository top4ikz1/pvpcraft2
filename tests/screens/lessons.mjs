/**
 * The lessons (section 12) in a real browser (development build), played as a player would with mouse and keys.
 * - The Training panel on Home lists the tutorial and the fourteen lessons (click picks one, PLAY starts it).
 * - Each lesson starts from its button with its start card, its kit, its opponent (the dummy or a bot) and its timer.
 * - The dummy lessons score as they are played: sprint hits, hits on a lowered shield, mace smashes, arrow hits,
 *   crystal blast hits (set the crystal, step back, hit it); the potion lesson counts the health potions heal.
 * - A timed lesson ends with the end card; Try again restarts it; Back to Training (pause menu) returns to the card,
 *   which shows the saved best. A "win a round" lesson ends when the round is lost, with a score of 0.
 * Screenshots: tests/screens/out/lesson-<id>.png. Needs the dev API (8790) and client (5190).
 * Run: node tests/screens/lessons.mjs [lesson ids]
 */
import { chromium } from './browser.mjs';
const API = 'http://127.0.0.1:8790', APP = 'http://127.0.0.1:5190';
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const res = await fetch(`${API}/api/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'les' + Date.now().toString(36).slice(-7), password: 'screens-test-pass' }) });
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
  s.set('setupDone', true);
  s.set('keys', { ...s.s.keys, sprint: 'ControlLeft' });
});
let fails = 0;
const check = (ok, what) => {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${what}`);
  if (!ok) fails++;
};

async function openTraining() {
  await page.evaluate(() => window.__pvp.nav.reset('play', { training: true }));
  await page.waitForSelector('.lessons .lesson');
  await page.waitForTimeout(400);
}

// ------------------------------------------------------------------------------ the Training card
await openTraining();
const card = await page.evaluate(() => ({
  lessons: document.querySelectorAll('.lessons .lesson').length,
  tut: document.querySelector('.lesson.tut')?.textContent ?? '',
  inView: (() => { const r = document.querySelector('.mpanel.p-train').getBoundingClientRect(); return r.top >= -2 && r.top < innerHeight / 2; })(),
}));
check(card.lessons === 14, `Training card lists ${card.lessons} lessons (14 kits)`);
check(/tutorial/i.test(card.tut), 'Training card has the tutorial');
check(card.inView, 'Training card scrolled into view');
await page.screenshot({ path: 'tests/screens/out/lesson-card.png' });

// ------------------------------------------------------------------------------ playing a lesson
let held = { w: false, s: false, right: false, ctrl: false };
async function key(k, down) {
  if (held[k] === down) return;
  held[k] = down;
  if (k === 'right') return down ? page.mouse.down({ button: 'right' }) : page.mouse.up({ button: 'right' });
  const code = { w: 'KeyW', s: 'KeyS', ctrl: 'ControlLeft' }[k];
  return down ? page.keyboard.down(code) : page.keyboard.up(code);
}
async function releaseAll() {
  for (const k of Object.keys(held)) await key(k, false);
}
async function click() {
  await page.mouse.down({ button: 'left' });
  await page.mouse.up({ button: 'left' });
}
async function tapRight(ms = 120) {
  await key('right', true);
  await page.waitForTimeout(ms);
  await key('right', false);
}

/** Game ticks, not milliseconds: on a busy computer the game runs slower than real time. */
async function ticks(n) {
  await page.waitForFunction((to) => !window.__game || window.__game.host.duel.tick >= to, await page.evaluate((n) => window.__game.host.duel.tick + n, n), { timeout: 5000 }).catch(() => {});
}

async function startLesson(index) {
  await openTraining();
  const name = await page.evaluate((i) => document.querySelectorAll('.lessons .lesson')[i].querySelector('b').textContent, index);
  await page.click(`.lessons .lesson:nth-child(${index + 1})`);
  await page.click('.bigplay');
  await page.waitForFunction(() => window.__pvp.nav.id === 'game' && window.__game && document.querySelector('.gover.on .resume'));
  await page.waitForTimeout(500);
  const start = await page.evaluate(() => ({ h2: document.querySelector('.gover.on h2')?.textContent ?? '', goal: document.querySelector('.gover.on .goal')?.textContent ?? '' }));
  check(start.h2.toLowerCase() === name.toLowerCase() && start.goal.startsWith('Goal:'), `start card "${start.h2}" with "${start.goal.slice(0, 60)}"`);
  return start;
}

/** Click to start, then take over the pointer as the browser would after the click, and aim every tick. */
async function play() {
  await page.click('.gover .resume');
  await page.evaluate(() => {
    const g = window.__game;
    if (!g.input.locked) { g.input.locked = true; g.input.onLock('locked'); }
    window.__aim = 'chest';
    window.__auto = null;
    let prev = null;
    const origTick = g.host.onTick;
    g.host.onTick = (o) => {
      origTick(o);
      const me = g.host.self(), op = g.host.pose(1);
      const v = prev ? { x: op.x - prev.x, z: op.z - prev.z } : { x: 0, z: 0 };
      prev = { x: op.x, z: op.z };
      let tx = op.x, ty = op.y + 1.1, tz = op.z;
      const eye = me.y + 1.62;
      const flat = Math.hypot(op.x - me.x, op.z - me.z);
      if (window.__aim === 'lead') {
        // A full-draw arrow flies about 3 blocks a tick and drops a little.
        const t = flat / 3 + 1;
        tx += v.x * t; tz += v.z * t;
        ty = op.y + 1.0 + 0.03 * t * t;
      } else if (window.__aim === 'ground') {
        // The floor between me and the dummy, a little short of it.
        tx = me.x + (op.x - me.x) * 0.65; tz = me.z + (op.z - me.z) * 0.65; ty = op.y;
      } else if (window.__aim === 'crystal') {
        // The middle of my standing crystal.
        const c = g.host.duel.crystals.find((k) => k.owner === 0);
        if (c) { tx = c.x; ty = c.y + (c.cart ? 0.5 : 1); tz = c.z; }
      } else if (window.__aim === 'toes') {
        // The ground at its feet, where a fireball bursts.
        const t = flat / 1.15;
        tx += v.x * t; tz += v.z * t; ty = op.y + 0.15;
      }
      const dx = tx - me.x, dz = tz - me.z, dy = ty - eye;
      g.input.yaw = (-Math.atan2(dx, dz) * 180) / Math.PI;
      g.input.pitch = window.__aim === 'feet' ? 89 : (-Math.atan2(dy, Math.max(0.1, Math.hypot(dx, dz))) * 180) / Math.PI;
      // Mace smash: swing as I come down on the dummy (a player's timing; polling from the test is too coarse).
      if (window.__auto === 'smash' && !me.onGround && me.vy < 0 && me.fallDistance >= 1.6 && me.attackTicker >= 20 && Math.hypot(op.x - me.x, op.z - me.z, op.y - me.y) < 3.2) {
        document.dispatchEvent(new MouseEvent('mousedown', { button: 0 }));
        document.dispatchEvent(new MouseEvent('mouseup', { button: 0 }));
      }
    };
  });
}

async function state() {
  return page.evaluate(() => {
    const g = window.__game;
    if (!g || window.__pvp.nav.id !== 'game') return { gone: true };
    const d = g.host.duel, me = g.host.self(), o = g.host.pose(1), them = d.players[1];
    return {
      gone: false,
      end: document.querySelector('.gover.on h2')?.textContent ?? '',
      ended: !!document.querySelector('.gover.on .lscore'),
      phase: d.phase, kit: d.kit, who: g.host.who[1].nick,
      dist: Math.hypot(o.x - me.x, o.z - me.z),
      score: Number(document.querySelector('.hud .coach .cscore b')?.textContent ?? 'NaN'),
      timer: document.querySelector('.hud .coach .top .tm')?.textContent ?? '',
      ticker: me.attackTicker, slot: me.slot, onGround: me.onGround, sprinting: me.sprinting, hp: me.health, vy: me.vy,
      shieldCd: them.shieldCd, using: them.using,
      own: (() => { const c = d.crystals.find((k) => k.owner === 0); return c ? Math.hypot(c.x - me.x, c.z - me.z) : -1; })(),
    };
  });
}

async function slot(n, st) {
  if (st.slot !== n - 1) await page.keyboard.press(`Digit${n}`);
}

const LESSONS = [
  { id: 'sword-wtap', kit: 'sword', who: 'Training dummy', want: 2, cap: 40 },
  { id: 'axe-break', kit: 'axe_shield', who: 'Training dummy', want: 2, cap: 30 },
  { id: 'mace-smash', kit: 'mace_spear', who: 'Training dummy', want: 1, cap: 35 },
  { id: 'uhc-bow', kit: 'uhc', who: 'Training dummy', want: 1, cap: 30 },
  { id: 'pot-timing', kit: 'pot', who: 'Normal bot', want: 4, cap: 40 },
  { id: 'smp-round', kit: 'smp', who: 'Normal bot', want: 0, cap: 40 },
  { id: 'crystal-blast', kit: 'crystal', who: 'Training dummy', want: 1, cap: 30 },
  { id: 'nethop-hard', kit: 'nethop', who: 'Hard bot', want: 0, cap: 4 },
  { id: 'speed-chase', kit: 'speed', who: 'Training dummy', want: 2, cap: 25 },
  { id: 'sumo-round', kit: 'sumo', who: 'Normal bot', want: 0, cap: 20 },
  { id: 'bow-range', kit: 'bow', who: 'Training dummy', want: 1, cap: 30 },
  { id: 'trident-throw', kit: 'trident', who: 'Training dummy', want: 1, cap: 30 },
  { id: 'fireball-aim', kit: 'fireball', who: 'Training dummy', want: 1, cap: 25 },
  { id: 'cart-boom', kit: 'cart', who: 'Training dummy', want: 1, cap: 40 },
];

const only = process.argv.slice(2); // lesson ids: play only these
for (const [i, L] of LESSONS.entries()) {
  if (only.length && !only.includes(L.id)) continue;
  console.log(`-- ${L.id}`);
  await startLesson(i);
  await play();
  await page.waitForFunction(() => /^\d+:\d\d$/.test(document.querySelector('.hud .coach .top .tm')?.textContent ?? ''), null, { timeout: 15000 }).catch(() => {});
  let st = await state();
  check(st.kit === L.kit && st.who === L.who, `${L.id}: kit ${st.kit}, opponent "${st.who}"`);
  check(/^\d+:\d\d$/.test(st.timer), `${L.id}: timer shows ${st.timer}`);
  const t0 = Date.now();
  let shot = false, phase = 'approach', lastShot = 0, lastPotion = 0;
  if (L.id === 'smp-round') {
    // Lose the round quickly: the end card must still come, scoring 0.
    await page.evaluate(() => { window.__game.host.duel.players[0].health = 1; });
  }
  while (Date.now() - t0 < L.cap * 1000) {
    st = await state();
    if (st.gone || st.ended) break;
    if (!shot && Date.now() - t0 > 4000) {
      await page.screenshot({ path: `tests/screens/out/lesson-${L.id}.png` });
      shot = true;
    }
    if (L.id !== 'sword-wtap' && L.want > 0 && st.score >= L.want && shot) break;
    if (st.phase !== 'fight') { await page.waitForTimeout(60); continue; }
    switch (L.id) {
      case 'sword-wtap':
        // Hold the sprint key and W; hit only while sprinting, so each hit is a sprint hit.
        await key('ctrl', true);
        await key('w', st.dist > 2.2);
        if (st.dist < 3 && st.ticker >= 12 && st.sprinting) await click();
        break;
      case 'axe-break':
        if (st.shieldCd > 0) {
          await slot(2, st);
          await key('w', st.dist > 2.2);
          if (st.dist < 3 && st.ticker >= 12) await click();
        } else {
          await slot(1, st);
          await key('w', st.dist > 2.2);
          if (st.dist < 3 && st.ticker >= 20) await click();
        }
        break;
      case 'mace-smash':
        await slot(2, st);
        if (phase === 'approach') {
          await page.evaluate(() => { window.__aim = 'chest'; window.__auto = null; });
          await key('w', st.dist > 1.4);
          if (st.dist <= 1.6 && st.onGround) {
            await key('w', false);
            await page.evaluate(() => { window.__aim = 'feet'; });
            await ticks(2);
            await key('right', true);
            await ticks(2);
            await key('right', false);
            await page.evaluate(() => { window.__aim = 'chest'; window.__auto = 'smash'; });
            phase = 'air';
            lastShot = Date.now();
          }
        } else {
          await key('w', !st.onGround && st.dist > 1); // the blast pushes both apart: steer back over the dummy
          if (Date.now() - lastShot > 400 && st.onGround) phase = 'approach';
        }
        break;
      case 'uhc-bow':
        await slot(3, st);
        await page.evaluate(() => { window.__aim = 'lead'; });
        await key('right', true);
        await page.waitForTimeout(1150);
        await key('right', false);
        await page.waitForTimeout(400);
        break;
      case 'pot-timing':
        await slot(1, st);
        await key('w', st.dist > 2.4);
        if (st.dist < 3 && st.ticker >= 12) await click();
        if (st.hp <= 13 && Date.now() - lastPotion > 3200) {
          await page.keyboard.press('KeyR');
          lastPotion = Date.now();
        }
        break;
      case 'smp-round':
        break;
      case 'crystal-blast':
        // Set the crystal on the ground short of the dummy, step back to about 3 blocks from it, then hit it.
        await slot(2, st);
        if (phase !== 'pop') {
          await key('w', st.dist > 3.6);
          if (Date.now() - lastShot > 10500 && st.dist > 2.5 && st.dist < 5) {
            await key('w', false);
            await page.evaluate(() => { window.__aim = 'ground'; });
            await page.waitForTimeout(150);
            await tapRight();
            await page.evaluate(() => { window.__aim = 'crystal'; });
            lastShot = Date.now();
            phase = 'pop';
          }
        } else if (st.own < 0) {
          await key('s', false);
          await page.evaluate(() => { window.__aim = 'chest'; });
          phase = 'approach';
        } else {
          await key('s', st.own < 2.9);
          if (st.own >= 2.9 || Date.now() - lastShot > 1500) await click();
        }
        break;
      case 'nethop-hard':
        break;
      case 'speed-chase':
        await key('w', st.dist > 2.2);
        if (st.dist < 3 && st.ticker >= 12) await click();
        break;
      case 'sumo-round':
        // Off the ring with it: the round is won.
        if (shot) await page.evaluate(() => { Object.assign(window.__game.host.duel.players[1], { x: 32, z: 50 }); });
        break;
      case 'bow-range': case 'trident-throw': {
        const bow = L.id === 'bow-range';
        await slot(1, st);
        await page.evaluate(() => { window.__aim = 'lead'; });
        await key('right', true);
        await page.waitForTimeout(bow ? 1150 : 700);
        await key('right', false);
        await page.waitForTimeout(bow ? 400 : 1300);
        break;
      }
      case 'fireball-aim':
        await slot(2, st);
        await page.evaluate(() => { window.__aim = 'toes'; });
        await page.waitForTimeout(200);
        await tapRight(80);
        await page.waitForTimeout(700);
        break;
      case 'cart-boom':
        if (st.own < 0) {
          // Walk up, set one on the ground short of it.
          await slot(3, st);
          await page.evaluate(() => { window.__aim = 'chest'; });
          await key('w', st.dist > 4);
          if (st.dist < 4.6) {
            await key('w', false);
            await page.evaluate(() => { window.__aim = 'ground'; });
            await page.waitForTimeout(250);
            await tapRight(80);
          }
        } else {
          await slot(2, st);
          await page.evaluate(() => { window.__aim = 'crystal'; });
          await key('s', st.own < 3.5);
          await page.waitForTimeout(500);
          await key('right', true);
          await page.waitForTimeout(700);
          await key('right', false);
          await key('s', false);
          await page.waitForTimeout(500);
        }
        break;
    }
    await page.waitForTimeout(50);
  }
  await releaseAll();
  await page.evaluate(() => { window.__auto = null; });
  st = await state();
  if (L.want > 0) check(st.score >= L.want || (st.ended && Number(await page.evaluate(() => document.querySelector('.gover.on .lscore b')?.textContent)) >= L.want), `${L.id}: scored ${st.score} (wanted ${L.want} in ${L.cap} s)`);

  if (L.id === 'sword-wtap') {
    // Play it out: the 30-second lesson ends with the end card.
    await page.waitForFunction(() => document.querySelector('.gover.on .lscore'), null, { timeout: 40000 });
    const end = await page.evaluate(() => ({ score: Number(document.querySelector('.gover.on .lscore b').textContent), goal: document.querySelector('.gover.on .goal').textContent, saved: window.__pvp.settings.s.lessons['sword-wtap'] }));
    check(end.score >= 2 && end.saved === end.score, `end card: ${end.score} sprint hits, "${end.goal}", saved best ${end.saved}`);
    await page.waitForTimeout(700); // the card fades in
    await page.screenshot({ path: 'tests/screens/out/lesson-end.png' });
    // Try again restarts it with a fresh score and timer.
    await page.click('.gover.on .btn.primary');
    await page.waitForFunction(() => window.__game && document.querySelector('.gover.on .resume'));
    await page.waitForTimeout(400);
    const again = await page.evaluate(() => ({ h2: document.querySelector('.gover.on h2')?.textContent, best: document.querySelector('.gover.on .goal')?.textContent }));
    check(again.h2?.toLowerCase() === 'sprint resets' && /best: \d/i.test(again.best), `Try again: start card again, "${again.best}"`);
    await play();
    await page.waitForTimeout(600);
    const fresh = await state();
    check(fresh.score === 0 && /^0:(29|30)$/.test(fresh.timer), `restarted: score ${fresh.score}, timer ${fresh.timer}`);
    // The pause menu has Back to Training.
    await page.evaluate(() => { const g = window.__game; if (document.pointerLockElement) document.exitPointerLock(); else { g.input.locked = false; g.input.onLock('unlocked'); } });
    await page.waitForTimeout(300);
    const buttons = await page.evaluate(() => [...document.querySelectorAll('.gover.on button')].map((b) => b.textContent.trim()));
    check(buttons.includes('Restart the lesson') && buttons.includes('Back to Training'), `pause menu: ${buttons.join(' | ')}`);
    await page.screenshot({ path: 'tests/screens/out/lesson-pause.png' });
    await page.evaluate(() => [...document.querySelectorAll('.gover.on button')].find((b) => b.textContent.trim() === 'Back to Training').click());
    await page.waitForSelector('.lessons .lesson');
    await page.waitForTimeout(500);
    const shown = await page.evaluate(() => document.querySelector('.lessons .lesson .bs')?.textContent ?? '');
    check(/best \d/i.test(shown), `Training card shows the best: "${shown}"`);
  } else if (L.id === 'sumo-round') {
    await page.waitForFunction(() => document.querySelector('.gover.on .lscore'), null, { timeout: 15000 }).catch(() => {});
    const end = await page.evaluate(() => ({ score: document.querySelector('.gover.on .lscore b')?.textContent, saved: window.__pvp.settings.s.lessons['sumo-round'] }));
    check(end.score === '1' && end.saved === 1, `off the ring: the goal is met, score ${end.score}`);
  } else if (L.id === 'smp-round') {
    await page.waitForFunction(() => document.querySelector('.gover.on .lscore'), null, { timeout: 30000 }).catch(() => {});
    const end = await page.evaluate(() => ({ on: !!document.querySelector('.gover.on .lscore'), score: document.querySelector('.gover.on .lscore b')?.textContent, goal: document.querySelector('.gover.on .goal')?.textContent }));
    check(end.on && end.score === '0' && end.goal.startsWith('Goal:'), `lost round ends the lesson: score ${end.score}, "${end.goal}"`);
    await page.screenshot({ path: 'tests/screens/out/lesson-lost.png' });
  }
}
await page.evaluate(() => window.__pvp.nav.reset('play', { training: true }));
await page.waitForSelector('.lessons .lesson');
await page.waitForTimeout(500);
await page.screenshot({ path: 'tests/screens/out/lesson-card-after.png' });
console.log('page errors:', errors.length ? errors.slice(0, 8) : 'none');
console.log(fails ? `${fails} FAILED` : 'ALL PASS');
await browser.close();
if (fails || errors.length) process.exitCode = 1;
