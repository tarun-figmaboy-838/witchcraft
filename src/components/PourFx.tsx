/**
 * The pour: a potion bottle (same colour as the jug's potion) lifts off the tapped card, floats
 * over the beaker, tips and pours a stream in — or, for Remove, dips in and draws liquid up —
 * then fades back. Purely visual: the state change has already happened; this only shows it.
 * Positions are measured from the real card and jug on screen, so it works at any size.
 */
import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import type { Operation } from '../game/types';
import { audio } from '../audio/AudioEngine';
import { layerUrl, useArt } from '../content/art';
import { PotionBottle } from './PotionBottle';

export interface PourTrigger {
  /** Changes every time a portion is applied. */
  readonly seq: number;
  readonly op: Operation;
  /** data-testid of the card that was used, e.g. "card-4/8". */
  readonly cardTestId: string;
  /** Jug amount before and after (units) and the denominator: the stream lands on the surface. */
  readonly fromUnits: number;
  readonly toUnits: number;
  readonly denominator: number;
  /** The card's potion colour (each order mixes two potions). */
  readonly color?: string;
}

/** Whole pour: lift off the card, arc over the rim, tip, pour, tip back, fly off. */
export const POUR_MS = 2800;
/** When the stream reaches the potion, and how long it runs (the jug level animates in this window). */
export const STREAM_AT = 0.4;
export const STREAM_FOR = 0.43;

/* Measured calibration of the glass sprite (see PotionJug): "1 cup" line and empty line. */
const CUP_TOP = 0.13;
const CUP_BOTTOM = 0.895;

