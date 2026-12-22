/**
 * Neon Districts (neon night city), huge size with zones, 2026-12-09 (owner: "build multiple for each size", the
 * huge option "separate areas such as a town, a cave, a forest"; the name and theme are spec section 18's team map,
 * playable in duels now).
 *
 * A 150 x 150 world: a city 116 x 128 floating in the night, spawns 106 apart. Each half (the other is its half-turn
 * twin) has these districts:
 * - Station Square round the spawn: a station hall with a glass front behind it (stairs up to its roof and the
 *   billboard), a neon ring, pylons, planters, and the subway stair down;
 * - Downtown: a five-storey glass tower and a three-storey brick block joined by a sky bridge, a hotel with a roof
 *   terrace; every building has a lobby, a stair inside up every floor and out onto the roof;
 * - the Market: two rows of two-storey shophouses (open shop fronts, awnings, blade signs, a stair to the roof)
 *   across a lantern lane;
 * - the Docks: a basin open to the void with a cargo ship moored in it (a gangway, containers on deck, a bridge
 *   house), a gantry crane over the quay, stacked containers, steps out of the water;
 * - the Park: cherry trees, a pond with a footbridge, a bandstand, hedges and lamps, a subway stair;
 * - along the avenue to the middle: a night market of stalls under awnings and lanterns, and a club with a glowing
 *   dance floor, a bar and a stair to its roof.
 * Across the middle runs the Boulevard, with buses, cars, shelters and barriers, and over it the elevated railway
 * on pillars (two stopped trains, stairs up at both ends and at the central station). Under the Boulevard is the
 * subway concourse with a train in its pit, reached by tunnels from Station Square and the Park on each side.
 * Far off round the city stand lit towers.
 */
import { Block, World, type Backdrop, type MapDef } from '../world.ts';
import { hash2 } from '../../util/rng.ts';
import { arena, box, bush, cherryTree, decorate, descent, pond, scenery, stairs, twin, vnoise, waterColumn, type Grid } from '../mapkit.ts';

const S = 150;
const HEIGHT = 96;
/** The street: players stand at G + 1. */
const G = 34;
const C = S / 2;
/** The subway's floor block (concourse and tunnels): four free blocks over it. */
const U = G - 8;
/** The docks' water: its top block (two deep) and the bed under it. */
const DOCK_WATER = G - 2;
const DOCK_BED = G - 4;
/** The elevated railway's deck. */
const RAIL = G + 7;

/** Inside the city (a rectangle with cut corners), on either half. */
function inCity(x: number, z: number): boolean {
  const ax = Math.abs(x + 0.5 - C), az = Math.abs(z + 0.5 - C);
  return ax <= 58 && az <= 64 && ax + az <= 110;
}

/** In the docks' basin (x 116..132, z 42..62 and its twin). */
function inBasin(x: number, z: number): boolean {
  const one = (a: number, b: number) => a >= 116 && a <= 132 && b >= 42 && b <= 62;
  return one(x, z) || one(S - 1 - x, S - 1 - z);
}

/** A street lamp: a steel post five high with an arm, the lamp hanging two blocks out along (dx, dz). */
function streetLamp(g: Grid, x: number, z: number, dx: number, dz: number): void {
  for (let y = G + 1; y <= G + 5; y++) twin(g, x, y, z, Block.Metal);
  twin(g, x + dx, G + 5, z + dz, Block.Metal);
  twin(g, x + 2 * dx, G + 5, z + 2 * dz, Block.Lamp);
}

/** A small lamp post (park, square): a post three high with a lamp on top. */
function lampPost(g: Grid, x: number, z: number): void {
  for (let y = G + 1; y <= G + 3; y++) twin(g, x, y, z, Block.Metal);
  twin(g, x, G + 4, z, Block.Lamp);
}

/** A parked car, 2 wide and 4 long from (x, z) along +z (or along +x when `alongX`): body, glass cabin, lights. */
function car(g: Grid, x: number, z: number, body: number, alongX = false): void {
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 2; j++) {
      const cx = alongX ? x + i : x + j, cz = alongX ? z + j : z + i;
      twin(g, cx, G + 1, cz, i === 3 ? Block.Lamp : i === 0 ? Block.NeonPink : body);
      if (i === 1 || i === 2) twin(g, cx, G + 2, cz, Block.Glass);
    }
  }
}

/** A city bus along x, 3 wide and 10 long from (x, z): red body, lit windows, a headlight end. */
function bus(g: Grid, x: number, z: number): void {
  for (let i = 0; i < 10; i++) {
    for (let j = 0; j < 3; j++) {
      twin(g, x + i, G + 1, z + j, i === 9 ? Block.Lamp : Block.ContainerRed);
      twin(g, x + i, G + 2, z + j, j === 1 ? Block.ContainerRed : i % 2 === 0 ? Block.LitWindow : Block.Glass);
      twin(g, x + i, G + 3, z + j, Block.ContainerRed);
    }
  }
}

/**
 * An office or apartment building, x0..x1 by z0..z1, `floors` storeys of four (slabs at G + 4, G + 8, ..., the roof at
 * G + 4 * floors): a shell of `shell` with rows of glass and lit windows, a tiled lobby, lamps across every ceiling, a
 * switchback stair two wide in the -x/-z corner from the lobby up to the roof, a parapet round the roof and two
 * air-conditioning units on it. Doors are cut afterwards.
 */
