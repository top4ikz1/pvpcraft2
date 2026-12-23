/**
 * Harvest Field (autumn farm), medium open arena, 2026-12-23 (owner: "make some that are like open and yk detailed fun").
 *
 * A farm on a flat hilltop, 60 x 76 in a 96 x 96 world; spawns 44 apart. A dirt road runs from spawn to spawn past a
 * giant grinning pumpkin in the middle. Each half has a strip of ripe wheat to run through, a pumpkin patch, a stack of
 * hay bales that climbs like a stair (+3), a cart, a scarecrow and low bits of fence; a windmill stands at the rim. Past
 * the edge is a drop to the fields below.
 */
import { Block, World, type Backdrop, type MapDef } from '../world.ts';
import { hash2 } from '../../util/rng.ts';
import { arena, bigTree, box, decorate, mountain, scatter, scenery, topOf, twin, vnoise, type Grid } from '../mapkit.ts';
import { lay, onLine, oval, ring, terrain, type Terrain } from './openkit.ts';
import { orb, post, railing, standing } from './funkit.ts';

const S = 96, HEIGHT = 48, G = 20, C = S / 2, SPAWN_Z = C - 22, LOW = 9;

function farm(): Terrain {
  return terrain({
    S, seed: 1241, spawn: [C, SPAWN_Z],
    shape: oval(S, 30, 38, 3.2, 0.1, 1242),
    hills: [{ x: C + 18, z: C - 25, r: 9, rz: 9, h: 2, flat: 0.45 }, { x: C - 22, z: C - 5, r: 8, rz: 9, h: 1, flat: 0.5 }],
  });
}
/** The wheat strip and the pumpkin patch of the first half. */
const inWheat = (x: number, z: number) => x >= C + 9 && x < C + 22 && z >= C - 15 && z < C - 3;
const inPatch = (x: number, z: number) => x >= C - 20 && x < C - 9 && z >= C - 30 && z < C - 20;

/** A windmill: a white round tower with a cap and four sails facing the field. */
function windmill(g: Grid, cx: number, y: number, cz: number): void {
  post(g, cx, y, cz, 13, (k) => 3.9 - k * 0.09, (k, a) => (k === 0 || k === 12 ? Block.SprucePlanks : (k === 5 || k === 9) && Math.abs(Math.sin(a * 2)) < 0.25 ? Block.LitWindow : k % 6 === 3 ? Block.Planks : Block.WoolWhite));
  post(g, cx, y + 13, cz, 4, (k) => 3.8 - k * 0.95, () => Block.RedBrick);
  const hx = cx - 5, hy = y + 11;
  box(g, hx, hy, cz - 1, hx + 1, hy, cz - 1, Block.SpruceLog);
  for (let i = 1; i <= 9; i++) for (const [du, dv] of [[1, 0], [0, 1], [-1, 0], [0, -1]] as const) {
    twin(g, hx, hy + dv * i, cz - 1 + du * i, Block.SpruceLog);
    if (i > 2) for (const s of [1, 2]) twin(g, hx, hy + dv * i + du * s, cz - 1 + du * i - dv * s, i % 3 === 0 ? Block.SprucePlanks : Block.WoolWhite);
  }
}

