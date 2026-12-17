/**
 * Cloudstep (sky islands), medium size, rebuilt 2026-12-09 (owner: "way too boring and plain and small").
 *
 * A main island 52 x 74 in a 100 x 100 world (the old one was 33 x 45 in 72 x 72), on three levels:
 * - the meadow, with a paved path from each spawn to the middle;
 * - in the middle, the ruins of a sky shrine: a two-step stone platform, arches over the path at both ends, broken
 *   pillars, and a crypt under it reached by stairs cut into the ground on each side;
 * - on each player's left, a hill (+7) with a cliff towards the middle, a walkable slope towards the spawn, a ruined
 *   watchtower on top (an inside stair to a deck with battlements), a cave right through it with a chamber, and a
 *   stream that falls off the cliff into a pond;
 * - on each player's right, a cherry grove round a ruined chapel;
 * - off each long side, a small island (+3) reached by a plank bridge, with a ruined lookout.
 * The void is on every side. Far away, more islands float with trees and waterfalls.
 */
import { Block, World, type Backdrop, type MapDef } from '../world.ts';
import { hash2 } from '../../util/rng.ts';
import {
  arch, arena, bigTree, box, bridge, bush, cherryTree, crypt, decorate, descent, floatIsland, hill, pillar, pond,
  rimVines, ruinWall, scatter, scenery, tower, tree, tunnel, twin, vnoise, waterColumn, type Grid, type Mats,
} from '../mapkit.ts';

const S = 100;
const HEIGHT = 72;
/** The meadow: players stand at G + 1. */
const G = 34;
const C = S / 2;

const BRICK: Mats = { body: Block.StoneBricks, alt: Block.MossyBricks, altRate: 0.3, trim: Block.ChiseledBricks };
const RUIN: Mats = { body: Block.StoneBricks, alt: Block.MossyBricks, altRate: 0.45 };

/** Is this cell on the main island (before the hill and the rest)? */
function onIsland(x: number, z: number): number {
  const dx = (x + 0.5 - C) / 26, dz = (z + 0.5 - C) / 37;
  return Math.hypot(dx, dz) + (vnoise(x, z, 4, 31) - 0.5) * 0.12;
}

