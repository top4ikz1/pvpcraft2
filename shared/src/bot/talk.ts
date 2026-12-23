/**
 * What a bot writes back when you write to it in a bot duel (spec section 34: "Bots never pretend to be human if asked,
 * and never pressure anyone to keep playing"). A bot knows very few words, says so, and any question about what it is
 * gets HONEST, however it is put. Nothing typed to a bot leaves the player's own page.
 */
import { HONEST, LinePicker, type NamedBot } from './roster.ts';

/** Anything about being a person or a machine. Too many matches are fine: the answer is always true. */
const WHAT_ARE_YOU = /\b(bots?|robots?|humans?|persons?|people|real|fake|a\.?i|npc|computers?|machines?|programs?|chatgpt|alive|living|irl|kid|(a|an) (guy|girl|boy|man|woman|player)|(old|age) (are|r)|how old|where .*(live|from)|who (are|r) (you|u))\b/i;
const HELLO = /^\W*(hi+|hey+|hello+|hallo|yo+|sup|howdy|good (morning|evening|day))\b/i;
const GG = /\b(gg+|g+g wp|good (game|fight|match|job)|well played|wp|nice (one|hit|shot|combo)|ez)\b/i;
const HOW = /\b(how|help|tips?|teach|learn|improve|better)\b/i;

const FEW = ['I only know a few words, but I like the company.', 'My words run out fast. My sword does not.', 'No idea what that means. I am only a bot.', 'I will let my next hit answer that.', 'I understand "hi", "gg" and "tip". That is about it.'];
const TIPS = ['Wait until your attack is charged, then swing.', 'Sprint into your first hit: it pushes further.', 'Hit while you fall and it counts as a critical.', 'Step back right after your hit, then come in again.'];
const THANKS = ['Thanks! You too.', 'Good game to you as well.', 'Nice of you to say.'];

export class BotTalk {
  private lines: LinePicker | null;
  private used: Record<string, number[]> = {};
  constructor(bot: NamedBot | null, private readonly random: () => number = Math.random) {
    this.lines = bot ? new LinePicker(bot, random) : null;
  }
  answer(text: string): string {
    if (WHAT_ARE_YOU.test(text)) return HONEST;
    if (HOW.test(text)) return this.one('tips', TIPS);
    if (GG.test(text)) return this.one('thanks', THANKS);
    if (HELLO.test(text)) return this.lines?.pick('hello', 0, 1, true) ?? 'Hello! Good luck.';
    return this.one('few', FEW);
  }
  /** One of them, and none twice before all were used. */
  private one(key: string, all: string[]): string {
    let left = this.used[key] ?? [];
    if (!left.length) left = all.map((_, i) => i);
    const i = left.splice(Math.floor(this.random() * left.length), 1)[0]!;
    this.used[key] = left;
    return all[i]!;
  }
}
