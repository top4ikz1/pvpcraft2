/**
 * Playroom (a child's room), large special arena, 2026-12-23 (owner: "make others ... special like the cake the chess").
 *
 * You are a toy on the floor of a playroom, inside a ring of building bricks 68 x 84 in a 128 x 128 world: nobody falls
 * out. Spawns 52 apart on a play mat with roads, a pond and houses drawn on it. In the middle a rainbow of stacking rings
 * climbs to +5. Each half has a wooden train on its track, letter blocks, a brick stair up to a platform (+5), a row of
 * dominoes, crayons and a teddy bear. The room is round it: a bed, shelves, a window.
 */
import { Block, World, type Backdrop, type MapDef } from '../world.ts';
import { hash2 } from '../../util/rng.ts';
import { arena, box, scenery, twin, type Grid } from '../mapkit.ts';
import { ring } from './openkit.ts';
import { orb, post, standing } from './funkit.ts';
import { sweep } from './propkit.ts';

const S = 128, HEIGHT = 44, G = 10, C = S / 2, SPAWN_Z = C - 26;
const IX = 32, IZ = 40; // half the floor inside the bricks
const BRICKS = [Block.BrickRed, Block.BrickYellow, Block.BrickBlue, Block.BrickGreen];

/** The play mat: roads, a pond, houses and trees seen from above. u, v from the middle; the same after a half turn. */
function mat(u: number, v: number): number {
  const m = Math.max(Math.abs(u) / 22, Math.abs(v) / 33);
  if (m >= 1) return 0;
  if (Math.abs(u) > 21 || Math.abs(v) > 32) return Math.floor(Math.abs(u) > 21 ? v + 100 : u + 100) % 4 < 2 ? Block.WoolRed : Block.WoolYellow;
  if (Math.abs(u) > 20 || Math.abs(v) > 31) return Block.WoolWhite;
  const e = Math.hypot(u / 15, v / 24), bend = u - 9 * Math.sin(v / 8.5), a = Math.atan2(v, u);
  const loop = Math.abs(e - 1) < 0.13, cross = Math.abs(bend) < 2.2 && e < 1;
  if (loop || cross) {
    if (loop && Math.abs(e - 1) < 0.022 && Math.floor((a + 10) * 9) % 2) return Block.WoolYellow;
    if (cross && !loop && Math.abs(bend) < 0.5 && Math.floor(Math.abs(v)) % 4 < 2) return Block.WoolWhite;
    return Block.WoolBlack;
  }
  // A pond, blue with a pale shore; houses as coloured squares with a darker roof line; round trees.
  const s = v < 0 ? 1 : -1, x = u * s, z = v * s;
  const pond = Math.hypot((x - 7) / 4.6, (z + 12) / 3.4);
  if (pond < 1) return Block.WoolSky;
  if (pond < 1.3) return Block.Sand;
  for (const [hx, hz, c] of [[-15, -28, Block.WoolRed], [17, -27, Block.WoolOrange], [-7, -13, Block.WoolPurple], [18, -4, Block.WoolPink]] as const) {
    if (Math.abs(x - hx) < 2.5 && Math.abs(z - hz) < 2.5) return Math.abs(x - hx) < 0.6 ? Block.WoolWhite : c;
  }
  for (const [tx, tz] of [[-17, -14], [-10, -22], [12, -18], [3, -29], [-18, -5], [-3, -7]] as const) if (Math.hypot(x - tx, z - tz) < 1.7) return Block.WoolGreen;
  return (Math.floor(u / 2 + 60) + Math.floor(v / 2 + 60)) % 2 ? Block.Turf : Block.TurfDark;
}

const LETTERS: Record<string, string[]> = {
  A: ['.#.', '#.#', '###', '#.#', '#.#'], B: ['##.', '#.#', '##.', '#.#', '##.'], C: ['.##', '#..', '#..', '#..', '.##'], P: ['##.', '#.#', '##.', '#..', '#..'],
  V: ['#.#', '#.#', '#.#', '.#.', '.#.'],
};
/** A wooden letter block, 7 a side: a coloured frame and a letter on every side. */
function letter(g: Grid, x: number, y: number, z: number, ch: string, col: number, ink: number): void {
  for (let a = 0; a < 7; a++) for (let b = 0; b < 7; b++) for (let k = 0; k < 7; k++) {
    const edges = [a, b, k].filter((v) => v === 0 || v === 6).length;
    if (edges) twin(g, x + a, y + k, z + b, edges > 1 ? col : Block.LightPlanks);
  }
  const c = { '#': ink };
  for (const d of [0, 6]) {
    standing(g, LETTERS[ch]!.map((r) => (d ? r : [...r].reverse().join(''))), x + 2, y + 1, z + d, 'x', c);
    standing(g, LETTERS[ch]!.map((r) => (d ? [...r].reverse().join('') : r)), x + d, y + 1, z + 2, 'z', c);
  }
}

