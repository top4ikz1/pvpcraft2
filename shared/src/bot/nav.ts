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

/**
 * The way to one place from everywhere at once: how far each cell is from it, walking (tenths of a block). Worked out once
 * for each flag and shared by all bots of a match, it costs less than a few single searches and never runs out of budget
 * on a long arena. `lane` (-1, 0, 1) makes one side of the arena, or its middle, a little shorter, so not everybody comes
 * the same way.
 */
export interface Field { d: Uint16Array; w: World }
const FAR = 65535;
export function fieldTo(w: World, to: Cell, lane: -1 | 0 | 1 = 0): Field {
  const d = new Uint16Array(w.data.length).fill(FAR), mid = w.sx / 2;
  const extra = (x: number, z: number) => {
    // Seen from the target's own side: left and right are the same for both teams.
    const side = ((x + 0.5 - mid) / mid) * (to[2] < w.sz / 2 ? 1 : -1);
    return 1 + 0.55 * Math.min(1, Math.abs(side - lane * 0.4));
  };
  // Buckets by distance: every step costs 10 to 35, so a ring of 64 is enough.
  const ring: number[][] = Array.from({ length: 64 }, () => []);
  let left = 1, at = 0;
  const start = w.idx(...to);
  d[start] = 0;
  ring[0]!.push(start);
  while (left > 0 && at < 60000) {
    const list = ring[at % 64]!;
    while (list.length) {
      const c = list.pop()!;
      left--;
      if (d[c] !== at) continue;
      const [x, y, z] = w.coords(c), k = extra(x, z);
      for (const [dx, dz, cost] of DIRS) {
        // Which cells beside this one can a player step here from? Down to three above, one below, or level.
        for (let dy = -1; dy <= 3; dy++) {
          if (dy && dx && dz) continue;
          const px = x + dx, py = y + dy, pz = z + dz;
          if (!w.inside(px, py, pz) || !standable(w, px, py, pz)) continue;
          if (dx && dz ? !free(w, px, y, z) || !free(w, px, y + 1, z) || !free(w, x, y, pz) || !free(w, x, y + 1, pz) : step(w, px, py, pz, -dx, -dz, 3) !== y) continue;
          const n = at + Math.round((cost + (dy < 0 ? 0.6 : dy > 0 ? 0.2 : 0) + (w.get(x, y, z) === Block.Water ? 0.9 : 0)) * 10 * k), i = w.idx(px, py, pz);
          if (n >= d[i]!) continue;
          d[i] = n;
          ring[n % 64]!.push(i);
          left++;
        }
      }
    }
    at++;
  }
  return { d, w };
}
/** Is there a way from this cell? */
export const onField = (f: Field, c: Cell): boolean => f.w.inside(...c) && f.d[f.w.idx(...c)]! < FAR;
/** Out of deep water: the nearest cell round here from which the way goes on, or null. */
export function ashore(f: Field, x: number, y: number, z: number, r = 9): Cell | null {
  let best: Cell | null = null, low = Infinity;
  // Nothing over the head or in the way: not up through a bridge.
  const clear = (a: number, b: number, c: number) => {
    const n = Math.max(1, Math.ceil(Math.hypot(a + 0.5 - x, c + 0.5 - z) * 2));
    for (let k = 0; k <= n; k++) for (const h of [0, 1]) if (isSolidBlock(f.w.get(Math.floor(x + ((a + 0.5 - x) * k) / n), b + h, Math.floor(z + ((c + 0.5 - z) * k) / n)))) return false;
    return true;
  };
  for (let a = Math.floor(x) - r; a <= x + r; a++) for (let c = Math.floor(z) - r; c <= z + r; c++) for (let b = Math.floor(y); b <= y + 3; b++) {
    if (!onField(f, [a, b, c]) || f.w.get(a, b, c) === Block.Water) continue;
    const v = Math.hypot(a + 0.5 - x, c + 0.5 - z) * 14 + f.d[f.w.idx(a, b, c)]!;
    if (v < low && clear(a, b, c)) { low = v; best = [a, b, c]; }
  }
  return best;
}
/** The next cells on the way, from `a`: always to the neighbour that is nearest to the target. */
export function followField(f: Field, a: Cell, steps: number): Cell[] | null {
  const { d, w } = f, at = (x: number, y: number, z: number) => (w.inside(x, y, z) ? d[w.idx(x, y, z)]! : FAR);
  if (at(...a) === FAR) return null;
  const out: Cell[] = [a];
  let [x, y, z] = a;
  for (let k = 0; k < steps; k++) {
    let best: Cell | null = null, low = at(x, y, z);
    for (const [dx, dz] of DIRS) {
      let ny: number | null;
      if (dx && dz) {
        if (!standable(w, x + dx, y, z + dz) || !free(w, x + dx, y, z) || !free(w, x + dx, y + 1, z) || !free(w, x, y, z + dz) || !free(w, x, y + 1, z + dz)) continue;
        ny = y;
      } else ny = step(w, x, y, z, dx, dz, 3);
      if (ny === null) continue;
      const v = at(x + dx, ny, z + dz);
      if (v < low) { low = v; best = [x + dx, ny, z + dz]; }
    }
    if (!best) break;
    out.push(best);
    [x, y, z] = best;
  }
  return out;
}

/** Path length in blocks (diagonals count 1.414). */
export function pathLength(p: Cell[]): number {
  let s = 0;
  for (let i = 1; i < p.length; i++) s += Math.hypot(p[i]![0] - p[i - 1]![0], p[i]![2] - p[i - 1]![2]) + Math.abs(p[i]![1] - p[i - 1]![1]) * 0.5;
  return s;
}
