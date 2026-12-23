/**
 * What stands in the arenas of Capture the Flag and BedWars (stage 7): the flags on their stands, on the ground and on a
 * carrier's back, the beds in their team's color, and the gems. The engine makes them with the arena, so the menus and the
 * arena's pictures show them too; in a match the duel says where they are (sim/flags.ts, sim/beds.ts). Drawing only.
 *
 * Section 14: "carrier is visible to all". A small flag floats over the carrier and shows through walls, for everybody.
 * It is the one thing in the game that does.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Base, MapDef } from '../../../shared/src/world/world.ts';
import type { FlagState } from '../../../shared/src/sim/goal.ts';
import { itemGeometry } from './textures.ts';
import { TEAM_HEX } from './teams.ts';

/** A box between two corners (blocks), in one color. */
function box(from: [number, number, number], to: [number, number, number], color: number): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(to[0] - from[0], to[1] - from[1], to[2] - from[2]).toNonIndexed(), c = new THREE.Color(color);
  g.translate((from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2);
  g.deleteAttribute('uv');
  const n = g.getAttribute('position').count, col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}
const shade = (hex: number, k: number): number => {
  const f = (s: number) => Math.max(0, Math.min(255, Math.round(((hex >> s) & 255) * k)));
  return (f(16) << 16) | (f(8) << 8) | f(0);
};

/** A bed two blocks long, its foot in the cell at 0 and its head one further along z: wooden frame, white sheet, blanket. */
function bedGeometry(color: number): THREE.BufferGeometry {
  const p = 1 / 16, wood = 0x8a5a2e, dark = 0x6b431f, parts = [
    // Head and foot boards with their posts.
    box([0, 0, 30 * p], [1, 15 * p, 2], wood), box([1 * p, 3 * p, 30 * p - 0.01], [15 * p, 13 * p, 30 * p], dark),
    box([0, 15 * p, 30 * p], [2 * p, 1, 2], dark), box([14 * p, 15 * p, 30 * p], [1, 1, 2], dark),
    box([0, 0, 0], [1, 10 * p, 2 * p], wood), box([1 * p, 3 * p, -0.01], [15 * p, 8 * p, 0], dark),
    // The side rails, the sheet, and the blanket hanging over the sides a little.
    box([0.5 * p, 2.5 * p, 2 * p], [15.5 * p, 5 * p, 30 * p], dark),
    box([1 * p, 5 * p, 2 * p], [15 * p, 9 * p, 30 * p], 0xf2f0ea),
    box([0.4 * p, 4.4 * p, 2.2 * p], [15.6 * p, 10 * p, 19 * p], color),
    box([0.2 * p, 4.2 * p, 19 * p], [15.8 * p, 10.4 * p, 22 * p], shade(color, 1.3)),
    box([0.3 * p, 10 * p, 6 * p], [15.7 * p, 10.25 * p, 8 * p], shade(color, 0.72)), box([0.3 * p, 10 * p, 12 * p], [15.7 * p, 10.25 * p, 14 * p], shade(color, 0.72)),
    // The pillow.
    box([2 * p, 9 * p, 23.5 * p], [14 * p, 11.5 * p, 29.5 * p], 0xffffff), box([3 * p, 11.5 * p, 24.5 * p], [13 * p, 12 * p, 28.5 * p], 0xe3e7f0),
  ];
  const g = mergeGeometries(parts)!;
  for (const x of parts) x.dispose();
  return g;
}

