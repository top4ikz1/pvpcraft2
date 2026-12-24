/**
 * Settings (sections 10, 25, 28, 29, 40): Controls, Video, Audio, HUD, Accessibility and Account. Basic shows what
 * most players need, Advanced shows everything; each setting has a one-line explanation and its own reset.
 * Changes apply at once (sound plays a sample, the interface resizes live). The same panel opens inside the pause
 * menu, without the Account tab.
 */
import { h, btn, clear, toggle, ago, slider, sliderValue, icon } from '../core/dom.ts';
import { register, nav, popup, confirmBox, toast, errorBox, addSearch } from '../core/ui.ts';
import { api } from '../core/api.ts';
import { account, type User } from '../core/account.ts';
import { settings, DEFS, ACTIONS, PRESETS, DEFAULT_KEYS, keyName, defaults, type Def, type Tab, type Action, type Settings } from '../core/settings.ts';
import { sound } from '../core/sound.ts';
import { lobby } from '../net/lobby.ts';
import { field, errText, codesPanel } from './auth.ts';
import { characterView, showMenuWorld, type CharacterView } from '../game/menu-scene.ts';
import { PACKS } from '../game/fx-pack.ts';
import { gearOf } from '../../../shared/src/cosmetics/gear.ts';
import { KITS } from '../../../shared/src/config/game.ts';
import { hudTools, openSettingsCode, slotOrderTools } from './settings-tools.ts';
import { CHOICE_ART, GROUP_ART, PICS, art, resetButton, settingGroup, settingRow } from './setting-row.ts';
import { musicBox } from './music-box.ts';
import { bigPicture } from '../game/map-info.ts';
import { hudStyleTools, pointerTools } from './hud-styles.ts';
import { hiddenSkinsNote } from './skin-report.ts';
import { ownerCodeBox } from './owner.ts';
import { accentTools, menuBackgroundTools } from './look-tools.ts';
import { NICK_RULE, PASSWORD_RULE, SECURITY_QUESTIONS, MIN_ANSWER, checkPassword, cleanNick } from '../../../shared/src/account/rules.ts';

type AnyTab = Tab | 'style' | 'account';
/**
 * One tab per thing, each saying what it holds (owner 2026-12-15: "make the customization more organized ... its very
 * hard to find where to like edit the look of the game"). How the game looks is here: the world (Graphics), the menus
 * and colours, the in-game display (HUD) and the hit effects; your character and what you wear are in Customize.
 */
const TABS: { id: AnyTab; label: string; icon: string; hc: string; about: string }[] = [
  { id: 'controls', label: 'Controls', icon: 'mouse', hc: 'blue', about: 'Mouse or trackpad, sensitivity and every key.' },
  { id: 'video', label: 'Graphics', icon: 'picture', hc: 'green', about: 'How the world looks and how smoothly it runs: the quality preset, shadows, water, sky and color, the camera, and frame rate.' },
  { id: 'menus', label: 'Menus and colors', icon: 'palette', hc: 'purple', about: 'How the menus look: the accent color on every button, the size, motion, your mouse pointer, and the arena behind them.' },
  { id: 'hud', label: 'HUD', icon: 'heart', hc: 'red', about: 'What shows on your screen during a match, where it sits, and the items in your hands.' },
  { id: 'style', label: 'HUD style', icon: 'marker', hc: 'gold', about: 'What it all looks like: hearts, hotbar, attack charge, crosshair, hit marker, damage numbers, combo and score.' },
  { id: 'effects', label: 'Effects', icon: 'spark', hc: 'orange', about: 'Hits, kills and the final-kill replay: the effect pack, particles, shake and flashes.' },
  { id: 'audio', label: 'Audio', icon: 'speaker', hc: 'teal', about: 'How loud everything is, the music with every song, and what the menus sound like.' },
  { id: 'social', label: 'Friends and chat', icon: 'people', hc: 'blue', about: 'Who can reach you, which corner cards show, and chat while you play.' },
  { id: 'access', label: 'Accessibility', icon: 'eye', hc: 'gold', about: 'Less motion, no flashes, and color vision.' },
  { id: 'account', label: 'Account', icon: 'lock', hc: 'pink', about: 'Your name, password, recovery codes, devices and data.' },
];

let advanced = localStorage.getItem('pvp2.advanced') === '1';

/** One setting row: label, explanation, control, reset. */
/** The `refresh` of each row, so a change updates the row that is there (see row). */
const refreshers = new WeakMap<HTMLElement, () => void>();

