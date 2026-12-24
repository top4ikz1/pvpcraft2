/**
 * One test per value in docs/stage3/COMBAT.md (stage 3 combat accuracy pass). The names match the table's Test column.
 */
import { describe, expect, it } from 'vitest';
import { Block, World, type MapDef } from '../src/world/world.ts';
import { fallDamageFor, knockback, stepMovement, type Mover, type MoveInput } from '../src/sim/physics.ts';
import { Duel, IDLE, smashBonus, type DuelEvent, type DuelInput, type PlayerState } from '../src/sim/duel.ts';
import { arrowDamage, bowPower, moveSelf } from '../src/sim/control.ts';
import { spawnPlayer, countOf } from '../src/sim/state.ts';
import { blastAt } from '../src/sim/explosion.ts';
import { throughArmor } from '../src/config/armor.ts';
import { COMBAT, CRYSTAL, KITS, weaponStats, type KitId } from '../src/config/game.ts';

const FLOOR = 9; // floor blocks at y = 9, so players stand at y = 10

function flatWorld(): World {
  const w = new World(64, 32, 64);
  for (let x = 0; x < 64; x++) for (let z = 0; z < 64; z++) w.set(x, FLOOR, z, Block.Stone);
  return w;
}
function flatMap(): MapDef {
  return {
    id: 'flat', name: 'Flat', theme: 'test', world: flatWorld(),
    spawns: [{ x: 32.5, y: FLOOR + 1, z: 20.5, yaw: 0 }, { x: 32.5, y: FLOOR + 1, z: 22.5, yaw: 180 }],
    view: { x: 0, y: 20, z: 0, yaw: 0, pitch: 0 }, skyTop: 0, skyHorizon: 0, fog: 0,
    voidY: -24, below: 'void', notes: { size: '', hazards: '', features: '' },
  };
}
function mover(): Mover {
  return {
    x: 32.5, y: FLOOR + 1, z: 8.5, vx: 0, vy: -0.0784, vz: 0, yaw: 0, pitch: 0, onGround: true, sneaking: false,
    sprinting: false, hCollision: false, fallDistance: 0, jumpDelay: 0, sprintTrigger: 0, prevForward: false,
    armor: 'iiii', fluid: 0, impulseY: NaN,
  };
}
const NONE: MoveInput = { forward: 0, strafe: 0, jump: false, sneak: false, sprintKey: false, yaw: 0, pitch: 0 };

/** A duel on the flat map, already in the fight phase, spawn protection off, both 2 blocks apart facing each other. */
function fight(kits: KitId | [KitId, KitId] = 'sword', gap = 2): Duel {
  const d = new Duel(flatMap(), kits);
  while (d.phase !== 'fight') d.step([null, null]);
  const [a, b] = d.players;
  Object.assign(a, { x: 32.5, z: 20.5, yaw: 0, vx: 0, vz: 0, protectedTicks: 0 });
  Object.assign(b, { x: 32.5, z: 20.5 + gap, yaw: 180, vx: 0, vz: 0, protectedTicks: 0 });
  for (let i = 0; i < 3; i++) d.step([A(), B()]);
  a.attackTicker = 100;
  b.attackTicker = 100;
  return d;
}
const A = (x: Partial<DuelInput> = {}): DuelInput => ({ ...IDLE, yaw: 0, ...x });
const B = (x: Partial<DuelInput> = {}): DuelInput => ({ ...IDLE, yaw: 180, ...x });
/** Player 0 swings at player 1 this tick. */
const hitB = (d: Duel, x: Partial<DuelInput> = {}): DuelInput => A({ attack: true, target: 1, viewTick: d.tick, ...x });
function events(d: Duel): DuelEvent[] {
  return d.drain();
}
function lastHit(evs: DuelEvent[]) {
  return evs.filter((e) => e.t === 'hit').pop() as Extract<DuelEvent, { t: 'hit' }> | undefined;
}
const r2 = (v: number) => Math.round(v * 100) / 100;
/** What is left of a hit on somebody in this kit's armor. */
const on = (dmg: number, kit: KitId = 'sword') => r2(throughArmor(dmg, KITS[kit].armor));

