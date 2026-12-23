/**
 * Twin Castles, for Capture the Flag (stage 7, 2026-12-23): two whole castles face each other over a river.
 *
 * A green tableland 60 x 118 in a 128 x 128 world; the flags stand 80 apart, each on a round stone in its own courtyard.
 * Three ways into a castle: the wide front gate and a small door in each side wall; steps lead up to the walk on the walls.
 * Three ways over the river: the arched stone bridge in the middle, a plank bridge near each edge. Between river and wall
 * lies open meadow with siege engines, tents and carts to fight round. A pad outside throws you over the wall into the
 * yard, one inside throws you out again: the quick way home with the flag.
 */
import { Block, World, type Backdrop, type MapDef } from '../world.ts';
import { hash2 } from '../../util/rng.ts';
import { arena, box, decorate, mountain, scenery, solidAt, spruce, stairs, topOf, tree, twin, vnoise, type Grid } from '../mapkit.ts';
import { edgeVines, falls, lay, onLine, oval, terrain } from './openkit.ts';
import { post } from './funkit.ts';
import { ball, sweep } from './propkit.ts';
import { bases, dye, pad } from './goalkit.ts';

const S = 128, HEIGHT = 66, G = 24, C = S / 2, LOW = 9;
/** The castle's outer faces, how thick its walls are and how high their walk is. */
const X0 = C - 21, X1 = C + 20, BACK = C - 53, FRONT = C - 27, THICK = 3, WALL = 5;
const FLAG_Z = C - 40;

const stone = (x: number, y: number, z: number, seed: number) => {
  const v = vnoise(x + y * 2, z - y, 3, seed);
  return v < 0.24 ? Block.Cobblestone : v > 0.86 ? Block.CrackedBricks : v > 0.8 ? Block.MossyBricks : Block.StoneBricks;
};

/** A round tower under a pointed roof in the team's color, with a gold tip. It is solid: nobody hides in it. */
function spire(g: Grid, x: number, z: number, h: number, r: number, roof: number, seed: number): void {
  post(g, x, G + 1, z, h, () => r, (k, a, d) => {
    if (d < r - 1.6) return Block.StoneBricks;
    // Slits all round, and a ring under the roof.
    if (k === h - 1) return Block.ChiseledBricks;
    if (k > 3 && k % 5 === 1 && Math.abs(Math.sin(a * 2)) < 0.2) return Block.LitWindow;
    return stone(Math.floor(x + Math.cos(a) * d), k, Math.floor(z + Math.sin(a) * d), seed);
  });
  post(g, x, G + 1 + h, z, 1, () => r + 1, () => Block.SprucePlanks);
  post(g, x, G + 2 + h, z, roof, (k) => Math.max(0.55, (r + 1.1) * (1 - k / roof)), (k) => (k % 4 === 3 ? Block.WoolWhite : Block.WoolBlue));
  twin(g, Math.floor(x), G + 2 + h + roof, Math.floor(z), Block.Gold);
}

/** A tall banner flat on a wall, its face at `z`: gold on top, cloth with a white stripe, a notched end. */
function banner(g: Grid, x: number, y: number, z: number, h: number): void {
  for (let k = 0; k < h; k++) for (let u = 0; u < 3; u++) {
    if (k === h - 1 && u === 1) continue;
    twin(g, x + u, y - k, z, k === 0 ? Block.Gold : u === 1 && k < h - 2 ? Block.WoolWhite : Block.WoolBlue);
  }
}

/** A siege engine: a frame on wheels, a long arm tipped back with a stone in its sling and a weight at the other end. */
function trebuchet(g: Grid, x: number, y: number, z: number): void {
  for (const u of [-2, 2]) {
    box(g, x + u, y + 1, z - 4, x + u, y + 1, z + 4, Block.SpruceLog);
    for (const v of [-3, 3]) for (let k = 0; k < 2; k++) for (let j = 0; j < 2; j++) twin(g, x + u + (u > 0 ? 1 : -1), y + k, z + v + j - (v > 0 ? 1 : 0), Block.SprucePlanks);
    sweep(g, [[x + u + 0.5, y + 2, z - 2.5], [x + u + 0.5, y + 8, z + 0.5]], () => 0.45, Block.OakLog, false);
    sweep(g, [[x + u + 0.5, y + 2, z + 3.5], [x + u + 0.5, y + 8, z + 0.5]], () => 0.45, Block.OakLog, false);
  }
  box(g, x - 2, y + 8, z, x + 2, y + 8, z, Block.Metal);
  sweep(g, [[x + 0.5, y + 5.5, z + 4.5], [x + 0.5, y + 8.5, z + 0.5], [x + 0.5, y + 14.5, z - 7.5]], () => 0.6, Block.SpruceLog, false);
  box(g, x - 1, y + 3, z + 4, x + 1, y + 5, z + 6, Block.Cobblestone);
  ball(g, x + 0.5, y + 14.5, z - 8.5, 1.5, Block.Stone);
  box(g, x - 1, y + 1, z - 1, x + 1, y + 1, z + 1, Block.SprucePlanks);
}

