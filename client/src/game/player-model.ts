/**
 * A blocky player: Minecraft's proportions and 64x64 skin layout (slim arms), animated with Minecraft's own
 * HumanoidModel numbers (walk cycle, attack swing timed to the hit, sneaking, breathing sway, hurt flash, falling
 * over on death), holding its item with Minecraft's hold transform (stage 1 RESEARCH.md, tools/art/models.py).
 * Units inside the model are skin pixels; the whole model is scaled 0.9375/16 like Minecraft's player renderer.
 */
import * as THREE from 'three';
import { itemGeometry, pixelTexture } from './textures.ts';

const PI = Math.PI;

/** Box geometry with Minecraft skin UVs: texture offset (u, v), size w x h x d, faces as seen from outside. */
function skinBox(u: number, v: number, w: number, h: number, d: number, lo: [number, number, number], inflate = 0): THREE.BufferGeometry {
  const [x0, y0, z0] = [lo[0] - inflate, lo[1] - inflate, lo[2] - inflate];
  const [x1, y1, z1] = [lo[0] + w + inflate, lo[1] + h + inflate, lo[2] + d + inflate];
  const pos: number[] = [], uv: number[] = [], nrm: number[] = [];
  const S = 64;
  const face = (c: number[][], n: number[], px: number, py: number, pw: number, ph: number) => {
    const ua = px / S, ub = (px + pw) / S, va = 1 - (py + ph) / S, vb = 1 - py / S;
    const uvs = [[ua, va], [ub, va], [ub, vb], [ua, vb]];
    for (const i of [0, 1, 2, 0, 2, 3]) {
      pos.push(...(c[i] as [number, number, number]));
      uv.push(...(uvs[i] as [number, number]));
      nrm.push(...(n as [number, number, number]));
    }
  };
  // Corners: bottom-left, bottom-right, top-right, top-left as seen from outside (the model faces +z).
  face([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [0, 0, 1], u + d, v + d, w, h); // front
  face([[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], [0, 0, -1], u + d + w + d, v + d, w, h); // back
  face([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], [-1, 0, 0], u, v + d, d, h); // right side (-x)
  face([[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], [1, 0, 0], u + d + w, v + d, d, h); // left side (+x)
  face([[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], [0, 1, 0], u + d, v, w, d); // top
  face([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], [0, -1, 0], u + d + w, v, w, d); // bottom
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  return g;
}

// Shared geometry for every player (slim arms: 3 pixels wide, half a pixel lower).
let GEO: Record<string, THREE.BufferGeometry> | null = null;
function geo(): Record<string, THREE.BufferGeometry> {
  if (!GEO) {
    GEO = {
      head: skinBox(0, 0, 8, 8, 8, [-4, 0, -4]),
      hat: skinBox(32, 0, 8, 8, 8, [-4, 0, -4], 0.5),
      body: skinBox(16, 16, 8, 12, 4, [-4, -12, -2]),
      rarm: skinBox(40, 16, 3, 12, 4, [-2, -10, -2]),
      larm: skinBox(32, 48, 3, 12, 4, [-1, -10, -2]),
      rleg: skinBox(0, 16, 4, 12, 4, [-2, -12, -2]),
      lleg: skinBox(16, 48, 4, 12, 4, [-2, -12, -2]),
    };
  }
  return GEO;
}

export interface Pose {
  /** Head look, degrees (pitch > 0 looks down). */
  headPitch: number;
  /** Head yaw minus body yaw, degrees. */
  headYaw: number;
  limbSwing: number;
  limbAmount: number;
  /** Attack swing progress 0..1, 0 when not swinging. */
  attack: number;
  crouch: boolean;
  /** Ticks alive, for the breathing sway. */
  age: number;
  holding: boolean;
}

type Ang = [number, number, number];

/** Minecraft's HumanoidModel.setupAnim for a player (right hand holding an item), in its own frame (y down). */
function mcPose(p: Pose): { A: Record<string, Ang>; P: Record<string, Ang> } {
  const hx = (p.headPitch * PI) / 180, hy = (p.headYaw * PI) / 180;
  const ls = p.limbSwing, la = p.limbAmount;
  const A: Record<string, Ang> = { head: [hx, hy, 0], body: [0, 0, 0], rarm: [0, 0, 0], larm: [0, 0, 0], rleg: [0, 0, 0], lleg: [0, 0, 0] };
  const P: Record<string, Ang> = { head: [0, 0, 0], body: [0, 0, 0], rarm: [-5, 2, 0], larm: [5, 2, 0], rleg: [-1.9, 12, 0], lleg: [1.9, 12, 0] };
  A['rarm']![0] = Math.cos(ls * 0.6662 + PI) * 2 * la * 0.5;
  A['larm']![0] = Math.cos(ls * 0.6662) * 2 * la * 0.5;
  A['rleg']![0] = Math.cos(ls * 0.6662) * 1.4 * la;
  A['lleg']![0] = Math.cos(ls * 0.6662 + PI) * 1.4 * la;
  if (p.holding) {
    A['rarm']![0] = A['rarm']![0] * 0.5 - PI / 10;
    A['rarm']![1] = 0;
  }
  if (p.attack > 0) {
    const f = p.attack;
    const by = Math.sin(Math.sqrt(f) * 2 * PI) * 0.2;
    A['body']![1] = by;
    P['rarm']![2] = Math.sin(by) * 5;
    P['rarm']![0] = -Math.cos(by) * 5;
    P['larm']![2] = -Math.sin(by) * 5;
    P['larm']![0] = Math.cos(by) * 5;
    A['rarm']![1] += by;
    A['larm']![1] += by;
    A['larm']![0] += by;
    const g = 1 - (1 - f) ** 4;
    const f1 = Math.sin(g * PI);
    const f2 = Math.sin(f * PI) * -(A['head']![0] - 0.7) * 0.75;
    A['rarm']![0] -= f1 * 1.2 + f2;
    A['rarm']![1] += by * 2;
    A['rarm']![2] += Math.sin(f * PI) * -0.4;
  }
  if (p.crouch) {
    A['body']![0] = 0.5;
    A['rarm']![0] += 0.4;
    A['larm']![0] += 0.4;
    P['rleg']![2] = P['lleg']![2] = 4;
    P['rleg']![1] = P['lleg']![1] = 12.2;
    P['head']![1] = 4.2;
    P['body']![1] = 3.2;
    P['rarm']![1] = P['larm']![1] = 5.2;
  }
  A['rarm']![2] += Math.cos(p.age * 0.09) * 0.05 + 0.05;
  A['larm']![2] -= Math.cos(p.age * 0.09) * 0.05 + 0.05;
  A['rarm']![0] += Math.sin(p.age * 0.067) * 0.05;
  A['larm']![0] -= Math.sin(p.age * 0.067) * 0.05;
  return { A, P };
}

/** Minecraft's third-person hold for a sword (ItemInHandLayer + the handheld display transform), in arm space. */
function heldMatrix(): THREE.Matrix4 {
  const d = (deg: number) => (deg * PI) / 180;
  const D3 = new THREE.Matrix4().makeScale(1, -1, -1);
  const m = new THREE.Matrix4().makeTranslation(0.5, 0, 0);
  m.multiply(D3)
    .multiply(new THREE.Matrix4().makeRotationX(d(-90)))
    .multiply(new THREE.Matrix4().makeRotationY(d(180)))
    .multiply(new THREE.Matrix4().makeTranslation(1, 2, -10))
    // handheld thirdperson_righthand: rotation (0, -90, 55), translation (0, 4, 0.5), scale 0.85
    .multiply(new THREE.Matrix4().makeTranslation(0, 4, 0.5))
    .multiply(new THREE.Matrix4().makeRotationY(d(-90)))
    .multiply(new THREE.Matrix4().makeRotationZ(d(55)))
    .multiply(new THREE.Matrix4().makeScale(0.85, 0.85, 0.85));
  return m;
}

const shadowTex = (() => {
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const g = c.getContext('2d')!;
  const grd = g.createRadialGradient(16, 16, 2, 16, 16, 16);
  grd.addColorStop(0, 'rgba(0,0,0,0.55)');
  grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 32, 32);
  return new THREE.CanvasTexture(c);
})();

export class PlayerModel {
  readonly root = new THREE.Group();
  readonly shadow: THREE.Mesh;
  private parts: Record<string, THREE.Group> = {};
  private mat: THREE.MeshLambertMaterial;
  private itemMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  private item: THREE.Mesh | null = null;
  // animation state (Minecraft keeps these per entity)
  limbSwing = 0;
  limbAmount = 0;
  bodyYaw = 0;
  deathTicks = 0;

  private readonly holding: boolean;

  constructor(skin: string, holding: string | null = 'sword') {
    this.holding = !!holding;
    this.mat = new THREE.MeshLambertMaterial({ alphaTest: 0.5 });
    void pixelTexture(`/assets/skins/${skin}.png`).then((t) => {
      this.mat.map = t;
      this.mat.needsUpdate = true;
    });
    const g = geo();
    const pivots: Record<string, [number, number, number]> = {
      head: [0, 24, 0], body: [0, 24, 0], rarm: [-5, 21.5, 0], larm: [5, 21.5, 0], rleg: [-1.9, 12, 0], lleg: [1.9, 12, 0],
    };
    const model = new THREE.Group();
    model.scale.setScalar(0.9375 / 16);
    for (const k of Object.keys(pivots)) {
      const grp = new THREE.Group();
      grp.rotation.order = 'ZYX';
      grp.position.set(...pivots[k]!);
      grp.add(new THREE.Mesh(g[k]!, this.mat));
      if (k === 'head') grp.add(new THREE.Mesh(g['hat']!, this.mat));
      this.parts[k] = grp;
      model.add(grp);
    }
    this.root.add(model);
    if (holding) {
      void itemGeometry(holding).then((ig) => {
        this.item = new THREE.Mesh(ig, this.itemMat);
        this.item.matrixAutoUpdate = false;
        this.item.matrix.copy(heldMatrix());
        this.parts['rarm']!.add(this.item);
      });
    }
    this.shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }));
    this.shadow.rotation.x = -PI / 2;
    this.shadow.renderOrder = 1;
  }

  setSkin(skin: string): void {
    void pixelTexture(`/assets/skins/${skin}.png`).then((t) => {
      this.mat.map = t;
      this.mat.needsUpdate = true;
    });
  }

  /** Advance the walk animation by `ticks` for a horizontal move of `dist` blocks per tick (LivingEntity.walkAnimation). */
  walk(distPerTick: number, ticks: number): void {
    const target = Math.min(distPerTick * 4, 1);
    const k = 1 - Math.pow(0.6, ticks);
    this.limbAmount += (target - this.limbAmount) * k;
    this.limbSwing += this.limbAmount * ticks;
  }

  /**
   * Place and pose the model. yaw/pitch in degrees (Minecraft's), hurt 0..1 for the red flash, dead for the fall.
   */
  update(o: { x: number; y: number; z: number; yaw: number; pitch: number; moving: boolean; attack: number; crouch: boolean; age: number; hurt: number; dead: boolean; dt: number; groundY: number; visible: boolean }): void {
    this.root.visible = o.visible;
    this.shadow.visible = o.visible;
    if (!o.visible) return;
    // The body follows the head when moving, and turns only past 50 degrees when standing (LivingEntity body rotation).
    let diff = ((o.yaw - this.bodyYaw + 540) % 360) - 180;
    const t = 1 - Math.pow(o.moving ? 0.0005 : 0.02, o.dt);
    if (o.moving) this.bodyYaw += diff * t;
    else if (Math.abs(diff) > 50) this.bodyYaw += (diff - Math.sign(diff) * 50);
    diff = ((o.yaw - this.bodyYaw + 540) % 360) - 180;
    this.root.position.set(o.x, o.y - (o.crouch && !o.dead ? 0.125 : 0), o.z); // Minecraft lowers a sneaking player 1/8 block
    this.root.rotation.set(0, (-this.bodyYaw * PI) / 180, 0);
    if (o.dead) this.deathTicks = Math.min(20, this.deathTicks + o.dt * 20);
    else this.deathTicks = 0;
    const fall = Math.min(1, Math.sqrt(Math.max(0, (this.deathTicks - 1) / 20) * 1.6));
    this.root.rotation.z = (fall * PI) / 2;
    const { A, P } = mcPose({ headPitch: o.pitch, headYaw: diff, limbSwing: this.limbSwing, limbAmount: this.limbAmount, attack: o.attack, crouch: o.crouch, age: o.age, holding: this.holding });
    for (const k of Object.keys(this.parts)) {
      const a = A[k]!, p = P[k]!, g = this.parts[k]!;
      // Minecraft angles and pivots (y down from the neck) -> ours; slim arms sit half a pixel lower.
      g.rotation.set(a[0], -a[1], -a[2]);
      const drop = k === 'rarm' || k === 'larm' ? 0.5 : 0;
      g.position.set(p[0], 24 - p[1] - drop, -p[2]);
    }
    // Hurt flash: Minecraft tints the whole model red while hurtTime > 0.
    const r = o.hurt > 0 || o.dead ? 1 : 0;
    this.mat.color.setRGB(1, r ? 0.55 : 1, r ? 0.55 : 1);
    this.mat.emissive.setRGB(r ? 0.35 : 0, 0, 0);
    // Round shadow on the ground below, fading with height (Minecraft's entity shadow, radius 0.5).
    const h = Math.max(0, o.y - o.groundY);
    this.shadow.position.set(o.x, o.groundY + 0.01, o.z);
    const s = Math.max(0, 1 - h / 6);
    this.shadow.scale.setScalar(0.9 * Math.max(0.3, s));
    (this.shadow.material as THREE.MeshBasicMaterial).opacity = s * (o.dead ? 0.4 : 1);
  }

  dispose(): void {
    this.mat.dispose();
    this.itemMat.dispose();
    (this.shadow.material as THREE.Material).dispose();
    this.shadow.geometry.dispose();
  }
}
