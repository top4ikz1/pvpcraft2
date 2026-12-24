/**
 * A match: a duel of two, a team fight, or last one standing (spec sections 5 to 9, 13, 14) in rounds with a countdown and
 * no respawn; or Capture the Flag and BedWars, one long match with a `goal` (goal.ts) where you come back. Minecraft 1.9+
 * combat with every kit. Players are numbered; `sides` says who fights beside whom.
 * The same class runs on the server (authoritative), in the browser (training and bot duels) and in tests.
 * Values and sources: docs/stage3/COMBAT.md.
 */
import {
  APPLE, BODY, BOW, CART, COMBAT, CRYSTAL, DUEL, FIREBALL, ITEMS, KITS, MACE, NATURAL_REGEN_TICKS, POTION, RIPTIDE, SHIELD, SPEAR, SUMO, TOTEM, TRIDENT, WIND, anyKit,
  DRINK, GOD_APPLE, SNOWBALL, weaponStats, type ItemId, type Kit, type KitId, type WeaponStats,
} from '../config/game.ts';
import { Block, isAimable, isReplaceable, type MapDef, type World } from '../world/world.ts';
import { boxAt, eyeHeight, height, knockback, lookVector, moveWithCollision, noCollision, type Box } from './physics.ts';
import { inflate, rayBlock, rayBox, type BlockHit } from './ray.ts';
import { arrowDamage, control, disableShield, moveSelf, noIntents, type Intents } from './control.ts';
import { blastAt } from './explosion.ts';
import { waterTick } from './water.ts';
import { blocking, mainItem, spawnPlayer, type DuelInput, type PlayerState, type Stack } from './state.ts';
import { rng } from '../util/rng.ts';
import { modsOn, newMods, runMod, type Mods, type Tweak } from './mods.ts';
import { NORMAL_RULES, asKit, type DuelRules } from '../social/rules.ts';
import { armorOf, throughArmor } from '../config/armor.ts';
import { ASSIST_DAMAGE, MODES, PICKUPS, RING, type ModeId, type PickupKind } from '../config/modes.ts';
import { circleSpots, floorReach, pickupSpots, teamSpots, type Pickup } from './spots.ts';
import { Ring, type RingView } from './ring.ts';
import { sinkTo } from '../world/sink.ts';
import { PEARL, TNT, type WareId } from '../config/bedwars.ts';
import { Beds, TEAM_WOOL } from './beds.ts';
import { Flags } from './flags.ts';
import type { Act, Goal, GoalView } from './goal.ts';

export { IDLE, type DuelInput, type PlayerState, type Stack } from './state.ts';
export { charge } from './control.ts';

/** One of something for every player (or every side): two or more. */
export type Each<T> = [T, T, ...T[]];
export const each = <T>(n: number, f: (i: number) => T): Each<T> => Array.from({ length: n }, (_, i) => f(i)) as unknown as Each<T>;

export interface Stats {
  swings: number;
  hits: number;
  damageDealt: number;
  damageTaken: number;
  crits: number;
  sprintHits: number;
  combo: number;
  longestCombo: number;
  roundsWon: number;
  blocked: number;
  /** Shields knocked down with an axe, landed mace smashes, arrow hits and crystal hits (for the player's record). */
  broken: number;
  smashes: number;
  arrows: number;
  blasts: number;
  /** Knocked out others, was knocked out, helped a team mate knock someone out. */
  kills: number;
  deaths: number;
  assists: number;
  /** Flags brought home and brought back; beds broken, and players knocked out for good. */
  caps: number;
  returns: number;
  beds: number;
  finals: number;
}

export interface RoundRecap {
  dealt: number;
  taken: number;
  hits: number;
  killedBy: number; // player index or -1
  cause: DeathCause | '';
  weapon: string;
}

export type DeathCause = 'hit' | 'fall' | 'void' | 'lava' | 'blast' | 'ring';
export type Phase = 'countdown' | 'fight' | 'roundEnd' | 'matchEnd';

export interface Projectile {
  id: number;
  /** A pearl takes its thrower along; TNT lies on the ground (`age` counts to its blast); a trident that has hit something
   *  (`dmg` 0, not stuck) flies back to its owner. */
  kind: 'arrow' | 'wind' | 'pearl' | 'tnt' | 'trident' | 'fireball' | 'snowball';
  owner: number;
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  age: number;
  stuck: boolean;
  dmg: number;
}

/**
 * A Crystal Lite crystal (owner 2026-12-09: "like real crystal but simplified"): it stands on its block until a swing
 * or an arrow from either player, or another crystal's blast, pops it. (x, y, z) is the middle of the block's top.
 */
export interface Crystal {
  id: number;
  owner: number;
  x: number; y: number; z: number;
  /** Ticks since it was set (for the picture). */
  age: number;
  /** A TNT cart: arrows and blasts set it off, a hit with the hand only takes it away. */
  cart?: boolean;
}

/** The box a swing or an arrow must reach to pop a crystal. */
export function crystalBox(c: Crystal): Box {
  const { boxHalf: h, boxHeight: up } = c.cart ? CART : CRYSTAL;
  return { x0: c.x - h, y0: c.y, z0: c.z - h, x1: c.x + h, y1: c.y + up, z1: c.z + h };
}

/**
 * How one hit came to its damage, step by step: sent only while the owner's hit breakdown is on (mods.lab). `charge` 0..1;
 * `charged` the weapon's damage after it; `crit`, `smash` and `spear` what they added; `rules` and `tools` multiply;
 * `late` what the immunity window took off; `armor` the share the armor took; `soak` what golden apple hearts took;
 * `push` how the target's speed changed (blocks a tick); `dist` from the attacker's eye.
 */
export interface HitParts { base: number; charge: number; charged: number; crit: number; smash: number; spear: number; rules: number; late: number; armor: number; capped: boolean; tools: number; soak: number; push: [number, number, number]; dist: number }

export type DuelEvent =
  | { t: 'swing'; p: number }
  | { t: 'hit'; a: number; v: number; dmg: number; crit: boolean; sprint: boolean; sweep: boolean; smash: boolean; ranged: boolean; weapon: string; x: number; y: number; z: number; parts?: HitParts }
  | { t: 'block'; a: number; v: number; disabled: boolean; x: number; y: number; z: number }
  | { t: 'env'; p: number; dmg: number; cause: 'fall' | 'void' | 'lava' | 'blast' | 'ring' }
  | { t: 'heal'; p: number; hp: number; cause: 'apple' | 'potion' | 'regen' | 'pickup' }
  | { t: 'pick'; p: number; i: number; kind: PickupKind; x: number; y: number; z: number }
  | { t: 'use'; p: number; what: 'shoot' | 'wind' | 'potion' | 'eat' | 'place' | 'break' | 'bucket' | 'crystal' | 'stagger' | 'pearl' | 'landed' | 'tnt' | 'pad' | 'trident' | 'caught' | 'dash' | 'fireball' | 'cart' | 'uncart' | 'totem' | 'drink' | 'snowball' | 'splat'; x: number; y: number; z: number; /** Which block was set or broken. */ b?: number }
  | { t: 'burst'; kind: 'wind' | 'crystal' | 'tnt' | 'fireball' | 'cart'; x: number; y: number; z: number }
  /** `whole`: the map goes back to how it was built first (a round starts on an arena that had sunk). */
  | { t: 'blocks'; list: [number, number, number, number, number][]; whole?: boolean }
  /** `final`: for good (their bed is gone). */
  | { t: 'death'; p: number; by: number; cause: DeathCause; weapon: string; final?: boolean }
  /** Matches with a goal: somebody is back; a flag; a bed; a gem; a trap; a buy (only their team hears); overtime or sudden death. */
  | { t: 'back'; p: number; yaw: number }
  | { t: 'flag'; side: number; what: 'taken' | 'dropped' | 'home' | 'returned' | 'captured'; p: number }
  | { t: 'bed'; side: number; by: number }
  | { t: 'gem'; p: number; x: number; y: number; z: number }
  | { t: 'trap'; side: number; kind: 'slow' | 'alarm'; p: number }
  | { t: 'bought'; p: number; id: WareId; only: number }
  | { t: 'late' }
  | { t: 'phase'; phase: Phase; round: number; score: Each<number> }
  /** `winner`: the side that won, or -1. In a duel a side is a player. */
  | { t: 'round'; winner: number; score: Each<number>; recap: Each<RoundRecap> }
  | { t: 'end'; winner: number; score: Each<number> };

/** `guard`: the shield was up (Duel.shieldUp); with `yaw`, for a hit on a shield the attacker still saw up. */
interface Pose { x: number; y: number; z: number; sneaking: boolean; alive: boolean; yaw: number; guard: boolean }

const HISTORY = 12;

export function newStats(): Stats {
  return { swings: 0, hits: 0, damageDealt: 0, damageTaken: 0, crits: 0, sprintHits: 0, combo: 0, longestCombo: 0, roundsWon: 0, blocked: 0, broken: 0, smashes: 0, arrows: 0, blasts: 0, kills: 0, deaths: 0, assists: 0, caps: 0, returns: 0, beds: 0, finals: 0 };
}
function newRecap(): RoundRecap {
  return { dealt: 0, taken: 0, hits: 0, killedBy: -1, cause: '', weapon: '' };
}

/** The weapon a player holds right now. */
export function weaponOf(p: PlayerState): WeaponStats {
  return weaponStats(mainItem(p));
}

/** Mace smash bonus for a fall of `fall` blocks (W-Mace): +4 a block for 3, +2 for the next 5, +1 after. */
export function smashBonus(fall: number): number {
  let left = fall, bonus = 0;
  for (const [blocks, per] of MACE.smashBands) {
    const take = Math.max(0, Math.min(left, blocks));
    bonus += take * per;
    left -= take;
    if (left <= 0) break;
  }
  return bonus;
}

/** Is the source at (sx, sz) in front of a player here (the front half)? Pitch does not matter (C-Living). */
function faces(t: { x: number; z: number; yaw: number }, sx: number, sz: number): boolean {
  const [lx, , lz] = lookVector(t.yaw, 0);
  const dx = t.x - sx, dz = t.z - sz; // from the source to the defender
  return lx * dx + lz * dz < 0;
}

export class Duel {
  tick = 0;
  phase: Phase = 'countdown';
  phaseTicks: number = DUEL.countdownTicks;
  round = 1;
  /** Rounds won, by side. */
  score: Each<number>;
  winner = -1;
  readonly mode: ModeId;
  /** The side each player is on; players of one side can not hurt each other (section 14). */
  readonly sides: number[];
  readonly players: Each<PlayerState>;
  readonly stats: Each<Stats>;
  recap: Each<RoundRecap>;
  /** The ring closing in, in the modes that have one, and the things lying on the arena. */
  ring: Ring | null = null;
  pickups: Pickup[] = [];
  /** Flags or beds, in the modes that have them; then there are no rounds, and `phaseTicks` counts the match down. */
  readonly goal: Goal | null;
  /** The side that has won a match with a goal (-1: a draw), once it is decided. */
  private decided: number | null = null;
  /** Who was knocked out this round, the first one first. */
  out: number[] = [];
  private readonly spots: { x: number; y: number; z: number; yaw: number }[];
  /** Damage done this round: hurtBy[to][from], for assists. */
  private hurtBy: number[][] = [];
  /** Ticks towards the next thing that comes back (Kit.refill), by player; and how long a riptide throw still rams. */
  private due: number[][] = [];
  private ram: number[] = [];
  private fightTicks = 0;
  events: DuelEvent[] = [];
  projectiles: Projectile[] = [];
  crystals: Crystal[] = [];
  /** Counts everything done to each player by others or the world (damage, knockback, blasts, blocked hits): the
   *  server undoes stood-in steps for a late player only if nothing touched them meanwhile (net/feed.ts). */
  readonly touched: number[];
  /** What was put into each player's hands lately (hand), for the same: undoing a step must not take it away again. */
  readonly gifts: ((p: PlayerState) => void)[][];
  private nextId = 1;
  /** Ticks each player's own screen is ahead of this duel (0 when it runs on their computer): see step and guards. */
  private lead: number[];
  /** The shield is up on its holder's own screen: its useTicks at the last step, -1 when it is not. Once up it stays up
   *  until lowered, also when the measured `lead` wavers. */
  private upTicks: number[];
  private history: Pose[][] = [];
  private random: () => number;
  readonly world: World;
  readonly kits: Each<KitId>;
  /** The owner's tools (section 42), and whether any was used in this duel: then it counts for nobody's record. */
  mods: Mods;
  modded = false;
  /** The map picked for the next duel (mod menu); a rematch opens there. */
  nextMap = '';
  /** What the last hit lost on the way (hurt), for the breakdown. */
  private cut = { late: 0, armor: 0, capped: false, soak: 0 };

