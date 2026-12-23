/**
 * Pinball (a giant pinball table), medium special arena, 2026-12-23 (owner: "make others ... special like the cake the
 * chess the dinasaur ribs").
 *
 * The playfield of an old wooden pinball table, 48 x 72 inside its rails in a 96 x 96 world; spawns 42 apart, each behind a
 * pair of yellow flippers. The floor is flat and painted with a great star, arrows and lanes. Each half has three round
 * bumpers, two striped kickers, a metal ramp that climbs along the side (+4), a row of drop targets and a steel ball. The
 * rails are high enough that nobody falls out.
 */
import { Block, World, type Backdrop, type MapDef } from '../world.ts';
import { hash2 } from '../../util/rng.ts';
import { arena, box, scenery, twin, type Grid } from '../mapkit.ts';
import { flat, orb, post, standing } from './funkit.ts';
import { sweep } from './propkit.ts';

const S = 96, HEIGHT = 44, G = 18, C = S / 2, SPAWN_Z = C - 21;
const PX = 24, PZ = 36, FLOOR = 2;

/** The painted field: a star in the middle, rays, stripes at the sides and round lights. */
function field(u: number, v: number): number {
  const d = Math.hypot(u, v), a = Math.atan2(u, v);
  const point = (k: number) => Math.abs((((a / (Math.PI * 2)) * k + 10) % 1) - 0.5) * 2; // 1 on a ray, 0 between
  const star = 4.5 + 7.5 * Math.pow(point(6), 1.6);
  if (d < 2.6) return Block.WoolRed;
  if (d < star - 1.6) return Block.WoolYellow;
  if (d < star) return Block.WoolOrange;
  if (d > 13.2 && d < 14.4) return Math.floor((a + 10) * 7) % 2 ? Block.WoolWhite : Block.WoolRed;
  if (Math.abs(u) > PX - 1.1 || Math.abs(v) > PZ - 1.1) return Block.WoolRed;
  if (Math.abs(u) > PX - 2.1 || Math.abs(v) > PZ - 2.1) return Block.WoolWhite;
  if (d < 15.6) return Block.WoolBlue;
  // Broad pale rays from the star out to the rails.
  return point(12) > 0.62 ? Block.WoolSky : Block.WoolBlue;
}

const ARROW = ['..y..', '.yyy.', 'yyyyy', '.wyw.', '..y..', '.wyw.', '..y..'];

function bumper(g: Grid, x: number, z: number, c: number): void {
  post(g, x, G + 1, z, 1, () => 3.4, () => Block.Metal);
  post(g, x, G + 2, z, 2, () => 2.6, (k, a) => (Math.floor((a + Math.PI) * 3) % 2 ? c : Block.WoolWhite));
  post(g, x, G + 4, z, 1, () => 3.5, (_k, a, d) => (d < 1.3 ? Block.Gold : d > 2.5 ? c : Math.floor(((a + Math.PI) / Math.PI) * 5) % 2 ? Block.WoolWhite : Block.WoolYellow));
}

