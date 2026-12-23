/** Duel arenas (spec sections 16 to 18): fair, no spawn traps, and the Quick Duel map pick. */
import { describe, expect, it } from 'vitest';
import { ARENAS, BED_MAPS, DUEL_MAPS, FLAG_MAPS, HOME_MAP, MAPS, OPEN_MAPS, SINKING_MAPS, SUMO_MAPS, mapOf, mapsFor, voteMap } from '../src/world/maps.ts';
import { Block, isPlant, isSolidBlock, type World } from '../src/world/world.ts';
import { moveSelf } from '../src/sim/control.ts';
import { IDLE, spawnPlayer } from '../src/sim/state.ts';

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
/** So is the middle of something big that has floor on all four sides of it (a giant pumpkin, a ball, a sunshade). */
const BIG_THING = 6;

/** Horizontal distance from every column to the nearest column a player can walk on. */
function distanceToFloor(w: World, cells: [number, number, number][]): (x: number, z: number) => number {
  const key = (x: number, z: number) => (x + 1) * 1000 + z + 1;
  const all = new Set(cells.map(([x, , z]) => key(x, z)));
  // The nearest floor to a place outside is always on the floor's edge, so only the edge is measured.
  const edge = [...new Map(cells.map(([x, , z]) => [key(x, z), [x, z] as const])).values()]
    .filter(([x, z]) => !(all.has(key(x + 1, z)) && all.has(key(x - 1, z)) && all.has(key(x, z + 1)) && all.has(key(x, z - 1))));
  return (x, z) => {
    if (x >= 0 && z >= 0 && all.has(key(x, z))) return 0;
    let best = Infinity;
    for (const [cx, cz] of edge) best = Math.min(best, Math.hypot(cx - x, cz - z));
    return best;
  };
}

describe('duel arenas', () => {
  it('has none of the eleven deleted on 2026-12-23', () => {
    for (const id of ['cloudstep', 'frostforge', 'vine_court', 'twin_spires', 'jungle_gates', 'blossom_shrine', 'snowfall_yard', 'meadow_isle', 'moss_hollow', 'highland_isle', 'glacier_flats']) expect(MAPS[id]).toBeUndefined();
    expect(ARENAS).toHaveLength(22);
    expect(mapOf('cloudstep').id).toBe(HOME_MAP);
  });
  it('Quick Duel uses every arena (owner 2026-12-17: "make the big maps usable for 1v1")', () => {
    expect(DUEL_MAPS).toEqual(ARENAS);
    expect(new Set(ARENAS).size).toBe(ARENAS.length);
    expect(ARENAS.slice(0, OPEN_MAPS.length)).toEqual(OPEN_MAPS);
    for (const id of [...ARENAS, ...SINKING_MAPS]) expect(MAPS[id]!().id).toBe(id);
  });
  it('the two players start near enough to meet within about 6 seconds, on the big maps too', () => {
    for (const id of [...ARENAS, ...SINKING_MAPS]) {
      const [a, b] = MAPS[id]!().spawns;
      const d = Math.hypot(a.x - b.x, a.z - b.z);
      expect(d, id).toBeGreaterThanOrEqual(24);
      expect(d, id).toBeLessThanOrEqual(68);
    }
  });

  for (const id of [...ARENAS, ...SINKING_MAPS]) {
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
        const cols = new Set(floor.map(([x, , z]) => x * 1000 + z));
        const between = (x: number, z: number) => ([[1, 0], [-1, 0], [0, 1], [0, -1]] as const).every(([dx, dz]) => { for (let k = 1; k < w.sx; k++) if (cols.has((x + dx * k) * 1000 + z + dz * k)) return true; return false; });
        const bad: string[] = [];
        for (let x = 0; x < w.sx; x++) {
          for (let z = 0; z < w.sz; z++) {
            for (let y = Math.max(1, Math.ceil(m.voidY)); y < w.sy - 1; y++) {
              if (!standable(w, x, y, z)) continue;
              const v = d(x, z);
              if (v > PART_OF_ARENA && v < REACH && !(v <= BIG_THING && between(x, z))) bad.push(`${x},${y},${z} (${v.toFixed(1)} away)`);
            }
          }
        }
        expect(bad.slice(0, 8)).toEqual([]);
        if (!m.backdrop) return;
        const { world: s, at } = m.backdrop();
        let closest = Infinity;
        for (let x = 0; x < s.sx; x++) for (let z = 0; z < s.sz; z++) {
          for (let y = 0; y < s.sy; y++) if (s.get(x, y, z)) {
            closest = Math.min(closest, d(x + at[0], z + at[2]));
            break; // one block in a column is enough
          }
        }
        expect(closest).toBeGreaterThanOrEqual(REACH);
      });
    });
  }
});

