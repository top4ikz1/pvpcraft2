/**
 * The training dummy (section 12): each tutorial and lesson step needs it to do one thing reliably, through the same
 * checks a player's inputs go through.
 */
import { describe, expect, it } from 'vitest';
import { Duel, type DuelEvent } from '../src/sim/duel.ts';
import { Dummy } from '../src/bot/dummy.ts';
import { MAPS } from '../src/world/maps.ts';
import { eyeHeight } from '../src/sim/physics.ts';
import { IDLE, spawnPlayer, type DuelInput } from '../src/sim/state.ts';
import { charge } from '../src/sim/control.ts';
import { weaponStats } from '../src/config/game.ts';

/** Vine Court in the Axe and Shield kit with the dummy `ahead` blocks in front of me, fighting already. */
function setup(ahead: number) {
  const d = new Duel(MAPS['vine_court']!(), 'axe_shield', 3);
  const s = d.map.spawns[0]!;
  Object.assign(d.players[1], spawnPlayer('axe_shield', { x: s.x, y: s.y, z: s.z + ahead, yaw: 180 }), { protectedTicks: 0 });
  d.players[0].protectedTicks = 0;
  d.phase = 'fight';
  d.phaseTicks = 0;
  const dummy = new Dummy(1);
  dummy.home = { x: s.x, z: s.z + ahead };
  return { d, dummy, s };
}

/** My input: look at the dummy's chest. */
function look(d: Duel, extra: Partial<DuelInput> = {}): DuelInput {
  const p = d.players[0], o = d.players[1];
  const dx = o.x - p.x, dz = o.z - p.z, dy = o.y + 1.1 - (p.y + eyeHeight(p));
  return { ...IDLE, yaw: (-Math.atan2(dx, dz) * 180) / Math.PI, pitch: (-Math.atan2(dy, Math.hypot(dx, dz)) * 180) / Math.PI, viewTick: d.tick, ...extra };
}

function run(d: Duel, ticks: number, mine: () => DuelInput, theirs: () => DuelInput): DuelEvent[] {
  const all: DuelEvent[] = [];
  for (let t = 0; t < ticks; t++) {
    d.step([mine(), theirs()]);
    all.push(...d.drain());
  }
  return all;
}

describe('training dummy', () => {
  it('attack: walks up and swings its sword, so a raised shield blocks its hits', () => {
    const { d, dummy } = setup(5);
    const ev = run(d, 20 * 8, () => look(d, { use: true }), () => dummy.think(d, { mode: 'attack', slot: 1, gap: 30 }));
    const blocks = ev.filter((e) => e.t === 'block' && e.v === 0 && !e.disabled).length;
    expect(blocks).toBeGreaterThanOrEqual(2);
    expect(d.players[1].slot).toBe(1); // the sword, so my shield is never knocked down
  });

  it('attack: without a shield its hits land, about one every 1.5 s', () => {
    const { d, dummy } = setup(5);
    const ev = run(d, 20 * 8, () => look(d), () => dummy.think(d, { mode: 'attack', slot: 1, gap: 30 }));
    const hits = ev.filter((e) => e.t === 'hit' && e.a === 1).length;
    expect(hits).toBeGreaterThanOrEqual(3);
    expect(hits).toBeLessThanOrEqual(6);
  });

  it('shield: keeps the shield up; a sword is blocked, a full-charge axe hit knocks it down', () => {
    const { d, dummy } = setup(2.5);
    const order = { mode: 'shield' as const };
    // Let it raise the shield (5 ticks), then swing the sword (slot 1) at full charge.
    run(d, 20, () => look(d, { slot: 1 }), () => dummy.think(d, order));
    let ev = run(d, 1, () => look(d, { slot: 1, attack: true, target: 1 }), () => dummy.think(d, order));
    expect(ev.some((e) => e.t === 'block' && e.a === 0 && !e.disabled)).toBe(true);
    // Now the axe (slot 0), at full charge.
    run(d, 25, () => look(d, { slot: 0 }), () => dummy.think(d, order));
    expect(charge(d.players[0], weaponStats('diamond_axe').cooldownTicks)).toBe(1);
    ev = run(d, 1, () => look(d, { slot: 0, attack: true, target: 1 }), () => dummy.think(d, order));
    expect(ev.some((e) => e.t === 'block' && e.a === 0 && e.disabled)).toBe(true);
    expect(d.players[1].shieldCd).toBeGreaterThan(0);
    // While it is down, a hit gets through.
    run(d, 12, () => look(d, { slot: 1 }), () => dummy.think(d, order));
    ev = run(d, 1, () => look(d, { slot: 1, attack: true, target: 1 }), () => dummy.think(d, order));
    expect(ev.some((e) => e.t === 'hit' && e.a === 0)).toBe(true);
  });

  it('stand: walks back to its spot after being pushed away', () => {
    const { d, dummy } = setup(7);
    d.players[1].x += 3;
    run(d, 20 * 4, () => look(d), () => dummy.think(d, { mode: 'stand' }));
    expect(Math.hypot(d.players[1].x - dummy.home.x, d.players[1].z - dummy.home.z)).toBeLessThan(1);
  });

  it('pace: walks from one end to the other and back', () => {
    const { d, dummy, s } = setup(8);
    const path: [number, number, number, number] = [s.x - 6, s.z + 8, s.x + 6, s.z + 8];
    const xs: number[] = [];
    run(d, 20 * 10, () => look(d), () => {
      xs.push(d.players[1].x);
      return dummy.think(d, { mode: 'pace', path });
    });
    expect(Math.min(...xs)).toBeLessThan(s.x - 5);
    expect(Math.max(...xs)).toBeGreaterThan(s.x + 5);
  });

  it('drift: stays 3 to 5 blocks away and moves from side to side', () => {
    const { d, dummy } = setup(8);
    const ds: number[] = [];
    run(d, 20 * 10, () => look(d), () => {
      ds.push(Math.hypot(d.players[1].x - d.players[0].x, d.players[1].z - d.players[0].z));
      return dummy.think(d, { mode: 'drift' });
    });
    const late = ds.slice(60);
    expect(Math.max(...late)).toBeLessThan(5.5);
    expect(Math.min(...late)).toBeGreaterThan(2.5);
  });
});
