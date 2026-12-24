/**
 * After a team fight or last one standing (spec sections 13, 20, 21): the banner, the MVP in a spotlight with the formula
 * written out, everybody's numbers in one table, then Rematch, Queue again and Main menu, the quick reactions and the
 * chat. A rematch starts when everybody who is still here agrees, or 12 s after the first press; bots take the places of
 * those who left. With bots only it starts at once.
 */
import { h, btn, clear, botTag, disable, fmtTime, head, icon, item, kbd } from '../core/dom.ts';
import { nav, type Ctx } from '../core/ui.ts';
import { account } from '../core/account.ts';
import { settings } from '../core/settings.ts';
import { sound } from '../core/sound.ts';
import { lobby } from '../net/lobby.ts';
import { queue } from '../net/queue.ts';
import { social } from '../net/social.ts';
import { heldMatch, holdMatch, type Who } from '../game/hosts.ts';
import { characterView, showMenuWorld } from '../game/menu-scene.ts';
import { engine } from '../game/engine.ts';
import { mapInfo } from '../game/map-info.ts';
import { KIT_ART } from '../game/kit-art.ts';
import { gearOf } from '../../../shared/src/cosmetics/gear.ts';
import { KITS } from '../../../shared/src/config/game.ts';
import { teamName } from '../game/teams.ts';
import { MODES, MVP, isTeam, mvpPoints, type ModeId } from '../../../shared/src/config/modes.ts';
import { REACTIONS, REACTION_GAP_MS, countsFor } from '../../../shared/src/social/social.ts';
import type { MatchResult } from '../../../shared/src/net/protocol.ts';
import { ROSTER } from '../../../shared/src/bot/roster.ts';
import { chatView } from './chat.ts';
import { openPerson } from './people.ts';
import { rewardsPanel } from './unlock-show.ts';
import { gainCard, rankBox, rankUp, watchGains } from './gains.ts';
import type { ResultData } from './game.ts';

export interface CrowdNumbers { who: Who[]; sides: number[]; mode: ModeId; score: number[]; stats: MatchResult['stats']; winner: number; me: number; places?: number[] }

/** Who did the most, by points. */
export function mvpOf(d: CrowdNumbers): number {
  return d.stats.reduce((best, s, i) => (mvpPoints(s) > mvpPoints(d.stats[best]!) ? i : best), 0);
}

