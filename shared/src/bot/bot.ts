/**
 * Training and fill-in bot that plays like a person (spec sections 19, 34 and 35). Reworked 2026-12-07 after the
 * owner found even Easy too hard, as if it had no delay, and not like a real player.
 *
 * How it is built, like a person at a keyboard and mouse:
 * - Eyes: it sees the other player a few ticks late (BOT_LEVELS seeTicks) and only what a player can see: where they
 *   are and how they move, what they hold, a raised shield, eating or drawing a bow, a swing, the red hurt flash and
 *   the health bar the HUD shows. Never their keys, their cooldowns or anything else hidden.
 * - Reactions: something new (you step into reach, raise your shield, start eating) is acted on only after a
 *   reaction time drawn each time from the level's mean and spread.
 * - Decisions: where to walk, which way to strafe, which item to use are decided a few times a second, not every
 *   tick; between decisions it keeps doing what it decided. Sometimes it pauses.
 * - Hand: the crosshair follows the target like a hand on a mouse: it lags, overshoots quick turns a little, wanders
 *   and shakes, and a hit taken throws it off. It clicks when it believes its crosshair is on you (where it saw you,
 *   led a little); the hit itself is checked against where you really are, like anyone's. So strafing makes it miss.
 * - Habits: each bot has a favourite strafe side and its own rhythm; personalities (rusher, defender, trickster,
 *   coach) change spacing, shield use, aggression and tricks; within a match it adapts a little (leads your usual
 *   strafe side, keeps the axe out against a shield user, gets careful after losing a round).
 * - Finding the way (2026-12-09, bigger maps with levels, buildings and caves): when walking straight at you would not
 *   get there (you are up a tower, across a bridge, through a cave), it follows a path a player could walk (nav.ts),
 *   looking where it goes, and fights as usual once you are close and on its level.
 * - In a team fight or a crowd (2026-12-23) it fights one player at a time: the nearest it could reach, rather the one it
 *   is on already, one who just hit it, or one its team mates leave alone. It keeps inside the closing ring, walks round
 *   its team mates and fetches what lies on the arena when it needs it and nobody is on it.
 * Its swings and items go through the same checks as a player's. Bots always carry the BOT tag in the UI.
 */
import { BOT_LEVELS, BOW, CRYSTAL, ITEMS, KITS, weaponStats, type BotLevel, type ItemId, type UseKind } from '../config/game.ts';
import type { Crystal, Duel } from '../sim/duel.ts';
import { aimBlock, charge } from '../sim/control.ts';
import { eyeHeight, lookVector } from '../sim/physics.ts';
import { rayBlock } from '../sim/ray.ts';
import { blocking, countOf, IDLE, mainItem, type DuelInput, type PlayerState } from '../sim/state.ts';
import { Block, isSolidBlock } from '../world/world.ts';
import { rng } from '../util/rng.ts';
import { findPath, groundCell, lineClear, pathLength, type Cell } from './nav.ts';
import { FlagJob, type Job } from './flag-job.ts';
import { BedJob } from './bed-job.ts';
import { KIT_MODES, KitMoves, keepsAway, type KitMode } from './kit-moves.ts';
import { Flags } from '../sim/flags.ts';

/** Personalities (section 35). 'plain' is the level's own way of playing. */
export type BotStyle = 'plain' | 'rusher' | 'defender' | 'trickster' | 'coach';

interface StyleTune {
  /** Distance it likes to fight at (the spear always wants about 2.8). */
  spacing: number;
  /** Chance a decision in range is to press forward rather than hold. */
  press: number;
  /** Backs off when closer than it likes. */
  backOff: boolean;
  blockMul: number;
  chargeAdd: number;
  /** Health to heal at, added to the level's. */
  healAdd: number;
  /** Chance to run off before eating when the other player is close. */
  retreat: number;
  strafeMul: number;
  wtapMul: number;
  /** Item tricks (wind charge mace jumps, wind charges) more or less often. */
  tricks: number;
  /** Chance a decision is a feint (in, then out). */
  feint: number;
  /** Keeps the shield up even against an axe (and gets it knocked out). */
  stubbornShield: boolean;
  /** Eases off after your mistakes (coach). */
  easeOff: boolean;
  /** Chance a tick of a wild swing from too far (trickster: "sometimes misses big"). */
  wild: number;
}

export const STYLES: Record<BotStyle, StyleTune> = {
  plain: { spacing: 2.3, press: 0.5, backOff: true, blockMul: 1, chargeAdd: 0, healAdd: 0, retreat: 0.6, strafeMul: 1, wtapMul: 1, tricks: 1, feint: 0, stubbornShield: false, easeOff: false, wild: 0 },
  // Reckless Rusher: sprints in, chains attacks, overextends, punishable.
  rusher: { spacing: 1.2, press: 1, backOff: false, blockMul: 0.25, chargeAdd: -0.14, healAdd: -3, retreat: 0.1, strafeMul: 0.5, wtapMul: 1.2, tricks: 0.6, feint: 0, stubbornShield: false, easeOff: false, wild: 0.004 },
  // Patient Defender: shields, waits for charge, counters, vulnerable to axes.
  defender: { spacing: 2.9, press: 0.2, backOff: true, blockMul: 2.2, chargeAdd: 0.06, healAdd: 2, retreat: 0.9, strafeMul: 0.8, wtapMul: 0.6, tricks: 0.5, feint: 0, stubbornShield: true, easeOff: false, wild: 0 },
  // Trickster: feints, wind charge mace jumps, odd strafing, sometimes misses big.
  trickster: { spacing: 2.6, press: 0.55, backOff: true, blockMul: 0.8, chargeAdd: -0.04, healAdd: 0, retreat: 0.6, strafeMul: 1.4, wtapMul: 1, tricks: 3, feint: 0.18, stubbornShield: false, easeOff: false, wild: 0.012 },
  // Coach: friendly, eases off after your mistakes in practice, gives one tip after the fight (result screen).
  coach: { spacing: 2.4, press: 0.5, backOff: true, blockMul: 1, chargeAdd: 0, healAdd: 0, retreat: 0.6, strafeMul: 1, wtapMul: 1, tricks: 1, feint: 0, stubbornShield: false, easeOff: true, wild: 0 },
};

/** What the bot can see of the other player at one moment. */
export interface Seen {
  x: number; y: number; z: number; vx: number; vz: number;
  alive: boolean; onGround: boolean; blocking: boolean; using: UseKind; held: ItemId | null;
  swingTick: number; health: number;
}

type Mode = 'fight' | 'bow' | 'eat' | 'retreat' | 'launch' | 'crystal' | 'wind' | KitMode;

function wrapDeg(a: number): number {
  a %= 360;
  if (a >= 180) a -= 360;
  if (a < -180) a += 360;
  return a;
}

/** Yaw and pitch (degrees, Minecraft convention) from an eye to a point. */
function lookAt(ex: number, ey: number, ez: number, tx: number, ty: number, tz: number): [number, number] {
  const dx = tx - ex, dy = ty - ey, dz = tz - ez;
  return [(-Math.atan2(dx, dz) * 180) / Math.PI, (-Math.atan2(dy, Math.max(0.05, Math.hypot(dx, dz))) * 180) / Math.PI];
}

/** Distance along a ray to a box, or -1. */
function rayToBox(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): number {
  let t0 = 0, t1 = 1e9;
  for (const [o, d, lo, hi] of [[ox, dx, x0, x1], [oy, dy, y0, y1], [oz, dz, z0, z1]] as const) {
    if (Math.abs(d) < 1e-9) {
      if (o < lo || o > hi) return -1;
      continue;
    }
    let a = (lo - o) / d, b = (hi - o) / d;
    if (a > b) [a, b] = [b, a];
    t0 = Math.max(t0, a);
    t1 = Math.min(t1, b);
    if (t0 > t1) return -1;
  }
  return t0;
}

