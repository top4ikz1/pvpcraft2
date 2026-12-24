/** Armor piece by piece, and matches where everything can be changed (owner, 2026-12-23): rules, own kits, the new items. */
import { describe, expect, it } from 'vitest';
import { ARMOR_STATS, MATERIALS, PIECES, armorName, armorOf, cleanArmor, fullSet, packArmor, throughArmor, unpackArmor, withPiece, wornAt } from '../src/config/armor.ts';
import { DRINK, GOD_APPLE, ITEMS, ITEM_LIST, KITS, SLOTS, WEB, weaponStats, type ItemId } from '../src/config/game.ts';
import { NORMAL_RULES, RULE_RANGE, asKit, changedFight, cleanOwnKit, cleanRules, countsFor, type DuelRules, type NumRule, type OwnKit } from '../src/social/rules.ts';
import { cleanSetup } from '../src/social/social.ts';
import { Duel, IDLE, type DuelEvent, type DuelInput } from '../src/sim/duel.ts';
import { Block, World, type MapDef } from '../src/world/world.ts';

function flat(): MapDef {
  const world = new World(64, 48, 64);
  for (let x = 0; x < 64; x++) for (let z = 0; z < 64; z++) world.set(x, 9, z, Block.Stone);
  return { id: 'flat', name: 'Flat', theme: '', world, spawns: [{ x: 32.5, y: 10, z: 20.5, yaw: 0 }, { x: 32.5, y: 10, z: 28.5, yaw: 180 }], view: { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 }, voidY: 2, below: 'void', notes: { size: '', hazards: '', features: '' } } as MapDef;
}
const own = (bar: [ItemId, number][], o: Partial<OwnKit> = {}): OwnKit => cleanOwnKit({ name: 'Test', hotbar: bar, off: null, arrows: 0, armor: '----', ...o })!;
function fight(rules: Partial<DuelRules>, gap = 2): Duel {
  const d = new Duel(flat(), rules.own ? 'custom' : 'sword', 3, cleanRules(rules));
  d.phaseTicks = 1;
  d.step([null, null]);
  d.players.forEach((p) => { p.protectedTicks = 0; p.attackTicker = 100; });
  d.players[1].z = d.players[0].z + gap;
  d.step([null, null]);
  d.drain();
  return d;
}
function run(d: Duel, n: number, a: Partial<DuelInput> | ((i: number) => Partial<DuelInput>) = {}, b: Partial<DuelInput> = {}): DuelEvent[] {
  const out: DuelEvent[] = [];
  for (let i = 0; i < n; i++) {
    d.step([{ ...IDLE, yaw: 0, viewTick: d.tick, ...(typeof a === 'function' ? a(i) : a) }, { ...IDLE, yaw: 180, viewTick: d.tick, ...b }]);
    out.push(...d.drain());
  }
  return out;
}

describe('armor', () => {
  it('has the points of Minecraft, piece by piece', () => {
    const points = Object.fromEntries(MATERIALS.map((m) => [m, armorOf(fullSet(m)).points]));
    expect(points).toEqual({ none: 0, leather: 7, chain: 12, gold: 11, iron: 15, diamond: 20, netherite: 20 });
    expect(armorOf('nnnn')).toEqual({ points: 20, tough: 12, kb: 0.4 });
    expect(armorOf('d--i')).toEqual({ points: 5, tough: 2, kb: 0 });
    expect(throughArmor(10, '----')).toBe(10);
    expect(throughArmor(10, 'iiii')).toBeCloseTo(6, 5); // 15 points, 10 damage: 40% off
  });
  it('travels as one number and never as nonsense', () => {
    for (const a of ['----', 'dddd', '-iii', 'nlcg', 'n---']) expect(unpackArmor(packArmor(a))).toBe(a);
    expect(cleanArmor('zzzz')).toBe('----');
    expect(cleanArmor(5)).toBe('----');
    expect(withPiece('dddd', 0, 'none')).toBe('-ddd');
    expect(PIECES.map((_, i) => wornAt('nlcg', i))).toEqual(['netherite', 'leather', 'chain', 'gold']);
  });
  it('has a name for any mix', () => {
    expect(armorName('dddd')).toBe('Diamond armor');
    expect(armorName('-iii')).toBe('Iron armor, no helmet');
    expect(armorName('diid')).toBe('Diamond and iron armor');
    expect(armorName('----')).toBe('No armor');
    for (const k of Object.values(KITS)) expect(armorName(k.armor)).not.toMatch(/undefined/);
    expect(ARMOR_STATS.gold.name).toBe('Golden');
  });
});

