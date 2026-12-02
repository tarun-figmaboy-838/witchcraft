/**
 * The painted forest: trees, lanterns, mushrooms, bushes and stones as instanced camera-facing
 * billboards (one draw call per painting), scattered deterministically off the path.
 */
import { useMemo, useRef } from 'react';
import { useFrame, useLoader, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { assetUrl } from '../../content/assets';
import type { ArtManifest } from '../../content/art';
import { PATH, seeded } from './paint';

interface Billboard {
  readonly x: number;
  readonly z: number;
  readonly h: number;
}

function distanceToPath(x: number, z: number) {
  let best = Infinity;
  for (let i = 0; i <= 60; i += 1) {
    const p = PATH.getPointAt(i / 60);
    best = Math.min(best, Math.hypot(p.x - x, p.z - z));
  }
  return best;
}

/** Deterministic scatter: trees off the path and away from the café; dressing along the path. */
function scatter() {
  const rand = seeded(42);
  const trees: Billboard[][] = [[], [], [], []];
  for (let i = 0; i < 260; i += 1) {
    const x = (rand() * 2 - 1) * 60;
    const z = -26 + rand() * 106;
    if (distanceToPath(x, z) < 4.6 || (Math.abs(x) < 7 && z > -9 && z < 6)) continue;
    trees[Math.floor(rand() * 4)]!.push({ x, z, h: 6.5 + rand() * 5 });
  }
  const side = (u: number, off: number, s: number) => {
    const p = PATH.getPointAt(u);
    const t = PATH.getTangentAt(u);
    return { x: p.x + -t.z * off * s, z: p.z + t.x * off * s };
  };
  const lanterns: Billboard[] = [0.12, 0.3, 0.48, 0.66, 0.84].map((u, i) => ({ ...side(u, 3.1, i % 2 ? 1 : -1), h: 2.2 }));
  const mushrooms: Billboard[] = [];
  const bushes: Billboard[] = [];
  const stones: Billboard[] = [];
  for (let i = 0; i < 60; i += 1) {
    const u = rand() * 0.95;
    const s = rand() < 0.5 ? -1 : 1;
    const spot = side(u, 3.6 + rand() * 3.5, s);
    const roll = rand();
    if (roll < 0.35) mushrooms.push({ ...spot, h: 0.7 + rand() * 0.5 });
    else if (roll < 0.75) bushes.push({ ...spot, h: 0.9 + rand() * 0.7 });
    else stones.push({ ...spot, h: 0.5 + rand() * 0.4 });
  }
  return { trees, lanterns, mushrooms, bushes, stones };
}

/** One texture, many camera-facing (Y-axis) billboards, feet on the ground. One draw call. */
function BillboardSet({ url, items, alphaTest = 0.45 }: { url: string; items: readonly Billboard[]; alphaTest?: number }) {
  const tex = useLoader(THREE.TextureLoader, url);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mesh = useRef<THREE.InstancedMesh>(null);
  const { camera } = useThree();
  const aspect = (tex.image as { width: number; height: number }).width / (tex.image as { width: number; height: number }).height;
  const geometry = useMemo(() => new THREE.PlaneGeometry(aspect, 1).translate(0, 0.5, 0), [aspect]);
  const m = useMemo(() => new THREE.Matrix4(), []);
  const q = useMemo(() => new THREE.Quaternion(), []);
  const up = useMemo(() => new THREE.Vector3(0, 1, 0), []);
  useFrame(() => {
    if (!mesh.current) return;
    items.forEach((b, i) => {
      q.setFromAxisAngle(up, Math.atan2(camera.position.x - b.x, camera.position.z - b.z));
      m.compose(new THREE.Vector3(b.x, 0, b.z), q, new THREE.Vector3(b.h, b.h, b.h));
      mesh.current!.setMatrixAt(i, m);
    });
    mesh.current.instanceMatrix.needsUpdate = true;
  });
  if (items.length === 0) return null;
  return (
    <instancedMesh ref={mesh} args={[geometry, undefined, items.length]} frustumCulled={false}>
      <meshBasicMaterial map={tex} alphaTest={alphaTest} side={THREE.DoubleSide} />
    </instancedMesh>
  );
}

export function PaintedForest({ art }: { art: ArtManifest }) {
  const layout = useMemo(scatter, []);
  const url = (key: string) => assetUrl(art.layers[key]!.src);
  // Painted candle halo (Figma AI, on black) — additive, so it has no edge.
  const glow = useLoader(THREE.TextureLoader, url('fx/candle'));
  glow.colorSpace = THREE.SRGBColorSpace;
  return (
    <>
      {['forest/pine-a', 'forest/twisted-a', 'forest/pine-b', 'forest/dead-a'].map((key, i) => (
        <BillboardSet key={key} url={url(key)} items={layout.trees[i]!} />
      ))}
      <BillboardSet url={url('forest/lantern-post')} items={layout.lanterns} />
      <BillboardSet url={url('forest/mushrooms')} items={layout.mushrooms} />
      <BillboardSet url={url('forest/bush')} items={layout.bushes} />
      <BillboardSet url={url('forest/stones')} items={layout.stones} />
      {/* Lantern glows */}
      {layout.lanterns.map((l, i) => (
        <sprite key={i} position={[l.x, 1.75, l.z]} scale={[2.6, 2.6, 1]}>
          <spriteMaterial map={glow} transparent depthWrite={false} blending={THREE.AdditiveBlending} opacity={0.9} />
        </sprite>
      ))}
    </>
  );
}