  /** `match`: which mode it is and who is on which side; a duel of two without it. */
  constructor(readonly map: MapDef, kit: KitId | readonly KitId[], seed = 1, rules?: DuelRules, match: { mode?: ModeId; sides?: number[] } = {}) {
    this.mode = match.mode ?? 'duel';
    this.sides = match.sides ?? [0, 1];
    const n = this.sides.length, m = MODES[this.mode];
    this.rules = rules ?? { ...NORMAL_RULES, firstTo: m.firstTo as DuelRules['firstTo'] };
    this.world = map.world;
    this.withPickups = m.pickups || this.rules.pickups;
    this.goal = m.goal === 'flag' ? new Flags(this) : m.goal === 'bed' ? new Beds(this) : null; // beds are part of the arena
    this.world.seal();
    this.kits = each(n, (i) => (typeof kit === 'string' ? kit : kit[i] ?? kit[0]!));
    this.random = rng(seed * 2654435761 + 17);
    this.spots = this.goal ? this.sides.map((_, i) => this.goal!.start(i)) : this.mode === 'duel' ? map.spawns : this.mode === 'last' ? circleSpots(map, n) : teamSpots(map, m.perSide);
    this.score = each(Math.max(...this.sides) + 1, () => 0);
    this.stats = each(n, newStats);
    this.recap = each(n, newRecap);
    this.mods = newMods(n);
    this.touched = Array<number>(n).fill(0);
    this.gifts = Array.from({ length: n }, () => []);
    this.lead = Array<number>(n).fill(0);
    this.upTicks = Array<number>(n).fill(-1);
    this.players = each(n, (i) => this.spawnState(i));
    this.ready();
    this.record();
    this.events.push({ t: 'phase', phase: this.phase, round: this.round, score: [...this.score] });
  }

  rules: DuelRules;
  /** Things to pick up lie on the arena: by the mode, or because a custom lobby wants them. */
  readonly withPickups: boolean;
  private reach = 0;
  /** The ring, the pickups and this round's tallies, as at the start of a round. */
  private ready(): void {
    const m = MODES[this.mode], n = this.sides.length;
    this.hurtBy = Array.from({ length: n }, () => Array<number>(n).fill(0));
    this.out = [];
    this.fightTicks = 0;
    this.due = Array.from({ length: n }, () => []);
    this.ram = Array<number>(n).fill(0);
    // The ring of the mode, or one that starts to close when these rules say so.
    const own = this.rules.shrink, steps = own < 0 ? m.ring : own === 0 ? [] : [{ ...(m.ring[0] ?? MODES.team2.ring[0]!), wait: own * 1200 }, ...(m.ring.length ? m.ring : MODES.team2.ring).slice(1)];
    if (steps.length) this.ring = new Ring(steps, (this.reach ||= this.goal ? this.goalReach() : floorReach(this.map)));
    if (this.withPickups) this.pickups = (this.pickups.length ? this.pickups : pickupSpots(this.map)).map((p) => ({ ...p, wait: PICKUPS.first }));
  }

  /** From the middle to behind the furthest base: islands far apart are no floor to walk over. */
  private goalReach(): number {
    const cx = this.world.sx / 2, cz = this.world.sz / 2;
    return Math.ceil(Math.max(...this.goal!.bases.flatMap((b) => b.spawns.map((s) => Math.hypot(s.x - cx, s.z - cz))))) + 14;
  }

  /** Are they against each other? */
  foes(a: number, b: number): boolean {
    return a !== b && this.sides[a] !== this.sides[b];
  }
  /** Can a hurt b? Their own team too, when the rules say so. */
  harms(a: number, b: number): boolean {
    return a !== b && (this.rules.friendly || this.sides[a] !== this.sides[b]);
  }
  /** Full health here (rules of a match of their own can change it). */
  get full(): number {
    return this.rules.health;
  }
  /** Somebody with a full health of their own, by seat: the boss of the week (progress/events.ts). */
  private fulls: (number | undefined)[] = [];
  setFull(i: number, hp: number): void {
    this.fulls[i] = hp;
    this.players[i]!.health = hp;
  }
  fullOf(i: number): number {
    return this.fulls[i] ?? this.rules.health;
  }
  /** What is in a kit: one of the game's, or the one these rules bring along. */
  kitDef(id: KitId): Kit {
    return id === 'custom' && this.rules.own ? (this.ownKit ??= asKit(this.rules.own)) : KITS[id];
  }
  private ownKit: Kit | null = null;
  kitOf(i: number): Kit {
    return this.kitDef(this.players[i]!.kit);
  }
  /** Hits only push here (Sumo). */
  get pushes(): boolean {
    return this.rules.push || !!this.kitDef(this.kits[0]!).push;
  }
  /** An item as a weapon, with the charge time and the reach of these rules. */
  armed(id: ItemId | null): WeaponStats {
    const w = weaponStats(id), { wait, reach } = this.rules;
    return wait === 1 && reach === 1 ? w : { ...w, cooldownTicks: w.cooldownTicks * wait, reach: w.reach * reach };
  }
  /** Is someone on this side still in the round? */
  standing(side: number): boolean {
    return this.players.some((p, i) => p.alive && this.sides[i] === side);
  }

  /** One command from the owner's mod menu. Returns what was done, or null when nothing was. */
  mod(cmd: unknown): string | null {
    const done = runMod(this, cmd);
    if (done) this.modded = true;
    for (let i = 0; done && i < this.players.length; i++) this.touch(i);
    return done;
  }
  get modsOn(): boolean {
    return modsOn(this.mods);
  }
  /** Everything that bends player i's own movement and items (the player's screen predicts with the same). */
  tweak(i: number): Tweak {
    const m = this.mods, w = m.who[i]!;
    const g = this.goal, beds = g instanceof Beds ? g : null, kit = this.kitOf(i), r = this.rules;
    return {
      speed: r.speed * w.speed * (g?.speed(i) ?? 1) * (kit.speed ?? 1) * (this.players[i]!.speedTicks > 0 ? DRINK.speedMul : 1), jump: r.jump * w.jump * (kit.jump ?? 1), gravity: r.gravity * m.gravity,
      fly: w.fly, noclip: w.noclip, endless: w.endless || r.endless, quick: w.quick || r.quick, paused: m.paused, wait: r.wait, build: r.build,
      noWind: g?.noWind(i) ?? false, noPads: !m.pads, bridge: !!beds, ...(beds ? { digs: (x: number, y: number, z: number) => beds.digs(i, x, y, z) } : {}),
    };
  }
  /** End a player's life at once (mod menu). */
  strike(i: number): void {
    if (this.phase !== 'fight' || !this.players[i]!.alive) return;
    this.players[i]!.health = 0;
    this.kill(i, 'hit', 'Owner');
  }
  restartRound(): void {
    this.resetRound();
    this.setPhase('countdown', DUEL.countdownTicks);
  }
  /** A wish from a player in a match with a goal: another kit, or something from the shop. Returns why not, or ''. */
  act(i: number, a: Act): string {
    return this.goal && this.phase !== 'matchEnd' && this.phase !== 'roundEnd' ? this.goal.act(i, a) : 'Not in this match.';
  }
  /** Put this kit on a player where they stand. */
  dress(i: number, kit: KitId): void {
    if (!anyKit(kit)) return;
    this.kits[i] = kit;
    this.due[i] = [];
    this.projectiles = this.projectiles.filter((x) => x.kind !== 'trident' || x.owner !== i);
    this.hand(i, (p) => {
      const s = spawnPlayer(kit, p, this.kitDef(kit));
      Object.assign(p, { kit, armor: s.armor, inv: s.inv, off: s.off, arrows: s.arrows, slot: 0, heldId: s.heldId, using: 'none', useTicks: 0 });
    });
  }
  /** Something lands in a player's hands that their own keys did not do: another kit, a thing from the shop, a trident that
   *  came back. `give` changes only the state it gets: when the server undoes stood-in steps, it is done to that state again. */
  hand(i: number, give: (p: PlayerState) => void): void {
    give(this.players[i]!);
    const list = this.gifts[i]!;
    list.push(give);
    if (list.length > 40) list.shift();
  }
  /** Somebody is back in a match with a goal. */
  returned(i: number, s: { yaw: number }): void {
    this.hurtBy[i]!.fill(0);
    this.due[i] = [];
    this.recap[i] = newRecap();
    this.stats[i]!.combo = 0;
    this.touch(i);
    this.events.push({ t: 'back', p: i, yaw: s.yaw });
  }
  mend(i: number, hp: number): void {
    this.heal(i, hp, 'regen');
  }
  /** Change cells of the arena and tell everybody. */
  setBlocks(list: [number, number, number, number][]): void {
    const w = this.world;
    for (const [x, y, z, b] of list) {
      w.set(x, y, z, b);
      w.water[w.idx(x, y, z)] = 0;
      w.placed[w.idx(x, y, z)] = 0;
    }
    this.changed(list.map(([x, y, z]) => w.idx(x, y, z)));
  }
  /** The owner's tools: this side has won (-1: a draw); sudden death now (0), or this many seconds more. */
  decide(side: number): void {
    this.decided = side;
    this.events.push({ t: 'round', winner: side, score: [...this.score], recap: this.recap.map((r) => ({ ...r })) as Each<RoundRecap> });
    this.setPhase('roundEnd', DUEL.roundEndTicks);
  }
  clock(seconds: number): string | null {
    if (!this.goal || this.phase !== 'fight') return null;
    if (!seconds) {
      this.goal.hurry();
      return 'sudden death';
    }
    this.wind(this.phaseTicks + Math.round(seconds * 20));
    this.ring?.more(Math.round(seconds * 20));
    return `${Math.round(seconds)} s more`;
  }
  /** Wind the match's clock up to this many ticks. */
  wind(ticks: number): void {
    this.phaseTicks = ticks;
  }
  resetMap(): void {
    // A sunken arena comes back whole: everybody puts it back themselves instead of being sent every block.
    const whole = this.sunk < Infinity;
    this.sunk = Infinity;
    const changed = this.world.restore();
    if (whole) return void this.events.push({ t: 'blocks', list: [], whole });
    if (changed.length) this.events.push({ t: 'blocks', list: changed.map((i) => [...this.world.coords(i), this.world.data[i]!, 0]) });
  }

  /** The kit of player 0 (duels always use one kit for both sides). */
  get kit(): KitId {
    return this.kits[0];
  }

  private spawnState(i: number): PlayerState {
    return spawnPlayer(this.kits[i]!, this.spots[i]!, this.kitDef(this.kits[i]!), this.fullOf(i));
  }

  /** Full reset of health, items, cooldowns, projectiles and the map between rounds (section 13). */
  private resetRound(): void {
    this.goal?.reset();
    this.decided = null;
    if (this.goal) this.score = this.score.map(() => 0) as Each<number>;
    for (let i = 0; i < this.players.length; i++) Object.assign(this.players[i]!, this.spawnState(i));
    this.recap = each(this.players.length, newRecap);
    this.ready();
    for (const s of this.stats) s.combo = 0;
    this.projectiles = [];
    this.crystals = [];
    this.resetMap();
  }

