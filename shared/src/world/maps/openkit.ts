/**
 * Open arenas, 2026-12-09. The owner: "right now there isnt a ACTUAL pvp map its just some hide and seek maps, i need
 * big open maps, small open maps etc". Asked how open, they chose gentle hills and no buildings (open rolling ground,
 * two or three height levels, gentle slopes, no buildings, caves or walls on the floor); then "only make 2 maps for
 * each" size.
 *
 * What every open arena shares: the floor's outline and its height (hills and hollows that rise one block a step, with
 * flat ground between the steps), ponds and channels sunk flush into it, vines down its edge, and scenery far round
 * it. The blocks on the ground (grass, snow, paving, neon) are each map's own.
 *
 * Everything keeps the half-turn symmetry: outlines and noise are the same after a half turn, every hill and pond gets
 * a twin, and blocks go in through twin().
 */
import { Block } from '../world.ts';
import { hash2 } from '../../util/rng.ts';
import { bigTree, clamp01, decorate, floatIsland, giantTree, mountain, topOf, tree, twin, vnoise, type Grid } from '../mapkit.ts';

/** Value noise that is the same after a half turn: 0..1 (a little flatter than vnoise). */
export function symNoise(S: number, x: number, z: number, scale: number, seed: number): number {
  return (vnoise(x, z, scale, seed) + vnoise(S - 1 - x, S - 1 - z, scale, seed)) / 2;
}

/** A rounded rectangle rx by rz round the centre (p = 2 an ellipse, higher is squarer), its edge wobbling by `wobble`. */
export function oval(S: number, rx: number, rz: number, p: number, wobble: number, seed: number): (x: number, z: number) => number {
  const C = S / 2;
  return (x, z) => {
    const dx = Math.abs(x + 0.5 - C) / rx, dz = Math.abs(z + 0.5 - C) / rz;
    return Math.pow(dx ** p + dz ** p, 1 / p) + (symNoise(S, x, z, 4, seed) - 0.5) * wobble;
  };
}

/** Something round or long (a ridge, a channel) in the A half: its twin is added unless it is in the middle. */
interface Spot {
  x: number;
  z: number;
  /** The other end of a long one. */
  x2?: number;
  z2?: number;
  /** Radius across x, and across z when rz is not given. */
  r: number;
  rz?: number;
  /** In the middle of the map: it is its own twin. */
  mid?: boolean;
}

/** A hill (h > 0) or a hollow (h < 0). */
export interface Hill extends Spot {
  h: number;
  /** How much of the radius is flat on top, 0..1 (default 0.35). */
  flat?: number;
}

/** A pond or a channel, flush with the ground round it. */
export interface Pool extends Spot {
  depth: number;
  fluid?: number;
  /** The block under the fluid. */
  bed?: number;
  /** May run right to the edge (a channel that pours off it). */
  toEdge?: boolean;
}

export interface OpenSpec {
  S: number;
  /** Under 1 on the floor. Must be the same after a half turn (oval() is). */
  shape: (x: number, z: number) => number;
  hills: Hill[];
  pools?: Pool[];
  /** Gentle unevenness, in blocks either way. */
  roughness?: number;
  seed: number;
  /** Spawn A (B is its twin). The ground within 3.5 blocks of it is kept at level 0. */
  spawn: [number, number];
}

export interface Terrain {
  S: number;
  inside(x: number, z: number): boolean;
  /** The floor's height in blocks above level 0. */
  level(x: number, z: number): number;
  /** The outline value: under 1 inside, about 0 in the middle. */
  edge(x: number, z: number): number;
  /** Fluid depth here, 0 when none. */
  pool(x: number, z: number): number;
  fluid(x: number, z: number): number;
  bed(x: number, z: number): number;
  /** A neighbour on the floor is lower: the lip of a step. */
  lip(x: number, z: number): boolean;
  /** A neighbour is off the floor: the outer edge. */
  rim(x: number, z: number): boolean;
  /** Next to a pool (but not in one). */
  shore(x: number, z: number): boolean;
}

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;

function withTwins<T extends Spot>(S: number, list: T[]): T[] {
  return list.flatMap((s) => (s.mid ? [s] : [s, {
    ...s, x: S - s.x, z: S - s.z, x2: s.x2 === undefined ? undefined : S - s.x2, z2: s.z2 === undefined ? undefined : S - s.z2,
  }]));
}

