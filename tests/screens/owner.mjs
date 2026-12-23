/**
 * The owner panel, used for real on one page while another player's page shows what happens to them (stage 5; spec
 * sections 28, 40 to 42, 45).
 *  guest:   an ordinary player has no button and no panel, and an edited page asking the server gets nothing.
 *  players: search, mute, kick, ban and back, items given and taken, one-time password.
 *  reports: a reported message with its text, delete it for everybody, finish the report.
 *  board:   an announcement and an event reach the other page and can be taken down.
 *  live:    a private duel between two others in the list, watching it, the numbers and the action log.
 *
 * Needs the dev API (8790) and dev client (5190). Run: node --experimental-transform-types tests/screens/owner.mjs [part]
 * Screenshots: tests/screens/out/own-*.png
 */
import { mkdirSync } from 'node:fs';
import { chromium } from './browser.mjs';
import { CHROME, PASSWORD, Person, call, go, openPage, sleep, theOwner } from './crowd.mjs';

const OUT = 'tests/screens/out', only = process.argv.slice(2), part = (n) => !only.length || only.includes(n);
mkdirSync(OUT, { recursive: true });
let bad = 0;
const check = (ok, what) => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); };

const [boss, nova, ash] = [await theOwner('Kestrel'), ...(await Promise.all([Person.make('Nova', { skin: 's3' }), Person.make('Ashfall', { skin: 's6' })]))];
await ash.connect();
const b = await chromium.launch({ executablePath: CHROME, headless: true });
const [O, N] = await Promise.all([openPage(b, boss), openPage(b, nova)]);
const wait = (p, f, a = null, ms = 6000) => p.waitForFunction(f, a, { timeout: ms }).then(() => true, () => false);
const has = (p, sel, text = '', ms = 6000) => wait(p, ([s, t]) => [...document.querySelectorAll(s)].some((e) => e.textContent.includes(t)), [sel, text], ms);
const gone = (p, sel, text = '', ms = 6000) => wait(p, ([s, t]) => ![...document.querySelectorAll(s)].some((e) => e.textContent.includes(t)), [sel, text], ms);
const shot = (p, n) => p.screenshot({ path: `${OUT}/own-${n}.png` });
const tab = async (t) => { await go(O, 'owner', { tab: t }); await O.waitForSelector(`.otabs [data-tab="${t}"].on`); await sleep(200); };
const noCards = (p) => p.evaluate(() => { for (const x of document.querySelectorAll('.ncard .nx')) x.click(); });
/** Search a player and open them on the right. */
const pick = async (u) => { await tab('players'); await O.fill('.omain .ph .field', u.username); await O.click(`.orow[data-user="${u.username}"]`); await O.waitForSelector('.pcacts .btn'); await sleep(150); };
const again = async (p) => { await p.reload(); await wait(p, () => window.__pvp && !document.getElementById('boot'), null, 20000); };

