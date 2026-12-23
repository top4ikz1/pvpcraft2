/**
 * Hats, accessories and capes as small boxes on the character (units are skin pixels, in the frame of the part they
 * sit on: the head's box runs y 0..8, x and z -4..4; the body's runs y -12..0, x -4..4, z -2..2, front is +z).
 * They are pure data so a test can check that none of them grows the character more than a little (section 22:
 * cosmetics never make a player harder to see) and so the browser builds them the same way everywhere.
 */
import type { AccId, Appearance, CapeId, HatId } from './look.ts';

export interface WBox {
  part: 'head' | 'body';
  from: [number, number, number];
  to: [number, number, number];
  color: string;
  /** Takes your own color, this much lighter or darker (1 = exactly it). Without it the box keeps its color. */
  tint?: number;
}

/** Accessories drawn on the skin's second layer instead of as boxes (client/src/game/skin-art.ts). */
export const DRAWN_ACCS = ['glasses', 'shades', 'mask'] as const;
type DrawnAcc = (typeof DRAWN_ACCS)[number];

const B = (part: WBox['part'], from: WBox['from'], to: WBox['to'], color: string, tint?: number): WBox => ({ part, from, to, color, ...(tint === undefined ? {} : { tint }) });
/** A box and its mirror image on the other side of the body. */
const both = (b: WBox): WBox[] => [b, { ...b, from: [-b.to[0], b.from[1], b.from[2]], to: [-b.from[0], b.to[1], b.to[2]] }];