function slotOf(p: PlayerState, test: (id: ItemId) => boolean): number {
  for (let i = 0; i < p.inv.length; i++) {
    const s = p.inv[i]!;
    if (s.id && s.n > 0 && test(s.id)) return i;
  }
  return -1;
}

const isWeapon = (kind: string) => (id: ItemId) => ITEMS[id].weapon === kind;

export class Bot {
  readonly level: BotLevel;
  readonly style: StyleTune;
  /** Its own dice and clock (jobs use them too). */
  readonly r: () => number;
  t = 0;
  private seen: Seen[] = [];
  // ---- hand
  yaw = 0;
  pitch = 0;
  private vYaw = 0;
  private vPitch = 0;
  private offYaw = 0;
  private offPitch = 0;
  // ---- decisions
  private planAt = 0;
  private pauseUntil = 0;
  private fwd = 0;
  private str = 0;
  private sprint = false;
  private hop = false;
  private strafeDir = 1;
  private strafeLeft = 0;
  private readonly strafeBias: number;
  private feintUntil = 0;
  private feintBack = 0;
  private slotWant = -1;
  mode: Mode = 'fight';
  modeTicks = 0;
  private readonly kits = new KitMoves(this);
  // ---- clicks and timing
  private want = 1;
  private clickDelay = -1;
  private wtap = 0;
  private stap = false;
  private wantCrit = false;
  private shieldTicks = 0;
  private swingSeen = 0;
  private raiseAt = 0;
  /** The potion it is drinking; null: an apple. */
  private food: ItemId | null = null;
  private crystalAt: { x: number; y: number; z: number } | null = null;
  // ---- reactions: a condition first seen at `since`, acted on after `delay` ticks
  private notes = new Map<string, { since: number; delay: number; lastTrue: number }>();
  // ---- what it learns in a match (adapting a little)
  private lateral = 0;
  private closeTicks = 0;
  private oppShieldTicks = 0;
  private lostRounds = 0;
  private lastScore: number[] = [];
  /** The player it is fighting, and when it last looked round for another. */
  foe = -1;
  private lookAt_ = 0;
  /** What its team mates' bots are fighting (set by whoever runs them): it rather takes someone else. */
  crew: readonly Bot[] = [];
  private hurtSeen = 0;
  easeUntil = 0;
  private myHitsInRow = 0;
  private lastStats = { myHits: 0, oppSwings: 0, oppHits: 0 };
  // ---- the way to the other player when a straight walk does not get there
  private route: Cell[] | null = null;
  private routeAt = -99;
  /** The last search found no way: when to look again, and the levels both stood on (another level: look at once). */
  private noWay: { until: number; mine: number | undefined; theirs: number | undefined } | null = null;
  /** Searches run so far (a test watches it: a search of a whole map with no way costs several ms). */
  private searches = 0;

  constructor(readonly me: number, level: number, seed = 1, style: BotStyle = 'plain') {
    this.level = BOT_LEVELS[Math.max(0, Math.min(BOT_LEVELS.length - 1, level))]!;
    this.style = STYLES[style] ?? STYLES.plain;
    this.r = rng(seed * 7919 + me * 104729 + 1);
    // Most people favour one strafe side.
    this.strafeBias = this.r() < 0.5 ? 0.3 : 0.7;
    this.pickWant();
  }

  // ------------------------------------------------------------------ small helpers

  private gauss(): number {
    const u = Math.max(1e-9, this.r()), v = this.r();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }

  /** A fresh reaction time in ticks: the level's mean and spread, less what seeing late already adds. */
  private reactTicks(): number {
    const L = this.level;
    const ms = Math.max(60, L.reactMs + this.gauss() * L.reactSdMs) - L.seeTicks * 50;
    return Math.max(0, Math.round(ms / 50));
  }

  /**
   * True once `cond` has held (as the bot sees it) for a reaction time. A gap shorter than `grace` ticks does not
   * reset it (in a running exchange you do not react afresh to every step in and out of reach).
   */
  private noticed(key: string, cond: boolean, grace = 8): boolean {
    const n = this.notes.get(key);
    if (!cond) {
      if (n && this.t - n.lastTrue > grace) this.notes.delete(key);
      return false;
    }
    if (!n) {
      this.notes.set(key, { since: this.t, delay: this.reactTicks(), lastTrue: this.t });
      return false;
    }
    n.lastTrue = this.t;
    return this.t - n.since >= n.delay;
  }

  private pickWant(): void {
    const L = this.level;
    this.want = Math.max(0.3, Math.min(1, L.waitCharge + this.style.chargeAdd + this.gauss() * L.chargeSd + (this.lostRounds > 0 && this.style !== STYLES.rusher ? 0.03 : 0)));
  }

  /** What it is doing and about to do, in a few words (the owner's mod menu). */
  get thought(): string {
    const doing: Record<Mode, string> = { fight: 'Fighting', bow: 'Bow', eat: 'Eating', retreat: 'Backing off', launch: 'Wind jump', crystal: 'Crystal', wind: 'Wind charge', ...KIT_MODES };
    const more: string[] = [];
    if (this.mode === 'fight') {
      more.push(this.fwd > 0 ? 'pressing' : this.fwd < 0 ? 'stepping back' : 'holding');
      if (this.str) more.push(this.str > 0 ? 'strafing left' : 'strafing right');
      if (this.t < this.feintUntil) more.push('feint');
      if (this.wantCrit) more.push('wants a crit');
      if (this.wtap > 0) more.push('sprint reset');
      if (this.shieldTicks > 0) more.push('shield');
      if (this.clickDelay >= 0) more.push(`swings in ${this.clickDelay}`);
      else more.push(`swings at ${Math.round(this.want * 100)}%`);
    }
    return more.length ? `${doing[this.mode]}: ${more.join(', ')}` : doing[this.mode];
  }

  setMode(m: Mode): void {
    this.mode = m;
    this.modeTicks = 0;
  }

  /** The crosshair follows a wanted look like a hand: lag, a little overshoot, wander, shake. */
  track(wantYaw: number, wantPitch: number, speed = 1): void {
    const L = this.level;
    this.offYaw = this.offYaw * 0.9 + this.gauss() * L.aimErrDeg * 0.25;
    this.offPitch = this.offPitch * 0.9 + this.gauss() * L.aimErrDeg * 0.12;
    const ey = wrapDeg(wantYaw + this.offYaw - this.yaw), ep = wantPitch + this.offPitch - this.pitch;
    const max = L.aimMaxDeg * speed;
    this.vYaw = Math.max(-max, Math.min(max, this.vYaw * L.aimMomentum + ey * L.aimGain * speed));
    this.vPitch = Math.max(-max, Math.min(max, this.vPitch * L.aimMomentum + ep * L.aimGain * speed));
    this.yaw = wrapDeg(this.yaw + this.vYaw + this.gauss() * L.tremorDeg * 0.3);
    this.pitch = Math.max(-90, Math.min(90, this.pitch + this.vPitch + this.gauss() * L.tremorDeg * 0.15));
  }

  // ------------------------------------------------------------------ each tick

