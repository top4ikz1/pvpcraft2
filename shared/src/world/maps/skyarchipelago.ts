/**
 * Sky Archipelago, for BedWars (stage 7, 2026-12-23; section 18 names it): islands in the sky, each team's with a
 * lighthouse striped in its color, so you see from everywhere whose island is whose.
 *
 * 136 x 136, the same for four teams, a quarter turn apart. A home island 22 across, 50 from the middle; a stepping stone
 * on the way in; the middle island, 27 across, under one giant tree, with a gem spot on each side; between two homes a
 * small island with an old arch. The gaps are 6, 14 and 21 blocks: you bridge them.
 */
import { Block, World, type Backdrop, type MapDef } from '../world.ts';
import { hash2 } from '../../util/rng.ts';
import { arena, bigTree, box, decorate, floatIsland, scenery, solidAt, tree, twin, vnoise, type Grid } from '../mapkit.ts';
import { post } from './funkit.ts';
import { ball, disc, sweep } from './propkit.ts';
import { bases, dye } from './goalkit.ts';

const S = 136, HEIGHT = 66, G = 28, C = S / 2;
const HOME = C - 50, TAU = Math.PI * 2;

/** An island: a round top with a ragged rim, thick in the middle, a point of rock below. `mat` picks the floor. */
function isle(g: Grid, cx: number, cz: number, r: number, deep: number, seed: number, mat: (x: number, z: number, d: number) => number): void {
  disc(cx, cz, r + 1, (x, z, d) => {
    const rim = r - 1.3 * vnoise(x, z, 3, seed);
    if (d > rim) return;
    const down = Math.max(1, Math.round(deep * Math.pow(1 - d / (r + 0.6), 0.75) * (0.6 + 0.8 * vnoise(x, z, 3, seed + 1))) + 1);
    for (let k = 0; k <= down; k++) twin(g, x, G - k, z, k === 0 ? mat(x, z, d) : k < 3 ? Block.Dirt : vnoise(x + k, z - k, 4, seed + 2) > 0.66 ? Block.MossyCobblestone : Block.Stone);
    if (d > rim - 1.4 && hash2(x, z, seed + 3) < 0.4) {
      const [ox, oz] = Math.abs(x + 0.5 - cx) > Math.abs(z + 0.5 - cz) ? [Math.sign(x + 0.5 - cx), 0] : [0, Math.sign(z + 0.5 - cz)];
      for (let k = 0; k < 2 + hash2(z, x, seed + 4) * 5; k++) decorate(g, x + ox, G - k, z + oz, Block.Vines);
    }
  });
}

/** A lighthouse: a white tower with bands of the team's color, a gallery, a lamp room and a pointed cap. */
function lighthouse(g: Grid, x: number, z: number): void {
  const y = G + 1;
  post(g, x, y, z, 1, () => 3.6, () => Block.Cobblestone);
  post(g, x, y + 1, z, 15, (k) => 3 - k * 0.06, (k, a, d) => {
    if (d < 1.4) return Block.StoneBricks;
    if (k % 8 === 4 && Math.abs(Math.sin(a)) < 0.25) return Block.LitWindow;
    return Math.floor(k / 3) % 2 ? Block.WoolBlue : Block.WhiteTile;
  });
  box(g, Math.floor(x) - 1, y + 1, Math.floor(z) + 2, Math.floor(x), y + 2, Math.floor(z) + 2, Block.SprucePlanks); // a door that stays shut
  post(g, x, y + 16, z, 1, () => 3.7, () => Block.SprucePlanks);
  post(g, x, y + 17, z, 1, () => 3.7, (_k, a, d) => (d > 2.8 && Math.floor(((a + Math.PI) / TAU) * 16) % 2 ? Block.SpruceLog : 0));
  post(g, x, y + 17, z, 3, () => 1.9, (_k, a, d) => (d < 1.2 ? Block.Glowstone : Math.floor(((a + Math.PI) / TAU) * 8) % 2 ? Block.ClearGlass : Block.Metal));
  post(g, x, y + 20, z, 4, (k) => 2.8 - k * 0.7, () => Block.WoolBlue);
  twin(g, Math.floor(x), y + 24, Math.floor(z), Block.Gold);
}

