/**
 * Many-coloured magic potions: every card is its own magic ingredient colour (order.cardColors).
 * Each pour lands as its own coloured layer (so every term of the sum is visible in the jug),
 * removing scoops from the top, and a correct serve swirls all the layers into one finished
 * potion colour. Presentation only — amounts still come from rules.ts.
 */
import type { OrderDefinition, PortionAction } from './types';

export interface LiquidLayer {
  /** Units from the bottom of the first jug where the layer starts and ends. */
  readonly from: number;
  readonly to: number;
  readonly color: string;
}

/** The ingredient colour a card pours (its own colour; falls back to the main potion colour). */
export function cardColor(order: OrderDefinition, cardId: string): string {
  const index = order.cards.findIndex((c) => c.id === cardId);
  return order.cardColors[index] ?? order.liquidColor;
}

/** The jug's contents as layers, bottom to top. */
export function liquidLayers(order: OrderDefinition, history: readonly PortionAction[]): LiquidLayer[] {
  const stack: { units: number; color: string }[] = [];
  if (order.startUnits > 0) stack.push({ units: order.startUnits, color: order.liquidColor });
  for (const action of history) {
    const card = order.cards.find((c) => c.id === action.cardId);
    if (!card) continue;
    if (action.op === 'add') {
      const color = cardColor(order, card.id);
      const top = stack[stack.length - 1];
      if (top && top.color === color) top.units += card.units;
      else stack.push({ units: card.units, color });
    } else {
      let left = card.units;
      while (left > 0 && stack.length > 0) {
        const top = stack[stack.length - 1]!;
        const take = Math.min(left, top.units);
        top.units -= take;
        left -= take;
        if (top.units === 0) stack.pop();
      }
    }
  }
  let at = 0;
  return stack.map((layer) => {
    const from = at;
    at += layer.units;
    return { from, to: at, color: layer.color };
  });
}

const toRgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

/** The finished potion's blended colour (volume-weighted). */
export function blendLayers(layers: readonly LiquidLayer[], fallback: string): string {
  const total = layers.reduce((s, l) => s + (l.to - l.from), 0);
  if (total === 0) return fallback;
  const sum = [0, 0, 0];
  for (const l of layers) {
    const w = (l.to - l.from) / total;
    toRgb(l.color).forEach((v, i) => (sum[i]! += v * w));
  }
  return `#${sum.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
}
