/**
 * Where the end card's iris sits on screen. Shared by the page (the iris circle and the card, see
 * EndingScene) and the camera (which puts the door tag in the circle's centre at the right size).
 *  - most screens: a circle above the card;
 *  - portrait phones: a bigger circle (the tag stays readable);
 *  - short landscape screens: the circle on the left, the card on the right.
 */
export interface IrisLayout {
  /** Circle centre, as a share of the screen width / height. */
  readonly x: number;
  readonly y: number;
  /** Circle diameter in CSS pixels. */
  readonly d: number;
  /** The card sits beside the circle (short landscape screens). */
  readonly side: boolean;
}

export function irisLayout(width: number, height: number): IrisLayout {
  const aspect = width / Math.max(1, height);
  if (height < 560 && aspect > 1.3) return { x: 0.3, y: 0.5, d: Math.min(height * 0.8, width * 0.48), side: true };
  if (aspect < 0.75) return { x: 0.5, y: 0.35, d: width * 0.8, side: false };
  return { x: 0.5, y: 0.38, d: Math.min(width, height) * 0.54, side: false };
}

/** The whole tag (plank, rope and nail) fits in a circle this wide, metres. */
export const IRIS_TAG_M = 0.95;
