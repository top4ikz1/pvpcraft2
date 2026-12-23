/**
 * The owner's mod menu against people (stage 5; spec sections 42 and 45).
 *  play:  the owner against another player: movement tools without rubber-banding, the badge and the pause on both
 *         screens, the net tools, the people list, and a duel that counts for nobody.
 *  guest: the same screens of the other player: no menu, no button, no keys, and an edited page asking for tools gets
 *         nothing from the server.
 *  watch: the owner watches two others and uses the menu from there.
 *
 * Needs the dev API (8790) and dev client (5190). Run: node --experimental-transform-types tests/screens/mods-online.mjs [part]
 * Screenshots: tests/screens/out/mo-*.png
 */
import { mkdirSync } from 'node:fs';
import { chromium } from './browser.mjs';
import { CHROME, Person, call, openPage, sleep, theOwner } from './crowd.mjs';

const OUT = 'tests/screens/out', only = process.argv.slice(2), part = (n) => !only.length || only.includes(n);
mkdirSync(OUT, { recursive: true });
let bad = 0;
const check = (ok, what) => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); };
const setup = (o = {}) => ({ kit: 'smp', map: 'petal_garden', rules: { firstTo: 2, damage: 1, knockback: 1, gravity: 1, speed: 1, ...o } });

const owner = await theOwner('Kestrel', { slowMo: 0 });
const [nova, tide] = await Promise.all([['Nova', { skin: 's3', slowMo: 0 }], ['Tidepool', { skin: 's5' }]].map(([n, o]) => Person.make(n, o)));
const browser = await chromium.launch({ executablePath: CHROME, headless: true });

/** Helpers for one page in a duel or watching one. */
function tools(page, name, at = '__game') {
  const wait = (f, a = null, ms = 10000) => page.waitForFunction(f, a, { timeout: ms }).then(() => true, () => false);
  const row = (id, inner = '') => `.mrow[data-tool="${id}"] ${inner}`;
  const isOpen = () => page.evaluate(() => !!document.querySelector('.gover.mods.on .mm'));
  const open = async () => { if (!(await isOpen())) await page.keyboard.press('ShiftRight'); await page.waitForSelector('.gover.mods.on .mm', { timeout: 5000 }); };
  const close = async () => { if (await isOpen()) await page.keyboard.press('ShiftRight'); await sleep(120); };
  const cat = async (c) => { await open(); await page.click(`.mmcats [data-page="${c}"]`); };
  return {
    page, wait, row, isOpen, open, close, cat,
    shot: (n) => page.screenshot({ path: `${OUT}/mo-${n}.png` }),
    text: (sel) => page.evaluate((s) => document.querySelector(s)?.textContent ?? '', sel),
    flip: async (c, id) => { await cat(c); await page.click(row(id, '.toggle')); await sleep(150); },
    press: async (c, id) => { await cat(c); await page.click(row(id, '.mc .btn')); await sleep(150); },
    drag: async (c, id, share) => { await cat(c); const b = await page.locator(row(id, '.range')).boundingBox(); await page.mouse.click(b.x + 9 + (b.width - 18) * share, b.y + b.height / 2); await sleep(300); },
    hold: async (k, ms) => { await page.keyboard.down(k); await sleep(ms); await page.keyboard.up(k); },
    /** Where the page draws player i, and where the server has them. */
    where: (i) => page.evaluate(([n, g]) => { const h = window[g].host, p = h.pose(n), s = h.server(n); return { x: p.x, y: p.y, z: p.z, sx: s.x, sy: s.y, sz: s.z, hp: s.health, alive: s.alive }; }, [i, at]),
    duel: (f, a) => page.evaluate(`(${f})(window.${at}.host.duel, window.${at}, ${JSON.stringify(a ?? null)})`),
  };
}
const far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

/** The owner and Nova into a duel through the game's own challenge, both on real pages. */
async function versus() {
  const [a, b] = await Promise.all([openPage(browser, owner), openPage(browser, nova)]);
  await a.evaluate((s) => window.__pvp.lobby.send({ t: 'invite', kind: 'challenge', to: s.to, setup: s.setup }), { to: nova.username, setup: setup() });
  await b.waitForFunction(() => [...document.querySelectorAll('.btn')].some((e) => /accept/i.test(e.textContent)), null, { timeout: 10000 });
  await b.locator('.btn:has-text("Accept")').first().click();
  for (const p of [a, b]) {
    await p.waitForFunction(() => window.__game?.host.state === 'playing', null, { timeout: 20000 });
    await p.waitForSelector('.gover.on .btn.primary, .hud', { timeout: 15000 });
    const go = p.locator('.gover.on .btn.primary');
    if (await go.count()) await go.first().click();
  }
  await a.waitForFunction(() => window.__game.host.duel.phase === 'fight', null, { timeout: 25000 });
  return [tools(a, 'owner'), tools(b, 'nova')];
}

