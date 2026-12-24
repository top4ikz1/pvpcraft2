/**
 * The kits of 2026-12-23 on screen, with real mouse and keys against a bot that stands still: the trident flies, hits and
 * comes back; the blue one throws you; a fireball at the feet; wool in your color; a TNT cart set, shot, and taken away;
 * Sumo's two rings and a push off the edge; the totem that saves once; crystals from the hotbar.
 * Pictures: tests/screens/out/nk-*.png. Needs the dev API (8790) and client (5190).
 * Run: node --experimental-transform-types tests/screens/newkits.mjs [trident riptide fireball cart sumo totem crystal bow ...]
 */
import { mkdirSync } from 'node:fs';
import { chromium } from './browser.mjs';
import { CHROME, Person, openPage, sleep } from './crowd.mjs';

const OUT = 'tests/screens/out';
mkdirSync(OUT, { recursive: true });
let failed = 0;
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) failed++; };
const browser = await chromium.launch({ executablePath: CHROME, headless: true });
const p = await openPage(browser, await Person.make('Kestrel', { quality: process.env.Q ?? 'medium', tips: false }), { width: 1366, height: 650 });
const seen = (f, a, ms = 8000) => p.waitForFunction(f, a, { timeout: ms }).then(() => true, () => false);
const shot = (n) => p.screenshot({ path: `${OUT}/nk-${n}.png` });
const got = (what, ms) => seen((w) => window.__saw.includes(w), what, ms);
const right = async (ms = 60) => { await p.mouse.down({ button: 'right' }); await sleep(ms); await p.mouse.up({ button: 'right' }); };
const left = async () => { await p.mouse.down(); await sleep(50); await p.mouse.up(); };

/** A bot duel with this kit, running, the bot frozen `far` blocks in front of me on open ground. */
async function play(kit, map, far = 7) {
  await p.evaluate(([kit, map]) => { window.__pvp.nav.reset('home'); window.__pvp.nav.go('game', { mode: 'bot', level: 1, kit, map }); }, [kit, map]);
  await p.waitForSelector('.gover.on .btn.primary', { timeout: 40000 });
  await sleep(600);
  await p.click('.gover.on .btn.primary');
  await seen(() => window.__game.host.duel.phase === 'fight', null, 20000);
  await p.evaluate((far) => {
    const { host, input } = window.__game, d = host.duel;
    host.setDrive('freeze');
    window.__saw = [];
    const was = host.onEvent;
    host.onEvent = (e) => { window.__saw.push(e.t === 'use' ? e.what : e.t === 'burst' ? `burst ${e.kind}` : e.t === 'hit' ? `hit ${e.a} ${e.weapon}` : e.t); was(e); };
    window.__put = (i, x, y, z, yaw, pitch) => { Object.assign(d.players[i], { x, y, z, vx: 0, vy: 0, vz: 0, fallDistance: 0, protectedTicks: 0 }); if (i === 0 && yaw !== undefined) { input.yaw = yaw; input.pitch = pitch ?? 0; } };
    const [a, b] = d.map.spawns, l = Math.hypot(b.x - a.x, b.z - a.z), k = Math.min(1, far / l);
    window.__face = () => { const me = d.players[0], o = d.players[1]; input.yaw = (-Math.atan2(o.x - me.x, o.z - me.z) * 180) / Math.PI; input.pitch = 2; };
    window.__put(1, a.x + (b.x - a.x) * k, a.y, a.z + (b.z - a.z) * k);
    d.players[1].yaw = 180;
    window.__face();
  }, far);
  await sleep(300);
}
const me = (f) => p.evaluate(`(() => { const p = window.__game.host.duel.players[0]; return ${f}; })()`);