/** A round camp tent, open in front (towards +z): white and team cloth in turns, a pole with a pennant. */
function tent(g: Grid, x: number, y: number, z: number, r: number): void {
  post(g, x, y, z, 3, () => r, (_k, a, d) => (d < r - 1.1 || Math.abs(a - Math.PI / 2) < 0.55 ? 0 : Math.floor(((a + Math.PI) / Math.PI) * 5) % 2 ? Block.WoolBlue : Block.WoolWhite));
  post(g, x, y + 3, z, 5, (k) => r + 0.8 - k * ((r + 0.3) / 5), (k, a, d) => (d < r - 0.9 - k * ((r + 0.3) / 5) && k < 4 ? 0 : Math.floor(((a + Math.PI) / Math.PI) * 5) % 2 ? Block.WoolBlue : Block.WoolWhite));
  for (let k = 8; k < 11; k++) twin(g, Math.floor(x), y + k, Math.floor(z), Block.OakLog);
  twin(g, Math.floor(x) + 1, y + 10, Math.floor(z), Block.WoolBlue);
}

export function twinCastles(): MapDef {
  const w = new World(S, HEIGHT, S), g = arena(w);
  const t = terrain({
    S, seed: 2101, spawn: [C, BACK + 8], shape: oval(S, 30.5, 59.5, 5, 0.07, 2102), hills: [{ x: C + 24, z: C - 17, r: 7, rz: 9, h: 2, flat: 0.4 }, { x: C - 24, z: C - 13, r: 6, rz: 7, h: 1, flat: 0.5 }],
    pools: [{ x: C - 44, z: C, x2: C + 44, z2: C, r: 4.4, mid: true, depth: 2, bed: Block.Gravel, toEdge: true }],
  });
  const inside = (x: number, z: number) => x >= X0 && x < X1 && z >= BACK && z < FRONT;
  const road = (x: number, z: number) => onLine(x, z, [[C, FRONT], [C, C]], 2.7, 0.8, 2103) || onLine(x, z, [[C, C - 11], [C - 14, C - 9], [C - 22, C - 6], [C - 22, C]], 1.3, 0.7, 2104) || onLine(x, z, [[C, C - 11], [C + 13, C - 8], [C + 22, C - 6], [C + 22, C]], 1.3, 0.7, 2105)
    || onLine(x, z, [[X0, C - 38], [X0 - 4, C - 30], [C - 20, C - 11]], 1.2, 0.7, 2106) || onLine(x, z, [[X1, C - 38], [X1 + 4, C - 30], [C + 18, C - 10]], 1.2, 0.7, 2107);
  lay(g, t, G, () => LOW - 1, (x, y, z, under) => {
    const v = hash2(x, z, 2108);
    if (under === 0) {
      if (inside(x, z)) {
        const d = Math.hypot(x + 0.5 - C, z + 0.5 - FLAG_Z);
        if (d < 9 && d >= 8) return Block.ChiseledBricks;
        if (Math.abs(x + 0.5 - C) < 3 || d < 8) return (x + z) % 2 ? Block.Polished : v < 0.2 ? Block.CrackedBricks : Block.StoneBricks;
        return v < 0.24 ? Block.Gravel : v < 0.5 ? Block.MossyCobblestone : Block.Cobblestone;
      }
      return road(x, z) ? (v < 0.22 ? Block.Gravel : Block.Path) : Block.Grass;
    }
    if (under < 3) return Block.Dirt;
    return vnoise(x + y, z - y, 5, 2109) > 0.68 ? Block.Cobblestone : Block.Stone;
  });
  falls(g, t, G, LOW);
  edgeVines(g, t, G, 2110, 0.3, 7);

  // ------------------------------------------------------------------ the castle
  const gate = (x: number) => x >= C - 3 && x < C + 3, door = (z: number) => z >= C - 40 && z < C - 37;
  for (let x = X0; x < X1; x++) for (let z = BACK; z < FRONT; z++) {
    const side = x < X0 + THICK || x >= X1 - THICK, end = z < BACK + THICK || z >= FRONT - THICK;
    if (!side && !end) continue;
    const face = x === X0 || x === X1 - 1 || z === BACK || z === FRONT - 1;
    for (let k = 1; k <= WALL; k++) {
      // The gate is six wide and four high under a round top; the side doors three wide and three high.
      if (z >= FRONT - THICK && gate(x) && (k < 4 || (k === 4 && x > C - 3 && x < C + 2))) continue;
      if (side && door(z) && k < 4) continue;
      twin(g, x, G + k, z, k === WALL && !face ? Block.Polished : k === 1 ? Block.Cobblestone : stone(x, k, z, 2111));
    }
    if (!face) continue;
    twin(g, x, G + WALL + 1, z, Block.StoneBricks);
    if ((((z === FRONT - 1 || z === BACK ? x : z) % 4) + 4) % 4 < 2) twin(g, x, G + WALL + 2, z, Block.StoneBricks);
  }
  // Teeth of the raised portcullis, and a gatehouse over it.
  for (let x = C - 3; x < C + 3; x++) {
    if (x % 2 === 0) twin(g, x, G + 4, FRONT - 2, Block.Metal);
    twin(g, x, G + 5, FRONT - 2, Block.Metal);
  }
  box(g, C - 5, G + WALL + 1, FRONT - 3, C + 4, G + WALL + 4, FRONT - 1, Block.StoneBricks);
  for (let x = C - 5; x <= C + 4; x++) if (x % 2 === 0) twin(g, x, G + WALL + 5, FRONT - 1, Block.StoneBricks);
  box(g, C - 1, G + WALL + 2, FRONT - 1, C, G + WALL + 3, FRONT - 1, Block.LitWindow);
  for (const x of [C - 6, C + 6]) spire(g, x, FRONT - 1.5, 12, 2.6, 7, 2112);
  for (const x of [X0 + 1.5, X1 - 1.5]) spire(g, x, FRONT - 1.5, 14, 4.4, 10, 2113);
  for (const x of [X0 + 1.5, X1 - 1.5]) spire(g, x, BACK + 1.5, 11, 4, 9, 2114);
  for (const x of [C - 15, C - 11, C + 8, C + 12]) banner(g, x, G + 5, FRONT, 4);
  // Two flights of steps to the walk, along the side walls inside.
  stairs(g, X0 + THICK, C - 34, G, 0, 1, WALL, 2, Block.Polished);
  stairs(g, X1 - THICK - 2, C - 34, G, 0, 1, WALL, 2, Block.Polished);

  // The great hall behind the yard: a tall front with lit windows and a steep roof between two high towers.
  const hz = BACK - 1;
  for (let x = C - 13; x < C + 13; x++) for (let z = hz - 5; z <= hz; z++) for (let k = 1; k <= 15; k++) {
    const u = Math.abs(x + 0.5 - C);
    const win = z === hz && k > 6 && k < 13 && Math.floor(u) % 4 === 1 && k !== 9;
    if (t.inside(x, z)) twin(g, x, G + k, z, win ? Block.LitWindow : k === 15 || k === 6 ? Block.ChiseledBricks : stone(x, k, z, 2115));
  }
  for (let k = 0; k < 7; k++) for (let x = C - 14 + k * 2; x < C + 14 - k * 2; x++) for (let z = hz - 6 + (k >> 1); z <= hz + 1 - (k >> 1); z++) if (t.inside(x, z)) twin(g, x, G + 16 + k, z, Block.WoolBlue);
  for (const x of [C - 14, C + 14]) spire(g, x, hz - 2, 21, 3.6, 12, 2116);
  spire(g, C, hz - 3, 26, 2.8, 11, 2117);
  // A round window with the team's color over the yard.
  post(g, C, G + 1, BACK + THICK - 0.5, 1, () => 0.6, () => 0);
  banner(g, C - 7, G + 5, BACK + THICK, 4);
  banner(g, C + 4, G + 5, BACK + THICK, 4);

  // The flag's stone, and what stands about the yard: a well, stalls, straw men to train on, crates.
  post(g, C, G + 1, FLAG_Z, 1, () => 3.4, (_k, _a, d) => (d < 1.2 ? Block.Gold : d < 2.3 ? Block.WoolBlue : Block.ChiseledBricks));
  const well = [C - 12.5, C - 45.5] as const;
  post(g, well[0], G + 1, well[1], 1, () => 2, (_k, _a, d) => (d < 1 ? Block.Water : Block.Cobblestone));
  for (const u of [-2, 1]) box(g, Math.floor(well[0]) + u, G + 2, Math.floor(well[1]), Math.floor(well[0]) + u, G + 4, Math.floor(well[1]), Block.OakLog);
  box(g, Math.floor(well[0]) - 2, G + 5, Math.floor(well[1]) - 1, Math.floor(well[0]) + 1, G + 5, Math.floor(well[1]) + 1, Block.SprucePlanks);
  for (const [x, z] of [[C + 10, C - 46], [C + 13, C - 43]] as const) {
    box(g, x, G + 1, z, x, G + 2, z, Block.Hay);
    twin(g, x, G + 3, z, Block.Pumpkin);
  }
  for (const [x, y, z, b] of [[C + 14, 1, C - 36, Block.SprucePlanks], [C + 15, 1, C - 36, Block.SprucePlanks], [C + 15, 2, C - 36, Block.LightPlanks], [C - 16, 1, C - 41, Block.Hay], [C - 16, 1, C - 42, Block.Hay], [C - 16, 2, C - 42, Block.Hay]] as const) twin(g, x, G + y, z, b);

  // ------------------------------------------------------------------ the river and the meadow
  // The stone bridge: up two steps, a parapet, an open arch under it.
  for (let z = C - 8; z < C; z++) for (let x = C - 4; x < C + 4; x++) {
    const h = z < C - 7 ? 0 : z < C - 5 ? 1 : 2, rim = x === C - 4 || x === C + 3;
    if (!h) continue;
    twin(g, x, G + h, z, hash2(x, z, 2118) < 0.2 ? Block.MossyBricks : rim ? Block.StoneBricks : Block.Polished);
    if (h === 2) twin(g, x, G + 1, z, z < C - 3 ? Block.StoneBricks : Block.Air);
    if (rim) twin(g, x, G + h + 1, z, z === C - 7 || z === C - 1 ? Block.ChiseledBricks : Block.StoneBricks);
  }
  for (const x of [C - 4, C + 3]) twin(g, x, G + 3, C - 7, Block.Lamp);
  // A plank bridge near each edge, level with the grass.
  for (let z = C - 6; z < C; z++) for (let x = C - 24; x < C - 20; x++) twin(g, x, G, z, hash2(x, z, 2119) < 0.25 ? Block.SprucePlanks : Block.Planks);
  for (const x of [C - 24, C - 21]) for (const z of [C - 6, C - 2]) box(g, x, G + 1, z, x, G + 1, z, Block.OakLog);
  trebuchet(g, C - 13, G, C - 17);
  tent(g, C + 19, topOf(g, C + 17, C - 14, G + 4) + 1, C - 17.5, 4);
  // A hay cart, carts' wheels, barrels, standing stones and a camp fire's ring.
  box(g, C + 6, G + 1, C - 14, C + 9, G + 1, C - 12, Block.SprucePlanks);
  box(g, C + 7, G + 2, C - 14, C + 9, G + 2, C - 12, Block.Hay);
  for (const [x, z] of [[C + 6, C - 15], [C + 9, C - 15], [C + 6, C - 11], [C + 9, C - 11]] as const) twin(g, x, G + 1, z, Block.SpruceLog);
  for (const [x, z, r] of [[C - 25, C - 21, 1.6], [C + 26, C - 28, 1.8], [C - 5, C - 12, 1.1]] as const) ball(g, x, topOf(g, Math.floor(x), Math.floor(z), G + 4) + 1, z, r, Block.MossyCobblestone);
  for (const [x, z, h] of [[C - 26, C - 34, 6], [C + 25, C - 19, 6], [C + 26, C - 41, 5], [C - 26, C - 47, 6]] as const) tree(g, x, topOf(g, x, z, G + 4) + 1, z, h, Block.OakLog, Block.OakLeaves, 2120 + h + x);
  // Banner poles along the road.
  for (const [x, z] of [[C - 5, C - 22], [C + 4, C - 22]] as const) {
    box(g, x, G + 1, z, x, G + 6, z, Block.OakLog);
    for (let k = 3; k <= 6; k++) twin(g, x + (x < C ? -1 : 1), G + k, z, k === 4 ? Block.WoolWhite : Block.WoolBlue);
  }
  for (let z = 0; z < C; z++) for (let x = 0; x < S; x++) {
    if (!t.inside(x, z) || t.pool(x, z)) continue;
    const y = G + t.level(x, z), v = hash2(x, z, 2121), meadow = vnoise(x, z, 6, 2122) > 0.58;
    if (g.get(x, y, z) !== Block.Grass || solidAt(g, x, y + 1, z)) continue;
    if (v < (meadow ? 0.34 : 0.1)) decorate(g, x, y + 1, z, v < 0.05 ? Block.FlowerYellow : v < 0.08 ? Block.FlowerRed : Block.TallGrass);
  }

  // Over the wall into the yard, and out of it again.
  pad(w, g, C + 10, G, C - 16, [0, 1.25, -1.5]);
  pad(w, g, C - 10, G, C - 39, [0, 1.25, 1.5]);
  dye(w, false);

  const y = G + 1, spawns = [-6, 5, -12, 11, -2, 1].map((u) => ({ x: C + u + 0.5, y, z: C - 47.5, yaw: 0 }));
  return {
    id: 'twin_castles', name: 'Twin Castles', theme: 'Castles', world: w,
    spawns: [{ x: C, y, z: C - 24, yaw: 0 }, { x: C, y, z: C + 24, yaw: 180 }],
    bases: bases(S, false, { spawns, flag: { x: C, y: G + 2, z: FLAG_Z } }),
    view: { x: C + 58, y: G + 40, z: C - 30, yaw: 63, pitch: 31 },
    skyTop: 0x4a8fdc, skyHorizon: 0xdcebf4, fog: 0xcfe0ea, voidY: LOW + 2, below: 'void',
    notes: {
      size: '128 x 128 blocks (the tableland 60 x 118); the flags stand 80 apart',
      hazards: 'The cliff all round (out); the river slows whoever swims; five blocks down from the walls',
      features: 'For each team a castle with a yard 35 x 20: a front gate six wide, a door in each side wall, steps to a walk on the walls (+5), the flag on a round stone (+1), places to come back behind it. A river with a stone bridge (+2) and two plank bridges. In each meadow a siege engine, a tent, a hay cart and trees',
      pads: 'Two for each team: outside the wall, right of the gate, over it into the yard; inside, left of the flag, over it and out',
    },
    backdrop: valley,
    plane: { y: LOW + 0.85, tile: 'grass_top', fill: 0x5d8f45 },
  };
}

