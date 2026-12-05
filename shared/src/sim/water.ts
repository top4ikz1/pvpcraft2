/**
 * Placed water flowing like Minecraft's (W-Water): every 5 ticks it moves one block, up to 7 blocks out from a source
 * on flat ground, falls straight down where it can, and dries up again when its source is picked up. It only flows
 * into air or plants and never touches the map's own blocks; the map's own water stays still.
 * Simplification (docs/stage3/COMBAT.md): Java looks for the nearest drop and flows only that way; here water spreads
 * evenly in all four directions.
 */
import { Block, isPlant, type World } from '../world/world.ts';

const SIDES: [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1]];

function open(w: World, x: number, y: number, z: number): boolean {
  if (!w.inside(x, y, z)) return false;
  const b = w.get(x, y, z);
  return b === Block.Air || isPlant(b);
}

/** One water step. Returns the indices of cells that changed. */
export function waterTick(w: World): number[] {
  const cells: number[] = [];
  for (let i = 0; i < w.water.length; i++) if (w.placed[i] && w.data[i] === Block.Water) cells.push(i);
  if (!cells.length) return [];
  const level = (x: number, y: number, z: number) => w.waterAt(x, y, z);
  const next = new Map<number, number>();
  // 1. Each flowing cell keeps the level its neighbours can feed it, or dries up.
  for (const i of cells) {
    const [x, y, z] = w.coords(i);
    const l = w.water[i]!;
    if (l === 8) {
      next.set(i, 8);
      continue;
    }
    let want = 0;
    if (level(x, y + 1, z) > 0) want = 9;
    else {
      for (const [dx, dz] of SIDES) {
        const n = level(x + dx, y, z + dz);
        if (!n) continue;
        // A neighbour feeds sideways only if it cannot fall (sources always do).
        const canFall = open(w, x + dx, y - 1, z + dz) || level(x + dx, y - 1, z + dz) > 0;
        if (n !== 8 && canFall) continue;
        want = Math.max(want, n >= 8 ? 7 : n - 1);
      }
    }
    next.set(i, want);
  }
  // 2. Spread from every cell that still has water: down first; sideways if it cannot fall (or it is a source with
  // three source neighbours, as in Java).
  const grow = new Map<number, number>();
  const put = (x: number, y: number, z: number, l: number) => {
    if (!open(w, x, y, z)) return;
    const j = w.idx(x, y, z);
    if ((grow.get(j) ?? 0) < l) grow.set(j, l);
  };
  for (const [i, l] of next) {
    if (l <= 0) continue;
    const [x, y, z] = w.coords(i);
    let sideways = true;
    if (open(w, x, y - 1, z)) {
      put(x, y - 1, z, 9);
      let sources = 0;
      for (const [dx, dz] of SIDES) if (level(x + dx, y, z + dz) === 8) sources++;
      sideways = l === 8 && sources >= 3;
    } else if (level(x, y - 1, z) > 0 && l !== 8) sideways = false;
    if (!sideways) continue;
    const nl = l >= 8 ? 7 : l - 1;
    if (nl < 1) continue;
    for (const [dx, dz] of SIDES) put(x + dx, y, z + dz, nl);
  }
  // 3. Write it back.
  const changed: number[] = [];
  for (const [i, l] of next) {
    if (l === w.water[i]) continue;
    if (l <= 0) {
      w.data[i] = Block.Air;
      w.water[i] = 0;
      w.placed[i] = 0;
    } else w.water[i] = l;
    changed.push(i);
  }
  for (const [i, l] of grow) {
    if (w.data[i] === Block.Water) continue;
    w.data[i] = Block.Water;
    w.water[i] = l;
    w.placed[i] = 1;
    changed.push(i);
  }
  return changed;
}