/**
 * One setting. The row is made once and brought up to date in place (`refreshers`), never replaced: a slider pressed
 * on its bar changes the setting before the browser gives it the focus, so a page that redrew the changed row took the
 * slider away from under the pointer and the drag died after one step (owner 2026-12-17: "many of the sliders are
 * broken").
 */
function row(d: Def): HTMLElement {
  const v = settings.s[d.key];
  let control: HTMLElement;
  let show: () => void;
  if (d.type === 'toggle') {
    const t = toggle(!!v, (on) => {
      settings.set(d.key, on as never);
    }, d.label);
    control = t;
    show = () => t.setOn(!!settings.s[d.key]);
  } else if (d.type === 'range') {
    const out = sliderValue(Number(v), d.min!, d.max!, d.step!, d.fmt ?? String);
    const r = slider(d.min!, d.max!, d.step!, Number(v), d.label);
    // Interface size zooms the whole menu, this slider too: applied during a drag, it moved the slider under the
    // pointer and ran it to the end (owner 2026-12-16: "the slider is still broken"). It applies when the drag ends.
    const live = d.key !== 'guiScale';
    r.addEventListener('input', () => {
      out.textContent = d.fmt ? d.fmt(Number(r.value)) : r.value;
      if (live) settings.set(d.key, Number(r.value) as never);
    });
    r.addEventListener('change', () => {
      if (!live) settings.set(d.key, Number(r.value) as never);
      if (d.key === 'volMaster' || d.key === 'volCombat') sound.hit();
      else if (d.key === 'volUi') sound.ui('click');
      else if (d.key === 'volSteps') { sound.play('step-grass', 'steps'); sound.play('step-stone', 'steps', { wait: 0.32 }); }
    });
    control = h('div', { class: 'rangew' }, r, out);
    show = () => {
      const now = Number(settings.s[d.key]);
      // Held down, it shows where the hand is (Interface size takes its value only when let go).
      if (r.matches(':active')) return;
      r.setTo(now);
      out.textContent = d.fmt ? d.fmt(now) : String(now);
    };
  } else {
    const pics = PICS.has(d.key), arts = CHOICE_ART[d.key];
    control = h('div', { class: `seg${pics ? ' pics' : arts ? ' arts' : ''}`, role: 'radiogroup', 'aria-label': d.label });
    const parts: [HTMLElement, unknown][] = [];
    show = () => {
      for (const [b, c] of parts) {
        const on = settings.s[d.key] === c;
        b.classList.toggle('on', on);
        b.setAttribute('aria-checked', String(on));
      }
    };
    for (const c of d.choices!) {
      const b = h('button', { type: 'button', role: 'radio', 'data-v': c.v }, pics ? h('img', { class: 'shot', src: `/assets/set-${d.key}-${c.v}.webp`, alt: '', loading: 'lazy', draggable: 'false' }) : arts ? art(arts[c.v] ?? 'gear') : null, h('span', null, c.label));
      parts.push([b, c.v]);
      b.addEventListener('click', () => {
        if (d.key === 'preset') settings.patch(PRESETS[c.v as Settings['preset']]);
        else settings.set(d.key, c.v as never);
        // After the change, so picking Menu sounds plays the ones you picked.
        sound.ui('toggle');
      });
      control.append(b);
    }
  }
  const reset = resetButton(d.label);
  reset.addEventListener('click', () => {
    sound.ui('back');
    settings.reset([d.key]);
  });
  const el = settingRow({ key: d.key, label: d.label, help: d.help, advanced: d.advanced, control, reset, kind: d.type === 'choice' && (PICS.has(d.key) || CHOICE_ART[d.key]) ? 'cards' : d.type });
  const refresh = () => {
    show();
    reset.disabled = JSON.stringify(settings.s[d.key]) === JSON.stringify(defaults()[d.key]);
  };
  refresh();
  refreshers.set(el, refresh);
  return el;
}

