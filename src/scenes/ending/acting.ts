/**
 * The ending's acting as pure functions of the scene time (seconds), read every frame from the
 * timeline in src/content/ending.ts: the door, the bell, the door tag, Willa and the customers.
 * Pure, so a Skip (a jump in time) lands every actor in the right place, and tests can check the
 * story beats without a renderer.
 */
import * as THREE from 'three';
import {
  BEATS,
  DOZER,
  ENDING_LINES,
  MONSTER_SPOTS,
  WALK_SPEED,
  WILLA_GONE,
  WILLA_PATH,
  WILLA_POSES,
  WILLA_STANDS,
  WILLA_TURNS_IN,
  ZUZU_RUN_SPEED,
} from '../../content/ending';
import type { CustomerId } from '../../game/types';
import type { PoseName } from '../../components/rigRender';
import { PATH } from '../world3d/paint';
import type { ActorState, BackPose } from './RigBillboard';

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const smoothstep = (a: number, b: number, x: number) => {
  const k = clamp01((x - a) / (b - a));
  return k * k * (3 - 2 * k);
};
/** Accelerating into the end (a slam). */
const easeIn = (a: number, b: number, x: number) => clamp01((x - a) / (b - a)) ** 2.2;
/** Overshoots a little, then settles (a snappy flip). */
const easeOutBack = (a: number, b: number, x: number) => {
  const k = clamp01((x - a) / (b - a));
  const c = 1.9;
  return 1 + (c + 1) * (k - 1) ** 3 + c * (k - 1) ** 2;
};
/** A decaying swing that starts at `at` (0 before). */
const ring = (t: number, at: number, amp: number, freq: number, decay: number) => {
  const dt = t - at;
  return dt > 0 ? Math.sin(dt * freq) * amp * Math.exp(-dt * decay) : 0;
};

// ---- the café door, bell and tag -----------------------------------------------------------------

/** 0 shut … 1 open: opens for Willa, slams shut behind her, rattles when she sneezes inside. */
export function doorOpen(t: number): number {
  const open = smoothstep(BEATS.doorOpen[0], BEATS.doorOpen[1], t) * (1 - easeIn(BEATS.doorShut[0], BEATS.doorShut[1], t));
  const rattle = t > BEATS.sneeze && t < BEATS.sneeze + 1.2 ? Math.abs(Math.sin((t - BEATS.sneeze) * 24)) * 0.045 * Math.exp(-(t - BEATS.sneeze) * 3.5) : 0;
  return open + rattle;
}

/** The shop bell jingles as the door shuts and again when the sneeze shakes the door. */
export function bellAngle(t: number): number {
  return ring(t, BEATS.doorShut[1], 0.3, 14, 2.2) + ring(t, BEATS.sneeze, 0.36, 15, 2.0);
}

/**
 * The tag's turn about its nail (radians). 0 = OPEN faces out, π = CLOSED. Magic flips it to
 * CLOSED, the sneeze spins it two and a half turns (OPEN again), magic flips it back to CLOSED.
 */
export function tagSpin(t: number): number {
  return (
    Math.PI * easeOutBack(BEATS.tagClosed, BEATS.tagClosed + 0.55, t) +
    5 * Math.PI * (1 - (1 - clamp01((t - BEATS.sneeze) / 1.4)) ** 3) +
    Math.PI * easeOutBack(BEATS.tagFixed, BEATS.tagFixed + 0.6, t)
  );
}

/** Which word faces out at time t. */
export function tagShows(t: number): 'OPEN' | 'CLOSED' {
  return Math.cos(tagSpin(t)) >= 0 ? 'OPEN' : 'CLOSED';
}

/** The tag's swing on its nail (radians): a gentle sway, kicked by every bump; ends crooked. */
export function tagSwing(t: number, reduced: boolean): number {
  const sway = reduced ? 0 : Math.sin(t * 1.3) * 0.025;
  const kicks =
    ring(t, BEATS.doorShut[1], 0.22, 9, 2.4) +
    ring(t, BEATS.tagClosed, 0.12, 8, 2.6) +
    ring(t, BEATS.sneeze, 0.28, 10, 1.8) +
    ring(t, BEATS.tagFixed, 0.16, 8, 2.2);
  // The final flip leaves it hanging a little crooked.
  const crooked = 0.11 * smoothstep(BEATS.tagFixed + 0.4, BEATS.tagFixed + 1.0, t);
  return (reduced ? 0 : kicks) + sway + crooked;
}

/** A magic glow on the tag as it flips (0…1). */
export function tagGlow(t: number): number {
  const flash = (at: number) => (t > at - 0.1 && t < at + 1.0 ? Math.sin(clamp01((t - at + 0.1) / 1.1) * Math.PI) : 0);
  return Math.max(flash(BEATS.tagClosed), flash(BEATS.tagFixed));
}

// ---- Willa ---------------------------------------------------------------------------------------


