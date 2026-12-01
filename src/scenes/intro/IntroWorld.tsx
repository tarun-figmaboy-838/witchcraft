/**
 * The intro's world (Part A) as a painted multiplane scene: every element is a separate painted
 * layer (Figma AI art, the same set the title and café use) placed at real depth in 3D space, so a
 * real camera can fly through it with true parallax — top-view dive through the clouds, drone
 * moves, zooms and focus pulls — while the look stays identical to the rest of the game.
 *
 * - Aerial map: the painted top view, fading out as the camera dives below the clouds.
 * - Trees, lanterns, mushrooms, stones: camera-facing painted billboards (instanced).
 * - Café: the painted exterior with a separate hinged door, a swinging bell and a hanging sign.
 * - Everything is unlit (painted light) with fog for depth, driven by one clock read per frame.
 */
import { useEffect, useMemo, useRef } from 'react';
import type { MutableRefObject } from 'react';
import { useFrame, useLoader, useThree } from '@react-three/fiber';
import { Bloom, DepthOfField, EffectComposer, Vignette } from '@react-three/postprocessing';
import * as THREE from 'three';
import { assetUrl } from '../../content/assets';
import { WORLD_HEIGHT_M } from '../../content/art';
import type { ArtManifest } from '../../content/art';
import {
  BELL_RING_AT,
  CAMERA_KEYS,
  DOOR_OPEN_FROM,
  DOOR_OPEN_TO,
  MEET_FROM,
  TURN_AT,
  WALKERS,
  WALK_ARRIVE,
  WALK_START,
} from '../../content/intro';

export interface IntroClock {
  t: number;
}

interface WorldProps {
  readonly clock: MutableRefObject<IntroClock>;
  readonly art: ArtManifest;
  readonly effects: boolean;
  readonly reducedMotion: boolean;
  readonly onReady: () => void;
}

// ---- helpers ------------------------------------------------------------------------------------

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Deterministic pseudo-random numbers so the forest is the same every time. */
function seeded(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** The forest path: from the forest edge (z ≈ 62) to the café porch (z ≈ 1). */
export const PATH = new THREE.CatmullRomCurve3(
  [
    new THREE.Vector3(0, 0, 66),
    new THREE.Vector3(3.2, 0, 54),
    new THREE.Vector3(-2.6, 0, 42),
    new THREE.Vector3(2.2, 0, 30),
    new THREE.Vector3(-1.2, 0, 17),
    new THREE.Vector3(0.2, 0, 7),
    new THREE.Vector3(0, 0, 1.2),
  ],
  false,
  'catmullrom',
  0.5,
);

function radialTexture(inner: string, outer: string, size = 128) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, inner);
  g.addColorStop(1, outer);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// ---- sky ----------------------------------------------------------------------------------------

function Sky({ moonUrl, cloudUrls, panoramaUrl, clock }: { moonUrl: string; cloudUrls: string[]; panoramaUrl: string; clock: MutableRefObject<IntroClock> }) {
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
      // A cloud right beside the camera dissolves (no huge crisp shape at the screen edge).
      (mesh.material as THREE.MeshBasicMaterial).opacity = 0.55 * smooth(p.s * 0.45, p.s * 1.1, mesh.position.distanceTo(camera.position));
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
          <meshBasicMaterial map={clouds[p.tex]} transparent opacity={0.55} fog={false} depthWrite={false} />
        </mesh>
      ))}
    </>
  );
}

// ---- ground and path ----------------------------------------------------------------------------

