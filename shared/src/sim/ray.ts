/** Rays for picking a target and checking that no block is in the way (Minecraft hits stop at blocks). */
import type { Box } from './physics.ts';
import type { World } from '../world/world.ts';

/** Distance along a unit ray to an axis-aligned box, or -1 if it misses. 0 if the ray starts inside. */
export function rayBox(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, b: Box): number {
  let tmin = -Infinity, tmax = Infinity;
  const axes: [number, number, number, number][] = [
    [ox, dx, b.x0, b.x1],
    [oy, dy, b.y0, b.y1],
    [oz, dz, b.z0, b.z1],
  ];
  for (const [o, d, lo, hi] of axes) {
    if (Math.abs(d) < 1e-12) {
      if (o < lo || o > hi) return -1;
      continue;
    }
    let t1 = (lo - o) / d, t2 = (hi - o) / d;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return -1;
  }
  if (tmax < 0) return -1;
  return Math.max(0, tmin);
}

/** Distance to the first solid block along a unit ray (voxel walk), or Infinity within maxDist. */
export function rayBlock(w: World, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, maxDist: number): number {
  let x = Math.floor(ox), y = Math.floor(oy), z = Math.floor(oz);
  if (w.solid(x, y, z)) return 0;
  const sx = dx > 0 ? 1 : -1, sy = dy > 0 ? 1 : -1, sz = dz > 0 ? 1 : -1;
  const tdx = dx !== 0 ? Math.abs(1 / dx) : Infinity;
  const tdy = dy !== 0 ? Math.abs(1 / dy) : Infinity;
  const tdz = dz !== 0 ? Math.abs(1 / dz) : Infinity;
  let tx = dx !== 0 ? ((dx > 0 ? x + 1 - ox : ox - x) * tdx) : Infinity;
  let ty = dy !== 0 ? ((dy > 0 ? y + 1 - oy : oy - y) * tdy) : Infinity;
  let tz = dz !== 0 ? ((dz > 0 ? z + 1 - oz : oz - z) * tdz) : Infinity;
  for (;;) {
    let t: number;
    if (tx < ty && tx < tz) {
      t = tx; x += sx; tx += tdx;
    } else if (ty < tz) {
      t = ty; y += sy; ty += tdy;
    } else {
      t = tz; z += sz; tz += tdz;
    }
    if (t > maxDist) return Infinity;
    if (w.solid(x, y, z)) return t;
  }
}

/** Closest distance from a point to a box. */
export function pointBoxDistance(px: number, py: number, pz: number, b: Box): number {
  const cx = Math.max(b.x0, Math.min(px, b.x1));
  const cy = Math.max(b.y0, Math.min(py, b.y1));
  const cz = Math.max(b.z0, Math.min(pz, b.z1));
  return Math.hypot(px - cx, py - cy, pz - cz);
}

export function inflate(b: Box, r: number): Box {
  return { x0: b.x0 - r, y0: b.y0 - r, z0: b.z0 - r, x1: b.x1 + r, y1: b.y1 + r, z1: b.z1 + r };
}

export interface BlockHit {
  x: number;
  y: number;
  z: number;
  /** The face that was hit (its outward normal). */
  nx: number;
  ny: number;
  nz: number;
  t: number;
}

/**
 * First cell along a unit ray that `hit` accepts, with the face it entered through (Minecraft's block pick, used for
 * placing, breaking and aiming items at blocks). null within maxDist.
 */
export function rayCell(
  w: World, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, maxDist: number,
  hit: (x: number, y: number, z: number) => boolean,
): BlockHit | null {
  let x = Math.floor(ox), y = Math.floor(oy), z = Math.floor(oz);
  if (hit(x, y, z)) return { x, y, z, nx: 0, ny: 0, nz: 0, t: 0 };
  const sx = dx > 0 ? 1 : -1, sy = dy > 0 ? 1 : -1, sz = dz > 0 ? 1 : -1;
  const tdx = dx !== 0 ? Math.abs(1 / dx) : Infinity;
  const tdy = dy !== 0 ? Math.abs(1 / dy) : Infinity;
  const tdz = dz !== 0 ? Math.abs(1 / dz) : Infinity;
  let tx = dx !== 0 ? ((dx > 0 ? x + 1 - ox : ox - x) * tdx) : Infinity;
  let ty = dy !== 0 ? ((dy > 0 ? y + 1 - oy : oy - y) * tdy) : Infinity;
  let tz = dz !== 0 ? ((dz > 0 ? z + 1 - oz : oz - z) * tdz) : Infinity;
  for (let k = 0; k < 64; k++) {
    let t: number, nx = 0, ny = 0, nz = 0;
    if (tx < ty && tx < tz) {
      t = tx; x += sx; tx += tdx; nx = -sx;
    } else if (ty < tz) {
      t = ty; y += sy; ty += tdy; ny = -sy;
    } else {
      t = tz; z += sz; tz += tdz; nz = -sz;
    }
    if (t > maxDist) return null;
    if (hit(x, y, z)) return { x, y, z, nx, ny, nz, t };
  }
  return null;
}
