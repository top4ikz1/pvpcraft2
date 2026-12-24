/**
 * Other players, wherever they show (spec sections 19, 28 to 30, 34, 41): what they are doing right now, the buttons
 * that fit (Challenge, Watch, Join, Message, Invite), their card with your head-to-head record, and mute, block and
 * report. Home, Friends, the chat and custom lobbies all use these, so a player looks and works the same everywhere.
 */
import { h, append, btn, clear, head, icon, item, spinner, nameStyle } from '../core/dom.ts';
import { confirmBox, errorBox, nav, popup, toast } from '../core/ui.ts';
import { account } from '../core/account.ts';
import { settings } from '../core/settings.ts';
import { sound } from '../core/sound.ts';
import { lobby } from '../net/lobby.ts';
import { queue } from '../net/queue.ts';
import { social } from '../net/social.ts';
import { KIT_ART } from '../game/kit-art.ts';
import { poseShot } from '../game/cos-art.ts';
import { KITS, isKit, type ItemId, type KitId } from '../../../shared/src/config/game.ts';
import { cosItem } from '../../../shared/src/cosmetics/catalog.ts';
import { gearOf } from '../../../shared/src/cosmetics/gear.ts';
import { REASON_NAMES, REPORT_REASONS, cleanSetup, type ChatMsg, type LiveMatch, type Person, type PlayerCard, type ReportReason } from '../../../shared/src/social/social.ts';
import { customBox } from './custom-box.ts';
import { MODES, type ModeId } from '../../../shared/src/config/modes.ts';
import { openChat } from './chat.ts';
import { regionTag, titleLine } from './ranks.ts';
import { levelEl } from './purse.ts';
import { ladderIcon, ladderName, tierName, tierTag } from '../game/tier-art.ts';
import { LADDERS, bestTier, tierIn } from '../../../shared/src/progress/ranks.ts';

/** What someone does right now, as every list says it. */
export interface Doing { on: boolean; busy: boolean; cls: 'on' | 'game' | 'wait' | 'off'; text: string; kit: KitId | null; live?: LiveMatch }

export function doing(username: string): Doing {
  const e = social.entry(username);
  if (!e) return { on: false, busy: false, cls: 'off', text: 'Offline', kit: null };
  const kit = isKit(e.kit) ? e.kit : null, name = kit ? KITS[kit].name : '';
  const live = lobby.duelOf(username);
  switch (e.state) {
    case 'match': {
      if (live?.mode && live.sides) {
        const s = live.sides[live.players.findIndex((p) => p.username === username)] ?? 0, m = MODES[live.mode];
        return { on: true, busy: true, cls: 'game', kit, live, text: live.mode === 'last' || m.goal === 'bed' ? `In ${m.name}, ${live.players.length} players` : `${live.score[s]}-${live.score[1 - s]} in ${m.name}` };
      }
      if (e.mode && e.mode !== 'duel') return { on: true, busy: true, cls: 'game', kit, text: `In ${MODES[e.mode].name}` };
      const i = live ? live.players.findIndex((p) => p.username === username) : -1;
      const vs = live && i >= 0 ? live.players[1 - i] : undefined;
      return { on: true, busy: true, cls: 'game', kit, live, text: vs && live ? `${live.score[i]}-${live.score[1 - i]} against ${vs.nick}` : `In a ${name} duel` };
    }
    case 'vote': return { on: true, busy: true, cls: 'game', text: e.mode ? `Starting ${MODES[e.mode].name}` : 'Starting a duel', kit };
    case 'queue': {
      const big = (e.modes ?? []).filter((m) => m !== 'duel');
      return { on: true, busy: false, cls: 'wait', text: big.length ? `Looking for ${big.map((m) => MODES[m].name).join(' or ')}` : `Looking for a ${name} duel`, kit };
    }
    case 'bot': return { on: true, busy: false, cls: 'game', text: e.mode ? `${MODES[e.mode].name} with bots` : 'Fighting a bot', kit: null };
    case 'warmup': return { on: true, busy: false, cls: 'wait', text: 'Warming up', kit: null };
    case 'training': return { on: true, busy: false, cls: 'game', text: 'Training', kit: null };
    case 'watch': return { on: true, busy: false, cls: 'game', text: 'Watching a duel', kit: null };
    default: return { on: true, busy: false, cls: 'on', text: 'In the menus', kit: null };
  }
}

