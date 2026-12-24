/** Starting today's event, the boss of the week and the bot ladder, from Events or from a result (spec section 34). */
import { nav, toast } from '../core/ui.ts';
import { settings } from '../core/settings.ts';
import { sound } from '../core/sound.ts';
import { social } from '../net/social.ts';
import { lobby } from '../net/lobby.ts';
import { queue } from '../net/queue.ts';
import { LADDER, bossAt, eventAt, eventRules } from '../../../shared/src/progress/events.ts';
import { NORMAL_RULES } from '../../../shared/src/social/rules.ts';

const go = (p: Record<string, unknown>, again = false): void => {
  sound.ui('click');
  queue.cancel();
  if (again) nav.replace('game', { mode: 'bot', ...p });
  else nav.go('game', { mode: 'bot', ...p });
};
export function startEvent(again = false): void {
  const e = eventAt(Date.now());
  go({ special: { kind: 'daily', id: e.id }, level: settings.s.botLevel, kit: e.kit, map: e.map, rules: eventRules(e) }, again);
}
export function startBoss(again = false): void {
  const b = bossAt(Date.now());
  go({ special: { kind: 'boss', id: b.id }, level: b.level, kit: b.yours, map: b.map, rules: { ...NORMAL_RULES, firstTo: 1, own: b.own } }, again);
}
/** Rung 1 to 12: the bot on it, with its own kit and arena. */
export function startRung(rung: number, again = false): void {
  const b = LADDER[rung - 1];
  if (b) go({ special: { kind: 'ladder', rung }, bot: b.id, level: b.level, kit: b.kit, map: b.map }, again);
}
/** A custom lobby with the rules of today's event, to play it with people. */
export function eventLobby(): void {
  const e = eventAt(Date.now());
  sound.ui('click');
  if (!lobby.connected) return toast("Can't reach the game server. You can still play the event against a bot.", 'bad');
  if (social.room) return toast('Leave the lobby you are in first.', 'info');
  social.roomDo('create', { open: true, setup: { kit: e.kit, map: e.map, rules: eventRules(e) } });
}
