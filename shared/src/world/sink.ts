/**
 * Arenas whose ground goes under behind the ring (Last One Standing). The server and every browser take the same blocks
 * away from the ring's size alone, so none of them is ever sent.
 */
import { Block, type World } from './world.ts';

/** The columns of a world by how far they are from the middle, the outermost first. */
const order = new WeakMap<World, { d: number; x: number; z: number }[]>();
function columns(w: World): { d: number; x: number; z: number }[] {
  let list = order.get(w);
  if (!list) {
    list = [];
    for (let x = 0; x < w.sx; x++) for (let z = 0; z < w.sz; z++) list.push({ d: Math.hypot(x + 0.5 - w.sx / 2, z + 0.5 - w.sz / 2), x, z });
    list.sort((a, b) => b.d - a.d || a.x - b.x || a.z - b.z);
    order.set(w, list);
  }
  return list;
}

/** Nothing stands further out than `r` any more (`was`: how far out it still stood before). Returns the cells taken away. */
export function sinkTo(w: World, r: number, was = Infinity): number[] {
  const gone: number[] = [], list = columns(w);
  let lo = 0, hi = list.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (list[mid]!.d > was) lo = mid + 1;
    else hi = mid;
  }
  for (let k = lo; k < list.length; k++) {
    const c = list[k]!;
    if (c.d <= r) break;
    for (let y = 0; y < w.sy; y++) {
      const i = w.idx(c.x, y, c.z);
      if (w.data[i] === Block.Air) continue;
      w.data[i] = Block.Air;
      w.water[i] = 0;
      w.placed[i] = 0;
      gone.push(i);
    }
  }
  return gone;
}