function GroundAndPath({ floorUrl, groundUrl, aerialUrl, clock }: { floorUrl: string; groundUrl: string; aerialUrl: string; clock: MutableRefObject<IntroClock> }) {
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

// ---- painted forest (instanced camera-facing billboards) ----------------------------------------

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

function PaintedForest({ art }: { art: ArtManifest }) {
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

// ---- painted café exterior ------------------------------------------------------------------------

/** Café sprite size in metres and where its doorway sits (measured from the art, in %). */
const CAFE_H = 8.5;
const CAFE_Z = -2;
const DOORWAY = { x0: 0.404, x1: 0.561, y0: 0.601, y1: 0.909 } as const;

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

function PaintedCafe({ art, clock }: { art: ArtManifest; clock: MutableRefObject<IntroClock> }) {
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
  const cafeW = (CAFE_H * art.layers['forest/cafe-exterior']!.width) / art.layers['forest/cafe-exterior']!.height;
  const left = -cafeW / 2;
  const door = {
    x0: left + DOORWAY.x0 * cafeW,
    x1: left + DOORWAY.x1 * cafeW,
    y0: CAFE_H * (1 - DOORWAY.y1),
    y1: CAFE_H * (1 - DOORWAY.y0),
  };
  const doorW = door.x1 - door.x0;
  const doorH = door.y1 - door.y0;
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
    const open = smooth(DOOR_OPEN_FROM, DOOR_OPEN_TO, t);
    // Hinged on the doorway's left edge, swinging inward (away from the camera).
    if (doorHinge.current) doorHinge.current.rotation.y = open * THREE.MathUtils.degToRad(-100);
    // The room inside brightens as the door opens (warm, never blown out).
    if (warm.current) warm.current.color.setRGB(0.35 + open * 0.65, 0.32 + open * 0.63, 0.34 + open * 0.56);
    if (bell.current) {
      const dt = t - BELL_RING_AT;
      bell.current.rotation.z = dt > 0 ? Math.sin(dt * 14) * 0.32 * Math.exp(-dt * 2.2) : 0;
    }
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
      {/* The café itself */}
      <mesh position={[0, CAFE_H / 2, CAFE_Z]}>
        <planeGeometry args={[cafeW, CAFE_H]} />
        <meshBasicMaterial map={cafeTex} alphaTest={0.4} side={THREE.DoubleSide} />
      </mesh>
      {/* Door leaf: a separate painted layer on a hinge */}
      <group ref={doorHinge} position={[door.x0, door.y0, CAFE_Z + 0.03]}>
        <mesh position={[doorW / 2, doorH / 2, 0]}>
          <planeGeometry args={[doorW, doorH]} />
          <meshBasicMaterial map={doorTex} alphaTest={0.4} side={THREE.DoubleSide} />
        </mesh>
      </group>
      {/* Shop bell: the iron bracket is fixed to the wall; only the bell swings, from its hang
          point (≈ 66% across, 60% down the sprite). Both layers share one canvas so they align. */}
      <group position={[door.x1 + 0.48, door.y1 - 0.6, CAFE_Z + 0.08]}>
        <mesh>
          <planeGeometry args={[0.66, 0.9]} />
          <meshBasicMaterial map={bracketTex} alphaTest={0.4} />
        </mesh>
        <group ref={bell} position={[(0.66 - 0.5) * 0.66, (0.5 - 0.6) * 0.9, 0.005]}>
          <mesh position={[-(0.66 - 0.5) * 0.66, -(0.5 - 0.6) * 0.9, 0]}>
            <planeGeometry args={[0.66, 0.9]} />
            <meshBasicMaterial map={bellTex} alphaTest={0.4} />
          </mesh>
        </group>
      </group>
      {/* Hanging sign by the café's left corner */}
      <group ref={sign} position={[left + 0.9, 3.9, CAFE_Z + 0.5]}>
        <mesh position={[0, -0.85, 0]}>
          <planeGeometry args={[1.4, 1.75]} />
          <meshBasicMaterial map={signTex} alphaTest={0.4} />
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

// ---- walking monsters (painted back views) ------------------------------------------------------

function Walkers({ art, clock }: { art: ArtManifest; clock: MutableRefObject<IntroClock> }) {
  // Front: each monster's idle drawing (the same painting used in the café). Back: the back-view
  // sheet. The ringer also has an arm-up back pose for the bell.
  const ringer = WALKERS.find((w) => w.ringer)!;
  // Back views: the painted back-walk steps from each character's pose sheet (the same drawing as
  // the front); Bolt's second back frame is his arm-up doorbell ring.
  const frames = (id: string) => art.characters[id as keyof typeof art.characters]!.frames;
  const backA = (id: string) => frames(id)['back-a'] ?? frames(id).idle;
  const backB = (id: string) => frames(id)['back-b'] ?? backA(id);
  const ringSrc = frames(ringer.id)['back-ring'] ?? backA(ringer.id);
  const frontUrls = WALKERS.map((w) => assetUrl(art.characters[w.id]!.frames.idle));
  const backUrls = [...WALKERS.map((w) => assetUrl(backA(w.id))), ...WALKERS.map((w) => assetUrl(backB(w.id))), assetUrl(ringSrc)];
  const textures = useLoader(THREE.TextureLoader, [...frontUrls, ...backUrls]);
  textures.forEach((t) => (t.colorSpace = THREE.SRGBColorSpace));
  const n = WALKERS.length;
  const front = textures.slice(0, n);
  const back = textures.slice(n, n * 2);
  const backStep = textures.slice(n * 2, n * 3);
  const ring = textures[n * 3]!;
  const backMats = useRef<THREE.MeshBasicMaterial[]>([]);
  const refs = useRef<THREE.Group[]>([]);
  const bodies = useRef<THREE.Group[]>([]);
  const frontMeshes = useRef<THREE.Mesh[]>([]);
  const backMeshes = useRef<THREE.Mesh[]>([]);
  const ringerMat = useRef<THREE.MeshBasicMaterial>(null);
  const { camera } = useThree();

  type Box = { width: number; height: number; contentHeight?: number; baselineY?: number; footX?: number };
  // Plane sizes keep each painting at the character's world height, feet at the group origin.
  const plane = (box: Box, height: number) => {
    const h = (height * box.height) / (box.contentHeight ?? box.height);
    const w = (h * box.width) / box.height;
    return {
      h,
      w,
      offY: h / 2 - h * ((box.height - (box.baselineY ?? box.height)) / box.height),
      offX: w / 2 - (w * (box.footX ?? box.width / 2)) / box.width,
    };
  };
  const frontSizes = WALKERS.map((w) => plane(art.characters[w.id]! as Box, WORLD_HEIGHT_M[w.id]));
  const backSizes = frontSizes;

  useFrame(() => {
    const t = clock.current.t;
    const progress = smooth(WALK_START, WALK_ARRIVE, t);
    WALKERS.forEach((walker, i) => {
      const g = refs.current[i];
      const body = bodies.current[i];
      if (!g || !body) return;
      const u = Math.min(0.985, Math.max(0, 0.12 + progress * 0.86 + walker.lead * (1 - progress)));
      const p = PATH.getPointAt(u);
      const tangent = PATH.getTangentAt(u);
      const side = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize();
      const pathPos = new THREE.Vector3(p.x + side.x * walker.lateral, 0, p.z + side.z * walker.lateral);
      // Final steps: settle onto their spots in front of the door.
      const settle = smooth(WALK_ARRIVE - 1.5, WALK_ARRIVE, t);
      g.position.lerpVectors(pathPos, new THREE.Vector3(walker.door[0], 0, walker.door[1]), settle);
      g.rotation.set(0, Math.atan2(camera.position.x - g.position.x, camera.position.z - g.position.z), 0);

      // Acting: hello (front, a happy hop each), the turn-around (squash to edge-on), the walk.
      const facingFront = t < TURN_AT + 0.12;
      const walking = t > WALK_START && t < WALK_ARRIVE - 0.2;
      const hello = t > MEET_FROM + 0.4 + i * 0.25 && t < MEET_FROM + 1.0 + i * 0.25;
      const helloK = hello ? Math.sin(((t - (MEET_FROM + 0.4 + i * 0.25)) / 0.6) * Math.PI) : 0;
      const breathe = Math.sin(t * 2.2 + i) * 0.015;
      const turnK = Math.abs(t - TURN_AT - 0.12) < 0.12 ? Math.abs(t - TURN_AT - 0.12) / 0.12 : 1;
      const step = Math.sin(t * 9 + i * 1.7);
      body.position.y = walking ? Math.abs(step) * 0.05 : helloK * 0.22;
      body.rotation.z = walking ? step * 0.04 : 0;
      body.scale.set(Math.max(0.04, turnK) * (1 - helloK * 0.05), 1 + breathe + helloK * 0.08 - (walking ? (1 - Math.abs(step)) * 0.03 : 0), 1);
      const frontMesh = frontMeshes.current[i];
      const backMesh = backMeshes.current[i];
      if (frontMesh && backMesh) {
        frontMesh.visible = facingFront;
        backMesh.visible = !facingFront;
      }
      // Painted walk steps alternate while walking away.
      const mat = backMats.current[i];
      if (mat && !walker.ringer) mat.map = walking && Math.floor(t * 3.6 + i * 0.5) % 2 === 1 ? backStep[i]! : back[i]!;
    });
    // The ringer's arm goes up for the bell, then down.
    if (ringerMat.current) {
      const ringing = t > BELL_RING_AT - 0.45 && t < BELL_RING_AT + 1.3;
      const walkingNow = t > WALK_START && t < WALK_ARRIVE - 0.2;
      const r = WALKERS.findIndex((w) => w.ringer);
      ringerMat.current.map = ringing ? ring : walkingNow && Math.floor(t * 3.6) % 2 === 1 ? backStep[r]! : back[r]!;
    }
  });

  return (
    <>
      {WALKERS.map((walker, i) => (
        <group key={walker.id} ref={(g) => g && (refs.current[i] = g)}>
          <group ref={(g) => g && (bodies.current[i] = g)}>
            <mesh ref={(m) => m && (frontMeshes.current[i] = m)} position={[frontSizes[i]!.offX, frontSizes[i]!.offY, 0]}>
              <planeGeometry args={[frontSizes[i]!.w, frontSizes[i]!.h]} />
              <meshBasicMaterial map={front[i]} alphaTest={0.4} color="#e4ddf6" side={THREE.DoubleSide} />
            </mesh>
            <mesh ref={(m) => m && (backMeshes.current[i] = m)} position={[backSizes[i]!.offX, backSizes[i]!.offY, 0]} visible={false}>
              <planeGeometry args={[backSizes[i]!.w, backSizes[i]!.h]} />
              <meshBasicMaterial
                ref={(m) => {
                  if (!m) return;
                  backMats.current[i] = m;
                  if (walker.ringer) ringerMat.current = m;
                }}
                map={back[i]}
                alphaTest={0.4}
                color="#d8d2f0"
                side={THREE.DoubleSide}
              />
            </mesh>
          </group>
          {/* soft contact shadow */}
          <mesh rotation-x={-Math.PI / 2} position={[0, 0.04, 0]}>
            <circleGeometry args={[frontSizes[i]!.w * 0.32, 20]} />
            <meshBasicMaterial color="#05030d" transparent opacity={0.45} depthWrite={false} />
          </mesh>
        </group>
      ))}
    </>
  );
}

// ---- atmosphere ---------------------------------------------------------------------------------

function Atmosphere({ clock, art }: { clock: MutableRefObject<IntroClock>; art: ArtManifest }) {
  const { scene, camera } = useThree();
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
    sheets.current.forEach((m, i) => {
      const s = sheetSpots[i]!;
      m.position.x = s.x + Math.sin(t * s.speed + i) * 3;
      // Always face the camera, and only near the ground: ground mist fades out while the camera
      // is high (the opening view) and drifts in as it swoops down.
      m.quaternion.copy(camera.quaternion);
      (m.material as THREE.MeshBasicMaterial).opacity = 0.42 * smooth(30, 12, camera.position.y);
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

// ---- camera rig (drone path, zoom, focus) -------------------------------------------------------

const posCurve = new THREE.CatmullRomCurve3(CAMERA_KEYS.map((k) => new THREE.Vector3(...k.pos)), false, 'centripetal');
const targetCurve = new THREE.CatmullRomCurve3(CAMERA_KEYS.map((k) => new THREE.Vector3(...k.target)), false, 'centripetal');

/** Map time to a curve parameter: each key interval spans an equal share of the curve. */
function keyParam(t: number) {
  const last = CAMERA_KEYS.length - 1;
  if (t <= CAMERA_KEYS[0]!.t) return { u: 0, i: 0, s: 0 };
  for (let i = 0; i < last; i += 1) {
    const a = CAMERA_KEYS[i]!;
    const b = CAMERA_KEYS[i + 1]!;
    if (t < b.t) {
      const s = (t - a.t) / (b.t - a.t);
      // Ease within each segment slightly so pushes feel motivated, but keep momentum.
      const eased = s * 0.35 + (s * s * (3 - 2 * s)) * 0.65;
      return { u: (i + eased) / last, i, s: eased };
    }
  }
  return { u: 1, i: last - 1, s: 1 };
}

function CameraRig({ clock, reducedMotion, focusTarget }: { clock: MutableRefObject<IntroClock>; reducedMotion: boolean; focusTarget: THREE.Vector3 }) {
  const { camera } = useThree();
  const target = useMemo(() => new THREE.Vector3(), []);
  useFrame(() => {
    const t = clock.current.t;
    const { u, i, s } = keyParam(t);
    const a = CAMERA_KEYS[i]!;
    const b = CAMERA_KEYS[Math.min(i + 1, CAMERA_KEYS.length - 1)]!;
    if (reducedMotion) {
      // No flying: hold each shot and cut (the overlay fades at cuts).
      const k = s < 0.5 ? a : b;
      camera.position.set(...k.pos);
      target.set(...k.target);
      focusTarget.set(...k.focus);
      (camera as THREE.PerspectiveCamera).fov = k.fov;
    } else {
      camera.position.copy(posCurve.getPoint(u));
      targetCurve.getPoint(u, target);
      // Gentle handheld drift so even holds feel alive.
      camera.position.x += Math.sin(t * 0.7) * 0.06;
      camera.position.y += Math.sin(t * 0.9) * 0.04;
      focusTarget.set(
        THREE.MathUtils.lerp(a.focus[0], b.focus[0], s),
        THREE.MathUtils.lerp(a.focus[1], b.focus[1], s),
        THREE.MathUtils.lerp(a.focus[2], b.focus[2], s),
      );
      (camera as THREE.PerspectiveCamera).fov = THREE.MathUtils.lerp(a.fov, b.fov, s);
    }
    camera.lookAt(target);
    (camera as THREE.PerspectiveCamera).updateProjectionMatrix();
  });
  return null;
}

// ---- assembled world ----------------------------------------------------------------------------

function ReadySignal({ onReady }: { onReady: () => void }) {
  useEffect(() => {
    onReady();
  }, [onReady]);
  return null;
}

export function IntroWorld({ clock, art, effects, reducedMotion, onReady }: WorldProps) {
  const focusTarget = useMemo(() => new THREE.Vector3(0, 0, 30), []);
  const layer = (key: string) => assetUrl(art.layers[key]!.src);
  return (
    <>
      <Sky clock={clock} moonUrl={layer('sky/moon')} panoramaUrl={layer('sky/panorama')} cloudUrls={['sky/cloud-a', 'sky/cloud-b', 'sky/cloud-c', 'sky/cloud-d'].map(layer)} />
      <Atmosphere clock={clock} art={art} />
      <GroundAndPath floorUrl={layer('forest/floor')} groundUrl={layer('forest/ground-tile')} aerialUrl={layer('forest/aerial')} clock={clock} />
      <PaintedForest art={art} />
      <PaintedCafe art={art} clock={clock} />
      <Walkers art={art} clock={clock} />
      <CameraRig clock={clock} reducedMotion={reducedMotion} focusTarget={focusTarget} />
      {effects && (
        <EffectComposer multisampling={0}>
          <DepthOfField target={focusTarget} focalLength={0.05} bokehScale={1.3} height={900} />
          <Bloom luminanceThreshold={0.72} luminanceSmoothing={0.2} intensity={0.75} mipmapBlur />
          <Vignette offset={0.25} darkness={0.7} />
        </EffectComposer>
      )}
      <ReadySignal onReady={onReady} />
    </>
  );
}