/** How far a point is into a spot: 0 at its middle (or along its line), 1 at its edge. */
export function reach(s: Spot, px: number, pz: number): number {
  let dx = px - s.x, dz = pz - s.z;
  if (s.x2 !== undefined && s.z2 !== undefined) {
    const vx = s.x2 - s.x, vz = s.z2 - s.z;
    const t = clamp01((dx * vx + dz * vz) / (vx * vx + vz * vz || 1));
    dx -= t * vx;
    dz -= t * vz;
  }
  return Math.hypot(dx / s.r, dz / (s.rz ?? s.r));
}

const smooth = (s: number) => s * s * (3 - 2 * s);

export function terrain(o: OpenSpec): Terrain {
  const { S } = o;
  const N = S * S;
  const id = (x: number, z: number) => x * S + z;
  const ok = (x: number, z: number) => x >= 0 && z >= 0 && x < S && z < S;
  const inside = new Uint8Array(N), lev = new Int16Array(N), depth = new Uint8Array(N), fluid = new Uint8Array(N), bed = new Uint8Array(N);
  const out = new Float32Array(N);
  const hills = withTwins(S, o.hills), pools = withTwins(S, o.pools ?? []);
  for (let x = 0; x < S; x++) {
    for (let z = 0; z < S; z++) {
      const i = id(x, z), e = o.shape(x, z);
      out[i] = e;
      if (e >= 1) continue;
      inside[i] = 1;
      let up = 0, down = 0;
      for (const h of hills) {
        const d = reach(h, x + 0.5, z + 0.5);
        if (d >= 1) continue;
        const f = h.flat ?? 0.35;
        const s = d <= f ? 1 : smooth((1 - d) / (1 - f));
        if (h.h > 0) up = Math.max(up, h.h * s);
        else down = Math.min(down, h.h * s);
      }
      const n = o.roughness ? (symNoise(S, x, z, 7, o.seed) - 0.5) * 2 * o.roughness : 0;
      lev[i] = Math.round(up + down + n);
    }
  }
  // Level ground round both spawns.
  for (const [sx, sz] of [o.spawn, [S - o.spawn[0], S - o.spawn[1]]] as const) {
    for (let x = Math.floor(sx - 5); x <= sx + 5; x++) {
      for (let z = Math.floor(sz - 5); z <= sz + 5; z++) {
        if (ok(x, z) && inside[id(x, z)] && Math.hypot(x + 0.5 - sx, z + 0.5 - sz) <= 3.6) lev[id(x, z)] = 0;
      }
    }
  }
  // No step higher than one block: a cell may stand at most one over its lowest neighbour. The result does not depend
  // on the order cells are visited (it is the highest such ground under the first), so it keeps the symmetry.
  const settle = () => {
    for (let changed = true; changed;) {
      changed = false;
      for (let x = 0; x < S; x++) {
        for (let z = 0; z < S; z++) {
          const i = id(x, z);
          if (!inside[i]) continue;
          let m = Infinity;
          for (const [dx, dz] of DIRS) if (ok(x + dx, z + dz) && inside[id(x + dx, z + dz)]) m = Math.min(m, lev[id(x + dx, z + dz)]!);
          if (m !== Infinity && lev[i]! > m + 1) {
            lev[i] = m + 1;
            changed = true;
          }
        }
      }
    }
  };
  settle();
  // Ponds and channels: flat at the lowest ground they cover.
  for (const p of pools) {
    const cells: number[] = [];
    const R = Math.max(p.r, p.rz ?? p.r) + 2;
    const xs = [p.x, p.x2 ?? p.x], zs = [p.z, p.z2 ?? p.z];
    for (let x = Math.floor(Math.min(...xs) - R); x <= Math.max(...xs) + R; x++) {
      for (let z = Math.floor(Math.min(...zs) - R); z <= Math.max(...zs) + R; z++) {
        if (!ok(x, z) || !inside[id(x, z)] || (!p.toEdge && out[id(x, z)]! > 0.9)) continue;
        if (reach(p, x + 0.5, z + 0.5) + (symNoise(S, x, z, 2.5, o.seed + 7) - 0.5) * 0.8 < 1) cells.push(id(x, z));
      }
    }
    if (!cells.length) continue;
    const low = Math.min(...cells.map((i) => lev[i]!));
    for (const i of cells) {
      lev[i] = low;
      depth[i] = Math.max(depth[i]!, p.depth);
      fluid[i] = p.fluid ?? Block.Water;
      bed[i] = p.bed ?? Block.Sand;
    }
  }
  settle();
  const get = (a: Uint8Array | Int16Array, x: number, z: number) => (ok(x, z) ? a[id(x, z)]! : 0);
  return {
    S,
    inside: (x, z) => get(inside, x, z) === 1,
    level: (x, z) => get(lev, x, z),
    edge: (x, z) => (ok(x, z) ? out[id(x, z)]! : 9),
    pool: (x, z) => get(depth, x, z),
    fluid: (x, z) => get(fluid, x, z),
    bed: (x, z) => get(bed, x, z),
    lip: (x, z) => DIRS.some(([dx, dz]) => get(inside, x + dx, z + dz) === 1 && get(lev, x + dx, z + dz) < get(lev, x, z)),
    rim: (x, z) => DIRS.some(([dx, dz]) => get(inside, x + dx, z + dz) !== 1),
    shore: (x, z) => get(depth, x, z) === 0 && DIRS.some(([dx, dz]) => get(depth, x + dx, z + dz) > 0),
  };
}

