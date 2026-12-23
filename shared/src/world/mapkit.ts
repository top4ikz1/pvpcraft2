/**
 * Building parts for the duel maps (2026-12-09 rework, owner: the maps were "way too boring and plain and small"):
 * terrain with hills and cliffs, caves, ruined walls, towers, arches, stairs, bridges, ponds and waterfalls, and
 * several kinds of tree. Maps come in three sizes and any of these parts works at any size.
 *
 * Every map is identical after a half turn around its centre, so both spawns are equal (spec section 17): every block
 * placed in the arena goes through twin(), which also places the half-turn copy. A part drawn in one half therefore
 * appears in the other half too; a part across the middle must be the same after a half turn by itself.
 */
import { Block, World, isSolidBlock, type Backdrop } from './world.ts';
import { hash2 } from '../util/rng.ts';

/** Where blocks go: the arena's world, or the scenery world in arena coordinates. S is the arena's width. */
export interface Grid {
  readonly S: number;
  /** Four teams (BedWars): everything stands four times, a quarter turn apart, instead of twice. */
  readonly four?: boolean;
  get(x: number, y: number, z: number): number;
  set(x: number, y: number, z: number, b: number): void;
}

/** The arena's own world as a grid (square: S = width = depth). */
export function arena(w: World, four = false): Grid {
  return { S: w.sx, four, get: (x, y, z) => w.get(x, y, z), set: (x, y, z, b) => w.set(x, y, z, b) };
}

/** Place a block and its half-turn twin (on an arena for four teams, the quarter turns too). */
export function twin(g: Grid, x: number, y: number, z: number, b: number): void {
  g.set(x, y, z, b);
  g.set(g.S - 1 - x, y, g.S - 1 - z, b);
  if (!g.four) return;
  g.set(g.S - 1 - z, y, x, b);
  g.set(z, y, g.S - 1 - x, b);
}

/** Fill a box (inclusive corners) and its twin. */
export function box(g: Grid, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, b: number): void {
  for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) {
    for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) {
      for (let z = Math.min(z0, z1); z <= Math.max(z0, z1); z++) twin(g, x, y, z, b);
    }
  }
}

/** Only where the cell (and so its twin) is still air. */
export function decorate(g: Grid, x: number, y: number, z: number, b: number): void {
  if (g.get(x, y, z) === Block.Air) twin(g, x, y, z, b);
}

export const solidAt = (g: Grid, x: number, y: number, z: number): boolean => isSolidBlock(g.get(x, y, z));

/** The highest solid block of a column at or under `from`, or -1. */
export function topOf(g: Grid, x: number, z: number, from = 120): number {
  for (let y = from; y >= 0; y--) if (solidAt(g, x, y, z)) return y;
  return -1;
}

/** Smooth value noise, 0..1, with features about `scale` blocks across. */
export function vnoise(x: number, z: number, scale: number, seed: number): number {
  const gx = x / scale, gz = z / scale;
  const x0 = Math.floor(gx), z0 = Math.floor(gz);
  const fx = gx - x0, fz = gz - z0;
  const sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz);
  const a = hash2(x0, z0, seed), b = hash2(x0 + 1, z0, seed), c = hash2(x0, z0 + 1, seed), d = hash2(x0 + 1, z0 + 1, seed);
  return (a * (1 - sx) + b * sx) * (1 - sz) + (c * (1 - sx) + d * sx) * sz;
}

/** A per-cell random number for a block in 3D. */
export function h3(x: number, y: number, z: number, seed: number): number {
  return hash2(x + y * 131, z - y * 71, seed);
}

/** One block from weighted choices, given a 0..1 value. */
export function pick(v: number, opts: [number, number][]): number {
  const sum = opts.reduce((s, o) => s + o[0], 0);
  let t = 0;
  for (const [wgt, b] of opts) {
    t += wgt / sum;
    if (v < t) return b;
  }
  return opts[opts.length - 1]![1];
}

export const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));

