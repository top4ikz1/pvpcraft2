/**
 * Where a duel runs.
 * - LocalHost: bot duels, warm-up and offline training run the shared simulation right here, 20 ticks a second.
 * - OnlineHost: the server runs the duel (section 41). This side sends inputs, predicts its own player with the same
 *   control and movement code the server runs (items, shield, bow, eating, timers and movement), and corrects it when
 *   the server's answer comes back. The opponent is shown a little in the past (about 70 ms on a steady connection,
 *   more when it is jittery), smoothly interpolated, and carried on for a moment when an update is late. Swings carry the
 *   tick that was on screen so the server can judge them as the attacker saw them. Placed blocks and water arrive as
 *   events and are applied to this side's copy of the world. A dropped connection retries for 30 s.
 */
import { showOwnKit } from './kit-art.ts';
import type { ArmorCode } from '../../../shared/src/config/armor.ts';
import { Duel, type Crystal, type DuelEvent, type DuelInput, type PlayerState, type Phase, type Projectile } from '../../../shared/src/sim/duel.ts';
import { control, moveSelf, type Intents } from '../../../shared/src/sim/control.ts';
import { IDLE, blocking, clonePlayer, mainItem, offItem } from '../../../shared/src/sim/state.ts';
import { Bot, type BotStyle } from '../../../shared/src/bot/bot.ts';
import { Dummy } from '../../../shared/src/bot/dummy.ts';
import type { NamedBot } from '../../../shared/src/bot/roster.ts';
import type { Boss } from '../../../shared/src/progress/events.ts';
import { MAPS, mapOf } from '../../../shared/src/world/maps.ts';
import { BOT_LEVELS, NET, TICK_MS, anyKit, type ItemId, type KitId, type UseKind } from '../../../shared/src/config/game.ts';
import {
  C2S, S2C, Reader, Writer, jsonMsg, readJson, readSnap, writeInputs,
  type EmoteMsg, type InfoMsg, type MatchResult, type ModsMsg, type SeqInput, type Snapshot, type Welcome,
} from '../../../shared/src/net/protocol.ts';
import { modsOn, type ModCmd } from '../../../shared/src/sim/mods.ts';
import { MODES, balance, isTeam, shapeOf, sidesOf, type ModeId } from '../../../shared/src/config/modes.ts';
import { Flags } from '../../../shared/src/sim/flags.ts';
import { Beds } from '../../../shared/src/sim/beds.ts';
import type { Act } from '../../../shared/src/sim/goal.ts';
import type { WareId } from '../../../shared/src/config/bedwars.ts';
import { NORMAL_RULES, REACTIONS, cleanRules, type DuelRules } from '../../../shared/src/social/social.ts';
import { socketUrl, ApiError } from '../core/api.ts';
import { note } from '../core/errors.ts';

/** A match of more than two (stage 6): which mode, and the side of each player. */
export interface Table { mode: ModeId; sides: number[] }

/** A player in the match. `gear`: weapon look, shield, trail, hit particles, kill effect and pose (cosmetics/gear.ts). */
/** `t`: their tiers (progress/ranks.ts). */
export interface Who { nick: string; username: string; skin: string; gear: string; bot: boolean; connected: boolean; t?: string }

/** What the renderer needs about one player at this moment. */
export interface Pose {
  x: number; y: number; z: number; yaw: number; pitch: number;
  vx: number; vz: number;
  sneaking: boolean; alive: boolean; onGround: boolean; sprinting: boolean;
  hurtTime: number; health: number;
  /** Swing progress 0..1 (0 when not swinging). */
  swing: number;
  /** Items in hand and what is being used (third-person model, opponent hints). */
  main: ItemId | null;
  off: ItemId | null;
  using: UseKind;
  useOff: boolean;
  useTicks: number;
  blocking: boolean;
  /** Ticks left on the shield's axe cooldown (shown to both players, section 26). */
  shieldCd: number;
  absorption: number;
  /** What they wear (config/armor.ts). */
  armor: ArmorCode;
}

/** What moves the bot: its own head, or one of the owner's drills. */
export type BotDrive = 'bot' | 'freeze' | 'copy' | 'block' | 'strafe';

export type HostKind = 'online' | 'bot' | 'warmup' | 'training';

export const BOT_SKINS = ['s3', 's5', 's6', 's8'];

function makeDuel(map: string, kits: readonly KitId[], seed = 1, rules?: DuelRules, table?: Table): Duel {
  return new Duel(mapOf(map), kits, seed, rules, table ? { mode: table.mode, sides: [...table.sides] } : {});
}

/** The same controls and movement the server applies to player `i` in Duel.step, with the duel's rules and tools. */
function predict(d: Duel, i: number, p: PlayerState, inp: DuelInput, locked: boolean): Intents {
  const tw = d.tweak(i);
  const it = control(d.world, p, inp, locked, d.tick, (pp) => d.swingReachesCrystal(pp), tw);
  if (p.alive) moveSelf(d.world, p, inp, locked, tw);
  return it;
}

function itemPose(p: PlayerState): Pick<Pose, 'main' | 'off' | 'using' | 'useOff' | 'useTicks' | 'blocking' | 'shieldCd' | 'absorption' | 'armor'> {
  return { main: mainItem(p), off: offItem(p), using: p.using, useOff: p.useOff, useTicks: p.useTicks, blocking: blocking(p), shieldCd: p.shieldCd, absorption: p.absorption, armor: p.armor };
}

