/**
 * Jungle Gates (temple and jungle), huge size with zones, 2026-12-09 (owner: "build multiple for each size", the
 * huge option "separate areas such as a town, a cave, a forest"; the name and theme are spec section 18's
 * capture-the-flag map, playable in duels now).
 *
 * A 150 x 150 world: a jungle plateau 114 x 122, spawns 54 apart (102 until 2026-12-22: "make the big maps usable for 1v1"). Each half (the other is its half-turn twin):
 * - the gate fort round the spawn: walls two thick and five high with battlements and a walk on top (a stair up
 *   inside), two gate towers (stairs inside to their decks) either side of the main gate, a side gate each way,
 *   an altar with two braziers behind the spawn and a well;
 * - the village on one side: four huts on stilts (stairs up), a plank walkway between each pair, a market with
 *   three stalls and lanterns round a well;
 * - the cave hill on the other: a hill (+10) with a ruined watchtower on top, a cave through it into a chamber
 *   with a pool, glowing crystals and mushrooms, exits to three sides, and a tunnel from the chamber down under the
 *   forest into the crypt;
 * - the forest between: giant trees, three with a tree-house platform (+8, a stair up), two joined by a rope bridge;
 * - the causeway from the main gate to the temple, lined with pillars.
 * In the middle the temple: four tiers (+3, +6, +9, +12) with a stair up the face to each fort, an open shrine on
 * top, a corridor through the base to a pillared hall, and under it a big crypt with a stair down from each flank;
 * a reflecting pool on each side. Far below and all round, the jungle.
 */
import { Block, World, isPlant, type Backdrop, type MapDef } from '../world.ts';
import { hash2 } from '../../util/rng.ts';
import {
  arch, arena, bigTree, box, bridge, bush, clamp01, crypt, decorate, descent, giantTree, hill, matAt, mountain, outcrop,
  pillar, pond, rimVines, ruinWall, scatter, scenery, solidAt, stairs, tower, tunnel, twin, vnoise, waterColumn, type Grid,
  type Mats,
} from '../mapkit.ts';

const S = 150;
const HEIGHT = 80;
/** The plateau's ground: players stand at G + 1. */
const G = 30;
const C = S / 2;
/** Below this a player is out (the jungle under the plateau); the crypt floor is above it. */
const VOID = G - 9;

const FORT: Mats = { body: Block.StoneBricks, alt: Block.MossyBricks, altRate: 0.25, trim: Block.ChiseledBricks };
const TEMPLE: Mats = { body: Block.StoneBricks, alt: Block.MossyBricks, altRate: 0.35, trim: Block.ChiseledBricks };
const RUIN: Mats = { body: Block.StoneBricks, alt: Block.MossyBricks, altRate: 0.5, trim: Block.MossyCobblestone };

/** On the plateau (a rough rectangle with cut corners). */
function inPlateau(x: number, z: number): boolean {
  const ax = Math.abs(x + 0.5 - C), az = Math.abs(z + 0.5 - C);
  return ax <= 57 - 2.4 * vnoise(z, 0, 7, 901) && az <= 61 - 2.4 * vnoise(x, 0, 7, 902) && ax + az <= 106;
}

/** The plateau's ground: grass, moss where it is damp, a little dirt. */
function groundBlock(x: number, z: number): number {
  const v = vnoise(x, z, 8, 903);
  return v > 0.66 ? Block.Moss : v < 0.12 ? Block.Dirt : Block.Grass;
}

