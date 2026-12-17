/**
 * Skins in the browser: a look code becomes a 64x64 canvas (drawn from parts, or an uploaded or edited skin), a
 * three.js texture for the 3D models, and a small 3D-looking head for avatars. Others' custom skins can be turned off
 * (section 22); then their parts look is shown instead.
 */
import * as THREE from 'three';
import { appearanceOf, type Appearance } from '../../../shared/src/cosmetics/look.ts';
import { drawSkin, makeSkinSafe } from '../../../shared/src/cosmetics/skin.ts';
import { ACC_BOXES, CAPE_ART, HAT_BOXES, capeFace } from '../../../shared/src/cosmetics/wearables.ts';
import { API_BASE, OFFLINE_ONLY } from '../core/api.ts';

/** The id that means "the skin edited in this browser and not uploaded yet". */
export const LOCAL_UPLOAD = '0000000000000000';
const LOCAL_KEY = 'pvp2.localSkin';

/** Rules for showing other players' custom skins; set by settings.ts at start-up. */
export const skinRules = { showCustom: true, hidden: new Set<string>(), ownCode: '' };

interface Entry { canvas: HTMLCanvasElement; tex: THREE.CanvasTexture; ready: Promise<void>; used: number }
const cache = new Map<string, Entry>();
let tick = 0;

function seedOf(code: string): number {
  let h = 2166136261;
  for (let i = 0; i < code.length; i++) h = Math.imul(h ^ code.charCodeAt(i), 16777619);
  return (h >>> 0) % 100000;
}

function paint(canvas: HTMLCanvasElement, px: Uint8ClampedArray): void {
  const g = canvas.getContext('2d')!;
  const im = g.createImageData(64, 64);
  im.data.set(px);
  g.putImageData(im, 0, 0);
}

/** Glasses are drawn on the hair layer around the eyes (frames only, never over the eyes). */
function drawAccessoryPixels(px: Uint8ClampedArray, a: Appearance): void {
  if (a.acc !== 'glasses') return;
  const set = (x: number, y: number, c: [number, number, number]) => {
    const i = (y * 64 + x) * 4;
    px[i] = c[0]; px[i + 1] = c[1]; px[i + 2] = c[2]; px[i + 3] = 255;
  };
  const frame: [number, number, number] = [30, 30, 36];
  // hair layer front face starts at (40, 8); row 4 of the face is y 12
  for (const c of [0, 3, 4, 7]) set(40 + c, 12, frame);
  for (const c of [1, 2, 5, 6]) {
    set(40 + c, 11, frame);
    set(40 + c, 13, frame);
  }
  set(32 + 4 + 3, 12, frame); // temples on the side faces
  set(48 + 4, 12, frame);
}

/** The pixels for a look: parts drawn in code, or an uploaded skin when allowed. */
async function pixelsFor(a: Appearance, code: string, own: boolean): Promise<Uint8ClampedArray> {
  const px = drawSkin(a.look, seedOf(code.replace(/\.[^.]*$/, '')));
  const id = a.upload;
  const allowed = id && (own || (skinRules.showCustom && !skinRules.hidden.has(id)));
  if (allowed) {
    try {
      const custom = await loadCustom(id, a.look.arms !== 'classic');
      if (custom) {
        drawAccessoryPixels(custom, a);
        return custom;
      }
    } catch {
      /* fall back to the parts look */
    }
  }
  drawAccessoryPixels(px, a);
  return px;
}

async function loadCustom(id: string, slim: boolean): Promise<Uint8ClampedArray | null> {
  let url: string;
  if (id === LOCAL_UPLOAD) {
    const data = localSkin();
    if (!data) return null;
    url = data;
  } else if (OFFLINE_ONLY) return null;
  else url = `${API_BASE}/api/skins/${id}.png`;
  const im = new Image();
  im.crossOrigin = 'anonymous';
  im.src = url;
  await im.decode();
  if (im.naturalWidth !== 64 || im.naturalHeight !== 64) return null;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(im, 0, 0);
  const px = g.getImageData(0, 0, 64, 64).data;
  makeSkinSafe(px, slim);
  return px;
}

