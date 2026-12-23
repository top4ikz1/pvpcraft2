/**
 * What the menus say about each duel arena (sections 17, 18): its name, theme, a one-line picture of how it plays,
 * and the screenshot used on cards. Favorites (section 16) come first wherever arenas are listed.
 */
import { ARENAS, HOME_MAP } from '../../../shared/src/world/maps.ts';
import { settings } from '../core/settings.ts';

export type MapSize = 'small' | 'medium' | 'large' | 'huge';
export const SIZE_NAMES: Record<MapSize, string> = { small: 'Small', medium: 'Medium', large: 'Large', huge: 'Huge' };
const SIZE_ORDER: MapSize[] = ['small', 'medium', 'large', 'huge'];

export interface MapInfo { id: string; name: string; theme: string; size: MapSize; blurb: string; img: string }

export const MAP_INFO: Record<string, MapInfo> = {
  petal_garden: { id: 'petal_garden', name: 'Petal Garden', theme: 'Sky islands', size: 'small', blurb: 'Open. A cherry garden in the sky: a koi stream with a low bridge, raked sand, a round red gate.', img: '/assets/map-petal_garden.jpg' },
  harvest_field: { id: 'harvest_field', name: 'Harvest Field', theme: 'Autumn farm', size: 'medium', blurb: 'Open. A farm on a hilltop: a giant grinning pumpkin, wheat to run through, hay to climb, windmills.', img: '/assets/map-harvest_field.jpg' },
  frost_fair: { id: 'frost_fair', name: 'Frost Fair', theme: 'Winter fair', size: 'medium', blurb: 'Open. Snow round a frozen pond: striped tents, snowmen, igloos and great decorated firs.', img: '/assets/map-frost_fair.jpg' },
  moonfall: { id: 'moonfall', name: 'Moonfall', theme: 'The moon', size: 'medium', blurb: 'Open. Pale dust and craters under the stars: landers, rovers, a glass dome and a glowing meteor.', img: '/assets/map-moonfall.jpg' },
  kickoff: { id: 'kickoff', name: 'Kickoff', theme: 'Stadium', size: 'large', blurb: 'Open and flat. A football pitch with a giant ball on the spot, and seats you can run up. No edge to fall off.', img: '/assets/map-kickoff.jpg' },
  storybook: { id: 'storybook', name: 'Storybook', theme: 'A pop-up book', size: 'medium', blurb: 'Flat. An open book: a paper castle, a dragon, trees and a ship stand up out of its pages.', img: '/assets/map-storybook.jpg' },
  sugar_rush: { id: 'sugar_rush', name: 'Sugar Rush', theme: 'Candy land', size: 'medium', blurb: 'An iced cookie in a pink sky: a doughnut to climb, candy canes, gumdrops and a fallen ice cream.', img: '/assets/map-sugar_rush.jpg' },
  pinball: { id: 'pinball', name: 'Pinball', theme: 'An arcade', size: 'medium', blurb: 'A giant pinball table: bumpers, flippers, kickers and a ramp up the side. No edge to fall off.', img: '/assets/map-pinball.jpg' },
  playroom: { id: 'playroom', name: 'Playroom', theme: "A child's room", size: 'large', blurb: 'Toy-sized on a play mat: a rainbow of rings to climb, wooden trains, letter blocks, dominoes, a teddy bear.', img: '/assets/map-playroom.jpg' },
  sandcastle_bay: { id: 'sandcastle_bay', name: 'Sandcastle Bay', theme: "A giant's beach", size: 'large', blurb: "Open sand with a giant child's toys: castles to climb, buckets, sunshades, crabs and beach balls.", img: '/assets/map-sandcastle_bay.jpg' },
  krakens_cove: { id: 'krakens_cove', name: "Kraken's Cove", theme: 'Stormy sea', size: 'large', blurb: 'A wrecked shore in the grip of a sea monster: run under its arms, fight through the ribs of a ship.', img: '/assets/map-krakens_cove.jpg' },
  sky_dojo: { id: 'sky_dojo', name: 'Sky Dojo', theme: 'Sky islands', size: 'small', blurb: 'Open and flat. A plank court in the sky with a raked garden round it, stone lanterns, red gates and cherry trees.', img: '/assets/map-sky_dojo.jpg' },
  colosseum: { id: 'colosseum', name: 'Colosseum', theme: 'Desert', size: 'medium', blurb: 'Open. A sand floor with a stage and broken pillars; steps lead up into the stands all round.', img: '/assets/map-colosseum.jpg' },
  sunken_oasis: { id: 'sunken_oasis', name: 'Sunken Oasis', theme: 'Desert', size: 'medium', blurb: 'Open. Dunes round a hollow with a pool and palms, on a rock high over the desert.', img: '/assets/map-sunken_oasis.jpg' },
  crystal_cavern: { id: 'crystal_cavern', name: 'Crystal Cavern', theme: 'Underground', size: 'medium', blurb: 'Open. A closed cave lit by crystals: no edge to fall off, a rise in the middle, a pool on each side.', img: '/assets/map-crystal_cavern.jpg' },
  stonewatch: { id: 'stonewatch', name: 'Stonewatch', theme: 'Castle', size: 'large', blurb: 'Open. A castle yard with old ruins in the middle, a wall to walk on and a tower in each corner.', img: '/assets/map-stonewatch.jpg' },
  clockface: { id: 'clockface', name: 'Clockface', theme: 'Clockwork', size: 'small', blurb: 'Open and flat. The face of a giant clock in the sky: its hands are the only cover, gears turn below.', img: '/assets/map-clockface.jpg' },
  great_stump: { id: 'great_stump', name: 'Great Stump', theme: 'Giant forest', size: 'small', blurb: 'Open and flat. The top of a cut giant tree: growth rings, torn bark, a giant axe and huge mushrooms.', img: '/assets/map-great_stump.jpg' },
  giants_table: { id: 'giants_table', name: "Giant's Table", theme: "A giant's house", size: 'medium', blurb: 'Open. Toy-sized on a dinner table: a cake to climb in the middle, cheese, bread, mugs and candles.', img: '/assets/map-giants_table.jpg' },
  grand_chess: { id: 'grand_chess', name: 'Grand Chess', theme: 'Dream', size: 'medium', blurb: 'Open and flat. A giant chess board in the sky with a game under way: huge pieces to fight round.', img: '/assets/map-grand_chess.jpg' },
  broadside: { id: 'broadside', name: 'Broadside', theme: 'Open sea', size: 'large', blurb: 'Two galleons side by side, joined by boarding planks. Clear decks, raised sterns, the sea between.', img: '/assets/map-broadside.jpg' },
  dragons_rest: { id: 'dragons_rest', name: "Dragon's Rest", theme: 'Highlands', size: 'large', blurb: 'Open. A green valley with two giant dragon skeletons to run under and their gold in the middle.', img: '/assets/map-dragons_rest.jpg' },
  sinking_temple: { id: 'sinking_temple', name: 'Sinking Temple', theme: 'Drowned temple', size: 'medium', blurb: 'Only for Last One Standing. A round temple in the sea: the floor goes under behind the ring, down to the golden sun.', img: '/assets/map-sinking_temple.jpg' },
  thin_ice: { id: 'thin_ice', name: 'Thin Ice', theme: 'Frozen lake', size: 'medium', blurb: 'Only for Last One Standing. A frozen lake with two mammoths in it: the ice breaks away behind the ring.', img: '/assets/map-thin_ice.jpg' },
  thunder_drum: { id: 'thunder_drum', name: 'Thunder Drum', theme: 'Sky temple', size: 'small', blurb: 'Only for Sumo. The skin of a giant drum in the clouds: no walls, no cover, just the edge.', img: '/assets/map-thunder_drum.jpg' },
  pizza_night: { id: 'pizza_night', name: 'Pizza Night', theme: "A giant's kitchen", size: 'small', blurb: 'Only for Sumo. A pizza on a high stand with two slices gone: two deep gaps to push someone into.', img: '/assets/map-pizza_night.jpg' },
  twin_castles: { id: 'twin_castles', name: 'Twin Castles', theme: 'Castles', size: 'huge', blurb: 'Capture the Flag. Two castles face each other over a river: a gate, two side doors, or a pad that throws you over the wall.', img: '/assets/map-twin_castles.jpg' },
  big_top: { id: 'big_top', name: 'Big Top', theme: 'A circus', size: 'large', blurb: 'Capture the Flag. A great striped tent at each end, a carousel between, a cannon that fires you over the lawn and a high wire.', img: '/assets/map-big_top.jpg' },
  sky_archipelago: { id: 'sky_archipelago', name: 'Sky Archipelago', theme: 'Sky islands', size: 'huge', blurb: 'BedWars. Four islands, each with a lighthouse in its team color, a giant tree in the middle, and nothing but sky between.', img: '/assets/map-sky_archipelago.jpg' },
  bath_time: { id: 'bath_time', name: 'Bath Time', theme: "A giant's bathtub", size: 'huge', blurb: 'BedWars. Every team lives on a sponge with a rubber duck as big as a house. Soap, paper boats and a hill of foam between.', img: '/assets/map-bath_time.jpg' },
};

/** Arenas that are gone, by name: old duels in the history still say where they were. */
const GONE: Record<string, string> = {
  cloudstep: 'Cloudstep', frostforge: 'Frostforge', vine_court: 'Vine Court', twin_spires: 'Twin Spires', jungle_gates: 'Jungle Gates', blossom_shrine: 'Blossom Shrine',
  snowfall_yard: 'Snowfall Yard', meadow_isle: 'Meadow Isle', moss_hollow: 'Moss Hollow', highland_isle: 'Highland Isle', glacier_flats: 'Glacier Flats', cinder_knoll: 'Cinder Knoll',
  neon_crossing: 'Neon Crossing', neon_districts: 'Neon Districts', neon_rooftops: 'Neon Rooftops', neon_park: 'Neon Park',
};

export function mapInfo(id: string): MapInfo {
  return MAP_INFO[id] ?? { ...MAP_INFO[HOME_MAP]!, name: GONE[id] ?? 'An old arena' };
}

/** The arena filling a whole screen (2560 x 1440), for the loading screen; the cards are smaller. */
export const bigPicture = (id: string): string => mapInfo(id).img.replace('.jpg', '-big.avif');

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