  /** Is anything between its eyes and this player? Walls and bottles are; somebody behind them is no fight yet. */
  sees(d: Duel, i: number): boolean {
    const p = d.players[this.me]!, o = d.players[i];
    if (!o?.alive) return false;
    const ex = p.x, ey = p.y + eyeHeight(p), ez = p.z;
    return [1.5, 0.5].some((h) => { const dx = o.x - ex, dy = o.y + h - ey, dz = o.z - ez, l = Math.hypot(dx, dy, dz) || 1; return rayBlock(d.world, ex, ey, ez, dx / l, dy / l, dz / l, l) >= l; });
  }

  /** What it is after in a match with a goal: flags (flag-job.ts) or beds (bed-job.ts). */
  job: Job | null = null;

  /** Whom to fight: in a duel the other player, otherwise the best of those still standing. -1: nobody. */
  private pickFoe(d: Duel): number {
    if (d.players.length === 2 && !d.goal) return 1 - this.me;
    const p = d.players[this.me]!, now = this.foe >= 0 && d.players[this.foe]!.alive ? this.foe : -1;
    if (now >= 0 && this.t < this.lookAt_) return now;
    this.lookAt_ = this.t + 12 + Math.floor(this.r() * 10);
    let best = -1, low = Infinity;
    d.players.forEach((o, i) => {
      if (!o.alive || !d.foes(this.me, i)) return;
      let v = Math.hypot(o.x - p.x, (o.y - p.y) * 1.6, o.z - p.z);
      if (i === now) v -= 3;
      if (p.lastAttacker === i && d.tick - p.lastAttackerTick < 80) v -= 4;
      if (o.health <= 6) v -= 1.5;
      for (const b of this.crew) if (b !== this && b.foe === i && d.players[b.me]!.alive && d.sides[b.me] === d.sides[this.me]) v += 5;
      v += ((this.me * 7 + i * 3) % 5) * 0.5; // not all of them on the same one
      v += this.job?.foe(d, i) ?? 0;
      if (v < low) { low = v; best = i; }
    });
    return best;
  }

  think(d: Duel): DuelInput {
    const L = this.level, S = this.style;
    if (d.goal && !this.job) this.job = d.goal instanceof Flags ? new FlagJob(this) : new BedJob(this);
    const foe = this.pickFoe(d), p = d.players[this.me]!, o = d.players[foe >= 0 ? foe : this.me]!;
    this.t++;
    if (foe !== this.foe) {
      // Someone else: everything it knew about the last one is worth nothing now, and it takes a moment to react.
      this.foe = foe;
      if (this.seen.length) {
        this.seen = this.seen.map(() => this.look(o));
        this.notes.clear();
        this.route = this.noWay = null;
        this.swingSeen = o.swingTick;
        this.lateral = this.closeTicks = this.oppShieldTicks = 0;
      }
    }
    if (this.seen.length === 0) {
      this.yaw = p.yaw;
      this.pitch = p.pitch;
    }
    // Eyes: what can be seen of the other player now; the bot acts on what it saw seeTicks ago.
    this.seen.push(this.look(o));
    if (this.seen.length > 40) this.seen.shift();
    const view = this.seen[Math.max(0, this.seen.length - 1 - L.seeTicks)]!;
    const inp: DuelInput = { ...IDLE, yaw: this.yaw, pitch: this.pitch, slot: p.slot, viewTick: d.tick };

    // A round was decided: remember it (it gets a little more careful after losing one).
    if (d.score.some((s, i) => s !== (this.lastScore[i] ?? 0))) {
      if (d.score.some((s, i) => i !== d.sides[this.me] && s > (this.lastScore[i] ?? 0))) this.lostRounds++;
      this.lastScore = [...d.score];
    }
    const nobody = foe < 0 || !view.alive;
    if (d.locked || !p.alive || (nobody && !this.job)) {
      this.job?.rest(d);
      this.setMode('fight');
      this.shieldTicks = 0;
      this.wtap = 0;
      this.notes.clear();
      this.fwd = this.str = 0;
      return inp;
    }
    this.modeTicks++;
    if (this.strafeLeft > 0) this.strafeLeft--;
    const eyeY = p.y + eyeHeight(p);

    // A hit taken: it is thrown off for a moment (aim knocked aside, next decision later).
    if (p.hurtTime > this.hurtSeen) {
      this.offYaw += this.gauss() * L.hitKickDeg;
      this.offPitch += this.gauss() * L.hitKickDeg * 0.3;
      this.planAt = Math.max(this.planAt, this.t + L.recoverTicks);
      this.myHitsInRow = 0;
    }
    this.hurtSeen = p.hurtTime;
    if (!nobody) this.learn(d, p, view);

    // Where it believes the other player is now: where it saw them, led by how they were moving, and a little
    // towards the side they usually strafe to.
    const lead = L.seeTicks * L.predict;
    const tx0 = view.x + view.vx * lead, tz0 = view.z + view.vz * lead;
    const dx = tx0 - p.x, dz = tz0 - p.z, hd = Math.hypot(dx, dz) || 1;
    const tx = tx0 + (-dz / hd) * this.lateral * 0.6, tz = tz0 + (dx / hd) * this.lateral * 0.6;
    const dist = Math.hypot(tx - p.x, tz - p.z);
    const [aimYaw, aimPitch] = lookAt(p.x, eyeY, p.z, tx, view.y + 1.15, tz);

    // ---- a match with a goal: what it is after comes first; fighting is what it does on the way
    if (this.job && (this.mode === 'fight' || nobody)) {
      const go = this.job.go(d, p, inp, nobody ? Infinity : Math.hypot(dist, (view.y - p.y) * 1.5));
      if (go) {
        this.apart(d, p, go);
        if (!inp.bridge) this.climb(d, p, go);
        return go;
      }
    }
    // ---- off the edge: back up, whatever else there was to do
    const saved = this.job ? null : this.kits.save(d, p, { ...inp });
    if (saved) return saved;
    if (nobody) return inp;
    // ---- the ring, and things worth fetching (matches of more than two)
    if (d.ring && this.mode === 'fight' && !this.job) {
      const go = this.errand(d, p, inp, dist);
      if (go) {
        this.apart(d, p, go);
        this.climb(d, p, go);
        return go;
      }
    }

    // ---- crystals on the ground (Crystal Lite): pop one the other player stands by, keep away from one they could pop.
    if (d.crystals.length && this.mode !== 'crystal' && this.mode !== 'cart') {
      const out = this.nearCrystals(d, p, inp, view, eyeY);
      if (out) return out;
    }

    // ---- the way there, when walking straight at them would not get there
    if (this.mode === 'fight') {
      const walked = this.walkRoute(d, p, inp, view, dist);
      if (walked) {
        this.apart(d, p, walked);
        this.climb(d, p, walked);
        return walked;
      }
    }

    // ---- decide (a few times a second), then do
    const deciding = this.t >= this.planAt;
    if (deciding && this.mode === 'fight') this.pickMode(d, p, o, view, dist);
    let out: DuelInput;
    switch (this.mode) {
      case 'retreat': out = this.retreat(d, p, inp, view, aimYaw); break;
      case 'eat': out = this.eat(d, p, inp, aimYaw, aimPitch, dist); break;
      case 'bow': out = this.bow(d, p, inp, view, dist); break;
      case 'launch': out = this.launch(d, p, inp, aimYaw, aimPitch, dist, tx, tz, view); break;
      case 'crystal': out = this.crystal(d, p, inp, view, aimYaw, aimPitch); break;
      case 'wind': out = this.wind(d, p, inp, view); break;
      case 'trident': case 'dash': case 'fireball': case 'cart': case 'tnt': case 'pearl': out = this.kits.run(this.mode, d, p, inp, view, dist, this.strafeDir); break;
      default: out = this.fight(d, p, inp, view, aimYaw, aimPitch, dist, tx, tz, deciding);
    }
    if (d.players.length > 2) this.apart(d, p, out);
    if (this.mode !== 'launch') this.climb(d, p, out);
    return out;
  }

