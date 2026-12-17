/**
 * Frostforge (ice), medium size, rebuilt 2026-12-09 (owner: "way too boring and plain and small"). 2026-12-14: all
 * cold, an old forge long frozen over; the lava, magma, basalt and blackstone are gone (owner: "cold and hot dont go
 * together").
 *
 * A stone island 56 x 76 in an icy sea, in a 100 x 100 world (the old one was 39 x 47 in 72 x 72). A rift runs right
 * across the middle, open down to the sea (out), so the halves meet only on bridges:
 * - in the middle, a wide arched bridge of stone bricks with posts along both sides, between two bridgeheads;
 * - near each long side, a narrow bridge, half stone and half packed ice (slippery), from one player's crag side to
 *   the other player's glacier;
 * - on each player's left, the glacier: a snow shelf (+5) with a cliff towards the middle and a walkable slope towards
 *   the spawn, an ice cave right through it with a chamber, ice spikes, snowy spruces and a frozen pond;
 * - on each player's right, a snowy stone crag (+7) with a tunnel through it (a chamber with ice on its floor), a
 *   frozen waterfall off its cliff into an ice pond, and the ruins of the old forge (the back still roofed, a cold
 *   hearth, a tall chimney);
 * - a paved spawn with a gate behind it and a low parapet along the back edge; a road to the bridge.
 * Far away, glaciers and stone stacks stand in the sea.
 */
import { Block, World, type Backdrop, type MapDef } from '../world.ts';
import {
  arch, arena, box, groundAt, h3, hill, matAt, mountain, outcrop, pick, pillar, pond, scenery, spruce, topOf, tunnel,
  twin, vnoise, type Grid, type Mats,
} from '../mapkit.ts';

const S = 100;
const HEIGHT = 64;
/** The island's ground: players stand at G + 1. */
const G = 30;
const C = S / 2;
/** The icy sea's surface is the top of this block (drawn as a plane; falling to it is out). */
const SEA = G - 12;

const BRICKS: Mats = { body: Block.StoneBricks, alt: Block.CrackedBricks, altRate: 0.18, trim: Block.Polished };

/** Is this cell (z < C) on the glacier side? Each player's left: +x on the spawn A half. */
const iceAt = (x: number, z: number) => x + 0.5 - C + (vnoise(x, z, 5, 45) - 0.5) * 8 > 0;

/** An ice spike standing on the block at y: a 2 x 2 foot, then one column of packed and blue ice up to h. */
function iceSpike(g: Grid, x: number, z: number, y: number, h: number, seed: number): void {
  const foot = Math.max(2, Math.round(h * 0.35));
  for (let k = 1; k <= h; k++) {
    const cells = k <= foot ? [[0, 0], [1, 0], [0, 1], [1, 1]] : [[0, 0]];
    for (const [dx, dz] of cells) {
      const cx = x + dx!, cz = z + dz!;
      if (k === 1) for (let yy = groundAt(g, cx, cz, y) + 1; yy <= y; yy++) twin(g, cx, yy, cz, Block.PackedIce);
      twin(g, cx, y + k, cz, h3(cx, y + k, cz, seed) < 0.3 ? Block.BlueIce : Block.PackedIce);
    }
  }
}

