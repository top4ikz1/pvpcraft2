/**
 * Customization data (spec section 22) that needs no page: the HUD layout, the crosshair, hotbar order per kit, the
 * profile banner, showcased stats, the menu background and the settings code. Every value read from storage, the
 * account or a pasted code goes through a clean...() function here, so a bad value can only fall back to a default.
 * Kept free of the DOM so the unit tests can run it (client/test/custom.test.ts).
 */

// ------------------------------------------------------------------ HUD layout (drag, resize, recolor, fade, hide)

export type HudPart = 'score' | 'target' | 'ping' | 'charge' | 'combo' | 'hearts' | 'armor' | 'effects' | 'hotbar' | 'chat';

/** One element's changes from the default; anything left out stays as it was. */
export interface HudPlace {
  /** Centre, as a share of the screen's width and height. Both or neither. */
  x?: number;
  y?: number;
  /** Size, 0.5 to 2. */
  s?: number;
  /** Fade: 0.15 to 1. */
  o?: number;
  /** Colour as hex without #, on elements that have one. */
  c?: string;
  hide?: boolean;
}
export type HudLayout = Partial<Record<HudPart, HudPlace>>;

/**
 * The elements the editor offers, in the order it lists them. `color` is the CSS variable a colour change sets (only
 * where the element has a colour of its own) with its default. `setting` names an older on/off setting that Hide
 * uses instead, so the two never disagree.
 */
export const HUD_PARTS: { id: HudPart; label: string; color?: { v: string; def: string }; setting?: 'hudPing' | 'hudCombo' }[] = [
  { id: 'score', label: 'Score and round', color: { v: '--you', def: '4c8dff' } },
  { id: 'target', label: "Opponent's hearts at the top", color: { v: '--them', def: 'ff5a5f' } },
  { id: 'hearts', label: 'Your health' },
  { id: 'armor', label: 'Your armor' },
  { id: 'effects', label: 'Potions and other effects' },
  { id: 'hotbar', label: 'Hotbar', color: { v: '--hc', def: '7fb0ff' } },
  { id: 'charge', label: 'Attack charge', color: { v: '--hc', def: 'c9d2e0' } },
  { id: 'combo', label: 'Combo counter', color: { v: '--hc', def: 'ffffff' }, setting: 'hudCombo' },
  { id: 'ping', label: 'Ping', color: { v: '--hc', def: 'b9c3d6' }, setting: 'hudPing' },
  { id: 'chat', label: 'Bot and emote lines' },
];

/** The colours offered for HUD elements and the crosshair (any other colour can be typed in). */
export const HUD_COLORS = ['ffffff', '4c8dff', '7cc4ff', '6fe3b4', 'a6e05a', 'ffd34d', 'ff9a4a', 'ff5a5f', 'ff8ac2', 'b79bff'];

const num = (v: unknown, lo: number, hi: number): number | undefined =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : undefined;
const hex = (v: unknown): string | undefined => (typeof v === 'string' && /^[0-9a-f]{6}$/.test(v) ? v : undefined);

export function cleanPlace(v: unknown): HudPlace | null {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const r = v as Record<string, unknown>;
  const out: HudPlace = {};
  const x = num(r['x'], 0, 1), y = num(r['y'], 0, 1);
  if (x !== undefined && y !== undefined) {
    out.x = Math.round(x * 1000) / 1000;
    out.y = Math.round(y * 1000) / 1000;
  }
  const s = num(r['s'], 0.5, 2);
  if (s !== undefined && s !== 1) out.s = Math.round(s * 100) / 100;
  const o = num(r['o'], 0.15, 1);
  if (o !== undefined && o !== 1) out.o = Math.round(o * 100) / 100;
  const c = hex(r['c']);
  if (c) out.c = c;
  if (r['hide'] === true) out.hide = true;
  return Object.keys(out).length ? out : null;
}

export function cleanLayout(v: unknown): HudLayout {
  const out: HudLayout = {};
  if (!v || typeof v !== 'object' || Array.isArray(v)) return out;
  for (const p of HUD_PARTS) {
    const pl = cleanPlace((v as Record<string, unknown>)[p.id]);
    if (pl) out[p.id] = pl;
  }
  return out;
}

// ------------------------------------------------------------------ crosshair