describe('Quick Duel map vote (owner 2026-12-17: "instead of banning maps u vote", a draw is random)', () => {
  const r = (v: number) => () => v;
  const rolls = Array.from({ length: 40 }, (_, i) => i / 40);
  it('the same vote is played, even if they just played it', () => {
    for (const v of rolls) expect(voteMap(['krakens_cove', 'krakens_cove'], ['krakens_cove', ''], r(v))).toEqual({ map: 'krakens_cove', how: 'both' });
  });
  it('one vote decides when the other takes any map', () => {
    for (const v of rolls) {
      expect(voteMap(['frost_fair', null], [], r(v))).toEqual({ map: 'frost_fair', how: 'one' });
      expect(voteMap([null, 'dragons_rest'], [], r(v))).toEqual({ map: 'dragons_rest', how: 'one' });
    }
  });
  it('a draw is one of the two, each as often as the other', () => {
    const got = rolls.map((v) => voteMap(['petal_garden', 'broadside'], [], r(v)));
    expect(got.every((g) => g.how === 'draw')).toBe(true);
    expect(got.filter((g) => g.map === 'petal_garden')).toHaveLength(20);
    expect(got.filter((g) => g.map === 'broadside')).toHaveLength(20);
  });
  it('no votes: any arena, but not the one either just played', () => {
    const got = rolls.map((v) => voteMap([null, null], ['petal_garden', 'sky_dojo'], r(v)));
    expect(got.every((g) => g.how === 'none' && ARENAS.includes(g.map))).toBe(true);
    expect(got.some((g) => g.map === 'petal_garden' || g.map === 'sky_dojo')).toBe(false);
    expect(new Set(got.map((g) => g.map)).size).toBe(ARENAS.length - 2);
  });
  it('a vote for something that is no arena counts as any map', () => {
    expect(voteMap(['nope', 'colosseum'], [], r(0.9))).toEqual({ map: 'colosseum', how: 'one' });
  });
});

describe('arenas for Sumo (2026-12-23)', () => {
  it('there are two, only for that kit, and that kit only there', () => {
    expect(mapsFor('duel', 'sumo')).toEqual(SUMO_MAPS);
    expect(mapsFor('duel', 'sword')).toEqual(ARENAS);
    expect(mapsFor('duel')).toEqual(ARENAS);
    for (const id of SUMO_MAPS) {
      expect(ARENAS).not.toContain(id);
      expect(MAPS[id]!().id).toBe(id);
    }
    expect(voteMap(['petal_garden', null], ['thunder_drum'], () => 0, SUMO_MAPS)).toEqual({ map: 'pizza_night', how: 'none' });
  });
  for (const id of SUMO_MAPS) describe(id, () => {
    const m = MAPS[id]!(), w = m.world, [a, b] = m.spawns;
    const floor = walkable(w, [Math.floor(a.x), a.y, Math.floor(a.z)]);
    it('is identical after a 180 degree turn', () => {
      let diff = 0;
      for (let y = 0; y < w.sy; y++) for (let z = 0; z < w.sz; z++) for (let x = 0; x < w.sx; x++) if (w.get(x, y, z) !== w.get(w.sx - 1 - x, y, w.sz - 1 - z)) diff++;
      expect(diff).toBe(0);
      expect([a.x + b.x, a.z + b.z]).toEqual([w.sx, w.sz]);
    });
    it('is one flat ring that both start on, near each other', () => {
      expect(Math.hypot(a.x - b.x, a.z - b.z)).toBe(9);
      expect(floor.every(([, y]) => y === a.y)).toBe(true);
      expect(floor.some(([x, , z]) => x === Math.floor(b.x) && z === Math.floor(b.z))).toBe(true);
      expect(floor.length).toBeGreaterThan(200);
      expect(floor.length).toBeLessThan(320);
    });
    it('whoever is off the ring is out: nothing else to stand on above the void line', () => {
      const on = new Set(floor.map(([x, , z]) => `${x},${z}`)), bad: string[] = [];
      for (let x = 0; x < w.sx; x++) for (let z = 0; z < w.sz; z++) for (let y = Math.ceil(m.voidY); y < w.sy - 1; y++) {
        if (standable(w, x, y, z) && !(on.has(`${x},${z}`) && y === a.y)) bad.push(`${x},${y},${z}`);
      }
      expect(bad.slice(0, 5)).toEqual([]);
    });
  });
});

