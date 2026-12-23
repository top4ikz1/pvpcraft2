/**
 * Profile banners (section 22: banner builder): a 96 x 24 pixel strip in the game's pixel style, a base colour, one
 * pattern in a second colour and an emblem in a third. Drawn in code; the emblems are original 10 x 10 sprites.
 * The banner is the background of the profile header and of its preview in Customize.
 */
import { BANNER_EMBLEMS, BANNER_PATTERNS, bannerColor, decodeBanner, type Banner } from '../core/custom.ts';

export const BANNER_W = 96, BANNER_H = 24;

/** Emblems: '#' is the emblem colour, '+' a darker tone of it. */
export const EMBLEM: Record<string, string[]> = {
  sword: ['........##', '.......#+#', '......#+#.', '.....#+#..', '.#..#+#...', '..##+#....', '..+##.....', '.+#.#.....', '++........', '+.........'],
  axe: ['.....###..', '....#####.', '....+#####', '......####', '.....+.##.', '....+.....', '...+......', '..+.......', '.+........', '+.........'],
  shield: ['.########.', '.###++###.', '.###++###.', '.########.', '.########.', '..######..', '..######..', '...####...', '....++....', '..........'],
  mace: ['......#...', '.....###.#', '....####+.', '...#####..', '....####..', '...+.##...', '..+.......', '.+........', '+.........', '..........'],
  bow: ['..##......', '..+.#.....', '..+..#....', '..+..#....', '..+...#...', '..+..#....', '..+..#....', '..+.#.....', '..##......', '..........'],
  star: ['....##....', '....##....', '...####...', '##########', '.########.', '..######..', '..######..', '.###++###.', '.##....##.', '##......##'],
  heart: ['..........', '.###..###.', '##+#######', '#+########', '##########', '.########.', '..######..', '...####...', '....##....', '..........'],
  crown: ['..........', '#...##...#', '##..##..##', '###.##.###', '##########', '#+##+##+##', '##########', '.++++++++.', '..........', '..........'],
  bolt: ['.....###..', '....###...', '...###....', '..######..', '....+##...', '....##....', '...##.....', '..##......', '..#.......', '.#........'],
  flame: ['....#.....', '....##....', '...###....', '...####.#.', '..###+###.', '..##++###.', '.##+++####', '.##++++###', '.###++###.', '..######..'],
  skull: ['..######..', '.########.', '##########', '#++##++###', '#++##++###', '##########', '.###++###.', '..######..', '..#.##.#..', '..........'],
  wing: ['#.........', '##........', '###.......', '#+##......', '##+##.....', '###+##....', '.###+##...', '..###+##..', '...######.', '.....####.'],
  moon: ['...####...', '.####.....', '.###......', '###.......', '##+.......', '##+.......', '###.......', '.###......', '.####.....', '...####...'],
  potion: ['...####...', '....##....', '....##....', '...####...', '..#....#..', '..#++++#..', '.#++++++#.', '.#++++++#.', '.#++++++#.', '..######..'],
  apple: ['.....#....', '....#.....', '.###.###..', '#########.', '#+#######.', '#+#######.', '#########.', '.#######..', '.#######..', '..##.##...'],
  crystal: ['....##....', '...####...', '..##++##..', '.##++++##.', '##+####+##', '##+####+##', '.##++++##.', '..##++##..', '...####...', '....##....'],
  pick: ['..######..', '.########.', '##..++..##', '#...++...#', '....++....', '....++....', '....++....', '....++....', '....++....', '....++....'],
  arrow: ['....##....', '...####...', '..######..', '.########.', '##..##..##', '....##....', '....##....', '....##....', '...+##+...', '..++..++..'],
  eye: ['..........', '...####...', '.########.', '###++++###', '##++##++##', '##++##++##', '###++++###', '.########.', '...####...', '..........'],
  paw: ['..#....#..', '.##.##.##.', '.##.##.##.', '#...##...#', '##......##', '##.####.##', '..######..', '.########.', '.########.', '..##..##..'],
  leaf: ['.......###', '....#####.', '..#######.', '.####+###.', '.###+####.', '####+###..', '###+####..', '##+####...', '.+####....', '+.........'],
  snow: ['....##....', '.#..##..#.', '..#.##.#..', '...####...', '##########', '##########', '...####...', '..#.##.#..', '.#..##..#.', '....##....'],
  sunny: ['#...##...#', '.#......#.', '...####...', '..######..', '#.######.#', '#.######.#', '..######..', '...####...', '.#......#.', '#...##...#'],
  anchor: ['...####...', '...#..#...', '...####...', '.########.', '....##....', '....##....', '#...##...#', '##..##..##', '.########.', '...####...'],
  key: ['..####....', '.##..##...', '.#....#...', '.##..##...', '..####....', '....##....', '....##....', '....####..', '....##....', '....####..'],
  ghost: ['..######..', '.########.', '.#++##++#.', '##++##++##', '##########', '##########', '##########', '##########', '##.####.##', '#...##...#'],
  slime: ['..........', '.########.', '##########', '##########', '#++####++#', '#++####++#', '##########', '####++####', '##########', '.########.'],
  cat: ['#........#', '##......##', '##########', '##########', '#++####++#', '#++####++#', '##########', '###+##+###', '.###++###.', '..######..'],
  rose: ['...####...', '..##++##..', '..#+##+#..', '..##++##..', '...####...', '.#..++.##.', '.##.++##..', '..##++#...', '....++....', '....++....'],
};

