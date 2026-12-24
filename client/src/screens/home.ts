/**
 * Home and Play in one screen (2026-12-17 rework; the owner: "something just feels weird in the game when u like
 * choose the gamemodes", and picked the mix of docs/aaa/rework/direction-ab-*.png). My character large on the left
 * with my numbers, who is online and the latest duels; the ways to play as coloured cards on the right (against people
 * large: Quick Duel, Team Fight, Last One Standing, Capture the Flag, BedWars; below them Bot duel, Training, Custom lobby;
 * keys 1 to 8), the options
 * of the one picked under them, and a PLAY button in its colour (Enter). A tick in the corner of another large card looks
 * for that at the same time, and the first that fills wins (section 19).
 *
 * Everything the old Play page had is here (sections 7 to 9, 12, 16, 19, 20, 26, 28, 34, 35): every kit with its
 * queue tick (the first match found wins), the maps with favourites, who is waiting, the wait, Cancel, warm-up and
 * the bot offer after 15 s; four bot levels, the named bots with their style and your record, kit and map; the
 * tutorial and one lesson per kit with its goal and your best.
 */
import { h, btn, icon, clear, head, botTag, kbd, fmtTime, toggle, disable, ago, item, headImg, nameStyle } from '../core/dom.ts';
import { register, nav, errorBox, toast, popup, addSearch, type Ctx } from '../core/ui.ts';
import { api } from '../core/api.ts';
import { account, type HistoryRow } from '../core/account.ts';
import { settings } from '../core/settings.ts';
import { PEOPLE_MODES, isPeopleMode as isPeople, lobby, modesOf as behind, queueKits, queueModes, wantsRanked, type FeedItem, type OnlineEntry, type PeopleMode } from '../net/lobby.ts';
import { progress } from '../net/progress.ts';
import { crest, howFar, ladderName, tierBar, tierName, tierTag } from '../game/tier-art.ts';
import { inOrder, questRow } from './quest-list.ts';
import { RANKED_KITS, isRankedKit, type Ladder } from '../../../shared/src/progress/ranks.ts';
import { dayModeAt } from '../../../shared/src/progress/events.ts';
import type { NewsItem } from '../../../shared/src/social/social.ts';
import { showWaiting } from './unlock-show.ts';
import { queue } from '../net/queue.ts';
import { social } from '../net/social.ts';
import { actButtons, doing, headOf, mayWatch, nameEl, nameLine, openPerson, watchDuel } from './people.ts';
import { createRoom, customPanel } from './room.ts';
import { customBox } from './custom-box.ts';
import type { LiveMatch } from '../../../shared/src/social/social.ts';
import { showMenuWorld, characterView } from '../game/menu-scene.ts';
import { boardLine } from './board.ts';
import { mapInfo, mapsInOrder, isFav, toggleFav, SIZE_NAMES } from '../game/map-info.ts';
import { kitLine } from '../game/inventory.ts';
import { KIT_ART, KIT_COLOR } from '../game/kit-art.ts';
import { kitTile } from '../game/kit-tile.ts';
import { LESSONS, best } from '../game/coach.ts';
import { anyKit, BOT_LEVELS, ITEMS, KITS, KIT_ORDER, isKit, weaponStats, type Kit, type KitId } from '../../../shared/src/config/game.ts';
import { armorName, armorOf } from '../../../shared/src/config/armor.ts';
import { ARENAS, mapsFor } from '../../../shared/src/world/maps.ts';
import { ARMORS, GROUP_NAMES, SWORDS, waresOf, type WareId } from '../../../shared/src/config/bedwars.ts';
import { warePic } from '../game/shop-panel.ts';
import { STYLE_NAMES, botById, botsAtLevel } from '../../../shared/src/bot/roster.ts';
import { sound } from '../core/sound.ts';
import { newsButton } from '../core/updates.ts';
import { cosItem } from '../../../shared/src/cosmetics/catalog.ts';
import { gearOf } from '../../../shared/src/cosmetics/gear.ts';
import { LAST_FILL, MODES, kitsFor, type ModeId } from '../../../shared/src/config/modes.ts';
import { badgePicture } from '../game/cos-art.ts';
import { accentHex } from '../core/theme.ts';

export { KIT_ART };

/** The ways to play against people (net/lobby.ts) can be looked for at the same time; the others are one click. */
type Mode = PeopleMode | 'custom' | 'bot' | 'train';
const MODES_HERE: Mode[] = [...PEOPLE_MODES, 'bot', 'train', 'custom'];

const LEVEL_COLOR = ['#43b84f', '#d8b32a', '#f07a1e', '#e0313d'];

const BOT_TEXT = [
  'Slow to react, swings early and often misses. A good first opponent.',
  'Reacts like a casual player, strafes a little and sometimes resets its sprint.',
  'Quick, strafes a lot, uses sprint resets and the odd critical hit.',
  'Fast reactions, steady aim, sprint resets and crit jumps. Strafe well and it still misses.',
];

const HEALING: Record<Kit['healing'], string> = {
  none: 'No healing',
  apples: 'Golden apples',
  potions: 'Potions, 3 s apart',
  apples_regen: 'Apples, slow regen',
  apples_potions: 'Apples and potions',
};

/** Start the player's last mode: Quick Duel, or a bot duel at their last level (search, other screens). */
export function playLast(): void {
  sound.ui('click');
  if (settings.s.lastMode === 'bot') {
    nav.go('game', { mode: 'bot', level: settings.s.botLevel, kit: settings.s.lastKit, map: settings.s.botMap });
    return;
  }
  if (lobby.connected) queue.start();
  nav.reset('home', { mode: 'quick' });
}

function feedRow(f: FeedItem): HTMLElement {
  const name = (p: { nick: string; bot: boolean }) => h('b', null, p.nick, p.bot ? ' ' : '', p.bot ? botTag() : null);
  const goal = f.mode ? MODES[f.mode].goal : undefined, one = f.mode === 'last' || goal === 'bed';
  return h('li', null, goal ? icon(MODES[f.mode!].icon, 's') : item(anyKit(f.kit) ? KIT_ART[f.kit] : 'sword', 'px ico s'),
    one ? h('span', { class: 't' }, name(f.winner), ` beat ${f.loser.nick}`) : h('span', { class: 't' }, name(f.winner), ' beat ', name(f.loser)),
    h('span', { class: 'sc num' }, one ? icon('crown', 's') : `${f.score[0]}-${f.score[1]}`),
    h('span', { class: 'ago' }, ago(f.at)));
}

/** News that is not a duel: a tier, a streak, the boss, the ladder, the winner of a week. */
function newsRow(n: NewsItem): HTMLElement {
  const [pic, text]: [HTMLElement, string] = n.kind === 'tier' ? [crest(n.tier, 18), ` reached ${tierName(n.tier)} in ${ladderName(n.ladder as Ladder)}`] : n.kind === 'streak' ? [icon('fire', 's'), ` won ${n.n} in a row`]
    : n.kind === 'boss' ? [icon('bot', 's'), ` beat ${n.name}`] : n.kind === 'rung' ? [icon('stairs', 's'), n.n >= 12 ? ' climbed the whole bot ladder' : ` is on rung ${n.n} of the bot ladder`] : [icon('crown', 's'), ` won season ${n.n}`];
  return h('li', { class: 'newsline' }, pic, h('span', { class: 't' }, h('b', null, n.who.nick), text), h('span', { class: 'ago' }, ago(n.at)));
}

/** Someone online: what they do, and the one thing you most likely want (Join, Watch or Challenge). */
function onlineRow(o: OnlineEntry): HTMLElement {
  const d = doing(o.username), friend = !!social.friend(o.username);
  const who = h('button', { class: 'who', type: 'button', title: `Open ${o.nick}'s card` }, nameLine(o), h('span', { class: 'stt' }, d.text));
  who.addEventListener('click', () => { sound.ui('click'); openPerson(o); });
  return h('li', { class: `friend${friend ? ' mine' : ''}` }, headOf(o, 30, d), who, actButtons(o, 1));
}
/** A duel that is going on, above the finished ones. */
function liveLine(l: LiveMatch): HTMLElement {
  const w = h('button', { class: 'icobtn', type: 'button', title: 'Watch this duel', 'aria-label': `Watch ${l.players.map((p) => p.nick).join(' against ')}` }, icon('eye'));
  w.addEventListener('click', () => { sound.ui('click'); watchDuel(l); });
  if (l.mode) return h('li', { class: 'liveline' }, h('span', { class: 'livetag' }, 'LIVE'), h('span', { class: 't' }, h('b', null, MODES[l.mode].name), l.mode === 'last' || MODES[l.mode].goal === 'bed' ? `, ${l.players.length} players` : ` ${l.score[0]}-${l.score[1]}`), mayWatch(l) ? w : null);
  return h('li', { class: 'liveline' }, h('span', { class: 'livetag' }, 'LIVE'), h('span', { class: 't' }, h('b', null, l.players[0]?.nick), ` ${l.score[0]}-${l.score[1]} `, h('b', null, l.players[1]?.nick)), mayWatch(l) ? w : null);
}

