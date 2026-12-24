/**
 * Customization data (stage 4, section 22): every saved or pasted value is checked before use, the settings code
 * round-trips, the crosshair draws every shape, hotbar orders only rearrange, banners decode to a known look.
 */
import { describe, expect, it } from 'vitest';
import {
  CROSS_DEFAULT, CROSS_SHAPES, HUD_PARTS, NOT_IN_CODE, cleanBanner, cleanCross, cleanLayout, cleanOrder, cleanSlotOrder,
  crossSvg, decodeBanner, decodeSettingsCode, encodeBanner, encodeSettingsCode, orderOf, pickList,
} from '../src/core/custom.ts';

describe('HUD layout', () => {
  it('keeps only known elements and clamps every value', () => {
    const l = cleanLayout({
      score: { x: 2, y: -1, s: 9, o: 0, c: 'ff00ff', hide: true },
      target: { x: 0.5 }, // x without y: not moved
      nope: { x: 0.5, y: 0.5 },
      ping: { c: 'red' },
      hotbar: 'x',
    });
    expect(l).toEqual({ score: { x: 1, y: 0, s: 2, o: 0.15, c: 'ff00ff', hide: true } });
  });
  it('drops values that equal the default', () => {
    expect(cleanLayout({ combo: { s: 1, o: 1 } })).toEqual({});
  });
  it('rejects anything that is not an object', () => {
    for (const v of [null, 3, 'a', [], undefined]) expect(cleanLayout(v)).toEqual({});
  });
  it('has distinct ids', () => {
    expect(new Set(HUD_PARTS.map((p) => p.id)).size).toBe(HUD_PARTS.length);
  });
});

describe('crosshair', () => {
  it('falls back to the default for bad values and clamps numbers', () => {
    expect(cleanCross(null)).toEqual(CROSS_DEFAULT);
    expect(cleanCross({ shape: 'heart', size: 400, gap: -3, thick: 2.6, color: '#fff', outline: 'yes' }))
      .toEqual({ ...CROSS_DEFAULT, size: 40, gap: 0, thick: 3 });
  });
  it('draws every shape as SVG in the chosen colour', () => {
    for (const s of CROSS_SHAPES) {
      for (const outline of [true, false]) {
        const svg = crossSvg({ ...CROSS_DEFAULT, shape: s.id, gap: 3, color: '12ab34', outline, px: '8'.repeat(57) });
        expect(svg.startsWith('<svg')).toBe(true);
        expect(svg).toContain('#12ab34');
        expect(svg.includes('rgba(0,0,0,.85)') || svg.includes('stroke="#000"')).toBe(outline);
        expect(svg).not.toMatch(/NaN|undefined/);
      }
    }
  });
});

describe('hotbar order per kit', () => {
  it('accepts only a rearrangement of the nine slots', () => {
    expect(cleanOrder([1, 0, 2, 3, 4, 5, 6, 7, 8])).toEqual([1, 0, 2, 3, 4, 5, 6, 7, 8]);
    expect(cleanOrder([1, 0, 2, 3, 4, 5])).toEqual([1, 0, 2, 3, 4, 5, 6, 7, 8]); // saved when there were six
    expect(cleanOrder([0, 1, 2, 3, 4, 5, 6, 7, 8])).toBeNull(); // the default needs no entry
    expect(cleanOrder([0, 0, 2, 3, 4, 5, 6, 7, 8])).toBeNull(); // a slot twice would duplicate an item
    expect(cleanOrder([0, 1, 2, 3, 4])).toBeNull();
    expect(cleanOrder([0, 1, 2, 3, 4, 5, 6, 7, 9])).toBeNull();
    expect(cleanOrder([0.5, 1, 2, 3, 4, 5, 6, 7, 8])).toBeNull();
  });
  it('keeps known kits only, and orderOf falls back to the identity', () => {
    const o = cleanSlotOrder({ sword: [5, 4, 3, 2, 1, 0], nope: [1, 0, 2, 3, 4, 5], uhc: [0, 0, 0, 0, 0, 0] }, ['sword', 'uhc']);
    expect(o).toEqual({ sword: [5, 4, 3, 2, 1, 0, 6, 7, 8] });
    expect(orderOf(o, 'uhc')).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
  });
});

describe('banner', () => {
  it('round-trips and repairs unknown parts', () => {
    const b = { base: 'ruby', pattern: 'waves', pcolor: 'sun', emblem: 'crown', ecolor: 'white' };
    expect(decodeBanner(encodeBanner(b))).toEqual(b);
    expect(decodeBanner('b1.ruby.nope.sun.crown.white').pattern).toBe('chevron');
    expect(cleanBanner('<script>')).toBe(encodeBanner(decodeBanner('')));
  });
});

describe('pick lists', () => {
  it('keeps allowed, distinct ids up to the limit', () => {
    expect(pickList(['a', 'b', 'a', 'x', 'c', 'd'], (id) => id !== 'x', 3)).toEqual(['a', 'b', 'c']);
    expect(pickList('a', () => true, 3)).toEqual([]);
  });
});

describe('settings code', () => {
  it('round-trips the choices and leaves progress out', async () => {
    const s = { fov: 85, keys: { attack: 'Mouse0' }, cross: { ...CROSS_DEFAULT, color: 'ff0000' }, setupDone: true, lessons: { a: 1 }, hiddenSkins: ['u:1'] };
    const code = await encodeSettingsCode(s);
    expect(code.startsWith('PVP2S1-')).toBe(true);
    expect(code).toMatch(/^[A-Za-z0-9_-]+$/);
    const back = await decodeSettingsCode(`  ${code}\n`);
    expect(back.ok).toBe(true);
    if (!back.ok) return;
    expect(back.settings).toEqual({ fov: 85, keys: { attack: 'Mouse0' }, cross: { ...CROSS_DEFAULT, color: 'ff0000' } });
    for (const k of NOT_IN_CODE) expect(k in back.settings).toBe(false);
  });
  it('explains a wrong or damaged code', async () => {
    expect((await decodeSettingsCode('hello')).ok).toBe(false);
    const code = await encodeSettingsCode({ fov: 80 });
    expect((await decodeSettingsCode(code.slice(0, -6))).ok).toBe(false);
    expect((await decodeSettingsCode('PVP2S1-' + 'A'.repeat(20_000))).ok).toBe(false);
  });
});
