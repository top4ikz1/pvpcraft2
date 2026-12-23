/**
 * Watching a duel (stage 5; spec sections 19, 28 and 34).
 *  1. From the Friends screen: both players with hearts, hotbar and score; the three cameras; the other player; flying.
 *  2. The people watching write to each other, a reaction shows under the player's card, nothing reaches the players.
 *  3. The final kill, the result with both players' numbers, and a rematch opens by itself; Esc goes back to Friends.
 *  4. Players who let nobody watch: the reason, and a way back.
 *
 * Needs the dev API (8790) and dev client (5190). Run: node --experimental-transform-types tests/screens/watching.mjs
 * Screenshots: tests/screens/out/watch-*.png
 */
import { mkdirSync } from 'node:fs';
import { chromium } from './browser.mjs';
import { CHROME, Person, openPage, sleep } from './crowd.mjs';

const OUT = 'tests/screens/out';
mkdirSync(OUT, { recursive: true });
let bad = 0;
const check = (ok, what) => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); };
const rules = (o = {}) => ({ firstTo: 2, damage: 1, knockback: 1, gravity: 1, speed: 1, ...o });

const [me, nova, tide, sol, luna] = await Promise.all([['Kestrel', { skin: 's2' }], ['Nova', { skin: 's3' }], ['Tidepool', { skin: 's5' }], ['Sol', { skin: 's4', pvWatch: 'none' }], ['Luna', { skin: 's1' }]].map(([n, o]) => Person.make(n, o)));
await me.friend(nova);
await Promise.all([nova, tide, sol, luna].map((p) => p.connect()));
/** Two of them into a duel by a challenge. */
async function challenge(a, b, setup, fight) {
  a.send({ t: 'invite', kind: 'challenge', to: b.username, setup });
  b.send({ t: 'answer', id: (await b.see((m) => m.t === 'invite')).invite.id, yes: true });
  const m = await a.see((x) => x.t === 'matched');
  await a.duel(m.matchId, { fight });
  await b.duel(m.matchId);
  return m.matchId;
}

const b = await chromium.launch({ executablePath: CHROME, headless: true });
const page = await openPage(b, me);
const shot = (n) => page.screenshot({ path: `${OUT}/watch-${n}.png` });
const text = (sel) => page.evaluate((s) => document.querySelector(s)?.textContent ?? '', sel);
const wait = (f, a = null, ms = 15000) => page.waitForFunction(f, a, { timeout: ms }).then(() => true, () => false);

