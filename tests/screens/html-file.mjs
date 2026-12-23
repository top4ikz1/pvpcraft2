/**
 * The HTML file plays online by itself (owner, 2026-12-14: "make online work in the file", "i dont want any
 * redirecting or anything"). Uses a copy of the file built for the local dev server, opened from disk:
 *  1. It never loads or opens the website; the only address it asks is the game's server.
 *  2. Log in through the file's own log in form, then Play.
 *     A custom lobby shows its arena picture: every picture comes out of the file (owner 2026-12-23: it was black).
 *  3. Two copies of the file queue for Quick Duel, meet in the map vote and start the match online.
 *  4. With the server unreachable, the log in screen offers play on this computer, and a bot duel starts.
 *  5. BedWars with bots runs in the file: the arena, the shop, and every picture in it is there.
 * Needs the dev API (8790). Builds release/PvPCraft2-localtest.html and deletes it after.
 * Run: node tests/screens/html-file.mjs   Screenshots: tests/screens/out/htmlfile-*.png
 */
import { chromium } from './browser.mjs';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { rmSync } from 'node:fs';
const API = 'http://127.0.0.1:8790';
const NAME = 'PvPCraft2-localtest.html';
execFileSync(process.execPath, ['tools/singlefile.mjs', NAME], { env: { ...process.env, PVP2_API: API }, stdio: 'ignore' });
const FILE = pathToFileURL(resolve('release', NAME)).href;
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
let fails = 0;
const check = (ok, what) => {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${what}`);
  if (!ok) fails++;
};
const PASS = 'screens-test-pass';
const users = [];
for (const n of ['fa', 'fb']) {
  const u = await (await fetch(`${API}/api/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: n + Date.now().toString(36).slice(-7), password: PASS }) })).json();
  users.push(u);
}
const hosts = new Set();
const errors = [];
/** One player: a fresh browser with the file open. `token` logs in at once; without it the log in form is used. */
async function player(token, blockServer = false) {
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  await ctx.route(/^(https?|wss?):\/\//, (r) => {
    const u = new URL(r.request().url());
    hosts.add(u.host);
    if (blockServer || u.host !== '127.0.0.1:8790') return r.abort('blockedbyclient');
    return r.continue();
  });
  await ctx.addInitScript(([t]) => {
    localStorage.setItem('pvp2.settings', JSON.stringify({ setupDone: true, lastKit: 'sword', queueKits: ['sword'] }));
    if (t) localStorage.setItem('pvp2.token', t);
  }, [token]);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(FILE);
  return page;
}

// ---- 1 and 2: log in through the file's form.
const A = await player('');
await A.waitForSelector('#li-user', { timeout: 30000 });
await A.waitForTimeout(1500);
check(!(await A.$('.offline')), 'the file reaches the server: no "server unreachable" offer');
await A.fill('#li-user', users[0].user.username);
await A.fill('#li-pass', PASS);
await A.click('.authcard button[type=submit]');
const inA = await A.waitForSelector('.nav[data-nav=play]', { timeout: 20000 }).then(() => true, () => false);
check(inA, 'logged in from the file');
await A.click('.nav[data-nav=play]');
await A.waitForSelector('.bigplay', { timeout: 20000 });
await A.waitForTimeout(800);
await A.screenshot({ path: 'tests/screens/out/htmlfile-play.png' });

// ---- 2b: no picture still points at a web address the file does not have.
const missing = () => A.evaluate(() => [...document.querySelectorAll('*')].filter((e) => getComputedStyle(e).backgroundImage.includes('/assets/') || (e instanceof HTMLImageElement && e.src.includes('/assets/') && !e.src.startsWith('data:'))).map((e) => e.className || e.tagName));
check(!(await missing()).length, `every picture on Home is in the file ${await missing()}`);
await A.click('.mode.m-custom');
await A.waitForTimeout(1200);
await A.click('.bigplay');
const back = await A.waitForFunction(() => getComputedStyle(document.querySelector('.rback') ?? document.body).backgroundImage.startsWith('url("data:'), null, { timeout: 8000 }).then(() => true, () => false);
check(back && !(await missing()).length, `the custom lobby shows its arena ${await missing()}`);
await A.screenshot({ path: 'tests/screens/out/htmlfile-lobby.png' });
await A.click('.topbar .btn:has-text("Leave the lobby")');
await A.waitForSelector('.mode.m-quick');
await A.click('.mode.m-quick');

