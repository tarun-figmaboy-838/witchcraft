/**
 * Gameplay timings in milliseconds. Timed phases advance via the PhaseDirector
 * (src/game/usePhaseDirector.ts); visuals use the same values for CSS transitions so
 * the animation and the state change finish together. Nothing here affects answers.
 */
import type { Phase } from '../game/state';

export interface PhaseTiming {
  readonly normal: number;
  readonly reduced: number;
}

/** Phases that end on their own after a fixed time. All other phases wait for the player. */
export const TIMED_PHASES: Partial<Record<Phase, PhaseTiming>> = {
  /** Customer walks up (≈ 3.7 s after a swap, 0.7 s for the first) and states the order while
   *  the portions they can use stand on the counter: the tray opens after this, so there is time
   *  to see every bottle. */
  orderDialogue: { normal: 6500, reduced: 500 },
  /** Liquid pours in or is scooped out. Input waits so one tap = one portion. */
  pouring: { normal: 3600, reduced: 150 },
  /** Customer drinks before the result shows. */
  serving: { normal: 2200, reduced: 450 },
  /** Correct-potion celebration before the coins can be collected. */
  success: { normal: 2800, reduced: 700 },
};

/** How long the portion bottles stand on the counter before the jug comes in by itself (the
 *  player can bring it sooner by choosing Add or Remove). Café and Help practice. */
export const BOTTLES_SHOW_MS = { normal: 3500, reduced: 400 } as const;

export function phaseDuration(phase: Phase, reducedMotion: boolean): number | null {
  const timing = TIMED_PHASES[phase];
  if (!timing) return null;
  return reducedMotion ? timing.reduced : timing.normal;
}

/**
 * The customer must be standing at the counter before they speak: the speech bubble and the
 * order's voice line wait this long after a new order starts (walk-in ≈ 2.4 s; the first customer
 * is already in the café and just settles).
 */
export function arrivalDelayMs(orderIndex: number, reducedMotion: boolean): number {
  if (reducedMotion) return 150;
  // Later customers: the previous one walks out (CUSTOMER_SWAP_MS), then the 2.6 s walk-in.
  return orderIndex === 0 ? 700 : 3700;
}

/** Customer walk-out before the next customer walks in (presentation only). */
export const CUSTOMER_SWAP_MS = 1100;
