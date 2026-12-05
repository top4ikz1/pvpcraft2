/**
 * Duel maps, built in code so the server and every browser have the same blocks.
 * Cloudstep (sky islands), Frostforge (lava and ice) and Vine Court (temple and jungle). Every map is identical after
 * a 180 degree turn around its centre, so both spawns are equal (spec section 17); top-down layouts are in
 * docs/stage3/maps (section 18).
 */
import { Block, World, type MapDef } from './world.ts';
import { hash2 } from '../util/rng.ts';
import { DUEL } from '../config/game.ts';

const SIZE = 48;
const GROUND = 16;

/** Place a block and its 180-degree twin. */
function twin(w: World, x: number, y: number, z: number, b: number): void {
  w.set(x, y, z, b);
  w.set(SIZE - 1 - x, y, SIZE - 1 - z, b);
}

/** Symmetric noise: the same value at a cell and at its twin. */
function snoise(x: number, z: number, seed: number): number {
  return Math.min(hash2(x, z, seed), hash2(SIZE - 1 - x, SIZE - 1 - z, seed));
}

function island(w: World, cx: number, cy: number, cz: number, rad: number, depth: number, seed: number): void {
  for (let x = Math.floor(cx - rad - 1); x <= Math.ceil(cx + rad + 1); x++) {
    for (let z = Math.floor(cz - rad - 1); z <= Math.ceil(cz + rad + 1); z++) {
      const d = Math.hypot(x + 0.5 - cx, z + 0.5 - cz) / rad + snoise(x, z, seed) * 0.12;
      if (d > 1) continue;
      const bottom = Math.floor(cy - depth * Math.pow(1 - d, 0.7) - 1);
      for (let y = bottom; y <= cy; y++) {
        const b = y === cy ? Block.Grass : y > cy - 3 ? Block.Dirt : Block.Stone;
        twin(w, x, y, z, b);
      }
    }
  }
}

function tree(w: World, x: number, y: number, z: number, h: number, birch: boolean): void {
  const log = birch ? Block.BirchLog : Block.OakLog;
  const leaf = birch ? Block.BirchLeaves : Block.OakLeaves;
  for (let dy = -2; dy <= 1; dy++) {
    const r = dy >= 0 ? 1 : 2;
    for (let dx = -r; dx <= r; dx++) {
      for (let dz = -r; dz <= r; dz++) {
        if (Math.abs(dx) === r && Math.abs(dz) === r && (dy === 1 || snoise(x + dx, z + dz + dy, 7) < 0.5)) continue;
        const ty = y + h + dy;
        if (w.get(x + dx, ty, z + dz) === Block.Air) twin(w, x + dx, ty, z + dz, leaf);
      }
    }
  }
  for (let i = 0; i < h; i++) twin(w, x, y + i, z, log);
}

function bridge(w: World, x0: number, z0: number, x1: number, z1: number, y: number): void {
  const n = Math.max(Math.abs(x1 - x0), Math.abs(z1 - z0));
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const x = Math.round(x0 + (x1 - x0) * t);
    const z = Math.round(z0 + (z1 - z0) * t);
    for (const [ax, az] of [[0, 0], [x1 === x0 ? 1 : 0, z1 === z0 ? 1 : 0]] as const) {
      if (w.get(x + ax, y, z + az) === Block.Air) twin(w, x + ax, y, z + az, Block.Planks);
    }
  }
}