export function pinball(): MapDef {
  const w = new World(S, HEIGHT, S);
  const g = arena(w);
  for (let z = C - PZ - 3; z < C; z++) for (let x = C - PX - 3; x < C + PX + 3; x++) {
    const u = x + 0.5 - C, v = z + 0.5 - C, rail = Math.abs(u) > PX || Math.abs(v) > PZ;
    const edge = Math.max(Math.abs(u) - PX, Math.abs(v) - PZ);
    for (let y = G - 5; y < G; y++) twin(g, x, y, z, rail ? (y === G - 3 ? Block.Gold : Block.RedPlanks) : Block.Planks);
    twin(g, x, G, z, rail ? Block.RedPlanks : field(u, v));
    if (rail) {
      for (let k = 1; k <= 4; k++) twin(g, x, G + k, z, k === 4 ? (edge > 2 ? Block.Gold : Block.Metal) : Block.RedPlanks);
    }
  }
  // Rounded corners at each end, as a ball would want.
  for (let x = C - PX; x < C + PX; x++) for (let z = C - PZ; z < C - PZ + 10; z++) {
    const u = Math.abs(x + 0.5 - C) - (PX - 10), v = C - PZ + 10 - (z + 0.5);
    if (u > 0 && Math.hypot(u, v) > 10) for (let k = 1; k <= 4; k++) twin(g, x, G + k, z, k === 4 ? Block.Metal : Block.RedPlanks);
  }
  // Legs.
  for (const x of [C - PX - 2, C + PX - 1]) box(g, x, FLOOR, C - PZ - 2, x + 2, G - 6, C - PZ, Block.Metal);
  for (const [x, z, t] of [[C - 2, C - 14, 0], [C - 15, C - 8, 0], [C + 11, C - 7, 0]] as const) if (!t) flat(g, ARROW, x - 1, G, z - 6, { y: Block.WoolYellow, w: Block.WoolOrange });
  // Bumpers.
  bumper(g, C - 7, C - 12, Block.WoolRed);
  bumper(g, C + 8, C - 13, Block.WoolGreen);
  bumper(g, C - 1 + 15, C - 3, Block.WoolPurple);
  // The flippers before the spawn: a round hub, a long yellow blade with a red band, one block high.
  for (const s of [-1, 1]) {
    post(g, C + s * 9.5, G + 1, C - 28, 2, () => 2, (k) => (k ? Block.WoolRed : Block.WoolYellow));
    for (let i = 0; i <= 14; i++) {
      const t = i / 14, x = C + s * (9.5 - t * 6.4), z = C - 28 + t * 3.4, r = 1.5 - t * 0.7;
      post(g, x, G + 1, z, 1, () => r, () => (i > 8 && i < 11 ? Block.WoolRed : Block.WoolYellow));
    }
    // The guide from the side rail down to the hub.
    sweep(g, [[C + s * 23, G + 2.2, C - 19], [C + s * 17, G + 2.2, C - 25], [C + s * 12, G + 2.2, C - 28]], () => 0.7, Block.Metal, false);
    // The kickers: triangles with a striped rubber band.
    for (let k = 1; k <= 3; k++) for (let i = 0; i < 8; i++) for (let j = 0; j <= Math.floor(i * 0.55); j++) {
      const x = s < 0 ? C - 19 + j : C + 18 - j, z = C - 14 - i;
      const rim = j === Math.floor(i * 0.55) || i === 7;
      twin(g, x, G + k, z, rim ? (k === 2 ? Block.Candy : Block.WoolWhite) : k === 3 ? Block.WoolOrange : Block.WoolRed);
    }
  }
  // The ramp along the side: up from the kicker's end, over a level stretch, and open at its far end.
  const rx = C - PX;
  for (let i = 0; i < 24; i++) {
    const h = Math.min(4, 1 + Math.floor(i / 2)), z = C - 12 + i;
    for (let a = 0; a < 4; a++) {
      for (let k = 1; k <= h; k++) if (k === h || a === 0 || i % 5 === 0) twin(g, rx + a, G + k, z, k === h ? (a === 1 || a === 2 ? Block.Metal : Block.WoolYellow) : Block.Metal);
    }
    if (h === 4 && i > 9 && i % 4 !== 3) twin(g, rx + 3, G + 5, z, Block.WoolRed);
  }
  // Drop targets with letters' colours, in a row with gaps.
  [Block.WoolRed, Block.WoolOrange, Block.WoolYellow, Block.WoolGreen, Block.WoolPurple].forEach((c, i) => {
    for (let k = 1; k <= 3; k++) for (const v of [0, 1]) twin(g, C + 22, G + k, C - 13 + i * 3 + v, k === 2 && v === 0 ? Block.WoolWhite : c);
  });
  // The steel ball: bright above, dark below.
  orb(g, C + 2, G + 3.6, C - 18 + 9, 2.8, (x, y, z) => (y > 1.2 && x < 0 && z < 0 ? Block.WoolWhite : y < -1 ? Block.Concrete : Block.WhiteTile), G + 1);
  // Round lights painted on the floor.
  for (const [x, z] of [[C - 12, C - 20], [C + 12, C - 20], [C - 19, C - 26], [C + 19, C - 26], [C, C - 31]] as const) for (let a = -2; a < 2; a++) for (let b = -2; b < 2; b++) if (Math.hypot(a + 0.5, b + 0.5) < 2) twin(g, x + a, G, z + b, Math.hypot(a + 0.5, b + 0.5) < 1 ? Block.WoolWhite : Block.WoolYellow);

  return {
    id: 'pinball', name: 'Pinball', theme: 'An arcade', world: w,
    spawns: [{ x: C, y: G + 1, z: SPAWN_Z, yaw: 0 }, { x: C, y: G + 1, z: S - SPAWN_Z, yaw: 180 }],
    view: { x: C + 31, y: G + 28, z: C - 42, yaw: 38, pitch: 33 },
    skyTop: 0x5b4a8a, skyHorizon: 0xffd9a8, fog: 0xe8c4a0, voidY: G - 12, below: 'void',
    notes: {
      size: '96 x 96 blocks (the playfield 48 x 72)',
      hazards: 'None: the rails keep everybody in',
      features: 'A flat painted field; on each half three bumpers (+4), a pair of flippers to jump over (+1), two kickers, a ramp up along the side (+4) with a low rail, five drop targets and a steel ball',
    },
    backdrop: arcade,
    plane: { y: FLOOR - 0.02, tile: 'wool_purple', fill: 0x5a2f8a },
  };
}

