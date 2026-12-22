/**
 * Stonewatch (castle), large arena, 2026-12-22 (owner on the Ideas board: "add more maps for singleplayer").
 *
 * A castle on a rock, 60 x 80 in a 112 x 112 world; spawns 58 apart, each in front of a closed gate. Most of it is the
 * yard: open grass with cobbled paths. Round it runs a wall (+5) you can walk on, reached by a flight of steps on each
 * side, with a climbable tower in each corner. In the middle are the low remains of the old keep, one step up, open on
 * all four sides. Over the battlements is a long drop to the valley.
 */
import { Block, World, type Backdrop, type MapDef } from '../world.ts';
import { hash2 } from '../../util/rng.ts';
import { arena, mountain, ruinWall, scatter, scenery, spruce, stairs, topOf, tower, tree, twin, vnoise, type Mats } from '../mapkit.ts';
import { onLine } from './openkit.ts';

const S = 112, HEIGHT = 56, G = 22, C = S / 2, SPAWN_Z = C - 29;
/** Half the castle's width and length, to the outer face of the wall. */
const WX = 30, WZ = 40;
/** The wall: how thick, and its walkway's height over the yard. */
const THICK = 3, WALL = 5;
/** The valley below: falling over the wall is out. */
const VALLEY = 7;

const M: Mats = { body: Block.StoneBricks, alt: Block.Cobblestone, altRate: 0.3, trim: Block.ChiseledBricks };
const OLD: Mats = { body: Block.StoneBricks, alt: Block.MossyBricks, altRate: 0.45, trim: Block.CrackedBricks };