  get locked(): boolean {
    return this.phase !== 'fight';
  }

  /** Pose of player i as seen at `tick` (for lag compensation). */
  poseAt(i: number, tick: number): Pose {
    const back = Math.max(0, Math.min(this.history.length - 1, this.tick - tick));
    return this.history[this.history.length - 1 - back]![i]!;
  }

  private record(): void {
    this.history.push(this.players.map((p, i) => ({ x: p.x, y: p.y, z: p.z, sneaking: p.sneaking, alive: p.alive, yaw: p.yaw, guard: this.shieldUp(i) })));
    if (this.history.length > HISTORY) this.history.shift();
  }

  /** Is player i's shield up, on their own screen or here? */
  shieldUp(i: number): boolean {
    const p = this.players[i]!;
    return p.using === 'shield' && (this.upTicks[i]! >= 0 || blocking(p));
  }

  /** How long player i's shield has been coming up on their own screen, for the other player's screen: it draws the
   *  shield as far up as its holder sees it, instead of starting the rise when the news arrives. */
  shieldShown(i: number): number {
    const p = this.players[i]!;
    return this.shieldUp(i) ? Math.max(SHIELD.raiseTicks, p.useTicks) : Math.min(SHIELD.raiseTicks - 1, p.useTicks + this.lead[i]!);
  }

  /**
   * Check a swing against the target as the attacker saw it. Ray from the eye along the look must reach the target's
   * box within the weapon's reach, with no block in front of it. `tolerance` is 0 for the client's own check and
   * COMBAT.reachTolerance on the server. Returns the distance, or -1.
   */
  hitDistance(a: number, v: number, yaw: number, pitch: number, viewTick: number, reach: number, tolerance: number): number {
    const p = this.players[a]!;
    const maxBack = Math.ceil(COMBAT.maxRewindMs / 50);
    const t0 = Math.max(this.tick - maxBack, Math.min(this.tick, Math.floor(viewTick)));
    const [dx, dy, dz] = lookVector(yaw, pitch);
    const ox = p.x, oy = p.y + eyeHeight(p), oz = p.z;
    // Accept the pose at the viewed tick or the next one (the client renders between snapshots).
    for (const t of new Set([t0, Math.min(this.tick, t0 + 1)])) {
      const pose = this.poseAt(v, t);
      if (!pose.alive) continue;
      const box: Box = inflate(boxAt(pose.x, pose.y, pose.z, pose.sneaking ? BODY.sneakHeight : BODY.height), tolerance);
      const d = rayBox(ox, oy, oz, dx, dy, dz, box);
      if (d < 0 || d > reach + tolerance) continue;
      if (rayBlock(this.world, ox, oy, oz, dx, dy, dz, d) < d) continue;
      return d;
    }
    return -1;
  }

  validHit(a: number, v: number, yaw: number, pitch: number, viewTick: number, reach: number, tolerance: number): boolean {
    return this.hitDistance(a, v, yaw, pitch, viewTick, reach, tolerance) >= 0;
  }

  /**
   * Apply damage with Minecraft's hurt rules (immunity window, armor, absorption, the 14 HP cap). Returns damage done
   * and whether it was a fresh hit (knockback and the red flash happen only then).
   */
  private hurt(v: number, raw: number, from: number, useArmor: boolean, cap: number = COMBAT.maxHitDamage): { dealt: number; full: boolean } {
    const t = this.players[v]!;
    if (!t.alive || raw <= 0 || this.mods.who[v]!.god) return { dealt: 0, full: false };
    const byPlayer = from >= 0 && from !== v;
    if (byPlayer && !this.harms(from, v)) return { dealt: 0, full: false }; // friendly fire is off (section 14)
    if (byPlayer) raw *= this.rules.damage;
    if (raw <= 0) return { dealt: 0, full: false };
    this.touch(v);
    if (from >= 0 && from !== v && t.protectedTicks > 0) return { dealt: 0, full: false }; // spawn protection
    let amount: number, full: boolean;
    this.cut = { late: 0, armor: 0, capped: false, soak: 0 };
    if (t.invulnerableTime > COMBAT.immunityTicks) {
      if (raw <= t.lastHurt) return { dealt: 0, full: false };
      amount = raw - t.lastHurt;
      this.cut.late = t.lastHurt;
      t.lastHurt = raw;
      full = false;
    } else {
      t.lastHurt = raw;
      t.invulnerableTime = COMBAT.invulnerableTicks;
      t.hurtTime = COMBAT.hurtTicks;
      amount = raw;
      full = true;
    }
    if (useArmor && amount > 0) {
      // Minecraft's armor, then what a base upgrade adds to it (BedWars).
      const left = throughArmor(amount, t.armor) * (1 - (this.goal?.guard(v) ?? 0));
      this.cut.armor = 1 - left / amount;
      amount = left;
    }
    // The most one hit can do (section 6); rules of their own that ask for more damage get it.
    const most = Math.min(cap, COMBAT.maxHitDamage) * Math.max(1, this.rules.damage, this.full / BODY.maxHealth);
    this.cut.capped = amount > most;
    amount = Math.min(amount, most);
    if (byPlayer) amount *= this.mods.damage;
    amount = Math.round(amount * 100) / 100;
    // Absorption takes it first (golden apples).
    const soak = Math.min(t.absorption, amount);
    this.cut.soak = soak;
    t.absorption = Math.round((t.absorption - soak) * 100) / 100;
    t.health = Math.max(0, Math.round((t.health - (amount - soak)) * 100) / 100);
    if (from >= 0 && from !== v) {
      t.lastAttacker = from;
      t.lastAttackerTick = this.tick;
    }
    const saved = t.health <= 0 ? [t.off, t.inv[t.slot]!].find((s) => s.id === 'totem' && s.n > 0) : undefined;
    if (saved) {
      Object.assign(saved, { id: null, n: 0 });
      Object.assign(t, { health: TOTEM.health, absorption: TOTEM.absorption, regenTicks: TOTEM.regenTicks });
      this.events.push({ t: 'use', p: v, what: 'totem', x: t.x, y: t.y + 1, z: t.z });
    }
    return { dealt: amount, full };
  }

  private heal(i: number, hp: number, cause: 'apple' | 'potion' | 'regen' | 'pickup'): void {
    const p = this.players[i]!;
    if (!p.alive || hp <= 0) return;
    const before = p.health;
    p.health = Math.min(this.fullOf(i), Math.round((p.health + hp) * 100) / 100);
    if (p.health > before) this.events.push({ t: 'heal', p: i, hp: Math.round((p.health - before) * 100) / 100, cause });
  }

  private kill(v: number, cause: DeathCause, weapon: string): void {
    const t = this.players[v]!;
    if (!t.alive) return;
    t.alive = false;
    t.using = 'none';
    this.projectiles = this.projectiles.filter((x) => x.kind !== 'trident' || x.owner !== v);
    const by = t.lastAttacker >= 0 && this.tick - t.lastAttackerTick <= COMBAT.killCreditTicks ? t.lastAttacker : -1;
    this.recap[v]!.killedBy = by;
    this.recap[v]!.cause = cause;
    this.recap[v]!.weapon = weapon;
    this.out.push(v);
    this.stats[v]!.deaths++;
    if (by >= 0) {
      this.stats[by]!.kills++;
      this.hurtBy[v]!.forEach((dmg, a) => { if (a !== by && this.sides[a] === this.sides[by] && dmg >= ASSIST_DAMAGE) this.stats[a]!.assists++; });
    }
    const final = this.goal?.died(v, by) ?? false;
    this.events.push({ t: 'death', p: v, by, cause, weapon, ...(final ? { final } : {}) });
  }

  /** Book a landed hit in the stats and the recap. */
  private book(a: number, v: number, dealt: number): void {
    if (a < 0 || a === v) {
      this.stats[v]!.damageTaken += dealt;
      this.recap[v]!.taken += dealt;
      return;
    }
    const sa = this.stats[a]!, sv = this.stats[v]!;
    sa.hits++;
    sa.damageDealt += dealt;
    sv.damageTaken += dealt;
    this.hurtBy[v]![a]! += dealt;
    sa.combo++;
    sa.longestCombo = Math.max(sa.longestCombo, sa.combo);
    sv.combo = 0;
    this.recap[a]!.dealt += dealt;
    this.recap[a]!.hits++;
    this.recap[v]!.taken += dealt;
  }

