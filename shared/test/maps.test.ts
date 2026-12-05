/** Duel arenas (spec sections 16 to 18): fair, no spawn traps, and the Quick Duel map pick. */
import { describe, expect, it } from 'vitest';
import { DUEL_MAPS, MAPS, pickMap } from '../src/world/maps.ts';
import { Block, isPlant, isSolidBlock, type World } from '../src/world/world.ts';

/** Cells a player can stand in: solid below, two free cells, no lava. */
function standable(w: World, x: number, y: number, z: number): boolean {
  const below = w.get(x, y - 1, z), feet = w.get(x, y, z), head = w.get(x, y + 1, z);
  return isSolidBlock(below) && !isSolidBlock(feet) && !isSolidBlock(head) && feet !== Block.Lava && head !== Block.Lava;
}

/** Walk from a to b: step up 1 (a jump), drop down up to 3 (no fall damage). */
function reachable(w: World, a: [number, number, number], b: [number, number, number]): boolean {
  const key = (x: number, y: number, z: number) => `${x},${y},${z}`;
  const seen = new Set([key(...a)]);
  const todo = [a];
  while (todo.length) {
    const [x, y, z] = todo.pop()!;
    if (x === b[0] && z === b[2] && Math.abs(y - b[1]) <= 1) return true;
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
  return false;
}

describe('duel arenas', () => {
  it('there are the three duel arenas of section 18', () => {
    expect(DUEL_MAPS).toEqual(['cloudstep', 'frostforge', 'vine_court']);
    for (const id of DUEL_MAPS) expect(MAPS[id]!().id).toBe(id);
  });

  for (const id of DUEL_MAPS) {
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
    });
  }
});

describe('Quick Duel map pick (section 16)', () => {
  const r = (v: number) => () => v;
  it('never picks a banned map', () => {
    for (let i = 0; i < 20; i++) expect(['frostforge']).toContain(pickMap(['cloudstep', 'vine_court'], [], r(i / 20)));
  });
  it('avoids a map either player just played when another is left', () => {
    for (let i = 0; i < 20; i++) expect(pickMap([null, null], ['cloudstep', 'frostforge'], r(i / 20))).toBe('vine_court');
    for (let i = 0; i < 20; i++) expect(pickMap(['vine_court', null], ['cloudstep', ''], r(i / 20))).toBe('frostforge');
  });
  it('repeats only when nothing else is left', () => {
    expect(pickMap(['vine_court', 'frostforge'], ['cloudstep', 'cloudstep'], r(0.5))).toBe('cloudstep');
  });
  it('no bans and no history: any map, at random', () => {
    const seen = new Set([0.1, 0.5, 0.9].map((v) => pickMap([null, null], [], r(v))));
    expect(seen.size).toBe(3);
  });
});
