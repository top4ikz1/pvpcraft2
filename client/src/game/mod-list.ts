/**
 * Every tool of the owner's mod menu (spec section 42 and the list in docs/SPEC_ADDITIONS.md) by name, and what is saved
 * about them: favorites, a key per tool, saved sets and teleport spots. What a tool does is in mod-tools.ts; this list
 * has no game code in it, so Settings can clean the saved part and the owner panel can show it outside a duel.
 */
export type ModCat = 'move' | 'player' | 'combat' | 'bots' | 'match' | 'world' | 'camera' | 'debug';
export const MOD_CATS: { id: ModCat; name: string; icon: string; hc: string }[] = [
  { id: 'move', name: 'Movement', icon: 'bolt', hc: 'blue' },
  { id: 'player', name: 'Player', icon: 'heart', hc: 'red' },
  { id: 'combat', name: 'Combat', icon: 'swords', hc: 'orange' },
  { id: 'bots', name: 'Bots', icon: 'bot', hc: 'teal' },
  { id: 'match', name: 'Match', icon: 'flag', hc: 'green' },
  { id: 'world', name: 'World', icon: 'hammer', hc: 'gold' },
  { id: 'camera', name: 'Camera', icon: 'camera', hc: 'purple' },
  { id: 'debug', name: 'Debug', icon: 'signal', hc: 'pink' },
];

export interface ToolInfo {
  id: string;
  cat: ModCat;
  name: string;
  hint: string;
  /** A picture from assets/ui, or 'i:' and one from assets/items. */
  icon: string;
  /** switch: on and off. number: a slider. choice: one of a few. do: happens once. panel: opens its own controls. */
  kind: 'switch' | 'number' | 'choice' | 'do' | 'panel';
  /** It works on the player picked at the top of the menu (you, the other one, or both). */
  sided?: boolean;
  /** local: only where this computer runs the duel (bots, training). online: only against people. play: not while watching. */
  where?: 'local' | 'online' | 'play';
  /** Only in a match that has this: a shrinking ring, a clock or ring to change, two teams, things to pick up, rounds to
   *  count, flags or beds, BedWars money, jump pads or wind spots in the floor. */
  needs?: 'ring' | 'clock' | 'teams' | 'pickups' | 'score' | 'goal' | 'beds' | 'pads';
  min?: number;
  max?: number;
  step?: number;
  /** The value that counts as off, and the one a key press jumps to the first time. */
  normal?: number | string;
  quick?: number | string;
  unit?: 'x' | '%' | 'ms' | 'speed';
  choices?: { v: string; label: string }[];
  /** On the button of a tool that happens once. */
  label?: string;
}

