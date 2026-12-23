/**
 * Big Top, for Capture the Flag (stage 7, 2026-12-23): a circus with a great striped tent at each end.
 *
 * A fairground 62 x 104 on a hill in a 116 x 116 world; the flags stand 66 apart, each on a star in the ring of its own
 * tent, open in front and at both sides. In the middle a carousel to run through. Beside it stand two elephants on drums,
 * hoops of fire, popcorn as big as a house, booths and balloons. A cannon on each half fires you across the lawn, and a
 * trampoline bounces you up to the high wire, one block wide, right over to the other side.
 */
import { Block, World, type Backdrop, type MapDef } from '../world.ts';
import { hash2 } from '../../util/rng.ts';
import { arena, box, decorate, mountain, scenery, solidAt, topOf, tree, twin, vnoise, type Grid } from '../mapkit.ts';
import { edgeVines, lay, onLine, oval, terrain } from './openkit.ts';
import { hoop, orb, post, wedges } from './funkit.ts';
import { ball, disc, sweep } from './propkit.ts';
import { bases, dye, pad } from './goalkit.ts';

const S = 116, HEIGHT = 58, G = 22, C = S / 2, LOW = 9;
const TENT_Z = C - 33, TENT_R = 15;
const TAU = Math.PI * 2;

/** Cloth in turns round a point: team color and white. */
const stripes = (a: number, n: number) => (Math.floor(((a + Math.PI) / TAU) * n) % 2 ? Block.WoolBlue : Block.WoolWhite);

/** The great tent: a pointed striped roof on twelve poles, cloth walls behind, a pennant on top. */
function bigTent(g: Grid): void {
  const cx = C, cz = TENT_Z, R = TENT_R;
  for (let i = 0; i < 12; i++) {
    const a = ((i + 0.5) / 12) * TAU, x = Math.floor(cx + Math.cos(a) * (R - 0.6)), z = Math.floor(cz + Math.sin(a) * (R - 0.6));
    box(g, x, G + 1, z, x, G + 8, z, i % 2 ? Block.RedPlanks : Block.LightPlanks);
    twin(g, x, G + 1, z, Block.Gold);
  }
  // Walls of cloth at the back only: the sides and the front stay open.
  post(g, cx, G + 1, cz, 7, () => R, (_k, a, d) => (d > R - 1.15 && a < -0.62 && a > -Math.PI + 0.62 ? stripes(a, 28) : 0));
  // The roof: steep at the top, wide at the rim, with a scalloped edge.
  for (let k = 0; k < 13; k++) {
    const r = (R + 1.6) * Math.pow(1 - k / 13.4, 1.25) + 0.7, r1 = (R + 1.6) * Math.pow(1 - (k + 1) / 13.4, 1.25) + 0.7;
    disc(cx, cz, r, (x, z, d) => { if (d > r1 - 1.2) twin(g, x, G + 9 + k, z, stripes(Math.atan2(z + 0.5 - cz, x + 0.5 - cx), 28)); });
  }
  disc(cx, cz, R + 2.3, (x, z, d) => {
    const a = Math.atan2(z + 0.5 - cz, x + 0.5 - cx);
    if (d > R + 1.1) twin(g, x, G + 8, z, stripes(a, 28));
    if (d > R + 1.2 && Math.floor(((a + Math.PI) / TAU) * 56) % 2) twin(g, x, G + 7, z, Block.Gold);
  });
  box(g, cx - 1, G + 22, cz - 1, cx, G + 26, cz, Block.LightPlanks);
  for (let k = 0; k < 3; k++) box(g, cx + 1, G + 24 + k, cz, cx + 5 - Math.abs(k - 1), G + 24 + k, cz, Block.WoolBlue);
  // Lamps hang inside, high up.
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; twin(g, Math.floor(cx + Math.cos(a) * 7), G + 11, Math.floor(cz + Math.sin(a) * 7), Block.Lamp); }
}

