/**
 * Live site check: uses only the real screens of the deployed game (no development hooks exist in the production
 * build), the way a player would.
 *
 *  1. A new visitor signs up, ticks that the recovery codes are saved, skips setup and reaches Home.
 *  2. A bot duel starts from the Play screen: countdown, 3D view and HUD; then Esc, Leave.
 *  3. Log out from Settings, Account; log in again with the same name and password.
 *  4. Two players press "Find duel" and are matched online; one leaves, the other gets the win.
 *  5. Both test accounts are deleted at the end.
 *
 * Run: node tests/live/site.mjs [site] [api]. Screenshots go to tests/screens/out/live-*.png.
 */
import { chromium } from 'playwright-core';
const SITE = process.argv[2] ?? 'https://pvpcraft2-final.trybanme.workers.dev';
const API = process.argv[3] ?? 'https://pvpcraft2-api.trybanme.workers.dev';
const OUT = 'tests/screens/out';
const PASS = 'live-test-pass-42';
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const fails = [];
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${what}`); if (!ok) fails.push(what); };
const users = [];

async function open(tag) {
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource.*(401|404)/.test(m.text())) errors.push(m.text()); });
  await page.goto(SITE);
  return { tag, ctx, page, errors, username: `${tag}${Date.now().toString(36).slice(-6)}` };
}

async function signUp(p) {
  const { page } = p;
  await page.waitForSelector('#li-user', { timeout: 20000 });
  await page.getByRole('button', { name: 'Create an account' }).click();
  await page.fill('#rg-user', p.username);
  await page.fill('#rg-pass', PASS);
  await page.fill('#rg-pass2', PASS);
  await page.check('#rg-agree');
  await page.getByRole('button', { name: 'Create account' }).click();
  await page.waitForSelector('#codes-saved', { timeout: 20000 });
  users.push(p);
  console.log(`${p.tag}: test account ${p.username}`);
  const codes = await page.locator('.codes, .codelist, code').count();
  check(codes > 0, `${p.tag}: recovery codes shown after sign-up`);
  await page.check('#codes-saved');
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: 'Skip, use defaults' }).click();
  await page.waitForSelector('.home', { timeout: 20000 });
  check(true, `${p.tag}: signed up and reached Home`);
}

try {
  const A = await open('lva');
  await signUp(A);
  await A.page.screenshot({ path: `${OUT}/live-home.png` });

  // 2. Bot duel from the Play screen.
  await A.page.locator('[data-nav="play"]').click();
  await A.page.getByRole('button', { name: 'Play bot duel' }).click();
  await A.page.waitForSelector('.gover.on .resume', { timeout: 20000 });
  await A.page.click('.gover.on .resume');
  await A.page.waitForTimeout(2500);
  const hud = await A.page.evaluate(() => ({
    hearts: !!document.querySelector('.hearts, [aria-label^="Health"]'),
    banner: document.querySelector('.hbanner')?.textContent ?? '',
    canvas: !!document.querySelector('canvas'),
  }));
  check(hud.canvas && hud.hearts, `bot duel: 3D view and health bar are there (banner "${hud.banner.trim()}")`);
  await A.page.screenshot({ path: `${OUT}/live-bot.png` });
  const shot = await A.page.screenshot({ clip: { x: 0, y: 0, width: 1366, height: 300 } });
  check(shot.length > 20000, `bot duel: the sky and arena are drawn (top strip ${Math.round(shot.length / 1024)} kB, not a blank image)`);
  await A.page.keyboard.press('Escape');
  await A.page.waitForTimeout(400);
  const leaveDuel = A.page.getByRole('button', { name: /^Leave (the bot )?duel$/ });
  if (await leaveDuel.count()) await leaveDuel.first().click();
  else await A.page.getByRole('button', { name: 'Leave' }).first().click();
  const confirm = A.page.locator('.popup, [role="dialog"], [role="alertdialog"]').getByRole('button', { name: 'Leave', exact: true });
  if (await confirm.count()) await confirm.first().click();
  await A.page.waitForFunction(() => !document.querySelector('.gover'), null, { timeout: 15000 }).catch(() => {});
  check(!(await A.page.locator('.gover').count()), 'bot duel: Leave works');

  // 3. Log out and back in.
  await A.page.goto(SITE);
  await A.page.waitForSelector('.home', { timeout: 20000 });
  await A.page.locator('[data-nav="settings"]').click();
  await A.page.getByRole('tab', { name: 'Account' }).click();
  await A.page.getByRole('button', { name: 'Log out', exact: true }).click();
  const sure = A.page.locator('.popup, [role="dialog"], [role="alertdialog"]').getByRole('button', { name: 'Log out', exact: true });
  if (await sure.count()) await sure.first().click();
  await A.page.waitForSelector('#li-user', { timeout: 20000 });
  check(true, 'log out works');
  await A.page.fill('#li-user', A.username);
  await A.page.fill('#li-pass', PASS);
  await A.page.locator('form.authcard button[type="submit"]').click();
  await A.page.waitForSelector('.home', { timeout: 20000 }).then(() => check(true, 'log in with the same name and password works'), () => check(false, 'log in with the same name and password works'));

  // 4. Online: both press Find duel.
  const B = await open('lvb');
  await signUp(B);
  for (const p of [A, B]) {
    await p.page.locator('[data-nav="play"]').click();
    await p.page.locator('.findbtn').click();
  }
  const matched = await Promise.all([A, B].map((p) => p.page.waitForSelector('.gover.on .resume, .hud, .hbanner', { timeout: 40000 }).then(() => true, () => false)));
  check(matched.every(Boolean), 'online: both players are matched into a duel');
  await A.page.waitForTimeout(1500);
  const names = await Promise.all([A, B].map((p) => p.page.evaluate(() => document.body.innerText)));
  check(names[0].includes(B.username) && names[1].includes(A.username), "online: each player sees the other's name");
  for (const p of [A, B]) { const r = p.page.locator('.gover.on .resume'); if (await r.count()) await r.click(); }
  await A.page.waitForTimeout(3000);
  await A.page.screenshot({ path: `${OUT}/live-online.png` });
  await A.page.keyboard.press('Escape');
  await A.page.waitForTimeout(400);
  const leaveBtn = A.page.getByRole('button', { name: /^Leave/ });
  await leaveBtn.first().click();
  const ok = A.page.locator('.popup, [role="dialog"], [role="alertdialog"]').getByRole('button', { name: 'Leave', exact: true });
  if (await ok.count()) await ok.first().click();
  const won = await B.page.waitForFunction(() => document.body.innerText.includes('Your opponent left the match.'), null, { timeout: 40000 }).then(() => true, () => false);
  check(won, 'online: when one player leaves, the other gets the win');
  check((await B.page.evaluate(() => document.body.innerText)).includes('Your opponent left, so the win is yours.'), 'online: the tip fits a win by the opponent leaving');
  await B.page.screenshot({ path: `${OUT}/live-result.png` });

  for (const p of [A, B]) check(p.errors.length === 0, `${p.tag}: no page errors${p.errors.length ? `: ${p.errors.slice(0, 3).join(' | ')}` : ''}`);

} catch (e) {
  check(false, `test stopped: ${String(e).split(String.fromCharCode(10))[0]}`);
} finally {
  await browser.close();
}

// 5. Clean up the test accounts.
for (const p of users) {
  const login = await (await fetch(`${API}/api/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: p.username, password: PASS }) })).json();
  const r = login.token ? await fetch(`${API}/api/account/delete`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${login.token}` }, body: JSON.stringify({ password: PASS }) }) : null;
  check(!!r?.ok, `test account ${p.username} deleted`);
}
console.log(fails.length ? `${fails.length} failed` : 'All live checks passed.');
if (fails.length) process.exitCode = 1;
