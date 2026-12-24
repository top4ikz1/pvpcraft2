import { describe, expect, it } from 'vitest';
import { throughArmor } from '../src/config/armor.ts';
import { Block, World } from '../src/world/world.ts';
import { skyDojo } from '../src/world/maps.ts';
import { stepMovement, type Mover, type MoveInput } from '../src/sim/physics.ts';
import { Duel, IDLE, type DuelInput, type PlayerState } from '../src/sim/duel.ts';
import { COMBAT, DUEL } from '../src/config/game.ts';
import { Bot } from '../src/bot/bot.ts';
import { readInputs, readSnap, Reader, writeInputs, writeSnap } from '../src/net/protocol.ts';

function flat(): World {
  const w = new World(64, 32, 64);
  for (let x = 0; x < 64; x++) for (let z = 0; z < 64; z++) w.set(x, 9, z, Block.Stone);
  return w;
}
function mover(): Mover {
  return {
    x: 32.5, y: 10, z: 8.5, vx: 0, vy: -0.0784, vz: 0, yaw: 0, pitch: 0, onGround: true, sneaking: false, sprinting: false,
    hCollision: false, fallDistance: 0, jumpDelay: 0, sprintTrigger: 0, prevForward: false, armor: 'iiii',
    fluid: 0, impulseY: NaN,
  };
}
const NONE: MoveInput = { forward: 0, strafe: 0, jump: false, sneak: false, sprintKey: false, yaw: 0, pitch: 0 };

function speedAfter(inp: MoveInput, ticks = 60): number {
  const w = flat(), m = mover();
  let last = 0;
  for (let i = 0; i < ticks; i++) {
    const z0 = m.z;
    stepMovement(w, m, inp, false);
    last = m.z - z0;
  }
  return last * 20; // blocks per second
}

describe('movement (Minecraft Java numbers)', () => {
  it('walks at 4.317 m/s', () => expect(speedAfter({ ...NONE, forward: 1 })).toBeCloseTo(4.317, 2));
  it('sprints at 5.612 m/s with the sprint key', () => expect(speedAfter({ ...NONE, forward: 1, sprintKey: true })).toBeCloseTo(5.612, 2));
  it('sneaks at 1.295 m/s', () => expect(speedAfter({ ...NONE, forward: 1, sneak: true })).toBeCloseTo(1.295, 2));

  it('jumps 1.2522 blocks high and lands after 12 ticks', () => {
    const w = flat(), m = mover();
    stepMovement(w, m, NONE, false);
    const y0 = m.y;
    let top = y0, t = 0;
    stepMovement(w, m, { ...NONE, jump: true }, false);
    t++;
    while (!m.onGround && t < 40) {
      top = Math.max(top, m.y);
      stepMovement(w, m, NONE, false);
      t++;
    }
    expect(top - y0).toBeCloseTo(1.2522, 3);
    expect(t).toBe(12);
  });

  it('double-tap W starts a sprint, a single tap does not', () => {
    const w = flat(), m = mover();
    stepMovement(w, m, { ...NONE, forward: 1 }, false);
    expect(m.sprinting).toBe(false);
    stepMovement(w, m, NONE, false);
    stepMovement(w, m, { ...NONE, forward: 1 }, false);
    expect(m.sprinting).toBe(true);
    stepMovement(w, m, NONE, false);
    expect(m.sprinting).toBe(false);
  });

  it('takes floor(fall - 3) damage on landing', () => {
    const w = flat(), m = mover();
    m.y = 15; // 5 blocks above the floor top (10)
    m.onGround = false;
    let dmg = 0;
    for (let i = 0; i < 60; i++) dmg += stepMovement(w, m, NONE, false).fallDamage;
    expect(dmg).toBe(2);
  });

  it('never walks off an edge while sneaking', () => {
    const w = new World(16, 16, 16);
    for (let x = 0; x < 16; x++) for (let z = 0; z < 8; z++) w.set(x, 4, z, Block.Stone);
    const m = { ...mover(), x: 8.5, y: 5, z: 6.5 };
    for (let i = 0; i < 80; i++) stepMovement(w, m, { ...NONE, forward: 1, sneak: true }, false);
    expect(m.z).toBeLessThan(8.31);
    expect(m.y).toBeCloseTo(5, 5);
  });

  it('a full block stops you (step-up is only 0.6)', () => {
    const w = flat();
    for (let x = 0; x < 64; x++) w.set(x, 10, 12, Block.Stone);
    const m = mover();
    for (let i = 0; i < 40; i++) stepMovement(w, m, { ...NONE, forward: 1 }, false);
    expect(m.z).toBeCloseTo(11.7, 5);
  });
});

