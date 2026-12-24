/**
 * Custom lobbies (spec sections 16, 19, 28, 30): the lobby itself with its seats (two for a duel, four or six for a team
 * fight, up to twelve for the others, in two to four teams for flags and beds; bots can sit in free ones), the bench for people who watch,
 * the kit, map and rules, ready and start, the host's controls, the code and the chat. Also what Home shows of them:
 * join with a code, the open lobbies with one-click Join, and the duels going on right now with Watch.
 */
import { h, botTag, btn, clear, copyText, disable, head as headEl, icon, item, runBusy } from '../core/dom.ts';
import { addSearch, addTopButton, confirmBox, errorBox, nav, popup, register, toast, type Ctx } from '../core/ui.ts';
import { account } from '../core/account.ts';
import { settings } from '../core/settings.ts';
import { sound } from '../core/sound.ts';
import { lobby } from '../net/lobby.ts';
import { social } from '../net/social.ts';
import { characterView, showMenuWorld, type CharacterView } from '../game/menu-scene.ts';
import { KIT_ART, KIT_COLOR } from '../game/kit-art.ts';
import { mapInfo } from '../game/map-info.ts';
import { ITEMS, KITS, anyKit, isKit, type ItemId, type KitId } from '../../../shared/src/config/game.ts';
import { MODES, cleanShape, isTeam, sidesOf, type ModeId, type Shape } from '../../../shared/src/config/modes.ts';
import { waresOf } from '../../../shared/src/config/bedwars.ts';
import { PEOPLE_MODES, cardOf, type PeopleMode } from '../net/lobby.ts';
import { teamIcon, teamName } from '../game/teams.ts';
import { warePic } from '../game/shop-panel.ts';
import { BOT_LEVELS } from '../../../shared/src/config/game.ts';
import { BOT_SKINS } from '../game/hosts.ts';
import { portrait } from './people.ts';
import { mapsFor } from '../../../shared/src/world/maps.ts';
import { SOCIAL, asKit, botSeat, type DuelSetup, type LiveMatch, type Person, type RoomLine, type RoomMember, type RoomView } from '../../../shared/src/social/social.ts';
import { chatView, type ChatView } from './chat.ts';
import { kitName, kitRow, mapPickName, ownTile, ruleWords, setupLine } from './duel-setup.ts';
import { customBox } from './custom-box.ts';
import { kitLine } from '../game/inventory.ts';
import { pickPerson } from './friends.ts';
import { headOf, mayWatch, nameEl, nameLine, openPerson, watchDuel } from './people.ts';

const me = () => account.user?.username ?? '';
/** The ways to play as the lobby lists them, and the mode each one starts with. */
const CARD_NAMES: Record<PeopleMode, string> = { quick: '1v1', team: 'Teams', last: 'Last One', ctf: 'Flags', bed: 'BedWars' };
const FIRST: Record<PeopleMode, ModeId> = { quick: 'duel', team: 'team2', last: 'last', ctf: 'ctf', bed: 'bedquick' };
/** A picture for the map: the arena, or a mix when it is voted on or random. */
/** The arena's picture; while it is still open, one this mode and kit are played on. */
const mapArt = (s: DuelSetup) => {
  const all = mapsFor(s.mode ?? 'duel', s.kit);
  return mapInfo(s.map !== 'vote' && s.map !== 'random' ? s.map : all.length < 6 ? all[0]! : 'dragons_rest').img;
};

// ------------------------------------------------------------------ the lobby