/**
 * Writes the floor: each column from `bottom` up to its top at G + level, `mat` choosing each block (`under` counts
 * down from the top: 0 is the surface). Pools get their bed and fluid.
 */
export function lay(g: Grid, t: Terrain, G: number, bottom: (x: number, z: number, top: number) => number,
  mat: (x: number, y: number, z: number, under: number, top: number) => number): void {
  const C = t.S / 2;
  for (let z = 0; z < C; z++) {
    for (let x = 0; x < t.S; x++) {
      if (!t.inside(x, z)) continue;
      const top = G + t.level(x, z), d = t.pool(x, z);
      for (let y = Math.max(0, bottom(x, z, top)); y <= top; y++) {
        let b = mat(x, y, z, top - y, top);
        if (d && y > top - d) b = t.fluid(x, z);
        else if (d && y === top - d) b = t.bed(x, z);
        twin(g, x, y, z, b);
      }
    }
  }
}

/** The underside of a sky island: deepest in the middle, ragged, thin at the edge. */
export function skyBottom(t: Terrain, G: number, depth: number, seed: number): (x: number, z: number, top: number) => number {
  return (x, z) => {
    const e = clamp01(t.edge(x, z));
    return Math.max(1, Math.floor(G - 2 - depth * Math.pow(1 - e, 0.7) * (0.55 + 0.9 * vnoise(x, z, 3, seed))));
  };
}

/** Is (x, z) within w of the line through pts (with a little wobble)? */
export function onLine(x: number, z: number, pts: [number, number][], w: number, wobble = 0, seed = 0): boolean {
  const px = x + 0.5, pz = z + 0.5;
  let best = Infinity;
  for (let i = 0; i + 1 < pts.length; i++) {
    const [ax, az] = pts[i]!, [bx, bz] = pts[i + 1]!;
    best = Math.min(best, reach({ x: ax, z: az, x2: bx, z2: bz, r: 1 }, px, pz));
  }
  return best + (wobble ? (vnoise(x, z, 3, seed) - 0.5) * wobble : 0) < w;
}

/** Vines down the outside of the floor's edge, all round. */
export function edgeVines(g: Grid, t: Terrain, G: number, seed: number, rate: number, maxLen: number): void {
  const C = t.S / 2;
  for (let z = 0; z < C; z++) {
    for (let x = 0; x < t.S; x++) {
      if (!t.inside(x, z) || t.pool(x, z)) continue;
      for (const [dx, dz] of DIRS) {
        const nx = x + dx, nz = z + dz;
        if (t.inside(nx, nz) || hash2(x * 4 + dx + 2, z * 4 + dz + 2, seed) > rate) continue;
        const len = 1 + Math.floor(hash2(z * 4 + dz, x * 4 + dx, seed + 1) * maxLen);
        const top = G + t.level(x, z);
        for (let k = 0; k < len; k++) decorate(g, nx, top - k, nz, Block.Vines);
      }
    }
  }
}

/** Where a channel reaches the edge: the fluid keeps falling down the outside, to `yBottom`. */
export function falls(g: Grid, t: Terrain, G: number, yBottom: number): void {
  const C = t.S / 2;
  for (let z = 0; z < C; z++) {
    for (let x = 0; x < t.S; x++) {
      if (!t.inside(x, z) || !t.pool(x, z)) continue;
      for (const [dx, dz] of DIRS) {
        const nx = x + dx, nz = z + dz;
        if (t.inside(nx, nz)) continue;
        for (let y = G + t.level(x, z); y >= yBottom; y--) if (g.get(nx, y, nz) === Block.Air) twin(g, nx, y, nz, t.fluid(x, z));
      }
    }
  }
}

/** A flush ring round a point: true between radius r0 and r1. */
export const ring = (x: number, z: number, cx: number, cz: number, r0: number, r1: number): boolean => {
  const d = Math.hypot(x + 0.5 - cx, z + 0.5 - cz);
  return d >= r0 && d < r1;
};