export const HAT_BOXES: Record<Exclude<HatId, 'none'>, WBox[]> = {
  cap: [
    B('head', [-4.6, 6, -4.6], [4.6, 9.1, 4.6], '2b4a8a', 1),
    B('head', [-0.5, 9.1, -0.5], [0.5, 9.5, 0.5], 'e8e8e8'),
    B('head', [-4, 6, 4.6], [4, 6.6, 7.6], '23406f', 0.82),
    B('head', [-1.2, 7.2, 4.6], [1.2, 8.4, 4.75], 'e8e8e8'),
  ],
  beanie: [
    B('head', [-4.65, 5.6, -4.65], [4.65, 9.3, 4.65], 'c84a4a', 1),
    B('head', [-4.85, 4.6, -4.85], [4.85, 6, 4.85], 'a83838', 0.84),
    B('head', [-1, 9.3, -1], [1, 10.6, 1], 'f2f2f2'),
  ],
  strawhat: [
    B('head', [-6.8, 6, -6.8], [6.8, 6.6, 6.8], 'dcbc72'),
    B('head', [-4.65, 6.6, -4.65], [4.65, 9.8, 4.65], 'e8cc88'),
    B('head', [-4.75, 6.6, -4.75], [4.75, 7.4, 4.75], '8a3a2a', 1),
  ],
  headband: [
    B('head', [-4.65, 5, -4.65], [4.65, 6.2, 4.65], 'd94a3a', 1),
    B('head', [-1, 4, -5.4], [1, 6.2, -4.65], 'b83a2c', 0.84),
  ],
  crown: [
    B('head', [-4.65, 7.6, -4.65], [4.65, 9, 4.65], 'e8c040'),
    ...([[-4.65, -4.65], [3.45, -4.65], [-4.65, 3.45], [3.45, 3.45], [-0.6, 3.45], [-0.6, -4.65], [-4.65, -0.6], [3.45, -0.6]] as const)
      .map(([x, z]) => B('head', [x, 9, z], [x + 1.2, 10.4, z + 1.2], 'f0cc50')),
    B('head', [-0.6, 8, 4.65], [0.6, 8.8, 4.85], 'd8283c', 1),
    B('head', [-0.6, 8, -4.85], [0.6, 8.8, -4.65], '2a6ad8', 1),
  ],
  tophat: [
    B('head', [-6, 7.2, -6], [6, 7.9, 6], '23252d', 0.9),
    B('head', [-4.6, 7.9, -4.6], [4.6, 13, 4.6], '2b2d36', 1),
    B('head', [-4.7, 7.9, -4.7], [4.7, 9.1, 4.7], 'a83238'),
  ],
  cowboy: [
    B('head', [-6.6, 6.9, -6], [6.6, 7.5, 6], '8a5a32', 0.94),
    ...both(B('head', [6, 7.5, -4.6], [7.2, 8.8, 4.6], '7c5029', 0.86)),
    B('head', [-4.6, 7.5, -4.6], [4.6, 10.6, 4.6], '9a673b', 1),
    ...both(B('head', [1, 10.6, -4.2], [4.2, 11.7, 4.2], 'a5703f', 1.08)),
    B('head', [-4.7, 7.5, -4.7], [4.7, 8.4, 4.7], '3f2817'),
  ],
  chef: [
    B('head', [-4.7, 6.6, -4.7], [4.7, 9, 4.7], 'e2e2de', 0.92),
    B('head', [-5.5, 9, -5.5], [5.5, 12.6, 5.5], 'f6f6f3', 1),
    B('head', [-4.4, 12.6, -4.4], [4.4, 13.5, 4.4], 'ffffff', 1.05),
  ],
  miner: [
    B('head', [-4.75, 6, -4.75], [4.75, 9.4, 4.75], 'e8b83a', 1),
    B('head', [-0.8, 9.4, -4], [0.8, 10.1, 4], 'd09f28', 0.86),
    B('head', [-4.9, 5.7, 4.75], [4.9, 6.3, 6.6], 'd09f28', 0.86),
    B('head', [-1.3, 7, 4.75], [1.3, 9.2, 5.9], '3a3c44'),
    B('head', [-0.9, 7.4, 5.9], [0.9, 8.8, 6.1], 'fff2b0'),
  ],
  beret: [
    B('head', [-4.7, 6.7, -4.7], [4.7, 7.5, 4.7], '7c2028', 0.78),
    B('head', [-5.6, 7.5, -5], [4.9, 9.2, 5], 'a02c34', 1),
    B('head', [-0.4, 9.2, -0.4], [0.4, 10, 0.4], '7c2028', 0.78),
  ],
  party: [
    B('head', [-2.8, 8.4, -2.8], [2.8, 9.8, 2.8], 'e8508a', 1),
    B('head', [-2.1, 9.8, -2.1], [2.1, 11.2, 2.1], 'f2c53d'),
    B('head', [-1.3, 11.2, -1.3], [1.3, 12.6, 1.3], 'e8508a', 1),
    B('head', [-0.8, 12.6, -0.8], [0.8, 13.8, 0.8], 'ffffff'),
  ],
  wizard: [
    B('head', [-6.4, 7, -6.4], [6.4, 7.6, 6.4], '3a2a6a', 0.88),
    B('head', [-4.6, 7.6, -4.6], [4.6, 9.6, 4.6], '4a378a', 1),
    B('head', [-3.4, 9.6, -3.6], [3.4, 11.3, 3.2], '4a378a', 1),
    B('head', [-2.2, 11.3, -2.9], [2.2, 12.8, 1.5], '53409a', 1.08),
    B('head', [-1.1, 12.8, -2.9], [1.1, 14, -0.7], '53409a', 1.08),
    B('head', [-4.7, 7.6, -4.7], [4.7, 8.4, 4.7], 'e8c040'),
    B('head', [-0.8, 9.9, 3.2], [0.8, 11.1, 3.4], 'ffe27a'),
  ],
  flowers: [
    B('head', [-4.75, 6.5, -4.75], [4.75, 7.5, 4.75], '4a7a3a'),
    ...([[-3.6, 4.4, 'f28bb0'], [-1, 4.7, 'fff4d0'], [1.8, 4.4, 'f28bb0'], [-3.6, -5.8, 'f28bb0'], [1.8, -5.8, 'fff4d0']] as const)
      .map(([x, z, c]) => B('head', [x, 6.1, z], [x + 1.8, 7.9, z + 1.1], c, c === 'f28bb0' ? 1 : undefined)),
    ...both(B('head', [4.6, 6.1, 1.2], [5.6, 7.9, 3], 'f2c53d')),
    ...both(B('head', [4.6, 6.1, -2.6], [5.6, 7.9, -0.8], 'f28bb0', 1)),
  ],
  catears: [
    B('head', [-4.75, 7.8, -0.6], [4.75, 8.7, 0.6], '2b2b33'),
    ...both(B('head', [1.6, 8.6, -0.7], [4.4, 10, 0.7], 'e8964a', 1)),
    ...both(B('head', [2.3, 10, -0.7], [4.1, 11.3, 0.7], 'e8964a', 1)),
    ...both(B('head', [2.3, 8.8, 0.7], [3.8, 10.2, 0.9], 'f6b8c4')),
  ],
  halo: [
    B('head', [-3.8, 11, 2.8], [3.8, 11.8, 3.8], 'ffe27a', 1),
    B('head', [-3.8, 11, -3.8], [3.8, 11.8, -2.8], 'ffe27a', 1),
    ...both(B('head', [2.8, 11, -2.8], [3.8, 11.8, 2.8], 'fff0b0', 1.1)),
  ],
  horns: [
    ...both(B('head', [3.4, 7.4, -0.9], [5.2, 9, 0.9], 'd8c8a8', 0.9)),
    ...both(B('head', [4.2, 9, -0.7], [5.6, 10.6, 0.7], 'e8dcc0', 1)),
    ...both(B('head', [4.8, 10.6, -0.5], [5.8, 11.8, 0.5], 'f6eedc', 1.08)),
  ],
  pirate: [
    B('head', [-4.7, 7, -4.7], [4.7, 9.6, 4.7], '191b22', 0.86),
    B('head', [-6, 7.2, 4], [6, 11, 5], '23252e', 1),
    B('head', [-6, 7.2, -5], [6, 11, -4], '23252e', 1),
    ...both(B('head', [4.7, 7.2, -4], [6, 9, 4], '23252e', 1)),
    B('head', [-6.1, 10.6, 3.9], [6.1, 11.3, 5.1], 'e0bc4a'),
    B('head', [-1.2, 8.4, 5], [1.2, 10.3, 5.2], 'f2efe6'),
    B('head', [-0.7, 7.8, 5], [0.7, 8.4, 5.2], 'd8d4c8'),
  ],
  fisher: [
    B('head', [-4.7, 6.6, -4.7], [4.7, 9.6, 4.7], '6a7a4a', 1),
    B('head', [-5.9, 5.8, -5.9], [5.9, 6.7, 5.9], '5c6b3f', 0.88),
    B('head', [-4.8, 6.7, -4.8], [4.8, 7.3, 4.8], '4a5633', 0.72),
  ],
  fedora: [
    B('head', [-6, 6.9, -6.2], [6, 7.4, 6.2], '4e4238', 0.88),
    B('head', [-4.6, 7.4, -4.6], [4.6, 10.4, 4.6], '5c4e42', 1),
    ...both(B('head', [0.8, 10.4, -4], [3.9, 11.2, 4], '66574a', 1.08)),
    B('head', [-4.7, 7.4, -4.7], [4.7, 8.4, 4.7], '1f1a17'),
  ],
};