export function harvestField(): MapDef {
  const w = new World(S, HEIGHT, S);
  const g = arena(w);
  const t = farm();
  lay(g, t, G, () => LOW - 1, (x, y, z, k) => {
    if (k === 0) {
      if (ring(x, z, C, SPAWN_Z, 0, 3.2)) return Block.LightPlanks;
      if (inWheat(x, z) || inPatch(x, z)) return (inWheat(x, z) ? x : z) % 4 === 0 ? Block.Path : Block.Dirt;
      if (onLine(x, z, [[C, SPAWN_Z], [C - 3, C - 13], [C - 6, C - 5], [C - 7, C + 1]], 2.1, 0.8, 1243)) return hash2(x, z, 1244) < 0.18 ? Block.Gravel : Block.Path;
      return vnoise(x, z, 9, 1245) > 0.7 ? Block.Moss : Block.Grass;
    }
    if (k < 4) return Block.Dirt;
    const v = vnoise(x + y, z - y, 5, 1246);
    return v > 0.7 ? Block.Gravel : v < 0.2 ? Block.Cobblestone : Block.Stone;
  });
  const top = (x: number, z: number) => topOf(g, x, z, G + 6);
  // The giant pumpkin in the middle, with a grin on both sides and a stalk.
  orb(g, C, G + 3.6, C, 4.7, (x, y, z) => {
    const face = Math.abs(z) > 2.6; // the same after a half turn: a grin on both sides
    if (face && y > 0.2 && y < 2.2 && Math.abs(x) > 1 && Math.abs(x) < 2.6 - (y - 0.2) * 0.4) return Block.Glowstone;
    if (face && y < -0.7 && y > -2.4 && Math.abs(x) < 3 && !(y > -1.5 && Math.floor(Math.abs(x)) % 2 === 0)) return Block.Glowstone;
    return Block.Pumpkin;
  }, G + 1);
  for (let k = 0; k < 3; k++) twin(g, C - 1 + (k > 1 ? 1 : 0), G + 8 + k, C - 1, Block.JungleLog);
  // Wheat to run through, pumpkins between their leaves.
  for (let x = C + 9; x < C + 22; x++) for (let z = C - 15; z < C - 3; z++) if (t.inside(x, z) && x % 4 !== 0 && hash2(x, z, 1247) < 0.92) decorate(g, x, top(x, z) + 1, z, Block.Wheat);
  for (let x = C - 20; x < C - 9; x++) for (let z = C - 30; z < C - 20; z++) {
    if (!t.inside(x, z) || z % 4 === 0) continue;
    const v = hash2(x, z, 1248);
    if (v < 0.13) twin(g, x, top(x, z) + 1, z, Block.Pumpkin);
    else if (v < 0.4) decorate(g, x, top(x, z) + 1, z, v < 0.22 ? Block.OakLeaves : Block.TallGrass);
  }
  // Hay bales, a stair of three.
  const hx = C - 24, hz = C - 13;
  for (const [a, b, h] of [[0, 0, 3], [2, 0, 2], [4, 0, 1], [0, 2, 2], [2, 2, 1], [0, 4, 1]] as const) box(g, hx + a, G + 1 + t.level(hx, hz), hz + b, hx + a + 1, G + h + t.level(hx, hz), hz + b + 1, Block.Hay);
  for (const [x, z] of [[C + 6, C - 19], [C + 25, C - 1]] as const) box(g, x, top(x, z) + 1, z, x + 1, top(x, z) + 1, z, Block.Hay);
  // A cart with pumpkins and hay in it, one shaft on the ground.
  const y = G + 1, cx = C + 7, cz = C - 25;
  for (let x = cx; x < cx + 4; x++) for (let z = cz; z < cz + 6; z++) {
    twin(g, x, y + 1, z, Block.SprucePlanks);
    if (x === cx || x === cx + 3 || z === cz) twin(g, x, y + 2, z, Block.Planks);
    else twin(g, x, y + 2, z, hash2(x, z, 1249) < 0.5 ? Block.Pumpkin : Block.Hay);
  }
  for (const x of [cx - 1, cx + 4]) for (const z of [cz + 1, cz + 4]) for (const [dz, dy] of [[0, 0], [-1, 1], [1, 1], [0, 2], [0, 1]] as const) twin(g, x, y + dy, z + dz, dy === 1 && dz === 0 ? Block.Metal : Block.SpruceLog);
  for (let k = 1; k <= 3; k++) twin(g, cx + 1, y, cz + 5 + k, Block.SpruceLog);
  // The scarecrow over the wheat: a pumpkin head under a straw hat.
  standing(g, ['.hhh.', 'hhhhh', '..p..', 'srrrs', '..r..', '..b..', '..l..', '..l..'], C + 13, top(C + 15, C - 17) + 1, C - 17, 'x', { h: Block.Hay, p: Block.Pumpkin, s: Block.Wheat, r: Block.WoolRed, b: Block.WoolBlue, l: Block.SpruceLog });
  railing(g, C + 8, C - 16, C + 11, C - 16, top, Block.SpruceLog, Block.SprucePlanks);
  railing(g, C + 19, C - 16, C + 22, C - 16, top, Block.SpruceLog, Block.SprucePlanks);
  railing(g, C + 23, C - 13, C + 23, C - 7, top, Block.SpruceLog, Block.SprucePlanks);
  railing(g, C - 21, C - 19, C - 15, C - 19, top, Block.SpruceLog, Block.SprucePlanks);
  windmill(g, C + 19, top(C + 19, C - 25) + 1, C - 25);
  bigTree(g, C - 12, top(C - 12, C - 33) + 1, C - 33, 7, Block.OakLog, Block.AutumnLeaves, 4, 1250);
  bigTree(g, C - 27, top(C - 27, C - 19) + 1, C - 19, 6, Block.OakLog, Block.GoldLeaves, 3, 1251);
  scatter(g, 1252, (v, x, _y, z) => {
    if (Math.hypot(x + 0.5 - C, z + 0.5 - SPAWN_Z) < 4) return 0;
    if (v < 0.13) return Block.TallGrass;
    return v < 0.15 ? Block.Fern : v < 0.175 ? Block.FlowerYellow : v < 0.183 ? Block.MushroomBrown : 0;
  });

  return {
    id: 'harvest_field', name: 'Harvest Field', theme: 'Autumn farm', world: w,
    spawns: [{ x: C, y: G + 1, z: SPAWN_Z, yaw: 0 }, { x: C, y: G + 1, z: S - SPAWN_Z, yaw: 180 }],
    view: { x: C - 38, y: G + 23, z: C - 40, yaw: 316, pitch: 27 },
    skyTop: 0x5a92d8, skyHorizon: 0xffe2b0, fog: 0xf0d8b0, voidY: G - 9, below: 'void',
    notes: {
      size: '96 x 96 blocks (the hilltop 60 x 76)',
      hazards: 'The drop to the fields on every side (out)',
      features: 'Open farmland: a giant pumpkin in the middle beside the road, and on each half ripe wheat to run through, a pumpkin patch, a stair of hay bales (+3), a cart, a scarecrow, low fences and a windmill on a rise (+2) at the rim',
    },
    backdrop: farmScenery,
    plane: { y: LOW + 0.9, tile: 'turf_dark', fill: 0x5a8c3a },
  };
}