/** A valley with villages, woods and hills. */
function valley(): Backdrop {
  const { g, done } = scenery(S, 104, 76);
  const slope = (peak: number) => (x: number, y: number, z: number, under: number, top: number) => {
    if (top > LOW + peak * 0.6 + vnoise(x, z, 5, 2130) * 6) return under < 2 ? Block.Snow : Block.Stone;
    return y > LOW + peak * 0.36 ? (vnoise(x + y, z, 5, 2131) > 0.6 ? Block.Gravel : Block.Stone) : under === 0 ? Block.Grass : Block.Dirt;
  };
  for (const [x, z, R, p] of [[C - 104, C - 26, 38, 60], [C + 106, C - 50, 36, 54], [C - 60, C - 118, 34, 56], [C + 22, C - 122, 36, 46], [C - 100, C + 30, 30, 40]] as const) mountain(g, x, z, R, LOW + p, LOW - 1, 2132 + R, 76, slope(p));
  // Cottages with thatched roofs, and a mill.
  for (const [x, z, r] of [[C + 62, C - 8, 0], [C + 72, C - 20, 1], [C + 60, C + 14, 1], [C - 66, C - 48, 0], [C - 74, C - 62, 1]] as const) {
    const a = r ? 4 : 3, b = r ? 3 : 4;
    box(g, x - a, LOW, z - b, x + a, LOW + 4, z + b, Block.WoolWhite);
    for (const [u, v] of [[-a, -b], [-a, b], [a, -b], [a, b]] as const) box(g, x + u, LOW, z + v, x + u, LOW + 4, z + v, Block.SpruceLog);
    for (let k = 0; k <= Math.min(a, b) + 1; k++) box(g, x - (r ? a + 1 : a + 1 - k), LOW + 5 + k, z - (r ? b + 1 - k : b + 1), x + (r ? a + 1 : a + 1 - k), LOW + 5 + k, z + (r ? b + 1 - k : b + 1), Block.Hay);
    twin(g, x, LOW + 2, z + b, Block.LitWindow);
  }
  for (let i = 0; i < 80; i++) {
    const a = hash2(i, 1, 2133) * Math.PI, r = 80 + hash2(i, 2, 2134) * 60, x = Math.round(C + Math.cos(a) * r), z = Math.round(C - Math.sin(a) * r), y = Math.max(LOW, topOf(g, x, z, 60));
    if (y > LOW + 22 || (y === LOW && solidAt(g, x, LOW + 1, z))) continue;
    if (i % 3) spruce(g, x, y + 1, z, 8 + Math.floor(hash2(i, 3, 2135) * 7), false, 2136 + i);
    else tree(g, x, y + 1, z, 6 + (i % 4), Block.OakLog, Block.OakLeaves, 2137 + i);
  }
  return done();
}
