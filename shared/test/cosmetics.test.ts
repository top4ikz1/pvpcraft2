import { describe, expect, it } from 'vitest';
import { CATALOG, LOOK_PARTS, cosItem, isUnlocked, itemsOf, type Cat } from '../src/cosmetics/catalog.ts';
import {
  ACCS, CAPES, HATS, HAIR_STYLES, LOOK_CODE_MAX, NO_WEAR_COLORS, PREMADE, PREMADE_IDS, PREMADE_WEAR, appearanceOf, encodeAppearance, parseAppearance, randomLook, type Appearance,
} from '../src/cosmetics/look.ts';
import { baseIsOpaque, drawSkin, makeSkinSafe } from '../src/cosmetics/skin.ts';
import { GEAR_CODE_MAX, cleanGearCode, cleanSkinCode, defaultGear, encodeGear, gearOf, shieldLook, weaponLook } from '../src/cosmetics/gear.ts';
import { ACC_BOXES, CAPE_ART, HAT_BOXES, capeArtOf, capeFace, wornBoxes } from '../src/cosmetics/wearables.ts';
import { rng } from '../src/util/rng.ts';

const real = (cat: Cat) => itemsOf(cat).filter((c) => c.id !== 'none');

describe('cosmetics catalog (sections 22 and 37)', () => {
  it('has at least the counts section 37 asks for, and stages 4 and 8 go well past them', () => {
    const min: Partial<Record<Cat, number>> = {
      skin: 60, hair: 18, face: 14, top: 16, bottom: 9, shoes: 9, cape: 35, hat: 32, acc: 25, weapon: 34, shield: 40, trail: 32,
      hitfx: 23, hitsound: 12, kill: 32, pose: 18, emote: 23, title: 120, badge: 60, namecolor: 40,
    };
    for (const [cat, n] of Object.entries(min)) expect(real(cat as Cat).length, cat).toBeGreaterThanOrEqual(n);
    expect(CATALOG.length).toBeGreaterThanOrEqual(670);
  });

  it('keeps most items free, and every rare one says how to get it', () => {
    const rare = CATALOG.filter((c) => c.unlock);
    expect(rare.length).toBeLessThan(CATALOG.length * 0.5);
    for (const c of rare) expect(c.unlock!.how.length).toBeGreaterThan(8);
    for (const c of rare) expect(isUnlocked(c)).toBe(false);
    expect(isUnlocked(rare[0], new Set([`${rare[0]!.cat}:${rare[0]!.id}`]))).toBe(true);
    // Every category keeps at least two in five of its items free, except badges and titles, which are mostly for showing off.
    for (const cat of new Set(CATALOG.map((c) => c.cat))) {
      if (cat === 'badge' || cat === 'title') continue;
      const all = itemsOf(cat);
      expect(all.filter((c) => c.unlock).length, cat).toBeLessThanOrEqual(all.length * 0.6);
    }
    // The defaults are free.
    for (const [cat, id] of [['weapon', 'standard'], ['shield', 'plain'], ['trail', 'none'], ['hitfx', 'sparks'], ['kill', 'burst'], ['pose', 'salute'], ['namecolor', 'white'], ['hitsound', 'classic']] as const) {
      expect(cosItem(cat, id)!.unlock, `${cat}:${id}`).toBeUndefined();
    }
  });

  it('has a name for every look part, and no two items share an id or a name in a category', () => {
    for (const [cat, ids] of Object.entries(LOOK_PARTS)) for (const id of ids) expect(cosItem(cat as 'hair', id), `${cat}:${id}`).toBeTruthy();
    const keys = CATALOG.map((c) => `${c.cat}:${c.id}`);
    expect(new Set(keys).size).toBe(keys.length);
    const names = CATALOG.map((c) => `${c.cat}:${c.name.toLowerCase()}`);
    expect(names.filter((n, i) => names.indexOf(n) !== i)).toEqual([]);
    for (const c of CATALOG) expect(c.name, `${c.cat}:${c.id}`).toBeTruthy();
  });
});

const wear = { cape: 'none', hat: 'none', acc: 'none', upload: '', ...NO_WEAR_COLORS } as const;

