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
import { EMIT, MOON, NIGHT_FLOOR, levelBrightness, lightField, nightLook } from './night-light.ts';
import { GLOW_BOOST, worldMaterials, type WorldFxOpts } from './gfx.ts';

/** [top, side, bottom] tile names per block id (tools/art/textures.py). */
export const FACES: Record<number, [string, string, string]> = {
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
  [Block.CherryLog]: ['cherry_top', 'cherry_side', 'cherry_top'],
  [Block.CherryLeaves]: ['cherry_leaves', 'cherry_leaves', 'cherry_leaves'],
  [Block.SprucePlanks]: ['spruce_planks', 'spruce_planks', 'spruce_planks'],
  [Block.Path]: ['path_top', 'path_side', 'dirt'],
  [Block.MushroomRed]: ['mushroom_red', 'mushroom_red', 'mushroom_red'],
  [Block.MushroomBrown]: ['mushroom_brown', 'mushroom_brown', 'mushroom_brown'],
  [Block.Bone]: ['bone', 'bone', 'bone'],
  [Block.WoolWhite]: ['wool_white', 'wool_white', 'wool_white'],
  [Block.WoolRed]: ['wool_red', 'wool_red', 'wool_red'],
  [Block.WoolBlue]: ['wool_blue', 'wool_blue', 'wool_blue'],
  [Block.Concrete]: ['concrete', 'concrete', 'concrete'],
  [Block.Glass]: ['glass', 'glass', 'glass'],
  [Block.LitWindow]: ['lit_window', 'lit_window', 'lit_window'],
  [Block.Metal]: ['metal', 'metal', 'metal'],
  [Block.RedBrick]: ['red_brick', 'red_brick', 'red_brick'],
  [Block.Crystal]: ['crystal', 'crystal', 'crystal'],
  [Block.Cheese]: ['cheese', 'cheese', 'cheese'],
  [Block.Cake]: ['cake_top', 'cake_side', 'cake_side'],
  [Block.Lamp]: ['lamp', 'lamp', 'lamp'],
  [Block.RedPlanks]: ['red_planks', 'red_planks', 'red_planks'],
  [Block.Bread]: ['bread_top', 'bread_side', 'bread_side'],
  [Block.WhiteTile]: ['white_tile', 'white_tile', 'white_tile'],
  [Block.WoolYellow]: ['wool_yellow', 'wool_yellow', 'wool_yellow'],
  [Block.WoolGreen]: ['wool_green', 'wool_green', 'wool_green'],
  [Block.WoolPink]: ['wool_pink', 'wool_pink', 'wool_pink'],
  [Block.WoolOrange]: ['wool_orange', 'wool_orange', 'wool_orange'],
  [Block.WoolPurple]: ['wool_purple', 'wool_purple', 'wool_purple'],
  [Block.WoolBlack]: ['wool_black', 'wool_black', 'wool_black'],
  [Block.WoolSky]: ['wool_sky', 'wool_sky', 'wool_sky'],
  [Block.BrickRed]: ['brick_red_top', 'brick_red_side', 'brick_red_side'],
  [Block.BrickYellow]: ['brick_yellow_top', 'brick_yellow_side', 'brick_yellow_side'],
  [Block.BrickBlue]: ['brick_blue_top', 'brick_blue_side', 'brick_blue_side'],
  [Block.BrickGreen]: ['brick_green_top', 'brick_green_side', 'brick_green_side'],
  [Block.Pumpkin]: ['pumpkin_top', 'pumpkin_side', 'pumpkin_side'],
  [Block.Hay]: ['hay_top', 'hay_side', 'hay_top'],
  [Block.Wheat]: ['wheat', 'wheat', 'wheat'],
  [Block.Candy]: ['candy', 'candy', 'candy'],
  [Block.Chocolate]: ['chocolate', 'chocolate', 'chocolate'],
  [Block.Cookie]: ['cookie', 'cookie', 'cookie'],
  [Block.Icing]: ['icing_top', 'icing_side', 'cookie'],
  [Block.Paper]: ['paper', 'paper', 'paper'],
  [Block.MoonDust]: ['moon_dust', 'moon_dust', 'moon_dust'],
  [Block.Turf]: ['turf_light', 'grass_side', 'dirt'],
  [Block.TurfDark]: ['turf_dark', 'grass_side', 'dirt'],
  [Block.LightPlanks]: ['light_planks', 'light_planks', 'light_planks'],
  [Block.AutumnLeaves]: ['autumn_leaves', 'autumn_leaves', 'autumn_leaves'],
  [Block.GoldLeaves]: ['gold_leaves', 'gold_leaves', 'gold_leaves'],
  [Block.Net]: ['net', 'net', 'net'],
  [Block.ClearGlass]: ['clear_glass', 'clear_glass', 'clear_glass'],
  [Block.Page]: ['page', 'page', 'page'],
  [Block.JumpPad]: ['jump_pad_top', 'jump_pad_side', 'jump_pad_side'],
  [Block.Rubber]: ['rubber', 'rubber', 'rubber'],
  [Block.Foam]: ['foam', 'foam', 'foam'],
  [Block.Web]: ['cobweb', 'cobweb', 'cobweb'],
  [Block.WindSpot]: ['wind_spot_top', 'wind_spot_side', 'wind_spot_side'],
};
// A bed has no faces here: it is drawn as one piece in its team's color (goal-extras.ts), so the blocks round it show theirs.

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
  /** Plants only: how far each corner sways in the wind (0 at the roots, 1 at the top). */
  sway: number[] | null = null;
  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    if (this.sway) g.setAttribute('sway', new THREE.Float32BufferAttribute(this.sway, 1));
    g.computeBoundingSphere();
    return g;
  }
}

