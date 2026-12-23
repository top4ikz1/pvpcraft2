/**
 * What the corner cards say (spec sections 19, 25, 31): challenges and invites with Accept and Decline, my own
 * challenge while it waits, friends coming online, friend requests, private messages, something the owner wrote to
 * everybody, an event that starts, an item I was given. When a custom lobby opens around me, its screen opens too.
 */
import { clearNotes, dropKinds, dropNote, holdNotes, notesHeld, notify } from '../core/notify.ts';
import { settings } from '../core/settings.ts';
import { nav, popup } from '../core/ui.ts';
import { account } from '../core/account.ts';
import { sound } from '../core/sound.ts';
import { social } from '../net/social.ts';
import { cosItem, type Cat } from '../../../shared/src/cosmetics/catalog.ts';
import type { GameEvent, Invite } from '../../../shared/src/social/social.ts';
import { openChat } from './chat.ts';
import { setupLine } from './duel-setup.ts';
import { inviteWords } from './friends.ts';
import { challengeWith, doing, openPerson } from './people.ts';

const inMenus = () => nav.def?.layout === 'menu';

// ------------------------------------------------------------------ seen once: announcements and events

const SEEN = 'pvp2.seenBoard';
function seen(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(SEEN) ?? '[]') as unknown;
    return Array.isArray(v) ? v.map(String) : [];
  } catch {
    return [];
  }
}
/** True the first time this is asked about `id` in this browser. */
function firstTime(id: string): boolean {
  const s = seen();
  if (s.includes(id)) return false;
  try {
    localStorage.setItem(SEEN, JSON.stringify([...s, id].slice(-80)));
  } catch {
    /* storage blocked: it may show again on the next visit */
  }
  return true;
}
const inMin = (ms: number) => Math.max(1, Math.round(ms / 60_000));
function eventCards(): void {
  const now = Date.now();
  for (const e of social.board.events) {
    if (e.ends <= now) continue;
    if (e.starts <= now) {
      if (firstTime(`on${e.id}`)) eventCard(e, 'It has started.');
    } else if (e.starts - now < 15 * 60_000 && firstTime(`soon${e.id}`)) eventCard(e, `Starts in ${inMin(e.starts - now)} min.`);
  }
}
function eventCard(e: GameEvent, when: string): void {
  notify({ id: `ev${e.id}`, kind: 'event', icon: e.icon, hc: 'gold', title: e.title, text: `${when} ${e.text}`.trim() });
}
setInterval(eventCards, 20_000);

// ------------------------------------------------------------------ challenges I did not answer

const open = new Map<string, { i: Invite; t: ReturnType<typeof setTimeout> }>();
function missed(i: Invite): void {
  open.delete(i.id);
  notify({
    id: `missed:${i.from.username}`, kind: 'invite', skin: i.from.skin, hc: 'red', title: `You missed a challenge from ${i.from.nick}`, text: i.setup ? setupLine(i.setup) : 'A duel', mouse: true,
    actions: [{ label: 'Challenge back', icon: 'swords', run: () => social.invite('challenge', i.from.username, i.setup) }],
    open: () => openPerson(i.from),
  });
}

