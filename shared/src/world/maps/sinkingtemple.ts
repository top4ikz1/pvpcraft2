/**
 * Sinking Temple (a drowned temple), made for Last One Standing, 2026-12-23 (spec section 18 names it).
 *
 * One round stone floor, 74 across in a 96 x 96 world, laid in rings with a golden sun in the middle, standing in a warm
 * sea among jungle islands. Behind the closing ring the ground really goes under (`sinks`): block by block from the
 * outside in, until only the steps in the middle are left. A ring of old pillars, some still holding their lintels, two
 * giant stone faces that look at the middle, fallen columns to fight over, braziers and trees that broke through the floor.
 */
import { Block, World, type Backdrop, type MapDef } from '../world.ts';
import { hash2 } from '../../util/rng.ts';
import { arena, bigTree, box, decorate, mountain, scenery, topOf, twin, vnoise, type Grid } from '../mapkit.ts';
import { farPyramid, symNoise } from './openkit.ts';
import { post } from './funkit.ts';
import { ball, sweep } from './propkit.ts';

const S = 96, HEIGHT = 54, G = 22, C = S / 2, R = 37, SPAWN_Z = C - 24, SEA = 14;

/** How high the floor is at this distance from the middle: two broad steps up to the sun. */
const rise = (d: number) => (d < 6.2 ? 2 : d < 9.4 ? 1 : 0);

function tile(x: number, z: number, d: number, a: number): number {
  const v = hash2(x, z, 1801);
  if (d < 6.2) {
    // The sun: gold in the middle and twelve rays.
    if (d < 2.3) return Block.Gold;
    return Math.abs(Math.sin(a * 6)) > 0.62 - (d - 2.3) * 0.02 && d < 5.4 ? Block.WoolYellow : Block.Polished;
  }
  if (d < 9.4) return d > 8.5 ? Block.ChiseledBricks : Block.StoneBricks;
  // Rings every seven blocks, spokes between them, moss wherever it likes.
  const band = Math.floor((d - 9.4) / 7), inBand = (d - 9.4) % 7;
  if (inBand < 1) return v < 0.14 ? Block.CrackedBricks : Block.ChiseledBricks;
  if (Math.abs(Math.sin(a * (band + 2) * 2)) * d < 0.85) return Block.Polished;
  if (symNoise(S, x, z, 6, 1802) > 0.58) return v < 0.7 ? Block.Moss : Block.MossyBricks;
  return band % 2 ? (v < 0.16 ? Block.CrackedBricks : v < 0.3 ? Block.MossyBricks : Block.StoneBricks) : v < 0.2 ? Block.MossyCobblestone : v < 0.5 ? Block.Cobblestone : Block.StoneBricks;
}

/** A pillar two blocks wide on a foot, with a cap when it is whole. */
function column(g: Grid, x: number, z: number, h: number, whole: boolean, seed: number): void {
  box(g, x - 1, G + 1, z - 1, x + 2, G + 1, z + 2, Block.Polished);
  for (let k = 2; k <= h; k++) for (const [u, v] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) {
    if (!whole && k > h - 2 && hash2(x + u * 3 + k, z + v, seed) < 0.45) continue;
    twin(g, x + u, G + k, z + v, k % 4 === 1 ? Block.ChiseledBricks : hash2(x + u + k * 7, z + v, seed + 1) < 0.3 ? Block.MossyBricks : Block.StoneBricks);
  }
  if (whole) box(g, x - 1, G + h + 1, z - 1, x + 2, G + h + 1, z + 2, Block.Polished);
}

