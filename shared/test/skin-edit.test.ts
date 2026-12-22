/** The skin editor's pixel work: sides, Mirror, brushes, fills and shades. */
import { describe, expect, it } from 'vitest';
import {
  PARTS, SIDES, alike, brushRect, colorAt, faceAt, fillPixels, findFace, fromHex, paint, rectPixels, shade, skinFaces, solid, speckle, toHex, twinPixel, type RGB,
} from '../src/cosmetics/skin-edit.ts';
import { baseBoxes, boxPixels, drawSkin, overlayBoxes } from '../src/cosmetics/skin.ts';
import { PREMADE } from '../src/cosmetics/look.ts';

const blank = (c: RGB = [100, 100, 100]) => {
  const img = new Uint8ClampedArray(64 * 64 * 4);
  for (const f of skinFaces(true)) if (!f.top) paint(img, rectPixels(f), c);
  return img;
};

describe.each([['slim', true], ['classic', false]] as const)('%s arms', (_, slim) => {
  const faces = skinFaces(slim);

  it('covers every pixel of the layout once, both layers', () => {
    expect(faces).toHaveLength(PARTS.length * SIDES.length * 2);
    const seen = new Set<number>();
    for (const f of faces) for (const [x, y] of rectPixels(f)) {
      expect(seen.has(y * 64 + x)).toBe(false);
      seen.add(y * 64 + x);
      expect(faceAt(faces, x, y)).toBe(f);
    }
    const want = new Set([...baseBoxes(slim), ...overlayBoxes(slim)].flatMap((b) => boxPixels(...b)).map(([x, y]) => y * 64 + x));
    expect(seen).toEqual(want);
  });

  it('mirrors every pixel to the other half and back', () => {
    for (const f of faces) for (const [x, y] of rectPixels(f)) {
      const t = twinPixel(faces, x, y)!;
      const g = faceAt(faces, ...t)!;
      expect(g.top).toBe(f.top);
      expect([g.w, g.h]).toEqual([f.w, f.h]);
      expect(twinPixel(faces, ...t)).toEqual([x, y]);
    }
  });
});

describe('mirror', () => {
  const faces = skinFaces(true);
  it('goes from the outside of one arm to the outside of the other, front to front', () => {
    const outR = findFace(faces, 'rarm', 'right', false), outL = findFace(faces, 'larm', 'left', false);
    // On the right side of a box the front edge is the last column; on the left side it is the first.
    expect(twinPixel(faces, outR.x + outR.w - 1, outR.y + 5)).toEqual([outL.x, outL.y + 5]);
  });
  it('goes from one eye to the other', () => {
    expect(twinPixel(faces, 9, 12)).toEqual([14, 12]);
  });
  it('has nothing for the unused corners', () => {
    expect(twinPixel(faces, 0, 0)).toBeNull();
    expect(faceAt(faces, 63, 0)).toBeNull();
  });
});

describe('brush', () => {
  const f = findFace(skinFaces(true), 'head', 'front', false);
  it('is centered and stays on its side of the part', () => {
    expect(brushRect(f, 11, 11, 1)).toEqual({ x: 11, y: 11, w: 1, h: 1 });
    expect(brushRect(f, 11, 11, 2)).toEqual({ x: 11, y: 11, w: 2, h: 2 });
    expect(brushRect(f, 11, 11, 3)).toEqual({ x: 10, y: 10, w: 3, h: 3 });
    expect(brushRect(f, 8, 8, 3)).toEqual({ x: 8, y: 8, w: 2, h: 2 });
    expect(brushRect(f, 15, 15, 3)).toEqual({ x: 14, y: 14, w: 2, h: 2 });
  });
});

describe('fill', () => {
  const faces = skinFaces(true);
  it('fills a speckled shirt in one click, and stops at another color', () => {
    const img = blank();
    const front = findFace(faces, 'body', 'front', false);
    for (const [x, y] of rectPixels(front)) paint(img, [[x, y]], speckle([60, 150, 90], x, y));
    for (let x = front.x; x < front.x + front.w; x++) paint(img, [[x, front.y + 6]], [200, 30, 30]); // a red belt
    expect(fillPixels(img, faces, front.x + 2, front.y + 2, 'touching')).toHaveLength(8 * 6);
    expect(fillPixels(img, faces, front.x + 2, front.y + 6, 'touching')).toHaveLength(8);
  });
  it('covers a side, a part, or a color everywhere', () => {
    const img = blank();
    const arm = findFace(faces, 'rarm', 'front', false);
    expect(fillPixels(img, faces, arm.x, arm.y, 'side')).toHaveLength(3 * 12);
    expect(fillPixels(img, faces, arm.x, arm.y, 'part')).toHaveLength(2 * (3 * 4) + 2 * (4 * 12) + 2 * (3 * 12));
    paint(img, [[8, 8], [20, 20], [4, 20]], [250, 20, 20]);
    expect(fillPixels(img, faces, 8, 8, 'everywhere').sort((a, b) => a[0] - b[0])).toEqual([[4, 20], [8, 8], [20, 20]]);
  });
  it('from an empty outer pixel stays on that side, whatever the area', () => {
    const img = blank();
    const hat = findFace(faces, 'head', 'front', true);
    expect(fillPixels(img, faces, hat.x, hat.y, 'everywhere')).toHaveLength(64);
  });
  it('does nothing on an unused corner', () => {
    expect(fillPixels(blank(), faces, 0, 0, 'part')).toEqual([]);
  });
});

describe('colors', () => {
  it('lightens black and darkens white', () => {
    expect(shade([0, 0, 0], 0.2)).toEqual([51, 51, 51]);
    expect(shade([255, 255, 255], -0.2)).toEqual([204, 204, 204]);
    expect(shade([10, 200, 30], 0)).toEqual([10, 200, 30]);
  });
  it('goes to a hex color and back', () => {
    expect(toHex(fromHex('#3a6ad8'))).toBe('#3a6ad8');
  });
  it('recolors a real shirt and keeps its light and dark spots', () => {
    const img = drawSkin(PREMADE[0]!, 1);
    const f = findFace(skinFaces(PREMADE[0]!.arms !== 'classic'), 'body', 'back', false);
    const px = rectPixels(f);
    const before = px.map(([x, y]) => colorAt(img, x, y).reduce((a, b) => a + b));
    paint(img, px, [200, 40, 40], true);
    const after = px.map(([x, y]) => colorAt(img, x, y).reduce((a, b) => a + b));
    const bright = before.indexOf(Math.max(...before)), dark = before.indexOf(Math.min(...before));
    expect(before[bright]).toBeGreaterThan(before[dark]!);
    expect(after[bright]).toBeGreaterThan(after[dark]!);
    for (const [x, y] of px) {
      const [r, g, b] = colorAt(img, x, y);
      expect(solid(img, x, y)).toBe(true);
      expect(r).toBeGreaterThan(Math.max(g, b)); // red everywhere
    }
  });
  it('speckles stay close to the color, and the same for a pixel every time', () => {
    for (let i = 0; i < 60; i++) {
      expect(alike(speckle([120, 90, 60], i, i * 3), [120, 90, 60])).toBe(true);
      expect(speckle([120, 90, 60], i, 7)).toEqual(speckle([120, 90, 60], i, 7));
    }
  });
});
