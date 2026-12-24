/**
 * Weapon looks and shield designs (section 22: "looks per weapon", "shield designs"). A look changes only the grip,
 * its wrap, a thin engraving and the trim. The blade or head keeps the material its game mode uses (owner,
 * 2026-12-07: "the material depends on what the specific gamemode uses"), and no pixel is added or taken away, so
 * every weapon keeps its exact shape and size and nobody is harder to read (section 22: cosmetics never make a player
 * harder to see). Works on the RGBA pixels of a 16x16 item sprite, for the 3D held item and the Customize cards.
 *
 * A look is written "id", or "id~rrggbb" with your own grip color; a design "id~rrggbb~rrggbb" with your own field
 * and pattern colors, either of which may be empty (gear.ts weaponLook, shieldLook).
 */

type RGB = [number, number, number];
type Three = [string, string, string];
const rgb = (h: string): RGB => [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
const key = (d: Uint8ClampedArray, i: number) => ((d[i]! << 16) | (d[i + 1]! << 8) | d[i + 2]!).toString(16).padStart(6, '0');

/** The grip colours drawn by tools/art/icons.py (light, mid, dark): oak handles, the mace's wrapped grip, the bow's wood. */
const GRIPS: string[][] = [['a87a45', '6e4a24', '2e1c0c'], ['9a9ce0', '6a6cb4', '2c2d5c']];
const BOW_WOOD: Record<string, number> = { c08f58: 0, '8f5a35': 1, '7a532f': 1, '6e4224': 2 };

interface WeaponLook {
  /** New grip colours, light to dark. */
  grip?: Three;
  /** Every other step along the grip one shade darker: a wrapped look. */
  wrap?: boolean;
  /** A dark band across the middle of the grip. */
  band?: Three;
  /** A second colour on the grip and how it is laid out. */
  second?: { c: Three; as: 'stripe' | 'bands' | 'studs' | 'half' | 'fade' };
  /** Along the blade or head: a darker line, alternating marks (runes), a zigzag, or points of light. */
  engrave?: 'line' | 'runes' | 'zigzag' | 'stars' | 'glow';
  /** What the glow shines in. */
  light?: string;
  /** Guard and pommel colours, light to dark. */
  trim?: Three;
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
  moss: { grip: ['86b95a', '4f7f35', '233d17'], wrap: true },
  violet: { grip: ['b98ae0', '7a4aa8', '371d52'], wrap: true },
  charcoal: { grip: ['565b66', '3a3e48', '1a1c21'] },
  candy: { grip: ['f06a6a', 'c8323a', '5e1218'], second: { c: ['ffffff', 'e6e2de', '9a948e'], as: 'stripe' } },
  tiger: { grip: ['f6a03a', 'cf6e18', '5e2c06'], second: { c: ['3a3230', '26201e', '120e0c'], as: 'bands' } },
  studded: { grip: ['9a6a44', '6a4426', '2e1c0e'], second: { c: ['f2e6c4', 'd6c79c', '8a7c56'], as: 'studs' } },
  halves: { grip: ['e8c860', 'b8923a', '5a4412'], second: { c: ['4a6ab0', '2f4680', '14203e'], as: 'half' } },
  ember: { grip: ['ffb04a', 'e06a1e', '6a2a08'], second: { c: ['3a2622', '261815', '120a08'], as: 'fade' } },
  glacier: { grip: ['f4fbff', 'c4dcec', '7a92a6'], second: { c: ['3a78c0', '22508c', '0e2444'], as: 'fade' } },
  etched: { grip: ['8a8f9a', '5e636e', '2a2d34'], engrave: 'zigzag' },
  copper: { grip: ['4a4440', '322d2a', '161312'], trim: ['f6b48a', 'd07a48', '7a3a18'] },
  silver: { grip: ['8a9cba', '5c6d8c', '2a3448'], trim: ['ffffff', 'cfd6e2', '7c8698'] },
  starlit: { grip: ['3f4f86', '29365f', '10172e'], engrave: 'stars' },
  regal: { grip: ['9a5ad0', '6a3498', '2c1244'], trim: ['ffec92', 'e3b347', '8a6414'], wrap: true },
  denim: { grip: ['7fa0cc', '4a6a9a', '22344e'], wrap: true },
  sand: { grip: ['ecd8ae', 'c4a674', '6e5836'], wrap: true },
  rose: { grip: ['ffb0c8', 'd87a98', '6e3448'], wrap: true },
  jade: { grip: ['5ac08a', '2a8a5c', '0f3f2a'], band: ['e8f6d8', 'bcdca8', '6a8a5a'] },
  bee: { grip: ['ffd84a', 'e0aa1e', '6a4c08'], second: { c: ['2e2a26', '1c1916', '0c0a08'], as: 'bands' }, trim: ['ffe88a', 'e8b82a', '7a5a10'] },
  bone: { grip: ['f6f0de', 'd8ceb0', '8a7f62'], second: { c: ['a89a78', '8a7c5c', '50462e'], as: 'studs' }, engrave: 'runes' },
  sunset: { grip: ['ffa04a', 'e0702a', '6a2c0c'], second: { c: ['7a3ab0', '4e2280', '220c3c'], as: 'fade' } },
  neon: { grip: ['2e3040', '1c1d28', '0c0c12'], engrave: 'glow', light: '3affc8', trim: ['b0ffe8', '3affc8', '128a68'] },
  galaxy: { grip: ['4a8aff', '2a58c0', '101f50'], second: { c: ['b05aff', '7a30c0', '341058'], as: 'fade' }, engrave: 'stars', trim: ['ffffff', 'cfd6e2', '7c8698'] },
  dragon: { grip: ['e84a3a', 'a8261e', '46100c'], second: { c: ['ffd05a', 'd8982a', '6a440c'], as: 'bands' }, engrave: 'runes', trim: ['ffe08a', 'e0a53a', '7a5210'] },
  monarch: { grip: ['3a4a9a', '22306c', '0c1230'], band: ['ffe08a', 'e0b03a', '7a5210'], engrave: 'runes', trim: ['ffec92', 'e3b347', '8a6414'] },
  victor: { grip: ['ffffff', 'dfe4ee', '8a94a8'], second: { c: ['ffd84a', 'e0a82a', '7a5510'], as: 'stripe' }, engrave: 'glow', light: 'ffe27a', trim: ['fff2b0', 'f0c040', '8a6414'] },
};

type XY = [number, number];
/** Where the engraving and the trim sit on each drawing (the same grid makes the diamond and netherite weapon). */
const SPOTS: Record<string, { engrave: XY[]; zigzag: XY[]; trim: XY[] }> = {
  sword: {
    engrave: [[13, 2], [12, 3], [11, 4], [10, 5], [9, 6]], zigzag: [[13, 2], [11, 3], [12, 4], [9, 5], [10, 6]],
    trim: [[5, 6], [5, 7], [6, 7], [2, 12], [3, 12], [3, 13]],
  },
  axe: { engrave: [[8, 2], [7, 3], [6, 4]], zigzag: [[8, 1], [7, 2], [8, 3], [6, 4], [7, 5]], trim: [[13, 6], [13, 7], [12, 7]] },
  mace: { engrave: [[12, 3], [11, 4], [10, 5], [9, 6]], zigzag: [[10, 3], [11, 4], [9, 5], [10, 6], [8, 7]], trim: [[0, 14], [1, 14], [1, 15]] },
  spear: { engrave: [[1, 1], [2, 2], [3, 3], [4, 4]], zigzag: [[1, 1], [3, 2], [2, 3], [5, 3], [3, 4]], trim: [[11, 10], [10, 11], [10, 10], [11, 11]] },
  bow: { engrave: [[9, 3], [6, 5], [4, 8], [3, 11]], zigzag: [[10, 3], [7, 4], [6, 5], [4, 7], [3, 10]], trim: [[13, 3], [12, 3], [3, 13], [3, 12]] },
};
const DRAWING: Record<string, string> = { sword: 'sword', 'sword-netherite': 'sword', axe: 'axe', 'axe-netherite': 'axe', 'sword-gold': 'sword', 'axe-wood': 'axe', 'axe-stone': 'axe', 'axe-iron': 'axe', 'axe-gold': 'axe', mace: 'mace', spear: 'spear', bow: 'bow' };

/** Sprites a weapon look applies to. */
export const isWeaponSprite = (sprite: string) => sprite in DRAWING;
/** Which weapon a sprite is (sword, axe, mace, spear, bow), or '' for anything else: gear.ts weaponLook wants it. */
export const weaponKind = (sprite: string): string => DRAWING[sprite] ?? '';

const lum = (c: RGB) => (0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]) / 255;
const put = (d: Uint8ClampedArray, i: number, c: RGB) => {
  d[i] = c[0];
  d[i + 1] = c[1];
  d[i + 2] = c[2];
};
const shade = (c: RGB, k: number): RGB => [Math.min(255, Math.round(c[0] * k)), Math.min(255, Math.round(c[1] * k)), Math.min(255, Math.round(c[2] * k))];
const mix = (a: RGB, b: RGB, t: number): RGB => [0, 1, 2].map((j) => Math.round(a[j]! + (b[j]! - a[j]!) * t)) as RGB;
/** Your colour as grip shades: the light parts are exactly it, the others darker. */
const ownGrip = (hex: string): RGB[] => [rgb(hex), shade(rgb(hex), 0.7), shade(rgb(hex), 0.36)];

