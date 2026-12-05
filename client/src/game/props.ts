/**
 * Things in flight and on the ground: arrows (pointing along their flight, stuck where they land), wind charges
 * (a spinning puff) and Crystal Lite's crystals with their warning (section 7: "a visible warning"): the crystal
 * bobs and spins, a red ring on the ground pulses faster as the blast nears, the crystal flashes white in the last
 * half second, and a tick sounds each pulse.
 */
import * as THREE from 'three';
import { engine } from './engine.ts';
import { itemGeometry } from './textures.ts';
import { CRYSTAL } from '../../../shared/src/config/game.ts';
import type { Crystal, Projectile } from '../../../shared/src/sim/duel.ts';

const D = Math.PI / 180;

/** The warning ring: at this distance a power-6 blast still does about 14 HP before armor (Minecraft formula); it fades out at 12. */
export const CRYSTAL_RING = 9;

export class Props {
  private group = new THREE.Group();
  private mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  private glowMat = new THREE.MeshBasicMaterial({ vertexColors: true });
  private geo: Record<string, THREE.BufferGeometry | null> = { arrow: null, wind: null, crystal: null };
  private arrows = new Map<number, THREE.Mesh>();
  private winds = new Map<number, THREE.Mesh>();
  private crystals = new Map<number, { gem: THREE.Mesh; ring: THREE.Mesh; lastPulse: number }>();
  private ringGeo = new THREE.RingGeometry(0.86, 1, 48);
  private seen = new Set<number>();
  /** A crystal's warning pulse (the screen plays a tick there). */
  onPulse: (x: number, y: number, z: number, left: number) => void = () => {};

  constructor() {
    engine.dynamic.add(this.group);
    void itemGeometry('arrow').then((g) => (this.geo['arrow'] = g));
    void itemGeometry('wind-charge').then((g) => (this.geo['wind'] = g));
    void itemGeometry('crystal').then((g) => (this.geo['crystal'] = g));
  }

  /** Per frame. `alpha` is how far into the next tick the picture is. */
  update(list: { projectiles: Projectile[]; crystals: Crystal[] }, alpha: number, camera: THREE.Camera, time: number): void {
    this.seen.clear();
    for (const p of list.projectiles) {
      this.seen.add(p.id);
      const geo = this.geo[p.kind === 'arrow' ? 'arrow' : 'wind'];
      if (!geo) continue;
      const map = p.kind === 'arrow' ? this.arrows : this.winds;
      let m = map.get(p.id);
      if (!m) {
        m = new THREE.Mesh(geo, p.kind === 'arrow' ? this.mat : this.glowMat);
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
      } else {
        // A wind charge faces the camera and spins.
        const q = camera.quaternion.clone();
        mat.multiply(new THREE.Matrix4().makeRotationFromQuaternion(q));
        mat.multiply(new THREE.Matrix4().makeRotationZ(time * 8));
        mat.multiply(new THREE.Matrix4().makeScale(0.45 / 16, 0.45 / 16, 0.45 / 16));
      }
      m.matrix.copy(mat);
      m.matrixWorldNeedsUpdate = true;
    }
    for (const map of [this.arrows, this.winds]) {
      for (const [id, m] of map) {
        if (this.seen.has(id)) continue;
        this.group.remove(m);
        map.delete(id);
      }
    }

    const cg = this.geo['crystal'];
    const live = new Set<number>();
    for (const c of list.crystals) {
      live.add(c.id);
      let e = this.crystals.get(c.id);
      if (!e && cg) {
        const gem = new THREE.Mesh(cg, new THREE.MeshBasicMaterial({ vertexColors: true }));
        gem.matrixAutoUpdate = false;
        const ring = new THREE.Mesh(this.ringGeo, new THREE.MeshBasicMaterial({ color: 0xff3b3b, transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide }));
        ring.rotation.x = -Math.PI / 2;
        ring.renderOrder = 3;
        e = { gem, ring, lastPulse: -1 };
        this.crystals.set(c.id, e);
        this.group.add(gem, ring);
      }
      if (!e) continue;
      const left = Math.max(0, c.t - alpha); // ticks to the blast
      const done = 1 - left / CRYSTAL.warnTicks;
      // Pulses: every 10 ticks at first, every 3 at the end.
      const period = 10 - 7 * done;
      const phase = ((CRYSTAL.warnTicks - left) % period) / period;
      const pulse = Math.floor((CRYSTAL.warnTicks - left) / period);
      if (pulse !== e.lastPulse) {
        e.lastPulse = pulse;
        this.onPulse(c.x, c.y, c.z, left);
      }
      const bob = Math.sin(time * 4) * 0.08;
      const gm = new THREE.Matrix4().makeTranslation(c.x, c.y + 0.75 + bob, c.z);
      gm.multiply(new THREE.Matrix4().makeRotationY(time * 3));
      const s = (0.8 + 0.15 * Math.sin(phase * Math.PI)) / 16;
      gm.multiply(new THREE.Matrix4().makeScale(s, s, s));
      e.gem.matrix.copy(gm);
      e.gem.matrixWorldNeedsUpdate = true;
      const gmat = e.gem.material as THREE.MeshBasicMaterial;
      const flash = left < 10 && Math.floor(left / 2) % 2 === 0;
      gmat.color.setScalar(flash ? 2.2 : 1);
      const r = CRYSTAL_RING * (0.92 + 0.08 * phase);
      e.ring.position.set(c.x, c.y + 0.04, c.z);
      e.ring.scale.setScalar(r);
      (e.ring.material as THREE.MeshBasicMaterial).opacity = 0.25 + 0.5 * (1 - phase) * (0.5 + done * 0.5);
    }
    for (const [id, e] of this.crystals) {
      if (live.has(id)) continue;
      this.group.remove(e.gem, e.ring);
      (e.gem.material as THREE.Material).dispose();
      (e.ring.material as THREE.Material).dispose();
      this.crystals.delete(id);
    }
  }

  dispose(): void {
    engine.dynamic.remove(this.group);
    for (const e of this.crystals.values()) {
      (e.gem.material as THREE.Material).dispose();
      (e.ring.material as THREE.Material).dispose();
    }
    this.mat.dispose();
    this.glowMat.dispose();
    this.ringGeo.dispose();
  }
}
