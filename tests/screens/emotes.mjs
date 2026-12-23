/**
 * Emotes in a duel (stage 4; spec section 10 "B emote wheel", section 21 emotes).
 *
 *  1. Bot duel: holding B opens the wheel with the four chosen emotes; the mouse points instead of turning the view;
 *     letting go plays the emote pointed at ("<nick> claps"); B then 1 plays the first one without changing the
 *     hotbar slot; a second emote within 2 s is ignored; the pause menu lists the key.
 *  2. Online, two real accounts: A's emote reaches B (HUD line, and B's view of A playing it); the server passes on
 *     only one emote per 2 s and refuses one that is still locked (Dance); both leave and the accounts are deleted.
 *
 * Needs the dev API (8790) and dev client (5190). Run: node tests/screens/emotes.mjs
 * Screenshots: tests/screens/out/emote-*.png
 */
import { chromium } from './browser.mjs';
const API = 'http://127.0.0.1:8790', APP = 'http://127.0.0.1:5190';
const OUT = 'tests/screens/out';
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const fails = [];
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${what}`); if (!ok) fails.push(what); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function player(tag) {
  const username = `${tag}${Date.now().toString(36).slice(-6)}`;
  const res = await fetch(`${API}/api/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username, password: 'emote-test-pass' }) });
  const j = await res.json();
  if (!j.ok) throw new Error(`register ${username}: ${JSON.stringify(j)}`);
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource.*(401|404)/.test(m.text())) errors.push(m.text()); });
  await page.addInitScript((t) => localStorage.setItem('pvp2.token', t), j.token);
  await page.goto(APP);
  await page.waitForFunction(() => window.__pvp && window.__pvp.nav.id !== '' && window.__pvp.lobby.connected, null, { timeout: 15000 });
  await page.evaluate(() => { window.__pvp.settings.patch({ setupDone: true, quality: 'low', renderScale: 0.5 }); window.__pvp.nav.reset('home'); });
  return { username, token: j.token, page, errors };
}
async function waitFor(p, fn, arg, ms = 15000) {
  try { await p.page.waitForFunction(fn, arg, { timeout: ms }); return true; } catch { return false; }
}
async function startPlaying(p) {
  await p.page.waitForSelector('.gover.on .resume', { timeout: 15000 });
  await p.page.click('.gover.on .resume');
  await sleep(300);
  await p.page.evaluate(() => { const g = window.__game; if (!g.input.locked) { g.input.locked = true; g.input.onLock('locked'); } });
}
const line = (p) => p.page.evaluate(() => { const e = document.querySelector('.botsay.emo.on'); return e ? e.textContent : null; });
const mouse = (p, x, y) => p.page.evaluate(([x, y]) => document.dispatchEvent(new MouseEvent('mousemove', { movementX: x, movementY: y, bubbles: true })), [x, y]);
const aim = (p) => p.page.evaluate(() => {
  const g = window.__game, h = g.host, me = h.self(), o = h.pose(1 - h.me);
  const dx = o.x - me.x, dz = o.z - me.z, dy = o.y + 1.2 - (me.y + 1.62), dist = Math.hypot(dx, dz);
  g.input.yaw = (-Math.atan2(dx, dz) * 180) / Math.PI;
  g.input.pitch = (-Math.atan2(dy, Math.max(0.1, dist)) * 180) / Math.PI;
  return dist;
});

