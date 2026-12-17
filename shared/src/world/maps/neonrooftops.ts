/**
 * Neon Rooftops (neon night city), small size, added 2026-12-09 (owner: "make some like small maps but u can still
 * pick them").
 *
 * Rooftops high over a city at night, in a 64 x 64 world, on three levels:
 * - each spawn on a brick building's roof, with a billboard behind it, air-conditioning units, planters and lamps, and
 *   a stair hut down to a penthouse under the roof (a skylight, a window wall over the gap);
 * - in the middle, a lower glass building (-3) with a helipad on its roof and a radio mast, joined to each spawn roof
 *   by two steel catwalks over the gap;
 * - on each player's left, a tall block (+5) up a fire escape, with a wooden water tank and a neon sign down its side.
 * Below every edge is a long drop into the city's glow (out). Lit towers stand all round, far off.
 */
import { Block, World, type Backdrop, type MapDef } from '../world.ts';
import { hash2 } from '../../util/rng.ts';
import { arena, box, bush, descent, scenery, tree, twin, type Grid } from '../mapkit.ts';

const S = 64;
const HEIGHT = 62;
/** The spawn roofs: players stand at G + 1. */
const G = 40;
const C = S / 2;
/** The middle roof and the tall block's roof. */
const MID = G - 3;
const TALL = G + 5;
/** Buildings reach down to here, into the fog. */
const BOTTOM = 4;

type Facade = 'brick' | 'glass' | 'concrete';

/**
 * A building from (x0, z0) to (x1, z1) whose roof is the block at `top`: solid inside, its outer walls with storeys
 * every four blocks and windows between them, some of them lit.
 */
function building(g: Grid, x0: number, z0: number, x1: number, z1: number, top: number, facade: Facade, seed: number): void {
  const body = facade === 'brick' ? Block.RedBrick : facade === 'glass' ? Block.Metal : Block.Concrete;
  for (let x = x0; x <= x1; x++) {
    for (let z = z0; z <= z1; z++) {
      const edge = x === x0 || x === x1 || z === z0 || z === z1;
      const corner = (x === x0 || x === x1) && (z === z0 || z === z1);
      for (let y = BOTTOM; y <= top; y++) {
        let b: number = body;
        if (y === top) b = Block.Concrete;
        else if (edge && !corner) {
          const band = (top - y) % 4 === 0;
          const col = facade === 'glass' ? (x + z) % 3 !== 0 : (x + z) % 2 === 0;
          if (!band && col && top - y > 1) {
            const lit = hash2(Math.floor((x + z) / 2) * 7 + Math.floor((top - y) / 4), x0 + z0, seed) < (facade === 'glass' ? 0.4 : 0.3);
            b = lit ? Block.LitWindow : Block.Glass;
          }
        }
        twin(g, x, y, z, b);
      }
    }
  }
}

/** A rooftop air-conditioning unit: a 2 x 2 steel box with its fan on top. */
function acUnit(g: Grid, x: number, z: number, y: number): void {
  box(g, x, y, z, x + 1, y + 1, z + 1, Block.Metal);
  twin(g, x, y + 1, z, Block.Blackstone);
  twin(g, x + 1, y + 1, z + 1, Block.Blackstone);
}

/** A low wall along the roof's edge from (x0, z0) to (x1, z1), leaving the cells in `gaps` open. */
function parapet(g: Grid, x0: number, z0: number, x1: number, z1: number, y: number, b: number, gaps: number[] = []): void {
  const n = Math.max(Math.abs(x1 - x0), Math.abs(z1 - z0));
  for (let i = 0; i <= n; i++) {
    const x = x0 + Math.sign(x1 - x0) * i, z = z0 + Math.sign(z1 - z0) * i;
    if (gaps.includes(x0 === x1 ? z : x)) continue;
    twin(g, x, y, z, b);
  }
}

