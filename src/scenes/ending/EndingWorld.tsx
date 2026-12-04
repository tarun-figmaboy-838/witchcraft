/**
 * The ending's world: the intro's painted forest, sky, mist and café (src/scenes/world3d/), with
 * Willa (full-body door sheet) and the eight customers as rigged painted billboards, the door tag,
 * the sneeze puffs and a camera that eases within a shot and cuts between shots (SHOTS in
 * src/content/ending.ts). Everything reads one clock.
 */
import { useEffect, useMemo } from 'react';
import type { MutableRefObject } from 'react';
import { useFrame, useLoader, useThree } from '@react-three/fiber';
import { Bloom, DepthOfField, EffectComposer, Vignette } from '@react-three/postprocessing';
import * as THREE from 'three';
import { assetUrl } from '../../content/assets';
import { WORLD_HEIGHT_M } from '../../content/art';
import type { ArtManifest } from '../../content/art';
import { BEATS, MONSTER_SPOTS, SHOTS, WILLA_DOOR_HEIGHT_M } from '../../content/ending';
import type { EndingCameraKey } from '../../content/ending';
import type { Vec3 } from '../../content/intro';
import type { CustomerId } from '../../game/types';
import { Atmosphere } from '../world3d/Atmosphere';
import { PaintedCafe, cafeGeometry } from '../world3d/Cafe';
import { PaintedForest } from '../world3d/Forest';
import { GroundAndPath } from '../world3d/Ground';
import type { SceneClock } from '../world3d/paint';
import { Sky } from '../world3d/Sky';
import { bellAngle, doorOpen, monsterAct, monsterBackPose, willaAct, willaBackPose } from './acting';
import { DoorTag, SneezePuffs, tagLayout } from './DoorTag';
import { IRIS_TAG_M, irisLayout } from './irisLayout';
import { RigBillboard } from './RigBillboard';

/** Narrow screens see at least this much width (the vertical field of view widens instead). */
const MIN_ASPECT = 1.4;

interface Props {
  readonly clock: MutableRefObject<SceneClock>;
  readonly art: ArtManifest;
  readonly effects: boolean;
  readonly reducedMotion: boolean;
  /** Texture refresh rate for the crowd billboards (from the render budget). */
  readonly crowdFps: number;
  /** Light budget: smaller character textures, Willa at 30 fps. */
  readonly lightMode: boolean;
  /** Written every frame: the tag's position on screen (CSS pixels), for the sparkle bursts. */
  readonly tagScreen: MutableRefObject<{ x: number; y: number }>;
  readonly onReady: () => void;
}

const CUSTOMER_IDS = Object.keys(MONSTER_SPOTS) as CustomerId[];

function cameraAt(t: number, reducedMotion: boolean): { shot: (typeof SHOTS)[number]; key: EndingCameraKey } {
  const shot = [...SHOTS].reverse().find((s) => s.from <= t) ?? SHOTS[0]!;
  const keys = shot.keys;
  let i = 0;
  while (i < keys.length - 2 && t > keys[i + 1]!.t) i += 1;
  const a = keys[i]!;
  const b = keys[Math.min(i + 1, keys.length - 1)]!;
  const raw = b.t === a.t ? 1 : Math.min(1, Math.max(0, (t - a.t) / (b.t - a.t)));
  if (reducedMotion) return { shot, key: raw < 0.5 ? a : b };
  // Smooth in and out — or, into a key marked 'out', fast at first then settling (blown back).
  const s = b.ease === 'out' ? 1 - (1 - raw) ** 3 : raw * raw * (3 - 2 * raw);
  const mix = (p: Vec3, q: Vec3): Vec3 => [p[0] + (q[0] - p[0]) * s, p[1] + (q[1] - p[1]) * s, p[2] + (q[2] - p[2]) * s];
  return { shot, key: { t, pos: mix(a.pos, b.pos), target: mix(a.target, b.target), fov: a.fov + (b.fov - a.fov) * s, focus: mix(a.focus, b.focus) } };
}

