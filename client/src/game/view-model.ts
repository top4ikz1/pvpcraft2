/**
 * The hands in first person, placed with Minecraft's numbers (ItemInHandRenderer): the main hand at
 * (0.56, -0.52, -0.72) and the off-hand mirrored on the left, the swing curve, the 1.9 cooldown dip (the item lowers
 * after a swing and rises as the charge returns, height = charge cubed), the lower-and-raise when the held item
 * changes, the bow draw with its shake at full pull, eating (the food bobs up to the mouth), the shield raised,
 * the bare arm when the hand is empty, the arm lagging behind fast turns, and view bobbing. Drawn in its own pass
 * with a fixed 70 degree view so it never clips into walls (as in Minecraft).
 *
 * Part 3 of the AAA look (docs/aaa/PLAN.md), each its own switch in Settings, Effects: Held item weight (the hands
 * sway with your movement and settle), Held items in world light (darker at night and under a roof) and, with
 * Stronger hits, the weapon knocking back a little when your hit lands.
 */
import { eatTicks } from '../../../shared/src/sim/control.ts';
import * as THREE from 'three';
import { SHIELD, TRIDENT, type ItemId, type UseKind } from '../../../shared/src/config/game.ts';
import { tridentClock } from './trident-model.ts';
import { gearOf } from '../../../shared/src/cosmetics/gear.ts';
import { settings } from '../core/settings.ts';
import { engine } from './engine.ts';

let gearCode = '', gearNow = gearOf('');
/** My gear, parsed once per change (the hands ask every frame). */
function myGear(): ReturnType<typeof gearOf> {
  if (settings.s.gear !== gearCode) {
    gearCode = settings.s.gear;
    gearNow = gearOf(gearCode);
  }
  return gearNow;
}
import { skinEntry } from './skin-art.ts';
import { appearanceOf } from '../../../shared/src/cosmetics/look.ts';
import { armGeometry } from './player-model.ts';
import { FIRST_PERSON, FIRST_PERSON_BLOCKING, FIRST_PERSON_THROW, displayMatrix, heldGeometry, heldKind, heldLook, heldMaterial, lerpDisplay, raiseEase } from './held.ts';

const D = Math.PI / 180;
const DAY_LIGHT = { day: [1, 0xffffff], sunset: [0.86, 0xffd9c0], night: [0.62, 0xaebde6] } as const;
const SWING_TICKS = 6;
/**
 * Held items in first person are drawn smaller than Minecraft's size (the owner asked for smaller items on screen,
 * 2026-12-05). They shrink toward the hand, so they stay in the bottom corners; the shield raised covers less of the
 * view the same way. Hit, block and reach rules do not depend on this.
 */
const ITEM_SCALE = 0.7;

interface Hand {
  /** The item drawn now (it changes only once the hand is down, as in Minecraft). */
  shown: ItemId | null;
  want: ItemId | null;
  mesh: THREE.Mesh | null;
  /** The item and look whose mesh is (being) loaded, as "id:look". */
  loading: string | null;
  height: number;
  oHeight: number;
  sinceSwing: number;
}

export interface HandState {
  charge: number; swung: boolean; yaw: number; pitch: number; main: ItemId | null; off: ItemId | null; using: UseKind; useOff: boolean; useTicks: number;
  /** Where you are and whether you stand on the ground, for Held item weight. */
  pos?: [number, number, number]; onGround?: boolean;
}

interface Sway { x: number; y: number; z: number }