export function neonRooftops(): MapDef {
  const w = new World(S, HEIGHT, S);
  const g = arena(w);

  // ---- the buildings: a brick block under each spawn, the tall block on each player's left, the glass block between
  building(g, 17, 4, 46, 20, G, 'brick', 11);
  building(g, 6, 12, 16, 28, TALL, 'concrete', 12);
  building(g, 22, 25, 41, 38, MID, 'glass', 13);
  // A pink band of neon round the top of the glass block, a cyan one round the tall block.
  for (let x = 22; x <= 41; x++) for (const z of [25, 38]) twin(g, x, MID - 1, z, Block.NeonPink);
  for (let z = 25; z < C; z++) for (const x of [22, 41]) twin(g, x, MID - 1, z, Block.NeonPink);
  for (let x = 6; x <= 16; x++) for (const z of [12, 28]) twin(g, x, TALL - 1, z, Block.NeonCyan);
  for (let z = 12; z <= 28; z++) twin(g, 6, TALL - 1, z, Block.NeonCyan);
  for (let z = 21; z <= 28; z++) twin(g, 16, TALL - 1, z, Block.NeonCyan);
  // The tall block's sign: a frame of cyan neon down its side facing the middle, pink bars inside.
  for (let y = MID - 12; y <= TALL - 3; y++) {
    for (let x = 9; x <= 13; x++) {
      const frame = x === 9 || x === 13 || y === MID - 12 || y === TALL - 3;
      twin(g, x, y, 28, frame ? Block.NeonCyan : (y - MID) % 3 === 0 ? Block.NeonPink : Block.Blackstone);
    }
  }

  // ---- the spawn roof
  parapet(g, 17, 4, 46, 4, G + 1, Block.Concrete);
  parapet(g, 46, 4, 46, 20, G + 1, Block.Concrete);
  parapet(g, 17, 4, 17, 11, G + 1, Block.Concrete);
  parapet(g, 17, 20, 46, 20, G + 1, Block.Concrete, [24, 25, 36, 37]);
  // The spawn: a ring of cyan neon set in the roof.
  for (let x = 28; x <= 36; x++) {
    for (let z = 8; z <= 16; z++) {
      const d = Math.hypot(x + 0.5 - C, z + 0.5 - 12.5);
      if (d > 3 && d <= 3.9) twin(g, x, G, z, Block.NeonCyan);
      else if (d <= 3) twin(g, x, G, z, Block.Polished);
    }
  }
  // The billboard behind the spawn: steel legs, a cyan frame, a sword in amber and pink on black.
  for (const x of [24, 40]) for (let y = G + 1; y <= G + 8; y++) twin(g, x, y, 4, Block.Metal);
  for (let x = 25; x <= 39; x++) {
    for (let y = G + 3; y <= G + 8; y++) {
      const frame = x === 25 || x === 39 || y === G + 3 || y === G + 8;
      const r = y - (G + 4); // 0..3 inside, bottom up
      const ix = x - 26; // 0..12 inside
      let b: number = Block.Blackstone;
      if (frame) b = Block.NeonCyan;
      else if ((r === 1 || r === 2) && ix >= 1 && ix <= 2) b = Block.NeonAmber;
      else if (ix === 3) b = Block.NeonAmber;
      else if ((r === 1 || r === 2) && ix >= 4 && ix <= 10) b = Block.NeonPink;
      else if (ix === 11 && (r === 1 || r === 2)) b = Block.NeonPink;
      twin(g, x, y, 4, b);
    }
  }
  // Air-conditioning units, planters with small trees, lamp posts.
  acUnit(g, 20, 6, G + 1);
  acUnit(g, 43, 7, G + 1);
  acUnit(g, 42, 16, G + 1);
  for (const [x0, z0] of [[20, 16], [40, 13]] as const) {
    for (let x = x0; x <= x0 + 2; x++) for (let z = z0; z <= z0 + 2; z++) twin(g, x, G + 1, z, x === x0 + 1 && z === z0 + 1 ? Block.Grass : Block.Concrete);
    // A shrub by the fire escape (a tree there would hide it), a small tree in the other.
    if (x0 === 20) bush(g, x0 + 1, G + 2, z0 + 1, Block.OakLeaves, 22);
    else tree(g, x0 + 1, G + 2, z0 + 1, 3, Block.OakLog, Block.OakLeaves, 21 + x0);
  }
  for (const [x, z] of [[27, 8], [37, 17]] as const) {
    for (let y = G + 1; y <= G + 3; y++) twin(g, x, y, z, Block.Metal);
    twin(g, x, G + 4, z, Block.Lamp);
  }

  // ---- the penthouse under the spawn roof: a wood floor, a window wall over the gap, a skylight, a stair hut
  for (let x = 25; x <= 40; x++) {
    for (let z = 6; z <= 19; z++) {
      twin(g, x, G - 5, z, Block.SprucePlanks);
      for (let y = G - 4; y <= G - 1; y++) twin(g, x, y, z, Block.Air);
    }
  }
  for (let x = 26; x <= 39; x++) for (let y = G - 4; y <= G - 2; y++) twin(g, x, y, 20, Block.Glass);
  for (let x = 26; x <= 29; x++) for (let z = 14; z <= 17; z++) twin(g, x, G, z, Block.Glass);
  // Ceiling lights, a bar along the back wall, a table.
  for (const x of [27, 31, 35]) for (const z of [9, 13, 17]) twin(g, x, G - 1, z, Block.Lamp);
  for (let x = 26; x <= 32; x++) twin(g, x, G - 4, 6, Block.BlackstoneBricks);
  for (let x = 26; x <= 32; x++) twin(g, x, G - 5, 7, Block.NeonAmber);
  twin(g, 33, G - 4, 13, Block.Metal);
  twin(g, 34, G - 4, 13, Block.Metal);
  // The stair hut: concrete, a door towards the spawn, a lamp over it; the stair goes down inside to the floor.
  for (let x = 37; x <= 40; x++) {
    for (let z = 5; z <= 12; z++) {
      const edge = x === 37 || x === 40 || z === 5 || z === 12;
      for (let y = G + 1; y <= G + 3; y++) twin(g, x, y, z, edge ? Block.Concrete : Block.Air);
      twin(g, x, G + 4, z, Block.Concrete);
    }
  }
  for (const x of [38, 39]) for (let y = G + 1; y <= G + 2; y++) twin(g, x, y, 12, Block.Air);
  twin(g, 37, G + 3, 12, Block.Lamp);
  twin(g, 38, G + 3, 5, Block.Lamp);
  twin(g, 39, G + 3, 5, Block.Lamp);
  descent(g, 38, 11, G, 0, -1, 5, 2, Block.Metal);

  // ---- the catwalks: steel decks stepping down from the spawn roof to the middle roof, with rails lit in cyan
  for (const x0 of [24, 36]) {
    for (let i = 0; i < 4; i++) {
      const z = 21 + i, y = G - i;
      for (const x of [x0, x0 + 1]) {
        twin(g, x, y, z, Block.Metal);
        for (let k = 1; k <= 3; k++) twin(g, x, y + k, z, Block.Air);
      }
      for (const x of [x0 - 1, x0 + 2]) {
        twin(g, x, y + 1, z, Block.NeonCyan);
        twin(g, x, y - 1, z, Block.Metal);
      }
    }
  }

  // ---- the middle roof: the helipad, a steel rail round the edge, air-conditioning and a radio mast
  parapet(g, 22, 25, 41, 25, MID + 1, Block.Metal, [24, 25, 36, 37]);
  parapet(g, 22, 25, 22, C - 1, MID + 1, Block.Metal);
  parapet(g, 41, 25, 41, C - 1, MID + 1, Block.Metal);
  for (let x = 22; x <= 41; x++) {
    for (let z = 25; z < C; z++) {
      const d = Math.hypot(x + 0.5 - C, z + 0.5 - C);
      if (d > 6.2) continue;
      const hBar = (x === 29 || x === 30 || x === 33 || x === 34) && z >= 29;
      const cross = (x === 31 || x === 32) && z === 31;
      let b: number = Block.Asphalt;
      if (d > 5.2 || hBar || cross) b = Block.WhiteTile;
      twin(g, x, MID, z, b);
    }
  }
  // Landing lights in the ring, two at each quarter.
  for (const [x, z] of [[37, C - 1], [C - 1, 26], [C, 26]] as const) twin(g, x, MID, z, Block.NeonAmber);
  acUnit(g, 39, 27, MID + 1);
  for (let y = MID + 1; y <= MID + 9; y++) twin(g, 23, y, 28, Block.Metal);
  twin(g, 23, MID + 10, 28, Block.NeonPink);
  for (const [dx, dz] of [[1, 0], [0, 1]] as const) twin(g, 23 + dx, MID + 6, 28 + dz, Block.Metal);

  // ---- the tall block's roof: a fire escape up from the spawn roof, a rail round it, the water tank
  for (let i = 0; i < 5; i++) {
    const z = 12 + i, y = G + 1 + i;
    for (const x of [17, 18]) {
      twin(g, x, y, z, Block.Metal);
      for (let k = 1; k <= 3; k++) twin(g, x, y + k, z, Block.Air);
    }
    twin(g, 19, y + 1, z, Block.Metal);
  }
  // Wall lamps beside the fire escape.
  twin(g, 16, G + 2, 12, Block.Lamp);
  twin(g, 16, G + 4, 14, Block.Lamp);
  parapet(g, 6, 12, 16, 12, TALL + 1, Block.Metal);
  parapet(g, 6, 12, 6, 28, TALL + 1, Block.Metal);
  parapet(g, 6, 28, 16, 28, TALL + 1, Block.Metal);
  parapet(g, 16, 12, 16, 28, TALL + 1, Block.Metal, [15, 16, 17]);
  // The water tank: four steel legs, a round tank of planks with steel hoops, a pointed lid.
  for (const [x, z] of [[8, 19], [11, 19], [8, 22], [11, 22]] as const) for (let y = TALL + 1; y <= TALL + 3; y++) twin(g, x, y, z, Block.Metal);
  for (let x = 6; x <= 13; x++) {
    for (let z = 17; z <= 24; z++) {
      const d = Math.hypot(x + 0.5 - 10, z + 0.5 - 21);
      if (d > 3.2) continue;
      for (let y = TALL + 4; y <= TALL + 8; y++) {
        const shell = d > 2.2 || y === TALL + 4;
        twin(g, x, y, z, !shell ? Block.Air : y === TALL + 5 || y === TALL + 7 ? Block.Metal : Block.SprucePlanks);
      }
      twin(g, x, TALL + 9, z, Block.SprucePlanks);
      if (d <= 2.2) twin(g, x, TALL + 10, z, Block.SpruceLog);
      if (d <= 1.2) twin(g, x, TALL + 11, z, Block.SpruceLog);
    }
  }
  acUnit(g, 13, 25, TALL + 1);

  return {
    id: 'neon_rooftops',
    name: 'Neon Rooftops',
    theme: 'Neon night city',
    world: w,
    spawns: [
      { x: C, y: G + 1, z: 12, yaw: 0 },
      { x: C, y: G + 1, z: S - 12, yaw: 180 },
    ],
    view: { x: C + 28, y: G + 16, z: -4, yaw: 38, pitch: 24 },
    skyTop: 0x05081a,
    skyHorizon: 0x2a1f4a,
    fog: 0x1c1838,
    voidY: G - 20,
    below: 'void',
    night: true,
    notes: {
      size: '64 x 64 blocks (two spawn roofs 30 x 17, the middle roof 20 x 14, two tall blocks 11 x 17)',
      hazards: 'The drop off every roof (low walls and rails along most edges, none where the catwalks join); the gaps under the catwalks; the drop from the tall blocks (+5) onto the spawn roofs',
      features: 'A spawn roof on each side with a neon billboard, air-conditioning units, planters and a stair hut down to a penthouse under the roof (a skylight, a window wall); a lower glass block (-3) in the middle with a helipad and a radio mast, joined to each spawn roof by two steel catwalks; a tall block (+5) on each player\'s left up a fire escape, with a water tank and a neon sign',
    },
    backdrop: rooftopsScenery,
  };
}

