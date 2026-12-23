/**
 * Match controls (sections 4, 10): attack, use or block, F to swap with the off-hand, R for a potion, every key rebindable, mouse look with Minecraft's sensitivity curve, pointer lock
 * with "Click to resume" when it is lost, toggle sprint and sneak, hotbar keys, and the Tab scoreboard.
 * Browser shortcuts are never needed: Esc leaves pointer lock (the browser's own rule) and opens the pause menu.
 */
import { settings, type Action } from '../core/settings.ts';
import type { DuelInput } from '../../../shared/src/sim/duel.ts';

export type LockState = 'locked' | 'unlocked';

export class Input {
  yaw = 0;
  pitch = 0;
  slot = 0;
  /** Codes held right now: keyboard codes and Mouse0..Mouse4. */
  private held = new Set<string>();
  /** Presses since the last tick (a click between two ticks is never lost). */
  private attackPresses = 0;
  /** A right click shorter than one game tick (a slow computer draws few frames) still counts once. */
  private usePresses = 0;
  private swapPresses = 0;
  private potionPresses = 0;
  private sprintOn = true;
  private sneakOn = false;
  private el: HTMLElement | null = null;
  private off: (() => void)[] = [];
  locked = false;
  enabled = true;
  onLock: ((s: LockState) => void) | null = null;
  onScoreboard: ((show: boolean) => void) | null = null;
  /** The emote wheel while its key is held: the mouse points at an emote instead of turning the view. */
  wheel: { x: number; y: number } | null = null;
  /** open: the key went down; release: it came up (pick where the mouse points); pick: a number key chose one;
   *  cancel: the wheel closed without an emote (focus or pointer lock lost). */
  onWheel: ((e: 'open' | 'release' | 'pick' | 'cancel', i?: number) => void) | null = null;
  /** The wheel turned one step (1 down, -1 up). True: something else used it, and the hotbar stays (free camera). */
  onScroll: ((dir: 1 | -1) => boolean) | null = null;
  /** The chat key (Enter) was pressed. */
  onChat: (() => void) | null = null;
  /** The shop key: the BedWars shop, or the kits in Capture the Flag. */
  onShop: (() => void) | null = null;
  /** A panel over the match has the mouse (the shop): it moves this pointer and clicks there, and the view holds still.
   *  Walking still works, and the number keys go to the panel. */
  panel: { move: (dx: number, dy: number) => void; click: (right: boolean) => void; digit: (n: number) => void } | null = null;
  private typed = false;
  /** Writing in the chat: the keys and the mouse belong to the chat line, and the player stands still. */
  get typing(): boolean {
    return this.typed;
  }
  set typing(on: boolean) {
    if (on === this.typed) return;
    this.typed = on;
    this.releaseAll();
    this.clearAttacks();
  }
  /** Mouse moved this frame (for the arm sway). */
  turnX = 0;
  turnY = 0;

  attach(el: HTMLElement): void {
    this.el = el;
    const on = <K extends keyof DocumentEventMap>(t: K, f: (e: DocumentEventMap[K]) => void, opts?: AddEventListenerOptions) => {
      document.addEventListener(t, f as EventListener, opts);
      this.off.push(() => document.removeEventListener(t, f as EventListener, opts));
    };
    on('keydown', (e) => this.key(e, true), { capture: true });
    on('keyup', (e) => this.key(e, false), { capture: true });
    on('mousedown', (e) => this.mouse(e, true));
    on('mouseup', (e) => this.mouse(e, false));
    on('mousemove', (e) => this.move(e));
    on('contextmenu', (e) => {
      if (this.locked) e.preventDefault();
    });
    on('wheel', (e) => {
      if (!this.locked) return;
      e.preventDefault();
      if (this.typed || this.onScroll?.(e.deltaY > 0 ? 1 : -1)) return;
      this.slot = (this.slot + (e.deltaY > 0 ? 1 : 5)) % 6;
    }, { passive: false });
    on('pointerlockchange', () => {
      const now = document.pointerLockElement === this.el;
      if (now === this.locked) return;
      this.locked = now;
      if (!now) this.releaseAll();
      this.onLock?.(now ? 'locked' : 'unlocked');
    });
    on('pointerlockerror', () => this.onLock?.('unlocked'));
    const blur = () => this.releaseAll();
    addEventListener('blur', blur);
    this.off.push(() => removeEventListener('blur', blur));
    this.sprintOn = true;
  }