export function frostforge(): MapDef {
  const w = new World(S, HEIGHT, S);
  const g = arena(w);

  // ---- the island with a rift across the middle (the sea round it is only drawn)
  // The rift: 4 to 12 wide, ragged, opening wider towards the long edges; each side of it has its own edge (the other
  // side is this side's twin). By the main bridge it stays narrow enough for the bridge to land on rock.
  const rift = (x: number, z: number) => {
    const out = Math.max(0, Math.abs(x + 0.5 - C) - 16) * 0.22;
    let hw = 2.2 + vnoise(x, 0, 4, 42) * 3 + out + (vnoise(x, z, 1.6, 43) - 0.5) * 1.4;
    if (Math.abs(x + 0.5 - C) < 6) hw = Math.min(hw, 5);
    return C - (z + 0.5) < hw;
  };
  for (let z = 0; z < C; z++) {
    for (let x = 0; x < S; x++) {
      const dx = Math.abs(x + 0.5 - C) / 28, dz = Math.abs(z + 0.5 - C) / 38;
      const d = Math.pow(dx ** 4 + dz ** 4, 0.25) + (vnoise(x, z, 3, 41) - 0.5) * 0.08;
      if (d > 1 || rift(x, z)) continue;
      const ice = iceAt(x, z);
      for (let y = SEA - 3; y <= G; y++) {
        let b: number;
        if (y === G) b = ice ? (vnoise(x, z, 4, 46) > 0.64 ? Block.PackedIce : Block.Snow) : pick(vnoise(x, z, 3, 47), [[40, Block.Stone], [35, Block.Snow], [25, Block.Cobblestone]]);
        else if (y >= G - 2) b = ice ? (y === G - 1 ? Block.Snow : Block.PackedIce) : Block.Stone;
        else if (y <= SEA + 1) b = h3(x, y, z, 49) < 0.55 ? Block.PackedIce : Block.Stone;
        else if (ice) b = vnoise(x + y, z, 3, 50) > 0.7 ? Block.Stone : Block.PackedIce;
        else b = vnoise(x, z + y * 3, 4, 51) > 0.74 ? Block.PackedIce : Block.Stone;
        twin(g, x, y, z, b);
      }
    }
  }

  // ---- the spawn: a paved pad, a gate behind it, a low parapet along the back edge
  for (let z = 11; z <= 23; z++) {
    for (let x = C - 6; x < C + 6; x++) {
      const d = Math.hypot(x + 0.5 - C, (z + 0.5 - 17) * 1.2);
      if (d > 4.6 || !w.solid(x, G, z)) continue;
      twin(g, x, G, z, d < 2.2 ? Block.Polished : Block.StoneBricks);
    }
  }
  for (let z = 0; z < 16; z++) {
    for (let x = 0; x < S; x++) {
      if (!w.solid(x, G, z) || w.get(x, G + 1, z) !== Block.Air || Math.abs(x + 0.5 - C) > 13) continue;
      const edge = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dz]) => !w.solid(x + dx!, G, z + dz!));
      if (edge) twin(g, x, G + 1, z, Block.StoneBricks);
    }
  }
  arch(g, C - 4, 13, C + 3, 13, G, 5, BRICKS, 92);
  // The road to the bridge.
  for (let z = 19; z <= 40; z++) for (let x = C - 2; x <= C + 1; x++) if (w.get(x, G, z) !== Block.Polished) twin(g, x, G, z, Block.StoneBricks);

  // ---- the bridgehead and the main bridge over the rift
  for (let z = 41; z < C; z++) {
    for (let x = C - 6; x < C + 6; x++) {
      if (!w.solid(x, G, z)) continue;
      const rim = x === C - 6 || x === C + 5 || z === 41;
      twin(g, x, G, z, rim ? Block.Polished : Block.StoneBricks);
    }
  }
  pillar(g, C - 6, 42, G, 5, 2, BRICKS, 93);
  pillar(g, C + 4, 42, G, 5, 2, BRICKS, 94);
  for (let z = 44; z <= S - 45; z++) {
    const e = Math.abs(z + 0.5 - C);
    const under = 1 + Math.floor(Math.max(0, e - 0.5) ** 2 / 2.2);
    for (let x = C - 4; x <= C + 3; x++) {
      twin(g, x, G, z, Block.StoneBricks);
      for (let k = 1; k <= under; k++) if (!w.solid(x, G - k, z)) twin(g, x, G - k, z, x === C - 4 || x === C + 3 ? Block.Polished : Block.StoneBricks);
    }
    // Posts along both sides (every other block, so a hard hit can still knock you through).
    if (z % 2 === 0) twin(g, C - 4, G + 1, z, Block.StoneBricks);
  }

  // ---- the side bridges near the long edges: stone on the crag half, packed ice on the glacier half
  for (let z = 41; z <= S - 42; z++) {
    for (const x of [27, 28]) {
      const b = z < C ? Block.Stone : Block.PackedIce;
      twin(g, x, G, z, b);
      if (!w.solid(x, G - 1, z)) twin(g, x, G - 1, z, z < C ? Block.Cobblestone : Block.BlueIce);
    }
  }
  // Ends of the side bridges: a post at each corner.
  for (const z of [41, S - 42]) for (const x of [26, 29]) for (let y = G + 1; y <= G + 2; y++) twin(g, x, y, z, z < C ? Block.Stone : Block.PackedIce);

  // ---- the glacier on each player's left: a snow shelf, an ice cave through it, spikes, spruces, a frozen pond
  const GX = 67, GZ = 31, GH = 5;
  hill(g, GX, GZ, 4.5, GH, G, 180, 151, Block.Snow, Block.PackedIce, Block.Snow);
  tunnel(g, [[58, G, 33], [62, G, 32], [66, G, 31], [70, G, 31], [76, G, 31]], 1.5, 3.4, Block.PackedIce, 152);
  tunnel(g, [[65, G, 31], [69, G, 31]], 3, 4, Block.PackedIce, 153);
  for (const [x, z, h] of [[64, 27, 7], [70, 34, 9], [72, 22, 6], [60, 41, 5]] as const) iceSpike(g, x, z, topOf(g, x, z, G + 8), h, 154 + x);
  for (const [x, z, h] of [[70, 18, 7], [61, 21, 6], [75, 40, 6], [69, 43, 5]] as const) spruce(g, x, topOf(g, x, z, G + 8) + 1, z, h, true, 160 + x);
  // The frozen pond: clear ice in a rim of snow.
  for (let x = 52; x <= 62; x++) {
    for (let z = 31; z <= 41; z++) {
      const d = Math.hypot(x + 0.5 - 57, z + 0.5 - 36) + (vnoise(x, z, 2, 166) - 0.5) * 0.9;
      if (d > 4.2 || topOf(g, x, z, G + 3) !== G) continue;
      twin(g, x, G, z, d < 3.2 ? Block.Ice : Block.Snow);
    }
  }

  // ---- the crag on each player's right: snowy stone, a tunnel through it, a frozen waterfall into an ice pond
  const VX = 33, VZ = 31, VH = 7;
  hill(g, VX, VZ, 3, VH, G, 180, 171, Block.Snow, Block.Stone, Block.Stone);
  tunnel(g, [[43, G, 33], [38, G, 32], [34, G, 31], [29, G, 32], [24, G, 33]], 1.5, 3.4, Block.Stone, 172);
  tunnel(g, [[31, G, 31], [35, G, 31]], 3, 4, Block.Stone, 173);
  // Ice on the chamber floor (slippery).
  for (const [x, z] of [[32, 33], [33, 33], [32, 34]] as const) {
    if (w.get(x, G + 1, z) !== Block.Air) continue;
    twin(g, x, G, z, Block.Ice);
  }
  // A spring at the crag's north lip, frozen solid down the cliff into an ice pond.
  {
    let lip = VZ;
    while (lip < VZ + 12) {
      let top = G + VH + 2;
      while (top > G && w.get(VX - 1, top, lip + 1) === Block.Air) top--;
      if (top < G + VH - 1) break;
      lip++;
    }
    const fall = lip + 1;
    pond(g, VX - 0.5, fall + 2.6, 2.2, G, 1, Block.Snow, 174, Block.Ice, Block.Stone);
    for (const x of [VX - 1, VX]) {
      for (const z of [lip, lip - 1]) twin(g, x, G + VH, z, Block.Ice);
      for (let y = G + VH; y >= G; y--) twin(g, x, y, fall, x === VX ? Block.BlueIce : Block.PackedIce);
    }
  }
  outcrop(g, 41, 26, G + 1, [[1, 2, 0], [2, 3, 1], [0, 2, 1]], Block.Stone, Block.Cobblestone);
  outcrop(g, 22 + 6, 40, G + 1, [[0, 1, 1], [1, 2, 1], [1, 1, 0]], Block.Stone);

  // ---- the old forge by each spawn, on the right: back half roofed, front broken down, a cold hearth and a chimney
  const sx0 = 35, sz0 = 14, sx1 = 43, sz1 = 20;
  for (let x = sx0; x <= sx1; x++) {
    for (let z = sz0; z <= sz1; z++) {
      const edge = x === sx0 || x === sx1 || z === sz0 || z === sz1;
      for (let y = groundAt(g, x, z, G) + 1; y <= G; y++) twin(g, x, y, z, Block.Cobblestone);
      twin(g, x, G, z, edge ? Block.StoneBricks : vnoise(x, z, 2, 181) > 0.62 ? Block.Snow : Block.Polished);
      if (!edge) continue;
      const corner = (x === sx0 || x === sx1) && (z === sz0 || z === sz1);
      // 6 high at the back, stepping down to 4 at the front; the front west corner broken lower.
      let h = z <= sz0 + 3 ? 6 : z === sz0 + 4 ? 5 : 4;
      if (z === sz1 && x <= sx0 + 2) h = 2 + (x - sx0);
      if (x === sx0 && z >= sz1 - 1) h = Math.min(h, 3);
      for (let y = G + 1; y <= G + h; y++) twin(g, x, y, z, corner ? Block.Polished : matAt(BRICKS, x, y, z, 182));
    }
  }
  // The roof over the back three rows.
  for (let x = sx0 + 1; x < sx1; x++) for (let z = sz0 + 1; z <= sz0 + 3; z++) twin(g, x, G + 6, z, Block.StoneBricks);
  // The doorway in the front wall (to the road) and a window in each side wall.
  for (const x of [39, 40]) for (let y = G + 1; y <= G + 3; y++) twin(g, x, y, sz1, Block.Air);
  for (let y = G + 2; y <= G + 3; y++) {
    twin(g, sx0, y, sz0 + 4, Block.Air);
    twin(g, sx1, y, sz0 + 4, Block.Air);
  }
  // The hearth against the back wall, long gone cold and iced over, and the chimney rising from it through the roof.
  box(g, 39, G + 1, sz0 + 1, 42, G + 2, sz0 + 1, Block.StoneBricks);
  twin(g, 40, G + 1, sz0 + 1, Block.PackedIce);
  twin(g, 41, G + 1, sz0 + 1, Block.PackedIce);
  for (let y = G + 3; y <= G + 13; y++) {
    for (const x of [40, 41]) for (const z of [sz0, sz0 + 1]) twin(g, x, y, z, y === G + 13 ? Block.ChiseledBricks : Block.StoneBricks);
  }

  // ---- frozen falls of ice hanging into the rift from both sides
  for (const [x, b] of [[36, Block.PackedIce], [37, Block.BlueIce], [63, Block.PackedIce], [64, Block.BlueIce]] as const) {
    let z = 40;
    while (z < C && w.solid(x, G, z + 1)) z++;
    for (let y = G - 1; y >= G - 7 + (x % 2) * 2; y--) twin(g, x, y, z + 1, b);
  }

  return {
    id: 'frostforge',
    name: 'Frostforge',
    theme: 'Ice',
    world: w,
    spawns: [
      { x: C, y: G + 1, z: 17, yaw: 0 },
      { x: C, y: G + 1, z: S - 17, yaw: 180 },
    ],
    view: { x: C + 46, y: G + 24, z: C - 46, yaw: 45, pitch: 22 },
    skyTop: 0x22355a,
    skyHorizon: 0xa9c3df,
    fog: 0x93abc6,
    voidY: SEA + 1,
    below: 'void',
    notes: {
      size: '100 x 100 blocks (island 56 x 76, cut in two by a rift)',
      hazards: 'The icy sea round the island and down the rift across the middle (out); slippery ice on the glacier, in the ice cave, on the frozen ponds, on the floor of each crag tunnel and on half of each side bridge',
      features: 'A wide arched bridge over the rift between two bridgeheads, a narrow half-ice bridge near each long side, a glacier shelf (+5) with an ice cave and chamber, ice spikes and snowy spruces, a snowy stone crag (+7) with a tunnel and a frozen waterfall into an ice pond, the ruins of an old frozen forge by each spawn (roofed back, cold hearth, chimney), a gate and parapet behind each spawn',
    },
    backdrop: frostforgeScenery,
    plane: { y: SEA + 0.86, tile: 'water', fill: 0x2a5590 },
  };
}

