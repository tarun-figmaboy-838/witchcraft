import { describe, expect, it } from 'vitest';
import { getOrder } from '../../src/content/orders';
import { blendLayers, cardColor, liquidLayers } from '../../src/game/mix';

describe('many-coloured potion layers', () => {
  const first = getOrder(0); // 0 → 5/8, cards 1/8 2/8 3/8 4/8
  const card = (units: number) => first.cards.find((c) => c.units === units)!.id;

  it('gives every card its own ingredient colour, and every order has one colour per card', () => {
    const colors = first.cards.map((c) => cardColor(first, c.id));
    expect(new Set(colors).size).toBe(first.cards.length);
    for (let i = 0; i < 8; i += 1) expect(getOrder(i).cardColors).toHaveLength(getOrder(i).cards.length);
  });

  it('stacks one layer per pour, so each term of the sum is visible', () => {
    const layers = liquidLayers(first, [{ cardId: card(4), op: 'add' }, { cardId: card(1), op: 'add' }]);
    expect(layers).toEqual([
      { from: 0, to: 4, color: cardColor(first, card(4)) },
      { from: 4, to: 5, color: cardColor(first, card(1)) },
    ]);
  });

  it('removes from the top, across layers, and starts own jugs with the first potion', () => {
    const own = getOrder(1); // own jug 7/10 → 3/10
    const c = (units: number) => own.cards.find((x) => x.units === units)!.id;
    expect(liquidLayers(own, [])).toEqual([{ from: 0, to: 7, color: own.liquidColor }]);
    const layers = liquidLayers(own, [{ cardId: c(2), op: 'add' }, { cardId: c(5), op: 'remove' }]);
    expect(layers).toEqual([{ from: 0, to: 4, color: own.liquidColor }]);
  });

  it('blends by volume', () => {
    expect(blendLayers([{ from: 0, to: 1, color: '#000000' }, { from: 1, to: 2, color: '#ffffff' }], '#123456')).toBe('#808080');
    expect(blendLayers([], '#123456')).toBe('#123456');
  });
});
