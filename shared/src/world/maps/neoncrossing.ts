/**
 * Neon Crossing (neon night city), large size, 2026-12-09 (owner: "build multiple for each size"; the name and
 * theme are spec section 18's team map, playable in duels now).
 *
 * A 128 x 128 world: a city block floating in the night, 96 x 116, cut in two by a canal; spawns 92 apart.
 * Each half (the other half is its half-turn twin) has:
 * - a spawn plaza paved round a ring of cyan neon, between two pink neon pylons, a lit billboard behind it;
 * - a park on one side (trees, a fountain, a food kiosk), a metro entrance and a bus stop on the other;
 * - a cross street, then the avenue down to the canal, with street lamps, street trees, two abandoned cars and
 *   concrete barriers for cover;
 * - beside the avenue an arcade (two storeys and a roof, a stair inside to each) and a parking lot with a food
 *   truck; across the avenue a container yard with stacked containers, crate steps, floodlights and an office;
 * - a quay along the canal, three steps down from the street, with steps out of the water.
 * The canal (two deep, no damage) is crossed by the main road bridge and two arched footbridges with glowing
 * edges, and pours off both ends of the city into the void. Under it is the metro station (a stopped train on each
 * side of the middle), joined to each side's metro entrance by a stair and a tiled passage.
 * Far off round the city stand lit towers.
 */
import { Block, World, type Backdrop, type MapDef } from '../world.ts';
import { hash2 } from '../../util/rng.ts';
import { arena, bigTree, box, bush, cherryTree, descent, pond, scenery, stairs, tree, twin, vnoise, type Grid } from '../mapkit.ts';

const S = 128;
const HEIGHT = 96;
/** The street: players stand at G + 1. */
const G = 40;
const C = S / 2;
/** The quay's floor block, the water's top block and the canal bed: two deep, the quay three above the bed. */
const QUAY = G - 4;
const WATER = G - 5;
const BED = G - 7;
/** The metro's floor block: a hall three high under the canal bed. */
const METRO = G - 12;

/** Inside the city block (a rectangle with cut corners), on either half. */
function inCity(x: number, z: number): boolean {
  const ax = Math.abs(x + 0.5 - C), az = Math.abs(z + 0.5 - C);
  return ax <= 48 && az <= 58 && ax + az <= 98;
}

/** Under the metro (its stair, passage and hall, on either half): the city is kept deep enough to hold it. */
function metroZone(x: number, z: number): boolean {
  const one = (a: number, b: number) => (a >= 86 && a <= 92 && b >= 10 && b <= 58) || (a >= 27 && a <= 100 && b >= 56 && b <= 71);
  return one(x, z) || one(S - 1 - x, S - 1 - z);
}

/** A street lamp: a steel post five high with an arm, the lamp hanging two blocks out along (dx, dz). */
function streetLamp(g: Grid, x: number, z: number, dx: number, dz: number): void {
  for (let y = G + 1; y <= G + 5; y++) twin(g, x, y, z, Block.Metal);
  twin(g, x + dx, G + 5, z + dz, Block.Metal);
  twin(g, x + 2 * dx, G + 5, z + 2 * dz, Block.Lamp);
}

/** A small lamp post (parks, the plaza): a post three high with a lamp on top. */
function lampPost(g: Grid, x: number, z: number): void {
  for (let y = G + 1; y <= G + 3; y++) twin(g, x, y, z, Block.Metal);
  twin(g, x, G + 4, z, Block.Lamp);
}

/** An abandoned car, 2 wide and 4 long from (x, z) along +z: body, glass cabin, headlights at the front, red lights behind. */
function car(g: Grid, x: number, z: number, body: number): void {
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 2; j++) {
      twin(g, x + j, G + 1, z + i, i === 3 ? Block.Lamp : i === 0 ? Block.NeonPink : body);
      if (i === 1 || i === 2) twin(g, x + j, G + 2, z + i, Block.Glass);
    }
  }
}

