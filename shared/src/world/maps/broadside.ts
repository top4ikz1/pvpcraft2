/**
 * Broadside (open sea), large arena, 2026-12-22 (owner: replace the neon and lava maps "with something cooler").
 *
 * Two galleons side by side at sea, bow to stern, each 66 long and 17 wide, in a 112 x 112 world; spawns 37 apart, one on
 * each ship. The decks are level and mostly clear; four boarding planks cross the gap between them. Each ship has a raised
 * stern (+3) up a flight of steps on both sides, a low step at the bow (+1), three masts with sails high over the deck,
 * cannons and a few barrels. A rail one block high runs round the deck. In the sea is out.
 */
import { Block, World, type Backdrop, type MapDef } from '../world.ts';
import { hash2 } from '../../util/rng.ts';
import { arena, mountain, scenery, topOf, twin, vnoise, type Grid } from '../mapkit.ts';
import { palm } from './openkit.ts';
import { disc, sweep } from './propkit.ts';

const S = 112, HEIGHT = 56, C = S / 2;
const SEA = 9;
/** The deck: players stand at G + 1. */
const G = 17;
/** Ship A's middle line; ship B is its twin. */
const AX = C - 12;
const BOW = 34, STERN = -32;

/** Half the ship's width at u along it (stern -32, bow +34). */
function beam(u: number): number {
  if (u < STERN || u >= BOW) return 0;
  if (u > 8) return 8.5 * Math.sqrt(1 - ((u - 8) / (BOW - 8)) ** 2);
  return u < -20 ? 8.5 - (-20 - u) * 0.13 : 8.5;
}
const inHull = (u: number, v: number) => Math.abs(v + 0.5) < beam(u + 0.5);
const deckRise = (u: number) => (u < -20 ? 3 : u >= 20 ? 1 : 0);
/** Where the boarding planks cross: ship A's own and its twin's. */
const CROSSINGS = [-19, -5, 3, 17];

function sail(g: Grid, u: number, y0: number, y1: number, half: number, stripe: boolean): void {
  for (let y = y0; y <= y1; y++) {
    const k = (y - y0) / (y1 - y0), w = half * (1 - k * 0.16), belly = Math.round(Math.sin(Math.min(1, k * 1.1 + 0.1) * Math.PI) * 2);
    for (let v = -Math.round(w); v < Math.round(w); v++) {
      const z = C + u + 1 + belly - (Math.abs(v + 0.5) > w * 0.75 ? 1 : 0);
      const red = stripe && Math.floor((v + 40) / 3) % 2 === 0;
      twin(g, AX + v, y, Math.max(z, C + u + 1), red ? Block.WoolRed : Block.WoolWhite);
    }
  }
  for (const y of [y0 - 1, y1 + 1]) for (let v = -Math.round(half) - 1; v <= Math.round(half); v++) twin(g, AX + v, y, C + u, Block.SpruceLog);
}

