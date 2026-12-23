/**
 * A duel from a custom lobby, from start to finish (stage 5; spec sections 10, 16, 19, 21, 28 to 31).
 *  1. The host's own rules reach the duel: the countdown, the scoreboard, the pips and the movement.
 *  2. Enter opens the chat line: the game's keys do nothing while it is open; the other player gets the message, and
 *     theirs stands at the bottom left. A script in a message stays plain text.
 *  3. The wheel shows four emotes and four reactions; a reaction goes both ways; the watchers' count shows.
 *  4. A corner card waits until the round is over.
 *  5. The result: the rules, that it counts for nobody's record, chat, reactions, add friend, report, back to the lobby.
 *
 * Needs the dev API (8790) and dev client (5190). Run: node --experimental-transform-types tests/screens/custom-duel.mjs
 * Screenshots: tests/screens/out/cduel-*.png
 */
import { mkdirSync } from 'node:fs';
import { chromium } from './browser.mjs';
import { CHROME, Person, openPage, sleep } from './crowd.mjs';

const OUT = 'tests/screens/out';
mkdirSync(OUT, { recursive: true });
let bad = 0;
const check = (ok, what) => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); };

const [me, nova, tide] = await Promise.all([['Kestrel', 's2'], ['Nova', 's3'], ['Tidepool', 's5']].map(([n, skin]) => Person.make(n, { skin })));
await me.friend(tide);
await Promise.all([nova.connect(), tide.connect()]);
const b = await chromium.launch({ executablePath: CHROME, headless: true });
const page = await openPage(b, me);
const shot = (n) => page.screenshot({ path: `${OUT}/cduel-${n}.png` });
const text = (sel) => page.evaluate((s) => document.querySelector(s)?.textContent ?? '', sel);
const wait = (f, a = null, ms = 15000) => page.waitForFunction(f, a, { timeout: ms }).then(() => true, () => false);

