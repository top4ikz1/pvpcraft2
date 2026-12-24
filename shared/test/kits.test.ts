/** The kits of 2026-12-23 (docs/kits/PLAN.md): what is new in them, one thing at a time. */
import { describe, expect, it } from 'vitest';
import { throughArmor } from '../src/config/armor.ts';
import { CART, COMBAT, CROWD_KITS, FIREBALL, ITEMS, KITS, KIT_LIST, KIT_ORDER, RIPTIDE, SLOTS, TOTEM, TRIDENT, type KitId } from '../src/config/game.ts';
import { PEARL } from '../src/config/bedwars.ts';
import { Duel, IDLE, type DuelEvent, type DuelInput } from '../src/sim/duel.ts';
import { Feed } from '../src/net/feed.ts';
import { MAPS } from '../src/world/maps.ts';
import { countOf } from '../src/sim/state.ts';
import { readSnap, Reader, writeSnap } from '../src/net/protocol.ts';
import { Block, World, type MapDef } from '../src/world/world.ts';

/** A flat stone floor, 64 x 64, its top at y 10; the two players look at each other along z. */
function flat(size = 64): MapDef {
  const world = new World(size, 48, size);
  for (let x = 0; x < size; x++) for (let z = 0; z < size; z++) world.set(x, 9, z, Block.Stone);
  const c = size / 2;
  return { id: 'flat', name: 'Flat', theme: '', world, spawns: [{ x: c + 0.5, y: 10, z: 20.5, yaw: 0 }, { x: c + 0.5, y: 10, z: 28.5, yaw: 180 }], view: { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 }, voidY: 2, below: 'void', notes: { size: '', hazards: '', features: '' } } as MapDef;
}
function fight(kit: KitId | [KitId, KitId], gap = 8): Duel {
  const d = new Duel(flat(), kit, 3);
  d.phaseTicks = 1;
  d.step([null, null]);
  d.players.forEach((p) => { p.protectedTicks = 0; });
  d.players[1].z = d.players[0].z + gap;
  d.step([null, null]); // the place they stand at is known now
  d.drain();
  return d;
}
const A = (o: Partial<DuelInput> = {}): DuelInput => ({ ...IDLE, yaw: 0, pitch: 0, ...o }), B = (o: Partial<DuelInput> = {}): DuelInput => ({ ...IDLE, yaw: 180, pitch: 0, ...o });
function run(d: Duel, n: number, a: Partial<DuelInput> | ((i: number) => Partial<DuelInput>) = {}, b: Partial<DuelInput> = {}): DuelEvent[] {
  const out: DuelEvent[] = [];
  for (let i = 0; i < n; i++) {
    d.step([A({ viewTick: d.tick, ...(typeof a === 'function' ? a(i) : a) }), B({ viewTick: d.tick, ...b })]);
    out.push(...d.drain());
  }
  return out;
}
const used = (l: DuelEvent[], what: string) => l.filter((e) => e.t === 'use' && e.what === what);

describe('every kit', () => {
  it('has at most nine slots, known items, a rule to read, and a number of its own for the network', () => {
    expect(KIT_ORDER.length).toBe(14);
    expect(new Set(KIT_LIST).size).toBe(KIT_LIST.length);
    expect([...KIT_ORDER, 'bed'].every((k) => KIT_LIST.includes(k as KitId))).toBe(true);
    for (const id of KIT_ORDER) {
      const k = KITS[id];
      expect(k.hotbar.length).toBeLessThanOrEqual(SLOTS);
      expect(k.armor).toMatch(/^[-lcgidn]{4}$/);
      for (const s of [...k.hotbar, k.offhand]) if (s) expect(ITEMS[s[0]].stack).toBeGreaterThanOrEqual(s[1]);
      expect(k.rule.length).toBeGreaterThan(20);
      for (const r of k.refill ?? []) expect(r.id === 'arrow' ? k.arrows : [...k.hotbar, k.offhand].find((s) => s?.[0] === r.id)?.[1]).toBe(r.max);
    }
    expect(CROWD_KITS).toEqual(KIT_ORDER.filter((k) => k !== 'sumo'));
  });
  it('no hit of the new things takes a player with full health below 6', () => {
    for (const [dmg, armor] of [[TRIDENT.damage, 0], [RIPTIDE.ramDamage, 0], [FIREBALL.maxDamage, 0], [CART.maxDamage, 0]] as const) expect(dmg * (1 - armor)).toBeLessThanOrEqual(COMBAT.maxHitDamage);
  });
});

