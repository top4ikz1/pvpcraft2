/**
 * Snowfall Yard (snowy village), small size, added 2026-12-09 (owner: "make some like small maps but u can still pick
 * them").
 *
 * A village square on a snowy plateau 42 x 54 in a 64 x 64 world:
 * - in the middle, the square, with a frozen fountain (slippery ice in its basin) and market stalls round it;
 * - under the square, a frozen cellar reached by a stair down from each side;
 * - on each player's left, a log cabin with a fireplace and a loft (+4) up a stair, and a smaller cabin nearer the
 *   square;
 * - on each player's right, a watchtower with a stair inside to a roofed lookout (+11), and a smithy with a forge;
 * - snowy spruces, a well, lamp posts, log fences along the edge, snow drifts against the walls.
 * The plateau's cliffs drop into the void on every side. Snowy mountains stand all round, far off.
 */
import { Block, World, type Backdrop, type MapDef } from '../world.ts';
import { hash2 } from '../../util/rng.ts';
import {
  arena, box, crypt, descent, mountain, scenery, spruce, stairs, topOf, tower, twin, vnoise, type Grid, type Mats,
} from '../mapkit.ts';

const S = 64;
const HEIGHT = 56;
/** The snow: players stand at G + 1. */
const G = 30;
const C = S / 2;

const TOWER: Mats = { body: Block.Cobblestone, alt: Block.StoneBricks, altRate: 0.3, trim: Block.SpruceLog };

/** Under 1 on the plateau (a squarish 42 x 54 with a ragged edge). */
function plateau(x: number, z: number): number {
  const dx = Math.abs(x + 0.5 - C) / 21, dz = Math.abs(z + 0.5 - C) / 27;
  return Math.pow(dx ** 4 + dz ** 4, 0.25) + (vnoise(x, z, 4, 11) - 0.5) * 0.08;
}

/**
 * A log cabin from (x0, z0) to (x1, z1) (x1 - x0 even): plank walls `wallH` high between log corners, glass windows,
 * a door in the middle of the side facing +x, a stone fireplace and chimney at the -z end, and a snowy gable roof
 * along z. With `loft`, a plank loft over the +z end, reached by a stair.
 */
function cabin(g: Grid, x0: number, z0: number, x1: number, z1: number, wallH: number, loft: boolean): void {
  const xm = (x0 + x1) / 2;
  for (let x = x0; x <= x1; x++) {
    for (let z = z0; z <= z1; z++) {
      twin(g, x, G, z, Block.SprucePlanks);
      const edge = x === x0 || x === x1 || z === z0 || z === z1;
      const corner = (x === x0 || x === x1) && (z === z0 || z === z1);
      for (let y = G + 1; y <= G + wallH; y++) twin(g, x, y, z, corner ? Block.SpruceLog : edge ? (y === G + wallH ? Block.SpruceLog : Block.SprucePlanks) : Block.Air);
    }
  }
  // The roof: snow on top, planks under it, rising one block a step to the ridge over the middle.
  const roofAt = (x: number) => G + wallH + Math.min(x - (x0 - 1), x1 + 1 - x);
  for (let x = x0 - 1; x <= x1 + 1; x++) {
    const h = roofAt(x);
    for (let z = z0 - 1; z <= z1 + 1; z++) {
      twin(g, x, h, z, Block.Snow);
      twin(g, x, h - 1, z, Block.SprucePlanks);
    }
    // The gable ends.
    if (x >= x0 && x <= x1) for (let y = G + wallH + 1; y < h - 1; y++) for (const z of [z0, z1]) twin(g, x, y, z, Block.SprucePlanks);
  }
  twin(g, xm, roofAt(xm) - 2, z1, Block.Glass);
  // Windows: two on each long side, one in the back.
  for (const x of [x0, x1]) {
    for (const z of [z0 + 2, z1 - 2]) {
      if (x === x1 && Math.abs(z - (z0 + z1) / 2) < 2) continue;
      for (let y = G + 2; y <= G + 3; y++) twin(g, x, y, z, Block.Glass);
    }
  }
  for (let y = G + 2; y <= G + 3; y++) twin(g, xm, y, z1, Block.Glass);
  // The door, in the middle of the +x side.
  const zm = Math.floor((z0 + z1) / 2);
  for (let y = G + 1; y <= G + 2; y++) twin(g, x1, y, zm, Block.Air);
  // The fireplace at the -z end: a firebox between stone cheeks, and the chimney up through the gable.
  for (const x of [xm - 1, xm + 1]) for (let y = G + 1; y <= G + 3; y++) twin(g, x, y, z0 + 1, Block.Cobblestone);
  twin(g, xm, G + 1, z0 + 1, Block.Magma);
  twin(g, xm, G + 3, z0 + 1, Block.Cobblestone);
  for (let y = G + 1; y <= roofAt(xm) + 1; y++) twin(g, xm, y, z0, Block.Cobblestone);
  if (!loft) return;
  // The loft: planks over the +z end, at the height where the roof leaves head room in its middle.
  for (let x = x0 + 1; x <= x1 - 1; x++) for (let z = z1 - 3; z <= z1 - 1; z++) twin(g, x, G + 4, z, Block.SprucePlanks);
  for (const x of [x0 + 1, x1 - 1]) twin(g, x, G + 5, z1 - 3, Block.SpruceLog);
  stairs(g, x0 + 2, z1 - 6, G, 0, 1, 3, 1, Block.SprucePlanks);
}

