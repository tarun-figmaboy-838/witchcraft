/**
 * The closing cutscene after the last order, as data. Edit times, camera shots, lines and acting
 * here; the engine (src/scenes/EndingScene.tsx + src/scenes/ending/) just plays it.
 *
 * Outside the café at night (the intro's 3D world), in shots:
 *  1. front view — the door opens, Willa steps out and thanks the player, then the customers;
 *  2. back view  — over Willa's shoulder: the monsters say bye, Willa waves, they walk home
 *     (Zuzu nods off first, wakes with a start and hurries after them);
 *  3. front view — Willa yawns, turns, walks in; the door shuts;
 *  4. the door tag — Willa turns it to CLOSED from inside and we zoom in; a huge sneeze inside
 *     rattles the door, puffs burst out and the tag swings and ends crooked (still CLOSED);
 *     "Bless me! Good night, everyone!" — then an iris closes on the tag: the end card.
 * Times are seconds from the start; voice slots follow the Kokoro clip lengths
 * (public/assets/audio/vo/manifest.json). Skip lands on the end card. Presentation only.
 */
import type { SfxName } from '../audio/AudioEngine';
import type { CustomerId } from '../game/types';
import type { Vec3 } from './intro';

// ---- lines ---------------------------------------------------------------------------------------

export interface EndingLine {
  readonly id: string;
  readonly speaker: 'willa' | CustomerId;
  readonly at: number;
  /** How long the line takes (the clip length at its playback rate), seconds. */
  readonly for: number;
  readonly text: string;
  /** Said from inside the closed café: muffled, and the caption says so. */
  readonly inside?: boolean;
}

/** Every voiced line of the ending (voice clips: public/assets/audio/vo/<id>.m4a). */
export const ENDING_LINES: readonly EndingLine[] = [
  { id: 'end-thanks', speaker: 'willa', at: 5.0, for: 3.2, text: 'Thank you! You served all 8 customers tonight!' },
  { id: 'end-everyone', speaker: 'willa', at: 9.4, for: 2.6, text: 'And thank you, everyone, for coming!' },
  { id: 'bye-nibbles', speaker: 'nibbles', at: 13.2, for: 1.6, text: 'Bye, Willa! Flap flap!' },
  { id: 'bye-bolt', speaker: 'bolt', at: 15.1, for: 3.4, text: 'Bzzt! Thank you, Willa!' },
  { id: 'bye-bonnie', speaker: 'bonnie', at: 18.7, for: 2.2, text: 'Hee hee! See you tomorrow!' },
  { id: 'bye-howlie', speaker: 'howlie', at: 21.1, for: 1.8, text: 'Awooo! Good night!' },
  { id: 'end-bye', speaker: 'willa', at: 23.1, for: 2.1, text: 'Bye-bye! Get home safe!' },
  { id: 'end-bed', speaker: 'willa', at: 29.0, for: 2.6, text: 'Phew… what a night! Time for bed.' },
  { id: 'end-sneeze', speaker: 'willa', at: 37.6, for: 2.0, text: 'Ah… ahh… achoo!', inside: true },
  { id: 'end-night', speaker: 'willa', at: 41.2, for: 2.6, text: 'Bless me! Good night, everyone!', inside: true },
];

// ---- beats ---------------------------------------------------------------------------------------

export const BEATS = {
  /** The door swings open, Willa steps out and hops down the step. */
  doorOpen: [0.8, 2.2],
  willaOut: 2.2,
  /** The monsters cheer (a happy hop each). */
  cheers: [3.7, 12.1],
  /** Everyone turns for home (staggered), then walks down the path. */
  leave: 24.2,
  /** Zuzu dozes off during the goodbyes, wakes with a start and hurries after the others. */
  zuzuDozes: 19.2,
  zuzuWakes: 26.8,
  /** Willa turns round and walks back inside; the door shuts behind her. */
  willaIn: 31.8,
  doorShut: [33.3, 33.9],
  /** Willa turns the sign on the door from OPEN to CLOSED (from inside, with her magic). */
  tagClosed: 35.4,
  /** The sneeze peak: the door rattles, puffs burst out, the tag swings and ends crooked. */
  sneeze: 39.1,
  /** The iris closes on the tag; then the end card. */
  iris: 45.2,
  endCard: 46.6,
} as const;

export interface EndingCue {
  readonly t: number;
  readonly sfx: SfxName;
  /** Caption for the sound (shown when captions are on). */
  readonly caption?: string;
}