/** The look code's canvas and texture, drawn once and shared by every model and avatar. */
export function skinEntry(code: string, own = false): Entry {
  own ||= code === skinRules.ownCode;
  const key = `${own ? 'me' : 'o'}|${code}`;
  let e = cache.get(key);
  if (!e) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 64;
    const tex = new THREE.CanvasTexture(canvas);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.colorSpace = THREE.SRGBColorSpace;
    const a = appearanceOf(code);
    // Draw the parts look at once so nothing is ever blank, then swap in a custom skin when it arrives.
    const first = drawSkin(a.look, seedOf(code.replace(/\.[^.]*$/, '')));
    drawAccessoryPixels(first, a);
    paint(canvas, first);
    const ready = a.upload ? pixelsFor(a, code, own).then((px) => {
      paint(canvas, px);
      tex.needsUpdate = true;
    }) : Promise.resolve();
    e = { canvas, tex, ready, used: 0 };
    cache.set(key, e);
    if (cache.size > 48) {
      const old = [...cache.entries()].sort((x, y) => x[1].used - y[1].used).slice(0, 8);
      for (const [k, v] of old) {
        v.tex.dispose();
        cache.delete(k);
      }
    }
  }
  e.used = ++tick;
  return e;
}

/** Forget cached skins (after the custom skin rules change, or a new upload). */
export function dropSkinCache(): void {
  for (const e of cache.values()) e.tex.dispose();
  cache.clear();
  headCache.clear();
}

// ---------------------------------------------------------------- the edited skin kept in this browser

export function localSkin(): string {
  try {
    return localStorage.getItem(LOCAL_KEY) ?? '';
  } catch {
    return '';
  }
}

export function setLocalSkin(dataUrl: string): void {
  try {
    if (dataUrl) localStorage.setItem(LOCAL_KEY, dataUrl);
    else localStorage.removeItem(LOCAL_KEY);
  } catch {
    /* storage blocked: the skin lasts this visit */
  }
  dropSkinCache();
}

// ---------------------------------------------------------------- 3D-looking heads for avatars

const headCache = new Map<string, Promise<string>>();

/**
 * A head seen from the front-left and a little above, like a block in the inventory: the front face, the left side
 * darker, the top lighter, and the hair layer drawn a little bigger on top. Returned as a data URL.
 */
export function headUrl(code: string, own = false): Promise<string> {
  own ||= code === skinRules.ownCode;
  const key = `${own ? 'me' : 'o'}|${code}`;
  let p = headCache.get(key);
  if (!p) {
    const e = skinEntry(code, own);
    p = e.ready.then(() => drawHead(e.canvas));
    headCache.set(key, p);
  }
  return p;
}

/** Synchronous first draw (parts look) for places that cannot wait. */
export function headUrlNow(code: string, own = false): string {
  return drawHead(skinEntry(code, own).canvas);
}

/** Draw one 8x8 face of the skin through an affine transform, shaded darker (< 1) or lighter (> 1). */
function faceTo(g: CanvasRenderingContext2D, skin: HTMLCanvasElement, sx: number, sy: number, m: [number, number, number, number, number, number], shade: number): void {
  const t = document.createElement('canvas');
  t.width = t.height = 8;
  const tg = t.getContext('2d')!;
  tg.drawImage(skin, sx, sy, 8, 8, 0, 0, 8, 8);
  if (shade !== 1) {
    tg.globalCompositeOperation = 'source-atop';
    tg.fillStyle = shade < 1 ? `rgba(0,0,0,${(1 - shade).toFixed(3)})` : `rgba(255,255,255,${(shade - 1).toFixed(3)})`;
    tg.fillRect(0, 0, 8, 8);
  }
  g.save();
  g.imageSmoothingEnabled = false;
  g.transform(...m);
  g.drawImage(t, 0, 0);
  g.restore();
}

/**
 * A head seen from the front-left and a little above, like a block in the inventory: the front face, the side
 * darker, the top lighter, and the hair layer a little bigger over it.
 */