// ------------------------------------------------------------------------------------------------ terrain

/**
 * A hill: flat on top (radius `flat`), rising to `height` above `base`. Its slope is gentle (one block a step, so it can
 * be walked up) towards `walkDir` (degrees, 0 = +z) and steep, a cliff, elsewhere. `mat` picks the blocks: grass and
 * `sub` under it, stone where a column stands two or more over its neighbour (the cliff faces).
 */
export function hill(g: Grid, cx: number, cz: number, flat: number, height: number, base: number, walkDir: number, seed: number,
  surface: number = Block.Grass, rockB: number = Block.Stone, sub: number = Block.Dirt): (x: number, z: number) => number {
  const wr = (walkDir * Math.PI) / 180, wx = -Math.sin(wr), wz = Math.cos(wr);
  const reach = (x: number, z: number) => {
    const dx = x + 0.5 - cx, dz = z + 0.5 - cz, d = Math.hypot(dx, dz) || 1;
    const along = (dx * wx + dz * wz) / d; // 1 straight down the gentle side
    const run = 2 + (height + 1 - 2) * clamp01((along + 0.2) / 0.8); // cells from the flat edge to the foot
    return { d: d + (vnoise(x, z, 3, seed) - 0.5) * 1.4, run };
  };
  const tops = new Map<number, number>();
  const R = flat + height + 3;
  for (let x = Math.floor(cx - R); x <= Math.ceil(cx + R); x++) {
    for (let z = Math.floor(cz - R); z <= Math.ceil(cz + R); z++) {
      // Only on ground that is there: a hill by an island's edge stops at the edge.
      if (!solidAt(g, x, base, z)) continue;
      const { d, run } = reach(x, z);
      const t = d <= flat ? 1 : 1 - (d - flat) / run;
      if (t <= 0) continue;
      const top = base + Math.max(1, Math.round(height * Math.min(1, t)));
      tops.set(x * 4096 + z, top);
    }
  }
  const at = (x: number, z: number) => tops.get(x * 4096 + z) ?? base;
  for (const [k, top] of tops) {
    const x = Math.floor(k / 4096), z = k - x * 4096;
    const drop = Math.max(top - at(x + 1, z), top - at(x - 1, z), top - at(x, z + 1), top - at(x, z - 1));
    for (let y = base + 1; y <= top; y++) {
      const under = top - y;
      let b: number;
      if (under === 0) b = drop >= 3 && h3(x, y, z, seed + 1) < 0.35 ? rockB : surface;
      else if (drop >= 2 && under >= 1) b = rockB;
      else b = under < 3 ? sub : rockB;
      twin(g, x, y, z, b);
    }
  }
  return at;
}

/**
 * A cave passage through rock along `pts` ([x, floorY, z]: the player walks on the block at floorY). It is `r` wide each
 * side of the line and `hgt` tall in the middle, lower at the sides, with rough walls; the floor is `floor`.
 */
export function tunnel(g: Grid, pts: [number, number, number][], r: number, hgt: number, floor: number, seed: number): void {
  for (let i = 0; i + 1 < pts.length; i++) {
    const [ax, ay, az] = pts[i]!, [bx, by, bz] = pts[i + 1]!;
    const len = Math.hypot(bx - ax, bz - az);
    const n = Math.max(1, Math.ceil(len * 2));
    for (let s = 0; s <= n; s++) {
      const t = s / n;
      const px = ax + (bx - ax) * t, pz = az + (bz - az) * t, fy = Math.round(ay + (by - ay) * t);
      for (let x = Math.floor(px - r - 1); x <= Math.ceil(px + r + 1); x++) {
        for (let z = Math.floor(pz - r - 1); z <= Math.ceil(pz + r + 1); z++) {
          const d = Math.hypot(x + 0.5 - px, z + 0.5 - pz) + (vnoise(x, z, 2, seed) - 0.5) * 0.9;
          if (d > r) continue;
          const roof = Math.max(2, Math.round(hgt - (d / r) ** 2 * 1.6 + (h3(x, 0, z, seed + 1) - 0.5) * 0.8));
          for (let y = fy + 1; y <= fy + roof; y++) twin(g, x, y, z, Block.Air);
          twin(g, x, fy, z, floor);
        }
      }
    }
  }
}

