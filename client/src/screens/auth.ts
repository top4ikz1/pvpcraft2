/**
 * Log in, Register (with one-time recovery codes to copy or download), Forgot password (recovery code or security
 * questions), and the short rules and privacy page (sections 28, 29, 40, 43). No email or real name is asked.
 */
import { h, btn, icon, clear, copyText, download, disable, spinner } from '../core/dom.ts';
import { register as reg, nav, errorBox, popup } from '../core/ui.ts';
import { api, ApiError, OFFLINE_ONLY, limitText } from '../core/api.ts';
import { account, type User } from '../core/account.ts';
import { settings } from '../core/settings.ts';
import { lobby } from '../net/lobby.ts';
import { sound } from '../core/sound.ts';
import { checkUsername, checkPassword, USERNAME_RULE, PASSWORD_RULE, MIN_ANSWER } from '../../../shared/src/account/rules.ts';
import { showMenuWorld } from '../game/menu-scene.ts';
import { wordmark } from '../core/logo.ts';
import { newsButton, showUpdates } from '../core/updates.ts';
import { mapInfo } from '../game/map-info.ts';
import { LESSONS } from '../game/coach.ts';
import { BOT_LEVELS, KITS, KIT_ORDER, isKit } from '../../../shared/src/config/game.ts';
import { ARENAS, SUMO_MAPS } from '../../../shared/src/world/maps.ts';

/** Text field with a label, a rule line under it and an optional show-password toggle. */
export function field(label: string, o: { type?: string; auto?: string; rule?: string; value?: string; max?: number; id: string }): { wrap: HTMLElement; input: HTMLInputElement; rule: HTMLElement } {
  const input = h('input', {
    class: 'field', id: o.id, type: o.type ?? 'text', autocomplete: o.auto ?? 'off', spellcheck: 'false',
    autocapitalize: 'off', maxlength: o.max ?? 128,
  });
  if (o.value) input.value = o.value;
  const rule = h('div', { class: 'rule tiny', id: `${o.id}-rule` }, o.rule ?? '');
  if (o.rule) input.setAttribute('aria-describedby', `${o.id}-rule`);
  const row = h('div', { class: 'fieldrow' }, input);
  if (o.type === 'password') {
    const show = h('button', { class: 'btn ghost sm showpw', type: 'button', 'aria-pressed': 'false', 'aria-label': `Show ${label.toLowerCase()}` }, 'Show');
    show.addEventListener('click', () => {
      const on = input.type === 'password';
      input.type = on ? 'text' : 'password';
      show.textContent = on ? 'Hide' : 'Show';
      show.setAttribute('aria-pressed', String(on));
      input.focus();
    });
    row.append(show);
  }
  const wrap = h('label', { class: 'fld', for: o.id }, h('span', { class: 'lbl' }, label), row, o.rule ? rule : null);
  return { wrap, input, rule };
}

function brandBlock(): HTMLElement {
  return h('div', { class: 'authbrand' },
    h('img', { src: '/assets/icon-192.png', alt: '', width: 88, height: 88 }),
    h('div', null, wordmark(), h('div', { class: 'muted' }, 'Minecraft-style PvP duels in your browser')));
}

/** The coloured strip at the top of a sign-in card: an icon and the card's title. */
function authHead(ico: string, title: string): HTMLElement {
  return h('div', { class: 'ph' }, h('span', { class: 'itile' }, icon(ico)), h('h2', null, title.toUpperCase()));
}

function authFrame(ctx: { root: HTMLElement }, ...content: (Node | null)[]): void {
  void showMenuWorld();
  ctx.root.append(h('div', { class: 'authwrap' }, brandBlock(), ...content,
    h('div', { class: 'fan tiny dim' }, 'Unofficial fan project. Not made by or linked to Mojang or Microsoft.')));
}

export function errText(e: unknown): string {
  if (e instanceof ApiError) return e.kind === 'limit' ? limitText(e) : e.message;
  return 'Something went wrong. Try again.';
}

/** Once the server was unreachable, the log in screen keeps offering offline play (after a game, too). */
let unreachable = false;

/**
 * Offer play on this computer when the server cannot be reached (section 4: "say so and offer offline bots"): a bot
 * duel in any kit on any arena, the tutorial and the lessons (section 12), which all run in the browser.
 */
