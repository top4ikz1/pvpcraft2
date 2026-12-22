/**
 * The game inside a frame on another site's page, the way game sites such as itch.io show it (owner 2026-12-22: "host it
 * on as many free platforms as possible"). Uses the one-file game built for the local dev server, served from one address
 * and framed by a page on another:
 *  1. It reaches the server, logs in through its own form, and stays logged in after a reload.
 *  2. A bot duel starts, the first click takes the mouse, and the keys reach the game.
 *  3. A Quick Duel can be queued (the live connection opens from inside the frame).
 * Needs the dev API (8790). Builds release/PvPCraft2-embedtest.html and deletes it after. Run: node tests/screens/embed.mjs
 */
import { chromium } from './browser.mjs';
import { createServer } from 'node:http';
import { execFileSync } from 'node:child_process';
import { readFileSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
const API = 'http://127.0.0.1:8790', NAME = 'PvPCraft2-embedtest.html', PASS = 'screens-test-pass';
execFileSync(process.execPath, ['tools/singlefile.mjs', NAME], { env: { ...process.env, PVP2_API: API }, stdio: 'ignore' });
const html = readFileSync(resolve('release', NAME));
rmSync(resolve('release', NAME), { force: true });
const serve = (body) => new Promise((ok) => { const s = createServer((_, r) => { r.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); r.end(body(s)); }); s.listen(0, '127.0.0.1', () => ok(s)); });
const game = await serve(() => html);
const src = `http://127.0.0.1:${game.address().port}/`;
// The same permissions itch.io gives its game frame.
const host = await serve(() => `<!doctype html><title>host</title><body style="margin:0;background:#222"><h1 style="color:#fff">A game site</h1><iframe id="g" src="${src}" allow="autoplay; fullscreen *; gamepad; cross-origin-isolated" allowfullscreen style="width:1280px;height:720px;border:0"></iframe>`);
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
let fails = 0;
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${what}`); if (!ok) fails++; };
const user = await (await fetch(`${API}/api/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'em' + Date.now().toString(36).slice(-7), password: PASS }) })).json();
const page = await browser.newPage({ viewport: { width: 1366, height: 860 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
const open = async () => {
  await page.goto(`http://localhost:${host.address().port}/`);
  return (await page.waitForSelector('#g')).contentFrame();
};
let g = await open();
await g.waitForSelector('#li-user', { timeout: 30000 });
await g.evaluate(() => localStorage.setItem('pvp2.settings', JSON.stringify({ setupDone: true, tutorialDone: true, quality: 'low', lastKit: 'sword', queueKits: ['sword'] })));
g = await open();
await g.waitForSelector('#li-user', { timeout: 30000 });
await page.waitForTimeout(1500);
check(!(await g.$('.offline')), 'the framed game reaches the server');
await g.fill('#li-user', user.user.username);
await g.fill('#li-pass', PASS);
await g.click('.authcard button[type=submit]');
check(await g.waitForSelector('.bigplay', { timeout: 20000 }).then(() => true, () => false), 'logs in inside the frame');
g = await open();
check(await g.waitForSelector('.bigplay', { timeout: 30000 }).then(() => true, () => false), 'still logged in after a reload');
await page.screenshot({ path: 'tests/screens/out/embed-home.png' });
// Quick Duel's queue, over the live connection.
await g.click('.bigplay');
const queued = await g.waitForSelector('.qstate', { timeout: 15000 }).then(() => true, () => false);
check(queued, 'Quick Duel queues from inside the frame');
await g.locator('.qstate button, .mpanel button', { hasText: 'Cancel' }).first().click();
await page.waitForTimeout(600);
// A bot duel, with the mouse taken by the game.
await g.click('.mode.m-bot');
await page.waitForTimeout(500);
await g.click('.bigplay');
await g.waitForSelector('.gover.on .resume', { timeout: 30000 });
await g.click('.gover.on .resume');
await page.waitForTimeout(1200);
check(await g.evaluate(() => !!document.pointerLockElement), 'the first click takes the mouse inside the frame');
check(await g.evaluate(() => document.hasFocus()), 'the keys go to the framed game');
check(await g.waitForFunction(() => !document.querySelector('.gover.on') && document.querySelector('.hud .score'), null, { timeout: 15000 }).then(() => true, () => false), 'the bot duel is running');
await page.screenshot({ path: 'tests/screens/out/embed-duel.png' });
await fetch(`${API}/api/account/delete`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${user.token}` }, body: JSON.stringify({ password: PASS }) });
await browser.close();
game.close(); host.close();
console.log(errors.length ? `page errors: ${errors.slice(0, 3).join(' | ')}` : 'no page errors');
console.log(fails || errors.length ? 'embed: FAILED' : 'embed: all checks passed');
if (fails || errors.length) process.exitCode = 1;
