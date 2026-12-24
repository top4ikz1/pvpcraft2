/**
 * Items in hand, shared by the first-person view and the player model: the 3D shape of each item and Minecraft's
 * display transforms for it (the item model's "display" block: firstperson and thirdperson, right and left hand).
 * Flat items are their 16x16 sprite pushed out into a thin slab; a block (planks) is a small cube. Shapes are in
 * pixels with the centre at 0, as Minecraft's item models are before their -0.5 offset.
 */
import * as THREE from 'three';
import { ITEMS, type ItemId } from '../../../shared/src/config/game.ts';
import { shieldLook, weaponLook, type Gear } from '../../../shared/src/cosmetics/gear.ts';
import { weaponKind } from './item-looks.ts';
import { itemGeometry, loadImage } from './textures.ts';
import { tridentClock, tridentGeometry, tridentMaterial } from './trident-model.ts';

/** `left`: the turn in the left hand, for items that have their own; the others mirror `rot`. */
export interface Display { rot: [number, number, number]; tr: [number, number, number]; sc: number; left?: [number, number, number] }

export type HeldKind = 'handheld' | 'generated' | 'bow' | 'block' | 'shield' | 'trident';

/** Items that are a small cube in the hand. */
const isCube = (id: ItemId): boolean => id === 'planks' || id === 'wool' || id === 'tough' || id === 'tnt';

export function heldKind(id: ItemId): HeldKind {
  if (isCube(id)) return 'block';
  if (id === 'shield') return 'shield';
  if (id === 'bow') return 'bow';
  if (id === 'trident' || id === 'riptide') return 'trident';
  return ITEMS[id].weapon ? 'handheld' : 'generated';
}

/**
 * Minecraft's values (item/generated, item/handheld, item/bow, block/block). The shield is our flat sprite, not
 * Minecraft's shield model, so its numbers are our own: held on the forearm, its face straight ahead with no turn or
 * tilt (the owner asked why it was turned, 2026-12-05), as Minecraft's shield faces forward.
 *
 * Weapons and bows have a left-hand turn of their own there (item/handheld's firstperson_lefthand and so on), given here
 * as it ends up: a sprite stands in the plane its hand swings in, so its mirror image is the same turn, not the opposite
 * one. Mirroring the turn as well laid every weapon forward in the left hand (owner 2026-12-21: "fix how ur charater is
 * holding the weapon when its in the left hand").
 */
export const FIRST_PERSON: Record<HeldKind, Display> = {
  handheld: { rot: [0, -90, 25], tr: [1.13, 3.2, 1.13], sc: 0.68, left: [0, -90, 25] },
  generated: { rot: [0, -90, 25], tr: [1.13, 3.2, 1.13], sc: 0.68 },
  bow: { rot: [0, -90, 25], tr: [1.13, 3.2, 1.13], sc: 0.68, left: [0, -90, 25] },
  block: { rot: [0, 45, 0], tr: [0, 0, 0], sc: 0.4 },
  shield: { rot: [0, 0, 0], tr: [1, 1, -1], sc: 0.82 },
  // Upright beside the view like a staff, its points a little ahead and inward.
  trident: { rot: [-12, 104, 0], tr: [1.5, 3.4, -1], sc: 0.74, left: [-12, -104, 0] },
};
/** First person, shield raised: closer to the middle and higher, covering part of the view, still facing ahead. */
export const FIRST_PERSON_BLOCKING: Display = { rot: [0, 0, 0], tr: [-5.5, 4.5, -1.5], sc: 0.82 };

export const THIRD_PERSON: Record<HeldKind, Display> = {
  handheld: { rot: [0, -90, 55], tr: [0, 4, 0.5], sc: 0.85, left: [0, -90, 55] },
  generated: { rot: [0, 0, 0], tr: [0, 3, 1], sc: 0.55 },
  bow: { rot: [-80, 260, -40], tr: [-1, -2, 2.5], sc: 0.9, left: [-80, 280, -40] },
  block: { rot: [75, 45, 0], tr: [0, 2.5, 0], sc: 0.375 },
  // Upright on the outside of the forearm, its face turned outward (with no turn it lay flat like a tray and showed
  // only its edge to the other player).
  shield: { rot: [72, 90, 0], tr: [2, -2.5, 3], sc: 0.85 },
  // Held at its middle, standing up beside them with the points a little forward.
  trident: { rot: [62, 0, 0], tr: [0, 1, 1], sc: 1, left: [62, 0, 0] },
};
/** Third person, shield raised: upright in front of the chest, its face toward whoever the player is looking at. */
export const THIRD_PERSON_BLOCKING: Display = { rot: [36, 150, 0], tr: [-0.5, 0, 2], sc: 0.85 };