export class ViewModel {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(70, 16 / 9, 0.05, 10);
  private mainRoot = new THREE.Group();
  private offRoot = new THREE.Group();
  private mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  private skinMat = new THREE.MeshLambertMaterial({ alphaTest: 0.5 });
  private arm: THREE.Mesh;
  private hands: [Hand, Hand] = [this.hand(), this.hand()];
  private xBob = 0;
  private yBob = 0;
  private oxBob = 0;
  private oyBob = 0;
  private first = true;
  private use: { kind: UseKind; off: boolean; ticks: number } = { kind: 'none', off: false, ticks: 0 };
  visible = true;
  private m = new THREE.Matrix4();
  private t = new THREE.Matrix4();
  /** Held item weight: the hands' offset in the view (x right, y up, z back, blocks), its speed, and last tick's. */
  private sway: Sway = { x: 0, y: 0, z: 0 };
  private swayV: Sway = { x: 0, y: 0, z: 0 };
  private oSway: Sway = { x: 0, y: 0, z: 0 };
  private lastPos: [number, number, number] | null = null;
  private lastDy = 0;
  private wasGround = true;
  private age = 0;
  /** Stronger hits: when my last hit landed (ms). */
  private impactAt = -1e9;
  /** Held items in world light: how bright and what colour the hands are lit, and where that is heading. */
  private amb: THREE.AmbientLight;
  private key: THREE.DirectionalLight;
  private light = 1;
  private lightWant = 1;
  private tint = new THREE.Color(1, 1, 1);
  private tintWant = new THREE.Color(1, 1, 1);

  /** Someone else's gear while their view is watched; null is my own from Customize. */
  private gear: ReturnType<typeof gearOf> | null = null;

  constructor(skin: string, private own = true) {
    for (const r of [this.mainRoot, this.offRoot]) {
      r.matrixAutoUpdate = false;
      this.scene.add(r);
    }
    this.amb = new THREE.AmbientLight(0xffffff, 1.15);
    this.scene.add(this.amb);
    const key = new THREE.DirectionalLight(0xfff3e0, 1.1);
    key.position.set(-0.3, 1, 0.6);
    this.scene.add(key);
    this.key = key;
    this.arm = new THREE.Mesh(armGeometry(), this.skinMat);
    this.arm.matrixAutoUpdate = false;
    this.setSkin(skin);
  }

  private hand(): Hand {
    return { shown: null, want: null, mesh: null, loading: null, height: 0, oHeight: 0, sinceSwing: 99 };
  }

  setSkin(skin: string): void {
    // Your own look (an edited or uploaded skin always shows to you); classic or slim arm.
    const e = skinEntry(skin || 's1', this.own);
    this.skinMat.map = e.tex;
    this.skinMat.needsUpdate = true;
    this.arm.geometry = armGeometry(appearanceOf(skin).look.arms !== 'classic');
  }

  setGear(code: string): void {
    this.gear = gearOf(code);
  }

  /** The light on the hands now (for the screen tests). */
  get lightNow(): { level: number; tint: string } {
    return { level: Math.round(this.light * 100) / 100, tint: this.tint.getHexString() };
  }

  /** Stronger hits: my hit landed, so the weapon knocks back a little. */
  impact(): void {
    this.impactAt = performance.now();
  }

  /** Held items in world light: the light where you stand, 0..1, and its colour (game.ts, once a tick). */
  setLight(level: number, tint: THREE.ColorRepresentation): void {
    this.lightWant = level;
    this.tintWant.set(tint);
  }

  /** Held item weight, once a tick: the hands trail your movement on a spring and dip when you land. */
  /**
   * Held items in world light (Settings, Effects): the light where the eyes are. The time of day sets it; a block
   * anywhere above the head (a roof, a tree) shades it, as the sky light does in Minecraft.
   */
  lightFrom(world: { solid(x: number, y: number, z: number): boolean }, x: number, eyeY: number, z: number): void {
    const [level, tint] = DAY_LIGHT[engine.dayTime], bx = Math.floor(x), bz = Math.floor(z), y0 = Math.floor(eyeY) + 1;
    let roof = false;
    for (let y = y0; y < y0 + 24 && !roof; y++) roof = world.solid(bx, y, bz);
    this.setLight(level * (roof ? 0.72 : 1), tint);
  }

