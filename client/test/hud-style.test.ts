import { describe, expect, it, vi } from 'vitest';
import {
  BANNER_COLORS, BANNER_EMBLEMS, BANNER_PATTERNS, CROSS_DEFAULT, CROSS_GRID, CROSS_READY, CROSS_SHAPES, cleanBanner, cleanCross, crossCode, crossPixels, crossSvg, encodeBanner,
} from '../src/core/custom.ts';
import {
  BAR_STYLES, CHARGE_STYLES, COMBO_STYLES, HEART_SHAPES, HUD_SETS, HUD_STYLE_DEFAULT, MARK_STYLES, NUM_MOVES, NUM_STYLES, POINTERS, SCORE_STYLES, SEL_STYLES, cleanHudStyle, nearGold,
} from '../src/core/hud-style.ts';
import { SHAPES, heartRow, heartSvg, markSvg, numberMotion } from '../src/game/hud-art.ts';
import { EMBLEM } from '../src/game/banner-art.ts';

// The drawings sit next to page code that listens on the window when it loads.
vi.hoisted(() => {
  (globalThis as { addEventListener?: unknown }).addEventListener ??= () => {};
});

const ids = (l: readonly { id: string }[]) => l.map((o) => o.id);

describe('HUD style', () => {
  it('has unique ids in every list and falls back to the default for anything unknown', () => {
    for (const l of [BAR_STYLES, CHARGE_STYLES, COMBO_STYLES, HEART_SHAPES, MARK_STYLES, NUM_MOVES, NUM_STYLES, POINTERS, SCORE_STYLES, SEL_STYLES]) expect(new Set(ids(l)).size).toBe(l.length);
    for (const v of [null, 3, [], 'x', { hearts: '<img>', heartC: 'red', markS: 'big', numS: NaN }]) expect(cleanHudStyle(v)).toEqual(HUD_STYLE_DEFAULT);
    expect(cleanHudStyle({ hearts: 'star', heartC: '58c8ff', markS: 9, numS: 0.1 })).toEqual({ ...HUD_STYLE_DEFAULT, hearts: 'star', heartC: '58c8ff', markS: 2, numS: 0.6 });
  });
  it('keeps every value of the whole styles', () => {
    for (const s of HUD_SETS) {
      expect(cleanHudStyle({ ...HUD_STYLE_DEFAULT, ...s.style }), s.id).toEqual({ ...HUD_STYLE_DEFAULT, ...s.style });
      expect(cleanCross({ ...CROSS_DEFAULT, ...s.cross }), s.id).toEqual({ ...CROSS_DEFAULT, ...s.cross });
    }
  });
  it('draws ten hearts of every shape in any colour, half ones and gold ones apart', () => {
    expect(Object.keys(SHAPES).sort()).toEqual(ids(HEART_SHAPES).sort());
    for (const [id, grid] of Object.entries(SHAPES)) {
      expect(grid.length, id).toBe(9);
      for (const r of grid) expect(r, id).toMatch(/^[.ofld]{9}$/);
      const [f, h, e] = (['full', 'half', 'empty'] as const).map((k) => heartSvg(k, false, id, '58c8ff'));
      expect(new Set([f, h, e, heartSvg('full', true, id, '58c8ff')]).size, id).toBe(4);
      expect(heartRow(13, 4, id, '').match(/<svg/g)!.length).toBe(12);
    }
    expect(nearGold('ffd34d')).toBe(true);
    expect(nearGold('')).toBe(false);
    expect(heartSvg('full', true, 'classic', 'ffd34d')).not.toBe(heartSvg('full', false, 'classic', 'ffd34d'));
  });
  it('draws each hit marker its own way and leaves the middle open', () => {
    const svgs = MARK_STYLES.map((m) => markSvg(m.id, 'ffffff'));
    expect(new Set(svgs).size).toBe(MARK_STYLES.length);
    for (const s of svgs) for (const m of s.matchAll(/<rect x="(\d+)" y="(\d+)" width="(\d+)" height="(\d+)"/g)) {
      const [x, y, w, h] = m.slice(1).map(Number) as [number, number, number, number];
      expect(x < 19 && x + w > 11 && y < 19 && y + h > 11, s).toBe(false);
    }
  });
  it('ends every number movement faded out', () => {
    for (const m of NUM_MOVES) {
      expect(numberMotion(m.id, 0.9, 20).o).toBeCloseTo(0, 5);
      expect(numberMotion(m.id, 0.3, 20).s).toBeGreaterThan(0.4);
    }
  });
});

describe('crosshairs', () => {
  it('draws all fourteen shapes differently', () => {
    const px = crossCode(Array.from({ length: 225 }, (_, i) => i % 17 === 0));
    expect(CROSS_SHAPES.length).toBe(14);
    expect(new Set(CROSS_SHAPES.map((s) => crossSvg({ ...CROSS_DEFAULT, gap: 3, shape: s.id, px }))).size).toBe(14);
    for (const r of CROSS_READY) expect(cleanCross({ ...CROSS_DEFAULT, ...r.c }), r.label).toEqual({ ...CROSS_DEFAULT, ...r.c });
  });
  it('keeps a drawing pixel for pixel and rejects a broken one', () => {
    const on = Array.from({ length: CROSS_GRID * CROSS_GRID }, (_, i) => (i * 7) % 5 === 0);
    expect(crossPixels(crossCode(on))).toEqual(on);
    expect(cleanCross({ shape: 'own', px: crossCode(on) }).px).toBe(crossCode(on));
    for (const px of ['zz', 'f'.repeat(56), '"><script>'.padEnd(57, 'a')]) expect(cleanCross({ shape: 'own', px }).px).toBe('');
    expect(crossCode(on.map(() => false))).toBe('');
  });
});

describe('banners', () => {
  it('has 20 colours, 24 patterns and 30 emblems, each drawn', () => {
    expect([BANNER_COLORS.length, BANNER_PATTERNS.length, BANNER_EMBLEMS.length]).toEqual([20, 24, 30]);
    for (const l of [BANNER_COLORS, BANNER_PATTERNS, BANNER_EMBLEMS]) expect(new Set(l.map(([id]) => id)).size).toBe(l.length);
    for (const [id] of BANNER_EMBLEMS) if (id !== 'none') {
      expect(EMBLEM[id]?.length, id).toBe(10);
      for (const r of EMBLEM[id]!) expect(r, id).toMatch(/^[.#+]{10}$/);
    }
    const code = encodeBanner({ base: 'navy', pattern: 'scales', pcolor: 'cream', emblem: 'ghost', ecolor: 'lilac' });
    expect(cleanBanner(code)).toBe(code);
  });
});
