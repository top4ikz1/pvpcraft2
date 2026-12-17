/**
 * The cosmetics other players see besides the character (spec section 22): weapon look, shield design, swing trail,
 * hit particles, kill effect, victory pose, title and name color. Like the look, they travel as one short code that
 * the server checks, and a rare item nobody has earned is replaced by the default.
 */
import { cosItem, isUnlocked, type Cat } from './catalog.ts';
import { appearanceOf, encodeAppearance, PREMADE_IDS, type Appearance } from './look.ts';

export interface Gear {
  weapon: string;
  shield: string;
  trail: string;
  hitfx: string;
  kill: string;
  pose: string;
  /** '' shows no title. */
  title: string;
  namecolor: string;
}

const FIELDS: [keyof Gear, Cat][] = [
  ['weapon', 'weapon'], ['shield', 'shield'], ['trail', 'trail'], ['hitfx', 'hitfx'], ['kill', 'kill'], ['pose', 'pose'], ['title', 'title'], ['namecolor', 'namecolor'],
];

export function defaultGear(): Gear {
  return { weapon: 'standard', shield: 'plain', trail: 'none', hitfx: 'sparks', kill: 'burst', pose: 'salute', title: '', namecolor: 'white' };
}

export function encodeGear(g: Gear): string {
  return ['g1', ...FIELDS.map(([k]) => g[k])].join('.');
}

/** Read a gear code; unknown items fall back to the defaults. Never throws. */
export function gearOf(code: unknown): Gear {
  const out = defaultGear();
  if (typeof code !== 'string' || code.length > 160) return out;
  const f = code.split('.');
  if (f[0] !== 'g1') return out;
  FIELDS.forEach(([k, cat], i) => {
    const v = f[i + 1] ?? '';
    if (k === 'title' && v === '') out.title = '';
    else if (cosItem(cat, v)) out[k] = v;
  });
  return out;
}

/** Replace anything locked with the default (server and client both run this). */
export function cleanGear(g: Gear, earned: ReadonlySet<string> = new Set()): Gear {
  const d = defaultGear();
  const out = { ...g };
  for (const [k, cat] of FIELDS) {
    if (k === 'title' && g.title === '') continue;
    if (!isUnlocked(cosItem(cat, g[k]), earned)) out[k] = d[k];
  }
  return out;
}

export function cleanAppearance(a: Appearance, earned: ReadonlySet<string> = new Set()): Appearance {
  const out = { ...a, look: { ...a.look } };
  if (!isUnlocked(cosItem('cape', a.cape), earned)) out.cape = 'none';
  if (!isUnlocked(cosItem('hat', a.hat), earned)) out.hat = 'none';
  if (!isUnlocked(cosItem('acc', a.acc), earned)) out.acc = 'none';
  return out;
}

/**
 * The checked codes the server sends to other players. A premade id that is rare and not earned becomes s1; a bad
 * code becomes the player's default look.
 */
export function cleanSkinCode(code: unknown, fallback: string, earned: ReadonlySet<string> = new Set()): string {
  if (typeof code === 'string' && PREMADE_IDS.includes(code)) return isUnlocked(cosItem('skin', code), earned) ? code : fallback;
  const a = appearanceOf(code, fallback);
  if (typeof code !== 'string' || !code.startsWith('a1.')) return fallback;
  return encodeAppearance(cleanAppearance(a, earned));
}

export function cleanGearCode(code: unknown, earned: ReadonlySet<string> = new Set()): string {
  return encodeGear(cleanGear(gearOf(code), earned));
}