/** Lit towers all round, far out of reach: glass and lit windows, concrete or brick, a neon band or beacon. */
function rooftopsScenery(): Backdrop {
  const { g, done } = scenery(S, 96, HEIGHT);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI + 0.1;
    const r = 70 + hash2(i, 0, 901) * 22;
    const cx = Math.round(C + Math.cos(a) * r), cz = Math.round(C - Math.sin(a) * r);
    const wd = 8 + Math.floor(hash2(i, 1, 901) * 8), dp = 8 + Math.floor(hash2(i, 2, 901) * 8);
    const top = Math.min(HEIGHT - 2, G - 6 + Math.floor(hash2(i, 3, 901) * 26));
    const x0 = cx - (wd >> 1), z0 = cz - (dp >> 1);
    const brick = i % 4 === 1;
    const band = i % 3 === 0 ? Block.NeonPink : i % 3 === 1 ? Block.NeonCyan : Block.NeonAmber;
    for (let x = x0; x < x0 + wd; x++) {
      for (let z = z0; z < z0 + dp; z++) {
        const edge = x === x0 || x === x0 + wd - 1 || z === z0 || z === z0 + dp - 1;
        const corner = (x === x0 || x === x0 + wd - 1) && (z === z0 || z === z0 + dp - 1);
        for (let y = 2; y <= top; y++) {
          let b: number = brick ? Block.RedBrick : Block.Concrete;
          if (edge && !corner && y % 3 !== 0 && (x + z) % 2 === 0) b = hash2(x * 7 + y, z, 902 + i) < 0.32 ? Block.LitWindow : Block.Glass;
          if (edge && y === top - 2 && i % 2 === 0) b = band;
          if (y === top) b = Block.Metal;
          twin(g, x, y, z, b);
        }
      }
    }
    twin(g, x0 + (wd >> 1), top + 1, z0 + (dp >> 1), Block.NeonPink);
  }
  return done();
}
