/**
 * A painted character standing in the 3D world, animated by the same 2D rig as the café sprites
 * (CharacterSprite): the current painting is bent on a canvas (breathing, sway, walking bob, hops,
 * the pop on a pose change) and talking blends only the mouth patch, driven by the voice-over
 * loudness. The canvas is the texture of a camera-facing billboard with its feet on the ground.
 *
 * Front or back painting follows from where the character faces and where the camera is, so a
 * cut to the reverse shot shows the same moment from behind. Everything is a function of the
 * scene clock (pausing freezes it; Skip jumps it). Presentation only.
 */
import { useEffect, useMemo, useRef } from 'react';
import type { MutableRefObject } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { audio } from '../../audio/AudioEngine';
import { isTalking } from '../../audio/talking';
import { assetUrl } from '../../content/assets';
import { STEP_SECONDS } from '../../content/ending';
import type { ArtCharacterId, ArtManifest } from '../../content/art';
import { RIG_STYLE, poseOffsets, syllableOpenness } from '../../components/rig';
import type { RigMotion } from '../../components/rig';
import { blinkAmount, blinkStage, nextBlinkDelay } from '../../components/blink';
import { CANVAS_PAD, bodySpan, buildBlinkPatches, buildMouthPatch, composePose, drawWarped } from '../../components/rigRender';
import type { PoseImages, PoseName } from '../../components/rigRender';
import type { SceneClock } from '../world3d/paint';

/** What a character does at one moment (the scene computes it from its timeline). */
export interface ActorState {
  readonly visible: boolean;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** The direction the character faces on the ground (x, z). */
  readonly faceX: number;
  readonly faceZ: number;
  /** The front-view painting (idle shows the moving mouth while they speak). */
  readonly pose: PoseName;
  readonly motion: RigMotion;
  /** When the current motion started (scene seconds): hops, steps. */
  readonly motionStart: number;
  /** Turn the billboard flat to the café front (standing in the doorway, so no edge pokes
   *  through the wall). */
  readonly flat?: boolean;
}

/** The back-view painting for a front pose. */
export type BackPose = (pose: PoseName, walking: boolean, secondStep: boolean) => PoseName;

interface Props {
  readonly art: ArtManifest;
  readonly id: ArtCharacterId;
  /** Whose voice moves this mouth (audio speaker / talking id). */
  readonly speaker: string;
  /** World height of the neutral painting, metres. */
  readonly heightM: number;
  readonly clock: MutableRefObject<SceneClock>;
  readonly act: (t: number) => ActorState;
  readonly backPose: BackPose;
  /** Canvas pixels per painting pixel (sharpness vs. texture upload cost). */
  readonly resolution: number;
  /** Texture refreshes per second, at most. */
  readonly fps: number;
  readonly reducedMotion: boolean;
  /** Night tint multiplied over the painting. */
  readonly tint?: string;
}

const POP_SECONDS = 0.26;

