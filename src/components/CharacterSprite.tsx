/**
 * A painted character, animated by a small 2D rig on a canvas.
 *
 * Only the four poses painted together (idle · talk · happy · oops) are the same drawing of the
 * character, so motion is not made by swapping whole frames (that made characters "jump" or
 * look redrawn). Instead:
 *  - the body is one painted image bent smoothly every frame: breathing, sway, walking bob,
 *    happy hops, a mishap wobble, a sip; jelly characters wobble, ghosts float (see rig.ts);
 *  - talking swaps only the mouth: the "talk" mouth is aligned to the "idle" face and blended in
 *    through a feathered ellipse, opened by the voice-over loudness (lip-sync) or, without
 *    audio, by a natural syllable rhythm;
 *  - reactions (happy / oops) cross-fade with a squash so the change reads as acting.
 * Drawing lives in rigRender.ts (shared with the sprite exporter). Missing art falls back to a
 * simple placeholder.
 */
import { useEffect, useRef } from 'react';
import type { CSSProperties } from 'react';
import { audio } from '../audio/AudioEngine';
import { isTalking } from '../audio/talking';
import { assetUrl } from '../content/assets';
import { WORLD_HEIGHT_M, layerUrl, useArt } from '../content/art';
import { clearSpriteReady, markSpriteReady } from '../game/spriteReady';
import type { CharacterId } from '../game/types';
import { RIG_STYLE, poseOffsets, syllableOpenness } from './rig';
import type { RigMotion } from './rig';
import { CANVAS_PAD, bodySpan, buildMouthPatch, composePose, drawWarped } from './rigRender';
import { tintedBottleCanvas } from './PotionBottle';
import { ALL_POSES } from './rigRender';
import type { PoseName } from './rigRender';

export type Expression = 'idle' | 'talk' | 'happy' | 'oops';
export type Motion = RigMotion;

interface Props {
  readonly id: CharacterId;
  readonly expression?: Expression;
  readonly motion?: Motion;
  /** Height of one metre as a CSS length (e.g. "40cqh"). */
  readonly metre: string;
  readonly label?: string;
  readonly className?: string;
  readonly style?: CSSProperties;
  /** Mirror horizontally (face the other way). */
  readonly flip?: boolean;
  /** Potion colour of the bottle this character drinks from (the order's potion). */
  readonly drinkColor?: string;
  /**
   * Which way to face, for characters painted from two angles (Willa): toward the player, or
   * turned toward the customer. Changing it cross-fades like turning.
   */
  readonly facing?: 'viewer' | 'customer';
  /** Walking away from the viewer (leaving through the door): the painted back-view walk. */
  readonly away?: boolean;
  /** Marks this key in spriteReady once the painted frames are loaded (see game/spriteReady). */
  readonly readyKey?: string;
}

const POSE_NAMES = ALL_POSES;
/** Pose changes swap instantly (blending two different paintings looks like a ghosted double
 * exposure); the squash-and-pop on every pose change sells the swap. */
const FADE_MS = 1;

const imageCache = new Map<string, Promise<HTMLImageElement | null>>();
function loadImage(url: string): Promise<HTMLImageElement | null> {
  let p = imageCache.get(url);
  if (!p) {
    p = new Promise((resolve) => {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = url;
    });
    imageCache.set(url, p);
  }
  return p;
}

