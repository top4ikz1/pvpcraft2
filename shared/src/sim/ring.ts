/**
 * The ring that closes in on a match (spec sections 13 and 14: a team fight after three minutes, Last One Standing from
 * the start). It waits, shrinks to a small circle, waits once more and closes completely, so a round always ends. The
 * steps and the damage are in config/modes.ts.
 */
import type { RingStep } from '../config/modes.ts';

/** What everybody sees of it: how far it reaches now, and in how many ticks it starts to move (0: it is moving). */
export interface RingView { r: number; wait: number; to: number; step: number }

export class Ring {
  step = 0;
  wait: number;
  r: number;
  private from: number;
  private moved = 0;
  constructor(readonly plan: readonly RingStep[], readonly start: number) {
    this.r = this.from = start;
    this.wait = plan[0]?.wait ?? 0;
  }

  /** One tick further. */
  tick(): void {
    const s = this.plan[this.step];
    if (!s) return;
    if (this.wait > 0) {
      this.wait--;
      return;
    }
    this.moved++;
    const to = this.start * s.to;
    this.r = Math.max(to, this.from + (to - this.from) * Math.min(1, this.moved / s.over));
    if (this.moved < s.over) return;
    this.from = this.r = to;
    this.moved = 0;
    this.step++;
    this.wait = this.plan[this.step]?.wait ?? 0;
  }

  get view(): RingView {
    const s = this.plan[this.step];
    return { r: Math.fround(this.r), wait: this.wait, to: Math.fround(this.start * (s?.to ?? 0)), step: this.step };
  }
  /** It is on its last way in: nothing is safe any more. */
  get closing(): boolean {
    return this.step >= this.plan.length - 1 && this.wait <= 0;
  }
  /** The owner's tools: start moving now, wait longer, or go straight to the end. */
  hurry(): void {
    this.wait = 0;
  }
  more(ticks: number): void {
    if (this.step < this.plan.length) this.wait = Math.min(65000, this.wait + ticks);
  }
  end(): void {
    this.from = this.r;
    this.moved = 0;
    this.step = this.plan.length - 1;
    this.wait = 0;
  }
}
