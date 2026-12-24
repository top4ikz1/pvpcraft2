/**
 * What the owner's tools draw (spec section 42, mod-tools.ts switches them): hitboxes, the server's own positions, the
 * reach line, knockback arrows, rain and snow in the world; the hit breakdown, the hit log, the bot's plan and the net
 * graph beside it. Only on the owner's own screen, and nothing here is made before a tool asks for it.
 */
import * as THREE from 'three';
import { clear, h } from '../core/dom.ts';
import { crystalBox, type DuelEvent, type HitParts } from '../../../shared/src/sim/duel.ts';
import { BODY, weaponStats } from '../../../shared/src/config/game.ts';
import { boxAt, eyeHeight, lookVector } from '../../../shared/src/sim/physics.ts';
import { pointBoxDistance, rayBox } from '../../../shared/src/sim/ray.ts';
import { mainItem } from '../../../shared/src/sim/state.ts';
import { engine } from './engine.ts';
import { LocalHost, OnlineHost, type Host } from './hosts.ts';
import { PlayerModel } from './player-model.ts';

type Hit = Extract<DuelEvent, { t: 'hit' }>;
type V3 = [number, number, number];

/** What is switched on; the tools own it, this only reads it. */
export interface Shown {
  hitboxes: boolean; ghosts: boolean; reach: boolean; arrows: boolean; lab: boolean; hitlog: boolean; plan: boolean; netgraph: boolean;
  weather: 'clear' | 'rain' | 'snow';
}

const CUBE: number[] = (() => {
  const p: V3[] = [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1], [0, 1, 0], [1, 1, 0], [1, 1, 1], [0, 1, 1]];
  return [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]].flatMap(([a, b]) => [...p[a!]!, ...p[b!]!]);
})();

/** Colored lines, filled again every frame. */
class Lines {
  private geo = new THREE.BufferGeometry();
  private pos: Float32Array;
  private col: Float32Array;
  private n = 0;
  readonly mesh: THREE.LineSegments;
  constructor(private max: number) {
    this.pos = new Float32Array(max * 6);
    this.col = new Float32Array(max * 6);
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.geo.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    this.mesh = new THREE.LineSegments(this.geo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthTest: false, fog: false }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 50;
  }
  begin(): void {
    this.n = 0;
  }
  line(a: readonly number[], b: readonly number[], hex: number): void {
    if (this.n >= this.max) return;
    const i = this.n++ * 6, c = [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255];
    for (let k = 0; k < 3; k++) {
      this.pos[i + k] = a[k]!;
      this.pos[i + 3 + k] = b[k]!;
      this.col[i + k] = this.col[i + 3 + k] = c[k]!;
    }
  }
  box(b: { x0: number; y0: number; z0: number; x1: number; y1: number; z1: number }, hex: number): void {
    const at = (k: number): V3 => [b.x0 + (b.x1 - b.x0) * CUBE[k]!, b.y0 + (b.y1 - b.y0) * CUBE[k + 1]!, b.z0 + (b.z1 - b.z0) * CUBE[k + 2]!];
    for (let k = 0; k < CUBE.length; k += 6) this.line(at(k), at(k + 3), hex);
  }
  end(): void {
    this.geo.setDrawRange(0, this.n * 2);
    (this.geo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    (this.geo.getAttribute('color') as THREE.BufferAttribute).needsUpdate = true;
  }
  dispose(): void {
    this.geo.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}

/** Rain or snow around the camera, ending where the first block under the sky is. Drawing only. */
class Weather {
  private n: number;
  private d: Float32Array;
  private geo = new THREE.BufferGeometry();
  readonly obj: THREE.LineSegments | THREE.Points;
  constructor(readonly kind: 'rain' | 'snow', private ground: (x: number, z: number) => number) {
    this.n = kind === 'rain' ? 900 : 1100;
    this.d = new Float32Array(this.n * 4);
    this.geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.n * (kind === 'rain' ? 6 : 3)), 3));
    this.obj = kind === 'rain'
      ? new THREE.LineSegments(this.geo, new THREE.LineBasicMaterial({ color: 0x9fc4ff, transparent: true, opacity: 0.5 }))
      : new THREE.Points(this.geo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.075, transparent: true, opacity: 0.92 }));
    this.obj.frustumCulled = false;
  }
  private again(i: number, c: THREE.Vector3, anywhere: boolean): void {
    const k = i * 4, x = c.x + (Math.random() - 0.5) * 30, z = c.z + (Math.random() - 0.5) * 30, g = this.ground(x, z), top = Math.max(c.y + 11, g + 1);
    this.d[k] = x;
    this.d[k + 1] = anywhere ? g + Math.random() * (top - g) : top + Math.random() * 2;
    this.d[k + 2] = z;
    this.d[k + 3] = g;
  }
  private made = false;
  frame(dt: number, c: THREE.Vector3): void {
    const p = this.geo.getAttribute('position') as THREE.BufferAttribute, a = p.array as Float32Array, rain = this.kind === 'rain', fall = (rain ? 24 : 2.4) * dt, t = performance.now() / 1000;
    for (let i = 0; i < this.n; i++) {
      const k = i * 4;
      if (!this.made) this.again(i, c, true);
      this.d[k + 1]! -= fall * (0.85 + (i % 7) * 0.05);
      if (this.d[k + 1]! < Math.max(this.d[k + 3]!, c.y - 16) || Math.abs(this.d[k]! - c.x) > 16 || Math.abs(this.d[k + 2]! - c.z) > 16) this.again(i, c, Math.abs(this.d[k]! - c.x) > 16 || Math.abs(this.d[k + 2]! - c.z) > 16);
      const x = this.d[k]! + (rain ? 0 : Math.sin(t * 0.9 + i) * 0.35), y = this.d[k + 1]!, z = this.d[k + 2]! + (rain ? 0 : Math.cos(t * 0.7 + i * 2) * 0.35);
      if (rain) a.set([x, y, z, x + 0.03, y + 0.62, z], i * 6);
      else a.set([x, y, z], i * 3);
    }
    this.made = true;
    p.needsUpdate = true;
  }
  dispose(): void {
    this.geo.dispose();
    (this.obj.material as THREE.Material).dispose();
  }
}