describe('movement', () => {
  it('using an item slows to 0.2', () => {
    const w = flatWorld();
    const p = spawnPlayer('axe_shield', { x: 32.5, y: FLOOR + 1, z: 8.5, yaw: 0 });
    p.using = 'shield';
    let dz = 0;
    for (let i = 0; i < 60; i++) {
      const z0 = p.z;
      moveSelf(w, p, { ...IDLE, forward: 1 }, false);
      dz = p.z - z0;
    }
    expect(dz * 20).toBeCloseTo(4.317 * 0.2, 2);
  });

  it('sprint jump adds 0.2', () => {
    const run = (jump: boolean) => {
      const w = flatWorld(), m = mover();
      for (let i = 0; i < 40; i++) stepMovement(w, m, { ...NONE, forward: 1, sprintKey: true }, false);
      const z0 = m.z;
      stepMovement(w, m, { ...NONE, forward: 1, sprintKey: true, jump }, false);
      return m.z - z0;
    };
    expect(run(true) - run(false)).toBeCloseTo(0.2, 3);
  });

  it('fall damage rounds down', () => {
    expect(fallDamageFor(5.5)).toBe(2);
    expect(fallDamageFor(3.9)).toBe(0);
    expect(fallDamageFor(4)).toBe(1);
    const drop = (h: number) => {
      const w = flatWorld(), m = mover();
      m.y = FLOOR + 1 + h;
      m.onGround = false;
      m.vy = 0;
      let dmg = 0;
      for (let i = 0; i < 60; i++) dmg += stepMovement(w, m, NONE, false).fallDamage;
      return dmg;
    };
    expect(drop(3)).toBe(0);
    expect(drop(4)).toBe(1); // the landing tick counts: Java's 4-block drop hurts
    expect(drop(5)).toBe(2);
    const w = flatWorld(), m = mover();
    m.y = FLOOR + 1 + 5.5;
    m.onGround = false;
    let dmg = 0;
    for (let i = 0; i < 60; i++) dmg += stepMovement(w, m, NONE, false).fallDamage;
    expect(dmg).toBe(2);
  });

  it('water stops fall damage', () => {
    const w = flatWorld();
    w.set(32, FLOOR + 1, 8, Block.Water);
    const m = mover();
    m.y = FLOOR + 1 + 20;
    m.onGround = false;
    let dmg = 0;
    for (let i = 0; i < 80; i++) dmg += stepMovement(w, m, NONE, false).fallDamage;
    expect(dmg).toBe(0);
    expect(m.fallDistance).toBeLessThan(1);
  });
});

describe('swings and charge', () => {
  it('cooldowns follow section 6', () => {
    expect(weaponStats('diamond_sword')).toMatchObject({ damage: 7, cooldownTicks: 12, reach: 3 });
    expect(weaponStats('diamond_axe')).toMatchObject({ damage: 9, cooldownTicks: 20, reach: 3 });
    expect(weaponStats('diamond_spear')).toMatchObject({ damage: 6, cooldownTicks: 16, reach: 3.75 });
    expect(weaponStats('mace')).toMatchObject({ damage: 5, cooldownTicks: 22, reach: 3 });
  });

  it('charge scales damage', () => {
    const d = fight('axe_shield');
    d.players[0].attackTicker = 8; // 9 at the swing: charge (9 + 0.5) / 20
    d.step([hitB(d), B()]);
    const ch = 9.5 / 20;
    expect(20 - d.players[1].health).toBeCloseTo(on(9 * (0.2 + 0.8 * ch * ch)), 2);
  });

  it('switching resets the charge', () => {
    const d = fight('axe_shield');
    d.step([A({ slot: 1 }), B()]); // to the sword
    d.players[0].attackTicker = 100;
    d.step([hitB(d, { slot: 0 }), B()]); // back to the axe and swing on the same tick
    const ch = 0.5 / 20;
    expect(20 - d.players[1].health).toBeCloseTo(on(9 * (0.2 + 0.8 * ch * ch)), 2);
  });

  it('a miss waits 10 ticks', () => {
    const d = fight();
    d.step([A({ attack: true, target: -1 }), B()]);
    expect(d.stats[0].swings).toBe(1);
    for (let i = 0; i < 9; i++) d.step([A({ attack: true, target: -1 }), B()]);
    expect(d.stats[0].swings).toBe(1);
    d.step([A({ attack: true, target: -1 }), B()]);
    expect(d.stats[0].swings).toBe(2);
  });

  it('no attacks while blocking', () => {
    const d = fight('axe_shield');
    for (let i = 0; i < 6; i++) d.step([A({ use: true }), B()]);
    d.step([hitB(d, { use: true }), B()]);
    expect(d.stats[0].swings).toBe(0);
    expect(d.players[1].health).toBe(20);
  });

  it('crit needs a fall and charge', () => {
    const swingFalling = (ticker: number, sprint: boolean) => {
      const d = fight();
      const a = d.players[0];
      Object.assign(a, { onGround: false, fallDistance: 0.4, y: a.y + 0.4, vy: -0.1, attackTicker: ticker });
      if (sprint) Object.assign(a, { sprinting: true, sprintSent: true, sprintServer: true });
      d.step([hitB(d, sprint ? { forward: 1, sprintKey: true } : {}), B()]);
      return lastHit(events(d));
    };
    expect(swingFalling(100, false)?.crit).toBe(true);
    expect(swingFalling(5, false)?.crit).toBe(false); // charge 6.5 / 12: too weak
    const s = swingFalling(100, true); // sprinting: a sprint hit, never a crit
    expect(s?.crit).toBe(false);
    expect(s?.sprint).toBe(true);
    const d = fight(); // on the ground: no crit
    d.step([hitB(d), B()]);
    expect(lastHit(events(d))?.crit).toBe(false);
  });
});

