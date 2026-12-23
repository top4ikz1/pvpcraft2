/**
 * Sugar Rush (candy land), medium special arena, 2026-12-23 (owner: "make others that u already made like special like the
 * cake the chess the dinasaur ribs etc like that").
 *
 * An iced cookie floating in a pink sky, 58 x 74 in a 96 x 96 world; spawns 42 apart. A doughnut lies on the middle: jump
 * up on its icing or fight in the hole. A chocolate path runs from spawn to spawn between candy canes; each half has
 * gumdrops, lollipops, a fallen ice cream, a stack of chocolate, a wafer and a doughnut standing up that you run through.
 */
import { Block, World, type Backdrop, type MapDef } from '../world.ts';
import { hash2 } from '../../util/rng.ts';
import { arena, box, scenery, topOf, twin, vnoise, type Grid } from '../mapkit.ts';
import { lay, onLine, oval, ring, terrain, type Terrain } from './openkit.ts';
import { hoop, orb, post } from './funkit.ts';
import { sweep } from './propkit.ts';

const S = 96, HEIGHT = 48, G = 22, C = S / 2, SPAWN_Z = C - 21;
const SPRINKLES = [Block.WoolRed, Block.WoolSky, Block.WoolYellow, Block.WoolGreen, Block.WoolWhite, Block.WoolPurple];

function cookie(): Terrain {
  return terrain({
    S, seed: 1351, spawn: [C, SPAWN_Z],
    shape: oval(S, 29, 37, 2.4, 0.2, 1352),
    hills: [{ x: C - 20, z: C - 20, r: 9, rz: 10, h: 2, flat: 0.4 }, { x: C + 22, z: C - 6, r: 8, rz: 9, h: 1, flat: 0.5 }],
  });
}

/** Icing on a doughnut: sprinkles on the upper part, dough below. */
const dough = (icing: number, seed: number) => (a: number, up: number) => (up < -0.4 ? Block.Bread : hash2(Math.floor(a * 9 + 40), Math.floor(up * 4 + 20), seed) < 0.13 ? SPRINKLES[Math.floor(hash2(Math.floor(a * 9), seed, 1353) * 6)]! : icing);

function cane(g: Grid, x: number, y: number, z: number, h: number, lean: 1 | -1): void {
  const at = (k: number) => (Math.floor(k / 1.6) % 2 ? Block.WoolRed : Block.WoolWhite);
  for (let k = 0; k < h; k++) box(g, x, y + k, z, x + 1, y + k, z + 1, at(k));
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * (1 - i / 10) , cx = x + (lean > 0 ? 3 : -3) , u = Math.round(Math.cos(a) * 3 * lean), v = Math.round(Math.sin(a) * 3);
    box(g, cx + u, y + h - 1 + v, z, cx + u + 1, y + h - 1 + v, z + 1, at(h + i * 0.9));
  }
}

/** A lollipop: a white stick and a round swirl of two colours, one block thick with a rim. */
function lolly(g: Grid, x: number, y: number, z: number, h: number, r: number, c1: number, c2: number): void {
  for (let k = 0; k < h; k++) twin(g, x, y + k, z, Block.WoolWhite);
  for (let u = -Math.ceil(r); u <= r; u++) for (let v = -Math.ceil(r); v <= r; v++) {
    const d = Math.hypot(u, v);
    if (d >= r) continue;
    const s = Math.floor(((Math.atan2(v, u) / (Math.PI * 2)) * 3 + d * 0.3 + 10) * 2) % 2;
    for (const t of [0, 1]) twin(g, x + u, y + h + Math.floor(r) + v - 1, z + t, s ? c1 : c2);
  }
}

