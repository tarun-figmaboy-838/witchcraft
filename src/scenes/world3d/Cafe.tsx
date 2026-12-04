/**
 * The painted café exterior: the witch-house painting with a separate hinged door leaf, the shop
 * bell (fixed bracket, swinging bell), the hanging name sign, chimney smoke and the painted interior
 * seen through the doorway. The scene says how far the door is open and how the bell swings at any
 * time, so the intro (customers arrive) and the ending (Willa closes up) share one café.
 */
import { useMemo, useRef } from 'react';
import type { MutableRefObject, ReactNode } from 'react';
import { useFrame, useLoader } from '@react-three/fiber';
import * as THREE from 'three';
import { assetUrl } from '../../content/assets';
import type { ArtManifest } from '../../content/art';
import { radialTexture } from './paint';
import type { SceneClock } from './paint';

/** Café sprite size in metres and where its doorway sits (measured from the art, in %). */
export const CAFE_H = 8.5;
export const CAFE_Z = -2;
const DOORWAY = { x0: 0.404, x1: 0.561, y0: 0.601, y1: 0.909 } as const;

/** The doorway in world metres (x0 = hinge side, y0 = threshold on the top step). */
export interface DoorGeometry {
  readonly x0: number;
  readonly x1: number;
  readonly y0: number;
  readonly y1: number;
  readonly w: number;
  readonly h: number;
  /** World z of the door leaf when it is shut. */
  readonly z: number;
}

export function cafeGeometry(art: ArtManifest): { readonly width: number; readonly left: number; readonly door: DoorGeometry } {
  const layer = art.layers['forest/cafe-exterior']!;
  const width = (CAFE_H * layer.width) / layer.height;
  const left = -width / 2;
  const x0 = left + DOORWAY.x0 * width;
  const x1 = left + DOORWAY.x1 * width;
  const y0 = CAFE_H * (1 - DOORWAY.y1);
  const y1 = CAFE_H * (1 - DOORWAY.y0);
  return { width, left, door: { x0, x1, y0, y1, w: x1 - x0, h: y1 - y0, z: CAFE_Z + 0.03 } };
}

function signTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.font = '700 120px "Cinzel Decorative", Cinzel, Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffe2a0';
  ctx.shadowColor = 'rgba(0,0,0,0.7)';
  ctx.shadowBlur = 10;
  ctx.fillText('Willa’s', 512, 190);
  ctx.font = '700 96px "Cinzel Decorative", Cinzel, Georgia, serif';
  ctx.fillText('Potion Café', 512, 330);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

interface CafeProps {
  readonly art: ArtManifest;
  readonly clock: MutableRefObject<SceneClock>;
  /** How far the door is open at time t: 0 shut … 1 wide open (swung into the house). */
  readonly doorOpen: (t: number) => number;
  /** The bell's swing angle (radians) at time t. */
  readonly bellAngle: (t: number) => number;
  /** Things fixed to the door leaf (e.g. a hanging tag), in leaf coordinates: origin at the
   *  hinge-side bottom corner, +x across the door, +y up, +z out of the café. */
  readonly onDoor?: ReactNode;
}