  step(inputs: readonly (DuelInput | null | undefined)[]): void {
    const n = this.players.length;
    if (this.phase === 'matchEnd') return;
    if (this.mods.paused) {
      // The owner paused the duel: time passes for the connection only.
      this.tick++;
      this.record();
      return;
    }
    const locked = this.locked;
    const idle = (i: number): DuelInput => ({ forward: 0, strafe: 0, jump: false, sneak: false, sprintKey: false, yaw: this.players[i]!.yaw, pitch: this.players[i]!.pitch, slot: this.players[i]!.slot, attack: false, attackHeld: false, use: false, swap: false, potion: false, target: -1, viewTick: this.tick });
    const inp = each(n, (i) => inputs[i] ?? idle(i));
    // How far each player's own screen is ahead of the server (their input took a while to get here, and the answer
    // takes a while to get back), from the tick they were looking at when they pressed.
    for (let i = 0; i < n; i++) this.lead[i] = inp[i]!.viewTick > 0 ? Math.max(0, Math.min(SHIELD.raiseTicks, this.tick - inp[i]!.viewTick - 1)) : 0;

    // 1. Each player's own controls, judged on the state before anyone moves this tick.
    const intents: Intents[] = [];
    for (let i = 0; i < n; i++) {
      const p = this.players[i]!;
      intents[i] = control(this.world, p, inp[i]!, locked, this.tick, (pp) => this.swingReachesCrystal(pp), this.tweak(i));
      if (intents[i]!.swing) {
        this.stats[i]!.swings++;
        this.events.push({ t: 'swing', p: i });
      }
      this.upTicks[i] = p.using === 'shield' && (blocking(p, this.lead[i]) || (this.upTicks[i]! >= 0 && p.useTicks > this.upTicks[i]!)) ? p.useTicks : -1;
    }

    // 2. Melee, applied together so it is fair to both. A crystal in front of the player takes the hit instead.
    const hits: { a: number; v: number; it: Intents; dist: number; w: WeaponStats }[] = [];
    const pops: { a: number; c: Crystal }[] = [];
    for (let a = 0; a < n; a++) {
      const it = intents[a]!;
      if (!it.swing) continue;
      const plain = this.armed(this.players[a]!.heldId), w = this.players[a]!.powerTicks > 0 ? { ...plain, damage: plain.damage + DRINK.strengthAdd } : plain;
      const v = it.target;
      let dist = -1;
      if (v >= 0 && v < n && this.harms(a, v) && this.players[v]!.alive) dist = this.hitDistance(a, v, inp[a]!.yaw, inp[a]!.pitch, inp[a]!.viewTick, w.reach, COMBAT.reachTolerance);
      const cr = this.crystalAimed(this.players[a]!, w.reach + COMBAT.reachTolerance);
      if (cr && (dist < 0 || cr.d <= dist)) pops.push({ a, c: cr.c });
      else if (dist >= 0) hits.push({ a, v, it, dist, w });
      else if (it.smash) this.stagger(a);
    }
    for (const h of hits) this.melee(h.a, h.v, h.it, h.dist, h.w, inp[h.a]!);
    for (const { a, c } of pops) {
      if (!c.cart) this.pop(c, a);
      else if (this.crystals.includes(c)) {
        this.crystals = this.crystals.filter((k) => k !== c);
        this.events.push({ t: 'use', p: a, what: 'uncart', x: c.x, y: c.y + 0.4, z: c.z });
      }
    }

    // 3. Projectiles and crystals already out, then this tick's items (new ones start moving next tick).
    this.flyProjectiles();
    this.tickCrystals();
    for (let i = 0; i < n; i++) this.useItems(i, intents[i]!);

    // 4. Movement, falls, the void and lava.
    for (let k = 0; k < n; k++) {
      const p = this.players[k]!;
      if (p.hurtTime > 0) p.hurtTime--;
      if (p.invulnerableTime > 0) p.invulnerableTime--;
      if (p.protectedTicks > 0 && !locked) p.protectedTicks--;
      if (!p.alive) continue;
      const r = moveSelf(this.world, p, inp[k]!, locked, this.tweak(k));
      if (r.launched) this.events.push({ t: 'use', p: k, what: 'pad', x: p.x, y: p.y, z: p.z });
      if (r.fallDamage > 0 && !locked && this.rules.fall) {
        const { dealt } = this.hurt(k, r.fallDamage, -1, false);
        if (dealt > 0) {
          this.book(-1, k, dealt);
          this.events.push({ t: 'env', p: k, dmg: dealt, cause: 'fall' });
          if (p.health <= 0) this.kill(k, 'fall', 'Fall');
        }
      }
      if (p.fluid === 2 && p.alive && !locked) {
        // Lava burns 4 HP; the immunity window makes that every half second (C-Living).
        const { dealt } = this.hurt(k, COMBAT.lavaDamage, -1, true);
        if (dealt > 0) {
          this.book(-1, k, dealt);
          this.events.push({ t: 'env', p: k, dmg: dealt, cause: 'lava' });
          if (p.health <= 0) this.kill(k, 'lava', 'Lava');
        }
      }
      if (p.y < this.map.voidY && this.mods.who[k]!.god) Object.assign(p, this.spots[k]!, { vx: 0, vy: 0, vz: 0, fallDistance: 0 });
      if (p.y < this.map.voidY && p.alive && (this.goal || this.pushes)) this.kill(k, 'void', 'Void'); // no slow end down there: they are back in 5 s, and off the ring is out in Sumo
      else if (p.y < this.map.voidY && p.alive) {
        if (p.voidTicks % COMBAT.voidDamageEveryTicks === 0) {
          // Void damage ignores armor and the immunity window (Minecraft's out_of_world damage).
          p.health = Math.max(0, p.health - COMBAT.voidDamage);
          this.book(-1, k, COMBAT.voidDamage);
          this.events.push({ t: 'env', p: k, dmg: COMBAT.voidDamage, cause: 'void' });
          if (p.health <= 0) this.kill(k, 'void', 'Void');
        }
        p.voidTicks++;
      }
      // Healing over time: Regeneration from golden apples, and SMP Simple's slow natural regeneration.
      if (!locked && p.alive) {
        if (p.regenTicks > 0) {
          if (p.regenTicks % APPLE.regenEvery === 0) this.heal(k, 1, 'regen');
          p.regenTicks--;
        }
        const back = this.rules.heal < 0 ? Number(this.kitOf(k).naturalRegen) : this.rules.heal;
        if (back > 0 && p.health < this.fullOf(k)) {
          if (++p.natRegen >= NATURAL_REGEN_TICKS / back) {
            p.natRegen = 0;
            this.heal(k, 1, 'regen');
          }
        } else p.natRegen = 0;
      }
    }

    if (!locked) {
      this.fightTicks++;
      this.refill();
      this.ramming();
      this.closeIn();
      this.pickUp();
      this.goal?.tick();
    }

    // 5. Placed water flows one block every 5 ticks.
    if (this.tick % 5 === 0) {
      const changed = waterTick(this.world);
      if (changed.length) this.events.push({ t: 'blocks', list: changed.map((i) => [...this.world.coords(i), this.world.data[i]!, this.world.water[i]!]) });
    }

    // 6. Round flow.
    this.phaseTicks--;
    if (this.phase === 'countdown' && this.phaseTicks <= 0) this.setPhase('fight', MODES[this.mode].time ?? 0);
    else if (this.phase === 'fight' && this.goal) {
      if (this.phaseTicks <= 0) this.goal.timeUp();
      const won = this.goal.over();
      if (won !== null) {
        this.sides.forEach((s, i) => { if (s === won) this.stats[i]!.roundsWon++; });
        this.decide(won);
      }
    } else if (this.phase === 'fight') {
      const left = new Set(this.sides.filter((_, i) => this.players[i]!.alive));
      if (left.size <= 1) {
        const winner = left.size ? [...left][0]! : -1;
        if (winner >= 0) {
          this.score[winner]!++;
          this.sides.forEach((s, i) => { if (s === winner) this.stats[i]!.roundsWon++; });
        }
        this.events.push({ t: 'round', winner, score: [...this.score], recap: this.recap.map((r) => ({ ...r })) as Each<RoundRecap> });
        this.setPhase('roundEnd', DUEL.roundEndTicks);
      }
    } else if (this.phase === 'roundEnd' && this.phaseTicks <= 0) {
      const done = this.decided ?? this.score.findIndex((s) => s >= this.rules.firstTo);
      if (done >= 0 || this.decided !== null) {
        this.winner = done;
        this.setPhase('matchEnd', 0);
        this.events.push({ t: 'end', winner: done, score: [...this.score] });
      } else {
        this.round++;
        this.resetRound();
        this.setPhase('countdown', DUEL.countdownTicks);
      }
    }
    this.tick++;
    this.record();
  }

  /**
   * One extra step for player i between ticks: the server catching up on a player whose inputs came in a burst (after
   * the connection froze for a moment), so none of their steps is thrown away (net/inputs.ts). The same controls, items
   * and movement the tick gives that player, and fall damage; swings, F and the potion key are never in it (the queue
   * moves them to the next tick's input), and the round's timers do not run.
   */
  catchUp(i: number, inp: DuelInput): void {
    if (this.phase === 'matchEnd' || this.mods.paused) return;
    const locked = this.locked;
    const p = this.players[i]!;
    const it = control(this.world, p, { ...inp, attack: false, swap: false, potion: false, target: -1 }, locked, this.tick, (pp) => this.swingReachesCrystal(pp), this.tweak(i));
    this.useItems(i, it);
    if (!p.alive) return;
    const r = moveSelf(this.world, p, inp, locked, this.tweak(i));
    if (r.fallDamage > 0 && !locked && this.rules.fall) {
      const { dealt } = this.hurt(i, r.fallDamage, -1, false);
      if (dealt > 0) {
        this.book(-1, i, dealt);
        this.events.push({ t: 'env', p: i, dmg: dealt, cause: 'fall' });
        if (p.health <= 0) this.kill(i, 'fall', 'Fall');
      }
    }
  }

  /** What a kit gets back by itself (Kit.refill): one at a time, while there is less than the most of it. */
  private refill(): void {
    this.players.forEach((p, i) => this.kitOf(i).refill?.forEach((r, k) => {
      if (!p.alive) return;
      const id = r.id, had = id === 'arrow' ? p.arrows : [...p.inv, p.off].reduce((n, s) => n + (s.id === id ? s.n : 0), 0), due = this.due[i]!;
      due[k] = had >= r.max ? 0 : (due[k] ?? 0) + 1;
      if (due[k]! < r.every) return;
      due[k] = 0;
      this.hand(i, (q) => {
        if (id === 'arrow') return void q.arrows++;
        // Onto the ones they have, else back where the kit keeps it, else the first free place.
        const all = [...q.inv, q.off], home = this.kitDef(q.kit).hotbar.findIndex((s) => s?.[0] === id), free = (s: Stack | undefined) => !!s && (!s.id || s.n <= 0);
        const at = all.find((s) => s.id === id && s.n > 0) ?? (home >= 0 && free(q.inv[home]) ? q.inv[home] : home < 0 && free(q.off) ? q.off : all.find(free));
        if (at) Object.assign(at, { id, n: (at.id === id ? Math.max(0, at.n) : 0) + 1 });
      });
    }));
  }

  /** Whoever a riptide trident carries hits the first enemy in the way, once. */
  private ramming(): void {
    this.ram.forEach((left, i) => {
      if (left <= 0) return;
      this.ram[i]!--;
      const p = this.players[i]!, me = inflate(boxAt(p.x, p.y, p.z, height(p)), RIPTIDE.ramRadius);
      if (!p.alive) return;
      const v = this.players.findIndex((o, k) => o.alive && this.harms(i, k) && ((b: Box) => b.x0 < me.x1 && b.x1 > me.x0 && b.y0 < me.y1 && b.y1 > me.y0 && b.z0 < me.z1 && b.z1 > me.z0)(boxAt(o.x, o.y, o.z, height(o))));
      if (v < 0) return;
      this.ram[i] = 0;
      const t = this.players[v]!;
      if (this.shieldUp(v) && faces(t, p.x, p.z)) {
        this.stats[v]!.blocked++;
        this.events.push({ t: 'block', a: i, v, disabled: false, x: t.x, y: t.y + 1, z: t.z });
        return;
      }
      const { dealt, full } = this.hurt(v, RIPTIDE.ramDamage, i, true);
      if (dealt <= 0) return;
      if (full) knockback(t, RIPTIDE.ramPush * this.rules.knockback * this.mods.knockback, -p.vx, -p.vz);
      this.book(i, v, dealt);
      this.events.push({ t: 'hit', a: i, v, dmg: dealt, crit: false, sprint: true, sweep: false, smash: false, ranged: false, weapon: 'Riptide Trident', x: t.x, y: t.y + 1.1, z: t.z });
      if (t.health <= 0) this.kill(v, 'hit', 'Riptide Trident');
    });
  }

  private touch(i: number): void {
    if (i >= 0 && i < this.touched.length) this.touched[i]!++;
  }

  // ---------------------------------------------------------------- the ring and the pickups

  /** Where a player is against the ring: how many blocks inside it (negative: outside). A big number without one. */
  inside(p: { x: number; z: number }): number {
    return this.ring ? this.ring.r - Math.hypot(p.x - this.world.sx / 2, p.z - this.world.sz / 2) : 999;
  }
  /** How far out the ground of a sinking arena still stands. */
  private sunk = Infinity;
  /** What differs from the map as built, for someone who joins: without the ground that sank, which they take away themselves. */
  changes(): ReturnType<World['diff']> {
    const w = this.world, all = w.diff();
    return this.sunk < Infinity ? all.filter(([x, , z]) => Math.hypot(x + 0.5 - w.sx / 2, z + 0.5 - w.sz / 2) <= this.sunk) : all;
  }
  /** Take the ground away outside the ring (arenas that sink); the browser does the same from the ring's size. */
  sink(r: number): number[] {
    if (!this.map.sinks || r + this.map.sinks >= Math.min(this.sunk, this.reach + 1)) return [];
    const was = this.sunk;
    this.sunk = r + this.map.sinks;
    const gone = sinkTo(this.world, this.sunk, was);
    if (gone.length) this.onSink?.(gone);
    return gone;
  }
  /** Blocks went under (cell numbers of the world): the browser draws them away. */
  onSink: ((cells: number[]) => void) | null = null;
  /** A round starts on an arena that had sunk: as it was built (the browser's side of a 'blocks' event with `whole`). */
  whole(): void {
    this.sunk = Infinity;
    this.world.restore();
  }

  private closeIn(): void {
    const ring = this.ring;
    if (!ring) return;
    ring.tick();
    this.sink(ring.view.r);
    if (this.fightTicks % RING.every) return;
    this.players.forEach((p, i) => {
      if (!p.alive || this.mods.who[i]!.god || this.inside(p) > -RING.edge) return;
      const dmg = ring.closing ? RING.last : RING.damage;
      p.health = Math.max(0, Math.round((p.health - dmg) * 100) / 100);
      this.touch(i);
      this.book(-1, i, dmg);
      this.events.push({ t: 'env', p: i, dmg, cause: 'ring' });
      if (p.health <= 0) this.kill(i, 'ring', 'Ring');
    });
  }