function building(g: Grid, x0: number, z0: number, x1: number, z1: number, floors: number, shell: number, seed: number, lit = 0.4): void {
  const top = G + 4 * floors;
  for (let x = x0; x <= x1; x++) {
    for (let z = z0; z <= z1; z++) {
      const xe = x === x0 || x === x1, ze = z === z0 || z === z1;
      const edge = xe || ze, corner = xe && ze;
      twin(g, x, G, z, edge ? shell : Block.WhiteTile);
      for (let y = G + 1; y <= top; y++) {
        const level = (y - G) % 4;
        if (!edge) {
          twin(g, x, y, z, level === 0 ? Block.Concrete : Block.Air);
          continue;
        }
        const along = xe ? z : x;
        const window = !corner && level >= 2 && along % 3 !== 0;
        twin(g, x, y, z, window ? (hash2(x * 7 + y, z * 3 - y, seed) < lit ? Block.LitWindow : Block.Glass) : shell);
      }
      if (edge) twin(g, x, top + 1, z, shell);
    }
  }
  // Lamps across every ceiling, about five apart (the stair cuts its own way through later).
  const mx = (x0 + x1) >> 1, mz = (z0 + z1) >> 1;
  for (let f = 1; f <= floors; f++) {
    twin(g, mx, G + 4 * f, mz, Block.Lamp);
    for (let x = x0 + 3; x <= x1 - 2; x += 5) for (let z = z0 + 3; z <= z1 - 2; z += 5) twin(g, x, G + 4 * f, z, Block.Lamp);
  }
  // Desks and cabinets on each floor, clear of the stair corner and the walls.
  for (let f = 0; f < floors; f++) {
    for (let x = x0 + 2; x <= x1 - 2; x++) {
      for (let z = z0 + 2; z <= z1 - 2; z++) {
        if (x <= x0 + 6 && z <= z0 + 6) continue;
        if (hash2(x * 5 + f, z, seed + 1) < 0.045) twin(g, x, G + 4 * f + 1, z, f === 0 ? Block.SprucePlanks : Block.Metal);
      }
    }
  }
  // The switchback stair: up along +z on even storeys, back along -z on odd ones; stairs() cuts the slab over it.
  for (let f = 0; f < floors; f++) {
    if (f % 2 === 0) stairs(g, x0 + 1, z0 + 1, G + 4 * f, 0, 1, 4, 2, Block.Concrete);
    else stairs(g, x0 + 3, z0 + 4, G + 4 * f, 0, -1, 4, 2, Block.Concrete);
  }
  // Air-conditioning units on the roof.
  const units: [number, number][] = x1 - x0 >= 9 ? [[x1 - 3, z1 - 3], [x1 - 3, z0 + 6]] : [[x1 - 2, z1 - 2]];
  for (const [ax, az] of units) box(g, ax, top + 1, az, ax + 1, top + 1, az + 1, Block.Metal);
}

/** A doorway three high through a wall, `n` wide from (x, z) along (dx, dz). */
function doorway(g: Grid, x: number, z: number, dx: number, dz: number, n: number, y = G + 1, h = 3): void {
  for (let i = 0; i < n; i++) for (let k = 0; k < h; k++) twin(g, x + dx * i, y + k, z + dz * i, Block.Air);
}

/**
 * A shophouse, x0..x0+6 by z0..z0+7: two storeys and a roof, the ground floor open to the lane on its front side
 * (`front` +1 = the +z side, -1 = the -z side), an awning over the front, a blade sign of neon at one corner.
 */
function shophouse(g: Grid, x0: number, z0: number, front: 1 | -1, awning: number, neon: number, seed: number): void {
  const x1 = x0 + 6, z1 = z0 + 7;
  building(g, x0, z0, x1, z1, 2, hash2(x0, z0, seed) < 0.5 ? Block.RedBrick : Block.Concrete, seed, 0.55);
  const fz = front === 1 ? z1 : z0;
  doorway(g, x0 + 1, fz, 1, 0, 5);
  // A counter just inside, away from the stair side.
  for (let x = x0 + 5; x <= x0 + 5; x++) twin(g, x, G + 1, fz - front * 2, Block.SprucePlanks);
  // The awning: one block out over the lane, striped, and a light under it.
  for (let x = x0; x <= x1; x++) twin(g, x, G + 4, fz + front, x % 2 === 0 ? awning : Block.WhiteTile);
  twin(g, x0 + 3, G + 3, fz + front, Block.Lamp);
  // The blade sign at the corner: three blocks of neon standing out from the upper floor.
  for (let y = G + 5; y <= G + 7; y++) twin(g, x1, y, fz + front, neon);
}

/** A market stall, x..x+2 by z..z+1: steel posts, an awning, a counter of planks, a lantern under the awning. */
function stall(g: Grid, x: number, z: number, awning: number): void {
  for (const [px, pz] of [[x, z], [x + 2, z], [x, z + 1], [x + 2, z + 1]] as const) for (let y = G + 1; y <= G + 2; y++) twin(g, px, y, pz, Block.Metal);
  box(g, x, G + 3, z, x + 2, G + 3, z + 1, awning);
  twin(g, x + 1, G + 1, z, Block.SprucePlanks);
  twin(g, x + 1, G + 2, z + 1, Block.NeonAmber);
}

/** A shipping container, two high, from (x0, z0) to (x1, z1), its floor at y. */
function container(g: Grid, x0: number, z0: number, x1: number, z1: number, y: number, b: number): void {
  box(g, x0, y, z0, x1, y + 1, z1, b);
}

