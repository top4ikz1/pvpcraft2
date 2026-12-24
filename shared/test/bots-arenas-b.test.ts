import { expect, it } from 'vitest';
import { Duel } from '../src/sim/duel.ts';
import { Bot } from '../src/bot/bot.ts';
import { ARENAS, MAPS, mapsFor } from '../src/world/maps.ts';
import { KIT_ORDER, KITS } from '../src/config/game.ts';

// Section 45 and the stage 3 plan: "bot duels finish in every kit", on every duel arena (Vine Court's raised middle
// once stalled two bots at its step for good). Every arena: the open ones in Quick Duel and the others, which can still
// be picked for a bot duel.
it.each(KIT_ORDER.filter((_, i) => i % 2 === 1))('bot duels finish on every arena, decided by hits: %s', (kit) => {
  const stuck: string[] = [];
  // Sumo has two arenas of its own: more matches on each.
  for (const [i, map] of (KITS[kit].push ? Array.from({ length: 5 }, () => mapsFor('duel', kit)).flat() : ARENAS).entries()) {
    const seed = 11 + i * 7 + KIT_ORDER.indexOf(kit) * 31;
    const d = new Duel(MAPS[map]!(), kit, seed);
    const bots = [new Bot(0, 2, seed), new Bot(1, 2, seed + 500)];
    let t = 0, hits = 0;
    while (d.phase !== 'matchEnd' && t < 20 * 60 * 10) {
      d.step([bots[0]!.think(d), bots[1]!.think(d)]);
      for (const e of d.drain()) if (e.t === 'hit') hits++;
      t++;
    }
    if (d.phase !== 'matchEnd' || hits < 6) stuck.push(`${kit} on ${map}: ${d.phase} after ${Math.round(t / 20)} s, ${hits} hits`);
  }
  expect(stuck).toEqual([]);
}, 90_000);