export abstract class Host {
  abstract readonly kind: HostKind;
  me = 0;
  /** The players in seat order: one side after the other. In a duel, two. */
  who: Who[];
  /** Duel state for the display: phase, round, score, health, the world. Online it mirrors the server. */
  duel: Duel;
  ping = 0;
  /** Everybody's own ping, as their computers measured it (online only; 0 until known, and for bots). */
  pings: number[] = [];
  get oppPing(): number {
    return this.pings[this.opp] ?? 0;
  }
  paused = false;
  /** 0..1 between the last two local ticks. */
  alpha = 0;
  protected acc = 0;
  /** Read once per tick: the controls with the crosshair target already worked out. */
  sample: () => DuelInput = () => ({ ...IDLE });
  onEvent: (e: DuelEvent) => void = () => {};
  /** After every local tick, for the first-person item. */
  onTick: (o: { swung: boolean }) => void = () => {};
  onChange: () => void = () => {};
  /** The duel (and so the world) was replaced or rebuilt: draw the world again. */
  onWorld: () => void = () => {};
  /** Blocks went under behind the ring (Last One Standing). */
  onSink: (cells: [number, number, number][]) => void = () => {};
  /** The owner's tools changed (section 42): the badge everybody sees, and the owner's own menu. */
  onMods: () => void = () => {};
  /** Who used a tool in this duel ('' while nobody did). It then counts for nobody's record. */
  modBy = '';
  protected prevMe = { x: 0, y: 0, z: 0 };
  /** Everything the duel says, as it says it: my own swings too, which `onEvent` leaves out online (the hit log). */
  onDuel: ((list: DuelEvent[]) => void) | null = null;

  constructor(who: Who[], map: string, kit: KitId | KitId[], seed = 1, rules?: DuelRules, table?: Table) {
    this.who = who;
    this.duel = this.adopt(makeDuel(map, who.map((_, i) => (typeof kit === 'string' ? kit : kit[i] ?? 'sword')), seed, rules, table));
  }
  /** The kit I play right now (in Capture the Flag everybody has their own, and can change it). */
  get kit(): KitId {
    return this.self().kit;
  }
  /** Flags or beds: the match has a goal instead of rounds, and you come back after being knocked out. */
  get flags(): Flags | null {
    return this.duel.goal instanceof Flags ? this.duel.goal : null;
  }
  get beds(): Beds | null {
    return this.duel.goal instanceof Beds ? this.duel.goal : null;
  }
  /** Ask for another kit or buy something. Returns why it can not be done, or ''. */
  act(a: Act): string {
    return this.duel.act(this.me, a);
  }
  protected adopt(d: Duel): Duel {
    d.onSink = (cells) => this.onSink(cells.map((i) => d.world.coords(i)));
    return d;
  }

  /** One command of the owner's mod menu. Here it runs in this duel; online the server checks who asks. */
  mod(cmd: ModCmd): void {
    if (!this.duel.mod(cmd)) return;
    this.modBy = this.who[this.me]!.nick;
    this.onMods();
  }
  /** A tool is switched on right now, or one was used in this duel. */
  get modded(): boolean {
    return this.duel.modded || modsOn(this.duel.mods);
  }

  /** Arrows, wind charges and crystals to draw. */
  props(): { projectiles: Projectile[]; crystals: Crystal[] } {
    return { projectiles: this.duel.projectiles, crystals: this.duel.crystals };
  }

  /** My own state as this computer sees it right now (predicted online). */
  abstract self(): PlayerState;
  abstract frame(dtMs: number): void;
  /** Where to draw player i now. */
  abstract pose(i: number): Pose;
  /** The tick the opponent on screen belongs to (sent with swings). */
  abstract viewTick(): number;
  /** The newest tick this computer has, as ticks past viewTick plus 1; 0 when the two are the same thing (DuelInput). */
  ahead(): number {
    return 0;
  }
  /** The server's own word on player i: the newest update as it came, before any smoothing. null in a duel run here. */
  server(_i: number): PlayerState | null {
    return null;
  }
  abstract leave(): void;
  abstract dispose(): void;

  /** My eye position for this frame (between ticks), plus any correction smoothing. */
  myPos(): { x: number; y: number; z: number } {
    const p = this.self();
    const a = this.alpha;
    return { x: this.prevMe.x + (p.x - this.prevMe.x) * a, y: this.prevMe.y + (p.y - this.prevMe.y) * a, z: this.prevMe.z + (p.z - this.prevMe.z) * a };
  }

  /** More than two are playing: a team fight or last one standing. */
  get crowd(): boolean {
    return this.duel.mode !== 'duel';
  }
  get team(): boolean {
    return isTeam(this.duel.mode);
  }
  /** Whom my display is about: in a duel the other player, in a crowd the one I fought last (`focus`). */
  focus = -1;
  get opp(): number {
    if (!this.crowd) return 1 - this.me;
    return this.focus >= 0 && this.focus !== this.me ? this.focus : Math.max(0, this.who.findIndex((_, i) => this.duel.foes(this.me, i)));
  }
  /** On my side, or me. */
  mate(i: number): boolean {
    return this.duel.sides[i] === this.duel.sides[this.me];
  }
}

// ------------------------------------------------------------------------------------------------ local

export class LocalHost extends Host {
  /** The boss of the week, with its own kit and more health (progress/events.ts). */
  readonly boss: Boss | null;
  readonly kind: HostKind;
  readonly level: number;
  /** The bots by seat; mine is empty. */
  private bots: (Bot | null)[] = [];
  private prev: { x: number; y: number; z: number; yaw: number; pitch: number }[] = [];
  readonly startedAt = Date.now();
  readonly id = Math.random().toString(36).slice(2, 12);
  /** Tutorial and lessons (section 12): drives the other player instead of the bot while it returns an input. */
  opponent: ((d: Duel) => DuelInput | null) | null = null;
  /** The owner's tools (mod-tools.ts): how fast time runs here (0 stands still), and what moves the other player. */
  rate = 1;
  drive: BotDrive = 'bot';
  botLevel: number;
  botStyle: BotStyle;
  private readonly dummies: (Dummy | null)[];
  /** Tutorial and lessons: after every tick and its events (keeps the dummy standing, counts goals). */
  afterStep: (() => void) | null = null;

