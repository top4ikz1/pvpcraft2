/**
 * Dragon's Rest (highland valley), large arena, 2026-12-22 (owner: replace the neon and lava maps "with something
 * cooler").
 *
 * An open green valley floor, 84 x 104 in a 128 x 128 world, where two dragons fell long ago; spawns 56 apart. Each one's
 * skeleton lies along one side: a skull as big as a house with its jaw on the grass, a neck, a rib cage you can run and
 * fight under, a folded wing and a tail that sinks into the ground. Their hoard still lies on the low mound (+2) in the
 * middle. Hills (+3 and +2) rise on both sides; past the edge is a cliff.
 */
import { Block, World, type Backdrop, type MapDef } from '../world.ts';
import { hash2 } from '../../util/rng.ts';
import { arena, box, mountain, scatter, scenery, spruce, topOf, twin, vnoise, type Grid } from '../mapkit.ts';
import { lay, onLine, oval, terrain, type Terrain } from './openkit.ts';
import { sweep, type P3 } from './propkit.ts';

const S = 128, HEIGHT = 58, G = 24, C = S / 2, SPAWN_Z = C - 28;
/** The valley far below: falling off the cliff is out. */
const LOW = 8;

function restTerrain(): Terrain {
  return terrain({
    S,
    seed: 1151,
    spawn: [C, SPAWN_Z],
    shape: oval(S, 42, 52, 2.6, 0.16, 1152),
    hills: [
      { x: C, z: C, r: 10, rz: 9, h: 2, flat: 0.45, mid: true },
      { x: C - 28, z: C - 27, r: 12, rz: 11, h: 3, flat: 0.3 },
      { x: C + 31, z: C - 30, r: 9, rz: 8, h: 2, flat: 0.35 },
    ],
    roughness: 0.35,
  });
}

/** The backbone, from the skull to the tip of the tail: x and z from the middle, height over the grass. */
const SPINE: P3[] = [[16, 4, -25], [18, 7, -20], [20, 9.5, -14], [21.5, 10.5, -7], [21.5, 10, 0], [20, 7.5, 7], [17, 4.5, 13], [14.5, 2, 18.5], [15.5, 0.8, 24], [19.5, 0.3, 28]];

function dragon(g: Grid): void {
  const P = SPINE.map(([x, y, z]): P3 => [C + x, G + 1 + y, C + z]);
  sweep(g, P, (t) => (t < 0.12 ? 1.2 : t < 0.6 ? 1.45 : 1.45 - (t - 0.6) * 2), Block.Bone);
  // Spikes along the back.
  for (let i = 1; i < 26; i++) {
    const [x, y, z] = point(P, i / 32);
    if (i % 2) sweep(g, [[x, y + 1, z], [x, y + 2.6, z + 0.8]], () => 0.5, Block.Bone, false);
  }
  // Ribs: pairs of arches from the backbone down to the ground, two or three clear blocks between them.
  for (let i = 0; i < 7; i++) {
    const t = 0.22 + i * 0.062, [x, y, z] = point(P, t), [x2, , z2] = point(P, t + 0.02);
    const l = Math.hypot(x2 - x, z2 - z) || 1, nx = -(z2 - z) / l, nz = (x2 - x) / l;
    const wide = 7.6 - Math.abs(i - 2.6) * 0.7, h = y - (G + 0.6);
    for (const s of [-1, 1]) {
      const arc: P3[] = [];
      for (let k = 0; k <= 7; k++) {
        const a = (k / 7) * Math.PI * 0.62;
        arc.push([x + nx * s * wide * Math.sin(a), G + 0.6 + h * (0.02 + 0.98 * ((Math.cos(a) + 0.37) / 1.37)), z + nz * s * wide * Math.sin(a)]);
      }
      sweep(g, arc, () => 0.62, Block.Bone);
    }
  }
  // The folded wing: an arm up and out, four fingers fanned down to the grass.
  const sh: P3 = [C + 22, G + 11.5, C - 10], elbow: P3 = [C + 31, G + 16, C - 13], wrist: P3 = [C + 35, G + 14.5, C - 5];
  sweep(g, [sh, elbow, wrist], () => 1.05, Block.Bone);
  for (const tip of [[C + 37, G + 1, C - 17], [C + 38, G + 1, C - 6], [C + 36, G + 1, C + 5], [C + 31, G + 1, C + 12]] as P3[]) {
    sweep(g, [wrist, [(wrist[0] + tip[0]) / 2 + 1.5, (wrist[1] + tip[1]) / 2 + 2.5, (wrist[2] + tip[2]) / 2], tip], (t) => 0.8 - t * 0.35, Block.Bone);
  }
  skull(g, C + 15, G + 1, C - 28);
}