function EndingCamera({ clock, reducedMotion, tagCenter, focusTarget, tagScreen }: { clock: MutableRefObject<SceneClock>; reducedMotion: boolean; tagCenter: THREE.Vector3; focusTarget: THREE.Vector3; tagScreen: Props['tagScreen'] }) {
  const { camera, size } = useThree();
  const pos = useMemo(() => new THREE.Vector3(), []);
  const target = useMemo(() => new THREE.Vector3(), []);
  const projected = useMemo(() => new THREE.Vector3(), []);
  const forward = useMemo(() => new THREE.Vector3(), []);
  const right = useMemo(() => new THREE.Vector3(), []);
  useFrame(() => {
    const t = clock.current.t;
    const { shot, key } = cameraAt(t, reducedMotion);
    const cam = camera as THREE.PerspectiveCamera;
    pos.set(...key.pos);
    target.set(...key.target);
    focusTarget.set(...key.focus);
    if (shot.onTag) {
      pos.add(tagCenter);
      target.add(tagCenter);
      focusTarget.add(tagCenter);
    }
    // Narrow (portrait) screens: widen the vertical view so the width still fits the shot.
    const tanHalf = Math.tan(THREE.MathUtils.degToRad(key.fov / 2)) * Math.max(1, MIN_ASPECT / (size.width / Math.max(1, size.height)));
    cam.fov = THREE.MathUtils.radToDeg(2 * Math.atan(tanHalf));
    // For the iris and the end card: the tag moves to the circle's centre and fits inside it.
    if (shot.onTag) {
      const k = Math.min(1, Math.max(0, (t - (BEATS.iris - 0.6)) / 1.4));
      const ease = k * k * (3 - 2 * k);
      if (ease > 0) {
        const iris = irisLayout(size.width, size.height);
        const irisDist = IRIS_TAG_M / ((iris.d / size.height) * 2 * tanHalf);
        const dist = THREE.MathUtils.lerp(pos.distanceTo(target), irisDist, ease);
        forward.subVectors(pos, target).normalize();
        pos.copy(target).addScaledVector(forward, dist);
        const visibleH = 2 * dist * tanHalf;
        right.crossVectors(forward, camera.up).normalize().negate();
        const shiftX = (0.5 - iris.x) * visibleH * (size.width / size.height) * ease;
        const shiftY = (0.5 - iris.y) * visibleH * ease;
        pos.addScaledVector(right, shiftX).addScaledVector(camera.up, -shiftY);
        target.addScaledVector(right, shiftX).addScaledVector(camera.up, -shiftY);
      }
    }
    // A jolt: the door slamming, and the big sneeze. A damped wobble that starts from rest (its
    // phase counts from the hit, so the first frame doesn't jump) and dies away.
    if (!reducedMotion) {
      const jolt = (at: number, amp: number, hz: number) => {
        const d = t - at;
        return d > 0 && d < 1.5 ? amp * Math.exp(-d * 4.2) * Math.sin(d * hz * Math.PI * 2) : 0;
      };
      pos.x += jolt(BEATS.sneeze, 0.03, 7) + jolt(BEATS.doorShut[1], 0.01, 9);
      pos.y += jolt(BEATS.sneeze, 0.022, 5.5) + jolt(BEATS.doorShut[1], 0.008, 7);
    }
    // A gentle handheld drift on the wider shots.
    if (!reducedMotion && !shot.onTag) {
      pos.x += Math.sin(t * 0.7) * 0.03;
      pos.y += Math.sin(t * 0.9) * 0.02;
    }
    camera.position.copy(pos);
    camera.lookAt(target);
    cam.updateProjectionMatrix();
    projected.copy(tagCenter).project(camera);
    tagScreen.current.x = ((projected.x + 1) / 2) * size.width;
    tagScreen.current.y = ((1 - projected.y) / 2) * size.height;
  });
  return null;
}

