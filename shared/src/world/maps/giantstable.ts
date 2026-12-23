/**
 * Giant's Table (a giant's dining room), medium arena, 2026-12-22 (owner: replace the neon and lava maps "with something
 * cooler").
 *
 * You are as small as a toy soldier on a dinner table, 42 x 60 in a 96 x 96 world; spawns 46 apart. A red runner lies down
 * the middle of the table. On it stands a layer cake (+3) with a slice cut out, so you can climb it; each half has a plate
 * with a loaf of bread, a wedge of cheese to climb (+5), a mug, a candle, a knife and lumps of sugar. Over the edge it is
 * a long way down to the floor. The room is round it: tall windows, shelves with books, a chair at each end.
 */
import { Block, World, type Backdrop, type MapDef } from '../world.ts';
import { hash2 } from '../../util/rng.ts';
import { arena, box, scenery, twin } from '../mapkit.ts';
import { oval } from './openkit.ts';
import { disc } from './propkit.ts';

const S = 96, HEIGHT = 48, G = 24, C = S / 2, SPAWN_Z = C - 23;
const TX = 21, TZ = 30;
const FLOOR = 2;

export function giantsTable(): MapDef {
  const w = new World(S, HEIGHT, S);
  const g = arena(w);
  const top = oval(S, TX, TZ, 9, 0, 1);
  for (let z = 0; z < C; z++) for (let x = 0; x < S; x++) {
    if (top(x, z) >= 1) continue;
    const dx = Math.abs(x + 0.5 - C), dz = Math.abs(z + 0.5 - C);
    const edge = dx > TX - 2 || dz > TZ - 2;
    // The runner: red cloth with a white border and blue diamonds.
    const cloth = dx < 7 ? (dx > 6 ? Block.WoolWhite : dx > 5 ? Block.WoolBlue : (Math.floor(dz) % 12) + dx < 2.6 || 12 - (Math.floor(dz) % 12) + dx < 2.6 ? Block.WoolWhite : Block.WoolRed) : 0;
    twin(g, x, G, z, cloth || (edge ? Block.SprucePlanks : Block.Planks));
    for (let y = G - 2; y < G; y++) twin(g, x, y, z, edge ? Block.SprucePlanks : Block.Planks);
  }
  // The runner hangs over both ends, with a fringe.
  for (let x = C - 7; x < C + 7; x++) for (let y = G - 6 - (x % 2 === 0 ? 1 : 0); y <= G; y++) twin(g, x, y, C - TZ - 1, y < G - 5 ? Block.WoolWhite : Math.abs(x + 0.5 - C) > 6 ? Block.WoolWhite : Block.WoolRed);
  // Legs.
  for (const x of [C - 19, C + 15]) box(g, x, FLOOR, C - 28, x + 3, G - 3, C - 25, Block.SpruceLog);

  // The cake: three layers high; the cut slice makes two steps up on each side.
  for (let z = C - 7; z < C; z++) for (let x = C - 7; x < C + 7; x++) {
    const px = x + 0.5 - C, pz = z + 0.5 - C, d = Math.hypot(px, pz);
    if (d >= 6.6) continue;
    const a = (Math.atan2(-pz, px) * 180) / Math.PI;
    const h = a > 35 && a < 62 ? 1 : a >= 62 && a < 90 ? 2 : 3;
    for (let k = 1; k <= h; k++) twin(g, x, G + k, z, Block.Cake);
    if (h === 3 && d > 4.6 && d < 5.8 && Math.floor(a / 30) % 2 === 0 && Math.abs((a % 30) - 15) < 6) twin(g, x, G + 4, z, Block.WoolRed);
  }
  for (const [x, z] of [[C - 3, C - 2], [C - 1, C - 1]] as const) {
    twin(g, x, G + 4, z, Block.WoolBlue);
    twin(g, x, G + 5, z, Block.WoolBlue);
    twin(g, x, G + 6, z, Block.Glowstone);
  }
  // A plate with a loaf and a cut slice on it.
  disc(C + 13, C - 12, 6.6, (x, z, d) => twin(g, x, G + 1, z, d > 4.6 && d < 5.4 ? Block.WoolBlue : Block.WoolWhite));
  for (let x = C + 10; x < C + 16; x++) for (let z = C - 14; z < C - 10; z++) for (let k = 2; k <= 4; k++) {
    if (k === 4 && (x === C + 10 || x === C + 15 || z === C - 14 || z === C - 11)) continue;
    twin(g, x, G + k, z, Block.Bread);
  }
  box(g, C + 8, G + 2, C - 14, C + 8, G + 2, C - 11, Block.Bread);
  // A wedge of cheese: a ramp from the table up to five blocks.
  for (let i = 0; i < 9; i++) for (let v = -4; v < 4; v++) {
    const wide = 1 + i * 0.42;
    if (Math.abs(v + 0.5) > wide) continue;
    for (let k = 1; k <= Math.min(5, 1 + Math.floor(i * 0.62)); k++) twin(g, C - 17 + v + 1, G + k, C - 6 - i, Block.Cheese);
  }
  // A candle in a gold dish.
  disc(C - 14, C - 23, 2.8, (x, z) => twin(g, x, G + 1, z, Block.Gold));
  for (let k = 2; k <= 9; k++) disc(C - 14, C - 23, 1.3, (x, z) => twin(g, x, G + k, z, Block.WoolWhite));
  for (let k = 10; k <= 11; k++) twin(g, C - 14, G + k, C - 23, Block.Glowstone);
  // A mug with a handle, nearly full of tea.
  disc(C + 13, C - 24, 3.2, (x, z, d) => { for (let k = 1; k <= 6; k++) if (d > 2.1 || k < 6) twin(g, x, G + k, z, d > 2.1 ? (k === 5 || k === 2 ? Block.WoolWhite : Block.WoolBlue) : Block.Dirt); });
  for (const [k, u] of [[2, 3], [2, 4], [3, 5], [4, 5], [5, 4], [5, 3]] as const) twin(g, C + 13 - u, G + k, C - 24, Block.WoolBlue);
  // A knife beside the plate, sugar lumps by the runner.
  for (let i = 0; i < 12; i++) twin(g, C + 5, G + 1, C - 17 + i, i < 4 ? Block.SpruceLog : Block.Metal);
  for (let i = 5; i < 11; i++) twin(g, C + 6, G + 1, C - 17 + i, Block.Metal);
  box(g, C - 9, G + 1, C - 19, C - 8, G + 2, C - 18, Block.Snow);
  box(g, C - 7, G + 1, C - 17, C - 6, G + 1, C - 16, Block.Snow);
  box(g, C - 10, G + 1, C - 3, C - 9, G + 2, C - 2, Block.Snow);

  return {
    id: 'giants_table',
    name: "Giant's Table",
    theme: "A giant's house",
    world: w,
    spawns: [
      { x: C, y: G + 1, z: SPAWN_Z, yaw: 0 },
      { x: C, y: G + 1, z: S - SPAWN_Z, yaw: 180 },
    ],
    view: { x: C + 28, y: G + 21, z: C - 33, yaw: 41, pitch: 30 },
    skyTop: 0x6ea8e4,
    skyHorizon: 0xf4e4cc,
    fog: 0xead6b8,
    voidY: G - 12,
    below: 'void',
    notes: {
      size: '96 x 96 blocks (the table 42 x 60)',
      hazards: 'The drop to the floor on every side (out)',
      features: 'Flat table top with a cloth runner; a climbable cake (+3) in the middle; on each half a plate with a loaf, a wedge of cheese to climb (+5), a mug, a candle, a knife and sugar lumps',
    },
    indoors: true, backdrop: roomScenery,
    plane: { y: FLOOR + 0.02, tile: 'spruce_planks', fill: 0x5a4024 },
  };
}

