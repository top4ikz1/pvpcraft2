/**
 * Night maps (the neon city). The moon lights every face dimly and a little blue; under roofs, bridges and in the
 * metro it fades the further the cell is from open sky. Lit blocks (neon, lamps, lit windows, glowstone, lava) light
 * the cells round them in their own colour, Minecraft-style: full next to the block, one level less per block
 * away, stopped by solid blocks. Both are worked out once when the map is shown and baked into the vertex colours
 * with the rest of the shading, so night costs nothing per frame on a Chromebook.
 */
import { Block, isCutout, isSolidBlock, type World } from '../../../shared/src/world/world.ts';

/** Colour (0..1 per channel) and strength (light level up to 15) of each block that gives light. */
export const EMIT: Record<number, readonly [number, number, number, number]> = {
  [Block.NeonPink]: [1, 0.24, 0.72, 13],
  [Block.NeonCyan]: [0.18, 0.88, 1, 13],
  [Block.NeonAmber]: [1, 0.62, 0.16, 13],
  [Block.Lamp]: [1, 0.9, 0.72, 15],
  [Block.LitWindow]: [1, 0.76, 0.46, 9],
  [Block.Glowstone]: [1, 0.8, 0.45, 14],
  [Block.Lava]: [1, 0.42, 0.14, 13],
  [Block.Magma]: [1, 0.38, 0.12, 8],
};

/**
 * How the lit blocks themselves are drawn at night: a tint, and how far past white with glow on. In the dark even
 * a little past white reads as bright; the day's 1.9 burnt lamps out to white blobs with a haze over the whole street
 * (owner 2026-12-17: "the lights on the dark map are way too bright"). Lamps are warm so their pattern stays visible.
 */
const NIGHT_LOOK: Record<number, readonly [number, number, number, number]> = {
  [Block.Lamp]: [1, 0.82, 0.55, 1.3],
  [Block.LitWindow]: [1, 0.92, 0.8, 1.1],
  [Block.Glowstone]: [1, 0.88, 0.66, 1.3],
};
export function nightLook(b: number, glow: boolean): readonly [number, number, number] {
  const [r, g, bl, k] = NIGHT_LOOK[b] ?? [1, 1, 1, 1.6];
  const m = glow ? k : 0.94;
  return [r * m, g * m, bl * m];
}
/** The bloom pass at night, against the same Glow setting by day. */
export const NIGHT_BLOOM = 0.4;

/** The moon: brightness of a face in full moonlight (display brightness, like the day shades) and its tint. */
export const MOON = { level: 0.6, tint: [0.68, 0.78, 1.0] as const };
/** The least light anywhere at night, so a player in a dark corner can still be seen (display brightness). */
export const NIGHT_FLOOR = 0.17;

/** Light level 0..15 as brightness: each level a little dimmer than the last, so light falls off softly. Even beside
 * a lamp the ground stays under full daylight (0.84). */
export const levelBrightness = (l: number): number => (l <= 0 ? 0 : 0.84 * Math.pow(0.8, 15 - l));

/** Light passes air, fluids, plants, vines and leaves. */
const passes = (b: number) => !isSolidBlock(b) || isCutout(b);

/**
 * Four bytes per cell in World.idx order: red, green and blue block light, then sky light, each 0..15.
 * Sky light is 15 in every cell open to the sky straight up, and spreads sideways and down one level less per
 * block; block light spreads from each lit block the same way.
 */
export function lightField(w: World): Uint8Array {
  const sx = w.sx, sz = w.sz, layer = sx * sz, n = layer * w.sy;
  const out = new Uint8Array(n * 4);
  const spread = (ch: number, buckets: number[][]) => {
    for (let l = 15; l > 1; l--) {
      const q = buckets[l]!;
      for (let k = 0; k < q.length; k++) {
        const i = q[k]!;
        const x = i % sx, z = Math.floor(i / sx) % sz, y = Math.floor(i / layer);
        for (let d = 0; d < 6; d++) {
          let j: number;
          if (d === 0) { if (x === 0) continue; j = i - 1; }
          else if (d === 1) { if (x === sx - 1) continue; j = i + 1; }
          else if (d === 2) { if (z === 0) continue; j = i - sx; }
          else if (d === 3) { if (z === sz - 1) continue; j = i + sx; }
          else if (d === 4) { if (y === 0) continue; j = i - layer; }
          else { if (y === w.sy - 1) continue; j = i + layer; }
          if (out[j * 4 + ch]! >= l - 1 || !passes(w.data[j]!)) continue;
          out[j * 4 + ch] = l - 1;
          buckets[l - 1]!.push(j);
        }
      }
    }
  };
  // Sky: every column open to the sky from the top down to its first solid block.
  const sky: number[][] = Array.from({ length: 16 }, () => []);
  for (let z = 0; z < sz; z++) {
    for (let x = 0; x < sx; x++) {
      for (let y = w.sy - 1; y >= 0; y--) {
        const i = x + z * sx + y * layer;
        if (!passes(w.data[i]!)) break;
        out[i * 4 + 3] = 15;
        sky[15]!.push(i);
      }
    }
  }
  spread(3, sky);
  // Lit blocks, one colour channel at a time.
  const sources: number[] = [];
  for (let i = 0; i < n; i++) if (EMIT[w.data[i]!]) sources.push(i);
  for (let ch = 0; ch < 3; ch++) {
    const buckets: number[][] = Array.from({ length: 16 }, () => []);
    for (const i of sources) {
      const e = EMIT[w.data[i]!]!;
      const l = Math.round(e[3] * e[ch]!);
      if (l < 2 || l <= out[i * 4 + ch]!) continue;
      out[i * 4 + ch] = l;
      buckets[l]!.push(i);
    }
    spread(ch, buckets);
  }
  return out;
}
