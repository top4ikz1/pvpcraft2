/**
 * The Ideas board (owner 2026-12-17: "add an option for anyone to send like messages or edits they want in the game",
 * "make it so everybody can see it"). Two players on the development build: A posts an idea from the page, B sees it
 * and reports it, A takes it down, text is shown as text (no code runs). Saves tests/screens/out/ideas.png.
 * Needs the dev API (8790) and client (5190). Run: node tests/screens/ideas.mjs
 */
import { chromium } from 'playwright-core';
const API = 'http://127.0.0.1:8790', APP = 'http://127.0.0.1:5190';
const OUT = new URL('./out/', import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1');
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const reg = async (p) => (await fetch(`${API}/api/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: p + Date.now().toString(36).slice(-7), password: 'screens-test-pass' }) })).json();
const call = (token, method, path, body) => fetch(API + path, { method, headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: body ? JSON.stringify(body) : undefined }).then((r) => r.json());
const A = await reg('ida'), B = await reg('idb');
const problems = [];
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) problems.push(what); };
const open = async (user) => {
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(String(e)));
  await page.addInitScript((t) => localStorage.setItem('pvp2.token', t), user.token);
  await page.goto(APP);
  await page.waitForFunction(() => window.__pvp && window.__pvp.nav.id !== '');
  await page.evaluate(() => window.__pvp.settings.patch({ setupDone: true }));
  return page;
};

// A: the big button on Home opens the page; post an idea with some markup in it.
const pa = await open(A);
await pa.evaluate(() => window.__pvp.nav.reset('home'));
await pa.waitForSelector('.newsbtn');
await pa.click('.newsbtn');
await pa.waitForSelector('.ideaform textarea');
check(await pa.evaluate(() => window.__pvp.nav.id === 'news'), 'the big Updates button on Home opens Updates and ideas');
const idea = `Add a sumo kit <b>please</b> <img src=x onerror="window.__x=1"> ${Date.now()}`;
await pa.click('.kindbtn:nth-child(1)');
await pa.fill('.ideaform textarea', idea);
await pa.click('.ideaform .btn.primary');
await pa.waitForFunction((t) => [...document.querySelectorAll('.idea .ptext')].some((p) => p.textContent === t), idea, { timeout: 10000 });
check(true, 'A posted an idea and sees it on the board');
check(await pa.evaluate(() => !window.__x && !document.querySelector('.idea .ptext b, .idea .ptext img')), 'the text shows as text: no tags, no code ran');

// B sees it (everybody can see it) and reports it.
const pb = await open(B);
await pb.evaluate(() => window.__pvp.nav.go('news'));
await pb.waitForFunction((t) => [...document.querySelectorAll('.idea .ptext')].some((p) => p.textContent === t), idea, { timeout: 10000 });
check(true, "B sees A's idea");
const reportBtn = await pb.evaluateHandle((t) => [...document.querySelectorAll('.idea')].find((p) => p.querySelector('.ptext').textContent === t).querySelector('.pacts .btn'), idea);
check((await reportBtn.evaluate((b) => b.textContent)).includes('Report'), "B gets Report on someone else's post, not Take down");
await reportBtn.click();
await pb.waitForFunction((t) => !![...document.querySelectorAll('.idea')].find((p) => p.querySelector('.ptext').textContent === t)?.querySelector('.reported'), idea);
check(true, 'B reported it');
await pb.screenshot({ path: `${OUT}ideas.png` });

// Limits: empty and too long are refused by the server.
check((await call(B.token, 'POST', '/api/feedback', { kind: 'idea', text: ' a ' })).ok === false, 'a post of one letter is refused');
check((await call(B.token, 'POST', '/api/feedback', { kind: 'idea', text: 'x'.repeat(501) })).ok === false, 'a post over 500 letters is refused');
check((await call(B.token, 'POST', '/api/feedback', { kind: 'spam', text: 'hello there' })).ok === false, 'an unknown kind is refused');
const list = await call(B.token, 'GET', '/api/feedback');
const mine = list.posts.find((p) => p.text === idea);
check(mine && !mine.mine, 'the list marks whose post it is');
check((await call(B.token, 'POST', '/api/feedback/delete', { id: mine.id })).ok === false, "B cannot take down A's post");

// A takes it down.
const takeDown = await pa.evaluateHandle((t) => [...document.querySelectorAll('.idea')].find((p) => p.querySelector('.ptext').textContent === t).querySelector('.pacts .btn'), idea);
check((await takeDown.evaluate((b) => b.textContent)).includes('Take down'), 'A gets Take down on their own post');
await takeDown.click();
await pa.click('.pop .btn.primary, .pop .btn.danger');
await pa.waitForFunction((t) => ![...document.querySelectorAll('.idea .ptext')].some((p) => p.textContent === t), idea, { timeout: 10000 });
check(!(await call(B.token, 'GET', '/api/feedback')).posts.some((p) => p.text === idea), 'after A takes it down nobody sees it');

check(pa.errors.length + pb.errors.length === 0, `no page errors (${[...pa.errors, ...pb.errors].slice(0, 3).join(' | ') || 'none'})`);
for (const u of [A, B]) await call(u.token, 'POST', '/api/account/delete', { password: 'screens-test-pass' });
await browser.close();
console.log(problems.length ? `PROBLEMS:\n  ${problems.join('\n  ')}` : 'ideas: all checks passed');
process.exit(problems.length ? 1 : 0);