  /** What can be seen of someone right now. */
  private look(o: PlayerState): Seen {
    return {
      x: o.x, y: o.y, z: o.z, vx: o.vx, vz: o.vz, alive: o.alive, onGround: o.onGround, blocking: blocking(o),
      using: o.using, held: o.inv[o.slot]?.id ?? null, swingTick: o.swingTick, health: o.health,
    };
  }

  /** Not into a team mate, nor through one: a step to the side when they are right here. */
  private apart(d: Duel, p: PlayerState, inp: DuelInput): void {
    if (d.players.length < 3) return;
    for (let i = 0; i < d.players.length; i++) {
      const m = d.players[i]!;
      if (i === this.me || !m.alive || d.sides[i] !== d.sides[this.me]) continue;
      const dx = m.x - p.x, dz = m.z - p.z, dd = Math.hypot(dx, dz);
      if (dd > 1.1 || Math.abs(m.y - p.y) > 1.5) continue;
      const r = (inp.yaw * Math.PI) / 180, left = dd < 0.05 ? (this.me > i ? 1 : -1) : dx * Math.cos(r) + dz * Math.sin(r);
      inp.strafe = left > 0 ? -1 : 1;
      return;
    }
  }

  /** Where it goes instead of at the other player: back inside the ring, or to something that lies there. */
  private errand(d: Duel, p: PlayerState, inp: DuelInput, dist: number): DuelInput | null {
    const ring = d.ring!, cx = d.world.sx / 2, cz = d.world.sz / 2, room = d.inside(p);
    // It heads in a little before the ring reaches it; the better ones see it coming.
    const soon = ring.wait < 100 || ring.wait === 0, margin = soon ? 2 + (this.level.reactMs < 400 ? 2 : 0) : 0.5;
    if (room < margin && !(room > 0.5 && dist < 3.2)) {
      const k = Math.max(0, ring.r * 0.55 - 1) / Math.max(0.1, Math.hypot(p.x - cx, p.z - cz));
      return this.goTo(d, p, inp, cx + (p.x - cx) * Math.min(1, k), p.y, cz + (p.z - cz) * Math.min(1, k));
    }
    if (dist < 5) return null;
    let best: { x: number; y: number; z: number } | null = null, low = this.level.items * 13;
    for (const k of d.pickups) {
      if (k.wait || d.inside(k) < 2) continue;
      const far = Math.hypot(k.x - p.x, (k.y - p.y) * 2, k.z - p.z), want = k.kind === 'heal' ? (p.health < 14 ? 4 : p.health < 20 ? -4 : -99) : k.kind === 'apple' ? 2 : -3;
      if (far - want < low) { low = far - want; best = k; }
    }
    return best ? this.goTo(d, p, inp, best.x, best.y, best.z) : null;
  }

  /** Walk to a place: along a path when there is one, else straight at it. */
  goTo(d: Duel, p: PlayerState, inp: DuelInput, x: number, y: number, z: number): DuelInput {
    const there: Seen = { x, y, z, vx: 0, vz: 0, alive: true, onGround: true, blocking: false, using: 'none', held: null, swingTick: 0, health: 20 };
    const dist = Math.hypot(x - p.x, z - p.z);
    const walked = dist > 3 ? this.walkRoute(d, p, { ...inp }, there, dist + 5) : null;
    if (walked) return walked;
    this.track((Math.atan2(-(x - p.x), z - p.z) * 180) / Math.PI, 5, 1.2);
    inp.yaw = this.yaw;
    inp.pitch = this.pitch;
    inp.forward = 1;
    inp.sprintKey = dist > 3;
    this.edgeGuard(d, p, inp);
    return inp;
  }

  /**
   * Following a path to the other player (nav.ts), looked up about three times a second. Not used when they are close
   * and on about the same level, or when the path is about as short as the straight line and stays on one level (the
   * usual fighting already walks that, jumping single steps).
   */
  walkRoute(d: Duel, p: PlayerState, inp: DuelInput, view: Seen, dist: number): DuelInput | null {
    const dy = view.y - p.y;
    if (dist < 4.5 && Math.abs(dy) < 1.5) {
      this.route = null;
      return null;
    }
    // In a crowd it looks the way up less often: many bots search at once.
    const every = d.players.length > 2 ? 12 + (this.me % 5) : 7;
    if (this.t - this.routeAt >= every || !this.route) {
      if (d.players.length > 2 && this.t - this.routeAt < 5) return null;
      const a = groundCell(d.world, p.x, p.y, p.z), b = groundCell(d.world, view.x, view.y, view.z);
      const no = this.noWay;
      if (no && this.t < no.until && no.mine === a?.[1] && no.theirs === b?.[1]) return null;
      this.routeAt = this.t;
      let r = a && b ? this.search(d, a, b, p.health) : null;
      this.noWay = r ? null : { until: this.t + 40, mine: a?.[1], theirs: b?.[1] };
      if (r) {
        let climbs = 0;
        for (let i = 1; i < r.length; i++) climbs += Math.abs(r[i]![1] - r[i - 1]![1]);
        const straight = Math.hypot(dist, dy);
        if (pathLength(r) <= straight * 1.2 + 1.5 && climbs <= 1 && Math.abs(dy) < 1.5 && lineClear(d.world, a!, b!)) r = null;
      }
      this.route = r;
    }
    const r = this.route;
    if (!r || r.length < 2) return null;
    const go = this.steer(d, p, inp, r);
    if (!go) this.route = null;
    return go;
  }

  /** Walk along these cells; null when it is not on them (any more). */
  steer(d: Duel, p: PlayerState, inp: DuelInput, r: Cell[]): DuelInput | null {
    // Where along the path it is now: the nearest of the next cells.
    const fx = Math.floor(p.x), fz = Math.floor(p.z), fy = Math.floor(p.y + 0.01);
    let at = 0, best = Infinity;
    for (let i = 0; i < Math.min(r.length, 14); i++) {
      const c = r[i]!;
      const dd = Math.abs(c[0] - fx) + Math.abs(c[2] - fz) + Math.abs(c[1] - fy) * 2;
      if (dd < best) { best = dd; at = i; }
    }
    if (best > 3) return null;
    // Aim a few cells ahead, but no further than the next change of level (walk into the step, not past it).
    let to = Math.min(r.length - 1, at + 3);
    for (let i = at + 1; i <= to; i++) {
      if (r[i]![1] !== r[i - 1]![1]) {
        to = i;
        break;
      }
    }
    const c = r[to]!;
    const tx = c[0] + 0.5, tz = c[2] + 0.5;
    const wantYaw = (Math.atan2(-(tx - p.x), tz - p.z) * 180) / Math.PI;
    this.track(wantYaw, 6, 1.2);
    inp.yaw = this.yaw;
    inp.pitch = this.pitch;
    const off = Math.abs(((wantYaw - this.yaw + 540) % 360) - 180);
    inp.forward = off < 70 ? 1 : 0;
    inp.sprintKey = off < 25 && this.r() < 0.97;
    const next = r[Math.min(r.length - 1, at + 1)]!;
    if (next[1] > fy && p.onGround && Math.hypot(next[0] + 0.5 - p.x, next[2] + 0.5 - p.z) < 1.4) inp.jump = true;
    if (this.t < this.pauseUntil) inp.forward = 0;
    void d;
    return inp;
  }

