/**
 * Friends, chat, parties, custom lobbies and the owner's tools: the numbers and message shapes the server and the
 * browser share (spec sections 16, 19, 28 to 31, 41 to 43). Players are named by username, which never changes; the
 * server's own numbers for them are never sent out.
 */
import type { KitId } from '../config/game.ts';
import { MODES, cleanShape, isMode, kitsFor, type ModeId, type Shape } from '../config/modes.ts';
import { customMaps } from '../world/maps.ts';
import { cleanRules, type DuelRules } from './rules.ts';
import { cosItem } from '../cosmetics/catalog.ts';
import { defaultGear, gearOf } from '../cosmetics/gear.ts';

export const SOCIAL = { maxFriends: 200, maxRequests: 50, partySize: 6, roomSize: 12, codeLen: 6, inviteMs: 60_000, challengeMs: 30_000, awayKeepMs: 60_000 } as const;
export const CHAT = { maxLen: 200, burst: 5, windowMs: 6000, page: 40, keepDays: 30 } as const;

/** Letters that are never mistaken for one another (no 0 O 1 I L). */
export const CODE_LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

/** A person as the lists show them. `nc`: the color of their name (hex), when they picked one. */
/** `t`: their tiers as a short code (progress/ranks.ts packTiers). */
export interface Person { username: string; nick: string; skin: string; nc?: string; gear?: string; t?: string }
/** The name color inside a gear code, or undefined for the plain one. */
export function nameColorOf(gear: string): string | undefined {
  const id = gearOf(gear).namecolor;
  return id === defaultGear().namecolor ? undefined : cosItem('namecolor', id)?.color;
}

// ------------------------------------------------------------------ privacy (section 27: privacy and chat options)
export type Who = 'all' | 'friends' | 'none';
export interface Privacy {
  /** Who may send a friend request ("friends" means friends of nobody: it is not offered). */
  requests: 'all' | 'none';
  messages: Who;
  invites: Who;
  watch: Who;
  /** Shown as offline to everyone but the owner. */
  hidden: boolean;
}
export const OPEN: Privacy = { requests: 'all', messages: 'all', invites: 'all', watch: 'all', hidden: false };
const WHO: Who[] = ['all', 'friends', 'none'];
/** The privacy choices inside a player's saved settings, checked. */
export function privacyOf(settings: Record<string, unknown>): Privacy {
  const who = (k: string): Who => (WHO.includes(settings[k] as Who) ? (settings[k] as Who) : 'all');
  return { requests: settings['pvRequests'] === 'none' ? 'none' : 'all', messages: who('pvMessages'), invites: who('pvInvites'), watch: who('pvWatch'), hidden: settings['pvHidden'] === true };
}

// ------------------------------------------------------------------ the friends list
export interface Friend extends Person {
  since: number;
  /** Duels between us: mine won, theirs won, my streak (negative: theirs), the kit we play most. */
  won: number;
  lost: number;
  streak: number;
  kit: string;
}
export interface SocialList {
  code: string;
  friends: Friend[];
  incoming: (Person & { at: number })[];
  outgoing: (Person & { at: number })[];
  blocked: Person[];
  muted: Person[];
}
export interface WeekRow extends Person { me: boolean; won: number; played: number }
/** Another player's card. */
export interface PlayerCard extends Person {
  created: number;
  owner: boolean;
  friend: boolean;
  requested: boolean;
  asked: boolean;
  blocked: boolean;
  muted: boolean;
  stats: { wins: number; played: number; bestStreak: number; longestCombo: number; accuracy: number };
  won: number;
  lost: number;
  streak: number;
  kit: string;
  /** Tiers now and at their best, points and place in the rankings, level and part of the world. */
  p?: string;
  points?: number;
  place?: number;
  lv?: number;
  region?: string;
}

// ------------------------------------------------------------------ reports (section 41)
export const REPORT_REASONS = ['harassment', 'hate', 'personal', 'cheating', 'name', 'other'] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];
export const REASON_NAMES: Record<ReportReason, string> = {
  harassment: 'Bullying or harassment', hate: 'Hate', personal: 'Shares personal information', cheating: 'Cheating', name: 'Bad name or skin', other: 'Something else',
};

// ------------------------------------------------------------------ chat
export type Channel = 'lobby' | 'party' | 'room' | 'match' | 'dm';
export const CHANNELS: Channel[] = ['lobby', 'party', 'room', 'match', 'dm'];
export interface ChatMsg {
  id: number;
  ch: Channel;
  /** For a direct message: the other player's username, as the reader sees it. */
  with?: string;
  from: Person;
  text: string;
  at: number;
  /** The message this one answers. */
  re?: { id: number; nick: string; text: string };
  owner?: boolean;
  /** Only for the writer's own team (match chat in a team fight). */
  team?: boolean;
}
/** Quick reactions in a match (section 21). The words are fixed, so they can never carry a message. */
export const REACTIONS: { id: string; text: string; icon: string }[] = [
  { id: 'gg', text: 'GG', icon: 'trophy' }, { id: 'glhf', text: 'Good luck!', icon: 'star' }, { id: 'nice', text: 'Nice hit!', icon: 'swords' },
  { id: 'close', text: 'So close!', icon: 'heart' }, { id: 'wow', text: 'Wow!', icon: 'bolt' }, { id: 'again', text: 'One more?', icon: 'redo' },
];
export const REACTION_GAP_MS = 1500;
export const EMOJI = ['😀', '😂', '😅', '😎', '😮', '😢', '😡', '🤔', '👍', '👎', '👏', '🙌', '🤝', '👋', '💪', '🙏', '❤️', '🔥', '⭐', '🎉', '🏆', '⚔️', '🛡️', '🏹', '💎', '🍎', '💀', '👑', '⚡', '✅'];

