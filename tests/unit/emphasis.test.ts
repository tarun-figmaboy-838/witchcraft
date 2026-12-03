import { describe, expect, it } from 'vitest';
import { emphasize, segmentLine } from '../../src/components/emphasis';

describe('focus words in dialogue', () => {
  it('marks amounts, actions with their sign, ideas and potion names — and nothing else', () => {
    const words = '3/4 − 2/4 = 1/4. Only the top number changed! Choose − Remove, then + Add or Undo. My jug has too much of Bat-Flap Potion.'.split(' ');
    const marked = words.map((w, i) => [w, emphasize(words)[i]] as const).filter(([, k]) => k);
    expect(marked).toEqual([
      ['3/4', 'frac'], ['2/4', 'frac'], ['1/4.', 'frac'], ['top', 'idea'], ['number', 'idea'],
      ['−', 'remove'], ['Remove,', 'remove'], ['+', 'add'], ['Add', 'add'], ['Undo.', 'action'],
      ['too', 'idea'], ['much', 'idea'], ['Bat-Flap', 'potion'], ['Potion.', 'potion'],
    ]);
  });
});

describe('focus phrases stay whole', () => {
  it('keeps "+ Add", "too much" and a potion name as one piece, timed from its first word', () => {
    const pieces = segmentLine('Choose + Add. My jug has too much of Bat-Flap Potion.').filter((p) => p.kind);
    expect(pieces.map((p) => [p.text, p.kind, p.first, p.words])).toEqual([
      ['+ Add.', 'add', 1, 2],
      ['too much', 'idea', 6, 2],
      ['Bat-Flap Potion.', 'potion', 9, 2],
    ]);
  });
});