/** Water from `yTop` down to `yBottom` (inclusive) in one column and its twin: a waterfall or a spring. */
export function waterColumn(g: Grid, x: number, z: number, yTop: number, yBottom: number): void {
  for (let y = yTop; y >= yBottom; y--) twin(g, x, y, z, Block.Water);
}

/** A round pond: `fluid` (water unless given) `depth` deep with its surface at `y`, a rim of `rim`, a floor of `bed`. */
export function pond(g: Grid, cx: number, cz: number, r: number, y: number, depth: number, rim: number, seed: number,
  fluid: number = Block.Water, bed?: number): void {
  for (let x = Math.floor(cx - r - 2); x <= Math.ceil(cx + r + 2); x++) {
    for (let z = Math.floor(cz - r - 2); z <= Math.ceil(cz + r + 2); z++) {
      const d = Math.hypot(x + 0.5 - cx, z + 0.5 - cz) + (vnoise(x, z, 3, seed) - 0.5) * 1.2;
      if (d > r + 1.3) continue;
      if (d > r) {
        twin(g, x, y, z, rim);
        for (let k = 1; k <= 2; k++) if (g.get(x, y + k, z) !== Block.Air && !solidAt(g, x, y + k, z)) twin(g, x, y + k, z, Block.Air);
        continue;
      }
      const dd = Math.max(1, Math.round(depth * (1 - (d / r) ** 2) + 0.4));
      for (let k = 0; k < dd; k++) twin(g, x, y - k, z, fluid);
      twin(g, x, y - dd, z, bed ?? (h3(x, 0, z, seed + 1) < 0.5 ? Block.Sand : Block.Dirt));
      for (let k = 1; k <= 3; k++) twin(g, x, y + k, z, Block.Air);
    }
  }
}

// ------------------------------------------------------------------------------------------------ buildings

export interface Mats {
  /** The main stone of walls. */
  body: number;
  /** Mixed in by noise (moss, a second stone). */
  alt?: number;
  altRate?: number;
  /** Corners, door and window frames, the top course. */
  trim?: number;
}

export function matAt(m: Mats, x: number, y: number, z: number, seed: number): number {
  if (m.alt !== undefined && vnoise(x + y * 2, z - y, 2.5, seed) < (m.altRate ?? 0.35)) return m.alt;
  return m.body;
}

/** Ground level (the top solid block) under a cell, looking down from `from`. */
export function groundAt(g: Grid, x: number, z: number, from: number): number {
  for (let y = from; y > from - 24; y--) if (solidAt(g, x, y, z)) return y;
  return from - 24;
}

/**
 * A ruined wall along a straight line, standing on whatever ground is there: up to `h` high, its top broken away in
 * steps, with a gap here and there. Footings go down to the ground so nothing floats.
 */
export function ruinWall(g: Grid, x0: number, z0: number, x1: number, z1: number, base: number, h: number, m: Mats, seed: number, gaps = 0.12): void {
  const n = Math.max(Math.abs(x1 - x0), Math.abs(z1 - z0));
  for (let i = 0; i <= n; i++) {
    const x = Math.round(x0 + ((x1 - x0) * i) / (n || 1)), z = Math.round(z0 + ((z1 - z0) * i) / (n || 1));
    const v = vnoise(i, seed % 97, 3, seed);
    if (i > 0 && i < n && hash2(i, seed, seed + 2) < gaps) continue;
    const top = base + Math.max(1, Math.round(h * (0.35 + 0.75 * v)));
    const ground = groundAt(g, x, z, base);
    for (let y = ground + 1; y <= Math.min(top, base + h); y++) twin(g, x, y, z, i === 0 || i === n ? m.trim ?? m.body : matAt(m, x, y, z, seed + 3));
  }
}

