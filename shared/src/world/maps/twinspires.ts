/**
 * Twin Spires (sky islands), large size, 2026-12-09 (owner: "build multiple for each size"; the name and theme are
 * spec section 18's team map, playable in duels now).
 *
 * A 128 x 128 world, the fighting area about 90 x 95, spawns 56 apart (86 until 2026-12-22). Five islands in the void:
 * - a home island for each player (46 x 31): a paved spawn between two obelisks, a grove and a ruined shrine on the
 *   right, and on the left a spire 9 wide and 16 high with a stair inside up to a deck with battlements;
 * - from each spire's deck a high walkway (+16, posts along both sides) runs over the middle and joins the other
 *   spire's, resting on columns on the central island;
 * - the central island (28 across): a ruined round temple, a ring of broken pillars round a sunken bowl (-3);
 * - two side islands (+2), one off each long side, each with a hill, a cave through it, a big tree and a waterfall;
 *   each joins both home islands and the central island by plank bridges, so there are routes round the middle.
 * Far away, more islands float in the void.
 */
import { Block, World, type Backdrop, type MapDef } from '../world.ts';
import { hash2 } from '../../util/rng.ts';
import {
  arena, bigTree, bridge, bush, cherryTree, floatIsland, hill, matAt, pillar, pond, rimVines, ruinWall, scatter,
  scenery, tower, tree, tunnel, twin, vnoise, waterColumn, type Grid, type Mats,
} from '../mapkit.ts';

const S = 128;
const HEIGHT = 96;
/** The home islands' ground: players stand at G + 1. */
const G = 40;
const C = S / 2;
/** The high walkway's deck. */
const HIGH = G + 16;

const SPIRE: Mats = { body: Block.StoneBricks, alt: Block.MossyBricks, altRate: 0.18, trim: Block.ChiseledBricks };
const RUIN: Mats = { body: Block.StoneBricks, alt: Block.MossyBricks, altRate: 0.45 };

/** A floating island's body: grass on top at `top`, a ragged rocky underside `depth` deep at the middle. */
function islandColumn(g: Grid, x: number, z: number, top: number, d: number, depth: number, seed: number): void {
  const tip = hash2(x, z, seed) < 0.05 ? 1 + Math.floor(hash2(x, z, seed + 1) * 4) : 0;
  const deep = 4 + Math.round(depth * Math.pow(1 - d, 0.65) * (0.65 + 0.7 * vnoise(x, z, 5, seed + 2))) + tip;
  for (let y = top - deep; y <= top; y++) twin(g, x, y, z, y === top ? Block.Grass : y > top - 3 ? Block.Dirt : Block.Stone);
}

