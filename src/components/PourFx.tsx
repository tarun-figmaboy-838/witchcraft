/**
 * The pour. A glass potion bottle lifts off the tapped card, pops its cork, glides above the
 * beaker and tips over the opening. The glittering potion leaves the neck in a natural thrown
 * arc (thick at the mouth, thinning as it speeds up, landing closer as the level rises). Inside
 * the bottle, the live liquid stays level with gravity as it tips, sloshes, and drains. Then the
 * bottle lifts, tips back and flies off. For Remove, the bottle hangs upside-down above the rim
 * and a magical stream rises from the surface into it while it fills. The bottle never passes
 * in front of the glass.
 * Purely visual: the state change has already happened. Positions come from the real card and
 * jug on screen, so it works at any size.
 */
import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import type { Operation } from '../game/types';
import { audio } from '../audio/AudioEngine';
import { layerUrl, useArt } from '../content/art';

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
  /** The card's potion colour. */
  readonly color?: string;
}

/** Whole pour: lift off the card, glide over the rim, tip, pour, tip back, fly off. */
export const POUR_MS = 3600;
/** When the stream reaches the potion, and how long it runs (the jug level animates in this window). */
export const STREAM_AT = 0.38;
export const STREAM_FOR = 0.44;

/* Measured calibration of the glass sprite (see PotionJug): "1 cup" line and empty line. */
const CUP_TOP = 0.13;
const CUP_BOTTOM = 0.895;
/* The pour-bottle art (420 × 586, see design/art/pipeline/make-pour-bottle.mjs), in bottle widths:
   the lip (rotation pivot), the round body's centre and radius. */
const MOUTH_Y = 136 / 420;
const BODY_Y = 384 / 420;
const BODY_R = 176 / 420;

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const easeInOut = (x: number) => (x < 0.5 ? 2 * x * x : 1 - (-2 * x + 2) ** 2 / 2);

/** Signed distance (in radii, + = below the centre) of a level surface holding `fill` of a round flask. */
function surfaceOffset(fill: number): number {
  const f = Math.max(0.001, Math.min(0.999, fill));
  let lo = -1;
  let hi = 1;
  for (let k = 0; k < 30; k += 1) {
    const d = (lo + hi) / 2;
    const below = (Math.acos(d) - d * Math.sqrt(1 - d * d)) / Math.PI; // area fraction below the line
    if (below > f) lo = d;
    else hi = d;
  }
  return (lo + hi) / 2;
}

