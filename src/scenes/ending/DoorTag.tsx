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

/** Where the sneeze puffs burst out around the shut door (door-relative), and how big. */
const PUFFS: readonly { readonly x: number; readonly y: number; readonly s: number; readonly dx: number; readonly dy: number }[] = [
  { x: -0.06, y: 0.92, s: 0.75, dx: -0.4, dy: 0.25 },
  { x: 1.06, y: 0.88, s: 0.7, dx: 0.4, dy: 0.25 },
  { x: -0.1, y: 0.5, s: 0.85, dx: -0.5, dy: 0.05 },
  { x: 1.1, y: 0.46, s: 0.8, dx: 0.5, dy: 0.05 },
  { x: 0.5, y: 1.04, s: 0.9, dx: 0, dy: 0.45 },
  { x: 0.2, y: 0.02, s: 0.6, dx: -0.3, dy: -0.05 },
  { x: 0.8, y: 0.03, s: 0.6, dx: 0.3, dy: -0.05 },
  { x: 0.5, y: 0.64, s: 0.55, dx: 0.1, dy: 0.3 },
];

/** The comic sneeze: painted puffs burst out round the door frame and drift away. */
export function SneezePuffs({ art, clock, door }: { art: ArtManifest; clock: MutableRefObject<SceneClock>; door: DoorGeometry }) {
  const img = art.layers['props/sneeze-puff']!;
  const tex = useLoader(THREE.TextureLoader, assetUrl(img.src));
  tex.colorSpace = THREE.SRGBColorSpace;
  const meshes = useRef<THREE.Mesh[]>([]);
  useFrame(() => {
    const t = clock.current.t;
    meshes.current.forEach((m, i) => {
      const p = PUFFS[i]!;
      const k = (t - BEATS.sneeze - i * 0.035) / 1.6;
      m.visible = k > 0 && k < 1;
      if (!m.visible) return;
      const grow = 1 - (1 - Math.min(1, k * 2.2)) ** 3;
      m.scale.setScalar(p.s * (0.25 + 0.75 * grow));
      m.position.set(door.x0 + p.x * door.w + p.dx * k, door.y0 + p.y * door.h + p.dy * k, door.z + 0.16 + i * 0.01);
      m.rotation.z = (i % 2 ? 1 : -1) * k * 0.5;
      (m.material as THREE.MeshBasicMaterial).opacity = k < 0.12 ? k / 0.12 : 1 - ((k - 0.12) / 0.88) ** 1.5;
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
