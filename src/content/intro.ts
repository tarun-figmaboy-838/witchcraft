/**
 * The cinematic intro, as data. Edit times, camera moves and lines here; the engine
 * (src/scenes/IntroScene.tsx + src/scenes/intro/IntroWorld.tsx) just plays them.
 *
 * Part A (0 → PART_B_START): real-time 3D forest and café exterior (Blender models + painted sky).
 * Part B (PART_B_START → INTRO_END): inside the café (painted layers), Willa's curse gag, then
 * the gameplay layout animates in. Skip is available throughout and lands in a valid state.
 */
import type { SfxName } from '../audio/AudioEngine';

/**
 * Seconds. Paced so every shot can be read and every voice line plays in full (line slots come
 * from the Kokoro clip lengths in public/assets/audio/vo/manifest.json): ≈ 68 s, skippable.
 */
export const PART_B_START = 36.6;
/** Inside: a first-person walk through the café (head-bob, look around) before Willa speaks. */
export const HOUSE_TOUR = 9;
export const INTRO_END = 67.8;

export type Vec3 = readonly [number, number, number];

export interface CameraKey {
  readonly t: number;
  readonly pos: Vec3;
  readonly target: Vec3;
  /** Vertical field of view in degrees (smaller = zoomed in). */
  readonly fov: number;
  /** Where depth of field is sharp: a world point. */
  readonly focus: Vec3;
  /** Shot name, for captions/debugging and reduced-motion cuts. */
  readonly shot: string;
}

/**
 * Camera path. Positions and targets are joined with a smooth Catmull-Rom curve, so the camera
 * flies like a drone instead of stopping at each key. World: café front door at z = 0 facing +Z,
 * the forest path runs from z ≈ 62 to the porch.
 */
export const CAMERA_KEYS: readonly CameraKey[] = [
  { t: 0, shot: 'top', pos: [0, 62, 44], target: [0, 0, 30], fov: 52, focus: [0, 0, 28] },
  { t: 6.5, shot: 'descend', pos: [6, 40, 52], target: [0, 0, 30], fov: 48, focus: [0, 0, 30] },
  { t: 10, shot: 'dive', pos: [-2, 12, 46], target: [2.2, 1, 57], fov: 50, focus: [2.2, 1, 57] },
  { t: 12.6, shot: 'meet', pos: [1.4, 1.7, 50.5], target: [2.3, 1.1, 58], fov: 40, focus: [2.3, 1.1, 58] },
  { t: 16, shot: 'meet-close', pos: [1.6, 1.6, 51.6], target: [2.3, 1.15, 58], fov: 37, focus: [2.3, 1.15, 58] },
  { t: 18, shot: 'swing', pos: [8, 3.4, 57], target: [2.3, 1.2, 55], fov: 46, focus: [2.3, 1.2, 55] },
  { t: 19.8, shot: 'behind', pos: [2.5, 2.6, 66], target: [1.5, 1.4, 52], fov: 50, focus: [1.5, 1.3, 54] },
  { t: 23.4, shot: 'track', pos: [-1.4, 2.4, 36], target: [0.3, 1.6, 24], fov: 50, focus: [0, 1.4, 28] },
  { t: 26, shot: 'crane', pos: [2.6, 7.5, 20], target: [0, 3, 1], fov: 48, focus: [0, 2.5, 0] },
  { t: 28.4, shot: 'porch', pos: [0.7, 2.6, 7.5], target: [0.1, 2.3, -2], fov: 46, focus: [0, 2.2, -1] },
  { t: 31.4, shot: 'bell', pos: [2.1, 2.9, 2.2], target: [0.9, 2.75, -1.95], fov: 26, focus: [0.9, 2.75, -1.95] },
  { t: 34.6, shot: 'door', pos: [-0.1, 2.2, 5.4], target: [-0.13, 2.05, -2], fov: 52, focus: [-0.13, 2.05, -2] },
  // Stop at the threshold with the doorway (the painted interior) filling the view — never pass
  // through the café picture — then the house tour continues from the same painting.
  { t: 36.6, shot: 'inside', pos: [-0.13, 2.08, -1.38], target: [-0.13, 2.08, -8], fov: 50, focus: [-0.13, 2.08, -2] },
];

/**
 * All eight customers on the path, in two rows. They first face the camera (front view) and say
 * hello, then turn and walk to the café (back views); `ringer` rings the door bell.
 */
export const WALKERS = [
  // Front row
  { id: 'nibbles', lateral: -1.8, lead: 0.02, door: [-0.9, 1.0], ringer: false },
  { id: 'bolt', lateral: -0.6, lead: 0.02, door: [0.85, -0.6], ringer: true },
  { id: 'howlie', lateral: 0.6, lead: 0.02, door: [0.15, 2.0], ringer: false },
  { id: 'bonnie', lateral: 1.8, lead: 0.02, door: [-1.9, 1.9], ringer: false },
  // Back row (a step behind, staggered)
  { id: 'tutu', lateral: -2.1, lead: -0.025, door: [1.6, 1.2], ringer: false },
  { id: 'zuzu', lateral: -0.7, lead: -0.025, door: [-1.0, 3.0], ringer: false },
  { id: 'snaggle', lateral: 0.7, lead: -0.025, door: [1.2, 2.9], ringer: false },
  { id: 'hissa', lateral: 2.1, lead: -0.025, door: [2.4, 2.2], ringer: false },
] as const;
/** Front-facing hello, then the turn-around, then the walk. */
export const MEET_FROM = 12.2;
export const TURN_AT = 16.9;
export const WALK_START = 17.2;
export const WALK_ARRIVE = 28.2;