export function PaintedCafe({ art, clock, doorOpen, bellAngle, onDoor }: CafeProps) {
  const url = (key: string) => assetUrl(art.layers[key]!.src);
  const [cafeTex, doorTex, bracketTex, bellTex, signTex, insideTex] = useLoader(THREE.TextureLoader, [
    url('forest/cafe-exterior'),
    url('scene/door'),
    url('props/bell-bracket'),
    url('props/bell-swing'),
    url('props/sign'),
    url('tour/interior'),
  ]);
  [cafeTex, doorTex, bracketTex, bellTex, signTex, insideTex].forEach((t) => t && (t.colorSpace = THREE.SRGBColorSpace));
  const { width: cafeW, left, door } = cafeGeometry(art);
  const doorW = door.w;
  const doorH = door.h;
  // Through the doorway: the real painted café interior (the same painting the house tour starts
  // on), cropped to the doorway's shape around the counter — never a flat coloured sheet.
  // The plane is a margin larger than the measured doorway (the café wall hides the extra), so
  // no sky ever shows in a sliver between the painting and the door frame.
  const insideW = doorW * 1.6;
  const insideH = doorH * 1.12;
  useMemo(() => {
    if (!insideTex) return;
    const img = art.layers['tour/interior']!;
    insideTex.repeat.set(Math.min(1, insideW / insideH / (img.width / img.height)), 1);
    insideTex.offset.set(Math.max(0, Math.min(1 - insideTex.repeat.x, 0.57 - insideTex.repeat.x / 2)), 0);
  }, [insideTex, art, insideW, insideH]);
  const signText = useMemo(signTexture, []);
  const doorHinge = useRef<THREE.Group>(null);
  const bell = useRef<THREE.Group>(null);
  const sign = useRef<THREE.Group>(null);
  const warm = useRef<THREE.MeshBasicMaterial>(null);
  const smoke = useRef<THREE.Mesh[]>([]);
  const smokeTex = useMemo(() => radialTexture('rgba(220,214,240,0.55)', 'rgba(220,214,240,0)'), []);
  const chimney = new THREE.Vector3(left + 0.62 * cafeW, CAFE_H * 0.83, CAFE_Z);

  useFrame(() => {
    const t = clock.current.t;
    const open = doorOpen(t);
    // Hinged on the doorway's left edge, swinging inward (away from the camera).
    if (doorHinge.current) doorHinge.current.rotation.y = open * THREE.MathUtils.degToRad(-100);
    // The room inside brightens as the door opens (warm, never blown out).
    const glow = Math.min(1, Math.max(0, open));
    if (warm.current) warm.current.color.setRGB(0.35 + glow * 0.65, 0.32 + glow * 0.63, 0.34 + glow * 0.56);
    if (bell.current) bell.current.rotation.z = bellAngle(t);
    if (sign.current) sign.current.rotation.z = Math.sin(t * 0.9) * 0.04 + 0.05;
    smoke.current.forEach((puff, i) => {
      const phase = (((t * 0.18 + i / smoke.current.length) % 1) + 1) % 1;
      puff.position.set(chimney.x + Math.sin(phase * 6 + i) * 0.5 + phase * 1.4, chimney.y + phase * 5.5, CAFE_Z + 0.1);
      puff.scale.setScalar(1 + phase * 3);
      (puff.material as THREE.MeshBasicMaterial).opacity = Math.sin(phase * Math.PI) * 0.55;
    });
  });

  return (
    <group>
      {/* The café interior seen through the doorway */}
      <mesh position={[(door.x0 + door.x1) / 2, door.y0 + insideH / 2 - doorH * 0.02, CAFE_Z - 0.06]}>
        <planeGeometry args={[insideW, insideH]} />
        <meshBasicMaterial ref={warm} map={insideTex} fog={false} toneMapped={false} />
      </mesh>
      {/* The café itself (one-sided: a camera standing in the doorway looks out past it) */}
      <mesh position={[0, CAFE_H / 2, CAFE_Z]}>
        <planeGeometry args={[cafeW, CAFE_H]} />
        <meshBasicMaterial map={cafeTex} alphaTest={0.4} alphaToCoverage />
      </mesh>
      {/* Door leaf: a separate painted layer on a hinge */}
      <group ref={doorHinge} position={[door.x0, door.y0, door.z]}>
        <mesh position={[doorW / 2, doorH / 2, 0]}>
          <planeGeometry args={[doorW, doorH]} />
          <meshBasicMaterial map={doorTex} alphaTest={0.4} alphaToCoverage side={THREE.DoubleSide} />
        </mesh>
        {onDoor}
      </group>
      {/* Shop bell: the iron bracket is fixed to the wall; only the bell swings, from its hang
          point (≈ 66% across, 60% down the sprite). Both layers share one canvas so they align. */}
      <group position={[door.x1 + 0.48, door.y1 - 0.6, CAFE_Z + 0.08]}>
        <mesh>
          <planeGeometry args={[0.66, 0.9]} />
          <meshBasicMaterial map={bracketTex} alphaTest={0.4} alphaToCoverage />
        </mesh>
        <group ref={bell} position={[(0.66 - 0.5) * 0.66, (0.5 - 0.6) * 0.9, 0.005]}>
          <mesh position={[-(0.66 - 0.5) * 0.66, -(0.5 - 0.6) * 0.9, 0]}>
            <planeGeometry args={[0.66, 0.9]} />
            <meshBasicMaterial map={bellTex} alphaTest={0.4} alphaToCoverage />
          </mesh>
        </group>
      </group>
      {/* Hanging sign by the café's left corner */}
      <group ref={sign} position={[left + 0.9, 3.9, CAFE_Z + 0.5]}>
        <mesh position={[0, -0.85, 0]}>
          <planeGeometry args={[1.4, 1.75]} />
          <meshBasicMaterial map={signTex} alphaTest={0.4} alphaToCoverage />
        </mesh>
        <mesh position={[0, -1.12, 0.01]}>
          <planeGeometry args={[1.15, 0.58]} />
          <meshBasicMaterial map={signText} transparent toneMapped={false} />
        </mesh>
      </group>
      {Array.from({ length: 6 }, (_, i) => (
        <mesh key={i} ref={(m) => m && (smoke.current[i] = m)}>
          <planeGeometry args={[1.3, 1.3]} />
          <meshBasicMaterial map={smokeTex} transparent depthWrite={false} opacity={0.4} />
        </mesh>
      ))}
    </group>
  );
}