/** A point at part t (0..1) along the straight pieces of a line. */
function point(P: P3[], t: number): P3 {
  const f = Math.max(0, Math.min(P.length - 1.001, t * (P.length - 1))), i = Math.floor(f), k = f - i, a = P[i]!, b = P[i + 1]!;
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
}

/** The skull, looking towards -z: cx is its middle line (between two blocks), z the back of the snout. */
function skull(g: Grid, cx: number, y: number, z: number): void {
  // The brain case: round, sloping down to the neck, with a raised brow over each eye.
  for (let dz = -1; dz < 8; dz++) for (let dx = -5; dx < 5; dx++) for (let h = 2; h < 9; h++) {
    const ax = Math.abs(dx + 0.5) / 4.7, up = (h - 4.4) / (3.4 - Math.max(0, dz - 3) * 0.35), back = (dz - 2.8) / 4.9;
    if (ax ** 2.2 + Math.abs(up) ** 2.2 + Math.abs(back) ** 2.2 < 1) twin(g, cx + dx, y + h, z + dz, Block.Bone);
  }
  for (const s of [-1, 1]) sweep(g, [[cx + s * 3.6, y + 6.8, z - 1.4], [cx + s * 4.6, y + 7.6, z + 1.5], [cx + s * 4.2, y + 7.2, z + 4.5]], () => 0.85, Block.Bone);
  // The snout: long, narrowing and sloping down to a blunt nose with a small horn on it.
  for (let dz = -11; dz < 0; dz++) {
    const k = -dz / 11, w = 3.9 - k * 1.7 + (dz < -8 ? 0.6 : 0), top = 6.4 - k * 2.4 + (dz < -8 ? 0.7 : 0);
    for (let dx = -5; dx < 5; dx++) for (let h = 3; h < 8; h++) {
      const ax = Math.abs(dx + 0.5);
      if (ax < w - Math.max(0, h + 0.5 - (top - 1.2)) * 1.1 && h + 0.5 < top) twin(g, cx + dx, y + h, z + dz, Block.Bone);
    }
    // Teeth down from the upper jaw, long ones in front.
    if (dz % 2 === 0 && dz < -1) for (const dx of [-Math.ceil(w - 0.6), Math.ceil(w - 0.6) - 1]) {
      twin(g, cx + dx, y + 2, z + dz, Block.WoolWhite);
      if (dz === -10 || dz === -6) twin(g, cx + dx, y + 1, z + dz, Block.WoolWhite);
    }
  }
  for (const x of [cx - 1, cx]) twin(g, x, y + 5, z - 10, Block.Bone);
  for (const dx of [-2, 1]) twin(g, cx + dx, y + 4, z - 11, Block.Blackstone);
  // The eyes: deep sockets.
  for (const s of [-1, 1]) for (let h = 4; h <= 5; h++) for (let dz = 0; dz <= 2; dz++) for (const out of [3, 4]) twin(g, s < 0 ? cx - out - 1 : cx + out, y + h, z + dz, out === 4 ? Block.Air : Block.Obsidian);
  // The lower jaw, lying in the grass: a flat step you can run over.
  for (let dz = -10; dz < 3; dz++) for (const s of [-1, 1]) {
    const w = Math.round(3.6 + dz * 0.15);
    twin(g, s < 0 ? cx - w : cx + w - 1, y, z + dz, Block.Bone);
  }
  box(g, cx - 2, y, z - 11, cx + 1, y, z - 11, Block.Bone);
  // Horns, sweeping back and up.
  for (const s of [-1, 1]) {
    sweep(g, [[cx + s * 3, y + 7, z + 4], [cx + s * 6, y + 9, z + 8], [cx + s * 7.5, y + 13, z + 11], [cx + s * 7, y + 17, z + 11.5]], (t) => 1.45 - t * 1, Block.Bone);
    sweep(g, [[cx + s * 4, y + 4, z + 4], [cx + s * 6.5, y + 4.5, z + 7]], (t) => 1.1 - t * 0.5, Block.Bone, false);
  }
}

