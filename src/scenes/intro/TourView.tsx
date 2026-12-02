/**
 * The house tour: a calm first-person look around inside the café. The painted interior (Figma AI,
 * 1536×864, about half a room) is mapped onto the inside of a HALF-CYLINDER at its true proportions —
 * walls stay straight, no fish-eye. The camera pans slowly from the moonlit windows to the potion
 * counter and the fireplace with a gentle step bob, always inside the painting (its edges never
 * show), aiming at painting columns read from the mesh itself. Driven by the intro clock
 * (tourCamera in src/content/intro.ts). Presentation only.
 */
import { Suspense, useMemo } from 'react';
import type { MutableRefObject } from 'react';
import { Canvas, useFrame, useLoader, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { assetUrl } from '../../content/assets';
import type { ArtManifest } from '../../content/art';
import { PART_B_START, tourCamera } from '../../content/intro';
import type { IntroClock } from './IntroWorld';
import { useRenderBudget } from '../../components/renderBudget';

const RADIUS = 10;
/** The interior painting covers about half a room. */
const ARC = Math.PI;

function Room({ art, clock }: { readonly art: ArtManifest; readonly clock: MutableRefObject<IntroClock> }) {
  const layer = art.layers['tour/pano']!;
  const tex = useLoader(THREE.TextureLoader, assetUrl(layer.src));
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  // Height from the painting's aspect: the arc = the image width (true proportions, no fish-eye).
  const height = (ARC * RADIUS * layer.height) / layer.width;
  const geometry = useMemo(() => {
    const g = new THREE.CylinderGeometry(RADIUS, RADIUS, height, 96, 1, true, -ARC / 2, ARC);
    g.scale(-1, 1, 1); // see the painting from inside, not mirrored
    return g;
  }, [height]);
  // Where each column of the painting actually is on the wall (read from the mesh itself).
  const columnAt = useMemo(() => {
    const pos = geometry.getAttribute('position');
    const uv = geometry.getAttribute('uv');
    const cols: { u: number; x: number; z: number }[] = [];
    for (let i = 0; i < uv.count; i += 1) if (uv.getY(i) > 0.99) cols.push({ u: uv.getX(i), x: pos.getX(i), z: pos.getZ(i) });
    cols.sort((a, b) => a.u - b.u);
    return (u: number) => {
      let k = cols.findIndex((c) => c.u >= u);
      if (k <= 0) k = 1;
      const a = cols[k - 1]!;
      const b = cols[k]!;
      const f = (u - a.u) / Math.max(1e-6, b.u - a.u);
      return { x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f };
    };
  }, [geometry]);
  const { camera } = useThree();
  useFrame(() => {
    const cam = tourCamera(clock.current.t - PART_B_START);
    const c = columnAt(cam.u);
    const len = Math.hypot(c.x, c.z) || 1;
    camera.position.set(0, cam.bob * 0.04, 0);
    camera.lookAt((c.x / len) * Math.cos(cam.pitch), Math.sin(cam.pitch) + cam.bob * 0.04, (c.z / len) * Math.cos(cam.pitch));
    (camera as THREE.PerspectiveCamera).fov = cam.fov;
    camera.updateProjectionMatrix();
  });
  return (
    <mesh geometry={geometry}>
      <meshBasicMaterial map={tex} toneMapped={false} side={THREE.FrontSide} />
    </mesh>
  );
}

/** Start loading the panorama early (during the forest walk) so the tour starts instantly. */
export function preloadTour(art: ArtManifest): void {
  const layer = art.layers['tour/pano'];
  if (layer) useLoader.preload(THREE.TextureLoader, assetUrl(layer.src));
}

export function TourView({ art, clock, leaving }: { readonly art: ArtManifest; readonly clock: MutableRefObject<IntroClock>; readonly leaving: boolean }) {
  const budget = useRenderBudget();
  return (
    <div className={`tour${leaving ? ' is-leaving' : ''}`} aria-hidden="true">
      <Canvas className="tour__canvas" dpr={[1, budget.dpr3d]} camera={{ fov: 58, near: 0.1, far: 100, position: [0, 0, 0] }} gl={{ antialias: true }}>
        <Suspense fallback={null}>
          <Room art={art} clock={clock} />
        </Suspense>
      </Canvas>
      <div className="tour__vignette" />
    </div>
  );
}
