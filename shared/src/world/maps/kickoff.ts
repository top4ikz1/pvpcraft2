/**
 * Kickoff (a football stadium), large open arena, 2026-12-23 (owner: "make some that are like open and yk detailed fun").
 *
 * A striped pitch 44 x 68 in a 112 x 112 world with every line painted on it; spawns 44 apart. It is flat and open from
 * goal to goal; a giant football lies on the centre spot. Round it runs a track, then six rows of coloured seats you can
 * run up, a wall behind the top row so nobody falls out, floodlights in the corners and a scoreboard at each end.
 */
import { Block, World, type Backdrop, type MapDef } from '../world.ts';
import { hash2 } from '../../util/rng.ts';
import { arena, box, mountain, scenery, twin, type Grid } from '../mapkit.ts';
import { orb, standing } from './funkit.ts';

const S = 112, HEIGHT = 46, G = 12, C = S / 2, SPAWN_Z = C - 22;
/** Half the pitch, the track round it, and the rows of seats (two deep each). */
const PX = 22, PZ = 34, TRACK = 3, ROWS = 6;

/** The white lines of a pitch: is this cell on one? */
function line(dx: number, dz: number): boolean {
  if (dx > PX || dz > PZ) return false;
  if (dx > PX - 1 || dz > PZ - 1 || dz < 0.6) return true;
  const c = Math.hypot(dx, dz);
  if (c >= 8 && c < 9) return true;
  if (dz > PZ - 12 && dx < 13 && (dx > 12 || dz < PZ - 11)) return true;
  if (dz > PZ - 5 && dx < 7 && (dx > 6 || dz < PZ - 4)) return true;
  if (dz < PZ - 11 && Math.abs(Math.hypot(dx, dz - (PZ - 8)) - 7) < 0.5) return true;
  return Math.hypot(PX - dx, PZ - dz) >= 2.4 && Math.hypot(PX - dx, PZ - dz) < 3.2;
}

function floodlight(g: Grid, x: number, z: number, y: number): void {
  for (let k = 0; k < 20; k++) box(g, x, y + k, z, x + 1, y + k, z + 1, Block.Metal);
  for (let u = -3; u < 5; u++) for (let k = 0; k < 5; k++) twin(g, x + u, y + 20 + k, z + (x < C ? 1 : 1), k === 0 || k === 4 || u === -3 || u === 4 ? Block.Metal : Block.Lamp);
}