  detach(): void {
    for (const f of this.off) f();
    this.off = [];
    if (document.pointerLockElement) document.exitPointerLock();
    this.el = null;
    this.locked = false;
  }

  /** Ask for pointer lock (needs a click or key press). Raw mouse input where the browser offers it. */
  lock(): void {
    const el = this.el;
    if (!el || this.locked) return;
    try {
      const p = (el.requestPointerLock as (o?: { unadjustedMovement?: boolean }) => Promise<void> | void)({ unadjustedMovement: true });
      if (p instanceof Promise) p.catch(() => el.requestPointerLock());
    } catch {
      el.requestPointerLock();
    }
  }

  unlock(): void {
    if (document.pointerLockElement) document.exitPointerLock();
  }

  /** Leave pointer lock; if the browser no longer holds it, report that at once. */
  private release(): void {
    if (document.pointerLockElement === this.el) document.exitPointerLock();
    else if (this.locked) {
      this.locked = false;
      this.releaseAll();
      this.onLock?.('unlocked');
    }
  }

  private bound(code: string): Action | null {
    const keys = settings.s.keys;
    for (const a in keys) if (keys[a as Action] === code) return a as Action;
    return null;
  }

  private key(e: KeyboardEvent, down: boolean): void {
    if (!this.locked || !this.enabled || this.typed) return;
    if (e.code === 'Escape') {
      // Normally the browser takes Esc to leave pointer lock and this never runs. If the key does reach the page,
      // leave the lock here so the pause menu still opens.
      if (down) this.release();
      return;
    }
    const digit = /^(?:Digit|Numpad)([1-9])$/.exec(e.code);
    if (this.panel && digit) {
      e.preventDefault();
      if (down && !e.repeat) this.panel.digit(Number(digit[1]));
      return;
    }
    const a = this.bound(e.code);
    // Keep the page from scrolling or moving focus while playing.
    if (a || e.code === 'Tab' || e.code === 'Space') e.preventDefault();
    if (!a) return;
    this.press(a, e.code, down, e.repeat);
  }

  private mouse(e: MouseEvent, down: boolean): void {
    if (!this.locked || !this.enabled) return;
    if (this.typed) {
      // A click must not take the keyboard away from the chat line.
      e.preventDefault();
      return;
    }
    if (this.panel) {
      e.preventDefault();
      this.held.delete(`Mouse${e.button}`);
      if (down) this.panel.click(e.button === 2);
      return;
    }
    const code = `Mouse${e.button}`;
    const a = this.bound(code);
    if (a) {
      e.preventDefault();
      this.press(a, code, down, false);
    }
  }

  private press(a: Action, code: string, down: boolean, repeat: boolean): void {
    if (down) this.held.add(code);
    else this.held.delete(code);
    if (!down || repeat) {
      if (a === 'scoreboard' && !down) this.onScoreboard?.(false);
      if (a === 'emote' && !down && this.wheel) {
        this.onWheel?.('release');
        this.wheel = null;
      }
      return;
    }
    if (this.wheel && a.startsWith('slot')) {
      // While the wheel is open, 1 to 4 pick an emote (the hotbar stays as it was).
      const n = Number(a.slice(4));
      if (n <= 4) {
        this.onWheel?.('pick', n - 1);
        this.wheel = null;
      }
      return;
    }
    if (a === 'attack') this.attackPresses++;
    else if (a === 'use' || a === 'useAlt') this.usePresses++;
    else if (a === 'swap') this.swapPresses++;
    else if (a === 'potion') this.potionPresses++;
    else if (a.startsWith('slot')) this.slot = Number(a.slice(4)) - 1;
    else if (a === 'sprint' && settings.s.toggleSprint) this.sprintOn = !this.sprintOn;
    else if (a === 'sneak' && settings.s.toggleSneak) this.sneakOn = !this.sneakOn;
    else if (a === 'scoreboard') this.onScoreboard?.(true);
    else if (a === 'chat') this.onChat?.();
    else if (a === 'shop') this.onShop?.();
    else if (a === 'emote' && this.onWheel) {
      this.wheel = { x: 0, y: 0 };
      this.onWheel('open');
    }
  }

