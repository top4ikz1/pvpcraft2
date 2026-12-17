/**
 * Glacier Flats (ice), big open arena, 2026-12-09 (owner: "i need big open maps, small open maps etc"; open rolling
 * ground, gentle hills, no buildings). 2026-12-14: all cold; the lava and basalt are gone (owner: "cold and hot dont
 * go together").
 *
 * One island 80 x 104 in an icy sea, in a 128 x 128 world; spawns 66 apart. A band of frost-shattered stone runs
 * across the middle with a snowfield on each spawn's side, on four levels:
 * - in the middle, a stone dome (+3) with veins of blue ice;
 * - in each snowfield, two long snow drifts (+2 and +1) and a frozen lake of packed and blue ice (slippery);
 * - in the stone band, a meltwater stream on each side running from a pool out to the edge, where it pours into the
 *   sea (narrow enough to jump).
 * Falling into the sea is out. A gravel track runs from each spawn's stone ring to the dome; a few ice spikes stand
 * out at the rim only. Glaciers stand in the sea.
 */
import { Block, World, type Backdrop, type MapDef } from '../world.ts';
import { hash2 } from '../../util/rng.ts';
import { arena, h3, scenery, twin, vnoise, type Grid } from '../mapkit.ts';
import { falls, lay, onLine, oval, ring, seaPeaks, terrain, type Terrain } from './openkit.ts';

const S = 128;
const HEIGHT = 56;
/** Level 0 of the island: players stand at G + 1. */
const G = 30;
const C = S / 2;
/** The icy sea's surface is the top of this block (drawn as a plane; falling to it is out). */
const SEA = G - 10;
const SPAWN_Z = C - 33;

function glacierTerrain(): Terrain {
  return terrain({
    S,
    seed: 861,
    spawn: [C, SPAWN_Z],
    shape: oval(S, 40, 52, 2.8, 0.14, 862),
    hills: [
      { x: C, z: C, r: 11, rz: 8, h: 3, flat: 0.3, mid: true },
      { x: C - 25, z: C - 31, x2: C - 11, z2: C - 22, r: 4, h: 2, flat: 0.35 },
      { x: C + 14, z: C - 38, x2: C + 28, z2: C - 28, r: 3.5, h: 1, flat: 0.3 },
    ],
    pools: [
      { x: C + 18, z: C - 4, r: 2.6, rz: 2, depth: 1, fluid: Block.Water, bed: Block.Gravel },
      { x: C + 20, z: C - 4, x2: C + 43, z2: C - 4, r: 0.8, depth: 1, fluid: Block.Water, bed: Block.Gravel, toEdge: true },
    ],
  });
}

/** In a snowfield: off the stone band across the middle (the same after a half turn). */
const snowAt = (x: number, z: number) => Math.abs(z + 0.5 - C) + (vnoise(x, z, 5, 863) - 0.5) * 8 > 11;
/** The frozen lake in each snowfield. */
const lake = (x: number, z: number) => Math.hypot((x + 0.5 - (C + 20)) / 7, (z + 0.5 - (C - 17)) / 4.6) + (vnoise(x, z, 2.5, 864) - 0.5) * 0.3 < 1;

/** An ice spike on the ground at y: a 2 x 2 foot, then one column of packed and blue ice up to h. */
function iceSpike(g: Grid, x: number, z: number, y: number, h: number, seed: number): void {
  const foot = Math.max(2, Math.round(h * 0.4));
  for (let k = 1; k <= h; k++) {
    for (const [dx, dz] of k <= foot ? [[0, 0], [1, 0], [0, 1], [1, 1]] : [[0, 0]]) {
      twin(g, x + dx!, y + k, z + dz!, h3(x + dx!, y + k, z + dz!, seed) < 0.3 ? Block.BlueIce : Block.PackedIce);
    }
  }
}

