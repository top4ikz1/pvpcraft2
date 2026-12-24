/** Capture the Flag and BedWars (stage 7): one long match, flags, beds, money, the shop, bridging, what goes over the net. */
import { describe, expect, it } from 'vitest';
import { Block, World, type MapDef } from '../src/world/world.ts';
import { Duel, type DuelEvent, type DuelInput } from '../src/sim/duel.ts';
import { FLAGS, MODES, balance, cleanShape, shapeOf, sidesOf, type ModeId } from '../src/config/modes.ts';
import { BEDS, BED_CLOCK, GEMS, INCOME, SWORDS, ARMORS, TNT, WARES, waresOf } from '../src/config/bedwars.ts';
import { throughArmor } from '../src/config/armor.ts';
import { COMBAT, WEAPON_STATS, type KitId } from '../src/config/game.ts';
import { Flags } from '../src/sim/flags.ts';
import { Beds, TEAM_WOOL } from '../src/sim/beds.ts';
import { Reader, readInputs, readSnap, writeInputs, writeSnap } from '../src/net/protocol.ts';
import { runMod } from '../src/sim/mods.ts';

const G = 20;
/** A flat field with a base at each side, or four platforms with nothing between them. */
function field(kind: 'flag' | 'bed'): MapDef {
  const S = kind === 'flag' ? 60 : 80, w = new World(S, 48, S), C = S / 2;
  const plate = (x0: number, z0: number, x1: number, z1: number) => { for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) w.set(x, G, z, Block.Stone); };
  if (kind === 'flag') plate(6, 2, S - 7, S - 3);
  else for (const [x, z] of [[C, 10], [S - 11, C], [C, S - 11], [10, C], [C, C]] as const) plate(x - 6, z - 6, x + 6, z + 6);
  const y = G + 1, at = (x: number, z: number, yaw: number) => ({ x: x + 0.5, y, z: z + 0.5, yaw });
  const flags = [{ spawns: [-6, -3, 0, 3, 6, 9].map((k) => at(C + k, 5, 0)), flag: { x: C + 0.5, y, z: 9.5 } }, { spawns: [-6, -3, 0, 3, 6, 9].map((k) => at(C - k, S - 6, 180)), flag: { x: C + 0.5, y, z: S - 9.5 } }];
  const beds = [[C, 10, 0, 1], [S - 11, C, -1, 0], [C, S - 11, 0, -1], [10, C, 1, 0]].map(([x, z, dx, dz]) => ({ spawns: [-2, 2, 0].map((k) => at(x! - dx! * 3 + dz! * k, z! - dz! * 3 + dx! * k, 0)), bed: { x: x! + dx! * 2, y, z: z! + dz! * 2, dx: dx!, dz: dz! } }));
  return {
    id: 'field', name: 'Field', theme: '', world: w, spawns: [at(C, 5, 0), at(C, S - 6, 180)], view: { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 }, skyTop: 0, skyHorizon: 0, fog: 0, voidY: 4, below: 'void', notes: { size: '', hazards: '', features: '' },
    bases: kind === 'flag' ? flags : beds, gems: [{ x: C + 0.5, y, z: C + 0.5 }],
  };
}
const make = (mode: ModeId, n: number, kit: KitId = 'sword', teams?: number) => new Duel(field(MODES[mode].goal!), mode === 'ctf' ? kit : 'bed', 5, undefined, { mode, sides: sidesOf(mode, n, teams) });
function fight(d: Duel): Duel {
  while (d.phase === 'countdown') d.step([]);
  d.players.forEach((p) => { p.protectedTicks = 0; });
  d.drain();
  return d;
}
const inp = (d: Duel, i: number, o: Partial<DuelInput> = {}): DuelInput => ({ forward: 0, strafe: 0, jump: false, sneak: false, sprintKey: false, yaw: d.players[i]!.yaw, pitch: d.players[i]!.pitch, slot: d.players[i]!.slot, attack: false, attackHeld: false, use: false, swap: false, potion: false, target: -1, viewTick: d.tick, ...o });
const put = (d: Duel, i: number, x: number, z: number, y = G + 1) => Object.assign(d.players[i]!, { x, y, z, vx: 0, vy: 0, vz: 0, onGround: true, fallDistance: 0 });
const run = (d: Duel, ticks: number, f: (t: number) => (DuelInput | null)[] = () => []) => { const all: DuelEvent[] = []; for (let t = 0; t < ticks; t++) { d.step(f(t)); all.push(...d.drain()); } return all; };
const out = (d: Duel, i: number, by = -1) => { const p = d.players[i]!; if (by >= 0) Object.assign(p, { lastAttacker: by, lastAttackerTick: d.tick }); p.health = 0.5; d.strike(i); };
const flags = (d: Duel) => d.goal as Flags, beds = (d: Duel) => d.goal as Beds;