  /**
   * `named`: one of the named bots (section 35), with its own name, skin, personality and level. Without it (warm-up,
   * training) the bot is the level's plain one, called "<Level> bot". `crowd`: a match of more than two with these bots.
   */
  constructor(kind: 'bot' | 'warmup' | 'training', level: number, me: Who, kit: KitId, map: string, readonly named: NamedBot | null = null, crowd?: { mode: ModeId; bots: NamedBot[]; versus?: boolean; teams?: number }, rules?: DuelRules, boss?: Boss) {
    if (named) level = named.level;
    const L = BOT_LEVELS[Math.max(0, Math.min(3, level))]!;
    const seed = (Date.now() & 0xffff) + 1;
    const who: Who = named
      ? { nick: named.name, username: 'bot', skin: named.skin, gear: named.gear ?? '', bot: true, connected: true }
      : { nick: `${L.name} bot`, username: 'bot', skin: BOT_SKINS[level] ?? 's5', gear: '', bot: true, connected: true };
    const seated = crowd ? seat(crowd.mode, crowd.bots, crowd.teams) : [], goal = crowd && MODES[crowd.mode].goal;
    super(crowd ? [me, ...seated.map(botWho)] : [me, who], map, goal === 'bed' ? 'bed' : goal === 'flag' ? [kit, ...seated.map((b) => b.kit)] : boss ? [boss.yours, 'custom'] : kit, seed, rules,
      crowd ? { mode: crowd.mode, sides: crowd.versus && !isTeam(crowd.mode) ? [me, ...seated].map((_, i) => Math.min(1, i)) : sidesOf(crowd.mode, seated.length + 1, crowd.teams) } : undefined);
    this.boss = boss ?? null;
    if (boss) this.duel.setFull(1, boss.health);
    this.kind = kind;
    this.level = level;
    this.botLevel = level;
    this.botStyle = named?.style ?? 'plain';
    this.bots = this.who.map((_, i) => (i ? new Bot(i, seated[i - 1]?.level ?? level, seed + i * 97, seated[i - 1]?.style ?? this.botStyle) : null));
    this.dummies = this.who.map((_, i) => (i ? new Dummy(i) : null));
    this.crew();
    this.snapPrev();
  }
  private crew(): void {
    const all = this.bots.filter((b) => !!b);
    for (const b of all) b.crew = all;
  }

  /** Another level or personality for the bot, from the next tick on (mod menu). */
  setBot(level: number, style: BotStyle): void {
    this.botLevel = level;
    this.botStyle = style;
    this.bots = this.bots.map((b, i) => b && new Bot(i, level, (Date.now() & 0xffff) + i * 97, style));
    this.crew();
  }
  setDrive(d: BotDrive): void {
    this.drive = d;
    this.dummies.forEach((x, i) => { if (x) x.home = { x: this.duel.players[i]!.x, z: this.duel.players[i]!.z }; });
  }
  /** What the bot is up to, in words. */
  get thought(): string {
    return this.thoughtOf(this.opp);
  }
  thoughtOf(i: number): string {
    return this.drive === 'bot' ? this.bots[i]?.thought ?? '' : ({ freeze: 'Frozen', copy: 'Copies you', block: 'Only blocks', strafe: 'Only strafes' } as const)[this.drive];
  }
  /** What the other player does this tick when neither the coach nor their own head decides. */
  private driven(mine: DuelInput, i: number): DuelInput {
    const p = this.duel.players[i]!, me = this.duel.players[0], dummy = this.dummies[i]!;
    if (this.drive === 'freeze') return { ...IDLE, yaw: p.yaw, pitch: p.pitch, slot: p.slot };
    if (this.drive === 'block') {
      // Most kits have no shield: for this drill it gets one.
      if (p.off.id !== 'shield') p.off = { id: 'shield', n: 1 };
      return dummy.think(this.duel, { mode: 'shield' });
    }
    if (this.drive === 'strafe') return dummy.think(this.duel, { mode: 'drift' });
    // A mirror: your steps and clicks, turned to face you.
    const dx = me.x - p.x, dz = me.z - p.z;
    return { ...mine, yaw: (-Math.atan2(dx, dz) * 180) / Math.PI, target: mine.attack ? 0 : -1, viewTick: this.duel.tick, ahead: 0 };
  }
  /** A tool can move a player at once: they are drawn there, not gliding over. */
  override mod(cmd: ModCmd): void {
    super.mod(cmd);
    this.snapPrev();
  }
  /** One tick further while time stands still. */
  nextTick(): void {
    this.acc = 0;
    this.step();
    this.alpha = 1;
  }

  /** Start drawing both players from where they are now (after the tutorial moves them). */
  snapPrev(): void {
    this.duel.players.forEach((p, i) => { this.prev[i] = { x: p.x, y: p.y, z: p.z, yaw: p.yaw, pitch: p.pitch }; });
    const m = this.duel.players[0];
    Object.assign(this.prevMe, { x: m.x, y: m.y, z: m.z });
  }

  self(): PlayerState {
    return this.duel.players[0];
  }

  frame(dtMs: number): void {
    // Deliver the opening events (the first countdown) once.
    for (const e of this.duel.drain()) this.onEvent(e);
    if (this.paused || this.rate === 0) return;
    this.acc += Math.min(dtMs, 250) * this.rate;
    while (this.acc >= TICK_MS) {
      this.acc -= TICK_MS;
      this.step();
    }
    this.alpha = this.acc / TICK_MS;
  }

