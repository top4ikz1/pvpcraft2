/**
 * Stage 7 on screen: Capture the Flag and BedWars with real pages and pretend players. Parts (all by default):
 *   home    eight ways to play, Quick and Full, the queue, "Only bots"
 *   vote    two arenas and everybody's own kit, and the match opens with that kit
 *   flags   a match with bots: another kit, taking a flag, the display, coming back, scoring, overtime, the last flag, the result
 *   beds    a match with bots: money, the shop by mouse and by key, stars, bridging, breaking a bed, being out, leaving
 *   watch   somebody watches BedWars with four teams, and the result
 *   room    a custom lobby: teams, sizes, things to pick up, start
 *   tools   the owner's tools: beds back, money, jump pads off, sudden death
 *   fit     nothing is cut off at 1366 x 650 and 2560 x 1300: Home, the shop, the kits
 * Needs the dev API (8790) and client (5190). Run: node --experimental-transform-types tests/screens/goals.mjs [part ...]
 * Not at the same time as another test that looks for these modes.
 */
import { mkdirSync } from 'node:fs';
import { chromium } from './browser.mjs';
import { CHROME, Person, openPage, sleep, theOwner } from './crowd.mjs';

const OUT = 'tests/screens/out';
mkdirSync(OUT, { recursive: true });
const run = process.argv.slice(2).length ? process.argv.slice(2) : ['home', 'vote', 'flags', 'beds', 'watch', 'room', 'tools', 'fit'];
let failed = 0;
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) failed++; };
const browser = await chromium.launch({ executablePath: CHROME, headless: true });
const pages = [];
const open = async (nick, o = {}, view = { width: 1366, height: 650 }) => {
  const p = await openPage(browser, await Person.make(nick, { quality: 'low', tips: false, ...o }), view);
  pages.push(p);
  return p;
};
const text = (p, sel) => p.locator(sel).first().textContent();
const seen = (p, f, a, ms = 15000) => p.waitForFunction(f, a, { timeout: ms }).then(() => true, () => false);
const pickMode = (p, m) => p.click(`.mode.m-${m}`);
/** A match with bots on this computer, clicked into and running; the bots stand still until the test says otherwise. */
async function play(p, o, freeze = true) {
  await p.evaluate((o) => { window.__pvp.nav.reset('home'); window.__pvp.nav.go('game', { mode: 'bot', level: 1, kit: 'sword', ...o }); }, o);
  await p.waitForSelector('.gover.on .btn.primary', { timeout: 40000 });
  await sleep(700);
  await p.click('.gover.on .btn.primary');
  await seen(p, () => window.__game.host.duel.phase === 'fight', null, 20000);
  await p.evaluate((f) => {
    const { host, input } = window.__game;
    if (f) host.setDrive('freeze');
    window.__put = (x, y, z, yaw = input.yaw, pitch = input.pitch) => { Object.assign(host.duel.players[0], { x, y, z, vx: 0, vy: 0, vz: 0, fallDistance: 0 }); input.yaw = yaw; input.pitch = pitch; };
  }, freeze);
}
const hold = async (p, key, ms) => { await p.keyboard.down(key); await sleep(ms); await p.keyboard.up(key); };

