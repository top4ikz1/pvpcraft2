/**
 * Duel maps, built in code so the server and every browser have the same blocks.
 *
 * Cloudstep (sky islands), Frostforge (lava and ice) and Vine Court (temple and jungle). Reworked on 2026-12-05
 * because they looked too plain and some were too small: 72 x 72 block worlds (they were 48 x 48), spawns 31 to 33
 * blocks apart, a landmark in the middle and behind each spawn, mixed materials, plants, and scenery around them that
 * only the browser draws (see `backdrop` in world.ts).
 *
 * Every map is identical after a 180 degree turn around its centre, so both spawns are equal (spec section 17): every
 * block goes through twin(). Top-down layouts are in docs/stage3/maps (section 18).
 */
import { Block, World, type Backdrop, type MapDef } from './world.ts';
import { hash2 } from '../util/rng.ts';

const SIZE = 72;
const HEIGHT = 56;
/** The arena floor: players stand at G + 1. */
const G = 24;
const C = SIZE / 2;
/** The scenery world reaches this far past the arena's world on every side. */
const M = 56;
const BH = 80;

/** Where blocks go: the arena's world, or the scenery world in arena coordinates. */
interface Grid {
  get(x: number, y: number, z: number): number;
  set(x: number, y: number, z: number, b: number): void;
}

/** Place a block and its 180-degree twin. */
function twin(g: Grid, x: number, y: number, z: number, b: number): void {
  g.set(x, y, z, b);
  g.set(SIZE - 1 - x, y, SIZE - 1 - z, b);
}

/** Fill a box (inclusive corners) and its twin. */
function box(g: Grid, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, b: number): void {
  for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) {
    for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) {
      for (let z = Math.min(z0, z1); z <= Math.max(z0, z1); z++) twin(g, x, y, z, b);
    }
  }
}

/** Only where the cell (and so its twin) is still air. */
function decorate(g: Grid, x: number, y: number, z: number, b: number): void {
  if (g.get(x, y, z) === Block.Air) twin(g, x, y, z, b);
}

/** Smooth value noise, 0..1, with features about `scale` blocks across. */
function vnoise(x: number, z: number, scale: number, seed: number): number {
  const gx = x / scale, gz = z / scale;
  const x0 = Math.floor(gx), z0 = Math.floor(gz);
  const fx = gx - x0, fz = gz - z0;
  const sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz);
  const a = hash2(x0, z0, seed), b = hash2(x0 + 1, z0, seed), c = hash2(x0, z0 + 1, seed), d = hash2(x0 + 1, z0 + 1, seed);
  return (a * (1 - sx) + b * sx) * (1 - sz) + (c * (1 - sx) + d * sx) * sz;
}

/** A per-cell random number for a block in 3D. */
function h3(x: number, y: number, z: number, seed: number): number {
  return hash2(x + y * 131, z - y * 71, seed);
}

/** One block from weighted choices, given a 0..1 value. */
function pick(v: number, opts: [number, number][]): number {
  const sum = opts.reduce((s, o) => s + o[0], 0);
  let t = 0;
  for (const [wgt, b] of opts) {
    t += wgt / sum;
    if (v < t) return b;
  }
  return opts[opts.length - 1]![1];
}

/** Rock for island undersides and cliffs: plain stone (2026-12-07: no speckle of odd blocks). */
function rock(_x: number, _y: number, _z: number, _seed: number): number {
  return Block.Stone;
}

/**
 * A rough outcrop for cover (a boulder, a basalt knot, a lump of glacier ice): `hs` gives the height of each column on
 * a 3 x 3 footprint from (x, z), so it reads as rock, not as a placed cube. `top` is the block on each column's top.
 */
function outcrop(g: Grid, x: number, z: number, y0: number, hs: number[][], body: number, top = body): void {
  for (let i = 0; i < hs.length; i++) {
    for (let j = 0; j < hs[i]!.length; j++) {
      const h = hs[i]![j]!;
      for (let k = 0; k < h; k++) twin(g, x + j, y0 + k, z + i, k === h - 1 ? top : body);
    }
  }
}

/** A round-topped tree: trunk from y, two wide leaf layers and two narrow ones. */
function tree(g: Grid, x: number, y: number, z: number, h: number, log: number, leaf: number, seed: number): void {
  for (let dy = -2; dy <= 1; dy++) {
    const r = dy >= 0 ? 1 : 2;
    for (let dx = -r; dx <= r; dx++) {
      for (let dz = -r; dz <= r; dz++) {
        if (Math.abs(dx) === r && Math.abs(dz) === r && (dy === 1 || hash2(x + dx, z + dz + dy * 7, seed) < 0.5)) continue;
        decorate(g, x + dx, y + h + dy, z + dz, leaf);
      }
    }
  }
  for (let i = 0; i < h; i++) twin(g, x, y + i, z, log);
}

/** A tree with a big rounded crown (radius r). */
function bigTree(g: Grid, x: number, y: number, z: number, h: number, log: number, leaf: number, r: number, seed: number): void {
  const cy = y + h - 1;
  const ry = Math.max(2, r * 0.7);
  for (let dx = -r - 1; dx <= r + 1; dx++) {
    for (let dy = -Math.ceil(ry); dy <= Math.ceil(ry) + 1; dy++) {
      for (let dz = -r - 1; dz <= r + 1; dz++) {
        const d = Math.hypot(dx / (r + 0.5), (dy - 0.5) / (ry + 0.5), dz / (r + 0.5)) + (h3(x + dx, cy + dy, z + dz, seed) - 0.5) * 0.3;
        if (d < 1) decorate(g, x + dx, cy + dy, z + dz, leaf);
      }
    }
  }
  for (let i = 0; i < h; i++) twin(g, x, y + i, z, log);
}

