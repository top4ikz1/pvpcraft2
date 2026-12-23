/**
 * Customize (spec sections 22, 25 and 37): a live 3D preview of your character, every cosmetic by category, search,
 * filters, undo, reset and saved presets. Everything is saved to your account the moment you pick it. Locked items
 * show exactly how to get them and how far along you are, and can be tried on in the preview; the Unlocks tab lists
 * every goal with what it earns, the closest first. The pickers themselves are in wardrobe.ts, shared with the
 * first-time setup.
 */
import { h, btn, clear, icon, item, disable } from '../core/dom.ts';
import { register, nav, toast, confirmBox, popup, addSearch } from '../core/ui.ts';
import { account } from '../core/account.ts';
import { settings, PRESETS_MAX, type Preset } from '../core/settings.ts';
import { sound } from '../core/sound.ts';
import { lobby } from '../net/lobby.ts';
import { characterView, showMenuWorld, type CharacterView } from '../game/menu-scene.ts';
import { KIT_ART } from '../game/kit-art.ts';
import { itemPicture, kitWeaponSprite } from '../game/cos-art.ts';
import { CATALOG, CAT_NAMES, CAT_ONE, NEWEST, UNLOCK_WORD, cosItem, type Cat, type CosItem } from '../../../shared/src/cosmetics/catalog.ts';
import { cleanGearCode, cleanSkinCode, defaultGear, effectLook, encodeGear, gearOf } from '../../../shared/src/cosmetics/gear.ts';
import { kitsFor, type StatKey } from '../../../shared/src/cosmetics/goals.ts';
import { goalRows, type GoalRow } from '../../../shared/src/cosmetics/unlocks.ts';
import { KITS, KIT_ORDER, type KitId } from '../../../shared/src/config/game.ts';
import { BANNER_DEFAULT, SHOWCASE_DEFAULT, encodeBanner } from '../core/custom.ts';
import { GROUP_NAMES, Wardrobe, findItems, goalBar, lookPicture, short, worn, type Group, type Worn } from './wardrobe.ts';

type TabId = 'character' | 'combat' | 'profile' | 'unlocks' | 'presets';

const TABS: { id: TabId; label: string; icon: string; hc: string; about: string; groups: Group[] }[] = [
  { id: 'character', label: 'Character', icon: 'tunic', hc: 'blue', about: 'Your skin, face, clothes and cape', groups: ['skin', 'body', 'hair', 'top', 'bottom', 'shoes', 'cape', 'hat', 'acc', 'draw'] },
  { id: 'combat', label: 'Weapons and effects', icon: 'swords', hc: 'red', about: 'What you hold and what your hits look like', groups: ['weapon', 'shield', 'trail', 'hitfx', 'hitsound', 'kill', 'pose', 'emote'] },
  // The accent colour and the menu background moved to Settings > Menus and colours (2026-12-15): how the game looks
  // is in Settings, what you wear is here.
  { id: 'profile', label: 'Profile', icon: 'crown', hc: 'gold', about: 'What other players see on your card', groups: ['banner', 'title', 'namecolor', 'badge', 'stats'] },
  { id: 'unlocks', label: 'Unlocks', icon: 'trophy', hc: 'purple', about: 'What you can earn by playing', groups: [] },
  { id: 'presets', label: 'Presets', icon: 'chest', hc: 'green', about: 'Save a whole look and switch back to it', groups: [] },
];
const tabOf = (cat: Cat): TabId => TABS.find((t) => t.groups.includes(cat === 'face' ? 'body' : cat))!.id;

type Filter = 'all' | 'mine' | 'locked' | 'new';
const FILTERS: [Filter, string, string][] = [
  ['all', 'All', 'Everything'], ['mine', 'Yours', 'Everything you can wear now'], ['locked', 'Locked', 'What you can still earn'], ['new', 'New', 'Added in the latest update'],
];

/** The picture beside a goal: the thing you do it with. */
function goalArt(stat: StatKey): HTMLElement {
  if (stat.startsWith('kit:')) return item(KIT_ART[stat.slice(4) as KitId]);
  const items: Partial<Record<StatKey, string>> = { blocked: 'shield', broken: 'axe', smashes: 'mace', arrows: 'bow', blasts: 'crystal', flawless: 'golden-apple' };
  const icons: Partial<Record<StatKey, string>> = {
    wins: 'trophy', played: 'swords', duels: 'swords', streak: 'fire', botwins: 'head', bots: 'head', expert: 'head', hits: 'target', crits: 'star', damage: 'heart',
    combo: 'bolt', combop: 'bolt', sprint: 'bolt', sweeps: 'crown', maps: 'picture', lessons: 'check', tutorial: 'check',
  };
  return items[stat] ? item(items[stat]!) : icon(icons[stat] ?? 'star');
}

