/**
 * A blocky player: Minecraft's proportions and 64x64 skin layout (slim arms), animated with Minecraft's own
 * HumanoidModel numbers (walk cycle, attack swing timed to the hit, sneaking, breathing sway, hurt flash, falling
 * over on death), holding its item with Minecraft's hold transform (stage 1 RESEARCH.md, tools/art/models.py).
 * Units inside the model are skin pixels; the whole model is scaled 0.9375/16 like Minecraft's player renderer.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { skinEntry } from './skin-art.ts';
import { appearanceOf, type Appearance } from '../../../shared/src/cosmetics/look.ts';
import { capeArtOf, capeBack, capeFace, wornBoxes, type CapeArt, type WBox } from '../../../shared/src/cosmetics/wearables.ts';
import { THIRD_PERSON, THIRD_PERSON_BLOCKING, THIRD_PERSON_THROW, displayMatrix, heldGeometry, heldKind, heldLook, heldMaterial, lerpDisplay, raiseEase } from './held.ts';
import { applyAct } from './poses.ts';
import { skinBox } from './skin-box.ts';
import { armorMaterial, armorPart, type BodyPart } from './armor-model.ts';
import { wornAt, type ArmorCode } from '../../../shared/src/config/armor.ts';
import { TEAM_HEX, cloth } from './teams.ts';
import { SHIELD, type ItemId, type UseKind } from '../../../shared/src/config/game.ts';
import { gearOf } from '../../../shared/src/cosmetics/gear.ts';
import { settings } from '../core/settings.ts';

const PI = Math.PI;

/** The parts a pose blend moves (Smooth swings and poses). Not the head: where a player looks always stays exact. */
const BLEND_PARTS = ['body', 'rarm', 'larm', 'rleg', 'lleg'] as const;
type Shown = Record<string, { a: Ang; p: Ang }>;

/**
 * The front of each body part in the 64x64 skin (x, y, width, height), for the colours of the Kill shatter bits.
 * Right arm in its slim width; the left arm and leg have their own places in the skin.
 */
const PART_FACE: Record<string, [number, number, number, number]> = {
  head: [8, 8, 8, 8], body: [20, 20, 8, 12], rarm: [44, 20, 3, 12], larm: [36, 52, 3, 12], rleg: [4, 20, 4, 12], lleg: [20, 52, 4, 12],
};

// Shared geometry for every player. Slim arms are 3 pixels wide and half a pixel lower; classic arms are 4 wide.
// The second layer (hair, jacket, sleeves, trouser legs) sits a little outside the base and is see-through where
// the skin leaves it empty, which skins drawn from parts always do below the head.
let GEO: Record<string, THREE.BufferGeometry> | null = null;
function geo(): Record<string, THREE.BufferGeometry> {
  if (!GEO) {
    GEO = {
      head: skinBox(0, 0, 8, 8, 8, [-4, 0, -4]),
      hat: skinBox(32, 0, 8, 8, 8, [-4, 0, -4], 0.5),
      body: skinBox(16, 16, 8, 12, 4, [-4, -12, -2]),
      jacket: skinBox(16, 32, 8, 12, 4, [-4, -12, -2], 0.25),
      rarm_s: skinBox(40, 16, 3, 12, 4, [-2, -10, -2]),
      larm_s: skinBox(32, 48, 3, 12, 4, [-1, -10, -2]),
      rarm_c: skinBox(40, 16, 4, 12, 4, [-3, -10, -2]),
      larm_c: skinBox(32, 48, 4, 12, 4, [-1, -10, -2]),
      rsleeve_s: skinBox(40, 32, 3, 12, 4, [-2, -10, -2], 0.25),
      lsleeve_s: skinBox(48, 48, 3, 12, 4, [-1, -10, -2], 0.25),
      rsleeve_c: skinBox(40, 32, 4, 12, 4, [-3, -10, -2], 0.25),
      lsleeve_c: skinBox(48, 48, 4, 12, 4, [-1, -10, -2], 0.25),
      rleg: skinBox(0, 16, 4, 12, 4, [-2, -12, -2]),
      lleg: skinBox(16, 48, 4, 12, 4, [-2, -12, -2]),
      rpants: skinBox(0, 32, 4, 12, 4, [-2, -12, -2], 0.25),
      lpants: skinBox(0, 48, 4, 12, 4, [-2, -12, -2], 0.25),
      cape: skinBox(0, 0, 10, 16, 1, [-5, -16, -1], 0, 32, 32),
    };
  }
  return GEO;
}