/** A spruce: a stepped cone of needles, dusted with snow when `snowy`. */
function spruce(g: Grid, x: number, y: number, z: number, h: number, snowy: boolean, seed: number): void {
  const radii = [0, 1, 2, 1, 2, 3, 2, 3, 3];
  const top = y + h;
  for (let i = 0; i <= h - 2 && i < radii.length; i++) {
    const r = radii[i]!;
    const ly = top - i;
    for (let dx = -r; dx <= r; dx++) {
      for (let dz = -r; dz <= r; dz++) {
        if (Math.abs(dx) + Math.abs(dz) > r + (r >= 2 ? 1 : 0) || (r > 0 && Math.abs(dx) === r && Math.abs(dz) === r)) continue;
        decorate(g, x + dx, ly, z + dz, Block.SpruceLeaves);
      }
    }
  }
  decorate(g, x, top + 1, z, snowy ? Block.Snow : Block.SpruceLeaves);
  for (let i = 0; i < h; i++) twin(g, x, y + i, z, Block.SpruceLog);
  if (!snowy) return;
  // Snow settles on the upward faces of the needles.
  for (let dx = -3; dx <= 3; dx++) {
    for (let dz = -3; dz <= 3; dz++) {
      for (let ly = y + 2; ly <= top; ly++) {
        if (g.get(x + dx, ly, z + dz) === Block.SpruceLeaves && g.get(x + dx, ly + 1, z + dz) === Block.Air && h3(x + dx, ly, z + dz, seed) < 0.14) {
          twin(g, x + dx, ly, z + dz, Block.Snow);
        }
      }
    }
  }
}

/**
 * A giant jungle tree: a 2 x 2 trunk, a wide flat crown with smaller crowns on branches, vines hanging. `inward` keeps
 * the branches on the +x and +z sides (a tree in a yard corner, so no crown hangs far outside the walls).
 */
function giantTree(g: Grid, x: number, y: number, z: number, h: number, r: number, seed: number, inward = false): void {
  const crown = (cx: number, cy: number, cz: number, rr: number) => {
    for (let dx = -rr - 1; dx <= rr + 1; dx++) {
      for (let dz = -rr - 1; dz <= rr + 1; dz++) {
        for (let dy = -2; dy <= 2; dy++) {
          const d = Math.hypot(dx / (rr + 0.5), dz / (rr + 0.5)) + Math.abs(dy) * 0.28 + (h3(cx + dx, cy + dy, cz + dz, seed) - 0.5) * 0.25;
          if (d < 1 && !(dy === 2 && d > 0.55)) decorate(g, cx + dx, cy + dy, cz + dz, Block.JungleLeaves);
        }
      }
    }
  };
  crown(x, y + h, z, r);
  const arms: [number, number][] = [[1, 0], [0, 1], [-1, 0], [0, -1]];
  for (let i = 0; i < 4; i++) {
    const [ax, az] = arms[i]!;
    if (inward ? ax < 0 || az < 0 : hash2(x + i, z, seed + 3) < 0.4) continue;
    const len = 3 + Math.floor(hash2(x, z + i, seed + 4) * 2);
    const by = y + Math.floor(h * 0.6) + i % 2;
    for (let k = 1; k <= len; k++) twin(g, x + ax * k + (ax < 0 ? 0 : ax), by + (k > 2 ? 1 : 0), z + az * k + (az < 0 ? 0 : az), Block.JungleLog);
    crown(x + ax * (len + 1), by + 2, z + az * (len + 1), Math.max(2, Math.round(r * 0.45)));
  }
  for (let i = 0; i < h; i++) {
    for (const [dx, dz] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) twin(g, x + dx, y + i, z + dz, Block.JungleLog);
  }
  // Vines down from the crown's underside.
  for (let dx = -r; dx <= r + 1; dx++) {
    for (let dz = -r; dz <= r + 1; dz++) {
      if (hash2(x + dx, z + dz, seed + 5) > 0.22) continue;
      let ly = y + h + 2;
      while (ly > y + h - 3 && g.get(x + dx, ly, z + dz) !== Block.JungleLeaves) ly--;
      if (g.get(x + dx, ly, z + dz) !== Block.JungleLeaves) continue;
      const len = 2 + Math.floor(hash2(z + dz, x + dx, seed + 6) * 5);
      for (let k = 1; k <= len; k++) decorate(g, x + dx, ly - k, z + dz, Block.Vines);
    }
  }
}