/** An elephant on a painted drum: a trunk held high, big ears, a blanket in its team's color. It looks along +z. */
function elephant(g: Grid, x: number, z: number): void {
  const skin = Block.Concrete, y = G + 1;
  post(g, x, y, z, 3, (k) => (k === 1 ? 4.6 : 5), (k, a, d) => (d < 3.4 ? Block.WoolRed : k === 1 ? (Math.floor(((a + Math.PI) / TAU) * 16) % 2 ? Block.Gold : Block.WoolRed) : Block.WoolWhite));
  for (const u of [-2, 2]) for (const v of [-2.4, 2.4]) post(g, x + u, y + 3, z + v, 4, () => 1.45, (k) => (k === 0 ? Block.WoolBlack : skin));
  for (const v of [-2, -0.7, 0.7, 2]) ball(g, x, y + 9, z + v, 3.6, skin);
  // The blanket over its back.
  for (let u = -4; u <= 4; u++) for (let v = -2; v <= 1; v++) for (let k = 14; k > 8; k--) if (g.get(Math.floor(x) + u, y + k, Math.floor(z) + v) === skin) {
    twin(g, Math.floor(x) + u, y + k, Math.floor(z) + v, v === -2 || v === 1 || k === 9 ? Block.Gold : Block.WoolBlue);
    break;
  }
  ball(g, x, y + 11.5, z + 5.6, 2.9, skin);
  for (const s of [-1, 1]) {
    for (let a = 0; a < 5; a++) for (let b = 0; b < 5; b++) if (Math.hypot(a - 1.4, b - 2) < 2.7) twin(g, Math.floor(x + s * (3.1 + a * 0.8)), y + 9 + b, Math.floor(z + 4.4 - a * 0.25), a > 0 && b > 0 && b < 4 && a < 3 ? Block.WoolPink : skin);
    twin(g, Math.floor(x + s * 1.6), y + 12, Math.floor(z + 8), Block.WoolBlack);
    sweep(g, [[x + s * 1.5, y + 10, z + 8], [x + s * 1.9, y + 9.2, z + 10.4], [x + s * 1.7, y + 10.4, z + 11.6]], () => 0.45, Block.Bone);
  }
  sweep(g, [[x, y + 11, z + 8.2], [x, y + 9.4, z + 10.8], [x, y + 11.6, z + 12.6], [x, y + 15.4, z + 11.6], [x, y + 17, z + 13]], (t) => 1.15 - t * 0.5, skin);
  sweep(g, [[x, y + 9, z - 5], [x, y + 7.4, z - 6.4], [x, y + 5.6, z - 6]], () => 0.5, skin);
}

/** A cannon as long as a cart, on two wheels, aimed over the pad in front of it (towards +z). */
function cannon(g: Grid, x: number, z: number): void {
  const y = G + 1;
  sweep(g, [[x + 0.5, y + 1.6, z - 6], [x + 0.5, y + 5.6, z - 1]], (t) => 2.1 - t * 0.35, Block.BrickBlue, false);
  sweep(g, [[x + 0.5, y + 5.2, z - 1.4], [x + 0.5, y + 5.9, z - 0.6]], () => 2.1, Block.Gold, false);
  ball(g, x + 0.5, y + 1.6, z - 7.4, 1.4, Block.Gold);
  for (const s of [-3, 3]) {
    hoop(g, x + 0.5 + s, y + 2, z - 4.5, 2, 0.75, 'x', () => Block.RedPlanks, y);
    box(g, x + s, y + 2, z - 5, x + s, y + 2, z - 4, Block.Gold);
  }
  box(g, x - 2, y + 2, z - 5, x + 2, y + 2, z - 5, Block.SpruceLog);
}

/** Popcorn in a striped box, as big as a hut. */
function popcorn(g: Grid, x: number, y: number, z: number): void {
  for (let k = 0; k < 9; k++) {
    const r = 2 + Math.floor(k / 3);
    for (let u = -r; u <= r; u++) for (let v = -r; v <= r; v++) if (Math.max(Math.abs(u), Math.abs(v)) === r) twin(g, x + u, y + k, z + v, (Math.abs(u) === r ? v + 40 : u + 40) % 2 ? Block.WoolRed : Block.WoolWhite);
  }
  for (let i = 0; i < 26; i++) ball(g, x + 0.5 + (hash2(i, 1, 2201) - 0.5) * 8, y + 8.5 + hash2(i, 3, 2203) * 2.6 * (1 - Math.abs(hash2(i, 1, 2201) - 0.5)), z + 0.5 + (hash2(i, 2, 2202) - 0.5) * 8, 1.3, hash2(i, 4, 2204) < 0.3 ? Block.WoolYellow : Block.Icing);
}

