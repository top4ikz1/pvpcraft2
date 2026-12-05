/**
 * What the menus say about each duel arena (sections 17, 18): its name, theme, a one-line picture of how it plays,
 * and the screenshot used on cards. Favorites (section 16) come first wherever arenas are listed.
 */
import { DUEL_MAPS } from '../../../shared/src/world/maps.ts';
import { settings } from '../core/settings.ts';

export interface MapInfo { id: string; name: string; theme: string; blurb: string; img: string }

export const MAP_INFO: Record<string, MapInfo> = {
  cloudstep: { id: 'cloudstep', name: 'Cloudstep', theme: 'Sky islands', blurb: 'Sky islands, mirrored for fairness. Watch the edges.', img: '/assets/map-cloudstep.jpg' },
  frostforge: { id: 'frostforge', name: 'Frostforge', theme: 'Lava and ice', blurb: 'A basalt island over a lava sea. Knockback slides further on the ice lane.', img: '/assets/map-frostforge.jpg' },
  vine_court: { id: 'vine_court', name: 'Vine Court', theme: 'Temple and jungle', blurb: 'A walled temple yard over the void. Pools break falls, pillars give cover.', img: '/assets/map-vine_court.jpg' },
};

export function mapInfo(id: string): MapInfo {
  return MAP_INFO[id] ?? MAP_INFO['cloudstep']!;
}

export function isFav(id: string): boolean {
  return settings.s.favMaps.includes(id);
}

/** Star or unstar an arena. */
export function toggleFav(id: string): void {
  const now = settings.s.favMaps.filter((m) => DUEL_MAPS.includes(m));
  settings.set('favMaps', now.includes(id) ? now.filter((m) => m !== id) : [...now, id]);
}

/** Duel arenas with favorites first, otherwise in the usual order. */
export function mapsInOrder(list: string[] = DUEL_MAPS): string[] {
  return [...list].sort((a, b) => Number(isFav(b)) - Number(isFav(a)) || DUEL_MAPS.indexOf(a) - DUEL_MAPS.indexOf(b));
}
