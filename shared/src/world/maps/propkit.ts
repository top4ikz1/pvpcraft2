/**
 * Big props for the 2026-12-22 arenas (owner: replace the neon and lava maps "with something cooler"): thick curved
 * lines (bones, masts, handles), discs, gears and chess pieces. Every block goes through twin(), as in mapkit.ts.
 */
import { Block } from '../world.ts';
import { decorate, twin, type Grid } from '../mapkit.ts';

export type P3 = readonly [number, number, number];

/** A tube along the points (straight pieces, or a smooth curve through them), `r` thick at part t (0..1) of its length. */
export function sweep(g: Grid, pts: readonly P3[], r: (t: number) => number, b: number, curve = true): void {
  const at = (i: number) => pts[Math.max(0, Math.min(pts.length - 1, i))]!;
  const n = pts.length - 1;
  for (let i = 0; i < n; i++) {
    const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
    const len = Math.hypot(p2[0] - p1[0], p2[1] - p1[1], p2[2] - p1[2]);
    const steps = Math.max(1, Math.ceil(len * 2.5));
    for (let k = 0; k <= steps; k++) {
      const t = k / steps, t2 = t * t, t3 = t2 * t;
      const f = (a: number) => (curve
        ? 0.5 * (2 * p1[a]! + (p2[a]! - p0[a]!) * t + (2 * p0[a]! - 5 * p1[a]! + 4 * p2[a]! - p3[a]!) * t2 + (3 * p1[a]! - p0[a]! - 3 * p2[a]! + p3[a]!) * t3)
        : p1[a]! + (p2[a]! - p1[a]!) * t);
      ball(g, f(0), f(1), f(2), r((i + t) / n), b);
    }
  }
}

/** A ball of radius r round a point; always at least the block the point is in. */
export function ball(g: Grid, x: number, y: number, z: number, r: number, b: number): void {
  twin(g, Math.floor(x), Math.floor(y), Math.floor(z), b);
  for (let bx = Math.floor(x - r); bx <= x + r; bx++) {
    for (let by = Math.floor(y - r); by <= y + r; by++) {
      for (let bz = Math.floor(z - r); bz <= z + r; bz++) {
        if (Math.hypot(bx + 0.5 - x, by + 0.5 - y, bz + 0.5 - z) < r) twin(g, bx, by, bz, b);
      }
    }
  }
}

/** Calls `f` for every cell of a flat disc round (cx, cz), with its distance from the middle. */
export function disc(cx: number, cz: number, r: number, f: (x: number, z: number, d: number) => void): void {
  for (let x = Math.floor(cx - r); x <= cx + r; x++) {
    for (let z = Math.floor(cz - r); z <= cz + r; z++) {
      const d = Math.hypot(x + 0.5 - cx, z + 0.5 - cz);
      if (d < r) f(x, z, d);
    }
  }
}

/** A gear: a toothed ring with four spokes and a hub, lying flat ('y') or standing across x or z. `thick` blocks deep. */
export function gear(g: Grid, cx: number, cy: number, cz: number, r: number, axis: 'x' | 'y' | 'z', thick: number, teeth: number, body: number, trim: number, hollow = true): void {
  const R = Math.ceil(r + 2);
  for (let u = -R; u < R; u++) {
    for (let v = -R; v < R; v++) {
      const d = Math.hypot(u + 0.5, v + 0.5), a = Math.atan2(v + 0.5, u + 0.5);
      const tooth = Math.floor(((a + Math.PI) / (Math.PI * 2)) * teeth * 2) % 2 === 0;
      if (d >= (tooth ? r + 2 : r)) continue;
      const spoke = Math.abs(u + 0.5) < Math.max(1, r * 0.13) || Math.abs(v + 0.5) < Math.max(1, r * 0.13);
      if (hollow && d < r * 0.72 && d > r * 0.26 && !spoke) continue;
      const b = d < r * 0.26 || (d > r * 0.86 && d < r) ? trim : body;
      for (let k = 0; k < thick; k++) {
        if (axis === 'y') twin(g, cx + u, cy - k, cz + v, b);
        else if (axis === 'x') twin(g, cx + k, cy + v, cz + u, b);
        else twin(g, cx + u, cy + v, cz + k, b);
      }
    }
  }
}

export type Piece = 'pawn' | 'rook' | 'knight' | 'bishop' | 'queen' | 'king';
/** Each piece turned on a lathe: its radius at each block of height. */
const TURNED: Record<Exclude<Piece, 'knight'>, number[]> = {
  pawn: [2.7, 2.3, 1.5, 1.2, 1.9, 2.3, 1.9],
  rook: [2.8, 2.4, 1.9, 1.9, 1.9, 2.0, 2.7, 2.7],
  bishop: [2.7, 2.3, 1.5, 1.2, 1.2, 1.9, 1.5, 2.1, 2.1, 1.4],
  queen: [2.8, 2.5, 1.9, 1.5, 1.2, 1.2, 1.3, 1.9, 2.4, 2.8],
  king: [2.8, 2.5, 1.9, 1.5, 1.4, 1.4, 1.5, 2.0, 2.5, 2.7, 2.2],
};