  private step(): void {
    this.snapPrev();
    const mine = this.sample();
    this.duel.step(this.bots.map((b, i) => (!b ? mine : (i === 1 ? this.opponent?.(this.duel) : null) ?? (this.drive === 'bot' ? b.think(this.duel) : this.driven(mine, i)))));
    // Back in play, or gone with a pearl: they stand there at once, without gliding over the arena.
    this.duel.players.forEach((p, i) => {
      const q = this.prev[i]!;
      if (Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z) < 3.5) return;
      this.prev[i] = { x: p.x, y: p.y, z: p.z, yaw: p.yaw, pitch: p.pitch };
      if (i === 0) Object.assign(this.prevMe, { x: p.x, y: p.y, z: p.z });
    });
    let swung = false;
    const list = this.duel.drain();
    this.onDuel?.(list);
    for (const e of list) {
      if (e.t === 'swing' && e.p === 0) swung = true;
      this.onEvent(e);
    }
    this.onTick({ swung });
    this.afterStep?.();
  }

  pose(i: number): Pose {
    const p = this.duel.players[i]!, q = this.prev[i]!, a = this.alpha;
    const rt = this.duel.tick - 1 + a;
    const sw = (rt - p.swingTick) / 6;
    return {
      x: q.x + (p.x - q.x) * a, y: q.y + (p.y - q.y) * a, z: q.z + (p.z - q.z) * a,
      yaw: lerpAngle(q.yaw, p.yaw, a), pitch: q.pitch + (p.pitch - q.pitch) * a,
      vx: p.vx, vz: p.vz, sneaking: p.sneaking, alive: p.alive, onGround: p.onGround, sprinting: p.sprinting,
      hurtTime: Math.max(0, p.hurtTime - a), health: p.health, swing: sw >= 0 && sw < 1 ? sw : 0, ...itemPose(p),
    };
  }

  viewTick(): number {
    return this.duel.tick;
  }

  leave(): void {
    this.paused = true;
  }

  dispose(): void {
    this.paused = true;
  }
}

const botWho = (b: NamedBot): Who => ({ nick: b.name, username: 'bot', skin: b.skin, gear: b.gear ?? '', bot: true, connected: true });
/** The bots in seat order after me: in teams shared out so that all teams are about as strong. */
function seat(mode: ModeId, bots: NamedBot[], teams = shapeOf(mode).teams): NamedBot[] {
  if (!isTeam(mode)) return bots;
  const per = Math.ceil((bots.length + 1) / teams), all = balance<NamedBot | null>([{ list: [null], power: 1.5 }, ...bots.map((b) => ({ list: [b], power: b.level }))], per, teams);
  const sides = Array.from({ length: teams }, (_, s) => all.slice(s * per, (s + 1) * per)), mine = sides.findIndex((s) => s.includes(null));
  return [...sides[mine]!, ...sides.filter((_, s) => s !== mine).flat()].filter((b): b is NamedBot => !!b);
}

function lerpAngle(a: number, b: number, t: number): number {
  let d = (b - a) % 360;
  if (d > 180) d -= 360;
  if (d < -180) d += 360;
  return a + d * t;
}

// ------------------------------------------------------------------------------------------------ online

export type OnlineState = 'connecting' | 'playing' | 'reconnecting' | 'ended' | 'failed';

export class OnlineHost extends Host {
  readonly kind = 'online' as const;
  state: OnlineState = 'connecting';
  failReason = '';
  result: MatchResult | null = null;
  votes: boolean[] = [];
  next: string | null = null;
  /** When a player dropped: the time their 30 s run out, by seat. */
  away: (number | null)[] = [];
  get opponentAway(): number | null {
    return this.away[this.opp] ?? null;
  }
  reconnectUntil = 0;
  region: string;
  onInfo: (m: InfoMsg) => void = () => {};
  /** The other player played an emote (section 21). */
  onEmote: (p: number, id: string) => void = () => {};
  /** A quick reaction from the other player, or from either one while watching. */
  onReact: (p: number, id: string) => void = () => {};
  /** How many people are watching this duel (section 34). */
  watchers = 0;
  /** The custom lobby it was started from. */
  code: string;
  /** It moves tiers (sections 36, 40). */
  ranked = false;
  /** Watching: both players come from the server, and nothing is sent into the duel. */
  readonly watching: boolean;
  private ws: WebSocket | null = null;
  private pred: PlayerState;
  private pending: SeqInput[] = [];
  private outbox: SeqInput[] = [];
  private seq = 0;
  private lastSent = { yaw: 0, pitch: 0, use: false };
  private snaps: Snapshot[] = [];
  private clockOff: number | null = null;
  /** How late snapshots arrive compared with the earliest (ms, smoothed): sets how far in the past the opponent is drawn. */
  private jitter = 0;
  private smooth = { x: 0, y: 0, z: 0 };
  private lastKeys = '';
  private pingTimer: ReturnType<typeof setInterval> | null = null;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private disposed = false;
  private welcomed = false;
  private tries = 0;
  /** The owner's fake connection (mod menu): extra round trip, and the share of messages that get lost and come late. */
  lag = { ms: 0, loss: 0 };
  private lagUntil = { in: 0, out: 0 };
  /** Counted for the net graph. */
  readonly net = { in: 0, out: 0, bytesIn: 0, bytesOut: 0, snaps: 0, late: 0 };

  constructor(readonly matchId: string, region: string, who: Who[], map: string, kit: KitId, o: { rules?: DuelRules; code?: string; watch?: boolean; table?: Table; me?: number; ranked?: boolean } = {}) {
    super(who, map, kit, 1, o.rules, o.table);
    this.me = o.me ?? 0;
    this.region = region;
    this.code = o.code ?? '';
    this.ranked = o.ranked === true;
    this.watching = o.watch === true;
    this.pred = clonePlayer(this.duel.players[0]);
    void this.connect();
  }

