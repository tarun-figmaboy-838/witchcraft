/**
 * Blinking for the painted characters, made from the painting itself (no drawn eyelids).
 *
 * Each eye is an outline fitted to the painting (its top and bottom curves). To close it, every
 * pixel column is remapped vertically: the skin just above the eye stretches down as the upper
 * lid, the painted lash line rides down on the lid's edge, and the eye below the lid stays as
 * painted (half closed). Shut, the eye is its own curved lash line on skin. Above and beside the
 * eye the map is the identity, so the closed eye blends into the painting with no seam.
 *
 * Pure pixel code (RGBA arrays), shared by the game and the art preview script.
 */
import type { PaintedEye } from '../content/art';

type Eye = PaintedEye;

export interface PixelBox {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** Skin above the eye stretched down as the upper lid (share of the eye's height, + px). */
const SKIN_ABOVE = 0.35;
const skinShare = (e: Eye) => e.skin ?? SKIN_ABOVE;

/** One pixel column of an eye (box rows), or null outside it. */
function column(e: Eye, x: number) {
  const u = (x + 0.5 - e.cx) / e.rx;
  if (Math.abs(u) >= 1) return null;
  const s = Math.sqrt(1 - u * u);
  const mid = e.cy + (e.tilt ?? 0) * (x + 0.5 - e.cx);
  const top = mid - e.up * s;
  const bottom = mid + e.down * s;
  const lash = Math.min(bottom - top, Math.max(1.5, e.lash * (0.55 + 0.45 * s)));
  return { top, bottom, lash, above: skinShare(e) * (bottom - top) + 3 };
}

/** The pixels a blink can touch: every eye with the skin above it. */
export function blinkBox(eyes: readonly Eye[], width: number, height: number): PixelBox {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const e of eyes) {
    x0 = Math.min(x0, e.cx - e.rx);
    x1 = Math.max(x1, e.cx + e.rx);
    const slant = Math.abs(e.tilt ?? 0) * e.rx;
    y0 = Math.min(y0, e.cy - slant - e.up - skinShare(e) * (e.up + e.down) - 3);
    y1 = Math.max(y1, e.cy + slant + e.down);
  }
  const x = Math.max(0, Math.floor(x0) - 1);
  const y = Math.max(0, Math.floor(y0) - 1);
  return { x, y, width: Math.min(width, Math.ceil(x1) + 2) - x, height: Math.min(height, Math.ceil(y1) + 3) - y };
}

/**
 * The box's pixels (RGBA, row-major, `box.width` wide) with every eye closed by `amount`
 * (0 = open, 1 = shut). `src` is the same box of the open painting. Per column: the skin above
 * stretches down as the lid, the lash line rides on its edge, the eye below stays as painted;
 * shut, the lash line lies along the bottom of the eye.
 */
export function closeEyes(src: Uint8ClampedArray, box: PixelBox, eyes: readonly Eye[], amount: number): Uint8ClampedArray<ArrayBuffer> {
  const out = new Uint8ClampedArray(src);
  const b = Math.min(1, Math.max(0, amount));
  if (b === 0) return out;
  const w = box.width;
  const h = box.height;
  // Linear sample of column `srcCol` at box row `y` (clamped) into `out` at (`col`, `row`).
  const copy = (col: number, y: number, row: number, srcCol = col) => {
    const yc = Math.min(h - 1, Math.max(0, y));
    const r0 = Math.floor(yc);
    const r1 = Math.min(h - 1, r0 + 1);
    const f = yc - r0;
    const a = (r0 * w + srcCol) * 4;
    const c = (r1 * w + srcCol) * 4;
    const o = (row * w + col) * 4;
    for (let k = 0; k < 4; k += 1) out[o + k] = src[a + k]! * (1 - f) + src[c + k]! * f;
  };
  for (const e of eyes) {
    const local: Eye = { ...e, cx: e.cx - box.x, cy: e.cy - box.y };
    const first = Math.max(0, Math.floor(local.cx - e.rx));
    const last = Math.min(w - 1, Math.ceil(local.cx + e.rx));
    for (let col = first; col <= last; col += 1) {
      const c = column(local, col);
      if (!c) continue;
      const { top, bottom, lash, above } = c;
      // Where this column's lid skin comes from (itself, or the nearest clean column).
      const skinCol = e.skinCols ? Math.min(Math.max(col, e.skinCols[0] - box.x), e.skinCols[1] - box.x) : col;
      const skin = skinCol === col ? null : column(local, skinCol);
      // The lid's edge comes down until the lash line lies along the bottom of the eye.
      const lid = top + b * (bottom - lash - top);
      const start = Math.max(0, Math.floor(top - above));
      const end = Math.min(h - 1, Math.ceil(lid + lash));
      for (let row = start; row <= end; row += 1) {
        const y = row + 0.5;
        let from: number;
        if (y < top - above) continue;
        else if (y < lid) {
          const f = (y - (top - above)) / Math.max(1e-3, lid - (top - above));
          if (skin) copy(col, skin.top - skin.above + f * skin.above - 0.5, row, skinCol);
          else copy(col, top - above + f * above - 0.5, row);
          continue;
        } else if (y < lid + lash) from = top + (y - lid);
        else continue;
        copy(col, from - 0.5, row);
      }
    }
  }
  return out;
}

/** Blink amount over time (ms since the blink began): quick close, a beat shut, softer open. */
export function blinkAmount(ms: number): number {
  if (ms < 0) return 0;
  if (ms < 75) return ms / 75;
  if (ms < 135) return 1;
  if (ms < 240) return 1 - (ms - 135) / 105;
  return 0;
}

/** Time to the next blink (ms): every few seconds, now and then a quick double blink. */
export function nextBlinkDelay(random: () => number = Math.random): number {
  return random() < 0.18 ? 300 : 2400 + random() * 3600;
}

/** Painted stages drawn during a blink: half shut and shut. */
export const BLINK_STAGES = [0.5, 1] as const;

/** Which stage to draw for a blink amount (-1: eyes open). */
export function blinkStage(amount: number): number {
  if (amount < 0.25) return -1;
  return amount < 0.75 ? 0 : 1;
}