describe('knockback', () => {
  it('knockback matches Java', () => {
    const m = mover(); // standing, vy -0.0784
    knockback(m, 0.4, 0, 1); // the attacker is toward +z
    expect(m.vx).toBeCloseTo(0, 6);
    expect(m.vz).toBeCloseTo(-0.4, 6);
    expect(m.vy).toBeCloseTo(Math.min(0.4, -0.0784 / 2 + 0.4), 6);
    const air = { ...mover(), onGround: false, vy: 0.2, vz: 0.3 };
    knockback(air, 0.4, 0, 1);
    expect(air.vz).toBeCloseTo(0.15 - 0.4, 6); // halved, then pushed
    expect(air.vy).toBeCloseTo(0.2, 6); // in the air the upward part is not added
  });

  it('sprint hit adds knockback', () => {
    const plain = fight();
    plain.step([hitB(plain), B()]);
    const sprint = fight();
    Object.assign(sprint.players[0], { sprinting: true, sprintSent: true, sprintServer: true });
    sprint.step([hitB(sprint, { forward: 1, sprintKey: true }), B()]);
    // Base 0.4 away, then +0.5 along the look: 0.4 / 2 + 0.5 = 0.7 against 0.4.
    expect(sprint.players[1].vz / plain.players[1].vz).toBeCloseTo(0.7 / 0.4, 2);
    expect(sprint.stats[0].sprintHits).toBe(1);
    expect(sprint.players[0].sprintServer).toBe(false);
  });

  /** Sprint hit, hold or tap, then hit again 12 ticks later from 2 blocks. */
  function secondHit(tap: boolean): number {
    const d = fight();
    const a = d.players[0], b = d.players[1];
    Object.assign(a, { sprinting: true, sprintSent: true, sprintServer: true });
    d.step([hitB(d, { forward: 1, sprintKey: true }), B()]);
    expect(d.stats[0].sprintHits).toBe(1);
    for (let i = 0; i < 12; i++) {
      const release = tap && i === 3;
      d.step([A({ forward: release ? 0 : 1, sprintKey: !release }), B()]);
    }
    Object.assign(b, { x: a.x, z: a.z + 2, vx: 0, vz: 0 });
    d.step([A({ forward: 1, sprintKey: true }), B()]); // let the new pose be recorded (hits use the pose history)
    d.step([hitB(d, { forward: 1, sprintKey: true }), B()]);
    expect(d.stats[0].hits).toBe(2);
    return d.stats[0].sprintHits;
  }
  it('holding sprint does not reset', () => expect(secondHit(false)).toBe(1));
  it('w-tap resets', () => expect(secondHit(true)).toBe(2));

  it('jump reset cuts knockback', () => {
    const run = (jump: boolean) => {
      const d = fight('sword', 2.5);
      const b = d.players[1];
      Object.assign(b, { sprinting: true, sprintSent: true, sprintServer: true });
      d.step([hitB(d), B({ forward: 1, sprintKey: true, jump })]);
      const z0 = b.z;
      for (let i = 0; i < 8; i++) d.step([A(), B()]);
      return b.z - z0;
    };
    expect(run(true)).toBeLessThan(run(false) - 0.3);
  });

  it('netherite takes less knockback', () => {
    const m = { ...mover(), vy: 0, armor: 'nnnn' };
    knockback(m, 0.4, 0, 1);
    expect(m.vz).toBeCloseTo(-0.4 * 0.6, 6); // 0.1 for every piece
    const boots = { ...mover(), vy: 0, armor: '---n' };
    knockback(boots, 0.4, 0, 1);
    expect(boots.vz).toBeCloseTo(-0.4 * 0.9, 6);
  });
});

describe('damage rules', () => {
  it('immunity takes the difference', () => {
    const d = fight();
    d.players[0].attackTicker = 5; // 6 at the swing
    d.step([hitB(d), B()]);
    const c1 = 6.5 / 12, first = 7 * (0.2 + 0.8 * c1 * c1);
    expect(20 - d.players[1].health).toBeCloseTo(on(first), 2);
    const hp = d.players[1].health;
    Object.assign(d.players[1], { x: 32.5, z: d.players[0].z + 2, vx: 0, vz: 0 });
    d.step([A(), B()]);
    d.players[0].attackTicker = 100;
    d.step([hitB(d), B()]);
    expect(hp - d.players[1].health).toBeCloseTo(on(7 - first), 2);
  });

  it('sweep only when standing', () => {
    const still = fight();
    still.step([hitB(still), B()]);
    expect(lastHit(events(still))?.sweep).toBe(true);
    const walking = fight('sword', 2.6);
    for (let i = 0; i < 4; i++) walking.step([A({ forward: 1 }), B()]);
    walking.players[0].attackTicker = 100;
    Object.assign(walking.players[1], { z: walking.players[0].z + 2.2 });
    walking.step([A({ forward: 1 }), B()]); // let the new pose be recorded
    walking.step([hitB(walking, { forward: 1 }), B()]);
    const h = lastHit(events(walking));
    expect(h).toBeDefined();
    expect(h?.sweep).toBe(false);
  });

  it('armor cuts damage', () => {
    // Minecraft's own numbers for a hit of 7: 20 points and toughness 8, 12 points of chainmail, 20 and 12.
    for (const [kit, left] of [['sword', 1.89], ['mace_spear', 4.62], ['nethop', 1.79], ['sumo', 7]] as const) {
      expect(on(7, kit), kit).toBeCloseTo(left, 2);
      if (kit === 'sumo') continue; // nothing hurts there
      const d = fight(['sword', kit]);
      d.step([hitB(d), B()]);
      expect(20 - d.players[1].health, kit).toBeCloseTo(left, 2);
    }
  });

  it('no hit over 14', () => {
    const d = fight();
    const hurt = (d as unknown as { hurt(v: number, raw: number, from: number, armor: boolean): { dealt: number } }).hurt.bind(d);
    expect(hurt(1, 100, 0, true).dealt).toBe(COMBAT.maxHitDamage);
    expect(d.players[1].health).toBe(6);
  });
});