function offlineOffer(): HTMLElement {
  unreachable = true;
  const sel = (label: string, opts: [string, string][], value: string) => {
    const s = h('select', { class: 'field', 'aria-label': label }, ...opts.map(([v, t]) => h('option', { value: v }, t)));
    s.value = value;
    return s;
  };
  const kit = sel('Kit', KIT_ORDER.map((k) => [k, KITS[k].name]), settings.s.lastKit);
  const map = sel('Map', [['random', 'Random map'], ...[...ARENAS, ...SUMO_MAPS].map((m): [string, string] => [m, mapInfo(m).name])], 'random');
  const level = sel('Bot level', BOT_LEVELS.map((l, i): [string, string] => [String(i), `${l.name} bot`]), String(settings.s.botLevel));
  const lesson = sel('Lesson', LESSONS.map((l): [string, string] => [l.id, `${KITS[l.kit].short}: ${l.title}`]), LESSONS[0]!.id);
  return h('div', { class: 'offline card solid' },
    h('div', { class: 'row', style: 'gap:10px' }, icon('target'), OFFLINE_ONLY
      ? h('div', null, h('b', { class: 'h' }, 'Play on this computer'),
        h('div', { class: 'small muted' }, 'A bot duel in any kit on any arena, the tutorial or a lesson. Accounts and online duels are on the website.'))
      : h('div', null, h('b', { class: 'h' }, 'Server unreachable?'),
        h('div', { class: 'small muted' }, 'You can still play on this computer: a bot duel in any kit, the tutorial or a lesson.'))),
    h('div', { class: 'orow' }, kit, map, level,
      btn('Bot duel', { cls: 'sm primary', onClick: () => {
        if (isKit(kit.value)) settings.set('lastKit', kit.value);
        settings.set('botLevel', Number(level.value));
        nav.go('game', { mode: 'training', offline: true, level: Number(level.value), kit: kit.value, map: map.value });
      } })),
    h('div', { class: 'orow' },
      btn('Tutorial', { cls: 'sm', icon: 'star', onClick: () => nav.go('game', { mode: 'tutorial' }) }),
      lesson,
      btn('Start lesson', { cls: 'sm', onClick: () => nav.go('game', { mode: 'lesson', lesson: lesson.value }) })));
}

/** Where a player who just came in goes: a new password after a one-time one, the setup once, then Home. */
export function firstScreen(): string {
  return account.user?.mustChange ? 'newpass' : settings.s.setupDone ? 'home' : 'setup';
}

// ---------------------------------------------------------------- Log in

const draft = { username: '', password: '', password2: '', agreed: false };

reg({
  id: 'login', title: 'Log in', layout: 'auth', root: true,
  render(ctx) {
    // The game file: no log in, only what plays on this computer.
    if (OFFLINE_ONLY) {
      authFrame(ctx, offlineOffer());
      return;
    }
    const u = field('Username', { id: 'li-user', auto: 'username', value: draft.username, max: 16 });
    const p = field('Password', { id: 'li-pass', type: 'password', auto: 'current-password' });
    const err = h('div', { class: 'formerr', role: 'alert' });
    const submit = btn('Log in', { cls: 'primary wide', type: 'submit', key: 'Enter' });
    const form = h('form', { class: 'card authcard hc-blue', novalidate: true }, authHead('swords', 'Log in'), u.wrap, p.wrap, err, submit,
      h('div', { class: 'row between wrap' },
        btn('Forgot password?', { cls: 'ghost sm', onClick: () => nav.go('forgot', { username: u.input.value.trim() }) }),
        btn('Rules and privacy', { cls: 'ghost sm', onClick: () => nav.go('rules') })),
      h('div', { class: 'sep' }),
      h('div', { class: 'row between' }, h('span', { class: 'muted small' }, 'New here?'), btn('Create an account', { onClick: () => { draft.username = u.input.value.trim(); nav.go('register'); } })));
    const offline = h('div');
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      void submitBusy(submit, async () => {
        clear(err);
        const username = u.input.value.trim(), password = p.input.value;
        if (!username || !password) {
          err.append('Type your username and password.');
          return;
        }
        try {
          const r = await api<{ token: string; user: User }>('POST', '/api/login', { username, password });
          draft.username = '';
          await account.loggedIn(r.token, r.user);
          sound.ui('click');
          nav.reset(firstScreen(), firstScreen() === 'newpass' ? { old: password } : {});
        } catch (e2) {
          err.append(errText(e2));
          sound.ui('error');
          if (e2 instanceof ApiError && (e2.kind === 'network' || e2.kind === 'timeout' || e2.kind === 'limit')) {
            clear(offline);
            offline.append(offlineOffer());
          }
        }
      });
    });
    // What's new, big and on the first screen anyone sees (owner 2026-12-17).
    const news = newsButton("WHAT'S NEW", 'Every update, newest first', () => { sound.ui('click'); showUpdates({ all: true }); });
    news.classList.add('authnews');
    authFrame(ctx, form, news, offline);
    if (ctx.params['msg']) err.append(String(ctx.params['msg']));
    if (ctx.params['offline'] || unreachable) offline.append(offlineOffer());
    else {
      // No saved login means the server was never asked: check it can be reached, and say so at once if not.
      void api('GET', '/api/status').catch((e2) => {
        if (ctx.gone || !(e2 instanceof ApiError) || (e2.kind !== 'network' && e2.kind !== 'timeout')) return;
        clear(offline);
        offline.append(offlineOffer());
      });
    }
    (u.input.value ? p.input : u.input).focus();
  },
});

