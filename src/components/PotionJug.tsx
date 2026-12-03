/**
 * The calibrated measuring jug(s) — the visual model of the fraction.
 *
 * Each vessel is exactly one cup split into `denominator` equal parts:
 *  - graduation marks are etched on the glass (one per part, "1 cup" at the top line);
 *  - the potion shows faint layer lines between parts so they can be counted; newly poured
 *    parts glow as they settle, removed parts leave a fading dashed outline;
 *  - one tag beside the surface shows the total amount;
 *  - after a wrong serve, a gold target line appears and the extra (too much) or missing
 *    (too little) parts are highlighted, with a short "1 part too much" tag.
 * Orders past one cup show two one-cup vessels; the second fills only after the first is full.
 * Painted glass (Figma AI sprite) sits in front of the liquid. Presentation only.
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { layerUrl, useArt } from '../content/art';
import { formatAmountWithMixed, formatFraction, splitIntoVessels } from '../game/rules';
import { FALL_MS, POUR_MS, STREAM_AT, STREAM_FOR, pourPlan } from './PourFx';
import type { LiquidLayer } from '../game/mix';

export type JugTone = 'normal' | 'wrong' | 'right';

interface Props {
  readonly denominator: number;
  readonly units: number;
  /** Units before the last action (shows added / removed parts). */
  readonly previousUnits: number | null;
  readonly liquidColor: string;
  readonly potionName: string;
  readonly tone?: JugTone;
  readonly showSecondVessel?: boolean;
  /** Shown only after a wrong serve: the target level and the gap. */
  readonly targetUnits?: number | null;
  /** A pour is playing: the level waits for the stream, then rises with it. */
  readonly pouring?: boolean;
  /** The potion as coloured layers (one per pour; see game/mix.ts). Defaults to one colour. */
  readonly layers?: readonly LiquidLayer[];
  /** The blended potion colour the layers swirl into on a correct serve. */
  readonly blend?: string;
}

type CellKind = 'empty' | 'filled' | 'added' | 'removed' | 'excess' | 'missing';

function classify(g: number, units: number, prev: number | null, target: number | null): CellKind {
  if (target !== null && units > target && g >= target && g < units) return 'excess';
  if (target !== null && units < target && g >= units && g < target) return 'missing';
  if (prev !== null && units > prev && g >= prev && g < units) return 'added';
  if (prev !== null && units < prev && g >= units && g < prev) return 'removed';
  return g < units ? 'filled' : 'empty';
}

