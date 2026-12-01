/**
 * The house tour: a real 360° look-around inside the café. A painted panorama (Figma AI) is
 * mapped onto the inside of a sphere; the camera stands in the room and turns a full circle —
 * from the potion counter, past the windows, fireplace, tables and the front door, glancing up at
 * the big lantern — with a walking head-bob, and comes back to face the counter. Driven by the
 * intro clock (tourCamera in src/content/intro.ts). Presentation only.
 */
import { Suspense, useMemo } from 'react';
import type { MutableRefObject } from 'react';
import { Canvas, useFrame, useLoader, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { assetUrl } from '../../content/assets';
import type { ArtManifest } from '../../content/art';
import { PART_B_START, tourCamera } from '../../content/intro';
import type { IntroClock } from './IntroWorld';

function Room({ art, clock }: { readonly art: ArtManifest; readonly clock: MutableRefObject<IntroClock> }) {
  const tex = useLoader(THREE.TextureLoader, assetUrl(art.layers['tour/pano']!.src));
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  const geometry = useMemo(() => {
    const g = new THREE.SphereGeometry(50, 96, 64);
    g.scale(-1, 1, 1); // view the painting from inside, not mirrored
    return g;
  }, []);
  const { camera } = useThree();
  useFrame(() => {
    const cam = tourCamera(clock.current.t - PART_B_START);
    // Direction of panorama column u: (cos 2πu, 0, sin 2πu) for this sphere.
    const a = Math.PI * 2 * cam.u;
    const pitch = cam.pitch + cam.bob * 0.004;
    camera.position.set(0, cam.bob * 0.02, 0);
    camera.lookAt(Math.cos(a) * Math.cos(pitch), Math.sin(pitch) + cam.bob * 0.02, Math.sin(a) * Math.cos(pitch));
    camera.rotateZ(THREE.MathUtils.degToRad(cam.roll));
    (camera as THREE.PerspectiveCamera).fov = cam.fov;
    camera.updateProjectionMatrix();
  });
  return (
    <mesh geometry={geometry}>
      <meshBasicMaterial map={tex} toneMapped={false} />
    </mesh>
  );
}

/** Start loading the panorama early (during the forest walk) so the tour starts instantly. */
export function preloadTour(art: ArtManifest): void {
  const layer = art.layers['tour/pano'];
  if (layer) useLoader.preload(THREE.TextureLoader, assetUrl(layer.src));
}

export function TourView({ art, clock, leaving }: { readonly art: ArtManifest; readonly clock: MutableRefObject<IntroClock>; readonly leaving: boolean }) {
  return (
    <div className={`tour${leaving ? ' is-leaving' : ''}`} aria-hidden="true">
      <Canvas className="tour__canvas" dpr={[1, 2]} camera={{ fov: 72, near: 0.1, far: 200, position: [0, 0, 0] }} gl={{ antialias: true }}>
        <Suspense fallback={null}>
          <Room art={art} clock={clock} />
        </Suspense>
      </Canvas>
      <div className="tour__vignette" />
    </div>
  );
}
