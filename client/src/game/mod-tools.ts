/**
 * The owner's mod menu at work (spec section 42): what every tool of mod-list.ts does in the duel on screen, played or
 * watched. What changes the duel goes to whoever runs it as a command (Host.mod): online that is the server, which
 * checks the owner rights again. What only the owner's own screen shows happens here, and is reported once so the duel
 * is marked all the same. Made only for the owner's account; an edited game file gets the menu but nothing it asks for.
 */
import * as THREE from 'three';
import { h, icon } from '../core/dom.ts';
import { popup } from '../core/ui.ts';
import { sound } from '../core/sound.ts';
import { settings, keyName } from '../core/settings.ts';
import { IDLE, type DuelInput } from '../../../shared/src/sim/state.ts';
import { lookVector } from '../../../shared/src/sim/physics.ts';
import { rayCell, type BlockHit } from '../../../shared/src/sim/ray.ts';
import { FILL_MAX, type ModCmd, type ModWho } from '../../../shared/src/sim/mods.ts';
import { Block } from '../../../shared/src/world/world.ts';
import type { BotStyle } from '../../../shared/src/bot/bot.ts';
import { ITEMS, type ItemId, type KitId } from '../../../shared/src/config/game.ts';
import { engine } from './engine.ts';
import { LocalHost, OnlineHost, type BotDrive, type Host } from './hosts.ts';
import type { Input } from './input.ts';
import { MOD_TOOLS, SETS_MAX, SPOTS_MAX, toolInfo, toolValue, type ModPrefs, type ModSet, type SetData, type Spot, type ToolInfo } from './mod-list.ts';
import { ModView, type Shown } from './mod-view.ts';

type Value = number | string | boolean;
type Who = ModWho;
/** Whom a tool works on: me (watching: the first player), one other player (ModTools.other), or everybody. */
export type Target = 'me' | 'them' | 'both';
type Cell = [number, number, number];

export interface ModPlace {
  host: Host;
  input: Input;
  cam: THREE.PerspectiveCamera;
  /** The screen: the tools' own boxes go in here, and "Hide the display" hides everything else in it. */
  root: HTMLElement;
  watching: boolean;
  open(): boolean;
  toggle(): void;
  close(): void;
}

const D = Math.PI / 180;
const DRIVES: Record<string, BotDrive> = { freeze: 'freeze', copy: 'copy', blockbot: 'block', strafebot: 'strafe' };
/** Only information, the same any player can have about their own game: using it does not mark the duel. */
const HARMLESS = ['netgraph', 'people', 'limits', 'errors'];
const PATH_MAX_S = 60;

export const prefs = (): ModPrefs => settings.s.modMenu;
export const savePrefs = (p: Partial<ModPrefs>): void => settings.set('modMenu', { ...settings.s.modMenu, ...p });

interface Frame { x: number; y: number; z: number; q: THREE.Quaternion; fov: number }
/** The last recorded camera move: kept for the next duel on the same map. */
let path: { map: string; frames: Frame[] } | null = null;

export class ModTools {
  readonly view: ModView;
  target: Target;
  block: number = Block.Planks;
  corners: [Cell | null, Cell | null] = [null, null];
  /** The tools of this screen only, by id. */
  private own: Record<string, Value> = {};
  private shown: Shown = { hitboxes: false, ghosts: false, reach: false, arrows: false, lab: false, hitlog: false, plan: false, netgraph: false, weather: 'clear' };
  private used: Record<string, Value> = {};
  private told = new Set<string>();
  private listeners = new Set<() => void>();
  private sayEl = h('div', { class: 'modsay', role: 'status' });
  private sayT: ReturnType<typeof setTimeout> | null = null;
  private bot0: { level: string; style: string };

  constructor(readonly p: ModPlace) {
    const { host } = p;
    this.target = p.watching ? 'both' : 'me';
    this.view = new ModView(host, p.cam, p.root, this.shown, p.watching);
    this.bot0 = host instanceof LocalHost ? { level: String(host.botLevel), style: host.botStyle } : { level: '', style: '' };
    p.root.append(this.sayEl);
    this.view.sync();
    host.onDuel = (l) => this.view.heard(l);
    p.input.onScroll = (dir) => this.scroll(dir);
    document.addEventListener('keydown', this.key, { capture: true });
  }

