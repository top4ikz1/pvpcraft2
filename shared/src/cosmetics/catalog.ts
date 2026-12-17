/**
 * Every cosmetic in the game (spec sections 22 and 37), its name, and how a rare one is earned. Most items are free
 * from the start; a rare one names exactly how to get it (tiers, quests and achievements, built in stage 8). Section 37
 * asks for at least 24 skins, 6 trails, 6 kill effects, 6 hit sound sets, 10 capes or accessories and 20 titles; a
 * test counts them.
 */
import { ACCS, BOTTOM_STYLES, CAPES, FACE_STYLES, HAIR_STYLES, HATS, PREMADE_IDS, SHOE_STYLES, TOP_STYLES } from './look.ts';

export type Cat =
  | 'skin' | 'hair' | 'face' | 'top' | 'bottom' | 'shoes' | 'cape' | 'hat' | 'acc'
  | 'weapon' | 'shield' | 'trail' | 'hitfx' | 'hitsound' | 'kill' | 'pose' | 'emote'
  | 'title' | 'badge' | 'namecolor';

export interface Unlock {
  by: 'tier' | 'quest' | 'achievement';
  /** Exactly how to get it, shown on the item. */
  how: string;
}

export interface CosItem {
  id: string;
  cat: Cat;
  name: string;
  /** One line about it (optional). */
  desc?: string;
  /** Present on rare items only. */
  unlock?: Unlock;
  /** Extra words the search box matches. */
  tags?: string;
  /** For name colors: the color; for others unused. */
  color?: string;
}

export const CAT_NAMES: Record<Cat, string> = {
  skin: 'Skins', hair: 'Hair', face: 'Face', top: 'Tops', bottom: 'Bottoms', shoes: 'Shoes', cape: 'Capes', hat: 'Hats', acc: 'Accessories',
  weapon: 'Weapon looks', shield: 'Shield designs', trail: 'Swing trails', hitfx: 'Hit particles', hitsound: 'Hit sounds', kill: 'Kill effects',
  pose: 'Victory poses', emote: 'Emotes', title: 'Titles', badge: 'Badges', namecolor: 'Name colors',
};

const tier = (how: string): Unlock => ({ by: 'tier', how });
const quest = (how: string): Unlock => ({ by: 'quest', how });
const ach = (how: string): Unlock => ({ by: 'achievement', how });

const SKIN_NAMES = [
  'Scout', 'Ember', 'Fern', 'Knight', 'Violet', 'Rally', 'Tide', 'Nightfall',
  'Sprinter', 'Woodsman', 'Scholar', 'Frost', 'Rogue', 'Sunny', 'Captain', 'Gardener',
  'Rose', 'Striker', 'Reef', 'Gold Guard', 'Night Mage', 'Iron Shadow', 'Ember Knight', 'White Sage',
];
const SKIN_UNLOCK: Record<number, Unlock> = {
  20: tier('Reach HT3 in any kit.'),
  21: quest('Finish 15 daily quests.'),
  22: ach('Win 10 duels in a row against people.'),
  23: tier('Reach HT2 in any kit.'),
  24: ach('Win 100 duels against people.'),
};

const title = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

const HAIR_NAMES: Record<string, string> = { sidepart: 'Side part', bald: 'No hair' };
const TOP_NAMES: Record<string, string> = { tee: 'T-shirt', tank: 'Tank top' };
const SHOE_NAMES: Record<string, string> = { hightops: 'High-tops', plain: 'Plain shoes' };