export function skyArchipelago(): MapDef {
  const w = new World(S, HEIGHT, S), g = arena(w, true);
  // ------------------------------------------------------------------ a home
  isle(g, C, HOME, 11, 13, 2301, (x, z) => {
    const v = hash2(x, z, 2302), px = Math.abs(x + 0.5 - C);
    if (Math.hypot(x + 0.5 - C, z + 0.5 - (HOME + 1)) < 3.6) return v < 0.25 ? Block.MossyBricks : (x + z) % 2 ? Block.StoneBricks : Block.Polished;
    if (px < 1.6 && z > HOME) return v < 0.2 ? Block.Gravel : Block.Path;
    return Block.Grass;
  });
  lighthouse(g, C, HOME - 7);
  // Low walls of flowers at both sides, a boat turned over, crates and a barrel, a small tree.
  for (const u of [-7, 6]) for (let k = 0; k < 4; k++) twin(g, C + u, G + 1, HOME + 1 + k, k % 3 ? Block.OakLeaves : Block.WoolBlue);
  for (const [x, y, z, b] of [[C + 6, 1, HOME - 5, Block.SprucePlanks], [C + 7, 1, HOME - 5, Block.LightPlanks], [C + 6, 2, HOME - 5, Block.LightPlanks], [C - 7, 1, HOME - 5, Block.SpruceLog]] as const) twin(g, x, G + y, z, b);
  sweep(g, [[C - 8.5, G + 1.6, HOME - 1.5], [C - 6, G + 1.9, HOME - 3], [C - 4, G + 1.6, HOME - 5]], () => 0.8, Block.SprucePlanks);
  tree(g, C + 8, G + 1, HOME - 1, 5, Block.OakLog, Block.OakLeaves, 2303);
  // Lamps at the way out.
  for (const u of [-3, 2]) {
    box(g, C + u, G + 1, HOME + 9, C + u, G + 2, HOME + 9, Block.OakLog);
    twin(g, C + u, G + 3, HOME + 9, Block.Lamp);
  }

  // ------------------------------------------------------------------ the stepping stone and the island between two homes
  isle(g, C, C - 30, 3.6, 6, 2304, (x, z) => (hash2(x, z, 2305) < 0.4 ? Block.MossyCobblestone : Block.Grass));
  twin(g, C + 2, G + 1, C - 31, Block.OakLog);
  twin(g, C + 2, G + 2, C - 31, Block.Lamp);
  const dx = C + 34.5, dz = C - 33.5;
  isle(g, dx, dz, 6.6, 9, 2306, (x, z, d) => (d < 2.4 ? (hash2(x, z, 2307) < 0.4 ? Block.MossyBricks : Block.StoneBricks) : Block.Grass));
  for (const u of [-3, 3]) for (let k = 1; k <= 5; k++) twin(g, Math.floor(dx) + u, G + k, Math.floor(dz), k === 1 || k === 5 ? Block.ChiseledBricks : hash2(k, u, 2308) < 0.4 ? Block.MossyBricks : Block.StoneBricks);
  for (let u = -3; u <= 3; u++) if (u !== 2) twin(g, Math.floor(dx) + u, G + 6, Math.floor(dz), u % 2 ? Block.StoneBricks : Block.CrackedBricks);
  for (const [u, k] of [[-2, 5], [1, 5], [1, 4]] as const) twin(g, Math.floor(dx) + u, G + k, Math.floor(dz), Block.Vines);
  ball(g, dx - 3, G + 1, dz + 3.4, 1.2, Block.MossyCobblestone);

  // ------------------------------------------------------------------ the middle: a giant tree, its roots, the gem spots
  disc(C, C, 14, (x, z, d) => {
    const rim = 13.6 - 1.4 * vnoise(Math.abs(x + 0.5 - C) + Math.abs(z + 0.5 - C), Math.abs(Math.abs(x + 0.5 - C) - Math.abs(z + 0.5 - C)), 3, 2309);
    if (d > rim) return;
    const down = Math.round(17 * Math.pow(1 - d / 14.4, 0.7)) + 2;
    for (let k = 0; k <= down; k++) twin(g, x, G - k, z, k === 0 ? (Math.abs(Math.hypot(Math.max(Math.abs(x + 0.5 - C), Math.abs(z + 0.5 - C)) - 8.5, Math.min(Math.abs(x + 0.5 - C), Math.abs(z + 0.5 - C)))) < 2.2 ? Block.Polished : d < 4 ? Block.Moss : Block.Grass) : k < 3 ? Block.Dirt : (k * 7 + Math.floor(d)) % 5 === 0 ? Block.MossyCobblestone : Block.Stone);
  });
  post(g, C, G + 1, C, 17, (k) => 3.1 - k * 0.08, (k, a) => ((Math.floor(((a + Math.PI) / TAU) * 16) + (k >> 2)) % 5 === 0 ? Block.Moss : Block.JungleLog));
  for (const [ax, az] of [[0.45, -1], [-0.55, -1]] as const) {
    sweep(g, [[C + ax * 2, G + 4, C + az * 2], [C + ax * 6, G + 2.6, C + az * 5], [C + ax * 10, G + 0.6, C + az * 8.5]], (k) => 1.1 - k * 0.5, Block.JungleLog);
    sweep(g, [[C + ax, G + 13, C + az], [C + ax * 7, G + 17, C + az * 6], [C + ax * 12, G + 19.5, C + az * 10]], (k) => 1 - k * 0.4, Block.JungleLog);
    ball(g, C + ax * 12, G + 20.5, C + az * 10, 4.4, Block.JungleLeaves);
  }
  for (const [x, y, z, r] of [[C, G + 22, C, 6.5], [C + 5, G + 21, C - 4, 4.2], [C - 4, G + 20, C - 6, 4]] as const) for (let a = -7; a <= 7; a++) for (let b = -5; b <= 5; b++) for (let c = -7; c <= 7; c++) {
    const d = Math.hypot(a, b * 1.45, c);
    if (d < r && (d < r - 1 || hash2(a * 3 + b, c, 2310) < 0.72)) decorate(g, Math.floor(x) + a, Math.floor(y) + b, Math.floor(z) + c, Block.JungleLeaves);
  }
  // A gem spot on each side: a gold ring in the floor, a lamp behind it.
  const gz = C - 9;
  for (let u = -2; u < 2; u++) for (let v = -2; v < 2; v++) if (u === -2 || u === 1 || v === -2 || v === 1) twin(g, C + u, G, gz + v, Block.Gold);
  for (const u of [-4, 3]) { twin(g, C + u, G + 1, gz + 1, Block.ChiseledBricks); twin(g, C + u, G + 2, gz + 1, Block.Lamp); }

  for (let z = 0; z < C; z++) for (let x = 0; x < S; x++) if (g.get(x, G, z) === Block.Grass && !solidAt(g, x, G + 1, z) && Math.abs(x - C) < C - z) {
    const v = hash2(x, z, 2311);
    if (v < 0.2) decorate(g, x, G + 1, z, v < 0.03 ? Block.FlowerRed : v < 0.07 ? Block.FlowerYellow : Block.TallGrass);
  }
  dye(w, true);

  const y = G + 1, spawns = [[-4.5, -1.5], [4.5, -1.5], [-4.5, 4.5]].map(([u, v]) => ({ x: C + u!, y, z: HOME + v!, yaw: 0 }));
  return {
    id: 'sky_archipelago', name: 'Sky Archipelago', theme: 'Sky islands', world: w,
    spawns: [{ x: C, y, z: C - 30, yaw: 0 }, { x: C, y, z: C + 30, yaw: 180 }],
    bases: bases(S, true, { spawns, bed: { x: C, y, z: HOME + 1, dx: 0, dz: -1 } }),
    gems: [0, 1, 2, 3].map((k) => { const [x, z] = [[C, gz], [S - gz, C], [C, S - gz], [gz, C]][k]!; return { x: x!, y, z: z! }; }),
    view: { x: C + 58, y: G + 40, z: C - 66, yaw: 41, pitch: 27 },
    skyTop: 0x3f86e0, skyHorizon: 0xf3e6da, fog: 0xdce6ee, voidY: G - 14, below: 'void',
    notes: {
      size: '136 x 136 blocks; a home island 22 across, 50 from the middle',
      hazards: 'The void between all islands',
      features: 'For each of four teams a home island with a lighthouse in its color (closed: nobody can hide in it), the bed on a round stone floor. A stepping stone on the way in, an island with an old arch between each two homes, the middle under a giant tree with a gem spot on each side. Gaps of 6, 14 and 21 blocks to bridge',
      pads: 'none: you build your own way',
    },
    backdrop: farIslands,
  };
}

function farIslands(): Backdrop {
  const { g, done } = scenery(S, 84, 90);
  for (let i = 0; i < 30; i++) {
    const a = ((i + hash2(i, 1, 2320) * 0.7) / 30) * Math.PI, d = 92 + hash2(i, 2, 2321) * 42, r = 4 + Math.floor(hash2(i, 3, 2322) * 7);
    const x = Math.round(C + Math.cos(a) * d), z = Math.round(C - Math.sin(a) * d), top = G - 16 + Math.floor(hash2(i, 4, 2323) * 40);
    floatIsland(g, x, top, z, r, r + 5, 2324 + i * 5);
    if (r > 6) bigTree(g, x, top + 1, z, 6 + (i % 4), Block.OakLog, Block.OakLeaves, 4, 2325 + i);
    else tree(g, x, top + 1, z, 5, i % 2 ? Block.BirchLog : Block.OakLog, i % 2 ? Block.BirchLeaves : Block.OakLeaves, 2326 + i);
    if (i % 5 === 0) for (let k = 0; k < 40; k++) decorate(g, x + r - 1, top - k, z, Block.Water);
  }
  return done();
}