/** Everybody's numbers, one side after the other, the most points first. */
export function crowdTable(d: CrowdNumbers): HTMLElement {
  const team = isTeam(d.mode), best = mvpOf(d), mine = d.sides[d.me], first = team ? (mine ?? 0) : -1, goal = MODES[d.mode].goal;
  // With flags and beds the best team stands first; otherwise mine.
  const place = (i: number) => (d.places?.[d.sides[i]!] ?? (d.sides[i] === d.winner ? 0 : 1)) * 10 + d.sides[i]!;
  const list = d.who.map((_, i) => i).sort((a, b) => (goal ? place(a) - place(b) : team ? Number(d.sides[a] !== first) - Number(d.sides[b] !== first) : d.score[d.sides[b]!]! - d.score[d.sides[a]!]!) || mvpPoints(d.stats[b]!) - mvpPoints(d.stats[a]!));
  const num = (n: number | undefined) => h('td', { class: 'num' }, String(n ?? 0));
  const row = (i: number, k: number) => {
    const w = d.who[i]!, s = d.stats[i]!, top = goal && k > 0 && d.sides[list[k - 1]!] !== d.sides[i];
    const name = h(w.bot || !w.username || i === d.me ? 'span' : 'button', { class: 'ctn', type: 'button' }, head(w.skin, 26), h('b', null, w.nick), w.bot ? botTag() : null, i === best ? h('em', { class: 'mvpt' }, 'MVP') : null);
    if (name instanceof HTMLButtonElement) name.addEventListener('click', () => { sound.ui('click'); openPerson({ username: w.username, nick: w.nick, skin: w.skin, gear: w.gear }); });
    if (goal) return h('tr', { class: `${i === d.me ? 'you ' : ''}t${d.sides[i]}${top ? ' top' : ''}` }, h('td', null, name), num(goal === 'flag' ? s.caps : s.beds), num(goal === 'flag' ? s.returns : s.finals), num(s.kills), num(s.deaths), num(s.assists), h('td', { class: 'num' }, s.damageDealt.toFixed(0)), h('td', { class: 'num pts' }, String(mvpPoints(s))));
    return h('tr', { class: `${i === d.me ? 'you ' : ''}${team ? `s${d.sides[i] === first ? 0 : 1}` : d.sides[i] === d.winner ? 'won' : ''}` }, h('td', null, name),
      team ? null : h('td', { class: 'num' }, String(d.score[d.sides[i]!])), h('td', { class: 'num' }, String(s.kills ?? 0)), h('td', { class: 'num' }, String(s.deaths ?? 0)), team ? h('td', { class: 'num' }, String(s.assists ?? 0)) : null,
      h('td', { class: 'num' }, s.damageDealt.toFixed(0)), h('td', { class: 'num' }, `${s.swings ? Math.round((s.hits / s.swings) * 100) : 0}%`), h('td', { class: 'num pts' }, String(mvpPoints(s))));
  };
  const th = (t: string, full = t) => h('th', { title: full }, t);
  const heads = goal === 'flag' ? [th('Flags', 'Flags brought home'), th('Returns', 'Own flag brought back')] : [th('Beds', 'Beds broken'), th('Last KOs', 'Knocked out for good')];
  if (goal) return h('div', { class: `ctable goal${d.who.length > 8 ? ' many' : ''}` }, h('table', null, h('thead', null, h('tr', null, th('Player'), ...heads, th('KOs', 'Knockouts'), th('Out', 'Times knocked out'), th('Assists', 'Helped with a knockout'), th('Damage', 'Damage dealt'), th('Points'))), h('tbody', null, ...list.map(row))));
  return h('div', { class: 'ctable' }, h('table', null, h('thead', null, h('tr', null, th('Player'), team ? null : th('Rounds', 'Rounds won'), th('KOs', 'Knockouts'), th('Out', 'Times knocked out'), team ? th('Assists', 'Helped with a knockout') : null, th('Damage', 'Damage dealt'), th('Accuracy'), th('Points'))),
    h('tbody', null, ...list.map(row))));
}

/** The formula with this player's numbers in it (section 21: "based on a visible formula"). */
function formula(s: MatchResult['stats'][number]): HTMLElement {
  const part = (n: number, what: string, each: number) => h('span', null, h('b', { class: 'num' }, String(Math.round(n * each))), ` ${what}`);
  return h('div', { class: 'mvpf' }, part(s.damageDealt, 'damage', MVP.damage), ' + ', part(s.kills ?? 0, `for ${s.kills ?? 0} knockout${s.kills === 1 ? '' : 's'}`, MVP.kill), ...(s.assists ? [' + ', part(s.assists, `for ${s.assists} assist${s.assists === 1 ? '' : 's'}`, MVP.assist)] : []),
    ...([['caps', 'flag', MVP.cap], ['returns', 'return', MVP.ret], ['beds', 'bed', MVP.bed], ['finals', 'last knockout', MVP.final]] as const).flatMap(([k, what, each]) => (s[k] ? [' + ', part(s[k]!, `for ${s[k]} ${what}${s[k] === 1 ? '' : 's'}`, each)] : [])));
}