/** A strap or sash across the chest and back, from the left shoulder to the right hip, in steps. */
const strap = (color: string, w: number, tint?: number): WBox[] => Array.from({ length: 8 }, (_, i): WBox[] => {
  const x = 4 - w - i * ((8 - w) / 7), y = -1.4 - i * 1.4;
  return [B('body', [x, y - 1.4, 2], [x + w, y + 0.2, 2.3], color, tint), B('body', [x, y - 1.4, -2.3], [x + w, y + 0.2, -2], color, tint)];
}).flat();

export const ACC_BOXES: Record<Exclude<AccId, 'none' | DrawnAcc>, WBox[]> = {
  scarf: [
    B('body', [-4.4, -2.2, -2.4], [4.4, 0.4, 2.4], 'c23b3b', 1),
    B('body', [1, -7, 2.4], [3, -2.2, 3], 'b03232', 0.88),
  ],
  backpack: [
    B('body', [-3.5, -9.5, -4.6], [3.5, -1.5, -2], '6a4a2a', 1),
    B('body', [-3.6, -5, -4.8], [3.6, -1.3, -2.6], '5a3c22', 0.84),
    B('body', [-0.5, -5.6, -4.95], [0.5, -4.6, -4.75], 'c9a24a'),
    B('body', [-3.2, -6, 2], [-2.2, 0, 2.3], '4a3220', 0.7),
    B('body', [2.2, -6, 2], [3.2, 0, 2.3], '4a3220', 0.7),
  ],
  headphones: [
    B('head', [-5.3, 2.4, -1.6], [-4.5, 5.6, 1.6], '2a2c34'),
    B('head', [4.5, 2.4, -1.6], [5.3, 5.6, 1.6], '2a2c34'),
    B('head', [-5.1, 5.6, -0.6], [-4.5, 9, 0.6], '3a3c46'),
    B('head', [4.5, 5.6, -0.6], [5.1, 9, 0.6], '3a3c46'),
    B('head', [-5.1, 9, -0.6], [5.1, 9.6, 0.6], '3a3c46'),
    B('head', [-5.4, 3.2, -0.8], [-5.3, 4.8, 0.8], '5ad0ff', 1),
    B('head', [5.3, 3.2, -0.8], [5.4, 4.8, 0.8], '5ad0ff', 1),
  ],
  pouch: [
    B('body', [0.8, -12, 2], [3.8, -9.4, 3.4], '7a5232', 1),
    B('body', [0.7, -10.2, 2.1], [3.9, -9.3, 3.5], '5e3e24', 0.78),
  ],
  quiver: [
    B('body', [0.2, -9.4, -4.4], [3.2, 0.2, -2.1], '6a4426', 1),
    B('body', [0.1, -1.4, -4.5], [3.3, -0.4, -2], '4a2e18', 0.72),
    B('body', [0.6, 0.2, -4], [1.2, 1.8, -3.4], 'e8e4da'),
    B('body', [1.5, 0.2, -3.2], [2.1, 2.2, -2.6], 'd94a3a'),
    B('body', [2.2, 0.2, -4.1], [2.8, 1.5, -3.5], 'e8e4da'),
    ...strap('4a2e18', 1.4, 0.72),
  ],
  wings: [
    ...both(B('body', [0.8, -5.4, -3], [6.2, -0.4, -2.2], 'f6f8fc', 1)),
    ...both(B('body', [6.2, -4, -2.9], [7.4, 0.4, -2.3], 'ffffff', 1.05)),
    ...both(B('body', [0.8, -7.8, -2.9], [4.6, -5.4, -2.3], 'dde3ee', 0.9)),
    ...both(B('body', [0.8, -9.4, -2.8], [2.8, -7.8, -2.4], 'ccd4e2', 0.82)),
  ],
  medal: [
    B('body', [-0.9, -4.2, 2], [0.9, -0.6, 2.35], 'c23b3b', 1),
    B('body', [-1.4, -6.8, 2], [1.4, -4.2, 2.6], 'e8c040'),
    B('body', [-0.6, -6, 2.6], [0.6, -5, 2.75], 'fff0a8'),
  ],
  sash: strap('d9b44a', 2.4, 1),
  pads: [
    ...both(B('body', [3.7, -1.4, -2.6], [7.9, 0.9, 2.6], 'aeb4bd', 1)),
    ...both(B('body', [4.4, 0.9, -1.8], [7.2, 1.5, 1.8], 'c9ced6', 1.12)),
    ...both(B('body', [7.9, -1.4, -2.2], [8.2, -0.2, 2.2], '8a919c', 0.8)),
  ],
  satchel: [
    B('body', [-3.8, -12.2, -4], [0.8, -8, -2], '7a5232', 1),
    B('body', [-3.9, -10.2, -4.15], [0.9, -7.9, -2.2], '64432a', 0.82),
    B('body', [-1.9, -10.9, -4.3], [-1.1, -10, -4.1], 'd9b44a'),
    ...strap('5a3c22', 1.2, 0.74),
  ],
  bowtie: [
    ...both(B('body', [0.4, -1.9, 2], [1.9, -0.1, 2.6], 'c23b3b', 1)),
    B('body', [-0.45, -1.4, 2], [0.45, -0.6, 2.75], '8e2626', 0.74),
  ],
  lantern: [
    B('body', [-3.7, -13, 2.05], [-1.9, -10.6, 3.8], 'ffd36a', 1),
    B('body', [-3.9, -10.6, 1.95], [-1.7, -10, 4], '2e3038'),
    B('body', [-3.9, -13.5, 1.95], [-1.7, -13, 4], '2e3038'),
    B('body', [-3.1, -10, 2.4], [-2.5, -9, 3], '2e3038'),
  ],
  flower: [
    B('head', [-5.3, 5, 0], [-4.5, 7.4, 2.4], 'f28bb0', 1),
    B('head', [-5.5, 5.8, 0.8], [-5.3, 6.6, 1.6], 'ffe27a'),
    B('head', [-4.9, 4.2, 1.4], [-4.5, 5.2, 2.6], '4a8a3a'),
  ],
  tail: [
    B('body', [-0.7, -11.8, -4], [0.7, -10.4, -2], 'e8964a', 1),
    B('body', [-0.7, -11.8, -5.4], [0.7, -8.4, -4], 'e8964a', 1),
    B('body', [-0.6, -8.4, -5.3], [0.6, -7, -4.1], 'fff2e0'),
  ],
};

