/**
 * Blossom Shrine (sky island), small size, added 2026-12-09 (owner: "make some like small maps but u can still pick
 * them").
 *
 * A garden island 40 x 54 in a 64 x 64 world, on three levels:
 * - in the middle, a two-roofed pavilion on a stepped stone platform (+1, +2) with an altar under it;
 * - in front of each spawn, a paved yard with stone lanterns, hedges and a gate of cherry wood;
 * - on each player's left, a pond with an arched bridge over it and a stream that falls off the island's edge;
 * - on each player's right, a terrace (+3) with a tea house, a cherry tree and a grotto under it, and a raked gravel
 *   garden with boulders below it;
 * - behind the pond, a cherry grove with a small stone shrine.
 * The void is on every side. Far away, more islands float with cherry trees.
 */
import { Block, World, type Backdrop, type MapDef } from '../world.ts';
import { hash2 } from '../../util/rng.ts';
import {
  box, bush, cherryTree, floatIsland, outcrop, pond, rimVines, scatter, scenery, stairs, tree, twin, vnoise, arena,
  waterColumn, bigTree, type Grid,
} from '../mapkit.ts';

const S = 64;
const HEIGHT = 52;
/** The lawn: players stand at G + 1. */
const G = 28;
const C = S / 2;
/** The terrace on each player's right. */
const T = G + 3;

/** Under 1 on the island (a rounded rectangle 40 x 54 with a ragged edge). */
function island(x: number, z: number): number {
  const dx = Math.abs(x + 0.5 - C) / 20, dz = Math.abs(z + 0.5 - C) / 27;
  return Math.cbrt(dx ** 3 + dz ** 3) + (vnoise(x, z, 4, 31) - 0.5) * 0.08;
}

/** A stone lantern: a base, a post, a lit fire box and a cap. */
function lantern(g: Grid, x: number, y: number, z: number): void {
  twin(g, x, y, z, Block.Polished);
  twin(g, x, y + 1, z, Block.StoneBricks);
  twin(g, x, y + 2, z, Block.Glowstone);
  twin(g, x, y + 3, z, Block.Polished);
}