/** The misty far forest behind the café (painted strip): fills the horizon in the front shots. */
function FarForest({ url, aspect }: { url: string; aspect: number }) {
  const tex = useLoader(THREE.TextureLoader, url);
  tex.colorSpace = THREE.SRGBColorSpace;
  const width = 76;
  const height = width / aspect;
  return (
    <mesh position={[0, height / 2 - 1.2, -30]} renderOrder={-1}>
      <planeGeometry args={[width, height]} />
      <meshBasicMaterial map={tex} transparent depthWrite={false} />
    </mesh>
  );
}

function ReadySignal({ onReady }: { onReady: () => void }) {
  useEffect(() => {
    onReady();
  }, [onReady]);
  return null;
}

export function EndingWorld({ clock, art, effects, reducedMotion, crowdFps, lightMode, tagScreen, onReady }: Props) {
  const focusTarget = useMemo(() => new THREE.Vector3(0, 1.2, 0), []);
  const layer = (key: string) => assetUrl(art.layers[key]!.src);
  const { door } = useMemo(() => cafeGeometry(art), [art]);
  const tagCenter = useMemo(() => tagLayout(art, door).plankWorld, [art, door]);
  return (
    <>
      <Sky clock={clock} moonUrl={layer('sky/moon')} panoramaUrl={layer('sky/panorama')} cloudUrls={['sky/cloud-a', 'sky/cloud-b', 'sky/cloud-c', 'sky/cloud-d'].map(layer)} />
      <Atmosphere clock={clock} art={art} />
      <GroundAndPath floorUrl={layer('forest/floor')} groundUrl={layer('forest/ground-tile')} aerialUrl={layer('forest/aerial')} clock={clock} />
      <FarForest url={layer('forest/far')} aspect={art.layers['forest/far']!.width / art.layers['forest/far']!.height} />
      <PaintedForest art={art} />
      <PaintedCafe art={art} clock={clock} doorOpen={doorOpen} bellAngle={bellAngle} onDoor={<DoorTag art={art} clock={clock} door={door} reducedMotion={reducedMotion} />} />
      <SneezePuffs art={art} clock={clock} door={door} />
      <RigBillboard
        art={art}
        id="willa-door"
        speaker="willa"
        heightM={WILLA_DOOR_HEIGHT_M}
        clock={clock}
        act={willaAct}
        backPose={willaBackPose}
        resolution={lightMode ? 0.9 : 1.4}
        fps={lightMode ? 30 : 60}
        reducedMotion={reducedMotion}
        tint="#f4ecf6"
      />
      {CUSTOMER_IDS.map((id) => (
        <RigBillboard
          key={id}
          art={art}
          id={id}
          speaker={id}
          heightM={WORLD_HEIGHT_M[id]}
          clock={clock}
          act={(t) => monsterAct(id, t)}
          backPose={monsterBackPose}
          resolution={lightMode ? 0.5 : 0.75}
          fps={crowdFps}
          reducedMotion={reducedMotion}
          tint="#e6e0f6"
        />
      ))}
      <EndingCamera clock={clock} reducedMotion={reducedMotion} tagCenter={tagCenter} focusTarget={focusTarget} tagScreen={tagScreen} />
      {effects && (
        // Multisampled: geometry and cut-out edges are antialiased (with 0 samples every edge was jagged).
        <EffectComposer multisampling={4}>
          <DepthOfField target={focusTarget} focalLength={0.04} bokehScale={1.2} height={900} />
          <Bloom luminanceThreshold={0.72} luminanceSmoothing={0.2} intensity={0.75} mipmapBlur />
          <Vignette offset={0.25} darkness={0.7} />
        </EffectComposer>
      )}
      <ReadySignal onReady={onReady} />
    </>
  );
}
