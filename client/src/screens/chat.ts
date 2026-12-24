/**
 * Chat (spec sections 28, 29, 41): one chat view used everywhere (the drawer at the right of every menu, Messages in
 * the Friends tab, a party, a custom lobby), with history, replies, emoji, and mute, block and report on each message.
 * Everything is put on the page as text, so nothing a player writes can run. There is no word filter: players mute,
 * block or report, and the owner can take a message down.
 */
import { h, btn, clear, head, icon, spinner } from '../core/dom.ts';
import { addHint, addSearch, addTopButton, confirmBox, errorBox, nav, toast } from '../core/ui.ts';
import { api } from '../core/api.ts';
import { account } from '../core/account.ts';
import { settings } from '../core/settings.ts';
import { sound } from '../core/sound.ts';
import { lobby } from '../net/lobby.ts';
import { chatKey, social } from '../net/social.ts';
import { CHAT, EMOJI, type Channel, type ChatMsg, type Person } from '../../../shared/src/social/social.ts';
import { actButtons, askBlock, doing, headOf, nameEl, nameLine, openPerson, reportBox } from './people.ts';

const clock = (at: number) => new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
function dayName(at: number): string {
  const d = new Date(at), now = new Date(), days = Math.round((new Date(now.toDateString()).getTime() - new Date(d.toDateString()).getTime()) / 86_400_000);
  return days <= 0 ? 'Today' : days === 1 ? 'Yesterday' : d.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' });
}
/** Messages by the same player within five minutes stand together under one name. */
const together = (a: ChatMsg | undefined, b: ChatMsg) => !!a && a.from.username === b.from.username && b.at - a.at < 300_000 && dayName(a.at) === dayName(b.at) && !b.re;

const EMPTY: Record<Channel, [string, string]> = {
  lobby: ['Nobody has written yet', 'Say hello, or ask who wants to duel.'],
  party: ['Your party chat', 'Only the people in your party can read this.'],
  room: ['The lobby chat', 'Only the people in this custom lobby can read this.'],
  match: ['The duel chat', 'Your opponent can read this.'],
  dm: ['No messages yet', 'Write the first one.'],
};

export interface ChatView { el: HTMLElement; focus(): void; stop(): void }