function render(ctx: Ctx): void {
  void showMenuWorld();
  lobby.connect();
  const code = String(ctx.params['code'] ?? '');
  if (code && social.room?.code !== code) social.roomDo('join', { code });
  if (!social.room) {
    // Reloaded, or opened by its code: the lobby arrives with the connection. If it does not, there is none.
    const wait = h('div', { class: 'card fempty hc-purple' }, h('span', { class: 'itile' }, icon('door')), h('b', null, 'Looking for the lobby'));
    ctx.root.append(wait);
    const off = social.on(() => {
      if (!social.room || ctx.gone) return;
      off();
      nav.replace('room');
    });
    ctx.cleanup(off);
    const t = setTimeout(() => {
      clear(wait);
      wait.append(h('span', { class: 'itile' }, icon('door')), h('b', null, 'You are not in a custom lobby'), h('p', { class: 'muted' }, 'Open one, or join one with its code.'), btn('To custom lobbies', { cls: 'primary', onClick: () => nav.reset('home', { mode: 'custom' }) }));
    }, lobby.connected ? 1500 : 6000);
    ctx.cleanup(() => clearTimeout(t));
    return;
  }

  const stage = h('div', { class: 'rstage' }), back = h('div', { class: 'rback' }), sides = h('div', { class: 'rsides' }), mid = h('div', { class: 'rmid' }), grid = h('div', { class: 'rgrid', hidden: true });
  stage.append(back, sides, mid, grid);
  const setup = h('div', { class: 'card rsetup hc-purple' }), go = h('button', { class: 'bigplay m-custom', type: 'button' });
  const codeCard = h('div', { class: 'card hc-purple rcode' }), people = h('div', { class: 'card hc-green rpeople' });
  const chat: ChatView = chatView('room');
  ctx.cleanup(() => chat.stop());
  const views: (CharacterView | null)[] = [null, null];
  const seatEls = [0, 1].map((i) => {
    const pic = h('div', { class: 'me3d', role: 'img' }), foot = h('div', { class: 'sfoot' });
    const el = h('div', { class: `rseat s${i}` }, pic, foot);
    sides.append(el);
    return { el, pic, foot, who: undefined as string | null | undefined };
  });

  const seated = (r: RoomView) => r.seats.indexOf(me());
  const act = (what: string, more: Record<string, unknown> = {}) => { sound.ui('click'); social.roomDo(what, more); };

  // ---------------------------------------------------------------- the seats
  const modeOf = (r: RoomView): ModeId => r.setup.mode ?? 'duel';
  /** Teams and players in each, in the modes where the host picks both. */
  const shapeFor = (r: RoomView): Shape | null => (MODES[modeOf(r)].goal ? cleanShape(modeOf(r), r.setup.shape) : null);
  /** Host: the bot's level goes up with each click, and out after the last one. */
  const botTools = (i: number, lv: number) => {
    const up = h('button', { class: 'icobtn', type: 'button', title: `Level: ${BOT_LEVELS[lv]!.name}. Click for the next.`, 'aria-label': 'Next level' }, icon('bars')), out = h('button', { class: 'icobtn', type: 'button', title: 'Take the bot out', 'aria-label': 'Take the bot out' }, icon('trash'));
    up.addEventListener('click', () => act('bot', { i, level: (lv + 1) % 4 }));
    out.addEventListener('click', () => act('bot', { i, level: -1 }));
    return h('span', { class: 'btools' }, up, out);
  };
  /** More than two: every seat is a card with a picture; the teams stand left and right. */
  const drawGrid = (r: RoomView) => {
    const mode = modeOf(r), host = r.host === me(), mine = seated(r), team = isTeam(mode), half = r.seats.length / 2, shape = shapeFor(r);
    const seat = (u: string | null, i: number) => {
      const lv = botSeat(u), m = lv < 0 && u ? r.members.find((x) => x.username === u) : undefined, col = shape ? `t${Math.floor(i / shape.per)}` : team ? (i < half ? 's0' : 's1') : '';
      if (m) {
        const pic = h('img', { class: 'gpic', alt: '' }), up = m.username === r.host || m.ready;
        void portrait(m, 4).then((src) => { if (src) pic.setAttribute('src', src); });
        const n = h('button', { class: 'sname', type: 'button' }, m.username === r.host ? icon('crown', 's') : null, nameEl(m));
        n.addEventListener('click', () => m.username !== me() && openPerson(m));
        return h('div', { class: `gseat ${col}${up ? ' ready' : ''}${m.online ? '' : ' away'}${m.username === me() ? ' me' : ''}`, 'data-seat': i }, pic, h('span', { class: 'gstx' }, n, h('span', { class: 'sready' }, !m.online ? 'Away' : m.username === r.host ? 'Host' : m.ready ? 'Ready' : 'Not ready')));
      }
      if (lv >= 0) {
        const pic = h('img', { class: 'gpic', alt: '' });
        void portrait({ username: '', nick: '', skin: BOT_SKINS[lv]! }, 4).then((src) => { if (src) pic.setAttribute('src', src); });
        return h('div', { class: `gseat isbot ready ${col}`, 'data-seat': i }, pic, h('span', { class: 'gstx' }, h('b', { class: 'sname' }, botTag()), h('span', { class: 'sready' }, BOT_LEVELS[lv]!.name)), host && !r.playing ? botTools(i, lv) : null);
      }
      const free = h('div', { class: `gseat empty ${col}`, 'data-seat': i }, h('span', { class: 'itile' }, icon('plus')));
      if (!r.playing) free.append(h('span', { class: 'gacts' }, mine < 0 ? btn('Sit', { cls: 'sm primary', onClick: () => act('seat', { i }) }) : btn('Move here', { cls: 'sm', onClick: () => act('seat', { i }) }), host ? btn('Bot', { cls: 'sm', icon: 'bot', onClick: () => act('bot', { i, level: settings.s.botLevel }) }) : null));
      return free;
    };
    const all = r.seats.map(seat);
    clear(grid);
    grid.className = `rgrid m-${mode}${shape ? ` goal n${shape.teams}${shape.per > 3 ? ' wide' : ''}` : ''}`;
    const mids = h('div', { class: 'gmid' }, shape && shape.teams > 2 ? null : team ? h('span', { class: 'vs' }, 'VS') : h('span', { class: 'gsum' }, `${r.seats.filter(Boolean).length} of ${MODES[mode].min} to ${MODES[mode].max}`));
    if (host && !r.playing) {
      if (r.seats.includes(null)) mids.append(btn('Fill with bots', { cls: 'sm', icon: 'bot', onClick: () => act('fill', { level: settings.s.botLevel }) }));
      if (team && (!shape || shape.teams === 2) && r.seats.some(Boolean)) mids.append(btn('Swap sides', { cls: 'sm', icon: 'redo', onClick: () => act('swap') }));
    }
    if (r.members.length < SOCIAL.roomSize && !r.playing) mids.append(btn('Invite', { cls: 'sm', icon: 'addfriend', onClick: () => invite() }));
    if (shape) {
      // Every team in its color: two stand left and right, more stand side by side.
      const teams = Array.from({ length: shape.teams }, (_, s) => h('div', { class: `gteam t${s}` }, h('div', { class: 'gth' }, icon(teamIcon(MODES[mode].goal!, s)), h('b', null, teamName(s))), h('div', { class: 'gside' }, ...all.slice(s * shape.per, (s + 1) * shape.per))));
      if (shape.teams === 2) grid.append(teams[0]!, mids, teams[1]!);
      else grid.append(h('div', { class: 'gteams' }, ...teams), mids);
    } else if (team) grid.append(h('div', { class: 'gside' }, ...all.slice(0, half)), mids, h('div', { class: 'gside' }, ...all.slice(half)));
    else grid.append(h('div', { class: 'gall' }, ...all), mids);
  };
  const drawSeats = (r: RoomView) => {
    const host = r.host === me(), mine = seated(r), two = r.seats.length === 2;
    sides.hidden = mid.hidden = !two;
    grid.hidden = two;
    // As an attribute: only then does the one-file game put its built-in picture here (tools/singlefile.mjs).
    back.setAttribute('style', `background-image:url(${mapArt(r.setup)})`);
    if (!two) {
      seatEls.forEach((s, i) => { s.who = undefined; views[i]?.dispose(); views[i] = null; });
      return drawGrid(r);
    }
    r.seats.forEach((u, i) => {
      const lv = botSeat(u), bot = lv >= 0 ? { username: '', nick: `${BOT_LEVELS[lv]!.name} bot`, skin: BOT_SKINS[lv]!, gear: '', ready: true, online: true } : null;
      const s = seatEls[i]!, m = bot ?? r.members.find((x) => x.username === u) ?? null;
      const look = m ? `${m.skin}|${m.gear}|${r.setup.kit}|${JSON.stringify(r.setup.rules.own ?? '')}` : null;
      if (s.who !== look) {
        s.who = look;
        views[i]?.dispose();
        views[i] = null;
        if (m) {
          const v = characterView(s.pic, m.skin || 's1', { yaw: i ? 26 : -26 });
          v?.model.setGear(m.gear ?? '');
          const k = r.setup.rules.own ? asKit(r.setup.rules.own) : KITS[r.setup.kit];
          v?.setHeld(k.hotbar.find((x) => !!x)?.[0] ?? null, k.offhand?.[0] ?? null);
          v?.model.setArmor(k.armor);
          views[i] = v;
        }
      }
      s.el.className = `rseat s${i}${m ? '' : ' empty'}${m && (m.ready || m.username === r.host) ? ' ready' : ''}${m && !m.online ? ' away' : ''}`;
      s.pic.setAttribute('aria-label', m ? `${m.nick}'s character` : 'Free seat');
      clear(s.foot);
      if (bot) s.foot.append(h('b', { class: 'sname' }, bot.nick), botTag(), ...(host && !r.playing ? [botTools(i, lv)] : []));
      else if (m) {
        const n = h('button', { class: 'sname', type: 'button', title: m.username === me() ? 'You' : `Open ${m.nick}'s card` }, m.username === r.host ? icon('crown', 's') : null, nameLine(m));
        n.addEventListener('click', () => m.username !== me() && openPerson(m));
        s.foot.append(n, h('span', { class: 'sready' }, !m.online ? 'Away' : m.username === r.host ? 'Host' : m.ready ? 'Ready' : 'Not ready'));
      } else {
        s.foot.append(h('span', { class: 'itile' }, icon('plus')), h('b', null, 'Free seat'));
        if (!r.playing) {
          if (mine < 0) s.foot.append(btn('Sit here', { cls: 'sm primary', onClick: () => act('seat', { i }) }));
          s.foot.append(btn('Invite', { cls: 'sm', icon: 'addfriend', onClick: () => invite() }));
          if (host) s.foot.append(btn('Bot', { cls: 'sm', icon: 'bot', onClick: () => act('bot', { i, level: settings.s.botLevel }) }));
        }
      }
    });
    clear(mid);
    mid.append(h('span', { class: 'vs' }, 'VS'));
    if (host && !r.playing && (r.seats[0] || r.seats[1])) {
      const sw = h('button', { class: 'icobtn', type: 'button', title: 'Swap sides', 'aria-label': 'Swap sides' }, icon('redo'));
      sw.addEventListener('click', () => act('swap'));
      mid.append(sw);
    }
  };
  const invite = () => pickPerson('Invite to your lobby', (p) => void social.invite('room', p.username), (p) => !social.room?.members.some((m) => m.username === p.username));

  // ---------------------------------------------------------------- kit, map, rules
  const change = (s: Partial<DuelSetup>) => {
    const r = social.room;
    if (!r) return;
    const next = { ...r.setup, ...s };
    // A normal kit leaves the one somebody built behind.
    if (next.kit !== 'custom' && next.rules.own) { const { own: _, ...rules } = next.rules; next.rules = rules; }
    settings.set('duelSetup', next);
    social.roomDo('setup', { setup: next });
  };
  /** The editor for all of it (custom-box.ts), opened where the click was. */
  const edit = (tab: 'kit' | 'arena' | 'rules') => customBox({ title: 'Your match', yes: 'Use this', setup: social.room!.setup, tab, run: (s) => change(s) });
  const drawSetup = (r: RoomView) => {
    const host = r.host === me(), locked = !host || !!r.playing, mode = modeOf(r), words = ruleWords(r.setup.rules, mode);
    clear(setup);
    // Which way to play: the seats follow.
    const to = (id: ModeId) => { if (id !== mode) { sound.ui('toggle'); change({ mode: id, shape: cleanShape(id, cardOf(id) === cardOf(mode) ? r.setup.shape : null), rules: { ...r.setup.rules, firstTo: MODES[id].firstTo as DuelSetup['rules']['firstTo'] } }); } };
    /** One choice out of a few. */
    const seg = <T extends string | number | boolean>(name: string, list: [T, string, string?][], now: T, set: (v: T) => void, cls = '', dataset = '') => h('div', { class: `seg ${cls}`, role: 'radiogroup', 'aria-label': name }, ...list.map(([v, label, tip]) => {
      const b = h('button', { type: 'button', class: v === now ? 'on' : '', role: 'radio', 'aria-checked': String(v === now), title: tip ?? null, ...(dataset ? { [`data-${dataset}`]: String(v) } : {}) }, cls === 'rmodes' ? icon(MODES[FIRST[v as PeopleMode]].icon, 's') : null, label);
      b.disabled = locked;
      b.addEventListener('click', () => { if (v !== now) set(v); });
      return b;
    }));
    const card = cardOf(mode), goal = MODES[mode].goal, shape = shapeFor(r);
    const modes = seg<PeopleMode>('Way to play', PEOPLE_MODES.map((c) => [c, CARD_NAMES[c], `${MODES[FIRST[c]].name}: ${MODES[FIRST[c]].rule}`]), card, (c) => to(FIRST[c]), 'rmodes', 'mode');
    const reshape = (s: Partial<Shape>) => { sound.ui('toggle'); change({ shape: cleanShape(mode, { ...shape, ...s }) }); };
    const opt = (name: string, el: HTMLElement) => h('span', { class: 'ropt' }, h('span', null, name), el);
    // What only this way to play has: the size of the teams, which shop, things to pick up.
    const opts = card === 'team' ? [opt('Size', seg<ModeId>('Size', [['team2', '2v2'], ['team3', '3v3']], mode, to, '', 'size'))]
      : goal === 'flag' ? [opt('Size', seg('Size', MODES.ctf.shapes!.per.map((n): [number, string] => [n, `${n}v${n}`]), shape!.per, (per) => reshape({ per }), '', 'per'))]
      : goal === 'bed' ? [opt('Shop', seg<ModeId>('Shop', [['bedquick', 'Quick', MODES.bedquick.rule], ['bedfull', 'Full', MODES.bedfull.rule]], mode, to, '', 'size')),
        opt('Teams', seg('Teams', MODES[mode].shapes!.teams.map((n): [number, string] => [n, String(n)]), shape!.teams, (teams) => reshape({ teams, per: Math.min(shape!.per, Math.floor(MODES[mode].max / teams)) }), '', 'teams')),
        opt('In each', seg('Players in each team', MODES[mode].shapes!.per.filter((n) => n * shape!.teams <= MODES[mode].max).map((n): [number, string] => [n, String(n)]), shape!.per, (per) => reshape({ per }), '', 'per'))] : [];
    const map = h('button', { class: 'rmap', type: 'button', style: `background-image:url(${mapArt(r.setup)})`, title: host ? 'Change the map' : 'The host picks the map' }, h('span', { class: 't' }, h('b', null, mapPickName(r.setup.map, mode)), h('span', null, r.setup.map === 'vote' ? (mode === 'duel' ? '10 seconds to vote' : goal ? 'One of two, 10 s' : 'One of three, 10 s') : r.setup.map === 'random' ? 'Never the last one' : mapInfo(r.setup.map).theme)));
    if (!locked) map.append(h('span', { class: 'redit' }, icon('pencil', 's')));
    map.disabled = locked;
    map.addEventListener('click', () => edit('arena'));
    const rules = h('button', { class: 'rrules', type: 'button', title: host ? 'Change the rules' : 'The host sets the rules' }, h('b', null, words.length ? words[0]! : goal === 'bed' ? 'Last team standing' : `First to ${MODES[mode].firstTo}`), h('span', null, words.length > 1 ? words.slice(1).join(', ') : words.length ? 'Everything else normal' : 'Normal rules, counts for your record'));
    if (!locked) rules.append(h('span', { class: 'redit' }, icon('pencil', 's')));
    rules.disabled = locked;
    rules.addEventListener('click', () => edit('rules'));
    // A kit somebody built: the last tile. For the host it opens the editor, for the others it says what is in it.
    const own = r.setup.rules.own, ownKit = own ? ownTile(own, true) : locked ? null : h('button', { class: 'kslot addkit', type: 'button', title: 'Build a kit from anything in the game' }, icon('hammer'), h('span', { class: 'kn' }, 'Build'));
    if (ownKit) {
      ownKit.disabled = locked;
      ownKit.addEventListener('click', () => edit('kit'));
    }
    // The kit: the host's for everybody; in Capture the Flag everybody picks their own; in BedWars the shop has it all.
    const kits = goal === 'bed' ? h('div', { class: 'rshop' }, h('span', { class: 'tiny dim' }, 'Everybody starts with a wooden sword. In the shop:'), h('span', { class: 'khot' }, ...waresOf(mode === 'bedfull' ? 'full' : 'quick').map((w) => h('span', { class: 'hs', title: w.name }, h('img', { class: 'px', src: `/assets/${warePic(w.id)}.png`, alt: w.name })))))
      : goal === 'flag' ? own ? null : kitRow(() => settings.s.lastKit, (kit) => { settings.set('lastKit', kit); drawSetup(r); }, false, mode, ownKit) : own ? null : kitRow(() => r.setup.kit, (kit) => change({ kit }), locked, mode, ownKit);
    setup.append(h('div', { class: 'ph' }, h('span', { class: 'itile' }, icon(goal ? MODES[mode].icon : 'chest')), h('h3', null, own ? own.name : goal === 'flag' ? `Your kit: ${KITS[settings.s.lastKit].name}` : goal ? MODES[mode].name : KITS[r.setup.kit].name), h('span', { class: 'meta' }, modes)),
      opts.length ? h('div', { class: 'ropts' }, ...opts) : '',
      h('div', { class: 'rpick' }, h('div', { class: 'rkits' }, own && goal !== 'bed' ? h('div', { class: 'rown' }, h('div', { class: 'kslots' }, ownKit), h('div', { class: 'col', style: 'gap:8px;min-width:0' }, kitLine(asKit(own)), h('span', { class: 'tiny muted' }, locked ? 'Everybody plays with this kit.' : 'Everybody plays with this kit. Click it to change it, or to take another.'))) : kits), map, rules));
  };

  // ---------------------------------------------------------------- the code, and who may find the lobby
  const drawCode = (r: RoomView) => {
    const host = r.host === me();
    clear(codeCard);
    const seg = h('div', { class: 'seg', role: 'radiogroup', 'aria-label': 'Who can find this lobby' });
    for (const [on, label, tip] of [[true, 'Public', 'Everybody sees it in the list and can join'], [false, 'Private', 'Only with the code or an invite']] as const) {
      const b = h('button', { type: 'button', class: r.open === on ? 'on' : '', role: 'radio', 'aria-checked': String(r.open === on), title: tip }, label);
      b.disabled = !host;
      b.addEventListener('click', () => { if (r.open !== on) { settings.set('lobbyOpen', on); act('open', { on }); } });
      seg.append(b);
    }
    const copy = btn('Copy', { cls: 'sm', icon: 'copy', onClick: async () => { toast(await copyText(r.code) ? 'Lobby code copied. Send it to your friends.' : 'Could not copy the code.', 'good'); } });
    codeCard.append(h('div', { class: 'ph' }, h('span', { class: 'itile' }, icon('key')), h('h3', null, 'Code'), h('span', { class: 'meta' }, seg)),
      h('div', { class: 'fcode six' }, ...[...r.code].map((c) => h('span', { class: 'num' }, c)), copy));
  };

  // ---------------------------------------------------------------- everybody in the lobby
  const drawPeople = (r: RoomView) => {
    const host = r.host === me();
    clear(people);
    people.append(h('div', { class: 'ph' }, h('span', { class: 'itile' }, icon('people')), h('h3', null, `${r.members.length} of ${SOCIAL.roomSize} here`), h('span', { class: 'meta' }, btn('Invite', { cls: 'sm', icon: 'addfriend', onClick: invite }))));
    const list = h('ul', { class: 'flist' });
    for (const m of r.members) list.append(memberRow(r, m, host));
    people.append(list);
  };
  const memberRow = (r: RoomView, m: RoomMember, host: boolean) => {
    const at = r.seats.indexOf(m.username), mine = m.username === me();
    const name = h('button', { class: 'who', type: 'button' }, nameLine(m), h('span', { class: 'stt' }, !m.online ? 'Away' : at >= 0 ? (r.playing ? (modeOf(r) === 'duel' ? 'In the duel' : 'Playing') : `Seat ${at + 1}`) : 'Watching'));
    name.addEventListener('click', () => !mine && openPerson(m));
    const tools = h('div', { class: 'pbtns' });
    const tool = (ico: string, title: string, run: () => void) => {
      const b = h('button', { class: 'icobtn', type: 'button', title, 'aria-label': title }, icon(ico));
      b.addEventListener('click', run);
      tools.append(b);
    };
    if (!host && mine && at >= 0 && !r.playing) tool('eye', 'Watch instead', () => act('seat', { i: -1 }));
    if (host && !r.playing) {
      if (at >= 0) tool('eye', mine ? 'Watch instead' : `${m.nick} watches`, () => act('sit', { who: m.username }));
      else if (r.seats.includes(null)) tool('swords', mine ? 'Take a seat' : `Give ${m.nick} a seat`, () => act('sit', { who: m.username }));
      if (!mine) {
        tool('crown', `Make ${m.nick} the host`, () => act('host', { who: m.username }));
        tool('door', `Take ${m.nick} out`, async () => { if (await confirmBox(`Take ${m.nick} out?`, 'They can not come back into this lobby.', 'Take out', true)) act('kick', { who: m.username }); });
      }
    }
    return h('li', { class: `frow ${!m.online ? 'off' : at >= 0 ? 'on' : 'game'}`, style: `--k:${!m.online ? '#59617f' : at >= 0 ? 'var(--c-purple)' : 'var(--qd)'}`, 'data-user': m.username }, headOf(m, 34, null), name, m.username === r.host ? h('span', { class: 'crownmark', title: 'Host' }, icon('crown', 's')) : null, tools);
  };

  // ---------------------------------------------------------------- the big button
  let goKey = '';
  const drawGo = (r: RoomView) => {
    const mine = seated(r), host = r.host === me(), mode = modeOf(r), taken = r.seats.filter(Boolean).length, word = mode === 'duel' ? 'duel' : 'match';
    const other = r.members.find((m) => r.seats.includes(m.username) && m.username !== me());
    const ready = r.members.find((m) => m.username === me())?.ready ?? false, live = lobby.live.find((l) => l.id === r.playing);
    const missing = r.members.filter((m) => r.seats.includes(m.username) && m.username !== r.host && !m.ready);
    let label = 'READY', sub = setupLine(r.setup), ico = 'check', run: () => void = () => act('ready', { on: !ready }), off: string | null = null, busy = false;
    if (r.playing) {
      label = 'WATCH'; ico = 'eye';
      sub = live ? (live.mode ? (live.mode === 'last' || MODES[live.mode].goal === 'bed' ? `${MODES[live.mode].name}, ${live.players.length} players` : `${MODES[live.mode].name}, ${live.score[0]}-${live.score[1]}`) : `${live.players[0]?.nick} ${live.score[0]}-${live.score[1]} ${live.players[1]?.nick}`) : `The ${word} is on`;
      run = () => watch(r);
      if (mine >= 0) { label = mode === 'duel' ? 'DUEL ON' : 'MATCH ON'; off = `Your ${word} is running.`; }
    } else if (host) {
      label = 'START'; ico = 'swords';
      run = () => act('start');
      if (mode === 'last' ? taken < MODES.last.min : r.seats.includes(null)) off = mode === 'duel' ? 'Both seats must be taken.' : mode === 'last' ? `At least ${MODES.last.min} have to play. Bots count.` : 'Every seat must be taken. Bots count.';
      else if (missing.length) off = `${missing.map((m) => m.nick).join(' and ')} ${missing.length > 1 ? 'are' : 'is'} not ready yet.`;
      if (off) sub = off;
    } else if (mine < 0) {
      label = r.seats.includes(null) ? 'SIT DOWN' : 'WATCHING'; ico = r.seats.includes(null) ? 'swords' : 'eye';
      run = () => act('seat', { i: r.seats.indexOf(null) });
      if (!r.seats.includes(null)) { off = `Every seat is taken. You watch the ${word} when it starts.`; sub = 'You watch when it starts'; }
    } else if (ready) {
      label = 'READY!'; busy = true;
      sub = `Waiting for ${r.members.find((m) => m.username === r.host)?.nick ?? 'the host'}`;
    } else if (!other) sub = 'Press when you are ready';
    const k = `${label}|${sub}|${off}|${busy}`;
    goRun = run;
    if (k === goKey) return;
    goKey = k;
    go.className = `bigplay m-custom${busy ? ' busy' : ''}`;
    clear(go);
    go.append(h('span', { class: 'ic' }, icon(ico)), h('b', null, label), h('span', { class: 'r' }, h('span', null, sub), h('span', { class: 'kbd' }, 'Enter')));
    disable(go, off);
  };
  let goRun: () => void = () => {};
  go.addEventListener('click', () => goRun());
  press = () => { if (!go.disabled) goRun(); };
  ctx.cleanup(() => { press = null; });

  /** Watch this lobby's duel: the live list may still be on its way when it has just started. */
  const watch = (r: RoomView) => {
    const l = lobby.live.find((x) => x.id === r.playing);
    const mode = modeOf(r), p = r.seats.flatMap((u): (Person & { bot?: boolean })[] => { const m = r.members.find((x) => x.username === u); return m ? [m] : u ? [{ username: '', nick: 'Bot', skin: 's3', bot: true }] : []; });
    const table = mode === 'duel' ? {} : { mode, sides: sidesOf(mode, p.length, shapeFor(r)?.teams) };
    if (r.playing) watchDuel(l ?? { ...table, id: r.playing, kit: r.setup.kit, map: '', players: p, score: [0, 0], since: Date.now(), watchers: 0, custom: true, watch: 'all' });
  };

  // ---------------------------------------------------------------- live
  let was = social.room.playing, key = '';
  const draw = () => {
    const r = social.room;
    if (!r) return;
    const k = JSON.stringify([r, lobby.live.find((l) => l.id === r.playing)?.score]);
    if (k === key) return;
    key = k;
    drawSeats(r);
    drawSetup(r);
    drawCode(r);
    drawPeople(r);
    drawGo(r);
    // The bench comes along on its own when the duel starts.
    if (r.playing && r.playing !== was && seated(r) < 0 && settings.s.benchWatch) watch(r);
    was = r.playing;
  };
  ctx.cleanup(social.on(() => {
    if (!social.room) {
      if (!ctx.gone && nav.id === 'room') nav.reset('home', { mode: 'custom' });
      return;
    }
    draw();
  }));
  ctx.cleanup(lobby.on(draw));
  ctx.cleanup(() => { for (const v of views) v?.dispose(); });
  const leave = btn('Leave the lobby', { cls: 'ghost sm', icon: 'door', onClick: () => act('leave') });
  document.querySelector('.topbar')?.append(leave);
  ctx.root.append(h('div', { class: 'room' }, h('div', { class: 'rleft' }, stage, setup, go), h('div', { class: 'rright' }, codeCard, people, h('div', { class: 'card hc-blue rchat' }, h('div', { class: 'ph' }, h('span', { class: 'itile' }, icon('chat')), h('h3', null, 'Lobby chat')), chat.el))));
  draw();
}
let press: (() => void) | null = null;

