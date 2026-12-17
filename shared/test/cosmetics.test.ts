import { describe, expect, it } from 'vitest';
import { CATALOG, LOOK_PARTS, cosItem, isUnlocked, itemsOf } from '../src/cosmetics/catalog.ts';
import { PREMADE, PREMADE_IDS, appearanceOf, encodeAppearance, parseAppearance, randomLook, type Appearance } from '../src/cosmetics/look.ts';
import { baseIsOpaque, drawSkin, makeSkinSafe } from '../src/cosmetics/skin.ts';
import { cleanGearCode, cleanSkinCode, defaultGear, encodeGear, gearOf } from '../src/cosmetics/gear.ts';
import { rng } from '../src/util/rng.ts';

const free = (cat: Parameters<typeof itemsOf>[0]) => itemsOf(cat).filter((c) => c.id !== 'none');

describe('cosmetics catalog (sections 22 and 37)', () => {
  it('launches with at least the counts section 37 asks for', () => {
    expect(free('skin').length).toBeGreaterThanOrEqual(24);
    expect(free('trail').length).toBeGreaterThanOrEqual(6);
    expect(free('kill').length).toBeGreaterThanOrEqual(6);
    expect(free('hitsound').length).toBeGreaterThanOrEqual(6);
    expect(free('cape').length + free('hat').length + free('acc').length).toBeGreaterThanOrEqual(10);
    expect(free('title').length).toBeGreaterThanOrEqual(20);
  });

  it('keeps most items free, and every rare one says how to get it', () => {
    const rare = CATALOG.filter((c) => c.unlock);
    expect(rare.length).toBeLessThan(CATALOG.length / 4);
    for (const c of rare) expect(c.unlock!.how.length).toBeGreaterThan(8);
    for (const c of rare) expect(isUnlocked(c)).toBe(false);
    expect(isUnlocked(rare[0], new Set([`${rare[0]!.cat}:${rare[0]!.id}`]))).toBe(true);
  });

  it('has a name for every look part', () => {
    for (const [cat, ids] of Object.entries(LOOK_PARTS)) for (const id of ids) expect(cosItem(cat as 'hair', id), `${cat}:${id}`).toBeTruthy();
    const keys = CATALOG.map((c) => `${c.cat}:${c.id}`);
    expect(new Set(keys).size).toBe(keys.length);
  });
});

describe('looks and skins', () => {
  it('draws every premade and many random looks with a fully opaque base layer', () => {
    for (const look of PREMADE) expect(baseIsOpaque(drawSkin(look), look.arms !== 'classic')).toBe(true);
    const r = rng(5);
    for (let i = 0; i < 200; i++) {
      const look = randomLook(r);
      expect(baseIsOpaque(drawSkin(look, i), look.arms !== 'classic')).toBe(true);
    }
  });

  it('draws the same pixels for the same look', () => {
    expect(drawSkin(PREMADE[3]!)).toEqual(drawSkin(PREMADE[3]!));
  });

  it('round-trips look codes and rejects bad ones', () => {
    const r = rng(9);
    for (let i = 0; i < 50; i++) {
      const a: Appearance = { look: randomLook(r), upload: i % 3 ? '' : '0123456789abcdef', cape: 'leaf', hat: 'cap', acc: 'glasses' };
      expect(parseAppearance(encodeAppearance(a))).toEqual(a);
    }
    expect(parseAppearance('s5')!.look).toEqual(PREMADE[4]);
    for (const bad of ['', 'a1', 's0', 's25', 'a1.x', 'a1.s.zzzzzz.3a2414.fringe.4a6fa8.plain.jacket.2f5fbf.e9e5da.pants.2a2f3d.sneakers.2b2b31.d9d4ca.none.none.none.',
      'a1.s.e0ac7e.3a2414.wings.4a6fa8.plain.jacket.2f5fbf.e9e5da.pants.2a2f3d.sneakers.2b2b31.d9d4ca.none.none.none.', 'x'.repeat(500), 42, null]) {
      expect(parseAppearance(bad)).toBeNull();
    }
    expect(appearanceOf('nonsense', 's3').look).toEqual(PREMADE[2]);
  });

  it('removes locked rare items from a look code and keeps free ones', () => {
    const a: Appearance = { look: PREMADE[0]!, upload: '', cape: 'royal', hat: 'crown', acc: 'scarf' };
    const clean = parseAppearance(cleanSkinCode(encodeAppearance(a), 's2'))!;
    expect(clean.cape).toBe('none');
    expect(clean.hat).toBe('none');
    expect(clean.acc).toBe('scarf');
    expect(cleanSkinCode('s20', 's2')).toBe('s2'); // a rare premade
    expect(cleanSkinCode('s9', 's2')).toBe('s9');
    expect(cleanSkinCode('<script>', 's4')).toBe('s4');
  });

  it('makes an uploaded skin safe: see-through base pixels are filled', () => {
    const img = drawSkin(PREMADE[0]!);
    for (let x = 8; x < 16; x++) img[(10 * 64 + x) * 4 + 3] = 0; // a hole in the face
    expect(baseIsOpaque(img, true)).toBe(false);
    expect(makeSkinSafe(img, true)).toBe(8);
    expect(baseIsOpaque(img, true)).toBe(true);
  });
});

describe('gear codes', () => {
  it('round-trips and strips locked items', () => {
    const g = { ...defaultGear(), trail: 'ember', kill: 'firework', title: 'duelist', namecolor: 'mint' };
    expect(gearOf(encodeGear(g))).toEqual(g);
    const rare = { ...g, trail: 'star', title: 'champion', namecolor: 'gold', kill: 'souls' };
    expect(gearOf(cleanGearCode(encodeGear(rare)))).toEqual({ ...g, trail: 'none', title: defaultGear().title, namecolor: 'white', kill: 'burst' });
    expect(gearOf('garbage')).toEqual(defaultGear());
  });
});

describe('premade ids', () => {
  it('lists s1 to s24', () => {
    expect(PREMADE_IDS[0]).toBe('s1');
    expect(PREMADE_IDS.length).toBe(PREMADE.length);
  });
});
