/**
 * The hanging tag on the café door (the painted blank plank, props/door-tag) with real text on
 * both faces — OPEN on one, CLOSED on the other — and the comic sneeze puffs that burst out
 * around the door. Both follow the pure acting functions in acting.ts.
 */
import { useEffect, useMemo, useRef } from 'react';
import type { MutableRefObject } from 'react';
import { useFrame, useLoader } from '@react-three/fiber';
import * as THREE from 'three';
import { assetUrl } from '../../content/assets';
import type { ArtManifest } from '../../content/art';
import { BEATS, DOOR_TAG, ENDING_CARD } from '../../content/ending';
import type { DoorGeometry } from '../world3d/Cafe';
import type { SceneClock } from '../world3d/paint';
import { tagGlow, tagSpin, tagSwing } from './acting';

/** Measured on the painting (share of its size): the nail, and the plank's flat face. */
const NAIL_Y = 0.03;
const FACE = { x0: 0.13, x1: 0.87, y0: 0.56, y1: 0.93 } as const;

/** Where the tag hangs in door-leaf coordinates, and its plank centre (for the camera). */
export function tagLayout(art: ArtManifest, door: DoorGeometry) {
  const img = art.layers['props/door-tag']!;
  const w = DOOR_TAG.width;
  const h = (w * img.height) / img.width;
  const nail = new THREE.Vector3(DOOR_TAG.across * door.w, DOOR_TAG.up * door.h, 0.02);
  const plankDrop = (((FACE.y0 + FACE.y1) / 2) - NAIL_Y) * h;
  /** The plank's centre in world space with the door shut. */
  const plankWorld = new THREE.Vector3(door.x0 + nail.x, door.y0 + nail.y - plankDrop, door.z + nail.z);
  return { w, h, nail, plankWorld };
}

/** Canvas size of one face's lettering (same shape as the plank's flat face). */
const FACE_PX = { w: 1024, h: 420 } as const;

/**
 * The words on one face as real text, drawn like a chunky sticker so they read at a glance: the
 * game's chunky label font, a dark rim, a cream outline, then the bold colour.
 */
function drawFace(ctx: CanvasRenderingContext2D, word: string, small: string, color: string) {
  const { width: W, height: H } = ctx.canvas;
  ctx.clearRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  const big = (size: number) => `${size}px "Lilita One", "Nunito", system-ui, sans-serif`;
  let size = 250;
  ctx.font = big(size);
  while (ctx.measureText(word).width > W * 0.84 && size > 80) {
    size -= 6;
    ctx.font = big(size);
  }
  const y = H * 0.4;
  ctx.lineWidth = size * 0.2;
  ctx.strokeStyle = '#2b1206';
  ctx.strokeText(word, W / 2, y);
  ctx.lineWidth = size * 0.1;
  ctx.strokeStyle = '#fff4dc';
  ctx.strokeText(word, W / 2, y);
  ctx.fillStyle = color;
  ctx.fillText(word, W / 2, y);
  ctx.font = '900 62px "Nunito", system-ui, sans-serif';
  ctx.lineWidth = 12;
  ctx.strokeStyle = '#fff4dc';
  ctx.strokeText(small, W / 2, H * 0.84);
  ctx.fillStyle = '#3a1a0c';
  ctx.fillText(small, W / 2, H * 0.84);
}

function useFaceTexture(word: string, small: string, color: string): THREE.CanvasTexture {
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = FACE_PX.w;
    canvas.height = FACE_PX.h;
    drawFace(canvas.getContext('2d')!, word, small, color);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }, [word, small, color]);
  // Redraw once the web fonts are ready (the first draw may have used a fallback).
  useEffect(() => {
    let alive = true;
    void Promise.all([document.fonts.load('250px "Lilita One"'), document.fonts.load('900 62px Nunito')])
      .catch(() => undefined)
      .then(() => {
        if (!alive) return;
        drawFace((texture.image as HTMLCanvasElement).getContext('2d')!, word, small, color);
        texture.needsUpdate = true;
      });
    return () => {
      alive = false;
      texture.dispose();
    };
  }, [texture, word, small, color]);
  return texture;
}

interface TagProps {
  readonly art: ArtManifest;
  readonly clock: MutableRefObject<SceneClock>;
  readonly door: DoorGeometry;
  readonly reducedMotion: boolean;
}