  private pickUp(): void {
    this.pickups.forEach((k, i) => {
      if (k.wait < 0) return;
      if (this.inside(k) < 0) {
        k.wait = -1; // the ring took it
        return;
      }
      if (k.wait > 0) {
        k.wait--;
        return;
      }
      // Whoever stands nearest gets it.
      const near = this.players.map((p, j) => ({ p, j, d: Math.hypot(p.x - k.x, p.z - k.z) })).filter((o) => o.p.alive && o.d < PICKUPS.radius && Math.abs(o.p.y - k.y) < 1.6).sort((a, b) => a.d - b.d);
      for (const { j } of near) {
        if (!this.give(j, k.kind)) continue;
        k.wait = PICKUPS.back;
        this.events.push({ t: 'pick', p: j, i, kind: k.kind, x: k.x, y: k.y, z: k.z });
        break;
      }
    });
  }
  private give(i: number, kind: PickupKind): boolean {
    const p = this.players[i]!;
    if (kind === 'heal') {
      if (p.health >= this.fullOf(i)) return false;
      this.heal(i, PICKUPS.heal, 'pickup');
      this.touch(i); // it is gone from the ground, so it stays theirs
      return true;
    }
    const id = kind === 'apple' ? 'golden_apple' : 'wind_charge', n = PICKUPS[kind], all = [...p.inv, p.off];
    const slot = all.find((s) => s.id === id && s.n > 0) ?? all.find((s) => !s.id || s.n <= 0);
    if (!slot || (slot.id === id && slot.n + n > ITEMS[id].stack)) return false;
    Object.assign(slot, { id, n: (slot.id === id ? Math.max(0, slot.n) : 0) + n });
    this.touch(i);
    return true;
  }

  /**
   * Does v's shield stop a hit from a? It does when it is up on either player's screen (owner 2026-12-22: "they or u can
   * still hit them THRU the shield"): on the holder's own, which is ahead of the server (`lead`), or on the attacker's
   * when they swung, which is behind it. A shield an axe has just knocked down does not count as seen up.
   */
  private guards(a: number, v: number, inp: DuelInput): boolean {
    const att = this.players[a]!, tgt = this.players[v]!;
    if (this.shieldUp(v) && faces(tgt, att.x, att.z)) return true;
    if (tgt.shieldCd > 0) return false;
    // They saw the other player as at `viewTick`, but the shield as in the newest tick they had (older game files: both
    // as at `viewTick`).
    const view = Math.floor(inp.viewTick), seen = this.poseAt(v, Math.min(this.tick, view + 1));
    const shield = inp.ahead ? this.poseAt(v, Math.min(this.tick, view + inp.ahead - 1)) : seen;
    return shield.guard && faces(seen, att.x, att.z);
  }

  /** A melee hit that reached its target: shields, damage, crits, smash, knockback (C-Player, C-Living). */
  private melee(a: number, v: number, it: Intents, dist: number, w: WeaponStats, inp: DuelInput): void {
    const att = this.players[a]!, tgt = this.players[v]!;
    const ch = it.charge;
    const strong = ch > COMBAT.strongCharge;
    let raw = (w.damage + (this.goal?.sharp(a) ?? 0)) * (COMBAT.chargeBase + ch * ch * COMBAT.chargeScale);
    const noCrit = w.kind === 'spear', charged = raw;
    const sprint = it.sprintHit && !noCrit;
    const crit = !noCrit && this.rules.crits && strong && it.fall > 0 && it.air && !sprint;
    if (crit) raw *= COMBAT.critMul;
    const critAdd = raw - charged;
    let smash = false;
    if (w.kind === 'mace' && it.smash) {
      smash = true;
      raw += smashBonus(it.fall) * (crit ? COMBAT.critMul : 1);
    }
    if (w.kind === 'mace') raw = Math.min(raw, MACE.maxHit);
    const smashAdd = raw - charged - critAdd;
    if (w.kind === 'spear') {
      if (att.sprintServer && strong) raw *= SPEAR.sprintBonus;
      if (dist < SPEAR.closeRange) raw *= SPEAR.closeMul;
    }
    const spearAdd = raw - charged - critAdd - smashAdd, was = [tgt.vx, tgt.vy, tgt.vz] as const;
    const hx = tgt.x, hy = tgt.y + height(tgt) * 0.6, hz = tgt.z;

    // A raised shield facing the attacker takes the whole hit; an axe disables it (section 6: 3 s).
    if (this.guards(a, v, inp) && tgt.protectedTicks <= 0) {
      const disabled = w.kind === 'axe';
      if (disabled) disableShield(tgt);
      this.touch(v);
      this.stats[v]!.blocked++;
      if (disabled) this.stats[a]!.broken++;
      this.events.push({ t: 'block', a, v, disabled, x: hx, y: hy, z: hz });
      if (smash) this.stagger(a);
      return;
    }
    if (this.pushes) return this.shove(a, v, it, w);
    const { dealt, full } = this.hurt(v, raw, a, true);
    if (dealt <= 0) {
      if (smash) this.stagger(a);
      return;
    }
    const push = this.rules.knockback * this.mods.knockback;
    if (full) knockback(tgt, COMBAT.baseKnockback * push, att.x - tgt.x, att.z - tgt.z);
    if (sprint) {
      const r = (att.yaw * Math.PI) / 180;
      knockback(tgt, COMBAT.sprintKnockback * push, Math.sin(r), -Math.cos(r));
      att.sprintServer = false;
    }
    if (smash) {
      // A landed smash forgives the fall and stops the drop (W-Mace).
      att.fallDistance = 0;
      att.vy = 0;
    }
    // Sweep (C-Player): sword, charged, not a crit or sprint hit, on the ground and nearly standing still.
    const sweep = w.sweep && strong && !crit && !sprint && att.onGround && att.moved * 0.6 < 0.1;
    const s = this.stats[a]!;
    this.book(a, v, dealt);
    if (crit) s.crits++;
    if (sprint) s.sprintHits++;
    if (smash) s.smashes++;
    const parts = this.parts(tgt, was, w.damage, dist, { charge: ch, charged, crit: critAdd, smash: smashAdd, spear: spearAdd });
    this.events.push({ t: 'hit', a, v, dmg: dealt, crit, sprint, sweep, smash, ranged: false, weapon: w.name, x: hx, y: hy, z: hz, ...parts });
    if (tgt.health <= 0) this.kill(v, 'hit', w.name);
    if (this.players.length > 2) {
      if (sweep) this.sweepOthers(a, v);
      if (smash) this.shock(a, v);
    }
  }

  /** Sumo: a hit that only pushes. The same half second passes between two of them as between any two hits. */
  private shove(a: number, v: number, it: Intents, w: WeaponStats): void {
    const att = this.players[a]!, t = this.players[v]!, late = Math.min(SUMO.most, 1 + (Math.max(0, -this.phaseTicks - SUMO.calm) / 20) * SUMO.grow), push = this.rules.knockback * this.mods.knockback * (0.35 + 0.65 * it.charge) * late;
    if (t.protectedTicks > 0 || t.invulnerableTime > COMBAT.immunityTicks || this.mods.who[v]!.god) return;
    this.touch(v);
    Object.assign(t, { invulnerableTime: COMBAT.invulnerableTicks, hurtTime: COMBAT.hurtTicks, lastAttacker: a, lastAttackerTick: this.tick });
    knockback(t, SUMO.base * push, att.x - t.x, att.z - t.z);
    if (it.sprintHit) {
      const r = (att.yaw * Math.PI) / 180;
      knockback(t, SUMO.sprint * push, Math.sin(r), -Math.cos(r));
      att.sprintServer = false;
      this.stats[a]!.sprintHits++;
    }
    this.book(a, v, 0);
    this.events.push({ t: 'hit', a, v, dmg: 0, crit: false, sprint: it.sprintHit, sweep: false, smash: false, ranged: false, weapon: w.name, x: t.x, y: t.y + height(t) * 0.6, z: t.z });
  }

  /** The sword's sweep on the others close to who was hit (Player.attack): 1 damage and a push. */
  private sweepOthers(a: number, v: number): void {
    const att = this.players[a]!, t = this.players[v]!, r = (att.yaw * Math.PI) / 180, R = COMBAT.sweepRadius + BODY.width;
    this.players.forEach((o, i) => {
      if (i === v || !o.alive || !this.harms(a, i) || Math.abs(o.x - t.x) > R || Math.abs(o.z - t.z) > R || Math.abs(o.y - t.y) > BODY.height + 0.25) return;
      if (Math.hypot(o.x - att.x, o.y - att.y, o.z - att.z) >= 3) return;
      if (this.shieldUp(i) && faces(o, att.x, att.z)) return;
      const { dealt, full } = this.hurt(i, COMBAT.sweepDamage, a, true);
      if (dealt <= 0) return;
      if (full) knockback(o, COMBAT.baseKnockback * this.rules.knockback * this.mods.knockback, Math.sin(r), -Math.cos(r));
      this.book(a, i, dealt);
      this.events.push({ t: 'hit', a, v: i, dmg: dealt, crit: false, sprint: false, sweep: false, smash: false, ranged: false, weapon: weaponOf(att).name, x: o.x, y: o.y + height(o) * 0.6, z: o.z });
      if (o.health <= 0) this.kill(i, 'hit', weaponOf(att).name);
    });
  }

  /** A mace smash throws the others round who was hit away and up (MaceItem). */
  private shock(a: number, v: number): void {
    const t = this.players[v]!;
    this.players.forEach((o, i) => {
      if (i === v || !o.alive || !this.harms(a, i)) return;
      const dx = o.x - t.x, dy = o.y - t.y, dz = o.z - t.z, d = Math.hypot(dx, dy, dz);
      if (d > MACE.shockRadius) return;
      const l = Math.hypot(dx, dz) || 1, k = (MACE.shockRadius + 1 - d) * MACE.shockPush * (1 - armorOf(o.armor).kb) * this.rules.knockback * this.mods.knockback;
      o.vx += (dx / l) * k;
      o.vz += (dz / l) * k;
      o.vy += MACE.shockUp;
      this.touch(i);
    });
  }

  /** The steps of a hit for the owner's breakdown; nothing at all while it is off. */
  private parts(tgt: PlayerState, was: readonly [number, number, number], base: number, dist: number, o: Partial<HitParts> = {}): { parts?: HitParts } {
    if (!this.mods.lab) return {};
    const r = (v: number) => Math.round(v * 1000) / 1000;
    const p: HitParts = {
      base, charge: 1, charged: base, crit: 0, smash: 0, spear: 0, ...o, rules: this.rules.damage, tools: this.mods.damage, ...this.cut,
      push: [tgt.vx - was[0], tgt.vy - was[1], tgt.vz - was[2]], dist,
    };
    for (const k in p) if (typeof p[k as keyof HitParts] === 'number') (p as unknown as Record<string, number>)[k] = r(p[k as keyof HitParts] as number);
    p.push = [r(p.push[0]), r(p.push[1]), r(p.push[2])];
    return { parts: p };
  }

  /** A missed mace smash leaves the attacker off balance (section 6). */
  private stagger(a: number): void {
    const p = this.players[a]!;
    p.stagger = MACE.missStaggerTicks;
    this.events.push({ t: 'use', p: a, what: 'stagger', x: p.x, y: p.y, z: p.z });
  }

  private bodyBlocks(x: number, y: number, z: number): boolean {
    for (const p of this.players) {
      if (!p.alive) continue;
      const b = boxAt(p.x, p.y, p.z, height(p));
      if (b.x1 > x && b.x0 < x + 1 && b.y1 > y && b.y0 < y + 1 && b.z1 > z && b.z0 < z + 1) return true;
    }
    return false;
  }

  private changed(list: number[]): void {
    if (!list.length) return;
    this.events.push({ t: 'blocks', list: list.map((i) => [...this.world.coords(i), this.world.data[i]!, this.world.water[i]!]) });
  }