/** A booth with a counter in front (towards +z) and a striped awning. */
function booth(g: Grid, x: number, y: number, z: number, col: number, goods: number[]): void {
  box(g, x, y, z, x + 5, y + 3, z, Block.LightPlanks);
  for (const u of [0, 5]) box(g, x + u, y, z + 3, x + u, y + 3, z + 3, Block.SpruceLog);
  box(g, x + 1, y, z + 3, x + 4, y, z + 3, Block.RedPlanks);
  for (let u = -1; u <= 6; u++) for (let v = 0; v < 5; v++) twin(g, x + u, y + 5 - (v >> 1), z + v, (u + 8) % 2 ? col : Block.WoolWhite);
  goods.forEach((b, i) => twin(g, x + 1 + i, y + 1, z + 3, b));
}

/** Balloons on strings, tied to a peg. */
function balloons(g: Grid, x: number, y: number, z: number, seed: number): void {
  const cols = [Block.WoolRed, Block.WoolYellow, Block.WoolGreen, Block.WoolPurple, Block.WoolOrange, Block.WoolSky];
  twin(g, x, y, z, Block.SpruceLog);
  for (let i = 0; i < 4; i++) {
    const a = i * 1.6 + seed, h = 7 + i * 1.7, bx = x + 0.5 + Math.cos(a) * 2.4, bz = z + 0.5 + Math.sin(a) * 2.4;
    sweep(g, [[x + 0.5, y + 1, z + 0.5], [bx, y + h - 1.6, bz]], () => 0.1, Block.WoolWhite, false);
    orb(g, bx, y + h, bz, 1.75, () => cols[(i + seed) % 6]!);
  }
}