export const CATALOG: CosItem[] = [
  // ---- character
  ...PREMADE_IDS.map((id, i): CosItem => ({ id, cat: 'skin', name: SKIN_NAMES[i]!, ...(SKIN_UNLOCK[i + 1] ? { unlock: SKIN_UNLOCK[i + 1] } : {}) })),
  ...HAIR_STYLES.map((id): CosItem => ({ id, cat: 'hair', name: HAIR_NAMES[id] ?? title(id) })),
  ...FACE_STYLES.map((id): CosItem => ({ id, cat: 'face', name: title(id) })),
  ...TOP_STYLES.map((id): CosItem => ({ id, cat: 'top', name: TOP_NAMES[id] ?? title(id) })),
  ...BOTTOM_STYLES.map((id): CosItem => ({ id, cat: 'bottom', name: title(id) })),
  ...SHOE_STYLES.map((id): CosItem => ({ id, cat: 'shoes', name: SHOE_NAMES[id] ?? title(id) })),
  { id: 'none', cat: 'cape', name: 'No cape' },
  { id: 'cloth', cat: 'cape', name: 'Red cloth', tags: 'cape' },
  { id: 'checker', cat: 'cape', name: 'Checker', tags: 'cape' },
  { id: 'frost', cat: 'cape', name: 'Frost', tags: 'cape ice' },
  { id: 'leaf', cat: 'cape', name: 'Leaf', tags: 'cape green' },
  { id: 'ember', cat: 'cape', name: 'Ember', tags: 'cape fire' },
  { id: 'royal', cat: 'cape', name: 'Royal', tags: 'cape purple gold', unlock: tier('Reach HT4 in any kit.') },
  { id: 'starry', cat: 'cape', name: 'Starry night', tags: 'cape stars', unlock: ach('Land a 10-hit combo against a person.') },
  { id: 'none', cat: 'hat', name: 'No hat' },
  { id: 'cap', cat: 'hat', name: 'Cap' },
  { id: 'beanie', cat: 'hat', name: 'Beanie' },
  { id: 'strawhat', cat: 'hat', name: 'Straw hat' },
  { id: 'headband', cat: 'hat', name: 'Headband' },
  { id: 'crown', cat: 'hat', name: 'Crown', unlock: tier('Reach HT1 in any kit.') },
  { id: 'none', cat: 'acc', name: 'Nothing' },
  { id: 'scarf', cat: 'acc', name: 'Scarf' },
  { id: 'backpack', cat: 'acc', name: 'Backpack' },
  { id: 'glasses', cat: 'acc', name: 'Glasses' },
  { id: 'headphones', cat: 'acc', name: 'Headphones' },
  { id: 'pouch', cat: 'acc', name: 'Belt pouch' },

  // ---- weapons and effects (the material always follows the kit: these change the grip and engraving only)
  { id: 'standard', cat: 'weapon', name: 'Standard', desc: 'The plain grip.' },
  { id: 'leather', cat: 'weapon', name: 'Leather wrap', desc: 'Brown leather grip.' },
  { id: 'crimson', cat: 'weapon', name: 'Crimson wrap', desc: 'Red cloth grip.' },
  { id: 'ocean', cat: 'weapon', name: 'Ocean wrap', desc: 'Blue cloth grip.' },
  { id: 'ivory', cat: 'weapon', name: 'Ivory', desc: 'Pale grip with a dark band.' },
  { id: 'engraved', cat: 'weapon', name: 'Engraved', desc: 'A thin line engraved along the head or blade.' },
  { id: 'runed', cat: 'weapon', name: 'Runed', desc: 'Engraved marks and a dark grip.', unlock: quest('Finish 10 weekly quests.') },
  { id: 'gilded', cat: 'weapon', name: 'Gilded', desc: 'Gold grip and guard trim.', unlock: tier('Reach HT3 in any kit.') },
  { id: 'plain', cat: 'shield', name: 'Standard', desc: 'Blue with a white chevron.' },
  { id: 'oak', cat: 'shield', name: 'Oak', desc: 'Plain oak boards.' },
  { id: 'cross', cat: 'shield', name: 'Cross' },
  { id: 'halves', cat: 'shield', name: 'Halves' },
  { id: 'border', cat: 'shield', name: 'Border' },
  { id: 'stripes', cat: 'shield', name: 'Stripes' },
  { id: 'checker', cat: 'shield', name: 'Checker' },
  { id: 'sun', cat: 'shield', name: 'Sun', unlock: ach('Block 500 hits with a shield.') },
  { id: 'none', cat: 'trail', name: 'No trail' },
  { id: 'clean', cat: 'trail', name: 'Clean arc', desc: 'A thin white arc.' },
  { id: 'ember', cat: 'trail', name: 'Ember', desc: 'Warm sparks.' },
  { id: 'frost', cat: 'trail', name: 'Frost', desc: 'Pale blue flakes.' },
  { id: 'leaf', cat: 'trail', name: 'Leaf', desc: 'Small green leaves.' },
  { id: 'spark', cat: 'trail', name: 'Spark', desc: 'Short yellow streaks.' },
  { id: 'ink', cat: 'trail', name: 'Ink', desc: 'A dark brush stroke.' },
  { id: 'star', cat: 'trail', name: 'Starlight', desc: 'Tiny twinkling stars.', unlock: ach('Win 25 duels without losing a round.') },
  { id: 'sparks', cat: 'hitfx', name: 'Sparks', desc: 'Dark red bits and short white sparks (default).' },
  { id: 'stars', cat: 'hitfx', name: 'Stars', desc: 'Little star shapes.' },
  { id: 'shards', cat: 'hitfx', name: 'Shards', desc: 'Glassy shards.' },
  { id: 'puff', cat: 'hitfx', name: 'Puff', desc: 'A soft dust puff.' },
  { id: 'pixels', cat: 'hitfx', name: 'Pixels', desc: 'Square bits in your accent color.' },
  { id: 'petals', cat: 'hitfx', name: 'Petals', desc: 'Pink petals.' },
  { id: 'classic', cat: 'hitsound', name: 'Classic', desc: 'The default chop.' },
  { id: 'punch', cat: 'hitsound', name: 'Punch', desc: 'Heavy, dull punches.' },
  { id: 'plate', cat: 'hitsound', name: 'Plate', desc: 'Bright metal hits.' },
  { id: 'wood', cat: 'hitsound', name: 'Wood', desc: 'Hollow wooden knocks.' },
  { id: 'glass', cat: 'hitsound', name: 'Glass', desc: 'Crisp glassy clicks.' },
  { id: 'soft', cat: 'hitsound', name: 'Soft', desc: 'Quiet, soft thumps.' },
  { id: 'burst', cat: 'kill', name: 'Burst', desc: 'A quick ring of sparks (default).' },
  { id: 'shatter', cat: 'kill', name: 'Shatter', desc: 'Blocky shards fall away.' },
  { id: 'firework', cat: 'kill', name: 'Firework', desc: 'A small firework above them.' },
  { id: 'smoke', cat: 'kill', name: 'Smoke', desc: 'A grey smoke puff.' },
  { id: 'lightning', cat: 'kill', name: 'Lightning', desc: 'A short bolt from above.' },
  { id: 'leaves', cat: 'kill', name: 'Leaves', desc: 'A swirl of leaves.' },
  { id: 'souls', cat: 'kill', name: 'Souls', desc: 'Pale wisps rise slowly.', unlock: tier('Reach HT2 in any kit.') },
  { id: 'salute', cat: 'pose', name: 'Salute' },
  { id: 'raise', cat: 'pose', name: 'Weapon up' },
  { id: 'flex', cat: 'pose', name: 'Flex' },
  { id: 'bow', cat: 'pose', name: 'Bow' },
  { id: 'lean', cat: 'pose', name: 'Lean back' },
  { id: 'kneel', cat: 'pose', name: 'Kneel', unlock: ach('Win a duel without taking damage.') },
  { id: 'wave', cat: 'emote', name: 'Wave' },
  { id: 'clap', cat: 'emote', name: 'Clap' },
  { id: 'nod', cat: 'emote', name: 'Nod' },
  { id: 'shrug', cat: 'emote', name: 'Shrug' },
  { id: 'point', cat: 'emote', name: 'Point' },
  { id: 'cheer', cat: 'emote', name: 'Cheer' },
  { id: 'think', cat: 'emote', name: 'Think' },
  { id: 'dance', cat: 'emote', name: 'Dance', unlock: quest('Finish 30 daily quests.') },

  // ---- profile
  ...([
    ['newcomer', 'Newcomer'], ['duelist', 'Duelist'], ['challenger', 'Challenger'], ['swordhand', 'Swordhand'], ['axebearer', 'Axe Bearer'],
    ['skyborn', 'Skyborn'], ['archer', 'Archer'], ['alchemist', 'Alchemist'], ['survivor', 'Survivor'], ['strategist', 'Strategist'],
    ['sparring', 'Sparring Partner'], ['lefty', 'Left Click Hero'],
  ] as const).map(([id, name]): CosItem => ({ id, cat: 'title', name })),
  { id: 'resetter', cat: 'title', name: 'Sprint Resetter', unlock: ach('Land 500 sprint hits.') },
  { id: 'comboartist', cat: 'title', name: 'Combo Artist', unlock: ach('Land a 10-hit combo against a person.') },
  { id: 'shieldwall', cat: 'title', name: 'Shield Wall', unlock: ach('Block 500 hits with a shield.') },
  { id: 'breaker', cat: 'title', name: 'Shield Breaker', unlock: ach('Knock down 200 shields with an axe.') },
  { id: 'smasher', cat: 'title', name: 'Sky Smasher', unlock: ach('Land 100 mace smashes.') },
  { id: 'unbroken', cat: 'title', name: 'Unbroken', unlock: ach('Win 10 duels in a row against people.') },
  { id: 'bothunter', cat: 'title', name: 'Bot Hunter', unlock: ach('Beat every named bot once.') },
  { id: 'regular', cat: 'title', name: 'Regular', unlock: quest('Finish 20 daily quests.') },
  { id: 'veteran', cat: 'title', name: 'Veteran', unlock: ach('Play 500 duels against people.') },
  { id: 'champion', cat: 'title', name: 'Champion', unlock: tier('Reach HT1 in any kit.') },
  ...([
    ['sword', 'Sword'], ['axe_shield', 'Axe and Shield'], ['mace_spear', 'Mace and Spear'], ['uhc', 'UHC Lite'], ['pot', 'Pot Lite'], ['smp', 'SMP Simple'],
  ] as const).map(([id, name]): CosItem => ({ id: `kit_${id}`, cat: 'badge', name: `${name} fan`, desc: 'Shows your favorite kit.' })),
  { id: 'tutorial', cat: 'badge', name: 'Graduate', desc: 'Finished the tutorial.', unlock: ach('Finish the tutorial.') },
  { id: 'lessons', cat: 'badge', name: 'Studious', desc: 'Met the goal of every lesson.', unlock: ach('Meet the goal of all 8 lessons.') },
  { id: 'botslayer', cat: 'badge', name: 'Bot Slayer', desc: 'Beat an Expert bot.', unlock: ach('Beat an Expert bot.') },
  ...([
    ['white', 'White', 'f2f4f8'], ['sky', 'Sky', '7cc4ff'], ['mint', 'Mint', '6fe3b4'], ['lime', 'Lime', 'a6e05a'], ['sun', 'Sun', 'ffd34d'],
    ['orange', 'Orange', 'ff9a4a'], ['coral', 'Coral', 'ff7a70'], ['rose', 'Rose', 'ff8ac2'], ['violet', 'Violet', 'b79bff'], ['ice', 'Ice', 'bfe9ff'],
  ] as const).map(([id, name, color]): CosItem => ({ id, cat: 'namecolor', name, color })),
  { id: 'gold', cat: 'namecolor', name: 'Gold', color: 'f5c542', unlock: tier('Reach HT3 in any kit.') },
  { id: 'ruby', cat: 'namecolor', name: 'Ruby', color: 'ff4d6d', unlock: ach('Win 50 duels against people.') },
];

const BY_KEY = new Map(CATALOG.map((c) => [`${c.cat}:${c.id}`, c]));

export function cosItem(cat: Cat, id: string): CosItem | undefined {
  return BY_KEY.get(`${cat}:${id}`);
}

export function itemsOf(cat: Cat): CosItem[] {
  return CATALOG.filter((c) => c.cat === cat);
}

/**
 * Whether a player may use an item. `earned` holds the rare items a player has earned ("cat:id"); nothing can be
 * earned until tiers, quests and achievements exist (stage 8), so every rare item is locked until then.
 */
export function isUnlocked(item: CosItem | undefined, earned: ReadonlySet<string> = new Set()): boolean {
  if (!item) return false;
  return !item.unlock || earned.has(`${item.cat}:${item.id}`);
}

export const UNLOCK_WORD: Record<Unlock['by'], string> = { tier: 'Tier reward', quest: 'Quest reward', achievement: 'Achievement' };

/** Sanity: every look part has a catalog entry (checked by a test). */
export const LOOK_PARTS = { hair: HAIR_STYLES, face: FACE_STYLES, top: TOP_STYLES, bottom: BOTTOM_STYLES, shoes: SHOE_STYLES, cape: CAPES, hat: HATS, acc: ACCS } as const;