/** Run a form submit with the button's loading state and no double submits. */
async function submitBusy(b: HTMLButtonElement, f: () => Promise<void>): Promise<void> {
  if (b.dataset['busy'] === '1') return;
  b.dataset['busy'] = '1';
  b.disabled = true;
  const sp = spinner();
  b.prepend(sp);
  try {
    await f();
  } finally {
    sp.remove();
    b.disabled = false;
    delete b.dataset['busy'];
  }
}

// ---------------------------------------------------------------- After a one-time password from the owner (section 40)

reg({
  id: 'newpass', title: 'Choose a new password', layout: 'auth', root: true, auth: true,
  render(ctx) {
    const known = String(ctx.params['old'] ?? '');
    const old = field('The one-time password', { id: 'np-old', type: 'password', auto: 'current-password', value: known });
    const p = field('New password', { id: 'np-new', type: 'password', auto: 'new-password', rule: PASSWORD_RULE });
    const p2 = field('New password again', { id: 'np-new2', type: 'password', auto: 'new-password' });
    const err = h('div', { class: 'formerr', role: 'alert' });
    const submit = btn('Save and play', { cls: 'primary wide', type: 'submit', key: 'Enter' });
    const form = h('form', { class: 'card authcard hc-gold', novalidate: true }, authHead('key', 'New password'),
      h('p', { class: 'muted', style: 'margin:0' }, 'The owner gave you a password that works once. Choose your own now: nobody else knows it, not even the owner.'),
      known ? null : old.wrap, p.wrap, p2.wrap, err, submit, btn('Log out', { cls: 'ghost sm', onClick: async () => { await account.logout(); nav.reset('login'); } }));
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      void submitBusy(submit, async () => {
        clear(err);
        const bad = checkPassword(p.input.value);
        if (bad) return err.append(bad);
        if (p.input.value !== p2.input.value) return err.append('The two passwords are not the same.');
        try {
          await api('POST', '/api/password', { old: old.input.value, new: p.input.value });
          await account.refresh();
          lobby.connect();
          nav.reset(firstScreen());
        } catch (e2) {
          err.append(errText(e2));
          sound.ui('error');
        }
      });
    });
    authFrame(ctx, form);
    (known ? p.input : old.input).focus();
  },
});

// ---------------------------------------------------------------- Register