let lastTab: TabId = 'character';
let lastGroup: Group = 'skin';

register({
  id: 'customize',
  title: 'Customize',
  icon: 'tunic',
  layout: 'menu',
  nav: 'customize',
  root: true,
  auth: true,
  render(ctx) {
    void showMenuWorld();
    const p = ctx.params;
    let tab: TabId = (TABS.some((t) => t.id === p['tab']) ? p['tab'] : lastTab) as TabId;
    let group: Group = (p['group'] as Group) ?? (tab === lastTab ? lastGroup : TABS.find((t) => t.id === tab)!.groups[0] ?? 'skin');
    let query = '';
    let filter: Filter = (FILTERS.some(([f]) => f === p['filter']) ? p['filter'] : 'all') as Filter;
    let kit: KitId = settings.s.lastKit;
    /** Unlocks: goals still open or done, and only those of one kit. */
    let done = false;
    let goalKit: KitId | '' = '';

    // ---------------------------------------------------------------- saving, undo
    const undo: Worn[] = [];
    let publish: ReturnType<typeof setTimeout> | null = null;
    /** Others see the new look once the account has it: send it and refresh the lobby, a moment after the last change. */
    const send = () => {
      if (publish) clearTimeout(publish);
      publish = setTimeout(() => {
        publish = null;
        void settings.flush().then(() => lobby.refresh());
      }, 1200);
    };
    ctx.cleanup(() => {
      if (!publish) return;
      clearTimeout(publish);
      void settings.flush().then(() => lobby.refresh());
    });
    const save = (next: Partial<Worn>): boolean => {
      const before = worn();
      if (JSON.stringify({ ...before, ...next }) === JSON.stringify(before)) return false;
      undo.push(before);
      if (undo.length > 40) undo.shift();
      settings.patch(next);
      w.trying = null;
      send();
      draw();
      return true;
    };

    let view: CharacterView | null = null;
    const pass = (c: CosItem) => filter === 'all' || (filter === 'new' ? c.since === NEWEST : account.owns(c) === (filter === 'mine'));
    const w = new Wardrobe({ save, view: () => view, redraw: () => draw(), pass, kit: () => kit });

    // ---------------------------------------------------------------- layout
    const root = h('div', { class: 'cust' });
    ctx.root.append(root);
    const tabsEl = h('div', { class: 'tabs', role: 'tablist', 'aria-label': 'Customize sections' });
    const undoBtn = btn('Undo', { cls: 'sm', onClick: () => doUndo() });
    const resetBtn = btn('Reset', { cls: 'ghost sm', onClick: () => void doReset() });
    const randomBtn = btn('Randomize look', { cls: 'ghost sm', onClick: () => (tab === 'combat' ? w.randomizeEffects() : w.randomize()) });
    // How the game itself looks (graphics, colours, menus, HUD) is in Settings: one click from here.
    const gameLook = btn('Game look', { cls: 'ghost sm', title: 'Graphics, accent colour, menus and the in-game display are in Settings', onClick: () => nav.go('settings', { tab: 'menus' }) });
    const head = h('div', { class: 'cust-head' }, tabsEl, h('div', { class: 'grow' }), gameLook, randomBtn, resetBtn, undoBtn);
    const stage = h('div', { class: 'cust-stage', 'aria-label': 'Your character. Drag to turn.' });
    const nameTag = h('div', { class: 'cust-name' });
    const tryBar = h('div', { class: 'cust-try', role: 'status' });
    const demo = h('div', { class: 'cust-demo' });
    const left = h('div', { class: 'cust-left card solid' }, stage, nameTag, tryBar, demo);
    const right = h('div', { class: 'cust-right card solid' });
    root.append(head, h('div', { class: 'cust-body' }, left, right));

    queueMicrotask(() => {
      if (ctx.gone) return;
      view = characterView(stage, account.skin, { yaw: -20 });
      view?.model.setGear(settings.s.gear);
      w.face(group);
    });
    ctx.cleanup(() => view?.dispose());
    ctx.cleanup(settings.on((_, ch) => {
      if (ch.includes('skin') || ch.includes('gear')) drawPreview();
    }));

    const drawPreview = () => {
      view?.setSkin(w.shownSkin);
      view?.model.setGear(w.shownGear);
      const g = gearOf(w.shownGear);
      clear(nameTag);
      const nc = cosItem('namecolor', g.namecolor)?.color ?? 'f2f4f8';
      nameTag.append(h('b', { style: `color:#${nc}` }, account.user?.nick ?? 'You'));
      if (g.title) nameTag.append(h('span', { class: 'tiny muted' }, cosItem('title', g.title)?.name ?? ''));
      clear(tryBar);
      const t = w.trying;
      if (t) {
        const u = t.item.unlock!;
        const bar = goalBar(t.item);
        tryBar.append(icon('lock', 's'), h('div', { class: 'col', style: 'gap:6px;flex:1;min-width:0' }, h('span', null, h('b', null, `Trying on ${t.item.name}. `), `${UNLOCK_WORD[u.by]}: ${u.how}`), ...(bar ? [bar] : [])),
          btn('Stop', { cls: 'ghost sm', onClick: () => { w.trying = null; draw(); } }));
      }
      tryBar.hidden = !t;
    };

    // ---------------------------------------------------------------- preview buttons (swing, hit, kill, pose, emote)
    const drawDemo = () => {
      clear(demo);
      const g = gearOf(w.shownGear);
      const fxOn = tab === 'combat';
      demo.append(...[
        btn('Swing', { cls: 'sm', title: fxOn ? `Swing with your trail (${cosItem('trail', g.trail)?.name ?? ''})` : 'Swing the weapon', onClick: () => (fxOn ? view?.fx('trail', effectLook(g, 'trail')) : view?.swing()) }),
        fxOn ? btn('Hit', { cls: 'sm', title: `Your hit particles (${cosItem('hitfx', g.hitfx)?.name ?? ''}) and hit sound`, onClick: () => { view?.fx('hitfx', effectLook(g, 'hitfx')); sound.hit(settings.s.hitSound, true); } }) : null,
        fxOn ? btn('Kill', { cls: 'sm', title: `Your kill effect (${cosItem('kill', g.kill)?.name ?? ''})`, onClick: () => view?.fx('kill', effectLook(g, 'kill')) }) : null,
        btn(`Pose: ${cosItem('pose', g.pose)?.name ?? ''}`, { cls: 'sm', onClick: () => view?.act(g.pose, 'pose') }),
        btn('Emote', { cls: 'sm', onClick: () => view?.act(settings.s.emotes[0] ?? 'wave', 'emote') }),
      ].filter((x): x is HTMLButtonElement => !!x));
    };

    // ---------------------------------------------------------------- tabs
    const openGroup = (t: TabId, g: Group) => {
      tab = lastTab = t;
      group = lastGroup = g;
      query = '';
      w.trying = null;
      if (g !== 'weapon') w.slot = '';
      w.face(g);
    };
    const drawTabs = () => {
      clear(tabsEl);
      for (const t of TABS) {
        const b = h('button', { class: `tab ctab hc-${t.hc}${t.id === tab ? ' on' : ''}`, type: 'button', role: 'tab', 'aria-selected': String(t.id === tab) },
          h('span', { class: 'itile sm' }, icon(t.icon)), t.label.toUpperCase());
        b.addEventListener('click', () => {
          if (tab === t.id) return;
          sound.ui('toggle');
          openGroup(t.id, t.groups[0] ?? 'skin');
          draw();
        });
        tabsEl.append(b);
      }
      disable(undoBtn, undo.length ? null : 'Nothing to undo yet');
      randomBtn.hidden = tab !== 'character' && tab !== 'combat';
      randomBtn.querySelector('span')!.textContent = tab === 'combat' ? 'Randomize effects' : 'Randomize look';
      resetBtn.hidden = tab === 'presets' || tab === 'unlocks';
    };

    // ---------------------------------------------------------------- the right side
    const draw = () => {
      // The card just clicked keeps the keyboard focus although the list is drawn again.
      const at = document.activeElement instanceof HTMLElement && right.contains(document.activeElement) ? document.activeElement.dataset['item'] : undefined;
      drawTabs();
      drawPreview();
      drawDemo();
      clear(right);
      const t = TABS.find((x) => x.id === tab)!;
      right.className = `cust-right card solid hc-${t.hc}`;
      right.append(h('div', { class: 'ph' }, h('span', { class: 'itile' }, icon(t.icon)), h('h3', null, t.label.toUpperCase()), h('span', { class: 'meta' }, t.about)));
      if (tab === 'presets') right.append(presetsPanel());
      else if (tab === 'unlocks') right.append(...unlocksPanel());
      else drawItems(t);
      if (at) right.querySelector<HTMLElement>(`[data-item="${at}"]`)?.focus({ preventScroll: true });
    };

    const drawItems = (t: (typeof TABS)[number]) => {
      const search = h('input', { class: 'field', type: 'search', placeholder: `Search ${t.label.toLowerCase()}`, value: query, 'aria-label': 'Search cosmetics', spellcheck: 'false' });
      search.addEventListener('input', () => {
        query = search.value;
        drawList();
      });
      const filt = h('div', { class: 'seg', role: 'radiogroup', 'aria-label': 'Show' });
      for (const [v, label, title] of FILTERS) {
        const b = h('button', { type: 'button', class: filter === v ? 'on' : '', role: 'radio', 'aria-checked': String(filter === v), title }, label);
        b.addEventListener('click', () => {
          filter = v;
          sound.ui('toggle');
          draw();
        });
        filt.append(b);
      }
      const tools = h('div', { class: 'cust-tools' }, search, filt);
      if (tab === 'combat') {
        tools.append(kitPick('Kit', 'The kit your character holds here', kit, (k) => {
          kit = k as KitId;
          w.slot = '';
          w.face(group);
          draw();
        }));
      }
      const chips = h('div', { class: 'mapchips cust-groups', role: 'tablist', 'aria-label': 'Category' });
      for (const gid of t.groups) {
        const b = h('button', { class: `chipbtn${gid === group && !query ? ' on' : ''}`, type: 'button', role: 'tab', 'aria-selected': String(gid === group) }, GROUP_NAMES[gid]);
        b.addEventListener('click', () => {
          sound.ui('toggle');
          openGroup(tab, gid);
          draw();
        });
        chips.append(b);
      }
      const list = h('div', { class: 'cust-list' });
      right.append(tools, chips, list);
      const drawList = () => {
        clear(list);
        if (!query.trim()) return void list.append(...w.panel(group));
        const found = findItems(t.groups, query, pass);
        if (!found.length) list.append(h('p', { class: 'muted' }, 'Nothing matches. Try a color, "cape" or "trail".'));
        for (const [cat, items] of found) list.append(h('h3', { class: 'cust-sub' }, CAT_NAMES[cat]), w.grid(cat, items));
      };
      drawList();
    };

    /** A small drop-down of kits. */
    const kitPick = (label: string, title: string, value: string, set: (k: string) => void, any = ''): HTMLElement => {
      const s = h('select', { class: 'field kitpick', 'aria-label': label, title });
      if (any) s.append(h('option', { value: '' }, any));
      for (const k of KIT_ORDER) s.append(h('option', { value: k }, KITS[k].name));
      s.value = value;
      s.addEventListener('change', () => {
        sound.ui('toggle');
        set(s.value);
      });
      return s;
    };

    // ---------------------------------------------------------------- unlocks
    const unlocksPanel = (): HTMLElement[] => {
      const rows = goalRows(account.progress);
      const have = CATALOG.filter((c) => account.owns(c)).length;
      const later = CATALOG.filter((c) => c.unlock && !c.unlock.need);
      const open = rows.filter((r) => r.f < 1), closed = rows.filter((r) => r.f >= 1);
      const shown = (done ? closed : open).filter((r) => !goalKit || kitsFor(r.stat).includes(goalKit));
      const list = h('div', { class: 'ugoals' });
      for (const r of shown) list.append(goalRow(r));
      if (!shown.length) {
        list.append(h('p', { class: 'muted' }, done ? 'No goal finished yet. Play a duel or a lesson and the first ones come quickly.' : goalKit ? `Nothing left to earn with ${KITS[goalKit].name}.` : 'You have earned everything there is to earn by playing.'));
      }
      const out: HTMLElement[] = [
        h('div', { class: 'usum' }, h('b', { class: 'num' }, `${have} / ${CATALOG.length}`), h('span', { class: 'muted' }, 'items are yours'),
          h('span', { class: 'gp big' }, h('i', { style: `width:${((have / CATALOG.length) * 100).toFixed(1)}%` }))),
        h('div', { class: 'cust-tools' },
          w.seg([['open', `To earn (${open.length})`], ['done', `Done (${closed.length})`]], done ? 'done' : 'open', (v) => {
            done = v === 'done';
            draw();
          }, 'Goals'),
          h('div', { class: 'grow' }),
          kitPick('Kit', 'Only goals you work on with this kit', goalKit, (k) => {
            goalKit = k as KitId | '';
            draw();
          }, 'Every kit')),
        list,
      ];
      if (!done && !goalKit && later.length) {
        out.push(h('h3', { class: 'cust-sub' }, 'With ranked tiers and quests'),
          h('p', { class: 'muted small' }, 'These wait for ranked play and quests, which are not in the game yet. You can already try them on.'),
          h('div', { class: 'ugoals later' }, ...later.map((c) => h('div', { class: 'ugoal' }, h('span', { class: 'gi' }, icon(c.unlock!.by === 'tier' ? 'crown' : 'calendar')), h('div', { class: 'gt' }, h('b', null, c.unlock!.how)), h('div', { class: 'gr' }, reward(c))))));
      }
      return out;
    };

    const reward = (c: CosItem): HTMLElement => {
      const b = h('button', { class: 'urew', type: 'button', title: `${c.name}: see it in ${CAT_NAMES[c.cat]}` }, w.picture(c) ?? icon(c.cat === 'title' ? 'crown' : 'star'), h('span', { class: 'nm' }, c.name), h('span', { class: 'tiny muted' }, CAT_ONE[c.cat]));
      b.addEventListener('click', () => {
        openGroup(tabOf(c.cat), c.cat === 'face' ? 'body' : c.cat);
        filter = 'all';
        if (account.owns(c)) {
          sound.ui('toggle');
          draw();
        } else w.pick(c);
        right.querySelector<HTMLElement>(`[data-item="${c.cat}:${c.id}"]`)?.scrollIntoView({ block: 'center' });
      });
      return b;
    };

    const goalRow = (r: GoalRow): HTMLElement => h('div', { class: `ugoal${r.f >= 1 ? ' done' : ''}` },
      h('span', { class: 'gi' }, goalArt(r.stat)),
      h('div', { class: 'gt' }, h('b', null, r.how),
        r.f >= 1 ? h('span', { class: 'tiny good' }, 'Done') : h('span', { class: 'gp', role: 'img', 'aria-label': `${r.have} of ${r.n}` }, h('i', { style: `width:${(r.f * 100).toFixed(1)}%` }), h('b', { class: 'num' }, `${short(r.have)} / ${short(r.n)}`))),
      h('div', { class: 'gr' }, ...r.items.map(reward)));

    // ---------------------------------------------------------------- presets
    const presetsPanel = (): HTMLElement => {
      const list = settings.s.presets;
      const box = h('div', { class: 'cust-presets' });
      list.forEach((pr, i) => {
        const g = gearOf(pr.gear);
        box.append(h('div', { class: 'cust-preset' },
          h('div', { class: 'pics' }, lookPicture(pr.skin, { side: 'front', crop: 'full' }, 'fig'), itemPicture(kitWeaponSprite(kit), g.weapon + (g.gripC ? `~${g.gripC}` : ''))),
          h('div', { class: 'pt' }, h('b', null, pr.name), h('span', { class: 'tiny muted' }, [cosItem('trail', g.trail), cosItem('kill', g.kill), cosItem('title', g.title)].filter((x) => x && x.id !== 'none').map((x) => x!.name).join(', '))),
          h('div', { class: 'acts2' },
            btn('Wear', { cls: 'sm primary', onClick: () => wearPreset(pr) }),
            btn('Save over', { cls: 'sm', onClick: () => void savePreset(i, pr.name) }),
            btn('Rename', { cls: 'ghost sm', onClick: () => void savePreset(i, pr.name, true) }),
            btn('Delete', { cls: 'ghost sm danger', onClick: () => void delPreset(i) }))));
      });
      const add = btn('Save what I wear now', { cls: 'primary', icon: 'plus', onClick: () => void savePreset(list.length) });
      disable(add, list.length >= PRESETS_MAX ? `All ${PRESETS_MAX} places are used. Delete one first.` : null);
      return h('div', { class: 'col', style: 'gap:10px' },
        h('p', { class: 'muted' }, `Save up to ${PRESETS_MAX} looks and change between them in one click. A preset keeps your character, weapon looks, effects, hit sound, emotes, title, badges and banner.`),
        h('div', { class: 'row', style: 'gap:10px;align-items:center' }, add, h('span', { class: 'muted small num' }, `${list.length} / ${PRESETS_MAX}`)),
        list.length ? box : h('p', { class: 'muted' }, 'No presets yet.'));
    };

    const wearPreset = (pr: Preset) => {
      // An item the preset holds that is not yours (a code from someone else) becomes the default.
      const own = account.earned;
      save({
        skin: cleanSkinCode(pr.skin, 's1', own), gear: cleanGearCode(pr.gear, own),
        ...(pr.hitSound && account.has('hitsound', pr.hitSound) ? { hitSound: pr.hitSound } : {}),
        ...(pr.emotes ? { emotes: pr.emotes.filter((x) => account.has('emote', x)) } : {}),
        ...(pr.badges ? { badges: pr.badges.filter((x) => account.has('badge', x)) } : {}),
        ...(pr.banner ? { banner: pr.banner } : {}),
      });
      view?.act(gearOf(settings.s.gear).pose, 'pose');
      toast(`Wearing ${pr.name}.`, 'good');
    };

    const askName = (start: string): Promise<string | null> => new Promise((res) => {
      const input = h('input', { class: 'field', value: start, maxlength: 24, 'aria-label': 'Preset name' });
      popup.show({
        title: 'Preset name', body: input,
        actions: [{ label: 'Cancel', cls: 'ghost', run: () => res(null) }, { label: 'Save', cls: 'primary', key: 'Enter', run: () => res(input.value.trim().slice(0, 24) || start) }],
        cancel: () => res(null),
      });
    });

    const savePreset = async (i: number, name = `Look ${i + 1}`, renameOnly = false) => {
      const n = await askName(name);
      if (n === null || ctx.gone) return;
      const list = [...settings.s.presets];
      const cur = list[i], me = worn();
      list[i] = renameOnly && cur ? { ...cur, name: n } : { name: n, skin: me.skin, gear: me.gear, hitSound: me.hitSound, emotes: me.emotes, badges: me.badges, banner: me.banner };
      settings.set('presets', list.filter(Boolean).slice(0, PRESETS_MAX));
      toast(renameOnly ? 'Preset renamed.' : `Saved as ${n}.`, 'good');
      draw();
    };

    const delPreset = async (i: number) => {
      const pr = settings.s.presets[i];
      if (!pr || !(await confirmBox('Delete preset?', `"${pr.name}" will be gone. What you wear now stays.`, 'Delete', true))) return;
      settings.set('presets', settings.s.presets.filter((_, j) => j !== i));
      draw();
    };

    // ---------------------------------------------------------------- undo and reset
    const doUndo = () => {
      const s = undo.pop();
      if (!s) return;
      sound.ui('back');
      settings.patch(s);
      w.trying = null;
      send();
      draw();
    };

    const doReset = async () => {
      const what = tab === 'character' ? 'your character (back to Scout, no cape, hat or accessory)' : tab === 'combat' ? 'weapon looks and effects' : 'banner, title, name color, badges and showcased stats';
      if (!(await confirmBox('Reset?', `This resets ${what}. Undo brings it back.`, 'Reset'))) return;
      const g = gearOf(settings.s.gear), d = defaultGear();
      if (tab === 'character') save({ skin: 's1' });
      else if (tab === 'combat') save({ gear: encodeGear({ ...d, title: g.title, namecolor: g.namecolor }), emotes: ['wave', 'clap', 'nod', 'cheer'], hitSound: 'classic' });
      else save({ gear: encodeGear({ ...g, title: d.title, namecolor: d.namecolor }), banner: encodeBanner(BANNER_DEFAULT), badges: [], showcase: [...SHOWCASE_DEFAULT] });
    };

    draw();
  },
});

// The / search finds cosmetics too (section 25).
addSearch(() => CATALOG.filter((c) => c.id !== 'none').map((c) => ({
  label: `${c.name}`, hint: `Customize · ${CAT_NAMES[c.cat]}`, icon: 'head', keywords: `${c.tags ?? ''} cosmetic ${CAT_NAMES[c.cat]}`,
  run: () => nav.go('customize', { tab: tabOf(c.cat), group: c.cat === 'face' ? 'body' : c.cat }),
})));
addSearch(() => [
  { label: 'Customize', hint: 'Skins, capes, trails, titles', icon: 'head', keywords: 'skin look character cosmetics cape hat', run: () => nav.go('customize') },
  { label: 'Unlocks', hint: 'What you can earn by playing', icon: 'trophy', keywords: 'goals achievements rewards rare earn progress', run: () => nav.go('customize', { tab: 'unlocks' }) },
]);
