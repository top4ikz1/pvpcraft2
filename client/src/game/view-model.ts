/**
 * The sword in first person, placed with Minecraft's numbers (ItemInHandRenderer and the handheld item model):
 * arm offset (0.56, -0.52, -0.72), the swing curve, the 1.9 cooldown dip (the sword lowers after a swing and rises
 * as the charge returns, height = charge cubed), the arm lagging behind fast turns, and view bobbing. Drawn in its
 * own pass with a fixed 70 degree view so it never clips into walls (as in Minecraft).
 */
import * as THREE from 'three';
import { itemGeometry } from './textures.ts';

const D = Math.PI / 180;
const SWING_TICKS = 6;

export class ViewModel {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(70, 16 / 9, 0.05, 10);
  private root = new THREE.Group();
  private mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  private mesh: THREE.Mesh | null = null;
  private height = 1;
  private oHeight = 1;
  private sinceSwing = 99;
  private xBob = 0;
  private yBob = 0;
  private oxBob = 0;
  private oyBob = 0;
  private first = true;
  visible = true;
  private m = new THREE.Matrix4();
  private t = new THREE.Matrix4();

  constructor() {
    this.root.matrixAutoUpdate = false;
    this.scene.add(this.root);
    this.scene.add(new THREE.AmbientLight(0xffffff, 1.15));
    const key = new THREE.DirectionalLight(0xfff3e0, 1.1);
    key.position.set(-0.3, 1, 0.6);
    this.scene.add(key);
    void itemGeometry('sword').then((g) => {
      this.mesh = new THREE.Mesh(g, this.mat);
      this.mesh.matrixAutoUpdate = false;
      this.root.add(this.mesh);
    });
  }

  /** Once per game tick. `charge` is getAttackStrengthScale(1.0): (attack ticker + 1) / cooldown, 0..1. */
  tick(o: { charge: number; swung: boolean; yaw: number; pitch: number }): void {
    this.oHeight = this.height;
    const f = Math.max(0, Math.min(1, o.charge));
    this.height += Math.max(-0.4, Math.min(0.4, f * f * f - this.height));
    if (o.swung) this.sinceSwing = 0;
    else this.sinceSwing++;
    if (this.first) {
      this.xBob = this.oxBob = o.pitch;
      this.yBob = this.oyBob = o.yaw;
      this.first = false;
    }
    this.oxBob = this.xBob;
    this.oyBob = this.yBob;
    this.xBob += (o.pitch - this.xBob) * 0.5;
    this.yBob += (o.yaw - this.yBob) * 0.5;
  }

  /** Place the sword for this frame. `bob` is the shared hurt-tilt and bobbing matrix (also used by the world camera). */
  render(alpha: number, bob: THREE.Matrix4, yaw: number, pitch: number, aspect: number): void {
    this.root.visible = this.visible;
    if (!this.mesh || !this.visible) return;
    this.camera.aspect = aspect;
    const m = this.m.copy(bob);
    const t = this.t;
    // Arm lag: the item trails the view by a tenth of the difference.
    const xb = this.oxBob + (this.xBob - this.oxBob) * alpha;
    const yb = this.oyBob + (this.yBob - this.oyBob) * alpha;
    m.multiply(t.makeRotationX((pitch - xb) * 0.1 * D));
    m.multiply(t.makeRotationY((yaw - yb) * 0.1 * D));
    const p = this.sinceSwing < SWING_TICKS ? Math.min(1, (this.sinceSwing + alpha) / SWING_TICKS) : 0;
    const equip = 1 - (this.oHeight + (this.height - this.oHeight) * alpha);
    const sq = Math.sqrt(p);
    // renderArmWithItem: swing offset, then applyItemArmTransform and applyItemArmAttackTransform (right hand).
    m.multiply(t.makeTranslation(-0.4 * Math.sin(sq * Math.PI), 0.2 * Math.sin(sq * Math.PI * 2), -0.2 * Math.sin(p * Math.PI)));
    m.multiply(t.makeTranslation(0.56, -0.52 + equip * -0.6, -0.72));
    const f = Math.sin(p * p * Math.PI);
    m.multiply(t.makeRotationY((45 + f * -20) * D));
    const f1 = Math.sin(sq * Math.PI);
    m.multiply(t.makeRotationZ(f1 * -20 * D));
    m.multiply(t.makeRotationX(f1 * -80 * D));
    m.multiply(t.makeRotationY(-45 * D));
    // item/handheld "firstperson_righthand": translation (1.13, 3.2, 1.13)/16, rotation (0, -90, 25), scale 0.68.
    m.multiply(t.makeTranslation(1.13 / 16, 3.2 / 16, 1.13 / 16));
    m.multiply(t.makeRotationFromEuler(new THREE.Euler(0, -90 * D, 25 * D, 'XYZ')));
    m.multiply(t.makeScale(0.68 / 16, 0.68 / 16, 0.68 / 16));
    this.root.matrix.copy(m);
    this.root.matrixWorldNeedsUpdate = true;
  }

  dispose(): void {
    this.mat.dispose();
  }
}
