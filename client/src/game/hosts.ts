/**
 * Where a duel runs.
 * - LocalHost: bot duels, warm-up and offline training run the shared simulation right here, 20 ticks a second.
 * - OnlineHost: the server runs the duel (section 41). This side sends inputs, predicts its own movement and
 *   corrects it when the server's answer comes back, and shows the opponent 100 ms in the past, smoothly
 *   interpolated. Swings carry the tick that was on screen so the server can judge them as the attacker saw them.
 *   A dropped connection retries for 30 s, the server's grace window.
 */
import { Duel, IDLE, type DuelEvent, type DuelInput, type PlayerState, type Phase } from '../../../shared/src/sim/duel.ts';
import { Bot } from '../../../shared/src/bot/bot.ts';
import { cloudstep } from '../../../shared/src/world/maps.ts';
import { stepMovement } from '../../../shared/src/sim/physics.ts';
import { BOT_LEVELS, NET, TICK_MS } from '../../../shared/src/config/game.ts';
import {
  C2S, S2C, Reader, Writer, readJson, readSnap, writeInputs,
  type InfoMsg, type MatchResult, type SeqInput, type Snapshot, type Welcome,
} from '../../../shared/src/net/protocol.ts';
import { socketUrl, ApiError } from '../core/api.ts';
import { note } from '../core/errors.ts';

export interface Who { nick: string; username: string; skin: string; bot: boolean; connected: boolean }

/** What the renderer needs about one player at this moment. */
export interface Pose {
  x: number; y: number; z: number; yaw: number; pitch: number;
  vx: number; vz: number;
  sneaking: boolean; alive: boolean; onGround: boolean; sprinting: boolean;
  hurtTime: number; health: number;
  /** Swing progress 0..1 (0 when not swinging). */
  swing: number;
}

export type HostKind = 'online' | 'bot' | 'warmup' | 'training';

export const BOT_SKINS = ['s3', 's5', 's6', 's8'];

function clonePlayer(p: PlayerState): PlayerState {
  return { ...p };
}

/** The same movement and swing timer the server applies to one player in Duel.step. */
function predict(world: Duel['world'], p: PlayerState, inp: DuelInput, locked: boolean): boolean {
  let swung = false;
  if (inp.attack && p.alive && !locked) {
    p.attackTicker = 0;
    swung = true;
  }
  p.attackTicker++;
  if (p.alive) stepMovement(world, p, inp, locked);
  return swung;
}

export abstract class Host {
  abstract readonly kind: HostKind;
  me = 0;
  who: [Who, Who];
  /** Duel state for the display: phase, round, score, health. Online it mirrors the server. */
  readonly duel = new Duel(cloudstep(), 'sword');
  ping = 0;
  paused = false;
  /** 0..1 between the last two local ticks. */
  alpha = 0;
  protected acc = 0;
  /** Read once per tick: the controls with the crosshair target already worked out. */
  sample: () => DuelInput = () => ({ ...IDLE });
  onEvent: (e: DuelEvent) => void = () => {};
  /** After every local tick, for the first-person sword. */
  onTick: (o: { swung: boolean }) => void = () => {};
  onChange: () => void = () => {};
  protected prevMe = { x: 0, y: 0, z: 0 };

  constructor(who: [Who, Who]) {
    this.who = who;
  }

  /** My own state as this computer sees it right now (predicted online). */
  abstract self(): PlayerState;
  abstract frame(dtMs: number): void;
  /** Where to draw player i now. */
  abstract pose(i: number): Pose;
  /** The tick the opponent on screen belongs to (sent with swings). */
  abstract viewTick(): number;
  abstract leave(): void;
  abstract dispose(): void;

  /** My eye position for this frame (between ticks), plus any correction smoothing. */
  myPos(): { x: number; y: number; z: number } {
    const p = this.self();
    const a = this.alpha;
    return { x: this.prevMe.x + (p.x - this.prevMe.x) * a, y: this.prevMe.y + (p.y - this.prevMe.y) * a, z: this.prevMe.z + (p.z - this.prevMe.z) * a };
  }

  get opp(): number {
    return 1 - this.me;
  }
}

// ------------------------------------------------------------------------------------------------ local

