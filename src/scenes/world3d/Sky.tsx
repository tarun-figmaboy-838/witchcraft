/**
 * The painted night sky: the panorama dome, stars, the moon with its glow and drifting clouds.
 */
import { useMemo, useRef } from 'react';
import type { MutableRefObject } from 'react';
import { useFrame, useLoader, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { radialTexture, seeded, smooth } from './paint';

/**
 * The cloud paintings are cut off at their image borders (bright pixels on the edge rows), so as
 * planes they showed straight edges — flat stickers. Feather them while drawing: fade the colour
 * and alpha towards every edge (most along the bottom, where the paintings are cut flat).
 */
function featherEdges(material: THREE.Material) {
  // Once per material: the ref callback runs on every render, and marking the material for an
  // update each time recompiled its shader again and again.
  if (material.userData.feathered) return;
  material.userData.feathered = true;
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      `#include <map_fragment>
      {
        vec2 e = vMapUv;
        float feather = smoothstep(0.0, 0.22, e.x) * smoothstep(0.0, 0.22, 1.0 - e.x)
          * smoothstep(0.0, 0.42, e.y) * smoothstep(0.0, 0.2, 1.0 - e.y);
        diffuseColor.a *= feather;
      }`,
    );
  };
  material.customProgramCacheKey = () => 'feather-edges';
  material.needsUpdate = true;
}
import type { SceneClock } from './paint';

export function Sky({ moonUrl, cloudUrls, panoramaUrl, clock }: { moonUrl: string; cloudUrls: string[]; panoramaUrl: string; clock: MutableRefObject<SceneClock> }) {
  const moon = useLoader(THREE.TextureLoader, moonUrl);
  const panorama = useLoader(THREE.TextureLoader, panoramaUrl);
  panorama.colorSpace = THREE.SRGBColorSpace;
  const dome = useRef<THREE.Mesh>(null);
  const clouds = useLoader(THREE.TextureLoader, cloudUrls);
  const moonRef = useRef<THREE.Group>(null);
  const cloudRefs = useRef<THREE.Mesh[]>([]);
  const stars = useRef<THREE.Points>(null);
  const { camera } = useThree();
  [moon, ...clouds].forEach((t) => (t.colorSpace = THREE.SRGBColorSpace));

  const glow = useMemo(() => radialTexture('rgba(246,235,216,0.55)', 'rgba(169,151,216,0)'), []);
  const starGeo = useMemo(() => {
    const rand = seeded(7);
    const pts: number[] = [];
    for (let i = 0; i < 700; i += 1) {
      const theta = rand() * Math.PI * 2;
      const phi = Math.acos(1 - rand() * 0.95);
      pts.push(Math.sin(phi) * Math.cos(theta) * 280, Math.cos(phi) * 280, Math.sin(phi) * Math.sin(theta) * 280);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    return g;
  }, []);
  const cloudPlacements = useMemo(
    () => [
      { x: -22, y: 52, z: 38, s: 30, tex: 0, speed: 0.6 },
      { x: 18, y: 46, z: 30, s: 26, tex: 1, speed: 0.45 },
      { x: -8, y: 36, z: 52, s: 22, tex: 2, speed: 0.7 },
      { x: 22, y: 58, z: 14, s: 52, tex: 3, speed: 0.35 },
      { x: -30, y: 30, z: 22, s: 30, tex: 0, speed: 0.5 },
      { x: 40, y: 70, z: -60, s: 90, tex: 2, speed: 0.2 },
    ],
    [],
  );

  useFrame(() => {
    const t = clock.current.t;
    moonRef.current?.lookAt(camera.position);
    cloudRefs.current.forEach((mesh, i) => {
      const p = cloudPlacements[i]!;
      mesh.position.x = p.x + ((t * p.speed + 40) % 90) - 40;
      mesh.lookAt(camera.position);
      // A cloud right beside the camera dissolves (no huge crisp shape at the screen edge), and a
      // cloud is sky: seen from above (the opening dive looks straight down through them) a flat
      // painting turned to the camera showed as a stretched pale column — it fades out instead and
      // the real mist below carries the dive.
      const near = smooth(p.s * 0.45, p.s * 1.1, mesh.position.distanceTo(camera.position));
      const below = smooth(p.y + 4, p.y - 6, camera.position.y);
      (mesh.material as THREE.MeshBasicMaterial).opacity = 0.55 * near * below;
    });
    if (stars.current) (stars.current.material as THREE.PointsMaterial).opacity = 0.45 + Math.sin(t * 1.7) * 0.2;
    if (dome.current) dome.current.rotation.y = t * 0.006; // the painted clouds drift slowly
  });

  return (
    <>
      {/* Painted night-sky panorama on the upper dome (its bottom edge is the misty horizon). */}
      <mesh ref={dome} renderOrder={-10}>
        <sphereGeometry args={[300, 48, 24, 0, Math.PI * 2, 0, Math.PI * 0.56]} />
        <meshBasicMaterial map={panorama} side={THREE.BackSide} depthWrite={false} fog={false} />
      </mesh>
      <points ref={stars} geometry={starGeo}>
        <pointsMaterial color="#fffbe9" size={1.6} sizeAttenuation={false} transparent opacity={0.85} fog={false} depthWrite={false} />
      </points>
      <group ref={moonRef} position={[70, 120, -200]}>
        <mesh>
          <planeGeometry args={[34, 34]} />
          <meshBasicMaterial map={moon} transparent fog={false} depthWrite={false} toneMapped={false} />
        </mesh>
        <mesh position={[0, 0, -0.5]}>
          <planeGeometry args={[110, 110]} />
          <meshBasicMaterial map={glow} transparent fog={false} depthWrite={false} blending={THREE.AdditiveBlending} />
        </mesh>
      </group>
      {cloudPlacements.map((p, i) => (
        <mesh key={i} ref={(m) => m && (cloudRefs.current[i] = m)} position={[p.x, p.y, p.z]}>
          <planeGeometry args={[p.s, p.s * 0.36]} />
          <meshBasicMaterial ref={(m) => m && featherEdges(m)} map={clouds[p.tex]} transparent opacity={0.55} fog={false} depthWrite={false} />
        </mesh>
      ))}
    </>
  );
}