export function kickoff(): MapDef {
  const w = new World(S, HEIGHT, S);
  const g = arena(w);
  const EX = PX + TRACK, EZ = PZ + TRACK, OUT = ROWS * 2;
  const seats = [Block.WoolBlue, Block.WoolRed, Block.WoolYellow, Block.WoolGreen];
  for (let z = 0; z < C; z++) for (let x = 0; x < S; x++) {
    const dx = Math.abs(x + 0.5 - C), dz = Math.abs(z + 0.5 - C);
    // How far behind the track: rows with rounded corners.
    const ox = Math.max(0, dx - EX + 4), oz = Math.max(0, dz - EZ + 4), out = (ox && oz ? Math.hypot(ox, oz) : Math.max(ox, oz)) - 4;
    if (out > OUT + 2) continue;
    let top = G, b: number;
    if (dx < PX + 0.2 && dz < PZ + 0.2 && line(dx, dz)) b = Block.WoolWhite;
    else if (dx < PX && dz < PZ) b = Math.floor((z - C + 400) / 4) % 2 ? Block.Turf : Block.TurfDark;
    else if (out <= 0) b = Math.floor(Math.max(dx - PX, dz - PZ)) === 1 ? Block.WoolWhite : Block.RedPlanks;
    else if (out <= OUT) {
      const row = Math.floor(out / 2);
      top = G + 1 + row;
      const a = Math.atan2(z + 0.5 - C, x + 0.5 - C), aisle = Math.floor((a + Math.PI) * 9) % 7 === 0;
      b = aisle ? Block.Concrete : hash2(x, z, 1283) < 0.06 ? Block.WoolWhite : seats[Math.floor(((a + Math.PI) / Math.PI) * 8) % 4]!;
    } else {
      top = G + ROWS + 4;
      b = Block.Concrete;
    }
    for (let y = G - 3; y < top; y++) twin(g, x, y, z, out > OUT ? (y > G + ROWS + 1 ? Block.WoolWhite : Block.Concrete) : y < G ? Block.Dirt : Block.Concrete);
    twin(g, x, top, z, b);
    // People in the seats: here and there a coloured shirt with a head.
    if (out > 0 && out <= OUT && out % 2 >= 1 && b !== Block.Concrete && hash2(x, z, 1281) < 0.17) twin(g, x, top + 1, z, [Block.WoolOrange, Block.WoolSky, Block.WoolPink, Block.WoolPurple][Math.floor(hash2(z, x, 1282) * 4)]!);
  }
  // A low board round the track, with gaps to the seats.
  for (let x = C - PX; x < C + PX; x++) if ((x - C + 60) % 11 > 2) twin(g, x, G + 1, C - EZ - 1, (x - C + 60) % 11 < 7 ? Block.WoolBlue : Block.WoolWhite);
  // The football on the centre spot: white with black patches.
  orb(g, C, G + 3.9, C, 3.4, (x, y, z) => {
    const l = Math.hypot(x, y, z) || 1, u = [x / l, y / l, z / l] as const, k = 0.5257, m = 0.8507;
    const near = Math.max(...[[0, k, m], [0, -k, m], [k, m, 0], [-k, m, 0], [m, 0, k], [m, 0, -k]].map((p) => Math.abs(u[0] * p[0]! + u[1] * p[1]! + u[2] * p[2]!)));
    return near > 0.93 ? Block.WoolBlack : Block.WoolWhite;
  });
  // The goal: posts, a bar and a net you can stand on.
  const gz = C - PZ;
  for (const x of [C - 5, C + 4]) box(g, x, G + 1, gz, x, G + 5, gz, Block.WoolWhite);
  box(g, C - 5, G + 5, gz, C + 4, G + 5, gz, Block.WoolWhite);
  for (let x = C - 5; x < C + 5; x++) for (let k = 1; k <= 5; k++) twin(g, x, G + k, gz - 2, Block.Net);
  for (const x of [C - 5, C + 4]) for (let k = 1; k <= 5; k++) twin(g, x, G + k, gz - 1, Block.Net);
  box(g, C - 5, G + 5, gz - 1, C + 4, G + 5, gz - 1, Block.Net);
  // Corner flags.
  for (const x of [C - PX, C + PX - 1]) {
    for (let k = 1; k <= 3; k++) twin(g, x, G + k, C - PZ, Block.WoolWhite);
    twin(g, x + (x < C ? 1 : -1), G + 3, C - PZ, Block.WoolRed);
  }
  // Benches by the halfway line.
  box(g, C - PX - 3, G + 1, C - 12, C - PX - 3, G + 1, C - 5, Block.WoolBlue);
  // The scoreboard over the wall behind each goal: 3 - 3.
  const by = G + ROWS + 5, bz = C - EZ - OUT - 1;
  const digit = ['###', '..#', '.##', '..#', '###'];
  box(g, C - 12, by, bz, C + 11, by + 10, bz, Block.WoolBlack);
  box(g, C - 12, by + 10, bz, C + 11, by + 10, bz, Block.Metal);
  for (const x of [C - 8, C + 5]) standing(g, digit, x, by + 3, bz, 'x', { '#': Block.Lamp });
  box(g, C - 1, by + 5, bz, C, by + 5, bz, Block.Lamp);
  floodlight(g, C - EX - 8, C - EZ - 7, G + 5);
  floodlight(g, C + EX + 6, C - EZ - 7, G + 5);

  return {
    id: 'kickoff', name: 'Kickoff', theme: 'Stadium', world: w,
    spawns: [{ x: C, y: G + 1, z: SPAWN_Z, yaw: 0 }, { x: C, y: G + 1, z: S - SPAWN_Z, yaw: 180 }],
    view: { x: C + 45, y: G + 31, z: C - 25, yaw: 61, pitch: 33 },
    skyTop: 0x3f8be0, skyHorizon: 0xd8ecfa, fog: 0xcfe2f0, voidY: G - 8, below: 'void',
    notes: {
      size: '112 x 112 blocks (the pitch 44 x 68)',
      hazards: 'None: a wall behind the top row of seats keeps everybody in',
      features: 'A flat striped pitch with all its lines, a giant football on the centre spot, a goal with a net at each end, a running track, six rows of seats to run up (+1 to +6), benches, corner flags, floodlights and scoreboards',
    },
    backdrop: cityHills,
    plane: { y: G - 5.1, tile: 'turf_dark', fill: 0x5a8c3a },
  };
}

function cityHills(): Backdrop {
  const { g, done } = scenery(S, 90, 60);
  for (const [x, z, R, p] of [[C - 98, C - 20, 34, 26], [C + 96, C - 44, 34, 30], [C - 30, C - 108, 30, 20], [C + 44, C - 112, 34, 28]] as const) mountain(g, x, z, R, G - 6 + p, G - 8, 1291 + R + p, 60, (_x, y, _z, under) => (under === 0 ? Block.Grass : y > 22 ? Block.Stone : Block.Dirt));
  return done();
}