export function blossomShrine(): MapDef {
  const w = new World(S, HEIGHT, S);
  const g = arena(w);
  const inside = (x: number, z: number, inset = 0) => island(x, z) <= 1 - inset;

  // ---- the island: lawn on top, a ragged rock underside
  for (let z = 0; z < C; z++) {
    for (let x = 0; x < S; x++) {
      const d = island(x, z);
      if (d > 1) continue;
      const tip = hash2(x, z, 35) < 0.05 ? 1 + Math.floor(hash2(x, z, 36) * 3) : 0;
      const depth = 3 + Math.round(17 * Math.pow(1 - d, 0.6) * (0.65 + 0.7 * vnoise(x, z, 4, 33))) + tip;
      for (let y = G - depth; y <= G; y++) twin(g, x, y, z, y === G ? Block.Grass : y > G - 3 ? Block.Dirt : Block.Stone);
    }
  }

  // ---- the terrace on each player's right (+3): a retaining wall of stone round a lawn
  const onTerrace = (x: number, z: number) => x >= 40 && z >= 7 && z <= 19 && inside(x, z, 0.07);
  for (let z = 6; z <= 20; z++) {
    for (let x = 39; x < S; x++) {
      if (!onTerrace(x, z)) continue;
      const rim = !onTerrace(x - 1, z) || !onTerrace(x + 1, z) || !onTerrace(x, z - 1) || !onTerrace(x, z + 1);
      for (let y = G + 1; y <= T; y++) {
        const b = rim ? (vnoise(x + y, z, 2, 41) > 0.68 ? Block.MossyBricks : Block.StoneBricks) : y === T ? Block.Grass : Block.Dirt;
        twin(g, x, y, z, b);
      }
    }
  }
  // Steps up from the yard.
  stairs(g, 37, 13, G, 1, 0, 3, 2, Block.StoneBricks);
  // The grotto under it: a step down from the gravel garden into a low room with a spring and mushrooms.
  const walled = (x: number, z: number) => onTerrace(x, z) && onTerrace(x - 1, z) && onTerrace(x + 1, z) && onTerrace(x, z - 1) && onTerrace(x, z + 1);
  for (let x = 42; x <= 46; x++) {
    for (let z = 11; z <= 17; z++) {
      if (!walled(x, z)) continue;
      twin(g, x, G - 1, z, vnoise(x, z, 2, 42) > 0.6 ? Block.MossyCobblestone : Block.Cobblestone);
      for (let y = G; y <= G + 2; y++) twin(g, x, y, z, Block.Air);
    }
  }
  for (const x of [44, 45]) {
    twin(g, x, G, 19, Block.StoneBricks);
    for (let y = G + 1; y <= G + 2; y++) twin(g, x, y, 19, Block.Air);
    twin(g, x, G - 1, 18, Block.Cobblestone);
    for (let y = G; y <= G + 2; y++) twin(g, x, y, 18, Block.Air);
  }
  // The spring in the grotto's back corner, and a lantern by it.
  for (const x of [45, 46]) {
    twin(g, x, G - 1, 12, Block.Water);
    twin(g, x, G - 2, 12, Block.Stone);
  }
  twin(g, 42, G, 12, Block.Glowstone);
  for (const [x, z] of [[43, 16], [46, 15], [42, 14]] as const) twin(g, x, G, z, hash2(x, z, 43) < 0.5 ? Block.MushroomRed : Block.MushroomBrown);

  // ---- the tea house on the terrace: plank walls between cherry posts, a door to the steps, a window to the middle
  {
    const x0 = 41, x1 = 46, z0 = 10, z1 = 15;
    for (let x = x0; x <= x1; x++) {
      for (let z = z0; z <= z1; z++) {
        twin(g, x, T, z, Block.SprucePlanks);
        const edge = x === x0 || x === x1 || z === z0 || z === z1;
        const corner = (x === x0 || x === x1) && (z === z0 || z === z1);
        for (let y = T + 1; y <= T + 3; y++) twin(g, x, y, z, corner ? Block.CherryLog : edge ? (y === T + 3 ? Block.SpruceLog : Block.SprucePlanks) : Block.Air);
      }
    }
    // Door towards the steps, windows on the other sides.
    for (const z of [12, 13]) for (let y = T + 1; y <= T + 2; y++) twin(g, x0, y, z, Block.Air);
    for (const x of [43, 44]) twin(g, x, T + 2, z1, Block.Air);
    for (const z of [12, 13]) twin(g, x1, T + 2, z, Block.Air);
    for (const x of [43, 44]) twin(g, x, T + 2, z0, Block.Air);
    // A two-step roof with turned-up corners.
    box(g, x0 - 1, T + 4, z0 - 1, x1 + 1, T + 4, z1 + 1, Block.SprucePlanks);
    box(g, x0 + 1, T + 5, z0 + 1, x1 - 1, T + 5, z1 - 1, Block.SprucePlanks);
    box(g, x0 + 2, T + 6, z0 + 2, x1 - 2, T + 6, z1 - 2, Block.SpruceLog);
    for (const [x, z] of [[x0 - 1, z0 - 1], [x1 + 1, z0 - 1], [x0 - 1, z1 + 1], [x1 + 1, z1 + 1]] as const) twin(g, x, T + 5, z, Block.SprucePlanks);
    // Inside: a lantern hanging from the ceiling.
    twin(g, 43, T + 3, 12, Block.Glowstone);
  }
  cherryTree(g, 46, T + 1, 18, 6, 44);
  lantern(g, 41, T + 1, 8);
  lantern(g, 41, T + 1, 18);

  // ---- the spawn yard: paving, stone lanterns, hedges, and a gate towards the middle
  for (let z = 8; z <= 19; z++) {
    for (let x = 28; x <= 36; x++) {
      if (!inside(x, z)) continue;
      const d = Math.hypot(x + 0.5 - C, (z + 0.5 - 13) * 1.1);
      twin(g, x, G, z, d < 2.3 ? Block.Polished : x === 28 || x === 36 ? Block.ChiseledBricks : vnoise(x, z, 2, 51) > 0.7 ? Block.MossyBricks : Block.StoneBricks);
    }
  }
  for (const [x, z] of [[28, 9], [36, 9], [28, 18], [36, 18]] as const) lantern(g, x, G + 1, z);
  for (let z = 9; z <= 18; z++) {
    if (z !== 12 && z !== 13) decorate2(g, 27, G + 1, z, Block.OakLeaves);
    if (z < 13 || z > 15) decorate2(g, 37, G + 1, z, Block.OakLeaves);
  }
  for (let x = 28; x <= 36; x++) if (x < 31 || x > 33) decorate2(g, x, G + 1, 7, Block.OakLeaves);
  // The gate: cherry posts on stone feet, a tie beam and a top beam with its ends turned up.
  {
    const z = 21;
    for (const x of [28, 36]) {
      twin(g, x, G, z, Block.Polished);
      for (let y = G + 1; y <= G + 5; y++) twin(g, x, y, z, Block.CherryLog);
    }
    for (let x = 27; x <= 37; x++) if (x !== 28 && x !== 36) twin(g, x, G + 4, z, Block.SprucePlanks);
    for (let x = 26; x <= 38; x++) twin(g, x, G + 6, z, Block.SpruceLog);
    twin(g, 26, G + 7, z, Block.SpruceLog);
    twin(g, 38, G + 7, z, Block.SpruceLog);
    twin(g, C - 1, G + 5, z, Block.ChiseledBricks);
    twin(g, C, G + 5, z, Block.ChiseledBricks);
  }
  // The path from the yard through the gate to the platform.
  for (let z = 20; z <= 24; z++) for (let x = 30; x <= 33; x++) twin(g, x, G, z, x === 30 || x === 33 ? Block.Gravel : Block.Path);

  // ---- the pavilion in the middle: a stepped platform, four posts, two roofs, an altar
  for (let z = 25; z < C; z++) {
    for (let x = 25; x <= 38; x++) {
      const innerStep = x >= 27 && x <= 36 && z >= 27;
      const top = innerStep ? G + 2 : G + 1;
      const rim = innerStep ? x === 27 || x === 36 || z === 27 : x === 25 || x === 38 || z === 25;
      for (let y = G; y <= top; y++) twin(g, x, y, z, y === top ? (rim ? Block.ChiseledBricks : innerStep ? Block.Polished : Block.StoneBricks) : Block.StoneBricks);
    }
  }
  for (const [x, z] of [[28, 28], [35, 28], [28, 35], [35, 35]] as const) for (let y = G + 3; y <= G + 6; y++) twin(g, x, y, z, Block.SpruceLog);
  // Beams between the posts, then the first roof (12 x 12) with its corners turned up.
  for (let i = 28; i <= 35; i++) {
    twin(g, i, G + 6, 28, Block.SpruceLog);
    twin(g, 28, G + 6, i, Block.SpruceLog);
  }
  box(g, 26, G + 7, 26, 37, G + 7, C - 1, Block.SprucePlanks);
  for (const [x, z] of [[26, 26], [37, 26]] as const) twin(g, x, G + 8, z, Block.SprucePlanks);
  // The upper storey: plank walls with log corners, a window each side, and the second roof with a gold finial.
  for (let x = 30; x <= 33; x++) {
    for (let z = 30; z <= 33; z++) {
      const edge = x === 30 || x === 33 || z === 30 || z === 33;
      if (!edge) continue;
      const corner = (x === 30 || x === 33) && (z === 30 || z === 33);
      for (let y = G + 8; y <= G + 9; y++) twin(g, x, y, z, corner ? Block.SpruceLog : Block.SprucePlanks);
    }
  }
  box(g, 29, G + 10, 29, 34, G + 10, C - 1, Block.SprucePlanks);
  for (const [x, z] of [[29, 29], [34, 29]] as const) twin(g, x, G + 11, z, Block.SprucePlanks);
  for (const [x, z] of [[31, 31], [32, 31]] as const) {
    twin(g, x, G + 11, z, Block.SprucePlanks);
    twin(g, x, G + 12, z, Block.Gold);
  }
  // The altar: a carved block under the roof, a lantern on each side.
  for (const [x, z] of [[31, 31], [32, 31]] as const) twin(g, x, G + 3, z, Block.ChiseledBricks);
  lantern(g, 26, G + 2, 26);
  lantern(g, 37, G + 2, 26);

  // ---- the pond on each player's left: stone rim, stepping stones, an arched bridge, a stream off the edge
  const PX = 20.5, PZ = 22.5;
  pond(g, PX, PZ, 4.3, G, 2, Block.MossyCobblestone, 61, Block.Water, Block.Gravel);
  // The stream: west from the pond to the edge, then down the island's side.
  {
    let edge = 16;
    while (edge > 0 && inside(edge - 1, 22) && inside(edge - 1, 23)) edge--;
    for (let x = edge; x <= 16; x++) {
      for (const z of [22, 23]) {
        twin(g, x, G, z, Block.Water);
        twin(g, x, G - 1, z, Block.Gravel);
        for (let y = G + 1; y <= G + 2; y++) twin(g, x, y, z, Block.Air);
      }
      for (const z of [21, 24]) if (w.get(x, G, z) === Block.Grass) twin(g, x, G, z, Block.MossyCobblestone);
    }
    for (const z of [22, 23]) waterColumn(g, edge - 1, z, G, G - 22);
  }
  // The bridge: an arch of planks across the pond, cherry rails.
  {
    const heights = [0, 0, 1, 1, 2, 2, 2, 2, 1, 1, 0, 0];
    for (let i = 0; i < heights.length; i++) {
      const z = 17 + i, y = G + heights[i]!;
      for (const x of [20, 21]) {
        twin(g, x, y, z, Block.SprucePlanks);
        for (let k = 1; k <= 3; k++) twin(g, x, y + k, z, Block.Air);
      }
      if (i === 0 || i === heights.length - 1 || i === 4 || i === 7) {
        for (const x of [19, 22]) {
          twin(g, x, y + 1, z, Block.CherryLog);
          for (let k = y; k > G - 2 && !w.solid(x, k, z); k--) twin(g, x, k, z, Block.CherryLog);
        }
      }
    }
  }
  // Stepping stones across the pond's near end, either side of the bridge.
  for (const x of [16, 18, 23, 25]) if (w.get(x, G, 20) === Block.Water) twin(g, x, G, 20, Block.Polished);

  // ---- the raked gravel garden below the terrace: gravel raked in rings round three boulders, a stone kerb
  {
    const rocks: [number, number][] = [[42.5, 24.5], [46.5, 27.5], [43, 29.5]];
    for (let x = 39; x <= 49; x++) {
      for (let z = 22; z <= 31; z++) {
        if (!inside(x, z, 0.06)) continue;
        const kerb = x === 39 || x === 49 || z === 22 || !inside(x + 1, z, 0.06);
        if (kerb) {
          twin(g, x, G, z, Block.Polished);
          continue;
        }
        const d = Math.min(...rocks.map(([rx, rz]) => Math.hypot(x + 0.5 - rx, z + 0.5 - rz)));
        twin(g, x, G, z, d < 4 && Math.round(d) % 2 === 0 ? Block.Sand : Block.Gravel);
      }
    }
    outcrop(g, 42, 24, G + 1, [[2, 1], [1, 1]], Block.Stone, Block.MossyCobblestone);
    outcrop(g, 46, 27, G + 1, [[1, 2], [3, 2]], Block.Stone, Block.MossyCobblestone);
    outcrop(g, 43, 29, G + 1, [[1]], Block.MossyCobblestone);
  }

  // ---- the cherry grove behind the pond, with a small stone shrine
  {
    const x0 = 22, z0 = 8;
    box(g, x0, G + 1, z0, x0 + 2, G + 1, z0 + 2, Block.StoneBricks);
    twin(g, x0 + 1, G + 2, z0 + 1, Block.ChiseledBricks);
    twin(g, x0 + 1, G + 3, z0 + 1, Block.ChiseledBricks);
    box(g, x0 - 1, G + 4, z0 - 1, x0 + 3, G + 4, z0 + 3, Block.SprucePlanks);
    box(g, x0, G + 5, z0, x0 + 2, G + 5, z0 + 2, Block.SprucePlanks);
    for (const [x, z] of [[x0, z0], [x0 + 2, z0], [x0, z0 + 2], [x0 + 2, z0 + 2]] as const) for (let y = G + 2; y <= G + 3; y++) twin(g, x, y, z, Block.CherryLog);
  }
  for (const [x, z, h] of [[20, 13, 6], [25, 16, 5]] as const) cherryTree(g, x, G + 1, z, h, 70 + x);
  cherryTree(g, 22, G + 1, 31, 5, 74);
  tree(g, 40, G + 1, 21, 4, Block.CherryLog, Block.CherryLeaves, 75);
  bigTree(g, 16, G + 1, 28, 4, Block.OakLog, Block.OakLeaves, 2, 76);
  for (const [x, z] of [[18, 10], [26, 19], [24, 27], [37, 24], [16, 17]] as const) bush(g, x, G + 1, z, Block.OakLeaves, 80 + x);
  for (const [x, z] of [[47, 21], [27, 22]] as const) bush(g, x, G + 1, z, Block.CherryLeaves, 85 + x);

  // ---- plants and vines
  scatter(g, 91, (v, x, _y, z) => {
    const grove = x < 27 && z < 20;
    if (v < (grove ? 0.06 : 0.09)) return Block.TallGrass;
    if (v < (grove ? 0.1 : 0.11)) return Block.Fern;
    if (v < (grove ? 0.17 : 0.13)) return hash2(z, x, 92) < 0.55 ? Block.FlowerRed : Block.FlowerYellow;
    return 0;
  });
  rimVines(g, G, 93, 0.45, 5);

  return {
    id: 'blossom_shrine',
    name: 'Blossom Shrine',
    theme: 'Sky island garden',
    world: w,
    spawns: [
      { x: C, y: G + 1, z: 13, yaw: 0 },
      { x: C, y: G + 1, z: S - 13, yaw: 180 },
    ],
    view: { x: C + 27, y: G + 19, z: C - 29, yaw: 45, pitch: 25 },
    skyTop: 0x5f8fe8,
    skyHorizon: 0xf2d6e4,
    fog: 0xe8d4e2,
    voidY: G - 26,
    below: 'void',
    notes: {
      size: '64 x 64 blocks (the island 40 x 54)',
      hazards: 'The void on every side; the pond and stream on each side (water slows you and stops critical hits), and where the stream falls off the edge',
      features: 'A pavilion with two roofs on a stepped platform (+1, +2) in the middle, a paved yard with stone lanterns and a cherry-wood gate at each spawn, a pond with an arched bridge and stepping stones on each player\'s left, a terrace (+3) with a tea house and a grotto under it on the right, a raked gravel garden with boulders, a cherry grove with a small stone shrine',
    },
    backdrop: blossomScenery,
  };
}