function duelInFight(): Duel {
  const d = new Duel(skyDojo(), 'sword');
  while (d.phase !== 'fight') d.step([null, null]);
  return d;
}
/** The open path in front of spawn A on Cloudstep (flat from z 16 to 40 along this x since the 2026-12-09 map). */
const FIGHT_X = 50;
function place(p: PlayerState, x: number, z: number, yaw: number): void {
  p.x = x; p.z = z; p.yaw = yaw; p.vx = 0; p.vz = 0;
}
/** Put the two players 2 blocks apart, facing each other, settled on the ground. */
function faceOff(d: Duel): void {
  const [a, b] = d.players;
  place(a, FIGHT_X, 22, 0);
  place(b, FIGHT_X, 24, 180);
  for (let i = 0; i < 5; i++) d.step([{ ...IDLE, yaw: 0 }, { ...IDLE, yaw: 180 }]);
  d.players[0].attackTicker = 100;
  // The combat tests start after spawn protection (tested on its own below).
  d.players[0].protectedTicks = 0;
  d.players[1].protectedTicks = 0;
}
const swing = (target = 1, extra: Partial<DuelInput> = {}): DuelInput => ({ ...IDLE, yaw: 0, attack: true, target, viewTick: 0, ...extra });

describe('combat', () => {
  it('a fully charged sword hit through diamond armor does 1.89 of 7', () => {
    const d = duelInFight();
    faceOff(d);
    d.step([swing(1, { viewTick: d.tick }), null]);
    expect(d.players[1].health).toBeCloseTo(20 - 1.89, 5);
  });

  it('an instant second swing is weak: 7 x (0.2 + 0.8 x charge^2) before armor', () => {
    const d = duelInFight();
    faceOff(d);
    d.step([swing(1, { viewTick: d.tick }), null]);
    for (let i = 0; i < 11; i++) d.step([{ ...IDLE, yaw: 0 }, { ...IDLE, yaw: 180 }]);
    const p = d.players[1];
    place(p, FIGHT_X, 24, 180);
    d.step([{ ...IDLE, yaw: 0 }, { ...IDLE, yaw: 180 }]);
    const before = p.health;
    // 12 ticks after the first hit: the immunity window (10) is over and charge = (12 + 0.5) / 12, capped at 1...
    // so swing one tick earlier instead: set the ticker to 6 for a half-charged swing.
    d.players[0].attackTicker = 5; // counts up to 6 on the swing tick
    d.step([swing(1, { viewTick: d.tick }), null]);
    const ch = 6.5 / 12;
    expect(before - p.health).toBeCloseTo(Math.round(throughArmor(7 * (0.2 + 0.8 * ch * ch), 'dddd') * 100) / 100, 5);
  });

  it('hits inside the 10-tick immunity window do nothing unless stronger', () => {
    const d = duelInFight();
    faceOff(d);
    d.step([swing(1, { viewTick: d.tick }), null]);
    const hp = d.players[1].health;
    place(d.players[1], FIGHT_X, 24, 180);
    d.step([{ ...IDLE, yaw: 0 }, { ...IDLE, yaw: 180 }]);
    d.players[0].attackTicker = 100;
    d.step([swing(1, { viewTick: d.tick }), null]);
    expect(d.players[1].health).toBe(hp);
  });

  it('a falling hit at full charge crits for 1.5x', () => {
    const d = duelInFight();
    faceOff(d);
    const a = d.players[0];
    a.onGround = false;
    a.fallDistance = 0.4;
    a.y += 0.4;
    d.step([swing(1, { viewTick: d.tick }), null]);
    expect(d.players[1].health).toBeCloseTo(20 - Math.round(throughArmor(7 * 1.5, 'dddd') * 100) / 100, 5);
    expect(d.stats[0].crits).toBe(1);
  });

  it('sprint hits knock back harder and end the sprint', () => {
    const plain = duelInFight();
    faceOff(plain);
    plain.step([swing(1, { viewTick: plain.tick }), null]);
    const v1 = plain.players[1].vz;
    const d = duelInFight();
    faceOff(d);
    Object.assign(d.players[0], { sprinting: true, sprintSent: true, sprintServer: true });
    d.step([swing(1, { viewTick: d.tick, forward: 1, sprintKey: false }), null]);
    expect(d.players[1].vz).toBeGreaterThan(v1 + 0.1);
    expect(d.players[0].sprinting).toBe(false);
    expect(d.stats[0].sprintHits).toBe(1);
  });

  it('no single hit takes a full-health player below 6 HP (14 HP cap)', () => {
    const d = duelInFight();
    faceOff(d);
    // A huge raw hit, as a future mace smash could do.
    const hurt = (d as unknown as { hurt(v: number, raw: number, from: number, armor: boolean): { dealt: number } }).hurt.bind(d);
    const r = hurt(1, 100, 0, true);
    expect(r.dealt).toBe(COMBAT.maxHitDamage);
    expect(d.players[1].health).toBe(6);
  });

  it('spawn protection: hits do nothing at the start of a fight', () => {
    const d = duelInFight();
    faceOff(d);
    d.players[1].protectedTicks = DUEL.spawnProtectTicks;
    d.step([swing(1, { viewTick: d.tick }), null]);
    expect(d.players[1].health).toBe(20);
  });

  it('spawn protection ends the moment you attack', () => {
    const d = duelInFight();
    faceOff(d);
    d.players[1].protectedTicks = DUEL.spawnProtectTicks;
    // B swings at nothing: B's protection is gone, so A's next hit counts.
    d.step([null, { ...IDLE, yaw: 180, attack: true, target: -1 }]);
    expect(d.players[1].protectedTicks).toBe(0);
    d.step([swing(1, { viewTick: d.tick }), null]);
    expect(d.players[1].health).toBeCloseTo(20 - 1.89, 5);
  });

  it('spawn protection runs out after 3 s of fighting, not during the countdown', () => {
    const d = duelInFight();
    expect(d.players[0].protectedTicks).toBe(DUEL.spawnProtectTicks);
    for (let i = 0; i < DUEL.spawnProtectTicks; i++) d.step([null, null]);
    expect(d.players[0].protectedTicks).toBe(0);
    expect(d.players[1].protectedTicks).toBe(0);
  });

  it('cannot hit beyond 3 blocks', () => {
    const d = duelInFight();
    faceOff(d);
    place(d.players[1], FIGHT_X, 26, 180);
    d.step([{ ...IDLE, yaw: 0 }, { ...IDLE, yaw: 180 }]);
    d.players[0].attackTicker = 100;
    d.step([swing(1, { viewTick: d.tick }), null]);
    expect(d.players[1].health).toBe(20);
    expect(d.stats[0].swings).toBe(1);
  });

  it('no attacks or movement during the 5 s countdown', () => {
    const d = new Duel(skyDojo(), 'sword');
    const z0 = d.players[0].z;
    for (let i = 0; i < 20; i++) d.step([{ ...IDLE, forward: 1, attack: true, target: 1 }, null]);
    expect(d.players[0].z).toBeCloseTo(z0, 6);
    expect(d.stats[0].swings).toBe(0);
    expect(d.phase).toBe('countdown');
  });
});

