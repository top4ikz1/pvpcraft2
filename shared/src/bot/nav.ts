/**
 * Finding the way on maps with levels, buildings, bridges and caves (2026-12-09, for the bigger maps): an A* search
 * over the cells a player can stand in, using only the moves a player makes without blocks or wind charges: a step to
 * a side (or a diagonal with room on both sides), up one block (a jump, with head room), or down up to three blocks
 * (no fall damage; `drop` allows more, for a bot thrown up somewhere with no way to walk down). Lava is never stepped into. The bot walks towards a cell a few steps along the path.
 */
import { Block, isSolidBlock, type World } from '../world/world.ts';

export type Cell = [number, number, number];

const free = (w: World, x: number, y: number, z: number) => {
  const b = w.get(x, y, z);
  return !isSolidBlock(b) && b !== Block.Lava;
};

/** A player can stand with their feet in this cell: ground under it, room for the body, no lava. */
export function standable(w: World, x: number, y: number, z: number): boolean {
  const below = w.get(x, y - 1, z);
  return isSolidBlock(below) && below !== Block.Magma && free(w, x, y, z) && free(w, x, y + 1, z);
}

/** The cell a player (feet at y) is standing in or will land in: straight down up to `depth` blocks. */
export function groundCell(w: World, px: number, py: number, pz: number, depth = 8): Cell | null {
  const x = Math.floor(px), z = Math.floor(pz);
  const y0 = Math.floor(py + 0.01);
  if (standable(w, x, y0, z)) return [x, y0, z];
  // On the very edge of a block, its middle over the drop: it stands on a neighbour the body overlaps, not on the
  // ground far below (a bot on the edge of a palm leaf planned its way from down there and never moved again).
  const fx = px - x, fz = pz - z;
  const sx = fx > 0.7 ? 1 : fx < 0.3 ? -1 : 0, sz = fz > 0.7 ? 1 : fz < 0.3 ? -1 : 0;
  for (const [dx, dz] of [[sx, 0], [0, sz], [sx, sz]] as const) if ((dx || dz) && standable(w, x + dx, y0, z + dz)) return [x + dx, y0, z + dz];
  for (let y = y0 - 1; y >= y0 - depth; y--) if (standable(w, x, y, z)) return [x, y, z];
  return null;
}

/** Where a step from (x, y, z) in direction (dx, dz) lands, or null. `drop` is how far down it may fall. */
function step(w: World, x: number, y: number, z: number, dx: number, dz: number, drop: number): number | null {
  const nx = x + dx, nz = z + dz;
  // Up one (a jump): needs head room over where it stands now.
  if (standable(w, nx, y + 1, nz) && free(w, x, y + 2, z)) return y + 1;
  if (standable(w, nx, y, nz)) return y;
  // Down: over the edge (the body passes through y and y + 1 there), to the first place to stand.
  if (!free(w, nx, y, nz) || !free(w, nx, y + 1, nz)) return null;
  for (let k = 1; k <= drop; k++) {
    if (!free(w, nx, y - k + 1, nz)) return null;
    if (standable(w, nx, y - k, nz)) return y - k;
  }
  return null;
}

class Heap {
  private k: number[] = [];
  private v: number[] = [];
  get size(): number { return this.k.length; }
  push(key: number, val: number): void {
    const k = this.k, v = this.v;
    k.push(key); v.push(val);
    let i = k.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (k[p]! <= k[i]!) break;
      [k[p], k[i]] = [k[i]!, k[p]!];
      [v[p], v[i]] = [v[i]!, v[p]!];
      i = p;
    }
  }
  pop(): number {
    const k = this.k, v = this.v;
    const top = v[0]!;
    const lk = k.pop()!, lv = v.pop()!;
    if (k.length) {
      k[0] = lk; v[0] = lv;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1, r = l + 1;
        let m = i;
        if (l < k.length && k[l]! < k[m]!) m = l;
        if (r < k.length && k[r]! < k[m]!) m = r;
        if (m === i) break;
        [k[m], k[i]] = [k[i]!, k[m]!];
        [v[m], v[i]] = [v[i]!, v[m]!];
        i = m;
      }
    }
    return top;
  }
}

