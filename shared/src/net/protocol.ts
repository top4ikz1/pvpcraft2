/**
 * Binary match messages (spec section 41). Inputs and snapshots are packed by hand; rare messages (welcome, events,
 * results) carry a small JSON payload after their type byte.
 */
import type { DuelInput, PlayerState, Phase } from '../sim/duel.ts';

export const C2S = { Hello: 1, Inputs: 2, Ping: 3, Leave: 4, Rematch: 5 } as const;
export const S2C = { Welcome: 101, Snap: 102, Events: 103, Pong: 104, Info: 105, Error: 106 } as const;

const PHASES: Phase[] = ['countdown', 'fight', 'roundEnd', 'matchEnd'];
const enc = new TextEncoder();
const dec = new TextDecoder();

export class Writer {
  private buf: ArrayBuffer;
  private dv: DataView;
  private n = 0;
  constructor(size = 256) {
    this.buf = new ArrayBuffer(size);
    this.dv = new DataView(this.buf);
  }
  private need(k: number): void {
    if (this.n + k <= this.buf.byteLength) return;
    const nb = new ArrayBuffer(Math.max(this.buf.byteLength * 2, this.n + k));
    new Uint8Array(nb).set(new Uint8Array(this.buf, 0, this.n));
    this.buf = nb;
    this.dv = new DataView(nb);
  }
  u8(v: number) { this.need(1); this.dv.setUint8(this.n, v); this.n += 1; return this; }
  i8(v: number) { this.need(1); this.dv.setInt8(this.n, v); this.n += 1; return this; }
  u16(v: number) { this.need(2); this.dv.setUint16(this.n, v); this.n += 2; return this; }
  u32(v: number) { this.need(4); this.dv.setUint32(this.n, v >>> 0); this.n += 4; return this; }
  f32(v: number) { this.need(4); this.dv.setFloat32(this.n, v); this.n += 4; return this; }
  f64(v: number) { this.need(8); this.dv.setFloat64(this.n, v); this.n += 8; return this; }
  bytes(b: Uint8Array) { this.need(b.length); new Uint8Array(this.buf, this.n, b.length).set(b); this.n += b.length; return this; }
  done(): ArrayBuffer {
    return this.buf.slice(0, this.n);
  }
}

export class Reader {
  private dv: DataView;
  n = 0;
  constructor(readonly buf: ArrayBuffer) {
    this.dv = new DataView(buf);
  }
  skip(k = 1): this {
    this.n += k;
    return this;
  }
  get left(): number {
    return this.buf.byteLength - this.n;
  }
  u8() { const v = this.dv.getUint8(this.n); this.n += 1; return v; }
  i8() { const v = this.dv.getInt8(this.n); this.n += 1; return v; }
  u16() { const v = this.dv.getUint16(this.n); this.n += 2; return v; }
  u32() { const v = this.dv.getUint32(this.n); this.n += 4; return v; }
  f32() { const v = this.dv.getFloat32(this.n); this.n += 4; return v; }
  f64() { const v = this.dv.getFloat64(this.n); this.n += 8; return v; }
  rest(): Uint8Array { const b = new Uint8Array(this.buf, this.n); this.n = this.buf.byteLength; return b; }
}

export function jsonMsg(type: number, payload: unknown): ArrayBuffer {
  return new Writer(64).u8(type).bytes(enc.encode(JSON.stringify(payload))).done();
}
export function readJson<T>(r: Reader): T {
  return JSON.parse(dec.decode(r.rest())) as T;
}

/** One input per client tick, numbered by `seq` so the server can say which it has applied. */
export interface SeqInput extends DuelInput {
  seq: number;
}

export function writeInputs(list: SeqInput[]): ArrayBuffer {
  const w = new Writer(8 + list.length * 22).u8(C2S.Inputs).u8(list.length);
  for (const i of list) {
    const flags =
      (i.forward + 1) | ((i.strafe + 1) << 2) | (i.jump ? 16 : 0) | (i.sneak ? 32 : 0) | (i.sprintKey ? 64 : 0) | (i.attack ? 128 : 0);
    w.u32(i.seq).u8(flags).u8(i.slot).i8(i.target).f32(i.yaw).f32(i.pitch).u32(Math.max(0, Math.floor(i.viewTick)));
  }
  return w.done();
}

export function readInputs(r: Reader): SeqInput[] {
  const n = Math.min(r.u8(), 16);
  const out: SeqInput[] = [];
  for (let k = 0; k < n && r.left >= 18; k++) {
    const seq = r.u32(), f = r.u8(), slot = r.u8(), target = r.i8(), yaw = r.f32(), pitch = r.f32(), viewTick = r.u32();
    out.push({
      seq,
      forward: Math.max(-1, Math.min(1, (f & 3) - 1)),
      strafe: Math.max(-1, Math.min(1, ((f >> 2) & 3) - 1)),
      jump: (f & 16) !== 0,
      sneak: (f & 32) !== 0,
      sprintKey: (f & 64) !== 0,
      attack: (f & 128) !== 0,
      slot: Math.min(5, slot),
      target,
      yaw: Number.isFinite(yaw) ? yaw : 0,
      pitch: Number.isFinite(pitch) ? Math.max(-90, Math.min(90, pitch)) : 0,
      viewTick,
    });
  }
  return out;
}

