/**
 * Minecraft explosions without block damage (W-Expl): the wind charge's burst and Crystal Lite's blast.
 * impact = (1 - distance / (2 x power)) x exposure, with the distance measured to the feet and the push aimed at the
 * eyes; damage = (impact^2 + impact) / 2 x 7 x 2 x power + 1.
 */
import { BODY } from '../config/game.ts';
import type { World } from '../world/world.ts';
import { boxAt, eyeHeight, height, type Mover } from './physics.ts';
import { rayBlock } from './ray.ts';

/** Share of the body the blast can see (Explosion.getSeenPercent): rays from points on the box to the centre. */
export function exposure(w: World, cx: number, cy: number, cz: number, m: Pick<Mover, 'x' | 'y' | 'z' | 'sneaking'>): number {
  const b = boxAt(m.x, m.y, m.z, height(m));
  const sx = 1 / ((b.x1 - b.x0) * 2 + 1), sy = 1 / ((b.y1 - b.y0) * 2 + 1), sz = 1 / ((b.z1 - b.z0) * 2 + 1);
  const ox = (1 - Math.floor(1 / sx) * sx) / 2, oz = (1 - Math.floor(1 / sz) * sz) / 2;
  let seen = 0, all = 0;
  for (let fx = 0; fx <= 1; fx += sx) {
    for (let fy = 0; fy <= 1; fy += sy) {
      for (let fz = 0; fz <= 1; fz += sz) {
        const px = b.x0 + (b.x1 - b.x0) * fx + ox, py = b.y0 + (b.y1 - b.y0) * fy, pz = b.z0 + (b.z1 - b.z0) * fz + oz;
        const dx = cx - px, dy = cy - py, dz = cz - pz;
        const len = Math.hypot(dx, dy, dz);
        if (len < 1e-6 || rayBlock(w, px, py, pz, dx / len, dy / len, dz / len, len) >= len) seen++;
        all++;
      }
    }
  }
  return all ? seen / all : 0;
}

export interface BlastHit {
  /** 0..1 strength at this player (impact). */
  impact: number;
  /** Damage before armor (0 for a wind burst). */
  damage: number;
  /** Velocity to add. */
  push: [number, number, number];
}

/** What a blast of `power` at (cx, cy, cz) does to one player, or null when out of reach. */
export function blastAt(
  w: World, cx: number, cy: number, cz: number, power: number, knockbackMul: number, withDamage: boolean,
  m: Pick<Mover, 'x' | 'y' | 'z' | 'sneaking'>,
): BlastHit | null {
  const reach = power * 2;
  const dist = Math.hypot(m.x - cx, m.y - cy, m.z - cz);
  const d = dist / reach;
  if (d > 1) return null;
  const ex = exposure(w, cx, cy, cz, m);
  const impact = (1 - d) * ex;
  const damage = withDamage && impact > 0 ? ((impact * impact + impact) / 2) * 7 * reach + 1 : 0;
  let ux = m.x - cx, uy = m.y + eyeHeight(m) - cy, uz = m.z - cz;
  const len = Math.hypot(ux, uy, uz);
  if (len < 1e-6) {
    ux = 0;
    uy = 1;
    uz = 0;
  } else {
    ux /= len;
    uy /= len;
    uz /= len;
  }
  const k = impact * knockbackMul;
  return { impact, damage, push: [ux * k, uy * k, uz * k] };
}

export const PLAYER_HALF = BODY.width / 2;