/** One wagon of the train, 7 wide and `n` long, on black wheels. */
function wagon(g: Grid, x: number, y: number, z: number, n: number, col: number, load: number): void {
  for (const a of [-1, 7]) for (const b of [1, n - 3]) for (const [v, k] of [[0, 0], [1, 0], [0, 1], [1, 1], [0, 2], [1, 2], [-1, 1], [2, 1]] as const) twin(g, x + a, y + k, z + b + v, k === 1 && (v === 0 || v === 1) ? Block.WoolYellow : Block.WoolBlack);
  box(g, x, y + 1, z, x + 6, y + 2, z + n - 1, col);
  for (let a = 0; a < 7; a++) for (let b = 0; b < n; b++) if (a === 0 || a === 6 || b === 0 || b === n - 1) for (const k of [3, 4]) twin(g, x + a, y + k, z + b, k === 4 && (a + b) % 2 ? Block.LightPlanks : col);
  if (load) for (let a = 1; a < 6; a++) for (let b = 1; b < n - 1; b++) twin(g, x + a, y + 3 + (hash2(a, b + z, 1401) < 0.4 ? 1 : 0), z + b, load);
  twin(g, x + 3, y + 1, z + n, Block.Metal);
}

function engine(g: Grid, x: number, y: number, z: number): void {
  wagon(g, x, y, z, 12, Block.WoolGreen, 0);
  for (let b = 5; b < 12; b++) for (let a = 0; a < 7; a++) for (let k = 3; k < 9; k++) {
    const d = Math.hypot(a - 3, k - 4.6);
    if (d < 2.9) twin(g, x + a, y + k, z + b, b === 11 ? (d < 1.4 ? Block.WoolBlack : Block.Gold) : b === 8 ? Block.Gold : Block.WoolGreen);
  }
  // The cab with windows and a roof, the chimney, a bell and a cow-catcher.
  for (let k = 3; k < 10; k++) for (let a = 0; a < 7; a++) for (let b = 0; b < 5; b++) if (a === 0 || a === 6 || b === 0 || b === 4) twin(g, x + a, y + k, z + b, k > 5 && k < 9 && ((a > 1 && a < 5) || (b > 0 && b < 4)) ? Block.Air : Block.WoolRed);
  box(g, x - 1, y + 10, z - 1, x + 7, y + 10, z + 5, Block.WoolYellow);
  post(g, x + 3.5, y + 7, z + 9.5, 5, (k) => (k > 2 ? 2.2 : 1.3), (k) => (k > 2 ? Block.WoolBlack : Block.WoolRed));
  for (let a = 1; a < 6; a++) twin(g, x + a, y + 1, z + 12, Block.WoolYellow);
}

function teddy(g: Grid, x: number, y: number, z: number): void {
  const fur = () => Block.Dirt;
  orb(g, x, y + 4, z, 4.7, (a, b, c) => (c > 2.8 && Math.hypot(a, b) < 3 ? Block.Path : Block.Dirt), y);
  for (const s of [-1, 1]) {
    sweep(g, [[x + s * 2.6, y + 1.6, z + 2], [x + s * 4.4, y + 1.6, z + 7]], () => 1.75, Block.Dirt, false);
    orb(g, x + s * 4.4, y + 2, z + 8, 2, (_a, _b, c) => (c > 0.6 ? Block.Path : Block.Dirt), y);
    sweep(g, [[x + s * 3.8, y + 6.6, z + 0.5], [x + s * 6, y + 3.4, z + 2.6]], () => 1.4, Block.Dirt, false);
    orb(g, x + s * 3, y + 14.4, z, 1.9, (_a, _b, c) => (c > 0.4 ? Block.Path : Block.Dirt));
  }
  orb(g, x, y + 11, z, 4, fur);
  orb(g, x, y + 9.8, z + 3, 2.1, () => Block.Path);
  for (const s of [-1.6, 1.6]) twin(g, Math.floor(x + s), y + 12, Math.floor(z + 3.4), Block.WoolBlack);
  for (const s of [-1, 0]) twin(g, Math.floor(x) + s, y + 10, Math.floor(z + 5), Block.WoolBlack);
  // A bow tie.
  for (const [a, k] of [[-3, 1], [-3, 0], [-3, -1], [-2, 0], [-2, 1], [-2, -1], [-1, 0], [0, 0], [1, 0], [1, 1], [1, -1], [2, 0], [2, 1], [2, -1]] as const) twin(g, Math.floor(x) + a, y + 7 + k, Math.floor(z + 4), Block.WoolRed);
}

