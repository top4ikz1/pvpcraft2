/**
 * Minecraft Java movement for one player, one tick at a time (spec section 5).
 * Follows LivingEntity.aiStep / travel / Entity.move: input impulse, sprint and double-tap rules, jump, friction,
 * gravity, axis-by-axis block collision with step-up, edge sneaking, fall damage.
 */
import { armorOf, type ArmorCode } from '../config/armor.ts';
import { BODY, MOVE, WEB } from '../config/game.ts';
import { Block, frictionOf, type World } from '../world/world.ts';

export interface Box {
  x0: number; y0: number; z0: number;
  x1: number; y1: number; z1: number;
}

export interface MoveInput {
  forward: number; // -1, 0, 1 (W = 1)
  strafe: number; // -1, 0, 1 (A = 1, Minecraft's left impulse)
  jump: boolean;
  sneak: boolean;
  sprintKey: boolean; // held sprint key or toggle sprint
  yaw: number; // degrees, 0 faces +z
  pitch: number; // degrees, positive looks down
}

export interface Mover {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  yaw: number; pitch: number;
  onGround: boolean;
  sneaking: boolean;
  sprinting: boolean;
  hCollision: boolean;
  fallDistance: number;
  jumpDelay: number;
  sprintTrigger: number;
  prevForward: boolean;
  armor: ArmorCode;
  /** 0 dry, 1 in water, 2 in lava (Entity.updateInWaterState). */
  fluid: number;
  /** Where the last wind burst launched this player from: falls count only below it (NaN = none). */
  impulseY: number;
}

/** What else changes movement this tick: using an item (x0.2) or being off balance after a missed smash. */
export interface MoveMods {
  inputMul: number;
  /** Custom rules and the owner's tools (sim/mods.ts); 1 each in a normal duel. */
  speed?: number;
  jump?: number;
  gravity?: number;
  /** Never off an edge, as when sneaking, but at a walk (the bridging button). */
  edge?: boolean;
}
const NO_MODS: MoveMods = { inputMul: 1 };

/**
 * How deep a body may be in a block and still only touch it. The network sends positions as 32-bit numbers: 22.7 comes
 * back as 22.70000076, a hair inside the wall at 23. With Minecraft's 1e-7 that wall no longer stopped the player, who
 * walked into it on their own screen until the next answer pulled them back, many times a second (owner, 2026-12-22).
 * The rounding is at most 0.0000076 on maps up to 256 blocks wide.
 */
const EPS = 1e-5;
const D2R = Math.PI / 180;

export function height(m: Pick<Mover, 'sneaking'>): number {
  return m.sneaking ? BODY.sneakHeight : BODY.height;
}
export function eyeHeight(m: Pick<Mover, 'sneaking'>): number {
  return m.sneaking ? BODY.sneakEye : BODY.eye;
}

export function boxAt(x: number, y: number, z: number, h: number): Box {
  const r = BODY.width / 2;
  return { x0: x - r, y0: y, z0: z - r, x1: x + r, y1: y + h, z1: z + r };
}

function offset(b: Box, dx: number, dy: number, dz: number): Box {
  return { x0: b.x0 + dx, y0: b.y0 + dy, z0: b.z0 + dz, x1: b.x1 + dx, y1: b.y1 + dy, z1: b.z1 + dz };
}

/** Solid block boxes that could touch `b` moved by (dx, dy, dz). */
function blockBoxes(w: World, b: Box, dx: number, dy: number, dz: number): Box[] {
  const out: Box[] = [];
  const x0 = Math.floor(Math.min(b.x0, b.x0 + dx) - EPS), x1 = Math.floor(Math.max(b.x1, b.x1 + dx) + EPS);
  const y0 = Math.floor(Math.min(b.y0, b.y0 + dy) - EPS) - 1, y1 = Math.floor(Math.max(b.y1, b.y1 + dy) + EPS);
  const z0 = Math.floor(Math.min(b.z0, b.z0 + dz) - EPS), z1 = Math.floor(Math.max(b.z1, b.z1 + dz) + EPS);
  for (let y = y0; y <= y1; y++)
    for (let z = z0; z <= z1; z++)
      for (let x = x0; x <= x1; x++) if (w.solid(x, y, z)) out.push({ x0: x, y0: y, z0: z, x1: x + 1, y1: y + 1, z1: z + 1 });
  return out;
}