/** A floating island: grass on top, a ragged rocky underside, plants on the grass. */
function floatIsland(g: Grid, cx: number, top: number, cz: number, r: number, depth: number, seed: number): void {
  for (let x = Math.floor(cx - r - 2); x <= Math.ceil(cx + r + 2); x++) {
    for (let z = Math.floor(cz - r - 2); z <= Math.ceil(cz + r + 2); z++) {
      const d = Math.hypot(x + 0.5 - cx, z + 0.5 - cz) / r + (vnoise(x, z, 3, seed) - 0.5) * 0.3;
      if (d > 1) continue;
      const bottom = Math.floor(top - 1 - depth * Math.pow(1 - d, 0.7) * (0.6 + 0.8 * vnoise(x, z, 2.5, seed + 1)));
      for (let y = bottom; y <= top; y++) twin(g, x, y, z, y === top ? Block.Grass : y > top - 3 ? Block.Dirt : rock(x, y, z, seed + 2));
      const p = hash2(x, z, seed + 3);
      const plant = p < 0.22 ? Block.TallGrass : p < 0.27 ? Block.Fern : p < 0.3 ? Block.FlowerRed : p < 0.33 ? Block.FlowerYellow : 0;
      if (plant) decorate(g, x, top + 1, z, plant);
    }
  }
}

/** Vines hanging down the outside of every edge at height y (island rims, wall feet). */
function rimVines(w: World, y: number, seed: number, rate: number, maxLen: number): void {
  for (let z = 0; z < C; z++) {
    for (let x = 0; x < SIZE; x++) {
      if (!w.solid(x, y, z)) continue;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const nx = x + dx, nz = z + dz;
        if (w.get(nx, y, nz) !== Block.Air || w.get(nx, y + 1, nz) !== Block.Air) continue;
        if (hash2(x * 4 + dx + 2, z * 4 + dz + 2, seed) > rate) continue;
        const len = 1 + Math.floor(hash2(z * 4 + dz, x * 4 + dx, seed + 1) * maxLen);
        for (let k = 0; k < len; k++) decorate(w, nx, y - k, nz, Block.Vines);
      }
    }
  }
}

/** Plants on the open grass of one half (and so the other). */
function scatter(w: World, seed: number, choose: (v: number) => number): void {
  for (let z = 0; z < C; z++) {
    for (let x = 0; x < SIZE; x++) {
      const top = w.top(x, z);
      if (top < 0 || w.get(x, top, z) !== Block.Grass || w.get(x, top + 1, z) !== Block.Air) continue;
      const b = choose(hash2(x, z, seed));
      if (b) twin(w, x, top + 1, z, b);
    }
  }
}

/** A mountain rising from `base`: `mat` picks each block from its depth under the surface. */
function mountain(g: Grid, cx: number, cz: number, R: number, peak: number, base: number, seed: number,
  mat: (x: number, y: number, z: number, under: number, top: number) => number): void {
  for (let x = Math.floor(cx - R - 3); x <= Math.ceil(cx + R + 3); x++) {
    for (let z = Math.floor(cz - R - 3); z <= Math.ceil(cz + R + 3); z++) {
      const d = Math.hypot(x + 0.5 - cx, z + 0.5 - cz) / R + (vnoise(x, z, 9, seed) - 0.5) * 0.4;
      const sx = cx + R * 0.38, sz = cz - R * 0.3;
      const d2 = Math.hypot(x + 0.5 - sx, z + 0.5 - sz) / (R * 0.62) + (vnoise(x, z, 7, seed + 3) - 0.5) * 0.4;
      if (d >= 1 && d2 >= 1) continue;
      const ridge = 1 - Math.abs(vnoise(x, z, 6, seed + 2) - 0.5) * 2;
      const rough = 0.62 + 0.22 * vnoise(x, z, 9, seed + 1) + 0.16 * ridge;
      const shape = Math.max(d < 1 ? Math.pow(1 - d, 1.15) : 0, d2 < 1 ? 0.68 * Math.pow(1 - d2, 1.1) : 0) * rough;
      const top = Math.min(BH - 2, Math.floor(base + (peak - base) * shape));
      for (let y = base; y <= top; y++) twin(g, x, y, z, mat(x, y, z, top - y, top));
    }
  }
}

/** The scenery world, written in arena coordinates; nothing lands inside the arena's own world. */
function scenery(): { g: Grid; done: () => Backdrop } {
  const world = new World(SIZE + 2 * M, BH, SIZE + 2 * M);
  const g: Grid = {
    get: (x, y, z) => world.get(x + M, y, z + M),
    set: (x, y, z, b) => {
      if (x >= -1 && x <= SIZE && z >= -1 && z <= SIZE) return;
      world.set(x + M, y, z + M, b);
    },
  };
  return { g, done: () => ({ world, at: [-M, 0, -M] }) };
}

// ------------------------------------------------------------------------------------------------ Cloudstep

/**
 * Cloudstep (sky islands): an oval meadow 33 x 45 floating in the sky. In the middle, the stone floor of an old shrine
 * with four stone boulders for cover. Two grassy mounds give height for crits. A plank bridge on each side climbs to a small
 * island with an oak. Far away, more islands float, one with a waterfall. (2026-12-07: arches, lintels, lamps and
 * loose blocks taken out at the owner's request.)
 */
