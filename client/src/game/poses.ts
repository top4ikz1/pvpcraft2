/**
 * Victory poses and emotes (spec sections 21 and 22) as changes to the model's joint angles, in Minecraft's
 * HumanoidModel frame (x < 0 swings a limb forward and up; on the right arm z > 0 moves it out to the side and
 * y < 0 turns it in toward the chest). They blend in over 150 ms, quick and precise rather than bouncy (section 23).
 * Drawing only: the simulation never sees a pose.
 */
type Ang = [number, number, number];

export const POSE_SECONDS = 2.2;
export const EMOTE_SECONDS = 2.4;
/** The moment (seconds) an emote reads best in a still picture, where the middle of it does not. */
export const SHOT_AT: Record<string, number> = { no: 0.17, jacks: 0.36, flap: 0.3, come: 0.5, laugh: 0.5, robot: 0.6, yawn: 0.8, swim: 0.5, drums: 0.42, hop: 0.26, swing: 0.55 };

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
    case 'arms':
      set('rarm', -1.05, -0.9, 0);
      set('larm', -1.25, 0.85, 0);
      set('head', -0.05, null, null);
      break;
    case 'sky': // the free hand points up
      set('larm', -3.05, 0, 0.06);
      set('rarm', 0.1, 0, 0.12);
      set('head', -0.4, null, null);
      break;
    case 'hero':
      set('rarm', 0.18, 0.2, 0.5);
      set('larm', 0.18, -0.2, -0.5);
      set('rleg', 0, 0, 0.16);
      set('lleg', 0, 0, -0.16);
      set('head', -0.15, null, null);
      break;
    case 'guard':
      set('body', 0, 0.35, 0);
      set('rarm', -1.35, -0.35, 0.05);
      set('larm', -0.95, 0.5, 0);
      set('rleg', 0.38, 0, 0.05);
      set('lleg', -0.38, 0, -0.05);
      break;
    case 'stretch':
      set('rarm', -2.9 + s(t * 1.6) * 0.06, 0, 0.36);
      set('larm', -2.9 + s(t * 1.6) * 0.06, 0, -0.36);
      set('head', -0.42, null, null);
      break;
    case 'welcome':
      set('rarm', -0.85, 0.6, 0.55);
      set('larm', -0.85, -0.6, -0.55);
      set('head', -0.2, null, null);
      break;
    case 'sit':
      set('rleg', -1.48, 0.2, 0);
      set('lleg', -1.48, -0.2, 0);
      set('rarm', 0.45, 0, 0.22);
      set('larm', 0.45, 0, -0.22);
      lower = 10 * ease;
      break;
    case 'dab':
      set('rarm', -1.95, -0.95, 0.2);
      set('larm', -0.25, 0, -2.15);
      set('head', 0.5, -0.45, 0);
      break;
    case 'nap': // sitting, the head on the chest, breathing slowly
      set('rleg', -1.48, 0.12, 0);
      set('lleg', -1.48, -0.12, 0);
      set('rarm', -0.55, -0.55, 0);
      set('larm', -0.55, 0.55, 0);
      set('head', 0.55 + s(t * 2) * 0.05, null, 0.12);
      lower = 10 * ease;
      break;
    case 'zen':
      set('rleg', -1.35, 0.95, 0);
      set('lleg', -1.35, -0.95, 0);
      set('rarm', -0.75, 0.35, 0.35);
      set('larm', -0.75, -0.35, -0.35);
      set('head', 0.05, null, null);
      lower = (9 - 1.2 * (1 + s(t * 2.2)) / 2) * ease;
      break;
    case 'archer': // the bow arm out, the other hand drawn back to the cheek
      set('body', 0, 0.75, 0);
      set('larm', -1.6, 0.25, 0);
      set('rarm', -1.65, -0.95, 0.2);
      set('rleg', 0.2, 0, 0.18);
      set('lleg', -0.2, 0, -0.18);
      break;
    case 'victor':
      set('rarm', -2.75, 0, 0.55);
      set('larm', -2.75, 0, -0.55);
      set('rleg', 0, 0, 0.14);
      set('lleg', 0, 0, -0.14);
      set('head', -0.3, null, null);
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
    case 'no':
      A['head']![1] += s(t * 9) * 0.5 * ease;
      break;
    case 'facepalm':
      set('rarm', -2.2, -0.6, 0.05);
      set('head', 0.5, null, null);
      A['head']![1] += s(t * 5) * 0.14 * ease;
      break;
    case 'laugh': {
      const h = s(t * 17);
      set('rarm', -0.8, -0.8, 0);
      set('larm', -0.8, 0.8, 0);
      set('body', -0.05 + h * 0.04, 0, 0);
      set('head', -0.32 + h * 0.1, null, null);
      break;
    }
    case 'hail':
      set('rarm', -2.45, -0.75, 0.55);
      set('larm', 0.05, 0, -0.08);
      set('head', -0.08, null, null);
      break;
    case 'flap': {
      const c = (s(t * 17) + 1) / 2;
      set('rarm', 0.15, 0, 0.35 + c * 0.95);
      set('larm', 0.15, 0, -0.35 - c * 0.95);
      set('head', 0.1 + s(t * 8.5) * 0.18, null, null);
      break;
    }
    case 'yawn': {
      // A long stretch with the free hand at the mouth, then back to normal.
      const c = Math.min(1, t / 0.5) * Math.min(1, Math.max(0, (EMOTE_SECONDS - 0.3 - t) / 0.4));
      set('larm', -2.15 * c, 0.75 * c, 0);
      set('rarm', -2.75 * c, 0, 0.3 * c);
      set('head', -0.38 * c, null, null);
      break;
    }
    case 'come': {
      const c = (1 - Math.cos(t * 9)) / 2;
      set('rarm', -1.35 - c * 0.95, -0.12, 0);
      set('head', 0, null, null);
      break;
    }
    case 'jacks': {
      const c = (1 - Math.cos(t * 9)) / 2;
      set('rarm', 0, 0, 0.12 + c * 2.5);
      set('larm', 0, 0, -0.12 - c * 2.5);
      set('rleg', 0, 0, c * 0.34);
      set('lleg', 0, 0, -c * 0.34);
      lower = -Math.sin(Math.PI * c) * 1.6;
      break;
    }
    case 'robot': {
      // Stiff steps, four a second, each reached in under a tenth of a second.
      const R = [[-1.55, 0, 0.45], [0, -1.55, -0.45], [-1.55, -1.55, 0], [-0.8, -2.3, 0.3]] as const;
      const k = Math.floor(t * 4), a = R[(k + 3) % 4]!, b = R[k % 4]!, f = Math.min(1, (t * 4 - k) / 0.32);
      const at = (i: 0 | 1 | 2) => a[i] + (b[i] - a[i]) * f;
      set('rarm', at(0), 0, 0.08);
      set('larm', at(1), 0, -0.08);
      A['head']![1] += at(2) * ease;
      break;
    }
    case 'guitar': {
      set('larm', -1.25, -0.25, 0);
      set('rarm', -0.78 + s(t * 16) * 0.24, -0.75, 0);
      set('body', 0, s(t * 4) * 0.14, 0);
      set('head', 0.12 + s(t * 8) * 0.18, null, null);
      set('rleg', 0, 0, 0.14);
      set('lleg', 0, 0, -0.14);
      break;
    }
    case 'zombie': {
      const b = s(t * 5);
      set('rarm', -1.55 + b * 0.08, 0.06, 0);
      set('larm', -1.5 - b * 0.08, -0.06, 0);
      set('head', 0.1, null, 0.22);
      set('body', 0.08, b * 0.08, 0);
      set('rleg', b * 0.45, 0, 0);
      set('lleg', -b * 0.45, 0, 0);
      break;
    }
    case 'swim': {
      const a = t * 6;
      set('rarm', -1.6 + s(a) * 1.5, 0, 0.35 + Math.cos(a) * 0.25);
      set('larm', -1.6 - s(a) * 1.5, 0, -0.35 + Math.cos(a) * 0.25);
      set('body', 0.3, s(a) * 0.18, 0);
      set('head', -0.2, null, null);
      break;
    }
    case 'drums': {
      const b = s(t * 15);
      set('rarm', -1.05 - Math.max(0, b) * 0.6, -0.32, 0);
      set('larm', -1.05 - Math.max(0, -b) * 0.6, 0.32, 0);
      set('head', 0.12 + s(t * 7.5) * 0.14, null, null);
      break;
    }
    case 'hop': {
      const c = Math.abs(s(t * 6));
      set('rarm', -2.6, 0, 0.3 + c * 0.25);
      set('larm', -0.3, 0, -0.5);
      set('rleg', -0.7 * c, 0, 0);
      set('lleg', 0.45 * c, 0, 0);
      set('head', -0.2, null, null);
      lower = -c * 3;
      break;
    }
    case 'swing': {
      // Arms swing across the hips, the other way each beat.
      const b = Math.max(-1, Math.min(1, s(t * 8.5) * 1.8));
      set('rarm', 0.12, 0, 0.1 - b * 0.75);
      set('larm', 0.12, 0, -0.1 - b * 0.75);
      set('body', 0, b * 0.2, 0);
      set('rleg', 0, 0, b * 0.12);
      set('lleg', 0, 0, b * 0.12);
      lower = Math.abs(b) * 0.5;
      break;
    }
    default:
      break;
  }
  return lower;
}

/** Every pose and emote drawn here (a test checks the catalog has each, and the other way round). */
export const DRAWN_POSES = ['salute', 'raise', 'flex', 'bow', 'lean', 'kneel', 'arms', 'sky', 'hero', 'guard', 'stretch', 'welcome', 'sit', 'dab', 'nap', 'zen', 'archer', 'victor'];
export const DRAWN_EMOTES = ['wave', 'clap', 'nod', 'shrug', 'point', 'cheer', 'think', 'dance', 'no', 'facepalm', 'laugh', 'hail', 'flap', 'yawn', 'come', 'jacks', 'robot', 'guitar', 'zombie', 'swim', 'drums', 'hop', 'swing'];
