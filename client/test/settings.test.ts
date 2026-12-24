/** The settings store: what fits in an account, what a second person on this computer keeps, and what bad data becomes. */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const store = vi.hoisted(() => {
  const m = new Map<string, string>();
  const g = globalThis as Record<string, unknown>;
  g['localStorage'] = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
  g['matchMedia'] = () => ({ matches: false });
  g['addEventListener'] ??= () => {};
  return m;
});

import { ACTIONS, DEFS, PRESETS_MAX, defaults, settings, type Settings } from '../src/core/settings.ts';
import { BADGES_MAX, CROSS_SHAPES, HUD_PARTS, SHOWCASE, SHOWCASE_MAX, crossCode, encodeBanner, BANNER_COLORS, BANNER_EMBLEMS, BANNER_PATTERNS } from '../src/core/custom.ts';
import { HUD_STYLE_DEFAULT } from '../src/core/hud-style.ts';
import { CATALOG, itemsOf, type Cat } from '../../shared/src/cosmetics/catalog.ts';
import { GEAR_CODE_MAX, cleanGearCode, encodeGear, type Gear } from '../../shared/src/cosmetics/gear.ts';
import { LOOK_CODE_MAX, encodeAppearance, type Appearance } from '../../shared/src/cosmetics/look.ts';
import { ROSTER } from '../../shared/src/bot/roster.ts';
import { ARENAS } from '../../shared/src/world/maps.ts';
import { KITS } from '../../shared/src/config/game.ts';

/** The longest id of a category: the most room a pick can take. */
const long = (cat: Cat) => itemsOf(cat).map((c) => c.id).sort((a, b) => b.length - a.length)[0]!;
const C = 'abcdef';
const appearance = {
  upload: '0123456789abcdef', cape: long('cape'), hat: long('hat'), acc: long('acc'), capeC: C, capeC2: C, hatC: C, accC: C,
  look: { arms: 'classic', skin: C, hair: C, hairStyle: long('hair'), eyes: C, face: long('face'), top: long('top'), topColor: C, detail: C, bottom: long('bottom'), bottomColor: C, shoes: long('shoes'), shoeColor: C, sole: C },
} as Appearance;
const weapon = long('weapon');
const gear = {
  weapon, shield: long('shield'), trail: long('trail'), hitfx: long('hitfx'), kill: long('kill'), pose: long('pose'), title: long('title'), namecolor: long('namecolor'),
  trailC: C, hitC: C, killC: C, shieldC: C, shieldC2: C, gripC: C, axe: weapon, mace: weapon, spear: weapon, bow: weapon,
} as Gear;
const by = (l: readonly (readonly [string, string])[]) => [...l].map(([id]) => id).sort((a, b) => b.length - a.length)[0]!;

/** Everything a player could possibly have changed, each as long as it gets. */
function fullest(): Settings {
  const skin = encodeAppearance(appearance), g = encodeGear(gear);
  const banner = encodeBanner({ base: by(BANNER_COLORS), pattern: by(BANNER_PATTERNS), pcolor: by(BANNER_COLORS), emblem: by(BANNER_EMBLEMS), ecolor: by(BANNER_COLORS) });
  const emotes = itemsOf('emote').map((c) => c.id).sort((a, b) => b.length - a.length).slice(0, 4);
  const badges = itemsOf('badge').map((c) => c.id).sort((a, b) => b.length - a.length).slice(0, BADGES_MAX);
  const s = defaults();
  return {
    ...s, skin, gear: g, banner, emotes, badges, hitSound: long('hitsound'), setupDone: true, tutorialDone: true, accent: C, pointer: 'glove', pointerC: C,
    showcase: SHOWCASE.map((x) => x.id).sort((a, b) => b.length - a.length).slice(0, SHOWCASE_MAX),
    presets: Array.from({ length: PRESETS_MAX }, (_, i) => ({ name: `A preset name of 24 le ${i % 10}`, skin, gear: g, hitSound: long('hitsound'), emotes, badges, banner })),
    hudStyle: { ...HUD_STYLE_DEFAULT, heartC: C, oppC: C, markC: C, markCrit: C, numC: C, numCrit: C, numThem: C, markS: 1.25, numS: 1.25 },
    hudLayout: Object.fromEntries(HUD_PARTS.map((p) => [p.id, { x: 0.123, y: 0.568, s: 1.25, o: 0.85, c: C }])),
    cross: { ...s.cross, shape: CROSS_SHAPES.at(-1)!.id, size: 33, color: C, a: 0.85, px: crossCode(Array.from({ length: 225 }, (_, i) => i % 3 === 0)) },
    slotOrder: Object.fromEntries(Object.keys(KITS).map((k) => [k, [5, 4, 3, 2, 1, 0, 8, 7, 6]])),
    keys: Object.fromEntries(ACTIONS.map((a) => [a.id, 'ControlRight'])) as Settings['keys'],
    queueKits: Object.keys(KITS), favMaps: [...ARENAS], tipsSeen: Array.from({ length: 40 }, (_, i) => `tip-number-${i}`),
    hiddenSkins: Array.from({ length: 64 }, (_, i) => i.toString(16).padStart(16, '0')),
    botRecord: Object.fromEntries(ROSTER.map((b) => [b.id, [1234, 1234]])),
    lessons: Object.fromEntries(Array.from({ length: 16 }, (_, i) => [`lesson-name-${i}`, 3])),
    unlockSeen: { v: 1, p: Object.fromEntries([...new Set(CATALOG.flatMap((c) => (c.unlock?.need ? [c.unlock.need.stat] : [])))].map((k) => [k, 123456])) },
  } as Settings;
}