function frostforgeScenery(): Backdrop {
  const H = 90;
  const { g, done } = scenery(S, 80, H);
  const glacier = (x: number, y: number, z: number, under: number, top: number) => {
    if (y <= SEA + 2) return h3(x, y, z, 210) < 0.5 ? Block.PackedIce : Block.Stone;
    if (under === 0) return top > SEA + 26 ? Block.Snow : Block.PackedIce;
    if (under < 3) return Block.PackedIce;
    return y < SEA + 10 ? Block.Stone : vnoise(x + y, z, 5, 211) > 0.75 ? Block.BlueIce : Block.PackedIce;
  };
  const rocky = (x: number, y: number, z: number, under: number, top: number) => {
    if (under === 0) return top > SEA + 22 || vnoise(x, z, 3, 212) > 0.55 ? Block.Snow : Block.Stone;
    return vnoise(x, z + y, 4, 213) > 0.7 ? Block.Cobblestone : Block.Stone;
  };
  mountain(g, -44, 36, 30, SEA + 54, SEA - 3, 200, H, glacier);
  mountain(g, 30, -46, 24, SEA + 46, SEA - 3, 201, H, glacier);
  mountain(g, -34, -34, 20, SEA + 40, SEA - 3, 202, H, rocky);
  mountain(g, 132, 18, 18, SEA + 36, SEA - 3, 203, H, rocky);
  // Stone stacks rising out of the sea, capped with snow.
  for (const [i, [x, z, wide, h]] of ([[-2, 58, 3, 11], [1, 68, 2, 6], [40, -12, 3, 9], [46, -9, 2, 5]] as const).entries()) {
    for (let dx = 0; dx < wide; dx++) {
      for (let dz = 0; dz < wide; dz++) {
        const top = SEA + h - (h3(x + dx, 0, z + dz, 220 + i) < 0.4 ? 1 : 0);
        for (let y = SEA - 2; y <= top; y++) twin(g, x + dx, y, z + dz, y === top ? Block.Snow : h3(x + dx, y, z + dz, 230) < 0.25 ? Block.PackedIce : Block.Stone);
      }
    }
  }
  return done();
}