export function PourFx({ trigger, color }: { readonly trigger: PourTrigger | null; readonly color: string }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const cork = layerUrl(useArt(), 'ui/potion-cork');

  useEffect(() => {
    const root = rootRef.current;
    if (!trigger || !root) return undefined;
    const reduced = document.documentElement.classList.contains('reduced-motion') || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      audio.play(trigger.op === 'add' ? 'pour' : 'scoop');
      return undefined;
    }
    const { fromUnits, toUnits, denominator: den } = trigger;
    const add = trigger.op === 'add';
    // The vessel whose surface moves (past one cup, the second vessel).
    const vesselIndex = Math.max(fromUnits, toUnits) > den ? 1 : 0;
    const card = document.querySelector<HTMLElement>(`[data-testid="${CSS.escape(trigger.cardTestId)}"]`);
    const jug = document.querySelector<HTMLElement>(`[data-testid="vessel-${vesselIndex}"]`);
    if (!card || !jug) return undefined;
    const c = card.getBoundingClientRect();
    const j = jug.getBoundingClientRect();
    const bottle = root.querySelector<HTMLElement>('.pourfx__carrier')!;
    const stream = root.querySelector<HTMLElement>('.pourfx__stream')!;
    const splash = root.querySelector<HTMLElement>('.pourfx__splash')!;
    const size = Math.max(72, Math.min(140, j.width * 0.85));
    bottle.style.width = `${size}px`;

    const levelY = (units: number) => {
      const local = Math.max(0, Math.min(den, units - vesselIndex * den));
      return j.top + j.height * (CUP_BOTTOM - ((CUP_BOTTOM - CUP_TOP) * local) / den);
    };
    const fromY = levelY(fromUnits);
    const toY = levelY(toUnits);

    // Positions are of the bottle's MOUTH (the rotation pivot, like a real pour): the body swings
    // up and back while the mouth stays just over the rim.
    const from = { x: c.left + c.width / 2, y: c.top - size * 0.2 };
    // Pour from the left part of the rim so the tipped bottle's body sits beside the jug (not over
    // the equation board); scoop by dipping straight in.
    const over = add ? { x: j.left + j.width * 0.3, y: j.top - size * 0.04 } : { x: j.left + j.width * 0.5, y: fromY + size * 0.05 };
    const peak = { y: Math.min(from.y, j.top) - size * 1.25 };
    const tilt = add ? 108 : 176;
    const t = (x: number, y: number, r: number, s = 1) => `translate(${x - size / 2}px, ${y - size * 0.06}px) rotate(${r}deg) scale(${s})`;
    const s0 = STREAM_AT;
    const s1 = STREAM_AT + STREAM_FOR;

    const anims: Animation[] = [
      bottle.animate(
        [
          { transform: t(from.x, from.y, 0, 0.5), opacity: 0, offset: 0 },
          { transform: t(from.x, from.y - size * 0.5, -6, 0.85), opacity: 1, offset: 0.08, easing: 'cubic-bezier(.3,.6,.4,1)' },
          // Straight up first, then across above the rim — never in front of the glass.
          { transform: t(from.x, peak.y, 0, 0.9), opacity: 1, offset: 0.18, easing: 'cubic-bezier(.4,0,.5,1)' },
          { transform: t((from.x + over.x) / 2, peak.y - size * 0.1, 6, 0.95), opacity: 1, offset: 0.24, easing: 'linear' },
          { transform: t(over.x, over.y, add ? 18 : 0, 1), opacity: 1, offset: 0.3, easing: 'cubic-bezier(.3,.7,.3,1)' },
          // Tip, wait for the first drop, pour, tip back.
          { transform: t(over.x, over.y, tilt, 1), opacity: 1, offset: s0 - 0.02, easing: 'cubic-bezier(.4,0,.3,1)' },
          { transform: t(over.x, over.y + (add ? 0 : size * 0.04), tilt + (add ? 8 : 0), 1), opacity: 1, offset: s1 },
          { transform: t(over.x, over.y - size * 0.1, add ? 30 : -6, 1), opacity: 1, offset: s1 + 0.08, easing: 'cubic-bezier(.4,0,.3,1)' },
          { transform: t(over.x + size * 0.8, over.y - size * 1.1, add ? 10 : -12, 0.6), opacity: 0, offset: 1 },
        ],
        { duration: POUR_MS, fill: 'forwards' },
      ),
    ];

    // The stream: from the bottle's lip down to the (moving) surface for Add; up from the
    // surface into the bottle's mouth for Remove. Its length follows the level as it changes.
    const lipX = over.x;
    const lipY = add ? over.y + 2 : over.y;
    stream.style.left = `${lipX}px`;
    stream.style.top = `${lipY}px`;
    stream.classList.toggle('is-rising', !add);
    stream.style.display = add ? '' : 'none';
    const len = (y: number) => Math.max(8, y - lipY);
    const h0 = len(fromY);
    const h1 = len(toY);
    stream.style.height = `${Math.max(h0, h1)}px`;
    const sc = (h: number) => (h / Math.max(h0, h1)).toFixed(4);
    anims.push(
      stream.animate(
        [
          { transform: 'scaleY(0)', opacity: 0, offset: 0 },
          { transform: 'scaleY(0)', opacity: 0, offset: s0 - 0.04 },
          { transform: `scaleY(${sc(h0)})`, opacity: 1, offset: s0 + 0.02 },
          { transform: `scaleY(${sc(h1)})`, opacity: 1, offset: s1 - 0.02 },
          { transform: `scaleY(${sc(h1)}) translateY(${add ? 6 : -6}%)`, opacity: 0, offset: s1 + 0.05 },
          { transform: 'scaleY(0)', opacity: 0, offset: 1 },
        ],
        { duration: POUR_MS, fill: 'forwards' },
      ),
    );
    // Splash ring + droplets where the stream meets the potion (rides the rising surface).
    splash.style.left = `${lipX}px`;
    splash.style.width = `${j.width * 0.5}px`;
    anims.push(
      splash.animate(
        [
          { top: `${fromY}px`, opacity: 0, offset: 0 },
          { top: `${fromY}px`, opacity: 0, offset: s0 },
          { top: `${fromY}px`, opacity: 1, offset: s0 + 0.04 },
          { top: `${toY}px`, opacity: 1, offset: s1 - 0.02 },
          { top: `${toY}px`, opacity: 0, offset: s1 + 0.06 },
          { top: `${toY}px`, opacity: 0, offset: 1 },
        ],
        { duration: POUR_MS, fill: 'forwards' },
      ),
    );
    // Pop! The cork flies off as the bottle lifts (put back for the next pour).
    const corkEl = root.querySelector<HTMLElement>('.pourfx__cork');
    if (corkEl) {
      anims.push(
        corkEl.animate(
          [
            { transform: 'translate(0, 0) rotate(0deg)', opacity: 1, offset: 0 },
            { transform: 'translate(0, 0) rotate(0deg)', opacity: 1, offset: 0.1 },
            { transform: `translate(${size * 0.5}px, ${-size * 1.1}px) rotate(160deg)`, opacity: 1, offset: 0.2 },
            { transform: `translate(${size * 0.9}px, ${-size * 0.6}px) rotate(300deg)`, opacity: 0, offset: 0.3 },
            { transform: 'translate(0, 0)', opacity: 0, offset: 1 },
          ],
          { duration: POUR_MS, fill: 'forwards' },
        ),
      );
      const timers = [
        window.setTimeout(() => audio.play('pop'), POUR_MS * 0.11),
        window.setTimeout(() => audio.play(add ? 'pourStream' : 'slurp'), POUR_MS * STREAM_AT),
        window.setTimeout(() => audio.play('splash'), POUR_MS * (STREAM_AT + 0.05)),
      ];
      return () => {
        timers.forEach((id) => window.clearTimeout(id));
        anims.forEach((a) => a.cancel());
      };
    }
    return () => anims.forEach((a) => a.cancel());
  }, [trigger]);

  return createPortal(
    <div ref={rootRef} className="pourfx" aria-hidden="true" style={{ ['--potion' as string]: trigger?.color ?? color }}>
      <div className="pourfx__stream">
        <span className="pourfx__flow" />
      </div>
      <div className="pourfx__splash">
        <span className="pourfx__ring" />
        <span className="pourfx__drop pourfx__drop--1" />
        <span className="pourfx__drop pourfx__drop--2" />
        <span className="pourfx__drop pourfx__drop--3" />
      </div>
      <div className="pourfx__carrier">
        <PotionBottle color={trigger?.color ?? color} className="pourfx__bottle" open />
        {cork && <img className="pourfx__cork" src={cork} alt="" />}
      </div>
    </div>,
    document.body,
  );
}