/** Which pixels of the pattern take the pattern colour. */
function patternOn(p: string, x: number, y: number): boolean {
  const W = BANNER_W, H = BANNER_H;
  switch (p) {
    case 'stripes': return x % 12 < 5;
    case 'band': return y >= 8 && y < 16;
    case 'chevron': return (x + Math.abs(y - H / 2 + 0.5)) % 16 < 6;
    case 'diagonal': return (x + y) % 14 < 6;
    case 'split': return x < W / 2;
    case 'checks': return ((x >> 2) + (y >> 2)) % 2 === 0;
    case 'border': return x < 2 || y < 2 || x >= W - 2 || y >= H - 2 || ((x === 4 || x === W - 5) && y >= 4 && y < H - 4) || ((y === 4 || y === H - 5) && x >= 4 && x < W - 4);
    case 'waves': return (y + Math.round(2 * Math.sin(x / 3))) % 8 < 3;
    case 'steps': return (Math.floor(x / 4) + Math.floor(y / 4)) % 4 === 0 || (Math.floor(x / 4) + Math.floor(y / 4)) % 4 === 1 && y % 4 < 1;
    case 'dots': return (x + (Math.floor(y / 6) % 2) * 4) % 8 < 2 && y % 6 < 2;
    case 'cross': return (y >= 9 && y < 15) || Math.abs(x - W / 2 + 0.5) < 4;
    case 'saltire': return Math.abs(Math.abs(x - W / 2 + 0.5) / 4 - Math.abs(y - H / 2 + 0.5)) < 1.6;
    case 'quarters': return (x < W / 2) !== (y < H / 2);
    case 'fade': return ((x * 7 + y * 13) % 24) / 24 < (y + 1) / H;
    case 'bricks': return y % 6 === 5 || (x + (Math.floor(y / 6) % 2) * 6) % 12 === 11;
    case 'zigzag': return (y + Math.abs((x % 12) - 6)) % 10 < 4;
    case 'scales': { const u = (x + (Math.floor(y / 6) % 2) * 6) % 12 - 5.5, v = y % 6; return Math.abs(Math.hypot(u, v) - 5.2) < 0.9; }
    case 'stars': { const u = (x + (Math.floor(y / 12) % 2) * 8) % 16, v = y % 12; return (u === 7 && v >= 3 && v <= 7) || (v === 5 && u >= 5 && u <= 9) || (Math.abs(u - 7) === 1 && Math.abs(v - 5) === 1); }
    case 'diamonds': return Math.abs((x % 16) - 7.5) / 1.4 + Math.abs((y % 12) - 5.5) < 5;
    case 'edges': return x < 12 || x >= W - 12 || (x >= 14 && x < 16) || (x >= W - 16 && x < W - 14);
    case 'bands': return y < 2 || (y >= 5 && y < 8) || (y >= 11 && y < 15) || y >= 18;
    case 'mist': return ((x * 5 + y * 11 + (x >> 3) * 3) % 13) / 13 < 0.5 - Math.abs(y - H / 2) / H + Math.sin(x / 9) * 0.18;
    case 'rays': return Math.floor((Math.atan2(y - H / 2 + 0.5, (x - W / 2 + 0.5) / 2.5) + Math.PI) / (Math.PI / 6)) % 2 === 0;
    default: return false;
  }
}

