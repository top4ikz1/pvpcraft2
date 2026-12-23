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
  /** The same tiles for the "smooth" block textures: linear filtering with its own smaller copies (gfx.ts TILE_FRAG). */
  smooth(): THREE.Texture;
  cols: number;
  rows: number;
  tiles: string[];
  /** [u0, v0, u1, v1] of a tile, already flipped for WebGL. */
  uv(name: string): [number, number, number, number];
}

/**
 * The atlas with a chain of half-size copies, each averaged inside its own tile, so far blocks show their average
 * colour (no flicker) and never a neighbour tile's. Averages are taken in linear light. See-through pixels take the
 * colour of the tile's solid ones, so a smoothed leaf edge does not turn dark, and each smaller copy of a leaf or
 * grass tile keeps as much of itself solid as the full one, so trees do not thin out far away.
 */
function smoothAtlas(im: HTMLImageElement, cols: number, rows: number): THREE.Texture {
  const T = 16, w = cols * T, h = rows * T;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(im, 0, 0);
  const src = g.getImageData(0, 0, w, h).data;
  const toLin = (v: number) => Math.pow(v / 255, 2.2), toByte = (v: number) => Math.round(255 * Math.pow(Math.min(1, v), 1 / 2.2));
  const sizes = [T, T / 2, T / 4, T / 8, T / 16];
  const mips = sizes.map((s) => ({ data: new Uint8Array(cols * s * rows * s * 4), width: cols * s, height: rows * s }));
  for (let ty = 0; ty < rows; ty++) {
    for (let tx = 0; tx < cols; tx++) {
      // This tile as linear colour and alpha; the average of its solid pixels fills the see-through ones.
      let cur = new Float32Array(T * T * 4);
      const mean = [0, 0, 0];
      let solid = 0;
      for (let y = 0; y < T; y++) {
        for (let x = 0; x < T; x++) {
          const i = ((ty * T + y) * w + tx * T + x) * 4, o = (y * T + x) * 4;
          for (let k = 0; k < 3; k++) cur[o + k] = toLin(src[i + k]!);
          cur[o + 3] = src[i + 3]! / 255;
          if (cur[o + 3]! >= 0.5) {
            solid++;
            for (let k = 0; k < 3; k++) mean[k]! += cur[o + k]!;
          }
        }
      }
      const cover = solid / (T * T);
      for (let o = 0; o < cur.length; o += 4) if (cur[o + 3]! < 0.5) for (let k = 0; k < 3; k++) cur[o + k] = mean[k]! / Math.max(1, solid);
      sizes.forEach((s, l) => {
        if (l > 0) {
          const half = new Float32Array(s * s * 4), p = s * 2;
          for (let y = 0; y < s; y++) {
            for (let x = 0; x < s; x++) {
              for (let k = 0; k < 4; k++) {
                const at = (dx: number, dy: number) => cur[((y * 2 + dy) * p + x * 2 + dx) * 4 + k]!;
                half[(y * s + x) * 4 + k] = (at(0, 0) + at(1, 0) + at(0, 1) + at(1, 1)) / 4;
              }
            }
          }
          cur = half;
        }
        // The alpha that keeps the same share of the tile solid at the shader's 0.5 cut.
        let gain = 1;
        if (cover > 0 && cover < 1 && l > 0) {
          const a = Array.from({ length: s * s }, (_, i) => cur[i * 4 + 3]!).sort((m, n) => n - m);
          const cut = a[Math.min(a.length - 1, Math.max(0, Math.round(cover * a.length) - 1))]!;
          gain = cut > 0 ? 0.52 / cut : 1;
        }
        const out = mips[l]!;
        for (let y = 0; y < s; y++) {
          for (let x = 0; x < s; x++) {
            const o = (y * s + x) * 4;
            // Bottom row first: the texture is uploaded without a flip.
            const i = ((out.height - 1 - (ty * s + y)) * out.width + tx * s + x) * 4;
            for (let k = 0; k < 3; k++) out.data[i + k] = toByte(cur[o + k]!);
            out.data[i + 3] = Math.round(255 * Math.min(1, cur[o + 3]! * gain));
          }
        }
      });
    }
  }
  const t = new THREE.DataTexture(mips[0]!.data, w, h, THREE.RGBAFormat);
  t.mipmaps = mips;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = false;
  t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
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
        let soft: THREE.Texture | null = null;
        const smooth = () => (soft ??= smoothAtlas(texture.image as HTMLImageElement, meta.cols, meta.rows));
        return { texture, smooth, cols: meta.cols, rows: meta.rows, tiles: meta.tiles, uv };
      },
    );
  }
  return atlasP;
}

/** Pixels of a 16x16 sprite as RGBA bytes, with a weapon look or shield design applied (item-looks.ts). */
export async function spritePixels(name: string, look = ''): Promise<{ data: Uint8ClampedArray; w: number; h: number }> {
  const im = await loadImage(name.startsWith('ui/') ? `/assets/${name}.png` : `/assets/items/${name}.png`);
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
/** Shapes in own colors kept at once: every color tried makes a new one, and three.js reloads one that is needed again. */
const OWN_GEO_MAX = 24;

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
    const own = [...itemGeo.keys()].filter((k) => k.includes('~'));
    for (const k of own.slice(0, Math.max(0, own.length - OWN_GEO_MAX))) {
      void itemGeo.get(k)!.then((g) => g.dispose());
      itemGeo.delete(k);
    }
  }
  return p;
}
