/**
 * The café interior as a layered 2.5D scene, looking from behind the counter toward the door.
 * Each layer is a separate painted asset (Figma AI) placed at its own depth and animated:
 *
 *   outside (sky, stars, moon, drifting clouds, far forest, trees, fog, flyers and the waiting
 *   queue — seen through the windows and the open door)
 *   → wall (door and window openings are transparent)
 *   → door (swings open on its hinge when a customer arrives)
 *   → lantern (sways), shelf, cauldron (bubbles) → a soft scrim that calms the background
 *   → Willa and the customer → counter → light pools and vignette.
 *
 * Positions are percentages of a 16:9 "world" box that covers the stage. The scene does not
 * follow the pointer (that made the whole screen drift); life comes from ambient animation.
 * Presentation only — no game logic here.
 */
import { useRef } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { WORLD_HEIGHT_M, layerUrl, useArt } from '../../content/art';
import type { ArtManifest } from '../../content/art';
import { CharacterSprite } from '../../components/CharacterSprite';
import type { Expression, Motion } from '../../components/CharacterSprite';
import type { CharacterId, CustomerId } from '../../game/types';

/** One metre of character height, as a share of the world box height. */
/** Characters are big and close to the counter (fills the scene; keep in sync with --metre). */
const METRE_SHARE = 47;
export const METRE = `${METRE_SHARE}cqh`;

interface Props {
  readonly customer: CustomerId | null;
  readonly customerKey: string;
  readonly customerExpression: Expression;
  readonly customerMotion: Motion;
  readonly customerLabel: string;
  readonly customerArriving: boolean;
  /** The potion just worked: a magic aura, sparkle ring and glow-up in the potion's colour. */
  readonly customerEnchanted?: boolean;
  /** The previous customer walking back out through the door (for a moment after an order). */
  readonly leavingCustomer?: { readonly key: string; readonly id: CustomerId } | null;
  readonly willaExpression: Expression;
  /** Willa behind the counter's centre (intro) or at her usual spot beside it. */
  readonly willaSpot?: 'center' | 'side';
  /** Willa looks at the player, or turns to the customer (while they order, drink and react). */
  readonly willaFacing?: 'viewer' | 'customer';
  readonly queue: readonly CustomerId[];
  readonly doorOpen: boolean;
  readonly doorSign: 'OPEN' | 'CLOSED';
  /** The current order's potion colour (the bottle the customer drinks from). */
  readonly potionColor?: string;
  /** Rendered inside the world box above the counter (jug, coins…). */
  readonly children?: ReactNode;
}

/** Where a customer's face sits above the counter top (share of the world height). */
const FACE_ABOVE = 36;
const COUNTER_TOP = 27.5;

/**
 * Small customers stand on the step behind the counter so their face (mouth) is always above the
 * counter top; tall ones keep their feet low. Also exposes the customer's height for the bubble.
 */
function customerPlacement(art: ArtManifest | null | undefined, id: CustomerId | null): CSSProperties {
  if (!id) return {};
  const data = art?.characters[id];
  const height = WORLD_HEIGHT_M[id];
  const mouthShare = data?.mouth ? (data.baselineY - data.mouth.cy) / data.contentHeight : 0.7;
  const mouthM = height * mouthShare;
  const bottom = Math.min(COUNTER_TOP - 6, Math.max(2, FACE_ABOVE - METRE_SHARE * mouthM));
  return { ['--cust-bottom' as string]: `${bottom.toFixed(2)}%`, ['--cust-h' as string]: String(height) };
}

function Layer({ art, name, className, style }: { art: ArtManifest | null | undefined; name: string; className: string; style?: CSSProperties }) {
  const src = layerUrl(art, name);
  if (!src) return <div className={`${className} layer--missing`} style={style} aria-hidden="true" />;
  return <img className={className} style={style} src={src} alt="" draggable={false} decoding="async" aria-hidden="true" />;
}