/**
 * A square tower, `n` wide (odd, 7 or more), `h` tall, standing on the block at y. Hollow, with a doorway facing
 * `door` (0 = -z side, 1 = +x, 2 = +z, 3 = -x), windows, and a stair of single blocks round the inside up to a deck
 * with battlements. `ruin` (0..1) breaks away the top on one side.
 */
export function tower(g: Grid, x0: number, z0: number, y: number, n: number, h: number, m: Mats, door: number, ruin: number, seed: number): void {
  const x1 = x0 + n - 1, z1 = z0 + n - 1;
  // Footing down to the ground under every wall cell, so it never floats on a slope.
  for (let x = x0; x <= x1; x++) {
    for (let z = z0; z <= z1; z++) {
      const g0 = groundAt(g, x, z, y);
      for (let yy = g0 + 1; yy <= y; yy++) twin(g, x, yy, z, m.trim ?? m.body);
    }
  }
  // Walls.
  for (let yy = y + 1; yy <= y + h; yy++) {
    for (let x = x0; x <= x1; x++) {
      for (let z = z0; z <= z1; z++) {
        const edge = x === x0 || x === x1 || z === z0 || z === z1;
        if (!edge) {
          twin(g, x, yy, z, Block.Air);
          continue;
        }
        const corner = (x === x0 || x === x1) && (z === z0 || z === z1);
        twin(g, x, yy, z, corner ? m.trim ?? m.body : yy === y + h ? m.body : matAt(m, x, yy, z, seed));
      }
    }
  }
  // The inside stair: up one block per cell, round the inside walls (clockwise from the door's left). Each step juts
  // out of the wall two blocks deep with open space under it, so from the floor it reads as a spiral stair.
  const ring: [number, number][] = [];
  for (let x = x0 + 1; x <= x1 - 1; x++) ring.push([x, z0 + 1]);
  for (let z = z0 + 2; z <= z1 - 1; z++) ring.push([x1 - 1, z]);
  for (let x = x1 - 2; x >= x0 + 1; x--) ring.push([x, z1 - 1]);
  for (let z = z1 - 2; z >= z0 + 2; z--) ring.push([x0 + 1, z]);
  // The cell just inside the doorway stays floor (the doorway is only 2 high, so nobody can jump from it), and the
  // first step is the next cell round, one block up.
  const mid0 = Math.floor(n / 2);
  const inside = ([[x0 + mid0, z0 + 1], [x1 - 1, z0 + mid0], [x0 + mid0, z1 - 1], [x0 + 1, z0 + mid0]] as const)[door % 4]!;
  const startAt = ring.findIndex(([rx, rz]) => rx === inside[0] && rz === inside[1]) + 1;
  const steps = h - 1;
  const stairCells = new Map<number, number>();
  for (let k = 0; k < steps; k++) {
    const [sx, sz] = ring[(startAt + k) % ring.length]!;
    const sy = y + 1 + k;
    for (let yy = Math.max(y + 1, sy - 1); yy <= sy; yy++) twin(g, sx, yy, sz, yy === sy ? m.trim ?? m.body : m.body);
    stairCells.set(sx * 4096 + sz, sy);
  }
  // The deck at y + h, open over the top of the stair for head room.
  for (let x = x0 + 1; x <= x1 - 1; x++) {
    for (let z = z0 + 1; z <= z1 - 1; z++) {
      const s = stairCells.get(x * 4096 + z);
      if (s !== undefined && s >= y + h - 2) continue;
      if (s !== undefined) continue;
      twin(g, x, y + h, z, m.body);
    }
  }
  // Battlements on the deck's rim.
  for (let x = x0; x <= x1; x++) {
    for (let z = z0; z <= z1; z++) {
      const edge = x === x0 || x === x1 || z === z0 || z === z1;
      if (edge && (x + z) % 2 === 0) twin(g, x, y + h + 1, z, m.body);
    }
  }
  // Doorway (2 high, 1 wide; 3 wide towers and up get it in the middle) and windows.
  const mid = Math.floor(n / 2);
  const doorCell = ([[x0 + mid, z0], [x1, z0 + mid], [x0 + mid, z1], [x0, z0 + mid]] as const)[door % 4]!;
  for (let yy = y + 1; yy <= y + 2; yy++) twin(g, doorCell[0], yy, doorCell[1], Block.Air);
  for (let side = 0; side < 4; side++) {
    if (side === door % 4) continue;
    const [wx, wz] = ([[x0 + mid, z0], [x1, z0 + mid], [x0 + mid, z1], [x0, z0 + mid]] as const)[side]!;
    for (const wy of [y + 3, y + h - 2]) if (wy > y + 2 && wy < y + h) twin(g, wx, wy, wz, Block.Air);
  }
  // Ruin: the top broken away towards one corner, in steps.
  if (ruin > 0) {
    for (let x = x0; x <= x1; x++) {
      for (let z = z0; z <= z1; z++) {
        const t = ((x - x0) + (z - z0)) / (2 * (n - 1));
        const cut = Math.round(ruin * h * 0.6 * clamp01((t - 0.45) / 0.55) + (h3(x, 0, z, seed + 5) - 0.5) * 1.5);
        if (cut <= 0) continue;
        const edge = x === x0 || x === x1 || z === z0 || z === z1;
        if (!edge) continue;
        for (let yy = y + h + 1 - cut; yy <= y + h + 1; yy++) if (yy > y + 3) twin(g, x, yy, z, Block.Air);
      }
    }
  }
}

