/** Matches of more than two (stage 6): places, sides, rounds, the ring, pickups, what goes over the net. */
import { describe, expect, it } from 'vitest';
import { ARENAS, SINKING_MAPS, groupMaps, mapOf, mostVotes } from '../src/world/maps.ts';
import { isSolidBlock } from '../src/world/world.ts';
import { Duel, type DuelEvent } from '../src/sim/duel.ts';
import { MODES, PICKUPS, RING, mvpPoints, sidesOf, type ModeId } from '../src/config/modes.ts';
import { circleSpots, floorReach, pickupSpots, teamSpots } from '../src/sim/spots.ts';
import { Ring } from '../src/sim/ring.ts';
import { Reader, readSnap, writeSnap, S2C, type Snapshot } from '../src/net/protocol.ts';
import type { DuelInput } from '../src/sim/duel.ts';
import type { KitId } from '../src/config/game.ts';

const IDS: string[] = [...ARENAS, ...SINKING_MAPS];
const far = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
const make = (mode: ModeId, n: number, kit: KitId = 'sword', map = 'kickoff') => new Duel(mapOf(map), kit, 7, undefined, { mode, sides: sidesOf(mode, n) });
/** Let the ring come in to `r` blocks with nobody dying of it. */
function ringTo(d: Duel, r: number): void {
  d.mods.who.forEach((w) => { w.god = true; });
  d.ring!.hurry();
  for (let i = 0; d.ring!.r > r && i < 6000; i++) d.step([]);
  d.mods.who.forEach((w) => { w.god = false; });
}
/** Past the countdown, everybody's spawn protection gone. */
function fight(d: Duel): Duel {
  for (let i = 0; d.phase !== 'fight' && i < 200; i++) d.step([]);
  d.players.forEach((p) => { p.protectedTicks = 0; });
  d.events.length = 0;
  return d;
}
const press = (d: Duel, a: number, target: number, o: Partial<DuelInput> = {}): DuelInput => ({ forward: 0, strafe: 0, jump: false, sneak: false, sprintKey: false, yaw: d.players[a]!.yaw, pitch: 0, slot: 0, attack: true, attackHeld: false, use: false, swap: false, potion: false, target, viewTick: d.tick, ...o });
/** Put players next to each other on flat ground: `at` is [x, z] from the middle of Kickoff's pitch, away from the ball. */
function place(d: Duel, at: Record<number, [number, number, number?]>): void {
  const s = d.players[0]!, cx = d.world.sx / 2 + 14, cz = d.world.sz / 2;
  for (const [i, [x, z, yaw]] of Object.entries(at)) Object.assign(d.players[+i]!, { x: cx + x, z: cz + z, y: s.y, yaw: yaw ?? 0, pitch: 0, vx: 0, vy: 0, vz: 0, attackTicker: 100, onGround: true });
  for (let i = 0; i < 3; i++) d.step([]);
}

describe('where everybody starts', () => {
  it.each(IDS)('%s has room for every team fight', (id) => {
    const m = mapOf(id);
    for (const per of [2, 3]) {
      const p = teamSpots(m, per);
      expect(p.length).toBe(per * 2);
      for (const s of p) {
        expect(isSolidBlock(m.world.get(Math.floor(s.x), s.y - 1, Math.floor(s.z)))).toBe(true);
        expect(isSolidBlock(m.world.get(Math.floor(s.x), s.y, Math.floor(s.z))) || isSolidBlock(m.world.get(Math.floor(s.x), s.y + 1, Math.floor(s.z)))).toBe(false);
      }
      for (let i = 0; i < p.length; i++) for (let j = 0; j < i; j++) expect(far(p[i]!, p[j]!), `${i} and ${j} of ${per}v${per}`).toBeGreaterThan(1.4);
      // Neither team is nearer to the other's players.
      for (let i = 0; i < per; i++) expect(far(p[i]!, { x: m.world.sx / 2, z: m.world.sz / 2 })).toBeCloseTo(far(p[i + per]!, { x: m.world.sx / 2, z: m.world.sz / 2 }), 5);
    }
  });
  it.each(IDS)('%s has room for four to twelve in a circle, and for six pickups', (id) => {
    const m = mapOf(id), c = { x: m.world.sx / 2, z: m.world.sz / 2 };
    for (const n of [4, 5, 8, 12]) {
      const p = circleSpots(m, n);
      expect(p.length).toBe(n);
      let near = 99;
      for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) near = Math.min(near, far(p[i]!, p[j]!));
      expect(near, `${n} players: the two nearest`).toBeGreaterThan(n === 12 ? 4.5 : 6);
      for (const s of p) expect(isSolidBlock(m.world.get(Math.floor(s.x), s.y - 1, Math.floor(s.z)))).toBe(true);
    }
    const k = pickupSpots(m);
    expect(k.length).toBe(6);
    for (const kind of PICKUPS.order) {
      const [a, b] = k.filter((q) => q.kind === kind);
      expect(far(a!, c)).toBeCloseTo(far(b!, c), 5);
    }
    expect(floorReach(m)).toBeGreaterThan(18);
  });
});