describe('shields', () => {
  function raised(kits: KitId | [KitId, KitId], ticks: number, bYaw = 180): Duel {
    const d = fight(kits);
    for (let i = 0; i < ticks; i++) d.step([A(), B({ use: true, yaw: bYaw })]);
    return d;
  }
  it('shield needs 5 ticks', () => {
    // Raised on the first of n ticks, so the shield has been up n ticks when the hit comes.
    const d4 = raised(['sword', 'axe_shield'], 4);
    d4.step([hitB(d4), B({ use: true })]); // useTicks 4 at the hit
    expect(d4.players[1].health).toBeLessThan(20);
    const d5 = raised(['sword', 'axe_shield'], 5);
    d5.step([hitB(d5), B({ use: true })]); // useTicks 5 at the hit
    expect(d5.players[1].health).toBe(20);
    expect(d5.stats[1].blocked).toBe(1);
  });

  // Online, each player sees the other a little late (owner 2026-12-22: "they or u can still hit them THRU the shield").
  it('a shield the attacker still saw up stops the hit; one they saw lowered does not', () => {
    for (const [ago, blocked] of [[3, 1], [0, 0]] as const) {
      const d = raised(['sword', 'axe_shield'], 8);
      d.step([A(), B()]);
      d.step([A(), B()]);
      d.step([hitB(d, { viewTick: d.tick - ago }), B()]);
      expect(d.stats[1].blocked).toBe(blocked);
      expect(d.players[1].health < 20).toBe(!blocked);
    }
  });

  it('an attacker who sees the newest shield is judged by it, not by the older tick the walk is drawn at', () => {
    for (const [newest, blocked] of [[2, 1], [0, 0]] as const) {
      const d = raised(['sword', 'axe_shield'], 8);
      d.step([A(), B()]); // lowered
      d.step([A(), B()]);
      d.step([hitB(d, { viewTick: d.tick - 4, ahead: 4 - newest + 1 }), B()]);
      expect(d.stats[1].blocked).toBe(blocked);
    }
  });

  it('a shield that is up on its holder\'s own screen stops the hit', () => {
    for (const [ago, blocked] of [[4, 1], [1, 0]] as const) {
      const d = raised(['sword', 'axe_shield'], 3);
      d.step([hitB(d), B({ use: true, viewTick: d.tick - ago })]); // up for 3 ticks here, for 3 more on their screen
      expect(d.stats[1].blocked).toBe(blocked);
    }
  });

  it('after an axe knocked the shield down the next hit lands, even if the attacker still saw it up', () => {
    const d = raised('axe_shield', 8);
    d.step([hitB(d), B({ use: true })]);
    d.step([A({ slot: 1 }), B({ use: true })]);
    d.step([hitB(d, { slot: 1, viewTick: d.tick - 3 }), B({ use: true })]);
    expect(d.stats[1].blocked).toBe(1);
    expect(d.players[1].health).toBeLessThan(20);
  });

  it('shield blocks only the front', () => {
    const back = raised(['sword', 'axe_shield'], 8, 0); // facing away from the attacker
    back.step([hitB(back), B({ use: true, yaw: 0 })]);
    expect(back.players[1].health).toBeLessThan(20);
    const front = raised(['sword', 'axe_shield'], 8, 180);
    front.players[1].pitch = 80; // looking down does not matter
    front.step([hitB(front), B({ use: true, pitch: 80 })]);
    expect(front.players[1].health).toBe(20);
  });

  it('blocked hit has no knockback', () => {
    const d = raised(['sword', 'axe_shield'], 8);
    d.step([hitB(d), B({ use: true })]);
    expect(d.players[1].health).toBe(20);
    expect(Math.abs(d.players[1].vz)).toBeLessThan(0.01);
    expect(Math.abs(d.players[0].vz)).toBeLessThan(0.01);
  });

  it('axe disables a shield', () => {
    const d = raised('axe_shield', 8);
    d.step([hitB(d), B({ use: true })]);
    const ev = events(d).find((e) => e.t === 'block');
    expect(ev && ev.t === 'block' && ev.disabled).toBe(true);
    expect(d.players[1].health).toBe(20);
    expect(d.players[1].using).toBe('none');
    // 3 s with no shield
    for (let i = 0; i < 58; i++) {
      d.step([A(), B({ use: true })]);
      expect(d.players[1].using).toBe('none');
    }
    for (let i = 0; i < 3; i++) d.step([A(), B({ use: false })]);
    d.step([A(), B({ use: true })]);
    expect(d.players[1].using).toBe('shield');
  });
});

