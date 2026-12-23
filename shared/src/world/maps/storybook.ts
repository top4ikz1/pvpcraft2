/**
 * Storybook (an open pop-up book), medium special arena, 2026-12-23 (owner: "make others ... special like the cake the
 * chess the dinasaur ribs").
 *
 * An open book on a desk, its two pages 64 x 56 together in a 96 x 96 world; spawns 42 apart. The pages are flat, with
 * writing, a painted border, a sun and a treasure map on them. Paper pictures stand up out of them like walls one block
 * thick: a castle with an open gate, a green dragon, a wood of flat trees and a ship on the waves. A red ribbon hangs over
 * the edge. Past the pages it is a long way down to the desk.
 */
import { Block, World, type Backdrop, type MapDef } from '../world.ts';
import { hash2 } from '../../util/rng.ts';
import { arena, box, scenery, twin, type Grid } from '../mapkit.ts';
import { flat, orb, post, standing, type Colors } from './funkit.ts';
import { sweep } from './propkit.ts';

const S = 96, HEIGHT = 48, G = 22, C = S / 2, SPAWN_Z = C - 21;
const PX = 32, PZ = 28, DESK = 4;

const CASTLE = [
  'r.....................r',
  'rr...................rr',
  'rrr.........r.......rrr',
  '.b..........rr.......b.',
  'bbb.........b.......bbb',
  'bbbbb......bbb....bbbbb',
  'gwgwg.....bbbbb...gwgwg',
  'ggggg.....gwgwg...ggggg',
  'gykgg.....ggggg...ggkyg',
  'gykggw.w.wgyyyg.w.ggkyg',
  'gggggggggggykyggggggggg',
  'gdggggdgggggggggdggggdg',
  'ggggggggg.....ggggggggg',
  'gdggdgggg.....ggggdgggg',
  'ggggggggg.....ggggggdgg',
  'gdggggdgg.....ggdgggggg',
];
const DRAGON = [
  '.............LL......',
  '...........LLLL..y.y.',
  '.........LLLLLL.GGGG.',
  '.......LLLLLLLL.GkGGG',
  '.....LLLLLLLLL.GGGGrr',
  '....LLLLLLLLL..GGG.oo',
  'G..LLLLLLLL...GGG...y',
  'GG..GGGGGGGG.GGGG....',
  '.GG.GGGGGGGGGGGG.....',
  '..GGGGGyyyyyyGG......',
  '...GGGG.yyyyGG.......',
  '.....GG....GG........',
  '.....GGG...GGG.......',
];
const PINE = ['...G...', '..GGG..', '..GLG..', '.GGGGG.', '..GGG..', '.GGLGG.', 'GGGGGGG', '.GGGGG.', 'GGLGGGG', '...t...', '...t...'];
const OAK = ['..GGG..', '.GGGGG.', 'GGLGGGG', 'GGGGrGG', 'GrGGGGG', '.GGLGG.', '..ttt..', '...t...', '...t...', '...t...'];
const SHIP = [
  '........r......',
  '.......trr.....',
  '..wwwwwt.......',
  '..wrwrwtwww....',
  '..wwwwwtwrww...',
  '..wrwrwtwwwww..',
  '..wwwwwtwrwrww.',
  '.......t.......',
  'bbbbbbbbbbbbbbb',
  '.byybyybyybyyb.',
  '..bbbbbbbbbbb..',
  's.ssbbbbbbbs.ss',
  'sssssssssssssss',
];
const SUN = ['....y.....y....', '.....y...y.....', '..y..ooooo..y..', '...yooyyyooy...', '...ooyyyyyoo...', 'y..oyykykyyo..y', '.yyoyyyyyyyoyy.', '...oykyyykyo...', '.y.ooykkkyoo.y.', 'y..yooyyyooy..y', '...y.ooooo.y...', '..y...y.y...y..', '......y.y......'];
const MAP = [
  '................', '.aa..........cc.', '..aa..tt....c..c', '...a..tt.t..cccc', '...aa....t......', '....a..aaaa..x.x', '....aaaa..a...x.', '..........a..x.x', '.bb.......aa....', '.bbb.......aaa..', '..bb..........a.', '................',
];
const INK: Colors = {
  r: Block.WoolRed, b: Block.WoolBlue, g: Block.Concrete, w: Block.WoolWhite, y: Block.WoolYellow, k: Block.WoolBlack, d: Block.Metal, G: Block.WoolGreen, L: Block.BrickGreen,
  o: Block.WoolOrange, t: Block.SprucePlanks, s: Block.WoolSky, a: Block.WoolRed, c: Block.WoolBlack, x: Block.WoolRed,
};