// ---- 3: two files meet online.
const B = await player(users[1].token);
await B.waitForSelector('.nav[data-nav=play]', { timeout: 30000 });
await B.click('.nav[data-nav=play]');
await B.waitForSelector('.bigplay', { timeout: 20000 });
await A.click('.bigplay');
await B.waitForTimeout(500);
await B.click('.bigplay');
const ban = await Promise.all([A, B].map((p) => p.waitForSelector('.vote', { timeout: 20000 }).then(() => true, () => false)));
check(ban[0] && ban[1], 'both files are matched online and see the map vote');
await A.screenshot({ path: 'tests/screens/out/htmlfile-vote.png' });
for (const p of [A, B]) await p.locator('.vote .btn', { hasText: 'Any map' }).click().catch(() => {});
const game = await Promise.all([A, B].map((p) => p.waitForSelector('.gover.on, canvas', { timeout: 30000 }).then(() => true, () => false)));
await A.waitForTimeout(2500);
const live = await Promise.all([A, B].map((p) => p.evaluate(() => !!document.querySelector('.hud .score'))));
check(game[0] && game[1] && live[0] && live[1], 'the online match starts in both files');
await A.screenshot({ path: 'tests/screens/out/htmlfile-match.png' });
check(A.url().startsWith('file:') && B.url().startsWith('file:'), 'both are still the file: nothing redirected');
await A.context().close();
await B.context().close();

// ---- 4: server unreachable.
const C = await player('', true);
const offer = await C.waitForSelector('.offline .orow', { timeout: 30000 }).then(() => true, () => false);
check(offer, 'server unreachable: the log in screen offers play on this computer');
await C.locator('.offline .btn', { hasText: 'Bot duel' }).click();
check(await C.waitForSelector('.gover.on .resume', { timeout: 30000 }).then(() => true, () => false), 'a bot duel starts with no server');
await C.context().close();

// ---- 5: BedWars.
const E = await player(users[0].token);
await E.waitForSelector('.mode.m-bed', { timeout: 30000 });
await E.click('.mode.m-bed');
await E.locator('.optbtn', { hasText: 'Only bots' }).click();
check(await E.waitForSelector('.gover.on .resume', { timeout: 40000 }).then(() => true, () => false), 'BedWars with bots starts in the file');
await E.waitForTimeout(800);
await E.click('.gover.on .resume');
await E.waitForSelector('.gshopk.on', { timeout: 15000 });
await E.keyboard.press('e');
await E.waitForTimeout(700);
const lost = await E.evaluate(() => [...document.images].filter((i) => i.getAttribute('src') && i.complete && !i.naturalWidth).map((i) => i.getAttribute('src').slice(0, 60)));
check((await E.locator('.gshop .wtile').count()) === 14 && !lost.length, `the shop with all its pictures (${lost.length} lost${lost.length ? `: ${lost.slice(0, 3).join(', ')}` : ''})`);
await E.screenshot({ path: 'tests/screens/out/html-file-bedwars.png' });
await E.context().close();

check([...hosts].every((h) => h === '127.0.0.1:8790'), `the only address asked was the game's server (${[...hosts].join(', ')})`);
for (const u of users) await fetch(`${API}/api/account/delete`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${u.token}` }, body: JSON.stringify({ password: PASS }) });
rmSync(resolve('release', NAME), { force: true });
console.log(errors.length ? `page errors: ${errors.slice(0, 3).join(' | ')}` : 'no page errors');
console.log(fails || errors.length ? 'html file: FAILED' : 'html file: all checks passed');
await browser.close();
if (fails || errors.length) process.exitCode = 1;