describe('things that come back', () => {
  it('one wind charge every 5 s, up to six, in the hand they were in', () => {
    const d = fight('mace_spear');
    d.players[0].off.n = 3;
    d.players[0].off.n = 3;
    run(d, 99);
    expect(d.players[0].off.n).toBe(3);
    run(d, 1);
    expect(d.players[0].off.n).toBe(4);
    run(d, 400);
    expect(d.players[0].off).toEqual({ id: 'wind_charge', n: 6 });
  });
  it('used up, they come back to the slot the kit keeps them in; arrows to the bow', () => {
    const d = fight('fireball'), p = d.players[0];
    p.inv[1] = { id: null, n: 0 };
    run(d, 70);
    expect(p.inv[1]).toEqual({ id: 'fireball', n: 1 });
    const e = fight('bow');
    e.players[0].arrows = 0;
    run(e, 60);
    expect(e.players[0].arrows).toBe(2);
  });
});

describe('legs', () => {
  it('Speed runs 40% faster and jumps higher, Pot 15% faster', () => {
    const far = (kit: KitId) => { const d = fight(kit, 40), z = d.players[0].z; run(d, 60, { forward: 1, sprintKey: true }); return d.players[0].z - z; };
    const top = (kit: KitId) => { const d = fight(kit); let y = 0; for (let i = 0; i < 14; i++) { run(d, 1, { jump: i === 0 }); y = Math.max(y, d.players[0].y); } return y - 10; };
    expect(far('speed') / far('sword')).toBeCloseTo(1.4, 1);
    expect(far('pot') / far('sword')).toBeCloseTo(1.15, 1);
    expect(top('speed')).toBeGreaterThan(top('sword') + 0.3);
  });
});

describe('the totem', () => {
  it('saves you once, in either hand: 6 health, golden hearts, and it is gone', () => {
    const d = fight(['sword', 'nethop'], 2), p = d.players[1];
    p.health = 1;
    const l = run(d, 1, { attack: true, target: 1 });
    expect(used(l, 'totem').length).toBe(1);
    expect(p).toMatchObject({ alive: true, absorption: TOTEM.absorption, off: { id: null, n: 0 } });
    expect(p.health - TOTEM.health).toBeLessThanOrEqual(1); // the healing it brings starts at once
    expect(l.some((e) => e.t === 'death')).toBe(false);
    Object.assign(p, { health: 1, absorption: 0, regenTicks: 0, invulnerableTime: 0 });
    Object.assign(d.players[0], { attackTicker: 100, missTime: 0 });
    d.players[1].z = d.players[0].z + 2;
    run(d, 1);
    expect(run(d, 1, { attack: true, target: 1 }).some((e) => e.t === 'death' && e.p === 1)).toBe(true);
  });
  it('not from the void', () => {
    const d = fight('nethop');
    Object.assign(d.players[1], { y: 0, health: 4 });
    expect(run(d, 2).some((e) => e.t === 'death' && e.p === 1)).toBe(true);
  });
});

describe('sumo', () => {
  it('hits push and hurt nobody; half a second passes between two of them; the void decides', () => {
    const d = fight('sumo', 2), p = d.players[1], z = p.z;
    const l = run(d, 1, { attack: true, target: 1 });
    expect(l.find((e) => e.t === 'hit')).toMatchObject({ a: 0, v: 1, dmg: 0, weapon: 'Knockback Stick' });
    expect(p.health).toBe(20);
    expect(run(d, 8, (i) => ({ attack: i === 7, target: 1 })).some((e) => e.t === 'hit')).toBe(false);
    run(d, 14);
    expect(p.z - z).toBeGreaterThan(1.8);
    expect(d.stats[0].hits).toBe(1);
    Object.assign(p, { y: 0, health: 4 });
    expect(run(d, 1).find((e) => e.t === 'death')).toMatchObject({ p: 1, by: 0, cause: 'void' });
  });
  it('a hit out of a sprint pushes half as far again', () => {
    const far = (sprint: boolean) => { const d = fight('sumo', 6), z0 = d.players[1].z; if (sprint) run(d, 12, { forward: 1, sprintKey: true }); d.players[1].z = d.players[0].z + 2.4; run(d, 1, sprint ? { forward: 1, sprintKey: true } : {}); const z = d.players[1].z; run(d, 1, { attack: true, target: 1, ...(sprint ? { forward: 1, sprintKey: true } : {}) }); run(d, 20); void z0; return d.players[1].z - z; };
    expect(far(true)).toBeGreaterThan(far(false) * 1.4);
  });
});