export function cloudstep(): MapDef {
  const w = new World(SIZE, HEIGHT, SIZE);
  // The main island.
  for (let z = 0; z < C; z++) {
    for (let x = 0; x < SIZE; x++) {
      const dx = (x + 0.5 - C) / 16.5, dz = (z + 0.5 - C) / 22.5;
      const d = Math.hypot(dx, dz) + (vnoise(x, z, 4, 31) - 0.5) * 0.14;
      if (d > 1) continue;
      const tip = hash2(x, z, 35) < 0.04 ? 1 + Math.floor(hash2(x, z, 36) * 2) : 0;
      const depth = 3 + Math.round(14 * Math.pow(1 - d, 0.7) * (0.7 + 0.6 * vnoise(x, z, 5, 33))) + tip;
      for (let y = G - depth; y <= G; y++) twin(w, x, y, z, y === G ? Block.Grass : y > G - 3 ? Block.Dirt : rock(x, y, z, 37));
    }
  }
  // Two mounds (+1 and +2) for height, off the line between the spawns.
  const mound = (cx: number, cz: number, r: number, seed: number) => {
    for (let x = Math.floor(cx - r - 1); x <= Math.ceil(cx + r + 1); x++) {
      for (let z = Math.floor(cz - r - 1); z <= Math.ceil(cz + r + 1); z++) {
        const d = Math.hypot(x + 0.5 - cx, z + 0.5 - cz) + (hash2(x, z, seed) - 0.5) * 0.8;
        const hh = d < r * 0.45 ? 2 : d < r ? 1 : 0;
        if (!hh || w.get(x, G, z) !== Block.Grass) continue;
        twin(w, x, G, z, Block.Dirt);
        for (let y = G + 1; y <= G + hh; y++) twin(w, x, y, z, y === G + hh ? Block.Grass : Block.Dirt);
      }
    }
  };
  mound(C - 12, C - 2, 3.8, 41);
  mound(C + 9, C - 10, 3.4, 42);
  // The spawn pad (polished, so it reads as a spawn).
  box(w, C - 2, G, C - 17, C + 1, G, C - 15, Block.Polished);
  // The shrine: a carved floor in the middle.
  for (let z = C - 7; z < C; z++) {
    for (let x = C - 7; x <= C + 6; x++) {
      const d = Math.hypot(x + 0.5 - C, z + 0.5 - C);
      let b = 0;
      if (d < 1.2) b = Block.ChiseledBricks;
      else if (d < 3.2) b = Block.Polished;
      else if (d < 4.6) b = vnoise(x, z, 3, 47) > 0.62 ? Block.MossyBricks : Block.StoneBricks;
      if (b) twin(w, x, G, z, b);
    }
  }
  // Four stone boulders round the shrine floor, for cover (each call places one and its half-turn twin).
  outcrop(w, C + 5, C - 5, G + 1, [[1, 2, 1], [2, 3, 1], [0, 1, 1]], Block.Stone);
  outcrop(w, C - 8, C - 5, G + 1, [[1, 1, 0], [2, 3, 2], [1, 2, 1]], Block.Stone);
  // Trees near the edges, off the line between the spawns.
  bigTree(w, C + 9, G + 1, C - 17, 5, Block.OakLog, Block.OakLeaves, 3, 55);
  tree(w, C - 11, G + 1, C - 11, 6, Block.BirchLog, Block.BirchLeaves, 56);
  tree(w, C + 13, G + 1, C - 1, 4, Block.OakLog, Block.OakLeaves, 57);
  // The side island (2 up), its bridge with a post at each end, and its oak.
  const si = { x: 8.5, z: C - 6.5, top: G + 2 };
  for (let x = 1; x <= 16; x++) {
    for (let z = Math.floor(si.z - 7); z <= Math.ceil(si.z + 7); z++) {
      const d = Math.hypot(x + 0.5 - si.x, z + 0.5 - si.z) / 6.2 + (vnoise(x, z, 3, 60) - 0.5) * 0.25;
      if (d > 1) continue;
      const bottom = Math.floor(si.top - 2 - 8 * Math.pow(1 - d, 0.7) * (0.7 + 0.6 * vnoise(x, z, 2.5, 61)));
      for (let y = bottom; y <= si.top; y++) twin(w, x, y, z, y === si.top ? Block.Grass : y > si.top - 3 ? Block.Dirt : rock(x, y, z, 62));
    }
  }
  for (let x = 14; x <= 21; x++) {
    const y = x >= 19 ? G : x >= 17 ? G + 1 : G + 2;
    for (const z of [C - 7, C - 6]) decorate(w, x, y, z, Block.Planks);
  }
  for (const [x, y] of [[21, G + 1], [14, G + 3]] as const) {
    decorate(w, x, y, C - 8, Block.OakLog);
    decorate(w, x, y, C - 5, Block.OakLog);
  }
  tree(w, 6, si.top + 1, C - 4, 5, Block.OakLog, Block.OakLeaves, 63);
  // Grass, ferns and flowers; vines down the island rims.
  scatter(w, 77, (v) => (v < 0.08 ? Block.TallGrass : v < 0.1 ? Block.Fern : v < 0.115 ? Block.FlowerRed : v < 0.13 ? Block.FlowerYellow : 0));
  rimVines(w, G, 78, 0.35, 4);
  rimVines(w, G + 2, 79, 0.35, 4);
  return {
    id: 'cloudstep',
    name: 'Cloudstep',
    theme: 'Sky islands',
    world: w,
    spawns: [
      { x: C, y: G + 1, z: C - 15.5, yaw: 0 },
      { x: C, y: G + 1, z: C + 15.5, yaw: 180 },
    ],
    view: { x: C + 21, y: G + 13, z: C - 21, yaw: 45, pitch: 22 },
    skyTop: 0x5f8fe8,
    skyHorizon: 0xbcd6ff,
    fog: 0xbcd6ff,
    voidY: G - 30,
    below: 'void',
    notes: {
      size: '72 x 72 blocks (main island 33 x 45)',
      hazards: 'The void on every side',
      features: 'The stone floor of an old shrine in the middle with four stone boulders for cover, two grassy mounds (+1, +2), trees near the edges, a plank bridge on each side up to a small island (+2)',
    },
    backdrop: cloudstepScenery,
  };
}