  /**
   * A way to walk there. With none and the other player below (a wind charge threw it onto a tree or a roof), it jumps
   * down: where it survives the fall, or, still up there two seconds later, anywhere.
   */
  private search(d: Duel, a: Cell, b: Cell, health: number): Cell[] | null {
    this.searches++;
    const walk = findPath(d.world, a, b);
    if (walk || a[1] - b[1] <= 3) return walk;
    this.searches++;
    return findPath(d.world, a, b, 9000, this.noWay ? 24 : Math.max(3, Math.ceil(health) + 2));
  }

  /** What it picks up during the match: your usual strafe side, how much you shield, your mistakes (coach). */
  private learn(d: Duel, p: PlayerState, view: Seen): void {
    const dx = view.x - p.x, dz = view.z - p.z, dist = Math.hypot(dx, dz) || 1;
    if (dist < 5) {
      this.closeTicks++;
      if (view.blocking) this.oppShieldTicks++;
      // Sideways speed across the line of sight (+ = to the bot's left as it looks at them).
      const side = (view.vx * -dz + view.vz * dx) / dist;
      this.lateral = this.lateral * 0.995 + Math.max(-0.3, Math.min(0.3, side)) * 0.005;
    }
    const mine = d.stats[this.me]!, theirs = d.stats[this.foe]!;
    if (mine.hits > this.lastStats.myHits) this.myHitsInRow += mine.hits - this.lastStats.myHits;
    if (theirs.hits > this.lastStats.oppHits) this.myHitsInRow = 0;
    if (this.style.easeOff && this.t > this.easeUntil + 100) {
      // Coach: after you miss a swing or take three hits in a row, give you a second or so to reset (at most once
      // every five seconds, so it is still a real fight).
      const missed = theirs.swings > this.lastStats.oppSwings && theirs.hits === this.lastStats.oppHits;
      if ((missed && this.r() < 0.35) || this.myHitsInRow >= 3) {
        this.easeUntil = this.t + 16 + Math.floor(this.r() * 14);
        this.myHitsInRow = 0;
      }
    }
    this.lastStats = { myHits: mine.hits, oppSwings: theirs.swings, oppHits: theirs.hits };
  }

  /** Walking into a block: jump up a one-block step, as a player would; slide along a taller wall. */
  climb(d: Duel, p: PlayerState, inp: DuelInput): void {
    if (!p.hCollision || !p.onGround || inp.sneak || (inp.forward === 0 && inp.strafe === 0)) return;
    const r = (inp.yaw * Math.PI) / 180;
    const dx = -Math.sin(r) * inp.forward + Math.cos(r) * inp.strafe, dz = Math.cos(r) * inp.forward + Math.sin(r) * inp.strafe;
    const len = Math.hypot(dx, dz) || 1;
    const x = Math.floor(p.x + (dx / len) * 0.7), z = Math.floor(p.z + (dz / len) * 0.7), y = Math.floor(p.y + 0.01);
    const solid = (yy: number) => isSolidBlock(d.world.get(x, yy, z));
    if (solid(y) && !solid(y + 1) && !solid(y + 2)) inp.jump = true;
    else if (solid(y) && inp.strafe === 0) inp.strafe = this.strafeDir;
  }

  private pickMode(d: Duel, p: PlayerState, o: PlayerState, view: Seen, dist: number): void {
    const L = this.level, S = this.style;
    const apples = countOf(p, 'golden_apple') + countOf(p, 'god_apple');
    const healAt = (L.healAt + S.healAdd + (this.lostRounds > 0 ? 1 : 0)) * (d.full / 20);
    // Strength and speed are for the way there, not for when they already stand here.
    const drink = dist > 7 ? (['strength_potion', 'speed_potion'] as const).find((id) => countOf(p, id) > 0 && (id === 'speed_potion' ? p.speedTicks : p.powerTicks) === 0) : undefined;
    if (drink && this.r() < L.items * 0.35) {
      this.food = drink;
      this.setMode('eat');
      return;
    }
    this.food = null;
    if (apples > 0 && p.health <= healAt && p.regenTicks === 0 && this.r() < L.items * 0.5) {
      // Retreating to heal: run off first when they are close, then eat.
      this.setMode(dist < 4.5 && this.r() < S.retreat ? 'retreat' : 'eat');
      return;
    }
    if (d.pushes) return;
    if (this.kits.pick(d, p, view, dist)) return;
    const away = keepsAway(p);
    if (p.arrows > 0 && slotOf(p, (id) => id === 'bow') >= 0 && dist > (away ? 4 : 9) && dist < (away ? 40 : 28) && this.r() < (away ? 0.45 + L.items * 0.5 : L.items * 0.25)) {
      this.setMode('bow');
      return;
    }
    const hasMace = slotOf(p, isWeapon('mace')) >= 0;
    const winds = countOf(p, 'wind_charge');
    if (hasMace && winds > 0 && p.windCd === 0 && p.onGround && dist > 1.5 && dist < 5.5 && this.r() < L.items * 0.18 * S.tricks) {
      this.setMode('launch');
      return;
    }
    if (!hasMace && winds > 0 && p.windCd === 0 && dist > (away ? 2 : 4) && dist < (away ? 6 : 9) && this.r() < L.items * (away ? 0.5 : 0.08 * S.tricks)) {
      this.setMode('wind');
      return;
    }
    if (countOf(p, 'crystal') > 0 && p.crystalCd === 0 && view.onGround && dist > 1.5 && dist < 3.4 && this.r() < L.items * 0.45) {
      // Put it just behind the other player: they are closer to it than the bot is.
      const ux = (view.x - p.x) / Math.max(0.1, dist), uz = (view.z - p.z) / Math.max(0.1, dist);
      const cx = Math.floor(view.x + ux * 1.2), cz = Math.floor(view.z + uz * 1.2), cy = Math.floor(view.y) - 1;
      const w = d.world;
      if (isSolidBlock(w.get(cx, cy, cz)) && w.get(cx, cy + 1, cz) === Block.Air && w.get(cx, cy + 2, cz) === Block.Air) {
        this.crystalAt = { x: cx, y: cy, z: cz };
        this.setMode('crystal');
      }
    }
    void o;
  }

  /** The melee weapon to hold: the axe against a shield it has noticed (or one used a lot), else its main weapon. */
  private meleeSlot(p: PlayerState, view: Seen): number {
    const axe = slotOf(p, isWeapon('axe'));
    const shieldUser = this.closeTicks > 60 && this.oppShieldTicks / this.closeTicks > 0.25;
    if (axe >= 0 && (this.noticed('shield', view.blocking, 6) || shieldUser)) return axe;
    for (const k of ['sword', 'spear', 'axe', 'mace', 'trident', 'stick']) {
      const s = slotOf(p, isWeapon(k));
      if (s >= 0) return s;
    }
    return p.slot;
  }

