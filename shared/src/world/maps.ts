/**
 * The arenas, built in code so the server and every browser have the same blocks. Each is in its own file under maps/,
 * made with the parts in mapkit.ts, openkit.ts, propkit.ts and funkit.ts. Scenery around them is drawn only by the
 * browser (see `backdrop` in world.ts).
 *
 * Every map is identical after a 180 degree turn around its centre, so both spawns are equal (spec section 17): every
 * block goes through twin(). Top-down layouts are in docs/stage3/maps (section 18).
 *
 * The eleven arenas of stage 3 (Cloudstep, Frostforge, Vine Court, Twin Spires, Jungle Gates, Blossom Shrine, Snowfall
 * Yard, Meadow Isle, Moss Hollow, Highland Isle, Glacier Flats) were deleted on 2026-12-23: "delete those old maps that are
 * like boring". Eleven new ones took their place.
 */
import type { MapDef } from './world.ts';
import { skyDojo } from './maps/skydojo.ts';
import { colosseum } from './maps/colosseum.ts';
import { sunkenOasis } from './maps/sunkenoasis.ts';
import { crystalCavern } from './maps/crystalcavern.ts';
import { clockface } from './maps/clockface.ts';
import { greatStump } from './maps/greatstump.ts';
import { giantsTable } from './maps/giantstable.ts';
import { grandChess } from './maps/grandchess.ts';
import { broadside } from './maps/broadside.ts';
import { dragonsRest } from './maps/dragonsrest.ts';
import { stonewatch } from './maps/stonewatch.ts';
import { petalGarden } from './maps/petalgarden.ts';
import { harvestField } from './maps/harvestfield.ts';
import { kickoff } from './maps/kickoff.ts';
import { moonfall } from './maps/moonfall.ts';
import { frostFair } from './maps/frostfair.ts';
import { sugarRush } from './maps/sugarrush.ts';
import { sandcastleBay } from './maps/sandcastlebay.ts';
import { playroom } from './maps/playroom.ts';
import { storybook } from './maps/storybook.ts';
import { pinball } from './maps/pinball.ts';
import { krakensCove } from './maps/krakenscove.ts';
import { sinkingTemple } from './maps/sinkingtemple.ts';
import { thinIce } from './maps/thinice.ts';
import { twinCastles } from './maps/twincastles.ts';
import { bigTop } from './maps/bigtop.ts';
import { skyArchipelago } from './maps/skyarchipelago.ts';
import { bathTime } from './maps/bathtime.ts';
import { thunderDrum } from './maps/thunderdrum.ts';
import { pizzaNight } from './maps/pizzanight.ts';
import { KITS, isKit } from '../config/game.ts';
import { MODES, type ModeId } from '../config/modes.ts';

export { skyDojo, colosseum, sunkenOasis, crystalCavern, stonewatch };
export { clockface, greatStump, giantsTable, grandChess, broadside, dragonsRest };
export { petalGarden, harvestField, kickoff, moonfall, frostFair, sugarRush, sandcastleBay, playroom, storybook, pinball, krakensCove };

/** Open and detailed: wide clear ground with things worth looking at (owner 2026-12-23: "open and yk detailed fun"). */
export const OPEN_MAPS = ['petal_garden', 'sky_dojo', 'harvest_field', 'frost_fair', 'moonfall', 'sunken_oasis', 'colosseum', 'crystal_cavern', 'kickoff', 'stonewatch'];

/** One big idea each (owner 2026-12-23: "special like the cake the chess the dinasaur ribs"). */
export const SPECIAL_MAPS = ['clockface', 'great_stump', 'storybook', 'giants_table', 'grand_chess', 'sugar_rush', 'pinball', 'playroom', 'sandcastle_bay', 'dragons_rest', 'krakens_cove', 'broadside'];

/** Every arena, the open ones first: Quick Duel, bot duels, custom duels and the menu background. */
export const ARENAS = [...OPEN_MAPS, ...SPECIAL_MAPS];
export const DUEL_MAPS = ARENAS;
/** Shown when a map is not known (an old setting, a map that is gone): the garden behind the menus. */
export const HOME_MAP = 'petal_garden';

/** How a Quick Duel's map was picked: both voted for it, only one voted, a draw, or no votes. */
export type VoteHow = 'both' | 'one' | 'draw' | 'none';

/**
 * Quick Duel's map vote, in place of section 16's ban (owner on the Ideas board, 2026-12-17: "instead of banning maps u
 * vote and if there is a draw for example like 1 person votes for a map and the other votes for something else make it
 * random"). The same vote: that map. One vote: that map. Two different votes: one of the two, at random. No votes: any
 * map at random, but not the one either player just had while another is left.
 */
