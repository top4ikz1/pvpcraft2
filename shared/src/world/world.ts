/** Voxel world shared by the server, the browser and the bots. Block ids match tools/art/render.py's BLOCKS list. */

export const Block = {
  Air: 0,
  Grass: 1,
  Dirt: 2,
  Stone: 3,
  OakLog: 4,
  OakLeaves: 5,
  Sand: 6,
  Water: 7,
  StoneBricks: 8,
  Planks: 9,
  Snow: 10,
  BirchLog: 11,
  BirchLeaves: 12,
  TallGrass: 13,
  FlowerRed: 14,
  FlowerYellow: 15,
  Polished: 16,
  // Stage 3 (Frostforge, Vine Court, placed blocks)
  Lava: 17,
  Ice: 18,
  PackedIce: 19,
  Basalt: 20,
  Obsidian: 21,
  MossyBricks: 22,
  JungleLog: 23,
  JungleLeaves: 24,
  Vines: 25,
  Gold: 26,
  Magma: 27,
  // Richer, bigger arenas (2026-12-05)
  Cobblestone: 28,
  MossyCobblestone: 29,
  CrackedBricks: 30,
  ChiseledBricks: 31,
  Gravel: 32,
  Blackstone: 33,
  Moss: 34,
  Fern: 35,
  Glowstone: 36,
  SpruceLog: 37,
  SpruceLeaves: 38,
  BlueIce: 39,
  BlackstoneBricks: 40,
  // Bigger maps with ruins, bridges, paths and caves (2026-12-09)
  CherryLog: 41,
  CherryLeaves: 42,
  SprucePlanks: 43,
  Path: 44,
  MushroomRed: 45,
  MushroomBrown: 46,
  // Buildings (2026-12-09), and ships, bones, crystals and a giant's dinner (2026-12-22, in place of the neon city's)
  Bone: 47,
  WoolWhite: 48,
  WoolRed: 49,
  WoolBlue: 50,
  Concrete: 51,
  Glass: 52,
  LitWindow: 53,
  Metal: 54,
  RedBrick: 55,
  Crystal: 56,
  Cheese: 57,
  Cake: 58,
  Lamp: 59,
  RedPlanks: 60,
  Bread: 61,
  WhiteTile: 62,
  // Candy, toys, a farm, the moon and a book (2026-12-23)
  WoolYellow: 63,
  WoolGreen: 64,
  WoolPink: 65,
  WoolOrange: 66,
  WoolPurple: 67,
  WoolBlack: 68,
  WoolSky: 69,
  BrickRed: 70,
  BrickYellow: 71,
  BrickBlue: 72,
  BrickGreen: 73,
  Pumpkin: 74,
  Hay: 75,
  Wheat: 76,
  Candy: 77,
  Chocolate: 78,
  Cookie: 79,
  Icing: 80,
  Paper: 81,
  MoonDust: 82,
  Turf: 83,
  TurfDark: 84,
  LightPlanks: 85,
  AutumnLeaves: 86,
  GoldLeaves: 87,
  Net: 88,
  ClearGlass: 89,
  Page: 90,
  // A bed (two cells; the browser draws it as one, in its team's color), and what throws you (2026-12-23, stage 7)
  Bed: 91,
  JumpPad: 92,
  WindSpot: 93,
  Rubber: 94,
  Foam: 95,
  /** Placed by players: it holds whoever walks into it (2026-12-23). */
  Web: 96,
} as const;
export type BlockId = number;

export const BLOCK_NAMES = [
  'air', 'grass', 'dirt', 'stone', 'oak_log', 'oak_leaves', 'sand', 'water', 'stone_bricks', 'planks', 'snow',
  'birch_log', 'birch_leaves', 'tall_grass', 'flower_red', 'flower_yellow', 'polished',
  'lava', 'ice', 'packed_ice', 'basalt', 'obsidian', 'mossy_bricks', 'jungle_log', 'jungle_leaves', 'vines', 'gold',
  'magma', 'cobblestone', 'mossy_cobblestone', 'cracked_bricks', 'chiseled_bricks', 'gravel', 'blackstone', 'moss',
  'fern', 'glowstone', 'spruce_log', 'spruce_leaves', 'blue_ice', 'blackstone_bricks',
  'cherry_log', 'cherry_leaves', 'spruce_planks', 'path', 'mushroom_red', 'mushroom_brown',
  'bone', 'wool_white', 'wool_red', 'wool_blue', 'concrete', 'glass', 'lit_window', 'metal', 'red_brick',
  'crystal', 'cheese', 'cake', 'lamp', 'red_planks', 'bread', 'white_tile',
  'wool_yellow', 'wool_green', 'wool_pink', 'wool_orange', 'wool_purple', 'wool_black', 'wool_sky', 'brick_red', 'brick_yellow', 'brick_blue', 'brick_green',
  'pumpkin', 'hay', 'wheat', 'candy', 'chocolate', 'cookie', 'icing', 'paper', 'moon_dust', 'turf', 'turf_dark', 'light_planks',
  'autumn_leaves', 'gold_leaves', 'net', 'clear_glass', 'page',
  'bed', 'jump_pad', 'wind_spot', 'rubber', 'foam', 'cobweb',
] as const;

