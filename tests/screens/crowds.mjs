/**
 * Stage 6 on screen: Team Fight and Last One Standing with real pages and pretend players. Parts (all by default):
 *   home    the six ways to play, ticks, sizes, the queue with its counts, "Fill with bots"
 *   vote    three pages' worth of players vote for an arena and a kit, and the match opens for everybody
 *   play    a match with bots: hearts of team mates, knockouts, the ring, being out and following a team mate, the result
 *   watch   somebody watches a team fight, follows the players, sees the result
 *   room    a custom lobby with four and twelve seats, bots, start
 *   tools   the owner's tools in a match of more than two: any player, the ring, swapping teams, many bots at once
 *   fit     nothing is cut off or overlaps at 1366 x 650 and 2560 x 1300
 * Needs the dev API (8790) and client (5190). Run: node --experimental-transform-types tests/screens/crowds.mjs [part ...]
 */
import { mkdirSync } from 'node:fs';
import { chromium } from './browser.mjs';
import { CHROME, Person, openPage, sleep, theOwner } from './crowd.mjs';

const OUT = 'tests/screens/out';
mkdirSync(OUT, { recursive: true });
const run = process.argv.slice(2).length ? process.argv.slice(2) : ['home', 'vote', 'play', 'watch', 'room', 'tools', 'fit'];
let failed = 0;
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) failed++; };
const browser = await chromium.launch({ executablePath: CHROME, headless: true });
const pages = [];
const open = async (nick, o = {}, view) => {
  const p = await openPage(browser, await Person.make(nick, { quality: 'low', ...o }), view);
  pages.push(p);
  return p;
};
const text = (p, sel) => p.locator(sel).first().textContent();
const seen = (p, f, a, ms = 15000) => p.waitForFunction(f, a, { timeout: ms }).then(() => true, () => false);
const pickMode = (p, m) => p.click(`.mode.m-${m}`);

