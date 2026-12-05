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
} as const;
export type BlockId = number;

export const BLOCK_NAMES = [
  'air', 'grass', 'dirt', 'stone', 'oak_log', 'oak_leaves', 'sand', 'water', 'stone_bricks', 'planks', 'snow',
  'birch_log', 'birch_leaves', 'tall_grass', 'flower_red', 'flower_yellow', 'polished',
] as const;

/** Blocks a player collides with. Water and plants are not solid. */
export function isSolidBlock(b: number): boolean {
  return b !== Block.Air && b !== Block.Water && b !== Block.TallGrass && b !== Block.FlowerRed && b !== Block.FlowerYellow;
}

/** Blocks rendered with alpha cutout (leaves) or as crossed planes (plants). */
export function isCutout(b: number): boolean {
  return b === Block.OakLeaves || b === Block.BirchLeaves;
}
export function isPlant(b: number): boolean {
  return b === Block.TallGrass || b === Block.FlowerRed || b === Block.FlowerYellow;
}

export class World {
  readonly data: Uint8Array;
  constructor(readonly sx: number, readonly sy: number, readonly sz: number) {
    this.data = new Uint8Array(sx * sy * sz);
  }
  inside(x: number, y: number, z: number): boolean {
    return x >= 0 && y >= 0 && z >= 0 && x < this.sx && y < this.sy && z < this.sz;
  }
  get(x: number, y: number, z: number): number {
    if (!this.inside(x, y, z)) return Block.Air;
    return this.data[x + z * this.sx + y * this.sx * this.sz]!;
  }
  set(x: number, y: number, z: number, b: number): void {
    if (this.inside(x, y, z)) this.data[x + z * this.sx + y * this.sx * this.sz] = b;
  }
  solid(x: number, y: number, z: number): boolean {
    return isSolidBlock(this.get(x, y, z));
  }
  /** Highest solid block in a column, or -1. */
  top(x: number, z: number): number {
    for (let y = this.sy - 1; y >= 0; y--) if (this.solid(x, y, z)) return y;
    return -1;
  }
}

export interface Spawn {
  x: number;
  y: number;
  z: number;
  yaw: number; // degrees, Minecraft convention: 0 faces +z, 90 faces -x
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
}