export const ENDING_CUES: readonly EndingCue[] = [
  { t: 0.8, sfx: 'doorCreak', caption: '[the door creaks open]' },
  { t: 2.5, sfx: 'footstep' },
  { t: 2.85, sfx: 'footstep' },
  { t: 3.2, sfx: 'footstep' },
  { t: 3.8, sfx: 'twinkle' },
  { t: 26.8, sfx: 'hiccup', caption: '[Zuzu wakes with a snort]' },
  { t: 32.1, sfx: 'footstep' },
  { t: 32.5, sfx: 'footstep' },
  { t: 32.9, sfx: 'footstep' },
  { t: 33.3, sfx: 'whoosh' },
  { t: 33.9, sfx: 'doorShut', caption: '[thud — ting-a-ling!]' },
  { t: 33.92, sfx: 'bellSqueak' },
  { t: 35.4, sfx: 'sparkle', caption: '[Willa turns the sign: CLOSED]' },
  { t: 36.6, sfx: 'owlHoot', caption: '[hoo-hoo]' },
  { t: 39.1, sfx: 'puff', caption: '[the door rattles, the sign swings]' },
  { t: 39.12, sfx: 'whoosh' },
  { t: 39.2, sfx: 'bellSqueak' },
  { t: 40.5, sfx: 'pop' },
  { t: 45.2, sfx: 'whoosh' },
];

// ---- camera --------------------------------------------------------------------------------------

export interface EndingCameraKey {
  readonly t: number;
  readonly pos: Vec3;
  readonly target: Vec3;
  readonly fov: number;
  /** Where depth of field is sharp: a world point. */
  readonly focus: Vec3;
}

export interface EndingShot {
  readonly name: string;
  readonly from: number;
  /** Keys within the shot are eased; between shots the camera cuts. */
  readonly keys: readonly EndingCameraKey[];
  /** The last shot frames the door tag: positions are offsets from the tag's centre. */
  readonly onTag?: boolean;
}

/**
 * World: café front door at z = −2 facing +Z, door centre x ≈ −0.13, threshold y ≈ 0.77 (the top
 * step). Willa stands on the path in front of the step; the monsters stand in two loose rows.
 */
export const SHOTS: readonly EndingShot[] = [
  {
    name: 'front-wide',
    from: 0,
    keys: [
      { t: 0, pos: [2.6, 4.0, 12.5], target: [-0.1, 1.9, -1.5], fov: 44, focus: [-0.13, 1.7, -1.6] },
      { t: 4.4, pos: [1.0, 2.6, 8.8], target: [0.0, 1.6, -1.2], fov: 42, focus: [-0.13, 1.6, -1.3] },
    ],
  },
  {
    name: 'front-thanks',
    from: 4.4,
    keys: [
      { t: 4.4, pos: [0.35, 2.05, 4.8], target: [-0.13, 1.6, -1.3], fov: 40, focus: [-0.13, 1.6, -1.3] },
      { t: 8.8, pos: [0.2, 2.0, 4.0], target: [-0.13, 1.65, -1.3], fov: 38, focus: [-0.13, 1.6, -1.3] },
      // "And thank you, everyone": pull back to show the customers cheering.
      { t: 10.6, pos: [1.0, 2.45, 7.6], target: [0.5, 1.3, -0.6], fov: 44, focus: [0.4, 1.0, 1.5] },
      { t: 12.4, pos: [1.1, 2.5, 8.0], target: [0.55, 1.3, -0.6], fov: 44, focus: [0.4, 1.0, 1.5] },
    ],
  },
  {
    // Over Willa's right shoulder from just inside the doorway (the café wall is one-sided, so
    // the camera can stand behind it), looking out at the customers.
    name: 'back-goodbye',
    from: 12.4,
    keys: [
      { t: 12.4, pos: [0.38, 2.1, -2.75], target: [0.35, 0.95, 4.2], fov: 48, focus: [0.6, 0.9, 2.8] },
      { t: 24.2, pos: [0.42, 2.12, -2.7], target: [0.4, 1.0, 4.4], fov: 46, focus: [0.6, 0.9, 3.0] },
      { t: 28.4, pos: [0.45, 2.2, -2.68], target: [0.3, 1.35, 8.0], fov: 44, focus: [0.3, 1.0, 8.0] },
    ],
  },
  {
    name: 'front-bedtime',
    from: 28.4,
    keys: [
      { t: 28.4, pos: [0.6, 2.05, 5.2], target: [-0.13, 1.7, -1.3], fov: 42, focus: [-0.13, 1.6, -1.3] },
      { t: 34.6, pos: [0.3, 2.0, 4.4], target: [-0.13, 1.9, -1.8], fov: 40, focus: [-0.13, 1.8, -1.9] },
    ],
  },
  {
    // Offsets from the tag's centre: the whole door while the sign turns to CLOSED, a quiet push
    // in, a comic whip back when Willa sneezes (to see the puffs burst round the door), back in on
    // the crooked CLOSED sign, then far enough for the iris.
    name: 'tag',
    from: 34.6,
    onTag: true,
    keys: [
      { t: 34.6, pos: [0.25, 0.2, 3.8], target: [0, 0.05, 0], fov: 40, focus: [0, 0, 0] },
      { t: 36.0, pos: [0.22, 0.18, 3.6], target: [0, 0.05, 0], fov: 40, focus: [0, 0, 0] },
      { t: 38.4, pos: [0.05, 0.02, 1.9], target: [0, 0, 0], fov: 32, focus: [0, 0, 0] },
      { t: 39.1, pos: [0.03, 0.02, 1.8], target: [0, 0, 0], fov: 32, focus: [0, 0, 0] },
      { t: 39.55, pos: [0, 0.35, 3.7], target: [0, 0.3, 0], fov: 44, focus: [0, 0, 0] },
      { t: 41.4, pos: [0, 0.3, 3.5], target: [0, 0.28, 0], fov: 42, focus: [0, 0, 0] },
      { t: 42.9, pos: [0, 0.02, 1.85], target: [0, 0, 0], fov: 32, focus: [0, 0, 0] },
      { t: 44.6, pos: [0, 0, 1.8], target: [0, 0, 0], fov: 31, focus: [0, 0, 0] },
      // For the iris the camera backs off until the tag fits the circle (see irisLayout).
      { t: 46.0, pos: [0, 0, 3.1], target: [0, 0, 0], fov: 30, focus: [0, 0, 0] },
    ],
  },
];

