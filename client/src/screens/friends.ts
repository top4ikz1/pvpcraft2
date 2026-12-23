/**
 * Friends (spec sections 19, 28 to 30): the friends list with what everybody is doing, requests and open invites,
 * private messages, my party, and who I blocked or muted. On the left: my friend code, adding someone by name or code,
 * and this week's table. (The clan joins these tabs in stage 9.)
 */
import { h, btn, clear, copyText, icon, item, runBusy, spinner } from '../core/dom.ts';
import { addSearch, confirmBox, errorBox, nav, popup, register, tabBadge, toast, type Ctx } from '../core/ui.ts';
import { account } from '../core/account.ts';
import { settings } from '../core/settings.ts';
import { sound } from '../core/sound.ts';
import { lobby } from '../net/lobby.ts';
import { social } from '../net/social.ts';
import { showMenuWorld } from '../game/menu-scene.ts';
import { KIT_ART } from '../game/kit-art.ts';
import { KITS, isKit } from '../../../shared/src/config/game.ts';
import { SOCIAL, type Friend, type Invite, type Person } from '../../../shared/src/social/social.ts';
import { chatView, talkHead, talkRows, type ChatView } from './chat.ts';
import { setupLine } from './duel-setup.ts';
import { actButtons, challenge, doing, headOf, nameEl, openPerson, portrait, type Doing } from './people.ts';

type Tab = 'friends' | 'requests' | 'messages' | 'party' | 'blocked';
const TABS: { id: Tab; label: string; icon: string; hc: string }[] = [
  { id: 'friends', label: 'Friends', icon: 'people', hc: 'green' }, { id: 'requests', label: 'Requests', icon: 'addfriend', hc: 'gold' },
  { id: 'messages', label: 'Messages', icon: 'chat', hc: 'blue' }, { id: 'party', label: 'Party', icon: 'flag', hc: 'purple' },
  { id: 'blocked', label: 'Blocked', icon: 'block', hc: 'red' },
];
let last: Tab = 'friends';

/** The order in the list: people you can do something with first. */
const RANK: Record<Doing['cls'], number> = { wait: 0, on: 1, game: 2, off: 3 };
const ROW_COLOR: Record<Doing['cls'], string> = { wait: 'var(--gold)', on: 'var(--c-green)', game: 'var(--qd)', off: '#59617f' };

/** One player as a row: who, what they do, and the buttons that fit. */
export function personRow(p: Person, o: { side?: Node | null; more?: Node | null; text?: string; acts?: boolean } = {}): HTMLElement {
  const d = doing(p.username);
  const name = h('button', { class: 'who', type: 'button', title: `Open ${p.nick}'s card` }, nameEl(p),
    h('span', { class: 'stt' }, d.kit && !o.text ? item(KIT_ART[d.kit], 'px ico s') : null, o.text ?? d.text));
  const r = h('li', { class: `frow ${d.cls}`, style: `--k:${ROW_COLOR[d.cls]}`, 'data-user': p.username }, headOf(p, 40, d), name, o.side ?? null, o.more ?? null, o.acts === false ? null : actButtons(p));
  name.addEventListener('click', () => { sound.ui('click'); openPerson(p); });
  r.querySelector('.hd')?.addEventListener('click', () => openPerson(p));
  return r;
}

/** Your duels against a friend, small: "3 - 1" and the streak. */
function rivalry(f: Friend): HTMLElement | null {
  if (!f.won && !f.lost) return null;
  const s = Math.abs(f.streak), kit = isKit(f.kit) ? KITS[f.kit].name : '';
  return h('span', { class: `vsrec ${f.won > f.lost ? 'up' : f.won < f.lost ? 'down' : ''}`, title: `You won ${f.won}, ${f.nick} won ${f.lost}${kit ? `, mostly ${kit}` : ''}${s > 1 ? `. ${f.streak > 0 ? 'You' : f.nick} won the last ${s}` : ''}` },
    h('b', { class: 'num' }, `${f.won}-${f.lost}`), s > 1 ? h('span', null, icon('fire', 's'), String(s)) : null);
}