describe('the vote', () => {
  it('offers three different arenas, none just played, and one that sinks for last one standing only', () => {
    for (let k = 0; k < 40; k++) {
      const team = groupMaps('team2', ['kickoff', 'pinball'], Math.random), last = groupMaps('last', ['kickoff'], Math.random);
      for (const l of [team, last]) expect(new Set(l).size).toBe(3);
      expect(team.some((m) => SINKING_MAPS.includes(m) || m === 'kickoff' || m === 'pinball')).toBe(false);
      expect(last.filter((m) => SINKING_MAPS.includes(m)).length).toBe(1);
    }
  });
  it('most votes win, a tie is settled among the tied, no votes: any of them', () => {
    expect(mostVotes(['a', 'b', 'b', null], ['a', 'b', 'c'], Math.random)).toEqual({ pick: 'b', how: 'most' });
    for (let k = 0; k < 20; k++) expect(['a', 'c']).toContain(mostVotes(['a', 'c'], ['a', 'b', 'c'], Math.random).pick);
    expect(mostVotes([null, null], ['a', 'b', 'c'], () => 0.99)).toEqual({ pick: 'c', how: 'none' });
  });
});

describe('sides', () => {
  it('two teams, or everybody for themselves', () => {
    expect(sidesOf('duel', 2)).toEqual([0, 1]);
    expect(sidesOf('team2', 4)).toEqual([0, 0, 1, 1]);
    expect(sidesOf('team3', 6)).toEqual([0, 0, 0, 1, 1, 1]);
    expect(sidesOf('last', 5)).toEqual([0, 1, 2, 3, 4]);
  });
  it('friendly fire is off: a team mate in the way takes nothing, the other team does', () => {
    const d = fight(make('team2', 4));
    place(d, { 0: [0, 0], 1: [0, 2], 2: [6, 0], 3: [6, 4] });
    d.step([press(d, 0, 1)]);
    expect(d.players[1]!.health).toBe(20);
    place(d, { 0: [0, 0], 1: [10, 10], 2: [0, 2] });
    d.step([press(d, 0, 2)]);
    expect(d.players[2]!.health).toBeLessThan(20);
  });
  it("a sword's sweep takes 1 from the others beside who was hit, never from a team mate", () => {
    const d = fight(make('team3', 6));
    place(d, { 0: [0, 0], 1: [1, 2], 2: [20, 12], 3: [0, 2], 4: [-1, 2.2], 5: [-6, 2] });
    d.step([press(d, 0, 3)]);
    const hits = d.events.filter((e): e is DuelEvent & { t: 'hit' } => e.t === 'hit');
    expect(hits.map((h) => h.v)).toEqual([3, 4]);
    expect(d.players[4]!.health).toBeGreaterThan(18.9);
    expect(d.players[4]!.health).toBeLessThan(20);
    expect(d.players[1]!.health).toBe(20);
  });
  it('arrows fly past a team mate and hit the other team', () => {
    const d = fight(make('team2', 4, 'uhc'));
    place(d, { 0: [0, 0], 1: [0, 3], 2: [0, 8], 3: [12, 8] });
    const bow = d.players[0]!.inv.findIndex((s) => s.id === 'bow');
    expect(bow).toBeGreaterThanOrEqual(0);
    for (let i = 0; i < 26; i++) d.step([press(d, 0, -1, { attack: false, use: true, slot: bow, pitch: -2 })]);
    d.events.length = 0;
    for (let i = 0; i < 20; i++) d.step([press(d, 0, -1, { attack: false, slot: bow, pitch: -2 })]);
    const hit = d.events.find((e) => e.t === 'hit');
    expect(hit && 'v' in hit ? hit.v : -1).toBe(2);
    expect(d.players[1]!.health).toBe(20);
  });
});