const TITLE: Record<string, string[]> = {
  P: ['####.', '#...#', '####.', '#....', '#....'], I: ['###', '.#.', '.#.', '.#.', '###'], N: ['#...#', '##..#', '#.#.#', '#..##', '#...#'], B: ['####.', '#...#', '####.', '#...#', '####.'],
  A: ['.###.', '#...#', '#####', '#...#', '#...#'], L: ['#....', '#....', '#....', '#....', '#####'],
};

/** The table's own backglass at each end, and a row of other machines along the walls of the arcade. */
function arcade(): Backdrop {
  const { g, done } = scenery(S, 66, 84);
  const Z = C - PZ - 24;
  // The backglass: a red cabinet with a picture: stars, the title and a score.
  box(g, C - 34, 6, Z - 6, C + 33, 58, Z, Block.RedPlanks);
  box(g, C - 32, 20, Z, C + 31, 56, Z, Block.WoolPurple);
  for (let x = C - 34; x < C + 34; x++) for (const y of [19, 57]) twin(g, x, y, Z, x % 3 ? Block.Gold : Block.Lamp);
  for (let y = 20; y < 57; y++) for (const x of [C - 33, C + 32]) twin(g, x, y, Z, y % 3 ? Block.Gold : Block.Lamp);
  for (let i = 0; i < 60; i++) twin(g, Math.floor(C - 31 + hash2(i, 1, 1441) * 62), Math.floor(21 + hash2(i, 2, 1442) * 34), Z, i % 3 ? Block.WoolWhite : Block.WoolYellow);
  let x = C - 28;
  for (const ch of 'PINBALL') {
    const rows = TITLE[ch]!;
    for (const [i, row] of rows.entries()) [...row].forEach((v, k) => { if (v === '#') for (const a of [0, 1]) for (const b of [0, 1]) twin(g, Math.floor(x + k * 1.45) + a, 52 - i * 2 - b, Z + 1, i < 2 ? Block.WoolYellow : Block.WoolOrange); });
    x += rows[0]!.length * 1.45 + 2;
  }
  box(g, C - 20, 24, Z + 1, C + 19, 34, Z + 1, Block.WoolBlack);
  const eight = ['###', '#.#', '###', '#.#', '###'];
  for (let i = 0; i < 6; i++) standing(g, eight, C - 18 + i * 6, 27, Z + 2, 'x', { '#': Block.WoolOrange });
  // Other machines along both sides: cabinets with a screen, a joystick shelf and a coloured sign.
  const col = [Block.WoolRed, Block.WoolGreen, Block.WoolYellow, Block.WoolSky, Block.WoolPink, Block.WoolOrange];
  for (let i = 0; i < 6; i++) {
    const z0 = C - 74 + i * 26, X = C - 78, c = col[i]!;
    box(g, X - 16, FLOOR, z0, X, 34, z0 + 17, c);
    box(g, X + 1, FLOOR, z0, X + 7, 14, z0 + 17, c);
    box(g, X, 17, z0 + 2, X, 31, z0 + 15, Block.WoolBlack);
    for (let k = 0; k < 26; k++) twin(g, X, Math.floor(18 + hash2(k, i, 1443) * 12), Math.floor(z0 + 3 + hash2(i, k, 1444) * 12), col[(k + i) % 6]!);
    box(g, X - 1, 35, z0, X + 3, 41, z0 + 17, Block.WoolWhite);
    box(g, X + 3, 36, z0 + 2, X + 3, 40, z0 + 15, col[(i + 2) % 6]!);
    post(g, X + 4, 15, z0 + 5.5, 4, (k) => (k > 2 ? 1.6 : 0.8), (k) => (k > 2 ? Block.WoolRed : Block.Metal));
    for (const b of [10, 13]) twin(g, X + 4, 15, z0 + b, col[(i + b) % 6]!);
  }
  return done();
}
