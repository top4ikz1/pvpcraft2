/**
 * A duel over a simulated bad connection (80-100 ms ping with jitter): the player's own screen predicts their moves and
 * the server's answers correct it. Every correction is a jerk on screen (the owner's "you start bugging in one place").
 * The server's input queue (net/inputs.ts) must keep the two in step; the old way is run too, to show the difference.
 */
import { describe, expect, it } from 'vitest';
import { Block, World, type MapDef } from '../src/world/world.ts';
import { Duel, IDLE, type DuelInput, type PlayerState } from '../src/sim/duel.ts';
import { control, moveSelf } from '../src/sim/control.ts';
import { clonePlayer } from '../src/sim/state.ts';
import { Feed } from '../src/net/feed.ts';
import type { SeqInput } from '../src/net/protocol.ts';
import { NET } from '../src/config/game.ts';

function flatMap(): MapDef {
  const w = new World(96, 32, 96);
  for (let x = 0; x < 96; x++) for (let z = 0; z < 96; z++) w.set(x, 9, z, Block.Stone);
  return {
    id: 'flat', name: 'Flat', theme: 'test', world: w,
    spawns: [{ x: 48.5, y: 10, z: 40.5, yaw: 0 }, { x: 20.5, y: 10, z: 80.5, yaw: 180 }],
    view: { x: 0, y: 20, z: 0, yaw: 0, pitch: 0 }, skyTop: 0, skyHorizon: 0, fog: 0,
    voidY: -24, below: 'void', notes: { size: '', hazards: '', features: '' },
  };
}

function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Run in circles with jumps, changing keys now and then, as a player strafing around would. */
function script(tick: number, r: () => number, held: { forward: number; strafe: number; jump: boolean }): DuelInput {
  if (tick % 13 === 0) {
    held.forward = r() < 0.8 ? 1 : 0;
    held.strafe = r() < 0.3 ? -1 : r() < 0.5 ? 1 : 0;
    held.jump = r() < 0.3;
  }
  return { ...IDLE, forward: held.forward, strafe: held.strafe, jump: held.jump, sprintKey: true, yaw: (tick * 3) % 360, pitch: 0 };
}

interface Result { corrections: number; worst: number; snaps: number }

/** 40 s of play. `jitter`: extra one-way delay, 0..jitter ms on top of 45 ms (TCP keeps the order). */
function play(buffered: boolean, seed: number, jitter: number, stalls = false): Result {
  const d = new Duel(flatMap(), 'sword');
  while (d.phase !== 'fight') d.step([null, null]);
  d.players[0].protectedTicks = 0;
  const f = new Feed(0, { ...IDLE, yaw: d.players[0].yaw }, buffered);
  const q = f.q;
  const r = rng(seed), keys = rng(seed + 7);
  // A freeze of the connection now and then (stalls): nothing gets through for 300-600 ms, then all of it at once.
  const frozen = (t: number) => stalls && t % 5000 > 4000 && t % 5000 < 4000 + 300 + ((t / 5000) | 0) % 4 * 100;
  const delay = (t: number) => {
    let at = t + 45 + r() * jitter;
    while (frozen(at)) at++;
    return at - t;
  };
  let pred = clonePlayer(d.players[0]);
  let pending: SeqInput[] = [], outbox: SeqInput[] = [];
  let seq = 0, upAt = 0, downAt = 0, ctick = 0;
  const up: { at: number; list: SeqInput[] }[] = [];
  const down: { at: number; ack: number; p: PlayerState; provisional: boolean }[] = [];
  const held = { forward: 0, strafe: 0, jump: false };
  const res: Result = { corrections: 0, worst: 0, snaps: 0 };
  for (let t = 0; t < 40_000; t++) {
    while (up.length && up[0]!.at <= t) q.push(up.shift()!.list, NET.maxInputsQueued);
    if (t % 50 === 0) {
      d.step([f.next(d, true, IDLE), null]);
      down.push({ at: (downAt = Math.max(downAt, t + delay(t))), ack: q.ack, p: clonePlayer(d.players[0]), provisional: f.provisional });
    }
    // Everything that arrives at the same moment is handled in one frame: only the net change shows on screen.
    if (down.length && down[0]!.at <= t) {
      const was = pred;
      while (down.length && down[0]!.at <= t) {
        const s = down.shift()!;
        res.snaps++;
        if (s.provisional) continue; // the server may still undo these steps: keep the prediction
        pending = pending.filter((p) => p.seq > s.ack);
        const p = clonePlayer(s.p);
        for (const inp of pending) {
          control(d.world, p, inp, false, d.tick);
          moveSelf(d.world, p, inp, false);
        }
        pred = p;
      }
      const err = Math.hypot(pred.x - was.x, pred.y - was.y, pred.z - was.z);
      if (t > 2000 && err > 0.01) res.corrections++;
      if (t > 2000) res.worst = Math.max(res.worst, err);
    }
    if (t % 50 === 17) {
      const inp: SeqInput = { ...script(ctick++, keys, held), seq: ++seq };
      control(d.world, pred, inp, false, d.tick);
      moveSelf(d.world, pred, inp, false);
      pending.push(inp);
      outbox.push(inp);
      if (outbox.length >= NET.inputBatchTicks) {
        up.push({ at: (upAt = Math.max(upAt, t + delay(t))), list: outbox });
        outbox = [];
      }
    }
  }
  return res;
}

describe('netcode on a bad connection', () => {
  it('the player is never pulled back when inputs arrive late or in bursts (80-200 ms ping)', () => {
    for (const seed of [1, 2]) {
      for (const jitter of [100, 150]) {
        const old = play(false, seed, jitter);
        const now = play(true, seed, jitter);
        // The old queue jerked the player dozens of times in 40 s; the jitter buffer never does.
        expect(old.corrections).toBeGreaterThan(30);
        expect(now.corrections).toBe(0);
      }
    }
  });

  it('a freeze of the connection (300-600 ms) ends without a snap back', () => {
    for (const seed of [1, 2]) {
      const old = play(false, seed, 40, true);
      const now = play(true, seed, 40, true);
      expect(old.worst).toBeGreaterThan(2); // blocks: the old way snapped the player across the arena
      expect(now.corrections).toBe(0);
    }
  });

  it('a steady connection needs no corrections at all', () => {
    expect(play(true, 5, 0).corrections).toBe(0);
  });
});
