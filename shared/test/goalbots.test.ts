/** Whole matches of Capture the Flag and BedWars between bots (stage 7): they end, things happen, nobody hangs about. */
import { describe, expect, it } from 'vitest';
import { BED_MAPS, FLAG_MAPS, mapOf } from '../src/world/maps.ts';
import { Duel, type DuelEvent } from '../src/sim/duel.ts';
import { Bot } from '../src/bot/bot.ts';
import { pickBots } from '../src/bot/roster.ts';
import { sidesOf, type ModeId } from '../src/config/modes.ts';
import { fieldTo, followField, groundCell } from '../src/bot/nav.ts';
import { islesOf } from '../src/bot/isles.ts';

function play(map: string, mode: ModeId, n: number, teams: number, level: number, seed: number): { d: Duel; seen: DuelEvent[]; idle: number } {
  const named = pickBots(n, level, seed), d = new Duel(mapOf(map), mode === 'ctf' ? named.map((b) => b.kit) : 'bed', seed, undefined, { mode, sides: sidesOf(mode, n, teams) });
  const bots = named.map((b, i) => new Bot(i, b.level, seed * 31 + i, b.style)), seen: DuelEvent[] = [], at = d.players.map((p) => ({ x: p.x, z: p.z, t: 0 }));
  let idle = 0;
  for (const b of bots) b.crew = bots;
  while (d.phase !== 'matchEnd' && d.tick < 22000) {
    d.step(bots.map((b) => b.think(d)));
    seen.push(...d.drain());
    d.players.forEach((p, i) => { const l = at[i]!; if (!p.alive || Math.hypot(p.x - l.x, p.z - l.z) > 2) Object.assign(l, { x: p.x, z: p.z, t: d.tick }); else if (d.tick - l.t === 1200) idle++; });
  }
  return { d, seen, idle };
}
const count = (l: DuelEvent[], f: (e: DuelEvent) => boolean) => l.filter(f).length;

describe('capture the flag', () => {
  it.each(FLAG_MAPS)('%s: every place on the ground knows its way to both flags', (id) => {
    const m = mapOf(id);
    for (const b of m.bases!) {
      const f = b.flag!, field = fieldTo(m.world, [Math.floor(f.x), f.y, Math.floor(f.z)]);
      for (const o of m.bases!) for (const s of o.spawns) {
        let a = groundCell(m.world, s.x, s.y, s.z)!, k = 0;
        for (; k < 400; k++) {
          const r = followField(field, a, 1);
          if (!r || r.length < 2) break;
          a = r[1]!;
        }
        expect(Math.hypot(a[0] + 0.5 - f.x, a[2] + 0.5 - f.z)).toBeLessThan(1.5);
      }
    }
  });
  it.each([['twin_castles', 8, 1, 3], ['big_top', 6, 2, 14], ['big_top', 4, 0, 4], ['twin_castles', 12, 2, 18]] as const)('%s, %i bots of level %i: flags are taken and brought home', (map, n, level, seed) => {
    const { d, seen, idle } = play(map, 'ctf', n, 2, level, seed);
    expect(d.phase).toBe('matchEnd');
    expect(d.winner).toBeGreaterThanOrEqual(0);
    expect(count(seen, (e) => e.t === 'flag' && e.what === 'captured')).toBeGreaterThan(0);
    expect(count(seen, (e) => e.t === 'back')).toBeGreaterThan(3);
    expect(idle).toBe(0);
  }, 30000);
});

describe('bedwars', () => {
  it.each(BED_MAPS)('%s: islands are found, and every one can be reached by bridges', (id) => {
    const m = mapOf(id), i = islesOf(m.world, m.bases![0]!.spawns[0]!.y);
    const homes = m.bases!.map((b) => i.at(b.spawns[0]!.x, b.spawns[0]!.z)), mid = i.at(m.gems![0]!.x, m.gems![0]!.z);
    expect(new Set([...homes, mid]).size).toBe(5);
    for (const a of homes) for (const b of [...homes, mid]) if (a !== b) {
      const way = i.way(m.world, a, b, 0)!;
      expect(way.length).toBeGreaterThan(0);
      expect(Math.max(...way.map((l) => l.gap))).toBeLessThan(24);
    }
  });
  it.each([['sky_archipelago', 'bedquick', 8, 4, 1, 1], ['bath_time', 'bedquick', 6, 3, 0, 11], ['bath_time', 'bedfull', 8, 4, 1, 6], ['sky_archipelago', 'bedquick', 4, 2, 2, 7]] as const)('%s, %s, %i bots in %i teams of level %i: beds are broken and one team is left', (map, mode, n, teams, level, seed) => {
    const { d, seen, idle } = play(map, mode, n, teams, level, seed);
    expect(d.phase).toBe('matchEnd');
    expect(d.winner).toBeGreaterThanOrEqual(0);
    expect(d.tick / 20).toBeLessThan(mode === 'bedquick' ? 500 : 930);
    const bought = seen.flatMap((e) => (e.t === 'bought' ? [e.id] : []));
    for (const id of ['wool', 'sword', 'armor']) expect(bought).toContain(id);
    expect(count(seen, (e) => e.t === 'death' && !!e.final)).toBeGreaterThan(0);
    expect(count(seen, (e) => e.t === 'gem') + count(seen, (e) => e.t === 'bed')).toBeGreaterThan(0);
    expect(idle).toBeLessThan(3);
  }, 40000);
});