const DIRS: [number, number, number][] = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]];

/**
 * The cells from `a` to `b` (both included), or null when there is no way within `budget` searched cells. A path
 * that ends next to b at a height a player can hit from counts. `drop` is how many blocks down one step may go: three
 * cost no health; more is for getting down from a place with no way to walk down.
 */
export function findPath(w: World, a: Cell, b: Cell, budget = 9000, drop = 3): Cell[] | null {
  const key = (x: number, y: number, z: number) => w.idx(x, y, z);
  const start = key(...a), goal = key(...b);
  const g = new Map<number, number>([[start, 0]]);
  const from = new Map<number, number>();
  const open = new Heap();
  const h = (x: number, y: number, z: number) => Math.hypot(x - b[0], z - b[2]) + Math.abs(y - b[1]) * 0.5;
  open.push(h(...a), start);
  let seen = 0;
  while (open.size && seen++ < budget) {
    const cur = open.pop();
    const [x, y, z] = w.coords(cur);
    if (cur === goal || (Math.abs(x - b[0]) + Math.abs(z - b[2]) <= 1 && Math.abs(y - b[1]) <= 1)) {
      const out: Cell[] = [[x, y, z]];
      let c = cur;
      while (from.has(c)) {
        c = from.get(c)!;
        out.push(w.coords(c));
      }
      return out.reverse();
    }
    const gc = g.get(cur)!;
    for (const [dx, dz, cost] of DIRS) {
      let ny: number | null;
      if (dx !== 0 && dz !== 0) {
        // A diagonal only on the level, with room on both sides (no cutting corners).
        if (!standable(w, x + dx, y, z + dz) || !free(w, x + dx, y, z) || !free(w, x + dx, y + 1, z) || !free(w, x, y, z + dz) || !free(w, x, y + 1, z + dz)) continue;
        ny = y;
      } else ny = step(w, x, y, z, dx, dz, drop);
      if (ny === null) continue;
      const nk = key(x + dx, ny, z + dz);
      const ng = gc + cost + (ny > y ? 0.6 : ny < y - 3 ? (y - ny) * 2 : ny < y ? 0.2 : 0) + (w.get(x + dx, ny, z + dz) === Block.Water ? 1.5 : 0);
      if (ng >= (g.get(nk) ?? Infinity)) continue;
      g.set(nk, ng);
      from.set(nk, cur);
      open.push(ng + h(x + dx, ny, z + dz), nk);
    }
  }
  return null;
}

/**
 * Can a player walk straight from a to b (feet cells), stepping up one or down up to three, never into lava or a wall?
 * A path can be only a little longer than the straight line and still go round a wall (a pyramid between two
 * players); this tells the two apart.
 */
export function lineClear(w: World, a: Cell, b: Cell): boolean {
  const dx = b[0] - a[0], dz = b[2] - a[2];
  const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) * 2));
  let [cx, y, cz] = a;
  for (let i = 1; i <= n; i++) {
    const x = Math.floor(a[0] + 0.5 + (dx * i) / n), z = Math.floor(a[2] + 0.5 + (dz * i) / n);
    if (x === cx && z === cz) continue;
    let ny: number | null = null;
    if (standable(w, x, y, z)) ny = y;
    else if (standable(w, x, y + 1, z) && free(w, cx, y + 2, cz)) ny = y + 1;
    else if (free(w, x, y, z) && free(w, x, y + 1, z)) {
      for (let k = 1; k <= 3 && ny === null; k++) {
        if (!free(w, x, y - k + 1, z)) break;
        if (standable(w, x, y - k, z)) ny = y - k;
      }
    }
    if (ny === null) return false;
    [cx, y, cz] = [x, ny, z];
  }
  return Math.abs(y - b[1]) <= 1;
}

/** Path length in blocks (diagonals count 1.414). */
export function pathLength(p: Cell[]): number {
  let s = 0;
  for (let i = 1; i < p.length; i++) s += Math.hypot(p[i]![0] - p[i - 1]![0], p[i]![2] - p[i - 1]![2]) + Math.abs(p[i]![1] - p[i - 1]![1]) * 0.5;
  return s;
}