  /** Blocks, water, wind charges, arrows, potions, apples and crystals (section 8). */
  private useItems(i: number, it: Intents): void {
    const p = this.players[i]!;
    const w = this.world;
    const eye = { x: p.x, y: p.y + eyeHeight(p), z: p.z };
    if (it.broke && w.get(it.broke.x, it.broke.y, it.broke.z) === Block.Bed) {
      const beds = this.goal instanceof Beds ? this.goal : null;
      beds?.broken(beds.bedAt(it.broke.x, it.broke.y, it.broke.z), i);
    } else if (it.broke && this.loose(it.broke.x, it.broke.y, it.broke.z)) {
      const b = w.get(it.broke.x, it.broke.y, it.broke.z);
      w.set(it.broke.x, it.broke.y, it.broke.z, Block.Air);
      w.placed[w.idx(it.broke.x, it.broke.y, it.broke.z)] = 0;
      this.changed([w.idx(it.broke.x, it.broke.y, it.broke.z)]);
      this.events.push({ t: 'use', p: i, what: 'break', x: it.broke.x + 0.5, y: it.broke.y + 0.5, z: it.broke.z + 0.5, b });
    }
    if (it.place) {
      const c = this.target(it.place);
      // Not where the ground has gone: a block out there would float.
      if (c && this.rules.build !== 'none' && (this.webInHand(p, it.bridged) || !this.bodyBlocks(c.x, c.y, c.z)) && Math.hypot(c.x + 0.5 - w.sx / 2, c.z + 0.5 - w.sz / 2) < this.sunk && (this.goal?.mayBuild(c.x, c.y, c.z) ?? true)) {
        const hand = blocksIn(p, it.bridged);
        if (hand) {
          const b = hand.id === 'cobweb' ? Block.Web : hand.id === 'wool' ? TEAM_WOOL[this.sides[i]! % TEAM_WOOL.length]! : hand.id === 'tough' ? Block.StoneBricks : Block.Planks;
          if (!this.mods.who[i]!.endless) hand.n--;
          if (hand.n === 0) hand.id = null;
          w.set(c.x, c.y, c.z, b);
          w.water[w.idx(c.x, c.y, c.z)] = 0;
          w.placed[w.idx(c.x, c.y, c.z)] = 1;
          this.changed([w.idx(c.x, c.y, c.z)]);
          this.events.push({ t: 'use', p: i, what: 'place', x: c.x + 0.5, y: c.y + 0.5, z: c.z + 0.5, b });
        }
      }
    }
    if (it.bucket) {
      const hold = p.inv[p.slot]!.id === 'water_bucket' || p.inv[p.slot]!.id === 'bucket' ? p.inv[p.slot]! : p.off;
      const h = it.bucket;
      if (hold.id === 'water_bucket') {
        const c = this.target(h);
        if (c) {
          w.set(c.x, c.y, c.z, Block.Water);
          w.water[w.idx(c.x, c.y, c.z)] = 8;
          w.placed[w.idx(c.x, c.y, c.z)] = 1;
          hold.id = 'bucket';
          this.changed([w.idx(c.x, c.y, c.z)]);
          this.events.push({ t: 'use', p: i, what: 'bucket', x: c.x + 0.5, y: c.y + 0.5, z: c.z + 0.5 });
        }
      } else if (hold.id === 'bucket' && w.get(h.x, h.y, h.z) === Block.Water && w.isPlaced(h.x, h.y, h.z) && w.waterAt(h.x, h.y, h.z) === 8) {
        w.set(h.x, h.y, h.z, Block.Air);
        w.water[w.idx(h.x, h.y, h.z)] = 0;
        w.placed[w.idx(h.x, h.y, h.z)] = 0;
        hold.id = 'water_bucket';
        this.changed([w.idx(h.x, h.y, h.z)]);
        this.events.push({ t: 'use', p: i, what: 'bucket', x: h.x + 0.5, y: h.y + 0.5, z: h.z + 0.5 });
      }
    }
    if (it.pearl) {
      const [dx, dy, dz] = lookVector(p.yaw, p.pitch);
      this.projectiles.push({ id: this.nextId++, kind: 'pearl', owner: i, x: eye.x, y: eye.y - 0.1, z: eye.z, vx: dx * PEARL.speed, vy: dy * PEARL.speed, vz: dz * PEARL.speed, age: 0, stuck: false, dmg: 0 });
      this.events.push({ t: 'use', p: i, what: 'pearl', x: eye.x, y: eye.y, z: eye.z });
    }
    if (it.tnt) {
      const c = this.target(it.tnt), hand = [p.inv[p.slot]!, p.off].find((s) => s.id === 'tnt' && s.n > 0);
      if (c && hand && (this.goal?.mayBuild(c.x, c.y, c.z) ?? true)) {
        if (!this.mods.who[i]!.endless && --hand.n === 0) hand.id = null;
        this.projectiles.push({ id: this.nextId++, kind: 'tnt', owner: i, x: c.x + 0.5, y: c.y, z: c.z + 0.5, vx: 0, vy: 0.15, vz: 0, age: 0, stuck: false, dmg: 0 });
        this.events.push({ t: 'use', p: i, what: 'tnt', x: c.x + 0.5, y: c.y + 0.5, z: c.z + 0.5 });
      }
    }
    if (it.throws) {
      const [dx, dy, dz] = lookVector(p.yaw, p.pitch), s = TRIDENT.speed;
      this.projectiles.push({ id: this.nextId++, kind: 'trident', owner: i, x: eye.x, y: eye.y - 0.1, z: eye.z, vx: dx * s + p.vx, vy: dy * s + (p.onGround ? 0 : p.vy), vz: dz * s + p.vz, age: 0, stuck: false, dmg: TRIDENT.damage });
      p.swingTick = this.tick; // the arm goes through with the throw, on everybody's screen
      this.events.push({ t: 'use', p: i, what: 'trident', x: eye.x, y: eye.y, z: eye.z });
    }
    if (it.dash) {
      this.ram[i] = RIPTIDE.ramTicks;
      this.events.push({ t: 'use', p: i, what: 'dash', x: p.x, y: p.y + 0.9, z: p.z });
    }
    if (it.fireball) {
      const [dx, dy, dz] = lookVector(p.yaw, p.pitch), s = FIREBALL.speed;
      this.projectiles.push({ id: this.nextId++, kind: 'fireball', owner: i, x: eye.x, y: eye.y - 0.1, z: eye.z, vx: dx * s, vy: dy * s, vz: dz * s, age: 0, stuck: false, dmg: FIREBALL.directDamage });
      this.events.push({ t: 'use', p: i, what: 'fireball', x: eye.x, y: eye.y, z: eye.z });
    }
    if (it.wind) {
      const [dx, dy, dz] = lookVector(p.yaw, p.pitch);
      this.projectiles.push({ id: this.nextId++, kind: 'wind', owner: i, x: eye.x, y: eye.y - 0.1, z: eye.z, vx: dx * WIND.speed, vy: dy * WIND.speed, vz: dz * WIND.speed, age: 0, stuck: false, dmg: WIND.directDamage });
      this.events.push({ t: 'use', p: i, what: 'wind', x: eye.x, y: eye.y, z: eye.z });
    }
    if (it.shot > 0) {
      const [dx, dy, dz] = lookVector(p.yaw, p.pitch);
      const g = () => (this.random() + this.random() + this.random() - 1.5) * 1.2; // about a unit Gaussian
      const sp = BOW.speed * it.shot;
      let vx = dx + g() * BOW.spread, vy = dy + g() * BOW.spread, vz = dz + g() * BOW.spread;
      const l = Math.hypot(vx, vy, vz);
      vx = (vx / l) * sp + p.vx;
      vy = (vy / l) * sp + (p.onGround ? 0 : p.vy);
      vz = (vz / l) * sp + p.vz;
      this.projectiles.push({ id: this.nextId++, kind: 'arrow', owner: i, x: eye.x, y: eye.y - 0.1, z: eye.z, vx, vy, vz, age: 0, stuck: false, dmg: arrowDamage(it.shot) });
      this.events.push({ t: 'use', p: i, what: 'shoot', x: eye.x, y: eye.y, z: eye.z });
    }
    if (it.potion) {
      // Thrown at your own feet: everyone within 4 blocks heals, full at the centre (W-Splash).
      for (let k = 0; k < this.players.length; k++) {
        const o = this.players[k]!;
        const d = Math.hypot(o.x - p.x, o.y - p.y, o.z - p.z);
        if (d < POTION.radius) this.heal(k, Math.round(POTION.heal * (1 - d / POTION.radius) * 100) / 100, 'potion');
      }
      this.events.push({ t: 'use', p: i, what: 'potion', x: p.x, y: p.y + 0.2, z: p.z });
    }
    if (it.ate) {
      const drink = it.ate === 'speed_potion' || it.ate === 'strength_potion', a = it.ate === 'god_apple' ? GOD_APPLE : APPLE;
      if (it.ate === 'speed_potion') p.speedTicks = DRINK.speedTicks;
      else if (it.ate === 'strength_potion') p.powerTicks = DRINK.strengthTicks;
      else {
        p.regenTicks = Math.max(p.regenTicks, a.regenTicks);
        p.absorption = Math.max(p.absorption, a.absorption);
      }
      this.events.push({ t: 'use', p: i, what: drink ? 'drink' : 'eat', x: p.x, y: p.y + 1.5, z: p.z });
    }
    if (it.snowball) {
      const [dx, dy, dz] = lookVector(p.yaw, p.pitch), s = SNOWBALL.speed;
      this.projectiles.push({ id: this.nextId++, kind: 'snowball', owner: i, x: eye.x, y: eye.y - 0.1, z: eye.z, vx: dx * s, vy: dy * s, vz: dz * s, age: 0, stuck: false, dmg: 0 });
      this.events.push({ t: 'use', p: i, what: 'snowball', x: eye.x, y: eye.y, z: eye.z });
    }
    if (it.crystal) {
      const c = it.crystal;
      const free = !this.bodyBlocks(c.x, c.y + 1, c.z) && !this.bodyBlocks(c.x, c.y + 2, c.z) && !this.crystals.some((k) => Math.floor(k.x) === c.x && Math.floor(k.z) === c.z && Math.floor(k.y) === c.y + 1);
      if (free) {
        // At most CRYSTAL.maxStanding each: a new one takes the place of your oldest (it goes without a blast).
        const mine = this.crystals.filter((k) => k.owner === i && !k.cart);
        if (mine.length >= CRYSTAL.maxStanding) {
          const oldest = mine.reduce((a, b) => (a.id < b.id ? a : b));
          this.crystals = this.crystals.filter((k) => k !== oldest);
        }
        this.crystals.push({ id: this.nextId++, owner: i, x: c.x + 0.5, y: c.y + 1, z: c.z + 0.5, age: 0 });
        this.events.push({ t: 'use', p: i, what: 'crystal', x: c.x + 0.5, y: c.y + 1, z: c.z + 0.5 });
      } else {
        // Nothing placed (a player or a crystal is in the way): the crystal is given back.
        p.crystalCd = 0;
        this.giveBack(p, 'crystal');
      }
    }
    if (it.cart) {
      const c = it.cart;
      if (this.bodyBlocks(c.x, c.y + 1, c.z) || this.crystals.some((k) => Math.floor(k.x) === c.x && Math.floor(k.z) === c.z && Math.floor(k.y) === c.y + 1)) this.giveBack(p, 'cart');
      else {
        const mine = this.crystals.filter((k) => k.owner === i && k.cart);
        if (mine.length >= CART.maxStanding) {
          const oldest = mine.reduce((a, b) => (a.id < b.id ? a : b));
          this.crystals = this.crystals.filter((k) => k !== oldest);
        }
        this.crystals.push({ id: this.nextId++, owner: i, x: c.x + 0.5, y: c.y + 1, z: c.z + 0.5, age: 0, cart: true });
        this.events.push({ t: 'use', p: i, what: 'cart', x: c.x + 0.5, y: c.y + 1, z: c.z + 0.5 });
      }
    }
  }