function render(ctx: Ctx): void {
  void showMenuWorld();
  lobby.connect();
  void progress.load();
  const u = account.user!;
  const st = u.stats;
  const p = ctx.params;
  if (p['training']) settings.set('homeMode', 'train');
  else if ((MODES_HERE as string[]).includes(p['mode'] as string)) settings.set('homeMode', p['mode'] as Mode);
  let mode: Mode = settings.s.homeMode;
  let kit: KitId = settings.s.lastKit;
  let level = Math.max(0, Math.min(3, settings.s.botLevel));

  // ------------------------------------------------------------------ left: my numbers, my character, the lobby
  const winRate = st.played ? `${Math.round((st.wins / st.played) * 100)}%` : '-';
  const acc = st.swings ? `${Math.round((st.hits / st.swings) * 100)}%` : '-';
  /** One of my numbers; a share of 100 also gets a bar. */
  const num = (hc: string, ico: string, v: string, k: string, share: number | null = null) => h('div', { class: `lnum hc-${hc}` }, h('span', { class: 'itile' }, icon(ico)), h('b', null, v), h('span', null, k),
    share === null ? null : h('span', { class: 'share' }, h('i', { style: `width:${Math.round(share * 100)}%` })));
  const lastFive = h('div', { class: 'wl' });
  // Three things to do next (section 25): the quests closest to done, and all of them one click away.
  const quests = h('div', { class: 'card lquests hc-green' });
  const drawQuests = () => {
    const all = progress.mine?.quests ?? [], open = all.filter((q) => !q.done), show = inOrder(open).slice(0, 3);
    clear(quests);
    const more = h('button', { class: 'allbtn', type: 'button' }, open.length > 3 ? `All ${open.length}` : 'Events');
    more.addEventListener('click', () => { sound.ui('click'); nav.go('events', { tab: 'quests' }); });
    quests.append(h('div', { class: 'ph' }, h('span', { class: 'itile' }, icon('list')), h('h3', null, 'Quests'), h('span', { class: 'meta' }, more)));
    if (!progress.mine) quests.append(h('div', { class: 'empty small muted' }, lobby.connecting ? 'Loading your quests' : 'They show when you are online.'));
    else if (!show.length) quests.append(h('div', { class: 'empty small muted' }, 'All done. New ones come at 00:00 UTC.'));
    for (const q of show) quests.append(questRow(q, { small: true }));
  };
  drawQuests();
  let qSeen = '';
  ctx.cleanup(progress.on(() => {
    const k = JSON.stringify(progress.mine?.quests);
    if (k !== qSeen) { qSeen = k; drawQuests(); }
    drawLobby();
    if (tierKey !== JSON.stringify(progress.mine?.tiers)) drawAll();
  }));
  let tierKey = JSON.stringify(progress.mine?.tiers);
  const stats = h('div', { class: 'lstats' }, quests,
    h('div', { class: 'card lnums' },
      num('gold', 'trophy', String(st.wins), st.wins === 1 ? 'Win' : 'Wins'), num('orange', 'fire', String(st.bestStreak), 'Best streak'),
      num('blue', 'star', winRate, 'Win rate', st.played ? st.wins / st.played : null), num('red', 'target', acc, 'Accuracy', st.swings ? st.hits / st.swings : null), lastFive),
    newsButton('UPDATES AND IDEAS', "What's new, and send us your ideas", () => { sound.ui('click'); nav.go('news'); }));
  const stage3d = h('div', { class: 'me3d', role: 'img', 'aria-label': 'Your character. Drag to turn.' });
  // My name as others see it: its color, the title under it and my badges (Customize).
  const plate = h('div', { class: 'myplate' });
  const drawPlate = () => {
    clear(plate);
    const g = gearOf(settings.s.gear);
    const title = g.title ? cosItem('title', g.title)?.name : null;
    const badges = settings.s.badges.filter((id) => account.has('badge', id)).slice(0, 3);
    plate.append(h('b', { class: 'nmrun', style: nameStyle(cosItem('namecolor', g.namecolor)?.color) }, u.nick));
    if (title || badges.length) plate.append(h('span', { class: 'mysub' }, ...badges.map((id) => badgePicture(id, accentHex())), title ? h('span', null, title) : null));
  };
  drawPlate();
  ctx.cleanup(settings.on((_, ch) => (ch.includes('gear') || ch.includes('badges')) && drawPlate()));
  const stage = h('div', { class: 'lstage' }, plate, stage3d);

  const onlineList = h('ul', { class: 'olist' });
  const feedList = h('ul', { class: 'feed' });
  const onlineMeta = h('span', { class: 'meta' });
  const allBtn = h('button', { class: 'allbtn', type: 'button', hidden: true });
  allBtn.addEventListener('click', () => { sound.ui('click'); nav.go('friends', { tab: 'friends' }); });
  const lobbyBox = h('div', { class: 'card lobbybox hc-teal' },
    h('div', { class: 'ph' }, h('span', { class: 'itile' }, icon('people')), h('h3', null, 'Online'), onlineMeta), onlineList, allBtn,
    h('div', { class: 'ph sub hc-gold' }, h('span', { class: 'itile' }, icon('bell')), h('h3', null, 'News')), feedList);
  let lobbyKey = '';
  const drawLobby = () => {
    // Friends first, then who can duel right now.
    const rank = (o: OnlineEntry) => (social.friend(o.username) ? 0 : 10) + (o.state === 'queue' ? 0 : o.state === 'menu' ? 1 : 2);
    const others = lobby.online.filter((o) => o.username !== u.username && !social.blocked(o.username)).sort((a, b) => rank(a) - rank(b));
    const live = lobby.live.filter((l) => !l.players.some((x) => x.username === u.username)).slice(0, 1);
    const key = JSON.stringify([lobby.connected, lobby.connecting, lobby.problem, others.length, others.slice(0, 4).map((o) => [o.username, o.nick, o.skin, o.nc, doing(o.username).text, !!social.friend(o.username)]), live, !!social.room, social.party?.members.length, progress.news[0]?.at,
      lobby.feed.slice(0, 3).map((f) => [f.at, f.winner.nick, f.loser.nick, f.score]), Math.floor(Date.now() / 60000)]);
    if (key === lobbyKey) return;
    lobbyKey = key;
    clear(onlineList);
    clear(feedList);
    onlineMeta.textContent = lobby.connected && others.length ? `${others.length} here` : '';
    if (lobby.connecting) onlineList.append(h('li', { class: 'empty' }, 'Connecting...'));
    else if (!lobby.connected) onlineList.append(h('li', { class: 'empty' }, 'Offline. Bot duels and training still work.'));
    else if (!others.length) onlineList.append(h('li', { class: 'empty' }, 'Nobody else right now.'));
    for (const o of others.slice(0, 4)) onlineList.append(onlineRow(o));
    allBtn.dataset['n'] = String(others.length);
    allBtn.textContent = `Show all ${others.length}`;
    for (const l of live) feedList.append(liveLine(l));
    // Duels and other news by time, but the newest piece of other news always has a place.
    const all = [...lobby.feed.slice(0, 3).map((f) => ({ at: f.at, el: () => feedRow(f), n: false })), ...progress.news.slice(0, 3).map((n) => ({ at: n.at, el: () => newsRow(n), n: true }))].sort((a, b) => b.at - a.at);
    const room = 3 - live.length, first = all.slice(0, room), extra = all.find((x) => x.n);
    if (extra && first.length === room && !first.some((x) => x.n)) first[room - 1] = extra;
    if (!all.length && !live.length) feedList.append(h('li', { class: 'empty' }, lobby.connected ? 'No duels yet.' : 'Shows when you are online.'));
    for (const x of first) feedList.append(x.el());
    fitLobby();
  };
  /** A low window: fewer lines in these two lists, so they never cover my numbers and the Updates button above them. */
  const fitLobby = () => {
    const left = lobbyBox.parentElement, on = [...onlineList.children] as HTMLElement[], duels = [...feedList.children] as HTMLElement[];
    if (!left?.clientHeight) return;
    for (const r of [...on, ...duels]) r.hidden = false;
    const all = Number(allBtn.dataset['n'] ?? 0);
    allBtn.hidden = all <= 4;
    for (const r of [duels[2], on[3], duels[1], on[2], on[1]]) {
      if (stats.offsetHeight + 14 + lobbyBox.offsetHeight <= left.clientHeight + 1) break;
      if (!r) continue;
      r.hidden = true;
      if (r.parentElement === onlineList) allBtn.hidden = false;
    }
  };
  const lobbySize = new ResizeObserver(fitLobby);
  ctx.cleanup(() => lobbySize.disconnect());

  // ------------------------------------------------------------------ right: the ways to play
  const cards: HTMLElement = h('div', { class: 'modes', role: 'radiogroup', 'aria-label': 'Way to play' });
  const panel = h('section', { class: 'card mpanel' });
  const playBtn = h('button', { class: 'bigplay', type: 'button' });
  const waitingHere = () => lobby.online.filter((o) => o.state === 'queue' && o.username !== u.username);
  /** The modes of the way picked, and how many people wait for them. */
  const modesOf = (m: Mode): ModeId[] => (isPeople(m) ? behind(m) : ['duel']);
  const waitFor = (m: PeopleMode) => (m === 'quick' ? waitingHere().filter((o) => !o.modes || o.modes.includes('duel')) : waitingHere().filter((o) => modesOf(m).some((x) => o.modes?.includes(x)))).length;

  /** The line under each card's name, by mode: it changes in place while people come and go. */
  const lines = new Map<Mode, HTMLElement>();
  const cardDefs = () => {
    const tut = settings.s.tutorialDone;
    const lessonsMet = LESSONS.filter((l) => { const b = best(l.id); return b !== null && b >= l.goal; }).length;
    // The line under the name says what is going on right now, or what the mode is.
    const now = (text: string) => h('span', { class: 'mlive' }, h('i'), text);
    const wait = (m: PeopleMode) => (lobby.connected && waitFor(m) ? now(`${waitFor(m)} waiting`) : undefined);
    const defs: { id: Mode; title: string[]; ico: string; map: string; sub: string; now?: Node }[] = [
      { id: 'quick', title: ['Quick', 'Duel'], ico: 'swords', map: '/assets/map-petal_garden.jpg', sub: '1v1',
        now: !lobby.connected ? lobby.connecting ? undefined : h('span', { class: 'mlive off' }, h('i'), 'Offline') : wait('quick') },
      { id: 'team', title: ['Team', 'Fight'], ico: 'people', map: '/assets/map-kickoff.jpg', sub: '2v2 and 3v3', now: wait('team') },
      { id: 'last', title: ['Last One', 'Standing'], ico: 'crown', map: '/assets/map-krakens_cove.jpg', sub: 'Up to 12', now: wait('last') },
      { id: 'ctf', title: ['Capture', 'the Flag'], ico: 'flag', map: '/assets/map-twin_castles.jpg', sub: 'First to 3', now: wait('ctf') },
      { id: 'bed', title: ['BedWars'], ico: 'bed', map: '/assets/map-bath_time.jpg', sub: 'Up to 4 teams', now: wait('bed') },
      { id: 'bot', title: ['Bot', 'Duel'], ico: 'target', map: '/assets/map-colosseum.jpg', sub: '12 bots' },
      { id: 'train', title: ['Training'], ico: 'star', map: '/assets/map-stonewatch.jpg', sub: tut ? `${lessonsMet} of ${LESSONS.length} lessons` : 'The tutorial' },
      { id: 'custom', title: ['Custom', 'Lobby'], ico: 'door', map: '/assets/map-sugar_rush.jpg', sub: 'Your own rules',
        now: social.room ? now('You are in one') : lobby.connected && lobby.rooms.length ? now(`${lobby.rooms.length} open`) : undefined },
    ];
    return defs;
  };
  /** Only the lines that say something else now (rebuilding the cards made them flicker). */
  const refreshCards = () => {
    for (const d of cardDefs()) {
      const old = lines.get(d.id), now = d.now as HTMLElement | undefined ?? h('span', null, d.sub);
      if (!old || (old.textContent === now.textContent && old.className === now.className)) continue;
      old.replaceWith(now);
      lines.set(d.id, now);
    }
  };
  const drawCards = () => {
    clear(cards);
    cards.dataset['on'] = mode;
    cardDefs().forEach((d, i) => {
      const line = d.now as HTMLElement | undefined ?? h('span', null, d.sub);
      lines.set(d.id, line);
      const on = d.id === mode;
      const big = isPeople(d.id);
      const c = h('button', { class: `mode m-${d.id}${on ? ' on' : ''}${big ? '' : ' low'}`, type: 'button', role: 'radio', 'aria-checked': String(on), style: `background-image:url(${d.map})`, title: `${d.title.join(' ')} (key ${i + 1})` },
        h('span', { class: 'fade' }), h('span', { class: 'ic' }, icon(d.ico)), d.id === dayModeAt(Date.now()) ? h('span', { class: 'mx2', title: 'The mode of the day pays double coins' }, 'x2', icon('coin', 's')) : null,
        h('span', { class: 'tx' }, h('b', null, ...d.title.flatMap((t, j) => j ? [' ', h('br'), t.toUpperCase()] : [t.toUpperCase()])), line));
      c.addEventListener('click', () => pick(d.id));
      const cell = h('div', { class: `mcell${big ? '' : ' low'}` }, c);
      // Look for this one too while looking for the one picked.
      if (big && isPeople(mode)) {
        const id = d.id as PeopleMode, tick = on || settings.s.alsoModes.includes(id), name = d.title.join(' ');
        const t = h('button', { class: `ktick mtick${tick ? ' on' : ''}`, type: 'button', role: 'checkbox', 'aria-checked': String(tick), 'aria-label': `Look for ${name}`, title: on ? `Looking for ${name}` : tick ? `Also looking for ${name}. Click to stop.` : `Also look for ${name}: the first that fills starts` });
        t.addEventListener('click', () => {
          if (on) return;
          settings.set('alsoModes', tick ? settings.s.alsoModes.filter((x) => x !== id) : [...settings.s.alsoModes, id]);
          requeue();
          sound.ui('toggle');
          drawAll();
        });
        cell.append(t);
      }
      cards.append(cell);
    });
  };

  const pick = (m: Mode) => {
    if (m === mode) return;
    mode = m;
    settings.set('homeMode', m);
    // Picking another way to play while looking: that is what is looked for now.
    if (isPeople(m)) requeue();
    sound.ui('toggle');
    drawAll();
  };

  // ------------------------------------------------------------------ kit slots (Quick Duel and Bot duel)
  const requeue = () => {
    if (queue.state === 'queued') lobby.queue();
  };
  /** Ranked duels are picked here right now. */
  const ranked = () => mode === 'quick' && settings.s.ranked;
  const setTicks = (list: KitId[]) => {
    // The casual kits ticked before stay ticked while the ranked ones are chosen.
    const keep = ranked() ? settings.s.queueKits.filter((k) => !isRankedKit(k)) : [];
    settings.set('queueKits', KIT_ORDER.filter((k) => list.includes(k) || keep.includes(k)));
    requeue();
  };
  /** The kits of this way to play: Sumo is one against one, and only six have tiers. */
  const kitsHere = (): readonly KitId[] => (ranked() ? RANKED_KITS : kitsFor(modesOf(mode)[0]!));
  const kitSlots = (withTicks: boolean) => {
    const row = h('div', { class: `kslots${ranked() ? ' rk' : ''}`, role: 'radiogroup', 'aria-label': 'Kit' });
    const ticked = queueKits(ranked());
    for (const id of kitsHere()) {
      const k = KITS[id], tick = ticked.includes(id), s = kitTile(id, id === kit);
      s.addEventListener('click', () => {
        if (kit === id) return;
        kit = id;
        settings.set('lastKit', id);
        if (withTicks && !settings.s.queueKits.includes(id)) setTicks([...queueKits(ranked()), id]);
        sound.ui('toggle');
        drawAll();
      });
      const cell = h('div', { class: 'kcell' }, s);
      if (ranked()) s.append(tierTag(progress.mine?.tiers[id as Ladder]?.tier ?? -1));
      if (withTicks) {
        const t = h('button', { class: `ktick${tick ? ' on' : ''}`, type: 'button', role: 'checkbox', 'aria-checked': String(tick), 'aria-label': `Queue for ${k.name}`, title: tick ? `Queueing for ${k.name}. Click to stop.` : `Also queue for ${k.name}` });
        t.addEventListener('click', () => {
          const now = queueKits(ranked());
          if (tick && now.length === 1) {
            toast('Queue for at least one kit.', 'info');
            return;
          }
          setTicks(tick ? now.filter((x) => x !== id) : [...now, id]);
          sound.ui('toggle');
          drawAll();
        });
        cell.append(t);
      }
      row.append(cell);
    }
    return row;
  };
  /** My tier in this kit: the crest, the bar to the next one, and how far it is. */
  const tierLine = (l: Ladder) => {
    const x = progress.mine?.tiers[l], t = x?.tier ?? -1;
    return h('div', { class: 'tline' }, crest(t, 38), h('div', { class: 'tlt' }, h('div', { class: 'row', style: 'gap:8px' }, h('b', { class: 'kname' }, ladderName(l)), h('span', { class: 'small muted' }, howFar(x)), x?.guard && t >= 0 ? h('span', { class: 'pill green', title: 'After a promotion you can not drop for three matches' }, 'Protected') : null), tierBar(x)),
      h('div', { class: 'tlr' }, h('b', { class: 'num' }, x?.n ? `${x.wins} of ${x.n}` : '0'), h('span', { class: 'tiny muted' }, x?.n ? 'won' : 'played')));
  };
  const kitInfo = () => {
    const k = KITS[kit];
    const a = armorOf(k.armor);
    const main = k.hotbar[0]?.[0];
    const w = main ? weaponStats(main) : null;
    const hot = kitLine(k);
    return h('div', { class: 'kinfo' },
      h('div', { class: 'row', style: 'gap:10px' }, h('b', { class: 'kname' }, k.name), hot),
      h('div', { class: 'chips' },
        k.push ? h('span', { class: 'ichip' }, icon('heart', 's'), 'Nothing hurts') : h('span', { class: 'ichip' }, icon('heart', 's'), HEALING[k.healing]),
        k.push ? h('span', { class: 'ichip' }, icon('hand', 's'), 'Off the edge is out') : h('span', { class: 'ichip' }, icon('lock', 's'), `${armorName(k.armor)}, ${a.points} of 20`),
        k.speed ? h('span', { class: 'ichip' }, icon('send', 's'), `${Math.round(k.speed * 100 - 100)}% faster`) : null,
        w && !k.push ? h('span', { class: 'ichip' }, icon('bolt', 's'), `${w.damage} damage, ${w.reach} reach`) : null));
  };

  // ------------------------------------------------------------------ maps
  /** Room left in the panel shows arenas (none of it on a small screen): a look at them, and for a bot duel the pick. */
  /** The arenas of a mode or a kit that has some of its own (flags, beds, Sumo), else null. */
  const ownMaps = (forBot: boolean): string[] | null => {
    const all = mapsFor(forBot ? 'duel' : modesOf(mode)[0]!, forBot || mode === 'quick' ? kit : undefined);
    return all.length < 6 ? all : null;
  };
  const mapStrip = (forBot: boolean) => {
    const cur = settings.s.botMap;
    const own = ownMaps(forBot);
    const ids = own ?? [...(forBot && ARENAS.includes(cur) ? [cur] : []), ...mapsInOrder().filter((m) => !forBot || m !== cur)].slice(0, 6);
    return h('div', { class: 'mstrip' }, h('div', { class: 'msin' },
      h('div', { class: 'sublbl' }, forBot ? 'Arena' : mode === 'quick' || own ? 'Arenas you vote on' : 'Arenas: three of them to vote on'),
      h('div', { class: `msgrid${own ? ' two' : ''}` }, ...ids.map((id) => {
        const m = mapInfo(id), on = forBot && cur === id;
        const c = h('button', { class: `mapcard${on ? ' on' : ''}`, type: 'button', style: `background-image:url(${m.img})`, title: m.blurb }, h('span', { class: 't' }, h('b', null, m.name)));
        c.addEventListener('click', () => {
          if (!forBot) { openMaps(false); return; }
          settings.set('botMap', on ? 'random' : id);
          sound.ui('toggle');
          drawAll();
        });
        return c;
      }))));
  };
  const openMaps = (forBot: boolean) => {
    const grid = h('div', { class: 'mapgrid' });
    const draw = () => {
      clear(grid);
      if (forBot) {
        const favs = settings.s.favMaps.filter((m) => ARENAS.includes(m));
        const r = h('button', { class: `mapcard rnd${settings.s.botMap === 'random' ? ' on' : ''}`, type: 'button' }, icon('search'), h('b', null, favs.length ? 'Random favorite' : 'Random'));
        r.addEventListener('click', () => { settings.set('botMap', 'random'); sound.ui('toggle'); draw(); drawAll(); });
        grid.append(r);
      }
      const own = ownMaps(forBot);
      for (const id of own ?? mapsInOrder()) {
        const m = mapInfo(id);
        const fav = isFav(id);
        const on = forBot && settings.s.botMap === id;
        const c = h(forBot ? 'button' : 'div', { class: `mapcard${on ? ' on' : ''}`, style: `background-image:url(${m.img})`, title: m.blurb },
          h('span', { class: `sz sz-${m.size}` }, SIZE_NAMES[m.size]), h('span', { class: 't' }, h('b', null, m.name), h('span', null, m.theme)));
        if (forBot) c.addEventListener('click', () => { settings.set('botMap', id); sound.ui('toggle'); draw(); drawAll(); });
        const star = h('button', { class: `star${fav ? ' on' : ''}`, type: 'button', 'aria-pressed': String(fav), title: fav ? 'Favorite: listed first, and random bot duels use favorites' : 'Add to favorites' }, fav ? '★' : '☆');
        star.addEventListener('click', (e) => { e.stopPropagation(); toggleFav(id); sound.ui('toggle'); draw(); });
        grid.append(h('div', { class: 'mapcell' }, c, star));
      }
    };
    draw();
    popup.show({
      title: forBot ? 'Bot duel map' : 'Maps', wide: true,
      body: h('div', { class: 'col', style: 'gap:10px' },
        h('p', { class: 'small muted' }, forBot ? 'Pick the arena, or a random one. Star your favorites.' : mode === 'quick' ? 'In Quick Duel you both vote for a map. Different votes: one of the two, at random. Star your favorites: they are listed first.' : 'Before the match everybody votes for one of three arenas. Most votes win, a tie is settled at random.'),
        grid),
      actions: [{ label: 'Done', cls: 'primary' }],
    });
  };

  // ------------------------------------------------------------------ the panel for each way to play
  const qline = h('div', { class: 'qline' });
  const botNow = toggle(settings.s.fillBotNow, (v) => settings.set('fillBotNow', v), 'Offer a bot right away');
  /** Ranked or casual: one switch, and it decides which kits can be picked. */
  const rankSwitch = () => h('div', { class: 'seg rksw', role: 'radiogroup', 'aria-label': 'Ranked or casual' }, ...([[true, 'Ranked', 'Moves your tier. Six kits, normal rules, only people'], [false, 'Casual', 'Every kit. No tier changes']] as const).map(([v, label, title]) => {
    const b = h('button', { type: 'button', class: settings.s.ranked === v ? 'on' : '', role: 'radio', 'aria-checked': String(settings.s.ranked === v), title }, v ? icon('crown', 's') : icon('smile', 's'), label);
    b.addEventListener('click', () => {
      if (settings.s.ranked === v) return;
      settings.set('ranked', v);
      sound.ui('toggle');
      requeue();
      drawAll();
    });
    return b;
  }));
  const drawQuick = () => {
    const ticked = queueKits(ranked());
    const names = ticked.map((k) => KITS[k].short);
    panel.append(
      h('div', { class: 'ph' }, h('span', { class: 'itile' }, icon(ranked() ? 'crown' : 'chest')), rankSwitch(),
        h('span', { class: 'meta' }, ticked.length === 1 ? `Queueing for ${KITS[ticked[0]!].name}` : ticked.length > 4 ? `Queueing for ${ticked.length === KIT_ORDER.length ? 'every kit' : `${ticked.length} kits`}` : `Queueing for ${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`)),
      kitSlots(true),
      h('div', { class: 'tiny dim khelp' }, 'Tick the corners to queue for more kits at once.'),
      ranked() ? tierLine(kit as Ladder) : kitInfo(),
      h('div', { class: 'prow' },
        h('button', { class: 'optbtn', type: 'button', onclick: () => openMaps(false) }, icon('search', 's'), 'Maps'),
        h('label', { class: 'row small', style: 'gap:10px;margin-left:auto' }, h('span', { class: 'muted' }, 'Offer a bot right away'), botNow)),
      qline, mapStrip(false));
    drawQline();
  };
  /** The level of the bots that fill up a match, as four small buttons. */
  const fillLevels = () => h('div', { class: 'levels slim', role: 'radiogroup', 'aria-label': 'Level of the bots' }, ...BOT_LEVELS.map((l, i) => {
    const b = h('button', { class: `lvl${i === level ? ' on' : ''}`, type: 'button', role: 'radio', 'aria-checked': String(i === level), style: `--l:${LEVEL_COLOR[i]}`, title: BOT_TEXT[i] ?? '' }, h('span', { class: 'lp', 'aria-hidden': 'true' }, ...[0, 1, 2, 3].map((n) => h('i', { class: n <= i ? 'f' : '' }))), h('b', null, l.name));
    b.addEventListener('click', () => {
      if (level === i) return;
      level = i;
      settings.set('botLevel', i);
      sound.ui('toggle');
      drawAll();
    });
    return b;
  }));
  /** Team Fight and Last One Standing: the size, the kits to vote on, who comes along, and the bots that fill up. */
  const drawCrowd = () => {
    const team = mode === 'team', sizes = settings.s.teamSizes;
    const size = (id: 'team2' | 'team3') => {
      const on = sizes.includes(id), m = MODES[id];
      const b = h('button', { class: `szb${on ? ' on' : ''}`, type: 'button', role: 'checkbox', 'aria-checked': String(on), title: on ? `Looking for ${m.short}` : `Also look for ${m.short}` }, h('b', null, m.short), h('span', { class: 'szh', 'aria-hidden': 'true' }, ...Array.from({ length: m.perSide }, () => h('i')), h('em'), ...Array.from({ length: m.perSide }, () => h('i', { class: 'r' }))));
      b.addEventListener('click', () => {
        if (on && sizes.length === 1) return void toast('Keep at least one size.', 'info');
        settings.set('teamSizes', on ? sizes.filter((x) => x !== id) : [...sizes, id]);
        requeue();
        sound.ui('toggle');
        drawAll();
      });
      return b;
    };
    panel.append(
      h('div', { class: 'ph' }, h('span', { class: 'itile' }, icon(team ? 'people' : 'crown')), h('h3', null, team ? 'Team Fight' : 'Last One Standing'), h('span', { class: 'meta' }, team ? [tierTag(progress.mine?.tiers.team?.tier ?? -1, howFar(progress.mine?.tiers.team)), 'Ranked when nobody is a bot'] : 'First to 2 rounds')),
      h('div', { class: 'crow' }, team ? h('div', { class: 'szs', role: 'group', 'aria-label': 'Team size' }, size('team2'), size('team3')) : null,
        h('span', { class: 'crule' }, team ? 'No coming back within a round, and you can not hurt your own team. After 3 minutes the arena shrinks.' : `Everybody for themselves. The arena shrinks, things to pick up lie on it. 4 people start it, bots fill it to ${LAST_FILL}.`)),
      ...partyLine(team),
      h('div', { class: 'sublbl' }, 'Kits you want in the vote'), kitSlots(true), kitInfo(),
      h('div', { class: 'prow' }, h('span', { class: 'sublbl', style: 'margin:0' }, 'Bots'), fillLevels(), onlyBots()),
      qline, mapStrip(false));
    drawQline();
  };
  /** My party, and whether I am the one who starts. */
  const partyLine = (side: boolean): HTMLElement[] => {
    const party = social.party, lead = party && party.members.length > 1 ? party.members.find((x) => x.username === party.leader) : undefined;
    return lead ? [h('div', { class: 'cparty' }, h('span', { class: 'heads' }, ...party!.members.map((x) => headImg(x.skin, 0))), lead.username === u.username ? `Your party of ${party!.members.length} comes along${side ? ', on your side' : ''}` : `${lead.nick} leads your party and starts it`)] : [];
  };
  const onlyBots = () => h('button', { class: 'optbtn', type: 'button', style: 'margin-left:auto', title: 'Starts at once on this computer', onclick: () => { sound.ui('click'); queue.cancel(); queue.solo(modesOf(mode)[0]!); } }, icon('bot', 's'), 'Only bots, now');
  /** Capture the Flag: how it goes, and the kit you start with (everybody has their own). */
  const drawFlags = () => {
    const step = (pic: string, t: string, what: string) => h('div', { class: 'gstep' }, h('span', { class: 'itile' }, icon(pic)), h('span', null, h('b', null, t), h('i', null, what)));
    panel.append(
      h('div', { class: 'ph' }, h('span', { class: 'itile' }, icon('flag')), h('h3', null, 'Capture the Flag'), h('span', { class: 'meta' }, 'First to 3, or 8 minutes')),
      h('div', { class: 'gsteps' }, step('flag', 'Take their flag', 'Everybody sees who has it'), step('flag-blue', 'Bring it home', 'While yours is there'), step('undo', 'Back in 5 seconds', 'With any kit you like')),
      ...partyLine(true),
      h('div', { class: 'sublbl' }, 'The kit you start with'), kitSlots(false), kitInfo(),
      h('div', { class: 'prow' }, h('span', { class: 'sublbl', style: 'margin:0' }, 'Bots'), fillLevels(), onlyBots()),
      qline, mapStrip(false));
    drawQline();
  };
  /** BedWars: the small shop or the big one (or both), and what is in it. */
  const drawBeds = () => {
    const kinds = settings.s.bedKinds;
    const box = (id: 'bedquick' | 'bedfull', name: string, time: string, what: string) => {
      const on = kinds.includes(id);
      const b = h('button', { class: `bedk${on ? ' on' : ''}`, type: 'button', role: 'checkbox', 'aria-checked': String(on), 'data-kind': id, title: on ? `Looking for ${MODES[id].name}` : `Also look for ${MODES[id].name}` }, h('span', { class: `ktick${on ? ' on' : ''}`, 'aria-hidden': 'true' }), h('b', null, name), h('em', null, icon('clock', 's'), time), h('i', null, what));
      b.addEventListener('click', () => {
        if (on && kinds.length === 1) return void toast('Keep at least one of the two.', 'info');
        settings.set('bedKinds', on ? kinds.filter((x) => x !== id) : id === 'bedquick' ? ['bedquick', 'bedfull'] : [...kinds, id]);
        requeue();
        sound.ui('toggle');
        drawAll();
      });
      return b;
    };
    const kind = kinds.includes('bedfull') ? 'full' : 'quick', all = waresOf(kind);
    const wares = (id: WareId, name: string) => h('span', { class: 'hs', title: name }, h('img', { class: 'px', src: `/assets/${warePic(id)}.png`, alt: name }));
    panel.append(
      h('div', { class: 'ph' }, h('span', { class: 'itile' }, icon('bed')), h('h3', null, 'BedWars'), h('span', { class: 'meta' }, 'Last team standing')),
      h('div', { class: 'bedks', role: 'group', 'aria-label': 'Which BedWars' }, box('bedquick', 'Quick', 'about 8 min', 'A small shop with 8 things'), box('bedfull', 'Full', 'about 15 min', 'Traps, base upgrades, pearls')),
      h('div', { class: 'crow' }, h('span', { class: 'crule' }, 'Break their beds and guard yours: while it stands, you come back after 5 seconds. Money comes by itself, gems lie in the middle.')),
      ...partyLine(true),
      h('div', { class: 'sublbl wsh' }, `In the ${kind === 'full' ? 'big' : 'small'} shop`),
      h('div', { class: 'wshow' }, ...(['gear', 'trap', 'base'] as const).flatMap((g) => { const l = all.filter((w) => w.group === g); return l.length ? [h('div', { class: 'wsg' }, h('span', { class: 'khot' }, ...l.map((w) => wares(w.id, w.id === 'sword' ? `${SWORDS[kind].length - 1} better swords` : w.id === 'armor' ? `${ARMORS[kind].length - 1} better armors` : w.name))), h('span', { class: 'tiny dim' }, GROUP_NAMES[g]))] : []; })),
      h('div', { class: 'prow' }, h('span', { class: 'sublbl', style: 'margin:0' }, 'Bots'), fillLevels(), onlyBots()),
      qline, mapStrip(false));
    drawQline();
  };
  /** Somebody waits for the other kind of duel (I look for ranked, they for casual, or the other way round) in a kit that fits. */
  const othersWait = (): { o: OnlineEntry; kit: KitId } | null => {
    if (mode !== 'quick') return null;
    for (const o of waitingHere()) {
      if (!!o.ranked === settings.s.ranked || (o.modes && !o.modes.includes('duel')) || social.blocked(o.username)) continue;
      const theirs = o.kits ?? [o.kit as KitId], k = theirs.find((x) => queueKits(ranked()).includes(x)) ?? theirs[0];
      if (k && (!o.ranked || isRankedKit(k))) return { o, kit: k };
    }
    return null;
  };
  const otherOffer = ({ o, kit: k }: { o: OnlineEntry; kit: KitId }) => h('div', { class: 'botoffer other' },
    h('div', { class: 'row', style: 'gap:8px' }, headImg(o.skin, 24), h('b', null, `${o.nick} waits for a ${o.ranked ? 'ranked' : 'casual'} ${KITS[k].name} duel`)),
    btn(`Play ${o.nick}`, { cls: 'primary sm', icon: 'swords', onClick: () => {
      settings.patch({ ranked: !!o.ranked, lastKit: k, queueKits: [...new Set([...settings.s.queueKits, k])] });
      if (queue.state === 'queued') lobby.queue();
      else queue.start();
      drawAll();
    } }));
  let qKey = '';
  // The wait counts in place. Until 2026-12-21 every second made the whole box again, and the bot offer in it popped
  // in anew each time (owner 2026-12-17: "the menu thats offers u a bot when u click play is like flickering").
  const waitEl = h('b', { class: 'num' });
  const drawQline = () => {
    if (!isPeople(mode)) return;
    const time = fmtTime(queue.waitedS);
    if (waitEl.textContent !== time) waitEl.textContent = time;
    const waiting = waitingHere(), big = queue.big, counts = big.map((m) => lobby.waiting[m] ?? 0).join();
    // While looking, only the state and the offer change the box; who else is waiting and the estimate show when idle.
    const other = othersWait();
    const key = queue.state === 'idle' || !lobby.connected ? `${lobby.connected} ${lobby.connecting} ${lobby.problem} ${lobby.est} ${waiting.map((w) => w.username + w.kit + (w.ranked ? 'r' : '')).join()}`
      : `${queue.state} ${other?.o.username} ${other?.kit} ${queue.offerBot} ${kit} ${settings.s.botLevel} ${queue.modes.join()} ${counts}`;
    if (key === qKey) return;
    qKey = key;
    clear(qline);
    if (lobby.connecting) return;
    if (!lobby.connected) {
      qline.append(errorBox(lobby.problem || "Can't reach the game server. Bot duels still work.", () => lobby.refresh()));
      return;
    }
    if (queue.state === 'queued') {
      const box = h('div', { class: 'qstate' },
        h('div', { class: 'row between' }, h('span', { class: 'row', style: 'gap:8px' }, h('span', { class: 'live' }), h('b', null, big.length ? 'Looking for players' : 'Looking for a player')), waitEl),
        big.length ? h('div', { class: 'qcounts' }, ...queue.modes.map((m) => { const n = Math.max(1, m === 'duel' ? 1 : lobby.waiting[m] ?? 1); return h('span', { class: 'qcount' }, h('b', null, MODES[m].short), h('span', { class: 'qdots' }, ...Array.from({ length: MODES[m].min }, (_, i) => h('i', { class: i < n ? 'f' : '' }))), h('span', { class: 'num' }, `${Math.min(n, MODES[m].min)} of ${MODES[m].min}`)); })) : null,
        h('div', { class: 'row wrap', style: 'gap:8px' },
          btn('Warm up while you wait', { cls: 'sm', icon: 'target', onClick: () => nav.go('game', { mode: 'warmup', kit }) }),
          btn('Cancel', { cls: 'sm ghost', key: 'Esc', onClick: () => { queue.cancel(); sound.ui('back'); } })));
      if (other) box.append(otherOffer(other));
      if (queue.offerBot && big.length) {
        box.append(h('div', { class: 'botoffer' },
          h('div', { class: 'row', style: 'gap:8px' }, botTag(), h('b', null, 'Not enough people yet. Fill up with bots?')),
          h('div', { class: 'tiny muted' }, 'Everybody who waits for it comes along. Matches with bots never change ranked tiers.'),
          h('div', { class: 'row wrap', style: 'gap:8px' }, ...big.map((m) => btn(`Start ${MODES[m].name}`, { cls: 'primary sm', onClick: () => queue.fill(m) })), ...(queue.modes.includes('duel') ? [btn('Bot duel', { cls: 'sm', onClick: () => startBotFromQueue(kit) })] : []))));
      } else if (queue.offerBot) {
        box.append(h('div', { class: 'botoffer' },
          h('div', { class: 'row', style: 'gap:8px' }, botTag(), h('b', null, 'No one yet. Play a bot while you wait?')),
          h('div', { class: 'tiny muted' }, settings.s.ranked ? 'It does not change your tier. If a person queues before round 1 ends, you can switch to them.' : 'If a person queues before round 1 ends, you can switch to them.'),
          btn(`Bot duel: ${BOT_LEVELS[settings.s.botLevel]!.name}, ${KITS[kit].name}`, { cls: 'primary sm', onClick: () => startBotFromQueue(kit) })));
      }
      qline.append(box);
      return;
    }
    if (queue.state === 'vote') {
      qline.append(h('div', { class: 'qstate' }, h('div', { class: 'row', style: 'gap:8px' }, h('span', { class: 'live' }), h('b', null, 'Found: vote for the arena'))));
      return;
    }
    if (other) {
      qline.append(otherOffer(other));
      return;
    }
    const e = lobby.est;
    qline.append(h('div', { class: 'qidle' },
      icon('clock', 's'), h('b', null, e === null ? 'No one else online' : mode === 'quick' ? `Wait: about ${e} s` : `${waitFor(mode as PeopleMode)} waiting for this`),
      h('span', { class: 'muted' }, mode !== 'quick' ? (e === null ? 'You can fill up with bots at once.' : 'Not full after 15 s? You can fill up with bots.') : e === null ? 'You get a bot duel offer at once.' : 'No player after 15 s? You get a bot offer.'),
      waiting.length ? h('span', { class: 'heads', title: waiting.map((w) => w.nick).join(', ') }, ...waiting.slice(0, 4).map((w) => headImg(w.skin, 0))) : null));
  };

  /** A duel of your own against a bot: the same editor as in a custom lobby. */
  const ownBot = () => customBox({ title: 'Your own bot duel', yes: 'Start the duel', alone: true, setup: { ...settings.s.botSetup, map: settings.s.botSetup.map === 'vote' ? 'random' : settings.s.botSetup.map }, run: (s) => {
    settings.set('botSetup', s);
    nav.go('game', { mode: 'bot', level, bot: botById(settings.s.botPick)?.level === level ? settings.s.botPick : undefined, kit: s.kit, map: s.map, rules: s.rules });
  } });
  const drawBot = () => {
    const levels = h('div', { class: 'levels', role: 'radiogroup', 'aria-label': 'Bot level' });
    BOT_LEVELS.forEach((l, i) => {
      const b = h('button', { class: `lvl${i === level ? ' on' : ''}`, type: 'button', role: 'radio', 'aria-checked': String(i === level), style: `--l:${LEVEL_COLOR[i]}` },
        h('span', { class: 'lp', 'aria-hidden': 'true' }, ...[0, 1, 2, 3].map((n) => h('i', { class: n <= i ? 'f' : '' }))), h('b', null, l.name), h('small', null, `Reacts in ${l.reactMs} ms`));
      b.addEventListener('click', () => {
        if (level === i) return;
        level = i;
        settings.set('botLevel', i);
        if (botById(settings.s.botPick)?.level !== i) settings.set('botPick', '');
        sound.ui('toggle');
        drawAll();
      });
      levels.append(b);
    });
    const pool = botsAtLevel(level);
    const picked = pool.find((b) => b.id === settings.s.botPick) ?? null;
    const opps = h('div', { class: 'opps', role: 'radiogroup', 'aria-label': 'Opponent' });
    const opp = (id: string, face: Node, label: string, title: string) => {
      const on = (picked?.id ?? '') === id;
      const b = h('button', { class: `opp${on ? ' on' : ''}`, type: 'button', role: 'radio', 'aria-checked': String(on), title }, face, label);
      b.addEventListener('click', () => {
        settings.set('botPick', id);
        sound.ui('toggle');
        drawAll();
      });
      opps.append(b);
    };
    opp('', icon('people'), 'Any', `A different ${BOT_LEVELS[level]!.name} bot each duel`);
    for (const b of pool) opp(b.id, headImg(b.skin, 28), b.name, `${STYLE_NAMES[b.style]}: ${b.blurb}`);
    const prof = h('div', { class: 'botprof' });
    if (!picked) prof.append(h('span', { class: 'small muted' }, BOT_TEXT[level] ?? ''));
    else {
      const rec = settings.s.botRecord[picked.id];
      prof.append(
        h('div', { class: 'col', style: 'gap:3px;min-width:0;flex:1' },
          h('div', { class: 'row wrap', style: 'gap:8px' }, h('b', { class: 'kname' }, picked.name), h('span', { class: 'ichip' }, STYLE_NAMES[picked.style]),
            h('span', { class: 'ichip' }, item(KIT_ART[picked.kit], 'px ico s'), KITS[picked.kit].name)),
          h('span', { class: 'small' }, picked.blurb),
          h('span', { class: 'tiny dim' }, `Likes ${mapInfo(picked.map).name}. ${rec ? `You won ${rec[0]}, lost ${rec[1]}.` : 'Not played yet.'}`)),
        btn('Use their kit and map', {
          cls: 'sm', onClick: () => {
            kit = picked.kit;
            settings.set('lastKit', picked.kit);
            settings.set('botMap', picked.map);
            sound.ui('toggle');
            drawAll();
          },
        }));
    }
    const mapId = mapsFor('duel', kit).includes(settings.s.botMap) ? settings.s.botMap : 'random';
    panel.append(
      h('div', { class: 'ph' }, h('span', { class: 'itile' }, icon('target')), h('h3', null, 'Bot level'), h('span', { class: 'meta' }, botTag(), 'Never changes ranked tiers')),
      levels, opps, prof,
      h('div', { class: 'sublbl' }, 'Kit'),
      kitSlots(false),
      h('div', { class: 'prow' },
        h('button', { class: 'optbtn', type: 'button', onclick: () => openMaps(true) }, icon('search', 's'), `Map: ${mapId === 'random' ? (settings.s.favMaps.some((m) => ARENAS.includes(m)) ? 'random favorite' : 'random') : mapInfo(mapId).name}`),
        h('button', { class: 'optbtn own', type: 'button', 'data-own': '1', title: 'Your own kit, any arena and every rule, against a bot', onclick: () => ownBot() }, icon('hammer', 's'), 'Change everything'),
        h('span', { class: 'tiny dim', style: 'margin-left:auto' }, `${KITS[kit].name}, first to 3`)),
      mapStrip(true));
  };

  const drawTrain = () => {
    const tutBest = best('tutorial');
    const done = settings.s.tutorialDone;
    const sel = settings.s.homeLesson;
    const tut = h('button', { class: `lesson tut${sel === '' ? ' on' : ''}`, type: 'button' },
      h('span', { class: 'lk' }, icon('star')),
      h('span', { class: 'lt' }, h('b', null, 'Tutorial'), h('span', null, 'The basics, then you win a round. Under 3 minutes.')),
      h('span', { class: `bs${done ? ' met' : ''}` }, done ? (tutBest !== null ? `Done, best ${fmtTime(tutBest)}` : 'Skipped') : 'Not done yet'));
    tut.addEventListener('click', () => { settings.set('homeLesson', ''); sound.ui('toggle'); drawAll(); });
    tut.addEventListener('dblclick', () => start());
    const grid = h('div', { class: 'lessons' }, ...LESSONS.map((l) => {
      const b = best(l.id);
      const met = b !== null && b >= l.goal;
      const el = h('button', { class: `lesson${sel === l.id ? ' on' : ''}`, type: 'button', title: `${l.title}: ${l.goalText}`, style: `--k:${KIT_COLOR[l.kit]}` },
        h('span', { class: 'lk' }, h('img', { class: 'px', src: `/assets/items/${KIT_ART[l.kit]}.png`, alt: '' })),
        h('span', { class: 'lt' }, h('b', null, l.title), h('span', null, l.goalText)),
        h('span', { class: `bs${met ? ' met' : ''}` }, b === null ? 'Not tried' : met ? `✓ Best ${b}` : `Best ${b}`));
      el.addEventListener('click', () => { settings.set('homeLesson', l.id); sound.ui('toggle'); drawAll(); });
      el.addEventListener('dblclick', () => start());
      return el;
    }));
    panel.append(
      h('div', { class: 'ph' }, h('span', { class: 'itile' }, icon('star')), h('h3', null, 'Training'), h('span', { class: 'meta' }, 'On this computer, never ranked')),
      tut, h('div', { class: 'sublbl' }, 'Lessons: one skill per kit'), grid);
  };

  // ------------------------------------------------------------------ PLAY
  let playKey = '';
  let startWhenUp = false;
  const playSub = h('span', null);
  const drawPlay = () => {
    let busy = false;
    let ico = 'swords', label = 'PLAY', sub = '', off: string | null = null;
    if (isPeople(mode)) {
      const rk = wantsRanked(), ticked = queueKits(rk), looks = queue.state === 'idle' ? queueModes() : queue.modes, party = social.party;
      ico = ({ quick: 'swords', team: 'people', last: 'crown', ctf: 'flag', bed: 'bed' } as const)[mode];
      sub = looks.length === 1 && looks[0] === 'duel' ? `${rk ? 'Ranked' : 'Casual'}: ${ticked.length === 1 ? KITS[ticked[0]!].short : `${ticked.length} kits`}` : looks.map((m) => MODES[m].short).join(' + ');
      if (queue.state === 'queued') {
        label = 'SEARCHING';
        sub = `${fmtTime(queue.waitedS)}, click to cancel`;
        busy = true;
      } else if (queue.state === 'vote') {
        label = 'FOUND!';
        sub = 'Vote for a map';
        busy = true;
      } else if (lobby.connecting) sub = 'Connecting...';
      else if (!lobby.connected && mode !== 'quick') sub = `${MODES[modesOf(mode)[0]!].short} with bots`;
      else if (!lobby.connected) off = 'Not connected to the game server. Bot duels and training still work.';
      else if (mode !== 'quick' && party && party.members.length > 1 && party.leader !== u.username) off = 'Only the leader of your party can start this.';
    } else if (mode === 'bot') {
      ico = 'target';
      const picked = botById(settings.s.botPick);
      sub = `Bot duel: ${picked && picked.level === level ? `${picked.name}, ` : ''}${BOT_LEVELS[level]!.name}`;
    } else if (mode === 'custom') {
      ico = 'door';
      label = social.room ? 'OPEN' : 'CREATE';
      sub = social.room ? `Lobby ${social.room.code}` : `${settings.s.lobbyOpen ? 'Public' : 'Private'} lobby`;
      if (lobby.connecting) sub = 'Connecting...';
      else if (!lobby.connected) off = 'Not connected to the game server. Bot duels and training still work.';
    } else {
      ico = 'star';
      const l = LESSONS.find((x) => x.id === settings.s.homeLesson);
      label = 'START';
      sub = l ? `Lesson: ${l.title}` : 'Tutorial';
    }
    // The line that counts changes in place; the button itself is only made again for another mode or state.
    if (playSub.textContent !== sub) playSub.textContent = sub;
    const key = `${mode} ${ico} ${label} ${busy} ${off}`;
    if (key === playKey) return;
    playKey = key;
    clear(playBtn);
    playBtn.className = `bigplay m-${mode}${busy ? ' busy' : ''}`;
    playBtn.append(h('span', { class: 'ic' }, icon(ico)), h('b', null, label), h('span', { class: 'r' }, playSub, kbd('Enter')));
    disable(playBtn, off);
  };

  const start = () => {
    if (isPeople(mode)) {
      if (queue.state === 'queued') {
        queue.cancel();
        sound.ui('back');
        return;
      }
      if (queue.state !== 'idle') return;
      sound.ui('click');
      if (mode === 'quick') settings.set('lastMode', 'quickduel');
      // Without the server: with bots on this computer.
      if (mode !== 'quick' && !lobby.connected && !lobby.connecting) return queue.solo(modesOf(mode)[0]!);
      // Clicked while the first connection is on its way: it starts as soon as that is up.
      startWhenUp = lobby.connecting;
      if (startWhenUp) return;
      if (!queue.start()) toast("Can't reach the game server. Try a bot duel.", 'bad');
      return;
    }
    sound.ui('click');
    if (mode === 'bot') {
      settings.set('lastMode', 'bot');
      nav.go('game', { mode: 'bot', level, bot: botById(settings.s.botPick)?.level === level ? settings.s.botPick : undefined, kit, map: settings.s.botMap });
      return;
    }
    if (mode === 'custom') {
      createRoom();
      return;
    }
    const l = LESSONS.find((x) => x.id === settings.s.homeLesson);
    nav.go('game', l ? { mode: 'lesson', lesson: l.id } : { mode: 'tutorial' });
  };
  playBtn.addEventListener('click', start);
  startFn = start;
  pickFn = pick;

  let drawCustom: (() => void) | null = null;
  const drawAll = () => {
    kit = kitsHere().includes(settings.s.lastKit) ? settings.s.lastKit : queueKits(ranked())[0] ?? 'sword';
    tierKey = JSON.stringify(progress.mine?.tiers);
    drawCards();
    clear(panel);
    panel.className = `card mpanel p-${mode}`;
    qKey = '';
    drawCustom = null;
    if (mode === 'quick') drawQuick();
    else if (mode === 'team' || mode === 'last') drawCrowd();
    else if (mode === 'ctf') drawFlags();
    else if (mode === 'bed') drawBeds();
    else if (mode === 'custom') drawCustom = customPanel(panel);
    else if (mode === 'bot') drawBot();
    else drawTrain();
    drawPlay();
  };
  drawAll();

  // Live parts: the queue, who is waiting and online, without redrawing the panel (no flicker).
  let cardKey = '', partyKey = JSON.stringify([social.party?.leader, social.party?.members.map((x) => [x.username, x.online])]);
  const live = () => {
    if (startWhenUp && !lobby.connecting) {
      startWhenUp = false;
      if (isPeople(mode) && queue.state === 'idle') start();
    }
    drawLobby();
    drawQline();
    drawCustom?.();
    drawPlay();
    const k = `${lobby.connected} ${lobby.connecting} ${PEOPLE_MODES.map(waitFor).join()} ${lobby.rooms.length} ${social.room?.code}`;
    if (k !== cardKey) {
      cardKey = k;
      refreshCards();
    }
    const pk = JSON.stringify([social.party?.leader, social.party?.members.map((x) => [x.username, x.online])]);
    if (pk !== partyKey) {
      partyKey = pk;
      if (isPeople(mode) && mode !== 'quick') drawAll();
    }
  };
  ctx.cleanup(lobby.on(live));
  ctx.cleanup(queue.on(live));
  ctx.cleanup(social.on(live));
  live();
  if (p['autoQueue'] && queue.state === 'idle' && isPeople(mode)) start();

  // Free daily limit (section 41): say so before anyone queues.
  api<{ hoursLeft: number; resetAt: number }>('GET', '/api/status').then((s) => {
    if (ctx.gone || s.hoursLeft > 0.2) return;
    toast(`Today's free server time is almost used up. Online duels come back at ${new Date(s.resetAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}. Bot duels always work.`, 'info');
  }, () => {});

  const drawLast = (rows: HistoryRow[]) => {
    clear(lastFive);
    const people = rows.filter((r) => !r.bot).slice(0, 5);
    const any = people.length ? people : rows.slice(0, 5);
    if (!any.length) return;
    lastFive.append(h('span', null, people.length ? 'Last duels' : 'Last bot duels'),
      ...any.map((r) => h('i', { class: r.won ? 'w' : 'l', title: `${r.won ? 'Won' : 'Lost'} ${r.score[0]}-${r.score[1]} vs ${r.opponent}` }, r.won ? 'W' : 'L')));
  };
  api<{ rows: HistoryRow[] }>('GET', '/api/history').then((r) => !ctx.gone && drawLast(r.rows), () => {});

  ctx.root.append(h('div', { class: 'lobby' },
    h('div', { class: 'lleft' }, stats, stage, lobbyBox),
    h('div', { class: 'lright' }, boardLine(ctx.cleanup), cards, panel, h('div', { class: 'playwrap' }, playBtn))));
  for (const el of [stats, lobbyBox.parentElement!]) lobbySize.observe(el);

  const view = characterView(stage3d, account.skin, { poses: true });
  ctx.cleanup(() => view?.dispose());
  ctx.cleanup(settings.on((s2, ch) => ch.includes('skin') && view?.setSkin(s2.skin)));
  // Items earned while no result screen could show them (another computer, a closed tab), once the screen has settled.
  const tell = () => {
    if (ctx.gone || queue.state !== 'idle') return;
    if (progress.mine) return showWaiting();
    const off = progress.on(() => { if (!progress.mine) return; off(); tell(); });
    ctx.cleanup(off);
  };
  const waiting = setTimeout(tell, 900);
  ctx.cleanup(() => clearTimeout(waiting));
  ctx.cleanup(() => { startFn = null; pickFn = null; });
}

