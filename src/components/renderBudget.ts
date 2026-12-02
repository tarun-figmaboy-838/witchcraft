/**
 * How much drawing work the device can afford. Settings.quality picks it: 'high' always draws
 * everything at full rate, 'low' always draws light, and 'auto' (the default) starts full and drops
 * to light if the device keeps missing frames (a phone that cannot keep up). Light means painted
 * characters are redrawn less often and never sharper than the screen's 1×, and 3D scenes render at
 * 1× without blur or glow. Presentation only — never game state.
 */
import { useEffect, useState } from 'react';
import type { Quality } from '../game/state';

export interface RenderBudget {
  /** Painted characters (2D rig canvases) are redrawn at most this often. */
  readonly spriteFps: number;
  /** Canvas pixels per CSS pixel, at most (also never sharper than the painting itself). */
  readonly spriteDpr: number;
  /** 3D: post effects (depth of field, bloom, vignette) and the largest pixel ratio. */
  readonly effects3d: boolean;
  readonly dpr3d: number;
  /** 3D crowd billboards (the ending) are redrawn at most this often. */
  readonly crowdFps: number;
}

const FULL: RenderBudget = { spriteFps: 30, spriteDpr: 2, effects3d: true, dpr3d: 2, crowdFps: 30 };
const HIGH: RenderBudget = { ...FULL, spriteFps: 60 };
const LIGHT: RenderBudget = { spriteFps: 20, spriteDpr: 1, effects3d: false, dpr3d: 1, crowdFps: 12 };

let quality: Quality = 'auto';
let struggling = false;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

export function renderBudget(): RenderBudget {
  if (quality === 'low' || (quality === 'auto' && struggling)) return LIGHT;
  return quality === 'high' ? HIGH : FULL;
}

export function setQualitySetting(next: Quality): void {
  if (next === quality) return;
  quality = next;
  notify();
}

/** The current budget, re-rendering when it changes (for scenes that set it on a component). */
export function useRenderBudget(): RenderBudget {
  const [budget, setBudget] = useState(renderBudget);
  useEffect(() => {
    const on = () => setBudget(renderBudget());
    listeners.add(on);
    on();
    return () => {
      listeners.delete(on);
    };
  }, []);
  return budget;
}

/**
 * Watch the frame rate (for quality 'auto'): if the median frame of two 2-second windows in a row
 * takes longer than ~33 ms (under ~30 fps), the device is struggling — switch to the light budget
 * for the rest of the visit. The median ignores one-off hitches (loading, a decode). Returns stop().
 */
export function watchFrameRate(): () => void {
  const WINDOW_MS = 2000;
  let raf = 0;
  let last = performance.now();
  let windowStart = last;
  let frames: number[] = [];
  let slowWindows = 0;
  const tick = (now: number) => {
    raf = requestAnimationFrame(tick);
    const dt = now - last;
    last = now;
    // A hidden tab pauses frames; long gaps are not jank.
    if (document.hidden || dt > 1000) {
      frames = [];
      windowStart = now;
      return;
    }
    frames.push(dt);
    if (now - windowStart < WINDOW_MS || frames.length < 8) return;
    windowStart = now;
    const median = [...frames].sort((a, b) => a - b)[Math.floor(frames.length / 2)]!;
    frames = [];
    slowWindows = median > 33 ? slowWindows + 1 : 0;
    if (slowWindows >= 2 && !struggling) {
      struggling = true;
      notify();
      cancelAnimationFrame(raf);
    }
  };
  raf = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(raf);
}