// ---------------------------------------------------------------------------------------------- scenery

/** How far (x, z) is from the nearest cell of the floor. */
export function clearance(t: Terrain): (x: number, z: number) => number {
  const rim: [number, number][] = [];
  for (let x = 0; x < t.S; x++) for (let z = 0; z < t.S; z++) if (t.inside(x, z) && t.rim(x, z)) rim.push([x, z]);
  return (x, z) => {
    if (t.inside(x, z)) return 0;
    let best = Infinity;
    for (const [rx, rz] of rim) best = Math.min(best, Math.hypot(rx - x, rz - z));
    return best;
  };
}

/** Points round the arena at radius r0..r1 from the middle, kept 17 blocks plus `reach` clear of the floor. */
function around(t: Terrain, n: number, r0: number, r1: number, seed: number, reachOf: (i: number) => number): [number, number, number][] {
  const C = t.S / 2, far = clearance(t), pts: [number, number, number][] = [];
  for (let i = 0; i < n; i++) {
    const a = ((i + hash2(i, 7, seed) * 0.6) / n) * Math.PI; // one half: the twin fills the other
    const r = r0 + hash2(i, 8, seed) * (r1 - r0);
    const x = Math.round(C + Math.cos(a) * r), z = Math.round(C - Math.sin(a) * r);
    if (far(x, z) >= 17 + reachOf(i)) pts.push([x, z, i]);
  }
  return pts;
}

/** Floating islands round a sky arena, most with a tree, some with a waterfall. */
export function skyIslands(g: Grid, t: Terrain, G: number, n: number, r0: number, r1: number, seed: number): void {
  const size = (i: number) => 4 + Math.floor(hash2(i, 1, seed) * 6);
  for (const [x, z, i] of around(t, n, r0, r1, seed, (i) => size(i) + 3)) {
    const r = size(i), top = G - 12 + Math.floor(hash2(i, 2, seed) * 26);
    floatIsland(g, x, top, z, r, r + 3, seed + i * 5);
    const kind = hash2(i, 3, seed);
    if (kind < 0.45) bigTree(g, x, top + 1, z, 4 + (r >> 1), Block.OakLog, Block.OakLeaves, Math.min(4, 1 + (r >> 1)), seed + i);
    else if (kind < 0.7) tree(g, x, top + 1, z, 4, Block.BirchLog, Block.BirchLeaves, seed + i);
    if (kind > 0.8 && r >= 6) for (let y = top; y >= top - 34; y--) if (g.get(x + r - 1, y, z) === Block.Air) twin(g, x + r - 1, y, z, Block.Water);
  }
}

/** Mountains standing in the sea round an arena, all of one climate (owner 2026-12-14: "cold and hot dont go
 * together"): volcanoes with lava craters in a lava sea ('fire'), or glaciers in an icy sea ('ice'). */
export function seaPeaks(g: Grid, t: Terrain, SEA: number, H: number, n: number, r0: number, r1: number, seed: number, kind: 'fire' | 'ice'): void {
  const glacier = (x: number, y: number, z: number, under: number, top: number) => {
    if (y <= SEA + 2) return hash2(x + y, z, seed) < 0.5 ? Block.Stone : Block.PackedIce;
    if (under === 0) return top > SEA + 24 ? Block.Snow : Block.PackedIce;
    return vnoise(x + y, z, 5, seed + 1) > 0.75 ? Block.BlueIce : Block.PackedIce;
  };
  const volcanic = (x: number, y: number, z: number, under: number) => {
    if (under === 0 && vnoise(x, z, 3, seed + 2) > 0.72) return Block.Magma;
    return vnoise(x, z + y, 4, seed + 3) > 0.7 ? Block.Blackstone : Block.Basalt;
  };
  const size = (i: number) => 12 + Math.floor(hash2(i, 1, seed) * 14);
  for (const [x, z, i] of around(t, n, r0, r1, seed, size)) {
    const R = size(i), peak = Math.min(H - 3, SEA + 22 + Math.floor(hash2(i, 2, seed) * 30));
    const ice = kind === 'ice';
    mountain(g, x, z, R, peak, SEA - 3, seed + i * 3, H, ice ? glacier : volcanic);
    if (!ice) {
      // A crater of lava sunk into the summit, and a lava stream down the slope on one side, flush with the rock.
      let sx = x, sz = z;
      for (let dx = -4; dx <= 4; dx++) for (let dz = -4; dz <= 4; dz++) if (topOf(g, x + dx, z + dz, H) > topOf(g, sx, sz, H)) [sx, sz] = [x + dx, z + dz];
      for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) twin(g, sx + dx, topOf(g, sx + dx, sz + dz, H), sz + dz, Block.Lava);
      for (let k = 2; k < R + 4; k++) {
        const top = topOf(g, sx + k, sz, H);
        if (top <= SEA) break;
        twin(g, sx + k, top, sz, Block.Lava);
      }
    }
  }
}

