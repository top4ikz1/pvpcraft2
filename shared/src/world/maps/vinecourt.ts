/**
 * Vine Court (temple and jungle), medium size, rebuilt 2026-12-09 (owner: "way too boring and plain and small").
 *
 * A walled temple yard 60 x 80 on a jungle plateau, in a 100 x 100 world (the old yard was 40 x 46 in 72 x 72). The
 * walls (4 high, battlements, vines) keep the fight in; beyond them the plateau drops into the jungle, so a wind charge
 * over a wall is a fall. Inside, on several levels:
 * - in the middle, a stepped pyramid of three tiers (+3, +6, +9) with a stair up the face towards each spawn and an
 *   open shrine on top (four posts, a roof, an altar); a corridor runs through its base from side to side into a
 *   chamber with pillars, and under it lies a crypt;
 * - on each player's left, a sunken court (-3) with a pool, a colonnade (one row still carrying its beam), steps down
 *   from two sides, and a tunnel from the court to the crypt under the pyramid;
 * - on each player's right, an overgrown terrace (+3) behind a mossy retaining wall, with stairs up, a giant jungle
 *   tree and a small stone hut;
 * - a paved spawn with a gate behind it, a path to the pyramid, broken pillars for cover, jungle trees in the corners.
 * Far below and all round, the jungle.
 */
import { Block, World, type Backdrop, type MapDef } from '../world.ts';
import { hash2 } from '../../util/rng.ts';
import {
  arch, arena, bigTree, box, bush, crypt, decorate, descent, giantTree, matAt, mountain, pillar, pond, rimVines,
  ruinWall, scatter, scenery, stairs, tunnel, twin, vnoise, type Grid, type Mats,
} from '../mapkit.ts';

const S = 100;
const HEIGHT = 64;
/** The yard floor: players stand at G + 1. */
const G = 30;
const C = S / 2;
/** Below this a player is out (the jungle under the plateau). */
const VOID = G - 6;

const TEMPLE: Mats = { body: Block.StoneBricks, alt: Block.MossyBricks, altRate: 0.35, trim: Block.ChiseledBricks };
const RUIN: Mats = { body: Block.StoneBricks, alt: Block.MossyBricks, altRate: 0.5 };

/** The yard (inclusive), corners cut. */
const X0 = 20, X1 = S - 1 - X0, Z0 = 10;
const inYard = (x: number, z: number) => x >= X0 && x <= X1 && z >= Z0 && z <= S - 1 - Z0 &&
  Math.min(x - X0, X1 - x) + Math.min(z - Z0, S - 1 - Z0 - z) >= 4;
const onWall = (x: number, z: number) => {
  if (inYard(x, z)) return false;
  for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) if (inYard(x + dx, z + dz)) return true;
  return false;
};

/** The yard floor: grass and moss where the jungle took it back, worn stone bricks elsewhere. */
function floorAt(x: number, z: number): number {
  const v = vnoise(x, z, 7, 51);
  if (v > 0.58) return Block.Grass;
  if (v > 0.52) return Block.Moss;
  return vnoise(x, z, 2.5, 52) > 0.66 ? Block.MossyBricks : Block.StoneBricks;
}