  // ------------------------------------------------------------------ what there is here
  available(t: ToolInfo): boolean {
    const { host, watching } = this.p, d = host.duel;
    if (t.needs && !{ ring: !!d.ring && !d.goal, clock: !!d.ring || !!d.goal, teams: host.team && d.score.length === 2, pickups: d.pickups.length > 0, score: !host.beds, goal: !!d.goal, beds: !!host.beds, pads: d.world.pads.size > 0 }[t.needs]) return false;
    if (t.where === 'play') return !watching;
    if (t.where === 'online') return host instanceof OnlineHost;
    if (t.where === 'local') return host instanceof LocalHost && (t.cat !== 'bots' || !host.opponent);
    return true;
  }
  get list(): ToolInfo[] {
    return MOD_TOOLS.filter((t) => this.available(t));
  }
  on(f: () => void): () => void {
    this.listeners.add(f);
    return () => this.listeners.delete(f);
  }
  /** Something changed: here, or the server said so (Host.onMods). */
  changed(): void {
    for (const f of this.listeners) f();
  }

  // ------------------------------------------------------------------ values
  /** Which other player "them" is: in a duel there is one, in a bigger match the one picked at the top of the menu. */
  private picked = -1;
  get other(): number {
    const { host, watching } = this.p, me = watching ? 0 : host.me;
    return this.picked >= 0 && this.picked < host.who.length && this.picked !== me ? this.picked : host.crowd && !watching ? host.opp : me === 0 ? 1 : 0;
  }
  set other(i: number) {
    this.picked = i;
  }
  private sides(t: Target = this.target): Who {
    return t === 'both' ? 'all' : t === 'me' ? (this.p.watching ? 0 : this.p.host.me) : this.other;
  }
  normal(t: ToolInfo): Value {
    if (t.id === 'botlevel') return this.bot0.level;
    if (t.id === 'botstyle') return this.bot0.style;
    return t.normal ?? false;
  }
  /** The value now, for the player picked (with both: the first of them). */
  get(t: ToolInfo, at: Target = this.target): Value {
    const m = this.p.host.duel.mods, w = this.sides(at), one = m.who[w === 'all' ? 0 : w]!;
    if (t.sided) return one[t.id as keyof typeof one] ?? false;
    if (t.id === 'damage' || t.id === 'knockback' || t.id === 'gravity') return m[t.id];
    if (t.id === 'paused') return m.paused;
    if (t.id === 'pads') return !m.pads;
    return this.own[t.id] ?? this.normal(t);
  }
  isOn(t: ToolInfo, at: Target = this.target): boolean {
    if (t.kind === 'do' || t.kind === 'panel') return false;
    if (t.sided && at === 'both') return this.isOn(t, 'me') || this.isOn(t, 'them');
    return this.get(t, at) !== this.normal(t);
  }

  set(t: ToolInfo, v: Value, at: Target = this.target): void {
    const { host, root } = this.p;
    if (t.kind === 'number' && v !== t.normal) this.used[t.id] = v;
    if (t.sided) return host.mod({ do: 'set', key: t.id, who: this.sides(at), v } as ModCmd);
    if (t.id === 'pads') return host.mod({ do: 'set', key: 'pads', v: !v });
    if (['damage', 'knockback', 'gravity', 'paused'].includes(t.id)) return host.mod({ do: 'set', key: t.id, v } as ModCmd);
    this.own[t.id] = v;
    if (v !== this.normal(t)) this.mark(t);
    if (t.id in this.shown) (this.shown as unknown as Record<string, Value>)[t.id] = v;
    if (t.id === 'lab' || t.id === 'arrows') {
      const want = this.shown.lab || this.shown.arrows;
      if (host.duel.mods.lab !== want) host.mod({ do: 'set', key: 'lab', v: want });
    }
    if (t.id === 'freecam') this.freecam(v === true);
    if (t.id === 'nohud') root.classList.toggle('modclean', v === true);
    if (t.id === 'time') engine.forceTime(v === 'map' ? null : (v as 'day' | 'sunset' | 'night'));
    if (host instanceof OnlineHost) {
      if (t.id === 'lagms') host.lag.ms = Number(v);
      if (t.id === 'lagloss') host.lag.loss = Number(v);
    }
    if (host instanceof LocalHost) {
      if (t.id === 'rate') host.rate = Number(v);
      if (t.id === 'botlevel') host.setBot(Number(v), host.botStyle);
      if (t.id === 'botstyle') host.setBot(host.botLevel, v as BotStyle);
      if (t.id in DRIVES) {
        // One drill at a time.
        for (const k in DRIVES) if (k !== t.id) this.own[k] = false;
        host.setDrive(v ? DRIVES[t.id]! : 'bot');
      }
    }
    this.view.sync();
    this.changed();
  }
  /** Tell the duel once that a tool only this screen shows is used here. */
  private mark(t: ToolInfo): void {
    if (HARMLESS.includes(t.id) || this.told.has(t.id)) return;
    this.told.add(t.id);
    this.p.host.mod({ do: 'view', tool: t.name });
  }