export function playroom(): MapDef {
  const w = new World(S, HEIGHT, S);
  const g = arena(w);
  for (let z = C - IZ - 2; z < C; z++) for (let x = C - IX - 2; x < C + IX + 2; x++) {
    const u = x + 0.5 - C, v = z + 0.5 - C;
    twin(g, x, G - 1, z, Block.SprucePlanks);
    twin(g, x, G, z, ring(x, z, C, SPAWN_Z, 0, 3.4) ? (ring(x, z, C, SPAWN_Z, 1.6, 2.6) ? Block.WoolWhite : Block.WoolBlue) : mat(u, v) || Block.LightPlanks);
    // The ring of building bricks, two thick and five high, laid like a wall.
    if (Math.abs(u) > IX || Math.abs(v) > IZ) for (let k = 1; k <= 5; k++) {
      const along = Math.abs(u) > IX ? Math.floor(v + 400) : Math.floor(u + 400);
      twin(g, x, G + k, z, BRICKS[Math.floor(hash2(Math.floor((along + (k % 2) * 2) / 4), k + (Math.abs(u) > IX ? 9 : 0), 1402) * 4)]!);
    }
  }
  // Stacking rings: a rainbow you can climb, with the peg on top.
  [Block.WoolRed, Block.WoolOrange, Block.WoolYellow, Block.WoolGreen, Block.WoolBlue].forEach((c, i) => post(g, C, G + 1 + i, C, 1, () => 6.9 - i * 1.2, () => c));
  post(g, C, G + 6, C, 2, () => 1.2, () => Block.LightPlanks);
  // The train on its track along one side.
  const tx = C - 28;
  for (let z = C - 39; z < C; z++) for (let a = 0; a < 7; a++) twin(g, tx + a, G, z, a === 1 || a === 5 ? Block.Metal : (z - C + 60) % 3 === 0 ? Block.SprucePlanks : Block.LightPlanks);
  engine(g, tx, G + 1, C - 17);
  wagon(g, tx, G + 1, C - 27, 9, Block.WoolBlue, Block.BrickYellow);
  wagon(g, tx, G + 1, C - 37, 9, Block.WoolYellow, Block.BrickRed);
  // Letter blocks: two on the floor, one across them.
  letter(g, C + 16, G + 1, C - 38, 'P', Block.WoolRed, Block.WoolBlue);
  letter(g, C + 24, G + 1, C - 37, 'V', Block.WoolBlue, Block.WoolRed);
  letter(g, C + 20, G + 8, C - 38, 'P', Block.WoolGreen, Block.WoolPurple);
  // Bricks piled up against them, so you can climb on top.
  for (let i = 0; i < 7; i++) box(g, C + 17, G + 1, C - 25 - i, C + 19, G + 1 + i, C - 25 - i, BRICKS[(i + 1) % 4]!);
  // A stair of building bricks up to a platform.
  const bx = C + 22, bz = C - 17;
  for (let i = 0; i < 5; i++) box(g, bx, G + 1, bz + i * 2, bx + 4, G + 1 + i, bz + i * 2 + 1, BRICKS[i % 4]!);
  box(g, bx, G + 1, bz + 10, bx + 4, G + 5, bz + 14, Block.BrickBlue);
  for (let b = 10; b < 15; b++) twin(g, bx + 4, G + 6, bz + b, Block.BrickRed);
  // Dominoes about to fall.
  for (let i = 0; i < 6; i++) {
    const x = C - 20 + i * 3, z = C - 36;
    box(g, x, G + 1, z, x, G + 7, z + 3, Block.WoolBlack);
    for (let b = 0; b < 4; b++) twin(g, x, G + 4, z + b, Block.WoolWhite);
    for (const [b, k] of [[0, 1], [3, 3], ...(i % 2 ? [[1, 2]] : []), [0, 7], [3, 5]] as [number, number][]) twin(g, x, G + k, z + b, Block.WoolWhite);
  }
  // Crayons on the floor.
  const crayon = (x0: number, z0: number, x1: number, z1: number, c: number) => {
    sweep(g, [[x0, G + 2, z0], [x1, G + 2, z1]], () => 1.25, c, false);
    const l = Math.hypot(x1 - x0, z1 - z0), ux = (x1 - x0) / l, uz = (z1 - z0) / l;
    sweep(g, [[x1 + ux, G + 2, z1 + uz], [x1 + ux * 2.5, G + 2, z1 + uz * 2.5]], () => 0.7, c, false);
    for (const t of [1, l - 2]) sweep(g, [[x0 + ux * t, G + 2, z0 + uz * t], [x0 + ux * (t + 0.4), G + 2, z0 + uz * (t + 0.4)]], () => 1.4, Block.WoolBlack, false);
  };
  crayon(C - 19, C - 25, C - 10, C - 17, Block.WoolOrange);
  crayon(C + 8, C - 20, C + 17, C - 17, Block.WoolPurple);
  crayon(C - 20, C - 8, C - 15, C + 1, Block.WoolGreen);
  teddy(g, C + 1, G + 1, C - 34);
  orb(g, C + 12, G + 3.6, C - 9, 2.9, (x, y, z) => (Math.abs(y) < 0.9 ? Block.WoolWhite : y > 0 ? Block.WoolRed : (x + z > 99 ? 0 : Block.WoolSky)), G + 1);

  return {
    id: 'playroom', name: 'Playroom', theme: "A child's room", world: w,
    spawns: [{ x: C, y: G + 1, z: SPAWN_Z, yaw: 0 }, { x: C, y: G + 1, z: S - SPAWN_Z, yaw: 180 }],
    view: { x: C + 38, y: G + 28, z: C - 44, yaw: 41, pitch: 30 },
    skyTop: 0x7fb6ee, skyHorizon: 0xfff0d8, fog: 0xf4e6cc, voidY: G - 6, below: 'void',
    notes: {
      size: '128 x 128 blocks (the floor inside the bricks 64 x 80)',
      hazards: 'None: a wall of building bricks, five high, keeps everybody in',
      features: 'A flat play mat with roads; a rainbow of stacking rings in the middle to climb (+5); on each half a wooden train, letter blocks with bricks piled up to their top (+7), a brick stair to a platform (+5), dominoes, crayons, a ball and a teddy bear',
    },
    indoors: true, backdrop: bedroom,
    plane: { y: G - 0.02, tile: 'light_planks', fill: 0xc9a66a },
  };
}