reg({
  id: 'register', title: 'Create an account', layout: 'auth',
  render(ctx) {
    const u = field('Username', { id: 'rg-user', auto: 'username', rule: `${USERNAME_RULE}. It can't be changed later; your display name can.`, value: draft.username, max: 16 });
    const p = field('Password', { id: 'rg-pass', type: 'password', auto: 'new-password', rule: PASSWORD_RULE, value: draft.password });
    const p2 = field('Password again', { id: 'rg-pass2', type: 'password', auto: 'new-password', value: draft.password2 });
    const agree = h('input', { type: 'checkbox', id: 'rg-agree' });
    agree.checked = draft.agreed;
    const rulesBtn = h('button', { class: 'linkbtn', type: 'button' }, 'rules and privacy');
    rulesBtn.addEventListener('click', () => nav.go('rules'));
    const agreeRow = h('label', { class: 'check', for: 'rg-agree' }, agree, h('span', null, 'I read the ', rulesBtn, '.'));
    const err = h('div', { class: 'formerr', role: 'alert' });
    const submit = btn('Create account', { cls: 'primary wide', type: 'submit', key: 'Enter' });
    const check = () => {
      draft.username = u.input.value.trim();
      draft.password = p.input.value;
      draft.password2 = p2.input.value;
      draft.agreed = agree.checked;
      const ue = draft.username ? checkUsername(draft.username) : null;
      const pe = draft.password ? checkPassword(draft.password, draft.username) : null;
      u.rule.classList.toggle('bad', !!ue);
      u.rule.classList.toggle('good', !!draft.username && !ue);
      p.rule.classList.toggle('bad', !!pe);
      p.rule.classList.toggle('good', !!draft.password && !pe);
      const reason = !draft.username ? 'Choose a username' : ue ?? (!draft.password ? 'Choose a password' : pe) ?? (draft.password !== draft.password2 ? 'The two passwords are different' : null) ?? (!draft.agreed ? 'Tick that you read the rules' : null);
      disable(submit, reason);
    };
    for (const el of [u.input, p.input, p2.input, agree]) el.addEventListener('input', check);
    check();
    const form = h('form', { class: 'card authcard hc-green', novalidate: true }, authHead('plus', 'Create an account'),
      h('p', { class: 'small muted' }, 'Only a username and a password. No email, no real name.'),
      u.wrap, p.wrap, p2.wrap, agreeRow, err, submit,
      h('div', { class: 'row between' }, h('span', { class: 'muted small' }, 'Have an account?'), btn('Log in', { onClick: () => nav.reset('login') })));
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      if (submit.disabled) return;
      void submitBusy(submit, async () => {
        clear(err);
        try {
          const r = await api<{ token: string; user: User; recoveryCodes: string[] }>('POST', '/api/register', { username: draft.username, password: draft.password });
          await account.loggedIn(r.token, r.user);
          // A fresh account starts the guided setup from step one.
          settings.patch({ setupDone: false, setupStep: 0 });
          draft.username = draft.password = draft.password2 = '';
          draft.agreed = false;
          nav.reset('codes', { codes: r.recoveryCodes, next: 'setup' });
        } catch (e2) {
          err.append(errText(e2));
          sound.ui('error');
        }
      });
    });
    authFrame(ctx, form);
    u.input.focus();
  },
});

// ---------------------------------------------------------------- Recovery codes

export function codesPanel(codes: string[], username: string, onDone: (() => void) | null): HTMLElement {
  const text = `PvPCraft 2 recovery codes for ${username}\nEach code works once. Use one on "Forgot password?" to set a new password.\n\n${codes.join('\n')}\n`;
  const saved = h('input', { type: 'checkbox', id: 'codes-saved' });
  const cont = onDone ? btn('Continue', { cls: 'primary wide', key: 'Enter', onClick: () => onDone() }) : null;
  if (cont) disable(cont, 'Tick that you saved the codes first');
  saved.addEventListener('change', () => cont && disable(cont, saved.checked ? null : 'Tick that you saved the codes first'));
  const copyB = btn('Copy all', {
    icon: 'check',
    onClick: async (b) => {
      const ok = await copyText(text);
      b.querySelector('span')!.textContent = ok ? 'Copied' : 'Copy failed: download instead';
    },
  });
  return h('div', { class: 'codes col' },
    h('p', { class: 'muted small' }, 'If you forget your password, one of these codes lets you set a new one. Each works once. Keep them somewhere safe, like a note on your phone or a printed page.'),
    h('div', { class: 'codegrid', 'aria-label': 'Recovery codes' }, ...codes.map((c) => h('code', null, c))),
    h('div', { class: 'row wrap' }, copyB, btn('Download', { onClick: () => download(`pvpcraft2-recovery-codes-${username}.txt`, text) })),
    onDone ? h('label', { class: 'check', for: 'codes-saved' }, saved, h('span', null, 'I saved my codes somewhere safe.')) : null,
    cont);
}

reg({
  id: 'codes', title: 'Your recovery codes', layout: 'auth', auth: true, root: true,
  render(ctx) {
    const codes = (ctx.params['codes'] as string[] | undefined) ?? [];
    if (!codes.length) {
      nav.reset('home');
      return;
    }
    const next = String(ctx.params['next'] ?? 'home');
    authFrame(ctx, h('div', { class: 'card authcard hc-gold' }, authHead('lock', 'Save your recovery codes'), codesPanel(codes, account.user?.username ?? '', () => nav.reset(next))));
  },
});