function cloudstepScenery(): Backdrop {
  const { g, done } = scenery();
  // [x, top, z, radius, depth]
  const islands: [number, number, number, number, number][] = [
    [-26, G + 7, 28, 9, 13], [14, G - 12, -24, 7, 9], [44, G + 18, -28, 6, 10], [-38, G - 6, -14, 10, 14],
    [-16, G + 12, 68, 5, 7], [88, G - 2, -6, 7, 9],
  ];
  for (const [i, [x, top, z, r, depth]] of islands.entries()) {
    floatIsland(g, x, top, z, r, depth, 100 + i * 7);
    if (r >= 6 && i !== 2) bigTree(g, Math.floor(x) - 2, top + 1, Math.floor(z) + 1, 5, Block.OakLog, Block.OakLeaves, 3, 140 + i);
    if (r >= 8) tree(g, Math.floor(x) + 4, top + 1, Math.floor(z) - 3, 6, Block.BirchLog, Block.BirchLeaves, 150 + i);
    if (r >= 5 && r < 6) tree(g, Math.floor(x), top + 1, Math.floor(z), 5, Block.BirchLog, Block.BirchLeaves, 160 + i);
  }
  // A waterfall off the big island facing the arena.
  const wx = -26 + 8, wz = 27;
  for (const z of [wz, wz + 1]) {
    for (let x = wx - 2; x <= wx; x++) if (g.get(x, G + 7, z) !== Block.Air) twin(g, x, G + 7, z, Block.Water);
    for (let y = G + 7; y >= G - 22; y--) twin(g, wx + 1, y, z, Block.Water);
  }
  return done();
}

// ------------------------------------------------------------------------------------------------ Frostforge

/**
 * Frostforge (lava and ice): a basalt island in a lava sea, half taken by a glacier. Each player has the glacier on
 * their left (snow, slippery packed ice, a lump of ice, spruces, a snowbank) and the volcanic side on their right
 * (basalt and blackstone, a lava basin, a knot of basalt, a ledge). A road of blackstone bricks runs from each spawn to a
 * round plaza of packed ice in the middle, crossed by an ice lane where knockback slides further. A low parapet runs
 * behind each spawn; the long sides are open to the lava. (2026-12-07: forge hall, gate, gold and lamps taken out at
 * the owner's request.)
 */