export function vineCourt(): MapDef {
  const w = new World(S, HEIGHT, S);
  const g = arena(w);

  // ---- the plateau under the yard and its walls, down into the jungle
  for (let z = 0; z < C; z++) {
    for (let x = 0; x < S; x++) {
      const yard = inYard(x, z), wall = onWall(x, z);
      if (!yard && !wall) continue;
      const bottom = 9 + Math.floor(vnoise(x, z, 3, 59) * 5);
      for (let y = bottom; y <= G; y++) {
        let b: number;
        if (wall && y >= G - 6) b = vnoise(x + y, z, 3, 60) > 0.55 ? Block.MossyBricks : Block.StoneBricks;
        else if (y === G) b = floorAt(x, z);
        else if (y > G - 6) b = Block.Dirt;
        else b = Block.Stone;
        twin(g, x, y, z, b);
      }
    }
  }
  // The walls: 4 high with battlements, mossy in patches.
  for (let z = 0; z < C; z++) {
    for (let x = 0; x < S; x++) {
      if (!onWall(x, z)) continue;
      for (let y = G + 1; y <= G + 4; y++) twin(g, x, y, z, vnoise(x + y * 2, z, 3, 54) > 0.58 ? Block.MossyBricks : Block.StoneBricks);
      if ((x + z) % 2 === 0) twin(g, x, G + 5, z, vnoise(x, z, 3, 55) > 0.6 ? Block.MossyBricks : Block.StoneBricks);
    }
  }

  // ---- the crypt under the pyramid (built first: the pyramid's chamber floor is its ceiling)
  crypt(g, 45, 45, 54, 54, G - 4, 3, TEMPLE, Block.Polished, 70);
  box(g, 49, G - 3, 47, 50, G - 3, 47, Block.ChiseledBricks);
  for (const [x, z] of [[46, 46], [53, 46]] as const) for (let y = G - 3; y <= G - 1; y++) twin(g, x, y, z, Block.ChiseledBricks);

  // ---- the stepped pyramid: three tiers, chiseled corners
  const tiers: [number, number][] = [[10, G + 3], [7, G + 6], [4, G + 9]];
  for (let z = C - 10; z < C; z++) {
    for (let x = C - 10; x < C + 10; x++) {
      const ax = Math.abs(x + 0.5 - C), az = Math.abs(z + 0.5 - C);
      for (const [hs, top] of tiers) {
        if (ax > hs || az > hs) continue;
        const corner = ax === hs - 0.5 && az === hs - 0.5;
        for (let y = G + 1; y <= top; y++) twin(g, x, y, z, corner ? Block.ChiseledBricks : y === top ? Block.StoneBricks : matAt(TEMPLE, x, y, z, 71));
      }
    }
  }
  // The stair up the face towards each spawn: nine steps to the top.
  stairs(g, C - 2, C - 13, G, 0, 1, 9, 4, Block.StoneBricks);
  // The corridor through the base, from side to side, and the chamber in the middle.
  for (let x = C - 10; x < C + 10; x++) {
    twin(g, x, G, C - 1, Block.Polished);
    for (let y = G + 1; y <= G + 2; y++) twin(g, x, y, C - 1, Block.Air);
  }
  for (let x = C - 4; x < C + 4; x++) {
    for (let z = C - 4; z < C; z++) {
      for (let y = G + 1; y <= G + 5; y++) twin(g, x, y, z, Block.Air);
      twin(g, x, G, z, Math.abs(x + 0.5 - C) < 1.5 && Math.abs(z + 0.5 - C) < 1.5 ? Block.ChiseledBricks : Block.Polished);
    }
  }
  for (const [x, z] of [[C - 3, C - 3], [C + 2, C - 3]] as const) for (let y = G + 1; y <= G + 5; y++) twin(g, x, y, z, Block.ChiseledBricks);
  // The shrine on top: four posts, a roof with a smaller cap, an altar.
  for (const [x, z] of [[C - 3, C - 3], [C + 2, C - 3]] as const) for (let y = G + 10; y <= G + 12; y++) twin(g, x, y, z, Block.ChiseledBricks);
  box(g, C - 4, G + 13, C - 4, C + 3, G + 13, C - 1, Block.StoneBricks);
  box(g, C - 2, G + 14, C - 2, C + 1, G + 14, C - 1, Block.MossyBricks);
  box(g, C - 1, G + 10, C - 1, C, G + 10, C - 1, Block.ChiseledBricks);

  // ---- the spawn: a paved pad, a gate behind it, a path to the pyramid's stair
  for (let z = 11; z <= 21; z++) {
    for (let x = C - 5; x < C + 5; x++) {
      const d = Math.hypot(x + 0.5 - C, (z + 0.5 - 16) * 1.2);
      if (d > 4.4 || !inYard(x, z)) continue;
      twin(g, x, G, z, d < 2.2 ? Block.Polished : Block.StoneBricks);
    }
  }
  arch(g, C - 4, 12, C + 3, 12, G, 5, TEMPLE, 72);
  for (let z = 20; z < C - 13; z++) for (let x = C - 2; x <= C + 1; x++) twin(g, x, G, z, Math.abs(x + 0.5 - C) < 1 ? Block.Polished : Block.StoneBricks);
  // Broken pillars in the open yard, for cover.
  pillar(g, 39, 31, G, 5, 2, RUIN, 73);
  pillar(g, 59, 34, G, 3, 2, RUIN, 74);
  pillar(g, 44, 22, G, 2, 1, RUIN, 75);

  // ---- the sunken court on each player's left: pool, colonnade, two flights of steps, a tunnel to the crypt
  const kx0 = 64, kx1 = 76, kz0 = 20, kz1 = 34;
  for (let x = kx0 - 1; x <= kx1 + 1; x++) {
    for (let z = kz0 - 1; z <= kz1 + 1; z++) {
      const ring = x < kx0 || x > kx1 || z < kz0 || z > kz1;
      if (ring) {
        for (let y = G - 3; y <= G; y++) twin(g, x, y, z, y === G ? Block.StoneBricks : matAt(RUIN, x, y, z, 80));
        continue;
      }
      for (let y = G - 2; y <= G + 1; y++) twin(g, x, y, z, Block.Air);
      twin(g, x, G - 3, z, vnoise(x, z, 2.5, 81) > 0.6 ? Block.Moss : vnoise(x, z, 2, 82) > 0.55 ? Block.MossyBricks : Block.StoneBricks);
    }
  }
  pond(g, 70.5, 27, 3.1, G - 3, 2, Block.StoneBricks, 83);
  descent(g, kx0 - 3, 26, G, 1, 0, 3, 2, Block.StoneBricks);
  descent(g, 69, kz1 + 3, G, 0, -1, 3, 2, Block.StoneBricks);
  // The colonnade: the east row carries its beam; the west row is broken.
  for (const [i, z] of [21, 25, 29, 33].entries()) {
    pillar(g, kx1 - 1, z, G - 3, 6, 1, TEMPLE, 84 + i);
    pillar(g, kx0 + 1, z, G - 3, [5, 3, 6, 2][i]!, 1, RUIN, 88 + i);
  }
  for (let z = 21; z <= 33; z++) twin(g, kx1 - 1, G + 3, z, Block.StoneBricks);
  // The tunnel: down a step from the court's far corner, under the yard, into the crypt from the side.
  tunnel(g, [[73, G - 4, 33], [73, G - 4, 40], [66, G - 4, 46], [53, G - 4, 49]], 1.5, 3, Block.StoneBricks, 92);
  // Line it: earth touching the passage becomes old brickwork, so it reads as built, not dug.
  for (let x = 50; x <= 78; x++) {
    for (let z = 30; z < C; z++) {
      for (let y = G - 5; y <= G; y++) {
        if (w.get(x, y, z) !== Block.Dirt) continue;
        const open = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].some(([dx, dy, dz]) =>
          y + dy! < G && w.get(x + dx!, y + dy!, z + dz!) === Block.Air);
        if (open) twin(g, x, y, z, matAt(RUIN, x, y, z, 93));
      }
    }
  }

  // ---- the overgrown terrace on each player's right: retaining wall, stairs, a giant tree, a hut
  const tx0 = 23, tx1 = 36, tz0 = 21, tz1 = 36;
  for (let x = tx0; x <= tx1; x++) {
    for (let z = tz0; z <= tz1; z++) {
      const edge = x === tx0 || x === tx1 || z === tz0 || z === tz1;
      for (let y = G + 1; y <= G + 3; y++) {
        const b = edge ? matAt(RUIN, x, y, z, 100) : y === G + 3 ? (vnoise(x, z, 3, 101) > 0.6 ? Block.Moss : Block.Grass) : Block.Dirt;
        twin(g, x, y, z, b);
      }
    }
  }
  stairs(g, 28, tz0 - 3, G, 0, 1, 3, 3, Block.StoneBricks);
  stairs(g, tx1 + 3, 30, G, -1, 0, 3, 2, Block.StoneBricks);
  ruinWall(g, tx0, tz1, tx0 + 8, tz1, G + 3, 3, RUIN, 102, 0.15);
  giantTree(g, 25, G + 4, 31, 11, 4, 103, true);
  // The hut: stone walls on jungle log posts, a door to the west, a stepped roof.
  const hx0 = 30, hz0 = 22, hx1 = 34, hz1 = 26;
  for (let x = hx0; x <= hx1; x++) {
    for (let z = hz0; z <= hz1; z++) {
      const corner = (x === hx0 || x === hx1) && (z === hz0 || z === hz1);
      const edge = x === hx0 || x === hx1 || z === hz0 || z === hz1;
      twin(g, x, G + 3, z, edge ? Block.StoneBricks : Block.Polished);
      for (let y = G + 4; y <= G + 6; y++) twin(g, x, y, z, corner ? Block.JungleLog : edge ? matAt(TEMPLE, x, y, z, 104) : Block.Air);
      twin(g, x, G + 7, z, corner ? Block.JungleLog : Block.StoneBricks);
    }
  }
  box(g, hx0 + 1, G + 8, hz0 + 1, hx1 - 1, G + 8, hz1 - 1, Block.MossyBricks);
  for (let y = G + 4; y <= G + 5; y++) twin(g, hx0, y, 24, Block.Air);
  twin(g, hx1, G + 5, 24, Block.Air);

  // ---- trees, bushes, plants and vines
  bigTree(g, 25, G + 1, 15, 7, Block.JungleLog, Block.JungleLeaves, 3, 110);
  bigTree(g, 77, G + 1, 40, 6, Block.JungleLog, Block.JungleLeaves, 3, 111);
  for (const [x, z] of [[22, 40], [44, 38], [62, 16], [78, 13], [38, 17], [60, 41]] as const) bush(g, x, G + 1, z, Block.JungleLeaves, 120 + x);
  scatter(g, 130, (v, x, _y, z) => {
    if (v < 0.12) return Block.TallGrass;
    if (v < 0.19) return Block.Fern;
    if (v < 0.22) return hash2(z, x, 131) < 0.5 ? Block.FlowerRed : Block.FlowerYellow;
    return 0;
  }, [Block.Grass, Block.Moss]);
  for (let z = 0; z < C; z++) {
    for (let x = 0; x < S; x++) {
      if (!onWall(x, z)) continue;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        if (hash2(x * 4 + dx + 2, z * 4 + dz + 2, 132) > 0.3) continue;
        const len = 1 + Math.floor(hash2(z * 4 + dz, x * 4 + dx, 133) * (inYard(x + dx, z + dz) ? 4 : 10));
        for (let k = 0; k < len; k++) decorate(g, x + dx, G + 4 - k, z + dz, Block.Vines);
      }
    }
  }
  for (const y of [G + 3, G + 6, G + 9, G + 13]) rimVines(g, y, 140 + y, 0.32, 3);

  // ---- the jungle below (out of the round: everything under VOID is a fall), crowns up to 2 under the line
  const jungle: [number, number, number][] = [[5, 8, 6], [10, 2, 5], [6, 26, 7], [3, 44, 5], [9, 58, 6], [12, 76, 5], [24, 3, 6], [44, 4, 5], [64, 3, 6], [88, 6, 5], [2, 90, 4], [14, 94, 5]];
  for (const [x, z, h] of jungle) {
    if (onWall(x, z) || inYard(x, z)) continue;
    bigTree(g, x, VOID - 4 - h, z, h, Block.JungleLog, Block.JungleLeaves, 3, 150 + x);
  }

  return {
    id: 'vine_court',
    name: 'Vine Court',
    theme: 'Temple and jungle',
    world: w,
    spawns: [
      { x: C, y: G + 1, z: 16, yaw: 0 },
      { x: C, y: G + 1, z: S - 16, yaw: 180 },
    ],
    view: { x: C + 44, y: G + 30, z: C - 48, yaw: 42, pitch: 26 },
    skyTop: 0x4f8fd0,
    skyHorizon: 0xcde6c2,
    fog: 0xb8d8b0,
    voidY: VOID,
    below: 'void',
    notes: {
      size: '100 x 100 blocks (yard 60 x 80)',
      hazards: 'No edge inside the walls; beyond them the plateau drops into the jungle (out), so a wind charge over a wall is a fall; the pool in each sunken court (water slows you and stops critical hits)',
      features: 'A stepped pyramid in the middle (+3, +6, +9) with a stair on each face towards a spawn, an open shrine on top, a corridor and pillared chamber inside and a crypt under it; a sunken court (-3) with a pool, a colonnade and a tunnel to the crypt on each player\'s left; an overgrown terrace (+3) with a giant jungle tree and a stone hut on the right; broken pillars, jungle trees, walls with battlements and vines',
    },
    backdrop: vineCourtScenery,
    plane: { y: 7, tile: 'jungle_leaves', fill: 0x2c5418 },
  };
}

