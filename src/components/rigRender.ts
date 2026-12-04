/**
 * Drawing for the painted-character rig, shared by the game (CharacterSprite) and the sprite
 * exporter (design/art/pipeline/export-sprites.mjs → rig-export.html), so GIFs match the game.
 *
 *  composePose: the current pose into a source-size canvas — "talk" is idle + the aligned talk
 *               mouth (feathered), so the face never changes drawing; reactions cross-fade;
 *               blinking closes the idle painting's own eyes (blink.ts).
 *  drawWarped:  that source onto the visible canvas in horizontal strips bent by the rig
 *               offsets (breathing, sway, hops, wobble…), plus the potion bottle when drinking.
 */
import type { CharacterFrames, PaintedEye } from '../content/art';
import { BLINK_STAGES, blinkBox, closeEyes } from './blink';
import type { PixelBox } from './blink';
import type { RigOffsets } from './rig';

/** Every painted pose name. Willa's full-body door sheet (the ending) adds wave, thanks, sneeze,
 *  yawn and the back views back-idle / back-wave. */
export type PoseName =
  | 'idle' | 'talk' | 'happy' | 'oops' | 'walk-a' | 'walk-b' | 'drink' | 'pay' | 'cast' | 'back-a' | 'back-b' | 'back-ring'
  | 'side-idle' | 'side-talk' | 'side-happy' | 'side-oops'
  | 'wave' | 'thanks' | 'sneeze' | 'yawn' | 'back-idle' | 'back-wave';
export const ALL_POSES: readonly PoseName[] = [
  'idle', 'talk', 'happy', 'oops', 'walk-a', 'walk-b', 'drink', 'pay', 'cast', 'back-a', 'back-b', 'back-ring',
  'side-idle', 'side-talk', 'side-happy', 'side-oops',
  'wave', 'thanks', 'sneeze', 'yawn', 'back-idle', 'back-wave',
];
export type Mouth = NonNullable<CharacterFrames['mouth']>;
type Img = CanvasImageSource & { width: number; height: number };

const STRIPS = 56;
/** Headroom around the painting on the drawing canvas (share of the painting's size), so hops,
 *  raised arms, effects and bends are never clipped. Keep in sync with .sprite__canvas insets. */
export const CANVAS_PAD = { x: 0.12, top: 0.22 } as const;

/** The talk mouth, aligned to the idle face and feathered (built once per character). */
export function buildMouthPatch(talk: Img, m: Mouth): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.ceil(m.rx * 2);
  c.height = Math.ceil(m.ry * 2);
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  // idle point p shows talk point q = t + s·R(rot)·(p − c)  ⇒  draw talk with the inverse map.
  ctx.translate(m.rx, m.ry);
  ctx.rotate(-m.rot);
  ctx.scale(1 / m.scale, 1 / m.scale);
  ctx.translate(-m.tx, -m.ty);
  ctx.drawImage(talk, 0, 0);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = 'destination-in';
  ctx.translate(m.rx, m.ry);
  ctx.scale(m.rx, m.ry);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  g.addColorStop(0, 'rgba(0,0,0,1)');
  g.addColorStop(0.55, 'rgba(0,0,0,1)');
  g.addColorStop(0.7, 'rgba(0,0,0,0.85)');
  g.addColorStop(0.85, 'rgba(0,0,0,0.4)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(-1, -1, 2, 2);
  return c;
}

/** The idle painting's eyes closing: one patch per blink stage (BLINK_STAGES), drawn at `box`. */
export interface BlinkPatches {
  readonly box: PixelBox;
  readonly stages: readonly HTMLCanvasElement[];
}

/** Blink patches for a painting (built once per character), or null without eyes. */
export function buildBlinkPatches(img: Img, eyes: readonly PaintedEye[] | undefined): BlinkPatches | null {
  if (!eyes?.length) return null;
  try {
    const box = blinkBox(eyes, img.width, img.height);
    const c = document.createElement('canvas');
    c.width = box.width;
    c.height = box.height;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(img, -box.x, -box.y);
    const open = ctx.getImageData(0, 0, box.width, box.height).data;
    const stages = BLINK_STAGES.map((amount) => {
      const stage = document.createElement('canvas');
      stage.width = box.width;
      stage.height = box.height;
      stage.getContext('2d')!.putImageData(new ImageData(closeEyes(open, box, eyes, amount), box.width, box.height), 0, 0);
      return stage;
    });
    return { box, stages };
  } catch {
    // Pixels unreadable (e.g. a cross-origin image): the character simply does not blink.
    return null;
  }
}

export interface PoseImages {
  readonly frames: Partial<Record<PoseName, Img>>;
  readonly patch: HTMLCanvasElement | null;
  readonly mouth: Mouth | undefined;
  /** Eyes closing, for the idle painting (idle and talk). */
  readonly blink?: BlinkPatches | null;
}

/**
 * Draw `pose` (cross-fading from `prev` while fade < 1) with the mouth open by `open` and, on
 * the idle painting, the eyes at blink stage `blink` (-1: open).
 */