export function twinSpires(): MapDef {
  const w = new World(S, HEIGHT, S);
  const g = arena(w);

  // ---- the islands (each built on the spawn A half; the other half is its twin)
  const SIDE = { x: 29, z: 64, r: 10, top: G + 2 };
  for (let z = 0; z < C; z++) {
    for (let x = 0; x < S; x++) {
      // Home island A.
      const hx = (x + 0.5 - C) / 23, hz = (z + 0.5 - 31) / 15;
      const dh = Math.pow(Math.abs(hx) ** 2.6 + Math.abs(hz) ** 2.6, 1 / 2.6) + (vnoise(x, z, 4, 11) - 0.5) * 0.12;
      if (dh <= 1) islandColumn(g, x, z, G, dh, 22, 12);
      // The central island (its own twin).
      const dc = Math.hypot(x + 0.5 - C, z + 0.5 - C) / 14 + (vnoise(x, z, 3, 13) - 0.5) * 0.12;
      if (dc <= 1) islandColumn(g, x, z, G, dc, 18, 14);
      // The side islands: this one and its twin, both built from this half.
      for (const [cx, cz] of [[SIDE.x, SIDE.z], [S - 1 - SIDE.x, S - 1 - SIDE.z]] as const) {
        const ds = Math.hypot(x + 0.5 - cx, z + 0.5 - cz) / SIDE.r + (vnoise(x, z, 3, 15) - 0.5) * 0.18;
        if (ds <= 1) islandColumn(g, x, z, SIDE.top, ds, 14, 16);
      }
    }
  }

  // ---- home island A: the spawn between two obelisks, a path, a grove and a shrine on the right
  for (let z = 15; z <= 27; z++) {
    for (let x = C - 6; x < C + 6; x++) {
      const d = Math.hypot(x + 0.5 - C, (z + 0.5 - 21) * 1.2);
      if (d > 4.8 || w.get(x, G, z) !== Block.Grass) continue;
      twin(g, x, G, z, d < 2.3 ? Block.Polished : vnoise(x, z, 2, 21) > 0.68 ? Block.MossyBricks : Block.StoneBricks);
    }
  }
  for (const x of [C - 6, C + 5]) for (let y = G + 1; y <= G + 6; y++) twin(g, x, y, 20, y === G + 6 ? Block.ChiseledBricks : Block.StoneBricks);
  for (let z = 27; z <= 45; z++) {
    const off = Math.round((vnoise(0, z, 6, 22) - 0.5) * 2);
    for (let x = C - 2 + off; x <= C + 1 + off; x++) if (w.get(x, G, z) === Block.Grass) twin(g, x, G, z, Block.Path);
  }
  // The grove on the right.
  bigTree(g, 49, G + 1, 30, 6, Block.OakLog, Block.OakLeaves, 3, 23);
  tree(g, 55, G + 1, 39, 6, Block.BirchLog, Block.BirchLeaves, 24);
  tree(g, 44, G + 1, 30, 5, Block.BirchLog, Block.BirchLeaves, 25);
  cherryTree(g, 56, G + 1, 25, 5, 26);
  for (const [x, z] of [[52, 34], [47, 25], [59, 42], [43, 33]] as const) bush(g, x, G + 1, z, Block.OakLeaves, 27 + x);
  // A ruined shrine at the grove's edge: two walls, a broken pillar, an altar block.
  ruinWall(g, 46, 36, 51, 36, G, 4, RUIN, 31, 0.12);
  ruinWall(g, 46, 36, 46, 40, G, 3, RUIN, 32, 0.12);
  pillar(g, 50, 39, G, 3, 1, RUIN, 33);
  twin(g, 48, G + 1, 38, Block.ChiseledBricks);

  // ---- the spire on the left, and the high walkway from its deck to the other spire
  tower(g, 73, 25, G, 9, 16, SPIRE, 3, 0, 41);
  // Leg A from the spire's far side, the gallery across the middle (its own twin), leg B as the twin of leg A.
  for (const x of [76, 77]) for (const y of [HIGH + 1]) twin(g, x, y, 33, Block.Air);
  for (let z = 34; z <= C - 2; z++) for (const x of [76, 77]) twin(g, x, HIGH, z, Block.StoneBricks);
  for (let x = C - 14; x <= C + 13; x++) for (const z of [C - 1, C]) twin(g, x, HIGH, z, Block.StoneBricks);
  // Posts along both sides of the leg and the gallery (every other block).
  for (let z = 34; z <= C - 2; z += 2) {
    twin(g, 75, HIGH + 1, z, Block.ChiseledBricks);
    twin(g, 78, HIGH + 1, z, Block.ChiseledBricks);
  }
  for (let x = C - 14; x <= C + 11; x += 2) twin(g, x, HIGH + 1, C - 2, Block.ChiseledBricks);
  twin(g, 78, HIGH + 1, C - 1, Block.ChiseledBricks);
  // Columns holding it up: on the home island under leg A, and on the central island under the gallery.
  for (const [x0, z0] of [[76, 41], [C - 9, C - 1], [C + 7, C - 1]] as const) {
    for (const [dx, dz] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) {
      const x = x0 + dx, z = z0 + dz;
      let base = G;
      while (base > G - 10 && !w.solid(x, base, z)) base--;
      for (let y = base + 1; y < HIGH; y++) twin(g, x, y, z, y === HIGH - 1 || y === base + 1 ? Block.ChiseledBricks : matAt(SPIRE, x, y, z, 42));
    }
  }

  // ---- the central island: a ruined round temple round a sunken bowl
  for (let z = C - 8; z < C; z++) {
    for (let x = C - 8; x < C + 8; x++) {
      const d = Math.hypot(x + 0.5 - C, z + 0.5 - C);
      if (d > 6.6) continue;
      const floor = d < 3.4 ? G - 3 : d < 5 ? G - 2 : G - 1;
      for (let y = floor + 1; y <= G + 1; y++) twin(g, x, y, z, Block.Air);
      twin(g, x, floor, z, d < 1.6 ? Block.ChiseledBricks : d < 3.4 ? Block.Polished : matAt(RUIN, x, floor, z, 51));
    }
  }
  // The ring of pillars (radius 10), some still joined by their lintel.
  const ring: [number, number, number][] = [];
  for (let k = 0; k < 6; k++) {
    const a = (k / 12) * Math.PI * 2 + Math.PI / 12;
    const x = Math.round(C - 0.5 + Math.cos(a) * 10), z = Math.round(C - 0.5 - Math.abs(Math.sin(a)) * 10);
    const h = [6, 3, 6, 6, 2, 5][k]!;
    pillar(g, x, z, G, h, 1, RUIN, 52 + k);
    ring.push([x, z, h]);
  }
  for (let k = 0; k + 1 < ring.length; k++) {
    const [ax, az, ah] = ring[k]!, [bx, bz, bh] = ring[k + 1]!;
    if (ah < 6 || bh < 6) continue;
    const n = Math.max(Math.abs(bx - ax), Math.abs(bz - az));
    for (let i = 0; i <= n; i++) twin(g, Math.round(ax + ((bx - ax) * i) / n), G + 7, Math.round(az + ((bz - az) * i) / n), Block.StoneBricks);
  }
  cherryTree(g, C + 9, G + 1, C - 5, 5, 58);

  // ---- bridges: home to the middle, and the plank bridges round the side islands
  for (let z = 44; z <= 54; z++) for (let x = C - 2; x <= C + 1; x++) twin(g, x, G, z, Block.StoneBricks);
  for (let z = 44; z <= 51; z += 2) {
    twin(g, C - 3, G + 1, z, Block.ChiseledBricks);
    twin(g, C + 2, G + 1, z, Block.ChiseledBricks);
  }
  // Side island to the middle (along x, at the middle line).
  bridge(g, SIDE.x + 8, C - 1, SIDE.top, C - 13, C - 1, G, 2, Block.SprucePlanks, Block.SpruceLog);
  // Home island A to the side island on its right, and to the other side island on its left (L-shaped).
  // Each L turns on a small plank landing held up by four log posts.
  for (const [lx, lz] of [[31, 36], [93, 36]] as const) {
    for (let x = lx; x <= lx + 3; x++) for (let z = lz; z <= lz + 3; z++) twin(g, x, G + 1, z, Block.SprucePlanks);
    for (const [x, z] of [[lx, lz], [lx + 3, lz], [lx, lz + 3], [lx + 3, lz + 3]] as const) for (let y = G - 1; y <= G + 2; y++) twin(g, x, y, z, Block.SpruceLog);
  }
  bridge(g, 44, 38, G, 35, 38, G + 1, 2, Block.SprucePlanks, Block.SpruceLog);
  bridge(g, 32, 40, G + 1, 32, SIDE.z - 9, SIDE.top, 2, Block.SprucePlanks, Block.SpruceLog);
  bridge(g, 84, 38, G, 92, 38, G + 1, 2, Block.SprucePlanks, Block.SpruceLog);
  bridge(g, 94, 40, G + 1, 94, S - 1 - SIDE.z - 9, SIDE.top, 2, Block.SprucePlanks, Block.SpruceLog);

  // ---- the side islands: a hill with a cave, a big tree, a waterfall off the edge
  hill(g, 25, 60, 2.5, 5, SIDE.top, 0, 61);
  tunnel(g, [[31, SIDE.top, 58], [26, SIDE.top, 59], [21, SIDE.top, 60], [18, SIDE.top, 61]], 1.4, 3.2, Block.Stone, 62);
  bigTree(g, 31, SIDE.top + 1, 69, 6, Block.OakLog, Block.OakLeaves, 3, 63);
  tree(g, 36, SIDE.top + 1, 60, 5, Block.BirchLog, Block.BirchLeaves, 64);
  for (const [x, z] of [[24, 68], [34, 66]] as const) bush(g, x, SIDE.top + 1, z, Block.OakLeaves, 65 + x);
  pond(g, 25.5, 67, 2.2, SIDE.top, 2, Block.Stone, 67);
  // A spring at the island's south lip, falling off the edge.
  for (const x of [22, 23]) {
    let lip = 66;
    while (lip < 80 && w.solid(x, SIDE.top, lip + 1)) lip++;
    for (const z of [lip, lip - 1]) {
      twin(g, x, SIDE.top, z, Block.Water);
      twin(g, x, SIDE.top - 1, z, Block.Stone);
    }
    waterColumn(g, x, lip + 1, SIDE.top, SIDE.top - 16);
  }

  // ---- plants and vines
  scatter(g, 71, (v, x, _y, z) => {
    if (v < 0.1) return Block.TallGrass;
    if (v < 0.13) return Block.Fern;
    if (v < 0.16) return hash2(z, x, 72) < 0.5 ? Block.FlowerRed : Block.FlowerYellow;
    return 0;
  });
  rimVines(g, G, 73, 0.4, 5);
  rimVines(g, SIDE.top, 74, 0.4, 5);

  return {
    id: 'twin_spires',
    name: 'Twin Spires',
    theme: 'Sky islands',
    world: w,
    // Moved in for 1v1 (owner 2026-12-17: "make the big maps usable for 1v1"): 56 apart, not 86. The places the
    // team modes' homes were built round are at z 21 and S - 21.
    spawns: [
      { x: C, y: G + 1, z: 36, yaw: 0 },
      { x: C, y: G + 1, z: S - 36, yaw: 180 },
    ],
    view: { x: C + 44, y: G + 30, z: C - 46, yaw: 44, pitch: 27 },
    skyTop: 0x5f8fe8,
    skyHorizon: 0xbcd6ff,
    fog: 0xbcd6ff,
    voidY: G - 30,
    below: 'void',
    notes: {
      size: '128 x 128 blocks (five islands: two homes 46 x 31, the middle 28 across, two side islands 20 across)',
      hazards: 'The void round every island and under every bridge; the high walkway (+16) has posts but no wall; a pond and waterfall on each side island',
      features: 'A spire on each home island (stair inside to a deck at +16) with a high walkway over the middle to the other spire, a ruined round temple with a sunken bowl (-3) in the middle, two side islands (+2) with a hill, a cave, a big tree and a waterfall, plank bridges joining every home island to both side islands, stone bridges to the middle, a grove and ruined shrine by each spawn',
    },
    backdrop: twinSpiresScenery,
  };
}

function twinSpiresScenery(): Backdrop {
  const { g, done } = scenery(S, 90, HEIGHT);
  const islands: [number, number, number, number, number][] = [
    [-30, G + 10, 34, 11, 16], [10, G - 12, -36, 8, 10], [76, G + 22, -42, 7, 11], [-46, G - 6, -14, 12, 16],
    [-26, G + 16, 110, 7, 9], [158, G - 4, 6, 9, 11], [40, G + 4, 166, 10, 13],
  ];
  for (const [i, [x, top, z, r, depth]] of islands.entries()) {
    floatIsland(g, x, top, z, r, depth, 400 + i * 7);
    if (i % 3 === 0) cherryTree(g, Math.floor(x) - 2, top + 1, Math.floor(z) + 1, 6, 440 + i);
    else if (r >= 8) bigTree(g, Math.floor(x) - 2, top + 1, Math.floor(z) + 1, 5, Block.OakLog, Block.OakLeaves, 3, 440 + i);
    if (r >= 10) ruinWall(g, Math.floor(x) - 5, Math.floor(z) + 5, Math.floor(x) + 2, Math.floor(z) + 5, top, 5, RUIN, 460 + i, 0.2);
  }
  return done();
}