describe('mace and spear', () => {
  it('smash bonus and cap', () => {
    expect(smashBonus(1.5)).toBe(6);
    expect(smashBonus(3)).toBe(12);
    expect(smashBonus(5)).toBe(16);
    expect(smashBonus(8)).toBe(22);
    expect(smashBonus(10)).toBe(24);
    const smash = (fall: number, ticker: number) => {
      const d = fight('mace_spear');
      for (let i = 0; i < 2; i++) d.step([A({ slot: 1 }), B()]);
      const a = d.players[0];
      Object.assign(a, { onGround: false, fallDistance: fall, y: a.y + 1, vy: -0.3, attackTicker: ticker });
      d.step([hitB(d, { slot: 1, pitch: 30 }), B()]);
      return { dmg: 20 - d.players[1].health, ev: lastHit(events(d)) };
    };
    // Half charge from 1.5 blocks: 5 x (0.2 + 0.8 c^2) + 6, through chainmail.
    const c = 11.5 / 22;
    const half = smash(1.5, 10);
    expect(half.ev?.smash).toBe(true);
    expect(half.dmg).toBeCloseTo(on(5 * (0.2 + 0.8 * c * c) + 6, 'mace_spear'), 2);
    // Full charge from 5 blocks: (5 + 16) x 1.5 is far over the cap of 12.
    expect(smash(5, 100).dmg).toBeCloseTo(on(12, 'mace_spear'), 2);
  });

  it('smash forgives the fall', () => {
    const d = fight('mace_spear');
    for (let i = 0; i < 2; i++) d.step([A({ slot: 1 }), B()]);
    const a = d.players[0];
    Object.assign(a, { onGround: false, fallDistance: 6, y: a.y + 1, vy: -0.5, attackTicker: 100 });
    d.step([hitB(d, { slot: 1, pitch: 30 }), B()]);
    expect(d.players[1].health).toBeLessThan(20);
    expect(a.fallDistance).toBeLessThan(0.2);
    let fall = 0;
    for (let i = 0; i < 30; i++) {
      d.step([A({ slot: 1 }), B()]);
      for (const e of d.drain()) if (e.t === 'env' && e.cause === 'fall' && e.p === 0) fall += e.dmg;
    }
    expect(fall).toBe(0);
  });

  it('missed smash is punishable', () => {
    const d = fight('mace_spear', 6);
    for (let i = 0; i < 2; i++) d.step([A({ slot: 1 }), B()]);
    const a = d.players[0];
    Object.assign(a, { onGround: false, fallDistance: 6, y: a.y + 5, vy: -0.5, attackTicker: 100 });
    d.step([hitB(d, { slot: 1 }), B()]); // out of reach: a miss
    expect(a.stagger).toBe(20);
    let swings = d.stats[0].swings, fall = 0;
    for (let i = 0; i < 19; i++) {
      d.step([A({ slot: 1, attack: true, target: -1 }), B()]);
      for (const e of d.drain()) if (e.t === 'env' && e.cause === 'fall' && e.p === 0) fall += e.dmg;
    }
    expect(d.stats[0].swings).toBe(swings);
    expect(fall).toBeGreaterThan(0); // the fall is not forgiven
  });

  it('spear rules', () => {
    const jab = (gap: number, set: Partial<PlayerState> = {}, ticker = 100, extra: Partial<DuelInput> = {}) => {
      const d = fight(['mace_spear', 'sword'], gap);
      Object.assign(d.players[0], { attackTicker: ticker, ...set });
      d.step([hitB(d, extra), B()]);
      return { d, dmg: 20 - d.players[1].health, ev: lastHit(events(d)) };
    };
    expect(jab(3).dmg).toBeCloseTo(on(6), 2);
    expect(jab(3, {}, 10).d.stats[0].swings).toBe(0); // not fully charged: no jab at all
    expect(jab(1.5).dmg).toBeCloseTo(on(3), 2); // under 2 blocks: half
    const run = jab(3, { sprinting: true, sprintSent: true, sprintServer: true }, 100, { forward: 1, sprintKey: true });
    expect(run.dmg).toBeCloseTo(on(6 * 1.15), 2);
    expect(run.ev?.sprint).toBe(false); // no sprint knockback
    const fall = jab(3, { onGround: false, fallDistance: 0.5, vy: -0.2 });
    expect(fall.ev?.crit).toBe(false);
    expect(weaponStats('diamond_spear').reach).toBe(3.75);
  });
});

