/**
 * Pizza Night (a kitchen), sumo arena, 2026-12-23 (the Sumo kit, docs/kits/PLAN.md).
 *
 * You are the topping: a pizza 20 across on a high stand, with a puffy crust, melted cheese, pepperoni, olives and basil.
 * Two slices are gone, one on each side, so the ring has two deep bites in it to fall through or to fight round. Far below
 * is a table with a checkered cloth, the missing slices on plates, a glass and a cutter. Starts 9 apart.
 */
import { Block, World, type Backdrop, type MapDef } from '../world.ts';
import { hash2 } from '../../util/rng.ts';
import { arena, box, scenery, twin } from '../mapkit.ts';
import { disc, gear, sweep } from './propkit.ts';

const S = 72, HEIGHT = 56, G = 34, C = S / 2, R = 10;
const TABLE = 15;
/** The slice that is gone: between these angles, from this far out. (x is across the line between the two players.) */
const BITE = 0.42, IN = 3.4;

const SPOTS: [number, number][] = [[-3.4, -6.2], [2.6, -7], [0.2, -3.2], [6.1, -4.2], [-6.6, -3.4]];
const OLIVES: [number, number][] = [[-1.4, -6.6], [4.6, -6.6], [2.7, -2.4], [-3.4, -3.2], [-5.2, -5.6]];

/** The kitchen floor, the same under the table and round it. */
const tile = (x: number, z: number) => ((Math.floor(x / 6) + Math.floor(z / 6)) % 2 ? Block.WhiteTile : Block.Polished);

export function pizzaNight(): MapDef {
  const w = new World(S, HEIGHT, S), g = arena(w);
  for (let x = 0; x < S; x++) for (let z = 0; z < C; z++) twin(g, x, 0, z, tile(x, z));
  const bitten = (px: number, pz: number) => Math.hypot(px, pz) > IN && Math.abs(Math.atan2(pz, Math.abs(px))) < BITE;
  disc(C, C, R, (x, z, d) => {
    const px = x + 0.5 - C, pz = z + 0.5 - C;
    if (z >= C || bitten(px, pz)) return;
    const crust = d > R - 1.7, cut = Math.abs(Math.atan2(pz, Math.abs(px))) < BITE + 0.09 && d > IN;
    const meat = SPOTS.some(([a, b]) => Math.hypot(px - a, pz - b) < 1.35), olive = OLIVES.some(([a, b]) => Math.hypot(px - a, pz - b) < 0.75);
    const top = crust ? Block.Bread : olive ? Block.Obsidian : meat ? Block.WoolRed : hash2(x, z, 701) < 0.07 ? Block.WoolGreen : cut || hash2(x, z, 702) < 0.16 ? Block.WoolOrange : Block.Cheese;
    twin(g, x, G, z, top);
    twin(g, x, G - 1, z, Block.Bread);
    // The crust is puffy underneath, and cheese drips down here and there.
    if (crust) twin(g, x, G - 2, z, Block.Bread);
    if (crust && hash2(x, z, 703) < 0.16) for (let k = 1; k <= 2 + Math.floor(hash2(x, z, 704) * 4); k++) twin(g, x, G - 2 - k, z, Block.Cheese);
  });
  // The stand: a round plate under the middle, a stem, a foot.
  disc(C, C, IN - 0.3, (x, z) => { if (z < C) twin(g, x, G - 2, z, Block.Metal); });
  for (let y = TABLE + 2; y < G - 2; y++) disc(C, C, y > G - 5 ? 2.6 : 1.3, (x, z) => { if (z < C) twin(g, x, y, z, Block.Metal); });
  disc(C, C, 5, (x, z) => { if (z < C) twin(g, x, TABLE + 1, z, Block.Metal); });
  // The table with its cloth.
  disc(C, C, 30, (x, z, d) => {
    if (z >= C) return;
    twin(g, x, TABLE, z, d > 28.5 ? Block.WoolWhite : (Math.floor(x / 3) + Math.floor(z / 3)) % 2 ? Block.WoolRed : Block.WoolWhite);
    twin(g, x, TABLE - 1, z, Block.SprucePlanks);
    if (d > 28.8) for (let k = 1; k < 5; k++) twin(g, x, TABLE - k, z, (Math.floor((x + z) / 3)) % 2 ? Block.WoolRed : Block.WoolWhite);
  });
  // On a plate each: the slice that is missing up there.
  disc(C + 17, C - 6, 7.4, (x, z, d) => twin(g, x, TABLE + 1, z, d > 6 && d < 6.9 ? Block.WoolBlue : Block.WoolWhite));
  for (let i = 0; i < 9; i++) for (let v = -4; v <= 4; v++) {
    if (Math.abs(v + 0.01) > 0.6 + i * 0.42) continue;
    const x = C + 13 + i, z = C - 6 + v;
    twin(g, x, TABLE + 2, z, i > 7 ? Block.Bread : (i === 4 && Math.abs(v) < 2) || (i === 6 && Math.abs(v) === 2) ? Block.WoolRed : Block.Cheese);
  }
  // A glass of lemonade with a straw, and a pizza cutter lying beside it.
  for (let y = TABLE + 1; y < TABLE + 11; y++) disc(C - 15, C - 14, 3.4, (x, z, d) => { if (d > 2.4) twin(g, x, y, z, Block.ClearGlass); else if (y < TABLE + 8) twin(g, x, y, z, y === TABLE + 7 ? Block.WoolYellow : Block.WoolYellow); });
  sweep(g, [[C - 15, TABLE + 2, C - 14], [C - 12.5, TABLE + 13, C - 12.6]], () => 0.6, Block.WoolRed, false);
  gear(g, C + 4, TABLE + 1, C - 21, 5, 'y', 1, 0, Block.Metal, Block.Metal, false);
  sweep(g, [[C + 4, TABLE + 2, C - 21], [C - 9, TABLE + 2, C - 25]], () => 0.9, Block.WoolBlack, false);
  box(g, C + 3, TABLE + 2, C - 22, C + 4, TABLE + 2, C - 21, Block.Gold);

  return {
    id: 'pizza_night', name: 'Pizza Night', theme: 'Sumo', world: w,
    spawns: [{ x: C, y: G + 1, z: C - 4.5, yaw: 0 }, { x: C, y: G + 1, z: C + 4.5, yaw: 180 }],
    view: { x: C + 17, y: G + 15, z: C - 19, yaw: 42, pitch: 37 },
    skyTop: 0xf3d9b0, skyHorizon: 0xffe9c8, fog: 0xf7dfba, voidY: G - 1.5, below: 'void',
    notes: {
      size: '20 blocks across (a 72 x 72 world)',
      hazards: 'The edge on every side, and two missing slices cut 6 blocks deep into the ring',
      features: 'Only for Sumo. A flat pizza with pepperoni, olives and basil on a high stand; below it, out of reach, a table with the two slices on plates, lemonade and a pizza cutter',
    },
    indoors: true, backdrop: kitchen,
  } as MapDef;
}