/** A name in the color its player picked. */
export function nameEl(p: Person, cls = 'nm'): HTMLElement {
  return h('b', { class: p.nc ? `${cls} nmrun` : cls, style: p.nc ? nameStyle(p.nc) : null }, p.nick);
}
/** A name with the player's best tier beside it, for lists. */
export function nameLine(p: Person): HTMLElement {
  const t = settings.s.showTiers ? bestTier(p.t) : -1;
  return t < 0 ? nameEl(p) : h('span', { class: 'nmt' }, nameEl(p), tierTag(t, `Best tier: ${tierName(t)}`));
}
/** Every kit's tier in a row of small tiles, Team Fight last. `best`: the tiers at their best. */
export const tierTiles = (now: string | undefined, best = ''): HTMLElement => h('div', { class: 'kts wide' }, ...LADDERS.map((k) => {
  const t = tierIn(now, k), b = tierIn(best, k);
  return h('span', { class: `kt${t < 0 ? ' none' : ''}`, title: `${ladderName(k)}: ${t < 0 ? 'no tier yet' : tierName(t)}${b > t ? `, best ${tierName(b)}` : ''}` }, h('span', { class: 'ki' }, ladderIcon(k)), tierTag(t));
}));
/** A head with the little square that says online, busy, waiting or offline. */
export function headOf(p: Person, size: number, d: Doing | null = doing(p.username)): HTMLElement {
  const el = head(p.skin || 's1', size);
  if (d) el.append(h('span', { class: `st ${d.cls}` }));
  return el;
}

/** A player's picture for a card: standing, or in the pose they picked themselves. */
export function portrait(p: Person, size = 1, item: ItemId = 'diamond_sword'): Promise<string> {
  const g = gearOf(p.gear ?? '');
  return poseShot(p.skin || 's1', p.gear ?? '', item, g.pose === 'salute' ? 'stand' : g.pose, 'pose', size);
}

/** May I watch this duel? Only what the server also allows. */
export function mayWatch(l: LiveMatch | undefined): boolean {
  if (!l) return false;
  if (account.user?.owner || (social.room && social.room.playing === l.id)) return true;
  return l.watch === 'all' || (l.watch === 'friends' && l.players.every((p) => p.bot || !!social.friend(p.username)));
}
export function watchDuel(l: LiveMatch): void {
  if (l.players.some((p) => p.username === account.user?.username)) return;
  popup.closeAll();
  queue.cancel();
  nav.go('watch', { ...(l.sides && l.mode ? { table: { mode: l.mode, sides: l.sides } } : {}), matchId: l.id, kit: l.kit, map: l.map, players: l.players, region: lobby.region, code: social.room?.playing === l.id ? social.room.code : '' });
}

/** One click: the kit, map and rules of your last challenge (section 19). "Own rules" changes them first. */
export function challenge(p: Person): void {
  sound.ui('click');
  social.invite('challenge', p.username, settings.s.duelSetup);
}
export function challengeWith(p: Person): void {
  // A challenge is one against one, whatever the last lobby was.
  const { mode: _, shape: __, ...last } = settings.s.duelSetup;
  customBox({ title: `Challenge ${p.nick}`, yes: 'Send challenge', setup: cleanSetup(last), run: (s) => { settings.set('duelSetup', s); void social.invite('challenge', p.username, s); } });
}
/** Someone waits in the queue: wait for the same, and you meet. */
export function joinQueue(kit: KitId, modes: ModeId[] = []): void {
  const team = modes.filter((m) => m === 'team2' || m === 'team3'), beds = modes.filter((m) => m === 'bedquick' || m === 'bedfull');
  const to = team.length ? 'team' : modes.includes('last') ? 'last' : modes.includes('ctf') ? 'ctf' : beds.length ? 'bed' : 'quick';
  settings.patch({ queueKits: [kit], lastKit: kit, homeMode: to, alsoModes: [], ...(team.length ? { teamSizes: team } : {}), ...(beds.length ? { bedKinds: beds } : {}) });
  if (queue.state === 'queued') lobby.queue();
  else queue.start();
  if (nav.id !== 'home') nav.reset('home', { mode: to });
}

