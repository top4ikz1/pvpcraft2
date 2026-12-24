/**
 * The owner's mod menu as you see it (spec section 42: "Searchable, with keybinds", "one-click reset to defaults"):
 * groups on the left, the tools on the right, who they work on at the top with everything that is on right now. What
 * a tool does is in game/mod-tools.ts. The owner panel shows the same list to set keys and favorites (modSetup).
 */
import { h, btn, clear, copyText, disable, headImg, icon, item, kbd, slider, spinner, toggle } from '../core/dom.ts';
import { sound } from '../core/sound.ts';
import { nav, toast } from '../core/ui.ts';
import { api } from '../core/api.ts';
import { logLines, report } from '../core/errors.ts';
import { keyName } from '../core/settings.ts';
import { ITEMS, type ItemId } from '../../../shared/src/config/game.ts';
import { mapsFor } from '../../../shared/src/world/maps.ts';
import { BLOCK_NAMES } from '../../../shared/src/world/world.ts';
import { FILL_MAX } from '../../../shared/src/sim/mods.ts';
import { mapInfo, mapsInOrder } from '../game/map-info.ts';
import { loadAtlas, loadImage } from '../game/textures.ts';
import { FACES } from '../game/world-mesh.ts';
import { MOD_CATS, MOD_TOOLS, SETS_MAX, SPOTS_MAX, modPrefs, toolInfo, toolValue, type ModCat, type ModSet, type ToolInfo } from '../game/mod-list.ts';
import { ModTools, prefs, savePrefs, type Target } from '../game/mod-tools.ts';
import { LocalHost, OnlineHost } from '../game/hosts.ts';
import { teamName } from '../game/teams.ts';
import { kitRow } from './duel-setup.ts';
import { coinsBox, kick, punish } from './owner.ts';

type Page = ModCat | 'fav' | 'sets';
const PAGES: { id: Page; name: string; icon: string; hc: string }[] = [
  { id: 'fav', name: 'Favorites', icon: 'star', hc: 'gold' }, ...MOD_CATS, { id: 'sets', name: 'Saved sets', icon: 'chest', hc: 'green' },
];
const hcOf = (t: ToolInfo) => MOD_CATS.find((c) => c.id === t.cat)!.hc;
const pic = (name: string, cls = '') => (name.startsWith('i:') ? item(name.slice(2), `ico px ${cls}`.trim()) : icon(name, cls));
const title = (s: string) => (s.charAt(0).toUpperCase() + s.slice(1)).replace(/_/g, ' ');

// ------------------------------------------------------------------ a key for a tool

