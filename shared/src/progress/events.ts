/**
 * What is on today and this week (spec section 34: "Daily event and rotating mode with a set reset time, weekly bot boss
 * challenge, a bot ladder"). The day and the week decide, so everybody sees the same without asking the server. All of it can
 * be played alone against tagged bots, and today's event also with people in a custom lobby with the same rules.
 */
import type { KitId } from '../config/game.ts';
import type { ModeId } from '../config/modes.ts';
import { NORMAL_RULES, type DuelRules, type OwnKit } from '../social/rules.ts';
import { ROSTER, type NamedBot } from '../bot/roster.ts';
import { dayAt, seasonAt } from './season.ts';

export interface DayEvent { id: string; name: string; icon: string; say: string; color: string; kit: KitId; map: string; rules: Partial<DuelRules> }

const own = (name: string, icon: OwnKit['icon'], hotbar: OwnKit['hotbar'], off: OwnKit['off'], armor: string, arrows = 0): OwnKit => ({ name, icon, hotbar: Array.from({ length: 9 }, (_, i) => hotbar[i] ?? null), off, armor, arrows });

export const DAY_EVENTS: DayEvent[] = [
  { id: 'moonwalk', name: 'Moonwalk', icon: 'moon', color: '8f9bff', say: 'Jump over their head and float down behind them', kit: 'sword', map: 'moonfall', rules: { gravity: 0.3, jump: 1.3, fall: false, sky: 'night' } },
  { id: 'snowball', name: 'Snowball Fight', icon: 'i:snowball', color: '8fd8ff', say: 'Nothing but snow. Push them off the ice', kit: 'custom', map: 'frost_fair', rules: { knockback: 2.5, endless: true, fall: false, own: own('Snowball Fight', 'snowball', [['snowball', 16], ['wind_charge', 4]], null, 'llll') } },
  { id: 'glass', name: 'Glass Hearts', icon: 'crystal', color: '7fe6e0', say: 'Three hearts each. Every hit could be the last', kit: 'sword', map: 'crystal_cavern', rules: { health: 6, damage: 2, firstTo: 5 } },
  { id: 'tntday', name: 'Blast Day', icon: 'i:tnt', color: 'ff6a4a', say: 'TNT and fireballs without end, and the arena breaks', kit: 'custom', map: 'sandcastle_bay', rules: { build: 'all', endless: true, quick: true, own: own('Blast Day', 'tnt', [['tnt', 8], ['fireball', 8], ['stone_sword', 1], ['golden_apple', 3]], null, 'nnnn') } },
  { id: 'giants', name: 'Clash of Giants', icon: 'heart', color: 'ff7a92', say: '40 hearts each, and heavy hits', kit: 'axe_shield', map: 'giants_table', rules: { health: 80, knockback: 0.5, damage: 1.75, firstTo: 2 } },
  { id: 'turbo', name: 'Turbo', icon: 'run', color: 'ffd34d', say: 'Everything at twice the speed', kit: 'speed', map: 'pinball', rules: { speed: 1.6, jump: 1.3, wait: 0.5 } },
  { id: 'archers', name: 'Archery Contest', icon: 'i:bow', color: 'd8a45a', say: 'Only a bow, and arrows that never run out', kit: 'custom', map: 'sky_dojo', rules: { endless: true, own: own('Archery Contest', 'bow', [['bow', 1], ['wind_charge', 3]], null, 'llll', 64) } },
  { id: 'homerun', name: 'Home Run', icon: 'push', color: 'ff9a4a', say: 'One good hit and they fly', kit: 'sword', map: 'kickoff', rules: { knockback: 3.5, fall: false, damage: 0.5 } },
  { id: 'clicks', name: 'Click Fight', icon: 'timer', color: 'a6e05a', say: 'No cooldown at all: as fast as you can click', kit: 'sword', map: 'playroom', rules: { wait: 0, health: 40, knockback: 0.75 } },
  { id: 'golden', name: 'Golden Hour', icon: 'gold', color: 'ffc83a', say: 'Gold from head to toe, and god apples', kit: 'custom', map: 'sunken_oasis', rules: { sky: 'sunset', own: own('Golden Hour', 'gold_sword', [['gold_sword', 1], ['gold_axe', 1], ['god_apple', 2]], null, 'gggg') } },
  { id: 'pearls', name: 'Pearl Chase', icon: 'i:pearl', color: '3fd0a8', say: 'Pearls without end. Be where they do not look', kit: 'custom', map: 'great_stump', rules: { endless: true, quick: true, fall: false, own: own('Pearl Chase', 'pearl', [['diamond_sword', 1], ['pearl', 16], ['snowball', 16]], null, 'iiii') } },
  { id: 'spears', name: 'Long Arms', icon: 'reach', color: 'c8a0ff', say: 'Hit from six blocks away', kit: 'sword', map: 'colosseum', rules: { reach: 2, damage: 0.75 } },
  { id: 'sticks', name: 'Off the Drum', icon: 'hand', color: 'ff8ac2', say: 'A stick, a small drum, and a long way down', kit: 'sumo', map: 'thunder_drum', rules: { knockback: 1.5, firstTo: 5 } },
  { id: 'sorcery', name: 'Sorcery', icon: 'i:potion', color: 'b46bff', say: 'Strength, speed and more healing than you can throw', kit: 'custom', map: 'storybook', rules: { quick: true, own: own('Sorcery', 'healing_potion', [['iron_sword', 1], ['healing_potion', 12], ['strength_potion', 2], ['speed_potion', 2]], null, 'gggg') } },
];
export const eventAt = (now: number): DayEvent => DAY_EVENTS[dayAt(now) % DAY_EVENTS.length]!;
export const eventRules = (e: DayEvent): DuelRules => ({ ...NORMAL_RULES, ...e.rules });

