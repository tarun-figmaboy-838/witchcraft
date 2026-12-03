/**
 * Mist and fireflies: exponential fog (thin high up, thick at ground level), painted fog wisps
 * drifting over the path (additive, no edges) and fireflies along it.
 */
import { useEffect, useMemo, useRef } from 'react';
import type { MutableRefObject } from 'react';
import { useFrame, useLoader, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { assetUrl } from '../../content/assets';
import type { ArtManifest } from '../../content/art';
import { PATH, radialTexture, seeded, smooth } from './paint';
import type { SceneClock } from './paint';

export function Atmosphere({ clock, art }: { clock: MutableRefObject<SceneClock>; art: ArtManifest }) {
  const { scene, camera } = useThree();
  const view = useMemo(() => new THREE.Vector3(), []);
  const fog = useMemo(() => new THREE.FogExp2('#272350', 0.02), []);
  const fireflies = useRef<THREE.Points>(null);
  const sheets = useRef<THREE.Mesh[]>([]);
  // Painted fog wisps (Figma AI, on black): additive sheets drifting low over the path.
  const fogTex = useLoader(
    THREE.TextureLoader,
    ['fx/fog-a', 'fx/fog-b', 'fx/fog-c', 'fx/fog-d'].map((key) => assetUrl(art.layers[key]!.src)),
  );
  fogTex.forEach((tex) => (tex.colorSpace = THREE.SRGBColorSpace));
  const flyTex = useMemo(() => radialTexture('rgba(255,240,170,1)', 'rgba(255,220,120,0)', 64), []);
  const base = useMemo(() => {
    const rand = seeded(11);
    return Array.from({ length: 140 }, () => {
      const p = PATH.getPointAt(rand());
      return [p.x + (rand() - 0.5) * 16, 0.5 + rand() * 2.6, p.z + (rand() - 0.5) * 6, rand() * 6] as const;
    });
  }, []);
  const flyGeo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(base.length * 3), 3));
    return g;
  }, [base]);
  const sheetSpots = useMemo(() => {
    const rand = seeded(5);
    return Array.from({ length: 12 }, () => {
      const p = PATH.getPointAt(rand());
      const x = p.x + (rand() - 0.5) * 22;
      const lift = rand();
      const z = p.z + (rand() - 0.5) * 10;
      const size = 10 + rand() * 10;
      // The sheet's bottom edge floats just above the ground (a sheet dipping into the ground was
      // cut off in a hard straight line).
      return { x, y: size * 0.19 + 0.15 + lift * 0.6, z, s: size, speed: 0.15 + rand() * 0.3 };
    });
  }, []);

  useEffect(() => {
    scene.fog = fog;
    return () => {
      scene.fog = null;
    };
  }, [scene, fog]);

  useFrame(() => {
    const t = clock.current.t;
    // Thin fog high above the trees (top view), thicker mist at ground level.
    fog.density = THREE.MathUtils.lerp(0.0045, 0.03, smooth(45, 6, camera.position.y));
    const pos = flyGeo.getAttribute('position') as THREE.BufferAttribute;
    base.forEach(([x, y, z, ph], i) => pos.setXYZ(i, x + Math.sin(t * 0.6 + ph) * 0.8, y + Math.sin(t * 0.9 + ph * 2) * 0.4, z + Math.cos(t * 0.5 + ph) * 0.8));
    pos.needsUpdate = true;
    if (fireflies.current) (fireflies.current.material as THREE.PointsMaterial).opacity = 0.65 + Math.sin(t * 3) * 0.25;
    // Ground mist stands upright and turns only about its vertical axis, like the trees: a sheet
    // tilted towards a camera looking down sliced through the treetops in hard straight lines (a
    // pale "column" in the opening view). It fades out while the camera is high or looks steeply
    // down (an upright sheet seen from above is only a slab) and drifts in as it swoops down.
    camera.getWorldDirection(view);
    const fade = smooth(30, 12, camera.position.y) * smooth(0.75, 0.45, Math.abs(view.y));
    sheets.current.forEach((m, i) => {
      const s = sheetSpots[i]!;
      m.position.x = s.x + Math.sin(t * s.speed + i) * 3;
      m.rotation.set(0, Math.atan2(camera.position.x - m.position.x, camera.position.z - m.position.z), 0);
      (m.material as THREE.MeshBasicMaterial).opacity = 0.42 * fade;
    });
  });

  return (
    <>
      <points ref={fireflies} geometry={flyGeo}>
        <pointsMaterial map={flyTex} size={0.35} transparent depthWrite={false} blending={THREE.AdditiveBlending} color="#ffe9a0" />
      </points>
      {sheetSpots.map((s, i) => (
        <mesh key={i} ref={(m) => m && (sheets.current[i] = m)} position={[s.x, s.y, s.z]}>
          <planeGeometry args={[s.s, s.s * 0.38]} />
          <meshBasicMaterial map={fogTex[i % fogTex.length]} transparent depthWrite={false} opacity={0.42} blending={THREE.AdditiveBlending} />
        </mesh>
      ))}
    </>
  );
}