/** A hut on stilts, x0..x0+6 by z0..z0+6: plank floor at G + 3, walls three high, a stepped roof. */
function hut(g: Grid, x0: number, z0: number, seed: number): void {
  const x1 = x0 + 6, z1 = z0 + 6;
  for (let x = x0; x <= x1; x++) {
    for (let z = z0; z <= z1; z++) {
      const corner = (x === x0 || x === x1) && (z === z0 || z === z1);
      const edge = x === x0 || x === x1 || z === z0 || z === z1;
      if (corner) for (let y = G + 1; y <= G + 2; y++) twin(g, x, y, z, Block.JungleLog);
      twin(g, x, G + 3, z, Block.SprucePlanks);
      for (let y = G + 4; y <= G + 6; y++) twin(g, x, y, z, corner ? Block.JungleLog : edge ? (y === G + 5 && (x + z) % 3 === 0 ? Block.Air : Block.Planks) : Block.Air);
      twin(g, x, G + 7, z, Block.SprucePlanks);
      if (!edge) twin(g, x, G + 8, z, hash2(x, z, seed) < 0.3 ? Block.JungleLeaves : Block.SprucePlanks);
    }
  }
  box(g, x0 + 2, G + 9, z0 + 3, x0 + 4, G + 9, z0 + 3, Block.SprucePlanks);
  twin(g, x0 + 3, G + 6, z0 + 3, Block.Glowstone);
}

/** A door two wide and two high in a hut wall at (x, z) and (x + dx, z + dz). */
function door(g: Grid, x: number, z: number, dx: number, dz: number): void {
  for (let y = G + 4; y <= G + 5; y++) {
    twin(g, x, y, z, Block.Air);
    twin(g, x + dx, y, z + dz, Block.Air);
  }
}

/** A market stall, x..x+2 by z..z+2: log posts, a plank roof, a counter at the front, a lantern under the roof. */
function stall(g: Grid, x: number, z: number): void {
  for (const [px, pz] of [[x, z], [x + 2, z], [x, z + 2], [x + 2, z + 2]] as const) for (let y = G + 1; y <= G + 3; y++) twin(g, px, y, pz, Block.JungleLog);
  box(g, x, G + 4, z, x + 2, G + 4, z + 2, Block.SprucePlanks);
  twin(g, x + 1, G + 4, z + 1, Block.JungleLeaves);
  twin(g, x + 1, G + 1, z + 2, Block.SprucePlanks);
  twin(g, x + 1, G + 3, z + 1, Block.Glowstone);
}

/** A tree house: a plank platform round a giant tree's trunk at G + 8, posts at its corners, a stair up from the ground. */
function treeHouse(g: Grid, x: number, z: number, h: number, r: number, seed: number): void {
  giantTree(g, x, G + 1, z, h, r, seed);
  for (let dx = -2; dx <= 3; dx++) {
    for (let dz = -2; dz <= 3; dz++) {
      const trunk = dx >= 0 && dx <= 1 && dz >= 0 && dz <= 1;
      if (trunk) continue;
      twin(g, x + dx, G + 8, z + dz, Block.SprucePlanks);
      for (let y = G + 9; y <= G + 11; y++) if (g.get(x + dx, y, z + dz) === Block.JungleLog) twin(g, x + dx, y, z + dz, Block.Air);
    }
  }
  for (const [dx, dz] of [[-2, -2], [3, -2], [-2, 3], [3, 3]] as const) twin(g, x + dx, G + 9, z + dz, Block.SpruceLog);
  stairs(g, x, z - 10, G, 0, 1, 8, 2, Block.SprucePlanks);
}

/** A dirt path through the points, about `w` either side of the line, on open ground at G only. */
function trail(g: Grid, pts: [number, number][], w: number, seed: number): void {
  for (let i = 0; i + 1 < pts.length; i++) {
    const [ax, az] = pts[i]!, [bx, bz] = pts[i + 1]!;
    const n = Math.ceil(Math.hypot(bx - ax, bz - az) * 2);
    for (let s = 0; s <= n; s++) {
      const px = ax + ((bx - ax) * s) / n, pz = az + ((bz - az) * s) / n;
      for (let x = Math.floor(px - w - 1); x <= Math.ceil(px + w + 1); x++) {
        for (let z = Math.floor(pz - w - 1); z <= Math.ceil(pz + w + 1); z++) {
          if (Math.hypot(x + 0.5 - px, z + 0.5 - pz) + (vnoise(x, z, 2, seed) - 0.5) * 0.9 > w) continue;
          const top = g.get(x, G, z);
          if (top !== Block.Grass && top !== Block.Moss && top !== Block.Dirt) continue;
          if (solidAt(g, x, G + 1, z)) continue;
          twin(g, x, G, z, hash2(x, z, seed) < 0.18 ? Block.Gravel : Block.Path);
        }
      }
    }
  }
}