  /** Decide how to move for the next few ticks. */
  private plan(p: PlayerState, view: Seen, dist: number, spear: boolean): void {
    const L = this.level, S = this.style;
    this.planAt = this.t + Math.max(2, L.thinkTicks + Math.floor(this.r() * 3) - 1);
    if (this.t < this.pauseUntil) return;
    if (this.r() < L.hesitate) {
      // A short pause: looking, thinking, letting go of the keys.
      this.pauseUntil = this.t + 5 + Math.floor(this.r() * 10);
      this.fwd = this.str = 0;
      this.sprint = false;
      return;
    }
    const caution = this.lostRounds > 0 && S !== STYLES.rusher ? 0.25 : 0;
    const spacing = spear ? 2.8 : S.spacing + caution;
    const easing = this.t < this.easeUntil;
    this.hop = false;
    if (easing) {
      // Coach giving room: step back and wait.
      this.fwd = dist < 3.6 ? -1 : 0;
      this.sprint = false;
    } else if (this.t < this.feintUntil) {
      // A feint: in, then quickly out.
      this.fwd = this.t < this.feintBack ? 1 : -1;
      this.sprint = this.fwd > 0;
    } else if (dist > spacing + 0.7) {
      this.fwd = 1;
      this.sprint = this.r() < L.sprintUse || dist > 8;
      this.hop = p.onGround && this.r() < L.hop;
      if (S.feint > 0 && dist < 4.5 && this.r() < S.feint) {
        this.feintBack = this.t + 5 + Math.floor(this.r() * 4);
        this.feintUntil = this.feintBack + 6 + Math.floor(this.r() * 5);
      }
    } else if (dist < spacing - 0.6 && S.backOff) {
      this.fwd = -1;
      this.sprint = false;
    } else {
      this.fwd = this.r() < S.press ? 1 : 0;
      this.sprint = this.fwd > 0 && this.r() < L.sprintUse;
    }
    // Strafing: a favourite side, held for a while, then maybe the other way (odder for the trickster).
    if (dist < 7) {
      if (this.strafeLeft <= 0) {
        const odd = S === STYLES.trickster;
        if (this.r() < Math.min(0.95, L.strafe * S.strafeMul)) {
          this.strafeDir = this.r() < this.strafeBias ? 1 : -1;
          const [lo, hi] = L.strafeHold;
          this.strafeLeft = Math.round((lo + this.r() * (hi - lo)) * (odd ? 0.5 : 1));
        } else {
          this.strafeDir = 0;
          this.strafeLeft = 8 + Math.floor(this.r() * 16);
        }
        if (odd && this.r() < 0.3) this.hop = p.onGround;
      }
      this.str = this.strafeDir;
    } else this.str = 0;
    void view;
  }

  private fight(d: Duel, p: PlayerState, inp: DuelInput, view: Seen, aimYaw: number, aimPitch: number, dist: number, tx: number, tz: number, deciding: boolean): DuelInput {
    const L = this.level, S = this.style;
    this.track(aimYaw, aimPitch);
    inp.yaw = this.yaw;
    inp.pitch = Math.max(-60, Math.min(60, this.pitch));
    this.pitch = inp.pitch;
    if (deciding || this.slotWant < 0) this.slotWant = this.meleeSlot(p, view);
    inp.slot = this.slotWant;
    const w = d.armed(p.inv[inp.slot]?.id ?? null);
    const spear = w.kind === 'spear';
    if (deciding) this.plan(p, view, dist, spear);

    inp.forward = this.fwd;
    inp.strafe = this.str;
    inp.sprintKey = this.sprint && this.fwd > 0;
    if (this.hop && p.onGround) inp.jump = true;
    if (this.t < this.pauseUntil) inp.forward = inp.strafe = 0;
    const sumo = d.pushes;

    // Potions: thrown at your feet with the potion key when low (noticing it takes a moment).
    if (countOf(p, 'healing_potion') > 0 && p.potionCd === 0 && this.noticed('lowhp', p.health <= 12 * (d.full / 20)) && deciding && this.r() < L.items * 0.6) inp.potion = true;

    // Sprint reset after a swing (W-tap; the best let go and tap back, S-tap).
    if (this.wtap > 0) {
      this.wtap--;
      inp.forward = this.stap && this.wtap > 0 ? -1 : 0;
      inp.sprintKey = false;
    }

    const ch = inp.slot === p.slot ? charge(p, w.cooldownTicks) : 0;
    const easing = this.t < this.easeUntil;

    // Shield: raised now and then while the other player is close, held while the charge builds, lowered to swing.
    // A careful player keeps it down against an axe; the defender raises it whatever they hold, also a moment after
    // it sees them swing, and lowers it only now and then to counter.
    const shield = p.off.id === 'shield' && p.shieldCd === 0;
    const theyHaveAxe = !!view.held && ITEMS[view.held]?.weapon === 'axe';
    if (shield && this.shieldTicks <= 0 && dist < 4.2 && deciding && !easing) {
      const chance = Math.min(0.95, L.block * S.blockMul) * (theyHaveAxe && !S.stubbornShield && L.reactMs < 300 ? 0.3 : 1);
      if (this.r() < chance) this.shieldTicks = S.stubbornShield ? 12 + Math.floor(this.r() * 20) : 8 + Math.floor(this.r() * 12);
    }
    if (view.swingTick !== this.swingSeen) {
      this.swingSeen = view.swingTick;
      if (shield && S.stubbornShield && dist < 4.2 && this.r() < L.block * 1.5) this.raiseAt = this.t + this.reactTicks();
    }
    if (this.raiseAt > 0 && this.t >= this.raiseAt) {
      this.raiseAt = 0;
      if (shield) this.shieldTicks = Math.max(this.shieldTicks, 10);
    }
    if (this.shieldTicks > 0) {
      this.shieldTicks--;
      const ready = ch >= this.want && dist < w.reach + 1;
      if (!shield || (ready && (!S.stubbornShield || this.r() < 0.12))) this.shieldTicks = 0;
      else {
        inp.use = true;
        inp.sprintKey = false;
      }
    }

    if (sumo) this.kits.sumo(d, p, inp, view, dist);
    this.edgeGuard(d, p, inp);

    // Crit jumps when close and charged (never with the spear: it cannot crit; and in Sumo you want your feet on the floor).
    if (!spear && !sumo && p.onGround && dist < 4 && ch > 0.6 && deciding && this.r() < L.crit) this.wantCrit = true;
    if (this.wantCrit && p.onGround && !inp.use) {
      inp.jump = true;
      inp.sprintKey = false;
      this.wantCrit = false;
    }

    // ---- the click
    if (inp.use || inp.slot !== p.slot) return inp;
    const eyeY = p.y + eyeHeight(p);
    const [lx, ly, lz] = lookVector(inp.yaw, inp.pitch);
    // Where it believes they are (led), as a box a touch bigger than the body: "my crosshair is on them".
    const onBody = rayToBox(p.x, eyeY, p.z, lx, ly, lz, tx - 0.4, view.y - 0.1, tz - 0.4, tx + 0.4, view.y + 1.9, tz + 0.4);
    const range = w.reach + L.reachSlack;
    const looksOn = onBody >= 0 && onBody <= range;
    // Coming into reach is something new: it acts on it after a reaction time.
    const engaged = this.noticed('reach', dist - 0.3 <= range);
    const falling = !p.onGround && p.fallDistance > 0;
    const theirShield = view.blocking && (w.kind !== 'axe');
    let need = spear ? 1 : view.blocking && w.kind === 'axe' ? 0.3 : this.want;
    if (theirShield && L.reactMs < 400) need = 2; // waits for the shield to drop rather than hitting it
    if (easing) need = 2;
    const groundOk = p.onGround || falling || this.r() < 0.3;
    if (engaged && looksOn && ch >= need && groundOk) {
      // A small, uneven delay between "now" and the finger.
      if (this.clickDelay < 0) this.clickDelay = this.r() < 0.5 ? 0 : 1 + Math.floor(this.r() * 2);
      if (this.clickDelay-- <= 0) this.click(inp, true);
    } else {
      this.clickDelay = -1;
      // Clicking early (new players spam), or a wild swing from too far (the trickster).
      const close = dist < range + 0.8;
      if (!easing && ((close && engaged && ch < need && this.r() < L.spam) || (dist < 5.5 && this.r() < S.wild))) this.click(inp, looksOn);
    }
    return inp;
  }

