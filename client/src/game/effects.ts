/**
 * Hit feedback (sections 5, 23, 24): Minecraft-style square particles (critical stars, damage sparks, the sweep,
 * wood chips off a shield, the shield-break shatter, the mace shockwave, wind bursts, crystal blasts, potion
 * splashes, food crumbs, block bits and water), floating damage numbers, and the camera effects (shake on critical
 * hits and close blasts, a blink of hit-stop on big hits). Every effect follows its setting and the Low preset's
 * particle budget; reduced motion turns the shake off.
 *
 * Stage 4: particles have shapes (stars, shards, petals, rings, leaves; fx-styles.ts), the players' swing trails, hit
 * particles and kill effects come from their cosmetics, and the effect pack and its sliders (fx-pack.ts) scale
 * counts, speed, life, shake, hit-stop and the impact rings.
 */
import * as THREE from 'three';
import { engine } from './engine.ts';
import { settings } from '../core/settings.ts';
import { numberEl, numberMotion } from './hud-art.ts';
import { SHAPE_PIXELS, hitStyle, impactRing, killStyle, trail, type Emitter, type Part } from './fx-styles.ts';
import { fxProfile, type FxProfile } from './fx-pack.ts';

const MAX = 600;

interface P { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; max: number; r: number; g: number; b: number; size: number; grav: number; shape?: number; delay?: number; floor?: number }

/** Every particle shape side by side (8 pixels each), one texture for all particles. */
function shapeTexture(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = 8 * SHAPE_PIXELS.length;
  c.height = 8;
  const g = c.getContext('2d')!;
  g.fillStyle = '#fff';
  SHAPE_PIXELS.forEach((rows, i) => rows.forEach((row, y) => [...row].forEach((ch, x) => ch === '#' && g.fillRect(i * 8 + x, y, 1, 1))));
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestFilter;
  return t;
}

export class Effects implements Emitter {
  private ps: P[] = [];
  private geo = new THREE.BufferGeometry();
  private pos = new Float32Array(MAX * 3);
  private col = new Float32Array(MAX * 3);
  private size = new Float32Array(MAX);
  private shape = new Float32Array(MAX);
  private points: THREE.Points;
  private tex = shapeTexture();
  /** The effect pack and sliders, read again with each new effect. */
  private prof: FxProfile = fxProfile();
  private layer: HTMLElement;
  private nums: { el: HTMLElement; x: number; y: number; z: number; t: number; dx: number }[] = [];
  /** Visual-only hit-stop: the picture holds still until this time (ms). */
  holdUntil = 0;
  private shakeT = 0;
  private shakeAmp = 0;
  readonly shake = new THREE.Vector3();
  private v = new THREE.Vector3();

