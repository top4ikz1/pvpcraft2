/**
 * The block world as meshes: only faces next to air are drawn, each corner darkened by the blocks around it like
 * Minecraft's smooth lighting, faces shaded by direction (top 1.0, z 0.8, x 0.6, bottom 0.5). Lighting is baked into
 * vertex colours, so it costs nothing per frame on a Chromebook.
 *
 * The world is cut into 16-block chunks. When a player places or breaks a block, or placed water flows, only the
 * chunks around the changed cells are built again (a chunk takes about a millisecond).
 */
import * as THREE from 'three';
import { Block, isCutout, isPlant, isSolidBlock, type World } from '../../../shared/src/world/world.ts';
import type { Atlas } from './textures.ts';

// [top, side, bottom] tile names per block id (tools/art/textures.py).
const FACES: Record<number, [string, string, string]> = {
  [Block.Grass]: ['grass_top', 'grass_side', 'dirt'],
  [Block.Dirt]: ['dirt', 'dirt', 'dirt'],
  [Block.Stone]: ['stone', 'stone', 'stone'],
  [Block.OakLog]: ['log_top', 'log_side', 'log_top'],
  [Block.OakLeaves]: ['leaves', 'leaves', 'leaves'],
  [Block.Sand]: ['sand', 'sand', 'sand'],
  [Block.Water]: ['water', 'water', 'water'],
  [Block.StoneBricks]: ['stone_bricks', 'stone_bricks', 'stone_bricks'],
  [Block.Planks]: ['planks', 'planks', 'planks'],
  [Block.Snow]: ['snow', 'snow', 'snow'],
  [Block.BirchLog]: ['birch_top', 'birch_side', 'birch_top'],
  [Block.BirchLeaves]: ['birch_leaves', 'birch_leaves', 'birch_leaves'],
  [Block.TallGrass]: ['tall_grass', 'tall_grass', 'tall_grass'],
  [Block.FlowerRed]: ['flower_red', 'flower_red', 'flower_red'],
  [Block.FlowerYellow]: ['flower_yellow', 'flower_yellow', 'flower_yellow'],
  [Block.Polished]: ['polished', 'polished', 'polished'],
  [Block.Lava]: ['lava', 'lava', 'lava'],
  [Block.Ice]: ['ice', 'ice', 'ice'],
  [Block.PackedIce]: ['packed_ice', 'packed_ice', 'packed_ice'],
  [Block.Basalt]: ['basalt_top', 'basalt_side', 'basalt_top'],
  [Block.Obsidian]: ['obsidian', 'obsidian', 'obsidian'],
  [Block.MossyBricks]: ['mossy_bricks', 'mossy_bricks', 'mossy_bricks'],
  [Block.JungleLog]: ['jungle_top', 'jungle_side', 'jungle_top'],
  [Block.JungleLeaves]: ['jungle_leaves', 'jungle_leaves', 'jungle_leaves'],
  [Block.Vines]: ['vines', 'vines', 'vines'],
  [Block.Gold]: ['gold', 'gold', 'gold'],
  [Block.Magma]: ['magma', 'magma', 'magma'],
  [Block.Cobblestone]: ['cobblestone', 'cobblestone', 'cobblestone'],
  [Block.MossyCobblestone]: ['mossy_cobblestone', 'mossy_cobblestone', 'mossy_cobblestone'],
  [Block.CrackedBricks]: ['cracked_bricks', 'cracked_bricks', 'cracked_bricks'],
  [Block.ChiseledBricks]: ['chiseled_bricks', 'chiseled_bricks', 'chiseled_bricks'],
  [Block.Gravel]: ['gravel', 'gravel', 'gravel'],
  [Block.Blackstone]: ['blackstone', 'blackstone', 'blackstone'],
  [Block.Moss]: ['moss', 'moss', 'moss'],
  [Block.Fern]: ['fern', 'fern', 'fern'],
  [Block.Glowstone]: ['glowstone', 'glowstone', 'glowstone'],
  [Block.SpruceLog]: ['spruce_top', 'spruce_side', 'spruce_top'],
  [Block.SpruceLeaves]: ['spruce_leaves', 'spruce_leaves', 'spruce_leaves'],
  [Block.BlueIce]: ['blue_ice', 'blue_ice', 'blue_ice'],
  [Block.BlackstoneBricks]: ['blackstone_bricks', 'blackstone_bricks', 'blackstone_bricks'],
};

interface FaceDef { n: [number, number, number]; c: [number, number, number][]; shade: number; tile: 0 | 1 | 2 }
// Corners counter-clockwise as seen from outside: bottom-left, bottom-right, top-right, top-left.
const FACE_DEFS: FaceDef[] = [
  { n: [1, 0, 0], c: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]], shade: 0.6, tile: 1 },
  { n: [-1, 0, 0], c: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]], shade: 0.6, tile: 1 },
  { n: [0, 0, 1], c: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], shade: 0.8, tile: 1 },
  { n: [0, 0, -1], c: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]], shade: 0.8, tile: 1 },
  { n: [0, 1, 0], c: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]], shade: 1.0, tile: 0 },
  { n: [0, -1, 0], c: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], shade: 0.5, tile: 2 },
];
const AO = [0.48, 0.66, 0.83, 1.0];
const CHUNK = 16;

