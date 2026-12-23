/**
 * Thin Ice (a frozen lake), made for Last One Standing, 2026-12-23. It stands where the spec had Molten Ring, a lava arena:
 * the owner had the lava maps deleted.
 *
 * A round sheet of ice under snow, 76 across in a 96 x 96 world, on a black lake between white mountains at dawn. Behind the
 * closing ring it breaks away (`sinks`) from the shore inward. Two mammoths stand frozen where they broke through long ago:
 * run under their bellies and between their tusks. Penguins, a camp of ice blocks, a fishing hole with its flag, spikes of
 * blue ice, and long cracks that already show where it will give.
 */
import { Block, World, type Backdrop, type MapDef } from '../world.ts';
import { hash2 } from '../../util/rng.ts';
import { arena, box, decorate, mountain, scenery, spruce, topOf, twin, type Grid } from '../mapkit.ts';
import { symNoise } from './openkit.ts';
import { orb, post } from './funkit.ts';
import { ball, sweep, type P3 } from './propkit.ts';

const S = 96, HEIGHT = 52, G = 20, C = S / 2, R = 38, SPAWN_Z = C - 25, LAKE = 13;

/** A mammoth, fourteen long and thirteen high, looking along +z: brown wool, a shaggy hem, long bone tusks. */
function mammoth(g: Grid, x: number, y: number, z: number): void {
  const fur = (a: number, b: number, c: number) => (hash2(Math.floor(a * 3 + b), Math.floor(c * 5), 1902) < 0.3 ? Block.SpruceLog : Block.Chocolate);
  // Legs: round posts, standing in broken ice.
  for (const [u, v] of [[-2.4, -4], [2.4, -4], [-2.4, 3], [2.4, 3]] as const) {
    post(g, x + u, y, z + v, 5, (k) => (k === 0 ? 1.7 : 1.45), (k) => (k === 0 ? Block.SpruceLog : Block.Chocolate));
    for (const [a, b] of [[-2, 0], [2, 1], [0, -2]] as const) decorate(g, Math.round(x + u + a), y, Math.round(z + v + b), hash2(u + a, v + b, 1903) < 0.6 ? Block.PackedIce : Block.BlueIce);
  }
  // The body: higher at the shoulders, with a hem of long fur.
  for (let k = -7; k <= 6; k++) orb(g, x, y + 7 + (k > 2 ? 0.8 : k < -4 ? -0.6 : 0), z + k, 4 - Math.max(0, Math.abs(k + 0.5) - 5) * 0.9, (a, b, c) => fur(a, b, c + k), y + 4);
  for (let k = -5; k <= 4; k++) for (const s of [-1, 1]) if (hash2(k, s, 1904) < 0.75) twin(g, Math.round(x + s * 3), y + 4, z + k, Block.SpruceLog);
  // Snow on the back.
  for (let k = -6; k <= 5; k++) for (let u = -2; u <= 2; u++) if (hash2(u, k, 1905) < 0.72) twin(g, x + u, topOf(g, x + u, z + k, y + 14) + 1, z + k, Block.Snow);
  // The head, the dome on it, ears, eyes.
  orb(g, x, y + 9, z + 9, 3.1, (a, b, c) => fur(a, b, c));
  orb(g, x, y + 11.4, z + 8.6, 1.9, () => Block.SpruceLog);
  for (const s of [-1, 1]) {
    box(g, x + s * 3, y + 8, z + 7, x + s * 3, y + 10, z + 8, Block.SpruceLog);
    twin(g, x + s * 2, y + 10, z + 11, Block.WoolBlack);
  }
  // The trunk curls up, the tusks sweep out, forward and in again.
  sweep(g, [[x, y + 8, z + 12], [x, y + 4.5, z + 14], [x, y + 2.4, z + 15.4], [x, y + 3.2, z + 17.4]], (t) => 1.25 - t * 0.6, Block.Chocolate);
  for (const s of [-1, 1]) {
    const pts: P3[] = [[x + s * 1.8, y + 7, z + 11.4], [x + s * 4.2, y + 4.4, z + 13.6], [x + s * 5, y + 3.4, z + 17], [x + s * 2.8, y + 5.4, z + 19.4]];
    sweep(g, pts, (t) => 1 - t * 0.6, Block.Bone);
  }
}

