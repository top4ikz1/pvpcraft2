/**
 * Every cosmetic in the game (spec sections 22 and 37), its name, and how a rare one is earned. Most items are free
 * from the start; a rare one names exactly how to get it. Goals (`goal`) are earned by playing and count from a
 * player's own record (goals.ts, unlocks.ts): tiers and quests are such numbers too. Others cost coins, which are earned by
 * playing (progress/coins.ts), or come with a step of the season (progress/season.ts) and are in the shop after it.
 * Section 37 asks for at least 24 skins, 6 trails, 6 kill effects, 6 hit sound sets, 10 capes or accessories and 20
 * titles; stage 4 goes well past that (owner 2026-12-10: "an INSANE customization of like EVERYTHING"), and a test
 * counts them.
 */
import { KITS, KIT_ORDER } from '../config/game.ts';
import { goalText, type Need, type StatKey } from './goals.ts';
import { themeOfItem } from '../progress/season.ts';
import { TIER_NAMES } from '../progress/ranks.ts';
import { ACCS, BOTTOM_STYLES, CAPES, FACE_STYLES, HAIR_STYLES, HATS, PREMADE_IDS, SHOE_STYLES, TOP_STYLES } from './look.ts';

export type Cat =
  | 'skin' | 'hair' | 'face' | 'top' | 'bottom' | 'shoes' | 'cape' | 'hat' | 'acc'
  | 'weapon' | 'shield' | 'trail' | 'hitfx' | 'hitsound' | 'kill' | 'pose' | 'emote'
  | 'title' | 'badge' | 'namecolor';

export interface Unlock {
  by: 'tier' | 'quest' | 'achievement' | 'coins' | 'season';
  /** Exactly how to get it, shown on the item. */
  how: string;
  /** The number that earns it. */
  need?: Need;
  /** What it costs in coins. A season's item can be bought once its season is over. */
  price?: number;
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
  /** For name colors: the color, or two with a dash between them for one that runs from the first to the second. */
  color?: string;
  /** Came with this batch (the New filter shows the latest one). */
  since?: number;
}

/** The latest batch of items: what the New filter in Customize shows. */
export const NEWEST = 3;

export const CAT_NAMES: Record<Cat, string> = {
  skin: 'Skins', hair: 'Hair', face: 'Face', top: 'Tops', bottom: 'Bottoms', shoes: 'Shoes', cape: 'Capes', hat: 'Hats', acc: 'Accessories',
  weapon: 'Weapon looks', shield: 'Shield designs', trail: 'Swing trails', hitfx: 'Hit particles', hitsound: 'Hit sounds', kill: 'Kill effects',
  pose: 'Victory poses', emote: 'Emotes', title: 'Titles', badge: 'Badges', namecolor: 'Name colors',
};
/** One item of a category, for sentences ("New cape"). */
export const CAT_ONE: Record<Cat, string> = {
  skin: 'Skin', hair: 'Hair', face: 'Face', top: 'Top', bottom: 'Bottoms', shoes: 'Shoes', cape: 'Cape', hat: 'Hat', acc: 'Accessory',
  weapon: 'Weapon look', shield: 'Shield design', trail: 'Swing trail', hitfx: 'Hit particles', hitsound: 'Hit sound', kill: 'Kill effect',
  pose: 'Victory pose', emote: 'Emote', title: 'Title', badge: 'Badge', namecolor: 'Name color',
};

/** Earned by playing: a number from your record reaches `n`. */
const goal = (stat: StatKey, n: number): Unlock => ({ by: stat === 'tier' ? 'tier' : stat === 'dailies' || stat === 'weeklies' ? 'quest' : 'achievement', how: goalText(stat, n), need: { stat, n } });
/** Reaching a tier in any ranked kit. */
const tier = (name: (typeof TIER_NAMES)[number]): Unlock => goal('tier', TIER_NAMES.indexOf(name) + 1);
const coins = (price: number): Unlock => ({ by: 'coins', how: `Costs ${price} coins.`, price });
/** A step of a season's row; after the season it costs coins. */
const season = (key: string, price: number): Unlock => {
  const at = themeOfItem(key)!;
  return { by: 'season', how: `Step ${at.step + 1} of the ${at.theme.name} season. Afterwards it is in the shop.`, price };
};

const SKIN_NAMES = [
  'Scout', 'Ember', 'Fern', 'Knight', 'Violet', 'Rally', 'Tide', 'Nightfall',
  'Sprinter', 'Woodsman', 'Scholar', 'Frost', 'Rogue', 'Sunny', 'Captain', 'Gardener',
  'Rose', 'Striker', 'Reef', 'Gold Guard', 'Night Mage', 'Iron Shadow', 'Ember Knight', 'White Sage',
  'Miner', 'Pirate', 'Chef', 'Diver', 'Beekeeper', 'Stargazer', 'Pilot', 'Ranger',
  'Blacksmith', 'Skater', 'Monk', 'Detective', 'Racer', 'Farmer', 'Sailor', 'Snowboarder',
  'Astronaut', 'Viking', 'Samurai', 'Vampire', 'Robot', 'Playmaker', 'Firefighter', 'Popstar', 'Stitches', 'Snow Queen',
  'Raider', 'DJ', 'Ringmaster', 'Lifeguard', 'Jester', 'Shade', 'Adventurer', 'Gold Champion', 'Star Oracle', 'Grandmaster',
];
const SKIN_UNLOCK: Record<number, Unlock> = {
  20: tier('HT3'),
  21: goal('dailies', 15),
  22: goal('streak', 10),
  23: tier('HT2'),
  24: goal('wins', 100),
  26: goal('botwins', 10),
  30: goal('crits', 250),
  33: goal('broken', 25),
  35: goal('streak', 3),
  37: goal('sprint', 250),
  41: coins(400), 42: coins(250), 43: coins(400), 44: coins(400), 45: coins(600), 46: coins(120), 47: coins(250), 48: coins(250), 49: coins(400), 50: coins(700),
  51: coins(250), 52: coins(400), 53: coins(400), 54: coins(120), 55: coins(250), 56: coins(600), 57: coins(250), 58: coins(900), 59: goal('weeklies', 20), 60: tier('LT1'),
};

const title = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Ids that came before stage 4's second batch, per list: anything later is new. */
const OLD = { skin: 24, hair: 10, face: 6, top: 8, bottom: 5, shoes: 5 } as const;
/** The batch of stage 4 that filled those lists up. */
const FULL = { skin: 40 } as const;
const since = (i: number, old: number): { since?: number } => (i >= old ? { since: 2 } : {});

