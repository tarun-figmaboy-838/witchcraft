import { describe, expect, it } from 'vitest';
import { ORDERS, PRACTICE_ORDER, getOrder } from '../../src/content/orders';
import {
  applyPortion,
  buildEquation,
  currentUnits,
  equationToString,
  evaluateOrder,
  findSolution,
  formatAmountWithMixed,
  formatMixed,
  maxUnits,
  splitIntoVessels,
  undoLastPortion,
} from '../../src/game/rules';
import type { Operation, OrderDefinition, PortionAction } from '../../src/game/types';

/** Play a sequence like [['add', 4], ['add', 1]] by card numerator; throws if any step is illegal. */
function play(order: OrderDefinition, steps: ReadonlyArray<readonly [Operation, number]>): readonly PortionAction[] {
  let history: readonly PortionAction[] = [];
  for (const [op, units] of steps) {
    const card = order.cards.find((c) => c.units === units && !history.some((a) => a.cardId === c.id));
    if (!card) throw new Error(`No unused ${units}/${order.denominator} card in ${order.id}`);
    const result = applyPortion(order, history, op, card.id);
    if (!result.ok) throw new Error(`Step ${op} ${units} rejected: ${result.reason}`);
    history = result.history;
  }
  return history;
}

const cardOf = (order: OrderDefinition, units: number) => {
  const card = order.cards.find((c) => c.units === units);
  if (!card) throw new Error('missing card');
  return card;
};

describe('order data', () => {
  it('has the eight fixed orders in the required sequence', () => {
    expect(ORDERS.map((o) => o.customerId)).toEqual([
      'nibbles', 'bolt', 'tutu', 'howlie', 'bonnie', 'zuzu', 'snaggle', 'hissa',
    ]);
    const table = ORDERS.map((o) => [o.startUnits, o.targetUnits, o.denominator, o.cards.map((c) => c.units)]);
    expect(table).toEqual([
      [0, 5, 8, [1, 2, 3, 4]],
      [7, 3, 10, [1, 2, 4, 5]],
      [0, 7, 9, [1, 2, 4, 5]],
      [0, 7, 12, [2, 5, 9]],
      [0, 1, 5, [2, 3, 4]],
      [0, 4, 3, [1, 2, 3]],
      [1, 4, 6, [1, 3, 5]],
      [1, 3, 7, [2, 4, 5]],
    ]);
  });

  it.each(ORDERS.map((o) => [o.id, o] as const))('%s is internally consistent and solvable', (_id, order) => {
    const ids = new Set(order.cards.map((c) => c.id));
    expect(ids.size).toBe(order.cards.length);
    expect(order.startUnits).toBeGreaterThanOrEqual(0);
    expect(order.startUnits).toBeLessThanOrEqual(maxUnits(order));
    // Every card fits, even if all are poured in on top of the start amount.
    const allIn = order.startUnits + order.cards.reduce((sum, c) => sum + c.units, 0);
    expect(allIn).toBeLessThanOrEqual(maxUnits(order));
    expect(findSolution(order, [])).not.toBeNull();
  });

  it('uses globally unique card ids', () => {
    const all = [...ORDERS, PRACTICE_ORDER].flatMap((o) => o.cards.map((c) => c.id));
    expect(new Set(all).size).toBe(all.length);
  });
});

describe('example solutions from the specification all serve correctly', () => {
  const cases: Array<[number, ReadonlyArray<readonly [Operation, number]>]> = [
    [0, [['add', 4], ['add', 1]]],
    [0, [['add', 2], ['add', 3]]],
    [1, [['remove', 4]]],
    [1, [['remove', 5], ['add', 1]]],
    [2, [['add', 2], ['add', 5]]],
    [2, [['add', 1], ['add', 2], ['add', 4]]],
    [3, [['add', 2], ['add', 5]]],
    [3, [['add', 9], ['remove', 2]]],
    [4, [['add', 4], ['remove', 3]]],
    [4, [['add', 3], ['remove', 2]]],
    [5, [['add', 3], ['add', 1]]],
    [5, [['add', 2], ['add', 3], ['remove', 1]]],
    [6, [['add', 3]]],
    [6, [['add', 1], ['add', 5], ['remove', 3]]],
    [7, [['add', 2]]],
    [7, [['add', 4], ['remove', 2]]],
  ];
  it.each(cases)('order %i: %j', (index, steps) => {
    const order = getOrder(index);
    expect(evaluateOrder(order, play(order, steps))).toMatchObject({ correct: true, comparison: 'exact' });
  });
});