function penguin(g: Grid, x: number, y: number, z: number, f: 1 | -1): void {
  for (const u of [0, 1]) twin(g, x + u, y, z, Block.WoolOrange);
  for (let k = 0; k < 3; k++) for (const u of [0, 1]) for (const v of [0, 1]) twin(g, x + u, y + 1 + k, z + v, (f > 0 ? v === 1 : v === 0) && k < 2 ? Block.WoolWhite : Block.WoolBlack);
  twin(g, x, y + 3, z + (f > 0 ? 2 : -1), Block.WoolOrange);
}

export function thinIce(): MapDef {
  const w = new World(S, HEIGHT, S), g = arena(w);
  for (let z = 0; z < C; z++) for (let x = 0; x < S; x++) {
    const dx = x + 0.5 - C, dz = z + 0.5 - C, d = Math.hypot(dx, dz), a = Math.atan2(dz, dx);
    if (d > R - symNoise(S, x, z, 5, 1911) * 3.2) continue;
    // Cracks run out from the middle in bent lines, and round it where the sheet will break.
    const bend = a + symNoise(S, x, z, 9, 1912) * 0.9, ray = d > 9 && Math.abs(Math.sin(bend * 5)) * d < 1.1, hoop = Math.abs(((d + symNoise(S, x, z, 7, 1913) * 4) % 11) - 5.5) > 5.05 && d > 9;
    const bare = symNoise(S, x, z, 7, 1914) > 0.62 && d > 8, drift = !bare && d > 12 && symNoise(S, x, z, 6, 1915) > 0.66;
    const star = d < 7.4 && (d > 6.3 || Math.abs(Math.sin(a * 4)) > 0.86 - d * 0.03);
    const top = star ? (d > 6.3 ? Block.WoolSky : Block.WhiteTile) : ray || hoop ? Block.BlueIce : bare ? Block.Ice : Block.Snow;
    twin(g, x, G, z, top);
    if (drift) twin(g, x, G + 1, z, Block.Snow);
    for (let y = G - 1; y > G - 4 - symNoise(S, x, z, 3, 1916) * 3; y--) twin(g, x, y, z, y > G - 2 ? Block.PackedIce : Block.BlueIce);
  }
  const at = (x: number, z: number) => topOf(g, x, z, G + 2) + 1;
  mammoth(g, C - 24, G + 1, C - 12);
  // Blue spikes near the shore, leaning out.
  for (const [a, r, h] of [[-0.5, 32, 9], [-0.62, 30, 6], [-2.35, 32, 10], [-2.5, 30, 6], [-1.25, 33, 7]] as const) {
    const x = C + Math.cos(a) * r, z = C + Math.sin(a) * r;
    sweep(g, [[x, G, z], [x + Math.cos(a) * 1.6, G + h, z + Math.sin(a) * 1.6]], (t) => 1.9 * (1 - t) + 0.3, Block.BlueIce, false);
    ball(g, x - Math.cos(a) * 1.5, G + 1, z - Math.sin(a) * 1.5, 1.2, Block.PackedIce);
  }
  // The camp: a half round wall of ice blocks and two tents of hide.
  for (let k = 0; k < 22; k++) {
    const a = -2.7 + k * 0.12, x = Math.round(C + 19 + Math.cos(a) * 6.4), z = Math.round(C - 15 + Math.sin(a) * 6.4);
    for (let y = 0; y < (k % 5 === 4 ? 1 : 2); y++) twin(g, x, at(x, z) + (y ? 1 : 0) - (y && g.get(x, at(x, z) - 1, z) !== Block.PackedIce ? 0 : 0), z, Block.PackedIce);
  }
  for (const [x, z] of [[C + 17, C - 17], [C + 22, C - 13]] as const) post(g, x, at(x, z), z, 5, (k) => 2.6 - k * 0.55, (k, a) => (k === 4 ? Block.SpruceLog : Math.floor((a + Math.PI) * 2) % 3 === 0 ? Block.SprucePlanks : Block.LightPlanks));
  post(g, C + 13, G + 1, C - 12, 1, () => 1.2, () => Block.SpruceLog);
  twin(g, C + 13, G + 2, C - 12, Block.Glowstone);
  // The fishing hole: a rim of cut ice, a stool, a pole with a flag. (Closed over again: nobody falls in.)
  for (let u = -2; u <= 2; u++) for (let v = -2; v <= 2; v++) if (Math.abs(u) + Math.abs(v) < 4) twin(g, C + 8 + u, G, C - 27 + v, Math.abs(u) + Math.abs(v) > 2 ? Block.WoolSky : Block.BlueIce);
  box(g, C + 12, G + 1, C - 27, C + 12, G + 5, C - 27, Block.SpruceLog);
  for (const [u, k] of [[1, 5], [2, 5], [3, 5], [1, 4], [2, 4]] as const) twin(g, C + 12 + u, G + k, C - 27, Block.WoolRed);
  box(g, C + 5, G + 1, C - 28, C + 5, G + 1, C - 27, Block.SprucePlanks);
  for (const [x, z, f] of [[C - 8, C - 30, 1], [C - 11, C - 28, 1], [C - 5, C - 32, 1], [C + 29, C - 3, -1], [C + 26, C - 6, -1]] as const) penguin(g, x, at(x, z), z, f);
  return {
    id: 'thin_ice', name: 'Thin Ice', theme: 'Frozen lake', world: w, sinks: 1.5,
    spawns: [{ x: C, y: G + 1, z: SPAWN_Z, yaw: 0 }, { x: C, y: G + 1, z: S - SPAWN_Z, yaw: 180 }],
    view: { x: C + 38, y: G + 24, z: C - 40, yaw: 43, pitch: 28 },
    skyTop: 0x3c6fb4, skyHorizon: 0xf7d9c9, fog: 0xe6dce4, voidY: LAKE - 3, below: 'void',
    notes: {
      size: '96 x 96 blocks (the ice 76 across)',
      hazards: 'The lake all round (out), slippery where the ice is bare. In Last One Standing it breaks away from the outside in, right behind the ring',
      features: 'A round frozen lake under snow with cracks in it; two mammoths to run under, spikes of blue ice at the shore, a camp behind a low ice wall, a fishing hole, penguins',
    },
    backdrop: shore,
    plane: { y: LAKE + 0.8, tile: 'water', fill: 0x16324c },
  };
}

