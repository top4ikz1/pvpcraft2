/**
 * After the match (sections 13, 20, C8): the result banner and score, the rounds, damage dealt and taken, accuracy,
 * longest combo, critical and sprint hits, one useful tip, then a large Rematch button (R), Queue again and Main
 * menu. An online rematch needs both players; the next fight starts within seconds of the second vote.
 */
import { h, btn, clear, botTag, head, icon, kbd, fmtTime, disable, item } from '../core/dom.ts';
import { register, nav } from '../core/ui.ts';
import { account } from '../core/account.ts';
import { sound } from '../core/sound.ts';
import { queue } from '../net/queue.ts';
import { lobby } from '../net/lobby.ts';
import { heldMatch, holdMatch } from '../game/hosts.ts';
import { showMenuWorld } from '../game/menu-scene.ts';
import { engine } from '../game/engine.ts';
import { mapInfo } from '../game/map-info.ts';
import { KIT_ART } from '../game/kit-art.ts';
import { BOT_LEVELS, KITS, weaponStats } from '../../../shared/src/config/game.ts';
import type { ResultData } from './game.ts';
import { botById, coachTip } from '../../../shared/src/bot/roster.ts';
import { LADDER, bossById } from '../../../shared/src/progress/events.ts';
import { settings } from '../core/settings.ts';
import { countUp, menusMove } from '../core/count.ts';
import { rewardsPanel } from './unlock-show.ts';
import { startRung } from './challenges.ts';
import { gainCard, rankBox, rankUp, watchGains } from './gains.ts';
import { rankedTag, tierTag } from '../game/tier-art.ts';
import { tierFor } from '../../../shared/src/progress/ranks.ts';
import { skinButton } from './skin-report.ts';
import { social } from '../net/social.ts';
import { chatView } from './chat.ts';
import { openPerson, reportBox } from './people.ts';
import { ruleWords } from './duel-setup.ts';
import { renderCrowdResult } from './crowd-result.ts';
import { REACTIONS, REACTION_GAP_MS, countsFor, type Person } from '../../../shared/src/social/social.ts';

/** One tip from the numbers (section 13: "one useful tip"). */
function tipFor(d: ResultData): string {
  const s = d.stats[d.me]!, o = d.stats[1 - d.me]!;
  const acc = s.swings ? s.hits / s.swings : 0;
  const kit = KITS[d.kit];
  const main = kit.hotbar[0]?.[0];
  const w = main ? weaponStats(main) : null;
  const shield = kit.offhand?.[0] === 'shield';
  if (d.forfeit && d.winner === d.me) return 'Your opponent left, so the win is yours. Press Queue again for your next duel.';
  if (d.forfeit) return 'Leaving during a duel gives your opponent the win. Leaving between matches costs nothing.';
  if (s.swings >= 8 && acc < 0.4) return `You landed ${s.hits} of ${s.swings} swings. Wait until your attack charge is full: early swings do a fraction of the damage.`;
  if (s.crits === 0 && s.hits >= 6) return 'No critical hits this time. Jump, and swing while falling with a full charge, for 1.5x damage.';
  if (s.sprintHits < 2 && s.hits >= 6) return 'Sprint into your hits: a fully charged sprinting hit knocks the opponent back much further.';
  if (o.longestCombo >= 4) return `They hit you ${o.longestCombo} times in a row once. Strafe sideways after taking a hit to break their rhythm.`;
  if (shield && s.blocked === 0 && s.damageTaken > 15) return 'Your shield blocked nothing. Hold right mouse to raise it when they swing; an axe hit knocks it down for a few seconds.';
  if (s.damageTaken > s.damageDealt * 1.3) return 'You took more damage than you dealt. Step back while your weapon charges, then step in to hit.';
  if (d.winner === d.me && d.kind === 'online') return 'Clean win. Press Queue again for your next duel.';
  if (d.winner === d.me && (d.level ?? 0) >= BOT_LEVELS.length - 1) return 'You beat the hardest bot. Queue for a player next.';
  if (d.winner === d.me) return 'Clean win. Try the next bot level, or queue for a player.';
  return `Keep your crosshair on their chest while you strafe: the ${w ? w.name.toLowerCase() : 'weapon'} reaches ${w ? w.reach : 3} blocks.`;
}

const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

const disabledBtn = (label: string, ico: string, why: string): HTMLButtonElement => {
  const b = btn(label, { cls: 'sm', icon: ico });
  disable(b, why);
  return b;
};