register({
  id: 'room', title: 'Custom lobby', layout: 'menu', nav: 'play', auth: true, icon: 'door', hints: [['Enter', 'Ready or start']], render,
  onKey(e) {
    if (e.key !== 'Enter' || e.target instanceof HTMLInputElement || e.target instanceof HTMLButtonElement || !press) return false;
    press();
    return true;
  },
});

// While I am in a lobby and look at something else, the top bar has the way back to it.
addTopButton((keep) => {
  const b = h('button', { class: 'mechip roomchip', type: 'button', hidden: true, title: 'Back to your custom lobby' });
  b.addEventListener('click', () => { sound.ui('click'); nav.go('room'); });
  const fill = () => {
    const r = social.room, show = !!r && nav.id !== 'room';
    b.hidden = !show;
    if (!r || !show) return;
    clear(b);
    b.append(icon('door'), h('span', null, h('b', null, 'Lobby'), h('span', { class: 'w' }, `${r.members.length} of ${SOCIAL.roomSize}`)));
  };
  fill();
  keep(social.on(() => b.isConnected && fill()));
  keep(nav.watch(() => b.isConnected && fill()));
  return b;
});

// ------------------------------------------------------------------ on Home

/** Join with a code: six letters, typed or pasted. */
function joinBox(): HTMLElement {
  const inp = h('input', { class: 'field codein num', type: 'text', maxlength: '12', placeholder: 'CODE', 'aria-label': 'Lobby code', autocomplete: 'off', spellcheck: 'false', autocapitalize: 'characters' });
  const b = h('button', { class: 'btn primary', type: 'submit' }, icon('door', 's'), h('span', null, 'Join'));
  const f = h('form', { class: 'row joinrow' }, h('span', { class: 'itile sm hc-purple' }, icon('key')), h('b', null, 'Got a code?'), inp, b);
  inp.addEventListener('input', () => { inp.value = inp.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, SOCIAL.codeLen); });
  f.addEventListener('submit', (e) => {
    e.preventDefault();
    if (inp.value.length < SOCIAL.codeLen) {
      toast(`A lobby code has ${SOCIAL.codeLen} letters and numbers.`, 'info');
      inp.focus();
      return;
    }
    void runBusy(b, async () => { sound.ui('click'); social.roomDo('join', { code: inp.value }); });
  });
  return f;
}

