/**
 * Learning the game (spec section 12): the playable tutorial (under 3 minutes: move, sprint hit, charge timing,
 * critical, shield, axe disable, win one round) and one advanced lesson per kit with a measurable goal and a saved best,
 * replayable from Training on the Play screen. Both run on this computer on Kickoff (flat and walled: nowhere to fall), against
 * the training dummy (shared/src/bot/dummy.ts) or a bot. A panel on the left says what to do and counts it.
 */
import { h, clear, fmtTime, item } from '../core/dom.ts';
import { settings, keyName } from '../core/settings.ts';
import { sound } from '../core/sound.ts';
import type { LocalHost } from './hosts.ts';
import { Dummy, type DummyOrder } from '../../../shared/src/bot/dummy.ts';
import { spawnPlayer, type PlayerState } from '../../../shared/src/sim/state.ts';
import type { Duel, DuelEvent } from '../../../shared/src/sim/duel.ts';
import { COMBAT, KITS, type KitId } from '../../../shared/src/config/game.ts';
import { KIT_ART } from './kit-art.ts';
import { LESSON_GOALS } from '../../../shared/src/cosmetics/goals.ts';

export const COACH_MAP = 'kickoff';
/** Sumo is learned where it is played. */
export const coachMap = (kit: KitId): string => (KITS[kit].push ? 'thunder_drum' : COACH_MAP);
/** Health comes back below this: one hit does at most 14 (the hard rule), so nobody falls in a safe step. */
const SAFE_HP = 15;

const keys = () => settings.s.keys;
const key = (a: keyof typeof settings.s.keys) => keyName(keys()[a]);
const sprintHow = () => (keys().sprint ? `hold ${key('sprint')}` : `double-tap ${key('forward')}`);

// ------------------------------------------------------------------------------------------------ the tutorial

interface Step {
  id: string;
  title: string;
  text: () => string;
  /** How many times to do it. */
  need: number;
  /** null: the Easy bot plays. */
  dummy: DummyOrder | null;
  /** Health comes back for both while this step runs (nobody can lose a step). */
  safe: boolean;
}

export const TUTORIAL_KIT: KitId = 'axe_shield';

const TUTORIAL: Step[] = [
  { id: 'move', title: 'Move', need: 1, dummy: { mode: 'stand' }, safe: true,
    text: () => `Look around with the mouse. Walk up to the training dummy with ${key('forward')} ${key('left')} ${key('back')} ${key('right')}.` },
  { id: 'sprint', title: 'Sprint hit', need: 1, dummy: { mode: 'stand' }, safe: true,
    text: () => `Step back a few blocks, then sprint at the dummy (${sprintHow()}) and hit it while running. A sprint hit knocks it back further.` },
  { id: 'charge', title: 'Charge timing', need: 3, dummy: { mode: 'stand' }, safe: true,
    text: () => `${['bar', 'thick'].includes(settings.s.hudStyle.charge) ? 'The bar under the crosshair is your attack charge' : 'Watch your attack charge'}. Wait until it is full, then hit (${key('attack')}). Early hits do much less damage. Land 3 full-charge hits.` },
  { id: 'crit', title: 'Critical hit', need: 1, dummy: { mode: 'stand' }, safe: true,
    text: () => `Jump (${key('jump')}) and hit the dummy on the way down, with a full charge. A critical does 1.5 times the damage and throws stars.` },
  { id: 'block', title: 'Shield', need: 2, dummy: { mode: 'attack', slot: 1, gap: 30 }, safe: true,
    text: () => `The dummy attacks now. Hold ${key('use')} to raise your shield toward it, and block 2 of its hits.` },
  { id: 'axe', title: 'Axe disable', need: 1, dummy: { mode: 'shield' }, safe: true,
    text: () => `Now the dummy hides behind its shield. Take your axe (${key('slot1')}) and hit the shield to knock it down for 3 seconds.` },
  { id: 'round', title: 'Win one round', need: 1, dummy: null, safe: false,
    text: () => 'Last step: win a round against an Easy bot. Charge your hits, sprint in, jump for crits and block with your shield.' },
];

// ------------------------------------------------------------------------------------------------ the lessons