/** Giant jungle trees and smaller crowns round a jungle arena, growing out of the canopy below. */
export function jungleRing(g: Grid, t: Terrain, base: number, n: number, r0: number, r1: number, seed: number): void {
  const size = (i: number) => 5 + Math.floor(hash2(i, 1, seed) * 4);
  for (const [x, z, i] of around(t, n, r0, r1, seed, (i) => size(i) + 6)) {
    giantTree(g, x, base, z, 22 + Math.floor(hash2(i, 2, seed) * 12), size(i), seed + i * 3);
  }
  for (const [x, z, i] of around(t, n * 3, r0 - 6, r1 + 10, seed + 50, () => 5)) {
    bigTree(g, x, base, z, 3 + Math.floor(hash2(i, 3, seed) * 7), Block.JungleLog, Block.JungleLeaves, 2 + (i % 3), seed + 60 + i);
  }
}

/** A ruined step pyramid far off in the jungle (scenery only: nothing on the arena floor). */
export function farPyramid(g: Grid, cx: number, cz: number, base: number, tiers: number, w0: number, seed: number): void {
  for (let k = 0; k < tiers; k++) {
    const half = w0 - k * 3, y0 = base + k * 4;
    for (let x = cx - half; x <= cx + half; x++) {
      for (let z = cz - half; z <= cz + half; z++) {
        for (let y = y0; y < y0 + 4; y++) {
          const edge = Math.abs(x - cx) === half || Math.abs(z - cz) === half;
          const v = hash2(x * 3 + y, z, seed);
          if (edge && y === y0 + 3 && v < 0.25) continue;
          twin(g, x, y, z, v < 0.35 ? Block.MossyBricks : v < 0.42 ? Block.CrackedBricks : Block.StoneBricks);
        }
        if (Math.abs(x - cx) === half || Math.abs(z - cz) === half) {
          if (hash2(x, z, seed + 1) < 0.3) for (let k2 = 1; k2 <= 3; k2++) decorate(g, x + Math.sign(x - cx), y0 + 4 - k2, z + Math.sign(z - cz), Block.Vines);
        }
      }
    }
  }
  const top = base + tiers * 4;
  for (let x = cx - 1; x <= cx + 1; x++) for (let z = cz - 1; z <= cz + 1; z++) twin(g, x, top, z, Block.ChiseledBricks);
  twin(g, cx, top + 1, cz, Block.Gold);
}

/** Lit towers round a night-city arena. */
export function skyline(g: Grid, t: Terrain, G: number, H: number, n: number, r0: number, r1: number, seed: number): void {
  const w = (i: number) => 8 + Math.floor(hash2(i, 1, seed) * 9);
  for (const [cx, cz, i] of around(t, n, r0, r1, seed, (i) => w(i))) {
    const wd = w(i), dp = 8 + Math.floor(hash2(i, 2, seed) * 9);
    const top = Math.min(H - 2, G - 8 + Math.floor(hash2(i, 3, seed) * 34));
    const x0 = cx - (wd >> 1), z0 = cz - (dp >> 1);
    const brick = i % 4 === 1, glass = i % 4 === 3;
    const band = i % 3 === 0 ? Block.NeonPink : i % 3 === 1 ? Block.NeonCyan : Block.NeonAmber;
    for (let x = x0; x < x0 + wd; x++) {
      for (let z = z0; z < z0 + dp; z++) {
        const edge = x === x0 || x === x0 + wd - 1 || z === z0 || z === z0 + dp - 1;
        const corner = (x === x0 || x === x0 + wd - 1) && (z === z0 || z === z0 + dp - 1);
        for (let y = 2; y <= top; y++) {
          let b: number = brick ? Block.RedBrick : Block.Concrete;
          if (edge && !corner && (glass || (y % 3 !== 0 && (x + z) % 2 === 0))) b = hash2(x * 7 + y, z, seed + i) < 0.34 ? Block.LitWindow : Block.Glass;
          if (edge && (y === top - 2 || (glass && y % 9 === 0))) b = band;
          if (y === top) b = Block.Metal;
          twin(g, x, y, z, b);
        }
      }
    }
    twin(g, x0 + (wd >> 1), top + 1, z0 + (dp >> 1), band);
  }
}