describe('unlisted but valid sequences are accepted (no answer whitelist)', () => {
  it('Count Nibbles: 4/8 + 3/8 − 2/8', () => {
    const order = getOrder(0);
    const history = play(order, [['add', 4], ['add', 3], ['remove', 2]]);
    expect(evaluateOrder(order, history).correct).toBe(true);
    expect(equationToString(buildEquation(order, history))).toBe('4/8 + 3/8 − 2/8 = 5/8');
  });

  it('Snaggle: 1/6 (own jug) + 3/6 = 4/6, and 1/6 + 1/6 + 5/6 − 3/6 — the starting liquid never consumes the 1/6 card', () => {
    const order = getOrder(6);
    const history = play(order, [['add', 3]]);
    expect(evaluateOrder(order, history).correct).toBe(true);
    expect(equationToString(buildEquation(order, history))).toBe('1/6 + 3/6 = 4/6');
    const longWay = play(order, [['add', 1], ['add', 5], ['remove', 3]]);
    expect(evaluateOrder(order, longWay).correct).toBe(true);
    expect(equationToString(buildEquation(order, longWay))).toBe('1/6 + 1/6 + 5/6 − 3/6 = 4/6');
  });

  it('Hissa: 1/7 (own jug) + 2/7 = 3/7, and 1/7 + 4/7 − 2/7 = 3/7 too; the old 4/7 answer is wrong', () => {
    const order = getOrder(7);
    expect(evaluateOrder(order, play(order, [['add', 2]])).correct).toBe(true);
    expect(equationToString(buildEquation(order, play(order, [['add', 2]])))).toBe('1/7 + 2/7 = 3/7');
    expect(evaluateOrder(order, play(order, [['add', 4], ['remove', 2]])).correct).toBe(true);
    expect(evaluateOrder(order, play(order, [['add', 5], ['remove', 2]]))).toMatchObject({ correct: false, comparison: 'tooMuch' });
  });

  it('Bolt: 7/10 − 4/10 = 3/10 (and 1/10 + 3/10 + 4/10 = 8/10 is not an answer — there is no 3/10 card)', () => {
    const order = getOrder(1);
    expect(evaluateOrder(order, play(order, [['remove', 4]])).correct).toBe(true);
    expect(order.cards.some((c) => c.units === 3)).toBe(false);
  });

  it('every legal sequence that reaches the target is correct, exhaustively for all orders', () => {
    for (const order of ORDERS) {
      // Depth-first over every legal sequence (cards are single-use, so this terminates).
      const visit = (history: readonly PortionAction[]) => {
        const result = evaluateOrder(order, history);
        expect(result.correct).toBe(currentUnits(order, history) === order.targetUnits);
        for (const card of order.cards) {
          for (const op of ['add', 'remove'] as const) {
            const next = applyPortion(order, history, op, card.id);
            if (next.ok) visit(next.history);
          }
        }
      };
      visit([]);
    }
  });
});

describe('card rules', () => {
  const gloop = getOrder(0);

  it('rejects a portion when no mode is selected, without changing anything', () => {
    expect(applyPortion(gloop, [], null, cardOf(gloop, 1).id)).toEqual({ ok: false, reason: 'noMode' });
  });

  it('uses each card once across both operations', () => {
    const first = applyPortion(gloop, [], 'add', cardOf(gloop, 4).id);
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    expect(applyPortion(gloop, first.history, 'add', cardOf(gloop, 4).id)).toEqual({ ok: false, reason: 'cardUsed' });
    expect(applyPortion(gloop, first.history, 'remove', cardOf(gloop, 4).id)).toEqual({ ok: false, reason: 'cardUsed' });
  });

  it('rejects removal below zero without consuming the card', () => {
    const history = play(gloop, [['add', 1]]);
    const rejected = applyPortion(gloop, history, 'remove', cardOf(gloop, 2).id);
    expect(rejected).toEqual({ ok: false, reason: 'belowZero' });
    // The 2/8 card is still usable afterwards.
    expect(applyPortion(gloop, history, 'add', cardOf(gloop, 2).id).ok).toBe(true);
    expect(applyPortion(gloop, [], 'remove', cardOf(gloop, 1).id)).toEqual({ ok: false, reason: 'belowZero' });
  });

  it('rejects unknown card ids', () => {
    expect(applyPortion(gloop, [], 'add', 'o2-c1')).toEqual({ ok: false, reason: 'unknownCard' });
  });

  it('Undo reverses only the last action and returns its card', () => {
    const history = play(gloop, [['add', 4], ['add', 2]]);
    const undone = undoLastPortion(history);
    expect(currentUnits(gloop, undone)).toBe(4);
    expect(applyPortion(gloop, undone, 'add', cardOf(gloop, 2).id).ok).toBe(true);
    expect(undoLastPortion([])).toEqual([]);
  });

  it('allows filling past one cup into the second vessel, and never beyond two cups', () => {
    const pip = getOrder(5);
    const history = play(pip, [['add', 1], ['add', 2], ['add', 3]]);
    expect(currentUnits(pip, history)).toBe(6);
    expect(splitIntoVessels(6, 3)).toEqual([3, 3]);
    const tooFull: OrderDefinition = { ...pip, startUnits: 5 };
    expect(applyPortion(tooFull, [], 'add', cardOf(pip, 2).id)).toEqual({ ok: false, reason: 'overCapacity' });
  });
});