export function frostforge(): MapDef {
  const w = new World(SIZE, HEIGHT, SIZE);
  const SEA = G - 12; // the lava surface is the top of this block
  for (let x = 0; x < SIZE; x++) {
    for (let z = 0; z < SIZE; z++) {
      w.set(x, SEA - 4, z, Block.Basalt);
      for (let y = SEA - 3; y <= SEA; y++) w.set(x, y, z, Block.Lava);
    }
  }
  const iceAt = (x: number, z: number) => -(x + 0.5 - C) * (z + 0.5 - C) / 30 + (vnoise(x, z, 4, 45) - 0.5) * 1.6 > 0;
  // The island: a rounded slab 39 x 47 with cliffs straight down into the sea.
  for (let z = 0; z < C; z++) {
    for (let x = 0; x < SIZE; x++) {
      const dx = Math.abs(x + 0.5 - C) / 19.5, dz = Math.abs(z + 0.5 - C) / 23.5;
      const d = Math.pow(dx ** 4 + dz ** 4, 0.25) + (vnoise(x, z, 3, 41) - 0.5) * 0.08;
      if (d > 1) continue;
      const ice = iceAt(x, z);
      for (let y = SEA - 3; y <= G; y++) {
        let b: number;
        if (y === G) {
          b = ice ? (vnoise(x, z, 4, 46) > 0.62 ? Block.PackedIce : Block.Snow)
            : pick(vnoise(x, z, 3, 47), [[46, Block.Basalt], [46, Block.Blackstone], [8, Block.Magma]]);
        } else if (y >= G - 2) b = ice ? (y === G - 1 ? Block.Snow : Block.PackedIce) : Block.Blackstone;
        else if (y <= SEA + 1) b = h3(x, y, z, 49) < 0.6 ? Block.Obsidian : Block.Basalt;
        else if (ice) b = vnoise(x + y, z, 3, 50) > 0.7 ? Block.Basalt : Block.PackedIce;
        else b = vnoise(x, z + y * 3, 4, 51) > 0.72 ? Block.Magma : Block.Basalt;
        twin(w, x, y, z, b);
      }
    }
  }
  // The road from each spawn to the plaza: blackstone bricks.
  for (let z = 14; z <= C - 7; z++) {
    for (let x = C - 2; x <= C + 1; x++) twin(w, x, G, z, Block.BlackstoneBricks);
  }
  // The spawn pad.
  box(w, C - 2, G, C - 18, C + 1, G, C - 15, Block.Polished);
  // The plaza: packed ice inside an obsidian ring and a ring of blackstone bricks.
  for (let z = C - 8; z < C; z++) {
    for (let x = C - 8; x <= C + 7; x++) {
      const d = Math.hypot(x + 0.5 - C, z + 0.5 - C);
      if (d < 4.6) twin(w, x, G, z, Block.PackedIce);
      else if (d < 5.6) twin(w, x, G, z, Block.Obsidian);
      else if (d < 7) twin(w, x, G, z, Block.BlackstoneBricks);
    }
  }
  // The ice lane across the middle (4 wide), 6 blocks inside the long edges.
  for (let x = C - 13; x <= C + 12; x++) {
    for (const z of [C - 2, C - 1]) if (Math.abs(x + 0.5 - C) > 7) twin(w, x, G, z, Block.PackedIce);
  }
  // A low parapet along the back edge behind each spawn.
  for (let z = 0; z < C - 18; z++) {
    for (let x = 0; x < SIZE; x++) {
      if (!w.solid(x, G, z) || w.get(x, G + 1, z) !== Block.Air) continue;
      const edge = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dz]) => !w.solid(x + dx!, G, z + dz!));
      if (edge && Math.abs(x + 0.5 - C) < 13) twin(w, x, G + 1, z, Block.BlackstoneBricks);
    }
  }
  // The glacier, on each player's left: a lump of glacier ice for cover, spruces, a snowbank (+1).
  outcrop(w, C + 7, C - 11, G + 1, [[1, 2, 1], [2, 3, 2], [1, 2, 0]], Block.PackedIce, Block.Snow);
  spruce(w, C + 16, G + 1, C - 9, 7, false, 53);
  spruce(w, C + 11, G + 1, C - 20, 6, false, 54);
  box(w, C + 14, G + 1, C - 7, C + 17, G + 1, C - 4, Block.Snow);
  // The volcanic side, on each player's right: a lava basin with a magma rim.
  for (let x = C - 12; x <= C - 8; x++) {
    for (let z = C - 8; z <= C - 4; z++) {
      const rim = x === C - 12 || x === C - 8 || z === C - 8 || z === C - 4;
      if (rim) twin(w, x, G, z, Block.Magma);
      else {
        twin(w, x, G, z, Block.Lava);
        twin(w, x, G - 1, z, Block.Basalt);
      }
    }
  }
  // A knot of basalt for cover by the plaza, and a basalt ledge (+1) on the volcanic side.
  outcrop(w, C + 4, C - 8, G + 1, [[0, 1, 1], [1, 3, 2], [1, 2, 1]], Block.Basalt);
  box(w, C - 19, G + 1, C - 5, C - 17, G + 1, C - 1, Block.Basalt);
  return {
    id: 'frostforge',
    name: 'Frostforge',
    theme: 'Lava and ice',
    world: w,
    spawns: [
      { x: C, y: G + 1, z: C - 16.5, yaw: 0 },
      { x: C, y: G + 1, z: C + 16.5, yaw: 180 },
    ],
    view: { x: C + 24, y: G + 12, z: C - 28, yaw: 40, pitch: 20 },
    skyTop: 0x2a1b2e,
    skyHorizon: 0xc0603a,
    fog: 0x9a4a32,
    voidY: SEA - 2,
    below: 'lava',
    notes: {
      size: '72 x 72 blocks (island 39 x 47)',
      hazards: 'The lava sea around the island (out); a lava basin on each volcanic side (4 HP each half second, 1 deep, step out); packed ice in the plaza, the lane and patches on the glacier',
      features: 'Glacier on each player\'s left (a lump of ice, spruces, a snowbank +1), volcanic ground on the right (a lava basin, a basalt ledge +1), a road to a packed ice plaza, a knot of basalt for cover on each side, a low parapet behind each spawn',
    },
    backdrop: frostforgeScenery,
    plane: { y: SEA + 0.86, tile: 'lava', fill: 0xd2581a },
  };
}

function frostforgeScenery(): Backdrop {
  const { g, done } = scenery();
  const SEA = G - 12;
  const glacier = (x: number, y: number, z: number, under: number, top: number) => {
    if (y <= SEA + 2) return h3(x, y, z, 210) < 0.5 ? Block.Obsidian : Block.Basalt;
    if (under === 0) return top > SEA + 22 ? Block.Snow : Block.PackedIce;
    if (under < 3) return Block.PackedIce;
    return y < SEA + 10 ? Block.Basalt : Block.PackedIce;
  };
  const volcanic = (x: number, y: number, z: number, under: number) => {
    if (under === 0 && vnoise(x, z, 3, 212) > 0.7) return Block.Magma;
    return vnoise(x, z + y, 4, 213) > 0.7 ? Block.Blackstone : Block.Basalt;
  };
  mountain(g, -46, 20, 30, 60, SEA - 3, 200, glacier);
  mountain(g, 24, -48, 26, 54, SEA - 3, 201, glacier);
  mountain(g, -36, -36, 20, 48, SEA - 3, 202, volcanic);
  mountain(g, 100, 6, 18, 44, SEA - 3, 203, volcanic);
  // Lava falls down the volcanic peaks.
  for (const [x, z] of [[-27, -27], [-26, -27], [84, 4], [84, 5]] as const) {
    let top = BH - 1;
    while (top > SEA && g.get(x, top, z) === Block.Air) top--;
    for (let y = SEA; y <= top + 1; y++) twin(g, x, y, z, Block.Lava);
  }
  // Basalt stacks rising out of the sea.
  for (const [i, [x, z, wide, h]] of ([[-8, 42, 3, 11], [-4, 47, 2, 6], [28, -18, 3, 9], [33, -15, 2, 5]] as const).entries()) {
    for (let dx = 0; dx < wide; dx++) {
      for (let dz = 0; dz < wide; dz++) {
        const top = SEA + h - (h3(x + dx, 0, z + dz, 220 + i) < 0.4 ? 1 : 0);
        for (let y = SEA - 2; y <= top; y++) twin(g, x + dx, y, z + dz, y === top && i % 2 === 0 ? Block.Magma : Block.Basalt);
      }
    }
  }
  return done();
}

