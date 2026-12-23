/**
 * Bath Time, for BedWars (stage 7, 2026-12-23, in place of section 18's Ember Isles: the owner had the lava maps deleted).
 *
 * Toy-sized in a giant's bathtub: every team lives on a yellow sponge with a rubber duck as big as a house, in a scarf of
 * its color. 132 x 132, the same for four teams, a quarter turn apart. Paper boats lie on the way to the middle, bars of
 * soap between two homes, and in the middle floats a hill of foam and bubbles with a gem spot on each side. The water is
 * out. Gaps of 7, 11 and 17 blocks to bridge.
 */
import { Block, World, type Backdrop, type MapDef } from '../world.ts';
import { hash2 } from '../../util/rng.ts';
import { arena, box, decorate, scenery, twin, vnoise, type Grid } from '../mapkit.ts';
import { orb, post } from './funkit.ts';
import { ball, disc, sweep } from './propkit.ts';
import { bases, dye } from './goalkit.ts';

const S = 132, HEIGHT = 58, G = 22, C = S / 2;
const HOME = C - 48, WATER = G - 4, TAU = Math.PI * 2;

/** A rubber duck sitting at (x, z), looking along +z, `k` times as big: round body, tail up, beak, eyes, a scarf. */
function duck(g: Grid, x: number, y: number, z: number, k: number, scarf: number): void {
  const Y = Block.Rubber;
  for (const [u, v, r] of [[0, 2.2, 3.7], [0, 0, 4.2], [0, -2.2, 3.7]] as const) orb(g, x + u * k, y + 3 * k, z + v * k, r * k, () => Y, y);
  sweep(g, [[x, y + 4 * k, z - 4.5 * k], [x, y + 5.2 * k, z - 6.4 * k], [x, y + 7 * k, z - 7.2 * k]], (t) => (2 - t * 1.4) * k, Y);
  // Wings, a little lighter at the edge.
  for (const s of [-1, 1]) for (const [v, h, r] of [[0.6, 3.6, 1.9], [-1.2, 4, 1.7], [-2.8, 4.6, 1.2]] as const) orb(g, x + s * 3.7 * k, y + h * k, z + v * k, r * k, () => Y);
  orb(g, x, y + 9.4 * k, z + 2.6 * k, 3.1 * k, () => Y);
  post(g, x, y + 6.4 * k, z + 2.2 * k, Math.max(1, Math.round(1.3 * k)), () => 3 * k, () => scarf);
  sweep(g, [[x + 2.4 * k, y + 6.4 * k, z + 4 * k], [x + 3 * k, y + 4.4 * k, z + 5 * k]], () => 0.9 * k, scarf, false);
  for (let a = Math.round(-1.6 * k); a < Math.round(1.6 * k); a++) for (let b = 0; b < Math.round(2.4 * k); b++) for (const h of [8.2, 9]) twin(g, Math.floor(x + a), Math.floor(y + h * k), Math.floor(z + (5.2 + 0.2) * k + b - (h > 8.5 ? 0.3 : 0)), Block.WoolOrange);
  for (const s of [-1, 1]) {
    ball(g, x + s * 1.7 * k, y + 10.4 * k, z + 5 * k, 0.75 * k, Block.WoolBlack);
    if (k > 1) twin(g, Math.floor(x + s * 1.7 * k), Math.floor(y + 11 * k), Math.floor(z + 5.6 * k), Block.WoolWhite);
  }
}

/** A clear bubble with a glint. */
const bubble = (g: Grid, x: number, y: number, z: number, r: number) => orb(g, x, y, z, r, (a, b, c) => (Math.hypot(a, b, c) < r - 1.05 ? 0 : Block.ClearGlass));