/** Two boxes of one part (skin and second layer) as one piece: half as many draws, for the players in a match. */
const joined = new Map<string, THREE.BufferGeometry>();
function join(a: string, b: string): THREE.BufferGeometry {
  let g = joined.get(a + b);
  if (!g) joined.set(a + b, (g = mergeGeometries([geo()[a]!, geo()[b]!]) ?? geo()[a]!));
  return g;
}

/** The right arm's box (the first-person bare hand uses it too). */
export function armGeometry(slim = true): THREE.BufferGeometry {
  return geo()[slim ? 'rarm_s' : 'rarm_c']!;
}

/**
 * Hats and accessories: all boxes on one body part are one piece with the colors in its corners, so a hat of eight
 * boxes is one draw and not eight (measured 2026-12-23 with eight players: about ten draws less for each of them).
 */
const wornMat = new THREE.MeshLambertMaterial({ vertexColors: true });
function wearableMesh(boxes: readonly WBox[]): THREE.Mesh | null {
  const c = new THREE.Color();
  const g = mergeGeometries(boxes.map((b) => {
    const [x0, y0, z0] = b.from, [x1, y1, z1] = b.to;
    const box = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0);
    box.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    c.set(`#${b.color}`);
    const n = box.getAttribute('position').count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
    box.setAttribute('color', new THREE.BufferAttribute(a, 3));
    return box;
  }));
  return g ? new THREE.Mesh(g, wornMat) : null;
}

// Cape textures: 32x32 canvases in Minecraft's cape layout (outside at the back, a darker inside).
const capeTex = new Map<string, THREE.CanvasTexture>();
function capeTexture(art: CapeArt): THREE.CanvasTexture {
  const id = `${art.pattern}|${art.base}|${art.second}`;
  let t = capeTex.get(id);
  if (!t) {
    const c = document.createElement('canvas');
    c.width = c.height = 32;
    const g = c.getContext('2d')!;
    const paint = (x0: number, y0: number, rows: string[][], k: number) => {
      rows.forEach((row, y) => row.forEach((col, x) => {
        const n = parseInt(col, 16);
        g.fillStyle = `rgb(${((n >> 16) & 255) * k},${((n >> 8) & 255) * k},${(n & 255) * k})`;
        g.fillRect(x0 + x, y0 + y, 1, 1);
      }));
    };
    const outside = capeFace(art, false), inside = capeFace(art, true);
    paint(12, 1, outside, 1); // back face: what others see
    paint(1, 1, inside, 0.78); // front face, against the body
    paint(0, 1, inside.map((r) => r.slice(0, 1)), 0.7); // sides and edges
    paint(11, 1, inside.map((r) => r.slice(0, 1)), 0.7);
    paint(1, 0, [inside[0]!], 0.9);
    paint(11, 0, [inside[0]!], 0.6);
    t = new THREE.CanvasTexture(c);
    t.magFilter = THREE.NearestFilter;
    t.minFilter = THREE.NearestFilter;
    t.generateMipmaps = false;
    t.colorSpace = THREE.SRGBColorSpace;
    capeTex.set(id, t);
    // Own colors: every color tried makes a new one. three.js loads one again if it is still needed.
    if (capeTex.size > 40) {
      const old = capeTex.keys().next().value!;
      capeTex.get(old)!.dispose();
      capeTex.delete(old);
    }
  }
  return t;
}