export function dragonsRest(): MapDef {
  const w = new World(S, HEIGHT, S);
  const g = arena(w);
  const t = restTerrain();
  const hoard = (x: number, z: number) => Math.hypot(x + 0.5 - C, z + 0.5 - C);
  lay(g, t, G, () => LOW - 1, (x, y, z, under) => {
    if (under === 0) {
      const d = hoard(x, z);
      if (d < 5.5 && hash2(x, z, 1153) < 0.75 - d * 0.08) return Block.Gold;
      if (d < 7) return Block.Gravel;
      if (onLine(x, z, [[C, SPAWN_Z], [C - 3, C - 16], [C, C - 7]], 1.6, 0.8, 1154)) return Block.Path;
      const v = vnoise(x, z, 8, 1155);
      return v > 0.76 ? Block.Moss : v < 0.16 ? Block.Gravel : Block.Grass;
    }
    if (under < 3) return Block.Dirt;
    const v = vnoise(x + y, z - y, 5, 1156);
    return v > 0.72 ? Block.Gravel : v < 0.22 ? Block.MossyCobblestone : Block.Stone;
  });
  dragon(g);
  // The hoard: heaps of gold with crystals in them, one step high, round the open middle.
  for (const [dx, dz, b] of [[-4, -3, Block.Gold], [-3, -3, Block.Gold], [-4, -2, Block.Crystal], [3, -5, Block.Gold], [4, -4, Block.Gold], [4, -5, Block.Crystal], [0, -6, Block.Gold]] as const) {
    twin(g, C + dx, topOf(g, C + dx, C + dz, G + 5) + 1, C + dz, b);
  }
  scatter(g, 1157, (v, x, _y, z) => {
    const meadow = vnoise(x, z, 7, 1158) > 0.6;
    if (v < (meadow ? 0.13 : 0.015)) return hash2(z, x, 1159) < 0.6 ? Block.FlowerRed : Block.FlowerYellow;
    return v < (meadow ? 0.3 : 0.12) ? Block.TallGrass : v < (meadow ? 0.33 : 0.14) ? Block.Fern : 0;
  });

  return {
    id: 'dragons_rest',
    name: "Dragon's Rest",
    theme: 'Highlands',
    world: w,
    spawns: [
      { x: C, y: G + 1, z: SPAWN_Z, yaw: 0 },
      { x: C, y: G + 1, z: S - SPAWN_Z, yaw: 180 },
    ],
    view: { x: C + 4, y: G + 21, z: C - 48, yaw: 342, pitch: 25 },
    skyTop: 0x5b86c4,
    skyHorizon: 0xf6dcc0,
    fog: 0xe4d2c0,
    voidY: G - 11,
    below: 'void',
    notes: {
      size: '128 x 128 blocks (the valley floor 84 x 104)',
      hazards: 'The cliff on every side (out)',
      features: 'Open grass with a low mound (+2) in the middle under a scattered hoard of gold; on each half a dragon skeleton 60 long (skull, neck, a rib cage to run under, a folded wing, a tail), a hill (+3) and a knoll (+2)',
    },
    backdrop: restScenery,
    plane: { y: LOW + 0.9, tile: 'spruce_leaves', fill: 0x3a5638 },
  };
}

function restScenery(): Backdrop {
  const { g, done } = scenery(S, 100, 84);
  const rock = (peak: number) => (x: number, y: number, z: number, under: number, top: number) => {
    if (top > LOW + peak * 0.6 + vnoise(x, z, 5, 1160) * 6) return under < 2 ? Block.Snow : Block.Stone;
    if (y > LOW + peak * 0.34) return vnoise(x + y, z, 5, 1161) > 0.6 ? Block.Gravel : Block.Stone;
    return under === 0 ? Block.Grass : Block.Dirt;
  };
  for (const [x, z, R, p] of [[C - 102, C - 24, 38, 64], [C + 100, C - 40, 36, 58], [C - 56, C - 110, 36, 60], [C + 30, C - 122, 38, 66], [C + 104, C + 6, 26, 36]] as const) mountain(g, x, z, R, LOW + p, LOW - 2, 1162 + R + p, 84, rock(p));
  for (let i = 0; i < 40; i++) {
    const a = hash2(i, 1, 1170) * Math.PI, r = 80 + hash2(i, 2, 1171) * 44;
    const x = Math.round(C + Math.cos(a) * r), z = Math.round(C - Math.sin(a) * r), y = Math.max(LOW, topOf(g, x, z, 60));
    if (y < LOW + 18) spruce(g, x, y + 1, z, 8 + Math.floor(hash2(i, 3, 1172) * 6), false, 1173 + i);
  }
  return done();
}