function roomRow(r: RoomLine): HTMLElement {
  const kit = anyKit(r.kit) ? r.kit : 'sword', own = r.rules.own, mode = r.mode ?? 'duel', words = ruleWords(r.rules, mode), goal = MODES[mode].goal, sh = goal ? cleanShape(mode, r.shape) : null;
  const el = h('li', { class: 'frow lob', style: `--k:${KIT_COLOR[kit]}`, 'data-code': r.code }, h('span', { class: 'kpic' }, goal ? icon(MODES[mode].icon) : item(own ? ITEMS[own.icon].sprite : KIT_ART[kit])),
    h('span', { class: 'who' }, h('b', { class: 'nm' }, `${r.host.nick}'s lobby`), h('span', { class: 'stt' }, [...(mode === 'duel' ? [] : [MODES[mode].short]), sh ? (goal === 'flag' ? `${sh.per}v${sh.per}` : `${sh.teams} teams of ${sh.per}`) : kitName(kit, own), mapPickName(r.map, mode), ...(words.length || goal === 'bed' ? words : [`First to ${MODES[mode].firstTo}`])].join(', '))),
    h('span', { class: 'vsrec num', title: 'Players in the lobby' }, icon('people', 's'), `${r.players}/${SOCIAL.roomSize}`));
  const full = r.players >= SOCIAL.roomSize;
  const b = btn(full ? 'Full' : r.seatsFree && !r.playing ? 'Join' : 'Watch', { cls: `sm ${full ? '' : 'primary'}`, icon: r.seatsFree && !r.playing ? 'swords' : 'eye', onClick: () => void social.roomDo('join', { code: r.code }) });
  disable(b, full ? 'This lobby is full.' : null);
  el.append(b);
  return el;
}