  private click(inp: DuelInput, onThem: boolean): void {
    const L = this.level, S = this.style;
    inp.attack = true;
    inp.target = onThem ? this.foe : -1;
    this.clickDelay = -1;
    this.pickWant();
    if (this.fwd > 0 && this.r() < Math.min(1, L.wtap * S.wtapMul)) {
      this.wtap = 2 + Math.floor(this.r() * 2);
      this.stap = L.reactMs < 250 && this.r() < 0.5;
    }
  }

  /** Does it think of taking this cart away? Decided once for each cart. */
  private minds(id: number): boolean {
    if (id !== this.cartSeen) {
      this.cartSeen = id;
      this.cartAt = this.t;
      this.cartMind = this.r() < this.level.items * 0.35;
    }
    return this.cartMind;
  }
  private cartSeen = -1;
  private cartAt = 0;
  private cartMind = false;

  /** Do not walk off the island or into lava: drop any part of the movement that leads to a drop. */
  edgeGuard(d: Duel, p: PlayerState, inp: DuelInput): void {
    const r = (this.yaw * Math.PI) / 180;
    const fx = -Math.sin(r), fz = Math.cos(r); // forward
    const sx = Math.cos(r), sz = Math.sin(r); // left (Minecraft's +strafe)
    const groundAt = (x: number, z: number) => {
      if (d.ring && d.inside({ x, z }) < 0.5 && d.inside(p) >= 0.5) return false; // nor out of the ring
      // From the feet down: a step up is ground too, also one with nothing under it (a ramp, a plank stair; 2026-12-23).
      for (let y = Math.floor(p.y + 0.01); y >= Math.floor(p.y) - 3; y--) {
        const b = d.world.get(Math.floor(x), y, Math.floor(z));
        if (b === Block.Lava) return false;
        if (isSolidBlock(b) || b === Block.Water) return true;
      }
      return false;
    };
    const look = 1.4 * Math.max(1, d.kitOf(this.me).speed ?? 1);
    if (inp.forward !== 0 && !groundAt(p.x + fx * look * inp.forward, p.z + fz * look * inp.forward)) {
      inp.forward = 0;
      inp.sprintKey = false;
      this.fwd = 0;
    }
    if (inp.strafe !== 0 && !groundAt(p.x + sx * look * inp.strafe, p.z + sz * look * inp.strafe)) {
      this.strafeDir = -this.strafeDir;
      this.str = 0;
      inp.strafe = 0;
    }
    // Knocked towards an edge: walk back towards the middle of the map and sneak at the lip.
    if (p.onGround && !groundAt(p.x + p.vx * 4, p.z + p.vz * 4)) {
      const cx = d.world.sx / 2 - p.x, cz = d.world.sz / 2 - p.z;
      const back = cx * fx + cz * fz;
      inp.forward = back > 0 ? 1 : -1;
      inp.sneak = !groundAt(p.x + p.vx * 2, p.z + p.vz * 2);
      inp.sprintKey = false;
    }
  }

  /** Running off to heal: turn away and sprint for a moment, then eat (section 34: "retreating to heal"). */
  private retreat(d: Duel, p: PlayerState, inp: DuelInput, view: Seen, aimYaw: number): DuelInput {
    const dist = Math.hypot(view.x - p.x, view.z - p.z);
    if (this.modeTicks > 40 || dist > 7) {
      this.setMode('eat');
      return inp;
    }
    // Away from them, angled a little so it is not a straight line.
    this.track(aimYaw + 180 + (this.strafeBias > 0.5 ? 25 : -25), 0, 1.3);
    inp.yaw = this.yaw;
    inp.pitch = this.pitch;
    inp.forward = 1;
    inp.sprintKey = true;
    this.edgeGuard(d, p, inp);
    if (inp.forward === 0) inp.strafe = this.strafeBias > 0.5 ? 1 : -1;
    return inp;
  }

  /** Golden apple: hold right mouse with the apple out for 1.6 s, backing off. */
  private eat(d: Duel, p: PlayerState, inp: DuelInput, aimYaw: number, aimPitch: number, dist: number): DuelInput {
    const food = this.food, slot = slotOf(p, (id) => (food ? id === food : id === 'golden_apple' || id === 'god_apple'));
    if (slot < 0 || this.modeTicks > 50 || (dist < 2.2 && p.health > 6)) {
      this.setMode('fight');
      return { ...inp, slot: p.slot };
    }
    this.track(aimYaw, aimPitch);
    inp.yaw = this.yaw;
    inp.pitch = this.pitch;
    inp.slot = slot;
    inp.use = p.slot === slot;
    inp.forward = -1;
    inp.strafe = this.strafeDir;
    this.edgeGuard(d, p, inp);
    if (p.using === 'none' && this.modeTicks > 3 && p.slot === slot && p.useDelay === 0 && (food ? (food === 'speed_potion' ? p.speedTicks : p.powerTicks) : p.regenTicks) > 0) this.setMode('fight');
    return inp;
  }

  /** Bow: draw for a full second, aiming above the target for the drop, then let go. */
  private bow(d: Duel, p: PlayerState, inp: DuelInput, view: Seen, dist: number): DuelInput {
    const slot = slotOf(p, (id) => id === 'bow');
    const away = keepsAway(p);
    if (slot < 0 || p.arrows <= 0 || dist < (away ? 2.8 : 6) || this.modeTicks > 60) {
      this.setMode('fight');
      return { ...inp, slot: p.slot };
    }
    const L = this.level;
    const flight = dist / BOW.speed;
    const drop = 0.5 * BOW.arrowGravity * flight * flight * 1.15;
    const lead = flight * (0.4 + 0.6 * L.predict);
    const [y, pt] = lookAt(p.x, p.y + eyeHeight(p), p.z, view.x + view.vx * lead, view.y + 1.1 + drop, view.z + view.vz * lead);
    this.track(y, pt);
    inp.yaw = this.yaw;
    inp.pitch = this.pitch;
    inp.slot = slot;
    if (p.slot !== slot) return inp;
    const drawn = p.using === 'bow' ? p.useTicks : 0;
    inp.use = !(p.using === 'bow' && drawn >= 20);
    if (p.using === 'bow' && drawn >= 20) this.setMode('fight');
    if (away) {
      inp.strafe = this.strafeDir;
      inp.forward = dist < 10 ? -1 : dist > 24 ? 1 : 0;
    }
    this.edgeGuard(d, p, inp);
    return inp;
  }