/** A giant face of stone, thirteen high, looking along +x (its twin looks back). */
function idol(g: Grid, x: number, z: number): void {
  const mat = (a: number, y: number, b: number) => (hash2(a * 5 + y, b, 1810) < 0.22 ? Block.MossyBricks : hash2(a + y * 3, b, 1811) < 0.12 ? Block.CrackedBricks : Block.StoneBricks);
  for (let y = 0; y < 13; y++) {
    const half = y < 2 ? 4 : y < 10 ? 3.6 : 4.2, deep = y < 2 ? 5 : 4;
    for (let u = 0; u < deep; u++) for (let v = -4; v <= 4; v++) if (Math.abs(v) <= half) twin(g, x + u, G + 1 + y, z + v, mat(u, y, v));
  }
  const f = x + 4; // the face stands in front of the block
  for (let v = -4; v <= 4; v++) twin(g, f, G + 10, z + v, Block.Polished); // brow
  for (const s of [-1, 1]) for (let v = 1; v <= 3; v++) for (const y of [8, 9]) twin(g, x + 3, G + y, z + s * v, v === 2 && y === 8 ? Block.Glowstone : Block.Blackstone); // eyes
  for (let y = 5; y <= 9; y++) for (const v of y < 7 ? [-1, 0, 1] : [0]) twin(g, f, G + y, z + v, Block.Polished); // nose
  for (let v = -3; v <= 3; v++) twin(g, x + 3, G + 3, z + v, Block.Blackstone); // mouth
  for (const v of [-2, 0, 2]) twin(g, x + 3, G + 3, z + v, Block.Bone);
  for (const s of [-1, 1]) for (let y = 4; y <= 9; y++) twin(g, x + 1, G + y, z + s * 5, y % 2 ? Block.Gold : Block.Polished); // ears
  for (let v = -3; v <= 3; v++) if (hash2(v, 3, 1812) < 0.6) for (let k = 0; k < 2 + hash2(v, 4, 1812) * 5; k++) decorate(g, x + (hash2(v, 5, 1812) < 0.5 ? 5 : 4), G + 12 - k, z + v, Block.Vines);
}

export function sinkingTemple(): MapDef {
  const w = new World(S, HEIGHT, S), g = arena(w);
  for (let z = 0; z < C; z++) for (let x = 0; x < S; x++) {
    const dx = x + 0.5 - C, dz = z + 0.5 - C, d = Math.hypot(dx, dz), a = Math.atan2(dz, dx);
    const edge = R - symNoise(S, x, z, 4, 1803) * 2.4;
    if (d > edge) continue;
    const top = G + rise(d), thick = 4 + Math.floor(symNoise(S, x, z, 5, 1804) * 4);
    for (let y = top; y >= G - thick; y--) twin(g, x, y, z, y === top ? tile(x, z, d, a) : y > top - 3 ? Block.StoneBricks : Block.MossyCobblestone);
    // What holds it up: thick piers down into the sea.
    if (Math.hypot((((d - 4) % 12) + 12) % 12 - 6, Math.sin(a * 6) * d * 0.17) < 1.9) for (let y = G - thick; y >= SEA - 3; y--) twin(g, x, y, z, Block.MossyBricks);
  }
  // Eight pillars in a ring, every other pair still carrying its lintel.
  const at = (a: number, r: number) => [Math.round(C + Math.cos(a) * r) - 1, Math.round(C + Math.sin(a) * r) - 1] as const;
  [[-0.36, 8, true], [-1.13, 8, true], [-2.01, 8, true], [-2.78, 5, false]].forEach(([a, h, whole], i) => {
    const [x, z] = at(a as number, 18.5);
    column(g, x, z, h as number, whole as boolean, 1820 + i * 3);
  });
  const [x1, z1] = at(-1.13, 18.5), [x2, z2] = at(-2.01, 18.5);
  for (let x = Math.min(x1, x2) - 1; x <= Math.max(x1, x2) + 2; x++) for (let k = 0; k < 2; k++) for (const v of [0, 1]) twin(g, x, G + 10 + k, Math.min(z1, z2) + v, k ? (x % 3 ? Block.StoneBricks : Block.Gold) : Block.ChiseledBricks);
  idol(g, C - 33, C - 1);
  // Two columns that fell long ago, their drums a little apart: low enough to jump onto.
  for (const [x, z, dx, dz, n] of [[C - 24, C - 20, 1, 0.45, 11], [C + 9, C - 13, 1, -0.55, 9]] as const) for (let k = 0; k < n; k++) {
    if (k % 4 === 3) continue;
    const px = x + k * dx * 1.05, pz = z + k * dz * 1.05;
    for (const v of [0, 1]) twin(g, Math.round(px), G + 1, Math.round(pz) + v, k % 4 ? Block.StoneBricks : Block.ChiseledBricks);
  }
  // Braziers beside the way in from each start, and one by each face.
  for (const [x, z] of [[C - 6, SPAWN_Z + 5], [C + 5, SPAWN_Z + 5], [C - 27, C - 8], [C - 27, C + 7]] as const) {
    post(g, x, G + 1, z, 2, () => 0.9, () => Block.Polished);
    post(g, x, G + 3, z, 1, () => 1.6, (_k, _a, d) => (d < 0.8 ? Block.Glowstone : Block.ChiseledBricks));
  }
  // Trees that broke through, their roots over the tiles.
  for (const [x, z, h, r] of [[C + 24, C - 16, 9, 5], [C - 15, C - 29, 8, 4]] as const) {
    bigTree(g, x, G + 1, z, h, Block.JungleLog, Block.JungleLeaves, r, 1830 + x);
    for (let k = 0; k < 5; k++) {
      const a = k * 1.26 + x, l = 3 + (k % 3);
      sweep(g, [[x + 0.5, G + 2, z + 0.5], [x + Math.cos(a) * l * 0.6, G + 1.6, z + Math.sin(a) * l * 0.6], [x + Math.cos(a) * l, G + 0.6, z + Math.sin(a) * l]], () => 0.55, Block.JungleLog);
    }
  }
  // Broken stones, ferns in the moss, vines over the edge.
  for (const [x, z] of [[C + 27, C - 4], [C + 2, C - 31], [C - 9, C - 17]] as const) ball(g, x, G + 1, z, 1.3, Block.MossyCobblestone);
  for (let z = 0; z < C; z++) for (let x = 0; x < S; x++) {
    const y = topOf(g, x, z, G + 2), v = hash2(x, z, 1840);
    if (y >= G && g.get(x, y, z) === Block.Moss && v < 0.34) decorate(g, x, y + 1, z, v < 0.12 ? Block.Fern : v < 0.3 ? Block.TallGrass : Block.FlowerYellow);
    if (y === G && Math.hypot(x + 0.5 - C, z + 0.5 - C) > R - 3) for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) if (g.get(x + dx, G, z + dz) === Block.Air && hash2(x + dx, z + dz, 1841) < 0.4) for (let k = 0; k < 2 + v * 4; k++) decorate(g, x + dx, G - k, z + dz, Block.Vines);
  }
  return {
    id: 'sinking_temple', name: 'Sinking Temple', theme: 'Drowned temple', world: w, sinks: 1.5,
    spawns: [{ x: C, y: G + 1, z: SPAWN_Z, yaw: 0 }, { x: C, y: G + 1, z: S - SPAWN_Z, yaw: 180 }],
    view: { x: C + 37, y: G + 25, z: C - 40, yaw: 43, pitch: 29 },
    skyTop: 0x3f8fd0, skyHorizon: 0xf6e3bd, fog: 0xd8e2cf, voidY: SEA - 3, below: 'void',
    notes: {
      size: '96 x 96 blocks (the round floor 74 across)',
      hazards: 'The sea all round (out). In Last One Standing the floor goes under from the outside in, right behind the ring',
      features: 'One round floor in rings with two steps up to a golden sun; eight pillars, some with lintels, two giant stone faces, fallen columns one block high, braziers, trees that broke through the tiles',
    },
    backdrop: islands,
    plane: { y: SEA + 0.8, tile: 'water', fill: 0x2f7fb8 },
  };
}

