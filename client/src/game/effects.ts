/**
 * Hit feedback (sections 5, 23): Minecraft-style square particles (critical stars, damage sparks, the sweep),
 * floating damage numbers, and the camera effects (shake on critical hits, a blink of hit-stop on big hits).
 * Every effect follows its setting and the Low preset's particle budget; reduced motion turns the shake off.
 */
import * as THREE from 'three';
import { engine } from './engine.ts';
import { settings } from '../core/settings.ts';
import { h } from '../core/dom.ts';

const MAX = 600;

interface P { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; max: number; r: number; g: number; b: number; size: number; grav: number }

function squareTexture(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 8;
  const g = c.getContext('2d')!;
  g.fillStyle = '#fff';
  g.fillRect(1, 1, 6, 6);
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestFilter;
  return t;
}

export class Effects {
  private ps: P[] = [];
  private geo = new THREE.BufferGeometry();
  private pos = new Float32Array(MAX * 3);
  private col = new Float32Array(MAX * 3);
  private size = new Float32Array(MAX);
  private points: THREE.Points;
  private tex = squareTexture();
  private layer: HTMLElement;
  private nums: { el: HTMLElement; x: number; y: number; z: number; t: number; dx: number }[] = [];
  /** Visual-only hit-stop: the picture holds still until this time (ms). */
  holdUntil = 0;
  private shakeT = 0;
  private shakeAmp = 0;
  readonly shake = new THREE.Vector3();
  private v = new THREE.Vector3();

