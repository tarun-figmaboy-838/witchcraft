/**
 * Shared helpers for the painted 3D exterior (intro and ending): the clock both scenes drive their
 * worlds with, easing, deterministic randomness, soft radial textures and the forest path.
 */
import * as THREE from 'three';

/** One clock (seconds) read every frame by everything in a world. */
export interface SceneClock {
  t: number;
}

export const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Deterministic pseudo-random numbers so the forest is the same every time. */
export function seeded(seed: number) {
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

export function radialTexture(inner: string, outer: string, size = 128) {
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
