/**
 * First-time setup (spec section 27): short steps with a live preview beside them. The character shows what you wear,
 * the in-game display shows its styles, and a window onto the arena behind the menus shows its colors and graphics.
 * Every picker is the one Customize and Settings use (wardrobe.ts, hud-styles.ts, settings.ts), so the two can never
 * offer different things. Back on every step, any step from the bar, "Skip, use defaults", "Randomize look"; picks are
 * saved at once and the step you were on comes back after a closed page. Next all the way through takes well under
 * 30 seconds. Settings opens the same setup again later (`again`).
 */
import { h, btn, clear, icon, item, nameStyle } from '../core/dom.ts';
import { register, nav, toast, addSearch } from '../core/ui.ts';
import { api } from '../core/api.ts';
import { account, type User } from '../core/account.ts';
import { settings, PRESETS, defaults, type Quality } from '../core/settings.ts';
import { sound } from '../core/sound.ts';
import { lobby } from '../net/lobby.ts';
import { showMenuWorld, menuWindow, characterView, type CharacterView } from '../game/menu-scene.ts';
import { KIT_ART, KIT_COLOR, KIT_LINE } from '../game/kit-art.ts';
import { cosItem } from '../../../shared/src/cosmetics/catalog.ts';
import { effectLook, gearOf } from '../../../shared/src/cosmetics/gear.ts';
import { KITS, KIT_ORDER } from '../../../shared/src/config/game.ts';
import { GROUP_NAMES, Wardrobe, worn, type Group, type Worn } from './wardrobe.ts';
import { keysPanel, questionsForm, settingRows } from './settings.ts';
import { crossTools, hudTools, slotOrderTools } from './settings-tools.ts';
import { setTiles, stylePreview } from './hud-styles.ts';
import { accentTools, menuBackgroundTools } from './look-tools.ts';
import { field, errText } from './auth.ts';

/** What the live preview shows: your character, the arena behind the menus, or the in-game display. */
type Show = 'me' | 'world' | 'hud';
interface Step { id: string; title: string; help: string; icon: string; hc: string; show: Show; groups?: Group[] }

export const STEPS: readonly Step[] = [
  { id: 'skin', title: 'Your skin', help: 'Pick one, or draw your own.', icon: 'tunic', hc: 'blue', show: 'me', groups: ['skin', 'draw'] },
  { id: 'body', title: 'Face and clothes', help: 'Mix any parts in any color.', icon: 'head', hc: 'orange', show: 'me', groups: ['body', 'hair', 'top', 'bottom', 'shoes'] },
  { id: 'extras', title: 'Cape, hat and extras', help: 'Just for looks. They never change how easy you are to hit.', icon: 'star', hc: 'purple', show: 'me', groups: ['cape', 'hat', 'acc'] },
  { id: 'name', title: 'Name and title', help: 'What others see over your head.', icon: 'crown', hc: 'gold', show: 'me', groups: ['namecolor', 'title'] },
  { id: 'banner', title: 'Your banner', help: 'The picture behind you on your profile.', icon: 'picture', hc: 'red', show: 'me', groups: ['banner'] },
  { id: 'menus', title: 'Menu colors', help: 'The color of every button, and the arena behind the menus.', icon: 'dropper', hc: 'purple', show: 'world' },
  { id: 'hud', title: 'In-game display', help: 'Your hearts, hotbar and score. Pick a style.', icon: 'heart', hc: 'red', show: 'hud' },
  { id: 'cross', title: 'Crosshair', help: 'Pick one, change it, or draw your own.', icon: 'target', hc: 'gold', show: 'hud' },
  { id: 'effects', title: 'Hits and kills', help: 'What your hits look like. Effects never cover your opponent.', icon: 'bolt', hc: 'orange', show: 'me', groups: ['hitfx', 'kill', 'trail'] },
  { id: 'sound', title: 'Sound', help: 'How loud it is, and the sound of your hits.', icon: 'bell', hc: 'teal', show: 'me', groups: ['hitsound'] },
  { id: 'controls', title: 'Controls', help: 'What you play with. Click a key to change it.', icon: 'gear', hc: 'blue', show: 'me' },
  { id: 'graphics', title: 'Graphics', help: 'The suggested one suits this computer.', icon: 'sun', hc: 'green', show: 'world' },
  { id: 'kit', title: 'Favorite kit', help: 'Picked for you when you press Play. Change it any time.', icon: 'swords', hc: 'red', show: 'me' },
  { id: 'safety', title: 'Privacy and safety', help: 'Everything here is optional.', icon: 'lock', hc: 'pink', show: 'me' },
];
/** The steps about your character, where "Randomize look" helps. */
const LOOKS = ['skin', 'body', 'extras', 'name', 'banner'];

