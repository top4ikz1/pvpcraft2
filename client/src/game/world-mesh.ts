/**
 * The block world as meshes: only faces next to air are drawn, each corner darkened by the blocks around it like
 * Minecraft's smooth lighting, faces shaded by direction (top 1.0, z 0.8, x 0.6, bottom 0.5). Lighting is baked into
 * vertex colours, so it costs nothing per frame on a Chromebook.
 */
import * as THREE from 'three';
import { Block, isCutout, isPlant, type World } from '../../../shared/src/world/world.ts';
import type { Atlas } from './textures.ts';

// [top, side, bottom] tile names per block id (tools/art/render.py's BLOCKS).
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

function occludes(b: number): boolean {
  return b !== Block.Air && b !== Block.Water && !isPlant(b);
}

/** Faces of block b are hidden by neighbour nb. Leaves hide each other (fast leaves) but nothing else. */
function hides(b: number, nb: number): boolean {
  if (nb === Block.Air || isPlant(nb)) return false;
  if (nb === Block.Water) return b === Block.Water;
  if (isCutout(nb)) return isCutout(b);
  return true;
}

export interface WorldMeshes { group: THREE.Group; dispose(): void }

export function buildWorld(w: World, atlas: Atlas): WorldMeshes {
  const solid = new Buf(), plants = new Buf(), water = new Buf();
  const occ = (x: number, y: number, z: number) => (occludes(w.get(x, y, z)) ? 1 : 0);
  const lin = (v: number) => Math.pow(v, 2.2); // shades are picked as display brightness

  for (let y = 0; y < w.sy; y++) {
    for (let z = 0; z < w.sz; z++) {
      for (let x = 0; x < w.sx; x++) {
        const b = w.get(x, y, z);
        if (b === Block.Air) continue;
        const names = FACES[b];
        if (!names) continue;
        if (isPlant(b)) {
          const [u0, v0, u1, v1] = atlas.uv(names[1]);
          const k = lin(0.92);
          for (const [a, c] of [[[0, 0], [1, 1]], [[1, 0], [0, 1]]] as const) {
            const p = [[x + a[0], y, z + a[1]], [x + c[0], y, z + c[1]], [x + c[0], y + 1, z + c[1]], [x + a[0], y + 1, z + a[1]]];
            const uvs = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
            for (const i of [0, 1, 2, 0, 2, 3]) {
              plants.pos.push(...(p[i] as [number, number, number]));
              plants.uv.push(...(uvs[i] as [number, number]));
              plants.col.push(k, k, k);
            }
          }
          continue;
        }
        const out = b === Block.Water ? water : solid;
        for (const f of FACE_DEFS) {
          const [nx, ny, nz] = f.n;
          const nb = w.get(x + nx, y + ny, z + nz);
          if (hides(b, nb)) continue;
          const [u0, v0, u1, v1] = atlas.uv(names[f.tile]);
          const uvs = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
          // Corner shading from the three blocks touching each corner in front of the face.
          const axis = nx !== 0 ? 0 : ny !== 0 ? 1 : 2;
          const ta = axis === 0 ? 1 : 0, tb = axis === 2 ? 1 : 2;
          const fx = x + nx, fy = y + ny, fz = z + nz;
          const ao = f.c.map((c) => {
            if (b === Block.Water) return 3;
            const da = c[ta] === 1 ? 1 : -1, db = c[tb] === 1 ? 1 : -1;
            const o1 = [fx, fy, fz], o2 = [fx, fy, fz], o3 = [fx, fy, fz];
            o1[ta]! += da;
            o2[tb]! += db;
            o3[ta]! += da;
            o3[tb]! += db;
            const s1 = occ(o1[0]!, o1[1]!, o1[2]!), s2 = occ(o2[0]!, o2[1]!, o2[2]!), cc = occ(o3[0]!, o3[1]!, o3[2]!);
            return s1 && s2 ? 0 : 3 - (s1 + s2 + cc);
          });
          const top = b === Block.Water && f.n[1] === 1 ? 0.875 : 1;
          const p = f.c.map((c) => [x + c[0], y + (c[1] === 1 ? top : 0), z + c[2]]);
          const flip = ao[0]! + ao[2]! < ao[1]! + ao[3]!;
          const order = flip ? [0, 1, 3, 1, 2, 3] : [0, 1, 2, 0, 2, 3];
          for (const i of order) {
            out.pos.push(...(p[i] as [number, number, number]));
            out.uv.push(...(uvs[i] as [number, number]));
            const k = lin(f.shade * AO[ao[i]!]!);
            out.col.push(k, k, k);
          }
        }
      }
    }
  }

  const group = new THREE.Group();
  const mats: THREE.Material[] = [];
  const add = (buf: Buf, m: THREE.Material, order = 0) => {
    if (!buf.pos.length) return;
    mats.push(m);
    const mesh = new THREE.Mesh(buf.geometry(), m);
    mesh.matrixAutoUpdate = false;
    mesh.renderOrder = order;
    group.add(mesh);
  };
  add(solid, new THREE.MeshBasicMaterial({ map: atlas.texture, vertexColors: true, alphaTest: 0.5 }));
  add(plants, new THREE.MeshBasicMaterial({ map: atlas.texture, vertexColors: true, alphaTest: 0.5, side: THREE.DoubleSide }));
  add(water, new THREE.MeshBasicMaterial({ map: atlas.texture, vertexColors: true, transparent: true, opacity: 0.78, depthWrite: false }), 2);
  return {
    group,
    dispose() {
      group.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
      for (const m of mats) m.dispose();
    },
  };
}
