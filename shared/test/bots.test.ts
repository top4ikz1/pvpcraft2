import { expect, it } from 'vitest';
import { Duel } from '../src/sim/duel.ts';
import { Bot } from '../src/bot/bot.ts';
import { MAPS, DUEL_MAPS } from '../src/world/maps.ts';
import { KIT_ORDER } from '../src/config/game.ts';

// Section 45 and the stage 3 plan: "bot duels finish in every kit", on every duel arena (Vine Court's raised middle
// once stalled two bots at its step for good).
it('bot duels finish in every kit on every arena, decided by hits', () => {
  const stuck: string[] = [];
  for (const kit of KIT_ORDER) {
    for (const [i, map] of DUEL_MAPS.entries()) {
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
  }
  expect(stuck).toEqual([]);
}, 60_000);
