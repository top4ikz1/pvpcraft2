/**
 * Home (sections 22, 25): my character in the animated 3D scene, one large Play button that starts my last mode,
 * three suggested activities, who is online, and the activity feed. Friends, quests and tiers arrive with their
 * stages and are hidden until then (section 44: no placeholder buttons).
 */
import { h, btn, icon, clear, head, botTag, ago, kbd, item, headImg } from '../core/dom.ts';
import { register, nav, errorBox, addSearch } from '../core/ui.ts';
import { api } from '../core/api.ts';
import { account, type HistoryRow } from '../core/account.ts';
import { settings } from '../core/settings.ts';
import { lobby, queueKits, type FeedItem, type OnlineEntry } from '../net/lobby.ts';
import { queue } from '../net/queue.ts';
import { showMenuWorld, characterView } from '../game/menu-scene.ts';
import { mapInfo } from '../game/map-info.ts';
import { KIT_ART } from './play.ts';
import { BOT_LEVELS, KITS, isKit } from '../../../shared/src/config/game.ts';
import { ARENAS } from '../../../shared/src/world/maps.ts';
import { sound } from '../core/sound.ts';

export const STATE_TEXT: Record<string, string> = {
  menu: 'In menus', queue: 'Looking for a duel', ban: 'Starting a duel', bot: 'Playing a bot duel', match: 'In a duel', warmup: 'Warming up', training: 'Training',
};

function kitName(k: string): string {
  return isKit(k) ? KITS[k].name : 'Sword';
}

/** Start the player's last mode: Quick Duel, or a bot duel at their last level. */
export function playLast(): void {
  sound.ui('click');
  if (settings.s.lastMode === 'bot') {
    nav.go('game', { mode: 'bot', level: settings.s.botLevel, kit: settings.s.lastKit, map: settings.s.botMap });
    return;
  }
  if (!lobby.connected) {
    nav.go('play');
    return;
  }
  queue.start();
  nav.go('play');
}

function feedRow(f: FeedItem): HTMLElement {
  const name = (p: { nick: string; bot: boolean }) => h('b', null, p.nick, p.bot ? ' ' : '', p.bot ? botTag() : null);
  return h('li', null, icon(f.winner.bot ? 'target' : 'trophy'),
    h('span', { class: 't' }, name(f.winner), ' beat ', name(f.loser), ` ${f.score[0]}-${f.score[1]} in a ${kitName(f.kit)} duel`),
    h('span', { class: 'ago' }, ago(f.at)));
}

function onlineRow(o: OnlineEntry): HTMLElement {
  const st = o.state === 'match' || o.state === 'bot' ? 'game' : o.state === 'menu' ? '' : 'away';
  const hd = head(o.skin || 's1', 40);
  hd.append(h('span', { class: `st ${st}` }));
  const kit = o.state === 'queue' || o.state === 'match' || o.state === 'ban' ? `, ${kitName(o.kit)}` : '';
  return h('li', { class: 'friend' }, hd,
    h('div', { class: 'who' }, h('span', { class: 'nm' }, o.nick), h('span', { class: 'stt' }, `@${o.username} · ${STATE_TEXT[o.state] ?? 'Online'}${kit}`)));
}

