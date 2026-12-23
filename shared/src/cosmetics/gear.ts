/**
 * The cosmetics other players see besides the character (spec section 22): weapon look, shield design, swing trail,
 * hit particles, kill effect, victory pose, title and name color, your own colors on them, and a different look for
 * single weapons. Like the look, they travel as one short code that the server checks, and a rare item its player has
 * not earned is replaced by the default.
 */
import { cosItem, isUnlocked, type Cat } from './catalog.ts';
import { appearanceOf, encodeAppearance, PREMADE_IDS, type Appearance } from './look.ts';

/** The weapons that can each have their own look. */
export const LOOK_WEAPONS = ['axe', 'mace', 'spear', 'bow'] as const;
export type LookWeapon = (typeof LOOK_WEAPONS)[number];
/** Your own colors on effects and gear: 6 hex digits, or '' for the item's own colors. */
export const GEAR_COLORS = ['trailC', 'hitC', 'killC', 'shieldC', 'shieldC2', 'gripC'] as const;
export type GearColor = (typeof GEAR_COLORS)[number];

export interface Gear extends Record<GearColor, string>, Record<LookWeapon, string> {
  /** The look of every weapon that has none of its own (the sword always uses it). */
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

type Main = 'weapon' | 'shield' | 'trail' | 'hitfx' | 'kill' | 'pose' | 'title' | 'namecolor';
const FIELDS: [Main, Cat][] = [
  ['weapon', 'weapon'], ['shield', 'shield'], ['trail', 'trail'], ['hitfx', 'hitfx'], ['kill', 'kill'], ['pose', 'pose'], ['title', 'title'], ['namecolor', 'namecolor'],
];
/** After the first eight fields, only as far as the last one that is set (older versions of the game skip them). */
const EXTRA: (GearColor | LookWeapon)[] = [...GEAR_COLORS, ...LOOK_WEAPONS];

/** Versions of the game from before own colors read codes up to this length; a test keeps the longest one inside it. */
export const GEAR_CODE_MAX = 160;
const HEX = /^[0-9a-f]{6}$/;

export function defaultGear(): Gear {
  return {
    weapon: 'standard', shield: 'plain', trail: 'none', hitfx: 'sparks', kill: 'burst', pose: 'salute', title: '', namecolor: 'white',
    trailC: '', hitC: '', killC: '', shieldC: '', shieldC2: '', gripC: '', axe: '', mace: '', spear: '', bow: '',
  };
}

export function encodeGear(g: Gear): string {
  const extra = EXTRA.map((k) => g[k]);
  while (extra.length && !extra[extra.length - 1]) extra.pop();
  return ['g1', ...FIELDS.map(([k]) => g[k]), ...extra].join('.');
}

/** The look for one weapon with your grip color, as item-looks.ts reads it: "leather" or "leather~ff00aa". */
export function weaponLook(g: Gear, kind: string): string {
  const own = (LOOK_WEAPONS as readonly string[]).includes(kind) ? g[kind as LookWeapon] : '';
  return (own || g.weapon) + (g.gripC ? `~${g.gripC}` : '');
}

/** An effect with your color, as fx-styles.ts reads it: "ember" or "ember~ff00aa". */
export function effectLook(g: Gear, which: 'trail' | 'hitfx' | 'kill'): string {
  const c = which === 'trail' ? g.trailC : which === 'hitfx' ? g.hitC : g.killC;
  return c ? `${g[which]}~${c}` : g[which];
}

/** The shield design with your colors: "stripes", or "stripes~ff0000~ffffff" (either may be empty). */
export function shieldLook(g: Gear): string {
  return g.shieldC || g.shieldC2 ? `${g.shield}~${g.shieldC}~${g.shieldC2}` : g.shield;
}

/** Read a gear code; unknown items fall back to the defaults. Never throws. */
export function gearOf(code: unknown): Gear {
  const out = defaultGear();
  if (typeof code !== 'string' || code.length > GEAR_CODE_MAX) return out;
  const f = code.split('.');
  if (f[0] !== 'g1') return out;
  FIELDS.forEach(([k, cat], i) => {
    const v = f[i + 1] ?? '';
    if (k === 'title' && v === '') out.title = '';
    else if (cosItem(cat, v)) out[k] = v;
  });
  EXTRA.forEach((k, i) => {
    const v = f[1 + FIELDS.length + i] ?? '';
    const color = (GEAR_COLORS as readonly string[]).includes(k);
    if (v && (color ? HEX.test(v) : cosItem('weapon', v))) out[k] = v;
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
  for (const k of LOOK_WEAPONS) if (g[k] && !isUnlocked(cosItem('weapon', g[k]), earned)) out[k] = '';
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