  private swayTick(o: HandState): void {
    this.oSway = { ...this.sway };
    this.age++;
    const on = settings.s.itemSway && !settings.s.reducedMotion;
    const want: Sway = { x: 0, y: 0, z: 0 };
    if (on && o.pos && this.lastPos) {
      const dx = o.pos[0] - this.lastPos[0], dy = o.pos[1] - this.lastPos[1], dz = o.pos[2] - this.lastPos[2];
      if (Math.hypot(dx, dy, dz) < 2) {
        // Into the view: Minecraft's yaw 0 looks along +z, and your right is then -x.
        const r = o.yaw * D, right = -dx * Math.cos(r) - dz * Math.sin(r), fwd = -dx * Math.sin(r) + dz * Math.cos(r);
        const lim = (v: number) => Math.max(-0.05, Math.min(0.05, v));
        want.x = lim(-right * 0.12);
        want.y = lim(-dy * 0.07);
        want.z = lim(fwd * 0.1);
        if (o.onGround && !this.wasGround && this.lastDy < -0.25) this.swayV.y -= Math.min(0.03, -this.lastDy * 0.05);
        this.lastDy = dy;
      }
    }
    this.lastPos = o.pos ?? null;
    this.wasGround = o.onGround ?? true;
    for (const k of ['x', 'y', 'z'] as const) {
      this.swayV[k] = (this.swayV[k] + (want[k] - this.sway[k]) * 0.3) * 0.6;
      this.sway[k] += this.swayV[k];
      if (!on) this.sway[k] = this.swayV[k] = 0;
    }
    // Held items in world light: ease toward the light where you stand (white and full when the switch is off).
    const lit = settings.s.itemLight;
    this.light += ((lit ? this.lightWant : 1) - this.light) * 0.25;
    this.tint.lerp(lit ? this.tintWant : new THREE.Color(1, 1, 1), 0.25);
    this.amb.intensity = 1.15 * this.light;
    this.amb.color.copy(this.tint);
    this.key.intensity = 1.1 * this.light;
  }

  /** Swing a hand for an item use (throwing, placing, pouring); attacks come in through tick(). */
  swingHand(off: boolean): void {
    this.hands[off ? 1 : 0].sinceSwing = 0;
  }

  /** Once per game tick. `charge` is getAttackStrengthScale(1.0): (attack ticker + 1) / cooldown, 0..1. */
  tick(o: HandState): void {
    const [main, off] = this.hands;
    main.want = o.main;
    off.want = o.off;
    // tickHeldItem: the hand sinks when the item changes and rises again with the new one; the main hand also
    // follows the attack charge.
    const f = Math.max(0, Math.min(1, o.charge));
    for (const [i, h] of [[0, main], [1, off]] as const) {
      h.oHeight = h.height;
      const same = h.want === h.shown;
      const target = same ? (i === 0 ? f * f * f : 1) : 0;
      h.height += Math.max(-0.4, Math.min(0.4, target - h.height));
      if (!same && h.height < 0.1) h.shown = h.want;
      h.sinceSwing = o.swung && i === 0 ? 0 : h.sinceSwing + 1;
    }
    this.use = { kind: o.using, off: o.useOff, ticks: o.useTicks };
    this.swayTick(o);
    if (this.first) {
      this.xBob = this.oxBob = o.pitch;
      this.yBob = this.oyBob = o.yaw;
      this.first = false;
    }
    this.oxBob = this.xBob;
    this.oyBob = this.yBob;
    this.xBob += (o.pitch - this.xBob) * 0.5;
    this.yBob += (o.yaw - this.yBob) * 0.5;
    for (const [i, h] of [[0, main], [1, off]] as const) this.load(h, i === 1 ? this.offRoot : this.mainRoot);
  }

  /** The color of my team's wool, in the modes that have it. */
  team = '';