export interface Act { id: string; label: string; icon: string; cls?: string; run: () => void }
/** What you can do with this player at this moment, the most useful first. */
export function actsFor(p: Person): Act[] {
  if (p.username === account.user?.username) return [];
  const d = doing(p.username), out: Act[] = [];
  if (d.live && mayWatch(d.live)) out.push({ id: 'watch', label: 'Watch', icon: 'eye', cls: 'watch', run: () => watchDuel(d.live!) });
  if (d.cls === 'wait' && d.kit && social.entry(p.username)?.state === 'queue') out.push({ id: 'join', label: 'Join', icon: 'play', cls: 'primary', run: () => joinQueue(d.kit!, social.entry(p.username)?.modes) });
  if (d.on && !d.busy) out.push({ id: 'challenge', label: 'Challenge', icon: 'swords', cls: out.length ? '' : 'primary', run: () => challenge(p) });
  if (d.on && social.room && !social.room.members.some((m) => m.username === p.username)) out.push({ id: 'room', label: 'Invite to the lobby', icon: 'door', run: () => void social.invite('room', p.username) });
  else if (d.on && !social.party?.members.some((m) => m.username === p.username)) out.push({ id: 'party', label: 'Invite to a party', icon: 'people', run: () => void social.invite('party', p.username) });
  out.push({ id: 'message', label: 'Message', icon: 'chat', run: () => openChat('dm', p.username) });
  return out;
}

/** The small square buttons at the end of a row. */
export function actButtons(p: Person, max = 4): HTMLElement {
  const box = h('div', { class: 'pbtns' });
  for (const a of actsFor(p).slice(0, max)) {
    const b = h('button', { class: `icobtn ${a.cls ?? ''}`.trim(), type: 'button', title: a.label, 'aria-label': `${a.label}: ${p.nick}`, 'data-act': a.id }, icon(a.icon));
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      sound.ui('click');
      a.run();
    });
    box.append(b);
  }
  return box;
}

// ------------------------------------------------------------------ the player card

const stat = (hc: string, ico: string, v: string, k: string) => h('div', { class: `pstat hc-${hc}` }, h('span', { class: 'itile sm' }, icon(ico)), h('b', { class: 'num' }, v), h('span', null, k));

/** Your duels against each other: who leads, by how much, the streak and the kit (section 30). */
export function rivalBar(o: { won: number; lost: number; streak: number; kit: string }, nick: string): HTMLElement {
  const n = o.won + o.lost;
  if (!n) return h('div', { class: 'rival none' }, icon('swords', 's'), h('span', null, `You and ${nick} have not dueled yet.`));
  const s = Math.abs(o.streak), kit = isKit(o.kit) ? o.kit : null;
  return h('div', { class: 'rival' },
    h('div', { class: 'rvn' }, h('span', null, 'You ', h('b', { class: 'num' }, String(o.won))), h('span', null, h('b', { class: 'num' }, String(o.lost)), ` ${nick}`)),
    h('div', { class: 'rvb', role: 'img', 'aria-label': `You won ${o.won}, ${nick} won ${o.lost}` }, h('i', { style: `width:${Math.round((o.won / n) * 100)}%` })),
    h('div', { class: 'rvs' },
      s > 1 ? h('span', { class: o.streak > 0 ? 'good' : 'bad' }, icon('fire', 's'), o.streak > 0 ? `You won the last ${s}` : `${nick} won the last ${s}`) : null,
      kit ? h('span', null, item(KIT_ART[kit], 'px ico s'), `Mostly ${KITS[kit].name}`) : null));
}