export function stonewatch(): MapDef {
  const w = new World(S, HEIGHT, S);
  const g = arena(w);
  const path = (x: number, z: number) => onLine(x, z, [[C, C - WZ], [C, C]], 1.8, 0.6, 1001) || onLine(x, z, [[C - WX + 4, C - 14], [C, C - 14]], 1.2, 0.6, 1002);
  for (let z = C - WZ; z < C; z++) {
    for (let x = C - WX; x < C + WX; x++) {
      const dx = Math.abs(x + 0.5 - C), dz = Math.abs(z + 0.5 - C);
      const wall = dx > WX - THICK || dz > WZ - THICK;
      const face = dx > WX - 1 || dz > WZ - 1;
      for (let y = VALLEY - 1; y <= G; y++) {
        const under = G - y;
        let b: number = Block.Stone;
        if (wall) b = y > G - 5 ? (vnoise(x + y * 2, z - y, 3, 1003) < 0.3 ? Block.Cobblestone : Block.StoneBricks) : vnoise(x + y, z - y, 4, 1004) > 0.6 ? Block.Cobblestone : Block.Stone;
        else if (under === 0) b = path(x, z) ? (hash2(x, z, 1005) < 0.35 ? Block.MossyCobblestone : Block.Cobblestone) : Block.Grass;
        else if (under < 3) b = Block.Dirt;
        twin(g, x, y, z, b);
      }
      if (!wall) continue;
      for (let y = G + 1; y <= G + WALL; y++) {
        const v = vnoise(x + y * 2, z - y, 3, 1006);
        twin(g, x, y, z, y === G + WALL && !face ? Block.Polished : y === G + 1 ? Block.Cobblestone : v < 0.28 ? Block.Cobblestone : v > 0.86 ? Block.CrackedBricks : Block.StoneBricks);
      }
      if (face) {
        twin(g, x, G + WALL + 1, z, Block.StoneBricks);
        const along = dx > WX - 1 ? z : x;
        if (((along % 4) + 4) % 4 < 2) twin(g, x, G + WALL + 2, z, Block.StoneBricks);
      }
    }
  }
  // The gate behind each spawn: closed, with a red banner on each side.
  const gz = C - WZ + THICK - 1;
  for (let x = C - 3; x <= C + 2; x++) {
    for (let y = G + 1; y <= G + 4; y++) {
      const frame = x === C - 3 || x === C + 2 || y === G + 4;
      twin(g, x, y, gz, frame ? Block.ChiseledBricks : y === G + 3 || (x + y) % 2 === 0 ? Block.SprucePlanks : Block.SpruceLog);
    }
  }
  for (const x of [C - 6, C + 5, C - 16, C + 15]) for (let y = G + 2; y <= G + 4; y++) twin(g, x, y, gz, y === G + 2 ? Block.Gold : Block.WoolRed);
  for (const z of [C - 22, C - 8]) for (const x of [C - WX + THICK - 1, C + WX - THICK]) for (let y = G + 2; y <= G + 4; y++) twin(g, x, y, z, y === G + 2 ? Block.Gold : Block.WoolRed);
  // Towers in the corners, doors to the yard.
  tower(g, C - WX, C - WZ, G, 9, 11, M, 2, 0, 1007);
  tower(g, C + WX - 9, C - WZ, G, 9, 11, M, 2, 0, 1008);
  // Steps up to the walkway: along the wall on each side.
  stairs(g, C - WX + THICK, C - 12, G, 0, 1, WALL, 3, Block.Polished);
  stairs(g, C + WX - THICK - 3, C - 26, G, 0, 1, WALL, 3, Block.Polished);
  // The old keep: a low step and the stumps of its walls, open on every side.
  for (let z = C - 8; z < C; z++) for (let x = C - 8; x < C + 8; x++) twin(g, x, G + 1, z, hash2(x, z, 1009) < 0.2 ? Block.MossyBricks : hash2(z, x, 1010) < 0.15 ? Block.CrackedBricks : (x + z) % 2 === 0 ? Block.StoneBricks : Block.Polished);
  ruinWall(g, C - 8, C - 8, C - 3, C - 8, G + 1, 3, OLD, 1011, 0);
  ruinWall(g, C + 2, C - 8, C + 7, C - 8, G + 1, 3, OLD, 1012, 0);
  ruinWall(g, C - 8, C - 7, C - 8, C - 3, G + 1, 3, OLD, 1013, 0);
  ruinWall(g, C + 7, C - 7, C + 7, C - 3, G + 1, 3, OLD, 1014, 0);
  // Two trees and a stack of crates in each half of the yard.
  tree(g, C - 17, G + 1, C - 23, 6, Block.OakLog, Block.OakLeaves, 1015);
  tree(g, C + 15, G + 1, C - 9, 6, Block.OakLog, Block.OakLeaves, 1016);
  for (const [x, y, z] of [[C + 12, 1, C - 31], [C + 13, 1, C - 31], [C + 13, 2, C - 31], [C + 13, 1, C - 30]] as const) twin(g, x, G + y, z, Block.SprucePlanks);
  scatter(g, 1017, (v, x, _y, z) => {
    const meadow = vnoise(x, z, 6, 1018) > 0.62;
    if (v < (meadow ? 0.12 : 0.02)) return hash2(z, x, 1019) < 0.5 ? Block.FlowerYellow : Block.FlowerRed;
    return v < (meadow ? 0.26 : 0.1) ? Block.TallGrass : 0;
  });

  return {
    id: 'stonewatch',
    name: 'Stonewatch',
    theme: 'Castle',
    world: w,
    spawns: [
      { x: C, y: G + 1, z: SPAWN_Z, yaw: 0 },
      { x: C, y: G + 1, z: S - SPAWN_Z, yaw: 180 },
    ],
    view: { x: C + 46, y: G + 28, z: C - 50, yaw: 43, pitch: 25 },
    skyTop: 0x4f86cf,
    skyHorizon: 0xdbe7f0,
    fog: 0xcfdde8,
    voidY: G - 10,
    below: 'void',
    notes: {
      size: '112 x 112 blocks (the castle 60 x 80)',
      hazards: 'The drop over the battlements into the valley (out); a fall of five blocks from the walkway to the yard',
      features: 'An open grass yard 54 x 74 with cobbled paths, a wall round it with a walkway (+5) and steps up on each side, a climbable tower in each corner (+11), the low remains of a keep (+1) in the middle, open on all four sides, two trees and a few crates on each half, a closed gate behind each spawn',
    },
    backdrop: valleyScenery,
    plane: { y: VALLEY + 0.9, tile: 'spruce_leaves', fill: 0x2f4a30 },
  };
}

function valleyScenery(): Backdrop {
  const { g, done } = scenery(S, 104, 74);
  const slope = (peak: number) => (x: number, y: number, z: number, under: number, top: number) => {
    if (top > VALLEY + peak * 0.55 + vnoise(x, z, 5, 1020) * 6) return under < 2 ? Block.Snow : Block.Stone;
    if (y > VALLEY + peak * 0.3) return vnoise(x + y, z, 5, 1021) > 0.6 ? Block.Gravel : Block.Stone;
    return under === 0 ? Block.Grass : Block.Dirt;
  };
  for (const [x, z, R, p] of [[C - 92, C - 30, 38, 58], [C + 90, C - 52, 34, 50], [C - 38, C - 104, 36, 54], [C + 34, C - 110, 30, 42]] as const) mountain(g, x, z, R, VALLEY + p, VALLEY - 2, 1022 + R, 74, slope(p));
  for (let i = 0; i < 40; i++) {
    const a = (hash2(i, 1, 1023) * Math.PI), r = 74 + hash2(i, 2, 1024) * 50;
    const x = Math.round(C + Math.cos(a) * r), z = Math.round(C - Math.sin(a) * r);
    const y = Math.max(VALLEY, topOf(g, x, z, 40));
    if (y < VALLEY + 16) spruce(g, x, y + 1, z, 8 + Math.floor(hash2(i, 3, 1025) * 6), false, 1026 + i);
  }
  return done();
}
