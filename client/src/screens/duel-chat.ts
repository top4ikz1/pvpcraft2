/**
 * The chat inside a duel (spec sections 10 and 29): what the other player and you write stands at the bottom left for
 * a few seconds; Enter opens a line to write in. While it is open the game keeps running and your player stands still,
 * so the keys go to the message. Settings, Friends and chat, "Chat" in a duel hides what others write.
 */
import { h, clear, headImg, icon, kbd } from '../core/dom.ts';
import { account } from '../core/account.ts';
import { settings } from '../core/settings.ts';
import { sound } from '../core/sound.ts';
import { social } from '../net/social.ts';
import { lobby } from '../net/lobby.ts';
import { CHAT, cleanChat, type ChatMsg } from '../../../shared/src/social/social.ts';
import { nameEl } from './people.ts';

const STAY = 9000, KEPT = 40, SHOWN = 7;

export class DuelChat {
  readonly el = h('div', { class: 'dchat' });
  open = false;
  /** The line was opened or closed (the game takes its keys back). */
  onOpen: (on: boolean) => void = () => {};
  private list = h('div', { class: 'dlist', role: 'log', 'aria-live': 'polite' });
  private input = h('input', { class: 'dline', type: 'text', maxlength: CHAT.maxLen, autocomplete: 'off', spellcheck: 'false', 'aria-label': 'Message', enterkeyhint: 'send' });
  private form: HTMLFormElement;
  private hint = h('span', { class: 'dhint' });
  private off: (() => void)[] = [];
  private timers = new Set<ReturnType<typeof setTimeout>>();

  /** `to`: who reads it, for the empty line ("Message to Nova"). */
  constructor(private to: () => string) {
    this.form = h('form', { class: 'dform', hidden: true }, h('div', { class: 'dwrap' }, icon('chat', 's'), this.input), this.hint);
    this.el.append(this.list, this.form);
    social.clearMatchChat();
    this.off.push(social.look('match'), social.when((e) => {
      if (e.t === 'chat' && e.m.ch === 'match' && (e.mine || settings.s.duelChat)) this.add(e.m, e.mine);
    }), social.on(() => this.open && this.drawHint()));
    this.form.addEventListener('submit', (e) => {
      e.preventDefault();
      const text = cleanChat(this.input.value);
      if (!text) return this.close();
      if (!social.say('match', text)) return this.drawHint();
      sound.ui('click');
      this.input.value = '';
      this.close();
    });
    // The game's own keys never see what is typed here.
    this.input.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') this.close();
      if (e.key === 'Tab') e.preventDefault();
      e.stopPropagation();
    });
    this.input.addEventListener('blur', () => this.close());
  }

  show(): void {
    if (this.open || !account.user) return;
    this.open = true;
    this.form.hidden = false;
    this.el.classList.add('open');
    this.input.placeholder = lobby.connected ? `Message to ${this.to()}` : 'Not connected to the chat right now';
    this.drawHint();
    this.input.focus({ preventScroll: true });
    this.onOpen(true);
  }

  close(): void {
    if (!this.open) return;
    this.open = false;
    this.form.hidden = true;
    this.el.classList.remove('open');
    this.input.blur();
    this.onOpen(false);
  }

  private drawHint(): void {
    clear(this.hint);
    const wait = Math.ceil((social.slowUntil - Date.now()) / 1000);
    if (wait > 0) {
      this.hint.append(`Too many messages. Wait ${wait} s.`);
      this.later(() => this.open && this.drawHint(), 500);
    } else this.hint.append(kbd('Enter'), ' sends, or closes when empty');
  }
  private later(f: () => void, ms: number): void {
    const t = setTimeout(() => {
      this.timers.delete(t);
      f();
    }, ms);
    this.timers.add(t);
  }

  private add(m: ChatMsg, mine: boolean): void {
    const row = h('div', { class: `dmsg${mine ? ' byme' : ''}` }, headImg(m.from.skin, 0, 'hh'), h('span', { class: 'dtx' }, nameEl(m.from), h('span', null, m.text)));
    this.list.append(row);
    while (this.list.children.length > KEPT) this.list.firstElementChild!.remove();
    // Only the newest few stand over the game; the rest come back while the line is open.
    [...this.list.children].slice(0, -SHOWN).forEach((r) => r.classList.add('old'));
    this.list.scrollTop = this.list.scrollHeight;
    if (!mine) sound.ui('toggle');
    this.later(() => row.classList.add('old'), STAY);
  }

  dispose(): void {
    for (const f of this.off) f();
    for (const t of this.timers) clearTimeout(t);
    this.open = false;
    this.el.remove();
  }
}