export type CrossShape = 'cross' | 'crossdot' | 'dot' | 'circle' | 't' | 'x' | 'ring' | 'square' | 'diamond' | 'brackets' | 'corners' | 'chevron' | 'sides' | 'own';
export interface Cross {
  shape: CrossShape;
  /** Overall width in pixels, 6 to 40. */
  size: number;
  /** Empty space in the middle, 0 to 12. */
  gap: number;
  /** Line thickness, 1 to 6. */
  thick: number;
  color: string;
  outline: boolean;
  /** How solid it is, 0.2 to 1. */
  a: number;
  /** The one you draw yourself: 15 x 15 pixels, row by row, four to a hex digit; '' is empty. */
  px: string;
}
export const CROSS_SHAPES: { id: CrossShape; label: string }[] = [
  { id: 'cross', label: 'Cross' }, { id: 'crossdot', label: 'Cross and dot' }, { id: 'dot', label: 'Dot' },
  { id: 'circle', label: 'Circle and dot' }, { id: 't', label: 'T' }, { id: 'x', label: 'X' },
  { id: 'ring', label: 'Circle' }, { id: 'sides', label: 'Two sides' }, { id: 'square', label: 'Square' }, { id: 'diamond', label: 'Diamond' },
  { id: 'brackets', label: 'Brackets' }, { id: 'corners', label: 'Corners' }, { id: 'chevron', label: 'Arrow' }, { id: 'own', label: 'Draw your own' },
];
/** Which sliders change a shape: Gap and Thickness do nothing on some. */
export const crossUses = (s: CrossShape): { gap: boolean; thick: boolean } => ({ gap: ['cross', 'crossdot', 't', 'x', 'sides'].includes(s), thick: s !== 'own' });
/** Ready-made crosshairs (Settings > HUD style); each only sets the values below, like any other. */
export const CROSS_READY: { label: string; c: Partial<Cross> }[] = [
  { label: 'Classic', c: {} },
  { label: 'Small', c: { size: 10 } },
  { label: 'Open', c: { size: 16, gap: 4 } },
  { label: 'Sniper', c: { shape: 'crossdot', size: 26, gap: 6, thick: 1 } },
  { label: 'Dot', c: { shape: 'dot', size: 8, thick: 2 } },
  { label: 'Big dot', c: { shape: 'dot', size: 10, thick: 4 } },
  { label: 'Halo', c: { shape: 'circle', size: 20, thick: 1 } },
  { label: 'Target', c: { shape: 'ring', size: 22, thick: 3 } },
  { label: 'Frame', c: { shape: 'corners', size: 22, thick: 2 } },
  { label: 'Tactical', c: { shape: 't', size: 20, gap: 4 } },
  { label: 'Blades', c: { shape: 'x', size: 20, gap: 5 } },
  { label: 'Arrow', c: { shape: 'chevron', size: 18, thick: 2 } },
  { label: 'Wide', c: { shape: 'sides', size: 28, gap: 7 } },
  { label: 'Jewel', c: { shape: 'diamond', size: 16, thick: 2 } },
];
export const CROSS_GRID = 15;
/** The crosshair the game had before the editor: an 18 px white cross, 2 px lines, a thin dark outline. */
export const CROSS_DEFAULT: Cross = { shape: 'cross', size: 18, gap: 0, thick: 2, color: 'ffffff', outline: true, a: 1, px: '' };

const PX_LEN = Math.ceil((CROSS_GRID * CROSS_GRID) / 4);
/** The drawn crosshair's pixels, on or off, and back to its code. */
export function crossPixels(px: string): boolean[] {
  return Array.from({ length: CROSS_GRID * CROSS_GRID }, (_, i) => (parseInt(px[i >> 2] ?? '0', 16) & (8 >> (i & 3))) > 0);
}
export function crossCode(on: boolean[]): string {
  let s = '';
  for (let i = 0; i < PX_LEN; i++) s += [0, 1, 2, 3].reduce((n, b) => n | (on[i * 4 + b] ? 8 >> b : 0), 0).toString(16);
  return /[^0]/.test(s) ? s : '';
}