export function storybook(): MapDef {
  const w = new World(S, HEIGHT, S);
  const g = arena(w);
  for (let z = C - PZ - 2; z < C; z++) for (let x = C - PX - 2; x < C + PX + 2; x++) {
    const dx = Math.abs(x + 0.5 - C), dz = Math.abs(z + 0.5 - C);
    // The cover: red cloth with gold corners, sticking out under the pages.
    const corner = PX + 2 - dx + (PZ + 2 - dz) < 7;
    twin(g, x, G - 6, z, dx < 2 ? Block.WoolBlack : corner ? Block.Gold : Block.WoolRed);
    if (dx > PX || dz > PZ) continue;
    for (let y = G - 5; y < G; y++) if (dx < PX - (G - 1 - y) * 0.4 || y > G - 2) twin(g, x, y, z, y % 2 ? Block.Bone : Block.Page);
    // The page: a border, lines of writing, blank paper round the pictures; a shaded fold down the middle.
    const bx = PX - dx, bz = PZ - dz;
    let b: number = Block.Page;
    if (dx < 1) b = Block.LightPlanks;
    else if (dx < 2) b = Block.Bone;
    else if (bx >= 2 && bz >= 2 && dx > 3 && (bx < 3 || bz < 3 || dx < 5)) b = bx < 3 && bz < 3 ? Block.Gold : Block.WoolBlue;
    else if (dx > 7 && dx < PX - 5 && ((z - C + 28 > 5 && z - C + 28 < 9) || (z - C + 28 > 21 && z - C + 28 < 26 && x > C))) b = Block.Paper;
    twin(g, x, G, z, b);
  }
  // Where you start: a big capital letter, red with gold.
  for (let x = C - 3; x < C + 3; x++) for (let z = SPAWN_Z - 3; z < SPAWN_Z + 3; z++) twin(g, x, G, z, x === C - 3 || x === C + 2 || z === SPAWN_Z - 3 || z === SPAWN_Z + 2 ? Block.Gold : Block.WoolRed);
  // Pictures painted flat on the pages: a sun on one, a treasure map on the other.
  flat(g, SUN, C - 26, G, C - 21, INK);
  flat(g, MAP, C + 9, G, C - 15, INK);
  // What pops up. The castle has a second row of towers behind it and an open gate.
  standing(g, CASTLE, C + 6, G + 1, C - 4, 'x', INK);
  for (const [x, h] of [[C + 9, 11], [C + 23, 12]] as const) {
    box(g, x, G + 1, C - 2, x + 3, G + h, C - 2, Block.Metal);
    for (const [a, k] of [[0, 1], [1, 1], [2, 1], [3, 1], [1, 2], [2, 2], [1, 3]] as const) twin(g, x + a, G + h + k, C - 2, Block.WoolPurple);
  }
  standing(g, DRAGON, C - 29, G + 1, C - 6, 'x', INK);
  // The dragon's fire on the page before it.
  for (const [a, b, c] of [[-8, -5, Block.WoolOrange], [-7, -5, Block.WoolYellow], [-7, -4, Block.WoolOrange], [-6, -4, Block.WoolRed], [-8, -4, Block.WoolYellow], [-6, -5, Block.WoolOrange], [-7, -6, Block.WoolRed]] as const) twin(g, C + a, G, C + b, c);
  for (const [rows, x, z] of [[PINE, C - 16, C - 25], [OAK, C - 26, C - 24], [PINE, C + 21, C - 23]] as const) {
    standing(g, rows, x, G + 1, z, 'x', INK);
    // A second sheet across the first, as in a real pop-up tree.
    standing(g, rows.map((r) => [...r].map((ch, i) => (i === 3 ? '.' : ch)).join('')), x + 3, G + 1, z - 3, 'z', INK);
  }
  standing(g, SHIP, C + 7, G + 1, C - 21, 'x', INK);
  // The ribbon out of the fold, over the end of the book.
  for (let k = 0; k < 9; k++) for (const u of [0, 1]) twin(g, C + u, G + (k < 2 ? 1 : 1 - (k - 1)), C - PZ - (k < 2 ? k : 2), k === 8 && u ? Block.Air : Block.WoolRed);
  for (let z = C - PZ; z < C - PZ + 3; z++) for (const u of [0, 1]) twin(g, C + u, G, z, Block.WoolRed);

  return {
    id: 'storybook', name: 'Storybook', theme: 'A pop-up book', world: w,
    spawns: [{ x: C, y: G + 1, z: SPAWN_Z, yaw: 0 }, { x: C, y: G + 1, z: S - SPAWN_Z, yaw: 180 }],
    view: { x: C - 30, y: G + 25, z: C - 42, yaw: 325, pitch: 30 },
    skyTop: 0x4d6fae, skyHorizon: 0xffe2b4, fog: 0xecd2a6, voidY: G - 12, below: 'void',
    notes: {
      size: '96 x 96 blocks (the open book 64 x 56)',
      hazards: 'The drop to the desk on every side (out)',
      features: 'Flat pages with writing, a painted border, a sun and a treasure map; on each half paper pictures stand up one block thick as cover: a castle with an open gate, a dragon, a ship and three pop-up trees',
    },
    backdrop: deskScenery,
    plane: { y: DESK + 0.02, tile: 'spruce_planks', fill: 0x5a4024 },
  };
}