const f1 = (n: number) => (Math.round(n * 10) / 10).toString(), f2 = (n: number) => (Math.round(n * 100) / 100).toString();
/** The steps of one hit, only those that changed something. */
export function hitSteps(e: Hit, p: HitParts): [string, string][] {
  const rows: [string, string][] = [[e.weapon, f1(p.base)]];
  if (!e.ranged) rows.push([`Charge ${Math.round(p.charge * 100)}%`, f1(p.charged)]);
  if (p.crit) rows.push(['Critical hit', `+${f1(p.crit)}`]);
  if (p.smash) rows.push(['Mace smash', `+${f1(p.smash)}`]);
  if (p.spear) rows.push([p.spear > 0 ? 'Spear on the run' : 'Spear too close', `${p.spear > 0 ? '+' : ''}${f1(p.spear)}`]);
  if (p.rules !== 1) rows.push(['Lobby rules', `x${f2(p.rules)}`]);
  if (p.late) rows.push(['Hit again too soon', `-${f1(p.late)}`]);
  if (p.armor) rows.push(['Armor', `-${Math.round(p.armor * 100)}%`]);
  if (p.capped) rows.push(['Biggest hit allowed', 'capped']);
  if (p.tools !== 1) rows.push(['Your damage tool', `x${f2(p.tools)}`]);
  if (p.soak) rows.push(['Golden hearts took', f1(p.soak)]);
  return rows;
}

export class ModView {
  private group = new THREE.Group();
  private lines = new Lines(420);
  private weather: Weather | null = null;
  private pushes: { at: V3; v: V3; until: number }[] = [];
  /** The boxes at the right of the screen. */
  private dock = h('div', { class: 'mdock' });
  private labEl = h('div', { class: 'mlab' });
  private logEl = h('div', { class: 'mhlog' });
  private netEl = h('div', { class: 'mnet' });
  private reachEl = h('div', { class: 'mreach' });
  private planEl = h('div', { class: 'mplan' });
  private swings: { t: number; saw: string; did: boolean; ms: number; server: string }[] = [];
  private early = { server: '', t: -1e9 };
  private hits: { e: Hit; n: number }[] = [];
  private hitNo = 0;
  private body: PlayerModel | null = null;
  private bodyAt = { x: 0, z: 0 };
  private age = 0;

