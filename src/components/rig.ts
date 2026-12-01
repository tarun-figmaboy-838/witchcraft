/**
 * Motion for the painted-character rig (CharacterSprite). Pure functions of time so the game and
 * the GIF exporter (design/art/pipeline/export-sprites.mjs) animate identically.
 *
 * The body is bent in horizontal strips from the feet up (u = 0 at the feet, 1 at the top):
 *  - stretch(u): extra vertical scale of the strip (breathing chest, nodding head);
 *  - widen(u):   extra horizontal scale (inhale);
 *  - bend(u):    horizontal offset as a fraction of the body height (sway, lean, wobble);
 *  - sx / sy:    whole-body squash and stretch about the feet;
 *  - lift:       vertical offset in source pixels (negative = up: hops, floating, walking bob);
 *  - dx:         horizontal offset in source pixels.
 */
import type { CharacterId } from '../game/types';

export type RigMotion = 'idle' | 'walk' | 'bounce' | 'shake' | 'float' | 'still' | 'sleepy' | 'pay';

export interface RigStyle {
  /** Breathing strength. */
  readonly breath: number;
  /** Idle sway strength. */
  readonly sway: number;
  /** Jelly wobble travelling up the body (slime, ghost). */
  readonly jelly: number;
  /** Floating bob (ghosts hover; no feet planted). */
  readonly float: number;
}

const BASE: RigStyle = { breath: 1, sway: 1, jelly: 0, float: 0 };
export const RIG_STYLE: Readonly<Record<CharacterId, RigStyle>> = {
  willa: { ...BASE, sway: 0.8 },
  nibbles: { ...BASE, sway: 1.1 },
  bolt: { ...BASE, breath: 1.25 },
  tutu: { ...BASE, sway: 0.9 },
  howlie: { ...BASE, breath: 1.2 },
  bonnie: { ...BASE, sway: 1.2 },
  zuzu: { ...BASE, breath: 0.8, sway: 1.5 },
  snaggle: { ...BASE, breath: 1.1 },
  hissa: { ...BASE, sway: 1.2 },
};

export interface RigInput {
  readonly motion: RigMotion;
  /** Seconds (with a per-character phase so a crowd does not move in sync). */
  readonly t: number;
  /** Seconds since the current motion started. */
  readonly since: number;
  readonly style: RigStyle;
  /** Mouth openness 0..1 (talking nods the head). */
  readonly talking: number;
  readonly reduced: boolean;
  /** 0 → 1 over the first ~250 ms after a pose change (a squash "pop" sells the change). */
  readonly popIn: number;
  /** Body height in source pixels (feet to top). */
  readonly span?: number;
}

export interface RigOffsets {
  readonly sx: number;
  readonly sy: number;
  readonly lift: number;
  readonly dx: number;
  readonly stretch: (u: number) => number;
  readonly widen: (u: number) => number;
  readonly bend: (u: number) => number;
}

const TAU = Math.PI * 2;
const bell = (u: number, centre: number, width: number) => Math.exp(-(((u - centre) / width) ** 2));
const smooth = (x: number) => x * x * (3 - 2 * x);

