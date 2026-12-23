/**
 * Where everybody starts, and where things to pick up lie, in matches of more than two (spec sections 9, 13, 14, 17). It
 * works on any arena: team mates stand side by side round the arena's own two spawns, and in Last One Standing the
 * players stand on a circle, all the same way from the middle. Everything keeps the arena's half turn, so no side and no
 * place is better than its opposite.
 */
import { Block, isPlant, isSolidBlock, type MapDef, type Spawn, type World } from '../world/world.ts';
import { PICKUPS, type PickupKind } from '../config/modes.ts';

const open = (w: World, x: number, y: number, z: number) => { const b = w.get(x, y, z); return b === Block.Air || isPlant(b); };
/** A dry place to stand with room over the head. */
const dry = (w: World, x: number, y: number, z: number) => isSolidBlock(w.get(x, y - 1, z)) && w.get(x, y - 1, z) !== Block.Magma && open(w, x, y, z) && open(w, x, y + 1, z);

/** The height to stand at in this column, the nearest to `y` within `span` blocks, or -1. */
function stand(w: World, x: number, y: number, z: number, span: number): number {
  for (let k = 0; k <= span; k++) for (const yy of k ? [y + k, y - k] : [y]) if (dry(w, x, yy, z)) return yy;
  return -1;
}

/** Every cell a player can walk to from the first spawn (steps of one up, three down). */
export function floorOf(m: MapDef): Map<number, number> {
  const w = m.world, s = m.spawns[0], key = (x: number, z: number) => x * 4096 + z;
  const seen = new Set<number>(), out = new Map<number, number>(), todo: [number, number, number][] = [[Math.floor(s.x), s.y, Math.floor(s.z)]];
  while (todo.length) {
    const [x, y, z] = todo.pop()!, k = key(x, z) * 256 + y;
    if (seen.has(k)) continue;
    seen.add(k);
    const had = out.get(key(x, z));
    if (had === undefined || Math.abs(y - s.y) < Math.abs(had - s.y)) out.set(key(x, z), y);
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      for (let dy = 1; dy >= -3; dy--) {
        if (!dry(w, x + dx, y + dy, z + dz)) continue;
        if (dy === 1 && !open(w, x, y + 2, z)) continue;
        todo.push([x + dx, y + dy, z + dz]);
        break;
      }
    }
  }
  return out;
}

const centre = (m: MapDef) => [m.world.sx / 2, m.world.sz / 2] as const;
const facing = (x: number, z: number, cx: number, cz: number) => (Math.atan2(-(cx - x), cz - z) * 180) / Math.PI;
const turned = (m: MapDef, s: Spawn): Spawn => ({ x: m.world.sx - s.x, y: s.y, z: m.world.sz - s.z, yaw: (s.yaw + 180) % 360 });

/** `per` places beside each other round a spawn, looking the same way. */
export function teamSpots(m: MapDef, per: number): Spawn[] {
  const s = m.spawns[0], r = (s.yaw * Math.PI) / 180, side = [Math.cos(r), Math.sin(r)] as const, back = [Math.sin(r), -Math.cos(r)] as const;
  const at = per === 1 ? [[0, 0]] : per === 2 ? [[-1.5, 0], [1.5, 0]] : [[0, 0], [-2.6, 0.6], [2.6, 0.6]];
  const mine = at.map(([a, b]): Spawn => {
    // The wanted place, or the nearest one round it that is dry ground at about the same height.
    for (let ring = 0; ring <= 4; ring++) for (let k = 0; k < (ring ? 8 : 1); k++) {
      const x = s.x + side[0] * a! + back[0] * b! + (ring ? Math.cos((k * Math.PI) / 4) * ring : 0), z = s.z + side[1] * a! + back[1] * b! + (ring ? Math.sin((k * Math.PI) / 4) * ring : 0);
      const y = stand(m.world, Math.floor(x), s.y, Math.floor(z), 1);
      if (y >= 0) return { x: Math.floor(x) + 0.5, y, z: Math.floor(z) + 0.5, yaw: s.yaw };
    }
    return { ...s };
  });
  return [...mine, ...mine.map((p) => turned(m, p))];
}