/** A boat folded from paper, its bow towards +z; you can stand in it. */
function paperBoat(g: Grid, x: number, z: number): void {
  for (let v = -5; v <= 5; v++) {
    const half = Math.max(0, 3.2 - Math.max(0, Math.abs(v) - 1.5) * 0.85);
    for (let u = -4; u < 4; u++) {
      const a = Math.abs(u + 0.5);
      if (a > half) continue;
      for (let y = WATER - 1; y <= G; y++) twin(g, x + u, y, z + v, y === WATER + 1 ? Block.WoolBlue : Block.Paper);
      if (a > half - 1 && Math.abs(v) > 3) twin(g, x + u, G + 1, z + v, Block.Paper);
    }
  }
  for (const v of [-5, 5]) twin(g, x - 1, G + 2, z + v, Block.Paper);
}

export function bathTime(): MapDef {
  const w = new World(S, HEIGHT, S), g = arena(w, true);
  // ------------------------------------------------------------------ a home: the sponge and its duck
  for (let x = C - 13; x < C + 13; x++) for (let z = HOME - 12; z < HOME + 12; z++) {
    const u = Math.abs(x + 0.5 - C) / 11.5, v = Math.abs(z + 0.5 - HOME) / 10.8, e = Math.pow(u ** 4 + v ** 4, 0.25);
    if (e > 1) continue;
    for (let y = WATER - 2; y <= G; y++) {
      const hole = (e > 0.9 || y < G) && hash2(x * 3 + y, z, 2401) < 0.13;
      if (hole && e > 0.9 && y < G) continue;
      twin(g, x, y, z, y === G && Math.hypot(x + 0.5 - C, z + 0.5 - (HOME + 2)) < 3.7 ? ((x + z) % 2 ? Block.WhiteTile : Block.WoolSky) : y <= WATER ? Block.WoolGreen : hash2(x, z + y, 2402) < 0.12 ? Block.WoolYellow : Block.Cheese);
    }
  }
  duck(g, C, G + 1, HOME - 6.5, 0.78, Block.WoolBlue);
  // Building blocks, a bottle of shampoo and a flannel in the team's color.
  for (const [x, y, z, b] of [[C + 8, 1, HOME - 2, Block.BrickBlue], [C + 9, 1, HOME - 2, Block.BrickBlue], [C + 8, 2, HOME - 2, Block.BrickBlue], [C + 8, 1, HOME + 6, Block.BrickBlue]] as const) twin(g, x, G + y, z, b);
  post(g, C - 8, G + 1, HOME + 6, 5, (k) => (k < 4 ? 1.6 : 0.9), (k) => (k === 1 || k === 2 ? Block.WoolBlue : k === 4 ? Block.WoolBlack : Block.WoolPink));
  for (let u = 0; u < 4; u++) for (let v = 0; v < 5; v++) twin(g, C - 11 + u, G, HOME - 4 + v, v % 4 === 0 ? Block.WoolWhite : Block.WoolBlue);
  for (let u = -2; u < 2; u++) twin(g, C + u, G, HOME + 10, Block.WoolBlue);

  // ------------------------------------------------------------------ on the way: paper boats; between two homes: soap
  paperBoat(g, C, C - 25);
  const sx = C + 32, sz = C - 32;
  for (let u = -8; u < 8; u++) for (let v = -5; v < 5; v++) {
    // Along the way from one home to the next.
    const x = Math.floor(sx + (u + 0.5) * 0.707 - (v + 0.5) * 0.707), z = Math.floor(sz + (u + 0.5) * 0.707 + (v + 0.5) * 0.707);
    for (const [a, b] of [[0, 0], [1, 0], [0, 1]] as const) {
      const p = ((x + a + 0.5 - sx) + (z + b + 0.5 - sz)) * 0.707, q = ((z + b + 0.5 - sz) - (x + a + 0.5 - sx)) * 0.707, e = (Math.abs(p) / 8) ** 5 + (Math.abs(q) / 4.8) ** 5;
      if (e > 1) continue;
      for (let y = WATER - 1; y <= G; y++) twin(g, x + a, y, z + b, y === G && (Math.abs(p) / 6) ** 5 + (Math.abs(q) / 3) ** 5 > 0.7 && (Math.abs(p) / 6) ** 5 + (Math.abs(q) / 3) ** 5 < 1.9 ? Block.WoolWhite : Block.WoolPink);
    }
  }
  bubble(g, sx + 3.5, G + 2.6, sz + 3.5, 2.2);
  bubble(g, sx - 4.5, G + 5.5, sz - 3, 1.7);
  ball(g, sx - 4, G + 1.2, sz - 3, 1.3, Block.Foam);

  // ------------------------------------------------------------------ the middle: a hill of foam and bubbles
  const lump = (x: number, z: number) => vnoise(Math.abs(x + 0.5 - C) + Math.abs(z + 0.5 - C), Math.abs(Math.abs(x + 0.5 - C) - Math.abs(z + 0.5 - C)), 2.6, 2403);
  disc(C, C, 15, (x, z, d) => {
    if (d > 14.6 - lump(x, z) * 2.4) return;
    const top = G + (d < 5.4 ? Math.round((5.4 - d) * 0.9) : 0);
    for (let y = WATER - 2; y <= top; y++) twin(g, x, y, z, y === G && d < 13 && d > 5.4 && (Math.floor(d) % 3 === 0) ? Block.WoolSky : Block.Foam);
  });
  bubble(g, C, G + 9, C, 5.2);
  bubble(g, C + 5.5, G + 6.4, C - 4.5, 2.6);
  bubble(g, C - 3, G + 14.5, C - 3, 2);
  bubble(g, C + 7, G + 11.5, C + 1, 1.7);
  const gz = C - 9.5;
  for (let u = -2; u < 2; u++) for (let v = -2; v < 2; v++) twin(g, C + u, G, Math.floor(gz) + v + 1, u === -2 || u === 1 || v === -2 || v === 1 ? Block.Gold : Block.WhiteTile);
  for (const u of [-5, 4]) ball(g, C + u + 0.5, G + 1.4, gz + 1.5, 1.5, Block.Foam);
  // Loose bubbles over the water.
  for (const [x, y, z, r] of [[C + 14, G + 8, C - 40, 1.8], [C - 17, G + 12, C - 30, 2.3], [C - 9, G + 16, C - 36, 1.5]] as const) bubble(g, x, y, z, r);
  dye(w, true);

  const y = G + 1, spawns = [[-5.5, 0.5], [5.5, 0.5], [-3.5, 5.5]].map(([u, v]) => ({ x: C + u!, y, z: HOME + v!, yaw: 0 })), mid = Math.floor(gz) + 1;
  return {
    id: 'bath_time', name: 'Bath Time', theme: "A giant's bathtub", world: w,
    spawns: [{ x: C, y, z: C - 25, yaw: 0 }, { x: C, y, z: C + 25, yaw: 180 }],
    bases: bases(S, true, { spawns, bed: { x: C, y, z: HOME + 2, dx: 0, dz: -1 } }),
    gems: [[C, mid], [S - mid, C], [C, S - mid], [mid, C]].map(([x, z]) => ({ x: x!, y, z: z! })),
    view: { x: C + 54, y: G + 38, z: C - 62, yaw: 41, pitch: 28 },
    skyTop: 0x86c6ee, skyHorizon: 0xeaf7fb, fog: 0xdcf0f6, voidY: WATER - 2, below: 'void',
    notes: {
      size: '132 x 132 blocks; a home sponge 23 x 21, 48 from the middle',
      hazards: 'The bath water (out)',
      features: 'For each of four teams a yellow sponge with a rubber duck 11 blocks high in a scarf of its color, the bed on a tiled floor before it. A paper boat on the way in, a bar of soap between each two homes, a hill of foam and bubbles in the middle with a gem spot on each side. Gaps of 7, 11 and 17 blocks to bridge',
      pads: 'none: you build your own way',
    },
    backdrop: bathroom,
    plane: { y: WATER + 0.8, tile: 'water', fill: 0x5fb8dd },
  };
}

