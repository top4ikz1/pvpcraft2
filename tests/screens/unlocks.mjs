/**
 * Earning items (development build, stage 4): the result screen shows new items and moved goals under its buttons
 * without moving them, "Wear" puts an item on, the same item is never announced twice, Home shows what no result
 * screen could, a finished lesson says what it earned, and a second player on the same computer starts clean.
 * Duels are sent straight to the local server (duel.mjs plays a real one). Needs the dev API (8790) and client (5190).
 */
import { chromium } from './browser.mjs';
const API = 'http://127.0.0.1:8790', APP = 'http://127.0.0.1:5190', OUT = 'tests/screens/out';
const problems = [], errors = [];
const check = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`); if (!ok) problems.push(text); };
const post = async (path, body, token) => (await fetch(`${API}${path}`, { method: 'POST', headers: { 'content-type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body) })).json();
const name = () => `un${Date.now().toString(36).slice(-7)}${Math.floor(Math.random() * 90 + 10)}`;
const user = await post('/api/register', { username: name(), password: 'screens-test-pass' });
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => m.type() === 'error' && !/Failed to load resource.*(401|404)/.test(m.text()) && errors.push(m.text()));
await page.addInitScript((t) => { if (!sessionStorage.getItem('once')) { sessionStorage.setItem('once', '1'); localStorage.setItem('pvp2.token', t); } }, user.token);
await page.goto(APP);
await page.waitForFunction(() => window.__pvp && window.__pvp.nav.id !== '');
await page.evaluate(() => { window.__pvp.settings.patch({ setupDone: true, quality: 'low' }); window.__pvp.nav.reset('home'); });

const mine = (n) => ({ swings: 40, hits: 26, damageDealt: 71.5, damageTaken: 0, crits: 60, sprintHits: 9, longestCombo: 5, roundsWon: 3, blocked: 0, broken: 0, smashes: 0, arrows: 0, blasts: 0, ...n });
let k = 0;
const duel = (o = {}) => post('/api/bot-result', { id: `t${Date.now().toString(36)}${k++}`, level: 3, botName: 'Expert bot', kit: 'sword', map: 'cloudstep', won: true, score: [3, 0], stats: mine(), durationS: 90, ...o }, user.token);
/** Open the result screen the way a finished duel does, with the record from when it started. */
const result = () => page.evaluate((me) => {
  const p = window.__pvp, before = { ...p.account.progress };
  p.nav.reset('home');
  p.nav.go('result', { data: {
    kind: 'bot', me: 0, winner: 0, score: [3, 0], level: 3, kit: 'sword', map: 'cloudstep', before,
    who: [{ nick: p.account.user.nick, username: 'x', skin: p.account.skin, bot: false, connected: true }, { nick: 'Expert bot', username: 'bot', skin: 's5', bot: true, connected: true }],
    stats: [me, me], rounds: [{ winner: 0, secs: 41, hpLeft: 7 }, { winner: 0, secs: 48, hpLeft: 4 }, { winner: 0, secs: 41, hpLeft: 9 }], durationS: 130, forfeit: false,
  } });
}, mine());
const box = (sel) => page.$eval(sel, (e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(Math.round).join(','); });

// ---- the first duel: a flawless win against an Expert bot
await result();
await page.waitForTimeout(700);
const before = await box('.btn.rem');
const text0 = await page.$eval('.stat .v', (e) => e.textContent);
check(text0 === '71.5', `the counters end on the real number (${text0})`);
await duel();
await page.waitForSelector('.unlc', { timeout: 8000 });
const items = await page.$$eval('.unlc:not(.more)', (els) => els.map((e) => e.dataset.item));
await page.screenshot({ path: `${OUT}/unlock-turning.png` });
check(items.length >= 3, `new items on the result screen: ${items.join(', ')}`);
await page.waitForTimeout(500);
check((await box('.btn.rem')) === before, 'the Rematch button did not move when they arrived');
await page.waitForTimeout(1200);
const goals = await page.$$eval('.unlg', (els) => els.map((e) => ({ how: e.querySelector('.gt span').textContent, at: e.querySelector('.num').textContent, w: e.querySelector('.gp i').style.width })));
check(goals.length > 0 && goals.every((g) => parseFloat(g.w) > 0), `goals that moved: ${goals.map((g) => `${g.how} ${g.at}`).join(' | ')}`);
await page.screenshot({ path: `${OUT}/unlock-result.png` });
for (const [w, h2] of [[1280, 720], [911, 512]]) {
  await page.setViewportSize({ width: w, height: h2 });
  await page.waitForTimeout(250);
  check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${w}x${h2}: nothing sticks out at the side`);
  await page.locator('.rewards').scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${OUT}/unlock-result-${w}.png` });
}
await page.setViewportSize({ width: 1366, height: 768 });
await page.waitForTimeout(200);

// ---- Wear puts it on at once
const wear = page.locator('.unlc:not(.more) .btn:has-text("Wear")').first();
const what = await wear.evaluate((b) => b.closest('.unlc').dataset.item);
const had = await page.evaluate(() => JSON.stringify([window.__pvp.settings.s.skin, window.__pvp.settings.s.gear, window.__pvp.settings.s.badges, window.__pvp.settings.s.emotes, window.__pvp.settings.s.hitSound]));
await wear.click();
await page.waitForTimeout(200);
const now = await page.evaluate(() => JSON.stringify([window.__pvp.settings.s.skin, window.__pvp.settings.s.gear, window.__pvp.settings.s.badges, window.__pvp.settings.s.emotes, window.__pvp.settings.s.hitSound]));
check(had !== now && now.includes(what.split(':')[1]), `Wear put on ${what}`);
check((await page.$eval(`.unlc[data-item="${what}"] .btn`, (b) => b.textContent + b.disabled)) === 'Ontrue', 'its button says On');

// ---- never twice
await result();
await page.waitForTimeout(1500);
check((await page.locator('.unlc').count()) === 0, 'the next result does not announce them again');

// ---- earned with no result screen open: Home says so once
await page.evaluate(() => window.__pvp.nav.go('settings'));
for (let i = 0; i < 6; i++) await duel();
await page.evaluate(async () => { await window.__pvp.settings.flush(); await window.__pvp.account.refresh(); window.__pvp.nav.reset('home'); });
await page.waitForSelector('.pop .unlc', { timeout: 6000 });
await page.waitForTimeout(1500);
await page.screenshot({ path: `${OUT}/unlock-home.png` });
check(await page.$eval('.pop', (e) => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth; }), 'the popup fits on the screen');
check(/new item/.test(await page.$eval('.pop h2', (e) => e.textContent)), await page.$eval('.pop h2', (e) => e.textContent));
await page.keyboard.press('Escape');
await page.waitForTimeout(200);
check((await page.locator('.pop').count()) === 0, 'Esc closes it');
await page.evaluate(() => { window.__pvp.nav.go('profile'); window.__pvp.nav.reset('home'); });
await page.waitForTimeout(1600);
check((await page.locator('.pop').count()) === 0, 'Home does not show it twice');

// ---- the numbers: Reduce motion shows them at once
await page.evaluate(() => { window.__pvp.settings.set('reducedMotion', true); window.__pvp.nav.go('profile'); });
const at0 = await page.$$eval('.kv .num', (els) => els.map((e) => e.textContent));
await page.waitForTimeout(900);
check(JSON.stringify(at0) === JSON.stringify(await page.$$eval('.kv .num', (els) => els.map((e) => e.textContent))), 'with Reduce motion the numbers stand still');
await page.evaluate(() => window.__pvp.settings.set('reducedMotion', false));

// ---- a second player on this computer starts with their own record, not this one's
await page.evaluate(() => window.__pvp.settings.patch({ sens: 1.7, lessons: { tutorial: 100, 'sword-wtap': 9 }, botRecord: { jinx: [3, 0] } }));
const second = await post('/api/register', { username: name(), password: 'screens-test-pass' });
const left = await page.evaluate(async ([token, username]) => {
  const p = window.__pvp;
  await p.account.logout();
  await p.account.loggedIn(token, { id: 0, username, nick: username, created: Date.now(), owner: false, hasQuestions: false, skin: 's1', stats: { played: 0 } });
  const s = p.settings.s;
  return { lessons: Object.keys(s.lessons).length, bots: Object.keys(s.botRecord).length, badges: s.badges.length, skin: s.skin, seen: s.unlockSeen, sens: s.sens, earned: p.account.earned.size };
}, [second.token, second.user.username]);
check(!left.lessons && !left.bots && !left.badges && !left.skin && left.seen === null && left.earned === 0 && left.sens === 1.7, `a second player here starts clean and keeps the computer's controls (${JSON.stringify(left)})`);

console.log(errors.length ? `page errors:\n  ${errors.join('\n  ')}` : 'no page errors');
console.log(problems.length ? `PROBLEMS:\n  ${problems.join('\n  ')}` : 'unlocks: all checks passed');
await browser.close();
process.exit(problems.length || errors.length ? 1 : 0);