export function CharacterSprite({ id, expression = 'idle', motion = 'idle', metre, label, className, style, flip = false, drinkColor = '#b48cf0', facing = 'viewer', readyKey, away = false }: Props) {
  const art = useArt();
  const data = art?.characters[id];
  const rootRef = useRef<HTMLDivElement>(null);
  // A new sprite for this key is not on screen until its frames load again.
  useEffect(() => () => {
    if (readyKey) clearSpriteReady(readyKey);
  }, [readyKey]);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const live = useRef({ expression, motion, facing, away });
  live.current = { expression, motion, facing, away };
  const bottleUrl = layerUrl(art, 'ui/potion-bottle');
  const liquidUrl = layerUrl(art, 'ui/potion-bottle-liquid');

  useEffect(() => {
    const canvas = canvasRef.current;
    const root = rootRef.current;
    if (!data || !canvas || !root) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;
    let alive = true;
    let raf = 0;
    const imgs: Partial<Record<PoseName, HTMLImageElement>> = {};
    let patch: HTMLCanvasElement | null = null;
    let patchSide: HTMLCanvasElement | null = null;
    let side = false;
    let prevSide = false;
    let flask: HTMLCanvasElement | null = null;

    // Source-resolution composite of the current pose (+ mouth); warped onto the canvas.
    const src = document.createElement('canvas');
    src.width = data.width;
    src.height = data.height;
    const sctx = src.getContext('2d')!;

    const rigStyle = RIG_STYLE[id];
    const phase = (id.charCodeAt(0) * 0.37) % (Math.PI * 2);
    let pose: PoseName = 'idle';
    let prevPose: PoseName = 'idle';
    let poseChangedAt = -1e9;
    let motionName: Motion = live.current.motion;
    let motionStart = performance.now();
    let open = 0;
    let lastKey = '';
    let width = 0;
    let height = 0;

    const resize = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const r = canvas.getBoundingClientRect();
      width = Math.max(1, Math.round(r.width * dpr));
      height = Math.max(1, Math.round(r.height * dpr));
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
    };
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    resize();

    void Promise.all(POSE_NAMES.map((name) => (data.frames[name] ? loadImage(assetUrl(data.frames[name])) : Promise.resolve(null)))).then((loaded) => {
      if (!alive) return;
      loaded.forEach((img, i) => {
        if (img) imgs[POSE_NAMES[i]!] = img;
      });
      if (imgs.talk && data.mouth) patch = buildMouthPatch(imgs.talk, data.mouth);
      if (imgs['side-talk'] && data.mouthSide) patchSide = buildMouthPatch(imgs['side-talk'], data.mouthSide);
      root.dataset.ready = 'true';
      if (readyKey) markSpriteReady(readyKey);
    });
    // The drink: the painted bottle tinted to the order's potion (same potion as the jug).
    if (bottleUrl) {
      void Promise.all([loadImage(bottleUrl), liquidUrl ? loadImage(liquidUrl) : Promise.resolve(null)]).then(([bottle, liquid]) => {
        if (alive && bottle) flask = tintedBottleCanvas(bottle, liquid, drinkColor);
      });
    }

    const compose = (now: number) => {
      const fade = Math.min(1, (now - poseChangedAt) / FADE_MS);
      const key = `${pose}|${prevPose}|${side}|${prevSide}|${fade.toFixed(2)}|${open.toFixed(2)}`;
      if (key === lastKey) return;
      lastKey = key;
      // Facing the customer: the side-angle paintings (and their own mouth patch) stand in for the
      // front ones; a turn cross-fades from the previous angle.
      const view = (useSide: boolean) =>
        useSide && imgs['side-idle']
          ? {
              frames: { ...imgs, idle: imgs['side-idle'], talk: imgs['side-talk'] ?? imgs['side-idle'], happy: imgs['side-happy'] ?? imgs['side-idle'], oops: imgs['side-oops'] ?? imgs['side-idle'] },
              patch: patchSide,
              mouth: data.mouthSide,
            }
          : { frames: imgs, patch, mouth: data.mouth };
      if (fade < 1 && side !== prevSide) {
        composePose(sctx, view(prevSide), prevPose, prevPose, 1, 0);
        sctx.globalAlpha = 1;
        const tmp = document.createElement('canvas');
        tmp.width = src.width;
        tmp.height = src.height;
        composePose(tmp.getContext('2d')!, view(side), pose, pose, 1, open);
        sctx.globalAlpha = fade;
        sctx.drawImage(tmp, 0, 0);
        sctx.globalAlpha = 1;
        return;
      }
      composePose(sctx, view(side), pose, prevPose, fade, open);
    };

    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (!imgs.idle || width < 2) return;
      const reduced = document.documentElement.classList.contains('reduced-motion') || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const { expression: expr, motion: mo, facing: face } = live.current;
      const wantSide = face === 'customer' && Boolean(imgs['side-idle']);
      if (wantSide !== side) {
        prevSide = side;
        side = wantSide;
        prevPose = pose;
        poseChangedAt = now;
      }
      const voiced = audio.speaker === id;
      // Talking while their voice plays OR while their bubble's words are appearing.
      const speaking = voiced || isTalking(id);
      // Painted action poses (full pose sheets): walking alternates the two steps, drinking and
      // paying show their own painting; otherwise the expression (talk = idle + moving mouth).
      const action: PoseName | null =
        mo === 'walk' && live.current.away && imgs['back-a'] && imgs['back-b']
          ? Math.floor((now - motionStart) / 260) % 2 === 0
            ? 'back-a'
            : 'back-b'
          : mo === 'walk' && imgs['walk-a'] && imgs['walk-b']
          ? Math.floor((now - motionStart) / 260) % 2 === 0
            ? 'walk-a'
            : 'walk-b'
          : mo === 'still' && imgs.drink
            ? 'drink'
            : mo === 'pay' && (imgs.pay ?? imgs.cast)
              ? imgs.pay
                ? 'pay'
                : 'cast'
              : null;
      const nextPose: PoseName = action ?? (speaking && (expr === 'idle' || expr === 'talk') ? 'talk' : expr);
      if (nextPose !== pose) {
        // idle ⇄ talk share the same drawing, and walk steps swap instantly (no cross-fade).
        const sameDrawing =
          ((nextPose === 'idle' || nextPose === 'talk') && (pose === 'idle' || pose === 'talk')) ||
          (nextPose.startsWith('walk') && pose.startsWith('walk')) ||
          (nextPose.startsWith('back') && pose.startsWith('back'));
        prevPose = pose;
        pose = nextPose;
        if (!sameDrawing) poseChangedAt = now;
      }
      // Willa's magic wand effect follows the wand tip of the pose on screen (see .wand-fx).
      if (id === 'willa') {
        const wand = `${side ? 'side-' : ''}${pose === 'talk' ? 'idle' : pose}`;
        if (root.dataset.wand !== wand) root.dataset.wand = wand;
      }
      if (mo !== motionName) {
        motionName = mo;
        motionStart = now;
      }

      // Mouth openness: voice loudness while this character speaks, else a syllable rhythm.
      let target = 0;
      if (pose === 'talk' || (pose === 'idle' && speaking)) {
        target = voiced ? Math.min(1, Math.max(0, (audio.voiceLevel() - 0.03) / 0.16)) : syllableOpenness(now / 1000 + phase);
      }
      open += (target - open) * (target > open ? 0.55 : 0.3);
      const shown = open < 0.04 ? 0 : open;
      const keepOpen = open;
      open = shown;
      compose(now);
      open = keepOpen;

      const t = now / 1000;
      const since = (now - motionStart) / 1000;
      const fadeIn = Math.min(1, (now - poseChangedAt) / 260);
      const { span } = bodySpan(data);
      const raw = poseOffsets({ motion: motionName, t: t + phase, since, style: rigStyle, talking: shown, reduced, popIn: fadeIn, span });
      // Willa is painted waist-up: her hops stay small so the painting's cut edge never rises
      // above the counter.
      const o = id === 'willa' ? { ...raw, lift: Math.max(raw.lift, -0.035 * span) } : raw;
      // The canvas has headroom around the painting (CANVAS_PAD) so nothing is ever clipped.
      const kk = width / (data.width * (1 + 2 * CANVAS_PAD.x));
      drawWarped(ctx, src, data, o, {
        k: kk,
        origin: { x: data.width * CANVAS_PAD.x * kk, y: data.height * CANVAS_PAD.top * kk },
        // A painted drinking pose already holds its bottle; otherwise the rig adds one.
        flask: motionName === 'still' && !imgs.drink ? flask : null,
        t,
        // In the game the real counter coins fly out of the hands (CoinGroup); the rig's own coins
        // are for the exported sprites only.
        coin: null,
        coins: [],
      });
      root.style.setProperty('--jump', (Math.max(0, -o.lift) / span).toFixed(3));
    };
    raf = requestAnimationFrame(tick);
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [data, id, bottleUrl, liquidUrl, drinkColor, readyKey]);

  const a11y = label ? { role: 'img' as const, 'aria-label': label } : { 'aria-hidden': true as const };
  const classes = ['sprite', `sprite--${id}`, `sprite--${motion}`, flip ? 'is-flipped' : '', className].filter(Boolean).join(' ');

  if (!data) {
    return (
      <div ref={rootRef} className={classes} style={{ ...style, height: `calc(${metre} * ${WORLD_HEIGHT_M[id]})`, aspectRatio: '0.7' }} {...a11y}>
        {art === null && <div className="sprite__placeholder" />}
      </div>
    );
  }

  const canvasHeight = `calc(${metre} * ${WORLD_HEIGHT_M[id]} * ${data.height / data.contentHeight})`;
  return (
    <div
      ref={rootRef}
      className={classes}
      data-pose={expression}
      style={{
        ...style,
        height: canvasHeight,
        aspectRatio: `${data.width} / ${data.height}`,
        ['--foot-x' as string]: `${(data.footX / data.width) * 100}%`,
        ['--base-gap' as string]: `${((data.height - data.baselineY) / data.height) * 100}%`,
        // Where a speech bubble's pointer aims: the mouth (from the rig), and the top of the head.
        ['--speak-x' as string]: `${((data.mouth?.cx ?? data.footX) / data.width) * 100}%`,
        ['--head-y' as string]: `${(data.contentTop / data.height) * 100}%`,
      }}
      {...a11y}
    >
      <div className="sprite__shadow" />
      <canvas ref={canvasRef} className="sprite__canvas" />
      {id === 'willa' && (
        <span className="wand-fx" aria-hidden="true">
          <span className="wand-fx__glow" />
          <span className="wand-fx__star" />
          {[1, 2, 3, 4, 5].map((i) => (
            <span key={i} className={`wand-fx__mote wand-fx__mote--${i}`} />
          ))}
        </span>
      )}
    </div>
  );
}
