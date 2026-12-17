/**
 * Weapon looks and shield designs (section 22: "looks per weapon", "shield designs"). A look changes only the grip,
 * its wrap, a thin engraving and the trim. The blade or head keeps the material its game mode uses (owner,
 * 2026-12-07: "the material depends on what the specific gamemode uses"), and no pixel is added or taken away, so
 * every weapon keeps its exact shape and size and nobody is harder to read (section 22: cosmetics never make a player
 * harder to see). Works on the RGBA pixels of a 16x16 item sprite, for the 3D held item and the Customize cards.
 */

type RGB = [number, number, number];
const rgb = (h: string): RGB => [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
const key = (d: Uint8ClampedArray, i: number) => ((d[i]! << 16) | (d[i + 1]! << 8) | d[i + 2]!).toString(16).padStart(6, '0');

/** The grip colours drawn by tools/art/icons.py (light, mid, dark): oak handles and the mace's wrapped grip. */
const GRIPS: string[][] = [['a87a45', '6e4a24', '2e1c0c'], ['9a9ce0', '6a6cb4', '2c2d5c']];

interface WeaponLook {
  /** New grip colours, light to dark. */
  grip?: [string, string, string];
  /** Every other step along the grip one shade darker: a wrapped look. */
  wrap?: boolean;
  /** A dark band across the middle of the grip. */
  band?: [string, string, string];
  /** A thin line along the blade or head: darker (line) or alternating marks (runes). */
  engrave?: 'line' | 'runes';
  /** Guard and pommel colours, light to dark. */
  trim?: [string, string, string];
}

const LOOKS: Record<string, WeaponLook> = {
  standard: {},
  leather: { grip: ['b98352', '7f5430', '3c2612'], wrap: true },
  crimson: { grip: ['dc5a50', 'a2302a', '4c1410'], wrap: true },
  ocean: { grip: ['62a2dc', '2f6cab', '143250'], wrap: true },
  ivory: { grip: ['f2eadb', 'd3c7ae', '8c816b'], band: ['5a4636', '3e2e22', '1f1610'] },
  engraved: { engrave: 'line' },
  runed: { grip: ['4f4956', '36323d', '17151b'], engrave: 'runes' },
  gilded: { grip: ['f9dc62', 'd9a62b', '7a5210'], trim: ['ffec92', 'e3b347', '8a6414'] },
};

/** Where the engraving and the trim sit on each drawing (the same grid makes the diamond and netherite weapon). */
const SPOTS: Record<string, { engrave: [number, number][]; trim: [number, number][] }> = {
  sword: { engrave: [[13, 2], [12, 3], [11, 4], [10, 5], [9, 6]], trim: [[5, 6], [5, 7], [6, 7], [2, 12], [3, 12], [3, 13]] },
  axe: { engrave: [[8, 2], [7, 3], [6, 4]], trim: [] },
  mace: { engrave: [[12, 3], [11, 4], [10, 5], [9, 6]], trim: [[0, 14], [1, 14], [1, 15]] },
  spear: { engrave: [[1, 1], [2, 2], [3, 3], [4, 4]], trim: [] },
};
const DRAWING: Record<string, string> = { sword: 'sword', 'sword-netherite': 'sword', axe: 'axe', 'axe-netherite': 'axe', mace: 'mace', spear: 'spear' };

/** Sprites a weapon look applies to. */
export const isWeaponSprite = (sprite: string) => sprite in DRAWING;

const lum = (c: RGB) => (0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]) / 255;
const put = (d: Uint8ClampedArray, i: number, c: RGB) => {
  d[i] = c[0];
  d[i + 1] = c[1];
  d[i + 2] = c[2];
};
const shade = (c: RGB, k: number): RGB => [Math.min(255, Math.round(c[0] * k)), Math.min(255, Math.round(c[1] * k)), Math.min(255, Math.round(c[2] * k))];
const mix = (a: RGB, b: RGB, t: number): RGB => [0, 1, 2].map((j) => Math.round(a[j]! + (b[j]! - a[j]!) * t)) as RGB;

