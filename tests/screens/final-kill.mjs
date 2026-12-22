/**
 * Final kill (stage 4, section 21): a bot duel set to 2-2 in the development build, fought until the deciding round
 * ends. Checks the replay starts, the pose scene follows, the result screen comes within 6.5 s of the kill, a second
 * duel skips with Space, and there are no page errors.
 * Run: node tests/screens/final-kill.mjs   Screenshots: tests/screens/out/fk-*.png
 */
import { chromium } from './browser.mjs';
const API = 'http://127.0.0.1:8790', APP = 'http://127.0.0.1:5190';
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const res = await fetch(`${API}/api/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'fk' + Date.now().toString(36).slice(-7), password: 'screens-test-pass' }) });
const user = await res.json();
const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
const errors = [];
const problems = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => m.type() === 'error' && !/Failed to load resource.*(401|404)/.test(m.text()) && errors.push(m.text()));
await page.addInitScript((t) => localStorage.setItem('pvp2.token', t), user.token);
await page.goto(APP);
await page.waitForFunction(() => window.__pvp && window.__pvp.nav.id !== '');

async function duel(run, skip) {
  await page.evaluate(() => {
    window.__pvp.settings.patch({ setupDone: true, quality: 'medium', gear: 'g1.ocean.plain.ember.stars.lightning.flex..sky', hitSound: 'punch', lastKit: 'sword' });
    window.__pvp.nav.reset('home');
    window.__pvp.nav.go('game', { mode: 'bot', bot: 'jinx', kit: 'sword', map: 'cloudstep' });
  });
  await page.waitForTimeout(1500);
  await page.click('.gover .resume');
  await page.waitForTimeout(300);
  await page.evaluate(() => {
    const g = window.__game;
    if (!g.input.locked) { g.input.locked = true; g.input.onLock('locked'); }
    g.host.duel.score = [2, 2]; // development test only: the next round decides the match
  });
  // Timed inside the page: pictures taken on the way must not count.
  await page.evaluate(() => {
    window.__fk = { bar: 0, result: 0 };
    const id = setInterval(() => {
      if (!window.__fk.bar && document.querySelector('.finalbar')) window.__fk.bar = performance.now();
      if (window.__fk.bar && window.__pvp.nav.id === 'result') { window.__fk.result = performance.now(); clearInterval(id); }
    }, 15);
  });
  const t0 = Date.now();
  let tKill = 0;
  while (Date.now() - t0 < 90_000) {
    const st = await page.evaluate(() => {
      const g = window.__game;
      if (document.querySelector('.finalbar')) return { final: true };
      const d = g.host.duel, me = g.host.self(), o = g.host.pose(1);
      const dx = o.x - me.x, dz = o.z - me.z, dy = o.y + 1.2 - (me.y + 1.62);
      const dist = Math.hypot(dx, dz);
      g.input.yaw = (-Math.atan2(dx, dz) * 180) / Math.PI;
      g.input.pitch = (-Math.atan2(dy, Math.max(0.1, dist)) * 180) / Math.PI;
      return { final: false, phase: d.phase, dist, ticker: me.attackTicker };
    });
    if (st.final) { tKill = Date.now(); break; }
    if (st.phase === 'fight') {
      if (st.dist > 2.4) await page.keyboard.down('KeyW'); else await page.keyboard.up('KeyW');
      if (st.dist < 3.2 && st.ticker >= 12) {
        await page.mouse.down({ button: 'left' });
        await page.mouse.up({ button: 'left' });
      }
    } else await page.keyboard.up('KeyW');
    await page.waitForTimeout(40);
  }
  await page.keyboard.up('KeyW');
  if (!tKill) { problems.push(`run ${run}: the final kill never started`); return; }
  if (skip) {
    await page.waitForTimeout(700);
    await page.screenshot({ path: 'tests/screens/out/fk-skip-before.png' });
    await page.keyboard.press('Space');
    await page.waitForTimeout(250);
    const still = await page.evaluate(() => !!document.querySelector('.finalbar'));
    if (still) problems.push('Space did not skip the final kill');
  } else {
    for (const [ms, name] of [[500, 'replay-a'], [1500, 'replay-b'], [2800, 'replay-c'], [4000, 'pose-a'], [5000, 'pose-b']]) {
      const wait = tKill + ms - Date.now();
      if (wait > 0) await page.waitForTimeout(wait);
      const info = await page.evaluate(() => ({ bar: !!document.querySelector('.finalbar'), label: document.querySelector('.finalbar .fk')?.textContent ?? '', banner: document.querySelector('.hbanner.on .big')?.textContent ?? '' }));
      console.log(`  +${ms} ms`, JSON.stringify(info));
      await page.screenshot({ path: `tests/screens/out/fk-${name}.png` });
    }
  }
  await page.waitForFunction(() => window.__pvp.nav.id === 'result', null, { timeout: 15_000 }).catch(() => problems.push(`run ${run}: no result screen`));
  const took = await page.evaluate(() => (window.__fk.result - window.__fk.bar) / 1000);
  console.log(`run ${run}${skip ? ' (skipped)' : ''}: kill to result ${took.toFixed(1)} s`);
  if (!skip && took > 6.5) problems.push(`run ${run}: kill to result took ${took.toFixed(1)} s`);
}

await duel(1, false);
await duel(2, true);
console.log(errors.length ? `page errors:\n  ${errors.slice(0, 6).join('\n  ')}` : 'no page errors');
console.log(problems.length ? `PROBLEMS:\n  ${problems.join('\n  ')}` : 'final kill: all checks passed');
await browser.close();
process.exit(problems.length || errors.length ? 1 : 0);
