/**
 * The corner cards (spec section 31): a friend came online, a challenge, an invite, a private message, an event, a new
 * item. Small, at the top right, three at most; never over a fight: while one runs they wait until the round ends. Each
 * kind has its own switch in Settings, and Do not disturb turns all of them off. Y and N answer the newest one, so it
 * also works while the mouse is in the game.
 */
import { append, h, head, icon, kbd } from './dom.ts';
import { settings, type Settings } from './settings.ts';
import { sound } from './sound.ts';

export type NoteKind = 'online' | 'request' | 'invite' | 'chat' | 'event' | 'item';
const SWITCH: Record<NoteKind, keyof Settings> = { online: 'ntOnline', request: 'ntRequests', invite: 'ntInvites', chat: 'ntChat', event: 'ntEvents', item: 'ntItems' };

export interface NoteAction { label: string; cls?: string; icon?: string; run: () => void }
export interface Note {
  /** A new card with the same id replaces the old one. */
  id: string;
  kind: NoteKind;
  /** The player it is about, by look, or an icon. */
  skin?: string;
  icon?: string;
  /** Color class (hc-*). */
  hc: string;
  title: string;
  text: string;
  /** The first is Y, the second N. */
  actions?: NoteAction[];
  /** It ends at this moment (an invite that runs out): a line shows the time left. */
  until?: number;
  /** What to do when the card itself is clicked. */
  open?: () => void;
  /** Shown whatever the switches say: it answers something this player just did. */
  own?: boolean;
  /** No Y and N for these buttons: a stray key must not press them. */
  mouse?: boolean;
}

const SHOWN = 3, STAY = 7000;
interface Card { n: Note; el: HTMLElement; bar: HTMLElement | null; from: number; end: number; over: boolean }
let cards: Card[] = [];
let waiting: Note[] = [];
let held = false;
let timer: ReturnType<typeof setInterval> | null = null;

function wrap(): HTMLElement {
  let w = document.querySelector<HTMLElement>('.toasts');
  if (!w) document.body.append((w = h('div', { class: 'toasts', 'aria-live': 'polite' })));
  return w;
}

export function notify(n: Note): void {
  if (!n.own && (settings.s.dnd || !settings.s[SWITCH[n.kind]])) return;
  dropNote(n.id, true);
  waiting.push(n);
  flush();
}

/** Take a card away (the invite was taken back, the chat was opened). */
export function dropNote(id: string, quiet = false): void {
  waiting = waiting.filter((n) => n.id !== id);
  const c = cards.find((x) => x.n.id === id);
  if (c) remove(c, quiet);
}

/** Take away every card of these kinds (the screen that shows the same things was opened). */
export function dropKinds(...kinds: NoteKind[]): void {
  waiting = waiting.filter((n) => !kinds.includes(n.kind));
  for (const c of [...cards]) if (kinds.includes(c.n.kind)) remove(c);
}

/** A fight is on: cards wait. Off again (the round ended, a menu): they come in. */
export function holdNotes(on: boolean): void {
  if (held === on) return;
  held = on;
  document.body.classList.toggle('noting', !on);
  if (on) for (const c of [...cards]) {
    // One that asks something comes back after the round; the rest have been seen.
    if (c.n.actions?.length) waiting.unshift(c.n);
    remove(c, true);
  }
  flush();
}

function flush(): void {
  const now = Date.now();
  waiting = waiting.filter((n) => !n.until || n.until > now + 1000);
  if (held) return;
  while (waiting.length && cards.length < SHOWN) show(waiting.shift()!);
}

function show(n: Note): void {
  const now = Date.now(), end = n.until ?? now + STAY;
  const el = h('div', { class: `ncard hc-${n.hc}`, role: n.actions ? 'alertdialog' : 'status', 'data-note': n.id });
  const x = h('button', { class: 'nx', type: 'button', 'aria-label': 'Close', title: 'Close' }, '\u00d7');
  const acts = h('div', { class: 'nacts' });
  const card: Card = { n, el, bar: n.until ? h('i') : null, from: now, end, over: false };
  (n.actions ?? []).forEach((a, i) => {
    const b = h('button', { class: `btn sm ${a.cls ?? (i ? 'ghost' : 'primary')}`, type: 'button' }, a.icon ? icon(a.icon, 's') : null, h('span', null, a.label), i < 2 && !n.mouse ? kbd(i ? 'N' : 'Y') : null);
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      sound.ui('click');
      act(card, i);
    });
    acts.append(b);
  });
  append(el, [
    h('div', { class: 'nrow' }, n.skin ? head(n.skin, 40) : h('span', { class: 'itile' }, icon(n.icon ?? 'bell')),
      h('div', { class: 'ntx' }, h('b', null, n.title), h('span', null, n.text)), x),
    n.actions?.length ? acts : null, card.bar ? h('div', { class: 'nbar' }, card.bar) : null]);
  x.addEventListener('click', (e) => {
    e.stopPropagation();
    remove(card);
  });
  if (n.open) {
    el.classList.add('can');
    el.addEventListener('click', () => {
      remove(card);
      n.open!();
    });
  }
  el.addEventListener('mouseenter', () => (card.over = true));
  el.addEventListener('mouseleave', () => {
    card.over = false;
    if (!n.until) card.end = Math.max(card.end, Date.now() + 2500);
  });
  cards.push(card);
  wrap().append(el);
  sound.ui('open');
  timer ??= setInterval(tick, 200);
  tick();
}

function act(c: Card, i: number): void {
  const a = c.n.actions?.[i];
  remove(c, true);
  a?.run();
}

function tick(): void {
  const now = Date.now();
  for (const c of [...cards]) {
    if (c.bar) c.bar.style.transform = `scaleX(${Math.max(0, Math.min(1, (c.end - now) / Math.max(1, c.end - c.from)))})`;
    if (now >= c.end && !(c.over && !c.n.until)) remove(c);
  }
}

function remove(c: Card, quiet = false): void {
  if (!cards.includes(c)) return;
  cards = cards.filter((x) => x !== c);
  if (quiet) c.el.remove();
  else {
    c.el.classList.add('out');
    setTimeout(() => c.el.remove(), 180);
  }
  if (!cards.length && timer) {
    clearInterval(timer);
    timer = null;
  }
  if (!quiet) flush();
}

/** Everything away (logging out). */
export function clearNotes(): void {
  waiting = [];
  for (const c of [...cards]) remove(c, true);
}

/** Y or N for the newest card that asks something. Called for every key that is not typed into a field. */
export function noteKey(e: KeyboardEvent): boolean {
  if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return false;
  const i = e.code === 'KeyY' ? 0 : e.code === 'KeyN' ? 1 : -1;
  const c = i < 0 ? undefined : [...cards].reverse().find((x) => !x.n.mouse && x.n.actions?.[i]);
  if (!c) return false;
  sound.ui('click');
  act(c, i);
  return true;
}
export const notesHeld = (): boolean => held;