  private releaseAll(): void {
    this.held.clear();
    this.onScoreboard?.(false);
    if (this.wheel) {
      this.wheel = null;
      this.onWheel?.('cancel');
    }
  }

  /** Minecraft's mouse curve: f = s x 0.6 + 0.2, turn = dx x f^3 x 8 x 0.15 degrees. Our 100% is Minecraft's 50%. */
  private move(e: MouseEvent): void {
    if (!this.locked || !this.enabled || this.typed) return;
    const s = settings.s.sens * 0.5;
    const f = s * 0.6 + 0.2;
    const k = f * f * f * 8 * 0.15;
    // Some browsers report one huge jump right after locking; ignore it.
    if (Math.abs(e.movementX) > 600 || Math.abs(e.movementY) > 600) return;
    if (this.panel) return this.panel.move(e.movementX, e.movementY);
    if (this.wheel) {
      // Point at an emote: the view holds still while the wheel is open.
      const w = this.wheel;
      w.x += e.movementX;
      w.y += e.movementY;
      const r = Math.hypot(w.x, w.y);
      if (r > 120) {
        w.x *= 120 / r;
        w.y *= 120 / r;
      }
      return;
    }
    const dx = e.movementX * k, dy = e.movementY * k * (settings.s.invertY ? -1 : 1);
    this.yaw += dx;
    this.pitch = Math.max(-90, Math.min(90, this.pitch + dy));
    this.turnX += dx;
    this.turnY += dy;
  }

  /** Is this action's key held right now (flying while watching). */
  holds(a: Action): boolean {
    return this.down(a);
  }

  private down(a: Action): boolean {
    const c = settings.s.keys[a];
    return !!c && this.held.has(c);
  }

  /** Read the controls for one tick. `canHoldAttack` is true only in bot duels and training (section 10). */
  sample(canHoldAttack: boolean, charged: boolean): Omit<DuelInput, 'target' | 'viewTick'> {
    const s = settings.s;
    const f = (this.down('forward') ? 1 : 0) - (this.down('back') ? 1 : 0);
    const st = (this.down('left') ? 1 : 0) - (this.down('right') ? 1 : 0);
    let attack = this.attackPresses > 0;
    if (this.attackPresses > 0) this.attackPresses--;
    const swap = this.swapPresses > 0;
    if (this.swapPresses > 0) this.swapPresses--;
    const potion = this.potionPresses > 0;
    if (this.potionPresses > 0) this.potionPresses--;
    const tapped = this.usePresses > 0;
    if (this.usePresses > 0) this.usePresses--;
    if (!attack && canHoldAttack && s.holdAttack && charged && this.down('attack')) attack = true;
    const sneak = s.toggleSneak ? this.sneakOn : this.down('sneak');
    const sprintKey = s.toggleSprint ? this.sprintOn && f > 0 : this.down('sprint');
    // Keep yaw in a small range so float precision never drifts.
    if (this.yaw > 3600 || this.yaw < -3600) this.yaw %= 360;
    return {
      forward: this.enabled ? f : 0, strafe: this.enabled ? st : 0, jump: this.enabled && this.down('jump'),
      sneak: this.enabled && sneak, sprintKey: this.enabled && sprintKey, yaw: this.yaw, pitch: this.pitch, slot: this.slot,
      attack: this.enabled && attack, attackHeld: this.enabled && this.down('attack'),
      use: this.enabled && (tapped || this.down('use') || this.down('useAlt')), swap: this.enabled && swap, potion: this.enabled && potion,
      ...(this.enabled && this.down('bridge') ? { bridge: true } : {}),
    };
  }

  /** True while the player holds any movement key (the client sends fewer messages while standing still). */
  get moving(): boolean {
    return this.down('forward') || this.down('back') || this.down('left') || this.down('right') || this.down('jump');
  }

  clearAttacks(): void {
    this.attackPresses = 0;
    this.usePresses = 0;
    this.swapPresses = 0;
    this.potionPresses = 0;
  }
}