/** The room: striped paper, a window, a bed, a shelf with toys. */
function bedroom(): Backdrop {
  const { g, done } = scenery(S, 44, 92);
  const X = 100, Z = 92, H = 90;
  const wall = (a: number, y: number) => (y < G + 4 ? Block.WoolWhite : y > H - 6 ? Block.WoolYellow : hash2(Math.floor(a / 6), Math.floor(y / 6), 1411) < 0.12 ? Block.WoolYellow : ((a % 12) + 12) % 12 < 6 ? Block.WoolSky : Block.WoolWhite);
  for (let y = G; y < H; y++) {
    for (let x = C - X; x < C + X; x++) {
      const dx = Math.abs(x + 0.5 - C), win = y > 32 && y < 76 && dx < 28, bar = y < 35 || y > 73 || dx > 26 || dx < 1.2 || Math.abs(y - 54) < 1.2;
      if (!win || bar) twin(g, x, y, C - Z, win ? Block.WoolWhite : wall(x, y));
      if (y > 30 && y < 82 && dx >= 28 && dx < 38) twin(g, x, y, C - Z + 1, Math.floor(dx) % 3 ? Block.WoolRed : Block.WoolOrange); // curtains
    }
    for (let z = C - Z; z < C + Z; z++) twin(g, C - X, y, z, wall(z, y));
  }
  // The bed along one wall: legs, a mattress, a quilt in squares, a pillow and a board.
  const bx = C - X + 2;
  box(g, bx, G + 8, C - 30, bx + 29, G + 11, C + 26, Block.WoolWhite);
  box(g, bx, G + 5, C - 32, bx + 30, G + 7, C + 28, Block.LightPlanks);
  for (const z of [C - 32, C + 26]) box(g, bx + 28, G, z, bx + 30, G + 4, z + 2, Block.LightPlanks);
  for (let z = C - 14; z <= C + 27; z++) for (let x = bx; x <= bx + 30; x++) for (let k = x > bx + 28 ? 3 : 12; k <= 12; k++) twin(g, x, G + k, z, [Block.WoolRed, Block.WoolYellow, Block.WoolBlue, Block.WoolGreen][(Math.floor((x - bx) / 5) + Math.floor((z - C + 60) / 5) * 3) % 4]!);
  box(g, bx + 5, G + 12, C - 28, bx + 24, G + 14, C - 19, Block.WoolPink);
  for (const z of [C - 33, C + 28]) box(g, bx, G, z, bx + 30, G + (z < C ? 24 : 15), z, Block.LightPlanks);
  // A shelf over the bed with blocks and balls on it.
  box(g, bx, 58, C - 30, bx + 9, 59, C + 30, Block.LightPlanks);
  for (let i = 0; i < 8; i++) {
    const z = C - 26 + i * 7;
    if (i % 2) orb(g, bx + 4.5, 63.6, z, 3.4, () => [Block.WoolRed, Block.WoolGreen, Block.WoolPurple, Block.WoolOrange][i % 4]!);
    else box(g, bx + 1, 60, z - 3, bx + 7, 60 + 5 + (i % 3) * 3, z + 2, BRICKS[(i / 2) % 4]!);
  }
  return done();
}