/** Apply weapon look `id` to the pixels of `sprite` (in place). Unknown looks and sprites are left as they are. */
export function applyWeaponLook(sprite: string, id: string, d: Uint8ClampedArray, w: number, h: number): void {
  const look = LOOKS[id];
  const drawing = DRAWING[sprite];
  if (!look || !drawing || id === 'standard') return;
  // The grip: every pixel in one of the grip colours, with its shade (0 light, 1 mid, 2 dark).
  const grip: { i: number; x: number; y: number; s: number }[] = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (d[i + 3]! < 128) continue;
      const k = key(d, i);
      for (const g of GRIPS) {
        const s = g.indexOf(k);
        if (s >= 0) grip.push({ i, x, y, s });
      }
    }
  }
  if (grip.length) {
    // Steps along the grip: it runs on a diagonal, so x - y (or x + y) counts the steps.
    const a = grip.map((p) => p.x - p.y), b = grip.map((p) => p.x + p.y);
    const along = Math.max(...a) - Math.min(...a) >= Math.max(...b) - Math.min(...b) ? a : b;
    const sorted = [...along].sort((m, n) => m - n);
    const mid = sorted[Math.floor(sorted.length / 2)]!;
    grip.forEach((p, n) => {
      const step = along[n]!;
      if (look.band && (step === mid || step === mid + 1)) return put(d, p.i, rgb(look.band[p.s]!));
      if (!look.grip) return;
      const s = look.wrap && ((step % 2) + 2) % 2 === 1 ? Math.min(2, p.s + 1) : p.s;
      put(d, p.i, rgb(look.grip[s]!));
    });
  }
  const spots = SPOTS[drawing]!;
  if (look.engrave) {
    spots.engrave.forEach(([x, y], n) => {
      const i = (y * w + x) * 4;
      if (d[i + 3]! < 128) return;
      const c: RGB = [d[i]!, d[i + 1]!, d[i + 2]!];
      put(d, i, look.engrave === 'runes' && n % 2 === 0 ? mix(c, [255, 255, 255], 0.65) : shade(c, 0.58));
    });
  }
  if (look.trim) {
    for (const [x, y] of spots.trim) {
      const i = (y * w + x) * 4;
      if (d[i + 3]! < 128) continue;
      const l = lum([d[i]!, d[i + 1]!, d[i + 2]!]);
      put(d, i, rgb(look.trim[l > 0.62 ? 0 : l > 0.36 ? 1 : 2]!));
    }
  }
}

// ------------------------------------------------------------------ shield designs
/** The shield face colours drawn by tools/art/icons.py (blue field and white chevron); the rim stays. */
const FACE = new Set(['4d8df0', '3a73d6', '2c5bb3', '1f418a', 'f3f6fa', 'cdd5df']);

type Design = (x: number, y: number, edge: boolean) => string;
const DESIGNS: Record<string, Design> = {
  oak: (x) => ((x - 4) % 3 === 2 ? '6a4a26' : (x - 4) % 6 < 3 ? 'b48b52' : 'a77f48'),
  cross: (x, y) => (x === 7 || x === 8 || y === 6 || y === 7 ? 'f1efe9' : 'b83a32'),
  halves: (x) => (x < 8 ? 'e3b347' : '2a3a6a'),
  border: (_x, _y, edge) => (edge ? 'e3c45a' : '3f7d4a'),
  stripes: (x) => (Math.floor((x - 4) / 2) % 2 === 0 ? 'c23b3b' : 'f0ece4'),
  checker: (x, y) => ((Math.floor((x - 4) / 2) + Math.floor((y - 2) / 2)) % 2 === 0 ? 'f1efe9' : '2b2b31'),
  sun: (x, y) => {
    const dx = x - 7.5, dy = y - 7.5, r = Math.hypot(dx, dy);
    if (r < 2.2) return 'f6cf4a';
    const ray = Math.abs(dx) < 0.6 || Math.abs(dy) < 0.6 || Math.abs(Math.abs(dx) - Math.abs(dy)) < 0.6;
    return ray && r < 4.4 ? 'e0a630' : '1e2f6a';
  },
};

/** Apply shield design `id` to the shield sprite's pixels (in place). 'plain' is the standard blue and white. */
export function applyShieldDesign(id: string, d: Uint8ClampedArray, w: number, h: number): void {
  const f = DESIGNS[id];
  if (!f) return;
  const face = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && FACE.has(key(d, (y * w + x) * 4)) && d[(y * w + x) * 4 + 3]! >= 128;
  const mask: boolean[] = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) mask.push(face(x, y));
  const at = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && mask[y * w + x]!;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!at(x, y)) continue;
      const edge = !at(x - 1, y) || !at(x + 1, y) || !at(x, y - 1) || !at(x, y + 1);
      // Light from the top left, as on the standard shield.
      const k = 1.1 - 0.1 * ((x - 4) / 7) - 0.2 * ((y - 2) / 11);
      put(d, (y * w + x) * 4, shade(rgb(f(x, y, edge)), k));
    }
  }
}
