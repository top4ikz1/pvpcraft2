/**
 * Customize (spec sections 22, 25 and 37): a live 3D preview of your character, every cosmetic by category, search,
 * filters, undo, reset and five saved presets. Everything is saved to your account the moment you pick it. Rare items
 * show exactly how to get them and can be tried on in the preview, but not worn until earned. The Profile tab also
 * builds the profile banner and picks badges, showcased stats, the accent colour and the menu background.
 */
import { h, btn, clear, icon } from '../core/dom.ts';
import { register, nav, toast, confirmBox, popup, addSearch } from '../core/ui.ts';
import { account } from '../core/account.ts';
import { settings } from '../core/settings.ts';
import { sound } from '../core/sound.ts';
import { lobby } from '../net/lobby.ts';
import { characterView, showMenuWorld, type CharacterView } from '../game/menu-scene.ts';
import { figureUrl, headUrlNow } from '../game/skin-art.ts';
import { CATALOG, CAT_NAMES, UNLOCK_WORD, cosItem, isUnlocked, itemsOf, type Cat, type CosItem } from '../../../shared/src/cosmetics/catalog.ts';
import { appearanceOf, encodeAppearance, randomLook, PREMADE, type Appearance, type Look } from '../../../shared/src/cosmetics/look.ts';
import { defaultGear, encodeGear, gearOf, type Gear } from '../../../shared/src/cosmetics/gear.ts';
import { KITS } from '../../../shared/src/config/game.ts';
import { openSkinEditor } from './skin-editor.ts';
import { badgePicture, fxPicture, itemPicture, kitWeaponSprite, poseShot, soundPicture } from '../game/cos-art.ts';
import { bannerCanvas, bannerChoice } from '../game/banner-art.ts';
import { mapInfo } from '../game/map-info.ts';
import { themeColors } from '../core/theme.ts';
import { ARENAS } from '../../../shared/src/world/maps.ts';
import {
  ACCENTS, BADGES_MAX, BANNER_COLORS, BANNER_DEFAULT, BANNER_EMBLEMS, BANNER_PATTERNS, MENU_TIMES, SHOWCASE, SHOWCASE_DEFAULT, SHOWCASE_MAX,
  decodeBanner, encodeBanner, statValue, type Banner, type MenuTime,
} from '../core/custom.ts';
import { accentHex } from '../core/theme.ts';

type TabId = 'character' | 'combat' | 'profile' | 'presets';
type Group = Cat | 'body' | 'draw' | 'banner' | 'stats' | 'accent' | 'menubg';
/** Groups that are panels rather than catalog items. */
const PANELS: Group[] = ['body', 'draw', 'banner', 'stats', 'accent', 'menubg'];

const TABS: { id: TabId; label: string; icon: string; hc: string; about: string; groups: Group[] }[] = [
  { id: 'character', label: 'Character', icon: 'tunic', hc: 'blue', about: 'Your skin, face, clothes and cape', groups: ['skin', 'body', 'hair', 'top', 'bottom', 'shoes', 'cape', 'hat', 'acc', 'draw'] },
  { id: 'combat', label: 'Weapons and effects', icon: 'swords', hc: 'red', about: 'What you hold and what your hits look like', groups: ['weapon', 'shield', 'trail', 'hitfx', 'hitsound', 'kill', 'pose', 'emote'] },
  // The accent colour and the menu background moved to Settings > Menus and colours (2026-12-15): how the game looks
  // is in Settings, what you wear is here.
  { id: 'profile', label: 'Profile', icon: 'crown', hc: 'gold', about: 'What other players see on your card', groups: ['banner', 'title', 'namecolor', 'badge', 'stats'] },
  { id: 'presets', label: 'Presets', icon: 'chest', hc: 'green', about: 'Save a whole look and switch back to it', groups: [] },
];

const GROUP_NAMES: Record<Group, string> = { ...CAT_NAMES, body: 'Body and face', draw: 'Draw or upload', banner: 'Banner', stats: 'Showcased stats', accent: 'Accent color', menubg: 'Menu background' };