/** One chat: its messages and the line to write in. Call stop() when it leaves the page. */
export function chatView(ch: Channel, with_ = ''): ChatView {
  const key = chatKey(ch, with_), me = account.user?.username ?? '';
  const list = h('div', { class: 'cvlist', role: 'log', 'aria-live': 'polite', tabindex: '0', 'aria-label': 'Messages' });
  const newer = h('button', { class: 'btn sm primary cvnew', type: 'button', hidden: true }, icon('chat', 's'), h('span', null, 'New messages'));
  const reBox = h('div', { class: 'cvre', hidden: true });
  const input = h('input', { class: 'field', type: 'text', maxlength: CHAT.maxLen, autocomplete: 'off', 'aria-label': 'Message', enterkeyhint: 'send' });
  const left = h('span', { class: 'cvleft num' });
  const send = h('button', { class: 'btn primary cvsend', type: 'submit', title: 'Send (Enter)', 'aria-label': 'Send' }, icon('send', 's'));
  const smile = h('button', { class: 'icobtn', type: 'button', title: 'Emoji', 'aria-label': 'Emoji', 'aria-expanded': 'false' }, icon('smile'));
  const emoji = h('div', { class: 'emoji', hidden: true, role: 'group', 'aria-label': 'Emoji' });
  const form = h('form', { class: 'cvform' }, smile, h('div', { class: 'cvin' }, input, left), send);
  const el = h('div', { class: `cv cv-${ch}` }, h('div', { class: 'cvwrap' }, list, newer), emoji, reBox, form);
  let re: ChatMsg | null = null;
  let drawn: number[] = [], state = '';

  const nearEnd = () => list.scrollHeight - list.scrollTop - list.clientHeight < 80;
  const toEnd = () => {
    list.scrollTop = list.scrollHeight;
    newer.hidden = true;
  };
  newer.addEventListener('click', toEnd);
  list.addEventListener('scroll', () => nearEnd() && (newer.hidden = true), { passive: true });

  const setRe = (m: ChatMsg | null) => {
    re = m;
    clear(reBox);
    reBox.hidden = !m;
    if (!m) return;
    const x = h('button', { class: 'nx', type: 'button', 'aria-label': 'Do not reply', title: 'Do not reply' }, '×');
    x.addEventListener('click', () => { setRe(null); input.focus(); });
    reBox.append(icon('reply', 's'), h('span', { class: 't' }, 'Reply to ', nameEl(m.from), `: ${m.text}`), x);
    input.focus();
  };

  const row = (m: ChatMsg, before: ChatMsg | undefined): HTMLElement => {
    const first = !together(before, m), mine = m.from.username === me;
    const tool = (ico: string, title: string, run: () => void) => {
      const b = h('button', { type: 'button', title, 'aria-label': title }, icon(ico, 's'));
      b.addEventListener('click', () => { sound.ui('click'); run(); });
      return b;
    };
    const who = () => openPerson(m.from);
    const face = h('button', { class: 'cmface', type: 'button', title: mine ? 'You' : `Open ${m.from.nick}'s card`, tabindex: '-1' }, head(m.from.skin || 's1', 34));
    face.addEventListener('click', who);
    const name = h('button', { class: 'cmname', type: 'button' }, nameEl(m.from));
    name.addEventListener('click', who);
    const quote = m.re ? h('button', { class: 'cmre', type: 'button', title: 'Go to that message' }, icon('reply', 's'), h('b', null, m.re.nick), h('span', null, m.re.text)) : null;
    quote?.addEventListener('click', () => {
      const t = list.querySelector<HTMLElement>(`[data-id="${m.re!.id}"]`);
      if (!t) return toast('That message is further back. Load earlier messages to see it.', 'info');
      t.scrollIntoView({ block: 'center' });
      t.classList.remove('flash');
      void t.offsetWidth;
      t.classList.add('flash');
    });
    return h('div', { class: `cm${first ? ' first' : ''}${mine ? ' me' : ''}${m.re && social.chat(key).rows.find((r) => r.id === m.re!.id)?.from.username === me ? ' tome' : ''}`, 'data-id': m.id },
      first ? face : h('span', { class: 'cmt' }, clock(m.at)),
      h('div', { class: 'cmb' },
        first ? h('div', { class: 'cmh' }, name, m.owner ? h('span', { class: 'ownertag' }, icon('crown', 's'), 'OWNER') : null, h('time', { title: new Date(m.at).toLocaleString() }, clock(m.at))) : null,
        quote, h('p', null, m.text)),
      h('div', { class: 'cmtools' },
        tool('reply', 'Reply', () => setRe(m)),
        mine ? null : tool('mute', `Mute ${m.from.nick}`, () => void social.act('mute', { username: m.from.username }, 'You no longer see what {nick} writes. Undo it in Friends, under Blocked.')),
        mine ? null : tool('block', `Block ${m.from.nick}`, () => void askBlock(m.from)),
        mine ? null : tool('flag', 'Report this message', () => reportBox(m.from, m)),
        account.user?.owner ? tool('trash', 'Delete for everybody', async () => {
          if (!(await confirmBox('Delete this message?', `"${m.text}" by ${m.from.nick} disappears for everybody.`, 'Delete', true))) return;
          await api('POST', '/api/owner/message-remove', { id: m.id }).then(() => toast('Message deleted.', 'good'), (e: Error) => toast(e.message, 'bad'));
        }) : null));
  };

  const draw = () => {
    const c = social.chat(key), up = lobby.connected;
    if (!c.loaded && up) social.ask(ch, with_);
    const now = `${c.loaded} ${c.more} ${up} ${c.rows.length === 0}`;
    const ids = c.rows.map((r) => r.id);
    const added = now === state && drawn.length > 0 && drawn.every((id, i) => ids[i] === id);
    if (added && ids.length === drawn.length) return tick();
    const end = nearEnd() || !drawn.length, was = list.scrollHeight - list.scrollTop, last = c.rows.at(-1);
    if (!added) {
      clear(list);
      if (!c.loaded) list.append(up ? h('div', { class: 'cvempty' }, spinner(), h('span', null, 'Loading')) : errorBox('Chat needs the game server, and it can not be reached right now.', () => lobby.refresh()));
      else if (c.more) {
        list.append(h('div', { class: 'cvmore' }, btn('Load earlier messages', { cls: 'sm', icon: 'clock', onClick: () => social.ask(ch, with_) })));
      } else if (ch === 'lobby' && c.rows.length) list.append(h('div', { class: 'cvsafe' }, icon('lock', 's'), h('span', null, 'Everybody can read this chat. Never share your real name, school, address or password.')));
      if (c.loaded && !c.rows.length) list.append(h('div', { class: 'cvempty' }, h('span', { class: 'itile' }, icon('chat')), h('b', null, EMPTY[ch][0]), h('span', null, EMPTY[ch][1]),
        ch === 'lobby' ? h('span', { class: 'tiny' }, 'Never share your real name, school, address or password.') : null));
    }
    c.rows.forEach((m, i) => {
      if (added && i < drawn.length) return;
      const b = c.rows[i - 1];
      if (!b || dayName(b.at) !== dayName(m.at)) list.append(h('div', { class: 'cvday' }, h('span', null, dayName(m.at))));
      list.append(row(m, b));
    });
    const fresh = ids.length > drawn.length && drawn.length > 0;
    state = now;
    drawn = ids;
    if (end || (added && last?.from.username === me)) toEnd();
    else {
      list.scrollTop = added ? list.scrollTop : list.scrollHeight - was;
      if (added && fresh) newer.hidden = false;
    }
    tick();
  };

  /** What may be written now, and how much room is left. */
  let slowTimer: ReturnType<typeof setTimeout> | null = null;
  const tick = () => {
    const wait = Math.ceil((social.slowUntil - Date.now()) / 1000), up = lobby.connected, n = [...input.value].length;
    const to = ch === 'dm' ? `Message to ${social.known(with_).nick}` : ch === 'party' ? 'Message to your party' : ch === 'room' ? 'Message to this lobby' : ch === 'match' ? 'Message to your opponent' : 'Message to everybody';
    input.placeholder = !up ? 'Not connected' : wait > 0 ? `That was fast. Wait ${wait} s` : to;
    form.classList.toggle('slow', wait > 0);
    send.disabled = !up || wait > 0 || !input.value.trim();
    left.textContent = n >= CHAT.maxLen - 40 ? String(CHAT.maxLen - n) : '';
    if (slowTimer) clearTimeout(slowTimer);
    slowTimer = wait > 0 ? setTimeout(tick, 300) : null;
  };

  const showEmoji = (on: boolean) => {
    emoji.hidden = !on;
    smile.classList.toggle('on', on);
    smile.setAttribute('aria-expanded', String(on));
  };
  for (const e of EMOJI) {
    const b = h('button', { type: 'button', 'aria-label': e }, e);
    b.addEventListener('click', () => {
      const at = input.selectionStart ?? input.value.length;
      input.value = [...(input.value.slice(0, at) + e + input.value.slice(input.selectionEnd ?? at))].slice(0, CHAT.maxLen).join('');
      input.focus();
      input.setSelectionRange(at + e.length, at + e.length);
      tick();
    });
    emoji.append(b);
  }
  smile.addEventListener('click', () => { sound.ui('toggle'); showEmoji(!!emoji.hidden); });
  input.addEventListener('input', tick);
  input.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || (!re && emoji.hidden)) return;
    e.preventDefault();
    e.stopPropagation();
    if (!emoji.hidden) showEmoji(false);
    else setRe(null);
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const text = input.value.trim();
    if (!text || send.disabled) return;
    if (!social.say(ch, text, { to: with_ || undefined, re: re?.id })) return;
    input.value = '';
    setRe(null);
    showEmoji(false);
    tick();
    input.focus();
  });

  const unlook = social.look(ch, with_);
  const off = [social.on(draw), lobby.on(draw)];
  draw();
  // The list has no height until it is on the page.
  requestAnimationFrame(toEnd);
  return {
    el,
    focus: () => input.focus(),
    stop: () => {
      unlook();
      for (const f of off) f();
      if (slowTimer) clearTimeout(slowTimer);
    },
  };
}