try {
  await page.evaluate(() => window.__pvp.social.roomDo('create', { open: false, setup: { kit: 'sword', map: 'petal_garden', rules: { firstTo: 2, gravity: 0.5, damage: 2 } } }));
  await wait(() => window.__pvp.nav.id === 'room' && window.__pvp.social.room);
  const code = await page.evaluate(() => window.__pvp.social.room.code);
  for (const p of [nova, tide]) { p.send({ t: 'room', do: 'join', code }); await p.see((m) => m.t === 'room' && m.room?.code === code); }
  nova.send({ t: 'room', do: 'ready', on: true });
  check(await wait(() => !document.querySelector('.bigplay').disabled), 'the host can start once the other seat is ready');
  await page.click('.bigplay');
  const m = await nova.see((x) => x.t === 'matched');
  await nova.duel(m.matchId);
  await tide.duel(m.matchId);
  check(await wait(() => window.__game?.host?.state === 'playing'), 'the host is in the duel');
  await wait(() => document.querySelector('.gover .resume'));
  await sleep(400);
  await shot('start');
  check(/low gravity/.test(await text('.grules')), `the start card names the rules ("${await text('.grules')}")`);
  const locked = page.click('.gover .resume');
  const banner = await page.waitForFunction(() => /First to/.test(document.querySelector('.hbanner')?.textContent ?? '') && document.querySelector('.hbanner').textContent, null, { timeout: 8000 }).then((x) => x.jsonValue(), () => '');
  check(/First to 2 rounds, double damage, low gravity/.test(banner), `the countdown says the rules ("${banner}")`);
  await locked;
  check((await page.evaluate(() => document.querySelectorAll('.hud .pips i').length)) === 4, 'the score has two pips for each player');
  const sim = await page.evaluate(() => window.__game.host.duel.tweak(window.__game.host.me).gravity);
  check(sim === 0.5, 'my own movement is worked out with the same gravity');
  check(await wait(() => document.querySelector('.hud .ping .seen')?.textContent === '1'), 'both players see that one person is watching');

  // Chat.
  await wait(() => window.__game.host.duel.phase === 'fight', null, 12000);
  const slot = await page.evaluate(() => window.__game.input.slot);
  await page.keyboard.press('Enter');
  check(await wait(() => document.activeElement?.classList.contains('dline')), 'Enter opens the chat line');
  await page.keyboard.type('gl wasd 123 <img src=x onerror=alert(1)>');
  await sleep(200);
  await shot('chat-open');
  const still = await page.evaluate(() => { const i = window.__game.input.sample(true, true); return { f: i.forward, s: i.strafe, slot: i.slot, locked: window.__game.input.locked }; });
  check(still.f === 0 && still.s === 0 && still.slot === slot && still.locked, 'typing moves nobody and changes no slot');
  await page.keyboard.press('Enter');
  const got = await nova.see((x) => x.t === 'chat' && x.m.ch === 'match');
  check(got.m.text.startsWith('gl wasd 123 <img') && got.m.from.nick === 'Kestrel', `the other player gets it as it was written ("${got.m.text}")`);
  check(await page.evaluate(() => !document.querySelector('.dform:not([hidden])') && !window.__game.input.typing), 'sending closes the line and the game has its keys again');
  check(await wait(() => { const e = document.querySelector('.dmsg.byme'); return e && e.getBoundingClientRect().width > 60 && getComputedStyle(e).opacity === '1'; }, null, 4000), 'my own message stands there too');
  nova.send({ t: 'say', ch: 'match', text: 'you too <b>friend</b> 👋' });
  check(await wait(() => [...document.querySelectorAll('.dmsg')].some((e) => e.textContent.includes('you too <b>friend</b>'))), 'their answer stands at the bottom left');
  check(await page.evaluate(() => !document.querySelector('.dmsg img[src="x"], .dmsg b b')), 'nothing in a message is run or drawn as code');
  // Someone watching writes: only other watchers read it while the duel runs.
  tide.send({ t: 'say', ch: 'match', text: 'she is behind you' });

  // The wheel.
  await page.keyboard.down('KeyB');
  await page.waitForFunction(() => document.querySelector('.ewheel.on'), null, { timeout: 4000 }).catch(() => {});
  await page.evaluate(() => { for (let i = 0; i < 6; i++) document.dispatchEvent(new MouseEvent('mousemove', { movementX: 12, movementY: -12, bubbles: true })); });
  await wait(() => document.querySelector('.ewheel .eo.on'), null, 4000);
  const lit = await text('.ewheel .eo.on'), n = await page.evaluate(() => document.querySelectorAll('.ewheel .eo').length);
  await shot('wheel');
  check(n === 8 && lit === 'GG', `the wheel has four emotes and four reactions, and points at ${lit}`);
  await page.keyboard.up('KeyB');
  await nova.until(() => nova.game.some((g) => g.type === 109), 4000);
  check(nova.game.find((g) => g.type === 109).j.id === 'gg', 'GG reaches the other player');
  nova.react(1);
  check(await wait(() => /Nova.*Good luck!/.test(document.querySelector('.botsay.emo.on')?.textContent ?? ''), null, 5000), 'their "Good luck!" shows here');
  await shot('reaction');

  // A private message in the middle of the fight waits for the end of the round.
  tide.send({ t: 'say', ch: 'dm', to: me.username, text: 'nice lobby' });
  await sleep(700);
  check(await page.evaluate(() => !document.querySelector('.ncard')), 'no corner card during the fight');
  check(await page.evaluate(() => ![...document.querySelectorAll('.dmsg')].some((e) => e.textContent.includes('behind you'))), 'what a watcher writes does not reach the players');
  await page.keyboard.down('Tab');
  await wait(() => document.querySelector('.board.on .brules'), null, 4000);
  await shot('board');
  check(/First to 2 rounds, double damage, low gravity/.test(await text('.brules')), 'the scoreboard lists the rules');
  await page.keyboard.up('Tab');

  nova.fighting = true;
  check(await wait(() => document.querySelector('.ncard'), null, 40000), 'the corner card comes once the round is over');
  await shot('between');
  check(await wait(() => window.__pvp.nav.id === 'result', null, 60000), 'two rounds end it');
  await sleep(1500);
  await shot('result');
  check(/custom lobby/.test(await text('.rbanner .sub')), `the result says where it was ("${await text('.rbanner .sub')}")`);
  check(/double damage, low gravity.*nobody's record/i.test(await text('.rnote')), `it names the rules and that it counts for nobody ("${await text('.rnote')}")`);
  nova.react(0);
  check(await wait(() => /GG/.test(document.querySelector('.rbub.s1')?.textContent ?? ''), null, 5000), 'their GG shows beside their head');
  await page.click('[data-react=close]');
  await nova.until(() => nova.game.filter((g) => g.type === 109).length > 1, 4000);
  nova.send({ t: 'say', ch: 'match', text: 'gg, again?' });
  check(await wait(() => document.querySelector('.rtalk')?.textContent.includes('gg, again?'), null, 5000), 'the duel chat goes on here');
  await page.fill('.rtalk .field', 'sure');
  await page.keyboard.press('Enter');
  check((await nova.see((x) => x.t === 'chat' && x.m.text === 'sure')).m.ch === 'match', 'and works in both directions');
  await shot('result-chat');
  await page.click('.rpal .btn:first-child');
  await nova.see((x) => x.t === 'social' && x.why === 'request');
  check(await wait(() => /Asked/.test(document.querySelector('.rpal').textContent)), 'Add friend sends the request');
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press('Enter');
  check(await wait(() => window.__pvp.nav.id === 'room' && document.querySelectorAll('.rpeople .frow').length === 3), 'Enter goes back to the lobby with everybody in it');
  await sleep(700);
  await shot('back');
  check(page.problems.length === 0, `no page errors${page.problems.length ? `: ${page.problems.slice(0, 3).join(' | ')}` : ''}`);
} catch (e) {
  bad++;
  console.log('FAIL', String(e).slice(0, 700), page.problems.slice(0, 3));
  await shot('fail');
}
await b.close();
for (const p of [nova, tide]) p.close();
console.log(bad ? `${bad} failed` : 'all good');
process.exit(bad ? 1 : 0);
