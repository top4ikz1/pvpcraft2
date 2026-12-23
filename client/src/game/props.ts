/**
 * Things in flight and on the ground: arrows (pointing along their flight, stuck where they land), wind charges
 * (a spinning puff), ender pearls, TNT that blinks until it goes off and Crystal Lite's crystals. A crystal looks like a simple end crystal (owner 2026-12-09: "like
 * real crystal but simplified but not like right now like its a C4"): a pink core turning inside two glass cube
 * frames, floating and bobbing over a small obsidian base, with a soft pink glow. No timer and no warning ring: the
 * crystal itself, standing there, is the warning, and it stays until a hit pops it.
 */
import * as THREE from 'three';
import { engine } from './engine.ts';
import { itemGeometry } from './textures.ts';
import { heldGeometry } from './held.ts';
import { TNT } from '../../../shared/src/config/bedwars.ts';
import type { Crystal, Projectile } from '../../../shared/src/sim/duel.ts';

const D = Math.PI / 180;

/** The twelve edges of a cube `size` across, as bars `bar` thick, in one geometry. */
function frameGeometry(size: number, bar: number): THREE.BufferGeometry {
  const h = size / 2, pos: number[] = [], nrm: number[] = [];
  for (const axis of [0, 1, 2]) {
    for (const a of [-1, 1]) {
      for (const b of [-1, 1]) {
        const dims = [bar, bar, bar];
        dims[axis] = size + bar;
        const g = new THREE.BoxGeometry(dims[0], dims[1], dims[2]).toNonIndexed();
        const at = [0, 0, 0];
        const [o1, o2] = [0, 1, 2].filter((k) => k !== axis) as [number, number];
        at[o1] = a * h;
        at[o2] = b * h;
        g.translate(at[0]!, at[1]!, at[2]!);
        pos.push(...(g.getAttribute('position').array as Float32Array));
        nrm.push(...(g.getAttribute('normal').array as Float32Array));
        g.dispose();
      }
    }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  return out;
}

/** A soft round glow (drawn once). */
function glowTexture(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,140,230,0.9)');
  r.addColorStop(0.35, 'rgba(240,90,210,0.35)');
  r.addColorStop(1, 'rgba(200,60,200,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Turns a cube so it stands on one corner (as an end crystal's frames do). */
const ON_CORNER = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.atan(Math.SQRT1_2), 0, 45 * D, 'ZXY'));

interface CrystalView {
  root: THREE.Group;
  float: THREE.Group;
  outer: THREE.Group;
  inner: THREE.Group;
  core: THREE.Mesh;
  glow: THREE.Sprite;
}

