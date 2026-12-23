/**
 * Custom lobbies (spec sections 16, 19, 28, 30): the lobby itself with its two seats, the bench for people who watch,
 * the kit, map and rules, ready and start, the host's controls, the code and the chat. Also what Home shows of them:
 * join with a code, the open lobbies with one-click Join, and the duels going on right now with Watch.
 */
import { h, btn, clear, copyText, disable, head as headEl, icon, item, runBusy } from '../core/dom.ts';
import { addSearch, addTopButton, confirmBox, errorBox, nav, popup, register, toast, type Ctx } from '../core/ui.ts';
import { account } from '../core/account.ts';
import { settings } from '../core/settings.ts';
import { sound } from '../core/sound.ts';
import { lobby } from '../net/lobby.ts';
import { social } from '../net/social.ts';
import { characterView, showMenuWorld, type CharacterView } from '../game/menu-scene.ts';
import { KIT_ART, KIT_COLOR } from '../game/kit-art.ts';
import { mapInfo } from '../game/map-info.ts';
import { KITS, isKit, type KitId } from '../../../shared/src/config/game.ts';
import { SOCIAL, type DuelSetup, type LiveMatch, type RoomLine, type RoomMember, type RoomView } from '../../../shared/src/social/social.ts';
import { chatView, type ChatView } from './chat.ts';
import { countsNote, kitRow, mapBox, mapPickName, ruleRows, ruleWords, setupLine } from './duel-setup.ts';
import { pickPerson } from './friends.ts';
import { headOf, mayWatch, nameEl, openPerson, watchDuel } from './people.ts';