describe('the trident', () => {
  const release = (d: Duel, pitch = -4) => run(d, 12, (i) => ({ use: i < 11, pitch }));
  it('held for half a second and let go it flies, hits for 8, and comes back to the hand', () => {
    const d = fight('trident', 12), p = d.players[0];
    expect(run(d, 6, (i) => ({ use: i < 5 })).some((e) => e.t === 'use')).toBe(false); // too short: nothing
    expect(used(release(d), 'trident').length).toBe(1);
    expect(countOf(p, 'trident')).toBe(0);
    const l = run(d, 40);
    expect(l.find((e) => e.t === 'hit')).toMatchObject({ a: 0, v: 1, weapon: 'Trident', ranged: true });
    expect(20 - d.players[1].health).toBeCloseTo(throughArmor(TRIDENT.damage, KITS.trident.armor), 2);
    expect(used(l, 'caught').length).toBe(1);
    expect(p.inv[0]).toEqual({ id: 'trident', n: 1 });
    expect(d.projectiles.length).toBe(0);
  });
  it('a miss comes back too: from a block, and from over the edge', () => {
    const d = fight('trident', 12);
    release(d, 40);
    expect(used(run(d, 40), 'caught').length).toBe(1);
    release(d, -60);
    expect(used(run(d, 140), 'caught').length).toBe(1);
    expect(countOf(d.players[0], 'trident')).toBe(1);
  });
  it('the other one throws you where you look, once every 5 s, and rams', () => {
    const d = fight('trident', 7), p = d.players[0];
    const l = run(d, 14, (i) => ({ slot: 1, use: i === 1, pitch: 0 }));
    expect(used(l, 'dash').length).toBe(1);
    expect(l.find((e) => e.t === 'hit')).toMatchObject({ a: 0, v: 1, weapon: 'Riptide Trident' });
    expect(20 - d.players[1].health).toBeCloseTo(throughArmor(RIPTIDE.ramDamage, KITS.trident.armor), 2);
    expect(p.pearlCd).toBeGreaterThan(0);
    expect(used(run(d, 30, { slot: 1, use: true }), 'dash').length).toBe(0);
    const up = fight('trident', 20);
    let top = 0;
    const m = run(up, 60, (i) => { top = Math.max(top, up.players[0].y); return { slot: 1, use: i === 1, pitch: -80 }; });
    expect(top - 10).toBeGreaterThan(6);
    expect(m.some((e) => e.t === 'env' && e.cause === 'fall')).toBe(false); // it catches the fall, like a wind charge
  });
});

describe('fireballs', () => {
  it('one at the feet throws the other far and hurts little; one at your own costs you almost nothing', () => {
    const d = fight('fireball', 6), b = d.players[1], z = b.z;
    const pitch = (Math.atan2(1.5, 6) * 180) / Math.PI;
    const l = run(d, 30, (i) => ({ slot: 1, use: i === 1, pitch }));
    expect(l.some((e) => e.t === 'burst' && e.kind === 'fireball')).toBe(true);
    expect(20 - b.health).toBeGreaterThan(0);
    expect(20 - b.health).toBeLessThanOrEqual(FIREBALL.maxDamage + FIREBALL.directDamage);
    expect(b.z - z).toBeGreaterThan(1.5);
    const e = fight('fireball', 20);
    let top = 0;
    run(e, 60, (i) => { top = Math.max(top, e.players[0].y); return { slot: 1, use: i === 1, pitch: 90 }; });
    expect(top - 10).toBeGreaterThan(3);
    expect(20 - e.players[0].health).toBeLessThanOrEqual(FIREBALL.maxDamage * FIREBALL.own + 0.01);
  });
  it('blows placed wool away, never the arena', () => {
    const d = fight('fireball', 20), w = d.world;
    for (const x of [31, 32, 33]) { w.set(x, 10, 25, Block.WoolBlue); w.placed[w.idx(x, 10, 25)] = 1; }
    run(d, 20, (i) => ({ slot: 1, use: i === 1, pitch: 14 }));
    expect([31, 32, 33].map((x) => w.get(x, 10, 25))).toEqual([Block.Air, Block.Air, Block.Air]);
    expect(w.get(32, 9, 24)).toBe(Block.Stone);
  });
});