// ------------------------------------------------------------------------------------------------ Vine Court

/**
 * Vine Court (temple and jungle): a walled temple yard 40 x 46 on a jungle plateau. The walls (3 high, with
 * battlements and vines) keep the fight in; beyond them the plateau drops into the jungle, so a wind charge over a
 * wall is a fall, never a safe place to heal. In the middle stands a three-step altar; four mossy pillars give cover;
 * a giant jungle tree grows in two corners; two shallow pools break falls. (2026-12-07: gates, lamps, gold and the
 * distant temples taken out at the owner's request.)
 */
export function vineCourt(): MapDef {
  const w = new World(SIZE, HEIGHT, SIZE);
  const VOID = G - 6;
  const x0 = C - 20, x1 = C + 19, z0 = C - 23;
  const inYard = (x: number, z: number) => x >= x0 && x <= x1 && z >= z0 && z <= SIZE - 1 - z0 &&
    Math.min(x - x0, x1 - x) + Math.min(z - z0, SIZE - 1 - z0 - z) >= 3;
  const onWall = (x: number, z: number) => {
    if (inYard(x, z)) return false;
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) if (inYard(x + dx, z + dz)) return true;
    return false;
  };
  // The plateau under the yard and its walls, down into the jungle.
  for (let z = 0; z < C; z++) {
    for (let x = 0; x < SIZE; x++) {
      if (!inYard(x, z) && !onWall(x, z)) continue;
      const bottom = 9 + Math.floor(vnoise(x, z, 3, 59) * 5);
      for (let y = bottom; y <= G; y++) {
        const b = y >= G - 3 ? (onWall(x, z) && vnoise(x + y, z, 3, 60) > 0.55 ? Block.MossyBricks : Block.StoneBricks)
          : y > G - 7 ? Block.Dirt : rock(x, y, z, 63);
        twin(w, x, y, z, b);
      }
    }
  }
  // The yard floor: stone bricks with patches of moss; a paved way down the middle.
  for (let z = z0; z < C; z++) {
    for (let x = x0; x <= x1; x++) {
      if (!inYard(x, z)) continue;
      let b: number = Block.StoneBricks;
      if (Math.abs(x + 0.5 - C) < 1 && z < C - 6) b = Block.Polished;
      else if (vnoise(x, z, 5, 51) > 0.6) b = Block.MossyBricks;
      twin(w, x, G, z, b);
    }
  }
  // The walls: 3 high with battlements, mossy in patches.
  for (let z = 0; z < C; z++) {
    for (let x = 0; x < SIZE; x++) {
      if (!onWall(x, z)) continue;
      for (let y = G + 1; y <= G + 3; y++) twin(w, x, y, z, vnoise(x + y * 2, z, 3, 54) > 0.58 ? Block.MossyBricks : Block.StoneBricks);
      if ((x + z) % 2 === 0) twin(w, x, G + 4, z, vnoise(x, z, 3, 55) > 0.6 ? Block.MossyBricks : Block.StoneBricks);
    }
  }
  // The altar: 10 x 10 (+1) with a stone brick rim, 6 x 6 (+2), a carved 2 x 2 top (+3).
  box(w, C - 5, G + 1, C - 5, C + 4, G + 1, C - 1, Block.MossyBricks);
  for (let x = C - 5; x <= C + 4; x++) {
    for (let z = C - 5; z < C; z++) if (x === C - 5 || x === C + 4 || z === C - 5) twin(w, x, G + 1, z, Block.StoneBricks);
  }
  box(w, C - 3, G + 2, C - 3, C + 2, G + 2, C - 1, Block.StoneBricks);
  box(w, C - 1, G + 3, C - 1, C, G + 3, C - 1, Block.ChiseledBricks);
  // Shallow pools by the side walls (1 deep), with a stone brick rim.
  for (let x = C - 18; x <= C - 12; x++) {
    for (let z = C - 5; z <= C + 2; z++) {
      const rim = x === C - 18 || x === C - 12 || z === C - 5 || z === C + 2;
      twin(w, x, G, z, rim ? Block.StoneBricks : Block.Water);
      if (!rim) twin(w, x, G - 1, z, Block.MossyBricks);
    }
  }
  // Four pillars (2 x 2, 5 high) with vines, for cover.
  for (const [px, pz] of [[C - 12, C - 13], [C + 11, C - 14]] as const) {
    for (let y = G + 1; y <= G + 5; y++) {
      for (const [dx, dz] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) twin(w, px + dx, y, pz + dz, y === G + 1 ? Block.MossyBricks : Block.StoneBricks);
    }
    for (let y = G + 2; y <= G + 5; y++) {
      decorate(w, px - 1, y, pz, Block.Vines);
      decorate(w, px + 2, y, pz + 1, Block.Vines);
      if (y > G + 3) decorate(w, px, y, pz + 2, Block.Vines);
    }
  }
  // A giant jungle tree in two corners, its crown over the walls.
  giantTree(w, x0 + 3, G + 1, z0 + 3, 10, 4, 64, true);
  // Vines down the inside and outside of the walls.
  for (let z = 0; z < C; z++) {
    for (let x = 0; x < SIZE; x++) {
      if (!onWall(x, z)) continue;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        if (hash2(x * 4 + dx + 2, z * 4 + dz + 2, 65) > 0.3) continue;
        const len = 1 + Math.floor(hash2(z * 4 + dz, x * 4 + dx, 66) * (inYard(x + dx, z + dz) ? 3 : 9));
        for (let k = 0; k < len; k++) decorate(w, x + dx, G + 3 - k, z + dz, Block.Vines);
      }
    }
  }
  // The jungle below (out of the round: everything under VOID is a fall), crowns up to 2 under the line.
  const jungle: [number, number, number][] = [[4, 10, 6], [9, 3, 5], [5, 24, 7], [3, 40, 5], [8, 52, 6], [11, 66, 5], [22, 4, 6], [40, 6, 5], [60, 4, 6], [66, 18, 5], [2, 62, 4]];
  for (const [x, z, h] of jungle) {
    if (onWall(x, z) || inYard(x, z)) continue;
    bigTree(w, x, VOID - 4 - h, z, h, Block.JungleLog, Block.JungleLeaves, 3, 69 + x);
  }
  return {
    id: 'vine_court',
    name: 'Vine Court',
    theme: 'Temple and jungle',
    world: w,
    spawns: [
      { x: C, y: G + 1, z: C - 16.5, yaw: 0 },
      { x: C, y: G + 1, z: C + 16.5, yaw: 180 },
    ],
    view: { x: C + 20, y: G + 15, z: C - 30, yaw: 34, pitch: 28 },
    skyTop: 0x4f8fd0,
    skyHorizon: 0xcde6c2,
    fog: 0xb8d8b0,
    voidY: VOID,
    below: 'void',
    notes: {
      size: '72 x 72 blocks (yard 40 x 46)',
      hazards: 'No edge inside the walls; beyond them the plateau drops into the jungle, so a wind charge over a wall is a fall',
      features: 'A three-step altar in the middle (+1, +2, +3), four pillars with vines, a giant jungle tree in two corners, two shallow pools that break falls, walls with battlements, cut corners',
    },
    backdrop: vineCourtScenery,
    plane: { y: 7, tile: 'jungle_leaves', fill: 0x2c5418 },
  };
}

