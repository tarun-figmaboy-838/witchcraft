/**
 * The painted forest: trees, lanterns, mushrooms, bushes and stones as instanced camera-facing
 * billboards (one draw call per painting), scattered deterministically off the path.
 */
import { useMemo, useRef } from 'react';
import { useFrame, useLoader, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { assetUrl } from '../../content/assets';
import type { ArtManifest } from '../../content/art';
import { PATH, seeded, smooth } from './paint';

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

/** How far a billboard leans back to face a high camera (share of the camera's elevation). Seen
 *  from the intro's high shots, upright paintings stood almost edge-on and were smeared to a
 *  sliver; leaning back they show their painted face. At eye level (camera below ~8 m) nothing
 *  leans, so the ground shots are unchanged. */
const LEAN = 0.55;

/** One texture, many camera-facing (Y-axis) billboards, feet on the ground. One draw call. */
function BillboardSet({ url, items, alphaTest = 0.45 }: { url: string; items: readonly Billboard[]; alphaTest?: number }) {
  const tex = useLoader(THREE.TextureLoader, url);
  const { camera, gl } = useThree();
  tex.colorSpace = THREE.SRGBColorSpace;
  // Sharp at steep angles (the high shots look down on the paintings), not a blurred low mip.
  tex.anisotropy = gl.capabilities.getMaxAnisotropy();
  const mesh = useRef<THREE.InstancedMesh>(null);
  const aspect = (tex.image as { width: number; height: number }).width / (tex.image as { width: number; height: number }).height;
  const geometry = useMemo(() => new THREE.PlaneGeometry(aspect, 1).translate(0, 0.5, 0), [aspect]);
  const m = useMemo(() => new THREE.Matrix4(), []);
  const q = useMemo(() => new THREE.Quaternion(), []);
  const up = useMemo(() => new THREE.Vector3(0, 1, 0), []);
  const across = useMemo(() => new THREE.Vector3(1, 0, 0), []);
  const tilt = useMemo(() => new THREE.Quaternion(), []);
  useFrame(() => {
    if (!mesh.current) return;
    const high = smooth(8, 30, camera.position.y);
    items.forEach((b, i) => {
      const dx = camera.position.x - b.x;
      const dz = camera.position.z - b.z;
      q.setFromAxisAngle(up, Math.atan2(dx, dz));
      if (high > 0) {
        const elevation = Math.atan2(camera.position.y, Math.hypot(dx, dz));
        q.multiply(tilt.setFromAxisAngle(across, -elevation * LEAN * high));
      }
      m.compose(new THREE.Vector3(b.x, 0, b.z), q, new THREE.Vector3(b.h, b.h, b.h));
      mesh.current!.setMatrixAt(i, m);
    });
    mesh.current.instanceMatrix.needsUpdate = true;
  });
  if (items.length === 0) return null;
  return (
    <instancedMesh ref={mesh} args={[geometry, undefined, items.length]} frustumCulled={false}>
      {/* Alpha to coverage: the cut-out edge is antialiased by the multisampled render (no jagged
          stair-steps or dark fringe pixels round the branches). */}
      <meshBasicMaterial map={tex} alphaTest={alphaTest} alphaToCoverage side={THREE.DoubleSide} />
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
      <LanternGlows glow={glow} lanterns={layout.lanterns} aspect={LANTERN_POST_ASPECT} />
    </>
  );
}

/** The lantern-post painting (forest/lantern-post, 236 × 540) and where its lantern glass is in it
 *  (measured: the brightest warm pixels), as fractions across and down. */
const LANTERN_POST_ASPECT = 236 / 540;
const LANTERN_GLASS = { across: 0.804, down: 0.332 } as const;

/**
 * Each lantern's halo sits on its lantern — not on the post (the glass hangs off the arm, to the
 * side) — and a little in front of the post's painting: drawn in the same plane, the post's
 * silhouette cut a dark shape out of the glow. The posts turn to face the camera, so the halo
 * follows them every frame (refs, no React state).
 */
function LanternGlows({ glow, lanterns, aspect }: { glow: THREE.Texture; lanterns: readonly Billboard[]; aspect: number }) {
  const { camera } = useThree();
  const sprites = useRef<THREE.Sprite[]>([]);
  useFrame(() => {
    lanterns.forEach((l, i) => {
      const sprite = sprites.current[i];
      if (!sprite) return;
      // The billboard's right (its local +X) and the way it faces (towards the camera).
      const angle = Math.atan2(camera.position.x - l.x, camera.position.z - l.z);
      const side = (LANTERN_GLASS.across - 0.5) * aspect * l.h;
      const forward = 0.3;
      sprite.position.set(
        l.x + Math.cos(angle) * side + Math.sin(angle) * forward,
        (1 - LANTERN_GLASS.down) * l.h,
        l.z - Math.sin(angle) * side + Math.cos(angle) * forward,
      );
    });
  });
  return (
    <>
      {lanterns.map((l, i) => (
        <sprite key={i} ref={(s) => s && (sprites.current[i] = s)} position={[l.x, (1 - LANTERN_GLASS.down) * l.h, l.z]} scale={[2.2, 2.2, 1]}>
          <spriteMaterial map={glow} transparent depthWrite={false} blending={THREE.AdditiveBlending} opacity={0.9} />
        </sprite>
      ))}
    </>
  );
}