describe('the TNT cart', () => {
  const DOWN = (Math.atan2(1.62, 2) * 180) / Math.PI;
  const placed = (gap = 8) => { const d = fight('cart', gap); expect(used(run(d, 2, (i) => ({ slot: 2, use: i === 1, pitch: DOWN })), 'cart').length).toBe(1); return d; };
  it('an arrow sets it off; a hit with the hand takes it away without a blast', () => {
    const d = placed(3.4);
    expect(d.crystals[0]).toMatchObject({ cart: true, x: 32.5, y: 10, z: 22.5 });
    d.projectiles.push({ id: 99, kind: 'arrow', owner: 0, x: 32.5, y: 10.4, z: 21, vx: 0, vy: 0, vz: 1.5, age: 0, stuck: false, dmg: 3 });
    const l = run(d, 4);
    expect(l.some((e) => e.t === 'burst' && e.kind === 'cart')).toBe(true);
    expect(20 - d.players[1].health).toBeGreaterThan(5);
    expect(20 - d.players[1].health).toBeLessThanOrEqual(CART.maxDamage + 0.01);
    const e = placed(3.4);
    const m = run(e, 2, (i) => ({ slot: 2, attack: i === 1, target: -1, pitch: DOWN - 8 }));
    expect(e.crystals.length).toBe(0);
    expect(used(m, 'uncart').length).toBe(1);
    expect(m.some((x) => x.t === 'burst')).toBe(false);
  });
  it('two at once; the network tells a cart from a crystal', () => {
    const d = placed();
    const s = readSnap(new Reader(writeSnap({ tick: d.tick, phase: d.phase, phaseTicks: 0, round: 1, score: [0, 0], ack: 0, players: [...d.players], projectiles: d.projectiles, crystals: [...d.crystals, { id: 5, owner: 1, x: 1, y: 2, z: 3, age: 4 }] })).skip());
    expect(s.crystals.map((c) => [c.owner, !!c.cart])).toEqual([[0, true], [1, false]]);
    expect(s.players[0]!.kit).toBe('cart');
  });
});

describe('pearls', () => {
  it('have their own wait: a wind charge right after one still works', () => {
    const d = fight('mace_spear', 20);
    run(d, 2, (i) => ({ slot: 2, use: i === 1, pitch: -20 }));
    expect(d.players[0]).toMatchObject({ pearlCd: PEARL.cooldown, windCd: 0 });
    expect(used(run(d, 6, (i) => ({ slot: 1, use: i === 5, pitch: 90 })), 'wind').length).toBe(1);
  });
});

describe('what lands in your hands stays there when the connection hiccups (net/feed.ts)', () => {
  /** Player 0 has no inputs for a moment (the server stands in), then they arrive: the stood-in steps are undone. */
  const hiccup = (d: Duel, meanwhile: (t: number) => void) => {
    const feed = new Feed(0, { ...IDLE }), step = () => { d.step([feed.next(d, true, IDLE), IDLE]); d.drain(); };
    feed.q.push([{ ...IDLE, seq: 1 }], 20);
    step();
    for (let t = 0; t < 4; t++) { meanwhile(t); step(); }
    expect(feed.provisional).toBe(true);
    feed.q.push([2, 3, 4].map((seq) => ({ ...IDLE, seq })), 20);
    step();
    expect(feed.provisional).toBe(false);
  };
  it('another kit in Capture the Flag', () => {
    const d = new Duel(MAPS['big_top']!(), ['sword', 'sword', 'sword', 'sword'], 1, undefined, { mode: 'ctf', sides: [0, 0, 1, 1] });
    hiccup(d, (t) => { if (t === 1) d.act(0, { do: 'kit', kit: 'smp' }); });
    expect(d.players[0]!.kit).toBe('smp');
    expect(d.players[0]!.inv[0]!.id).toBe('netherite_sword');
  });
  it('a trident that came back, once; and an arrow of the bow kit', () => {
    const d = new Duel(MAPS['sky_dojo']!(), 'trident', 1);
    while (d.phase !== 'fight') d.step([IDLE, IDLE]), d.drain();
    const p = d.players[0]!;
    Object.assign(p.inv[0]!, { id: null, n: 0 });
    d.projectiles.push({ id: 99, kind: 'trident', owner: 0, x: p.x, y: p.y + 1, z: p.z + 3, vx: 0, vy: 0, vz: 0, age: 9, stuck: false, dmg: 0 });
    hiccup(d, () => {});
    expect(d.projectiles).toEqual([]);
    expect(p.inv.filter((s) => s.id === 'trident' && s.n > 0)).toHaveLength(1);
    const b = new Duel(MAPS['sky_dojo']!(), 'bow', 1);
    while (b.phase !== 'fight') b.step([IDLE, IDLE]), b.drain();
    b.players[0]!.arrows = 3;
    for (let t = 0; t < 27; t++) b.step([IDLE, IDLE]), b.drain();
    hiccup(b, () => {});
    expect(b.players[0]!.arrows).toBe(4);
  });
});