/** A trident drawn back to throw: in first person level with the eyes on that side, its points ahead; on the model turned
 *  round in the raised hand, so that it points where the player looks. */
export const FIRST_PERSON_THROW: Display = { rot: [-90, 62, 0], tr: [0, 0, 0], sc: 0.8, left: [-90, -62, 0] };
export const THIRD_PERSON_THROW: Display = { rot: [180, 0, 0], tr: [0, 0, 0.5], sc: 1, left: [180, 0, 0] };

/** Between two holds, `f` 0 to 1 (a shield on its way up). */
export function lerpDisplay(a: Display, b: Display, f: number): Display {
  const l = (x: number, y: number) => x + (y - x) * f;
  return {
    rot: [l(a.rot[0], b.rot[0]), l(a.rot[1], b.rot[1]), l(a.rot[2], b.rot[2])],
    tr: [l(a.tr[0], b.tr[0]), l(a.tr[1], b.tr[1]), l(a.tr[2], b.tr[2])],
    sc: l(a.sc, b.sc),
  };
}

/**
 * How far up a shield is drawn, for the share `r` of its raise time gone by. It moves from the first moment, and drops
 * into place as it starts to block, so a shield that looks up always is (owner 2026-12-22: hits went "THRU the shield").
 */
export function raiseEase(r: number): number {
  return r >= 1 ? 1 : 0.8 * Math.max(0, r);
}

const D = Math.PI / 180;

/**
 * ItemTransform.apply: translate (pixels), rotate X then Y then Z, scale; the left hand mirrors x, and takes its own turn
 * or mirrors the y-rotation and z-rotation. `unit` is the size of a pixel in the space it goes into: 1/16 in first person (blocks), 1 inside the
 * player model (which works in pixels).
 */
export function displayMatrix(d: Display, left: boolean, unit = 1 / 16): THREE.Matrix4 {
  const k = left ? -1 : 1;
  const m = new THREE.Matrix4().makeTranslation(k * d.tr[0] * unit, d.tr[1] * unit, d.tr[2] * unit);
  const [x, y, z] = left ? d.left ?? [d.rot[0], -d.rot[1], -d.rot[2]] : d.rot;
  m.multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(x * D, y * D, z * D, 'XYZ')));
  // Shapes are in pixels: a pixel's size goes into the scale.
  m.multiply(new THREE.Matrix4().makeScale(d.sc * unit, d.sc * unit, d.sc * unit));
  return m;
}

/** How an item looks in this player's hands: the shield design or that weapon's look, with their own colors ('' is plain). */
export function heldLook(g: Gear, id: ItemId): string {
  if (id === 'shield') return shieldLook(g);
  const kind = weaponKind(ITEMS[id].sprite);
  return kind ? weaponLook(g, kind) : '';
}

const shining = new Map<ItemId, THREE.MeshLambertMaterial>();
/** The material an item needs for itself (the tridents shimmer), or null: then it takes its owner's. */
export function heldMaterial(id: ItemId): THREE.MeshLambertMaterial | null {
  if (id !== 'trident' && id !== 'riptide') return null;
  tridentClock();
  let m = shining.get(id);
  if (!m) shining.set(id, (m = tridentMaterial(id === 'riptide')));
  return m;
}

const blocks = new Map<string, Promise<THREE.BufferGeometry>>();

/** The 3D shape of an item; `look` is a weapon look for weapons, a design for the shield (item-looks.ts), and the team's
 *  color for wool. */
export function heldGeometry(id: ItemId, look = ''): Promise<THREE.BufferGeometry> {
  if (id === 'trident' || id === 'riptide') return Promise.resolve(tridentGeometry(id === 'riptide'));
  if (!isCube(id)) return itemGeometry(ITEMS[id].sprite, 0.6, look);
  const tile = id === 'tough' ? 'stone_bricks' : id === 'wool' ? `wool_${look || 'white'}` : id;
  let p = blocks.get(tile);
  if (!p) blocks.set(tile, (p = id === 'tnt' ? tntPixels().then(cube) : atlasPixels(tile).then((px) => cube([px, px, px]))));
  return p;
}