/**
 * Low rolling ground over the open grass, so the jungle floor is never flat: mounds up to three blocks, fading out near
 * anything built (walls, stilts, trunks, stairs, paths) and the cliff edge, so nothing gets buried and every way in stays
 * level.
 */
function rolling(g: Grid, seed: number): void {
  const open = new Uint8Array(S * S);
  for (let z = 0; z < S; z++) {
    for (let x = 0; x < S; x++) {
      const top = g.get(x, G, z);
      if (top !== Block.Grass && top !== Block.Moss && top !== Block.Dirt) continue;
      let clear = true;
      for (let y = G + 1; y <= G + 5 && clear; y++) {
        const b = g.get(x, y, z);
        if (b !== Block.Air && b !== Block.Vines && !(b === Block.JungleLeaves && y >= G + 4)) clear = false;
      }
      if (clear) open[z * S + x] = 1;
    }
  }
  // Steps (4-neighbour) from every open column to the nearest one that is not open.
  const dist = new Int16Array(S * S).fill(-1);
  const queue: number[] = [];
  for (let i = 0; i < S * S; i++) if (!open[i]) { dist[i] = 0; queue.push(i); }
  for (let q = 0; q < queue.length; q++) {
    const i = queue[q]!, x = i % S, z = (i - x) / S;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const nx = x + dx, nz = z + dz;
      if (nx < 0 || nz < 0 || nx >= S || nz >= S) continue;
      const j = nz * S + nx;
      if (dist[j]! >= 0) continue;
      dist[j] = dist[i]! + 1;
      queue.push(j);
    }
  }
  for (let z = 0; z < C; z++) {
    for (let x = 0; x < S; x++) {
      const d = dist[z * S + x]!;
      if (d <= 1) continue;
      const v = vnoise(x, z, 13, seed) * 0.78 + vnoise(x, z, 5, seed + 1) * 0.22;
      const h = Math.min(Math.floor((d - 1) / 2), Math.floor(clamp01((v - 0.42) / 0.36) * 4));
      if (h <= 0) continue;
      twin(g, x, G, z, Block.Dirt);
      for (let y = G + 1; y <= G + h; y++) twin(g, x, y, z, y === G + h ? groundBlock(x, z) : Block.Dirt);
    }
  }
}