/** Rendered inside the door leaf's hinge group (it swings with the door). */
export function DoorTag({ art, clock, door, reducedMotion }: TagProps) {
  const [plank, glowTex] = useLoader(THREE.TextureLoader, [assetUrl(art.layers['props/door-tag']!.src), assetUrl(art.layers['fx/magic-glow']!.src)]);
  plank!.colorSpace = THREE.SRGBColorSpace;
  glowTex!.colorSpace = THREE.SRGBColorSpace;
  const open = useFaceTexture(ENDING_CARD.tagOpen, ENDING_CARD.tagOpenSmall, '#1f8a4f');
  const closed = useFaceTexture(ENDING_CARD.tagClosed, ENDING_CARD.tagClosedSmall, '#d0153f');
  const { w, h, nail } = tagLayout(art, door);
  const pivot = useRef<THREE.Group>(null);
  const glow = useRef<THREE.MeshBasicMaterial>(null);
  // The plank and the text plane, hung from the nail.
  const plankY = -(0.5 - NAIL_Y) * h;
  const faceW = (FACE.x1 - FACE.x0) * w;
  const faceH = (FACE.y1 - FACE.y0) * h;
  const faceX = ((FACE.x0 + FACE.x1) / 2 - 0.5) * w;
  const faceY = -(((FACE.y0 + FACE.y1) / 2) - NAIL_Y) * h;

  useFrame(() => {
    const t = clock.current.t;
    const spin = tagSpin(t);
    if (pivot.current) {
      pivot.current.rotation.set(0, spin, tagSwing(t, reducedMotion));
      // Spinning, it swings out from the door (it never cuts through the wood).
      pivot.current.position.set(nail.x, nail.y, nail.z + (w / 2 + 0.02) * Math.abs(Math.sin(spin)));
    }
    if (glow.current) glow.current.opacity = tagGlow(t) * 0.75;
  });

  const face = (texture: THREE.Texture, back: boolean) => (
    <group rotation-y={back ? Math.PI : 0}>
      {/* Render order: the lettering always draws over its plank (both are see-through). */}
      <mesh position={[0, plankY, 0.002]} renderOrder={2}>
        <planeGeometry args={[w, h]} />
        <meshBasicMaterial map={plank} transparent alphaTest={0.05} />
      </mesh>
      <mesh position={[faceX, faceY, 0.004]} renderOrder={3}>
        <planeGeometry args={[faceW, faceH]} />
        <meshBasicMaterial map={texture} transparent depthWrite={false} toneMapped={false} />
      </mesh>
    </group>
  );

  return (
    <>
      <group ref={pivot} position={[nail.x, nail.y, nail.z]}>
        {face(open, false)}
        {face(closed, true)}
      </group>
      {/* Willa's magic flipping the tag: a painted glow behind it (a halo), additive (no edges). */}
      <mesh position={[nail.x, nail.y + faceY, nail.z - 0.01]} renderOrder={1}>
        <planeGeometry args={[w * 1.9, w * 1.9]} />
        <meshBasicMaterial ref={glow} map={glowTex} transparent opacity={0} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
      </mesh>
    </>
  );
}

/**
 * The sneeze blasts out of the gaps round the shut door: where each puff comes out (door-relative:
 * x across, y up), which way it flies (metres), how big it grows, a tiny delay, and whether it is
 * the mirrored painting (so no two neighbours look alike).
 */
const PUFFS: readonly { readonly x: number; readonly y: number; readonly s: number; readonly dx: number; readonly dy: number; readonly delay: number; readonly flip: boolean }[] = [
  // over the top of the door
  { x: 0.18, y: 1.02, s: 0.6, dx: -0.28, dy: 0.42, delay: 0.02, flip: false },
  { x: 0.55, y: 1.04, s: 0.76, dx: 0.05, dy: 0.55, delay: 0, flip: true },
  { x: 0.88, y: 1.02, s: 0.58, dx: 0.3, dy: 0.4, delay: 0.04, flip: false },
  // the hinge side and the latch side
  { x: -0.05, y: 0.74, s: 0.7, dx: -0.55, dy: 0.18, delay: 0.01, flip: true },
  { x: -0.06, y: 0.32, s: 0.64, dx: -0.6, dy: 0.02, delay: 0.05, flip: false },
  { x: 1.05, y: 0.7, s: 0.72, dx: 0.55, dy: 0.2, delay: 0.03, flip: false },
  { x: 1.06, y: 0.3, s: 0.62, dx: 0.6, dy: 0, delay: 0.06, flip: true },
  // under the door
  { x: 0.3, y: 0.01, s: 0.48, dx: -0.35, dy: -0.04, delay: 0.07, flip: false },
  { x: 0.72, y: 0.01, s: 0.5, dx: 0.35, dy: -0.04, delay: 0.08, flip: true },
];
/** How long a puff lasts (seconds). */
const PUFF_LIFE = 1.9;

const fade = (a: number, b: number, x: number) => {
  const k = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return k * k * (3 - 2 * k);
};

/** The comic sneeze: painted puffs blast out round the door, slow down, swell and thin away. */
export function SneezePuffs({ art, clock, door }: { art: ArtManifest; clock: MutableRefObject<SceneClock>; door: DoorGeometry }) {
  const img = art.layers['props/sneeze-puff']!;
  const tex = useLoader(THREE.TextureLoader, assetUrl(img.src));
  tex.colorSpace = THREE.SRGBColorSpace;
  const meshes = useRef<THREE.Mesh[]>([]);
  useFrame(() => {
    const t = clock.current.t;
    meshes.current.forEach((m, i) => {
      const p = PUFFS[i]!;
      const d = t - BEATS.sneeze - p.delay;
      m.visible = d > 0 && d < PUFF_LIFE;
      if (!m.visible) return;
      const k = d / PUFF_LIFE;
      // The blast: out fast, then slowing (like air from a gap); afterwards a slow drift and rise.
      const burst = 1 - Math.exp(-d * 7);
      const travel = burst + 0.35 * k;
      const size = p.s * (0.22 + 0.78 * burst + 0.22 * k);
      m.scale.set(p.flip ? -size : size, size, 1);
      m.position.set(door.x0 + p.x * door.w + p.dx * travel, door.y0 + p.y * door.h + p.dy * travel + 0.12 * k * k, door.z + 0.16 + i * 0.01 + 0.3 * burst);
      m.rotation.z = (p.flip ? 1 : -1) * (0.35 * burst + 0.25 * k);
      (m.material as THREE.MeshBasicMaterial).opacity = fade(0, 0.05, d) * (1 - fade(0.35, 1, k));
    });
  });
  return (
    <>
      {PUFFS.map((_, i) => (
        <mesh key={i} ref={(m) => m && (meshes.current[i] = m)} visible={false} renderOrder={3}>
          <planeGeometry args={[1, img.height / img.width]} />
          <meshBasicMaterial map={tex} transparent depthWrite={false} opacity={0} />
        </mesh>
      ))}
    </>
  );
}
