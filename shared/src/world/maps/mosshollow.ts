/**
 * Moss Hollow (temple and jungle), medium open arena, 2026-12-09 (owner: "i need big open maps, small open maps etc";
 * open rolling ground, gentle hills, no buildings).
 *
 * A mossy plateau 54 x 70 high over the jungle, in a 96 x 96 world; spawns 46 apart, in sight of each other. Open
 * ground on three levels:
 * - in the middle, a wide hollow (-2) with an old sun mosaic laid flush in its floor (gold in the middle, carved rings
 *   and rays) and a paved ring round its rim;
 * - along each long side, a ridge (+2);
 * - a jungle pool on each side of the hollow, and a low knoll (+1) behind each spawn.
 * An old paved way runs from each spawn, marked by a ring of carved stones, down into the hollow. The plateau's cliffs
 * drop into the jungle; giant trees and a ruined step pyramid stand far off.
 */
import { Block, World, type Backdrop, type MapDef } from '../world.ts';
import { hash2 } from '../../util/rng.ts';
import { arena, scatter, scenery, vnoise } from '../mapkit.ts';
import { edgeVines, farPyramid, jungleRing, lay, onLine, oval, ring, terrain, type Terrain } from './openkit.ts';

const S = 96;
const HEIGHT = 52;
/** Level 0 of the plateau: players stand at G + 1. */
const G = 30;
const C = S / 2;
/** Below this a player is out (fallen into the jungle). */
const VOID = G - 6;
const SPAWN_Z = C - 23;

function hollowTerrain(): Terrain {
  return terrain({
    S,
    seed: 761,
    spawn: [C, SPAWN_Z],
    shape: oval(S, 27, 35, 3, 0.1, 762),
    hills: [
      { x: C, z: C, r: 15, rz: 12, h: -2, flat: 0.5, mid: true },
      { x: C + 20, z: C - 17, x2: C + 20, z2: C + 3, r: 5, h: 2, flat: 0.45 },
      { x: C - 15, z: C - 26, r: 5.5, rz: 4.5, h: 1, flat: 0.4 },
    ],
    pools: [{ x: C - 12.5, z: C - 8, r: 4.4, rz: 3.3, depth: 1, bed: Block.MossyCobblestone }],
  });
}

/** How far into the hollow: 1 at its rim. */
const bowl = (x: number, z: number) => Math.hypot((x + 0.5 - C) / 15, (z + 0.5 - C) / 12);

/** The sun mosaic in the hollow's floor, or 0. The same after a half turn. */
function mosaic(x: number, z: number): number {
  const dx = x + 0.5 - C, dz = z + 0.5 - C, d = Math.hypot(dx, dz);
  if (d < 1.5) return Block.Gold;
  if (d < 2.4) return Block.ChiseledBricks;
  if (d < 4.4) return Math.abs(Math.sin(4 * Math.atan2(dz, dx))) < 0.38 ? Block.ChiseledBricks : hash2(x, z, 763) < 0.35 ? Block.MossyBricks : Block.StoneBricks;
  if (d < 5.2) return Block.ChiseledBricks;
  return 0;
}

export function mossHollow(): MapDef {
  const w = new World(S, HEIGHT, S);
  const g = arena(w);
  const t = hollowTerrain();
  const way = (x: number, z: number) => onLine(x, z, [[C, SPAWN_Z + 3], [C, C - 9]], 1.7, 0.4, 764);
  const old = (x: number, z: number) => {
    const v = hash2(x, z, 765);
    return v < 0.3 ? Block.MossyBricks : v < 0.4 ? Block.CrackedBricks : Block.StoneBricks;
  };
  lay(g, t, G, (x, z) => 9 + Math.floor(vnoise(x, z, 3, 766) * 5), (x, y, z, under) => {
    if (under === 0) {
      const m = mosaic(x, z);
      if (m && t.level(x, z) === -2) return m;
      if (t.shore(x, z)) return hash2(x, z, 767) < 0.5 ? Block.MossyBricks : Block.MossyCobblestone;
      if (ring(x, z, C, SPAWN_Z, 2.6, 3.5)) return (x + z) % 2 === 0 ? Block.ChiseledBricks : Block.MossyBricks;
      if (way(x, z)) return old(x, z);
      const b = bowl(x, z);
      if (b >= 1.02 && b < 1.14 && t.level(x, z) === 0) return old(x, z);
      const v = vnoise(x, z, 5, 768) * 0.7 + vnoise(x, z, 2, 774) * 0.3;
      if (v > 0.74) return Block.MossyCobblestone;
      if (v > 0.58 || t.level(x, z) < 0) return Block.Moss;
      return Block.Grass;
    }
    if (under < 3) return Block.Dirt;
    return vnoise(x + y, z - y, 4, 769) > 0.62 ? Block.MossyCobblestone : Block.Stone;
  });
  edgeVines(g, t, G, 770, 0.65, 9);

  // Ferns and grass on the moss and grass, mushrooms in the shade of the moss, a few flowers.
  scatter(g, 771, (v, x, _y, z) => {
    if (ring(x, z, C, SPAWN_Z, 0, 2.6)) return 0;
    const moss = w.get(x, _y, z) === Block.Moss;
    if (v < (moss ? 0.12 : 0.07)) return Block.Fern;
    if (v < (moss ? 0.17 : 0.17)) return Block.TallGrass;
    if (moss && v < 0.2) return hash2(z, x, 772) < 0.5 ? Block.MushroomRed : Block.MushroomBrown;
    if (!moss && v < 0.19) return hash2(z, x, 773) < 0.5 ? Block.FlowerRed : Block.FlowerYellow;
    return 0;
  }, [Block.Grass, Block.Moss]);

  return {
    id: 'moss_hollow',
    name: 'Moss Hollow',
    theme: 'Temple and jungle',
    world: w,
    spawns: [
      { x: C, y: G + 1, z: SPAWN_Z, yaw: 0 },
      { x: C, y: G + 1, z: S - SPAWN_Z, yaw: 180 },
    ],
    view: { x: C + 42, y: G + 20, z: C - 42, yaw: 45, pitch: 22 },
    skyTop: 0x6aa6d8,
    skyHorizon: 0xd8ecd0,
    fog: 0xb8d4b0,
    voidY: VOID,
    below: 'void',
    notes: {
      size: '96 x 96 blocks (the plateau 54 x 70)',
      hazards: 'The cliffs all round, down into the jungle (out); a pool on each side of the hollow (water slows you and stops critical hits)',
      features: 'Open mossy ground: a wide hollow (-2) in the middle with an old sun mosaic in its floor and a paved ring round its rim, a ridge (+2) along each long side, a knoll (+1) behind each spawn, an old paved way from each spawn into the hollow',
    },
    backdrop: hollowScenery,
    plane: { y: 7, tile: 'jungle_leaves', fill: 0x2c5418 },
  };
}

function hollowScenery(): Backdrop {
  const { g, done } = scenery(S, 96, 76);
  const t = hollowTerrain();
  jungleRing(g, t, 6, 11, 44, 84, 780);
  farPyramid(g, C - 78, C + 14, 6, 5, 14, 781);
  return done();
}