export function renderCrowdResult(ctx: Ctx, d: ResultData): void {
  void showMenuWorld();
  if (engine.renderer) engine.showWorld = true;
  const { mode, sides } = d.table!, M = MODES[mode], team = isTeam(mode), me = d.me, won = d.winner === sides[me], online = d.kind === 'online' ? heldMatch() : null;
  const nums: CrowdNumbers = { who: d.who, sides, mode, score: d.score, stats: d.stats, winner: d.winner, me, ...(d.places ? { places: d.places } : {}) }, best = mvpOf(nums);
  const goal = M.goal, teams = Math.max(...sides) + 1, myPlace = d.places?.[sides[me]!] ?? 0, nth = (n: number) => `${n}${['', 'st', 'nd', 'rd'][n] ?? 'th'}`;
  const other = Math.max(...d.score.filter((_, i) => i !== sides[me])), winner = d.who[sides.indexOf(d.winner)];
  // Rounds first, then points.
  const rank = (i: number) => d.score[sides[i]!]! * 1e5 + mvpPoints(d.stats[i]!), place = team ? 0 : 1 + d.who.filter((_, i) => rank(i) > rank(me)).length;

  const rankd = d.ranked && account.user ? rankBox(d.kit, true, d.who[me]!.t) : null, gains = account.user && d.kind !== 'training' && !d.modded ? gainCard() : null;
  const banner = h('div', { class: `rbanner ${won ? 'win' : 'lose'}` }, h('img', { class: 'ico l', src: `/assets/ui/${won ? 'trophy' : 'swords'}.png`, alt: '' }),
    h('div', null, h('div', { class: 'sub' }, goal === 'bed' ? icon('bed', 's') : item(KIT_ART[d.kit]), `${M.name}${goal === 'bed' ? '' : `, ${KITS[d.kit].name}`} on ${mapInfo(d.map).name}`), h('div', { class: 'big' }, won ? 'VICTORY' : d.winner < 0 && !d.early ? 'DRAW' : 'DEFEAT'),
      goal && !won ? h('div', { class: 'small', style: 'color:#ffd0d2' }, d.early ? `You left before it was over: ${nth(myPlace)} of ${teams}.` : d.winner < 0 ? 'Nobody did more than the other.' : `${teamName(d.winner)} won.${teams > 2 ? ` Your team came ${nth(myPlace)} of ${teams}.` : ''}`) : null,
      !team && !won && winner ? h('div', { class: 'small', style: 'color:#ffd0d2' }, `${winner.nick} won. You came ${place}${['', 'st', 'nd', 'rd'][place] ?? 'th'} of ${d.who.length}.`) : null),
    goal === 'bed' ? h('div', { class: 'rplace' }, ...Array.from({ length: teams }, (_, s) => s).sort((a, b) => (d.places?.[a] || 9) - (d.places?.[b] || 9)).map((s) => h('span', { class: `rpl t${s}${s === sides[me] ? ' me' : ''}` }, h('i', { class: 'num' }, String(d.places?.[s] || '-')), teamName(s)))) :
    h('div', { class: 'rscore' }, h('div', { class: 'score' }, h('span', { class: 'n' }, String(d.score[sides[me]!])), h('span', { class: 'dim n', style: 'font-size:24px' }, '-'), h('span', { class: 'n', style: 'color:var(--text-2)' }, String(other)))),
    rankd ? rankd.el : d.modded ? h('div', { class: 'rnote' }, icon('hammer', 's'), h('span', { class: 'small' }, 'Owner tools were used', h('br'), h('span', { class: 'dim' }, "Counts for nobody's record")))
      : d.rules && !countsFor(d.rules, mode) ? h('div', { class: 'rnote' }, icon('gear', 's'), h('span', { class: 'small' }, 'Own rules', h('br'), h('span', { class: 'dim' }, "Counts for nobody's record")))
        : d.who.some((w) => w.bot) ? h('div', { class: 'rnote' }, botTag(), h('span', { class: 'small' }, 'Matches with bots never change ranked tiers')) : null);

  // ------------------------------------------------------------------ the MVP
  const star = d.who[best]!, s = d.stats[best]!, stage = h('div', { class: 'mvpstage', role: 'img', 'aria-label': `${star.nick}, the MVP` });
  const mvp = h('div', { class: `card mvp hc-gold${best === me ? ' mine' : ''}` }, h('div', { class: 'ph' }, h('span', { class: 'itile' }, icon('crown')), h('h3', null, 'MVP'), h('span', { class: 'meta num' }, `${mvpPoints(s)} points`)),
    stage, h('div', { class: 'mvpn' }, h('b', null, best === me ? `${star.nick} (you)` : star.nick), star.bot ? botTag() : null), formula(s), h('div', { class: 'tiny dim' }, `Points: damage dealt, ${MVP.kill} for each knockout, ${MVP.assist} for each assist${goal === 'flag' ? `, ${MVP.cap} for a flag brought home, ${MVP.ret} for bringing your own back` : goal ? `, ${MVP.bed} for a bed, ${MVP.final} more for a last knockout` : ''}.`));
  const view = characterView(stage, star.skin, { yaw: 18, plinth: true });
  const g = gearOf(star.gear);
  view?.model.setGear(star.gear);
  const pose = setTimeout(() => view?.act(g.pose, 'pose'), 500), again = setInterval(() => view?.act(g.pose, 'pose'), 6500);
  ctx.cleanup(() => { clearTimeout(pose); clearInterval(again); view?.dispose(); });

  // ------------------------------------------------------------------ rounds
  const rounds = goal ? null : h('div', { class: 'crounds' }, ...d.rounds.map((r, i) => {
    const mineW = r.winner === sides[me], w = r.winner < 0 ? 'Draw' : mineW ? (team ? 'Your team' : 'You') : team ? 'Their team' : d.who[sides.indexOf(r.winner)]?.nick ?? '';
    return h('span', { class: `crd ${r.winner < 0 ? '' : mineW ? 'w' : 'l'}`, title: `Round ${i + 1}: ${w}, ${fmtTime(r.secs)}` }, h('i', null, String(i + 1)), h('b', null, w), h('span', null, fmtTime(r.secs)));
  }));

  // ------------------------------------------------------------------ what next
  const remLabel = h('span', { class: 'pill rstate' });
  const rem = h('button', { class: 'btn primary rem', type: 'button' }, h('img', { class: 'ico', src: '/assets/ui/swords.png', alt: '' }), h('span', null, 'Rematch'), remLabel, kbd('R'));
  let firstVote = 0, leftForGame = false;
  /** People other than me who are still here. */
  const others = () => (online ? online.who.flatMap((w, i) => (i !== online.me && !w.bot && w.connected ? [i] : [])) : []);
  const solo = () => nav.replace('game', { mode: 'bot', crowd: mode, level: d.level ?? settings.s.botLevel, kit: d.kit, map: d.next ?? d.map, size: d.who.length, ...(goal ? { shape: { teams, per: Math.round(d.who.length / teams) } } : {}), bots: d.who.slice(1).map((w) => ROSTER.find((b) => b.name === w.nick)?.id ?? ''), ...(d.rules ? { rules: d.rules } : {}) });
  const drawRem = () => {
    clear(remLabel);
    if (!online || !online.connected || !others().length) return void remLabel.append(d.kind === 'online' ? 'With bots: the others have left' : 'Same bots');
    const ready = others().filter((i) => online.votes[i]), mine = online.votes[online.me];
    if (ready.length || mine) firstVote ||= Date.now();
    const left = firstVote ? Math.max(0, Math.ceil((firstVote + 12_000 - Date.now()) / 1000)) : 0;
    if (ready.length) remLabel.append(...ready.slice(0, 5).map((i) => head(online.who[i]!.skin, 22)), mine ? ` Starts in ${left} s` : ` in, ${left} s left`);
    else remLabel.append(mine ? `Waiting for the others, ${left} s` : 'Bots take the places of those who leave');
    if (mine) disable(rem, 'You are in');
  };
  const doRematch = () => {
    sound.ui('click');
    if (online?.connected && others().length) return online.rematch();
    holdMatch(null);
    leftForGame = true;
    solo();
  };
  rem.addEventListener('click', doRematch);
  drawRem();
  const beat = setInterval(drawRem, 500);
  ctx.cleanup(() => clearInterval(beat));
  if (online) {
    online.onInfo = (m) => {
      if (ctx.gone) return;
      if (m.kind === 'rematch' && m.next) {
        leftForGame = true;
        const table = { mode, sides: [...sides] };
        holdMatch(null);
        nav.replace('game', { mode: 'online', matchId: m.next, region: d.region ?? '', kit: d.kit, map: d.map, table, players: online.who, you: me, ...(d.ranked && online.who.every((w) => !w.bot) ? { ranked: true } : {}), ...(d.rules ? { rules: d.rules, code: d.code ?? '' } : {}) });
        return;
      }
      drawRem();
    };
    online.onChange = () => !ctx.gone && drawRem();
  }
  const more = btn('Queue again', { onClick: () => { queue.start(); nav.reset('home'); } });
  if (!account.user) disable(more, 'Log in to play people online.');
  else if (!lobby.connected) disable(more, "Can't reach the game server right now.");
  const lob = d.code && social.room?.code === d.code ? btn('Back to the lobby', { cls: 'primary', icon: 'door', key: 'Enter', onClick: () => nav.reset('room') }) : null;
  const menu = btn('Main menu', { onClick: () => nav.reset(account.user ? 'home' : 'login') });

  // ------------------------------------------------------------------ talking
  let talk: HTMLElement | null = null;
  if (online && others().length) {
    const chat = chatView('match'), quick = h('div', { class: 'rquick', role: 'group', 'aria-label': 'Quick reactions' }), said = h('span', { class: 'meta' });
    ctx.cleanup(() => chat.stop());
    let last = 0, clearSaid: ReturnType<typeof setTimeout> | null = null;
    const show = (nick: string, text: string) => {
      said.textContent = `${nick}: ${text}`;
      if (clearSaid) clearTimeout(clearSaid);
      clearSaid = setTimeout(() => (said.textContent = ''), 4000);
      sound.ui('toggle');
    };
    for (const r of REACTIONS) {
      const b = h('button', { class: 'chipbtn', type: 'button', 'data-react': r.id }, icon(r.icon, 's'), h('span', null, r.text));
      b.addEventListener('click', () => {
        if (performance.now() - last < REACTION_GAP_MS) return;
        last = performance.now();
        online.react(r.id);
        show('You', r.text);
      });
      quick.append(b);
    }
    online.onReact = (p, id) => {
      const r = REACTIONS.find((x) => x.id === id), w = online.who[p];
      if (r && w && settings.s.duelReact && !social.muted(w.username)) show(w.nick, r.text);
    };
    talk = h('div', { class: 'card hc-teal rtalk' }, h('div', { class: 'ph' }, h('span', { class: 'itile sm' }, icon('chat')), h('h3', { style: 'font-size:15px' }, 'Chat'), said), quick, chat.el);
  }
  const rewards = account.user && d.kind !== 'training' ? rewardsPanel(d.before) : null;
  if (rewards) {
    ctx.cleanup(account.on(() => !ctx.gone && rewards.update()));
    const t = [900, 2600].map((ms) => setTimeout(() => !ctx.gone && void account.refresh(), ms));
    ctx.cleanup(() => t.forEach(clearTimeout));
  }

  if (gains) ctx.cleanup(watchGains(d.matchId, () => ctx.gone, (g) => {
    gains.show(g);
    if (g.rank) rankd?.show(g.rank);
    void account.refresh().then(() => !ctx.gone && rewards?.update(g.items));
    if (g.rank?.peak) setTimeout(() => !ctx.gone && rankUp(g.rank!), 700);
  }, () => gains.none('The server has not counted it yet. It shows in your profile in a moment.')));
  ctx.root.append(h('div', { class: 'rwrap' }, h('div', { class: 'res cres' }, banner, mvp,
    h('div', { class: 'col', style: 'gap:12px;min-width:0' }, h('div', { class: 'card cnums' }, h('div', { class: 'ph hc-blue' }, h('span', { class: 'itile' }, icon('bars')), h('h3', null, goal && teams > 2 ? 'All teams' : team ? 'Both teams' : 'Everybody'), h('span', { class: 'meta' }, `${fmtTime(d.durationS)} in all`)), crowdTable(nums), rounds), gains?.el ?? null),
    h('div', { class: 'actions' }, h('div', { class: 'forge', style: 'flex:1;min-width:280px' }, rem), lob ?? more, menu),
    talk ? h('div', { class: 'rbelow' }, talk, rewards?.el ?? null) : rewards?.el ?? null)));
  ctx.cleanup(() => {
    if (!leftForGame) holdMatch(null);
    if (d.kind === 'online' && !leftForGame && queue.state === 'idle') lobby.state('menu');
  });
  ctx.root.dataset['rem'] = '1';
  (ctx.root as HTMLElement & { _rem?: () => void })._rem = doRematch;
}
