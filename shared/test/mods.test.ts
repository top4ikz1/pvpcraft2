/** The owner's tools in a duel (spec section 42): every command does what it says, and nonsense changes nothing. */
import { describe, expect, it } from 'vitest';
import { Duel, type DuelEvent, type DuelInput } from '../src/sim/duel.ts';
import { IDLE } from '../src/sim/state.ts';
import { modsOn, newMods, type ModCmd } from '../src/sim/mods.ts';
import { cloudstep } from '../src/world/maps.ts';
import { Block } from '../src/world/world.ts';
import { Bot } from '../src/bot/bot.ts';

const inp = (o: Partial<DuelInput> = {}): DuelInput => ({ ...IDLE, ...o });
function fight(): Duel {
  const d = new Duel(cloudstep(), 'sword', 5);
  for (let i = 0; i < 400 && d.phase !== 'fight'; i++) d.step([inp(), inp()]);
  for (let i = 0; i < 120; i++) d.step([inp(), inp()]); // spawn protection runs out
  d.drain();
  return d;
}
/** Player 0 one block and a half in front of player 1, looking at them, fully charged. */
function faceOff(d: Duel): DuelInput {
  const [a, b] = d.players;
  Object.assign(a, { x: b.x, y: b.y, z: b.z - 2, vx: 0, vy: 0, vz: 0, onGround: true, attackTicker: 100 });
  for (let i = 0; i < 4; i++) d.step([inp({ yaw: 0 }), inp({ yaw: 180 })]);
  d.drain();
  return inp({ yaw: 0, pitch: 8, attack: true, target: 1, viewTick: d.tick });
}
const swing = (d: Duel) => { const i = faceOff(d); d.step([i, inp({ yaw: 180 })]); return d.drain().find((e): e is Extract<DuelEvent, { t: 'hit' }> => e.t === 'hit'); };