/** What an invite says, for the list here and the corner cards. */
export function inviteWords(i: Invite): { title: string; text: string; icon: string; hc: string; yes: string } {
  if (i.kind === 'challenge') return { title: `${i.from.nick} challenges you`, text: i.setup ? setupLine(i.setup) : 'A duel', icon: 'swords', hc: 'red', yes: 'Accept' };
  if (i.kind === 'party') return { title: `${i.from.nick} invites you`, text: 'Join their party', icon: 'people', hc: 'purple', yes: 'Join' };
  return { title: `${i.from.nick} invites you`, text: i.setup ? `Custom lobby: ${setupLine(i.setup)}` : 'Join their custom lobby', icon: 'door', hc: 'orange', yes: 'Join' };
}

/** Send a friend request to a name or a friend code. */
async function addFriend(text: string): Promise<boolean> {
  const t = text.trim();
  // A friend code: 8 letters and numbers. Without the dash it may also be a name, so the server tries both.
  const code = t.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (/^[A-Za-z0-9]{4}[-\s][A-Za-z0-9]{4}$/.test(t)) return social.act('request', { code });
  return social.act('request', /^[A-Za-z0-9]{8}$/.test(t) ? { code, username: t } : { username: t.replace(/^@/, '') });
}

function render(ctx: Ctx): void {
  void showMenuWorld();
  lobby.connect();
  const want = ctx.params['tab'] as Tab | undefined;
  let tab: Tab = want && TABS.some((t) => t.id === want) ? want : last;
  let withWho = String(ctx.params['with'] ?? '');
  let view: ChatView | null = null, filter = '';
  if (!social.list || !lobby.connected) void social.load();

  const tabs = h('div', { class: 'tabs ftabs', role: 'tablist' });
  const main = h('section', { class: 'card fmain' });

  // ---------------------------------------------------------------- left: my code, add a friend, this week
  const code = h('div', { class: 'fcode', 'aria-label': 'Your friend code' });
  const codeCard = h('div', { class: 'card hc-blue' }, h('div', { class: 'ph' }, h('span', { class: 'itile' }, icon('key')), h('h3', null, 'Your friend code')), code,
    h('div', { class: 'row', style: 'gap:8px;margin-top:10px' },
      btn('Copy', { cls: 'sm', icon: 'copy', onClick: async () => { if (social.list) toast(await copyText(pretty(social.list.code)) ? 'Friend code copied.' : 'Could not copy. Select it and copy it yourself.', 'good'); } }),
      btn('New code', { cls: 'sm ghost', icon: 'redo', title: 'The old code stops working', onClick: async () => {
        if (!(await confirmBox('Make a new friend code?', 'The old one stops working. Your friends stay your friends.', 'New code'))) return;
        await social.newCode().then(() => toast('This is your new friend code.', 'good'), (e: Error) => toast(e.message, 'bad'));
      } })));
  const nameIn = h('input', { class: 'field', type: 'text', maxlength: '24', placeholder: 'Name or code', 'aria-label': 'Username or friend code', autocomplete: 'off', spellcheck: 'false' });
  const addBtn = h('button', { class: 'btn primary', type: 'submit' }, icon('addfriend', 's'), h('span', null, 'Add'));
  const addForm = h('form', { class: 'row', style: 'gap:8px' }, nameIn, addBtn);
  addForm.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!nameIn.value.trim()) return nameIn.focus();
    void runBusy(addBtn, async () => {
      if (await addFriend(nameIn.value)) nameIn.value = '';
    });
  });
  const addCard = h('div', { class: 'card hc-green' }, h('div', { class: 'ph' }, h('span', { class: 'itile' }, icon('addfriend')), h('h3', null, 'Add a friend')), addForm);
  const week = h('ol', { class: 'fweek' });
  const weekCard = h('div', { class: 'card hc-gold' }, h('div', { class: 'ph' }, h('span', { class: 'itile' }, icon('trophy')), h('h3', null, 'This week'), h('span', { class: 'meta' }, 'Duels won')), week);

  const drawLeft = () => {
    clear(code);
    const c = plain(social.list?.code ?? '');
    for (let i = 0; i < 8; i++) {
      if (i === 4) code.append(h('i', null, '-'));
      code.append(h('span', { class: 'num' }, c[i] ?? ''));
    }
    clear(week);
    const rows = social.week.filter((r) => r.played > 0 || r.me).slice(0, 6);
    if (!social.list) {
      week.append(h('li', { class: 'muted small' }, social.problem ? 'Not loaded.' : 'Loading'));
      return;
    }
    rows.forEach((r, i) => {
      const li = h('li', { class: `m${i + 1}${r.me ? ' me' : ''}` }, h('b', { class: 'pl num' }, String(i + 1)), headOf(r, 26, null), h('span', { class: 'who' }, nameEl(r)), h('b', { class: 'num' }, String(r.won)), h('span', { class: 'tiny dim' }, `of ${r.played}`));
      if (!r.me) { li.classList.add('can'); li.addEventListener('click', () => openPerson(r)); }
      week.append(li);
    });
    if (rows.length < 2) week.append(h('li', { class: 'muted small fweekno' }, social.list.friends.length ? 'Your friends have not dueled this week.' : 'Friends show here with the duels they won.'));
  };

  // ---------------------------------------------------------------- tabs
  const count = (t: Tab): number => t === 'requests' ? social.waiting : t === 'messages' ? social.unread : t === 'party' ? social.fresh['party'] ?? 0 : 0;
  const drawTabs = () => {
    clear(tabs);
    for (const t of TABS) {
      const n = count(t.id), size = t.id === 'friends' ? social.list?.friends.length : t.id === 'party' ? social.party?.members.length : 0;
      const b = h('button', { class: `tab ctab hc-${t.hc}${tab === t.id ? ' on' : ''}`, type: 'button', role: 'tab', 'aria-selected': String(tab === t.id), 'data-tab': t.id }, icon(t.icon), h('span', null, t.label), size ? h('span', { class: 'tn num' }, String(size)) : null, n ? h('i', { class: 'count' }, String(n)) : null);
      b.addEventListener('click', () => {
        if (tab === t.id) return;
        sound.ui('toggle');
        tab = last = t.id;
        withWho = '';
        drawMain();
      });
      tabs.append(b);
    }
  };

  const head = (t: Tab, title: string, meta: (Node | string | null)[] = []) => {
    const d = TABS.find((x) => x.id === t)!;
    main.className = `card fmain f-${t} hc-${d.hc}`;
    return h('div', { class: 'ph' }, h('span', { class: 'itile' }, icon(d.icon)), h('h2', null, title), h('span', { class: 'meta' }, ...meta));
  };
  const nothing = (ico: string, title: string, text: string, ...more: Node[]) => h('div', { class: 'fempty' }, h('span', { class: 'itile' }, icon(ico)), h('b', null, title), h('p', { class: 'muted' }, text), ...more);
  const kh = (t: string, n: number, hc = '') => h('h3', { class: `kh ${hc}` }, t, h('span', { class: 'khm num' }, String(n)));

  // ---------------------------------------------------------------- the friends list and who else is online
  const find = h('input', { class: 'field sm', type: 'search', placeholder: 'Find a friend', 'aria-label': 'Find a friend', autocomplete: 'off' });
  find.addEventListener('input', () => { filter = find.value.trim().toLowerCase(); drawBody(); });
  const body = h('div', { class: 'fbody' });

  const drawFriends = () => {
    const list = social.list!, f = list.friends.filter((x) => !filter || x.nick.toLowerCase().includes(filter) || x.username.toLowerCase().includes(filter));
    const on = f.filter((x) => doing(x.username).on).sort((a, b) => RANK[doing(a.username).cls] - RANK[doing(b.username).cls] || a.nick.localeCompare(b.nick));
    const off = f.filter((x) => !doing(x.username).on).sort((a, b) => a.nick.localeCompare(b.nick));
    const cols = h('div', { class: 'fcols' }), left = h('div', null), right = h('div', null);
    if (!list.friends.length) {
      left.append(nothing('people', 'No friends yet', 'Give your friend code to someone you play with, or add a player who is online right now.'));
    } else {
      if (on.length) left.append(kh('Online', on.length, 'hc-green'), h('ul', { class: 'flist' }, ...on.map((x) => personRow(x, { side: rivalry(x) }))));
      if (off.length) left.append(kh('Offline', off.length, 'hc-slate'), h('ul', { class: 'flist' }, ...off.map((x) => personRow(x, { side: rivalry(x) }))));
      if (!on.length && !off.length) left.append(h('p', { class: 'muted' }, 'Nobody with that name.'));
      if (!on.length && off.length && !filter) left.prepend(h('div', { class: 'fnote' }, icon('moon', 's'), 'No friends online right now.'));
    }
    const me = account.user!.username;
    const others = lobby.online.filter((o) => o.username !== me && !social.friend(o.username) && !social.blocked(o.username));
    right.append(kh('Also online', others.length, 'hc-blue'));
    if (!lobby.connected) right.append(h('p', { class: 'muted small' }, lobby.connecting ? 'Connecting' : 'Not connected to the game server.'));
    else if (!others.length) right.append(h('p', { class: 'muted small' }, 'Nobody else right now.'));
    else {
      right.append(h('ul', { class: 'flist' }, ...others.slice(0, 40).map((o) => {
        const asked = list.outgoing.some((x) => x.username === o.username), asks = list.incoming.some((x) => x.username === o.username);
        const label = asked ? 'Friend request sent' : asks ? `Accept ${o.nick}'s friend request` : `Add ${o.nick} as a friend`;
        const add = h('button', { class: `icobtn${asked ? ' done' : asks ? ' good' : ''}`, type: 'button', title: label, 'aria-label': label }, icon(asked ? 'clock' : asks ? 'check' : 'addfriend'));
        add.disabled = asked;
        add.addEventListener('click', () => { sound.ui('click'); void social.act(asks ? 'accept' : 'request', { username: o.username }); });
        return personRow(o, { more: add });
      })));
    }
    cols.append(left, right);
    return cols;
  };

  // ---------------------------------------------------------------- requests and open invites
  const drawRequests = () => {
    const l = social.list!, box = h('div', { class: 'col', style: 'gap:14px' }), inv = social.openInvites();
    const act = (label: string, cls: string, ico: string, run: () => unknown) => btn(label, { cls: `sm ${cls}`, icon: ico, onClick: async () => { await run(); } });
    if (inv.length) box.append(h('div', null, kh('Invites', inv.length, 'hc-red'), h('ul', { class: 'flist' }, ...inv.map((i) => {
      const w = inviteWords(i), left = h('span', { class: 'num muted small', 'data-until': i.until }, `${Math.max(0, Math.ceil((i.until - Date.now()) / 1000))} s`);
      return personRow(i.from, { text: `${w.title.replace(`${i.from.nick} `, '')}: ${w.text}`, acts: false, side: left, more: h('div', { class: 'pbtns' }, act(w.yes, 'primary', 'check', () => social.answer(i.id, true)), act('Decline', 'ghost', 'block', () => social.answer(i.id, false))) });
    }))));
    if (l.incoming.length) box.append(h('div', null, kh('They want to be your friend', l.incoming.length, 'hc-gold'), h('ul', { class: 'flist' }, ...l.incoming.map((p) => personRow(p, {
      text: `@${p.username}, asked ${when(p.at)}`, acts: false,
      more: h('div', { class: 'pbtns' }, act('Accept', 'primary', 'check', () => social.act('accept', { username: p.username })), act('Decline', 'ghost', 'block', () => social.act('decline', { username: p.username }))),
    })))));
    if (l.outgoing.length) box.append(h('div', null, kh('You asked', l.outgoing.length, 'hc-slate'), h('ul', { class: 'flist' }, ...l.outgoing.map((p) => personRow(p, {
      text: `Asked ${when(p.at)}, no answer yet`, acts: false, more: h('div', { class: 'pbtns' }, act('Take back', 'ghost', 'undo', () => social.act('cancel', { username: p.username }, 'Request taken back.'))),
    })))));
    if (!box.children.length) return nothing('addfriend', 'Nothing waiting', 'Friend requests, challenges and invites show here until you answer them.');
    return box;
  };

  // ---------------------------------------------------------------- blocked and muted
  const drawBlocked = () => {
    const l = social.list!;
    if (!l.blocked.length && !l.muted.length) return nothing('block', 'Nobody blocked', 'Block someone from their card or from a message: you can not message, invite, challenge or meet each other any more. Mute only hides what they write.');
    const part = (title: string, about: string, rows: Person[], undo: string, action: string) => rows.length ? h('div', null, kh(title, rows.length, 'hc-red'), h('p', { class: 'muted small', style: 'margin:0 0 8px' }, about),
      h('ul', { class: 'flist' }, ...rows.map((p) => personRow(p, { text: `@${p.username}`, acts: false, more: btn(undo, { cls: 'sm', icon: 'undo', onClick: async () => { await social.act(action, { username: p.username }, `${undo}d {nick}.`); } }) })))) : null;
    return h('div', { class: 'col', style: 'gap:16px' }, ...[
      part('Blocked', 'No messages, invites, challenges or duels between you, in either direction.', l.blocked, 'Unblock', 'unblock'),
      part('Muted', 'You do not see what they write. They are not told.', l.muted, 'Unmute', 'unmute')].filter((x) => !!x));
  };

  // ---------------------------------------------------------------- the party: six places (section 19)
  const drawParty = () => {
    const p = social.party, me = account.user!.username, lead = p?.leader === me, seats = h('div', { class: 'pseats' });
    const mine: Person & { online: boolean } = { username: me, nick: account.user!.nick, skin: account.skin, gear: settings.s.gear, online: true };
    const members = p?.members ?? [mine];
    for (let i = 0; i < SOCIAL.partySize; i++) {
      const m = members[i];
      if (!m) {
        const b = h('button', { class: 'pseat free', type: 'button' }, h('span', { class: 'itile' }, icon('plus')), h('b', null, 'Invite'), h('span', { class: 'tiny' }, 'Free place'));
        b.addEventListener('click', () => { sound.ui('click'); pickPerson('Invite to your party', (x) => void social.invite('party', x.username), (x) => !members.some((y) => y.username === x.username)); });
        seats.append(b);
        continue;
      }
      const isLead = p ? p.leader === m.username : true, d = doing(m.username);
      const el = h('div', { class: `pseat${m.online ? '' : ' away'}${m.username === me ? ' me' : ''}` }, h('div', { class: 'ppic' }), isLead ? h('span', { class: 'lead', title: 'Party leader' }, icon('crown')) : null,
        nameEl(m), h('span', { class: 'tiny' }, !m.online ? 'Away' : m.username === me ? 'You' : d.text));
      void portrait(m).then((u) => u && el.querySelector('.ppic')?.append(h('img', { src: u, alt: '', class: 'px' })));
      if (m.username !== me) {
        el.classList.add('can');
        el.addEventListener('click', () => openPerson(m));
        if (lead) {
          const b1 = h('button', { class: 'icobtn', type: 'button', title: `Make ${m.nick} the leader`, 'aria-label': `Make ${m.nick} the leader` }, icon('crown'));
          const b2 = h('button', { class: 'icobtn', type: 'button', title: `Take ${m.nick} out`, 'aria-label': `Take ${m.nick} out` }, icon('door'));
          b1.addEventListener('click', (e) => { e.stopPropagation(); social.partyDo('lead', m.username); });
          b2.addEventListener('click', (e) => { e.stopPropagation(); social.partyDo('kick', m.username); });
          el.append(h('div', { class: 'ptools' }, b1, b2));
        }
      }
      seats.append(el);
    }
    const acts = h('div', { class: 'row wrap', style: 'gap:8px' });
    if (p) {
      // The whole party comes along and stays on one side (section 19).
      if (lead) acts.append(btn('Play a team match', { cls: 'primary', icon: 'people', onClick: () => nav.reset('home', { mode: 'team' }) }));
      if (lead) acts.append(btn(social.room ? 'Bring everyone to your lobby' : 'Open a custom lobby together', { icon: 'door', onClick: () => social.partyDo('lobby') }));
      if (!lead && social.room) acts.append(btn('Back to the custom lobby', { cls: 'primary', icon: 'door', onClick: () => nav.go('room') }));
      acts.append(btn('Leave the party', { icon: 'door', cls: 'ghost', onClick: () => social.partyDo('leave') }));
    }
    const side = h('div', { class: 'pchat' });
    if (p) {
      view = chatView('party');
      side.append(view.el);
    } else side.append(nothing('people', 'Play together', `Invite up to ${SOCIAL.partySize - 1} people. A party has its own chat, and its leader can bring everyone into a custom lobby at once.`));
    return h('div', { class: 'pwrap' }, h('div', { class: 'col', style: 'gap:12px' }, seats, acts, p && !lead ? h('p', { class: 'muted small' }, `${social.known(p.leader).nick} leads this party.`) : null), side);
  };

  // ---------------------------------------------------------------- messages: everyone on the left, one chat on the right
  const talkBox = h('div', { class: 'mtalks' });
  const drawTalks = () => {
    clear(talkBox);
    talkBox.append(talkRows((p) => { withWho = p.username; drawMain(); }, withWho));
  };
  const drawMessages = () => {
    drawTalks();
    const side = h('div', { class: 'mchat' });
    if (withWho) {
      side.append(talkHead(social.known(withWho)));
      view = chatView('dm', withWho);
      side.append(view.el);
      setTimeout(() => view?.focus(), 0);
    } else side.append(nothing('chat', 'Pick a conversation', 'Or open a player\'s card and press Message.'));
    return h('div', { class: 'mwrap' }, talkBox, side);
  };

  // ---------------------------------------------------------------- putting it together
  let key = '';
  const bodyKey = () => JSON.stringify([tab, filter, lobby.connected, lobby.connecting, !!social.list, social.problem,
    tab === 'friends' ? [lobby.online, lobby.live.map((l) => [l.id, l.score, l.watch]), social.list?.friends, social.list?.outgoing, social.list?.incoming, social.list?.blocked.length, !!social.room, social.party?.members.length]
      : tab === 'requests' ? [social.list?.incoming, social.list?.outgoing, social.openInvites().map((i) => i.id)]
        : tab === 'blocked' ? [social.list?.blocked, social.list?.muted]
          : tab === 'party' ? [social.party, !!social.room, social.party?.members.map((m) => doing(m.username).text)] : withWho]);
  const drawBody = () => {
    if (tab === 'messages') drawTalks();
    const k = bodyKey();
    if (k === key) return;
    key = k;
    const top = main.scrollTop;
    view?.stop();
    view = null;
    clear(body);
    if (!social.list && tab !== 'party') {
      if (social.problem) body.append(errorBox(social.problem, () => void social.load()));
      else body.append(h('div', { class: 'fempty' }, spinner(), h('span', { class: 'muted' }, 'Loading your friends')));
      return;
    }
    body.append(tab === 'friends' ? drawFriends() : tab === 'requests' ? drawRequests() : tab === 'messages' ? drawMessages() : tab === 'party' ? drawParty() : drawBlocked());
    main.scrollTop = top;
  };
  const drawMain = () => {
    key = '';
    clear(main);
    main.append(tab === 'friends' ? head('friends', 'Friends', [find])
      : tab === 'requests' ? head('requests', 'Requests and invites')
        : tab === 'messages' ? head('messages', 'Messages', ['Kept for 30 days'])
          : tab === 'party' ? head('party', 'Party', [`${social.party?.members.length ?? 1} of ${SOCIAL.partySize}`])
            : head('blocked', 'Blocked and muted'), body);

    drawBody();
    drawTabs();
  };
  let partySize = social.party?.members.length;
  const live = () => {
    drawTabs();
    drawLeft();
    if (tab === 'party' && partySize !== social.party?.members.length) {
      partySize = social.party?.members.length;
      const m = main.querySelector('.ph .meta');
      if (m) m.textContent = `${partySize ?? 1} of ${SOCIAL.partySize}`;
    }
    drawBody();
  };
  ctx.cleanup(social.on(live));
  ctx.cleanup(lobby.on(live));
  const clockTimer = setInterval(() => {
    for (const el of body.querySelectorAll<HTMLElement>('[data-until]')) el.textContent = `${Math.max(0, Math.ceil((Number(el.dataset['until']) - Date.now()) / 1000))} s`;
  }, 500);
  ctx.cleanup(() => clearInterval(clockTimer));
  ctx.cleanup(() => { view?.stop(); view = null; });
  ctx.root.append(h('div', { class: 'friends' }, h('div', { class: 'fleft' }, codeCard, addCard, weekCard), h('div', { class: 'fright' }, tabs, main)));
  drawLeft();
  drawMain();
}