const isLiquid = (b: number) => b === Block.Water || b === Block.Lava;

/** Blocks that darken the corners next to them (smooth lighting). Liquids, plants and vines do not; lava glows. */
function occludes(b: number): boolean {
  return b !== Block.Air && !isLiquid(b) && !isPlant(b) && b !== Block.Vines && b !== Block.Bed && b !== Block.Web;
}

/** Faces of block b are hidden by neighbour nb. Leaves hide each other (fast leaves) but nothing else. */
function hides(b: number, nb: number): boolean {
  if (nb === Block.Air || isPlant(nb) || nb === Block.Vines || nb === Block.Bed || nb === Block.Web) return false;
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
  /**
   * Build chunks still waiting, for up to `budgetMs`; returns how much of the world is built (0..1). A world made with
   * `lazy` starts empty and is built a little each frame (buildWorldAsync), so building it never freezes the page.
   */
  fill(budgetMs: number): number;
  /** Cells that changed: rebuild the chunks that show them. */
  update(cells: [number, number, number][]): void;
  dispose(): void;
}

type RGB = readonly [number, number, number];

/**
 * `minY`: nothing under this height is drawn (it is under the lava sea or the jungle canopy, never seen).
 * `light`: 'day' (the usual shading), 'night' (moon and coloured block light, night-light.ts) or 'night-sky'
 * (moon only, every cell under open sky: the far scenery of a night map, whose own lit blocks still glow).
 * `fx`: the world and lighting switches (gfx.ts); left out, the world draws as it always did.
 */