const parts = {
  async trident() {
    await play('trident', 'sky_dojo');
    await shot('trident-held');
    await p.mouse.down({ button: 'right' });
    await sleep(750);
    await shot('trident-drawn');
    await p.mouse.up({ button: 'right' });
    await sleep(60);
    await shot('trident-thrown');
    check(await got('hit 0 Trident'), 'the trident flies and hits');
    check(await me('p.inv[0].n <= 0 || !p.inv[0].id'), 'my hand is empty while it is away');
    await sleep(200);
    await shot('trident-back');
    check(await got('caught') && await me("p.inv[0].id === 'trident'"), 'and it is back in my hand');
  },
  async them() {
    // The other player copies me: how it looks from outside.
    await play('trident', 'sky_dojo', 3);
    await sleep(900);
    await shot('them-hold');
    await p.evaluate(() => window.__game.host.setDrive('copy'));
    await p.mouse.down({ button: 'right' });
    await sleep(800);
    await shot('them-drawn');
    await p.evaluate(() => { const d = window.__game.host.duel, o = d.players[1]; window.__put(0, o.x + 2.6, o.y, o.z + 0.4, 98, 5); window.__game.host.setDrive('freeze'); o.using = 'trident'; o.useTicks = 12; });
    await sleep(50);
    await shot('them-side');
    await p.mouse.up({ button: 'right' });
    check(true, 'pictures of the other player');
  },
  async riptide() {
    await play('trident', 'sky_dojo', 8);
    await p.keyboard.press('Digit2');
    await sleep(1000);
    await shot('riptide-held');
    await right();
    await sleep(120);
    await shot('riptide-dash');
    check(await got('dash') && await got('hit 0 Riptide Trident'), 'the blue trident throws me, and I ram the bot');
    check(await p.evaluate(() => parseFloat(document.querySelectorAll('.bar6 .slot, .bar6 > *')[1]?.querySelector('[data-v]')?.dataset.v ?? '0') > 0), 'its slot shows the wait');
  },
  async fireball() {
    await play('fireball', 'sky_dojo');
    await p.keyboard.press('Digit2');
    await sleep(400);
    await shot('fireball-held');
    await right();
    await sleep(140);
    await shot('fireball-flying');
    check(await got('burst fireball'), 'a fireball flies and bursts');
    await sleep(60);
    await shot('fireball-burst');
    await p.evaluate(() => { window.__saw.length = 0; window.__game.input.pitch = 88; });
    await sleep(700);
    const y = await me('p.y');
    await right();
    await sleep(450);
    check((await me('p.y')) > y + 2, 'one at my feet blows me into the air');
    await shot('fireball-jump');
    await sleep(1500);
    await p.keyboard.press('Digit3');
    await p.evaluate(() => { const { input } = window.__game; window.__face(); input.pitch = 55; });
    await sleep(300);
    await right();
    check(await got('place'), 'wool can be set');
    await sleep(200);
    await shot('fireball-wool');
  },
  async cart() {
    await play('cart', 'sky_dojo', 4);
    await p.keyboard.press('Digit3');
    await p.evaluate(() => { window.__game.input.pitch = 32; });
    await sleep(400);
    await shot('cart-held');
    await right();
    check(await got('cart'), 'a TNT cart stands on the ground');
    await sleep(300);
    await shot('cart-set');
    await p.keyboard.press('Digit1');
    await sleep(500);
    await left();
    check(await got('uncart') && (await p.evaluate(() => window.__game.host.duel.crystals.length)) === 0, 'a hit with the hand takes it away without a blast');
    await p.keyboard.press('Digit3');
    await sleep(400);
    await right();
    await sleep(300);
    await p.keyboard.press('Digit2');
    await p.evaluate(() => { const me = window.__game.host.duel.players[0]; const c = window.__game.host.duel.crystals[0]; const f = window.__game.input.yaw * Math.PI / 180; window.__put(0, me.x + Math.sin(f) * 5, me.y, me.z - Math.cos(f) * 5); window.__game.input.yaw = (-Math.atan2(c.x - me.x, c.z - me.z) * 180) / Math.PI; window.__game.input.pitch = (Math.atan2(1.62 - 0.55, Math.hypot(c.x - me.x, c.z - me.z)) * 180) / Math.PI; });
    await sleep(300);
    await right(700);
    check(await got('burst cart'), 'an arrow sets it off');
    await sleep(60);
    await shot('cart-boom');
  },
  async sumo() {
    for (const map of ['thunder_drum', 'pizza_night']) {
      await play('sumo', map, 3);
      await shot(`sumo-${map}`);
      if (map === 'pizza_night') continue;
      const hp = await p.evaluate(() => window.__game.host.duel.players[1].health);
      await left();
      check(await got('hit 0 Knockback Stick'), 'the stick hits');
      await sleep(200);
      await shot('sumo-hit');
      check((await p.evaluate(() => window.__game.host.duel.players[1].health)) === hp, 'and hurts nobody');
      await p.evaluate(() => window.__put(1, 32, window.__game.host.duel.map.spawns[0].y, 45));
      check(await seen(() => window.__game.host.duel.score[0] === 1, null, 4000), 'whoever is off the ring loses the round');
      await sleep(400);
      await shot('sumo-won');
      await seen(() => window.__game.host.duel.phase === 'fight', null, 12000);
      await p.evaluate(() => { window.__game.host.setDrive('freeze'); window.__put(0, 32, window.__game.host.duel.map.spawns[0].y, 18); });
      await seen(() => window.__game.host.duel.score[1] === 1, null, 4000);
      await sleep(500);
      await shot('sumo-lost');
      check(/Off the ring/.test(await p.locator('.hud').textContent()), 'the recap says so');
    }
  },
  async totem() {
    await play('nethop', 'sky_dojo');
    await shot('totem-held');
    await p.evaluate(() => { const d = window.__game.host.duel; d.players[0].health = 0.5; d.players[0].absorption = 0; window.__put(1, d.players[0].x + 0.5, d.players[0].y, d.players[0].z + 2); window.__game.host.setDrive('bot'); });
    check(await got('totem', 15000), 'the totem saves me');
    await p.evaluate(() => window.__game.host.setDrive('freeze'));
    await sleep(330);
    await shot('totem-saves');
    check(await me('p.alive && p.health > 0 && !p.off.id'), 'I live on, and it is used up');
  },
  async crystal() {
    await play('crystal', 'sky_dojo', 4);
    await shot('crystal-kit');
    await p.keyboard.press('Digit2');
    await p.evaluate(() => { window.__game.input.pitch = 32; });
    await sleep(400);
    await right();
    check(await got('crystal'), 'a crystal from the hotbar');
    await sleep(250);
    await shot('crystal-set');
    await left();
    check(await got('burst crystal'), 'and it goes off');
  },
  async bow() {
    await play('bow', 'sky_dojo', 14);
    const n = await me('p.arrows');
    await right(900);
    await sleep(300);
    check((await me('p.arrows')) < n, 'an arrow is gone');
    check(await seen((n) => window.__game.host.duel.players[0].arrows === n, n, 5000), 'and one comes back by itself');
    await shot('bow');
  },
};
const run = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(parts);
for (const r of run) {
  console.log(`-- ${r}`);
  await parts[r]().catch((e) => { check(false, `${r}: ${String(e).slice(0, 300)}`); });
}
check(!p.errors?.length, `no page errors ${(p.errors ?? []).slice(0, 3).join(' | ')}`);
await browser.close();
console.log(failed ? `${failed} FAILED` : 'all passed');
if (failed) process.exitCode = 1;