/** The mode that pays double coins today. */
export const DAY_MODES = ['team', 'ctf', 'last', 'bed'] as const;
export type DayMode = (typeof DAY_MODES)[number];
export const dayModeAt = (now: number): DayMode => DAY_MODES[dayAt(now) % DAY_MODES.length]!;
export const isDayMode = (m: ModeId, now: number): boolean => ({ team: m === 'team2' || m === 'team3', ctf: m === 'ctf', last: m === 'last', bed: m === 'bedquick' || m === 'bedfull' })[dayModeAt(now)];

// ------------------------------------------------------------------ the boss of the week
export interface Boss extends NamedBot { title: string; color: string; /** Its health in HP; yours is 20. */ health: number; own: OwnKit; /** What you fight it with. */ yours: KitId; tip: string }
const say = (hello: string, won: string, lost: string, matchWon: string, matchLost: string, low: string) => ({ hello: [hello], roundWon: [won], roundLost: [lost], matchWon: [matchWon], matchLost: [matchLost], combo: ['Again!'], low: [low] });

/** Health and level were set with bots in the player's place: an Expert bot wins about half, a Normal one hardly ever. */
export const BOSSES: Boss[] = [
  {
    id: 'boss_frost', name: 'Rimeguard', title: 'Keeper of the Ice', color: '7cc8ff', style: 'defender', level: 2, kit: 'custom', map: 'frost_fair', health: 50, yours: 'smp',
    skin: 'a1.c.b8d4e8.f4fbff.bald.5ad0ff.beard.armor.5a7a9a.d8f1ff.pants.2a3a52.boots.d8f1ff.7a92a6.frost.horns.pads..5a9ad8.e8f4ff.d8f1ff.d8f1ff', gear: 'g1.glacier.cross.frost.snow.snowfall.guard..ice',
    own: own('Rimeguard', 'netherite_axe', [['netherite_axe', 1], ['snowball', 16], ['golden_apple', 2]], ['shield', 1], 'dndd'),
    blurb: 'A wall of ice with an axe. Its shield is nearly always up.', tip: 'Break the shield with your axe, then hit until it is back.', lines: say('You will not get past the ice.', 'Frozen solid.', 'A crack in the ice.', 'The ice holds.', 'The ice is broken. Well fought.', 'I am melting...'),
  },
  {
    id: 'boss_mace', name: 'Skybreaker', title: 'Falls Like Thunder', color: 'ffd34d', style: 'trickster', level: 3, kit: 'custom', map: 'colosseum', health: 60, yours: 'smp',
    skin: 'a1.c.c98d62.2e2238.mohawk.ffe14a.paint.armor.3a3e48.ffd84a.track.23252e.boots.ffd84a.2b2b31.bolt.none.wings..23252e.ffd84a..ffe9a0', gear: 'g1.starlit.bolt.spark.stars.lightning.sky..sun',
    own: own('Skybreaker', 'mace', [['diamond_spear', 1], ['mace', 1], ['golden_apple', 2]], ['wind_charge', 64], 'iiii'),
    blurb: 'Up with a wind charge, down with a mace. Do not stand still.', tip: 'Step aside when it is in the air, and hit when it lands.', lines: say('Look up.', 'Thunder!', 'You heard me coming.', 'From the sky to the ground.', 'Grounded at last. Well fought.', 'One more jump...'),
  },
  {
    id: 'boss_king', name: 'The Gilded King', title: 'Rich, and Rude', color: 'ffb52e', style: 'rusher', level: 3, kit: 'custom', map: 'giants_table', health: 104, yours: 'nethop',
    skin: 'a1.c.e0ac7e.8f5a2e.long.3a2616.beard.robe.8a1f2a.f5c542.leggings.5a1420.boots.d9a62b.7a5210.royal.crown.medal..8a1f2a.f5c542..', gear: 'g1.gilded.crown.gold.coins.coins.hero..gold',
    own: own('The Gilded King', 'gold_sword', [['netherite_sword', 1], ['god_apple', 1], ['golden_apple', 4], ['strength_potion', 1]], null, 'gngg'),
    blurb: 'Gold armor, gold apples, no manners. Runs straight at you.', tip: 'Do not let it eat: hit it when it lifts an apple.', lines: say('Kneel.', 'As expected of a king.', 'My crown slipped. That is all.', 'You may go now.', 'Take the crown. Well fought.', 'Guards? Guards!'),
  },
  {
    id: 'boss_storm', name: 'Captain Brine', title: 'Terror of the Cove', color: '3fd0c0', style: 'trickster', level: 2, kit: 'custom', map: 'krakens_cove', health: 44, yours: 'trident',
    skin: 'a1.c.7ab8a0.1f4f4a.long.f6cf4a.eyepatch.jacket.16323a.3fd0c0.patched.1c2430.boots.241a14.120c0a.waves.pirate.none..10404a.3fd0c0.1c2a30.', gear: 'g1.ocean.waves.bubble.bubbles.geyser.lean..teal',
    own: own('Captain Brine', 'trident', [['trident', 1], ['riptide', 1], ['iron_sword', 1], ['golden_apple', 3]], null, 'cicc'),
    blurb: 'Two tridents and a bad temper. Throws, flies in, throws again.', tip: 'Stay close: up there it can not throw.', lines: say('Walk the plank!', 'Down you go.', 'A lucky wave.', 'The sea always wins.', 'Take my hat. Well fought.', 'Man overboard!'),
  },
  {
    id: 'boss_witch', name: 'Morwen', title: 'The Potion Queen', color: 'b46bff', style: 'coach', level: 2, kit: 'custom', map: 'storybook', health: 32, yours: 'pot',
    skin: 'a1.s.a8c88a.2e1a3a.wavy.c07aff.plain.robe.3a1f52.b46bff.skirt.24142f.wraps.1c1024.0e0814.moon.wizard.lantern..24142f.c07aff.3a1f52.b46bff', gear: 'g1.violet.spiral.smoke.puff.souls.welcome..violet',
    own: own('Morwen', 'healing_potion', [['diamond_sword', 1], ['healing_potion', 12], ['speed_potion', 2], ['strength_potion', 2]], null, 'dddd'),
    blurb: 'Fast, strong, and always one potion ahead.', tip: 'Hit without a break. Every pause is another potion.', lines: say('Something is brewing.', 'Drink up.', 'Hm. Wrong bottle.', 'Sweet dreams.', 'You broke the spell. Well fought.', 'Where is that bottle?'),
  },
  {
    id: 'boss_engine', name: 'Old Piston', title: 'Runs on Gunpowder', color: 'ff8a3a', style: 'rusher', level: 2, kit: 'custom', map: 'clockface', health: 50, yours: 'smp',
    skin: 'a1.c.b8863a.4a4e58.bald.ff8a3a.mustache.overalls.4a4e58.c8803a.patched.2e3038.boots.6a4a2a.2a1d14.none.miner.pads....d9a62b.b8863a', gear: 'g1.copper.bricks.ash.embers.ash.flex..copper',
    own: own('Old Piston', 'fireball', [['iron_axe', 1], ['fireball', 6], ['golden_apple', 2]], ['shield', 1], 'iiii'),
    blurb: 'A walking engine that throws fire.', tip: 'Fireballs need room. Stay in its face.', lines: say('Steam is up!', 'Full pressure!', 'A loose screw.', 'Back to work.', 'Out of steam. Well fought.', 'Losing pressure...'),
  },
];
export const bossAt = (now: number): Boss => BOSSES[(seasonAt(now) - 1) % BOSSES.length]!;
export const bossById = (id: unknown): Boss | null => BOSSES.find((b) => b.id === id) ?? null;

// ------------------------------------------------------------------ the bot ladder
/** Every named bot, the easiest first: beat the one on your rung with its own kit to climb. */
export const LADDER: readonly NamedBot[] = ['bramble', 'oakshield', 'maple', 'jinx', 'torrent', 'rowan', 'bastion', 'mirage', 'juniper', 'ironwall', 'featherfall', 'redcomet'].map((id) => ROSTER.find((b) => b.id === id)!);