/** Wait for the next key press on `b`: Esc leaves it as it was, Backspace takes the key away. */
function askKey(b: HTMLElement, done: (code: string | null) => void): void {
  b.replaceChildren(h('span', { class: 'waitk' }, 'Press a key'));
  b.classList.add('wait');
  const end = (code: string | null) => {
    removeEventListener('keydown', key, { capture: true });
    removeEventListener('mousedown', away, { capture: true });
    b.classList.remove('wait');
    done(code);
  };
  const key = (e: KeyboardEvent) => {
    e.preventDefault();
    e.stopImmediatePropagation();
    if (e.repeat) return;
    if (e.code === 'Escape') return end(null);
    if (e.code === 'Backspace' || e.code === 'Delete') return end('');
    const no = ModTools.refuses(e.code);
    if (no) return toast(no, 'info');
    end(e.code);
  };
  const away = () => end(null);
  addEventListener('keydown', key, { capture: true });
  setTimeout(() => addEventListener('mousedown', away, { capture: true }));
}
/** The key button of a tool: its key, or a quiet "Key" while it has none. */
function keyCell(t: ToolInfo, after: () => void): HTMLElement {
  const b = h('button', { class: 'mkey', type: 'button' });
  const draw = () => {
    const k = prefs().keys[t.id];
    b.classList.toggle('set', !!k);
    b.title = k ? `${keyName(k)} works in the duel. Click to change it, Backspace to remove it.` : `Set a key for ${t.name}`;
    b.setAttribute('aria-label', k ? `Key for ${t.name}: ${keyName(k)}` : `Set a key for ${t.name}`);
    b.replaceChildren(k ? kbd(keyName(k)) : h('span', null, 'Set key'));
  };
  b.addEventListener('click', () => askKey(b, (code) => {
    if (code !== null) {
      const { [t.id]: _, ...keys } = prefs().keys;
      // A key belongs to one tool: the last one to ask for it.
      if (code) for (const id in keys) if (keys[id] === code) delete keys[id];
      if (code && code === prefs().key) toast('That key opens the menu itself.', 'info');
      else savePrefs({ keys: code ? { ...keys, [t.id]: code } : keys });
    }
    draw();
    after();
  }));
  draw();
  return b;
}
function starCell(t: ToolInfo, after: () => void): HTMLElement {
  const b = h('button', { class: 'mstar', type: 'button' }, icon('star', 's'));
  const draw = () => {
    const on = prefs().favs.includes(t.id);
    b.classList.toggle('on', on);
    b.title = on ? 'Take it off your favorites' : 'Add it to your favorites';
    b.setAttribute('aria-label', `Favorite: ${t.name}`);
    b.setAttribute('aria-pressed', String(on));
  };
  b.addEventListener('click', () => {
    const f = prefs().favs;
    savePrefs({ favs: f.includes(t.id) ? f.filter((x) => x !== t.id) : [...f, t.id] });
    sound.ui('toggle');
    draw();
    after();
  });
  draw();
  return b;
}
/** The key that opens the menu, as a button. */
function menuKey(after: () => void = () => {}): HTMLElement {
  const b = h('button', { class: 'mkey set big', type: 'button', title: 'The key that opens and closes the menu in a duel. Click to change it.' });
  const draw = () => b.replaceChildren(kbd(keyName(prefs().key)));
  b.addEventListener('click', () => askKey(b, (code) => {
    if (code) {
      savePrefs({ key: code, keys: Object.fromEntries(Object.entries(prefs().keys).filter(([, c]) => c !== code)) });
      after();
    }
    draw();
  }));
  draw();
  return b;
}
/** What a saved set turns on, in words. */
function setWords(s: ModSet): string {
  const l = Object.entries(s.data).flatMap(([k, v]) => {
    const [id, at] = k.split('@'), t = toolInfo(id!);
    return t ? [`${t.name}${t.kind === 'switch' ? '' : ` ${toolValue(t, v)}`}${at === 'them' ? ' (them)' : ''}`] : [];
  });
  return l.length ? l.join(', ') : 'Nothing on';
}

// ------------------------------------------------------------------ the menu in a duel

interface Row { t: ToolInfo; el: HTMLElement; refresh(): void }

export class ModMenu {
  readonly el: HTMLElement;
  private page: Page = 'fav';
  private find = '';
  private openId = '';
  private rows: Row[] = [];
  private cats = h('nav', { class: 'mmcats', 'aria-label': 'Groups' });
  private list = h('div', { class: 'mmrows' });
  private who = h('div', { class: 'seg mmwho', role: 'radiogroup', 'aria-label': 'Who the tools work on' });
  private strip = h('div', { class: 'mmon' });
  private offB: HTMLButtonElement;
  private search: HTMLInputElement;
  private stripKey = '';
  private stop: () => void;

  constructor(private m: ModTools) {
    this.search = h('input', { class: 'field', type: 'search', placeholder: 'Search the tools', 'aria-label': 'Search the tools', spellcheck: 'false' });
    this.search.addEventListener('input', () => {
      this.find = this.search.value.trim().toLowerCase();
      this.drawCats();
      this.drawRows();
    });
    this.offB = btn('All off', { cls: 'sm', icon: 'undo', title: 'Everything back to normal with one click', onClick: () => m.allOff() });
    const close = btn('Back to the duel', { cls: 'sm primary', key: keyName(prefs().key), onClick: () => m.p.close() });
    this.el = h('div', { class: 'mm card hc-purple', role: 'dialog', 'aria-label': 'Mod menu' },
      h('div', { class: 'ph' }, h('span', { class: 'itile' }, icon('hammer')), h('div', { class: 'col', style: 'gap:1px;min-width:0' }, h('h2', null, 'MOD MENU'), h('span', { class: 'phsub' }, 'Only you have this. A duel with tools in it counts for nobody.')),
        h('span', { class: 'mmtop' }, this.search, this.offB, close)),
      h('div', { class: 'mmbar' }, h('span', { class: 'mml' }, 'Works on'), this.who, this.strip),
      h('div', { class: 'mmbody' }, this.cats, this.list));
    if (!this.favs().length) this.page = 'move';
    m.opened = (id) => {
      const t = toolInfo(id)!;
      this.page = t.cat;
      this.openId = id;
      this.find = this.search.value = '';
      this.draw();
      this.list.querySelector(`[data-tool="${id}"]`)?.scrollIntoView({ block: 'nearest' });
    };
    this.stop = m.on(() => this.refresh());
    this.draw();
  }
  dispose(): void {
    this.stop();
    this.m.opened = null;
  }
  private favs(): ToolInfo[] {
    const l = this.m.list;
    return prefs().favs.flatMap((id) => l.find((t) => t.id === id) ?? []);
  }