describe('looks and skins', () => {
  it('draws every premade and many random looks with a fully opaque base layer', () => {
    for (const look of PREMADE) expect(baseIsOpaque(drawSkin(look), look.arms !== 'classic')).toBe(true);
    const r = rng(5);
    for (let i = 0; i < 300; i++) {
      const look = randomLook(r);
      expect(baseIsOpaque(drawSkin(look, i), look.arms !== 'classic')).toBe(true);
    }
  });

  it('draws the same pixels for the same look, and never changes the first 24 characters', () => {
    expect(drawSkin(PREMADE[3]!)).toEqual(drawSkin(PREMADE[3]!));
    // People already wear these: new styles must not move a single pixel of them.
    let all = 2166136261;
    PREMADE.slice(0, 24).forEach((l, i) => {
      let h = 2166136261;
      for (const v of drawSkin(l, i + 1)) h = Math.imul(h ^ v, 16777619);
      all = Math.imul(all ^ (h >>> 0), 16777619);
    });
    expect(all >>> 0).toBe(1074511338);
  });

  it('every hair style, face, top, trousers and shoes looks different from the others', () => {
    const base = PREMADE[1]!;
    for (const [key, ids] of [['hairStyle', LOOK_PARTS.hair], ['face', LOOK_PARTS.face], ['top', LOOK_PARTS.top], ['bottom', LOOK_PARTS.bottom], ['shoes', LOOK_PARTS.shoes]] as const) {
      const seen = new Map<string, string>();
      for (const id of ids) {
        const px = drawSkin({ ...base, [key]: id }, 3).join();
        expect(seen.get(px), `${key} ${id}`).toBeUndefined();
        seen.set(px, id);
      }
    }
  });

  it('round-trips look codes and rejects bad ones', () => {
    const r = rng(9);
    for (let i = 0; i < 50; i++) {
      const a: Appearance = {
        look: randomLook(r), upload: i % 3 ? '' : '0123456789abcdef', cape: 'leaf', hat: 'cap', acc: 'glasses',
        ...(i % 2 ? NO_WEAR_COLORS : { capeC: 'ff0000', capeC2: '', hatC: '00ff00', accC: i % 4 ? '123456' : '' }),
      };
      expect(parseAppearance(encodeAppearance(a))).toEqual(a);
    }
    // Without own colors the code is the one older versions of the game read.
    expect(encodeAppearance({ look: PREMADE[0]!, ...wear }).split('.').length).toBe(19);
    expect(parseAppearance('s5')!.look).toEqual(PREMADE[4]);
    for (const bad of ['', 'a1', 's0', 's61', 'a1.x', 'a1.s.zzzzzz.3a2414.fringe.4a6fa8.plain.jacket.2f5fbf.e9e5da.pants.2a2f3d.sneakers.2b2b31.d9d4ca.none.none.none.',
      'a1.s.e0ac7e.3a2414.wings.4a6fa8.plain.jacket.2f5fbf.e9e5da.pants.2a2f3d.sneakers.2b2b31.d9d4ca.none.none.none.',
      'a1.s.e0ac7e.3a2414.fringe.4a6fa8.plain.jacket.2f5fbf.e9e5da.pants.2a2f3d.sneakers.2b2b31.d9d4ca.none.none.none..red...', 'x'.repeat(500), 42, null]) {
      expect(parseAppearance(bad)).toBeNull();
    }
    expect(appearanceOf('nonsense', 's3').look).toEqual(PREMADE[2]);
  });

  it('keeps the longest possible look code inside the limit', () => {
    const longest = (xs: readonly string[]) => [...xs].sort((a, b) => b.length - a.length)[0]!;
    const a = {
      look: { ...PREMADE[0]!, hairStyle: longest(LOOK_PARTS.hair), face: longest(LOOK_PARTS.face), top: longest(LOOK_PARTS.top), bottom: longest(LOOK_PARTS.bottom), shoes: longest(LOOK_PARTS.shoes) },
      upload: '0123456789abcdef', cape: longest(CAPES), hat: longest(HATS), acc: longest(ACCS), capeC: 'ffffff', capeC2: 'ffffff', hatC: 'ffffff', accC: 'ffffff',
    } as Appearance;
    expect(encodeAppearance(a).length).toBeLessThanOrEqual(LOOK_CODE_MAX);
    expect(parseAppearance(encodeAppearance(a))).toEqual(a);
  });

  it('removes locked rare items from a look code and keeps free and earned ones', () => {
    const a: Appearance = { look: PREMADE[0]!, ...wear, cape: 'royal', hat: 'crown', acc: 'scarf', accC: '00aa00' };
    const clean = parseAppearance(cleanSkinCode(encodeAppearance(a), 's2'))!;
    expect(clean.cape).toBe('none');
    expect(clean.hat).toBe('none');
    expect(clean.acc).toBe('scarf');
    expect(clean.accC).toBe('00aa00');
    expect(parseAppearance(cleanSkinCode(encodeAppearance(a), 's2', new Set(['cape:royal'])))!.cape).toBe('royal');
    expect(cleanSkinCode('s20', 's2')).toBe('s2'); // a rare premade
    expect(cleanSkinCode('s26', 's2')).toBe('s2');
    expect(cleanSkinCode('s26', 's2', new Set(['skin:s26']))).toBe('s26');
    expect(cleanSkinCode('s9', 's2')).toBe('s9');
    expect(cleanSkinCode('<script>', 's4')).toBe('s4');
  });

  it('premade characters wear only free things', () => {
    for (const [id, w] of Object.entries(PREMADE_WEAR)) {
      expect(PREMADE_IDS).toContain(id);
      for (const cat of ['cape', 'hat', 'acc'] as const) if (w[cat]) expect(isUnlocked(cosItem(cat, w[cat]!)), `${id} ${cat}`).toBe(true);
      expect(appearanceOf(id)).toMatchObject(w);
    }
  });

  it('makes an uploaded skin safe: see-through base pixels are filled', () => {
    const img = drawSkin(PREMADE[0]!);
    for (let x = 8; x < 16; x++) img[(10 * 64 + x) * 4 + 3] = 0; // a hole in the face
    expect(baseIsOpaque(img, true)).toBe(false);
    expect(makeSkinSafe(img, true)).toBe(8);
    expect(baseIsOpaque(img, true)).toBe(true);
  });
});

