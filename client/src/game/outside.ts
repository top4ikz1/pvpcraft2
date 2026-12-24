/**
 * The players of a match seen from outside (watching, sections 19, 28 and 34): their characters, footsteps, item and hit
 * sounds, hit particles, trails, kill effects and emotes. The duel screen draws the same things from one player's eyes;
 * here nobody is "me". While you look through one player's eyes, that player's own character is hidden and hits on
 * them put nothing in front of the camera, as in their own game.
 */
import * as THREE from 'three';
import { engine } from './engine.ts';
import { PlayerModel } from './player-model.ts';
import { EMOTE_SECONDS } from './poses.ts';
import { Recorder, type Snap } from './replay.ts';
import type { Effects } from './effects.ts';
import type { Host, Pose } from './hosts.ts';
import { settings } from '../core/settings.ts';
import { sound, type SoundName } from '../core/sound.ts';
import { LANDS, kitFx } from './kit-fx.ts';
import { effectLook, gearOf } from '../../../shared/src/cosmetics/gear.ts';
import { KITS, SHIELD, type UseKind } from '../../../shared/src/config/game.ts';
import type { DuelEvent } from '../../../shared/src/sim/duel.ts';

const D = Math.PI / 180;

interface Seat { skin: string; x: number; y: number; z: number; walk: number; next: number; using: UseKind; ticks: number; act: { id: string; at: number } | null }

export class Outside {
  readonly models: PlayerModel[];
  /** The last seconds as drawn, for the final kill. */
  readonly rec = new Recorder();
  /** Whose eyes the camera is in (their character is not drawn), or -1. */
  inside = -1;
  /** How each player was drawn last. */
  readonly pose: Pose[];
  private side: Seat[];
  private age = 0;
  private right = new THREE.Vector3();

  constructor(private host: Host, private fx: Effects, private cam: THREE.PerspectiveCamera) {
    this.models = host.who.map((w) => new PlayerModel(w.skin, null, false, true));
    for (const m of this.models) engine.dynamic.add(m.root, m.shadow);
    this.models.forEach((_, i) => this.dress(i));
    this.pose = host.who.map((_, i) => host.pose(i));
    this.side = host.who.map((w, i) => ({ skin: w.skin, x: this.pose[i]!.x, y: this.pose[i]!.y, z: this.pose[i]!.z, walk: 0, next: 1, using: 'none' as UseKind, ticks: 0, act: null }));
  }

  /** Shoulders and blocks in the team's color, where teams have one. */
  private dress(i: number): void {
    this.models[i]!.setTeam(this.host.duel.sides[i]!, !!this.host.duel.goal);
  }

  /** Names and skins came from the server, or changed. */
  setWho(): void {
    this.side.forEach((x, i) => {
      const s = this.host.who[i]?.skin;
      this.dress(i);
      if (!s || s === x.skin) return;
      x.skin = s;
      this.models[i]!.setSkin(s);
    });
  }

  emote(p: number, id: string): void {
    this.side[p]!.act = { id, at: performance.now() };
  }

  at(name: SoundName, x: number, y: number, z: number, vol = 1, cat: 'combat' | 'steps' = 'combat'): void {
    const c = this.cam.position, dx = x - c.x, dy = y - c.y, dz = z - c.z, dist = Math.hypot(dx, dy, dz);
    this.right.setFromMatrixColumn(this.cam.matrixWorld, 0);
    const pan = dist > 0.5 ? (dx * this.right.x + dz * this.right.z) / Math.max(1, dist) : 0;
    sound.play(name, cat, { vol: vol * Math.max(0.15, 1 - dist / 24), pan: Math.max(-0.8, Math.min(0.8, pan)), rate: 0.95 + Math.random() * 0.1 });
  }

  private ground(x: number, y: number, z: number): number {
    const w = this.host.duel.world;
    for (let yy = Math.floor(y); yy > Math.floor(y) - 8; yy--) if (w.solid(Math.floor(x), yy - 1, Math.floor(z))) return yy;
    return -99;
  }