function vineCourtScenery(): Backdrop {
  const { g, done } = scenery();
  // Giant jungle trees all round, and smaller crowns breaking up the canopy.
  for (const [i, [x, z, h, r]] of ([[-14, 10, 30, 7], [-22, 52, 26, 6], [6, -14, 24, 6], [-30, -18, 32, 8], [88, 24, 28, 7], [-10, 84, 22, 6], [52, -30, 20, 5]] as const).entries()) {
    giantTree(g, x, 6, z, h, r, 310 + i);
  }
  for (let i = 0; i < 36; i++) {
    const a = hash2(i, 1, 320) * Math.PI * 2, dist = 22 + hash2(i, 2, 321) * 46;
    const x = Math.round(C + Math.cos(a) * dist), z = Math.round(C + Math.sin(a) * dist);
    const r = 2 + Math.floor(hash2(i, 4, 323) * 3);
    if (x >= -5 - r && x <= SIZE + 4 + r && z >= -5 - r && z <= SIZE + 4 + r) continue;
    const h = 3 + Math.floor(hash2(i, 3, 322) * 6);
    bigTree(g, x, 6, z, h, Block.JungleLog, Block.JungleLeaves, r, 330 + i);
  }
  // A mossy cliff with a waterfall into the jungle.
  mountain(g, -40, 34, 18, 34, 5, 340, (x, y, z, under) => (under === 0 ? Block.Grass : under < 3 ? Block.Dirt : rock(x, y, z, 342)));
  for (const z of [33, 34]) {
    let x = -22;
    while (x > -40 && g.get(x, 30, z) === Block.Air) x--;
    for (let y = 7; y <= 31; y++) twin(g, x + 1, y, z, Block.Water);
  }
  return done();
}

/** Duel arenas in the order the map ban shows them (section 18). */
export const DUEL_MAPS = ['cloudstep', 'frostforge', 'vine_court'];

/**
 * Quick Duel's map (section 16): drop the banned maps, then pick at random, avoiding either player's last map when
 * another is left. If both bans cover everything, every map is allowed again.
 */
export function pickMap(bans: (string | null)[], last: string[], random: () => number): string {
  let pool = DUEL_MAPS.filter((m) => !bans.includes(m));
  if (!pool.length) pool = [...DUEL_MAPS];
  const fresh = pool.filter((m) => !last.includes(m));
  const from = fresh.length ? fresh : pool;
  return from[Math.min(from.length - 1, Math.floor(random() * from.length))]!;
}

export const MAPS: Record<string, () => MapDef> = { cloudstep, frostforge, vine_court: vineCourt };