  constructor(private host: Host, private cam: THREE.PerspectiveCamera, root: HTMLElement, private on: Shown, private watching: boolean) {
    this.group.add(this.lines.mesh);
    engine.dynamic.add(this.group);
    this.dock.append(this.netEl, this.labEl, this.logEl);
    root.append(this.dock, this.reachEl, this.planEl);
  }

  /** The switches changed: put away what is off. */
  sync(): void {
    const o = this.on;
    this.labEl.hidden = !o.lab;
    this.logEl.hidden = !o.hitlog;
    this.netEl.hidden = !o.netgraph;
    if (!o.reach) this.reachEl.textContent = '';
    if (!o.plan) this.planEl.classList.remove('on');
    if (!o.arrows) this.pushes = [];
    if (!o.lab) this.hits = [];
    if (!o.hitlog) this.swings = [];
    this.drawHits();
    this.drawLog();
    if ((this.weather?.kind ?? 'clear') !== o.weather) {
      if (this.weather) {
        this.group.remove(this.weather.obj);
        this.weather.dispose();
      }
      this.weather = o.weather === 'clear' ? null : new Weather(o.weather, (x, z) => this.top(x, z));
      if (this.weather) this.group.add(this.weather.obj);
    }
  }
  private top(x: number, z: number): number {
    const w = this.host.duel.world, i = Math.floor(x), k = Math.floor(z);
    if (i < 0 || k < 0 || i >= w.sx || k >= w.sz) return -30;
    for (let y = w.sy - 1; y >= 0; y--) if (w.get(i, y, k)) return y + 1;
    return -30;
  }

  // ---------------------------------------------------------------- hits
  /** Everything the duel said in one go (Host.onDuel). */
  heard(list: DuelEvent[]): void {
    const me = this.host.me;
    for (const [i, e] of list.entries()) {
      if (e.t === 'hit' && e.parts) {
        if (this.on.lab) this.hits = [{ e, n: ++this.hitNo }, ...this.hits].slice(0, 3);
        if (this.on.arrows) this.pushes.push({ at: [e.x, e.y, e.z], v: e.parts.push, until: performance.now() + 2500 });
      }
      if (this.on.hitlog && e.t === 'swing' && e.p === me && !this.watching) {
        const s = this.swings.findLast((x) => !x.did);
        // What the same message says about that swing.
        const r = list.slice(i).find((x): x is Hit | Extract<DuelEvent, { t: 'block' }> => (x.t === 'hit' && x.a === me && !x.ranged) || (x.t === 'block' && x.a === me));
        const server = r ? (r.t === 'block' ? 'Blocked' : `Hit ${f1(r.dmg)}`) : this.host.duel.players[this.host.opp]!.protectedTicks > 0 ? 'Protected' : 'Miss';
        // In a duel run here the answer is there before the screen hears of the swing.
        if (s) Object.assign(s, { did: true, ms: performance.now() - s.t, server });
        else this.early = { server, t: performance.now() };
      }
    }
    if (this.on.lab && list.some((e) => e.t === 'hit')) this.drawHits();
    if (this.on.hitlog) this.drawLog();
  }
  /** I swung: what my own screen saw. */
  swung(target: number): void {
    if (!this.on.hitlog) return;
    const now = performance.now(), e = this.host instanceof LocalHost && now - this.early.t < 100 ? this.early.server : '';
    this.early.t = -1e9;
    this.swings = [...this.swings.map((s) => (s.did || now - s.t < 1500 ? s : { ...s, did: true, server: 'No answer' })), { t: now, saw: target >= 0 ? `Hit at ${f2(this.apart().d)}` : 'Miss', did: !!e, ms: 0, server: e || '...' }].slice(-8);
    this.drawLog();
  }
  private drawHits(): void {
    clear(this.labEl);
    if (!this.on.lab) return;
    const who = (i: number) => (i === this.host.me && !this.watching ? 'You' : this.host.who[i]?.nick ?? '');
    this.labEl.append(h('div', { class: 'mdh' }, 'Hit breakdown'));
    if (!this.hits.length) this.labEl.append(h('p', null, 'Waiting for the next hit.'));
    for (const { e, n } of this.hits) {
      const p = e.parts!, flat = Math.hypot(p.push[0], p.push[2]);
      this.labEl.append(h('div', { class: `mhit${n === this.hitNo ? ' new' : ''}` },
        h('div', { class: 'mhh' }, h('span', null, `${who(e.a)} hit ${who(e.v) === 'You' ? 'you' : who(e.v)}`), h('b', { class: 'num' }, f1(e.dmg))),
        ...(n === this.hitNo ? hitSteps(e, p).map(([a, b]) => h('div', { class: 'mhr' }, h('span', null, a), h('b', { class: 'num' }, b))) : []),
        h('div', { class: 'mhf' }, `${f2(p.dist)} blocks away, pushed ${f2(flat)}${p.push[1] > 0.01 ? ` and up ${f2(p.push[1])}` : ''}`)));
    }
  }
  private drawLog(): void {
    clear(this.logEl);
    if (!this.on.hitlog) return;
    this.logEl.append(h('div', { class: 'mdh' }, 'Hit log'), h('div', { class: 'mlr top' }, h('span', null, 'Your screen'), h('span', null, 'Server'), h('span', null, 'After')));
    if (!this.swings.length) this.logEl.append(h('p', null, 'Swing to see the first line.'));
    for (const s of [...this.swings].reverse()) {
      const same = !s.did || s.saw.startsWith('Hit') === (s.server.startsWith('Hit') || s.server === 'Blocked' || s.server === 'Protected');
      this.logEl.append(h('div', { class: `mlr${same ? '' : ' odd'}` }, h('span', null, s.saw), h('b', null, s.server), h('span', { class: 'num' }, s.did && s.ms ? `${Math.round(s.ms)} ms` : '')));
    }
  }