export function cloudstep(): MapDef {
  const w = new World(S, HEIGHT, S);
  const g = arena(w);

  // ---- the main island: meadow on top, a deep ragged rock underside
  for (let z = 0; z < C; z++) {
    for (let x = 0; x < S; x++) {
      const d = onIsland(x, z);
      if (d > 1) continue;
      const tip = hash2(x, z, 35) < 0.05 ? 1 + Math.floor(hash2(x, z, 36) * 4) : 0;
      const depth = 4 + Math.round(20 * Math.pow(1 - d, 0.65) * (0.65 + 0.7 * vnoise(x, z, 5, 33))) + tip;
      for (let y = G - depth; y <= G; y++) twin(g, x, y, z, y === G ? Block.Grass : y > G - 3 ? Block.Dirt : Block.Stone);
    }
  }

  // ---- the hill on each player's right, with its cave and tower
  const HX = 66, HZ = 31, HH = 7;
  hill(g, HX, HZ, 3.5, HH, G, 150, 71);
  // The cave: in from the slope on the spawn side, through a chamber under the tower, out to a ledge over the void.
  tunnel(g, [[56, G, 30], [61, G, 31], [65, G, 31], [69, G, 30], [72, G, 29]], 1.6, 3.4, Block.Stone, 72);
  tunnel(g, [[63, G, 31], [66, G, 31]], 3.2, 4, Block.Stone, 73);
  tower(g, HX - 3, HZ - 3, G + HH, 7, 9, BRICK, 0, 0.55, 74);
  // A spring at the hilltop's north lip falls down the cliff into a pond, on the side facing the middle.
  {
    let lip = HZ;
    while (lip < HZ + 12) {
      let top = G + HH + 2;
      while (top > G && w.get(HX - 2, top, lip + 1) === Block.Air) top--;
      if (top < G + HH - 1) break;
      lip++;
    }
    const fall = lip + 1;
    pond(g, HX - 1.5, fall + 3.2, 2.6, G, 2, Block.StoneBricks, 75);
    for (const x of [HX - 2, HX - 1]) {
      twin(g, x, G + HH, lip, Block.Water);
      twin(g, x, G + HH, lip - 1, Block.Water);
      twin(g, x, G + HH - 1, lip, Block.Stone);
      twin(g, x, G + HH - 1, lip - 1, Block.Stone);
      waterColumn(g, x, fall, G + HH, G);
    }
  }

  // ---- the shrine in the middle: a two-step platform, arches over the path, broken pillars
  for (let z = C - 11; z < C; z++) {
    for (let x = C - 11; x < C + 11; x++) {
      const d = Math.hypot(x + 0.5 - C, z + 0.5 - C) + (vnoise(x, z, 2.5, 81) - 0.5) * 0.8;
      if (d > 9.6) continue;
      const inner = d <= 6.4;
      const top = inner ? G + 2 : G + 1;
      let b: number;
      if (d < 1.6) b = Block.ChiseledBricks;
      else if (inner) b = d < 4.2 ? Block.Polished : vnoise(x, z, 2, 82) > 0.7 ? Block.MossyBricks : Block.StoneBricks;
      else b = vnoise(x, z, 2.5, 83) > 0.62 ? Block.MossyBricks : Block.StoneBricks;
      for (let y = G; y <= top; y++) twin(g, x, y, z, y === top ? b : Block.StoneBricks);
      for (let y = top + 1; y <= top + 2; y++) twin(g, x, y, z, Block.Air);
    }
  }
  // The altar: a 2 x 2 carved block on the top step (one block of cover in the middle).
  box(g, C - 1, G + 3, C - 1, C, G + 3, C - 1, Block.ChiseledBricks);
  // Arches over the path where it enters the platform, one at each end.
  for (const z of [C - 8, C - 7]) arch(g, C - 5, z, C + 4, z, G + 1, 6, BRICK, 84);
  // Broken pillars round the platform's rim, off the path.
  pillar(g, C - 10, C - 5, G + 1, 4, 2, RUIN, 85);
  pillar(g, C + 7, C - 6, G + 1, 6, 2, RUIN, 86);
  pillar(g, C - 9, C - 8, G + 1, 2, 2, RUIN, 87);

  // ---- the crypt under the shrine, and stairs down to it on each side
  crypt(g, C - 6, C - 6, C + 5, C + 5, G - 7, 4, { body: Block.StoneBricks, alt: Block.MossyBricks, altRate: 0.4 }, Block.Polished, 88);
  descent(g, C + 13, C - 1, G, -1, 0, 7, 2, Block.StoneBricks);
  for (const [px, pz] of [[C - 4, C - 4], [C + 2, C - 4]] as const) box(g, px, G - 6, pz, px + 1, G - 3, pz + 1, Block.StoneBricks);
  twin(g, C - 1, G - 7, C - 1, Block.ChiseledBricks);
  twin(g, C, G - 7, C - 1, Block.ChiseledBricks);

  // ---- the spawn: a paved pad and a ruined gate behind it
  for (let z = 14; z <= 23; z++) {
    for (let x = C - 5; x < C + 5; x++) {
      const d = Math.hypot(x + 0.5 - C, (z + 0.5 - 19) * 1.2);
      if (d > 4.6 || w.get(x, G, z) !== Block.Grass) continue;
      twin(g, x, G, z, d < 2.2 ? Block.Polished : vnoise(x, z, 2, 91) > 0.65 ? Block.MossyBricks : Block.StoneBricks);
    }
  }
  arch(g, C - 4, 15, C + 3, 15, G, 5, BRICK, 92);
  // The path from the spawn to the shrine.
  for (let z = 24; z < C - 9; z++) {
    const off = Math.round((vnoise(0, z, 6, 93) - 0.5) * 2);
    for (let x = C - 1 + off; x <= C + off; x++) if (w.get(x, G, z) === Block.Grass) twin(g, x, G, z, Block.Path);
  }

  // ---- the cherry grove round a ruined chapel, on each player's left
  const cx0 = 33, cz0 = 23, cx1 = 41, cz1 = 30;
  ruinWall(g, cx0, cz0, cx1, cz0, G, 4, RUIN, 101, 0.1);
  ruinWall(g, cx0, cz1, cx1, cz1, G, 4, RUIN, 102, 0.1);
  ruinWall(g, cx0, cz0, cx0, cz1, G, 5, RUIN, 103, 0.08);
  ruinWall(g, cx1, cz0, cx1, cz1, G, 3, RUIN, 104, 0.05);
  for (let x = cx0 + 1; x < cx1; x++) for (let z = cz0 + 1; z < cz1; z++) twin(g, x, G, z, vnoise(x, z, 2, 105) > 0.6 ? Block.MossyBricks : Block.Polished);
  // Its door faces the path; a window in the far wall.
  for (const z of [cz0 + 3, cz0 + 4]) for (let y = G + 1; y <= G + 3; y++) twin(g, cx1, y, z, Block.Air);
  twin(g, cx0, G + 3, cz0 + 3, Block.Air);
  twin(g, cx0, G + 3, cz0 + 4, Block.Air);
  for (const [x, z, h] of [[30, 33, 6], [38, 36, 5]] as const) cherryTree(g, x, G + 1, z, h, 110 + x);
  tree(g, 41, G + 1, 20, 4, Block.CherryLog, Block.CherryLeaves, 113);
  bigTree(g, 31, G + 1, 43, 6, Block.OakLog, Block.OakLeaves, 3, 120);
  tree(g, 59, G + 1, 19, 6, Block.BirchLog, Block.BirchLeaves, 121);
  tree(g, 72, G + 1, 40, 5, Block.BirchLog, Block.BirchLeaves, 122);
  for (const [x, z] of [[36, 33], [44, 31], [28, 31], [46, 39], [58, 43], [62, 24]] as const) bush(g, x, G + 1, z, Block.OakLeaves, 130 + x);

  // ---- the side island off each long side, its bridge and its lookout
  const SX = 9, SZ = 46, ST = G + 3;
  for (let x = 0; x <= 19; x++) {
    for (let z = SZ - 9; z <= SZ + 9; z++) {
      const d = Math.hypot(x + 0.5 - SX, z + 0.5 - SZ) / 7.2 + (vnoise(x, z, 3, 140) - 0.5) * 0.22;
      if (d > 1) continue;
      const bottom = Math.floor(ST - 3 - 11 * Math.pow(1 - d, 0.7) * (0.7 + 0.6 * vnoise(x, z, 2.5, 141)));
      for (let y = bottom; y <= ST; y++) twin(g, x, y, z, y === ST ? Block.Grass : y > ST - 3 ? Block.Dirt : Block.Stone);
    }
  }
  bridge(g, 26, SZ, G, 15, SZ, ST, 3, Block.SprucePlanks, Block.SpruceLog);
  ruinWall(g, 4, SZ - 4, 4, SZ + 2, ST, 4, RUIN, 142, 0.15);
  ruinWall(g, 5, SZ - 4, 9, SZ - 4, ST, 3, RUIN, 143, 0.15);
  tree(g, 10, ST + 1, SZ + 2, 5, Block.CherryLog, Block.CherryLeaves, 144);
  bush(g, 12, ST + 1, SZ - 3, Block.OakLeaves, 145);

  // ---- plants, mushrooms, vines
  scatter(g, 151, (v, x, _y, z) => {
    const grove = x < 46 && z < 44;
    if (v < (grove ? 0.07 : 0.1)) return Block.TallGrass;
    if (v < (grove ? 0.11 : 0.12)) return Block.Fern;
    if (v < (grove ? 0.16 : 0.135)) return hash2(z, x, 152) < 0.5 ? Block.FlowerRed : Block.FlowerYellow;
    return 0;
  });
  // Mushrooms only where it is covered: the cave and the crypt.
  const covered = (x: number, y: number, z: number) => { for (let k = 2; k <= 7; k++) if (w.solid(x, y + k, z)) return true; return false; };
  for (let z = 0; z < C; z++) {
    for (let x = 0; x < S; x++) {
      for (let y = G - 8; y <= G + 2; y++) {
        const b = w.get(x, y, z);
        if ((b !== Block.Stone && b !== Block.Polished) || w.get(x, y + 1, z) !== Block.Air || !covered(x, y, z)) continue;
        const v = hash2(x * 3 + y, z, 153);
        if (v < 0.035) twin(g, x, y + 1, z, v < 0.015 ? Block.MushroomRed : Block.MushroomBrown);
      }
    }
  }
  rimVines(g, G, 154, 0.4, 5);
  rimVines(g, ST, 155, 0.4, 5);

  return {
    id: 'cloudstep',
    name: 'Cloudstep',
    theme: 'Sky islands',
    world: w,
    spawns: [
      { x: C, y: G + 1, z: 19, yaw: 0 },
      { x: C, y: G + 1, z: S - 19, yaw: 180 },
    ],
    view: { x: C + 44, y: G + 26, z: C - 44, yaw: 45, pitch: 24 },
    skyTop: 0x5f8fe8,
    skyHorizon: 0xbcd6ff,
    fog: 0xbcd6ff,
    voidY: G - 30,
    below: 'void',
    notes: {
      size: '100 x 100 blocks (main island 52 x 74, two side islands 15 across)',
      hazards: 'The void on every side; a pond under each waterfall (water slows you and stops critical hits)',
      features: 'A ruined shrine in the middle (+1, +2) with arches over the path and a crypt under it (stairs down on both sides), a hill (+7) on each side with a cliff, a cave right through it and a ruined watchtower on top (stairs inside to a deck at +16), a waterfall off each cliff, a cherry grove round a ruined chapel, a plank bridge to a side island (+3) off each long side',
    },
    backdrop: cloudstepScenery,
  };
}

