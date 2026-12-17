/** Duel arenas (spec sections 16 to 18): fair, no spawn traps, and the Quick Duel map pick. */
import { describe, expect, it } from 'vitest';
import { ARENAS, DUEL_MAPS, MAPS, pickMap } from '../src/world/maps.ts';
import { Block, isPlant, isSolidBlock, type World } from '../src/world/world.ts';

/** Cells a player can stand in: solid below, two free cells, no lava. */
function standable(w: World, x: number, y: number, z: number): boolean {
  const below = w.get(x, y - 1, z), feet = w.get(x, y, z), head = w.get(x, y + 1, z);
  return isSolidBlock(below) && !isSolidBlock(feet) && !isSolidBlock(head) && feet !== Block.Lava && head !== Block.Lava;
}

/** Every cell a player can walk to from a: step up 1 (a jump), drop down up to 3 (no fall damage). */
function walkable(w: World, a: [number, number, number]): [number, number, number][] {
  const key = (x: number, y: number, z: number) => `${x},${y},${z}`;
  const seen = new Set([key(...a)]);
  const todo = [a];
  const out: [number, number, number][] = [];
  while (todo.length) {
    const c = todo.pop()!;
    out.push(c);
    const [x, y, z] = c;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      for (let dy = 1; dy >= -3; dy--) {
        const nx = x + dx!, ny = y + dy, nz = z + dz!;
        if (!standable(w, nx, ny, nz)) continue;
        if (dy === 1 && isSolidBlock(w.get(x, y + 2, z))) continue; // no head room to jump
        const k = key(nx, ny, nz);
        if (!seen.has(k)) {
          seen.add(k);
          todo.push([nx, ny, nz]);
        }
        break;
      }
    }
  }
  return out;
}
function reachable(w: World, a: [number, number, number], b: [number, number, number]): boolean {
  return walkable(w, a).some(([x, y, z]) => x === b[0] && z === b[2] && Math.abs(y - b[1]) <= 1);
}

/**
 * Chained wind charges carry a player about 10 blocks sideways at the same height and 14 when landing 20 blocks lower
 * (measured in the sim, 2026-12-05). Nothing to stand on may sit outside the arena closer than this, or it would be a
 * place to hide and heal; scenery must be at least this far too.
 */
const REACH = 16;
/** Wall tops, pillar tops and crowns right over the floor are part of the arena, not outside it. */
const PART_OF_ARENA = 3;

/** Horizontal distance from every column to the nearest column a player can walk on. */
function distanceToFloor(w: World, cells: [number, number, number][]): (x: number, z: number) => number {
  const cols = [...new Set(cells.map(([x, , z]) => x * 1000 + z))].map((k) => [Math.floor(k / 1000), k % 1000] as const);
  return (x, z) => {
    let best = Infinity;
    for (const [cx, cz] of cols) best = Math.min(best, Math.hypot(cx - x, cz - z));
    return best;
  };
}