function shore(): Backdrop {
  const { g, done } = scenery(S, 104, 78);
  for (const [x, z, r, p] of [[C - 92, C - 30, 36, 50], [C + 92, C - 48, 38, 58], [C - 38, C - 108, 34, 48], [C + 38, C - 114, 34, 56]] as const) mountain(g, x, z, r, LAKE + p, LAKE - 3, 1931 + r + p, 76, (_x, y, _z, under) => (under < 2 ? Block.Snow : y > LAKE + 22 ? Block.Stone : Block.PackedIce));
  // Loose floes on the water.
  for (let i = 0; i < 40; i++) {
    const a = hash2(i, 1, 1932) * Math.PI, r = 62 + hash2(i, 2, 1933) * 44, cx = C + Math.cos(a) * r, cz = C - Math.sin(a) * r, q = 1.5 + hash2(i, 3, 1934) * 4;
    for (let u = -6; u <= 6; u++) for (let v = -6; v <= 6; v++) if (Math.hypot(u, v * 1.3) < q) { decorate(g, Math.round(cx + u), LAKE, Math.round(cz + v), Block.PackedIce); decorate(g, Math.round(cx + u), LAKE + 1, Math.round(cz + v), Block.Snow); }
  }
  for (let i = 0; i < 54; i++) {
    const a = hash2(i, 5, 1935) * Math.PI, r = 70 + hash2(i, 6, 1936) * 52, x = Math.round(C + Math.cos(a) * r), z = Math.round(C - Math.sin(a) * r), y = topOf(g, x, z, 64);
    if (y > LAKE + 3 && y < LAKE + 26) spruce(g, x, y + 1, z, 7 + Math.floor(hash2(i, 7, 1937) * 6), true, 1938 + i);
  }
  return done();
}
