/**
 * Duel maps, built in code so the server and every browser have the same blocks.
 *
 * Each arena is in its own file under maps/ and built with the kit in mapkit.ts. Rebuilt on 2026-12-09 with buildings
 * and ruins, several levels, caves and tunnels, and more nature, after the owner found the old ones too plain and small:
 * medium (100 x 100 worlds: Cloudstep, Frostforge, Vine Court), large (128 x 128: Twin Spires), huge with
 * zones (150 x 150: Jungle Gates), and then small (64 x 64: Blossom Shrine, Snowfall Yard; owner: "make some like small maps but u can still pick them"). Scenery around them is drawn only by the
 * browser (see `backdrop` in world.ts).
 *
 * Every map is identical after a 180 degree turn around its centre, so both spawns are equal (spec section 17): every
 * block goes through twin(). Top-down layouts are in docs/stage3/maps (section 18).
 */
import type { MapDef } from './world.ts';
import { cloudstep } from './maps/cloudstep.ts';
import { frostforge } from './maps/frostforge.ts';
import { vineCourt } from './maps/vinecourt.ts';
import { twinSpires } from './maps/twinspires.ts';
import { jungleGates } from './maps/junglegates.ts';
import { blossomShrine } from './maps/blossomshrine.ts';
import { snowfallYard } from './maps/snowfallyard.ts';
import { meadowIsle } from './maps/meadowisle.ts';
import { mossHollow } from './maps/mosshollow.ts';
import { highlandIsle } from './maps/highlandisle.ts';
import { glacierFlats } from './maps/glacierflats.ts';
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

export { cloudstep, frostforge, vineCourt, twinSpires, jungleGates, blossomShrine, snowfallYard };
export { meadowIsle, mossHollow, highlandIsle, glacierFlats };
export { skyDojo, colosseum, sunkenOasis, crystalCavern, stonewatch };
export { clockface, greatStump, giantsTable, grandChess, broadside, dragonsRest };

/**
 * The open arenas, small to big (owner 2026-12-09: "right now there isnt a ACTUAL pvp map its just some hide and seek
 * maps, i need big open maps, small open maps etc"): open rolling ground, gentle hills, no buildings.
 */
export const OPEN_MAPS = ['meadow_isle', 'moss_hollow', 'highland_isle', 'glacier_flats'];

/**
 * The arenas with buildings, ruins and caves, built earlier on 2026-12-09: medium, then large and huge (the large and
 * huge ones carry the names section 18 gives the team and capture-the-flag maps), then small. The owner then found
 * them "hide and seek maps" and did not know whether to keep them; on my recommendation they stay, out of Quick Duel:
 * they can still be picked for a bot duel and as the menu background.
 */
export const MORE_MAPS = ['cloudstep', 'frostforge', 'vine_court', 'twin_spires', 'jungle_gates', 'blossom_shrine', 'snowfall_yard'];

/**
 * The arenas of 2026-12-22, small to big: open in the middle, with a little cover. Five for "add more maps for
 * singleplayer" (the Ideas board, 2026-12-17), and six in place of the four neon city maps and the lava one, which the
 * owner had deleted ("replace them with something cooler").
 */
export const NEW_MAPS = ['sky_dojo', 'clockface', 'great_stump', 'colosseum', 'sunken_oasis', 'crystal_cavern', 'giants_table', 'grand_chess', 'broadside', 'stonewatch', 'dragons_rest'];

/** Every arena, the open ones first: bot duels and the menu background. */
export const ARENAS = [...OPEN_MAPS, ...NEW_MAPS, ...MORE_MAPS];

/**
 * Quick Duel's arenas: every one. The owner on the Ideas board, 2026-12-17: "make the big maps usable for 1v1" (until
 * then Quick Duel had only the six open ones).
 */
export const DUEL_MAPS = ARENAS;

/** How a Quick Duel's map was picked: both voted for it, only one voted, a draw, or no votes. */
export type VoteHow = 'both' | 'one' | 'draw' | 'none';

/**
 * Quick Duel's map vote, in place of section 16's ban (owner on the Ideas board, 2026-12-17: "instead of banning maps u
 * vote and if there is a draw for example like 1 person votes for a map and the other votes for something else make it
 * random"). The same vote: that map. One vote: that map. Two different votes: one of the two, at random. No votes: any
 * map at random, but not the one either player just had while another is left.
 */
export function voteMap(votes: readonly (string | null)[], last: readonly string[], random: () => number): { map: string; how: VoteHow } {
  const from = (list: readonly string[]) => list[Math.min(list.length - 1, Math.floor(random() * list.length))]!;
  const cast = votes.filter((v): v is string => !!v && DUEL_MAPS.includes(v));
  if (cast.length === 1) return { map: cast[0]!, how: 'one' };
  if (cast.length) return cast.every((v) => v === cast[0]) ? { map: cast[0]!, how: 'both' } : { map: from(cast), how: 'draw' };
  const fresh = DUEL_MAPS.filter((m) => !last.includes(m));
  return { map: from(fresh.length ? fresh : DUEL_MAPS), how: 'none' };
}

export const MAPS: Record<string, () => MapDef> = { meadow_isle: meadowIsle, moss_hollow: mossHollow, highland_isle: highlandIsle, glacier_flats: glacierFlats, sky_dojo: skyDojo, colosseum, sunken_oasis: sunkenOasis, crystal_cavern: crystalCavern, stonewatch, clockface, great_stump: greatStump, giants_table: giantsTable, grand_chess: grandChess, broadside, dragons_rest: dragonsRest, cloudstep, frostforge, vine_court: vineCourt, twin_spires: twinSpires, jungle_gates: jungleGates, blossom_shrine: blossomShrine, snowfall_yard: snowfallYard };