  draw(): void {
    this.drawWho();
    this.drawCats();
    this.drawRows();
    this.refresh();
  }
  /** Values changed: the rows stay where they are and show them. */
  refresh(): void {
    // The names and skins of a duel I watch come a moment after its screen opened.
    const people = this.m.p.host.who.map((w) => w.nick + w.skin).join();
    if (people !== this.people) this.drawWho();
    for (const r of this.rows) r.refresh();
    const a = this.m.active(), key = a.map((x) => x.text).join('|');
    this.offB.disabled = !a.length;
    if (key === this.stripKey && this.strip.childElementCount) return;
    this.stripKey = key;
    clear(this.strip);
    if (!a.length) this.strip.append(h('span', { class: 'mmnone' }, 'Nothing is on.'));
    for (const x of a) {
      const b = h('button', { class: `mchip hc-${hcOf(x.t)}`, type: 'button', title: `Turn off: ${x.text}` }, pic(x.t.icon, 's'), h('span', null, x.text), h('i', { 'aria-hidden': 'true' }, '×'));
      b.addEventListener('click', () => {
        sound.ui('toggle');
        this.m.stop(x.t, x.at);
      });
      this.strip.append(b);
    }
    this.drawCats();
  }

  private people = '';
  private drawWho(): void {
    clear(this.who);
    this.people = this.m.p.host.who.map((w) => w.nick + w.skin).join();
    const { host, watching } = this.m.p, face = (i: number) => headImg(host.who[i]!.skin, 18);
    const mine = watching ? 0 : host.me, big = host.crowd;
    const opts: [Target, string, HTMLElement[], number][] = [
      ['me', watching ? host.who[0]!.nick : 'You', [face(mine)], mine], ...host.who.flatMap((w, i): [Target, string, HTMLElement[], number][] => (i === mine ? [] : [['them', big ? '' : w.nick, [face(i)], i]])),
      ['both', big ? 'Everybody' : 'Both', big ? [] : [face(0), face(1)], -1],
    ];
    this.who.classList.toggle('many', big);
    for (const [id, name, pics, i] of opts) {
      const on = this.m.target === id && (id !== 'them' || this.m.other === i), b = h('button', { type: 'button', class: on ? 'on' : '', role: 'radio', 'aria-checked': String(on), 'data-who': id, 'data-i': i, title: i >= 0 ? host.who[i]!.nick : 'Everybody' }, ...pics, name);
      b.addEventListener('click', () => {
        this.m.target = id;
        if (id === 'them') this.m.other = i;
        sound.ui('toggle');
        this.draw();
      });
      this.who.append(b);
    }
  }
  private drawCats(): void {
    clear(this.cats);
    const all = this.m.list, on = this.m.active();
    for (const c of PAGES) {
      const n = c.id === 'fav' || c.id === 'sets' ? 0 : on.filter((x) => x.t.cat === c.id).length;
      if (c.id !== 'fav' && c.id !== 'sets' && !all.some((t) => t.cat === c.id)) continue;
      const cur = !this.find && this.page === c.id;
      const b = h('button', { class: `stab hc-${c.hc}${cur ? ' on' : ''}`, type: 'button', 'data-page': c.id, 'aria-current': cur ? 'true' : null }, h('span', { class: 'itile' }, icon(c.icon)), h('span', null, c.name), n ? h('span', { class: 'mcn num' }, String(n)) : null);
      b.addEventListener('click', () => {
        this.page = c.id;
        this.openId = '';
        this.find = this.search.value = '';
        sound.ui('toggle');
        this.drawCats();
        this.drawRows();
        this.list.scrollTop = 0;
      });
      this.cats.append(b);
    }
  }

