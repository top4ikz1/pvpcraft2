/**
 * What the parts of the in-game display look like (section 22: every HUD element; owner 2026-12-10: "an INSANE
 * customization of like EVERYTHING in the game"): the shape and colour of the hearts, the hotbar's frame, the frame
 * round the held item, the attack charge, the hit marker, damage numbers, the combo counter and the score. Looks only:
 * every style shows the same information, and none shows more than another (section 26).
 * Free of the page, so the unit tests can run it; game/hud-art.ts draws it.
 */

export type Opt = { id: string; label: string };
const opts = (...o: [string, string][]): Opt[] => o.map(([id, label]) => ({ id, label }));

export const HEART_SHAPES = opts(['classic', 'Classic'], ['flat', 'Flat'], ['gem', 'Gem'], ['crystal', 'Crystal'], ['star', 'Star'], ['drop', 'Drop'], ['pearl', 'Pearl'], ['shield', 'Shield'], ['block', 'Block'], ['bar', 'Solid bar']);
export const BAR_STYLES = opts(['stone', 'Stone'], ['iron', 'Iron'], ['gold', 'Gold'], ['wood', 'Wood'], ['crimson', 'Crimson'], ['emerald', 'Emerald'], ['amethyst', 'Amethyst'], ['ice', 'Ice'], ['night', 'Night'], ['accent', 'Accent color'], ['glass', 'Glass'], ['bare', 'Slots only']);
export const SEL_STYLES = opts(['frame', 'Frame'], ['thin', 'Thin line'], ['corners', 'Corners'], ['under', 'Underline'], ['glow', 'Glow'], ['lift', 'Raised']);
export const CHARGE_STYLES = opts(['bar', 'Bar'], ['thick', 'Big bar'], ['ring', 'Ring'], ['side', 'Side bar'], ['brackets', 'Brackets'], ['sword', 'Sword'], ['hotbar', 'By the hotbar']);
export const MARK_STYLES = opts(['x', 'Cross'], ['plus', 'Plus'], ['ring', 'Ring'], ['corners', 'Corners'], ['burst', 'Burst'], ['diamond', 'Diamond'], ['dots', 'Dots'], ['blade', 'Slash']);
export const NUM_STYLES = opts(['shadow', 'Clean'], ['pixel', 'Pixel'], ['outline', 'Bold outline'], ['tag', 'Tag'], ['heart', 'With a heart'], ['minus', 'Minus sign']);
export const NUM_MOVES = opts(['drift', 'Drift up'], ['pop', 'Pop'], ['fall', 'Fall'], ['still', 'Stay']);
export const COMBO_STYLES = opts(['stack', 'Stacked'], ['times', 'x4'], ['badge', 'Badge'], ['fire', 'Flame'], ['pips', 'Pips'], ['small', 'Small']);
export const SCORE_STYLES = opts(['panel', 'Panel'], ['slim', 'Slim'], ['dark', 'Dark'], ['plain', 'No panel'], ['pips', 'Rounds only']);

export interface HudStyle {
  hearts: string;
  /** Colour of your hearts (hex), '' is the red. */
  heartC: string;
  /** Colour of the other player's hearts, '' is the same as yours. */
  oppC: string;
  bar: string;
  sel: string;
  charge: string;
  mark: string;
  /** Hit marker colours: a normal hit ('' white) and a critical one ('' gold), and its size. */
  markC: string;
  markCrit: string;
  markS: number;
  num: string;
  /** Damage number colours: yours ('' white), critical ('' gold), damage to you ('' pink). */
  numC: string;
  numCrit: string;
  numThem: string;
  numS: number;
  numMove: string;
  combo: string;
  score: string;
}

export const HUD_STYLE_DEFAULT: HudStyle = {
  hearts: 'classic', heartC: '', oppC: '', bar: 'stone', sel: 'frame', charge: 'bar', mark: 'x', markC: '', markCrit: '', markS: 1,
  num: 'shadow', numC: '', numCrit: '', numThem: '', numS: 1, numMove: 'drift', combo: 'stack', score: 'panel',
};

const LISTS: Partial<Record<keyof HudStyle, Opt[]>> = {
  hearts: HEART_SHAPES, bar: BAR_STYLES, sel: SEL_STYLES, charge: CHARGE_STYLES, mark: MARK_STYLES, num: NUM_STYLES, numMove: NUM_MOVES, combo: COMBO_STYLES, score: SCORE_STYLES,
};
const COLORS: (keyof HudStyle)[] = ['heartC', 'oppC', 'markC', 'markCrit', 'numC', 'numCrit', 'numThem'];
const SIZES: (keyof HudStyle)[] = ['markS', 'numS'];
export const HUD_SIZE_MIN = 0.6, HUD_SIZE_MAX = 2;

/** Anything read from storage, the account or a code: only known styles, hex colours and sizes in range get through. */
export function cleanHudStyle(v: unknown): HudStyle {
  const out: Record<string, unknown> = { ...HUD_STYLE_DEFAULT };
  if (!v || typeof v !== 'object' || Array.isArray(v)) return out as unknown as HudStyle;
  const r = v as Record<string, unknown>;
  for (const [k, list] of Object.entries(LISTS)) if (list!.some((o) => o.id === r[k])) out[k] = r[k];
  for (const k of COLORS) if (typeof r[k] === 'string' && /^[0-9a-f]{6}$/.test(r[k] as string)) out[k] = r[k];
  for (const k of SIZES) if (typeof r[k] === 'number' && Number.isFinite(r[k])) out[k] = Math.round(Math.min(HUD_SIZE_MAX, Math.max(HUD_SIZE_MIN, r[k] as number)) * 100) / 100;
  return out as unknown as HudStyle;
}