/** The cloth of a flag: the team's color with a pale crown on it and a darker hem. */
function clothTexture(color: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 26;
  c.height = 17;
  const g = c.getContext('2d')!, css = (v: number) => `#${v.toString(16).padStart(6, '0')}`;
  g.fillStyle = css(color);
  g.fillRect(0, 0, 26, 17);
  for (let i = 0; i < 90; i++) {
    g.fillStyle = css(shade(color, i % 2 ? 1.1 : 0.92));
    g.fillRect((i * 7) % 26, (i * 11) % 17, 1, 1);
  }
  g.fillStyle = css(shade(color, 0.62));
  g.fillRect(0, 0, 26, 1);
  g.fillRect(0, 16, 26, 1);
  g.fillRect(25, 0, 1, 17);
  g.fillStyle = '#fff4d6';
  ['..x...x...x..', '..xx.xxx.xx..', '..xxxxxxxxx..', '..xxxxxxxxx..', '..x.xx.xx.x..', '..xxxxxxxxx..'].forEach((r, y) => [...r].forEach((v, x) => v === 'x' && g.fillRect(6 + x, 5 + y, 1, 1)));
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** The marker over a carrier, over a flag on the ground and over your own stand while you carry one. */
function markTexture(color: number, down: boolean): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!, css = `#${color.toString(16).padStart(6, '0')}`;
  const rows = down
    ? ['................', '......kkkk......', '......kwwk......', '......kwwk......', '......kwwk......', '......kwwk......', '...kkkkwwkkkk...', '...kwwwwwwwwk...', '...kkwwwwwwkk...', '....kkwwwwkk....', '.....kkwwkk.....', '......kkkk......']
    : ['...kkkk.........', '...kwwkkkkkkkk..', '...kwwccccccck..', '...kwwccccccck..', '...kwwccccccck..', '...kwwccccccck..', '...kwwkkkkkkkk..', '...kwwk.........', '...kwwk.........', '...kwwk.........', '...kkkk.........', '................', '.....kkkkkk.....', '.....kcccck.....', '......kcck......', '.......kk.......'];
  rows.forEach((r, y) => [...r].forEach((v, x) => {
    if (v === '.') return;
    g.fillStyle = v === 'k' ? '#0b0c12' : v === 'w' ? (down ? css : '#ffffff') : css;
    g.fillRect(x * 4, y * 4, 4, 4);
  }));
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const SEG = 10, POLE = 2.7;
interface FlagView { root: THREE.Group; cloth: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshLambertMaterial>; mark: THREE.Sprite; home: THREE.Sprite }
export interface At { x: number; y: number; z: number; yaw: number }

export class GoalThings {
  readonly group = new THREE.Group();
  private vert = new THREE.MeshLambertMaterial({ vertexColors: true });
  private free: { dispose(): void }[] = [this.vert];
  private flags: FlagView[] = [];
  private beds: THREE.Mesh[] = [];
  private gems: { root: THREE.Group; item: THREE.Group; rim: THREE.MeshLambertMaterial }[] = [];
  private gone = false;

  /** `bases`: the ones in play; a match of two teams on an arena for four leaves two islands empty. */
  constructor(private map: MapDef, private bases: Base[] = map.bases ?? []) {
    const pole = this.keep(mergeGeometries([box([-0.05, 0, -0.05], [0.05, POLE, 0.05], 0xd9dde6), box([-0.09, POLE, -0.09], [0.09, POLE + 0.16, 0.09], 0xf2c14a), box([-0.08, 0.02, -0.08], [0.08, 0.3, 0.08], 0x6b431f)])!);
    bases.forEach((b, side) => {
      const color = TEAM_HEX[side] ?? TEAM_HEX[0];
      if (b.flag) {
        const root = new THREE.Group(), geo = this.keep(new THREE.PlaneGeometry(1.35, 0.88, SEG, 1));
        geo.translate(0.72, POLE - 0.5, 0);
        const cloth = new THREE.Mesh(geo, this.keep(new THREE.MeshLambertMaterial({ map: this.keep(clothTexture(color)), side: THREE.DoubleSide })));
        const sprite = (down: boolean) => {
          const s = new THREE.Sprite(this.keep(new THREE.SpriteMaterial({ map: this.keep(markTexture(color, down)), depthTest: false, depthWrite: false, sizeAttenuation: false, fog: false, transparent: true })));
          s.scale.setScalar(0.062);
          s.renderOrder = 30;
          s.visible = false;
          this.group.add(s);
          return s;
        };
        root.add(new THREE.Mesh(pole, this.vert), cloth);
        this.group.add(root);
        this.flags[side] = { root, cloth, mark: sprite(false), home: sprite(true) };
      }
      if (b.bed) {
        const m = new THREE.Mesh(this.keep(bedGeometry(color)), this.vert);
        // Its foot at the middle of the edge, the head along (dx, dz).
        m.position.set(b.bed.x + 0.5, b.bed.y, b.bed.z + 0.5);
        m.rotation.y = Math.atan2(b.bed.dx, b.bed.dz);
        m.geometry.translate(-0.5, 0, -0.5);
        this.group.add(m);
        this.beds[side] = m;
      }
    });
    if (map.gems?.length) {
      const plate = this.keep(new THREE.BoxGeometry(1.5, 0.09, 1.5)), rimG = this.keep(new THREE.BoxGeometry(1.1, 0.12, 1.1)), stone = this.keep(new THREE.MeshLambertMaterial({ color: 0x3a4152 }));
      this.gems = map.gems.map((g) => {
        const root = new THREE.Group(), item = new THREE.Group(), rim = this.keep(new THREE.MeshLambertMaterial({ color: 0x2fc7b0 }));
        const base = new THREE.Mesh(plate, stone), top = new THREE.Mesh(rimG, rim);
        base.position.y = 0.045;
        top.position.y = 0.06;
        root.position.set(g.x, g.y, g.z);
        root.add(base, top, item);
        void itemGeometry('ui/gem', 1.6).then((geo) => {
          if (this.gone) return;
          const m = new THREE.Mesh(geo, this.vert);
          m.scale.setScalar(1 / 16);
          item.add(m);
        });
        this.group.add(root);
        return { root, item, rim };
      });
    }
  }
  private keep<T extends { dispose(): void }>(x: T): T {
    this.free.push(x);
    return x;
  }

  private wave(time: number): void {
    this.flags.forEach((f, k) => {
      if (!f.root.visible) return;
      const p = f.cloth.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i);
        p.setZ(i, Math.sin(time * 5 + k * 2 - x * 4.2) * 0.13 * Math.min(1, x));
      }
      p.needsUpdate = true;
      f.cloth.geometry.computeVertexNormals();
    });
  }
  private gemsAt(wait: (k: number) => number, time: number): void {
    this.gems.forEach((g, k) => {
      const w = wait(k), there = w <= 0, soon = Math.max(0, 1 - w / 200);
      // On its way it grows out of the plate; there it floats and turns.
      g.item.scale.setScalar(there ? 0.95 : 0.2 + soon * 0.35);
      g.item.position.y = there ? 1.05 + Math.sin(time * 2.2 + k) * 0.1 : 0.32 + soon * 0.2;
      g.item.rotation.y = there ? time * 1.6 + k : k;
      g.item.visible = there || soon > 0;
      g.rim.emissive.setHex(there ? 0x1a7a6c : 0x000000);
    });
  }

  /** In the menus and in the arena's pictures: everything in its place. */
  still(time: number): void {
    this.flags.forEach((f, side) => this.plant(f, this.bases[side]!.flag!, 0));
    this.wave(time);
    this.gemsAt(() => 0, time);
  }
  private plant(f: FlagView, at: { x: number; y: number; z: number }, lean: number): void {
    f.root.visible = true;
    f.root.position.set(at.x, at.y, at.z);
    f.root.rotation.set(0, 0.5, lean);
    f.root.scale.setScalar(1);
  }

  /** In a match, per frame. `me`: whose eyes these are (-1: nobody's); `carrying`: whose flag I have; `pose`: where a player is drawn. */
  frame(o: { flags?: FlagState[] | undefined; beds?: boolean[] | undefined; gems?: number[] | undefined; me: number; side: number; carrying: number; pose: (i: number) => At }, time: number): void {
    o.flags?.forEach((s, side) => {
      const f = this.flags[side], stand = this.bases[side]?.flag;
      if (!f || !stand) return;
      f.mark.visible = f.home.visible = false;
      const bob = Math.sin(time * 3) * 0.08;
      if (s.at === -1) this.plant(f, stand, 0);
      else if (s.at === -2) {
        this.plant(f, s, 0.42);
        f.mark.visible = true;
        f.mark.position.set(s.x, s.y + 3.3 + bob, s.z);
      } else {
        const p = o.pose(s.at), r = (p.yaw * Math.PI) / 180, mine = s.at === o.me;
        // On their back, leaning away from the head. My own I only know from the display: it would be behind my eyes.
        f.root.visible = !mine;
        f.root.position.set(p.x + Math.sin(r) * 0.3, p.y + 0.55, p.z - Math.cos(r) * 0.3);
        f.root.rotation.set(0, Math.PI / 2 - r, 0);
        f.root.rotateZ(-0.22);
        f.root.scale.setScalar(0.82);
        f.mark.visible = !mine;
        f.mark.position.set(p.x, p.y + 3.5 + bob, p.z);
      }
      // Where to bring it: over my own stand, while I carry theirs.
      if (o.carrying >= 0 && side === o.side) {
        f.home.visible = true;
        f.home.position.set(stand.x, stand.y + 4.2 + bob * 2, stand.z);
      }
    });
    this.beds.forEach((m, side) => { m.visible = o.beds?.[side] ?? true; });
    this.wave(time);
    if (o.gems) this.gemsAt((k) => o.gems![k] ?? 0, time);
  }

  dispose(): void {
    this.gone = true;
    this.group.removeFromParent();
    for (const x of this.free) x.dispose();
  }
}