/** Apply weapon look `code` ("leather" or "leather~ff00aa") to the pixels of `sprite` (in place). Unknown looks change nothing. */
export function applyWeaponLook(sprite: string, code: string, d: Uint8ClampedArray, w: number, h: number): void {
  const [id = '', own = ''] = code.split('~');
  const look = LOOKS[id];
  const drawing = DRAWING[sprite];
  if (!look || !drawing || (id === 'standard' && !own)) return;
  // The grip: every pixel in one of the grip colours, with its shade (0 light, 1 mid, 2 dark).
  const grip: { i: number; x: number; y: number; s: number }[] = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (d[i + 3]! < 128) continue;
      const k = key(d, i);
      if (drawing === 'bow') {
        if (k in BOW_WOOD) grip.push({ i, x, y, s: BOW_WOOD[k]! });
        continue;
      }
      for (const g of GRIPS) {
        const s = g.indexOf(k);
        if (s >= 0) grip.push({ i, x, y, s });
      }
    }
  }
  const main = own ? ownGrip(own) : look.grip?.map(rgb);
  if (grip.length) {
    // Steps along the grip: it runs on a diagonal, so x - y (or x + y) counts the steps.
    const a = grip.map((p) => p.x - p.y), b = grip.map((p) => p.x + p.y);
    const along = Math.max(...a) - Math.min(...a) >= Math.max(...b) - Math.min(...b) ? a : b;
    const sorted = [...along].sort((m, n) => m - n);
    const mid = sorted[Math.floor(sorted.length / 2)]!, low = sorted[0]!, span = Math.max(1, sorted[sorted.length - 1]! - low);
    const second = look.second?.c.map(rgb);
    grip.forEach((p, n) => {
      const step = along[n]!;
      if (look.band && (step === mid || step === mid + 1)) return put(d, p.i, rgb(look.band[p.s]!));
      if (!main) return;
      if (second) {
        const q = step - low;
        const two = look.second!.as === 'stripe' ? q % 4 < 2 : look.second!.as === 'bands' ? q % 5 < 2 : look.second!.as === 'studs' ? q % 4 === 1 && p.s === 0
          : look.second!.as === 'half' ? q * 2 < span : false;
        if (look.second!.as === 'fade') return put(d, p.i, mix(second[p.s]!, main[p.s]!, q / span));
        if (two) return put(d, p.i, second[p.s]!);
      }
      const s = look.wrap && ((step % 2) + 2) % 2 === 1 ? Math.min(2, p.s + 1) : p.s;
      put(d, p.i, main[s]!);
    });
  }
  const spots = SPOTS[drawing]!;
  if (look.engrave) {
    (look.engrave === 'zigzag' ? spots.zigzag : spots.engrave).forEach(([x, y], n) => {
      const i = (y * w + x) * 4;
      if (d[i + 3]! < 128) return;
      const c: RGB = [d[i]!, d[i + 1]!, d[i + 2]!];
      if (look.engrave === 'glow') return put(d, i, mix(c, rgb(look.light ?? 'ffffff'), 0.85));
      if (look.engrave === 'stars') {
        if (n % 2 === 0) put(d, i, mix(c, [255, 255, 255], 0.88));
        return;
      }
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
const FIELD = new Set(['4d8df0', '3a73d6', '2c5bb3', '1f418a']);
const FACE = new Set([...FIELD, 'f3f6fa', 'cdd5df']);

/** Which of its colours a design shows at a pixel of the face (x 4 to 11, y 2 to 13): 0 field, 1 pattern, 2 detail. */
interface Design { colors: [string, string] | Three; at: (x: number, y: number, edge: boolean) => number }

/** A drawing on the field, 8 wide from the face's top left: '#' the pattern colour, '+' the detail colour. */
const drawn = (rows: string[]) => (x: number, y: number) => {
  const c = rows[y - 2]?.[x - 4];
  return c === '#' ? 1 : c === '+' ? 2 : 0;
};

const DESIGNS: Record<string, Design> = {
  oak: { colors: ['b48b52', 'a77f48', '6a4a26'], at: (x) => ((x - 4) % 3 === 2 ? 2 : (x - 4) % 6 < 3 ? 0 : 1) },
  cross: { colors: ['b83a32', 'f1efe9'], at: (x, y) => (x === 7 || x === 8 || y === 6 || y === 7 ? 1 : 0) },
  halves: { colors: ['e3b347', '2a3a6a'], at: (x) => (x < 8 ? 0 : 1) },
  border: { colors: ['3f7d4a', 'e3c45a'], at: (_x, _y, edge) => (edge ? 1 : 0) },
  stripes: { colors: ['c23b3b', 'f0ece4'], at: (x) => Math.floor((x - 4) / 2) % 2 },
  checker: { colors: ['f1efe9', '2b2b31'], at: (x, y) => (Math.floor((x - 4) / 2) + Math.floor((y - 2) / 2)) % 2 },
  sun: {
    colors: ['1e2f6a', 'f6cf4a', 'e0a630'],
    at: (x, y) => {
      const dx = x - 7.5, dy = y - 7.5, r = Math.hypot(dx, dy);
      if (r < 2.2) return 1;
      const ray = Math.abs(dx) < 0.6 || Math.abs(dy) < 0.6 || Math.abs(Math.abs(dx) - Math.abs(dy)) < 0.6;
      return ray && r < 4.4 ? 2 : 0;
    },
  },
  quarters: { colors: ['c23b3b', 'f0ece4'], at: (x, y) => (x < 8 === y < 8 ? 0 : 1) },
  chevrons: { colors: ['24513a', 'e3c45a'], at: (x, y) => ((y + 12 - Math.floor(Math.abs(x - 7.5))) % 4 < 2 ? 1 : 0) },
  diamond: { colors: ['2a2c34', '5ad0d8', 'c4f4f6'], at: (x, y) => (Math.abs(x - 7.5) + Math.abs(y - 7.5) * 0.8 < 1.4 ? 2 : Math.abs(x - 7.5) + Math.abs(y - 7.5) * 0.8 < 4 ? 1 : 0) },
  heart: { colors: ['f0d4dc', 'd8385a', 'f27a94'], at: drawn(['........', '.##..##.', '#+######', '#+######', '########', '.######.', '..####..', '...##...', '........']) },
  star: { colors: ['2a3a6a', 'f6cf4a'], at: drawn(['........', '...##...', '...##...', '..####..', '########', '.######.', '..####..', '.##..##.', '.#....#.']) },
  waves: { colors: ['1f4f8a', '9ad4ff'], at: (x, y) => ((y + [0, 1, 1, 0][x % 4]!) % 4 < 2 ? 1 : 0) },
  target: { colors: ['f0ece4', 'c23b3b'], at: (x, y) => { const r = Math.hypot(x - 7.5, y - 7.5); return r < 1.2 || (r > 2.4 && r < 3.8) ? 1 : 0; } },
  bolt: { colors: ['2b2b31', 'ffd84a'], at: drawn(['........', '....##..', '...##...', '..##....', '.######.', '...##...', '..##....', '..#.....', '........']) },
  crown: { colors: ['6a2a7a', 'f2c53d', 'e8506a'], at: drawn(['........', '........', '#..##..#', '##.##.##', '########', '#+#++#+#', '########', '........']) },
  tree: { colors: ['bfe3f0', '3f8f4a', '7a5232'], at: drawn(['........', '...##...', '..####..', '.######.', '..####..', '.######.', '########', '...++...', '...++...', '........']) },
  flame: { colors: ['2a1a18', 'f0742a', 'ffd36a'], at: drawn(['....#...', '...##...', '..###.#.', '.####.#.', '.#######', '##+++###', '##+++##.', '.#+++##.', '..###...']) },
  moon: { colors: ['1a1f3a', 'f2ecc8'], at: drawn(['........', '..####..', '.###....', '###.....', '###.....', '###.....', '.###..#.', '..#####.', '........']) },
  smile: { colors: ['2f6cab', 'ffd84a', '2b2b31'], at: drawn(['........', '..####..', '.######.', '##+##+##', '##+##+##', '########', '#+####+#', '.#++++#.', '..####..']) },
  bands: { colors: ['3f7d4a', 'f0ece4'], at: (_x, y) => ((y - 2) % 4 < 2 ? 0 : 1) },
  spiral: { colors: ['f0ece4', '2a3a6a'], at: drawn(['........', '.######.', '.#....#.', '.#.##.#.', '.#.#..#.', '.#.####.', '.#......', '.######.', '........']) },
  bricks: { colors: ['a8503c', 'e0d0c0'], at: (x, y) => (y % 3 === 1 || (x + (Math.floor((y - 2) / 3) % 2) * 2) % 4 === 3 ? 1 : 0) },
  clover: { colors: ['e8f0d8', '3f9a48', '2a6a32'], at: drawn(['........', '..#..#..', '.###.##.', '.######.', '..####..', '.######.', '.##.###.', '..#.+#..', '....+...', '...+....']) },
  fish: { colors: ['1f5f8a', 'ff9a4a', '15181f'], at: drawn(['........', '........', '...###..', '#.#####.', '#####+##', '########', '#.#####.', '...###..', '........']) },
  note: { colors: ['7a3a9a', 'ffe27a'], at: drawn(['........', '...####.', '...#..#.', '...#..#.', '...#..#.', '.###.###', '.###.###', '..#...#.', '........']) },
  sword: { colors: ['3a4152', 'dfe6f2', 'e0a83a'], at: drawn(['...##...', '...##...', '...##...', '...##...', '...##...', '...##...', '.++++++.', '...++...', '...++...', '..++++..']) },
  cat: { colors: ['f0b04a', '2b2b31', 'ff8aa6'], at: drawn(['#......#', '##....##', '########', '#.#..#.#', '#.#..#.#', '########', '###++###', '.######.', '..####..']) },
  anchor: { colors: ['f0ece4', '1f3f6a'], at: drawn(['...##...', '..#..#..', '...##...', '.######.', '...##...', '...##...', '#..##..#', '##.##.##', '.######.', '...##...']) },
  pizza: { colors: ['2f6a4a', 'f6c84a', 'd8382e'], at: drawn(['........', '########', '########', '.#++##+.', '.#++####', '..####..', '..#++#..', '...##...', '...##...', '........']) },
  skull: { colors: ['23252e', 'f0ece4'], at: drawn(['........', '.######.', '########', '#..##..#', '#..##..#', '###..###', '.######.', '.#.##.#.', '.#.##.#.', '........']) },
  gem: { colors: ['2a1f4a', '5ae0ff', 'd8fbff'], at: drawn(['........', '..####..', '.#++###.', '#++#####', '########', '.######.', '..####..', '...##...', '........']) },
  eye: { colors: ['3a1a4a', 'f6f2e0', '4ae07a'], at: drawn(['........', '........', '..####..', '.######.', '##.++.##', '##.++.##', '.######.', '..####..', '........']) },
  dragon: { colors: ['1c1c26', 'e84a3a', 'ffd84a'], at: drawn(['#......#', '##....##', '###..###', '.######.', '.#+##+#.', '.######.', '..####..', '..#..#..', '..####..', '...##...', '........']) },
  bronze: { colors: ['4a2e1c', 'e0a070', 'ffd8b0'], at: (x, y, edge) => (edge ? 1 : drawn(['........', '........', '...++...', '..++++..', '.++++++.', '.++++++.', '..++++..', '...++...', '........', '........'])(x, y)) },
  icicle: { colors: ['2a5f9a', 'e8f6ff', '9ad4ff'], at: drawn(['########', '########', '#+##+##+', '#+##.##.', '#.#+.#+.', '#.#..#..', '#.+..#..', '+....+..', '........', '...++...', '........']) },
  gearwork: { colors: ['3a2a1c', 'e0a24a', '8a5a2a'], at: drawn(['...##...', '.#.##.#.', '.######.', '..#++#..', '###..###', '###..###', '..#++#..', '.######.', '.#.##.#.', '...##...']) },
  tidewall: { colors: ['0f4a5a', '4fe0c8', 'e8fff8'], at: (x, y) => { const w = (y + [0, 0, 1, 2, 2, 1, 0, 0][x - 4]!) % 5; return w === 0 ? 2 : w === 1 || w === 2 ? 1 : 0; } },
  galaxy: { colors: ['16103a', 'a06aff', 'fff2c0'], at: (x, y) => { const dx = x - 7.5, dy = (y - 7.5) * 0.8, r = Math.hypot(dx, dy), a = Math.atan2(dy, dx); return r < 1.1 || (x * 7 + y * 5) % 23 === 0 ? 2 : Math.cos(2 * a - r * 1.5) > 0.35 && r < 5 ? 1 : 0; } },
};

/** Apply shield design `code` to the shield sprite's pixels (in place). 'plain' is the standard blue and white. */
export function applyShieldDesign(code: string, d: Uint8ClampedArray, w: number, h: number): void {
  const [id = '', own1 = '', own2 = ''] = code.split('~');
  const design = DESIGNS[id];
  if (!design && !(id === 'plain' && (own1 || own2))) return;
  const face = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && FACE.has(key(d, (y * w + x) * 4)) && d[(y * w + x) * 4 + 3]! >= 128;
  const mask: boolean[] = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) mask.push(face(x, y));
  const at = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && mask[y * w + x]!;
  const colors = design ? [own1 || design.colors[0], own2 || design.colors[1], design.colors[2] ?? ''] : [own1 || '3f7be0', own2 || 'e6ebf2', ''];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!at(x, y)) continue;
      const i = (y * w + x) * 4;
      const edge = !at(x - 1, y) || !at(x + 1, y) || !at(x, y - 1) || !at(x, y + 1);
      // Light from the top left, as on the standard shield.
      const k = 1.1 - 0.1 * ((x - 4) / 7) - 0.2 * ((y - 2) / 11);
      put(d, i, shade(rgb(colors[design ? design.at(x, y, edge) : FIELD.has(key(d, i)) ? 0 : 1]!), k));
    }
  }
}

/** Every design and look drawn here (a test checks the catalog has each, and the other way round). */
export const DRAWN_LOOKS = Object.keys(LOOKS);
export const DRAWN_DESIGNS = ['plain', ...Object.keys(DESIGNS)];
