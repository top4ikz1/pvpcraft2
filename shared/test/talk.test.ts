import { describe, expect, it } from 'vitest';
import { HONEST, ROSTER } from '../src/bot/roster.ts';
import { BotTalk } from '../src/bot/talk.ts';

describe('writing to a bot (section 34)', () => {
  it('never pretends to be a person, however it is asked', () => {
    const asked = ['are you a person?', 'r u human', 'ARE YOU REAL', 'is this a bot', 'ur a bot', 'bot?', 'who are you', 'how old are you', 'are u a girl', 'where do you live', 'hi are you an AI', 'are you a robot or a human?', 'gg are you real'];
    for (const b of [null, ...ROSTER]) for (const q of asked) expect(new BotTalk(b).answer(q), q).toBe(HONEST);
  });
  it('answers hello in its own words, thanks you for a gg, gives a tip, and does not repeat itself', () => {
    const maple = ROSTER.find((b) => b.id === 'maple')!, t = new BotTalk(maple);
    expect(maple.lines.hello).toContain(t.answer('hello!'));
    expect(t.answer('gg')).toMatch(/Thanks|Good game|Nice/);
    expect(new Set(['help', 'tip', 'how do I win', 'teach me'].map((q) => t.answer(q))).size).toBe(4);
    expect(new Set(['pizza', 'lol', 'asdf', 'blue', '...'].map((q) => t.answer(q))).size).toBe(5);
  });
  it('never asks anyone to stay or play more', () => {
    const t = new BotTalk(ROSTER[0]!);
    for (const q of ['bye', 'i have to go', 'last game', 'im leaving', 'one more', 'no', 'gg', 'tip', 'hi']) for (let i = 0; i < 6; i++) expect(t.answer(q)).not.toMatch(/(stay|one more|again\?|do ?n.t go|come back|keep playing|rematch)/i);
  });
});
