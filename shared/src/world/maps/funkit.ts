/**
 * Shapes for the 2026-12-23 arenas (owner: "make some that are like open and yk detailed fun and make others ... special
 * like the cake the chess the dinasaur ribs"): balls, rings, pictures standing up or laid into the floor, and letters.
 * Every block goes through twin() (mapkit.ts), so each shape drawn in one half stands in the other half too.
 */
import { twin, type Grid } from '../mapkit.ts';

type Pick = (x: number, y: number, z: number) => number;

/** A ball round a point: `b` picks each block from its place relative to the middle (0 leaves the cell alone). */
export function orb(g: Grid, cx: number, cy: number, cz: number, r: number, b: Pick, from = -Infinity): void {
  for (let x = Math.floor(cx - r); x <= cx + r; x++) for (let y = Math.max(from, Math.floor(cy - r)); y <= cy + r; y++) for (let z = Math.floor(cz - r); z <= cz + r; z++) {
    const dx = x + 0.5 - cx, dy = y + 0.5 - cy, dz = z + 0.5 - cz;
    if (Math.hypot(dx, dy, dz) >= r) continue;
    const v = b(dx, dy, dz);
    if (v) twin(g, x, y, z, v);
  }
}

/** Coloured wedges round a ball (a beach ball): `n` stripes from pole to pole, tilted a little. */
export const wedges = (colors: readonly number[], n = colors.length, cap = 0): Pick => (x, y, z) => {
  if (cap && Math.abs(y + x * 0.25) > cap) return colors[0]!;
  const a = (Math.atan2(z, x - y * 0.25) + Math.PI) / (Math.PI * 2);
  return colors[Math.floor(a * n) % colors.length]!;
};

/** A ring (a doughnut) of radius R, `r` thick: lying flat ('y') or standing across x or z. `from` cuts off what is lower. */
export function hoop(g: Grid, cx: number, cy: number, cz: number, R: number, r: number, axis: 'x' | 'y' | 'z', b: (a: number, up: number) => number, from = -Infinity): void {
  const O = R + r;
  for (let x = Math.floor(cx - O); x <= cx + O; x++) for (let y = Math.max(from, Math.floor(cy - O)); y <= cy + O; y++) for (let z = Math.floor(cz - O); z <= cz + O; z++) {
    const p = [x + 0.5 - cx, y + 0.5 - cy, z + 0.5 - cz] as const;
    const [u, v, w] = axis === 'y' ? [p[0], p[2], p[1]] : axis === 'x' ? [p[2], p[1], p[0]] : [p[0], p[1], p[2]];
    const d = Math.hypot(u, v) - R;
    if (Math.hypot(d, w) >= r) continue;
    const k = b(Math.atan2(v, u), axis === 'y' ? w : d);
    if (k) twin(g, x, y, z, k);
  }
}

/** A round pillar, `r(k)` thick at height k. */
export function post(g: Grid, cx: number, y: number, cz: number, h: number, r: (k: number) => number, b: (k: number, a: number, d: number) => number): void {
  for (let k = 0; k < h; k++) {
    const R = r(k);
    for (let x = Math.floor(cx - R); x <= cx + R; x++) for (let z = Math.floor(cz - R); z <= cz + R; z++) {
      const d = Math.hypot(x + 0.5 - cx, z + 0.5 - cz);
      if (d >= R) continue;
      const v = b(k, Math.atan2(z + 0.5 - cz, x + 0.5 - cx), d);
      if (v) twin(g, x, y + k, z, v);
    }
  }
}

export type Colors = Record<string, number>;

/**
 * A picture standing up, drawn in letters: the last row stands on y. It runs along x or z from (x, z); `thick` blocks
 * deep. A dot is nothing.
 */
export function standing(g: Grid, rows: readonly string[], x: number, y: number, z: number, along: 'x' | 'z', c: Colors, thick = 1): void {
  rows.forEach((row, i) => [...row].forEach((ch, k) => {
    const b = c[ch];
    if (!b) return;
    for (let t = 0; t < thick; t++) twin(g, along === 'x' ? x + k : x + t, y + rows.length - 1 - i, along === 'x' ? z + t : z + k, b);
  }));
}

/** A picture laid flat at height y, its first letter at (x, z), rows going along +z (or turned a quarter: along +x). */
export function flat(g: Grid, rows: readonly string[], x: number, y: number, z: number, c: Colors, turned = false): void {
  rows.forEach((row, i) => [...row].forEach((ch, k) => {
    const b = c[ch];
    if (b) twin(g, turned ? x + i : x + k, y, turned ? z + k : z + i, b);
  }));
}

/** A fence on whatever ground `top` gives: a post every `every` blocks and a rail between them, one block high. */
export function railing(g: Grid, x0: number, z0: number, x1: number, z1: number, top: (x: number, z: number) => number, postB: number, rail: number, every = 3): void {
  const n = Math.max(Math.abs(x1 - x0), Math.abs(z1 - z0));
  for (let i = 0; i <= n; i++) {
    const x = Math.round(x0 + ((x1 - x0) * i) / (n || 1)), z = Math.round(z0 + ((z1 - z0) * i) / (n || 1)), y = top(x, z) + 1;
    twin(g, x, y, z, i % every === 0 ? postB : rail);
    if (i % every === 0) twin(g, x, y + 1, z, postB);
  }
}
