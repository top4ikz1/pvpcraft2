/**
 * The islands of a BedWars arena and the gaps between them, for the bots: which cells belong to which island, and for each
 * two islands near each other the two cells where a bridge is shortest. Worked out once a match from the arena as built;
 * whether somebody has already bridged a gap is looked up as they go.
 */
import type { World } from '../world/world.ts';
import { findPath, standable, type Cell } from './nav.ts';

export interface Link { a: Cell; b: Cell; from: number; to: number; gap: number }
export interface Isles {
  /** The island of a cell (by x and z), or -1. */
  at(x: number, z: number): number;
  /** The cell of an island nearest to a place, up to `r` blocks away. */
  near(x: number, z: number, r: number): { c: Cell; i: number; d: number } | null;
  /** One cell of each island, near its middle. */
  mid: Cell[];
  links: Link[];
  /** The islands of a way from one to another, cheapest first in walking and building; null: too far apart. */
  way(w: World, from: number, to: number, tick: number): Link[] | null;
}
const KNOWN = new WeakMap<World, Isles>();
const LONGEST = 27;

export function islesOf(w: World, y: number): Isles {
  const had = KNOWN.get(w);
  if (had) return had;
  const id = new Int16Array(w.sx * w.sz).fill(-1), cells: Cell[][] = [];
  const ground = (x: number, z: number) => { for (const h of [y, y + 1, y - 1]) if (standable(w, x, h, z)) return h; return -1; };
  for (let x = 1; x < w.sx - 1; x++) for (let z = 1; z < w.sz - 1; z++) {
    if (id[x * w.sz + z] !== -1 || ground(x, z) < 0) continue;
    const list: Cell[] = [], todo: Cell[] = [[x, ground(x, z), z]], me = cells.length;
    id[x * w.sz + z] = me;
    while (todo.length) {
      const c = todo.pop()!;
      list.push(c);
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const nx = c[0] + dx, nz = c[2] + dz, h = ground(nx, nz);
        if (h < 0 || Math.abs(h - c[1]) > 1 || id[nx * w.sz + nz] !== -1) continue;
        id[nx * w.sz + nz] = me;
        todo.push([nx, h, nz]);
      }
    }
    // A lamp post or the back of a duck is no island.
    if (list.length < 10) {
      for (const c of list) id[c[0] * w.sz + c[2]] = -2;
      continue;
    }
    cells.push(list);
  }
  const at = (x: number, z: number) => { const i = id[Math.floor(x) * w.sz + Math.floor(z)] ?? -1; return i < 0 ? -1 : i; };
  // Only cells at the edge of an island can start a bridge.
  const rim = cells.map((l) => l.filter(([x, , z]) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => id[(x + a!) * w.sz + z + b!] === -1)));
  const mid = cells.map((l) => { const mx = l.reduce((n, c) => n + c[0], 0) / l.length, mz = l.reduce((n, c) => n + c[2], 0) / l.length; return l.reduce((p, c) => (Math.hypot(c[0] - mx, c[2] - mz) < Math.hypot(p[0] - mx, p[2] - mz) ? c : p)); });
  const links: Link[] = [];
  for (let i = 0; i < cells.length; i++) for (let j = i + 1; j < cells.length; j++) {
    let best: [Cell, Cell] | null = null, low = LONGEST;
    for (const a of rim[i]!) for (const b of rim[j]!) {
      const dx = Math.abs(a[0] - b[0]), dz = Math.abs(a[2] - b[2]), v = Math.hypot(dx, dz) + Math.min(dx, dz) * 0.12 + Math.abs(a[1] - b[1]) * 3;
      if (v < low) { low = v; best = [a, b]; }
    }
    if (!best) continue;
    const gap = Math.hypot(best[0][0] - best[1][0], best[0][2] - best[1][2]);
    links.push({ a: best[0], b: best[1], from: i, to: j, gap }, { a: best[1], b: best[0], from: j, to: i, gap });
  }
  const built = new Map<string, { until: number; yes: boolean }>();
  /** Can this gap be walked over by now? */
  const open = (l: Link, tick: number) => {
    const key = `${Math.min(l.from, l.to)} ${Math.max(l.from, l.to)}`, k = built.get(key);
    if (k && tick < k.until) return k.yes;
    // Nobody has built at either end: no need to look for a way.
    const begun = (c: Cell) => { for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) if (w.isPlaced(c[0] + a, c[1] - 1, c[2] + b)) return true; return false; };
    const yes = begun(l.a) && begun(l.b) && !!findPath(w, l.a, l.b, 400);
    built.set(key, { yes, until: tick + 50 + ((l.from * 7 + l.to * 13) % 50) });
    return yes;
  };
  const high = new Int16Array(w.sx * w.sz);
  for (const l of cells) for (const c of l) high[c[0] * w.sz + c[2]] = c[1];
  const out: Isles = {
    at, mid, links,
    near(x, z, r) {
      let best: { c: Cell; i: number; d: number } | null = null;
      const R = Math.ceil(r), X = Math.floor(x), Z = Math.floor(z);
      for (let k = 0; k <= R && (!best || k - 1 <= best.d); k++) for (let a = -k; a <= k; a++) for (let b = -k; b <= k; b++) {
        if (Math.max(Math.abs(a), Math.abs(b)) !== k) continue;
        const cx = X + a, cz = Z + b;
        if (cx < 0 || cz < 0 || cx >= w.sx || cz >= w.sz || id[cx * w.sz + cz]! < 0) continue;
        const d = Math.hypot(cx + 0.5 - x, cz + 0.5 - z);
        if (d <= r && (!best || d < best.d)) best = { c: [cx, high[cx * w.sz + cz]!, cz], i: id[cx * w.sz + cz]!, d };
      }
      return best;
    },
    way(_w, from, to, tick) {
      const far = mid.map(() => Infinity), by: (Link | null)[] = mid.map(() => null), todo = new Set(mid.map((_, i) => i));
      far[from] = 0;
      while (todo.size) {
        const n = [...todo].reduce((p, c) => (far[c]! < far[p]! ? c : p));
        todo.delete(n);
        if (n === to || far[n] === Infinity) break;
        for (const l of links) {
          if (l.from !== n) continue;
          const walk = Math.hypot(mid[l.from]![0] - mid[l.to]![0], mid[l.from]![2] - mid[l.to]![2]), v = far[n]! + walk + (open(l, tick) ? 0 : l.gap * 1.5);
          if (v < far[l.to]!) { far[l.to] = v; by[l.to] = l; }
        }
      }
      if (from !== to && !by[to]) return null;
      const way: Link[] = [];
      for (let n = to; n !== from; n = by[n]!.from) way.unshift(by[n]!);
      return way;
    },
  };
  KNOWN.set(w, out);
  return out;
}