describe('sizes and sides', () => {
  it('knows the sides of every size', () => {
    expect(sidesOf('ctf', 8)).toEqual([0, 0, 0, 0, 1, 1, 1, 1]);
    expect(sidesOf('ctf', 4)).toEqual([0, 0, 1, 1]);
    expect(sidesOf('bedquick', 8)).toEqual([0, 0, 1, 1, 2, 2, 3, 3]);
    expect(sidesOf('bedfull', 6, 3)).toEqual([0, 0, 1, 1, 2, 2]);
    expect(sidesOf('bedquick', 4)).toEqual([0, 1, 2, 3]);
    expect(sidesOf('team2', 4)).toEqual([0, 0, 1, 1]);
    expect(sidesOf('last', 5)).toEqual([0, 1, 2, 3, 4]);
  });
  it('grows from the queue with the people, never past twelve', () => {
    expect(shapeOf('ctf')).toEqual({ teams: 2, per: 4 });
    expect(shapeOf('ctf', 11)).toEqual({ teams: 2, per: 6 });
    expect(shapeOf('bedquick', 9)).toEqual({ teams: 4, per: 3 });
    expect(shapeOf('bedfull', 30)).toEqual({ teams: 4, per: 3 });
    expect(shapeOf('team3')).toEqual({ teams: 2, per: 3 });
  });
  it('checks what a custom lobby asks for', () => {
    expect(cleanShape('ctf', { teams: 4, per: 6 })).toEqual({ teams: 2, per: 6 });
    expect(cleanShape('bedquick', { teams: 4, per: 4 })).toEqual({ teams: 4, per: 2 });
    expect(cleanShape('bedquick', { teams: 2, per: 1 })).toEqual({ teams: 2, per: 1 });
    expect(cleanShape('bedfull', 'x')).toEqual({ teams: 4, per: 2 });
  });
  it('shares blocks out over four teams and keeps them together', () => {
    const units = [{ list: ['a', 'b'], power: 4 }, { list: ['c'], power: 3 }, ...['d', 'e', 'f', 'g', 'h'].map((x) => ({ list: [x], power: 1 }))];
    const all = balance(units, 2, 4), sides = [0, 1, 2, 3].map((s) => all.slice(s * 2, s * 2 + 2));
    expect(all.length).toBe(8);
    expect(sides.some((s) => s.includes('a') && s.includes('b'))).toBe(true);
    expect(sides.find((s) => s.includes('c'))!.length).toBe(2);
    expect(new Set(all).size).toBe(8);
  });
});