export interface Lesson {
  id: string;
  kit: KitId;
  title: string;
  /** The goal in words, shown on the Training card and the start card. */
  goalText: string;
  goal: number;
  unit: string;
  /** Seconds of fighting; 0: until the round ends. */
  secs: number;
  text: () => string;
  /** null: a bot of `level` fights you. */
  dummy: DummyOrder | null;
  level: number;
  /** Where the dummy starts: blocks in front of your spawn and to the side. */
  at: [number, number];
  /** Health comes back for you / for the other player. */
  keepMe: boolean;
  keepThem: boolean;
  /** Items that come back during the lesson. */
  refill?: (p: PlayerState) => void;
  /** What an event scores. */
  points?: (e: DuelEvent, d: Duel) => number;
  /** The lesson is one round: the score is your health left if you win it, 0 if you lose. */
  winRound?: boolean;
  /** The lesson ends when you die. */
  endOnMyDeath?: boolean;
}

export const LESSONS: Lesson[] = [
  { id: 'sword-wtap', kit: 'sword', title: 'Sprint resets', goalText: '6 sprint hits in 30 s', goal: LESSON_GOALS['sword-wtap']!, unit: 'sprint hits', secs: 30,
    dummy: { mode: 'drift' }, level: 0, at: [4, 0], keepMe: true, keepThem: true,
    text: () => `Every hit stops your sprint. Let go of ${key('forward')} and press it again just before each hit (a W-tap), so every hit is a sprint hit with extra knockback. Count your sprint hits in 30 seconds.`,
    points: (e) => (e.t === 'hit' && e.a === 0 && e.sprint ? 1 : 0) },
  { id: 'axe-break', kit: 'axe_shield', title: 'Break and punish', goalText: '4 hits on a lowered shield in 40 s', goal: LESSON_GOALS['axe-break']!, unit: 'hits while its shield is down', secs: 40,
    dummy: { mode: 'shield' }, level: 0, at: [5, 0], keepMe: true, keepThem: true,
    text: () => `The dummy keeps its shield up. Hit the shield with your axe (${key('slot1')}) to knock it down for 3 seconds, then hit the dummy before it comes back up.`,
    points: (e, d) => (e.t === 'hit' && e.a === 0 && d.players[1]!.shieldCd > 0 ? 1 : 0) },
  { id: 'mace-smash', kit: 'mace_spear', title: 'Wind charge smash', goalText: '3 mace smashes in 45 s', goal: LESSON_GOALS['mace-smash']!, unit: 'smashes', secs: 45,
    dummy: { mode: 'stand' }, level: 0, at: [5, 0], keepMe: true, keepThem: true,
    refill: (p) => { if (p.off.id === 'wind_charge' && p.off.n < 1) p.off.n = 5; },
    text: () => `Take the mace (${key('slot2')}). Look at your feet and throw a wind charge (${key('use')}) to fly up, then come down on the dummy and hit it while you fall. Wind charges come back here.`,
    points: (e) => (e.t === 'hit' && e.a === 0 && e.smash ? 1 : 0) },
  { id: 'uhc-bow', kit: 'uhc', title: 'Archery', goalText: '4 arrow hits in 45 s', goal: LESSON_GOALS['uhc-bow']!, unit: 'arrow hits', secs: 45,
    dummy: { mode: 'pace' }, level: 0, at: [8, 0], keepMe: true, keepThem: true,
    refill: (p) => { if (p.arrows < 1) p.arrows = 8; },
    text: () => `Take the bow (${key('slot3')}). Hold ${key('use')} to draw it (a full draw takes 1 second), aim ahead of the walking dummy and let go. The dotted line shows where the arrow flies; it shows only in training. Arrows come back here.`,
    points: (e) => (e.t === 'hit' && e.a === 0 && e.ranged && e.weapon !== 'Crystal' ? 1 : 0) },
  { id: 'pot-timing', kit: 'pot', title: 'Potion timing', goalText: 'Heal 24 HP with potions', goal: LESSON_GOALS['pot-timing']!, unit: 'HP healed', secs: 45,
    dummy: null, level: 1, at: [0, 0], keepMe: false, keepThem: true, endOnMyDeath: true,
    text: () => `A Normal bot fights you and cannot be beaten here. Throw potions at your feet (${key('potion')}) only when you are low enough for all 6 HP to count; healing past full health is wasted. Potions come 3 seconds apart, 45 seconds.`,
    points: (e) => (e.t === 'heal' && e.p === 0 && e.cause === 'potion' ? e.hp : 0) },
  { id: 'smp-round', kit: 'smp', title: 'Win with health to spare', goalText: 'Win a round with 8 HP or more', goal: LESSON_GOALS['smp-round']!, unit: 'HP left', secs: 0,
    dummy: null, level: 1, at: [0, 0], keepMe: false, keepThem: false, winRound: true,
    text: () => `Win one round against a Normal bot. Your score is the health you have left when you win, so block with your shield (${key('use')}) and eat a golden apple when you are low.` },
  { id: 'crystal-blast', kit: 'crystal', title: 'Crystal placement', goalText: '3 blast hits in 60 s', goal: LESSON_GOALS['crystal-blast']!, unit: 'blast hits', secs: 60,
    dummy: { mode: 'drift' }, level: 0, at: [5, 0], keepMe: true, keepThem: true,
    text: () => `Take the crystals (${key('slot2')}). Aim at any block next to the dummy and press ${key('use')} to set one there. Then step back and hit it (${key('attack')}) to make it explode: it hurts everyone close to it, you too, so hit it from as far as you can reach. Crystals come back by themselves.`,
    points: (e) => (e.t === 'hit' && e.a === 0 && e.weapon === 'Crystal' ? 1 : 0) },
  { id: 'nethop-hard', kit: 'nethop', title: 'Beat a Hard bot', goalText: 'Win a round against a Hard bot', goal: LESSON_GOALS['nethop-hard']!, unit: 'HP left', secs: 0,
    dummy: null, level: 2, at: [0, 0], keepMe: false, keepThem: false, winRound: true,
    text: () => `Win one round against a Hard bot. Netherite armor soaks a lot, so the round turns on healing: throw potions (${key('potion')}) and eat golden apples when you are low. Your score is the health you have left. The totem in your other hand saves you once.` },
  { id: 'speed-chase', kit: 'speed', title: 'Hit on the run', goalText: '10 hits in 30 s', goal: LESSON_GOALS['speed-chase']!, unit: 'hits', secs: 30,
    dummy: { mode: 'pace' }, level: 0, at: [9, 0], keepMe: true, keepThem: true,
    text: () => `You run 40% faster here and jump higher. The dummy keeps walking: run past it, turn, and hit it each time you go by with a full charge. Do not stop to fight.`,
    points: (e) => (e.t === 'hit' && e.a === 0 ? 1 : 0) },
  { id: 'sumo-round', kit: 'sumo', title: 'Off the ring', goalText: 'Push a Normal bot off', goal: LESSON_GOALS['sumo-round']!, unit: 'round won', secs: 0,
    dummy: null, level: 1, at: [0, 0], keepMe: false, keepThem: false, winRound: true,
    text: () => `Nothing hurts here: whoever leaves the ring is out. Keep the middle, run into the bot with full-charge sprint hits, and turn so that it has the edge behind it. After 20 seconds every push gets stronger.` },
  { id: 'bow-range', kit: 'bow', title: 'Keep your distance', goalText: '5 arrow hits from 10 blocks in 45 s', goal: LESSON_GOALS['bow-range']!, unit: 'far arrow hits', secs: 45,
    dummy: { mode: 'pace' }, level: 0, at: [15, 0], keepMe: true, keepThem: true,
    text: () => `Only arrows from 10 blocks or more count. Hold ${key('use')} for a full second, aim ahead of the dummy and a little above it, and let go. Your arrows come back by themselves, and a wind charge (${key('slot3')}) pushes away anyone who gets close.`,
    points: (e, d) => (e.t === 'hit' && e.a === 0 && e.weapon === 'Bow' && Math.hypot(d.players[0]!.x - d.players[1]!.x, d.players[0]!.z - d.players[1]!.z) >= 9.5 ? 1 : 0) },
  { id: 'trident-throw', kit: 'trident', title: 'Throw and catch', goalText: '4 trident throws that hit in 40 s', goal: LESSON_GOALS['trident-throw']!, unit: 'throws that hit', secs: 40,
    dummy: { mode: 'pace' }, level: 0, at: [9, 0], keepMe: true, keepThem: true,
    text: () => `Hold ${key('use')} for half a second and let go: the trident flies straight, hits, and comes back to your hand. While it is away, the blue one (${key('slot2')}) is your weapon, and ${key('use')} with it throws you where you look.`,
    points: (e) => (e.t === 'hit' && e.a === 0 && e.weapon === 'Trident' && e.ranged ? 1 : 0) },
  { id: 'fireball-aim', kit: 'fireball', title: 'Light them up', goalText: '4 fireball hits in 40 s', goal: LESSON_GOALS['fireball-aim']!, unit: 'fireball hits', secs: 40,
    dummy: { mode: 'pace' }, level: 0, at: [9, 0], keepMe: true, keepThem: true,
    text: () => `Take the fireballs (${key('slot2')}) and throw one with ${key('use')} at the ground by the dummy's feet: the burst reaches further than the ball. They come back by themselves. One at your own feet throws you high into the air.`,
    points: (e) => (e.t === 'hit' && e.a === 0 && e.v === 1 && e.weapon === 'Fireball' ? 1 : 0) },
  { id: 'cart-boom', kit: 'cart', title: 'Special delivery', goalText: '3 cart blasts in 60 s', goal: LESSON_GOALS['cart-boom']!, unit: 'cart blasts', secs: 60,
    dummy: { mode: 'drift' }, level: 0, at: [5, 0], keepMe: true, keepThem: true,
    refill: (p) => { if (p.arrows < 2) p.arrows = 10; },
    text: () => `Take a TNT cart (${key('slot3')}) and set it by the dummy with ${key('use')}. Step back, take the bow (${key('slot2')}) and shoot the cart: a short draw is enough. Hitting a cart with your hand only takes it away.`,
    points: (e) => (e.t === 'hit' && e.a === 0 && e.v === 1 && e.weapon === 'TNT Cart' ? 1 : 0) },
];