export function cloudstep(): MapDef {
  const w = new World(SIZE, 40, SIZE);
  const c = SIZE / 2;
  // Main fighting island and two side islands (one is the other's twin).
  island(w, c, GROUND, c, 13.5, 9, 31);
  island(w, 6.5, GROUND + 2, c, 5.2, 5, 32);
  bridge(w, 11, c - 1, 13, c - 1, GROUND);
  bridge(w, 9, c - 1, 10, c - 1, GROUND + 1);
  // Low stone rims at the island's ends so the spawns read clearly, and a small mid-field rise for cover.
  for (let x = c - 3; x < c + 3; x++) {
    twin(w, x, GROUND, c - 13, Block.StoneBricks);
    twin(w, x, GROUND + 1, c - 13, Block.StoneBricks);
  }
  for (const [x, z] of [[c - 6, c - 2], [c - 6, c - 1], [c - 7, c - 2], [c - 7, c - 1]] as const) {
    twin(w, x, GROUND + 1, z, Block.Polished);
  }
  // Trees sit on the side islands and the island edges, off the line between the spawns.
  tree(w, 5, GROUND + 3, c - 2, 4, false);
  tree(w, c + 9, GROUND + 1, c - 8, 5, true);
  // Grass and flowers (not solid, never block a hit).
  for (let x = 0; x < SIZE; x++) {
    for (let z = 0; z < SIZE / 2; z++) {
      const top = w.top(x, z);
      if (top < 0 || w.get(x, top, z) !== Block.Grass || w.get(x, top + 1, z) !== Block.Air) continue;
      const h = snoise(x, z, 77);
      const b = h < 0.2 ? Block.TallGrass : h < 0.225 ? Block.FlowerRed : h < 0.25 ? Block.FlowerYellow : 0;
      if (b) twin(w, x, top + 1, z, b);
    }
  }
  return {
    id: 'cloudstep',
    name: 'Cloudstep',
    theme: 'Sky islands',
    world: w,
    spawns: [
      { x: c, y: GROUND + 1, z: c - 10, yaw: 0 },
      { x: c, y: GROUND + 1, z: c + 10, yaw: 180 },
    ],
    view: { x: c + 15, y: GROUND + 9, z: c - 17, yaw: 35, pitch: 18 },
    skyTop: 0x5f8fe8,
    skyHorizon: 0xbcd6ff,
    fog: 0xbcd6ff,
    voidY: DUEL.voidY,
    below: 'void',
    notes: {
      size: '48 x 48 blocks',
      hazards: 'The void on every side',
      features: 'Main island, two side islands with plank bridges, stone rims behind the spawns, a low mid-field rise',
    },
  };
}

/** Fill a box (inclusive corners) and its 180-degree twin. */
function box(w: World, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, b: number): void {
  for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) {
    for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) {
      for (let z = Math.min(z0, z1); z <= Math.max(z0, z1); z++) twin(w, x, y, z, b);
    }
  }
}

/** Only where the cell (and its twin) is still air. */
function decorate(w: World, x: number, y: number, z: number, b: number): void {
  if (w.get(x, y, z) === Block.Air) twin(w, x, y, z, b);
}

/**
 * Frostforge (lava and ice): a basalt island over a lava sea. The middle lane is packed ice, so knockback slides
 * further there; it stays 5 blocks from any edge. Two small lava pits sit off to the sides (1 deep, easy to climb out
 * of), with magma rims so they read from afar. Obsidian pillars give cover off the spawn line, and a low ledge on each
 * long side gives height for crits. Falling off the island drops you into the lava sea: you are out.
 */
