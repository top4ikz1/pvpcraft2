/**
 * The editor for a match of your own (owner 2026-12-23: "for custom lobbies make it so u can choose, pick, ANYTHING out of the
 * whole game everything custom"): a kit from any item, armor piece by piece, any arena, the sky, and every rule there is.
 * The same one for a custom lobby, a challenge and a duel against a bot. Kits built here are kept (settings.ownKits).
 */
import { h, clear, icon, slider, sliderValue, toggle } from '../core/dom.ts';
import { popup, toast } from '../core/ui.ts';
import { settings } from '../core/settings.ts';
import { sound } from '../core/sound.ts';
import { account } from '../core/account.ts';
import { characterView, type CharacterView } from '../game/menu-scene.ts';
import { mapInfo } from '../game/map-info.ts';
import { factTip, itemFacts, itemPic, kitLine, pieceFacts, piecePic } from '../game/inventory.ts';
import { ITEMS, KITS, SLOTS, type ItemId, type KitId } from '../../../shared/src/config/game.ts';
import { ARMOR_STATS, MATERIALS, PIECES, PIECE_NAMES, armorName, armorOf, fullSet, withPiece, wornAt } from '../../../shared/src/config/armor.ts';
import { MODES } from '../../../shared/src/config/modes.ts';
import { BUILD_RULES, KIT_NAME_MAX, NORMAL_RULES, RULE_RANGE, SKY_RULES, cleanKitName, cleanOwnKit, type DuelRules, type DuelSetup, type OwnKit, type Slot } from '../../../shared/src/social/social.ts';
import { countsNote, kitName, kitRow, mapPickName, mapTiles, ownTile, ruleWords } from './duel-setup.ts';
import { BUILD_SAY, GROUP_ORDER, MIXES, NUM_RULES, SKY_SAY, SWITCH_RULES, ruleFits } from './rule-list.ts';
import { art, resetButton, settingRow } from './setting-row.ts';

export const OWN_KITS_MAX = 12;
type Tab = 'kit' | 'arena' | 'rules';

/** Every item there is, sorted as somebody looks for it. */
const SHELF: [string, ItemId[]][] = [
  ['Swords', ['wood_sword', 'stone_sword', 'gold_sword', 'iron_sword', 'diamond_sword', 'netherite_sword']],
  ['Axes', ['wood_axe', 'stone_axe', 'gold_axe', 'iron_axe', 'diamond_axe', 'netherite_axe']],
  ['Other weapons', ['mace', 'diamond_spear', 'trident', 'riptide', 'bow', 'stick', 'shield']],
  ['Food and potions', ['golden_apple', 'god_apple', 'healing_potion', 'speed_potion', 'strength_potion', 'totem']],
  ['To throw and set', ['pearl', 'wind_charge', 'snowball', 'fireball', 'tnt', 'crystal', 'cart']],
  ['Blocks and water', ['planks', 'wool', 'tough', 'cobweb', 'water_bucket', 'bucket']],
];
const usual = (id: ItemId): number => (ITEMS[id].stack >= 64 ? (ITEMS[id].use === 'place' ? 64 : 8) : ITEMS[id].stack > 1 ? 4 : 1);