  /** Everything that is on, for the strip at the top of the menu. */
  active(): { t: ToolInfo; at: ModWho; text: string }[] {
    const seats = this.p.host.who.map((_, i) => i);
    return this.list.flatMap((t) => {
      if (!t.sided) return this.isOn(t) ? [{ t, at: 'all' as ModWho, text: t.kind === 'switch' ? t.name : `${t.name} ${toolValue(t, this.get(t))}` }] : [];
      const vals = seats.map((i) => this.valueOf(t, i)), line = (at: ModWho, v: Value) => ({ t, at, text: `${t.kind === 'switch' ? t.name : `${t.name} ${toolValue(t, v)}`}, ${this.seatName(at)}` });
      if (vals.every((v) => v === vals[0])) return vals[0] !== this.normal(t) ? [line('all', vals[0]!)] : [];
      return seats.flatMap((i) => (vals[i] !== this.normal(t) ? [line(i, vals[i]!)] : []));
    });
  }
  private valueOf(t: ToolInfo, i: number): Value {
    const one = this.p.host.duel.mods.who[i]!;
    return one[t.id as keyof typeof one] ?? false;
  }
  /** Off again for whoever a line of `active` is about. */
  stop(t: ToolInfo, at: ModWho): void {
    if (t.sided) this.p.host.mod({ do: 'set', key: t.id, who: at, v: this.normal(t) } as ModCmd);
    else this.set(t, this.normal(t));
  }
  nameOf(at: Target): string {
    return this.seatName(this.sides(at));
  }
  private seatName(w: ModWho): string {
    const { host, watching } = this.p;
    return w === 'all' ? (host.crowd ? 'everybody' : 'both') : !watching && w === host.me ? 'you' : host.who[w]!.nick;
  }
  /** One click back to normal, for everything. */
  allOff(): void {
    for (const t of this.list) if (!t.sided && t.kind !== 'do' && t.kind !== 'panel' && this.get(t) !== this.normal(t)) this.set(t, this.normal(t));
    this.p.host.mod({ do: 'off' });
    this.changed();
  }

  // ------------------------------------------------------------------ things that happen once
  run(id: string): void {
    const { host } = this.p, who = this.sides(), me = host.me, opp = this.other;
    const to = (i: number, p: { x: number; y: number; z: number }) => host.mod({ do: 'tp', who: i, x: p.x, y: p.y, z: p.z });
    switch (id) {
      case 'heal': case 'refill': case 'kill': return host.mod({ do: id, who });
      case 'swap': case 'restart': case 'clear': case 'map': case 'shrink': case 'sudden': case 'teams': case 'pickups': case 'goals': return host.mod({ do: id } as ModCmd);
      case 'money': return host.mod({ do: 'money', who, n: 20 });
      case 'addtime': return host.mod({ do: 'time', n: 30 });
      case 'tpthem': return to(me, host.duel.players[opp]!);
      case 'tphere': return to(opp, host.duel.players[me]!);
      case 'tplook': {
        const c = this.aim();
        return c ? to(me, { x: c.x + c.nx + 0.5, y: c.y + c.ny + (c.ny < 0 ? -1 : 0), z: c.z + c.nz + 0.5 }) : this.say('No block there', 'target');
      }
      case 'place': {
        const c = this.aim();
        return c ? host.mod({ do: 'block', x: c.x + c.nx, y: c.y + c.ny, z: c.z + c.nz, b: this.block }) : this.say('No block there', 'target');
      }
      case 'dig': {
        const c = this.aim();
        return c ? host.mod({ do: 'block', x: c.x, y: c.y, z: c.z, b: Block.Air }) : this.say('No block there', 'target');
      }
      case 'tick':
        if (!(host instanceof LocalHost)) return;
        if (host.rate !== 0) this.set(toolInfo('rate')!, 0);
        host.nextTick();
        return;
    }
  }
  kit(kit: KitId, at: Target = this.target): void {
    this.p.host.mod({ do: 'kit', who: this.sides(at), kit });
  }
  give(item: ItemId): void {
    this.p.host.mod({ do: 'item', who: this.sides(), item });
    this.say(`${ITEMS[item].name} for ${this.nameOf(this.target)}`, 'gift');
  }
  /** `winner`: a side, or -1. */
  round(winner: number): void {
    this.p.host.mod({ do: 'round', winner });
  }
  score(score: number[]): void {
    this.p.host.mod({ do: 'score', score });
  }
  next(map: string): void {
    // Online the answer does not come back, so it is remembered here as well.
    this.p.host.mod({ do: 'next', map });
    this.p.host.duel.nextMap = map;
    this.changed();
  }
  corner(i: 0 | 1): void {
    const c = this.aim();
    if (!c) return this.say('No block there', 'target');
    this.corners[i] = [c.x, c.y, c.z];
    this.changed();
  }
  /** How many cells are between the corners, or 0 while one is missing. */
  get cells(): number {
    const [a, b] = this.corners;
    return a && b ? a.reduce((n, v, i) => n * (Math.abs(v - b[i]!) + 1), 1) : 0;
  }
  fill(b: number): void {
    const [a, z] = this.corners;
    if (a && z && this.cells <= FILL_MAX) this.p.host.mod({ do: 'fill', a, z, b });
  }