/** Key bindings: click a key, press the new one (Esc cancels, Backspace clears an optional key). */
function keysBox(inGame: boolean): HTMLElement {
  const box = h('div', { class: 'keys' });
  const draw = () => {
    clear(box);
    const keys = settings.s.keys;
    const dupes = new Set<string>();
    const seen = new Map<string, Action>();
    for (const a of ACTIONS) {
      const k = keys[a.id];
      if (!k) continue;
      if (seen.has(k)) {
        dupes.add(a.id);
        dupes.add(seen.get(k)!);
      }
      seen.set(k, a.id);
    }
    for (const a of ACTIONS) {
      const b = h('button', { class: `btn sm keybtn${dupes.has(a.id) ? ' dupe' : ''}`, type: 'button', 'aria-label': `${a.label}: ${keyName(keys[a.id])}. Click to change.` }, keyName(keys[a.id]));
      b.addEventListener('click', () => listen(a.id, b));
      box.append(h('div', { class: 'krow' }, h('span', null, a.label), dupes.has(a.id) ? h('span', { class: 'tiny bad' }, 'Same key twice') : null, b));
    }
    if (!inGame) {
      box.append(h('div', { class: 'row', style: 'justify-content:flex-end;margin-top:6px' },
        btn('Reset all keys', { cls: 'ghost sm', onClick: () => { settings.set('keys', { ...DEFAULT_KEYS }); toast('Keys reset to the defaults.'); } })));
    }
  };
  const listen = (a: Action, b: HTMLButtonElement) => {
    sound.ui('click');
    b.textContent = 'Press a key or mouse button';
    b.classList.add('listening');
    const done = (code: string | null) => {
      removeEventListener('keydown', onKey, true);
      removeEventListener('mousedown', onMouse, true);
      if (code !== null) settings.set('keys', { ...settings.s.keys, [a]: code });
      draw();
    };
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.code === 'Escape') return done(null);
      if (e.code === 'Backspace' && a === 'sprint') return done('');
      // Keys the browser keeps for itself (section 10: never rely on browser shortcuts).
      if (['MetaLeft', 'MetaRight', 'F5', 'F11', 'F12'].includes(e.code)) {
        toast(`${keyName(e.code)} is used by the browser. Pick another key.`, 'bad');
        return done(null);
      }
      done(e.code);
    };
    const onMouse = (e: MouseEvent) => {
      if (e.target === b && e.button === 0) return; // the click that started listening
      e.preventDefault();
      e.stopPropagation();
      done(`Mouse${e.button}`);
    };
    setTimeout(() => {
      addEventListener('keydown', onKey, true);
      addEventListener('mousedown', onMouse, true);
    }, 0);
  };
  draw();
  return box;
}

/** Every key, for screens outside Settings (the guided setup). */
export function keysPanel(): HTMLElement {
  const box = h('div', null, keysBox(false));
  const unsub = settings.on((_, ch) => {
    if (!box.isConnected) return unsub();
    if (ch.includes('keys')) box.replaceChildren(keysBox(false));
  });
  return box;
}

/** The rows of these settings, kept up to date, for screens outside Settings (the guided setup). */
export function settingRows(keys: (keyof Settings)[]): HTMLElement {
  const rows = keys.map((k) => row(DEFS.find((d) => d.key === k)!));
  const box = h('div', { class: 'srows sgrid' }, ...rows);
  const unsub = settings.on(() => {
    if (!box.isConnected) return unsub();
    for (const r of rows) refreshers.get(r)?.();
  });
  return box;
}

/** Other names a link, a search or an older version may use for a tab. */
const TAB_ALIAS: Record<string, AnyTab> = { accessibility: 'access', graphics: 'video', sound: 'audio', menu: 'menus', looks: 'menus', keys: 'controls', crosshair: 'style' };

/** The tab to open: a name this version does not know opens Controls instead of failing. */
function tabOf(x: unknown): AnyTab {
  const s = String(x ?? '');
  const id = TAB_ALIAS[s] ?? s;
  return TABS.find((t) => t.id === id)?.id ?? 'controls';
}