  /** The arc of a swing in front of a player, from upper right to lower left. */
  private arc(o: Pose): [number, number, number][] {
    const r = o.yaw * D, fx = -Math.sin(r), fz = Math.cos(r), rx = -Math.cos(r), rz = -Math.sin(r);
    const y = o.y + (o.sneaking ? 1.27 : 1.62), dip = -Math.sin(o.pitch * D) * 0.9;
    return Array.from({ length: 9 }, (_, i) => {
      const t = i / 8, a = 0.95 - 1.7 * t;
      return [o.x + (fx * Math.cos(a) + rx * Math.sin(a)) * 0.95, y + 0.32 - 0.8 * t + dip, o.z + (fz * Math.cos(a) + rz * Math.sin(a)) * 0.95];
    });
  }

  private use(i: number, o: Pose): void {
    const st = this.side[i]!;
    if (o.using === 'bow' && st.using !== 'bow') this.at('bow-draw', o.x, o.y + 1.5, o.z, 0.7);
    if (o.using === 'shield' && o.useTicks >= SHIELD.raiseTicks && !(st.using === 'shield' && st.ticks >= SHIELD.raiseTicks)) this.at('shield-up', o.x, o.y + 1.5, o.z, 0.6);
    if (o.using === 'eat' && o.useTicks !== st.ticks && o.useTicks >= 7 && o.useTicks % 4 === 0) {
      this.at('eat', o.x, o.y + 1.5, o.z, 0.7);
      this.fx.crumbs(o.x, o.y + 1.5, o.z);
    }
    st.using = o.using;
    st.ticks = o.useTicks;
  }

  /** Once per frame, after the camera has its place. */
  frame(dt: number): void {
    this.age += dt * 20;
    const ticks = Math.max(0.001, dt * 20);
    for (let i = 0; i < this.models.length; i++) {
      const o = this.host.pose(i), s = this.side[i]!, m = this.models[i]!;
      this.pose[i] = o;
      const moved = Math.hypot(o.x - s.x, o.z - s.z);
      m.walk(Math.min(1, moved / ticks), ticks);
      if (o.onGround && o.alive) {
        s.walk += Math.min(1, moved) * 0.6;
        if (s.walk > s.next && moved > 0.001) {
          s.next = Math.floor(s.walk) + 1;
          if (!o.sneaking) this.at(`step${Math.floor(Math.random() * 6)}` as SoundName, o.x, o.y, o.z, 0.5, 'steps');
        }
      }
      s.x = o.x;
      s.y = o.y;
      s.z = o.z;
      const ground = this.ground(o.x, o.y, o.z);
      m.setGear(this.host.who[i]!.gear);
      m.setItems(o.main, o.off);
      let act: { id: string; t: number } | null = null;
      if (s.act) {
        const t = (performance.now() - s.act.at) / 1000;
        if (t > EMOTE_SECONDS || !o.alive || o.swing > 0 || o.using !== 'none') s.act = null;
        else act = { id: s.act.id, t };
      }
      m.update({ x: o.x, y: o.y, z: o.z, yaw: o.yaw, pitch: o.pitch, moving: moved > 0.001, attack: o.swing, crouch: o.sneaking, age: this.age, hurt: o.hurtTime / 10, dead: !o.alive, dt, groundY: ground, visible: this.inside !== i, using: o.using, useOff: o.useOff, useTicks: o.useTicks, act });
      if (!o.alive && settings.s.killShatter && this.inside !== i && !m.shattered && m.deathTicks >= 13.5) {
        this.fx.shatter(m.shatterBits(56), o.x, o.z, ground);
        m.shattered = true;
      }
      this.use(i, o);
    }
    this.rec.push(performance.now(), this.models.map((_, i) => this.snap(i)));
  }

