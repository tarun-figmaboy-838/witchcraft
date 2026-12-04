/**
 * The mossy ground, the painted forest path (a ribbon along PATH) and the painted top view that
 * dissolves as the camera dives below the clouds.
 */
import { useMemo, useRef } from 'react';
import type { MutableRefObject } from 'react';
import { useFrame, useLoader, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { PATH, smooth } from './paint';
import type { SceneClock } from './paint';

export function GroundAndPath({ floorUrl, groundUrl, aerialUrl, clock }: { floorUrl: string; groundUrl: string; aerialUrl: string; clock: MutableRefObject<SceneClock> }) {
  const floor = useLoader(THREE.TextureLoader, floorUrl);
  const aerial = useLoader(THREE.TextureLoader, aerialUrl);
  const aerialMat = useRef<THREE.MeshBasicMaterial>(null);
  const { camera } = useThree();
  const ground = useLoader(THREE.TextureLoader, groundUrl);
  const groundTex = useMemo(() => {
    ground.colorSpace = THREE.SRGBColorSpace;
    ground.wrapS = ground.wrapT = THREE.RepeatWrapping;
    ground.repeat.set(16, 16);
    ground.anisotropy = 8;
    ground.needsUpdate = true;
    return ground;
  }, [ground]);
  // Soft path edges: opaque in the middle, fading into the moss at both sides.
  const pathEdge = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 1;
    const ctx = canvas.getContext('2d')!;
    const g = ctx.createLinearGradient(0, 0, 256, 0);
    g.addColorStop(0, '#000');
    g.addColorStop(0.24, '#fff');
    g.addColorStop(0.76, '#fff');
    g.addColorStop(1, '#000');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 1);
    return new THREE.CanvasTexture(canvas);
  }, []);
  aerial.colorSpace = THREE.SRGBColorSpace;
  aerial.anisotropy = 8;
  useFrame(() => {
    // The painted top view is only for the high shot; it dissolves as the camera dives in.
    if (aerialMat.current) aerialMat.current.opacity = smooth(16, 34, camera.position.y);
    void clock;
  });
  const pathGeo = useMemo(() => {
    // A ribbon along the path curve; v runs along the length so the painted path tiles forward.
    const samples = 160;
    const width = 7;
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    const length = PATH.getLength();
    for (let i = 0; i <= samples; i += 1) {
      const u = i / samples;
      const p = PATH.getPointAt(u);
      const tangent = PATH.getTangentAt(u);
      const side = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize();
      for (const s of [-1, 1]) {
        positions.push(p.x + side.x * (width / 2) * s, 0.03, p.z + side.z * (width / 2) * s);
        uvs.push(s < 0 ? 0 : 1, (u * length) / 9);
      }
      if (i < samples) {
        const a = i * 2;
        indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.setIndex(indices);
    g.computeVertexNormals();
    return g;
  }, []);
  floor.colorSpace = THREE.SRGBColorSpace;
  floor.wrapS = floor.wrapT = THREE.RepeatWrapping;
  floor.anisotropy = 8;

  return (
    <>
      <mesh rotation-x={-Math.PI / 2}>
        <planeGeometry args={[400, 400]} />
        <meshBasicMaterial map={groundTex} color="#b4b0d8" />
      </mesh>
      <mesh geometry={pathGeo}>
        {/* DoubleSide: the ribbon's triangles face down, so single-sided it was culled (invisible). */}
        <meshBasicMaterial map={floor} alphaMap={pathEdge} transparent depthWrite={false} color="#ffffff" side={THREE.DoubleSide} polygonOffset polygonOffsetFactor={-1} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.06, 32]}>
        <planeGeometry args={[84, 84]} />
        <meshBasicMaterial ref={aerialMat} map={aerial} transparent depthWrite={false} />
      </mesh>
    </>
  );
}