  private async connect(): Promise<void> {
    if (this.disposed) return;
    this.tries++;
    let url: string;
    try {
      url = await socketUrl(`/ws/match/${this.matchId}`);
    } catch (e) {
      if (e instanceof ApiError && (e.kind === 'auth' || e.kind === 'limit')) return this.fail(e.message);
      return this.retry();
    }
    if (this.disposed) return;
    const ws = new WebSocket(url);
    ws.binaryType = 'arraybuffer';
    this.ws = ws;
    ws.onmessage = (ev) => {
      if (this.ws !== ws || !(ev.data instanceof ArrayBuffer)) return;
      const data = ev.data;
      this.net.in++;
      this.net.bytesIn += data.byteLength;
      this.delayed('in', () => this.ws === ws && this.message(data));
    };
    ws.onclose = (ev) => {
      if (this.ws !== ws || this.disposed) return;
      this.ws = null;
      note(`match socket closed ${ev.code}`);
      if (this.state === 'ended') {
        this.onChange();
        return;
      }
      if ([4000, 4001, 4403, 4404, 4008].includes(ev.code) || (ev.code === 1000 && this.welcomed)) {
        const why = ev.code === 4000 ? 'This match was opened in another tab.' : ev.reason || 'The match ended.';
        return this.fail(why);
      }
      this.retry();
    };
  }

  /**
   * The fake connection: every message waits half the extra round trip. A lost one is sent again after a while, and all
   * behind it wait for it, as on a real connection (nothing is ever really missing).
   */
  private delayed(way: 'in' | 'out', go: () => void): void {
    const { ms, loss } = this.lag, now = performance.now(), after = this.lagUntil[way];
    if (!ms && !loss && after <= now) return go();
    const at = Math.max(after, now + ms / 2 + (Math.random() < loss ? 200 + ms : 0));
    this.lagUntil[way] = at;
    setTimeout(go, at - now);
  }
  private send(msg: ArrayBuffer): void {
    const ws = this.ws;
    this.net.out++;
    this.net.bytesOut += msg.byteLength;
    this.delayed('out', () => ws?.readyState === WebSocket.OPEN && ws.send(msg));
  }
  get jitterMs(): number {
    return this.jitter;
  }
  override server(i: number): PlayerState | null {
    return this.snaps[this.snaps.length - 1]?.players[i] ?? null;
  }

  private retry(): void {
    if (this.disposed) return;
    const now = Date.now();
    if (this.state !== 'reconnecting') {
      this.state = this.welcomed ? 'reconnecting' : this.state;
      this.reconnectUntil = now + NET.reconnectGraceMs;
    }
    if (!this.welcomed && this.tries >= 5) return this.fail("Couldn't connect to the match. The server may be busy.");
    if (now > this.reconnectUntil) return this.fail(this.watching ? 'Lost the connection to this duel.' : 'Lost the connection to the match for more than 30 seconds.');
    this.onChange();
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = setTimeout(() => void this.connect(), Math.min(3000, 600 * this.tries));
  }

  private fail(why: string): void {
    this.state = 'failed';
    this.failReason = why;
    this.stopTimers();
    this.onChange();
  }

  private stopTimers(): void {
    if (this.pingTimer) clearInterval(this.pingTimer);
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.pingTimer = null;
    this.retryTimer = null;
  }