export function PourFx({ trigger, color }: { readonly trigger: PourTrigger | null; readonly color: string }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const art = useArt();
  const cork = layerUrl(art, 'ui/potion-bottle-cork');
  const glass = layerUrl(art, 'ui/potion-bottle-glass');
  const inside = layerUrl(art, 'ui/potion-bottle-inside');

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
    const sea = root.querySelector<HTMLElement>('.pourfx__sea')!;
    const splash = root.querySelector<HTMLElement>('.pourfx__splash')!;
    const svg = root.querySelector<SVGSVGElement>('.pourfx__arc')!;
    const body = svg.querySelector<SVGPathElement>('.pourfx__arc-body')!;
    const glow = svg.querySelector<SVGPathElement>('.pourfx__arc-glow')!;
    const lines = svg.querySelectorAll<SVGPathElement>('.pourfx__arc-core, .pourfx__arc-spark');
    const size = Math.max(72, Math.min(132, j.width * 0.8));
    bottle.style.width = `${size}px`;
    svg.setAttribute('viewBox', `0 0 ${window.innerWidth} ${window.innerHeight}`);
    svg.classList.toggle('is-rising', !add);

    const levelY = (units: number) => {
      const local = Math.max(0, Math.min(den, units - vesselIndex * den));
      return j.top + j.height * (CUP_BOTTOM - ((CUP_BOTTOM - CUP_TOP) * local) / den);
    };
    const fromY = levelY(fromUnits);

    // Positions are of the bottle's MOUTH (the pivot): the body swings around it like a real pour.
    const from = { x: c.left + c.width / 2, y: c.top - size * 0.2 };
    // Add: mouth a little above the left of the opening, body tipped up beside the rim.
    // Remove: upside-down, mouth just above the middle of the rim.
    const over = add ? { x: j.left + j.width * 0.36, y: j.top - size * 0.36 } : { x: j.left + j.width * 0.5, y: j.top - size * 0.12 };
    // Where the bottle hovers before tipping and after (above the rim, never in front of the glass).
    const hover = add ? { x: over.x - size * 0.22, y: over.y - size * 0.8 } : { x: over.x, y: over.y - size * 0.55 };
    const peak = { y: Math.min(from.y, j.top) - size * 1.4 };
    const tilt = add ? 108 : 180;
    const t = (x: number, y: number, r: number, s = 1) => `translate(${x - size / 2}px, ${y - size * MOUTH_Y}px) rotate(${r}deg) scale(${s})`;
    const s0 = STREAM_AT;
    const s1 = STREAM_AT + STREAM_FOR;

    const anims: Animation[] = [
      bottle.animate(
        [
          { transform: t(from.x, from.y, 0, 0.5), opacity: 0, offset: 0 },
          { transform: t(from.x, from.y - size * 0.5, -6, 0.85), opacity: 1, offset: 0.07, easing: 'cubic-bezier(.3,.6,.4,1)' },
          // Straight up first, then across above the rim — never in front of the glass.
          { transform: t(from.x, peak.y, 0, 0.92), opacity: 1, offset: 0.16, easing: 'cubic-bezier(.45,0,.55,1)' },
          { transform: t(hover.x, hover.y, add ? 40 : 160, 1), opacity: 1, offset: 0.27, easing: 'cubic-bezier(.45,0,.55,1)' },
          // Tip over the opening, pour, then lift and tip back.
          { transform: t(over.x, over.y, tilt, 1), opacity: 1, offset: s0 - 0.03, easing: 'cubic-bezier(.45,0,.4,1)' },
          { transform: t(over.x, over.y, tilt + (add ? 8 : 0), 1), opacity: 1, offset: s1 },
          // Hold while the last drop leaves the mouth and falls in, then lift and tip back.
          { transform: t(over.x, over.y, tilt + (add ? 8 : 0), 1), opacity: 1, offset: s1 + 0.04, easing: 'cubic-bezier(.45,0,.4,1)' },
          { transform: t(hover.x, hover.y, add ? 30 : 170, 1), opacity: 1, offset: s1 + 0.13, easing: 'cubic-bezier(.45,0,.55,1)' },
          { transform: t(hover.x + size * 0.9, hover.y - size * 0.8, add ? 8 : 150, 0.6), opacity: 0, offset: 1 },
        ],
        { duration: POUR_MS, fill: 'forwards' },
      ),
    ];

    // Splash ring + droplets where the stream meets the potion (rides the moving surface).
    anims.push(
      splash.animate(
        [
          { opacity: 0, offset: 0 },
          { opacity: 0, offset: s0 },
          { opacity: 1, offset: s0 + 0.03 },
          { opacity: 1, offset: s1 - 0.02 },
          { opacity: 0, offset: s1 + 0.05 },
          { opacity: 0, offset: 1 },
        ],
        { duration: POUR_MS, fill: 'forwards' },
      ),
    );
    splash.style.left = `${over.x}px`;
    splash.style.top = `${fromY}px`;

    // ---- The live liquid and the stream, drawn every frame -----------------------------------
    // The middle of the jug's surface ellipse right now (empty jug: its floor).
    const liquidEl = jug.querySelector<HTMLElement>('.vessel__liquid');
    const surfaceEl = jug.querySelector<HTMLElement>('.vessel__surface');
    const liveSurface = () => {
      const lr = liquidEl?.getBoundingClientRect();
      if (!lr) return fromY;
      if (lr.height < 1) return lr.bottom;
      const sr = surfaceEl?.getBoundingClientRect();
      return sr && sr.height > 0 ? sr.top + sr.height / 2 : lr.top + 2;
    };
    const tOn = POUR_MS * s0 - 300; // liquid starts to flow as the bottle passes level
    const tOff = POUR_MS * s1 - 220; // flow stops while the bottle is still tipped; the last drop falls in
    const FALL = 320; // ms for liquid to fall from the mouth to the first surface
    const fill0 = add ? 0.84 : 0.1;
    const fill1 = add ? 0.3 : 0.62;
    const w0 = size * 0.19;
    const t0 = performance.now();
    let raf = 0;
    let prevAngle = 0;
    let prevOmega = 0;
    let slosh = 0;
    let sloshV = 0;
    let prevNow = t0;
    let pourAngle: number | null = null;

    const draw = () => {
      const now = performance.now();
      const el = now - t0;
      const dt = Math.max(1, now - prevNow) / 1000;
      prevNow = now;
      const p = el / POUR_MS;

      // Bottle angle (from the running animation) → the liquid stays level, with a damped slosh.
      const m = new DOMMatrixReadOnly(getComputedStyle(bottle).transform);
      const angle = Math.atan2(m.b, m.a);
      const omega = (angle - prevAngle) / dt;
      const alpha = (omega - prevOmega) / dt;
      prevAngle = angle;
      prevOmega = omega;
      sloshV += (-90 * slosh - 5 * sloshV - 0.012 * alpha) * dt;
      slosh = Math.max(-0.4, Math.min(0.4, slosh + sloshV * dt));
      // The jug's live surface (read from the jug itself, so the stream always lands on it).
      // All reads happen before any write, so the browser never re-lays out mid-frame.
      const surfaceY = liveSurface();
      const fill = fill0 + (fill1 - fill0) * easeInOut(clamp01((el - tOn) / (tOff - tOn)));
      const d = surfaceOffset(fill) * BODY_R * size;
      sea.style.setProperty('--d', `${d.toFixed(1)}px`);
      sea.style.setProperty('--tilt', `${(-angle + slosh + Math.sin(now / 160) * 0.025).toFixed(4)}rad`);
      splash.style.top = `${surfaceY}px`;
      const head = (el - tOn) / FALL;
      const tail = (el - tOff) / FALL;
      const pts: { x: number; y: number; w: number }[] = [];
      // Nothing is drawn before the first drop or after the last one has landed.
      if (head > 0 && tail < 1) {
        const N = 26;
        if (add) {
          // A thrown arc: the potion spills over the LOWER half of the open mouth, leaves along
          // the neck and falls under gravity to the surface (the root starts just inside the neck).
          // Once the flow stops, the falling remainder keeps its shape (the bottle's angle is frozen).
          if (el < tOff) pourAngle = angle;
          const ang = pourAngle ?? angle;
          const dir = { x: Math.sin(ang), y: -Math.cos(ang) };
          const lipDown = Math.sin(ang) >= 0 ? { x: Math.cos(ang), y: Math.sin(ang) } : { x: -Math.cos(ang), y: -Math.sin(ang) };
          const o = { x: over.x + lipDown.x * size * 0.1, y: over.y + lipDown.y * size * 0.1 };
          const A = j.width * 0.2;
          const vx = A;
          const vy = (dir.y / Math.max(0.2, dir.x)) * A;
          const H0 = fromY - o.y;
          const g = 2 * (H0 - vy);
          const H = surfaceY + 3 - o.y;
          const tauEnd = (-vy + Math.sqrt(vy * vy + 2 * g * H)) / g;
          const a = Math.min(tauEnd, Math.max(0, tail) * tauEnd);
          const b = Math.min(tauEnd, head * tauEnd);
          const speed0 = Math.hypot(vx, vy);
          if (a <= 0) pts.push({ x: o.x - dir.x * size * 0.07, y: o.y - dir.y * size * 0.07, w: w0 * 1.05 });
          for (let k = 0; k <= N; k += 1) {
            const tau = a + ((b - a) * k) / N;
            const sp = Math.hypot(vx, vy + g * tau);
            pts.push({ x: o.x + vx * tau, y: o.y + vy * tau + (g * tau * tau) / 2, w: w0 * Math.max(0.5, Math.sqrt(speed0 / sp)) });
          }
          splash.style.left = `${o.x + vx * tauEnd}px`;
        } else {
          // Remove: a magical stream rises from the surface into the upside-down mouth.
          const a = clamp01(tail);
          const b = clamp01(head);
          for (let k = 0; k <= N; k += 1) {
            const u = a + ((b - a) * k) / N; // 0 = surface, 1 = mouth
            const sway = Math.sin(now / 140 + u * 6) * 2.5 * (1 - u);
            pts.push({ x: over.x + sway, y: surfaceY + 3 + (over.y - surfaceY - 3) * u, w: w0 * (0.5 + 0.3 * u) });
          }
        }
      }
      if (pts.length > 1) {
        const wob = 1 + Math.sin(now / 75) * 0.05;
        const left: string[] = [];
        const right: string[] = [];
        const mid: string[] = [];
        for (let k = 0; k < pts.length; k += 1) {
          const q = pts[k]!;
          const r = pts[Math.min(pts.length - 1, k + 1)]!;
          const l = pts[Math.max(0, k - 1)]!;
          const dx = r.x - l.x;
          const dy = r.y - l.y || 0.001;
          const len = Math.hypot(dx, dy) || 1;
          const nx = -dy / len;
          const ny = dx / len;
          const hw = (q.w * wob) / 2;
          left.push(`${(q.x + nx * hw).toFixed(1)},${(q.y + ny * hw).toFixed(1)}`);
          right.unshift(`${(q.x - nx * hw).toFixed(1)},${(q.y - ny * hw).toFixed(1)}`);
          mid.push(`${(q.x + nx * hw * 0.3).toFixed(1)},${(q.y + ny * hw * 0.3).toFixed(1)}`);
        }
        const shape = `M${left.join(' L')} L${right.join(' L')} Z`;
        body.setAttribute('d', shape);
        glow.setAttribute('d', shape);
        lines.forEach((ln) => ln.setAttribute('d', `M${mid.join(' L')}`));
      } else {
        body.setAttribute('d', '');
        glow.setAttribute('d', '');
        lines.forEach((ln) => ln.setAttribute('d', ''));
      }
      if (p < 1) raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);

    // Pop! The cork flies off as the bottle lifts (put back for the next pour).
    const corkEl = root.querySelector<HTMLElement>('.pourfx__cork');
    if (corkEl) {
      anims.push(
        corkEl.animate(
          [
            { transform: 'translate(0, 0) rotate(0deg)', opacity: 1, offset: 0 },
            // Pop! right as the bottle leaves the card — gone before it swings or tips.
            { transform: 'translate(0, 0) rotate(0deg)', opacity: 1, offset: 0.04 },
            { transform: `translate(${size * 0.35}px, ${-size * 0.8}px) rotate(140deg)`, opacity: 1, offset: 0.09 },
            { transform: `translate(${size * 0.7}px, ${-size * 0.6}px) rotate(260deg)`, opacity: 0, offset: 0.14 },
            { transform: 'translate(0, 0)', opacity: 0, offset: 1 },
          ],
          { duration: POUR_MS, fill: 'forwards' },
        ),
      );
    }
    const timers = [
      window.setTimeout(() => audio.play('pop'), POUR_MS * 0.045),
      window.setTimeout(() => audio.play(add ? 'pourStream' : 'slurp'), tOn + FALL * 0.6),
      window.setTimeout(() => audio.play('splash'), tOn + FALL),
    ];
    return () => {
      cancelAnimationFrame(raf);
      timers.forEach((id) => window.clearTimeout(id));
      anims.forEach((a) => a.cancel());
    };
  }, [trigger]);

  const potion = trigger?.color ?? color;
  const mask = inside ? { maskImage: `url("${inside}")`, WebkitMaskImage: `url("${inside}")` } : undefined;
  return createPortal(
    <div ref={rootRef} className="pourfx" aria-hidden="true" style={{ ['--potion' as string]: potion }}>
      <div className="pourfx__splash">
        <span className="pourfx__ring" />
        <span className="pourfx__drop pourfx__drop--1" />
        <span className="pourfx__drop pourfx__drop--2" />
        <span className="pourfx__drop pourfx__drop--3" />
      </div>
      <div className="pourfx__carrier">
        <span className="pourfx__bottle">
          {/* The live potion inside (level with gravity), seen through the glass. */}
          <span className="pourfx__pool" style={mask}>
            <span className="pourfx__sea" style={{ ['--body-y' as string]: `${(BODY_Y / (586 / 420)) * 100}%` }}>
              <span className="pourfx__sea-glitter" />
            </span>
          </span>
          {glass && <img className="pourfx__glass" src={glass} alt="" draggable={false} />}
        </span>
        {cork && <img className="pourfx__cork" src={cork} alt="" />}
      </div>
      {/* The stream is drawn over the bottle: it spills out of the open mouth, over the lip. */}
      <svg className="pourfx__arc" preserveAspectRatio="none">
        <path className="pourfx__arc-glow" d="" />
        <path className="pourfx__arc-body" d="" />
        <path className="pourfx__arc-core" d="" />
        <path className="pourfx__arc-spark" d="" />
        <path className="pourfx__arc-spark pourfx__arc-spark--b" d="" />
      </svg>
    </div>,
    document.body,
  );
}