/** The tub's rim all round, the tap at one end, bottles on the edge, and the tiled wall behind. */
function bathroom(): Backdrop {
  const { g, done } = scenery(S, 74, 104);
  const R = 92, TOP = G + 22;
  for (let x = C - R - 14; x <= C + R + 14; x++) for (let z = C - R - 14; z < C; z++) {
    const e = Math.pow((Math.abs(x + 0.5 - C) / R) ** 5 + (Math.abs(z + 0.5 - C) / R) ** 5, 0.2);
    if (e < 1) continue;
    // White enamel, curling out over the top.
    if (e < 1.045) for (let y = WATER - 3; y < TOP; y++) twin(g, x, y, z, y === WATER + 1 ? Block.WoolSky : Block.WoolWhite);
    if (e < 1.1) for (let k = 0; k < 3; k++) twin(g, x, TOP + k - (e > 1.08 ? 1 : 0), z, Block.WoolWhite);
  }
  // Tiled walls with a blue band at two sides.
  for (let x = C - R - 14; x <= C + R + 13; x++) for (let y = TOP - 2; y < 102; y++) {
    const band = y > TOP + 30 && y < TOP + 35, d = C - R - 13;
    twin(g, x, y, d, band ? ((x + y) % 2 ? Block.WoolBlue : Block.WoolSky) : (x >> 3) % 2 === (y >> 3) % 2 ? Block.WhiteTile : Block.WoolWhite);
  }
  // The tap: a thick bent pipe, two handles (one hot, one cold), water running down.
  const tz = C - R - 4;
  sweep(g, [[C, TOP + 2, tz], [C, TOP + 24, tz], [C, TOP + 32, tz + 10], [C, TOP + 24, tz + 20], [C, TOP + 18, tz + 21]], () => 4.2, Block.Metal);
  for (const [u, col] of [[-22, Block.WoolRed], [22, Block.WoolBlue]] as const) {
    post(g, C + u, TOP + 2, tz, 9, (k) => (k < 6 ? 3 : 6), (k, a) => (k < 6 ? Block.Metal : Math.abs(Math.sin(a * 2)) > 0.5 || k === 6 ? Block.WhiteTile : 0));
    post(g, C + u, TOP + 11, tz, 1, () => 3, () => col);
  }
  for (let y = WATER; y < TOP + 16; y++) for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) if (Math.hypot(a, b) < 2.4) decorate(g, C + a, y, tz + 21 + b, Block.Water);
  // Bottles and a bigger duck sit on the edge.
  for (const [x, z, h, r, a, b] of [[C - 58, C - R - 3, 26, 7, Block.WoolGreen, Block.WoolWhite], [C + 54, C - R - 3, 32, 6, Block.WoolPurple, Block.WoolYellow], [C + 70, C - R - 3, 20, 8, Block.WoolOrange, Block.WoolWhite], [C - R - 3, C - 48, 28, 7, Block.WoolPink, Block.WoolWhite], [C + R + 3, C - 56, 24, 7, Block.WoolSky, Block.WoolBlue]] as const) {
    post(g, x, TOP + 2, z, h, (k) => (k > h - 4 ? r * 0.7 : r), (k) => (k > h * 0.25 && k < h * 0.65 ? b : a));
    post(g, x, TOP + 2 + h, z, 7, () => r * 0.4, () => Block.WhiteTile);
  }
  duck(g, C - 84, TOP + 3, C - 78, 2.1, Block.WoolRed);
  // Heaps of foam along the rim, bubbles over them.
  for (let i = 0; i < 46; i++) {
    const a = hash2(i, 1, 2410) * Math.PI, d = 82 + hash2(i, 2, 2411) * 9, x = C + Math.cos(a) * d, z = C - Math.sin(a) * d, r = 2.5 + hash2(i, 3, 2412) * 4;
    orb(g, x, WATER + 1, z, r, (_x, y) => (y < 0 ? 0 : Block.Foam), WATER);
    if (i % 3 === 0) bubble(g, x, WATER + 12 + hash2(i, 4, 2413) * 26, z, 1.8 + hash2(i, 5, 2414) * 2);
  }
  return done();
}