describe('rules from outside', () => {
  it('stay inside their limits, on their steps, and nonsense is the normal rule', () => {
    expect(cleanRules(null)).toEqual(NORMAL_RULES);
    const wild = cleanRules({ health: 5000, damage: -3, gravity: NaN, speed: 'fast', build: 'everything', sky: 'night', push: 1, crits: false, reach: 1.234 });
    expect(wild).toMatchObject({ health: 100, damage: 0, gravity: 1, speed: 1, build: 'placed', sky: 'night', push: false, crits: false, reach: 1.2 });
    for (const k of Object.keys(RULE_RANGE) as NumRule[]) {
      const [lo, hi, step] = RULE_RANGE[k];
      for (const v of [lo, hi, NORMAL_RULES[k]]) expect(cleanRules({ [k]: v })[k], `${k} ${v}`).toBe(v);
      expect((NORMAL_RULES[k] - lo) / step).toBeCloseTo(Math.round((NORMAL_RULES[k] - lo) / step), 6);
    }
  });
  it('a changed fight does not count, more rounds or another sky do', () => {
    expect(countsFor(cleanRules({ firstTo: 5, sky: 'night' }))).toBe(true);
    expect(countsFor(cleanRules({ firstTo: 1 }))).toBe(false);
    expect(countsFor(cleanRules({ health: 40 }))).toBe(false);
    expect(changedFight(cleanRules({ own: own([['mace', 1]]) }))).toBe(true);
  });
  it('a kit somebody built is cleaned slot by slot', () => {
    const k = cleanOwnKit({ name: '  <b>Boom!!</b>  and a very long name indeed ', hotbar: [['mace', 40], ['nothing', 1], null, ['snowball', 900], 7], off: ['shield', 3], arrows: 9999, armor: 'nnnx', icon: 'nope' })!;
    expect(k.hotbar.length).toBe(SLOTS);
    expect(k.hotbar.slice(0, 5)).toEqual([['mace', 1], null, null, ['snowball', 99], null]);
    expect(k).toMatchObject({ off: ['shield', 1], arrows: 200, armor: '----', icon: 'mace' });
    expect([...k.name].length).toBeLessThanOrEqual(18);
    expect(k.name).not.toMatch(/[<>]/);
    expect(cleanOwnKit('x')).toBeNull();
    expect(asKit(k)).toMatchObject({ id: 'custom', name: k.name, armor: '----' });
  });
  it('a lobby can have a kit of its own on any arena, not in BedWars', () => {
    const rules = { ...NORMAL_RULES, own: own([['mace', 1]]) };
    expect(cleanSetup({ mode: 'duel', kit: 'custom', map: 'petal_garden', rules })).toMatchObject({ kit: 'custom', map: 'petal_garden' });
    expect(cleanSetup({ mode: 'duel', kit: 'custom', map: 'random', rules: NORMAL_RULES }).kit).not.toBe('custom');
    expect(cleanSetup({ mode: 'bedquick', kit: 'custom', map: 'random', rules }).rules.own).toBeUndefined();
  });
});

describe('every rule does what it says', () => {
  const hit = (r: Partial<DuelRules>, a: Partial<DuelInput> = {}) => { const d = fight(r); const l = run(d, 1, { attack: true, target: 1, ...a }); return { d, e: l.find((x) => x.t === 'hit') as Extract<DuelEvent, { t: 'hit' }> | undefined }; };
  it('health and damage', () => {
    const d = fight({ health: 60 });
    expect(d.players.map((p) => p.health)).toEqual([60, 60]);
    expect(hit({ damage: 2 }).e!.dmg).toBeGreaterThan(hit({}).e!.dmg * 1.9);
    expect(hit({ damage: 0 }).e?.dmg ?? 0).toBe(0);
  });
  it('one hit never takes more than 14, unless they turned the damage up', () => {
    const crit = (damage: number) => { const d = fight({ damage, own: own([['netherite_axe', 1]]) }); Object.assign(d.players[0], { onGround: false, fallDistance: 0.4, y: 10.4 }); run(d, 1, { attack: true, target: 1 }); return d.players[1].health; };
    expect(crit(1)).toBe(6);
    expect(crit(5)).toBe(0);
  });
  it('no waiting between hits, and arms as long as wanted', () => {
    expect(fight({ wait: 0 }).armed('diamond_axe').cooldownTicks).toBe(0);
    const far = fight({ reach: 2 }, 5.4);
    expect(run(far, 1, { attack: true, target: 1 }).some((e) => e.t === 'hit')).toBe(true);
    expect(run(fight({}, 5.4), 1, { attack: true, target: 1 }).some((e) => e.t === 'hit')).toBe(false);
  });
  it('no crits, only pushes', () => {
    const air = (r: Partial<DuelRules>) => { const d = fight(r); Object.assign(d.players[0], { onGround: false, fallDistance: 0.4, y: 10.4 }); return run(d, 1, { attack: true, target: 1 }).find((x) => x.t === 'hit') as Extract<DuelEvent, { t: 'hit' }>; };
    expect(air({}).crit).toBe(true);
    expect(air({ crits: false }).crit).toBe(false);
    const p = hit({ push: true });
    expect(p.e!.dmg).toBe(0);
    expect(p.d.players[1].health).toBe(20);
  });
  it('health comes back when the rules say so', () => {
    const back = (heal: number) => { const d = fight({ heal }, 20); d.players[1].health = 5; run(d, 160); return d.players[1].health; };
    expect(back(-1)).toBe(5); // the sword kit has none of it
    expect(back(0)).toBe(5);
    expect(back(4)).toBeCloseTo(13, 0);
  });
  it('falls hurt or not', () => {
    const drop = (fall: boolean) => { const d = fight({ fall }, 20); Object.assign(d.players[1], { y: 26, fallDistance: 0, onGround: false }); run(d, 60); return 20 - d.players[1].health; };
    expect(drop(true)).toBeGreaterThan(5);
    expect(drop(false)).toBe(0);
  });
  it('nothing can be built, or the whole arena can be taken apart', () => {
    const bar = own([['planks', 10], ['diamond_axe', 1]]), DOWN = (Math.atan2(1.62, 2) * 180) / Math.PI;
    const build = (b: DuelRules['build']) => { const d = fight({ build: b, own: bar }, 12); run(d, 1, { pitch: DOWN, use: true }); return d; };
    expect(build('placed').world.get(32, 10, 22)).toBe(Block.Planks);
    expect(build('none').world.get(32, 10, 22)).toBe(Block.Air);
    const dig = (b: DuelRules['build']) => { const d = fight({ build: b, own: bar }, 12); run(d, 1, { slot: 1 }); run(d, 12, { slot: 1, pitch: 89, attackHeld: true }); return d.world.get(32, 9, 20); };
    expect(dig('placed')).toBe(Block.Stone);
    expect(dig('all')).toBe(Block.Air);
  });
});