register({
  id: 'result', title: 'Result', layout: 'full',
  render(ctx) {
    const d = ctx.params['data'] as ResultData | undefined;
    if (!d) {
      nav.reset(account.user ? 'home' : 'login');
      return;
    }
    if (d.table) return renderCrowdResult(ctx, d);
    void showMenuWorld();
    if (engine.renderer) engine.showWorld = true;
    const me = d.me, opp = 1 - me;
    const won = d.winner === me;
    const online = d.kind === 'online' ? heldMatch() : null;
    const s = d.stats[me]!;
    const acc = s.swings ? Math.round((s.hits / s.swings) * 100) : 0;
    const boss = d.special?.kind === 'boss' ? bossById(d.special.id) : null, bot = d.kind !== 'online' ? boss ?? botById(d.botId) : null;
    const modeText = d.special ? (d.special.kind === 'daily' ? "today's event" : boss ? 'boss of the week' : `bot ladder, rung ${d.special.rung}`) : d.rules && d.kind === 'online' ? (d.code ? 'custom lobby' : 'challenge') : d.kind === 'online' ? (d.ranked ? 'ranked' : 'Quick Duel') : d.kind === 'warmup' ? 'Warm-up' : `${BOT_LEVELS[d.level ?? 1]!.name} bot${d.rules ? ', own rules' : ''}`;
    const record = bot ? settings.s.botRecord[bot.id] : undefined;

    // What it gave: the tier in the banner, the rest in a card under the numbers.
    const pays = !!account.user && d.kind !== 'training' && d.kind !== 'warmup' && !d.modded;
    const rank = d.ranked && account.user ? rankBox(d.kit, false, d.who[me]!.t) : null, gains = pays ? gainCard() : null;
    const banner = h('div', { class: `rbanner ${won ? 'win' : 'lose'}` },
      h('img', { class: 'ico l', src: `/assets/ui/${won ? 'trophy' : 'swords'}.png`, alt: '' }),
      h('div', null, h('div', { class: 'sub' }, item(KIT_ART[d.kit]), `${KITS[d.kit].name} on ${mapInfo(d.map).name}, ${modeText}`), h('div', { class: 'big' }, won ? 'VICTORY' : 'DEFEAT'),
        d.forfeit ? h('div', { class: 'small', style: 'color:#ffd0d2' }, won ? 'Your opponent left the match.' : 'You left the match.') : null),
      h('div', { class: 'rscore' }, h('div', { class: 'score' }, head(d.who[me]!.skin, 44), h('span', { class: 'n' }, String(d.score[me])), h('span', { class: 'dim n', style: 'font-size:24px' }, '-'),
        h('span', { class: 'n', style: 'color:var(--text-2)' }, String(d.score[opp])), head(d.who[opp]!.skin, 44))),
      rank ? rank.el : d.modded ? h('div', { class: 'rnote' }, icon('hammer', 's'), h('span', { class: 'small' }, 'Owner tools were used', h('br'), h('span', { class: 'dim' }, "Counts for nobody's record")))
        : d.kind !== 'online' ? h('div', { class: 'rnote' }, botTag(), h('span', { class: 'small' }, 'Bot duels never change ranked tiers'))
          : d.rules && ruleWords(d.rules).length ? h('div', { class: 'rnote' }, icon('gear', 's'), h('span', { class: 'small' }, cap(ruleWords(d.rules).map((w) => w.toLowerCase()).join(', ')), h('br'),
            h('span', { class: 'dim' }, countsFor(d.rules) ? 'Counts for your record' : "Counts for nobody's record"))) : null);

    const rounds = h('div', { class: 'rounds' });
    d.rounds.forEach((r, i) => {
      const w = r.winner === me;
      rounds.append(h('div', { class: `rd ${w ? 'w' : 'l'}` }, h('span', { class: 'wl' }, w ? 'W' : 'L'), h('span', null, `Round ${i + 1}`),
        h('span', { class: 'hp' }, h('img', { src: '/assets/ui/heart.png', alt: '' }), w ? `${Math.ceil(r.hpLeft)} left` : '0'), h('span', { class: 'tm' }, fmtTime(r.secs))));
    });
    const them: Person = { username: d.who[opp]!.username, nick: d.who[opp]!.nick, skin: d.who[opp]!.skin };
    const person = d.kind === 'online' && !!them.username && !!account.user;
    /** Add friend, and what else you may want to do about this player. */
    const pal = h('div', { class: 'rpal' });
    const drawPal = () => {
      clear(pal);
      if (!person || social.blocked(them.username)) return;
      const f = social.friend(them.username), asked = social.list?.outgoing.some((x) => x.username === them.username), asks = social.list?.incoming.some((x) => x.username === them.username);
      pal.append(f ? btn('Player card', { cls: 'sm', icon: 'head', onClick: () => openPerson(them) })
        : asks ? btn('Accept friend', { cls: 'sm good', icon: 'check', onClick: () => void social.act('accept', { username: them.username }) })
          : asked ? disabledBtn('Asked', 'clock', 'You sent a friend request.') : btn('Add friend', { cls: 'sm', icon: 'addfriend', onClick: () => void social.act('request', { username: them.username }) }),
      btn('Report', { cls: 'sm ghost', icon: 'flag', onClick: () => reportBox(them) }));
    };
    drawPal();
    if (person) ctx.cleanup(social.on(() => !ctx.gone && drawPal()));
    // Quick reactions and the duel's chat stay open here until one of the two leaves (sections 21 and 29).
    const spot = banner.querySelector<HTMLElement>('.rscore')!;
    const bubble = (side: 0 | 1, r: (typeof REACTIONS)[number]) => {
      spot.querySelector(`.rbub.s${side}`)?.remove();
      const b = h('span', { class: `rbub s${side}`, role: 'status' }, icon(r.icon, 's'), r.text);
      spot.append(b);
      sound.ui('toggle');
      setTimeout(() => b.remove(), 4000);
    };
    const here = h('span', { class: 'meta' });
    const drawHere = () => {
      const on = online?.who[opp]!.connected !== false;
      here.textContent = on ? `${d.who[opp]!.nick} is here` : `${d.who[opp]!.nick} has left`;
      here.classList.toggle('gone', !on);
    };
    let talk: HTMLElement | null = null;
    if (online && person && !d.forfeit) {
      const view = chatView('match');
      ctx.cleanup(() => view.stop());
      const quick = h('div', { class: 'rquick', role: 'group', 'aria-label': 'Quick reactions' });
      let last = 0;
      for (const r of REACTIONS) {
        const b = h('button', { class: 'chipbtn', type: 'button', 'data-react': r.id }, icon(r.icon, 's'), h('span', null, r.text));
        b.addEventListener('click', () => {
          if (performance.now() - last < REACTION_GAP_MS) return;
          last = performance.now();
          online.react(r.id);
          bubble(0, r);
          quick.classList.add('wait');
          setTimeout(() => quick.classList.remove('wait'), REACTION_GAP_MS);
        });
        quick.append(b);
      }
      drawHere();
      talk = h('div', { class: 'card hc-teal rtalk' }, h('div', { class: 'ph' }, h('span', { class: 'itile sm' }, icon('chat')), h('h3', { style: 'font-size:15px' }, 'Chat'), here), quick, view.el);
    }

    if (!d.rounds.length) rounds.append(h('div', { class: 'muted small' }, 'No rounds were finished.'));

    const left = h('div', { class: `card col ${d.who[opp]!.bot ? 'hc-red' : 'hc-blue'}`, style: 'gap:10px' },
      h('div', { class: 'ph', style: 'margin-bottom:0' }, h('span', { class: 'itile' }, head(d.who[opp]!.skin, 26)), h('h3', null, `VS ${d.who[opp]!.nick.toUpperCase()}`),
        h('span', { class: 'meta' }, d.who[opp]!.bot ? botTag() : [tierFor(d.who[opp]!.t, d.kit) >= 0 ? tierTag(tierFor(d.who[opp]!.t, d.kit)) : null, `@${d.who[opp]!.username}`])),
      h('div', { class: 'ph hc-gold' }, h('span', { class: 'itile sm' }, h('img', { class: 'ico', src: '/assets/ui/clock.png', alt: '' })), h('h3', { style: 'font-size:15px' }, 'Rounds'), h('span', { class: 'meta' }, `${fmtTime(d.durationS)} in all`)),
      rounds,
      record ? h('div', { class: 'tiny muted' }, `Your record against ${bot!.name}: ${record[0]} won, ${record[1]} lost`) : null,
      person ? pal : null,
      d.kind === 'online' ? skinButton(d.who[opp]!.skin, d.who[opp]!.nick) : null);

    const stat = (hc: string, ico: string, k: string, v: string, t: string, isItem = false) => h('div', { class: `card stat hc-${hc}` },
      h('span', { class: 'itile' }, isItem ? item(ico, 'ico') : h('img', { class: 'ico', src: `/assets/ui/${ico}.png`, alt: '' })),
      h('div', null, h('div', { class: 'k' }, k), h('div', { class: 'v num' }, v), h('div', { class: 't' }, t)));
    const stats = h('div', { class: 'stats' },
      stat('red', 'sword', 'Damage dealt', s.damageDealt.toFixed(1), `taken ${s.damageTaken.toFixed(1)}`, true),
      stat('blue', 'target', 'Accuracy', `${acc}%`, `${s.hits} of ${s.swings} swings`),
      stat('orange', 'fire', 'Longest combo', String(s.longestCombo), 'hits in a row'),
      stat('gold', 'bolt', 'Critical hits', String(s.crits), 'falling, 90%+ charge'),
      KITS[d.kit].offhand?.[0] === 'shield' || s.blocked
        ? stat('teal', 'shield', 'Hits blocked', String(s.blocked ?? 0), 'with your shield', true)
        : stat('teal', 'swords', 'Sprint hits', String(s.sprintHits), 'extra knockback'),
      stat('green', 'check', 'Rounds won', String(d.score[me]), `of ${d.score[me]! + d.score[opp]!} played`));

    // A coach bot gives its own tip from what it saw in the fight (section 35); otherwise the usual one (section 13).
    const coach = bot?.style === 'coach' && !d.forfeit ? bot : null;
    const tip = h('div', { class: 'card row', style: 'align-items:flex-start;gap:12px' }, coach ? head(coach.skin, 40) : h('span', { class: 'itile' }, h('img', { class: 'ico', src: '/assets/ui/star.png', alt: '' })),
      h('div', null, h('div', { class: 'h row', style: 'font-size:15px;margin-bottom:2px;gap:6px' }, coach ? `${coach.name}'s tip` : 'One tip', coach ? botTag() : null), h('span', { class: 'muted' }, coach ? coachTip(s, d.stats[opp]!, d.kit) : tipFor(d))));

    // Actions.
    const remLabel = h('span', { class: 'pill rstate' });
    const rem = h('button', { class: 'btn primary rem', type: 'button' }, h('img', { class: 'ico', src: '/assets/ui/swords.png', alt: '' }), h('span', null, 'Rematch'), remLabel, kbd('R'));
    const drawRem = () => {
      clear(remLabel);
      if (d.kind !== 'online') {
        remLabel.append(d.kind === 'warmup' ? 'Same bot' : bot ? bot.name : `${BOT_LEVELS[d.level ?? 1]!.name} bot`);
        return;
      }
      if (!online || !online.connected || online.who[opp]!.connected === false || d.forfeit) {
        remLabel.append('Not available');
        disable(rem, d.forfeit ? 'The match ended early, so there is no rematch.' : 'Your opponent has left.');
        return;
      }
      const [a, b] = [online.votes[me], online.votes[opp]];
      if (b) remLabel.append(head(d.who[opp]!.skin, 22), `${d.who[opp]!.nick} is ready`);
      else if (a) remLabel.append('Waiting for ', d.who[opp]!.nick);
      else remLabel.append('Both players must agree');
      if (a) disable(rem, 'Waiting for your opponent');
    };
    const doRematch = () => {
      sound.ui('click');
      if (d.kind === 'online') {
        online?.rematch();
        return;
      }
      nav.replace('game', { mode: d.kind, level: d.level ?? 1, bot: d.botId, kit: d.kit, map: d.next ?? d.map, ...(d.rules ? { rules: d.rules } : {}), ...(d.special ? { special: d.special } : {}) });
    };
    rem.addEventListener('click', doRematch);
    drawRem();
    if (online) {
      online.onInfo = (m) => {
        if (ctx.gone) return;
        if (m.kind === 'rematch' && m.next) {
          // Both agreed: straight into the new match (C8: next fight within seconds).
          const opponent = { nick: d.who[opp]!.nick, username: d.who[opp]!.username, skin: d.who[opp]!.skin, gear: d.who[opp]!.gear, ...(d.who[opp]!.t ? { t: d.who[opp]!.t } : {}) };
          leftForGame = true;
          holdMatch(null);
          nav.replace('game', { mode: 'online', matchId: m.next, region: d.region ?? '', opponent, kit: d.kit, map: d.map, ...(d.ranked ? { ranked: true } : {}), ...(d.rules ? { rules: d.rules, code: d.code ?? '' } : {}) });
          return;
        }
        drawRem();
        drawHere();
      };
      online.onChange = () => {
        if (ctx.gone) return;
        drawRem();
        drawHere();
      };
      online.onReact = (p, id) => {
        const r = REACTIONS.find((x) => x.id === id);
        if (r && p === opp && settings.s.duelReact && !social.muted(them.username)) bubble(1, r);
      };
    }
    let leftForGame = false;

    const again = d.special ? btn('Back to Events', { icon: 'calendar', onClick: () => { nav.reset('home'); nav.go('events', { tab: 'challenges' }); } }) : btn(d.kind === 'online' || d.kind === 'warmup' ? 'Queue again' : 'Find a player', {
      onClick: () => {
        queue.start();
        nav.reset('home');
        nav.go('play');
      },
    });
    // From a custom lobby you go back to it, with the same people.
    const lob = d.code && social.room?.code === d.code ? btn('Back to the lobby', { cls: 'primary', icon: 'door', key: 'Enter', onClick: () => nav.reset('room') }) : null;
    // Climbed: the next bot of the ladder comes first.
    const up = won && d.special?.kind === 'ladder' ? LADDER[d.special.rung!] : undefined;
    const next = up ? h('button', { class: 'btn primary nextb', type: 'button' }, icon('stairs'), h('span', null, `Next: ${up.name}`), h('span', { class: 'pill rstate' }, head(up.skin, 22), `Rung ${d.special!.rung! + 1}`), kbd('Enter')) : null;
    next?.addEventListener('click', () => startRung(d.special!.rung! + 1, true));
    if (next) { rem.classList.remove('primary'); rem.classList.add('slim'); }
    if (d.special) { /* Events works without other people. */ }
    else if (!account.user) disable(again, 'Log in to play people online.');
    else if (!lobby.connected) disable(again, "Can't reach the game server right now.");
    const menu = btn('Main menu', { onClick: () => nav.reset(account.user ? 'home' : 'login') });

    // New items and goals arrive a moment later, once the server has counted the duel; they sit under the buttons, so
    // nothing you are about to click moves.
    const rewards = account.user && d.kind !== 'training' ? rewardsPanel(d.before) : null;
    if (rewards) ctx.cleanup(account.on(() => !ctx.gone && rewards.update()));
    if (rewards && d.kind !== 'warmup') {
      const count = () => (account.user ? account.user.stats.played + account.user.stats.botPlayed : 0);
      const had = d.before?.duels ?? count();
      const ask = [500, 1500, 4000];
      const again2 = () => {
        const wait = ask.shift();
        if (wait === undefined || ctx.gone) return;
        setTimeout(() => {
          if (ctx.gone || count() > had) return;
          void account.refresh().then(again2);
        }, wait);
      };
      again2();
    }

    ctx.root.append(h('div', { class: `rwrap${menusMove() && settings.s.screenFx ? ' reveal' : ''}` }, h('div', { class: 'res' },
      banner, left,
      h('div', { class: 'col', style: 'gap:12px' }, stats, tip, gains?.el ?? null),
      h('div', { class: 'actions' }, h('div', { class: 'forge', style: 'flex:1;min-width:280px' }, next ?? rem), next ? rem : null, lob ?? again, menu),
      talk ? h('div', { class: 'rbelow' }, talk, rewards?.el ?? null) : rewards?.el ?? null)));
    if (gains) ctx.cleanup(watchGains(d.matchId, () => ctx.gone, (g) => {
      gains.show(g);
      if (g.rank) rank?.show(g.rank);
      void account.refresh().then(() => !ctx.gone && rewards?.update(g.items));
      if (g.rank?.peak) setTimeout(() => !ctx.gone && rankUp(g.rank!), 700);
    }, () => gains.none("The server has not counted it yet. It shows in your profile in a moment.")));
    [...stats.children, ...rounds.children].forEach((el, i) => (el as HTMLElement).style.setProperty('--i', String(i % 6)));
    countUp(stats);

    ctx.cleanup(() => {
      if (!leftForGame) holdMatch(null);
      // The duel's chat ends when this screen does.
      if (d.kind === 'online' && !leftForGame && queue.state === 'idle') lobby.state('menu');
      if (d.kind === 'warmup' && queue.state === 'queued') return;
    });
    ctx.root.dataset['rem'] = '1';
    (ctx.root as HTMLElement & { _rem?: () => void })._rem = doRematch;
  },
  onKey(e) {
    if (e.key === 'Enter' && !(e.target instanceof HTMLInputElement)) {
      const b = [...document.querySelectorAll<HTMLButtonElement>('.actions .btn')].find((x) => /^(Back to the lobby|Next: )/.test(x.textContent ?? ''));
      if (!b) return false;
      b.click();
      return true;
    }
    if ((e.key === 'r' || e.key === 'R') && !(e.target instanceof HTMLInputElement)) {
      const el = document.querySelector<HTMLElement & { _rem?: () => void }>('.screen.full[data-rem]');
      const b = document.querySelector<HTMLButtonElement>('.btn.rem');
      if (el?._rem && b && !b.disabled && !b.classList.contains('disabled')) el._rem();
      return true;
    }
    if (e.key === 'Escape') {
      nav.reset(account.user ? 'home' : 'login');
      return true;
    }
    return false;
  },
});