  private snap(i: number): Snap {
    const p = this.pose[i]!;
    return { x: p.x, y: p.y, z: p.z, yaw: p.yaw, pitch: p.pitch, sneaking: p.sneaking, alive: p.alive, main: p.main, off: p.off, using: p.using, useOff: p.useOff, useTicks: p.useTicks };
  }

  /** Sounds and effects of what happened. Rounds, the countdown and the end are the screen's own business. */
  event(e: DuelEvent): void {
    if (kitFx(e, (n, x, y, z, vol) => this.at(n, x, y, z, vol), this.fx)) return;
    const crumb: [number, number, number] = this.host.beds || KITS[this.host.kit].hotbar.some((s) => s?.[0] === 'wool') ? [0.85, 0.86, 0.9] : [0.66, 0.52, 0.32];
    const { fx, host } = this, near = (x: number, y: number, z: number) => Math.hypot(this.cam.position.x - x, this.cam.position.y - y, this.cam.position.z - z);
    switch (e.t) {
      case 'swing': {
        const o = host.pose(e.p);
        this.rec.mark({ t: performance.now(), kind: 'swing', p: e.p });
        this.at(Math.random() < 0.5 ? 'swing1' : 'swing2', o.x, o.y + 1.4, o.z, 0.55);
        const tr = effectLook(gearOf(host.who[e.p]!.gear), 'trail');
        if (!tr.startsWith('none') && e.p !== this.inside) fx.trailArc(tr, this.arc(o), 1);
        break;
      }
      case 'hit': {
        const strong = e.crit || e.sprint || e.smash, a = host.pose(e.a), v = host.pose(e.v);
        this.rec.mark({ t: performance.now(), kind: 'hit', a: e.a, v: e.v, x: e.x, y: e.y, z: e.z, dmg: e.dmg, crit: !!e.crit, strong: !!strong });
        this.at(strong ? 'hit-strong' : 'hit', e.x, e.y, e.z, 0.9);
        if (e.crit) this.at('crit', e.x, e.y, e.z, 0.8);
        if (e.smash) {
          this.at('smash', e.x, e.y, e.z);
          fx.shockwave(v.x, v.y, v.z, e.dmg >= 9);
        }
        if (e.ranged && LANDS.includes(e.weapon)) this.at('arrow-land', e.x, e.y, e.z, 0.6);
        if (e.v !== this.inside) {
          this.models[e.v]!.struck(v.x - a.x, v.z - a.z);
          if (settings.s.hitPunch) fx.punch(e.x, e.y, e.z, v.x - a.x, v.z - a.z, !!strong);
          fx.hitFx(effectLook(gearOf(host.who[e.a]!.gear), 'hitfx'), e.x, e.y, e.z, e.dmg);
          if (strong) fx.impact(e.x, e.y, e.z, !!e.crit);
          if (e.crit) fx.crit(e.x, e.y, e.z);
          if (e.dmg > 0) fx.number(e.x, e.y + 0.4, e.z, e.dmg, e.crit, true); // in Sumo a hit only pushes
        }
        if (e.sweep) fx.sweep(a.x, a.y + 1.0, a.z, a.yaw);
        break;
      }
      case 'env': {
        const o = host.pose(e.p);
        this.at('hurt', o.x, o.y + 1, o.z, 0.6);
        break;
      }
      case 'block':
        this.at(e.disabled ? 'shield-break' : 'block', e.x, e.y, e.z, 0.95);
        if (e.disabled) fx.shieldBreak(e.x, e.y, e.z);
        else fx.shieldBlock(e.x, e.y, e.z);
        break;
      case 'heal': {
        if (e.cause === 'regen') break;
        const o = host.pose(e.p);
        fx.heal(o.x, o.y, o.z);
        this.at('heal', o.x, o.y + 1, o.z, 0.6);
        break;
      }
      case 'use':
        switch (e.what) {
          case 'shoot': this.at('bow-shoot', e.x, e.y, e.z, 0.9); break;
          case 'wind': case 'pearl': this.at('throw', e.x, e.y, e.z, 0.8); break;
          case 'landed': this.at('stagger', e.x, e.y, e.z, 0.9); fx.poof(e.x, e.y, e.z); break;
          case 'tnt': this.at('place', e.x, e.y, e.z, 0.9); break;
          case 'pad': this.at('wind-burst', e.x, e.y, e.z, 0.5); fx.windBurst(e.x, e.y, e.z); break;
          case 'potion': this.at('potion', e.x, e.y, e.z, 0.9); fx.splash(e.x, e.y, e.z); break;
          case 'eat': this.at('eat', e.x, e.y, e.z, 0.8); fx.crumbs(e.x, e.y, e.z); break;
          case 'place': this.at('place', e.x, e.y, e.z, 0.8); fx.bits(e.x, e.y, e.z, crumb, 6); break;
          case 'break': this.at('break', e.x, e.y, e.z, 0.8); fx.bits(e.x, e.y, e.z, crumb, 16); break;
          case 'bucket': this.at('bucket', e.x, e.y, e.z, 0.9); fx.water(e.x, e.y, e.z); break;
          case 'crystal': this.at('crystal-place', e.x, e.y, e.z, 0.9); break;
          case 'stagger': this.at('stagger', e.x, e.y, e.z, 0.9); fx.stagger(e.x, e.y, e.z); break;
        }
        break;
      case 'burst':
        if (e.kind === 'wind') {
          this.at('wind-burst', e.x, e.y, e.z, 0.9);
          fx.windBurst(e.x, e.y, e.z);
        } else {
          this.at('explosion', e.x, e.y, e.z);
          fx.explosion(e.x, e.y, e.z);
          const d = near(e.x, e.y, e.z);
          if (d < 12) fx.kick((1 - d / 12) * 0.6);
        }
        break;
      case 'blocks':
        if (e.whole) host.onWorld();
        engine.worldChanged(e.list.map(([x, y, z]) => [x, y, z] as [number, number, number]));
        break;
      case 'back': {
        const o = host.duel.players[e.p]!;
        fx.heal(o.x, o.y, o.z);
        break;
      }
      case 'flag': {
        if (e.what !== 'captured') break;
        const o = host.pose(e.p);
        this.rec.mark({ t: performance.now(), kind: 'flag', p: e.p, x: o.x, y: o.y, z: o.z });
        fx.killFx(effectLook(gearOf(host.who[e.p]!.gear), 'kill'), o.x, o.y + 1, o.z);
        break;
      }
      case 'bed': {
        const b = host.duel.goal?.bases[e.side]?.bed;
        if (!b) break;
        this.at('break', b.x + 0.5, b.y + 0.5, b.z + 0.5);
        fx.poof(b.x + 0.5, b.y, b.z + 0.5);
        break;
      }
      case 'gem':
        this.at('heal', e.x, e.y + 1, e.z, 0.4);
        break;
      case 'pick':
        this.at('heal', e.x, e.y + 1, e.z, 0.5);
        fx.heal(e.x, e.y, e.z);
        break;
      case 'death': {
        const o = host.pose(e.p);
        this.at('death', o.x, o.y + 1, o.z);
        fx.poof(o.x, o.y, o.z);
        const by = e.by >= 0 && e.by !== e.p ? e.by : host.crowd ? -1 : 1 - e.p;
        if (by >= 0) fx.killFx(effectLook(gearOf(host.who[by]!.gear), 'kill'), o.x, o.y, o.z);
        this.rec.mark({ t: performance.now(), kind: 'death', p: e.p, by: e.by, x: o.x, y: o.y, z: o.z });
        break;
      }
    }
  }

  dispose(): void {
    for (const m of this.models) {
      engine.dynamic.remove(m.root, m.shadow);
      m.dispose();
    }
  }
}