function tome(g: Grid, x: number, y: number, z: number, w: number, d: number, h: number, c: number): void {
  for (let a = 0; a < w; a++) for (let b = 0; b < d; b++) for (let k = 0; k < h; k++) {
    const cover = k === 0 || k === h - 1 || a === 0;
    if (!cover && (a > w - 2 || b < 1 || b > d - 2)) continue;
    if (cover || a > w - 3 || b < 2 || b > d - 3) twin(g, x + a, y + k, z + b, cover ? (a === 0 && (k === 2 || k === h - 3) ? Block.Gold : c) : k % 2 ? Block.Page : Block.Bone);
  }
}

/** The desk: piles of books, a candle, an ink pot with a quill, and shelves in the dark behind. */
function deskScenery(): Backdrop {
  const { g, done } = scenery(S, 70, 96);
  const cols = [Block.WoolBlue, Block.WoolGreen, Block.WoolPurple, Block.RedPlanks, Block.WoolRed, Block.SprucePlanks];
  let y = DESK;
  for (let i = 0; i < 5; i++) { const h = 7 + (i * 3) % 4; tome(g, C - 96 + (i * 5) % 8, y, C - 44 + (i * 7) % 9, 38, 30, h, cols[i]!); y += h; }
  y = DESK;
  for (let i = 0; i < 3; i++) { const h = 8 + i; tome(g, C + 58 + i * 3, y, C - 76 + i * 2, 36, 30, h, cols[i + 3]!); y += h; }
  // A candle in a brass dish.
  post(g, C + 66, DESK, C - 20, 2, () => 12, () => Block.Gold);
  post(g, C + 66, DESK + 2, C - 20, 30, (k) => 5 + (k < 3 ? 1.4 - k * 0.4 : 0), () => Block.WoolWhite);
  orb(g, C + 66, DESK + 37, C - 20, 3.4, (_x, yy) => (yy > -1 ? Block.Glowstone : Block.WoolOrange));
  // The ink pot and its quill.
  post(g, C - 20, DESK, C - 74, 13, (k) => (k > 9 ? 5 : 9 - Math.max(0, k - 6) * 1.2), (k, _a, d) => (k > 9 && d < 3.6 ? 0 : k > 11 ? Block.Gold : Block.WoolBlack));
  sweep(g, [[C - 20, DESK + 8, C - 74], [C - 26, DESK + 26, C - 76], [C - 36, DESK + 48, C - 80]], (t) => 0.8 + Math.sin(t * Math.PI) * 3 * (t > 0.35 ? 1 : 0.2), Block.WoolWhite);
  // Shelves of books far behind.
  for (let s = 0; s < 4; s++) {
    const sy = DESK + 14 + s * 20;
    box(g, C - 116, sy, C - 112, C + 116, sy + 1, C - 104, Block.SpruceLog);
    let x = C - 114;
    for (let i = 0; x < C + 110; i++) {
      const wd = 3 + Math.floor(hash2(i, s, 1431) * 4), h = 11 + Math.floor(hash2(s, i, 1432) * 6), b = cols[Math.floor(hash2(i, s, 1433) * 6)]!;
      if (hash2(i, s, 1434) > 0.1) for (let a = 0; a < wd - 1; a++) for (let k = 2; k < h; k++) twin(g, x + a, sy + k, C - 105, k === 4 || k === h - 3 ? Block.Gold : b);
      x += wd;
    }
  }
  return done();
}