export function bigTop(): MapDef {
  const w = new World(S, HEIGHT, S), g = arena(w);
  const t = terrain({ S, seed: 2210, spawn: [C, C - 20], shape: oval(S, 31.5, 52.5, 3.2, 0.06, 2211), hills: [] });
  const path = (x: number, z: number) => onLine(x, z, [[C, TENT_Z + 10], [C, C]], 2.8) || onLine(x, z, [[C, C - 14], [C - 13, C - 15], [C - 22, C - 20]], 1.6) || onLine(x, z, [[C, C - 15], [C + 9, C - 19], [C + 16, C - 18], [C + 23, C - 14]], 1.6) || onLine(x, z, [[C - 22, C - 20], [C - 16, TENT_Z]], 1.6);
  lay(g, t, G, () => LOW - 1, (x, y, z, under) => {
    if (under === 0) {
      const dt = Math.hypot(x + 0.5 - C, z + 0.5 - TENT_Z), dc = Math.hypot(x + 0.5 - C, z + 0.5 - C), a = Math.atan2(z + 0.5 - TENT_Z, x + 0.5 - C);
      if (dt < 9.2) return dt > 8.2 ? (Math.floor(((a + Math.PI) / TAU) * 24) % 2 ? Block.WoolRed : Block.WoolWhite) : Block.Sand;
      if (dt < TENT_R + 0.4) return dt > TENT_R - 0.7 ? Block.SprucePlanks : (x + z) % 2 ? Block.LightPlanks : Block.Planks;
      if (dc < 10.6) return dc > 9.6 ? Block.Gold : Block.LightPlanks;
      if (path(x, z)) return hash2(x, z, 2212) < 0.12 ? Block.Gravel : (x + z) % 4 === 0 ? Block.WoolYellow : Block.Path;
      return Math.floor((z + x * 0.2) / 5) % 2 ? Block.Turf : Block.TurfDark;
    }
    if (under < 3) return Block.Dirt;
    return vnoise(x + y, z - y, 5, 2213) > 0.7 ? Block.Cobblestone : Block.Stone;
  });
  edgeVines(g, t, G, 2214, 0.26, 6);

  bigTent(g);
  // The flag's star: gold points on team color, one step up.
  post(g, C, G + 1, TENT_Z, 1, () => 3.3, (_k, a, d) => (d < 1.2 || (Math.cos(a * 5 + Math.PI / 2) > 0.35 && d < 3) ? Block.Gold : Block.WoolBlue));
  // Tubs and a seesaw stand about the ring.
  for (const [x, z, r] of [[C - 11.5, TENT_Z + 5, 1.7], [C + 11.5, TENT_Z + 6, 1.7]] as const) post(g, x, G + 1, z, 1, () => r, (_k, _a, d) => (d < 0.9 ? Block.Gold : Block.WoolRed));

  // ------------------------------------------------------------------ the carousel in the middle
  post(g, C, G + 1, C, 9, (k) => (k === 0 || k === 8 ? 2.9 : 2), (k, a) => (k === 0 || k === 8 ? Block.Gold : Math.floor(((a + Math.PI) / TAU) * 8) % 2 ? Block.ClearGlass : Block.WoolPink));
  for (let i = 0; i < 4; i++) {
    const a = ((i + 0.5) / 8) * TAU, x = Math.floor(C + Math.cos(a) * 6.6), z = Math.floor(C - Math.sin(a) * 6.6), up = i % 2;
    box(g, x, G + 1, z, x, G + 8, z, Block.Gold);
    // A horse round the pole: body, neck, legs, saddle.
    const [dx, dz] = Math.abs(Math.sin(a)) > 0.7 ? [1, 0] : [0, 1], col = [Block.WoolWhite, Block.WoolBlack, Block.WoolWhite, Block.WoolOrange][i]!;
    for (const k of [-1, 1]) twin(g, x + dx * k, G + 3 + up, z + dz * k, col);
    twin(g, x, G + 3 + up, z, Block.WoolRed);
    twin(g, x + dx * 2, G + 4 + up, z + dz * 2, col);
    twin(g, x + dx * 2, G + 3 + up, z + dz * 2, col);
    twin(g, x - dx * 2, G + 3 + up, z - dz * 2, Block.WoolYellow);
    for (const k of [-1, 1]) twin(g, x + dx * k, G + 2 + up, z + dz * k, col);
  }
  for (let k = 0; k < 7; k++) {
    const r = 10.2 - k * 1.42, r1 = r - 2.2;
    post(g, C, G + 9 + k, C, 1, () => r, (_k, a, d) => (d < r1 ? 0 : k === 0 && Math.floor(((a + Math.PI) / TAU) * 32) % 4 === 1 ? Block.Lamp : Math.floor(((a + Math.PI) / TAU) * 16) % 2 ? Block.WoolYellow : Block.WoolRed));
  }
  box(g, C - 1, G + 16, C - 1, C - 1, G + 18, C - 1, Block.Gold);

  // ------------------------------------------------------------------ the lawn
  elephant(g, C + 14, C - 13);
  cannon(g, C - 15, C - 19);
  pad(w, g, C - 15, G, C - 17, [0, 1.15, 1.75]);
  popcorn(g, C + 19, G + 1, C - 24);
  booth(g, C - 27, G + 1, C - 32, Block.WoolBlue, [Block.Candy, Block.Cookie, Block.Cake, Block.Chocolate]);
  booth(g, C + 21, G + 1, C - 34, Block.WoolBlue, [Block.Pumpkin, Block.WoolPink, Block.WoolSky, Block.Icing]);
  balloons(g, C + 26, G + 1, C - 24, 0);
  balloons(g, C - 21, G + 1, C - 41, 3);
  // The ring of fire on its pole: whoever the cannon fires flies right through it.
  hoop(g, C - 14.5, G + 9.2, C - 5.5, 3.7, 0.7, 'z', (a) => (Math.sin(a * 7) > 0.2 ? Block.WoolYellow : Block.WoolOrange));
  box(g, C - 15, G + 1, C - 6, C - 15, G + 5, C - 6, Block.Metal);
  for (const [a, b] of [[-1, 0], [1, 0], [0, -1], [0, 1]] as const) twin(g, C - 15 + a, G + 1, C - 6 + b, Block.RedPlanks);

  // ------------------------------------------------------------------ the high wire
  const wx = C - 25, wz = C - 17, up = 7;
  box(g, wx - 1, G + 1, wz - 1, wx, G + up - 1, wz, Block.RedPlanks);
  for (let u = -2; u <= 2; u++) for (let v = -2; v <= 2; v++) twin(g, wx + u, G + up, wz + v, Math.abs(u) === 2 || Math.abs(v) === 2 ? Block.Gold : Block.WoolBlue);
  box(g, wx - 1, G + up + 1, wz - 1, wx, G + up + 5, wz - 1, Block.RedPlanks);
  box(g, wx - 2, G + up + 6, wz - 1, wx + 1, G + up + 6, wz - 1, Block.Lamp);
  // The other end: the same tower, turned round, on the far half (its twin stands on the near half).
  const fx = wx, fz = S - 1 - wz;
  box(g, fx - 1, G + 1, fz, fx, G + up - 1, fz + 1, Block.RedPlanks);
  for (let u = -2; u <= 2; u++) for (let v = -2; v <= 2; v++) twin(g, fx + u, G + up, fz + v, Math.abs(u) === 2 || Math.abs(v) === 2 ? Block.Gold : Block.WoolBlue);
  box(g, fx - 1, G + up + 1, fz + 1, fx, G + up + 5, fz + 1, Block.RedPlanks);
  box(g, fx - 2, G + up + 6, fz + 1, fx + 1, G + up + 6, fz + 1, Block.Lamp);
  for (let z = wz + 3; z < fz - 2; z++) twin(g, wx, G + up, z, z % 6 === 0 ? Block.Gold : Block.WoolWhite);
  pad(w, g, wx + 4, G, wz - 1, [0, 1.3, 0]);
  pad(w, g, fx + 4, G, fz + 1, [0, 1.3, 0]);

  // Strings of lamps along the way to the tent, small trees and flowers at the rim.
  for (const s of [-1, 1]) for (const z of [C - 13, C - 17]) {
    const x = s < 0 ? C - 5 : C + 4;
    box(g, x, G + 1, z, x, G + 4, z, Block.LightPlanks);
    twin(g, x, G + 5, z, Block.Lamp);
  }
  for (const [x, z, h] of [[C - 23, C - 44, 5], [C + 17, C - 47, 5], [C + 28, C - 9, 5]] as const) if (t.inside(x, z)) tree(g, x, G + 1, z, h, Block.BirchLog, Block.BirchLeaves, 2215 + x);
  for (let z = 0; z < C; z++) for (let x = 0; x < S; x++) {
    if (!t.inside(x, z) || solidAt(g, x, G + 1, z)) continue;
    const b = g.get(x, G, z);
    if ((b === Block.Turf || b === Block.TurfDark) && hash2(x, z, 2216) < 0.045) decorate(g, x, G + 1, z, hash2(z, x, 2217) < 0.5 ? Block.FlowerYellow : Block.FlowerRed);
  }
  dye(w, false);

  const y = G + 1, spawns = [-3, 3, -7, 7, -10, 10].map((u) => ({ x: C + u + (u < 0 ? -0.5 : 0.5), y, z: TENT_Z - (Math.abs(u) > 8 ? 6.5 : Math.abs(u) > 5 ? 9.5 : 11.5), yaw: 0 }));
  return {
    id: 'big_top', name: 'Big Top', theme: 'A circus', world: w,
    spawns: [{ x: C, y, z: C - 20, yaw: 0 }, { x: C, y, z: C + 20, yaw: 180 }],
    bases: bases(S, false, { spawns, flag: { x: C, y: G + 2, z: TENT_Z } }),
    view: { x: C + 52, y: G + 33, z: C - 30, yaw: 60, pitch: 29 },
    skyTop: 0x4f9be8, skyHorizon: 0xffe3ec, fog: 0xf0dfe6, voidY: LOW + 2, below: 'void',
    notes: {
      size: '116 x 116 blocks (the fairground 62 x 104); the flags stand 66 apart',
      hazards: 'The drop from the hill all round (out); seven blocks down from the high wire',
      features: 'For each team a great tent 30 wide, open in front and at the sides, the flag on a star in its ring (+1), places to come back behind the ring. In the middle a carousel to run through. On each lawn an elephant on a drum, popcorn as big as a hut, two booths, a ring of fire on a pole, lamps; along each edge a high wire one block wide between two platforms (+7)',
      pads: 'For each team a cannon (left of the way to the tent) that fires you 17 blocks across the lawn, through the ring of fire, and two trampolines, straight up to the high wire',
    },
    backdrop: fairland,
    plane: { y: LOW + 0.85, tile: 'grass_top', fill: 0x6aa04c },
  };
}

