/**
 * Everyday controls in each menu look (owner, 2026-12-08: "restyle everything that's basic or unstyled"):
 * switches, text fields, drop-down lists, check boxes, colour pickers, key caps, scroll bars, pop-ups and toasts.
 * Shoots the screens that use them and checks that no control is drawn by the browser itself.
 * Needs the dev API (8790) and dev client (5190). Run: node tests/screens/basics.mjs [look ...]
 * Screenshots: tests/screens/out/basics-<look>-<screen>.png
 */
import { chromium } from 'playwright-core';
const API = 'http://127.0.0.1:8790', APP = 'http://127.0.0.1:5190';
const OUT = 'tests/screens/out';
const LOOKS = process.argv.slice(2).length ? process.argv.slice(2) : ['block', 'crafted', 'smooth', 'glass'];
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const fails = [];
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${what}`); if (!ok) fails.push(what); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const username = 'bs' + Date.now().toString(36).slice(-7);
const user = await (await fetch(`${API}/api/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username, password: 'screens-test-pass' }) })).json();
const errors = [];
const watch = (page) => {
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && !/Failed to load resource.*(401|404)/.test(m.text()) && errors.push(m.text()));
};

/** Controls on the page that still use the browser's own drawing. */
const nativeControls = (page) => page.evaluate(() => {
  const bad = [];
  for (const el of document.querySelectorAll('input, select, textarea')) {
    if (el.type === 'hidden' || el.hidden || el.closest('[hidden]') || el.offsetParent === null) continue;
    const ap = getComputedStyle(el).appearance;
    if (['checkbox', 'radio', 'range', 'color'].includes(el.type) || el.tagName === 'SELECT') {
      if (ap !== 'none') bad.push(`${el.tagName.toLowerCase()}[${el.type}] ${el.getAttribute('aria-label') ?? el.id ?? ''}`);
    }
  }
  return bad;
});

for (const look of LOOKS) {
  // ---------------------------------------------------------------- signed out: the sign-up form
  {
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
    const page = await ctx.newPage();
    watch(page);
    await page.addInitScript((l) => { localStorage.setItem('pvp2.look', l); }, look);
    await page.goto(APP);
    await page.waitForFunction(() => window.__pvp && window.__pvp.nav.id !== '');
    await page.evaluate((l) => { window.__pvp.settings.set('uiLook', l); window.__pvp.nav.reset('register'); }, look);
    await sleep(1200);
    await page.locator('input[type="password"]').first().fill('abc');
    await page.locator('input[type="checkbox"]').first().check().catch(() => {});
    await page.mouse.move(5, 5);
    await page.screenshot({ path: `${OUT}/basics-${look}-register.png` });
    const bad = await nativeControls(page);
    check(bad.length === 0, `${look}: sign-up form has no browser-drawn controls${bad.length ? ` (${bad.join(', ')})` : ''}`);
    // The offline offer (server unreachable) has the drop-down lists.
    await page.evaluate(() => window.__pvp.nav.reset('login', { offline: true }));
    await sleep(900);
    await page.locator('select.field').first().scrollIntoViewIfNeeded();
    await page.mouse.move(5, 5);
    await page.screenshot({ path: `${OUT}/basics-${look}-offline.png` });
    const bad2 = await nativeControls(page);
    check(bad2.length === 0 && (await page.locator('select.field').count()) > 0, `${look}: offline offer's lists are drawn by the game${bad2.length ? ` (${bad2.join(', ')})` : ''}`);
    await ctx.close();
  }
  // ---------------------------------------------------------------- signed in
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 }, permissions: ['clipboard-read', 'clipboard-write'] });
  const page = await ctx.newPage();
  watch(page);
  await page.addInitScript((t) => localStorage.setItem('pvp2.token', t), user.token);
  await page.goto(APP);
  await page.waitForFunction(() => window.__pvp && window.__pvp.nav.id !== '');
  await page.evaluate((l) => window.__pvp.settings.patch({ setupDone: true, uiLook: l }), look);
  const go = async (id, p, shot) => {
    await page.evaluate(([id, p]) => { window.__pvp.nav.reset('home'); window.__pvp.nav.go(id, p); }, [id, p]);
    await sleep(1000);
    await page.mouse.move(5, 5);
    await page.screenshot({ path: `${OUT}/basics-${look}-${shot}.png` });
    const bad = await nativeControls(page);
    check(bad.length === 0, `${look}: ${shot} has no browser-drawn controls${bad.length ? ` (${bad.join(', ')})` : ''}`);
  };
  await go('settings', { tab: 'controls' }, 'controls');
  await go('settings', { tab: 'hud' }, 'hud');
  await page.locator('.xtools').scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${OUT}/basics-${look}-crosshair.png` });
  // A hover hint: the game draws it, and the title is back once the pointer leaves.
  const any = page.locator('.xtools .anyw');
  await any.hover();
  await sleep(800);
  const hint = await page.evaluate(() => document.querySelector('.hint')?.textContent ?? '');
  await page.screenshot({ path: `${OUT}/basics-${look}-hint.png` });
  await page.mouse.move(5, 5);
  await sleep(200);
  const back = await any.getAttribute('title');
  check(hint === 'Any color' && back === 'Any color' && !(await page.evaluate(() => !!document.querySelector('.hint'))), `${look}: hover hint shows in the game's style and the title comes back (${hint}, ${back})`);
  await go('settings', { tab: 'accessibility' }, 'access');
  await go('settings', { tab: 'account' }, 'account');
  await go('customize', { tab: 'profile', group: 'namecolor' }, 'namecolor');
  await go('skineditor', {}, 'skineditor');
  // The settings code pop-up (text boxes) and a toast.
  await page.evaluate(() => { window.__pvp.nav.reset('home'); window.__pvp.nav.go('settings', { tab: 'video' }); });
  await sleep(900);
  await page.click('.btn:has-text("Settings code")');
  await sleep(500);
  await page.fill('.pop textarea:not([readonly])', 'PVP2S1-');
  await page.click('.pop .btn:has-text("Copy")').catch(() => {});
  await sleep(500);
  await page.screenshot({ path: `${OUT}/basics-${look}-popup.png` });
  await ctx.close();
}

console.log(errors.length ? `page errors:\n  ${[...new Set(errors)].slice(0, 6).join('\n  ')}` : 'no page errors');
await fetch(`${API}/api/account/delete`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${user.token}` }, body: JSON.stringify({ password: 'screens-test-pass' }) });
console.log(fails.length || errors.length ? `FAILED ${fails.length}:\n  ${fails.join('\n  ')}` : 'basics: all checks passed');
await browser.close();
process.exit(fails.length || errors.length ? 1 : 0);