/** The settings of one tab. Also used inside the pause menu (`inGame`). */
export function settingsPanel(first: AnyTab, o: { inGame?: boolean; map?: string } = {}): HTMLElement {
  const start = tabOf(first);
  let tab: AnyTab = start;
  const wrap = h('div', { class: `settings${o.inGame ? ' ingame' : ''}` });
  const tabs = h('div', { class: 'stablist', role: 'tablist', 'aria-orientation': 'vertical' });
  const body = h('div', { class: 'card sbody' });
  const advBtn = toggle(advanced, (v) => {
    advanced = v;
    localStorage.setItem('pvp2.advanced', v ? '1' : '0');
    drawBody();
  }, 'Show advanced settings');
  const drawTabs = () => {
    clear(tabs);
    for (const t of TABS) {
      if (t.id === 'account' && (o.inGame || !account.user)) continue;
      if (o.inGame && t.id === 'controls' && start !== 'controls') continue;
      if (o.inGame && start === 'controls' && t.id !== 'controls') continue;
      const b = h('button', { title: t.label, class: `stab hc-${t.hc}${t.id === tab ? ' on' : ''}`, type: 'button', role: 'tab', 'aria-selected': String(t.id === tab) },
        h('span', { class: 'itile' }, icon(t.icon)), h('span', null, t.label));
      b.addEventListener('click', () => {
        tab = t.id;
        sound.ui('toggle');
        drawTabs();
        drawBody();
      });
      tabs.append(b);
    }
  };
  const drawBody = () => {
    clear(body);
    const t = TABS.find((x) => x.id === tab) ?? TABS[0]!;
    body.className = `card sbody hc-${t.hc}`;
    // The arena this belongs to: the one being played, or the one behind the menus.
    body.append(h('div', { class: 'ph sban', style: `--pic:url(${bigPicture(o.map ?? settings.s.menuMap)})` }, h('span', { class: 'itile' }, icon(t.icon)),
      h('div', { class: 'col', style: 'gap:3px;min-width:0' }, h('h3', null, t.label.toUpperCase()), h('p', { class: 'tababout' }, t.about))));
    if (tab === 'account') {
      body.append(accountPanel());
      return;
    }
    const defs = DEFS.filter((d) => d.tab === tab && (advanced || !d.advanced));
    const hidden = DEFS.filter((d) => d.tab === tab && d.advanced && !advanced).length;
    if (tab === 'effects' && !o.inGame) body.append(fxPreview());
    const groups: { name: string; rows: Node[] }[] = [];
    for (const d of defs) {
      const last = groups[groups.length - 1];
      if (!last || (d.group && d.group !== last.name)) groups.push({ name: d.group ?? t.label, rows: [row(d)] });
      else last.rows.push(row(d));
      if (d.key === 'showCustomSkins') groups[groups.length - 1]!.rows.push(hiddenSkinsNote());
    }
    for (const g of groups) body.append(settingGroup(g.name, ...g.rows, g.name === 'Music' ? musicBox() : null));
    if (hidden) body.append(h('div', { class: 'tiny dim more' }, `${hidden} more in Advanced.`));
    if (tab === 'controls') body.append(h('section', { class: 'sgrp' }, h('h3', { class: 'kh' }, h('span', { class: 'itile' }, art('keycap')), 'Keys'), keysBox(!!o.inGame)), h('section', { class: 'sgrp' }, slotOrderTools()));
    if (tab === 'hud') body.append(h('section', { class: 'sgrp' }, hudTools()), h('div', { class: 'tablink' }, h('span', { class: 'small muted' }, 'What your hearts, hotbar, crosshair and numbers look like is next door.'),
      btn('HUD style', { cls: 'sm', icon: 'pencil', onClick: () => { tab = 'style'; drawTabs(); drawBody(); } })));
    if (tab === 'style') body.append(h('div', { class: 'hsall' }, hudStyleTools()));
    if (tab === 'menus') {
      const part = (name: string, el: HTMLElement) => h('section', { class: 'sgrp' }, h('h3', { class: 'kh' }, h('span', { class: 'itile' }, art(GROUP_ART[name]!)), name), el);
      body.append(part('Colors', accentTools()), part('Mouse pointer', pointerTools()));
      if (!o.inGame) body.append(part('Menu background', menuBackgroundTools()));
    }
    if (tab === 'effects' && !o.inGame) body.append(h('div', { class: 'tablink' }, h('span', { class: 'small muted' }, 'Your own hit particles, kill effect and weapon looks are in Customize.'),
      btn('Weapons and effects', { cls: 'sm', onClick: () => nav.go('customize', { tab: 'combat' }) })));
    if (tab === 'access') body.append(colourPreview());
  };
  // A change brings every row up to date where it stands; only the key list is made again, for changed keys.
  const unsub = settings.on((_, ch) => {
    if (!wrap.isConnected) return unsub();
    for (const el of body.querySelectorAll<HTMLElement>('.srow[data-key]')) refreshers.get(el)?.();
    if (ch.includes('keys')) body.querySelector('.keys')?.replaceWith(keysBox(!!o.inGame));
  });
  drawTabs();
  drawBody();
  const tools = h('div', { class: 'stools' },
    h('label', { class: 'row small', style: 'gap:10px;justify-content:space-between' }, h('span', null, 'Show advanced'), advBtn),
    o.inGame || !account.user ? null : btn('Guided setup', { cls: 'ghost sm wide', icon: 'pencil', title: 'Pick your look, colors, controls and sound step by step', onClick: () => nav.go('setup', { again: true }) }),
    o.inGame ? null : btn('Settings code', { cls: 'ghost sm wide', icon: 'chest', title: 'Copy all your settings as one line of text, or use a code', onClick: () => openSettingsCode() }));
  wrap.append(h('div', { class: 'stabs' }, tabs, tools), body);
  return wrap;
}