describe('arenas for Capture the Flag and BedWars (stage 7)', () => {
  const near = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
  /** Team cloth and toy bricks come in four colors: the same block for this. */
  const plain = (b: number) => (([Block.WoolRed, Block.WoolGreen, Block.WoolYellow] as number[]).includes(b) ? Block.WoolBlue : ([Block.BrickRed, Block.BrickGreen, Block.BrickYellow] as number[]).includes(b) ? Block.BrickBlue : b);
  it('there are two for each, none shared with the duels', () => {
    expect([...FLAG_MAPS, ...BED_MAPS]).toHaveLength(4);
    for (const id of [...FLAG_MAPS, ...BED_MAPS]) {
      expect(ARENAS).not.toContain(id);
      expect(MAPS[id]!().id).toBe(id);
    }
  });
  for (const id of [...FLAG_MAPS, ...BED_MAPS]) describe(id, () => {
    const m = MAPS[id]!(), w = m.world, four = BED_MAPS.includes(id), B = m.bases!;
    it('is the same for every team, but for the colors', () => {
      let diff = 0;
      for (let y = 0; y < w.sy; y++) for (let z = 0; z < w.sz; z++) for (let x = 0; x < w.sx; x++) {
        const b = plain(w.get(x, y, z));
        if (b !== plain(w.get(w.sx - 1 - x, y, w.sz - 1 - z)) || (four && b !== plain(w.get(w.sz - 1 - z, y, x)))) diff++;
      }
      expect(diff).toBe(0);
      expect(B).toHaveLength(four ? 4 : 2);
      const c = { x: w.sx / 2, z: w.sz / 2 };
      for (const b of B) b.spawns.forEach((s, k) => expect(near(s, c)).toBeCloseTo(near(B[0]!.spawns[k]!, c), 5));
    });
    it('everybody starts and comes back on dry ground, looking into the arena, not on top of each other', () => {
      for (const b of B) {
        expect(b.spawns.length).toBeGreaterThanOrEqual(four ? 3 : 6);
        for (const s of b.spawns) {
          expect(standable(w, Math.floor(s.x), s.y, Math.floor(s.z)), `${s.x},${s.y},${s.z}`).toBe(true);
          expect(Block.JumpPad === w.get(Math.floor(s.x), s.y - 1, Math.floor(s.z))).toBe(false);
        }
        for (let i = 0; i < b.spawns.length; i++) for (let j = 0; j < i; j++) expect(near(b.spawns[i]!, b.spawns[j]!)).toBeGreaterThan(1.9);
      }
    });
    it('each team has its color', () => {
      const wool = [Block.WoolBlue, Block.WoolRed, Block.WoolGreen, Block.WoolYellow];
      B.forEach((b, i) => {
        const s = b.spawns[0]!;
        let mine = 0;
        for (let x = -14; x <= 14; x++) for (let z = -14; z <= 14; z++) for (let y = 0; y < 26; y++) if (w.get(Math.floor(s.x) + x, s.y + y - 1, Math.floor(s.z) + z) === wool[i]) mine++;
        expect(mine).toBeGreaterThan(30);
      });
    });
    if (!four) {
      it('you can walk from every start to both flags', () => {
        const s = B[0]!.spawns[0]!, all = walkable(w, [Math.floor(s.x), s.y, Math.floor(s.z)]), has = (p: { x: number; y: number; z: number }) => all.some(([x, y, z]) => x === Math.floor(p.x) && z === Math.floor(p.z) && Math.abs(y - p.y) <= 0.01);
        for (const b of B) {
          expect(has(b.flag!), 'flag').toBe(true);
          for (const p of b.spawns) expect(has(p), 'start').toBe(true);
        }
        expect(near(B[0]!.flag!, B[1]!.flag!)).toBeGreaterThan(60);
      });
    } else {
      it('islands lie apart, near enough to bridge; the bed stands on the ground; gems lie on the ground', () => {
        const s = B[0]!.spawns[0]!, home = walkable(w, [Math.floor(s.x), s.y, Math.floor(s.z)]), at = new Set(home.map(([x, , z]) => x * 1000 + z));
        for (const o of B.slice(1)) expect(at.has(Math.floor(o.spawns[0]!.x) * 1000 + Math.floor(o.spawns[0]!.z))).toBe(false);
        for (const b of B) {
          const d = b.bed!;
          for (const [x, z] of [[d.x, d.z], [d.x + d.dx, d.z + d.dz]] as const) expect(standable(w, x, d.y, z)).toBe(true);
          for (const p of b.spawns) expect(near(p, { x: d.x, z: d.z })).toBeGreaterThan(2.2);
        }
        for (const p of m.gems!) expect(standable(w, Math.floor(p.x), p.y, Math.floor(p.z)), `gem ${p.x},${p.z}`).toBe(true);
        expect(m.gems!.length).toBe(4);
      });
    }
    it('pads throw you somewhere safe, and the way they are meant to', () => {
      expect(w.pads.size).toBe({ twin_castles: 4, big_top: 6 }[id] ?? 0);
      for (const cell of w.pads.keys()) {
        const [x, y, z] = w.coords(cell), p = spawnPlayer('sword', { x: x + 0.5, y: y + 1, z: z + 0.5, yaw: 0 });
        let hurt = 0, top = 0, flown = 0;
        for (let t = 0; t < 90; t++) {
          const r = moveSelf(w, p, { ...IDLE, yaw: 0 }, false);
          hurt = Math.max(hurt, r.fallDamage);
          top = Math.max(top, p.y - y);
          // Straight up: it catches you again and again until you steer away.
          if (r.launched && ++flown === 2) break;
          if (flown && p.onGround && t > 8) break;
        }
        const straight = w.pads.get(cell)![0] === 0 && w.pads.get(cell)![2] === 0;
        expect(straight ? flown === 2 : p.onGround, `pad ${x},${z} lands`).toBe(true);
        expect(hurt).toBe(0);
        expect(top, `pad ${x},${z} throws up`).toBeGreaterThan(6);
        if (!straight) expect(Math.abs(p.z - z), `pad ${x},${z} throws far`).toBeGreaterThan(11);
      }
    });
  });
});