social.when((e) => {
  switch (e.t) {
    case 'invite': {
      const i = e.invite, w = inviteWords(i);
      if (i.kind === 'challenge' && !open.has(i.id)) open.set(i.id, { i, t: setTimeout(() => missed(i), Math.max(0, i.until - Date.now())) });
      notify({
        id: `inv:${i.id}`, kind: 'invite', skin: i.from.skin, hc: w.hc, title: w.title, text: w.text, until: i.until,
        actions: [{ label: w.yes, icon: 'check', run: () => social.answer(i.id, true) }, { label: 'Decline', run: () => social.answer(i.id, false) }],
      });
      if (i.kind === 'challenge' && !settings.s.dnd && settings.s.ntInvites && !notesHeld()) sound.play('match-found', 'ui', { vol: 0.6 });
      break;
    }
    case 'uninvited': {
      const o = open.get(e.id);
      if (o) clearTimeout(o.t);
      open.delete(e.id);
      dropNote(`inv:${e.id}`);
      break;
    }
    case 'challenging': {
      const c = e.c;
      notify({
        id: 'challenging', kind: 'invite', own: true, mouse: true, skin: c.who.skin, hc: 'red', title: `Waiting for ${c.who.nick}`, text: setupLine(c.setup), until: c.until,
        actions: [{ label: 'Cancel', cls: '', run: () => social.takeBack() },
          { label: 'Change rules', cls: 'ghost', icon: 'gear', run: () => { social.takeBack(); challengeWith(c.who); } }],
      });
      break;
    }
    case 'answered': dropNote('challenging'); break;
    case 'request':
      if (nav.id === 'friends') break; // the number on the tab says it
      notify({
        id: `req:${e.from.username}`, kind: 'request', skin: e.from.skin, hc: 'green', title: `${e.from.nick} wants to be your friend`, text: `@${e.from.username}`,
        actions: [{ label: 'Accept', icon: 'check', run: () => void social.act('accept', { username: e.from.username }) }, { label: 'Decline', run: () => void social.act('decline', { username: e.from.username }) }],
        open: () => inMenus() && nav.go('friends', { tab: 'requests' }),
      });
      break;
    case 'accepted':
      notify({ id: `acc:${e.from.username}`, kind: 'request', skin: e.from.skin, hc: 'green', title: `${e.from.nick} is your friend now`, text: 'They accepted your request.', open: () => openPerson(e.from) });
      break;
    case 'online':
      notify({ id: `on:${e.who.username}`, kind: 'online', skin: e.who.skin, hc: 'green', title: `${e.who.nick} is online`, text: doing(e.who.username).text, open: () => openPerson(e.who) });
      break;
    case 'chat':
      if (e.mine || e.m.ch !== 'dm' || nav.id === 'friends') break;
      if (social.talks.find((t) => t.with.username === e.m.from.username)?.unread) {
        notify({ id: `dm:${e.m.from.username}`, kind: 'chat', skin: e.m.from.skin, hc: 'blue', title: e.m.from.nick, text: e.m.text, open: () => openChat('dm', e.m.from.username) });
      }
      break;
    case 'look': if (e.key.startsWith('dm:')) for (const t of social.talks) if (`dm:${t.with.username.toLowerCase()}` === e.key) dropNote(`dm:${t.with.username}`); break;
    case 'gift': {
      const [cat, id] = e.item.split(':') as [Cat, string], it = cosItem(cat, id);
      notify({ id: `gift:${e.item}`, kind: 'item', icon: 'gift', hc: 'gold', title: 'A gift from the owner', text: `${it?.name ?? e.name} is yours. Find it in Customize.`, open: () => inMenus() && nav.go('customize') });
      break;
    }
    case 'board':
      // Home already says it on its own line; anywhere else a corner card does, once.
      for (const a of e.fresh.announcements) if (firstTime(`say${a.id}`) && nav.id !== 'home') notify({ id: `say${a.id}`, kind: 'event', icon: 'horn', hc: 'gold', title: 'From the owner', text: a.text });
      eventCards();
      break;
    case 'room':
      // Into a lobby (made, joined, or brought by the party leader): its screen opens, but never over a duel.
      if (e.now && !e.was && inMenus() && nav.id !== 'room') {
        popup.closeAll();
        nav.go('room');
      }
      break;
    default:
  }
});

// A duel holds cards back while a round runs (screens/game.ts), and setting up a new account is not disturbed either.
nav.watch((id) => {
  if (id !== 'game') holdNotes(id === 'setup');
  if (id === 'friends') dropKinds('request', 'chat', 'online');
});
account.on((u) => {
  if (u) return;
  clearNotes();
  for (const o of open.values()) clearTimeout(o.t);
  open.clear();
});
