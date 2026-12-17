/**
 * Meadow Isle (sky islands), small open arena, 2026-12-09 (owner: "i need big open maps, small open maps etc"; open
 * rolling ground, gentle hills, no buildings).
 *
 * One island 36 x 48 in a 64 x 64 world; spawns 30 apart, in sight of each other. An open meadow on three levels:
 * - in the middle, a broad mound (+2) with a ring of flowers on top;
 * - on one side of each half, a knoll (+1);
 * - on the other side, a pond with a sandy shore and a stream that pours off the edge.
 * A dirt path runs from each spawn, marked by a ring of mossy stones in the grass, to the mound. The void is on every
 * side; floating islands with trees and waterfalls float far round it.
 */
import { Block, World, type Backdrop, type MapDef } from '../world.ts';
import { hash2 } from '../../util/rng.ts';
import { arena, scatter, scenery, vnoise } from '../mapkit.ts';
import { edgeVines, falls, lay, onLine, oval, ring, skyBottom, skyIslands, terrain, type Terrain } from './openkit.ts';

const S = 64;
const HEIGHT = 46;
/** Level 0 of the meadow: players stand at G + 1. */
const G = 28;
const C = S / 2;
const SPAWN_Z = C - 15;

function meadowTerrain(): Terrain {
  return terrain({
    S,
    seed: 701,
    spawn: [C, SPAWN_Z],
    shape: oval(S, 18, 24, 2.4, 0.16, 702),
    hills: [
      { x: C, z: C, r: 9, rz: 6.5, h: 2, flat: 0.45, mid: true },
      { x: C + 10.5, z: C - 8, r: 5.5, rz: 4.5, h: 1, flat: 0.45 },
    ],
    pools: [
      { x: C - 9.5, z: C - 6, r: 4, rz: 3.2, depth: 1, bed: Block.Sand },
      { x: C - 13, z: C - 6, x2: C - 20, z2: C - 6, r: 0.9, depth: 1, toEdge: true, bed: Block.Gravel },
    ],
  });
}

export function meadowIsle(): MapDef {
  const w = new World(S, HEIGHT, S);
  const g = arena(w);
  const t = meadowTerrain();
  const path = (x: number, z: number) => onLine(x, z, [[C, SPAWN_Z + 3], [C, C - 4]], 1.3, 0.5, 703);
  lay(g, t, G, skyBottom(t, G, 16, 704), (x, y, z, under) => {
    if (under === 0) {
      if (t.shore(x, z)) return Block.Sand;
      if (ring(x, z, C, SPAWN_Z, 2.6, 3.5)) return hash2(x, z, 705) < 0.5 ? Block.MossyCobblestone : Block.Cobblestone;
      if (path(x, z)) return Block.Path;
      return Block.Grass;
    }
    if (under < 3) return Block.Dirt;
    return vnoise(x + y, z - y, 4, 706) > 0.78 ? Block.Gravel : Block.Stone;
  });
  falls(g, t, G, G - 30);
  edgeVines(g, t, G, 707, 0.5, 6);

  // Flowers: a ring on the mound, thicker meadows in patches, grass and ferns elsewhere.
  scatter(g, 708, (v, x, y, z) => {
    const flower = () => (hash2(z, x, 709) < 0.55 ? Block.FlowerRed : Block.FlowerYellow);
    if (y === G + 2 && ring(x, z, C, C, 3.6, 5)) return v < 0.75 ? flower() : 0;
    if (ring(x, z, C, SPAWN_Z, 0, 2.6)) return 0;
    const meadow = vnoise(x, z, 6, 710) > 0.6;
    if (v < (meadow ? 0.22 : 0.03)) return flower();
    if (v < (meadow ? 0.3 : 0.13)) return Block.TallGrass;
    if (v < (meadow ? 0.32 : 0.15)) return Block.Fern;
    return 0;
  });

  return {
    id: 'meadow_isle',
    name: 'Meadow Isle',
    theme: 'Sky islands',
    world: w,
    spawns: [
      { x: C, y: G + 1, z: SPAWN_Z, yaw: 0 },
      { x: C, y: G + 1, z: S - SPAWN_Z, yaw: 180 },
    ],
    view: { x: C + 30, y: G + 16, z: C - 30, yaw: 45, pitch: 22 },
    skyTop: 0x5590e6,
    skyHorizon: 0xcfe4f6,
    fog: 0xcde0f0,
    voidY: G - 24,
    below: 'void',
    notes: {
      size: '64 x 64 blocks (the island 36 x 48)',
      hazards: 'The void on every side; a pond on each side (water slows you and stops critical hits) and where its stream pours off the edge',
      features: 'Open meadow: a broad mound (+2) in the middle with a ring of flowers, a knoll (+1) on one side of each half and a pond with a sandy shore on the other, a dirt path from each spawn to the mound',
    },
    backdrop: meadowScenery,
  };
}

function meadowScenery(): Backdrop {
  const { g, done } = scenery(S, 84, 80);
  skyIslands(g, meadowTerrain(), G, 9, 46, 76, 720);
  return done();
}
