/**
 * What's new (section 34, "in-game patch notes"; owner 2026-12-17: "when u go to the website make like a change list
 * or a log list of what changes we made"). In plain words for players, newest first. Add an entry at the top with
 * every release; the big Updates button on Home and on the log-in screen says NEW until a player opens it.
 * The full notes for the owner are in CHANGELOG.md.
 */
import { h, icon } from './dom.ts';
import { popup } from './ui.ts';

export interface Update {
  /** Unique, newest first. A new id marks the Updates button NEW until it is opened. */
  id: string;
  date: string;
  title: string;
  hc: 'blue' | 'red' | 'green' | 'gold' | 'purple' | 'orange' | 'teal' | 'pink';
  icon: string;
  items: string[];
}

export const UPDATES: Update[] = [
  {
    id: '2026-12-22c', date: 'Dec 22', title: 'Shields go up on both screens at once', hc: 'teal', icon: 'signal', items: [
      "Your opponent's shield is up on your screen at the same moment as on theirs. It used to come a fifth of a second late.",
      'A lowered shield shows right away too, so you can hit as soon as it drops.',
    ],
  },
  {
    id: '2026-12-22b', date: 'Dec 22', title: 'Shields that hold and solid walls', hc: 'blue', icon: 'swords', items: [
      'A shield that is up on your screen, or on the screen of the player who hits you, now always blocks from the front. Before, a slow connection let hits through it.',
      'A shield takes a quarter of a second to come up. You now see it rise, and it is only fully up, with its sound, at the moment it starts to block.',
      'Walking on into a block no longer shakes you back and forth online.',
      'The hand no longer sticks through the front of a raised shield.',
    ],
  },
  {
    id: '2026-12-22', date: 'Dec 22', title: 'Eleven new arenas and a new skin editor', hc: 'purple', icon: 'picture', items: [
      'Eleven new arenas: a sky dojo, a giant clock, a colosseum, a sunken oasis, a crystal cavern, a dragon skeleton, a castle, pirate ships, a giant chess board, a giant table and a giant tree stump. The neon and lava arenas are gone.',
      'Quick Duel: vote for a map instead of banning one. Two different votes? One of them is picked at random. Every arena is in, and the big ones start you closer together.',
      'The skin editor is new: paint straight on your character in 3D or on big, named sides, with ready colours, fills, shades and a mirror for both arms and legs.',
      "Your opponent's hearts float above their name. A wall hides both.",
      'The Ideas board takes pictures: pick a file, or paste a screenshot with Ctrl+V.',
      'Smooth edges: pick how much in Settings, Video. The hotbar and hearts are redrawn, sliders stay where you put them, and night arenas are calmer.',
      'Playing with the downloaded game file? Get the new one to play online.',
    ],
  },
  {
    id: '2026-12-17c', date: 'Dec 17', title: 'Livelier fights', hc: 'red', icon: 'swords', items: [
      'Players walk and turn smoothly even on a shaky connection, and shields, bows and fast clicks blend in instead of snapping.',
      'A player who is hit flinches away from the blow and flashes white for a blink, with sparks flying the way the hit went.',
      'A defeated player breaks into little blocks in the colours of their skin.',
      'Your items have weight: they sway as you move and get darker at night and under a roof.',
      'Every one of these has its own switch in Settings, Effects, Characters and weapons.',
    ],
  },
  {
    id: '2026-12-17', date: 'Dec 17', title: 'A new look, fairer duels', hc: 'gold', icon: 'crown', items: [
      'Brand new menus: tabs along the top (Q and E switch them), colour and an icon on everything.',
      'Home is where you pick how to play: Quick Duel, Bot duel or Training, each in its own colour, with a big PLAY button. Keys 1, 2 and 3 pick, Enter plays.',
      'No more seeing your opponent through walls: their name hides behind blocks, and their health is only in the panel at the top of your screen.',
      'New: this Updates page and the Ideas board. Tell us what you want in the game. Everybody can read the ideas.',
      'A quick right click always counts now, even on a slow computer, so crystals and shields never miss a tap.',
    ],
  },
  {
    id: '2026-12-16b', date: 'Dec 16', title: 'Sliders and shields', hc: 'blue', icon: 'gear', items: [
      'Every slider drags where you point. Interface size changes when you let go.',
      'Your shield design shows in Customize and on your hotbar.',
      'Menus can slide in and buttons react, each with its own switch in Settings.',
    ],
  },
  {
    id: '2026-12-16', date: 'Dec 16', title: 'Loading screens and a steadier connection', hc: 'teal', icon: 'signal', items: [
      'Every match opens on its arena with a loading bar instead of a black screen.',
      'No more freezing and snapping back when your connection hiccups.',
      'Crystals: set one on any block you aim at, no cooldown, two standing at once.',
      "Your opponent's ping shows next to yours. The Tab scoreboard no longer drops frames.",
      'Settings sorted into clear tabs.',
    ],
  },
  {
    id: '2026-12-15', date: 'Dec 15', title: 'One climate per arena', hc: 'orange', icon: 'fire', items: [
      'Cinder Knoll is a volcano, Glacier Flats is all ice, Frostforge is an old forge frozen over.',
    ],
  },
  {
    id: '2026-12-14', date: 'Dec 14', title: 'Crisp blocks, one accent colour', hc: 'green', icon: 'star', items: [
      'Every block texture redrawn sharper.',
      'The accent colour you pick reaches every button.',
      'The game file plays online by itself.',
    ],
  },
  {
    id: '2026-12-10', date: 'Dec 10', title: 'Crystal Lite and open arenas', hc: 'pink', icon: 'crystal', items: [
      'Crystals pop on any hit, from either player.',
      'Six open hill arenas for Quick Duel.',
    ],
  },
  {
    id: '2026-12-08', date: 'Dec 8', title: 'Bots that play like people', hc: 'red', icon: 'target', items: [
      'Bots react like real players: Easy is slow, Expert is quick, and strafing makes them miss.',
      'Twelve named bots with their own style, favourite kit and arena. Coaches give you a tip.',
    ],
  },
  {
    id: '2026-12-05', date: 'Dec 5', title: 'First playable', hc: 'purple', icon: 'swords', items: [
      'Duels online and against bots, every kit, the map ban and ranked tiers.',
    ],
  },
];