function clipY(boxes: Box[], b: Box, d: number): number {
  for (const o of boxes) {
    if (b.x1 <= o.x0 + EPS || b.x0 >= o.x1 - EPS || b.z1 <= o.z0 + EPS || b.z0 >= o.z1 - EPS) continue;
    if (d > 0 && b.y1 <= o.y0 + EPS) d = Math.min(d, o.y0 - b.y1);
    else if (d < 0 && b.y0 >= o.y1 - EPS) d = Math.max(d, o.y1 - b.y0);
  }
  return d;
}
function clipX(boxes: Box[], b: Box, d: number): number {
  for (const o of boxes) {
    if (b.y1 <= o.y0 + EPS || b.y0 >= o.y1 - EPS || b.z1 <= o.z0 + EPS || b.z0 >= o.z1 - EPS) continue;
    if (d > 0 && b.x1 <= o.x0 + EPS) d = Math.min(d, o.x0 - b.x1);
    else if (d < 0 && b.x0 >= o.x1 - EPS) d = Math.max(d, o.x1 - b.x0);
  }
  return d;
}
function clipZ(boxes: Box[], b: Box, d: number): number {
  for (const o of boxes) {
    if (b.y1 <= o.y0 + EPS || b.y0 >= o.y1 - EPS || b.x1 <= o.x0 + EPS || b.x0 >= o.x1 - EPS) continue;
    if (d > 0 && b.z1 <= o.z0 + EPS) d = Math.min(d, o.z0 - b.z1);
    else if (d < 0 && b.z0 >= o.z1 - EPS) d = Math.max(d, o.z1 - b.z0);
  }
  return d;
}

/** Entity.collideBoundingBox: y first, then the larger horizontal axis... Minecraft order: Y, then X/Z by size. */
function collideAxes(boxes: Box[], b: Box, dx: number, dy: number, dz: number): [number, number, number] {
  dy = clipY(boxes, b, dy);
  let c = offset(b, 0, dy, 0);
  if (Math.abs(dx) < Math.abs(dz)) {
    dz = clipZ(boxes, c, dz);
    c = offset(c, 0, 0, dz);
    dx = clipX(boxes, c, dx);
  } else {
    dx = clipX(boxes, c, dx);
    c = offset(c, dx, 0, 0);
    dz = clipZ(boxes, c, dz);
  }
  return [dx, dy, dz];
}

export function noCollision(w: World, b: Box): boolean {
  const x0 = Math.floor(b.x0 + EPS), x1 = Math.floor(b.x1 - EPS);
  const y0 = Math.floor(b.y0 + EPS), y1 = Math.floor(b.y1 - EPS);
  const z0 = Math.floor(b.z0 + EPS), z1 = Math.floor(b.z1 - EPS);
  for (let y = y0; y <= y1; y++)
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) if (w.solid(x, y, z)) return false;
  return true;
}

/** Fluid height inside a cell, 0..1 (Minecraft: amount / 9; falling water fills the cell). */
function fluidHeight(w: World, x: number, y: number, z: number): { kind: number; h: number } {
  const b = w.get(x, y, z);
  if (b === Block.Lava) return { kind: 2, h: 8 / 9 };
  if (b !== Block.Water) return { kind: 0, h: 0 };
  const lvl = w.waterAt(x, y, z);
  return { kind: 1, h: lvl >= 9 ? 1 : lvl / 9 };
}

/** Which fluid the body touches (box shrunk by 0.001, as Minecraft does): 0 none, 1 water, 2 lava. */
export function fluidAt(w: World, m: Pick<Mover, 'x' | 'y' | 'z' | 'sneaking'>): number {
  const b = boxAt(m.x, m.y, m.z, height(m));
  const e = 0.001;
  let out = 0;
  for (let y = Math.floor(b.y0 + e); y <= Math.floor(b.y1 - e); y++)
    for (let z = Math.floor(b.z0 + e); z <= Math.floor(b.z1 - e); z++)
      for (let x = Math.floor(b.x0 + e); x <= Math.floor(b.x1 - e); x++) {
        const f = fluidHeight(w, x, y, z);
        if (f.kind && y + f.h > b.y0 + e) out = Math.max(out, f.kind);
      }
  return out;
}

