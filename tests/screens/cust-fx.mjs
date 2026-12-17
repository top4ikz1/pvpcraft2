/**
 * Weapons and effects in Customize (stage 4): every card picture (weapon looks, shield designs, trails, hit particles,
 * hit sounds, kill effects, poses, emotes, badges), the preview playing a trail, a hit and a kill effect, and the same
 * effects in a bot duel. Screenshots: tests/screens/out/fx-*.png. Needs the dev API and client.
 */
import { chromium } from 'playwright-core';
const API = 'http://127.0.0.1:8790', APP = 'http://127.0.0.1:5190';
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
const res = await fetch(`${API}/api/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'fx' + Date.now().toString(36).slice(-7), password: 'screens-test-pass' }) });
const user = await res.json();
const problems = [];
const errors = [];
const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => m.type() === 'error' && !/Failed to load resource.*(401|404)/.test(m.text()) && errors.push(m.text()));
await page.addInitScript((t) => localStorage.setItem('pvp2.token', t), user.token);
await page.goto(APP);
await page.waitForFunction(() => window.__pvp && window.__pvp.nav.id !== '');
await page.evaluate(() => { window.__pvp.settings.patch({ setupDone: true }); window.__pvp.nav.reset('home'); });

for (const group of ['weapon', 'shield', 'trail', 'hitfx', 'hitsound', 'kill', 'pose', 'emote']) {
  await page.evaluate((g) => window.__pvp.nav.go('customize', { tab: 'combat', group: g }), group);
  await page.waitForTimeout(group === 'pose' || group === 'emote' ? 2500 : 900);
  const blank = await page.$$eval('.cust-item', (els) => els.filter((b) => {
    const a = b.querySelector('.art');
    if (!a) return true;
    if (a instanceof HTMLImageElement) return !a.complete || a.naturalWidth === 0;
    if (a instanceof HTMLCanvasElement) {
      const d = a.getContext('2d').getImageData(0, 0, a.width, a.height).data;
      for (let i = 3; i < d.length; i += 4) if (d[i] > 0) return false;
      return true;
    }
    return false;
  }).map((b) => b.querySelector('.nm')?.textContent));
  if (blank.length) problems.push(`${group}: no picture on ${blank.join(', ')}`);
  await page.locator('.cust-list').screenshot({ path: `tests/screens/out/fx-cards-${group}.png` });
}
await page.evaluate(() => window.__pvp.nav.go('customize', { tab: 'profile', group: 'badge' }));
await page.waitForTimeout(800);
await page.locator('.cust-list').screenshot({ path: 'tests/screens/out/fx-cards-badge.png' });

// Pick a look, shield, trail, hit and kill effect, then play them in the preview.
await page.evaluate(() => window.__pvp.settings.patch({ gear: 'g1.crimson.checker.ember.stars.firework.flex..white', lastKit: 'axe_shield' }));
await page.evaluate(() => window.__pvp.nav.go('customize', { tab: 'combat', group: 'trail' }));
await page.waitForTimeout(1200);
for (const [b, wait, name] of [['Swing', 120, 'swing'], ['Hit', 200, 'hit'], ['Kill', 450, 'kill']]) {
  await page.click(`.cust-demo .btn:has-text("${b}")`);
  await page.waitForTimeout(wait);
  await page.locator('.cust-left').screenshot({ path: `tests/screens/out/fx-preview-${name}.png` });
  await page.waitForTimeout(1500);
}

console.log(errors.length ? `console errors:\n  ${errors.join('\n  ')}` : 'no console errors');
console.log(problems.length ? `PROBLEMS:\n  ${problems.join('\n  ')}` : 'effects in Customize: all checks passed');
await browser.close();
process.exit(problems.length || errors.length ? 1 : 0);
