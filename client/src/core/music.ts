/**
 * Music (owner 2026-12-23: "add some music like actual good music"): songs a person made, free for everybody (CC0; CREDITS.md),
 * calm ones in the menus and driving ones in a fight. A song is streamed only when it plays. It fades in and out, goes quiet
 * under the big moments, and rests while the tab is hidden. Settings, Audio: both volumes, either off, and which songs.
 */
import { settings } from './settings.ts';
import { sound } from './sound.ts';

export type Scene = 'menu' | 'fight' | 'none';
export interface Song { id: string; title: string; by: string; kind: 'menu' | 'fight'; secs: number }
const S = (kind: Song['kind'], id: string, title: string, secs: number): Song => ({ id, title, by: 'HoliznaCC0', kind, secs });
const ALL: Song[] = [
  S('menu', 'morning-coffee', 'Morning Coffee', 191), S('menu', 'something-in-the-air', 'Something In the Air', 131), S('menu', 'sky-scrapers', 'Sky Scrapers', 138),
  S('menu', 'a-little-shade', 'A Little Shade', 178), S('menu', 'unwind', 'Unwind', 250),
  S('fight', 'mutant-club', 'Mutant Club', 130), S('fight', 'hard-mode', 'Hard Mode', 179), S('fight', 'legends', 'Legends', 210),
  S('fight', '50-over-the-speed-limit', '50 Over The Speed Limit', 130), S('fight', 'final-level', 'Final Level', 239), S('fight', 'retro-synths', 'Retro Synths', 222),
];
/** The one-file game carries a few of them (tools/singlefile.mjs), the website all. */
const here = (globalThis as { __MUSIC?: string[] }).__MUSIC;
export const SONGS: Song[] = here ? ALL.filter((s) => here.includes(s.id)) : ALL;
export const songsOf = (k: Song['kind']): Song[] => SONGS.filter((s) => s.kind === k);

class Music {
  private el: HTMLAudioElement | null = null;
  private scene: Scene = 'none';
  private level = 0;
  private goal = 0;
  private duckUntil = 0;
  private timer: ReturnType<typeof setInterval> | null = null;
  private started = false;
  private recent: string[] = [];
  /** Listened to on purpose from Settings, whatever scene it is. */
  private picked = false;
  song: Song | null = null;
  paused = false;
  private subs = new Set<() => void>();

  /** After the first click: browsers allow no sound before. */
  start(): void {
    if (this.started || typeof Audio === 'undefined') return;
    this.started = true;
    settings.on((_, ch) => {
      if (ch.some((k) => ['musicMenu', 'musicFight', 'songsOff', 'volMusic', 'volFight', 'volMaster'].includes(String(k)))) this.refresh();
    });
    document.addEventListener('visibilitychange', () => this.refresh());
    this.refresh();
  }
  on(f: () => void): () => void {
    this.subs.add(f);
    return () => this.subs.delete(f);
  }
  private tell(): void {
    for (const f of this.subs) f();
  }

  /** What is on screen: menus, a fight, or something that has to be quiet. */
  set(scene: Scene): void {
    if (scene === this.scene) return;
    this.scene = scene;
    this.picked = false;
    this.refresh();
  }
  private kind(): Song['kind'] | null {
    return this.scene === 'none' ? null : this.scene;
  }
  private allowed(k: Song['kind']): Song[] {
    return (k === 'menu' ? settings.s.musicMenu : settings.s.musicFight) ? songsOf(k).filter((s) => !settings.s.songsOff.includes(s.id)) : [];
  }
  private volume(): number {
    const s = settings.s, k = this.song?.kind ?? 'menu';
    return Math.min(1, (k === 'menu' ? s.volMusic : s.volFight) * s.volMaster * 0.9);
  }

