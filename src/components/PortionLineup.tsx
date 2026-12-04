/**
 * Potion bottles standing on the counter like a café display (big, a front and a back row, a
 * little overlapping) — no labels: each bottle has its card's colour, and the cards say the amount.
 * All the portions this order can use stand where the jug is, instead of it: when a customer comes
 * in (until the player chooses Add or Remove — the bottles drop away and the jug comes in) and
 * again while serving. The same tinted bottles as the cards and the pour. Presentation only: the tray's cards are the
 * controls (and the jug / equation say the same to screen readers).
 *
 * Always fully on screen: on a phone the café is wider than the screen (panned to the customer), so
 * the row slides sideways and, if needed, shrinks to fit (measured when it appears, when the work
 * area settles and on resize — never per frame).
 */
import { useEffect, useLayoutEffect, useRef } from 'react';
import type { CSSProperties } from 'react';
import { audio } from '../audio/AudioEngine';
import { sparkleBurst } from './MagicFx';
import { PotionBottle } from './PotionBottle';

export interface LineupPortion {
  readonly id: string;
  readonly color: string;
  /** Already poured into the jug: shown empty. */
  readonly empty?: boolean;
}

interface Props {
  readonly portions: readonly LineupPortion[];
  /** The bottles stand on the counter (the jug, a sibling in the same container, steps away). */
  readonly on: boolean;
  /** The potion's colour, for the jug's sparkles. */
  readonly jugColor: string;
  /** Sparkle on the swap (off while the counter itself is hidden, e.g. between customers). */
  readonly sparkle: boolean;
}

/** Space kept clear at the screen edges, CSS pixels. */
const EDGE = 10;

export function PortionLineup({ portions, on, jugColor, sparkle }: Props) {
  const ref = useRef<HTMLDivElement>(null);

  // The bottles and the jug never just swap: each bottle sparkles (in its colour, with a twinkle)
  // as it pops up or vanishes, and the jug sparkles as it appears or goes (when it was showing).
  const wasOn = useRef(on);
  useEffect(() => {
    const was = wasOn.current;
    wasOn.current = on;
    const el = ref.current;
    if (was === on || !sparkle || !el) return undefined;
    const timers: number[] = [];
    const later = (ms: number, fn: () => void) => timers.push(window.setTimeout(fn, ms));
    const centre = (target: Element | null | undefined, fy: number) => {
      const r = target?.getBoundingClientRect();
      return r && r.width > 0 ? { x: r.left + r.width / 2, y: r.top + r.height * fy } : null;
    };
    const items = [...el.querySelectorAll('.lineup__item')];
    const jug = el.parentElement?.querySelector('[data-testid="jugs"]');
    const jugSparkle = () => {
      const p = centre(jug, 0.6);
      if (!p) return;
      audio.play('sparkle');
      sparkleBurst(p.x, p.y, jugColor, 16);
    };
    const bottleSparkle = (i: number) => {
      const p = centre(items[i], 0.55);
      if (!p) return;
      audio.play('twinkle');
      sparkleBurst(p.x, p.y, portions[i]?.color, 8);
    };
    if (on) {
      // The jug goes (if it was on the counter), the bottles pop up one by one (CSS: 200 ms + 150 ms each).
      const shown = (n: Element | null | undefined) => Boolean(n) && Number(getComputedStyle(n!).opacity) > 0.5;
      if (shown(jug) && shown(el.parentElement)) jugSparkle();
      items.forEach((_, i) => later(320 + i * 150, () => bottleSparkle(i)));
    } else {
      // The bottles vanish together, then the jug appears.
      items.forEach((_, i) => later(i * 40, () => bottleSparkle(i)));
      later(220, jugSparkle);
    }
    return () => timers.forEach((id) => window.clearTimeout(id));
  }, [on, sparkle, jugColor, portions]);
  useLayoutEffect(() => {
    const el = ref.current;
    const parent = el?.parentElement;
    if (!el || !parent) return undefined;
    const fit = () => {
      // Measure where the row would be without any correction (same task: nothing is drawn between).
      el.style.setProperty('--shift', '0px');
      el.style.setProperty('--fit', '1');
      const box = el.getBoundingClientRect();
      if (box.width === 0) return;
      // The world may be scaled: compare the on-screen size with the layout size.
      const scale = el.offsetWidth > 0 ? box.width / el.offsetWidth : 1;
      const shrink = Math.min(1, (window.innerWidth - 2 * EDGE) / box.width);
      const half = (box.width * shrink) / 2;
      const centre = box.left + box.width / 2;
      const wanted = Math.min(window.innerWidth - EDGE - half, Math.max(EDGE + half, centre));
      el.style.setProperty('--shift', `${((wanted - centre) / scale).toFixed(1)}px`);
      el.style.setProperty('--fit', shrink.toFixed(3));
    };
    fit();
    // Again once the layout settles: fonts, and the work area's pop-in as the customer arrives.
    const later = window.setTimeout(fit, 450);
    const settled = (e: TransitionEvent) => {
      if (e.target === parent) fit();
    };
    parent.addEventListener('transitionend', settled);
    window.addEventListener('resize', fit);
    return () => {
      window.clearTimeout(later);
      parent.removeEventListener('transitionend', settled);
      window.removeEventListener('resize', fit);
    };
  }, [on, portions.length]);

  return (
    <div ref={ref} className={`lineup${on ? ' is-on' : ''}`} aria-hidden="true" data-testid="portion-lineup" data-on={on}>
      {portions.map((p, i) => (
        <span key={p.id} className="lineup__item" style={{ ['--i' as string]: i } as CSSProperties}>
          <PotionBottle color={p.color} className="lineup__bottle" empty={p.empty} />
        </span>
      ))}
    </div>
  );
}