  private drawRows(): void {
    const top = this.list.scrollTop;
    clear(this.list);
    this.rows = [];
    if (this.find) {
      const l = this.m.list.filter((t) => `${t.name} ${t.hint} ${MOD_CATS.find((c) => c.id === t.cat)!.name}`.toLowerCase().includes(this.find));
      if (!l.length) this.list.append(h('div', { class: 'fempty' }, h('span', { class: 'itile hc-purple' }, icon('search')), h('b', null, 'No tool like that'), h('span', { class: 'muted small' }, 'Try a shorter word, like "bot" or "hit".')));
      for (const t of l) this.add(t);
    } else if (this.page === 'sets') this.drawSets();
    else if (this.page === 'fav') {
      const l = this.favs();
      if (!l.length) this.list.append(h('div', { class: 'fempty' }, h('span', { class: 'itile hc-gold' }, icon('star')), h('b', null, 'No favorites yet'), h('span', { class: 'muted small' }, 'Click the star next to a tool to keep it here.')));
      for (const t of l) this.add(t);
    } else for (const t of this.m.list) if (t.cat === this.page) this.add(t);
    this.list.scrollTop = top;
  }
  private add(t: ToolInfo): void {
    const r = this.row(t);
    this.rows.push(r);
    this.list.append(r.el);
  }

  // ---------------------------------------------------------------- one tool
  private row(t: ToolInfo): Row {
    const { m } = this, open = t.kind === 'panel' && this.openId === t.id;
    const ctl = h('span', { class: 'mc' }), el = h('div', { class: `mrow hc-${hcOf(t)}${open ? ' open' : ''}`, 'data-tool': t.id });
    let refresh = () => {};
    const box = h('div', { class: 'mbody' });
    if (t.kind === 'switch') {
      const sw = toggle(m.isOn(t), (v) => { sound.ui('toggle'); m.set(t, v); }, t.name);
      ctl.append(sw);
      refresh = () => sw.setOn(m.isOn(t));
    } else if (t.kind === 'number') {
      const v0 = m.get(t) as number, s = slider(t.min!, t.max!, t.step!, v0, t.name), val = h('span', { class: 'val num' }, toolValue(t, v0));
      const back = h('button', { class: 'icobtn mback', type: 'button', title: `Back to ${toolValue(t, t.normal!)}`, 'aria-label': `Reset ${t.name}` }, icon('undo', 's'));
      // While it is dragged the slider leads; at most ten messages a second go out.
      let held = 0, timer: ReturnType<typeof setTimeout> | null = null;
      s.addEventListener('input', () => {
        held = performance.now();
        val.textContent = toolValue(t, Number(s.value));
        timer ??= setTimeout(() => { timer = null; m.set(t, Number(s.value)); }, 100);
      });
      back.addEventListener('click', () => { sound.ui('toggle'); held = 0; m.set(t, t.normal!); });
      ctl.append(s, val, back);
      refresh = () => {
        const v = m.get(t) as number;
        back.classList.toggle('off', v === t.normal);
        if (timer || performance.now() - held < 400) return;
        s.setTo(v);
        val.textContent = toolValue(t, v);
      };
      if (t.id === 'speed' || t.id === 'jump') {
        const l: [string, number][] = t.id === 'speed' ? [['Slowness II', 0.7], ['Slowness', 0.85], ['Speed', 1.2], ['Speed II', 1.4]] : [['Jump boost', 1.24], ['Jump boost II', 1.48]];
        const chips = l.map(([name, v]) => {
          const b = h('button', { class: 'chipbtn', type: 'button', title: `The potion effect: ${Math.round(v * 100)}%` }, name);
          b.addEventListener('click', () => { sound.ui('toggle'); held = 0; m.set(t, m.get(t) === v ? 1 : v); });
          return [b, v] as const;
        });
        box.append(h('div', { class: 'mchips' }, h('span', null, 'As a potion:'), ...chips.map(([b]) => b)));
        const was = refresh;
        refresh = () => { was(); for (const [b, v] of chips) b.classList.toggle('on', m.get(t) === v); };
      }
    } else if (t.kind === 'choice') {
      const bs = t.choices!.map((c) => {
        const b = h('button', { type: 'button', role: 'radio' }, c.label);
        b.addEventListener('click', () => { sound.ui('toggle'); m.set(t, c.v); });
        return [b, c.v] as const;
      });
      ctl.append(h('div', { class: 'seg', role: 'radiogroup', 'aria-label': t.name }, ...bs.map(([b]) => b)));
      refresh = () => { for (const [b, v] of bs) { b.classList.toggle('on', m.get(t) === v); b.setAttribute('aria-checked', String(m.get(t) === v)); } };
    } else if (t.kind === 'do') {
      ctl.append(btn(t.label ?? t.name, { cls: `sm${t.id === 'kill' ? ' danger' : ''}`, onClick: () => { m.run(t.id); this.done(el); } }));
    } else {
      ctl.append(btn(open ? 'Close' : 'Open', { cls: `sm${open ? ' ghost' : ''}`, onClick: () => { this.openId = open ? '' : t.id; this.drawRows(); } }));
      if (open) refresh = this.panel(t, box) ?? refresh;
    }
    const again = () => this.page === 'fav' && !this.find && this.drawRows();
    el.append(h('span', { class: 'itile' }, pic(t.icon)), h('span', { class: 'mt' }, h('b', null, t.name), h('span', null, t.hint)), ctl, starCell(t, again), t.kind === 'panel' ? h('span', { class: 'mkey none' }) : keyCell(t, () => this.drawRows()));
    if (box.childElementCount) el.append(box);
    const inner = refresh;
    const all = () => { el.classList.toggle('on', m.isOn(t)); inner(); };
    all();
    return { t, el, refresh: all };
  }
  /** It happened: the row blinks once. */
  private done(el: HTMLElement): void {
    sound.ui('toggle');
    el.classList.remove('did');
    void el.offsetWidth;
    el.classList.add('did');
  }

