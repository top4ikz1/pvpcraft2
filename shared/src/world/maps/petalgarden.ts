/**
 * Petal Garden (sky islands), small open arena, 2026-12-23 (owner: "make some that are like open and yk detailed fun").
 *
 * A cherry garden on a floating island, 44 x 56 in a 64 x 64 world; spawns 32 apart. The floor is a lawn with one gentle
 * mound on each half. A koi stream runs across the middle under a low red bridge and pours off both sides; stepping
 * stones cross it. Cherry trees stand only at the rim, their petals lie on the grass. A round red gate opens behind
 * each spawn, with raked sand and stone lanterns round it.
 */
import { Block, World, type Backdrop, type MapDef } from '../world.ts';
import { hash2 } from '../../util/rng.ts';
import { arena, box, cherryTree, decorate, floatIsland, scatter, scenery, topOf, tree, twin, vnoise } from '../mapkit.ts';
import { edgeVines, falls, lay, onLine, oval, ring, skyBottom, terrain, type Terrain } from './openkit.ts';
import { hoop } from './funkit.ts';

const S = 64, HEIGHT = 50, G = 28, C = S / 2, SPAWN_Z = C - 16;

function garden(): Terrain {
  return terrain({
    S, seed: 1201, spawn: [C, SPAWN_Z],
    shape: oval(S, 22, 28, 3, 0.12, 1202),
    hills: [{ x: C - 12, z: C - 14, r: 8, rz: 7, h: 2, flat: 0.3 }],
    pools: [{ x: C - 24, z: C - 7, x2: C, z2: C, r: 2.6, depth: 1, bed: Block.Sand, toEdge: true }],
  });
}