  private message(data: ArrayBuffer): void {
    const r = new Reader(data);
    const t = r.u8();
    switch (t) {
      case S2C.Welcome: {
        const w = readJson<Welcome>(r);
        this.me = Math.max(0, w.you);
        this.who = w.players.map((p) => ({ nick: p.nick, username: p.name, skin: p.skin, gear: p.gear ?? '', bot: p.bot, connected: p.connected, ...(p.t ? { t: p.t } : {}) }));
        this.region = w.region;
        this.ranked = w.ranked === true;
        // The match's own map and kits (a refresh can rejoin without knowing them), then the blocks and water that
        // changed since the round began.
        const kits = w.players.map((_, i) => (anyKit(w.kits?.[i]) ? w.kits[i]! : this.duel.kits[i] ?? this.duel.kits[0]));
        const table: Table | undefined = w.sides && w.mode ? { mode: w.mode, sides: w.sides } : undefined, d = this.duel;
        const rules = w.rules ? cleanRules(w.rules) : { ...NORMAL_RULES, firstTo: MODES[table?.mode ?? 'duel'].firstTo as DuelRules['firstTo'] };
        // Everybody's own kit in Capture the Flag comes with the players themselves: no need for a new arena.
        if (d.goal) kits.forEach((k, i) => { d.kits[i] = k; });
        if (w.map !== d.map.id || kits.join() !== d.kits.join() || (table?.mode ?? 'duel') !== d.mode || rules.pickups !== d.rules.pickups || rules.shrink !== d.rules.shrink || JSON.stringify(rules.own) !== JSON.stringify(d.rules.own) || (!!d.goal && table?.sides.join() !== d.sides.join())) this.duel = this.adopt(makeDuel(MAPS[w.map] ? w.map : d.map.id, kits, 1, rules, table));
        // The owner may have swapped the teams.
        table?.sides.forEach((s, i) => { this.duel.sides[i] = s; });
        this.duel.rules = rules;
        showOwnKit(rules.own);
        this.code = w.code ?? '';
        this.watchers = w.watchers ?? 0;
        if (w.mods) this.takeMods(w.mods);
        if (w.score) this.duel.score = [...w.score] as typeof this.duel.score;
        this.duel.whole();
        for (const [x, y, z, b, lvl] of w.world ?? []) this.duel.world.apply(x, y, z, b, lvl);
        if (w.ring) this.duel.sink(w.ring.r);
        this.onWorld();
        this.welcomed = true;
        this.tries = 0;
        this.pending = [];
        this.outbox = [];
        this.snaps = [];
        this.clockOff = null;
        this.jitter = 0;
        if (this.state !== 'ended') this.state = 'playing';
        // Before the first tick the opponent has simply not joined yet: that is waiting, not a lost connection.
        this.away = this.who.map((x) => (x.connected || w.tick === 0 ? null : Date.now() + NET.reconnectGraceMs));
        this.pred = clonePlayer(this.duel.players[this.me]!);
        if (this.pingTimer) clearInterval(this.pingTimer);
        this.pingTimer = setInterval(() => this.sendPing(), NET.pingEveryMs);
        this.sendPing();
        note(`match welcome ${w.matchId.slice(0, 8)} as ${w.you}`);
        this.onMods();
        this.onChange();
        break;
      }
      case S2C.Snap: {
        const s = readSnap(r);
        this.snapshot(s);
        break;
      }
      case S2C.Events: {
        const list = readJson<DuelEvent[]>(r);
        this.onDuel?.(list);
        for (const e of list) {
          if (e.t === 'swing' && e.p === this.me && !this.watching) continue; // already shown when it was pressed
          if (e.t === 'blocks') {
            if (e.whole) this.duel.whole();
            for (const [x, y, z, b, lvl] of e.list) this.duel.world.apply(x, y, z, b, lvl);
          }
          this.onEvent(e);
        }
        break;
      }
      case S2C.Pong: {
        const sent = r.f64();
        const rtt = performance.now() - sent;
        this.ping = this.ping ? Math.round(this.ping * 0.7 + rtt * 0.3) : Math.round(rtt);
        r.u32(); // the server's tick; after it everybody's ping, by seat
        this.pings = Array.from({ length: r.u8() }, () => r.u16());
        break;
      }
      case S2C.Info: {
        const m = readJson<InfoMsg>(r);
        if (m.kind === 'opponentLeft') {
          this.away[m.p ?? this.opp] = Date.now() + (m.graceS ?? 30) * 1000;
          this.who[m.p ?? this.opp]!.connected = false;
        } else if (m.kind === 'opponentBack') {
          this.away[m.p ?? this.opp] = null;
          this.who[m.p ?? this.opp]!.connected = true;
        } else if (m.kind === 'standin' && m.who && this.who[m.p ?? -1]) {
          // They left for good: this bot plays on in their place.
          this.away[m.p!] = null;
          this.who[m.p!] = { nick: m.who.nick, username: '', skin: m.who.skin, gear: m.who.gear ?? '', bot: true, connected: true };
        } else if (m.kind === 'watchers') {
          this.watchers = m.n ?? 0;
        } else if (m.kind === 'result' && m.result) {
          this.result = m.result;
          if (m.votes) this.votes = m.votes;
          this.state = 'ended';
        } else if (m.kind === 'rematch') {
          if (m.votes) this.votes = m.votes;
          if (m.next) this.next = m.next;
        } else if (m.kind === 'closing') {
          this.fail(this.watching ? 'One of the players did not join, so the duel was called off.' : 'Your opponent did not join, so the match was called off. Nothing was counted.');
        }
        this.onInfo(m);
        this.onChange();
        break;
      }
      case S2C.Emote: {
        const m = readJson<EmoteMsg>(r);
        if (typeof m.id === 'string' && m.p in this.who) this.onEmote(m.p, m.id);
        break;
      }
      case S2C.React: {
        const m = readJson<EmoteMsg>(r);
        if (REACTIONS.some((x) => x.id === m.id) && m.p in this.who) this.onReact(m.p, m.id);
        break;
      }
      case S2C.Mods:
        this.takeMods(readJson<ModsMsg>(r));
        this.onMods();
        break;
      case S2C.Error: {
        const m = readJson<{ error: string }>(r);
        note(`match error ${m.error}`);
        break;
      }
    }
  }

  private takeMods(m: ModsMsg): void {
    this.duel.mods = m.mods;
    this.duel.modded = m.used;
    this.modBy = m.by;
  }

  private sendPing(): void {
    // My own ping goes along so the server can show it to the other player.
    if (this.ws?.readyState === WebSocket.OPEN) this.send(new Writer(16).u8(C2S.Ping).f64(performance.now()).u16(Math.min(65535, this.ping)).done());
  }

  private snapshot(s: Snapshot): void {
    const now = performance.now();
    const off = now - s.tick * TICK_MS;
    if (this.clockOff === null || off < this.clockOff) this.clockOff = off;
    else this.clockOff += (off - this.clockOff) * 0.02;
    // Lateness of this snapshot against the earliest seen: a slow average up, a slower one down.
    const late = Math.max(0, off - this.clockOff);
    this.net.snaps++;
    if (late > TICK_MS) this.net.late++;
    this.jitter += (late - this.jitter) * (late > this.jitter ? 0.2 : 0.02);
    this.snaps.push(s);
    if (this.snaps.length > 40) this.snaps.shift();
    this.duel.applySnapshot(s);
    if (s.ring) this.duel.sink(s.ring.r);
    if (this.watching) return;
    // The server stood in for some of my late inputs and may still undo those steps (net/feed.ts): keep predicting
    // instead of jumping there and back.
    if (s.provisional) return;
    // Reconcile: start from the server's answer and replay the inputs it has not used yet.
    this.pending = this.pending.filter((p) => p.seq > s.ack);
    const was = { x: this.pred.x, y: this.pred.y, z: this.pred.z };
    const p = clonePlayer(s.players[this.me]!);
    const locked = s.phase !== 'fight';
    for (const inp of this.pending) predict(this.duel, this.me, p, inp, locked);
    this.pred = p;
    const ex = was.x - p.x, ey = was.y - p.y, ez = was.z - p.z;
    const err = Math.hypot(ex, ey, ez);
    if (err < 1.5) {
      this.smooth.x += ex;
      this.smooth.y += ey;
      this.smooth.z += ez;
    } else {
      this.smooth = { x: 0, y: 0, z: 0 };
      Object.assign(this.prevMe, { x: p.x, y: p.y, z: p.z });
    }
  }