  /** Nothing came of it: back into the hand it was in. */
  private giveBack(p: PlayerState, id: 'crystal' | 'cart'): void {
    const at = [p.inv[p.slot]!, p.off, ...p.inv].find((s) => s.id === id) ?? [p.inv[p.slot]!, p.off].find((s) => !s.id || s.n <= 0);
    if (at) Object.assign(at, { id, n: (at.id === id ? at.n : 0) + 1 });
  }

  /** The cell a block or water goes into: the aimed cell if it can be replaced, else the one in front of the face. */
  private target(h: BlockHit): { x: number; y: number; z: number } | null {
    const w = this.world;
    let x = h.x, y = h.y, z = h.z;
    if (!isReplaceable(w.get(x, y, z)) || (w.get(x, y, z) === Block.Water && !w.isPlaced(x, y, z))) {
      x += h.nx;
      y += h.ny;
      z += h.nz;
    }
    if (!w.inside(x, y, z) || !isReplaceable(w.get(x, y, z))) return null;
    if (w.get(x, y, z) === Block.Water && !w.isPlaced(x, y, z)) return null;
    return { x, y, z };
  }

  private flyProjectiles(): void {
    const keep: Projectile[] = [];
    for (const pr of this.projectiles) {
      pr.age++;
      if (pr.kind === 'trident' && this.homeward(pr)) {
        if (pr.age >= 0) keep.push(pr);
        continue;
      }
      if (pr.stuck) {
        // Anyone can pick a player's arrow up from the ground (W-Arrow).
        let taken = false;
        for (let k = 0; k < this.players.length && !taken; k++) {
          const o = this.players[k]!;
          if (!o.alive) continue;
          if (Math.abs(o.x - pr.x) < BOW.pickupRadius && Math.abs(o.z - pr.z) < BOW.pickupRadius && pr.y > o.y - 0.5 && pr.y < o.y + 2.3) {
            o.arrows++;
            taken = true;
          }
        }
        if (!taken && pr.age < 1200) keep.push(pr);
        continue;
      }
      if (pr.kind === 'tnt') {
        if (this.tnt(pr)) keep.push(pr);
        continue;
      }
      if (pr.kind === 'wind' && pr.age > WIND.lifeTicks) continue;
      if (pr.kind === 'fireball' && pr.age > FIREBALL.lifeTicks) continue;
      if (pr.kind === 'pearl' && (pr.age > PEARL.life || !this.players[pr.owner]!.alive)) continue;
      const len = Math.hypot(pr.vx, pr.vy, pr.vz);
      if (len < 1e-6) continue;
      const dx = pr.vx / len, dy = pr.vy / len, dz = pr.vz / len;
      // The first thing on this tick's path: a block or a player (boxes inflated by 0.3, as Minecraft does).
      let tHit = rayBlock(this.world, pr.x, pr.y, pr.z, dx, dy, dz, len);
      let who = -1;
      for (let k = 0; k < this.players.length; k++) {
        const o = this.players[k]!;
        if (!o.alive || !this.harms(pr.owner, k) || pr.kind === 'pearl') continue; // arrows fly past team mates, pearls past everybody
        const t = rayBox(pr.x, pr.y, pr.z, dx, dy, dz, inflate(boxAt(o.x, o.y, o.z, height(o)), pr.kind === 'arrow' || pr.kind === 'trident' ? BOW.arrowHitInflate : WIND.hitInflate));
        if (t >= 0 && t <= len && t < tHit) {
          tHit = t;
          who = k;
        }
      }
      // An arrow (or a trident, or a fireball) that reaches a crystal or a cart first sets it off, and is used up.
      let crystal: Crystal | null = null;
      if (pr.kind === 'arrow' || pr.kind === 'trident' || pr.kind === 'fireball') {
        for (const c of this.crystals) {
          const t = rayBox(pr.x, pr.y, pr.z, dx, dy, dz, crystalBox(c));
          if (t >= 0 && t <= len && t < tHit) {
            tHit = t;
            crystal = c;
          }
        }
      }
      if (crystal) {
        this.pop(crystal, pr.owner);
        if (pr.kind === 'trident') keep.push(Object.assign(pr, { dmg: 0, vx: 0, vy: 0, vz: 0, age: 0 }));
        continue;
      }
      if (who >= 0) {
        const hx = pr.x + dx * tHit, hy = pr.y + dy * tHit, hz = pr.z + dz * tHit;
        this.projectileHit(pr, who, hx, hy, hz);
        if (pr.kind === 'wind') this.windBurst(pr.owner, hx - dx * 0.3, hy - dy * 0.3, hz - dz * 0.3);
        if (pr.kind === 'fireball') this.fireBurst(pr.owner, hx - dx * 0.3, hy - dy * 0.3, hz - dz * 0.3);
        if (pr.kind === 'trident') keep.push(Object.assign(pr, { x: hx, y: hy, z: hz, dmg: 0, age: 0 }));
        continue;
      }
      if (tHit <= len) {
        const back = 0.05;
        pr.x += dx * (tHit - back);
        pr.y += dy * (tHit - back);
        pr.z += dz * (tHit - back);
        if (pr.kind === 'wind') {
          this.windBurst(pr.owner, pr.x, pr.y, pr.z);
          continue;
        }
        if (pr.kind === 'fireball') {
          this.fireBurst(pr.owner, pr.x, pr.y, pr.z);
          continue;
        }
        if (pr.kind === 'pearl') {
          this.land(pr, dx, dy, dz);
          continue;
        }
        if (pr.kind === 'snowball') {
          this.events.push({ t: 'use', p: pr.owner, what: 'splat', x: pr.x, y: pr.y, z: pr.z });
          continue;
        }
        pr.stuck = true;
        pr.age = 0;
        keep.push(pr);
        continue;
      }
      pr.x += pr.vx;
      pr.y += pr.vy;
      pr.z += pr.vz;
      if (pr.kind === 'arrow') {
        pr.vx *= BOW.arrowDrag;
        pr.vy = pr.vy * BOW.arrowDrag - BOW.arrowGravity;
        pr.vz *= BOW.arrowDrag;
      } else if (pr.kind === 'trident') {
        pr.vx *= TRIDENT.drag;
        pr.vy = pr.vy * TRIDENT.drag - TRIDENT.gravity;
        pr.vz *= TRIDENT.drag;
      } else if (pr.kind === 'pearl' || pr.kind === 'snowball') {
        pr.vx *= PEARL.drag;
        pr.vy = pr.vy * PEARL.drag - PEARL.gravity;
        pr.vz *= PEARL.drag;
      }
      if (pr.y < this.map.voidY - 20) continue;
      keep.push(pr);
    }
    this.projectiles = keep;
  }

  /**
   * A thrown trident on its way home: it stays where it hit for a moment, then flies back to its owner through anything
   * (Loyalty). True while that is going on; `age` below 0 says it is back in the hand.
   */
  private homeward(pr: Projectile): boolean {
    if (pr.stuck && pr.age >= TRIDENT.stayTicks) Object.assign(pr, { stuck: false, dmg: 0 });
    if (pr.stuck) return true;
    if (pr.dmg > 0 && pr.age <= TRIDENT.airTicks && pr.y > this.map.voidY) return false;
    pr.dmg = 0;
    const p = this.players[pr.owner]!, dx = p.x - pr.x, dy = p.y + 1 - pr.y, dz = p.z - pr.z, d = Math.hypot(dx, dy, dz) || 1;
    if (d < TRIDENT.catchRadius || !p.alive) {
      pr.age = -1;
      if (!p.alive) return true;
      this.hand(pr.owner, (q) => {
        if ([...q.inv, q.off].some((s) => s.id === 'trident' && s.n > 0)) return;
        const at = [q.inv[this.kitDef(q.kit).hotbar.findIndex((s) => s?.[0] === 'trident')], q.inv[q.slot], ...q.inv, q.off].find((s) => s && (!s.id || s.n <= 0));
        if (at) Object.assign(at, { id: 'trident', n: 1 });
      });
      this.events.push({ t: 'use', p: pr.owner, what: 'caught', x: p.x, y: p.y + 1, z: p.z });
      return true;
    }
    const s = Math.min(d, TRIDENT.backSpeed);
    Object.assign(pr, { vx: (dx / d) * s, vy: (dy / d) * s, vz: (dz / d) * s });
    pr.x += pr.vx;
    pr.y += pr.vy;
    pr.z += pr.vz;
    return true;
  }

  /** A fireball bursts: a strong push, a little damage (its thrower takes less), and placed blocks near it go. */
  private fireBurst(owner: number, x: number, y: number, z: number): void {
    this.events.push({ t: 'burst', kind: 'fireball', x, y, z });
    this.blast(x, y, z, owner, FIREBALL.power, FIREBALL.maxDamage, FIREBALL.push, 'Fireball', FIREBALL.own);
    for (const p of this.players) if (p.alive && Math.hypot(p.x - x, p.y - y, p.z - z) < FIREBALL.power * 2) Object.assign(p, { fallDistance: 0, impulseY: y });
    this.clear(x, y, z, FIREBALL.soft, 0);
  }
  /** Can this block be broken here? What players set down; with "Break everything" the arena too. */
  loose(x: number, y: number, z: number): boolean {
    const w = this.world, b = w.get(x, y, z);
    return this.rules.build !== 'none' && isAimable(b) && (w.isPlaced(x, y, z) || (this.rules.build === 'all' && b !== Block.Bed));
  }
  private webInHand(p: PlayerState, any: boolean): boolean {
    return blocksIn(p, any)?.id === 'cobweb';
  }
  /** Placed blocks inside `soft` of a blast go, tough ones only inside `hard`. */
  private clear(x: number, y: number, z: number, soft: number, hard: number): void {
    const R = Math.ceil(soft), w = this.world, gone: [number, number, number, number][] = [];
    for (let cx = Math.floor(x) - R; cx <= x + R; cx++) for (let cy = Math.floor(y) - R; cy <= y + R; cy++) for (let cz = Math.floor(z) - R; cz <= z + R; cz++) {
      if (!this.loose(cx, cy, cz)) continue;
      if (Math.hypot(cx + 0.5 - x, cy + 0.5 - y, cz + 0.5 - z) < (w.get(cx, cy, cz) === Block.StoneBricks ? hard : soft)) gone.push([cx, cy, cz, Block.Air]);
    }
    if (gone.length) this.setBlocks(gone);
  }

  /** A pearl has landed: its thrower stands there, at the last place on its way with room for a body, and it hurts a little. */
  private land(pr: Projectile, dx: number, dy: number, dz: number): void {
    const p = this.players[pr.owner]!;
    for (let back = 0; back < 3; back += 0.25) for (const up of [0, -0.9, -1.8, 0.5]) {
      const x = pr.x - dx * back, y = pr.y - dy * back + up, z = pr.z - dz * back;
      if (!noCollision(this.world, boxAt(x, y, z, BODY.height))) continue;
      Object.assign(p, { x, y, z, vx: 0, vy: 0, vz: 0, fallDistance: 0, impulseY: NaN, onGround: false });
      this.touch(pr.owner);
      this.events.push({ t: 'use', p: pr.owner, what: 'landed', x, y, z });
      const { dealt } = this.hurt(pr.owner, PEARL.damage, -1, false);
      if (dealt <= 0) return;
      this.book(-1, pr.owner, dealt);
      this.events.push({ t: 'env', p: pr.owner, dmg: dealt, cause: 'fall' });
      if (p.health <= 0) this.kill(pr.owner, 'fall', 'Fall');
      return;
    }
  }

