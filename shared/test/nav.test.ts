/**
 * Bots find their way on the bigger maps (2026-12-09): up a tower, into a crypt, through a cave, over a bridge.
 * First the path search itself, then a real bot in the simulation walking to a player who waits there.
 */
import { describe, expect, it } from 'vitest';
import { MAPS } from '../src/world/maps.ts';
import { Duel } from '../src/sim/duel.ts';
import { Bot } from '../src/bot/bot.ts';
import { findPath, groundCell, standable, type Cell } from '../src/bot/nav.ts';
import { IDLE, type DuelInput } from '../src/sim/state.ts';
import { Block, type World } from '../src/world/world.ts';

/** The first standable cell in a box (inclusive), searching from the top. */
function cellIn(w: World, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): Cell {
  for (let y = y1; y >= y0; y--) for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) if (standable(w, x, y, z)) return [x, y, z];
  throw new Error(`nothing to stand on in ${x0}..${x1}, ${y0}..${y1}, ${z0}..${z1}`);
}

/** Places a bot must be able to reach from spawn A: up a stair, on a wall, through a gate, up the seats. */
const PLACES: [string, string, (w: World, C: number, G: number) => Cell][] = [
  ['playroom', 'the top of the brick stair', (w, C, G) => cellIn(w, C + 22, C + 25, G + 6, G + 6, C - 7, C - 3)],
  ['playroom', 'the top of the rainbow', (w, C, G) => cellIn(w, C - 3, C + 2, G + 5, G + 6, C - 3, C + 2)],
  ['sandcastle_bay', 'the wall of the castle', (w, C, G) => cellIn(w, C - 30, C - 28, G + 5, G + 5, C - 20, C - 16)],
  ['sandcastle_bay', 'the yard of the castle', (w, C, G) => cellIn(w, C - 24, C - 21, G + 1, G + 1, C - 20, C - 17)],
  ['pinball', 'the end of the ramp', (w, C, G) => cellIn(w, C - 23, C - 22, G + 5, G + 5, C + 6, C + 10)],
  ['kickoff', 'the top row of seats', (w, C, G) => cellIn(w, C + 34, C + 37, G + 6, G + 8, C - 4, C + 4)],
  ['krakens_cove', 'the rocky rise', (w, C, G) => cellIn(w, C - 28, C - 24, G + 3, G + 5, C - 26, C - 22)],
];
const groundY = (id: string) => MAPS[id]!().spawns[0].y - 1;

describe('path search', () => {
  for (const [map, name, at] of PLACES) {
    it(`${map}: finds a way from spawn A to ${name}`, () => {
      const m = MAPS[map]!(), s = m.spawns[0], a = groundCell(m.world, s.x, s.y, s.z)!;
      expect(findPath(m.world, a, at(m.world, m.world.sx / 2, groundY(map)), 30000)).not.toBeNull();
    });
  }
});

describe('a bot walks there', () => {
  for (const [map, name, at] of PLACES) {
    it(`${map}: reaches a player waiting on ${name}`, () => {
      const d = new Duel(MAPS[map]!(), 'sword');
      const bot = new Bot(0, 2, 7);
      const goal = at(d.world, d.world.sx / 2, groundY(map));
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
      console.log(`${map}, ${name}: closest ${best.toFixed(1)} blocks after ${(ticks / 20).toFixed(1)} s`);
      expect(best).toBeLessThanOrEqual(3);
    });
  }
});

// Found 2026-12-22: a wind charge threw a bot onto a palm on Sunken Oasis. No way down in drops of three blocks, so it
// stood there for good and the match never ended; and it searched the whole map for a way on every tick.
describe('a bot thrown up somewhere it cannot walk down from', () => {
  const onPalm = (health: number) => {
    const d = new Duel(MAPS['sunken_oasis']!(), 'mace_spear', 7);
    const bot = new Bot(0, 2, 5), still: DuelInput = { ...IDLE, yaw: 180 };
    while (d.phase !== 'fight') d.step([bot.think(d), still]);
    const [p, o] = d.players;
    Object.assign(p, { x: 54.1, y: 25, z: 50.3, vx: 0, vy: 0, vz: 0, health, fallDistance: 0 });
    Object.assign(o, { x: 48.5, y: 19, z: 56.5, vx: 0, vy: 0, vz: 0 });
    return { d, bot, still, p };
  };
  for (const health of [20, 4.9, 2]) {
    it(`jumps down to the other player (${health} HP)`, () => {
      const { d, bot, still, p } = onPalm(health);
      expect(p.y).toBeGreaterThan(24);
      const round = d.round;
      for (let t = 0; t < 20 * 12 && d.round === round && p.y > 21; t++) { d.step([bot.think(d), still]); d.drain(); }
      expect(d.round > round || p.y <= 21).toBe(true);
    });
  }

  it('a search that found no way is not run again every tick', () => {
    const { d, bot, still, p } = onPalm(20);
    // Walled in up there, on a floor: there is no way at all.
    for (let x = 52; x <= 56; x++) for (let z = 48; z <= 52; z++) for (let y = 24; y < 29; y++) d.world.set(x, y, z, y === 24 || x === 52 || x === 56 || z === 48 || z === 52 ? Block.Stone : Block.Air);
    const y0 = p.y;
    const t0 = performance.now();
    for (let t = 0; t < 200; t++) { d.step([bot.think(d), still]); d.drain(); }
    expect(p.y).toBeGreaterThan(y0 - 1.5);
    expect((bot as unknown as { searches: number }).searches ?? Infinity).toBeLessThan(40);
    expect(performance.now() - t0).toBeLessThan(4000);
  });
});