/**
 * An arch over a passage between (xa, za) and (xb, zb) (same x or same z): two posts `h` high, a lintel on top, and a
 * stepped underside one block into the span at each end.
 */
export function arch(g: Grid, xa: number, za: number, xb: number, zb: number, y: number, h: number, m: Mats, seed: number): void {
  const n = Math.max(Math.abs(xb - xa), Math.abs(zb - za));
  for (let i = 0; i <= n; i++) {
    const x = xa + Math.sign(xb - xa) * i, z = za + Math.sign(zb - za) * i;
    const post = i === 0 || i === n;
    const step = i === 1 || i === n - 1;
    const ground = groundAt(g, x, z, y + 1);
    if (post) for (let yy = ground + 1; yy <= y + h; yy++) twin(g, x, yy, z, matAt(m, x, yy, z, seed));
    else {
      const key = Math.abs(i - n / 2) < 1;
      twin(g, x, y + h, z, key ? m.trim ?? m.body : m.body);
      if (step && n > 3) twin(g, x, y + h - 1, z, matAt(m, x, y + h - 1, z, seed));
    }
  }
}

/** A square pillar `w` wide from the ground up to y + h, with a wider foot. */
export function pillar(g: Grid, x: number, z: number, y: number, h: number, w: number, m: Mats, seed: number): void {
  for (let dx = 0; dx < w; dx++) {
    for (let dz = 0; dz < w; dz++) {
      const ground = groundAt(g, x + dx, z + dz, y + 1);
      for (let yy = ground + 1; yy <= y + h; yy++) twin(g, x + dx, yy, z + dz, yy === y + 1 || yy === y + h ? m.trim ?? m.body : matAt(m, x + dx, yy, z + dz, seed));
    }
  }
}

/**
 * Steps from (x, z), standing on y, rising one block per cell along (dx, dz) for `n` cells, `w` wide across, filled
 * underneath down to the ground so they read as built.
 */
export function stairs(g: Grid, x: number, z: number, y: number, dx: number, dz: number, n: number, w: number, mat: number): void {
  const ax = dz !== 0 ? 1 : 0, az = dx !== 0 ? 1 : 0;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < w; j++) {
      const cx = x + dx * i + ax * j, cz = z + dz * i + az * j;
      const top = y + 1 + i;
      const ground = groundAt(g, cx, cz, top);
      for (let yy = ground + 1; yy <= top; yy++) twin(g, cx, yy, cz, mat);
      for (let yy = top + 1; yy <= top + 3; yy++) if (solidAt(g, cx, yy, cz)) twin(g, cx, yy, cz, Block.Air);
    }
  }
}