const parts = {
  async home() {
    const p = await open('Kestrel', { fillBotNow: true });
    check((await p.locator('.mode').count()) === 8, 'eight ways to play');
    await p.keyboard.press('4');
    check(/Capture the Flag/i.test(await text(p, '.mpanel .ph')) && (await p.locator('.gstep').count()) === 3, 'key 4: Capture the Flag, in three steps');
    await p.click('.kslot >> nth=3');
    check((await p.evaluate(() => window.__pvp.settings.s.lastKit)) === 'uhc', 'the kit to start with is one of my own');
    await p.keyboard.press('5');
    check((await p.locator('.bedk.on').count()) === 1 && (await p.locator('.wshow .hs').count()) === 8, 'key 5: BedWars, Quick, eight things in the shop');
    await p.click('[data-kind=bedfull]');
    check((await p.locator('.bedk.on').count()) === 2 && (await p.locator('.wshow .hs').count()) === 17 && /BedWars \+ Full/.test(await text(p, '.bigplay .r')), 'Full as well: seventeen things, PLAY looks for both');
    await p.click('.mtick >> nth=3');
    await p.click('.bigplay');
    check(await seen(p, () => document.querySelectorAll('.qcount').length === 3), 'the wait counts for flags, Quick and Full');
    check(await seen(p, () => document.querySelectorAll('.botoffer .btn').length === 3), 'a button for each to fill up with bots');
    await p.keyboard.press('Escape');
    await p.click('[data-kind=bedfull]');
    await p.click('.optbtn:has-text("Only bots")');
    check(await seen(p, () => window.__game?.host.duel.mode === 'bedquick' && window.__game.host.who.length === 8 && window.__game.host.duel.score.length === 4, null, 40000), 'Only bots: BedWars, four teams of two');
  },

  async vote() {
    const [a, b] = await Promise.all([open('Kestrel', { homeMode: 'ctf', lastKit: 'pot' }), open('Wren', { homeMode: 'ctf', lastKit: 'smp' })]), others = [await (await Person.make('Nova')).connect(), await (await Person.make('Finch')).connect()];
    for (const p of [a, b]) await p.click('.bigplay');
    for (const o of others) o.send({ t: 'queue', kits: ['sword'], modes: ['ctf'], last: '' });
    check((await Promise.all([a, b].map((p) => seen(p, () => !!document.querySelector('.gvote'))))).every(Boolean), 'four people and four bots: the vote opens');
    const v = await Promise.all(others.map((o) => o.see((m) => m.t === 'gvote')));
    check((await a.locator('.gvmap').count()) === 2 && (await a.locator('.gvown .kslot').count()) === 13 && (await a.locator('.gvown .kslot.on').getAttribute('data-kit')) === 'pot', 'two arenas, thirteen kits, mine is picked already');
    await a.keyboard.press('2');
    await a.click('.gvown .kslot[data-kit=uhc]');
    check(await seen(a, () => /UHC/.test(document.querySelector('.gvline b')?.textContent ?? '')) && (await b.locator('.gvown .gvh').count()) === 0, 'key 2 the arena, a click my kit; nobody else sees which');
    check((await a.locator('.gvside').count()) === 2 && /Blue/.test(await text(a, '.gvteams')) && /Red/.test(await text(a, '.gvteams')), 'both teams by name');
    await a.screenshot({ path: `${OUT}/goals-vote.png` });
    others.forEach((o, i) => o.send({ t: 'gcast', id: v[i].id, map: v[i].maps[1], kit: null }));
    await b.click('.gvmap >> nth=1');
    const m = await others[0].see((x) => x.t === 'matched');
    for (const o of others) await o.duel(m.matchId, { fight: false });
    check((await Promise.all([a, b].map((p, i) => seen(p, (kit) => window.__game?.host.state === 'playing' && window.__game.host.kit === kit, ['uhc', 'smp'][i], 40000)))).every(Boolean), 'both are in the match with their own kit');
    check(await seen(a, () => document.querySelectorAll('.gscore .gt').length === 2 && document.querySelectorAll('.gflag').length === 2 && document.querySelectorAll('.cchip').length === 8), 'score, flags and eight heads at the top');
    // A reload in the middle of it.
    await seen(a, () => window.__game.host.duel.phase === 'fight', null, 20000);
    await a.reload();
    check(await seen(a, () => window.__game?.host.state === 'playing' && window.__game.host.kit === 'uhc' && !!window.__game.host.flags, null, 40000), 'a reload: back in, with my kit');
    others.forEach((o) => { o.leaveDuel?.(); o.ws.close(); });
  },

  async flags() {
    const p = await open('Kestrel', { quality: 'medium' }), g = (f, a) => p.evaluate(f, a);
    await play(p, { crowd: 'ctf', map: 'twin_castles', kit: 'mace_spear' });
    check((await g(() => window.__game.host.who.length)) === 8 && (await p.locator('.cmate').count()) === 3, 'four against four');
    await p.keyboard.press('e');
    check((await p.locator('.gshop.kits .wtile').count()) === 13 && (await p.locator('.gptr').isVisible()), 'E: the kits, with a pointer');
    await p.keyboard.press('1');
    check(await seen(p, () => /Next/.test(document.querySelector('.gshop .wtile.kit.on')?.textContent ?? '') && /next time/.test(document.querySelector('.gshop .wnote').textContent), null, 3000), 'key 1: the sword the next time I come back');
    await p.keyboard.press('e');
    check(!(await p.locator('.gshop').isVisible()), 'E again closes it');
    await g(() => window.__game.host.duel.strike(0));
    check(await seen(p, () => /^[1-5]$/.test(document.querySelector('.gback.on b')?.textContent ?? '')), 'knocked out: a count until I am back');
    check((await p.locator('.cchip.wait').count()) === 1 && (await p.locator('.cchip.dead').count()) === 0, 'my head is grey, not crossed out');
    check(await seen(p, () => window.__game.host.duel.players[0].alive && window.__game.host.kit === 'sword' && !document.querySelector('.gback.on'), null, 9000), 'back after 5 s, with the sword');
    // Their flag.
    await g(() => { const f = window.__game.host.duel.goal.stand(1); window.__put(f.x, f.y + 0.1, f.z, 180, 5); });
    check(await seen(p, () => window.__game.host.flags.carries(0) === 1 && document.querySelector('.gcarry.on') && /You have their flag/.test(document.querySelector('.gflags').textContent)), 'I walk onto their flag and have it');
    check(await g(() => window.__game.host.duel.tweak(0).speed === 0.9 && window.__game.host.duel.tweak(0).noWind), '10% slower, no wind charges');
    await p.screenshot({ path: `${OUT}/goals-carry.png` });
    // An enemy with ours: shown to everybody, through walls.
    await g(() => { const d = window.__game.host.duel, s = d.goal.stand(0), i = d.sides.indexOf(1); window.__foe = i; Object.assign(d.players[i], { x: s.x, y: s.y + 0.1, z: s.z }); });
    check(await seen(p, () => document.querySelector('.gflag.bad') && /Get your own flag home first/.test(document.querySelector('.gcarry').textContent)), 'they take ours: the line is red, and mine can not score yet');
    const mark = await g(() => new Promise((r) => requestAnimationFrame(() => { const s = window.__pvp.engine.things.group.children.filter((c) => c.isSprite && c.visible); r(s.map((x) => ({ through: !x.material.depthTest }))); })));
    check(mark.length === 2 && mark.every((x) => x.through), 'a flag over their head and an arrow over my stand, both through walls');
    await g(() => { const s = window.__game.host.duel.goal.stand(0); window.__put(s.x, s.y + 0.1, s.z, 0, 0); });
    await sleep(500);
    check((await g(() => window.__game.host.duel.score[0])) === 0, 'at my stand without my flag at home: no point');
    await g(() => { const d = window.__game.host.duel, s = d.goal.stand(0); Object.assign(d.players[window.__foe], { x: s.x + 3, z: s.z + 3 }); });
    await sleep(200);
    await g(() => window.__game.host.duel.strike(window.__foe));
    check(await seen(p, () => window.__game.host.duel.goal.flags[0].at !== window.__foe), 'knocked out, they drop it');
    await g(() => { const f = window.__game.host.duel.goal.flags[0]; if (f.at === -2) window.__put(f.x, f.y + 0.1, f.z); });
    check(await seen(p, () => window.__game.host.duel.goal.flags[0].at === -1), 'I touch it: home');
    await g(() => { const s = window.__game.host.duel.goal.stand(0); window.__put(s.x, s.y + 0.1, s.z, 0, 0); });
    check(await seen(p, () => document.querySelector('.gscore .t0 .pts')?.textContent === '1' && /BLUE SCORES/.test(document.querySelector('.hbanner.on')?.textContent ?? '')), 'and now it counts: 1, and the screen says it');
    // Overtime, and the end.
    await g(() => { const d = window.__game.host.duel; d.score[1] = 1; d.phaseTicks = 3; });
    check(await seen(p, () => window.__game.host.duel.goal.late && /OVERTIME/.test(document.querySelector('.hbanner.on')?.textContent ?? '')), 'level when the clock runs out: overtime');
    await p.keyboard.down('Tab');
    check(await seen(p, () => document.querySelectorAll('.board.on tbody tr').length === 8 && /Flags/.test(document.querySelector('.board').textContent)), 'Tab: all eight with their flags');
    await p.keyboard.up('Tab');
    await g(() => { const f = window.__game.host.duel.goal.stand(1); window.__put(f.x, f.y + 0.1, f.z, 180, 5); });
    await sleep(400);
    await g(() => { const s = window.__game.host.duel.goal.stand(0); window.__put(s.x, s.y + 0.1, s.z, 0, 0); });
    check(await seen(p, () => /The last flag/.test(document.querySelector('.finalbar .fk')?.textContent ?? '')), 'the last flag plays again, slowed');
    await sleep(900);
    await p.screenshot({ path: `${OUT}/goals-lastflag.png` });
    await p.keyboard.press('Space');
    check(await seen(p, () => document.querySelector('.cres .mvp'), null, 15000), 'the result');
    await sleep(900);
    check((await text(p, '.rbanner .big')) === 'VICTORY' && /2.*-.*1/.test(await text(p, '.rscore')) && /for 2 flags/.test(await text(p, '.mvpf')) && (await p.locator('.ctable tbody tr').count()) === 8, `VICTORY 2 - 1, the formula has the flags: ${await text(p, '.mvpf')}`);
    await p.screenshot({ path: `${OUT}/goals-flags-result.png` });
    const h = await g(async () => (await (await fetch('http://127.0.0.1:8790/api/history', { headers: { authorization: `Bearer ${localStorage.getItem('pvp2.token')}` } })).json()).rows[0]);
    check(h?.mode === 'ctf' && h.won && h.caps === 2 && h.kit === 'sword', `it is in the history (${JSON.stringify({ mode: h?.mode, score: h?.score, caps: h?.caps })})`);
    await p.keyboard.press('r');
    check(await seen(p, () => window.__game?.host.duel.mode === 'ctf' && window.__game.host.who.length === 8 && window.__game.host.duel.phase === 'countdown', null, 30000), 'R: the same bots again');
  },

  async beds() {
    const p = await open('Kestrel', { quality: 'medium' }), g = (f, a) => p.evaluate(f, a);
    await play(p, { crowd: 'bedfull', map: 'sky_archipelago' });
    check((await p.locator('.gscore .bedt').count()) === 4 && (await p.locator('.gscore .bedt.t0.own').count()) === 1, 'four beds at the top, mine marked');
    check(await seen(p, () => Number(document.querySelector('.gpurse .iron b')?.textContent) >= 2 && document.querySelector('.gshopk.on')), 'iron comes by itself, and E opens the shop here');
    await p.keyboard.press('e');
    check((await p.locator('.wfavs .wtile').count()) === 6 && (await p.locator('.wcols .wtile').count()) === 17, 'the big shop: six stars and seventeen things');
    check(/more iron/.test((await p.locator('.wcols [data-buy=tough]').locator('..').getAttribute('title')) ?? ''), 'what I can not pay says how much is missing');
    await g(() => window.__game.host.duel.goal.gift(0, 60));
    await p.keyboard.press('1');
    check(await seen(p, () => window.__game.host.duel.players[0].inv[1].id === 'wool' && window.__game.host.duel.players[0].inv[1].n === 16), 'key 1 buys what is starred first: 16 wool');
    // With the mouse: the panel has its own pointer.
    const at = async (sel) => { const b = await p.locator(sel).first().boundingBox(), c = await g(() => { const m = /translate\(([\d.]+)px, ([\d.]+)px\)/.exec(document.querySelector('.gptr').style.transform); return [Number(m[1]), Number(m[2])]; }); await g(([x, y]) => { for (let k = 0; k < 4; k++) document.dispatchEvent(new MouseEvent('mousemove', { movementX: x / 4, movementY: y / 4, bubbles: true })); }, [b.x + b.width / 2 - c[0], b.y + b.height / 2 - c[1]]); };
    await at('.wcols [data-buy=pearl]');
    check((await p.locator('.wcols [data-buy=pearl].hov').count()) === 1, 'the pointer lights up what it is on');
    await p.mouse.down(); await p.mouse.up();
    check(await seen(p, () => window.__game.host.duel.players[0].inv.some((x) => x.id === 'pearl')), 'one click: an ender pearl');
    await p.mouse.down({ button: 'right' }); await p.mouse.up({ button: 'right' });
    check(await seen(p, () => /Six stars/.test(document.querySelector('.wnote').textContent), null, 3000), 'a seventh star: it says six are the most');
    await at('.wfavs [data-buy=tnt]');
    await p.mouse.down({ button: 'right' }); await p.mouse.up({ button: 'right' });
    check(await seen(p, () => document.querySelectorAll('.wfavs .wtile').length === 5 && !window.__pvp.settings.s.shopFavs.includes('tnt'), null, 3000), 'a right click takes a star away');
    for (const id of ['sword', 'sword', 'armor', 'slow', 'sharp']) { await at(`.wcols [data-buy=${id}]`); await p.mouse.down(); await p.mouse.up(); await sleep(130); }
    check(await seen(p, () => { const { goal, players } = window.__game.host.duel; return goal.purse[0].sword === 2 && players[0].inv[0].id === 'iron_sword' && players[0].armor === 'chain' && goal.team[0].slow === 1 && goal.team[0].sharp === 1; }, null, 3000), 'two better swords, chain armor, a trap, sharper swords');
    check(await seen(p, () => document.querySelectorAll('.gups span').length === 2, null, 3000), 'what the team has is shown by the money');
    await p.screenshot({ path: `${OUT}/goals-shop.png` });
    await p.keyboard.press('e');
    // Bridging: off the island, one button held.
    await g(() => { const d = window.__game.host.duel, b = d.goal.bases[0].spawns[0], w = d.world; const p = d.players[0]; p.inv[1].n = 60; let x = b.x, z = b.z, y = b.y; for (let k = 0; k < 60 && w.solid(Math.floor(x), y - 1, Math.floor(z)); k++) z += 1; window.__edge = { x, y, z: z - 1.5 }; window.__put(x, y + 0.05, z - 1.5, 0, 20); window.__game.input.slot = 1; });
    const start = await g(() => window.__game.host.duel.players[0].z);
    await p.keyboard.down('c');
    await hold(p, 'w', 2600);
    await p.keyboard.up('c');
    const now = await g(() => ({ z: window.__game.host.duel.players[0].z, y: window.__game.host.duel.players[0].y, y0: window.__edge.y, n: window.__game.host.duel.players[0].inv[1].n, on: window.__game.host.duel.players[0].onGround }));
    check(now.z - start > 5 && Math.abs(now.y - now.y0) < 0.6 && now.n < 57 && now.on, `C held and walking: ${(now.z - start).toFixed(1)} blocks out over nothing on ${60 - now.n} blocks`);
    await p.screenshot({ path: `${OUT}/goals-bridge.png` });
    // Their bed, with the left button held.
    await g(() => { const d = window.__game.host.duel, b = d.goal.bases[1].bed; window.__put(b.x + 0.5 - b.dx * 1.9, b.y + 0.1, b.z + 0.5 - b.dz * 1.9, (Math.atan2(-b.dx, b.dz) * 180) / Math.PI, 42); window.__game.input.slot = 0; });
    await sleep(300);
    await p.mouse.down();
    check(await seen(p, () => !window.__game.host.beds.beds[1], null, 5000), 'the left button held on their bed breaks it');
    await p.mouse.up();
    check(await seen(p, () => document.querySelector('.bedt.t1.nobed') && [...document.querySelectorAll('.cko.big')].some((x) => /broke the bed of\s*Red/.test(x.textContent))), 'the top shows how many are left, the list at the right who did it');
    await p.screenshot({ path: `${OUT}/goals-bed.png` });
    // The pearl's line.
    await g(() => { const d = window.__game.host.duel, i = d.players[0].inv.findIndex((x) => x.id === 'pearl'), b = d.goal.bases[0].spawns[0]; window.__game.input.slot = i; window.__put(b.x, b.y + 0.1, b.z, b.yaw, 14); });
    check(await seen(p, () => window.__pvp.engine.dynamic.children.some((c) => c.isPoints && c.visible && c.material.size === 10)), 'an ender pearl in hand: the line shows where it goes');
    // Out for good.
    await g(() => { const { host } = window.__game; host.duel.goal.broken(0, 3); });
    check(await seen(p, () => /YOUR BED IS GONE/.test(document.querySelector('.hbanner.on')?.textContent ?? '')), 'my bed is broken: the screen says it');
    await g(() => window.__game.host.duel.strike(0));
    check(await seen(p, () => /YOU ARE OUT/.test(document.querySelector('.gback.gone')?.textContent ?? '') && document.querySelector('.cout.on')), 'knocked out for good: I watch my team mate');
    await p.screenshot({ path: `${OUT}/goals-out.png` });
    await g(() => document.exitPointerLock());
    await p.click('.gcard .btn:has-text("Leave, it still counts")');
    check(await seen(p, () => document.querySelector('.cres .rplace')), 'I can go: the result, with my place');
    await sleep(700);
    check((await text(p, '.rbanner .big')) === 'DEFEAT' && /4th of 4/.test(await text(p, '.rbanner')) && (await p.locator('.rpl').count()) === 4, `the banner: ${(await text(p, '.rbanner .small')).trim()}`);
    const h = await g(async () => (await (await fetch('http://127.0.0.1:8790/api/history', { headers: { authorization: `Bearer ${localStorage.getItem('pvp2.token')}` } })).json()).rows[0]);
    check(h?.mode === 'bedfull' && !h.won && h.place === 4 && h.beds === 1, `it is in the history (${JSON.stringify({ mode: h?.mode, place: h?.place, beds: h?.beds })})`);
    await g(() => { window.__pvp.nav.go('profile'); });
    check(await seen(p, () => /4th/.test(document.querySelector('.match .sc')?.textContent ?? '') && /1 bed/.test(document.querySelector('.match')?.textContent ?? '')), 'and in my profile: 4th, one bed');
  },

  async watch() {
    const two = await Promise.all(['Nova', 'Finch'].map(async (n) => (await Person.make(n)).connect()));
    for (const o of two) o.send({ t: 'queue', kits: ['sword'], modes: ['bedquick'], last: '' });
    await sleep(200);
    two[0].send({ t: 'fill', mode: 'bedquick', level: 1 });
    const v = await Promise.all(two.map((o) => o.see((m) => m.t === 'gvote')));
    two.forEach((o, i) => o.send({ t: 'gcast', id: v[i].id, map: v[i].maps[0], kit: null }));
    const m = await two[0].see((x) => x.t === 'matched');
    for (const o of two) await o.duel(m.matchId);
    const w = await open('Kestrel');
    check(await seen(w, (id) => window.__pvp.lobby.live.some((l) => l.id === id && l.mode === 'bedquick'), m.matchId), 'the live list has it');
    await w.evaluate(() => window.__pvp.nav.reset('home', { mode: 'custom' }));
    await w.click(`[data-live="${m.matchId}"] .btn`);
    check(await seen(w, () => window.__watch?.host.state === 'playing' && document.querySelectorAll('.wp.small').length === 8 && document.querySelectorAll('.wtop .bedt').length === 4 && window.__watch.host.duel.phase === 'fight', null, 40000), 'watching: eight players in four colors, four beds');
    await sleep(2500);
    await w.keyboard.press('3');
    await sleep(700);
    await w.screenshot({ path: `${OUT}/goals-watch.png` });
    check(await w.evaluate(() => window.__watch.host.beds.purse.every((x) => !x.iron)), "nobody's money is told to somebody who watches");
    for (const o of two) { o.leaveDuel?.(); o.ws.close(); }
  },

  async room() {
    const p = await open('Kestrel', { lobbyOpen: false });
    await p.evaluate(() => window.__pvp.nav.reset('home', { mode: 'custom' }));
    await sleep(400);
    await p.click('.bigplay');
    await p.waitForSelector('.rmodes', { timeout: 10000 });
    await p.click('.rmodes [data-mode=bed]');
    check(await seen(p, () => document.querySelectorAll('.gteam').length === 4 && document.querySelectorAll('.gseat').length === 8), 'BedWars: four teams of two');
    await p.click('[data-teams="3"]');
    await p.click('[data-per="4"]');
    check(await seen(p, () => document.querySelectorAll('.gteam').length === 3 && document.querySelectorAll('.gseat').length === 12), 'three teams of four');
    await p.click('[data-size=bedfull]');
    check(await seen(p, () => document.querySelectorAll('.rshop .hs').length === 17), 'Full: the big shop');
    await p.click('.rmodes [data-mode=ctf]');
    check(await seen(p, () => document.querySelectorAll('.gteam').length === 2 && document.querySelectorAll('.gseat').length === 8), 'Flags: two teams of four');
    await p.click('[data-per="2"]');
    await p.click('.rsetup .kslot >> nth=5');
    check(await seen(p, () => /Your kit: SMP/i.test(document.querySelector('.rsetup .ph h3').textContent)), 'my own kit');
    await seen(p, () => document.querySelectorAll('.gseat').length === 4);
    await p.click('.gmid .btn:has-text("Fill")');
    await seen(p, () => document.querySelectorAll('.gseat.isbot').length === 3);
    await p.click('.rmap');
    await p.click('.mapcard:has-text("Big Top")');
    await p.click('.cbtab[data-tab=rules]');
    await p.click('[data-tool=pickups] .toggle');
    await p.click('.pop .btn:has-text("Use this")');
    await seen(p, () => /Big Top/.test(document.querySelector('.rmap').textContent));
    await sleep(300);
    await p.click('.bigplay');
    check(await seen(p, () => window.__game?.host.kind === 'online' && window.__game.host.state === 'playing' && window.__game.host.duel.map.id === 'big_top' && window.__game.host.who.length === 4 && window.__game.host.duel.pickups.length > 0, null, 40000), 'START: the server runs it, with things to pick up');
    check(await seen(p, () => window.__game.host.kit === 'smp'), 'and I have my kit');
  },

  async tools() {
    const p = await openPage(browser, await theOwner('Kestrel', { quality: 'low', tips: false }));
    pages.push(p);
    const g = (f, a) => p.evaluate(f, a), row = (id) => `.mrow[data-tool="${id}"]`, cat = (c) => p.click(`.mmcats [data-page="${c}"]`), menu = async () => { await p.keyboard.press('ShiftRight'); await p.waitForSelector('.gover.mods .mm'); };
    await play(p, { crowd: 'bedquick', map: 'bath_time' });
    await g(() => window.__game.host.duel.goal.broken(2, 0));
    await menu();
    await cat('match');
    check((await p.locator(row('shrink')).count()) === 0 && (await p.locator(row('score')).count()) === 0 && (await p.locator(row('teams')).count()) === 0, 'no ring, score or team swap where there is none');
    await p.click(`${row('goals')} .mc .btn`);
    check(await g(() => window.__game.host.beds.beds.every(Boolean)), 'Beds back');
    await p.click(`${row('money')} .mc .btn`);
    check((await g(() => window.__game.host.beds.purse[0].gem)) >= 20, 'Money for me');
    const clock = await g(() => window.__game.host.duel.phaseTicks);
    await p.click(`${row('addtime')} .mc .btn`);
    check((await g(() => window.__game.host.duel.phaseTicks)) === clock + 600, 'Add time: 30 s more');
    await p.click(`${row('sudden')} .mc .btn`);
    await p.screenshot({ path: `${OUT}/goals-tools.png` });
    await p.keyboard.press('ShiftRight');
    await p.waitForTimeout(300);
    if (await p.locator('.gover.on .resume').count()) await p.click('.gover.on .resume');
    check(await seen(p, () => window.__game.host.duel.goal.late && window.__game.host.beds.beds.every((x) => !x)), 'Sudden death: every bed is gone');
    await play(p, { crowd: 'ctf', map: 'big_top' });
    await menu();
    await cat('match');
    await p.click(`${row('pads')} .toggle`);
    check(await g(() => !window.__game.host.duel.mods.pads && window.__game.host.duel.tweak(0).noPads), 'Jump pads off');
    check((await p.locator(row('money')).count()) === 0, 'no money in Capture the Flag');
  },

  async fit() {
    for (const [w, hh] of [[1366, 650], [2560, 1300]]) {
      const p = await open('Kestrel', {}, { width: w, height: hh });
      for (const m of ['ctf', 'bed']) {
        await pickMode(p, m);
        if (m === 'bed' && !(await p.locator('[data-kind=bedfull].on').count())) await p.click('[data-kind=bedfull]');
        await sleep(250);
        const bad = await p.evaluate(() => {
          const out = [], play = document.querySelector('.bigplay').getBoundingClientRect(), panel = document.querySelector('.mpanel').getBoundingClientRect(), bots = document.querySelector('.mpanel .optbtn').getBoundingClientRect();
          if (document.scrollingElement.scrollWidth > innerWidth + 1) out.push('the page is wider than the window');
          if (play.bottom > innerHeight) out.push('PLAY is below the window');
          if (bots.bottom > panel.bottom) out.push('the bots are below the panel');
          for (const e of document.querySelectorAll('.mode b, .mode .tx > span, .bigplay b, .bigplay .r span, .bedk b, .gstep b')) if (e.scrollWidth > e.clientWidth + 1 && e.clientWidth) out.push(`cut: ${e.textContent}`);
          return out;
        });
        check(!bad.length, `${m} fits at ${w} x ${hh}${bad.length ? `: ${bad.join(', ')}` : ''}`);
      }
      for (const [o, name] of [[{ crowd: 'bedfull', map: 'bath_time' }, 'the big shop'], [{ crowd: 'bedquick', map: 'bath_time' }, 'the small shop'], [{ crowd: 'ctf', map: 'big_top' }, 'the kits']]) {
        await play(p, o);
        await p.keyboard.press('e');
        await sleep(300);
        const bad = await p.evaluate(() => {
          const out = [], s = document.querySelector('.gshop'), b = s.getBoundingClientRect();
          if (b.top < 0 || b.bottom > innerHeight || b.left < 0 || b.right > innerWidth) out.push('outside the window');
          if (s.scrollHeight > s.clientHeight + 1) out.push(`${s.scrollHeight - s.clientHeight} px too high`);
          for (const e of s.querySelectorAll('.wtx b, .wprice, .phsub')) if (e.scrollWidth > e.clientWidth + 1 && e.clientWidth) out.push(`cut: ${e.textContent}`);
          return out;
        });
        check(!bad.length, `${name} fits at ${w} x ${hh}${bad.length ? `: ${bad.join(', ')}` : ''}`);
        await p.screenshot({ path: `${OUT}/goals-${o.crowd}-${w}.png` });
      }
      await p.close();
    }
  },
};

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