/**
 * The effect pack on your character (section 24): two hits, a strong hit with its ring and shake, then your kill
 * effect, in turn, through the chosen pack and the sliders below. A new pack plays a strong hit at once.
 * Reduce motion stops the loop; the buttons still play one.
 */
function fxPreview(): HTMLElement {
  const stage = h('div', { class: 'fxstage', role: 'img', 'aria-label': 'Effect preview' });
  const name = h('b', { class: 'fxname' });
  const help = h('p', { class: 'small muted' });
  let view: CharacterView | null = null;
  const play = (what: 'hit' | 'strong' | 'kill') => {
    const g = gearOf(settings.s.gear);
    if (what === 'kill') view?.fx('kill', g.kill);
    else view?.fx(what === 'strong' ? 'strong' : 'hitfx', g.hitfx);
  };
  const caption = () => {
    const p = PACKS[settings.s.fxPack] ?? PACKS.clean;
    name.textContent = p.name;
    help.textContent = p.help;
  };
  caption();
  const box = h('div', { class: 'fxprev' }, stage,
    h('div', { class: 'col fxside' },
      h('span', { class: 'tiny muted' }, 'Effect pack preview'), name, help,
      h('div', { class: 'row wrap', style: 'gap:8px' },
        btn('Hit', { cls: 'sm', onClick: () => play('hit') }),
        btn('Strong hit', { cls: 'sm', onClick: () => play('strong') }),
        btn('Kill', { cls: 'sm', onClick: () => play('kill') })),
      h('p', { class: 'tiny dim' }, 'Your hit particles and kill effect from Customize. Effects never cover your opponent or the crosshair.')));
  queueMicrotask(() => {
    if (!box.isConnected) return;
    view = characterView(stage, account.skin, { plinth: false, yaw: 28 });
    const k = KITS[settings.s.lastKit];
    view?.model.setGear(settings.s.gear);
    view?.setHeld(k.hotbar[0]?.[0] ?? 'diamond_sword', k.offhand?.[0] ?? null);
  });
  const seq = ['hit', 'hit', 'strong', 'kill'] as const;
  let step = 0, ticks = 0;
  const unsub = settings.on((_, ch) => {
    if (!ch.includes('fxPack')) return;
    caption();
    play('strong');
    ticks = 0;
  });
  // Checked often so the 3D view goes as soon as the tab or the screen changes.
  const timer = setInterval(() => {
    if (!box.isConnected) {
      clearInterval(timer);
      unsub();
      view?.dispose();
      view = null;
      return;
    }
    if (++ticks < 7 || settings.s.reducedMotion || document.hidden) return;
    ticks = 0;
    play(seq[step++ % seq.length]!);
  }, 200);
  return box;
}

function colourPreview(): HTMLElement {
  return h('div', { class: 'cbprev' }, h('span', { class: 'tiny muted' }, 'Preview'),
    h('span', { class: 'chip you' }, 'You'), h('span', { class: 'chip them' }, 'Opponent'),
    h('span', { class: 'chip good' }, 'Won'), h('span', { class: 'chip bad' }, 'Lost'));
}

// ---------------------------------------------------------------------------------------------- account tab