/** A chess piece standing on y round (cx, cz), `k` times as big (1: up to 14 high on a 6 x 6 square); `trim` is its crown. */
export function chessPiece(g: Grid, kind: Piece, cx: number, y: number, cz: number, b: number, trim: number, k = 1, face: 1 | -1 = 1): void {
  const level = (h: number, r: number, block: number, only?: (a: number, d: number) => boolean) => {
    for (let j = Math.round((h - 1) * k); j < Math.round(h * k); j++) {
      disc(cx, cz, r * k, (x, z, d) => { if (!only || only(Math.atan2(z + 0.5 - cz, x + 0.5 - cx), d)) twin(g, x, y + 1 + j, z, block); });
    }
  };
  if (kind === 'knight') {
    // A foot, then the horse in profile, three blocks thick: chest, arched neck with a mane, head and muzzle, ears.
    level(1, 2.8, b);
    level(2, 2.5, trim);
    const rows: [number, number, number][] = [[3, -2, 2], [4, -2, 2], [5, -2, 1], [6, -2, 2], [7, -2, 3.5], [8, -2, 4], [9, -1.5, 3.5], [10, -1, 1.5]];
    for (const [h, u0, u1] of rows) {
      for (let j = Math.round((h - 1) * k); j < Math.round(h * k); j++) for (let u = Math.round(u0 * k); u < Math.round(u1 * k); u++) {
        const half = (h === 10 ? 1.5 : u > k * 1.6 ? 1 : 1.5) * k;
        for (let v = Math.round(-half); v < Math.round(half); v++) {
          if (h === 10 && Math.abs(v + 0.5) < k * 0.6) continue; // between the ears
          twin(g, Math.floor(cx + v), y + 1 + j, Math.floor(cz) + (face === 1 ? u : -u - 1), b);
        }
      }
    }
    // The mane down the back of the neck, and an eye on each side.
    for (let j = Math.round(3 * k); j < Math.round(9 * k); j++) twin(g, Math.floor(cx), y + 1 + j, Math.floor(cz) + (face === 1 ? Math.round(-2 * k) - 1 : Math.round(2 * k)), trim);
    for (const v of [Math.round(-1.5 * k), Math.round(1.5 * k) - 1]) twin(g, Math.floor(cx + v), y + 1 + Math.round(8 * k) - 1, Math.floor(cz) + (face === 1 ? 0 : -1), trim);
    return;
  }
  TURNED[kind].forEach((r, i, all) => {
    const top = i === all.length - 1;
    if (kind === 'rook' && top) return level(i + 1, r, b, (a, d) => d > r * k - 1.3 * k && Math.floor(((a + Math.PI) / Math.PI) * 4) % 2 === 0);
    if (kind === 'queen' && top) return level(i + 1, r, trim, (a, d) => d > r * k - 1.2 * k && Math.floor(((a + Math.PI) / Math.PI) * 5) % 2 === 0);
    level(i + 1, r, i === 1 ? trim : b);
  });
  const h = TURNED[kind].length;
  if (kind === 'bishop') level(h + 1, 0.9, trim);
  if (kind === 'queen') level(h + 1, 0.9, trim);
  if (kind === 'king') {
    level(h + 1, 0.9, trim);
    level(h + 2, 1.2, trim, (a) => k > 1 || Math.abs(Math.sin(a)) < 0.9);
    level(h + 3, 0.9, trim);
  }
}

/** A round-topped mushroom: a pale stem `h` high and a red cap with white spots, `r` wide. */
export function bigMushroom(g: Grid, cx: number, y: number, cz: number, h: number, r: number, seed: number): void {
  disc(cx, cz, 1.2, (x, z) => { for (let i = 0; i < h; i++) twin(g, x, y + i, z, Block.WoolWhite); });
  for (let j = 0; j <= Math.ceil(r * 0.7); j++) {
    const rr = r * Math.sqrt(Math.max(0, 1 - (j / (r * 0.78)) ** 2));
    disc(cx, cz, rr, (x, z, d) => {
      if (j === 0 && d < rr - 1.2) return decorate(g, x, y + h, z, Block.WoolWhite);
      const spot = Math.sin(x * 1.7 + seed) * Math.cos(z * 1.9 + j * 1.3 + seed) > 0.62;
      decorate(g, x, y + h + j, z, spot ? Block.WoolWhite : Block.WoolRed);
    });
  }
}
