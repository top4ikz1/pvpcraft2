/**
 * Duel maps, built in code so the server and every browser have the same blocks.
 * Stage 2 has Cloudstep (sky islands). Every map is identical after a 180 degree turn around its centre, so both
 * spawns are equal (spec section 17). Frostforge and Vine Court come in stage 3 with top-down layouts (section 18).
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

export const MAPS: Record<string, () => MapDef> = { cloudstep };