const plain = (code: string) => code.replace(/[^A-Z0-9]/g, '');
const pretty = (code: string) => `${plain(code).slice(0, 4)}-${plain(code).slice(4)}`;
function when(at: number): string {
  const d = Math.floor((Date.now() - at) / 86_400_000);
  return d < 1 ? 'today' : d === 1 ? 'yesterday' : `${d} days ago`;
}

// ------------------------------------------------------------------ pick a player (an invite)

/** Pick someone online: friends first. */
export function pickPerson(title: string, pick: (p: Person) => void, may: (p: Person) => boolean = () => true): void {
  const me = account.user?.username, box = h('ul', { class: 'flist' });
  const online = lobby.online.filter((o) => o.username !== me && !social.blocked(o.username) && may(o));
  online.sort((a, b) => Number(!!social.friend(b.username)) - Number(!!social.friend(a.username)) || a.nick.localeCompare(b.nick));
  for (const p of online) {
    const b = btn('Invite', { cls: 'sm primary', icon: 'send', onClick: () => { b.disabled = true; pick(p); } });
    box.append(personRow(p, { acts: false, side: social.friend(p.username) ? h('span', { class: 'pill green' }, 'Friend') : null, more: b }));
  }
  if (!online.length) box.append(h('li', { class: 'fempty' }, h('span', { class: 'itile' }, icon('moon')), h('b', null, 'Nobody to invite right now'), h('p', { class: 'muted' }, 'Players show here while they are online.')));
  popup.show({ title, icon: 'addfriend', wide: true, body: h('div', { class: 'pickbox' }, box), actions: [{ label: 'Done', cls: 'primary' }] });
}