const T = (id: string, cat: ModCat, kind: ToolInfo['kind'], icon: string, name: string, hint: string, o: Partial<ToolInfo> = {}): ToolInfo => ({ id, cat, kind, icon, name, hint, ...o });
export const MOD_TOOLS: ToolInfo[] = [
  // ---- movement
  T('fly', 'move', 'switch', 'i:wind-charge', 'Fly', 'Jump goes up, sneak goes down.', { sided: true }),
  T('speed', 'move', 'number', 'bolt', 'Speed', 'How fast they walk, sprint and fly.', { sided: true, min: 0.1, max: 8, step: 0.1, normal: 1, quick: 2, unit: '%' }),
  T('jump', 'move', 'number', 'play', 'Jump strength', 'How hard they jump off the ground.', { sided: true, min: 0.1, max: 6, step: 0.1, normal: 1, quick: 1.5, unit: '%' }),
  T('gravity', 'move', 'number', 'undo', 'Gravity', 'For both players and everything thrown.', { min: 0, max: 4, step: 0.05, normal: 1, quick: 0.4, unit: '%' }),
  T('noclip', 'move', 'switch', 'block', 'No clip', 'Fly straight through blocks.', { sided: true }),
  T('tplook', 'move', 'do', 'target', 'Teleport where you look', 'You land on the block under your crosshair.', { label: 'Go there', where: 'play' }),
  T('tpthem', 'move', 'do', 'people', 'Teleport to the other player', 'You stand right where they are.', { label: 'Go to them', where: 'play' }),
  T('tphere', 'move', 'do', 'hand', 'Bring the other player', 'They stand right where you are.', { label: 'Bring them', where: 'play' }),
  T('swap', 'move', 'do', 'redo', 'Swap places', 'Both players trade spots.', { label: 'Swap' }),
  T('spots', 'move', 'panel', 'star', 'Saved spots', 'Remember a place on this map and go back to it.', { where: 'play' }),
  // ---- player
  T('god', 'player', 'switch', 'i:shield', 'God mode', 'Nothing hurts them, not even the void.', { sided: true }),
  T('endless', 'player', 'switch', 'i:golden-apple', 'Endless items', 'Arrows, apples, potions, blocks and crystals never run out.', { sided: true }),
  T('quick', 'player', 'switch', 'clock', 'No cooldowns', 'Shield, wind charge, potion and crystal are always ready.', { sided: true }),
  T('heal', 'player', 'do', 'heart', 'Heal', 'Back to 20 health.', { sided: true, label: 'Heal' }),
  T('refill', 'player', 'do', 'chest', 'Refill items', 'The full kit again, with every cooldown ready.', { sided: true, label: 'Refill' }),
  T('kit', 'player', 'panel', 'tunic', 'Switch kit', 'Another kit in the middle of the round.', { sided: true }),
  T('item', 'player', 'panel', 'gift', 'Give an item', 'It goes into the first free slot of the hotbar.', { sided: true }),
  T('kill', 'player', 'do', 'fire', 'End their life', 'The round goes on as after any other hit.', { sided: true, label: 'End it' }),
  // ---- combat
  T('damage', 'combat', 'number', 'i:sword', 'Damage', 'Every hit between the players.', { min: 0, max: 10, step: 0.25, normal: 1, quick: 2, unit: '%' }),
  T('knockback', 'combat', 'number', 'i:mace', 'Knockback', 'How far a hit pushes.', { min: 0, max: 10, step: 0.25, normal: 1, quick: 2, unit: '%' }),
  T('lab', 'combat', 'switch', 'list', 'Hit breakdown', 'Every hit step by step: weapon, charge, crit, armor, cap.'),
  T('arrows', 'combat', 'switch', 'send', 'Knockback arrows', 'An arrow shows where each hit pushes and how hard.'),
  T('hitboxes', 'combat', 'switch', 'picture', 'Hitboxes', 'The boxes that can be hit: players, arrows and crystals.'),
  T('reach', 'combat', 'switch', 'target', 'Reach line', 'Your weapon\'s reach, and how far away they are.', { where: 'play' }),
  T('hitlog', 'combat', 'switch', 'copy', 'Hit log', 'What your screen saw next to what the server decided.', { where: 'play' }),
  // ---- bots
  T('botlevel', 'bots', 'choice', 'bars', 'Level', 'How good the bot is from now on.', { where: 'local', choices: [{ v: '0', label: 'Easy' }, { v: '1', label: 'Medium' }, { v: '2', label: 'Hard' }, { v: '3', label: 'Pro' }] }),
  T('botstyle', 'bots', 'choice', 'head', 'Personality', 'How it likes to fight.', { where: 'local', choices: [{ v: 'plain', label: 'Plain' }, { v: 'rusher', label: 'Rusher' }, { v: 'defender', label: 'Defender' }, { v: 'trickster', label: 'Trickster' }, { v: 'coach', label: 'Coach' }] }),
  T('botkit', 'bots', 'panel', 'tunic', 'The bot\'s kit', 'It can fight with another kit than you.', { where: 'local' }),
  T('freeze', 'bots', 'switch', 'pause', 'Freeze the bots', 'They stand still where they are.', { where: 'local' }),
  T('copy', 'bots', 'switch', 'mirror', 'Copy my moves', 'It does what you do, facing you.', { where: 'local' }),
  T('blockbot', 'bots', 'switch', 'i:shield', 'Only block', 'It holds its shield up and never hits.', { where: 'local' }),
  T('strafebot', 'bots', 'switch', 'dice', 'Only strafe', 'It steps from side to side and never hits.', { where: 'local' }),
  T('plan', 'bots', 'switch', 'chat', 'Show its plan', 'Over its head: what it is doing and about to do.', { where: 'local' }),
  T('many', 'bots', 'panel', 'people', 'Fight many bots', 'A new match against up to 11 at once.', { where: 'local' }),
  // ---- match
  T('paused', 'match', 'switch', 'pause', 'Pause the duel', 'Nobody can move. Everybody sees that you paused it.'),
  T('rate', 'match', 'number', 'clock', 'Slow motion', 'How fast time runs. At 0% it stands still.', { where: 'local', min: 0, max: 2, step: 0.05, normal: 1, quick: 0.25, unit: '%' }),
  T('tick', 'match', 'do', 'play', 'One tick further', 'Time stands still and moves on by a 20th of a second.', { where: 'local', label: 'Next tick' }),
  T('round', 'match', 'panel', 'trophy', 'End the round', 'Give it to one of them, or to nobody.'),
  T('score', 'match', 'panel', 'bars', 'Set the score', 'Up to one before the win.', { needs: 'score' }),
  T('restart', 'match', 'do', 'redo', 'Restart the round', 'Everybody goes back to their start with a full kit.', { label: 'Restart' }),
  T('shrink', 'match', 'do', 'target', 'Shrink the arena now', 'The ring starts to move at once.', { needs: 'ring', label: 'Shrink' }),
  T('sudden', 'match', 'do', 'fire', 'Sudden death', 'The ring closes completely, the beds go, or overtime starts.', { needs: 'clock', label: 'Start it' }),
  T('addtime', 'match', 'do', 'clock', 'Add time', 'The match or the ring gets 30 seconds more.', { needs: 'clock', label: '+30 s' }),
  T('goals', 'match', 'do', 'flag', 'Flags and beds back', 'As at the start of the match. Everything else goes on.', { needs: 'goal', label: 'Put back' }),
  T('money', 'match', 'do', 'gem', 'Give money', '20 iron, 20 gold and 20 gems for the shop.', { needs: 'beds', sided: true, label: '+20 each' }),
  T('pads', 'match', 'switch', 'pad', 'Jump pads off', 'Jump pads and wind spots do nothing while this is on.', { needs: 'pads' }),
  T('teams', 'match', 'do', 'people', 'Swap the teams', 'Blue and red trade players and rounds.', { needs: 'teams', label: 'Swap' }),
  T('pickups', 'match', 'do', 'i:golden-apple', 'Put pickups back', 'Everything to pick up lies there again.', { needs: 'pickups', label: 'Reset' }),
  T('clear', 'match', 'do', 'eraser', 'Clear arrows and crystals', 'Everything thrown or placed that can still hurt.', { label: 'Clear' }),
  T('next', 'match', 'panel', 'picture', 'Next map', 'Where the rematch is played.', { where: 'play' }),
  // ---- world
  T('build', 'world', 'switch', 'hammer', 'Build mode', 'Left click breaks any block, right click places the one you picked.', { where: 'play' }),
  T('pick', 'world', 'panel', 'i:planks', 'Block to place', 'Used by build mode, Place and Fill.', { where: 'play' }),
  T('place', 'world', 'do', 'plus', 'Place a block', 'On the side of the block you look at.', { label: 'Place', where: 'play' }),
  T('dig', 'world', 'do', 'trash', 'Break a block', 'The block you look at, whatever it is.', { label: 'Break', where: 'play' }),
  T('area', 'world', 'panel', 'copy', 'Fill or clear an area', 'Mark two corners, then fill the box between them.', { where: 'play' }),
  T('map', 'world', 'do', 'undo', 'Put the map back', 'Every block as it was when the round began.', { label: 'Reset the map' }),
  T('time', 'world', 'choice', 'sun', 'Time of day', 'Only on your own screen, for pictures.', { normal: 'map', quick: 'sunset', choices: [{ v: 'map', label: 'As the map' }, { v: 'day', label: 'Day' }, { v: 'sunset', label: 'Sunset' }, { v: 'night', label: 'Night' }] }),
  T('weather', 'world', 'choice', 'bucket', 'Weather', 'Only on your own screen, for pictures.', { normal: 'clear', quick: 'rain', choices: [{ v: 'clear', label: 'Clear' }, { v: 'rain', label: 'Rain' }, { v: 'snow', label: 'Snow' }] }),
  // ---- camera
  T('freecam', 'camera', 'switch', 'camera', 'Free camera', 'Fly around while your player stands still. Scroll to change the speed.', { where: 'play' }),
  T('path', 'camera', 'panel', 'play', 'Camera path', 'Record a camera move, then play it back for a clip.'),
  T('zoom', 'camera', 'number', 'search', 'Zoom', 'Look closer.', { min: 1, max: 10, step: 0.5, normal: 1, quick: 4, unit: 'x' }),
  T('nohud', 'camera', 'switch', 'eye', 'Hide the display', 'No hearts, hotbar, names or crosshair, for clean clips.'),
  T('nohand', 'camera', 'switch', 'hand', 'Hide your hand', 'Your arm and the item in it.', { where: 'play' }),
  // ---- debug
  T('netgraph', 'debug', 'switch', 'signal', 'Net graph', 'Ping, jitter, late updates, server speed and messages.', { where: 'online' }),
  T('ghosts', 'debug', 'switch', 'mirror', 'Server ghosts', 'Boxes where the server has the players right now.', { where: 'online' }),
  T('lagms', 'debug', 'number', 'clock', 'Fake ping', 'Slows down your own connection only.', { where: 'online', min: 0, max: 500, step: 10, normal: 0, quick: 100, unit: 'ms' }),
  T('lagloss', 'debug', 'number', 'signal', 'Fake packet loss', 'That share of your messages gets lost and comes late.', { where: 'online', min: 0, max: 0.3, step: 0.01, normal: 0, quick: 0.05, unit: '%' }),
  T('people', 'debug', 'panel', 'people', 'Players here', 'Their ping, coins, tiers, mute and kick.', { where: 'online' }),
  T('limits', 'debug', 'panel', 'bars', 'Free server time today', 'How much of the free limit is used.', { where: 'online' }),
  T('errors', 'debug', 'panel', 'list', 'Error log', 'What went on in this browser, ready to copy.'),
];
export const toolInfo = (id: string): ToolInfo | undefined => MOD_TOOLS.find((t) => t.id === id);

