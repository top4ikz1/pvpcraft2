/**
 * What the menus say about each duel arena (sections 17, 18): its name, theme, a one-line picture of how it plays,
 * and the screenshot used on cards. Favorites (section 16) come first wherever arenas are listed.
 */
import { ARENAS } from '../../../shared/src/world/maps.ts';
import { settings } from '../core/settings.ts';

export type MapSize = 'small' | 'medium' | 'large' | 'huge';
export const SIZE_NAMES: Record<MapSize, string> = { small: 'Small', medium: 'Medium', large: 'Large', huge: 'Huge' };
const SIZE_ORDER: MapSize[] = ['small', 'medium', 'large', 'huge'];

export interface MapInfo { id: string; name: string; theme: string; size: MapSize; blurb: string; img: string }

export const MAP_INFO: Record<string, MapInfo> = {
  cloudstep: { id: 'cloudstep', name: 'Cloudstep', theme: 'Sky islands', size: 'medium', blurb: 'A ruined shrine with a crypt under it, a hill with a cave and a watchtower, a cherry grove, bridges to side islands. The void is on every side.', img: '/assets/map-cloudstep.jpg' },
  frostforge: { id: 'frostforge', name: 'Frostforge', theme: 'Ice', size: 'medium', blurb: 'An old forge frozen over. A rift splits the island; cross on the bridges. A glacier with an ice cave on one side, a snowy crag with a frozen waterfall on the other.', img: '/assets/map-frostforge.jpg' },
  vine_court: { id: 'vine_court', name: 'Vine Court', theme: 'Temple and jungle', size: 'medium', blurb: 'A walled temple yard over the jungle. A stepped pyramid with a crypt, a sunken court with a pool, an overgrown terrace.', img: '/assets/map-vine_court.jpg' },
  twin_spires: { id: 'twin_spires', name: 'Twin Spires', theme: 'Sky islands', size: 'large', blurb: 'Five islands, a spire on each home island and a high walkway between them over a ruined temple. Many ways round.', img: '/assets/map-twin_spires.jpg' },
  neon_crossing: { id: 'neon_crossing', name: 'Neon Crossing', theme: 'Neon night city', size: 'large', blurb: 'A city at night cut by a canal: bridges, an arcade with a roof, a container yard and a metro under the water.', img: '/assets/map-neon_crossing.jpg' },
  jungle_gates: { id: 'jungle_gates', name: 'Jungle Gates', theme: 'Temple and jungle', size: 'huge', blurb: 'A gate fort round each spawn, a stilt village, a cave hill with a crystal chamber, a forest of tree houses and a temple with a crypt.', img: '/assets/map-jungle_gates.jpg' },
  neon_districts: { id: 'neon_districts', name: 'Neon Districts', theme: 'Neon night city', size: 'huge', blurb: 'A night city of districts: towers to climb, a market, docks with a ship and a crane, a park, a railway above and a subway below.', img: '/assets/map-neon_districts.jpg' },
  blossom_shrine: { id: 'blossom_shrine', name: 'Blossom Shrine', theme: 'Sky island garden', size: 'small', blurb: 'A garden island: a pavilion in the middle, a pond with an arched bridge, a tea house on a terrace with a grotto under it.', img: '/assets/map-blossom_shrine.jpg' },
  snowfall_yard: { id: 'snowfall_yard', name: 'Snowfall Yard', theme: 'Snowy village', size: 'small', blurb: 'A snowy village square: a frozen fountain over a cellar, log cabins with a loft, a watchtower and a smithy.', img: '/assets/map-snowfall_yard.jpg' },
  neon_rooftops: { id: 'neon_rooftops', name: 'Neon Rooftops', theme: 'Neon night city', size: 'small', blurb: 'Rooftops at night: catwalks over the drop to a helipad, a tall block up a fire escape, a penthouse under each roof.', img: '/assets/map-neon_rooftops.jpg' },
  meadow_isle: { id: 'meadow_isle', name: 'Meadow Isle', theme: 'Sky islands', size: 'small', blurb: 'Open. A meadow island: a broad mound in the middle, a knoll and a pond on each side, a stream off the edge.', img: '/assets/map-meadow_isle.jpg' },
  cinder_knoll: { id: 'cinder_knoll', name: 'Cinder Knoll', theme: 'Volcano', size: 'small', blurb: 'Open. A basalt ridge between two ash fields in a lava sea: a knoll in the middle, lava pools, obsidian sheets.', img: '/assets/map-cinder_knoll.jpg' },
  moss_hollow: { id: 'moss_hollow', name: 'Moss Hollow', theme: 'Temple and jungle', size: 'medium', blurb: 'Open. A mossy plateau over the jungle: a hollow with an old sun mosaic, ridges along the sides, two pools.', img: '/assets/map-moss_hollow.jpg' },
  neon_park: { id: 'neon_park', name: 'Neon Park', theme: 'Neon night city', size: 'medium', blurb: 'Open. A park at night: a neon plaza in the middle, grassy mounds, reflecting pools, lit walks.', img: '/assets/map-neon_park.jpg' },
  highland_isle: { id: 'highland_isle', name: 'Highland Isle', theme: 'Sky islands', size: 'large', blurb: 'Open. A highland island: a ridge across the middle, a big hill and a small one on each side, ponds, meadows.', img: '/assets/map-highland_isle.jpg' },
  glacier_flats: { id: 'glacier_flats', name: 'Glacier Flats', theme: 'Ice', size: 'large', blurb: 'Open. Snowfields either side of a stone band in an icy sea: a dome, meltwater streams, frozen lakes, drifts.', img: '/assets/map-glacier_flats.jpg' },
};

export function mapInfo(id: string): MapInfo {
  return MAP_INFO[id] ?? MAP_INFO['cloudstep']!;
}

export function isFav(id: string): boolean {
  return settings.s.favMaps.includes(id);
}

/** Star or unstar an arena. */
export function toggleFav(id: string): void {
  const now = settings.s.favMaps.filter((m) => ARENAS.includes(m));
  settings.set('favMaps', now.includes(id) ? now.filter((m) => m !== id) : [...now, id]);
}

/** Arenas with favourites first, then small to big. */
export function mapsInOrder(list: readonly string[] = ARENAS): string[] {
  const size = (id: string) => SIZE_ORDER.indexOf(mapInfo(id).size);
  return [...list].sort((a, b) => Number(isFav(b)) - Number(isFav(a)) || size(a) - size(b) || ARENAS.indexOf(a) - ARENAS.indexOf(b));
}