export function PotionJug({ denominator, units, previousUnits, liquidColor, potionName, tone = 'normal', showSecondVessel = false, targetUnits = null, pouring = false, layers, blend }: Props) {
  const current: readonly LiquidLayer[] = layers ?? (units > 0 ? [{ from: 0, to: units, color: liquidColor }] : []);
  // Whenever the level goes down (scooping out, Undo, Try again, the Help practice), keep drawing
  // the potion as it was until the level has finished moving: the parts leaving drain away in
  // their own colour. With the new layers they would be empty — only glitter and shading, a dim
  // grey ghost — while the level slides down. (Holding a little longer is invisible: the lowered
  // level clips the old layers.)
  const [held, setHeld] = useState<readonly LiquidLayer[] | null>(null);
  const drawn = useRef(current);
  const lastUnits = useRef(units);
  useLayoutEffect(() => {
    const dropped = units < lastUnits.current;
    lastUnits.current = units;
    if (!dropped) return undefined;
    setHeld(drawn.current);
    const id = window.setTimeout(() => setHeld(null), pouring ? POUR_MS + 400 : 700);
    return () => window.clearTimeout(id);
    // Only a change of level starts a hold.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [units]);
  const stack = held ?? current;
  // Remember what was drawn — after the drop check above, which needs the previous drawing.
  useLayoutEffect(() => {
    drawn.current = stack;
  });
  const [first, second] = splitIntoVessels(units, denominator);
  const showTarget = tone === 'wrong' && targetUnits !== null;
  const target = showTarget ? targetUnits : null;
  const twoVessels = showSecondVessel || units > denominator || (previousUnits ?? 0) > denominator || (target ?? 0) > denominator;
  const diff = target !== null ? Math.abs(units - target) : 0;

  // The single amount tag sits on the vessel holding the surface.
  const surfaceVessel = units > denominator ? 1 : 0;
  const amountLabel = units === 0 ? null : `${formatFraction(units, denominator)} ${units > denominator ? 'cups' : 'cup'}`;

  // Each jug's level rises only while the stream lands in it (a pour past one cup fills the first
  // jug, then the second — see pourPlan).
  const plan = pouring && previousUnits !== null ? pourPlan(previousUnits, units, denominator) : null;
  const timingFor = (index: number) => {
    const w = plan?.find((p) => p.vessel === index);
    return w ? { delay: Math.round(w.on + FALL_MS - 20), ms: Math.round(w.off - w.on + 120) } : null;
  };

  const vessel = (index: number) => {
    const cells: CellKind[] = Array.from({ length: denominator }, (_, local) => classify(index * denominator + local, units, previousUnits, target));
    const vesselUnits = index === 0 ? first : second;
    const localTarget = target === null ? null : Math.min(denominator, Math.max(0, target - index * denominator));
    const targetInThis = target !== null && localTarget !== null && (index === 0 ? target <= denominator : target > denominator);
    return (
      <Vessel
        key={index}
        index={index}
        denominator={denominator}
        units={vesselUnits}
        cells={cells}
        color={liquidColor}
        layers={stack}
        tone={tone}
        amountLabel={index === surfaceVessel && target === null ? amountLabel : null}
        targetLevel={targetInThis ? localTarget : null}
        targetLabel={targetInThis && target !== null ? formatFraction(target, denominator) : null}
        gapLabel={targetInThis && target !== null ? `${diff} ${diff === 1 ? 'part' : 'parts'} ${units > target ? 'too much' : 'short'}` : null}
        timing={timingFor(index)}
        risen={previousUnits !== null && previousUnits < units}
      />
    );
  };

  return (
    <div
      className={`jugs jugs--${tone}${twoVessels ? ' jugs--two' : ''}${pouring ? ' is-pouring' : ''}`}
      role="group"
      aria-label="Measuring jugs"
      data-testid="jugs"
      style={{
        ['--pour-delay' as string]: `${Math.round(POUR_MS * STREAM_AT)}ms`,
        ['--pour-ms' as string]: `${Math.round(POUR_MS * STREAM_FOR)}ms`,
        ['--mix' as string]: blend ?? liquidColor,
      }}
    >
      <p className="visually-hidden" aria-live="polite">
        {units === 0 ? 'The jug is empty.' : `The jug holds ${formatAmountWithMixed(units, denominator)} of ${potionName}: ${units} parts of ${denominator}.`}
      </p>
      <div className="jugs__row">
        {vessel(0)}
        {twoVessels && vessel(1)}
      </div>
    </div>
  );
}

interface VesselProps {
  /** This jug's own pour timing (its level rises only while the stream lands in it). */
  readonly timing: { readonly delay: number; readonly ms: number } | null;
  /** The level just rose (a pour): a jug that appears now starts empty and fills. */
  readonly risen: boolean;
  readonly index: number;
  readonly denominator: number;
  readonly units: number;
  readonly cells: readonly CellKind[];
  readonly color: string;
  readonly layers: readonly LiquidLayer[];
  readonly tone: JugTone;
  /** The total amount, shown beside the surface (only on the vessel that holds it). */
  readonly amountLabel: string | null;
  readonly targetLevel: number | null;
  readonly targetLabel: string | null;
  readonly gapLabel: string | null;
}

/*
 * Calibration box inside the glass sprite (percent of the sprite), measured from
 * public/assets/art/ui/jug-glass.webp: the "1 cup" line sits at 13%; the empty line (centre of
 * the curved glass floor) at 89.5%; the bowl's front lip, where the brass ring starts, at 93%.
 * The liquid always fills down to the lip so no empty glass shows under it.
 */
const CUP_TOP = 13;
const CUP_BOTTOM = 89.5;
const BOWL_LIP = 93;

function Vessel({ index, denominator, units, cells, color, layers, tone, amountLabel, targetLevel, targetLabel, gapLabel, timing, risen }: VesselProps) {
  const art = useArt();
  // The second jug appears when a pour runs past one cup. CSS can't animate the level of an
  // element that has just been added, so it would show up already holding its share before the
  // stream reaches it: start it empty for two frames, then the level rises with the stream.
  const [entering, setEntering] = useState(() => risen && units > 0);
  useEffect(() => {
    if (!entering) return undefined;
    let id = requestAnimationFrame(() => {
      id = requestAnimationFrame(() => setEntering(false));
    });
    return () => cancelAnimationFrame(id);
  }, [entering]);
  const shown = entering ? 0 : units;
  const glass = layerUrl(art, 'ui/jug-glass');
  const level = (u: number) => CUP_BOTTOM - ((CUP_BOTTOM - CUP_TOP) * u) / denominator; // % from top
  const ticks = Array.from({ length: denominator }, (_, i) => i + 1);
  let addedOrder = 0;

  // Liquid height within the box (cup top → bowl lip): the bowl below the empty line + the parts.
  const boxH = BOWL_LIP - CUP_TOP;
  // This vessel's slice of the potion layers, as fractions of the liquid box (bottom = 0).
  const bowl = (BOWL_LIP - CUP_BOTTOM) / boxH;
  const y = (u: number) => (u <= 0 ? 0 : bowl + ((1 - bowl) * u) / denominator);
  const local = layers
    .map((l) => ({ from: Math.max(0, l.from - index * denominator), to: Math.min(denominator, l.to - index * denominator), color: l.color, key: `${l.from}-${l.color}` }))
    .filter((l) => l.to > l.from);
  const topColor = local[local.length - 1]?.color ?? color;
  const liquidH = shown > 0 ? ((BOWL_LIP - CUP_BOTTOM) + ((CUP_BOTTOM - CUP_TOP) * shown) / denominator) / boxH : 0;
  const style = {
    ...(timing ? { ['--pour-delay' as string]: `${timing.delay}ms`, ['--pour-ms' as string]: `${timing.ms}ms` } : {}),
    ['--liquid' as string]: topColor,
    ['--fill' as string]: (shown / denominator).toFixed(4),
    ['--liquid-h' as string]: `${(liquidH * 100).toFixed(2)}%`,
    ['--cup-top' as string]: `${CUP_TOP}%`,
    ['--cup-bottom' as string]: `${CUP_BOTTOM}%`,
    ['--bowl-lip' as string]: `${BOWL_LIP}%`,
    ['--cells-bottom' as string]: `${(((BOWL_LIP - CUP_BOTTOM) / boxH) * 100).toFixed(2)}%`,
  } as CSSProperties;

  return (
    <div className={`vessel vessel--${tone}${shown > 0 ? ' has-liquid' : ''}`} style={style} data-testid={`vessel-${index}`} data-units={units}>
      <span className="vessel__glow" aria-hidden="true" />
      <div className="vessel__liquid-box" aria-hidden="true">
        <div className="vessel__liquid">
          {local.map((l, li) => (
            <span
              key={l.key}
              className={`vessel__layer${li === local.length - 1 ? ' is-top' : ''}`}
              style={{ ['--y0' as string]: y(l.from).toFixed(4), ['--y1' as string]: y(l.to).toFixed(4), ['--c' as string]: l.color } as CSSProperties}
            />
          ))}
          <span className="vessel__shade" />
          <span className="vessel__glitter" />
          <span className="vessel__glitter vessel__glitter--fine" />
          <span className="vessel__swirl" />
          <span className="vessel__surface" />
        </div>
        {/* One cell per equal part (bottom → top). */}
        <div className="vessel__cells">
          {cells.map((kind, i) => (
            <span
              key={i}
              className={`vessel__cell vessel__cell--${kind}${i === units - 1 ? ' is-top' : ''}`}
              style={kind === 'added' ? { animationDelay: `${(addedOrder++) * 90}ms` } : undefined}
            />
          ))}
        </div>
      </div>

      {shown > 0 && <span className="vessel__mist" style={{ top: `calc(${level(shown)}% - 3.5%)` }} aria-hidden="true" />}

      {glass ? (
        <img className="vessel__glass" src={glass} alt="" draggable={false} aria-hidden="true" />
      ) : (
        <div className="vessel__glass vessel__glass--fallback" aria-hidden="true" />
      )}

      {/* Graduations etched on the glass's left side, like a real measuring cylinder. */}
      <svg className="vessel__scale" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        {ticks.map((i) => {
          const major = i === denominator;
          return <line key={i} x1={14} x2={major ? 46 : 30} y1={level(i)} y2={level(i)} className={major ? 'vessel__tick vessel__tick--major' : 'vessel__tick'} />;
        })}
      </svg>
      <span className="vessel__etch" style={{ top: `${CUP_TOP}%` }} aria-hidden="true">
        1 cup
      </span>

      {targetLevel !== null && (
        <>
          <span className="vessel__target" style={{ top: `${level(targetLevel)}%` }} aria-hidden="true" />
          <span className="vessel__target-tag" style={{ top: `${level(targetLevel)}%` }} data-testid="target-tag">
            <span>
              Target <span className="fraction">{targetLabel}</span>
            </span>
            {gapLabel && (
              <span className="vessel__gap" data-testid="gap-tag">
                {gapLabel}
              </span>
            )}
          </span>
        </>
      )}

      {amountLabel && targetLevel === null && (
        <span className="vessel__mark vessel__mark--level" style={{ top: `${level(units)}%` }} data-testid={`vessel-${index}-label`}>
          <span className="fraction">{amountLabel}</span>
        </span>
      )}
    </div>
  );
}