beforeEach(() => {
  store.clear();
  settings.newPerson();
});

describe('settings in the account', () => {
  it('codes at their longest stay inside their own limits', () => {
    expect(encodeAppearance(appearance).length).toBeLessThanOrEqual(LOOK_CODE_MAX);
    expect(encodeGear(gear).length).toBeLessThanOrEqual(GEAR_CODE_MAX);
    expect(cleanGearCode(encodeGear(gear), new Set(itemsOf('weapon').concat(...(['shield', 'trail', 'hitfx', 'kill', 'pose', 'title', 'namecolor'] as Cat[]).map((c) => itemsOf(c))).map((c) => `${c.cat}:${c.id}`)))).toContain(gear.title);
  });
  it('ten full presets and everything else fit in the 16,000 characters the server takes', () => {
    const size = JSON.stringify(fullest()).length;
    expect(size).toBeLessThan(16_000);
  });
  it('everything comes back from the account as it was sent', () => {
    const f = fullest(), before = JSON.parse(JSON.stringify(f)) as Record<string, unknown>;
    settings.fromServer(before);
    const now = JSON.parse(JSON.stringify(settings.s)) as Record<string, unknown>;
    for (const k of Object.keys(before)) expect(now[k], k).toEqual(before[k]);
  });
  it('repairs broken values', () => {
    settings.fromServer({ unlockSeen: { v: 'x', p: [] }, hudStyle: 'big', pointer: 'virus', pointerC: 'red', itemSize: 99, itemY: 'up', presets: [{ name: 'a' }, null], queueKits: 'sword', setupStep: 3 });
    const s = settings.s, d = defaults();
    expect([s.unlockSeen, s.hudStyle, s.pointer, s.pointerC, s.itemSize, s.itemY, s.presets, s.queueKits]).toEqual([null, d.hudStyle, 'system', '', 1.3, 0, [], d.queueKits]);
    settings.fromServer({ unlockSeen: { v: 1, p: { wins: 3, crits: 'many' } } });
    expect(settings.s.unlockSeen).toEqual({ v: 1, p: { wins: 3 } });
  });
});

describe('another person on this computer', () => {
  it('keeps how the computer is set up and nothing of the last player', () => {
    const f = fullest();
    settings.fromServer(JSON.parse(JSON.stringify({ ...f, sens: 2.1, volMaster: 0.35, quality: 'high', reducedMotion: true })) as Record<string, unknown>);
    settings.newPerson();
    const s = settings.s, d = defaults();
    expect([s.sens, s.volMaster, s.quality, s.reducedMotion, s.keys.jump, s.accent, s.pointer]).toEqual([2.1, 0.35, 'high', true, 'ControlRight', C, 'glove']);
    for (const k of ['skin', 'gear', 'presets', 'banner', 'badges', 'emotes', 'hudStyle', 'hudLayout', 'cross', 'slotOrder', 'lessons', 'botRecord', 'unlockSeen', 'tipsSeen', 'hiddenSkins', 'setupDone', 'setupStep', 'tutorialDone', 'lastKit', 'itemSize'] as const) expect(s[k], k).toEqual(d[k]);
  });
  it('has a default for every setting shown in Settings', () => {
    for (const x of DEFS) expect(defaults()[x.key], x.key).toBeDefined();
  });
});

describe('the saved part of the mod menu', () => {
  it('keeps what is good and drops the rest', async () => {
    const { cleanModPrefs, modPrefs, MOD_TOOLS, SETS_MAX, SPOTS_MAX } = await import('../src/game/mod-list.ts');
    expect(cleanModPrefs(undefined)).toEqual(modPrefs());
    expect(cleanModPrefs('x')).toEqual(modPrefs());
    const spot = { name: 'Bridge', x: 1, y: 2, z: 3 };
    const p = cleanModPrefs({
      key: '<b>', favs: ['fly', 'fly', 'nope', 7], keys: { fly: 'KeyG', nope: 'KeyH', god: '<i>' },
      sets: [...Array.from({ length: 12 }, (_, i) => ({ name: `Set ${i}`.padEnd(60, 'x'), data: { 'fly@me': true, 'speed@them': 2, nope: 1, zoom: { a: 1 } } })), null, { data: {} }],
      spots: { meadow: [spot, { name: 'bad', x: 'a', y: 0, z: 0 }, spot, spot, spot, spot, spot], empty: [], broken: 3 },
    });
    expect(p.key).toBe('ShiftRight');
    expect(p.favs).toEqual(['fly']);
    expect(p.keys).toEqual({ fly: 'KeyG' });
    expect(p.sets).toHaveLength(SETS_MAX);
    expect(p.sets[0]!.name).toHaveLength(24);
    expect(p.sets[0]!.data).toEqual({ 'fly@me': true, 'speed@them': 2 });
    expect(Object.keys(p.spots)).toEqual(['meadow']);
    expect(p.spots['meadow']).toHaveLength(SPOTS_MAX);
    expect(new Set(MOD_TOOLS.map((t) => t.id)).size).toBe(MOD_TOOLS.length);
  });
  it('comes back from the account the way it went', async () => {
    const { cleanModPrefs, modPrefs } = await import('../src/game/mod-list.ts');
    const p = { ...modPrefs(), keys: { fly: 'KeyG' }, sets: [{ name: 'Air', data: { 'fly@me': true } }], spots: { meadow: [{ name: 'A', x: 1.5, y: 2, z: 3 }] } };
    expect(cleanModPrefs(JSON.parse(JSON.stringify(p)))).toEqual(p);
  });
});