  // ---- saved spots
  get spots(): Spot[] {
    return prefs().spots[this.p.host.duel.map.id] ?? [];
  }
  private putSpots(l: Spot[]): void {
    const { [this.p.host.duel.map.id]: _, ...rest } = prefs().spots;
    savePrefs({ spots: l.length ? { ...rest, [this.p.host.duel.map.id]: l } : rest });
    this.changed();
  }
  saveSpot(name: string): void {
    const s = this.p.host.self(), r = (v: number) => Math.round(v * 100) / 100;
    if (this.spots.length < SPOTS_MAX) this.putSpots([...this.spots, { name: name || `Spot ${this.spots.length + 1}`, x: r(s.x), y: r(s.y), z: r(s.z) }]);
  }
  dropSpot(i: number): void {
    this.putSpots(this.spots.filter((_, k) => k !== i));
  }
  goSpot(s: Spot): void {
    this.p.host.mod({ do: 'tp', who: this.sides(), x: s.x, y: s.y, z: s.z });
  }

  // ---- saved sets
  snapshot(): SetData {
    const out: SetData = {};
    for (const t of this.list) {
      if (t.kind === 'do' || t.kind === 'panel') continue;
      if (!t.sided) { if (this.isOn(t)) out[t.id] = this.get(t); } else for (const at of ['me', 'them'] as const) if (this.isOn(t, at)) out[`${t.id}@${at}`] = this.get(t, at);
    }
    return out;
  }
  saveSet(name: string): void {
    const s: ModSet = { name: name || `Set ${prefs().sets.length + 1}`, data: this.snapshot() }, rest = prefs().sets.filter((x) => x.name !== s.name);
    if (rest.length < SETS_MAX) savePrefs({ sets: [...rest, s] });
    this.changed();
  }
  loadSet(s: ModSet): void {
    this.allOff();
    for (const [k, v] of Object.entries(s.data)) {
      const [id, at] = k.split('@'), t = toolInfo(id!);
      if (t && this.available(t)) this.set(t, v, (at as Target | undefined) ?? 'both');
    }
    this.say(`${s.name} is on`, 'chest');
  }

  // ------------------------------------------------------------------ the block under the crosshair
  private dir = new THREE.Vector3();
  aim(): BlockHit | null {
    const c = this.p.cam.position, d = this.p.cam.getWorldDirection(this.dir), w = this.p.host.duel.world;
    return rayCell(w, c.x, c.y, c.z, d.x, d.y, d.z, 80, (x, y, z) => w.solid(x, y, z));
  }

  // ------------------------------------------------------------------ the camera
  private fly = new THREE.Vector3();
  private flySpeed = 11;
  private kept = { yaw: 0, pitch: 0 };
  private rec: Frame[] | null = null;
  private recT = 0;
  private play = -1;
  /** The camera is outside my head: my own body shows, my hand does not, and my player stands still. */
  outside = false;