  // ---------------------------------------------------------------- distance
  /** How far their hitbox is from my eye: along my look when I aim at them, else to its nearest point. */
  private apart(): { d: number; aimed: boolean; reach: number; eye: V3; dir: V3 } {
    const s = this.host.self(), m = this.host.myPos(), o = this.host.pose(this.host.opp), eye: V3 = [m.x, m.y + eyeHeight(s), m.z];
    const [dx, dy, dz] = lookVector(s.yaw, s.pitch), b = boxAt(o.x, o.y, o.z, o.sneaking ? BODY.sneakHeight : BODY.height), on = rayBox(...eye, dx, dy, dz, b);
    return { d: on >= 0 ? on : pointBoxDistance(...eye, b), aimed: on >= 0, reach: this.host.duel.armed(mainItem(s)).reach, eye, dir: [dx, dy, dz] };
  }

  // ---------------------------------------------------------------- the net graph
  private hist: { ping: number; jit: number; late: boolean }[] = [];
  private canvas: HTMLCanvasElement | null = null;
  private netTick = 0;
  private netWas = { t: 0, in: 0, out: 0, bin: 0, bout: 0, snaps: 0, late: 0, tick: 0 };
  private netText: HTMLElement[] = [];
  private drawNet(): void {
    const o = this.host;
    if (!(o instanceof OnlineHost)) return;
    const now = performance.now();
    if (now - this.netTick < 100) return;
    this.netTick = now;
    if (!this.canvas) {
      this.canvas = h('canvas', { width: '248', height: '74' });
      this.netText = [0, 1, 2, 3].map(() => h('div', { class: 'mnr' }));
      this.netEl.append(h('div', { class: 'mdh' }, 'Net graph'), this.canvas, h('div', { class: 'mnk' }, h('i', { class: 'a' }), 'ping', h('i', { class: 'b' }), 'jitter', h('i', { class: 'c' }), 'late update'), ...this.netText);
    }
    const n = o.net, w = this.netWas;
    this.hist = [...this.hist, { ping: o.ping, jit: o.jitterMs, late: n.late > (this.lastLate ?? 0) }].slice(-124);
    this.lastLate = n.late;
    const g = this.canvas.getContext('2d')!, W = 248, H = 74, top = Math.max(100, ...this.hist.map((x) => x.ping)) * 1.1;
    g.clearRect(0, 0, W, H);
    g.fillStyle = 'rgba(255,255,255,.08)';
    for (let k = 1; k < 4; k++) g.fillRect(0, Math.round((H * k) / 4), W, 1);
    this.hist.forEach((x, i) => {
      const bar = (v: number, c: string) => { const y = Math.max(1, Math.round((v / top) * H)); g.fillStyle = c; g.fillRect(i * 2, H - y, 2, y); };
      // The shorter bar in front, so both can be read.
      for (const [v, c] of ([[x.ping, '#4c8dff'], [x.jit, '#ffc94d']] as [number, string][]).sort((a, b) => b[0] - a[0])) bar(v, c);
      if (x.late) { g.fillStyle = '#ff5b5b'; g.fillRect(i * 2, 0, 2, 7); }
    });
    if (now - w.t > 1000) {
      const s = (now - w.t) / 1000, per = (a: number, b: number) => Math.round((a - b) / s), kb = (a: number, b: number) => f1((a - b) / s / 1024), got = n.snaps - w.snaps, tick = o.duel.tick;
      if (w.t) {
        const rows = [
          ['Ping', `${o.ping} ms, jitter ${Math.round(o.jitterMs)} ms`], ['Shown', `${Math.round(o.interpMs)} ms in the past`],
          ['Server', `${f1(Math.min(20.4, (tick - w.tick) / s))} of 20 ticks a second${got ? `, ${Math.round(((n.late - w.late) / got) * 100)}% late` : ''}`],
          ['Messages', `${per(n.in, w.in)} in, ${per(n.out, w.out)} out a second (${kb(n.bytesIn, w.bin)} and ${kb(n.bytesOut, w.bout)} KB)`],
        ];
        rows.forEach(([a, b], i) => this.netText[i]!.replaceChildren(h('span', null, a!), h('b', null, b!)));
      }
      this.netWas = { t: now, in: n.in, out: n.out, bin: n.bytesIn, bout: n.bytesOut, snaps: n.snaps, late: n.late, tick };
    }
  }
  private lastLate: number | null = null;