/** One line of chat as it may be stored: no control characters, no runs of spaces, at most CHAT.maxLen letters. */
export function cleanChat(s: unknown): string {
  return [...String(s ?? '').replace(/[\u0000-\u001f\u007f\u200b-\u200f\u2028-\u202e\u2060-\u2069\ufeff]/g, ' ').replace(/\s+/g, ' ').trim()].slice(0, CHAT.maxLen).join('');
}

// ------------------------------------------------------------------ custom duels (sections 16, 28, 30)
export * from './rules.ts';

/** How a custom duel gets its map: both vote, a random one that was not just played, or this one. */
export type MapPick = 'vote' | 'random' | string;
/** `mode`: which way to play (a duel when it is left out: saved setups from before stage 6). `shape`: teams and players in
 *  each, for the modes with a goal (stage 7). */
export interface DuelSetup { kit: KitId; map: MapPick; rules: DuelRules; mode?: ModeId; shape?: Shape }
export function cleanSetup(v: unknown): DuelSetup {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  const mode = isMode(o['mode']) ? o['mode'] : 'duel', rules = cleanRules(o['rules']);
  // A kit of their own goes with the rules (rules.own); a normal kit leaves none behind.
  const kit: KitId = o['kit'] === 'custom' && rules.own && MODES[mode].goal !== 'bed' ? 'custom' : kitsFor(mode).includes(o['kit'] as KitId) ? (o['kit'] as KitId) : 'sword';
  if (kit !== 'custom') delete rules.own;
  const map = o['map'] === 'vote' || o['map'] === 'random' || customMaps(mode).includes(o['map'] as string) ? (o['map'] as string) : 'random';
  // Until 2026-12-23 things to pick up were a part of the setup, not of the rules. BedWars has gems instead.
  if (o['pickups'] === true) rules.pickups = true;
  if (MODES[mode].goal === 'bed' || MODES[mode].pickups) rules.pickups = false;
  const given = (o['rules'] as { firstTo?: unknown } | undefined)?.firstTo;
  if (MODES[mode].goal === 'bed') rules.firstTo = 1;
  else if (typeof given !== 'number') rules.firstTo = MODES[mode].firstTo;
  return { kit, map, rules, ...(mode === 'duel' ? {} : { mode }),
    ...(MODES[mode].goal ? { shape: cleanShape(mode, o['shape']) } : {}) };
}

/** A bot in a seat of a custom lobby: "bot:<level>". A player's name never has a colon in it. */
export const botSeat = (s: string | null): number => (s?.startsWith('bot:') ? Math.max(0, Math.min(3, Number(s.slice(4)) || 0)) : -1);
/** How many seats a custom lobby has for this setup. */
export const seatsOf = (s: Pick<DuelSetup, 'mode' | 'shape'>): number => { const m = MODES[s.mode ?? 'duel']; return m.goal ? cleanShape(m.id, s.shape).teams * cleanShape(m.id, s.shape).per : m.max; };

export type InviteKind = 'party' | 'room' | 'challenge';
export interface Invite { id: string; kind: InviteKind; from: Person; until: number; setup?: DuelSetup; code?: string }
export interface PartyView { id: string; leader: string; members: (Person & { online: boolean })[] }
export interface RoomMember extends Person { ready: boolean; online: boolean }
export interface RoomView {
  code: string;
  open: boolean;
  host: string;
  setup: DuelSetup;
  /** The seats, one side after the other: usernames, bots (botSeat), or null for a free one. Everyone else watches. */
  seats: (string | null)[];
  members: RoomMember[];
  playing: string | null;
}
export interface RoomLine { code: string; host: Person; kit: string; map: string; rules: DuelRules; mode?: ModeId; shape?: Shape; players: number; seatsFree: number; playing: boolean }
/** `players`: in seat order, bots too; `sides` says who is with whom (left out for a duel). `score`: rounds won by side. */
export interface LiveMatch { id: string; kit: string; /** The name and the picture of a kit somebody built. */ own?: { name: string; icon: string }; map: string; mode?: ModeId; sides?: number[]; players: (Person & { bot?: boolean })[]; score: number[]; since: number; watchers: number; custom: boolean; ranked?: boolean; /** The stricter of the two players' choices. */ watch: Who }
/** News on Home besides the duels (section 34): tiers reached, streaks, the boss of the week, the bot ladder, a week's winner. */
export type NewsItem = { at: number; who: { username: string; nick: string } } & (
  | { kind: 'tier'; ladder: string; tier: number } | { kind: 'streak'; n: number } | { kind: 'boss'; name: string } | { kind: 'rung'; n: number } | { kind: 'season'; n: number; points: number }
);
/** One private conversation in the list: the other player, the last message and how many are new. */
export interface Talk { with: Person; last: ChatMsg; unread: number }
/** What Accounts tells the Lobby about a player: who may reach them, and who may not. */
export interface Relations {
  friends: number[];
  blocks: number[];
  mutes: number[];
  privacy: Privacy;
  /** Muted by the owner until this time (0: not muted). */
  hush: number;
  owner: boolean;
}

// ------------------------------------------------------------------ from the owner to everybody
export interface Announcement { id: number; text: string; at: number; until: number }
export interface GameEvent { id: number; title: string; text: string; icon: string; kit: string; starts: number; ends: number }
export interface Board { announcements: Announcement[]; events: GameEvent[] }
export const EVENT_ICONS = ['star', 'swords', 'trophy', 'crown', 'fire', 'bolt', 'calendar', 'target'];
export const BAN_HOURS = [1, 24, 168, 720, 0] as const;