/** Jungle islands round it, with a pyramid on the horizon. */
function islands(): Backdrop {
  const { g, done } = scenery(S, 100, 72);
  for (const [x, z, r, p] of [[C - 92, C - 34, 30, 26], [C + 90, C - 56, 34, 34], [C - 40, C - 104, 28, 24], [C + 34, C - 112, 26, 30]] as const) mountain(g, x, z, r, SEA + p, SEA - 3, 1850 + r + p, 70, (_x, y, _z, under) => (y < SEA + 3 ? Block.Sand : under < 1 ? Block.Grass : under < 3 ? Block.Dirt : vnoise(_x + y, _z, 5, 1851) > 0.6 ? Block.MossyCobblestone : Block.Stone));
  farPyramid(g, C + 4, C - 92, SEA - 2, 5, 17, 1852);
  for (let i = 0; i < 46; i++) {
    const a = hash2(i, 1, 1853) * Math.PI, r = 66 + hash2(i, 2, 1854) * 58, x = Math.round(C + Math.cos(a) * r), z = Math.round(C - Math.sin(a) * r), y = topOf(g, x, z, 64);
    if (y > SEA + 1 && g.get(x, y, z) === Block.Grass) bigTree(g, x, y + 1, z, 5 + Math.floor(hash2(i, 3, 1855) * 5), Block.JungleLog, Block.JungleLeaves, 3 + (i % 3), 1856 + i);
  }
  return done();
}
