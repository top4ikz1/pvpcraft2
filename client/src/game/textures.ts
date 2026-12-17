/** Loading the pixel art: the block atlas, 64x64 skins and 16x16 item sprites, all with crisp nearest filtering. */
import * as THREE from 'three';
import { applyShieldDesign, applyWeaponLook, isWeaponSprite } from './item-looks.ts';

const loader = new THREE.TextureLoader();
const cache = new Map<string, Promise<THREE.Texture>>();
const images = new Map<string, Promise<HTMLImageElement>>();

export function pixelTexture(url: string): Promise<THREE.Texture> {
  let p = cache.get(url);
  if (!p) {
    p = loader.loadAsync(url).then((t) => {
      t.magFilter = THREE.NearestFilter;
      t.minFilter = THREE.NearestFilter;
      t.generateMipmaps = false;
      t.colorSpace = THREE.SRGBColorSpace;
      return t;
    });
    cache.set(url, p);
  }
  return p;
}

export function loadImage(url: string): Promise<HTMLImageElement> {
  let p = images.get(url);
  if (!p) {
    p = new Promise((res, rej) => {
      const im = new Image();
      im.onload = () => res(im);
      im.onerror = () => rej(new Error(`Could not load ${url}`));
      im.src = url;
    });
    images.set(url, p);
  }
  return p;
}

export interface Atlas {
  texture: THREE.Texture;
  cols: number;
  rows: number;
  tiles: string[];
  /** [u0, v0, u1, v1] of a tile, already flipped for WebGL. */
  uv(name: string): [number, number, number, number];
}

let atlasP: Promise<Atlas> | null = null;
export function loadAtlas(): Promise<Atlas> {
  if (!atlasP) {
    atlasP = Promise.all([pixelTexture('/assets/atlas.png'), fetch('/assets/atlas.json').then((r) => r.json() as Promise<{ cols: number; rows: number; tiles: string[] }>)]).then(
      ([texture, meta]) => {
        const e = 0.0004; // a hair inside each tile so neighbours never bleed in
        const uv = (name: string): [number, number, number, number] => {
          const i = Math.max(0, meta.tiles.indexOf(name));
          const c = i % meta.cols, r = Math.floor(i / meta.cols);
          return [c / meta.cols + e, 1 - (r + 1) / meta.rows + e, (c + 1) / meta.cols - e, 1 - r / meta.rows - e];
        };
        return { texture, cols: meta.cols, rows: meta.rows, tiles: meta.tiles, uv };
      },
    );
  }
  return atlasP;
}

/** Pixels of a 16x16 sprite as RGBA bytes, with a weapon look or shield design applied (item-looks.ts). */
export async function spritePixels(name: string, look = ''): Promise<{ data: Uint8ClampedArray; w: number; h: number }> {
  const im = await loadImage(`/assets/items/${name}.png`);
  const c = document.createElement('canvas');
  c.width = im.width;
  c.height = im.height;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(im, 0, 0);
  const data = g.getImageData(0, 0, im.width, im.height).data;
  if (look && isWeaponSprite(name)) applyWeaponLook(name, look, data, im.width, im.height);
  else if (look && name === 'shield') applyShieldDesign(look, data, im.width, im.height);
  return { data, w: im.width, h: im.height };
}

const itemGeo = new Map<string, Promise<THREE.BufferGeometry>>();

/**
 * A held item as Minecraft draws it: the sprite extruded into a thin slab, one box face per pixel edge, sides a
 * little darker. Units are pixels, the sprite centre at 0, x along columns and y up; `depth` in pixels
 * (0.6, thinner than Minecraft's 1, owner's call 2026-12-04).
 */
export function itemGeometry(name: string, depth = 0.6, look = ''): Promise<THREE.BufferGeometry> {
  const key = `${name}:${depth}:${look}`;
  let p = itemGeo.get(key);
  if (!p) {
    p = spritePixels(name, look).then(({ data, w, h }) => {
      const pos: number[] = [], col: number[] = [], nrm: number[] = [];
      const at = (x: number, y: number) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : data[(y * w + x) * 4 + 3]!);
      const rgb = (x: number, y: number): [number, number, number] => {
        const i = (y * w + x) * 4;
        const lin = (v: number) => Math.pow(v / 255, 2.2);
        return [lin(data[i]!), lin(data[i + 1]!), lin(data[i + 2]!)];
      };
      const quad = (a: number[], b: number[], c: number[], d: number[], n: number[], k: [number, number, number]) => {
        for (const v of [a, b, c, a, c, d]) {
          pos.push(v[0]!, v[1]!, v[2]!);
          col.push(k[0], k[1], k[2]);
          nrm.push(n[0]!, n[1]!, n[2]!);
        }
      };
      const z = depth / 2;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          if (at(x, y) < 128) continue;
          const c = rgb(x, y);
          const x0 = x - w / 2, x1 = x0 + 1, y1 = h / 2 - y, y0 = y1 - 1;
          quad([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], [0, 0, 1], c);
          quad([x1, y0, -z], [x0, y0, -z], [x0, y1, -z], [x1, y1, -z], [0, 0, -1], c);
          const s = (k: number): [number, number, number] => [c[0] * k, c[1] * k, c[2] * k];
          if (at(x - 1, y) < 128) quad([x0, y0, -z], [x0, y0, z], [x0, y1, z], [x0, y1, -z], [-1, 0, 0], s(0.72));
          if (at(x + 1, y) < 128) quad([x1, y0, z], [x1, y0, -z], [x1, y1, -z], [x1, y1, z], [1, 0, 0], s(0.72));
          if (at(x, y - 1) < 128) quad([x0, y1, z], [x1, y1, z], [x1, y1, -z], [x0, y1, -z], [0, 1, 0], s(0.86));
          if (at(x, y + 1) < 128) quad([x0, y0, -z], [x1, y0, -z], [x1, y0, z], [x0, y0, z], [0, -1, 0], s(0.6));
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
      return g;
    });
    itemGeo.set(key, p);
  }
  return p;
}