let startFn: (() => void) | null = null;
let pickFn: ((m: Mode) => void) | null = null;

/** Accept the bot offer: play a bot duel in the kit picked and stay open to a human for round 1 (section 20). */
function startBotFromQueue(kit: KitId): void {
  queue.cancel();
  settings.set('lastMode', 'quickduel');
  nav.go('game', { mode: 'bot', level: settings.s.botLevel, switchable: true, kit, map: settings.s.botMap });
}

function onKey(e: KeyboardEvent): boolean {
  if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return false;
  if (e.key === 'Escape' && queue.state === 'queued') {
    queue.cancel();
    sound.ui('back');
    return true;
  }
  if (e.key === 'Enter' && !(e.target instanceof HTMLButtonElement)) {
    startFn?.();
    return true;
  }
  const m = MODES_HERE[Number(e.key) - 1];
  if (m && pickFn) {
    pickFn(m);
    return true;
  }
  return false;
}

const HINTS: [string, string][] = [['Enter', 'Play'], ['1 to 8', 'Mode']];
// Home is the Play tab; "play" is the same screen (other screens and links open it by that name).
register({ id: 'home', title: 'Play', layout: 'menu', nav: 'play', root: true, auth: true, icon: 'swords', hints: HINTS, render, onKey });
register({ id: 'play', title: 'Play', layout: 'menu', nav: 'play', root: true, auth: true, icon: 'swords', hints: HINTS, render, onKey });

