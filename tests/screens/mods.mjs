/**
 * The owner's mod menu in a bot duel (stage 5; spec section 42): every tool is used the way the owner does it, with
 * clicks and keys, and the duel is read to see that it did what its line says. Online and while watching: mods-online.mjs.
 *
 * Needs the dev API (8790) and dev client (5190). Run: node --experimental-transform-types tests/screens/mods.mjs
 * Screenshots: tests/screens/out/mods-*.png
 */
import { mkdirSync } from 'node:fs';
import { chromium } from './browser.mjs';
import { CHROME, call, openPage, sleep, theOwner } from './crowd.mjs';

const OUT = 'tests/screens/out';
mkdirSync(OUT, { recursive: true });
let bad = 0;
const check = (ok, what) => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); };

const me = await theOwner('Kestrel', { slowMo: 0 });
const browser = await chromium.launch({ executablePath: CHROME, headless: true });
const page = await openPage(browser, me);
const shot = (n) => page.screenshot({ path: `${OUT}/mods-${n}.png` });
const wait = (f, a = null, ms = 8000) => page.waitForFunction(f, a, { timeout: ms }).then(() => true, () => false);
const duel = (f, a) => page.evaluate(`(${f})(window.__game.host.duel, window.__game, ${JSON.stringify(a ?? null)})`);
const isOpen = () => page.evaluate(() => !!document.querySelector('.gover.mods .mm'));
const key = (k = 'ShiftRight') => page.keyboard.press(k);
const open = async () => { if (!(await isOpen())) await key(); await page.waitForSelector('.gover.mods .mm'); };
const close = async () => { if (await isOpen()) await key(); await wait(() => window.__game.input.locked && !window.__game.host.paused); };
const row = (id, inner = '') => `.mrow[data-tool="${id}"] ${inner}`;
const cat = async (c) => { await open(); await page.click(`.mmcats [data-page="${c}"]`); };
const who = async (w) => { await open(); await page.click(`.mmwho [data-who="${w}"]`); };
const flip = async (c, id) => { await cat(c); await page.click(row(id, '.toggle')); };
const press = async (c, id) => { await cat(c); await page.click(row(id, '.mc .btn')); };
const panel = async (c, id) => { await cat(c); if (!(await page.locator(row(id, '.mbody')).count())) await page.click(row(id, '.mc .btn')); };
const drag = async (c, id, share) => { await cat(c); const b = await page.locator(row(id, '.range')).boundingBox(); await page.mouse.click(b.x + 9 + (b.width - 18) * share, b.y + b.height / 2); await sleep(160); };
const allOff = async () => { await open(); if (await page.locator('.mmtop .btn:has-text("All off")').isEnabled()) await page.click('.mmtop .btn:has-text("All off")'); };
const chips = () => page.evaluate(() => [...document.querySelectorAll('.mchip span')].map((e) => e.textContent));
const hold = async (k, ms) => { await page.keyboard.down(k); await sleep(ms); await page.keyboard.up(k); };
const at = (i) => duel((d, g, n) => { const p = d.players[n]; return { x: p.x, y: p.y, z: p.z, hp: p.health, alive: p.alive, kit: p.kit }; }, i);
const far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const spawn = () => duel((d, g) => g.host.mod({ do: 'restart' }));

async function start() {
  await page.evaluate((bot) => { window.__pvp.nav.reset('home'); window.__pvp.nav.go('game', { mode: 'bot', level: 0, bot, kit: 'smp', map: 'petal_garden' }); }, 'maple');
  await page.waitForSelector('.gover.on .btn.primary', { timeout: 20000 });
  await page.click('.gover.on .btn.primary');
  await page.waitForFunction(() => window.__game?.host.duel.phase === 'fight', null, { timeout: 25000 });
}