// ------------------------------------------------------------------ 1. the wheel in a bot duel
const S = await player('ems');
await S.page.evaluate(() => {
  window.__pvp.settings.patch({ setupDone: true, emotes: ['wave', 'clap', 'nod', 'cheer'] });
  window.__pvp.nav.go('game', { mode: 'bot', bot: 'jinx', kit: 'sword', map: 'cloudstep' });
});
await sleep(1500);
const keyRow = await S.page.evaluate(() => [...document.querySelectorAll('.ckeys .ck')].map((e) => e.textContent).find((t) => t.startsWith('Emote wheel')) ?? null);
check(keyRow === 'Emote wheelB', `the duel's controls list the emote key (${keyRow})`);
await startPlaying(S);
const nick = await S.page.evaluate(() => window.__game.host.who[window.__game.host.me].nick);
await S.page.keyboard.down('KeyB');
await sleep(150);
const opened = await S.page.evaluate(() => ({ on: !!document.querySelector('.ewheel.on'), names: [...document.querySelectorAll('.ewheel .eo')].map((e) => e.textContent) }));
check(opened.on && opened.names.join() === '1Wave,2Clap,3Nod,4Cheer', `holding B opens the wheel with the chosen emotes (${opened.names.join(' ')})`);
const yaw0 = await S.page.evaluate(() => window.__game.input.yaw);
for (let i = 0; i < 4; i++) await mouse(S, 30, 2);
await S.page.waitForSelector('.ewheel .eo.on', { timeout: 8000 }).catch(() => {});
const lit = await S.page.evaluate(() => ({ lit: document.querySelector('.ewheel .eo.on')?.textContent ?? '', yaw: window.__game.input.yaw }));
check(lit.lit === '2Clap', `moving the mouse right points at Clap (${lit.lit || 'nothing'})`);
check(lit.yaw === yaw0, 'the view does not turn while the wheel is open');
await S.page.screenshot({ path: `${OUT}/emote-wheel.png` });
await S.page.keyboard.up('KeyB');
await sleep(150);
const l1 = await line(S);
check(l1 === `${nick}claps`, `letting go plays Clap ("${l1}")`);
check(!(await S.page.evaluate(() => !!document.querySelector('.ewheel.on'))), 'the wheel closes on letting go');
// Within 2 s: ignored. Every line shown from here on is written down, so a slow computer cannot miss one.
await S.page.evaluate(() => { window.__lines = []; new MutationObserver(() => window.__lines.push(document.querySelector('.botsay.emo').textContent)).observe(document.querySelector('.botsay.emo'), { childList: true }); });
await S.page.keyboard.down('KeyB');
await S.page.keyboard.press('Digit3');
await S.page.keyboard.up('KeyB');
await S.page.screenshot({ path: `${OUT}/emote-line.png` });
await sleep(150);
check(!(await S.page.evaluate(() => window.__lines.some((l) => /nods$/.test(l)))), 'a second emote within 2 s is ignored');
await sleep(2100);
const slot0 = await S.page.evaluate(() => window.__game.host.self().slot);
await S.page.keyboard.down('KeyB');
await sleep(60);
await S.page.keyboard.press('Digit1');
await sleep(60);
const closedOnPick = await S.page.evaluate(() => !document.querySelector('.ewheel.on'));
await S.page.keyboard.up('KeyB');
await sleep(150);
const l2 = await line(S);
const slot1 = await S.page.evaluate(() => window.__game.host.self().slot);
check(l2 === `${nick}waves` && closedOnPick, `B then 1 plays Wave and closes the wheel ("${l2}")`);
check(slot0 === slot1, `the number key does not change the hotbar slot while the wheel is open (${slot0} -> ${slot1})`);
// Nothing is pointed at: letting go plays nothing.
await sleep(2100);
await S.page.keyboard.down('KeyB');
await sleep(100);
await S.page.keyboard.up('KeyB');
await sleep(3200);
check((await line(S)) === null, 'opening and closing the wheel without pointing plays nothing');
check(S.errors.length === 0, `no page errors in the bot duel${S.errors.length ? `: ${S.errors.slice(0, 3).join(' | ')}` : ''}`);
// The software-rendered duel slows other pages down: close it before the online part.
await S.page.context().close();

