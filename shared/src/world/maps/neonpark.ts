/**
 * Neon Park (neon night city), medium open arena, 2026-12-09 (owner: "i need big open maps, small open maps etc";
 * open rolling ground, gentle hills, no buildings).
 *
 * A city park on a platform 52 x 68 floating in the night, in a 96 x 96 world; spawns 46 apart, in sight of each
 * other. Open lawns on three levels:
 * - in the middle, a round plaza (+1) of white tiles with a pink neon ring, cyan lines across it and amber edges;
 * - on one side of each half, a grassy mound (+2);
 * - on the other side, a long reflecting pool with a stone rim.
 * A paved walk with cyan edge lines and ground lights runs from each spawn's neon ring to the plaza; a promenade runs
 * round the edge. Lights are set into the lawns in a grid. The platform's sides are lit windows; towers stand far round.
 */
import { Block, World, type Backdrop, type MapDef } from '../world.ts';
import { hash2 } from '../../util/rng.ts';
import { arena, scatter, scenery } from '../mapkit.ts';
import { lay, onLine, oval, ring, skyline, terrain, type Terrain } from './openkit.ts';

const S = 96;
const HEIGHT = 52;
/** Level 0 of the park: players stand at G + 1. */
const G = 30;
const C = S / 2;
const SPAWN_Z = C - 23;

function parkTerrain(): Terrain {
  return terrain({
    S,
    seed: 791,
    spawn: [C, SPAWN_Z],
    shape: oval(S, 26, 34, 5, 0, 792),
    hills: [
      { x: C, z: C, r: 10, rz: 9, h: 1, flat: 0.8, mid: true },
      { x: C - 14, z: C - 11, r: 7, rz: 6, h: 2, flat: 0.35 },
    ],
    pools: [{ x: C + 18, z: C - 15, x2: C + 18, z2: C - 3, r: 1.7, depth: 1, bed: Block.WhiteTile }],
  });
}

export function neonPark(): MapDef {
  const w = new World(S, HEIGHT, S);
  const g = arena(w);
  const t = parkTerrain();
  const walk = (x: number, z: number, wd: number) => onLine(x, z, [[C, SPAWN_Z + 3.5], [C, C - 9]], wd);
  const plaza = (x: number, z: number) => t.level(x, z) === 1 && Math.hypot(x + 0.5 - C, z + 0.5 - C) < 11;
  const bottom = (x: number, z: number) => G - 9 - (t.edge(x, z) < 0.7 ? 5 : 0);
  lay(g, t, G, bottom, (x, y, z, under) => {
    if (under === 0) {
      if (plaza(x, z)) {
        const d = Math.hypot(x + 0.5 - C, z + 0.5 - C);
        if (t.lip(x, z)) return Block.NeonAmber;
        if (d < 1.5) return Block.Lamp;
        if (d >= 6 && d < 6.9) return Block.NeonPink;
        if (Math.abs(x + 0.5 - C) < 0.6 || Math.abs(z + 0.5 - C) < 0.6) return Block.NeonCyan;
        return (x + z) % 2 === 0 ? Block.WhiteTile : Block.Polished;
      }
      if (ring(x, z, C, SPAWN_Z, 2.6, 3.4)) return Block.NeonCyan;
      if (ring(x, z, C, SPAWN_Z, 0, 2.6)) return Block.Polished;
      if (walk(x, z, 1.6)) return Block.Sidewalk;
      if (walk(x, z, 2.6)) return z % 4 === 0 ? Block.Lamp : Block.NeonCyan;
      if (t.shore(x, z)) return hash2(x, z, 793) < 0.12 ? Block.Lamp : Block.Polished;
      const e = t.edge(x, z);
      if (t.rim(x, z)) return Block.NeonCyan;
      if (e > 0.9) return Block.Sidewalk;
      if (x % 6 === 0 && z % 6 === 3) return Block.Lamp;
      return Block.Grass;
    }
    // The platform's sides: lit windows and a pink band; plain concrete inside.
    if (t.rim(x, z) && under >= 2) {
      if (y === G - 3) return Block.NeonPink;
      if (y % 3 !== 0 && (x + z) % 2 === 0) return hash2(x * 7 + y, z, 794) < 0.35 ? Block.LitWindow : Block.Glass;
    }
    return Block.Concrete;
  });

  // Short grass and a few flowers on the lawns.
  scatter(g, 795, (v, x, _y, z) => {
    if (v < 0.08) return Block.TallGrass;
    if (v < 0.1) return hash2(z, x, 796) < 0.5 ? Block.FlowerRed : Block.FlowerYellow;
    return 0;
  });

  return {
    id: 'neon_park',
    name: 'Neon Park',
    theme: 'Neon night city',
    world: w,
    spawns: [
      { x: C, y: G + 1, z: SPAWN_Z, yaw: 0 },
      { x: C, y: G + 1, z: S - SPAWN_Z, yaw: 180 },
    ],
    view: { x: C + 42, y: G + 20, z: C - 42, yaw: 45, pitch: 22 },
    skyTop: 0x05081a,
    skyHorizon: 0x2a1f4a,
    fog: 0x1c1838,
    voidY: G - 20,
    below: 'void',
    night: true,
    notes: {
      size: '96 x 96 blocks (the park 52 x 68)',
      hazards: 'The void on every side (the edge is a cyan neon line); a reflecting pool on each side (water slows you and stops critical hits)',
      features: 'Open lawns at night: a round plaza (+1) in the middle with a pink neon ring and amber edges, a mound (+2) on one side of each half and a long reflecting pool on the other, a lit walk from each spawn to the plaza, a promenade round the edge, ground lights in the lawns',
    },
    backdrop: parkScenery,
  };
}

function parkScenery(): Backdrop {
  const { g, done } = scenery(S, 104, 84);
  skyline(g, parkTerrain(), G, 84, 14, 60, 96, 800);
  return done();
}
