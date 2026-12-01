/**
 * A night sky full of stars: three layers (tiny, small, bright) drawn as box-shadows on one dot
 * each, so ~170 stars cost three elements. Positions are fixed (seeded), each layer twinkles at its
 * own pace, and the brightest have a soft glow. Upper part of the screen only (`height` vh).
 */
import { useMemo } from 'react';

function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function layer(count: number, seed: number, height: number, color: string, glow: number) {
  const rand = seeded(seed);
  return Array.from({ length: count }, () => {
    const x = (rand() * 100).toFixed(2);
    // More stars near the top, fewer toward the horizon.
    const y = (Math.pow(rand(), 1.4) * height).toFixed(2);
    return `${x}vw ${y}vh ${glow}px ${glow ? glow / 3 : 0}px ${color}`;
  }).join(', ');
}

export function StarField({ height = 60 }: { readonly height?: number }) {
  const layers = useMemo(
    () => [
      { cls: 'starfield__layer--tiny', shadow: layer(160, 7, height, 'rgba(255,255,255,0.9)', 0) },
      { cls: 'starfield__layer--small', shadow: layer(70, 23, height, '#fff8e1', 3) },
      { cls: 'starfield__layer--bright', shadow: layer(20, 91, height * 0.8, '#ffffff', 8) },
    ],
    [height],
  );
  return (
    <div className="starfield" aria-hidden="true">
      {layers.map((l) => (
        <span key={l.cls} className={`starfield__layer ${l.cls}`} style={{ boxShadow: l.shadow }} />
      ))}
    </div>
  );
}
