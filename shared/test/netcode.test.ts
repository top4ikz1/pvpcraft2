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
import { Reader, readSnap, writeSnap, type SeqInput } from '../src/net/protocol.ts';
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

/** The state as the player's computer gets it: packed for the network and unpacked again (positions lose precision). */
function overTheNet(p: PlayerState): PlayerState {
  const r = new Reader(writeSnap({ tick: 1, phase: 'fight', phaseTicks: 0, round: 1, score: [0, 0], ack: 0, players: [p, p], projectiles: [], crystals: [] }));
  r.u8();
  return readSnap(r).players[0]!;
}

/** A small room round the player, walls 1 to 3 blocks high: they walk into one all the time. */
function room(w: World, cx: number, cz: number, high: number): void {
  for (let k = -3; k <= 3; k++) for (let y = 10; y < 10 + high; y++) for (const [x, z] of [[cx - 3, cz + k], [cx + 3, cz + k], [cx + k, cz - 3], [cx + k, cz + 3]] as const) w.set(x, y, z, Block.Stone);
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
function play(buffered: boolean, seed: number, jitter: number, stalls = false, walls: { x: number; z: number; high: number } | null = null): Result {
  const d = new Duel(flatMap(), 'sword');
  while (d.phase !== 'fight') d.step([null, null]);
  if (walls) {
    room(d.world, walls.x, walls.z, walls.high);
    Object.assign(d.players[0], { x: walls.x + 0.5, z: walls.z + 0.5 });
  }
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
    if (walls && d.phase !== 'fight') break; // hopped over a low wall and ran off the edge of the test map
    while (up.length && up[0]!.at <= t) q.push(up.shift()!.list, NET.maxInputsQueued);
    if (t % 50 === 0) {
      d.step([f.next(d, true, IDLE), null]);
      down.push({ at: (downAt = Math.max(downAt, t + delay(t))), ack: q.ack, p: overTheNet(d.players[0]), provisional: f.provisional });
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

  // The owner, 2026-12-22: "when u go to like a block and keep on going into it ur player like bugs".
  it.each([1, 2, 3])('walking into walls %i high never shakes the player', (high) => {
    for (const [x, z] of [[20, 24], [37, 50], [71, 66]] as const) expect(play(true, 3 + high, 0, false, { x, z, high })).toMatchObject({ corrections: 0 });
  });
});

// The owner, 2026-12-22: "u or the other players equips their shield but they or u can still hit them THRU the shield".
describe('a shield that is up on screen stops the hit', () => {
  /**
   * Two players face each other for `secs` at `oneWay` ms each way. B raises and lowers a shield at random; A swings at
   * random. Counts the hits that got through although the shield was up (raised for the full 5 ticks) on B's own screen
   * when the hit showed there, or on A's screen when A swung. `later`: how long after B's own screen A's screen shows
   * the shield up, for each raise (ms). `oldFile`: A plays an older game file, which draws the shield with the player,
   * 70 ms in the past, and does not tell the server the newest tick it has.
   */
  function duelOverNet(oneWay: number, secs: number, seed: number, oldFile = false): { hits: number; blocks: number; throughOnB: number; throughOnA: number; later: number[] } {
    const d = new Duel(flatMap(), 'axe_shield');
    while (d.phase !== 'fight') d.step([null, null]);
    const [a, b] = d.players;
    Object.assign(a, { x: 48.5, z: 40.5, yaw: 0, protectedTicks: 0 });
    Object.assign(b, { x: 48.5, z: 42.5, yaw: 180, protectedTicks: 0 });
    const feeds = [new Feed(0, { ...IDLE, yaw: 0, slot: 1 }), new Feed(1, { ...IDLE, yaw: 180 })] as const;
    const r = rng(seed), out = { hits: 0, blocks: 0, throughOnB: 0, throughOnA: 0, later: [] as number[] };
    const first = d.tick + 1; // the tick the first snapshot carries
    let seqA = 0, seqB = 0, up = false, flipAt = 0, upTicks = -1; // upTicks: how long the shield is up on B's own screen
    const wire: { at: number; run: () => void }[] = [];
    const send = (at: number, run: () => void) => wire.push({ at, run });
    const snaps: { at: number; tick: number; up: boolean }[] = [];
    let upA = false; // the last swing of A: was the shield up on A's screen?
    let raisedAt = -1; // when it was up on B's own screen, until A's screen shows it too
    let shownA = false;
    const swings = new Map<number, boolean>();
    for (let t = 0; t < secs * 1000; t++) {
      for (let k = wire.length - 1; k >= 0; k--) if (wire[k]!.at <= t) wire.splice(k, 1)[0]!.run();
      // What a screen shows of the other player: snapshots that have arrived, drawn 70 ms late.
      const view = () => Math.floor((t - oneWay - NET.interpMinMs) / 50) + first;
      if (t % 50 === 0) {
        Object.assign(a, { x: 48.5, y: 10, z: 40.5, vx: 0, vz: 0, health: 20 });
        Object.assign(b, { x: 48.5, y: 10, z: 42.5, vx: 0, vz: 0, health: 20, invulnerableTime: 0 });
        d.step([feeds[0].next(d, true, { ...IDLE, slot: 1 }), feeds[1].next(d, true, { ...IDLE, yaw: 180 })]);
        const swing = feeds[0].q.ack;
        for (const e of d.drain()) {
          if (e.t === 'block') out.blocks++;
          if (e.t !== 'hit' || e.v !== 1) continue;
          out.hits++;
          if (swings.get(swing)) out.throughOnA++;
          send(t + oneWay, () => { if (upTicks >= 5) out.throughOnB++; });
        }
        snaps.push({ at: t + oneWay, tick: d.tick, up: b.using === 'shield' && d.shieldShown(1) >= 5 });
      }
      const onA = (oldFile ? snaps.filter((s) => s.at <= t && s.tick <= view() + 1) : snaps.filter((s) => s.at <= t)).pop();
      if (onA?.up && !shownA) out.later.push(raisedAt >= 0 ? t - raisedAt : 0);
      if (onA && onA.up !== shownA) { shownA = onA.up; raisedAt = -1; }
      while (snaps.length > 30) snaps.shift();
      if (t % 50 === 20) {
        const v = view();
        // B: the shield, on their own screen at once.
        if (t >= flipAt) { up = !up; flipAt = t + 150 + r() * 700; }
        upTicks = up ? upTicks + 1 : -1;
        if (upTicks === 5 && !shownA) raisedAt = t;
        if (!up) raisedAt = -1;
        const ib: SeqInput = { ...IDLE, yaw: 180, use: up, viewTick: Math.max(0, v), seq: ++seqB };
        send(t + oneWay, () => feeds[1].q.push([ib], 40));
        // A: swings now and then with the sword (an axe would knock the shield down).
        const newest = snaps.filter((s) => s.at <= t).pop();
        upA = shownA;
        const ahead = oldFile || !newest ? 0 : newest.tick - v + 1;
        const attack = r() < 0.25;
        const ia: SeqInput = { ...IDLE, yaw: 0, slot: 1, attack, target: attack ? 1 : -1, viewTick: Math.max(0, v), ahead, seq: ++seqA };
        if (attack) swings.set(seqA, upA);
        send(t + oneWay, () => feeds[0].q.push([ia], 40));
      }
    }
    return out;
  }
  it.each([10, 40, 70])('at %i ms each way', (oneWay) => {
    const res = duelOverNet(oneWay, 120, 5);
    expect(res.hits).toBeGreaterThan(40);
    expect(res.blocks).toBeGreaterThan(40);
    expect(res).toMatchObject({ throughOnB: 0, throughOnA: 0 });
  });
  it.each([10, 40, 70])('at %i ms each way, against an older game file', (oneWay) => {
    const res = duelOverNet(oneWay, 120, 6, true);
    expect(res.hits).toBeGreaterThan(40);
    expect(res).toMatchObject({ throughOnB: 0, throughOnA: 0 });
  });

  // The owner, 2026-12-22: "first person puts his shield up and olny after like ... a couple tenths of a second it puts
  // up on the other persons screen". It was 116, 175 and 235 ms late at these pings.
  it.each([10, 40, 70])('and is up on both screens at the same time, at %i ms each way', (oneWay) => {
    const { later } = duelOverNet(oneWay, 120, 7);
    expect(later.length).toBeGreaterThan(40);
    expect(later.reduce((a, b) => a + b, 0) / later.length).toBeLessThan(25);
    expect(Math.max(...later)).toBeLessThanOrEqual(60);
  });
});