export function neonDistricts(): MapDef {
  const w = new World(S, HEIGHT, S);
  const g = arena(w);

  // ---- the city: pavement on top, concrete under it, then rubble and rock, ragged underneath
  for (let z = 0; z < C; z++) {
    for (let x = 0; x < S; x++) {
      if (!inCity(x, z)) continue;
      const d = Math.max(Math.abs(x + 0.5 - C) / 58, Math.abs(z + 0.5 - C) / 64);
      let depth = 11 + Math.round(15 * (1 - d ** 3) + (vnoise(x, z, 5, 1101) - 0.5) * 6);
      if (hash2(x, z, 1102) < 0.04) depth += 2 + Math.floor(hash2(x, z, 1103) * 5);
      for (let y = G - depth; y < G; y++) {
        twin(g, x, y, z, y >= G - 2 ? Block.Concrete : y >= G - 5 ? (vnoise(x + y * 7, z, 3, 1104) < 0.5 ? Block.Gravel : Block.Dirt) : Block.Stone);
      }
      twin(g, x, G, z, Block.Sidewalk);
    }
  }

  // ---- streets: the cross street, the avenue to the middle, the two side streets, the Boulevard across the middle
  for (let x = 17; x <= 132; x++) for (let z = 33; z <= 36; z++) if (inCity(x, z)) twin(g, x, G, z, Block.Asphalt);
  for (let z = 37; z <= 66; z++) for (let x = 71; x <= 78; x++) twin(g, x, G, z, (x === 74 || x === 75) && z % 4 < 2 ? Block.RoadLine : Block.Asphalt);
  for (const [xa, xb] of [[51, 55], [94, 98]] as const) for (let z = 11; z <= 66; z++) for (let x = xa; x <= xb; x++) if (inCity(x, z)) twin(g, x, G, z, Block.Asphalt);
  for (let z = 67; z <= 74; z++) {
    for (let x = 17; x <= 132; x++) {
      if (!inCity(x, z)) continue;
      twin(g, x, G, z, z === 69 && x % 4 < 2 ? Block.RoadLine : Block.Asphalt);
    }
  }
  // Crossings where the streets meet.
  for (let z = 33; z <= 36; z++) for (const [xa, xb] of [[71, 78], [51, 55], [94, 98]] as const) for (let x = xa; x <= xb; x++) twin(g, x, G, z, Block.Crosswalk);
  for (let x = 71; x <= 78; x++) for (let z = 63; z <= 66; z++) twin(g, x, G, z, Block.Crosswalk);

  // ---- the subway (dug before anything stands over it): the concourse under the Boulevard, a tunnel from Station
  // Square and one from the Park, each with a stair down
  for (let x = 57; x <= 92; x++) {
    for (let z = 63; z <= 86; z++) {
      const wall = x === 57 || x === 92 || z === 63 || z === 86;
      for (let y = U; y <= U + 5; y++) twin(g, x, y, z, wall || y === U + 5 ? Block.WhiteTile : y === U ? Block.WhiteTile : Block.Air);
      if (!wall && x % 6 === 3 && (z === 66 || z === 83)) twin(g, x, U + 5, z, Block.Lamp);
    }
  }
  // The track pit across the concourse (z 73..76), a step down with sleepers, amber edges, a train on each track.
  for (let x = 58; x <= 91; x++) {
    for (let z = 73; z <= 76; z++) {
      twin(g, x, U - 1, z, x % 2 === 0 ? Block.SprucePlanks : Block.Gravel);
      twin(g, x, U, z, Block.Air);
    }
    twin(g, x, U, 72, Block.NeonAmber);
  }
  for (let x = 62; x <= 79; x++) {
    for (const z of [73, 74]) {
      twin(g, x, U, z, Block.ContainerBlue);
      twin(g, x, U + 1, z, x === 79 ? Block.Lamp : x % 3 === 1 ? Block.LitWindow : Block.ContainerBlue);
      twin(g, x, U + 2, z, Block.ContainerBlue);
    }
  }
  // Pillars and benches on the platforms; signs in cyan neon.
  for (const x of [64, 70, 79, 85]) for (const z of [67, 82]) for (let y = U + 1; y <= U + 4; y++) twin(g, x, y, z, Block.Concrete);
  for (let x = 66; x <= 68; x++) twin(g, x, U + 1, 64, Block.SprucePlanks);
  for (let x = 66; x <= 73; x++) twin(g, x, U + 3, 63, Block.NeonCyan);
  // Tunnel 1: a stair down at the west side of Station Square, then south under the night market.
  descent(g, 57, 23, G, 0, 1, 8, 3, Block.WhiteTile);
  for (let z = 32; z <= 63; z++) {
    for (let x = 56; x <= 60; x++) {
      const wall = x === 56 || x === 60;
      for (let y = U; y <= U + 4; y++) twin(g, x, y, z, wall || y === U + 4 ? (z === 63 && !wall && y < U + 4 ? Block.Air : Block.WhiteTile) : y === U ? Block.WhiteTile : Block.Air);
      if (!wall && x === 58 && z % 7 === 0) twin(g, x, U + 4, z, Block.Lamp);
    }
  }
  // Tunnel 2: a stair down in the Park, then east to the concourse (the stair is cut after, through the wall).
  for (let x = 43; x <= 57; x++) {
    for (let z = 62; z <= 66; z++) {
      const wall = z === 62 || z === 66;
      if (x >= 56 && z >= 63 && z <= 65) {
        for (let y = U + 1; y <= U + 3; y++) twin(g, x, y, z, Block.Air);
        twin(g, x, U, z, Block.WhiteTile);
        continue;
      }
      if (x === 43 && !wall) {
        for (let y = U; y <= U + 4; y++) twin(g, x, y, z, Block.WhiteTile);
        continue;
      }
      for (let y = U; y <= U + 4; y++) twin(g, x, y, z, wall || y === U + 4 || y === U ? Block.WhiteTile : Block.Air);
      if (!wall && z === 64 && x % 6 === 2) twin(g, x, U + 4, z, Block.Lamp);
    }
  }
  descent(g, 44, 54, G, 0, 1, 8, 3, Block.WhiteTile);
  // The stairwells' walls are tiled too, where they cut through dirt and rock.
  for (let z = 22; z <= 63; z++) {
    for (let x = 42; x <= 61; x++) {
      for (let y = U; y <= G; y++) {
        if (w.get(x, y, z) !== Block.Air) continue;
        if (!((x >= 57 && x <= 59 && z >= 23 && z <= 31) || (x >= 44 && x <= 46 && z >= 54 && z <= 62))) continue;
        for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [0, 0]] as const) {
          const b = w.get(x + dx, y + (dx || dz ? 0 : -1), z + dz);
          if (b === Block.Stone || b === Block.Dirt || b === Block.Gravel || (b === Block.Concrete && y < G - 1)) twin(g, x + dx, y + (dx || dz ? 0 : -1), z + dz, Block.WhiteTile);
        }
      }
    }
  }

  // ---- the edge of the city: a steel rail all round, except where the docks' basin runs out
  for (let z = 0; z < C; z++) {
    for (let x = 0; x < S; x++) {
      if (!inCity(x, z) || inBasin(x, z)) continue;
      const edge = !inCity(x + 1, z) || !inCity(x - 1, z) || !inCity(x, z + 1) || !inCity(x, z - 1);
      if (edge) twin(g, x, G + 1, z, Block.Metal);
    }
  }

  // ---- Station Square: the station hall (glass front, roof with a billboard), a neon ring, pylons, planters
  for (let x = 60; x <= 89; x++) {
    for (let z = 11; z <= 17; z++) {
      const edge = x === 60 || x === 89 || z === 11 || z === 17;
      twin(g, x, G, z, edge ? Block.Concrete : (x + z) % 2 === 0 ? Block.WhiteTile : Block.Polished);
      for (let y = G + 1; y <= G + 5; y++) {
        if (!edge) twin(g, x, y, z, Block.Air);
        else if (z === 17 && x % 5 !== 0 && y <= G + 4) twin(g, x, y, z, y === G + 4 ? Block.LitWindow : Block.Glass);
        else twin(g, x, y, z, Block.Concrete);
      }
      twin(g, x, G + 6, z, edge ? Block.Metal : Block.Concrete);
    }
  }
  for (const x0 of [66, 73, 81]) doorway(g, x0, 17, 1, 0, x0 === 73 ? 4 : 3);
  for (const x of [64, 70, 79, 85]) twin(g, x, G + 6, 14, Block.Lamp);
  // Ticket gates and a timetable board inside.
  for (let x = 62; x <= 87; x += 3) twin(g, x, G + 1, 14, Block.Metal);
  for (let x = 70; x <= 79; x++) twin(g, x, G + 4, 12, x % 2 === 0 ? Block.NeonAmber : Block.Metal);
  // Stairs up the outside of both end walls to the roof.
  stairs(g, 90, 17, G, 0, -1, 6, 2, Block.Metal);
  stairs(g, 58, 17, G, 0, -1, 6, 2, Block.Metal);
  // The billboard on the roof: a cyan frame with a pink and amber skyline, on steel legs.
  const SIGN = ['CCCCCCCCCCCCCCCCCCCCCC', 'C...A.....P.....A....C', 'C..AAA...PPP...AAA...C', 'C.AAAAA.PPPPP.AAAAA..C', 'CPPPPPPPPPPPPPPPPPPPPC', 'CCCCCCCCCCCCCCCCCCCCCC'];
  for (const [row, line] of SIGN.entries()) {
    for (let i = 0; i < 22; i++) {
      const ch = line[i];
      twin(g, 64 + i, G + 14 - row, 12, ch === 'C' ? Block.NeonCyan : ch === 'A' ? Block.NeonAmber : ch === 'P' ? Block.NeonPink : Block.Metal);
    }
  }
  for (const x of [67, 82]) for (let y = G + 7; y <= G + 8; y++) twin(g, x, y, 12, Block.Metal);
  // The square: polished paving round a ring of neon, the spawn in the middle.
  for (let z = 18; z <= 31; z++) {
    for (let x = 61; x <= 88; x++) {
      const r = Math.hypot(x + 0.5 - C, z + 0.5 - 22);
      twin(g, x, G, z, r < 1.6 ? Block.ChiseledBricks : r < 5 ? Block.Polished : r < 6 ? Block.NeonCyan : (x + z) % 2 === 0 ? Block.Sidewalk : Block.Polished);
    }
  }
  for (const x of [66, 83]) {
    for (let y = G + 1; y <= G + 6; y++) twin(g, x, y, 22, y === G + 6 ? Block.NeonPink : Block.Metal);
  }
  for (const [x0, z0] of [[62, 26], [84, 26]] as const) {
    box(g, x0, G + 1, z0, x0 + 2, G + 1, z0 + 2, Block.Concrete);
    twin(g, x0 + 1, G + 1, z0 + 1, Block.Grass);
    decorate(g, x0 + 1, G + 2, z0 + 1, Block.OakLog);
    decorate(g, x0 + 1, G + 3, z0 + 1, Block.OakLeaves);
    for (const [dx, dz] of [[0, 1], [2, 1], [1, 0], [1, 2]] as const) decorate(g, x0 + dx, G + 3, z0 + dz, Block.OakLeaves);
    decorate(g, x0 + 1, G + 4, z0 + 1, Block.OakLeaves);
  }
  for (const x of [69, 80]) for (let i = 0; i < 2; i++) twin(g, x + i, G + 1, 30, Block.SprucePlanks);
  // The subway sign and rail round the stair down.
  for (let z = 22; z <= 27; z++) for (const x of [56, 60]) twin(g, x, G + 1, z, Block.Metal);
  for (let x = 56; x <= 60; x++) twin(g, x, G + 1, 22, Block.Metal);
  for (let y = G + 2; y <= G + 4; y++) twin(g, 56, y, 22, Block.Metal);
  twin(g, 56, G + 5, 22, Block.NeonCyan);
  doorway(g, 57, 22, 1, 0, 3, G + 1, 1);

  // ---- Downtown: the glass tower, the brick block, a sky bridge between them, the hotel
  building(g, 24, 16, 35, 29, 5, Block.Concrete, 1110, 0.45);
  doorway(g, 35, 24, 0, 1, 2);
  doorway(g, 29, 29, 1, 0, 3);
  building(g, 40, 14, 50, 25, 3, Block.RedBrick, 1111, 0.5);
  doorway(g, 44, 25, 1, 0, 3);
  doorway(g, 50, 18, 0, 1, 2);
  // The sky bridge at the third floor (G + 8): a steel deck with glass sides and a roof, across the alley.
  for (let x = 35; x <= 40; x++) {
    for (const z of [21, 22]) {
      twin(g, x, G + 8, z, x === 35 || x === 40 ? Block.Concrete : Block.Metal);
      for (let y = G + 9; y <= G + 10; y++) twin(g, x, y, z, Block.Air);
      twin(g, x, G + 11, z, Block.Metal);
    }
    for (const z of [20, 23]) {
      twin(g, x, G + 8, z, Block.Metal);
      for (let y = G + 9; y <= G + 10; y++) twin(g, x, y, z, x === 35 || x === 40 ? twinWall(x) : Block.Glass);
      twin(g, x, G + 11, z, Block.NeonCyan);
    }
  }
  for (const x of [34, 41]) for (const z of [21, 22]) for (let y = G + 9; y <= G + 10; y++) twin(g, x, y, z, Block.Air);
  for (const x of [37, 38]) twin(g, x, G + 11, 21, Block.Lamp);
  // A neon crown on the tower, a water tank and a neon sign on the brick block.
  for (let x = 24; x <= 35; x++) for (const z of [16, 29]) twin(g, x, G + 21, z, Block.NeonPink);
  for (let z = 16; z <= 29; z++) for (const x of [24, 35]) twin(g, x, G + 21, z, Block.NeonPink);
  for (let x = 30; x <= 32; x++) for (let z = 20; z <= 22; z++) for (let y = G + 21; y <= G + 23; y++) twin(g, x, y, z, y === G + 21 && (x === 31 || z === 21) ? Block.Air : Block.SprucePlanks);
  for (let x = 44; x <= 48; x++) twin(g, x, G + 14, 15, x % 2 === 0 ? Block.NeonCyan : Block.NeonAmber);
  for (const x of [44, 48]) twin(g, x, G + 13, 15, Block.Metal);
  // The hotel: two storeys, a roof terrace with a pool and loungers.
  building(g, 22, 40, 33, 50, 2, Block.Concrete, 1112, 0.6);
  doorway(g, 33, 44, 0, 1, 3);
  for (let x = 27; x <= 32; x++) for (let z = 45; z <= 49; z++) twin(g, x, G + 9, z, x === 27 || x === 32 || z === 45 || z === 49 ? Block.WhiteTile : Block.Water);
  for (const z of [42, 43]) twin(g, 30, G + 9, z, Block.SprucePlanks);
  for (let z = 40; z <= 50; z++) twin(g, 22, G + 10, z, z % 2 ? Block.NeonAmber : Block.Metal);
  // Street lamps down the side street.
  for (const z of [14, 28, 44, 58]) streetLamp(g, 56, z, -1, 0);

  // ---- the Market: two rows of shophouses across a lantern lane
  const AW = [Block.ContainerRed, Block.ContainerBlue, Block.NeonAmber, Block.ContainerRed];
  const NE = [Block.NeonPink, Block.NeonCyan, Block.NeonAmber, Block.NeonPink];
  for (const [i, x0] of [100, 107, 114].entries()) shophouse(g, x0, 11, 1, AW[i]!, NE[i]!, 1120 + i);
  for (const [i, x0] of [100, 107, 114, 121].entries()) shophouse(g, x0, 23, -1, AW[(i + 1) % 4]!, NE[(i + 2) % 4]!, 1124 + i);
  // The lane: lanterns hung on cables across it, crates and a noodle cart.
  for (let x = 100; x <= 127; x++) for (let z = 20; z <= 21; z++) twin(g, x, G, z, (x + z) % 3 === 0 ? Block.Polished : Block.Sidewalk);
  for (const x of [103, 110, 117]) {
    for (let z = 19; z <= 22; z++) twin(g, x, G + 7, z, Block.Metal);
    twin(g, x, G + 6, 20, Block.NeonAmber);
    twin(g, x, G + 6, 21, Block.Lamp);
  }
  box(g, 124, G + 1, 19, 125, G + 1, 19, Block.SprucePlanks);
  twin(g, 124, G + 2, 19, Block.SprucePlanks);
  for (const z of [31, 32]) for (let x = 100; x <= 102; x++) twin(g, x, G + 1, z, z === 31 ? Block.Metal : Block.NeonCyan);
  for (const z of [13, 27]) streetLamp(g, 99, z, -1, 0);

  // ---- the Docks: the basin (open to the void), the ship, the gantry crane, containers, steps out of the water
  for (let x = 116; x <= 132; x++) {
    for (let z = 42; z <= 62; z++) {
      if (!inCity(x, z)) continue;
      const wall = x === 116 || z === 42 || z === 62;
      for (let y = DOCK_BED; y <= G + 1; y++) {
        if (wall) twin(g, x, y, z, y <= G ? Block.Concrete : Block.Metal);
        else twin(g, x, y, z, y === DOCK_BED ? Block.Gravel : y <= DOCK_WATER ? Block.Water : Block.Air);
      }
    }
  }
  for (let z = 43; z <= 61; z++) waterColumn(g, 133, z, DOCK_WATER, DOCK_WATER - 24);
  // The quay: concrete with a yellow edge (amber neon), bollards.
  for (let x = 100; x <= 115; x++) for (let z = 40; z <= 64; z++) twin(g, x, G, z, x === 115 ? Block.NeonAmber : Block.Concrete);
  for (const z of [44, 50, 56, 60]) twin(g, 114, G + 1, z, Block.Metal);
  // Steps out of the water at both ends of the quay wall.
  for (const z of [44, 59]) stairs(g, 119, z, DOCK_BED, -1, 0, 3, 2, Block.Concrete);
  for (const z of [44, 45, 59, 60]) twin(g, 116, G + 1, z, Block.Air);
  // The cargo ship: a red hull, a plank deck level with the quay, containers forward, a bridge house aft.
  for (let x = 121; x <= 128; x++) {
    for (let z = 45; z <= 60; z++) {
      const bow = z <= 46 && (x === 121 || x === 128);
      if (bow) continue;
      const side = x === 121 || x === 128 || z === 45 || z === 60;
      for (let y = DOCK_BED + 1; y < G; y++) twin(g, x, y, z, y >= DOCK_WATER - 1 && side ? Block.ContainerRed : Block.Metal);
      twin(g, x, G, z, side ? Block.ContainerRed : Block.SprucePlanks);
      if (side && (x + z) % 2 === 0) twin(g, x, G + 1, z, Block.Metal);
    }
  }
  container(g, 122, 48, 124, 52, G + 1, Block.ContainerBlue);
  container(g, 125, 48, 127, 51, G + 1, Block.ContainerRed);
  container(g, 122, 49, 124, 51, G + 3, Block.ContainerRed);
  for (let x = 122; x <= 127; x++) {
    for (let z = 56; z <= 59; z++) {
      const e = x === 122 || x === 127 || z === 56 || z === 59;
      for (let y = G + 1; y <= G + 4; y++) twin(g, x, y, z, !e ? Block.Air : y === G + 3 ? Block.LitWindow : Block.WhiteTile);
      twin(g, x, G + 5, z, Block.Metal);
    }
  }
  doorway(g, 124, 56, 1, 0, 2, G + 1, 2);
  for (let y = G + 6; y <= G + 9; y++) twin(g, 126, y, 58, y === G + 9 ? Block.Lamp : Block.Metal);
  // The gangway from the quay to the deck.
  for (let x = 116; x <= 121; x++) for (const z of [53, 54]) {
    twin(g, x, G, z, Block.SprucePlanks);
    twin(g, x, G + 1, z, Block.Air);
  }
  for (let x = 117; x <= 120; x++) for (const z of [52, 55]) for (const y of [G, G + 1]) twin(g, x, y, z, Block.Metal);
  // The gantry crane over the quay: four legs, beams along the top, a cab and a hook.
  for (const [x, z] of [[102, 43], [112, 43], [102, 61], [112, 61]] as const) for (let y = G + 1; y <= G + 13; y++) twin(g, x, y, z, y % 4 === 0 ? Block.NeonAmber : Block.Metal);
  for (let z = 43; z <= 61; z++) for (const x of [102, 112]) twin(g, x, G + 14, z, Block.Metal);
  for (let x = 102; x <= 112; x++) for (const z of [43, 52, 61]) twin(g, x, G + 14, z, Block.Metal);
  box(g, 106, G + 12, 51, 108, G + 13, 53, Block.ContainerBlue);
  twin(g, 107, G + 12, 52, Block.LitWindow);
  for (let y = G + 6; y <= G + 11; y++) twin(g, 107, y, 52, Block.Metal);
  // Containers stacked on the quay, with crates as steps up.
  container(g, 101, 45, 104, 49, G + 1, Block.ContainerRed);
  container(g, 101, 45, 104, 47, G + 3, Block.ContainerBlue);
  container(g, 107, 55, 110, 59, G + 1, Block.ContainerBlue);
  container(g, 108, 55, 110, 59, G + 3, Block.ContainerRed);
  container(g, 101, 54, 103, 59, G + 1, Block.ContainerRed);
  container(g, 107, 40, 111, 42, G + 1, Block.ContainerBlue);
  for (const [x, z, h] of [[105, 48, 1], [105, 49, 2], [106, 58, 1], [106, 57, 2], [104, 60, 1]] as const) for (let y = G + 1; y <= G + h; y++) twin(g, x, y, z, Block.SprucePlanks);
  // A dock office with lit windows, and floodlights.
  for (let x = 100; x <= 104; x++) {
    for (let z = 38; z <= 41; z++) {
      const e = x === 100 || x === 104 || z === 38 || z === 41;
      for (let y = G + 1; y <= G + 3; y++) twin(g, x, y, z, !e ? Block.Air : y === G + 2 && x % 2 ? Block.LitWindow : Block.Metal);
      twin(g, x, G + 4, z, Block.Concrete);
    }
  }
  doorway(g, 102, 41, 1, 0, 1, G + 1, 2);
  for (const [x, z] of [[99, 52], [113, 38]] as const) {
    for (let y = G + 1; y <= G + 6; y++) twin(g, x, y, z, Block.Metal);
    twin(g, x, G + 7, z, Block.Lamp);
  }

  // ---- the Park: grass, cherry trees, a pond with a footbridge, a bandstand, hedges, lamps, benches
  for (let x = 17; x <= 49; x++) {
    for (let z = 38; z <= 65; z++) {
      if (!inCity(x, z)) continue;
      if (x >= 21 && x <= 34 && z >= 39 && z <= 51) continue;
      if (x >= 43 && x <= 47 && z >= 53 && z <= 62) continue;
      const pathway = Math.abs(x - 37) <= 1 || Math.abs(z - 56) <= 1;
      twin(g, x, G, z, pathway ? Block.Path : vnoise(x, z, 6, 1130) > 0.7 ? Block.Moss : Block.Grass);
    }
  }
  pond(g, 42.5, 44.5, 3.6, G, 2, Block.Polished, 1131);
  for (let x = 38; x <= 47; x++) {
    twin(g, x, G + 1, 44, Block.SprucePlanks);
    twin(g, x, G + 1, 45, Block.SprucePlanks);
    for (let k = 2; k <= 3; k++) for (const z of [44, 45]) twin(g, x, G + k, z, Block.Air);
  }
  for (const x of [38, 47]) for (const z of [43, 46]) twin(g, x, G + 2, z, Block.Metal);
  // The bandstand: an octagon of posts, a raised floor, a roof with a lamp.
  for (let x = 23; x <= 31; x++) {
    for (let z = 55; z <= 63; z++) {
      const r = Math.hypot(x + 0.5 - 27.5, z + 0.5 - 59.5);
      if (r > 4.6) continue;
      twin(g, x, G + 1, z, Block.Polished);
      if (r > 3.6 && (x + z) % 3 === 0) for (let y = G + 2; y <= G + 4; y++) twin(g, x, y, z, Block.Metal);
      twin(g, x, G + 5, z, r > 3.6 ? Block.NeonPink : Block.Metal);
      if (r < 2.4) twin(g, x, G + 6, z, Block.Metal);
    }
  }
  twin(g, 27, G + 4, 59, Block.Lamp);
  for (const [x, z, h] of [[19, 42, 5], [35, 60, 6], [46, 39, 4], [39, 64, 5], [48, 51, 5]] as const) cherryTree(g, x, G + 1, z, h, 1132 + x);
  for (const [x, z] of [[36, 41], [19, 53], [48, 59], [32, 53], [20, 61], [19, 64]] as const) bush(g, x, G + 1, z, Block.OakLeaves, 1140 + z);
  for (const [x, z] of [[35, 39], [35, 50], [35, 63], [22, 54], [49, 56]] as const) lampPost(g, x, z);
  for (const [x, z] of [[39, 52], [39, 53]] as const) twin(g, x, G + 1, z, Block.SprucePlanks);
  // The park's subway stair: a steel rail round it and a cyan sign.
  for (let z = 53; z <= 57; z++) for (const x of [43, 47]) twin(g, x, G + 1, z, Block.Metal);
  for (let x = 43; x <= 47; x++) twin(g, x, G + 1, 53, Block.Metal);
  doorway(g, 44, 53, 1, 0, 3, G + 1, 1);
  twin(g, 43, G + 2, 53, Block.Metal);
  twin(g, 43, G + 3, 53, Block.NeonCyan);

  // ---- the night market (west of the avenue): stalls in two rows under awnings, tables, lanterns
  for (let x = 56; x <= 68; x++) for (let z = 38; z <= 62; z++) twin(g, x, G, z, (x + z) % 2 === 0 ? Block.Polished : Block.Sidewalk);
  for (const [i, [x, z]] of ([[57, 39], [57, 44], [57, 49], [57, 54], [65, 41], [65, 46], [65, 51], [65, 56]] as const).entries()) stall(g, x, z, i % 2 ? Block.ContainerBlue : Block.ContainerRed);
  for (const [x, z] of [[62, 42], [62, 50], [61, 58]] as const) {
    twin(g, x, G + 1, z, Block.SprucePlanks);
    twin(g, x + 1, G + 1, z, Block.SprucePlanks);
  }
  for (const z of [40, 47, 54, 61]) {
    for (let x = 60; x <= 64; x++) twin(g, x, G + 6, z, Block.Metal);
    twin(g, 62, G + 5, z, Block.Lamp);
    for (let y = G + 1; y <= G + 5; y++) for (const x of [59, 65]) if (w.get(x, y, z) === Block.Air) twin(g, x, y, z, Block.Metal);
    twin(g, 59, G + 6, z, Block.Metal);
    twin(g, 65, G + 6, z, Block.Metal);
  }
  for (const z of [40, 52, 64]) streetLamp(g, 70, z, 1, 0);

  // ---- the club (east of the avenue): two storeys, a marquee, a glowing dance floor, a bar, a stair to the roof
  building(g, 81, 40, 92, 62, 2, Block.Concrete, 1150, 0.25);
  doorway(g, 81, 49, 0, 1, 4);
  for (let x = 84; x <= 90; x++) {
    for (let z = 47; z <= 59; z++) twin(g, x, G, z, (x + z) % 2 === 0 ? ((x >> 1) + (z >> 1)) % 2 === 0 ? Block.NeonPink : Block.NeonCyan : Block.Metal);
  }
  for (let z = 44; z <= 50; z++) twin(g, 91, G + 1, z, Block.Metal);
  twin(g, 91, G + 2, 47, Block.NeonAmber);
  box(g, 86, G + 1, 60, 88, G + 1, 61, Block.SprucePlanks);
  // The marquee over the door: a frame of lights standing out over the pavement.
  for (let z = 46; z <= 55; z++) {
    twin(g, 80, G + 4, z, Block.Metal);
    twin(g, 80, G + 5, z, z === 46 || z === 55 ? Block.NeonPink : Block.NeonAmber);
    twin(g, 79, G + 4, z, Block.Lamp);
  }
  for (let z = 46; z <= 55; z++) for (let y = G + 6; y <= G + 7; y++) twin(g, 81, y, z, z % 3 === 0 ? Block.NeonPink : Block.NeonCyan);
  for (const z of [40, 60]) streetLamp(g, 79, z, -1, 0);

  // ---- the Boulevard: buses, cars, shelters, barriers and planters for cover
  bus(g, 30, 70);
  bus(g, 104, 67);
  car(g, 58, 68, Block.ContainerBlue, true);
  car(g, 86, 71, Block.ContainerRed, true);
  car(g, 45, 67, Block.Metal, true);
  for (const [x, z] of [[26, 67], [96, 67]] as const) {
    for (let i = 0; i <= 4; i++) {
      twin(g, x + i, G + 4, z, Block.Glass);
      twin(g, x + i, G + 4, z + 1, Block.NeonCyan);
    }
    for (const xx of [x, x + 4]) for (let y = G + 1; y <= G + 3; y++) twin(g, xx, y, z, Block.Metal);
    for (let i = 1; i <= 3; i++) twin(g, x + i, G + 1, z, Block.SprucePlanks);
  }
  for (const x of [52, 53, 54, 66, 67, 68, 112, 113, 114]) twin(g, x, G + 1, 72, Block.Concrete);
  for (const [x, z] of [[44, 72], [80, 72], [125, 70]] as const) {
    box(g, x, G + 1, z, x + 1, G + 1, z + 1, Block.Concrete);
    decorate(g, x, G + 2, z, Block.OakLeaves);
    decorate(g, x + 1, G + 2, z + 1, Block.OakLeaves);
  }

  // ---- the elevated railway over the Boulevard: pillars, a deck with two tracks, stairs at both ends, two trains
  for (const x0 of [26, 38, 50, 62, 86, 98, 110, 122]) for (let x = x0; x <= x0 + 1; x++) for (const z of [74, 75]) for (let y = G + 1; y < RAIL; y++) twin(g, x, y, z, Block.Concrete);
  for (let x = 20; x <= 129; x++) {
    for (let z = 71; z <= 78; z++) {
      const rail = z === 72 || z === 74 || z === 75 || z === 77;
      twin(g, x, RAIL, z, rail ? Block.Metal : Block.Concrete);
      if (z === 71 || z === 78) {
        twin(g, x, RAIL - 1, z, Block.NeonCyan);
        if (x % 2 === 0) twin(g, x, RAIL + 1, z, Block.Metal);
      }
    }
  }
  // Lamp posts along both edges of the deck.
  for (let x = 28; x <= 60; x += 12) for (const z of [71, 78]) {
    for (let y = RAIL + 1; y <= RAIL + 3; y++) twin(g, x, y, z, Block.Metal);
    twin(g, x, RAIL + 4, z, Block.Lamp);
  }
  for (let z = 71; z <= 78; z++) {
    twin(g, 20, RAIL + 1, z, Block.Metal);
    twin(g, 20, RAIL + 2, z, z === 72 || z === 77 ? Block.Lamp : Block.Metal);
  }
  stairs(g, 22, 64, G, 0, 1, 7, 3, Block.Concrete);
  for (let x = 22; x <= 24; x++) twin(g, x, RAIL + 1, 71, Block.Air);
  for (let x = 32; x <= 49; x++) {
    for (const z of [72, 73, 74]) {
      twin(g, x, RAIL + 1, z, Block.ContainerBlue);
      twin(g, x, RAIL + 2, z, x === 49 ? Block.Lamp : z !== 73 && x % 3 === 1 ? Block.LitWindow : Block.ContainerBlue);
      twin(g, x, RAIL + 3, z, Block.ContainerBlue);
    }
  }
  // The central station on the deck: wider platforms, a canopy on posts, benches, a sign, stairs down to the
  // Boulevard on each side.
  for (let x = 63; x <= 86; x++) {
    for (let z = 68; z <= 81; z++) {
      if (z >= 71 && z <= 78) continue;
      twin(g, x, RAIL, z, z === 70 || z === 79 ? Block.NeonAmber : Block.Concrete);
      twin(g, x, RAIL + 1, z, Block.Air);
    }
    twin(g, x, RAIL - 1, 68, Block.NeonCyan);
    twin(g, x, RAIL + 1, 68, x % 2 === 0 ? Block.Metal : Block.Air);
  }
  for (let x = 63; x <= 86; x++) for (const z of [71, 78]) twin(g, x, RAIL + 1, z, Block.Air);
  for (const x of [63, 74, 75, 86]) for (const z of [69, 80]) for (let y = RAIL + 1; y <= RAIL + 4; y++) twin(g, x, y, z, Block.Metal);
  for (let x = 63; x <= 86; x++) for (let z = 68; z <= 81; z++) twin(g, x, RAIL + 5, z, z === 68 || z === 81 || x === 63 || x === 86 ? Block.NeonCyan : Block.Metal);
  for (const x of [66, 72, 77, 83]) twin(g, x, RAIL + 5, 74, Block.Lamp);
  for (const x of [64, 65, 84, 85]) twin(g, x, RAIL + 1, 69, Block.SprucePlanks);
  for (let x = 70; x <= 79; x++) twin(g, x, RAIL + 4, 69, x % 2 === 0 ? Block.NeonAmber : Block.Metal);
  stairs(g, 66, 61, G, 0, 1, 7, 3, Block.Concrete);
  for (let x = 66; x <= 68; x++) twin(g, x, RAIL + 1, 68, Block.Air);

  // ---- street lamps and trees along the cross street
  for (const x of [22, 38, 62, 88, 108, 124]) if (inCity(x, 32)) streetLamp(g, x, 32, 0, 1);
  for (const x of [30, 46, 116]) {
    twin(g, x, G, 37, Block.Grass);
    decorate(g, x, G + 1, 37, Block.OakLog);
    decorate(g, x, G + 2, 37, Block.OakLog);
    for (const [dx, dz, dy] of [[0, 0, 3], [1, 0, 3], [-1, 0, 3], [0, 1, 3], [0, -1, 3], [0, 0, 4]] as const) decorate(g, x + dx, G + dy, 37 + dz, Block.OakLeaves);
  }

  return {
    id: 'neon_districts',
    name: 'Neon Districts',
    theme: 'Neon night city',
    world: w,
    // Moved in for 1v1 (owner 2026-12-17: "make the big maps usable for 1v1"): 56 apart, not 106. The places the
    // team modes' homes were built round are at z 22 and S - 22.
    spawns: [
      { x: C, y: G + 1, z: 47, yaw: 0 },
      { x: C, y: G + 1, z: S - 47, yaw: 180 },
    ],
    view: { x: C + 46, y: G + 36, z: -8, yaw: 34, pitch: 29 },
    skyTop: 0x05081a,
    skyHorizon: 0x2a1f4a,
    fog: 0x1c1838,
    voidY: G - 18,
    below: 'void',
    night: true,
    notes: {
      size: '150 x 150 blocks (the city 116 x 128; each half has Station Square, Downtown, the Market, the Docks, the Park, a night market and a club; the Boulevard, the railway over it and the subway under it run across the middle)',
      hazards: 'The void round the city (a steel rail along the edge) and where each docks\' basin pours off its side; the basin itself is two deep and does no damage, with steps out at both ends of the quay; falls from the railway and the roofs',
      features: 'Station Square round each spawn (a station hall with a roof and billboard, a neon ring, pylons, planters, a subway stair); Downtown (a five-storey glass tower and a brick block joined by a sky bridge, a hotel with a roof pool; stairs inside every building up to the roof); the Market (seven shophouses with open fronts, awnings and neon signs across a lantern lane); the Docks (a moored cargo ship with containers and a bridge house, a gantry crane, container stacks, an office); the Park (cherry trees, a pond with a footbridge, a bandstand, a subway stair); a night market of stalls; a club with a glowing dance floor; the Boulevard (buses, cars, shelters); the elevated railway with two trains and a central station; the subway concourse with a train, joined to Station Square and the Park',
    },
    backdrop: neonDistrictsScenery,
  };
}