export class LocalHost extends Host {
  readonly kind: HostKind;
  readonly level: number;
  private bot: Bot;
  private prev = [{ x: 0, y: 0, z: 0, yaw: 0, pitch: 0 }, { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 }];
  readonly startedAt = Date.now();
  readonly id = Math.random().toString(36).slice(2, 12);

  constructor(kind: 'bot' | 'warmup' | 'training', level: number, me: Who) {
    const L = BOT_LEVELS[Math.max(0, Math.min(3, level))]!;
    super([me, { nick: `${L.name} bot`, username: 'bot', skin: BOT_SKINS[level] ?? 's5', bot: true, connected: true }]);
    this.kind = kind;
    this.level = level;
    this.bot = new Bot(1, level, (Date.now() & 0xffff) + 1);
    this.snapPrev();
  }

  private snapPrev(): void {
    for (let i = 0; i < 2; i++) {
      const p = this.duel.players[i]!;
      Object.assign(this.prev[i]!, { x: p.x, y: p.y, z: p.z, yaw: p.yaw, pitch: p.pitch });
    }
    const m = this.duel.players[0];
    Object.assign(this.prevMe, { x: m.x, y: m.y, z: m.z });
  }

  self(): PlayerState {
    return this.duel.players[0];
  }

  frame(dtMs: number): void {
    // Deliver the opening events (the first countdown) once.
    for (const e of this.duel.drain()) this.onEvent(e);
    if (this.paused) return;
    this.acc += Math.min(dtMs, 250);
    while (this.acc >= TICK_MS) {
      this.acc -= TICK_MS;
      this.step();
    }
    this.alpha = this.acc / TICK_MS;
  }

  private step(): void {
    this.snapPrev();
    const mine = this.sample();
    const theirs = this.bot.think(this.duel);
    this.duel.step([mine, theirs]);
    let swung = false;
    for (const e of this.duel.drain()) {
      if (e.t === 'swing' && e.p === 0) swung = true;
      this.onEvent(e);
    }
    this.onTick({ swung });
  }

