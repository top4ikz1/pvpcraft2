/**
 * One player's inputs on the server, fed to the duel one tick at a time (net/inputs.ts is the jitter buffer). When the
 * connection froze for a moment, the server stood in for the missing inputs with the last keys and then stood still;
 * once the real inputs arrive, those stand-in steps are undone, if nothing touched the player meanwhile, and the real
 * ones are played instead. The player's own screen then agrees with the server exactly: no snap back after a lag spike
 * (the owner's "you start bugging in one place, like freeze, and you bug", 2026-12-15). The other player sees them
 * stand for that moment and then move on, as in any game when someone lags.
 */
import type { Duel, DuelInput, Phase, PlayerState } from '../sim/duel.ts';
import { clonePlayer } from '../sim/state.ts';
import { InputQueue } from './inputs.ts';

export class Feed {
  readonly q: InputQueue;
  private saved: { p: PlayerState; touched: number; round: number; phase: Phase } | null = null;

  /** `buffer: false` is the old way (comparison test only): no jitter buffer, no catching up, no undoing. */
  constructor(readonly i: number, last: DuelInput, readonly buffer = true) {
    this.q = new InputQueue(last, buffer);
  }

  reset(): void {
    this.q.reset();
    this.saved = null;
  }

  /**
   * The player's state on the server includes stood-in steps that may still be undone: their own screen keeps its
   * prediction instead of jumping to it (sent in the snapshot; before this the screen jumped there and back).
   */
  get provisional(): boolean {
    return this.saved !== null;
  }

  /** This tick's input for the player, after catching up on a burst. Call right before duel.step. */
  next(d: Duel, connected: boolean, idle: DuelInput): DuelInput {
    const t = this.q.take(connected, idle);
    const p = d.players[this.i]!;
    const gifts = d.gifts[this.i]!;
    if (!this.saved) gifts.length = 0;
    if (t.standIn) {
      this.saved ??= { p: clonePlayer(p), touched: d.touched[this.i] ?? 0, round: d.round, phase: d.phase };
    } else if (this.saved) {
      const s = this.saved;
      this.saved = null;
      if (connected && s.round === d.round && s.phase === d.phase && s.touched === (d.touched[this.i] ?? 0) && s.p.alive && p.alive) {
        Object.assign(p, s.p);
        for (const give of gifts) give(p); // a kit, a thing bought, a trident caught meanwhile: still theirs
      }
      gifts.length = 0;
    }
    for (const x of t.extra) d.catchUp(this.i, x);
    return t.input;
  }
}