export function petalGarden(): MapDef {
  const w = new World(S, HEIGHT, S);
  const g = arena(w);
  const t = garden();
  const trees = [[C - 17, C - 17], [C + 15, C - 18], [C + 18, C - 5], [C - 5, C - 25]] as const;
  const under = (x: number, z: number) => Math.min(...trees.map(([a, b]) => Math.hypot(x - a, z - b)));
  lay(g, t, G, skyBottom(t, G, 16, 1203), (x, y, z, k) => {
    if (k === 0) {
      if (t.shore(x, z)) return hash2(x, z, 1204) < 0.45 ? Block.MossyCobblestone : Block.Sand;
      if (ring(x, z, C, SPAWN_Z, 0, 3.4)) return ring(x, z, C, SPAWN_Z, 2.4, 3.4) ? Block.StoneBricks : Block.Polished;
      // Raked sand behind the spawn: rings round two dark stones.
      if (ring(x, z, C + 7, C - 20, 0, 4.6)) return Math.floor(Math.hypot(x + 0.5 - C - 7, z + 0.5 - C + 20)) % 2 ? Block.Sand : Block.Gravel;
      if (onLine(x, z, [[C, SPAWN_Z], [C + 2, C - 9], [C, C - 2]], 1.3, 0.5, 1205)) return hash2(x, z, 1206) < 0.3 ? Block.Cobblestone : Block.Path;
      if (under(x, z) < 6 && hash2(x, z, 1207) < 0.42 - under(x, z) * 0.05) return Block.WoolPink;
      return vnoise(x, z, 6, 1208) > 0.74 ? Block.Moss : Block.Grass;
    }
    if (k < 3) return Block.Dirt;
    return vnoise(x + y, z - y, 4, 1209) > 0.7 ? Block.MossyCobblestone : Block.Stone;
  });
  falls(g, t, G, G - 26);
  edgeVines(g, t, G, 1210, 0.3, 3);
  // The bridge over the stream in the middle: three planks wide, one block up, with red rails.
  for (let z = C - 4; z < C; z++) for (let x = C - 2; x < C + 2; x++) twin(g, x, G + 1, z, x === C - 2 || x === C + 1 ? Block.RedPlanks : Block.SprucePlanks);
  for (const x of [C - 2, C + 1]) twin(g, x, G + 2, C - 4, Block.RedPlanks);
  // Stepping stones across the stream, halfway to each side.
  for (const [x, z] of [[C - 12, C - 6], [C - 12, C - 4], [C - 12, C - 2]] as const) if (t.pool(x, z)) twin(g, x, G + t.level(x, z), z, Block.Polished);
  // Koi: gold and orange under the water.
  for (const [x, z] of [[C - 7, C - 2], [C - 8, C - 2], [C - 16, C - 5], [C - 4, C - 1]] as const) if (t.pool(x, z)) twin(g, x, G - 1, z, Block.WoolOrange);
  for (const [i, [x, z]] of trees.entries()) cherryTree(g, x, topOf(g, x, z) + 1, z, i === 3 ? 7 : 6, 1211 + i);
  // The round gate behind the spawn, on a stone foot.
  box(g, C - 5, G + 1, C - 23, C + 4, G + 1, C - 23, Block.StoneBricks);
  hoop(g, C, G + 5.5, C - 22.5, 4.4, 0.9, 'z', () => Block.RedPlanks, G + 2);
  for (const x of [C - 1, C]) twin(g, x, G + 1, C - 23, Block.Polished);
  box(g, C - 3, G + 11, C - 23, C + 2, G + 11, C - 23, Block.BlackstoneBricks);
  // Stone lanterns.
  for (const [x, z] of [[C - 5, C - 11], [C + 5, C - 11], [C + 13, C - 12], [C - 8, C - 20]] as const) {
    const y = topOf(g, x, z);
    twin(g, x, y + 1, z, Block.StoneBricks);
    twin(g, x, y + 2, z, Block.Glowstone);
    twin(g, x, y + 3, z, Block.ChiseledBricks);
  }
  for (const [x, z] of [[C + 6, C - 20], [C + 8, C - 21]] as const) twin(g, x, G + 1, z, Block.Blackstone);
  scatter(g, 1215, (v, x, _y, z) => {
    if (Math.hypot(x + 0.5 - C, z + 0.5 - SPAWN_Z) < 4) return 0;
    const bed = vnoise(x, z, 5, 1216) > 0.62;
    if (v < (bed ? 0.3 : 0.03)) return hash2(z, x, 1217) < 0.6 ? Block.FlowerRed : Block.FlowerYellow;
    return v < (bed ? 0.45 : 0.16) ? Block.TallGrass : v < 0.19 ? Block.Fern : 0;
  });
  for (const [x, z] of [[C + 11, C - 21], [C - 20, C - 11]] as const) decorate(g, x, topOf(g, x, z) + 1, z, Block.CherryLeaves);

  return {
    id: 'petal_garden', name: 'Petal Garden', theme: 'Sky islands', world: w,
    spawns: [{ x: C, y: G + 1, z: SPAWN_Z, yaw: 0 }, { x: C, y: G + 1, z: S - SPAWN_Z, yaw: 180 }],
    view: { x: C + 29, y: G + 19, z: C - 30, yaw: 44, pitch: 27 },
    skyTop: 0x5f8fe8, skyHorizon: 0xf6d8e6, fog: 0xecd6e4, voidY: G - 24, below: 'void',
    notes: {
      size: '64 x 64 blocks (the island 44 x 56)',
      hazards: 'The void on every side; the stream across the middle, one block deep (water slows you and stops critical hits)',
      features: 'A lawn with one mound (+2) on each half, a koi stream with a low bridge (+1) in the middle and stepping stones on both sides, a round gate behind each spawn, raked sand, stone lanterns, four cherry trees on each half, all at the rim',
    },
    backdrop: gardenScenery,
  };
}

function gardenScenery(): Backdrop {
  const { g, done } = scenery(S, 76, 80);
  const isles: [number, number, number, number, number][] = [[-28, G + 7, 20, 8, 12], [4, G - 11, -30, 7, 9], [48, G + 15, -32, 7, 10], [-36, G - 7, -12, 9, 12], [96, G + 4, 0, 7, 9], [22, G + 24, -44, 5, 7]];
  for (const [i, [x, top, z, r, depth]] of isles.entries()) {
    floatIsland(g, x, top, z, r, depth, 1220 + i * 7);
    if (i % 2 === 0) cherryTree(g, x - 1, top + 1, z, 6, 1230 + i);
    else tree(g, x - 1, top + 1, z + 1, 5, Block.CherryLog, Block.CherryLeaves, 1230 + i);
  }
  for (const z of [20, 21]) for (let y = G + 7; y >= G - 28; y--) twin(g, -18, y, z, Block.Water);
  return done();
}