/** Color swatches offered next to "Any color" for each colored part. */
const SWATCH: Record<string, string[]> = {
  skin: ['f5d6bc', 'f0c29a', 'e8b48c', 'e0ac7e', 'd9a073', 'c98d62', 'b98058', 'a8714a', '8a5a3c', '6b4028'],
  hair: ['15110e', '2a1c12', '3a2414', '5a3a22', '8f5a2e', 'b0562a', 'c4642c', 'e3b347', 'd8d0c4', 'f0ead8', '2e2238', 'a01e1e'],
  eyes: ['3a2616', '4a2e1a', '2f7d4f', '3d6b3a', '4a6fa8', '3a5a8a', '6a5a8a', '5a7fa8'],
  cloth: ['2f5fbf', 'd9822b', '3f8f5a', '8a3fb8', 'c23b3b', '2b9aa0', '2e2f38', 'f2c53d', '5b3b25', 'dbe6f0', 'c45a6a', 'f0f0ec'],
  dark: ['2a2f3d', '2d3b52', '3b3330', '22222a', '414a58', '35486a', '4f5a3a', '6a5a40', '1d2438', '3a4a6a', '8a2a1a', 'd8d8e0'],
  shoe: ['2b2b31', 'e9e9e9', '4a3322', '1c1c22', 'd94a3a', '5a6270', '2b4f8f', 'e8e4dc'],
};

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
    let filter: 'all' | 'free' | 'rare' = 'all';
    /** A rare item being tried on: shown in the preview only. */
    let trying: { item: CosItem; skin: string; gear: string } | null = null;

    // ---------------------------------------------------------------- what is worn, undo
    const worn = () => ({
      skin: account.skin, gear: settings.s.gear, emotes: [...settings.s.emotes], hitSound: settings.s.hitSound,
      banner: settings.s.banner, badges: [...settings.s.badges], showcase: [...settings.s.showcase], accent: settings.s.accent, menuMap: settings.s.menuMap, menuTime: settings.s.menuTime,
    });
    type Snap = ReturnType<typeof worn>;
    const undo: Snap[] = [];
    const app = (): Appearance => appearanceOf(account.skin);
    const gear = (): Gear => gearOf(settings.s.gear);
    let publish: ReturnType<typeof setTimeout> | null = null;
    const save = (next: Partial<Snap>) => {
      const before = worn();
      if (JSON.stringify({ ...before, ...next }) === JSON.stringify(before)) return;
      undo.push(before);
      if (undo.length > 40) undo.shift();
      settings.patch(next);
      trying = null;
      // Others see the new look once the account has it: send now and reconnect the lobby (debounced).
      if (publish) clearTimeout(publish);
      publish = setTimeout(() => void settings.flush().then(() => lobby.refresh()), 1200);
      draw();
    };
    ctx.cleanup(() => {
      if (publish) {
        clearTimeout(publish);
        void settings.flush().then(() => lobby.refresh());
      }
    });
    const setLook = (f: (a: Appearance) => Appearance) => save({ skin: encodeAppearance(f(app())) });
    const setGear = (k: keyof Gear, v: string) => save({ gear: encodeGear({ ...gear(), [k]: v }) });

    // ---------------------------------------------------------------- layout
    const root = h('div', { class: 'cust' });
    ctx.root.append(root);
    const tabsEl = h('div', { class: 'tabs', role: 'tablist', 'aria-label': 'Customize sections' });
    const undoBtn = btn('Undo', { cls: 'sm', onClick: () => doUndo() });
    const resetBtn = btn('Reset', { cls: 'ghost sm', onClick: () => void doReset() });
    const randomBtn = btn('Randomize look', { cls: 'ghost sm', onClick: () => setLook((a) => ({ ...a, look: randomLook(Math.random), upload: '' })) });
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

    let view: CharacterView | null = null;
    queueMicrotask(() => {
      if (ctx.gone) return;
      view = characterView(stage, account.skin, { yaw: -20 });
      view?.model.setGear(settings.s.gear);
      faceFor(group);
    });
    ctx.cleanup(() => view?.dispose());
    ctx.cleanup(settings.on((_, ch) => {
      if (ch.includes('skin') || ch.includes('gear')) drawPreview();
    }));

    const shownSkin = () => trying?.skin ?? account.skin;
    const shownGear = () => gearOf(trying?.gear ?? settings.s.gear);

    const drawPreview = () => {
      view?.setSkin(shownSkin());
      view?.model.setGear(trying?.gear ?? settings.s.gear);
      const g = shownGear();
      clear(nameTag);
      const nc = cosItem('namecolor', g.namecolor)?.color ?? 'f2f4f8';
      nameTag.append(h('b', { style: `color:#${nc}` }, account.user?.nick ?? 'You'));
      if (g.title) nameTag.append(h('span', { class: 'tiny muted' }, cosItem('title', g.title)?.name ?? ''));
      clear(tryBar);
      if (trying) {
        const u = trying.item.unlock!;
        tryBar.append(icon('lock', 's'), h('span', null, h('b', null, `Trying on ${trying.item.name}. `), `${UNLOCK_WORD[u.by]}: ${u.how}`),
          btn('Stop', { cls: 'ghost sm', onClick: () => { trying = null; draw(); } }));
      }
      tryBar.hidden = !trying;
    };

    // ---------------------------------------------------------------- preview buttons (swing, pose, emote)
    const drawDemo = () => {
      clear(demo);
      const g = shownGear();
      const fxOn = tab === 'combat';
      demo.append(...[
        btn('Swing', { cls: 'sm', title: fxOn ? `Swing with your trail (${cosItem('trail', g.trail)?.name ?? ''})` : 'Swing the weapon', onClick: () => (fxOn ? view?.fx('trail', g.trail) : view?.swing()) }),
        fxOn ? btn('Hit', { cls: 'sm', title: `Your hit particles (${cosItem('hitfx', g.hitfx)?.name ?? ''}) and hit sound`, onClick: () => { view?.fx('hitfx', g.hitfx); sound.hit(settings.s.hitSound, true); } }) : null,
        fxOn ? btn('Kill', { cls: 'sm', title: `Your kill effect (${cosItem('kill', g.kill)?.name ?? ''})`, onClick: () => view?.fx('kill', g.kill) }) : null,
        btn(`Pose: ${cosItem('pose', g.pose)?.name ?? ''}`, { cls: 'sm', onClick: () => view?.act(g.pose, 'pose') }),
        btn('Emote', { cls: 'sm', onClick: () => view?.act(settings.s.emotes[0] ?? 'wave', 'emote') }),
      ].filter((x): x is HTMLButtonElement => !!x));
    };

    /** Capes and backpacks are on the back: turn the character round while those are shown. */
    // The character holds the kit's items; while the shield designs are shown it holds a shield in the off-hand, so a
    // picked design shows (owner 2026-12-16: "the shield is also broken like the design": it showed nowhere).
    const faceFor = (gid: Group) => {
      const k = KITS[settings.s.lastKit];
      view?.setHeld(k.hotbar[0]?.[0] ?? 'diamond_sword', gid === 'shield' ? 'shield' : k.offhand?.[0] ?? null);
      view?.block(gid === 'shield');
      view?.turn(gid === 'cape' || gid === 'acc' ? 160 : -20);
    };

    // ---------------------------------------------------------------- tabs
    const drawTabs = () => {
      clear(tabsEl);
      for (const t of TABS) {
        const b = h('button', { class: `tab ctab hc-${t.hc}${t.id === tab ? ' on' : ''}`, type: 'button', role: 'tab', 'aria-selected': String(t.id === tab) },
          h('span', { class: 'itile sm' }, icon(t.icon)), t.label.toUpperCase());
        b.addEventListener('click', () => {
          if (tab === t.id) return;
          sound.ui('toggle');
          tab = t.id;
          lastTab = tab;
          group = t.groups[0] ?? 'skin';
          lastGroup = group;
          query = '';
          faceFor(group);
          draw();
        });
        tabsEl.append(b);
      }
      undoBtn.disabled = !undo.length;
      undoBtn.title = undo.length ? 'Undo the last change' : 'Nothing to undo yet';
      randomBtn.hidden = tab !== 'character';
    };

    // ---------------------------------------------------------------- the item list
    const draw = () => {
      drawTabs();
      drawPreview();
      drawDemo();
      clear(right);
      const t = TABS.find((x) => x.id === tab)!;
      right.className = `cust-right card solid hc-${t.hc}`;
      right.append(h('div', { class: 'ph' }, h('span', { class: 'itile' }, icon(t.icon)), h('h3', null, t.label.toUpperCase()), h('span', { class: 'meta' }, t.about)));
      if (tab === 'presets') {
        right.append(presetsPanel());
        return;
      }
      const search = h('input', { class: 'field', type: 'search', placeholder: `Search ${t.label.toLowerCase()}`, value: query, 'aria-label': 'Search cosmetics', spellcheck: 'false' });
      search.addEventListener('input', () => {
        query = search.value;
        drawList();
        search.focus();
      });
      const filt = h('div', { class: 'seg', role: 'radiogroup', 'aria-label': 'Show' });
      for (const [v, label] of [['all', 'All'], ['free', 'Free'], ['rare', 'Earned']] as const) {
        const b = h('button', { type: 'button', class: filter === v ? 'on' : '', role: 'radio', 'aria-checked': String(filter === v), title: v === 'rare' ? 'Rare items earned through tiers, quests and achievements' : undefined }, label);
        b.addEventListener('click', () => {
          filter = v;
          sound.ui('toggle');
          draw();
        });
        filt.append(b);
      }
      const chips = h('div', { class: 'mapchips cust-groups', role: 'tablist', 'aria-label': 'Category' });
      for (const gid of t.groups) {
        const b = h('button', { class: `chipbtn${gid === group && !query ? ' on' : ''}`, type: 'button', role: 'tab', 'aria-selected': String(gid === group) }, GROUP_NAMES[gid]);
        b.addEventListener('click', () => {
          sound.ui('toggle');
          group = gid;
          lastGroup = gid;
          query = '';
          faceFor(gid);
          draw();
        });
        chips.append(b);
      }
      const list = h('div', { class: 'cust-list' });
      right.append(h('div', { class: 'cust-tools' }, search, filt), chips, list);
      const drawList = () => {
        clear(list);
        const q = query.trim().toLowerCase();
        if (q) {
          const cats = t.groups.filter((x): x is Cat => !PANELS.includes(x));
          const found = CATALOG.filter((c) => cats.includes(c.cat) && `${c.name} ${CAT_NAMES[c.cat]} ${c.tags ?? ''} ${c.desc ?? ''}`.toLowerCase().includes(q));
          if (!found.length) list.append(h('p', { class: 'muted' }, 'Nothing matches. Try a color, "cape" or "trail".'));
          for (const cat of cats) {
            const items = found.filter((c) => c.cat === cat && pass(c));
            if (items.length) list.append(h('h3', { class: 'cust-sub' }, CAT_NAMES[cat]), grid(cat, items));
          }
          return;
        }
        list.append(...groupPanel(group));
      };
      drawList();
    };

    const pass = (c: CosItem) => filter === 'all' || (filter === 'free' ? !c.unlock : !!c.unlock);

    // ---------------------------------------------------------------- one category
    const groupPanel = (gid: Group): HTMLElement[] => {
      const a = app();
      if (gid === 'body') {
        return [
          colorRow('Skin tone', SWATCH['skin']!, a.look.skin, (c) => setLook((x) => ({ ...x, look: { ...x.look, skin: c } }))),
          colorRow('Eyes', SWATCH['eyes']!, a.look.eyes, (c) => setLook((x) => ({ ...x, look: { ...x.look, eyes: c } }))),
          h('div', { class: 'cust-row' }, h('b', null, 'Arms'), seg([['slim', 'Slim (3 pixels)'], ['classic', 'Classic (4 pixels)']], a.look.arms,
            (v) => setLook((x) => ({ ...x, look: { ...x.look, arms: v as Look['arms'] } })))),
          h('h3', { class: 'cust-sub' }, 'Face'),
          grid('face', itemsOf('face')),
        ];
      }
      if (gid === 'draw') return [drawPanel()];
      if (gid === 'banner') return bannerPanel();
      if (gid === 'stats') return statsPanel();
      if (gid === 'accent') return accentPanel();
      if (gid === 'menubg') return menuPanel();
      const items = itemsOf(gid).filter(pass);
      const out: HTMLElement[] = [];
      if (a.upload && ['skin', 'hair', 'top', 'bottom', 'shoes'].includes(gid)) {
        out.push(h('div', { class: 'cust-note', role: 'note' }, h('span', null, 'You are wearing your own drawn skin. Picking a part here switches back to your parts look; Undo brings the drawn skin back.')));
      }
      if (gid === 'hair') out.push(colorRow('Hair color', SWATCH['hair']!, a.look.hair, (c) => setLook((x) => ({ ...x, look: { ...x.look, hair: c } }))));
      if (gid === 'top') {
        out.push(colorRow('Color', SWATCH['cloth']!, a.look.topColor, (c) => setLook((x) => ({ ...x, look: { ...x.look, topColor: c } }))));
        out.push(colorRow(detailName(a.look.top), SWATCH['cloth']!, a.look.detail, (c) => setLook((x) => ({ ...x, look: { ...x.look, detail: c } }))));
      }
      if (gid === 'bottom') out.push(colorRow('Color', SWATCH['dark']!, a.look.bottomColor, (c) => setLook((x) => ({ ...x, look: { ...x.look, bottomColor: c } }))));
      if (gid === 'shoes') {
        out.push(colorRow('Color', SWATCH['shoe']!, a.look.shoeColor, (c) => setLook((x) => ({ ...x, look: { ...x.look, shoeColor: c } }))));
        out.push(colorRow('Sole', SWATCH['shoe']!, a.look.sole, (c) => setLook((x) => ({ ...x, look: { ...x.look, sole: c } }))));
      }
      if (gid === 'emote') out.push(h('p', { class: 'muted small' }, 'Tick up to four emotes for the emote key. Click a name to see it.'));
      if (gid === 'hitsound') out.push(h('p', { class: 'muted small' }, 'The sound you hear when your hits land.'));
      if (gid === 'title') out.push(h('p', { class: 'muted small' }, 'Shown under your name in duels and on your profile.'));
      if (gid === 'badge') out.push(h('p', { class: 'muted small' }, `Pick up to ${BADGES_MAX} to show on your profile. Kit badges are free; others are earned.`));
      out.push(items.length ? grid(gid, items) : h('p', { class: 'muted' }, filter === 'rare' ? 'No earned items here.' : 'Nothing here.'));
      return out;
    };

    const detailName = (top: Look['top']) => ({ jacket: 'Shirt', hoodie: 'Strings', armor: 'Metal', sweater: 'Band', vest: 'Shirt', robe: 'Trim', tank: 'Stripe', tee: 'Detail' })[top];

    /** Is this item what you wear now? */
    const isOn = (c: CosItem): boolean => {
      const a = app(), g = gear();
      switch (c.cat) {
        case 'skin': return !a.upload && JSON.stringify(PREMADE[Number(c.id.slice(1)) - 1]) === JSON.stringify(a.look);
        case 'hair': return a.look.hairStyle === c.id;
        case 'face': return a.look.face === c.id;
        case 'top': return a.look.top === c.id;
        case 'bottom': return a.look.bottom === c.id;
        case 'shoes': return a.look.shoes === c.id;
        case 'cape': return a.cape === c.id;
        case 'hat': return a.hat === c.id;
        case 'acc': return a.acc === c.id;
        case 'emote': return settings.s.emotes.includes(c.id);
        case 'hitsound': return settings.s.hitSound === c.id;
        case 'badge': return settings.s.badges.includes(c.id);
        default: return (g as unknown as Record<string, string>)[c.cat] === c.id;
      }
    };

    /** What the character would look like with this item (for its card and for trying it on). */
    const withItem = (c: CosItem): { skin: string; gear: string } => {
      const a = app();
      const g = gear();
      const L = (p: Partial<Look>) => encodeAppearance({ ...a, upload: '', look: { ...a.look, ...p } });
      switch (c.cat) {
        case 'skin': return { skin: encodeAppearance({ ...a, upload: '', look: { ...PREMADE[Number(c.id.slice(1)) - 1]! } }), gear: settings.s.gear };
        case 'hair': return { skin: L({ hairStyle: c.id as Look['hairStyle'] }), gear: settings.s.gear };
        case 'face': return { skin: L({ face: c.id as Look['face'] }), gear: settings.s.gear };
        case 'top': return { skin: L({ top: c.id as Look['top'] }), gear: settings.s.gear };
        case 'bottom': return { skin: L({ bottom: c.id as Look['bottom'] }), gear: settings.s.gear };
        case 'shoes': return { skin: L({ shoes: c.id as Look['shoes'] }), gear: settings.s.gear };
        case 'cape': return { skin: encodeAppearance({ ...a, cape: c.id as Appearance['cape'] }), gear: settings.s.gear };
        case 'hat': return { skin: encodeAppearance({ ...a, hat: c.id as Appearance['hat'] }), gear: settings.s.gear };
        case 'acc': return { skin: encodeAppearance({ ...a, acc: c.id as Appearance['acc'] }), gear: settings.s.gear };
        default: return { skin: account.skin, gear: encodeGear({ ...g, [c.cat]: c.id }) };
      }
    };

    const pick = (c: CosItem) => {
      if (!isUnlocked(c)) {
        // Try it on in the preview; it cannot be worn until earned.
        trying = { item: c, ...withItem(c) };
        sound.ui('toggle');
        if (c.cat === 'pose') view?.act(c.id, 'pose');
        if (c.cat === 'emote') view?.act(c.id, 'emote');
        if (c.cat === 'trail' || c.cat === 'hitfx' || c.cat === 'kill') view?.fx(c.cat, c.id);
        draw();
        return;
      }
      sound.ui('toggle');
      if (c.cat === 'emote') {
        const cur = settings.s.emotes;
        view?.act(c.id, 'emote');
        if (cur.includes(c.id)) save({ emotes: cur.filter((x) => x !== c.id) });
        else if (cur.length >= 4) toast('Four emotes at most. Untick one first.', 'bad');
        else save({ emotes: [...cur, c.id] });
        return;
      }
      if (c.cat === 'hitsound') {
        sound.hit(c.id);
        save({ hitSound: c.id });
        return;
      }
      if (c.cat === 'badge') {
        const cur = settings.s.badges;
        if (cur.includes(c.id)) save({ badges: cur.filter((x) => x !== c.id) });
        else if (cur.length >= BADGES_MAX) toast(`${BADGES_MAX} badges at most. Untick one first.`, 'bad');
        else save({ badges: [...cur, c.id] });
        return;
      }
      if (c.cat === 'pose') view?.act(c.id, 'pose');
      if (c.cat === 'trail' || c.cat === 'hitfx' || c.cat === 'kill') view?.fx(c.cat, c.id);
      if (c.cat === 'title') {
        save({ gear: encodeGear({ ...gear(), title: isOn(c) ? '' : c.id }) });
        return;
      }
      const w = withItem(c);
      if (w.skin !== account.skin) save({ skin: w.skin });
      else if (w.gear !== settings.s.gear) setGear(c.cat as keyof Gear, c.id);
      if (c.cat === 'weapon' || c.cat === 'shield') view?.swing();
    };

    /** A grid of item cards. */
    const grid = (cat: Cat, items: CosItem[]): HTMLElement => {
      const g = h('div', { class: `cust-grid ${['skin', 'hair', 'face', 'top', 'bottom', 'shoes', 'cape', 'hat', 'acc'].includes(cat) ? 'tall' : ''}`, role: 'listbox', 'aria-label': CAT_NAMES[cat] });
      for (const c of items) {
        const on = isOn(c);
        const locked = !isUnlocked(c);
        const b = h('button', {
          class: `cust-item${on ? ' on' : ''}${locked ? ' locked' : ''}${trying?.item === c ? ' trying' : ''}`, type: 'button', role: 'option', 'aria-selected': String(on),
          title: locked ? `${UNLOCK_WORD[c.unlock!.by]}: ${c.unlock!.how}` : c.desc ?? c.name,
        });
        const art = itemArt(c, () => b.isConnected && (b.matches(':hover') || b.classList.contains('on') || b.classList.contains('trying')));
        b.append(...[art, h('span', { class: 'nm' }, c.name),
          locked ? h('span', { class: 'how' }, icon('lock', 's'), c.unlock!.how) : c.desc && !art ? h('span', { class: 'how' }, c.desc) : null].filter((x): x is HTMLElement => !!x));
        b.addEventListener('click', () => pick(c));
        b.addEventListener('pointerenter', () => (art as HTMLCanvasElement & { play?: () => void } | null)?.play?.());
        g.append(b);
      }
      return g;
    };

    const itemArt = (c: CosItem, live: () => boolean): HTMLElement | null => {
      const k = KITS[settings.s.lastKit];
      switch (c.cat) {
        case 'weapon':
          return itemPicture(kitWeaponSprite(settings.s.lastKit), c.id);
        case 'shield':
          return itemPicture('shield', c.id);
        case 'trail': case 'hitfx': case 'kill':
          return fxPicture(c.cat, c.id, { skin: account.skin, weapon: kitWeaponSprite(settings.s.lastKit), accent: accentHex(), live });
        case 'hitsound':
          return soundPicture(c.id, accentHex());
        case 'badge':
          return badgePicture(c.id, accentHex());
        case 'pose': case 'emote': {
          const im = h('img', { class: 'px art shot', alt: '', width: 72, height: 96 });
          void poseShot(account.skin, settings.s.gear, k.hotbar[0]?.[0] ?? null, c.id, c.cat).then((url) => url && (im.src = url));
          return im;
        }
        case 'skin': case 'hair': case 'face':
          return h('img', { class: 'px art head', src: headUrlNow(withItem(c).skin), alt: '' });
        case 'top': case 'bottom': case 'shoes': case 'hat': case 'acc':
          return h('img', { class: 'px art fig', src: figureUrl(withItem(c).skin), alt: '' });
        case 'cape':
          return h('img', { class: 'px art fig', src: figureUrl(withItem(c).skin, 'back'), alt: '' });
        case 'namecolor':
          return h('span', { class: 'art swatch', style: `background:#${c.color}` });
        case 'title':
          return null;
        default:
          return null;
      }
    };

    // ---------------------------------------------------------------- profile panels (section 22)
    const bannerPanel = (): HTMLElement[] => {
      const b = decodeBanner(settings.s.banner);
      const setB = (p: Partial<Banner>) => save({ banner: encodeBanner({ ...b, ...p }) });
      const colors = (label: string, value: string, on: (id: string) => void) => {
        const sw = h('div', { class: 'swatches', role: 'radiogroup', 'aria-label': label });
        for (const [id, hex] of BANNER_COLORS) {
          const c = h('button', { class: `sw${id === value ? ' on' : ''}`, type: 'button', role: 'radio', 'aria-checked': String(id === value), 'aria-label': id, title: id, style: `background:#${hex}` });
          c.addEventListener('click', () => on(id));
          sw.append(c);
        }
        return h('div', { class: 'cust-row' }, h('b', null, label), sw);
      };
      const choices = (kind: 'pattern' | 'emblem', list: [string, string][], value: string, on: (id: string) => void) => {
        const g = h('div', { class: `bgrid ${kind}`, role: 'radiogroup', 'aria-label': kind === 'pattern' ? 'Pattern' : 'Emblem' });
        for (const [id, name] of list) {
          const c = h('button', { class: `bopt${id === value ? ' on' : ''}`, type: 'button', role: 'radio', 'aria-checked': String(id === value), title: name }, bannerChoice(b, kind, id), h('span', null, name));
          c.addEventListener('click', () => on(id));
          g.append(c);
        }
        return g;
      };
      const any = <T>(a: readonly T[]): T => a[Math.floor(Math.random() * a.length)]!;
      return [
        h('p', { class: 'muted small' }, 'Your banner is the background of your profile.'),
        h('div', { class: 'bprev' }, bannerCanvas(b, 4, 'banner')),
        h('div', { class: 'row', style: 'gap:8px' },
          btn('Random banner', {
            cls: 'sm', onClick: () => {
              const base = any(BANNER_COLORS)[0];
              let pc = any(BANNER_COLORS)[0];
              while (pc === base) pc = any(BANNER_COLORS)[0];
              setB({ base, pattern: any(BANNER_PATTERNS)[0], pcolor: pc, emblem: any(BANNER_EMBLEMS)[0], ecolor: any(['white', 'sun', 'ink', 'slate']) });
            },
          }),
          btn('Default', { cls: 'ghost sm', onClick: () => setB({ ...BANNER_DEFAULT }) })),
        colors('Background', b.base, (id) => setB({ base: id })),
        h('h3', { class: 'cust-sub' }, 'Pattern'), choices('pattern', BANNER_PATTERNS, b.pattern, (id) => setB({ pattern: id })),
        colors('Pattern color', b.pcolor, (id) => setB({ pcolor: id })),
        h('h3', { class: 'cust-sub' }, 'Emblem'), choices('emblem', BANNER_EMBLEMS, b.emblem, (id) => setB({ emblem: id })),
        colors('Emblem color', b.ecolor, (id) => setB({ ecolor: id })),
      ];
    };

    const statsPanel = (): HTMLElement[] => {
      const cur = settings.s.showcase;
      const st = account.user?.stats;
      const list = h('div', { class: 'showlist', role: 'group', 'aria-label': 'Showcased stats' });
      for (const s of SHOWCASE) {
        const at = cur.indexOf(s.id);
        const b = h('button', { class: `showopt${at >= 0 ? ' on' : ''}`, type: 'button', 'aria-pressed': String(at >= 0) },
          h('span', { class: 'ord num' }, at >= 0 ? String(at + 1) : ''), h('span', { class: 'nm' }, s.label), h('b', { class: 'num' }, st ? statValue(s.id, st) : '-'));
        b.addEventListener('click', () => {
          sound.ui('toggle');
          if (at >= 0) save({ showcase: cur.filter((x) => x !== s.id) });
          else if (cur.length >= SHOWCASE_MAX) toast(`${SHOWCASE_MAX} stats at most. Untick one first.`, 'bad');
          else save({ showcase: [...cur, s.id] });
        });
        list.append(b);
      }
      return [h('p', { class: 'muted small' }, `Pick up to ${SHOWCASE_MAX} stats for the top of your profile, in the order you tick them.`), list,
        h('div', { class: 'row' }, btn('Default', { cls: 'ghost sm', onClick: () => save({ showcase: [...SHOWCASE_DEFAULT] }) }))];
    };

    const accentPanel = (): HTMLElement[] => {
      const cur = settings.s.accent;
      const t = themeColors(cur);
      const out: HTMLElement[] = [
        h('p', { class: 'muted small' }, 'Buttons, tabs, outlines and highlights use this color. Any color works: a dark one is lifted until it reads well on the dark panels.'),
        colorRow('Accent', ACCENTS, cur, (c) => save({ accent: c })),
      ];
      if (t.accent !== cur) out.push(h('p', { class: 'small', role: 'status' }, 'Shown as ', h('span', { class: 'acc-chip', style: `background:#${t.accent}` }), ` #${t.accent}, lifted from #${cur} so it stays readable.`));
      out.push(
        h('div', { class: 'acc-prev', 'aria-label': 'Preview' }, btn('Play', { cls: 'primary sm' }), btn('Second', { cls: 'sm' }), h('span', { class: 'pill blue' }, 'Selected'), h('span', { class: 'acc-text' }, 'Highlighted text')),
        h('div', { class: 'row' }, btn('Default blue', { cls: 'ghost sm', onClick: () => save({ accent: '4c8dff' }) })));
      return out;
    };

    const menuPanel = (): HTMLElement[] => {
      const maps = h('div', { class: 'mbg-maps', role: 'radiogroup', 'aria-label': 'Arena' });
      for (const id of ARENAS) {
        const m = mapInfo(id);
        const on = settings.s.menuMap === id;
        const b = h('button', { class: `mbg${on ? ' on' : ''}`, type: 'button', role: 'radio', 'aria-checked': String(on) },
          h('img', { src: m.img, alt: '', loading: 'lazy' }), h('span', { class: 'nm' }, m.name), h('span', { class: 'tiny muted' }, m.theme));
        b.addEventListener('click', () => save({ menuMap: id }));
        maps.append(b);
      }
      return [
        h('p', { class: 'muted small' }, 'The arena behind the menus and its time of day. It changes behind this screen as you pick. The neon cities are always at night; matches on every other arena are played in daylight.'),
        h('h3', { class: 'cust-sub' }, 'Arena'), maps,
        h('div', { class: 'cust-row' }, h('b', null, 'Time of day'), seg(MENU_TIMES.map((x) => [x.id, x.label] as [string, string]), settings.s.menuTime, (v) => save({ menuTime: v as MenuTime }))),
      ];
    };

    // ---------------------------------------------------------------- colors
    const colorRow = (label: string, swatches: string[], value: string, set: (c: string) => void): HTMLElement => {
      const row = h('div', { class: 'cust-row' }, h('b', null, label));
      const sw = h('div', { class: 'swatches', role: 'radiogroup', 'aria-label': label });
      for (const c of swatches) {
        const b = h('button', { class: `sw${c === value ? ' on' : ''}`, type: 'button', role: 'radio', 'aria-checked': String(c === value), 'aria-label': `#${c}`, style: `background:#${c}` });
        b.addEventListener('click', () => set(c));
        sw.append(b);
      }
      const any = h('input', { type: 'color', class: 'anycolor', value: `#${value}`, 'aria-label': `${label}: any color`, title: 'Any color' });
      any.addEventListener('change', () => set(any.value.slice(1).toLowerCase()));
      sw.append(h('label', { class: 'anyw', title: 'Any color' }, any, h('span', { class: 'tiny' }, 'Any')));
      row.append(sw);
      return row;
    };

    const seg = (opts: [string, string][], value: string, set: (v: string) => void): HTMLElement => {
      const s = h('div', { class: 'seg', role: 'radiogroup' });
      for (const [v, label] of opts) {
        const b = h('button', { type: 'button', class: v === value ? 'on' : '', role: 'radio', 'aria-checked': String(v === value) }, label);
        b.addEventListener('click', () => set(v));
        s.append(b);
      }
      return s;
    };

    // ---------------------------------------------------------------- draw or upload
    const drawPanel = (): HTMLElement => {
      const a = app();
      const box = h('div', { class: 'col', style: 'gap:12px' },
        h('p', { class: 'muted' }, 'Paint your own skin pixel by pixel, or upload a 64 by 64 skin file. The server checks it: the head, body, arms and legs must be solid, so nobody is ever see-through.'),
        h('div', { class: 'row', style: 'gap:8px;flex-wrap:wrap' },
          btn('Open the pixel editor', { cls: 'primary', onClick: () => openSkinEditor({ start: account.skin, onSaved: (code) => save({ skin: code }) }) }),
          btn('Upload a skin file', { onClick: () => openSkinEditor({ start: account.skin, upload: true, onSaved: (code) => save({ skin: code }) }) })),
        a.upload ? h('div', { class: 'row', style: 'gap:8px;align-items:center' }, h('span', { class: 'pill blue' }, 'Custom skin on'),
          btn('Use my parts look instead', { cls: 'ghost sm', onClick: () => setLook((x) => ({ ...x, upload: '' })) })) : null);
      return box;
    };

    // ---------------------------------------------------------------- presets
    const presetsPanel = (): HTMLElement => {
      const box = h('div', { class: 'col', style: 'gap:10px' },
        h('p', { class: 'muted' }, 'Save up to five looks with their weapon looks and effects, and switch between them in one click. Saved to your account.'));
      const list = settings.s.presets;
      for (let i = 0; i < 5; i++) {
        const pr = list[i];
        if (!pr) {
          box.append(h('div', { class: 'cust-preset empty' }, h('span', { class: 'muted' }, `Empty slot ${i + 1}`),
            btn('Save current look here', { cls: 'sm', onClick: () => void savePreset(i) })));
          continue;
        }
        box.append(h('div', { class: 'cust-preset' }, h('img', { class: 'px', src: headUrlNow(pr.skin), alt: '', width: 44, height: 44 }),
          h('b', null, pr.name),
          h('div', { class: 'grow' }),
          btn('Wear', { cls: 'sm primary', onClick: () => { save({ skin: pr.skin, gear: pr.gear }); toast(`Wearing ${pr.name}.`, 'good'); } }),
          btn('Save over', { cls: 'sm', onClick: () => void savePreset(i, pr.name) }),
          btn('Rename', { cls: 'ghost sm', onClick: () => void savePreset(i, pr.name, true) }),
          btn('Delete', { cls: 'ghost sm danger', onClick: () => void delPreset(i) })));
      }
      return box;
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
      if (n === null) return;
      const list = [...settings.s.presets];
      const cur = list[i];
      list[i] = renameOnly && cur ? { ...cur, name: n } : { name: n, skin: account.skin, gear: settings.s.gear };
      settings.set('presets', list.filter(Boolean));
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
      if (publish) clearTimeout(publish);
      publish = setTimeout(() => void settings.flush().then(() => lobby.refresh()), 1200);
      draw();
    };

    const doReset = async () => {
      const what = tab === 'character' ? 'your character (back to Scout, no cape, hat or accessory)' : tab === 'combat' ? 'weapon looks and effects' : tab === 'profile' ? 'banner, title, name color, badges and showcased stats' : 'nothing';
      if (tab === 'presets') return;
      if (!(await confirmBox('Reset?', `This resets ${what}. Undo brings it back.`, 'Reset'))) return;
      if (tab === 'character') save({ skin: 's1' });
      else if (tab === 'combat') {
        const d = defaultGear();
        save({ gear: encodeGear({ ...gear(), weapon: d.weapon, shield: d.shield, trail: d.trail, hitfx: d.hitfx, kill: d.kill, pose: d.pose }), emotes: ['wave', 'clap', 'nod', 'cheer'], hitSound: 'classic' });
      } else save({ gear: encodeGear({ ...gear(), title: '', namecolor: 'white' }), banner: encodeBanner(BANNER_DEFAULT), badges: [], showcase: [...SHOWCASE_DEFAULT] });
    };

    draw();
  },
});

// The / search finds cosmetics too (section 25).
addSearch(() => CATALOG.filter((c) => c.id !== 'none').map((c) => ({
  label: `${c.name}`, hint: `Customize · ${CAT_NAMES[c.cat]}`, icon: 'head', keywords: `${c.tags ?? ''} cosmetic ${CAT_NAMES[c.cat]}`,
  run: () => nav.go('customize', { tab: TABS.find((t) => t.groups.includes(c.cat))?.id ?? 'character', group: c.cat }),
})));
addSearch(() => [{ label: 'Customize', hint: 'Skins, capes, trails, titles', icon: 'head', keywords: 'skin look character cosmetics cape hat', run: () => nav.go('customize') }]);
