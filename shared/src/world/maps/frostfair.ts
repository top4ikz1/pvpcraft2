/**
 * Frost Fair (a winter fair), medium open arena, 2026-12-23 (owner: "make some that are like open and yk detailed fun").
 *
 * A fair on a snowy hilltop, 60 x 76 in a 96 x 96 world; spawns 44 apart. In the middle a round frozen pond, swept clean in
 * swirls, with an ice horse at each end. Round it each half has two striped tents open on every side, a snowman, an igloo
 * to run through, a sledge with presents, strings of lamps and a great decorated fir at the rim. Past the edge is a drop
 * to the snowy forest.
 */
import { Block, World, type Backdrop, type MapDef } from '../world.ts';
import { hash2 } from '../../util/rng.ts';
import { arena, box, mountain, scenery, spruce, topOf, twin, vnoise, type Grid } from '../mapkit.ts';
import { lay, oval, ring, terrain, type Terrain } from './openkit.ts';
import { orb, post } from './funkit.ts';
import { chessPiece } from './propkit.ts';

const S = 96, HEIGHT = 52, G = 22, C = S / 2, SPAWN_Z = C - 22, LOW = 9;
const POND = 11.5;

function fair(): Terrain {
  return terrain({
    S, seed: 1321, spawn: [C, SPAWN_Z],
    shape: oval(S, 30, 38, 2.8, 0.14, 1322),
    hills: [{ x: C - 21, z: C - 24, r: 10, rz: 9, h: 2, flat: 0.4 }, { x: C + 24, z: C - 9, r: 7, rz: 8, h: 1, flat: 0.5 }],
  });
}

/** A tent: four poles, a striped roof in steps, a counter on one side. Open below, so you can fight through it. */
function tent(g: Grid, x: number, y: number, z: number, col: number): void {
  for (const a of [0, 6]) for (const b of [0, 6]) box(g, x + a, y, z + b, x + a, y + 3, z + b, Block.SpruceLog);
  for (let k = 0; k < 4; k++) for (let a = k - 1; a <= 7 - k; a++) for (let b = k - 1; b <= 7 - k; b++) {
    const edge = a === k - 1 || a === 7 - k || b === k - 1 || b === 7 - k;
    if (edge || k === 3) twin(g, x + a, y + 4 + k, z + b, (Math.abs(a - 3) < Math.abs(b - 3) ? a : b) % 2 ? col : Block.WoolWhite);
  }
  for (let a = -1; a <= 7; a++) for (const b of [-1, 7]) if ((a + 9) % 2) { twin(g, x + a, y + 3, z + b, col); twin(g, x + b, y + 3, z + a, col); }
  twin(g, x + 3, y + 8, z + 3, Block.Gold);
  box(g, x + 1, y, z + 5, x + 5, y, z + 5, Block.LightPlanks);
}

function snowman(g: Grid, x: number, y: number, z: number): void {
  orb(g, x, y + 1.7, z, 2.6, () => Block.Snow, y);
  orb(g, x, y + 5, z, 1.95, () => Block.Snow);
  orb(g, x, y + 7.6, z, 1.5, () => Block.Snow);
  // Eyes and a carrot towards the pond, a scarf, a hat.
  for (const u of [-1, 0]) twin(g, x + u, y + 8, z + 1, Block.WoolBlack);
  for (let k = 1; k <= 3; k++) twin(g, x - (k > 2 ? 1 : 0), y + 7, z + k, Block.WoolOrange);
  post(g, x, y + 6, z, 1, () => 1.9, () => Block.WoolRed);
  post(g, x, y + 9, z, 1, () => 2.1, () => Block.WoolBlack);
  post(g, x, y + 10, z, 2, () => 1.4, (k) => (k ? Block.WoolBlack : Block.WoolRed));
}

