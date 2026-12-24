import { expect, it } from 'vitest';
import { Duel } from '../src/sim/duel.ts';
import { Bot } from '../src/bot/bot.ts';
import { MAPS, mapsFor } from '../src/world/maps.ts';
import type { KitId } from '../src/config/game.ts';
import { IDLE } from '../src/sim/state.ts';

// The kits of 2026-12-23: bots really use what is in them, at every level, and the blasts are not only on themselves.
const PLAYS: [KitId, string[]][] = [
  ['trident', ['trident', 'caught', 'dash', 'hit Trident']], ['fireball', ['fireball', 'burst fireball', 'hit Fireball', 'tnt']], ['cart', ['cart', 'uncart', 'burst cart', 'hit TNT Cart']],
  ['crystal', ['crystal', 'burst crystal', 'hit Crystal', 'totem']], ['nethop', ['potion', 'eat', 'totem']], ['bow', ['shoot', 'wind', 'hit Bow', 'hit Stone Sword']],
  ['sumo', ['hit Knockback Stick']], ['mace_spear', ['wind', 'hit Mace', 'pearl']], ['speed', ['hit Diamond Sword', 'eat']], ['smp', ['pearl', 'landed', 'eat', 'wind']],
];
it.each(PLAYS)('bots play the kit %s: %j', (kit, wants) => {
  const saw = new Set<string>(), maps = mapsFor('duel', kit);
  for (let i = 0; i < 14 && !wants.every((w) => saw.has(w)); i++) {
    const d = new Duel(MAPS[maps[(i * 5) % maps.length]!]!(), kit, 300 + i), lv = 1 + (i % 3), bots = [new Bot(0, lv, 300 + i), new Bot(1, lv, 400 + i)];
    for (let t = 0; d.phase !== 'matchEnd' && t < 20 * 60 * 5; t++) {
      d.step([bots[0]!.think(d), bots[1]!.think(d)]);
      for (const e of d.drain()) saw.add(e.t === 'use' ? e.what : e.t === 'burst' ? `burst ${e.kind}` : e.t === 'hit' ? `hit ${e.weapon}` : e.t);
    }
  }
  expect(wants.filter((w) => !saw.has(w))).toEqual([]);
}, 60_000);

it('a bot with a pearl gets back onto the island after a push off the edge', () => {
  let back = 0;
  for (let k = 0; k < 12; k++) {
    const d = new Duel(MAPS['sky_dojo']!(), 'smp', 700 + k), bot = new Bot(0, 3, 700 + k);
    while (d.phase !== 'fight') { d.step([bot.think(d), IDLE]); d.drain(); }
    for (let t = 0; t < 10; t++) { d.step([bot.think(d), IDLE]); d.drain(); }
    const p = d.players[0]!, w = d.world, cz = Math.floor(p.z);
    // Two blocks past the edge of the ground on this side.
    let x = Math.floor(p.x);
    while (x > 0 && Array.from({ length: 12 }, (_, h) => w.solid(x, Math.floor(p.y) - h, cz)).some(Boolean)) x--;
    Object.assign(p, { x: x - 1.5, vx: -0.2, vy: 0, onGround: false });
    for (let t = 0; t < 120 && p.alive; t++) {
      d.step([bot.think(d), IDLE]);
      d.drain();
      if (p.onGround) { back++; break; }
    }
  }
  expect(back).toBeGreaterThanOrEqual(5);
}, 30_000);