/** Rolling fields in stripes, autumn woods and far hills. */
function farmScenery(): Backdrop {
  const { g, done } = scenery(S, 100, 60);
  const hillB = (x: number, _y: number, z: number, under: number) => (under > 0 ? Block.Dirt : vnoise(x, z, 14, 1261) > 0.55 ? Block.Hay : Block.Grass);
  for (const [x, z, R, p] of [[C - 88, C - 26, 34, 20], [C + 86, C - 54, 36, 24], [C - 40, C - 100, 34, 18], [C + 34, C - 106, 32, 22]] as const) mountain(g, x, z, R, LOW + p, LOW - 1, 1262 + R + p, 60, hillB);
  for (let i = 0; i < 46; i++) {
    const a = hash2(i, 1, 1263) * Math.PI, r = 66 + hash2(i, 2, 1264) * 62;
    const x = Math.round(C + Math.cos(a) * r), z = Math.round(C - Math.sin(a) * r), y = Math.max(LOW, topOf(g, x, z, 50));
    bigTree(g, x, y + 1, z, 5 + Math.floor(hash2(i, 3, 1265) * 4), Block.OakLog, i % 3 === 0 ? Block.GoldLeaves : i % 3 === 1 ? Block.AutumnLeaves : Block.OakLeaves, 3 + (i % 3), 1266 + i);
  }
  return done();
}