class Buf {
  pos: number[] = [];
  uv: number[] = [];
  col: number[] = [];
  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.computeBoundingSphere();
    return g;
  }
}

const isLiquid = (b: number) => b === Block.Water || b === Block.Lava;

/** Blocks that darken the corners next to them (smooth lighting). Liquids, plants and vines do not; lava glows. */
function occludes(b: number): boolean {
  return b !== Block.Air && !isLiquid(b) && !isPlant(b) && b !== Block.Vines;
}

/** Faces of block b are hidden by neighbour nb. Leaves hide each other (fast leaves) but nothing else. */
function hides(b: number, nb: number): boolean {
  if (nb === Block.Air || isPlant(nb) || nb === Block.Vines) return false;
  if (isLiquid(nb)) return b === nb;
  if (isCutout(nb)) return isCutout(b);
  return true;
}

/** Height of a liquid's surface in its cell: a source sits at 7/8, flowing water lower by level, falling water full. */
function liquidTop(w: World, x: number, y: number, z: number, b: number): number {
  if (w.get(x, y + 1, z) === b) return 1;
  if (b === Block.Lava) return 0.875;
  const lvl = w.waterAt(x, y, z);
  if (lvl >= 8) return 0.875;
  return Math.max(0.12, lvl / 9);
}

export interface WorldMeshes {
  group: THREE.Group;
  /** Cells that changed: rebuild the chunks that show them. */
  update(cells: [number, number, number][]): void;
  dispose(): void;
}