/** HumanoidModel.ArmPose: what each arm is doing. */
export type ArmPose = 'empty' | 'item' | 'block' | 'bow' | 'throw';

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
  right: ArmPose;
  left: ArmPose;
  /** How far up a blocking arm is, 0 (just held) to 1 (up). */
  raise: number;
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
  // poseRightArm and poseLeftArm.
  const hx0 = A['head']![0], hy0 = A['head']![1];
  for (const [side, pose] of [['r', p.right], ['l', p.left]] as const) {
    const arm = A[side === 'r' ? 'rarm' : 'larm']!;
    const k = side === 'r' ? 1 : -1;
    if (pose === 'item') {
      arm[0] = arm[0] * 0.5 - PI / 10;
      arm[1] = 0;
    } else if (pose === 'block') {
      arm[0] = arm[0] * 0.5 - (PI / 10 + (0.9424779 - PI / 10) * p.raise);
      arm[1] = -k * (PI / 6) * p.raise;
    } else if (pose === 'throw') {
      // A trident drawn back over the shoulder (Minecraft's THROW_SPEAR), following the look up and down.
      arm[0] = arm[0] * 0.3 - PI * 0.94 + hx0 * 0.6;
      arm[1] = k * 0.12 + hy0 * 0.6;
    }
  }
  if (p.right === 'bow' || p.left === 'bow') {
    const extra = p.right === 'bow' ? 0 : -0.4;
    A['rarm']![1] = -0.1 + hy0 + extra;
    A['larm']![1] = 0.1 + hy0 + (p.right === 'bow' ? 0.4 : 0);
    A['rarm']![0] = -PI / 2 + hx0;
    A['larm']![0] = -PI / 2 + hx0;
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

/** From the middle of the shield to just behind its back, in pixels (it is 0.6 thick: heldGeometry). */
const SHIELD_BACK = 0.35;

/**
 * Minecraft's third-person hold (PlayerModel.translateToHand with the slim-arm half pixel, ItemInHandLayer's turn
 * and offset, then the item's thirdperson display transform), in the arm's space. Units are skin pixels. `raise`: how far
 * up a shield is, 0 to 1. A shield rests against the arm: it moves out along its face until the whole arm is behind it
 * (the turning arm pushed its hand through the front).
 */
function heldMatrix(id: ItemId, left: boolean, raise: number, slim = true, thrown = false): THREE.Matrix4 {
  const d = (deg: number) => (deg * PI) / 180;
  const k = left ? -1 : 1;
  const D3 = new THREE.Matrix4().makeScale(1, -1, -1); // Minecraft's y-down model space into ours
  const kind = heldKind(id);
  const m = new THREE.Matrix4().makeTranslation(slim ? 0.5 * k : 0, 0, 0); // translateToHand: slim arms shift half a pixel
  m.multiply(D3)
    .multiply(new THREE.Matrix4().makeRotationX(d(-90)))
    .multiply(new THREE.Matrix4().makeRotationY(d(180)))
    .multiply(new THREE.Matrix4().makeTranslation(k, 2, -10))
    .multiply(displayMatrix(kind === 'shield' && raise > 0 ? lerpDisplay(THIRD_PERSON.shield, THIRD_PERSON_BLOCKING, raise) : thrown ? THIRD_PERSON_THROW : THIRD_PERSON[kind], left, 1));
  if (kind === 'shield') {
    const toShield = m.clone().invert(), v = new THREE.Vector3();
    const inner = -1.25, outer = slim ? 2.25 : 3.25; // the arm with its sleeve
    let front = -Infinity;
    for (const x of [inner, outer]) for (const y of [-10.25, 2.25]) for (const z of [-2.25, 2.25]) front = Math.max(front, v.set(-k * x, y, z).applyMatrix4(toShield).z);
    const push = front + SHIELD_BACK;
    if (push > 0) m.multiply(new THREE.Matrix4().makeTranslation(0, 0, push));
  }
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

let padGeo: THREE.BoxGeometry | null = null;
const teamMats: THREE.MeshLambertMaterial[] = [];
const teamMat = (side: number): THREE.MeshLambertMaterial => (teamMats[side] ??= new THREE.MeshLambertMaterial({ color: TEAM_HEX[side] ?? TEAM_HEX[0] }));

export class PlayerModel {
  readonly root = new THREE.Group();
  readonly shadow: THREE.Mesh;
  private parts: Record<string, THREE.Group> = {};
  private mat: THREE.MeshLambertMaterial;
  private itemMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  /** Item meshes in the right (main) and left (off) hand, and what they show. */
  private items: [{ id: ItemId | null; mesh: THREE.Mesh | null }, { id: ItemId | null; mesh: THREE.Mesh | null }] = [{ id: null, mesh: null }, { id: null, mesh: null }];
  // animation state (Minecraft keeps these per entity)
  limbSwing = 0;
  limbAmount = 0;
  bodyYaw = 0;
  deathTicks = 0;
  /**
   * Part 3 of the AAA look (docs/aaa/PLAN.md), each following its own switch in Settings, Effects. Drawing only.
   * Smooth walking: the walking speed evened out over about a tenth of a second.
   */
  private speedS = 0;
  /** Smooth swings and poses: what the body, arms and legs showed last frame, and a blend from it after a change. */
  private shown: Shown | null = null;
  private poseKey = '';
  private lastAttack = 0;
  private blend: { from: Shown; t: number; len: number } | null = null;
  /** The shield's way up and down: 0 held, 1 up (blocking), and the hand it is in. */
  private raise = 0;
  private raiseLeft = true;
  /** Hit reactions: seconds since the last hit, and the way it pushed (world x and z). Stronger hits: the white flash. */
  private flinchT = 9;
  private flinchDir: [number, number] = [0, 0];
  private flashT = 9;
  /** Kill shatter: the body broke into bits and stays hidden until the player is back. */
  shattered = false;

  /** The look code shown, whether it is this player's own (own custom skins always show), and its arm type. */
  private code = '';
  private own = false;
  private slim = true;
  private model = new THREE.Group();
  private armMeshes: THREE.Mesh[] = [];
  private worn: THREE.Object3D[] = [];
  private cape: THREE.Group | null = null;
  private capeAngle = 0.1;
  /** Weapon looks and shield design for the items in hand (cosmetics/gear.ts). */
  private gearCode = '';
  private gear = gearOf('');

  /** `light`: every body part is one piece (in a match). The skin editor needs the two layers apart. */
  constructor(skin: string, holding: ItemId | null = 'diamond_sword', own = false, private readonly light = false) {
    this.mat = new THREE.MeshLambertMaterial({ alphaTest: 0.5 });
    const g = geo();
    const pivots: Record<string, [number, number, number]> = {
      head: [0, 24, 0], body: [0, 24, 0], rarm: [-5, 21.5, 0], larm: [5, 21.5, 0], rleg: [-1.9, 12, 0], lleg: [1.9, 12, 0],
    };
    const model = this.model;
    model.scale.setScalar(0.9375 / 16);
    const layer: Record<string, string> = { head: 'hat', body: 'jacket', rleg: 'rpants', lleg: 'lpants' };
    for (const k of Object.keys(pivots)) {
      const grp = new THREE.Group();
      grp.rotation.order = 'ZYX';
      grp.position.set(...pivots[k]!);
      if (k !== 'rarm' && k !== 'larm') {
        if (light) grp.add(new THREE.Mesh(join(k, layer[k]!), this.mat));
        else grp.add(new THREE.Mesh(g[k]!, this.mat), new THREE.Mesh(g[layer[k]!]!, this.mat));
      }
      this.parts[k] = grp;
      model.add(grp);
    }
    this.root.add(model);
    this.setSkin(skin, own);
    this.setItems(holding, null);
    this.shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }));
    this.shadow.rotation.x = -PI / 2;
    this.shadow.renderOrder = 1;
  }

  /** Show a look code: premade id, parts look or custom skin, with its cape, hat and accessory. */
  setSkin(code: string, own = this.own): void {
    if (code === this.code && own === this.own) return;
    this.code = code;
    this.own = own;
    const a = appearanceOf(code);
    const e = skinEntry(code, own);
    this.mat.map = e.tex;
    this.mat.needsUpdate = true;
    void e.ready.then(() => {
      if (this.code === code) this.mat.needsUpdate = true;
    });
    this.setArms(a.look.arms !== 'classic');
    this.setWearables(a);
  }

  /** Draw the same look again (a custom skin was hidden or shown). */
  redrawSkin(): void {
    const code = this.code;
    this.code = '';
    this.setSkin(code);
  }

  /** Show a texture directly (the skin editor's live drawing), with slim or classic arms. */
  useTexture(tex: THREE.Texture, slim: boolean): void {
    if (this.mat.map !== tex) {
      this.mat.map = tex;
      this.mat.needsUpdate = true;
    }
    this.code = '';
    this.setArms(slim);
  }

  /** The boxes the skin is drawn on, by body part and layer: what the skin editor paints on, shows and hides. */
  skinMeshes(): { part: string; top: boolean; mesh: THREE.Mesh }[] {
    const arms = this.armMeshes;
    return Object.keys(this.parts).flatMap((part) => {
      const two = part === 'rarm' ? arms.slice(0, 2) : part === 'larm' ? arms.slice(2, 4) : this.parts[part]!.children.slice(0, 2) as THREE.Mesh[];
      return two.map((mesh, i) => ({ part, top: i === 1, mesh }));
    });
  }

  private setArms(slim: boolean): void {
    if (this.armMeshes.length && slim === this.slim) return;
    this.slim = slim;
    for (const m of this.armMeshes) m.parent?.remove(m);
    const g = geo();
    const t = slim ? 's' : 'c';
    this.armMeshes = this.light ? [new THREE.Mesh(join(`rarm_${t}`, `rsleeve_${t}`), this.mat), new THREE.Mesh(join(`larm_${t}`, `lsleeve_${t}`), this.mat)] : [
      new THREE.Mesh(g[`rarm_${t}`]!, this.mat), new THREE.Mesh(g[`rsleeve_${t}`]!, this.mat),
      new THREE.Mesh(g[`larm_${t}`]!, this.mat), new THREE.Mesh(g[`lsleeve_${t}`]!, this.mat),
    ];
    const half = this.armMeshes.length / 2;
    this.parts['rarm']!.add(...this.armMeshes.slice(0, half));
    this.parts['larm']!.add(...this.armMeshes.slice(half));
    for (const [i, it] of this.items.entries()) if (it.mesh && it.id) it.mesh.matrix.copy(heldMatrix(it.id, i === 1, 0, slim));
  }

  /** Hats and accessories have their own box geometry; the cape shares its geometry but has its own material. */
  private dropWorn(): void {
    for (const o of this.worn) {
      o.parent?.remove(o);
      if (o === this.cape) ((o.children[0] as THREE.Mesh).material as THREE.Material).dispose();
      else (o as THREE.Mesh).geometry.dispose();
    }
    this.worn = [];
    this.cape = null;
  }

  private setWearables(a: Appearance): void {
    this.dropWorn();
    const byPart = new Map<BodyPart, WBox[]>();
    for (const b of wornBoxes(a)) byPart.set(b.part, [...(byPart.get(b.part) ?? []), b]);
    for (const [part, boxes] of byPart) {
      const m = wearableMesh(boxes);
      if (!m) continue;
      this.parts[part]!.add(m);
      this.worn.push(m);
    }
    this.hatted = a.hat !== 'none' && !!a.hat;
    const art = capeArtOf(a);
    if (art) {
      const grp = new THREE.Group();
      const mat = new THREE.MeshLambertMaterial({ map: capeTexture(art) });
      const mesh = new THREE.Mesh(geo()['cape']!, mat);
      grp.add(mesh);
      // Hung from the shoulders at the back of the body (further back over a backpack or wings).
      this.capeZ = capeBack(a.acc);
      grp.position.set(0, 0, this.capeZ);
      this.parts['body']!.add(grp);
      this.cape = grp;
      this.worn.push(grp);
    }
  }

  /** The player's weapon looks and shield design (a gear code). Only colours change: shapes and sizes stay. */
  setGear(code: string): void {
    if (code === this.gearCode) return;
    const [a, b] = [this.items[0].id, this.items[1].id];
    const before = [a, b].map((id) => (id ? this.lookFor(id) : ''));
    this.gearCode = code;
    this.gear = gearOf(code);
    if ([a, b].every((id, i) => (id ? this.lookFor(id) : '') === before[i])) return;
    this.items[0].id = this.items[1].id = null;
    this.setItems(a, b);
  }

  private lookFor(id: ItemId): string {
    return id === 'wool' && this.team >= 0 ? cloth(this.team) : heldLook(this.gear, id);
  }

  /** The color of their wool, and in a match of teams with colors (stage 7) shoulders in it too. -1: none. */
  private team = -1;
  private pads: THREE.Mesh[] = [];
  private padded = false;
  setTeam(side: number, pads = true): void {
    if (side === this.team && pads === this.padded) return;
    this.team = side;
    this.padded = pads;
    for (const m of this.pads) m.parent?.remove(m);
    this.pads = side < 0 || !pads ? [] : (['rarm', 'larm'] as const).map((k) => {
      const m = new THREE.Mesh((padGeo ??= new THREE.BoxGeometry(4.9, 3.6, 4.9)), teamMat(side));
      m.position.set(k === 'rarm' ? -0.75 : 0.75, 0.55, 0);
      this.parts[k]!.add(m);
      return m;
    });
    const [a, b] = [this.items[0].id, this.items[1].id];
    this.items[0].id = this.items[1].id = null;
    this.setItems(a, b);
  }

  /** What they wear (config/armor.ts), over the skin. A hat of their own stays on instead of the helmet. */
  setArmor(code: ArmorCode): void {
    const want = settings.s.showArmor ? code : '----', key = `${want}|${this.slim}|${this.team}|${this.hatted}`;
    if (key === this.armorKey) return;
    this.armorKey = key;
    for (const m of this.armorMeshes) m.parent?.remove(m);
    this.armorMeshes = [];
    this.armorMat ??= armorMaterial();
    for (const part of Object.keys(this.parts) as BodyPart[]) {
      const g = armorPart(part, this.hatted ? `-${want.slice(1)}` : want, this.slim, this.team);
      if (!g) continue;
      const m = new THREE.Mesh(g, this.armorMat);
      this.parts[part]!.add(m);
      this.armorMeshes.push(m);
    }
    const plated = wornAt(want, 1) !== 'none';
    for (const m of this.pads) m.scale.setScalar(plated ? 1.34 : 1);
    if (this.cape) this.cape.position.z = this.capeZ - (plated ? 1 : 0);
  }
  private armorKey = '';
  private armorMeshes: THREE.Mesh[] = [];
  private armorMat: THREE.MeshLambertMaterial | null = null;
  private hatted = false;
  private capeZ = 0;

  /** What the player holds in the main (right) and off (left) hand. */
  setItems(main: ItemId | null, off: ItemId | null): void {
    for (const [i, id] of [[0, main], [1, off]] as const) {
      const slot = this.items[i]!;
      if (slot.id === id) continue;
      slot.id = id;
      if (slot.mesh) {
        slot.mesh.parent?.remove(slot.mesh);
        slot.mesh = null;
      }
      if (!id) continue;
      void heldGeometry(id, this.lookFor(id)).then((g) => {
        if (slot.id !== id) return;
        slot.mesh = new THREE.Mesh(g, heldMaterial(id) ?? this.itemMat);
        slot.mesh.matrixAutoUpdate = false;
        slot.mesh.matrix.copy(heldMatrix(id, i === 1, 0, this.slim));
        this.parts[i === 0 ? 'rarm' : 'larm']!.add(slot.mesh);
      });
    }
  }

  /** Advance the walk animation by `ticks` for a horizontal move of `dist` blocks per tick (LivingEntity.walkAnimation). */
  walk(distPerTick: number, ticks: number): void {
    let d = distPerTick;
    if (settings.s.animWalk) {
      // Smooth walking: an uneven connection moves the other player in uneven steps; even the speed out first.
      this.speedS += (distPerTick - this.speedS) * (1 - Math.exp(-ticks / 2));
      d = this.speedS;
    } else this.speedS = distPerTick;
    const target = Math.min(d * 4, 1);
    const k = 1 - Math.pow(0.6, ticks);
    this.limbAmount += (target - this.limbAmount) * k;
    this.limbSwing += this.limbAmount * ticks;
  }

  /** A hit landed on this player, pushing along (dx, dz) in the world: the flinch (Hit reactions) and the white flash (Stronger hits). */
  struck(dx: number, dz: number): void {
    const l = Math.hypot(dx, dz);
    this.flinchDir = l > 1e-4 ? [dx / l, dz / l] : [0, 0];
    this.flinchT = 0;
    this.flashT = 0;
  }

  /**
   * Kill shatter: `n` points spread over the body, in the world, each with the skin's colour of its part. Call after
   * update() in the same frame.
   */
  shatterBits(n: number): { x: number; y: number; z: number; c: [number, number, number] }[] {
    this.root.updateMatrixWorld(true);
    let px: Uint8ClampedArray | null = null;
    const img = this.mat.map?.image as CanvasImageSource | undefined;
    if (img) {
      try {
        const c = document.createElement('canvas');
        c.width = c.height = 64;
        const g = c.getContext('2d', { willReadFrequently: true })!;
        g.drawImage(img, 0, 0, 64, 64);
        px = g.getImageData(0, 0, 64, 64).data;
      } catch {
        px = null;
      }
    }
    const colour = (k: string): [number, number, number] => {
      const [fx, fy, fw, fh] = PART_FACE[k]!;
      for (let i = 0; px && i < 6; i++) {
        const x = fx + Math.floor(Math.random() * fw), y = fy + Math.floor(Math.random() * fh), j = (y * 64 + x) * 4;
        if (px[j + 3]! > 128) return [px[j]! / 255, px[j + 1]! / 255, px[j + 2]! / 255];
      }
      return [0.55, 0.55, 0.55];
    };
    const keys = Object.keys(PART_FACE);
    const out: { x: number; y: number; z: number; c: [number, number, number] }[] = [];
    const box = new THREE.Box3(), v = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      // The body and head get more bits than the thin arms and legs.
      const k = i % 4 === 0 ? 'body' : i % 4 === 1 ? 'head' : keys[2 + Math.floor(Math.random() * 4)]!;
      const mesh = this.parts[k]!.children.find((m): m is THREE.Mesh => (m as THREE.Mesh).isMesh);
      if (!mesh) continue;
      if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
      box.copy(mesh.geometry.boundingBox!);
      v.set(box.min.x + Math.random() * (box.max.x - box.min.x), box.min.y + Math.random() * (box.max.y - box.min.y), box.min.z + Math.random() * (box.max.z - box.min.z));
      v.applyMatrix4(mesh.matrixWorld);
      out.push({ x: v.x, y: v.y, z: v.z, c: colour(k) });
    }
    return out;
  }

  /** Smooth swings and poses: a pose change, or a swing started again mid-swing, blends from what was shown. */
  private smoothPose(A: Record<string, Ang>, P: Record<string, Ang>, key: string, attack: number, dt: number): void {
    const restart = attack > 0 && this.lastAttack > 0.2 && attack < this.lastAttack - 0.15;
    this.lastAttack = attack;
    const changed = key !== this.poseKey;
    this.poseKey = key;
    if ((changed || restart) && this.shown) this.blend = { from: this.shown, t: 0, len: restart ? 0.07 : 0.12 };
    if (this.blend) {
      this.blend.t += dt;
      const t = Math.min(1, this.blend.t / this.blend.len), e = t * t * (3 - 2 * t);
      for (const k of BLEND_PARTS) {
        const f = this.blend.from[k]!, a = A[k]!, p = P[k]!;
        for (let i = 0; i < 3; i++) {
          a[i] = f.a[i]! + (a[i]! - f.a[i]!) * e;
          p[i] = f.p[i]! + (p[i]! - f.p[i]!) * e;
        }
      }
      if (t >= 1) this.blend = null;
    }
    const next: Shown = {};
    for (const k of BLEND_PARTS) next[k] = { a: [...A[k]!] as Ang, p: [...P[k]!] as Ang };
    this.shown = next;
  }

  /**
   * Place and pose the model. yaw/pitch in degrees (Minecraft's), hurt 0..1 for the red flash, dead for the fall.
   */
  update(o: { x: number; y: number; z: number; yaw: number; pitch: number; moving: boolean; attack: number; crouch: boolean; age: number; hurt: number; dead: boolean; dt: number; groundY: number; visible: boolean; using?: UseKind; useOff?: boolean; useTicks?: number; act?: { id: string; t: number } | null }): void {
    const s = settings.s;
    if (!o.dead) this.shattered = false;
    const shown = o.visible && !(o.dead && this.shattered);
    this.root.visible = shown;
    this.shadow.visible = shown;
    if (!shown) return;
    // The body follows the head when moving, and turns only past 50 degrees when standing (LivingEntity body rotation).
    // Smooth walking: still moving through a frame the connection left still, and the body eases round instead of snapping.
    const moving = o.moving || (s.animWalk && this.speedS > 0.004);
    let diff = ((o.yaw - this.bodyYaw + 540) % 360) - 180;
    const t = 1 - Math.pow(moving ? 0.0005 : 0.02, o.dt);
    if (moving) this.bodyYaw += diff * t;
    else if (Math.abs(diff) > 50) this.bodyYaw += (diff - Math.sign(diff) * 50) * (s.animWalk ? 1 - Math.pow(0.0001, o.dt) : 1);
    diff = ((o.yaw - this.bodyYaw + 540) % 360) - 180;
    this.root.position.set(o.x, o.y - (o.crouch && !o.dead ? 0.125 : 0), o.z); // Minecraft lowers a sneaking player 1/8 block
    this.root.rotation.set(0, (-this.bodyYaw * PI) / 180, 0);
    if (o.dead) this.deathTicks = Math.min(20, this.deathTicks + o.dt * 20);
    else this.deathTicks = 0;
    const fall = Math.min(1, Math.sqrt(Math.max(0, (this.deathTicks - 1) / 20) * 1.6));
    this.root.rotation.z = (fall * PI) / 2;
    // A shield comes up over the ticks before it blocks and is all the way up only when it does (without `useTicks`:
    // up already). Without Smooth swings and poses it snaps up, at that same moment.
    if (o.using === 'shield') {
      const r = o.useTicks === undefined ? 1 : Math.min(1, o.useTicks / SHIELD.raiseTicks), step = 1 / SHIELD.raiseTicks;
      this.raiseLeft = !!o.useOff;
      this.raise = r >= 1 ? 1 : s.animSwing ? Math.min(0.95, Math.max(r, Math.min(r + step, this.raise + o.dt * 20 * step))) : 0;
    } else this.raise = s.animSwing && !o.dead ? Math.max(0, this.raise - o.dt / 0.12) : 0;
    const raise = raiseEase(this.raise);
    // PlayerRenderer.getArmPose: a raised shield blocks, a drawn bow takes both arms, anything else is just held.
    const pose = (i: 0 | 1): ArmPose => {
      if (!this.items[i]!.id) return 'empty';
      if (raise > 0 && this.raiseLeft === (i === 1)) return 'block';
      const u = o.using ?? 'none';
      return !!o.useOff !== (i === 1) ? 'item' : u === 'bow' ? 'bow' : u === 'trident' ? 'throw' : 'item';
    };
    const right = pose(0), left = pose(1);
    for (const [i, ps] of [[0, right], [1, left]] as const) {
      const it = this.items[i]!;
      if (it.mesh && it.id) it.mesh.matrix.copy(heldMatrix(it.id, i === 1, ps === 'block' ? raise : 0, this.slim, ps === 'throw'));
    }
    const { A, P } = mcPose({ headPitch: o.pitch, headYaw: diff, limbSwing: this.limbSwing, limbAmount: this.limbAmount, attack: o.attack, crouch: o.crouch, age: o.age, right, left, raise });
    // A victory pose or emote takes over the limbs it uses (drawing only: the game never sees it).
    const lower = o.act ? applyAct(A, P, o.act.id, o.act.t) : 0;
    if (s.animSwing && !o.dead) this.smoothPose(A, P, `${right}.${left}.${o.crouch ? 1 : 0}.${o.act?.id ?? ''}`.replace('block', 'item'), o.attack, o.dt); // the shield has its own way up
    else {
      this.blend = this.shown = null;
      this.poseKey = '';
    }
    // `lower` is in model pixels; the model group is scaled from pixels to blocks.
    this.model.position.y = -lower * this.model.scale.y;
    // Hit reactions: the body leans away from the blow and straightens again in about a third of a second.
    this.flinchT += o.dt;
    this.flashT += o.dt;
    const lean = s.animHit && !o.dead && this.flinchT < 0.32 ? Math.sin(PI * Math.sqrt(this.flinchT / 0.32)) * 0.2 : 0;
    if (lean) {
      // The push in the model's own frame (it faces +z; the root turns it by the body's yaw).
      const by = (-this.bodyYaw * PI) / 180, c = Math.cos(by), sn = Math.sin(by);
      const [dx, dz] = this.flinchDir;
      const lx = dx * c - dz * sn, lz = dx * sn + dz * c;
      this.model.rotation.set(lean * lz, 0, -lean * lx);
    } else this.model.rotation.set(0, 0, 0);
    for (const k of Object.keys(this.parts)) {
      const a = A[k]!, p = P[k]!, g = this.parts[k]!;
      // Minecraft angles and pivots (y down from the neck) -> ours; slim arms sit half a pixel lower.
      g.rotation.set(a[0], -a[1], -a[2]);
      const drop = (k === 'rarm' || k === 'larm') && this.slim ? 0.5 : 0;
      g.position.set(p[0], 24 - p[1] - drop, -p[2]);
    }
    // The cape trails behind with movement and lifts when sneaking (Minecraft's cape follows the body's speed).
    if (this.cape) {
      const want = 0.12 + this.limbAmount * 0.8 + (o.crouch ? 0.3 : 0);
      this.capeAngle += (want - this.capeAngle) * (1 - Math.pow(0.004, o.dt));
      this.cape.rotation.x = this.capeAngle + Math.sin(o.age * 0.08) * 0.02;
    }
    // Hurt flash: Minecraft tints the whole model red while hurtTime > 0. Hit reactions: the red fades out over its
    // last half instead of switching off. Stronger hits: a white flash for a tenth of a second as the hit lands.
    let r = o.hurt > 0 || o.dead ? 1 : 0;
    if (s.animHit && !o.dead && o.hurt > 0) r = Math.min(1, o.hurt * 1.7);
    const w = s.hitPunch && !s.noFlash && !o.dead && this.flashT < 0.1 ? (1 - this.flashT / 0.1) * s.flashes * 0.65 : 0;
    this.mat.color.setRGB(1, 1 - 0.45 * r, 1 - 0.45 * r);
    this.mat.emissive.setRGB(0.35 * r + w, w, w);
    if (this.armorMat) {
      this.armorMat.color.copy(this.mat.color);
      this.armorMat.emissive.copy(this.mat.emissive);
    }
    // Round shadow on the ground below, fading with height (Minecraft's entity shadow, radius 0.5).
    const h = Math.max(0, o.y - o.groundY);
    this.shadow.position.set(o.x, o.groundY + 0.01, o.z);
    const sh = Math.max(0, 1 - h / 6);
    this.shadow.scale.setScalar(0.9 * Math.max(0.3, sh));
    (this.shadow.material as THREE.MeshBasicMaterial).opacity = sh * (o.dead ? 0.4 : 1);
  }

  dispose(): void {
    this.dropWorn();
    this.mat.dispose();
    this.armorMat?.dispose();
    this.itemMat.dispose();
    (this.shadow.material as THREE.Material).dispose();
    this.shadow.geometry.dispose();
  }
}
