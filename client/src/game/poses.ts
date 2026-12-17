/**
 * Victory poses and emotes (spec sections 21 and 22) as changes to the model's joint angles, in Minecraft's
 * HumanoidModel frame (x < 0 swings a limb forward and up; on the right arm z > 0 moves it out to the side and
 * y < 0 turns it in toward the chest). They blend in over 150 ms, quick and precise rather than bouncy (section 23).
 * Drawing only: the simulation never sees a pose.
 */
type Ang = [number, number, number];

export const POSE_SECONDS = 2.2;
export const EMOTE_SECONDS = 2.4;

/** Change the angles for pose or emote `id`, `t` seconds in. Returns how far to lower the whole model (pixels). */
export function applyAct(A: Record<string, Ang>, P: Record<string, Ang>, id: string, t: number): number {
  const e = Math.min(1, t / 0.15);
  const ease = 1 - (1 - e) * (1 - e);
  const set = (part: string, x: number | null, y: number | null, z: number | null) => {
    const a = A[part]!;
    if (x !== null) a[0] += (x - a[0]) * ease;
    if (y !== null) a[1] += (y - a[1]) * ease;
    if (z !== null) a[2] += (z - a[2]) * ease;
  };
  const s = Math.sin;
  let lower = 0;
  switch (id) {
    // ---- victory poses (held)
    case 'salute':
      set('rarm', -2.45, -0.75, 0.55);
      set('larm', 0.05, 0, -0.08);
      set('head', -0.08, null, null);
      break;
    case 'raise':
      set('rarm', -2.95, -0.1, 0.18);
      set('larm', 0.1, 0, -0.12);
      set('head', -0.25, null, null);
      break;
    case 'flex':
      set('rarm', -0.25, 0, 1.35);
      set('larm', -0.25, 0, -1.35);
      set('head', -0.05, null, null);
      break;
    case 'bow':
      set('body', 0.55, 0, 0);
      set('head', 0.55, 0, 0);
      set('rarm', 0.35, 0, 0.05);
      set('larm', 0.35, 0, -0.05);
      P['head']![2] = -3.2 * ease;
      P['head']![1] = 1.4 * ease;
      P['rarm']![2] = -2.4 * ease;
      P['larm']![2] = -2.4 * ease;
      P['rarm']![1] = 2 + 1.2 * ease;
      P['larm']![1] = 2 + 1.2 * ease;
      break;
    case 'lean':
      set('body', -0.12, 0, 0);
      set('head', -0.45, null, null);
      set('rarm', 0.5, 0, 0.25);
      set('larm', 0.5, 0, -0.25);
      break;
    case 'kneel':
      set('rleg', -1.5, 0.15, 0);
      set('lleg', 0.05, 0, 0);
      set('rarm', -0.9, -0.25, 0.1);
      set('larm', 0.1, 0, -0.1);
      set('head', 0.15, null, null);
      lower = 5 * ease;
      break;
    // ---- emotes (moving)
    case 'wave':
      set('rarm', -2.7, -0.1, 0.25 + s(t * 11) * 0.38);
      break;
    case 'clap': {
      const c = (s(t * 13) + 1) / 2;
      set('rarm', -1.15, -0.35 - c * 0.45, 0);
      set('larm', -1.15, 0.35 + c * 0.45, 0);
      break;
    }
    case 'nod':
      set('head', 0.05 + s(t * 9) * 0.3, null, null);
      break;
    case 'shrug':
      set('rarm', -0.55, 0.1, 0.55);
      set('larm', -0.55, -0.1, -0.55);
      set('head', 0.1, null, 0.18);
      P['rarm']![1] = 2 - 1 * ease;
      P['larm']![1] = 2 - 1 * ease;
      break;
    case 'point':
      set('rarm', -1.55 + s(t * 4) * 0.04, -0.12, 0);
      set('head', 0, null, null);
      break;
    case 'cheer':
      set('rarm', -2.85, 0, 0.45 + s(t * 10) * 0.1);
      set('larm', -2.85, 0, -0.45 - s(t * 10) * 0.1);
      lower = -Math.max(0, s(t * 10)) * 1.6;
      break;
    case 'think':
      set('rarm', -2.05, -0.95, 0.1);
      set('larm', -0.6, 0.55, 0);
      set('head', 0.22, null, 0.1);
      break;
    case 'dance': {
      const b = s(t * 8);
      set('rarm', -1.6 - b * 1, 0, 0.6);
      set('larm', -1.6 + b * 1, 0, -0.6);
      set('body', 0, b * 0.25, 0);
      set('rleg', b * 0.35, 0, 0);
      set('lleg', -b * 0.35, 0, 0);
      lower = Math.abs(b) * 0.8;
      break;
    }
    default:
      break;
  }
  return lower;
}