const pages = [];
try {
  if (part('play') || part('guest')) {
    const [me, her] = await versus();
    pages.push(me.page, her.page);
    const mine = await me.duel((d, g) => g.host.me), hers = 1 - mine;

    if (part('guest')) {
      console.log('-- guest');
      check(await her.duel((d, g) => !g.tools && !g.menu), 'the other player has no menu at all');
      await her.page.keyboard.press('ShiftRight');
      await sleep(200);
      check(!(await her.isOpen()), 'Right Shift does nothing there');
      await her.page.evaluate(() => document.exitPointerLock());
      await her.wait(() => document.querySelector('.gcard.pause'));
      check(!/mod menu/i.test(await her.text('.gcard.pause')), 'and their pause menu has no button for it');
      // An edited game: it sends the owner's commands itself.
      const before = await me.where(hers), clean = await me.duel((d) => JSON.stringify(d.mods));
      for (const c of [{ do: 'set', key: 'pads', v: false }, { do: 'set', key: 'fly', who: 2, v: true }, { do: 'set', key: 'god', who: 2, v: true }, { do: 'set', key: 'speed', who: 2, v: 8 }, { do: 'score', score: [1, 1] }, { do: 'kill', who: 2 }, { do: 'tp', who: 2, x: 3, y: 60, z: 3 }, { do: 'item', who: 2, item: 'mace' }]) await her.page.evaluate((x) => window.__game.host.mod(x), c);
      await sleep(700);
      const w = await me.where(hers), s = await me.duel((d, g) => ({ mods: JSON.stringify(d.mods), used: g.host.modded, score: d.score.join('-') }));
      check(s.mods === clean && !s.used && s.score === '0-0' && w.alive && far(before, w) < 0.5, 'an edited game that asks for the tools gets nothing');
      check(await her.duel((d, g) => g.host.state === 'playing'), 'and their duel goes on');
      await her.page.locator('.btn.resume').click();
    }

    if (part('play')) {
      console.log('-- play');
      await me.flip('move', 'fly');
      await me.close();
      const y0 = (await me.where(mine)).y;
      await me.hold('Space', 700);
      await sleep(400);
      const up = await me.where(mine), seen = await her.where(mine);
      check(up.y > y0 + 2 && Math.abs(up.y - up.sy) < 0.3 && Math.abs(seen.y - up.sy) < 0.3, `Fly: ${(up.y - y0).toFixed(1)} up, on my screen, the server and theirs`);
      check(await her.wait(() => /OWNER/i.test(document.querySelector('.hud')?.textContent ?? '')) && /Kestrel uses them here/.test(await her.text('.hud')), 'they see the owner badge with who uses it');
      await her.shot('badge');
      await me.drag('move', 'speed', (3 - 0.1) / 7.9);
      await me.close();
      // Fast flight: the screen and the server must agree while moving, or the player would jump back and forth.
      const a = await me.where(mine);
      await me.page.keyboard.down('w');
      let worst = 0, last = a, back = 0;
      for (const e = Date.now() + 900; Date.now() < e; await sleep(30)) {
        const n = await me.where(mine);
        if (far(a, n) < far(a, last) - 0.05) back++;
        last = n;
      }
      await me.page.keyboard.up('w');
      await sleep(500);
      const z = await me.where(mine);
      worst = Math.hypot(z.x - z.sx, z.y - z.sy, z.z - z.sz);
      check(far(a, z) > 8 && back === 0 && worst < 0.1, `three times the speed: ${far(a, z).toFixed(1)} blocks, no jump back, ${worst.toFixed(2)} apart from the server`);
      await me.open();
      await me.page.click('.mmtop .btn:has-text("All off")');
      await me.press('move', 'tphere');
      const t = await me.where(hers);
      await sleep(250);
      check(far(await her.where(hers), await me.where(mine)) < 0.6 && t.alive, 'Bring them: they stand next to me on their own screen too');
      await me.press('match', 'restart');
      await me.wait(() => window.__game.host.duel.phase === 'fight');

      await me.flip('match', 'paused');
      check(await her.wait(() => /PAUSED/.test(document.querySelector('.hbanner.on')?.textContent ?? '')) && /Kestrel paused the duel/.test(await her.text('.hbanner')), 'Pause: they read who paused it');
      const h0 = await her.where(hers);
      await her.hold('w', 500);
      check(far(h0, await her.where(hers)) < 0.05, 'and cannot walk');
      await her.shot('paused');
      await me.flip('match', 'paused');
      check(await her.wait(() => !/PAUSED/.test(document.querySelector('.hbanner.on')?.textContent ?? '')), 'and it goes on');

      await me.flip('debug', 'netgraph');
      await me.flip('debug', 'ghosts');
      await me.close();
      await sleep(2300);
      check(/Ping.*ms, jitter/.test(await me.text('.mnet')) && /of 20 ticks a second/.test(await me.text('.mnet')) && /in, .*out a second/.test(await me.text('.mnet')), `the net graph: ${(await me.text('.mnet')).slice(0, 170)}`);
      const tps = Number(/Server([\d.]+) of/.exec(await me.text('.mnet'))?.[1]);
      check(tps > 18, `the server runs ${tps} of 20 ticks a second`);
      const ping0 = await me.duel((d, g) => g.host.ping);
      await me.drag('debug', 'lagms', 200 / 500);
      await me.drag('debug', 'lagloss', 0.05 / 0.3);
      await me.close();
      await sleep(6500);
      const ping1 = await me.duel((d, g) => g.host.ping), hp = await her.duel((d, g) => g.host.ping);
      check(ping1 > ping0 + 140 && hp < 60, `Fake ping 200: mine is ${ping1} ms, theirs stays ${hp} ms`);
      await me.hold('d', 500);
      await me.shot('net');
      await me.cat('debug');
      await me.page.click('.mchip:has-text("Fake ping")');
      await me.page.click('.mchip:has-text("Fake packet loss")');
      await me.press('debug', 'people');
      await sleep(1300);
      check(/Nova/.test(await me.text(me.row('people', '.mbody'))) && /This is you/.test(await me.text(me.row('people', '.mbody'))) && await me.page.locator(me.row('people', '.btn:has-text("Kick")')).count() === 1, 'Players here: both, with mute and kick for them');
      await me.press('debug', 'limits');
      check(await me.wait(() => /Messages/.test(document.querySelector('.mrow[data-tool="limits"] .mbody')?.textContent ?? '')), 'Free server time today');
      await me.shot('people');
      await me.open();
      await me.page.click('.mmtop .btn:has-text("All off")');

      // The hit breakdown online: Nova stands still, one hit from me.
      await me.wait(() => window.__game.host.duel.phase === 'fight');
      await me.flip('combat', 'lab');
      await me.flip('combat', 'hitlog');
      await me.close();
      await me.duel((d, g, i) => { const o = g.host.server(1 - i); g.host.mod({ do: 'tp', who: i, x: o.x, y: o.y, z: o.z + 2.2 }); g.input.yaw = 180; g.input.pitch = 6; }, mine);
      await her.duel(() => 0);
      for (let k = 0; k < 9 && !/You hit/.test(await me.text('.mlab')); k++) { await sleep(700); await me.duel((d, g, i) => { const o = g.host.server(1 - i); g.host.mod({ do: 'tp', who: i, x: o.x, y: o.y, z: o.z + 2.2 }); }, mine); await sleep(250); await me.page.mouse.down(); await sleep(60); await me.page.mouse.up(); await sleep(250); }
      check(/You hit Nova/.test(await me.text('.mlab')) && /Hit \d/.test(await me.text('.mhlog')) && /\d ms/.test(await me.text('.mhlog')), `breakdown and hit log online: ${(await me.text('.mhlog')).slice(0, 120)}`);
      check(!(await her.page.evaluate(() => document.querySelector('.mlab')?.textContent)), 'they see none of that');
      await me.shot('lab');

      // The end counts for nobody, and the rematch is on the map I picked.
      await me.press('match', 'next');
      await me.page.click('.mmaps .mapcard:has-text("Colosseum")');
      await me.duel((d, g, i) => g.host.mod({ do: 'score', score: i === 0 ? [1, 0] : [0, 1] }), mine);
      await sleep(300);
      await me.duel((d, g, i) => g.host.mod({ do: 'round', winner: i }), mine);
      for (const p of [me, her]) check(await p.wait(() => window.__pvp.nav.id === 'result' || !window.__game?.menu || true) && await p.page.waitForFunction(() => { if (window.__pvp.nav.id !== 'result') dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' })); return window.__pvp.nav.id === 'result'; }, null, { timeout: 15000, polling: 300 }).then(() => true, () => false), 'the result opens');
      await sleep(400);
      check(/counts for nobody/i.test(await me.page.evaluate(() => document.body.textContent)) && /counts for nobody/i.test(await her.page.evaluate(() => document.body.textContent)), 'both results say it counts for nobody');
      await me.shot('result');
      const st = await Promise.all([owner, nova].map(async (p) => (await call('GET', '/api/me', p.token)).user.stats));
      check(!(st[1].wins + st[1].losses), 'and nobody has a win or a loss more');
      await me.page.locator('.btn:has-text("Rematch")').first().click();
      await her.page.locator('.btn:has-text("Rematch")').first().click();
      check(await me.wait(() => window.__game?.host.state === 'playing' && window.__game.host.duel.map.id === 'colosseum', null, 15000) && await her.wait(() => window.__game?.host.duel.map.id === 'colosseum'), 'the rematch is on the map I picked, for both');
      check(await me.duel((d, g) => !g.host.modded), 'and starts clean');
    }
    for (const p of [me, her]) check(!p.page.problems.length, `no errors in the console ${p.page.problems.slice(0, 2).join(' | ')}`);
    await Promise.all([me.page.close(), her.page.close()]);
  }

  if (part('watch')) {
    console.log('-- watch');
    const [c, d2] = await Promise.all([Person.make('Ashfall', { skin: 's6' }), tide]);
    await Promise.all([c.connect(), d2.connect()]);
    c.send({ t: 'invite', kind: 'challenge', to: d2.username, setup: setup() });
    d2.send({ t: 'answer', id: (await d2.see((m) => m.t === 'invite')).invite.id, yes: true });
    const id = (await c.see((x) => x.t === 'matched')).matchId;
    await c.duel(id, { fight: true });
    await d2.duel(id);
    const page = await openPage(browser, owner), me = tools(page, 'owner', '__watch');
    pages.push(page);
    await me.wait((x) => window.__pvp.lobby.live.some((l) => l.id === x), id);
    await page.evaluate((x) => window.__pvp.nav.go('watch', { matchId: x, kit: 'smp', map: 'petal_garden', players: [] }), id);
    check(await me.wait(() => window.__watch?.host.state === 'playing'), 'the owner watches two others');
    await me.wait(() => window.__watch.host.duel.phase === 'fight');
    await me.open();
    check(/Ashfall/.test(await me.text('.mmwho')) && /Tidepool/.test(await me.text('.mmwho')) && !(await page.locator('.mmwho button:has-text("You")').count()), 'the tools work on either of them or both');
    await me.shot('watch-menu');
    await page.click('.mmwho [data-who="them"]');
    await me.flip('player', 'god');
    check(await me.wait(() => window.__watch.host.duel.mods.who[1].god && !window.__watch.host.duel.mods.who[0].god), 'God mode for the second one');
    check(await me.wait(() => /The owner uses them here/i.test(document.querySelector('.modtag.on, .mtag.on')?.textContent ?? document.body.textContent)), 'the badge is on');
    check(await page.evaluate(() => !window.__watch.tools.list.some((t) => ['freecam', 'build', 'reach'].includes(t.id))), 'tools that need a player of my own are not there');
    await me.flip('player', 'god');
    await me.flip('combat', 'hitboxes');
    await me.flip('combat', 'lab');
    await me.close();
    check(await me.wait(() => /Ashfall hit Tidepool/.test(document.querySelector('.mlab')?.textContent ?? ''), null, 15000), `the breakdown while watching: ${(await me.text('.mlab')).slice(0, 90)}`);
    await sleep(300);
    await me.shot('watch-lab');
    await page.keyboard.press('ShiftRight');
    check(await me.isOpen(), 'it opens again');
    await page.keyboard.press('Escape');
    check(!(await me.isOpen()) && await page.evaluate(() => window.__pvp.nav.id === 'watch'), 'Esc closes the menu, not the duel');
    await me.open();
    await page.click('.mmtop .btn:has-text("All off")');
    await me.press('match', 'round');
    await page.click(me.row('round', '.btn:has-text("Ashfall")'));
    check(await me.wait(() => window.__watch.host.duel.score[0] === 1), 'End the round: Ashfall gets it');
    check(!page.problems.length, `no errors in the console ${page.problems.slice(0, 2).join(' | ')}`);
    c.close();
    d2.close();
  }
} catch (e) {
  check(false, String(e).split('\n').slice(0, 5).join(' '));
  for (const [i, p] of pages.entries()) await p.screenshot({ path: `${OUT}/mo-fail${i}.png` }).catch(() => 0);
}
await browser.close();
console.log(bad ? `${bad} FAILED` : 'ALL OK');
process.exit(bad ? 1 : 0);