describe('duel arenas', () => {
  it('Quick Duel uses the six open arenas, two in each size; every arena is still there for bot duels', () => {
    expect(DUEL_MAPS).toEqual(['meadow_isle', 'cinder_knoll', 'moss_hollow', 'neon_park', 'highland_isle', 'glacier_flats']);
    expect(DUEL_MAPS.map((id) => MAPS[id]!().world.sx)).toEqual([64, 64, 96, 96, 128, 128]);
    expect(ARENAS.slice(DUEL_MAPS.length)).toContain('cloudstep');
    expect(ARENAS.length).toBe(16);
    for (const id of ARENAS) expect(MAPS[id]!().id).toBe(id);
  });

  for (const id of ARENAS) {
    describe(id, () => {
      const m = MAPS[id]!();
      const w = m.world;
      it('is identical after a 180 degree turn (fair spawns)', () => {
        let diff = 0;
        for (let y = 0; y < w.sy; y++) for (let z = 0; z < w.sz; z++) for (let x = 0; x < w.sx; x++) if (w.get(x, y, z) !== w.get(w.sx - 1 - x, y, w.sz - 1 - z)) diff++;
        expect(diff).toBe(0);
        const [a, b] = m.spawns;
        expect(a.x + b.x).toBe(w.sx);
        expect(a.z + b.z).toBe(w.sz);
        expect(a.y).toBe(b.y);
      });
      it('spawns stand on solid ground with head room, out of lava and water', () => {
        for (const s of m.spawns) expect(standable(w, Math.floor(s.x), s.y, Math.floor(s.z))).toBe(true);
        for (const s of m.spawns) {
          const feet = w.get(Math.floor(s.x), s.y, Math.floor(s.z));
          expect(feet === Block.Air || isPlant(feet)).toBe(true);
        }
      });
      it('a player can walk from one spawn to the other (no spawn traps)', () => {
        const [a, b] = m.spawns;
        expect(reachable(w, [Math.floor(a.x), a.y, Math.floor(a.z)], [Math.floor(b.x), b.y, Math.floor(b.z)])).toBe(true);
      });
      it('the void line is below the arena floor', () => {
        expect(m.voidY).toBeLessThan(m.spawns[0].y - 4);
      });
      it('nothing to stand on outside the arena within reach of a wind charge, scenery included', () => {
        const [a] = m.spawns;
        const floor = walkable(w, [Math.floor(a.x), a.y, Math.floor(a.z)]);
        const dist = distanceToFloor(w, floor);
        const near = new Map<number, number>();
        const d = (x: number, z: number) => {
          const k = (x + 500) * 2000 + z + 500;
          let v = near.get(k);
          if (v === undefined) near.set(k, (v = dist(x, z)));
          return v;
        };
        const bad: string[] = [];
        for (let x = 0; x < w.sx; x++) {
          for (let z = 0; z < w.sz; z++) {
            for (let y = Math.max(1, Math.ceil(m.voidY)); y < w.sy - 1; y++) {
              if (!standable(w, x, y, z)) continue;
              const v = d(x, z);
              if (v > PART_OF_ARENA && v < REACH) bad.push(`${x},${y},${z} (${v.toFixed(1)} away)`);
            }
          }
        }
        expect(bad.slice(0, 8)).toEqual([]);
        if (!m.backdrop) return;
        const { world: s, at } = m.backdrop();
        const cols = new Set<number>();
        for (let i = 0; i < s.data.length; i++) {
          if (!s.data[i]) continue;
          const [x, , z] = s.coords(i);
          cols.add(x * 1000 + z);
        }
        let closest = Infinity;
        for (const k of cols) closest = Math.min(closest, d(Math.floor(k / 1000) + at[0], (k % 1000) + at[2]));
        expect(closest).toBeGreaterThanOrEqual(REACH);
      });
    });
  }
});

describe('Quick Duel map pick (section 16)', () => {
  const r = (v: number) => () => v;
  it('never picks a banned map', () => {
    for (let i = 0; i < 20; i++) expect(['meadow_isle', 'moss_hollow']).not.toContain(pickMap(['meadow_isle', 'moss_hollow'], [], r(i / 20)));
  });
  it('avoids a map either player just played when another is left', () => {
    for (let i = 0; i < 20; i++) expect(['meadow_isle', 'cinder_knoll']).not.toContain(pickMap([null, null], ['meadow_isle', 'cinder_knoll'], r(i / 20)));
    for (let i = 0; i < 20; i++) expect(['moss_hollow', 'meadow_isle']).not.toContain(pickMap(['moss_hollow', null], ['meadow_isle', ''], r(i / 20)));
  });
  it('repeats only when nothing else is left', () => {
    const bans = ['moss_hollow', 'cinder_knoll'];
    const left = DUEL_MAPS.filter((m) => !bans.includes(m));
    // Both players just played everything that is left: one of those comes back.
    for (let i = 0; i < 10; i++) expect(left).toContain(pickMap(bans, left, r(i / 10)));
  });
  it('no bans and no history: any map, at random', () => {
    const seen = new Set([0.1, 0.5, 0.9].map((v) => pickMap([null, null], [], r(v))));
    expect(seen.size).toBe(3);
  });
});
