/**
 * The camera behind a player: for people watching a match (sections 19 and 28), and for whoever is knocked out and follows
 * a team mate (section 13). It turns a little after the player, so fast mouse movements do not shake the picture, and
 * never goes into a wall. Moving the mouse looks round them.
 */
import type * as THREE from 'three';
import { Euler } from 'three';
import type { Pose } from './hosts.ts';
import type { World } from '../../../shared/src/world/world.ts';
import { lookVector } from '../../../shared/src/sim/physics.ts';
import { rayBlock } from '../../../shared/src/sim/ray.ts';

const D = Math.PI / 180, e = new Euler(0, 0, 0, 'YXZ');

export class Chase {
  private yaw: number | null = null;
  /** Someone else is followed now: start straight behind them. */
  reset(): void {
    this.yaw = null;
  }
  place(cam: THREE.PerspectiveCamera, world: World, v: Pose, mouse: { yaw: number; pitch: number }, dt: number): void {
    if (this.yaw === null) this.yaw = v.yaw;
    this.yaw += (((v.yaw - this.yaw + 540) % 360 + 360) % 360 - 180) * (1 - Math.exp(-dt * 7));
    mouse.pitch = Math.max(-51, Math.min(64, mouse.pitch));
    const yaw = this.yaw + mouse.yaw, pitch = Math.max(-35, Math.min(80, 16 + v.pitch * 0.25 + mouse.pitch));
    const [dx, dy, dz] = lookVector(yaw, pitch), x = v.x, y = v.y + (v.alive ? 1.75 : 0.9), z = v.z;
    const r = Math.max(0.6, Math.min(4.3, rayBlock(world, x, y, z, -dx, -dy, -dz, 4.6) - 0.3));
    cam.position.set(x - dx * r, y - dy * r, z - dz * r);
    cam.quaternion.setFromEuler(e.set(-pitch * D, Math.PI - yaw * D, 0, 'YXZ'));
  }
}
