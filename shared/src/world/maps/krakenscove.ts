/**
 * Kraken's Cove (a wrecked shore), large special arena, 2026-12-23 (owner: "make others ... special like the cake the chess
 * the dinasaur ribs").
 *
 * An island of sand and grass, 80 x 96 in a 128 x 128 world, that a sea monster has got hold of; spawns 54 apart. Its arms
 * come up out of the sea at the shore, as thick as a tower, and curl over the open ground: run under them. Each half has
 * three of them, the ribs of a wrecked ship to fight through, a treasure chest, an anchor, barrels and a rocky rise (+3).
 * In the middle a tide pool lies round a flat stone. The kraken itself looks on from the sea.
 */
import { Block, World, type Backdrop, type MapDef } from '../world.ts';
import { hash2 } from '../../util/rng.ts';
import { arena, box, decorate, mountain, scatter, scenery, topOf, twin, vnoise, type Grid } from '../mapkit.ts';
import { lay, onLine, oval, palm, ring, terrain, type Terrain } from './openkit.ts';
import { orb, post } from './funkit.ts';
import { ball, sweep, type P3 } from './propkit.ts';

const S = 128, HEIGHT = 54, G = 16, C = S / 2, SPAWN_Z = C - 27, SEA = G - 3;

function cove(): Terrain {
  return terrain({
    S, seed: 1451, spawn: [C, SPAWN_Z],
    shape: oval(S, 40, 48, 2.4, 0.26, 1452),
    hills: [
      { x: C - 26, z: C - 24, r: 11, rz: 10, h: 3, flat: 0.35 }, { x: C + 12, z: C - 39, r: 8, h: 1, flat: 0.5 },
      { x: C, z: C, r: 13, rz: 11, h: -1, flat: 0.6, mid: true },
    ],
    pools: [{ x: C, z: C, r: 9.5, rz: 7.5, depth: 1, bed: Block.Sand, mid: true }],
    roughness: 0.35,
  });
}

/** An arm of the kraken along the points: purple, thinner to its tip, with two rows of pink suckers on its inner side. */
function arm(g: Grid, pts: P3[], r0: number, r1: number, inner: P3): void {
  sweep(g, pts, (t) => r0 + (r1 - r0) * Math.pow(t, 0.85), Block.WoolPurple);
  const n = pts.length - 1;
  for (let i = 0; i < n * 7; i++) {
    const f = (i + 0.5) / 7, k = Math.floor(f), t = f - k, a = pts[k]!, b = pts[k + 1]!, r = r0 + (r1 - r0) * Math.pow(f / n, 0.85);
    if (r < 0.9) break;
    const p = [0, 1, 2].map((j) => a[j]! + (b[j]! - a[j]!) * t) as [number, number, number];
    // Towards the inside of the curl, off the arm's own direction.
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], dl = Math.hypot(d[0]!, d[1]!, d[2]!) || 1, q = [inner[0] - p[0], inner[1] - p[1], inner[2] - p[2]];
    const dot = (q[0]! * d[0]! + q[1]! * d[1]! + q[2]! * d[2]!) / (dl * dl), m = q.map((v, j) => v - d[j]! * dot), ml = Math.hypot(m[0]!, m[1]!, m[2]!) || 1;
    ball(g, p[0] + (m[0]! / ml) * r, p[1] + (m[1]! / ml) * r, p[2] + (m[2]! / ml) * r, r > 1.8 ? 0.95 : 0.5, i % 2 ? Block.WoolPink : Block.WoolPurple);
  }
}

