/**
 * Sandcastle Bay (a giant's beach), large special arena, 2026-12-23 (owner: "make others ... special like the cake the
 * chess the dinasaur ribs").
 *
 * You are as small as a crab on a beach where a giant child was playing, 80 x 96 in a 128 x 128 world; spawns 52 apart.
 * The sand is open and flat, with a shallow pool left by the tide in the middle. Each half has a sandcastle with a gate,
 * a yard and a wall to climb (+4), a red bucket, a blue spade stuck in the sand, a beach ball, a striped towel under a
 * sunshade, a crab and a starfish. The sea is all round.
 */
import { Block, World, type Backdrop, type MapDef } from '../world.ts';
import { hash2 } from '../../util/rng.ts';
import { arena, box, mountain, scenery, stairs, topOf, twin, vnoise, type Grid } from '../mapkit.ts';
import { lay, oval, palm, ring, terrain, type Terrain } from './openkit.ts';
import { orb, post, wedges } from './funkit.ts';
import { sweep } from './propkit.ts';

const S = 128, HEIGHT = 50, G = 16, C = S / 2, SPAWN_Z = C - 26, SEA = G - 3;

function beach(): Terrain {
  return terrain({
    S, seed: 1391, spawn: [C, SPAWN_Z],
    shape: oval(S, 40, 48, 2.5, 0.2, 1392),
    hills: [{ x: C + 30, z: C - 30, r: 9, h: 2, flat: 0.3 }, { x: C - 33, z: C - 1, r: 8, rz: 11, h: 1, flat: 0.5 }],
    pools: [{ x: C, z: C, r: 9, rz: 6, depth: 1, bed: Block.Sand, mid: true }],
    roughness: 0.3,
  });
}

/** Packed sand with a trowelled band now and then. */
const packed = (y: number) => (y % 4 === 3 ? Block.LightPlanks : Block.Path);

function castle(g: Grid, x: number, y: number, z: number): void {
  const N = 17;
  const wall = (a: number, b: number, h: number) => { for (let k = 0; k < h; k++) twin(g, x + a, y + k, z + b, packed(k)); };
  for (let a = 0; a < N; a++) for (const d of [0, 1]) {
    // Front and back walls two thick, so there is a walk on top; side walls too.
    for (const [u, v] of [[a, d], [a, N - 1 - d], [d, a], [N - 1 - d, a]] as const) wall(u, v, 4);
  }
  for (let a = 0; a < N; a += 2) for (const [u, v] of [[a, 0], [a, N - 1], [0, a], [N - 1, a]] as const) twin(g, x + u, y + 4, z + v, Block.Sand);
  // Round corner towers with cones of wet sand, a shell window each and a flag.
  for (const [a, b] of [[1, 1], [N - 1, 1], [1, N - 1], [N - 1, N - 1]] as const) {
    post(g, x + a, y, z + b, 9, (k) => (k > 6 ? 3.4 : 2.9), (k, ang) => (k === 8 && Math.floor((ang + Math.PI) * 2.2) % 2 ? 0 : packed(k)));
    post(g, x + a, y + 8, z + b, 5, (k) => 2.3 - k * 0.5, () => Block.Sand);
    for (let k = 0; k < 4; k++) twin(g, x + a, y + 13 + k, z + b, Block.SpruceLog);
    for (let u = 1; u <= 3; u++) for (const k of [2, 3]) if (u < 3 || k === 3) twin(g, x + a + u, y + 13 + k, z + b, a === b ? Block.WoolRed : Block.WoolYellow);
  }
  // Gates through front and back, arched; the yard inside is open.
  for (const b of [0, 1, N - 2, N - 1]) for (let a = 6; a <= 10; a++) for (let k = 0; k < (a === 6 || a === 10 ? 2 : 3); k++) twin(g, x + a, y + k, z + b, Block.Air);
  // Steps from the yard up to the walk.
  stairs(g, x + 3, z + 2, y - 1, 0, 1, 4, 1, Block.Path);
  stairs(g, x + 13, z + 14, y - 1, 0, -1, 4, 1, Block.Path);
  for (let k = 4; k <= 9; k++) { twin(g, x + 2, y + 3, z + k, packed(3)); twin(g, x + 14, y + 3, z + 16 - k, packed(3)); }
  // Shells over the gate, a moat round the walls one block deep is drawn by the ground.
  for (const a of [5, 11]) twin(g, x + a, y + 2, z, Block.WoolPink);
}

function bucket(g: Grid, x: number, y: number, z: number): void {
  post(g, x, y, z, 9, (k) => 3.4 + k * 0.16, (k, _a, d) => (d > 2.4 + k * 0.16 || k === 0 ? (k === 8 ? Block.WoolWhite : k === 4 ? Block.WoolYellow : Block.WoolRed) : k < 6 ? Block.Sand : 0));
  sweep(g, [[x - 4.5, y + 8, z], [x - 4.2, y + 12, z], [x, y + 14.4, z], [x + 4.2, y + 12, z], [x + 4.5, y + 8, z]], () => 0.55, Block.WoolWhite);
}