export function frostforge(): MapDef {
  const w = new World(SIZE, 40, SIZE);
  const c = SIZE / 2;
  const SEA = 11; // lava surface is the top of block 11
  // The lava sea over a basalt bed, everywhere.
  for (let x = 0; x < SIZE; x++) {
    for (let z = 0; z < SIZE; z++) {
      w.set(x, SEA - 4, z, Block.Basalt);
      for (let y = SEA - 3; y <= SEA; y++) w.set(x, y, z, Block.Lava);
    }
  }
  // The island: a rounded slab, basalt with an obsidian skirt, cliffs straight down into the sea.
  for (let x = 0; x < SIZE; x++) {
    for (let z = 0; z < SIZE / 2; z++) {
      const dx = Math.max(0, Math.abs(x + 0.5 - c) - 11), dz = Math.max(0, Math.abs(z + 0.5 - c) - 13.5);
      const d = Math.hypot(dx, dz) + snoise(x, z, 41) * 0.9;
      if (d > 4.2) continue;
      for (let y = SEA - 3; y <= GROUND; y++) {
        const b = y === GROUND ? Block.Basalt : y > GROUND - 3 ? (d > 3.2 ? Block.Obsidian : Block.Basalt) : Block.Obsidian;
        twin(w, x, y, z, b);
      }
    }
  }
  // Spawn pads: polished stone, so they read as spawns.
  box(w, c - 2, GROUND, c - 14, c + 1, GROUND, c - 11, Block.Polished);
  // The ice lane across the middle, 5 blocks inside the edges.
  for (let x = c - 9; x < c + 9; x++) {
    for (let z = c - 4; z < c; z++) {
      if (snoise(x, z, 43) < 0.12 && Math.abs(x + 0.5 - c) > 6) continue;
      twin(w, x, GROUND, z, Block.PackedIce);
    }
  }
  // Lava pits, one each side of the lane (twins), with magma rims.
  for (const [px, pz] of [[c - 9, c - 7]] as const) {
    for (let x = px - 1; x <= px + 2; x++) {
      for (let z = pz - 1; z <= pz + 2; z++) {
        const rim = x === px - 1 || x === px + 2 || z === pz - 1 || z === pz + 2;
        if (rim) twin(w, x, GROUND, z, Block.Magma);
        else {
          twin(w, x, GROUND, z, Block.Lava);
          twin(w, x, GROUND - 1, z, Block.Basalt);
        }
      }
    }
  }
  // Obsidian pillars (2 x 2, 3 high) off the spawn line, and low basalt walls to jump over.
  box(w, c + 4, GROUND + 1, c - 7, c + 5, GROUND + 3, c - 6, Block.Obsidian);
  box(w, c - 6, GROUND + 1, c - 2, c - 6, GROUND + 1, c + 1, Block.Basalt);
  // Ledges along the long sides: one block up, three wide, reached from both ends.
  box(w, c + 9, GROUND + 1, c - 7, c + 11, GROUND + 1, c - 1, Block.Basalt);
  box(w, c + 9, GROUND + 1, c, c + 11, GROUND + 1, c + 6, Block.Basalt);
  // Packed ice spikes behind each spawn (scenery, outside the fighting line).
  for (const [sx, sz, h] of [[c - 7, c - 15, 4], [c + 6, c - 16, 6], [c + 9, c - 13, 3]] as const) {
    for (let y = GROUND + 1; y <= GROUND + h; y++) decorate(w, sx, y, sz, Block.PackedIce);
    decorate(w, sx, GROUND + h + 1, sz, Block.Ice);
  }
  // Gold trim on the spawn pads' corners.
  twin(w, c - 3, GROUND, c - 15, Block.Gold);
  twin(w, c + 2, GROUND, c - 15, Block.Gold);
  return {
    id: 'frostforge',
    name: 'Frostforge',
    theme: 'Lava and ice',
    world: w,
    spawns: [
      { x: c, y: GROUND + 1, z: c - 12.5, yaw: 0 },
      { x: c, y: GROUND + 1, z: c + 12.5, yaw: 180 },
    ],
    view: { x: c + 17, y: GROUND + 10, z: c - 18, yaw: 38, pitch: 20 },
    skyTop: 0x2a1b2e,
    skyHorizon: 0xc0603a,
    fog: 0x9a4a32,
    voidY: SEA - 2,
    below: 'lava',
    notes: {
      size: '48 x 48 blocks (island 30 x 35)',
      hazards: 'A lava sea all round the island (out); two small lava pits by the sides (4 HP each half second, 1 deep, step out); the packed ice lane slides',
      features: 'Packed ice lane across the middle, obsidian pillars for cover, low basalt walls, a raised ledge on each long side',
    },
  };
}

