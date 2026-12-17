/**
 * Menu looks (stage 4, owner 2026-12-08: "make it so u can choose but make this one the default"): a new account
 * starts on Block; the Settings control (Video, Menu look) switches it and the server keeps it; every menu screen in
 * each look, plus Block at 1280x720 and at 150% zoom, with no page errors and nothing wider than the window.
 * Run: node tests/screens/looks.mjs   Screenshots: tests/screens/out/look-<look>-<screen>.png
 */
import { chromium } from 'playwright-core';
const API = 'http://127.0.0.1:8790', APP = 'http://127.0.0.1:5190';
const LOOKS = ['block', 'crafted', 'smooth', 'glass'];
const SCREENS = [['home', {}], ['play', {}], ['customize', { tab: 'combat', group: 'weapon' }], ['profile', {}], ['settings', { tab: 'video' }]];
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const res = await fetch(`${API}/api/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'lk' + Date.now().toString(36).slice(-7), password: 'screens-test-pass' }) });
const user = await res.json();
const problems = [];
const errors = [];

async function open(viewport, scale = 1) {
  const page = await browser.newPage({ viewport, deviceScaleFactor: scale });
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && !/Failed to load resource.*(401|404)/.test(m.text()) && errors.push(m.text()));
  await page.addInitScript((t) => localStorage.setItem('pvp2.token', t), user.token);
  await page.goto(APP);
  await page.waitForFunction(() => window.__pvp && window.__pvp.nav.id !== '');
  await page.waitForTimeout(2500);
  return page;
}

async function shoot(page, look, tag) {
  for (const [id, p] of SCREENS) {
    await page.evaluate(([id, p]) => { window.__pvp.nav.reset('home'); if (id !== 'home') window.__pvp.nav.go(id, p); }, [id, p]);
    await page.waitForTimeout(id === 'customize' ? 1800 : 1000);
    const st = await page.evaluate(() => ({
      look: document.documentElement.dataset.look,
      wide: document.documentElement.scrollWidth > innerWidth + 1,
      font: document.fonts.check('16px "Mini Square"'),
    }));
    if (st.look !== look) problems.push(`${tag} ${id}: look is ${st.look}, wanted ${look}`);
    if (st.wide) problems.push(`${tag} ${id}: page wider than the window`);
    if ((look === 'block' || look === 'crafted') && !st.font) problems.push(`${tag} ${id}: pixel font not loaded`);
    await page.evaluate(() => document.querySelectorAll('.toast').forEach((e) => e.remove()));
    await page.screenshot({ path: `tests/screens/out/look-${tag}-${id}.png` });
  }
}

// A new account starts on Block.
let page = await open({ width: 1366, height: 768 });
await page.evaluate(() => window.__pvp.settings.patch({ setupDone: true }));
const first = await page.evaluate(() => document.documentElement.dataset.look);
if (first !== 'block') problems.push(`a new account starts on ${first}, not block`);

// The Settings control switches the look and the account keeps it (Settings > Menus and colours since 2026-12-15).
await page.evaluate(() => { window.__pvp.nav.reset('home'); window.__pvp.nav.go('settings', { tab: 'menus' }); });
await page.waitForTimeout(900);
await page.click('.seg[aria-label="Menu look"] button:has-text("Crafted")');
await page.waitForTimeout(400);
const after = await page.evaluate(() => document.documentElement.dataset.look);
if (after !== 'crafted') problems.push(`clicking Crafted gave ${after}`);
await page.locator('.seg[aria-label="Menu look"]').scrollIntoViewIfNeeded();
await page.screenshot({ path: 'tests/screens/out/look-setting.png' });
await page.waitForTimeout(2500); // settings are saved to the account after a short wait
await page.close();
page = await open({ width: 1366, height: 768 });
const kept = await page.evaluate(() => document.documentElement.dataset.look);
if (kept !== 'crafted') problems.push(`after reloading the look is ${kept}, not crafted (not kept on the account)`);

for (const look of LOOKS) {
  await page.evaluate((l) => window.__pvp.settings.set('uiLook', l), look);
  await shoot(page, look, look);
}
await page.evaluate(() => window.__pvp.settings.set('uiLook', 'block'));
await page.waitForTimeout(2500);
await page.close();
for (const [tag, vp, scale] of [['block-1280', { width: 1280, height: 720 }, 1], ['block-150', { width: 911, height: 512 }, 1.5]]) {
  const p = await open(vp, scale);
  await shoot(p, 'block', tag);
  await p.close();
}

console.log(errors.length ? `page errors:\n  ${[...new Set(errors)].slice(0, 6).join('\n  ')}` : 'no page errors');
console.log(problems.length ? `PROBLEMS:\n  ${problems.join('\n  ')}` : 'menu looks: all checks passed');
await browser.close();
process.exit(problems.length || errors.length ? 1 : 0);