function accountPanel(): HTMLElement {
  const u = account.user!;
  const wrap = h('div', { class: 'acctp' });

  // Nickname.
  const nick = field('Display name', { id: 'set-nick', value: u.nick, max: 20, rule: `${NICK_RULE}.` });
  const nickErr = h('div', { class: 'formerr', role: 'alert' });
  const nickBtn = btn('Save name', {
    cls: 'sm', onClick: async () => {
      nickErr.textContent = '';
      const v = cleanNick(nick.input.value);
      if (!v) return void (nickErr.textContent = 'Type a name first.');
      try {
        const r = await api<{ user: User }>('POST', '/api/nickname', { nick: v });
        account.set(r.user);
        lobby.refresh();
        toast('Display name saved.', 'good');
      } catch (e) {
        nickErr.textContent = errText(e);
      }
    },
  });

  // Password.
  const oldPw = field('Current password', { id: 'set-old', type: 'password', auto: 'current-password' });
  const newPw = field('New password', { id: 'set-new', type: 'password', auto: 'new-password', rule: PASSWORD_RULE });
  const pwErr = h('div', { class: 'formerr', role: 'alert' });
  const pwBtn = btn('Change password', {
    cls: 'sm', onClick: async () => {
      pwErr.textContent = '';
      const bad = checkPassword(newPw.input.value, u.username);
      if (bad) return void (pwErr.textContent = bad);
      try {
        await api('POST', '/api/password', { old: oldPw.input.value, new: newPw.input.value });
        oldPw.input.value = newPw.input.value = '';
        toast('Password changed. Other devices were logged out.', 'good');
      } catch (e) {
        pwErr.textContent = errText(e);
      }
    },
  });

  // Devices.
  const devBox = h('div', { class: 'devs' }, h('span', { class: 'muted small' }, 'Loading devices'));
  const loadDevices = async () => {
    try {
      const r = await api<{ devices: { id: string; name: string; created: number; lastSeen: number; current: boolean }[] }>('GET', '/api/devices');
      clear(devBox);
      for (const d of r.devices) {
        devBox.append(h('div', { class: 'dev' }, h('div', { class: 'col', style: 'gap:0' }, h('b', null, d.name, d.current ? h('span', { class: 'pill green', style: 'margin-left:8px' }, 'This device') : null),
          h('span', { class: 'tiny muted' }, `Last used ${ago(d.lastSeen)}`)),
          d.current ? null : btn('Log out', { cls: 'ghost sm', onClick: async () => { await api('POST', '/api/devices/logout', { id: d.id }); await loadDevices(); } })));
      }
    } catch (e) {
      clear(devBox);
      devBox.append(errorBox(errText(e), () => void loadDevices()));
    }
  };
  void loadDevices();
  const othersBtn = btn('Log out all other devices', {
    cls: 'sm', onClick: async () => {
      try {
        const r = await api<{ count: number }>('POST', '/api/devices/logout-others', {});
        toast(r.count ? `Logged out ${r.count} other device${r.count === 1 ? '' : 's'}.` : 'No other devices were logged in.', 'good');
        await loadDevices();
      } catch (e) {
        toast(errText(e), 'bad');
      }
    },
  });

  // Recovery codes.
  const codesInfo = h('span', { class: 'muted small' }, 'Checking');
  api<{ left: number }>('GET', '/api/recovery-codes/left').then((r) => (codesInfo.textContent = `${r.left} of 8 codes left.`), () => (codesInfo.textContent = ''));
  const codesBtn = btn('Make new recovery codes', { cls: 'sm', onClick: () => askPassword('Make new recovery codes', 'Your old codes stop working.', async (pw) => {
    const r = await api<{ recoveryCodes: string[] }>('POST', '/api/recovery-codes', { password: pw });
    popup.show({ title: 'Your new recovery codes', body: codesPanel(r.recoveryCodes, u.username, null), actions: [{ label: 'Done', cls: 'primary' }], wide: true });
    codesInfo.textContent = '8 of 8 codes left.';
  }) });

  // Security questions.
  const qBtn = btn(u.hasQuestions ? 'Change security questions' : 'Set security questions', { cls: 'sm', onClick: () => questionsPopup() });

  // Log out and delete.
  const logoutBtn = btn('Log out', { cls: 'sm', onClick: async () => {
    lobby.disconnect();
    await account.logout();
    nav.reset('login');
  } });
  const deleteBtn = btn('Delete account', { cls: 'sm danger', onClick: () => askPassword('Delete your account?', 'This removes your account, stats and history for good. It cannot be undone.', async (pw) => {
    await api('POST', '/api/account/delete', { password: pw });
    lobby.disconnect();
    account.drop();
    nav.reset('login', { msg: 'Your account was deleted.' });
  }, 'Delete for good') });

  wrap.append(
    sect('Look', 'Your character, clothes, name color and banner.', h('div', { class: 'row wrap', style: 'gap:10px' }, btn('Customize', { cls: 'sm', icon: 'tunic', onClick: () => nav.go('customize', { tab: 'character' }) }),
      btn('Guided setup', { cls: 'sm ghost', icon: 'pencil', onClick: () => nav.go('setup', { again: true }) }))),
    sect('Display name', `What others see. Your username @${u.username} stays the same.`, h('div', { class: 'col', style: 'gap:8px;max-width:420px' }, nick.wrap, nickErr, h('div', null, nickBtn))),
    sect('Password', 'Changing it logs out your other devices.', h('div', { class: 'col', style: 'gap:8px;max-width:420px' }, oldPw.wrap, newPw.wrap, pwErr, h('div', null, pwBtn))),
    sect('Devices', 'Where you are logged in.', h('div', { class: 'col', style: 'gap:8px' }, devBox, h('div', null, othersBtn))),
    sect('Getting back in', 'Recovery codes and security questions let you set a new password if you forget it.', h('div', { class: 'col', style: 'gap:10px' },
      h('div', { class: 'row wrap', style: 'gap:10px' }, codesBtn, codesInfo),
      h('div', { class: 'row wrap', style: 'gap:10px' }, qBtn, h('span', { class: 'muted small' }, u.hasQuestions ? 'Questions are set.' : 'Not set yet.')))),
    u.owner ? sect('Owner', 'Players, reports, announcements, events and the action log.', h('div', null, btn('Open the owner panel', { cls: 'sm primary', icon: 'crown', onClick: () => nav.go('owner') })))
      : sect('Owner code', 'Only for the person who runs this game.', h('div', null, btn('Enter the owner code', { cls: 'sm ghost', icon: 'crown', onClick: () => ownerCodeBox() }))),
    sect('Account', `@${u.username}, joined ${new Date(u.created).toLocaleDateString()}.`, h('div', { class: 'row wrap', style: 'gap:10px' }, logoutBtn, deleteBtn,
      h('a', { class: 'linkbtn small', href: '#rules', onclick: (e: Event) => { e.preventDefault(); nav.go('rules'); } }, 'Rules and privacy'))),
  );
  return wrap;
}