export function buildWorld(w: World, atlas: Atlas, minY = 0, light: 'day' | 'night' | 'night-sky' = 'day',
  fx: WorldFxOpts = { shadows: false, water: false, waving: false, smooth: true, glow: false }, lazy = false): WorldMeshes {
  /** Corner shade: smooth lighting off draws every corner fully lit. */
  const aoOf = (a: number) => AO[fx.smooth ? a : 3]!;
  /** Glowing blocks are drawn brighter than white when glow is on, so the bloom pass picks them up. */
  const glowOn = fx.glow;
  const boost = (b: number) => (glowOn && EMIT[b] ? GLOW_BOOST : 1);
  const occ = (x: number, y: number, z: number) => (occludes(w.get(x, y, z)) ? 1 : 0);
  const lin = (v: number) => Math.pow(v, 2.2); // shades are picked as display brightness
  const night = light !== 'day';
  const field = light === 'night' ? lightField(w) : null;
  /** A cell whose light counts for a corner: inside the world and not a solid block (lit blocks count). */
  const lightCell = (x: number, y: number, z: number): number => {
    if (!w.inside(x, y, z)) return -1;
    const b = w.get(x, y, z);
    return occludes(b) && !EMIT[b] ? -1 : w.idx(x, y, z);
  };
  /** A corner's colour at night, from the light in the cells round it, its direction shade and its corner shade. */
  const nightRGB = (cells: number[], dirShade: number, aoK: number): RGB => {
    let r = 0, g = 0, b = 0, s = 0, n = 0;
    for (const i of cells) {
      if (i < 0) continue;
      n++;
      if (!field) {
        s += 15;
        continue;
      }
      r += field[i * 4]!;
      g += field[i * 4 + 1]!;
      b += field[i * 4 + 2]!;
      s += field[i * 4 + 3]!;
    }
    n = Math.max(1, n);
    const moon = Math.max(NIGHT_FLOOR, MOON.level * levelBrightness(s / n)) * dirShade * aoK;
    const k = (0.7 + 0.3 * dirShade) * (0.55 + 0.45 * aoK);
    const c = (l: number, t: number) => Math.min(1.1, lin(moon * t) + lin(levelBrightness(l / n)) * k);
    return [c(r, MOON.tint[0]), c(g, MOON.tint[1]), c(b, MOON.tint[2])];
  };
  const group = new THREE.Group();
  const mats = worldMaterials(fx.tex ? atlas.smooth() : atlas.texture, fx);
  const cx = Math.ceil(w.sx / CHUNK), cy = Math.ceil(w.sy / CHUNK), cz = Math.ceil(w.sz / CHUNK);
  const chunks: (THREE.Group | null)[] = new Array(cx * cy * cz).fill(null);

  function quad(out: Buf, p: number[][], uvs: number[][], shades: (number | RGB)[], order = [0, 1, 2, 0, 2, 3], sway = 0): void {
    for (const i of order) {
      out.sway?.push(i >= 2 ? sway : 0);
      out.pos.push(...(p[i] as [number, number, number]));
      out.uv.push(...(uvs[i] as [number, number]));
      const k = shades[i]!;
      if (typeof k === 'number') out.col.push(k, k, k);
      else out.col.push(k[0], k[1], k[2]);
    }
  }

  function buildChunk(ix: number, iy: number, iz: number): THREE.Group | null {
    const solid = new Buf(), plants = new Buf(), water = new Buf();
    if (fx.waving) plants.sway = [];
    const x1 = Math.min(w.sx, (ix + 1) * CHUNK), y1 = Math.min(w.sy, (iy + 1) * CHUNK), z1 = Math.min(w.sz, (iz + 1) * CHUNK);
    for (let y = Math.max(iy * CHUNK, minY); y < y1; y++) {
      for (let z = iz * CHUNK; z < z1; z++) {
        for (let x = ix * CHUNK; x < x1; x++) {
          const b = w.get(x, y, z);
          if (b === Block.Air) continue;
          const names = FACES[b];
          if (!names) continue;
          if (isPlant(b) || b === Block.Web) {
            const [u0, v0, u1, v1] = atlas.uv(names[1]);
            const k = night ? nightRGB([w.idx(x, y, z)], 0.92, 1) : lin(0.92);
            for (const [a, c] of [[[0, 0], [1, 1]], [[1, 0], [0, 1]]] as const) {
              const p = [[x + a[0], y, z + a[1]], [x + c[0], y, z + c[1]], [x + c[0], y + 1, z + c[1]], [x + a[0], y + 1, z + a[1]]];
              quad(plants, p, [[u0, v0], [u1, v0], [u1, v1], [u0, v1]], [k, k, k, k], undefined, b === Block.Web ? 0 : 1); // a web hangs still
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
              const k = night ? nightRGB([w.idx(x, y, z)], f.shade, 1) : lin(f.shade * 1.05);
              const inset = 0.94; // the face at the neighbour's side, pulled 1/16 into this cell
              const p = f.c.map((c) => [x + (nx !== 0 ? (nx > 0 ? inset : 1 - inset) : c[0]), y + c[1], z + (nz !== 0 ? (nz > 0 ? inset : 1 - inset) : c[2])]);
              quad(plants, p, uvs, [k, k, k, k]);
            }
            if (!any) {
              const k = night ? nightRGB([w.idx(x, y, z)], 0.9, 1) : lin(0.9);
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
            const cells: number[][] = [];
            const ao = f.c.map((c) => {
              if (liquid) {
                if (night) cells.push([lightCell(fx, fy, fz), w.idx(x, y, z)]);
                return 3;
              }
              const da = c[ta] === 1 ? 1 : -1, db = c[tb] === 1 ? 1 : -1;
              const o1 = [fx, fy, fz], o2 = [fx, fy, fz], o3 = [fx, fy, fz];
              o1[ta]! += da;
              o2[tb]! += db;
              o3[ta]! += da;
              o3[tb]! += db;
              const s1 = occ(o1[0]!, o1[1]!, o1[2]!), s2 = occ(o2[0]!, o2[1]!, o2[2]!), cc = occ(o3[0]!, o3[1]!, o3[2]!);
              if (night) {
                cells.push([lightCell(fx, fy, fz), lightCell(o1[0]!, o1[1]!, o1[2]!), lightCell(o2[0]!, o2[1]!, o2[2]!), s1 && s2 ? -1 : lightCell(o3[0]!, o3[1]!, o3[2]!)]);
              }
              return s1 && s2 ? 0 : 3 - (s1 + s2 + cc);
            });
            const p = f.c.map((c) => [x + c[0], y + (c[1] === 1 ? top : 0), z + c[2]]);
            const flip = ao[0]! + ao[2]! < ao[1]! + ao[3]!;
            // Lava glows: it keeps the direction shading but is never darker than 0.8.
            // At night lit blocks keep their own brightness (a touch of direction shading keeps their edges).
            let glow: RGB | null = null;
            if (night && EMIT[b]) {
              const k = lin(0.84 + 0.16 * f.shade), n = nightLook(b, glowOn);
              glow = [n[0] * k, n[1] * k, n[2] * k];
            }
            const shades: (number | RGB)[] = night
              ? ao.map((a, k) => (glow ? glow : nightRGB(cells[k]!, f.shade, aoOf(a))))
              : ao.map((a) => lin(b === Block.Lava ? Math.max(0.8, f.shade) : f.shade * aoOf(a)) * boost(b));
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
      if (fx.shadows) {
        mesh.castShadow = m !== mats.water;
        mesh.receiveShadow = true;
      }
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

  // Chunks left to build, bottom layer first; the rest of the world is built by fill().
  let next = 0;
  const total = cx * cy * cz;
  const fill = (budgetMs: number): number => {
    const until = performance.now() + budgetMs;
    while (next < total) {
      const k = next++;
      rebuild(k % cx, Math.floor(k / (cx * cz)), Math.floor(k / cx) % cz);
      if (performance.now() >= until) break;
    }
    return total ? next / total : 1;
  };
  if (!lazy) fill(Infinity);

  return {
    group,
    fill,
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

/**
 * buildWorld, a few milliseconds at a time between frames, so the page stays responsive and a loading screen can
 * show real progress (2026-12-15: building a big map used to freeze the page, or show a black screen, for seconds on
 * a Chromebook). `onProgress` gets 0..1.
 */
export async function buildWorldAsync(w: World, atlas: Atlas, minY = 0, light: 'day' | 'night' | 'night-sky' = 'day',
  fx?: WorldFxOpts, onProgress?: (f: number) => void, budgetMs = 10): Promise<WorldMeshes> {
  const m = buildWorld(w, atlas, minY, light, fx, true);
  for (;;) {
    const f = m.fill(budgetMs);
    onProgress?.(f);
    if (f >= 1) return m;
    await new Promise((r) => setTimeout(r, 0));
  }
}