export interface Snapshot {
  tick: number;
  phase: Phase;
  phaseTicks: number;
  round: number;
  score: [number, number];
  ack: number; // last input seq applied for the receiving player
  players: PlayerState[];
}

function writePlayer(w: Writer, p: PlayerState): void {
  const flags =
    (p.onGround ? 1 : 0) | (p.sneaking ? 2 : 0) | (p.sprinting ? 4 : 0) | (p.alive ? 8 : 0) | (p.hCollision ? 16 : 0) | (p.prevForward ? 32 : 0);
  w.f32(p.x).f32(p.y).f32(p.z).f32(p.vx).f32(p.vy).f32(p.vz).f32(p.yaw).f32(p.pitch)
    .u8(flags).f32(p.health).u16(Math.min(65535, p.attackTicker)).u8(p.hurtTime).u8(p.invulnerableTime).f32(p.lastHurt)
    .u8(p.slot).f32(p.fallDistance).u8(p.jumpDelay).u8(p.sprintTrigger).u32(Math.max(0, p.swingTick)).u16(Math.min(65535, p.voidTicks))
    .i8(p.lastAttacker).u8(Math.min(255, Math.max(0, p.protectedTicks)));
}

function readPlayer(r: Reader, armor: PlayerState['armor']): PlayerState {
  const x = r.f32(), y = r.f32(), z = r.f32(), vx = r.f32(), vy = r.f32(), vz = r.f32(), yaw = r.f32(), pitch = r.f32();
  const f = r.u8();
  const health = r.f32(), attackTicker = r.u16(), hurtTime = r.u8(), invulnerableTime = r.u8(), lastHurt = r.f32();
  const slot = r.u8(), fallDistance = r.f32(), jumpDelay = r.u8(), sprintTrigger = r.u8(), swingTick = r.u32(), voidTicks = r.u16();
  const lastAttacker = r.i8(), protectedTicks = r.u8();
  return {
    x, y, z, vx, vy, vz, yaw, pitch,
    onGround: (f & 1) !== 0, sneaking: (f & 2) !== 0, sprinting: (f & 4) !== 0, alive: (f & 8) !== 0,
    hCollision: (f & 16) !== 0, prevForward: (f & 32) !== 0,
    health, attackTicker, hurtTime, invulnerableTime, lastHurt, slot, fallDistance, jumpDelay, sprintTrigger,
    swingTick, voidTicks, armor, lastAttacker, lastAttackerTick: 0, protectedTicks,
  };
}

export function writeSnap(s: Snapshot): ArrayBuffer {
  const w = new Writer(200).u8(S2C.Snap).u32(s.tick).u8(PHASES.indexOf(s.phase)).u16(Math.max(0, s.phaseTicks)).u8(s.round)
    .u8(s.score[0]).u8(s.score[1]).u32(s.ack).u8(s.players.length);
  for (const p of s.players) writePlayer(w, p);
  return w.done();
}

export function readSnap(r: Reader, armor: PlayerState['armor']): Snapshot {
  const tick = r.u32(), phase = PHASES[r.u8()] ?? 'fight', phaseTicks = r.u16(), round = r.u8();
  const score: [number, number] = [r.u8(), r.u8()];
  const ack = r.u32();
  const n = r.u8();
  const players: PlayerState[] = [];
  for (let k = 0; k < n; k++) players.push(readPlayer(r, armor));
  return { tick, phase, phaseTicks, round, score, ack, players };
}

/** Sent once when a player joins the match socket. */
export interface Welcome {
  you: number;
  matchId: string;
  map: string;
  kit: 'sword';
  tick: number;
  players: { name: string; nick: string; skin: string; bot: boolean; connected: boolean }[];
  region: string;
}

/** Sent when the match ends: the result screen's data. */
export interface MatchResult {
  winner: number;
  score: [number, number];
  forfeit: boolean;
  stats: {
    swings: number; hits: number; damageDealt: number; damageTaken: number; crits: number; sprintHits: number;
    longestCombo: number; roundsWon: number;
  }[];
  durationS: number;
}

export interface InfoMsg {
  kind: 'opponentLeft' | 'opponentBack' | 'result' | 'rematch' | 'closing' | 'reconnecting';
  graceS?: number;
  result?: MatchResult;
  votes?: [boolean, boolean];
  next?: string; // new match id after both vote rematch
}