function spade(g: Grid, x: number, y: number, z: number): void {
  for (let k = -1; k < 6; k++) for (let u = -3; u <= 3; u++) if (Math.abs(u) <= (k < 1 ? 2 + k : 3)) twin(g, x + u, y + k, z + (Math.abs(u) === 3 ? 1 : 0), Block.WoolBlue);
  for (let k = 6; k < 15; k++) box(g, x, y + k, z, x, y + k, z + 1, k % 5 === 0 ? Block.WoolYellow : Block.WoolBlue);
  for (let u = -2; u <= 2; u++) for (const k of [15, 18]) twin(g, x + u, y + k, z, Block.WoolYellow);
  for (const u of [-2, 2]) for (const k of [16, 17]) twin(g, x + u, y + k, z, Block.WoolYellow);
}

function crab(g: Grid, x: number, y: number, z: number): void {
  orb(g, x, y + 2, z, 3.9, (a, b, c) => (Math.abs(b) > 2.1 || Math.abs(c) > 2.7 ? 0 : b < -1 ? Block.WoolOrange : Math.abs(a) < 2.4 && b > 1 && Math.floor(a + 20) % 2 ? Block.WoolOrange : Block.WoolRed), y + 1);
  for (const s of [-1, 1]) {
    for (const k of [-1.6, 0, 1.6]) sweep(g, [[x + s * 3.4, y + 1.8, z + k], [x + s * 5.4, y + 2.4, z + k * 1.4], [x + s * 6.6, y + 0.3, z + k * 1.8]], () => 0.45, Block.WoolRed);
    sweep(g, [[x + s * 3, y + 2.4, z + 2.4], [x + s * 5, y + 3, z + 4.6], [x + s * 4, y + 3.4, z + 6.4]], () => 0.75, Block.WoolRed);
    orb(g, x + s * 3.6, y + 3.6, z + 7.4, 1.7, (a, _b, c) => (c > 0.2 && Math.abs(a) < 0.6 ? 0 : Block.WoolOrange));
    twin(g, Math.floor(x + s * 1.2), y + 4, Math.floor(z + 1.6), Block.WoolRed);
    twin(g, Math.floor(x + s * 1.2), y + 5, Math.floor(z + 1.6), Block.WoolWhite);
    twin(g, Math.floor(x + s * 1.2), y + 5, Math.floor(z + 2.6), Block.WoolBlack);
  }
}