describe('rounds', () => {
  it('first to 3 wins; each round fully resets', () => {
    const d = duelInFight();
    for (let round = 0; round < 3; round++) {
      while (d.phase !== 'fight') d.step([null, null]);
      expect(d.players[1].health).toBe(20);
      d.players[1].health = 1;
      faceOff(d);
      d.step([swing(1, { viewTick: d.tick }), null]);
      expect(d.players[1].alive).toBe(false);
      for (let i = 0; i < DUEL.roundEndTicks + 1; i++) d.step([null, null]);
    }
    expect(d.phase).toBe('matchEnd');
    expect(d.score).toEqual([3, 0]);
    expect(d.winner).toBe(0);
  });

  it('records a death recap with the killer and the weapon', () => {
    const d = duelInFight();
    d.players[1].health = 1;
    faceOff(d);
    d.step([swing(1, { viewTick: d.tick }), null]);
    const ev = d.drain().find((e) => e.t === 'round');
    expect(ev && ev.t === 'round' && ev.recap[1].killedBy).toBe(0);
    expect(ev && ev.t === 'round' && ev.recap[1].weapon).toBe('Diamond Sword');
  });
});

describe('Cloudstep', () => {
  it('is identical after a 180 degree turn (fair spawns)', () => {
    const m = skyDojo(), w = m.world;
    let diff = 0;
    for (let y = 0; y < w.sy; y++) for (let z = 0; z < w.sz; z++) for (let x = 0; x < w.sx; x++) if (w.get(x, y, z) !== w.get(w.sx - 1 - x, y, w.sz - 1 - z)) diff++;
    expect(diff).toBe(0);
    const [a, b] = m.spawns;
    expect(a.x + b.x).toBe(w.sx);
    expect(a.z + b.z).toBe(w.sz);
  });
  it('spawns stand on solid ground with head room', () => {
    const m = skyDojo();
    for (const s of m.spawns) {
      expect(m.world.solid(Math.floor(s.x), s.y - 1, Math.floor(s.z))).toBe(true);
      expect(m.world.solid(Math.floor(s.x), s.y, Math.floor(s.z))).toBe(false);
      expect(m.world.solid(Math.floor(s.x), s.y + 1, Math.floor(s.z))).toBe(false);
    }
  });
});