  /** Wind charge at your feet with a jump, then the mace on the way down (section 6: smash). */
  private launch(d: Duel, p: PlayerState, inp: DuelInput, aimYaw: number, aimPitch: number, dist: number, tx: number, tz: number, view: Seen): DuelInput {
    const mace = slotOf(p, isWeapon('mace'));
    if (mace < 0 || this.modeTicks > 70) {
      this.setMode('fight');
      return inp;
    }
    inp.slot = mace;
    if (this.modeTicks < 40 && p.onGround && p.windCd === 0 && countOf(p, 'wind_charge') > 0) {
      // Look down, then throw and jump together.
      this.track(aimYaw, 90, 2);
      inp.yaw = this.yaw;
      inp.pitch = this.pitch;
      if (this.pitch >= 75 && p.slot === mace) {
        inp.use = true;
        inp.jump = true;
      }
      return inp;
    }
    if (p.onGround && this.modeTicks > 8 && p.windCd < 5) {
      this.setMode('fight');
      return inp;
    }
    // In the air: drift toward the target and smash on the way down, once its crosshair is on where it believes they
    // are and they are within reach (counted from its eyes, so not while still high above them: a missed smash
    // leaves it off balance).
    this.track(aimYaw, aimPitch, 1.5);
    inp.yaw = this.yaw;
    inp.pitch = this.pitch;
    inp.forward = dist > 1.2 ? 1 : 0;
    inp.sprintKey = inp.forward > 0;
    if (p.slot === mace && !p.onGround && p.vy < 0 && p.fallDistance >= 1.5) {
      const [lx, ly, lz] = lookVector(inp.yaw, inp.pitch);
      const on = rayToBox(p.x, p.y + eyeHeight(p), p.z, lx, ly, lz, tx - 0.4, view.y - 0.1, tz - 0.4, tx + 0.4, view.y + 1.9, tz + 0.4);
      if (on >= 0 && on <= weaponStats('mace').reach + this.level.reachSlack) {
        inp.attack = true;
        inp.target = this.foe;
        this.setMode('fight');
      }
    }
    return inp;
  }

  /** A wind charge thrown at the other player's feet: a push and 1 damage on a direct hit. */
  private wind(d: Duel, p: PlayerState, inp: DuelInput, view: Seen): DuelInput {
    const slot = slotOf(p, (id) => id === 'wind_charge');
    if (slot < 0 || p.windCd > 0 || this.modeTicks > 25) {
      this.setMode('fight');
      return inp;
    }
    const [y, pt] = lookAt(p.x, p.y + eyeHeight(p), p.z, view.x, view.y + 0.3, view.z);
    this.track(y, pt, 1.3);
    inp.yaw = this.yaw;
    inp.pitch = this.pitch;
    inp.slot = slot;
    if (p.slot === slot && Math.abs(wrapDeg(y - this.yaw)) < 6 && Math.abs(pt - this.pitch) < 6) inp.use = true;
    this.edgeGuard(d, p, inp);
    return inp;
  }

  /**
   * The crystal kit: set a crystal on the block just past the other player, then pop it with a hit
   * while they are by it, from as far back as its reach allows (the blast is weaker further off).
   */
  private crystal(d: Duel, p: PlayerState, inp: DuelInput, view: Seen, aimYaw: number, aimPitch: number): DuelInput {
    const mine = d.crystals.find((k) => k.owner === this.me && !k.cart), slot = p.off.id === 'crystal' ? p.slot : slotOf(p, (id) => id === 'crystal');
    const c = this.crystalAt;
    const eyeY = p.y + eyeHeight(p);
    if (this.modeTicks > 70 || (!mine && (!c || slot < 0 || p.crystalCd > 0 || this.modeTicks > 24))) {
      this.setMode('fight');
      this.track(aimYaw, aimPitch);
      inp.yaw = this.yaw;
      inp.pitch = this.pitch;
      return inp;
    }
    if (!mine) {
      const [y, pt] = lookAt(p.x, eyeY, p.z, c!.x + 0.5, c!.y + 1, c!.z + 0.5);
      this.track(y, pt, 1.3);
      inp.yaw = this.yaw;
      inp.pitch = this.pitch;
      inp.slot = slot;
      const probe = { ...p, yaw: this.yaw, pitch: this.pitch };
      const hit = aimBlock(d.world, probe, (x, yy, z) => isSolidBlock(d.world.get(x, yy, z)));
      if (hit && hit.x === c!.x && hit.y === c!.y && hit.z === c!.z && hit.ny === 1 && p.useDelay === 0 && p.slot === slot) inp.use = true;
      return inp;
    }
    const theirs = Math.hypot(mine.x - view.x, mine.z - view.z), own = Math.hypot(mine.x - p.x, mine.z - p.z);
    const reach = weaponStats(mainItem(p)).reach + CRYSTAL.boxHalf;
    const [y, pt] = lookAt(p.x, eyeY, p.z, mine.x, mine.y + 1, mine.z);
    this.track(y, pt, 1.5);
    inp.yaw = this.yaw;
    inp.pitch = this.pitch;
    if (own < reach - 0.8) inp.forward = -1; // a step back first
    const onIt = Math.abs(wrapDeg(y - this.yaw)) < 10 && Math.abs(pt - this.pitch) < 10;
    if (onIt && own <= reach - 0.3 && theirs < 3 && p.missTime === 0) {
      inp.attack = true;
      inp.target = -1;
      this.setMode('fight');
    } else if (theirs > 5 && this.modeTicks > 30) this.setMode('fight'); // they walked off: leave it standing
    this.edgeGuard(d, p, inp);
    return inp;
  }

  /**
   * Crystals on the ground, any player's (a hit pops one). When the other player stands by a crystal the bot can
   * reach, and the bot is further from it, it pops it. When the bot is close to one the other player could reach, it
   * backs away, or lifts its shield when it has one.
   */
  private nearCrystals(d: Duel, p: PlayerState, inp: DuelInput, view: Seen, eyeY: number): DuelInput | null {
    const L = this.level;
    const reach = weaponStats(mainItem(p)).reach + CRYSTAL.boxHalf;
    let popIt: Crystal | null = null, danger: Crystal | null = null;
    for (const c of d.crystals) {
      const own = Math.hypot(c.x - p.x, c.z - p.z), theirs = Math.hypot(c.x - view.x, c.z - view.z);
      if (Math.abs(c.y - p.y) > 3) continue;
      if (c.cart) {
        // Somebody else's TNT cart: a hit with the hand takes it away; out of reach, get away from it.
        if (!d.foes(this.me, c.owner)) continue;
        if (own > 4.5) continue;
        const minds = this.minds(c.id);
        if (own <= reach - 0.3 && minds) popIt = c;
        else if (own < 4 && this.t - this.cartAt < 40) danger = c; // not for ever: it may never go off
        continue;
      }
      if (own <= reach - 0.3 && theirs < 2.6 && own > theirs + 1) popIt = c;
      else if (own < CRYSTAL.power * 2 - 0.5 && theirs <= reach && own <= theirs + 1) danger = c;
    }
    if (this.noticed('crystal-pop', !!popIt, 2) && popIt && this.r() < 0.4 + L.items * 0.6) {
      const [y, pt] = lookAt(p.x, eyeY, p.z, popIt.x, popIt.y + (popIt.cart ? 0.5 : 1), popIt.z);
      this.track(y, pt, 1.6);
      if (Math.abs(wrapDeg(y - this.yaw)) < 10 && Math.abs(pt - this.pitch) < 10 && p.missTime === 0) {
        inp.attack = true;
        inp.target = -1;
      }
    } else if (this.noticed('crystal', !!danger, 2) && danger) {
      const hasShield = p.off.id === 'shield' && p.shieldCd === 0;
      if (hasShield && this.r() < L.block * 2) {
        const [cy, cp] = lookAt(p.x, eyeY, p.z, danger.x, danger.y, danger.z);
        this.track(cy, cp, 1.5);
        inp.use = true;
      } else {
        const away = (Math.atan2(-(p.x - danger.x), p.z - danger.z) * 180) / Math.PI;
        this.track(away, 0, 1.5);
        inp.forward = 1;
        inp.sprintKey = true;
        inp.jump = p.hCollision;
      }
    } else return null;
    this.setMode('fight');
    this.edgeGuard(d, p, inp);
    inp.yaw = this.yaw;
    inp.pitch = this.pitch;
    return inp;
  }
}