/** Hills with a big wheel, more tents and hot-air balloons. */
function fairland(): Backdrop {
  const { g, done } = scenery(S, 104, 88);
  const green = (_x: number, _y: number, _z: number, under: number) => (under === 0 ? Block.Grass : under < 3 ? Block.Dirt : Block.Stone);
  for (const [x, z, R, p] of [[C - 98, C - 24, 40, 26], [C + 98, C - 46, 38, 30], [C - 40, C - 112, 42, 32], [C + 44, C - 116, 36, 24], [C - 104, C + 40, 34, 22]] as const) mountain(g, x, z, R, LOW + p, LOW - 1, 2220 + R, 88, green);
  // The big wheel: two rims, spokes, cabins of every color, legs.
  const wx = C + 78, wy = LOW + 32, wz = C - 6, cols = [Block.WoolRed, Block.WoolYellow, Block.WoolGreen, Block.WoolPurple, Block.WoolOrange, Block.WoolSky, Block.WoolPink, Block.WoolWhite];
  for (const u of [-3, 3]) {
    hoop(g, wx + u, wy, wz, 26, 0.9, 'x', () => Block.WhiteTile);
    for (let i = 0; i < 8; i++) sweep(g, [[wx + u, wy, wz], [wx + u, wy + Math.sin((i / 8) * TAU) * 26, wz + Math.cos((i / 8) * TAU) * 26]], () => 0.45, Block.Metal, false);
    for (const v of [-13, 13]) sweep(g, [[wx + u * 1.6, wy, wz], [wx + u * 1.9, LOW, wz + v]], () => 0.8, Block.RedPlanks, false);
  }
  box(g, wx - 5, wy - 1, wz - 1, wx + 4, wy, wz, Block.Gold);
  for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU; orb(g, wx, wy + Math.sin(a) * 26 - 1.5, wz + Math.cos(a) * 26, 2.6, (_x, yy) => (yy > 0.6 ? Block.WoolWhite : cols[i % 8]!)); }
  // Small tents down in the grass.
  for (const [x, z, c] of [[C + 62, C - 32, Block.WoolYellow], [C - 64, C - 40, Block.WoolGreen], [C - 74, C - 12, Block.WoolPurple], [C - 60, C + 18, Block.WoolOrange]] as const) {
    post(g, x, LOW, z, 5, () => 6, (_k, a) => (Math.floor(((a + Math.PI) / TAU) * 12) % 2 ? c : Block.WoolWhite));
    post(g, x, LOW + 5, z, 9, (k) => 7 - k * 0.75, (_k, a) => (Math.floor(((a + Math.PI) / TAU) * 12) % 2 ? c : Block.WoolWhite));
  }
  // Hot-air balloons.
  for (const [x, y, z, a, b] of [[C - 70, 62, C - 66, Block.WoolRed, Block.WoolYellow], [C + 26, 70, C - 88, Block.WoolSky, Block.WoolWhite], [C + 84, 58, C - 76, Block.WoolPurple, Block.WoolPink]] as const) {
    orb(g, x, y, z, 9, wedges([a, b], 12));
    post(g, x, y - 12, z, 4, (k) => 2.2 + k * 0.9, () => b);
    box(g, x - 1, y - 17, z - 1, x + 1, y - 15, z + 1, Block.LightPlanks);
    for (const u of [-1, 1]) box(g, x + u, y - 14, z, x + u, y - 13, z, Block.SpruceLog);
  }
  for (let i = 0; i < 70; i++) {
    const a = hash2(i, 1, 2221) * Math.PI, r = 74 + hash2(i, 2, 2222) * 60, x = Math.round(C + Math.cos(a) * r), z = Math.round(C - Math.sin(a) * r), y = Math.max(LOW, topOf(g, x, z, 46));
    const on = g.get(x, y, z);
    if (y > LOW && on !== Block.Grass) continue;
    tree(g, x, y + 1, z, 5 + (i % 4), i % 4 ? Block.OakLog : Block.BirchLog, i % 4 ? Block.OakLeaves : Block.BirchLeaves, 2223 + i);
  }
  return done();
}