/** How far behind the body the cape hangs over what is worn on the back. */
export function capeBack(acc: AccId): number {
  return acc === 'backpack' || acc === 'quiver' || acc === 'satchel' ? -4.8 : acc === 'wings' ? -3.1 : -2;
}

const two = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
/** A color lighter (> 1) or darker (< 1). */
export function tinted(hex: string, k: number): string {
  return [0, 2, 4].map((i) => two(parseInt(hex.slice(i, i + 2), 16) * k)).join('');
}

/** The boxes a character wears (hat and accessory), in your own colors where they have one. */
export function wornBoxes(a: Pick<Appearance, 'hat' | 'acc' | 'hatC' | 'accC'>): WBox[] {
  const paint = (list: WBox[], own: string) => (own ? list.map((b) => (b.tint === undefined ? b : { ...b, color: tinted(own, b.tint) })) : list);
  const drawn = a.acc === 'none' || (DRAWN_ACCS as readonly string[]).includes(a.acc);
  return [...(a.hat !== 'none' ? paint(HAT_BOXES[a.hat], a.hatC) : []), ...(drawn ? [] : paint(ACC_BOXES[a.acc as keyof typeof ACC_BOXES], a.accC))];
}

/** A cape hangs from the shoulders behind the body: 10 wide, 16 tall, 1 deep (Minecraft's size). */
export const CAPE_SIZE = { w: 10, h: 16, d: 1 } as const;

