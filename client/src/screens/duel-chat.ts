/**
 * The chat inside a duel (spec sections 10 and 29): what the other player and you write stands at the bottom left for
 * a few seconds; Enter opens a line to write in. While it is open the game keeps running and your player stands still,
 * so the keys go to the message. Settings, Friends and chat, "Chat" in a duel hides what others write.
 * In a team fight it goes to your own team first; Tab turns the line to everybody and back (section 29).
 * In a bot duel the bot answers (shared/src/bot/talk.ts), and nothing of it leaves this page.
 */
import { h, botTag, clear, headImg, icon, kbd } from '../core/dom.ts';
import { account } from '../core/account.ts';
import { settings } from '../core/settings.ts';
import { sound } from '../core/sound.ts';
import { social } from '../net/social.ts';
import { lobby } from '../net/lobby.ts';
import { CHAT, cleanChat, type Person } from '../../../shared/src/social/social.ts';
import { nameEl } from './people.ts';

const STAY = 9000, KEPT = 40, SHOWN = 7;

export class DuelChat {
  readonly el = h('div', { class: 'dchat' });
  open = false;
  /** The line goes to my team only. */
  private team = false;
  private tag = h('button', { class: 'dto', type: 'button', tabindex: '-1' });
  /** The line was opened or closed (the game takes its keys back). */
  onOpen: (on: boolean) => void = () => {};
  private list = h('div', { class: 'dlist', role: 'log', 'aria-live': 'polite' });
  private input = h('input', { class: 'dline', type: 'text', maxlength: CHAT.maxLen, autocomplete: 'off', spellcheck: 'false', 'aria-label': 'Message', enterkeyhint: 'send' });
  private form: HTMLFormElement;
  private hint = h('span', { class: 'dhint' });
  private off: (() => void)[] = [];
  private timers = new Set<ReturnType<typeof setTimeout>>();

  /** `to`: who reads it, for the empty line ("Message to Nova"). */
  constructor(private to: () => string, private bot: { who: () => Person; me: () => Person; answer: (text: string) => string } | null = null, private hasTeam = false) {
    this.team = hasTeam;
    this.form = h('form', { class: 'dform', hidden: true }, h('div', { class: 'dwrap' }, this.hasTeam ? this.tag : icon('chat', 's'), this.input), this.hint);
    this.tag.addEventListener('mousedown', (e) => { e.preventDefault(); this.turn(); });
    this.el.append(this.list, this.form);
    if (!bot) {
      social.clearMatchChat();
      this.off.push(social.look('match'), social.when((e) => {
        if (e.t === 'chat' && e.m.ch === 'match' && (e.mine || settings.s.duelChat)) this.add(e.m.from, e.m.text, e.mine, false, !!e.m.team);
      }), social.on(() => this.open && this.drawHint()));
    }
    this.form.addEventListener('submit', (e) => {
      e.preventDefault();
      const text = cleanChat(this.input.value);
      if (!text) return this.close();
      if (bot) {
        this.add(bot.me(), text, true);
        // It "types" for a moment; a second message before that gets its own answer.
        this.later(() => settings.s.botChat && this.add(bot.who(), bot.answer(text), false), 700 + Math.random() * 700);
      } else if (!social.say('match', text, { team: this.team })) return this.drawHint();
      sound.ui('click');
      this.input.value = '';
      this.close();
    });
    // The game's own keys never see what is typed here.
    this.input.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') this.close();
      if (e.key === 'Tab') {
        e.preventDefault();
        if (this.hasTeam) this.turn();
      }
      e.stopPropagation();
    });
    this.input.addEventListener('blur', () => this.close());
  }

  /** To the team, or to everybody. */
  private turn(): void {
    this.team = !this.team;
    this.drawTo();
  }
  private drawTo(): void {
    this.tag.textContent = this.team ? 'TEAM' : 'ALL';
    this.tag.className = `dto ${this.team ? 'team' : 'all'}`;
    this.input.placeholder = this.bot || lobby.connected ? `Message to ${this.hasTeam ? (this.team ? 'your team' : 'everybody') : this.to()}` : 'Not connected to the chat right now';
  }
  show(): void {
    if (this.open || (!this.bot && !account.user) || (this.bot && !settings.s.botChat)) return;
    this.open = true;
    this.form.hidden = false;
    this.el.classList.add('open');
    this.drawTo();
    this.drawHint();
    this.input.focus({ preventScroll: true });
    this.onOpen(true);
  }

  /** The bot says something on its own. */
  line(text: string): void {
    if (this.bot && settings.s.botChat) this.add(this.bot.who(), text, false, true);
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
    const wait = this.bot ? 0 : Math.ceil((social.slowUntil - Date.now()) / 1000);
    if (wait > 0) {
      this.hint.append(`Too many messages. Wait ${wait} s.`);
      this.later(() => this.open && this.drawHint(), 500);
    } else this.hint.append(kbd('Enter'), ' sends, or closes when empty', ...(this.hasTeam ? [' ', kbd('Tab'), ' team or everybody'] : []));
  }
  private later(f: () => void, ms: number): void {
    const t = setTimeout(() => {
      this.timers.delete(t);
      f();
    }, ms);
    this.timers.add(t);
  }

  private add(from: Person, text: string, mine: boolean, quiet = false, team = false): void {
    const row = h('div', { class: `dmsg${mine ? ' byme' : ''}` }, headImg(from.skin, 0, 'hh'), h('span', { class: 'dtx' }, team ? h('i', { class: 'dto team' }, 'TEAM') : null, nameEl(from), this.bot && !mine ? botTag() : null, h('span', null, text)));
    this.list.append(row);
    while (this.list.children.length > KEPT) this.list.firstElementChild!.remove();
    // Only the newest few stand over the game; the rest come back while the line is open.
    [...this.list.children].slice(0, -SHOWN).forEach((r) => r.classList.add('old'));
    this.list.scrollTop = this.list.scrollHeight;
    if (!mine && !quiet) sound.ui('toggle');
    this.later(() => row.classList.add('old'), STAY);
  }

  dispose(): void {
    for (const f of this.off) f();
    for (const t of this.timers) clearTimeout(t);
    this.open = false;
    this.el.remove();
  }
}