export function sugarRush(): MapDef {
  const w = new World(S, HEIGHT, S);
  const g = arena(w);
  const t = cookie();
  const at = (x: number, z: number) => topOf(g, x, z, G + 5);
  const bottom = (x: number, z: number) => Math.floor(G - 3 - 9 * Math.pow(Math.max(0, 1 - t.edge(x, z)), 0.6) * (0.6 + 0.6 * vnoise(x, z, 4, 1354)));
  lay(g, t, G, bottom, (x, y, z, k) => {
    if (k === 0) {
      if (ring(x, z, C, SPAWN_Z, 0, 3.4)) return ring(x, z, C, SPAWN_Z, 1.4, 2.4) ? Block.Candy : Block.WoolWhite;
      if (onLine(x, z, [[C, SPAWN_Z], [C + 6, C - 13], [C + 8, C - 6]], 1.9, 0.4, 1355) || ring(x, z, C, C, 8.6, 10.6)) return Block.Chocolate;
      if (t.rim(x, z)) return Block.Icing;
      return vnoise(x, z, 7, 1356) > 0.72 ? Block.WoolWhite : Block.Icing;
    }
    return k > 6 && vnoise(x + y, z, 3, 1357) > 0.7 ? Block.Chocolate : Block.Cookie;
  });
  // The doughnut on the middle, two blocks up; its hole is open ground.
  hoop(g, C, G + 1.4, C, 5.6, 2.3, 'y', (a, up) => (up < 0.2 ? Block.Bread : hash2(Math.floor(((a + Math.PI) % Math.PI) * 9), Math.floor(up * 3), 1358) < 0.2 ? SPRINKLES[Math.floor(((a + Math.PI) % Math.PI) * 7) % 6]! : Block.WoolPink), G + 1);
  for (const [dx, dz] of [[-9, -3], [-9, -2]] as const) twin(g, C + dx, G + 1, C + dz, Block.Chocolate);
  // Candy canes along the way, lollipops at the rim.
  cane(g, C - 9, at(C - 9, C - 17) + 1, C - 17, 9, -1);
  cane(g, C + 11, at(C + 11, C - 17) + 1, C - 18, 9, 1);
  lolly(g, C - 9, at(C - 9, C - 30) + 1, C - 30, 7, 4.6, Block.WoolRed, Block.WoolYellow);
  lolly(g, C + 23, at(C + 23, C - 12) + 1, C - 13, 6, 4.1, Block.WoolSky, Block.WoolWhite);
  lolly(g, C + 7, at(C + 7, C - 33) + 1, C - 33, 5, 3.6, Block.WoolPurple, Block.WoolPink);
  // Gumdrops with sugar on them.
  for (const [x, z, r, c] of [[C - 21, C - 6, 4.2, Block.WoolGreen], [C - 14, C - 10, 2.6, Block.WoolOrange], [C + 17, C - 23, 3.6, Block.WoolPurple], [C - 24, C - 14, 2.4, Block.WoolYellow]] as const) {
    const y = at(x, z) + 1;
    orb(g, x, y - 0.4, z, r, (a, b, c2) => (hash2(Math.floor(a * 5 + 40 + b * 9), Math.floor(c2 * 5 + 40), 1359) < 0.12 ? Block.WoolWhite : c), y);
  }
  // A doughnut standing on its edge: run through it.
  hoop(g, C - 18, at(C - 18, C - 22) + 5.2, C - 22, 4.4, 1.9, 'z', dough(Block.Chocolate, 1360), at(C - 18, C - 22) + 1);
  // An ice cream that fell on its side: a waffle cone and three scoops.
  const iy = at(C + 19, C - 3) + 1;
  for (let i = 0; i < 11; i++) {
    const r = 0.6 + i * 0.28;
    orb(g, C + 26 - i, iy + 1.6 + i * 0.12, C - 2.5, r, (a, b, c2) => ((Math.floor(a + 20) + Math.floor(b + c2 + 20)) % 3 === 0 ? Block.Bread : Block.Cookie), iy);
  }
  orb(g, C + 13, iy + 2.6, C - 2.5, 3.4, () => Block.WoolWhite, iy);
  orb(g, C + 11, iy + 2.2, C - 6, 2.7, () => Block.Chocolate, iy);
  // Slabs of chocolate in a stack that climbs, and a wafer beside it.
  const cx = C + 13, cz = C - 31, cy = at(cx + 2, cz + 2) + 1;
  for (const [a, b, n, k] of [[0, 0, 8, 0], [1, 1, 6, 1], [2, 1, 5, 2]] as const) box(g, cx + a, cy + k, cz + b, cx + a + n - 1, cy + k, cz + b + 4, Block.Chocolate);
  sweep(g, [[C - 4, G + 2.2, C - 27], [C + 4.5, G + 2.2, C - 28.5]], () => 1.3, Block.Candy, false);
  // Loose sprinkles on the icing.
  for (let i = 0; i < 40; i++) {
    const x = Math.floor(C - 27 + hash2(i, 1, 1361) * 54), z = Math.floor(C - 34 + hash2(i, 2, 1362) * 32);
    if (!t.inside(x, z) || w.get(x, at(x, z), z) !== Block.Icing || Math.hypot(x - C, z - SPAWN_Z) < 6 || w.get(x, at(x, z) + 1, z)) continue;
    const along = hash2(i, 3, 1363) < 0.5;
    if (w.get(x + (along ? 1 : 0), at(x, z), z + (along ? 0 : 1)) === Block.Icing) for (const k of [0, 1]) twin(g, x + (along ? k : 0), at(x, z) , z + (along ? 0 : k), SPRINKLES[i % 6]!);
  }

  return {
    id: 'sugar_rush', name: 'Sugar Rush', theme: 'Candy land', world: w,
    spawns: [{ x: C, y: G + 1, z: SPAWN_Z, yaw: 0 }, { x: C, y: G + 1, z: S - SPAWN_Z, yaw: 180 }],
    view: { x: C - 36, y: G + 23, z: C - 39, yaw: 317, pitch: 27 },
    skyTop: 0x6fb4f2, skyHorizon: 0xffd0e6, fog: 0xffd6e8, voidY: G - 16, below: 'void',
    notes: {
      size: '96 x 96 blocks (the cookie 58 x 74)',
      hazards: 'The drop off the cookie on every side (out)',
      features: 'Open icing: a doughnut in the middle to jump on (+3) or fight inside, a chocolate path; on each half candy canes, lollipops, gumdrops, a fallen ice cream, a stack of chocolate (+3), a wafer and a standing doughnut to run through',
    },
    backdrop: candyScenery,
  };
}