/** A duel going on: both players, the score, and Watch when both allow it. */
export function liveRow(l: LiveMatch): HTMLElement {
  const kit = anyKit(l.kit) ? l.kit : 'sword', pic = l.own && ITEMS[l.own.icon as ItemId] ? ITEMS[l.own.icon as ItemId].sprite : KIT_ART[kit], [a, b] = l.players, ok = mayWatch(l);
  const goal = l.mode ? MODES[l.mode].goal : undefined;
  const where = `${goal ? '' : `${kitName(kit, l.own)} on `}${mapInfo(l.map).name}${l.watchers ? `, ${l.watchers} watching` : ''}`;
  const w = btn('Watch', { cls: 'sm', icon: 'eye', onClick: () => watchDuel(l) });
  disable(w, ok ? null : 'These players do not let everybody watch.');
  if (l.mode && l.sides) {
    const side = (s: number) => l.players.filter((_, i) => l.sides![i] === s).map((p) => headEl(p.skin, 20));
    return h('li', { class: 'frow lob', style: `--k:${KIT_COLOR[kit]}`, 'data-live': l.id }, h('span', { class: 'kpic' }, icon(MODES[l.mode].icon)), h('span', { class: 'who' },
      h('span', { class: 'lvs' }, h('b', { class: 'nm' }, MODES[l.mode].name), ...(isTeam(l.mode) && goal !== 'bed' ? [...side(0), h('span', { class: 'num sc' }, `${l.score[0]}-${l.score[1]}`), ...side(1)] : goal ? [h('span', { class: 'num sc' }, `${Math.max(...l.sides) + 1} teams`)] : [h('span', { class: 'num sc' }, `${l.players.length} players`)])), h('span', { class: 'stt' }, where)), w);
  }
  return h('li', { class: 'frow lob', style: `--k:${KIT_COLOR[kit]}`, 'data-live': l.id }, h('span', { class: 'kpic' }, item(pic)),
    h('span', { class: 'who' }, h('span', { class: 'lvs' }, a ? headEl(a.skin, 22) : null, h('b', { class: 'nm' }, a?.nick ?? ''), h('span', { class: 'num sc' }, `${l.score[0]}-${l.score[1]}`), h('b', { class: 'nm' }, b?.nick ?? ''), b ? headEl(b.skin, 22) : null),
      h('span', { class: 'stt' }, where)), w);
}

