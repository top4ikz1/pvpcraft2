/** The music player: what plays, back, pause, next, and every song with its own switch. In Settings, and small in the pause menu. */
import { h, icon, toggle } from '../core/dom.ts';
import { settings } from '../core/settings.ts';
import { sound } from '../core/sound.ts';
import { music, songsOf, type Song } from '../core/music.ts';

const time = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
/** Four bars that move while a song plays. */
const bars = () => h('span', { class: 'mbars', 'aria-hidden': 'true' }, h('i'), h('i'), h('i'), h('i'));

/** What plays now, with its buttons. */
export function nowPlaying(small = false): HTMLElement {
  const title = h('b'), by = h('span', { class: 'by' }), at = h('i'), wave = bars();
  const pause = h('button', { class: 'mbtn', type: 'button' });
  const next = h('button', { class: 'mbtn', type: 'button', 'aria-label': 'Next song', title: 'Next song' }, icon('next'));
  const box = h('div', { class: `mnow${small ? ' small' : ''}`, role: 'group', 'aria-label': 'Music' }, h('span', { class: 'mdisc' }, icon('note'), wave), h('div', { class: 'mtx' }, title, by, h('span', { class: 'mprog' }, at)), pause, next);
  const draw = () => {
    const s = music.song, on = music.playing;
    title.textContent = s?.title ?? 'No music right now';
    by.textContent = s ? `by ${s.by}` : settings.s.musicMenu || settings.s.musicFight ? 'It starts with your next click' : 'Music is off';
    box.classList.toggle('on', on);
    pause.replaceChildren(icon(on ? 'stop' : 'play'));
    pause.setAttribute('aria-label', on ? 'Pause the music' : 'Play music');
    pause.title = on ? 'Pause' : 'Play';
  };
  pause.addEventListener('click', () => { sound.unlock(); sound.ui('toggle'); if (!settings.s.musicMenu && !settings.s.musicFight) settings.patch({ musicMenu: true, musicFight: true }); music.pause(music.playing); draw(); });
  next.addEventListener('click', () => { sound.unlock(); sound.ui('click'); music.next(); });
  const off = music.on(draw), tick = setInterval(() => {
    if (!box.isConnected) { clearInterval(tick); off(); return; }
    at.style.transform = `scaleX(${music.at.toFixed(3)})`;
  }, 250);
  draw();
  return box;
}

function songRow(s: Song): HTMLElement {
  const play = h('button', { class: 'mbtn', type: 'button', 'aria-label': `Play ${s.title}`, title: 'Play it now' }, icon('play'));
  play.addEventListener('click', () => { sound.unlock(); music.pick(s); });
  const sw = toggle(!settings.s.songsOff.includes(s.id), (on) => { sound.ui('toggle'); settings.set('songsOff', on ? settings.s.songsOff.filter((x) => x !== s.id) : [...settings.s.songsOff, s.id]); }, `Play ${s.title} by itself`);
  const el = h('div', { class: 'msong', 'data-song': s.id }, play, h('b', null, s.title), h('span', { class: 'tiny dim num' }, time(s.secs)), sw);
  return el;
}

/** The whole player: what plays, and the songs of the menus and of the fight. */
export function musicBox(): HTMLElement {
  const list = h('div', { class: 'msongs' });
  for (const [k, name, ic] of [['menu', 'In the menus', 'list'], ['fight', 'In a fight', 'swords']] as const) list.append(h('div', { class: 'mcol' }, h('div', { class: 'mch' }, icon(ic, 's'), name), ...songsOf(k).map(songRow)));
  const box = h('div', { class: 'musicbox' }, nowPlaying(), list, h('p', { class: 'tiny dim' }, 'Every song is by HoliznaCC0, a musician who gives their music away for free.'));
  const mark = () => list.querySelectorAll<HTMLElement>('.msong').forEach((r) => r.classList.toggle('on', music.playing && r.dataset['song'] === music.song?.id));
  const off = music.on(() => { if (!box.isConnected && marked) return off(); mark(); });
  let marked = false;
  queueMicrotask(() => { marked = true; mark(); });
  return box;
}