  /** TNT on the ground: it falls, burns down and goes off. Returns false once it is gone. */
  private tnt(pr: Projectile): boolean {
    pr.vy -= 0.04;
    const m = { x: pr.x, y: pr.y, z: pr.z, sneaking: false, onGround: false }, [, my] = moveWithCollision(this.world, m as PlayerState, pr.vx, pr.vy, pr.vz);
    Object.assign(pr, { x: m.x, y: m.y, z: m.z, vx: pr.vx * 0.9, vz: pr.vz * 0.9, vy: my !== pr.vy ? 0 : pr.vy * 0.98 });
    if (pr.y < this.map.voidY) return false;
    if (pr.age < TNT.fuse) return true;
    const y = pr.y + 0.5;
    this.events.push({ t: 'burst', kind: 'tnt', x: pr.x, y, z: pr.z });
    this.blast(pr.x, y, pr.z, pr.owner, TNT.power, TNT.maxDamage, TNT.push, 'TNT');
    this.clear(pr.x, y, pr.z, TNT.soft, TNT.hard);
    return false;
  }

  private apart(i: number, p: PlayerState): number {
    const o = this.players[i];
    return o ? Math.hypot(o.x - p.x, o.y - p.y, o.z - p.z) : 0;
  }

  private projectileHit(pr: Projectile, v: number, x: number, y: number, z: number): void {
    const tgt = this.players[v]!;
    const weapon = pr.kind === 'arrow' ? 'Bow' : pr.kind === 'trident' ? 'Trident' : pr.kind === 'fireball' ? 'Fireball' : pr.kind === 'snowball' ? 'Snowball' : 'Wind Charge';
    if (this.shieldUp(v) && faces(tgt, x - pr.vx, z - pr.vz)) {
      this.touch(v);
      this.stats[v]!.blocked++;
      this.events.push({ t: 'block', a: pr.owner, v, disabled: false, x, y, z });
      return;
    }
    const was = [tgt.vx, tgt.vy, tgt.vz] as const;
    if (pr.kind === 'snowball') {
      // No damage: a push, and it splashes.
      this.events.push({ t: 'use', p: pr.owner, what: 'splat', x, y, z });
      if (tgt.protectedTicks > 0 || tgt.invulnerableTime > COMBAT.immunityTicks || this.mods.who[v]!.god) return;
      this.touch(v);
      Object.assign(tgt, { invulnerableTime: COMBAT.invulnerableTicks, lastHurt: 0, hurtTime: COMBAT.hurtTicks, lastAttacker: pr.owner, lastAttackerTick: this.tick });
      knockback(tgt, SNOWBALL.push * this.rules.knockback * this.mods.knockback, -pr.vx, -pr.vz);
      this.events.push({ t: 'hit', a: pr.owner, v, dmg: 0, crit: false, sprint: false, sweep: false, smash: false, ranged: true, weapon, x, y: tgt.y + height(tgt) * 0.6, z });
      return;
    }
    const { dealt, full } = this.hurt(v, pr.dmg, pr.owner, true);
    if (dealt <= 0) return;
    if (full && pr.kind === 'arrow') knockback(tgt, BOW.arrowKnockback * this.rules.knockback * this.mods.knockback, -pr.vx, -pr.vz);
    if (full && pr.kind === 'trident') knockback(tgt, TRIDENT.knockback * this.rules.knockback * this.mods.knockback, -pr.vx, -pr.vz);
    this.book(pr.owner, v, dealt);
    if (pr.kind === 'arrow' && pr.owner >= 0 && pr.owner !== v) this.stats[pr.owner]!.arrows++;
    this.events.push({ t: 'hit', a: pr.owner, v, dmg: dealt, crit: false, sprint: false, sweep: false, smash: false, ranged: true, weapon, x, y: tgt.y + height(tgt) * 0.6, z, ...this.parts(tgt, was, pr.dmg, this.apart(pr.owner, tgt)) });
    if (tgt.health <= 0) this.kill(v, 'hit', weapon);
  }

  /** The wind charge's burst: a push from 2.4 blocks away, no damage; falls then count only below it (W-Wind). */
  private windBurst(owner: number, x: number, y: number, z: number): void {
    this.events.push({ t: 'burst', kind: 'wind', x, y, z });
    for (let k = 0; k < this.players.length; k++) {
      const p = this.players[k]!;
      if (!p.alive) continue;
      const b = blastAt(this.world, x, y, z, WIND.power, WIND.knockbackMul, false, p);
      if (!b || b.impact <= 0) continue;
      this.touch(k);
      p.vx += b.push[0];
      p.vy += b.push[1];
      p.vz += b.push[2];
      p.fallDistance = 0;
      p.impulseY = y;
      if (owner >= 0 && this.harms(owner, k)) {
        p.lastAttacker = owner;
        p.lastAttackerTick = this.tick;
      }
    }
  }

  private tickCrystals(): void {
    for (const c of this.crystals) c.age = Math.min(65535, c.age + 1);
  }

  /** A swing now would reach a standing crystal (the same reach the melee step pops it with). */
  swingReachesCrystal(p: PlayerState): boolean {
    return this.crystalAimed(p, this.armed(mainItem(p)).reach + COMBAT.reachTolerance) !== null;
  }

  /** The nearest standing crystal the player's look reaches within `reach`, with no block in front of it. */
  crystalAimed(p: Pick<PlayerState, 'x' | 'y' | 'z' | 'yaw' | 'pitch' | 'sneaking'>, reach: number): { c: Crystal; d: number } | null {
    if (!this.crystals.length) return null;
    const [dx, dy, dz] = lookVector(p.yaw, p.pitch);
    const ox = p.x, oy = p.y + eyeHeight(p), oz = p.z;
    let best: { c: Crystal; d: number } | null = null;
    for (const c of this.crystals) {
      const d = rayBox(ox, oy, oz, dx, dy, dz, crystalBox(c));
      if (d < 0 || d > reach || (best && d >= best.d)) continue;
      if (rayBlock(this.world, ox, oy, oz, dx, dy, dz, d) < d) continue;
      best = { c, d };
    }
    return best;
  }

  /**
   * A crystal is hit: it goes off at once. `by` is the player whose swing or arrow hit it; the blast is theirs. Any
   * other crystal inside the blast goes off too, as in Minecraft.
   */
  private pop(c: Crystal, by: number): void {
    const i = this.crystals.indexOf(c);
    if (i < 0) return;
    this.crystals.splice(i, 1);
    this.crystalBlast(c, by);
    for (const k of [...this.crystals]) if (Math.hypot(k.x - c.x, k.y - c.y, k.z - c.z) <= (c.cart ? CART : CRYSTAL).power * 2) this.pop(k, by);
  }

  /** Crystal Lite's blast: Minecraft's explosion at power 2.5, no block damage, at most CRYSTAL.maxDamage after armor. */
  private crystalBlast(c: Crystal, by: number): void {
    this.events.push({ t: 'burst', kind: c.cart ? 'cart' : 'crystal', x: c.x, y: c.y, z: c.z });
    if (c.cart) this.blast(c.x, c.y + 0.3, c.z, by, CART.power, CART.maxDamage, 1, 'TNT Cart');
    else this.blast(c.x, c.y, c.z, by, CRYSTAL.power, CRYSTAL.maxDamage, 1, 'Crystal');
  }
  /** A blast hurts everybody near, whoever set it off too, but nobody of their team; it throws all of them. */
  private blast(x: number, y: number, z: number, by: number, power: number, max: number, push: number, weapon: string, own = 1): void {
    for (let k = 0; k < this.players.length; k++) {
      const p = this.players[k]!;
      if (!p.alive) continue;
      const b = blastAt(this.world, x, y, z, power, push, true, p);
      if (!b || b.impact <= 0) continue;
      this.touch(k);
      if (this.shieldUp(k) && faces(p, x, z)) {
        this.stats[k]!.blocked++;
        this.events.push({ t: 'block', a: by, v: k, disabled: false, x: p.x, y: p.y + 1, z: p.z });
      } else {
        const from = k === by ? -1 : by;
        const { dealt } = this.hurt(k, b.damage * (k === by ? own : 1), from, true, max * (k === by ? own : 1));
        if (dealt > 0) {
          this.book(from, k, dealt);
          if (from >= 0) this.stats[from]!.blasts++;
          if (from >= 0) this.events.push({ t: 'hit', a: from, v: k, dmg: dealt, crit: false, sprint: false, sweep: false, smash: false, ranged: true, weapon, x: p.x, y: p.y + 1.1, z: p.z, ...this.parts(p, [p.vx, p.vy, p.vz], b.damage, Math.hypot(p.x - x, p.y - y, p.z - z)) });
          else this.events.push({ t: 'env', p: k, dmg: dealt, cause: 'blast' });
          if (p.health <= 0) this.kill(k, 'blast', weapon);
        }
      }
      p.vx += b.push[0];
      p.vy += b.push[1];
      p.vz += b.push[2];
    }
  }

  private setPhase(phase: Phase, ticks: number): void {
    this.phase = phase;
    this.phaseTicks = ticks;
    this.events.push({ t: 'phase', phase, round: this.round, score: [...this.score] });
  }

  /** How each side did, 1 for the winner. In BedWars by who stayed in longest, otherwise by the score. */
  places(): number[] {
    const g = this.goal instanceof Beds ? this.goal : null, last = g ? g.fell : [];
    const worth = (s: number) => (s === this.winner ? 1e6 : 0) + (g ? (last.includes(s) ? last.indexOf(s) : 100) : this.score[s]!);
    return this.score.map((_, s) => 1 + this.score.filter((_x, o) => worth(o) > worth(s)).length);
  }

  /** End the match early because a player left (forfeit): the other side wins. With more than two sides, the one ahead. */
  forfeit(loser: number): void {
    if (this.phase === 'matchEnd') return;
    const lost = this.sides[loser]!, rest = this.score.map((s, i) => [s, i] as const).filter(([, i]) => i !== lost).sort((a, b) => b[0] - a[0]);
    this.winner = rest[0]![1];
    this.phase = 'matchEnd';
    this.events.push({ t: 'end', winner: this.winner, score: [...this.score] });
  }

  /** Mirror the server: copy a snapshot in and remember the poses (clients and test bots use this). */
  applySnapshot(s: { tick: number; phase: Phase; phaseTicks: number; round: number; score: number[]; players: PlayerState[]; projectiles?: Projectile[]; crystals?: Crystal[]; ring?: RingView | null; there?: number; goal?: GoalView }): void {
    this.tick = s.tick;
    this.phase = s.phase;
    this.phaseTicks = s.phaseTicks;
    this.round = s.round;
    this.score = [...s.score] as Each<number>;
    if (s.ring && this.ring) Object.assign(this.ring, { r: s.ring.r, wait: s.ring.wait, step: s.ring.step });
    if (s.goal) this.goal?.apply(s.goal);
    if (s.there !== undefined) this.pickups.forEach((k, i) => { k.wait = (s.there! >> i) & 1 ? 0 : Math.max(1, k.wait); });
    for (let i = 0; i < this.players.length; i++) if (s.players[i]) Object.assign(this.players[i]!, s.players[i]);
    if (s.projectiles) this.projectiles = s.projectiles;
    if (s.crystals) this.crystals = s.crystals;
    this.record();
  }

  drain(): DuelEvent[] {
    const e = this.events;
    this.events = [];
    return e;
  }
}

/** The stack of blocks to build with: the one in hand, or with the bridging button any they have. */
export function blocksIn(p: Pick<PlayerState, 'inv' | 'off' | 'slot'>, any = false): Stack | null {
  const ok = (s: Stack | undefined) => !!s && s.n > 0 && !!s.id && ITEMS[s.id].use === 'place';
  return [p.inv[p.slot], p.off, ...(any ? p.inv : [])].find(ok) ?? null;
}

/** Item names for the death recap and the HUD. */
export function itemName(id: keyof typeof ITEMS | null): string {
  return id ? ITEMS[id].name : 'Fist';
}
