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

/* The pour-bottle art (420 × 586, see design/art/pipeline/make-pour-bottle.mjs), in bottle widths:
   the lip (rotation pivot), the round body's centre and radius. */
const MOUTH_Y = 136 / 420;
const BODY_Y = 384 / 420;
const BODY_R = 176 / 420;

/** Liquid takes this long to fall from the bottle's mouth to the potion. */
export const FALL_MS = 320;

export interface PourWindow {
  /** The jug the liquid lands in (0 = first, 1 = second). */
  readonly vessel: 0 | 1;
  /** When the flow starts and stops (ms from the start of the pour). */
  readonly on: number;
  readonly off: number;
}

/**
 * When liquid flows into (or out of) which jug. A pour that spills past one cup fills the first
 * jug to the top, the bottle tips up and glides over, then fills the second jug (Remove: the
 * second jug empties first). Shared by the pour animation and the jugs' level timing.
 */
export function pourPlan(fromUnits: number, toUnits: number, den: number): readonly PourWindow[] {
  const flowOn = POUR_MS * STREAM_AT - 300;
  const flowOff = POUR_MS * (STREAM_AT + STREAM_FOR) - 220;
  const lo = Math.min(fromUnits, toUnits);
  const hi = Math.max(fromUnits, toUnits);
  if (!(lo < den && hi > den)) return [{ vessel: hi > den ? 1 : 0, on: flowOn, off: flowOff }];
  const GAP = 420; // tip up, glide to the other jug, tip again
  const total = flowOff - flowOn - GAP;
  const add = toUnits > fromUnits;
  const firstShare = add ? (den - fromUnits) / (toUnits - fromUnits) : (fromUnits - den) / (fromUnits - toUnits);
  const w1 = Math.max(260, Math.min(total - 260, total * firstShare));
  const first: 0 | 1 = add ? 0 : 1;
  const second: 0 | 1 = add ? 1 : 0;
  return [
    { vessel: first, on: flowOn, off: flowOn + w1 },
    { vessel: second, on: flowOn + w1 + GAP, off: flowOff },
  ];
}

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
    const plan = pourPlan(fromUnits, toUnits, den);
    const card = document.querySelector<HTMLElement>(`[data-testid="${CSS.escape(trigger.cardTestId)}"]`);
    const jugEls = plan.map((w) => document.querySelector<HTMLElement>(`[data-testid="vessel-${w.vessel}"]`));
    if (!card || jugEls.some((el) => !el)) return undefined;
    const jugs = jugEls as HTMLElement[];
    const c = card.getBoundingClientRect();
    const rects = jugs.map((el) => el.getBoundingClientRect());
    const bottle = root.querySelector<HTMLElement>('.pourfx__carrier')!;
    const sea = root.querySelector<HTMLElement>('.pourfx__sea')!;
    const splash = root.querySelector<HTMLElement>('.pourfx__splash')!;
    const svg = root.querySelector<SVGSVGElement>('.pourfx__arc')!;
    const body = svg.querySelector<SVGPathElement>('.pourfx__arc-body')!;
    const glow = svg.querySelector<SVGPathElement>('.pourfx__arc-glow')!;
    const lines = svg.querySelectorAll<SVGPathElement>('.pourfx__arc-core, .pourfx__arc-spark');
    const size = Math.max(72, Math.min(132, rects[0]!.width * 0.8));
    bottle.style.width = `${size}px`;
    svg.setAttribute('viewBox', `0 0 ${window.innerWidth} ${window.innerHeight}`);
    svg.classList.toggle('is-rising', !add);

    // Positions are of the bottle's MOUTH (the pivot): the body swings around it like a real pour.
    const from = { x: c.left + c.width / 2, y: c.top - size * 0.2 };
    // Add: mouth a little above the left of the opening, body tipped up beside the rim.
    // Remove: upside-down, mouth just above the middle of the rim.
    const overOf = (j: DOMRect) => (add ? { x: j.left + j.width * 0.36, y: j.top - size * 0.36 } : { x: j.left + j.width * 0.5, y: j.top - size * 0.12 });
    const overs = rects.map(overOf);
    // Where the bottle hovers before tipping and after (above the rim, never in front of the glass).
    const hoverOf = (o: { x: number; y: number }) => (add ? { x: o.x - size * 0.22, y: o.y - size * 0.8 } : { x: o.x, y: o.y - size * 0.55 });
    const hover0 = hoverOf(overs[0]!);
    const hoverN = hoverOf(overs[overs.length - 1]!);
    const peak = { y: Math.min(from.y, rects[0]!.top) - size * 1.4 };
    const tilt = add ? 108 : 180;
    const t = (x: number, y: number, r: number, s = 1) => `translate(${x - size / 2}px, ${y - size * MOUTH_Y}px) rotate(${r}deg) scale(${s})`;
    const at = (ms: number) => Math.max(0, Math.min(1, ms / POUR_MS));

    // The bottle: lift off the card, glide above, then for each pour window tip over that jug and
    // pour; between two jugs it tips up (the flow stops) and glides over. Then lift and fly off.
    const frames: Keyframe[] = [
      { transform: t(from.x, from.y, 0, 0.5), opacity: 0, offset: 0 },
      { transform: t(from.x, from.y - size * 0.5, -6, 0.85), opacity: 1, offset: 0.07, easing: 'cubic-bezier(.3,.6,.4,1)' },
      { transform: t(from.x, peak.y, 0, 0.92), opacity: 1, offset: 0.16, easing: 'cubic-bezier(.45,0,.55,1)' },
      { transform: t(hover0.x, hover0.y, add ? 40 : 160, 1), opacity: 1, offset: 0.27, easing: 'cubic-bezier(.45,0,.55,1)' },
    ];
    plan.forEach((w, k) => {
      const o = overs[k]!;
      if (k > 0) {
        const prev = overs[k - 1]!;
        const lastOff = plan[k - 1]!.off;
        frames.push({ transform: t(prev.x, prev.y, tilt + (add ? 4 : 0), 1), opacity: 1, offset: at(lastOff + 90), easing: 'cubic-bezier(.45,0,.55,1)' });
        frames.push({ transform: t((prev.x + o.x) / 2, Math.min(prev.y, o.y) - size * 0.25, add ? 70 : 165, 1), opacity: 1, offset: at((lastOff + w.on) / 2 + 60), easing: 'cubic-bezier(.45,0,.55,1)' });
      }
      // The first jug: the flow starts as the bottle passes level. A later jug: the bottle is
      // already tipped over it when the flow restarts (no stream from mid-glide).
      frames.push({ transform: t(o.x, o.y, tilt, 1), opacity: 1, offset: at(w.on + (k === 0 ? 190 : -40)), easing: 'cubic-bezier(.45,0,.4,1)' });
      frames.push({ transform: t(o.x, o.y, tilt + (add ? 8 : 0), 1), opacity: 1, offset: at(w.off) });
    });
    const last = overs[overs.length - 1]!;
    const lastOff = plan[plan.length - 1]!.off;
    frames.push(
      // Hold while the last drop leaves the mouth and falls in, then lift and tip back.
      { transform: t(last.x, last.y, tilt + (add ? 8 : 0), 1), opacity: 1, offset: at(lastOff + 360), easing: 'cubic-bezier(.45,0,.4,1)' },
      { transform: t(hoverN.x, hoverN.y, add ? 30 : 170, 1), opacity: 1, offset: at(lastOff + 680), easing: 'cubic-bezier(.45,0,.55,1)' },
      { transform: t(hoverN.x + size * 0.9, hoverN.y - size * 0.8, add ? 8 : 150, 0.6), opacity: 0, offset: 1 },
    );
    const anims: Animation[] = [bottle.animate(frames, { duration: POUR_MS, fill: 'forwards' })];

    // ---- The live liquid and the stream, drawn every frame -----------------------------------
    // The middle of a jug's surface ellipse right now (empty jug: its floor).
    const liveSurface = (jug: HTMLElement) => {
      const lr = jug.querySelector<HTMLElement>('.vessel__liquid')?.getBoundingClientRect();
      if (!lr) return jug.getBoundingClientRect().bottom;
      if (lr.height < 1) return lr.bottom;
      const sr = jug.querySelector<HTMLElement>('.vessel__surface')?.getBoundingClientRect();
      return sr && sr.height > 0 ? sr.top + sr.height / 2 : lr.top + 2;
    };
    const flowTotal = plan.reduce((sum, w) => sum + (w.off - w.on), 0);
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
    const frozen: (number | null)[] = plan.map(() => null);
    const startDrop: (number | null)[] = plan.map(() => null);
    splash.style.opacity = '0';

    const draw = () => {
      const now = performance.now();
      const el = now - t0;
      const dt = Math.max(1, now - prevNow) / 1000;
      prevNow = now;

      // Reads first (bottle transform, jug surface), then writes — no forced layout mid-frame.
      const m = new DOMMatrixReadOnly(getComputedStyle(bottle).transform);
      const angle = Math.atan2(m.b, m.a);
      // The mouth is the pivot (transform-origin), so it sits at the origin + the translation.
      const mouth = { x: size / 2 + m.e, y: size * MOUTH_Y + m.f };
      // The pour window on screen now (the latest one that has started).
      let k = -1;
      for (let i = 0; i < plan.length; i += 1) if (el >= plan[i]!.on - 1) k = i;
      const w = k >= 0 ? plan[k]! : null;
      const surfaceY = w ? liveSurface(jugs[k]!) : 0;

      const omega = (angle - prevAngle) / dt;
      const alpha = (omega - prevOmega) / dt;
      prevAngle = angle;
      prevOmega = omega;
      sloshV += (-90 * slosh - 5 * sloshV - 0.012 * alpha) * dt;
      slosh = Math.max(-0.4, Math.min(0.4, slosh + sloshV * dt));
      // The bottle drains (or fills) only while liquid flows.
      const flowed = plan.reduce((sum, p) => sum + Math.max(0, Math.min(p.off - p.on, el - p.on)), 0);
      const fill = fill0 + (fill1 - fill0) * easeInOut(clamp01(flowed / flowTotal));
      const d = surfaceOffset(fill) * BODY_R * size;
      sea.style.setProperty('--d', `${d.toFixed(1)}px`);
      sea.style.setProperty('--tilt', `${(-angle + slosh + Math.sin(now / 160) * 0.025).toFixed(4)}rad`);

      const pts: { x: number; y: number; w: number }[] = [];
      let landing: { x: number; y: number } | null = null;
      if (w) {
        const head = (el - w.on) / FALL_MS;
        const tail = (el - w.off) / FALL_MS;
        // Nothing is drawn before the first drop or after the last one has landed.
        if (head > 0 && tail < 1) {
          const N = 26;
          if (add) {
            // A thrown arc: the potion spills over the LOWER half of the open mouth, leaves along
            // the neck and falls under gravity to the surface. Once the flow stops, the falling
            // remainder keeps its shape (angle and mouth frozen).
            if (el < w.off) frozen[k] = angle;
            const ang = frozen[k] ?? angle;
            if (startDrop[k] === null) startDrop[k] = surfaceY;
            const dir = { x: Math.sin(ang), y: -Math.cos(ang) };
            const lipDown = Math.sin(ang) >= 0 ? { x: Math.cos(ang), y: Math.sin(ang) } : { x: -Math.cos(ang), y: -Math.sin(ang) };
            const mo = el < w.off ? mouth : overs[k]!;
            const o = { x: mo.x + lipDown.x * size * 0.1, y: mo.y + lipDown.y * size * 0.1 };
            const A = rects[k]!.width * 0.2;
            const vx = A;
            const vy = (dir.y / Math.max(0.2, dir.x)) * A;
            const H0 = Math.max(10, startDrop[k]! - o.y);
            const g = 2 * (H0 - vy);
            const H = Math.max(4, surfaceY + 3 - o.y);
            const tauEnd = (-vy + Math.sqrt(Math.max(0, vy * vy + 2 * g * H))) / g;
            const a = Math.min(tauEnd, Math.max(0, tail) * tauEnd);
            const b = Math.min(tauEnd, head * tauEnd);
            const speed0 = Math.hypot(vx, vy);
            if (a <= 0) pts.push({ x: o.x - dir.x * size * 0.07, y: o.y - dir.y * size * 0.07, w: w0 * 1.05 });
            for (let i = 0; i <= N; i += 1) {
              const tau = a + ((b - a) * i) / N;
              const sp = Math.hypot(vx, vy + g * tau);
              pts.push({ x: o.x + vx * tau, y: o.y + vy * tau + (g * tau * tau) / 2, w: w0 * Math.max(0.5, Math.sqrt(speed0 / sp)) });
            }
            landing = { x: o.x + vx * tauEnd, y: surfaceY };
          } else {
            // Remove: a magical stream rises from the surface into the upside-down mouth.
            const a = clamp01(tail);
            const b = clamp01(head);
            for (let i = 0; i <= N; i += 1) {
              const u = a + ((b - a) * i) / N; // 0 = surface, 1 = mouth
              const sway = Math.sin(now / 140 + u * 6) * 2.5 * (1 - u);
              pts.push({ x: mouth.x + sway, y: surfaceY + 3 + (mouth.y - surfaceY - 3) * u, w: w0 * (0.5 + 0.3 * u) });
            }
            landing = { x: mouth.x, y: surfaceY };
          }
        }
      }
      if (landing && pts.length > 1) {
        splash.style.left = `${landing.x}px`;
        splash.style.top = `${landing.y}px`;
        splash.style.opacity = '1';
      } else {
        splash.style.opacity = '0';
      }
      if (pts.length > 1) {
        const wob = 1 + Math.sin(now / 75) * 0.05;
        const left: string[] = [];
        const right: string[] = [];
        const mid: string[] = [];
        for (let i = 0; i < pts.length; i += 1) {
          const q = pts[i]!;
          const r = pts[Math.min(pts.length - 1, i + 1)]!;
          const l = pts[Math.max(0, i - 1)]!;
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
      if (el < POUR_MS) raf = requestAnimationFrame(draw);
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
      window.setTimeout(() => audio.play(add ? 'pourStream' : 'slurp'), plan[0]!.on + FALL_MS * 0.6),
      window.setTimeout(() => audio.play('splash'), plan[0]!.on + FALL_MS),
      ...plan.slice(1).map((w) => window.setTimeout(() => audio.play(add ? 'pourStream' : 'slurp'), w.on + FALL_MS * 0.6)),
    ];
    return () => {
      cancelAnimationFrame(raf);
      timers.forEach((id) => window.clearTimeout(id));
      anims.forEach((a) => a.cancel());
      // Cut short (a new pour, or leaving the screen): leave nothing behind on screen.
      body.setAttribute('d', '');
      glow.setAttribute('d', '');
      lines.forEach((ln) => ln.setAttribute('d', ''));
      splash.style.opacity = '0';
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