/** The kitchen: four tiled walls with a window in two of them, a floor, shelves with jars, hanging lamps. */
function kitchen(): Backdrop {
  const { g, done } = scenery(S, 60, 84);
  for (let x = C - 60; x < C + 60; x++) for (let y = 0; y < 70; y++) {
    const win = Math.abs(x + 0.5 - C) < 20 && y > 24 && y < 56, frame = win && (Math.abs(x + 0.5 - C) > 18 || y < 26 || y > 53 || Math.abs(x + 0.5 - C) < 1 || y === 40);
    if (win && !frame) continue;
    twin(g, x, y, C - 58, frame ? Block.WoolWhite : y < 14 ? Block.SprucePlanks : (Math.floor(x / 4) + Math.floor(y / 4)) % 2 ? Block.WhiteTile : Block.WoolSky);
  }
  for (let z = C - 58; z < C + 58; z++) for (let y = 0; y < 70; y++) twin(g, C + 57, y, z, y < 14 ? Block.SprucePlanks : (Math.floor(z / 4) + Math.floor(y / 4)) % 2 ? Block.WhiteTile : Block.WoolSky);
  for (let x = C - 58; x < C + 58; x++) for (let z = C - 58; z < C; z++) twin(g, x, 0, z, tile(x, z));
  for (const y of [22, 40]) {
    for (let z = C - 40; z < C; z++) for (let k = 0; k < 6; k++) twin(g, C + 56 - k, y, z, Block.SprucePlanks);
    for (let i = 0; i < 4; i++) {
      const z = C - 36 + i * 10, b = [Block.WoolRed, Block.WoolGreen, Block.WoolYellow, Block.WoolOrange][(i + (y > 30 ? 2 : 0)) % 4]!;
      for (let k = 1; k < 9; k++) disc(C + 53, z, 2.6, (x, zz, d) => { if (k === 8) twin(g, x, y + k, zz, Block.Metal); else twin(g, x, y + k, zz, d > 1.7 ? Block.ClearGlass : b); });
    }
  }
  for (const x of [C - 26, C + 26]) {
    for (let y = 62; y < 82; y++) twin(g, x, y, C - 34, Block.WoolBlack);
    for (let k = 0; k < 6; k++) disc(x, C - 34, 2 + k, (xx, z, d) => { if (d > 1 + k) twin(g, xx, 61 - k, z, Block.WoolRed); });
    twin(g, x, 57, C - 34, Block.Lamp);
  }
  return done();
}
