/**
 * Moonfall (the moon), medium open arena, 2026-12-23 (owner: "make some that are like open and yk detailed fun").
 *
 * A floating piece of the moon, 70 x 82 in a 112 x 112 world; spawns 48 apart. Pale dust in soft waves with craters of
 * every size: a wide shallow one in the middle where a meteor came down, smaller ones on each half. A gold lander with its
 * ladder down, a rover at the end of its own tracks, a flag, a dish and a glass dome stand well apart. The sky is black,
 * full of stars, and the Earth hangs over the edge. Gravity is the same as everywhere: only the look is the moon's.
 */
import { Block, World, type Backdrop, type MapDef } from '../world.ts';
import { hash2 } from '../../util/rng.ts';
import { arena, box, scenery, topOf, twin, vnoise, type Grid } from '../mapkit.ts';
import { lay, onLine, oval, ring, terrain, type Terrain } from './openkit.ts';
import { orb, post } from './funkit.ts';
import { sweep } from './propkit.ts';

const S = 112, HEIGHT = 50, G = 26, C = S / 2, SPAWN_Z = C - 24;
/** Craters of the first half: x, z, radius of the bowl, depth. */
const CRATERS: [number, number, number, number][] = [[C - 20, C - 18, 7, 2], [C + 9, C - 31, 5, 1], [C + 24, C - 3, 6, 2], [C - 28, C - 1, 4, 1], [C + 27, C - 21, 4, 1]];

function moon(): Terrain {
  return terrain({
    S, seed: 1301, spawn: [C, SPAWN_Z],
    shape: oval(S, 35, 41, 2.3, 0.26, 1302),
    hills: [
      { x: C, z: C, r: 15, rz: 15, h: 1, flat: 0.8, mid: true }, { x: C, z: C, r: 11.5, rz: 11.5, h: -4, flat: 0.45, mid: true },
      ...CRATERS.flatMap(([x, z, r, h]) => [{ x, z, r: r + 3.4, h: 1, flat: 0.7 }, { x, z, r, h: -h - 1, flat: 0.4 }]),
      { x: C + 14, z: C - 16, r: 8, h: 2, flat: 0.3 },
    ],
    roughness: 0.4,
  });
}

function lander(g: Grid, x: number, y: number, z: number): void {
  // Four splayed legs with round feet, a gold base, a silver cabin with a dark window and a ladder.
  for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
    sweep(g, [[x + a * 2, y + 4, z + b * 2], [x + a * 5, y + 0.4, z + b * 5]], () => 0.5, Block.Metal, false);
    for (const [u, v] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]] as const) twin(g, Math.floor(x + a * 5) + u, y, Math.floor(z + b * 5) + v, Block.Metal);
  }
  box(g, x - 3, y + 3, z - 3, x + 2, y + 5, z + 2, Block.Gold);
  for (const [a, b] of [[-3, -3], [2, -3], [-3, 2], [2, 2]] as const) box(g, x + a, y + 3, z + b, x + a, y + 5, z + b, Block.Air);
  box(g, x - 2, y + 6, z - 2, x + 1, y + 8, z + 1, Block.WhiteTile);
  box(g, x - 1, y + 7, z + 1, x, y + 7, z + 1, Block.WoolBlack);
  box(g, x - 1, y + 9, z - 1, x, y + 9, z, Block.Metal);
  for (let k = 10; k < 13; k++) twin(g, x, y + k, z, Block.Metal);
  for (const u of [-1, 0, 1]) twin(g, x + u, y + 13, z, Block.Concrete);
  for (let k = 0; k < 4; k++) for (const u of [-1, 0]) twin(g, x + u, y + k, z + 3 + (k < 1 ? 1 : 0), k % 2 ? Block.Air : Block.Metal);
  twin(g, x - 1, y + 5, z + 3, Block.WoolRed);
}

function rover(g: Grid, x: number, y: number, z: number): void {
  for (const a of [0, 3, 6]) for (const b of [0, 4]) for (const [u, v] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) twin(g, x + a + u - (a === 6 ? 1 : 0), y + v, z + b, Block.WoolBlack);
  box(g, x, y + 2, z, x + 6, y + 2, z + 4, Block.Metal);
  box(g, x + 1, y + 3, z + 1, x + 2, y + 3, z + 3, Block.Gold);
  for (const b of [1, 3]) { twin(g, x + 4, y + 3, z + b, Block.WoolOrange); twin(g, x + 3, y + 3, z + b, Block.WoolOrange); twin(g, x + 3, y + 4, z + b, Block.WoolOrange); }
  for (let k = 3; k < 7; k++) twin(g, x + 6, y + k, z, Block.Metal);
  box(g, x + 5, y + 7, z - 1, x + 6, y + 7, z + 1, Block.WhiteTile);
}

