/**
 * The ending's acting as pure functions of the scene time (seconds), read every frame from the
 * timeline in src/content/ending.ts: the door, the bell, the door tag, Willa and the customers.
 * Pure, so a Skip (a jump in time) lands every actor in the right place, and tests can check the
 * story beats without a renderer.
 */
import * as THREE from 'three';
import {
  BEATS,
  CHEERS_STANDING,
  DOZER,
  ENDING_LINES,
  MONSTER_SPOTS,
  TURN_STAGGER,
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

/** How often the shut door bangs back into its frame after the sneeze (seconds; the doorRattle
 *  sound knocks at the same beat). */
const RATTLE_PERIOD = 0.25;

/** 0 shut … 1 open: opens for Willa, slams shut behind her, rattles when she sneezes inside. */
export function doorOpen(t: number): number {
  const open = smoothstep(BEATS.doorOpen[0], BEATS.doorOpen[1], t) * (1 - easeIn(BEATS.doorShut[0], BEATS.doorShut[1], t));
  // Blown ajar and banging back into the frame, smaller each time (smooth, never below shut).
  const dt = t - BEATS.sneeze;
  const rattle = dt > 0 && dt < 1.4 ? 0.06 * Math.exp(-dt * 3.2) * (1 - Math.cos((dt / RATTLE_PERIOD) * Math.PI * 2)) * 0.5 : 0;
  return open + rattle;
}

/** A small shiver on each breath in before the sneeze ("Ah…", "ahh…"), the second one bigger. */
const inhales = (t: number, amp: number, freq: number) =>
  BEATS.sneezeInhales.reduce((sum, at, i) => sum + ring(t, at, amp * (1 + i * 0.7), freq, 3.2), 0);

/** The shop bell jingles as the door shuts and again when the sneeze shakes the door. */
export function bellAngle(t: number): number {
  return ring(t, BEATS.doorShut[1], 0.3, 14, 2.2) + inhales(t, 0.05, 16) + ring(t, BEATS.sneeze, 0.36, 15, 2.0);
}

/**
 * The tag's turn about its nail (radians). 0 = OPEN faces out, π = CLOSED. It turns once, to
 * CLOSED; the sneeze only makes it flutter (it never turns back to OPEN).
 */
export function tagSpin(t: number): number {
  const flutter = t > BEATS.sneeze ? Math.sin((t - BEATS.sneeze) * 11) * 0.45 * Math.exp(-(t - BEATS.sneeze) * 2.2) : 0;
  return Math.PI * easeOutBack(BEATS.tagClosed, BEATS.tagClosed + 0.55, t) + flutter;
}

/** Which word faces out at time t. */
export function tagShows(t: number): 'OPEN' | 'CLOSED' {
  return Math.cos(tagSpin(t)) >= 0 ? 'OPEN' : 'CLOSED';
}

/** The tag's swing on its nail (radians): a gentle sway, kicked by every bump; the sneeze
 *  swings it hard and it ends hanging crooked. */
export function tagSwing(t: number, reduced: boolean): number {
  const sway = reduced ? 0 : Math.sin(t * 1.3) * 0.025;
  const kicks = ring(t, BEATS.doorShut[1], 0.22, 9, 2.4) + ring(t, BEATS.tagClosed, 0.12, 8, 2.6) + inhales(t, 0.04, 10) + ring(t, BEATS.sneeze, 0.5, 9, 1.6);
  const crooked = 0.16 * smoothstep(BEATS.sneeze + 1.0, BEATS.sneeze + 1.6, t);
  return (reduced ? 0 : kicks) + sway + crooked;
}

/** A magic glow on the tag as Willa turns it (0…1). */
export function tagGlow(t: number): number {
  const at = BEATS.tagClosed;
  return t > at - 0.1 && t < at + 1.0 ? Math.sin(clamp01((t - at + 0.1) / 1.1) * Math.PI) : 0;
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
/** The back row turns for home first; the dozer is asleep and turns on the next beat after them. */
const LEAVE_ORDER = IDS.filter((id) => id !== DOZER).sort((a, b) => MONSTER_SPOTS[b][1] - MONSTER_SPOTS[a][1]);
/** The dozer's startled hop on waking, before he turns. */
const STARTLE = 0.4;

/** When a customer turns for home, how long they stand turned before walking, and how fast. */
export function leaving(id: CustomerId): { readonly at: number; readonly speed: number; readonly pause: number } {
  if (id === DOZER) {
    const at = Math.max(BEATS.zuzuWakes + STARTLE, BEATS.leave + LEAVE_ORDER.length * TURN_STAGGER);
    return { at, speed: ZUZU_RUN_SPEED, pause: 0.15 };
  }
  return { at: BEATS.leave + LEAVE_ORDER.indexOf(id) * TURN_STAGGER, speed: WALK_SPEED, pause: 0.3 };
}

export function monsterAct(id: CustomerId, t: number): ActorState {
  const [sx, sz] = MONSTER_SPOTS[id];
  const index = IDS.indexOf(id);
  const toWilla = new THREE.Vector2(WILLA_STANDS[0] - sx, WILLA_STANDS[2] - sz).normalize();
  let pose: PoseName = 'idle';
  let motion: ActorState['motion'] = 'idle';
  let motionStart = 0;
  const happy: PoseName = CHEERS_STANDING.includes(id) ? 'idle' : 'happy';
  // Cheers: a happy hop each, a little out of step.
  for (const at of BEATS.cheers) {
    const start = at + index * 0.07;
    if (t >= start && t < start + 0.95) {
      pose = happy;
      motion = 'bounce';
      motionStart = start;
    }
  }
  // After their own goodbye: a happy hop.
  const line = ENDING_LINES.find((l) => l.speaker === id);
  if (line && t >= line.at + line.for && t < line.at + line.for + 1.3) {
    pose = happy;
    motion = 'bounce';
    motionStart = line.at + line.for;
  }
  // The dozer nods off during the goodbyes and wakes with a start.
  if (id === DOZER && t >= BEATS.zuzuDozes && t < BEATS.zuzuWakes) {
    pose = 'oops';
    motion = 'sleepy';
    motionStart = BEATS.zuzuDozes;
  } else if (id === DOZER && t >= BEATS.zuzuWakes) {
    // Startled awake: one hop in his standing painting, then he turns after the others.
    pose = happy;
    motion = 'bounce';
    motionStart = BEATS.zuzuWakes;
  }
  const leave = leaving(id);
  if (t < leave.at) return { visible: true, x: sx, y: 0, z: sz, faceX: toWilla.x, faceZ: toWilla.y, pose, motion, motionStart };
  // Turn for home, then walk down the path into the mist.
  const walkStart = leave.at + leave.pause;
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