function cloudstepScenery(): Backdrop {
  const { g, done } = scenery(S, 80, 96);
  // [x, top, z, radius, depth]
  const islands: [number, number, number, number, number][] = [
    [-34, G + 8, 30, 11, 16], [16, G - 14, -34, 8, 10], [60, G + 20, -40, 7, 11], [-48, G - 6, -16, 12, 16],
    [-22, G + 14, 92, 6, 8], [128, G - 2, 4, 8, 10], [136, G + 16, 84, 10, 14], [44, G - 10, 136, 9, 12],
  ];
  for (const [i, [x, top, z, r, depth]] of islands.entries()) {
    floatIsland(g, x, top, z, r, depth, 200 + i * 7);
    if (i % 3 === 0) cherryTree(g, Math.floor(x) - 2, top + 1, Math.floor(z) + 1, 6, 240 + i);
    else if (r >= 7) bigTree(g, Math.floor(x) - 2, top + 1, Math.floor(z) + 1, 5, Block.OakLog, Block.OakLeaves, 3, 240 + i);
    if (r >= 9) tree(g, Math.floor(x) + 4, top + 1, Math.floor(z) - 3, 6, Block.BirchLog, Block.BirchLeaves, 250 + i);
    if (r >= 10) ruinWall(g, Math.floor(x) - 5, Math.floor(z) + 5, Math.floor(x) + 2, Math.floor(z) + 5, top, 5, RUIN, 260 + i, 0.2);
  }
  // Waterfalls off two of the big islands.
  for (const [ix, iz, top] of [[-34 + 10, 30, G + 8], [136 - 9, 84, G + 16]] as const) {
    for (const z of [iz, iz + 1]) {
      for (let x = ix - 3; x <= ix; x++) if (g.get(x, top, z) !== Block.Air) twin(g, x, top, z, Block.Water);
      for (let y = top; y >= top - 34; y--) twin(g, ix + 1, y, z, Block.Water);
    }
  }
  return done();
}

export type { Grid };
