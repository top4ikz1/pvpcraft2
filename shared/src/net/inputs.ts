/**
 * The server's queue of one player's inputs (spec section 41: clients send inputs, the server runs the duel). The duel
 * takes one input per player per tick, but inputs come over the network in bursts: two at a time, a little early or
 * late, or after a short freeze of the connection all at once. This queue is a small jitter buffer that turns them into
 * one input per tick, and never throws a step away.
 *
 * Changed 2026-12-15 (the owner's "you start bugging in one place, like freeze, and you bug"): before, a burst of
 * more than three waiting inputs threw the oldest away. After a freeze of the connection the server had kept running the
 * player with the last keys, then dropped most of what really happened, and the player was snapped across the map.
 * Now:
 * - an input that is late is stood in for by the last one, for GUESS_MOVE_TICKS ticks, then with the movement keys let
 *   go (so a dead connection does not run the player off an edge); it is not counted, so the real one still follows;
 * - inputs beyond what the buffer needs are caught up as extra movement steps (`extra`), none dropped;
 * - the buffer shrinks again by one step when it has held two or more inputs for two seconds (a steadier connection).
 */
import type { DuelInput } from '../sim/duel.ts';
import type { SeqInput } from './protocol.ts';

/** Late ticks stood in for with the keys still held (100 ms); after that the stand-in lets the movement keys go. */
export const GUESS_MOVE_TICKS = 2;
/** More than this many waiting inputs (a burst after a freeze): catch up until KEEP_AFTER_BURST are left. */
export const BURST = 4;
export const KEEP_AFTER_BURST = 1;
/** Ticks the buffer must stay at 2 or more before it gives one step back (2 s). */
export const DRAIN_TICKS = 40;

export interface Taken {
  /** This tick's input. */
  input: DuelInput;
  /** Inputs to apply as extra movement steps before this tick, oldest first (their one-tick presses are moved on). */
  extra: DuelInput[];
  /** `input` stands in for one that is late (net/feed.ts can undo these steps when the real inputs arrive). */
  standIn: boolean;
}

export class InputQueue {
  queue: SeqInput[] = [];
  /** The last input applied: the server tells the player this number. */
  ack = 0;
  /** The input repeated when one is late (one-tick presses cleared). */
  last: DuelInput;
  private carry: SeqInput | null = null;
  private lateRun = 0;
  private low = Infinity;
  private window = 0;

  /** `buffer: false` keeps the old way (the comparison test only): drop the oldest beyond three, no catching up. */
  constructor(last: DuelInput, private readonly buffer = true) {
    this.last = { ...last };
  }

  /** A new connection: the player's computer starts sending from its own count again. */
  reset(): void {
    this.queue = [];
    this.ack = 0;
    this.carry = null;
    this.lateRun = 0;
    this.low = Infinity;
    this.window = 0;
  }

  /** Inputs from one message; repeats and inputs already applied are skipped. */
  push(list: SeqInput[], max: number): void {
    for (const inp of list) {
      if (inp.seq <= this.ack || this.queue.some((q) => q.seq === inp.seq)) continue;
      this.queue.push(inp);
    }
    this.queue.sort((a, b) => a.seq - b.seq);
    if (this.queue.length > max) this.queue.splice(0, this.queue.length - max);
  }

  /** The input for this tick. `connected`: the player's socket is open; `idle` is used when it is not. */
  take(connected: boolean, idle: DuelInput): Taken {
    const extra: DuelInput[] = [];
    if (!this.buffer) {
      while (this.queue.length > 3) {
        const x = this.queue.shift()!;
        this.ack = x.seq;
        if (this.queue[0]) this.queue[0] = mergePresses(this.queue[0], x);
      }
    } else {
      let keep = this.queue.length;
      if (this.queue.length > BURST) keep = KEEP_AFTER_BURST;
      else {
        this.low = Math.min(this.low, this.queue.length);
        if (++this.window >= DRAIN_TICKS) {
          if (this.low >= 2) keep = this.queue.length - 1;
          this.low = Infinity;
          this.window = 0;
        }
      }
      while (this.queue.length > keep) {
        const x = this.queue.shift()!;
        this.ack = x.seq;
        if (x.attack || x.swap || x.potion) this.carry = mergePresses(this.carry, x);
        extra.push({ ...x, attack: false, target: -1, swap: false, potion: false });
      }
    }
    const inp = this.queue.shift();
    if (inp) {
      this.ack = inp.seq;
      this.lateRun = 0;
      const out = this.carry ? mergePresses(inp, this.carry) : inp;
      this.carry = null;
      this.last = { ...out, attack: false, target: -1, swap: false, potion: false };
      return { input: out, extra, standIn: false };
    }
    if (!connected) return { input: idle, extra, standIn: false };
    this.lateRun++;
    if (!this.buffer || this.lateRun <= GUESS_MOVE_TICKS) return { input: this.last, extra, standIn: this.buffer };
    return { input: { ...this.last, forward: 0, strafe: 0, jump: false, sprintKey: false }, extra, standIn: true };
  }
}

/** `a` with the one-tick presses of `b` added (two F presses cancel out). */
function mergePresses(a: SeqInput | null, b: SeqInput): SeqInput {
  if (!a) return { ...b };
  const out: SeqInput = { ...a };
  if (b.attack && !out.attack) Object.assign(out, { attack: true, target: b.target, viewTick: b.viewTick, ahead: b.ahead });
  if (b.swap) out.swap = !out.swap;
  if (b.potion) out.potion = true;
  return out;
}