export function jungleGates(): MapDef {
  const w = new World(S, HEIGHT, S);
  const g = arena(w);

  // ---- the plateau
  for (let z = 0; z < C; z++) {
    for (let x = 0; x < S; x++) {
      if (!inPlateau(x, z)) continue;
      const bottom = 7 + Math.floor(vnoise(x, z, 4, 904) * 6);
      for (let y = bottom; y <= G; y++) twin(g, x, y, z, y === G ? groundBlock(x, z) : y > G - 4 ? Block.Dirt : Block.Stone);
    }
  }

  // ---- the temple's crypt (first: the temple stands on its ceiling), and a stair down to it from each flank
  crypt(g, 66, 66, 83, 83, G - 5, 3, TEMPLE, Block.Polished, 905);
  for (const [x, z] of [[69, 69], [69, 74], [74, 69], [80, 69]] as const) for (let y = G - 4; y <= G - 2; y++) twin(g, x, y, z, Block.ChiseledBricks);
  for (const [x, z] of [[72, 78], [76, 78]] as const) box(g, x, G - 4, z, x + 1, G - 4, z + 2, Block.ChiseledBricks);
  twin(g, 74, G - 2, 78, Block.Glowstone);

  // ---- the temple: four tiers, chiseled corners
  const tiers: [number, number][] = [[16, G + 3], [12, G + 6], [8, G + 9], [5, G + 12]];
  for (let z = C - 16; z < C; z++) {
    for (let x = C - 16; x < C + 16; x++) {
      const ax = Math.abs(x + 0.5 - C), az = Math.abs(z + 0.5 - C);
      for (const [hs, top] of tiers) {
        if (ax > hs || az > hs) continue;
        const corner = ax === hs - 0.5 && az === hs - 0.5;
        for (let y = G + 1; y <= top; y++) twin(g, x, y, z, corner ? Block.ChiseledBricks : y === top ? Block.StoneBricks : matAt(TEMPLE, x, y, z, 906));
      }
    }
  }
  // The corridor through the base from flank to flank, and the pillared hall in the middle (lit by braziers).
  for (let x = C - 16; x < C + 16; x++) {
    for (const z of [C - 1, C]) {
      twin(g, x, G, z, Block.Polished);
      for (let y = G + 1; y <= G + 3; y++) twin(g, x, y, z, Block.Air);
    }
  }
  for (let x = C - 6; x < C + 6; x++) {
    for (let z = C - 6; z < C; z++) {
      for (let y = G + 1; y <= G + 5; y++) twin(g, x, y, z, Block.Air);
      twin(g, x, G, z, Math.abs(x + 0.5 - C) < 2 && Math.abs(z + 0.5 - C) < 2 ? Block.ChiseledBricks : Block.Polished);
    }
  }
  for (const [x, z] of [[C - 5, C - 5], [C + 4, C - 5], [C - 5, C - 2], [C + 4, C - 2]] as const) for (let y = G + 1; y <= G + 5; y++) twin(g, x, y, z, Block.ChiseledBricks);
  for (const [x, z] of [[C - 3, C - 6], [C + 2, C - 6]] as const) twin(g, x, G + 4, z, Block.Glowstone);
  // The stair up the face towards each fort: twelve steps to the top.
  stairs(g, C - 2, C - 17, G, 0, 1, 12, 4, Block.StoneBricks);
  // The shrine on top: four posts, a roof with a smaller cap, an altar between two braziers.
  for (const [x, z] of [[C - 4, C - 4], [C + 3, C - 4]] as const) for (let y = G + 13; y <= G + 15; y++) twin(g, x, y, z, Block.ChiseledBricks);
  box(g, C - 5, G + 16, C - 5, C + 4, G + 16, C - 1, Block.StoneBricks);
  box(g, C - 3, G + 17, C - 3, C + 2, G + 17, C - 1, Block.MossyBricks);
  box(g, C - 1, G + 13, C - 1, C, G + 13, C - 1, Block.ChiseledBricks);
  for (const x of [C - 3, C + 2]) twin(g, x, G + 13, C - 1, Block.Glowstone);
  // The stair down into the crypt, cut into the temple's flank: down along +x from the ground, then a short passage.
  descent(g, 58, 70, G, 1, 0, 5, 2, Block.StoneBricks);
  for (let x = 64; x <= 65; x++) for (const z of [70, 71]) {
    twin(g, x, G - 5, z, Block.Polished);
    for (let y = G - 4; y <= G - 2; y++) twin(g, x, y, z, Block.Air);
  }
  // The reflecting pools on either side.
  pond(g, 50.5, 75, 4.2, G, 2, Block.StoneBricks, 907, Block.Water, Block.Polished);

  // ---- the causeway from the main gate to the temple stair, lined with pillars
  for (let z = 37; z <= 55; z++) for (let x = C - 3; x <= C + 2; x++) twin(g, x, G, z, Math.abs(x + 0.5 - C) < 1 ? Block.Polished : vnoise(x, z, 2, 908) > 0.7 ? Block.MossyBricks : Block.StoneBricks);
  for (const [i, z] of [41, 47, 53].entries()) {
    pillar(g, C - 6, z, G, [4, 3, 5][i]!, 1, RUIN, 909 + i);
    pillar(g, C + 5, z, G, [3, 5, 4][i]!, 1, RUIN, 912 + i);
  }

  // ---- the gate fort: walls two thick and five high, battlements on the outer ring, gates, towers, stairs
  const F = { x0: 61, x1: 88, z0: 16, z1: 36 };
  for (let x = F.x0; x <= F.x1; x++) {
    for (let z = F.z0; z <= F.z1; z++) {
      const ring = Math.min(x - F.x0, F.x1 - x, z - F.z0, F.z1 - z);
      if (ring > 1) {
        const r = Math.hypot(x + 0.5 - C, (z + 0.5 - 24) * 1.1);
        twin(g, x, G, z, r < 1.6 ? Block.ChiseledBricks : r < 4 ? Block.Polished : Math.abs(x + 0.5 - C) < 1 ? Block.Polished : vnoise(x, z, 3, 915) > 0.62 ? Block.Moss : Block.StoneBricks);
        continue;
      }
      for (let y = G + 1; y <= G + 5; y++) twin(g, x, y, z, matAt(FORT, x, y, z, 916));
      if (ring === 0 && (x + z) % 2 === 0) twin(g, x, G + 6, z, matAt(FORT, x, G + 6, z, 917));
    }
  }
  for (let x = C - 3; x <= C + 2; x++) for (const z of [F.z1 - 1, F.z1]) for (let y = G + 1; y <= G + 4; y++) twin(g, x, y, z, Block.Air);
  for (const x of [F.x0, F.x0 + 1, F.x1 - 1, F.x1]) for (const z of [25, 26]) for (let y = G + 1; y <= G + 3; y++) twin(g, x, y, z, Block.Air);
  stairs(g, 66, 18, G, 1, 0, 5, 2, Block.StoneBricks);
  stairs(g, 83, 18, G, -1, 0, 5, 2, Block.StoneBricks);
  tower(g, 64, 32, G, 7, 11, FORT, 0, 0, 918);
  tower(g, 79, 32, G, 7, 11, FORT, 0, 0, 919);
  // Behind the spawn: an altar between two braziers; by the west wall a well.
  box(g, C - 1, G + 1, 18, C, G + 1, 18, Block.ChiseledBricks);
  for (const x of [C - 4, C + 3]) {
    twin(g, x, G + 1, 18, Block.StoneBricks);
    twin(g, x, G + 2, 18, Block.Glowstone);
  }
  pond(g, 66.5, 27.5, 1.5, G, 2, Block.Cobblestone, 920);

  // ---- the village: four huts on stilts, walkways, a market with stalls and a well
  hut(g, 22, 18, 921);
  hut(g, 40, 17, 922);
  hut(g, 22, 40, 923);
  hut(g, 44, 42, 924);
  stairs(g, 25, 27, G, 0, -1, 3, 2, Block.SprucePlanks);
  door(g, 25, 24, 1, 0);
  stairs(g, 43, 26, G, 0, -1, 3, 2, Block.SprucePlanks);
  door(g, 43, 23, 1, 0);
  stairs(g, 25, 37, G, 0, 1, 3, 2, Block.SprucePlanks);
  door(g, 25, 40, 1, 0);
  stairs(g, 47, 39, G, 0, 1, 3, 2, Block.SprucePlanks);
  door(g, 47, 42, 1, 0);
  bridge(g, 29, 21, G + 3, 39, 21, G + 3, 2, Block.SprucePlanks, Block.JungleLog);
  door(g, 28, 21, 0, 1);
  door(g, 40, 21, 0, 1);
  bridge(g, 29, 43, G + 3, 43, 43, G + 3, 2, Block.SprucePlanks, Block.JungleLog);
  door(g, 28, 43, 0, 1);
  door(g, 44, 43, 0, 1);
  for (let x = 31; x <= 42; x++) for (let z = 28; z <= 37; z++) twin(g, x, G, z, vnoise(x, z, 2, 925) > 0.55 ? Block.Cobblestone : Block.Path);
  stall(g, 31, 29);
  stall(g, 39, 29);
  stall(g, 31, 35);
  pond(g, 37.5, 34.5, 1.3, G, 2, Block.Cobblestone, 926);
  for (const [x, z] of [[41, 35], [42, 36], [41, 36]] as const) twin(g, x, G + 1, z, Block.SprucePlanks);

  // ---- the cave hill: a hill with a watchtower, a cave into a crystal chamber, a tunnel down to the crypt
  hill(g, 113, 34, 7, 10, G, 90, 927, Block.Grass, Block.Stone, Block.Dirt);
  tower(g, 110, 31, G + 10, 7, 9, RUIN, 3, 1, 928);
  tunnel(g, [[96, G, 31], [104, G, 33], [110, G, 34]], 1.6, 3.4, Block.Gravel, 929);
  tunnel(g, [[109, G, 34], [118, G, 35]], 4.4, 5, Block.Stone, 930);
  tunnel(g, [[117, G, 38], [119, G, 46], [117, G, 54]], 1.5, 3.2, Block.Gravel, 931);
  tunnel(g, [[119, G, 31], [126, G, 25]], 1.5, 3.2, Block.Gravel, 932);
  tunnel(g, [[112, G, 39], [108, G - 3, 46], [100, G - 6, 56], [90, G - 6, 64], [85, G - 5, 70]], 1.4, 3, Block.Gravel, 933);
  pond(g, 114.5, 35.5, 2.2, G, 2, Block.Stone, 934);
  // Mushrooms on the chamber's floor.
  for (let x = 104; x <= 124; x++) {
    for (let z = 28; z <= 42; z++) {
      for (let y = G + 1; y <= G + 6; y++) {
        const b = w.get(x, y, z);
        if (b === Block.Air && (w.get(x, y - 1, z) === Block.Stone || w.get(x, y - 1, z) === Block.Gravel) && hash2(x * 3 + y, z, 935) < 0.08) twin(g, x, y, z, hash2(z, x, 936) < 0.5 ? Block.MushroomRed : Block.MushroomBrown);
      }
    }
  }
  // Glowing crystals: six clusters evenly round the chamber's wall (spec section 23: no random glow), each two
  // blocks set into the rock at head height and one above.
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2 + 0.3;
    for (let r = 2; r <= 9; r++) {
      const x = Math.floor(113.5 + Math.cos(a) * r), z = Math.floor(35 + Math.sin(a) * r);
      if (w.get(x, G + 2, z) !== Block.Stone && w.get(x, G + 2, z) !== Block.Dirt) continue;
      for (const y of [G + 2, G + 3]) twin(g, x, y, z, Block.Glowstone);
      if (w.get(x, G + 4, z) === Block.Stone) twin(g, x, G + 4, z, Block.Glowstone);
      break;
    }
  }
  // Where the tunnel nears the crypt it is old brickwork.
  for (let x = 80; x <= 96; x++) {
    for (let z = 58; z <= 72; z++) {
      for (let y = G - 7; y <= G - 1; y++) {
        const b = w.get(x, y, z);
        if (b !== Block.Dirt && b !== Block.Stone) continue;
        const open = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].some(([dx, dy, dz]) => w.get(x + dx!, y + dy!, z + dz!) === Block.Air);
        if (open) twin(g, x, y, z, matAt(RUIN, x, y, z, 938));
      }
    }
  }
  // A spring off the cliff past the hill.
  for (const z of [44, 45]) {
    let x = 120;
    while (x < S - 1 && inPlateau(x + 1, z)) x++;
    twin(g, x, G, z, Block.Water);
    waterColumn(g, x + 1, z, G, VOID - 12);
  }

  // ---- the forest: giant trees, tree houses, a rope bridge
  treeHouse(g, 30, 60, 13, 5, 939);
  treeHouse(g, 50, 56, 12, 4, 940);
  treeHouse(g, 104, 60, 12, 5, 941);
  giantTree(g, 120, G + 1, 66, 11, 4, 942);
  giantTree(g, 40, G + 1, 69, 10, 4, 943);
  bridge(g, 34, 58, G + 8, 47, 58, G + 8, 2, Block.SprucePlanks, Block.JungleLog);
  for (const [i, [x, z]] of ([[64, 49], [88, 46], [21, 30], [57, 20], [128, 58], [95, 22], [60, 64], [90, 60]] as const).entries()) {
    bigTree(g, x, G + 1, z, 5 + (i % 3), Block.JungleLog, Block.JungleLeaves, 2 + (i % 2), 944 + i);
  }
  for (const [x, z] of [[36, 52], [62, 58], [86, 54], [97, 66], [24, 66], [112, 70], [44, 62], [128, 46]] as const) bush(g, x, G + 1, z, Block.JungleLeaves, 952 + x);
  // Paths: side gate to the market and to the cave, market down through the forest to the temple's flank, the
  // cave's south mouth to the other flank.
  trail(g, [[60, 25.5], [53, 26.5], [46, 29], [43, 31]], 1.4, 975);
  trail(g, [[89, 25.5], [93, 28], [96, 31]], 1.3, 976);
  trail(g, [[37, 39], [36, 49], [40, 58], [48, 66], [56, 71]], 1.3, 977);
  trail(g, [[118, 55], [112, 62], [101, 66], [92, 71]], 1.3, 978);
  trail(g, [[56, 71], [57.5, 74.5]], 1.1, 979);
  // An old arch over the path from the side gate.
  arch(g, 53, 23, 53, 29, G, 5, RUIN, 980);
  // A ruined shrine by the causeway: three broken walls, a mossy floor, an altar with a light.
  for (let x = 53; x <= 59; x++) for (let z = 40; z <= 46; z++) twin(g, x, G, z, vnoise(x, z, 2, 981) > 0.5 ? Block.MossyBricks : Block.StoneBricks);
  ruinWall(g, 53, 40, 59, 40, G, 4, RUIN, 982, 0.1);
  ruinWall(g, 53, 41, 53, 46, G, 3, RUIN, 983, 0.2);
  ruinWall(g, 59, 41, 59, 44, G, 3, RUIN, 984, 0.2);
  twin(g, 56, G + 1, 43, Block.ChiseledBricks);
  twin(g, 56, G + 2, 43, Block.Glowstone);
  pillar(g, 51, 48, G, 2, 1, RUIN, 985);
  // Fallen logs and mossy boulders in the forest.
  for (let x = 84; x <= 89; x++) twin(g, x, G + 1, 51, Block.JungleLog);
  for (let z = 62; z <= 67; z++) twin(g, 24, G + 1, z, Block.JungleLog);
  for (let z = 48; z <= 52; z++) twin(g, 125, G + 1, z, Block.JungleLog);
  decorate(g, 86, G + 2, 51, Block.Moss);
  decorate(g, 24, G + 2, 64, Block.Moss);
  outcrop(g, 99, 17, G + 1, [[0, 1, 1], [1, 2, 2], [1, 2, 1]], Block.MossyCobblestone, Block.Moss);
  outcrop(g, 45, 52, G + 1, [[1, 1, 0], [2, 3, 1], [1, 2, 1]], Block.MossyCobblestone, Block.Moss);
  outcrop(g, 112, 50, G + 1, [[1, 2, 1], [0, 2, 1]], Block.Stone, Block.Moss);
  outcrop(g, 70, 62, G + 1, [[1, 1], [2, 1]], Block.MossyCobblestone, Block.Moss);
  rolling(g, 986);
  scatter(g, 960, (v, x, _y, z) => {
    if (v < 0.13) return Block.TallGrass;
    if (v < 0.21) return Block.Fern;
    if (v < 0.235) return hash2(z, x, 961) < 0.5 ? Block.FlowerRed : Block.FlowerYellow;
    if (v < 0.245) return Block.MushroomBrown;
    return 0;
  }, [Block.Grass, Block.Moss]);
  // Vines down the fort walls, the temple's tiers and the plateau's cliffs.
  for (const y of [G + 3, G + 5, G + 6, G + 9, G + 12]) rimVines(g, y, 962 + y, 0.28, 3);
  rimVines(g, G, 970, 0.5, 6);
  // No vines hanging inside the huts.
  for (const [x0, z0] of [[22, 18], [40, 17], [22, 40], [44, 42]] as const) {
    for (let x = x0 + 1; x <= x0 + 5; x++) for (let z = z0 + 1; z <= z0 + 5; z++) for (let y = G + 4; y <= G + 6; y++) if (g.get(x, y, z) === Block.Vines) twin(g, x, y, z, Block.Air);
  }

  // ---- the jungle below (out of the round), crowns under the line
  for (let i = 0; i < 22; i++) {
    const a = hash2(i, 0, 971) * Math.PI, side = hash2(i, 1, 971);
    const x = Math.round(C + Math.cos(a) * (60 + side * 10)), z = Math.round(C - Math.sin(a) * (66 + side * 8));
    if (x < 2 || x > S - 3 || z < 2 || inPlateau(x, z)) continue;
    const h = 4 + Math.floor(hash2(i, 2, 971) * 3);
    bigTree(g, x, VOID - 5 - h, z, h, Block.JungleLog, Block.JungleLeaves, 3, 972 + i);
  }

  return {
    id: 'jungle_gates',
    name: 'Jungle Gates',
    theme: 'Temple and jungle',
    world: w,
    // Moved in for 1v1 (owner 2026-12-17: "make the big maps usable for 1v1"): 54 apart, not 102. The places the
    // team modes' homes were built round are at z 24 and S - 24.
    spawns: [
      { x: C, y: G + 1, z: 48, yaw: 0 },
      { x: C, y: G + 1, z: S - 48, yaw: 180 },
    ],
    view: { x: C + 56, y: G + 38, z: C - 62, yaw: 40, pitch: 27 },
    skyTop: 0x4f8fd0,
    skyHorizon: 0xcde6c2,
    fog: 0xb8d8b0,
    voidY: VOID,
    below: 'void',
    notes: {
      size: '150 x 150 blocks (the plateau 114 x 122; a fort, a village, a cave hill and a forest on each half, the temple in the middle)',
      hazards: 'The plateau\'s cliffs all round drop into the jungle (out), with a spring falling off one side; the reflecting pools and the pool in each cave (water slows you and stops critical hits)',
      features: 'A gate fort round each spawn (walls with a walk on top, two gate towers, side gates, an altar, a well); a village of four stilt huts with plank walkways and a market; a cave hill with a ruined watchtower, a crystal chamber with a pool and a tunnel down to the crypt; a forest of giant trees with three tree houses and a rope bridge; a pillared causeway to the temple (four tiers, a stair to the top, a shrine, a hall inside and a big crypt under it, stairs down from both flanks); reflecting pools',
    },
    backdrop: jungleGatesScenery,
    plane: { y: 7, tile: 'jungle_leaves', fill: 0x2c5418 },
  };
}