// ------------------------------------------------------------------ the list of private conversations

/** Conversations, newest first, then friends you have not written with yet. */
export function talkRows(pick: (p: Person) => void, on = ''): HTMLElement {
  const box = h('div', { class: 'talks' });
  const line = (p: Person, text: string, at: number, unread: number) => {
    const d = doing(p.username);
    const b = h('button', { class: `talk${p.username === on ? ' on' : ''}${unread ? ' new' : ''}`, type: 'button', 'data-with': p.username }, headOf(p, 38, d),
      h('span', { class: 'who' }, nameEl(p), h('span', { class: 'stt' }, text)), at ? h('time', null, new Date(at).toDateString() === new Date().toDateString() ? clock(at) : new Date(at).toLocaleDateString([], { day: 'numeric', month: 'short' })) : null, unread ? h('i', { class: 'count' }, String(unread)) : null);
    b.addEventListener('click', () => { sound.ui('click'); pick(p); });
    return b;
  };
  const me = account.user?.username;
  for (const t of social.talks) box.append(line(social.known(t.with.username), `${t.last.from.username === me ? 'You: ' : ''}${t.last.text}`, t.last.at, t.unread));
  const rest = (social.list?.friends ?? []).filter((f) => !social.talks.some((t) => t.with.username === f.username));
  if (rest.length) box.append(h('div', { class: 'sublbl' }, social.talks.length ? 'Your other friends' : 'Write to a friend'), ...rest.map((f) => line(f, doing(f.username).text, 0, 0)));
  if (!box.children.length) box.append(h('div', { class: 'cvempty' }, h('span', { class: 'itile' }, icon('chat')), h('b', null, 'No conversations yet'), h('span', null, 'Open a player\'s card and press Message, or add a friend first.')));
  return box;
}