function sect(title: string, sub: string, ...content: Node[]): HTMLElement {
  return h('section', { class: 'asect' }, h('div', { class: 'ah' }, h('h3', { class: 'sh' }, title), h('span', { class: 'tiny muted' }, sub)), ...content);
}

function askPassword(title: string, text: string, run: (pw: string) => Promise<void>, yes = 'Continue'): void {
  const pw = field('Password', { id: 'ask-pw', type: 'password', auto: 'current-password' });
  const err = h('div', { class: 'formerr', role: 'alert' });
  popup.show({
    title,
    body: h('div', { class: 'col', style: 'gap:10px' }, h('p', { class: 'muted', style: 'margin:0' }, text), pw.wrap, err),
    actions: [
      { label: 'Cancel', cls: 'ghost' },
      { label: yes, cls: yes === 'Continue' ? 'primary' : 'danger', key: 'Enter', run: async () => {
        err.textContent = '';
        if (!pw.input.value) {
          err.textContent = 'Type your password.';
          return false;
        }
        try {
          await run(pw.input.value);
          return true;
        } catch (e) {
          err.textContent = errText(e);
          return false;
        }
      } },
    ],
  });
}

export function questionsForm(): { el: HTMLElement; read: () => { q: number; a: string }[] | string } {
  const pick = (id: string, def: number) => {
    const s = h('select', { class: 'field', id }, ...SECURITY_QUESTIONS.map((q, i) => h('option', { value: String(i) }, q)));
    s.value = String(def);
    return s;
  };
  const q1 = pick('sq1', 0), q2 = pick('sq2', 2);
  const a1 = h('input', { class: 'field', type: 'text', autocomplete: 'off', spellcheck: 'false', maxlength: 64, 'aria-label': 'Answer 1' });
  const a2 = h('input', { class: 'field', type: 'text', autocomplete: 'off', spellcheck: 'false', maxlength: 64, 'aria-label': 'Answer 2' });
  const el = h('div', { class: 'col', style: 'gap:10px' },
    h('p', { class: 'muted small', style: 'margin:0' }, 'Make the answers up. Nothing about your real life. Answers are stored scrambled and are not case-sensitive.'),
    h('label', { class: 'fld' }, h('span', { class: 'lbl' }, 'Question 1'), q1, a1),
    h('label', { class: 'fld' }, h('span', { class: 'lbl' }, 'Question 2'), q2, a2));
  return {
    el,
    read: () => {
      if (q1.value === q2.value) return 'Pick two different questions.';
      if (a1.value.trim().length < MIN_ANSWER || a2.value.trim().length < MIN_ANSWER) return `Each answer needs at least ${MIN_ANSWER} characters.`;
      return [{ q: Number(q1.value), a: a1.value }, { q: Number(q2.value), a: a2.value }];
    },
  };
}

