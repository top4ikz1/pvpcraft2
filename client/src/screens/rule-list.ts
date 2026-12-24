/** Every rule of a match of your own: its name, its picture, what it does, and how it is said in words. */
import { NORMAL_RULES, type DuelRules, type NumRule, type SwitchRule } from '../../../shared/src/social/social.ts';
import { MODES, type ModeId } from '../../../shared/src/config/modes.ts';

const pct = (v: number) => `${Math.round(v * 100)}%`;
const hearts = (hp: number) => `${hp / 2} ${hp === 2 ? 'heart' : 'hearts'}`;
export interface NumInfo { id: NumRule; name: string; icon: string; help: string; group: string; say: (v: number) => string }
export interface SwitchInfo { id: SwitchRule; name: string; icon: string; help: string; group: string; /** Said when it is not as usual. */ word: string }

export const NUM_RULES: NumInfo[] = [
  { id: 'firstTo', name: 'Rounds to win', icon: 'rounds', group: 'The match', help: 'Whoever has this many first wins.', say: (v) => (v === 1 ? 'One' : `First to ${v}`) },
  { id: 'shrink', name: 'Shrinking arena', icon: 'shrink', group: 'The match', help: 'When the arena starts to close in.', say: (v) => (v < 0 ? 'As usual' : v === 0 ? 'Never' : `After ${v} min`) },
  { id: 'health', name: 'Health', icon: 'heart', group: 'Players', help: 'What everybody starts a round with.', say: hearts },
  { id: 'heal', name: 'Healing by itself', icon: 'regen', group: 'Players', help: 'Every 4 seconds, without eating.', say: (v) => (v < 0 ? 'As the kit' : v === 0 ? 'None' : hearts(v)) },
  { id: 'speed', name: 'Speed', icon: 'run', group: 'Players', help: 'How fast everybody runs.', say: pct },
  { id: 'jump', name: 'Jump height', icon: 'jump', group: 'Players', help: 'How strong a jump is.', say: pct },
  { id: 'gravity', name: 'Gravity', icon: 'gravity', group: 'Players', help: 'Low: you float. High: you drop like a stone.', say: pct },
  { id: 'reach', name: 'Reach', icon: 'reach', group: 'Fighting', help: 'How far a sword hits.', say: (v) => `${+(3 * v).toFixed(1)} blocks` },
  { id: 'damage', name: 'Damage', icon: 'damage', group: 'Fighting', help: 'What every hit takes off.', say: pct },
  { id: 'knockback', name: 'Knockback', icon: 'push', group: 'Fighting', help: 'How far a hit pushes.', say: pct },
  { id: 'wait', name: 'Attack cooldown', icon: 'timer', group: 'Fighting', help: 'How long a weapon takes to charge up again.', say: (v) => (v === 0 ? 'None' : pct(v)) },
];
export const SWITCH_RULES: SwitchInfo[] = [
  { id: 'crits', name: 'Critical hits', icon: 'crit', group: 'Fighting', help: 'More damage while you fall.', word: 'No critical hits' },
  { id: 'push', name: 'Hits only push', icon: 'hand', group: 'Fighting', help: 'Nothing hurts. Off the edge is out, as in Sumo.', word: 'Hits only push' },
  { id: 'friendly', name: 'Friendly fire', icon: 'friendly', group: 'Fighting', help: 'You can hurt your own team.', word: 'Friendly fire' },
  { id: 'fall', name: 'Fall damage', icon: 'fall', group: 'Players', help: 'Off: jump from anywhere.', word: 'No fall damage' },
  { id: 'endless', name: 'Endless items', icon: 'infinity', group: 'Items and blocks', help: 'Arrows, apples, blocks and the rest never run out.', word: 'Endless items' },
  { id: 'quick', name: 'No item cooldown', icon: 'bolt', group: 'Items and blocks', help: 'Potions, pearls and wind charges one after the other.', word: 'No item cooldown' },
  { id: 'pickups', name: 'Things to pick up', icon: 'gift', group: 'Items and blocks', help: 'Apples, health and wind charges lie on the arena.', word: 'Things to pick up' },
];
export const BUILD_SAY = { placed: 'What players build', all: 'Everything', none: 'Nothing' } as const;
export const SKY_SAY = { own: 'As each likes it', day: 'Day', sunset: 'Sunset', night: 'Night' } as const;
export const GROUP_ORDER = ['The match', 'Players', 'Fighting', 'Items and blocks'] as const;

/** Mixes that are fun as they are: one click, then change what you like. */
export const MIXES: { name: string; icon: string; say: string; set: Partial<DuelRules> }[] = [
  { name: 'Normal', icon: 'swords', say: 'As the game is', set: {} },
  { name: 'Moon', icon: 'moon', say: 'Float and jump high', set: { gravity: 0.3, jump: 1.3, fall: false, sky: 'night' } },
  { name: 'Turbo', icon: 'run', say: 'Everything faster', set: { speed: 1.8, jump: 1.3, wait: 0.5 } },
  { name: 'Glass', icon: 'crystal', say: 'Two hits and out', set: { health: 6, damage: 2 } },
  { name: 'Giants', icon: 'heart', say: '40 hearts each', set: { health: 80, knockback: 0.5, damage: 1.5 } },
  { name: 'Click fight', icon: 'timer', say: 'No cooldown at all', set: { wait: 0, health: 40, knockback: 0.75 } },
  { name: 'Long arms', icon: 'reach', say: 'Hit from 6 blocks', set: { reach: 2, damage: 0.75 } },
  { name: 'Home run', icon: 'push', say: 'Hits send you flying', set: { knockback: 3.5, fall: false, damage: 0.5 } },
  { name: 'Demolition', icon: 'hammer', say: 'Take the arena apart', set: { build: 'all', endless: true, quick: true } },
];
/** Does the setting mean anything in this way to play? */
export const ruleFits = (id: string, mode: ModeId): boolean => {
  const m = MODES[mode];
  if (id === 'firstTo') return m.goal !== 'bed';
  if (id === 'friendly') return mode === 'team2' || mode === 'team3' || !!m.goal;
  if (id === 'pickups') return !m.pickups && m.goal !== 'bed';
  if (id === 'push' || id === 'heal') return m.goal !== 'bed';
  return true;
};

/** What is not as usual in this way to play, in words: "First to 5", "Gravity 30%", "No fall damage". Empty for a normal match. */
export function ruleWords(r: DuelRules, mode: ModeId = 'duel'): string[] {
  const out: string[] = [];
  if (r.firstTo !== MODES[mode].firstTo && MODES[mode].goal !== 'bed') out.push(r.firstTo === 1 ? 'One round' : `First to ${r.firstTo}`);
  for (const x of NUM_RULES) if (x.id !== 'firstTo' && r[x.id] !== NORMAL_RULES[x.id]) out.push(x.id === 'health' ? x.say(r.health) : x.id === 'shrink' ? (r.shrink === 0 ? 'Never shrinks' : `Shrinks after ${r.shrink} min`) : x.id === 'wait' && r.wait === 0 ? 'No cooldown' : `${x.name} ${x.say(r[x.id]).toLowerCase()}`);
  for (const x of SWITCH_RULES) if (r[x.id] !== NORMAL_RULES[x.id]) out.push(x.word);
  if (r.build !== 'placed') out.push(r.build === 'all' ? 'Everything breaks' : 'No building');
  if (r.sky !== 'own') out.push(r.sky === 'day' ? 'By day' : r.sky === 'night' ? 'At night' : 'At sunset');
  return out;
}