export function moonfall(): MapDef {
  const w = new World(S, HEIGHT, S);
  const g = arena(w);
  const t = moon();
  const bottom = (x: number, z: number) => Math.max(1, Math.floor(G - 3 - 20 * Math.pow(Math.max(0, 1 - t.edge(x, z)), 0.8) * (0.5 + 0.9 * vnoise(x, z, 5, 1303))));
  const at = (x: number, z: number) => topOf(g, x, z, G + 6);
  lay(g, t, G, bottom, (x, y, z, k) => {
    if (k === 0) {
      if (ring(x, z, C, SPAWN_Z, 0, 3.2)) return ring(x, z, C, SPAWN_Z, 2.2, 3.2) ? Block.Metal : Block.WhiteTile;
      // The rover's tracks: two lines of dark dust.
      if ((x + z) % 2 === 0 && (onLine(x, z, [[C - 3, C - 13], [C - 12, C - 28], [C - 21, C - 30]], 0.6) || onLine(x, z, [[C, C - 14], [C - 9, C - 32], [C - 20, C - 34]], 0.6))) return Block.Basalt;
      const c = Math.hypot(x + 0.5 - C, z + 0.5 - C);
      if (c < 6 && hash2(x, z, 1304) < 0.5) return Block.Blackstone;
      return vnoise(x, z, 6, 1305) > 0.8 ? Block.Stone : Block.MoonDust;
    }
    if (k < 3) return Block.MoonDust;
    return vnoise(x + y, z - y, 4, 1306) > 0.62 ? Block.Basalt : Block.Stone;
  });
  // The meteor in the middle of the big crater, still lit inside.
  orb(g, C, at(C, C) + 2.4, C, 3.3, (x, y, z) => (Math.sin(x * 2.1 + y) * Math.cos(z * 1.9 - y) > 0.55 ? Block.Crystal : hash2(Math.floor(x * 3 + 9), Math.floor(y * 3 + z * 5 + 20), 1307) < 0.4 ? Block.Obsidian : Block.Blackstone));
  lander(g, C - 21, at(C - 21, C - 28) + 1, C - 28);
  rover(g, C + 15, at(C + 18, C - 30) + 1, C - 32);
  // The flag, stiff in no wind.
  const fy = at(C - 12, C - 30) + 1;
  for (let k = 0; k < 7; k++) twin(g, C - 12, fy + k, C - 30, Block.Metal);
  for (let u = 1; u <= 6; u++) for (let k = 3; k < 7; k++) twin(g, C - 12 + u, fy + k, C - 30, u <= 2 && k > 4 ? Block.WoolBlue : k % 2 ? Block.WoolRed : Block.WoolWhite);
  // The dish: a pale bowl on a stand, looking up.
  const dx = C + 28, dz = C - 12, dy = at(dx, dz) + 1;
  for (let k = 0; k < 3; k++) twin(g, dx, dy + k, dz, Block.Metal);
  orb(g, dx + 0.5, dy + 6, dz + 0.5, 4.2, (x, y, z) => (y < 0 && Math.hypot(x, y, z) > 3.1 ? Block.WhiteTile : 0));
  for (let k = 3; k < 7; k++) twin(g, dx, dy + k, dz, Block.Metal);
  twin(g, dx, dy + 7, dz, Block.WoolRed);
  // The glass dome with its frame and an open door.
  const hx = C - 25, hz = C - 9, hy = at(hx, hz) + 1;
  orb(g, hx, hy, hz, 5, (x, y, z) => (Math.hypot(x, y, z) < 4 ? 0 : z > 2.5 && Math.abs(x) < 1.2 && y < 3 ? 0 : Math.abs(x) < 0.6 || Math.abs(z) < 0.6 || y < 1 ? Block.WhiteTile : Block.ClearGlass), hy);
  post(g, hx, hy, hz, 1, () => 1.2, () => Block.Lamp);
  // Boulders.
  for (const [x, z, r] of [[C + 12, C - 10, 1.6], [C - 8, C - 20, 1.2], [C + 31, C + 6, 2], [C - 31, C - 17, 1.8]] as const) orb(g, x, at(x, z) + 1.2, z, r, () => (hash2(x, z, 1308) < 0.5 ? Block.Stone : Block.Basalt));

  return {
    id: 'moonfall', name: 'Moonfall', theme: 'The moon', world: w,
    spawns: [{ x: C, y: G + 1, z: SPAWN_Z, yaw: 0 }, { x: C, y: G + 1, z: S - SPAWN_Z, yaw: 180 }],
    view: { x: C - 40, y: G + 24, z: C - 42, yaw: 317, pitch: 26 },
    skyTop: 0x04050d, skyHorizon: 0x10142a, fog: 0x0c1022, voidY: G - 24, below: 'void', space: true,
    notes: {
      size: '112 x 112 blocks (the ground 70 x 82)',
      hazards: 'The void on every side',
      features: 'Open moon dust with craters (one to three blocks deep, soft edges): the big one in the middle holds a meteor; on each half a gold lander, a rover, a flag, a dish, a glass dome you can enter and a few boulders',
    },
    backdrop: spaceScenery,
  };
}

/** The Earth and a belt of rocks. */
function spaceScenery(): Backdrop {
  const { g, done } = scenery(S, 110, 112);
  const land = (x: number, y: number, z: number) => vnoise(x * 1.3 + y * 0.7 + 90, z * 1.3 - y + 90, 8, 1311);
  orb(g, C + 92, 58, C - 84, 23, (x, y, z) => {
    if (Math.hypot(x, y, z) < 20.5) return 0;
    if (vnoise(x + y + 200, z + y * 2 + 200, 6, 1312) > 0.68) return Block.WoolWhite;
    if (Math.abs(y) > 19) return Block.Snow;
    const v = land(x, y, z);
    return v > 0.56 ? (v > 0.72 ? Block.WoolYellow : Block.WoolGreen) : v > 0.5 ? Block.WoolSky : Block.WoolBlue;
  });
  for (let i = 0; i < 26; i++) {
    const a = hash2(i, 1, 1313) * Math.PI, r = 74 + hash2(i, 2, 1314) * 60, R = 1.5 + hash2(i, 3, 1315) * 5;
    orb(g, C + Math.cos(a) * r, 10 + hash2(i, 4, 1316) * 66, C - Math.sin(a) * r, R, (x, y, z) => (vnoise(x + 50, z + y + 50, 3, 1317 + i) > 0.6 ? Block.Basalt : Block.MoonDust));
  }
  return done();
}