describe('evaluation and feedback values', () => {
  it('reports too much / too little against the target', () => {
    const gloop = getOrder(0);
    expect(evaluateOrder(gloop, play(gloop, [['add', 4], ['add', 2]]))).toEqual({
      correct: false, resultUnits: 6, targetUnits: 5, comparison: 'tooMuch',
    });
    expect(evaluateOrder(gloop, play(gloop, [['add', 4]])).comparison).toBe('tooLittle');
  });
});

describe('formatting keeps the shared denominator', () => {
  it('formats equations like the recipe card', () => {
    const borka = getOrder(1);
    expect(equationToString(buildEquation(borka, []))).toBe('7/10');
    expect(equationToString(buildEquation(borka, play(borka, [['remove', 4]])))).toBe('7/10 − 4/10 = 3/10');
    const gloop = getOrder(0);
    expect(equationToString(buildEquation(gloop, play(gloop, [['add', 4]])))).toBe('4/8');
    expect(equationToString(buildEquation(gloop, []))).toBe('');
    const hoot = getOrder(7);
    expect(equationToString(buildEquation(hoot, play(hoot, [['add', 5], ['remove', 2]])))).toBe(
      '1/7 + 5/7 − 2/7 = 4/7',
    );
    expect(equationToString(buildEquation(hoot, play(hoot, [['add', 2]])))).toBe('1/7 + 2/7 = 3/7');
  });

  it('writes amounts above one cup as improper and mixed numbers without simplifying', () => {
    expect(formatAmountWithMixed(4, 3)).toBe('4/3 cups = 1 1/3 cups');
    expect(formatAmountWithMixed(5, 8)).toBe('5/8 cup');
    expect(formatMixed(10, 8)).toBe('1 2/8');
    expect(formatMixed(6, 3)).toBe('2');
    expect(formatAmountWithMixed(8, 8)).toBe('8/8 cup');
  });
});

describe('solver (hints and ghost hand)', () => {
  it('finds a shortest solution path from the start of every order', () => {
    const lengths = ORDERS.map((order) => findSolution(order, [])?.length);
    expect(lengths).toEqual([2, 1, 2, 2, 2, 2, 1, 1]);
  });

  it('accounts for current quantity and unused cards', () => {
    const gloop = getOrder(0);
    const history = play(gloop, [['add', 4]]);
    const path = findSolution(gloop, history);
    expect(path).toEqual([{ cardId: cardOf(gloop, 1).id, op: 'add' }]);
  });

  it('returns null when the remaining cards cannot reach the target (suggest Undo)', () => {
    const hoot = getOrder(7);
    const history = play(hoot, [['add', 4], ['add', 2]]); // 1 + 4 + 2 = 7/7, only 5/7 left
    expect(findSolution(hoot, history)).toBeNull();
  });

  it('returns an empty path when the jug already matches', () => {
    const gloop = getOrder(0);
    expect(findSolution(gloop, play(gloop, [['add', 4], ['add', 1]]))).toEqual([]);
  });

  it('solves the practice order with Add 3/4 then Remove 2/4', () => {
    expect(findSolution(PRACTICE_ORDER, [])).toEqual([
      { cardId: 'p-c1', op: 'add' },
      { cardId: 'p-c2', op: 'remove' },
    ]);
  });
});