describe('bots', () => {
  it('two bots finish a duel to 3 without getting stuck', () => {
    const d = new Duel(skyDojo(), 'sword');
    const b0 = new Bot(0, 2, 1), b1 = new Bot(1, 2, 2);
    let t = 0;
    while (d.phase !== 'matchEnd' && t < 20 * 60 * 6) {
      d.step([b0.think(d), b1.think(d)]);
      t++;
    }
    expect(d.phase).toBe('matchEnd');
    expect(Math.max(...d.score)).toBe(3);
    expect(d.stats[0].hits + d.stats[1].hits).toBeGreaterThan(10);
  });
});

describe('protocol', () => {
  it('round-trips inputs and snapshots', () => {
    const ins = [{ ...IDLE, seq: 7, forward: 1, strafe: -1, jump: true, attack: true, target: 1, yaw: 12.5, pitch: -3, viewTick: 99, ahead: 3, slot: 2, potion: true }];
    const back = readInputs(new Reader(writeInputs(ins)).skip());
    expect(back[0]).toMatchObject({ seq: 7, forward: 1, strafe: -1, jump: true, attack: true, target: 1, slot: 2, viewTick: 99, ahead: 3, potion: true });
    const d = duelInFight();
    d.players[1].inv[0]!.n = 1;
    d.players[1].absorption = 3.5;
    const s = { tick: d.tick, phase: d.phase, phaseTicks: d.phaseTicks, round: d.round, score: d.score, ack: 5, players: d.players, projectiles: [{ id: 3, kind: 'arrow' as const, owner: 1, x: 1, y: 2, z: 3, vx: 0.5, vy: -0.1, vz: 0, age: 4, stuck: false, dmg: 6.5 }], crystals: [{ id: 4, owner: 0, x: 5.5, y: 10, z: 6.5, age: 12 }] };
    const r = readSnap(new Reader(writeSnap(s)).skip());
    expect(r.players[1]!).toEqual({ ...d.players[1], lastAttackerTick: 0, x: r.players[1]!.x, y: r.players[1]!.y, z: r.players[1]!.z, vx: r.players[1]!.vx, vy: r.players[1]!.vy, vz: r.players[1]!.vz, yaw: r.players[1]!.yaw, pitch: r.players[1]!.pitch, fallDistance: r.players[1]!.fallDistance, moved: r.players[1]!.moved, impulseY: r.players[1]!.impulseY });
    expect(r.projectiles[0]).toMatchObject({ id: 3, kind: 'arrow', owner: 1, age: 4, dmg: 6.5 });
    expect(r.crystals[0]).toMatchObject({ id: 4, owner: 0, age: 12 });
    expect(r.players[1]!.x).toBeCloseTo(d.players[1].x, 4);
    expect(r.ack).toBe(5);
    expect(r.phase).toBe('fight');
  });
});