/** Only where the cell is still air (hedges). */
function decorate2(g: Grid, x: number, y: number, z: number, b: number): void {
  if (g.get(x, y, z) === Block.Air) twin(g, x, y, z, b);
}

function blossomScenery(): Backdrop {
  const { g, done } = scenery(S, 72, 76);
  // [x, top, z, radius, depth]: all of them (and their half-turn twins) 18 or more blocks out from the island.
  const islands: [number, number, number, number, number][] = [
    [-24, G + 6, 22, 8, 12], [6, G - 12, -26, 7, 9], [46, G + 14, -28, 6, 9], [-32, G - 8, -10, 8, 11], [92, G + 4, 2, 6, 8],
  ];
  for (const [i, [x, top, z, r, depth]] of islands.entries()) {
    floatIsland(g, x, top, z, r, depth, 300 + i * 7);
    if (i % 2 === 0) cherryTree(g, Math.floor(x) - 1, top + 1, Math.floor(z), 5, 340 + i);
    else if (r >= 7) tree(g, Math.floor(x) - 1, top + 1, Math.floor(z) + 1, 5, Block.CherryLog, Block.CherryLeaves, 340 + i);
  }
  // A waterfall off the biggest one.
  for (const z of [22, 23]) for (let y = G + 6; y >= G - 28; y--) twin(g, -14, y, z, Block.Water);
  return done();
}