describe('owner tools', () => {
  it('a fresh duel has none on, any command marks it for good', () => {
    const d = fight();
    expect(d.modsOn).toBe(false);
    expect(d.modded).toBe(false);
    expect(d.mod({ do: 'set', key: 'speed', who: 0, v: 2 })).toMatch(/speed x2/);
    expect(d.modsOn).toBe(true);
    d.mod({ do: 'off' });
    expect(d.modsOn).toBe(false);
    expect(d.modded).toBe(true);
  });

  it('nonsense changes nothing', () => {
    const d = fight();
    const bad: unknown[] = [null, 5, {}, { do: 'x' }, { do: 'set', key: 'speed', who: 3, v: 2 }, { do: 'set', key: 'speed', who: 0, v: 'a' }, { do: 'set', key: 'damage', v: NaN }, { do: 'kit', who: 0, kit: 'nope' },
      { do: 'item', who: 0, item: 'nope' }, { do: 'tp', who: 0, x: 1, y: Infinity, z: 1 }, { do: 'block', x: 1.5, y: 2, z: 3, b: 1 }, { do: 'block', x: 1, y: 2, z: 3, b: 9999 }, { do: 'fill', a: [0, 0, 0], z: [60, 30, 60], b: 1 },
      { do: 'next', map: 'nowhere' }, { do: 'next', map: 'training_ground' }, { do: 'round', winner: 7 }, { do: 'view', tool: '' }];
    for (const c of bad) expect([c, d.mod(c)]).toEqual([c, null]);
    expect(d.modded).toBe(false);
    expect(d.mods).toEqual(newMods());
  });

  it('numbers are kept inside their limits', () => {
    const d = fight();
    d.mod({ do: 'set', key: 'speed', who: 2, v: 500 });
    d.mod({ do: 'set', key: 'damage', v: -3 });
    expect(d.mods.who.map((w) => w.speed)).toEqual([8, 8]);
    expect(d.mods.damage).toBe(0);
  });

  it('god mode takes no damage, double damage doubles it, the breakdown adds up', () => {
    let d = fight();
    const plain = swing(d)!;
    expect(plain.dmg).toBeGreaterThan(0);
    expect(plain.parts).toBeUndefined();
    d = fight();
    d.mod({ do: 'set', key: 'god', who: 1, v: true });
    expect(swing(d)).toBeUndefined();
    expect(d.players[1].health).toBe(20);
    d = fight();
    d.mod({ do: 'set', key: 'damage', v: 2 });
    d.mod({ do: 'set', key: 'lab', v: true });
    const twice = swing(d)!, p = twice.parts!;
    expect(twice.dmg).toBeCloseTo(plain.dmg * 2, 1);
    const sum = (p.charged + p.crit + p.smash + p.spear) * p.rules - p.late;
    expect(Math.min(sum * (1 - p.armor), p.capped ? 14 : 99) * p.tools).toBeCloseTo(twice.dmg, 1);
    expect(Math.hypot(...p.push)).toBeGreaterThan(0.1);
    expect(p.dist).toBeGreaterThan(0.5);
  });

  it('pause stops both players, resume lets them go on', () => {
    const d = fight();
    const x = d.players[0].x, z = d.players[0].z;
    d.mod({ do: 'set', key: 'paused', v: true });
    for (let i = 0; i < 20; i++) d.step([inp({ forward: 1 }), inp()]);
    expect([d.players[0].x, d.players[0].z]).toEqual([x, z]);
    d.mod({ do: 'set', key: 'paused', v: false });
    for (let i = 0; i < 20; i++) d.step([inp({ forward: 1 }), inp()]);
    expect(Math.hypot(d.players[0].x - x, d.players[0].z - z)).toBeGreaterThan(1);
  });

  it('fly holds you up, no clip goes through blocks and never leaves you inside one', () => {
    const d = fight();
    d.mod({ do: 'set', key: 'fly', who: 0, v: true });
    for (let i = 0; i < 20; i++) d.step([inp({ jump: true }), inp()]);
    const y = d.players[0].y;
    for (let i = 0; i < 20; i++) d.step([inp(), inp()]);
    expect(Math.abs(d.players[0].y - y)).toBeLessThan(1);
    d.mod({ do: 'set', key: 'noclip', who: 0, v: true });
    const p = d.players[0];
    d.mod({ do: 'tp', who: 0, x: d.players[1].x, y: 2, z: d.players[1].z });
    d.mod({ do: 'set', key: 'noclip', who: 0, v: false });
    expect(d.world.solid(Math.floor(p.x), Math.floor(p.y), Math.floor(p.z))).toBe(false);
  });

  it('heal, refill, kit, item, teleport, swap', () => {
    const d = fight(), [a, b] = d.players;
    a.health = 3;
    d.mod({ do: 'heal', who: 0 });
    expect(a.health).toBe(20);
    d.mod({ do: 'kit', who: 1, kit: 'uhc' });
    expect(b.inv.some((s) => s.id === 'bow') || b.off.id === 'bow').toBe(true);
    b.arrows = 0;
    d.mod({ do: 'refill', who: 1 });
    expect(b.arrows).toBeGreaterThan(0);
    d.mod({ do: 'item', who: 0, item: 'mace' });
    expect(a.inv.some((s) => s.id === 'mace' && s.n === 1)).toBe(true);
    const at = [a.x, a.z], bt = [b.x, b.z];
    d.mod({ do: 'swap' });
    expect([[a.x, a.z], [b.x, b.z]]).toEqual([bt, at]);
    d.mod({ do: 'tp', who: 0, x: b.x, y: b.y, z: b.z });
    expect([a.x, a.z]).toEqual([b.x, b.z]);
  });

  it('blocks: place, break, fill, and the map comes back', () => {
    const d = fight(), w = d.world, was = [...w.data];
    const [x, y, z] = [Math.floor(d.players[0].x), Math.floor(d.players[0].y) + 6, Math.floor(d.players[0].z)];
    d.drain();
    d.mod({ do: 'block', x, y, z, b: Block.Gold });
    expect(w.get(x, y, z)).toBe(Block.Gold);
    expect(d.drain().some((e) => e.t === 'blocks')).toBe(true);
    d.mod({ do: 'fill', a: [x, y, z], z: [x + 3, y + 1, z + 3], b: Block.Glass });
    expect(w.get(x + 3, y + 1, z + 3)).toBe(Block.Glass);
    d.mod({ do: 'block', x, y, z, b: Block.Air });
    expect(w.get(x, y, z)).toBe(Block.Air);
    d.mod({ do: 'map' });
    expect([...w.data]).toEqual(was);
  });

  it('rounds: end it, restart it, set the score, pick the next map', () => {
    const d = fight();
    d.mod({ do: 'score', score: [1, 9] });
    expect(d.score).toEqual([1, d.rules.firstTo - 1]);
    d.mod({ do: 'score', score: [0, 0] });
    d.mod({ do: 'round', winner: 0 });
    for (let i = 0; i < 40 && d.score[0] === 0; i++) d.step([inp(), inp()]);
    expect(d.score).toEqual([1, 0]);
    d.mod({ do: 'next', map: 'colosseum' });
    expect(d.nextMap).toBe('colosseum');
  });

  it('a tool only the owner sees marks the duel and changes nothing else', () => {
    const d = fight();
    expect(d.mod({ do: 'view', tool: 'Hitboxes<b>' } satisfies ModCmd)).toBe('used Hitboxesb');
    expect(d.modded).toBe(true);
    expect(modsOn(d.mods)).toBe(false);
  });

  it('a bot says what it is up to', () => {
    const d = fight(), bot = new Bot(1, 2, 7, 'rusher');
    d.mod({ do: 'set', key: 'god', who: 2, v: true });
    faceOff(d);
    const said = new Set<string>();
    for (let i = 0; i < 200; i++) {
      d.step([inp(), bot.think(d)]);
      said.add(bot.thought);
    }
    expect(said.size).toBeGreaterThan(2);
    for (const s of said) expect(s).toMatch(/^[A-Z][a-z ]+/);
  });
});
