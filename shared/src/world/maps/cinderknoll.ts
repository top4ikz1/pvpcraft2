/**
 * Cinder Knoll (volcano), small open arena, 2026-12-09 (owner: "i need big open maps, small open maps etc"; open
 * rolling ground, gentle hills, no buildings). 2026-12-14: all volcanic; the snowfields and ice are gone (owner: "cold
 * and hot dont go together").
 *
 * One island 38 x 46 in a lava sea, in a 64 x 64 world; spawns 30 apart, in sight of each other. A ridge of basalt
 * runs corner to corner through the middle, with an ash field of cinders either side (each spawn stands in one), on
 * three levels:
 * - in the middle, a basalt knoll (+2) with veins of magma (harmless to stand on);
 * - in each ash field, a long drift of cinders (+1) and a flat sheet of obsidian;
 * - at each end of the basalt ridge, a lava pool with a magma shore and a lava channel that pours off the edge into
 *   the sea.
 * A gravel track runs from each spawn, ringed with obsidian, to the knoll. Volcanoes stand in the sea.
 */
import { Block, World, type Backdrop, type MapDef } from '../world.ts';
import { hash2 } from '../../util/rng.ts';
import { arena, scenery, vnoise } from '../mapkit.ts';
import { falls, lay, onLine, oval, ring, seaPeaks, terrain, type Terrain } from './openkit.ts';

const S = 64;
const HEIGHT = 46;
/** Level 0 of the island: players stand at G + 1. */
const G = 28;
const C = S / 2;
/** The lava sea's surface is the top of this block. */
const SEA = G - 9;
const SPAWN_Z = C - 15;

function cinderTerrain(): Terrain {
  return terrain({
    S,
    seed: 731,
    spawn: [C, SPAWN_Z],
    shape: oval(S, 19, 23, 2.2, 0.2, 732),
    hills: [
      { x: C, z: C, r: 8, rz: 6, h: 2, flat: 0.45, mid: true },
      { x: C + 13.5, z: C - 11, x2: C + 13.5, z2: C - 2, r: 3.2, h: 1, flat: 0.3 },
    ],
    pools: [
      { x: C - 10, z: C - 9, r: 3, rz: 2.6, depth: 1, fluid: Block.Lava, bed: Block.Basalt },
      { x: C - 13, z: C - 9, x2: C - 21, z2: C - 9, r: 0.8, depth: 1, fluid: Block.Lava, bed: Block.Basalt, toEdge: true },
    ],
  });
}

/** In an ash field: off the basalt ridge, which runs corner to corner through the middle (the same after a half turn). */
const ashAt = (x: number, z: number) => Math.abs(x + 0.5 - C - (z + 0.5 - C) * 0.85) + (vnoise(x, z, 4, 733) - 0.5) * 7 > 8;

export function cinderKnoll(): MapDef {
  const w = new World(S, HEIGHT, S);
  const g = arena(w);
  // The lava sea.
  for (let x = 0; x < S; x++) {
    for (let z = 0; z < S; z++) {
      w.set(x, SEA - 4, z, Block.Basalt);
      for (let y = SEA - 3; y <= SEA; y++) w.set(x, y, z, Block.Lava);
    }
  }
  const t = cinderTerrain();
  const track = (x: number, z: number) => onLine(x, z, [[C, SPAWN_Z + 3], [C, C - 5]], 1.2, 0.6, 734);
  const glassSheet = (x: number, z: number) => Math.hypot((x + 0.5 - (C + 7)) / 3.6, (z + 0.5 - (C - 7)) / 2.7) + (vnoise(x, z, 2, 735) - 0.5) * 0.3 < 1;
  lay(g, t, G, () => SEA - 4, (x, y, z, under, top) => {
    const ash = ashAt(x, z) && t.level(x, z) < 2;
    if (y <= SEA + 1) return hash2(x + y, z, 736) < 0.4 ? Block.Obsidian : Block.Basalt;
    if (under === 0) {
      if (ring(x, z, C, SPAWN_Z, 2.6, 3.5)) return Block.Obsidian;
      if (track(x, z)) return Block.Gravel;
      if (t.shore(x, z)) return Block.Magma;
      if (ash) {
        if (glassSheet(x, z)) return Block.Obsidian;
        const v = vnoise(x, z, 2, 742);                     // cinders: gravel with dark clinker and a few embers
        return v > 0.66 ? Block.Blackstone : hash2(x, z, 743) < 0.04 ? Block.Magma : Block.Gravel;
      }
      const vein = Math.abs(vnoise(x, z, 4, 738) - 0.5) < 0.035;
      if (vein && t.level(x, z) > 0) return Block.Magma;
      return vnoise(x, z, 3, 739) > 0.62 ? Block.Blackstone : Block.Basalt;
    }
    if (ash) return under < 2 ? Block.Gravel : vnoise(x, z + y, 4, 740) > 0.7 ? Block.Blackstone : Block.Basalt;
    return top - y < 3 && vnoise(x + y, z, 3, 741) > 0.7 ? Block.Blackstone : Block.Basalt;
  });
  falls(g, t, G, SEA);

  return {
    id: 'cinder_knoll',
    name: 'Cinder Knoll',
    theme: 'Volcano',
    world: w,
    spawns: [
      { x: C, y: G + 1, z: SPAWN_Z, yaw: 0 },
      { x: C, y: G + 1, z: S - SPAWN_Z, yaw: 180 },
    ],
    view: { x: C + 30, y: G + 16, z: C - 30, yaw: 45, pitch: 22 },
    skyTop: 0x3a2440,
    skyHorizon: 0xe07a46,
    fog: 0xb0583a,
    voidY: SEA - 2,
    below: 'lava',
    notes: {
      size: '64 x 64 blocks (the island 38 x 46)',
      hazards: 'The lava sea all round (out); a lava pool and channel at each end of the basalt ridge (4 HP each half second, step out)',
      features: 'Open ground: a basalt ridge corner to corner with an ash field of cinders either side, a basalt knoll (+2) with magma veins in the middle, a long cinder drift (+1) and an obsidian sheet in each ash field, a lava pool at each end of the ridge with a channel pouring into the sea, a gravel track from each spawn to the knoll',
    },
    backdrop: cinderScenery,
    plane: { y: SEA + 0.86, tile: 'lava', fill: 0xd2581a },
  };
}

function cinderScenery(): Backdrop {
  const { g, done } = scenery(S, 100, 84);
  seaPeaks(g, cinderTerrain(), SEA, 84, 6, 56, 86, 750, 'fire');
  return done();
}
