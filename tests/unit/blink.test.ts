import { describe, expect, it } from 'vitest';
import { blinkAmount, blinkBox, blinkStage, closeEyes } from '../../src/components/blink';
import type { PaintedEye } from '../../src/content/art';

const SKIN = [200, 140, 100, 255];
const WHITE = [250, 250, 250, 255];
const DARK = [20, 10, 10, 255];

/** A face of plain skin with one painted eye: white inside the ellipse, a dark lash line on top. */
function face(eye: PaintedEye, width = 80, height = 80) {
  const px = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const u = (x + 0.5 - eye.cx) / eye.rx;
      const s = Math.abs(u) < 1 ? Math.sqrt(1 - u * u) : -1;
      const top = eye.cy - eye.up * s;
      const bottom = eye.cy + eye.down * s;
      const inEye = s > 0 && y + 0.5 >= top && y + 0.5 <= bottom;
      const colour = !inEye ? SKIN : y + 0.5 < top + eye.lash ? DARK : WHITE;
      px.set(colour, (y * width + x) * 4);
    }
  }
  return { px, width, height };
}

const EYE: PaintedEye = { cx: 40, cy: 45, rx: 16, up: 10, down: 10, lash: 3 };

describe('blinking', () => {
  it('leaves the painting untouched while the eyes are open', () => {
    const { px, width, height } = face(EYE);
    const box = blinkBox([EYE], width, height);
    const crop = new Uint8ClampedArray(box.width * box.height * 4);
    for (let y = 0; y < box.height; y += 1) crop.set(px.subarray(((box.y + y) * width + box.x) * 4, ((box.y + y) * width + box.x + box.width) * 4), y * box.width * 4);
    expect(closeEyes(crop, box, [EYE], 0)).toEqual(crop);
  });

  it('shut, no white of the eye is left and the lash line lies along the bottom; the rest of the face is unchanged', () => {
    const { px, width, height } = face(EYE);
    const box = { x: 0, y: 0, width, height };
    const shut = closeEyes(px, box, [EYE], 1);
    const at = (a: Uint8ClampedArray, x: number, y: number) => Array.from(a.subarray((y * width + x) * 4, (y * width + x) * 4 + 4));
    let white = 0;
    for (let i = 0; i < shut.length; i += 4) if (shut[i]! > 240) white += 1;
    expect(white).toBe(0);
    // The lash line now sits just above the bottom of the eye, at its centre column.
    expect(at(shut, 40, EYE.cy + EYE.down - 2)).toEqual(DARK);
    // Beside and below the eye: exactly the painting.
    expect(at(shut, 10, 45)).toEqual(at(px, 10, 45));
    expect(at(shut, 40, EYE.cy + EYE.down + 3)).toEqual(at(px, 40, EYE.cy + EYE.down + 3));
  });

  it('a blink closes quickly, holds a beat and opens again', () => {
    const stages = [0, 40, 100, 130, 180, 230, 300].map((ms) => blinkStage(blinkAmount(ms)));
    expect(stages).toEqual([-1, 0, 1, 1, 0, -1, -1]);
  });
});