/** The wreck: a keel and ribs lying open, planks still on some of them, a broken deck and the mast fallen across. */
function wreck(g: Grid, x: number, y: number, z: number, n: number): void {
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), w = 6.4 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.14 + t * 0.8)), 0.6), h = 7 + (t < 0.16 ? (0.16 - t) * 22 : t > 0.8 ? (t - 0.8) * 16 : 0);
    twin(g, x, y - 1, z + i, Block.SpruceLog);
    twin(g, x - 1, y - 1, z + i, Block.SpruceLog);
    for (let k = 0; k < h; k++) {
      const a = w * Math.sqrt(Math.min(1, (k + 0.7) / 5.4));
      for (const s of [-1, 1]) {
        const px = Math.floor(x + s * a - (s < 0 ? 0 : 0.01)), rib = i % 4 === 0;
        const kept = s < 0 ? hash2(Math.floor(i / 3), Math.floor(k / 2), 1453) < 0.62 && k < 5 : hash2(Math.floor(i / 4), Math.floor(k / 2), 1454) < 0.3 && k < 4;
        if (rib || kept) twin(g, px, y + k, z + i, rib ? Block.SpruceLog : k === 4 ? Block.RedPlanks : (i + k) % 7 ? Block.SprucePlanks : Block.Planks);
      }
    }
  }
  // What is left of the deck at the stern, and the mast lying over the side with torn sail on it.
  for (let i = n - 8; i < n - 1; i++) for (let a = -5; a < 5; a++) if (hash2(a + 9, i, 1455) < 0.8) twin(g, x + a, y + 5, z + i, Block.Planks);
  sweep(g, [[x + 2, y + 6, z + 13], [x - 6, y + 4, z + 11], [x - 15, y + 0.6, z + 8.5]], () => 0.85, Block.SpruceLog, false);
  for (let k = 0; k < 9; k++) for (let d = 0; d < 5 - Math.floor(hash2(k, 3, 1456) * 3); d++) twin(g, x - 5 - k, Math.max(y, y + 4 - Math.floor(k * 0.38)) , z + 12 + d - Math.floor(k * 0.25), (k + d) % 5 ? Block.WoolWhite : Block.WoolRed);
}

