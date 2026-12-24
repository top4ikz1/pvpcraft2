/**
 * PvPCraft 2 start-up: styles, the error boundary, global keys (Esc always works, / opens search), menu sounds,
 * the saved login, the lobby connection, and the first screen. An unfinished online match is rejoined after a
 * page refresh (section 41: 30 s to come back).
 */
import './styles/ds.css';
import './styles/app.css';
import './styles/materials.css';
import './styles/social.css';
import './styles/crowd.css';
import './styles/goal.css';
import './styles/settings.css';
import './styles/progress.css';
import { installHints } from './core/hint.ts';
import { installErrorBoundary, note } from './core/errors.ts';
import { setAuthLostHandler } from './core/api.ts';
import { account } from './core/account.ts';
import { settings } from './core/settings.ts';
import { sound } from './core/sound.ts';
import { nav, popup, searchOpen, closeSearch, openSearch, switchTab } from './core/ui.ts';
import { h } from './core/dom.ts';
import { lobby } from './net/lobby.ts';
import { social } from './net/social.ts';
import { progress } from './net/progress.ts';
import { resumableMatch } from './game/hosts.ts';
import { engine } from './game/engine.ts';
import { dropSkinCache, headUrl, skinRules } from './game/skin-art.ts';
import { applyTheme } from './core/theme.ts';
import { applyPointer } from './core/pointer.ts';
import './net/queue.ts';
import './screens/auth.ts';
import './screens/home.ts';
import './screens/game.ts';
import './screens/result.ts';
import './screens/profile.ts';
import './screens/ranks.ts';
import './screens/purse.ts';
import './screens/events.ts';
import './screens/settings.ts';
import './screens/setup.ts';
import './screens/customize.ts';
import './screens/news.ts';
import './screens/friends.ts';
import './screens/room.ts';
import './screens/watch.ts';
import './screens/corner.ts';
import './screens/owner.ts';
import { loading } from './core/loading.ts';
import { firstScreen } from './screens/auth.ts';
import { chatOpen, closeChat, toggleChat } from './screens/chat.ts';
import { noteKey } from './core/notify.ts';

installErrorBoundary();

// ---------------------------------------------------------------- look settings that apply everywhere
function applyLook(): void {
  const s = settings.s;
  const b = document.body;
  b.classList.toggle('reduced', s.reducedMotion);
  b.classList.toggle('noflash', s.noFlash);
  b.dataset['cb'] = s.colorblind;
  document.documentElement.style.setProperty('--gui', String(s.guiScale));
  b.classList.toggle('still', s.uiMotion <= 0);
  b.classList.toggle('noscreenfx', !s.screenFx);
  b.classList.toggle('nobtnfx', !s.btnFx);
  applyTheme();
  applyPointer();
}
applyLook();
// Buttons react (AAA part 2): a short accent flash round what was clicked. CSS draws it (app.css .pressfx).
const PRESSABLE = '.btn, .chipbtn, .tab, .nav, .choice, .cust-item, .seg button';
addEventListener('pointerdown', (e) => {
  if (!settings.s.btnFx || settings.s.reducedMotion || settings.s.uiMotion <= 0) return;
  const t = (e.target as Element | null)?.closest?.<HTMLElement>(PRESSABLE);
  if (!t || (t as HTMLButtonElement).disabled) return;
  t.classList.remove('pressfx');
  void t.offsetWidth; // restart the flash on a quick second click
  t.classList.add('pressfx');
  t.addEventListener('animationend', () => t.classList.remove('pressfx'), { once: true });
}, { capture: true });
settings.on((_, ch) => {
  if (ch.some((k) => ['reducedMotion', 'noFlash', 'colorblind', 'guiScale', 'accent', 'uiMotion', 'screenFx', 'btnFx', 'pointer', 'pointerC'].includes(k))) applyLook();
  if (ch.some((k) => ['skin', 'showCustomSkins', 'hiddenSkins'].includes(k))) applySkinRules(ch.includes('showCustomSkins') || ch.includes('hiddenSkins'));
});

/** Which custom skins show (section 22: players can turn off others' custom skins and hide one). */
function applySkinRules(changed: boolean): void {
  skinRules.showCustom = settings.s.showCustomSkins;
  skinRules.hidden = new Set(settings.s.hiddenSkins);
  skinRules.ownCode = account.skin;
  if (!changed) return;
  dropSkinCache();
  for (const im of document.querySelectorAll<HTMLImageElement>('img[data-skin]')) void headUrl(im.dataset['skin']!).then((u) => (im.src = u));
}
applySkinRules(false);
account.on(() => applySkinRules(false));

// ---------------------------------------------------------------- the login ending elsewhere
setAuthLostHandler((msg) => {
  lobby.disconnect();
  account.drop();
  nav.reset('login', { msg });
});
account.on((u) => {
  if (u && !u.mustChange) lobby.connect();
  else lobby.disconnect();
});