/** Bell gag timing. */
export const BELL_RING_AT = 30.8;
export const DOOR_OPEN_FROM = 32.9;
export const DOOR_OPEN_TO = 35.2;

export interface IntroEvent {
  readonly t: number;
  readonly sfx?: SfxName;
  /** Short caption for sounds or narration (shown when captions are on). */
  readonly caption?: string;
  readonly captionFor?: number;
}

export const PART_A_EVENTS: readonly IntroEvent[] = [
  { t: 1.0, caption: 'Midnight in the Mistwood…', captionFor: 4.2 },
  { t: 6.6, sfx: 'whoosh' },
  { t: 12.8, sfx: 'whoosh', caption: 'It is opening time at Willa’s Potion Shop. Look at that line!', captionFor: 5.4 },
  { t: BELL_RING_AT, sfx: 'bellSqueak', caption: '[ting-a-ling!]', captionFor: 1.6 },
  { t: DOOR_OPEN_FROM, sfx: 'doorCreak', caption: '[a loooong, dramatic creeeak]', captionFor: 2.2 },
  { t: 35.4, sfx: 'whoosh' },
];

export type WillaPose = 'idle' | 'talk' | 'happy' | 'oops';

export interface IntroLine {
  /** Seconds after PART_B_START. */
  readonly at: number;
  readonly for: number;
  readonly text: string;
  readonly pose: WillaPose;
}

/** Willa's lines inside (from the concept sheet): hello, the cold and broken scoop, the ask. */
export const PART_B_LINES: readonly IntroLine[] = [
  { at: 11.0, for: 2.6, pose: 'talk', text: 'Welcome in! I’m Willa Wisteria.' },
  { at: 13.6, for: 4.8, pose: 'oops', text: 'Achoo! I have a cold… and my big 1-cup scoop just broke!' },
  { at: 19.0, for: 4.6, pose: 'talk', text: 'We only have small portions now. Can you run the counter for me?' },
  { at: 24.0, for: 3.8, pose: 'happy', text: 'Let’s learn to add and take away fractions first!' },
];

/** Part B beats (seconds after PART_B_START). */
export const PART_B_BEATS = {
  scoopRise: 12.6,
  /** The sneeze that breaks the scoop. */
  hiccup: 13.7,
  scoopPop: 14.1,
  /** Willa steps aside, the first customer walks in, the game UI animates in. */
  settle: 28.2,
} as const;

/** Walk-through camera for the house tour (s = seconds into Part B, 0 … HOUSE_TOUR). */
export interface TourCamera {
  /** Which panorama column we look at (0…1 = one full turn; 0.71 = the potion counter). */
  readonly u: number;
  /** Look up (+) / down (−), radians. */
  readonly pitch: number;
  /** Field of view in degrees. */
  readonly fov: number;
  /** Head-bob and roll from walking steps. */
  readonly bob: number;
  readonly roll: number;
}

/**
 * One calm look around (image columns of the interior painting, which spans about half the room):
 * the moonlit windows, the potion counter, the fireplace. Kept within u 0.3–0.7 so the painting's
 * edges never come into view; eased, with holds.
 */
const TOUR_KEYS: readonly { readonly s: number; readonly u: number; readonly pitch: number; readonly fov: number }[] = [
  { s: 0, u: 0.32, pitch: 0.02, fov: 58 }, // just inside: the moonlit windows and a candle-lit table
  { s: 2.2, u: 0.34, pitch: 0.02, fov: 56 }, // a beat to take it in
  { s: 4.8, u: 0.47, pitch: 0.05, fov: 54 }, // turn to the potion counter and its glowing shelves
  { s: 7.2, u: 0.66, pitch: 0.08, fov: 54 }, // on to the fireplace and the bubbling cauldron
  { s: HOUSE_TOUR, u: 0.6, pitch: 0.04, fov: 56 },
];
const ease = (k: number) => k * k * (3 - 2 * k);

export function tourCamera(s: number): TourCamera {
  const t = Math.max(0, Math.min(HOUSE_TOUR, s));
  let i = 0;
  while (i < TOUR_KEYS.length - 2 && t > TOUR_KEYS[i + 1]!.s) i += 1;
  const a = TOUR_KEYS[i]!;
  const b = TOUR_KEYS[i + 1]!;
  const k = ease((t - a.s) / (b.s - a.s));
  // A gentle step bob only while walking in at the start; no roll (it read as swaying).
  const walking = t < 2.4 ? Math.min(1, t / 0.5) * (1 - t / 2.4) : 0;
  return {
    u: a.u + (b.u - a.u) * k,
    pitch: a.pitch + (b.pitch - a.pitch) * k,
    fov: a.fov + (b.fov - a.fov) * k,
    bob: Math.sin(Math.PI * 2 * 1.4 * t) * walking,
    roll: 0,
  };
}

/** The tour ends with a quick turn to the counter (the gameplay view) over this many seconds. */
export const TOUR_TURN = 0.7;

/** Footstep times during the tour (two steps per bob cycle while walking). */
export const TOUR_STEPS: readonly number[] = Array.from({ length: 19 }, (_, i) => 1.1 + i * (1 / 3));
