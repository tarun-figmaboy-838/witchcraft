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
import { useLayoutEffect, useRef } from 'react';
import type { CSSProperties } from 'react';
import { PotionBottle } from './PotionBottle';

export interface LineupPortion {
  readonly id: string;
  readonly color: string;
}

interface Props {
  readonly portions: readonly LineupPortion[];
  readonly on: boolean;
}

/** Space kept clear at the screen edges, CSS pixels. */
const EDGE = 10;

export function PortionLineup({ portions, on }: Props) {
  const ref = useRef<HTMLDivElement>(null);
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
          <PotionBottle color={p.color} className="lineup__bottle" />
        </span>
      ))}
    </div>
  );
}
