/**
 * The theme accent colour (sections 22 and 27: "UI accent color (any color, with readable-contrast correction)";
 * "Default theme: dark with one bright accent (blue until the player chooses)"). Any colour can be picked; it is
 * lifted until it stands out on the dark panels, its lighter tone always reads as text on the background (4.5:1, the
 * WCAG level for body text), and the text on accent buttons is dark or white, whichever reads better.
 */
import { settings } from './settings.ts';

export const DEFAULT_ACCENT = '4c8dff';
const BG = '0a0d14', PANEL = '121826', INK = '061226';

type RGB = [number, number, number];
const toRgb = (h: string): RGB => [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
const toHex = (c: RGB) => c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
const mix = (a: string, b: string, t: number) => {
  const x = toRgb(a), y = toRgb(b);
  return toHex([0, 1, 2].map((i) => x[i]! + (y[i]! - x[i]!) * t) as RGB);
};

/** Relative luminance (WCAG). */
export function luminance(h: string): number {
  const [r, g, b] = toRgb(h).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

/** Contrast ratio between two colours (1 to 21). */
export function contrast(a: string, b: string): number {
  const x = luminance(a), y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

export const isHex = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f]{6}$/.test(v);

export interface ThemeColors { accent: string; hi: string; lo: string; ink: string; fill: string; fillInk: string }

/** The accent and its tones for any picked colour, corrected for contrast. */
export function themeColors(pick: string): ThemeColors {
  if (!isHex(pick) || pick === DEFAULT_ACCENT) return { accent: DEFAULT_ACCENT, hi: '6ea3ff', lo: '2f6fe0', ink: INK, ...fillOf(DEFAULT_ACCENT) };
  let a = pick;
  // Lift a dark colour until it stands out on the panels (3:1, the level for buttons and outlines).
  for (let i = 0; i < 20 && contrast(a, PANEL) < 3; i++) a = mix(a, 'ffffff', 0.1);
  let hi = mix(a, 'ffffff', 0.2);
  for (let i = 0; i < 20 && contrast(hi, BG) < 4.5; i++) hi = mix(hi, 'ffffff', 0.12);
  const lo = mix(a, '000000', 0.18);
  const ink = contrast(a, INK) >= contrast(a, 'ffffff') ? INK : 'ffffff';
  return { accent: a, hi, lo, ink, ...fillOf(a) };
}

/** A button filled with the accent: a little darker so white text reads on it, or as it is with dark text. */
function fillOf(a: string): { fill: string; fillInk: string } {
  for (let t = 0; t <= 0.24; t += 0.04) {
    const f = mix(a, '000000', t);
    if (contrast(f, 'ffffff') >= 4.3) return { fill: f, fillInk: 'ffffff' };
  }
  return { fill: a, fillInk: INK };
}

/** The accent now (hex without #), for drawing: Pixels hit particles, previews. */
export function accentHex(): string {
  return themeColors(settings.s.accent).accent;
}

/** Put the accent into the page's colours (ds.css reads --accent, --accent-hi, --accent-lo, --accent-ink, --accent-rgb). */
export function applyTheme(): void {
  const t = themeColors(settings.s.accent);
  const st = document.documentElement.style;
  st.setProperty('--accent', `#${t.accent}`);
  st.setProperty('--accent-hi', `#${t.hi}`);
  st.setProperty('--accent-lo', `#${t.lo}`);
  st.setProperty('--accent-ink', `#${t.ink}`);
  st.setProperty('--fillc', `#${t.fill}`);
  st.setProperty('--fill-ink', `#${t.fillInk}`);
  st.setProperty('--accent-rgb', toRgb(t.accent).join(' '));
  // The Quick Duel card is the accent's own colour; with the default accent it keeps its bright sky blue.
  const own = settings.s.accent !== DEFAULT_ACCENT && isHex(settings.s.accent);
  for (const [k, v] of [['--qd', t.accent], ['--qd-lo', t.fill]] as const) own ? st.setProperty(k, `#${v}`) : st.removeProperty(k);
  // Menu motion (section 24: a UI motion slider); Reduce motion turns it off.
  st.setProperty('--motion', String(settings.s.reducedMotion ? 0 : settings.s.uiMotion));
}