export function cleanCross(v: unknown): Cross {
  const d = CROSS_DEFAULT;
  if (!v || typeof v !== 'object' || Array.isArray(v)) return { ...d };
  const r = v as Record<string, unknown>;
  return {
    shape: CROSS_SHAPES.some((s) => s.id === r['shape']) ? (r['shape'] as CrossShape) : d.shape,
    size: Math.round(num(r['size'], 6, 40) ?? d.size),
    gap: Math.round(num(r['gap'], 0, 12) ?? d.gap),
    thick: Math.round(num(r['thick'], 1, 6) ?? d.thick),
    color: hex(r['color']) ?? d.color,
    outline: typeof r['outline'] === 'boolean' ? r['outline'] : d.outline,
    a: Math.round((num(r['a'], 0.2, 1) ?? d.a) * 100) / 100,
    px: typeof r['px'] === 'string' && r['px'].length === PX_LEN && /^[0-9a-f]+$/.test(r['px']) ? r['px'] : '',
  };
}

/** The crosshair as SVG markup, drawn on whole pixels and centred on the screen's middle. */
export function crossSvg(c: Cross): string {
  const t = c.thick, g = Math.min(c.gap, Math.floor(c.size / 2) - 1);
  // Room for the outline; a drawing is as wide as its whole pixels make it.
  const n = (c.shape === 'own' ? CROSS_GRID * Math.max(1, Math.round(c.size / CROSS_GRID)) : c.size) + 4;
  const m = n / 2;
  const rects: [number, number, number, number][] = []; // x, y, w, h
  const arm = c.size / 2 - g;
  const cross = (top = true) => {
    if (arm <= 0) return;
    if (top) rects.push([m - t / 2, m - g - arm, t, arm]);
    rects.push([m - t / 2, m + g, t, arm]);
    rects.push([m - g - arm, m - t / 2, arm, t]);
    rects.push([m + g, m - t / 2, arm, t]);
  };
  const dotSide = c.shape === 'dot' ? Math.max(2, t * 2) : Math.max(2, t);
  const dot = () => rects.push([m - dotSide / 2, m - dotSide / 2, dotSide, dotSide]);
  let ring = '';
  let ringLine = '';
  const line = (d: string) => {
    ring = `<path d="${d}" fill="none" stroke="#000" stroke-opacity=".85" stroke-width="${t + 2}" stroke-linecap="square"/>`;
    ringLine = `<path d="${d}" fill="none" stroke="#${c.color}" stroke-width="${t}"/>`;
  };
  const lo = 2 + t / 2, hi = n - lo;
  switch (c.shape) {
    case 'cross': case 'x': cross(); if (g === 0) rects.push([m - t / 2, m - t / 2, t, t]); break;
    case 'crossdot': cross(); if (g > 0) dot(); else rects.push([m - t / 2, m - t / 2, t, t]); break;
    case 't': cross(false); rects.push([m - t / 2, m - t / 2, t, t]); break;
    case 'dot': dot(); break;
    case 'sides': if (arm > 0) rects.push([m - g - arm, m - t / 2, arm, t], [m + g, m - t / 2, arm, t]); break;
    case 'square': line(`M${lo} ${lo}H${hi}V${hi}H${lo}Z`); break;
    case 'diamond': line(`M${m} ${lo}L${hi} ${m}L${m} ${hi}L${lo} ${m}Z`); break;
    case 'brackets': { const q = Math.max(2, Math.round(c.size / 4)); line(`M${lo + q} ${lo}H${lo}V${hi}H${lo + q}M${hi - q} ${lo}H${hi}V${hi}H${hi - q}`); break; }
    case 'corners': { const q = Math.max(2, Math.round(c.size / 4)); line(`M${lo} ${lo + q}V${lo}H${lo + q}M${hi - q} ${lo}H${hi}V${lo + q}M${hi} ${hi - q}V${hi}H${hi - q}M${lo + q} ${hi}H${lo}V${hi - q}`); break; }
    case 'chevron': line(`M${lo} ${m + c.size / 2 - t / 2}L${m} ${m}L${hi} ${m + c.size / 2 - t / 2}`); break;
    case 'own': {
      const on = crossPixels(c.px), k = Math.max(1, Math.round(c.size / CROSS_GRID)), o = m - (CROSS_GRID * k) / 2;
      for (let y = 0; y < CROSS_GRID; y++) for (let x = 0; x < CROSS_GRID;) {
        let w = 0;
        while (x + w < CROSS_GRID && on[y * CROSS_GRID + x + w]) w++;
        if (w) rects.push([o + x * k, o + y * k, w * k, k]);
        x += w || 1;
      }
      break;
    }
    case 'circle': case 'ring': {
      const r = Math.max(2, c.size / 2 - t / 2);
      ring = `<circle cx="${m}" cy="${m}" r="${r}" fill="none" stroke="#000" stroke-opacity=".85" stroke-width="${t + 2}"/>`;
      ringLine = `<circle cx="${m}" cy="${m}" r="${r}" fill="none" stroke="#${c.color}" stroke-width="${t}"/>`;
      if (c.shape === 'circle') dot();
      break;
    }
  }
  const rect = (r: [number, number, number, number], grow: number, fill: string) =>
    `<rect x="${r[0] - grow}" y="${r[1] - grow}" width="${r[2] + grow * 2}" height="${r[3] + grow * 2}" fill="${fill}"/>`;
  const outline = c.outline ? `${ring}${rects.map((r) => rect(r, 1, 'rgba(0,0,0,.85)')).join('')}` : '';
  const body = `${ringLine}${rects.map((r) => rect(r, 0, `#${c.color}`)).join('')}`;
  const turn = c.shape === 'x' ? ` transform="rotate(45 ${m} ${m})"` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${n}" height="${n}" viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges" aria-hidden="true"><g${turn}${c.a < 1 ? ` opacity="${c.a}"` : ''}>${outline}${body}</g></svg>`;
}

// ------------------------------------------------------------------ hotbar order per kit

/** A kit's order: position i on the hotbar shows the kit's slot order[i]. Only rearranges: items stay the same. */
export function cleanOrder(v: unknown): number[] | null {
  if (!Array.isArray(v) || (v.length !== 9 && v.length !== 6)) return null;
  // Saved when the hotbar had six slots: the three new ones stay at the end.
  if (v.length === 6) v = [...v, 6, 7, 8];
  const seen = new Set<number>();
  for (const x of v as unknown[]) {
    if (typeof x !== 'number' || !Number.isInteger(x) || x < 0 || x > 8 || seen.has(x)) return null;
    seen.add(x);
  }
  return (v as number[]).every((x, i) => x === i) ? null : [...(v as number[])];
}

export function cleanSlotOrder(v: unknown, kits: readonly string[]): Record<string, number[]> {
  const out: Record<string, number[]> = {};
  if (!v || typeof v !== 'object' || Array.isArray(v)) return out;
  for (const k of kits) {
    const o = cleanOrder((v as Record<string, unknown>)[k]);
    if (o) out[k] = o;
  }
  return out;
}

/** The order for a kit, the identity when none is saved. */
export function orderOf(all: Record<string, number[]>, kit: string): number[] {
  return all[kit] ?? [0, 1, 2, 3, 4, 5, 6, 7, 8];
}

// ------------------------------------------------------------------ profile banner

/** Banner colours: pixel-art dyes in the game's palette. */
export const BANNER_COLORS: [string, string][] = [
  ['ink', '1b2130'], ['slate', '3d4658'], ['white', 'eef1f6'], ['sky', '4c8dff'], ['teal', '2bb3a3'], ['leaf', '5aa83c'],
  ['sun', 'f2c230'], ['ember', 'f07a2a'], ['ruby', 'd8354a'], ['rose', 'f07ab8'], ['violet', '8a63e6'], ['earth', '8a5a36'],
  ['ash', '8a93a6'], ['lime', 'a6e05a'], ['aqua', '58d6e0'], ['navy', '1f3f8f'], ['wine', '7a1f2e'], ['bronze', 'b9772a'], ['lilac', 'c9a8ff'], ['cream', 'f3e2b8'],
];
export const BANNER_PATTERNS: [string, string][] = [
  ['plain', 'Plain'], ['stripes', 'Stripes'], ['band', 'Band'], ['chevron', 'Chevron'], ['diagonal', 'Diagonal'], ['split', 'Split'],
  ['checks', 'Checks'], ['border', 'Border'], ['waves', 'Waves'], ['steps', 'Steps'], ['dots', 'Dots'], ['rays', 'Rays'],
  ['cross', 'Cross'], ['saltire', 'Big X'], ['quarters', 'Quarters'], ['fade', 'Fade'], ['bricks', 'Bricks'], ['zigzag', 'Zigzag'],
  ['scales', 'Scales'], ['stars', 'Stars'], ['diamonds', 'Diamonds'], ['edges', 'Edges'], ['bands', 'Bands'], ['mist', 'Mist'],
];
export const BANNER_EMBLEMS: [string, string][] = [
  ['none', 'None'], ['sword', 'Sword'], ['axe', 'Axe'], ['shield', 'Shield'], ['mace', 'Mace'], ['bow', 'Bow'], ['star', 'Star'],
  ['heart', 'Heart'], ['crown', 'Crown'], ['bolt', 'Bolt'], ['flame', 'Flame'], ['skull', 'Skull'], ['wing', 'Wing'], ['moon', 'Moon'],
  ['potion', 'Potion'], ['apple', 'Apple'], ['crystal', 'Crystal'], ['pick', 'Pickaxe'], ['arrow', 'Arrow'], ['eye', 'Eye'], ['paw', 'Paw'], ['leaf', 'Leaf'],
  ['snow', 'Snowflake'], ['sunny', 'Sun'], ['anchor', 'Anchor'], ['key', 'Key'], ['ghost', 'Ghost'], ['slime', 'Slime'], ['cat', 'Cat'], ['rose', 'Rose'],
];
export interface Banner { base: string; pattern: string; pcolor: string; emblem: string; ecolor: string }
export const BANNER_DEFAULT: Banner = { base: 'ink', pattern: 'chevron', pcolor: 'sky', emblem: 'sword', ecolor: 'white' };

const isColor = (v: string) => BANNER_COLORS.some(([id]) => id === v);

/** A banner as a short code: "b1.base.pattern.pcolor.emblem.ecolor". */
export function encodeBanner(b: Banner): string {
  return ['b1', b.base, b.pattern, b.pcolor, b.emblem, b.ecolor].join('.');
}
export function decodeBanner(code: unknown): Banner {
  const p = typeof code === 'string' ? code.split('.') : [];
  const d = BANNER_DEFAULT;
  if (p[0] !== 'b1' || p.length !== 6) return { ...d };
  return {
    base: isColor(p[1]!) ? p[1]! : d.base,
    pattern: BANNER_PATTERNS.some(([id]) => id === p[2]) ? p[2]! : d.pattern,
    pcolor: isColor(p[3]!) ? p[3]! : d.pcolor,
    emblem: BANNER_EMBLEMS.some(([id]) => id === p[4]) ? p[4]! : d.emblem,
    ecolor: isColor(p[5]!) ? p[5]! : d.ecolor,
  };
}
export function cleanBanner(code: unknown): string {
  return encodeBanner(decodeBanner(code));
}
export function bannerColor(id: string): string {
  return BANNER_COLORS.find(([c]) => c === id)?.[1] ?? '1b2130';
}

// ------------------------------------------------------------------ showcased stats and badges

export const SHOWCASE: { id: string; label: string }[] = [
  { id: 'wins', label: 'Wins' }, { id: 'winrate', label: 'Win rate' }, { id: 'streak', label: 'Best streak' },
  { id: 'played', label: 'Duels' }, { id: 'accuracy', label: 'Accuracy' }, { id: 'crits', label: 'Critical hits' },
  { id: 'combo', label: 'Longest combo' }, { id: 'damage', label: 'Damage dealt' }, { id: 'botwins', label: 'Bot wins' },
];
export const SHOWCASE_MAX = 4;
export const SHOWCASE_DEFAULT = ['wins', 'winrate', 'streak', 'combo'];
export const BADGES_MAX = 3;

/** Up to `max` distinct ids from `allowed`, in the order given. */
export function pickList(v: unknown, allowed: (id: string) => boolean, max: number): string[] {
  if (!Array.isArray(v)) return [];
  const out: string[] = [];
  for (const x of v) if (typeof x === 'string' && allowed(x) && !out.includes(x) && out.length < max) out.push(x);
  return out;
}

/** A showcased stat's value as the profile shows it. */
export function statValue(id: string, st: { played: number; wins: number; bestStreak: number; hits: number; swings: number; crits: number; longestCombo: number; damageDealt: number; botWins: number }): string {
  switch (id) {
    case 'wins': return String(st.wins);
    case 'winrate': return st.played ? `${Math.round((st.wins / st.played) * 100)}%` : '-';
    case 'streak': return String(st.bestStreak);
    case 'played': return String(st.played);
    case 'accuracy': return st.swings ? `${Math.round((st.hits / st.swings) * 100)}%` : '-';
    case 'crits': return String(st.crits);
    case 'combo': return String(st.longestCombo);
    case 'damage': return st.damageDealt.toFixed(0);
    case 'botwins': return String(st.botWins);
    default: return '-';
  }
}

/** Accent colours offered next to "any colour" (the theme corrects any pick for contrast). */
export const ACCENTS = ['4c8dff', '2bb3a3', '5aa83c', 'a6e05a', 'f2c230', 'f07a2a', 'd8354a', 'f07ab8', '8a63e6', '7cc4ff'];

// ------------------------------------------------------------------ menu background

export type MenuTime = 'day' | 'sunset' | 'night';
/** What the camera behind the menus does. */
export type MenuCam = 'fly' | 'spin' | 'still';
export const MENU_CAMS: { id: MenuCam; label: string }[] = [{ id: 'fly', label: 'Fly round' }, { id: 'spin', label: 'Spin' }, { id: 'still', label: 'Still' }];
export const MENU_TIMES: { id: MenuTime; label: string }[] = [{ id: 'day', label: 'Day' }, { id: 'sunset', label: 'Sunset' }, { id: 'night', label: 'Night' }];

// ------------------------------------------------------------------ settings code (section 22: export and import)

/** Progress and records stay with the account; the code carries the player's choices only. */
export const NOT_IN_CODE = ['setupDone', 'setupStep', 'tipsSeen', 'tutorialDone', 'lessons', 'botRecord', 'lastMap', 'hiddenSkins', 'modMenu', 'unlockSeen'];
const CODE_PREFIX = 'PVP2S1-';
export const CODE_MAX = 12_000;

function toB64Url(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function fromB64Url(s: string): Uint8Array {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
async function pipe(bytes: Uint8Array, stream: CompressionStream | DecompressionStream, limit: number): Promise<Uint8Array> {
  const out = new Blob([bytes as BlobPart]).stream().pipeThrough(stream);
  const reader = out.getReader();
  const parts: Uint8Array[] = [];
  let n = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    n += value.length;
    if (n > limit) {
      await reader.cancel();
      throw new Error('too large');
    }
    parts.push(value);
  }
  const all = new Uint8Array(n);
  let at = 0;
  for (const p of parts) {
    all.set(p, at);
    at += p.length;
  }
  return all;
}

/** The player's settings as one line of text to copy. */
export async function encodeSettingsCode(s: Record<string, unknown>): Promise<string> {
  const keep: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(s)) if (!NOT_IN_CODE.includes(k)) keep[k] = v;
  const raw = new TextEncoder().encode(JSON.stringify(keep));
  return CODE_PREFIX + toB64Url(await pipe(raw, new CompressionStream('deflate-raw'), 1 << 20));
}

/** Read a pasted code back. Returns the settings it holds (still to be checked by the settings store), or an error. */
export async function decodeSettingsCode(code: string): Promise<{ ok: true; settings: Record<string, unknown> } | { ok: false; error: string }> {
  const c = code.trim().replace(/\s+/g, '');
  if (!c.startsWith(CODE_PREFIX)) return { ok: false, error: 'That is not a PvPCraft 2 settings code. Codes start with PVP2S1-.' };
  if (c.length > CODE_MAX) return { ok: false, error: 'That code is too long to be a settings code.' };
  try {
    const raw = await pipe(fromB64Url(c.slice(CODE_PREFIX.length)), new DecompressionStream('deflate-raw'), 64_000);
    const v = JSON.parse(new TextDecoder().decode(raw)) as unknown;
    if (!v || typeof v !== 'object' || Array.isArray(v)) throw new Error('not an object');
    const out: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v as Record<string, unknown>)) if (!NOT_IN_CODE.includes(k)) out[k] = x;
    return { ok: true, settings: out };
  } catch {
    return { ok: false, error: 'That code is damaged or cut short. Copy the whole code and try again.' };
  }
}