export function lessonById(id: unknown): Lesson | null {
  return LESSONS.find((l) => l.id === id) ?? null;
}

/** The best result saved for a lesson, or null. The tutorial's best time is saved as "tutorial" (seconds). */
export function best(id: string): number | null {
  const v = settings.s.lessons[id];
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

// ------------------------------------------------------------------------------------------------ the coach

export type CoachResult =
  | { kind: 'tutorial'; secs: number; best: number }
  | { kind: 'lesson'; lesson: Lesson; score: number; best: number; met: boolean; newBest: boolean };

export class Coach {
  readonly el = h('div', { class: 'coach', role: 'status', 'aria-live': 'polite' });
  onDone: (r: CoachResult) => void = () => {};
  private dummy = new Dummy(1);
  private step = 0;
  private count = 0;
  private ticks = 0;
  /** Fight ticks in a lesson. */
  private fightTicks = 0;
  private score = 0;
  private lastCharge = 0;
  private between = 0;
  private finished = false;
  private feedback = '';
  private feedbackTimer: ReturnType<typeof setTimeout> | null = null;
  private timerEl = h('span', { class: 'tm num' });

  constructor(private host: LocalHost, readonly lesson: Lesson | null) {}

  get kit(): KitId {
    return this.lesson?.kit ?? TUTORIAL_KIT;
  }

  /** Bot level for the host (the tutorial's last step and the bot lessons). */
  get level(): number {
    return this.lesson ? this.lesson.level : 0;
  }

  /** Is the dummy the other player (rather than the bot) right now? */
  private get order(): DummyOrder | null {
    return this.lesson ? this.lesson.dummy : TUTORIAL[this.step]!.dummy;
  }

  /** Before the first frame: name the dummy, put both players in place, skip the countdown where the dummy plays. */
  begin(): void {
    const host = this.host, d = host.duel;
    if (this.order) {
      host.who[1] = { ...host.who[1]!, nick: 'Training dummy', username: 'dummy', skin: 's6', bot: true };
      this.placeDummy(this.lesson?.at ?? [7, 0]);
      d.players[0]!.protectedTicks = 0;
      d.phase = 'fight';
      d.phaseTicks = 0;
    } else {
      // A bot lesson: a short countdown, then a normal round.
      d.phaseTicks = 60;
    }
    host.opponent = (duel) => (this.order && !this.finished ? this.dummy.think(duel, this.order) : null);
    host.afterStep = () => this.tick();
    host.snapPrev();
  }

  /** The dummy `ahead` blocks in front of my spawn and `side` blocks to the side, facing me. */
  private placeDummy([ahead, side]: [number, number]): void {
    const d = this.host.duel;
    const s = d.map.spawns[0]!;
    const r = (s.yaw * Math.PI) / 180;
    const fx = -Math.sin(r), fz = Math.cos(r), sx = Math.cos(r), sz = Math.sin(r);
    const x = s.x + fx * ahead + sx * side, z = s.z + fz * ahead + sz * side;
    Object.assign(d.players[1]!, spawnPlayer(d.kits[1], { x, y: s.y, z, yaw: s.yaw + 180 }), { protectedTicks: 0 });
    this.dummy.home = { x, z };
    if (this.lesson?.dummy?.mode === 'pace') this.lesson.dummy.path = [x - sx * 8, z - sz * 8, x + sx * 8, z + sz * 8];
  }

  mount(parent: HTMLElement): void {
    parent.append(this.el);
    this.draw();
  }

  /** My swing this tick and its charge (from the controls), to judge "full charge" hits. */
  swing(charge: number): void {
    this.lastCharge = charge;
  }

  event(e: DuelEvent): void {
    if (this.finished) return;
    if (this.lesson) return this.lessonEvent(e);
    const st = TUTORIAL[this.step]!;
    if (this.between) return;
    switch (st.id) {
      case 'sprint':
        if (e.t === 'hit' && e.a === 0) {
          if (e.sprint) this.add();
          else this.say('Not a sprint hit: run at the dummy first, then hit it.');
        }
        break;
      case 'charge':
        if (e.t === 'hit' && e.a === 0) {
          if (this.lastCharge >= COMBAT.strongCharge) this.add();
          else this.say(`Too early: ${e.dmg.toFixed(1)} damage. Wait for the full bar.`);
        }
        break;
      case 'crit':
        if (e.t === 'hit' && e.a === 0) {
          if (e.crit) this.add();
          else if (this.lastCharge < COMBAT.strongCharge) this.say('Wait for the full bar, then jump and hit on the way down.');
          else if (e.sprint) this.say(`That was a sprint hit, and sprinting stops crits. Let go of ${key('forward')}, then jump and hit on the way down.`);
          else this.say('Not a critical: hit while you are falling, not on the way up or on the ground.');
        }
        break;
      case 'block':
        if (e.t === 'block' && e.v === 0) this.add();
        else if (e.t === 'hit' && e.v === 0) this.say('That one got through: hold the shield up before it swings.');
        break;
      case 'axe':
        if (e.t === 'block' && e.a === 0 && e.v === 1) {
          if (e.disabled) this.add();
          else this.say(`Only an axe knocks a shield down. Press ${key('slot1')} for the axe.`);
        }
        break;
      case 'round':
        if (e.t === 'round') {
          if (e.winner === 0) this.add();
          else {
            this.say('The bot won that round. The next one starts in a moment: try again.');
            this.host.duel.score = [0, 0];
          }
        }
        break;
    }
  }

  private lessonEvent(e: DuelEvent): void {
    const l = this.lesson!, d = this.host.duel;
    const pts = l.points?.(e, d) ?? 0;
    if (pts > 0) {
      this.score = Math.round((this.score + pts) * 10) / 10;
      sound.play('count', 'ui', { vol: 0.35, rate: 1.4 });
      this.draw();
    }
    if (l.winRound && e.t === 'round') {
      this.score = e.winner !== 0 ? 0 : l.unit === 'round won' ? 1 : Math.max(1, Math.floor(d.players[0]!.health));
      this.end();
    } else if (l.endOnMyDeath && e.t === 'death' && e.p === 0) this.end();
  }

  /** After every tick. */
  private tick(): void {
    if (this.finished) return;
    const d = this.host.duel;
    this.ticks++;
    const me = d.players[0]!, them = d.players[1]!;
    const keepMe = this.lesson ? this.lesson.keepMe : TUTORIAL[this.step]!.safe;
    const keepThem = this.lesson ? this.lesson.keepThem : TUTORIAL[this.step]!.safe;
    if (keepMe && me.alive && me.health < SAFE_HP) me.health = 20;
    if (keepThem && them.alive && them.health < SAFE_HP) them.health = 20;
    if (this.lesson) {
      this.lesson.refill?.(me);
      if (d.phase === 'fight') this.fightTicks++;
      if (this.lesson.secs && this.fightTicks >= this.lesson.secs * 20) return this.end();
      this.timerEl.textContent = this.lesson.secs ? fmtTime(Math.max(0, this.lesson.secs - this.fightTicks / 20)) : fmtTime(this.fightTicks / 20);
      return;
    }
    this.timerEl.textContent = fmtTime(this.ticks / 20);
    if (this.between > 0 && --this.between === 0) this.next();
    else if (!this.between && TUTORIAL[this.step]!.id === 'move' && Math.hypot(me.x - them.x, me.z - them.z) <= 3) this.add();
  }

  private add(): void {
    const st = TUTORIAL[this.step]!;
    this.count++;
    this.say('');
    if (this.count >= st.need) {
      sound.play('round-win', 'ui', { vol: 0.45 });
      this.between = 24; // a short "done" before the next step
    } else sound.play('count', 'ui', { vol: 0.35, rate: 1.4 });
    this.draw();
  }

  private next(): void {
    if (this.step >= TUTORIAL.length - 1) return this.end();
    this.step++;
    this.count = 0;
    const st = TUTORIAL[this.step]!;
    const d = this.host.duel;
    if (st.id === 'round') {
      // A normal round from the spawns, with a short countdown; the bot takes over from the dummy.
      for (let i = 0; i < 2; i++) Object.assign(d.players[i]!, spawnPlayer(d.kits[i]!, d.map.spawns[i]!));
      this.host.who[1] = { ...this.host.who[1]!, nick: 'Easy bot', username: 'bot', skin: 's3' };
      this.onWho();
      d.phase = 'countdown';
      d.phaseTicks = 60;
      d.events.push({ t: 'phase', phase: 'countdown', round: d.round, score: [...d.score] });
      this.host.snapPrev();
    }
    this.draw();
  }

  /** The other player's name changed (the bot took over). */
  onWho: () => void = () => {};

  private end(): void {
    if (this.finished) return;
    this.finished = true;
    this.host.paused = true;
    if (!this.lesson) {
      const secs = Math.round(this.ticks / 20);
      const prev = best('tutorial');
      const b = prev === null ? secs : Math.min(prev, secs);
      settings.patch({ tutorialDone: true, ...(this.host.modded ? {} : { lessons: { ...settings.s.lessons, tutorial: b } }) });
      this.onDone({ kind: 'tutorial', secs, best: b });
      return;
    }
    const l = this.lesson;
    const prev = best(l.id);
    // A score made with the owner's tools is no best score.
    const real = !this.host.modded, b = prev === null ? this.score : real ? Math.max(prev, this.score) : prev;
    if (real) settings.set('lessons', { ...settings.s.lessons, [l.id]: b });
    this.onDone({ kind: 'lesson', lesson: l, score: this.score, best: b, met: this.score >= l.goal, newBest: real && (prev === null || this.score > prev) });
  }

  private say(text: string): void {
    this.feedback = text;
    if (this.feedbackTimer) clearTimeout(this.feedbackTimer);
    if (text) this.feedbackTimer = setTimeout(() => { this.feedback = ''; this.draw(); }, 3500);
    this.draw();
  }

  private draw(): void {
    clear(this.el);
    if (this.lesson) {
      const l = this.lesson;
      const b = best(l.id);
      this.el.append(
        h('div', { class: 'top' }, h('span', { class: 'row', style: 'gap:6px' }, item(KIT_ART[l.kit], 'px ico s'), `Lesson · ${KITS[l.kit].name}`), this.timerEl),
        h('h3', null, l.title),
        h('p', null, l.text()),
        h('div', { class: 'cscore' }, h('b', { class: 'num' }, String(this.score)), h('span', null, `${l.unit} · goal ${l.goal}`)),
        h('div', { class: 'tiny dim' }, b === null ? 'No best yet' : `Your best: ${b}`));
    } else {
      const st = TUTORIAL[this.step]!;
      const done = this.count >= st.need;
      const pips = h('div', { class: 'steps' }, ...TUTORIAL.map((_, i) => h('i', { class: i < this.step || (i === this.step && done) ? 'on' : i === this.step ? 'cur' : '' })));
      this.el.append(
        h('div', { class: 'top' }, h('span', null, `Tutorial · step ${this.step + 1} of ${TUTORIAL.length}`), this.timerEl),
        pips,
        h('h3', null, done ? h('span', { class: 'ok' }, '✓ ') : null, st.title),
        h('p', null, st.text()),
        st.need > 1 ? h('div', { class: 'cscore' }, h('b', { class: 'num' }, `${Math.min(this.count, st.need)} / ${st.need}`)) : '');
    }
    if (this.feedback) this.el.append(h('div', { class: 'fb' }, this.feedback));
    this.el.classList.toggle('done', !this.lesson && this.count >= TUTORIAL[this.step]!.need);
  }

  dispose(): void {
    if (this.feedbackTimer) clearTimeout(this.feedbackTimer);
    this.host.opponent = null;
    this.host.afterStep = null;
    this.el.remove();
  }
}

/** The tutorial's steps, for the start card. */
export const TUTORIAL_TITLES = TUTORIAL.map((s) => s.title);
