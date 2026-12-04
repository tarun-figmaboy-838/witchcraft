/**
 * The intro's world (Part A) as a painted multiplane scene: every element is a separate painted
 * layer (Figma AI art, the same set the title and café use) placed at real depth in 3D space, so a
 * real camera can fly through it with true parallax — top-view dive through the clouds, drone
 * moves, zooms and focus pulls — while the look stays identical to the rest of the game.
 *
 * The sky, ground, forest, café and mist are shared with the ending (src/scenes/world3d/); this
 * file adds the intro's walking customers and its drone camera.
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
import { Atmosphere } from '../world3d/Atmosphere';
import { PaintedCafe } from '../world3d/Cafe';
import { PaintedForest } from '../world3d/Forest';
import { GroundAndPath } from '../world3d/Ground';
import { PATH, smooth } from '../world3d/paint';
import type { SceneClock } from '../world3d/paint';
import { Sky } from '../world3d/Sky';

export type IntroClock = SceneClock;

interface WorldProps {
  readonly clock: MutableRefObject<IntroClock>;
  readonly art: ArtManifest;
  readonly effects: boolean;
  readonly reducedMotion: boolean;
  readonly onReady: () => void;
}

/** The intro's door: opens after the bell gag. */
const introDoor = (t: number) => smooth(DOOR_OPEN_FROM, DOOR_OPEN_TO, t);
/** The bell rings once (a decaying swing). */
const introBell = (t: number) => {
  const dt = t - BELL_RING_AT;
  return dt > 0 ? Math.sin(dt * 14) * 0.32 * Math.exp(-dt * 2.2) : 0;
};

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
      <PaintedCafe art={art} clock={clock} doorOpen={introDoor} bellAngle={introBell} />
      <Walkers art={art} clock={clock} />
      <CameraRig clock={clock} reducedMotion={reducedMotion} focusTarget={focusTarget} />
      {effects && (
        // Multisampled: geometry and cut-out edges are antialiased (with 0 samples every edge was jagged).
        <EffectComposer multisampling={4}>
          <DepthOfField target={focusTarget} focalLength={0.05} bokehScale={1.3} height={900} />
          <Bloom luminanceThreshold={0.72} luminanceSmoothing={0.2} intensity={0.75} mipmapBlur />
          <Vignette offset={0.25} darkness={0.7} />
        </EffectComposer>
      )}
      <ReadySignal onReady={onReady} />
    </>
  );
}