/** Under the open sky, and nothing in front of the face for five blocks toward (cx, cz). */
function openView(w: World, x: number, y: number, z: number, cx: number, cz: number): boolean {
  for (let k = 2; k < 9; k++) if (isSolidBlock(w.get(x, y + k, z))) return false;
  const l = Math.hypot(cx - x, cz - z) || 1, dx = (cx - x) / l, dz = (cz - z) / l;
  for (let d = 1; d <= 5; d++) for (const s of [-0.6, 0, 0.6]) if (isSolidBlock(w.get(Math.floor(x + 0.5 + dx * d - dz * s), y + 1, Math.floor(z + 0.5 + dz * d + dx * s)))) return false;
  return true;
}

/** Places round the middle at angle `a`: the outermost floor inside `share` of the way out, near the spawns' height. */
function onCircle(m: MapDef, floor: Map<number, number>, a: number, share: number, view = true): Spawn | null {
  const [cx, cz] = centre(m), s = m.spawns[0];
  let far = 0;
  for (let r = 4; r < cx * 1.42; r += 0.5) if (floor.has(Math.floor(cx + Math.cos(a) * r) * 4096 + Math.floor(cz + Math.sin(a) * r))) far = r;
  for (let r = far * share; r > 3; r -= 0.5) {
    const x = Math.floor(cx + Math.cos(a) * r), z = Math.floor(cz + Math.sin(a) * r), y = floor.get(x * 4096 + z);
    if (y === undefined || Math.abs(y - s.y) > 3) continue;
    // Room to step away: at least five of the eight cells round it are floor too.
    let room = 0;
    for (const dx of [-1, 0, 1]) for (const dz of [-1, 0, 1]) if ((dx || dz) && Math.abs((floor.get((x + dx) * 4096 + z + dz) ?? -9) - y) <= 1) room++;
    if (room >= 5 && (!view || openView(m.world, x, y, z, cx, cz))) return { x: x + 0.5, y, z: z + 0.5, yaw: facing(x + 0.5, z + 0.5, cx, cz) };
  }
  return null;
}

/** `n` places on a circle for Last One Standing, neighbours as far apart as they can be. */
export function circleSpots(m: MapDef, n: number): Spawn[] {
  const floor = floorOf(m), reach = floorReach(m, floor), start = Math.atan2(m.spawns[0].z - m.world.sz / 2, m.spawns[0].x - m.world.sx / 2);
  const out: Spawn[] = [];
  const even = n % 2 === 0, half = even ? n / 2 : n;
  for (let i = 0; i < half; i++) {
    const a = start + (i / n) * Math.PI * 2;
    let p: Spawn | null = null;
    // Not much further in than the others: a place near the edge a little to the side is better.
    let best = -1;
    for (const view of [true, false]) for (const d of [0, 0.06, -0.06, 0.12, -0.12, 0.18, -0.18]) {
      const q: Spawn | null = p && best > 0.55 ? null : onCircle(m, floor, a + d * Math.min(1, 8 / n), 0.8, view), out = q ? Math.hypot(q.x - m.world.sx / 2, q.z - m.world.sz / 2) / reach : -1;
      if (out > best + 0.02) { best = out; p = q; }
    }
    out.push(p ?? { ...m.spawns[i % 2]! });
  }
  // The other half is the first turned round, so opposite places are the same.
  return even ? [...out, ...out.map((p) => turned(m, p))] : out;
}

export interface Pickup { kind: PickupKind; x: number; y: number; z: number; /** Ticks until it is there (again); -1 when the ring took it. */ wait: number }

/** Six places round the middle, each kind twice at opposite sides, and one kind in the very middle. */
export function pickupSpots(m: MapDef): Pickup[] {
  const floor = floorOf(m), start = Math.atan2(m.spawns[0].z - m.world.sz / 2, m.spawns[0].x - m.world.sx / 2) + Math.PI / 6, out: Pickup[] = [];
  for (let i = 0; i < 3; i++) {
    let p: Spawn | null = null;
    for (const view of [true, false]) for (const d of [0, 0.1, -0.1, 0.2, -0.2, 0.3, -0.3]) p ??= onCircle(m, floor, start + (i * Math.PI) / 3 + d, 0.45, view);
    if (!p) continue;
    for (const q of [p, turned(m, p)]) out.push({ kind: PICKUPS.order[i]!, x: q.x, y: q.y, z: q.z, wait: 0 });
  }
  return out;
}

/** How far the floor reaches from the middle: where the ring starts. */
export function floorReach(m: MapDef, floor = floorOf(m)): number {
  const [cx, cz] = centre(m);
  let far = 0;
  for (const k of floor.keys()) far = Math.max(far, Math.hypot(Math.floor(k / 4096) + 0.5 - cx, (k % 4096) + 0.5 - cz));
  return Math.ceil(far) + 1.5;
}
