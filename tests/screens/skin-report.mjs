/**
 * Custom skins that should not be there (spec section 22: "allow report and hide, give the owner (me) a removal tool,
 * and let players turn off others' custom skins"). A uploads a bright pink skin and meets B in a real online duel:
 *  - B sees the pink skin, opens the menu, hides it: A's character shows normal clothes at once, only for B.
 *  - After A leaves, B's result screen shows it again, then reports it. The server takes one report per player.
 *  - Settings counts hidden skins and shows them again; "Others' custom skins" off hides them all.
 *  - A bot opponent and a ready-made skin have no such button. Only the owner may read reports or remove a skin; the
 *    owner's list itself is checked with made-up answers, because no account is the owner before stage 5.
 * Needs the dev API (8790) and client (5190). Run: node tests/screens/skin-report.mjs   Pictures: out/skinrep-*.png
 */
import { chromium } from './browser.mjs';
const API = 'http://127.0.0.1:8790', APP = 'http://127.0.0.1:5190', OUT = 'tests/screens/out';
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const fails = [];
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) fails.push(what); };
const call = async (token, method, path, body) => {
  const r = await fetch(API + path, { method, headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, ...(await r.json()) };
};
async function player(tag) {
  const username = `${tag}${Date.now().toString(36).slice(-6)}`;
  const j = await (await fetch(`${API}/api/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username, password: 'screens-test-pass' }) })).json();
  if (!j.ok) throw new Error(`register: ${j.error}`);
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript((t) => localStorage.setItem('pvp2.token', t), j.token);
  await page.goto(APP);
  await page.waitForFunction(() => window.__pvp && window.__pvp.nav.id !== '' && window.__pvp.lobby.connected, null, { timeout: 45000 });
  await page.evaluate(() => { window.__pvp.settings.patch({ setupDone: true, tutorialDone: true, tips: false, quality: 'low', renderScale: 0.5, lastKit: 'uhc', queueKits: ['uhc'], homeMode: 'quick' }); window.__pvp.nav.reset('home'); });
  return { username, token: j.token, page, errors };
}
const wait = (p, fn, arg, ms = 20000) => p.page.waitForFunction(fn, arg, { timeout: ms }).then(() => true, () => false);
/** The color on the chest of the opponent's character, as drawn (front of the body: x 20-27, y 20-31). */
const chest = (p) => p.page.evaluate(() => {
  const d = window.__game.model.mat.map.image.getContext('2d').getImageData(24, 25, 1, 1).data;
  return [d[0], d[1], d[2]].join();
});
const click = (p, sel, text) => p.page.locator(sel, text ? { hasText: text } : undefined).first().click({ timeout: 20000 });

const A = await player('ska'), B = await player('skb');

// A uploads a pink skin and wears it.
const id = await A.page.evaluate(async () => {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#ff2ad4';
  g.fillRect(0, 0, 64, 64);
  const r = await fetch('http://127.0.0.1:8790/api/skins', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${localStorage.getItem('pvp2.token')}` }, body: JSON.stringify({ png: c.toDataURL('image/png').split(',')[1], slim: true }) });
  const j = await r.json();
  const mod = await import(performance.getEntriesByType('resource').find((e) => /cosmetics\/look\.ts/.test(e.name)).name);
  window.__pvp.settings.set('skin', mod.encodeAppearance({ ...mod.appearanceOf('s3'), upload: j.id }));
  return j.id;
});
check(/^[0-9a-f]{16}$/.test(id ?? ''), 'A uploaded a pink skin and wears it');
// As Customize does when you leave it: save, then tell the lobby.
await A.page.evaluate(async () => { await window.__pvp.settings.flush(); window.__pvp.lobby.refresh(); });
await A.page.waitForTimeout(300);
await wait(A, () => window.__pvp.lobby.connected);

// Both queue and meet.
for (const p of [A, B]) await p.page.evaluate(() => document.querySelector('.bigplay').click());
const seen = await Promise.all([A, B].map((p) => wait(p, () => !!document.querySelector('.vote'), null, 40000)));
check(seen.every(Boolean), 'A and B meet');
for (const p of [A, B]) await p.page.evaluate(() => document.querySelectorAll('.votecard')[0].click());
await Promise.all([A, B].map((p) => wait(p, () => !!window.__game?.host?.matchId, null, 30000)));
const pink = '255,42,212';
check(await wait(B, (c) => { const d = window.__game?.model?.mat.map.image.getContext('2d').getImageData(24, 25, 1, 1).data; return d && [d[0], d[1], d[2]].join() === c; }, pink), 'B sees A in the pink skin');
if (fails.length) {
  console.log('A wears', await A.page.evaluate(() => window.__pvp.account.skin), '| on the server', (await call(A.token, 'GET', '/api/me')).settings?.skin);
  console.log('B got', await B.page.evaluate(() => JSON.stringify([window.__game.host.who.map((w) => w.skin), window.__game.model.code])), await chest(B));
  await browser.close();
  process.exit(1);
}