addSearch(() => account.user ? [
  { label: 'Home', hint: 'Pick a way to play', icon: 'swords', run: () => nav.reset('home') },
  { label: 'Quick Duel', hint: 'Find a person to duel, first to 3', icon: 'swords', keywords: 'play queue match sword axe shield mace spear uhc pot smp crystal nethop kit 1v1 pvp', run: () => nav.reset('home', { mode: 'quick', autoQueue: true }) },
  { label: 'Team Fight', hint: '2v2 or 3v3, first to 3 rounds', icon: 'people', keywords: 'team 2v2 3v3 squad friends party match pvp', run: () => nav.reset('home', { mode: 'team' }) },
  { label: 'Last One Standing', hint: 'Up to 12, everybody for themselves', icon: 'crown', keywords: 'ffa free for all battle royale shrinking last', run: () => nav.reset('home', { mode: 'last' }) },
  { label: 'Capture the Flag', hint: 'Bring their flag home, first to 3', icon: 'flag', keywords: 'ctf flags teams capture party match', run: () => nav.reset('home', { mode: 'ctf' }) },
  { label: 'BedWars', hint: 'Quick or Full: a shop, bridges and beds', icon: 'bed', keywords: 'bedwars bed wars shop bridge gems teams party match', run: () => nav.reset('home', { mode: 'bed' }) },
  ...BOT_LEVELS.map((l, i) => ({ label: `Bot duel: ${l.name}`, hint: `Against a computer player, ${KITS[settings.s.lastKit].name}`, icon: 'target', keywords: 'bot training practice', run: () => nav.go('game', { mode: 'bot', level: i, kit: settings.s.lastKit, map: settings.s.botMap }) })),
  { label: 'Tutorial', hint: 'The basics in under 3 minutes', icon: 'star', keywords: 'learn help how to play training lesson', run: () => nav.go('game', { mode: 'tutorial' }) },
  { label: 'Lessons', hint: 'One skill per kit, with a goal', icon: 'star', keywords: 'learn training practice lesson drill', run: () => nav.reset('home', { mode: 'train' }) },
  { label: 'Profile', hint: 'Stats and match history', icon: 'head', keywords: 'stats history wins', run: () => nav.go('profile') },
  { label: 'Rules and privacy', hint: 'What is allowed and what we keep', icon: 'lock', run: () => nav.go('rules') },
] : []);