  /** `parent`: the scene the particles go in (the match world, or a Customize preview's own scene). */
  /** `preview`: a Customize preview, which shows the effect as designed (the pack and sliders, but not the graphics preset). */
  constructor(layer: HTMLElement, private parent: THREE.Object3D = engine.dynamic, private preview = false) {
    this.layer = layer;
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.geo.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    this.geo.setAttribute('size', new THREE.BufferAttribute(this.size, 1));
    this.geo.setAttribute('shape', new THREE.BufferAttribute(this.shape, 1));
    const mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: this.tex }, scale: { value: innerHeight / 2 } },
      // Right in front of the eyes a square would cover the view (your own death puff): those shrink away.
      vertexShader: `attribute float size; attribute float shape; attribute vec3 color; varying vec3 vC; varying float vS; uniform float scale;
        void main() { vC = color; vS = shape; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = min(size, 0.16 * -mv.z) * scale / -mv.z * smoothstep(0.3, 0.8, -mv.z); gl_Position = projectionMatrix * mv; }`,
      // The shape's 8x8 cell in the texture (gl_PointCoord runs top to bottom, the texture bottom to top).
      fragmentShader: `uniform sampler2D map; varying vec3 vC; varying float vS;
        void main() { vec2 c = clamp(gl_PointCoord, 0.01, 0.99); vec4 t = texture2D(map, vec2((floor(vS + 0.5) + c.x) / ${SHAPE_PIXELS.length}.0, 1.0 - c.y)); if (t.a < 0.5) discard; gl_FragColor = vec4(vC, 1.0); }`,
      depthWrite: false,
    });
    this.points = new THREE.Points(this.geo, mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
    parent.add(this.points);
  }

  /** Particles allowed: the pack and sliders, the graphics preset, and half while the frame rate struggles (auto-lower). */
  private budget(): number {
    if (this.preview) return this.prof.particles;
    return this.prof.particles * engine.quality.particles * (engine.governor < 0.8 ? 0.5 : 1);
  }

  /** Add one particle, with the pack's speed and life. */
  private push(p: P): void {
    if (this.ps.length >= MAX) return;
    const sp = this.prof.speed, lf = this.prof.life;
    p.vx *= sp;
    p.vy *= sp;
    p.vz *= sp;
    p.life *= lf;
    p.max *= lf;
    this.ps.push(p);
  }

  private add(n: number, f: () => P): void {
    this.prof = fxProfile();
    const want = n * this.budget();
    // Fractions round by chance, so a low budget still shows the odd particle instead of none.
    const k = Math.floor(want) + (Math.random() < want % 1 ? 1 : 0);
    for (let i = 0; i < k && this.ps.length < MAX; i++) this.push(f());
  }

  /** Emitter (fx-styles.ts): one particle of a cosmetic effect. Below a budget of 1 some are dropped, above it some doubled. */
  emit(p: Part): void {
    const b = this.budget();
    const n = b >= 1 ? 1 + (Math.random() < b - 1 ? 1 : 0) : Math.random() < b ? 1 : 0;
    for (let i = 0; i < n; i++) this.push({ ...p, max: p.life, delay: p.delay ?? 0 });
  }

  /** A swing trail (cosmetic) along an arc of points. Effects are "id" or "id~rrggbb" (gear.ts effectLook). */
  trailArc(id: string, arc: [number, number, number][], scale = 1, accent?: string): void {
    this.prof = fxProfile();
    trail(id, this, arc, scale, accent);
  }

  /** Hit particles in the hitter's style (cosmetic). */
  hitFx(id: string, x: number, y: number, z: number, dmg: number, accent?: string): void {
    this.prof = fxProfile();
    hitStyle(id, this, x, y, z, dmg, accent);
  }

  /** The killer's kill effect (cosmetic) where the player fell. */
  killFx(id: string, x: number, y: number, z: number): void {
    this.prof = fxProfile();
    killStyle(id, this, x, y, z, this.prof.flash > 0);
  }

  /** A hollow ring where a strong hit landed (impact flash), scaled by Flashes; none with No flashes. */
  impact(x: number, y: number, z: number, strong: boolean): void {
    this.prof = fxProfile();
    const f = this.prof.flash * (strong ? 1 : 0.6);
    if (f > 0.05) impactRing({ emit: (p) => this.push({ ...p, max: p.life }) }, x, y, z, f);
  }

  /** Minecraft's critical-hit particle: small pale yellow stars flying out of the target. */
  crit(x: number, y: number, z: number): void {
    this.add(16, () => {
      const a = Math.random() * Math.PI * 2, s = 0.12 + Math.random() * 0.18;
      const l = 6 + Math.random() * 8;
      return { x, y, z, vx: Math.cos(a) * s, vy: 0.05 + Math.random() * 0.22, vz: Math.sin(a) * s, life: l, max: l, r: 1, g: 0.93, b: 0.55, size: 0.1, grav: 0.02 };
    });
  }

  /** Stronger hits (Settings, Effects): a few small pale sparks thrown the way the hit went, more on strong hits. */
  punch(x: number, y: number, z: number, dx: number, dz: number, strong: boolean): void {
    const l = Math.hypot(dx, dz);
    if (l < 1e-4) return;
    const ux = dx / l, uz = dz / l;
    this.add(strong ? 12 : 7, () => {
      const a = (Math.random() - 0.5) * 1.1, c = Math.cos(a), s = Math.sin(a);
      const v = 0.2 + Math.random() * 0.2, life = 4 + Math.random() * 4, w = 0.82 + Math.random() * 0.18;
      return {
        x, y: y + (Math.random() - 0.5) * 0.4, z, vx: (ux * c - uz * s) * v, vy: (Math.random() - 0.2) * 0.12, vz: (uz * c + ux * s) * v,
        life, max: life, r: 1, g: w, b: w * 0.8, size: 0.06, grav: 0.02,
      };
    });
  }

  /**
   * Kill shatter (Settings, Effects): the fallen player breaks into little square bits in the colours of their skin,
   * flying out from the body and dropping (`bits` from PlayerModel.shatterBits).
   */
  shatter(bits: { x: number; y: number; z: number; c: [number, number, number] }[], cx: number, cz: number, floor: number): void {
    let i = 0;
    this.add(bits.length, () => {
      const b = bits[i++ % bits.length]!;
      const dx = b.x - cx, dz = b.z - cz, d = Math.hypot(dx, dz) || 1;
      const v = 0.05 + Math.random() * 0.09, life = 16 + Math.random() * 14, k = 0.85 + Math.random() * 0.3;
      return {
        x: b.x, y: b.y, z: b.z, vx: (dx / d) * v + (Math.random() - 0.5) * 0.05, vy: 0.08 + Math.random() * 0.14, vz: (dz / d) * v + (Math.random() - 0.5) * 0.05,
        life, max: life, r: Math.min(1, b.c[0] * k), g: Math.min(1, b.c[1] * k), b: Math.min(1, b.c[2] * k), size: 0.12 + Math.random() * 0.06, grav: 0.035,
        floor: floor + 0.05,
      };
    });
  }

  /** Damage sparks: dark red bits, more for bigger hits (Minecraft's damage indicator). */
  hit(x: number, y: number, z: number, dmg: number): void {
    this.hitFx('sparks', x, y, z, dmg);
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

  /** A spray of square bits: n of them, in colour c (with a little variation), flying out at `speed`. */
  private spray(x: number, y: number, z: number, n: number, c: [number, number, number], o: { speed?: number; up?: number; life?: number; size?: number; grav?: number; spread?: number } = {}): void {
    const sp = o.speed ?? 0.12, up = o.up ?? 0.1, life = o.life ?? 14, size = o.size ?? 0.09, grav = o.grav ?? 0.03, spread = o.spread ?? 0.3;
    this.add(n, () => {
      const a = Math.random() * Math.PI * 2, v = sp * (0.4 + Math.random() * 0.8);
      const l = life * (0.6 + Math.random() * 0.6);
      const k = 0.8 + Math.random() * 0.35;
      return {
        x: x + (Math.random() - 0.5) * spread, y: y + (Math.random() - 0.5) * spread, z: z + (Math.random() - 0.5) * spread,
        vx: Math.cos(a) * v, vy: up * (0.3 + Math.random()), vz: Math.sin(a) * v, life: l, max: l,
        r: Math.min(1, c[0] * k), g: Math.min(1, c[1] * k), b: Math.min(1, c[2] * k), size: size * (0.7 + Math.random() * 0.6), grav,
      };
    });
  }

  /** A shield stops a hit: wood chips off its face. */
  shieldBlock(x: number, y: number, z: number): void {
    this.spray(x, y, z, 10, [0.55, 0.38, 0.2], { speed: 0.1, up: 0.12, life: 12, size: 0.08 });
    this.spray(x, y, z, 4, [0.75, 0.76, 0.8], { speed: 0.14, up: 0.1, life: 8, size: 0.06 });
  }

  /** An axe disables the shield (section 24: shield-break shatter): a big burst of planks and iron. */
  shieldBreak(x: number, y: number, z: number): void {
    this.spray(x, y, z, 28, [0.58, 0.4, 0.21], { speed: 0.22, up: 0.18, life: 20, size: 0.12, spread: 0.5 });
    this.spray(x, y, z, 12, [0.8, 0.82, 0.86], { speed: 0.26, up: 0.16, life: 14, size: 0.08, spread: 0.4 });
    this.spray(x, y, z, 8, [1, 1, 1], { speed: 0.3, up: 0.05, life: 5, size: 0.14, grav: 0 });
  }

  /** The mace lands (section 24: mace shockwave): a ring of dust running out along the ground. */
  shockwave(x: number, y: number, z: number, strong: boolean): void {
    const n = strong ? 40 : 24;
    this.add(n, () => {
      const a = Math.random() * Math.PI * 2, v = (strong ? 0.32 : 0.22) * (0.85 + Math.random() * 0.3);
      const l = 10 + Math.random() * 6;
      const g = 0.62 + Math.random() * 0.2;
      return { x: x + Math.cos(a) * 0.3, y: y + 0.1 + Math.random() * 0.2, z: z + Math.sin(a) * 0.3, vx: Math.cos(a) * v, vy: 0.02 + Math.random() * 0.04, vz: Math.sin(a) * v, life: l, max: l, r: g, g: g * 0.95, b: g * 0.88, size: 0.14, grav: 0.004 };
    });
    this.spray(x, y + 0.3, z, strong ? 14 : 8, [1, 0.95, 0.75], { speed: 0.12, up: 0.25, life: 10, size: 0.08 });
  }

  /** A wind charge bursts: pale swirling puffs. */
  windBurst(x: number, y: number, z: number): void {
    this.add(26, () => {
      const a = Math.random() * Math.PI * 2, e = (Math.random() - 0.3) * 1.4, v = 0.18 + Math.random() * 0.12;
      const l = 8 + Math.random() * 8;
      const w = 0.85 + Math.random() * 0.15;
      return { x, y, z, vx: Math.cos(a) * Math.cos(e) * v, vy: Math.sin(e) * v, vz: Math.sin(a) * Math.cos(e) * v, life: l, max: l, r: w * 0.86, g: w * 0.9, b: w, size: 0.2, grav: -0.002 };
    });
  }

  /** A crystal goes off: a white flash, fire-coloured sparks and a cloud of smoke (Minecraft's explosion look). */
  explosion(x: number, y: number, z: number): void {
    this.spray(x, y + 0.5, z, 12, [1, 1, 0.92], { speed: 0.35, up: 0.2, life: 5, size: 0.4, grav: 0, spread: 1 });
    this.spray(x, y + 0.5, z, 30, [1, 0.6, 0.2], { speed: 0.4, up: 0.3, life: 12, size: 0.14, spread: 1.2 });
    this.add(40, () => {
      const a = Math.random() * Math.PI * 2, v = 0.06 + Math.random() * 0.12;
      const l = 24 + Math.random() * 20;
      const g = 0.35 + Math.random() * 0.3;
      return { x: x + (Math.random() - 0.5) * 3, y: y + Math.random() * 2.5, z: z + (Math.random() - 0.5) * 3, vx: Math.cos(a) * v, vy: 0.02 + Math.random() * 0.05, vz: Math.sin(a) * v, life: l, max: l, r: g, g, b: g, size: 0.45, grav: -0.002 };
    });
  }

  /** A fireball bursts: flames in every direction and a little smoke, smaller than a blast. */
  fireBurst(x: number, y: number, z: number): void {
    this.spray(x, y, z, 8, [1, 0.97, 0.75], { speed: 0.26, up: 0.1, life: 5, size: 0.34, grav: 0, spread: 0.6 });
    this.spray(x, y, z, 26, [1, 0.62, 0.16], { speed: 0.34, up: 0.12, life: 11, size: 0.15, grav: 0.004, spread: 0.7 });
    this.spray(x, y, z, 14, [0.92, 0.26, 0.08], { speed: 0.26, up: 0.1, life: 14, size: 0.13, grav: 0.004, spread: 0.7 });
    this.add(12, () => {
      const l = 14 + Math.random() * 12, g = 0.3 + Math.random() * 0.2;
      return { x: x + (Math.random() - 0.5) * 1.4, y: y + (Math.random() - 0.3) * 1.2, z: z + (Math.random() - 0.5) * 1.4, vx: (Math.random() - 0.5) * 0.08, vy: 0.03 + Math.random() * 0.04, vz: (Math.random() - 0.5) * 0.08, life: l, max: l, r: g, g, b: g, size: 0.28, grav: -0.002 };
    });
  }

  /** Thrown by the riptide trident: water flying off all round. */
  dash(x: number, y: number, z: number): void {
    this.add(30, () => {
      const a = Math.random() * Math.PI * 2, v = 0.1 + Math.random() * 0.14, l = 12 + Math.random() * 8, w = Math.random();
      return { x: x + Math.cos(a) * 0.4, y: y - 0.7 + Math.random() * 1.4, z: z + Math.sin(a) * 0.4, vx: Math.cos(a) * v, vy: 0.06 + Math.random() * 0.12, vz: Math.sin(a) * v, life: l, max: l, r: 0.35 + w * 0.5, g: 0.66 + w * 0.3, b: 1, size: 0.1 + Math.random() * 0.08, grav: 0.02 };
    });
  }

  /** A totem saves its owner: gold and green sparks turning up and out of them. */
  totem(x: number, y: number, z: number): void {
    this.add(70, () => {
      const a = Math.random() * Math.PI * 2, v = 0.05 + Math.random() * 0.16, l = 22 + Math.random() * 24, gold = Math.random() < 0.6;
      return { x: x + Math.cos(a) * 0.35, y: y - 0.8 + Math.random() * 1.6, z: z + Math.sin(a) * 0.35, vx: Math.cos(a + 0.9) * v, vy: 0.1 + Math.random() * 0.2, vz: Math.sin(a + 0.9) * v, life: l, max: l, r: gold ? 1 : 0.35, g: gold ? 0.84 : 0.95, b: gold ? 0.3 : 0.62, size: 0.1 + Math.random() * 0.06, grav: 0.012 };
    });
  }

  /** Water thrown off behind a trident in the air. */
  wake(x: number, y: number, z: number, water = false): void {
    this.spray(x, y, z, 2, water || Math.random() < 0.5 ? [0.62, 0.9, 1] : [0.5, 1, 0.86], { speed: 0.035, up: 0.02, life: 11, size: 0.085, grav: 0.006, spread: 0.22 });
  }
  /** It bites: a splash and a few hard bits. */
  bite(x: number, y: number, z: number): void {
    this.spray(x, y, z, 16, [0.6, 0.95, 1], { speed: 0.17, up: 0.16, life: 13, size: 0.085, grav: 0.022, spread: 0.2 });
    this.spray(x, y, z, 6, [1, 1, 1], { speed: 0.2, up: 0.1, life: 6, size: 0.07, spread: 0.1 });
  }

  /** Behind a fireball in the air. */
  ember(x: number, y: number, z: number): void {
    this.spray(x, y, z, 1, Math.random() < 0.6 ? [1, 0.6, 0.15] : [0.45, 0.42, 0.42], { speed: 0.03, up: 0.03, life: 12, size: 0.16, grav: -0.002, spread: 0.3 });
  }

  /** A healing potion breaks at someone's feet: red-pink drops and glass. */
  splash(x: number, y: number, z: number): void {
    this.spray(x, y + 0.2, z, 26, [0.97, 0.22, 0.3], { speed: 0.16, up: 0.2, life: 16, size: 0.09, spread: 0.6 });
    this.spray(x, y + 0.2, z, 8, [0.85, 0.9, 1], { speed: 0.2, up: 0.16, life: 10, size: 0.06 });
  }

  /** Eating: bits of golden apple at the mouth. */
  crumbs(x: number, y: number, z: number): void {
    this.spray(x, y, z, 5, [0.98, 0.8, 0.25], { speed: 0.05, up: 0.06, life: 12, size: 0.07, spread: 0.2 });
  }

  /** Health coming back (golden apple, potion, regeneration): small red hearts' worth of sparkles rising. */
  heal(x: number, y: number, z: number): void {
    this.spray(x, y + 1, z, 6, [1, 0.35, 0.45], { speed: 0.03, up: 0.08, life: 18, size: 0.08, grav: -0.004, spread: 0.8 });
  }

  /** A block placed or broken: bits of it. */
  bits(x: number, y: number, z: number, c: [number, number, number], n = 12): void {
    this.spray(x, y, z, n, c, { speed: 0.1, up: 0.15, life: 16, size: 0.1, spread: 0.8 });
  }

  /** Water poured or picked up: blue drops. */
  water(x: number, y: number, z: number): void {
    this.spray(x, y + 0.5, z, 14, [0.3, 0.5, 0.95], { speed: 0.1, up: 0.16, life: 14, size: 0.08, spread: 0.7 });
  }

  /** A missed mace smash: dust kicked up around the one who missed. */
  stagger(x: number, y: number, z: number): void {
    this.spray(x, y + 0.1, z, 10, [0.7, 0.66, 0.6], { speed: 0.08, up: 0.06, life: 14, size: 0.12, grav: 0.005, spread: 0.6 });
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
    const el = numberEl(settings.s.hudStyle, dmg, crit ? 'crit' : mine ? 'mine' : 'them');
    this.layer.append(el);
    this.nums.push({ el, x, y: y + 0.3, z, t: 0, dx: (Math.random() - 0.5) * 40 });
    if (this.nums.length > 12) this.nums.shift()!.el.remove();
  }

  /** Shake for critical hits, scaled by the setting; never with reduced motion. */
  kick(amount: number): void {
    this.prof = fxProfile();
    if (this.prof.shake <= 0) return;
    this.shakeAmp = Math.max(this.shakeAmp, amount * this.prof.shake);
    this.shakeT = 0.22;
  }

  /** Hold the picture for a blink on a big hit (the game keeps running). */
  hitStop(ms: number): void {
    this.prof = fxProfile();
    if (this.prof.hitStop <= 0) return;
    this.holdUntil = performance.now() + ms * this.prof.hitStop;
  }

  /** Per frame: move particles (in ticks, 20 per second) and place the numbers. */
  /** `viewH`: the height in device pixels of the view drawn (a Customize preview); the whole screen when left out. */
  frame(dt: number, camera: THREE.Camera, viewH?: number): void {
    const k = dt * 20;
    let n = 0;
    for (let i = this.ps.length - 1; i >= 0; i--) {
      const p = this.ps[i]!;
      if (p.delay && p.delay > 0) {
        p.delay -= k;
        continue;
      }
      p.life -= k;
      if (p.life <= 0) {
        this.ps.splice(i, 1);
        continue;
      }
      p.x += p.vx * k;
      p.y += p.vy * k;
      p.z += p.vz * k;
      p.vy -= p.grav * k;
      if (p.floor !== undefined && p.y < p.floor) {
        // Bits with a floor land on it and slide to a stop (Kill shatter).
        p.y = p.floor;
        p.vy = 0;
        p.vx *= 0.5;
        p.vz *= 0.5;
      }
      const drag = Math.pow(0.9, k);
      p.vx *= drag;
      p.vz *= drag;
    }
    for (const p of this.ps) {
      if (p.delay && p.delay > 0) continue;
      this.shape[n] = p.shape ?? 0;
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
    for (const a of ['position', 'color', 'size', 'shape'] as const) (this.geo.getAttribute(a) as THREE.BufferAttribute).needsUpdate = true;
    (this.points.material as THREE.ShaderMaterial).uniforms['scale']!.value = (viewH ?? engine.renderer?.domElement.height ?? innerHeight) / 2 / Math.tan((((camera instanceof THREE.PerspectiveCamera ? camera.fov : engine.camera.fov) / 2) * Math.PI) / 180);

    for (let i = this.nums.length - 1; i >= 0; i--) {
      const d = this.nums[i]!;
      d.t += dt;
      if (d.t > 0.9) {
        d.el.remove();
        this.nums.splice(i, 1);
        continue;
      }
      const m = numberMotion(settings.s.hudStyle.numMove, d.t, d.dx);
      this.v.set(d.x, d.y + m.up, d.z).project(camera);
      if (this.v.z > 1) {
        d.el.style.opacity = '0';
        continue;
      }
      const sx = (this.v.x * 0.5 + 0.5) * innerWidth + m.x;
      const sy = (-this.v.y * 0.5 + 0.5) * innerHeight + m.y;
      d.el.style.transform = `translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px) translate(-50%, -50%) scale(${m.s.toFixed(2)})`;
      d.el.style.opacity = m.o.toFixed(2);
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
    this.parent.remove(this.points);
    this.geo.dispose();
    (this.points.material as THREE.Material).dispose();
    this.tex.dispose();
    for (const d of this.nums) d.el.remove();
    this.nums = [];
  }
}