describe('hats, accessories and capes', () => {
  it('never grow the character more than a little (section 22), and are proper boxes', () => {
    for (const [name, boxes] of [...Object.entries(HAT_BOXES), ...Object.entries(ACC_BOXES)]) {
      expect(boxes.length, name).toBeGreaterThan(0);
      for (const b of boxes) {
        for (let i = 0; i < 3; i++) expect(b.to[i]!, `${name} box`).toBeGreaterThan(b.from[i]!);
        expect(b.color, name).toMatch(/^[0-9a-f]{6}$/);
        // Sideways and forward at most about half the arm span; up at most 6 pixels over the head (less than a quarter of the body).
        const [x, y, z] = [Math.max(-b.from[0], b.to[0]), b.to[1], Math.max(-b.from[2], b.to[2])];
        expect(x, `${name} is too wide`).toBeLessThanOrEqual(8.3);
        expect(z, `${name} is too deep`).toBeLessThanOrEqual(7.7);
        if (b.part === 'head') expect(y, `${name} is too tall`).toBeLessThanOrEqual(14);
        else {
          expect(y, `${name} rises over the shoulders`).toBeLessThanOrEqual(2.5);
          expect(b.from[1], `${name} hangs too low`).toBeGreaterThanOrEqual(-14);
        }
      }
    }
    for (const id of HATS) if (id !== 'none') expect(HAT_BOXES[id], id).toBeTruthy();
  });

  it('takes your own colors where a box allows it, and keeps the others', () => {
    for (const hat of HATS) {
      if (hat === 'none') continue;
      const plain = wornBoxes({ hat, acc: 'none', hatC: '', accC: '' }), own = wornBoxes({ hat, acc: 'none', hatC: '12ab34', accC: '' });
      expect(own.some((b) => b.color === '12ab34'), `${hat} shows your color`).toBe(true);
      expect(plain.map((b) => b.from)).toEqual(own.map((b) => b.from));
    }
    for (const acc of Object.keys(ACC_BOXES) as (keyof typeof ACC_BOXES)[]) expect(wornBoxes({ hat: 'none', acc, hatC: '', accC: '12ab34' }).some((b) => b.color === '12ab34'), acc).toBe(true);
  });

  it('draws every cape with both of its colors, and no two the same', () => {
    const seen = new Set<string>();
    for (const [id, art] of Object.entries(CAPE_ART)) {
      const face = capeFace(art, false).flat();
      expect(face.length).toBe(160);
      expect(new Set(face).size, id).toBeGreaterThan(1);
      const shape = capeFace({ ...art, base: '000000', second: 'ffffff' }, false).flat().join();
      expect(seen.has(shape), `${id} repeats another pattern`).toBe(false);
      seen.add(shape);
    }
    expect(capeArtOf({ cape: 'cloth', capeC: '112233', capeC2: '' })).toMatchObject({ base: '112233', second: CAPE_ART.cloth.second });
    expect(capeArtOf({ cape: 'none', capeC: '', capeC2: '' })).toBeNull();
  });

  it('knows how to draw every hair style (tails and braids fall over the back or chest)', () => {
    for (const hairStyle of HAIR_STYLES) {
      const px = drawSkin({ ...PREMADE[0]!, hairStyle }, 2);
      const over = (x0: number, y0: number, w: number, h: number) => {
        let n = 0;
        for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) if (px[(y * 64 + x) * 4 + 3]) n++;
        return n;
      };
      const front = over(20, 36, 8, 12), back = over(32, 36, 8, 12);
      if (hairStyle === 'braids') expect(front).toBeGreaterThan(8);
      else expect(front, hairStyle).toBe(0);
      if (hairStyle === 'ponytail' || hairStyle === 'wavy') expect(back).toBeGreaterThan(10);
      else expect(back, hairStyle).toBe(0);
    }
  });
});