/** The room: papered walls with tall windows, shelves of books, beams under the ceiling and a chair at each end. */
function roomScenery(): Backdrop {
  const { g, done } = scenery(S, 26, 84);
  const X = 60, Z = 68, H = 82;
  const wall = (along: number, y: number): number => {
    if (y < 14) return along % 6 === 0 || y === 13 ? Block.SpruceLog : Block.SprucePlanks;
    if (y > H - 5) return Block.SprucePlanks;
    return ((along % 8) + 8) % 8 < 2 ? Block.WoolBlue : Block.WoolWhite;
  };
  for (let y = FLOOR; y < H; y++) {
    for (let x = C - X; x < C + X; x++) {
      // A tall window in each end wall: open to the sky, with bars.
      const dx = Math.abs(x + 0.5 - C), inWin = y > 26 && y < 68 && dx < 30;
      const bar = y === 27 || y === 67 || dx > 28.5 || dx < 1 || Math.abs(dx - 15) < 1 || y === 47;
      if (!inWin || bar) for (let k = 0; k < 2; k++) twin(g, x, y, C - Z - k, inWin ? Block.SprucePlanks : wall(x, y));
    }
    for (let z = C - Z; z < C + Z; z++) {
      const dz = Math.abs(z + 0.5 - C), inWin = y > 30 && y < 68 && dz > 30 && dz < 54;
      const bar = y === 31 || y === 67 || dz > 52.5 || dz < 31.5 || Math.abs(dz - 42) < 1 || y === 49;
      if (!inWin || bar) twin(g, C - X, y, z, inWin ? Block.SprucePlanks : wall(z, y));
    }
  }
  // Shelves of books between the windows.
  const books = [Block.WoolRed, Block.WoolBlue, Block.Bread, Block.MossyBricks, Block.RedPlanks, Block.Gold, Block.Bone];
  for (const y of [22, 38, 54]) {
    for (let z = C - 26; z < C + 26; z++) for (let k = 1; k <= 7; k++) twin(g, C - X + k, y, z, Block.SpruceLog);
    let z = C - 25;
    for (let i = 0; z < C + 23; i++) {
      const thick = 2 + Math.floor(hash2(i, y, 1181) * 3), tall = 8 + Math.floor(hash2(y, i, 1182) * 5), b = books[Math.floor(hash2(i, y, 1183) * books.length)]!;
      if (hash2(i, y, 1184) > 0.14) for (let dz = 0; dz < thick; dz++) for (let k = 1; k <= 6; k++) for (let h = 1; h <= tall; h++) if (k === 6 || h === tall || dz === 0 || dz === thick - 1) twin(g, C - X + k, y + h, z + dz, k === 6 && (h === 3 || h === tall - 2) ? Block.Gold : b);
      z += thick;
    }
  }
  // The ceiling and its beams.
  for (let x = C - X; x < C + X; x++) for (let z = C - Z; z < C; z++) {
    twin(g, x, H, z, Block.Planks);
    if (((x - C) % 20 + 20) % 20 < 3) for (let y = H - 3; y < H; y++) twin(g, x, y, z, Block.SpruceLog);
  }
  // A chair at each end of the table.
  const cz = C - TZ - 17;
  for (let x = C - 11; x < C + 11; x++) for (let k = 0; k < 14; k++) for (let y = 14; y < 17; y++) twin(g, x, y, cz - k, y === 16 && x > C - 10 && x < C + 9 && k > 0 && k < 11 ? Block.WoolRed : Block.SprucePlanks);
  for (const x of [C - 11, C + 8]) for (const k of [0, 11]) for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) for (let y = FLOOR; y < (k ? 46 : 14); y++) twin(g, x + a, y, cz - k - b, Block.SpruceLog);
  for (let x = C - 9; x < C + 9; x++) for (let y = 22; y < 44; y++) if (y > 38 || y < 25 || (x - C + 9) % 5 < 2) twin(g, x, y, cz - 12, Block.SprucePlanks);
  return done();
}