/** The sky bridge's end walls are the towers' own walls: keep them solid. */
function twinWall(x: number): number {
  return x === 35 ? Block.Concrete : Block.RedBrick;
}

/** Lit towers all round the city, far out of reach: glass and lit windows, concrete or brick, a neon band or beacon. */
function neonDistrictsScenery(): Backdrop {
  const { g, done } = scenery(S, 100, HEIGHT);
  const towers: [number, number, number, number, number][] = [];
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI;
    const r = 118 + hash2(i, 0, 1201) * 30;
    const x = Math.round(C + Math.cos(a) * r * 0.92), z = Math.round(C - Math.sin(a) * r);
    const wd = 8 + Math.floor(hash2(i, 1, 1201) * 9), dp = 8 + Math.floor(hash2(i, 2, 1201) * 9);
    const h = G + 10 + Math.floor(hash2(i, 3, 1201) * 46);
    towers.push([x - (wd >> 1), z - (dp >> 1), wd, dp, Math.min(HEIGHT - 2, h)]);
  }
  for (const [i, [x0, z0, wd, dp, top]] of towers.entries()) {
    const brick = i % 4 === 1;
    const band = i % 3 === 0 ? Block.NeonPink : i % 3 === 1 ? Block.NeonCyan : Block.NeonAmber;
    for (let x = x0; x < x0 + wd; x++) {
      for (let z = z0; z < z0 + dp; z++) {
        const edge = x === x0 || x === x0 + wd - 1 || z === z0 || z === z0 + dp - 1;
        const corner = (x === x0 || x === x0 + wd - 1) && (z === z0 || z === z0 + dp - 1);
        for (let y = 2; y <= top; y++) {
          let b: number = brick ? Block.RedBrick : Block.Concrete;
          if (edge && !corner && y % 3 !== 0 && (x + z) % 2 === 0) b = hash2(x * 7 + y, z, 1202 + i) < 0.32 ? Block.LitWindow : Block.Glass;
          if (edge && y === top - 2 && i % 2 === 0) b = band;
          if (y === top) b = Block.Metal;
          g.set(x, y, z, b);
          g.set(S - 1 - x, y, S - 1 - z, b);
        }
      }
    }
    const bx = x0 + (wd >> 1), bz = z0 + (dp >> 1);
    g.set(bx, top + 1, bz, Block.NeonPink);
    g.set(S - 1 - bx, top + 1, S - 1 - bz, Block.NeonPink);
  }
  return done();
}