const parts = {
  async guest() {
    check(await N.evaluate(() => document.querySelectorAll('.ownerbtn:not([hidden])').length) === 0 && await O.evaluate(() => document.querySelectorAll('.ownerbtn:not([hidden])').length) === 1, 'only the owner has the crown button');
    await go(N, 'owner');
    check(await has(N, '.onone', 'Only for the owner') && await N.evaluate(() => !document.querySelector('.otabs')), 'the panel is not drawn for anybody else');
    await N.evaluate(() => { window.__pvp.account.user.owner = true; window.__pvp.nav.reset('home'); window.__pvp.nav.go('owner', { tab: 'players' }); });
    check(await has(N, '.omain .errbox, .omain .err, .omain', 'owner') && await N.evaluate(() => !document.querySelector('.omain .orow')), 'an edited page draws an empty panel: the server gives it nothing');
    await shot(N, 'guest');
    const tries = { players: {}, player: { username: ash.username }, ban: { username: ash.username, hours: 1, reason: 'x' }, unban: { username: ash.username }, kick: { username: ash.username }, mute: { username: ash.username, hours: 1 }, unmute: { username: ash.username }, password: { username: ash.username }, give: { username: nova.username, item: 'cape:gold' }, take: { username: ash.username, item: 'cape:gold' }, announce: { text: 'x', hours: 1 }, 'announce-remove': { id: 1 }, event: { title: 'x' }, 'event-remove': { id: 1 }, reports: {}, 'report-done': { id: 1, result: 'x' }, 'message-remove': { id: 1 }, board: {}, numbers: {}, server: {}, log: {}, claim: { code: 'not the code' } };
    const got = await Promise.all(Object.entries(tries).map(([a, x]) => call('POST', `/api/owner/${a}`, nova.token, x).then(() => `${a} WENT THROUGH`, (e) => (/: 40[0-9]/.test(e.message) || / 429 /.test(e.message) ? '' : e.message))));
    check(got.every((x) => !x), `all ${got.length} owner actions are refused by the server ${got.filter(Boolean).join(', ')}`);
    await again(N);
  },

  async players() {
    await go(N, 'home');
    await pick(nova);
    check(await has(O, '.omain .pcname', 'Nova'), 'found by username, with their record');
    await O.click('.pcacts .btn:has-text("Mute")');
    await O.click('.olong button:has-text("1 hour")');
    await O.click('.pop .acts .btn.danger');
    check(await has(O, '.ostate.warn', 'Muted'), 'muted for an hour');
    await N.keyboard.press('t');
    await N.fill('.cdrawer .cvform .field', 'can you read me');
    await N.keyboard.press('Enter');
    check(await has(N, '.toast', 'muted you'), 'their message is refused, and they read why');
    await O.click('.pcacts .btn:has-text("Unmute")');
    await gone(O, '.ostate.warn');
    await N.fill('.cdrawer .cvform .field', 'hello again');
    await N.keyboard.press('Enter');
    check(await has(N, '.cdrawer .cm p', 'hello again'), 'unmuted: they can write');
    await N.keyboard.press('Escape');

    await O.click('.pcacts .btn:has-text("Give or take"), .osplit .btn:has-text("Give or take")');
    await O.waitForSelector('.ogift');
    const item = await O.evaluate(() => document.querySelector('.ogift:not(.on)').dataset.item);
    await noCards(N);
    await O.click(`.ogift[data-item="${item}"]`);
    check(await wait(O, (k) => document.querySelector(`.ogift[data-item="${k}"]`).classList.contains('on'), item), `gave ${item}`);
    check(await has(N, '.ncard', 'A gift from the owner'), 'they get a card at once');
    check(await wait(N, (k) => window.__pvp.account.earned.has(k), item), 'and may wear it');
    await shot(O, 'items');
    const [kind, id] = item.split(':');
    await N.evaluate(([k, i]) => { const s = window.__pvp.settings; window.__was = s.s.skin; if (k === 'skin') s.set('skin', i); }, [kind, id]);
    await O.click(`.ogift[data-item="${item}"]`);
    check(await wait(N, (k) => !window.__pvp.account.earned.has(k), item), 'taken back');
    if (kind === 'skin') check(await wait(N, (i) => window.__pvp.settings.s.skin !== i, id), 'and it comes off when they wear it');
    await O.click('.pop .acts .btn.primary');

    await O.click('.pcacts .btn:has-text("Kick")');
    await O.fill('.pop input.field', 'Please read the rules');
    await O.click('.pop .acts .btn.danger');
    check(await has(N, 'body', 'Please read the rules'), 'kicked: they read the reason');
    await shot(N, 'kicked');
    await again(N);
    check(await wait(N, () => window.__pvp.lobby.connected, null, 12000), 'and can come right back');

    await pick(nova);
    await O.click('.pcacts .btn.danger:has-text("Ban")');
    await O.click('.olong button:has-text("1 day")');
    await O.click('.owhy .chipbtn:has-text("Cheating")');
    check(await has(O, '.osays', 'Reason: Cheating'), 'the owner sees what the player will read');
    await O.click('.pop .acts .btn.danger');
    check(await has(O, '.ostate.bad', 'Cheating'), 'banned for a day');
    check(await has(N, 'body', 'Reason: Cheating'), 'they are out at once, with the reason and until when');
    await shot(N, 'banned');
    const no = await call('POST', '/api/login', '', { username: nova.username, password: PASSWORD }).then(() => 'let in', (e) => e.message);
    check(/403.*Cheating/.test(no), 'logging in again says the same');
    await O.click('.pcacts .btn:has-text("Take back the ban")');
    await gone(O, '.ostate.bad');
    nova.token = (await call('POST', '/api/login', '', { username: nova.username, password: PASSWORD })).token;
    check(!!nova.token, 'ban taken back: they can log in');

    await pick(ash);
    await O.click('.pcacts .btn:has-text("One-time password")');
    await O.locator('.pop .acts .btn').last().click();
    await O.waitForSelector('.onetime');
    const once = (await O.textContent('.onetime')).trim();
    const old = await call('POST', '/api/login', '', { username: ash.username, password: PASSWORD }).then(() => true, () => false);
    const l = await call('POST', '/api/login', '', { username: ash.username, password: once }).catch((e) => ({ error: e.message }));
    check(!old && (l.token || l.mustChange || l.temp), 'the one-time password works, the old one does not');
    await O.click('.pop .acts .btn.primary');
    check(!(await O.evaluate((x) => document.body.textContent.includes(x), once)), 'and it is shown only once');
  },

  async reports() {
    for (const r of (await call('POST', '/api/owner/reports', boss.token, {})).reports) await call('POST', '/api/owner/report-done', boss.token, { id: r.id, result: 'Looked at it' });
    const moss = await (await Person.make('Moss', { skin: 's7' })).connect();
    const mark = `nobody likes you ${Math.random().toString(36).slice(2, 6)}`;
    moss.send({ t: 'say', ch: 'lobby', text: mark });
    if (!(await wait(N, () => window.__pvp.lobby.connected, null, 1000))) await again(N);
    await N.evaluate(() => window.__pvp.nav.reset('home'));
    await noCards(N);
    await N.keyboard.press('t');
    await has(N, '.cdrawer .cm p', mark);
    const said = N.locator('.cdrawer .cm', { hasText: mark });
    await said.hover();
    await said.locator('[aria-label="Report this message"]').click();
    await N.click('.reasons .choice >> nth=0');
    await N.fill('.pop textarea', 'He writes this to everybody');
    await N.uncheck('.pop .check input');
    await N.click('.pop .btn:has-text("Send report")');
    await has(N, '.toast', 'Reported');
    await tab('reports');
    check(await has(O, '.orep blockquote', mark) && await has(O, '.orep .onote', 'He writes this'), 'the report shows the message as it was written, and the note');
    await shot(O, 'reports');
    await O.click('.orep .btn:has-text("Delete the message")');
    check(await gone(N, '.cdrawer .cm p', mark), 'deleted: it disappears for everybody');
    await O.click('.orep .btn:has-text("Finished")');
    check(await has(O, '.oreps', 'All done'), 'finished');
    await O.click('.omain .seg button:has-text("Finished")');
    check(await has(O, '.orep .odone', 'Looked at it'), 'it stays under Finished with what was done');
    await N.keyboard.press('Escape');
    moss.close();
  },

  async board() {
    const now = (await call('POST', '/api/owner/board', boss.token, {})).board;
    for (const a of now.announcements) await call('POST', '/api/owner/announce-remove', boss.token, { id: a.id });
    for (const e of now.events) await call('POST', '/api/owner/event-remove', boss.token, { id: e.id });
    await go(N, 'settings');
    await noCards(N);
    await tab('board');
    const say = `New arenas tonight ${Math.random().toString(36).slice(2, 6)}`;
    await O.fill('[aria-label="Announcement"]', say);
    await O.click('.btn:has-text("Announce")');
    check(await has(N, '.ncard', say), 'an announcement is a card on every page');
    await N.evaluate(() => window.__pvp.nav.reset('home'));
    check(await has(N, '.main', say), 'and stands on Home');
    await O.click('.btn:has-text("Add the event")');
    check(await wait(O, () => [...document.querySelectorAll('.omain .formerr')].some((e) => e.textContent)), 'an event needs a name');
    await O.fill('[aria-label="Name of the event"]', 'Sword night');
    await O.fill('[aria-label="What happens"]', 'Everybody queues for Sword');
    await O.click('.btn:has-text("Add the event")');
    check(await has(O, '.oitem.hc-purple', 'Sword night'), 'the event is planned');
    await shot(O, 'board');
    await go(N, 'news');
    check(await has(N, '.main', 'Sword night'), 'players see it in News');
    await shot(N, 'news');
    for (const c of ['gold', 'purple']) { await O.click(`.oitem.hc-${c} .icobtn`); await O.locator('.pop .acts .btn').last().click(); await gone(O, `.oitem.hc-${c}`); }
    await N.evaluate(() => window.__pvp.nav.reset('home'));
    check(await gone(N, '.main', say) && await gone(N, '.main', 'Sword night'), 'taken down: gone for everybody');
  },

  async live() {
    const [moss, tide] = await Promise.all([['Moss', 's7'], ['Tidepool', 's5']].map(async ([n, skin]) => (await Person.make(n, { skin, pvWatch: 'none' })).connect()));
    moss.send({ t: 'invite', kind: 'challenge', to: tide.username, setup: { kit: 'sword', map: 'petal_garden', rules: {} } });
    tide.send({ t: 'answer', id: (await tide.see((m) => m.t === 'invite')).invite.id, yes: true });
    const id = (await moss.see((m) => m.t === 'matched')).matchId;
    await Promise.all([moss.duel(id, { fight: true }), tide.duel(id, { fight: true })]);
    await tab('live');
    check(await has(O, '.olc', 'Moss') && await has(O, '.olc', 'Tidepool'), 'a duel nobody may watch is in the owner\'s list');
    await shot(O, 'live');
    await O.click(`[data-match="${id}"] .btn:has-text("Watch")`);
    check(await wait(O, () => window.__pvp.nav.id === 'watch' && window.__watch?.host.duel?.tick > 0, null, 20000), 'and the owner can watch it');
    const no = await nova.duel(id).then(() => 'let in', () => 'refused');
    check(no === 'refused' || nova.welcome?.you === undefined, 'a player still can not');
    nova.leaveDuel();
    await O.evaluate(() => window.__pvp.nav.reset('home'));
    for (const p of [moss, tide]) p.close();
    await tab('numbers');
    check(await wait(O, () => document.querySelectorAll('.ostats .num, .omain .pstat .num').length >= 4), 'the numbers of the server');
    await shot(O, 'numbers');
    await tab('log');
    check(await wait(O, () => document.querySelectorAll('.olog li').length >= 1), 'the action log');
    await shot(O, 'log');
  },
};

for (const [name, run] of Object.entries(parts)) {
  if (!part(name)) continue;
  console.log(`-- ${name}`);
  try {
    await run();
  } catch (e) {
    check(false, `${name} stopped: ${String(e).slice(0, 400)}`);
    await shot(O, `fail-${name}-o`); await shot(N, `fail-${name}-n`);
  }
}
for (const [n, p] of [['the owner', O], ['Nova', N]]) if (p.problems.length) check(false, `errors on ${n}'s page: ${p.problems.slice(0, 3).join(' | ')}`);
console.log(bad ? `${bad} FAILED` : 'ALL OK');
await b.close();
ash.close();
process.exit(bad ? 1 : 0);