function jungleGatesScenery(): Backdrop {
  const H = 80;
  const { g, done } = scenery(S, 80, H);
  /** At least 17 blocks (plus the scenery's own reach) from the plateau. */
  const clear = (x: number, z: number, reach: number) => {
    const dx = Math.max(18 - x, 0, x - 131), dz = Math.max(14 - z, 0, z - 135);
    return Math.hypot(dx, dz) >= 17 + reach;
  };
  for (const [i, [x, z, h, r]] of ([[-26, 30, 30, 7], [-34, 92, 26, 6], [20, -30, 24, 6], [-40, -26, 32, 8], [176, 40, 28, 7], [110, -34, 22, 6]] as const).entries()) {
    if (clear(x, z, r + 8)) giantTree(g, x, 6, z, h, r, 980 + i);
  }
  for (let i = 0; i < 56; i++) {
    const a = hash2(i, 1, 990) * Math.PI * 2, dist = 82 + hash2(i, 2, 991) * 40;
    const x = Math.round(C + Math.cos(a) * dist), z = Math.round(C + Math.sin(a) * dist);
    const r = 2 + Math.floor(hash2(i, 4, 993) * 3);
    if (!clear(x, z, r + 1)) continue;
    bigTree(g, x, 6, z, 3 + Math.floor(hash2(i, 3, 992) * 6), Block.JungleLog, Block.JungleLeaves, r, 1000 + i);
  }
  mountain(g, -52, 64, 20, 40, 5, 1060, H, (x, y, z, under) =>
    (under === 0 ? (vnoise(x, z, 5, 1062) > 0.7 ? Block.Grass : Block.Moss) : vnoise(x + y, z - y, 4, 1061) > 0.62 ? Block.MossyCobblestone : Block.Stone));
  return done();
}

export { decorate };