const HAIR_NAMES: Record<string, string> = { sidepart: 'Side part', bald: 'No hair', bowl: 'Bowl cut' };
const FACE_NAMES: Record<string, string> = { paint: 'Face paint' };
const TOP_NAMES: Record<string, string> = {
  tee: 'T-shirt', tank: 'Tank top', striped: 'Striped shirt', raglan: 'Baseball shirt', flannel: 'Flannel shirt', puffer: 'Puffer jacket',
};
const BOTTOM_NAMES: Record<string, string> = { track: 'Track pants', patched: 'Patched jeans', camo: 'Camo pants' };
const SHOE_NAMES: Record<string, string> = { hightops: 'High-tops', plain: 'Plain shoes', runners: 'Running shoes', rain: 'Rain boots', wraps: 'Cloth wraps' };

type Row = [id: string, name: string, desc?: string, unlock?: Unlock, tags?: string];
/** Rows of stage 4's second batch, and of stage 8's (`fresh`). */
const fresh = (cat: Cat, rows: Row[]): CosItem[] => batch(cat, rows).map((c) => ({ ...c, since: NEWEST }));
const batch = (cat: Cat, rows: Row[]): CosItem[] => rows.map(([id, name, desc, unlock, tags]) => ({
  id, cat, name, since: 2, ...(desc ? { desc } : {}), ...(unlock ? { unlock } : {}), ...(tags ? { tags } : {}),
}));

