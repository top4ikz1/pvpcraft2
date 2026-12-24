/**
 * What the coin shop sells (spec sections 22, 36, 37): every item with a price, at any time and always for the same coins.
 * The rewards of a season can be earned while it runs and are for sale once it is over. Looks only.
 */
import { CATALOG, type CosItem } from '../cosmetics/catalog.ts';
import { THEMES, dayAt, seasonAt, themeOf, themeOfItem, turnOf } from './season.ts';

const keyOf = (c: CosItem): string => `${c.cat}:${c.id}`;

/** What it costs now, or null: not for sale (free, earned by a goal, or a reward of this season or a later one). */
export function priceNow(c: CosItem | undefined, now: number): number | null {
  const price = c?.unlock?.price;
  if (!c || !price) return null;
  const at = themeOfItem(keyOf(c));
  if (!at) return price;
  const s = seasonAt(now);
  return at.theme !== themeOf(s) && turnOf(s) > THEMES.indexOf(at.theme) ? price : null;
}
export const forSale = (now: number): CosItem[] => CATALOG.filter((c) => priceNow(c, now) !== null);

/** Five things from different shelves to put in the window today, the same for everybody. They cost what they always cost. */
export function picksOf(now: number, n = 5): CosItem[] {
  const day = dayAt(now);
  const mix = (s: string) => { let x = 2166136261 ^ Math.imul(day, 0x9e3779b1); for (let i = 0; i < s.length; i++) x = Math.imul(x ^ s.charCodeAt(i), 16777619); x ^= x >>> 15; x = Math.imul(x, 0x2c1b3c6d); return (x ^ (x >>> 13)) >>> 0; };
  const out: CosItem[] = [];
  // Titles and name colors are only words: the window shows things with a picture.
  for (const c of forSale(now).filter((x) => x.cat !== 'title' && x.cat !== 'namecolor').sort((a, b) => mix(keyOf(a)) - mix(keyOf(b)))) {
    if (out.length < n && !out.some((o) => o.cat === c.cat)) out.push(c);
  }
  return out;
}
