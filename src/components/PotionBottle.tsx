/**
 * The potion bottle on the cards and the Serve button: the same clean glass bottle as the pour,
 * capped with its cork, holding the order's glittering potion (so every bottle on screen holds
 * the SAME potion as the jug). Falls back to a plain coloured flask if the art is missing.
 * tintedBottleCanvas (below) tints the painted bottle for the character rig's drinking pose.
 */
import type { CSSProperties } from 'react';
import { layerUrl, useArt } from '../content/art';

export function PotionBottle({ color, className, style, empty = false }: { readonly color: string; readonly className?: string; readonly style?: CSSProperties; /** Poured out: the glass without its potion. */ readonly empty?: boolean }) {
  const art = useArt();
  // The same clean glass bottle as the pour (design/art/pipeline/make-pour-bottle.mjs), capped
  // with its cork, holding the order's glittering potion.
  const glass = layerUrl(art, 'ui/potion-bottle-glass');
  const cork = layerUrl(art, 'ui/potion-bottle-cork');
  const inside = layerUrl(art, 'ui/potion-bottle-inside');
  const mask = inside ? { maskImage: `url("${inside}")`, WebkitMaskImage: `url("${inside}")` } : undefined;
  return (
    <span className={`pbottle${empty ? ' pbottle--empty' : ''}${className ? ` ${className}` : ''}`} style={{ ...style, ['--potion' as string]: color }} aria-hidden="true">
      {glass ? (
        <span className="pbottle__v">
          <span className="pbottle__pool" style={mask}>
            <span className="pbottle__potion" />
          </span>
          <img className="pbottle__glass" src={glass} alt="" draggable={false} />
          {cork && <img className="pbottle__cork" src={cork} alt="" draggable={false} />}
        </span>
      ) : (
        <span className="pbottle__fallback" />
      )}
    </span>
  );
}

/** The same tinted bottle drawn into a canvas (for the character rig's drinking pose). */
export function tintedBottleCanvas(bottle: HTMLImageElement, liquid: HTMLImageElement | null, color: string): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = bottle.naturalWidth;
  c.height = bottle.naturalHeight;
  const ctx = c.getContext('2d')!;
  ctx.drawImage(bottle, 0, 0);
  if (liquid) {
    const tint = document.createElement('canvas');
    tint.width = c.width;
    tint.height = c.height;
    const t = tint.getContext('2d')!;
    t.drawImage(liquid, 0, 0, c.width, c.height);
    t.globalCompositeOperation = 'source-in';
    t.fillStyle = color;
    t.fillRect(0, 0, c.width, c.height);
    ctx.globalCompositeOperation = 'color';
    ctx.drawImage(tint, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
  }
  return c;
}