describe('bow and wind charge', () => {
  it('bow power curve', () => {
    expect(bowPower(20)).toBe(1);
    expect(bowPower(10)).toBeCloseTo((0.25 + 1) / 3, 6);
    expect(bowPower(1)).toBeLessThan(0.1);
    expect(arrowDamage(1)).toBe(8);
    expect(arrowDamage(0.1)).toBe(3);
  });

  it('arrow flies like Java', () => {
    const d = fight(['uhc', 'sword'], 10);
    for (let i = 0; i < 21; i++) d.step([A({ slot: 2, use: true }), B()]);
    expect(d.players[0].using).toBe('bow');
    d.step([A({ slot: 2, use: false }), B()]);
    expect(d.players[0].arrows).toBe(11);
    const arrow = d.projectiles[0]!;
    expect(arrow.kind).toBe('arrow');
    expect(Math.hypot(arrow.vx, arrow.vy, arrow.vz)).toBeGreaterThan(2.8);
    const v0 = { vy: arrow.vy, vz: arrow.vz };
    d.step([A({ slot: 2 }), B()]);
    if (d.projectiles[0] && !d.projectiles[0].stuck) {
      expect(d.projectiles[0].vy).toBeCloseTo(v0.vy * 0.99 - 0.05, 5);
      expect(d.projectiles[0].vz).toBeCloseTo(v0.vz * 0.99, 5);
    }
    for (let i = 0; i < 10; i++) d.step([A({ slot: 2 }), B()]);
    // A full draw: 8 through diamond.
    expect(20 - d.players[1].health).toBeCloseTo(on(8), 2);
  });

  it('wind charge launch', () => {
    const d = fight('mace_spear', 8);
    const a = d.players[0];
    const y0 = a.y;
    d.step([A({ pitch: 90, use: true }), B()]);
    expect(countOf(a, 'wind_charge')).toBe(5);
    expect(a.windCd).toBe(10);
    let top = a.y, fall = 0;
    for (let i = 0; i < 80; i++) {
      d.step([A({ pitch: 90 }), B()]);
      top = Math.max(top, a.y);
      for (const e of d.drain()) if (e.t === 'env' && e.cause === 'fall') fall += e.dmg;
    }
    // Java: about 7 blocks straight up from a charge thrown at your feet.
    expect(top - y0).toBeGreaterThan(5.5);
    expect(top - y0).toBeLessThan(8);
    expect(a.onGround).toBe(true);
    expect(fall).toBe(0); // fall counts only below where the burst hit
  });
});

describe('healing', () => {
  it('golden apple heals 4 and gives 4', () => {
    const d = fight(['uhc', 'sword'], 6);
    d.players[0].health = 10;
    let ticks = 0;
    while (d.players[0].absorption === 0 && ticks < 60) {
      d.step([A({ slot: 3, use: true }), B()]);
      ticks++;
    }
    expect(ticks).toBeGreaterThanOrEqual(32);
    expect(ticks).toBeLessThanOrEqual(34);
    expect(d.players[0].absorption).toBe(4);
    expect(countOf(d.players[0], 'golden_apple')).toBe(3);
    for (let i = 0; i < 110; i++) d.step([A({ slot: 3 }), B()]);
    expect(d.players[0].health).toBe(14);
  });

  it('potion heals by distance', () => {
    const d = fight('pot', 2);
    d.players[0].health = 10;
    d.players[1].health = 10;
    d.step([A({ potion: true }), B()]);
    expect(d.players[0].health).toBe(16);
    expect(d.players[1].health).toBeCloseTo(10 + 6 * (1 - 2 / 4), 2);
    expect(countOf(d.players[0], 'healing_potion')).toBe(6);
    // 3 s between potions
    for (let i = 0; i < 58; i++) d.step([A({ potion: true }), B()]);
    expect(countOf(d.players[0], 'healing_potion')).toBe(6);
    d.step([A({ potion: true }), B()]);
    d.step([A({ potion: true }), B()]);
    expect(countOf(d.players[0], 'healing_potion')).toBe(5);
  });

  it('smp regenerates slowly', () => {
    const smp = fight('smp', 8);
    smp.players[0].health = 10;
    for (let i = 0; i < 80 * 5; i++) smp.step([A(), B()]);
    expect(smp.players[0].health).toBe(15);
    const sword = fight('sword', 8);
    sword.players[0].health = 10;
    for (let i = 0; i < 400; i++) sword.step([A(), B()]);
    expect(sword.players[0].health).toBe(10);
  });
});

