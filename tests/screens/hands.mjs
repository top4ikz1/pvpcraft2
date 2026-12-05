/**
 * The items in first person, in a few kits, at 1366x768 (development build): idle and, for a shield kit, with the
 * shield raised. Saves tests/screens/out/hands-<tag>-<name>.png. Needs the dev API (8790) and client (5190).
 * Run: node tests/screens/hands.mjs <tag>
 */
import { chromium } from 'playwright-core';
const API = 'http://127.0.0.1:8790', APP = 'http://127.0.0.1:5190';
const tag = process.argv[2] ?? 'now';
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const res = await fetch(`${API}/api/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'hands' + Date.now().toString(36).slice(-7), password: 'screens-test-pass' }) });
const user = await res.json();
const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
await page.addInitScript((t) => localStorage.setItem('pvp2.token', t), user.token);
await page.goto(APP);
await page.waitForFunction(() => window.__pvp && window.__pvp.nav.id !== '');
await page.evaluate(() => window.__pvp.settings.set('setupDone', true));
await page.addStyleTag({ content: '.hbanner { display: none !important; }' });

const shots = [
  ['axe_shield', 'idle', false],
  ['axe_shield', 'block', true],
  ['mace_spear', 'idle', false],
  ['uhc', 'idle', false],
];
for (const [kit, name, block] of shots) {
  await page.evaluate((kit) => window.__pvp.nav.reset('game', { mode: 'bot', level: 0, kit, map: 'vine_court' }), kit);
  await page.waitForTimeout(1200);
  await page.click('.gover .resume');
  await page.evaluate(() => {
    const g = window.__game;
    if (!g.input.locked) { g.input.locked = true; g.input.onLock('locked'); }
  });
  // Wait for the fight to start (the shield can only go up then), and for the hands to rise.
  await page.waitForFunction(() => window.__game.host.duel.phase === 'fight', null, { timeout: 15000 });
  // Look straight ahead along the spawn (the click above can move the view).
  await page.evaluate(() => {
    const g = window.__game;
    g.input.yaw = g.host.self().yaw;
    g.input.pitch = 8;
  });
  if (block) await page.mouse.down({ button: 'right' });
  await page.waitForTimeout(900);
  await page.screenshot({ path: `tests/screens/out/hands-${tag}-${kit}-${name}.png` });
  if (block) await page.mouse.up({ button: 'right' });
}
console.log('page errors:', errors.length ? errors.slice(0, 5) : 'none');
await browser.close();
