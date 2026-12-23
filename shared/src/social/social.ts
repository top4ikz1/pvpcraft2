/**
 * Friends, chat, parties, custom lobbies and the owner's tools: the numbers and message shapes the server and the
 * browser share (spec sections 16, 19, 28 to 31, 41 to 43). Players are named by username, which never changes; the
 * server's own numbers for them are never sent out.
 */
import type { KitId } from '../config/game.ts';
import { MODES, cleanShape, isMode, kitsFor, type ModeId, type Shape } from '../config/modes.ts';
import { mapsFor } from '../world/maps.ts';
import { cosItem } from '../cosmetics/catalog.ts';
import { defaultGear, gearOf } from '../cosmetics/gear.ts';

export const SOCIAL = { maxFriends: 200, maxRequests: 50, partySize: 6, roomSize: 12, codeLen: 6, inviteMs: 60_000, challengeMs: 30_000, awayKeepMs: 60_000 } as const;
export const CHAT = { maxLen: 200, burst: 5, windowMs: 6000, page: 40, keepDays: 30 } as const;

/** Letters that are never mistaken for one another (no 0 O 1 I L). */
export const CODE_LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

/** A person as the lists show them. `nc`: the color of their name (hex), when they picked one. */
export interface Person { username: string; nick: string; skin: string; nc?: string; gear?: string }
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
export interface DuelRules {
  firstTo: 1 | 2 | 3 | 5;
  damage: number;
  knockback: number;
  gravity: number;
  speed: number;
}
export const NORMAL_RULES: DuelRules = { firstTo: 3, damage: 1, knockback: 1, gravity: 1, speed: 1 };
export const RULE_STEPS = { firstTo: [1, 2, 3, 5], damage: [0.5, 1, 2], knockback: [0.5, 1, 2], gravity: [0.5, 1, 1.5], speed: [0.75, 1, 1.5] } as const;
export function cleanRules(r: unknown): DuelRules {
  const o = (r && typeof r === 'object' ? r : {}) as Record<string, unknown>;
  const pick = <K extends keyof typeof RULE_STEPS>(k: K) => ((RULE_STEPS[k] as readonly number[]).includes(o[k] as number) ? (o[k] as number) : NORMAL_RULES[k]);
  return { firstTo: pick('firstTo') as DuelRules['firstTo'], damage: pick('damage'), knockback: pick('knockback'), gravity: pick('gravity'), speed: pick('speed') };
}
/** The fight itself is changed (not just the number of rounds). */
export function changedFight(r: DuelRules): boolean {
  return r.damage !== 1 || r.knockback !== 1 || r.gravity !== 1 || r.speed !== 1;
}
/** Only a normal match, to as many rounds as its mode has or more, counts for records, unlocks and later ratings. */
export function countsFor(r: DuelRules, mode: ModeId = 'duel'): boolean {
  return r.firstTo >= MODES[mode].firstTo && !changedFight(r);
}

/** How a custom duel gets its map: both vote, a random one that was not just played, or this one. */
export type MapPick = 'vote' | 'random' | string;
/** `mode`: which way to play (a duel when it is left out: saved setups from before stage 6). `shape`: teams and players in
 *  each, and `pickups`: things lie on the arena, both for the modes with a goal (stage 7). */
export interface DuelSetup { kit: KitId; map: MapPick; rules: DuelRules; mode?: ModeId; shape?: Shape; pickups?: boolean }
export function cleanSetup(v: unknown): DuelSetup {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  const mode = isMode(o['mode']) ? o['mode'] : 'duel', kit = kitsFor(mode).includes(o['kit'] as KitId) ? (o['kit'] as KitId) : 'sword';
  const map = o['map'] === 'vote' || o['map'] === 'random' || mapsFor(mode, kit).includes(o['map'] as string) ? (o['map'] as string) : 'random';
  const given = (o['rules'] as { firstTo?: unknown } | undefined)?.firstTo;
  return { kit, map, rules: cleanRules({ ...((o['rules'] as object | undefined) ?? {}), firstTo: MODES[mode].goal === 'bed' ? 1 : given ?? MODES[mode].firstTo }), ...(mode === 'duel' ? {} : { mode }),
    ...(MODES[mode].goal ? { shape: cleanShape(mode, o['shape']) } : {}), ...(MODES[mode].goal === 'flag' && o['pickups'] === true ? { pickups: true } : {}) };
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
export interface LiveMatch { id: string; kit: string; map: string; mode?: ModeId; sides?: number[]; players: (Person & { bot?: boolean })[]; score: number[]; since: number; watchers: number; custom: boolean; /** The stricter of the two players' choices. */ watch: Who }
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