const me = () => account.user?.username ?? '';
/** A picture for the map: the arena, or a mix when it is voted on or random. */
const mapArt = (m: string) => (m === 'vote' || m === 'random' ? '/assets/map-highland_isle.jpg' : mapInfo(m).img);
const mainItem = (kit: KitId) => KITS[kit].hotbar[0]?.[0] ?? null;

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

  const stage = h('div', { class: 'rstage' }), back = h('div', { class: 'rback' }), sides = h('div', { class: 'rsides' }), mid = h('div', { class: 'rmid' });
  stage.append(back, sides, mid);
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

  // ---------------------------------------------------------------- the two seats
  const drawSeats = (r: RoomView) => {
    const host = r.host === me(), mine = seated(r);
    r.seats.forEach((u, i) => {
      const s = seatEls[i]!, m = r.members.find((x) => x.username === u) ?? null;
      const look = m ? `${m.skin}|${m.gear}|${r.setup.kit}` : null;
      if (s.who !== look) {
        s.who = look;
        views[i]?.dispose();
        views[i] = null;
        if (m) {
          const v = characterView(s.pic, m.skin || 's1', { yaw: i ? 26 : -26 });
          v?.model.setGear(m.gear ?? '');
          v?.setHeld(mainItem(r.setup.kit), KITS[r.setup.kit].offhand?.[0] ?? null);
          views[i] = v;
        }
      }
      s.el.className = `rseat s${i}${m ? '' : ' empty'}${m && (m.ready || m.username === r.host) ? ' ready' : ''}${m && !m.online ? ' away' : ''}`;
      s.pic.setAttribute('aria-label', m ? `${m.nick}'s character` : 'Free seat');
      clear(s.foot);
      if (m) {
        const n = h('button', { class: 'sname', type: 'button', title: m.username === me() ? 'You' : `Open ${m.nick}'s card` }, m.username === r.host ? icon('crown', 's') : null, nameEl(m));
        n.addEventListener('click', () => m.username !== me() && openPerson(m));
        s.foot.append(n, h('span', { class: 'sready' }, !m.online ? 'Away' : m.username === r.host ? 'Host' : m.ready ? 'Ready' : 'Not ready'));
      } else {
        s.foot.append(h('span', { class: 'itile' }, icon('plus')), h('b', null, 'Free seat'));
        if (!r.playing) {
          if (mine < 0) s.foot.append(btn('Sit here', { cls: 'sm primary', onClick: () => act('seat', { i }) }));
          s.foot.append(btn('Invite', { cls: 'sm', icon: 'addfriend', onClick: () => invite() }));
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
    // As an attribute: only then does the one-file game put its built-in picture here (tools/singlefile.mjs).
    back.setAttribute('style', `background-image:url(${mapArt(r.setup.map)})`);
  };
  const invite = () => pickPerson('Invite to your lobby', (p) => void social.invite('room', p.username), (p) => !social.room?.members.some((m) => m.username === p.username));

  // ---------------------------------------------------------------- kit, map, rules
  const change = (s: Partial<DuelSetup>) => {
    const r = social.room;
    if (!r) return;
    const next = { ...r.setup, ...s };
    settings.set('duelSetup', next);
    social.roomDo('setup', { setup: next });
  };
  const rulesBox = () => {
    let cur = structuredClone(social.room!.setup.rules);
    const box = h('div', { class: 'col', style: 'gap:10px' });
    const draw = () => { clear(box); box.append(ruleRows(() => cur, (x) => { cur = x; draw(); }), countsNote(cur)); };
    draw();
    popup.show({ title: 'Rules', icon: 'gear', body: box, wide: true, actions: [{ label: 'Cancel', cls: 'ghost' }, { label: 'Use these rules', cls: 'primary', run: () => change({ rules: cur }) }] });
  };
  const drawSetup = (r: RoomView) => {
    const host = r.host === me(), locked = !host || !!r.playing, words = ruleWords(r.setup.rules);
    clear(setup);
    const map = h('button', { class: 'rmap', type: 'button', style: `background-image:url(${mapArt(r.setup.map)})`, title: host ? 'Change the map' : 'The host picks the map' }, h('span', { class: 't' }, h('b', null, mapPickName(r.setup.map)), h('span', null, r.setup.map === 'vote' ? '10 seconds to vote' : r.setup.map === 'random' ? 'Never the last one' : mapInfo(r.setup.map).theme)));
    map.disabled = locked;
    map.addEventListener('click', () => mapBox(r.setup.map, (m) => change({ map: m })));
    const rules = h('button', { class: 'rrules', type: 'button', title: host ? 'Change the rules' : 'The host sets the rules' }, h('b', null, words.length ? words[0]! : 'First to 3'), h('span', null, words.length > 1 ? words.slice(1).join(', ') : words.length ? 'Everything else normal' : 'Normal rules, counts for your record'));
    rules.disabled = locked;
    rules.addEventListener('click', rulesBox);
    setup.append(h('div', { class: 'ph' }, h('span', { class: 'itile' }, icon('chest')), h('h3', null, KITS[r.setup.kit].name), h('span', { class: 'meta' }, host ? 'You pick, everybody sees it' : `${r.members.find((m) => m.username === r.host)?.nick ?? 'The host'} picks`)),
      h('div', { class: 'rpick' }, kitRow(() => r.setup.kit, (kit) => change({ kit }), locked), map, rules));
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
    const name = h('button', { class: 'who', type: 'button' }, nameEl(m), h('span', { class: 'stt' }, !m.online ? 'Away' : at >= 0 ? (r.playing ? 'In the duel' : `Seat ${at + 1}`) : 'Watching'));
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
    const mine = seated(r), host = r.host === me(), other = r.members.find((m) => m.username === r.seats[1 - Math.max(0, mine)] && m.username !== me());
    const ready = r.members.find((m) => m.username === me())?.ready ?? false, live = lobby.live.find((l) => l.id === r.playing);
    const missing = r.members.filter((m) => r.seats.includes(m.username) && m.username !== r.host && !m.ready);
    let label = 'READY', sub = setupLine(r.setup), ico = 'check', run: () => void = () => act('ready', { on: !ready }), off: string | null = null, busy = false;
    if (r.playing) {
      label = 'WATCH'; ico = 'eye';
      sub = live ? `${live.players[0]?.nick} ${live.score[0]}-${live.score[1]} ${live.players[1]?.nick}` : 'The duel is on';
      run = () => watch(r);
      if (mine >= 0) { label = 'DUEL ON'; off = 'Your duel is running.'; }
    } else if (host) {
      label = 'START'; ico = 'swords';
      run = () => act('start');
      if (r.seats.includes(null)) off = 'Both seats must be taken.';
      else if (missing.length) off = `${missing.map((m) => m.nick).join(' and ')} ${missing.length > 1 ? 'are' : 'is'} not ready yet.`;
      if (off) sub = off;
    } else if (mine < 0) {
      label = r.seats.includes(null) ? 'SIT DOWN' : 'WATCHING'; ico = r.seats.includes(null) ? 'swords' : 'eye';
      run = () => act('seat', { i: r.seats.indexOf(null) });
      if (!r.seats.includes(null)) { off = 'Both seats are taken. You watch the duel when it starts.'; sub = 'You watch when it starts'; }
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
    const p = r.seats.map((u) => r.members.find((m) => m.username === u)).filter((x): x is RoomMember => !!x);
    if (r.playing) watchDuel(l ?? { id: r.playing, kit: r.setup.kit, map: '', players: p, score: [0, 0], since: Date.now(), watchers: 0, custom: true, watch: 'all' });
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
addTopButton(() => {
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
  social.on(() => b.isConnected && fill());
  nav.watch(() => b.isConnected && fill());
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
  const kit = isKit(r.kit) ? r.kit : 'sword', words = ruleWords(r.rules);
  const el = h('li', { class: 'frow lob', style: `--k:${KIT_COLOR[kit]}`, 'data-code': r.code }, h('span', { class: 'kpic' }, item(KIT_ART[kit])),
    h('span', { class: 'who' }, h('b', { class: 'nm' }, `${r.host.nick}'s lobby`), h('span', { class: 'stt' }, [KITS[kit].name, mapPickName(r.map), ...(words.length ? words : ['First to 3'])].join(', '))),
    h('span', { class: 'vsrec num', title: 'Players in the lobby' }, icon('people', 's'), `${r.players}/${SOCIAL.roomSize}`));
  const full = r.players >= SOCIAL.roomSize;
  const b = btn(full ? 'Full' : r.seatsFree && !r.playing ? 'Join' : 'Watch', { cls: `sm ${full ? '' : 'primary'}`, icon: r.seatsFree && !r.playing ? 'swords' : 'eye', onClick: () => void social.roomDo('join', { code: r.code }) });
  disable(b, full ? 'This lobby is full.' : null);
  el.append(b);
  return el;
}

/** A duel going on: both players, the score, and Watch when both allow it. */
export function liveRow(l: LiveMatch): HTMLElement {
  const kit = isKit(l.kit) ? l.kit : 'sword', [a, b] = l.players, ok = mayWatch(l);
  const w = btn('Watch', { cls: 'sm', icon: 'eye', onClick: () => watchDuel(l) });
  disable(w, ok ? null : 'These players do not let everybody watch.');
  return h('li', { class: 'frow lob', style: `--k:${KIT_COLOR[kit]}`, 'data-live': l.id }, h('span', { class: 'kpic' }, item(KIT_ART[kit])),
    h('span', { class: 'who' }, h('span', { class: 'lvs' }, a ? headEl(a.skin, 22) : null, h('b', { class: 'nm' }, a?.nick ?? ''), h('span', { class: 'num sc' }, `${l.score[0]}-${l.score[1]}`), h('b', { class: 'nm' }, b?.nick ?? ''), b ? headEl(b.skin, 22) : null),
      h('span', { class: 'stt' }, `${KITS[kit].name} on ${mapInfo(l.map).name}${l.watchers ? `, ${l.watchers} watching` : ''}`)), w);
}

/** The Custom panel on Home. Returns what to call when something changed. */
export function customPanel(panel: HTMLElement): () => void {
  const list = h('div', { class: 'col lists' }), top = h('div');
  panel.append(h('div', { class: 'ph' }, h('span', { class: 'itile' }, icon('door')), h('h3', null, 'Custom lobbies'), h('span', { class: 'meta' }, `Two duel, up to ${SOCIAL.roomSize} in a lobby`)), top, list);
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
    list.append(h('h3', { class: 'kh hc-red' }, 'Duels right now', h('span', { class: 'khm num' }, String(lobby.live.length))));
    if (lobby.live.length) list.append(h('ul', { class: 'flist' }, ...lobby.live.map(liveRow)));
    else list.append(h('p', { class: 'lline' }, icon('eye', 's'), 'Nobody is dueling. Duels show here while they run.'));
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
  { label: 'Custom lobby', hint: social.room ? 'Back to your lobby' : 'Your own duel with a code, rules and people watching', icon: 'door', keywords: 'private public room create join code host rules', run: () => (social.room ? nav.go('room') : nav.reset('home', { mode: 'custom' })) },
  { label: 'Watch a duel', hint: 'The duels going on right now', icon: 'eye', keywords: 'spectate live stream', run: () => nav.reset('home', { mode: 'custom' }) },
] : []);