try {
  const id = await challenge(nova, tide, { kit: 'smp', map: 'petal_garden', rules: rules({ damage: 2 }) }, false);
  await page.evaluate(() => window.__pvp.nav.go('friends'));
  check(await wait(() => document.querySelector('[data-act="watch"]')), 'a friend in a duel has a Watch button');
  await page.click('[data-act="watch"]');
  check(await wait(() => window.__watch?.host.state === 'playing' && !document.querySelector('.ld')), 'the duel opens');
  check(await wait(() => ['Nova', 'Tidepool'].every((n, i) => document.querySelectorAll('.wname')[i]?.textContent.includes(n))), 'both players stand at the top');
  check(await page.evaluate(() => document.querySelectorAll('.wp .ohearts svg').length) >= 20, 'with their hearts');
  check(await page.evaluate(() => document.querySelectorAll('.wp.s0 .wslots i').length) >= 4, 'and their hotbar');
  check(/SMP|Smp/i.test(await text('.winfo')) && /double damage/i.test(await text('.winfo')), `the corner names the kit, map and rules ("${await text('.winfo')}")`);
  await nova.until(() => nova.game.some((g) => g.j.kind === 'watchers' && g.j.n === 1));
  check(true, 'the players see that one person is watching');
  await sleep(400);
  await shot('behind');

  // The cameras.
  const cam = () => page.evaluate(() => { const c = window.__watch.cam.position, p = window.__watch.out.pose[window.__watch.side]; return { mode: window.__watch.mode, side: window.__watch.side, d: Math.hypot(c.x - p.x, c.y - p.y - 1.6, c.z - p.z), x: c.x, y: c.y, z: c.z, own: window.__watch.out.models[window.__watch.side].root.visible }; });
  let c = await cam();
  check(c.d > 2 && c.d < 5.5 && c.own, `behind the player (${c.d.toFixed(1)} blocks)`);
  await page.keyboard.press('Space');
  check((await cam()).side === 1 && await page.evaluate(() => document.querySelector('.wp.s1').classList.contains('on')), 'Space follows the other player');
  await page.keyboard.press('1');
  await page.keyboard.press('c');
  await sleep(300);
  c = await cam();
  check(c.mode === 'eyes' && c.d < 0.4 && !c.own, 'through their eyes: at their head, their own body not in the way');
  await wait(() => window.__watch.host.duel.phase === 'fight', null, 9000);
  nova.fighting = true;
  await sleep(1500);
  await shot('eyes');
  await page.click('[data-cam="fly"]');
  await sleep(150);
  const f0 = await cam();
  await page.mouse.click(683, 420);
  await wait(() => window.__watch.input.locked);
  await page.keyboard.down('Space');
  await sleep(500);
  await page.keyboard.up('Space');
  const f1 = await cam();
  await page.keyboard.down('s');
  await sleep(500);
  await page.keyboard.up('s');
  const f2 = await cam();
  check(f1.y > f0.y + 3 && Math.hypot(f2.x - f1.x, f2.z - f1.z) > 3, `flying goes up and back (${(f1.y - f0.y).toFixed(1)} up, ${Math.hypot(f2.x - f1.x, f2.z - f1.z).toFixed(1)} back)`);
  await page.mouse.move(700, 480);
  await sleep(150);
  await shot('fly');
  await page.evaluate(() => document.exitPointerLock());

  // Chat and reactions.
  await page.keyboard.press('Enter');
  check(await wait(() => document.activeElement?.classList.contains('dline')), 'Enter opens the chat');
  await page.keyboard.type('go nova c 1 2');
  await page.keyboard.press('Enter');
  check(await wait(() => /go nova c 1 2/.test(document.querySelector('.dmsg')?.textContent ?? '')), 'my message stands at the bottom left');
  check(await page.evaluate(() => window.__watch.mode) === 'fly', 'typing changed no camera');
  await sleep(500);
  check(![...nova.log, ...tide.log].some((m) => m.t === 'chat' && m.m.ch === 'match'), 'neither player gets it during the duel');
  tide.react(0);
  check(await wait(() => /GG/i.test(document.querySelector('.wp.s1 .wbub')?.textContent ?? '')), "a player's reaction shows under their card");
  await page.keyboard.press('2');
  await sleep(200);
  await shot('reaction');
  check(await wait(() => /takes round/.test(document.querySelector('.hbanner')?.textContent ?? ''), null, 30000), `a round ends with the winner's name ("${await text('.hbanner')}")`);
  await shot('round');

  // The end.
  check(await wait(() => document.querySelector('.finalbar'), null, 40000), 'the final kill plays');
  await sleep(900);
  await shot('final');
  await page.keyboard.press('Space');
  check(await wait(() => document.querySelector('.wres.on')), 'the result comes');
  const st = await page.evaluate(() => [...document.querySelectorAll('.wst')].map((r) => [...r.children].map((x) => x.textContent)));
  check(st.length === 5 && Number(st[0][0]) > 30 && Number(st[0][2]) === 0, `with both players' numbers (${JSON.stringify(st[0])})`);
  nova.rematch();
  check(await wait(() => /Nova wants a rematch/.test(document.querySelector('.wrnote')?.textContent ?? '')), 'it says who wants a rematch');
  await sleep(200);
  await shot('result');
  tide.rematch();
  check(await wait((was) => window.__watch?.host.matchId !== was && window.__watch.host.matchId, id), 'the rematch opens by itself');
  await sleep(500);
  await page.keyboard.press('Escape');
  check(await wait(() => window.__pvp.nav.id === 'friends'), 'Esc goes back to Friends');

  // Not allowed.
  const no = await challenge(sol, luna, { kit: 'sword', map: 'petal_garden', rules: rules() }, false);
  check(await wait((x) => window.__pvp.lobby.live.some((l) => l.id === x), no), 'their duel is on the list');
  await page.evaluate((x) => window.__pvp.nav.go('watch', { matchId: x, kit: 'sword', map: 'petal_garden', players: [] }), no);
  check(await wait(() => /not open to watch/.test(document.querySelector('.gover.on')?.textContent ?? '')), `the reason is there ("${await text('.gover.on')}")`);
  await shot('refused');
  await page.keyboard.press('Escape');
  check(await wait(() => window.__pvp.nav.id === 'friends'), 'and Esc goes back');
  check(!page.problems.length, `no page errors ${page.problems.join(' | ')}`);
} catch (e) {
  bad++;
  console.log('FAIL', String(e).slice(0, 600));
  await shot('fail');
} finally {
  for (const p of [nova, tide, sol, luna]) p.close();
  await b.close();
}
console.log(bad ? `${bad} FAILED` : 'all good');
process.exit(bad ? 1 : 0);
