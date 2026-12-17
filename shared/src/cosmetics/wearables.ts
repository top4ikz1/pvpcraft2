/**
 * Hats, accessories and capes as small boxes on the character (units are skin pixels, in the frame of the part they
 * sit on: the head's box runs y 0..8, x and z -4..4; the body's runs y -12..0, x -4..4, z -2..2, front is +z).
 * They are pure data so a test can check that none of them grows the character more than a little (section 22:
 * cosmetics never make a player harder to see) and so the browser builds them the same way everywhere.
 */
import type { AccId, CapeId, HatId } from './look.ts';

export interface WBox {
  part: 'head' | 'body';
  from: [number, number, number];
  to: [number, number, number];
  color: string;
}

const B = (part: WBox['part'], from: WBox['from'], to: WBox['to'], color: string): WBox => ({ part, from, to, color });

export const HAT_BOXES: Record<Exclude<HatId, 'none'>, WBox[]> = {
  cap: [
    B('head', [-4.6, 6, -4.6], [4.6, 9.1, 4.6], '2b4a8a'),
    B('head', [-0.5, 9.1, -0.5], [0.5, 9.5, 0.5], 'e8e8e8'),
    B('head', [-4, 6, 4.6], [4, 6.6, 7.6], '23406f'),
    B('head', [-1.2, 7.2, 4.6], [1.2, 8.4, 4.75], 'e8e8e8'),
  ],
  beanie: [
    B('head', [-4.65, 5.6, -4.65], [4.65, 9.3, 4.65], 'c84a4a'),
    B('head', [-4.85, 4.6, -4.85], [4.85, 6, 4.85], 'a83838'),
    B('head', [-1, 9.3, -1], [1, 10.6, 1], 'f2f2f2'),
  ],
  strawhat: [
    B('head', [-6.8, 6, -6.8], [6.8, 6.6, 6.8], 'dcbc72'),
    B('head', [-4.65, 6.6, -4.65], [4.65, 9.8, 4.65], 'e8cc88'),
    B('head', [-4.75, 6.6, -4.75], [4.75, 7.4, 4.75], '8a3a2a'),
  ],
  headband: [
    B('head', [-4.65, 5, -4.65], [4.65, 6.2, 4.65], 'd94a3a'),
    B('head', [-1, 4, -5.4], [1, 6.2, -4.65], 'b83a2c'),
  ],
  crown: [
    B('head', [-4.65, 7.6, -4.65], [4.65, 9, 4.65], 'e8c040'),
    ...([[-4.65, -4.65], [3.45, -4.65], [-4.65, 3.45], [3.45, 3.45], [-0.6, 3.45], [-0.6, -4.65], [-4.65, -0.6], [3.45, -0.6]] as const)
      .map(([x, z]) => B('head', [x, 9, z], [x + 1.2, 10.4, z + 1.2], 'f0cc50')),
    B('head', [-0.6, 8, 4.65], [0.6, 8.8, 4.85], 'd8283c'),
    B('head', [-0.6, 8, -4.85], [0.6, 8.8, -4.65], '2a6ad8'),
  ],
};

export const ACC_BOXES: Record<Exclude<AccId, 'none' | 'glasses'>, WBox[]> = {
  scarf: [
    B('body', [-4.4, -2.2, -2.4], [4.4, 0.4, 2.4], 'c23b3b'),
    B('body', [1, -7, 2.4], [3, -2.2, 3], 'b03232'),
  ],
  backpack: [
    B('body', [-3.5, -9.5, -4.6], [3.5, -1.5, -2], '6a4a2a'),
    B('body', [-3.6, -5, -4.8], [3.6, -1.3, -2.6], '5a3c22'),
    B('body', [-0.5, -5.6, -4.95], [0.5, -4.6, -4.75], 'c9a24a'),
    B('body', [-3.2, -6, 2], [-2.2, 0, 2.3], '4a3220'),
    B('body', [2.2, -6, 2], [3.2, 0, 2.3], '4a3220'),
  ],
  headphones: [
    B('head', [-5.3, 2.4, -1.6], [-4.5, 5.6, 1.6], '2a2c34'),
    B('head', [4.5, 2.4, -1.6], [5.3, 5.6, 1.6], '2a2c34'),
    B('head', [-5.1, 5.6, -0.6], [-4.5, 9, 0.6], '3a3c46'),
    B('head', [4.5, 5.6, -0.6], [5.1, 9, 0.6], '3a3c46'),
    B('head', [-5.1, 9, -0.6], [5.1, 9.6, 0.6], '3a3c46'),
    B('head', [-5.4, 3.2, -0.8], [-5.3, 4.8, 0.8], '5ad0ff'),
    B('head', [5.3, 3.2, -0.8], [5.4, 4.8, 0.8], '5ad0ff'),
  ],
  pouch: [
    B('body', [0.8, -12, 2], [3.8, -9.4, 3.4], '7a5232'),
    B('body', [0.7, -10.2, 2.1], [3.9, -9.3, 3.5], '5e3e24'),
  ],
};

/** A cape hangs from the shoulders behind the body: 10 wide, 16 tall, 1 deep (Minecraft's size). */
export const CAPE_SIZE = { w: 10, h: 16, d: 1 } as const;

export interface CapeArt {
  base: string;
  second: string;
  pattern: 'plain' | 'checker' | 'flakes' | 'leaves' | 'flames' | 'trim' | 'stars';
}

export const CAPE_ART: Record<Exclude<CapeId, 'none'>, CapeArt> = {
  cloth: { base: 'b8322e', second: '8a2420', pattern: 'plain' },
  checker: { base: '2a2c34', second: 'e8e8e8', pattern: 'checker' },
  frost: { base: '5a9ad8', second: 'e8f4ff', pattern: 'flakes' },
  leaf: { base: '3f7a3a', second: '8ac85a', pattern: 'leaves' },
  ember: { base: '3a1a14', second: 'f08a2a', pattern: 'flames' },
  royal: { base: '5a2f8a', second: 'e8c040', pattern: 'trim' },
  starry: { base: '141a3a', second: 'f2f2ff', pattern: 'stars' },
};

/** Draw a cape face (10 x 16) as rows of hex colors, row 0 at the top. */
export function capeFace(art: CapeArt, inside: boolean): string[][] {
  const out: string[][] = [];
  for (let y = 0; y < 16; y++) {
    const row: string[] = [];
    for (let x = 0; x < 10; x++) {
      let c = art.base;
      if (!inside) {
        switch (art.pattern) {
          case 'checker':
            if ((Math.floor(x / 2) + Math.floor(y / 2)) % 2 === 0) c = art.second;
            break;
          case 'flakes':
            if ((x * 7 + y * 5) % 11 === 0) c = art.second;
            break;
          case 'leaves':
            if ((x + y * 3) % 7 === 0 || (x * 3 + y) % 9 === 0) c = art.second;
            break;
          case 'flames':
            if (y > 9 - ((x * 5) % 4) && (y + x) % 2 === 0) c = art.second;
            if (y > 13) c = art.second;
            break;
          case 'trim':
            if (x === 0 || x === 9 || y === 15) c = art.second;
            break;
          case 'stars':
            if ((x * 13 + y * 7) % 17 === 0) c = art.second;
            break;
          default:
            if (y === 15) c = art.second;
        }
      }
      row.push(c);
    }
    out.push(row);
  }
  return out;
}
