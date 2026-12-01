/**
 * Ghost-hand hint: a glowing ghostly hand (Figma AI sprite) floats to each target control in
 * turn, taps it with a ripple and loops until the player acts. It only points — the learner
 * always presses the buttons themselves.
 *
 * Targets are `data-testid` values of real buttons (e.g. "mode-add", "card-4/8"), measured on
 * screen every loop so the hand is right on any layout.
 */
import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { layerUrl, useArt } from '../content/art';

/** Fingertip position inside the sprite (fractions), measured from the art. */
const TIP = { x: 0.05, y: 0.95 };
const MOVE_MS = 650;
const TAP_MS = 380;
const HOLD_MS = 260;
const PAUSE_MS = 700;

export function GhostHand({ targets, active }: { readonly targets: readonly string[]; readonly active: boolean }) {
  const art = useArt();
  const src = layerUrl(art, 'ui/ghost-hand');
  const handRef = useRef<HTMLImageElement>(null);
  const rippleRef = useRef<HTMLSpanElement>(null);
  const key = targets.join('|');

  useEffect(() => {
    const hand = handRef.current;
    const ripple = rippleRef.current;
    if (!active || !hand || !ripple || targets.length === 0) return undefined;
    const reduced = document.documentElement.classList.contains('reduced-motion') || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    let frame = 0;
    let start = performance.now();

    const point = (id: string) => {
      const el = document.querySelector<HTMLElement>(`[data-testid="${CSS.escape(id)}"]`);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: r.left + r.width * 0.55, y: r.top + r.height * 0.55 };
    };
    const place = (x: number, y: number, scale: number, opacity: number) => {
      const w = hand.offsetWidth;
      const h = hand.offsetHeight;
      hand.style.transform = `translate(${x - w * TIP.x}px, ${y - h * TIP.y}px) scale(${scale})`;
      hand.style.opacity = String(opacity);
    };
    const pulse = (x: number, y: number, k: number) => {
      ripple.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%) scale(${0.4 + k * 1.4})`;
      ripple.style.opacity = String(Math.max(0, 0.9 - k));
    };

    const perStep = MOVE_MS + TAP_MS + HOLD_MS;
    const cycle = targets.length * perStep + PAUSE_MS;
    const ease = (s: number) => s * s * (3 - 2 * s);

    const tick = (now: number) => {
      const pts = targets.map(point);
      const elapsed = (now - start) % cycle;
      const stepIndex = Math.min(targets.length - 1, Math.floor(elapsed / perStep));
      const within = elapsed - stepIndex * perStep;
      const to = pts[stepIndex];
      const from = stepIndex === 0 ? (to ? { x: to.x + 90, y: to.y + 110 } : null) : pts[stepIndex - 1];
      if (!to || !from) {
        hand.style.opacity = '0';
      } else if (elapsed > targets.length * perStep) {
        place(to.x, to.y, 1, Math.max(0, 1 - (elapsed - targets.length * perStep) / 300));
        ripple.style.opacity = '0';
      } else if (within < MOVE_MS && !reduced) {
        const s = ease(within / MOVE_MS);
        place(from.x + (to.x - from.x) * s, from.y + (to.y - from.y) * s - Math.sin(s * Math.PI) * 30, 1, stepIndex === 0 ? Math.min(1, s * 2) : 1);
        ripple.style.opacity = '0';
      } else if (within < MOVE_MS + TAP_MS) {
        const k = reduced ? 0.5 : (within - MOVE_MS) / TAP_MS;
        place(to.x, to.y, 1 - Math.sin(k * Math.PI) * 0.16, 1);
        pulse(to.x, to.y, k);
      } else {
        place(to.x, to.y, 1, 1);
        ripple.style.opacity = '0';
      }
      frame = requestAnimationFrame(tick);
    };
    start = performance.now();
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      hand.style.opacity = '0';
      ripple.style.opacity = '0';
    };
    // `key` captures the target list.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, key]);

  if (!src) return null;
  return createPortal(
    <>
      <span ref={rippleRef} className="ghost-ripple" aria-hidden="true" />
      <img ref={handRef} className="ghost-hand" src={src} alt="" aria-hidden="true" data-testid="ghost-hand" data-active={active ? 'true' : 'false'} />
    </>,
    document.body,
  );
}