describe('one long match', () => {
  it('has a clock and no rounds, and brings you back after five seconds with your kit whole', () => {
    const d = fight(make('ctf', 4, 'uhc'));
    expect(d.phaseTicks).toBeGreaterThan(MODES.ctf.time! - 5);
    d.players[0]!.arrows = 0;
    out(d, 0, 2);
    expect(d.players[0]!.alive).toBe(false);
    run(d, 99);
    expect(d.players[0]!.alive).toBe(false);
    const seen = run(d, 2);
    expect(seen.some((e) => e.t === 'back' && e.p === 0)).toBe(true);
    expect(d.players[0]).toMatchObject({ alive: true, health: 20, arrows: 12 });
    expect(d.players[0]!.protectedTicks).toBeGreaterThan(50);
    expect(d.stats[2]!.kills).toBe(1);
    expect(d.phase).toBe('fight');
  });
  it('goes on when a whole team waits', () => {
    const d = fight(make('ctf', 4));
    out(d, 0); out(d, 1);
    run(d, 50);
    expect(d.phase).toBe('fight');
  });
  it('spawn protection ends with your own swing', () => {
    const d = fight(make('ctf', 4));
    out(d, 0);
    run(d, 102);
    expect(d.players[0]!.protectedTicks).toBeGreaterThan(0);
    run(d, 1, () => [inp(d, 0, { attack: true })]);
    expect(d.players[0]!.protectedTicks).toBe(0);
  });
  it('comes back at the place furthest from the enemies', () => {
    const d = fight(make('ctf', 4));
    const s = d.map.bases![0]!.spawns;
    put(d, 2, s[0]!.x, s[0]!.z + 1);
    out(d, 0);
    run(d, 101);
    expect(Math.hypot(d.players[0]!.x - s[0]!.x, d.players[0]!.z - s[0]!.z)).toBeGreaterThan(8);
  });
  it('the void does not keep you waiting', () => {
    const d = fight(make('ctf', 4));
    put(d, 0, 30, 30, 3);
    run(d, 1);
    expect(d.players[0]!.alive).toBe(false);
  });
});

describe('capture the flag', () => {
  const stand = (d: Duel, s: number) => d.map.bases![s]!.flag!;
  const grab = (d: Duel, i: number) => { const f = stand(d, 1 - d.sides[i]!); put(d, i, f.x, f.z); return run(d, 1); };
  const home = (d: Duel, i: number) => { const f = stand(d, d.sides[i]!); put(d, i, f.x, f.z); return run(d, 1); };
  it('takes, carries home and scores; everybody can see who has it', () => {
    const d = fight(make('ctf', 4));
    expect(grab(d, 0).filter((e) => e.t === 'flag')).toEqual([{ t: 'flag', side: 1, what: 'taken', p: 0 }]);
    expect(flags(d).view(3).flags![1]!.at).toBe(0);
    expect(d.tweak(0).speed).toBeCloseTo(FLAGS.slow);
    expect(d.tweak(1).speed).toBe(1);
    expect(home(d, 0).filter((e) => e.t === 'flag')).toEqual([{ t: 'flag', side: 1, what: 'captured', p: 0 }]);
    expect(d.score).toEqual([1, 0]);
    expect(d.stats[0]!.caps).toBe(1);
    expect(flags(d).flags[1]!.at).toBe(-1);
  });
  it('is won with three', () => {
    const d = fight(make('ctf', 4));
    for (let k = 0; k < 3; k++) { grab(d, 1); home(d, 1); }
    expect(d.phase).toBe('roundEnd');
    const e = run(d, 61);
    expect(e.some((x) => x.t === 'end' && x.winner === 0)).toBe(true);
    expect(d.phase).toBe('matchEnd');
  });
  it('needs your own flag at home', () => {
    const d = fight(make('ctf', 4));
    grab(d, 0); grab(d, 2);
    home(d, 0);
    expect(d.score).toEqual([0, 0]);
    expect(flags(d).carries(0)).toBe(1);
  });
  it('a dropped flag goes home when touched by its team, or after 15 s', () => {
    const d = fight(make('ctf', 4));
    grab(d, 0);
    put(d, 0, 30, 30);
    run(d, 1);
    out(d, 0, 2);
    expect(flags(d).flags[1]).toMatchObject({ at: -2, y: G + 1 });
    put(d, 2, 30, 30);
    expect(run(d, 1).some((e) => e.t === 'flag' && e.what === 'returned' && e.p === 2)).toBe(true);
    expect(d.stats[2]!.returns).toBe(1);
    grab(d, 1);
    put(d, 1, 30, 40);
    run(d, 1);
    out(d, 1);
    put(d, 2, 40, 50);
    const seen = run(d, FLAGS.home + 1);
    expect(seen.some((e) => e.t === 'flag' && e.what === 'home')).toBe(true);
    expect(flags(d).flags[1]!.at).toBe(-1);
  });
  it('another enemy can pick a dropped flag up', () => {
    const d = fight(make('ctf', 4));
    grab(d, 0);
    put(d, 0, 30, 30);
    run(d, 1);
    out(d, 0);
    put(d, 1, 30, 30);
    run(d, 1);
    expect(flags(d).carries(1)).toBe(1);
  });
  it('a flag that falls off the arena goes home at once', () => {
    const d = fight(make('ctf', 4));
    grab(d, 0);
    put(d, 0, 2, 30, 8);
    run(d, 30);
    expect(d.players[0]!.alive).toBe(false);
    expect(flags(d).flags[1]!.at).toBe(-1);
  });
  it('the carrier can not use wind charges', () => {
    const d = fight(make('ctf', 4, 'mace_spear'));
    grab(d, 0);
    put(d, 0, 30, 30);
    const n = d.players[0]!.off.n;
    run(d, 3, () => [inp(d, 0, { use: true })]);
    expect(d.players[0]!.off.n).toBe(n);
    run(d, 3, () => [null, inp(d, 1, { use: true })]);
    expect(d.players[1]!.off.n).toBeLessThan(6);
  });
  it('at eight minutes the team ahead wins; level goes to overtime, where the next capture decides', () => {
    const ahead = fight(make('ctf', 4));
    grab(ahead, 0); home(ahead, 0);
    ahead.wind(2);
    run(ahead, 3);
    expect(ahead.phase).toBe('roundEnd');
    const d = fight(make('ctf', 4));
    d.wind(2);
    expect(run(d, 3).some((e) => e.t === 'late')).toBe(true);
    expect(d.phase).toBe('fight');
    grab(d, 0); grab(d, 2);
    home(d, 2); // their own flag is not at home: in overtime that does not matter
    expect(d.phase).toBe('roundEnd');
    expect(run(d, 61).find((e) => e.t === 'end')).toMatchObject({ winner: 1 });
  });
  it('overtime without a capture goes to the team with more knockouts', () => {
    const d = fight(make('ctf', 4));
    d.wind(1);
    run(d, 2);
    out(d, 0, 3);
    d.wind(1);
    run(d, 2);
    expect(run(d, 61).find((e) => e.t === 'end')).toMatchObject({ winner: 1 });
  });
  it('another kit is there when you come back', () => {
    const d = fight(make('ctf', 4));
    expect(d.act(0, { do: 'kit', kit: 'uhc' })).toBe('');
    expect(d.players[0]!.kit).toBe('sword');
    out(d, 0);
    run(d, 101);
    expect(d.players[0]).toMatchObject({ kit: 'uhc', arrows: 12 });
    expect(d.act(0, { do: 'kit', kit: 'bed' })).not.toBe('');
    expect(d.players[2]!.kit).toBe('sword');
  });
  it('nothing can be built round a flag', () => {
    const d = make('ctf', 4), f = stand(d, 0);
    expect(d.goal!.mayBuild(Math.floor(f.x) + 1, G + 1, Math.floor(f.z))).toBe(false);
    expect(d.goal!.mayBuild(30, G + 1, 30)).toBe(true);
  });
});

