/**
 * The bot offer after clicking Play stays still (owner 2026-12-17: "the menu thats offers u a bot when u click play is
 * like flickering"): while the queue waits, only the numbers change. Nothing is made again, no animation starts over,
 * and the button under the mouse stays the same button. Also: nothing in the top bar covers a tab at common widths.
 * Needs the dev API (8790) and client (5190). Run: node tests/screens/bot-offer.mjs
 */
import { chromium } from './browser.mjs';
const API = 'http://127.0.0.1:8790', APP = 'http://127.0.0.1:5190';
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const user = await (await fetch(`${API}/api/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'bo' + Date.now().toString(36).slice(-7), password: 'screens-test-pass' }) })).json();
const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
const errors = [], fails = [];
page.on('pageerror', (e) => errors.push(String(e)));
await page.addInitScript((t) => localStorage.setItem('pvp2.token', t), user.token);
await page.goto(APP);
await page.waitForFunction(() => window.__pvp && !document.getElementById('boot'), null, { timeout: 30000 });
await page.evaluate(() => { window.__pvp.settings.patch({ setupDone: true, tutorialDone: true, tips: false, quality: 'low', fillBotNow: true }); window.__pvp.nav.reset('home'); });
await page.waitForFunction(() => window.__pvp.lobby.connected, null, { timeout: 15000 });
await page.waitForTimeout(600);
await page.click('.bigplay');
await page.waitForSelector('.botoffer', { timeout: 5000 });
await page.waitForTimeout(700);
await page.hover('.botoffer button');
const r = await page.evaluate(async () => {
  let made = 0, anims = 0;
  const what = new Set();
  const watch = new MutationObserver((ms) => {
    for (const m of ms) for (const n of m.addedNodes) {
      // "2 waiting" on a card may change: that is other people.
      if (n.nodeType === 1 && !n.classList.contains('mlive')) { made++; what.add(n.className || n.tagName); }
    }
  });
  for (const el of [document.querySelector('.mpanel'), document.querySelector('.bigplay'), document.querySelector('.modes')]) watch.observe(el, { childList: true, subtree: true });
  document.addEventListener('animationstart', (e) => { if (e.target.closest('.lright')) anims++; }, true);
  const btn = document.querySelector('.botoffer button'), time = document.querySelector('.qstate .num').textContent;
  await new Promise((r) => setTimeout(r, 5200));
  return { made, anims, what: [...what], same: btn.isConnected && btn.matches(':hover'), time, now: document.querySelector('.qstate .num').textContent, sub: document.querySelector('.bigplay .r').textContent };
});
console.log('in 5 s:', JSON.stringify(r));
if (r.made) fails.push(`${r.made} parts were made again (${r.what.join(', ')})`);
if (r.anims) fails.push(`${r.anims} animations started again`);
if (!r.same) fails.push('the button under the mouse was replaced');
if (r.time === r.now) fails.push('the wait does not count');
if (!r.sub.includes(r.now)) fails.push(`PLAY shows ${r.sub}, the box shows ${r.now}`);
await page.screenshot({ path: 'tests/screens/out/bot-offer.png' });
await page.keyboard.press('Escape');
await page.waitForTimeout(400);
if (await page.$('.botoffer')) fails.push('Esc did not cancel the queue');
for (const w of [1100, 1200, 1280, 1366, 1440, 1920]) {
  await page.setViewportSize({ width: w, height: 768 });
  await page.waitForTimeout(250);
  const bad = await page.evaluate(() => {
    const tabs = [...document.querySelectorAll('.tabsbar > *')].map((e) => e.getBoundingClientRect()), right = [...document.querySelectorAll('.mtop .right > *')].map((e) => e.getBoundingClientRect()).filter((b) => b.width);
    return Math.max(...tabs.map((b) => b.right)) > Math.min(...right.map((b) => b.left)) || Math.max(...right.map((b) => b.right)) > innerWidth;
  });
  if (bad) fails.push(`the top bar overlaps at ${w} wide`);
}
console.log('errors:', errors.length ? errors.slice(0, 4) : 'none');
for (const f of fails) console.log('FAIL', f);
console.log(fails.length || errors.length ? 'bot offer: FAILED' : 'bot offer: all checks passed');
await fetch(`${API}/api/account/delete`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${user.token}` }, body: JSON.stringify({ password: 'screens-test-pass' }) });
await browser.close();
if (errors.length || fails.length) process.exitCode = 1;