const parts = {
  async home() {
    const p = await open('Kestrel', { fillBotNow: true });
    check((await p.locator('.mode').count()) === 6, 'six ways to play');
    await pickMode(p, 'team');
    check(/Team Fight/.test(await text(p, '.mpanel .ph')) && (await p.locator('.szb.on').count()) === 1, 'Team Fight: 2v2 is ticked');
    await p.click('.szb >> nth=1');
    check(/2v2 \+ 3v3/.test(await text(p, '.bigplay .r')), 'tick 3v3 as well: PLAY looks for both');
    await p.click('.mtick >> nth=2');
    check(/2v2 \+ 3v3 \+ Last One/.test(await text(p, '.bigplay .r')), 'the corner of Last One Standing adds it');
    await p.click('.bigplay');
    check(await seen(p, () => document.querySelectorAll('.qcount').length === 3), 'the wait shows a count for each of the three');
    const other = await (await Person.make('Nova')).connect();
    other.send({ t: 'queue', kits: ['pot'], modes: ['team2'], last: '' });
    check(await seen(p, () => /2 of 4/.test(document.querySelector('.qcount')?.textContent ?? '')), 'someone else looks for 2v2: 2 of 4');
    check((await p.locator('.botoffer .btn').count()) === 3, 'a button for each to fill up with bots');
    await p.click('.botoffer .btn >> nth=0');
    const v = await other.see((m) => m.t === 'gvote');
    check(v.players.length === 4 && v.players.filter((x) => x.bot).length === 2, 'both get the vote, with two bots');
    check(await seen(p, () => document.querySelectorAll('.gvmap').length === 3 && document.querySelectorAll('.gvkit').length === 3), 'three arenas and three kits to vote on');
    other.ws.close();
    // Alone: the match runs here.
    const q = await open('Wren', { fillBotNow: true });
    await pickMode(q, 'last');
    await q.click('.optbtn:has-text("Only bots")');
    check(await seen(q, () => window.__game?.host.duel.mode === 'last' && window.__game.host.who.length === 8, null, 25000), 'Only bots: Last One Standing with seven bots starts at once');
  },

  async vote() {
    const [a, b] = [await open('Kestrel'), await open('Wren')], others = [await (await Person.make('Nova')).connect(), await (await Person.make('Finch')).connect()];
    for (const p of [a, b]) { await pickMode(p, 'team'); await p.click('.bigplay'); }
    for (const o of others) o.send({ t: 'queue', kits: ['sword'], modes: ['team2'], last: '' });
    check((await Promise.all([a, b].map((p) => seen(p, () => !!document.querySelector('.gvote'))))).every(Boolean), 'four people: the vote opens');
    const v = await Promise.all(others.map((o) => o.see((m) => m.t === 'gvote')));
    await a.keyboard.press('2');
    await a.keyboard.press('4');
    check(await seen(b, () => document.querySelectorAll('.gvmap .gvh').length === 1 && document.querySelectorAll('.gvkit .gvh').length === 1), "key 2 and key 4: the other sees both votes with the voter's head");
    others.forEach((o, i) => o.send({ t: 'gcast', id: v[i].id, map: v[i].maps[1], kit: v[i].kits[0] }));
    await sleep(300);
    await a.screenshot({ path: `${OUT}/crowds-vote.png` });
    await b.evaluate(() => { document.querySelectorAll('.gvmap')[0].click(); document.querySelectorAll('.gvkit')[0].click(); });
    const m = await others[0].see((x) => x.t === 'matched');
    check(m.map === v[0].maps[1] && m.how === 'most', `most votes win (${m.map})`);
    for (const [i, o] of others.entries()) await o.duel(m.matchId, { fight: false });
    check((await Promise.all([a, b].map((p) => seen(p, () => window.__game?.host.state === 'playing' && window.__game.host.who.length === 4 && window.__game.host.duel.sides.join() === '0,0,1,1', null, 30000)))).every(Boolean), 'both pages are in the match, two against two');
    const me = await a.evaluate(() => window.__game.host.me);
    check((await a.locator('.cmate').count()) === 1 && (await a.locator('.cchip').count()) === 4, `one team mate with hearts, four heads at the top (I am ${me})`);
    await sleep(800);
    await a.evaluate(() => document.querySelector('.gover .resume')?.click());
    await sleep(500);
    await a.keyboard.press('Enter');
    check(await seen(a, () => document.querySelector('.dform:not([hidden]) .dto.team')), 'the chat line goes to the team first');
    await a.keyboard.press('Tab');
    check((await text(a, '.dform .dto')) === 'ALL', 'Tab: to everybody');
    await a.screenshot({ path: `${OUT}/crowds-online.png` });
    // A reload in the middle: back in the same place of the same match.
    await a.keyboard.press('Escape');
    await a.reload();
    check(await seen(a, (me) => window.__game?.host.state === 'playing' && window.__game.host.me === me && window.__game.host.who.length === 4 && document.querySelectorAll('.cmate').length === 1, me, 30000), 'a reload in the middle: back in the same place');
    others.forEach((o) => { o.leaveDuel?.(); o.ws.close(); });
  },

  async play() {
    const p = await open('Kestrel', { quality: 'medium' });
    await p.evaluate(() => { window.__pvp.nav.reset('home'); window.__pvp.nav.go('game', { mode: 'bot', crowd: 'team3', level: 1, kit: 'sword', map: 'kickoff' }); });
    await p.waitForSelector('.gover.on .btn.primary', { timeout: 30000 });
    check(/TEAM FIGHT 3V3/i.test(await text(p, '.gcard.start h2')) && /hurt your own team/.test(await text(p, '.gcard.start')), 'the start card says what it is and the rule about your team');
    await sleep(1000);
    await p.click('.gover.on .btn.primary');
    await seen(p, () => window.__game.host.duel.phase === 'fight', null, 20000);
    const g = (f, a) => p.evaluate(f, a);
    check((await p.locator('.cmate').count()) === 2, 'two team mates with their hearts');
    // My sword does nothing to a team mate, and the crosshair looks past them.
    await g(() => { const { host, input } = window.__game, d = host.duel, me = d.players[0]; host.drive = 'freeze'; Object.assign(d.players[1], { x: me.x, y: me.y, z: me.z + 2 }); Object.assign(d.players[3], { x: me.x + 0.2, y: me.y, z: me.z + 2.9, protectedTicks: 0 }); input.yaw = 0; input.pitch = 8; });
    await sleep(900);
    await p.mouse.down(); await sleep(60); await p.mouse.up(); await sleep(300);
    const hp = await g(() => window.__game.host.duel.players.map((x) => x.health));
    check(hp[1] === 20 && hp[3] < 20, `my hit goes past the team mate (20) into the other behind them (${hp[3]})`);
    await g(() => { const d = window.__game.host.duel; d.players[3].lastAttacker = 0; d.players[3].lastAttackerTick = d.tick; d.strike(3); });
    check(await seen(p, () => document.querySelector('.cko.mine')) && await seen(p, () => document.querySelectorAll('.cchip.dead').length === 1), 'a knockout: in the list at the right, and their head is crossed out');
    // Out: I follow a team mate; a click goes on to the next.
    await g(() => window.__game.host.duel.strike(0));
    check(await seen(p, () => document.querySelector('.cout.on')), 'out: I watch a team mate');
    const f1 = await g(() => window.__game.follow);
    await p.mouse.down(); await sleep(60); await p.mouse.up(); await sleep(400);
    const f2 = await g(() => window.__game.follow);
    check([1, 2].includes(f1) && [1, 2].includes(f2) && f1 !== f2, `a click follows the other one (${f1}, then ${f2})`);
    await p.screenshot({ path: `${OUT}/crowds-out.png` });
    check(await g(() => getComputedStyle(document.querySelector('.hud .bottom')).visibility) === 'hidden', 'no hotbar while I am out');
    // The others go: the round ends, and I am back in the next one.
    await g(() => { const d = window.__game.host.duel; d.strike(4); d.strike(5); });
    check(await seen(p, () => window.__game.host.duel.phase === 'countdown' && window.__game.host.duel.round === 2 && !document.querySelector('.cout.on'), null, 12000), 'the next round: everybody is back');
    check((await text(p, '.hud .score .you .pts')) === '1', 'my team has one round');
    // The ring: outside it, the warning and the arrow.
    await seen(p, () => window.__game.host.duel.phase === 'fight', null, 12000);
    await g(() => { const d = window.__game.host.duel; window.__game.host.drive = 'freeze'; d.mods.who.forEach((x) => { x.god = true; }); d.ring.wait = 0; d.ring.r = d.ring.from = 9; });
    check(await seen(p, () => document.querySelector('.cwarn.on') && /shrinking/.test(document.querySelector('.cring.on')?.textContent ?? '')), 'outside the ring: a warning, and the line at the top says it shrinks');
    await p.screenshot({ path: `${OUT}/crowds-ring.png` });
    await p.keyboard.down('Tab');
    check(await seen(p, () => document.querySelectorAll('.board.on tbody tr').length === 6 && /Knockouts/.test(document.querySelector('.board').textContent)), 'Tab: all six with their knockouts');
    await p.keyboard.up('Tab');
    // On to the end.
    await g(() => { const d = window.__game.host.duel; d.mods.who.forEach((x) => { x.god = false; }); d.ring.r = d.ring.from = 60; d.ring.wait = 6000; window.__t = setInterval(() => { const d = window.__game.host.duel; if (d.phase === 'fight') [3, 4, 5].forEach((i) => { d.players[i].lastAttacker = 0; d.players[i].lastAttackerTick = d.tick; d.strike(i); }); else if (d.phase !== 'matchEnd') d.phaseTicks = 1; }, 100); });
    check(await seen(p, () => document.querySelector('.screen.cinema'), null, 15000), 'the final kill plays');
    await p.keyboard.press('Space');
    check(await seen(p, () => document.querySelector('.cres .mvp'), null, 15000), 'the result: MVP');
    await sleep(1200);
    const res = await g(() => ({ rows: document.querySelectorAll('.ctable tbody tr').length, f: document.querySelector('.mvpf').textContent, big: document.querySelector('.rbanner .big').textContent, pts: document.querySelector('.mvp .meta').textContent }));
    check(res.rows === 6 && res.big === 'VICTORY' && /knockouts/.test(res.f), `six rows, VICTORY, the formula: ${res.f} = ${res.pts}`);
    await p.screenshot({ path: `${OUT}/crowds-result.png` });
    await p.keyboard.press('r');
    check(await seen(p, () => window.__game?.host.duel.mode === 'team3' && window.__game.host.duel.round === 1 && window.__game.host.duel.phase === 'countdown', null, 20000), 'R: the same bots again');
    const hist = await p.evaluate(async () => (await (await fetch('http://127.0.0.1:8790/api/history', { headers: { authorization: `Bearer ${localStorage.getItem('pvp2.token')}` } })).json()).rows[0]);
    check(hist?.mode === 'team3' && hist.won && hist.n === 6 && hist.kills >= 6, `it is in the history (${JSON.stringify({ mode: hist?.mode, score: hist?.score, kills: hist?.kills })})`);
  },

  async watch() {
    const four = await Promise.all(['Nova', 'Finch', 'Robin', 'Heron'].map(async (n) => (await Person.make(n)).connect()));
    for (const o of four) o.send({ t: 'queue', kits: ['sword'], modes: ['team2'], last: '' });
    const v = await Promise.all(four.map((o) => o.see((m) => m.t === 'gvote')));
    four.forEach((o, i) => o.send({ t: 'gcast', id: v[i].id, map: v[i].maps[0], kit: 'sword' in {} ? '' : v[i].kits[0] }));
    const m = await four[0].see((x) => x.t === 'matched');
    for (const o of four) await o.duel(m.matchId);
    const w = await open('Kestrel');
    check(await seen(w, (id) => window.__pvp.lobby.live.some((l) => l.id === id && l.mode === 'team2'), m.matchId), 'the live list has the team fight');
    await w.evaluate(() => window.__pvp.nav.reset('home', { mode: 'custom' }));
    await w.click(`[data-live="${m.matchId}"] .btn`);
    check(await seen(w, () => window.__watch?.host.state === 'playing' && document.querySelectorAll('.wp.small').length === 4 && window.__watch.host.duel.phase === 'fight', null, 30000), 'watching: four players with their hearts');
    await w.keyboard.press('3');
    check(await seen(w, () => window.__watch.side === 2), 'key 3 follows the third');
    await w.keyboard.press('c');
    await sleep(700);
    await w.screenshot({ path: `${OUT}/crowds-watch.png` });
    check((await w.evaluate(() => window.__watch.mode)) === 'eyes', 'C: through their eyes');
    // Three give up: bots play on in their places, and the watcher sees who it is now.
    four[1].gws.send(new Uint8Array([await leaveByte()]));
    check(await seen(w, () => window.__watch.host.who.some((x) => x.bot)), 'someone leaves: a bot, tagged, has the place');
    for (const o of four) { o.leaveDuel?.(); o.ws.close(); }
  },

  async room() {
    const p = await open('Kestrel', { lobbyOpen: false });
    await p.evaluate(() => window.__pvp.nav.reset('home', { mode: 'custom' }));
    await sleep(400);
    await p.click('.bigplay');
    await p.waitForSelector('.rmodes', { timeout: 10000 });
    await p.click('.rmodes [data-mode=team2]');
    check(await seen(p, () => document.querySelectorAll('.gseat').length === 4), '2v2: four seats');
    await p.click('.gseat.empty .btn:has-text("Bot")');
    check(await seen(p, () => document.querySelectorAll('.gseat.isbot').length === 1), 'a bot sits down');
    const lv = await text(p, '.gseat.isbot .sready');
    await p.click('.gseat.isbot .btools .icobtn >> nth=0');
    check(await seen(p, (was) => document.querySelector('.gseat.isbot .sready')?.textContent !== was, lv), `its level changes with a click (from ${lv})`);
    await p.click('.rmodes [data-mode=last]');
    check(await seen(p, () => document.querySelectorAll('.gseat').length === 12), 'Last One Standing: twelve seats');
    await p.click('.gmid .btn:has-text("Fill")');
    check(await seen(p, () => document.querySelectorAll('.gseat.isbot').length === 7), 'Fill with bots: eight in all');
    await p.screenshot({ path: `${OUT}/crowds-room.png` });
    await p.click('.rmap');
    await p.click('.mapcard:has-text("Thin Ice")');
    await p.click('.btn:has-text("Use this map")');
    await sleep(500);
    await p.click('.bigplay');
    check(await seen(p, () => window.__game?.host.kind === 'online' && window.__game.host.duel.map.id === 'thin_ice' && window.__game.host.who.length === 8 && window.__game.host.state === 'playing', null, 30000), 'START: the server runs it, on Thin Ice');
  },

  async tools() {
    const p = await openPage(browser, await theOwner('Kestrel', { quality: 'low' }));
    pages.push(p);
    const g = (f, a) => p.evaluate(f, a), row = (id) => `.mrow[data-tool="${id}"]`, cat = (c) => p.click(`.mmcats [data-page="${c}"]`);
    const start = async (o) => {
      await g((o) => { window.__pvp.nav.reset('home'); window.__pvp.nav.go('game', { mode: 'bot', level: 1, kit: 'sword', map: 'kickoff', ...o }); }, o);
      await p.waitForSelector('.gover.on .btn.primary', { timeout: 30000 });
      await sleep(800);
      await p.click('.gover.on .btn.primary');
      await seen(p, () => window.__game.host.duel.phase === 'fight', null, 20000);
      await p.keyboard.press('ShiftRight');
      await p.waitForSelector('.gover.mods .mm');
    };
    await start({ crowd: 'team2' });
    check((await p.locator('.mmwho button').count()) === 5, 'at the top: you, the three others, everybody');
    await p.click('.mmwho [data-i="2"]');
    await cat('player');
    await p.click(`${row('god')} .toggle`);
    check((await g(() => window.__game.host.duel.mods.who.map((x) => +x.god).join(''))) === '0010', 'God mode for the third player only');
    await p.click('.mmwho [data-who="both"]');
    await p.click(`${row('endless')} .toggle`);
    check((await g(() => window.__game.host.duel.mods.who.map((x) => +x.endless).join(''))) === '1111', 'Endless items for everybody');
    const chips = await p.locator('.mchip').allTextContents();
    check(chips.length === 2 && /everybody/.test(chips.join()), `two lines at the top (${chips.join(' / ')})`);
    await p.locator('.mchip').first().click();
    await cat('match');
    const before = await g(() => window.__game.host.duel.ring.wait);
    await p.click(`${row('addtime')} .mc .btn`);
    check((await g(() => window.__game.host.duel.ring.wait)) === before + 600, 'Add time: 30 s more');
    await p.click(`${row('teams')} .mc .btn`);
    check((await g(() => window.__game.host.duel.sides.join(''))) === '1100', 'Swap the teams');
    check((await p.locator(`${row('pickups')}`).count()) === 0, 'no pickups in a team fight, so no tool for them');
    await p.click(`${row('shrink')} .mc .btn`);
    check((await g(() => window.__game.host.duel.ring.wait)) === 0, 'Shrink now');
    await p.click(`${row('sudden')} .mc .btn`);
    check(await g(() => window.__game.host.duel.ring.closing), 'Sudden death: the ring closes');
    await p.screenshot({ path: `${OUT}/crowds-tools.png` });
    // Several bots at once.
    await cat('bots');
    await p.click(`${row('many')} .btn:has-text("Open")`);
    await p.waitForSelector(`${row('many')} .mbody .btn`);
    await p.click(`${row('many')} .mbody .btn[title="One more"]`);
    await p.click(`${row('many')} .mbody .btn:has-text("Start")`);
    check(await seen(p, () => window.__game?.host.who.length === 7 && window.__game.host.duel.sides.join('') === '0111111' && window.__game.host.modded, null, 25000), 'Fight many bots: six, all against me, and it counts for nothing');
    await p.waitForSelector('.gover.on .btn.primary', { timeout: 30000 });
    await start({ crowd: 'last', map: 'sinking_temple' });
    await cat('match');
    await g(() => { window.__game.host.duel.pickups[0].wait = 300; });
    await p.click(`${row('pickups')} .mc .btn`);
    check((await g(() => window.__game.host.duel.pickups[0].wait)) === 0, 'Put pickups back');
    await p.click(`${row('round')} .btn:has-text("Open")`);
    check(await seen(p, () => document.querySelectorAll('.mrow[data-tool="round"] .mbody .btn').length === 9), 'End the round: any of the eight, or nobody');
  },

  async fit() {
    for (const [w, hh] of [[1366, 650], [2560, 1300]]) {
      const p = await open('Kestrel', { fillBotNow: true }, { width: w, height: hh });
      for (const m of ['quick', 'team', 'last', 'bot', 'train', 'custom']) {
        await pickMode(p, m);
        await sleep(250);
        const bad = await p.evaluate(() => {
          const out = [], play = document.querySelector('.bigplay').getBoundingClientRect(), root = document.scrollingElement;
          if (root.scrollWidth > innerWidth + 1) out.push('the page is wider than the window');
          if (play.bottom > innerHeight) out.push('PLAY is below the window');
          for (const e of document.querySelectorAll('.mode b, .mode .tx span, .szb b, .bigplay b, .bigplay .r span')) if (e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflow !== 'hidden' && e.clientWidth) out.push(`cut: ${e.textContent}`);
          return out;
        });
        check(!bad.length, `${m} fits at ${w} x ${hh}${bad.length ? `: ${bad.join(', ')}` : ''}`);
      }
      await pickMode(p, 'last');
      await p.click('.bigplay');
      await seen(p, () => document.querySelector('.botoffer .btn'));
      check(await p.evaluate(() => { const o = document.querySelector('.botoffer .btn').getBoundingClientRect(), panel = document.querySelector('.mpanel').getBoundingClientRect(); return o.bottom <= panel.bottom + 1; }), `the button to fill up with bots is in view at ${w} x ${hh}`);
      await p.close();
    }
  },
};
async function leaveByte() { return (await import('../../shared/src/net/protocol.ts')).C2S.Leave; }

for (const k of run) {
  const t0 = Date.now();
  console.log(`-- ${k}`);
  try { await parts[k](); } catch (e) { check(false, `${k} stopped: ${String(e).split('\n')[0]}`); }
  console.log(`   ${((Date.now() - t0) / 1000).toFixed(1)} s`);
}
const problems = pages.flatMap((p) => p.problems);
check(!problems.length, `no errors in the console ${problems.slice(0, 3).join(' | ')}`);
console.log(failed ? `${failed} FAILED` : 'ALL OK');
await browser.close();
process.exit(failed ? 1 : 0);