export const CATALOG: CosItem[] = [
  // ---- character
  ...PREMADE_IDS.map((id, i): CosItem => ({ id, cat: 'skin', name: SKIN_NAMES[i]!, ...(i >= FULL.skin ? { since: NEWEST } : since(i, OLD.skin)), ...(SKIN_UNLOCK[i + 1] ? { unlock: SKIN_UNLOCK[i + 1] } : {}) })),
  ...HAIR_STYLES.map((id, i): CosItem => ({ id, cat: 'hair', name: HAIR_NAMES[id] ?? title(id), ...since(i, OLD.hair) })),
  ...FACE_STYLES.map((id, i): CosItem => ({ id, cat: 'face', name: FACE_NAMES[id] ?? title(id), ...since(i, OLD.face) })),
  ...TOP_STYLES.map((id, i): CosItem => ({ id, cat: 'top', name: TOP_NAMES[id] ?? title(id), ...since(i, OLD.top) })),
  ...BOTTOM_STYLES.map((id, i): CosItem => ({ id, cat: 'bottom', name: BOTTOM_NAMES[id] ?? title(id), ...since(i, OLD.bottom) })),
  ...SHOE_STYLES.map((id, i): CosItem => ({ id, cat: 'shoes', name: SHOE_NAMES[id] ?? title(id), ...since(i, OLD.shoes) })),
  { id: 'none', cat: 'cape', name: 'No cape' },
  { id: 'cloth', cat: 'cape', name: 'Red cloth', tags: 'cape' },
  { id: 'checker', cat: 'cape', name: 'Checker', tags: 'cape' },
  { id: 'frost', cat: 'cape', name: 'Frost', tags: 'cape ice' },
  { id: 'leaf', cat: 'cape', name: 'Leaf', tags: 'cape green' },
  { id: 'ember', cat: 'cape', name: 'Ember', tags: 'cape fire' },
  { id: 'royal', cat: 'cape', name: 'Royal', tags: 'cape purple gold', unlock: tier('HT4') },
  { id: 'starry', cat: 'cape', name: 'Starry night', tags: 'cape stars', unlock: goal('combop', 10) },
  ...batch('cape', [
    ['bands', 'Bands', '', undefined, 'cape stripes'],
    ['cross', 'Cross', '', undefined, 'cape'],
    ['chevron', 'Chevrons', '', undefined, 'cape arrows'],
    ['heart', 'Heart', '', undefined, 'cape love'],
    ['waves', 'Waves', '', undefined, 'cape sea water'],
    ['bolt', 'Bolt', '', goal('crits', 100), 'cape lightning'],
    ['sun', 'Sunburst', '', goal('botwins', 5), 'cape'],
    ['sunset', 'Sunset', '', goal('duels', 10), 'cape fade'],
    ['diamond', 'Diamonds', '', undefined, 'cape'],
    ['halves', 'Halves', '', undefined, 'cape two'],
    ['honey', 'Honeycomb', '', goal('duels', 50), 'cape bee'],
    ['bricks', 'Bricks', '', undefined, 'cape wall'],
    ['moon', 'Moonlight', '', goal('bots', 4), 'cape night'],
  ]),
  ...fresh('cape', [
    ['camo', 'Camo', '', undefined, 'cape army green'],
    ['paw', 'Paw print', '', undefined, 'cape cat dog'],
    ['scales', 'Scales', '', coins(120), 'cape fish dragon'],
    ['swords', 'Crossed swords', '', coins(250), 'cape'],
    ['skull', 'Skull', '', coins(250), 'cape pirate'],
    ['feather', 'Feather', '', goal('dailies', 60), 'cape bird'],
    ['circuit', 'Circuit', '', coins(400), 'cape neon robot'],
    ['eye', 'Watching eye', '', coins(600), 'cape magic'],
    ['rainbow', 'Rainbow', '', coins(700), 'cape colors'],
    ['wyvern', 'Wyvern', 'A dragon with its wings spread.', coins(1500), 'cape dragon'],
    ['laurels', 'Laurels', 'For those who reached the first tier.', tier('LT1'), 'cape gold champion'],
    ['blizzard', 'Blizzard', '', season('cape:blizzard', 900), 'cape snow winter'],
    ['clockface', 'Clockwork', '', season('cape:clockface', 900), 'cape clock gears'],
    ['kraken', 'Kraken', '', season('cape:kraken', 900), 'cape sea'],
    ['nebula', 'Nebula', '', season('cape:nebula', 900), 'cape space stars'],
  ]),
  { id: 'none', cat: 'hat', name: 'No hat' },
  { id: 'cap', cat: 'hat', name: 'Cap' },
  { id: 'beanie', cat: 'hat', name: 'Beanie' },
  { id: 'strawhat', cat: 'hat', name: 'Straw hat' },
  { id: 'headband', cat: 'hat', name: 'Headband' },
  { id: 'crown', cat: 'hat', name: 'Crown', unlock: tier('HT1') },
  ...batch('hat', [
    ['tophat', 'Top hat'],
    ['cowboy', 'Cowboy hat'],
    ['chef', 'Chef hat'],
    ['miner', 'Miner helmet'],
    ['beret', 'Beret'],
    ['party', 'Party hat', '', goal('duels', 25)],
    ['wizard', 'Wizard hat', '', goal('kit:pot', 5)],
    ['flowers', 'Flower crown'],
    ['catears', 'Cat ears'],
    ['halo', 'Halo', '', goal('flawless', 1)],
    ['horns', 'Small horns', '', goal('wins', 5)],
    ['pirate', 'Pirate hat', '', goal('kit:uhc', 5)],
    ['fisher', 'Bucket hat'],
    ['fedora', 'Fedora'],
  ]),
  ...fresh('hat', [
    ['santa', 'Santa hat', '', coins(120), 'winter christmas'],
    ['bunny', 'Bunny ears', '', coins(250)],
    ['sombrero', 'Sombrero', '', coins(250)],
    ['propeller', 'Propeller cap', '', goal('events', 5)],
    ['mushroom', 'Mushroom', '', coins(400)],
    ['viking', 'Viking helmet', '', coins(400), 'horns'],
    ['cake', 'Birthday cake', 'With a candle on it.', coins(700)],
    ['dragon', 'Dragon horns', '', goal('bosses', 4)],
    ['laurel', 'Laurel wreath', '', tier('LT1'), 'gold champion'],
    ['earmuffs', 'Earmuffs', '', season('hat:earmuffs', 500), 'winter'],
    ['goggles', 'Brass goggles', '', season('hat:goggles', 500), 'steam'],
    ['shark', 'Shark hood', '', season('hat:shark', 500), 'sea fish'],
    ['antenna', 'Star antennae', '', season('hat:antenna', 500), 'space alien'],
  ]),
  { id: 'none', cat: 'acc', name: 'Nothing' },
  { id: 'scarf', cat: 'acc', name: 'Scarf' },
  { id: 'backpack', cat: 'acc', name: 'Backpack' },
  { id: 'glasses', cat: 'acc', name: 'Glasses' },
  { id: 'headphones', cat: 'acc', name: 'Headphones' },
  { id: 'pouch', cat: 'acc', name: 'Belt pouch' },
  ...batch('acc', [
    ['shades', 'Sunglasses'],
    ['quiver', 'Quiver', '', goal('arrows', 25), 'bow arrows'],
    ['wings', 'Small wings', '', goal('sweeps', 5)],
    ['medal', 'Medal', '', goal('wins', 10)],
    ['sash', 'Sash'],
    ['pads', 'Shoulder pads', '', goal('blocked', 50)],
    ['satchel', 'Satchel', '', undefined, 'bag'],
    ['bowtie', 'Bow tie'],
    ['mask', 'Bandana mask'],
    ['lantern', 'Belt lantern', '', goal('maps', 10), 'light'],
    ['flower', 'Flower', 'Behind the ear.'],
    ['tail', 'Tail', '', undefined, 'cat fox'],
  ]),
  ...fresh('acc', [
    ['bell', 'Bell collar', '', coins(120), 'cat'],
    ['scroll', 'Quest scroll', '', goal('dailies', 5), 'back'],
    ['plush', 'Teddy bear', 'Comes along on your back.', coins(250), 'bear back'],
    ['guitar', 'Guitar', '', coins(400), 'music back'],
    ['shell', 'Turtle shell', '', coins(400), 'back'],
    ['butterfly', 'Butterfly wings', '', coins(700), 'back'],
    ['jetpack', 'Jetpack', 'It does not fly. It looks like it could.', coins(900), 'back rocket'],
    ['dragonw', 'Dragon wings', '', coins(1800), 'back'],
  ]),

  // ---- weapons and effects (the material always follows the kit: these change the grip, engraving and trim only)
  { id: 'standard', cat: 'weapon', name: 'Standard', desc: 'The plain grip.' },
  { id: 'leather', cat: 'weapon', name: 'Leather wrap', desc: 'Brown leather grip.' },
  { id: 'crimson', cat: 'weapon', name: 'Crimson wrap', desc: 'Red cloth grip.' },
  { id: 'ocean', cat: 'weapon', name: 'Ocean wrap', desc: 'Blue cloth grip.' },
  { id: 'ivory', cat: 'weapon', name: 'Ivory', desc: 'Pale grip with a dark band.' },
  { id: 'engraved', cat: 'weapon', name: 'Engraved', desc: 'A thin line engraved along the head or blade.' },
  { id: 'runed', cat: 'weapon', name: 'Runed', desc: 'Engraved marks and a dark grip.', unlock: goal('weeklies', 10) },
  { id: 'gilded', cat: 'weapon', name: 'Gilded', desc: 'Gold grip and guard trim.', unlock: tier('HT3') },
  ...batch('weapon', [
    ['moss', 'Moss wrap', 'Green cloth grip.'],
    ['violet', 'Violet wrap', 'Purple cloth grip.'],
    ['charcoal', 'Charcoal', 'Plain dark grip.'],
    ['candy', 'Candy stripe', 'Red and white stripes along the grip.'],
    ['tiger', 'Tiger bands', 'Orange with dark bands.'],
    ['studded', 'Studded', 'Brown leather with pale studs.'],
    ['halves', 'Two-tone', 'Two colors, half and half.'],
    ['ember', 'Ember fade', 'Dark at the end, glowing orange at the top.'],
    ['glacier', 'Glacier fade', 'White fading to deep blue.'],
    ['etched', 'Zigzag etching', 'A zigzag engraved along the head or blade.'],
    ['copper', 'Copper trim', 'Copper guard and a dark grip.', goal('kit:sword', 10)],
    ['silver', 'Silver trim', 'Silver guard and a grey-blue grip.', goal('wins', 10)],
    ['starlit', 'Starlit', 'Points of light along the blade, navy grip.', goal('crits', 100)],
    ['regal', 'Regal', 'Purple grip with gold trim.', goal('streak', 5)],
  ]),
  ...fresh('weapon', [
    ['denim', 'Denim wrap', 'Washed blue cloth.'],
    ['sand', 'Sandy wrap', 'Pale desert cloth.'],
    ['rose', 'Rose wrap', 'Soft pink cloth grip.', coins(120)],
    ['jade', 'Jade', 'Deep green with a pale band.', coins(120)],
    ['bee', 'Bumblebee', 'Yellow and black, all the way down.', coins(250)],
    ['bone', 'Bone', 'A pale grip with carved marks.', coins(250)],
    ['sunset', 'Sunset fade', 'Violet at the end, orange at the top.', coins(250)],
    ['neon', 'Neon', 'A black grip and a line of light along the blade.', coins(400)],
    ['galaxy', 'Galaxy', 'Purple into blue, stars on the blade, silver trim.', coins(700)],
    ['dragon', 'Dragonbone', 'Red and gold with old runes.', goal('bosses', 2)],
    ['monarch', 'Monarch', 'Midnight blue, gold trim, runes.', coins(1200)],
    ['victor', 'Victor', 'White and gold, for winners of ranked matches.', goal('rankwins', 50)],
  ]),
  { id: 'plain', cat: 'shield', name: 'Standard', desc: 'Blue with a white chevron.' },
  { id: 'oak', cat: 'shield', name: 'Oak', desc: 'Plain oak boards.' },
  { id: 'cross', cat: 'shield', name: 'Cross' },
  { id: 'halves', cat: 'shield', name: 'Halves' },
  { id: 'border', cat: 'shield', name: 'Border' },
  { id: 'stripes', cat: 'shield', name: 'Stripes' },
  { id: 'checker', cat: 'shield', name: 'Checker' },
  { id: 'sun', cat: 'shield', name: 'Sun', unlock: goal('blocked', 500) },
  ...batch('shield', [
    ['quarters', 'Quarters'],
    ['chevrons', 'Chevrons'],
    ['diamond', 'Diamond'],
    ['heart', 'Heart'],
    ['star', 'Star', '', goal('kit:axe_shield', 10)],
    ['waves', 'Waves'],
    ['target', 'Target'],
    ['bolt', 'Bolt', '', goal('broken', 50)],
    ['crown', 'Crown', '', goal('wins', 25)],
    ['tree', 'Tree'],
    ['flame', 'Flame', '', goal('blocked', 100)],
    ['moon', 'Moon'],
    ['smile', 'Smile'],
    ['bands', 'Bands'],
    ['spiral', 'Spiral', '', goal('lessons', 3)],
    ['bricks', 'Bricks'],
  ]),
  ...fresh('shield', [
    ['clover', 'Clover'],
    ['fish', 'Fish'],
    ['note', 'Note'],
    ['sword', 'Sword'],
    ['cat', 'Cat', '', coins(120)],
    ['anchor', 'Anchor', '', coins(120)],
    ['pizza', 'Pizza', '', coins(250)],
    ['skull', 'Skull', '', coins(250)],
    ['gem', 'Gem', '', coins(250)],
    ['eye', 'Eye', '', coins(400)],
    ['dragon', 'Dragon', '', coins(800)],
    ['bronze', 'Bronze star', '', tier('HT5')],
    ['icicle', 'Icicles', '', season('shield:icicle', 300)],
    ['gearwork', 'Gears', '', season('shield:gearwork', 300)],
    ['tidewall', 'Tide', '', season('shield:tidewall', 300)],
    ['galaxy', 'Galaxy', '', season('shield:galaxy', 300)],
  ]),
  { id: 'none', cat: 'trail', name: 'No trail' },
  { id: 'clean', cat: 'trail', name: 'Clean arc', desc: 'A thin white arc.' },
  { id: 'ember', cat: 'trail', name: 'Ember', desc: 'Warm sparks.' },
  { id: 'frost', cat: 'trail', name: 'Frost', desc: 'Pale blue flakes.' },
  { id: 'leaf', cat: 'trail', name: 'Leaf', desc: 'Small green leaves.' },
  { id: 'spark', cat: 'trail', name: 'Spark', desc: 'Short yellow streaks.' },
  { id: 'ink', cat: 'trail', name: 'Ink', desc: 'A dark brush stroke.' },
  { id: 'star', cat: 'trail', name: 'Starlight', desc: 'Tiny twinkling stars.', unlock: goal('sweeps', 25) },
  ...batch('trail', [
    ['petal', 'Petals', 'Pink petals drift off the blade.'],
    ['bubble', 'Bubbles', 'Small rising bubbles.'],
    ['ribbon', 'Ribbon', 'A smooth, solid band.'],
    ['smoke', 'Smoke', 'A soft grey wisp.'],
    ['note', 'Notes', 'Little music notes.'],
    ['heart', 'Hearts', 'Tiny hearts.'],
    ['snow', 'Snow', 'Falling snow.'],
    ['ash', 'Ash', 'Dark flakes with a glowing edge.'],
    ['pixel', 'Pixels', 'Square bits in your accent color.'],
    ['rainbow', 'Rainbow', 'Every color along the arc.', goal('duels', 100)],
    ['gold', 'Gold dust', 'Fine golden dust.', goal('wins', 25)],
    ['comet', 'Comet', 'A bright head and a long tail.', goal('crits', 500)],
  ]),
  ...fresh('trail', [
    ['aqua', 'Aqua', 'A clean arc in sea green.'],
    ['ghost', 'Ghost', 'A pale wisp that lingers.'],
    ['clover', 'Clover', 'Lucky green leaves.', coins(120)],
    ['candy', 'Candy', 'Pink and mint sprinkles.', coins(120)],
    ['duo', 'Red and blue', 'Half red, half blue.', coins(250)],
    ['coins', 'Coins', 'Gold coins fall off the blade.', coins(400)],
    ['bolt', 'Lightning', 'A crackling blue-white line.', coins(600)],
    ['galaxy', 'Galaxy', 'Purple dust and little stars.', coins(900)],
    ['podium', 'Podium', 'Gold, silver and bronze.', tier('LT4')],
    ['frostline', 'Frostline', 'A line of ice with flakes along it.', season('trail:frostline', 400)],
    ['brass', 'Brass', 'Hot brass sparks.', season('trail:brass', 400)],
    ['current', 'Current', 'Water that swirls behind the blade.', season('trail:current', 400)],
    ['meteor', 'Meteor', 'A burning head and a violet tail.', season('trail:meteor', 400)],
  ]),
  { id: 'sparks', cat: 'hitfx', name: 'Sparks', desc: 'Dark red bits and short white sparks (default).' },
  { id: 'stars', cat: 'hitfx', name: 'Stars', desc: 'Little star shapes.' },
  { id: 'shards', cat: 'hitfx', name: 'Shards', desc: 'Glassy shards.' },
  { id: 'puff', cat: 'hitfx', name: 'Puff', desc: 'A soft dust puff.' },
  { id: 'pixels', cat: 'hitfx', name: 'Pixels', desc: 'Square bits in your accent color.' },
  { id: 'petals', cat: 'hitfx', name: 'Petals', desc: 'Pink petals.' },
  ...batch('hitfx', [
    ['hearts', 'Hearts', 'Small red hearts.'],
    ['bubbles', 'Bubbles', 'Round bubbles float up.'],
    ['snow', 'Snow', 'A puff of snow.'],
    ['leaves', 'Leaves', 'Green leaves fly off.'],
    ['notes', 'Notes', 'Music notes pop out.'],
    ['embers', 'Embers', 'Glowing orange bits.'],
    ['ink', 'Ink', 'Dark ink drops.'],
    ['confetti', 'Confetti', 'Bits of every color.', goal('wins', 5)],
    ['rings', 'Rings', 'Quick hollow rings.', goal('crits', 50)],
    ['coins', 'Coins', 'Spinning gold coins.', goal('damage', 5000)],
  ]),
  ...fresh('hitfx', [
    ['cubes', 'Cubes', 'Little stone blocks break off.'],
    ['splash', 'Splash', 'Drops of water.'],
    ['clover', 'Clover', 'Lucky green leaves.', coins(120)],
    ['candy', 'Candy', 'Pink and mint sprinkles.', coins(120)],
    ['bolts', 'Bolts', 'Short blue sparks.', goal('rung', 6)],
    ['gems', 'Gems', 'Red, green and blue stones.', coins(400)],
    ['galaxy', 'Galaxy', 'Violet dust and stars.', coins(600)],
  ]),
  { id: 'classic', cat: 'hitsound', name: 'Classic', desc: 'A knock and a click.' },
  { id: 'punch', cat: 'hitsound', name: 'Punch', desc: 'Heavy, dull punches.' },
  { id: 'plate', cat: 'hitsound', name: 'Plate', desc: 'Bright metal hits.' },
  { id: 'wood', cat: 'hitsound', name: 'Wood', desc: 'Hollow wooden knocks.' },
  { id: 'glass', cat: 'hitsound', name: 'Glass', desc: 'Crisp glassy clicks.' },
  { id: 'soft', cat: 'hitsound', name: 'Soft', desc: 'Quiet, soft thumps.' },
  ...batch('hitsound', [
    ['bell', 'Bell', 'A small, clear bell.'],
    ['stomp', 'Stomp', 'A heavy boot on the floor.'],
    ['tin', 'Tin', 'Clanking tin pots.'],
    ['click', 'Click', 'A short, dry click.'],
    ['slice', 'Slice', 'A quick knife slice.'],
    ['arcade', 'Arcade', 'A retro blip.'],
    ['pop', 'Pop', 'A small bubble pops.'],
  ]),
  { id: 'burst', cat: 'kill', name: 'Burst', desc: 'A quick ring of sparks (default).' },
  { id: 'shatter', cat: 'kill', name: 'Shatter', desc: 'Blocky shards fall away.' },
  { id: 'firework', cat: 'kill', name: 'Firework', desc: 'A small firework above them.' },
  { id: 'smoke', cat: 'kill', name: 'Smoke', desc: 'A grey smoke puff.' },
  { id: 'lightning', cat: 'kill', name: 'Lightning', desc: 'A short bolt from above.' },
  { id: 'leaves', cat: 'kill', name: 'Leaves', desc: 'A swirl of leaves.' },
  { id: 'souls', cat: 'kill', name: 'Souls', desc: 'Pale wisps rise slowly.', unlock: tier('HT2') },
  ...batch('kill', [
    ['confetti', 'Confetti', 'A burst of colored paper.'],
    ['hearts', 'Hearts', 'Hearts float up.'],
    ['bubbles', 'Bubbles', 'A column of bubbles.'],
    ['snowfall', 'Snowfall', 'Snow falls from above.'],
    ['petals', 'Petals', 'A ring of pink petals.'],
    ['notes', 'Notes', 'A little tune of notes.'],
    ['rings', 'Rings', 'Rings climb up the body.'],
    ['ash', 'Ash', 'Glowing ash drifts away.'],
    ['geyser', 'Geyser', 'A jet of water shoots up.', goal('kit:uhc', 10)],
    ['coins', 'Coins', 'Gold coins spill out.', goal('wins', 25)],
    ['vortex', 'Vortex', 'Everything spins inward.', goal('kit:mace_spear', 10)],
    ['pillar', 'Light pillar', 'A thin pillar of light.', goal('streak', 5)],
  ]),
  ...fresh('kill', [
    ['cubes', 'Rubble', 'They fall apart into little blocks.'],
    ['splash', 'Splash', 'A big round splash.'],
    ['candy', 'Candy', 'Pink and mint sprinkles rain down.', coins(250)],
    ['fountain', 'Star fountain', 'Stars shoot up and fall round.', coins(400)],
    ['moths', 'Butterflies', 'A cloud of them flies off.', coins(500)],
    ['tornado', 'Tornado', 'A spinning wind from the ground up.', coins(700)],
    ['rainbow', 'Rainbow', 'An arch in seven colors.', coins(900)],
    ['finale', 'Grand finale', 'Three fireworks, one after another.', coins(1800)],
    ['bosskey', 'Banished', 'Runes circle them, then nothing is left.', goal('bosses', 6)],
    ['iceburst', 'Ice burst', 'Frozen for a blink, then a thousand shards.', season('kill:iceburst', 700)],
    ['cogs', 'Out of order', 'Gears and springs fly everywhere.', season('kill:cogs', 700)],
    ['tentacles', 'The Kraken', 'Arms reach up and pull them down.', season('kill:tentacles', 700)],
    ['supernova', 'Supernova', 'Pulled in, then a ring of light.', season('kill:supernova', 700)],
  ]),
  { id: 'salute', cat: 'pose', name: 'Salute' },
  { id: 'raise', cat: 'pose', name: 'Weapon up' },
  { id: 'flex', cat: 'pose', name: 'Flex' },
  { id: 'bow', cat: 'pose', name: 'Bow' },
  { id: 'lean', cat: 'pose', name: 'Lean back' },
  { id: 'kneel', cat: 'pose', name: 'Kneel', unlock: goal('flawless', 1) },
  ...batch('pose', [
    ['arms', 'Arms crossed'],
    ['sky', 'Point up'],
    ['hero', 'Stand tall'],
    ['guard', 'On guard'],
    ['stretch', 'Stretch'],
    ['welcome', 'Open arms'],
    ['sit', 'Sit down', '', goal('botwins', 10)],
    ['dab', 'Dab', '', goal('wins', 5)],
  ]),
  ...fresh('pose', [
    ['nap', 'Quick nap'],
    ['zen', 'Zen', '', coins(250)],
    ['archer', 'Archer', '', coins(250)],
    ['victor', 'Victor', 'Both arms high.', tier('LT3')],
  ]),
  { id: 'wave', cat: 'emote', name: 'Wave' },
  { id: 'clap', cat: 'emote', name: 'Clap' },
  { id: 'nod', cat: 'emote', name: 'Nod' },
  { id: 'shrug', cat: 'emote', name: 'Shrug' },
  { id: 'point', cat: 'emote', name: 'Point' },
  { id: 'cheer', cat: 'emote', name: 'Cheer' },
  { id: 'think', cat: 'emote', name: 'Think' },
  { id: 'dance', cat: 'emote', name: 'Dance', unlock: goal('dailies', 30) },
  ...batch('emote', [
    ['no', 'Shake head'],
    ['facepalm', 'Facepalm'],
    ['laugh', 'Laugh'],
    ['hail', 'Salute'],
    ['flap', 'Flap', 'Like a chicken.'],
    ['yawn', 'Yawn'],
    ['come', 'Come here'],
    ['jacks', 'Star jumps'],
    ['robot', 'Robot', '', goal('botwins', 25)],
    ['guitar', 'Air guitar', '', goal('duels', 50)],
  ]),
  ...fresh('emote', [
    ['zombie', 'Zombie walk'],
    ['swim', 'Swim', '', coins(120)],
    ['drums', 'Air drums', '', coins(250)],
    ['hop', 'Victory hop', '', goal('teamwins', 3)],
    ['swing', 'Swing dance', '', coins(600)],
  ]),

  // ---- profile
  ...([
    ['newcomer', 'Newcomer'], ['duelist', 'Duelist'], ['challenger', 'Challenger'], ['swordhand', 'Swordhand'], ['axebearer', 'Axe Bearer'],
    ['skyborn', 'Skyborn'], ['archer', 'Archer'], ['alchemist', 'Alchemist'], ['survivor', 'Survivor'], ['strategist', 'Strategist'],
    ['sparring', 'Sparring Partner'], ['lefty', 'Left Click Hero'],
  ] as const).map(([id, name]): CosItem => ({ id, cat: 'title', name })),
  ...batch('title', [
    ['rookie', 'Rookie'], ['wanderer', 'Wanderer'], ['cloudy', 'Cloudwalker'], ['nightowl', 'Night Owl'], ['earlyup', 'Early Bird'],
    ['splash', 'Potion Thrower'], ['shardy', 'Crystal Hand'], ['builder', 'Block Builder'], ['quickdrw', 'Quickdraw'], ['calm', 'Calm One'],
    ['lucky', 'Lucky One'], ['applecook', 'Golden Apple Cook'], ['speedy', 'Speedy'], ['quiet', 'Quiet Type'], ['fairplay', 'Good Sport'],
    ['afk', 'Back in a Minute'], ['lagless', 'Zero Ping'], ['snacks', 'Here for the Snacks'],
  ]),
  { id: 'resetter', cat: 'title', name: 'Sprint Resetter', unlock: goal('sprint', 500) },
  { id: 'comboartist', cat: 'title', name: 'Combo Artist', unlock: goal('combop', 10) },
  { id: 'shieldwall', cat: 'title', name: 'Shield Wall', unlock: goal('blocked', 500) },
  { id: 'breaker', cat: 'title', name: 'Shield Breaker', unlock: goal('broken', 200) },
  { id: 'smasher', cat: 'title', name: 'Sky Smasher', unlock: goal('smashes', 100) },
  { id: 'unbroken', cat: 'title', name: 'Unbroken', unlock: goal('streak', 10) },
  { id: 'bothunter', cat: 'title', name: 'Bot Hunter', unlock: goal('bots', 12) },
  { id: 'regular', cat: 'title', name: 'Regular', unlock: goal('dailies', 20) },
  { id: 'veteran', cat: 'title', name: 'Veteran', unlock: goal('played', 500) },
  { id: 'champion', cat: 'title', name: 'Champion', unlock: tier('HT1') },
  ...batch('title', [
    ['firstwin', 'Winner', '', goal('wins', 1)],
    ['tendown', 'Ten Down', '', goal('wins', 10)],
    ['rising', 'Rising Star', '', goal('wins', 25)],
    ['proven', 'Proven', '', goal('wins', 50)],
    ['century', 'Centurion', '', goal('wins', 100)],
    ['unstop', 'Unstoppable', '', goal('wins', 250)],
    ['onaroll', 'On a Roll', '', goal('streak', 3)],
    ['hotstrk', 'Hot Streak', '', goal('streak', 5)],
    ['warmedup', 'Warmed Up', '', goal('duels', 5)],
    ['keen', 'Keen', '', goal('duels', 50)],
    ['tireless', 'Tireless', '', goal('duels', 250)],
    ['botbreak', 'Bot Breaker', '', goal('botwins', 50)],
    ['machines', 'Machine Hunter', '', goal('botwins', 100)],
    ['giant', 'Giant Slayer', '', goal('expert', 5)],
    ['critic', 'Critic', '', goal('crits', 100)],
    ['sharpeye', 'Sharp Eye', '', goal('crits', 1000)],
    ['thousand', 'Thousand Cuts', '', goal('hits', 1000)],
    ['heavy', 'Heavy Hands', '', goal('hits', 5000)],
    ['wrecker', 'Wrecking Ball', '', goal('damage', 20000)],
    ['juggler', 'Juggler', '', goal('combo', 6)],
    ['endless', 'Endless Combo', '', goal('combo', 15)],
    ['eagle', 'Eagle Eye', '', goal('arrows', 100)],
    ['boom', 'Demolition', '', goal('blasts', 50)],
    ['explorer', 'Explorer', '', goal('maps', 12)],
    ['traveler', 'World Traveler', '', goal('maps', 22)],
    ['untouch', 'Untouched', '', goal('flawless', 3)],
    ['clean', 'Clean Sweep', '', goal('sweeps', 10)],
    ['swordm', 'Sword Master', '', goal('kit:sword', 25)],
    ['axem', 'Axe Master', '', goal('kit:axe_shield', 25)],
    ['macem', 'Mace Master', '', goal('kit:mace_spear', 25)],
    ['uhcm', 'UHC Master', '', goal('kit:uhc', 25)],
    ['potm', 'Pot Master', '', goal('kit:pot', 25)],
    ['smpm', 'SMP Master', '', goal('kit:smp', 25)],
    ['crystalm', 'Crystal Master', '', goal('kit:crystal', 25)],
    ['nethopm', 'Netherite Master', '', goal('kit:nethop', 25)],
    ['speedm', 'Speed Demon', '', goal('kit:speed', 25)],
    ['sumom', 'Yokozuna', '', goal('kit:sumo', 25)],
    ['bowm', 'Bow Master', '', goal('kit:bow', 25)],
    ['tridentm', 'Sea King', '', goal('kit:trident', 25)],
    ['fireballm', 'Fire Starter', '', goal('kit:fireball', 25)],
    ['cartm', 'Cart Driver', '', goal('kit:cart', 25)],
  ]),
  ...fresh('title', [
    ['morning', 'Not a Morning Person'], ['oneround', 'One More Round'], ['blockhd', 'Blockhead'], ['mainchar', 'Main Character'], ['goodluck', 'Good Luck Charm'], ['cloudgaz', 'Cloud Gazer'],
    ['ranked', 'Ranked', '', tier('LT5')],
    ['contend', 'Contender', '', goal('rankwins', 1)], ['gladiat', 'Gladiator', '', goal('rankwins', 25)], ['warlord', 'Warlord', '', goal('rankwins', 100)],
    ['quester', 'Quest Taker', '', goal('dailies', 3)], ['questm', 'Quest Master', '', goal('dailies', 150)], ['weekend', 'Weekly Hero', '', goal('weeklies', 3)],
    ['climber', 'Climber', '', goal('rung', 3)], ['laddert', 'Top of the Ladder', '', goal('rung', 12)],
    ['bosskill', 'Boss Hunter', '', goal('bosses', 1)], ['bossking', 'Boss of Bosses', '', goal('bosses', 10)],
    ['partygo', 'Party Goer', '', goal('events', 3)], ['eventful', 'Never Misses a Party', '', goal('events', 20)],
    ['teammate', 'Team Player', '', goal('teamwins', 5)], ['captain', 'Team Captain', '', goal('teamwins', 25)],
    ['lastone', 'Last One Left', '', goal('lastwins', 3)], ['unbeat', 'The Survivor', '', goal('lastwins', 15)],
    ['flagger', 'Flag Thief', '', goal('flagwins', 3)], ['flagm', 'Flag Bearer', '', goal('flagwins', 15)],
    ['bedbreak', 'Bed Breaker', '', goal('bedwins', 3)], ['nosleep', 'No Sleep for You', '', goal('bedwins', 15)],
    ['lvl20', 'Seasoned', '', goal('level', 20)], ['lvl40', 'Old Hand', '', goal('level', 40)],
    ['snackb', 'Snack Break', '', coins(60)], ['notabot', 'Definitely Not a Bot', '', coins(60)], ['oops', 'Wrong Button', '', coins(60)], ['cheese', 'Certified Cheese', '', coins(60)],
    ['legday', 'Skipped Leg Day', '', coins(60)], ['tryhard', 'Try Hard', '', coins(120)], ['clutch', 'Clutch Player', '', coins(120)], ['menace', 'A Menace', '', coins(120)],
    ['sleepy', 'Half Asleep', '', coins(120)], ['sweaty', 'Pure Sweat', '', coins(120)], ['villain', 'The Villain', '', coins(250)], ['legend', 'Local Legend', '', coins(250)],
    ['phantom', 'Phantom', '', coins(250)], ['goat', 'The GOAT', '', coins(400)], ['kingpin', 'Kingpin', '', coins(400)], ['royalty', 'Royalty', '', coins(700)], ['million', 'Coin Collector', '', coins(1500)],
    ['frostbit', 'Frostbitten', '', season('title:frostbit', 150)], ['tinkerer', 'Tinkerer', '', season('title:tinkerer', 150)],
    ['deepdiver', 'Deep Diver', '', season('title:deepdiver', 150)], ['stargazer', 'Stargazer', '', season('title:stargazer', 150)],
  ]),
  ...KIT_ORDER.map((id): CosItem => ({ id: `kit_${id}`, cat: 'badge', name: `${KITS[id].name} fan`, desc: 'Shows your favorite kit.' })),
  ...batch('badge', [
    ['heart', 'Heart', 'Just a heart.'],
    ['smile', 'Smile', 'Be nice.'],
  ]),
  { id: 'tutorial', cat: 'badge', name: 'Graduate', desc: 'Finished the tutorial.', unlock: goal('tutorial', 1) },
  { id: 'lessons', cat: 'badge', name: 'Studious', desc: 'Met the goal of eight lessons.', unlock: goal('lessons', 8) },
  { id: 'botslayer', cat: 'badge', name: 'Bot Slayer', desc: 'Beat an Expert bot.', unlock: goal('expert', 1) },
  ...batch('badge', [
    ['win1', 'First win', 'Won a duel against a person.', goal('wins', 1)],
    ['win10', '10 wins', 'Won 10 duels against people.', goal('wins', 10)],
    ['win50', '50 wins', 'Won 50 duels against people.', goal('wins', 50)],
    ['win100', '100 wins', 'Won 100 duels against people.', goal('wins', 100)],
    ['streak5', 'Streak of 5', 'Won 5 in a row against people.', goal('streak', 5)],
    ['streak10', 'Streak of 10', 'Won 10 in a row against people.', goal('streak', 10)],
    ['crit', 'Critical', 'Landed 250 critical hits.', goal('crits', 250)],
    ['combo', 'Combo', 'Landed an 8-hit combo.', goal('combo', 8)],
    ['guard', 'Guard', 'Blocked 250 hits.', goal('blocked', 250)],
    ['axe', 'Shield breaker', 'Knocked down 100 shields.', goal('broken', 100)],
    ['mace', 'Smasher', 'Landed 50 mace smashes.', goal('smashes', 50)],
    ['arrow', 'Marksman', 'Hit with 50 arrows.', goal('arrows', 50)],
    ['blast', 'Blaster', 'Hit with 25 crystal blasts.', goal('blasts', 25)],
    ['maps', 'Traveler', 'Played on 22 different arenas.', goal('maps', 22)],
    ['bots', 'Bot collector', 'Beat every named bot.', goal('bots', 12)],
  ]),
  ...TIER_NAMES.map((t): CosItem => ({ id: t.toLowerCase(), cat: 'badge', name: `Tier ${t}`, desc: `Reached ${t} in a ranked kit.`, unlock: tier(t), since: NEWEST })),
  ...fresh('badge', [
    ['paw', 'Paw', 'For animal people.'],
    ['bolt', 'Bolt', 'Quick.'],
    ['rank25', 'Ranked fighter', 'Won 25 ranked matches.', goal('rankwins', 25)],
    ['scroll', 'Quests', 'Finished 40 daily quests.', goal('dailies', 40)],
    ['calendar', 'Every week', 'Finished 5 weekly quests.', goal('weeklies', 5)],
    ['ladder', 'Ladder', 'Climbed the whole bot ladder.', goal('rung', 12)],
    ['boss', 'Boss beaten', 'Beat a boss of the week.', goal('bosses', 1)],
    ['team', 'Team', 'Won 10 Team Fights.', goal('teamwins', 10)],
    ['last', 'Last one', 'Won Last One Standing 5 times.', goal('lastwins', 5)],
    ['flag', 'Flag', 'Won Capture the Flag 5 times.', goal('flagwins', 5)],
    ['bed', 'Bed', 'Won BedWars 5 times.', goal('bedwins', 5)],
    ['lvl10', 'Level 10', 'Reached level 10.', goal('level', 10)],
    ['lvl25', 'Level 25', 'Reached level 25.', goal('level', 25)],
    ['lvl50', 'Level 50', 'Reached level 50.', goal('level', 50)],
    ['gem', 'Gem', '', coins(250)],
    ['skull', 'Skull', '', coins(250)],
    ['duck', 'Duck', 'Quack.', coins(400)],
    ['crown', 'Little crown', '', coins(900)],
    ['snowflake', 'Snowflake', 'From the Frostfall season.', season('badge:snowflake', 200)],
    ['cog', 'Cog', 'From the Clockwork season.', season('badge:cog', 200)],
    ['anchor', 'Anchor', 'From the Deep Sea season.', season('badge:anchor', 200)],
    ['comet', 'Falling star', 'From the Starfall season.', season('badge:comet', 200)],
  ]),
  ...([
    ['white', 'White', 'f2f4f8'], ['sky', 'Sky', '7cc4ff'], ['mint', 'Mint', '6fe3b4'], ['lime', 'Lime', 'a6e05a'], ['sun', 'Sun', 'ffd34d'],
    ['orange', 'Orange', 'ff9a4a'], ['coral', 'Coral', 'ff7a70'], ['rose', 'Rose', 'ff8ac2'], ['violet', 'Violet', 'b79bff'], ['ice', 'Ice', 'bfe9ff'],
  ] as const).map(([id, name, color]): CosItem => ({ id, cat: 'namecolor', name, color })),
  ...([
    ['silver', 'Silver', 'c4ccd8'], ['steel', 'Steel', '9fb4cc'], ['teal', 'Teal', '4fd1c5'], ['aqua', 'Aqua', '5ee6f0'], ['grass', 'Grass', '7ed36a'],
    ['cream', 'Cream', 'fff0c8'], ['sand', 'Sand', 'e6c88a'], ['peach', 'Peach', 'ffbf9a'], ['copper', 'Copper', 'e89a6a'], ['blush', 'Blush', 'ffb3c6'],
    ['magenta', 'Magenta', 'ff7ae0'], ['lilac', 'Lilac', 'd8b8ff'], ['denim', 'Denim', '8aa8ff'],
  ] as const).map(([id, name, color]): CosItem => ({ id, cat: 'namecolor', name, color, since: 2 })),
  { id: 'gold', cat: 'namecolor', name: 'Gold', color: 'f5c542', unlock: tier('HT3') },
  { id: 'ruby', cat: 'namecolor', name: 'Ruby', color: 'ff4d6d', unlock: goal('wins', 50) },
  ...([
    ['emerald', 'Emerald', '2fe07a', goal('wins', 10)], ['sapphire', 'Sapphire', '4a9bff', goal('crits', 500)], ['amethyst', 'Amethyst', 'c07aff', goal('streak', 5)],
    ['amber', 'Amber', 'ffb020', goal('botwins', 25)],
  ] as const).map(([id, name, color, unlock]): CosItem => ({ id, cat: 'namecolor', name, color, unlock, since: 2 })),
  ...([
    ['cherry', 'Cherry', 'ff5470', coins(120)], ['tang', 'Tangerine', 'ff8a2a', coins(120)], ['lemon', 'Lemon', 'fff04a', coins(120)], ['neon', 'Neon', '4aff8a', coins(250)],
    ['electric', 'Electric', '3ad0ff', coins(250)], ['bubble', 'Bubblegum', 'ff6ac8', coins(250)],
    ['platinum', 'Platinum', 'ffffff-9fc0e0', tier('LT2')], ['dawn', 'Dawn', 'ffb84a-ff5a8a', coins(700)], ['lagoon', 'Lagoon', '4affc0-4a9aff', coins(700)],
    ['twilight', 'Twilight', 'ff7ae0-7a6aff', coins(900)], ['toxic', 'Toxic', 'e8ff4a-2ae07a', coins(900)], ['royalty', 'Royal', 'ffd84a-c06aff', coins(1200)],
    ['prism', 'Prism', '5ae0ff-ff8af0', goal('level', 60)],
  ] as const).map(([id, name, color, unlock]): CosItem => ({ id, cat: 'namecolor', name, color, unlock, since: NEWEST })),
];