export class Props {
  private group = new THREE.Group();
  private mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  private glowMat = new THREE.MeshBasicMaterial({ vertexColors: true });
  private geo: Record<string, THREE.BufferGeometry | null> = { arrow: null, wind: null };
  private arrows = new Map<number, THREE.Mesh>();
  private winds = new Map<number, THREE.Mesh>();
  private tnts = new Map<number, THREE.Mesh>();
  /** TNT turns white as it is about to go off (its own copy of the color, for every piece alike by its age). */
  private hotMat = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0xffffff, emissiveIntensity: 0.55 });
  private crystals = new Map<number, CrystalView>();
  private seen = new Set<number>();
  // The crystal's parts, shared by every crystal.
  private cr = {
    baseGeo: new THREE.BoxGeometry(0.8, 0.22, 0.8),
    rimGeo: new THREE.BoxGeometry(0.56, 0.05, 0.56),
    outerGeo: frameGeometry(0.78, 0.065),
    innerGeo: frameGeometry(0.56, 0.055),
    paneGeo: new THREE.BoxGeometry(0.76, 0.76, 0.76),
    coreGeo: new THREE.BoxGeometry(0.3, 0.3, 0.3),
    baseMat: new THREE.MeshLambertMaterial({ color: 0x1d1428 }),
    rimMat: new THREE.MeshLambertMaterial({ color: 0x4a3566 }),
    outerMat: new THREE.MeshBasicMaterial({ color: 0xe4f6ff, transparent: true, opacity: 0.92 }),
    innerMat: new THREE.MeshBasicMaterial({ color: 0xb8e2f8, transparent: true, opacity: 0.85 }),
    paneMat: new THREE.MeshBasicMaterial({ color: 0xd8f0ff, transparent: true, opacity: 0.13, depthWrite: false }),
    coreMat: new THREE.MeshLambertMaterial({ color: 0xff74de, emissive: 0xa01c94 }),
    glowMat: new THREE.SpriteMaterial({ map: glowTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.6 }),
  };

  constructor() {
    engine.dynamic.add(this.group);
    void itemGeometry('arrow').then((g) => (this.geo['arrow'] = g));
    void itemGeometry('wind-charge').then((g) => (this.geo['wind'] = g));
    void itemGeometry('pearl').then((g) => (this.geo['pearl'] = g));
    void heldGeometry('tnt').then((g) => (this.geo['tnt'] = g));
  }

  /** Per frame. `alpha` is how far into the next tick the picture is. */
  update(list: { projectiles: Projectile[]; crystals: Crystal[] }, alpha: number, camera: THREE.Camera, time: number): void {
    this.seen.clear();
    for (const p of list.projectiles) {
      this.seen.add(p.id);
      const geo = this.geo[p.kind];
      if (!geo) continue;
      const map = p.kind === 'arrow' ? this.arrows : p.kind === 'tnt' ? this.tnts : this.winds;
      let m = map.get(p.id);
      if (!m) {
        m = new THREE.Mesh(geo, p.kind === 'wind' ? this.glowMat : this.mat);
        m.matrixAutoUpdate = false;
        map.set(p.id, m);
        this.group.add(m);
      }
      // Ahead of the last tick by its velocity (a flying arrow covers up to 3 blocks a tick).
      const a = p.stuck ? 0 : alpha;
      const x = p.x + p.vx * a, y = p.y + p.vy * a, z = p.z + p.vz * a;
      const mat = new THREE.Matrix4().makeTranslation(x, y, z);
      if (p.kind === 'arrow') {
        // Point the sprite's diagonal (tip at the top right) along the flight.
        const v = new THREE.Vector3(p.vx, p.vy, p.vz);
        if (v.lengthSq() < 1e-6) v.set(0, -1, 0);
        v.normalize();
        const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), v);
        mat.multiply(new THREE.Matrix4().makeRotationFromQuaternion(q));
        mat.multiply(new THREE.Matrix4().makeRotationZ(-45 * D));
        mat.multiply(new THREE.Matrix4().makeScale(0.7 / 22.6, 0.7 / 22.6, 0.7 / 22.6));
      } else if (p.kind === 'tnt') {
        // It blinks, faster and faster, and swells just before it goes off.
        const left = TNT.fuse - p.age - alpha, beat = left > 20 ? 10 : 4, size = 0.98 + Math.max(0, 1 - left / 8) * 0.22;
        m.material = Math.floor(left / beat) % 2 === 0 ? this.hotMat : this.mat;
        mat.multiply(new THREE.Matrix4().makeTranslation(0, 0.49, 0)).multiply(new THREE.Matrix4().makeScale(size / 16, size / 16, size / 16));
      } else {
        // A wind charge and a pearl face the camera and spin.
        const q = camera.quaternion.clone();
        mat.multiply(new THREE.Matrix4().makeRotationFromQuaternion(q));
        mat.multiply(new THREE.Matrix4().makeRotationZ(time * 8));
        const size = p.kind === 'pearl' ? 0.38 : 0.45;
        mat.multiply(new THREE.Matrix4().makeScale(size / 16, size / 16, size / 16));
      }
      m.matrix.copy(mat);
      m.matrixWorldNeedsUpdate = true;
    }
    for (const map of [this.arrows, this.winds, this.tnts]) {
      for (const [id, m] of map) {
        if (this.seen.has(id)) continue;
        this.group.remove(m);
        map.delete(id);
      }
    }

    const live = new Set<number>();
    for (const c of list.crystals) {
      live.add(c.id);
      let e = this.crystals.get(c.id);
      if (!e) {
        e = this.makeCrystal();
        this.crystals.set(c.id, e);
        this.group.add(e.root);
      }
      // Each crystal turns at its own phase, so two never move in step.
      const t = time + c.id * 0.37;
      const grow = Math.min(1, (c.age + alpha) / 5); // it appears over a quarter of a second
      e.root.position.set(c.x, c.y, c.z);
      e.root.scale.setScalar(0.35 + 0.65 * grow * (2 - grow));
      e.float.position.y = 1.0 + Math.sin(t * 2.2) * 0.1;
      e.outer.rotation.y = t * 1.6;
      e.inner.rotation.y = -t * 2.3;
      e.core.rotation.set(t * 1.1, t * 1.9, 0);
      const breathe = 0.5 + 0.5 * Math.sin(t * 3);
      e.glow.material.opacity = 0.45 + 0.2 * breathe;
      e.glow.scale.setScalar(1.25 + 0.15 * breathe);
    }
    for (const [id, e] of this.crystals) {
      if (live.has(id)) continue;
      this.group.remove(e.root);
      e.glow.material.dispose();
      this.crystals.delete(id);
    }
  }

  /** One crystal: the base on the block, and the floating part (glass frames, core, glow) above it. */
  private makeCrystal(): CrystalView {
    const k = this.cr;
    const root = new THREE.Group();
    const base = new THREE.Mesh(k.baseGeo, k.baseMat);
    base.position.y = 0.11;
    const rim = new THREE.Mesh(k.rimGeo, k.rimMat);
    rim.position.y = 0.245;
    const float = new THREE.Group();
    const frame = (geo: THREE.BufferGeometry, mat: THREE.Material, turn: number) => {
      const spin = new THREE.Group();
      const m = new THREE.Mesh(geo, mat);
      m.quaternion.copy(ON_CORNER);
      m.rotateY(turn);
      spin.add(m);
      return spin;
    };
    const outer = frame(k.outerGeo, k.outerMat, 0);
    const pane = new THREE.Mesh(k.paneGeo, k.paneMat);
    pane.quaternion.copy(ON_CORNER);
    pane.renderOrder = 2;
    outer.children[0]!.add(pane);
    const inner = frame(k.innerGeo, k.innerMat, 30 * D);
    const core = new THREE.Mesh(k.coreGeo, k.coreMat);
    const glow = new THREE.Sprite(k.glowMat.clone());
    glow.renderOrder = 3;
    float.add(outer, inner, core, glow);
    root.add(base, rim, float);
    return { root, float, outer, inner, core, glow };
  }

  dispose(): void {
    engine.dynamic.remove(this.group);
    for (const e of this.crystals.values()) e.glow.material.dispose();
    this.mat.dispose();
    this.glowMat.dispose();
    this.hotMat.dispose();
    const k = this.cr;
    for (const g of [k.baseGeo, k.rimGeo, k.outerGeo, k.innerGeo, k.paneGeo, k.coreGeo]) g.dispose();
    for (const m of [k.baseMat, k.rimMat, k.outerMat, k.innerMat, k.paneMat, k.coreMat]) m.dispose();
    k.glowMat.map?.dispose();
    k.glowMat.dispose();
  }
}