export function frostFair(): MapDef {
  const w = new World(S, HEIGHT, S);
  const g = arena(w);
  const t = fair();
  const at = (x: number, z: number) => topOf(g, x, z, G + 5);
  lay(g, t, G, () => LOW - 1, (x, y, z, k) => {
    if (k === 0) {
      const d = Math.hypot(x + 0.5 - C, z + 0.5 - C);
      if (d < POND) {
        // The skaters' swirls: bright curves on dark ice.
        const a = Math.atan2(z + 0.5 - C, x + 0.5 - C), swirl = ((a * 2) / Math.PI + d * 0.34) % 1;
        return (swirl + 1) % 1 < 0.14 ? Block.WhiteTile : d > POND - 1.2 ? Block.PackedIce : Block.Ice;
      }
      if (d < POND + 1.1) return Block.StoneBricks;
      if (ring(x, z, C, SPAWN_Z, 0, 3.3)) return ring(x, z, C, SPAWN_Z, 2.3, 3.3) ? Block.WoolRed : Block.WoolWhite;
      // Trodden paths to the pond and past the tents.
      const px = Math.abs(x + 0.5 - C + (z - C + 12) * 0.12);
      if (px < 2 && z < C - 10) return hash2(x, z, 1323) < 0.3 ? Block.Gravel : Block.Path;
      return Block.Snow;
    }
    if (k < 3) return Block.Dirt;
    return vnoise(x + y, z - y, 5, 1324) > 0.72 ? Block.PackedIce : Block.Stone;
  });
  chessPiece(g, 'knight', C - 6, G, C - 5, Block.BlueIce, Block.PackedIce, 1, -1);
  tent(g, C - 19, at(C - 16, C - 13) + 1, C - 16, Block.WoolRed);
  tent(g, C + 12, at(C + 15, C - 22) + 1, C - 26, Block.WoolBlue);
  // On the counters: cups, a cake, sweets.
  for (const [x, z, b] of [[C - 17, C - 11, Block.Icing], [C - 15, C - 11, Block.Candy], [C + 14, C - 21, Block.Cookie], [C + 16, C - 21, Block.Chocolate]] as const) twin(g, x, at(x, z) + 1, z, b);
  snowman(g, C + 13, at(C + 13, C - 11) + 1, C - 11);
  // The igloo: rings of snow blocks with a way in on two sides.
  const ix = C - 20, iz = C - 25, iy = at(ix, iz) + 1;
  orb(g, ix, iy, iz, 5.2, (x, y, z) => (Math.hypot(x, y, z) < 4 || (Math.abs(x) < 1.4 && y < 2.4) || (Math.abs(z) < 1.4 && y < 2.4 && x > 0) ? 0 : (Math.floor(y + 20) + Math.floor(Math.atan2(z, x) * 3 + 20)) % 2 ? Block.Snow : Block.PackedIce), iy);
  // A sledge with presents.
  const sx = C + 5, sz = C - 31, sy = G + 1;
  for (const x of [sx, sx + 4]) for (let k = 0; k < 8; k++) twin(g, x, sy + (k > 6 ? 1 : 0), sz + k, Block.Metal);
  box(g, sx, sy + 1, sz, sx + 4, sy + 1, sz + 5, Block.RedPlanks);
  for (const [a, b, h, c, r] of [[0, 0, 2, Block.WoolGreen, Block.WoolRed], [2, 1, 3, Block.WoolYellow, Block.WoolBlue], [0, 3, 1, Block.WoolPurple, Block.WoolWhite], [3, 4, 2, Block.WoolSky, Block.WoolRed]] as const) {
    for (let k = 0; k < h; k++) for (let u = 0; u < 2; u++) for (let v = 0; v < 2; v++) twin(g, sx + a + u, sy + 2 + k, sz + b + v, (u + v + k) % 2 ? c : k === h - 1 ? r : c);
  }
  // The great fir at the rim: baubles, a string of lamps and a star.
  const fx = C + 24, fz = C - 8, fy = at(fx, fz) + 1;
  post(g, fx, fy, fz, 3, () => 1.3, () => Block.SpruceLog);
  post(g, fx, fy + 3, fz, 17, (k) => Math.max(0.8, 5.6 - Math.floor(k / 4) * 1.15 - (k % 4) * 0.62), (k, a, d) => {
    const rim = d > 5 - Math.floor(k / 4) * 1.15 - (k % 4) * 0.62;
    if (!rim) return Block.SpruceLeaves;
    const v = Math.floor((a + Math.PI) * 2.6 + k * 1.7);
    return v % 7 === 0 ? Block.Lamp : v % 7 === 3 ? Block.WoolRed : v % 7 === 5 ? Block.Gold : k % 4 === 0 && v % 2 ? Block.Snow : Block.SpruceLeaves;
  });
  for (const [u, k] of [[0, 20], [0, 21], [0, 22], [1, 21], [-1, 21]] as const) twin(g, fx + u, fy + k, fz, Block.Glowstone);
  // Lamp posts round the pond with strings between them.
  const lamps = [[C - 14, C - 6], [C - 8, C - 13], [C + 7, C - 13], [C + 13, C - 6]] as const;
  for (const [x, z] of lamps) {
    const y = at(x, z);
    box(g, x, y + 1, z, x, y + 4, z, Block.SpruceLog);
    twin(g, x, y + 5, z, Block.Lamp);
    twin(g, x, y + 6, z, Block.Snow);
  }
  for (const [x, z, h] of [[C - 27, C - 13, 9], [C - 6, C - 34, 8], [C + 21, C - 27, 9]] as const) spruce(g, x, at(x, z) + 1, z, h, true, 1325 + h);

  return {
    id: 'frost_fair', name: 'Frost Fair', theme: 'Winter fair', world: w,
    spawns: [{ x: C, y: G + 1, z: SPAWN_Z, yaw: 0 }, { x: C, y: G + 1, z: S - SPAWN_Z, yaw: 180 }],
    view: { x: C + 37, y: G + 23, z: C - 39, yaw: 43, pitch: 27 },
    skyTop: 0x5f9be0, skyHorizon: 0xeaf2fb, fog: 0xdfe9f5, voidY: G - 10, below: 'void',
    notes: {
      size: '96 x 96 blocks (the hilltop 60 x 76)',
      hazards: 'The drop to the forest on every side (out); the frozen pond is slippery',
      features: 'Open snow round a frozen pond 23 wide with two ice horses on it; on each half two striped tents open on all sides, a snowman, an igloo with two ways in on a rise (+2), a sledge with presents, lamp posts and a great decorated fir at the rim',
    },
    backdrop: winterScenery,
    plane: { y: LOW + 0.9, tile: 'snow', fill: 0xe8eef4 },
  };
}

function winterScenery(): Backdrop {
  const { g, done } = scenery(S, 100, 74);
  for (const [x, z, R, p] of [[C - 88, C - 30, 32, 48], [C + 88, C - 52, 34, 54], [C - 36, C - 102, 32, 44], [C + 36, C - 108, 30, 50]] as const) mountain(g, x, z, R, LOW + p, LOW - 1, 1331 + R + p, 74, (_x, y, _z, under) => (under < 2 ? Block.Snow : y > LOW + 20 ? Block.Stone : Block.Dirt));
  for (let i = 0; i < 60; i++) {
    const a = hash2(i, 1, 1332) * Math.PI, r = 64 + hash2(i, 2, 1333) * 60;
    const x = Math.round(C + Math.cos(a) * r), z = Math.round(C - Math.sin(a) * r), y = Math.max(LOW, topOf(g, x, z, 60));
    if (y < LOW + 22) spruce(g, x, y + 1, z, 8 + Math.floor(hash2(i, 3, 1334) * 6), true, 1335 + i);
  }
  return done();
}