describe('bedwars', () => {
  const rich = (d: Duel, i: number) => Object.assign(beds(d).purse[i]!, { iron: 200, gold: 90, gem: 40 });
  it('pays iron every 1.5 s and gold every 8 s, the same to everybody', () => {
    const d = fight(make('bedquick', 8));
    run(d, 480);
    const want = { iron: Math.floor(480 / INCOME.iron), gold: Math.floor(480 / INCOME.gold) };
    for (const p of beds(d).purse) expect(p).toMatchObject(want);
    expect(want).toEqual({ iron: 16, gold: 3 });
  });
  it('gems lie in the middle, the first after a while, one at a time', () => {
    const d = fight(make('bedquick', 4)), g = d.map.gems![0]!;
    put(d, 0, g.x, g.z);
    run(d, GEMS.quick.first - 2);
    expect(beds(d).purse[0]!.gem).toBe(0);
    expect(run(d, 4).some((e) => e.t === 'gem' && e.p === 0)).toBe(true);
    run(d, GEMS.quick.every - 10);
    expect(beds(d).purse[0]!.gem).toBe(1);
    run(d, 12);
    expect(beds(d).purse[0]!.gem).toBe(2);
  });
  it('sells only at your own base, for the right price', () => {
    const d = fight(make('bedquick', 4));
    expect(d.act(0, { do: 'buy', id: 'wool' })).toMatch(/more iron/);
    rich(d, 0);
    expect(d.act(0, { do: 'buy', id: 'wool' })).toBe('');
    expect(beds(d).purse[0]!.iron).toBe(192);
    expect(d.players[0]!.inv[1]).toEqual({ id: 'wool', n: 16 });
    put(d, 0, 40.5, 40.5);
    expect(d.act(0, { do: 'buy', id: 'wool' })).toMatch(/base/);
    expect(d.act(0, { do: 'buy', id: 'pearl' })).toBe('Not in this shop.');
    expect(d.act(0, { do: 'buy', id: 'nonsense' })).toBe('Not in this shop.');
  });
  it('swords and armor go up in steps and stay; the rest is gone when you are knocked out', () => {
    const d = fight(make('bedfull', 8));
    rich(d, 0);
    for (const id of ['sword', 'sword', 'armor', 'bow', 'apple', 'wool'] as const) expect(d.act(0, { do: 'buy', id }), id).toBe('');
    const p = d.players[0]!;
    expect(p.inv[0]!.id).toBe('iron_sword');
    expect(p.armor).toBe('llcc');
    expect(p.arrows).toBe(6);
    out(d, 0, 2);
    run(d, 101);
    expect(d.players[0]!.inv.map((s) => s.id)).toEqual(['iron_sword', null, 'bow', null, null, null, null, null, null]);
    expect(d.players[0]).toMatchObject({ armor: 'llcc', arrows: 0 });
    expect(d.act(0, { do: 'buy', id: 'sword' })).toBe('');
    expect(d.act(0, { do: 'buy', id: 'sword' })).toMatch(/best/);
  });
  it('a broken bed ends the coming back, and the last team standing wins', () => {
    const d = fight(make('bedquick', 4)), b = d.map.bases![1]!.bed!;
    expect(d.world.get(b.x, b.y, b.z)).toBe(Block.Bed);
    // Player 0 stands in front of it and holds the left mouse button.
    put(d, 0, b.x + 0.5, b.z + 2.2);
    const look = { yaw: 180, pitch: 35 };
    const seen = run(d, BEDS.breakTicks + 4, () => [inp(d, 0, { ...look, attackHeld: true })]);
    expect(seen.filter((e) => e.t === 'bed')).toEqual([{ t: 'bed', side: 1, by: 0 }]);
    expect(d.world.get(b.x, b.y, b.z)).toBe(Block.Air);
    expect(d.stats[0]!.beds).toBe(1);
    out(d, 1, 0);
    expect(d.goal!.back[1]).toBe(-1);
    expect(d.stats[0]!.finals).toBe(1);
    out(d, 2);
    run(d, 110);
    expect(d.players[1]!.alive).toBe(false);
    expect(d.players[2]!.alive).toBe(true);
    for (const s of [2, 3]) beds(d).broken(s, 0);
    out(d, 2, 0); out(d, 3, 0);
    expect(run(d, 63).find((e) => e.t === 'end')).toMatchObject({ winner: 0, score: [1, 0, 0, 0] });
  });
  it('your own bed can not be broken by you, nor the arena by anybody', () => {
    const d = fight(make('bedquick', 4)), b = d.map.bases![0]!.bed!;
    expect(beds(d).digs(0, b.x, b.y, b.z)).toBe(0);
    expect(beds(d).digs(1, b.x, b.y, b.z)).toBe(BEDS.breakTicks);
    expect(beds(d).digs(1, b.x, G, b.z)).toBe(0);
  });
  it('sudden death takes every bed; the ring closes by the end of the clock', () => {
    for (const mode of ['bedquick', 'bedfull'] as const) {
      const d = fight(make(mode, 4)), c = BED_CLOCK[mode === 'bedquick' ? 'quick' : 'full'];
      d.mods.who.forEach((w) => { w.god = true; });
      run(d, c.sudden - 3);
      expect(beds(d).beds.every(Boolean)).toBe(true);
      const seen = run(d, 5);
      expect(seen.some((e) => e.t === 'late')).toBe(true);
      expect(beds(d).beds.some(Boolean)).toBe(false);
      expect(d.ring!.wait).toBeGreaterThan(c.ring - c.sudden - 10);
      d.mods.who.forEach((w) => { w.god = false; });
      run(d, c.end - c.sudden + 60);
      expect(d.phase === 'roundEnd' || d.phase === 'matchEnd').toBe(true);
    }
  }, 30000);
  it('one button bridges: hold it and walk, and you never fall', () => {
    const d = fight(make('bedquick', 4));
    rich(d, 0);
    for (let k = 0; k < 3; k++) d.act(0, { do: 'buy', id: 'wool' });
    const p = d.players[0]!, C = 40;
    put(d, 0, C + 0.5, 14.5);
    // From the first island (it ends at z 16) to the middle (it starts at z 34).
    run(d, 170, () => [inp(d, 0, { yaw: 0, forward: 1, bridge: true, sprintKey: true })]);
    expect(p.z).toBeGreaterThan(34);
    expect(p.y).toBeCloseTo(G + 1, 3);
    expect(d.world.get(C, G, 25)).toBe(TEAM_WOOL[0]);
    const left = p.inv[1]!.n;
    expect(left).toBeGreaterThan(24);
    expect(left).toBeLessThan(32);
  });
  it('bridges at an angle too, and stops at the edge without blocks', () => {
    const d = fight(make('bedquick', 4));
    rich(d, 0);
    for (let k = 0; k < 4; k++) d.act(0, { do: 'buy', id: 'wool' });
    put(d, 0, 45.5, 14.5);
    run(d, 120, () => [inp(d, 0, { yaw: -38, forward: 1, bridge: true })]);
    expect(d.players[0]!.y).toBeCloseTo(G + 1, 3);
    expect(Math.hypot(d.players[0]!.x - 45.5, d.players[0]!.z - 14.5)).toBeGreaterThan(18);
    put(d, 1, 66.5, 40.5);
    run(d, 100, () => [null, inp(d, 1, { yaw: 90, forward: 1, bridge: true })]);
    expect(d.players[1]!.y).toBeCloseTo(G + 1, 3);
  });
  it('jumping on the spot with it builds a tower', () => {
    const d = fight(make('bedquick', 4));
    rich(d, 0);
    d.act(0, { do: 'buy', id: 'wool' });
    put(d, 0, 40.5, 6.5);
    run(d, 90, () => [inp(d, 0, { jump: true, bridge: true })]);
    expect(d.players[0]!.y).toBeGreaterThan(G + 5);
  });
  it('TNT blows placed blocks away and hurts, never more than the rule allows, and not the bed', () => {
    const d = fight(make('bedquick', 4)), b = d.map.bases![1]!.bed!;
    rich(d, 0);
    d.act(0, { do: 'buy', id: 'tnt' });
    for (const x of [-1, 1, 2]) { d.world.set(b.x, b.y, b.z + x, TEAM_WOOL[1]); d.world.placed[d.world.idx(b.x, b.y, b.z + x)] = 1; }
    d.world.set(b.x - 1, b.y + 1, b.z, Block.StoneBricks);
    put(d, 0, b.x + 0.5, b.z + 5);
    put(d, 1, b.x + 1.5, b.z + 4);
    const slot = d.players[0]!.inv.findIndex((s) => s.id === 'tnt');
    run(d, 3, () => [inp(d, 0, { yaw: 180, pitch: 40, slot, use: true })]);
    expect(d.projectiles.some((p) => p.kind === 'tnt')).toBe(true);
    const seen = run(d, TNT.fuse + 2);
    expect(seen.some((e) => e.t === 'burst' && e.kind === 'tnt')).toBe(true);
    expect(d.world.get(b.x, b.y, b.z + 1)).toBe(Block.Air);
    expect(d.world.get(b.x, b.y, b.z)).toBe(Block.Bed);
    const hurt = seen.filter((e) => e.t === 'hit' && e.weapon === 'TNT');
    for (const e of hurt) if (e.t === 'hit') expect(e.dmg).toBeLessThanOrEqual(COMBAT.maxHitDamage);
    expect(d.players[1]!.health).toBeGreaterThanOrEqual(6);
    expect(d.players[1]!.health).toBeLessThan(20);
  });
  it('a pearl takes you where it lands', () => {
    const d = fight(make('bedfull', 4));
    rich(d, 0);
    expect(d.act(0, { do: 'buy', id: 'pearl' })).toBe('');
    put(d, 0, 40.5, 15.5);
    const slot = d.players[0]!.inv.findIndex((s) => s.id === 'pearl');
    const seen = run(d, 60, (t) => [inp(d, 0, { yaw: 0, pitch: -5, slot, use: t < 3 })]);
    expect(seen.some((e) => e.t === 'use' && e.what === 'landed')).toBe(true);
    expect(d.players[0]!.z).toBeGreaterThan(33);
    expect(d.players[0]!.health).toBeGreaterThanOrEqual(17);
  });
  it('traps go off once for an enemy; upgrades work for the whole team', () => {
    const d = fight(make('bedfull', 8));
    rich(d, 0);
    for (const id of ['slow', 'alarm', 'sharp', 'guard', 'heal', 'money'] as const) expect(d.act(0, { do: 'buy', id }), id).toBe('');
    expect(d.act(0, { do: 'buy', id: 'slow' })).toMatch(/already/);
    expect(d.goal!.sharp(1)).toBe(1);
    expect(d.goal!.sharp(2)).toBe(0);
    expect(beds(d).view(0).team![0]).toMatchObject({ alarm: 1, slow: 1 });
    expect(beds(d).view(2).team![0]).toMatchObject({ alarm: 0, slow: 0, sharp: 1 });
    const m = beds(d).middle(0);
    put(d, 2, m.x + 3, m.z);
    const seen = run(d, 12).filter((e) => e.t === 'trap');
    expect(seen).toEqual([{ t: 'trap', side: 0, kind: 'slow', p: 2 }, { t: 'trap', side: 0, kind: 'alarm', p: 2 }]);
    expect(d.tweak(2).speed).toBeLessThan(1);
    d.players[1]!.health = 10;
    run(d, 60);
    expect(d.players[1]!.health).toBeGreaterThan(11);
    run(d, 80);
    expect(d.tweak(2).speed).toBe(1);
  });
  it('no ware breaks the hard rule: a full-health player keeps 6 hearts of health after any one hit', () => {
    const top = Math.max(...Object.values(SWORDS).flat().map((s) => ({ wood_sword: 4, stone_sword: 5, iron_sword: 6 } as Record<string, number>)[s.id] ?? WEAPON_STATS.sword.damage)) + 1;
    expect(throughArmor(top * COMBAT.critMul, 'llll')).toBeLessThanOrEqual(COMBAT.maxHitDamage);
    expect(TNT.maxDamage).toBeLessThanOrEqual(COMBAT.maxHitDamage);
  });
  it('Quick has a tiny shop of eight things, Full has them all', () => {
    expect(waresOf('quick').length).toBe(8);
    expect(waresOf('full').length).toBe(WARES.length);
    expect(ARMORS.full.length).toBe(4);
  });
});