export function poseOffsets({ motion, t, since, style, talking, reduced, popIn, span = 600 }: RigInput): RigOffsets {
  const amp = reduced ? 0.3 : 1;
  const breath = Math.sin((TAU * t) / 3.4);
  const swayWave = Math.sin((TAU * t) / 5.3);
  let sx = 1;
  let sy = 1;
  let lift = 0;
  let lean = 0; // top offset as a fraction of height (bend grows towards the top)
  let wobble = 0; // amplitude of a wave travelling up the body
  let breathAmp = style.breath;

  switch (motion) {
    case 'walk': {
      const phase = (TAU * since) / 0.52;
      const step = Math.abs(Math.sin(phase));
      lift = reduced ? 0 : -step * 0.028 * span;
      lean = 0.018 * Math.sin(phase);
      sy = 1 - 0.022 * (1 - step);
      sx = 1 + 0.014 * (1 - step);
      breathAmp *= 0.4;
      break;
    }
    case 'pay': {
      // Paying: lean toward the counter (screen right), a little bob as each coin is tossed.
      const k = Math.min(1, since / 0.35) * (since < 1.25 ? 1 : Math.max(0, 1 - (since - 1.25) / 0.35));
      lean = 0.035 * k;
      sy = 1 - 0.025 * k - 0.012 * Math.max(0, Math.sin((Math.PI * 2 * since) / 0.3)) * k;
      sx = 1 + 0.015 * k;
      breathAmp *= 0.4;
      break;
    }
    case 'bounce': {
      const hop = 0.95;
      const n = Math.floor(since / hop);
      const tau = since - n * hop;
      if (n < 2 && !reduced) {
        if (tau < 0.15) {
          const k = smooth(tau / 0.15);
          sy = 1 - 0.08 * k;
          sx = 1 + 0.05 * k;
        } else if (tau < 0.7) {
          const k = (tau - 0.15) / 0.55;
          lift = -0.11 * span * Math.sin(Math.PI * k);
          sy = 1 + 0.06 * (1 - k);
          sx = 1 - 0.03 * (1 - k);
        } else if (tau < 0.85) {
          const k = Math.sin((Math.PI * (tau - 0.7)) / 0.15);
          sy = 1 - 0.07 * k;
          sx = 1 + 0.045 * k;
        }
      } else {
        lean = 0.01 * Math.sin(TAU * t * 0.6);
      }
      break;
    }
    case 'shake': {
      const decay = Math.exp(-2.6 * since);
      wobble = 0.045 * decay * Math.sin(TAU * 3.2 * since);
      sy = 1 - 0.03 * Math.exp(-4 * since);
      sx = 1 + 0.02 * Math.exp(-4 * since);
      break;
    }
    case 'still': {
      // Drinking: lean back, sip rhythm.
      lean = -0.022 + 0.006 * Math.sin((TAU * t) / 1.1);
      breathAmp *= 0.5;
      break;
    }
    case 'sleepy': {
      breathAmp *= 0.7;
      lean = 0.012 * Math.sin((TAU * t) / 7);
      break;
    }
    default:
      break;
  }

  // Idle life on top of every motion.
  lean += 0.007 * style.sway * swayWave;
  if (style.float > 0) lift += -0.025 * span * style.float * (0.5 + 0.5 * Math.sin((TAU * t) / 2.6));
  // Pose change: a short squash-and-stretch.
  const pop = Math.sin(Math.PI * Math.min(1, popIn)) * 0.035;
  sy *= 1 + pop;
  sx *= 1 - pop * 0.5;

  const talkNod = talking * 0.018;
  const jelly = style.jelly;
  const result: RigOffsets = {
    sx: 1 + (sx - 1) * amp,
    sy: 1 + (sy - 1) * amp,
    lift: lift * amp,
    dx: 0,
    stretch: (u) => amp * (0.013 * breathAmp * breath * bell(u, 0.55, 0.22) + talkNod * bell(u, 0.82, 0.16)),
    widen: (u) => amp * 0.008 * breathAmp * breath * bell(u, 0.45, 0.25),
    bend: (u) =>
      amp *
      (lean * u ** 1.6 +
        wobble * u ** 1.2 * Math.sin(TAU * 0.5 * u) +
        jelly * 0.01 * Math.sin(TAU * 0.9 * t - 4 * u) * u +
        talking * 0.004 * u * u),
  };
  return result;
}

/** The three coins tossed when paying: progress 0 → 1 of each, by seconds since paying began. */
export function payCoins(since: number): number[] {
  return [0.3, 0.52, 0.74].map((start) => Math.min(1, Math.max(0, (since - start) / 0.55)));
}

/** A natural talking rhythm when no voice audio is playing (syllables with phrase pauses). */
export function syllableOpenness(t: number): number {
  const phrase = Math.sin(TAU * 0.45 * t) > -0.6 ? 1 : 0;
  const syllable = 0.5 + 0.5 * Math.sin(TAU * 4.3 * t + 0.8 * Math.sin(TAU * 1.3 * t));
  return phrase * syllable ** 1.4 * (0.65 + 0.35 * Math.sin(TAU * 0.9 * t));
}