describe('gear codes', () => {
  it('round-trips and strips locked items', () => {
    const g = { ...defaultGear(), trail: 'ember', kill: 'firework', title: 'duelist', namecolor: 'mint' };
    expect(gearOf(encodeGear(g))).toEqual(g);
    const rare = { ...g, trail: 'star', title: 'champion', namecolor: 'gold', kill: 'souls', axe: 'gilded', bow: 'leather' };
    expect(gearOf(cleanGearCode(encodeGear(rare)))).toEqual({ ...g, trail: 'none', title: defaultGear().title, namecolor: 'white', kill: 'burst', axe: '', bow: 'leather' });
    expect(gearOf(cleanGearCode(encodeGear(rare), new Set(['trail:star', 'kill:souls'])))).toMatchObject({ trail: 'star', kill: 'souls', title: '' });
    expect(gearOf('garbage')).toEqual(defaultGear());
  });

  it('carries own colors and a look per weapon, and stays short enough for older versions', () => {
    const g = { ...defaultGear(), weapon: 'crimson', shield: 'stripes', trailC: 'ff00aa', shieldC2: '00ff00', gripC: '112233', mace: 'ivory' };
    expect(gearOf(encodeGear(g))).toEqual(g);
    // Nothing extra: the same eight fields as before.
    expect(encodeGear(defaultGear()).split('.').length).toBe(9);
    // Bad colors and unknown looks are dropped, one by one.
    expect(gearOf('g1.crimson.plain.none.sparks.burst.salute..white.zz0000.00ff00.....nosuch.leather')).toMatchObject({ trailC: '', hitC: '00ff00', axe: '', mace: 'leather' });
    expect(weaponLook(g, 'sword')).toBe('crimson~112233');
    expect(weaponLook(g, 'mace')).toBe('ivory~112233');
    expect(weaponLook(defaultGear(), 'bow')).toBe('standard');
    expect(shieldLook(g)).toBe('stripes~~00ff00');
    expect(shieldLook(defaultGear())).toBe('plain');
    const longest = (cat: Cat) => itemsOf(cat).map((c) => c.id).sort((a, b) => b.length - a.length)[0]!;
    const w = longest('weapon'), c = 'ffffff';
    const code = encodeGear({
      weapon: w, shield: longest('shield'), trail: longest('trail'), hitfx: longest('hitfx'), kill: longest('kill'), pose: longest('pose'), title: longest('title'), namecolor: longest('namecolor'),
      trailC: c, hitC: c, killC: c, shieldC: c, shieldC2: c, gripC: c, axe: w, mace: w, spear: w, bow: w,
    });
    expect(code.length).toBeLessThanOrEqual(GEAR_CODE_MAX);
    expect(gearOf(code).bow).toBe(w);
  });
});

describe('premade ids', () => {
  it('lists s1 to s60', () => {
    expect(PREMADE_IDS[0]).toBe('s1');
    expect(PREMADE_IDS.length).toBe(60);
    expect(PREMADE_IDS.length).toBe(PREMADE.length);
  });
});
