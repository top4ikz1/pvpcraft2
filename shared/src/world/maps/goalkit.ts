/**
 * What the arenas for Capture the Flag and BedWars share (stage 7, 2026-12-23): bases that are the same for every team, the
 * teams' colors, and pads that throw you. An arena is built once with team cloth in blue; dye() then gives each part of
 * it the color of the team it belongs to. Everything else is the same for all, block for block (maps.test.ts checks it).
 */
import { Block, type Base, type Spawn, type World } from '../world.ts';
import { twin, type Grid } from '../mapkit.ts';

/** Which team a column belongs to: two teams have a half each (small z is Blue), four teams a quarter each. */
export function ownerAt(S: number, four: boolean, x: number, z: number): number {
  const dx = x + 0.5 - S / 2, dz = z + 0.5 - S / 2;
  if (!four) return dz < 0 ? 0 : 1;
  // Blue at small z, then a quarter turn at a time as quarter() goes: large x, large z, small x.
  return Math.abs(dz) >= Math.abs(dx) ? (dz < 0 ? 0 : 2) : dx > 0 ? 1 : 3;
}

/** The blocks that stand for "team color" while building, and what each team gets instead. */
const DYES: [number, number[]][] = [
  [Block.WoolBlue, [Block.WoolBlue, Block.WoolRed, Block.WoolGreen, Block.WoolYellow]],
  [Block.BrickBlue, [Block.BrickBlue, Block.BrickRed, Block.BrickGreen, Block.BrickYellow]],
];
export function dye(w: World, four: boolean): void {
  for (let z = 0; z < w.sz; z++) for (let x = 0; x < w.sx; x++) {
    const o = ownerAt(w.sx, four, x, z);
    if (!o) continue;
    for (let y = 0; y < w.sy; y++) {
      const i = w.idx(x, y, z), d = DYES.find((v) => v[0] === w.data[i]);
      if (d) w.data[i] = d[1][o]!;
    }
  }
}

/** A point a quarter turn on (Blue's place to Red's, and so on), `k` times; two of them make a half turn. */
export function turn(S: number, x: number, z: number, k: number): [number, number] {
  for (let i = 0; i < k; i++) [x, z] = [S - z, x];
  return [x, z];
}
const turnDir = (dx: number, dz: number, k: number): [number, number] => {
  for (let i = 0; i < k; i++) [dx, dz] = [-dz, dx];
  return [dx, dz];
};

/** Blue's base, turned round for every other team. Coordinates are the middles of cells; yaw as the game has it. */
export function bases(S: number, four: boolean, own: { spawns: Spawn[]; flag?: { x: number; y: number; z: number }; bed?: { x: number; y: number; z: number; dx: number; dz: number } }): Base[] {
  return (four ? [0, 1, 2, 3] : [0, 2]).map((k): Base => {
    const at = (p: { x: number; z: number }) => { const [x, z] = turn(S, p.x, p.z, k); return { x, z }; };
    const out: Base = { spawns: own.spawns.map((s) => ({ ...at(s), y: s.y, yaw: (s.yaw + k * 90) % 360 })) };
    if (own.flag) out.flag = { ...at(own.flag), y: own.flag.y };
    if (own.bed) {
      const c = at({ x: own.bed.x + 0.5, z: own.bed.z + 0.5 }), [dx, dz] = turnDir(own.bed.dx, own.bed.dz, k);
      out.bed = { x: Math.floor(c.x), y: own.bed.y, z: Math.floor(c.z), dx, dz };
    }
    return out;
  });
}

/** A jump pad (throws you along v) or a wind spot (straight up), flush in the floor at y, for every team alike. */
export function pad(w: World, g: Grid, x: number, y: number, z: number, v: readonly [number, number, number]): void {
  const straight = v[0] === 0 && v[2] === 0, four = !!g.four;
  twin(g, x, y, z, straight ? Block.WindSpot : Block.JumpPad);
  for (const k of four ? [0, 1, 2, 3] : [0, 2]) {
    const [px, pz] = turn(w.sx, x + 0.5, z + 0.5, k), [vx, vz] = turnDir(v[0], v[2], k);
    w.pads.set(w.idx(Math.floor(px), y, Math.floor(pz)), [vx, v[1], vz]);
  }
}