export function krakensCove(): MapDef {
  const w = new World(S, HEIGHT, S);
  const g = arena(w);
  const t = cove();
  const at = (x: number, z: number) => topOf(g, x, z, G + 6);
  lay(g, t, G, () => 1, (x, y, z, k) => {
    const e = t.edge(x, z), d = Math.hypot(x + 0.5 - C, z + 0.5 - C);
    if (k === 0) {
      if (ring(x, z, C, SPAWN_Z, 0, 3.4)) return ring(x, z, C, SPAWN_Z, 2.3, 3.4) ? Block.MossyBricks : Block.StoneBricks;
      if (t.level(x, z) >= 2) return vnoise(x, z, 3, 1457) > 0.6 ? Block.Stone : t.lip(x, z) ? Block.MossyCobblestone : Block.Moss;
      if (e + (vnoise(x, z, 5, 1458) - 0.5) * 0.3 > 0.7 || t.shore(x, z) || d < 13) return Block.Sand;
      if (onLine(x, z, [[C, SPAWN_Z], [C + 5, C - 18], [C + 1, C - 10]], 1.6, 0.8, 1459)) return hash2(x, z, 1460) < 0.4 ? Block.Gravel : Block.Path;
      return Block.Grass;
    }
    if (e > 0.72 && k < 4) return Block.Sand;
    if (k < 3) return Block.Dirt;
    return vnoise(x + y, z - y, 4, 1461) > 0.66 ? Block.MossyCobblestone : Block.Stone;
  });
  // The flat stone in the tide pool.
  post(g, C, G - 1, C, 1, () => 3.6, (_k, a, d) => (d > 2.6 ? Block.MossyBricks : Math.floor((a + 10) * 3) % 2 ? Block.Polished : Block.StoneBricks));

  // The arms: one arches over the field, one curls up by the wreck, one lies with its tip rolled up on the sand.
  arm(g, [[C + 38, SEA - 3, C - 4], [C + 37.5, G + 9, C - 5], [C + 32, G + 18, C - 8], [C + 22, G + 19, C - 12], [C + 14, G + 12, C - 15], [C + 11.5, G + 4, C - 16], [C + 13, G + 1.4, C - 17.5]], 2.9, 1.1, [C + 24, G + 4, C - 11]);
  arm(g, [[C - 37, SEA - 3, C - 10], [C - 36.5, G + 8, C - 10], [C - 33, G + 17, C - 8], [C - 26, G + 21, C - 6], [C - 20.5, G + 18, C - 5], [C - 20, G + 13.5, C - 4.6], [C - 23.5, G + 12.5, C - 5], [C - 24.5, G + 15.5, C - 5.2]], 2.8, 0.7, [C - 25, G + 12, C - 6]);
  arm(g, [[C - 13, SEA - 3, C - 46], [C - 12.5, G + 5, C - 44], [C - 10, G + 8.5, C - 39], [C - 7.5, G + 5, C - 34.5], [C - 9, G + 1.6, C - 31], [C - 13, G + 1.4, C - 30.5], [C - 14.5, G + 1.4, C - 33.5], [C - 12, G + 1.4, C - 35]], 2.5, 0.8, [C - 11, G + 1, C - 34]);

  wreck(g, C + 25, at(C + 25, C - 30) + 1, C - 42, 30);
  // The chest, open, gold spilling out of it.
  const hx = C - 17, hz = C - 19, hy = at(hx, hz) + 1;
  for (let a = 0; a < 6; a++) for (let b = 0; b < 4; b++) for (let k = 0; k < 3; k++) if (a === 0 || a === 5 || b === 0 || b === 3 || k === 0) twin(g, hx + a, hy + k, hz + b, a === 0 || a === 5 || k === 2 ? Block.SprucePlanks : Block.Planks);
  for (let a = 1; a < 5; a++) for (const b of [1, 2]) for (let k = 1; k < 3 + ((a + b) % 3 === 0 ? 1 : 0); k++) twin(g, hx + a, hy + k, hz + b, (a * 3 + b + k) % 7 === 0 ? Block.Crystal : Block.Gold);
  for (let a = 0; a < 6; a++) for (let k = 0; k < 4; k++) twin(g, hx + a, hy + 3 + k, hz - 1, k === 0 || a === 0 || a === 5 || k === 3 ? Block.SprucePlanks : Block.Planks);
  for (const [a, b] of [[2, 4], [3, 4], [4, 5], [6, 3], [1, 5]] as const) twin(g, hx + a, at(hx + a, hz + b) + 1, hz + b, Block.Gold);
  // An anchor stuck in the sand, barrels.
  const ax = C + 8, az = C - 31, ay = at(ax, az) + 1;
  for (let k = 0; k < 10; k++) twin(g, ax, ay + k, az, Block.Metal);
  for (let u = -2; u <= 2; u++) twin(g, ax + u, ay + 8, az, Block.Metal);
  sweep(g, [[ax - 4, ay + 3.6, az + 0.5], [ax - 2.6, ay + 1, az + 0.5], [ax + 0.5, ay + 0.2, az + 0.5], [ax + 3.6, ay + 1, az + 0.5], [ax + 5, ay + 3.6, az + 0.5]], () => 0.6, Block.Metal);
  for (const [x, z] of [[C - 1, C - 38], [C + 1, C - 40], [C + 16, C - 24], [C - 30, C - 14]] as const) {
    const y = at(x, z);
    for (const k of [1, 2]) for (const a of [0, 1]) for (const b of [0, 1]) twin(g, x + a, y + k, z + b, k === 1 ? Block.SprucePlanks : Block.SpruceLog);
  }
  for (const [x, z, h] of [[C - 34, C - 20, 6], [C + 9, C - 41, 7], [C - 24, C - 34, 6]] as const) palm(g, x, at(x, z) + 1, z, h, 1462);
  scatter(g, 1463, (v, x, _y, z) => {
    if (Math.hypot(x + 0.5 - C, z + 0.5 - SPAWN_Z) < 4) return 0;
    return v < 0.2 ? Block.TallGrass : v < 0.25 ? Block.Fern : v < 0.265 ? Block.FlowerYellow : 0;
  });
  for (const [x, z] of [[C - 18, C - 38], [C + 4, C - 8]] as const) decorate(g, x, at(x, z) + 1, z, Block.WoolPink);

  return {
    id: 'krakens_cove', name: "Kraken's Cove", theme: 'Stormy sea', world: w,
    spawns: [{ x: C, y: G + 1, z: SPAWN_Z, yaw: 0 }, { x: C, y: G + 1, z: S - SPAWN_Z, yaw: 180 }],
    view: { x: C - 44, y: G + 27, z: C - 50, yaw: 318, pitch: 26 },
    skyTop: 0x3f5f86, skyHorizon: 0xc9d6da, fog: 0xa9bcc6, voidY: SEA - 1, below: 'void',
    notes: {
      size: '128 x 128 blocks (the island 80 x 96)',
      hazards: 'The sea on every side (out); the tide pool in the middle, one block deep',
      features: 'Open grass and sand; on each half three arms of the kraken (one arching over the field to run under), a wrecked ship open on one side, a treasure chest, an anchor, barrels, palms and a rocky rise (+3)',
    },
    backdrop: krakenScenery,
    plane: { y: SEA + 0.86, tile: 'water', fill: 0x24506e },
  };
}