  // ---------------------------------------------------------------- tools with controls of their own; returns their refresh
  private panel(t: ToolInfo, box: HTMLElement): (() => void) | void {
    const { m } = this, { host } = m.p, redraw = () => this.drawRows();
    /** A side by name: the player, or in a team fight the team. */
    const sideName = (s: number) => (host.team ? (!m.p.watching && s === host.duel.sides[host.me] ? 'Your team' : m.p.watching || host.duel.goal ? `${teamName(s)} team` : 'Their team') : !m.p.watching && s === host.duel.sides[host.me] ? 'You' : host.who[host.duel.sides.indexOf(s)]!.nick);
    switch (t.id) {
      case 'spots': {
        const inp = h('input', { class: 'field', type: 'text', maxlength: '20', placeholder: 'Name this spot', 'aria-label': 'Name of the spot' });
        const save = btn('Save where I am', { cls: 'sm primary', icon: 'plus', onClick: () => m.saveSpot(inp.value.trim()) });
        disable(save, m.spots.length >= SPOTS_MAX ? `Up to ${SPOTS_MAX} on each map.` : null);
        let n = m.spots.length;
        box.append(...m.spots.map((s, i) => h('div', { class: 'mline' }, icon('star', 's'), h('b', null, s.name), h('span', { class: 'num dim' }, `${Math.round(s.x)}, ${Math.round(s.y)}, ${Math.round(s.z)}`), h('span', { class: 'sp' }),
          btn('Go', { cls: 'sm', onClick: () => m.goSpot(s) }), btn('Delete', { cls: 'sm ghost', onClick: () => m.dropSpot(i) }))), h('div', { class: 'mline' }, inp, save));
        return () => { if (m.spots.length !== n) { n = m.spots.length; redraw(); } };
      }
      case 'kit': case 'botkit': {
        const at: Target = t.id === 'botkit' ? 'them' : m.target, i = at === 'them' || (at === 'both' && !m.p.watching) ? m.other : m.p.watching ? 0 : host.me, slot = h('div');
        let shown = '';
        box.append(slot);
        const draw = () => {
          const k = at === 'both' && new Set(host.duel.players.map((x) => x.kit)).size > 1 ? '' : host.duel.players[i]!.kit;
          if (k === shown && slot.childElementCount) return;
          shown = k;
          slot.replaceChildren(kitRow(() => k, (kit) => { m.kit(kit, at); setTimeout(draw, 250); }));
        };
        draw();
        return draw;
      }
      case 'item':
        box.append(h('div', { class: 'mgrid it' }, ...(Object.keys(ITEMS) as ItemId[]).map((id) => {
          const b = h('button', { class: 'mitem', type: 'button', title: `Give ${ITEMS[id].name}` }, item(ITEMS[id].sprite), h('span', null, ITEMS[id].name));
          b.addEventListener('click', () => { m.give(id); this.done(b); });
          return b;
        })));
        return;
      case 'round':
        box.append(h('div', { class: 'mline' }, h('span', null, 'Who wins it?'), ...host.duel.score.map((_, s) => btn(sideName(s), { cls: 'sm', onClick: () => m.round(s) })), btn('Nobody, a draw', { cls: 'sm ghost', onClick: () => m.round(-1) })));
        return;
      case 'score': {
        const max = host.duel.rules.firstTo - 1, cells = host.duel.score.map((_, i) => {
          const n = h('b', { class: 'num mscore' }), step = (d: number) => () => { const s: number[] = [...host.duel.score]; s[i] = Math.max(0, Math.min(max, s[i]! + d)); m.score(s); };
          const less = btn('-', { cls: 'sm', title: 'One less', onClick: step(-1) }), more = btn('+', { cls: 'sm', title: 'One more', onClick: step(1) });
          return { el: h('div', { class: 'mline' }, headImg(host.who[host.duel.sides.indexOf(i)]!.skin, 22), h('b', null, sideName(i)), h('span', { class: 'sp' }), less, n, more), n, less, more };
        });
        box.append(h('div', { class: 'mtwo' }, ...cells.map((c) => c.el)));
        const draw = () => cells.forEach((c, i) => { const s = host.duel.score[i]!; c.n.textContent = String(s); c.less.disabled = s <= 0; c.more.disabled = s >= max; });
        // The score comes with the duel's own updates, not with the tools' answers.
        const timer = setInterval(() => (box.isConnected ? draw() : clearInterval(timer)), 250);
        draw();
        return draw;
      }
      case 'many': {
        // Several bots at once (section 42): a new match on this computer, everybody against you or everybody for themselves.
        let n = 5, versus = true;
        const line = h('div', { class: 'mline' }), go = btn('Start', { cls: 'sm primary', icon: 'swords', onClick: () => nav.replace('game', { mode: 'bot', crowd: 'last', versus, size: n + 1, level: Number(host instanceof LocalHost ? host.botLevel : 1), kit: host.duel.kit, map: host.duel.map.id, tools: true }) });
        const draw = () => {
          const less = btn('-', { cls: 'sm', title: 'One less', onClick: () => { n--; draw(); } }), more = btn('+', { cls: 'sm', title: 'One more', onClick: () => { n++; draw(); } });
          less.disabled = n <= 2;
          more.disabled = n >= 11;
          const seg = h('div', { class: 'seg', role: 'radiogroup' }, ...([[true, 'All against you'], [false, 'All for themselves']] as const).map(([v, label]) => {
            const b = h('button', { type: 'button', class: v === versus ? 'on' : '', role: 'radio', 'aria-checked': String(v === versus) }, label);
            b.addEventListener('click', () => { versus = v; draw(); });
            return b;
          }));
          line.replaceChildren(less, h('b', { class: 'num mscore' }, String(n)), more, h('span', null, 'bots'), h('span', { class: 'sp' }), seg, go);
        };
        draw();
        box.append(line);
        return;
      }
      case 'next': {
        const cards = mapsInOrder(mapsFor(host.duel.mode, host.duel.kits[0])).map((id) => {
          const i = mapInfo(id), b = h('button', { class: 'mapcard', type: 'button', style: `background-image:url(${i.img})`, title: i.blurb }, h('span', { class: 't' }, h('b', null, i.name)));
          b.addEventListener('click', () => { sound.ui('toggle'); m.next(id); });
          return [b, id] as const;
        });
        box.append(h('div', { class: 'mapgrid msetup mmaps' }, ...cards.map(([b]) => b)));
        return () => { for (const [b, id] of cards) b.classList.toggle('on', host.duel.nextMap === id); };
      }
      case 'pick': {
        const cells = BLOCK_NAMES.slice(1).map((n, k) => {
          const id = k + 1, c = h('canvas', { width: '16', height: '16' }), b = h('button', { class: 'mblock', type: 'button', title: title(n), 'aria-label': title(n) }, c);
          b.addEventListener('click', () => { m.block = id; sound.ui('toggle'); draw(); });
          return { id, b, c };
        });
        const said = h('b'), draw = () => { said.textContent = title(BLOCK_NAMES[m.block]!); for (const x of cells) x.b.classList.toggle('on', x.id === m.block); };
        void Promise.all([loadAtlas(), loadImage('/assets/atlas.png')]).then(([a, im]) => {
          for (const x of cells) {
            const at = a.tiles.indexOf(FACES[x.id]?.[1] ?? '');
            if (at >= 0) x.c.getContext('2d')!.drawImage(im, (at % a.cols) * 16, Math.floor(at / a.cols) * 16, 16, 16, 0, 0, 16, 16);
          }
        });
        draw();
        box.append(h('div', { class: 'mline' }, h('span', null, 'Picked:'), said), h('div', { class: 'mgrid bl' }, ...cells.map((x) => x.b)));
        return;
      }
      case 'area': {
        const at = [h('span', { class: 'num dim' }), h('span', { class: 'num dim' })], how = h('span', { class: 'muted small' });
        const fill = btn('Fill', { cls: 'sm primary', icon: 'plus', onClick: () => m.fill(m.block) }), wipe = btn('Clear it', { cls: 'sm', icon: 'eraser', onClick: () => m.fill(0) });
        box.append(...([0, 1] as const).map((i) => h('div', { class: 'mline' }, btn(`Corner ${i + 1}: the block I look at`, { cls: 'sm', icon: 'target', onClick: () => m.corner(i) }), at[i]!)), h('div', { class: 'mline' }, fill, wipe, how));
        return () => {
          m.corners.forEach((c, i) => { at[i]!.textContent = c ? c.join(', ') : 'Not set'; });
          const n = m.cells, no = !n ? 'Set both corners first.' : n > FILL_MAX ? `${n.toLocaleString('en-US')} blocks is too many: ${FILL_MAX.toLocaleString('en-US')} at once.` : null;
          disable(fill, no);
          disable(wipe, no);
          how.textContent = no ?? `${n} blocks, with ${title(BLOCK_NAMES[m.block]!)}`;
        };
      }
      case 'path': {
        const line = h('div', { class: 'mline' });
        let key = '';
        box.append(h('p', { class: 'muted small', style: 'margin:0' }, 'Turn on Free camera, press Record, go back to the duel and fly. Playing it back smooths the move out. Hide the display first for a clean clip.'), line);
        const draw = () => {
          const k = `${m.recording}${m.playing}${m.pathSeconds > 0}`;
          if (k === key) return;
          key = k;
          line.replaceChildren(
            btn(m.recording ? 'Stop recording' : 'Record', { cls: `sm${m.recording ? ' danger' : ''}`, icon: 'camera', onClick: () => { m.record(!m.recording); if (m.recording) m.p.close(); } }),
            ...(m.pathSeconds > 0 && !m.recording ? [btn(m.playing ? 'Stop' : 'Play it', { cls: 'sm primary', icon: m.playing ? 'pause' : 'play', onClick: () => { m.playPath(!m.playing); if (m.playing) m.p.close(); } })] : []),
            h('span', { class: 'muted small' }, m.recording ? 'Recording.' : m.pathSeconds ? `${m.pathSeconds.toFixed(1)} s recorded on this map.` : 'Nothing recorded on this map yet.'));
        };
        draw();
        return draw;
      }
      case 'people': {
        if (!(host instanceof OnlineHost)) return;
        const pings = host.who.map(() => h('span', { class: 'num dim' }));
        box.append(...host.who.flatMap((x, i) => (x.bot ? [] : [i])).map((i) => {
          const w = host.who[i]!, p = { username: w.username, nick: w.nick, skin: w.skin }, mine = !m.p.watching && i === host.me;
          return h('div', { class: 'mline' }, headImg(w.skin, 26), h('b', null, w.nick), h('span', { class: 'dim' }, `@${w.username}`), pings[i]!, h('span', { class: 'sp' }),
            btn('Coins and tiers', { cls: 'sm', icon: 'coin', onClick: () => coinsBox(p) }),
            ...(mine ? [h('span', { class: 'dim small' }, 'This is you')] : [btn('Mute', { cls: 'sm', icon: 'mute', onClick: () => punish('mute', p, () => {}) }), btn('Kick', { cls: 'sm danger', icon: 'door', onClick: () => kick(p) })]));
        }), h('p', { class: 'muted small', style: 'margin:0' }, `${host.watchers} watching. The server only lets the newest version of the game in, so everybody plays the same one.`));
        const draw = () => pings.forEach((e, i) => { const v = m.p.watching ? 0 : i === host.me ? host.ping : host.pings[i] ?? 0; e.textContent = v ? `${v} ms` : m.p.watching ? '' : '...'; });
        const timer = setInterval(() => (box.isConnected ? draw() : clearInterval(timer)), 1000);
        draw();
        return;
      }
      case 'limits':
        box.append(spinner());
        void api<{ server: { usage: { requests: number; gbs: number }; limits: { requests: number; gbs: number }; hoursLeft: number | null } }>('POST', '/api/owner/numbers', {}).then(({ server: s }) => {
          const bar = (n: string, a: number, b: number) => h('div', { class: 'obar' }, h('div', { class: 'row between' }, h('b', null, n), h('span', { class: 'num' }, `${Math.min(100, Math.round((a / b) * 100))}%`)), h('div', { class: 'obarb' }, h('i', { style: `width:${Math.min(100, (a / b) * 100)}%` })));
          box.replaceChildren(h('div', { class: 'mtwo' }, bar('Messages', s.usage.requests, s.limits.requests), bar('Running time', s.usage.gbs, s.limits.gbs)), h('span', { class: 'muted small' }, s.hoursLeft === null ? 'Starts at zero again every night.' : `About ${Math.floor(s.hoursLeft)} hours of duels are left today.`));
        }, (e: Error) => box.replaceChildren(h('span', { class: 'muted small' }, e.message)));
        return;
      case 'errors':
        box.append(h('pre', { class: 'mlog' }, logLines().slice(-14).join('\n') || 'Nothing written yet.'), h('div', { class: 'mline' }, btn('Copy bug report', { cls: 'sm primary', icon: 'copy', onClick: async () => { const ok = await copyText(report(null)); toast(ok ? 'Bug report copied.' : 'This browser did not let me copy it.', ok ? 'good' : 'bad'); } })));
        return;
    }
  }