function drawHead(skin: HTMLCanvasElement): string {
  const S = 96;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d')!;
  const cube = (base: [number, number], u: number, cx: number, top: number) => {
    const fx = cx - 8 * u * 0.866, fy = top + 8 * u * 0.5;
    faceTo(g, skin, base[0] + 8, base[1], [0.866 * u, 0.5 * u, -0.866 * u, 0.5 * u, cx, top], 1.1); // top
    faceTo(g, skin, base[0] + 8, base[1] + 8, [0.866 * u, 0.5 * u, 0, u, fx, fy], 1); // front
    faceTo(g, skin, base[0] + 16, base[1] + 8, [0.866 * u, -0.5 * u, 0, u, cx, fy + 8 * u * 0.5], 0.72); // side
  };
  const u = S / 18.5;
  const top = (S - 16 * u) / 2;
  cube([0, 0], u, S / 2, top);
  const k = u * 1.0625; // the hair layer sits half a pixel outside the head
  cube([32, 0], k, S / 2, top - 8 * (k - u) * 0.95);
  return c.toDataURL();
}

// ---------------------------------------------------------------- flat figures for item cards

/**
 * The whole character seen straight from the front or the back (16 x 32 skin pixels, drawn 4x): the parts of the
 * skin, the second layer over them, and hats, accessories or the cape projected flat. For Customize cards.
 */
export function figureUrl(code: string, side: 'front' | 'back' = 'front'): string {
  const a = appearanceOf(code);
  const skin = skinEntry(code).canvas;
  const K = 4;
  const c = document.createElement('canvas');
  c.width = 20 * K;
  c.height = 34 * K;
  const g = c.getContext('2d')!;
  g.imageSmoothingEnabled = false;
  const aw = a.look.arms === 'classic' ? 4 : 3;
  const ox = 2, oy = 2; // margin for hats and capes
  const blit = (sx: number, sy: number, w: number, hh: number, dx: number, dy: number) =>
    g.drawImage(skin, sx, sy, w, hh, (ox + dx) * K, (oy + dy) * K, w * K, hh * K);
  if (side === 'front') {
    blit(8, 8, 8, 8, 4, 0); blit(20, 20, 8, 12, 4, 8);
    blit(44, 20, aw, 12, 4 - aw, 8); blit(36, 52, aw, 12, 12, 8);
    blit(4, 20, 4, 12, 4, 20); blit(20, 52, 4, 12, 8, 20);
    blit(40, 8, 8, 8, 4, 0); blit(20, 36, 8, 12, 4, 8);
    blit(44, 36, aw, 12, 4 - aw, 8); blit(52, 52, aw, 12, 12, 8);
    blit(4, 36, 4, 12, 4, 20); blit(4, 52, 4, 12, 8, 20);
  } else {
    blit(24, 8, 8, 8, 4, 0); blit(32, 20, 8, 12, 4, 8);
    blit(40 + aw + 8, 20, aw, 12, 12, 8); blit(32 + aw + 8, 52, aw, 12, 4 - aw, 8);
    blit(12, 20, 4, 12, 8, 20); blit(28, 52, 4, 12, 4, 20);
    blit(56, 8, 8, 8, 4, 0);
  }
  // Hats and accessories, flattened: nearer boxes drawn last.
  const boxes = [...(a.hat !== 'none' ? HAT_BOXES[a.hat] : []), ...(a.acc !== 'none' && a.acc !== 'glasses' ? ACC_BOXES[a.acc] : [])];
  const depth = (b: (typeof boxes)[number]) => (side === 'front' ? b.to[2] : -b.from[2]);
  for (const b of [...boxes].sort((x, y) => depth(x) - depth(y))) {
    const cx = 8, top = b.part === 'head' ? 8 : 8; // head y 0..8 sits at rows 0..8; body y -12..0 at rows 8..20
    const yTop = b.part === 'head' ? top - b.to[1] : 8 - b.to[1];
    const x0 = side === 'front' ? cx + b.from[0] : cx - b.to[0];
    g.fillStyle = `#${b.color}`;
    g.fillRect((ox + x0) * K, (oy + yTop) * K, (b.to[0] - b.from[0]) * K, (b.to[1] - b.from[1]) * K);
  }
  if (side === 'back' && a.cape !== 'none') {
    const rows = capeFace(CAPE_ART[a.cape], false);
    rows.forEach((row, y) => row.forEach((col, x) => {
      g.fillStyle = `#${col}`;
      g.fillRect((ox + 3 + x) * K, (oy + 8 + y) * K, K, K);
    }));
  }
  return c.toDataURL();
}