function vineCourtScenery(): Backdrop {
  const H = 80;
  const { g, done } = scenery(S, 80, H);
  /** Keeps scenery at least 17 blocks (plus its own reach) from the yard. */
  const clear = (x: number, z: number, reach: number) => {
    const dx = Math.max(X0 - x, 0, x - X1), dz = Math.max(Z0 - z, 0, z - (S - 1 - Z0));
    return Math.hypot(dx, dz) >= 17 + reach;
  };
  // Giant jungle trees all round, and smaller crowns breaking up the canopy.
  for (const [i, [x, z, h, r]] of ([[-24, 16, 30, 7], [-30, 64, 26, 6], [8, -30, 24, 6], [-36, -22, 32, 8], [126, 30, 28, 7], [-16, 114, 22, 6], [64, -32, 20, 5]] as const).entries()) {
    if (clear(x, z, r + 8)) giantTree(g, x, 6, z, h, r, 310 + i);
  }
  for (let i = 0; i < 48; i++) {
    const a = hash2(i, 1, 320) * Math.PI * 2, dist = 40 + hash2(i, 2, 321) * 50;
    const x = Math.round(C + Math.cos(a) * dist), z = Math.round(C + Math.sin(a) * dist);
    const r = 2 + Math.floor(hash2(i, 4, 323) * 3);
    if (!clear(x, z, r + 1)) continue;
    const h = 3 + Math.floor(hash2(i, 3, 322) * 6);
    bigTree(g, x, 6, z, h, Block.JungleLog, Block.JungleLeaves, r, 330 + i);
  }
  // A mossy cliff with a waterfall into the jungle.
  mountain(g, -48, 40, 18, 36, 5, 340, H, (x, y, z, under) =>
    (under === 0 ? (vnoise(x, z, 5, 342) > 0.7 ? Block.Grass : Block.Moss) : vnoise(x + y, z - y, 4, 341) > 0.62 ? Block.MossyCobblestone : Block.Stone));
  // The waterfall runs down the cliff face from a notch near the top.
  for (const z of [39, 40]) {
    let x = -26;
    while (x > -48 && g.get(x, 26, z) === Block.Air) x--;
    let top = 26;
    while (top < H - 2 && g.get(x, top + 1, z) !== Block.Air) top++;
    for (let y = 7; y <= top; y++) twin(g, x + 1, y, z, Block.Water);
  }
  return done();
}

export type { Grid };