/** A market stall: a counter, four posts and a snowy awning. */
function stall(g: Grid, x0: number, z0: number, x1: number, z1: number, goods: number): void {
  for (const [x, z] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]] as const) for (let y = G + 1; y <= G + 3; y++) twin(g, x, y, z, Block.SpruceLog);
  for (let x = x0 - 1; x <= x1 + 1; x++) {
    for (let z = z0 - 1; z <= z1 + 1; z++) {
      twin(g, x, G + 4, z, Block.SprucePlanks);
      twin(g, x, G + 5, z, Block.Snow);
    }
  }
  for (let x = x0 + 1; x < x1; x++) {
    twin(g, x, G + 1, z1, Block.SprucePlanks);
    if (hash2(x, z0, goods) < 0.6) twin(g, x, G + 2, z1, goods);
  }
}

/** A lamp post: a log post with a lamp on top. */
function lampPost(g: Grid, x: number, z: number): void {
  for (let y = G + 1; y <= G + 3; y++) twin(g, x, y, z, Block.SpruceLog);
  twin(g, x, G + 4, z, Block.Lamp);
}

export function snowfallYard(): MapDef {
  const w = new World(S, HEIGHT, S);
  const g = arena(w);
  const inside = (x: number, z: number, inset = 0) => plateau(x, z) <= 1 - inset;

  // ---- the plateau: snow on top, cliffs of stone streaked with ice, a ragged underside
  for (let z = 0; z < C; z++) {
    for (let x = 0; x < S; x++) {
      const d = plateau(x, z);
      if (d > 1) continue;
      const tip = hash2(x, z, 15) < 0.06 ? 1 + Math.floor(hash2(x, z, 16) * 4) : 0;
      const depth = 6 + Math.round(18 * Math.pow(1 - d, 0.5) * (0.6 + 0.8 * vnoise(x, z, 4, 13))) + tip;
      for (let y = G - depth; y <= G; y++) {
        let b: number;
        if (y === G) b = Block.Snow;
        else if (y > G - 3) b = Block.Dirt;
        else b = vnoise(x + y * 3, z, 3, 14) > 0.72 ? Block.PackedIce : Block.Stone;
        twin(g, x, y, z, b);
      }
    }
  }

  // ---- the square: cobbles in rings, the frozen fountain in the middle
  for (let z = 20; z < C; z++) {
    for (let x = 20; x < S - 20; x++) {
      const d = Math.hypot(x + 0.5 - C, z + 0.5 - C);
      if (d > 10.4) continue;
      let b: number;
      if (d > 9.4) b = Block.StoneBricks;
      else if (d > 4.4) b = vnoise(x, z, 2, 21) > 0.7 ? Block.Gravel : Block.Cobblestone;
      else if (d > 3.4) b = Block.Polished;
      else b = Block.PackedIce;
      twin(g, x, G, z, b);
      if (d > 3.4 && d <= 4.4) twin(g, x, G + 1, z, Block.Polished);
    }
  }
  // The fountain: a pedestal, a bowl frozen over, ice hanging from its rim, a frozen jet.
  box(g, 31, G + 1, 31, 32, G + 2, C - 1, Block.StoneBricks);
  for (let x = 30; x <= 33; x++) for (let z = 30; z < C; z++) twin(g, x, G + 3, z, x === 30 || x === 33 || z === 30 ? Block.ChiseledBricks : Block.Ice);
  for (const [x, z] of [[30, 30], [33, 30], [31, 30]] as const) twin(g, x, G + 2, z, Block.Ice);
  box(g, 31, G + 4, 31, 32, G + 4, C - 1, Block.Ice);
  twin(g, 31, G + 5, 31, Block.BlueIce);
  twin(g, 32, G + 5, 31, Block.BlueIce);
  // Stalls round the square and lamp posts where the paths come in.
  stall(g, 24, 23, 27, 25, Block.SpruceLog);
  stall(g, 36, 23, 39, 25, Block.Planks);
  for (const [x, z] of [[29, 21], [35, 21], [22, 34], [22, 29]] as const) lampPost(g, x, z);

  // ---- the frozen cellar under the square: a stair down from each side
  crypt(g, 26, 26, 37, 37, G - 6, 3, { body: Block.StoneBricks, alt: Block.PackedIce, altRate: 0.4 }, Block.PackedIce, 31);
  for (const [x, z] of [[28, 28], [35, 28]] as const) {
    for (let y = G - 5; y <= G - 3; y++) twin(g, x, y, z, y === G - 4 ? Block.Glowstone : Block.StoneBricks);
  }
  descent(g, 19, 31, G, 1, 0, 6, 2, Block.StoneBricks);
  // A rail of logs along both sides of each stair where it is open to the sky.
  for (let x = 20; x <= 22; x++) for (const z of [30, 33]) twin(g, x, G + 1, z, Block.SpruceLog);

  // ---- the spawn yard and the path to the square
  for (let z = 8; z <= 21; z++) {
    for (let x = 29; x <= 35; x++) {
      if (!inside(x, z)) continue;
      const d = Math.hypot(x + 0.5 - C, (z + 0.5 - 12) * 1.2);
      if (z <= 16 ? d > 4.2 : x === 29 || x === 35) continue;
      twin(g, x, G, z, d < 2 ? Block.Polished : vnoise(x, z, 2, 41) > 0.6 ? Block.Gravel : Block.Cobblestone);
    }
  }
  // The well beside the path: a stone ring, water in it, two posts and a little roof.
  {
    const x0 = 36, z0 = 17;
    for (let x = x0; x <= x0 + 2; x++) {
      for (let z = z0; z <= z0 + 2; z++) {
        const mid = x === x0 + 1 && z === z0 + 1;
        twin(g, x, G + 1, z, mid ? Block.Air : Block.Cobblestone);
        if (mid) for (let y = G - 3; y <= G; y++) twin(g, x, y, z, Block.Water);
      }
    }
    for (const x of [x0, x0 + 2]) for (let y = G + 2; y <= G + 3; y++) twin(g, x, y, z0 + 1, Block.SpruceLog);
    for (let x = x0 - 1; x <= x0 + 3; x++) for (let z = z0; z <= z0 + 2; z++) twin(g, x, G + 4, z, z === z0 + 1 ? Block.SprucePlanks : Block.Snow);
  }

  // ---- the cabins on each player's left
  cabin(g, 16, 10, 22, 18, 5, true);
  cabin(g, 14, 23, 20, 29, 4, false);
  // A woodpile by the big cabin, and paths to the cabins' doors and the tower's.
  for (const [x, z, h] of [[23, 10, 2], [23, 11, 1], [24, 10, 1]] as const) for (let y = G + 1; y <= G + h; y++) twin(g, x, y, z, Block.SpruceLog);
  for (let x = 23; x <= 28; x++) if (w.get(x, G, 14) === Block.Snow) twin(g, x, G, 14, Block.Path);
  for (let x = 21; x <= 25; x++) if (w.get(x, G, 26) === Block.Snow) twin(g, x, G, 26, Block.Path);
  for (let x = 37; x <= 40; x++) if (w.get(x, G, 11) === Block.Snow) twin(g, x, G, 11, Block.Path);

  // ---- the watchtower on each player's right, with a roof over its lookout
  tower(g, 41, 8, G, 7, 11, TOWER, 3, 0, 51);
  box(g, 42, G, 9, 46, G, 13, Block.SprucePlanks);
  for (const [x, z] of [[41, 8], [47, 8], [41, 14], [47, 14]] as const) for (let y = G + 12; y <= G + 13; y++) twin(g, x, y, z, Block.SpruceLog);
  // A pyramid roof: planks, with snow on every step's open edge and on the top.
  for (let k = 0; k <= 4; k++) {
    for (let x = 40 + k; x <= 48 - k; x++) {
      for (let z = 7 + k; z <= 15 - k; z++) {
        const rim = x === 40 + k || x === 48 - k || z === 7 + k || z === 15 - k;
        twin(g, x, G + 14 + k, z, rim || k === 4 ? Block.Snow : Block.SprucePlanks);
      }
    }
  }

  // ---- the smithy on each player's right: an open workshop with a forge, an anvil and a trough
  {
    const x0 = 41, z0 = 19, x1 = 47, z1 = 24;
    for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) twin(g, x, G, z, Block.Cobblestone);
    for (const [x, z] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]] as const) for (let y = G + 1; y <= G + 3; y++) twin(g, x, y, z, Block.SpruceLog);
    for (let x = x0 - 1; x <= x1 + 1; x++) {
      for (let z = z0 - 1; z <= z1 + 1; z++) {
        twin(g, x, G + 4, z, Block.SprucePlanks);
        twin(g, x, G + 5, z, Block.Snow);
      }
    }
    // The forge against the back: a stone hearth, embers on it, a chimney through the roof.
    box(g, x1 - 2, G + 1, z0, x1, G + 1, z0 + 1, Block.Cobblestone);
    twin(g, x1 - 1, G + 2, z0, Block.Magma);
    twin(g, x1 - 1, G + 2, z0 + 1, Block.Magma);
    for (const x of [x1 - 2, x1]) twin(g, x, G + 2, z0, Block.Cobblestone);
    for (let y = G + 3; y <= G + 7; y++) twin(g, x1 - 1, y, z0, Block.Cobblestone);
    twin(g, x1 - 1, G + 3, z0 + 1, Block.Cobblestone);
    // The anvil and the trough.
    twin(g, 43, G + 1, 22, Block.Blackstone);
    twin(g, 44, G + 1, 22, Block.BlackstoneBricks);
    for (let x = x0; x <= x0 + 2; x++) twin(g, x, G + 1, z1 + 2, x === x0 + 1 ? Block.Water : Block.SprucePlanks);
  }

  // ---- spruces, fences along the edge, snow drifts
  for (const [x, z, h] of [[25, 18, 7], [48, 28, 7], [38, 6, 6]] as const) spruce(g, x, topOf(g, x, z, G + 2) + 1, z, h, true, 60 + x);
  // Log fences along the back edge and the sides near the spawn: posts two high, a rail between, a gap now and then.
  for (let z = 4; z < 24; z++) {
    for (let x = 0; x < S; x++) {
      if (!inside(x, z) || inside(x, z - 1) && inside(x - 1, z) && inside(x + 1, z)) continue;
      if (w.get(x, G + 1, z) !== Block.Air || w.get(x, G, z) !== Block.Snow) continue;
      const i = x + z;
      if (hash2(Math.floor(i / 5), 7, 61) < 0.25) continue;
      twin(g, x, G + 1, z, i % 3 === 0 ? Block.SpruceLog : Block.SprucePlanks);
      if (i % 3 === 0) twin(g, x, G + 2, z, Block.SpruceLog);
    }
  }
  // Drifts: a bank of snow along the outside of every wall (three high and more than one block long), under open sky.
  const tall = (x: number, z: number) => w.solid(x, G + 1, z) && w.solid(x, G + 2, z) && w.solid(x, G + 3, z);
  const open = (x: number, z: number) => { for (let y = G + 2; y < HEIGHT; y++) if (w.solid(x, y, z)) return false; return true; };
  for (let z = 4; z < C; z++) {
    for (let x = 0; x < S; x++) {
      if (w.get(x, G, z) !== Block.Snow || w.get(x, G + 1, z) !== Block.Air || !open(x, z)) continue;
      let wall = false;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const wx = x + dx, wz = z + dz;
        if (tall(wx, wz) && (tall(wx + dz, wz + dx) || tall(wx - dz, wz - dx))) wall = true;
      }
      if (wall) twin(g, x, G + 1, z, Block.Snow);
    }
  }

  return {
    id: 'snowfall_yard',
    name: 'Snowfall Yard',
    theme: 'Snowy village',
    world: w,
    spawns: [
      { x: C, y: G + 1, z: 12, yaw: 0 },
      { x: C, y: G + 1, z: S - 12, yaw: 180 },
    ],
    view: { x: C - 28, y: G + 20, z: C - 30, yaw: 315, pitch: 25 },
    skyTop: 0x6c9cd8,
    skyHorizon: 0xdde8f4,
    fog: 0xd6e2ee,
    voidY: G - 30,
    below: 'void',
    notes: {
      size: '64 x 64 blocks (the plateau 42 x 54)',
      hazards: 'The void past the cliffs on every side (log fences along parts of the edge); slippery ice in the fountain\'s basin and on the cellar floor',
      features: 'A village square with a frozen fountain and market stalls in the middle, a frozen cellar under it (a stair down from each side), a log cabin with a fireplace and a loft (+4) and a smaller cabin on each player\'s left, a watchtower with a stair inside to a roofed lookout (+11) and a smithy with a forge on the right, a well, snowy spruces, lamp posts',
    },
    backdrop: snowfallScenery,
  };
}

