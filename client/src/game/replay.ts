/**
 * Final kill (section 21: "about 3 seconds of slow-motion replay, then a short victory pose scene. Both skippable;
 * total under 6 seconds"; section 24: "Slow motion never changes the live simulation"). Drawing only: the match
 * records where both players were drawn, and the replay plays those positions back slowly from a film camera. The
 * simulation and the server never see any of it.
 */
import * as THREE from 'three';
import { engine } from './engine.ts';
import { PlayerModel } from './player-model.ts';
import { POSE_SECONDS } from './poses.ts';
import { effectLook, gearOf } from '../../../shared/src/cosmetics/gear.ts';
import { settings } from '../core/settings.ts';
import type { Effects } from './effects.ts';
import type { ItemId, UseKind } from '../../../shared/src/config/game.ts';

/** One player as drawn at one moment. */
export interface Snap {
  x: number; y: number; z: number; yaw: number; pitch: number;
  sneaking: boolean; alive: boolean; main: ItemId | null; off: ItemId | null; using: UseKind; useOff: boolean; useTicks: number;
}

export type Mark =
  | { t: number; kind: 'swing'; p: number }
  | { t: number; kind: 'hit'; a: number; v: number; x: number; y: number; z: number; dmg: number; crit: boolean; strong: boolean }
  | { t: number; kind: 'death'; p: number; x: number; y: number; z: number };

const KEEP_MS = 6000;

/** The last few seconds of the match as drawn (positions every frame, swings, hits and deaths). */
export class Recorder {
  private frames: { t: number; p: [Snap, Snap] }[] = [];
  marks: Mark[] = [];

  push(t: number, a: Snap, b: Snap): void {
    this.frames.push({ t, p: [a, b] });
    while (this.frames.length > 2 && this.frames[0]!.t < t - KEEP_MS) this.frames.shift();
  }

  mark(m: Mark): void {
    this.marks.push(m);
    while (this.marks.length && this.marks[0]!.t < m.t - KEEP_MS) this.marks.shift();
  }

  /** When the last player fell, if within the kept time. */
  lastDeath(): Extract<Mark, { kind: 'death' }> | null {
    for (let i = this.marks.length - 1; i >= 0; i--) {
      const m = this.marks[i]!;
      if (m.kind === 'death') return m;
    }
    return null;
  }

  get first(): number {
    return this.frames[0]?.t ?? 0;
  }

  /** Player i at time t, between the two recorded frames around it. */
  at(t: number, i: number): Snap | null {
    const f = this.frames;
    if (!f.length) return null;
    let k = f.findIndex((x) => x.t >= t);
    if (k < 0) return f[f.length - 1]!.p[i]!;
    if (k === 0) return f[0]!.p[i]!;
    const a = f[k - 1]!, b = f[k]!;
    const w = (t - a.t) / Math.max(1, b.t - a.t);
    const p = a.p[i]!, q = b.p[i]!;
    const dy = ((q.yaw - p.yaw + 540) % 360) - 180;
    return { ...p, x: p.x + (q.x - p.x) * w, y: p.y + (q.y - p.y) * w, z: p.z + (q.z - p.z) * w, yaw: p.yaw + dy * w, pitch: p.pitch + (q.pitch - p.pitch) * w };
  }
}

export interface FinalKillOpts {
  rec: Recorder;
  /** Skin and gear of both players. */
  who: [{ skin: string; gear: string }, { skin: string; gear: string }];
  me: number;
  winner: number;
  fx: Effects;
  camera: THREE.PerspectiveCamera;
  /** The opponent's model, already in the world (the replay drives it, then hands it back). */
  oppModel: PlayerModel;
  /** 0..1 from the Final-kill slow motion slider; 0 skips the replay and goes straight to the pose. */
  slow: number;
  /** Reduce motion: the camera holds still. */
  still: boolean;
  /** My accent color for my own hit particles, as in the match. */
  accent?: string;
  /** Is this block solid (keeps the film camera out of walls). */
  solid: (x: number, y: number, z: number) => boolean;
  /** The replay ended and the pose scene starts. */
  onPose: () => void;
  /** A hit or the fall replays (for its sound, pitched down by rate). */
  onMark: (m: Mark, rate: number) => void;
  onEnd: () => void;
}

