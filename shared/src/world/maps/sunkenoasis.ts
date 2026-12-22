/**
 * Sunken Oasis (desert), medium open arena, 2026-12-22 (owner on the Ideas board: "add more maps for singleplayer").
 *
 * A flat-topped rock in the desert, 56 x 72 in a 96 x 96 world; spawns 40 apart. The middle is a wide hollow (-2) with a
 * shallow pool and palms on its banks, and dunes (+3 and +2) rise on both sides of each half. The stumps of an old wall
 * stand on the low dunes, two blocks high at most. Past the edge is a drop to the desert, with two pyramids far off.
 */
import { Block, World, type Backdrop, type MapDef } from '../world.ts';
import { hash2 } from '../../util/rng.ts';
import { arena, mountain, ruinWall, scatter, scenery, topOf, vnoise } from '../mapkit.ts';
import { lay, onLine, oval, palm, sandPyramid, terrain, type Terrain } from './openkit.ts';

const S = 96, HEIGHT = 46, G = 20, C = S / 2, SPAWN_Z = C - 20;
/** The desert below: falling off the edge is out. */
const DESERT = 8;

function oasisTerrain(): Terrain {
  return terrain({
    S,
    seed: 951,
    spawn: [C, SPAWN_Z],
    shape: oval(S, 28, 36, 2.8, 0.14, 952),
    hills: [
      { x: C, z: C, r: 17, rz: 14, h: -2, flat: 0.5, mid: true },
      { x: C + 18, z: C - 16, r: 10, rz: 9, h: 3, flat: 0.25 },
      { x: C - 19, z: C - 10, r: 8, rz: 11, h: 2, flat: 0.35 },
    ],
    pools: [{ x: C, z: C, r: 6, rz: 4.6, depth: 1, bed: Block.Sand, mid: true }],
  });
}

export function sunkenOasis(): MapDef {
  const w = new World(S, HEIGHT, S);
  const g = arena(w);
  const t = oasisTerrain();
  const bank = (x: number, z: number) => Math.hypot((x + 0.5 - C) / 10, (z + 0.5 - C) / 8);
  lay(g, t, G, () => DESERT - 1, (x, y, z, under) => {
    if (under === 0) {
      if (t.shore(x, z)) return Block.Sand;
      // A stony edge, so you see where the drop starts against the desert below.
      if (t.rim(x, z) || (t.edge(x, z) > 0.93 && hash2(x, z, 963) < 0.35)) return hash2(z, x, 964) < 0.4 ? Block.Cobblestone : Block.Stone;
      if (t.level(x, z) === -2 && bank(x, z) + (vnoise(x, z, 3, 953) - 0.5) * 0.5 < 1) return Block.Grass;
      if (onLine(x, z, [[C, SPAWN_Z], [C, C - 9]], 1.2, 0.6, 954)) return hash2(x, z, 955) < 0.3 ? Block.CrackedBricks : Block.StoneBricks;
      return Block.Sand;
    }
    if (under < 4) return Block.Sand;
    // The cliff: bands of stone and gravel.
    const band = (y + Math.floor(vnoise(x, z, 6, 956) * 2)) % 5;
    return band === 0 ? Block.Gravel : band === 3 ? Block.Polished : Block.Stone;
  });
  const m = { body: Block.StoneBricks, alt: Block.CrackedBricks, altRate: 0.45, trim: Block.ChiseledBricks };
  ruinWall(g, C - 23, C - 12, C - 17, C - 12, G + t.level(C - 20, C - 12), 2, m, 957, 0.1);
  ruinWall(g, C + 9, C - 20, C + 9, C - 15, G, 2, m, 958, 0.1);
  for (const [x, z, h] of [[C - 9, C - 4, 6], [C + 8, C - 5, 5], [C - 3, C - 8, 6]] as const) palm(g, x, topOf(g, x, z) + 1, z, h, 959);
  scatter(g, 960, (v, x, _y, z) => {
    if (v < 0.24) return Block.TallGrass;
    if (v < 0.3) return Block.Fern;
    return v < 0.34 ? (hash2(z, x, 961) < 0.5 ? Block.FlowerRed : Block.FlowerYellow) : 0;
  });

  return {
    id: 'sunken_oasis',
    name: 'Sunken Oasis',
    theme: 'Desert',
    world: w,
    spawns: [
      { x: C, y: G + 1, z: SPAWN_Z, yaw: 0 },
      { x: C, y: G + 1, z: S - SPAWN_Z, yaw: 180 },
    ],
    view: { x: C + 34, y: G + 20, z: C - 36, yaw: 43, pitch: 25 },
    skyTop: 0x4a8fe0,
    skyHorizon: 0xf8e6c2,
    fog: 0xf0dcb0,
    voidY: G - 9,
    below: 'void',
    notes: {
      size: '96 x 96 blocks (the rock 56 x 72)',
      hazards: 'The drop to the desert on every side (out); the pool in the middle slows you and stops critical hits',
      features: 'Open sand: a wide hollow (-2) in the middle with a shallow pool, grass and palms, a high dune (+3) and a low one (+2) on each half, the stumps of an old wall (two blocks high at most), a paved path from each spawn down to the water',
    },
    backdrop: oasisScenery,
    plane: { y: DESERT + 0.9, tile: 'sand', fill: 0xdcc88e },
  };
}

function oasisScenery(): Backdrop {
  const { g, done } = scenery(S, 100, 64);
  for (const [x, z, R, p] of [[C - 80, C - 34, 26, 18], [C + 78, C - 62, 24, 16], [C - 34, C - 92, 30, 20], [C + 84, C - 4, 22, 15]] as const) mountain(g, x, z, R, DESERT + p, DESERT - 2, 962 + R + p, 64, () => Block.Sand);
  sandPyramid(g, C + 26, C - 100, DESERT, 24);
  return done();
}
