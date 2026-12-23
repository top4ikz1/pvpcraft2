/**
 * Dumps every duel arena as JSON for tools/maps/layout.py (top-down layouts, spec section 18).
 * Run: npx esbuild tools/maps/dump.ts --bundle --platform=node --format=esm --outfile=tools/maps/.dump.mjs && node tools/maps/.dump.mjs
 */
import { writeFileSync } from 'node:fs';
import { ARENAS, MAPS } from '../../shared/src/world/maps.ts';
import { BLOCK_NAMES } from '../../shared/src/world/world.ts';

const out: Record<string, unknown> = {};
for (const id of process.argv.length > 2 ? process.argv.slice(2) : ARENAS) {
  const m = MAPS[id]!();
  const w = m.world;
  const top: number[][] = [], height: number[][] = [];
  for (let z = 0; z < w.sz; z++) {
    const tr: number[] = [], hr: number[] = [];
    for (let x = 0; x < w.sx; x++) {
      let b = 0, h = -1;
      for (let y = w.sy - 1; y >= 0; y--) {
        const v = w.get(x, y, z);
        if (v !== 0) {
          b = v;
          h = y;
          break;
        }
      }
      tr.push(b);
      hr.push(h);
    }
    top.push(tr);
    height.push(hr);
  }
  out[id] = { name: m.name, theme: m.theme, size: [w.sx, w.sz], spawns: m.spawns, voidY: m.voidY, below: m.below, notes: m.notes, top, height, floor: m.spawns[0].y - 1,
    ...(m.bases ? { bases: m.bases, gems: m.gems ?? [], pads: [...w.pads].map(([i, v]) => ({ at: w.coords(i), v })) } : {}) };
}
writeFileSync(new URL('./maps.json', import.meta.url), JSON.stringify({ blocks: BLOCK_NAMES, maps: out }));
console.log('wrote', Object.keys(out).join(', '));