/** The kraken's head rising from the sea with more of its arms round it, and dark rocks. */
function krakenScenery(): Backdrop {
  const { g, done } = scenery(S, 100, 80);
  const kx = C - 8, kz = C - 88;
  orb(g, kx, SEA + 14, kz, 20, (x, y, z) => {
    // Two eyes towards the island, and a pale mottled brow.
    for (const s of [-1, 1]) {
      const a = x - s * 9, b = y + 1;
      if (z > 8 && (a / 4.6) ** 2 + (b / 3.6) ** 2 < 1) return Math.abs(a) < 1.2 ? Block.WoolBlack : (a / 4.6) ** 2 + (b / 3.6) ** 2 > 0.72 ? Block.WoolOrange : Block.WoolYellow;
    }
    return vnoise(x + 60 + y, z + 60, 4, 1471) > 0.68 ? Block.WoolPink : Block.WoolPurple;
  }, SEA - 2);
  orb(g, kx, SEA + 32, kz - 6, 15, (x, y, z) => (vnoise(x + 90, z + y + 90, 4, 1472) > 0.7 ? Block.WoolPink : Block.WoolPurple));
  for (const [i, [x, z, dx, dz]] of ([[-48, -88, 8, 10], [34, -90, -6, 12], [58, -100, 10, 6], [-66, -108, -12, 4], [84, -30, 8, -14], [-92, -30, -6, -12]] as const).entries()) {
    const X = C + x, Z = C + z;
    arm(g, [[X, SEA - 4, Z], [X, SEA + 14, Z], [X + dx, SEA + 28, Z + dz], [X + dx * 2.2, SEA + 32, Z + dz * 2], [X + dx * 2.8, SEA + 25, Z + dz * 2.6], [X + dx * 2.2, SEA + 21, Z + dz * 2.2]], 4.2, 1.2, [X + dx * 1.4, SEA + 18, Z + dz * 1.4]);
    void i;
  }
  const rock = (_x: number, y: number, _z: number, under: number) => (under === 0 && y < SEA + 14 ? Block.MossyCobblestone : Block.Stone);
  for (const [x, z, R, p] of [[C - 110, C - 60, 20, 30], [C + 100, C - 74, 24, 36], [C + 70, C - 118, 18, 24]] as const) mountain(g, x, z, R, SEA + p, SEA - 3, 1473 + R, 80, rock);
  return done();
}