// ------------------------------------------------------------------ the drawer at the right of the menus

type Tab = 'lobby' | 'party' | 'room' | 'dm';
const TABS: { id: Tab; label: string; icon: string; hc: string }[] = [
  { id: 'lobby', label: 'Everyone', icon: 'chat', hc: 'blue' }, { id: 'party', label: 'Party', icon: 'people', hc: 'purple' },
  { id: 'room', label: 'Lobby', icon: 'door', hc: 'orange' }, { id: 'dm', label: 'Private', icon: 'head', hc: 'green' },
];
let drawer: { el: HTMLElement; stop: () => void } | null = null;
let at: { tab: Tab; with: string } = { tab: 'lobby', with: '' };

export const chatOpen = (): boolean => !!drawer;
export function closeChat(quiet = false): void {
  if (!drawer) return;
  drawer.stop();
  drawer.el.remove();
  drawer = null;
  document.body.classList.remove('chatting');
  if (!quiet) sound.ui('close');
}
export function toggleChat(): void {
  if (drawer) closeChat();
  else openChat();
}

/** Open the chat, at a channel or at a private conversation. */
export function openChat(ch?: Channel, with_ = ''): void {
  if (!account.user || nav.def?.layout !== 'menu') return;
  if (ch === 'dm' && nav.id === 'friends') {
    nav.replace('friends', { tab: 'messages', with: with_ });
    return;
  }
  if (ch && ch !== 'match') at = { tab: ch, with: with_ };
  if ((at.tab === 'party' && !social.party) || (at.tab === 'room' && !social.room)) at = { tab: 'lobby', with: '' };
  if (!drawer) sound.ui('open');
  closeChat(true);
  let view: ChatView | null = null;
  const tabs = h('div', { class: 'cdtabs', role: 'tablist' }), body = h('div', { class: 'cdbody' });
  const x = h('button', { class: 'icobtn cdx', type: 'button', title: 'Close (Esc)', 'aria-label': 'Close the chat' }, '×');
  x.addEventListener('click', () => closeChat());
  const el = h('aside', { class: 'cdrawer card hc-blue', role: 'complementary', 'aria-label': 'Chat' },
    h('div', { class: 'ph' }, h('span', { class: 'itile' }, icon('chat')), h('h2', null, 'Chat'), h('span', { class: 'meta' }, x)), tabs, body);

  const drawTabs = () => {
    clear(tabs);
    for (const t of TABS) {
      if ((t.id === 'party' && !social.party) || (t.id === 'room' && !social.room)) continue;
      const n = t.id === 'dm' ? social.unread : social.fresh[t.id] ?? 0;
      const b = h('button', { class: `chipbtn ctab hc-${t.hc}${at.tab === t.id ? ' on' : ''}`, type: 'button', role: 'tab', 'aria-selected': String(at.tab === t.id) }, icon(t.icon, 's'), t.label, n ? h('i', { class: 'count' }, n > 99 ? '99+' : String(n)) : null);
      b.addEventListener('click', () => {
        if (at.tab === t.id && !at.with) return;
        sound.ui('toggle');
        at = { tab: t.id, with: '' };
        drawBody();
      });
      tabs.append(b);
    }
  };
  let listKey = '';
  const drawBody = () => {
    view?.stop();
    view = null;
    listKey = '';
    clear(body);
    drawTabs();
    if (at.tab === 'dm' && !at.with) return drawList();
    if (at.tab === 'dm') {
      const p = social.known(at.with), back = h('button', { class: 'icobtn', type: 'button', title: 'All conversations', 'aria-label': 'All conversations' }, icon('list'));
      back.addEventListener('click', () => { sound.ui('back'); at = { tab: 'dm', with: '' }; drawBody(); });
      body.append(talkHead(p, back));
    }
    view = chatView(at.tab, at.with);
    body.append(view.el);
    view.focus();
  };
  const drawList = () => {
    const k = JSON.stringify([social.talks.map((t) => [t.with.username, t.last.id, t.unread, doing(t.with.username).cls]), social.list?.friends.map((f) => [f.username, doing(f.username).text])]);
    if (k === listKey) return;
    listKey = k;
    clear(body);
    body.append(talkRows((p) => { at = { tab: 'dm', with: p.username }; drawBody(); }));
  };
  const live = () => {
    if ((at.tab === 'party' && !social.party) || (at.tab === 'room' && !social.room)) {
      at = { tab: 'lobby', with: '' };
      drawBody();
      return;
    }
    drawTabs();
    if (at.tab === 'dm' && !at.with) drawList();
  };
  const off = [social.on(live), lobby.on(live)];
  document.body.append(el);
  document.body.classList.add('chatting');
  drawer = { el, stop: () => { view?.stop(); for (const f of off) f(); } };
  drawBody();
}