export function broadside(): MapDef {
  const w = new World(S, HEIGHT, S);
  const g = arena(w);
  for (let u = STERN; u < BOW; u++) {
    const z = C + u, rise = deckRise(u);
    for (let v = -9; v < 9; v++) {
      const x = AX + v;
      for (let y = SEA - 4; y <= G + rise; y++) {
        // The hull narrows under the deck.
        const k = Math.min(1, 0.66 + 0.34 * ((y - (SEA - 4)) / (G - SEA + 1)));
        if (Math.abs(v + 0.5) >= beam(u + 0.5) * k || (y < SEA && u > BOW - 7 + (y - SEA))) continue;
        const skin = !inHull(u, v + 1) || !inHull(u, v - 1) || !inHull(u + 1, v) || !inHull(u - 1, v) || y < G;
        let b: number = Block.SprucePlanks;
        if (y === G + rise) b = Math.abs(v + 0.5) < 1 && rise === 0 ? Block.SprucePlanks : Block.Planks;
        else if (y > G) b = Block.Planks;
        else if (y === G - 1 || y === G - 5) b = skin ? Block.RedPlanks : Block.SprucePlanks;
        else if (y === G - 3 && ((u % 6) + 6) % 6 < 2) b = Block.Blackstone;
        else if (y <= SEA) b = Block.SpruceLog;
        twin(g, x, y, z, b);
      }
      if (!inHull(u, v)) continue;
      // The rail.
      const edge = !inHull(u, v + 1) || !inHull(u, v - 1) || !inHull(u + 1, v) || !inHull(u - 1, v);
      const crossing = v > 0 && rise === 0 && CROSSINGS.some((c) => u === c || u === c + 1);
      if (edge && !crossing) twin(g, x, G + rise + 1, z, ((u % 4) + 4) % 4 === 0 || rise ? Block.SpruceLog : Block.SprucePlanks);
    }
  }
  // The front of the raised stern: a door and two lit windows; steps up on both sides of it.
  for (let y = G + 1; y <= G + 2; y++) for (const v of [-1, 0]) twin(g, AX + v, y, C - 21, Block.RedPlanks);
  for (const v of [-3, 2]) twin(g, AX + v, G + 2, C - 21, Block.LitWindow);
  for (let i = 0; i < 2; i++) for (let k = 0; k < 3; k++) for (const v of [-7 + k, 4 + k]) for (let y = G + 1; y <= G + 2 - i; y++) twin(g, AX + v, y, C - 20 + i, Block.SprucePlanks);
  // Rail along the edge of the raised stern, open where the steps come up.
  for (let v = -4; v < 4; v++) twin(g, AX + v, G + 4, C - 21, Block.SprucePlanks);
  // The stern itself: windows, a gold band and two lanterns.
  for (let v = -6; v < 6; v++) {
    twin(g, AX + v, G + 1, C + STERN, v % 2 === 0 ? Block.LitWindow : Block.RedPlanks);
    twin(g, AX + v, G + 3, C + STERN, Block.Gold);
  }
  for (const v of [-7, 6]) for (let y = G + 5; y <= G + 6; y++) twin(g, AX + v, y, C + STERN, y === G + 6 ? Block.Glowstone : Block.SpruceLog);
  // Masts with their sails, lookouts and flags. The lowest sail hangs seven blocks over the deck.
  for (const [u, h, half] of [[1, 27, 8], [18, 22, 6], [-25, 20, 5]] as const) {
    const base = G + deckRise(u);
    for (let y = base + 1; y <= G + h; y++) for (const v of [-1, 0]) twin(g, AX + v, y, C + u, Block.SpruceLog);
    sail(g, u, G + 8, G + 8 + Math.round((h - 12) * 0.62), half, u === 1);
    if (h > 20) sail(g, u, G + 11 + Math.round((h - 12) * 0.62), G + h - 2, half - 2, false);
    for (let f = 0; f < 5; f++) for (let y = 0; y < 3 - (f > 2 ? 1 : 0); y++) twin(g, AX, G + h + 1 - y, C + u - 1 - f, u === 1 ? Block.WoolRed : Block.WoolBlue);
  }
  // The bowsprit, pointing out and up over the bow.
  sweep(g, [[AX, G + 2, C + BOW - 4], [AX, G + 5, C + BOW + 5]], () => 0.8, Block.SpruceLog, false);
  // Boarding planks: from rail to rail, level with both decks.
  for (const u of CROSSINGS) for (let z = C + u; z <= C + u + 1; z++) for (let x = C - 6; x < C; x++) {
    if (g.get(x, G, z) === Block.Air) twin(g, x, G, z, Block.Planks);
    if (g.get(S - 1 - x, G, S - 1 - z) === Block.Air) twin(g, S - 1 - x, G, S - 1 - z, Block.Planks);
  }
  // Cannons on the outer side, barrels, crates and a coil by the mast.
  for (const u of [-12, -4, 10]) {
    for (const [v, b] of [[-9, Block.Obsidian], [-8, Block.Obsidian], [-7, Block.Obsidian], [-6, Block.SprucePlanks]] as const) if (v === -9 || inHull(u, v)) twin(g, AX + v, G + 1, C + u, b);
  }
  for (const [v, y, u] of [[-5, 1, 6], [-5, 2, 6], [-4, 1, 6], [4, 1, 9], [4, 1, 10], [-3, 1, -17], [2, 1, -9]] as const) twin(g, AX + v, G + y, C + u, y === 2 || v === 4 ? Block.OakLog : Block.SprucePlanks);

  const yaw = (Math.atan2(-24, 28) * 180) / Math.PI;
  return {
    id: 'broadside',
    name: 'Broadside',
    theme: 'Open sea',
    world: w,
    spawns: [
      { x: AX, y: G + 1, z: C - 14, yaw },
      { x: S - AX, y: G + 1, z: C + 14, yaw: yaw + 180 },
    ],
    view: { x: C + 44, y: G + 25, z: C - 40, yaw: 48, pitch: 21 },
    skyTop: 0x2f80d8,
    skyHorizon: 0xd6ecf4,
    fog: 0xc4e0ec,
    voidY: SEA + 1,
    below: 'void',
    notes: {
      size: '112 x 112 blocks (each ship 66 x 17)',
      hazards: 'The sea all round and between the ships (out); a rail one block high round each deck, open at the boarding planks',
      features: 'Two galleons side by side, bow to stern, joined by four boarding planks; on each a clear deck, a raised stern (+3) with steps on both sides, a step at the bow (+1), three masts with sails high above, cannons, barrels and crates',
    },
    backdrop: seaScenery,
    plane: { y: SEA + 0.86, tile: 'water', fill: 0x2a6fb0 },
  };
}

