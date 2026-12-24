/**
 * Seasons (spec sections 36, 39): one week each, Monday to Monday at 00:00 UTC. Ratings and tiers stay; season points and
 * the weekly race start over. The theme and its row of rewards lasts four seasons (conflict C14). Points you collect
 * during a theme fill its row; what you did not reach goes to the shop when the theme is over, so nothing is ever gone.
 */
export const WEEK = 7 * 86_400_000;
export const DAY = 86_400_000;
/** Season 1: the week of Monday 21 December 2026. */
export const SEASON_ONE = Date.UTC(2026, 11, 21);
export const SEASONS_PER_THEME = 4;

export const seasonAt = (now: number): number => Math.max(1, Math.floor((now - SEASON_ONE) / WEEK) + 1);
export const seasonStart = (n: number): number => SEASON_ONE + (n - 1) * WEEK;
export const seasonEnd = (n: number): number => seasonStart(n + 1);
/** Days since 1970 in UTC: quests and the daily event change with it. */
export const dayAt = (now: number): number => Math.floor(now / DAY);
export const dayEnd = (now: number): number => (dayAt(now) + 1) * DAY;

export type ThemeId = 'frost' | 'clock' | 'sea' | 'stars';
/** A reward on the row: an item ("cat:id"), or coins. */
export type Step = { at: number; item: string } | { at: number; coins: number };
export interface Theme { id: ThemeId; name: string; say: string; color: string; icon: string; /** An arena whose picture stands for it. */ map: string; steps: Step[] }

/** Season points for each step of a row. Four weeks, a few evenings each, reach the end. */
const AT = [60, 180, 350, 550, 800, 1100, 1450, 1850, 2300, 2800];
const row = (r: (string | number)[]): Step[] => r.map((x, i) => (typeof x === 'number' ? { at: AT[i]!, coins: x } : { at: AT[i]!, item: x }));

export const THEMES: Theme[] = [
  { id: 'frost', name: 'Frostfall', say: 'Snow on every roof and ice under your boots', color: '7cc8ff', icon: 'cloud', map: 'frost_fair', steps: row(['title:frostbit', 75, 'badge:snowflake', 'shield:icicle', 125, 'trail:frostline', 'hat:earmuffs', 200, 'kill:iceburst', 'cape:blizzard']) },
  { id: 'clock', name: 'Clockwork', say: 'Brass, steam and a thousand little gears', color: 'e0a24a', icon: 'gear', map: 'clockface', steps: row(['title:tinkerer', 75, 'badge:cog', 'shield:gearwork', 125, 'trail:brass', 'hat:goggles', 200, 'kill:cogs', 'cape:clockface']) },
  { id: 'sea', name: 'Deep Sea', say: 'Down where the light turns green', color: '3fd0c0', icon: 'jump', map: 'krakens_cove', steps: row(['title:deepdiver', 75, 'badge:anchor', 'shield:tidewall', 125, 'trail:current', 'hat:shark', 200, 'kill:tentacles', 'cape:kraken']) },
  { id: 'stars', name: 'Starfall', say: 'A sky full of falling stars', color: 'b08cff', icon: 'star', map: 'moonfall', steps: row(['title:stargazer', 75, 'badge:comet', 'shield:galaxy', 125, 'trail:meteor', 'hat:antenna', 200, 'kill:supernova', 'cape:nebula']) },
];
/** The number of the theme's turn (0, 1, 2 ...): points of an earlier turn do not count for this one. */
export const turnOf = (season: number): number => Math.floor((season - 1) / SEASONS_PER_THEME);
export const themeOf = (season: number): Theme => THEMES[turnOf(season) % THEMES.length]!;
export const themeEnds = (season: number): number => seasonStart((turnOf(season) + 1) * SEASONS_PER_THEME + 1);
/** Which theme an item belongs to, with its step; undefined for everything else. */
export function themeOfItem(key: string): { theme: Theme; step: number } | undefined {
  for (const theme of THEMES) {
    const step = theme.steps.findIndex((s) => 'item' in s && s.item === key);
    if (step >= 0) return { theme, step };
  }
  return undefined;
}

/** What the first three of a week's race get, and everybody who took part properly. */
export const RACE = { coins: [300, 200, 100], rest: 40, least: 100 } as const;