export function voteMap(votes: readonly (string | null)[], last: readonly string[], random: () => number, all: readonly string[] = DUEL_MAPS): { map: string; how: VoteHow } {
  const from = (list: readonly string[]) => list[Math.min(list.length - 1, Math.floor(random() * list.length))]!;
  const cast = votes.filter((v): v is string => !!v && all.includes(v));
  if (cast.length === 1) return { map: cast[0]!, how: 'one' };
  if (cast.length) return cast.every((v) => v === cast[0]) ? { map: cast[0]!, how: 'both' } : { map: from(cast), how: 'draw' };
  const fresh = all.filter((m) => !last.includes(m));
  return { map: from(fresh.length ? fresh : all), how: 'none' };
}

/** The option most voted for; a draw or no votes: one of those at random (section 16: "ties random"). */
export function mostVotes(votes: readonly (string | null)[], options: readonly string[], random: () => number): { pick: string; how: 'most' | 'draw' | 'none' } {
  const count = options.map((o) => votes.filter((v) => v === o).length), top = Math.max(...count);
  const best = options.filter((_, i) => count[i] === top);
  return { pick: best[Math.min(best.length - 1, Math.floor(random() * best.length))]!, how: top === 0 ? 'none' : best.length > 1 ? 'draw' : 'most' };
}
/** Arenas only for Last One Standing: their ground sinks behind the ring. */
export const SINKING_MAPS: string[] = ['sinking_temple', 'thin_ice'];
/** Capture the Flag and BedWars need bases: each has arenas of its own (stage 7). */
export const FLAG_MAPS: string[] = ['twin_castles', 'big_top'];
export const BED_MAPS: string[] = ['sky_archipelago', 'bath_time'];
/** Small round ones with nothing but an edge, for the Sumo kit (2026-12-23). */
export const SUMO_MAPS: string[] = ['thunder_drum', 'pizza_night'];
/** Every arena this mode can be played on, with this kit. */
export const mapsFor = (mode: ModeId, kit?: string): string[] => (isKit(kit) && KITS[kit].push ? SUMO_MAPS : mode === 'last' ? [...SINKING_MAPS, ...ARENAS] : MODES[mode].goal === 'flag' ? FLAG_MAPS : MODES[mode].goal === 'bed' ? BED_MAPS : ARENAS);
/** Every arena a match of your own can be on: all of them, but flags and beds need their bases. */
export const customMaps = (mode: ModeId): string[] => (MODES[mode].goal ? mapsFor(mode) : [...ARENAS, ...SINKING_MAPS, ...SUMO_MAPS, ...FLAG_MAPS, ...BED_MAPS]);
/** Three arenas to vote on, none that anybody here just played; in Last One Standing one that sinks is always among them. */
export function groupMaps(mode: ModeId, last: readonly string[], random: () => number): string[] {
  const draw = (from: readonly string[], n: number) => {
    const list = from.filter((m) => !last.includes(m)), out: string[] = [];
    while (out.length < n && list.length) out.push(...list.splice(Math.floor(random() * list.length), 1));
    return out;
  };
  // Few arenas for flags and beds: all of them are on the vote, also the one just played.
  if (MODES[mode].goal) return [...mapsFor(mode)].slice(0, 3);
  const special = mode === 'last' && SINKING_MAPS.length ? draw(SINKING_MAPS, 1) : [];
  return [...special, ...draw(ARENAS, 3 - special.length)];
}

export const MAPS: Record<string, () => MapDef> = {
  petal_garden: petalGarden, harvest_field: harvestField, kickoff, moonfall, frost_fair: frostFair, sugar_rush: sugarRush, sandcastle_bay: sandcastleBay,
  playroom, storybook, pinball, krakens_cove: krakensCove,
  sky_dojo: skyDojo, colosseum, sunken_oasis: sunkenOasis, crystal_cavern: crystalCavern, stonewatch, clockface, great_stump: greatStump,
  giants_table: giantsTable, grand_chess: grandChess, broadside, dragons_rest: dragonsRest,
  thunder_drum: thunderDrum, pizza_night: pizzaNight,
  sinking_temple: sinkingTemple, thin_ice: thinIce,
  twin_castles: twinCastles, big_top: bigTop, sky_archipelago: skyArchipelago, bath_time: bathTime,
};
/** A map by id, or the garden when there is none by that name. */
export const mapOf = (id: string): MapDef => (MAPS[id] ?? petalGarden)();