export interface CapeArt {
  base: string;
  second: string;
  pattern: 'plain' | 'checker' | 'flakes' | 'leaves' | 'flames' | 'trim' | 'stars'
    | 'bands' | 'cross' | 'chevron' | 'heart' | 'waves' | 'bolt' | 'sun' | 'fade' | 'diamond' | 'halves' | 'honey' | 'bricks' | 'moon';
}

export const CAPE_ART: Record<Exclude<CapeId, 'none'>, CapeArt> = {
  cloth: { base: 'b8322e', second: '8a2420', pattern: 'plain' },
  checker: { base: '2a2c34', second: 'e8e8e8', pattern: 'checker' },
  frost: { base: '5a9ad8', second: 'e8f4ff', pattern: 'flakes' },
  leaf: { base: '3f7a3a', second: '8ac85a', pattern: 'leaves' },
  ember: { base: '3a1a14', second: 'f08a2a', pattern: 'flames' },
  royal: { base: '5a2f8a', second: 'e8c040', pattern: 'trim' },
  starry: { base: '141a3a', second: 'f2f2ff', pattern: 'stars' },
  bands: { base: '2f5fbf', second: 'f2f2f2', pattern: 'bands' },
  cross: { base: 'f0ece4', second: 'b8322e', pattern: 'cross' },
  chevron: { base: '24513a', second: 'e3c45a', pattern: 'chevron' },
  heart: { base: 'f0d4dc', second: 'd8385a', pattern: 'heart' },
  waves: { base: '1f4f8a', second: '7cc4ff', pattern: 'waves' },
  bolt: { base: '23252e', second: 'ffd84a', pattern: 'bolt' },
  sun: { base: 'c8502a', second: 'ffd36a', pattern: 'sun' },
  sunset: { base: '6a2f7a', second: 'ff9a4a', pattern: 'fade' },
  diamond: { base: '3a3e4a', second: '5ad0d8', pattern: 'diamond' },
  halves: { base: 'b8322e', second: '2a3a6a', pattern: 'halves' },
  honey: { base: 'b87414', second: 'f6c44a', pattern: 'honey' },
  bricks: { base: '9a4a3a', second: 'd8c4b0', pattern: 'bricks' },
  moon: { base: '1a1f3a', second: 'f2ecc8', pattern: 'moon' },
};

