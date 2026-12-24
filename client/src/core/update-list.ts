/**
 * The updates players read (section 34, "in-game patch notes"), newest first. Owner 2026-12-22: "make it so that all the
 * info about updates is short and actually exciting to read about not long and boring". So: a title that says the best
 * thing, then at most four lines a player reads in a second, each with its own icon. Say what is fun or fixed, never
 * how it works; the details are in CHANGELOG.md. client/test/updates.test.ts keeps the lengths.
 */
export const TITLE_MAX = 26, LINE_MAX = 46, LINES_MAX = 4;

export interface Update {
  /** Unique, newest first. A new id marks the Updates button NEW until it is opened. */
  id: string;
  date: string;
  title: string;
  hc: 'blue' | 'red' | 'green' | 'gold' | 'purple' | 'orange' | 'teal' | 'pink';
  icon: string;
  /** Icon and line. */
  items: [string, string][];
}

export const UPDATES: Update[] = [
  {
    id: '2026-12-24a', date: 'Dec 24', title: 'RANKED IS HERE', hc: 'gold', icon: 'crown', items: [
      ['crown', 'LT5 to HT1 in every kit. Who gets HT1 first?'],
      ['coin', 'Earn coins, buy skins, capes and effects'],
      ['bot', 'Beat the boss of the week and climb the ladder'],
      ['calendar', 'Quests, a snowy season, a new event every day'],
    ],
  },
  {
    id: '2026-12-23g', date: 'Dec 23', title: 'Armor, music, your rules', hc: 'purple', icon: 'note', items: [
      ['hammer', 'Build ANY kit. Change EVERY rule. Any arena'],
      ['shield', 'Real armor on everybody, gold to netherite'],
      ['note', 'Music! And every single sound is new'],
      ['gear', 'Settings and the pause menu look insane now'],
    ],
  },
  {
    id: '2026-12-23f', date: 'Dec 23', title: 'Six crazy new kits', hc: 'orange', icon: 'fire', items: [
      ['send', 'Trident: it flies back, or it throws YOU'],
      ['fire', 'Fireballs and TNT carts. Things go boom'],
      ['hand', 'Sumo: push them off a giant pizza'],
      ['star', 'Mace, Crystal and Netherite got way better'],
    ],
  },
  {
    id: '2026-12-23e', date: 'Dec 23', title: 'Flags and beds', hc: 'red', icon: 'bed', items: [
      ['flag', 'Capture the Flag: steal it, bring it home'],
      ['bed', 'BedWars: shop, bridge, break their beds'],
      ['bridge', 'Hold C and your bridge builds itself'],
      ['pad', 'Get shot out of a cannon at the circus'],
    ],
  },
  {
    id: '2026-12-23d', date: 'Dec 23', title: 'Home is alive', hc: 'gold', icon: 'picture', items: [
      ['picture', 'The camera flies round your Home arena'],
      ['gear', 'Or make it spin, or stand still, in Settings'],
      ['star', 'Loading screens are razor sharp now'],
    ],
  },
  {
    id: '2026-12-23c', date: 'Dec 23', title: 'Team Fight is here', hc: 'teal', icon: 'people', items: [
      ['people', 'Team Fight: 2v2 and 3v3'],
      ['crown', 'Last One Standing: up to 12 players'],
      ['fire', 'Two arenas sink into the sea as you fight'],
      ['star', 'Who is the MVP? The points decide'],
    ],
  },
  {
    id: '2026-12-23b', date: 'Dec 23', title: '11 wild new arenas', hc: 'pink', icon: 'picture', items: [
      ['star', 'Fight on the moon, or in a football stadium'],
      ['swords', 'Candy land, a pinball table, a pop-up book'],
      ['fire', 'A kraken has the beach. Run under its arms'],
      ['trash', 'The 11 old boring ones are gone'],
    ],
  },
  {
    id: '2026-12-23', date: 'Dec 23', title: 'Bring your friends', hc: 'green', icon: 'people', items: [
      ['people', 'Add friends, chat and party up'],
      ['key', 'Custom lobbies: your arena, your rules'],
      ['eye', 'Watch any duel live'],
      ['chat', 'GG! Even the bots talk back'],
    ],
  },
  {
    id: '2026-12-22e', date: 'Dec 22', title: 'Menus that shine', hc: 'blue', icon: 'star', items: [
      ['star', 'Color, light and detail on every screen'],
      ['picture', 'Pick your arena right from Home'],
      ['check', 'Clean labels you can read at a glance'],
      ['bolt', 'Click PLAY right away, it waits for the server'],
    ],
  },
  {
    id: '2026-12-22d', date: 'Dec 22', title: 'Make it all yours', hc: 'orange', icon: 'tunic', items: [
      ['chest', '443 items, and you unlock the rare ones'],
      ['heart', 'Restyle your hearts, hotbar and hit numbers'],
      ['target', 'Draw your own crosshair'],
      ['swords', 'A different look for every weapon'],
    ],
  },
  {
    id: '2026-12-22c', date: 'Dec 22', title: 'Shields up!', hc: 'teal', icon: 'swords', items: [
      ['signal', 'Shields go up on both screens at once'],
      ['lock', 'No more hits straight through a shield'],
      ['check', 'Running into walls stopped shaking you'],
    ],
  },
  {
    id: '2026-12-22', date: 'Dec 22', title: '11 brand new arenas', hc: 'purple', icon: 'picture', items: [
      ['star', 'Pirate ships, a castle, a giant chess board'],
      ['people', 'Vote for the map before every duel'],
      ['pencil', 'Paint your own skin right on your 3D character'],
      ['fire', 'Neon and lava maps: gone for good'],
    ],
  },
  {
    id: '2026-12-17c', date: 'Dec 17', title: 'Hits you can feel', hc: 'red', icon: 'swords', items: [
      ['bolt', 'Players flinch and flash when you land one'],
      ['fire', 'Kills shatter them into little blocks'],
      ['swords', 'Your weapon has real weight now'],
    ],
  },
  {
    id: '2026-12-17', date: 'Dec 17', title: 'A whole new look', hc: 'gold', icon: 'crown', items: [
      ['crown', 'New menus, bold colors, one big PLAY button'],
      ['lock', 'No more spotting players through walls'],
      ['star', 'Ideas board: you say it, we build it'],
    ],
  },
  {
    id: '2026-12-16b', date: 'Dec 16', title: 'Smooth sliders', hc: 'blue', icon: 'gear', items: [
      ['gear', 'Sliders go exactly where you drag them'],
      ['tunic', 'Your shield design shows on your hotbar'],
    ],
  },
  {
    id: '2026-12-16', date: 'Dec 16', title: 'Goodbye, freezes', hc: 'teal', icon: 'signal', items: [
      ['signal', 'A lag spike no longer throws you back'],
      ['crystal', 'Crystals: two at once, zero cooldown'],
      ['picture', 'Every match loads in on its own arena'],
    ],
  },
  {
    id: '2026-12-15', date: 'Dec 15', title: 'Frozen worlds', hc: 'orange', icon: 'moon', items: [
      ['moon', 'Glacier Flats is solid ice, edge to edge'],
      ['fire', 'Frostforge: an old forge, frozen over'],
    ],
  },
  {
    id: '2026-12-14', date: 'Dec 14', title: 'Sharper than ever', hc: 'green', icon: 'star', items: [
      ['star', 'Every single block redrawn'],
      ['pencil', 'Pick a color and every button wears it'],
      ['chest', 'The whole game in one file, online too'],
    ],
  },
  {
    id: '2026-12-10', date: 'Dec 10', title: 'Crystals go boom', hc: 'pink', icon: 'crystal', items: [
      ['crystal', 'One hit from anyone and they pop'],
      ['sun', '6 open hill arenas to fight on'],
    ],
  },
  {
    id: '2026-12-08', date: 'Dec 8', title: 'Bots with attitude', hc: 'red', icon: 'target', items: [
      ['people', '12 named bots, each with their own style'],
      ['bolt', 'Easy is sleepy. Expert is scary fast'],
      ['target', 'Strafe and watch them miss'],
    ],
  },
  {
    id: '2026-12-05', date: 'Dec 5', title: 'Day one', hc: 'purple', icon: 'swords', items: [
      ['people', 'Duel real players or bots, with every kit'],
      ['target', 'Pick a kit, pick a map, fight'],
    ],
  },
];
