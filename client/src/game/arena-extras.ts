/**
 * What only stands on the arena in a match of more than two (spec sections 9, 13, 14): the wall of the closing ring, and
 * the things to pick up; and it tells the flags, beds and gems (goal-things.ts) how the match stands. Drawing only: where
 * they are and what they do is the duel's business (sim/ring.ts, sim/spots.ts, sim/flags.ts, sim/beds.ts).
 */
import * as THREE from 'three';
import { engine } from './engine.ts';
import { itemGeometry } from './textures.ts';
import type { Duel } from '../../../shared/src/sim/duel.ts';
import type { PickupKind } from '../../../shared/src/config/modes.ts';
import { Flags } from '../../../shared/src/sim/flags.ts';
import { Beds } from '../../../shared/src/sim/beds.ts';
import type { At } from './goal-things.ts';

const HIGH = 42;
const CALM = new THREE.Color(0x7fc4ff), MOVING = new THREE.Color(0xffa24d), CLOSING = new THREE.Color(0xff5a4d);

/** A curtain of soft pixel squares, thinner toward the top. */
function curtain(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const g = c.getContext('2d')!;
  for (let y = 0; y < 32; y += 2) for (let x = 0; x < 32; x += 2) {
    const n = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453, r = n - Math.floor(n), band = (x + y) % 16 < 6 ? 0.42 : 0.12;
    g.fillStyle = `rgba(255,255,255,${(band + r * 0.2).toFixed(2)})`;
    g.fillRect(x, y, 2, 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const SPRITE: Record<PickupKind, string> = { apple: 'golden-apple', heal: 'healing-potion', wind: 'wind-charge' };
const PLATE: Record<PickupKind, number> = { apple: 0xf2c14a, heal: 0xe05a7a, wind: 0xa8d8f0 };

export class ArenaExtras {
  private group = new THREE.Group();
  private map = curtain();
  private mat = new THREE.MeshBasicMaterial({ map: this.map, color: CALM.clone(), transparent: true, opacity: 0.62, side: THREE.DoubleSide, depthWrite: false, fog: false, vertexColors: true });
  private wall: THREE.Mesh;
  private r = -1;
  private itemMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  private plateGeo = new THREE.BoxGeometry(0.86, 0.07, 0.86);
  private rimGeo = new THREE.BoxGeometry(0.62, 0.08, 0.62);
  private plateMat = new THREE.MeshLambertMaterial({ color: 0x3a4152 });
  private things: { root: THREE.Group; item: THREE.Group; rim: THREE.MeshLambertMaterial }[] = [];
  private made: Duel | null = null;
  private gone = false;

  constructor() {
    // Strong at the ground, clear at the top (white with alpha in the vertex colors).
    const geo = new THREE.CylinderGeometry(1, 1, HIGH, 96, 6, true), p = geo.getAttribute('position'), col = new Float32Array(p.count * 4);
    for (let i = 0; i < p.count; i++) col.set([1, 1, 1, Math.pow(1 - (p.getY(i) / HIGH + 0.5), 1.4)], i * 4);
    geo.setAttribute('color', new THREE.BufferAttribute(col, 4));
    this.wall = new THREE.Mesh(geo, this.mat);
    this.wall.renderOrder = 6;
    this.wall.frustumCulled = false;
    this.wall.visible = false;
    this.group.add(this.wall);
    engine.dynamic.add(this.group);
  }

  private make(d: Duel): void {
    this.made = d;
    for (const t of this.things) {
      this.group.remove(t.root);
      t.rim.dispose();
    }
    this.things = d.pickups.map((k) => {
      const root = new THREE.Group(), item = new THREE.Group(), rim = new THREE.MeshLambertMaterial({ color: PLATE[k.kind] });
      const plate = new THREE.Mesh(this.plateGeo, this.plateMat), top = new THREE.Mesh(this.rimGeo, rim);
      plate.position.y = 0.035;
      top.position.y = 0.045;
      root.position.set(k.x, k.y, k.z);
      root.add(plate, top, item);
      void itemGeometry(SPRITE[k.kind]).then((g) => {
        if (this.gone) return;
        const m = new THREE.Mesh(g, this.itemMat);
        m.scale.setScalar(0.62 / 16);
        item.add(m);
      });
      this.group.add(root);
      return { root, item, rim };
    });
  }

  /** Per frame. `eyes`: whose screen this is (`me` -1: somebody watching) and where each player is drawn, for the flags. */
  frame(d: Duel, dt: number, time: number, eyes: { me: number; pose: (i: number) => At }): void {
    const g = d.goal, flags = g instanceof Flags ? g : null, beds = g instanceof Beds ? g : null;
    if (g) engine.things?.frame({ flags: flags?.flags, beds: beds?.beds, gems: beds?.gems, me: eyes.me, side: d.sides[eyes.me] ?? -1, carrying: eyes.me < 0 ? -1 : flags?.carries(eyes.me) ?? -1, pose: eyes.pose }, time);
    if (this.made !== d || this.things.length !== d.pickups.length) this.make(d);
    const ring = d.ring;
    this.wall.visible = !!ring;
    if (ring) {
      // Between two ticks it moves on smoothly; a new round puts it back at once.
      if (this.r < 0 || Math.abs(ring.r - this.r) > 3) this.r = ring.r;
      this.r += (ring.r - this.r) * Math.min(1, dt * 12);
      const r = Math.max(0.05, this.r), w = d.world;
      this.wall.position.set(w.sx / 2, d.map.spawns[0].y + HIGH / 2 - 12, w.sz / 2);
      this.wall.scale.set(r, 1, r);
      this.map.repeat.set(Math.max(8, Math.round((r * Math.PI * 2) / 5)), HIGH / 5);
      this.map.offset.y = -time * (ring.wait > 0 ? 0.05 : 0.22);
      this.mat.color.lerp(ring.closing ? CLOSING : ring.wait > 0 ? CALM : MOVING, Math.min(1, dt * 4));
    }
    this.things.forEach((t, i) => {
      const k = d.pickups[i]!, there = k.wait === 0;
      t.root.visible = k.wait >= 0 && d.inside(k) > 0;
      t.item.visible = there;
      t.rim.emissive.setHex(there ? 0x222222 : 0x000000);
      t.item.position.y = 0.72 + Math.sin(time * 2.2 + i) * 0.08;
      t.item.rotation.y = time * 1.5 + i;
    });
  }

  dispose(): void {
    this.gone = true;
    engine.dynamic.remove(this.group);
    this.wall.geometry.dispose();
    this.mat.dispose();
    this.map.dispose();
    this.itemMat.dispose();
    this.plateGeo.dispose();
    this.rimGeo.dispose();
    this.plateMat.dispose();
    for (const t of this.things) t.rim.dispose();
  }
}