/** Green islands with beaches and palms, and a lighthouse. */
function seaScenery(): Backdrop {
  const { g, done } = scenery(S, 104, 72);
  const land = (_x: number, y: number, _z: number, under: number, top: number) => (top < SEA + 3 ? Block.Sand : under === 0 ? Block.Grass : under < 3 ? Block.Dirt : y > SEA + 14 && vnoise(_x, _z, 4, 1141) > 0.5 ? Block.MossyCobblestone : Block.Stone);
  const isles = [[C - 92, C - 34, 26, 26], [C + 88, C - 62, 30, 34], [C - 40, C - 104, 24, 17], [C + 40, C - 112, 20, 12]] as const;
  for (const [x, z, R, p] of isles) mountain(g, x, z, R, SEA + p, SEA - 3, 1142 + R, 72, land);
  for (let i = 0; i < 26; i++) {
    const [ix, iz, R] = isles[i % 4]!;
    const a = hash2(i, 1, 1143) * Math.PI * 2, d = R * (0.35 + hash2(i, 2, 1144) * 0.35);
    const x = Math.round(ix + Math.cos(a) * d), z = Math.round(iz + Math.sin(a) * d), y = topOf(g, x, z, 60);
    if (y >= SEA + 1 && y < SEA + 14) palm(g, x, y + 1, z, 6 + Math.floor(hash2(i, 3, 1145) * 3), 1146 + i);
  }
  // The lighthouse, on the nearest island.
  const lx = C - 40, lz = C - 100, ly = Math.max(SEA, topOf(g, lx, lz, 60));
  for (let j = 0; j < 22; j++) disc(lx, lz, 3.6 - j * 0.06, (x, z) => twin(g, x, ly + 1 + j, z, Math.floor(j / 4) % 2 ? Block.WoolRed : Block.WoolWhite));
  for (let j = 0; j < 6; j++) disc(lx, lz, j === 0 || j === 5 ? 3.8 : 1.9, (x, z) => twin(g, x, ly + 23 + j, z, j === 0 || j === 5 ? Block.Obsidian : Block.Glowstone));
  return done();
}