/** Whole displays to start from; each sets every style and the colours of the parts that have one. */
export interface HudSet { id: string; label: string; style: Partial<HudStyle>; cross?: Record<string, unknown>; colors?: { hotbar?: string; charge?: string; combo?: string } }
export const HUD_SETS: HudSet[] = [
  { id: 'classic', label: 'Classic', style: {} },
  { id: 'clean', label: 'Clean', style: { hearts: 'flat', bar: 'glass', sel: 'thin', charge: 'bar', mark: 'corners', num: 'outline', combo: 'times', score: 'plain' }, cross: { shape: 'cross', size: 14, gap: 3, thick: 2, color: 'ffffff' } },
  { id: 'royal', label: 'Royal', style: { hearts: 'gem', heartC: 'e8334a', bar: 'gold', sel: 'corners', charge: 'sword', mark: 'diamond', markC: 'ffe28a', num: 'pixel', numC: 'ffe9a8', numCrit: 'ff8a3a', combo: 'badge', score: 'panel' }, cross: { shape: 'diamond', size: 14, gap: 0, thick: 2, color: 'ffd34d' }, colors: { hotbar: 'fff0b0', charge: 'ffd34d', combo: 'ffd34d' } },
  { id: 'frost', label: 'Frost', style: { hearts: 'crystal', heartC: '58c8ff', bar: 'ice', sel: 'glow', charge: 'ring', mark: 'burst', markC: 'c9f1ff', markCrit: '58c8ff', num: 'outline', numC: 'd8f5ff', numCrit: '58c8ff', combo: 'times', score: 'slim' }, cross: { shape: 'crossdot', size: 18, gap: 4, thick: 2, color: 'aee9ff' }, colors: { hotbar: '9fe3ff', charge: '9fe3ff', combo: '9fe3ff' } },
  { id: 'ember', label: 'Ember', style: { hearts: 'drop', heartC: 'ff6a2a', bar: 'crimson', sel: 'frame', charge: 'brackets', mark: 'x', markC: 'ffb27a', markCrit: 'ff4a2a', num: 'pixel', numC: 'ffd0a6', numCrit: 'ff5a2a', combo: 'fire', score: 'dark' }, cross: { shape: 'x', size: 16, gap: 3, thick: 2, color: 'ff9a4a' }, colors: { hotbar: 'ff9a4a', charge: 'ff9a4a', combo: 'ff9a4a' } },
  { id: 'forest', label: 'Forest', style: { hearts: 'pearl', heartC: '6fd04a', bar: 'wood', sel: 'under', charge: 'thick', mark: 'plus', markC: 'c8f0a8', num: 'heart', numC: 'e4ffd0', combo: 'pips', score: 'slim' }, cross: { shape: 'circle', size: 18, gap: 0, thick: 2, color: 'a6e05a' }, colors: { hotbar: 'a6e05a', charge: 'a6e05a', combo: 'a6e05a' } },
  { id: 'violet', label: 'Violet', style: { hearts: 'star', heartC: 'b07aff', bar: 'amethyst', sel: 'glow', charge: 'ring', mark: 'dots', markC: 'e2ceff', markCrit: 'ff8af0', num: 'tag', numCrit: 'ff8af0', combo: 'badge', score: 'dark' }, cross: { shape: 'brackets', size: 20, gap: 0, thick: 2, color: 'd0b3ff' }, colors: { hotbar: 'd0b3ff', charge: 'd0b3ff', combo: 'd0b3ff' } },
  { id: 'midnight', label: 'Midnight', style: { hearts: 'bar', heartC: 'e8edf8', bar: 'night', sel: 'under', charge: 'side', mark: 'blade', num: 'minus', combo: 'small', score: 'pips' }, cross: { shape: 'dot', size: 8, gap: 0, thick: 2, color: 'ffffff' }, colors: { hotbar: 'ffffff', charge: 'e8edf8', combo: 'e8edf8' } },
];

/** Colours offered for hearts, markers and numbers; '' first is the part's own. */
export const STYLE_COLORS = ['ffffff', 'ff5a5f', 'ff8a3a', 'ffd34d', 'a6e05a', '4fd06a', '3ed6c0', '58c8ff', '4c8dff', 'b07aff', 'ff8ac2'];

/** The mouse pointer in the menus (core/pointer.ts draws it). */
export const POINTERS = opts(['system', 'Your computer\'s'], ['arrow', 'Pixel arrow'], ['sword', 'Sword'], ['glove', 'Glove'], ['cross', 'Crosshair'], ['shard', 'Shard'], ['wand', 'Wand']);

export const mixHex = (a: string, b: string, t: number): string => {
  const c = (h: string, i: number) => parseInt(h.slice(i, i + 2), 16);
  return [0, 2, 4].map((i) => Math.round(c(a, i) + (c(b, i) - c(a, i)) * t).toString(16).padStart(2, '0')).join('');
};

/** A colour that is close to the gold of absorption hearts: those then turn light blue, so they still stand apart. */
export function nearGold(hex: string): boolean {
  if (!hex) return false;
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
  return r > 190 && g > 130 && g < 245 && b < 150;
}
