/**
 * Binary match messages (spec section 41). Inputs and snapshots are packed by hand; rare messages (welcome, events,
 * results) carry a small JSON payload after their type byte.
 */
import { ITEM_LIST, KITS, KIT_ORDER, type ItemId, type KitId, type UseKind } from '../config/game.ts';
import type { Mods } from '../sim/mods.ts';
import type { DuelRules } from '../social/social.ts';
import type { Crystal, DuelInput, Phase, PlayerState, Projectile, Stack } from '../sim/duel.ts';

export const C2S = { Hello: 1, Inputs: 2, Ping: 3, Leave: 4, Rematch: 5, Emote: 6, Mod: 7, React: 8 } as const;
export const S2C = { Welcome: 101, Snap: 102, Events: 103, Pong: 104, Info: 105, Error: 106, Emote: 107, Mods: 108, React: 109 } as const;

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
  const w = new Writer(8 + list.length * 23).u8(C2S.Inputs).u8(list.length);
  for (const i of list) {
    const flags =
      (i.forward + 1) | ((i.strafe + 1) << 2) | (i.jump ? 16 : 0) | (i.sneak ? 32 : 0) | (i.sprintKey ? 64 : 0) | (i.attack ? 128 : 0);
    const more = (i.attackHeld ? 1 : 0) | (i.use ? 2 : 0) | (i.swap ? 4 : 0) | (i.potion ? 8 : 0) | (Math.max(0, Math.min(15, i.ahead ?? 0)) << 4);
    w.u32(i.seq).u8(flags).u8(more).u8(i.slot).i8(i.target).f32(i.yaw).f32(i.pitch).u32(Math.max(0, Math.floor(i.viewTick)));
  }
  return w.done();
}

