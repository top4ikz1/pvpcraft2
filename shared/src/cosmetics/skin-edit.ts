/**
 * What the skin editor does to pixels, without any drawing: which side of which body part a pixel is, its twin on the
 * other half of the body (Mirror), what a brush or a fill covers, and lighter, darker and recolored versions of a color.
 * Pixels are the 64x64 RGBA skin layout of skin.ts.
 */
import { baseBoxes, overlayBoxes } from './skin.ts';

/** Body parts in the order of baseBoxes and overlayBoxes. */
export const PARTS = ['head', 'body', 'rarm', 'larm', 'rleg', 'lleg'] as const;
export type Part = (typeof PARTS)[number];
/** Sides of a part in the order their pixels are laid out. Left and right are the character's own. */
export const SIDES = ['top', 'bottom', 'right', 'front', 'left', 'back'] as const;
export type Side = (typeof SIDES)[number];

export interface Face { part: Part; side: Side; /** The outer layer (hair, jacket, sleeves, trouser legs). */ top: boolean; x: number; y: number; w: number; h: number }
export type RGB = [number, number, number];
export type Px = [number, number];

const TWIN_PART: Record<Part, Part> = { head: 'head', body: 'body', rarm: 'larm', larm: 'rarm', rleg: 'lleg', lleg: 'rleg' };
const TWIN_SIDE: Record<Side, Side> = { top: 'top', bottom: 'bottom', front: 'front', back: 'back', left: 'right', right: 'left' };

export function skinFaces(slim: boolean): Face[] {
  const out: Face[] = [];
  for (const top of [false, true]) {
    (top ? overlayBoxes(slim) : baseBoxes(slim)).forEach(([u, v, w, h, d], i) => {
      const part = PARTS[i]!;
      const add = (side: Side, x: number, y: number, fw: number, fh: number) => out.push({ part, side, top, x, y, w: fw, h: fh });
      add('top', u + d, v, w, d);
      add('bottom', u + d + w, v, w, d);
      add('right', u, v + d, d, h);
      add('front', u + d, v + d, w, h);
      add('left', u + d + w, v + d, d, h);
      add('back', u + d + w + d, v + d, w, h);
    });
  }
  return out;
}

export function faceAt(faces: Face[], x: number, y: number): Face | null {
  return faces.find((f) => x >= f.x && x < f.x + f.w && y >= f.y && y < f.y + f.h) ?? null;
}

export function findFace(faces: Face[], part: Part, side: Side, top: boolean): Face {
  return faces.find((f) => f.part === part && f.side === side && f.top === top)!;
}

/** The same place on the other half of the body: the left arm for the right arm, the left cheek for the right cheek. */
export function twinPixel(faces: Face[], x: number, y: number): Px | null {
  const f = faceAt(faces, x, y);
  if (!f) return null;
  const t = findFace(faces, TWIN_PART[f.part], TWIN_SIDE[f.side], f.top);
  return [t.x + t.w - 1 - (x - f.x), t.y + (y - f.y)];
}

/** The square a brush of `size` pixels covers around a pixel, cut off at the edge of that side of the part. */
export function brushRect(f: Face, x: number, y: number, size: number): { x: number; y: number; w: number; h: number } {
  const o = Math.floor((size - 1) / 2);
  const x0 = Math.max(f.x, x - o), y0 = Math.max(f.y, y - o);
  const x1 = Math.min(f.x + f.w, x - o + size), y1 = Math.min(f.y + f.h, y - o + size);
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

export function rectPixels(r: { x: number; y: number; w: number; h: number }): Px[] {
  const out: Px[] = [];
  for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) out.push([x, y]);
  return out;
}

const at = (x: number, y: number) => (y * 64 + x) * 4;
export const solid = (img: Uint8ClampedArray, x: number, y: number): boolean => img[at(x, y) + 3]! >= 128;
export const colorAt = (img: Uint8ClampedArray, x: number, y: number): RGB => [img[at(x, y)]!, img[at(x, y) + 1]!, img[at(x, y) + 2]!];

/**
 * Two colors a person would call the same: clothes and hair are speckled with slightly lighter and darker pixels, and
 * a fill that wanted the exact color stopped after one of them.
 */
const NEAR = 46;
export function alike(a: RGB, b: RGB): boolean {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) <= NEAR;
}

/** Fill areas: touching pixels of a like color, the whole side, the whole body part, or that color everywhere. */
export type Area = 'touching' | 'side' | 'part' | 'everywhere';

export function fillPixels(img: Uint8ClampedArray, faces: Face[], x0: number, y0: number, area: Area): Px[] {
  const f = faceAt(faces, x0, y0);
  if (!f) return [];
  if (area === 'side') return rectPixels(f);
  if (area === 'part') return faces.filter((g) => g.part === f.part && g.top === f.top).flatMap(rectPixels);
  const full = solid(img, x0, y0);
  const c = colorAt(img, x0, y0);
  const same = (x: number, y: number) => (full ? solid(img, x, y) && alike(colorAt(img, x, y), c) : !solid(img, x, y));
  // Empty pixels everywhere would fill the whole outer layer: an empty start stays on its own side.
  if (area === 'everywhere' && full) return faces.flatMap(rectPixels).filter(([x, y]) => same(x, y));
  const seen = new Set<number>();
  const out: Px[] = [];
  const stack: Px[] = [[x0, y0]];
  while (stack.length) {
    const [x, y] = stack.pop()!;
    if (x < f.x || y < f.y || x >= f.x + f.w || y >= f.y + f.h || seen.has(y * 64 + x)) continue;
    seen.add(y * 64 + x);
    if (!same(x, y)) continue;
    out.push([x, y]);
    stack.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
  }
  return out;
}

const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
const lum = (c: RGB) => c[0] * 0.299 + c[1] * 0.587 + c[2] * 0.114;

/** A lighter (step above 0) or darker (below 0) version; lighter goes toward white, so black can be lightened too. */
export function shade(c: RGB, step: number): RGB {
  if (step >= 0) return [clamp(c[0] + (255 - c[0]) * step), clamp(c[1] + (255 - c[1]) * step), clamp(c[2] + (255 - c[2]) * step)];
  return [clamp(c[0] * (1 + step)), clamp(c[1] * (1 + step)), clamp(c[2] * (1 + step))];
}

/** A small, always equal change of a color for one pixel: the speckled cloth look of the skins made from parts. */
export function speckle(c: RGB, x: number, y: number): RGB {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return shade(c, (n - Math.floor(n) - 0.5) * 0.2);
}

/** Paint pixels one color. With `keep` their light and dark spots stay, so a recolored shirt still has its folds. */
export function paint(img: Uint8ClampedArray, px: Px[], c: RGB, keep = false): void {
  let mean = 0, n = 0;
  if (keep) for (const [x, y] of px) if (solid(img, x, y)) { mean += lum(colorAt(img, x, y)); n++; }
  mean = n ? mean / n : 0;
  for (const [x, y] of px) {
    let k = c;
    if (keep && n && solid(img, x, y)) {
      const r = Math.max(-0.55, Math.min(0.45, (lum(colorAt(img, x, y)) - mean) / Math.max(40, mean)));
      k = shade(c, r > 0 ? r * 0.6 : r);
    }
    const i = at(x, y);
    img[i] = k[0]; img[i + 1] = k[1]; img[i + 2] = k[2]; img[i + 3] = 255;
  }
}

export const toHex = (c: RGB): string => `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
export const fromHex = (s: string): RGB => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16)) as RGB;