/** Who a private conversation is with: their head, what they do, and what you can do with them. */
export function talkHead(p: Person, back: Node | null = null): HTMLElement {
  const d = doing(p.username), name = h('button', { class: 'who', type: 'button', title: `Open ${p.nick}'s card` }, nameLine(p), h('span', { class: 'stt' }, d.text));
  name.addEventListener('click', () => openPerson(p));
  return h('div', { class: 'talkhead' }, back, headOf(p, 34, d), name, actButtonsNoChat(p));
}
function actButtonsNoChat(p: Person): HTMLElement {
  const b = actButtons(p, 4);
  b.querySelector('[data-act="message"]')?.remove();
  return b;
}

// The button in the top bar, with what is new, and the key T.
addTopButton((keep) => {
  const n = h('i', { class: 'count', hidden: true });
  const b = h('button', { class: 'icobtn chatbtn', type: 'button', title: 'Chat (key T)', 'aria-label': 'Chat' }, icon('chat'), n);
  b.addEventListener('click', () => toggleChat());
  const fill = () => {
    const c = social.unread + (social.fresh['party'] ?? 0) + (social.fresh['room'] ?? 0);
    n.hidden = !c;
    n.textContent = c > 99 ? '99+' : String(c);
    // The big chat moves all the time: it only gets a small dot, so nobody feels chased by it.
    b.classList.toggle('some', !c && !!social.fresh['lobby'] && !settings.s.dnd);
  };
  fill();
  keep(social.on(() => b.isConnected && fill()));
  return b;
});
addHint('T', 'Chat');
nav.watch(() => {
  if (nav.def?.layout !== 'menu') closeChat(true);
});
account.on((u) => !u && closeChat(true));
addSearch(() => account.user ? [{ label: 'Chat', hint: 'Talk to everybody, your party or a friend', icon: 'chat', keywords: 'message talk write dm private say', run: () => openChat() }] : []);