register({ id: 'friends', title: 'Friends', layout: 'menu', nav: 'friends', root: true, auth: true, icon: 'people', render });

// The number on the tab: requests and invites waiting for an answer.
social.on(() => tabBadge('friends', social.waiting));

const open = (tab: Tab) => () => (nav.id === 'friends' ? nav.replace('friends', { tab }) : nav.go('friends', { tab }));
addSearch(() => account.user ? [
  { label: 'Friends', hint: 'Who is online, and what they are doing', icon: 'people', keywords: 'friend add code list online challenge', run: open('friends') },
  { label: 'Friend requests', hint: 'Requests and invites waiting for you', icon: 'addfriend', keywords: 'accept invite', run: open('requests') },
  { label: 'Messages', hint: 'Your private conversations', icon: 'chat', keywords: 'dm private chat talk', run: open('messages') },
  { label: 'Party', hint: `Up to ${SOCIAL.partySize} players together`, icon: 'flag', keywords: 'group team invite', run: open('party') },
  { label: 'Blocked players', hint: 'Unblock or unmute someone', icon: 'block', keywords: 'mute ignore', run: open('blocked') },
  ...(social.list?.friends ?? []).filter((f) => doing(f.username).on && !doing(f.username).busy).slice(0, 5).map((f) => ({ label: `Challenge ${f.nick}`, hint: 'With the rules of your last challenge', icon: 'swords', keywords: 'duel friend', run: () => challenge(f) })),
] : []);