/** Blocks a player collides with. Water, lava, vines and plants are not solid. */
export function isSolidBlock(b: number): boolean {
  return b !== Block.Air && !isFluid(b) && !isPlant(b) && b !== Block.Vines && b !== Block.Web;
}
/** What a look rests on: everything solid, and cobwebs (they have to be cut). */
export const isAimable = (b: number): boolean => isSolidBlock(b) || b === Block.Web;

export function isFluid(b: number): boolean {
  return b === Block.Water || b === Block.Lava;
}

/** Blocks rendered with alpha cutout (leaves, nets, clear glass) or as crossed planes (plants). */
export function isCutout(b: number): boolean {
  return b === Block.OakLeaves || b === Block.BirchLeaves || b === Block.JungleLeaves || b === Block.SpruceLeaves || b === Block.CherryLeaves || b === Block.AutumnLeaves || b === Block.GoldLeaves
    || b === Block.Net || b === Block.ClearGlass;
}
export function isPlant(b: number): boolean {
  return b === Block.TallGrass || b === Block.FlowerRed || b === Block.FlowerYellow || b === Block.Fern || b === Block.MushroomRed || b === Block.MushroomBrown || b === Block.Wheat;
}

/** Block friction under a player (Minecraft: ice and packed ice 0.98, blue ice 0.989, everything else 0.6). */
export function frictionOf(b: number): number {
  return b === Block.BlueIce ? 0.989 : b === Block.Ice || b === Block.PackedIce ? 0.98 : 0.6;
}

/** A block may be placed into this cell (air, plants, vines and flowing water are replaced, as in Minecraft). */
export function isReplaceable(b: number): boolean {
  return b === Block.Air || isPlant(b) || b === Block.Water || b === Block.Vines;
}

export class World {
  readonly data: Uint8Array;
  /** Water strength per cell: 0 dry, 8 a source, 9 falling, 1..7 flowing (7 next to a source). */
  readonly water: Uint8Array;
  /** 1 where a player placed the block or the water (section 8: only those can be broken or picked up). */
  readonly placed: Uint8Array;
  /** Jump pads and wind spots, by cell: the speed they throw you off with (section 9). */
  readonly pads = new Map<number, readonly [number, number, number]>();
  private base: Uint8Array | null = null;
  constructor(readonly sx: number, readonly sy: number, readonly sz: number) {
    this.data = new Uint8Array(sx * sy * sz);
    this.water = new Uint8Array(sx * sy * sz);
    this.placed = new Uint8Array(sx * sy * sz);
  }
  inside(x: number, y: number, z: number): boolean {
    return x >= 0 && y >= 0 && z >= 0 && x < this.sx && y < this.sy && z < this.sz;
  }
  idx(x: number, y: number, z: number): number {
    return x + z * this.sx + y * this.sx * this.sz;
  }
  get(x: number, y: number, z: number): number {
    if (!this.inside(x, y, z)) return Block.Air;
    return this.data[this.idx(x, y, z)]!;
  }
  set(x: number, y: number, z: number, b: number): void {
    if (this.inside(x, y, z)) this.data[this.idx(x, y, z)] = b;
  }
  solid(x: number, y: number, z: number): boolean {
    return isSolidBlock(this.get(x, y, z));
  }
  isPlaced(x: number, y: number, z: number): boolean {
    return this.inside(x, y, z) && this.placed[this.idx(x, y, z)] === 1;
  }
  /** Water level 0..9 (see `water`). Map water counts as a source. */
  waterAt(x: number, y: number, z: number): number {
    if (!this.inside(x, y, z)) return 0;
    const i = this.idx(x, y, z);
    if (this.data[i] !== Block.Water) return 0;
    return this.water[i] || 8;
  }
  /** Highest solid block in a column, or -1. */
  top(x: number, z: number): number {
    for (let y = this.sy - 1; y >= 0; y--) if (this.solid(x, y, z)) return y;
    return -1;
  }
  /** Remember the map as built, so every round can start from it again (section 13: full reset of the map). */
  seal(): void {
    this.base = this.data.slice();
  }
  /** Put the map back as built. Returns the cells that changed. */
  restore(): number[] {
    const changed: number[] = [];
    if (!this.base) return changed;
    for (let i = 0; i < this.data.length; i++) {
      if (this.data[i] !== this.base[i] || this.water[i] !== 0) {
        if (this.data[i] !== this.base[i]) changed.push(i);
        this.data[i] = this.base[i]!;
        this.water[i] = 0;
      }
    }
    this.placed.fill(0);
    return changed;
  }
  /** Is this cell different from the map as built (placed blocks, placed water)? */
  changed(i: number): boolean {
    return !!this.base && (this.data[i] !== this.base[i] || this.water[i] !== 0);
  }
  /** Cells that differ from the map as built: [x, y, z, block, water level]. */
  diff(): [number, number, number, number, number][] {
    const out: [number, number, number, number, number][] = [];
    if (!this.base) return out;
    for (let i = 0; i < this.data.length; i++) {
      if (this.data[i] === this.base[i] && this.water[i] === 0) continue;
      out.push([...this.coords(i), this.data[i]!, this.water[i]!]);
    }
    return out;
  }
  coords(i: number): [number, number, number] {
    const x = i % this.sx, z = Math.floor(i / this.sx) % this.sz, y = Math.floor(i / (this.sx * this.sz));
    return [x, y, z];
  }
  /** Apply a change from the server (the browser's copy of the world). */
  apply(x: number, y: number, z: number, b: number, lvl: number): void {
    if (!this.inside(x, y, z)) return;
    const i = this.idx(x, y, z);
    this.data[i] = b;
    this.water[i] = b === Block.Water ? lvl : 0;
    this.placed[i] = this.base && this.base[i] !== b ? 1 : 0;
  }
}