register({
  id: 'home', title: 'Home', layout: 'menu', root: true, auth: true,
  render(ctx) {
    void showMenuWorld();
    lobby.connect();
    const u = account.user!;
    const s = settings.s;
    // Kit and map preselected from last time (section 20).
    const kits = queueKits();
    const kitLabel = s.lastMode === 'bot' || kits.length === 1 ? KITS[s.lastMode === 'bot' ? s.lastKit : kits[0]!].name : `${kits.length} kits`;
    const last = s.lastMode === 'bot' ? `Bot duel · ${BOT_LEVELS[s.botLevel]?.name ?? 'Normal'} · ${kitLabel}` : `Quick Duel · ${kitLabel}`;
    const botMap = ARENAS.includes(s.botMap) ? s.botMap : null;
    const shownMap = mapInfo(s.lastMode === 'bot' ? botMap ?? s.lastMap : s.lastMap);
    const mapLine = s.lastMode === 'bot'
      ? botMap ? `Map: ${shownMap.name}, ${shownMap.theme.toLowerCase()}` : 'Map: random'
      : 'Map: each player bans one, then random';

    // Hero: my character on a stone block, drawn live by the 3D view.
    const stage3d = h('div', { class: 'me3d', role: 'img', 'aria-label': 'Your character on a stone block. Drag to turn.' });
    // One name over the character (the sidebar already shows the account): calmer than three (owner 2026-12-15).
    const hero = h('div', { class: 'hero' }, h('div', { class: 'light' }), h('span', { class: 'nametag' }, u.nick), stage3d);

    // The Play module.
    const facts = h('div', { class: 'facts' });
    const lastFive = h('div', { class: 'row small wrap', style: 'gap:10px' });
    const playBtn = h('button', { class: 'btn primary playbtn', type: 'button' }, icon('swords', 'l'), h('span', { class: 'big' }, 'PLAY'),
      h('span', { class: 'sub' }, 'Starts your last mode', h('br'), last, ' ', kbd('Enter')));
    playBtn.addEventListener('click', () => playLast());
    const playcard = h('div', { class: 'card playcard' },
      h('div', { class: 'banner', style: `background-image:url(${shownMap.img})` },
        h('div', { class: 'in' },
          h('div', { class: 'col', style: 'gap:8px' }, h('span', { class: 'row', style: 'gap:6px' }, h('span', { class: 'pill' }, 'First to 3'), h('span', { class: 'pill' }, '1v1')), h('h2', null, s.lastMode === 'bot' ? 'Bot duel' : 'Quick Duel')),
          h('img', { class: 'kitart px', src: `/assets/items/${KIT_ART[s.lastMode === 'bot' ? s.lastKit : kits[0]!]}.png`, alt: '' }))),
      h('div', { class: 'pbody' }, h('div', { class: 'forge' }, playBtn), facts, lastFive,
        h('div', { class: 'row between small' }, h('span', { class: 'muted' }, mapLine), btn('More ways to play', { cls: 'ghost sm', onClick: () => nav.go('play') }))));

    // One quiet status line under Play (it was three boxes): wait time, who is waiting, your record against people.
    let factsKey = '';
    const drawFacts = () => {
      const waiting = lobby.online.filter((o) => o.state === 'queue' && o.username !== u.username);
      const est = lobby.est;
      const key = `${lobby.connected} ${est} ${waiting.map((w) => w.username + w.kit + w.skin).join()} ${u.stats.wins} ${u.stats.losses}`;
      if (key === factsKey) return;
      factsKey = key;
      clear(facts);
      if (!lobby.connected) facts.append(h('span', { class: 'fact' }, h('span', { class: 'dot off' }), h('b', null, 'Offline'), h('span', null, 'bot duels still work')));
      else {
        facts.append(
          h('span', { class: 'fact' }, icon('clock'), h('b', null, est === null ? 'Bot ready now' : `About ${est} s`), h('span', null, est === null ? 'nobody else online' : 'bot offer after 15 s')),
          h('span', { class: 'fact' }, h('span', { class: 'live' }), h('b', null, `${waiting.length} waiting`),
            waiting.length ? h('span', { class: 'heads' }, ...waiting.slice(0, 3).map((w) => headImg(w.skin, 0))) : null,
            h('span', null, waiting.length ? [...new Set(waiting.map((w) => KITS[isKit(w.kit) ? w.kit : 'sword'].short))].join(', ') : 'for a duel')));
      }
      facts.append(h('span', { class: 'fact' }, item('sword', 'ico'), h('b', null, `${u.stats.wins} wins, ${u.stats.losses} losses`), h('span', null, 'against people')));
    };

    // Three suggested activities.
    const level = Math.max(0, Math.min(3, s.botLevel));
    // New players are offered the tutorial first (section 12); it stays under Training on the Play screen.
    const sugg = h('div', { class: 'sugg' },
      !s.tutorialDone
        ? activity('star', 'New here', 'Tutorial', 'Move, hit, crit, block and win a round, in under 3 minutes.', () => nav.go('game', { mode: 'tutorial' }), false)
        : activity('target', 'Warm up', `Bot duel · ${BOT_LEVELS[Math.max(0, level - 1)]!.name}`, 'A quick first-to-3 against an easier bot.', () => nav.go('game', { mode: 'bot', level: Math.max(0, level - 1) }), true),
      activity('star', 'Next challenge', `Beat a ${BOT_LEVELS[Math.min(3, level + 1)]!.name} bot`, 'Faster reactions, more sprint resets.', () => nav.go('game', { mode: 'bot', level: Math.min(3, level + 1) }), true),
      u.stats.played + u.stats.botPlayed < 3
        ? activity('gear', 'Set up', 'Keys and sensitivity', 'Mouse or trackpad, sensitivity and every key.', () => nav.go('settings', { tab: 'controls' }), false)
        : activity('fire', 'Your duels', 'Stats and history', 'Accuracy, longest combo and every match.', () => nav.go('profile'), false));

    // Online now and the activity feed (one shared lobby list, section 19).
    const onlineList = h('ul');
    const onlineMeta = h('span', { class: 'meta' });
    const feedList = h('ul', { class: 'feed' });
    // Redrawn only when what they show changed: rebuilding them on every lobby message made the heads blink.
    let lobbyKey = '';
    const drawLobby = () => {
      drawFacts();
      const others = lobby.online.filter((o) => o.username !== u.username);
      const key = JSON.stringify([lobby.connected, lobby.problem, others.slice(0, 8).map((o) => [o.username, o.nick, o.skin, o.state, o.kit]),
        lobby.feed.slice(0, 5).map((f) => [f.at, f.winner.nick, f.loser.nick, f.score]), Math.floor(Date.now() / 60000)]);
      if (key === lobbyKey) return;
      lobbyKey = key;
      clear(onlineList);
      clear(feedList);
      onlineMeta.textContent = lobby.connected ? `${others.length} online` : 'Offline';
      if (!lobby.connected) onlineList.append(errorBox(lobby.problem || "Can't reach the game server.", () => lobby.refresh()));
      else if (!others.length) onlineList.append(h('li', { class: 'empty muted small' }, 'Nobody else is online right now. Bot duels are always ready.'));
      for (const o of others.slice(0, 8)) onlineList.append(onlineRow(o));
      if (!lobby.feed.length) feedList.append(h('li', { class: 'empty muted small' }, lobby.connected ? 'No duels yet. Win one and it shows here.' : 'The feed shows when you are online.'));
      for (const f of lobby.feed.slice(0, 5)) feedList.append(feedRow(f));
    };
    ctx.cleanup(lobby.on(drawLobby));
    drawLobby();

    const drawLast = (rows: HistoryRow[]) => {
      clear(lastFive);
      const people = rows.filter((r) => !r.bot).slice(0, 5);
      const any = people.length ? people : rows.slice(0, 5);
      if (!any.length) {
        lastFive.append(h('span', { class: 'muted' }, 'No duels yet. Your last five show here.'));
        return;
      }
      lastFive.append(h('span', { class: 'muted' }, people.length ? 'Your last duels' : 'Your last bot duels'),
        h('span', { class: 'wl' }, ...any.map((r) => h('i', { class: r.won ? 'w' : 'l', title: `${r.won ? 'Won' : 'Lost'} ${r.score[0]}-${r.score[1]} vs ${r.opponent}` }, r.won ? 'W' : 'L'))));
    };
    lastFive.append(h('span', { class: 'muted' }, 'Loading your last duels'));
    api<{ rows: HistoryRow[] }>('GET', '/api/history').then((r) => !ctx.gone && drawLast(r.rows), () => {
      if (ctx.gone) return;
      clear(lastFive);
      lastFive.append(h('span', { class: 'muted' }, "Couldn't load your last duels."));
    });

    ctx.root.append(h('div', { class: 'home' },
      h('section', null, h('div', { class: 'stage' }, hero, playcard), sugg),
      h('aside', { class: 'col' },
        h('div', { class: 'card' }, h('div', { class: 'ph' }, h('span', { class: 'itile' }, icon('people')), h('h3', null, 'Online now'), onlineMeta), onlineList),
        h('div', { class: 'card' }, h('div', { class: 'ph' }, h('span', { class: 'itile' }, icon('bell')), h('h3', null, 'Activity'), h('span', { class: 'meta' }, 'Everyone')), feedList))));

    const view = characterView(stage3d, account.skin, { poses: true });
    ctx.cleanup(() => view?.dispose());
    ctx.cleanup(settings.on((st, ch) => ch.includes('skin') && view?.setSkin(st.skin)));
  },
  onKey(e) {
    if (e.key === 'Enter' && !(e.target instanceof HTMLInputElement) && !(e.target instanceof HTMLButtonElement)) {
      playLast();
      return true;
    }
    return false;
  },
});

