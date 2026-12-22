/**
 * Sky Dojo (sky islands), small flat arena, 2026-12-22 (owner on the Ideas board: "add more maps for singleplayer").
 *
 * A dojo court in the open air: one flat floor, nothing in the way, for practising aim and spacing. The island is 38 x 48
 * in a 64 x 64 world; spawns 28 apart. A plank court with white lines and a ring in the middle, a raked gravel garden
 * round it, stone lanterns along the sides, a red gate behind each spawn and a cherry tree in each corner. The void is on
 * every side.
 */
import { Block, World, type Backdrop, type MapDef } from '../world.ts';
import { hash2 } from '../../util/rng.ts';
import { arena, cherryTree, decorate, scenery, twin, vnoise } from '../mapkit.ts';
import { edgeVines, lay, oval, skyBottom, skyIslands, terrain, type Terrain } from './openkit.ts';

const S = 64, HEIGHT = 48, G = 28, C = S / 2, SPAWN_Z = C - 14;
/** Half the court's width and length. */
const CW = 12, CL = 18;

function dojoTerrain(): Terrain {
  return terrain({ S, seed: 901, spawn: [C, SPAWN_Z], shape: oval(S, 19, 24, 7, 0.05, 902), hills: [] });
}

export function skyDojo(): MapDef {
  const w = new World(S, HEIGHT, S);
  const g = arena(w);
  const t = dojoTerrain();
  lay(g, t, G, skyBottom(t, G, 15, 903), (x, y, z, under) => {
    if (under === 0) {
      const dx = Math.abs(x + 0.5 - C), dz = Math.abs(z + 0.5 - C), d = Math.hypot(dx, dz);
      if (dx < CW && dz < CL) {
        if (d >= 4 && d < 5) return Block.WhiteTile;
        if (d < 1) return Block.WhiteTile;
        if (dz > CL - 5 && dz < CL - 4 && dx < 4) return Block.WhiteTile;
        return dx > CW - 1 || dz > CL - 1 ? Block.SprucePlanks : Block.Planks;
      }
      if (dx < CW + 1 && dz < CL + 1) return Block.StoneBricks;
      if (t.rim(x, z)) return Block.MossyCobblestone;
      // Raked gravel with sand between the rakes, and moss where the trees stand.
      if (Math.hypot(dx - 11.5, dz - 20) < 3) return Block.Moss;
      return Math.floor(dx > CW + 1 ? dx : dz) % 2 === 0 ? Block.Gravel : Block.Sand;
    }
    if (under < 3) return Block.Dirt;
    return vnoise(x + y, z - y, 4, 904) > 0.7 ? Block.MossyCobblestone : Block.Stone;
  });
  edgeVines(g, t, G, 905, 0.35, 3);

  // Trees in the corners, leaning over the garden.
  cherryTree(g, C - 12, G + 1, C - 20, 6, 906);
  cherryTree(g, C + 11, G + 1, C - 20, 6, 907);
  // Stone lanterns along the sides.
  for (const z of [C - 9, C - 1]) {
    for (const x of [C - 15, C + 14]) {
      twin(g, x, G + 1, z, Block.StoneBricks);
      twin(g, x, G + 2, z, Block.Glowstone);
      twin(g, x, G + 3, z, Block.ChiseledBricks);
    }
  }
  // The red gate behind each spawn.
  const gz = C - 21;
  for (let y = G + 1; y <= G + 5; y++) for (const x of [C - 4, C + 3]) twin(g, x, y, gz, Block.RedPlanks);
  for (let x = C - 5; x <= C + 4; x++) twin(g, x, G + 4, gz, Block.RedPlanks);
  for (let x = C - 7; x <= C + 6; x++) twin(g, x, G + 6, gz, Block.BlackstoneBricks);
  for (const x of [C - 7, C + 6]) twin(g, x, G + 7, gz, Block.BlackstoneBricks);
  // Fallen petals on the moss, a fern or two.
  for (let x = C - 19; x < C + 19; x++) {
    for (let z = C - 24; z < C - 15; z++) if (w.get(x, G, z) === Block.Moss && hash2(x, z, 908) < 0.3) decorate(g, x, G + 1, z, hash2(z, x, 909) < 0.5 ? Block.Fern : Block.FlowerRed);
  }

  return {
    id: 'sky_dojo',
    name: 'Sky Dojo',
    theme: 'Sky islands',
    world: w,
    spawns: [
      { x: C, y: G + 1, z: SPAWN_Z, yaw: 0 },
      { x: C, y: G + 1, z: S - SPAWN_Z, yaw: 180 },
    ],
    view: { x: C + 29, y: G + 17, z: C - 31, yaw: 43, pitch: 24 },
    skyTop: 0x6aa0e6,
    skyHorizon: 0xffe3ea,
    fog: 0xf0dde6,
    voidY: G - 22,
    below: 'void',
    notes: {
      size: '64 x 64 blocks (the island 38 x 48)',
      hazards: 'The void on every side',
      features: 'Flat: a plank court 24 x 36 with white lines and a ring in the middle, a raked gravel garden round it, a stone lantern every few blocks along the sides, a red gate behind each spawn, a cherry tree in each corner',
    },
    backdrop: dojoScenery,
  };
}

function dojoScenery(): Backdrop {
  const { g, done } = scenery(S, 84, 80);
  skyIslands(g, dojoTerrain(), G, 9, 48, 78, 910);
  return done();
}
