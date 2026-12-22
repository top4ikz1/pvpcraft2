/**
 * Colosseum (desert), medium arena with stands, 2026-12-22 (owner on the Ideas board: "add more maps for singleplayer").
 *
 * An old arena in the desert, in a 96 x 96 world: an oval sand floor 40 x 52 with a low stone stage in the middle and four
 * broken pillars, a three-block wall round it, and four rows of stands up to an outer wall with banners. Steps lead from
 * the floor up into the stands on every side, so the fight can go up there and jump back down. Spawns 38 apart on the
 * sand, each in front of a barred gate.
 */
import { Block, World, type Backdrop, type MapDef } from '../world.ts';
import { hash2 } from '../../util/rng.ts';
import { arena, mountain, pillar, scenery, stairs, twin, vnoise } from '../mapkit.ts';
import { sandPyramid } from './openkit.ts';

const S = 96, HEIGHT = 44, G = 16, C = S / 2, SPAWN_Z = C - 19;
/** The desert below: falling off the outer wall is out. */
const DESERT = 5;
/** Distance from the middle on the arena's oval: the sand floor is under 20. */
const at = (x: number, z: number) => Math.hypot(x + 0.5 - C, ((z + 0.5 - C) * 20) / 26);

/** The height of the top block at `r`, over G, or -1 outside. */
function profile(r: number): number {
  if (r < 20) return 0;
  if (r < 23) return 3;
  if (r < 25) return 4;
  if (r < 27) return 5;
  if (r < 29) return 6;
  if (r < 30.5) return 9;
  return -1;
}

const old = (x: number, y: number, z: number): number => {
  const v = hash2(x * 3 + y, z, 921);
  return v < 0.16 ? Block.CrackedBricks : Block.StoneBricks;
};

export function colosseum(): MapDef {
  const w = new World(S, HEIGHT, S);
  const g = arena(w);
  for (let z = 0; z < C; z++) {
    for (let x = 0; x < S; x++) {
      const r = at(x, z), h = profile(r);
      if (h < 0) continue;
      const a = Math.atan2(z + 0.5 - C, x + 0.5 - C);
      for (let y = r > 28 ? DESERT - 1 : G - 5; y <= G + h; y++) {
        let b = old(x, y, z);
        if (r < 20) {
          const v = vnoise(x, z, 5, 922);
          b = y < G - 2 ? Block.Stone : v > 0.72 ? Block.Gravel : Block.Sand;
        } else if (r < 21) b = y === G + 3 ? Block.ChiseledBricks : y === G + 1 ? Block.Polished : old(x, y, z);
        else if (r < 29 && y === G + h) b = (Math.floor(a * 14) & 1) === 0 ? Block.StoneBricks : Block.Polished;
        else if (r >= 29) {
          // The outer wall: a banner on the inside every so often, arches on the outside.
          const seg = Math.floor(((a + Math.PI) / (Math.PI * 2)) * 44);
          if (y === G + 9) b = Block.ChiseledBricks;
          else if (r < 30 && seg % 4 === 1 && y > G + 6) b = seg % 8 === 1 ? Block.WoolRed : Block.Gold;
          else if (r >= 29.6 && seg % 2 === 0 && y > DESERT && y < G + 6 && (y - DESERT) % 6 < 4) b = Block.Blackstone;
        }
        twin(g, x, y, z, b);
      }
    }
  }
  // The stage in the middle.
  for (let z = 0; z < C; z++) for (let x = 0; x < S; x++) {
    const d = Math.hypot(x + 0.5 - C, z + 0.5 - C);
    if (d < 5) twin(g, x, G + 1, z, d < 1.5 ? Block.Gold : d >= 4 ? Block.ChiseledBricks : d >= 2.4 && d < 3.2 ? Block.Polished : old(x, G + 1, z));
  }
  // Broken pillars: two in each half, of different heights.
  const mats = { body: Block.StoneBricks, alt: Block.CrackedBricks, altRate: 0.4, trim: Block.ChiseledBricks };
  pillar(g, C - 11, C - 11, G, 4, 2, mats, 923);
  pillar(g, C + 9, C - 10, G, 3, 2, mats, 924);
  // Steps up into the stands: one flight in the middle of each long side, one nearer each spawn.
  stairs(g, C - 18, C - 2, G, -1, 0, 3, 3, Block.Polished);
  stairs(g, C + 14, C - 15, G, 1, 0, 3, 3, Block.Polished);
  stairs(g, C - 15, C - 15, G, -1, 0, 3, 3, Block.Polished);
  // The barred gate behind each spawn, flush in the wall.
  for (let x = C - 3; x <= C + 2; x++) {
    for (let y = G + 1; y <= G + 3; y++) {
      for (let z = C - 27; z <= C - 24; z++) {
        if (at(x, z) < 20 || at(x, z) >= 21.3) continue;
        twin(g, x, y, z, x === C - 3 || x === C + 2 || y === G + 3 ? Block.ChiseledBricks : (x + 200) % 2 === 0 ? Block.Metal : Block.Blackstone);
      }
    }
  }

  return {
    id: 'colosseum',
    name: 'Colosseum',
    theme: 'Desert',
    world: w,
    spawns: [
      { x: C, y: G + 1, z: SPAWN_Z, yaw: 0 },
      { x: C, y: G + 1, z: S - SPAWN_Z, yaw: 180 },
    ],
    view: { x: C + 40, y: G + 29, z: C - 42, yaw: 44, pitch: 30 },
    skyTop: 0x4f93dd,
    skyHorizon: 0xf6e2b8,
    fog: 0xecd6a6,
    voidY: G - 8,
    below: 'void',
    notes: {
      size: '96 x 96 blocks (the arena 61 x 79, its sand floor 40 x 52)',
      hazards: 'A drop of three blocks from the stands to the sand; off the outer wall into the desert (out)',
      features: 'An oval sand floor with a low stage (+1) in the middle and two broken pillars on each half, a wall (+3) round it, four rows of stands (+3 to +6) with three flights of steps up on each half, an outer wall with red and gold banners, a barred gate behind each spawn',
    },
    backdrop: desertScenery,
    plane: { y: DESERT + 0.9, tile: 'sand', fill: 0xdcc88e },
  };
}

function desertScenery(): Backdrop {
  const { g, done } = scenery(S, 100, 64);
  const dune = () => Block.Sand;
  for (const [x, z, R, p] of [[C - 82, C - 10, 24, 18], [C + 74, C - 56, 26, 20], [C - 50, C - 84, 28, 17], [C + 20, C - 96, 24, 15]] as const) mountain(g, x, z, R, DESERT + p, DESERT - 2, 930 + R + p, 64, dune);
  sandPyramid(g, C - 6, C - 104, DESERT, 26);
  sandPyramid(g, C + 92, C - 22, DESERT, 18);
  return done();
}