// The owner disconnected or banned this account (section 42): say so with their reason.
lobby.onKicked = (reason, ban) => {
  lobby.disconnect();
  if (ban) {
    account.drop();
    nav.reset('login', { msg: reason });
    return;
  }
  popup.closeAll();
  nav.reset('home');
  popup.show({
    title: 'You were disconnected', icon: 'door', body: h('p', null, reason || 'The owner disconnected you from the game server.'),
    actions: [{ label: 'Connect again', cls: 'primary', key: 'Enter', run: () => lobby.connect() }],
  });
};

// ---------------------------------------------------------------- keys: Esc always works, / searches
addEventListener('keydown', (e) => {
  sound.unlock();
  if (e.defaultPrevented) return;
  const typing = e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement;
  if (e.key === 'Escape') {
    if (searchOpen()) {
      closeSearch();
      e.preventDefault();
      return;
    }
    if (popup.open) {
      popup.cancel();
      e.preventDefault();
      return;
    }
    if (chatOpen()) {
      closeChat();
      e.preventDefault();
      return;
    }
    if (nav.key(e)) {
      e.preventDefault();
      return;
    }
    if (typing) (e.target as HTMLElement).blur();
    nav.back();
    e.preventDefault();
    return;
  }
  if (searchOpen() || popup.open) return;
  if (e.key === '/' && !typing && account.user && nav.def?.layout === 'menu') {
    e.preventDefault();
    openSearch();
    return;
  }
  // Y and N answer the newest corner card, T opens the chat (every menu screen).
  if (!typing && account.user && nav.id !== 'game' && noteKey(e)) {
    e.preventDefault();
    return;
  }
  if (!typing && account.user && nav.def?.layout === 'menu' && !e.ctrlKey && !e.metaKey && !e.altKey && !e.repeat && e.key.toLowerCase() === 't') {
    e.preventDefault();
    toggleChat();
    return;
  }
  if (typing && e.key !== 'Enter') return;
  if (nav.key(e)) {
    e.preventDefault();
    return;
  }
  // Q and E switch the tabs at the top of the menus (the screen's own keys come first).
  if (!typing && account.user && nav.def?.layout === 'menu' && !e.ctrlKey && !e.metaKey && !e.altKey && (e.key === 'q' || e.key === 'Q' || e.key === 'e' || e.key === 'E')) {
    e.preventDefault();
    switchTab(e.key.toLowerCase() === 'q' ? -1 : 1);
  }
});

// Menu sounds: a soft tick on hover, a click on press (section 22). Never inside a match.
addEventListener('pointerdown', () => sound.unlock(), { capture: true });
let lastHover: Element | null = null;
addEventListener('mouseover', (e) => {
  const b = (e.target as Element | null)?.closest?.('.btn, .nav, .tab, .card.hover, .lvlbtn, .skin, .choice');
  if (!b || b === lastHover || nav.id === 'game') return;
  lastHover = b;
  if (!(b as HTMLButtonElement).disabled) sound.ui('hover');
});
addEventListener('click', (e) => {
  const b = (e.target as Element | null)?.closest?.('.btn');
  if (b && !(b as HTMLButtonElement).disabled && (nav.id !== 'game' || b.closest('.gover, .pop'))) setTimeout(() => sound.ui('click'), 0); // after the button's own sound, if it has one
}, { capture: true });

// Hover hints drawn in the menu look instead of the browser's plain tooltips.
installHints();

// Save settings before the page closes.
addEventListener('pagehide', () => void settings.flush(true));

// ---------------------------------------------------------------- start
async function start(): Promise<void> {
  // The start-up screen (index.html) fades when the menu world is built (menu-scene.ts) or a match loading screen
  // covers it; this is only the safety net if neither happens.
  loading.bootProgress(0.2);
  setTimeout(() => loading.bootDone(), 12000);
  let ok = false;
  try {
    ok = await account.restore();
  } catch {
    // The server could not be reached: log in screen with the offline training offer.
    note('restore failed: offline');
    nav.reset('login', { offline: true });
    return;
  }
  if (!ok) {
    nav.reset('login', account.refused ? { msg: account.refused } : {});
    return;
  }
  if (account.user!.mustChange) {
    nav.reset('newpass');
    return;
  }
  lobby.connect();
  const resume = resumableMatch();
  if (resume) {
    nav.reset('home');
    nav.go('game', { mode: 'online', matchId: resume.matchId, region: resume.region, opponent: resume.opponent, map: resume.map, kit: resume.kit, ...(resume.ranked ? { ranked: true } : {}), ...(resume.rules ? { rules: resume.rules, code: resume.code ?? '' } : {}), ...(resume.table ? { table: resume.table, players: resume.players, you: resume.you } : {}) });
    return;
  }
  nav.reset(firstScreen());
}

// Development builds expose the screen manager so the automated screen tests can visit every screen.
if (import.meta.env.DEV) Object.assign(window, { __pvp: { nav, account, settings, lobby, engine, social, progress } });

void start();