export function willaAct(t: number): ActorState {
  // Position along her path; a step up or down is a little hop.
  let pos: readonly number[] = WILLA_PATH[0]!.pos;
  let moving = false;
  let motionStart = 0;
  for (let i = 0; i < WILLA_PATH.length - 1; i += 1) {
    const a = WILLA_PATH[i]!;
    const b = WILLA_PATH[i + 1]!;
    if (t < a.t) break;
    if (t >= b.t) {
      pos = b.pos;
      continue;
    }
    const k = smoothstep(a.t, b.t, t);
    const hop = a.pos[1] !== b.pos[1] ? Math.sin(Math.PI * clamp01((t - a.t) / (b.t - a.t))) * 0.22 : 0;
    pos = [a.pos[0] + (b.pos[0] - a.pos[0]) * k, a.pos[1] + (b.pos[1] - a.pos[1]) * k + hop, a.pos[2] + (b.pos[2] - a.pos[2]) * k];
    moving = a.pos[0] !== b.pos[0] || a.pos[1] !== b.pos[1] || a.pos[2] !== b.pos[2];
    motionStart = a.t;
    break;
  }
  const entry = [...WILLA_POSES].reverse().find((p) => p.t <= t) ?? WILLA_POSES[0]!;
  const hopping = Boolean(entry.hop) && t < entry.t + 0.95;
  const inside = t >= WILLA_TURNS_IN;
  return {
    visible: t >= WILLA_PATH[0]!.t && t < WILLA_GONE,
    x: pos[0]!,
    y: pos[1]!,
    z: pos[2]!,
    faceX: 0,
    faceZ: inside ? -1 : 1,
    pose: moving ? 'idle' : entry.pose,
    motion: moving ? 'walk' : hopping ? 'bounce' : 'idle',
    motionStart: moving ? motionStart : entry.t,
    flat: pos[2]! < -1.85,
  };
}

/** Seen from behind: her back-view wave, the two back-walk steps, or standing. */
export const willaBackPose: BackPose = (pose, walking, secondStep) =>
  walking ? (secondStep ? 'back-b' : 'back-a') : pose === 'wave' ? 'back-wave' : 'back-idle';

// ---- the customers -------------------------------------------------------------------------------

/** The path's x at a given z (the customers drift onto it as they walk home). */
const PATH_X = Array.from({ length: 121 }, (_, i) => PATH.getPointAt(i / 120)).sort((a, b) => a.z - b.z);
function pathX(z: number): number {
  const i = PATH_X.findIndex((p) => p.z >= z);
  if (i <= 0) return PATH_X[0]!.x;
  const a = PATH_X[i - 1]!;
  const b = PATH_X[i]!;
  return THREE.MathUtils.lerp(a.x, b.x, (z - a.z) / (b.z - a.z || 1));
}

const IDS = Object.keys(MONSTER_SPOTS) as CustomerId[];
/** The back row turns for home first. */
const LEAVE_ORDER = [...IDS].sort((a, b) => MONSTER_SPOTS[b][1] - MONSTER_SPOTS[a][1]);

/** When a customer turns for home, and how fast they walk. */
export function leaving(id: CustomerId): { readonly at: number; readonly speed: number } {
  if (id === DOZER) return { at: BEATS.zuzuWakes + 0.6, speed: ZUZU_RUN_SPEED };
  return { at: BEATS.leave + LEAVE_ORDER.indexOf(id) * 0.16, speed: WALK_SPEED };
}

export function monsterAct(id: CustomerId, t: number): ActorState {
  const [sx, sz] = MONSTER_SPOTS[id];
  const index = IDS.indexOf(id);
  const toWilla = new THREE.Vector2(WILLA_STANDS[0] - sx, WILLA_STANDS[2] - sz).normalize();
  let pose: PoseName = 'idle';
  let motion: ActorState['motion'] = 'idle';
  let motionStart = 0;
  // Cheers: a happy hop each, a little out of step.
  for (const at of BEATS.cheers) {
    const start = at + index * 0.07;
    if (t >= start && t < start + 0.95) {
      pose = 'happy';
      motion = 'bounce';
      motionStart = start;
    }
  }
  // After their own goodbye: a happy hop.
  const line = ENDING_LINES.find((l) => l.speaker === id);
  if (line && t >= line.at + line.for && t < line.at + line.for + 1.3) {
    pose = 'happy';
    motion = 'bounce';
    motionStart = line.at + line.for;
  }
  // The dozer nods off during the goodbyes and wakes with a start.
  if (id === DOZER && t >= BEATS.zuzuDozes && t < BEATS.zuzuWakes) {
    pose = 'oops';
    motion = 'sleepy';
    motionStart = BEATS.zuzuDozes;
  } else if (id === DOZER && t >= BEATS.zuzuWakes && t < BEATS.zuzuWakes + 0.6) {
    pose = 'happy';
    motion = 'bounce';
    motionStart = BEATS.zuzuWakes;
  }
  const leave = leaving(id);
  if (t < leave.at) return { visible: true, x: sx, y: 0, z: sz, faceX: toWilla.x, faceZ: toWilla.y, pose, motion, motionStart };
  // Turn for home, then walk down the path into the mist.
  const walkStart = leave.at + 0.3;
  const d = Math.max(0, t - walkStart) * leave.speed;
  const z = sz + d;
  const x = THREE.MathUtils.lerp(sx, sx * 0.5 + pathX(z), smoothstep(0, 6, d));
  return {
    visible: d < 40,
    x,
    y: 0,
    z,
    faceX: 0,
    faceZ: 1,
    pose: 'idle',
    motion: t >= walkStart ? 'walk' : 'idle',
    motionStart: walkStart,
  };
}

/** Customers seen from behind: their two back-walk steps, or standing. */
export const monsterBackPose: BackPose = (_pose, walking, secondStep) => (walking && secondStep ? 'back-b' : 'back-a');