const PARTS = {
  async menu() {
    await key();
    check(await isOpen() && await duel((d, g) => g.host.paused && !g.input.locked), 'Right Shift opens the menu, the mouse is free and the bot waits');
    check(await page.evaluate(() => [...document.querySelectorAll('.mmcats [data-page]')].length === 10), 'eight groups, favorites and saved sets');
    await page.fill('.mmtop .field', 'gravity');
    check(await page.evaluate(() => [...document.querySelectorAll('.mmrows .mrow')].map((r) => r.dataset.tool).join() === 'gravity'), 'the search finds a tool');
    await page.keyboard.press('Escape');
    check(!(await isOpen()) && await wait(() => window.__game.input.locked), 'Esc goes straight back to the duel');
    await open();
    await page.fill('.mmtop .field', '');
    await key('KeyW');
    // Every switch: on, a chip at the top, the chip turns it off again.
    let n = 0;
    for (const c of ['move', 'player', 'combat', 'bots', 'match', 'world', 'camera']) {
      await cat(c);
      for (const id of await page.evaluate(() => [...document.querySelectorAll('.mmrows .mrow')].filter((r) => r.querySelector('.toggle')).map((r) => r.dataset.tool))) {
        await page.click(row(id, '.toggle'));
        const on = await page.evaluate((i) => document.querySelector(`.mrow[data-tool="${i}"]`).classList.contains('on') && document.querySelectorAll('.mchip').length === 1, id);
        await page.click('.mchip');
        const off = await page.evaluate((i) => !document.querySelector(`.mrow[data-tool="${i}"] .toggle.on`) && !document.querySelector('.mchip'), id);
        n++;
        if (!on || !off) check(false, `${id}: ${on ? '' : 'does not turn on'} ${off ? '' : 'does not turn off'}`);
      }
    }
    check(n >= 20, `${n} switches go on, show at the top and go off there`);
    // Keys and favorites.
    await cat('move');
    await page.click(row('fly', '.mkey'));
    await key('KeyW');
    check(await page.evaluate(() => /already does something/.test(document.body.textContent)) && await page.locator('.mkey.wait').count() === 1, 'a key the game uses is refused with the reason');
    await key('KeyG');
    check(await page.evaluate(() => document.querySelector('.mrow[data-tool="fly"] .mkey').textContent) === 'G', 'G is now the key for Fly');
    await page.click(row('noclip', '.mstar'));
    await page.click('.mmcats [data-page="fav"]');
    check(await page.locator(row('noclip')).count() === 1, 'a star puts a tool under Favorites');
    await page.click(row('noclip', '.mstar'));
    check(await page.locator(row('noclip')).count() === 0, 'and takes it off again');
    await close();
    await key('KeyG');
    check(await duel((d) => d.mods.who[0].fly) && await page.evaluate(() => document.querySelector('.modsay.on')?.textContent) === 'Fly on', 'in the duel G turns Fly on and says so');
    await key('KeyG');
    check(await duel((d) => !d.mods.who[0].fly), 'and off');
  },
  async move() {
    await flip('bots', 'freeze');
    await close();
    const run = async (ms = 700) => { await spawn(); await duel((d) => { d.phase = 'fight'; d.phaseTicks = 0; }); await sleep(250); const a = await at(0); await hold('w', ms); return far(a, await at(0)); };
    const normal = await run();
    await drag('move', 'speed', (2 - 0.1) / 7.9);
    const v = await duel((d) => d.mods.who[0].speed);
    await close();
    const fast = await run();
    check(v > 1.7 && v < 2.3 && fast > normal * 1.5, `Speed ${v}: ${fast.toFixed(1)} blocks instead of ${normal.toFixed(1)}`);
    await cat('move');
    await page.click(row('speed', '.mback'));
    check(await duel((d) => d.mods.who[0].speed) === 1, 'the arrow next to it puts Speed back');
    await page.click(row('speed', '.chipbtn:has-text("Speed II")'));
    check(await duel((d) => d.mods.who[0].speed) === 1.4, 'Speed II is 140%');
    await page.click(row('speed', '.chipbtn:has-text("Speed II")'));
    // Jumping and gravity: the highest point of one jump.
    const top = async () => { await close(); await sleep(400); const y = (await at(0)).y; await page.keyboard.press('Space', { delay: 60 }); let m = 0; for (const e = Date.now() + 1300; Date.now() < e; await sleep(25)) m = Math.max(m, (await at(0)).y - y); return m; };
    await spawn();
    await duel((d) => { d.phase = 'fight'; d.phaseTicks = 0; });
    const j1 = await top();
    await drag('move', 'jump', (2 - 0.1) / 5.9);
    const j2 = await top();
    await allOff();
    await drag('move', 'gravity', 0.5 / 4);
    const j3 = await top();
    check(j1 > 1.1 && j1 < 1.4 && j2 > j1 * 2 && j3 > j1 * 1.5, `a jump is ${j1.toFixed(2)} high, ${j2.toFixed(2)} with double strength, ${j3.toFixed(2)} with half gravity`);
    await allOff();
    await flip('move', 'fly');
    await close();
    const y0 = (await at(0)).y;
    await hold('Space', 500);
    const y1 = (await at(0)).y;
    await sleep(500);
    check(y1 > y0 + 1.5 && Math.abs((await at(0)).y - y1) < 0.6, `Fly: ${(y1 - y0).toFixed(1)} up and it stays there`);
    await hold('Shift', 400);
    check((await at(0)).y < y1 - 0.5, 'and sneak goes down');
    await allOff();
    await flip('move', 'noclip');
    await close();
    await duel((d, g) => { g.input.pitch = 60; });
    await hold('Shift', 900);
    const s = await at(0);
    check(await duel((d) => { const p = d.players[0]; return d.world.solid(Math.floor(p.x), Math.floor(p.y + 1), Math.floor(p.z)); }), `No clip goes into the ground (y ${s.y.toFixed(1)})`);
    await allOff();
    check((await at(0)).y > s.y, 'and turning it off lifts you out');
    await spawn();
    // Teleports.
    await press('move', 'tpthem');
    check(far(await at(0), await at(1)) < 0.1, 'Go to them');
    await spawn();
    const [a, b] = [await at(0), await at(1)];
    await press('move', 'swap');
    check(far(await at(0), b) < 0.1 && far(await at(1), a) < 0.1, 'Swap places');
    await press('move', 'tphere');
    check(far(await at(1), b) < 0.1, 'Bring them');
    await close();
    await duel((d, g) => { g.input.pitch = 35; });
    await sleep(120);
    const w0 = await at(0);
    await press('move', 'tplook');
    const w1 = await at(0);
    check(far(w0, w1) > 0.8 && far(w0, w1) < 6, `Go there: ${far(w0, w1).toFixed(1)} blocks to where I look`);
    await panel('move', 'spots');
    while (await page.locator(row('spots', '.btn:has-text("Delete")')).count()) await page.locator(row('spots', '.btn:has-text("Delete")')).first().click();
    await page.fill(row('spots', '.field'), 'Bridge');
    await page.click(row('spots', '.btn:has-text("Save where I am")'));
    check(/Bridge/.test(await page.textContent(row('spots', '.mbody'))), 'a spot is saved under its name');
    await spawn();
    await page.click(row('spots', '.btn:has-text("Go")'));
    check(far(await at(0), w1) < 0.1, 'and Go takes me back there');
    await page.click(row('spots', '.btn:has-text("Delete")'));
    check(!/Bridge/.test(await page.textContent(row('spots', '.mbody'))), 'and Delete removes it');
    await allOff();
  },
  async player() {
    await close();
    await wait(() => window.__game.host.duel.phase === 'fight', null, 12000);
    await flip('bots', 'freeze');
    await cat('player');
    await duel((d) => { d.players[0].health = 5; d.players[0].arrows = 0; d.players[0].shieldCd = 80; });
    await page.click(row('heal', '.mc .btn'));
    check((await at(0)).hp === 20, 'Heal: 20 health');
    await page.click(row('refill', '.mc .btn'));
    check(await duel((d) => d.players[0].shieldCd === 0 && d.players[0].inv.every((x) => !x.id || x.n > 0)), 'Refill: the kit and the cooldowns');
    await panel('player', 'kit');
    await page.locator(row('kit', '.mbody button')).nth(1).click();
    check(await duel((d) => d.players[0].kit) === 'axe_shield', 'Switch kit: Axe in the middle of the round');
    await sleep(350);
    await page.screenshot({ path: `${OUT}/mods-kit.png` });
    await panel('player', 'item');
    await page.click('.mitem:has-text("Mace")');
    check(await duel((d) => d.players[0].inv.some((x) => x.id === 'mace')), 'Give an item: a mace in the hotbar');
    await who('them');
    await cat('player');
    await page.click(row('god', '.toggle'));
    check(await duel((d) => d.mods.who[1].god && !d.mods.who[0].god) && (await chips()).join().includes('God mode, '), 'the switch at the top picks who it works on');
    // God mode against a real hit, then without it.
    const hit = async () => {
      await duel((d, g) => { g.host.mod({ do: 'tp', who: 0, x: d.players[1].x, y: d.players[1].y, z: d.players[1].z + 2 }); d.players[1].health = 20; g.input.yaw = 180; g.input.pitch = 5; });
      await close();
      await sleep(900);
      await duel((d) => { d.players[1].protectedTicks = 0; });
      await page.mouse.down();
      await sleep(60);
      await page.mouse.up();
      await sleep(250);
      if (process.env.DBG) console.log(JSON.stringify(await duel((d, g) => ({ ph: d.phase, a: [d.players[0].x, d.players[0].y, d.players[0].z, d.players[0].yaw, d.players[0].pitch], b: [d.players[1].x, d.players[1].y, d.players[1].z, d.players[1].alive], sw: d.stats[0].swings, l: g.input.locked, bm: g.tools.own }))));
      return 20 - (await at(1)).hp;
    };
    const none = await hit();
    await allOff();
    await flip('bots', 'freeze');
    const some = await hit();
    check(none === 0 && some > 0, `God mode: a hit does ${none}, without it ${some.toFixed(1)}`);
    // Endless items and no cooldowns.
    await who('me');
    await flip('player', 'endless');
    await flip('player', 'quick');
    await panel('player', 'kit');
    await page.locator(row('kit', '.mbody button')).nth(5).click();
    await allOff();
    await open();
    check(await duel((d) => !d.mods.who[0].endless && !d.mods.who[0].quick), 'All off');
    await who('them');
    await press('player', 'kill');
    await close();
    check(await wait(() => window.__game.host.duel.score[0] === 1, null, 4000), 'End their life gives me the round');
    await who('me');
  },
  async combat() {
    await close();
    await wait(() => window.__game.host.duel.phase === 'fight', null, 12000);
    await who('me');
    await flip('bots', 'freeze');
    await flip('combat', 'hitboxes');
    await flip('combat', 'lab');
    await flip('combat', 'arrows');
    await flip('combat', 'reach');
    await flip('combat', 'hitlog');
    await drag('combat', 'damage', 0.3);
    await drag('combat', 'knockback', 0.2);
    const m = await duel((d) => ({ dmg: d.mods.damage, kb: d.mods.knockback, lab: d.mods.lab }));
    check(m.dmg > 2 && m.kb > 1.5 && m.lab, `Damage ${m.dmg * 100}%, knockback ${m.kb * 100}%`);
    await duel((d, g) => { g.host.mod({ do: 'tp', who: 0, x: d.players[1].x, y: d.players[1].y, z: d.players[1].z + 2.4 }); g.host.mod({ do: 'heal', who: 2 }); g.host.mod({ do: 'set', key: 'god', who: 1, v: false }); g.input.yaw = 180; g.input.pitch = 8; });
    await close();
    await sleep(900);
    check(/of 3 blocks/.test(await page.textContent('.mreach')) && await page.evaluate(() => document.querySelector('.mreach').classList.contains('ok')), `the reach line says ${await page.textContent('.mreach')}`);
    await duel((d) => { d.players[1].protectedTicks = 0; });
    await page.mouse.down();
    await sleep(60);
    await page.mouse.up();
    await sleep(120);
    await shot('combat');
    const lab = await page.textContent('.mlab'), log = await page.textContent('.mhlog');
    check(/You hit/.test(lab) && /Charge 100%/.test(lab) && /Armor/.test(lab) && /Your damage tool/.test(lab) && /pushed/.test(lab), 'the breakdown shows charge, armor, the damage tool and the push');
    check(/Hit at/.test(log) && /Hit \d/.test(log), 'the hit log has my swing and what came of it');
    await allOff();
    check(await page.evaluate(() => [...document.querySelectorAll('.mdock > div')].every((e) => e.hidden)), 'All off puts the boxes away');
  },
  async bots() {
    await cat('bots');
    await page.click(row('botlevel', '.seg button:has-text("Pro")'));
    await page.click(row('botstyle', '.seg button:has-text("Rusher")'));
    check(await duel((d, g) => g.host.botLevel === 3 && g.host.botStyle === 'rusher') && (await chips()).length === 2, 'Level Pro and Rusher, both shown at the top (' + (await chips()).join(' / ') + ')');
    await panel('bots', 'botkit');
    await page.locator(row('botkit', '.mbody button')).nth(0).click();
    check(await duel((d) => d.players[1].kit === 'sword'), 'the bot gets another kit');
    await page.click(row('plan', '.toggle'));
    await duel((d, g) => { g.host.mod({ do: 'set', key: 'god', who: 2, v: true }); g.host.mod({ do: 'tp', who: 0, x: d.players[1].x, y: d.players[1].y, z: d.players[1].z + 5 }); g.input.yaw = 180; g.input.pitch = 0; });
    await close();
    await sleep(500);
    const plans = new Set();
    for (let i = 0; i < 24; i++) { await duel((d, g) => { const a = d.players[0], b = d.players[1]; g.input.yaw = (-Math.atan2(b.x - a.x, b.z - a.z) * 180) / Math.PI; }); plans.add(await page.evaluate(() => document.querySelector('.mplan.on')?.textContent ?? '')); await sleep(80); if (i === 3) await shot('plan'); }
    check([...plans].filter(Boolean).length >= 1, `its plan over its head: ${[...plans].filter(Boolean).join(' / ')}`);
    const drill = async (id, ms = 1500) => {
      await flip('bots', id);
      await duel((d, g) => { g.host.mod({ do: 'restart' }); d.phase = 'fight'; d.phaseTicks = 0; });
      await close();
      await sleep(200);
      const seen = [];
      for (const e = Date.now() + ms; Date.now() < e; await sleep(50)) seen.push(await duel((d) => ({ x: d.players[1].x, y: d.players[1].y, z: d.players[1].z, using: d.players[1].using, sw: d.stats[1].swings })));
      return seen;
    };
    const span = (l) => Math.max(...l.map((s) => far(s, l[0])));
    const sw0 = await duel((d) => d.stats[1].swings), fr = await drill('freeze', 900);
    check(span(fr) < 0.05, 'Freeze: it stands still');
    const bl = await drill('blockbot', 900);
    check(bl.at(-1).using === 'shield' || bl.at(-1).using === 'block', `Only block: its shield is up (${bl.at(-1).using})`);
    const st = await drill('strafebot', 2500);
    check(span(st) > 1 && st.at(-1).sw === st[0].sw, `Only strafe: it moves ${span(st).toFixed(1)} blocks and never swings`);
    await flip('bots', 'copy');
    await duel((d, g) => { g.host.mod({ do: 'restart' }); d.phase = 'fight'; d.phaseTicks = 0; });
    await close();
    await sleep(200);
    const c0 = await at(1), m0 = await at(0);
    await hold('d', 500);
    check(far(c0, await at(1)) > 1 && Math.abs(far(c0, await at(1)) - far(m0, await at(0))) < 1, 'Copy my moves: it walks when I walk');
    check(await duel((d, g) => g.host.drive) === 'copy' && await page.evaluate(() => !window.__game.tools.isOn({ id: 'freeze', kind: 'switch', cat: 'bots' })), 'one drill at a time');
    await allOff();
    check(await duel((d, g) => g.host.drive === 'bot' && g.host.botLevel === 0 && !d.mods.who[0].god), 'All off gives the bot its own head and level back');
  },
  async match() {
    await flip('bots', 'freeze');
    await flip('match', 'paused');
    await close();
    const p0 = await at(0);
    await hold('w', 400);
    check(far(p0, await at(0)) < 0.05 && /PAUSED/.test(await page.evaluate(() => document.querySelector('.hud')?.textContent ?? '')), 'Pause: nobody moves and everybody reads it');
    await shot('paused');
    await flip('match', 'paused');
    await close();
    const ticks = async (ms) => { const a = await duel((d) => d.tick); await sleep(ms); return (await duel((d) => d.tick)) - a; };
    await drag('match', 'rate', 0.125);
    await close();
    const slow = await ticks(1500);
    check(slow >= 5 && slow <= 11, `Slow motion at a quarter: ${slow} ticks in 1.5 seconds`);
    await press('match', 'tick');
    await close();
    const t0 = await duel((d) => d.tick);
    await sleep(300);
    const still = (await duel((d) => d.tick)) === t0;
    await press('match', 'tick');
    check(still && (await duel((d) => d.tick)) === t0 + 1, 'One tick further: time stands still and moves by one');
    await allOff();
    await panel('match', 'score');
    await duel((d, g) => g.host.mod({ do: 'score', score: [0, 0] }));
    await sleep(300);
    await page.locator(row('score', '.btn:has-text("+")')).nth(1).click();
    check(await duel((d) => d.score.join('-')) === '0-1', 'Set the score: 0-1');
    await page.locator(row('score', '.btn:has-text("+")')).nth(1).click();
    await duel((d) => { d.projectiles.push({ ...(d.projectiles[0] ?? {}), id: 999, kind: 'arrow', x: 5, y: 60, z: 5, vx: 0, vy: 0, vz: 0, owner: 0, age: 0 }); });
    await press('match', 'clear');
    check(await duel((d) => d.projectiles.length + d.crystals.length) === 0, 'Clear arrows and crystals');
    await panel('match', 'next');
    await page.click('.mmaps .mapcard:has-text("Colosseum")');
    check(await duel((d) => d.nextMap) === 'colosseum' && await page.locator('.mmaps .mapcard.on').count() === 1, 'Next map: Colosseum');
    const r0 = await duel((d) => d.round);
    await panel('match', 'round');
    await page.click(row('round', '.btn:has-text("a draw")'));
    await close();
    check(await wait((r) => window.__game.host.duel.round > r, r0, 9000), 'End the round as a draw: the next one starts');
  },
  async world() {
    await wait(() => window.__game.host.duel.phase === 'fight', null, 12000);
    await flip('bots', 'freeze');
    // Not on the line between two blocks, where a hair to the side aims at the other one.
    await duel((d, g) => { g.input.pitch = 50; d.players[0].x += 0.4; });
    await flip('world', 'build');
    await panel('world', 'pick');
    await sleep(300);
    await page.click('.mblock[title="Gold block"], .mblock[title*="old"]');
    const block = await page.evaluate(() => window.__game.tools.block);
    await close();
    await sleep(200);
    const aim = () => page.evaluate(() => { const c = window.__game.tools.aim(); return c && { ...c, b: window.__game.host.duel.world.get(c.x, c.y, c.z) }; });
    const get = (c) => duel((d, g, q) => d.world.get(q.x, q.y, q.z), c);
    const a = await aim();
    await page.mouse.click(683, 384, { button: 'right' });
    await sleep(200);
    const on = { x: a.x + a.nx, y: a.y + a.ny, z: a.z + a.nz };
    check(await get(on) === block, 'Build mode: right click places the block I picked');
    await page.mouse.click(683, 384);
    await sleep(200);
    check(await get(on) === 0, 'and left click breaks it at once');
    await page.mouse.click(683, 384);
    await sleep(200);
    check(await get(a) === 0, 'also a block of the map itself');
    await press('world', 'map');
    check(await get(a) === a.b, 'Put the map back');
    await page.click(row('build', '.toggle'));
    await press('world', 'place');
    check(await get(on) === block, 'Place');
    await press('world', 'dig');
    check(await get(on) === 0, 'Break');
    await panel('world', 'area');
    await page.click('.btn:has-text("Corner 1")');
    await close();
    await duel((d, g) => { g.input.yaw += 25; g.input.pitch = 35; });
    await sleep(150);
    await panel('world', 'area');
    await page.click('.btn:has-text("Corner 2")');
    const cells = await page.evaluate(() => window.__game.tools.cells);
    await page.click(row('area', '.btn:has-text("Fill")'));
    const full = await page.evaluate(() => { const t = window.__game.tools, w = window.__game.host.duel.world, [p, q] = t.corners; let n = 0; for (let x = Math.min(p[0], q[0]); x <= Math.max(p[0], q[0]); x++) for (let y = Math.min(p[1], q[1]); y <= Math.max(p[1], q[1]); y++) for (let z = Math.min(p[2], q[2]); z <= Math.max(p[2], q[2]); z++) if (w.get(x, y, z) === t.block) n++; return n; });
    check(cells > 1 && full === cells, `Fill: all ${cells} blocks between the corners`);
    await press('world', 'map');
    await page.click(row('time', '.seg button:has-text("Night")'));
    await page.click(row('weather', '.seg button:has-text("Rain")'));
    await close();
    await sleep(700);
    await shot('night-rain');
    await cat('world');
    await page.click(row('time', '.seg button:has-text("Sunset")'));
    await page.click(row('weather', '.seg button:has-text("Snow")'));
    await close();
    await sleep(700);
    await shot('sunset-snow');
    await allOff();
  },
  async camera() {
    await flip('bots', 'freeze');
    await flip('camera', 'freecam');
    await close();
    await sleep(200);
    const cam = () => page.evaluate(() => { const c = window.__game.tools.p.cam; return { x: c.position.x, y: c.position.y, z: c.position.z, fov: c.fov }; });
    const p0 = await at(0), c0 = await cam();
    await hold('s', 500);
    await hold('Space', 250);
    const c1 = await cam();
    check(far(c0, c1) > 3 && c1.y > c0.y + 1 && far(p0, await at(0)) < 0.05, `Free camera: it flies ${far(c0, c1).toFixed(1)} blocks while my player stands still`);
    await page.mouse.wheel(0, -120);
    check(/blocks a second/.test(await page.evaluate(() => document.querySelector('.modsay.on')?.textContent ?? '')), 'scrolling changes its speed');
    await sleep(200);
    await shot('freecam');
    await panel('camera', 'path');
    await page.click(row('path', '.btn:has-text("Record")'));
    await wait(() => window.__game.input.locked);
    await page.keyboard.down('w');
    await sleep(700);
    await page.keyboard.up('w');
    await panel('camera', 'path');
    await page.click(row('path', '.btn:has-text("Stop recording")'));
    const s = await page.evaluate(() => window.__game.tools.pathSeconds), c2 = await cam();
    await flip('camera', 'nohud');
    await panel('camera', 'path');
    await page.click(row('path', '.btn:has-text("Play it")'));
    await wait(() => window.__game.input.locked);
    await sleep(250);
    const c3 = await cam();
    await shot('path-clean');
    check(s > 0.6 && far(c2, c3) > 1, `Camera path: ${s.toFixed(1)} seconds recorded and played back from its start`);
    check(await page.evaluate(() => ['.hud', '.mdock'].every((q) => getComputedStyle(document.querySelector(q)).visibility === 'hidden')), 'Hide the display: nothing but the world');
    check(await wait(() => !window.__game.tools.playing, null, 5000), 'and the path ends by itself');
    await allOff();
    await drag('camera', 'zoom', 1 / 3);
    await close();
    await sleep(150);
    check((await cam()).fov < 25, `Zoom: the view is ${(await cam()).fov.toFixed(0)} degrees wide`);
    await allOff();
    await flip('camera', 'nohand');
    await close();
    await sleep(150);
    check(await page.evaluate(() => window.__game.tools.hideHand), 'Hide your hand');
    await shot('nohand');
    await allOff();
  },
  async sets() {
    for (const s of [0, 1, 2, 3, 4, 5, 6, 7]) { await cat('sets'); if (await page.locator('.mrow.set .btn:has-text("Delete")').count()) await page.locator('.mrow.set .btn:has-text("Delete")').first().click(); else break; }
    await who('both');
    await flip('move', 'fly');
    await who('me');
    await flip('combat', 'hitboxes');
    await cat('sets');
    await page.fill('.msave .field', 'Air fight');
    await page.click('.msave .btn');
    check(/Air fight/.test(await page.textContent('.mmrows')) && /Fly/.test(await page.textContent('.mrow.set')) && /Hitboxes/.test(await page.textContent('.mrow.set')), 'a saved set lists what it turns on');
    await allOff();
    check(await duel((d) => !d.mods.who[0].fly && !d.mods.who[1].fly), 'All off first');
    await page.click('.mrow.set .btn:has-text("Turn on")');
    check(await duel((d) => d.mods.who[0].fly && d.mods.who[1].fly) && (await chips()).length === 2, 'one click turns the whole set on again');
    await shot('sets');
    await sleep(1800);
    const saved = (await call('GET', '/api/me', me.token)).settings;
    check(JSON.stringify(saved).includes('Air fight'), 'the set is saved to the account');
    await page.locator('.mrow.set .btn:has-text("Delete")').first().click();
    check(await page.locator('.mrow.set').count() === 0, 'and Delete removes it');
    await allOff();
  },
  async result() {
    const before = await page.evaluate(() => JSON.stringify([window.__pvp.settings.s.botRecord, window.__pvp.account.user.stats]));
    await duel((d, g) => { g.host.mod({ do: 'next', map: 'colosseum' }); g.host.mod({ do: 'score', score: [d.rules.firstTo - 1, 0] }); });
    await wait(() => window.__game.host.duel.phase === 'fight', null, 12000);
    await open();
    await duel((d, g) => g.host.mod({ do: 'round', winner: 0 }));
    await close().catch(() => {});
    for (const e = Date.now() + 14000; Date.now() < e && (await page.evaluate(() => window.__pvp.nav.id)) !== 'result'; await sleep(300)) await page.keyboard.press('Space');
    check(await page.evaluate(() => window.__pvp.nav.id) === 'result', 'the duel ends and the result opens');
    await sleep(500);
    check(/counts for nobody/i.test(await page.evaluate(() => document.body.textContent)), 'the result says it counts for nobody');
    await page.evaluate(() => window.__pvp.account.refresh());
    check(await page.evaluate(() => JSON.stringify([window.__pvp.settings.s.botRecord, window.__pvp.account.user.stats])) === before, 'no record, no goal and no number of mine moved');
    await shot('result');
    await page.locator('.btn:has-text("Rematch")').first().click();
    check(await wait(() => window.__game?.host.duel.map.id === 'colosseum', null, 15000), 'the rematch is on the map I picked');
  },
};

const only = process.argv.slice(2);
try {
  await start();
  for (const [name, f] of Object.entries(PARTS)) if (!only.length || only.includes(name)) { const t = Date.now(); console.log(`-- ${name}`); await f(); console.log(`   ${((Date.now() - t) / 1000).toFixed(1)} s`); }
} catch (e) {
  check(false, String(e).split('\n').slice(0, 4).join(' '));
  await shot('fail');
}
check(!page.problems.length, `no errors in the console ${page.problems.slice(0, 3).join(' | ')}`);
await browser.close();
console.log(bad ? `${bad} FAILED` : 'ALL OK');
process.exit(bad ? 1 : 0);