  constructor(layer: HTMLElement) {
    this.layer = layer;
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.geo.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    this.geo.setAttribute('size', new THREE.BufferAttribute(this.size, 1));
    const mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: this.tex }, scale: { value: innerHeight / 2 } },
      vertexShader: `attribute float size; attribute vec3 color; varying vec3 vC; uniform float scale;
        void main() { vC = color; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = size * scale / -mv.z; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform sampler2D map; varying vec3 vC; void main() { vec4 t = texture2D(map, gl_PointCoord); if (t.a < 0.5) discard; gl_FragColor = vec4(vC, 1.0); }`,
      depthWrite: false,
    });
    this.points = new THREE.Points(this.geo, mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
    engine.dynamic.add(this.points);
  }

  private budget(): number {
    return settings.s.particles * engine.quality.particles * (engine.governor < 0.8 ? 0.5 : 1);
  }

  private add(n: number, f: () => P): void {
    const k = Math.round(n * this.budget());
    for (let i = 0; i < k && this.ps.length < MAX; i++) this.ps.push(f());
  }

  /** Minecraft's critical-hit particle: small pale yellow stars flying out of the target. */
  crit(x: number, y: number, z: number): void {
    this.add(16, () => {
      const a = Math.random() * Math.PI * 2, s = 0.12 + Math.random() * 0.18;
      const l = 6 + Math.random() * 8;
      return { x, y, z, vx: Math.cos(a) * s, vy: 0.05 + Math.random() * 0.22, vz: Math.sin(a) * s, life: l, max: l, r: 1, g: 0.93, b: 0.55, size: 0.1, grav: 0.02 };
    });
  }

  /** Damage sparks: dark red bits, more for bigger hits (Minecraft's damage indicator). */
  hit(x: number, y: number, z: number, dmg: number): void {
    this.add(Math.min(14, 3 + dmg), () => {
      const a = Math.random() * Math.PI * 2, s = 0.05 + Math.random() * 0.08;
      const l = 8 + Math.random() * 8;
      return { x: x + (Math.random() - 0.5) * 0.4, y: y + (Math.random() - 0.3) * 0.5, z: z + (Math.random() - 0.5) * 0.4, vx: Math.cos(a) * s, vy: 0.1 + Math.random() * 0.08, vz: Math.sin(a) * s, life: l, max: l, r: 0.42, g: 0.05, b: 0.06, size: 0.09, grav: 0.025 };
    });
  }

  /** The sword's sweep: a short pale arc in front of the attacker. */
  sweep(x: number, y: number, z: number, yaw: number): void {
    const r = (yaw * Math.PI) / 180;
    const fx = -Math.sin(r), fz = Math.cos(r);
    this.add(12, () => {
      const a = (Math.random() - 0.5) * 1.6;
      const dx = fx * Math.cos(a) - fz * Math.sin(a), dz = fz * Math.cos(a) + fx * Math.sin(a);
      const l = 4 + Math.random() * 3;
      return { x: x + dx * 1.1, y: y + (Math.random() - 0.5) * 0.2, z: z + dz * 1.1, vx: dx * 0.02, vy: 0, vz: dz * 0.02, life: l, max: l, r: 0.95, g: 0.95, b: 1, size: 0.07, grav: 0 };
    });
  }

  /** A puff of white smoke where a player fell (Minecraft's death poof). */
  poof(x: number, y: number, z: number): void {
    this.add(20, () => {
      const l = 12 + Math.random() * 12;
      return { x: x + (Math.random() - 0.5) * 0.8, y: y + Math.random() * 1.6, z: z + (Math.random() - 0.5) * 0.8, vx: (Math.random() - 0.5) * 0.04, vy: 0.02 + Math.random() * 0.04, vz: (Math.random() - 0.5) * 0.04, life: l, max: l, r: 0.9, g: 0.9, b: 0.9, size: 0.18, grav: -0.002 };
    });
  }

  /** Floating damage number over a point (DOM, so it stays sharp). */
  number(x: number, y: number, z: number, dmg: number, crit: boolean, mine: boolean): void {
    if (!settings.s.hudDamage) return;
    const el = h('span', { class: `dmgn${crit ? ' crit' : ''}${mine ? '' : ' them'}` }, dmg.toFixed(1).replace(/\.0$/, ''));
    this.layer.append(el);
    this.nums.push({ el, x, y: y + 0.3, z, t: 0, dx: (Math.random() - 0.5) * 40 });
    if (this.nums.length > 12) this.nums.shift()!.el.remove();
  }

  /** Shake for critical hits, scaled by the setting; never with reduced motion. */
  kick(amount: number): void {
    if (settings.s.reducedMotion) return;
    this.shakeAmp = Math.max(this.shakeAmp, amount * settings.s.shake);
    this.shakeT = 0.22;
  }

  /** Hold the picture for a blink on a big hit (the game keeps running). */
  hitStop(ms: number): void {
    if (!settings.s.hitStop || settings.s.reducedMotion) return;
    this.holdUntil = performance.now() + ms;
  }

  /** Per frame: move particles (in ticks, 20 per second) and place the numbers. */
  frame(dt: number, camera: THREE.Camera): void {
    const k = dt * 20;
    let n = 0;
    for (let i = this.ps.length - 1; i >= 0; i--) {
      const p = this.ps[i]!;
      p.life -= k;
      if (p.life <= 0) {
        this.ps.splice(i, 1);
        continue;
      }
      p.x += p.vx * k;
      p.y += p.vy * k;
      p.z += p.vz * k;
      p.vy -= p.grav * k;
      const drag = Math.pow(0.9, k);
      p.vx *= drag;
      p.vz *= drag;
    }
    for (const p of this.ps) {
      this.pos[n * 3] = p.x;
      this.pos[n * 3 + 1] = p.y;
      this.pos[n * 3 + 2] = p.z;
      const f = Math.min(1, p.life / (p.max * 0.5));
      this.col[n * 3] = p.r * (0.6 + 0.4 * f);
      this.col[n * 3 + 1] = p.g * (0.6 + 0.4 * f);
      this.col[n * 3 + 2] = p.b * (0.6 + 0.4 * f);
      this.size[n] = p.size * (0.5 + 0.5 * f);
      n++;
    }
    this.geo.setDrawRange(0, n);
    for (const a of ['position', 'color', 'size'] as const) (this.geo.getAttribute(a) as THREE.BufferAttribute).needsUpdate = true;
    (this.points.material as THREE.ShaderMaterial).uniforms['scale']!.value = (engine.renderer?.domElement.height ?? innerHeight) / 2 / Math.tan(((engine.camera.fov / 2) * Math.PI) / 180);

    for (let i = this.nums.length - 1; i >= 0; i--) {
      const d = this.nums[i]!;
      d.t += dt;
      if (d.t > 0.9) {
        d.el.remove();
        this.nums.splice(i, 1);
        continue;
      }
      this.v.set(d.x, d.y + d.t * 0.6, d.z).project(camera);
      if (this.v.z > 1) {
        d.el.style.opacity = '0';
        continue;
      }
      const sx = (this.v.x * 0.5 + 0.5) * innerWidth + d.dx * d.t;
      const sy = (-this.v.y * 0.5 + 0.5) * innerHeight;
      d.el.style.transform = `translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px) translate(-50%, -50%) scale(${(1 + Math.max(0, 0.25 - d.t) * 2).toFixed(2)})`;
      d.el.style.opacity = String(Math.min(1, (0.9 - d.t) * 4));
    }

    if (this.shakeT > 0) {
      this.shakeT -= dt;
      const a = this.shakeAmp * Math.max(0, this.shakeT / 0.22) * 0.06;
      this.shake.set((Math.random() - 0.5) * a, (Math.random() - 0.5) * a, 0);
    } else this.shake.set(0, 0, 0);
  }

  get holding(): boolean {
    return performance.now() < this.holdUntil;
  }

  dispose(): void {
    engine.dynamic.remove(this.points);
    this.geo.dispose();
    (this.points.material as THREE.Material).dispose();
    this.tex.dispose();
    for (const d of this.nums) d.el.remove();
    this.nums = [];
  }
}