/** A player's card: their character, record, your duels, and everything you can do. */
export function openPerson(p: Person): void {
  if (p.username === account.user?.username) {
    popup.closeAll();
    nav.go('profile');
    return;
  }
  const body = h('div', { class: 'pcard' }, h('div', { class: 'row muted', style: 'justify-content:center;padding:40px 0' }, spinner(), 'Loading'));
  let gone = false;
  popup.show({ title: p.nick, icon: 'head', wide: true, body, actions: [{ label: 'Close', cls: 'ghost' }], closed: () => { gone = true; off(); offL(); } });
  let card: PlayerCard | null = null;
  const draw = () => {
    if (!card || gone) return;
    const c = card, d = doing(c.username), g = gearOf(c.gear ?? ''), title = g.title ? cosItem('title', g.title)?.name : '';
    const pic = h('div', { class: 'pcpic' }, h('div', { class: 'glow' }));
    void portrait(c).then((u) => u && !gone && pic.append(h('img', { src: u, alt: '', class: 'px' })));
    const again = (action: string, done: string) => async () => {
      if (await social.act(action, { username: c.username }, done)) await load();
    };
    const main = h('div', { class: 'pcacts' });
    for (const a of actsFor(c)) main.append(btn(a.label, { cls: a.cls === 'watch' ? 'gold' : a.cls ?? '', icon: a.icon, onClick: () => { popup.close(); a.run(); } }));
    if (d.on && !d.busy) main.append(btn('Challenge with own rules', { icon: 'gear', onClick: () => challengeWith(c) }));
    const more = h('div', { class: 'pcmore' },
      c.friend ? btn('Remove friend', { cls: 'ghost sm', icon: 'trash', onClick: async () => { if (await confirmBox(`Remove ${c.nick}?`, 'You both leave each other\'s friends list. Your duels against each other stay counted.', 'Remove', true)) await social.act('remove', { username: c.username }, 'Removed {nick} from your friends.'); } })
        : c.asked ? btn('Accept request', { cls: 'primary sm', icon: 'check', onClick: again('accept', '') })
          : c.requested ? btn('Take back request', { cls: 'ghost sm', icon: 'undo', onClick: again('cancel', 'Request taken back.') })
            : c.blocked ? null : btn('Add friend', { cls: 'primary sm', icon: 'addfriend', onClick: again('request', '') }),
      btn(c.muted ? 'Unmute' : 'Mute', { cls: 'ghost sm', icon: 'mute', title: c.muted ? 'See their chat again' : 'Hide what they write. They are not told.', onClick: again(c.muted ? 'unmute' : 'mute', c.muted ? 'You see {nick}\'s messages again.' : 'You no longer see what {nick} writes.') }),
      btn(c.blocked ? 'Unblock' : 'Block', { cls: 'ghost sm', icon: 'block', onClick: c.blocked ? again('unblock', 'Unblocked {nick}.') : () => askBlock(c) }),
      btn('Report', { cls: 'ghost sm', icon: 'flag', onClick: () => reportBox(c) }));
    clear(body);
    append(body, [
      h('div', { class: 'pctop' }, pic,
        h('div', { class: 'pcinfo' },
          h('div', { class: 'row wrap', style: 'gap:8px' }, nameEl(c, 'pcname'), c.lv ? levelEl(c.lv, 'big') : null, c.owner ? h('span', { class: 'ownertag' }, icon('crown', 's'), 'OWNER') : null, c.friend ? h('span', { class: 'pill green' }, 'Friend') : null),
          title ? h('div', { class: 'ptitle' }, title) : null,
          h('div', { class: 'small muted' }, `@${c.username}, plays since ${new Date(c.created).toLocaleDateString()}`),
          h('div', { class: `pcdo ${d.cls}` }, h('span', { class: `dot ${d.cls}` }), d.kit ? item(KIT_ART[d.kit], 'px ico s') : null, d.text),
          c.points ? h('div', { class: 'pcrank' }, h('b', { class: `pcplace p${c.place ?? 0}` }, `#${c.place}`), titleLine(c.points), regionTag(c.region ?? '')) : null,
          h('div', { class: 'pstats' }, stat('gold', 'trophy', String(c.stats.wins), 'wins'), stat('blue', 'swords', String(c.stats.played), 'duels'), stat('orange', 'fire', String(c.stats.bestStreak), 'best streak'), stat('red', 'target', `${c.stats.accuracy}%`, 'accuracy')))),
      c.points || bestTier(c.p) >= 0 || tierIn(c.t, 'team') >= 0 ? tierTiles(c.t, c.p) : null, rivalBar(c, c.nick), main, more]);
  };
  const load = async () => {
    try {
      card = await social.card(p.username);
      draw();
    } catch (e) {
      if (gone) return;
      clear(body);
      body.append(errorBox((e as Error).message, () => void load()));
    }
  };
  let key = '';
  const live = () => {
    const d = doing(p.username), k = JSON.stringify([d.cls, d.text, d.live?.id, !!social.room, social.party?.members.length]);
    if (k !== key) {
      key = k;
      draw();
    }
  };
  const off = social.on(live), offL = lobby.on(live);
  void load();
}

