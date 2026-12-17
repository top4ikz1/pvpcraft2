/**
 * New account setup (section 27): short steps with a progress bar, Back on every step, "Skip, use defaults",
 * "Randomize look", and progress saved if the page closes. The minimum path (Next five times) takes well under
 * 30 seconds. Stage 2 has the steps whose features exist: look, controls, graphics, sound and the optional
 * security questions. The full look and effect steps come with customization in stage 4.
 */
import { h, btn, clear, head, slider, icon } from '../core/dom.ts';
import { register, nav, toast } from '../core/ui.ts';
import { api } from '../core/api.ts';
import { account, type User } from '../core/account.ts';
import { settings, PRESETS, defaults, type Quality } from '../core/settings.ts';
import { sound } from '../core/sound.ts';
import { lobby } from '../net/lobby.ts';
import { showMenuWorld, characterView } from '../game/menu-scene.ts';
import { SKINS, questionsForm } from './settings.ts';
import { field, errText } from './auth.ts';

const STEPS = ['Look', 'Controls', 'Graphics', 'Sound', 'Account safety'] as const;
/** Each step wears the colour and icon of the place it lives later (Customize, Character; Settings tabs). */
const STEP_LOOK: readonly { icon: string; hc: string }[] = [
  { icon: 'tunic', hc: 'blue' }, { icon: 'target', hc: 'blue' }, { icon: 'star', hc: 'green' }, { icon: 'bell', hc: 'teal' }, { icon: 'lock', hc: 'pink' },
];

