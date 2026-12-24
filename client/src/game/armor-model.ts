/**
 * Armor on the bodies (owner 2026-12-23: "add like armor ... like in minecraft"): Minecraft's boxes over the player's own,
 * helmet, chestplate and boots a pixel out, the leggings half a pixel, all from one picture (tools/art/armor.py) with a row
 * for every material. The last row is leather without its color, for the teams' dyed leather in BedWars.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { wornAt, type ArmorCode, type Material } from '../../../shared/src/config/armor.ts';
import { TEAM_HEX } from './teams.ts';
import { skinBox } from './skin-box.ts';

export type BodyPart = 'head' | 'body' | 'rarm' | 'larm' | 'rleg' | 'lleg';
/** The rows of the picture, as armor.py draws them. */
const ROWS: Record<Exclude<Material, 'none'>, number> = { leather: 0, chain: 1, gold: 2, iron: 3, diamond: 4, netherite: 5 };
const DYED = 6, W = 128, H = 32 * 7;

let picture: THREE.Texture | null = null;
/** One for each player (it turns red with them when they are hit); they share the picture. */
export function armorMaterial(): THREE.MeshLambertMaterial {
  if (!picture) {
    picture = new THREE.TextureLoader().load('/assets/armor.png');
    picture.magFilter = THREE.NearestFilter;
    picture.minFilter = THREE.NearestFilter;
    picture.generateMipmaps = false;
    picture.colorSpace = THREE.SRGBColorSpace;
  }
  return new THREE.MeshLambertMaterial({ map: picture, alphaTest: 0.5, vertexColors: true, side: THREE.DoubleSide });
}

const made = new Map<string, THREE.BufferGeometry | null>();
/** What covers this part of the body, as one piece, or null. `team`: whose leather it is (-1: nobody's). */
export function armorPart(part: BodyPart, code: ArmorCode, slim: boolean, team: number): THREE.BufferGeometry | null {
  const [helm, chest, legs, boots] = [0, 1, 2, 3].map((i) => wornAt(code, i)) as [Material, Material, Material, Material];
  const worn = part === 'head' ? helm : part === 'rarm' || part === 'larm' ? chest : part === 'body' ? `${chest}/${legs}` : `${legs}/${boots}`;
  const key = `${part}|${worn}|${slim}|${worn.includes('leather') ? team : -1}`, was = made.get(key);
  if (was !== undefined) return was;
  const list: THREE.BufferGeometry[] = [];
  const add = (m: Material, sheet: 0 | 1, u: number, v: number, w: number, h: number, d: number, lo: [number, number, number], out: number) => {
    if (m === 'none') return;
    const dyed = m === 'leather' && team >= 0, row = dyed ? DYED : ROWS[m];
    const g = skinBox(u + sheet * 64, v + row * 32, w, h, d, lo, out, W, H), n = g.getAttribute('position').count, c = new THREE.Color(dyed ? TEAM_HEX[team % TEAM_HEX.length] : 0xffffff);
    if (dyed) c.lerp(new THREE.Color(0xffffff), 0.12);
    g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [c.r, c.g, c.b]).flat(), 3));
    list.push(g);
  };
  const ax = slim ? 0.5 : 0;
  if (part === 'head') add(helm, 0, 0, 0, 8, 8, 8, [-4, 0, -4], 1);
  else if (part === 'body') {
    add(legs, 1, 16, 16, 8, 12, 4, [-4, -12, -2], 0.51);
    add(chest, 0, 16, 16, 8, 12, 4, [-4, -12, -2], 1.01);
  } else if (part === 'rarm') add(chest, 0, 40, 16, 4, 12, 4, [-3 + ax, -10, -2], 1);
  else if (part === 'larm') add(chest, 0, 40, 16, 4, 12, 4, [-1 - ax, -10, -2], 1);
  else {
    add(legs, 1, 0, 16, 4, 12, 4, [-2, -12, -2], 0.5);
    add(boots, 0, 0, 16, 4, 12, 4, [-2, -12, -2], 1);
  }
  const g = list.length > 1 ? mergeGeometries(list) : list[0] ?? null;
  made.set(key, g);
  return g;
}
export const MATERIAL_HEX: Record<Material, string> = { none: '#3a3f55', leather: '#c67a3f', chain: '#c4cbd6', gold: '#ffdf4a', iron: '#e6eaf0', diamond: '#6ff3e6', netherite: '#655a68' };