export function readInputs(r: Reader): SeqInput[] {
  const n = Math.min(r.u8(), 16);
  const out: SeqInput[] = [];
  for (let k = 0; k < n && r.left >= 19; k++) {
    const seq = r.u32(), f = r.u8(), m = r.u8(), slot = r.u8(), target = r.i8(), yaw = r.f32(), pitch = r.f32(), viewTick = r.u32();
    out.push({
      seq,
      forward: Math.max(-1, Math.min(1, (f & 3) - 1)),
      strafe: Math.max(-1, Math.min(1, ((f >> 2) & 3) - 1)),
      jump: (f & 16) !== 0,
      sneak: (f & 32) !== 0,
      sprintKey: (f & 64) !== 0,
      attack: (f & 128) !== 0,
      attackHeld: (m & 1) !== 0,
      use: (m & 2) !== 0,
      swap: (m & 4) !== 0,
      potion: (m & 8) !== 0,
      ahead: m >> 4,
      slot: Math.min(5, slot),
      target: target === 0 || target === 1 ? target : -1,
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
  /** The receiving player's state includes stood-in steps the server may undo (net/feed.ts): keep predicting. */
  provisional?: boolean;
  players: PlayerState[];
  projectiles: Projectile[];
  crystals: Crystal[];
}

const USES: UseKind[] = ['none', 'shield', 'bow', 'eat', 'place', 'bucket', 'throw', 'potion', 'crystal'];
const itemIndex = (id: ItemId | null) => Math.max(0, ITEM_LIST.indexOf(id));
const itemAt = (n: number): ItemId | null => ITEM_LIST[n] ?? null;
const u8c = (v: number) => Math.max(0, Math.min(255, Math.round(v)));

function writePlayer(w: Writer, p: PlayerState): void {
  const flags =
    (p.onGround ? 1 : 0) | (p.sneaking ? 2 : 0) | (p.sprinting ? 4 : 0) | (p.alive ? 8 : 0) | (p.hCollision ? 16 : 0) |
    (p.prevForward ? 32 : 0) | (p.sprintServer ? 64 : 0) | (p.sprintSent ? 128 : 0);
  w.f32(p.x).f32(p.y).f32(p.z).f32(p.vx).f32(p.vy).f32(p.vz).f32(p.yaw).f32(p.pitch)
    .u8(flags).u8(p.useOff ? 1 : 0).u8(Math.max(0, KIT_ORDER.indexOf(p.kit))).u8(p.fluid).f32(p.impulseY)
    .f32(p.health).u16(Math.min(65535, p.attackTicker)).u8(p.hurtTime).u8(p.invulnerableTime).f32(p.lastHurt)
    .u8(p.slot).f32(p.fallDistance).u8(p.jumpDelay).u8(p.sprintTrigger).f32(p.swingTick).u16(Math.min(65535, p.voidTicks))
    .i8(p.lastAttacker).u8(u8c(p.protectedTicks));
  for (const s of p.inv) w.u8(itemIndex(s.id)).u8(u8c(s.n));
  w.u8(itemIndex(p.off.id)).u8(u8c(p.off.n)).u8(u8c(p.arrows)).u8(itemIndex(p.heldId))
    .u8(Math.max(0, USES.indexOf(p.using))).u16(Math.min(65535, p.useTicks)).u8(u8c(p.useDelay)).u8(u8c(p.missTime))
    .u8(u8c(p.shieldCd)).u8(u8c(p.windCd)).u8(u8c(p.potionCd)).u8(u8c(p.crystalCd))
    .f32(p.absorption).u8(u8c(p.regenTicks)).u8(u8c(p.natRegen)).u8(u8c(p.stagger))
    .u16(p.mineX + 1).u16(p.mineY + 1).u16(p.mineZ + 1).f32(p.mineProg).u8(u8c(p.mineDelay)).f32(p.moved);
}

function readPlayer(r: Reader): PlayerState {
  const x = r.f32(), y = r.f32(), z = r.f32(), vx = r.f32(), vy = r.f32(), vz = r.f32(), yaw = r.f32(), pitch = r.f32();
  const f = r.u8(), f2 = r.u8();
  const kit = KIT_ORDER[r.u8()] ?? 'sword';
  const fluid = r.u8(), impulseY = r.f32();
  const health = r.f32(), attackTicker = r.u16(), hurtTime = r.u8(), invulnerableTime = r.u8(), lastHurt = r.f32();
  const slot = r.u8(), fallDistance = r.f32(), jumpDelay = r.u8(), sprintTrigger = r.u8(), swingTick = r.f32(), voidTicks = r.u16();
  const lastAttacker = r.i8(), protectedTicks = r.u8();
  const inv: Stack[] = [];
  for (let k = 0; k < 6; k++) inv.push({ id: itemAt(r.u8()), n: r.u8() });
  const off: Stack = { id: itemAt(r.u8()), n: r.u8() };
  const arrows = r.u8(), heldId = itemAt(r.u8()), using = USES[r.u8()] ?? 'none', useTicks = r.u16(), useDelay = r.u8();
  const missTime = r.u8(), shieldCd = r.u8(), windCd = r.u8(), potionCd = r.u8(), crystalCd = r.u8();
  const absorption = r.f32(), regenTicks = r.u8(), natRegen = r.u8(), stagger = r.u8();
  const mineX = r.u16() - 1, mineY = r.u16() - 1, mineZ = r.u16() - 1, mineProg = r.f32(), mineDelay = r.u8(), moved = r.f32();
  return {
    x, y, z, vx, vy, vz, yaw, pitch,
    onGround: (f & 1) !== 0, sneaking: (f & 2) !== 0, sprinting: (f & 4) !== 0, alive: (f & 8) !== 0,
    hCollision: (f & 16) !== 0, prevForward: (f & 32) !== 0, sprintServer: (f & 64) !== 0, sprintSent: (f & 128) !== 0,
    useOff: (f2 & 1) !== 0, kit, armor: KITS[kit].armor, fluid, impulseY,
    health, attackTicker, hurtTime, invulnerableTime, lastHurt, slot, fallDistance, jumpDelay, sprintTrigger,
    swingTick, voidTicks, lastAttacker, lastAttackerTick: 0, protectedTicks,
    inv, off, arrows, heldId, using, useTicks, useDelay, missTime, shieldCd, windCd, potionCd, crystalCd,
    absorption, regenTicks, natRegen, stagger, mineX, mineY, mineZ, mineProg, mineDelay, moved,
  };
}

export function writeSnap(s: Snapshot): ArrayBuffer {
  const w = new Writer(512).u8(S2C.Snap).u32(s.tick).u8(PHASES.indexOf(s.phase) | (s.provisional ? 0x80 : 0)).u16(Math.max(0, s.phaseTicks)).u8(s.round)
    .u8(s.score[0]).u8(s.score[1]).u32(s.ack).u8(s.players.length);
  for (const p of s.players) writePlayer(w, p);
  const pr = s.projectiles.slice(0, 64);
  w.u8(pr.length);
  for (const q of pr) {
    w.u32(q.id).u8((q.kind === 'wind' ? 1 : 0) | (q.stuck ? 2 : 0)).u8(q.owner)
      .f32(q.x).f32(q.y).f32(q.z).f32(q.vx).f32(q.vy).f32(q.vz).u16(Math.min(65535, q.age)).f32(q.dmg);
  }
  const cr = s.crystals.slice(0, 16);
  w.u8(cr.length);
  for (const c of cr) w.u32(c.id).u8(c.owner).f32(c.x).f32(c.y).f32(c.z).u16(Math.max(0, Math.min(65535, c.age)));
  return w.done();
}

export function readSnap(r: Reader): Snapshot {
  const tick = r.u32(), pb = r.u8(), phase = PHASES[pb & 0x7f] ?? 'fight', provisional = (pb & 0x80) !== 0, phaseTicks = r.u16(), round = r.u8();
  const score: [number, number] = [r.u8(), r.u8()];
  const ack = r.u32();
  const n = r.u8();
  const players: PlayerState[] = [];
  for (let k = 0; k < n; k++) players.push(readPlayer(r));
  const projectiles: Projectile[] = [];
  const np = r.u8();
  for (let k = 0; k < np; k++) {
    const id = r.u32(), f = r.u8(), owner = r.u8();
    const x = r.f32(), y = r.f32(), z = r.f32(), vx = r.f32(), vy = r.f32(), vz = r.f32(), age = r.u16(), dmg = r.f32();
    projectiles.push({ id, kind: f & 1 ? 'wind' : 'arrow', stuck: (f & 2) !== 0, owner, x, y, z, vx, vy, vz, age, dmg });
  }
  const crystals: Crystal[] = [];
  const nc = r.u8();
  for (let k = 0; k < nc; k++) {
    const id = r.u32(), owner = r.u8(), x = r.f32(), y = r.f32(), z = r.f32(), age = r.u16();
    crystals.push({ id, owner, x, y, z, age });
  }
  return { tick, phase, phaseTicks, round, score, ack, provisional, players, projectiles, crystals };
}

/** Sent once when a player joins the match socket. */
export interface Welcome {
  /** Your side, or -1 when you are watching. */
  you: number;
  /** A custom duel's rules (sections 16 and 30), the owner's tools in use, and how many are watching. */
  rules?: DuelRules;
  mods?: ModsMsg;
  watchers?: number;
  /** The custom lobby this duel was started from. */
  code?: string;
  phase?: Phase;
  score?: [number, number];
  matchId: string;
  map: string;
  /** Each player's kit (a mixed queue can pair two different kits). */
  kits: [KitId, KitId];
  tick: number;
  /** Blocks and water that differ from the map as built (for a player joining mid-round). */
  world: [number, number, number, number, number][];
  players: { name: string; nick: string; skin: string; gear?: string; bot: boolean; connected: boolean }[];
  region: string;
}

/** Sent when the match ends: the result screen's data. */
export interface MatchResult {
  winner: number;
  score: [number, number];
  forfeit: boolean;
  stats: {
    swings: number; hits: number; damageDealt: number; damageTaken: number; crits: number; sprintHits: number;
    longestCombo: number; roundsWon: number; blocked: number;
    /** Since 2026-12-22: shields knocked down, mace smashes, arrow and crystal hits. */
    broken?: number; smashes?: number; arrows?: number; blasts?: number;
  }[];
  durationS: number;
}

export interface InfoMsg {
  kind: 'opponentLeft' | 'opponentBack' | 'result' | 'rematch' | 'closing' | 'reconnecting' | 'watchers';
  /** With opponentLeft and opponentBack, for people watching: which player. With watchers: how many there are. */
  p?: number;
  n?: number;
  graceS?: number;
  result?: MatchResult;
  votes?: [boolean, boolean];
  next?: string; // new match id after both vote rematch
}

/** The owner's tools in this duel: what is on, whether any was used (it then counts for nobody's record), and who. */
export interface ModsMsg { mods: Mods; used: boolean; by: string }

/** An emote (section 21), sent as { id } and passed on to the other player as { p, id }. Drawing only: the duel
 *  never sees it. The server passes on known, unlocked emotes, at most one per EMOTE_GAP_MS. */
export interface EmoteMsg {
  p: number;
  id: string;
}
export const EMOTE_GAP_MS = 2000;