/**
 * A plank bridge from (xa, za) at height ya to (xb, zb) at yb (the deck blocks' heights), `w` wide, rising at most
 * one block per cell, with log posts at both ends and every few blocks along both sides.
 */
export function bridge(g: Grid, xa: number, za: number, ya: number, xb: number, zb: number, yb: number, w: number, deck: number, post: number): void {
  const n = Math.max(Math.abs(xb - xa), Math.abs(zb - za));
  const sx = Math.sign(xb - xa), sz = Math.sign(zb - za);
  const ax = sz !== 0 ? 1 : 0, az = sx !== 0 ? 1 : 0;
  const half = Math.floor((w - 1) / 2);
  for (let i = 0; i <= n; i++) {
    const t = n ? i / n : 0;
    const yy = Math.round(ya + (yb - ya) * t);
    for (let j = -half; j <= w - 1 - half; j++) {
      const x = xa + sx * i + ax * j, z = za + sz * i + az * j;
      twin(g, x, yy, z, deck);
      for (let k = 1; k <= 3; k++) if (g.get(x, yy + k, z) !== Block.Air && !solidAt(g, x, yy + k, z)) twin(g, x, yy + k, z, Block.Air);
    }
    if (i % 4 === 0 || i === n) {
      for (const j of [-half - 1, w - half]) {
        const x = xa + sx * i + ax * j, z = za + sz * i + az * j;
        twin(g, x, yy, z, post);
        twin(g, x, yy + 1, z, post);
        // A post goes down below the deck too: it holds the bridge up.
        for (let k = 1; k <= 2; k++) twin(g, x, yy - k, z, post);
      }
    }
  }
}

/**
 * Steps cut down into the ground: from (x, z), where the floor is y, down one block per cell along (dx, dz) for `n`
 * cells, `w` wide; each step is a block of `floor` with three free blocks over it (open to the sky near the top,
 * a covered passage deeper down).
 */
export function descent(g: Grid, x: number, z: number, y: number, dx: number, dz: number, n: number, w: number, floor: number): void {
  const ax = dz !== 0 ? 1 : 0, az = dx !== 0 ? 1 : 0;
  for (let i = 0; i <= n; i++) {
    for (let j = 0; j < w; j++) {
      const cx = x + dx * i + ax * j, cz = z + dz * i + az * j;
      const fy = y - i;
      twin(g, cx, fy, cz, floor);
      for (let yy = fy + 1; yy <= fy + 3; yy++) twin(g, cx, yy, cz, Block.Air);
    }
  }
}

/** A room carved out of rock: inside from (x0, z0) to (x1, z1), floor block at y, `h` free blocks, walls and ceiling of `m`. */
export function crypt(g: Grid, x0: number, z0: number, x1: number, z1: number, y: number, h: number, m: Mats, floor: number, seed: number): void {
  for (let x = x0 - 1; x <= x1 + 1; x++) {
    for (let z = z0 - 1; z <= z1 + 1; z++) {
      const wall = x < x0 || x > x1 || z < z0 || z > z1;
      for (let yy = y; yy <= y + h + 1; yy++) {
        if (wall || yy === y + h + 1) twin(g, x, yy, z, matAt(m, x, yy, z, seed));
        else if (yy === y) twin(g, x, yy, z, floor);
        else twin(g, x, yy, z, Block.Air);
      }
    }
  }
}

// ------------------------------------------------------------------------------------------------ nature