function loadImage(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

/** Two paintings are the same drawing (no pop between them): idle/talk, walk steps, back views. */
const sameDrawing = (a: PoseName, b: PoseName) =>
  ((a === 'idle' || a === 'talk') && (b === 'idle' || b === 'talk')) ||
  (a.startsWith('walk') && b.startsWith('walk')) ||
  (a.startsWith('back') && b.startsWith('back'));

export function RigBillboard({ art, id, speaker, heightM, clock, act, backPose, resolution, fps, reducedMotion, tint = '#ffffff' }: Props) {
  const data = art.characters[id]!;
  const { camera } = useThree();
  const group = useRef<THREE.Group>(null);
  const images = useRef<PoseImages | null>(null);

  // Canvas with headroom around the painting (hops and raised arms are never clipped).
  const k = resolution;
  const canvasW = Math.round(data.width * (1 + 2 * CANVAS_PAD.x) * k);
  const canvasH = Math.round(data.height * (1 + CANVAS_PAD.top) * k);
  const metresPerPx = heightM / data.contentHeight;
  const plane = useMemo(() => {
    const w = (canvasW / k) * metresPerPx;
    const h = (canvasH / k) * metresPerPx;
    const feetX = (CANVAS_PAD.x * data.width + data.footX) * k;
    const feetY = (CANVAS_PAD.top * data.height + data.baselineY) * k;
    return { w, h, offX: ((canvasW / 2 - feetX) / k) * metresPerPx, offY: ((feetY - canvasH / 2) / k) * metresPerPx };
  }, [canvasW, canvasH, k, metresPerPx, data]);

  const { ctx, source, sctx, texture } = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = canvasW;
    c.height = canvasH;
    const s = document.createElement('canvas');
    s.width = data.width;
    s.height = data.height;
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.generateMipmaps = false;
    tex.minFilter = THREE.LinearFilter;
    tex.premultiplyAlpha = true;
    return { ctx: c.getContext('2d')!, source: s, sctx: s.getContext('2d')!, texture: tex };
  }, [canvasW, canvasH, data]);
  useEffect(() => () => texture.dispose(), [texture]);

  useEffect(() => {
    let alive = true;
    const names = Object.keys(data.frames) as PoseName[];
    void Promise.all(names.map((n) => loadImage(assetUrl(data.frames[n]!)))).then((loaded) => {
      if (!alive) return;
      const frames: Partial<Record<PoseName, HTMLImageElement>> = {};
      loaded.forEach((img, i) => {
        if (img) frames[names[i]!] = img;
      });
      const patch = frames.talk && data.mouth ? buildMouthPatch(frames.talk, data.mouth) : null;
      const blink = frames.idle ? buildBlinkPatches(frames.idle, data.eyes) : null;
      images.current = { frames, patch, mouth: data.mouth, blink };
    });
    return () => {
      alive = false;
    };
  }, [data]);

  const live = useRef({ painting: 'idle' as PoseName, changedAt: -1e9, open: 0, lastDraw: -1e9, lastKey: '', blinkAt: -1e9, nextBlink: performance.now() + 800 + Math.random() * 2500 });
  const style = RIG_STYLE[id === 'willa-door' ? 'willa' : id];
  const phase = (id.charCodeAt(0) * 0.37 + id.length) % (Math.PI * 2);
  const { span } = bodySpan(data);
  const yaw = useMemo(() => new THREE.Vector3(), []);

  useFrame(() => {
    const g = group.current;
    const imgs = images.current;
    if (!g) return;
    const t = clock.current.t;
    const s = act(t);
    g.visible = s.visible && Boolean(imgs?.frames.idle);
    if (!g.visible || !imgs) return;
    g.position.set(s.x, s.y, s.z);
    yaw.set(camera.position.x - s.x, 0, camera.position.z - s.z);
    g.rotation.set(0, s.flat ? 0 : Math.atan2(yaw.x, yaw.z), 0);

    // Which painting: the camera sees their front if they face it, else their back.
    const facingCamera = s.faceX * yaw.x + s.faceZ * yaw.z >= 0;
    const walking = s.motion === 'walk';
    const secondStep = Math.floor((t - s.motionStart) / STEP_SECONDS) % 2 === 1;
    const voiced = audio.speaker === speaker;
    const speaking = voiced || isTalking(speaker);
    let painting: PoseName;
    if (!facingCamera) painting = backPose(s.pose, walking, secondStep);
    else if (walking && imgs.frames['walk-a'] && imgs.frames['walk-b']) painting = secondStep ? 'walk-b' : 'walk-a';
    else painting = s.pose === 'idle' && speaking ? 'talk' : s.pose;
    if (!imgs.frames[painting] && painting !== 'talk') painting = facingCamera ? 'idle' : backPose('idle', false, false);
    if (!imgs.frames[painting] && painting !== 'talk') painting = 'idle';

    const l = live.current;
    if (painting !== l.painting) {
      if (!sameDrawing(painting, l.painting)) l.changedAt = t;
      l.painting = painting;
    }

    // Throttle texture uploads (real time); a paused clock draws nothing new.
    const now = performance.now();
    if (now - l.lastDraw < 1000 / fps) return;
    let target = 0;
    if (painting === 'talk' || (painting === 'idle' && speaking)) {
      target = voiced ? Math.min(1, Math.max(0, (audio.voiceLevel() - 0.03) / 0.16)) : syllableOpenness(t + phase);
    }
    l.open += (target - l.open) * (target > l.open ? 0.55 : 0.3);
    const open = l.open < 0.04 ? 0 : l.open;
    // Blinking (real time, each character on its own rhythm).
    if (now >= l.nextBlink) {
      l.blinkAt = now;
      l.nextBlink = now + nextBlinkDelay();
    }
    const eyes = blinkStage(blinkAmount(now - l.blinkAt));
    const key = `${painting}|${open.toFixed(2)}|${t.toFixed(3)}|${eyes}`;
    if (key === l.lastKey) return;
    l.lastKey = key;
    l.lastDraw = now;

    composePose(sctx, imgs, painting, painting, 1, open, eyes);
    const offsets = poseOffsets({
      motion: s.motion,
      t: t + phase,
      since: t - s.motionStart,
      style,
      talking: open,
      reduced: reducedMotion,
      popIn: Math.min(1, (t - l.changedAt) / POP_SECONDS),
      span,
    });
    drawWarped(ctx, source, data, offsets, {
      k,
      origin: { x: data.width * CANVAS_PAD.x * k, y: data.height * CANVAS_PAD.top * k },
      flask: null,
      t,
    });
    texture.needsUpdate = true;
  });

  return (
    <group ref={group} visible={false}>
      <mesh position={[plane.offX, plane.offY, 0]} renderOrder={1}>
        <planeGeometry args={[plane.w, plane.h]} />
        <meshBasicMaterial map={texture} color={tint} transparent alphaTest={0.06} premultipliedAlpha side={THREE.DoubleSide} />
      </mesh>
      {/* Soft contact shadow on the ground. */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.03, 0]}>
        <circleGeometry args={[data.width * metresPerPx * 0.3, 20]} />
        <meshBasicMaterial color="#05030d" transparent opacity={0.42} depthWrite={false} />
      </mesh>
    </group>
  );
}