export function sandcastleBay(): MapDef {
  const w = new World(S, HEIGHT, S);
  const g = arena(w);
  const t = beach();
  const kx = C - 31, kz = C - 27; // the castle's corner
  const at = (x: number, z: number) => topOf(g, x, z, G + 4);
  lay(g, t, G, () => 1, (x, y, z, k) => {
    if (k === 0) {
      const e = t.edge(x, z);
      if (e > 0.93) return hash2(x, z, 1393) < 0.5 ? Block.Path : Block.Sand; // wet sand by the water
      // The towel: broad stripes with a fringe.
      const u = x - (C + 13), v = z - (C - 23);
      if (u >= 0 && u < 10 && v >= 0 && v < 17) return v === 0 || v === 16 ? (u % 2 ? Block.WoolWhite : Block.Sand) : [Block.WoolSky, Block.WoolWhite, Block.WoolYellow, Block.WoolWhite][Math.floor(u / 1.25) % 4]!;
      if (ring(x, z, C, SPAWN_Z, 0, 3.3)) return ring(x, z, C, SPAWN_Z, 2.2, 3.3) ? Block.WoolOrange : Block.WoolWhite;
      // A giant's footprints: dark damp sand.
      for (const [fx, fz, s] of [[C - 5, C - 14, 1], [C + 4, C - 8, -1]] as const) {
        const a = x + 0.5 - fx, b = z + 0.5 - fz;
        if ((a / 2.2) ** 2 + (b / 4) ** 2 < 1 || (b > 4 && b < 6 && Math.abs(a - s * 0.4) < 2.6 && Math.floor(a + 20) % 2)) return Block.Path;
      }
      return Block.Sand;
    }
    return k < 6 ? Block.Sand : vnoise(x + y, z - y, 5, 1394) > 0.6 ? Block.Path : Block.Stone;
  });
  // Level ground under the castle, then the castle.
  castle(g, kx, G + 1, kz);
  bucket(g, C - 9, at(C - 9, C - 34) + 1, C - 35);
  spade(g, C + 6, at(C + 6, C - 38) + 1, C - 38);
  orb(g, C + 27, at(C + 27, C - 5) + 6, C - 5, 5.6, wedges([Block.WoolWhite, Block.WoolRed, Block.WoolWhite, Block.WoolBlue, Block.WoolWhite, Block.WoolYellow], 6, 5));
  crab(g, C - 15, at(C - 15, C - 4), C - 3);
  // The sunshade over the towel.
  const px = C + 25, pz = C - 15, py = at(px, pz) + 1;
  for (let k = 0; k < 15; k++) box(g, px, py + k, pz, px + 1, py + k, pz + 1, k % 6 < 3 ? Block.WoolWhite : Block.LightPlanks);
  orb(g, px + 1, py + 8, pz + 1, 11, (x, y, z) => {
    const d = Math.hypot(x, y, z);
    if (y < 4.2 || d < 9.9) return 0;
    return Math.floor(((Math.atan2(z, x) + Math.PI) / (Math.PI * 2)) * 12) % 2 ? Block.WoolRed : Block.WoolWhite;
  });
  twin(g, px, py + 19, pz, Block.WoolRed);
  // A starfish lying flat, a few shells.
  for (let x = C + 1; x < C + 15; x++) for (let z = C - 19; z < C - 5; z++) {
    const a = x + 0.5 - (C + 8), b = z + 0.5 - (C - 12), d = Math.hypot(a, b), an = Math.atan2(b, a) + 0.4;
    const r = 2 + 4.2 * Math.pow(Math.abs(Math.cos((an * 5) / 2)), 1.6);
    if (d < r && w.get(x, at(x, z) + 1, z) === Block.Air) twin(g, x, at(x, z) + 1, z, d < r * 0.6 && Math.floor(d + an * 3) % 3 === 0 ? Block.WoolYellow : Block.WoolOrange);
  }
  for (const [x, z, b] of [[C - 8, C - 26, Block.WoolPink], [C + 33, C - 20, Block.Bone], [C - 36, C - 8, Block.WoolPink], [C + 3, C - 44, Block.Bone]] as const) orb(g, x, at(x, z) + 1.4, z, 1.5, (a, c) => (Math.floor(a * 2 + c + 9) % 2 ? b : Block.WoolWhite), at(x, z) + 1);

  return {
    id: 'sandcastle_bay', name: 'Sandcastle Bay', theme: "A giant's beach", world: w,
    spawns: [{ x: C, y: G + 1, z: SPAWN_Z, yaw: 0 }, { x: C, y: G + 1, z: S - SPAWN_Z, yaw: 180 }],
    view: { x: C - 46, y: G + 27, z: C - 48, yaw: 316, pitch: 26 },
    skyTop: 0x2f86dc, skyHorizon: 0xdff1f8, fog: 0xcfe8f2, voidY: SEA - 1, below: 'void',
    notes: {
      size: '128 x 128 blocks (the beach 80 x 96)',
      hazards: 'The sea on every side (out); a tide pool in the middle, one block deep',
      features: 'Open sand; on each half a sandcastle you can run through or climb (walls +4, four towers), a bucket, a spade, a beach ball, a towel under a sunshade, a crab, a starfish (+1) and shells',
    },
    backdrop: bayScenery,
    plane: { y: SEA + 0.86, tile: 'water', fill: 0x2a8fc0 },
  };
}

/** Green islands with palms, and a sailing boat. */
function bayScenery(): Backdrop {
  const { g, done } = scenery(S, 100, 64);
  const land = (_x: number, y: number, _z: number, under: number, top: number) => (top < SEA + 3 ? Block.Sand : under === 0 ? Block.Grass : under < 3 ? Block.Dirt : y > SEA + 12 ? Block.Stone : Block.Dirt);
  const isles = [[C - 104, C - 40, 26, 24], [C + 104, C - 60, 30, 32], [C - 46, C - 118, 22, 14]] as const;
  for (const [x, z, R, p] of isles) mountain(g, x, z, R, SEA + p, SEA - 3, 1395 + R, 64, land);
  for (let i = 0; i < 22; i++) {
    const [ix, iz, R] = isles[i % 3]!, a = hash2(i, 1, 1396) * Math.PI * 2, d = R * (0.35 + hash2(i, 2, 1397) * 0.35);
    const x = Math.round(ix + Math.cos(a) * d), z = Math.round(iz + Math.sin(a) * d), y = topOf(g, x, z, 60);
    if (y >= SEA + 1 && y < SEA + 13) palm(g, x, y + 1, z, 6 + Math.floor(hash2(i, 3, 1398) * 3), 1399 + i);
  }
  const bx = C + 34, bz = C - 104;
  for (let k = 0; k < 4; k++) for (let u = -9 + (k < 2 ? 3 - k : 0); u <= 9 - (k < 2 ? 2 : 0); u++) for (let v = -2; v <= 2; v++) if (Math.abs(v) < 3 - (Math.abs(u) > 6 ? 1 : 0) - (k === 0 ? 1 : 0)) twin(g, bx + u, SEA + k, bz + v, k === 3 ? Block.WoolWhite : Block.WoolRed);
  for (let k = 4; k < 26; k++) {
    twin(g, bx, SEA + k, bz, Block.SpruceLog);
    for (let u = 1; u < (26 - k) * 0.5; u++) twin(g, bx + u, SEA + k, bz, k % 6 < 2 ? Block.WoolSky : Block.WoolWhite);
    for (let u = 1; u < (24 - k) * 0.3; u++) twin(g, bx - u, SEA + k, bz, Block.WoolWhite);
  }
  return done();
}