/** Playback seconds of the replay and of the pose scene (3 + 2.2 = 5.2 s, under the 6 s the spec allows). */
export const REPLAY_SECONDS = 3;

/** Play the replay, then the winner's pose. Returns skip(). */
export function playFinalKill(o: FinalKillOpts): { skip: () => void } {
  const death = o.rec.lastDeath();
  const mine = new PlayerModel(o.who[o.me]!.skin, null, true);
  mine.setGear(o.who[o.me]!.gear);
  engine.dynamic.add(mine.root, mine.shadow);
  const models: [PlayerModel, PlayerModel] = o.me === 0 ? [mine, o.oppModel] : [o.oppModel, mine];
  // Slow motion: at the slider's top the replay runs at 0.35 of real speed (3 s show about 1 s of the fight).
  const speed = 1 - 0.65 * Math.max(0, Math.min(1, o.slow));
  const cover = REPLAY_SECONDS * speed * 1000;
  const doReplay = !!death && o.slow > 0;
  const t0 = death ? Math.max(o.rec.first, death.t - cover * 0.8) : 0;
  let phase: 'replay' | 'pose' | 'done' = doReplay ? 'replay' : 'pose';
  let tp = 0; // seconds into the current phase
  let tRec = t0;
  const fired = new Set<Mark>();
  let age = 0;
  const last: { x: number; z: number }[] = [{ x: 0, z: 0 }, { x: 0, z: 0 }];
  const D = Math.PI / 180;
  // The film camera circles the middle of the two players (smoothed), far enough out to keep both in the picture.
  const centre = new THREE.Vector3();
  const aim = new THREE.Vector3();
  const look = new THREE.Vector3();
  let spread = 2;
  let orbit0 = 0;
  const middle = (t: number) => {
    const p = o.rec.at(t, 0), q = o.rec.at(t, 1);
    if (!p || !q) return;
    aim.set((p.x + q.x) / 2, Math.min(p.y, q.y), (p.z + q.z) / 2);
    spread = Math.hypot(p.x - q.x, p.z - q.z);
  };
  if (death) {
    middle(t0);
    centre.copy(aim);
    const w = o.rec.at(death.t, o.winner);
    // Start side-on to the line between the two players, so both are in the picture.
    orbit0 = w ? Math.atan2(w.x - death.x, w.z - death.z) + Math.PI / 2 : 0;
  }

  /** How far the camera can sit from (x, y, z) along (dx, dz) before a block is in the way, up to max. */
  const clear = (x: number, y: number, z: number, dx: number, dz: number, max: number): number => {
    for (let d = 0.5; d <= max; d += 0.25) {
      if (o.solid(Math.floor(x + dx * d), Math.floor(y), Math.floor(z + dz * d))) return Math.max(1.2, d - 0.45);
    }
    return max;
  };

  const drive = (i: number, t: number, dt: number) => {
    const s = o.rec.at(t, i);
    const m = models[i]!;
    if (!s) return;
    let attack = 0, hurt = 0;
    for (const k of o.rec.marks) {
      if (k.t > t) break;
      if (k.kind === 'swing' && k.p === i && t - k.t < 300) attack = (t - k.t) / 300;
      if (k.kind === 'hit' && k.v === i && t - k.t < 500) hurt = 1 - (t - k.t) / 500;
    }
    const ticks = Math.max(0.001, dt * 20);
    const moved = Math.hypot(s.x - last[i]!.x, s.z - last[i]!.z);
    last[i] = { x: s.x, z: s.z };
    m.walk(Math.min(1, moved / ticks), ticks);
    m.setItems(s.main, s.off);
    m.bodyYaw = s.yaw;
    m.update({ x: s.x, y: s.y, z: s.z, yaw: s.yaw, pitch: s.pitch, moving: moved > 0.001, attack, crouch: s.sneaking, age, hurt, dead: !s.alive, dt, groundY: s.y, visible: true, using: s.using, useOff: s.useOff, useTicks: s.useTicks });
    // Kill shatter, slowed with the replay.
    if (!s.alive && settings.s.killShatter && !m.shattered && m.deathTicks >= 13.5) {
      o.fx.shatter(m.shatterBits(56), s.x, s.z, s.y);
      m.shattered = true;
    }
  };

  const startPose = () => {
    phase = 'pose';
    tp = 0;
    o.onPose();
  };

  const off = engine.on((dt) => {
    age += dt * 20;
    tp += dt;
    if (phase === 'replay') {
      const dRec = dt * speed * 1000;
      tRec += dRec;
      for (let i = 0; i < 2; i++) drive(i, tRec, dt * speed);
      // Hits and the fall happen again, slowed: particles at the replay's pace, sounds pitched down.
      for (const k of o.rec.marks) {
        if (k.t <= t0 || k.t > tRec || fired.has(k)) continue;
        fired.add(k);
        if (k.kind === 'hit') {
          // Hit reactions and Stronger hits, as in the match.
          const a = o.rec.at(k.t, k.a), v = o.rec.at(k.t, k.v);
          if (a && v) {
            models[k.v]!.struck(v.x - a.x, v.z - a.z);
            if (settings.s.hitPunch) o.fx.punch(k.x, k.y, k.z, v.x - a.x, v.z - a.z, k.strong);
          }
          o.fx.hitFx(effectLook(gearOf(o.who[k.a]!.gear), 'hitfx'), k.x, k.y, k.z, k.dmg, k.a === o.me ? o.accent : undefined);
          if (k.strong) o.fx.impact(k.x, k.y, k.z, k.crit);
          if (k.crit) o.fx.crit(k.x, k.y, k.z);
          o.onMark(k, 0.55 + 0.45 * speed);
        } else if (k.kind === 'death') {
          o.fx.poof(k.x, k.y, k.z);
          o.fx.killFx(effectLook(gearOf(o.who[1 - k.p]!.gear), 'kill'), k.x, k.y, k.z);
          o.onMark(k, 0.55 + 0.45 * speed);
        }
      }
      o.fx.frame(dt * speed, o.camera);
      middle(tRec);
      centre.lerp(aim, 1 - Math.exp(-dt * 3));
      const a = orbit0 + (o.still ? 0 : (tp / REPLAY_SECONDS) * 28 * D);
      const far = Math.min(8, Math.max(4.4, 3 + spread * 0.9)) - (o.still ? 0 : tp * 0.2);
      const r = clear(centre.x, centre.y + 1.9, centre.z, Math.sin(a), Math.cos(a), far);
      o.camera.position.set(centre.x + Math.sin(a) * r, centre.y + 1.9, centre.z + Math.cos(a) * r);
      look.set(centre.x, centre.y + 0.9, centre.z);
      o.camera.lookAt(look);
      if (tp >= REPLAY_SECONDS) startPose();
    } else if (phase === 'pose') {
      // The winner stands where they were and strikes their victory pose; the camera faces them.
      const w = o.winner;
      const s = (death && o.rec.at(death.t, w)) || o.rec.at(Number.MAX_SAFE_INTEGER, w);
      const m = models[w]!;
      const loser = models[1 - w]!;
      loser.root.visible = loser.shadow.visible = false;
      if (s) {
        const yaw = s.yaw;
        m.setItems(s.main, s.off);
        m.bodyYaw = yaw;
        m.update({ x: s.x, y: s.y, z: s.z, yaw, pitch: 0, moving: false, attack: 0, crouch: false, age, hurt: 0, dead: false, dt, groundY: s.y, visible: true, act: { id: gearOf(o.who[w]!.gear).pose, t: tp } });
        const fx0 = -Math.sin(yaw * D), fz0 = Math.cos(yaw * D);
        const side = o.still ? 0 : 0.35 * Math.sin(tp * 0.5);
        const dx = fx0 * 4.2 + fz0 * side, dz = fz0 * 4.2 - fx0 * side, len = Math.hypot(dx, dz);
        const r = clear(s.x, s.y + 1.3, s.z, dx / len, dz / len, len);
        o.camera.position.set(s.x + (dx / len) * r, s.y + 1.3, s.z + (dz / len) * r);
        look.set(s.x, s.y + 1.5, s.z);
        o.camera.lookAt(look);
      }
      o.fx.frame(dt, o.camera);
      if (tp >= POSE_SECONDS) end();
    }
  });

  const end = () => {
    if (phase === 'done') return;
    phase = 'done';
    off();
    engine.dynamic.remove(mine.root, mine.shadow);
    mine.dispose();
    o.oppModel.root.visible = o.oppModel.shadow.visible = true;
    o.onEnd();
  };

  if (!doReplay) startPose();
  return { skip: end };
}