function questionsPopup(): void {
  const f = questionsForm();
  const pw = field('Your password', { id: 'sq-pw', type: 'password', auto: 'current-password' });
  const err = h('div', { class: 'formerr', role: 'alert' });
  popup.show({
    title: 'Security questions', wide: true,
    body: h('div', { class: 'col', style: 'gap:10px' }, f.el, pw.wrap, err),
    actions: [
      { label: 'Cancel', cls: 'ghost' },
      { label: 'Save questions', cls: 'primary', run: async () => {
        err.textContent = '';
        const qs = f.read();
        if (typeof qs === 'string') {
          err.textContent = qs;
          return false;
        }
        try {
          const r = await api<{ user: User }>('POST', '/api/security-questions', { password: pw.input.value, questions: qs });
          account.set(r.user);
          toast('Security questions saved.', 'good');
          nav.replace('settings', { tab: 'account' });
          return true;
        } catch (e) {
          err.textContent = errText(e);
          return false;
        }
      } },
    ],
  });
}

register({
  id: 'settings', title: 'Settings', layout: 'menu', nav: 'settings', root: true, auth: true, icon: 'gear',
  render(ctx) {
    void showMenuWorld();
    const tab = tabOf(ctx.params['tab']);
    ctx.root.append(settingsPanel(tab),
      h('div', { class: 'tiny dim', style: 'margin-top:10px' }, 'Settings save to your account and follow you to any computer.'));
    const focusKey = ctx.params['focus'] as string | undefined;
    if (focusKey) {
      queueMicrotask(() => {
        const el = ctx.root.querySelector<HTMLElement>(`.srow[data-key="${focusKey}"]`);
        el?.scrollIntoView({ block: 'center' });
        el?.classList.add('flash');
      });
    }
  },
});

// Every setting can be found with the / search (section 25).
addSearch(() => account.user ? [
  ...DEFS.map((d) => ({ label: d.label, hint: `Settings · ${TABS.find((t) => t.id === d.tab)!.label}`, icon: 'gear', keywords: d.help, run: () => {
    if (d.advanced && !advanced) {
      advanced = true;
      localStorage.setItem('pvp2.advanced', '1');
    }
    nav.go('settings', { tab: d.tab, focus: d.key });
  } })),
  { label: 'Accent color', hint: 'Settings · Menus and colors', icon: 'gear', keywords: 'accent color theme buttons red blue', run: () => nav.go('settings', { tab: 'menus' }) },
  { label: 'Menu background', hint: 'Settings · Menus and colors', icon: 'gear', keywords: 'menu background arena map time of day night sunset', run: () => nav.go('settings', { tab: 'menus' }) },
  ...[['Hearts', 'heart health shape color star gem'], ['Hotbar look', 'hotbar slots frame gold wood glass'], ['Attack charge look', 'attack indicator cooldown ring sword bar'], ['Crosshair', 'crosshair cross dot circle draw aim'],
    ['Hit marker look', 'hitmarker hit marker'], ['Damage number look', 'damage numbers size color'], ['Combo counter look', 'combo'], ['Score look', 'score rounds panel']]
    .map(([label, keywords]) => ({ label: label!, hint: 'Settings · HUD style', icon: 'pencil', keywords: keywords!, run: () => nav.go('settings', { tab: 'style' }) })),
  { label: 'Mouse pointer', hint: 'Settings · Menus and colors', icon: 'gear', keywords: 'mouse pointer cursor arrow', run: () => nav.go('settings', { tab: 'menus' }) },
  { label: 'Key bindings', hint: 'Settings · Controls', icon: 'gear', keywords: 'keys rebind controls keyboard mouse', run: () => nav.go('settings', { tab: 'controls' }) },
  { label: 'Change password', hint: 'Settings · Account', icon: 'lock', keywords: 'password security', run: () => nav.go('settings', { tab: 'account' }) },
  { label: 'Display name', hint: 'Settings · Account', icon: 'head', keywords: 'nickname name', run: () => nav.go('settings', { tab: 'account' }) },
  { label: 'Character look', hint: 'Customize · Character', icon: 'head', keywords: 'skin look character', run: () => nav.go('customize', { tab: 'character' }) },
  { label: 'Log out', hint: 'Settings · Account', icon: 'lock', keywords: 'sign out logout', run: () => nav.go('settings', { tab: 'account' }) },
] : []);
