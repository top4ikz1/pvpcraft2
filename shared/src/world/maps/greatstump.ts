/**
 * Great Stump (giant forest), small arena, 2026-12-22 (owner: replace the neon and lava maps "with something cooler").
 *
 * The top of a cut giant tree, 44 across in a 64 x 64 world; spawns 28 apart. The floor is its wood, with every growth
 * ring drawn in it, and the torn bark stands up one or two blocks along parts of the edge. A giant axe is still stuck in
 * each half; mushrooms as big as houses and a young tree grow on the moss. Over the edge it is a long way down.
 */
import { Block, World, type Backdrop, type MapDef } from '../world.ts';
import { hash2 } from '../../util/rng.ts';
import { arena, decorate, scenery, tree, twin, vnoise } from '../mapkit.ts';
import { jungleRing, oval, symNoise, terrain, type Terrain } from './openkit.ts';
import { bigMushroom, sweep } from './propkit.ts';

const S = 64, HEIGHT = 50, G = 26, C = S / 2, SPAWN_Z = C - 14;

function stumpTerrain(): Terrain {
  return terrain({ S, seed: 1111, spawn: [C, SPAWN_Z], shape: oval(S, 22, 22, 2, 0.12, 1112), hills: [] });
}

export function greatStump(): MapDef {
  const w = new World(S, HEIGHT, S);
  const g = arena(w);
  const t = stumpTerrain();
  const moss = (x: number, z: number) => vnoise(x, z, 6, 1113) + (Math.hypot(x + 0.5 - (C + 11), z + 0.5 - (C - 12)) < 6 ? 0.4 : 0) > 0.86;
  for (let z = 0; z < C; z++) {
    for (let x = 0; x < S; x++) {
      const e = t.edge(x, z), d = Math.hypot(x + 0.5 - C, z + 0.5 - C);
      // The trunk: it spreads a little towards the roots.
      for (let y = 2; y < G; y++) if (e < 1 + Math.max(0, 12 - y) * 0.012) twin(g, x, y, z, e > 0.86 || y < 6 ? Block.JungleLog : Block.Planks);
      if (!t.inside(x, z)) continue;
      const bark = e > 0.92;
      const ring = (d + symNoise(S, x, z, 9, 1114) * 5) % 3.1 < 0.95;
      const a = Math.atan2(z + 0.5 - C, x + 0.5 - C);
      const crack = d > 7 && d < 19 && Math.abs(Math.sin(a * 3 + symNoise(S, x, z, 5, 1115) * 1.2)) * d < 0.55;
      twin(g, x, G, z, bark ? Block.JungleLog : moss(x, z) ? Block.Moss : crack ? Block.SpruceLog : ring ? Block.SprucePlanks : d < 2.2 ? Block.RedPlanks : Block.Planks);
      if (bark) {
        const h = Math.floor(symNoise(S, x, z, 6, 1116) * 6) - 1;
        for (let k = 1; k <= Math.min(2, h); k++) twin(g, x, G + k, z, Block.JungleLog);
      }
    }
  }
  // The axe: its steel head sunk into the wood, the handle leaning up and away.
  const ax = C - 11, az = C - 3;
  for (let u = -3; u <= 3; u++) for (let h = 0; h <= 4; h++) {
    if (Math.abs(u) > 1.5 + (4 - h) * 0.6) continue;
    twin(g, ax, G + h, az + u, h === 0 ? Block.Metal : Block.Metal);
    if (h >= 2 && Math.abs(u) < 2) twin(g, ax + 1, G + h, az + u, Block.Metal);
  }
  sweep(g, [[ax + 0.5, G + 4.5, az + 0.5], [ax + 4, G + 8, az - 1.5], [ax + 8.5, G + 15, az - 4]], () => 0.8, Block.SpruceLog);
  sweep(g, [[ax + 8.2, G + 14.4, az - 3.8], [ax + 9, G + 16, az - 4.3]], () => 1.3, Block.RedPlanks, false);
  // Mushrooms, a young tree and small growth on the moss.
  bigMushroom(g, C + 12, G + 1, C - 12, 6, 4.4, 1);
  bigMushroom(g, C + 8, G + 1, C - 16, 4, 2.8, 2);
  tree(g, C - 13, G + 1, C - 12, 5, Block.OakLog, Block.OakLeaves, 1117);
  for (let z = 0; z < C; z++) for (let x = 0; x < S; x++) {
    if (g.get(x, G, z) !== Block.Moss) continue;
    const v = hash2(x, z, 1118);
    if (v < 0.42) decorate(g, x, G + 1, z, v < 0.1 ? Block.MushroomRed : v < 0.18 ? Block.MushroomBrown : v < 0.3 ? Block.Fern : Block.TallGrass);
  }

  return {
    id: 'great_stump',
    name: 'Great Stump',
    theme: 'Giant forest',
    world: w,
    spawns: [
      { x: C, y: G + 1, z: SPAWN_Z, yaw: 0 },
      { x: C, y: G + 1, z: S - SPAWN_Z, yaw: 180 },
    ],
    view: { x: C + 26, y: G + 17, z: C - 29, yaw: 42, pitch: 27 },
    skyTop: 0x5c9fd8,
    skyHorizon: 0xdff0d0,
    fog: 0xc6dfb4,
    voidY: G - 12,
    below: 'void',
    notes: {
      size: '64 x 64 blocks (the stump 44 across)',
      hazards: 'The drop over the edge on every side (out), partly behind torn bark one or two blocks high',
      features: 'Flat wood with growth rings and cracks, torn bark along parts of the edge, a giant axe stuck in each half, two giant mushrooms and a young tree on the moss of each half',
    },
    backdrop: stumpScenery,
    plane: { y: 7, tile: 'jungle_leaves', fill: 0x2c5418 },
  };
}

function stumpScenery(): Backdrop {
  const { g, done } = scenery(S, 84, 84);
  jungleRing(g, stumpTerrain(), 5, 12, 50, 78, 1120);
  return done();
}
