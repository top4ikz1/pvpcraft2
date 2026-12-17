/**
 * Highland Isle (sky islands), big open arena, 2026-12-09 (owner: "i need big open maps, small open maps etc"; open
 * rolling ground, gentle hills, no buildings).
 *
 * One island 80 x 104 in a 128 x 128 world; spawns 66 apart. Open highland on four levels, nothing to hide behind:
 * - across the middle, a long grassy ridge (+2);
 * - on one side of each half, a big hill (+4) with a rocky top, joined to the ridge;
 * - on the other side, a smaller hill (+2);
 * - between each spawn and the ridge, a pond; near each long edge, a second pond whose stream pours off the island.
 * Dirt paths run from each spawn, ringed with mossy stones, past the pond to the ridge. Flower meadows in patches; a
 * few trees grow at the rim only. The void is on every side; floating islands far round it.
 */
import { Block, World, type Backdrop, type MapDef } from '../world.ts';
import { hash2 } from '../../util/rng.ts';
import { arena, bigTree, scatter, scenery, tree, vnoise } from '../mapkit.ts';
import { edgeVines, falls, lay, onLine, oval, ring, skyBottom, skyIslands, terrain, type Terrain } from './openkit.ts';

const S = 128;
const HEIGHT = 56;
/** Level 0 of the island: players stand at G + 1. */
const G = 30;
const C = S / 2;
const SPAWN_Z = C - 33;

function highlandTerrain(): Terrain {
  return terrain({
    S,
    seed: 821,
    spawn: [C, SPAWN_Z],
    shape: oval(S, 40, 52, 2.4, 0.14, 822),
    hills: [
      { x: C - 16, z: C, x2: C + 16, z2: C, r: 8, rz: 6.5, h: 2, flat: 0.4, mid: true },
      { x: C + 22, z: C - 14, r: 14, rz: 11, h: 4, flat: 0.3 },
      { x: C - 23, z: C - 21, r: 9, rz: 8, h: 2, flat: 0.4 },
    ],
    pools: [
      { x: C - 8, z: C - 19, r: 4.6, rz: 3.4, depth: 2, bed: Block.Sand },
      { x: C - 31, z: C - 4, r: 3.6, rz: 2.8, depth: 1, bed: Block.Sand },
      { x: C - 34, z: C - 4, x2: C - 43, z2: C - 4, r: 0.9, depth: 1, toEdge: true, bed: Block.Gravel },
    ],
  });
}

export function highlandIsle(): MapDef {
  const w = new World(S, HEIGHT, S);
  const g = arena(w);
  const t = highlandTerrain();
  const path = (x: number, z: number) => onLine(x, z, [[C, SPAWN_Z + 3], [C, C - 22], [C + 3, C - 7]], 1.3, 0.5, 823);
  lay(g, t, G, skyBottom(t, G, 22, 824), (x, y, z, under) => {
    if (under === 0) {
      if (t.shore(x, z)) return Block.Sand;
      if (ring(x, z, C, SPAWN_Z, 2.6, 3.5)) return hash2(x, z, 825) < 0.5 ? Block.MossyCobblestone : Block.Cobblestone;
      if (path(x, z)) return Block.Path;
      if (t.level(x, z) === 4) {
        const v = vnoise(x, z, 3, 826);
        if (v > 0.68) return Block.Stone;
        if (v > 0.56) return hash2(x, z, 827) < 0.5 ? Block.Cobblestone : Block.MossyCobblestone;
      }
      return Block.Grass;
    }
    if (under < 3) return Block.Dirt;
    return vnoise(x + y, z - y, 4, 828) > 0.78 ? Block.Gravel : Block.Stone;
  });
  falls(g, t, G, G - 36);
  edgeVines(g, t, G, 829, 0.5, 7);

  // A few trees, only out at the rim (never between the spawns and the middle).
  for (const [i, a] of [200, 228, 316, 342].entries()) {
    const r = (a * Math.PI) / 180;
    let x = Math.round(C + Math.cos(r) * 40 * 0.86), z = Math.round(C + Math.sin(r) * 52 * 0.86);
    while (!t.inside(x, z) || t.rim(x, z) || t.pool(x, z)) [x, z] = [x + Math.sign(C - x), z + Math.sign(C - z)];
    const y = G + t.level(x, z) + 1;
    if (i % 2 === 0) bigTree(g, x, y, z, 5, Block.OakLog, Block.OakLeaves, 3, 830 + i);
    else tree(g, x, y, z, 5, Block.BirchLog, Block.BirchLeaves, 830 + i);
  }

  // Flower meadows in patches, grass and ferns elsewhere.
  scatter(g, 840, (v, x, _y, z) => {
    if (ring(x, z, C, SPAWN_Z, 0, 2.6)) return 0;
    const meadow = vnoise(x, z, 8, 841) > 0.6;
    const flower = () => {
      const k = hash2(z, x, 842);
      return k < 0.45 ? Block.FlowerRed : k < 0.9 ? Block.FlowerYellow : Block.MushroomRed;
    };
    if (v < (meadow ? 0.24 : 0.025)) return flower();
    if (v < (meadow ? 0.32 : 0.12)) return Block.TallGrass;
    if (v < (meadow ? 0.34 : 0.14)) return Block.Fern;
    return 0;
  });

  return {
    id: 'highland_isle',
    name: 'Highland Isle',
    theme: 'Sky islands',
    world: w,
    spawns: [
      { x: C, y: G + 1, z: SPAWN_Z, yaw: 0 },
      { x: C, y: G + 1, z: S - SPAWN_Z, yaw: 180 },
    ],
    view: { x: C + 58, y: G + 28, z: C - 58, yaw: 45, pitch: 22 },
    skyTop: 0x4f8fe6,
    skyHorizon: 0xd6e8f8,
    fog: 0xd0e2f2,
    voidY: G - 24,
    below: 'void',
    notes: {
      size: '128 x 128 blocks (the island 80 x 104)',
      hazards: 'The void on every side; two ponds on each side (water slows you and stops critical hits), one with a stream pouring off the edge',
      features: 'Open highland: a long ridge (+2) across the middle, a big hill (+4) with a rocky top on one side of each half and a smaller hill (+2) on the other, a pond between each spawn and the ridge, flower meadows, a dirt path from each spawn to the ridge, a few trees at the rim only',
    },
    backdrop: highlandScenery,
  };
}

function highlandScenery(): Backdrop {
  const { g, done } = scenery(S, 116, 92);
  skyIslands(g, highlandTerrain(), G, 13, 70, 108, 850);
  return done();
}