export function CafeWorld(props: Props) {
  const art = useArt();
  const worldRef = useRef<HTMLDivElement>(null);

  return (
    <div className="world-frame" aria-hidden={false}>
      <div ref={worldRef} className={`world${props.leavingCustomer ? ' has-leaver' : ''}`} style={customerPlacement(art, props.customer)}>
        {/* ---- Outside, seen through the door and windows -------------------------------- */}
        <div className="world__outside plane plane--outside" aria-hidden="true">
          <div className="sky" />
          <div className="stars" />
          <Layer art={art} name="sky/moon" className="moon" />
          <Layer art={art} name="sky/cloud-a" className="cloud cloud--a" />
          <Layer art={art} name="sky/cloud-c" className="cloud cloud--b" />
          <Layer art={art} name="forest/far" className="far-forest" />
          <Layer art={art} name="forest/pine-a" className="out-tree out-tree--1" />
          <Layer art={art} name="forest/twisted-a" className="out-tree out-tree--2" />
          <Layer art={art} name="forest/pine-b" className="out-tree out-tree--3" />
          <Layer art={art} name="forest/dead-a" className="out-tree out-tree--4" />
          <Layer art={art} name="forest/lantern-post" className="out-lantern" />
          <Layer art={art} name="forest/mushrooms" className="out-mushrooms" />
          {/* Waiting queue: outside in the fog, glimpsed only through the open doorway. */}
          <div className="queue">
            {props.queue.map((id, index) => (
              <CharacterSprite key={id} id={id as CharacterId} metre={`calc(${METRE} * 0.6)`} motion="idle" className={`queue__member queue__member--${index}`} />
            ))}
          </div>
          <Layer art={art} name="fx/fog-a" className="out-fog out-fog--1 fx-light" />
          <Layer art={art} name="fx/fog-c" className="out-fog out-fog--2 fx-light" />
        </div>

        {/* ---- Room: full-size depth planes (a camera can dolly through them, see .world.is-walking) */}
        <div className="plane plane--wall">
          <Layer art={art} name="scene/interior-wall" className="wall" />
          <div className={`door-hinge${props.doorOpen ? ' is-open' : ''}`} aria-hidden="true">
            <Layer art={art} name="scene/door" className="door" />
            <span className={`door-sign door-sign--${props.doorSign.toLowerCase()}`}>{props.doorSign}</span>
          </div>
          <Layer art={art} name="scene/shelf" className="shelf" />
          <Layer art={art} name="fx/magic-glow" className="shelf-glow fx-light" />
          {/* Moonlight falling through the two windows. */}
          <Layer art={art} name="fx/moonbeam" className="moonbeam moonbeam--1 fx-light" />
          <Layer art={art} name="fx/moonbeam" className="moonbeam moonbeam--2 fx-light" />
        </div>
        <div className="plane plane--props">
          {/* The glow is a sibling of the swinging lantern (not inside it): a light that is screen-
              blended inside a transformed box would show its black backing as a square. */}
          <Layer art={art} name="fx/candle" className="lantern-halo fx-light" />
          <div className="lantern-pivot" aria-hidden="true">
            <Layer art={art} name="scene/lantern" className="lantern" />
          </div>
          <Layer art={art} name="fx/motes" className="motes fx-light" />
          <div className="cauldron-wrap" aria-hidden="true">
            <Layer art={art} name="scene/cauldron" className="cauldron" />
            <span className="bubble-fx bubble-fx--1" />
            <span className="bubble-fx bubble-fx--2" />
            <span className="bubble-fx bubble-fx--3" />
          </div>
        </div>

        {/* Calm the room behind the action: a soft dim + haze so customer, jug and controls lead. */}
        <div className="room-scrim" aria-hidden="true" />

        {/* ---- Characters ------------------------------------------------------------------ */}
        <div className="plane plane--chars">
          <CharacterSprite
            id="willa"
            metre={METRE}
            expression={props.willaExpression}
            motion={props.willaExpression === 'happy' ? 'bounce' : 'idle'}
            facing={props.willaFacing ?? 'viewer'}
            className={`willa${props.willaSpot === 'center' ? ' is-center' : ''}`}
            label="Willa Wisteria, the café witch"
          />
          {props.leavingCustomer && (
            <CharacterSprite
              key={props.leavingCustomer.key}
              id={props.leavingCustomer.id}
              metre={METRE}
              motion="walk"
              away
              className="customer is-leaving"
              style={customerPlacement(art, props.leavingCustomer.id)}
              label=""
            />
          )}
          {props.customer && (
            <CharacterSprite
              key={props.customerKey}
              readyKey={props.customerKey}
              id={props.customer}
              metre={METRE}
              expression={props.customerExpression}
              motion={props.customerMotion}
              drinkColor={props.potionColor}
              className={`customer${props.customerArriving ? ' is-arriving' : ''}${props.customerEnchanted ? ' is-enchanted' : ''}`}
              style={props.potionColor ? ({ ['--potion' as string]: props.potionColor } as CSSProperties) : undefined}
              label={props.customerLabel}
            />
          )}
        </div>

        {/* ---- Counter and light ------------------------------------------------------------ */}
        <div className="plane plane--counter">
          <div className="counter-wrap">
            <Layer art={art} name="scene/counter" className="counter-art" />
          </div>
          <Layer art={art} name="scene/candles" className="candles" />
          <Layer art={art} name="fx/candle" className="candle-glow fx-light" />
        </div>
        <Layer art={art} name="fx/lamp-pool" className="lamp-pool fx-light" />
        <div className="vignette" aria-hidden="true" />

        {props.children}
      </div>
    </div>
  );
}