  /** Make sure the mesh for the shown item is in its hand (geometry loads once per item). */
  private load(h: Hand, root: THREE.Group): void {
    const id = h.shown;
    // My own weapon looks and shield design (Customize).
    const look = !id ? '' : id === 'wool' && this.team ? this.team : heldLook(this.gear ?? myGear(), id);
    const want = id ? `${id}:${look}` : null;
    if (h.loading === want && (h.mesh || !id)) return;
    h.loading = want;
    if (h.mesh) {
      root.remove(h.mesh);
      h.mesh = null;
    }
    if (!id) return;
    void heldGeometry(id, look).then((geo) => {
      if (h.loading !== want) return;
      h.mesh = new THREE.Mesh(geo, heldMaterial(id) ?? this.mat);
      h.mesh.matrixAutoUpdate = false;
      root.add(h.mesh);
    });
  }

  /** Place the hands for this frame. `bob` is the shared hurt-tilt and bobbing matrix (also used by the world camera). */
  render(alpha: number, bob: THREE.Matrix4, yaw: number, pitch: number, aspect: number): void {
    this.mainRoot.visible = this.offRoot.visible = this.visible;
    if (!this.visible) return;
    tridentClock();
    this.camera.aspect = aspect;
    const base = new THREE.Matrix4().copy(bob);
    // Arm lag: the hands trail the view by a tenth of the difference.
    const xb = this.oxBob + (this.xBob - this.oxBob) * alpha;
    const yb = this.oyBob + (this.yBob - this.oyBob) * alpha;
    base.multiply(this.t.makeRotationX((pitch - xb) * 0.1 * D));
    base.multiply(this.t.makeRotationY((yaw - yb) * 0.1 * D));
    // Held item weight: the movement sway, a slight roll with it, and a slow breath.
    const sw = (k: keyof Sway) => this.oSway[k] + (this.sway[k] - this.oSway[k]) * alpha;
    if (settings.s.itemSway && !settings.s.reducedMotion) {
      const breath = Math.sin((this.age + alpha) * 0.08) * 0.004;
      base.multiply(this.t.makeTranslation(sw('x'), sw('y') + breath, sw('z')));
      base.multiply(this.t.makeRotationZ(-sw('x') * 1.2));
    }
    this.place(0, base, alpha);
    this.place(1, base, alpha);
  }

  /** The trident leaves my hand now: it is gone from it at once, and the arm goes through with the throw. */
  threw(): void {
    const h = this.hands[0]!;
    h.shown = null;
    h.height = h.oHeight = 1;
    this.load(h, this.mainRoot);
    this.threwAt = performance.now();
  }
  /** And it is back: it slaps into the hand and settles. */
  caught(): void {
    const h = this.hands[0]!;
    if (h.want !== null && h.want !== 'trident') return;
    h.want = h.shown = 'trident';
    h.height = h.oHeight = 1;
    this.load(h, this.mainRoot);
    this.caughtAt = performance.now();
  }
  private threwAt = -1e9;
  private caughtAt = -1e9;