describe('blocks and water', () => {
  /** Look at the floor 2 blocks ahead. */
  const DOWN = (Math.atan2(1.62, 2) * 180) / Math.PI;
  it('blocks place and break', () => {
    const d = fight(['uhc', 'sword'], 8);
    const a = d.players[0];
    d.step([A({ slot: 4, pitch: DOWN, use: true }), B()]);
    const z = Math.floor(a.z + 2);
    expect(d.world.get(32, FLOOR + 1, z)).toBe(Block.Planks);
    expect(d.world.isPlaced(32, FLOOR + 1, z)).toBe(true);
    expect(countOf(a, 'planks')).toBe(63);
    // Break it with the axe: 8 ticks.
    d.step([A({ slot: 1, pitch: DOWN }), B()]);
    let t = 0;
    while (d.world.get(32, FLOOR + 1, z) === Block.Planks && t < 100) {
      d.step([A({ slot: 1, pitch: DOWN, attackHeld: true }), B()]);
      t++;
    }
    expect(t).toBe(8);
    // With the sword: 60 ticks.
    for (let i = 0; i < 8; i++) d.step([A({ slot: 4, pitch: DOWN, use: i === 0 }), B()]);
    t = 0;
    while (d.world.get(32, FLOOR + 1, z) === Block.Planks && t < 100) {
      d.step([A({ slot: 0, pitch: DOWN, attackHeld: true }), B()]);
      t++;
    }
    expect(t).toBe(60);
  });

  it('only placed blocks break', () => {
    const d = fight(['uhc', 'sword'], 8);
    for (let i = 0; i < 200; i++) d.step([A({ slot: 1, pitch: DOWN, attackHeld: true }), B()]);
    expect(d.world.get(32, FLOOR, Math.floor(d.players[0].z + 2))).toBe(Block.Stone);
  });

  it('water spreads 7', () => {
    const d = fight(['uhc', 'sword'], 12);
    const a = d.players[0];
    d.step([A({ slot: 5, pitch: DOWN, use: true }), B()]);
    const z = Math.floor(a.z + 2), y = FLOOR + 1;
    expect(d.world.waterAt(32, y, z)).toBe(8);
    expect(a.inv[5]!.id).toBe('bucket');
    for (let i = 0; i < 5 * 10; i++) d.step([A({ slot: 5 }), B()]);
    expect(d.world.waterAt(32 + 7, y, z)).toBe(1);
    expect(d.world.waterAt(32 + 8, y, z)).toBe(0);
    expect(d.world.waterAt(32, y, z - 7)).toBe(1);
    // Pick the source back up: it all dries up.
    for (let i = 0; i < 6; i++) d.step([A({ slot: 5, pitch: DOWN, use: i === 5 }), B()]);
    expect(a.inv[5]!.id).toBe('water_bucket');
    for (let i = 0; i < 5 * 10; i++) d.step([A({ slot: 5 }), B()]);
    let left = 0;
    for (let x = 20; x < 45; x++) for (let zz = z - 9; zz <= z + 9; zz++) if (d.world.get(x, y, zz) === Block.Water) left++;
    expect(left).toBe(0);
  });

  it('round end removes placed blocks and water', () => {
    const d = fight(['uhc', 'sword'], 8);
    d.step([A({ slot: 4, pitch: DOWN, use: true }), B()]);
    expect(d.world.diff().length).toBe(1);
    d.players[1].health = 0.1;
    Object.assign(d.players[1], { x: 32.5, z: d.players[0].z + 1.5 });
    d.step([A({ slot: 4 }), B()]); // let the new pose be recorded
    d.players[0].attackTicker = 100;
    d.step([hitB(d, { slot: 0 }), B()]);
    expect(d.players[1].alive).toBe(false);
    for (let i = 0; i < 200 && d.phase !== 'countdown'; i++) d.step([null, null]);
    expect(d.phase).toBe('countdown');
    expect(d.world.diff().length).toBe(0);
    expect(countOf(d.players[0], 'planks')).toBe(64);
  });
});

/**
 * Crystal Lite (owner 2026-12-09: "like real crystal but simplified", not a timed bomb): right mouse sets a crystal, it
 * stands until a hit pops it (from either player, or an arrow), and the blast is power 2.5.
 */