export function composePose(sctx: CanvasRenderingContext2D, images: PoseImages, pose: PoseName, prev: PoseName, fade: number, open: number, blink = -1): void {
  const { frames, patch, mouth } = images;
  const lids = blink >= 0 ? images.blink?.stages[blink] : undefined;
  sctx.clearRect(0, 0, sctx.canvas.width, sctx.canvas.height);
  const draw = (name: PoseName, alpha: number) => {
    const base = name === 'talk' ? frames.idle : (frames[name] ?? frames.idle);
    if (!base) return;
    sctx.globalAlpha = alpha;
    sctx.drawImage(base, 0, 0);
    if ((name === 'idle' || name === 'talk') && lids && images.blink) sctx.drawImage(lids, images.blink.box.x, images.blink.box.y);
    if ((name === 'idle' || name === 'talk') && patch && mouth && open > 0.02) {
      sctx.globalAlpha = alpha * open;
      sctx.drawImage(patch, mouth.cx - mouth.rx, mouth.cy - mouth.ry);
    }
  };
  if (fade < 1) draw(prev, 1);
  draw(pose, fade < 1 ? fade : 1);
  sctx.globalAlpha = 1;
}

export interface WarpOptions {
  /** Canvas pixels per source pixel. */
  readonly k: number;
  /** Where the painting's top-left corner sits on the canvas (headroom), in canvas pixels. */
  readonly origin?: { readonly x: number; readonly y: number };
  /** Paying: coin image and each coin's toss progress (0 → 1), or null. */
  readonly coin?: Img | null;
  readonly coins?: readonly number[];
  /** Potion bottle tipped to the mouth (drinking), or null. */
  readonly flask: Img | null;
  /** Seconds, for the sip rhythm. */
  readonly t: number;
}

/** Body span (feet → top of the painting) in source pixels. */
export function bodySpan(data: CharacterFrames): { top: number; base: number; span: number } {
  const top = Math.max(0, data.contentTop - 6);
  return { top, base: data.baselineY, span: data.baselineY - top };
}

export function drawWarped(ctx: CanvasRenderingContext2D, src: CanvasImageSource, data: CharacterFrames, o: RigOffsets, { k, flask, t, coin = null, coins = [], origin = { x: 0, y: 0 } }: WarpOptions): void {
  const { base, span } = bodySpan(data);
  const footX = data.footX;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.setTransform(1, 0, 0, 1, origin.x, origin.y);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  // Below the feet (tail tips, effects) is drawn unbent.
  // Strip edges are snapped to whole device-pixel rows so neighbouring strips meet exactly: no
  // overlap (which shows as bright lines across see-through paint like smoke) and no gaps.
  const snap = (y: number) => Math.round(y + origin.y) - origin.y;
  if (data.height > base) {
    const top = snap((base + o.lift) * k);
    ctx.drawImage(src, 0, base, data.width, data.height - base, footX * k - footX * k * o.sx + o.dx * k, top, data.width * k * o.sx, (data.height - base) * k);
  }
  // The WHOLE painting above the feet is drawn (taller poses — arms up, wings, steam, sparkles —
  // reach above the idle head); the bend weights follow the body (u = 1 at the idle head top).
  let yBottom = (base + o.lift) * k;
  for (let i = 0; i < STRIPS; i += 1) {
    const sy1 = base - (base * i) / STRIPS;
    const sy0 = base - (base * (i + 1)) / STRIPS;
    const u = Math.min(1.35, (base - (sy0 + sy1) / 2) / span); // 0 at the feet → 1 at the head
    const vs = o.sy * (1 + o.stretch(u));
    const hs = o.sx * (1 + o.widen(u));
    const ox = o.dx + o.bend(u) * span;
    const h = (sy1 - sy0) * k * vs;
    const yTop = yBottom - h;
    const top = snap(yTop);
    const rows = snap(yBottom) - top;
    if (rows > 0) ctx.drawImage(src, 0, sy0, data.width, sy1 - sy0, footX * k - footX * k * hs + ox * k, top, data.width * k * hs, rows);
    yBottom = yTop;
  }
  // Paying: gold coins leave the hand (chest height, front) and arc down to the right (the counter).
  if (coin && coins.length) {
    const u = 0.45;
    const hs = o.sx * (1 + o.widen(u));
    const hx = data.footX * k + data.width * 0.18 * k * hs + (o.dx + o.bend(u) * span) * k;
    const hy = (base + o.lift) * k - span * u * k * o.sy;
    const size = span * 0.13 * k;
    coins.forEach((p, i) => {
      if (p <= 0 || p >= 1) return;
      const x = hx + p * span * 0.42 * k + i * size * 0.15;
      const y = hy - Math.sin(Math.PI * p) * span * 0.12 * k + p * p * span * 0.08 * k;
      ctx.save();
      ctx.globalAlpha = p > 0.85 ? (1 - p) / 0.15 : 1;
      ctx.translate(x, y);
      ctx.rotate(p * 7 + i);
      ctx.scale(Math.abs(Math.cos(p * 9 + i)) * 0.7 + 0.3, 1);
      ctx.drawImage(coin, -size / 2, -size / 2, size, size);
      ctx.restore();
    });
  }
  if (flask && data.mouth) {
    const m = data.mouth;
    const u = (base - m.cy) / span;
    const hs = o.sx * (1 + o.widen(u));
    const mx = footX * k + (m.cx - footX) * k * hs + (o.dx + o.bend(u) * span) * k;
    const my = (base + o.lift) * k - (base - m.cy) * k * o.sy;
    // A big comic bottle, its neck at the mouth, the body tipped up and away.
    const bh = Math.max(m.ry * 3.8, span * 0.27) * k;
    const bw = (bh * flask.width) / flask.height;
    ctx.save();
    ctx.translate(mx + m.rx * 0.15 * k, my + m.ry * 0.05 * k);
    ctx.rotate(-1.15 - 0.2 * Math.sin(t * 2.6));
    ctx.drawImage(flask, -bw * 0.5, -bh * 0.12, bw, bh);
    ctx.restore();
  }
}