/**
 * Vine Court (temple and jungle): a walled temple yard on a jungle plateau. The walls (3 high) keep the fight in, so
 * it is decided by hits; beyond them is the void, so a wind charge over a wall is a fall, never a safe place to heal.
 * A stepped platform in the middle gives height, shallow pools on the sides break falls and slow you, and four mossy
 * pillars give cover. The corners are cut so nobody can hide in them. Jungle trees grow on outcrops at the corners.
 */
export function vineCourt(): MapDef {
  const w = new World(SIZE, 40, SIZE);
  const c = SIZE / 2;
  const x0 = c - 15, x1 = c + 14, z0 = c - 17;
  // The plateau under the yard and its walls: stone under dirt.
  for (let x = x0 - 1; x <= x1 + 1; x++) {
    for (let z = z0 - 1; z <= c - 1; z++) {
      const depth = 4 + Math.floor(snoise(x, z, 59) * 4);
      for (let y = GROUND - depth; y < GROUND; y++) twin(w, x, y, z, y > GROUND - 3 ? Block.Dirt : Block.Stone);
    }
  }
  // The yard floor: stone bricks with mossy patches.
  for (let x = x0; x <= x1; x++) {
    for (let z = z0; z <= c - 1; z++) {
      const cut = Math.min(x - x0, x1 - x) + Math.min(z - z0, 999) < 3; // cut corners
      if (cut) continue;
      twin(w, x, GROUND, z, snoise(x, z, 51) < 0.3 ? Block.MossyBricks : Block.StoneBricks);
    }
  }
  // Walls: 3 high, mossy, following the cut corners; vines hang on the inside.
  for (let x = x0 - 1; x <= x1 + 1; x++) {
    for (let z = z0 - 1; z <= c - 1; z++) {
      const inside = x >= x0 && x <= x1 && z >= z0 && Math.min(x - x0, x1 - x) + (z - z0) >= 3;
      if (inside) continue;
      // A wall cell is any cell outside that touches the yard.
      let touches = false;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]] as const) {
        const nx = x + dx, nz = z + dz;
        if (nx >= x0 && nx <= x1 && nz >= z0 && nz <= c - 1 && Math.min(nx - x0, x1 - nx) + (nz - z0) >= 3) touches = true;
      }
      if (!touches) continue;
      for (let y = GROUND; y <= GROUND + 3; y++) twin(w, x, y, z, y === GROUND + 3 || snoise(x, z + y, 53) < 0.5 ? Block.MossyBricks : Block.StoneBricks);
    }
  }
  // The stepped platform: 8 x 8 at +1 with a 4 x 4 at +2, gold on the lower corners.
  box(w, c - 4, GROUND + 1, c - 4, c + 3, GROUND + 1, c - 1, Block.MossyBricks);
  box(w, c - 2, GROUND + 2, c - 2, c + 1, GROUND + 2, c - 1, Block.StoneBricks);
  twin(w, c - 4, GROUND + 1, c - 4, Block.Gold);
  twin(w, c + 3, GROUND + 1, c - 4, Block.Gold);
  // Shallow pools on the sides (1 deep): they break a fall and slow you down.
  for (let x = x0 + 3; x <= x0 + 6; x++) {
    for (let z = c - 3; z <= c + 2; z++) {
      w.set(x, GROUND, z, Block.Water);
      w.set(SIZE - 1 - x, GROUND, SIZE - 1 - z, Block.Water);
      w.set(x, GROUND - 1, z, Block.MossyBricks);
      w.set(SIZE - 1 - x, GROUND - 1, SIZE - 1 - z, Block.MossyBricks);
    }
  }
  // Four pillars (2 x 2, 4 high) with vines, rotationally placed.
  for (const [px, pz] of [[c - 9, c - 9], [c + 7, c - 10]] as const) {
    box(w, px, GROUND + 1, pz, px + 1, GROUND + 4, pz + 1, Block.MossyBricks);
    for (let y = GROUND + 2; y <= GROUND + 4; y++) {
      decorate(w, px - 1, y, pz, Block.Vines);
      decorate(w, px + 2, y, pz + 1, Block.Vines);
    }
  }
  // Jungle trees on grassy outcrops just outside two corners, leaves hanging over the walls.
  const jungleTree = (x: number, z: number, h: number) => {
    for (let dx = -2; dx <= 2; dx++) {
      for (let dz = -2; dz <= 2; dz++) {
        if (Math.abs(dx) + Math.abs(dz) > 3) continue;
        for (let y = GROUND - 3; y <= GROUND; y++) decorate(w, x + dx, y, z + dz, y === GROUND ? Block.Grass : Block.Dirt);
        if ((dx + dz) % 2 === 0 && Math.abs(dx) + Math.abs(dz) === 2) decorate(w, x + dx, GROUND + 1, z + dz, Block.TallGrass);
      }
    }
    for (let dy = -2; dy <= 1; dy++) {
      const r = dy >= 0 ? 2 : 3;
      for (let dx = -r; dx <= r; dx++) {
        for (let dz = -r; dz <= r; dz++) {
          if (dx * dx + dz * dz > r * r + 1 || (dy === 1 && Math.abs(dx) + Math.abs(dz) > 2)) continue;
          decorate(w, x + dx, GROUND + h + dy, z + dz, Block.JungleLeaves);
        }
      }
    }
    for (let i = 1; i <= h; i++) twin(w, x, GROUND + i, z, Block.JungleLog);
  };
  jungleTree(x0 - 3, z0 + 1, 8);
  jungleTree(x1 + 3, z0 + 6, 9);
  // Vines down the inside of the walls here and there.
  for (let x = x0; x <= x1; x += 3) {
    if (snoise(x, 7, 55) < 0.5) continue;
    for (let y = GROUND + 1; y <= GROUND + 3; y++) decorate(w, x, y, z0, Block.Vines);
  }
  return {
    id: 'vine_court',
    name: 'Vine Court',
    theme: 'Temple and jungle',
    world: w,
    spawns: [
      { x: c, y: GROUND + 1, z: c - 13.5, yaw: 0 },
      { x: c, y: GROUND + 1, z: c + 13.5, yaw: 180 },
    ],
    view: { x: c + 13, y: GROUND + 11, z: c - 18, yaw: 34, pitch: 26 },
    skyTop: 0x4f8fd0,
    skyHorizon: 0xcde6c2,
    fog: 0xb8d8b0,
    voidY: DUEL.voidY,
    below: 'void',
    notes: {
      size: '48 x 48 blocks (yard 30 x 34)',
      hazards: 'No void inside the walls; the void is beyond them, so a wind charge over a wall is a fall',
      features: 'Stepped temple platform in the middle (+1 and +2), two shallow pools that break falls, four pillars with vines for cover, cut corners',
    },
  };
}

/** Duel arenas in the order the map ban shows them (section 18). */
export const DUEL_MAPS = ['cloudstep', 'frostforge', 'vine_court'];

/**
 * Quick Duel's map (section 16): drop the banned maps, then pick at random, avoiding either player's last map when
 * another is left. If both bans cover everything, every map is allowed again.
 */
export function pickMap(bans: (string | null)[], last: string[], random: () => number): string {
  let pool = DUEL_MAPS.filter((m) => !bans.includes(m));
  if (!pool.length) pool = [...DUEL_MAPS];
  const fresh = pool.filter((m) => !last.includes(m));
  const from = fresh.length ? fresh : pool;
  return from[Math.min(from.length - 1, Math.floor(random() * from.length))]!;
}

export const MAPS: Record<string, () => MapDef> = { cloudstep, frostforge, vine_court: vineCourt };
