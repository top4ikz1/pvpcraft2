/**
 * Contextual tips (section 12) in a real browser (development build): in a Sword bot duel an early (part-charged) hit
 * shows the charge tip; in an Axe and Shield duel the shield tip shows when the first round starts and goes after 9 s;
 * it does not show again in the next duel; with "Tips while you play" switched off in Settings, Controls, a Mace and Spear duel
 * shows no wind charge tip. Screenshot: tests/screens/out/tip-shield.png. Needs the dev API (8790) and client (5190).
 * Run: node tests/screens/tips.mjs
 */
import { chromium } from './browser.mjs';
const API = 'http://127.0.0.1:8790', APP = 'http://127.0.0.1:5190';
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const res = await fetch(`${API}/api/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'tip' + Date.now().toString(36).slice(-7), password: 'screens-test-pass' }) });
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
  s.set('keys', { ...s.s.keys, sprint: 'ControlLeft' }); // a sprint key, to chase after knockback
});
let fails = 0;
const check = (ok, what) => {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${what}`);
  if (!ok) fails++;
};
const tip = () => page.evaluate(() => (document.querySelector('.hud .tipcard.on')?.textContent ?? ''));

/** A bot duel against the Easy bot on Cloudstep (open ground: this player walks straight ahead), started and fighting. */
async function duel(kit) {
  await page.evaluate((k) => window.__pvp.nav.reset('game', { mode: 'bot', level: 0, kit: k, map: 'cloudstep' }), kit);
  await page.waitForFunction(() => window.__game && document.querySelector('.gover.on .resume'));
  await page.waitForTimeout(400);
  await page.click('.gover .resume');
  await page.evaluate(() => {
    const g = window.__game;
    if (!g.input.locked) { g.input.locked = true; g.input.onLock('locked'); }
    const origTick = g.host.onTick;
    g.host.onTick = (o) => {
      origTick(o);
      const me = g.host.self(), op = g.host.pose(1);
      const dx = op.x - me.x, dz = op.z - me.z, dy = op.y + 1.1 - (me.y + 1.62);
      g.input.yaw = (-Math.atan2(dx, dz) * 180) / Math.PI;
      g.input.pitch = (-Math.atan2(dy, Math.max(0.1, Math.hypot(dx, dz))) * 180) / Math.PI;
      // Spam-clicking in reach, as a player who has not learned charge timing does. Swings at air would lock the
      // swing for 10 ticks (Java's miss time), so only in reach; and a swing at someone still invulnerable from the
      // last hit lands nothing but starts the charge over, so the next hit that lands is an early one.
      const them = g.host.duel.players[1];
      if (window.__spam && Math.hypot(dx, dz) < 2.8 && (them.invulnerableTime <= 10 || me.attackTicker >= 3)) {
        document.dispatchEvent(new MouseEvent('mousedown', { button: 0 }));
        document.dispatchEvent(new MouseEvent('mouseup', { button: 0 }));
      }
    };
  });
  await page.waitForFunction(() => window.__game.host.duel.phase === 'fight', null, { timeout: 40000 });
  await page.waitForTimeout(500);
}

// 1. A Sword duel (the kit has no tip of its own): an early, half-charged hit shows the charge tip.
await duel('sword');
check((await tip()) === '', 'Sword duel: no tip at the start (the kit has no shield or wind charge)');
let charge = '';
let t0 = Date.now();
await page.keyboard.down('ControlLeft');
await page.keyboard.down('KeyW');
await page.evaluate(() => (window.__spam = true));
while (Date.now() - t0 < 40000 && !charge) {
  charge = await tip();
  await page.waitForTimeout(80);
}
await page.evaluate(() => (window.__spam = false));
await page.keyboard.up('KeyW');
await page.keyboard.up('ControlLeft');
check(/attack charge/.test(charge), `an early hit shows the charge tip: "${charge.slice(0, 70)}"`);
await page.screenshot({ path: 'tests/screens/out/tip-charge.png' });

// 2. Axe and Shield: the shield tip at the start of the first round.
await duel('axe_shield');
const first = await tip();
check(/raise your shield/.test(first), `Axe and Shield duel opens with the shield tip: "${first.slice(0, 70)}"`);
await page.screenshot({ path: 'tests/screens/out/tip-shield.png' });
const seen = await page.evaluate(() => window.__pvp.settings.s.tipsSeen);
check(seen.includes('myShield') && seen.includes('charge'), `both saved as shown: ${JSON.stringify(seen)}`);
await page.waitForTimeout(9300);
check((await tip()) === '', 'the tip goes after 9 s');

// 3. The next duel does not repeat them.
await duel('axe_shield');
await page.waitForTimeout(800);
check((await tip()) === '', 'next duel: the shield tip is not shown again');

// 4. Switched off in Settings, Controls: no wind charge tip in a Mace and Spear duel.
await page.evaluate(() => window.__pvp.nav.reset('settings', { tab: 'controls' }));
await page.waitForSelector('.srow[data-key="tips"] .toggle');
await page.click('.srow[data-key="tips"] .toggle');
const off = await page.evaluate(() => window.__pvp.settings.s.tips);
check(off === false, 'Settings, Controls has "Tips while you play"; switched off');
await duel('mace_spear');
await page.waitForTimeout(1500);
check((await tip()) === '', 'tips off: no wind charge tip in a Mace and Spear duel');
check(!(await page.evaluate(() => window.__pvp.settings.s.tipsSeen)).includes('wind'), 'the wind charge tip is still unseen (it shows if tips go back on)');

console.log('page errors:', errors.length ? errors.slice(0, 8) : 'none');
console.log(fails ? `${fails} FAILED` : 'ALL PASS');
await browser.close();
if (fails || errors.length) process.exitCode = 1;