/** A value the way it is read: 200%, 4x, 100 ms. */
export function toolValue(t: ToolInfo, v: number | string | boolean): string {
  if (typeof v === 'boolean') return v ? 'On' : 'Off';
  if (typeof v === 'string') return t.choices?.find((c) => c.v === v)?.label ?? v;
  return t.unit === '%' ? `${Math.round(v * 100)}%` : t.unit === 'ms' ? `${Math.round(v)} ms` : `${Math.round(v * 10) / 10}x`;
}

// ------------------------------------------------------------------ what is saved to the account

/** What was on, by tool id; sided tools have one entry a side ("speed@me", "god@them"). */
export type SetData = Record<string, number | string | boolean>;
export interface ModSet { name: string; data: SetData }
export interface Spot { name: string; x: number; y: number; z: number }
export interface ModPrefs { key: string; favs: string[]; keys: Record<string, string>; sets: ModSet[]; spots: Record<string, Spot[]> }
export const SETS_MAX = 8, SPOTS_MAX = 5;
export const modPrefs = (): ModPrefs => ({ key: 'ShiftRight', favs: ['fly', 'speed', 'god', 'hitboxes', 'freecam', 'heal'], keys: {}, sets: [], spots: {} });

const isCode = (v: unknown): v is string => typeof v === 'string' && /^[A-Za-z0-9]{1,20}$/.test(v);
export function cleanModPrefs(raw: unknown): ModPrefs {
  const d = modPrefs();
  if (!raw || typeof raw !== 'object') return d;
  const p = raw as Partial<Record<keyof ModPrefs, unknown>>, known = (id: unknown): id is string => typeof id === 'string' && !!toolInfo(id);
  const obj = (v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.entries(v as Record<string, unknown>) : []);
  const spot = (s: unknown): Spot[] => {
    const v = s as Partial<Spot> | null;
    return v && typeof v === 'object' && typeof v.name === 'string' && [v.x, v.y, v.z].every((n) => typeof n === 'number' && Number.isFinite(n)) ? [{ name: v.name.slice(0, 20), x: v.x!, y: v.y!, z: v.z! }] : [];
  };
  return {
    key: isCode(p.key) ? p.key : d.key,
    favs: Array.isArray(p.favs) ? [...new Set(p.favs.filter(known))] : d.favs,
    keys: Object.fromEntries(obj(p.keys).filter((e): e is [string, string] => known(e[0]) && isCode(e[1]))),
    sets: Array.isArray(p.sets)
      ? p.sets.filter((s): s is ModSet => !!s && typeof s === 'object' && typeof (s as ModSet).name === 'string').slice(0, SETS_MAX).map((s) => ({
        name: s.name.slice(0, 24),
        data: Object.fromEntries(obj(s.data).filter(([k, v]) => known(k.split('@')[0]) && ['number', 'string', 'boolean'].includes(typeof v)).slice(0, 80)) as SetData,
      }))
      : [],
    spots: Object.fromEntries(obj(p.spots).slice(0, 40).map(([m, l]) => [m.slice(0, 40), (Array.isArray(l) ? l.flatMap(spot) : []).slice(0, SPOTS_MAX)] as const).filter(([, l]) => l.length)),
  };
}