  // ---------------------------------------------------------------- saved sets
  private drawSets(): void {
    const { m } = this, sets = prefs().sets, inp = h('input', { class: 'field', type: 'text', maxlength: '24', placeholder: 'Name, like "Slow parkour"', 'aria-label': 'Name of the set' });
    const save = btn('Save what is on now', { cls: 'sm primary', icon: 'plus', onClick: () => { m.saveSet(inp.value.trim()); this.drawRows(); } });
    disable(save, !m.active().length ? 'Turn something on first.' : sets.length >= SETS_MAX ? `Up to ${SETS_MAX} sets. Delete one first.` : null);
    this.list.append(h('div', { class: 'mline msave' }, inp, save));
    if (!sets.length) this.list.append(h('div', { class: 'fempty' }, h('span', { class: 'itile hc-green' }, icon('chest')), h('b', null, 'No saved sets yet'), h('span', { class: 'muted small' }, 'Turn on the tools you use together, then save them under one name.')));
    for (const s of sets) this.list.append(setRow(s, () => this.drawRows(), () => { m.loadSet(s); this.drawRows(); }));
  }
}

function setRow(s: ModSet, after: () => void, load?: () => void): HTMLElement {
  return h('div', { class: 'mrow set hc-green' }, h('span', { class: 'itile' }, icon('chest')), h('span', { class: 'mt' }, h('b', null, s.name), h('span', null, setWords(s))),
    h('span', { class: 'mc' }, load ? btn('Turn on', { cls: 'sm primary', onClick: load }) : null, btn('Delete', { cls: 'sm ghost', icon: 'trash', onClick: () => { savePrefs({ sets: prefs().sets.filter((x) => x.name !== s.name) }); after(); } })));
}