  // ---------------------------------------------------------------- my own character, for a camera outside my head
  drawBody(dt: number, show: boolean): void {
    if (!show && !this.body) return;
    const me = this.host.me, o = this.host.pose(me), w = this.host.who[me]!;
    if (!this.body) {
      this.body = new PlayerModel(w.skin, null);
      engine.dynamic.add(this.body.root, this.body.shadow);
    }
    this.age += dt * 20;
    const ticks = Math.max(0.001, dt * 20), moved = Math.hypot(o.x - this.bodyAt.x, o.z - this.bodyAt.z), wd = this.host.duel.world;
    this.bodyAt = { x: o.x, z: o.z };
    let ground = -99;
    for (let y = Math.floor(o.y); y > Math.floor(o.y) - 8; y--) if (wd.solid(Math.floor(o.x), y - 1, Math.floor(o.z))) { ground = y; break; }
    this.body.walk(Math.min(1, moved / ticks), ticks);
    this.body.setGear(w.gear);
    this.body.setItems(o.main, o.off);
    this.body.update({ x: o.x, y: o.y, z: o.z, yaw: o.yaw, pitch: o.pitch, moving: moved > 0.001, attack: o.swing, crouch: o.sneaking, age: this.age, hurt: o.hurtTime / 10, dead: !o.alive, dt, groundY: ground, visible: show, using: o.using, useOff: o.useOff, useTicks: o.useTicks });
  }