/** Sweets drifting in clouds of candy floss. */
function candyScenery(): Backdrop {
  const { g, done } = scenery(S, 90, 90);
  for (let i = 0; i < 10; i++) {
    const a = ((i + 0.3 + hash2(i, 1, 1371) * 0.4) / 10) * Math.PI, r = 72 + hash2(i, 2, 1372) * 34;
    const x = C + Math.cos(a) * r, z = C - Math.sin(a) * r, y = 14 + hash2(i, 3, 1373) * 50;
    if (i % 3 === 0) hoop(g, x, y, z, 7, 3.2, i % 2 ? 'x' : 'z', dough(i % 2 ? Block.WoolPink : Block.Chocolate, 1374 + i));
    else if (i % 3 === 1) lolly(g, Math.floor(x), Math.floor(y) - 12, Math.floor(z), 12, 7.6, [Block.WoolRed, Block.WoolGreen, Block.WoolPurple][i % 3]!, Block.WoolWhite);
    else orb(g, x, y, z, 6, (a2, b, c) => (Math.floor((Math.atan2(c, a2) + Math.PI) * 2.6 + b * 0.35 + 9) % 2 ? Block.WoolRed : Block.WoolWhite));
    // Candy floss under it.
    for (let k = 0; k < 5; k++) orb(g, x + (hash2(i, k, 1375) - 0.5) * 16, y - 12 - hash2(k, i, 1376) * 3, z + (hash2(k, i, 1377) - 0.5) * 16, 4 + hash2(i + k, 5, 1378) * 3, () => (k % 2 ? Block.WoolWhite : Block.WoolPink));
  }
  return done();
}