// ---------------------------------------------------------------- Forgot password

reg({
  id: 'forgot', title: 'Forgot password', layout: 'auth',
  render(ctx) {
    const u = field('Username', { id: 'fp-user', auto: 'username', value: String(ctx.params['username'] ?? ''), max: 16 });
    let method: 'code' | 'questions' = 'code';
    const tabs = h('div', { class: 'tabs', role: 'tablist' });
    const body = h('div', { class: 'col' });
    const err = h('div', { class: 'formerr', role: 'alert' });
    const done = async (r: { token: string; user: User; codesLeft?: number }) => {
      await account.loggedIn(r.token, r.user);
      nav.reset('home');
      if (r.codesLeft !== undefined) {
        popup.show({
          title: 'Password changed',
          body: `You are logged in with your new password. You have ${r.codesLeft} recovery code${r.codesLeft === 1 ? '' : 's'} left${r.codesLeft < 3 ? '. Make a new set in Settings, Account.' : '.'}`,
          actions: [{ label: 'OK', cls: 'primary' }],
        });
      }
    };
    const drawTabs = () => {
      clear(tabs);
      for (const [id, label] of [['code', 'Recovery code'], ['questions', 'Security questions']] as const) {
        const t = h('button', { class: `tab${method === id ? ' on' : ''}`, type: 'button', role: 'tab', 'aria-selected': String(method === id) }, label);
        t.addEventListener('click', () => {
          method = id;
          sound.ui('toggle');
          drawTabs();
          drawBody();
        });
        tabs.append(t);
      }
    };
    const drawBody = () => {
      clear(body);
      clear(err);
      const np = field('New password', { id: 'fp-new', type: 'password', auto: 'new-password', rule: PASSWORD_RULE });
      if (method === 'code') {
        const code = field('Recovery code', { id: 'fp-code', rule: 'Like ABCDE-12345. Each code works once.', max: 20 });
        const go = btn('Set new password', { cls: 'primary wide', type: 'submit' });
        const f = h('form', { class: 'col', novalidate: true }, code.wrap, np.wrap, err, go);
        f.addEventListener('submit', (e) => {
          e.preventDefault();
          void submitBusy(go, async () => {
            clear(err);
            const bad = checkUsername(u.input.value.trim()) ?? checkPassword(np.input.value, u.input.value.trim());
            if (bad) return void err.append(bad);
            try {
              await done(await api('POST', '/api/recover/code', { username: u.input.value.trim(), code: code.input.value, password: np.input.value }));
            } catch (e2) {
              err.append(errText(e2));
            }
          });
        });
        body.append(f);
      } else {
        const load = btn('Show my questions', { cls: 'wide' });
        const qBox = h('div', { class: 'col' });
        load.addEventListener('click', () => void submitBusy(load, async () => {
          clear(err);
          clear(qBox);
          const bad = checkUsername(u.input.value.trim());
          if (bad) return void err.append(bad);
          try {
            const r = await api<{ questions: [number, number] }>('GET', `/api/recover/questions?username=${encodeURIComponent(u.input.value.trim())}`);
            const rules = await api<{ questions: string[] }>('GET', '/api/rules');
            const a1 = field(rules.questions[r.questions[0]] ?? 'Question 1', { id: 'fp-a1', max: 60 });
            const a2 = field(rules.questions[r.questions[1]] ?? 'Question 2', { id: 'fp-a2', max: 60 });
            const go = btn('Set new password', { cls: 'primary wide', type: 'submit' });
            const f = h('form', { class: 'col', novalidate: true }, a1.wrap, a2.wrap, np.wrap, go);
            f.addEventListener('submit', (e) => {
              e.preventDefault();
              void submitBusy(go, async () => {
                clear(err);
                const bad2 = checkPassword(np.input.value, u.input.value.trim());
                if (bad2) return void err.append(bad2);
                try {
                  await done(await api('POST', '/api/recover/questions', { username: u.input.value.trim(), answers: [a1.input.value, a2.input.value], password: np.input.value }));
                } catch (e2) {
                  err.append(errText(e2));
                }
              });
            });
            qBox.append(f);
            a1.input.focus();
          } catch (e2) {
            err.append(errText(e2));
          }
        }));
        body.append(h('p', { class: 'small muted' }, 'Answer the two questions you set in Settings, Account.'), load, qBox, err);
      }
    };
    drawTabs();
    drawBody();
    authFrame(ctx, h('div', { class: 'card authcard hc-orange' }, authHead('lock', 'Forgot password'), u.wrap, tabs, body,
      h('div', { class: 'row between' }, h('span', { class: 'muted small' }, 'Remembered it?'), btn('Log in', { onClick: () => nav.reset('login') }))));
    u.input.focus();
  },
});