const shade = (hex: string, k: number): string => {
  const n = parseInt(hex, 16);
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round(Math.max(0, Math.min(255, k < 0 ? v * (1 + k) : v + (255 - v) * k))));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
};

/** Draw a banner into a canvas at `scale` screen pixels per banner pixel. */
export function drawBanner(cv: HTMLCanvasElement, b: Banner | string, scale = 4): void {
  const ban = typeof b === 'string' ? decodeBanner(b) : b;
  const W = BANNER_W, H = BANNER_H;
  cv.width = W * scale;
  cv.height = H * scale;
  const ctx = cv.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  const base = bannerColor(ban.base), pc = bannerColor(ban.pattern === 'plain' ? ban.base : ban.pcolor), ec = bannerColor(ban.ecolor);
  // Cloth: a little noise per pixel (as in the block textures), lit at the top edge, shaded at the bottom.
  let seed = 11;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const on = ban.pattern !== 'plain' && patternOn(ban.pattern, x, y);
      const k = (rnd() - 0.5) * 0.1 + (y === 0 ? 0.12 : y >= H - 2 ? -0.18 : 0);
      ctx.fillStyle = shade(on ? pc : base, k);
      ctx.fillRect(x * scale, y * scale, scale, scale);
    }
  }
  // The emblem at two banner pixels per sprite pixel, right of the middle (the profile's name sits on the left),
  // with a dark edge so it reads on any pattern.
  const art = EMBLEM[ban.emblem];
  if (art) {
    const s = 2, ox = Math.round(W * 0.72) - 10, oy = 2;
    const px = (x: number, y: number, fill: string) => {
      ctx.fillStyle = fill;
      ctx.fillRect((ox + x) * scale, (oy + y) * scale, scale, scale);
    };
    for (let y = 0; y < 10; y++) for (let x = 0; x < 10; x++) {
      if (art[y]![x] === '.') continue;
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [1, 1]] as const) {
        for (let i = 0; i < s; i++) for (let j = 0; j < s; j++) px(x * s + i + dx, y * s + j + dy, 'rgba(0,0,0,0.45)');
      }
    }
    for (let y = 0; y < 10; y++) for (let x = 0; x < 10; x++) {
      const c = art[y]![x];
      if (c === '.') continue;
      for (let i = 0; i < s; i++) for (let j = 0; j < s; j++) px(x * s + i, y * s + j, shade(ec, c === '+' ? -0.28 : i === 0 && j === 0 ? 0.12 : 0));
    }
  }
}

export function bannerCanvas(b: Banner | string, scale = 4, cls = 'banner'): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.className = cls;
  cv.setAttribute('aria-hidden', 'true');
  drawBanner(cv, b, scale);
  return cv;
}

/** A small swatch of one pattern or emblem for the builder's choices. */
export function bannerChoice(b: Banner, kind: 'pattern' | 'emblem', id: string): HTMLCanvasElement {
  if (kind === 'pattern') return bannerCanvas({ ...b, pattern: id, emblem: 'none' }, 1, 'bchoice');
  // An emblem on its own: 14 x 14 pixels of the base colour with the sprite in the middle.
  const cv = document.createElement('canvas');
  cv.className = 'bchoice em';
  cv.setAttribute('aria-hidden', 'true');
  cv.width = cv.height = 14;
  const ctx = cv.getContext('2d')!;
  ctx.fillStyle = shade(bannerColor(b.base), 0);
  ctx.fillRect(0, 0, 14, 14);
  const art = EMBLEM[id];
  const ec = bannerColor(b.ecolor);
  if (art) {
    for (let y = 0; y < 10; y++) for (let x = 0; x < 10; x++) {
      const c = art[y]![x];
      if (c === '.') continue;
      ctx.fillStyle = shade(ec, c === '+' ? -0.28 : 0);
      ctx.fillRect(x + 2, y + 2, 1, 1);
    }
  }
  return cv;
}

export const PATTERN_IDS = BANNER_PATTERNS.map(([id]) => id);
export const EMBLEM_IDS = BANNER_EMBLEMS.map(([id]) => id);