export interface Spawn {
  x: number;
  y: number;
  z: number;
  yaw: number; // degrees, Minecraft convention: 0 faces +z, 90 faces -x
}

/** One team's place on an arena for a mode with a goal: where they start and come back, and their flag or bed. */
export interface Base {
  spawns: Spawn[];
  /** The middle of the flag's stand: the flag stands on the floor here. */
  flag?: { x: number; y: number; z: number };
  /** The foot of the bed, and which way its head lies. */
  bed?: { x: number; y: number; z: number; dx: number; dz: number };
}

export interface MapDef {
  id: string;
  name: string;
  theme: string;
  world: World;
  spawns: [Spawn, Spawn];
  /** Where the camera sits for the menu and loading views. */
  view: { x: number; y: number; z: number; yaw: number; pitch: number };
  skyTop: number;
  skyHorizon: number;
  fog: number;
  /** Below this a player is out (void or lava sea). */
  voidY: number;
  /** What is below the arena: the void (sky islands) or a lava sea. */
  below: 'void' | 'lava';
  /** Top-down notes for the layout sheet (section 18). */
  notes: { size: string; hazards: string; features: string; pads?: string };
  /**
   * Scenery around the arena (far islands, mountains, giant trees), built only by the browser. It has no collision
   * and sits out of reach of any jump or wind charge (maps.test.ts checks the distance), so it can never be a place
   * to stand.
   */
  backdrop?: () => Backdrop;
  /**
   * A night map (Crystal Cavern): the sky is always night, blocks are lit by a dim moon and by the colour of the
   * crystals, lamps and lit windows round them (client/src/game/night-light.ts).
   */
  night?: boolean;
  /** The ground goes under behind the closing ring (Last One Standing): this many blocks behind it. */
  sinks?: number;
  /** For Capture the Flag (two) and BedWars (four, one a quarter turn after the other). */
  bases?: Base[];
  /** Where gems lie (BedWars). */
  gems?: { x: number; y: number; z: number }[];
  /** In space (Moonfall): stars by day too, and no clouds. */
  space?: boolean;
  /** In a room (Playroom, Giant's Table, Pizza Night): no clouds under the ceiling lamps. */
  indoors?: boolean;
  /** An endless flat surface far below, drawn with one block texture: the lava sea, the jungle canopy. */
  plane?: { y: number; tile: string; fill: number };
}

/** Scenery blocks; `at` is where the scenery world's corner (0, 0, 0) sits in arena coordinates. */
export interface Backdrop {
  world: World;
  at: [number, number, number];
}