  private freecam(on: boolean): void {
    const { cam, input } = this.p;
    if (on) {
      this.fly.copy(cam.position);
      this.kept = { yaw: input.yaw, pitch: input.pitch };
    } else {
      input.yaw = this.kept.yaw;
      input.pitch = this.kept.pitch;
    }
  }
  private scroll(dir: 1 | -1): boolean {
    if (!this.own['freecam']) return false;
    this.flySpeed = Math.max(2, Math.min(60, this.flySpeed * (dir < 0 ? 1.25 : 0.8)));
    this.say(`${Math.round(this.flySpeed)} blocks a second`, 'camera');
    return true;
  }
  get recording(): boolean {
    return !!this.rec;
  }
  get playing(): boolean {
    return this.play >= 0;
  }
  /** Seconds of the recorded move on this map, 0 without one. */
  get pathSeconds(): number {
    return this.rec ? this.rec.length / 20 : path && path.map === this.p.host.duel.map.id ? path.frames.length / 20 : 0;
  }
  record(on: boolean): void {
    if (on) {
      this.play = -1;
      this.rec = [];
      this.recT = 0;
      this.mark(toolInfo('path')!);
    } else if (this.rec) {
      if (this.rec.length > 10) path = { map: this.p.host.duel.map.id, frames: calm(this.rec) };
      this.rec = null;
    }
    this.changed();
  }
  playPath(on: boolean): void {
    this.rec = null;
    this.play = on && this.pathSeconds > 0 ? 0 : -1;
    if (on) this.mark(toolInfo('path')!);
    this.changed();
  }

  /** After the screen put the camera in its place, every frame. */
  camera(dt: number): void {
    const { cam, input, host } = this.p, free = !!this.own['freecam'];
    this.outside = free || this.playing;
    if (this.playing && path) {
      this.play += dt * 20;
      const i = Math.floor(this.play), a = path.frames[i], b = path.frames[i + 1];
      if (!a || !b) {
        this.play = -1;
        this.outside = free;
        this.changed();
      } else {
        const f = this.play - i;
        cam.position.set(a.x + (b.x - a.x) * f, a.y + (b.y - a.y) * f, a.z + (b.z - a.z) * f);
        cam.quaternion.copy(a.q).slerp(b.q, f);
        cam.fov = a.fov + (b.fov - a.fov) * f;
      }
    } else if (free) {
      if (input.locked && !input.typing) {
        const k = dt * this.flySpeed * (input.holds('sprint') ? 2 : 1), [dx, , dz] = lookVector(input.yaw, 0), n = (x: boolean) => (x ? 1 : 0), w = host.duel.world;
        const fw = n(input.holds('forward')) - n(input.holds('back')), st = n(input.holds('left')) - n(input.holds('right'));
        this.fly.x = Math.max(-40, Math.min(w.sx + 40, this.fly.x + (dx * fw + dz * st) * k));
        this.fly.z = Math.max(-40, Math.min(w.sz + 40, this.fly.z + (dz * fw - dx * st) * k));
        this.fly.y = Math.max(-10, Math.min(w.sy + 60, this.fly.y + (n(input.holds('jump')) - n(input.holds('sneak'))) * k));
      }
      cam.position.copy(this.fly);
      cam.quaternion.setFromEuler(new THREE.Euler(-input.pitch * D, Math.PI - input.yaw * D, 0, 'YXZ'));
    }
    const zoom = Number(this.own['zoom'] ?? 1);
    if (zoom > 1 && !this.playing) cam.fov = (2 * Math.atan(Math.tan((cam.fov * D) / 2) / zoom)) / D;
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    if (this.rec) {
      this.recT += dt;
      while (this.recT > 0.05 && this.rec) {
        this.recT -= 0.05;
        this.rec.push({ x: cam.position.x, y: cam.position.y, z: cam.position.z, q: cam.quaternion.clone(), fov: cam.fov });
        if (this.rec.length >= PATH_MAX_S * 20) this.record(false);
      }
    }
    if (!this.p.watching) this.view.drawBody(dt, this.outside);
  }
  /** Everything else that is drawn, once the players are in place. */
  frame(dt: number): void {
    this.view.frame(dt, this.outside);
  }
  get hideHand(): boolean {
    return this.outside || !!this.own['nohand'];
  }