/** `minY`: nothing under this height is drawn (it is under the lava sea or the jungle canopy, never seen). */
export function buildWorld(w: World, atlas: Atlas, minY = 0): WorldMeshes {
  const occ = (x: number, y: number, z: number) => (occludes(w.get(x, y, z)) ? 1 : 0);
  const lin = (v: number) => Math.pow(v, 2.2); // shades are picked as display brightness
  const group = new THREE.Group();
  const mats = {
    solid: new THREE.MeshBasicMaterial({ map: atlas.texture, vertexColors: true, alphaTest: 0.5 }),
    plants: new THREE.MeshBasicMaterial({ map: atlas.texture, vertexColors: true, alphaTest: 0.5, side: THREE.DoubleSide }),
    water: new THREE.MeshBasicMaterial({ map: atlas.texture, vertexColors: true, transparent: true, opacity: 0.78, depthWrite: false }),
  };
  const cx = Math.ceil(w.sx / CHUNK), cy = Math.ceil(w.sy / CHUNK), cz = Math.ceil(w.sz / CHUNK);
  const chunks: (THREE.Group | null)[] = new Array(cx * cy * cz).fill(null);

  function quad(out: Buf, p: number[][], uvs: number[][], shades: number[], order = [0, 1, 2, 0, 2, 3]): void {
    for (const i of order) {
      out.pos.push(...(p[i] as [number, number, number]));
      out.uv.push(...(uvs[i] as [number, number]));
      const k = shades[i]!;
      out.col.push(k, k, k);
    }
  }

  function buildChunk(ix: number, iy: number, iz: number): THREE.Group | null {
    const solid = new Buf(), plants = new Buf(), water = new Buf();
    const x1 = Math.min(w.sx, (ix + 1) * CHUNK), y1 = Math.min(w.sy, (iy + 1) * CHUNK), z1 = Math.min(w.sz, (iz + 1) * CHUNK);
    for (let y = Math.max(iy * CHUNK, minY); y < y1; y++) {
      for (let z = iz * CHUNK; z < z1; z++) {
        for (let x = ix * CHUNK; x < x1; x++) {
          const b = w.get(x, y, z);
          if (b === Block.Air) continue;
          const names = FACES[b];
          if (!names) continue;
          if (isPlant(b)) {
            const [u0, v0, u1, v1] = atlas.uv(names[1]);
            const k = lin(0.92);
            for (const [a, c] of [[[0, 0], [1, 1]], [[1, 0], [0, 1]]] as const) {
              const p = [[x + a[0], y, z + a[1]], [x + c[0], y, z + c[1]], [x + c[0], y + 1, z + c[1]], [x + a[0], y + 1, z + a[1]]];
              quad(plants, p, [[u0, v0], [u1, v0], [u1, v1], [u0, v1]], [k, k, k, k]);
            }
            continue;
          }
          if (b === Block.Vines) {
            // A vine hangs flat on the block beside it (Minecraft draws it a hair off that block's face).
            const [u0, v0, u1, v1] = atlas.uv(names[1]);
            const uvs = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
            let any = false;
            for (const f of FACE_DEFS) {
              const [nx, ny, nz] = f.n;
              if (ny !== 0 || !isSolidBlock(w.get(x + nx, y, z + nz))) continue;
              any = true;
              const k = lin(f.shade * 1.05);
              const inset = 0.94; // the face at the neighbour's side, pulled 1/16 into this cell
              const p = f.c.map((c) => [x + (nx !== 0 ? (nx > 0 ? inset : 1 - inset) : c[0]), y + c[1], z + (nz !== 0 ? (nz > 0 ? inset : 1 - inset) : c[2])]);
              quad(plants, p, uvs, [k, k, k, k]);
            }
            if (!any) {
              const k = lin(0.9);
              for (const [a, c] of [[[0, 0], [1, 1]], [[1, 0], [0, 1]]] as const) {
                const p = [[x + a[0], y, z + a[1]], [x + c[0], y, z + c[1]], [x + c[0], y + 1, z + c[1]], [x + a[0], y + 1, z + a[1]]];
                quad(plants, p, uvs, [k, k, k, k]);
              }
            }
            continue;
          }
          const liquid = isLiquid(b);
          const out = b === Block.Water ? water : solid;
          const top = liquid ? liquidTop(w, x, y, z, b) : 1;
          for (const f of FACE_DEFS) {
            const [nx, ny, nz] = f.n;
            const nb = w.get(x + nx, y + ny, z + nz);
            if (hides(b, nb)) {
              // Water beside lower water still shows the step between them.
              if (!(b === Block.Water && nb === Block.Water && ny === 0 && liquidTop(w, x + nx, y, z + nz, nb) < top - 0.01)) continue;
            }
            if (liquid && ny === 1 && top >= 1) continue;
            const [u0, v0, u1, v1] = atlas.uv(names[f.tile]);
            const uvs = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
            // Corner shading from the three blocks touching each corner in front of the face.
            const axis = nx !== 0 ? 0 : ny !== 0 ? 1 : 2;
            const ta = axis === 0 ? 1 : 0, tb = axis === 2 ? 1 : 2;
            const fx = x + nx, fy = y + ny, fz = z + nz;
            const ao = f.c.map((c) => {
              if (liquid) return 3;
              const da = c[ta] === 1 ? 1 : -1, db = c[tb] === 1 ? 1 : -1;
              const o1 = [fx, fy, fz], o2 = [fx, fy, fz], o3 = [fx, fy, fz];
              o1[ta]! += da;
              o2[tb]! += db;
              o3[ta]! += da;
              o3[tb]! += db;
              const s1 = occ(o1[0]!, o1[1]!, o1[2]!), s2 = occ(o2[0]!, o2[1]!, o2[2]!), cc = occ(o3[0]!, o3[1]!, o3[2]!);
              return s1 && s2 ? 0 : 3 - (s1 + s2 + cc);
            });
            const p = f.c.map((c) => [x + c[0], y + (c[1] === 1 ? top : 0), z + c[2]]);
            const flip = ao[0]! + ao[2]! < ao[1]! + ao[3]!;
            // Lava glows: it keeps the direction shading but is never darker than 0.8.
            const shades = ao.map((a) => lin(b === Block.Lava ? Math.max(0.8, f.shade) : f.shade * AO[a]!));
            quad(out, p, uvs, shades, flip ? [0, 1, 3, 1, 2, 3] : [0, 1, 2, 0, 2, 3]);
          }
        }
      }
    }
    if (!solid.pos.length && !plants.pos.length && !water.pos.length) return null;
    const g = new THREE.Group();
    const add = (buf: Buf, m: THREE.Material, order = 0) => {
      if (!buf.pos.length) return;
      const mesh = new THREE.Mesh(buf.geometry(), m);
      mesh.matrixAutoUpdate = false;
      mesh.renderOrder = order;
      g.add(mesh);
    };
    add(solid, mats.solid);
    add(plants, mats.plants);
    add(water, mats.water, 2);
    return g;
  }

  function rebuild(ix: number, iy: number, iz: number): void {
    const k = ix + cx * (iz + cz * iy);
    const old = chunks[k];
    if (old) {
      group.remove(old);
      old.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
    }
    const g = buildChunk(ix, iy, iz);
    chunks[k] = g;
    if (g) group.add(g);
  }

  for (let iy = 0; iy < cy; iy++) for (let iz = 0; iz < cz; iz++) for (let ix = 0; ix < cx; ix++) rebuild(ix, iy, iz);

  return {
    group,
    update(cells) {
      // A cell's faces and corner shading reach one block out, so a change can touch a neighbouring chunk.
      const dirty = new Set<number>();
      for (const [x, y, z] of cells) {
        for (const dy of [-1, 0, 1]) for (const dz of [-1, 0, 1]) for (const dx of [-1, 0, 1]) {
          const ix = Math.floor((x + dx) / CHUNK), iy = Math.floor((y + dy) / CHUNK), iz = Math.floor((z + dz) / CHUNK);
          if (ix < 0 || iy < 0 || iz < 0 || ix >= cx || iy >= cy || iz >= cz) continue;
          dirty.add(ix + cx * (iz + cz * iy));
        }
      }
      for (const k of dirty) {
        const ix = k % cx, iz = Math.floor(k / cx) % cz, iy = Math.floor(k / (cx * cz));
        rebuild(ix, iy, iz);
      }
    },
    dispose() {
      group.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
      for (const m of Object.values(mats)) m.dispose();
    },
  };
}
