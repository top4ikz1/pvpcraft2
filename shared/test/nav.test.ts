/**
 * Bots find their way on the bigger maps (2026-12-09): up a tower, into a crypt, through a cave, over a bridge.
 * First the path search itself, then a real bot in the simulation walking to a player who waits there.
 */
import { describe, expect, it } from 'vitest';
import { MAPS } from '../src/world/maps.ts';
import { Duel } from '../src/sim/duel.ts';
import { Bot } from '../src/bot/bot.ts';
import { findPath, groundCell, standable, type Cell } from '../src/bot/nav.ts';
import { IDLE } from '../src/sim/state.ts';
import type { World } from '../src/world/world.ts';

/** The first standable cell in a box (inclusive), searching from the top. */
function cellIn(w: World, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): Cell {
  for (let y = y1; y >= y0; y--) for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) if (standable(w, x, y, z)) return [x, y, z];
  throw new Error(`nothing to stand on in ${x0}..${x1}, ${y0}..${y1}, ${z0}..${z1}`);
}

const G = 34;
/** Places on Cloudstep a bot must be able to reach from spawn A. */
const PLACES: [string, (w: World) => Cell][] = [
  ['the tower deck', (w) => cellIn(w, 64, 68, G + 15, G + 18, 29, 33)],
  ['the crypt', (w) => cellIn(w, 45, 54, G - 7, G - 5, 45, 54)],
  ['the cave chamber', (w) => cellIn(w, 63, 66, G, G + 2, 30, 32)],
  ['the far side island', (w) => cellIn(w, 85, 95, G + 3, G + 5, 48, 58)],
  ['the hilltop', (w) => cellIn(w, 60, 62, G + 7, G + 9, 26, 30)],
];

describe('path search on Cloudstep', () => {
  const m = MAPS['cloudstep']!();
  const s = m.spawns[0];
  const a = groundCell(m.world, s.x, s.y, s.z)!;
  for (const [name, at] of PLACES) {
    it(`finds a way from spawn A to ${name}`, () => {
      const p = findPath(m.world, a, at(m.world), 30000);
      expect(p).not.toBeNull();
    });
  }
});

describe('a bot walks there', () => {
  for (const [name, at] of PLACES) {
    it(`reaches a player waiting on ${name}`, () => {
      const d = new Duel(MAPS['cloudstep']!(), 'sword');
      const bot = new Bot(0, 2, 7);
      const goal = at(d.world);
      let t = 0;
      while (d.locked && t++ < 400) d.step([IDLE, IDLE]);
      let best = Infinity, ticks = 0;
      for (; ticks < 20 * 75 && best > 3; ticks++) {
        const o = d.players[1]!;
        // The other player waits there (put back each tick: knockback and rounds do not move them).
        o.x = goal[0] + 0.5; o.y = goal[1]; o.z = goal[2] + 0.5; o.vx = o.vy = o.vz = 0; o.health = 20;
        d.step([bot.think(d), { ...IDLE, viewTick: d.tick }]);
        const p = d.players[0]!;
        if (p.alive) best = Math.min(best, Math.hypot(p.x - o.x, (p.y - o.y) * 1.5, p.z - o.z));
      }
      console.log(`${name}: closest ${best.toFixed(1)} blocks after ${(ticks / 20).toFixed(1)} s`);
      expect(best).toBeLessThanOrEqual(3);
    });
  }
});
