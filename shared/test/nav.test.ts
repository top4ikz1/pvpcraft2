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