/** TNT: red sticks with a pale band round them, and the fuse on top. */
async function tntPixels(): Promise<Uint8ClampedArray[]> {
  const face = (f: (x: number, y: number) => number) => {
    const out = new Uint8ClampedArray(16 * 16 * 4);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const c = f(x, y);
      out.set([c >> 16, (c >> 8) & 255, c & 255, 255], (y * 16 + x) * 4);
    }
    return out;
  };
  const stick = (x: number) => [0x8f2018, 0xd8402f, 0xe85a45, 0xc23325][x % 4]!;
  const side = face((x, y) => (y > 5 && y < 10 ? (y === 6 || y === 9 ? 0xb9a98a : 0xe9dcc0) : y === 0 || y === 15 ? 0x7d1a14 : stick(x)));
  const end = (fuse: boolean) => face((x, y) => (fuse && x > 6 && x < 9 && y > 6 && y < 9 ? 0x2b2b2f : (x % 4 === 0 || y % 4 === 0) ? 0x9c271d : 0xd8402f));
  return [end(true), side, end(false)];
}

/** The pixels of one tile of the block textures. */
async function atlasPixels(tile: string): Promise<Uint8ClampedArray> {
  const [im, meta] = await Promise.all([loadImage('/assets/atlas.png'), fetch('/assets/atlas.json').then((r) => r.json() as Promise<{ cols: number; tiles: string[] }>)]);
  const c = document.createElement('canvas');
  c.width = c.height = 16;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  const i = Math.max(0, meta.tiles.indexOf(tile));
  g.drawImage(im, (i % meta.cols) * 16, Math.floor(i / meta.cols) * 16, 16, 16, 0, 0, 16, 16);
  return g.getImageData(0, 0, 16, 16).data;
}

/** A 16-pixel cube coloured pixel by pixel (one material for every held item): its top, its sides and its bottom. */
function cube([top, side, bottom]: Uint8ClampedArray[]): THREE.BufferGeometry {
  const lin = (v: number) => Math.pow(v / 255, 2.2);
  const pos: number[] = [], col: number[] = [], nrm: number[] = [];
  // Each face: origin corner, the u and v directions across it (16 pixels each), and its normal.
  const faces: [number[], number[], number[], number[]][] = [
    [[-8, 8, 8], [1, 0, 0], [0, 0, -1], [0, 1, 0]], // top
    [[-8, -8, -8], [1, 0, 0], [0, 0, 1], [0, -1, 0]], // bottom
    [[-8, 8, 8], [1, 0, 0], [0, -1, 0], [0, 0, 1]], // front
    [[8, 8, -8], [-1, 0, 0], [0, -1, 0], [0, 0, -1]], // back
    [[8, 8, 8], [0, 0, -1], [0, -1, 0], [1, 0, 0]], // right
    [[-8, 8, -8], [0, 0, 1], [0, -1, 0], [-1, 0, 0]], // left
  ];
  for (const [o, u, v, n] of faces) {
    const px = (n[1]! > 0 ? top : n[1]! < 0 ? bottom : side)!;
    // Wind each pixel's two triangles so they face along the normal (u x v points in or out depending on the face).
    const cr = [u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!];
    const out = cr[0]! * n[0]! + cr[1]! * n[1]! + cr[2]! * n[2]! > 0;
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const k = (y * 16 + x) * 4;
        const rgb = [lin(px[k]!), lin(px[k + 1]!), lin(px[k + 2]!)];
        const at = (a: number, b: number) => [0, 1, 2].map((j) => o[j]! + u[j]! * a + v[j]! * b);
        const a = at(x, y), b = at(x + 1, y), cc = at(x + 1, y + 1), d = at(x, y + 1);
        for (const q of out ? [a, b, cc, a, cc, d] : [a, cc, b, a, d, cc]) {
          pos.push(q[0]!, q[1]!, q[2]!);
          col.push(rgb[0]!, rgb[1]!, rgb[2]!);
          nrm.push(n[0]!, n[1]!, n[2]!);
        }
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  return geo;
}
