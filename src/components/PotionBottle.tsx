/**
 * The painted potion bottle (Figma AI), tinted to the order's potion colour, so every bottle on
 * screen — pour, cards, Serve, the customer's drink — holds the SAME potion as the jug.
 * The painting has a neutral light liquid; a mask of that liquid (from the art pipeline) is
 * filled with the potion colour and blended with `mix-blend-mode: color`, which keeps the painted
 * shading and highlights. Falls back to a plain coloured flask if the art is missing.
 */
import type { CSSProperties } from 'react';
import { layerUrl, useArt } from '../content/art';

export function PotionBottle({ color, className, style, open = false }: { readonly color: string; readonly className?: string; readonly style?: CSSProperties; readonly open?: boolean }) {
  const art = useArt();
  // `open`: the uncorked bottle (pouring); the cork is a separate piece the pour pops off.
  const bottle = layerUrl(art, open ? 'ui/potion-bottle-open' : 'ui/potion-bottle') ?? layerUrl(art, 'ui/potion-bottle');
  const liquid = layerUrl(art, 'ui/potion-bottle-liquid');
  return (
    <span className={`pbottle${className ? ` ${className}` : ''}`} style={{ ...style, ['--potion' as string]: color }} aria-hidden="true">
      {bottle ? (
        <>
          <img className="pbottle__art" src={bottle} alt="" draggable={false} />
          {liquid && <span className="pbottle__tint" style={{ maskImage: `url("${liquid}")`, WebkitMaskImage: `url("${liquid}")` }} />}
          {liquid && <span className="pbottle__glow" style={{ maskImage: `url("${liquid}")`, WebkitMaskImage: `url("${liquid}")` }} />}
          {liquid && <span className="pbottle__glitter" style={{ maskImage: `url("${liquid}")`, WebkitMaskImage: `url("${liquid}")` }} />}
        </>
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