// ------------------------------------------------------------------ the owner panel's page about it

/** Keys, favorites and saved sets, away from any duel (spec section 28: "Owner: ... mod menu settings"). */
export function modSetup(body: HTMLElement): void {
  const draw = () => {
    const top = body.scrollTop;
    clear(body);
    const keys = Object.keys(prefs().keys).length;
    const plain = btn('Reset keys and favorites', { cls: 'sm', icon: 'undo', onClick: () => { savePrefs({ key: modPrefs().key, keys: {}, favs: modPrefs().favs }); draw(); } });
    body.append(h('div', { class: 'mshead' }, h('span', { class: 'itile hc-purple' }, icon('hammer')),
      h('div', { class: 'col', style: 'gap:2px;min-width:0' }, h('b', null, 'Open it in any duel, also while you watch'), h('span', { class: 'muted small' }, `Bot duels, training and duels against people. ${MOD_TOOLS.length} tools, ${prefs().favs.length} favorites, ${keys} with a key of their own.`)),
      h('span', { class: 'sp' }), h('span', { class: 'muted small' }, 'Menu key'), menuKey(draw), plain));
    if (prefs().sets.length) body.append(h('div', { class: 'kh hc-green' }, 'Saved sets', h('span', { class: 'khm' }, 'Turn them on from the menu in a duel')), h('div', { class: 'mslist' }, ...prefs().sets.map((s) => setRow(s, draw))));
    for (const c of MOD_CATS) {
      body.append(h('div', { class: `kh hc-${c.hc}` }, c.name), h('div', { class: 'mslist' }, ...MOD_TOOLS.filter((t) => t.cat === c.id).map((t) => h('div', { class: `mrow hc-${c.hc}`, 'data-tool': t.id },
        h('span', { class: 'itile' }, pic(t.icon)), h('span', { class: 'mt' }, h('b', null, t.name), h('span', null, t.hint)), starCell(t, () => {}), t.kind === 'panel' ? h('span', { class: 'mkey none' }) : keyCell(t, draw)))));
    }
    body.scrollTop = top;
  };
  draw();
}
