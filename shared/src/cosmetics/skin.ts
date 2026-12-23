/**
 * Draws a look as a 64x64 skin in Minecraft's skin layout, pixel by pixel, in the style of the stage 1 art
 * (tools/art/models.py skin_parts: cloth with a little grain and a top-to-bottom shade, hair in strands, a face with
 * brows, eyes, nose and mouth). The same code runs in the browser and in the tests, so the tests can check every
 * look. The base layer is always fully opaque: a cosmetic can never make a player see-through.
 */
import { rng } from '../util/rng.ts';
import type { HairStyle, Look } from './look.ts';

type C3 = [number, number, number];

export function hex(h: string): C3 {
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
const mul = (c: C3, k: number): C3 => [c[0] * k, c[1] * k, c[2] * k];
const mix = (a: C3, b: C3, t: number): C3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const clamp = (v: number) => Math.max(0, Math.min(255, v));

/** One face of a box: h rows by w columns of RGBA. */
class Face {
  readonly px: Float32Array;
  constructor(readonly h: number, readonly w: number) {
    this.px = new Float32Array(h * w * 4);
  }
  set(r: number, c: number, col: C3, k = 1): void {
    if (r < 0 || c < 0 || r >= this.h || c >= this.w) return;
    const i = (r * this.w + c) * 4;
    this.px[i] = clamp(col[0] * k);
    this.px[i + 1] = clamp(col[1] * k);
    this.px[i + 2] = clamp(col[2] * k);
    this.px[i + 3] = 255;
  }
  get(r: number, c: number): C3 {
    const i = (r * this.w + c) * 4;
    return [this.px[i]!, this.px[i + 1]!, this.px[i + 2]!];
  }
  /** Whether this pixel is drawn at all. */
  alpha(r: number, c: number): boolean {
    return this.px[(r * this.w + c) * 4 + 3]! > 0;
  }
  shade(r: number, c: number, k: number): void {
    if (r < 0 || c < 0 || r >= this.h || c >= this.w) return;
    const i = (r * this.w + c) * 4;
    for (let j = 0; j < 3; j++) this.px[i + j] = clamp(this.px[i + j]! * k);
  }
  shadeRow(r: number, k: number): void {
    for (let c = 0; c < this.w; c++) this.shade(r, c, k);
  }
  fillRow(r: number, col: C3): void {
    for (let c = 0; c < this.w; c++) this.set(r, c, col);
  }
  /** Copy pixel (r, c) from another face of the same size. */
  take(src: Face, r: number, c: number): void {
    if (r < 0 || c < 0 || r >= this.h || c >= this.w) return;
    const i = (r * this.w + c) * 4;
    for (let j = 0; j < 4; j++) this.px[i + j] = src.px[i + j]!;
  }
  takeRows(src: Face, r0: number, r1: number, c0 = 0, c1 = this.w): void {
    for (let r = r0; r < r1; r++) for (let c = c0; c < c1; c++) this.take(src, r, c);
  }
  copy(k = 1): Face {
    const f = new Face(this.h, this.w);
    f.px.set(this.px);
    if (k !== 1) for (let i = 0; i < f.px.length; i += 4) for (let j = 0; j < 3; j++) f.px[i + j] = clamp(f.px[i + j]! * k);
    return f;
  }
}

type R = () => number;
type Box = Record<'+x' | '-x' | '+y' | '-y' | '+z' | '-z', Face>;

/** Cloth: the color with a little grain, darker toward the bottom, optional darker edge columns. */
function cloth(r: R, h: number, w: number, color: string | C3, v = 0.05, grad = 0.1, edge = 0): Face {
  const f = new Face(h, w);
  const c = typeof color === 'string' ? hex(color) : color;
  const choices = [-v, 0, 0, 0, v * 0.7];
  for (let row = 0; row < h; row++) {
    const g = h > 1 ? 1 + grad / 2 - (grad * row) / (h - 1) : 1 + grad / 2;
    for (let col = 0; col < w; col++) {
      const k = 1 + choices[Math.floor(r() * 5)]!;
      const e = edge && w > 2 && (col === 0 || col === w - 1) ? 1 - edge : 1;
      f.set(row, col, c, k * g * e);
    }
  }
  return f;
}

function clear(h: number, w: number): Face {
  return new Face(h, w);
}

/** Hair: cloth in alternating lighter and darker strands. */
function hairTex(r: R, h: number, w: number, color: string): Face {
  const t = cloth(r, h, w, color, 0.07, 0.06);
  for (let x = 0; x < w; x++) {
    const k = [1.1, 1, 0.88, 1][(x + (r() < 0.5 ? 0 : 1)) % 4]!;
    for (let row = 0; row < h; row++) t.shade(row, x, k);
  }
  return t;
}

function box(make: (key: keyof Box) => Face): Box {
  return { '+x': make('+x'), '-x': make('-x'), '+y': make('+y'), '-y': make('-y'), '+z': make('+z'), '-z': make('-z') };
}

const SIDES = ['+z', '+x', '-x', '-z'] as const;

/** How far the hair comes down: front, sides and back rows on the hair layer, and rows on the head itself. */
const HAIR: Record<HairStyle, { front: number; side: number; back: number; base: number; lim: number }> = {
  short: { front: 2, side: 3, back: 7, base: 2, lim: 6 },
  fringe: { front: 2, side: 3, back: 7, base: 2, lim: 6 },
  long: { front: 2, side: 4, back: 8, base: 2, lim: 8 },
  buzz: { front: 1, side: 2, back: 5, base: 1, lim: 6 },
  spiky: { front: 2, side: 3, back: 6, base: 2, lim: 6 },
  curly: { front: 2, side: 4, back: 7, base: 2, lim: 7 },
  bun: { front: 1, side: 3, back: 6, base: 2, lim: 6 },
  mohawk: { front: 0, side: 0, back: 0, base: 0, lim: 0 },
  sidepart: { front: 2, side: 3, back: 7, base: 2, lim: 6 },
  bald: { front: 0, side: 0, back: 0, base: 0, lim: 0 },
  ponytail: { front: 2, side: 3, back: 4, base: 2, lim: 5 },
  braids: { front: 2, side: 4, back: 6, base: 2, lim: 6 },
  afro: { front: 3, side: 6, back: 8, base: 3, lim: 7 },
  undercut: { front: 2, side: 1, back: 2, base: 2, lim: 2 },
  bowl: { front: 3, side: 5, back: 5, base: 2, lim: 5 },
  messy: { front: 2, side: 3, back: 7, base: 2, lim: 6 },
  pigtails: { front: 2, side: 3, back: 5, base: 2, lim: 5 },
  wavy: { front: 2, side: 5, back: 8, base: 2, lim: 8 },
};

/** `over`: hair that hangs down over the body, drawn on the body's second layer (tails, braids, long waves). */
function headParts(look: Look, r: R): { head: Box; hat: Box; over?: Box } {
  const S = look.skin, skin = hex(S), hairC = hex(look.hair);
  const head = box(() => cloth(r, 8, 8, S, 0.03, 0.05));
  const f = head['+z'];
  for (let row = 0; row < 8; row++) {
    f.shade(row, 0, 0.93);
    f.shade(row, 7, 0.93);
  }
  const bald = look.hairStyle === 'bald';
  const brow = !bald && (hairC[0] + hairC[1] + hairC[2]) / 3 < 150 ? mul(hairC, 0.8) : mul(skin, 0.72);
  const lip: C3 = [skin[0] * 0.72 + 30, skin[1] * 0.72, skin[2] * 0.72];
  const eyes = hex(look.eyes), white = hex('f5f5f5');
  // brows, eyes, nose, mouth, chin (the stage 1 face), then the face style on top
  for (const c of [1, 2, 5, 6]) f.set(3, c, brow);
  f.set(4, 1, white); f.set(4, 2, eyes); f.set(4, 5, eyes); f.set(4, 6, white);
  f.set(5, 3, skin, 0.9); f.set(5, 4, skin, 0.86);
  f.set(6, 3, lip); f.set(6, 4, lip, 0.95);
  for (let c = 0; c < 8; c++) f.set(7, c, skin, 0.94);
  switch (look.face) {
    case 'smile':
      f.set(6, 2, lip, 0.85); f.set(6, 5, lip, 0.85); f.set(6, 3, hex('efe9e2')); f.set(6, 4, hex('e2dbd2'));
      break;
    case 'freckles':
      for (const [rr, cc] of [[5, 1], [5, 6], [5, 2], [6, 6]] as const) f.set(rr, cc, mix(skin, hex('8a4a2a'), 0.32));
      break;
    case 'stern':
      f.set(4, 1, skin, 0.84); f.set(4, 6, skin, 0.84);
      f.set(3, 3, brow, 1.1); f.set(3, 4, brow, 1.1);
      f.set(6, 2, lip, 0.9); f.set(6, 5, lip, 0.9);
      break;
    case 'blush':
      f.set(5, 1, mix(skin, hex('ff7a7a'), 0.45)); f.set(5, 6, mix(skin, hex('ff7a7a'), 0.45));
      break;
    case 'sleepy':
      f.set(4, 1, skin, 0.82); f.set(4, 6, skin, 0.82);
      f.set(4, 2, mix(eyes, skin, 0.35)); f.set(4, 5, mix(eyes, skin, 0.35));
      break;
    case 'beard': {
      const b = mul(hairC, 0.92);
      for (const [rr, cc] of [[5, 0], [5, 7], [6, 0], [6, 1], [6, 2], [6, 5], [6, 6], [6, 7], [7, 0], [7, 1], [7, 2], [7, 3], [7, 4], [7, 5], [7, 6], [7, 7]] as const) f.set(rr, cc, b, 0.94 + ((rr + cc) % 3) * 0.05);
      for (const [key, near] of [['+x', [0, 1]], ['-x', [7, 6]]] as const) for (const rr of [5, 6, 7]) for (const cc of rr === 5 ? near.slice(0, 1) : near) head[key].set(rr, cc, b, 0.9);
      break;
    }
    case 'stubble':
      for (const [rr, cc] of [[6, 0], [6, 1], [6, 2], [6, 5], [6, 6], [6, 7], [7, 0], [7, 1], [7, 2], [7, 3], [7, 4], [7, 5], [7, 6], [7, 7]] as const) f.set(rr, cc, mix(skin, mul(hairC, 0.8), (rr + cc) % 2 ? 0.34 : 0.24), 0.96);
      break;
    case 'mustache':
      for (const cc of [2, 3, 4, 5]) f.set(6, cc, hairC, cc === 2 || cc === 5 ? 0.8 : 0.95);
      f.set(7, 3, lip); f.set(7, 4, lip, 0.95);
      break;
    case 'grin':
      f.set(6, 1, lip, 0.8); f.set(6, 6, lip, 0.8);
      for (const cc of [2, 3, 4, 5]) f.set(6, cc, hex(cc % 2 ? 'f4f0ea' : 'e4ddd4'));
      f.set(7, 3, lip, 0.85); f.set(7, 4, lip, 0.8);
      break;
    case 'scar': {
      const sc = mix(skin, hex('a8484a'), 0.55);
      f.set(2, 6, sc); f.set(3, 6, sc, 1.04); f.set(5, 6, sc); f.set(6, 6, sc, 1.06); f.set(5, 5, mix(skin, sc, 0.4));
      break;
    }
    case 'eyepatch': {
      const p = hex('1c1c22');
      for (const [rr, cc] of [[3, 4], [3, 5], [3, 6], [4, 5], [4, 6], [5, 5], [5, 6]] as const) f.set(rr, cc, p, rr === 4 && cc === 5 ? 1.5 : 1);
      for (const cc of [0, 1, 2, 3, 7]) f.set(3, cc, p, 1.15);
      for (const key of ['+x', '-x', '-z'] as const) for (let cc = 0; cc < 8; cc++) head[key].set(3, cc, p, 1.15);
      break;
    }
    case 'paint':
      for (const cc of [1, 2, 5, 6]) f.set(5, cc, hex('24242c'));
      f.set(5, 0, hex('24242c'), 1.2); f.set(5, 7, hex('24242c'), 1.2);
      break;
    case 'bandage':
      for (const cc of [2, 3, 4, 5]) f.set(5, cc, hex(cc === 3 || cc === 4 ? 'f2e2c4' : 'dcbf96'));
      break;
    default:
      break;
  }
  for (const [key, ear] of [['+x', 4], ['-x', 3]] as const) {
    head[key].set(4, ear, skin, 0.82);
    head[key].set(5, ear, skin, 0.88);
  }
  head['-y'] = cloth(r, 8, 8, S, 0.02, 0).copy(0.85);
  const hat = box(() => clear(8, 8));
  const hs = look.hairStyle;
  if (bald) return { head, hat };
  if (hs === 'mohawk') {
    // A strip of hair from front to back over shaved sides.
    const shaved = mix(skin, hairC, 0.28);
    for (const key of ['+y', '-z', '+z', '+x', '-x'] as const) {
      const rows = key === '+y' ? 8 : key === '-z' ? 7 : 2;
      for (let row = 0; row < rows; row++) for (let c = 0; c < 8; c++) head[key].set(row, c, shaved, 0.97 + r() * 0.06);
    }
    const strip = hairTex(r, 8, 8, look.hair);
    for (let row = 0; row < 8; row++) for (const c of [3, 4]) hat['+y'].take(strip, row, c);
    const back = hairTex(r, 8, 8, look.hair);
    for (let row = 0; row < 6; row++) for (const c of [3, 4]) hat['-z'].take(back, row, c);
    const front = hairTex(r, 8, 8, look.hair);
    for (const c of [3, 4]) hat['+z'].take(front, 0, c);
    return { head, hat };
  }
  const H = HAIR[hs];
  hat['+y'] = hairTex(r, 8, 8, look.hair);
  const ht = hairTex(r, 8, 8, look.hair);
  hat['+z'].takeRows(ht, 0, H.front);
  if (hs === 'fringe') {
    for (const c of [0, 1, 2, 3, 6, 7]) hat['+z'].take(ht, 2, c);
    hat['+z'].take(ht, 3, 0); hat['+z'].take(ht, 3, 7);
  } else if (hs === 'long') {
    for (let row = 2; row < 7; row++) {
      hat['+z'].take(ht, row, 0); hat['+z'].take(ht, row, 7);
    }
    hat['+z'].take(ht, 2, 1); hat['+z'].take(ht, 2, 6);
  } else if (hs === 'short') {
    hat['+z'].take(ht, 2, 0); hat['+z'].take(ht, 2, 7); hat['+z'].take(ht, 2, 6);
  } else if (hs === 'spiky') {
    for (const c of [0, 2, 4, 6]) hat['+z'].take(ht, 2, c);
    for (let c = 0; c < 8; c += 2) hat['+z'].shade(0, c, 1.12);
  } else if (hs === 'curly') {
    for (const c of [0, 1, 6, 7]) hat['+z'].take(ht, 2, c);
    hat['+z'].take(ht, 3, 0); hat['+z'].take(ht, 3, 7);
    for (let row = 0; row < 3; row++) for (let c = (row % 2); c < 8; c += 2) hat['+z'].shade(row, c, 1.1);
  } else if (hs === 'sidepart') {
    for (const c of [0, 1, 2, 3, 4]) hat['+z'].take(ht, 2, c);
    hat['+z'].take(ht, 3, 0);
    hat['+z'].shade(0, 5, 0.78); hat['+z'].shade(1, 5, 0.82);
  } else if (hs === 'bun') {
    hat['+z'].take(ht, 1, 0); hat['+z'].take(ht, 1, 7);
  } else if (hs === 'ponytail') {
    for (const c of [0, 1, 7]) hat['+z'].take(ht, 2, c);
    hat['+z'].take(ht, 3, 0);
  } else if (hs === 'braids') {
    for (const c of [0, 1, 6, 7]) hat['+z'].take(ht, 2, c);
    for (let row = 3; row < 8; row++) for (const c of [0, 7]) {
      hat['+z'].take(ht, row, c);
      hat['+z'].shade(row, c, row % 2 ? 1.14 : 0.86);
    }
  } else if (hs === 'afro') {
    for (const c of [0, 1, 6, 7]) hat['+z'].take(ht, 3, c);
    for (const row of [4, 5]) for (const c of [0, 7]) hat['+z'].take(ht, row, c);
    for (let row = 0; row < 6; row++) for (let c = 0; c < 8; c++) hat['+z'].shade(row, c, (row * 3 + c * 5) % 4 === 0 ? 1.18 : (row + c) % 3 === 0 ? 0.86 : 1);
  } else if (hs === 'undercut') {
    for (const c of [3, 4, 5, 6, 7]) hat['+z'].take(ht, 2, c);
    hat['+z'].take(ht, 3, 7);
  } else if (hs === 'bowl') {
    hat['+z'].take(ht, 3, 0); hat['+z'].take(ht, 3, 7);
    for (let c = 0; c < 8; c++) hat['+z'].shade(2, c, 0.84);
  } else if (hs === 'messy') {
    for (const c of [0, 2, 3, 5, 7]) hat['+z'].take(ht, 2, c);
    for (const c of [2, 7]) hat['+z'].take(ht, 3, c);
    for (const [row, c, k] of [[0, 1, 1.2], [0, 4, 0.8], [0, 6, 1.18], [1, 2, 0.82], [1, 5, 1.16], [1, 7, 0.84]] as const) hat['+z'].shade(row, c, k);
  } else if (hs === 'pigtails') {
    for (const c of [0, 1, 6, 7]) hat['+z'].take(ht, 2, c);
    hat['+z'].take(ht, 3, 0); hat['+z'].take(ht, 3, 7);
    hat['+z'].shade(0, 3, 0.76); hat['+z'].shade(1, 3, 0.8);
  } else if (hs === 'wavy') {
    for (let row = 2; row < 8; row++) for (const c of [0, 7]) hat['+z'].take(ht, row, c);
    for (const [row, c] of [[2, 1], [2, 6], [3, 1], [5, 1], [6, 6], [4, 6]] as const) hat['+z'].take(ht, row, c);
    for (let row = 2; row < 8; row++) for (const c of [0, 1, 6, 7]) hat['+z'].shade(row, c, row % 3 === 0 ? 0.84 : row % 3 === 1 ? 1.1 : 1);
  }
  for (const key of ['+x', '-x'] as const) {
    const s = hairTex(r, 8, 8, look.hair);
    hat[key].takeRows(s, 0, H.side);
    const [c0, c1] = key === '+x' ? [4, 8] : [0, 4];
    hat[key].takeRows(s, H.side, H.lim, c0, c1);
  }
  const hb = hairTex(r, 8, 8, look.hair);
  hat['-z'].takeRows(hb, 0, H.back);
  if (hs === 'bun') {
    // the bun: a rounder, lighter knot high on the back of the head
    for (const [rr, cc, k] of [[1, 3, 1.18], [1, 4, 1.12], [2, 2, 1.05], [2, 3, 1.22], [2, 4, 1.16], [2, 5, 1.0], [3, 3, 1.08], [3, 4, 1.02]] as const) hat['-z'].shade(rr, cc, k);
    for (const c of [2, 3, 4, 5]) hat['-z'].shade(4, c, 0.8);
  }
  if (hs === 'curly') for (let row = 0; row < H.back; row++) for (let c = (row % 2); c < 8; c += 2) hat['-z'].shade(row, c, 1.1);
  for (const key of SIDES) head[key].takeRows(hairTex(r, 8, 8, look.hair), 0, H.base);
  head['+y'] = hairTex(r, 8, 8, look.hair);
  head['-z'] = hairTex(r, 8, 8, look.hair);
  return { head, hat, ...hangingHair(look, r, head, hat) };
}

/** The parts of the newer hair styles that need more than rows on the head: shaved sides, tails, braids and waves. */
function hangingHair(look: Look, r: R, head: Box, hat: Box): { over?: Box } {
  const hs = look.hairStyle, skin = hex(look.skin), hairC = hex(look.hair), tie = hex(look.detail);
  if (hs === 'afro') {
    for (const key of ['+x', '-x', '-z', '+y'] as const) for (let row = 0; row < 8; row++) for (let c = 0; c < 8; c++) {
      if (hat[key].alpha(row, c)) hat[key].shade(row, c, (row * 3 + c * 5) % 4 === 0 ? 1.18 : (row + c) % 3 === 0 ? 0.86 : 1);
    }
    return {};
  }
  if (hs === 'messy') {
    for (const key of ['+x', '-x', '-z', '+y'] as const) for (let row = 0; row < 7; row++) for (let c = 0; c < 8; c++) {
      if (hat[key].alpha(row, c)) hat[key].shade(row, c, (row * 5 + c * 3) % 7 === 0 ? 1.2 : (row * 2 + c * 5) % 7 === 0 ? 0.8 : 1);
    }
    return {};
  }
  if (hs === 'undercut') {
    // Shaved sides and back under a long top.
    const shaved = mix(skin, hairC, 0.32);
    for (const [key, from, to] of [['+x', 1, 5], ['-x', 1, 5], ['-z', 2, 7]] as const) {
      for (let row = from; row < 8; row++) for (let c = 0; c < 8; c++) head[key].set(row, c, row < to ? shaved : skin, 0.94 + r() * 0.06);
    }
    head['+x'].set(4, 4, skin, 0.82); head['-x'].set(4, 3, skin, 0.82);
    return {};
  }
  if (hs !== 'ponytail' && hs !== 'braids' && hs !== 'pigtails' && hs !== 'wavy') return {};
  const over: Box = {
    '+z': clear(12, 8), '-z': clear(12, 8), '+x': clear(12, 4), '-x': clear(12, 4), '+y': clear(4, 8), '-y': clear(4, 8),
  };
  const fall = hairTex(r, 12, 8, look.hair);
  if (hs === 'ponytail') {
    // Tied high at the back; the tail falls to the middle of the back.
    const t = hairTex(r, 8, 8, look.hair);
    for (const c of [3, 4]) {
      hat['-z'].set(4, c, tie);
      for (let row = 5; row < 8; row++) hat['-z'].take(t, row, c);
      for (let row = 0; row < 5; row++) over['-z'].take(fall, row, c);
    }
    hat['-z'].take(t, 6, 2); hat['-z'].take(t, 6, 5); hat['-z'].take(t, 7, 2); hat['-z'].take(t, 7, 5);
    for (const row of [0, 1, 2]) for (const c of [2, 5]) over['-z'].take(fall, row, c);
  } else if (hs === 'braids') {
    // Two braids over the front of the shoulders, each with a tie at its end.
    for (const c of [1, 6]) {
      for (let row = 0; row < 5; row++) {
        over['+z'].take(fall, row, c);
        over['+z'].shade(row, c, row % 2 ? 0.84 : 1.14);
      }
      over['+z'].set(5, c, tie);
    }
  } else if (hs === 'pigtails') {
    for (const [key, c0] of [['+x', 4], ['-x', 2]] as const) {
      const t = hairTex(r, 8, 8, look.hair);
      for (const c of [c0, c0 + 1]) {
        hat[key].set(3, c, tie);
        for (let row = 4; row < 8; row++) {
          hat[key].take(t, row, c);
          hat[key].shade(row, c, row === 7 ? 0.84 : 1.06);
        }
      }
    }
  } else {
    for (let row = 0; row < 4; row++) for (let c = row === 3 ? 2 : 0; c < (row === 3 ? 6 : 8); c++) {
      over['-z'].take(fall, row, c);
      over['-z'].shade(row, c, (row + (c >> 1)) % 3 === 0 ? 0.84 : 1.04);
    }
    for (let row = 0; row < 8; row++) for (let c = 0; c < 8; c++) if (hat['-z'].alpha(row, c)) hat['-z'].shade(row, c, (row + (c >> 1)) % 3 === 0 ? 0.86 : 1.04);
  }
  return { over };
}

/** A checked shirt: bands of the second color both ways, full where they cross. */
function plaid(f: Face, a: C3, b: C3, r: R, rows: number): void {
  for (let row = 0; row < rows; row++) for (let c = 0; c < f.w; c++) {
    const v = c % 3 === 1, h = row % 4 === 2;
    f.set(row, c, v && h ? b : v || h ? mix(a, b, 0.5) : a, 0.95 + r() * 0.06);
  }
}

function bodyParts(look: Look, r: R): { body: Box; arm: Box; leg: Box } {
  const skin = hex(look.skin);
  const top = look.topColor, T = hex(top), D = hex(look.detail);
  const style = look.top;
  const body: Box = {
    '+z': cloth(r, 12, 8, top, 0.05, 0.1, 0.08), '-z': cloth(r, 12, 8, top, 0.05, 0.1, 0.08),
    '+x': cloth(r, 12, 4, top), '-x': cloth(r, 12, 4, top),
    '+y': cloth(r, 4, 8, top, 0.05, 0), '-y': cloth(r, 4, 8, look.bottomColor, 0.05, 0),
  };
  const fr = body['+z'];
  let belt = true;
  if (style === 'tee') {
    fr.set(0, 3, skin, 0.95); fr.set(0, 4, skin, 0.9);
    for (const c of [2, 5]) fr.set(0, c, mul(T, 0.8));
    fr.set(5, 2, mul(T, 0.9)); fr.set(6, 5, mul(T, 0.9));
  } else if (style === 'hoodie') {
    belt = false;
    for (let c = 1; c < 7; c++) fr.set(0, c, mul(T, 0.78));
    fr.set(1, 3, D); fr.set(2, 3, D); fr.set(3, 3, D, 0.9);
    fr.set(1, 4, D); fr.set(2, 4, D, 0.9);
    for (let c = 2; c < 6; c++) {
      fr.set(7, c, mul(T, 0.85)); fr.set(9, c, mul(T, 0.82));
    }
    fr.set(8, 2, mul(T, 0.85)); fr.set(8, 5, mul(T, 0.85));
    for (let c = 0; c < 8; c++) fr.set(11, c, mul(T, 0.8));
    for (const key of ['-z', '+x', '-x'] as const) body[key].shadeRow(11, 0.8);
  } else if (style === 'jacket') {
    for (let row = 0; row < 11; row++) {
      fr.set(row, 3, D, 1 - row * 0.01); fr.set(row, 4, D, 0.94 - row * 0.01);
    }
    for (let row = 0; row < 4; row++) {
      fr.set(row, 2, mul(T, 1.15)); fr.set(row, 5, mul(T, 1.1));
    }
    fr.set(6, 1, mul(T, 0.8)); fr.set(6, 6, mul(T, 0.8));
  } else if (style === 'armor') {
    for (let row = 0; row < 11; row++) {
      for (let c = 0; c < 8; c++) {
        let k = row === 0 || row === 5 ? 1.12 : row === 4 || row === 10 ? 0.82 : 1;
        k *= c === 0 || c === 7 ? 0.9 : 1;
        fr.set(row, c, D, k * (0.97 + 0.06 * r()));
      }
    }
    for (const row of [1, 2, 3, 6, 7, 8, 9]) {
      fr.set(row, 3, D, 0.86); fr.set(row, 4, D, 1.1);
    }
    for (const key of ['-z', '+x', '-x'] as const) for (let row = 0; row < 11; row++) {
      const k = 0.9 + 0.08 * r();
      for (let c = 0; c < body[key].w; c++) body[key].set(row, c, D, k);
    }
  } else if (style === 'sweater') {
    belt = false;
    for (const key of ['+z', '-z', '+x', '-x'] as const) {
      const f = body[key];
      for (let c = 0; c < f.w; c++) {
        f.set(4, c, D, 0.98 + r() * 0.04);
        f.set(5, c, D, 0.9 + r() * 0.04);
        if (c % 2 === 0) f.set(3, c, D, 0.92);
      }
      f.shadeRow(11, 0.78);
      f.shadeRow(10, 0.9);
    }
    for (let c = 2; c < 6; c++) fr.set(0, c, mul(T, 0.76));
  } else if (style === 'vest') {
    // a shirt (the detail color) under an open vest
    for (const key of ['+z', '-z'] as const) {
      const f = body[key];
      if (key === '+z') {
        for (let row = 0; row < 11; row++) for (let c = 2; c < 6; c++) f.set(row, c, D, (c === 2 || c === 5 ? 0.92 : 1) * (1 - row * 0.008));
        for (const row of [2, 5, 8]) f.set(row, 3, D, 0.78);
      }
    }
    for (let row = 0; row < 3; row++) {
      fr.set(row, 1, mul(T, 1.12)); fr.set(row, 6, mul(T, 1.08));
    }
    fr.set(7, 1, mul(T, 0.82)); fr.set(7, 6, mul(T, 0.82));
  } else if (style === 'robe') {
    for (let row = 0; row < 12; row++) {
      fr.set(row, 3, D, 1 - row * 0.012); fr.set(row, 4, D, 0.92 - row * 0.012);
    }
    for (const key of ['+z', '-z', '+x', '-x'] as const) body[key].fillRow(7, mul(D, 0.85));
    fr.set(7, 3, D, 1.1); fr.set(7, 4, D, 1.05);
    belt = false;
  } else if (style === 'tank') {
    for (const c of [2, 3, 4, 5]) fr.set(0, c, skin, 0.95);
    fr.set(1, 3, skin, 0.92); fr.set(1, 4, skin, 0.9);
    for (const c of [1, 6]) fr.set(0, c, mul(T, 0.85));
    for (const key of ['+x', '-x'] as const) for (const c of [0, 1, 2, 3]) body[key].set(0, c, skin, 0.9);
    // a stripe in the detail color
    for (const key of ['+z', '-z', '+x', '-x'] as const) body[key].fillRow(6, D);
  } else if (style === 'striped') {
    for (const key of ['+z', '-z', '+x', '-x'] as const) for (const row of [1, 2, 5, 6, 9, 10]) for (let c = 0; c < body[key].w; c++) body[key].set(row, c, D, 0.95 + r() * 0.05);
    fr.set(0, 3, skin, 0.95); fr.set(0, 4, skin, 0.9);
  } else if (style === 'overalls') {
    // a shirt in the detail color under a bib with two straps
    belt = false;
    for (const key of ['+z', '-z', '+x', '-x'] as const) {
      const f = body[key], wide = f.w === 8;
      for (let row = 0; row < (wide ? 4 : 6); row++) for (let c = 0; c < f.w; c++) if (!wide || (c !== 1 && c !== 6)) f.set(row, c, D, 0.94 + r() * 0.06);
      if (wide) {
        for (let row = 4; row < 6; row++) for (const c of [0, 7]) f.set(row, c, D, 0.92);
        for (let row = 0; row < 4; row++) for (const c of [1, 6]) f.set(row, c, mul(T, 0.92));
      }
    }
    fr.set(4, 1, hex('e3c45a')); fr.set(4, 6, hex('c9a83f'));
    for (const c of [2, 3, 4, 5]) fr.set(6, c, mul(T, 0.8));
    fr.set(7, 2, mul(T, 0.84)); fr.set(7, 5, mul(T, 0.84));
  } else if (style === 'suit') {
    // a white shirt and a tie in the detail color between the lapels
    const shirt = hex('f4f4f0');
    for (const c of [2, 3, 4, 5]) fr.set(0, c, shirt, 0.98);
    for (const c of [2, 5]) { fr.set(1, c, shirt, 0.95); fr.set(2, c, shirt, 0.9); }
    for (let row = 0; row < 6; row++) { fr.set(row, 3, D, 1.04 - row * 0.03); fr.set(row, 4, D, 0.94 - row * 0.03); }
    for (let row = 0; row < 4; row++) { fr.set(row, 1, mul(T, 1.2)); fr.set(row, 6, mul(T, 1.14)); }
    fr.set(3, 2, mul(T, 1.16)); fr.set(3, 5, mul(T, 1.1));
    for (let row = 6; row < 11; row++) fr.set(row, 4, mul(T, 0.76));
    fr.set(7, 3, hex('e8e4da')); fr.set(9, 3, hex('e8e4da'));
    fr.set(4, 6, D);
  } else if (style === 'raglan') {
    for (const c of [2, 3, 4, 5]) fr.set(0, c, D, 0.96);
    for (const key of ['+z', '-z'] as const) for (const [row, c] of [[0, 0], [0, 7], [1, 0], [1, 7], [2, 0], [2, 7], [0, 1], [0, 6]] as const) body[key].set(row, c, D, 0.94);
  } else if (style === 'jersey') {
    // side panels, a collar and a number block in the detail color
    for (const key of ['+x', '-x'] as const) for (let row = 0; row < 11; row++) for (const c of [1, 2]) body[key].set(row, c, D, 0.95);
    fr.set(0, 3, D); fr.set(0, 4, D, 0.94); fr.set(0, 2, mul(T, 0.82)); fr.set(0, 5, mul(T, 0.82));
    for (const [row, cs] of [[3, [3, 4]], [4, [2, 3, 4]], [5, [3, 4]], [6, [3, 4]], [7, [3, 4]], [8, [2, 3, 4, 5]]] as const) for (const c of cs) {
      fr.set(row, c, D, 0.98);
      body['-z'].set(row, c, D, 0.96);
    }
  } else if (style === 'poncho') {
    belt = false;
    const under = mul(hex(look.bottomColor), 1.12);
    for (const key of ['+z', '-z', '+x', '-x'] as const) {
      const f = body[key];
      for (let c = 0; c < f.w; c++) {
        f.set(5, c, D, 0.98);
        f.set(c % 2 ? 6 : 4, c, D, 0.9);
        f.set(8, c, mul(T, 0.8));
        for (let row = 9; row < 12; row++) f.set(row, c, under, 0.96 - (row - 9) * 0.05);
      }
    }
    for (const c of [2, 3, 4, 5]) fr.set(0, c, mul(T, 0.76));
    fr.set(1, 3, mul(T, 0.8)); fr.set(1, 4, mul(T, 0.8));
  } else if (style === 'flannel') {
    for (const key of ['+z', '-z', '+x', '-x'] as const) plaid(body[key], T, D, r, 11);
    for (let row = 0; row < 11; row++) fr.set(row, 4, mul(T, 0.7));
    for (const row of [2, 5, 8]) fr.set(row, 3, hex('e8e4da'));
    fr.set(0, 2, mul(T, 1.15)); fr.set(0, 5, mul(T, 1.1)); fr.set(0, 3, skin, 0.92); fr.set(0, 4, skin, 0.88);
  } else if (style === 'puffer') {
    belt = false;
    for (const key of ['+z', '-z', '+x', '-x'] as const) for (let row = 0; row < 12; row++) body[key].shadeRow(row, [1.12, 1, 0.8][row % 3]!);
    for (let row = 0; row < 12; row++) { fr.set(row, 3, D, 0.96 - row * 0.008); }
    for (const c of [1, 2, 4, 5, 6]) fr.set(0, c, mul(T, 1.18));
    fr.set(8, 1, mul(T, 0.7)); fr.set(8, 6, mul(T, 0.7));
  }
  if (belt) {
    const b = hex('3b2a1c');
    for (const key of ['+z', '-z', '+x', '-x'] as const) body[key].fillRow(11, b);
    fr.set(11, 3, hex('d9b44a')); fr.set(11, 4, hex('a8862c'));
  }

  // arms and legs: faces 12 rows x 4 columns, top and bottom 4x4
  const limb = (topC: string | C3, topRows: number, lowC: string | C3, cuff = true): Box => {
    const fs = box((key) => {
      if (key === '+y') return cloth(r, 4, 4, topC, 0.05, 0);
      if (key === '-y') return cloth(r, 4, 4, lowC, 0.05, 0).copy(0.85);
      const a = cloth(r, 12, 4, lowC, 0.04, 0.06);
      a.takeRows(cloth(r, 12, 4, topC), 0, topRows);
      if (cuff && topRows < 12 && topRows > 0) a.shadeRow(topRows - 1, 0.82);
      return a;
    });
    return fs;
  };
  const longSleeve = style === 'hoodie' || style === 'jacket' || style === 'armor' || style === 'sweater' || style === 'robe'
    || style === 'suit' || style === 'raglan' || style === 'flannel' || style === 'puffer';
  const sleeveRows = style === 'tank' ? 0 : longSleeve ? 10 : style === 'poncho' ? 7 : 4;
  const sleeveColor = style === 'armor' || style === 'vest' || style === 'overalls' || style === 'raglan' ? look.detail : top;
  const arm = limb(style === 'tank' ? look.skin : sleeveColor, sleeveRows, look.skin);
  for (const key of SIDES) {
    const a = arm[key];
    a.shadeRow(11, 0.9);
    if (style === 'armor') {
      const under = mix(hex(look.bottomColor), [0, 0, 0], 0.15);
      for (let row = 4; row < 10; row++) a.fillRow(row, mul(under, 0.95 + 0.05 * r()));
      for (let row = 0; row < 4; row++) a.fillRow(row, mul(D, 1.05));
      a.fillRow(3, mul(D, 0.8));
    } else if (style === 'robe') {
      a.fillRow(8, D); a.fillRow(9, mul(D, 0.86));
    } else if (style === 'sweater') {
      a.fillRow(9, mul(T, 0.8));
    } else if (style === 'striped') {
      for (const row of [1, 2]) a.fillRow(row, D);
    } else if (style === 'suit') {
      a.fillRow(9, hex('f0f0ec'));
    } else if (style === 'jersey') {
      a.fillRow(3, D); a.fillRow(2, mul(T, 0.86));
    } else if (style === 'poncho') {
      for (let c = 0; c < 4; c++) { a.set(4, c, D, 0.96); a.set(c % 2 ? 5 : 3, c, D, 0.88); }
    } else if (style === 'flannel') {
      plaid(a, T, D, r, 10);
      a.fillRow(9, mul(T, 0.78));
    } else if (style === 'puffer') {
      for (let row = 0; row < 10; row++) a.shadeRow(row, [1.12, 1, 0.8][row % 3]!);
    }
  }

  const P = look.bottomColor, Sh = look.shoeColor, sole = hex(look.sole);
  let pantsRows = 9;
  if (look.shoes === 'boots' || look.shoes === 'wraps') pantsRows = 7;
  else if (look.shoes === 'hightops') pantsRows = 8;
  else if (look.shoes === 'rain') pantsRows = 6;
  const leg = limb(P, 9, Sh, false);
  for (const key of SIDES) {
    const lt = leg[key];
    // pants
    if (look.bottom === 'shorts' || look.bottom === 'skirt') {
      const end = look.bottom === 'shorts' ? 5 : 6;
      for (let row = end; row < 9; row++) for (let c = 0; c < 4; c++) lt.set(row, c, skin, 0.97 - (row - end) * 0.02);
      lt.shadeRow(end - 1, 0.82);
    } else {
      lt.shadeRow(5, 1.06);
      if (look.bottom === 'jeans') {
        for (let row = 0; row < 9; row++) lt.shade(row, 1, 1.12);
        lt.fillRow(8, mul(hex(P), 1.22));
      } else if (look.bottom === 'cargo' && (key === '+x' || key === '-x')) {
        for (let row = 4; row < 7; row++) for (let c = 1; c < 3; c++) lt.set(row, c, hex(P), 0.82);
        lt.set(4, 1, hex(P), 1.1); lt.set(4, 2, hex(P), 1.1);
      } else if (look.bottom === 'track' && (key === '+x' || key === '-x')) {
        for (let row = 0; row < 9; row++) { lt.set(row, 1, hex('f0f0f0'), 0.98); lt.set(row, 2, hex('f0f0f0'), 0.9); }
      } else if (look.bottom === 'patched') {
        for (let row = 0; row < 9; row++) lt.shade(row, 1, 1.1);
        if (key === '+z') {
          for (const [row, c] of [[4, 1], [4, 2], [5, 1], [5, 2]] as const) lt.set(row, c, mix(hex(P), hex('e8dcc0'), 0.5), (row + c) % 2 ? 1 : 0.88);
          lt.set(2, 2, hex(P), 0.7);
        } else if (key === '-z') lt.set(3, 1, mix(hex(P), hex('c23b3b'), 0.6));
      } else if (look.bottom === 'leggings') {
        for (let row = 0; row < 9; row++) lt.shade(row, 0, 0.84);
        lt.shadeRow(4, 1.12); lt.shadeRow(5, 1.05);
      } else if (look.bottom === 'camo') {
        for (let row = 0; row < 9; row++) for (let c = 0; c < 4; c++) {
          const n = (row * 5 + c * 3 + (row >> 1) * 2 + (key === '+z' ? 0 : key === '-z' ? 3 : 5)) % 7;
          lt.shade(row, c, n < 2 ? 0.66 : n < 4 ? 1.24 : 1);
        }
      }
    }
    for (let row = 0; row < 9; row++) lt.shade(row, 3, 0.9);
    // shoes
    const S2 = hex(Sh);
    if (look.shoes === 'sandals') {
      for (let row = 9; row < 11; row++) for (let c = 0; c < 4; c++) lt.set(row, c, skin, 0.92);
      lt.fillRow(10, mul(S2, 1.0));
      if (key === '+z') lt.set(9, 1, S2), lt.set(9, 2, S2);
    } else {
      for (let row = pantsRows; row < 11; row++) for (let c = 0; c < 4; c++) lt.set(row, c, S2, 0.96 + r() * 0.06);
      lt.shadeRow(pantsRows, look.shoes === 'plain' ? 1.08 : 1.25);
      if (look.shoes === 'hightops') lt.fillRow(pantsRows, sole);
    }
    lt.fillRow(11, sole);
  }
  if (look.shoes === 'sneakers') {
    leg['+z'].set(9, 1, hex('d8d8d8')); leg['+z'].set(9, 2, hex('bdbdbd'));
  } else if (look.shoes === 'boots') {
    leg['+z'].set(9, 1, hex('c9a24a')); leg['+z'].set(9, 2, hex('a8862c'));
  } else if (look.shoes === 'hightops') {
    for (const row of [9, 10]) {
      leg['+z'].set(row, 1, hex('e8e8e8')); leg['+z'].set(row, 2, hex('d0d0d0'));
    }
  }
  if (look.shoes === 'runners') {
    // a bright stripe along each side and a thicker sole
    for (const key of ['+x', '-x'] as const) { leg[key].set(9, 1, sole); leg[key].set(10, 2, sole); leg[key].set(9, 2, sole, 0.94); }
    leg['+z'].set(9, 1, hex('f4f4f4')); leg['+z'].set(9, 2, hex('d6d6d6')); leg['+z'].fillRow(11, mul(sole, 1.06));
  } else if (look.shoes === 'rain') {
    for (const key of SIDES) { leg[key].fillRow(6, mul(hex(Sh), 1.3)); leg[key].set(8, 1, mix(hex(Sh), hex('ffffff'), 0.45)); leg[key].set(9, 1, mix(hex(Sh), hex('ffffff'), 0.3)); }
  } else if (look.shoes === 'wraps') {
    for (const key of SIDES) for (let row = 7; row < 11; row++) leg[key].shadeRow(row, row % 2 ? 1.12 : 0.8);
  } else if (look.shoes === 'slippers') {
    for (const key of SIDES) for (let c = 0; c < 4; c++) leg[key].set(9, c, skin, 0.93);
    leg['+z'].set(10, 1, mix(hex(Sh), hex('ffffff'), 0.4)); leg['+z'].set(10, 2, mix(hex(Sh), hex('ffffff'), 0.3));
  }
  leg['-y'] = cloth(r, 4, 4, look.sole, 0.05, 0);
  if (look.bottom === 'skirt') {
    // the skirt's hem flares a shade lighter on the body's bottom face
    body['-y'] = cloth(r, 4, 8, P, 0.05, 0).copy(0.9);
  }
  return { body, arm, leg };
}

// ---------------------------------------------------------------- the 64x64 layout

/** Nearest-sample a face to w columns (a 4-wide arm face drawn into a 3-wide slim arm). */
function resample(f: Face, w: number): Face {
  if (f.w === w) return f;
  const out = new Face(f.h, w);
  for (let c = 0; c < w; c++) {
    const src = Math.min(f.w - 1, Math.floor(((c + 0.5) / w) * f.w));
    for (let row = 0; row < f.h; row++) {
      const s = (row * f.w + src) * 4, d = (row * w + c) * 4;
      for (let j = 0; j < 4; j++) out.px[d + j] = f.px[s + j]!;
    }
  }
  return out;
}

function place(img: Uint8ClampedArray, f: Face, px: number, py: number, fw: number, fh: number): void {
  const g = resample(f, fw);
  for (let row = 0; row < fh; row++) {
    for (let c = 0; c < fw; c++) {
      const s = (row * g.w + c) * 4, d = ((py + row) * 64 + px + c) * 4;
      if (g.px[s + 3]! === 0) continue;
      img[d] = g.px[s]!;
      img[d + 1] = g.px[s + 1]!;
      img[d + 2] = g.px[s + 2]!;
      img[d + 3] = g.px[s + 3]!;
    }
  }
}

/** One box unfolded at (x, y) in Minecraft's order: top, bottom; right side, front, left side, back. */
function putBox(img: Uint8ClampedArray, fs: Box, x: number, y: number, w: number, h: number, d: number): void {
  place(img, fs['+y'], x + d, y, w, d);
  place(img, fs['-y'], x + d + w, y, w, d);
  place(img, fs['-x'], x, y + d, d, h);
  place(img, fs['+z'], x + d, y + d, w, h);
  place(img, fs['+x'], x + d + w, y + d, d, h);
  place(img, fs['-z'], x + d + w + d, y + d, w, h);
}

function mirror(fs: Box, k = 0.96): Box {
  return box((key) => fs[key].copy(k));
}

/** Where each base-layer box sits in the 64x64 layout: u, v, w, h, d. Used by the drawing, the editor and the checks. */
export function baseBoxes(slim: boolean): [number, number, number, number, number][] {
  const aw = slim ? 3 : 4;
  return [
    [0, 0, 8, 8, 8], // head
    [16, 16, 8, 12, 4], // body
    [40, 16, aw, 12, 4], // right arm
    [32, 48, aw, 12, 4], // left arm
    [0, 16, 4, 12, 4], // right leg
    [16, 48, 4, 12, 4], // left leg
  ];
}

/** Every pixel a box's faces cover in the layout (the corners of each unfolded box are unused). */
export function boxPixels(u: number, v: number, w: number, h: number, d: number): [number, number][] {
  const out: [number, number][] = [];
  const rect = (x: number, y: number, rw: number, rh: number) => {
    for (let yy = y; yy < y + rh; yy++) for (let xx = x; xx < x + rw; xx++) out.push([xx, yy]);
  };
  rect(u + d, v, w * 2, d);
  rect(u, v + d, (d + w) * 2, h);
  return out;
}

/** The look as 64x64 RGBA pixels. The same look always gives the same pixels. */
export function drawSkin(look: Look, seed = 1): Uint8ClampedArray {
  const r = rng(seed * 7919 + 17);
  const { head, hat, over } = headParts(look, r);
  const { body, arm, leg } = bodyParts(look, r);
  const img = new Uint8ClampedArray(64 * 64 * 4);
  const slim = look.arms !== 'classic';
  const aw = slim ? 3 : 4;
  putBox(img, head, 0, 0, 8, 8, 8);
  putBox(img, hat, 32, 0, 8, 8, 8);
  putBox(img, body, 16, 16, 8, 12, 4);
  if (over) putBox(img, over, 16, 32, 8, 12, 4);
  putBox(img, leg, 0, 16, 4, 12, 4);
  putBox(img, mirror(leg, 0.93), 16, 48, 4, 12, 4);
  putBox(img, arm, 40, 16, aw, 12, 4);
  putBox(img, mirror(arm), 32, 48, aw, 12, 4);
  return img;
}

/**
 * Make a skin safe to show (uploads and the pixel editor): every base-layer pixel fully opaque (a see-through pixel
 * gets the average color of its box, so nobody can be invisible), the unused corners cleared. Returns how many
 * pixels were filled.
 */
export function makeSkinSafe(img: Uint8ClampedArray, slim: boolean): number {
  let fixed = 0;
  const used = new Uint8Array(64 * 64);
  for (const [u, v, w, h, d] of baseBoxes(slim)) {
    const px = boxPixels(u, v, w, h, d);
    let sr = 0, sg = 0, sb = 0, n = 0;
    for (const [x, y] of px) {
      const i = (y * 64 + x) * 4;
      if (img[i + 3]! >= 128) {
        sr += img[i]!; sg += img[i + 1]!; sb += img[i + 2]!; n++;
      }
    }
    const avg: C3 = n ? [sr / n, sg / n, sb / n] : [128, 128, 128];
    for (const [x, y] of px) {
      const i = (y * 64 + x) * 4;
      used[y * 64 + x] = 1;
      if (img[i + 3]! < 255) {
        if (img[i + 3]! < 128) {
          img[i] = avg[0]; img[i + 1] = avg[1]; img[i + 2] = avg[2];
        }
        img[i + 3] = 255;
        fixed++;
      }
    }
  }
  // Overlay boxes (hair and clothing layers) may be see-through; everything else in the layout is unused.
  for (const [u, v, w, h, d] of overlayBoxes(slim)) for (const [x, y] of boxPixels(u, v, w, h, d)) used[y * 64 + x] = 1;
  for (let i = 0; i < 64 * 64; i++) if (!used[i]) img[i * 4 + 3] = 0;
  return fixed;
}

/** The second layer (hair or hat, jacket, sleeves, trouser legs), drawn a little outside the base. */
export function overlayBoxes(slim: boolean): [number, number, number, number, number][] {
  const aw = slim ? 3 : 4;
  return [
    [32, 0, 8, 8, 8], // hat layer
    [16, 32, 8, 12, 4], // jacket
    [40, 32, aw, 12, 4], // right sleeve
    [48, 48, aw, 12, 4], // left sleeve
    [0, 32, 4, 12, 4], // right trouser
    [0, 48, 4, 12, 4], // left trouser
  ];
}

/** True when every base-layer pixel is fully opaque. */
export function baseIsOpaque(img: Uint8ClampedArray, slim: boolean): boolean {
  for (const [u, v, w, h, d] of baseBoxes(slim)) for (const [x, y] of boxPixels(u, v, w, h, d)) if (img[(y * 64 + x) * 4 + 3]! !== 255) return false;
  return true;
}