/** A round-topped tree: trunk from y, two wide leaf layers and two narrow ones. */
export function tree(g: Grid, x: number, y: number, z: number, h: number, log: number, leaf: number, seed: number): void {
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
export function bigTree(g: Grid, x: number, y: number, z: number, h: number, log: number, leaf: number, r: number, seed: number): void {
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

/**
 * A cherry tree: a trunk that leans and forks into two or three branches, each ending in a wide, flat blossom crown
 * with petals hanging under its rim.
 */
export function cherryTree(g: Grid, x: number, y: number, z: number, h: number, seed: number): void {
  const forks = 2 + (hash2(x, z, seed) < 0.5 ? 1 : 0);
  for (let i = 0; i < h - 2; i++) twin(g, x, y + i, z, Block.CherryLog);
  const by = y + h - 2;
  for (let f = 0; f < forks; f++) {
    const a = (f / forks) * Math.PI * 2 + hash2(x + f, z, seed + 1) * 1.6;
    const len = 2 + Math.floor(hash2(x, z + f, seed + 2) * 2);
    let bx = x, bz = z, yy = by;
    for (let k = 1; k <= len; k++) {
      bx = Math.round(x + Math.cos(a) * k);
      bz = Math.round(z + Math.sin(a) * k);
      yy = by + Math.ceil(k * 0.8);
      twin(g, bx, yy, bz, Block.CherryLog);
      twin(g, bx, yy - 1, bz, Block.CherryLog);
    }
    const r = 3 + (hash2(bx, bz, seed + 3) < 0.5 ? 1 : 0);
    for (let dx = -r - 1; dx <= r + 1; dx++) {
      for (let dz = -r - 1; dz <= r + 1; dz++) {
        for (let dy = -1; dy <= 2; dy++) {
          const d = Math.hypot(dx / (r + 0.5), dz / (r + 0.5)) + Math.abs(dy - 0.5) * 0.32 + (h3(bx + dx, yy + dy, bz + dz, seed + 4) - 0.5) * 0.3;
          if (d < 1 && !(dy === 2 && d > 0.6)) decorate(g, bx + dx, yy + 1 + dy, bz + dz, Block.CherryLeaves);
        }
        // Petals hanging under the rim.
        const rd = Math.hypot(dx, dz);
        if (rd > r - 0.8 && rd < r + 0.6 && hash2(bx + dx, bz + dz, seed + 5) < 0.4) {
          const len2 = 1 + Math.floor(hash2(bz + dz, bx + dx, seed + 6) * 2);
          for (let k = 0; k < len2; k++) decorate(g, bx + dx, yy - k, bz + dz, Block.CherryLeaves);
        }
      }
    }
  }
}

/** A spruce: a stepped cone of needles, dusted with snow when `snowy`. */
export function spruce(g: Grid, x: number, y: number, z: number, h: number, snowy: boolean, seed: number): void {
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
 * the branches on the +x and +z sides.
 */
export function giantTree(g: Grid, x: number, y: number, z: number, h: number, r: number, seed: number, inward = false): void {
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

/** A low bush of leaves on the ground: two or three blocks across, one or two high. */
export function bush(g: Grid, x: number, y: number, z: number, leaf: number, seed: number): void {
  for (let dx = -1; dx <= 1; dx++) {
    for (let dz = -1; dz <= 1; dz++) {
      const v = hash2(x + dx, z + dz, seed);
      if (Math.abs(dx) + Math.abs(dz) === 2 && v < 0.6) continue;
      if (Math.abs(dx) + Math.abs(dz) === 1 && v < 0.25) continue;
      decorate(g, x + dx, y, z + dz, leaf);
    }
  }
  if (hash2(x, z, seed + 1) < 0.6) decorate(g, x, y + 1, z, leaf);
}

/** A rough outcrop of rock: `hs` gives each column's height on a small footprint from (x, z). */
export function outcrop(g: Grid, x: number, z: number, y0: number, hs: number[][], body: number, top = body): void {
  for (let i = 0; i < hs.length; i++) {
    for (let j = 0; j < hs[i]!.length; j++) {
      const hh = hs[i]![j]!;
      for (let k = 0; k < hh; k++) twin(g, x + j, y0 + k, z + i, k === hh - 1 ? top : body);
    }
  }
}

/** A floating island: grass on top, a ragged rocky underside, plants on the grass. */
export function floatIsland(g: Grid, cx: number, top: number, cz: number, r: number, depth: number, seed: number): void {
  for (let x = Math.floor(cx - r - 2); x <= Math.ceil(cx + r + 2); x++) {
    for (let z = Math.floor(cz - r - 2); z <= Math.ceil(cz + r + 2); z++) {
      const d = Math.hypot(x + 0.5 - cx, z + 0.5 - cz) / r + (vnoise(x, z, 3, seed) - 0.5) * 0.3;
      if (d > 1) continue;
      const bottom = Math.floor(top - 1 - depth * Math.pow(1 - d, 0.7) * (0.6 + 0.8 * vnoise(x, z, 2.5, seed + 1)));
      for (let y = bottom; y <= top; y++) twin(g, x, y, z, y === top ? Block.Grass : y > top - 3 ? Block.Dirt : Block.Stone);
      const p = hash2(x, z, seed + 3);
      const plant = p < 0.22 ? Block.TallGrass : p < 0.27 ? Block.Fern : p < 0.3 ? Block.FlowerRed : p < 0.33 ? Block.FlowerYellow : 0;
      if (plant) decorate(g, x, top + 1, z, plant);
    }
  }
}

/** Vines hanging down the outside of every edge at height y, over the whole map. */
export function rimVines(g: Grid, y: number, seed: number, rate: number, maxLen: number): void {
  const C = g.S / 2;
  for (let z = 0; z < C; z++) {
    for (let x = 0; x < g.S; x++) {
      if (!solidAt(g, x, y, z)) continue;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const nx = x + dx, nz = z + dz;
        if (g.get(nx, y, nz) !== Block.Air || g.get(nx, y + 1, nz) !== Block.Air) continue;
        if (hash2(x * 4 + dx + 2, z * 4 + dz + 2, seed) > rate) continue;
        const len = 1 + Math.floor(hash2(z * 4 + dz, x * 4 + dx, seed + 1) * maxLen);
        for (let k = 0; k < len; k++) decorate(g, nx, y - k, nz, Block.Vines);
      }
    }
  }
}

/** Plants on open grass anywhere in one half (and so the other): `choose` gets a 0..1 value and the cell. */
export function scatter(g: Grid, seed: number, choose: (v: number, x: number, y: number, z: number) => number, onto: number[] = [Block.Grass]): void {
  const C = g.S / 2;
  for (let z = 0; z < C; z++) {
    for (let x = 0; x < g.S; x++) {
      const top = topOf(g, x, z);
      if (top < 0 || !onto.includes(g.get(x, top, z)) || g.get(x, top + 1, z) !== Block.Air) continue;
      const b = choose(hash2(x, z, seed), x, top, z);
      if (b) twin(g, x, top + 1, z, b);
    }
  }
}

/** A mountain rising from `base`: `mat` picks each block from its depth under the surface. */
export function mountain(g: Grid, cx: number, cz: number, R: number, peak: number, base: number, seed: number, maxY: number,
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
      const top = Math.min(maxY - 2, Math.floor(base + (peak - base) * shape));
      for (let y = base; y <= top; y++) twin(g, x, y, z, mat(x, y, z, top - y, top));
    }
  }
}

/** The scenery world for an arena S wide, written in arena coordinates; nothing lands inside the arena's own world. */
export function scenery(S: number, margin: number, height: number, four = false): { g: Grid; done: () => Backdrop } {
  const world = new World(S + 2 * margin, height, S + 2 * margin);
  const g: Grid = {
    S, four,
    get: (x, y, z) => world.get(x + margin, y, z + margin),
    set: (x, y, z, b) => {
      if (x >= -1 && x <= S && z >= -1 && z <= S) return;
      world.set(x + margin, y, z + margin, b);
    },
  };
  return { g, done: () => ({ world, at: [-margin, 0, -margin] }) };
}