// ------------------------------------------------------------------ 2. online: passed on, rate-limited, locked refused
const A = await player('ema');
const B = await player('emb');
for (const p of [A, B]) await p.page.evaluate(() => { const s = window.__pvp.settings; s.set('lastKit', 'sword'); s.set('queueKits', ['sword']); s.set('emotes', ['wave', 'clap', 'nod', 'cheer']); window.__pvp.nav.go('play', { mode: 'quick' }); });
await A.page.evaluate(() => document.querySelector('.bigplay').click());
await sleep(500);
await B.page.evaluate(() => document.querySelector('.bigplay').click());
for (const p of [A, B]) {
  if (await waitFor(p, () => !!document.querySelector('.vote'), null, 20000)) await p.page.locator('.vote .btn', { hasText: 'Any map' }).click();
}
const matched = await waitFor(A, () => !!window.__game?.host?.matchId, null, 20000) && await waitFor(B, () => !!window.__game?.host?.matchId, null, 20000);
check(matched, 'A and B are in an online match');
if (matched) {
  await Promise.all([startPlaying(A), startPlaying(B)]);
  // Count what reaches B (the game's own handler still runs).
  await B.page.evaluate(() => {
    const h = window.__game.host, orig = h.onEmote;
    window.__got = [];
    h.onEmote = (p, id) => { window.__got.push(id); orig(p, id); };
  });
  const aNick = await A.page.evaluate(() => window.__game.host.who[window.__game.host.me].nick);
  // Every line each of them is shown is written down: on a slow computer one is gone again before the test looks.
  for (const p of [A, B]) await p.page.evaluate(() => { const el = document.querySelector('.botsay.emo'); window.__lines = []; new MutationObserver(() => window.__lines.push(el.textContent)).observe(el, { childList: true }); });
  await sleep(800);
  await aim(B);
  // Right behind the Cheer, past the client's own 2 s check, a second emote goes to the server: it must be dropped.
  await A.page.evaluate(() => {
    const h = window.__game.host, send = h.emote.bind(h);
    h.emote = (id) => { h.emote = send; send(id); send('wave'); };
  });
  await A.page.keyboard.down('KeyB');
  await sleep(60);
  await A.page.keyboard.press('Digit4');
  await A.page.keyboard.up('KeyB');
  const reached = await waitFor(B, () => window.__got.length > 0, null, 5000);
  const shown = (p) => p.page.waitForFunction(() => window.__lines.find((l) => l.endsWith('cheers')), null, { timeout: 5000 }).then((h) => h.jsonValue(), () => null);
  const [aLine, bLine] = await Promise.all([shown(A), shown(B)]);
  await aim(B);
  await sleep(500);
  await B.page.screenshot({ path: `${OUT}/emote-online-B.png` });
  check(reached && (await B.page.evaluate(() => window.__got.join())) === 'cheer', 'A\'s Cheer reaches B');
  check(bLine === `${aNick}cheers`, `B sees "${bLine}"`);
  check(aLine === `${aNick}cheers`, 'A sees their own line too');
  await sleep(300);
  const got1 = await B.page.evaluate(() => window.__got.join());
  check(got1 === 'cheer', `the server drops a second emote sent at once (B got ${got1})`);
  // A locked emote (Dance is a quest reward) is refused even after the gap.
  await sleep(1500);
  await A.page.evaluate(() => window.__game.host.emote('dance'));
  await sleep(800);
  const got2 = await B.page.evaluate(() => window.__got.join());
  check(got2 === 'cheer', `the server refuses a locked emote, Dance (B got ${got2})`);
  // An unknown id is refused too.
  await sleep(2100);
  await A.page.evaluate(() => window.__game.host.emote('nope'));
  await sleep(800);
  const got3 = await B.page.evaluate(() => window.__got.join());
  check(got3 === 'cheer', `the server refuses an unknown emote (B got ${got3})`);
  // And an unlocked one after the gap goes through.
  await sleep(2100);
  await A.page.evaluate(() => window.__game.host.emote('nod'));
  check(await waitFor(B, () => window.__got.join() === 'cheer,nod', null, 3000), 'an unlocked emote after the gap goes through');
  // A close look: B walks up to A during the fight, A waves, B's view shows A's model waving.
  await waitFor(B, () => window.__game.host.duel.phase === 'fight', null, 15000);
  for (let i = 0; i < 120; i++) {
    const d = await aim(B);
    if (d < 3.4) break;
    await B.page.keyboard.down('KeyW');
    await sleep(50);
  }
  await B.page.keyboard.up('KeyW');
  await sleep(2100);
  await A.page.evaluate(() => window.__game.host.emote('wave'));
  await waitFor(B, () => window.__got.at(-1) === 'wave', null, 3000);
  for (const ms of [500, 1300]) {
    await sleep(ms === 500 ? 500 : 800);
    await aim(B);
    await B.page.screenshot({ path: `${OUT}/emote-online-close-${ms}.png` });
  }
  // Leave: A from the pause menu.
  await A.page.keyboard.press('Escape');
  const leave = A.page.locator('.gover.on .btn', { hasText: /^Leave/ }).first();
  await leave.waitFor({ timeout: 5000 });
  await leave.click();
  const yes = A.page.locator('.pop .acts .btn', { hasText: /^Leave/ });
  await yes.waitFor({ timeout: 5000 });
  await yes.click();
  await sleep(2500);
}
for (const p of [A, B]) check(p.errors.length === 0, `no page errors for ${p === A ? 'A' : 'B'}${p.errors.length ? `: ${p.errors.slice(0, 3).join(' | ')}` : ''}`);
for (const p of [S, A, B]) {
  const r = await fetch(`${API}/api/account/delete`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${p.token}` }, body: JSON.stringify({ password: 'emote-test-pass' }) });
  if (!r.ok) console.log(`could not delete the test account ${p.username}`);
}
console.log(fails.length ? `FAILED ${fails.length}:\n  ${fails.join('\n  ')}` : 'emotes: all checks passed');
await browser.close();
process.exit(fails.length ? 1 : 0);