export function glacierFlats(): MapDef {
  const w = new World(S, HEIGHT, S);
  const g = arena(w);
  const t = glacierTerrain();
  const track = (x: number, z: number) => onLine(x, z, [[C, SPAWN_Z + 3], [C, C - 10]], 1.3, 0.6, 865);
  lay(g, t, G, () => SEA - 4, (x, y, z, under, top) => {
    const snow = snowAt(x, z) && t.level(x, z) < 3;
    if (y <= SEA + 1) return hash2(x + y, z, 866) < 0.4 ? Block.PackedIce : Block.Stone;
    if (under === 0) {
      if (ring(x, z, C, SPAWN_Z, 2.6, 3.5)) return Block.Polished;
      if (track(x, z)) return Block.Gravel;
      if (t.shore(x, z)) return Block.Gravel;
      if (snow) {
        if (lake(x, z) && t.level(x, z) === 0) return hash2(x, z, 867) < 0.25 ? Block.BlueIce : Block.PackedIce;
        return Block.Snow;
      }
      const vein = Math.abs(vnoise(x, z, 5, 868) - 0.5) < 0.03;
      if (vein && t.level(x, z) > 0) return Block.BlueIce;
      const v = vnoise(x, z, 3, 869);                        // frost-shattered stone, dusted with snow
      return v > 0.72 ? Block.Snow : v > 0.6 ? Block.Gravel : v > 0.45 ? Block.Cobblestone : Block.Stone;
    }
    if (snow) return under < 2 ? Block.Snow : vnoise(x, z + y, 4, 870) > 0.7 ? Block.BlueIce : Block.PackedIce;
    return top - y < 3 && vnoise(x + y, z, 3, 871) > 0.7 ? Block.Cobblestone : Block.Stone;
  });
  falls(g, t, G, SEA);

  // A few ice spikes, only out at the rim of the snowfields.
  for (const [i, a] of [198, 238, 302, 342].entries()) {
    const r = (a * Math.PI) / 180;
    let x = Math.round(C + Math.cos(r) * 40 * 0.9), z = Math.round(C + Math.sin(r) * 52 * 0.9);
    const ok = (x: number, z: number) => [[0, 0], [1, 0], [0, 1], [1, 1]].every(([dx, dz]) =>
      t.inside(x + dx!, z + dz!) && !t.rim(x + dx!, z + dz!) && t.level(x + dx!, z + dz!) === t.level(x, z));
    while (!ok(x, z)) [x, z] = [x + Math.sign(C - x), z + Math.sign(C - z)];
    iceSpike(g, x, z, G + t.level(x, z), 5 + (i % 3) * 2, 872 + i);
  }

  return {
    id: 'glacier_flats',
    name: 'Glacier Flats',
    theme: 'Ice',
    world: w,
    spawns: [
      { x: C, y: G + 1, z: SPAWN_Z, yaw: 0 },
      { x: C, y: G + 1, z: S - SPAWN_Z, yaw: 180 },
    ],
    view: { x: C + 58, y: G + 28, z: C - 58, yaw: 45, pitch: 22 },
    skyTop: 0x3d6aa8,
    skyHorizon: 0xcfe2f2,
    fog: 0xb4cde3,
    voidY: SEA + 1,
    below: 'void',
    notes: {
      size: '128 x 128 blocks (the island 80 x 104)',
      hazards: 'The icy sea all round (out); a slippery frozen lake in each snowfield',
      features: 'Open ground: a band of snowy stone across the middle with a stone dome (+3) and veins of blue ice, a meltwater stream on each side pouring into the sea, a snowfield on each spawn\'s side with two long snow drifts (+2, +1) and a frozen lake, a gravel track from each spawn to the dome, a few ice spikes at the rim only',
    },
    backdrop: glacierScenery,
    plane: { y: SEA + 0.86, tile: 'water', fill: 0x2f5f9e },
  };
}

function glacierScenery(): Backdrop {
  const { g, done } = scenery(S, 124, 100);
  seaPeaks(g, glacierTerrain(), SEA, 100, 9, 74, 116, 880, 'ice');
  return done();
}