  pose(i: number): Pose {
    const p = this.duel.players[i]!, q = this.prev[i]!, a = this.alpha;
    const rt = this.duel.tick - 1 + a;
    const sw = (rt - p.swingTick) / 6;
    return {
      x: q.x + (p.x - q.x) * a, y: q.y + (p.y - q.y) * a, z: q.z + (p.z - q.z) * a,
      yaw: lerpAngle(q.yaw, p.yaw, a), pitch: q.pitch + (p.pitch - q.pitch) * a,
      vx: p.vx, vz: p.vz, sneaking: p.sneaking, alive: p.alive, onGround: p.onGround, sprinting: p.sprinting,
      hurtTime: Math.max(0, p.hurtTime - a), health: p.health, swing: sw >= 0 && sw < 1 ? sw : 0,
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
  votes: [boolean, boolean] = [false, false];
  next: string | null = null;
  /** When the opponent dropped: the time their 30 s run out. */
  opponentAway: number | null = null;
  reconnectUntil = 0;
  region: string;
  onInfo: (m: InfoMsg) => void = () => {};
  private ws: WebSocket | null = null;
  private pred: PlayerState;
  private pending: SeqInput[] = [];
  private outbox: SeqInput[] = [];
  private seq = 0;
  private lastSent = { yaw: 0, pitch: 0 };
  private snaps: Snapshot[] = [];
  private clockOff: number | null = null;
  private smooth = { x: 0, y: 0, z: 0 };
  private pingTimer: ReturnType<typeof setInterval> | null = null;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private disposed = false;
  private welcomed = false;
  private tries = 0;

  constructor(readonly matchId: string, region: string, who: [Who, Who]) {
    super(who);
    this.region = region;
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
      this.message(ev.data);
    };
    ws.onclose = (ev) => {
      if (this.ws !== ws || this.disposed) return;
      this.ws = null;
      note(`match socket closed ${ev.code}`);
      if (this.state === 'ended') {
        this.onChange();
        return;
      }
      if ([4000, 4001, 4404, 4008].includes(ev.code) || (ev.code === 1000 && this.welcomed)) {
        const why = ev.code === 4000 ? 'This match was opened in another tab.' : ev.reason || 'The match ended.';
        return this.fail(why);
      }
      this.retry();
    };
  }

  private retry(): void {
    if (this.disposed) return;
    const now = Date.now();
    if (this.state !== 'reconnecting') {
      this.state = this.welcomed ? 'reconnecting' : this.state;
      this.reconnectUntil = now + NET.reconnectGraceMs;
    }
    if (!this.welcomed && this.tries >= 5) return this.fail("Couldn't connect to the match. The server may be busy.");
    if (now > this.reconnectUntil) return this.fail('Lost the connection to the match for more than 30 seconds.');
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
        this.me = w.you;
        this.who = [0, 1].map((i) => {
          const p = w.players[i]!;
          return { nick: p.nick, username: p.name, skin: p.skin, bot: p.bot, connected: p.connected };
        }) as [Who, Who];
        this.region = w.region;
        this.welcomed = true;
        this.tries = 0;
        this.pending = [];
        this.outbox = [];
        this.snaps = [];
        this.clockOff = null;
        if (this.state !== 'ended') this.state = 'playing';
        // Before the first tick the opponent has simply not joined yet: that is waiting, not a lost connection.
        this.opponentAway = this.who[this.opp]!.connected || w.tick === 0 ? null : Date.now() + NET.reconnectGraceMs;
        this.pred = clonePlayer(this.duel.players[this.me]!);
        if (this.pingTimer) clearInterval(this.pingTimer);
        this.pingTimer = setInterval(() => this.sendPing(), NET.pingEveryMs);
        this.sendPing();
        note(`match welcome ${w.matchId.slice(0, 8)} as ${w.you}`);
        this.onChange();
        break;
      }
      case S2C.Snap: {
        const s = readSnap(r, 'iron');
        this.snapshot(s);
        break;
      }
      case S2C.Events: {
        const list = readJson<DuelEvent[]>(r);
        for (const e of list) {
          if (e.t === 'swing' && e.p === this.me) continue; // already shown when it was pressed
          this.onEvent(e);
        }
        break;
      }
      case S2C.Pong: {
        const sent = r.f64();
        const rtt = performance.now() - sent;
        this.ping = this.ping ? Math.round(this.ping * 0.7 + rtt * 0.3) : Math.round(rtt);
        break;
      }
      case S2C.Info: {
        const m = readJson<InfoMsg>(r);
        if (m.kind === 'opponentLeft') {
          this.opponentAway = Date.now() + (m.graceS ?? 30) * 1000;
          this.who[this.opp]!.connected = false;
        } else if (m.kind === 'opponentBack') {
          this.opponentAway = null;
          this.who[this.opp]!.connected = true;
        } else if (m.kind === 'result' && m.result) {
          this.result = m.result;
          if (m.votes) this.votes = m.votes;
          this.state = 'ended';
        } else if (m.kind === 'rematch') {
          if (m.votes) this.votes = m.votes;
          if (m.next) this.next = m.next;
        } else if (m.kind === 'closing') {
          this.fail('Your opponent did not join, so the match was called off. Nothing was counted.');
        }
        this.onInfo(m);
        this.onChange();
        break;
      }
      case S2C.Error: {
        const m = readJson<{ error: string }>(r);
        note(`match error ${m.error}`);
        break;
      }
    }
  }

  private sendPing(): void {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(new Writer(16).u8(C2S.Ping).f64(performance.now()).done());
  }

  private snapshot(s: Snapshot): void {
    const now = performance.now();
    const off = now - s.tick * TICK_MS;
    if (this.clockOff === null || off < this.clockOff) this.clockOff = off;
    else this.clockOff += (off - this.clockOff) * 0.02;
    this.snaps.push(s);
    if (this.snaps.length > 40) this.snaps.shift();
    this.duel.applySnapshot(s);
    // Reconcile: start from the server's answer and replay the inputs it has not used yet.
    this.pending = this.pending.filter((p) => p.seq > s.ack);
    const was = { x: this.pred.x, y: this.pred.y, z: this.pred.z };
    const p = clonePlayer(s.players[this.me]!);
    const locked = s.phase !== 'fight';
    for (const inp of this.pending) predict(this.duel.world, p, inp, locked);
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
      this.step();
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
    const swung = predict(this.duel.world, this.pred, inp, locked);
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.pending.push(inp);
      if (this.pending.length > 60) this.pending.shift();
      this.outbox.push(inp);
      // Fewer messages while standing still (free-plan budget, section 41); swings go out at once.
      const still = inp.forward === 0 && inp.strafe === 0 && !inp.jump && !inp.attack && inp.yaw === this.lastSent.yaw && inp.pitch === this.lastSent.pitch;
      const batch = still ? NET.idleBatchTicks : NET.inputBatchTicks;
      if (inp.attack || this.outbox.length >= batch) this.flush();
    }
    this.onTick({ swung });
  }

  private flush(): void {
    if (!this.outbox.length || this.ws?.readyState !== WebSocket.OPEN) return;
    this.ws.send(writeInputs(this.outbox));
    const last = this.outbox[this.outbox.length - 1]!;
    this.lastSent = { yaw: last.yaw, pitch: last.pitch };
    this.outbox = [];
  }

  /** Server tick shown on screen: 100 ms behind the newest snapshot, by this computer's clock. */
  private renderTick(): number {
    if (this.clockOff === null || !this.snaps.length) return this.duel.tick;
    const t = (performance.now() - this.clockOff) / TICK_MS - NET.interpDelayMs / TICK_MS;
    const newest = this.snaps[this.snaps.length - 1]!.tick;
    return Math.max(this.snaps[0]!.tick, Math.min(newest, t));
  }

  viewTick(): number {
    return Math.floor(this.renderTick());
  }

  pose(i: number): Pose {
    if (i === this.me) {
      const p = this.pred, m = this.myPos();
      return {
        x: m.x, y: m.y, z: m.z, yaw: p.yaw, pitch: p.pitch, vx: p.vx, vz: p.vz, sneaking: p.sneaking, alive: this.duel.players[this.me]!.alive,
        onGround: p.onGround, sprinting: p.sprinting, hurtTime: this.duel.players[this.me]!.hurtTime, health: this.duel.players[this.me]!.health, swing: 0,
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
      return { x: p.x, y: p.y, z: p.z, yaw: p.yaw, pitch: p.pitch, vx: p.vx, vz: p.vz, sneaking: p.sneaking, alive: p.alive, onGround: p.onGround, sprinting: p.sprinting, hurtTime: p.hurtTime, health: p.health, swing: 0 };
    }
    const pa = a.players[i]!, pb = b.players[i]!;
    const t = b.tick === a.tick ? 1 : (rt - a.tick) / (b.tick - a.tick);
    // A respawn (big jump) snaps instead of sliding across the map.
    const jump = Math.hypot(pb.x - pa.x, pb.y - pa.y, pb.z - pa.z) > 4;
    const f = jump ? 1 : t;
    const sw = (rt - pb.swingTick) / 6;
    return {
      x: pa.x + (pb.x - pa.x) * f, y: pa.y + (pb.y - pa.y) * f, z: pa.z + (pb.z - pa.z) * f,
      yaw: lerpAngle(pa.yaw, pb.yaw, f), pitch: pa.pitch + (pb.pitch - pa.pitch) * f,
      vx: pb.vx, vz: pb.vz, sneaking: pb.sneaking, alive: pb.alive, onGround: pb.onGround, sprinting: pb.sprinting,
      hurtTime: pb.hurtTime, health: pb.health, swing: sw >= 0 && sw < 1 ? sw : 0,
    };
  }

  /** Vote for a rematch (both players must). */
  rematch(): void {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(new Writer(4).u8(C2S.Rematch).done());
  }

  get connected(): boolean {
    return this.ws?.readyState === WebSocket.OPEN;
  }

  /** Forfeit and close (section 41: leavers lose the match). */
  leave(): void {
    if (this.ws?.readyState === WebSocket.OPEN && this.state !== 'ended') this.ws.send(new Writer(4).u8(C2S.Leave).done());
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
export function rememberMatch(m: { matchId: string; region: string; opponent: unknown } | null): void {
  try {
    if (m) sessionStorage.setItem(RESUME, JSON.stringify({ ...m, at: Date.now() }));
    else sessionStorage.removeItem(RESUME);
  } catch {
    /* storage blocked: no rejoin after refresh */
  }
}
export function resumableMatch(): { matchId: string; region: string; opponent: unknown } | null {
  try {
    const raw = sessionStorage.getItem(RESUME);
    if (!raw) return null;
    const m = JSON.parse(raw) as { matchId: string; region: string; opponent: unknown; at: number };
    // Keep it fresh while playing; give up once the grace window has passed.
    if (Date.now() - m.at > NET.reconnectGraceMs) return null;
    return m;
  } catch {
    return null;
  }
}