// B opens the menu and hides it.
await B.page.waitForSelector('.gover.on .resume', { timeout: 30000 });
await B.page.evaluate(() => { const g = window.__game; document.querySelector('.gover.on .resume').click(); g.input.locked = true; g.input.onLock('locked'); });
await wait(B, () => !document.querySelector('.gover.on'));
await B.page.evaluate(() => { const i = window.__game.input; i.locked = false; i.onLock('released'); });
if (!(await wait(B, () => !!document.querySelector('.gover.on .skinrep .btn'), null, 8000))) { await B.page.keyboard.press('Escape'); }
check(await wait(B, () => !!document.querySelector('.gover.on .skinrep .btn')), 'the menu in a match offers "Report or hide skin"');
await B.page.screenshot({ path: `${OUT}/skinrep-pause.png` });
await click(B, '.gover.on .skinrep .btn');
await B.page.waitForSelector('.pop');
await B.page.screenshot({ path: `${OUT}/skinrep-ask.png` });
await click(B, '.pop .acts .btn', 'Only hide it');
check(await wait(B, (c) => { const d = window.__game.model.mat.map.image.getContext('2d').getImageData(24, 25, 1, 1).data; return [d[0], d[1], d[2]].join() !== c; }, pink), 'hidden: A shows normal clothes at once');
check((await B.page.evaluate(() => window.__pvp.settings.s.hiddenSkins)).join() === id, 'the hidden skin is kept in B\'s settings');
check(!(await call(B.token, 'GET', '/api/owner/skins')).ok, 'a player cannot read the reports');
await B.page.locator('.gover.on .skinrep .btn', { hasText: 'Show it' }).click();
check(await wait(B, (c) => { const d = window.__game.model.mat.map.image.getContext('2d').getImageData(24, 25, 1, 1).data; return [d[0], d[1], d[2]].join() === c; }, pink), 'Show it brings the pink skin back');
await B.page.evaluate(() => window.__pvp.settings.set('showCustomSkins', false));
check((await wait(B, (c) => { const d = window.__game.model.mat.map.image.getContext('2d').getImageData(24, 25, 1, 1).data; return [d[0], d[1], d[2]].join() !== c; }, pink)), `"Others' custom skins" off hides it in the running match (${await chest(B)})`);
await B.page.evaluate(() => window.__pvp.settings.set('showCustomSkins', true));

// A leaves; B reports from the result screen.
await A.page.evaluate(() => window.__pvp.nav.reset('home'));
await A.page.evaluate(() => { const m = window.__game?.host; m?.leave?.(); });
check(await wait(B, () => window.__pvp.nav.id === 'result', null, 60000), 'the duel ends for B');
await B.page.waitForSelector('.skinrep .btn', { timeout: 10000 });
await B.page.waitForTimeout(600);
await B.page.screenshot({ path: `${OUT}/skinrep-result.png` });
await click(B, '.skinrep .btn');
await click(B, '.pop .acts .btn', 'Report and hide');
check(await wait(B, () => /hidden for you/.test(document.querySelector('.skinrep')?.textContent ?? '')), 'reported and hidden from the result screen');
check((await call(B.token, 'POST', '/api/skins/report', { id })).ok, 'a second report by the same player is taken quietly');
check((await call(B.token, 'POST', '/api/owner/skins/remove', { id })).status === 403, 'a player cannot remove a skin');

// Settings: how many are hidden, and showing them again.
await B.page.evaluate(() => window.__pvp.nav.go('settings', { tab: 'hud' }));
await B.page.waitForSelector('.skinrep.note .btn');
check((await B.page.textContent('.skinrep.note')).includes('You hid 1 skin.'), 'Settings says one skin is hidden');
await B.page.locator('.skinrep.note').scrollIntoViewIfNeeded();
await B.page.screenshot({ path: `${OUT}/skinrep-settings.png` });
await click(B, '.skinrep.note .btn');
check((await B.page.evaluate(() => window.__pvp.settings.s.hiddenSkins.length)) === 0 && (await B.page.isHidden('.skinrep.note')), 'Show again clears the list');

// The owner's list, with made-up answers.
let removed = null;
await B.page.route('**/api/owner/skins', (r) => r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: JSON.stringify({ ok: true, skins: [{ id, reports: 2, by: A.username, last: Date.now() - 300000 }] }) }));
await B.page.route('**/api/owner/skins/remove', (r) => { if (r.request().method() === 'POST') removed = r.request().postDataJSON().id; return r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, contentType: 'application/json', body: '{"ok":true}' }); });
await B.page.evaluate(() => window.__pvp.nav.go('settings', { tab: 'account' }));
await B.page.waitForTimeout(300);
check(!(await B.page.isVisible('.repskin')), 'a player has no "Reported skins"');
await B.page.evaluate(() => { window.__pvp.nav.reset('home'); window.__pvp.account.user.owner = true; window.__pvp.nav.go('settings', { tab: 'account' }); });
await B.page.waitForSelector('.repskin');
await B.page.locator('.repskin').scrollIntoViewIfNeeded();
await B.page.waitForTimeout(300);
await B.page.screenshot({ path: `${OUT}/skinrep-owner.png` });
await click(B, '.repskin .btn');
await click(B, '.pop .acts .btn', 'Remove');
check(await wait(B, () => !document.querySelector('.repskin')) && removed === id, 'the owner removes a reported skin');

// Nothing to report on a bot.
await B.page.evaluate(() => window.__pvp.nav.go('game', { mode: 'bot', level: 0, kit: 'sword' }));
await B.page.waitForSelector('.gover.on .resume', { timeout: 30000 });
check((await B.page.locator('.skinrep').count()) === 0, 'no report button against a bot');

check(!A.errors.length && !B.errors.length, `no page errors ${[...A.errors, ...B.errors].slice(0, 2).join(' | ')}`);
await browser.close();
console.log(fails.length ? `${fails.length} FAILED` : 'All fine.');
if (fails.length) process.exitCode = 1;