/** The cape a character wears, in its own colors or yours. */
export function capeArtOf(a: Pick<Appearance, 'cape' | 'capeC' | 'capeC2'>): CapeArt | null {
  if (a.cape === 'none') return null;
  const art = CAPE_ART[a.cape];
  return { ...art, base: a.capeC || art.base, second: a.capeC2 || art.second };
}

const HEART = ['..........', '.##....##.', '####..####', '##########', '##########', '##########', '.########.', '..######..', '...####...', '....##....'];
const BOLT = ['.....###..', '....###...', '....###...', '...###....', '..######..', '..######..', '....###...', '....##....', '...##.....', '...#......'];
const MOON = ['...####...', '..###.....', '.###......', '.###......', '.###......', '.###......', '..###.....', '...####...', '..........', '........#.'];

function mixHex(a: string, b: string, t: number): string {
  return [0, 2, 4].map((i) => two(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t)).join('');
}

/** Draw a cape face (10 x 16) as rows of hex colors, row 0 at the top. */
export function capeFace(art: CapeArt, inside: boolean): string[][] {
  const out: string[][] = [];
  const at = (sprite: string[], x: number, y: number, top: number) => sprite[y - top]?.[x] === '#';
  for (let y = 0; y < 16; y++) {
    const row: string[] = [];
    for (let x = 0; x < 10; x++) {
      let c = art.base;
      if (!inside) {
        const s = art.second;
        switch (art.pattern) {
          case 'checker':
            if ((Math.floor(x / 2) + Math.floor(y / 2)) % 2 === 0) c = s;
            break;
          case 'flakes':
            if ((x * 7 + y * 5) % 11 === 0) c = s;
            break;
          case 'leaves':
            if ((x + y * 3) % 7 === 0 || (x * 3 + y) % 9 === 0) c = s;
            break;
          case 'flames':
            if (y > 9 - ((x * 5) % 4) && (y + x) % 2 === 0) c = s;
            if (y > 13) c = s;
            break;
          case 'trim':
            if (x === 0 || x === 9 || y === 15) c = s;
            break;
          case 'stars':
            if ((x * 13 + y * 7) % 17 === 0) c = s;
            break;
          case 'bands':
            if (y % 4 >= 2) c = s;
            break;
          case 'cross':
            if (x === 4 || x === 5 || y === 5 || y === 6) c = s;
            break;
          case 'chevron':
            if ((y + 16 - Math.floor(Math.abs(x - 4.5))) % 5 < 2) c = s;
            break;
          case 'heart':
            if (at(HEART, x, y, 2)) c = s;
            break;
          case 'waves':
            if ((y + [0, 0, 1, 1, 0][x % 5]!) % 4 === 1) c = s;
            break;
          case 'bolt':
            if (at(BOLT, x, y, 2)) c = s;
            break;
          case 'sun': {
            const dx = Math.abs(x - 4.5), dy = Math.abs(y - 6.5), d = Math.hypot(dx, dy);
            if (d < 2.6 || (d < 5.2 && d > 3.2 && (dx < 0.6 || dy < 0.6 || Math.abs(dx - dy) < 0.6))) c = s;
            break;
          }
          case 'fade':
            c = mixHex(art.base, s, Math.min(1, Math.max(0, (y - 1) / 13)));
            break;
          case 'diamond':
            if (Math.abs(x - 4.5) + Math.abs((y % 8) - 3.5) < 3.2) c = s;
            break;
          case 'halves':
            if (x > 4) c = s;
            break;
          case 'honey': {
            const r = Math.floor(y / 3), q = (x + (r % 2) * 2) % 4;
            if (y % 3 !== 0 && q !== 0) c = s;
            break;
          }
          case 'bricks':
            if (y % 3 === 2 || (x + (Math.floor(y / 3) % 2) * 2) % 5 === 4) c = s;
            break;
          case 'moon':
            if (at(MOON, x, y, 2) || (y > 11 && (x * 7 + y * 3) % 13 === 0)) c = s;
            break;
          default:
            if (y === 15) c = s;
        }
      }
      row.push(c);
    }
    out.push(row);
  }
  return out;
}