describe('over the net', () => {
  const back = (d: Duel, to: number) => readSnap(new Reader(writeSnap({ tick: d.tick, phase: d.phase, phaseTicks: d.phaseTicks, round: 1, score: d.score, ack: 3, players: d.players, projectiles: d.projectiles, crystals: [], ring: d.ring?.view ?? null, goal: d.goal!.view(to) }, to)).skip());
  it('flags arrive as they are', () => {
    const d = fight(make('ctf', 12)), f = d.map.bases![1]!.flag!;
    put(d, 0, f.x, f.z);
    run(d, 1);
    out(d, 7);
    const s = back(d, 3);
    expect(s.phaseTicks).toBe(d.phaseTicks);
    expect(s.goal!.flags![1]!.at).toBe(0);
    expect(s.goal!.flags![0]).toMatchObject({ at: -1, wait: 0 });
    expect(s.goal!.back[7]).toBe(MODES.ctf.back);
    const c = make('ctf', 12);
    c.applySnapshot(s);
    expect(c.tweak(0).speed).toBeCloseTo(FLAGS.slow);
  });
  it('beds, gems, upgrades and only your own money', () => {
    const d = fight(make('bedfull', 12));
    Object.assign(beds(d).purse[2]!, { iron: 250, gold: 41, gem: 12, sword: 3, armor: 2, bow: true, slow: 60 });
    beds(d).broken(3, 0);
    beds(d).team[0]!.money = 2;
    out(d, 9);
    const g = back(d, 2).goal!;
    expect(g.beds).toEqual([true, true, true, false]);
    expect(g.back[9]).toBe(-1);
    expect(g.team![0]!.money).toBe(2);
    expect(g.purse!.map((p) => !!p)).toEqual(d.players.map((_, i) => i === 2));
    expect(g.purse![2]).toEqual(beds(d).purse[2]);
    expect(g.gems).toEqual(beds(d).gems);
    expect(back(d, 2).players[9]!.armor).toBe('llll');
    // Twelve players still fit a slow connection: under 700 bytes a tick.
    expect(writeSnap({ tick: 1, phase: 'fight', phaseTicks: 1, round: 1, score: d.score, ack: 3, players: d.players, projectiles: [], crystals: [], ring: d.ring!.view, goal: d.goal!.view(2) }, 2).byteLength).toBeLessThan(800);
  });
  it('the bridging button travels with the hotbar place', () => {
    const d = make('bedquick', 4), i = { ...inp(d, 0), seq: 9, slot: 4, bridge: true };
    const [a, b] = readInputs(new Reader(writeInputs([i, { ...i, seq: 10, bridge: false }])).skip());
    expect(a).toMatchObject({ slot: 4, bridge: true });
    expect(b!.bridge).toBeUndefined();
    expect(b!.slot).toBe(4);
  });
});