describe('mace, crystals and potions among many', () => {
  it('a mace smash throws the other players near by away and up, not a team mate', () => {
    const d = fight(make('team3', 6, 'mace_spear'));
    place(d, { 0: [0, 0], 1: [1.6, 2.6], 2: [22, 0], 3: [0, 2], 4: [-1.6, 2.6], 5: [-14, 0] });
    const mace = d.players[0]!.inv.findIndex((s) => s.id === 'mace');
    d.step([press(d, 0, -1, { attack: false, slot: mace })]);
    for (let i = 0; i < 30; i++) d.step([press(d, 0, -1, { attack: false, slot: mace })]);
    Object.assign(d.players[0]!, { y: d.players[3]!.y + 1.6, fallDistance: 4, onGround: false, vy: -0.6, yaw: 0, pitch: 45, attackTicker: 100 });
    d.events.length = 0;
    d.step([press(d, 0, 3, { slot: mace, pitch: 45 })]);
    expect(d.events.some((e) => e.t === 'hit' && e.smash)).toBe(true);
    expect(d.players[4]!.vy).toBeGreaterThan(0.2);
    expect(d.players[4]!.vx).toBeLessThan(-0.1);
    expect(d.players[1]!.vx).toBe(0);
    expect(d.players[1]!.health).toBe(20);
  });
  it('a crystal hurts the one who set it off and the other team, never a team mate', () => {
    const d = fight(make('team2', 4, 'crystal'));
    place(d, { 0: [0, 0], 1: [2, 2], 2: [-2, 2], 3: [16, 16] });
    const at = d.players[0]!;
    d.crystals.push({ id: 77, x: at.x, y: at.y, z: at.z + 2, age: 20, owner: 0 } as (typeof d.crystals)[number]);
    d.step([press(d, 0, -1, { pitch: 20 })]);
    expect(d.crystals.length).toBe(0);
    expect(d.players[1]!.health).toBe(20);
    expect(d.players[2]!.health).toBeLessThan(20);
    expect(d.players[0]!.health).toBeLessThan(20);
  });
});

describe('rounds', () => {
  it('a team fight round ends when a whole team is out; the one who is out stays out until then', () => {
    const d = fight(make('team2', 4));
    d.strike(2);
    d.step([]);
    expect(d.phase).toBe('fight');
    expect(d.players[2]!.alive).toBe(false);
    d.strike(3);
    d.step([]);
    expect(d.phase).toBe('roundEnd');
    expect(d.score).toEqual([1, 0]);
    expect(d.stats.map((s) => s.roundsWon)).toEqual([1, 1, 0, 0]);
    for (let i = 0; d.phase === 'roundEnd' && i < 400; i++) d.step([]);
    expect(d.phase).toBe('countdown');
    expect(d.players.every((p) => p.alive && p.health === 20)).toBe(true);
  });
  it('team fights go to 3, last one standing to 2', () => {
    for (const [mode, n, to] of [['team2', 4, 3], ['last', 6, 2]] as const) {
      const d = make(mode, n), sides = sidesOf(mode, n);
      let guard = 0;
      while (d.phase !== 'matchEnd' && guard++ < 4000) {
        if (d.phase === 'fight') sides.forEach((s, i) => { if (s !== 1) d.strike(i); });
        d.step([]);
      }
      expect(d.phase).toBe('matchEnd');
      expect(d.winner).toBe(1);
      expect(d.score[1]).toBe(to);
      expect(MODES[mode].firstTo).toBe(to);
    }
  });
  it('knockouts and help are counted', () => {
    const d = fight(make('team2', 4));
    place(d, { 0: [0, 0], 1: [1.5, 3.5, 135], 2: [0, 2], 3: [18, 18] });
    d.step([press(d, 0, 2)]);
    for (let i = 0; i < 25; i++) d.step([]);
    place(d, { 0: [-9, 0], 1: [0, 0], 2: [0, 2] });
    d.players[2]!.health = 1;
    d.step([null, press(d, 1, 2)]);
    expect(d.players[2]!.alive).toBe(false);
    expect(d.stats.map((s) => [s.kills, s.deaths, s.assists])).toEqual([[0, 0, 1], [1, 0, 0], [0, 1, 0], [0, 0, 0]]);
    expect(mvpPoints({ damageDealt: 12.4, kills: 2, assists: 1 })).toBe(37);
  });
  it('someone who gives up loses for their side', () => {
    const d = fight(make('team2', 4));
    d.forfeit(3);
    expect(d.winner).toBe(0);
  });
});