/** The Custom panel on Home. Returns what to call when something changed. */
export function customPanel(panel: HTMLElement): () => void {
  const list = h('div', { class: 'col lists' }), top = h('div');
  panel.append(h('div', { class: 'ph' }, h('span', { class: 'itile' }, icon('door')), h('h3', null, 'Custom lobbies'), h('span', { class: 'meta' }, `Duels, teams or everybody, up to ${SOCIAL.roomSize}`)), top, list);
  let key = '';
  const draw = () => {
    const r = social.room;
    const k = JSON.stringify([lobby.connected, lobby.connecting, lobby.problem, r && [r.code, r.members.length, r.host], lobby.rooms, lobby.live, social.list?.friends.length]);
    if (k === key) return;
    key = k;
    clear(top);
    clear(list);
    if (lobby.connecting) return;
    if (!lobby.connected) {
      top.append(errorBox(lobby.problem || "Can't reach the game server. Bot duels still work.", () => lobby.refresh()));
      return;
    }
    if (r) top.append(h('div', { class: 'row joinrow' }, h('span', { class: 'itile sm hc-purple' }, icon('door')),
      h('span', { class: 'who' }, h('b', null, r.host === me() ? 'Your lobby is open' : `You are in ${r.members.find((m) => m.username === r.host)?.nick ?? 'a'}'s lobby`), h('span', { class: 'stt' }, `${r.members.length} of ${SOCIAL.roomSize} here, code `, h('b', { class: 'num' }, r.code))),
      btn('Leave', { cls: 'sm', onClick: () => void social.roomDo('leave') })));
    else top.append(joinBox());
    const others = lobby.rooms.filter((x) => x.code !== r?.code);
    list.append(h('h3', { class: 'kh hc-purple' }, r ? 'Other open lobbies' : 'Open lobbies', h('span', { class: 'khm num' }, String(others.length))));
    if (others.length) list.append(h('ul', { class: 'flist' }, ...others.map(roomRow)));
    else list.append(h('div', { class: 'lnone' }, icon('door'), h('span', null, h('b', null, 'No open lobbies right now'), r ? 'Yours is the only one.' : 'Create one: it shows here for everybody until you make it private.')));
    list.append(h('h3', { class: 'kh hc-red' }, 'Matches right now', h('span', { class: 'khm num' }, String(lobby.live.length))));
    if (lobby.live.length) list.append(h('ul', { class: 'flist' }, ...lobby.live.map(liveRow)));
    else list.append(h('p', { class: 'lline' }, icon('eye', 's'), 'Nobody is playing right now. Matches show here while they run.'));
  };
  draw();
  return draw;
}

/** Create a lobby with the last setup (or go back into the one I am in). */
export function createRoom(): void {
  if (social.room) {
    nav.go('room');
    return;
  }
  social.roomDo('create', { open: settings.s.lobbyOpen, setup: settings.s.duelSetup });
}

addSearch(() => account.user ? [
  { label: 'Custom lobby', hint: social.room ? 'Back to your lobby' : 'Your own match with a code, rules and people watching', icon: 'door', keywords: 'private public room create join code host rules', run: () => (social.room ? nav.go('room') : nav.reset('home', { mode: 'custom' })) },
  { label: 'Watch a duel', hint: 'The duels going on right now', icon: 'eye', keywords: 'spectate live stream', run: () => nav.reset('home', { mode: 'custom' }) },
] : []);