  self(): PlayerState {
    return this.pred;
  }

  override myPos(): { x: number; y: number; z: number } {
    const b = super.myPos();
    return { x: b.x + this.smooth.x, y: b.y + this.smooth.y, z: b.z + this.smooth.z };
  }

  frame(dtMs: number): void {
    const k = Math.exp(-dtMs / 80);
    this.smooth.x *= k;
    this.smooth.y *= k;
    this.smooth.z *= k;
    if (!this.welcomed || this.state === 'ended' || this.state === 'failed') {
      this.alpha = 1;
      return;
    }
    this.acc += Math.min(dtMs, 250);
    while (this.acc >= TICK_MS) {
      this.acc -= TICK_MS;
      if (this.watching) this.onTick({ swung: false });
      else this.step();
    }
    this.alpha = this.acc / TICK_MS;
  }

  private get phase(): Phase {
    return this.duel.phase;
  }

  private step(): void {
    Object.assign(this.prevMe, { x: this.pred.x, y: this.pred.y, z: this.pred.z });
    const inp: SeqInput = { ...this.sample(), seq: ++this.seq };
    const locked = this.phase !== 'fight';
    const swung = predict(this.duel, this.me, this.pred, inp, locked).swing;
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.pending.push(inp);
      if (this.pending.length > 60) this.pending.shift();
      this.outbox.push(inp);
      // Fewer messages while standing still (free-plan budget, section 41). Swings, F, the potion key and raising or
      // lowering the shield go out at once.
      const still = inp.forward === 0 && inp.strafe === 0 && !inp.jump && !inp.attack && !inp.attackHeld && !inp.use && inp.yaw === this.lastSent.yaw && inp.pitch === this.lastSent.pitch;
      const batch = still ? NET.idleBatchTicks : NET.inputBatchTicks;
      // Pressing or letting go of a movement key goes out at once too (50 ms sooner on the server).
      const keys = `${inp.forward}${inp.strafe}${+inp.jump}${+inp.sneak}${+inp.sprintKey}`;
      const turned = keys !== this.lastKeys;
      this.lastKeys = keys;
      if (turned || inp.attack || inp.swap || inp.potion || inp.use !== this.lastSent.use || this.outbox.length >= batch) this.flush();
    }
    this.onTick({ swung });
  }

  private flush(): void {
    if (!this.outbox.length || this.ws?.readyState !== WebSocket.OPEN) return;
    this.send(writeInputs(this.outbox));
    const last = this.outbox[this.outbox.length - 1]!;
    this.lastSent = { yaw: last.yaw, pitch: last.pitch, use: last.use };
    this.outbox = [];
  }

  /**
   * How far in the past the opponent is drawn: one snapshot gap plus room for the measured jitter, 70-200 ms. Before
   * 2026-12-15 it was always 100 ms: too little on a jittery connection (the opponent froze and jumped) and more than
   * needed on a steady one.
   */
  get interpMs(): number {
    return Math.max(NET.interpMinMs, Math.min(NET.interpMaxMs, TICK_MS + 10 + this.jitter * 1.5));
  }

  /** Server tick shown on screen, by this computer's clock; up to 3 ticks past the newest snapshot (carried on). */
  private renderTick(): number {
    if (this.clockOff === null || !this.snaps.length) return this.duel.tick;
    const t = (performance.now() - this.clockOff - this.interpMs) / TICK_MS;
    const newest = this.snaps[this.snaps.length - 1]!.tick;
    return Math.max(this.snaps[0]!.tick, Math.min(newest + 3, t));
  }

  viewTick(): number {
    const newest = this.snaps.length ? this.snaps[this.snaps.length - 1]!.tick : this.duel.tick;
    return Math.floor(Math.min(newest, this.renderTick()));
  }

  override ahead(): number {
    return this.snaps.length ? Math.min(15, this.snaps[this.snaps.length - 1]!.tick - this.viewTick() + 1) : 0;
  }

  /**
   * What the opponent has in their hands. A shield goes up and down with the newest snapshot: it does not have to wait
   * for the 70-200 ms that keep their walk smooth (owner 2026-12-22: "a couple tenths of a second [later] it puts up on
   * the other persons screen"). The server blocks by the same rule (Duel.guards, DuelInput.ahead).
   */
  private hands(i: number, p: PlayerState): ReturnType<typeof itemPose> {
    const now = this.snaps[this.snaps.length - 1]?.players[i];
    return itemPose(now && (now.using === 'shield' || p.using === 'shield') ? now : p);
  }

  pose(i: number): Pose {
    if (i === this.me && !this.watching) {
      const p = this.pred, m = this.myPos();
      return {
        x: m.x, y: m.y, z: m.z, yaw: p.yaw, pitch: p.pitch, vx: p.vx, vz: p.vz, sneaking: p.sneaking, alive: this.duel.players[this.me]!.alive,
        onGround: p.onGround, sprinting: p.sprinting, hurtTime: this.duel.players[this.me]!.hurtTime, health: this.duel.players[this.me]!.health, swing: 0,
        ...itemPose(p),
      };
    }
    const rt = this.renderTick();
    let a: Snapshot | null = null, b: Snapshot | null = null;
    for (const s of this.snaps) {
      if (s.tick <= rt) a = s;
      if (s.tick >= rt) {
        b = s;
        break;
      }
    }
    a = a ?? b;
    b = b ?? a;
    if (!a || !b) {
      const p = this.duel.players[i]!;
      return { x: p.x, y: p.y, z: p.z, yaw: p.yaw, pitch: p.pitch, vx: p.vx, vz: p.vz, sneaking: p.sneaking, alive: p.alive, onGround: p.onGround, sprinting: p.sprinting, hurtTime: p.hurtTime, health: p.health, swing: 0, ...itemPose(p) };
    }
    const pa = a.players[i]!, pb = b.players[i]!;
    // Past the newest snapshot (it is late): carry the opponent on along their last movement for up to 3 ticks
    // instead of freezing them, as long as they are not stuck in a block.
    if (rt > b.tick && a === b) {
      const k = Math.min(3, rt - b.tick);
      const prev = this.snaps.length > 1 ? this.snaps[this.snaps.length - 2]!.players[i]! : pb;
      const dx = pb.x - prev.x, dy = pb.y - prev.y, dz = pb.z - prev.z;
      const ok = pb.alive && Math.hypot(dx, dy, dz) < 1.2;
      const x = ok ? pb.x + dx * k : pb.x, y = ok && !pb.onGround ? pb.y + dy * k : pb.y, z = ok ? pb.z + dz * k : pb.z;
      const sw = (rt - pb.swingTick) / 6;
      return {
        x, y, z, yaw: pb.yaw, pitch: pb.pitch, vx: pb.vx, vz: pb.vz, sneaking: pb.sneaking, alive: pb.alive, onGround: pb.onGround,
        sprinting: pb.sprinting, hurtTime: pb.hurtTime, health: pb.health, swing: sw >= 0 && sw < 1 ? sw : 0, ...this.hands(i, pb),
      };
    }
    const t = b.tick === a.tick ? 1 : (rt - a.tick) / (b.tick - a.tick);
    // A respawn (big jump) snaps instead of sliding across the map.
    const jump = Math.hypot(pb.x - pa.x, pb.y - pa.y, pb.z - pa.z) > 4;
    const f = jump ? 1 : t;
    const sw = (rt - pb.swingTick) / 6;
    return {
      x: pa.x + (pb.x - pa.x) * f, y: pa.y + (pb.y - pa.y) * f, z: pa.z + (pb.z - pa.z) * f,
      yaw: lerpAngle(pa.yaw, pb.yaw, f), pitch: pa.pitch + (pb.pitch - pa.pitch) * f,
      vx: pb.vx, vz: pb.vz, sneaking: pb.sneaking, alive: pb.alive, onGround: pb.onGround, sprinting: pb.sprinting,
      hurtTime: pb.hurtTime, health: pb.health, swing: sw >= 0 && sw < 1 ? sw : 0, ...this.hands(i, pb),
    };
  }

  /** Play an emote for the other player (the server checks it and passes it on). */
  emote(id: string): void {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(jsonMsg(C2S.Emote, { id }));
  }

  /** Checked here first, so a purchase that can not work says why at once; the server decides. */
  override act(a: Act): string {
    const no = a.do === 'buy' ? this.beds?.whyNot(this.me, a.id as WareId) ?? 'Not in this match.' : '';
    if (!no && this.ws?.readyState === WebSocket.OPEN) this.ws.send(jsonMsg(C2S.Act, a));
    return no;
  }

  /** A quick reaction (GG...), by its place in the list: the words never travel. */
  react(id: string): void {
    const i = REACTIONS.findIndex((x) => x.id === id);
    if (i >= 0 && this.ws?.readyState === WebSocket.OPEN) this.ws.send(new Writer(4).u8(C2S.React).u8(i).done());
  }

  override mod(cmd: ModCmd): void {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(jsonMsg(C2S.Mod, cmd));
  }

  /** Vote for a rematch (in a duel both must; in a bigger match whoever is in by then plays, bots take the other places). */
  rematch(): void {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(new Writer(4).u8(C2S.Rematch).done());
  }

  get connected(): boolean {
    return this.ws?.readyState === WebSocket.OPEN;
  }

  /** Forfeit and close (section 41: leavers lose the match). */
  leave(): void {
    if (this.ws?.readyState === WebSocket.OPEN && this.state !== 'ended' && !this.watching) this.ws.send(new Writer(4).u8(C2S.Leave).done());
  }

  dispose(): void {
    this.disposed = true;
    this.stopTimers();
    const ws = this.ws;
    this.ws = null;
    try {
      ws?.close(1000, 'bye');
    } catch {
      /* already closed */
    }
  }
}