describe('the ring', () => {
  it('waits, closes in, waits again and closes completely', () => {
    const plan = MODES.last.ring, r = new Ring(plan, 40), all = plan.reduce((a, s) => a + s.wait + s.over, 0);
    let last = 41, t = 0;
    for (; t < all; t++) {
      r.tick();
      expect(r.r).toBeLessThanOrEqual(last);
      last = r.r;
      if (t === plan[0]!.wait - 1) expect(r.r).toBe(40);
      if (t === plan[0]!.wait + plan[0]!.over) expect(r.r).toBeCloseTo(40 * plan[0]!.to, 5);
    }
    expect(r.r).toBe(0);
  });
  it('a team fight has three minutes before it starts', () => {
    const r = new Ring(MODES.team3.ring, 40);
    for (let i = 0; i < 180 * 20; i++) r.tick();
    expect(r.r).toBe(40);
    r.tick();
    expect(r.r).toBeLessThan(40);
  });
  it('outside it you lose health, armor or not, and a round always ends', () => {
    const d = fight(make('last', 4, 'axe_shield'));
    ringTo(d, 20);
    place(d, { 0: [-14 + 30, 0], 1: [-14, 6], 2: [-14, -6], 3: [-14, 10] });
    const hp = d.players[0]!.health;
    for (let i = 0; i < RING.every; i++) d.step([]);
    expect(d.players[0]!.health).toBe(hp - RING.damage);
    let g = 0;
    while (d.phase === 'fight' && g++ < 5000) d.step([]);
    expect(d.phase).not.toBe('fight');
  });
  it('the ground of a sinking arena goes under behind it, and is whole again in the next round', () => {
    const m = { ...mapOf('kickoff'), sinks: 1 };
    const d = fight(new Duel(m, 'sword', 3, undefined, { mode: 'last', sides: sidesOf('last', 4) }));
    const x = d.world.sx / 2 + 30, y = d.players[0]!.y - 1, z = d.world.sz / 2;
    expect(isSolidBlock(d.world.get(Math.floor(x), y, Math.floor(z)))).toBe(true);
    ringTo(d, 20);
    expect(d.world.get(Math.floor(x), y, Math.floor(z))).toBe(0);
    d.events.length = 0;
    d.restartRound();
    expect(isSolidBlock(d.world.get(Math.floor(x), y, Math.floor(z)))).toBe(true);
    expect(d.events.some((e) => e.t === 'blocks' && e.whole)).toBe(true);
  });
});

describe('pickups', () => {
  it('lie there from the start, go to whoever walks onto them, and come back', () => {
    const d = fight(make('last', 4));
    for (let i = 0; i <= PICKUPS.first; i++) d.step([]);
    const k = d.pickups.findIndex((p) => p.kind === 'heal'), at = d.pickups[k]!;
    expect(at.wait).toBe(0);
    d.players[2]!.health = 8;
    d.events.length = 0;
    Object.assign(d.players[2]!, { x: at.x, y: at.y, z: at.z });
    d.step([]);
    expect(d.players[2]!.health).toBe(8 + PICKUPS.heal);
    expect(d.events.some((e) => e.t === 'pick' && e.p === 2 && e.i === k)).toBe(true);
    expect(at.wait).toBe(PICKUPS.back);
  });
  it('wind charges and apples go into a free place in the hotbar', () => {
    const d = fight(make('last', 4));
    for (let i = 0; i <= PICKUPS.first; i++) d.step([]);
    for (const kind of ['wind', 'apple'] as const) {
      const at = d.pickups.find((p) => p.kind === kind && p.wait === 0)!;
      Object.assign(d.players[1]!, { x: at.x, y: at.y, z: at.z });
      d.step([]);
    }
    const has = (id: string) => [...d.players[1]!.inv, d.players[1]!.off].filter((s) => s.id === id).reduce((a, s) => a + s.n, 0);
    expect([has('wind_charge'), has('golden_apple')]).toEqual([2, 1]);
  });
});

describe('over the net', () => {
  it('twelve players fit in a small message, and nobody is told what the others carry', () => {
    const d = fight(make('last', 12, 'smp'));
    const snap: Snapshot = { tick: d.tick, phase: d.phase, phaseTicks: d.phaseTicks, round: 1, score: [...d.score], ack: 9, provisional: false, players: d.players, projectiles: [], crystals: [], ring: d.ring!.view, there: 5 };
    const buf = writeSnap(snap, 3);
    expect(buf.byteLength).toBeLessThan(760);
    const r = new Reader(buf);
    expect(r.u8()).toBe(S2C.Snap);
    const s = readSnap(r);
    expect(s.score.length).toBe(12);
    expect(s.ring!.r).toBeCloseTo(d.ring!.r, 3);
    expect(s.there).toBe(5);
    expect(s.players[3]!.inv).toEqual(d.players[3]!.inv);
    expect(s.players[4]!.inv.filter((x) => x.id).length).toBe(1);
    for (let i = 0; i < 12; i++) {
      expect(s.players[i]!.x).toBeCloseTo(d.players[i]!.x, 4);
      expect(s.players[i]!.health).toBeCloseTo(d.players[i]!.health, 2);
      expect(s.players[i]!.pitch).toBeCloseTo(d.players[i]!.pitch, 2);
    }
  });
});