register({
  id: 'setup', title: 'Set up', layout: 'auth', root: true, auth: true,
  render(ctx) {
    void showMenuWorld();
    let step = Math.max(0, Math.min(STEPS.length - 1, settings.s.setupStep));
    const card = h('div', { class: 'card setup' });
    ctx.root.append(h('div', { class: 'authwrap' }, card));
    let view: ReturnType<typeof characterView> = null;
    ctx.cleanup(() => view?.dispose());

    const finish = (skipped: boolean) => {
      // A new player lands on Home with Training and the tutorial picked, so PLAY starts it (section 12).
      settings.patch({ setupDone: true, setupStep: 0, ...(settings.s.tutorialDone ? {} : { homeMode: 'train' as const, homeLesson: '' }) });
      void settings.flush();
      lobby.refresh();
      if (skipped) toast('Using the default settings. Change anything later in Settings.');
      nav.reset('home');
    };
    const go = (n: number) => {
      step = n;
      settings.set('setupStep', n);
      sound.ui(n > 0 ? 'click' : 'back');
      draw();
    };

    const draw = () => {
      view?.dispose();
      view = null;
      clear(card);
      const bar = h('div', { class: 'sprog', role: 'progressbar', 'aria-valuemin': 1, 'aria-valuemax': STEPS.length, 'aria-valuenow': step + 1 });
      STEPS.forEach((name, i) => bar.append(h('div', { class: `sp${i < step ? ' done' : i === step ? ' on' : ''}` }, h('i'), h('span', null, name))));
      card.className = `card setup hc-${STEP_LOOK[step]!.hc}`;
      const top = h('div', { class: 'ph' },
        h('span', { class: 'itile' }, icon(STEP_LOOK[step]!.icon)),
        h('div', { class: 'col', style: 'gap:0' }, h('span', { class: 'stepno' }, `Step ${step + 1} of ${STEPS.length}`), h('h2', null, STEPS[step]!.toUpperCase())),
        h('span', { class: 'meta' }, btn('Skip, use defaults', { cls: 'ghost sm', onClick: () => finish(true) })));
      const body = h('div', { class: 'sbody2' });
      const back = step > 0 ? btn('Back', { cls: 'ghost', onClick: () => go(step - 1) }) : h('span');
      const next = btn(step === STEPS.length - 1 ? 'Finish' : 'Next', { cls: 'primary', key: 'Enter', onClick: () => (step === STEPS.length - 1 ? finish(false) : go(step + 1)) });
      card.append(top, bar, body, h('div', { class: 'row between', style: 'margin-top:8px' }, back, next));

      if (step === 0) {
        const stage = h('div', { class: 'me3d setupme', role: 'img', 'aria-label': 'Your character' });
        const pick = h('div', { class: 'skins', role: 'radiogroup', 'aria-label': 'Look' });
        const drawPick = () => {
          clear(pick);
          for (const sk of SKINS) {
            const on = account.skin === sk;
            const b = h('button', { class: `skin${on ? ' on' : ''}`, type: 'button', role: 'radio', 'aria-checked': String(on), title: `Look ${sk.slice(1)}` }, head(sk, 44));
            b.addEventListener('click', () => {
              sound.ui('toggle');
              settings.set('skin', sk);
              view?.setSkin(sk);
              view?.swing();
              drawPick();
            });
            pick.append(b);
          }
        };
        drawPick();
        const rand = btn('Randomize look', { cls: 'sm', icon: 'star', onClick: () => {
          const others = SKINS.filter((s) => s !== account.skin);
          const sk = others[Math.floor(Math.random() * others.length)]!;
          settings.set('skin', sk);
          view?.setSkin(sk);
          view?.swing();
          drawPick();
        } });
        body.append(h('div', { class: 'lookstep' }, stage, h('div', { class: 'col', style: 'gap:12px' },
          h('p', { class: 'muted', style: 'margin:0' }, 'Pick how you look in duels. Drag the character to turn it. More looks, capes and effects come with customization.'),
          pick, h('div', null, rand))));
        view = characterView(stage, account.skin, { yaw: 25 });
      } else if (step === 1) {
        const pc = (id: 'mouse' | 'trackpad', title: string, sub: string) => {
          const on = settings.s.preset === id;
          const b = h('button', { class: `choice${on ? ' on' : ''}`, type: 'button', role: 'radio', 'aria-checked': String(on) },
            h('img', { class: 'ico', src: `/assets/ui/${id === 'mouse' ? 'target' : 'signal'}.png`, alt: '' }), h('b', null, title), h('span', { class: 'small muted' }, sub));
          b.addEventListener('click', () => {
            sound.ui('toggle');
            settings.patch(PRESETS[id]);
            draw();
          });
          return b;
        };
        const sens = slider(0.1, 3, 0.05, settings.s.sens, 'Sensitivity');
        const sv = h('span', { class: 'val num' }, `${Math.round(settings.s.sens * 100)}%`);
        sens.addEventListener('input', () => {
          settings.set('sens', Number(sens.value));
          sv.textContent = `${Math.round(Number(sens.value) * 100)}%`;
        });
        body.append(h('div', { class: 'choices', role: 'radiogroup', 'aria-label': 'Device' },
          pc('mouse', 'Mouse', 'Hold Shift to sneak, double-tap W to sprint.'),
          pc('trackpad', 'Trackpad', 'Sprint stays on while you walk forward; higher sensitivity.')),
          h('label', { class: 'srow' }, h('div', { class: 'st' }, h('b', null, 'Sensitivity'), h('span', { class: 'help' }, 'How far the view turns when you move the mouse.')), h('div', { class: 'rangew' }, sens, sv)),
          h('p', { class: 'tiny muted', style: 'margin:0' }, 'Every key can be changed later in Settings, Controls.'));
      } else if (step === 2) {
        const guess = defaults().quality;
        const qc = (q: Quality, title: string, sub: string) => {
          const on = settings.s.quality === q;
          const b = h('button', { class: `choice${on ? ' on' : ''}`, type: 'button', role: 'radio', 'aria-checked': String(on) },
            h('b', null, title, q === guess ? h('span', { class: 'pill green', style: 'margin-left:8px' }, 'Suggested') : null), h('span', { class: 'small muted' }, sub));
          b.addEventListener('click', () => {
            sound.ui('toggle');
            settings.set('quality', q);
            draw();
          });
          return b;
        };
        body.append(h('div', { class: 'choices four', role: 'radiogroup', 'aria-label': 'Graphics' },
          qc('low', 'Low', 'Made for school Chromebooks. Smooth first.'),
          qc('medium', 'Medium', 'Farther view, fancy water, 3D clouds, glow.'),
          qc('high', 'High', 'Adds soft sun shadows and smooth edges.'),
          qc('ultra', 'Ultra', 'Sharp shadows, sharpest picture, farthest view.')),
          h('p', { class: 'tiny muted', style: 'margin:0' }, '"Keep the frame rate steady" is on: the game lowers sharpness for a moment if it starts to stutter.'));
      } else if (step === 3) {
        const vol = slider(0, 1, 0.05, settings.s.volMaster, 'Volume');
        const vv = h('span', { class: 'val num' }, `${Math.round(settings.s.volMaster * 100)}%`);
        vol.addEventListener('input', () => {
          settings.set('volMaster', Number(vol.value));
          vv.textContent = `${Math.round(Number(vol.value) * 100)}%`;
        });
        vol.addEventListener('change', () => sound.play('hit', 'combat'));
        body.append(h('label', { class: 'srow' }, h('div', { class: 'st' }, h('b', null, 'Volume'), h('span', { class: 'help' }, 'All game sound. Combat, menus and footsteps have their own sliders in Settings.')), h('div', { class: 'rangew' }, vol, vv)),
          h('div', null, btn('Play a test sound', { cls: 'sm', onClick: () => { sound.unlock(); sound.play('crit', 'combat'); setTimeout(() => sound.play('hit-strong', 'combat'), 140); } })));
      } else {
        const u = account.user!;
        if (u.hasQuestions) {
          body.append(h('p', { class: 'muted', style: 'margin:0' }, 'Your security questions are set. You can change them in Settings, Account.'));
        } else {
          const f = questionsForm();
          const pw = field('Your password', { id: 'setup-pw', type: 'password', auto: 'current-password' });
          const err = h('div', { class: 'formerr', role: 'alert' });
          body.append(h('p', { class: 'muted', style: 'margin:0' }, 'Optional. If you lose your password and your recovery codes, these answers let you back in.'),
            f.el, pw.wrap, err,
            h('div', null, btn('Save questions', { cls: 'sm', onClick: async () => {
              err.textContent = '';
              const qs = f.read();
              if (typeof qs === 'string') return void (err.textContent = qs);
              try {
                const r = await api<{ user: User }>('POST', '/api/security-questions', { password: pw.input.value, questions: qs });
                account.set(r.user);
                toast('Security questions saved.', 'good');
                draw();
              } catch (e) {
                err.textContent = errText(e);
              }
            } })));
        }
      }
      queueMicrotask(() => next.focus());
    };
    draw();
  },
  onKey(e) {
    if (e.key === 'Enter' && !(e.target instanceof HTMLInputElement) && !(e.target instanceof HTMLSelectElement) && !(e.target instanceof HTMLButtonElement)) {
      document.querySelector<HTMLButtonElement>('.setup .btn.primary')?.click();
      return true;
    }
    return false;
  },
});