function snowfallScenery(): Backdrop {
  const H = 96;
  const { g, done } = scenery(S, 80, H);
  const snowy = (x: number, y: number, z: number, under: number, top: number) => {
    if (under === 0) return top > G + 6 || vnoise(x, z, 4, 71) > 0.35 ? Block.Snow : Block.Stone;
    if (under < 3 && top > G + 4) return Block.Snow;
    return vnoise(x + y, z, 5, 72) > 0.74 ? Block.PackedIce : Block.Stone;
  };
  mountain(g, -40, 18, 24, G + 40, G - 24, 300, H, snowy);
  mountain(g, 26, -44, 22, G + 34, G - 24, 301, H, snowy);
  mountain(g, -36, -36, 18, G + 46, G - 24, 302, H, snowy);
  // Spruce woods on the lower slopes.
  for (let i = 0; i < 18; i++) {
    const a = hash2(i, 3, 310) * Math.PI * 2, r = 52 + hash2(i, 4, 311) * 22;
    const x = Math.round(C + Math.cos(a) * r), z = Math.round(C + Math.sin(a) * r);
    const top = topOf(g, x, z, H - 12);
    if (top < G - 20 || top > G + 22) continue;
    spruce(g, x, top + 1, z, 6 + Math.floor(hash2(i, 5, 312) * 3), true, 320 + i);
  }
  return done();
}