describe('crystal', () => {
  /** The crystals are in hand: right mouse sets one, left mouse pops it (the kit of 2026-12-23). */
  const A1 = (o: Parameters<typeof A>[0] = {}) => A({ slot: 1, ...o });
  const DOWN = (Math.atan2(1.62, 2) * 180) / Math.PI;
  /** Player 0 sets a crystal two blocks ahead (on the block at z 22, so it stands at z 22.5). */
  function placed(gap = 8): Duel {
    const d = fight('crystal', gap);
    d.step([A1({ pitch: DOWN, use: true }), B()]);
    expect(d.crystals.length).toBe(1);
    expect(d.crystals[0]).toMatchObject({ x: 32.5, y: 10, z: 22.5, owner: 0 });
    return d;
  }
  const expected = (d: Duel, p: PlayerState) => {
    const c = d.crystals[0]!;
    return Math.min(CRYSTAL.maxDamage, on(blastAt(d.world, c.x, c.y, c.z, CRYSTAL.power, 1, true, p)!.damage, 'crystal'));
  };

  it('stands until it is hit, then goes off at once and hurts everyone close, the one who hit it too', () => {
    const d = placed();
    const a = d.players[0], b = d.players[1];
    expect(a.crystalCd).toBe(0); // no reload
    expect(a.inv[1]).toEqual({ id: 'crystal', n: CRYSTAL.perRound - 1 });
    for (let i = 0; i < 100; i++) d.step([A1(), B()]);
    expect(d.crystals.length).toBe(1); // no timer
    Object.assign(a, { z: 19, vz: 0 });
    Object.assign(b, { z: 23.5, vz: 0 });
    const forA = expected(d, a), forB = expected(d, b);
    expect(forB).toBeGreaterThan(forA);
    d.drain();
    d.step([A1({ attack: true, target: -1 }), B()]);
    const ev = d.drain();
    expect(d.crystals.length).toBe(0);
    expect(ev.filter((e) => e.t === 'burst' && e.kind === 'crystal').length).toBe(1);
    expect(20 - b.health).toBeCloseTo(forB, 1);
    expect(20 - a.health).toBeCloseTo(forA, 1);
    expect(ev.some((e) => e.t === 'hit' && e.a === 0 && e.v === 1 && e.weapon === 'Crystal')).toBe(true);
    expect(a.missTime).toBe(0); // a hit on the crystal is not a swing at air
    expect(a.attackTicker).toBe(0); // and it uses up the charge, as a hit on a player does
  });

  it('the blast is power 2.5: through full netherite about 7 close by (three for a kill), 1.6 at four blocks, nothing from five', () => {
    const d = placed();
    const b = d.players[1];
    for (const [z, want] of [[23.5, 6.9], [26.5, 1.6], [27.6, 0]] as const) {
      Object.assign(b, { z });
      const c = d.crystals[0]!;
      const hit = blastAt(d.world, c.x, c.y, c.z, CRYSTAL.power, 1, true, b);
      const got = hit && hit.impact > 0 ? Math.min(CRYSTAL.maxDamage, on(hit.damage, 'crystal')) : 0;
      expect(got).toBeCloseTo(want, 0);
    }
  });

  it('either player can pop it: the other player popping yours is their hit on you', () => {
    const d = placed();
    const a = d.players[0], b = d.players[1];
    Object.assign(b, { z: 25.8, vz: 0 });
    const forA = expected(d, a);
    d.drain();
    d.step([A1(), B({ attack: true, target: -1 })]);
    const ev = d.drain();
    expect(d.crystals.length).toBe(0);
    expect(20 - a.health).toBeCloseTo(forA, 1);
    expect(ev.some((e) => e.t === 'hit' && e.a === 1 && e.v === 0 && e.weapon === 'Crystal')).toBe(true);
  });

  it('an arrow pops it, and is used up', () => {
    const d = placed();
    d.projectiles.push({ id: 99, kind: 'arrow', owner: 1, x: 32.5, y: 11, z: 27, vx: 0, vy: 0, vz: -1.5, age: 0, stuck: false, dmg: 6 });
    for (let i = 0; i < 6 && d.crystals.length; i++) d.step([A1(), B()]);
    expect(d.crystals.length).toBe(0);
    expect(d.projectiles.some((q) => q.id === 99)).toBe(false);
  });

  it('no reload: the next one goes down 0.2 s later; two stand at once and a third takes the oldest one\'s place', () => {
    const d = placed();
    const first = d.crystals[0]!.id;
    for (let i = 0; i < 4; i++) d.step([A1(), B()]); // the right-click repeat (0.2 s)
    d.players[0].z = 21.5;
    d.step([A1({ pitch: DOWN, use: true }), B()]);
    expect(d.crystals.length).toBe(2);
    for (let i = 0; i < 4; i++) d.step([A1(), B()]);
    d.players[0].z = 22.5;
    d.step([A1({ pitch: DOWN, use: true }), B()]);
    expect(d.crystals.length).toBe(CRYSTAL.maxStanding);
    expect(d.crystals.some((c) => c.id === first)).toBe(false);
    expect(d.crystals.map((c) => c.z).sort()).toEqual([23.5, 24.5]);
    expect(d.players[0].inv[1]!.n).toBe(CRYSTAL.perRound - 3);
  });

  it('the last one used up, none is set until one comes back, 3 s later', () => {
    const d = placed();
    d.players[0].inv[1] = { id: null, n: 0 };
    for (let i = 0; i < 4; i++) d.step([A1(), B()]);
    d.players[0].z = 21.5;
    d.step([A1({ pitch: DOWN, use: true }), B()]);
    expect(d.crystals.length).toBe(1);
    for (let i = 0; i < 60; i++) d.step([A1(), B()]);
    expect(d.players[0].inv[1]).toEqual({ id: 'crystal', n: 1 });
  });

  it('any block, any face: on top of a low wall, or on the floor in front of a high one', () => {
    const d = fight('crystal', 8);
    for (const y of [10, 11, 12]) d.world.set(32, y, 23, Block.Stone); // a wall three high in front of player 0
    d.step([A1({ pitch: 10, use: true }), B()]);
    expect(d.crystals.length).toBe(1);
    expect(d.crystals[0]).toMatchObject({ x: 32.5, y: 10, z: 22.5 });
  });

  it('stands on a block with a plant on it (owner: "place ur crystal everywhere")', () => {
    for (const plant of [Block.TallGrass, Block.FlowerRed, Block.Fern, Block.MushroomRed]) {
      const d = fight('crystal', 8);
      d.world.set(32, 10, 22, plant);
      d.step([A1({ pitch: DOWN, use: true }), B()]);
      expect(d.crystals.length, `plant ${plant}`).toBe(1);
      expect(d.crystals[0]).toMatchObject({ x: 32.5, y: 10, z: 22.5 });
    }
  });

  it('a crystal that cannot stand (a player in the way) is given back', () => {
    const d = fight('crystal', 2);
    d.step([A1({ pitch: DOWN, use: true }), B()]);
    expect(d.crystals.length).toBe(0);
    expect(d.players[0].inv[1]).toEqual({ id: 'crystal', n: CRYSTAL.perRound });
  });

  it('a blast sets off any other crystal inside it', () => {
    const d = placed();
    d.crystals.push({ id: 77, owner: 1, x: 34.5, y: 10, z: 22.5, age: 0 });
    Object.assign(d.players[0], { z: 19 });
    d.drain();
    d.step([A1({ attack: true, target: -1 }), B()]);
    expect(d.crystals.length).toBe(0);
    expect(d.drain().filter((e) => e.t === 'burst' && e.kind === 'crystal').length).toBe(2);
  });
});