export interface CustomBox { title: string; yes: string; setup: DuelSetup; tab?: Tab; /** Against a bot nobody votes. */ alone?: boolean; run: (s: DuelSetup) => void }
export function customBox(o: CustomBox): void {
  let s: DuelSetup = structuredClone(o.setup), tab: Tab = o.tab ?? 'kit', sel: number | 'off' = 0;
  const mode = s.mode ?? 'duel', goal = MODES[mode].goal, hasKit = goal !== 'bed';
  if (!hasKit && tab === 'kit') tab = 'rules';
  let view: CharacterView | null = null;
  const body = h('div', { class: 'cbox hc-purple' }), tabs = h('div', { class: 'cbtabs', role: 'tablist' }), page = h('div', { class: 'cbpage sbody' }), foot = h('div', { class: 'cbfoot' });
  body.append(tabs, page, foot);

  const setRules = (r: Partial<DuelRules>) => { s = { ...s, rules: { ...s.rules, ...r } }; };
  /** The kit being built changes: here, and in the list of your own. */
  const setOwn = (k: Partial<OwnKit>) => {
    const was = s.rules.own!, now = cleanOwnKit({ ...was, ...k })!;
    settings.set('ownKits', settings.s.ownKits.map((x) => (x.name === was.name ? now : x)));
    setRules({ own: now });
  };
  /** A name nobody else in the list has. */
  const free = (name: string) => { let n = cleanKitName(name), i = 2; while (settings.s.ownKits.some((k) => k.name === n)) n = cleanKitName(`${name.slice(0, KIT_NAME_MAX - 3)} ${i++}`); return n; };
  const useOwn = (k: OwnKit) => { s = { ...s, kit: 'custom', rules: { ...s.rules, own: structuredClone(k) } }; sel = 0; };
  const newKit = (from: KitId | OwnKit) => {
    if (settings.s.ownKits.length >= OWN_KITS_MAX) return void toast(`You have ${OWN_KITS_MAX} kits. Delete one first.`, 'info');
    const k = typeof from === 'string' ? KITS[from] : null;
    const kit = cleanOwnKit(k ? { name: free(`My ${k.short}`), hotbar: k.hotbar, off: k.offhand, arrows: k.arrows, armor: k.armor } : { ...(from as OwnKit), name: free((from as OwnKit).name) })!;
    settings.set('ownKits', [...settings.s.ownKits, kit]);
    useOwn(kit);
    draw();
  };

  // ---------------------------------------------------------------- the kit
  const drawKit = () => {
    const own = s.kit === 'custom' ? s.rules.own ?? null : null, mine = settings.s.ownKits;
    const plain = goal === 'flag'
      ? h('div', { class: 'kslots' }, h('div', { class: 'kcell' }, (() => { const b = h('button', { class: `kslot${own ? '' : ' on'}`, type: 'button', style: '--k:#4aa8ff' }, icon('people'), h('span', { class: 'kn' }, 'Everybody picks')); b.addEventListener('click', () => pickKit('sword')); return b; })()))
      : kitRow(() => s.kit, (k) => pickKit(k), false, mode);
    const list = h('div', { class: 'kslots ownkits', role: 'radiogroup', 'aria-label': 'Your kits' });
    // The kit of this lobby may be somebody else's: it stands among yours, and can be kept.
    const all = own && !mine.some((k) => k.name === own.name) ? [own, ...mine] : mine;
    for (const k of all) {
      const b = ownTile(k, own?.name === k.name);
      b.addEventListener('click', () => { sound.ui('toggle'); useOwn(k); draw(); });
      list.append(h('div', { class: 'kcell' }, b));
    }
    const add = h('button', { class: 'kslot addkit', type: 'button', title: 'Build a new kit, starting from the one that is picked' }, icon('plus'), h('span', { class: 'kn' }, 'New kit'));
    add.addEventListener('click', () => { sound.ui('open'); newKit(own ?? s.kit); });
    list.append(h('div', { class: 'kcell' }, add));
    page.append(h('section', { class: 'sgrp' }, h('h3', { class: 'kh' }, h('span', { class: 'itile' }, icon('chest')), goal === 'flag' ? 'Kits' : 'Ready-made kits'), plain),
      h('section', { class: 'sgrp' }, h('h3', { class: 'kh' }, h('span', { class: 'itile' }, icon('hammer')), 'Your kits', h('span', { class: 'khm' }, `${mine.length} of ${OWN_KITS_MAX}`)), list));
    if (own) page.append(builder(own));
    else if (goal !== 'flag') {
      const k = KITS[s.kit], change = h('button', { class: 'btn sm', type: 'button' }, icon('pencil', 's'), 'Change this kit');
      change.addEventListener('click', () => newKit(s.kit));
      page.append(h('section', { class: 'sgrp kitshow' }, h('div', { class: 'row', style: 'gap:12px;justify-content:space-between;flex-wrap:wrap' }, h('b', { class: 'kname' }, k.name), change), kitLine(k, true), h('p', { class: 'small muted', style: 'margin:0' }, k.rule)));
    }
  };
  const pickKit = (k: KitId) => {
    const { own: _, ...rules } = s.rules;
    s = { ...s, kit: k, rules };
    draw();
  };

  const builder = (own: OwnKit): HTMLElement => {
    const at = (i: number | 'off'): Slot => (i === 'off' ? own.off : own.hotbar[i] ?? null);
    const put = (i: number | 'off', v: Slot) => setOwn(i === 'off' ? { off: v } : { hotbar: own.hotbar.map((x, k) => (k === i ? v : x)) });
    const cur = at(sel), hasBow = [...own.hotbar, own.off].some((x) => x?.[0] === 'bow');
    /** A slot of the kit: a click picks it, a right click empties it, things can be dropped on it. */
    const slot = (i: number | 'off') => {
      const v = at(i), b = h('button', { class: `bslot${sel === i ? ' on' : ''}`, type: 'button', draggable: v ? 'true' : null, 'data-slot': String(i), 'aria-label': `${i === 'off' ? 'Off-hand' : `Slot ${i + 1}`}: ${v ? ITEMS[v[0]].name : 'empty'}` },
        i === 'off' ? (v ? null : h('img', { class: 'px ghost', src: '/assets/items/shield.png', alt: '' })) : h('span', { class: 'bk' }, String(i + 1)), v ? itemPic(v[0]) : null, v && v[1] > 1 ? h('i', null, String(v[1])) : null);
      if (v) factTip(b, () => itemFacts(v[0]));
      b.addEventListener('click', () => { sel = i; sound.ui('click'); draw(); });
      b.addEventListener('contextmenu', (e) => { e.preventDefault(); if (v) { sel = i; put(i, null); sound.ui('back'); draw(); } });
      b.addEventListener('dragstart', (e) => e.dataTransfer?.setData('text/plain', `slot:${i}`));
      b.addEventListener('dragover', (e) => { e.preventDefault(); b.classList.add('over'); });
      b.addEventListener('dragleave', () => b.classList.remove('over'));
      b.addEventListener('drop', (e) => {
        e.preventDefault();
        const t = e.dataTransfer?.getData('text/plain') ?? '';
        if (t.startsWith('item:')) { const id = t.slice(5) as ItemId; put(i, [id, usual(id)]); }
        else if (t.startsWith('slot:')) {
          const from = t === 'slot:off' ? 'off' as const : Number(t.slice(5)), a = at(from);
          if (from === i) return;
          const bar = own.hotbar.map((x, k) => (k === i ? a : k === from ? v : x));
          setOwn({ hotbar: bar, off: i === 'off' ? a : from === 'off' ? v : own.off });
        } else return;
        sel = i;
        sound.play('equip', 'ui');
        draw();
      });
      return b;
    };
    /** Into the picked slot; then the next empty one is picked, so a kit is a row of clicks. */
    const give = (id: ItemId) => {
      put(sel, [id, usual(id)]);
      sound.play('place-wood', 'ui');
      const bar = s.rules.own!.hotbar, next = bar.findIndex((x, k) => !x && (sel === 'off' || k > sel));
      if (sel !== 'off' && next >= 0) sel = next;
      draw();
    };
    const shelf = h('div', { class: 'shelf' }, ...SHELF.map(([name, ids]) => h('div', { class: 'shg' }, h('span', { class: 'shn' }, name), h('div', { class: 'shr' }, ...ids.map((id) => {
      const b = h('button', { class: `bslot it${cur?.[0] === id ? ' has' : ''}`, type: 'button', draggable: 'true', 'data-item': id, 'aria-label': ITEMS[id].name }, itemPic(id));
      factTip(b, () => itemFacts(id));
      b.addEventListener('click', () => give(id));
      b.addEventListener('dragstart', (e) => e.dataTransfer?.setData('text/plain', `item:${id}`));
      return b;
    })))));
    // Armor: every piece in every material.
    const mats = MATERIALS.filter((m) => m !== 'none');
    const wear = (code: string, m: string) => { setOwn({ armor: code }); sound.play(m === 'none' ? 'place-cloth' : 'equip', 'ui'); draw(); };
    const armor = h('div', { class: 'armgrid', role: 'group', 'aria-label': 'Armor' }, h('span'), ...mats.map((m) => { const b = h('button', { class: `armset${own.armor === fullSet(m) ? ' on' : ''}`, type: 'button', title: `All ${ARMOR_STATS[m].name.toLowerCase()}`, 'data-set': m }, 'All'); b.addEventListener('click', () => wear(fullSet(m), m)); return b; }),
      ...PIECES.flatMap((p, i) => [h('span', { class: 'armn' }, PIECE_NAMES[p]), ...mats.map((m) => {
        const on = wornAt(own.armor, i) === m, b = h('button', { class: `bslot arm${on ? ' on' : ''}`, type: 'button', 'aria-pressed': String(on), 'data-arm': `${i}${m}`, 'aria-label': `${ARMOR_STATS[m].name} ${p}` }, piecePic(m, i));
        factTip(b, () => pieceFacts(m, i));
        b.addEventListener('click', () => wear(withPiece(own.armor, i, on ? 'none' : m), on ? 'none' : m));
        return b;
      })]));
    const a = armorOf(own.armor);
    const none = h('button', { class: 'btn ghost sm', type: 'button' }, icon('none', 's'), 'Take it all off');
    none.addEventListener('click', () => wear('----', 'none'));
    // Name, picture, copy and delete.
    const name = h('input', { class: 'field', value: own.name, maxlength: KIT_NAME_MAX, 'aria-label': 'Name of the kit', spellcheck: 'false' });
    name.addEventListener('change', () => { const n = cleanKitName(name.value); if (n !== own.name) { setOwn({ name: free(n) }); draw(); } });
    const act = (ic: string, label: string, run: () => void) => { const b = h('button', { class: 'btn ghost sm', type: 'button' }, icon(ic, 's'), label); b.addEventListener('click', run); return b; };
    const kept = settings.s.ownKits.some((k) => k.name === own.name);
    const head = h('div', { class: 'bhead' }, h('span', { class: 'itile' }, itemPic(own.icon)), name, cur && cur[0] !== own.icon ? act('picture', 'Use as picture', () => { setOwn({ icon: cur[0] }); draw(); }) : null,
      kept ? act('copy', 'Copy', () => newKit(own)) : act('save', 'Keep this kit', () => newKit(own)),
      kept ? act('trash', 'Delete', () => { settings.set('ownKits', settings.s.ownKits.filter((k) => k.name !== own.name)); sound.ui('back'); pickKit('sword'); }) : null);
    // The picked slot: how many, or take it out.
    const ctl = h('div', { class: 'bctl' });
    if (cur) {
      const id = cur[0], max = ITEMS[id].stack > 1 ? 99 : 1, step = (d: number) => { put(sel, [id, Math.max(1, Math.min(max, cur[1] + d))]); sound.ui('click'); draw(); };
      const small = (t: string, d: number, label: string) => { const b = h('button', { class: 'btn sm', type: 'button', 'aria-label': label }, t); b.addEventListener('click', () => step(d)); return b; };
      const out = h('button', { class: 'btn ghost sm', type: 'button' }, icon('trash', 's'), 'Take out');
      out.addEventListener('click', () => { put(sel, null); sound.ui('back'); draw(); });
      ctl.append(h('b', null, ITEMS[id].name), ...(max > 1 ? [small('-8', -8, 'Eight fewer'), small('-', -1, 'One fewer'), h('span', { class: 'num bcount' }, String(cur[1])), small('+', 1, 'One more'), small('+8', 8, 'Eight more')] : []), out);
    } else ctl.append(h('span', { class: 'small muted' }, sel === 'off' ? 'Pick what the other hand holds.' : `Slot ${sel + 1} is empty: click anything below, or drag it here.`));
    const arrows = hasBow ? h('div', { class: 'barrows' }, h('img', { class: 'px', src: '/assets/items/arrow.png', alt: '' }), h('b', null, 'Arrows'), range('Arrows', 0, 64, 1, own.arrows, String, (v) => { setOwn({ arrows: v }); refoot(); })) : null;
    const stage = h('div', { class: 'bstage' });
    queueMicrotask(() => {
      if (!stage.isConnected) return;
      view?.dispose();
      view = characterView(stage, account.skin, { plinth: false, yaw: 24, poses: false });
      view?.model.setGear(settings.s.gear);
      view?.model.setArmor(own.armor);
      view?.setHeld(cur?.[0] ?? own.hotbar[0]?.[0] ?? null, own.off?.[0] ?? null);
    });
    return h('section', { class: 'sgrp builder' }, head,
      h('div', { class: 'btop' }, stage, h('div', { class: 'bwear' }, h('div', { class: 'bl' }, h('span', null, 'Armor'), h('b', null, `${armorName(own.armor)}, ${a.points} of 20`), none), armor)),
      h('div', { class: 'bbar', role: 'group', 'aria-label': 'Hotbar' }, ...Array.from({ length: SLOTS }, (_, i) => slot(i)), h('span', { class: 'bsep' }), slot('off')), ctl, arrows, shelf);
  };
  const range = (label: string, lo: number, hi: number, step: number, v: number, fmt: (v: number) => string, on: (v: number) => void) => {
    const out = sliderValue(v, lo, hi, step, fmt), r = slider(lo, hi, step, v, label);
    r.addEventListener('input', () => { out.textContent = fmt(Number(r.value)); on(Number(r.value)); });
    return h('div', { class: 'rangew' }, r, out);
  };

  // ---------------------------------------------------------------- the arena
  const cards = <T extends string>(label: string, list: readonly T[], now: T, say: Record<T, string>, pics: Record<T, string>, set: (v: T) => void) => h('div', { class: 'seg arts', role: 'radiogroup', 'aria-label': label }, ...list.map((v) => {
    const b = h('button', { type: 'button', class: v === now ? 'on' : '', role: 'radio', 'aria-checked': String(v === now), 'data-v': v }, art(pics[v]), h('span', null, say[v]));
    b.addEventListener('click', () => { sound.ui('toggle'); set(v); draw(); });
    return b;
  }));
  const back = (label: string, key: keyof DuelRules) => { const r = resetButton(label); r.disabled = s.rules[key] === (key === 'firstTo' ? MODES[mode].firstTo : NORMAL_RULES[key]); r.addEventListener('click', () => { sound.ui('back'); setRules({ [key]: key === 'firstTo' ? MODES[mode].firstTo : NORMAL_RULES[key] }); draw(); }); return r; };
  const drawArena = () => {
    page.append(h('section', { class: 'sgrp' }, h('h3', { class: 'kh' }, h('span', { class: 'itile' }, icon('sun')), 'The sky'), settingRow({ tool: 'sky', label: 'Time of day', help: 'For everybody in this match.', pic: 'moon', kind: 'cards', control: cards('Time of day', SKY_RULES, s.rules.sky, SKY_SAY, { own: 'eye', day: 'sun', sunset: 'fire', night: 'moon' }, (sky) => setRules({ sky })), reset: back('Time of day', 'sky') })),
      h('section', { class: 'sgrp' }, h('h3', { class: 'kh' }, h('span', { class: 'itile' }, icon('picture')), 'Arena', h('span', { class: 'khm' }, 'Any of them')), mapTiles(() => s.map, (map) => { s = { ...s, map }; draw(); }, mode, !o.alone)));
  };

  // ---------------------------------------------------------------- the rules
  const drawRules = () => {
    const mix = (m: (typeof MIXES)[number]) => {
      const want = { ...NORMAL_RULES, ...m.set }, on = (Object.keys(NORMAL_RULES) as (keyof DuelRules)[]).every((k) => k === 'firstTo' || (k === 'sky' && !m.set.sky) || s.rules[k] === want[k]);
      const b = h('button', { class: `mix${on ? ' on' : ''}`, type: 'button', 'data-mix': m.name, 'aria-pressed': String(on) }, icon(m.icon), h('b', null, m.name), h('span', null, m.say));
      b.addEventListener('click', () => { sound.ui('toggle'); s = { ...s, rules: { ...want, sky: m.set.sky ?? s.rules.sky, firstTo: s.rules.firstTo, ...(s.rules.own ? { own: s.rules.own } : {}) } }; draw(); });
      return b;
    };
    page.append(h('section', { class: 'sgrp' }, h('h3', { class: 'kh' }, h('span', { class: 'itile' }, icon('dice')), 'Ready mixes', h('span', { class: 'khm' }, 'One click, then change what you like')), h('div', { class: 'mixes' }, ...MIXES.map(mix))));
    for (const g of GROUP_ORDER) {
      const rows: HTMLElement[] = [];
      for (const x of NUM_RULES) if (x.group === g && ruleFits(x.id, mode)) {
        const [lo, hi, step] = RULE_RANGE[x.id], reset = back(x.name, x.id);
        const usual = x.id === 'firstTo' ? MODES[mode].firstTo : NORMAL_RULES[x.id];
        rows.push(settingRow({ tool: x.id, label: x.id === 'firstTo' && goal ? 'Flags to win' : x.name, help: x.help, pic: x.icon, kind: 'range', reset, control: range(x.name, lo, hi, step, s.rules[x.id], x.say, (v) => { setRules({ [x.id]: v }); reset.disabled = v === usual; refoot(); }) }));
      }
      for (const x of SWITCH_RULES) if (x.group === g && ruleFits(x.id, mode)) {
        const reset = back(x.name, x.id);
        rows.push(settingRow({ tool: x.id, label: x.name, help: x.help, pic: x.icon, kind: 'toggle', reset, control: toggle(s.rules[x.id], (v) => { sound.ui('toggle'); setRules({ [x.id]: v }); reset.disabled = v === NORMAL_RULES[x.id]; refoot(); }, x.name) }));
      }
      if (g === 'Items and blocks') rows.push(settingRow({ tool: 'build', label: 'What can be broken', help: 'And built: Nothing means nobody builds either.', pic: 'hammer', kind: 'cards', reset: back('What can be broken', 'build'), control: cards('What can be broken', BUILD_RULES, s.rules.build, BUILD_SAY, { placed: 'i:planks', all: 'fire', none: 'none' }, (build) => setRules({ build })) }));
      page.append(h('section', { class: 'sgrp' }, h('h3', { class: 'kh' }, h('span', { class: 'itile' }, icon({ 'The match': 'trophy', Players: 'people', Fighting: 'swords', 'Items and blocks': 'chest' }[g])), g), h('div', { class: 'sgrid' }, ...rows)));
    }
  };

  // ---------------------------------------------------------------- all of it
  /** What it comes to, always in sight. */
  const refoot = () => {
    const w = ruleWords(s.rules, mode);
    clear(foot);
    foot.append(h('div', { class: 'cbwords' }, ...(w.length ? w : ['Normal rules']).map((x) => h('span', { class: 'prule' }, x))), countsNote(s.rules, mode));
    drawTabs();
  };
  const drawTabs = () => {
    const w = ruleWords(s.rules, mode), own = s.rules.own, m = s.map === 'vote' || s.map === 'random' ? null : mapInfo(s.map);
    clear(tabs);
    const t = (id: Tab, pic: Node, label: string, now: string, style = '') => {
      const b = h('button', { class: `cbtab${tab === id ? ' on' : ''}`, type: 'button', role: 'tab', 'aria-selected': String(tab === id), 'data-tab': id, style: style || null }, h('span', { class: 'itile' }, pic), h('span', { class: 'cbt' }, h('b', null, label), h('span', null, now)));
      b.addEventListener('click', () => { if (tab === id) return; tab = id; sound.ui('toggle'); draw(true); });
      tabs.append(b);
    };
    if (hasKit) t('kit', s.kit === 'custom' && own ? itemPic(own.icon) : goal === 'flag' ? icon('people') : itemPic(KITS[s.kit].hotbar[0]![0]), 'Kit', goal === 'flag' && !own ? 'Everybody picks' : kitName(s.kit, own));
    t('arena', icon(m ? 'picture' : s.map === 'vote' ? 'people' : 'dice'), 'Arena', mapPickName(s.map, mode), m ? `--pic:url(${m.img})` : '');
    t('rules', icon('gear'), 'Rules', w.length ? `${w.length} changed` : 'Normal');
  };
  const draw = (top = false) => {
    const y = top ? 0 : page.scrollTop;
    clear(page);
    page.className = `cbpage sbody hc-${tab === 'kit' ? 'purple' : tab === 'arena' ? 'green' : 'orange'}`;
    if (tab === 'kit') drawKit();
    else {
      view?.dispose();
      view = null;
      if (tab === 'arena') drawArena();
      else drawRules();
    }
    refoot();
    page.scrollTop = y;
  };
  draw(true);
  popup.show({
    title: o.title, icon: 'door', wide: true, cls: 'huge', body, closed: () => view?.dispose(),
    actions: [{ label: 'Cancel', cls: 'ghost' }, { label: o.yes, cls: 'primary', run: () => o.run(s) }],
  });
}