  /** The song fits what is on screen, or fades out for one that does. */
  private refresh(): void {
    if (!this.started) return;
    const k = this.kind(), can = k ? this.allowed(k) : [];
    if (this.picked && this.song) this.goal = document.hidden || this.paused ? 0 : 1;
    else if (!can.length || document.hidden || this.paused) this.goal = 0;
    else if (this.song && can.includes(this.song)) this.goal = 1;
    else if (this.song && this.level > 0.02) this.goal = 0; // this one goes first; the loop below starts the next
    else return this.play(this.choose(can));
    this.run();
    this.tell();
  }
  /** Any of them, the ones heard last at the back of the line. */
  private choose(l: Song[]): Song {
    const fresh = l.filter((s) => !this.recent.slice(-Math.floor(l.length * 0.6)).includes(s.id)), from = fresh.length ? fresh : l;
    return from[Math.floor(Math.random() * from.length)]!;
  }
  private play(song: Song): void {
    this.el?.pause();
    const el = (this.el = new Audio());
    el.preload = 'auto';
    el.src = `/assets/music/${song.id}.webm`;
    el.volume = 0;
    el.onended = () => { if (this.el === el) this.next(); };
    el.onerror = () => { if (this.el === el) { this.song = null; this.goal = 0; this.tell(); } }; // no music never stops the game
    this.song = song;
    this.recent = [...this.recent.filter((x) => x !== song.id), song.id].slice(-8);
    this.level = 0;
    this.goal = 1;
    this.paused = false;
    void el.play().catch(() => undefined);
    this.run();
    this.tell();
  }

  /** The next song of what is on screen (or of the kind that plays now). */
  next(): void {
    const k = (this.picked ? this.song?.kind : this.kind()) ?? this.song?.kind ?? 'menu', all = this.picked ? songsOf(k) : this.allowed(k), l = all.filter((s) => s !== this.song);
    if (all.length) this.play(this.choose(l.length ? l : all));
  }
  /** One song on purpose. */
  pick(song: Song): void {
    this.picked = true;
    this.play(song);
  }
  pause(on = !this.paused): void {
    this.paused = on;
    if (!on && !this.song) {
      const l = this.allowed(this.kind() ?? 'menu');
      if (l.length) return this.play(this.choose(l));
    }
    this.refresh();
  }
  get playing(): boolean {
    return !!this.song && this.goal > 0;
  }
  /** Where the song is, 0 to 1. */
  get at(): number {
    return this.el && this.song && Number.isFinite(this.el.currentTime) ? Math.min(1, this.el.currentTime / this.song.secs) : 0;
  }
  /** Quiet for a moment, under a win or a countdown. */
  duck(ms: number): void {
    this.duckUntil = performance.now() + ms;
    this.run();
  }

  /** Volume follows its goal in steps of 50 ms, and nothing runs once it is there. */
  private run(): void {
    if (this.timer) return;
    this.timer = setInterval(() => {
      const el = this.el, ducked = performance.now() < this.duckUntil;
      this.level += Math.max(-0.05, Math.min(0.035, this.goal - this.level));
      if (el) {
        const v = Math.max(0, Math.min(1, this.volume() * this.level * this.level * (ducked ? 0.35 : 1)));
        el.volume = el.volume + (v - el.volume) * 0.4;
        if (this.goal > 0 && el.paused && !el.ended) void el.play().catch(() => undefined);
      }
      if (this.level <= 0.001 && this.goal === 0) {
        el?.pause();
        this.stop();
        const k = this.kind(), l = k ? this.allowed(k) : [];
        if (!this.paused && !document.hidden && l.length && !(this.song && l.includes(this.song))) this.play(this.choose(l));
        else if (!l.length && !this.picked) { this.song = null; this.tell(); }
      } else if (this.level === this.goal && !ducked && el && Math.abs(el.volume - this.volume()) < 0.004) this.stop();
    }, 50);
  }
  private stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }
}

export const music = new Music();
sound.onUnlock = () => music.start();
sound.onBig = (ms) => music.duck(ms);