const SEEN_KEY = 'pvp2.seenUpdate';

/** True when the newest update was not shown on this computer yet. */
export function hasUnseenUpdate(): boolean {
  try {
    return localStorage.getItem(SEEN_KEY) !== UPDATES[0]!.id;
  } catch {
    return false;
  }
}

export function markUpdatesSeen(): void {
  try {
    localStorage.setItem(SEEN_KEY, UPDATES[0]!.id);
  } catch {
    /* storage blocked: it shows again next time, nothing else */
  }
}

/** One update as a block: its date, title and what changed. */
export function updateBlock(u: Update, latest = false): HTMLElement {
  return h('article', { class: `upd hc-${u.hc}${latest ? ' latest' : ''}` },
    h('div', { class: 'updh' }, h('span', { class: 'itile' }, icon(u.icon)),
      h('div', { class: 'col', style: 'gap:4px;min-width:0' }, h('span', { class: 'upddate' }, latest ? `NEW · ${u.date.toUpperCase()}` : u.date.toUpperCase()), h('h3', null, u.title.toUpperCase()))),
    h('ul', { class: 'updl' }, ...u.items.map((t) => h('li', null, t))));
}

/**
 * The big Updates button (owner 2026-12-17: "make it so the button is big and everybody can see the button so like not
 * a small button"): on Home and on the log in screen. Until you open it, it says NEW and names the newest update.
 */
export function newsButton(title: string, sub: string, onClick: () => void): HTMLButtonElement {
  const fresh = hasUnseenUpdate();
  const b = h('button', { class: `newsbtn${fresh ? ' fresh' : ''}`, type: 'button' },
    h('span', { class: 'ic' }, icon('bell')),
    h('span', { class: 'tx' }, h('b', null, title), h('span', null, fresh ? `New: ${UPDATES[0]!.title}` : sub)),
    fresh ? h('span', { class: 'newtag' }, 'NEW') : null);
  b.addEventListener('click', onClick);
  return b;
}

/** The What's new popup (on the log in screen, and once after an update). `more` opens the full page. */
export function showUpdates(o: { all?: boolean; more?: () => void } = {}): void {
  const list = o.all ? UPDATES : UPDATES.slice(0, 1);
  markUpdatesSeen();
  popup.show({
    title: "What's new", icon: 'bell', wide: true,
    body: h('div', { class: 'updpop' }, ...list.map((u, i) => updateBlock(u, i === 0))),
    actions: o.more
      ? [{ label: 'Close', cls: 'ghost' }, { label: 'All updates and the Ideas board', cls: 'primary', run: o.more }]
      : [{ label: 'Close', cls: 'primary' }],
  });
}