// ---------------------------------------------------------------- Rules and privacy (section 43)

reg({
  id: 'rules', title: 'Rules and privacy', layout: 'auth',
  render(ctx) {
    const sec = (title: string, ...items: string[]) => h('section', { class: 'col', style: 'gap:6px' }, h('h3', null, title), h('ul', { class: 'updl' }, ...items.map((t) => h('li', null, t))));
    authFrame(ctx, h('article', { class: 'card authcard wide rules hc-purple' },
      authHead('star', 'Rules and privacy'),
      h('p', { class: 'muted small' }, 'Short and plain. PvPCraft 2 is an unofficial fan project, not made by or linked to Mojang or Microsoft.'),
      sec('Play fair and be kind',
        'No harassment, bullying or hate of any kind, in the chat and everywhere else.',
        'Never share anyone\'s personal information, including your own: real names, addresses, schools, phone numbers, photos.',
        'No inappropriate names or skins.',
        'No cheating: no modified clients, macros, auto-clickers or using bugs on purpose.',
        'The owner of the game decides what happens when a rule is broken.'),
      sec('What we keep',
        'Your username, display name and a salted, slowly hashed password. Never your email or real name.',
        'Your settings, match history, stats, tiers, coins, quests and items, so they follow you to any computer.',
        'Your recovery codes and security answers, only as hashes, so nobody can read them.',
        'For the device list: a name like "Chrome on ChromeOS" and when you last used it.',
        'In the rankings everybody sees your name, skin, level and tiers, as on your card.',
        'Your friends, the people you blocked or muted, and how you and your friends did against each other.',
        'Chat: the lobby and private messages for 30 days; party, custom lobby and duel chat for one day.',
        'Reports, with the message they are about, until 30 days after the owner has looked at them.',
        'Account events (log in, password changed) for 30 days, then they are deleted.',
        'Your network address only for a day, to slow down password guessing.',
        'The part of the world you play from, two letters such as EU: it picks a nearby match server and shows in the rankings. Settings, Social, hides it.',
        'What you post on the Ideas board, with your name and pictures. Everybody can see it. Take it down at any time; deleting your account removes it too. Pictures are saved anew before they are sent, so hidden data such as the place of a photo stays with you.'),
      sec('Your choices',
        'Change your display name, password, recovery codes and questions in Settings, Account.',
        'Block, mute or report anyone from their card. Someone you blocked cannot write to you, challenge you or be matched with you.',
        'Settings, Social: who can send you friend requests, write to you, challenge you and watch your duels, or appear offline.',
        'Log out other devices or delete your account at any time in Settings, Account. Deleting removes your name, password, settings, questions, friends, messages and your Ideas board posts.',
        'Report an Ideas board post that breaks the rules: the owner sees the reports, and three reports hide its pictures until the owner has looked.'),
      sec('Credits',
        'Art: every texture, character, item, icon and the logo is drawn for this game in code. Nothing is taken from Minecraft.',
        'Music: HoliznaCC0 (freemusicarchive.org/music/holiznacc0), public domain (CC0).',
        'Sounds: recordings by Nox_Sound, Versilian Studios (VSCO 2 CE), Independent.nu, unicaegames, Jan Schupke, rubberduck, artisticdude, StarNinjas, qubodup, OwlishMedia and Kenney, all public domain (CC0). The full list is in CREDITS.md of the game\'s source code.',
        'Fonts: Chakra Petch by Cadson Demak and Inter by Rasmus Andersson, SIL Open Font License 1.1; Kenney Mini Square by Kenney, public domain (CC0).',
        '3D: three.js, MIT License.'),
      btn('Back', { cls: 'wide', onClick: () => nav.back() })));
  },
});

export const MIN_ANSWER_LEN = MIN_ANSWER;