// ---- acting --------------------------------------------------------------------------------------

/** Willa's full-body painting (the door pose sheet) is this tall in metres (boots to hat tip). */
export const WILLA_DOOR_HEIGHT_M = 1.75;

export type WillaPose = 'idle' | 'wave' | 'thanks' | 'sneeze' | 'yawn';

/** Willa's pose over time (she faces the monsters; seen from behind, wave = her back-view wave). */
export const WILLA_POSES: readonly { readonly t: number; readonly pose: WillaPose; readonly hop?: boolean }[] = [
  { t: 0, pose: 'idle' },
  { t: 3.9, pose: 'wave', hop: true },
  { t: 5.0, pose: 'idle' },
  { t: 8.3, pose: 'thanks' },
  { t: 9.4, pose: 'idle' },
  { t: 12.0, pose: 'thanks' },
  { t: 12.4, pose: 'idle' },
  { t: 22.9, pose: 'wave' },
  { t: 27.4, pose: 'idle' },
  { t: 28.5, pose: 'yawn' },
  { t: 30.0, pose: 'idle' },
];

export interface StagePoint {
  readonly t: number;
  readonly pos: Vec3;
}

/** Where Willa stands to say goodbye: on the doorstep, just outside the door. */
export const WILLA_STANDS: Vec3 = [-0.13, 0.77, -1.3];

/** Willa's path: out of the doorway onto the step, and back in at bedtime. */
export const WILLA_PATH: readonly StagePoint[] = [
  { t: 2.2, pos: [-0.13, 0.77, -2.05] },
  { t: 3.3, pos: WILLA_STANDS },
  { t: 31.9, pos: WILLA_STANDS },
  { t: 33.0, pos: [-0.13, 0.77, -2.05] },
];
/** Willa faces in (her back to the path) from here, and is inside (hidden) after WILLA_GONE. */
export const WILLA_TURNS_IN = 31.8;
export const WILLA_GONE = 33.0;

/**
 * Where each customer stands (x, z) in front of the café, facing Willa. Arranged so that from the
 * over-the-shoulder camera nobody stands behind Willa (they gather on her left, by the path).
 */
export const MONSTER_SPOTS: Readonly<Record<CustomerId, readonly [number, number]>> = {
  nibbles: [0.0, 2.0],
  bolt: [1.05, 1.85],
  bonnie: [2.05, 2.3],
  tutu: [0.6, 3.0],
  zuzu: [2.0, 4.05],
  howlie: [3.0, 2.2],
  hissa: [0.2, 4.25],
  snaggle: [3.75, 2.25],
};

/** Walking speed home, metres per second (Zuzu runs to catch up). */
export const WALK_SPEED = 1.15;
export const ZUZU_RUN_SPEED = 2.1;
/** The customers who doze while the others leave. */
export const DOZER: CustomerId = 'zuzu';

// ---- the tag on the door -------------------------------------------------------------------------

/** The tag hangs on a nail: across the leaf from the hinge (0…1), up the leaf (0…1), width (m). */
export const DOOR_TAG = { across: 0.45, up: 0.48, width: 0.8 } as const;

/** The end card after the iris. */
export const ENDING_CARD = {
  title: 'Rush hour complete!',
  summary: (orders: number, coins: number) => `Orders ${orders}/8 · Coins ${coins}`,
  /** The words on the two faces of the painted door tag. */
  tagClosed: 'CLOSED',
  tagOpen: 'OPEN',
  tagClosedSmall: 'back tomorrow night',
  tagOpenSmall: 'come on in!',
} as const;