/** A shipping container, two high, from (x0, z0) to (x1, z1), its floor at y. */
function container(g: Grid, x0: number, z0: number, x1: number, z1: number, y: number, b: number): void {
  box(g, x0, y, z0, x1, y + 1, z1, b);
}

export function neonCrossing(): MapDef {
  const w = new World(S, HEIGHT, S);
  const g = arena(w);

  // ---- the city block: pavement on top, concrete under it, then rubble and rock, ragged underneath
  for (let z = 0; z < C; z++) {
    for (let x = 0; x < S; x++) {
      if (!inCity(x, z)) continue;
      const d = Math.max(Math.abs(x + 0.5 - C) / 48, Math.abs(z + 0.5 - C) / 58);
      let depth = 10 + Math.round(14 * (1 - d ** 3) + (vnoise(x, z, 5, 701) - 0.5) * 6);
      if (hash2(x, z, 702) < 0.04) depth += 2 + Math.floor(hash2(x, z, 703) * 5);
      if (metroZone(x, z)) depth = Math.max(depth, 17);
      for (let y = G - depth; y < G; y++) {
        twin(g, x, y, z, y >= G - 2 ? Block.Concrete : y >= G - 5 ? (vnoise(x + y * 7, z, 3, 704) < 0.5 ? Block.Gravel : Block.Dirt) : Block.Stone);
      }
      twin(g, x, G, z, Block.Sidewalk);
    }
  }

  // ---- streets: the cross street, the avenue (centre line, crossing), the parking lot and the container yard
  for (let x = 16; x <= 111; x++) for (let z = 27; z <= 31; z++) if (inCity(x, z)) twin(g, x, G, z, Block.Asphalt);
  for (let z = 33; z <= 55; z++) {
    for (let x = 58; x <= 69; x++) twin(g, x, G, z, z <= 35 ? Block.Crosswalk : x === 63 || x === 64 ? Block.RoadLine : Block.Asphalt);
  }
  for (let z = 34; z <= 52; z++) for (let x = 45; x <= 53; x++) twin(g, x, G, z, Block.Asphalt);
  for (let z = 35; z <= 52; z++) for (let x = 76; x <= 108; x++) twin(g, x, G, z, Block.Asphalt);

  // ---- the canal: the quay (z 56..57), the water (58..69, two deep), the bed; open at both ends of the city
  for (let z = 56; z <= 63; z++) {
    for (let x = 16; x <= 111; x++) {
      if (!inCity(x, z)) continue;
      const quay = z <= 57;
      for (let y = quay ? QUAY + 1 : BED + 1; y <= G + 1; y++) twin(g, x, y, z, Block.Air);
      if (quay) {
        // A built canal wall: the quay is concrete down to the bed, and so is the street's face above it.
        for (let y = BED; y <= QUAY; y++) twin(g, x, y, z, Block.Concrete);
        if (z === 56) for (let y = QUAY + 1; y < G; y++) twin(g, x, y, 55, Block.Concrete);
      } else {
        twin(g, x, BED, z, Block.Gravel);
        for (let y = BED + 1; y <= WATER; y++) twin(g, x, y, z, Block.Water);
      }
    }
  }
  // The canal pours off both ends of the city.
  for (let z = 58; z <= 69; z++) for (let y = WATER; y >= WATER - 22; y--) twin(g, 15, y, z, Block.Water);
  // Steps out of the water onto the quay, and stairs from the quay up to the street.
  for (const x of [22, 46, 81, 105]) twin(g, x, WATER, 58, Block.Concrete);
  for (const [x0, dir] of [[36, 1], [91, -1]] as const) {
    for (let i = 0; i < 3; i++) for (const z of [56, 57]) for (let y = QUAY + 1; y <= G - 1 - i; y++) twin(g, x0 + dir * i, y, z, Block.Concrete);
  }

  // ---- the main road bridge (x 56..71), on three piers, a neon edge under each side, lamps at the middle
  for (let z = 56; z <= 63; z++) {
    for (let x = 56; x <= 71; x++) {
      twin(g, x, G, z, x <= 57 || x >= 70 ? Block.Sidewalk : x === 63 || x === 64 ? Block.RoadLine : Block.Asphalt);
      if (z >= 58) twin(g, x, G - 1, z, x === 56 || x === 71 ? Block.NeonCyan : Block.Concrete);
      else if (x === 56 || x === 71) twin(g, x, G - 1, z, Block.NeonCyan);
    }
    twin(g, 56, G + 1, z, Block.Metal);
    twin(g, 71, G + 1, z, Block.Metal);
  }
  for (const x0 of [58, 63, 68]) for (let z = 62; z <= 63; z++) for (let x = x0; x <= x0 + 1; x++) for (let y = BED; y <= G - 2; y++) twin(g, x, y, z, Block.Concrete);
  for (const x of [56, 71]) {
    for (let y = G + 2; y <= G + 5; y++) twin(g, x, y, 60, Block.Metal);
    twin(g, x, G + 6, 60, Block.Lamp);
  }

  // ---- the arched footbridges (x 26..28 and its twin), steel decks with glowing pink edges
  for (let z = 56; z <= 71; z++) {
    const y = G + 1 + Math.min(2, Math.floor((Math.min(z - 55, 72 - z) - 1) / 2));
    for (let x = 26; x <= 28; x++) {
      twin(g, x, y, z, Block.Metal);
      for (let k = 1; k <= 3; k++) twin(g, x, y + k, z, Block.Air);
    }
    for (const x of [25, 29]) {
      twin(g, x, y, z, Block.NeonPink);
      twin(g, x, y - 1, z, Block.Metal);
      if (z % 3 === 0) twin(g, x, y + 1, z, Block.Metal);
    }
  }

  // ---- the edge of the city: a steel rail all round, except where the canal runs out
  for (let z = 0; z < C; z++) {
    for (let x = 0; x < S; x++) {
      if (!inCity(x, z) || (z >= 56 && z <= 71)) continue;
      const edge = !inCity(x + 1, z) || !inCity(x - 1, z) || !inCity(x, z + 1) || !inCity(x, z - 1);
      if (edge) twin(g, x, G + 1, z, Block.Metal);
    }
  }
  // The canal rail along the embankment, open at the footbridges, the quay stairs and the main bridge.
  for (let x = 17; x <= 110; x++) {
    if ((x >= 25 && x <= 29) || (x >= 35 && x <= 37) || (x >= 56 && x <= 71) || (x >= 90 && x <= 92) || (x >= 98 && x <= 102)) continue;
    twin(g, x, G + 1, 55, Block.Metal);
  }

  // ---- spawn plaza A: a ring of cyan neon in the paving, two pink neon pylons, a billboard behind
  for (let z = 10; z <= 25; z++) {
    for (let x = 52; x <= 75; x++) {
      const r = Math.hypot(x + 0.5 - C, z + 0.5 - 18);
      if (r < 1.6) twin(g, x, G, z, Block.ChiseledBricks);
      else if (r < 5) twin(g, x, G, z, Block.Polished);
      else if (r < 6) twin(g, x, G, z, Block.NeonCyan);
    }
  }
  for (const [x0, face] of [[55, 56], [71, 71]] as const) {
    for (let x = x0; x <= x0 + 1; x++) {
      for (let z = 14; z <= 15; z++) {
        for (let y = G + 1; y <= G + 8; y++) twin(g, x, y, z, x === face && y >= G + 2 && y <= G + 7 ? Block.NeonPink : Block.Concrete);
        twin(g, x, G + 9, z, Block.Metal);
      }
    }
  }
  // The billboard: a retro sunset in neon (amber sun, a pink band through it) in a cyan frame, on two steel legs.
  const SIGN = ['CCCCCCCCCCCCCCCCCCCC', 'C.......AAAA.......C', 'C.....AAAAAAAA.....C', 'CPPPPPPPPPPPPPPPPPPC', 'C....AAAAAAAAAA....C', 'CCCCCCCCCCCCCCCCCCCC'];
  for (const [row, line] of SIGN.entries()) {
    for (let i = 0; i < 20; i++) {
      const ch = line[i];
      twin(g, 54 + i, G + 11 - row, 8, ch === 'C' ? Block.NeonCyan : ch === 'A' ? Block.NeonAmber : ch === 'P' ? Block.NeonPink : Block.Metal);
    }
  }
  for (const x of [57, 70]) for (let y = G + 1; y <= G + 5; y++) twin(g, x, y, 8, Block.Metal);
  for (const [x, z] of [[53, 11], [74, 11], [53, 24], [74, 24]] as const) {
    twin(g, x, G, z, Block.Grass);
    bush(g, x, G + 1, z, Block.OakLeaves, 710 + x + z);
  }

  // ---- the park: grass, a path round a fountain, trees, a hedge, lamps, benches and a food kiosk
  for (let z = 8; z <= 25; z++) {
    for (let x = 17; x <= 50; x++) {
      if (!inCity(x, z) || w.get(x, G + 1, z) === Block.Metal) continue;
      const r = Math.hypot(x + 0.5 - 34, (z + 0.5 - 17) * 1.15);
      const spoke = (z >= 17 && z <= 18 && x >= 40) || (x >= 34 && x <= 35 && z >= 22);
      twin(g, x, G, z, (r >= 5.6 && r < 7.2) || (spoke && r >= 5.6) ? Block.Path : Block.Grass);
    }
  }
  pond(g, 34.5, 17.5, 3.2, G, 2, Block.Polished, 711);
  for (let y = G - 1; y <= G + 2; y++) twin(g, 34, y, 17, Block.Polished);
  twin(g, 34, G + 3, 17, Block.Water);
  cherryTree(g, 23, G + 1, 12, 5, 712);
  bigTree(g, 45, G + 1, 22, 5, Block.OakLog, Block.OakLeaves, 3, 713);
  tree(g, 21, G + 1, 21, 5, Block.BirchLog, Block.BirchLeaves, 714);
  tree(g, 28, G + 1, 10, 4, Block.OakLog, Block.OakLeaves, 715);
  for (let x = 18; x <= 50; x++) if (x < 33 || x > 36) if (w.get(x, G, 25) === Block.Grass && w.get(x, G + 1, 25) === Block.Air) twin(g, x, G + 1, 25, Block.OakLeaves);
  for (const [x, z] of [[29, 13], [40, 22], [41, 12]] as const) lampPost(g, x, z);
  for (let x = 30; x <= 32; x++) twin(g, x, G + 1, 22, Block.SprucePlanks);
  for (let z = 13; z <= 15; z++) twin(g, 25, G + 1, z, Block.SprucePlanks);
  // The kiosk: a brick back, a counter in front, a steel roof whose front edge is an amber sign.
  for (let x = 44; x <= 48; x++) {
    for (let z = 9; z <= 12; z++) twin(g, x, G, z, Block.Sidewalk);
    for (let y = G + 1; y <= G + 3; y++) twin(g, x, y, 9, Block.RedBrick);
    twin(g, x, G + 1, 12, Block.SprucePlanks);
  }
  for (const x of [44, 48]) for (let z = 10; z <= 11; z++) for (let y = G + 1; y <= G + 3; y++) twin(g, x, y, z, Block.RedBrick);
  for (let x = 43; x <= 49; x++) for (let z = 9; z <= 13; z++) twin(g, x, G + 4, z, z === 13 && x >= 44 && x <= 48 ? Block.NeonAmber : Block.Metal);

  // ---- the metro entrance (its stair goes down under the street), a bus stop, vending machines, a street tree
  descent(g, 88, 13, G, 0, 1, G - METRO, 3, Block.Concrete);
  for (let z = 13; z <= 16; z++) for (const x of [87, 91]) twin(g, x, G + 1, z, Block.Metal);
  for (let x = 87; x <= 91; x++) twin(g, x, G + 1, 17, Block.Metal);
  for (const [x, z] of [[87, 12], [91, 12], [87, 17], [91, 17]] as const) for (let y = G + 1; y <= G + 3; y++) twin(g, x, y, z, Block.Metal);
  for (let x = 87; x <= 91; x++) for (let z = 12; z <= 17; z++) twin(g, x, G + 4, z, z === 12 ? Block.NeonCyan : Block.Glass);
  for (let x = 98; x <= 103; x++) {
    for (let y = G + 1; y <= G + 2; y++) twin(g, x, y, 22, Block.Glass);
    for (let z = 22; z <= 24; z++) twin(g, x, G + 3, z, Block.Metal);
    if (x >= 99 && x <= 102) twin(g, x, G + 1, 23, Block.SprucePlanks);
  }
  for (let z = 22; z <= 23; z++) for (let y = G + 1; y <= G + 2; y++) twin(g, 97, y, z, Block.NeonAmber);
  for (const x of [94, 95]) {
    twin(g, x, G + 1, 9, Block.Metal);
    twin(g, x, G + 2, 9, Block.NeonCyan);
  }
  twin(g, 82, G, 21, Block.Grass);
  tree(g, 82, G + 1, 21, 5, Block.OakLog, Block.OakLeaves, 716);
  twin(g, 106, G, 12, Block.Grass);
  bush(g, 106, G + 1, 12, Block.OakLeaves, 717);

  // ---- lamps along the cross street and the avenue, street trees, cars and barriers
  for (const x of [24, 40, 50, 78, 98]) streetLamp(g, x, 26, 0, 1);
  for (const z of [38, 46, 54]) streetLamp(g, 56, z, 1, 0);
  for (const z of [42, 50]) streetLamp(g, 71, z, -1, 0);
  for (const [x, z] of [[54, 42], [54, 50], [73, 38], [73, 46]] as const) {
    twin(g, x, G, z, Block.Grass);
    tree(g, x, G + 1, z, 5, Block.OakLog, Block.OakLeaves, 720 + z);
  }
  car(g, 59, 40, Block.ContainerBlue);
  car(g, 66, 47, Block.ContainerRed);
  for (const x0 of [59, 66]) for (let x = x0; x <= x0 + 2; x++) twin(g, x, G + 1, 53, Block.Concrete);

  // ---- the arcade: red brick, two storeys and a roof; a shop front on the avenue side, stairs inside to each floor
  const A = { x0: 22, z0: 36, x1: 42, z1: 52 };
  for (let x = A.x0; x <= A.x1; x++) {
    for (let z = A.z0; z <= A.z1; z++) {
      const edge = x === A.x0 || x === A.x1 || z === A.z0 || z === A.z1;
      twin(g, x, G, z, edge ? Block.Concrete : Block.Polished);
      for (let y = G + 1; y <= G + 11; y++) {
        if (y === G + 5 || y === G + 10) twin(g, x, y, z, Block.Concrete);
        else if (edge && y <= G + 9) twin(g, x, y, z, Block.RedBrick);
        else if (edge && y === G + 11) twin(g, x, y, z, Block.Concrete);
        else twin(g, x, y, z, Block.Air);
      }
    }
  }
  // Windows: glass on the ground floor, lit and dark offices upstairs.
  for (let x = A.x0; x <= A.x1; x++) {
    for (let z = A.z0; z <= A.z1; z++) {
      const edge = x === A.x0 || x === A.x1 || z === A.z0 || z === A.z1;
      const corner = (x === A.x0 || x === A.x1) && (z === A.z0 || z === A.z1);
      if (!edge || corner) continue;
      const along = x === A.x0 || x === A.x1 ? z : x;
      if (along % 4 === 0 || along % 4 === 1) {
        for (const y of [G + 2, G + 3]) twin(g, x, y, z, Block.Glass);
        for (const y of [G + 7, G + 8]) twin(g, x, y, z, hash2(along, x + z, 730) < 0.55 ? Block.LitWindow : Block.Glass);
      }
    }
  }
  // The shop front on the avenue side: open, two halves, a glass transom, a pink sign along the floor line.
  for (let z = 39; z <= 49; z++) {
    for (let y = G + 1; y <= G + 3; y++) twin(g, A.x1, y, z, z === 44 ? Block.RedBrick : Block.Air);
    twin(g, A.x1, G + 4, z, z === 44 ? Block.RedBrick : Block.Glass);
  }
  for (let z = 38; z <= 50; z++) twin(g, A.x1, G + 5, z, Block.NeonPink);
  // Doors: one onto the cross street, one onto the canal.
  for (const [x, z] of [[31, A.z0], [32, A.z0], [39, A.z1]] as const) for (let y = G + 1; y <= G + 2; y++) twin(g, x, y, z, Block.Air);
  // Inside: arcade cabinets, a prize counter, two pillars, lamps in the ceiling.
  for (const [i, x] of [26, 28, 30, 32, 34].entries()) {
    twin(g, x, G + 1, 51, Block.Metal);
    twin(g, x, G + 2, 51, i % 2 ? Block.NeonPink : Block.NeonCyan);
  }
  for (let x = 34; x <= 38; x++) twin(g, x, G + 1, 38, x === 34 ? Block.NeonAmber : Block.SprucePlanks);
  for (const [x, z] of [[29, 44], [35, 44]] as const) for (let y = G + 1; y <= G + 4; y++) twin(g, x, y, z, Block.Concrete);
  for (const [x, z] of [[27, 40], [33, 40], [33, 48], [39, 44]] as const) twin(g, x, G + 5, z, Block.Lamp);
  // Upstairs: desks, lamps in the roof.
  for (const [x, z] of [[27, 40], [28, 40], [27, 44], [28, 44], [33, 40], [34, 40], [33, 48], [34, 48]] as const) twin(g, x, G + 6, z, Block.SprucePlanks);
  for (const [x, z] of [[28, 42], [36, 40], [28, 48], [36, 48]] as const) twin(g, x, G + 10, z, Block.Lamp);
  // The stairs: ground floor up to the first floor along the west wall, first floor up to the roof along the east.
  stairs(g, 23, 50, G, 0, -1, 5, 2, Block.Concrete);
  stairs(g, 39, 38, G + 5, 0, 1, 5, 2, Block.Concrete);
  // On the roof: air conditioners, a water tank on legs, a blade sign over the avenue.
  for (const z0 of [40, 47]) box(g, 25, G + 11, z0, 26, G + 12, z0 + 1, Block.Metal);
  for (const [x, z] of [[31, 46], [33, 46], [31, 48], [33, 48]] as const) for (let y = G + 11; y <= G + 12; y++) twin(g, x, y, z, Block.Metal);
  box(g, 31, G + 13, 46, 33, G + 15, 48, Block.SprucePlanks);
  for (let z = 45; z <= 50; z++) {
    for (let y = G + 12; y <= G + 15; y++) {
      const rim = z === 45 || z === 50 || y === G + 12 || y === G + 15;
      twin(g, A.x1, y, z, rim ? Block.NeonPink : (y + z) % 2 ? Block.NeonAmber : Block.Metal);
    }
  }

  // ---- the parking lot: a food truck and a dumpster
  box(g, 47, G + 1, 39, 48, G + 1, 43, Block.ContainerRed);
  box(g, 47, G + 2, 39, 48, G + 2, 41, Block.ContainerRed);
  for (const x of [47, 48]) {
    twin(g, x, G + 2, 42, Block.Glass);
    twin(g, x, G + 1, 43, Block.Lamp);
    twin(g, x, G + 3, 40, Block.NeonAmber);
  }
  twin(g, 48, G + 2, 40, Block.LitWindow);
  box(g, 44, G + 1, 50, 45, G + 1, 51, Block.ContainerBlue);

  // ---- the container yard: a fence of posts, stacked containers with crate steps, floodlights, an office
  for (let z = 35; z <= 52; z += 3) for (let y = G + 1; y <= G + 2; y++) twin(g, 75, y, z, Block.Metal);
  container(g, 78, 37, 79, 41, G + 1, Block.ContainerRed);
  container(g, 78, 39, 79, 43, G + 3, Block.ContainerBlue);
  twin(g, 80, G + 1, 38, Block.SprucePlanks);
  twin(g, 78, G + 3, 38, Block.SprucePlanks);
  container(g, 84, 46, 88, 47, G + 1, Block.ContainerBlue);
  container(g, 94, 36, 95, 40, G + 1, Block.ContainerRed);
  container(g, 96, 36, 97, 40, G + 1, Block.ContainerBlue);
  container(g, 94, 36, 95, 40, G + 3, Block.ContainerRed);
  twin(g, 98, G + 1, 38, Block.SprucePlanks);
  twin(g, 96, G + 3, 38, Block.SprucePlanks);
  container(g, 100, 49, 104, 50, G + 1, Block.ContainerRed);
  for (const [x, z, h] of [[91, 50, 2], [92, 50, 1], [91, 51, 1], [86, 41, 1]] as const) for (let y = G + 1; y <= G + h; y++) twin(g, x, y, z, Block.SprucePlanks);
  for (const [x, z] of [[105, 36], [83, 52], [91, 43]] as const) {
    for (let y = G + 1; y <= G + 5; y++) twin(g, x, y, z, Block.Metal);
    twin(g, x, G + 6, z, Block.Lamp);
  }
  for (let x = 102; x <= 107; x++) {
    for (let z = 42; z <= 46; z++) {
      const edge = x === 102 || x === 107 || z === 42 || z === 46;
      for (let y = G + 1; y <= G + 3; y++) twin(g, x, y, z, edge ? Block.Metal : Block.Air);
      twin(g, x, G + 4, z, Block.Metal);
    }
  }
  for (let y = G + 1; y <= G + 2; y++) twin(g, 102, y, 44, Block.Air);
  for (const z of [43, 45]) twin(g, 102, G + 2, z, Block.LitWindow);
  twin(g, 106, G + 1, 44, Block.SprucePlanks);

  // ---- the metro: a tiled passage from the entrance stair to the station hall under the canal
  for (let z = 26; z <= 57; z++) {
    for (let x = 88; x <= 90; x++) {
      twin(g, x, METRO, z, Block.Polished);
      for (let y = METRO + 1; y <= METRO + 3; y++) twin(g, x, y, z, Block.Air);
      twin(g, x, METRO + 4, z, x === 89 && z % 8 === 2 ? Block.Lamp : Block.Concrete);
    }
  }
  for (let z = 58; z <= 63; z++) {
    for (let x = 30; x <= 97; x++) {
      // The track: a pit one deep down the middle (z 63..64), gravel with sleepers; a lit yellow edge each side.
      const pit = z === 63;
      if (pit) {
        twin(g, x, METRO - 1, z, x % 2 ? Block.Gravel : Block.SprucePlanks);
        twin(g, x, METRO, z, Block.Air);
      } else twin(g, x, METRO, z, z === 62 ? Block.NeonAmber : Block.Polished);
      for (let y = METRO + 1; y <= METRO + 3; y++) twin(g, x, y, z, Block.Air);
      twin(g, x, METRO + 4, z, z === 60 && x % 12 === 6 ? Block.Lamp : Block.Concrete);
    }
  }
  for (const x of [34, 42, 50, 58, 77, 85, 93]) for (let y = METRO + 1; y <= METRO + 3; y++) twin(g, x, y, 60, Block.Concrete);
  for (let x = 50; x <= 52; x++) twin(g, x, METRO + 1, 59, Block.SprucePlanks);
  // A stopped train on each side of the middle: blue cars with lit windows, a headlight at the front.
  for (let x = 40; x <= 55; x++) {
    for (const z of [63, 64]) {
      twin(g, x, METRO, z, Block.ContainerBlue);
      twin(g, x, METRO + 1, z, x === 40 ? Block.Lamp : x % 3 === 1 ? Block.LitWindow : Block.ContainerBlue);
      twin(g, x, METRO + 2, z, Block.ContainerBlue);
    }
  }
  // Tile every wall of the stair, the passage and the hall; cyan station signs on the hall's long walls.
  for (let z = 12; z <= 63; z++) {
    for (let x = 28; x <= 99; x++) {
      for (let y = METRO; y <= G; y++) {
        if (w.get(x, y, z) !== Block.Air || !metroZone(x, z)) continue;
        if (y > METRO + 3 && !(x >= 87 && x <= 91 && z <= 26)) continue;
        for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
          const b = w.get(x + dx, y, z + dz);
          if (b === Block.Stone || b === Block.Dirt || b === Block.Gravel || (b === Block.Concrete && y < G - 2)) twin(g, x + dx, y, z + dz, Block.WhiteTile);
        }
      }
    }
  }
  for (const x0 of [36, 66]) for (let x = x0; x <= x0 + 6; x++) twin(g, x, METRO + 3, 57, Block.NeonCyan);
  // Lights at the metro entrance: one under the canopy, two in the stairwell walls.
  twin(g, 89, G + 4, 14, Block.Lamp);
  twin(g, 87, G - 4, 19, Block.Lamp);
  twin(g, 91, G - 8, 23, Block.Lamp);

  return {
    id: 'neon_crossing',
    name: 'Neon Crossing',
    theme: 'Neon night city',
    world: w,
    // Moved in for 1v1 (owner 2026-12-17: "make the big maps usable for 1v1"): 58 apart, not 92. The places the
    // team modes' homes were built round are at z 18 and S - 18.
    spawns: [
      { x: C, y: G + 1, z: 35, yaw: 0 },
      { x: C, y: G + 1, z: S - 35, yaw: 180 },
    ],
    view: { x: C + 30, y: G + 30, z: -6, yaw: 25, pitch: 28 },
    skyTop: 0x05081a,
    skyHorizon: 0x2a1f4a,
    fog: 0x1c1838,
    voidY: G - 22,
    below: 'void',
    night: true,
    notes: {
      size: '128 x 128 blocks (the city block 96 x 116; each half 96 x 50, the canal between them 16 wide)',
      hazards: 'The void round the city (a steel rail along the edge) and where the canal pours off both ends; the canal itself is two deep and does no damage, with steps out onto the quay',
      features: 'A spawn plaza on each side (neon ring, two pylons, a billboard); the avenue to the main bridge with lamps, trees, two cars and barriers; two arched footbridges; an arcade with two storeys and a roof (stairs inside); a parking lot with a food truck; a container yard with stacks to climb; a park with a fountain and a kiosk; a metro stair and tiled passage to the station under the canal, with a stopped train',
    },
    backdrop: neonCrossingScenery,
  };
}

/** Lit towers all round the city, far out of reach: glass and lit windows, concrete or brick, a neon band or beacon. */
function neonCrossingScenery(): Backdrop {
  const { g, done } = scenery(S, 90, HEIGHT);
  const towers: [number, number, number, number, number][] = [];
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI;
    const r = 106 + hash2(i, 0, 801) * 30;
    const x = Math.round(C + Math.cos(a) * r * 0.9), z = Math.round(C - Math.sin(a) * r);
    const wd = 8 + Math.floor(hash2(i, 1, 801) * 8), dp = 8 + Math.floor(hash2(i, 2, 801) * 8);
    const h = G + 8 + Math.floor(hash2(i, 3, 801) * 44);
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
          if (edge && !corner && y % 3 !== 0 && (x + z) % 2 === 0) b = hash2(x * 7 + y, z, 802 + i) < 0.32 ? Block.LitWindow : Block.Glass;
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