/** The finished online match stays open on the result screen for the rematch vote. */
let held: OnlineHost | null = null;
export function holdMatch(h: OnlineHost | null): void {
  if (held && held !== h) held.dispose();
  held = h;
}
export function heldMatch(): OnlineHost | null {
  return held;
}

/** Remember a running match so a page refresh can rejoin it within the 30 s window (section 41). */
const RESUME = 'pvp2.match';
export interface Resume { matchId: string; region: string; opponent: unknown; map: string; kit: string; rules?: DuelRules; code?: string; ranked?: boolean; table?: Table; players?: Who[]; you?: number }
export function rememberMatch(m: Resume | null): void {
  try {
    if (m) sessionStorage.setItem(RESUME, JSON.stringify({ ...m, at: Date.now() }));
    else sessionStorage.removeItem(RESUME);
  } catch {
    /* storage blocked: no rejoin after refresh */
  }
}
export function resumableMatch(): Resume | null {
  try {
    const raw = sessionStorage.getItem(RESUME);
    if (!raw) return null;
    const m = JSON.parse(raw) as Resume & { at: number };
    // Keep it fresh while playing; give up once the grace window has passed.
    if (Date.now() - m.at > NET.reconnectGraceMs) return null;
    return m;
  } catch {
    return null;
  }
}