const BY_KEY = new Map(CATALOG.map((c) => [`${c.cat}:${c.id}`, c]));

export function cosItem(cat: Cat, id: string): CosItem | undefined {
  return BY_KEY.get(`${cat}:${id}`);
}

export function itemsOf(cat: Cat): CosItem[] {
  return CATALOG.filter((c) => c.cat === cat);
}

/** Whether a player may use an item. `earned` holds the rare items they have earned, as "cat:id" (unlocks.ts). */
export function isUnlocked(item: CosItem | undefined, earned: ReadonlySet<string> = new Set()): boolean {
  if (!item) return false;
  return !item.unlock || earned.has(`${item.cat}:${item.id}`);
}

/** What an emote does, after a name: "Kim waves". */
const EMOTE_VERBS: Record<string, string> = {
  wave: 'waves', clap: 'claps', nod: 'nods', shrug: 'shrugs', point: 'points', cheer: 'cheers', think: 'thinks', dance: 'dances', no: 'shakes their head',
  facepalm: 'facepalms', laugh: 'laughs', hail: 'salutes', flap: 'flaps like a chicken', yawn: 'yawns', come: 'waves you over', jacks: 'does star jumps',
  robot: 'does the robot', guitar: 'plays air guitar', zombie: 'walks like a zombie', swim: 'swims through the air', drums: 'plays air drums', hop: 'hops for joy', swing: 'swing dances',
};
export const emoteVerb = (id: string): string => EMOTE_VERBS[id] ?? 'waves';

export const UNLOCK_WORD: Record<Unlock['by'], string> = { tier: 'Tier reward', quest: 'Quest reward', achievement: 'Achievement', coins: 'In the shop', season: 'Season reward' };

/** Sanity: every look part has a catalog entry (checked by a test). */
export const LOOK_PARTS = { hair: HAIR_STYLES, face: FACE_STYLES, top: TOP_STYLES, bottom: BOTTOM_STYLES, shoes: SHOE_STYLES, cape: CAPES, hat: HATS, acc: ACCS } as const;
