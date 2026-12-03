/**
 * While a customer orders, the counter shows the portions this order can use — the same tinted
 * bottles and stacked fractions as the cards — so the player sees the options before the jug comes
 * in. When it goes, the bottles drop away towards the tray. Presentation only: the cards in the
 * tray are the controls (and say the same to screen readers).
 *
 * It stands over the jug, but always fully on screen: on a phone the café is wider than the screen
 * (panned to the customer), so it slides sideways and, if needed, shrinks to fit (measured when it
 * appears and on resize — never per frame).
 */
import { useLayoutEffect, useRef } from 'react';
import type { CSSProperties } from 'react';
import { PotionBottle } from './PotionBottle';

interface Props {
  readonly title: string;
  readonly portions: readonly { readonly id: string; readonly units: number; readonly color: string }[];
  readonly denominator: number;
  readonly on: boolean;
}

/** Space kept clear at the screen edges, CSS pixels. */
const EDGE = 10;

export function PortionLineup({ title, portions, denominator, on }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    const parent = el?.parentElement;
    if (!el || !parent) return undefined;
    const fit = () => {
      // The world may be scaled: compare its on-screen size with its layout size.
      const box = parent.getBoundingClientRect();
      const scale = parent.offsetWidth > 0 ? box.width / parent.offsetWidth : 1;
      const width = el.offsetWidth * scale;
      const room = window.innerWidth - 2 * EDGE;
      const shrink = Math.min(1, room / Math.max(1, width));
      const half = (width * shrink) / 2;
      const centre = box.left + box.width / 2;
      const wanted = Math.min(window.innerWidth - EDGE - half, Math.max(EDGE + half, centre));
      el.style.setProperty('--shift', `${((wanted - centre) / scale).toFixed(1)}px`);
      el.style.setProperty('--fit', shrink.toFixed(3));
    };
    fit();
    // Again once the layout settles: fonts, and the work area's pop-in as the customer arrives
    // (it is measured while still scaled down).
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
      <span className="lineup__title">{title}</span>
      <span className="lineup__row">
        {portions.map((p, i) => (
          <span key={p.id} className="lineup__item" style={{ ['--i' as string]: i } as CSSProperties}>
            <PotionBottle color={p.color} className="lineup__bottle" />
            <span className="pcard__frac lineup__frac">
              <span className="pcard__num">{p.units}</span>
              <span className="pcard__bar" />
              <span className="pcard__den">{denominator}</span>
            </span>
          </span>
        ))}
      </span>
    </div>
  );
}