/** A suggested activity: one slim row (owner 2026-12-15: less on the screen); the longer text is its hover hint. */
function activity(ico: string, kind: string, title: string, sub: string, go: () => void, bot: boolean): HTMLElement {
  const a = h('button', { class: 'card hover act', type: 'button', title: bot ? `${sub} Bot duels never change ranked tiers.` : sub },
    h('span', { class: 'itile sm' }, icon(ico)),
    h('span', { class: 'txt' }, h('span', { class: 'kind' }, kind), h('b', null, title)),
    bot ? botTag() : null);
  a.addEventListener('click', () => {
    sound.ui('click');
    go();
  });
  return a;
}

addSearch(() => account.user ? [
  { label: 'Home', hint: 'Main menu', icon: 'swords', run: () => nav.reset('home') },
  { label: 'Quick Duel', hint: 'Find a person to duel, first to 3', icon: 'swords', keywords: 'play queue match sword axe shield mace spear uhc pot smp crystal nethop kit 1v1 pvp', run: () => { queue.start(); nav.go('play'); } },
  ...BOT_LEVELS.map((l, i) => ({ label: `Bot duel: ${l.name}`, hint: `Training against a computer player, ${KITS[settings.s.lastKit].name}`, icon: 'target', keywords: 'bot training practice', run: () => nav.go('game', { mode: 'bot', level: i, kit: settings.s.lastKit, map: settings.s.botMap }) })),
  { label: 'Tutorial', hint: 'The basics in under 3 minutes', icon: 'star', keywords: 'learn help how to play training lesson', run: () => nav.go('game', { mode: 'tutorial' }) },
  { label: 'Lessons', hint: 'One skill per kit, with a goal', icon: 'star', keywords: 'learn training practice lesson drill', run: () => nav.go('play', { training: true }) },
  { label: 'Profile', hint: 'Stats and match history', icon: 'head', keywords: 'stats history wins', run: () => nav.go('profile') },
  { label: 'Rules and privacy', hint: 'What is allowed and what we keep', icon: 'lock', run: () => nav.go('rules') },
] : []);