  // ------------------------------------------------------------------ the controls on their way into the duel
  private useWas = false;
  private useT = 0;
  filter(i: DuelInput): DuelInput {
    if (this.outside) return { ...IDLE, yaw: this.own['freecam'] ? this.kept.yaw : i.yaw, pitch: this.own['freecam'] ? this.kept.pitch : i.pitch, slot: i.slot, viewTick: i.viewTick, ahead: i.ahead };
    if (!this.own['build']) return i;
    if (i.attack) this.run('dig');
    // Holding the button places a block every fifth of a second.
    if (i.use && (!this.useWas || ++this.useT % 4 === 0)) this.run('place');
    if (!i.use) this.useT = 0;
    this.useWas = i.use;
    return { ...i, attack: false, attackHeld: false, use: false, target: -1 };
  }
  swung(target: number): void {
    this.view.swung(target);
  }

  // ------------------------------------------------------------------ keys
  /** What a tool's key does: switch it, jump between normal and the last value used, do it, or open its controls. */
  use(t: ToolInfo): void {
    if (!this.available(t)) return this.say(`${t.name}: not here`, 'lock');
    sound.ui('toggle');
    if (t.kind === 'do') {
      this.run(t.id);
      return this.say(t.sided ? `${t.name}: ${this.nameOf(this.target)}` : t.name, t.icon);
    }
    if (t.kind === 'panel') {
      if (!this.p.open()) this.p.toggle();
      return this.opened?.(t.id);
    }
    const on = this.isOn(t), v: Value = on ? this.normal(t) : t.kind === 'switch' ? true : this.used[t.id] ?? t.quick ?? t.choices?.find((c) => c.v !== this.normal(t))?.v ?? this.normal(t);
    this.set(t, v);
    this.say(`${t.name} ${t.kind === 'switch' ? (v ? 'on' : 'off') : toolValue(t, v)}${t.sided && this.target !== 'me' ? `, ${this.nameOf(this.target)}` : ''}`, t.icon);
  }
  /** The menu shows this tool's controls (set by the menu). */
  opened: ((id: string) => void) | null = null;

  /** Why a key cannot be used, or '' when it can. */
  static refuses(code: string): string {
    if (code === 'Escape' || code === 'F5' || code === 'F11' || code === 'F12' || /^(Control|Alt|Meta|OS)/.test(code)) return 'The browser needs that key.';
    const a = Object.entries(settings.s.keys).find(([, c]) => c === code)?.[0];
    return a ? `${keyName(code)} already does something in the game. Pick another key.` : '';
  }
  private key = (e: KeyboardEvent): void => {
    const stop = () => {
      e.preventDefault();
      e.stopImmediatePropagation();
    };
    const t = e.target, writing = t instanceof HTMLTextAreaElement || (t instanceof HTMLInputElement && t.type !== 'range');
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || popup.open || this.p.input.typing) return;
    if (this.p.open() && e.code === 'Escape') {
      stop();
      return this.p.close();
    }
    if (writing) return;
    if (e.code === prefs().key) {
      stop();
      return this.p.toggle();
    }
    const id = Object.entries(prefs().keys).find(([, c]) => c === e.code)?.[0], tool = id && toolInfo(id);
    if (!tool) return;
    stop();
    this.use(tool);
  };

  /** One line in the middle of the screen when a key did something. */
  say(text: string, ico = 'hammer'): void {
    this.sayEl.replaceChildren(ico.startsWith('i:') ? h('img', { class: 'ico s px', src: `/assets/items/${ico.slice(2)}.png`, alt: '' }) : icon(ico, 's'), h('span', null, text));
    this.sayEl.classList.add('on');
    if (this.sayT) clearTimeout(this.sayT);
    this.sayT = setTimeout(() => this.sayEl.classList.remove('on'), 1500);
  }

  dispose(): void {
    document.removeEventListener('keydown', this.key, { capture: true });
    if (this.sayT) clearTimeout(this.sayT);
    this.p.host.onDuel = null;
    this.p.input.onScroll = null;
    this.p.root.classList.remove('modclean');
    engine.forceTime(null);
    this.view.dispose();
    this.sayEl.remove();
    this.listeners.clear();
  }
}

/** A recorded move without the small jerks of the hand: every picture is the middle of its neighbors. */
function calm(f: Frame[]): Frame[] {
  const R = 5;
  return f.map((a, i) => {
    const near = f.slice(Math.max(0, i - R), i + R + 1), mid = (k: 'x' | 'y' | 'z' | 'fov') => near.reduce((s, x) => s + x[k], 0) / near.length;
    const q = a.q.clone();
    near.forEach((x, n) => q.slerp(x.q, 1 / (n + 2)));
    return { x: mid('x'), y: mid('y'), z: mid('z'), fov: mid('fov'), q };
  });
}