  private place(i: 0 | 1, base: THREE.Matrix4, alpha: number): void {
    const h = this.hands[i]!;
    const root = i === 0 ? this.mainRoot : this.offRoot;
    const k = i === 0 ? 1 : -1; // right hand +1, left hand -1
    const m = this.m.copy(base);
    const t = this.t;
    // Your own size and place for them (Settings, HUD): only on your screen.
    const { itemSize, itemX, itemY, shieldLow } = settings.s;
    if (itemX || itemY) m.multiply(t.makeTranslation(k * itemX, itemY, 0));
    // Stronger hits: the weapon in the main hand knocks back toward you for a moment when your hit lands.
    const it = (performance.now() - this.impactAt) / 140;
    if (i === 0 && it < 1 && settings.s.hitPunch && !settings.s.reducedMotion) {
      const f = Math.sin(Math.PI * Math.max(0, it));
      m.multiply(t.makeTranslation(0, 0.012 * f, 0.045 * f));
      m.multiply(t.makeRotationX(5 * D * f));
    }
    // The throw goes through (the arm shoots out and comes back), the catch knocks the hand back and spins out.
    const th = (performance.now() - this.threwAt) / 260, ca = (performance.now() - this.caughtAt) / 420;
    if (i === 0 && th < 1) {
      const f = Math.sin(Math.PI * Math.sqrt(th));
      m.multiply(t.makeTranslation(-0.1 * f, 0.16 * f, -0.34 * f));
      m.multiply(t.makeRotationX(-24 * D * f));
    } else if (i === 0 && ca < 1 && h.shown === 'trident') {
      const f = Math.exp(-5 * ca) * Math.cos(ca * 17);
      m.multiply(t.makeTranslation(0, -0.05 * f, 0.13 * f));
      m.multiply(t.makeRotationX(13 * D * f));
      m.multiply(t.makeRotationZ(9 * D * f));
    }
    const equip = 1 - (h.oHeight + (h.height - h.oHeight) * alpha);
    const p = h.sinceSwing < SWING_TICKS ? Math.min(1, (h.sinceSwing + alpha) / SWING_TICKS) : 0;
    const sq = Math.sqrt(p);
    if (!h.shown) {
      if (this.arm.parent !== root && i === 0) root.add(this.arm);
      if (h.mesh) h.mesh.visible = false;
      if (i === 1) return; // Minecraft shows only the main arm when a hand is empty
      // renderPlayerArm
      m.multiply(t.makeTranslation(k * (-0.3 * Math.sin(sq * Math.PI) + 0.64), 0.4 * Math.sin(sq * Math.PI * 2) - 0.6 + equip * -0.6, -0.4 * Math.sin(p * Math.PI) - 0.72));
      m.multiply(t.makeRotationY(k * 45 * D));
      m.multiply(t.makeRotationY(k * Math.sin(sq * Math.PI) * 70 * D));
      m.multiply(t.makeRotationZ(k * Math.sin(p * p * Math.PI) * -20 * D));
      m.multiply(t.makeTranslation(k * -1, 3.6, 3.5));
      m.multiply(t.makeRotationZ(k * 120 * D));
      m.multiply(t.makeRotationX(200 * D));
      m.multiply(t.makeRotationY(k * -135 * D));
      m.multiply(t.makeTranslation(k * 5.6, 0, 0));
      // The arm part at its pivot (slim arm: -5, 2.5, 0 pixels) with the idle sway of 0.1, in Minecraft's
      // y-down model space; our arm box is y-up, hence the half turn about x.
      m.multiply(t.makeTranslation(-5 / 16, 2.5 / 16, 0));
      m.multiply(t.makeRotationZ(0.1));
      m.multiply(t.makeScale(1 / 16, 1 / 16, 1 / 16));
      m.multiply(t.makeRotationX(Math.PI));
      this.arm.visible = true;
      this.arm.matrix.copy(m);
      this.arm.matrixWorldNeedsUpdate = true;
      root.matrix.identity();
      return;
    }
    if (i === 0 && this.arm.parent === root) root.remove(this.arm);
    if (!h.mesh) return;
    h.mesh.visible = true;
    const kind = heldKind(h.shown);
    const using = this.use.kind !== 'none' && this.use.off === (i === 1) ? this.use : null;
    let disp = FIRST_PERSON[kind];
    if (using && (using.kind === 'bow')) {
      // Bow pulled: applyItemArmTransform, then the draw pose, the shake at full pull and the stretch.
      m.multiply(t.makeTranslation(k * 0.56, -0.52 + equip * -0.6, -0.72));
      m.multiply(t.makeTranslation(k * -0.2785682, 0.18344387, 0.15731531));
      m.multiply(t.makeRotationX(-13.935 * D));
      m.multiply(t.makeRotationY(k * 35.3 * D));
      m.multiply(t.makeRotationZ(k * -9.785 * D));
      const f8 = Math.max(0, using.ticks + alpha - 1);
      let f12 = f8 / 20;
      f12 = Math.min(1, (f12 * f12 + f12 * 2) / 3);
      if (f12 > 0.1) m.multiply(t.makeTranslation(0, Math.sin((f8 - 0.1) * 1.3) * (f12 - 0.1) * 0.004, 0));
      m.multiply(t.makeTranslation(0, 0, f12 * 0.04));
      m.multiply(t.makeScale(1, 1, 1 + f12 * 0.2));
      m.multiply(t.makeRotationY(k * -45 * D));
    } else if (using && using.kind === 'trident') {
      // Drawn back over the shoulder, pointing ahead; it trembles once it can fly.
      // It swings up over the shoulder, dips forward a touch first, and is pulled back further the longer it is held.
      const now = using.ticks + alpha, f = Math.min(1, now / TRIDENT.holdTicks), ease = f * f * (3 - 2 * f), dip = Math.sin(Math.PI * Math.min(1, f * 1.6)) * (1 - f);
      m.multiply(t.makeTranslation(k * (0.62 - 0.06 * ease), -0.52 + 0.38 * ease - 0.05 * dip + equip * -0.6, -0.95 + 0.4 * ease - 0.12 * dip));
      m.multiply(t.makeRotationX((1 - ease) * 74 * D));
      if (f >= 1) m.multiply(t.makeTranslation(Math.sin(now * 2.1) * 0.0025, Math.sin(now * 1.3) * 0.005, 0));
      m.multiply(t.makeRotationY(k * 7 * D));
      m.multiply(t.makeRotationX(4 * D));
      m.multiply(t.makeRotationZ(k * -28 * D));
      disp = FIRST_PERSON_THROW;
    } else if (using && using.kind === 'eat') {
      // applyEatTransform: the food bobs, then moves to the mouth over the 32 ticks of eating.
      const all = eatTicks(h.shown), left = all - using.ticks - alpha + 1;
      const f1 = left / all;
      if (f1 < 0.8) m.multiply(t.makeTranslation(0, Math.abs(Math.cos((left / 4) * Math.PI) * 0.1), 0));
      const f3 = 1 - Math.pow(Math.max(0, f1), 27);
      m.multiply(t.makeTranslation(f3 * 0.6 * k, f3 * -0.5, 0));
      m.multiply(t.makeRotationY(k * f3 * 90 * D));
      m.multiply(t.makeRotationX(f3 * 10 * D));
      m.multiply(t.makeRotationZ(k * f3 * 30 * D));
      m.multiply(t.makeTranslation(k * 0.56, -0.52 + equip * -0.6, -0.72));
    } else if (using && using.kind === 'shield') {
      // Blocking: applyItemArmTransform only; the shield's own blocking display brings it in front.
      m.multiply(t.makeTranslation(k * 0.56, -0.52 + equip * -0.6, -0.72));
      if (shieldLow) m.multiply(t.makeTranslation(0, -0.42 * shieldLow, 0));
      // Raising takes 5 ticks (the shield blocks from then on): slide it in over those ticks.
      disp = lerpDisplay(FIRST_PERSON.shield, FIRST_PERSON_BLOCKING, raiseEase((using.ticks + alpha) / SHIELD.raiseTicks));
    } else {
      // Not using: swing offset, applyItemArmTransform, applyItemArmAttackTransform.
      m.multiply(t.makeTranslation(k * -0.4 * Math.sin(sq * Math.PI), 0.2 * Math.sin(sq * Math.PI * 2), -0.2 * Math.sin(p * Math.PI)));
      m.multiply(t.makeTranslation(k * 0.56, -0.52 + equip * -0.6, -0.72));
      const f = Math.sin(p * p * Math.PI);
      m.multiply(t.makeRotationY(k * (45 + f * -20) * D));
      const f1 = Math.sin(sq * Math.PI);
      m.multiply(t.makeRotationZ(k * f1 * -20 * D));
      m.multiply(t.makeRotationX(f1 * -80 * D));
      m.multiply(t.makeRotationY(k * -45 * D));
    }
    const size = ITEM_SCALE * itemSize;
    m.multiply(t.makeScale(size, size, size));
    m.multiply(displayMatrix(disp, i === 1));
    h.mesh.matrix.copy(m);
    h.mesh.matrixWorldNeedsUpdate = true;
    root.matrix.identity();
  }

  dispose(): void {
    this.mat.dispose();
    this.skinMat.dispose();
  }
}

