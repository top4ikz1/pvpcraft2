/**
 * Crystal Cavern (underground), medium arena, 2026-12-22 (owner on the Ideas board: "add more maps for singleplayer").
 *
 * One big cave, 54 x 68 in a 96 x 96 world, closed all round: no edge to fall off. Spawns 40 apart. The floor is open and
 * nearly flat, with a low rise (+2) in the middle and a dark pool on one side of each half. Clusters of pale blue
 * crystals grow along the walls; they, the glowing stones in the floor and the veins in the roof
 * are the only light.
 */
import { Block, World, type MapDef } from '../world.ts';
import { hash2 } from '../../util/rng.ts';
import { arena, decorate, h3, topOf, twin, vnoise, type Grid } from '../mapkit.ts';
import { lay, oval, symNoise, terrain, type Terrain } from './openkit.ts';

const S = 96, HEIGHT = 44, G = 12, C = S / 2, SPAWN_Z = C - 20;
/** The roof's height over the floor in the middle. */
const ROOF = 21;

function cavernTerrain(): Terrain {
  return terrain({
    S,
    seed: 971,
    spawn: [C, SPAWN_Z],
    shape: oval(S, 27, 34, 2.5, 0.22, 972),
    hills: [
      { x: C, z: C, r: 11, rz: 9, h: 2, flat: 0.45, mid: true },
      { x: C + 17, z: C - 15, r: 8, h: 1, flat: 0.5 },
    ],
    pools: [{ x: C - 15, z: C - 12, r: 5.5, rz: 7, depth: 1, bed: Block.PackedIce }],
    roughness: 0.4,
  });
}

/** A crystal: a leaning spike `h` tall on a foot of ice, glowing in the middle. */
function crystal(g: Grid, x: number, z: number, h: number, wide: boolean, seed: number): void {
  const y0 = topOf(g, x, z, G + 6);
  const a = hash2(x, z, seed) * Math.PI * 2, lean = 0.22 + hash2(z, x, seed) * 0.2;
  for (let i = 0; i < h; i++) {
    const cx = Math.round(x + Math.cos(a) * i * lean), cz = Math.round(z + Math.sin(a) * i * lean);
    twin(g, cx, y0 + 1 + i, cz, i === 0 ? Block.PackedIce : Block.Crystal);
    if (!wide || i > h * 0.55) continue;
    for (const [dx, dz] of [[1, 0], [0, 1], [1, 1]] as const) twin(g, cx + dx, y0 + 1 + i, cz + dz, h3(cx + dx, i, cz + dz, seed) < 0.55 ? Block.Crystal : Block.BlueIce);
  }
}