register({
  id: 'setup', title: 'Set up', layout: 'auth', root: true, auth: true,
  render(ctx) {
    void showMenuWorld();
    /** Opened again from Settings: nothing about being new changes, and it goes back there. */
    const again = !!ctx.params['again'];
    const asked = STEPS.findIndex((s) => s.id === ctx.params['step']);
    let at = asked >= 0 ? asked : again ? 0 : Math.max(0, Math.min(STEPS.length - 1, Math.floor(settings.s.setupStep) || 0));
    let group: Group = STEPS[at]!.groups?.[0] ?? 'skin';
    const step = () => STEPS[at]!;

    // ---------------------------------------------------------------- the frame
    const bar = h('div', { class: 'subar', role: 'tablist', 'aria-label': 'Steps' });
    const title = h('h2'), help = h('p', { class: 'suhelp' }), count = h('span', { class: 'sucount num' });
    const titleIcon = h('span', { class: 'itile' });
    const stage = h('div', { class: 'sustage', role: 'img', 'aria-label': 'Your character. Drag to turn.' });
    const nameTag = h('div', { class: 'cust-name' });
    const demo = h('div', { class: 'cust-demo' });
    const left = h('div', { class: 'suleft' }, stage, nameTag, demo);
    const body = h('div', { class: 'subody' });
    const foot = h('div', { class: 'sufoot' });
    const card = h('div', { class: 'setup' },
      h('div', { class: 'sutop' }, titleIcon, h('div', { class: 'sut' }, title, help), count,
        btn(again ? 'Close' : 'Skip, use defaults', { cls: 'ghost sm', onClick: () => finish(!again) })),
      bar, left, body, foot);
    ctx.root.append(h('div', { class: 'authwrap' }, card));

    let view: CharacterView | null = null;
    queueMicrotask(() => {
      if (ctx.gone) return;
      view = characterView(stage, account.skin, { yaw: -20 });
      view?.model.setGear(settings.s.gear);
      turn();
    });
    ctx.cleanup(() => {
      view?.dispose();
      menuWindow(null);
    });

    // ---------------------------------------------------------------- picking
    const w = new Wardrobe({
      save(next: Partial<Worn>) {
        const before = worn();
        if (JSON.stringify({ ...before, ...next }) === JSON.stringify(before)) return false;
        settings.patch(next);
        drawMe();
        drawBody(true);
        return true;
      },
      view: () => view,
      redraw: () => {
        drawMe();
        drawBody(true);
      },
      // A new player sees only what they can wear now. What there is to earn is in Customize, with its goals.
      pass: (c) => account.owns(c),
      kit: () => settings.s.lastKit,
    });
    const turn = () => w.face(step().groups ? group : 'skin');

    const drawMe = () => {
      view?.setSkin(account.skin);
      view?.model.setGear(settings.s.gear);
      const g = gearOf(settings.s.gear);
      clear(nameTag);
      nameTag.append(h('b', { class: 'nmrun', style: nameStyle(cosItem('namecolor', g.namecolor)?.color) }, account.user?.nick ?? 'You'));
      if (g.title) nameTag.append(h('span', { class: 'tiny muted' }, cosItem('title', g.title)?.name ?? ''));
    };

    const drawDemo = () => {
      clear(demo);
      const g = gearOf(settings.s.gear), id = step().id;
      if (LOOKS.includes(id)) demo.append(btn('Randomize look', { cls: 'sm', icon: 'star', onClick: () => { w.randomize(); view?.swing(); } }));
      else if (id === 'effects') {
        demo.append(
          btn('Hit', { cls: 'sm', onClick: () => view?.fx('hitfx', effectLook(g, 'hitfx')) }),
          btn('Strong hit', { cls: 'sm', onClick: () => view?.fx('strong', effectLook(g, 'hitfx')) }),
          btn('Kill', { cls: 'sm', onClick: () => view?.fx('kill', effectLook(g, 'kill')) }));
      } else if (id === 'sound') {
        demo.append(btn('Play a hit', { cls: 'sm', onClick: () => { sound.unlock(); sound.hit(settings.s.hitSound, true); view?.swing(); } }));
      }
    };

    // ---------------------------------------------------------------- steps
    const go = (n: number) => {
      const back = n < at;
      at = Math.max(0, Math.min(STEPS.length - 1, n));
      group = step().groups?.[0] ?? 'skin';
      if (!again) settings.set('setupStep', at);
      sound.ui(back ? 'back' : 'click');
      draw();
    };

    const finish = (skipped: boolean) => {
      if (!again) {
        // A new player lands on Home with Training and the tutorial picked, so PLAY starts it (section 12).
        settings.patch({ setupDone: true, setupStep: 0, ...(settings.s.tutorialDone ? {} : { homeMode: 'train' as const, homeLesson: '' }) });
        if (skipped) toast('You are set. Change anything later in Customize and Settings.');
      }
      void settings.flush().then(() => lobby.refresh());
      nav.reset(again ? 'settings' : 'home');
    };

    const draw = () => {
      const s = step(), last = at === STEPS.length - 1;
      card.className = `setup hc-${s.hc} show-${s.show}`;
      clear(titleIcon);
      titleIcon.append(icon(s.icon));
      title.textContent = s.title.toUpperCase();
      help.textContent = s.help;
      count.textContent = `${at + 1} of ${STEPS.length}`;
      clear(bar);
      STEPS.forEach((x, i) => {
        const b = h('button', { class: `sustep hc-${x.hc}${i < at ? ' done' : i === at ? ' on' : ''}`, type: 'button', role: 'tab', 'aria-selected': String(i === at), 'aria-label': `Step ${i + 1}: ${x.title}`, title: x.title }, icon(x.icon));
        b.addEventListener('click', () => i !== at && go(i));
        bar.append(b);
      });
      clear(foot);
      const next = btn(last ? 'Finish' : 'Next', { cls: 'primary', key: 'Enter', onClick: () => (last ? finish(false) : go(at + 1)) });
      foot.append(btn('Back', { cls: at ? 'ghost' : 'ghost off', onClick: () => { if (at) go(at - 1); } }), h('span', { class: 'small muted' }, last ? '' : `Next: ${STEPS[at + 1]!.title}`), next);
      menuWindow(s.show === 'world' ? left : null);
      drawMe();
      drawDemo();
      drawBody();
      turn();
      queueMicrotask(() => next.focus({ preventScroll: true }));
    };

    /** The pickers of this step. After a pick (`keep`) the list stays where it was and the card keeps the keyboard focus. */
    const drawBody = (keep = false) => {
      const top = keep ? body.scrollTop : 0;
      const had = keep && document.activeElement instanceof HTMLElement && body.contains(document.activeElement) ? document.activeElement.dataset['item'] : undefined;
      clear(body);
      const s = step();
      if (s.show === 'hud') body.append(stylePreview());
      OWN[s.id]?.();
      if (s.groups) {
        if (s.groups.length > 1) {
          const chips = h('div', { class: 'mapchips cust-groups', role: 'tablist', 'aria-label': 'Part' });
          for (const g of s.groups) {
            const b = h('button', { class: `chipbtn${g === group ? ' on' : ''}`, type: 'button', role: 'tab', 'aria-selected': String(g === group) }, GROUP_NAMES[g]);
            b.addEventListener('click', () => {
              sound.ui('toggle');
              group = g;
              turn();
              drawBody();
            });
            chips.append(b);
          }
          body.append(chips);
        }
        body.append(...w.panel(group));
      }
      body.scrollTop = top;
      if (had) body.querySelector<HTMLElement>(`[data-item="${had}"]`)?.focus({ preventScroll: true });
    };

    const kh = (t: string) => h('h3', { class: 'kh' }, t);
    const choice = (on: boolean, pic: HTMLElement | null, name: string, sub: string, pick: () => void, tag = ''): HTMLElement => {
      const b = h('button', { class: `choice${on ? ' on' : ''}`, type: 'button', role: 'radio', 'aria-checked': String(on) },
        pic, h('b', null, name, tag ? h('span', { class: 'pill green' }, tag) : null), sub ? h('span', { class: 'small muted' }, sub) : null);
      b.addEventListener('click', () => {
        sound.ui('toggle');
        pick();
        drawBody(true);
      });
      return b;
    };

    /** What a step has besides lists of items. */
    const OWN: Record<string, () => void> = {
      menus: () => body.append(accentTools(), kh('Behind the menus'), menuBackgroundTools()),
      hud: () => body.append(setTiles(), settingRows(['oppHealthAt', 'hudDamage', 'hudCombo', 'hudPing']), hudTools()),
      cross: () => body.append(crossTools()),
      effects: () => body.append(settingRows(['fxPack', 'fxIntensity'])),
      sound: () => body.append(settingRows(['volMaster', 'volCombat', 'volUi', 'volSteps', 'uiSound']), kh('Your hits')),
      controls: () => body.append(
        h('div', { class: 'choices', role: 'radiogroup', 'aria-label': 'Device' },
          choice(settings.s.preset === 'mouse', icon('target'), 'Mouse', 'Double-tap W to sprint.', () => settings.patch(PRESETS.mouse)),
          choice(settings.s.preset === 'trackpad', icon('signal'), 'Trackpad', 'Sprint stays on, and the view turns faster.', () => settings.patch(PRESETS.trackpad))),
        settingRows(['sens']), kh('Keys'), keysPanel()),
      graphics: () => {
        const guess = defaults().quality;
        const q = (id: Quality, name: string, sub: string) => choice(settings.s.quality === id, null, name, sub, () => settings.set('quality', id), id === guess ? 'Suggested' : '');
        body.append(
          h('div', { class: 'choices', role: 'radiogroup', 'aria-label': 'Graphics' },
            q('low', 'Low', 'Made for school Chromebooks.'), q('medium', 'Medium', 'See farther, moving water, 3D clouds.'),
            q('high', 'High', 'Adds sun shadows and smooth edges.'), q('ultra', 'Ultra', 'The sharpest and farthest.')),
          settingRows(['autoLower', 'fov']));
      },
      kit: () => {
        const row = h('div', { class: 'sukits', role: 'radiogroup', 'aria-label': 'Favorite kit' });
        for (const id of KIT_ORDER) {
          const on = settings.s.lastKit === id;
          const b = h('button', { class: `sukit${on ? ' on' : ''}`, type: 'button', role: 'radio', 'aria-checked': String(on), 'data-kit': id, title: KITS[id].rule, style: `--k:${KIT_COLOR[id]}` }, item(KIT_ART[id]), h('b', null, KITS[id].name), h('span', { class: 'tiny muted' }, KIT_LINE[id]));
          b.addEventListener('click', () => {
            if (settings.s.lastKit === id) return;
            sound.ui('toggle');
            settings.patch({ lastKit: id, queueKits: [id] });
            turn();
            view?.swing();
            drawBody(true);
          });
          row.append(b);
        }
        body.append(row, slotOrderTools());
      },
      safety: () => body.append(kh('Who can reach you'), settingRows(['pvRequests', 'pvMessages', 'pvInvites', 'pvWatch', 'pvHidden']), kh('What you see'), settingRows(['showCustomSkins', 'duelChat', 'botChat']), kh('If you forget your password'), questions()),
    };

    /** Optional security questions, or a line that they are set. */
    const questions = (): HTMLElement => {
      if (account.user!.hasQuestions) return h('p', { class: 'muted small' }, 'Your security questions are set. Change them in Settings, Account.');
      const f = questionsForm();
      const pw = field('Your password', { id: 'setup-pw', type: 'password', auto: 'current-password' });
      const err = h('div', { class: 'formerr', role: 'alert' });
      return h('div', { class: 'col suq', style: 'gap:10px' },
        h('p', { class: 'muted small', style: 'margin:0' }, 'If you lose your password and your recovery codes, these answers let you back in.'),
        f.el, pw.wrap, err,
        h('div', null, btn('Save questions', { cls: 'sm', onClick: async () => {
          err.textContent = '';
          const qs = f.read();
          if (typeof qs === 'string') return void (err.textContent = qs);
          try {
            const r = await api<{ user: User }>('POST', '/api/security-questions', { password: pw.input.value, questions: qs });
            account.set(r.user);
            toast('Security questions saved.', 'good');
            if (!ctx.gone) drawBody(true);
          } catch (e) {
            err.textContent = errText(e);
          }
        } })));
    };

    // The effect pack and the menu sounds are judged by seeing and hearing them.
    ctx.cleanup(settings.on((_, ch) => {
      if (ch.includes('fxPack')) view?.fx('strong', effectLook(gearOf(settings.s.gear), 'hitfx'));
      if (ch.includes('uiSound')) sound.ui('click');
    }));

    draw();
  },
  onKey(e) {
    if (e.key === 'Enter' && !(e.target instanceof HTMLInputElement) && !(e.target instanceof HTMLSelectElement) && !(e.target instanceof HTMLButtonElement)) {
      document.querySelector<HTMLButtonElement>('.sufoot .btn.primary')?.click();
      return true;
    }
    return false;
  },
});

addSearch(() => [{ label: 'Guided setup', hint: 'Your look, colors, controls and sound, step by step', icon: 'pencil', keywords: 'first time wizard start again personalize', run: () => nav.go('setup', { again: true }) }]);
