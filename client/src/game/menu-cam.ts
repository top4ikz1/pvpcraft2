/**
 * The moving camera behind the menus (owner 2026-12-23: "the backround map for ur main menu or home i want it like
 * spinning or the camera moving like in minecraft"). Two ways: it flies a slow circle round the arena, or it stands over
 * the middle and turns, like Minecraft's title screen. Each arena is different (caves, stadiums, mountains round it), so
 * the circle is looked for once per arena: the arena's own menu view first, then higher and closer, until nothing is in
 * the way all round. An arena with no free circle (a closed cave) gets the turn.
 */
import type { MapDef } from '../../../shared/src/world/world.ts';

export interface CamPath { kind: 'fly' | 'spin'; /** Middle of the arena and the height it looks at. */ cx: number; cz: number; ty: number; r: number; y: number; /** Where it starts, radians. */ a: number }
type Solid = (x: number, y: number, z: number) => boolean;

/** Seconds for one full turn. Minecraft's own takes about three minutes; a circle seen from outside can go faster. */
export const TURN_S = { fly: 110, spin: 130 } as const;
const STEPS = 72;

/** Is there room round this point, and nothing in front of it for `far` blocks along (dx, dy, dz)? */
function free(solid: Solid, x: number, y: number, z: number, dx: number, dy: number, dz: number, far: number): boolean {
  for (let i = -2; i <= 2; i += 2) for (let j = -2; j <= 2; j += 2) for (let k = -2; k <= 2; k += 2) if (solid(x + i, y + j, z + k)) return false;
  for (let d = 1; d <= far; d++) if (solid(x + dx * d, y + dy * d, z + dz * d)) return false;
  return true;
}

export function camPath(map: MapDef, solid: Solid, want: 'fly' | 'spin'): CamPath {
  const v = map.view, cx = map.world.sx / 2, cz = map.world.sz / 2, r0 = Math.hypot(v.x - cx, v.z - cz), a = Math.atan2(v.z - cz, v.x - cx);
  const ty = v.y - Math.tan((v.pitch * Math.PI) / 180) * r0, ground = map.spawns[0].y;
  if (want === 'fly') {
    for (const [k, up] of [[1, 0], [1, 4], [0.92, 4], [1.08, 6], [0.85, 7], [1, 10], [0.8, 12], [1.1, 16]] as const) {
      const r = r0 * k, y = v.y + up, l = Math.hypot(r, y - ty);
      let ok = true;
      for (let i = 0; i < STEPS && ok; i++) {
        const b = (i / STEPS) * Math.PI * 2, c = Math.cos(b), s = Math.sin(b);
        ok = free(solid, cx + c * r, y, cz + s * r, (-c * r) / l, (ty - y) / l, (-s * r) / l, l * 0.45);
      }
      if (ok) return { kind: 'fly', cx, cz, ty, r, y, a };
    }
  }
  // Over the middle, as low as it can see out all round.
  let best = ground + 24, most = -1;
  for (let up = 7; up <= 26; up += 2) {
    let n = 0;
    for (let i = 0; i < 24; i++) {
      const b = (i / 24) * Math.PI * 2;
      if (free(solid, cx, ground + up, cz, Math.cos(b) * 0.97, -0.24, Math.sin(b) * 0.97, 14)) n++;
    }
    if (n > most) { most = n; best = ground + up; }
    if (n === 24) break;
  }
  return { kind: 'spin', cx, cz, ty: ground, r: 0, y: best, a: a + Math.PI };
}

/** Where the camera is `t` seconds in: its place, and which way it looks (radians, as three.js turns a camera). */
export function camAt(p: CamPath, t: number): { x: number; y: number; z: number; yaw: number; pitch: number } {
  const b = p.a + (t / TURN_S[p.kind]) * Math.PI * 2;
  if (p.kind === 'spin') return { x: p.cx, y: p.y, z: p.cz, yaw: Math.atan2(-Math.cos(b), -Math.sin(b)), pitch: -0.23 + Math.sin(t * 0.09) * 0.05 };
  const y = p.y + Math.sin(t * 0.11) * 1.2, c = Math.cos(b), s = Math.sin(b);
  return { x: p.cx + c * p.r, y, z: p.cz + s * p.r, yaw: Math.atan2(c, s), pitch: -Math.atan2(y - p.ty, p.r) };
}
