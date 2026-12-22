/**
 * Pictures on the Ideas board (owner on the board 2026-12-17: "make it so we can add pictures on the ideas board").
 * Player A adds a big picture with the button, pastes one and removes one, and posts; B sees them and opens one big.
 * Then the server's rules: hidden photo data is removed, other files, a fourth picture and a flood are refused, three
 * reports hide the pictures, and taking the post down or deleting the account deletes them.
 * Pictures of the page: tests/screens/out/ideas-pics-*.png. Needs the dev API (8790) and client (5190).
 */
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { PLAIN, TAGGED } from '../../server/test/jpegs.ts';
const API = 'http://127.0.0.1:8790', APP = 'http://127.0.0.1:5190';
const OUT = 'tests/screens/out/';
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
let n = 0;
const reg = async () => (await fetch(`${API}/api/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: `pc${n++}${Date.now().toString(36).slice(-7)}`, password: 'screens-test-pass' }) })).json();
const call = (u, method, path, body) => fetch(API + path, { method, headers: { 'content-type': 'application/json', authorization: `Bearer ${u.token}` }, body: body ? JSON.stringify(body) : undefined }).then((r) => r.json());
const pic = (id) => fetch(`${API}/api/feedback/pic/${id}.jpg`);
const [A, B, C, D, E] = [await reg(), await reg(), await reg(), await reg(), await reg()];
const problems = [];
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) problems.push(what); };
const open = async (user) => {
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(String(e)));
  await page.addInitScript((t) => localStorage.setItem('pvp2.token', t), user.token);
  await page.goto(APP);
  await page.waitForFunction(() => window.__pvp && window.__pvp.nav.id !== '');
  await page.evaluate(() => { window.__pvp.settings.patch({ setupDone: true }); window.__pvp.nav.go('news'); });
  await page.waitForSelector('.ideaform textarea');
  return page;
};
/** A real map picture stands in for a screenshot; a big see-through drawing for a photo. */
const makePng = (page, w, h) => page.evaluate(([a, b]) => {
  const c = document.createElement('canvas');
  c.width = a; c.height = b;
  const g = c.getContext('2d');
  for (let i = 0; i < 900; i++) { g.fillStyle = `hsl(${i * 37 % 360} 70% ${30 + (i % 5) * 10}%)`; g.fillRect((i * 911) % a, (i * 577) % b, a / 12, b / 14); }
  return c.toDataURL('image/png').split(',')[1];
}, [w, h]);

const pa = await open(A);
const text = `Make a map like this ${Date.now()}`;
await pa.fill('.ideaform textarea', text);
const [chooser] = await Promise.all([pa.waitForEvent('filechooser'), pa.click('.ideaform .btn:has-text("Add a picture")')]);
await chooser.setFiles([{ name: 'big.png', mimeType: 'image/png', buffer: Buffer.from(await makePng(pa, 3200, 1800), 'base64') }, { name: 'colosseum.jpg', mimeType: 'image/jpeg', buffer: readFileSync('client/public/assets/map-colosseum.jpg') }]);
await pa.waitForFunction(() => document.querySelectorAll('.ideaform .picth').length === 2, null, { timeout: 20000 });
check(true, 'two pictures picked from files show under the text');
// paste, as after a screenshot
await pa.evaluate(async () => {
  const b = await (await fetch('/assets/map-sky_dojo.jpg')).blob();
  const dt = new DataTransfer();
  dt.items.add(new File([b], 'shot.png', { type: 'image/jpeg' }));
  document.querySelector('.ideaform textarea').dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
});
await pa.waitForFunction(() => document.querySelectorAll('.ideaform .picth').length === 3, null, { timeout: 10000 });
check(await pa.$eval('.ideaform .btn:has-text("Add a picture")', (b) => b.disabled), 'a pasted screenshot is the third, and three is the limit');
await pa.screenshot({ path: `${OUT}ideas-pics-form.png` });
await pa.click('.ideaform .picth:nth-child(3) .picx');
check(await pa.$$eval('.ideaform .picth', (e) => e.length) === 2, 'the red x removes one');
await pa.click('.ideaform .btn.primary');
const has = (t) => [...document.querySelectorAll('.idea')].some((p) => p.querySelector('.ptext').textContent === t && p.querySelectorAll('.picth img').length === 2);
await pa.waitForFunction(has, text, { timeout: 15000 });
check(await pa.$$eval('.ideaform .picth', (e) => e.length) === 0, 'A posted it, and the form is empty again');
await pa.close();

const pb = await open(B);
await pb.waitForFunction(has, text, { timeout: 10000 });
const sizes = async () => pb.evaluate((t) => [...[...document.querySelectorAll('.idea')].find((p) => p.querySelector('.ptext').textContent === t).querySelectorAll('.picth img')].map((i) => [i.naturalWidth, i.naturalHeight]), text);
await pb.waitForFunction((t) => [...[...document.querySelectorAll('.idea')].find((p) => p.querySelector('.ptext').textContent === t).querySelectorAll('.picth img')].every((i) => i.complete && i.naturalWidth), text, { timeout: 10000 });
check((await sizes())[0].join() === '1280,720', `B sees both; the 3200 wide one arrived as ${(await sizes())[0].join(' by ')}`);
await pb.screenshot({ path: `${OUT}ideas-pics-board.png` });
await (await pb.evaluateHandle((t) => [...document.querySelectorAll('.idea')].find((p) => p.querySelector('.ptext').textContent === t).querySelectorAll('.picth')[1], text)).click();
await pb.waitForSelector('.pop .picview img');
await pb.waitForFunction(() => getComputedStyle(document.querySelector('.pop')).opacity === '1' && document.querySelector('.pop .picview img').complete);
const fits = await pb.evaluate(() => { const r = document.querySelector('.pop').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight + 1 && r.width > 500; });
check(fits, 'a click shows one big, and it fits the window');
await pb.screenshot({ path: `${OUT}ideas-pics-big.png` });
await pb.click('.pop .btn:has-text("Next picture")');
check(await pb.$eval('.pop .picview img', (i) => !!i.src), 'Next picture keeps the window open');
await pb.keyboard.press('Escape');

// ---- the server's rules
const posts = async (u) => (await call(u, 'GET', '/api/feedback')).posts;
let post = (await posts(B)).find((p) => p.text === text);
const kb = await Promise.all(post.pics.map(async (p) => (await (await pic(p.id)).arrayBuffer()).byteLength / 1000));
check(kb.every((k) => k < 230), `the stored pictures are small (${kb.map((k) => Math.round(k)).join(' and ')} kB)`);
const r1 = await call(C, 'POST', '/api/feedback', { kind: 'idea', text: 'camera data', pics: [TAGGED] });
const mine = (await posts(C)).find((p) => p.id === r1.id);
const stored = Buffer.from(await (await pic(mine.pics[0].id)).arrayBuffer());
check(Buffer.from(TAGGED, 'base64').includes('SECRET') && !stored.includes('SECRET'), 'hidden photo data sent past the page is removed by the server');
const head = await pic(mine.pics[0].id);
check(head.headers.get('content-type') === 'image/jpeg' && head.headers.get('x-content-type-options') === 'nosniff', 'pictures are served as pictures only');
for (const [what, pics] of [['four pictures', [PLAIN, PLAIN, PLAIN, PLAIN]], ['a web page dressed up as a picture', [Buffer.from('<html><script>alert(1)</script></html>'.repeat(9)).toString('base64')]], ['something that is no picture at all', [{ a: 1 }]], ['a picture that is too big', ['A'.repeat(400000)]]]) {
  const r = await call(C, 'POST', '/api/feedback', { kind: 'idea', text: 'should not get in', pics });
  check(r.ok === false, `${what}: refused (${r.error})`);
}
let last;
for (let i = 0; i < 4; i++) last = await call(D, 'POST', '/api/feedback', { kind: 'idea', text: `flood ${i}`, pics: [PLAIN, PLAIN, PLAIN] });
check(last.ok === true, 'twelve pictures in a day are fine');
last = await call(D, 'POST', '/api/feedback', { kind: 'idea', text: 'flood 5', pics: [PLAIN] });
check(last.ok === false && /12 pictures a day/.test(last.error), `the thirteenth is refused (${last.error})`);

// ---- reports hide the pictures, not the words
await call(B, 'POST', '/api/feedback/report', { id: post.id });
await call(B, 'POST', '/api/feedback/report', { id: post.id });
await call(C, 'POST', '/api/feedback/report', { id: post.id });
check((await posts(E)).find((p) => p.id === post.id).pics.length === 2, 'reports by two players (one of them twice) change nothing yet');
await call(D, 'POST', '/api/feedback/report', { id: post.id });
post = (await posts(E)).find((p) => p.id === post.id);
check(post.picsHidden === true && post.pics.length === 0 && post.text === text, 'the third player hides the pictures; the words stay');
check((await call(E, 'POST', '/api/feedback/pics-ok', { id: post.id })).ok === false, 'only the owner can show them again');
await pb.evaluate(() => { window.__pvp.nav.reset('home'); window.__pvp.nav.go('news'); });
await pb.waitForFunction((t) => [...document.querySelectorAll('.idea')].some((p) => p.querySelector('.ptext').textContent === t && /hidden until the owner/.test(p.textContent)), text, { timeout: 10000 });
check(true, 'the page says why they are hidden');

// ---- gone means gone
const gone = mine.pics[0].id;
await call(C, 'POST', '/api/feedback/delete', { id: mine.id });
check((await pic(gone)).status === 404, 'taking a post down deletes its picture');
const dPic = (await posts(D)).find((p) => p.mine).pics[0].id;
for (const u of [A, B, C, D, E]) await call(u, 'POST', '/api/account/delete', { password: 'screens-test-pass' });
check((await pic(dPic)).status === 404, 'deleting an account deletes its pictures');
check(!pb.errors.length && !pa.errors.length, `no page errors (${[...pa.errors, ...pb.errors].slice(0, 3).join(' | ') || 'none'})`);
await browser.close();
console.log(problems.length ? `PROBLEMS:\n  ${problems.join('\n  ')}` : 'ideas-pics: all checks passed');
process.exit(problems.length ? 1 : 0);