/** Blocking says what it does first; it can be undone in Friends, Blocked. */
export async function askBlock(p: Person): Promise<void> {
  if (!(await confirmBox(`Block ${p.nick}?`, 'You can not message, invite, challenge or meet each other any more, and their chat is hidden. They are not told. You can undo this in Friends, under Blocked.', 'Block', true))) return;
  await social.act('block', { username: p.username }, 'Blocked {nick}.');
}

/** Report a player, or one message of theirs: what goes to the owner is the message as the server has it. */
export function reportBox(p: Person, m?: ChatMsg): void {
  let reason: ReportReason | null = null;
  const err = h('div', { class: 'formerr', role: 'alert' });
  const list = h('div', { class: 'reasons', role: 'radiogroup', 'aria-label': 'Reason' });
  const ICON: Record<ReportReason, string> = { harassment: 'fire', hate: 'hammer', personal: 'lock', cheating: 'bolt', name: 'tunic', other: 'flag' };
  for (const r of REPORT_REASONS) {
    const b = h('button', { class: 'choice', type: 'button', role: 'radio', 'aria-checked': 'false' }, icon(ICON[r]), h('b', null, REASON_NAMES[r]));
    b.addEventListener('click', () => {
      reason = r;
      err.textContent = '';
      sound.ui('toggle');
      for (const x of list.children) {
        x.classList.toggle('on', x === b);
        x.setAttribute('aria-checked', String(x === b));
      }
    });
    list.append(b);
  }
  const note = h('textarea', { class: 'field', rows: '2', maxlength: '200', placeholder: 'Anything the owner should know (you can leave this empty)', 'aria-label': 'Note for the owner' });
  const also = h('input', { type: 'checkbox' });
  also.checked = !social.blocked(p.username);
  popup.show({
    title: m ? 'Report this message' : `Report ${p.nick}`, icon: 'flag', wide: true,
    body: h('div', { class: 'col', style: 'gap:12px' },
      m ? h('div', { class: 'quoted' }, head(p.skin, 28), h('div', null, nameEl(p), h('p', null, m.text))) : h('p', { class: 'muted small' }, `@${p.username}. The owner reads every report and decides what happens.`),
      list, note, h('label', { class: 'check' }, also, h('span', null, `Block ${p.nick} too, so you do not meet again`)), err),
    actions: [{ label: 'Cancel', cls: 'ghost' }, {
      label: 'Send report', cls: 'primary', run: async () => {
        if (!reason) {
          err.textContent = 'Pick a reason first.';
          return false;
        }
        try {
          await social.report(p.username, reason, note.value, m?.id);
        } catch (e) {
          err.textContent = (e as Error).message;
          return false;
        }
        toast('Reported. Thank you: the owner will look at it.', 'good');
        if (also.checked && !social.blocked(p.username)) void social.act('block', { username: p.username }, 'Blocked {nick}.');
        return;
      },
    }],
  });
}