export function crystalCavern(): MapDef {
  const w = new World(S, HEIGHT, S);
  const g = arena(w);
  const t = cavernTerrain();
  // The roof: a dome, uneven, lower towards the walls; the first block above the open space.
  const roof = (x: number, z: number): number => {
    if (!t.inside(x, z)) return -1;
    const e = Math.min(1, Math.max(0, t.edge(x, z)));
    return G + 3 + Math.round((ROOF - 3) * Math.sqrt(1 - e * e) * (0.82 + 0.36 * symNoise(S, x, z, 8, 973)));
  };
  const rock = (x: number, y: number, z: number): number => {
    const v = vnoise(x + y, z - y, 5, 974);
    return v > 0.68 ? Block.Basalt : v < 0.24 ? Block.Blackstone : Block.Stone;
  };
  lay(g, t, G, () => G - 6, (x, y, z, under) => {
    if (under > 0) return rock(x, y, z);
    if (t.shore(x, z)) return Block.Gravel;
    // Glowing stones set flush in the floor, one in each 7 x 7 patch: enough light everywhere to fight by.
    const px = Math.floor(x / 7), pz = Math.floor(z / 7);
    if (x === px * 7 + Math.floor(hash2(px, pz, 991) * 7) && z === pz * 7 + Math.floor(hash2(pz, px, 992) * 7)) return hash2(px, pz, 993) < 0.45 ? Block.Glowstone : Block.Crystal;
    const v = vnoise(x, z, 5, 975);
    return v > 0.66 ? Block.Gravel : v < 0.3 ? Block.Moss : v < 0.42 ? Block.MossyCobblestone : Block.Stone;
  });
  // The shell: every closed cell within two of the open space.
  const open = (x: number, y: number, z: number) => t.inside(x, z) && y > G + t.level(x, z) && y < roof(x, z);
  const near: [number, number, number][] = [];
  for (let dx = -2; dx <= 2; dx++) for (let dy = -2; dy <= 2; dy++) for (let dz = -2; dz <= 2; dz++) if (dx * dx + dy * dy + dz * dz <= 5) near.push([dx, dy, dz]);
  for (let z = 0; z < C; z++) for (let x = 0; x < S; x++) {
    if (t.edge(x, z) > 1.5) continue;
    for (let y = G - 4; y < HEIGHT; y++) {
      if (g.get(x, y, z) !== Block.Air || open(x, y, z)) continue;
      if (!near.some(([dx, dy, dz]) => open(x + dx, y + dy, z + dz))) continue;
      // Veins of glowstone in the roof.
      const vein = y > G + 9 && Math.abs(vnoise(x + y * 0.5, z, 7, 976) - 0.5) < 0.022;
      twin(g, x, y, z, vein ? Block.Glowstone : rock(x, y, z));
    }
  }
  // Stalactites.
  for (let z = 6; z < C; z++) for (let x = 6; x < S - 6; x++) {
    const r = roof(x, z);
    if (r < G + 12 || hash2(x, z, 977) > 0.022) continue;
    const len = 2 + Math.floor(hash2(z, x, 978) * 4);
    for (let k = 1; k <= len; k++) twin(g, x, r - k, z, k === len && hash2(x, z, 979) < 0.35 ? Block.Glowstone : Block.Basalt);
  }
  // Crystals along the walls.
  const both = (x: number, z: number, h: number, wide: boolean, seed: number) => crystal(g, x, z, h, wide, seed);
  both(C - 23, C - 4, 8, true, 981);
  both(C - 21, C - 1, 5, false, 982);
  both(C + 21, C - 8, 7, true, 983);
  both(C + 22, C - 11, 4, false, 984);
  both(C + 11, C - 27, 6, true, 985);
  both(C - 9, C - 28, 5, true, 986);
  both(C - 11, C - 27, 3, false, 987);
  both(C + 9, C - 9, 4, false, 988);
  // The heart of the cave: a crystal on the rise in the middle.
  const top = topOf(g, C - 1, C - 1, G + 6);
  for (let y = top + 1; y <= top + 4; y++) for (const x of [C - 1, C]) if (y <= top + 3 || x === C) twin(g, x, y, C - 1, Block.Crystal);
  // Mushrooms and ferns on the moss.
  for (let z = 6; z < C; z++) for (let x = 6; x < S - 6; x++) {
    if (!t.inside(x, z) || t.pool(x, z)) continue;
    const y = G + t.level(x, z), v = hash2(x, z, 990);
    if (g.get(x, y, z) === Block.Moss && v < 0.1) decorate(g, x, y + 1, z, v < 0.025 ? Block.MushroomRed : v < 0.05 ? Block.MushroomBrown : Block.Fern);
  }

  return {
    id: 'crystal_cavern',
    name: 'Crystal Cavern',
    theme: 'Underground',
    world: w,
    spawns: [
      { x: C, y: G + 1, z: SPAWN_Z, yaw: 0 },
      { x: C, y: G + 1, z: S - SPAWN_Z, yaw: 180 },
    ],
    view: { x: C + 13, y: G + 9, z: C - 25, yaw: 28, pitch: 14 },
    skyTop: 0x05060c,
    skyHorizon: 0x10131f,
    fog: 0x121626,
    voidY: G - 10,
    below: 'void',
    night: true,
    notes: {
      size: '96 x 96 blocks (the cave 54 x 68, up to 24 high)',
      hazards: 'None to fall off: the cave is closed all round. A pool on one side of each half slows you and stops critical hits',
      features: 'An open cave floor with a low rise (+2) and a crystal in the middle, a pool on one side of each half, glowing crystals along the walls, glowing stones flush in the floor, glowstone veins and stalactites in the roof',
    },
  };
}