/** Does the body touch a cobweb? */
export function inWeb(w: World, m: Pick<Mover, 'x' | 'y' | 'z' | 'sneaking'>): boolean {
  const b = boxAt(m.x, m.y, m.z, height(m)), e = 0.001;
  for (let y = Math.floor(b.y0 + e); y <= Math.floor(b.y1 - e); y++)
    for (let z = Math.floor(b.z0 + e); z <= Math.floor(b.z1 - e); z++)
      for (let x = Math.floor(b.x0 + e); x <= Math.floor(b.x1 - e); x++) if (w.get(x, y, z) === Block.Web) return true;
  return false;
}

/** Entity.move with step-up and sneak edge back-off. Returns the movement actually made. */
export function moveWithCollision(w: World, m: Mover, dx: number, dy: number, dz: number, edge = m.sneaking): [number, number, number] {
  const h = height(m);
  const b = boxAt(m.x, m.y, m.z, h);
  // Edge sneaking (Player.maybeBackOffFromEdge): never walk off a ledge while sneaking on the ground.
  if (edge && m.onGround && dy <= 0) {
    const step = MOVE.sneakEdgeStep, down = -BODY.stepHeight;
    const shrink = (v: number) => (Math.abs(v) < step ? 0 : v - Math.sign(v) * step);
    while (dx !== 0 && noCollision(w, offset(b, dx, down, 0))) dx = shrink(dx);
    while (dz !== 0 && noCollision(w, offset(b, 0, down, dz))) dz = shrink(dz);
    while (dx !== 0 && dz !== 0 && noCollision(w, offset(b, dx, down, dz))) {
      dx = shrink(dx);
      dz = shrink(dz);
    }
  }
  const boxes = blockBoxes(w, b, dx, dy, dz + 0);
  let [mx, my, mz] = collideAxes(boxes, b, dx, dy, dz);
  const hitGround = dy !== my && dy < 0;
  if ((m.onGround || hitGround) && (mx !== dx || mz !== dz)) {
    // Step up to 0.6 blocks (Entity.collide stepping).
    const up = BODY.stepHeight;
    const sboxes = blockBoxes(w, b, dx, up, dz);
    const sy = clipY(sboxes, b, up);
    let s = offset(b, 0, sy, 0);
    let sx: number, sz: number;
    if (Math.abs(dx) < Math.abs(dz)) {
      sz = clipZ(sboxes, s, dz); s = offset(s, 0, 0, sz);
      sx = clipX(sboxes, s, dx); s = offset(s, sx, 0, 0);
    } else {
      sx = clipX(sboxes, s, dx); s = offset(s, sx, 0, 0);
      sz = clipZ(sboxes, s, dz); s = offset(s, 0, 0, sz);
    }
    const down = clipY(sboxes, s, -sy + Math.min(dy, 0));
    if (sx * sx + sz * sz > mx * mx + mz * mz + 1e-7) {
      mx = sx;
      mz = sz;
      my = sy + down;
    }
  }
  m.x += mx;
  m.y += my;
  m.z += mz;
  return [mx, my, mz];
}

export interface StepResult {
  fallDamage: number;
  jumped: boolean;
  /** Landed in water this tick (any fall is forgiven). */
  splashed: boolean;
  /** A jump pad or wind spot threw them off (control.ts). */
  launched?: boolean;
}

/** Fall damage for a fall of `dist` blocks (current Java: floor(dist - 3), docs/stage3/COMBAT.md). */
export function fallDamageFor(dist: number): number {
  return Math.max(0, Math.floor(dist + 1e-6 - 3));
}

/**
 * One tick of player movement. `locked` freezes movement input (round countdown) but keeps physics running.
 * Returns fall damage to apply this tick.
 */