describe('the new items', () => {
  it('every item can be in a kit, has a name and a picture of its own', () => {
    const ids = ITEM_LIST.filter((x): x is ItemId => !!x);
    expect(new Set(ids).size).toBe(Object.keys(ITEMS).length);
    for (const id of ids) {
      expect(ITEMS[id].name.length).toBeGreaterThan(2);
      const d = fight({ own: own([[id, 5]]) }, 5);
      expect(d.players[0].inv[0]!.id).toBe(id);
      expect(() => run(d, 40, (i) => ({ use: i % 20 < 14, attack: i % 9 === 0, target: 1, pitch: 40 })), id).not.toThrow();
    }
  });
  it('swords and axes get better from wood to netherite', () => {
    const dmg = (l: ItemId[]) => l.map((x) => weaponStats(x).damage);
    expect(dmg(['wood_sword', 'stone_sword', 'iron_sword', 'diamond_sword', 'netherite_sword'])).toEqual([4, 5, 6, 7, 8]);
    expect(dmg(['wood_axe', 'stone_axe', 'iron_axe', 'diamond_axe', 'netherite_axe'])).toEqual([7, 9, 9, 9, 10]);
  });
  it('an enchanted golden apple gives eight golden hearts, a strength potion three more damage', () => {
    const d = fight({ own: own([['god_apple', 1], ['strength_potion', 1], ['diamond_sword', 1]]) }, 8);
    run(d, 34, { use: true });
    expect(d.players[0].absorption).toBe(GOD_APPLE.absorption);
    run(d, 3, { slot: 1 });
    expect(run(d, DRINK.ticks + 2, { slot: 1, use: true }).some((e) => e.t === 'use' && e.what === 'drink')).toBe(true);
    expect(d.players[0].powerTicks).toBeGreaterThan(DRINK.strengthTicks - 10);
    run(d, 14, { slot: 2 });
    d.players[1].z = d.players[0].z + 2;
    run(d, 1, { slot: 2 });
    d.players[0].attackTicker = 100;
    expect((run(d, 1, { slot: 2, attack: true, target: 1 }).find((e) => e.t === 'hit') as Extract<DuelEvent, { t: 'hit' }>).dmg).toBeCloseTo(7 + DRINK.strengthAdd, 1);
  });
  it('a snowball pushes and hurts nobody', () => {
    const d = fight({ own: own([['snowball', 3]]) }, 6), z = d.players[1].z;
    const l = run(d, 16, (i) => ({ use: i === 0 }));
    expect(l.filter((e) => e.t === 'use').map((e) => (e as { what: string }).what)).toEqual(['snowball', 'splat']);
    expect(d.players[1].z).toBeGreaterThan(z + 0.3);
    expect(d.players[1].health).toBe(20);
  });
  it('a cobweb holds whoever walks into it, and is cut with a sword', () => {
    const d = fight({ own: own([['cobweb', 2], ['diamond_sword', 1]]) }, 14), p = d.players[0];
    const free = (() => { const e = fight({}, 14), z = e.players[0].z; run(e, 20, { forward: 1 }); return e.players[0].z - z; })();
    d.world.apply(32, 10, 21, Block.Web, 0);
    const z = p.z;
    run(d, 20, { forward: 1 });
    expect(p.z - z).toBeLessThan(free * (WEB.side + 0.35));
    run(d, 1, { slot: 1 });
    const l = run(d, 30, { slot: 1, pitch: 40, attackHeld: true });
    expect(l.some((e) => e.t === 'use' && e.what === 'break' && e.b === Block.Web)).toBe(true);
  });
});
