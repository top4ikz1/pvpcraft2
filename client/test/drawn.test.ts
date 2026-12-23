/**
 * Every item in the catalog is drawn (or heard), and nothing is drawn that the catalog does not offer: an item with
 * no picture or an effect nobody can pick is a mistake either way (section 44: no placeholders).
 */
import { existsSync, readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { CATALOG, emoteVerb, itemsOf, type Cat } from '../../shared/src/cosmetics/catalog.ts';
import { ACC_BOXES, CAPE_ART, DRAWN_ACCS, HAT_BOXES } from '../../shared/src/cosmetics/wearables.ts';
import { DRAWN_HITS, DRAWN_KILLS, DRAWN_TRAILS, hitStyle, killStyle, trail, type Emitter, type Part } from '../src/game/fx-styles.ts';
import { DRAWN_DESIGNS, DRAWN_LOOKS } from '../src/game/item-looks.ts';
import { DRAWN_EMOTES, DRAWN_POSES, applyAct } from '../src/game/poses.ts';

const ids = (cat: Cat) => itemsOf(cat).map((c) => c.id).sort();
const same = (cat: Cat, drawn: readonly string[]) => expect([...drawn].sort()).toEqual(ids(cat));

describe('every item is drawn', () => {
  it('weapon looks and shield designs', () => {
    same('weapon', DRAWN_LOOKS);
    same('shield', DRAWN_DESIGNS);
  });
  it('trails, hit particles and kill effects', () => {
    same('trail', DRAWN_TRAILS);
    same('hitfx', DRAWN_HITS);
    same('kill', DRAWN_KILLS);
  });
  it('poses and emotes, and every emote has its line in the feed', () => {
    same('pose', DRAWN_POSES);
    same('emote', DRAWN_EMOTES);
    for (const id of DRAWN_EMOTES) if (id !== 'wave') expect(emoteVerb(id), id).not.toBe('waves');
  });
  it('hats, accessories and capes', () => {
    same('hat', ['none', ...Object.keys(HAT_BOXES)]);
    same('acc', ['none', ...Object.keys(ACC_BOXES), ...DRAWN_ACCS]);
    same('cape', ['none', ...Object.keys(CAPE_ART)]);
  });
  it('hit sounds: both files are there and in the list the game loads', () => {
    const src = readFileSync('client/src/core/sound.ts', 'utf8');
    for (const { id } of itemsOf('hitsound')) {
      for (const f of id === 'classic' ? ['hit', 'hit-strong'] : [`hit-${id}`, `hit-${id}-strong`]) {
        expect(existsSync(`client/public/assets/sounds/${f}.ogg`), f).toBe(true);
        expect(src.includes(`'${f}'`), `${f} in sound.ts`).toBe(true);
      }
    }
  });
  it('names are unique inside a category, so no two cards read the same', () => {
    for (const cat of new Set(CATALOG.map((c) => c.cat))) {
      const names = itemsOf(cat).map((c) => c.name.toLowerCase());
      expect(names.filter((n, i) => names.indexOf(n) !== i), cat).toEqual([]);
    }
  });
});

describe('effects', () => {
  const run = (f: (e: Emitter) => void): Part[] => {
    const ps: Part[] = [];
    f({ emit: (p) => void ps.push(p) });
    return ps;
  };
  const arc: [number, number, number][] = Array.from({ length: 9 }, (_, i) => [Math.cos(i / 4), 1 + Math.sin(i / 4), 0]);
  it('each one makes particles, in your own color too, and stays small', () => {
    const all: [string, (code: string, e: Emitter) => void, string[]][] = [
      ['trail', (c, e) => trail(c, e, arc), DRAWN_TRAILS.filter((t) => t !== 'none')],
      ['hit', (c, e) => hitStyle(c, e, 0, 1, 0, 7), DRAWN_HITS],
      ['kill', (c, e) => killStyle(c, e, 0, 0, 0), DRAWN_KILLS],
    ];
    for (const [what, make, list] of all) {
      for (const id of list) {
        for (const code of [id, `${id}~12ab34`]) {
          const ps = run((e) => make(code, e));
          expect(ps.length, `${what} ${code}`).toBeGreaterThan(0);
          expect(ps.length, `${what} ${code}: too many for a slow computer`).toBeLessThanOrEqual(120);
          for (const p of ps) {
            for (const v of [p.x, p.y, p.z, p.vx, p.vy, p.vz, p.r, p.g, p.b, p.size, p.life]) expect(Number.isFinite(v), `${what} ${code}`).toBe(true);
            // Section 23: effects never hide the opponent. Nothing is bigger than a third of a block.
            expect(p.size, `${what} ${code}`).toBeLessThanOrEqual(0.34);
          }
        }
        const own = run((e) => make(`${id}~00ff00`, e));
        // Your color shows: every bit has more green than red or blue, or is a plain light one.
        expect(own.every((p) => p.g >= p.r - 0.001 && p.g >= p.b - 0.001), `${what} ${id} in green`).toBe(true);
      }
    }
    expect(run((e) => trail('none', e, arc))).toEqual([]);
    expect(run((e) => trail('nonsense', e, arc))).toEqual([]);
  });
});

describe('poses and emotes', () => {
  it('each one moves the character and gives finite angles', () => {
    const parts = ['head', 'body', 'rarm', 'larm', 'rleg', 'lleg'];
    for (const id of [...DRAWN_POSES, ...DRAWN_EMOTES]) {
      let moved = false;
      for (let t = 0; t <= 2.4; t += 0.1) {
        const zero = () => Object.fromEntries(parts.map((k): [string, [number, number, number]] => [k, [0, 0, 0]]));
        const A = zero(), P = zero();
        expect(Number.isFinite(applyAct(A, P, id, t)), id).toBe(true);
        for (const o of [A, P]) for (const v of Object.values(o)) for (const n of v) {
          expect(Number.isFinite(n), `${id} at ${t.toFixed(1)}`).toBe(true);
          if (Math.abs(n) > 0.05) moved = true;
        }
      }
      expect(moved, id).toBe(true);
    }
  });
});

describe('badges', () => {
  let drawn: readonly string[] = [];
  beforeAll(async () => {
    // The badge drawings live beside code that asks the page about reduced motion while it loads.
    // Anything it asks the page for while loading answers with a stand-in that does nothing.
    const nothing: unknown = new Proxy(() => undefined, { get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : nothing), apply: () => nothing, set: () => true });
    const g = globalThis as Record<string, unknown>;
    g['matchMedia'] ??= () => ({ matches: false });
    g['document'] ??= nothing;
    g['addEventListener'] ??= () => undefined;
    g['window'] ??= g;
    drawn = (await import('../src/game/cos-art.ts')).DRAWN_BADGES;
  });
  it('every badge has an emblem', () => same('badge', drawn));
});