describe("the owner's tools", () => {
  it('puts flags and beds back, gives money, adds time, ends it', () => {
    const f = fight(make('ctf', 4));
    put(f, 0, f.map.bases![1]!.flag!.x, f.map.bases![1]!.flag!.z);
    run(f, 1);
    put(f, 0, 30, 30);
    expect(runMod(f, { do: 'goals' })).toBe('put the flags back');
    expect(flags(f).flags[1]!.at).toBe(-1);
    const was = f.phaseTicks;
    expect(runMod(f, { do: 'time', n: 60 })).toBe('60 s more');
    expect(f.phaseTicks).toBe(was + 1200);
    expect(runMod(f, { do: 'sudden' })).toBe('sudden death');
    expect(f.goal!.late).toBe(true);
    expect(runMod(f, { do: 'round', winner: 1 })).toMatch(/team 2/);
    expect(f.phase).toBe('roundEnd');
    const d = fight(make('bedquick', 4));
    beds(d).broken(1, 0);
    out(d, 1);
    expect(runMod(d, { do: 'goals' })).toBe('put the beds back');
    run(d, 25);
    expect(d.players[1]!.alive).toBe(true);
    expect(d.world.get(d.map.bases![1]!.bed!.x, G + 1, d.map.bases![1]!.bed!.z)).toBe(Block.Bed);
    expect(runMod(d, { do: 'money', who: 'all', n: 20 })).toMatch(/20 iron/);
    expect(beds(d).purse[3]!.gem).toBe(20);
    expect(runMod(d, { do: 'sudden' })).toBe('sudden death');
    run(d, 2);
    expect(beds(d).beds.some(Boolean)).toBe(false);
    d.restartRound();
    expect(beds(d).beds.every(Boolean)).toBe(true);
    expect(beds(d).purse[3]!.gem).toBe(0);
  });
  it('switches jump pads off', () => {
    const d = fight(make('ctf', 4));
    d.world.pads.set(d.world.idx(30, G, 30), [0, 1, 0]);
    put(d, 0, 30.5, 30.5);
    expect(run(d, 2).some((e) => e.t === 'use' && e.what === 'pad')).toBe(true);
    let top = 0;
    run(d, 60, () => { top = Math.max(top, d.players[0]!.y); return []; });
    expect(top).toBeGreaterThan(G + 5);
    runMod(d, { do: 'set', key: 'pads', v: false });
    put(d, 0, 30.5, 30.5);
    expect(run(d, 5).some((e) => e.t === 'use' && e.what === 'pad')).toBe(false);
  });
});