export function stepMovement(w: World, m: Mover, inp: MoveInput, locked: boolean, mods: MoveMods = NO_MODS): StepResult {
  m.yaw = inp.yaw;
  m.pitch = Math.max(-90, Math.min(90, inp.pitch));
  // Small velocities snap to zero (LivingEntity.aiStep).
  if (Math.abs(m.vx) < MOVE.tinyVelocity) m.vx = 0;
  if (Math.abs(m.vy) < MOVE.tinyVelocity) m.vy = 0;
  if (Math.abs(m.vz) < MOVE.tinyVelocity) m.vz = 0;

  // Sneaking: standing up needs head room.
  const wantSneak = !locked && inp.sneak;
  if (!wantSneak && m.sneaking) {
    if (noCollision(w, boxAt(m.x, m.y, m.z, BODY.height))) m.sneaking = false;
  } else m.sneaking = wantSneak;

  const fwdKey = locked ? 0 : inp.forward;
  const strKey = locked ? 0 : inp.strafe;
  let f = fwdKey * MOVE.inputScale;
  let s = strKey * MOVE.inputScale;
  if (m.sneaking) {
    f *= MOVE.sneakMul;
    s *= MOVE.sneakMul;
  }
  // Using an item (LocalPlayer.aiStep): input x 0.2 and the double-tap timer resets. A missed smash works the same way.
  if (mods.inputMul < 1) {
    f *= mods.inputMul;
    s *= mods.inputMul;
    m.sprintTrigger = 0;
  }

  // Sprint (LocalPlayer.aiStep): double-tap W within 7 ticks, or the sprint key; stops without forward input,
  // while sneaking, or on hitting a wall.
  const hasForward = f >= MOVE.sprintImpulse; // hasEnoughImpulseToStartSprinting
  const canSprint = hasForward && !m.sneaking && !locked;
  if (m.sprintTrigger > 0) m.sprintTrigger--;
  if (!m.sprinting && canSprint && (m.onGround || m.fluid === 1) && !m.prevForward && !m.hCollision) {
    if (m.sprintTrigger > 0 || inp.sprintKey) m.sprinting = true;
    else m.sprintTrigger = MOVE.doubleTapTicks;
  }
  if (!m.sprinting && canSprint && inp.sprintKey && !m.hCollision) m.sprinting = true;
  if (m.sprinting && (!hasForward || m.sneaking || m.hCollision)) m.sprinting = false;
  m.prevForward = hasForward;

  // Jump (LivingEntity.jumpFromGround); holding Space jumps again after 10 ticks. In water or lava Space swims up.
  let jumped = false;
  if (m.jumpDelay > 0) m.jumpDelay--;
  if (inp.jump && !locked) {
    if (m.fluid) {
      m.vy += MOVE.fluidSwimUp;
    } else if (m.onGround && m.jumpDelay === 0) {
      m.vy = MOVE.jumpVelocity * (mods.jump ?? 1);
      if (m.sprinting) {
        const r = m.yaw * D2R;
        m.vx -= Math.sin(r) * MOVE.sprintJumpBoost;
        m.vz += Math.cos(r) * MOVE.sprintJumpBoost;
      }
      m.jumpDelay = MOVE.jumpDelayTicks;
      jumped = true;
    }
  } else m.jumpDelay = 0;

  // travel(): friction and acceleration use the ground state from before this move.
  const fluid = m.fluid;
  const below = w.get(Math.floor(m.x), Math.floor(m.y - 0.5000001), Math.floor(m.z));
  const bf = frictionOf(below);
  const slip = m.onGround ? bf * MOVE.airFriction : MOVE.airFriction;
  const moveSpeed = MOVE.walkSpeed * (m.sprinting ? MOVE.sprintMul : 1);
  // getFrictionInfluencedSpeed uses the block's own friction (0.6, ice 0.98), not the damping factor.
  const speed = fluid ? MOVE.fluidAccel : m.onGround ? moveSpeed * (0.21600002 / (bf * bf * bf)) : m.sprinting ? MOVE.airAccelSprint : MOVE.airAccel;
  const len2 = f * f + s * s;
  if (len2 >= 1e-7) {
    let ix = s, iz = f;
    if (len2 > 1) {
      const l = Math.sqrt(len2);
      ix /= l;
      iz /= l;
    }
    ix *= speed * (mods.speed ?? 1);
    iz *= speed * (mods.speed ?? 1);
    const r = m.yaw * D2R;
    const sn = Math.sin(r), cs = Math.cos(r);
    m.vx += ix * cs - iz * sn;
    m.vz += iz * cs + ix * sn;
  }

  const y0 = m.y;
  // In a cobweb (makeStuckInBlock): this step is a fraction of itself, and nothing of it is left for the next.
  const stuck = inWeb(w, m);
  if (stuck) Object.assign(m, { vx: m.vx * WEB.side, vy: m.vy * WEB.fall, vz: m.vz * WEB.side, fallDistance: 0 });
  const [mx, my, mz] = moveWithCollision(w, m, m.vx, m.vy, m.vz, m.sneaking || !!mods.edge);
  // Entity.move compares with Mth.equal (1e-5): sliding along a wall is not running into it.
  const hx = Math.abs(mx - m.vx) >= EPS, hz = Math.abs(mz - m.vz) >= EPS;
  m.hCollision = hx || hz;
  const landed = Math.abs(my - m.vy) > 1e-9 && m.vy < 0;
  m.onGround = landed;

  // Fluids (Entity.updateInWaterState): water forgives any fall; lava halves it.
  m.fluid = fluidAt(w, m);
  let splashed = false;
  if (m.fluid === 1) {
    if (m.fallDistance > 0) splashed = true;
    m.fallDistance = 0;
    m.impulseY = NaN;
  } else if (m.fluid === 2) m.fallDistance *= 0.5;

  let fallDamage = 0;
  // The fall is the whole change in height, the landing tick included (W-Damage: "based on the change in an entity's
  // Y coordinate"), so a 4-block drop does 1 and a 5-block drop 2.
  if (my < 0 && m.fluid !== 1) m.fallDistance -= my;
  if (m.onGround) {
    if (m.fallDistance > 0) {
      // After a wind burst only the part of the fall below the burst counts (Player.causeFallDamage).
      const dist = Number.isNaN(m.impulseY) ? m.fallDistance : Math.min(m.fallDistance, m.impulseY - m.y);
      fallDamage = dist > 0 ? fallDamageFor(dist) : 0;
      m.fallDistance = 0;
    }
    m.impulseY = NaN;
  }

  if (hx || stuck) m.vx = 0;
  if (hz || stuck) m.vz = 0;
  if (Math.abs(my - m.vy) > 1e-9 || stuck) m.vy = 0;
  if (stuck) m.fallDistance = 0;

  if (fluid) {
    // Swimming (1.9 EntityLivingBase): drag on every axis, slow sinking, and a hop out at a wall.
    const drag = fluid === 2 ? MOVE.lavaDrag : MOVE.waterDrag;
    m.vx *= drag;
    m.vz *= drag;
    m.vy = m.vy * (fluid === 2 ? MOVE.lavaDrag : 0.8) - MOVE.fluidGravity;
    if (m.hCollision && noCollision(w, boxAt(m.x, y0 + 0.6 + m.vy, m.z, height(m)))) m.vy = 0.3;
  } else {
    m.vy = (m.vy - MOVE.gravity * (mods.gravity ?? 1)) * MOVE.verticalDrag;
    m.vx *= slip;
    m.vz *= slip;
  }
  return { fallDamage, jumped, splashed };
}

/** LivingEntity.knockback: halve velocity, push away along (x, z), pop up when on the ground. */
export function knockback(m: Mover, strength: number, x: number, z: number): void {
  strength *= 1 - armorOf(m.armor).kb;
  if (strength <= 0) return;
  let l = Math.hypot(x, z);
  if (l < 1e-4) {
    x = 0.01;
    z = 0;
    l = 0.01;
  }
  const dx = (x / l) * strength, dz = (z / l) * strength;
  m.vx = m.vx / 2 - dx;
  m.vz = m.vz / 2 - dz;
  if (m.onGround) m.vy = Math.min(0.4, m.vy / 2 + strength);
}

/** Unit look vector for yaw/pitch in degrees (Minecraft convention). */
export function lookVector(yaw: number, pitch: number): [number, number, number] {
  const y = yaw * D2R, p = pitch * D2R;
  return [-Math.sin(y) * Math.cos(p), -Math.sin(p), Math.cos(y) * Math.cos(p)];
}