  // ---------------------------------------------------------------- every frame, after the camera has its place
  frame(dt: number, outside: boolean): void {
    const { host, on, lines } = this, now = performance.now();
    lines.begin();
    const all = host.who.map((_, i) => i).filter((i) => outside || this.watching || i !== host.me);
    if (on.hitboxes) {
      for (const i of all) {
        const o = host.pose(i), hgt = o.sneaking ? BODY.sneakHeight : BODY.height, eye = o.y + (o.sneaking ? BODY.eye - 0.35 : BODY.eye);
        if (!o.alive) continue;
        const b = boxAt(o.x, o.y, o.z, hgt), [dx, dy, dz] = lookVector(o.yaw, o.pitch);
        lines.box(b, 0xffffff);
        lines.box({ ...b, y0: eye - 0.01, y1: eye + 0.01 }, 0xff4545);
        lines.line([o.x, eye, o.z], [o.x + dx * 2, eye + dy * 2, o.z + dz * 2], 0x4c8dff);
      }
      const p = host.props();
      for (const c of p.crystals) lines.box(crystalBox(c), 0xd96bff);
      for (const a of p.projectiles) lines.box({ x0: a.x - 0.25, y0: a.y - 0.25, z0: a.z - 0.25, x1: a.x + 0.25, y1: a.y + 0.25, z1: a.z + 0.25 }, 0xffc94d);
    }
    if (on.ghosts) {
      for (let i = 0; i < host.who.length; i++) {
        const s = host.server(i);
        if (s?.alive) lines.box(boxAt(s.x, s.y, s.z, s.sneaking ? BODY.sneakHeight : BODY.height), i === host.me && !this.watching ? 0x5fe08a : 0xff9a3d);
      }
    }
    if (on.arrows) {
      this.pushes = this.pushes.filter((p) => p.until > now);
      for (const p of this.pushes) {
        const k = 6, tip: V3 = [p.at[0] + p.v[0] * k, p.at[1] + p.v[1] * k, p.at[2] + p.v[2] * k], len = Math.hypot(...p.v) || 1, back = p.v.map((v) => (v / len) * 0.28) as V3;
        lines.line(p.at, tip, 0xff5b5b);
        for (const [sx, sy] of [[0.12, 0], [-0.12, 0], [0, 0.12], [0, -0.12]] as const) lines.line(tip, [tip[0] - back[0] + (back[2] / 0.28) * sx, tip[1] - back[1] + sy, tip[2] - back[2] - (back[0] / 0.28) * sx], 0xff5b5b);
      }
    }
    if (on.reach && !this.watching && !host.pose(host.opp).alive) this.reachEl.textContent = '';
    else if (on.reach && !this.watching) {
      const a = this.apart(), ok = a.aimed && a.d <= a.reach, c = ok ? 0x5fe08a : 0xffffff;
      const at = (t: number, dy = 0): V3 => [a.eye[0] + a.dir[0] * t, a.eye[1] + a.dir[1] * t + dy, a.eye[2] + a.dir[2] * t];
      lines.line(at(0.4, -0.12), at(a.reach), c);
      const e = at(a.reach);
      for (const d of [[0.12, 0, 0], [0, 0.12, 0], [0, 0, 0.12]] as const) lines.line([e[0] - d[0], e[1] - d[1], e[2] - d[2]], [e[0] + d[0], e[1] + d[1], e[2] + d[2]], c);
      const text = `${a.d.toFixed(2)} of ${f2(a.reach)} blocks`;
      if (this.reachEl.textContent !== text) this.reachEl.textContent = text;
      this.reachEl.classList.toggle('ok', ok);
    }
    lines.end();
    if (on.plan && host instanceof LocalHost) this.drawPlan(host);
    if (on.netgraph) this.drawNet();
    this.weather?.frame(Math.min(0.1, dt), this.cam.position);
  }
  private tmp = new THREE.Vector3();
  private drawPlan(host: LocalHost): void {
    const o = host.pose(host.opp), v = this.tmp.set(o.x, o.y + 2.62, o.z).project(this.cam), on = v.z < 1 && Math.abs(v.x) < 1 && Math.abs(v.y) < 1.1 && o.alive;
    this.planEl.classList.toggle('on', on);
    if (!on) return;
    if (this.planEl.textContent !== host.thought) this.planEl.textContent = host.thought;
    this.planEl.style.transform = `translate(${((v.x * 0.5 + 0.5) * innerWidth).toFixed(0)}px, ${((-v.y * 0.5 + 0.5) * innerHeight).toFixed(0)}px) translate(-50%, -100%)`;
  }

  dispose(): void {
    engine.dynamic.remove(this.group);
    this.lines.dispose();
    this.weather?.dispose();
    if (this.body) {
      engine.dynamic.remove(this.body.root, this.body.shadow);
      this.body.dispose();
    }
    for (const e of [this.dock, this.reachEl, this.planEl]) e.remove();
  }
}
